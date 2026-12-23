import { Vector3 as V, Matrix4 } from 'three';

// Keep support vertices on the actual outfit, including the helmet, chin,
// shoulder plates and collar. Shared geometries only need one bind-space scan.
const cache = new WeakMap(),
  profiles = new WeakMap();
const dirs = [];
for (let x = -1; x <= 1; x++)
  for (let y = -1; y <= 1; y++)
    for (let z = -1; z <= 1; z++) if (x || y || z) dirs.push(new V(x, y, z).normalize());
function extremes(mesh) {
  const g = mesh.geometry;
  if (cache.has(g)) return cache.get(g);
  const { position, skinIndex } = g.attributes,
    p = new V(),
    groups = new Map();
  for (let i = 0; i < position.count; i++) {
    const index = skinIndex.getX(i),
      bone = mesh.skeleton.bones[index].name;
    const high = /head|jaw|neck|eye/.test(bone) || /^Helm/.test(mesh.name);
    if (!high && !/spine|pelvis|clavicle/.test(bone)) continue;
    if (!groups.has(index)) groups.set(index, { high, points: dirs.map(() => ({ score: -Infinity })) });
    const points = groups.get(index).points;
    p.fromBufferAttribute(position, i);
    for (let j = 0; j < dirs.length; j++) {
      const d = p.dot(dirs[j]);
      if (d > points[j].score) {
        points[j].score = d;
        points[j].i = i;
      }
    }
  }
  const list = [];
  for (const { high, points } of groups.values())
    for (const i of new Set(points.map((q) => q.i))) list.push({ high, i });
  cache.set(g, list);
  return list;
}

// Project the full length, width and height of each part of the actual gun.
// The muzzle, sight, magazine and buttstock rarely share the same cross section.
export function profile(gun, model) {
  const source = gun.children[0];
  if (!source) return [model.lo, model.hi];
  if (profiles.has(model)) return profiles.get(model);
  const bins = Array.from({ length: 16 }, () => [
    new V(Infinity, Infinity, Infinity),
    new V(-Infinity, -Infinity, -Infinity),
  ]);
  gun.updateWorldMatrix(true, true);
  const inverse = gun.matrixWorld.clone().invert(),
    v = new V(),
    m = new Matrix4();
  gun.traverse((o) => {
    if (!o.isMesh) return;
    m.multiplyMatrices(inverse, o.matrixWorld);
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      const bin = Math.floor((16 * (v.z - model.lo[2])) / (model.hi[2] - model.lo[2]));
      const [lo, hi] = bins[Math.max(0, Math.min(15, bin))];
      lo.min(v);
      hi.max(v);
    }
  });
  const out = bins.filter(([lo]) => isFinite(lo.x)).flatMap(([lo, hi]) => [lo.toArray(), hi.toArray()]);
  if (!out.length) return [model.lo, model.hi];
  profiles.set(model, out);
  return out;
}

