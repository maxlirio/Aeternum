import * as T from 'three';
import { plateFinish } from './plate-finish.js';
import { zoneOf } from '../game/outfits.js';
const V = T.Vector3,
  Q = T.Quaternion;
const originals = new WeakMap(),
  finishes = new WeakMap();

// Bend only the struck panel, in bind space, so the depression follows
// animation. Clones of the soldier normally share the same buffer geometry.
function dent(actor, record) {
  const panel = actor.getObjectByName(record.panel);
  if (!panel?.isSkinnedMesh) return;
  let original = originals.get(actor);
  if (!original) originals.set(actor, (original = new Map()));
  if (!original.has(panel)) {
    original.set(panel, panel.geometry);
    panel.geometry = panel.geometry.clone();
  }
  const g = panel.geometry,
    attr = g.attributes.position,
    base = original.get(panel).attributes.position;
  const center = new V(...record.center),
    axis = new V(...record.axis),
    p = new V(),
    rest = new V(),
    affected = [];
  const before = new T.BufferAttribute(new Float32Array(attr.count * 3), 3);
  for (let i = 0; i < attr.count; i++) {
    p.fromBufferAttribute(g.attributes.normal, i);
    before.setXYZ(i, p.x, p.y, p.z);
  }
  const tangent = new V(...(record.tangent || [1, 0, 0])).projectOnPlane(axis);
  if (tangent.lengthSq() < 0.01) tangent.set(0, 1, 0).projectOnPlane(axis);
  tangent.normalize();
  const across = new V().crossVectors(axis, tangent);
  for (let j = 0; j < base.count; j++) {
    const delta = p.fromBufferAttribute(base, j).sub(center);
    if (Math.abs(delta.dot(axis)) > 0.022) continue;
    const x = delta.dot(tangent) / 0.06,
      y = delta.dot(across) / 0.046;
    // Wider, shallower buckling around a flattened, slightly skewed strike
    // face. The displaced metal is visible in silhouette and moving light.
    const u = x + 0.17 * y,
      v = y - 0.12 * x * x;
    const r = Math.sqrt(u * u + v * v);
    if (r >= 1) continue;
    const k =
      0.009 * (1 - T.MathUtils.smoothstep(r, 0.14, 1)) +
      0.0024 * Math.max(0, 1 - Math.max(Math.abs(u) * 2.4, Math.abs(v) * 3));
    // Successive strikes can deepen the same crease, but must not push a
    // thin shell all the way through the body underneath.
    rest.fromBufferAttribute(base, j);
    p.fromBufferAttribute(attr, j).sub(rest).addScaledVector(axis, -k).clampLength(0, 0.013).add(rest);
    attr.setXYZ(j, p.x, p.y, p.z);
    affected.push(j);
  }
  attr.needsUpdate = true;
  clusters.delete(g);
  // Preserve the authored split normals and baked seams on the rest of
  // the suit. Only the small deformed area needs a new surface normal.
  g.computeVertexNormals();
  const normals = g.attributes.normal;
  for (const j of affected) {
    p.fromBufferAttribute(normals, j);
    if (p.lengthSq() > 0.5) before.setXYZ(j, p.x, p.y, p.z);
  }
  g.setAttribute('normal', before);
  g.computeBoundingSphere();
}

export function clearDamage(actor) {
  for (const [panel, base] of originals.get(actor) || []) {
    panel.geometry.dispose();
    panel.geometry = base;
  }
  originals.delete(actor);
  for (const finish of finishes.get(actor)?.values() || []) finish.dispose();
  finishes.delete(actor);
}
export function attachDamage(actor, record) {
  if (!record.panel && record.at && record.q) record = recoverMark(actor, record);
  if (!record?.panel || !record.center || !record.axis) return;
  const panel = actor.getObjectByName(record.panel);
  if (!panel?.isSkinnedMesh) return;
  if (record.kind === 'dent') dent(actor, record);
  let plates = finishes.get(actor);
  if (!plates) finishes.set(actor, (plates = new Map()));
  if (!plates.has(panel)) plates.set(panel, plateFinish(panel));
  plates.get(panel).add(record);
}

