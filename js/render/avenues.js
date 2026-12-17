import { birchSpray } from './foliage-spray.js';
import * as THREE from 'three';
import { plantAvenues } from '../gen/street-trees.js';

export function avenues(group, lib, s, planet, lamps, M) {
  // Use narrow crowns near the facades. Preserve each planet's leaf hue.
  const climate = planet.climate;
  const kind = climate?.warm > 0.69 ? 'palm' : climate?.warm < 0.39 ? 'spruce' : 'birch';
  const tree = [...lib.variants.values()].find((v) => v.kind === 'tree_' + kind);
  if (!tree) return;
  const plots = plantAvenues(s, planet, lamps);
  if (!plots.length) return;
  const [w, d, h] = tree.dims;
  const make = (geo, mat, shadow = true) => {
    const mesh = new THREE.InstancedMesh(geo, mat, plots.length);
    mesh.name = 'avenue/' + kind;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const spray = kind === 'birch' && typeof document !== 'undefined' ? birchSpray() : null;
  const parts = tree.prims.map((pr) => ({
    im: make(
      pr.geometry.clone().translate(-w / 2, 0, -d / 2),
      spray && pr.slot === 'leafcard' ? spray : pr.material,
    ),
    leaves: pr.slot.endsWith('card'),
  }));
  const ring = (i, o, y, m) =>
    make(new THREE.RingGeometry(i, o, 24).rotateX(-Math.PI / 2).translate(0, y, 0), m, false);
  const collars = [
    ring(0, 0.45, 0.012, M.darkTrim),
    ring(0.39, 0.46, 0.015, M.metal),
    ring(0.23, 0.25, 0.016, M.trim),
  ];
  const hue = climate.canopy || climate.grass;
  const leaf = new THREE.Color(...hue)
    .multiplyScalar(1 / Math.max(0.01, ...hue))
    .lerp(new THREE.Color(1, 0.93, 0.64), 0.38);
  const matrix = new THREE.Matrix4(),
    color = new THREE.Color();
  for (const [i, t] of plots.entries()) {
    const scale = t.size / h,
      side = Math.min(0.52, scale * 0.84);
    matrix.makeRotationY(t.angle).scale(new THREE.Vector3(side, scale, side));
    matrix.setPosition(t.x - s.cx, t.y - 0.05, t.z - s.cz);
    for (const { im, leaves } of parts) {
      im.setMatrixAt(i, matrix);
      if (leaves) im.setColorAt(i, color.copy(leaf).multiplyScalar(t.tint * 0.78));
      else if (kind === 'birch') im.setColorAt(i, color.setRGB(0.48, 0.42, 0.36));
    }
    matrix.makeTranslation(t.x - s.cx, t.y, t.z - s.cz);
    for (const im of collars) im.setMatrixAt(i, matrix);
  }
}
