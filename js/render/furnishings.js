// Furniture additions in metres, in the same local frame as the prop library.
import * as T from 'three';
import { kit } from './town-life.js';

function fridge() {
  const shell = kit(),
    shutter = kit(),
    meal = kit(),
    b = shell.box;
  b(0, 0.95, 0.65, 0.8, 1.9, 0.1, 0x304450);
  for (const s of [-1, 1]) b(0.374 * s, 0.95, 0.35, 0.055, 1.9, 0.7, 0xbbc9c8);
  b(0, 0.32, 0.335, 0.72, 0.64, 0.67, 0x778f93);
  b(0, 1.665, 0.34, 0.71, 0.47, 0.67, 0xb6c6c6);
  b(0, 1.72, -0.02, 0.32, 0.1, 0.04, 0x0c2e3b);
  b(-0.08, 1.72, -0.049, 0.112, 0.03, 0.02, 0x58e8d3);
  for (const h of [0.65, 0.99, 1.34]) {
    b(0, h, 0.33, 0.71, 0.031, 0.59, 0xd4eded);
    b(0, h + 0.018, 0.035, 0.7, 0.032, 0.052, 0x81a5ab);
    for (let j = 0; j < 4; j++) {
      if (h === 1.34 || (h === 0.99 && j === 1)) continue;
      const x = -0.255 + j * 0.17;
      b(x, h + 0.123, 0.21, 0.115, 0.2, 0.155, [0xd07831, 0x78ad72, 0xad4551, 0xecd5a2][j]);
      b(x, h + 0.161, 0.21, 0.119, 0.058, 0.159, 0xffedcf);
      b(x, h + 0.231, 0.21, 0.073, 0.029, 0.097, 0x2d3c51);
    }
  }
  for (let j = 0; j < 11; j++) b(0, 0.123 + j * 0.022, 0, 0.58, 0.011, 0.017, 0x354e5c);
  shutter.box(0, 1.045, -0.019, 0.7, 0.81, 0.051, 0xbcd2d6);
  for (let j = 0; j < 12; j++) shutter.box(0, 0.76 + j * 0.058, -0.046, 0.692, 0.007, 0.006, 0x668389);
  shutter.box(0, 0.684, -0.067, 0.41, 0.043, 0.07, 0x193743);
  meal.box(-0.085, 1.113, 0.154, 0.105, 0.187, 0.105, 0xe39b35);
  meal.box(-0.085, 1.142, 0.154, 0.106, 0.055, 0.106, 0xffe0a8);
  meal.box(-0.085, 1.22, 0.154, 0.062, 0.027, 0.062, 0x265246);
  return [shell.finish(), shutter.finish(), meal.finish()];
}
function screen() {
  const { box, finish } = kit();
  box(0, 1.028, 0.46, 0.567, 0.316, 0.006, 0x092938);
  for (let i = 0; i < 8; i++) {
    const w = 0.087 + 0.089 * (1 + Math.cos(i * 2.7));
    box(-0.25 + w / 2, 1.142 - i * 0.029, 0.451, w, 0.009, 0.006, i % 3 === 1 ? 0xe79746 : 0x74e2da);
  }
  for (let i = 0; i < 7; i++) {
    const h = 0.04 + 0.062 * (1 + Math.sin(i * 2));
    box(0.093 + i * 0.026, 0.924 + h / 2, 0.451, 0.016, h, 0.006, i % 2 ? 0x429dba : 0x5ad6cd);
  }
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 12; i++)
      box(-0.19 + i * 0.034, 0.772, 0.156 + 0.034 * j, 0.03, 0.009, 0.027, i === 11 ? 0xfc9c54 : 0x41525b);
  return [finish()];
}

const templates = new Map();
function parts(kind) {
  if (!templates.has(kind)) {
    const groups = kind === 'desk' ? screen() : fridge();
    templates.set(
      kind,
      groups.map((g) => g.children[0]),
    );
  }
  return templates.get(kind);
}
export class Furnishings {
  constructor() {
    this.items = [];
    this.active = new Map();
  }
  add(pr, b, frame, L, D) {
    const [o, u, v] = frame;
    const m = new T.Matrix4().set(...[u[0], 0, v[0], o[0], 0, 1, 0, o[1], u[2], 0, v[2], o[2], 0, 0, 0, 1]);
    m.multiply(new T.Matrix4().makeTranslation(L / 2, 0, 0));
    const scales = pr.kind === 'desk' ? [L / 1.5, pr.h / 0.75, D / 0.75] : [L / 0.8, pr.h / 1.9, D / 0.7];
    m.scale(new T.Vector3(...scales));
    this.items.push({ m, pr, b, p: [o[0], o[2]], y: o[1] });
  }
  build(group) {
    this.batches = [];
    for (const kind of ['desk', 'fridge']) {
      const items = this.items.filter((i) => i.pr.kind === kind);
      if (!items.length) continue;
      const list = parts(kind).map((part) => {
        const mesh = new T.InstancedMesh(part.geometry, part.material, items.length);
        mesh.frustumCulled = false;
        mesh.count = 0;
        group.add(mesh);
        return mesh;
      });
      this.batches.push({ list, items, visible: [] });
    }
  }
  update(visible) {
    for (const batch of this.batches || []) {
      const { list, items } = batch;
      batch.visible = items.filter(visible);
      for (const m of list) {
        m.count = batch.visible.length;
        batch.visible.forEach((item, i) => m.setMatrixAt(i, item.m));
        m.instanceMatrix.needsUpdate = true;
      }
    }
    this.active.clear();
  }
  animate(agents) {
    const active = new Map(),
      taken = new Set();
    for (const a of agents)
      if (a.task === 'fridge' && !a.clip) {
        const open =
          T.MathUtils.smoothstep(a.elapsed, 0.51, 1.42) * T.MathUtils.smoothstep(a.remaining, 1.27, 2.26);
        if (a.elapsed > 2.77) taken.add(a.seg.place.prop);
        active.set(a.seg.place.prop, Math.max(active.get(a.seg.place.prop) || 0, open));
      }
    if (active.size || this.active.size)
      for (const { list, visible } of this.batches || []) {
        if (list.length < 2) continue;
        visible.forEach(({ m, pr }, i) => {
          const u = active.get(pr) || 0;
          const M = m
            .clone()
            .multiply(new T.Matrix4().makeTranslation(0, 1.45 * u, 0))
            .multiply(new T.Matrix4().makeScale(1, 1 - u * 0.997, 1));
          list[1].setMatrixAt(i, M);
          list[2].setMatrixAt(i, taken.has(pr) ? m.clone().makeScale(0, 0, 0) : m);
        });
        list[1].instanceMatrix.needsUpdate = list[2].instanceMatrix.needsUpdate = true;
      }
    this.active = active;
  }
  release() {
    for (const { list } of this.batches || []) for (const m of list) m.dispose();
  }
}
