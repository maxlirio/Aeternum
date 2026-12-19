import * as T from 'three';
import { kit } from './deck-kit.js';
import { RINGS, ringTurn } from '../gen/rings.js';

const white = 0xd1d7ce,
  copper = 0xb98858,
  frame = 0x203842,
  aqua = 0x68fff0,
  gold = 0xffe2ac;
const half = Math.PI / 2;
const rings = [0x67ccff, 0xb5ed7a, 0xffbc68];
const plantColors = [0x326543, 0x5f9148, 0x819d44, 0x498763, 0x30684c];

// Seed each clump by location. Leaves are separate curved blades that catch
// the light on both sides of the growing rack.
export function crop(K, x, y, z, s, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + x * 14 + z * 0.7,
      r = 0.065 + (0.22 * i) / n,
      h = 0.19 + 0.09 * Math.sin(a * 6) + 0.09 * (1 - i / n);
    K.part(
      'leaf',
      x + s * r * Math.sin(a),
      y + h * s * 0.69,
      z + s * r * Math.cos(a),
      0.078 * s,
      h * s,
      0.027 * s,
      plantColors[i % 5],
      0.32 + (0.84 * i) / n,
      a,
      0.27 * Math.sin(a),
    );
  }
}

function tree(K, x, y, z, s) {
  K.drum(x, y + s * 1.05, z, 0.087 * s, 2.08 * s, 0x675744);
  for (let j = 0; j < 11; j++) {
    const a = 2.4 * j,
      H = (1.55 + 0.135 * j) * s,
      r = (0.92 - j * 0.055) * s;
    const dx = Math.sin(a) * r,
      dz = Math.cos(a) * r;
    K.part(
      'drum',
      x + dx * 0.5,
      y + H - 0.31 * s,
      z + dz * 0.5,
      0.038 * s,
      Math.hypot(r, 0.66 * s),
      0.038 * s,
      0x674431,
      Math.atan2(r, 0.66 * s),
      a,
    );
    crop(K, x + dx, y + H, z + dz, s * 1.35, 17);
  }
  K.ao(x, y + 0.02, z, 2.8 * s, 2.8 * s);
}

