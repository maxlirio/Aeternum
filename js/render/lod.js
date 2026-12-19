// The same part, made of fewer triangles, for when it's too far off to tell: every vertex that falls in the same small cube of space (and
// faces the same way) becomes one, and the triangles that close up to nothing are dropped. With the cube smaller than a pixel at the distance
// it's drawn from, the picture doesn't change. Made once for each part and kept.
import * as THREE from 'three';

// Keep a partially simplified part across frames. A single large hull can
// take much longer than the caller's whole budget. While it is pending, the
// caller still draws the existing model. Cache lifetime follows the source.
const made = new WeakMap();
export function coarse(geo, cell, until = Infinity) {
  if (!made.has(geo)) made.set(geo, new Map());
  const levels = made.get(geo);
  if (!levels.has(cell)) levels.set(cell, { job: simplify(geo, cell) });
  const entry = levels.get(cell);
  if (entry.result) return entry.result;
  while (performance.now() < until) {
    const part = entry.job.next();
    if (part.done) {
      levels.set(cell, { result: part.value });
      return part.value;
    }
  }
  return null;
}

function* simplify(geo, cell) {
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, n = P.count, to = new Uint32Array(n), ids = new Map(), count = [];
  const names = Object.keys(geo.attributes), sums = names.map(() => []);
  let m = 0;
  for (let i = 0; i < n; i++) {
    if (i && !(i & 1023)) yield;
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let f = 0;
    if (N) { const a = N.getX(i), b = N.getY(i), c = N.getZ(i), A = Math.abs(a), B = Math.abs(b), C = Math.abs(c); f = A >= B && A >= C ? (a < 0 ? 1 : 2) : B >= C ? (b < 0 ? 3 : 4) : (c < 0 ? 5 : 6); }
    const k = ((Math.floor(x / cell) + 4096) * 8192 + (Math.floor(y / cell) + 4096)) * 8192 * 8 + (Math.floor(z / cell) + 4096) * 8 + f;      // (under 2^53 for anything within 4096 cells of its own origin)
    let id = ids.get(k); if (id === undefined) { id = m++; ids.set(k, id); count.push(0); for (let a = 0; a < names.length; a++) { const s = geo.attributes[names[a]].itemSize; for (let j = 0; j < s; j++) sums[a].push(0); } }
    to[i] = id; count[id]++;
    for (let a = 0; a < names.length; a++) { const at = geo.attributes[names[a]], s = at.itemSize, S = sums[a]; S[id * s] += at.getX(i); if (s > 1) S[id * s + 1] += at.getY(i); if (s > 2) S[id * s + 2] += at.getZ(i); if (s > 3) S[id * s + 3] += at.getW(i); }
  }
  const idx = [], tn = I ? I.count : n;
  for (let t = 0; t < tn; t += 3) {
    if (t && !(t & 4095)) yield;
    const a = to[I ? I.getX(t) : t], b = to[I ? I.getX(t + 1) : t + 1], c = to[I ? I.getX(t + 2) : t + 2]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  const out = new THREE.BufferGeometry();
  for (let a = 0; a < names.length; a++) { const at = geo.attributes[names[a]], s = at.itemSize, S = new Float32Array(sums[a]);
    for (let id = 0; id < m; id++) {
      if (id && !(id & 4095)) yield;
      if (names[a] === 'normal') { const l = Math.hypot(S[id * 3], S[id * 3 + 1], S[id * 3 + 2]) || 1; S[id * 3] /= l; S[id * 3 + 1] /= l; S[id * 3 + 2] /= l; } else for (let j = 0; j < s; j++) S[id * s + j] /= count[id]; }
    out.setAttribute(names[a], new THREE.BufferAttribute(S, s)); }
  out.setIndex(m > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
  out.computeBoundingSphere(); out.computeBoundingBox();
  out.userData.from = tn / 3; out.userData.tris = idx.length / 3;
  return out;
}
// An instanced mesh as it stands after its places were set: one with nothing in it is not drawn at all (it would still go through the renderer,
// and through the shadow pass), and one with something in it knows where they all are, so it's left out when none of them is in sight.
export function settle(im) {
  im.visible = im.count > 0; if (!im.visible) return;
  im.instanceMatrix.needsUpdate = true; if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere(); im.computeBoundingSphere(); im.frustumCulled = true;
}
