// Draws vehicles: each catalogue type's model (assets/vehicles.json → 'veh_<id>' in the
// asset library), instanced, fitted to its type's box at its logical position, heading and
// (for the one being ridden) pitch and lean. Paint per vehicle; taxis and limousines wear their own.
import { share } from './share.js';
import * as THREE from 'three';
import { TYPES } from '../gen/vehicles.js';
import { PAINTS_VEHICLE } from './props.js';
import { coarse, settle } from './lod.js';

const MAX = 120, NEAR = 60, MID = 200, CELLS = [0, 0.07, 0.24], ONE = new THREE.Vector3(1, 1, 1);      // (a pixel is about 8 cm across at 60 m and 26 cm at 200 m)
export class VehicleView {
  constructor(lib) {
    this.group = new THREE.Group(); this.group.name = 'vehicles';
    this.types = {};
    for (const T of Object.values(TYPES)) {
      const v = lib ? [...lib.variants.values()].find(x => x.kind === 'veh_' + T.id) : null;
      const prims = v ? v.prims : [{ geometry: new THREE.BoxGeometry(T.L, T.H * 0.6, T.W).translate(T.L / 2, T.H * 0.5, T.W / 2), material: new THREE.MeshStandardMaterial({ color: 0x999999 }), tinted: true }];
      const dims = v ? v.dims : [T.L, T.W, T.H];
      const fit = new THREE.Matrix4().makeScale(T.L / dims[0], T.H / dims[2], T.W / dims[1]).premultiply(new THREE.Matrix4().makeTranslation(-T.L / 2, 0, -T.W / 2));
      this.types[T.id] = { T, fit, prims };
    }
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YZX'); this._c = new THREE.Color(); this._v = new THREE.Vector3(); this._fr = new THREE.Frustum(); this._pm = new THREE.Matrix4(); this._sp = new THREE.Sphere(); this._t0 = 0;
  }
  // t: 0 the model as it is; 1, 2 the same made of fewer triangles (render/lod.js), for the ones too far off to tell. Those are made a part at a
  // time, a few milliseconds a frame; until a type's are ready (null) it's drawn as it is.
  meshesFor(K, t = 0) {
    const Q = K.tier ||= [null, null, null]; if (Q[t]?.meshes) return Q[t].meshes;
    const W = Q[t] ||= { geos: [], meshes: null };
    if (t) { while (W.geos.length < K.prims.length) { if (performance.now() - this._t0 > 3) return null; const g = K.prims[W.geos.length].geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      W.geos.push(t === 2 && g.boundingSphere.radius < 0.22 ? null : coarse(g, CELLS[t])); } }      // (from that far a handle or a mirror is nothing at all)
    W.meshes = []; K.prims.forEach((pr, k) => { const geo = t ? W.geos[k] : share(pr.geometry); if (!geo) return;
      const im = new THREE.InstancedMesh(geo, pr.material, MAX);
      im.count = 0; im.castShadow = t < 2; im.receiveShadow = true;
      if (pr.tinted) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
      this.group.add(im); W.meshes.push({ im, tinted: pr.tinted });
    });
    return W.meshes;
  }
  // list: [{ type, pos (render space), facing, pitch?, roll?, colour }]. With cam set (main.js), one that's out of sight isn't drawn, and how far each is picks its tier.
  update(list) {
    const n = {}, cam = this.cam, eye = cam?.position; this._t0 = performance.now();
    if (cam) this._fr.setFromProjectionMatrix(this._pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const v of list) {
      const K = this.types[v.type || 'speeder']; if (!K) continue;
      const d = eye ? Math.hypot(v.pos[0] - eye.x, v.pos[1] - eye.y, v.pos[2] - eye.z) : 0;
      if (cam && d > 40) { this._sp.center.set(v.pos[0], v.pos[1] + K.T.H / 2, v.pos[2]); this._sp.radius = K.T.L + d * 0.12; if (!this._fr.intersectsSphere(this._sp)) continue; }      // (one close by is kept: its shadow may be in sight; wide of the view by a frame's turn of the head, since the camera's is last frame's)
      let t = d < NEAR ? 0 : d < MID ? 1 : 2, M = this.meshesFor(K, t); if (!M) M = this.meshesFor(K, t = 0);
      const id = K.T.id + '/' + t, i = n[id] ?? 0; if (i >= MAX) continue;
      // heading (sin f, cos f) is the model's +x: yaw f − 90°; then nose up (about z), lean (about x)
      this._e.set(v.roll || 0, v.facing - Math.PI / 2, v.pitch || 0);
      this._m.compose(this._v.set(v.pos[0], v.pos[1], v.pos[2]), this._q.setFromEuler(this._e), ONE).multiply(K.fit);
      const c = K.T.paint || PAINTS_VEHICLE[((v.colour % PAINTS_VEHICLE.length) + PAINTS_VEHICLE.length) % PAINTS_VEHICLE.length];
      for (const { im, tinted } of M) { im.setMatrixAt(i, this._m); if (tinted) im.setColorAt(i, this._c.setRGB(c[0], c[1], c[2])); }
      n[id] = i + 1;
    }
    for (const K of Object.values(this.types)) if (K.tier) K.tier.forEach((W, t) => { if (W?.meshes) for (const { im, tinted } of W.meshes) {
      im.count = n[K.T.id + '/' + t] || 0; settle(im); if (tinted && im.instanceColor && im.count) im.instanceColor.needsUpdate = true; } });
  }
}
