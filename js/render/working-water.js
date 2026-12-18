import * as T from 'three';
import { MeshBuilder } from './meshbuilder.js';
import { angler } from './angling.js';
import { wearMap } from './weathering.js';
import { Wake } from './boats.js';
import { shoal } from './marine.js';

const V = (...args) => new T.Vector3(...args);
const col = (n) => new T.Color(n).toArray();
const painted = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.57,
  roughnessMap: wearMap(),
  metalness: 0.19,
  side: T.DoubleSide,
});
const glass = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.64,
  roughness: 0.21,
  envMapIntensity: 1.7,
});
const glow = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const iron = 0x303e44,
  zinc = 0x839394,
  wood = 0x85573a,
  cream = 0xf2e2bf,
  brass = 0xf5ae45;
const palettes = [0x944735, 0xaf7a42, 0x285062, 0xb6b6a8, 0x6b8974, 0x316d77];
const batch = () => {
  const mb = new MeshBuilder(),
    root = new T.Group();
  const box = (x, y, z, w, h, l, color, m = painted) =>
    mb.box(m, x - w / 2, y - h / 2, z - l / 2, x + w / 2, y + h / 2, z + l / 2, col(color));
  const finish = () => {
    for (const mesh of mb.build()) root.add(mesh);
    return root;
  };
  return { mb, root, box, finish };
};
function sign(root, label, width, height, x, y, z, yaw) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#16303c';
  ctx.fillRect(0, 0, 768, 96);
  ctx.fillStyle = '#edab50';
  ctx.fillRect(0, 0, 21, 96);
  ctx.fillRect(747, 0, 21, 96);
  ctx.font = 'bold 55px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4f6df';
  ctx.fillText(label.toUpperCase(), 384, 68, 690);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({ map, side: T.DoubleSide }),
  );
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  root.add(mesh);
}
function riverDistrict(port) {
  const { root, mb, box, finish } = batch(),
    crew = [];
  root.position.set(port.x, 0, port.z);
  root.rotation.y = port.yaw;
  for (const lot of port.lots) {
    const { edge, side, v, top, wide, size, floor, h, style, key } = lot;
    const wall = palettes[style],
      trim = style % 3 === 2 ? brass : cream;
    // Build each group from the inboard edge out towards the town.
    const add = (u, y, z, w, b, l, c, m) => box(side * (edge + u), y, v + z, w, b, l, c, m);
    add(3.13, top - 0.28, 0, 6.26, 0.47, 15.08, iron);
    for (let k = 0; k < 30; k++)
      add(3.12, top - 0.042, k * 0.5 - 7.25, 6.24, 0.084, 0.485, k % 3 ? 0x947153 : 0x87674c);
    for (const z of [-6, -2, 2, 6]) {
      add(0.29, top - 1, z, 0.32, 3.6, 0.35, wood);
      add(0.29, top + 0.8, z, 0.35, 0.085, 0.38, brass);
      add(0.02, top - 0.68, z, 0.29, 1.38, 0.6, 0x15272d);
    }
    // Boxed foundations step with the hillside. Each upper storey has a
    // projecting sill, inset glazed panels, sunshades and escape balconies.
    const front = 5.6,
      mid = front + wide / 2;
    add(mid, floor - 3.6, 0, wide, 7.2, size, 0x555c5b);
    add(mid, floor + h / 2, 0, wide, h, size, wall);
    add(mid, floor + h + 0.13, 0, wide + 0.84, 0.26, size + 0.73, iron);
    for (let j = 0; j < h / 3.5; j++) {
      const y = floor + 3.5 * j;
      add(mid, y + 0.18, 0, wide + 0.17, 0.26, size + 0.25, trim);
      for (let k = -1; k <= 1; k++) {
        const z = k * size * 0.293;
        add(front - 0.05, y + 1.69, z, 0.15, 1.92, 2.62, iron);
        for (const l of [-0.606, 0.606])
          add(
            front - 0.14,
            y + 1.69,
            z + l,
            0.056,
            1.66,
            1.126,
            (j + k + style) % 5 ? 0x335565 : 0xf1aa57,
            (j + k + style) % 5 ? glass : glow,
          );
        add(front - 0.26, y + 2.74, z, 0.62, 0.13, 2.88, trim);
      }
      for (const end of [-1, 1])
        for (const a of [-1, 0, 1]) {
          const x = mid + a * wide * 0.295;
          add(x, y + 1.75, end * (size / 2 + 0.05), 1.93, 1.75, 0.1, iron);
          add(x, y + 1.75, end * (size / 2 + 0.12), 1.66, 1.44, 0.06, 0x305054, glass);
          add(x, y + 2.72, end * (size / 2 + 0.23), 2.12, 0.12, 0.54, trim);
        }
      if (j && style % 2) {
        add(front - 0.7, y + 0.25, 0, 1.57, 0.18, size * 0.68, iron);
        add(front - 1.41, y + 1.34, 0, 0.07, 0.09, size * 0.68, trim);
        for (let k = -3; k <= 3; k++) add(front - 1.41, y + 0.77, k * size * 0.11, 0.07, 1.1, 0.08, zinc);
      }
    }
    if (style % 3) {
      add(mid + 1, floor + h + 0.85, -1.2, 3.6, 1.37, 4, style % 2 ? iron : zinc);
      for (let i = 0; i < 8; i++) add(mid - 0.83, floor + h + 0.51 + i * 0.115, -1.2, 0.07, 0.046, 3.82, cream);
      add(mid, floor + h + 1.73, 2, 0.16, 3.66, 0.16, zinc);
      add(mid, floor + h + 3.6, 2, 0.23, 0.13, 0.23, 0xff4422, glow);
    } else {
      for (const s of [-1, 1]) {
        const A = side * (edge + mid),
          B = A + s * (wide * 0.5 + 0.53),
          Y = floor + h + 0.22;
        mb.quad(
          painted,
          [
            [A, Y + 2.6, v - size / 2 - 0.38],
            [A, Y + 2.6, v + size / 2 + 0.38],
            [B, Y, v + size / 2 + 0.38],
            [B, Y, v - size / 2 - 0.38],
          ],
          [s * 0.4, 0.91, 0],
          [
            [0, 0],
            [0, 1],
            [1, 1],
            [1, 0],
          ],
          col(0x304650),
        );
      }
      add(mid, floor + h + 1, 0, wide * 0.55, 1.8, size - 0.1, wall);
    }
    add(5.3, top + 1.28, 0, 0.12, 2.56, 2.2, 0x293338);
    add(5.18, top + 1.26, 0, 0.075, 2.33, 1.85, wood);
    const canopy = style % 2 ? 0xe0843b : 0x208d91;
    for (let k = -5; k <= 5; k++) add(4.19, top + 2.86, k * 0.59, 2.77, 0.16, 0.59, k % 4 ? canopy : cream);
    for (const k of [-1, 1]) add(2.86, top + 1.43, k * 3.1, 0.078, 2.82, 0.078, iron);
    for (let k = 0; k < 3; k++) {
      const z = 4.87 + (k === 1 ? 1 : 0);
      add(3.55, top + 0.42 + (k === 2 ? 0.87 : 0), z, 0.89, 0.83, 0.91, k ? wood : wall);
      for (const off of [-0.27, 0.27])
        add(3.55, top + 0.42 + (k === 2 ? 0.87 : 0), z + off, 0.92, 0.84, 0.053, iron);
    }
    add(1.03, top + 1.74, -6.7, 0.093, 3.52, 0.093, iron);
    add(1.03, top + 3.54, -6.7, 0.4, 0.37, 0.4, 0xffdd99, glow);
    if ((key < 0.46 && crew.length < 7) || (Math.abs(v) === 54 && side === 1)) {
      const a = angler(Math.floor(key * 4096));
      a.root.position.set(side * (edge + 0.56), top + 0.036, v);
      a.root.rotation.y = (-side * Math.PI) / 2;
      root.add(a.root);
      crew.push(a);
      add(0.92, top + 0.27, 0.96, 0.59, 0.54, 0.52, canopy);
    }
    if (Math.abs(v) === 54 || Math.abs(v) === 24)
      sign(
        root,
        Math.abs(v) === 54 ? port.town.name : 'RIVER MARKET',
        6,
        0.8,
        side * (edge + 2.78),
        top + 3.15,
        v,
        (-side * Math.PI) / 2,
      );
  }
  finish();
  return {
    root,
    update(t, d) {
      for (const a of crew) {
        a.root.visible = d < 178;
        if (a.root.visible) a.update(t);
      }
    },
  };
}

