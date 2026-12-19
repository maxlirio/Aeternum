import { bikeFit, hoverGap, steering, liftPods } from '../gen/hover.js';
import { LiftWash } from './lift-wash.js';
import { coachwork } from './coachwork.js';
// The same instance frame drives the shell, steering rack and lift exhaust.
// Catalogue meshes fill in for types without custom bodywork.
import { share } from './share.js';
import * as THREE from 'three';
import { TYPES } from '../gen/vehicles.js';
import { PAINTS_VEHICLE } from './props.js';
import { coarse, settle } from './lod.js';

const MAX = 120, NEAR = 42, MID = 155, CELLS = [0, 0.06, 0.20], ONE = new THREE.Vector3(1, 1, 1);      // (a pixel is about 6 cm across at 42 m and 20 cm at 155 m)
export class VehicleView {
  constructor(lib) {
    this.group = new THREE.Group(); this.group.name = 'vehicles';
    this.wash = new LiftWash(this.group);
    this._bars = new THREE.Matrix4();
    this._spin = new THREE.Matrix4();
    this.types = {};
    for (const T of Object.values(TYPES)) {
      const v = lib ? [...lib.variants.values()].find(x => x.kind === 'veh_' + T.id) : null;
      const body=coachwork(T);
      const prims = body || (v ? v.prims : [{ geometry: new THREE.BoxGeometry(T.L, T.H * 0.6, T.W).translate(T.L / 2, T.H * 0.5, T.W / 2), material: new THREE.MeshStandardMaterial({ color: 0x999999 }), tinted: true }]);
      const dims = v && !body ? v.dims : [T.L, T.W, T.H];
      const fit = new THREE.Matrix4().makeScale(T.L / dims[0], T.H / dims[2], T.W / dims[1]).premultiply(new THREE.Matrix4().makeTranslation(-T.L / 2, 0, -T.W / 2));
      const b = T.kind === 'bike' ? bikeFit(T) : null;
      const pivot = b && new THREE.Matrix4().makeTranslation(b.pivot,0,0);
      this.types[T.id] = { T, fit, prims, pods: liftPods(T), pivot,
        fromPivot: pivot && pivot.clone().invert().multiply(fit) };
    }
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YZX'); this._c = new THREE.Color(); this._v = new THREE.Vector3(); this._fr = new THREE.Frustum(); this._pm = new THREE.Matrix4(); this._sp = new THREE.Sphere(); this._t0 = 0;
  }
  // t: 0 the model as it is; 1, 2 the same made of fewer triangles (render/lod.js), for the ones too far off to tell. Those are made a part at a
  // time, a few milliseconds a frame; until a type's are ready (null) it's drawn as it is.
  meshesFor(K, t = 0) {
    const Q = K.tier ||= [null, null, null]; if (Q[t]?.meshes) return Q[t].meshes;
    const W = Q[t] ||= { geos: [], meshes: null };
    const until = this._t0 + 1.5;
    while (t && W.geos.length < K.prims.length) {
      if (performance.now() >= until) return null;
      const g = K.prims[W.geos.length].geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (t === 2 && g.boundingSphere.radius < 0.22) { W.geos.push(null); continue; }
      const simplified = coarse(g, CELLS[t], until);
      if (!simplified) return null;
      W.geos.push(simplified);
    }
    W.meshes = []; K.prims.forEach((pr, k) => { const geo = t ? W.geos[k] : share(pr.geometry); if (!geo) return;
      const im = new THREE.InstancedMesh(geo, pr.material, MAX);
      im.count = 0; im.castShadow = t < 2; im.receiveShadow = true;
      if (pr.tinted) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
      this.group.add(im); W.meshes.push({ im, tinted: pr.tinted, steers: pr.steers });
    });
    return W.meshes;
  }
  // list: [{ type, pos (render space), facing, pitch?, roll?, colour }]. With cam set (main.js), one that's out of sight isn't drawn, and how far each is picks its tier.
  update(list, dt = 1/60) {
    this.wash.begin(dt);
    this.close=false;
    const n = {}, cam = this.cam, eye = cam?.position; this._t0 = performance.now();
    if (cam) this._fr.setFromProjectionMatrix(this._pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const v of list) {
      const K = this.types[v.type || 'speeder']; if (!K) continue;
      const d = eye ? Math.hypot(v.pos[0] - eye.x, v.pos[1] - eye.y, v.pos[2] - eye.z) : 0;
      if (d < 26) this.close=true;
      if (cam && d > 40) { this._sp.center.set(v.pos[0], v.pos[1] + K.T.H / 2, v.pos[2]); this._sp.radius = K.T.L + d * 0.12; if (!this._fr.intersectsSphere(this._sp)) continue; }      // (one close by is kept: its shadow may be in sight; wide of the view by a frame's turn of the head, since the camera's is last frame's)
      this._e.set(v.roll || 0, v.facing - Math.PI / 2, v.pitch || 0);
      this._m.compose(this._v.set(v.pos[0], v.pos[1] + hoverGap, v.pos[2]), this._q.setFromEuler(this._e), ONE);
      if (d < NEAR && !v.dead) this.wash.draw(K.pods, this._m, v, d);
      if (v.damaged) continue; // The damage renderer supplies the deformed shell.
      if (K.pivot) this._bars.copy(this._m).multiply(K.pivot).multiply(this._spin.makeRotationY(steering(v))).multiply(K.fromPivot);
      this._m.multiply(K.fit);
      let t = d < NEAR ? 0 : d < MID ? 1 : 2, M = this.meshesFor(K, t); if (!M) M = this.meshesFor(K, t = 0);
      const id = K.T.id + '/' + t, i = n[id] ?? 0; if (i >= MAX) continue;
      const c = K.T.paint || PAINTS_VEHICLE[((v.colour % PAINTS_VEHICLE.length) + PAINTS_VEHICLE.length) % PAINTS_VEHICLE.length];
      for (const { im, tinted, steers } of M) { im.setMatrixAt(i, steers ? this._bars : this._m); if (tinted) im.setColorAt(i, this._c.setRGB(c[0], c[1], c[2])); }
      n[id] = i + 1;
    }
    this.wash.end();
    for (const K of Object.values(this.types)) if (K.tier) K.tier.forEach((W, t) => { if (W?.meshes) for (const { im, tinted } of W.meshes) {
      im.count = n[K.T.id + '/' + t] || 0; settle(im); if (tinted && im.instanceColor && im.count) im.instanceColor.needsUpdate = true; } });
  }
}
