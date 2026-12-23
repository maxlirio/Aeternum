// A field of real grass blades around the player. Each blade is a tapering, curving strip,
// instanced in their hundreds of thousands; per blade: position, facing, height, width,
// lean and colour. The vertex shader bends them in the wind (travelling gusts) and the
// fragment darkens the roots and lights the tips. Patches (PATCH m square) are generated
// near you a few per frame from the same rules as gen/flora.js grass: green, flat, open
// ground off towns and roads. Heights come from a coarse grid per patch, interpolated.
import * as THREE from 'three';
import { surfaceAt, cleared } from '../gen/surface.js';
import { moisture } from '../gen/terrain.js';
import { workedGround, workedNear } from '../gen/outposts.js';
import { hasEcology, niche } from '../gen/ecology.js';
import { mainLand, landTraits } from '../gen/land.js';

const EMPTY = new Float32Array(0);
const PATCH = 10, NEAR = 20, FAR = 60;           // m; dense blades out to NEAR, a coarser ring to FAR
const SEG = 4;                                   // segments per near blade
const DENS_NEAR = 90, DENS_FAR = 12;              // blades per m² at full lushness
const G = 5;                                     // height-sample grid per patch side
const sat = (c, k) => { const m = (c[0] + c[1] + c[2]) / 3; return c.map(v => Math.max(0, m + (v - m) * k)); };

function bladeGeometry(seg) {
  // a blade has a midrib: three verts across it, the middle one set back, so it's a shallow V and catches the light differently on each half
  const P = [], U = [], I = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg; P.push(-0.5, t, 0, 0, t, 0.28, 0.5, t, 0); U.push(0, t, 0.5, t, 1, t); }
  for (let i = 0; i < seg; i++) { const a = i * 3; I.push(a, a + 1, a + 4, a, a + 4, a + 3, a + 1, a + 2, a + 5, a + 1, a + 5, a + 4); }
  const tip = (seg + 1) * 3; P.push(0, 1.0, 0.05); U.push(0.5, 1);                          // a pointed tip
  I.push(tip - 3, tip - 2, tip, tip - 2, tip - 1, tip);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => i % 3 === 2 ? 1 : 0), 3));
  return g;
}
function flowerGeometry() {
  // a wildflower: its stalk, then a head made as a flower is — a cup of petals (each its own pair of faces, curling up at the tip) round a raised heart
  const P = [], U = [], I = [];
  for (let i = 0; i <= 3; i++) { const t = i / 3; P.push(-0.5, t, 0, 0.5, t, 0); U.push(0, t, 1, t); }
  for (let i = 0; i < 3; i++) { const a = i * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const n = 6;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2, w = Math.PI / n * 0.8, o = P.length / 3, pt = (ang, r, y) => [Math.cos(ang) * r, 1 + y, Math.sin(ang) * r];
    P.push(...pt(a, 0.12, 0.02), ...pt(a - w, 0.55, 0.1), ...pt(a + w, 0.55, 0.1), ...pt(a - w * 0.6, 0.95, 0.3), ...pt(a + w * 0.6, 0.95, 0.3), ...pt(a, 1.1, 0.42));
    for (let q = 0; q < 6; q++) U.push(2, 1);
    I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4);
  }
  const c = P.length / 3; P.push(0, 1.16, 0); U.push(3, 1);              // the heart: a little dome
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; P.push(Math.cos(a) * 0.22, 1.04, Math.sin(a) * 0.22); U.push(3, 1); }
  for (let k = 0; k < 8; k++) I.push(c, c + 1 + (k + 1) % 8, c + 1 + k);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  return g;
}
const PETALS = [[0.95, 0.85, 0.2], [0.95, 0.95, 0.92], [0.6, 0.35, 0.85], [0.95, 0.4, 0.3], [0.35, 0.5, 0.95], [0.98, 0.6, 0.15]];