// Rigid armour triangles on the same bone share one transform. Move the ray
// into bind space once for each bone. Test blended joints in their posed shape.
const clusters = new WeakMap();
function clustersOf(g) {
  if (clusters.has(g)) return clusters.get(g);
  const { skinIndex: I, skinWeight: W, position: P } = g.attributes,
    groups = new Map();
  const n = g.index?.count || P.count,
    p = new V();
  for (let i = 0; i < n; i += 3) {
    const a = g.index ? g.index.getX(i) : i,
      b = g.index ? g.index.getX(i + 1) : i + 1,
      c = g.index ? g.index.getX(i + 2) : i + 2;
    const id = I.getX(a);
    const rigid = id === I.getX(b) && id === I.getX(c) && W.getX(a) === 1 && W.getX(b) === 1 && W.getX(c) === 1;
    const key = rigid ? id : -1;
    let group = groups.get(key);
    if (!group) {
      group = { box: new T.Box3(), indices: [] };
      groups.set(key, group);
    }
    group.indices.push(a, b, c);
    if (rigid)
      group.box
        .expandByPoint(p.fromBufferAttribute(P, a))
        .expandByPoint(p.fromBufferAttribute(P, b))
        .expandByPoint(p.fromBufferAttribute(P, c));
  }
  clusters.set(g, groups);
  return groups;
}
// Reuse each skinned vertex for all adjacent triangles during this hit.
function blendedVertex(o) {
  const g = o.geometry,
    sk = o.skeleton;
  const { position: P, skinIndex: I, skinWeight: W } = g.attributes;
  const cache = new Float32Array(P.count * 3),
    seen = new Uint8Array(P.count),
    matrices = [];
  return (i, v) => {
    if (seen[i]) return v.fromArray(cache, i * 3);
    const x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i);
    v.set(0, 0, 0);
    for (let j = 0; j < 4; j++) {
      const w = W.getComponent(i, j);
      if (!w) continue;
      const k = I.getComponent(i, j);
      const e = (matrices[k] ??= o.bindMatrixInverse
        .clone()
        .multiply(sk.bones[k].matrixWorld)
        .multiply(sk.boneInverses[k])
        .multiply(o.bindMatrix).elements);
      v.x += w * (x * e[0] + y * e[4] + z * e[8] + e[12]);
      v.y += w * (x * e[1] + y * e[5] + z * e[9] + e[13]);
      v.z += w * (x * e[2] + y * e[6] + z * e[10] + e[14]);
    }
    seen[i] = 1;
    v.toArray(cache, i * 3);
    return v;
  };
}
function cast(o, ray, hits, through) {
  const g = o.geometry,
    sk = o.skeleton,
    P = g.attributes.position;
  const a = new V(),
    b = new V(),
    c = new V(),
    pt = new V(),
    basis = new T.Matrix4(),
    inverse = new T.Matrix4();
  let best = ray.far,
    result;
  for (const [k, { box, indices }] of clustersOf(g)) {
    basis.copy(o.matrixWorld);
    if (k >= 0)
      basis
        .multiply(o.bindMatrixInverse)
        .multiply(sk.bones[k].matrixWorld)
        .multiply(sk.boneInverses[k])
        .multiply(o.bindMatrix);
    const r = ray.ray.clone().applyMatrix4(inverse.copy(basis).invert());
    if (k >= 0 && !r.intersectsBox(box)) continue;
    const vertex = k < 0 ? blendedVertex(o) : null;
    for (let i = 0; i < indices.length; i += 3) {
      const u = indices[i],
        v = indices[i + 1],
        w = indices[i + 2];
      if (vertex) {
        vertex(u, a);
        vertex(v, b);
        vertex(w, c);
      } else {
        a.fromBufferAttribute(P, u);
        b.fromBufferAttribute(P, v);
        c.fromBufferAttribute(P, w);
      }
      const enters = r.intersectTriangle(a, b, c, true, pt);
      if (!enters && !(through && r.intersectTriangle(c, b, a, true, pt))) continue;
      const distance = pt.applyMatrix4(basis).distanceTo(ray.ray.origin);
      if (!enters) {
        if (distance > through.distance) {
          through.distance = distance;
          through.hit = { point: pt.clone(), face: { a: u, b: v, c: w }, object: o };
        }
        continue;
      }
      if (distance < ray.near || distance >= best) continue;
      best = distance;
      result = { distance, point: pt.clone(), face: { a: u, b: v, c: w }, object: o };
    }
  }
  if (result) hits.push(result);
}

