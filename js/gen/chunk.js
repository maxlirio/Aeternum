// Terrain chunk data: heights, normals and ground colour for one quadtree tile.
// Pure (no three.js) so it can move into a Web Worker unchanged.
// Tiles are keyed (lod, i, j): edge = CHUNK·2^lod metres, origin (i·edge, j·edge).
import { CHUNK, CHUNK_RES } from '../core/units.js';
import { surfaceAt } from './surface.js';
import { moisture } from './terrain.js';
import { smoothstep } from '../core/noise.js';
import { workedNear, workedGround } from './outposts.js';
import { groundAt, S, RK } from './land.js';
import { hasGeography, regionAt, treeLine } from './geography.js';
import { geoAt } from './globe.js';
import { RELIEF_VERSION } from './relief.js';

const WRAP = 2 ** 17;
export function chunkData(planet, lod, i, j) {
  const size = CHUNK * 2 ** lod, step = size / CHUNK_RES, n = CHUNK_RES + 1, x0 = i * size, z0 = j * size;
  const B = 3, m = n + 2 * B;                         // a border: normals need one sample past the edge, how hollow the ground lies needs three
  const H = new Float64Array(m * m), TOWN = new Float32Array(m * m), ROAD = new Float32Array(m * m), WET = new Float32Array(m * m);
  for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
    const s = surfaceAt(planet, x0 + (a - B) * step, z0 + (b - B) * step, lod >= 5, step);
    H[b * m + a] = s.h; TOWN[b * m + a] = s.town; ROAD[b * m + a] = s.road; WET[b * m + a] = s.wet || 0;
  }
  const skirt = 4 * CHUNK_RES;
  const vcount = n * n + skirt;
  const pos = new Float32Array(vcount * 3), nrm = new Float32Array(vcount * 3), col = new Float32Array(vcount * 3), uv = new Float32Array(vcount * 2), ground = new Uint8Array(vcount * 16), W = new Float32Array(16), GC = [0, 0, 0, 0, 0, 0], rockCol = new Uint8Array(vcount * 3);
  const lay = (k, t) => { if (t <= 0) return; if (t > 1) t = 1; for (let q = 0; q < 16; q++) W[q] *= 1 - t; W[k] += t; };
  const localClimate=hasGeography(planet), region={};
  const far0 = !localClimate && (Math.abs(x0) > 300000 || Math.abs(z0) > 300000), cold = far0 ? smoothstep(0.85, 1.3, Math.abs(geoAt(planet, x0, z0).lat)) : 0, C = cold ? { ...planet.climate, treeline: planet.climate.treeline * (1 - cold) - 200 * cold } : planet.climate, sea = planet.seaLevel, worked = lod <= 3 ? workedNear(planet, x0 + size / 2, z0 + size / 2, size * 0.75) : [];   // (ground people have worn away shows in the land's own colour, from any distance)
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    const k = (b + B) * m + (a + B), v = b * n + a;
    const h = H[k];
    let nx = H[k - 1] - H[k + 1], nz = H[k - m] - H[k + m], ny = 2 * step;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    pos[v * 3] = a * step; pos[v * 3 + 1] = h; pos[v * 3 + 2] = b * step;
    nrm[v * 3] = nx; nrm[v * 3 + 1] = ny; nrm[v * 3 + 2] = nz;
    uv[v * 2] = x0 - WRAP * Math.floor(x0 / WRAP) + a * step; uv[v * 2 + 1] = z0 - WRAP * Math.floor(z0 / WRAP) + b * step;     // (a graphics card's numbers run out of room a long way from home)
    // the kind of land says what's on the ground (gen/land.js); the sea, height, and people lay their own over it
    const wx = x0 + a * step, wz = z0 + b * step;
    const moist = moisture(planet, wx, wz);
    // (what shows on a slope goes by the lie of the land over a few samples, not one facet: a single sample's slope paints stairsteps)
    const wnx = H[k - 2] - H[k + 2], wnz = H[k - 2 * m] - H[k + 2 * m], nyWide = 4 * step / Math.sqrt(wnx * wnx + wnz * wnz + 16 * step * step);
    const rocky = groundAt(planet, wx, wz, Math.min(ny, nyWide) * 0.35 + nyWide * 0.65, moist, W, GC);
    let c = GC;
    // How hollow the ground lies. Gully floors see little sky and hold what falls into them; crests are bare and catch the light. This is most of what makes land read as land.
    const hollowN = ((H[k - 1] + H[k + 1] + H[k - m] + H[k + m]) / 4 - h) / step, hollowW = ((H[k - 3] + H[k + 3] + H[k - 3 * m] + H[k + 3 * m]) / 4 - h) / (3 * step);
    const hollow = Math.max(-1, Math.min(1, hollowN * 1.3 + hollowW * 5));
    if (planet.frontier >= RELIEF_VERSION) {
      // Dust collects on the benches, broken rock follows the foot of a
      // cliff. Keep the bed colour continuous across the soil boundary.
      const ledge = smoothstep(.18, .86, rocky) * W[12 + RK.sandstone];
      const rubble = (1 - rocky) * smoothstep(.005, .18, hollowW) * (1 - W[S.snow]);
      if (ledge > 0) {
        const seam = planet.noise.hill.n(h / 41, (wx + wz) / 2300);
        const warmth = 1 + ledge * (.12 + .27 * seam);
        GC[3] *= warmth;
        GC[4] *= warmth - .09 * ledge;
        GC[5] *= warmth - .15 * ledge;
      }
      if (rubble > 0) {
        c = mix3(c, [GC[3], GC[4], GC[5]], .46 * rubble);
        lay(S.gravel, .48 * rubble);
      }
    }
    const zone=localClimate ? regionAt(planet,wx,wz,region) : null;
    const treeline=zone ? treeLine(planet,zone) : C.treeline;
    const frozen=zone ? Math.max(zone.ice,zone.pack*(1-smoothstep(4,24,h))) : 0;
    const shore = (1 - smoothstep(sea + 1.5, sea + 6, h))*(1-frozen);
    c = mix3(c, C.sand, shore); lay(S.sand, shore);
    // rock shows high up too, banded by strata
    const band = 0.85 + 0.3 * planet.noise.detail.n(h / 23, wx / 4000);
    const high = smoothstep(treeline, treeline + 350, h) * 0.6;
    c = mix3(c, [C.rock[0] * band, C.rock[1] * band, C.rock[2] * band], high); lay(11, high);
    const snow = Math.max(frozen,smoothstep(treeline + 250, treeline + 500, h)) * smoothstep(0.6, 0.8, ny);
    c = mix3(c, [C.snow, C.snow, C.snow * 1.02], snow); lay(S.snow, snow);
    c = mix3(c, [0.40, 0.37, 0.32], TOWN[k] * 0.85); lay(S.dirt, TOWN[k] * 0.85);
    c = mix3(c, [0.42, 0.33, 0.25], WET[k]); lay(S.dirt, WET[k]);             // river mud
    c = mix3(c, [0.30, 0.29, 0.27], ROAD[k]); lay(S.gravel, ROAD[k]);
    { const wild = (1 - TOWN[k]) * (1 - ROAD[k]) * (1 - WET[k]) * smoothstep(sea + 1, sea + 8, h);
      if (wild > 0) {
        const scree = wild * rocky * smoothstep(0.02, 0.22, hollowW) * smoothstep(0.98, 0.65, nyWide) * (1 - snow) * 0.75; if (scree > 0) lay(S.gravel, scree);    // what's come down the gully lies in it
        const sh = 1 + wild * (hollow > 0 ? -0.36 * hollow : -0.22 * hollow); c = [c[0] * sh, c[1] * sh, c[2] * sh]; GC[3] *= sh; GC[4] *= sh; GC[5] *= sh;
      } }
    if (worked.length) { const w = workedGround(worked, wx, wz); if (w === 4) { c = [.26,.21,.17]; lay(S.gravel,1); } else if (w === 2) { c = [0.65, 0.39, 0.27]; lay(S.dirt, 1); } else if (w === 1) { c = [0.2, 0.13, 0.09]; lay(S.dirt, 1); } }
    for (let q = 0; q < 16; q++) ground[v * 16 + q] = W[q] * 255 + 0.5;
    col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2];
    for (let q = 0; q < 3; q++) rockCol[v * 3 + q] = Math.min(255, Math.sqrt(Math.max(0, GC[3 + q])) * 255);
  }
  // skirts: duplicate edge vertices, dropped, to hide cracks against coarser neighbours
  const drop = step * 1.5 + 2;
  const edge = [];
  for (let a = 0; a < CHUNK_RES; a++) edge.push(a);                          // b = 0 row
  for (let b = 0; b < CHUNK_RES; b++) edge.push(b * n + CHUNK_RES);          // a = max col
  for (let a = CHUNK_RES; a > 0; a--) edge.push(CHUNK_RES * n + a);          // b = max row
  for (let b = CHUNK_RES; b > 0; b--) edge.push(b * n);                      // a = 0 col
  edge.forEach((src, e) => {
    const v = n * n + e;
    for (let c = 0; c < 3; c++) { pos[v * 3 + c] = pos[src * 3 + c]; nrm[v * 3 + c] = nrm[src * 3 + c]; col[v * 3 + c] = col[src * 3 + c]; rockCol[v * 3 + c] = rockCol[src * 3 + c]; }
    ground.copyWithin(v * 16, src * 16, src * 16 + 16);
    pos[v * 3 + 1] -= drop; uv[v * 2] = uv[src * 2]; uv[v * 2 + 1] = uv[src * 2 + 1];
  });
  const idx = new Uint32Array(CHUNK_RES * CHUNK_RES * 6 + skirt * 6);
  let p = 0;
  for (let b = 0; b < CHUNK_RES; b++) for (let a = 0; a < CHUNK_RES; a++) {
    const v = b * n + a;
    idx[p++] = v; idx[p++] = v + n; idx[p++] = v + 1;
    idx[p++] = v + 1; idx[p++] = v + n; idx[p++] = v + n + 1;
  }
  for (let e = 0; e < skirt; e++) {
    const a0 = edge[e], a1 = edge[(e + 1) % skirt], s0 = n * n + e, s1 = n * n + (e + 1) % skirt;
    idx[p++] = a0; idx[p++] = a1; idx[p++] = s0;
    idx[p++] = a1; idx[p++] = s1; idx[p++] = s0;
  }
  let minH = Infinity, maxH = -Infinity;
  for (let v = 0; v < n * n; v++) { const h = pos[v * 3 + 1]; if (h < minH) minH = h; if (h > maxH) maxH = h; }
  return { lod, i, j, x0, z0, size, pos, nrm, col, rock: rockCol, uv, idx, minH, maxH, ground };
}

const mix3 = (a, b, t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

// Sample the same two triangles as the top grid, excluding the skirts.
// Local positions keep the fractional part accurate far from world zero.
export function chunkFloor(pos, dx, dz) {
  const u = dx * CHUNK_RES / CHUNK, v = dz * CHUNK_RES / CHUNK;
  const a = Math.min(CHUNK_RES - 1, Math.floor(u)), b = Math.min(CHUNK_RES - 1, Math.floor(v));
  const x = u - a, z = v - b, row = (CHUNK_RES + 1) * 3, i = b * row + a * 3 + 1;
  const right = pos[i + 3], bottom = pos[i + row];
  if (x + z <= 1) return pos[i] * (1 - x - z) + right * x + bottom * z;
  return pos[i + row + 3] * (x + z - 1) + right * (1 - z) + bottom * (1 - x);
}
