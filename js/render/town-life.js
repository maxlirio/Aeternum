import * as T from 'three';
import { MeshBuilder } from './meshbuilder.js';
import { coffeeStand } from '../gen/routine.js';
import { metroFor, trainAt } from '../gen/metro.js';
import { townSociety } from '../gen/society.js';
import { wearMap } from './weathering.js';

const steel = new T.MeshStandardMaterial({
  roughness: 0.52,
  metalness: 0.36,
  roughnessMap: wearMap(),
  vertexColors: true,
});
const light = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const glass = new T.MeshStandardMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.29,
  roughness: 0.12,
  metalness: 0.56,
  depthWrite: false,
});
const dark = 0x152531,
  iron = 0x364551,
  alloy = 0xbfc8c2,
  ivory = 0xe4e1ce,
  gold = 0xf0ab41,
  cyan = 0x79f3df;
export function kit() {
  const root = new T.Group(),
    mesh = new MeshBuilder();
  const box = (x, y, z, w, h, l, c, m = steel) =>
    mesh.box(m, x - w / 2, y - h / 2, z - l / 2, x + w / 2, y + h / 2, z + l / 2, new T.Color(c).toArray());
  const finish = () => {
    for (const m of mesh.build()) {
      m.castShadow = m.material === steel;
      m.receiveShadow = true;
      root.add(m);
    }
    return root;
  };
  return { root, box, finish };
}
function board(parent, x, y, z, yaw, w, h, title, small = '', color = '#7af1de') {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#10202c';
  ctx.fillRect(0, 0, 768, 192);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 18, 192);
  ctx.font = 'bold 76px system-ui';
  ctx.fillStyle = '#f4f5ec';
  ctx.fillText(title.toUpperCase(), 48, small ? 94 : 120, 680);
  if (small) {
    ctx.font = 'bold 40px system-ui';
    ctx.fillStyle = color;
    ctx.fillText(small.toUpperCase(), 51, 155, 675);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
  m.position.set(x, y, z);
  m.rotation.y = yaw;
  parent.add(m);
}
function train(line, accent) {
  const { root, box, finish } = kit(),
    panels = [];
  box(0, -0.19, 0, 2.88, 0.36, 12.54, iron);
  box(0, 0, 0, 2.8, 0.04, 12.25, 0x647681);
  box(0, 2.52, 0, 2.93, 0.21, 12.46, ivory);
  box(0, 2.72, 0, 2.56, 0.23, 9.75, iron);
  for (const side of [-1, 1]) {
    const end = side * 6.04;
    box(0, 0.37, end, 2.83, 0.76, 0.44, accent);
    box(0, 1.55, end, 2.71, 1.63, 0.24, dark);
    box(0, 1.52, side * 6.17, 2.36, 1.22, 0.03, 0x376373);
    box(0, 2.22, end, 2.79, 0.38, 0.51, iron);
    board(
      root,
      0,
      2.24,
      side * 6.31,
      side === 1 ? 0 : Math.PI,
      1.9,
      0.29,
      line.code + '  ' + line.stops[side > 0 ? 1 : 0].name,
    );
    for (const x of [-0.86, 0.86]) box(x, 0.57, side * 6.276, 0.64, 0.081, 0.04, 0xf1ffea, light);
    box(side * 1.1, 2.37, 0, 0.061, 0.083, 11.7, 0xffefca, light);
    box(side * 1.39, 2.29, 0, 0.12, 0.25, 11.83, accent);
    for (const [z, w] of [
      [0, 3.7],
      [-4.66, 2.33],
      [4.66, 2.33],
    ]) {
      box(side * 1.39, 0.46, z, 0.12, 0.9, w, ivory);
      box(side * 1.46, 0.29, z, 0.044, 0.26, w, accent);
      box(side * 1.385, 1.53, z, 0.048, 1.32, w, 0x416776, glass);
      for (const f of [-0.48, 0.48, 0]) box(side * 1.39, 1.56, z + w * f, 0.13, 1.36, 0.094, iron);
      box(side * 1.06, 0.46, z, 0.48, 0.18, w - 0.3, 0x31505a);
      box(side * 1.21, 0.83, z, 0.2, 0.6, w - 0.3, 0x31505a);
    }
    box(-0.34, 1.2, side * 2.61, 0.05, 2.4, 0.05, gold);
    for (const z of [-2.65, 2.65])
      for (const f of [-1, 1]) {
        const panel = kit();
        panel.box(0, 1.09, 0, 0.09, 2.17, 0.77, accent);
        panel.box(0.057 * side, 1.42, 0, 0.029, 1.07, 0.58, dark);
        panel.box(0.074 * side, 1.42, 0, 0.02, 0.98, 0.49, 0x365065);
        panel.box(0.087 * side, 0.69, 0, 0.023, 0.037, 0.63, cyan, light);
        panel.finish();
        root.add(panel.root);
        panels.push({ m: panel.root, f, z, side });
      }
  }
  finish();
  return {
    root,
    update(t) {
      const { d, doors } = trainAt(line, t);
      root.position.z = d;
      for (const { m, f, z, side } of panels)
        m.position.set(side * 1.48, 0, z + f * (0.389 + (side > 0 ? 0.79 * doors : 0)));
    },
  };
}
function metro(line, accent) {
  const { root, box, finish } = kit(),
    len = line.len;
  root.position.set(...line.at(0, 0));
  root.rotation.y = line.yaw;
  const car = train(line, accent);
  root.add(car.root);
  box(0, -0.93, len / 2, 1.68, 0.74, len + 18, iron);
  for (const x of [-0.8, 0.8]) {
    box(x, -0.56, len / 2, 0.18, 0.28, len + 18, alloy);
    box(1.08 * x, -0.77, len / 2, 0.06, 0.08, len + 18, accent);
  }
  for (const [x, d] of line.supports) {
    if (d < 9 || d > len - 9) continue;
    box(-x, -3.83, d, 0.72, 5.8, 0.93, iron);
    box(-x / 2, -1.56, d, x + 0.68, 0.66, 1.07, alloy);
    box(-x, -5.6, d, 0.83, 0.13, 1.03, gold);
  }
  for (const [i, stop] of line.stops.entries()) {
    const { side, curb, d } = stop,
      width = curb - 0.56;
    box(1.57 + width / 2, -0.22, d, width, 0.44, 12, iron);
    box(1.57 + width / 2, -0.055, d, width, 0.11, 12, alloy);
    box(1.77, 0.006, d, 0.22, 0.015, 11.89, gold);
    for (const n of [-5.45, 0, 5.45]) {
      box(curb + 0.64, -2, d + n, 0.29, 8.84, 0.29, iron);
      box(curb + 0.64, 0.72, d + n, 0.36, 0.12, 0.36, accent);
    }
    box(curb + 0.64, 1.09, d, 0.08, 0.079, 11.1, alloy);
    box(curb + 0.64, 0.62, d, 0.053, 0.91, 10.96, 0x3c8390, glass);
    box(1.68 + width / 2, 2.99, d, width + 0.42, 0.16, 12.64, accent);
    box(2.15, 2.87, d, 0.09, 0.047, 11.8, 0xfff4d4, light);
    box(curb + 0.33, 2.12, d, 0.13, 1.03, 5.3, dark);
    board(root, curb + 0.25, 2.12, d, -Math.PI / 2, 5.1, 0.98, stop.name, line.code + '   /   ' + line.name);
    board(root, curb + 0.405, 2.12, d, Math.PI / 2, 5.1, 0.98, stop.name, line.industry + '   /   ' + line.name);
    for (let j = 0; j < 36; j++) {
      const v = d + side * (15 - (11 * (j + 0.5)) / 36),
        y = -6.25 + ((j + 1) * 6.25) / 36;
      box(curb, y - 0.17, v, 1.79, 0.34, 0.315, iron);
      box(curb, y, v, 1.81, 0.032, 0.3, j % 6 === 0 ? gold : alloy);
      if (j % 4 === 0) for (const f of [-1, 1]) box(curb + f * 0.85, y + 0.46, v, 0.056, 1.02, 0.058, alloy);
    }
    for (const f of [-1, 1]) {
      const bar = new T.Mesh(new T.BoxGeometry(0.068, 0.068, 12.66), new T.MeshStandardMaterial({ color: gold }));
      bar.rotation.x = side * Math.atan2(6.25, 11);
      bar.position.set(curb + f * 0.85, -2.13, d + side * 9.5);
      root.add(bar);
    }
    box(curb + 0.95, -4.73, d + 15.6 * side, 0.1, 3.32, 0.12, iron);
    box(curb + 0.95, -3.27, d + 15.6 * side, 0.78, 0.76, 0.13, accent);
    board(root, curb + 0.95, -3.27, d + 15.7 * side, side > 0 ? 0 : Math.PI, 0.73, 0.54, line.code);
  }
  finish();
  return { root, update: car.update };
}
function dispenser(industry) {
  const { root, box, finish } = kit();
  box(0, 0.92, 0, 0.96, 1.84, 0.63, dark);
  box(0, 0.435, -0.354, 0.87, 0.87, 0.115, 0xa75837);
  for (const side of [-1, 1]) box(0.424 * side, 1.26, -0.368, 0.076, 0.85, 0.12, alloy);
  box(0, 1.45, -0.384, 0.86, 0.17, 0.15, iron);
  box(0, 1.33, -0.336, 0.13, 0.12, 0.12, alloy);
  box(0, 0.928, -0.367, 0.69, 0.042, 0.17, 0xbdc8bd);
  for (let j = 0; j < 8; j++) box(-0.27 + j * 0.075, 0.957, -0.392, 0.025, 0.012, 0.12, iron);
  for (let j = -1; j < 2; j++) box(0.3, 1.2 + 0.1 * j, -0.338, 0.087, 0.064, 0.028, j ? gold : cyan, light);
  board(root, 0, 1.68, -0.34, Math.PI, 0.82, 0.22, 'Coffee', industry + '   /   staff');
  box(0, 1.855, -0.15, 1.06, 0.08, 1.05, gold);
  return finish();
}
export class TownLife {
  constructor(parent) {
    this.group = new T.Group();
    parent.add(this.group);
  }
  update(pop, t, pos) {
    const { s, planet } = pop;
    if (this.s !== s) {
      this.group.traverse((o) => {
        o.geometry?.dispose();
        if (o.material && ![steel, glass, light].includes(o.material)) {
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      this.group.clear();
      this.s = s;
      this.kiosks = [];
      const line = metroFor(planet, s);
      const accent = [0x007c86, 0xe26532, 0x21709a, 0xaa3747][s.seed[0] % 4];
      this.metro = line ? metro(line, accent) : null;
      if (this.metro) this.group.add(this.metro.root);
      const kit = dispenser(townSociety(planet, s)?.industryLabel || 'Local');
      for (const b of s.buildings) {
        const stand = coffeeStand(planet, s, b);
        if (!stand) continue;
        const o = kit.clone();
        o.position.set(...stand.cabinet.pos);
        o.rotation.y = stand.counter.facing;
        this.group.add(o);
        this.kiosks.push(o);
      }
    }
    this.group.visible = Math.hypot(pos[0] - s.cx, pos[2] - s.cz) < s.R + 920;
    if (!this.group.visible) return;
    this.metro?.update(t);
    for (const o of this.kiosks) o.visible = Math.hypot(pos[0] - o.position.x, pos[2] - o.position.z) < 86;
  }
}