// Trace once at full extension. Keep the furthest back face even if the
// point stops short of it: the lining of a coat is not an exit wound.
// No material changes until the combat rules accept the hit.
export function stabContact(actor, prop) {
  if (!actor?.visible) return false;
  const { tip, grip, adv } = prop.userData.meta;
  const start = prop.localToWorld(new V(0, 0, grip[2] + .095));
  const end = prop.localToWorld(new V(...tip));
  const direction = end.clone().sub(start);
  const length = direction.length();
  const ray = new T.Raycaster(start, direction.normalize(), 0, length);
  const hits = [], back = { distance: 0 };
  actor.updateMatrixWorld(true);
  actor.traverseVisible(o => { if (o.isSkinnedMesh) cast(o, ray, hits, back); });
  const front = hits.sort((a, b) => a.distance - b.distance)[0];
  if (!front) return false;
  const tangent = new V(1, 0, 0).applyQuaternion(prop.getWorldQuaternion(new Q()));
  const mark = panelMark(front, direction, adv, 'puncture', tangent);
  const zone = zoneOf(front.object.userData.name || front.object.name)?.key;
  const wound = { p: front.point.toArray(), d: direction.toArray(), mark,
    armour: ['plates', 'helm', 'feet', 'pack'].includes(zone) };
  if (back.distance > front.distance + .04 && back.distance <= length) {
    wound.exit = panelMark(back.hit, direction.clone().negate(), adv, 'puncture', tangent);
  }
  return { a: start.toArray(), b: end.toArray(), wound };
}

// Keep a bounded history on the victim identity across detail changes.
// The same pool of character meshes can serve many different people.
const wounds = new WeakMap();
export function leaveWound(actor, victim, wound) {
  if (!actor || !victim || !wound) return;
  let marks = wounds.get(victim);
  if (!marks) wounds.set(victim, marks = []);
  for (const mark of [wound.mark, wound.exit]) {
    if (!mark?.panel) continue;
    if (marks.length >= 16) marks.shift();
    marks.push(mark);
    attachDamage(actor, mark);
  }
}

export function restoreWounds(actor, victim) {
  for (const mark of wounds.get(victim) || []) attachDamage(actor, mark);
}

// Intersect the posed, visible surface. A hit on an aim-assist volume alone
// must never generate a mark on a different body part.
export function surfaceImpact(actor, start, end, id) {
  if (!actor) return;
  const a = new V(...start),
    d = new V(...end).sub(a),
    length = d.length();
  if (length < 0.001) return;
  d.normalize();
  const ray = new T.Raycaster(a, d, Math.max(0, length - 0.86), length + 0.38);
  actor.updateMatrixWorld(true);
  const hits = [];
  actor.traverseVisible((o) => {
    if (!o.isSkinnedMesh) return;
    cast(o, ray, hits);
  });
  const hit = hits.sort((a, b) => a.distance - b.distance)[0];
  if (!hit) return;
  const { object: o, point } = hit;
  const result = { p: point.toArray(), d: d.toArray() };
  const zone = zoneOf(o.userData.name || o.name)?.key;
  if (!['plates', 'helm', 'feet', 'pack'].includes(zone)) return result;
  const mark = panelMark(hit, d, id);
  if (mark) {
    result.mark = mark;
    attachDamage(actor, mark);
  }
  return result;
}

