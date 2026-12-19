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
  // Keep shared geometry, but give each neighbourhood its own bounds.
  // A tree in the sun's shadow map used to pull in every tree in town.
  const blocks = new Map();
  for (const t of plots) {
    const key = Math.floor(t.x / 82) + ',' + Math.floor(t.z / 82);
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key).push(t);
  }
  const spray = kind === 'birch' && typeof document !== 'undefined' ? birchSpray() : null;
  const models = tree.prims.map(pr => ({
    geo: pr.geometry.clone().translate(-w / 2, 0, -d / 2),
    mat: spray && pr.slot === 'leafcard' ? spray : pr.material,
    leaves: pr.slot.endsWith('card'),
  }));
  const ring = (i, o, y, mat) => ({
    geo: new THREE.RingGeometry(i, o, 24).rotateX(-Math.PI / 2).translate(0, y, 0), mat
  });
  const bases = [ring(0, .45, .012, M.darkTrim), ring(.39, .46, .015, M.metal), ring(.23, .25, .016, M.trim)];
  const hue = climate.canopy || climate.grass;
  const leaf = new THREE.Color(...hue)
    .multiplyScalar(1 / Math.max(0.01, ...hue))
    .lerp(new THREE.Color(1, 0.93, 0.64), 0.38);
  const matrix = new THREE.Matrix4(),
    color = new THREE.Color();
  for (const block of blocks.values()) {
    const make = ({ geo, mat }, shadow) => {
      const mesh = new THREE.InstancedMesh(geo, mat, block.length);
      mesh.name = 'avenue/' + kind;
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    const parts = models.map(m => ({ im: make(m, true), leaves: m.leaves }));
    const collars = bases.map(m => make(m, false));
    for (const [i, t] of block.entries()) {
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
}