export class GrassField {
  constructor(planet) {
    this.planet = planet; this.group = new THREE.Group(); this.group.name = 'grass';
    this.time = { value: 0 }; this.wind = { value: new THREE.Vector2(1, 0.3) };
    const C = planet.climate, norm = v => { const k = Math.max(...v); return [v[0] / k, v[1] / k, v[2] / k]; };
    this.green = norm(C.grass); this.dry = norm(C.dry);
    this.mat = this.material();
    this.layers = [this.layer(bladeGeometry(SEG), 198000, PATCH * PATCH * DENS_NEAR), this.layer(bladeGeometry(1), 168000, PATCH * PATCH * DENS_FAR), this.layer(flowerGeometry(), 12000, 500)];      // (blades in all, and how many a patch may have)
    this.patches = new Map(); this.queue = []; this.at = null;
  }
  material() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, vertexColors: false });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = this.time; sh.uniforms.uWind = this.wind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aPos;      // x, y, z, facing
        attribute vec4 aShape;    // height, width, lean, phase
        attribute vec3 aCol;
        uniform float uTime; uniform vec2 uWind;
        varying vec3 vCol; varying float vT; varying float vHead; varying float vHeart; varying float vCup;`)
        .replace('#include <beginnormal_vertex>', `
          float t = uv.y; vT = t; vCol = aCol;
          float c = cos(aPos.w), s = sin(aPos.w);
          // wind: a steady lean plus gusts travelling across the field, stronger toward the tip
          float gust = sin(dot(aPos.xz, vec2(0.11, 0.07)) - uTime * 1.9) * 0.5 + 0.5;
          gust = gust * gust * (0.6 + 0.4 * sin(uTime * 0.37 + aShape.w * 6.0));
          float flutter = sin(uTime * 4.1 + aShape.w * 20.0) * 0.06;
          float bendAmt = aShape.z + (0.35 + 0.9 * gust) * length(uWind) * 0.11 + flutter;
          vec2 wdir = normalize(uWind + vec2(1e-4));
          float side = position.x > 0.01 ? 1.0 : position.x < -0.01 ? -1.0 : 0.0;     // each half of the blade turned its own way off the midrib
          vec3 objectNormal = normalize(vec3(s * 0.45 + c * side * 0.35, 0.7, c * 0.45 - s * side * 0.35));
        `)
        .replace('#include <begin_vertex>', `
          float h = aShape.x, w = aShape.y * (1.0 - t * 0.85) * (aShape.w >= 2.0 ? 0.2 : 1.0);      // (a flower's stalk is a thin stem, not a blade)
          vec3 local = vec3(position.x * w, 0.0, position.z * w);
          local = vec3(local.x * c + local.z * s, 0.0, -local.x * s + local.z * c);   // the blade faces its own way
          vHead = step(1.5, uv.x); vHeart = step(2.5, uv.x); float cup = 0.0;
          if (vHead > 0.5) { local = vec3(position.x, 0.0, position.z) * aShape.y * 0.62; cup = (position.y - 1.0) * aShape.y * 0.62; } vCup = clamp((position.y - 1.0) / 0.42, 0.0, 1.0);   // a flower head: its petals cupped round its heart
          float b = bendAmt * t * t * h;                                       // it curves over as it rises
          vec3 transformed = vec3(aPos.x + local.x + wdir.x * b + s * aShape.z * t * t * h * 0.4,
                                  aPos.y + h * t * (1.0 - 0.35 * bendAmt * t) + cup,
                                  aPos.z + local.z + wdir.y * b + c * aShape.z * t * t * h * 0.4);
        `);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol; varying float vT; varying float vHead; varying float vHeart; varying float vCup;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = vHeart > 0.5 ? vec3(0.55, 0.38, 0.08) : vHead > 0.5 ? vCol * (0.55 + 0.6 * vCup) : (vCol.r + vCol.g + vCol.b > 1.2 ? vec3(0.12, 0.2, 0.06) : vCol) * mix(0.18, 1.1, smoothstep(0.0, 1.0, vT));    // shaded root, sunlit tip; a flower's stalk is green, its head its own colour`);
    };
    return m;
  }
  layer(geo, cap, slot) {
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    geo.setAttribute('aShape', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
    for (const k of ['aPos', 'aShape', 'aCol']) geo.attributes[k].setUsage(THREE.DynamicDrawUsage);
    geo.instanceCount = 0;
    const mesh = new THREE.Mesh(geo, this.mat); mesh.frustumCulled = false; mesh.receiveShadow = true;
    this.group.add(mesh);
    mesh.visible = false;
    return { geo, cap, mesh, slot, spans: new Map() };
  }
  // one patch's blades for one ring: Float32Array [x, y, z, facing, h, w, lean, phase, r, g, b] per blade
  patch(pi, pj, far) {
    const key = pi + ',' + pj + (far ? 'f' : 'n');
    if (this.patches.has(key)) return this.patches.get(key);
    const P = this.planet, x0 = pi * PATCH, z0 = pj * PATCH, hs = [], ls = [], os = [], rs = [];
    for (let b = 0; b <= G; b++) for (let a = 0; a <= G; a++) {
      const x = x0 + a * PATCH / G, z = z0 + b * PATCH / G, s = surfaceAt(P, x, z);
      hs.push(s.h);
      const ok = s.town < 0.01 && s.road < 0.01 && s.h > P.seaLevel - 0.5 && s.h < P.climate.treeline + 120 && !cleared(P, x, z);
      if (!ok) { rs.push(0); ls.push(0); os.push(0); continue; }
      const e = 1.2, sx = surfaceAt(P, x + e, z).h - s.h, sz = surfaceAt(P, x, z + e).h - s.h, ny = e / Math.hypot(sx, e, sz);
      if (hasEcology(P)) {
        const N=niche(P,x,z,s,ny,-sx*ny/e,-sz*ny/e,mainLand(P,x,z));
        const reed=N.wild && !(s.wet>=.5) && (N.kind==='fen'||N.fresh>.35||N.h<1.4)
          ? Math.max(.7*N.marsh,N.fresh*.58)*(1-N.cold) : 0;
        rs.push(reed);
        ls.push(N.wild && s.h>P.seaLevel+.2 ? .14+.86*N.wet : 0);
        os.push(N.forage*N.flat*(1-.82*N.canopy));
        continue;
      }
      rs.push(Math.max(0, 1 - Math.abs(s.h - (P.seaLevel + 0.25)) / 0.9));                 // reeds: in the margin of the water
      ls.push(!(s.wet > 0.12) && s.h > P.seaLevel + 0.6 ? 0.25 + 0.75 * Math.max(0, Math.min(1, (moisture(P, x, z) - 0.12) / 0.6)) : 0);      // 0: no grass; else lushness (dry ground still has dry grass)
      const Lr = landTraits(P, x, z).grass, Lg = Lr < 0.04 ? 0 : Lr;
      os.push(Math.max(0, Math.min(1, (ny - 0.8) / 0.12)) * Math.min(1, Lg * 1.4));                                 // too steep thins it out
    }
    // Interpolation cannot create grass if the entire grid is bare. Keep
    // a shared sentinel for roads, buildings, water and bare cliffs.
    if (!rs.some(r => r > .25) && (!ls.some(l => l > .01) || !os.some(o => o > 0))) {
      return this.remember(key, EMPTY);
    }
    const at = (arr, u, v) => { const fu = u * G, fv = v * G, a = Math.min(G - 1, Math.floor(fu)), b = Math.min(G - 1, Math.floor(fv)), du = fu - a, dv = fv - b, k = b * (G + 1) + a;
      return arr[k] * (1 - du) * (1 - dv) + arr[k + 1] * du * (1 - dv) + arr[k + G + 1] * (1 - du) * dv + arr[k + G + 2] * du * dv; };
    const n = Math.round(PATCH * PATCH * (far ? DENS_FAR : DENS_NEAR)), out = new Float32Array(n * 11);
    let seed = (Math.imul(pi, 73856093) ^ Math.imul(pj, 19349663) ^ (far ? 0x55 : 0)) >>> 0, k = 0;
    const rnd = () => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0; seed ^= seed >>> 13; return (seed >>> 0) / 4294967296; };
    const worked = workedNear(P, x0 + PATCH / 2, z0 + PATCH / 2, 130);   // who's working land near this patch; usually nobody
    for (let i = 0; i < n; i++) {
      const u = rnd(), v = rnd(), lush = at(ls, u, v), cover = at(os, u, v), keep = rnd(), reed = at(rs, u, v);
      if (worked.length && workedGround(worked, x0 + u * PATCH, z0 + v * PATCH)) continue;
      if (reed > 0.25 && rnd() < reed * 0.9) {        // a reed: tall, stiff, dark olive, in the shallows and the wet margin
        out.set([x0 + u * PATCH, at(hs, u, v) - 0.05, z0 + v * PATCH, rnd() * 6.283, 1.1 + 0.9 * rnd(), far ? 0.07 : 0.03, 0.05 + 0.15 * rnd(), rnd(),
          0.07 + 0.04 * rnd(), 0.1 + 0.04 * rnd(), 0.035], k * 11); k++; continue;
      }
      if (lush <= 0.01 || keep > cover * (0.55 + 0.6 * lush)) continue;
      if (!far && rnd() < 0.03 * lush * (0.4 + this.flowerPick(x0 + u * PATCH + 91, z0 + v * PATCH - 37))) {             // a wildflower (phase > 1 marks it; its colour is the petals')
        const pc = PETALS[Math.floor(this.flowerPick(x0 + u * PATCH, z0 + v * PATCH) * PETALS.length)];
        out.set([x0 + u * PATCH, at(hs, u, v) - 0.02, z0 + v * PATCH, rnd() * 6.283, 0.3 + 0.3 * rnd(), 0.05 + 0.025 * rnd(), 0.05, 2 + rnd(), pc[0] * 0.8, pc[1] * 0.8, pc[2] * 0.8], k * 11); k++; continue;
      }
      const clump = 0.6 + 0.4 * Math.sin((x0 + u * PATCH) * 0.9) * Math.sin((z0 + v * PATCH) * 0.7);   // grass grows in tussocks
      const h = (0.18 + 0.45 * rnd() * rnd() + 0.3 * lush * clump) * (far ? 0.9 : 1)
        * (hasEcology(P) ? .42+.27*cover : 1);
      const dry = Math.max(0, 0.75 - lush) * 1.1 + 0.2 * rnd() * rnd(), shade = 0.7 + 0.4 * rnd();
      out.set([x0 + u * PATCH, at(hs, u, v) - 0.02, z0 + v * PATCH, rnd() * Math.PI * 2, h, (far ? 0.07 : 0.028) * (0.7 + 0.6 * rnd()), 0.15 + 0.5 * rnd(), rnd(),
        ...sat([this.green[0] * (1 - dry) + this.dry[0] * dry, this.green[1] * (1 - dry) + this.dry[1] * dry, this.green[2] * (1 - dry) + this.dry[2] * dry], 1.35).map(c => c * shade * 0.24)], k * 11);
      k++;
    }
    // A subarray still owns the entire backing store, even for a single blade.
    return this.remember(key, !k ? EMPTY : k < n * .85 ? out.slice(0, k * 11) : out.subarray(0, k * 11));
  }
  remember(key, res) {
    this.patches.set(key, res);
    if (this.patches.size > 900) this.patches.delete(this.patches.keys().next().value);
    return res;
  }
  flowerPick(x, z) { const v = Math.sin(x * 0.045 + Math.sin(z * 0.03) * 3) * Math.cos(z * 0.05 + Math.sin(x * 0.02) * 2); return (v * 0.5 + 0.5) * 0.999; }   // meadows of one colour
  update(x, z, dt, wind, yaw = null) {
    this.time.value += dt;
    if (wind) this.wind.value.set(wind[0], wind[1]);
    const turned = yaw !== null && (this.yaw === undefined || Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw))) > 0.5);
    const moved = !this.at || Math.hypot(x - this.at[0], z - this.at[1]) > 3 || turned;
    if (!moved) return;
    if (yaw !== null) this.yaw = yaw;
    // generate missing patches nearest first, within a frame budget; then rebuild the buffers
    const R = Math.ceil(FAR / PATCH) + 1, ci = Math.floor(x / PATCH), cj = Math.floor(z / PATCH), need = [];
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
      const cx = (ci + a + 0.5) * PATCH, cz = (cj + b + 0.5) * PATCH, d = Math.hypot(cx - x, cz - z);
      if (d > FAR + PATCH) continue;
      // behind you, past arm's length: not drawn (wide enough that a quick look round is covered until the next fill)
      if (yaw !== null && d > PATCH * 1.6) { const dot = ((cx - x) * Math.sin(yaw) + (cz - z) * Math.cos(yaw)) / d; if (dot < -0.45) continue; }
      need.push([ci + a, cj + b, d < NEAR + PATCH * 0.7, d]);
    }
    need.sort((p, q) => p[3] - q[3]);
    const t0 = performance.now(); let missing = false;
    for (const [i, j, near] of need) {
      if (!this.patches.has(i + ',' + j + (near ? 'n' : 'f'))) { if (performance.now() - t0 > 3) { missing = true; break; } this.patch(i, j, !near); }
    }
    // Store only real blades in the GPU draw. Empty slots previously cost
    // the same vertex work as a full meadow, even on an entirely paved street.
    // Preserve insertion order and compact survivors left in-place. Only the
    // changed tail of each attribute has to be uploaded.
    const fill = (L, want, kind, keep = () => true) => {
      const { geo, spans, cap, slot } = L;
      const { aPos, aShape, aCol } = geo.attributes;
      const pos = aPos.array, shp = aShape.array, col = aCol.array;
      const keys = new Set(want.map(([i,j]) => i + ',' + j));
      let n = 0, dirty = Infinity;
      for (const [key, span] of spans) {
        if (!keys.has(key)) { spans.delete(key); continue; }
        const { start, count } = span;
        if (start !== n) {
          dirty = Math.min(dirty, n);
          pos.copyWithin(n * 4, start * 4, (start + count) * 4);
          shp.copyWithin(n * 4, start * 4, (start + count) * 4);
          col.copyWithin(n * 3, start * 3, (start + count) * 3);
          span.start = n;
        }
        n += count;
      }
      for (const key of keys) {
        if (spans.has(key)) continue;
        const arr = this.patches.get(key + kind);
        if (!arr?.length || n >= cap) continue;
        const start = n, end = Math.min(start + slot, cap);
        for (let o = 0; o < arr.length && n < end; o += 11) {
          if (!keep(arr[o + 7])) continue;
          pos[n * 4] = arr[o]; pos[n * 4 + 1] = arr[o + 1]; pos[n * 4 + 2] = arr[o + 2]; pos[n * 4 + 3] = arr[o + 3];
          shp[n * 4] = arr[o + 4]; shp[n * 4 + 1] = arr[o + 5]; shp[n * 4 + 2] = arr[o + 6]; shp[n * 4 + 3] = arr[o + 7];
          col[n * 3] = arr[o + 8]; col[n * 3 + 1] = arr[o + 9]; col[n * 3 + 2] = arr[o + 10]; n++;
        }
        if (n > start) {
          dirty = Math.min(dirty, start);
          spans.set(key, { start, count: n - start });
        }
      }
      geo.instanceCount = n;
      L.mesh.visible = n > 0;
      if (dirty < n) for (const attr of [aPos, aShape, aCol]) {
        // A hidden field may have pending writes from an earlier update.
        const first = Math.min(dirty * attr.itemSize, attr.updateRanges[0]?.start ?? Infinity);
        attr.clearUpdateRanges();
        attr.addUpdateRange(first, n * attr.itemSize - first);
        attr.needsUpdate = true;
      }
    };
    const nearW = need.filter(q => q[2]), farW = need.filter(q => !q[2]);
    fill(this.layers[0], nearW, 'n', o => o < 2);
    fill(this.layers[2], nearW, 'n', o => o >= 2);
    fill(this.layers[1], farW, 'f');
    this.at = missing ? null : [x, z];
  }
}