// The terminal looks straight down the spine toward three pressure doors.
// Loads land on the existing gallery pillars. Keep headroom above the
// balcony, and leave all stairs, lift thresholds and crew paths clear.
export function meridianInterior(K, signage, L, root) {
  const { drum, box, lit, rim, part, ao } = K,
    { sign, screen } = signage;
  for (const z of [85, 93, 101, 109]) {
    for (const side of [-1, 1]) {
      const x = 62 + side * 16;
      if (z > 85) {
        drum(x, 4, z, 0.46, 5.94, frame);
        for (const y of [1.22, 5.63, 6.45]) drum(x, y, z, 0.58, 0.22, copper);
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5;
          drum(x + 0.458 * Math.sin(a), 3.54, z + 0.458 * Math.cos(a), 0.032, 4.18, i % 2 ? copper : white);
        }
        ao(x, 1, z, 2.4, 2.4);
      }
      // Laminated beams curve up from the gallery to a glazed atrium.
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 32,
          b = ((k + 1) * Math.PI) / 32;
        const dx = 15.96 * (Math.cos(b) - Math.cos(a)) * side,
          dy = 8.12 * (Math.sin(b) - Math.sin(a));
        const X = 62 + 15.96 * Math.cos(a) * side + dx / 2,
          Y = 7.16 + 8.12 * Math.sin(a) + dy / 2;
        box(X, Y, z, Math.hypot(dx, dy) + 0.039, 0.42, 0.62, white, 0, 0, Math.atan2(dy, dx));
        lit(X, Y - 0.13, z - 0.32, Math.hypot(dx, dy) + 0.015, 0.059, 0.037, gold, 0, 0, Math.atan2(dy, dx));
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 15; i++)
      box(62 + side * (2.3 + 0.96 * i), 15.65, 95, 0.32, 0.32, 35.6, i % 3 ? frame : copper);
    for (const x of [46.3, 77.7]) {
      box(x, 6.63, 101, 0.33, 0.67, 24.2, frame);
      lit(x, 6.39, 101, 0.36, 0.077, 24, aqua);
    }
    for (let i = 0; i < 3; i++) {
      const x = 62 + side * 11.9,
        z = 93 + i * 8;
      drum(x, 1.41, z, 1.08, 0.82, white);
      drum(x, 1.85, z, 1.1, 0.105, copper);
      tree(K, x, 1.89, z, 1.29);
    }
  }
  // Continuous recessed tracks and a distinct door colour for every ring.
  for (const [i, g] of L.gates.entries()) {
    const col = rings[i],
      x = g.x;
    for (const side of [-1, 1]) {
      const X = x + side * 2.83;
      box(X, 3.16, 118.65, 0.48, 4.3, 0.49, frame);
      lit(X, 3.08, 118.38, 0.086, 4.13, 0.055, col);
      for (let j = 0; j < 4; j++) box(X, 1.52 + j * 0.82, 118.31, 0.54, 0.082, 0.19, copper);
    }
    box(x, 5.56, 118.44, 6.1, 1.4, 0.66, frame);
    sign(
      ['Commons', 'Arboretum', 'Fields'][i],
      '0' + (i + 1) + '    /    ' + ['RESIDENTIAL', 'CANOPY', 'AGRICULTURE'][i],
      x,
      5.57,
      118.09,
      5.88,
      Math.PI,
      '#' + col.toString(16),
    );
    for (const y of [6.36, 6.53]) lit(x, y, 118.18, 6.16, 0.043, 0.11, col);
    for (let k = 0; k < 12; k++) {
      const t = (k + 0.5) / 12,
        X = 62 + (x - 62) * (t * t * (3 - 2 * t));
      box(X, 1.033, 103.6 + 1.24 * k, 0.165, 0.022, 1.03, col, 0, Math.atan(((x - 62) * 6 * t * (1 - t)) / 14.88));
    }
  }
  // A live section of each habitat, scaled from its real floor radius,
  // suspended in the clear volume between the two decks.
  const models = RINGS.map((g, i) => {
    const obj = new T.Group(),
      H = kit(obj, 'meridian'),
      r = g.Rf / 65;
    root.add(obj);
    obj.position.set(62, 9.14, 94.6 + i * 3.6);
    H.rim(0, 0, 0, r, white);
    H.rim(0, 0, 0, r * 0.943, rings[i], 0, 0, true);
    H.drum(0, 0, 0, 0.54, 0.87, frame, half);
    H.drum(0, 0, 0, 0.58, 0.18, copper, half);
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3;
      H.box((Math.cos(a) * r) / 2, (Math.sin(a) * r) / 2, 0, r, 0.083, 0.12, copper, 0, 0, a);
      H.lit(Math.cos(a) * r, Math.sin(a) * r, 0, 0.32, 0.26, 0.46, rings[i], 0, 0, a);
    }
    H.finish();
    return obj;
  });
  drum(62, 9.14, 98, 0.28, 13, frame, half);
  for (const z of [91.6, 104.4]) drum(62, 12.36, z, 0.09, 6.44, copper);
  sign('Meridian', 'HABITAT   /   SPOKE TRANSFER', 62, 7.96, 112.61, 10.1, Math.PI);
  box(62, 7.96, 112.83, 10.36, 2.38, 0.4, frame);

  for (const p of L.props) {
    const x = (p.x0 + p.x1) / 2,
      z = (p.z0 + p.z1) / 2,
      y = p.y;
    const label = L.rooms[p.room].label;
    if (p.kind === 'planter' && label === 'sky garden') tree(K, x, y + 0.46, z, 1.16);
    if (p.kind === 'planter' && p.room === 1) crop(K, x, y + 0.62, z, 1.98);
    if (label === 'propagation nursery' && p.kind === 'counter') {
      for (const dx of [-1.72, 1.72])
        for (const dz of [-0.58, 0.58]) box(x + dx, 2.97, z + dz, 0.064, 2.33, 0.066, frame);
      for (const h of [1.96, 2.99]) {
        box(x, h, z, 3.56, 0.116, 1.18, frame);
        for (let j = 0; j < 7; j++)
          for (const dz of [-0.26, 0.26]) crop(K, x + (j - 3) * 0.46, h + 0.075, z + dz, 0.98, 10);
        box(x, h + 0.95, z, 3.63, 0.13, 1.22, white);
        for (const dz of [-0.38, 0.38]) lit(x, h + 0.87, z + dz, 3.45, 0.034, 0.105, 0xffdddb);
      }
      ao(x, 1, z, 5, 2.42);
    }
    if (label === 'water recovery' && p.kind === 'machine') {
      for (const dx of [-0.72, 0.72]) {
        drum(x + dx, 3.85, z, 0.6, 2.24, 0x548c92);
        drum(x + dx, 3.87, z, 0.66, 2.32, aqua, 0, 0, 'glass');
        for (let i = 0; i < 5; i++) drum(x + dx, 2.77 + i * 0.57, z, 0.692, 0.105, i === 3 ? aqua : frame);
        drum(x + dx, 5.62, z, 0.177, 1.24, copper);
        lit(x + dx, 3.9, z - 0.663, 0.063, 1.9, 0.062, aqua);
      }
    }
    if (label === 'intake clinic' && p.kind === 'counter') {
      box(x, 2.76, z + 0.21, 1.45, 0.9, 0.12, frame);
      screen(x, 2.76, z + 0.14, 1.38, 0.8, Math.PI);
      for (const dx of [-1.18, 1.18]) drum(x + dx, 2.12, z, 0.093, 0.32, white);
    }
  }
  sign('Nursery', 'BIOLOGY    /    01', 96, 4.44, 96.29, 3.88);
  sign('Water recovery', 'RECLAMATION    /    02', 116, 4.44, 96.29, 4.26);
  sign('Intake clinic', 'MEDICAL   /   03', 20, 4.41, 93.29, 3.7);
  sign('Galley', 'RESIDENTS   /   04', 34, 4.41, 93.29, 3.7);
  return (t) =>
    models.forEach((m, i) => {
      m.rotation.z = ringTurn(RINGS[i], t);
    });
}
