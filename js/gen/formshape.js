// What a building's form (gen/forms.js) is to a body: the very triangles render/forms.js draws, sorted into a grid of columns a quarter of a
// metre across, so a dome, a turret, an eave or a horn stops you, carries you and stops a round exactly where it's seen. Each column knows the
// triangles that pass through it (for where a foot comes down and where a hand meets the surface) and the heights it's solid between (for
// what's in the way). In the building's own frame: x 0..w, z 0..d, y up from its base. Pure, made once for each building and kept.
import { drawForm } from '../render/forms.js';

export const CELL = 0.25;
const THIN = 0.2;                 // a sheet is this thick to a body (a roof slope, a shell)
const cache = new Map();
const keyOf = (F, top, door) => [F.kind, F.seed, F.w, F.d, top, F.fat, F.tall, F.j, F.jt, F.tiers, F.lobes, F.flare, F.twist, F.turrets, F.ribs, door.x, door.w].join('|');

// how far past its walls a form can reach (more than it does: for asking whether a point is worth looking at, before the shape is made)
export function formReach(F) { const M = Math.max(F.w, F.d); return { gable: 0.8, dome: 0.8, ziggurat: 1.2, spire: 1.6, twist: 0.6, onion: 1.8, pagoda: 3.4 }[F.kind] ?? M * 0.6 + 2.5; }
// how high above the roof the wall's top edge is, for a hand coming up the corner (the coping; a ziggurat's parapet)
export const formLip = F => F.kind === 'ziggurat' ? 0.55 : F.kind === 'gable' || F.kind === 'stack' || F.kind === 'pagoda' || F.kind === 'dome' ? 0 : 0.18;
// ...and how far that edge stands out from the wall's face (a coping's lip)
export const formLipOut = F => formLip(F) === 0.18 ? 0.12 : 0;

export const formKey = (F, top, door) => keyOf(F, top, door);
export function formShape(F, top, door, key = null) {
  const k = key || keyOf(F, top, door); let G = cache.get(k); if (G !== undefined) { cache.delete(k); cache.set(k, G); return G; }
  if (cache.size > 96) cache.delete(cache.keys().next().value);      // (a shape is a megabyte or so: the ones lately asked for are kept, the rest are made again when wanted)
  G = build(F, top, door); cache.set(k, G); return G;
}

