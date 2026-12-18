import { Vector3, Matrix3, BufferAttribute, MathUtils } from 'three';

// Work in the common bind frame. The exports pack armour, trim and cloth
// separately, sometimes in the same mesh as the boots. One continuous
// deformation keeps coincident seams and the padding underneath together.
const fitted = new WeakMap();
const smooth = MathUtils.smoothstep;
function reshape(p, out) {
  const x = Math.abs(p.x),
    y = p.y,
    z = p.z;
  // In the rest pose the upper arm slopes down at 45 degrees from
  // (±.19, .47, 0). Fade out before the cuff, chest, pack and helmet.
  const arm = (x - 0.19 + 0.47 - y) * Math.SQRT1_2;
  const cap =
    smooth(x, 0.117, 0.214) *
    smooth(y, 0.26, 0.388) *
    (1 - smooth(arm, 0.086, 0.211)) *
    (1 - smooth(y, 0.5, 0.575)) *
    (1 - smooth(Math.abs(z), 0.119, 0.178));
  return out.set(
    p.x - Math.sign(p.x) * 0.016 * cap * smooth(x, 0.19, 0.27),
    y - 0.008 * cap * smooth(y, 0.446, 0.51),
    z * (1 - 0.26 * cap),
  );
}

// A ring of the field pack's webbing was exported on each forearm.
// Rebuild it from the neighbouring rings, including the torso weights.
// Use triangle adjacency so mirrored strips and repacked indices work too.
function repairStraps(src, sk, space) {
  const { position, normal, skinIndex, skinWeight } = src.attributes;
  const index = src.index,
    v = new Vector3(),
    bad = new Map();
  if (!index) return src;
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(space);
    if (
      Math.abs(v.x) > 0.32 &&
      v.y > 0.12 &&
      v.y < 0.23 &&
      sk.bones[skinIndex.getX(i)].name.startsWith('lowerarm')
    )
      bad.set(i, new Set());
  }
  if (!bad.size) return src;
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    for (const a of tri) if (bad.has(a)) for (const b of tri) if (!bad.has(b)) bad.get(a).add(b);
  }
  const dst = src.clone();
  const p = new Vector3(),
    n = new Vector3(),
    t = new Vector3();
  for (const [i, near] of bad) {
    if (!near.size) continue;
    p.set(0, 0, 0);
    n.set(0, 0, 0);
    for (const j of near) {
      p.add(t.fromBufferAttribute(position, j));
      n.add(t.fromBufferAttribute(normal, j));
    }
    p.divideScalar(near.size);
    n.normalize();
    dst.attributes.position.setXYZ(i, p.x, p.y, p.z);
    dst.attributes.normal.setXYZ(i, n.x, n.y, n.z);
    const j = near.values().next().value;
    for (let c = 0; c < 4; c++) {
      dst.attributes.skinIndex.setComponent(i, c, skinIndex.getComponent(j, c));
      dst.attributes.skinWeight.setComponent(i, c, skinWeight.getComponent(j, c));
    }
  }
  dst.computeBoundingBox();
  dst.computeBoundingSphere();
  return dst;
}

export function fitShoulders(mesh) {
  if (!mesh.isSkinnedMesh) return;
  const src = mesh.geometry;
  if (fitted.has(src)) {
    mesh.geometry = fitted.get(src);
    return;
  }
  const sk = mesh.skeleton;
  const pelvis = sk.bones.findIndex((b) => b.name === 'pelvis');
  if (pelvis < 0) return;
  const space = sk.boneInverses[pelvis].clone().multiply(mesh.bindMatrix);
  const inverse = space.clone().invert();
  const normalIn = new Matrix3().getNormalMatrix(space);
  const normalOut = new Matrix3().getNormalMatrix(inverse);
  if (/^Pack_strap/.test(mesh.name)) {
    mesh.geometry = repairStraps(src, sk, space);
    fitted.set(src, mesh.geometry);
    fitted.set(mesh.geometry, mesh.geometry);
    return;
  }
  const { position, normal } = src.attributes;
  const p = new Vector3(),
    q = new Vector3(),
    n = new Vector3(),
    t = new Vector3();
  const jac = new Matrix3(),
    axes = [new Vector3(), new Vector3(), new Vector3()];
  let pos, norm;
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(space);
    if (p.y < 0.26 || p.y > 0.575 || Math.abs(p.x) < 0.117 || Math.abs(p.z) > 0.178) continue;
    if (reshape(p, q).equals(p) && Math.abs(p.z) > 0.00001) continue;
    if (!pos) {
      pos = new BufferAttribute(new Float32Array(position.count * 3), 3);
      norm = new BufferAttribute(new Float32Array(normal.count * 3), 3);
      for (let j = 0; j < position.count; j++) {
        t.fromBufferAttribute(position, j).toArray(pos.array, 3 * j);
        t.fromBufferAttribute(normal, j).toArray(norm.array, 3 * j);
      }
    }
    // Transform the authored normals by the local derivative. Rebuilding
    // normals from triangles would expose every UV split and panel edge.
    for (let j = 0; j < 3; j++) {
      t.copy(p).setComponent(j, p.getComponent(j) + 0.0001);
      reshape(t, axes[j])
        .sub(q)
        .multiplyScalar(10000)
        .toArray(jac.elements, 3 * j);
    }
    n.fromBufferAttribute(normal, i)
      .applyNormalMatrix(normalIn)
      .applyNormalMatrix(jac.invert().transpose())
      .applyNormalMatrix(normalOut);
    q.applyMatrix4(inverse);
    pos.setXYZ(i, q.x, q.y, q.z);
    norm.setXYZ(i, n.x, n.y, n.z);
  }
  if (pos) {
    const geometry = src.clone();
    geometry.setAttribute('position', pos);
    geometry.setAttribute('normal', norm);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    mesh.geometry = geometry;
    fitted.set(geometry, geometry);
  }
  fitted.set(src, mesh.geometry);
}
