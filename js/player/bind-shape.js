import { Vector3, Matrix3, BufferAttribute } from 'three';

// Map positions and authored normals together. reshape always writes q,
// returning false at vertices outside the fitted region.
export function fitBindShape(mesh, fitted, space, reshape) {
  const src = mesh.geometry;
  const inverse = space.clone().invert();
  const normalIn = new Matrix3().getNormalMatrix(space);
  const normalOut = new Matrix3().getNormalMatrix(inverse);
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
    if (!reshape(p, q)) continue;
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
      reshape(t, axes[j]);
      axes[j].sub(q)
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