// ISO-style containers, with recessed ends, locks and ribbed sides.
function container(box, x, y, z, k) {
  const red = [0x9d3c2c, 0x2a6877, 0xc17838, 0x3f596a, 0x769587, 0x924b2d][k % 6];
  box(x, y + 1.14, z, 2.29, 2.28, 5.78, red);
  for (const s of [-1, 1]) {
    for (let j = -6; j <= 6; j++) box(x + s * 1.15, y + 1.16, z + j * 0.416, 0.063, 2.02, 0.073, red);
    for (const o of [0.06, 2.22]) box(x + s * 1.14, y + o, z, 0.117, 0.12, 5.84, iron);
    for (const o of [-0.8, -0.18, 0.18, 0.8]) box(x + o, y + 1.14, z + s * 2.895, 0.046, 1.99, 0.06, zinc);
    box(x + s * 1.187, y + 1.65, z + 1.5, 0.025, 0.42, 1.24, cream);
  }
}
function freighter(h, sea) {
  const { root: hull, mb, box, finish } = batch(),
    root = new T.Group();
  const wake = new Wake();
  root.add(hull, wake.mesh);
  const frames = [
    [-16, 3.7],
    [-13, 4.4],
    [7.3, 4.4],
    [11, 3.9],
    [14.3, 2.4],
    [17, 0.18],
  ];
  const quad = (pts, c) => {
    const n = V(...pts[1])
      .sub(V(...pts[0]))
      .cross(V(...pts[2]).sub(V(...pts[1])))
      .normalize();
    mb.quad(
      painted,
      pts,
      n.toArray(),
      [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0],
      ],
      col(c),
    );
  };
  for (let i = 1; i < frames.length; i++) {
    const [z, w] = frames[i - 1],
      [u, b] = frames[i];
    quad(
      [
        [-w, 3, z],
        [-b, 3, u],
        [b, 3, u],
        [w, 3, z],
      ],
      0x6f7779,
    );
    for (const s of [-1, 1])
      for (const [y, Y, t, T, c] of [
        [-2.5, 0.43, 0.73, 0.93, 0x993325],
        [0.43, 2.56, 0.93, 1, 0x16364a],
        [2.56, 2.74, 1, 1, brass],
        [2.74, 3.28, 1, 1, iron],
      ]) {
        const a = [
          [w * s * t, y, z],
          [w * s * T, Y, z],
          [b * s * T, Y, u],
          [b * s * t, y, u],
        ];
        quad(s === 1 ? a : a.reverse(), c);
      }
  }
  box(0, 1, -15.9, 7.32, 4.54, 0.21, iron);
  box(0, 1.33, 16.97, 0.39, 3.84, 0.085, iron);
  for (const z of [-5.72, 0.3, 6.32])
    for (const x of [-2.44, 0, 2.44]) {
      const k = Math.abs(Math.round(34 * z + x * 11)) + (h.serial % 6);
      container(box, x, 3.04, z, k);
      if (k % 4) container(box, x, 5.37, z, k + 2);
    }
  box(0, 5.3, -11.74, 6.07, 4.6, 6.12, cream);
  box(0, 7.68, -11.28, 8.65, 0.29, 6.54, iron);
  box(0, 8.76, -11.3, 7.9, 1.89, 5.7, cream);
  box(0, 9.89, -11.3, 8.42, 0.39, 6.29, cream);
  for (const s of [-1, 1]) {
    for (let j = -3; j <= 3; j++) box(j * 1.08, 8.97, -11.3 + 2.86 * s, 0.94, 1.03, 0.09, 0x193446, glass);
    for (let j = -2; j <= 2; j++) box(s * 3.95, 8.97, -11.29 + 1.07 * j, 0.09, 1.02, 0.93, 0x193446, glass);
    box(4.14 * s, 9.99, -8.62, 0.35, 0.22, 0.35, s > 0 ? 0xed352a : 0x22ee98, glow);
    box(3.45 * s, 5.9, -13.4, 0.84, 5.7, 1.22, iron);
    box(3.45 * s, 7.84, -13.4, 0.89, 0.52, 1.24, 0xd54e31);
    box(3.94 * s, 4.06, 0, 0.066, 0.085, 20, zinc);
    for (let j = -5; j <= 5; j++) box(3.94 * s, 3.53, j * 2, 0.063, 1.07, 0.064, zinc);
    sign(hull, 'K E S T R E L   /   ' + h.serial, 7, 0.99, s * 4.42, 1.99, 0.1, (s * Math.PI) / 2);
  }
  box(0, 11.8, -11.6, 0.24, 4.08, 0.24, iron);
  box(0, 13.8, -11.6, 0.22, 0.28, 0.22, 0xff4433, glow);
  box(0, 11.16, -11.6, 3.66, 0.092, 0.14, iron);
  for (const x of [-1.53, 1.53]) box(x, 11.75, -11.6, 0.085, 1.32, 0.085, zinc);
  box(0, 3.62, 11.4, 3.7, 1.24, 2, iron);
  for (const x of [-1, 1]) box(x, 4.38, 11.4, 0.6, 0.42, 1.78, brass);
  finish();
  const radar = new T.Mesh(new T.BoxGeometry(2.2, 0.24, 0.35), new T.MeshStandardMaterial({ color: cream }));
  radar.position.set(0, 12.51, -11.6);
  hull.add(radar);
  let prev = null;
  return {
    root,
    hull,
    update(t, d, h, wave) {
      const bob = wave(h.x, h.z, 23) * 0.6,
        fore = wave(h.x + 13 * h.s, h.z + 13 * h.c, 23);
      hull.position.set(h.x, sea + bob, h.z);
      hull.rotation.set((bob - fore) / 17, h.yaw, 0.013 * Math.sin(0.86 * t), 'YXZ');
      radar.rotation.y = t * 2.2;
      wake.update(
        {
          pos: [h.x, sea, h.z],
          facing: h.yaw,
          speed: h.speed,
          depth: 23,
          water: { y: sea },
          T: { L: 34, W: 8.5 },
          v: h,
        },
        wave,
        prev == null ? 0 : Math.max(0, t - prev),
      );
      prev = t;
    },
  };
}
function terminal({ town, dock, yaw }) {
  const { root, box, finish } = batch();
  root.position.set(dock.x, dock.top, dock.z);
  root.rotation.y = yaw;
  box(0, -0.61, 0, 16, 1.22, 104, iron);
  box(0, -0.11, 0, 15.86, 0.22, 103.94, zinc);
  for (let i = -6; i <= 6; i++)
    for (const s of [-1, 1]) {
      box(s * 7.48, -3.82, i * 8, 0.8, 7.73, 0.92, iron);
      box(s * 7.48, 0.26, i * 8, 0.88, 0.53, 0.89, brass);
      box(s * 7.99, -1.89, i * 8, 0.46, 3.71, 1.32, 0x1b2020);
    }
  for (let i = 0; i < 6; i++)
    for (let j = 0; j <= i % 3; j++) container(box, 5.3, j * 2.31, -23 + 6.21 * i, i + 2 * j);
  for (const z of [24, 32]) {
    for (const x of [-5, 5]) box(x, 7, z, 0.69, 14, 0.77, brass);
    box(-13, 14, z, 42, 1.27, 1, brass);
    box(-13, 14.83, z, 42, 0.31, 0.19, iron);
  }
  box(5, 14.7, 28, 4.93, 3.2, 9, iron);
  box(-6.8, 12, 24, 3, 3, 3.17, cream);
  box(-6.81, 12.5, 24, 3.1, 1.41, 3.27, 0x275167, glass);
  sign(root, town.name, 8, 1.12, -5.55, 10.13, 28, -Math.PI / 2);
  finish();
  const trolley = batch();
  trolley.box(0, 13.66, 0, 3.97, 0.76, 9, iron);
  for (const z of [-2.44, 2.44]) for (const x of [-0.74, 0.74]) trolley.box(x, 11.5, z, 0.05, 4.5, 0.05, iron);
  trolley.box(0, 9.31, 0, 2.65, 0.39, 6.19, brass);
  container(trolley.box, 0, 6.86, 0, 2);
  root.add(trolley.finish());
  return {
    root,
    update(t, d, h) {
      const u = h?.outreach ?? 0;
      trolley.root.position.set(-28 * u, 0, 28);
    },
  };
}