// Earlier saves stored chips and scratches relative to the hit bone. Recover
// the exact panel near that point, without guessing if the outfit changed.
function recoverMark(actor, record) {
  const bone = actor.getObjectByName(record.bone);
  if (!bone) return;
  actor.updateMatrixWorld(true);
  const basis = bone.getWorldQuaternion(new Q()).multiply(new Q().fromArray(record.q));
  const normal = new V(0, 0, 1).applyQuaternion(basis);
  const start = bone.localToWorld(new V(...record.at)).addScaledVector(normal, 0.015);
  const ray = new T.Raycaster(start, normal.clone().negate(), 0, 0.031),
    hits = [];
  actor.traverseVisible((o) => {
    if (o.isSkinnedMesh && ['plates', 'helm', 'feet', 'pack'].includes(zoneOf(o.userData.name || o.name)?.key))
      cast(o, ray, hits);
  });
  const near = hits.sort((a, b) => Math.abs(a.distance - 0.016) - Math.abs(b.distance - 0.016))[0];
  if (near) return panelMark(near, ray.ray.direction, null, record.kind, new V(1, 0, 0).applyQuaternion(basis));
}

function panelMark({ object: o, point, face }, d, id, storedKind, storedTangent) {
  const verts = [face.a, face.b, face.c].map((i) => o.getVertexPosition(i, new V()).applyMatrix4(o.matrixWorld));
  const tri = new T.Triangle(...verts),
    n = tri.getNormal(new V());
  if (n.dot(d) > 0) n.negate();
  const weights = tri.getBarycoord(point, new V());
  if (!weights) return;
  const w = weights.toArray(),
    j = [face.a, face.b, face.c][w.indexOf(Math.max(...w))];
  const bone = o.skeleton.bones[o.geometry.attributes.skinIndex.getX(j)];
  const kind =
    storedKind ||
    (/hammer|maul|mace/.test(id)
      ? 'dent'
      : Math.abs(n.dot(d)) < 0.46 || /blade|knife|sword|axe/.test(id)
        ? 'graze'
        : 'chip');
  const x = (storedTangent || d).clone().projectOnPlane(n);
  if (x.lengthSq() < 1e-6) x.set(Math.abs(n.x) < 0.8 ? 1 : 0, Math.abs(n.x) < 0.8 ? 0 : 1, 0).projectOnPlane(n);
  x.normalize();
  const q = new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, new V().crossVectors(n, x), n));
  const mark = {
    kind,
    bone: bone.name,
    at: bone.worldToLocal(point.clone().addScaledVector(n, 0.001)).toArray(),
    q: bone.getWorldQuaternion(new Q()).invert().multiply(q).toArray(),
  };
  if (o.name) {
    const position = o.geometry.attributes.position;
    const base = [face.a, face.b, face.c].map((i) => new V().fromBufferAttribute(position, i));
    const center = base.reduce((v, p, i) => v.addScaledVector(p, w[i]), new V());
    mark.panel = o.name;
    mark.center = center.toArray();
    const normal = new T.Triangle(...base).getNormal(new V());
    const worldEdge = verts[1].clone().sub(verts[0]).normalize();
    const localEdge = base[1].clone().sub(base[0]).normalize();
    const across = new V().crossVectors(normal, localEdge);
    const tangent = across
      .multiplyScalar(x.dot(new V().crossVectors(n, worldEdge)))
      .addScaledVector(localEdge, x.dot(worldEdge))
      .normalize();
    mark.axis = normal.toArray();
    mark.tangent = tangent.toArray();
  }
  return mark;
}