export function weaponClearance(root) {
  const samples = [],
    head = [],
    body = [],
    axis = new V();
  // The wardrobe preview and an equipped character can change layers
  // without replacing the rig. Never measure against a detached outfit.
  let layers;
  function refresh() {
    const outfit = root.userData.outfit;
    const next = outfit?.on || root;
    if (layers === next) return;
    layers = next;
    samples.length = head.length = body.length = 0;
    // First-person mode hides the actor as a whole. Still sample the
    // equipped layers so switching back does not leave an empty cache.
    for (const child of root.children)
      child.traverseVisible((o) => {
        if (!o.isSkinnedMesh) return;
        for (const { i, high } of extremes(o)) {
          const p = new V();
          (high ? head : body).push(p);
          samples.push({ o, i, p, high });
        }
      });
  }
  const gaps = new Float32Array(16);
  function clear(gun, model, frame, at, shoulder, front, right, up, sightFit = 0) {
    refresh();
    if (!samples.length) return;
    for (const { o, i, p } of samples) o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld);
    const bounds = profile(gun, model),
      inverse = frame.clone().invert();
    // A positive separation on any plane proves clearance for that region.
    // Translate along the stock or away from the cheek, never through the head.
    function separate(region, normals, travel, pad) {
      // Treat the stock, receiver and optic separately at the cheek.
      // The clearance plane for a narrow stock need not clear the
      // widest part of a scope mounted further forward.
      const split = region === head;
      if (split) gaps.fill(Infinity);
      let distance = Infinity;

      for (const normal of normals) {
        const dot = normal.dot(travel);
        if (dot < 0.025) continue;
        let limit = -Infinity;
        for (const point of region) limit = Math.max(limit, normal.dot(point));
        if (region === body)
          limit = Math.max(limit, shoulder.dot(normal) + (root.userData.outfit ? 0.114 : 0.135));
        const { x, y, z } = axis.copy(normal).applyQuaternion(inverse);
        let base = Infinity;
        for (let i = 0; i < bounds.length; i += 2) {
          const lo = bounds[i],
            hi = bounds[i + 1];
          const near = x * (x < 0 ? hi : lo)[0] + y * (y < 0 ? hi : lo)[1] + z * (z < 0 ? hi : lo)[2];
          if (split) gaps[i / 2] = Math.min(gaps[i / 2], (limit + pad - near - normal.dot(at)) / dot);
          else base = Math.min(base, near);
        }
        if (split) continue;
        const gap = (limit + pad - base - normal.dot(at)) / dot;
        // Slide a long stock around the outside of the chest once it
        // would force the trigger elbow straight in a twist or flinch.
        const slope = region === body ? normal.dot(right) / dot : 0;
        const forward = gap <= 0.085 ? gap : 0.085 + (gap - 0.085) / (1 + 0.68 * slope);
        distance = Math.min(distance, forward);
      }
      if (split) {
        distance = 0;
        for (let i = 0; i < bounds.length / 2; i++) distance = Math.max(distance, gaps[i]);
      }
      if (distance > 0 && Number.isFinite(distance)) {
        at.addScaledVector(travel, distance);
        if (region === body && distance > 0.085) at.addScaledVector(right, (distance - 0.085) * 0.68);
      }
    }
    const n = (r, u, f) =>
      right.clone().multiplyScalar(r).addScaledVector(up, u).addScaledVector(front, f).normalize();
    const lateral = new V(-1, 0, 0).applyQuaternion(frame);
    const low = new V(0, -1, 0).applyQuaternion(frame);
    const side = (k) => lateral.clone().lerp(low, k).normalize();
    const cheeks = [
      lateral,
      side(0.23),
      side(0.48),
      side(0.72),
      low,
      n(0, -1, 1),
      front,
      n(0.5, 0, 1),
      n(1, 0, 1),
      n(2, 0, 1),
      n(1, -1, 1),
      n(1, -0.5, 1),
      right,
    ];
    // A raised pistol can be above the face even when its horizontal
    // projection overlaps the brow. Test along its actual barrel too.
    const bore = !gun.userData.meta.two && new V(0, 0, 1).applyQuaternion(frame);
    if (bore) cheeks.push(bore);
    // At full aim slide along the cheek without pulling the sight down.
    separate(head, cheeks, bore || n(1, -0.22 + 0.196 * sightFit, 0.17), 0.011);
    separate(
      body,
      [
        front,
        n(0.25, 0, 1),
        n(0.55, 0, 1),
        n(0.85, 0, 1),
        n(1.3, 0, 1),
        n(2, 0, 1),
        n(0.4, 0.46, 1),
        n(0.9, 0.5, 1),
        n(0, 0.45, 1),
        n(0.3, -0.3, 1),
      ],
      front,
      0.012,
    );
    // A stock pitching down moves back toward the chin as the suit pushes
    // it forward. Recheck against the final receiver, including its optic.
    separate(head, cheeks, bore || n(1, -0.08, 0.07), 0.011);
  }

  // Measure from the torso in the carrier frame. A tilted helmet or
  // extended jaw cannot be the anchor for hardware on the shoulder blades.
  clear.sling = (gun, model, frame, at, back) => {
    refresh();
    if (!samples.length) return;
    let limit = -Infinity;
    for (const { o, i, p, high } of samples) {
      if (o.userData.backpack || high) continue;
      o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld);
      limit = Math.max(limit, p.dot(back));
    }
    const { x, y, z } = axis.copy(back).applyQuaternion(frame.clone().invert());
    const bounds = profile(gun, model);
    let inner = Infinity;
    for (let j = 0; j < bounds.length; j += 2) {
      const lo = bounds[j],
        hi = bounds[j + 1];
      inner = Math.min(inner, x * (x < 0 ? hi : lo)[0] + y * (y < 0 ? hi : lo)[1] + z * (z < 0 ? hi : lo)[2]);
    }
    at.addScaledVector(back, limit + 0.012 - inner - at.dot(back));
  };
  return clear;
}