export class WorkingWater {
  constructor() {
    this.group = new T.Group();
    this.parts = new Map();
    this.group.name = 'Working waterfront';
  }
  update(boats, pos, t, wave) {
    const shown = new Set(),
      [x, y, z] = pos;
    const show = (key, make, d, arg) => {
      shown.add(key);
      let item = this.parts.get(key);
      if (!item) {
        item = make();
        this.parts.set(key, item);
        this.group.add(item.root);
      }
      item.update(t, d, arg, wave);
    };
    for (const a of boats.ports) show(a.id, () => riverDistrict(a), Math.hypot(x - a.x, z - a.z));
    for (const h of boats.freight) {
      const d = Math.hypot(x - h.x, z - h.z);
      if (d < 1860) show('freight' + h.id, () => freighter(h, boats.sea), d, h);
    }
    for (const b of boats.berths) {
      const h = boats.freight.find((f) => f.id === b.laneId && Math.hypot(b.dock.x - f.x, b.dock.z - f.z) < 58);
      show('terminal' + b.id, () => terminal(b), Math.hypot(x - b.dock.x, z - b.dock.z), h);
    }
    for (const j of boats.piers)
      if (j.fishKey) {
        const d = Math.hypot(x - j.x, z - j.z);
        if (d < 184)
          show(
            'fishing' + j.fishKey,
            () => {
              const seed = Math.abs(Math.round(j.x * 17 + j.z));
              const a = angler(seed, boats.sea - j.top);
              const X = j.x + j.s * 21.76,
                Z = j.z + j.c * 21.76;
              a.root.position.set(X, j.top + 0.03, Z);
              a.root.rotation.y = Math.atan2(j.s, j.c);
              return {
                root: a.root,
                update(t, d, h, wave) {
                  a.update(t, wave(X + j.s * 6.29, Z + j.c * 6.29, 14));
                },
              };
            },
            d,
          );
      }
    for (const pod of boats.schools) {
      const d = Math.hypot(x - pod.x, z - pod.z);
      if (d < 205) show('shoal' + pod.seed, () => shoal(pod, boats.p), d, { pos, freight: boats.freight });
    }
    for (const [id, item] of this.parts)
      if (!shown.has(id)) {
        this.group.remove(item.root);
        this.parts.delete(id);
        item.root.traverse((o) => {
          o.geometry?.dispose();
          if (o.material?.map) o.material.map.dispose();
          if (o.material && ![painted, glow, glass].includes(o.material)) o.material.dispose();
        });
      }
  }
}