export function damagedFormShape(F, top, door, fracture) {
  return build(F,top,door,fracture);
}
function build(F, top, door, fracture) {
  const by = drawForm(F, top, door, 1, fracture); let n = 0; for (const B of Object.values(by)) n += B.pos.length / 9;
  const P = new Float32Array(n * 9), NY = new Float32Array(n); let t = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, y1 = -Infinity;
  for (const B of Object.values(by)) for (let i = 0; i < B.pos.length; i += 9, t++) {
    for (let j = 0; j < 9; j++) P[t * 9 + j] = B.pos[i + j];
    // which way it faces: by its own winding (the drawn normals are smoothed, and a fin's or a sheet's two sides share them)
    const ax = P[t * 9 + 3] - P[t * 9], ay = P[t * 9 + 4] - P[t * 9 + 1], az = P[t * 9 + 5] - P[t * 9 + 2], bx = P[t * 9 + 6] - P[t * 9], by2 = P[t * 9 + 7] - P[t * 9 + 1], bz = P[t * 9 + 8] - P[t * 9 + 2];
    const nx = ay * bz - az * by2, ny = az * bx - ax * bz, nz = ax * by2 - ay * bx, l = Math.hypot(nx, ny, nz) || 1, sy = (B.nor[i + 1] + B.nor[i + 4] + B.nor[i + 7]) / 3;
    NY[t] = Math.abs(ny / l) * (Math.abs(sy) > 0.05 ? Math.sign(sy) : Math.sign(ny) || 1);
    for (let j = 0; j < 9; j += 3) { x0 = Math.min(x0, P[t * 9 + j]); x1 = Math.max(x1, P[t * 9 + j]); z0 = Math.min(z0, P[t * 9 + j + 2]); z1 = Math.max(z1, P[t * 9 + j + 2]); y1 = Math.max(y1, P[t * 9 + j + 1]); }
  }
  if (!n) return null;
  return gridOf(P, NY, { x0, z0, x1, z1, y1 }, F, top);
}
// Any heap of triangles as the same kind of shape (a building brought down: render/ruin.js lays its pieces where they fell, and those are what's
// walked on and round). P: nine numbers a triangle, in the building's frame. A piece lies any way up, so either face of it can be stood on.
export function shapeOfTris(key, P) {
  let G = cache.get(key); if (G !== undefined) { cache.delete(key); cache.set(key, G); return G; }
  if (cache.size > 96) cache.delete(cache.keys().next().value);
  const n = P.length / 9, NY = new Float32Array(n); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, y1 = -Infinity;
  for (let t = 0; t < n; t++) { const o = t * 9, ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    NY[t] = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1); for (let j = 0; j < 9; j += 3) { x0 = Math.min(x0, P[o + j]); x1 = Math.max(x1, P[o + j]); z0 = Math.min(z0, P[o + j + 2]); z1 = Math.max(z1, P[o + j + 2]); y1 = Math.max(y1, P[o + j + 1]); } }
  G = n ? gridOf(P, NY, { x0, z0, x1, z1, y1 }, null, -Infinity) : null; if (key != null) cache.set(key, G); return G;
}
function gridOf(P, NY, B, F, top) {
  let { x0, z0, x1, z1, y1 } = B, t = 0; const n = NY.length;
  x0 = Math.floor(x0 / CELL) * CELL; z0 = Math.floor(z0 / CELL) * CELL;
  const nx = Math.max(1, Math.ceil((x1 - x0) / CELL + 1e-6)), nz = Math.max(1, Math.ceil((z1 - z0) / CELL + 1e-6)), cells = new Array(nx * nz).fill(null);
  // each triangle into every column it passes through, with the heights it has there (cut to the column: a long slope isn't a block)
  const poly = new Float64Array(64), tmp = new Float64Array(64);
  const cut = (src, m, dst, ax, lim, keepLess) => { let c = 0; for (let i = 0; i < m; i++) { const j = (i + 1) % m, a = src[i * 3 + ax], b = src[j * 3 + ax], ia = keepLess ? a <= lim : a >= lim, ib = keepLess ? b <= lim : b >= lim;
      if (ia) { dst[c * 3] = src[i * 3]; dst[c * 3 + 1] = src[i * 3 + 1]; dst[c * 3 + 2] = src[i * 3 + 2]; c++; }
      if (ia !== ib) { const f = (lim - a) / (b - a); for (let q = 0; q < 3; q++) dst[c * 3 + q] = src[i * 3 + q] + (src[j * 3 + q] - src[i * 3 + q]) * f; c++; } } return c; };
  for (t = 0; t < n; t++) {
    const o = t * 9, ax = Math.min(P[o], P[o + 3], P[o + 6]), bx = Math.max(P[o], P[o + 3], P[o + 6]), az = Math.min(P[o + 2], P[o + 5], P[o + 8]), bz = Math.max(P[o + 2], P[o + 5], P[o + 8]);
    const i0 = Math.max(0, Math.floor((ax - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((bx - x0) / CELL)), j0 = Math.max(0, Math.floor((az - z0) / CELL)), j1 = Math.min(nz - 1, Math.floor((bz - z0) / CELL));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      let lo, hi;
      if (i0 === i1 && j0 === j1) { lo = Math.min(P[o + 1], P[o + 4], P[o + 7]); hi = Math.max(P[o + 1], P[o + 4], P[o + 7]); }
      else {
        for (let q = 0; q < 9; q++) poly[q] = P[o + q];
        let m = cut(poly, 3, tmp, 0, x0 + i * CELL, false); if (m < 3 && m < 1) continue; m = cut(tmp, m, poly, 0, x0 + (i + 1) * CELL, true); if (m < 1) continue;
        m = cut(poly, m, tmp, 2, z0 + j * CELL, false); if (m < 1) continue; m = cut(tmp, m, poly, 2, z0 + (j + 1) * CELL, true); if (m < 1) continue;
        lo = Infinity; hi = -Infinity; for (let q = 0; q < m; q++) { lo = Math.min(lo, poly[q * 3 + 1]); hi = Math.max(hi, poly[q * 3 + 1]); }
      }
      const C = cells[i + j * nx] || (cells[i + j * nx] = { tris: [], pc: [] }); C.tris.push(t); C.pc.push(lo, hi, NY[t]);
    }
  }
  // the heights each column is solid between. A surface facing up with one facing down under it is one body, all of it solid; one with nothing
  // under it is a roof over the building (solid down to the building's own roof) or, out past the walls, a sheet. Nothing of it is solid in the rooms.
  for (let c = 0; c < cells.length; c++) { const C = cells[c]; if (!C) continue;
    const i = c % nx, j = (c - i) / nx, cx = x0 + (i + 0.5) * CELL, cz = z0 + (j + 0.5) * CELL, over = !!F && cx > 0.15 && cx < F.w - 0.15 && cz > 0.15 && cz < F.d - 0.15, pc = C.pc, iv = [];
    for (let q = 0; q < pc.length; q += 3) { let lo = pc[q], hi = pc[q + 1]; const ny = pc[q + 2];
      if (ny > 0.3) { let dn = -Infinity; for (let u = 0; u < pc.length; u += 3) if (pc[u + 2] < -0.3 && pc[u + 1] < hi - 0.01 && pc[u] > dn) dn = pc[u];      // (the underside next below it)
        let up = -Infinity; for (let u = 0; u < pc.length; u += 3) if (u !== q && pc[u + 2] > 0.3 && pc[u + 1] < lo - 0.3 && pc[u + 1] > up) up = pc[u + 1];      // (and the next top below: past that it's another thing)
        if (dn > -Infinity && dn >= up - 0.05) lo = Math.min(lo, dn); else if (over && hi > top) lo = Math.min(lo, Math.max(up, top - 0.05)); }
      if (hi - lo < THIN) lo = hi - THIN;
      iv.push([lo, hi]); }
    iv.sort((a, b) => a[0] - b[0]); const out = [];
    for (const v of iv) { if (over) { if (v[1] < top - 0.3) continue; v[0] = Math.max(v[0], top - 0.3); } const L = out.length; if (L && v[0] <= out[L - 1] + 0.1) out[L - 1] = Math.max(out[L - 1], v[1]); else out.push(v[0], v[1]); }
    C.iv = out; C.over = over; delete C.pc; if (!out.length && over) { C.tris = C.tris.filter(q => Math.max(P[q * 9 + 1], P[q * 9 + 4], P[q * 9 + 7]) >= top - 0.3); if (!C.tris.length) cells[c] = null; }
  }
  return { P, NY, x0, z0, nx, nz, cells, top, y1, w: F?.w ?? 0, d: F?.d ?? 0, reach: F ? Math.max(0, -x0, -z0, x0 + nx * CELL - F.w, z0 + nz * CELL - F.d) : 0, stamp: new Int32Array(n), tick: 0 };
}
const cellAt = (G, x, z) => { const i = Math.floor((x - G.x0) / CELL), j = Math.floor((z - G.z0) / CELL); return i < 0 || j < 0 || i >= G.nx || j >= G.nz ? null : G.cells[i + j * G.nx]; };
// the height of triangle t over (x, z), or null where it isn't
function triY(G, t, x, z) {
  const P = G.P, o = t * 9, ax = P[o], az = P[o + 2], bx = P[o + 3], bz = P[o + 5], cx = P[o + 6], cz = P[o + 8], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) return null;
  const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v; if (u < -1e-4 || v < -1e-4 || w < -1e-4) return null;
  return u * P[o + 1] + v * P[o + 4] + w * P[o + 7];
}
// The highest of it you could stand on at (x, z), no higher than yMax: a surface facing up, no steeper than 60°. → height, or -Infinity
export function groundIn(G, x, z, yMax) {
  const C = cellAt(G, x, z); if (!C) return -Infinity; let best = -Infinity;
  for (const t of C.tris) { if (G.NY[t] < 0.5) continue; const y = triY(G, t, x, z); if (y === null || y > yMax || y <= best || (C.over && y < G.top - 0.3)) continue;
    let buried = false; for (let q = 0; q < C.iv.length; q += 2) if (C.iv[q] < y + 0.5 && C.iv[q + 1] > y + 0.55) { buried = true; break; }      // (a surface with more of the thing over it: a gill under a cap)
    if (!buried) best = y; }
  return best;
}
// The lowest of it over your head at (x, z), above yMin. → height, or Infinity
export function ceilIn(G, x, z, yMin) {
  const C = cellAt(G, x, z); if (!C) return Infinity; let best = Infinity;
  for (let q = 0; q < C.iv.length; q += 2) { if (C.iv[q] >= yMin && C.iv[q] < best) best = C.iv[q]; else if (C.iv[q] < yMin && C.iv[q + 1] > yMin) return yMin; }
  return best;
}
export function solidIn(G, x, y, z, pad = 0) {
  const C = cellAt(G, x, z); if (!C) return false;
  for (let q = 0; q < C.iv.length; q += 2) if (y > C.iv[q] - pad && y < C.iv[q + 1] + pad) return true;
  return false;
}
// A body (a circle r across, from y0 up to y1) out of it sideways. → [dx, dz] or null. The way out is the sum of the ways out of every column
// it's in, so a round thing made of square columns is round to walk along.
export function pushIn(G, x, z, r, y0, y1) {
  const i0 = Math.max(0, Math.floor((x - r - G.x0) / CELL)), i1 = Math.min(G.nx - 1, Math.floor((x + r - G.x0) / CELL)), j0 = Math.max(0, Math.floor((z - r - G.z0) / CELL)), j1 = Math.min(G.nz - 1, Math.floor((z + r - G.z0) / CELL));
  let sx = 0, sz = 0, most = 0, inX = 0, inZ = 0, inN = 0;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const C = G.cells[i + j * G.nx]; if (!C) continue; let hit = false; for (let q = 0; q < C.iv.length; q += 2) if (C.iv[q] < y1 && C.iv[q + 1] > y0) { hit = true; break; } if (!hit) continue;
    const bx0 = G.x0 + i * CELL, bz0 = G.z0 + j * CELL, px = Math.max(bx0, Math.min(x, bx0 + CELL)), pz = Math.max(bz0, Math.min(z, bz0 + CELL)), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d < 1e-6) { inX += bx0 + CELL / 2; inZ += bz0 + CELL / 2; inN++; continue; }
    const pen = r - d; sx += dx / d * pen; sz += dz / d * pen; if (pen > most) most = pen; }
  if (inN) {     // in the middle of it: out the way the nearest open column lies
    for (let R = 1; R <= 12; R++) { let bd = Infinity, bx = 0, bz = 0; const ci = Math.floor((x - G.x0) / CELL), cj = Math.floor((z - G.z0) / CELL);
      for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) { if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== R) continue; const C = i < 0 || j < 0 || i >= G.nx || j >= G.nz ? null : G.cells[i + j * G.nx]; let hit = false; if (C) for (let q = 0; q < C.iv.length; q += 2) if (C.iv[q] < y1 && C.iv[q + 1] > y0) { hit = true; break; }
        if (hit) continue; const ox = G.x0 + (i + 0.5) * CELL - x, oz = G.z0 + (j + 0.5) * CELL - z, d = Math.hypot(ox, oz); if (d < bd) { bd = d; bx = ox; bz = oz; } }
      if (bd < Infinity) { const k = Math.min(1, (CELL * 0.6 + r * 0.25) / bd); return [bx * k, bz * k]; } }
    return null;
  }
  const l = Math.hypot(sx, sz); if (l < 1e-6 || most <= 0) return null;
  return [sx / l * most, sz / l * most];
}
// The first of it a ray from o along d (unit) meets within far. → { t, n: [x, y, z] (out of the surface, toward where the ray came from) } or null
export function rayIn(G, o, d, far) {
  const P = G.P, tick = ++G.tick; let best = far, bn = null;
  const L = Math.hypot(d[0], d[2]) * far, steps = Math.max(1, Math.ceil(L / (CELL * 0.5)));
  for (let s = 0; s <= steps; s++) { const f = far * s / steps; if (f > best + CELL) break; const C = cellAt(G, o[0] + d[0] * f, o[2] + d[2] * f); if (!C) continue;
    for (const t of C.tris) { if (G.stamp[t] === tick) continue; G.stamp[t] = tick;
      const q = t * 9, e1x = P[q + 3] - P[q], e1y = P[q + 4] - P[q + 1], e1z = P[q + 5] - P[q + 2], e2x = P[q + 6] - P[q], e2y = P[q + 7] - P[q + 1], e2z = P[q + 8] - P[q + 2];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-10) continue;
      const inv = 1 / det, tx = o[0] - P[q], ty = o[1] - P[q + 1], tz = o[2] - P[q + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < -1e-5 || u > 1 + 1e-5) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < -1e-5 || u + v > 1 + 1e-5) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) * inv; if (tt < 0 || tt >= best) continue;
      if (C.over && o[1] + d[1] * tt < G.top - 0.3) continue;
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = Math.hypot(nx, ny, nz) || 1, sg = nx * d[0] + ny * d[1] + nz * d[2] > 0 ? -1 : 1;
      best = tt; bn = [nx / l * sg, ny / l * sg, nz / l * sg]; } }
  return bn ? { t: best, n: bn } : null;
}
