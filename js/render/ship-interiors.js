import * as T from 'three';
import { kit, signage } from './deck-kit.js';
import { meridianInterior, crop } from './meridian-interior.js';
import { DUTY } from '../gen/voyages.js';

const black = 0x101a24,
  steel = 0x516471,
  alloy = 0x99a8ac,
  white = 0xd7d9ce,
  bronze = 0xb7884a,
  light = 0xd7f6ff;
const half = Math.PI / 2;
function equipment(root, D, signs) {
  const { x: X, y: Y, z: Z, spec, desk } = D,
    { tint, plant } = spec;
  const nest = () => {
    const g = new T.Group();
    root.add(g);
    return g;
  };
  const group = nest();
  group.position.set(X, Y, Z);
  const K = kit(group, D.model),
    { box, drum, rim, lit, ao } = K;
  box(0.8, 1.62, 5, 1.06, 3.24, 8.52, black);
  box(0.96, 0.453, 5, 1.39, 0.906, 8.56, steel);
  box(0.94, 3.14, 5, 1.49, 0.36, 8.65, steel);
  lit(1.52, 2.928, 5, 0.16, 0.043, 8.41, light);
  lit(1.627, 0.15, 5, 0.066, 0.046, 8.41, tint);
  for (let i = 0; i < 9; i++) {
    const z = 1.25 + i * 0.93;
    box(1.656, 0.51, z, 0.035, 0.62, 0.85, i % 3 ? black : steel);
    for (let j = 0; j < 7; j++) box(1.687, 0.364 + j * 0.039, z, 0.032, 0.012, 0.62, alloy);
    box(1.7, 0.73, z, 0.028, 0.041, 0.27, tint);
    ao(1.32, 0, z, 1.71, 2.92);
  }
  for (const z of [0.84, 2.63, 5.9, 7.24, 9.26]) {
    box(1.36, 1.94, z, 0.58, 2.06, 0.14, steel);
    box(1.664, 2.32, z, 0.047, 0.6, 0.11, tint);
    for (const y of [1.4, 1.9, 2.84]) drum(1.67, y, z, 0.034, 0.064, alloy, 0, half);
  }
  for (let i = 0; i < 36; i++) drum(1.46, 0.913, 2.79 + i * 0.117, 0.051, 0.42, i % 3 ? steel : alloy, 0, half);
  for (let i = 0; i < 4; i++) drum(1.483, 2.3 + i * 0.152, 4.28, 0.058, 3.15, i === 1 ? tint : alloy, half);
  box(1.392, 1.58, 1.81, 0.24, 0.94, 1.46, steel);
  signs.screen(X + 1.519, Y + 1.6, Z + 1.81, 1.33, 0.78, half);
  for (const z of [1.82, 4.32, 8.58]) {
    box(1.432, 0.968, z, 0.47, 0.06, 0.8, black);
    if (z === 8.58) continue;
    for (let j = 0; j < 5; j++)
      for (let k = 0; k < 3; k++)
        lit(1.41 + k * 0.091, 1.005, z + (j - 2) * 0.102, 0.073, 0.027, 0.079, (k + j) % 4 ? steel : tint);
  }
  signs.sign(spec.title, '01   /   ' + spec.job, X + 1.714, Y + 2.64, Z + 3.04, 3.86, half);
  signs.sign('Dispatch', D.room.label, X + 1.714, Y + 2.1, Z + 8.27, 1.8, half);
  // Distinct process modules behind the enclosed transfer line.
  if (plant === 'garden' || plant === 'galley' || plant === 'aid') {
    for (let i = 0; i < 2; i++) {
      const h = 1.37 + i * 0.495;
      box(1.42, h, 4.31, 0.47, 0.064, 2.78, steel);
      lit(1.42, h + 0.41, 4.31, 0.24, 0.026, 2.68, plant === 'aid' ? 0x889dff : 0xffdfb0);
      for (let j = 0; j < 6; j++) {
        const z = 3.19 + j * 0.45;
        if (plant === 'garden') crop(K, 1.466, h + 0.03, z, 0.735);
        else if (plant === 'galley') {
          for (let k = 0; k < 5; k++) box(1.47, h + 0.051 + 0.07 * k, z, 0.31, 0.057, 0.37, k % 2 ? white : bronze);
        } else {
          box(1.51, h + 0.21, z, 0.27, 0.32, 0.39, white);
          box(1.654, h + 0.21, z, 0.023, 0.214, 0.058, 0xcd483a);
          box(1.654, h + 0.21, z, 0.023, 0.058, 0.214, 0xcd483a);
        }
      }
    }
  } else if (plant === 'signal' || plant === 'coil' || plant === 'drone') {
    for (const z of [3.47, 5.14]) {
      drum(1.4, 1.8, z, 0.526, 0.21, black, 0, half);
      for (let k = 0; k < 5; k++)
        rim(1.52, 1.8, z, 0.45 - k * 0.079, plant === 'coil' ? bronze : tint, 0, half, k % 2 === 0);
      if (plant === 'drone')
        for (let i = 0; i < 4; i++) box(1.6, 1.8, z, 0.08, 0.81, 0.062, alloy, (i * Math.PI) / 4);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const z = 3.19 + i * 0.54;
      drum(1.4, 1.77, z, 0.221, 0.91, plant === 'pump' ? 0x398599 : 0xb54314);
      for (let j = 0; j < 6; j++)
        drum(1.4, 1.389 + 0.15 * j, z, 0.243, 0.06, j % 3 ? steel : tint, 0, 0, j % 3 ? 'paint' : 'glow');
    }
  }
  box(1.679, 1.79, 4.322, 0.018, 1.003, 2.94, 0x9edcf2, 0, 0, 0, 'glass');
  K.finish();
  const arm = nest(),
    head = kit(arm, D.model);
  head.box(0, 0, 0, 0.23, 0.082, 0.52, alloy);
  head.lit(0.123, 0, 0, 0.035, 0.075, 0.4, tint);
  for (const i of [-1, 1]) head.drum(0, 0.2, i * 0.192, 0.044, 0.45, steel);
  head.finish();
  const carrier = nest(),
    parcel = kit(carrier, D.model);
  parcel.box(0, 0, 0, 0.305, 0.195, 0.398, black);
  parcel.box(0, 0.067, 0, 0.32, 0.069, 0.414, tint);
  for (const s of [-1, 1]) {
    parcel.box(0, -0.001, s * 0.159, 0.328, 0.216, 0.032, steel);
    parcel.box(0, 0, s * 0.215, 0.175, 0.044, 0.037, alloy);
  }
  parcel.box(0, 0.104, 0, 0.13, 0.008, 0.15, white);
  parcel.finish();
  const rack = [];
  for (let i = 0; i < 3; i++) {
    const o = carrier.clone();
    o.position.set(X + 1.49, Y + 1.39 + i * 0.245, Z + 7.79);
    root.add(o);
    rack.push(o);
  }
  const dock = kit(root, D.model),
    { x, y = Y, z } = desk;
  dock.box(x, y + 0.47, z, 2, 0.94, 0.68, black);
  dock.box(x, y + 0.946, z, 2.06, 0.1, 0.72, alloy);
  dock.lit(x, y + 0.83, z - 0.347, 1.87, 0.064, 0.046, tint);
  dock.box(x + 0.61, y + 1.19, z, 0.665, 0.4, 0.1, black);
  signs.screen(x + 0.61, y + 1.19, z - 0.056, 0.626, 0.362, Math.PI);
  for (const dx of [-0.97, 0.97]) dock.box(x + dx, y + 1.47, z, 0.07, 2.94, 0.07, steel);
  dock.box(x, y + 2.624, z, 2.33, 0.55, 0.12, black);
  signs.sign('Receiving', D.room.label, x, y + 2.624, z - 0.072, 2.3, Math.PI);
  dock.ao(x, y, z, 3.2, 1.72);
  dock.finish();
  return (state) => {
    const { line, stock } = state;
    carrier.position.set(X + line.parcel.x, Y + line.parcel.y, Z + line.parcel.z);
    carrier.rotation.y = line.t > 12 && line.t < 18.8 ? line.handler.f + half : 0;
    carrier.visible = line.t < 20.32;
    arm.position.set(X + 1.51, Y + 1.31 - line.press * 0.095, Z + 4.32);
    rack.forEach((m, i) => (m.visible = i < stock));
  };
}

function furnish(K, S, L, D, C) {
  const { box, lit, drum, rim, ao } = K;
  const tint = D.spec.tint,
    liner = C.model === 'halcyon',
    urban = C.model === 'vesper',
    military = ['sable', 'anvil', 'bastion'].includes(C.model);
  const trim = liner ? bronze : military ? black : steel,
    whiteLight = liner ? 0xffda99 : light;
  const captain = L.rooms.find((r) => r.bridge);
  const X = L.W / 2,
    Z = L.rooms[1].rect[1],
    deck = L.deck;
  // Dock identification and armoured jambs. Nothing protrudes into
  // the landing box, stair treads or the opening for tenders.
  const gate = L.doors.find((d) => d.rooms.includes(1) && d.rooms.includes(0));
  const high = gate.y + gate.height;
  const w = Math.min(gate.width + 2, 13);
  box(X, high + 1.57, Z - 0.37, w + 0.3, 2.89, 0.54, trim);
  S.sign(C.name, DUTY[C.model].role + '    /    ' + D.spec.title, X, high + 1.57, Z - 0.66, w, Math.PI);
  for (const dir of [-1, 1]) {
    const x = X + dir * (gate.width * 0.5 + 0.49);
    box(x, deck + gate.height / 2, Z - 0.38, 0.79, gate.height, 0.56, trim);
    lit(x, deck + gate.height / 2, Z - 0.692, 0.13, gate.height - 0.51, 0.044, tint);
    for (let i = 0; i < 5; i++)
      box(x, deck + 0.42 + i * 0.39, Z - 0.72, 0.53, 0.155, 0.053, white, 0, 0, dir * 0.42);
  }
  for (const b of L.berths) {
    ao(b.x, deck, b.z, 14, 22);
    for (const dx of [-6.16, 6.16]) {
      box(b.x + dx, deck + 0.032, b.z, 0.093, 0.018, 15.4, tint);
      for (const dz of [-7.7, 7.7]) lit(b.x + dx, deck + 0.056, b.z + dz, 0.23, 0.052, 0.76, whiteLight);
    }
  }
  const work = C.model === 'tiller' || C.model === 'longshore';
  for (const room of L.rooms.slice(1)) {
    if (room.purpose === 'lift' || room.label === 'ring terminal' || (room.purpose === 'corridor' && room.i !== 1))
      continue;
    const [a, b, c, d] = room.rect,
      y = room.y0,
      H = room.y1,
      mid = (a + c) / 2;
    if (c - a < 7) continue;
    const club = room.purpose === 'living' || room.purpose === 'kitchen';
    const spacing = room.i === 1 ? 4 : 7;
    for (let z = b + 2; z < d - 1; z += spacing) {
      const h = H - 0.54;
      if ((liner || urban) && club) {
        for (let x = a + 4; x < c - 2; x += 8) {
          const r = liner ? 1.12 : 1.63;
          drum(x, h - 0.1, z, r, 0.13, trim);
          drum(x, h - 0.17, z, r * 0.91, 0.058, whiteLight, 0, 0, 'glow');
          drum(x, h + 0.25, z, 0.058, 0.57, bronze);
        }
      } else {
        box(mid, h, z, c - a - 0.52, 0.24, 0.46, trim);
        for (let x = a + 1.86; x < c - 0.8; x += 3.2) lit(x, h - 0.135, z, 2.21, 0.057, 0.148, whiteLight);
      }
      if (room.i === 1 || room === captain) {
        for (const side of [-1, 1]) {
          const x = side < 0 ? a : c;
          box(x - side * 0.92, h - 0.57, z, 2.079, 0.29, 0.52, trim, 0, 0, -side * 0.66);
          if (!L.doors.some((q) => q.rooms.includes(room.i) && Math.abs(q.z - z) < q.width / 2 + 0.62))
            box(x - side * 0.235, (h + y) / 2, z, 0.245, h - y, 0.38, trim);
        }
      }
    }
    if (room.i === 1) {
      for (const side of [-1, 1]) {
        const x = mid + side * 1.98;
        box(x, y + 0.031, (b + d) / 2, 0.163, 0.018, d - b - 0.87, tint);
        for (let z = b + 1; z < d - 0.4; z += 2.6) lit(x, y + 0.044, z, 0.082, 0.022, 0.38, whiteLight);
        for (let j = 0; j < (work ? 5 : 3); j++) {
          const u = mid + side * ((c - a) / 2 - 2.34 + 0.354 * j);
          drum(u, H - 0.84, (b + d) / 2, 0.124, d - b - 0.58, j === 0 ? tint : trim, half);
          for (let z = b + 1; z < d - 1; z += 4) drum(u, H - 0.84, z, 0.164, 0.164, alloy, half);
        }
      }
    }
    if (room === captain) {
      const ry = H - 0.99;
      box(mid, ry, d - 0.44, 10.6, 1.64, 0.38, black);
      S.sign(room.label.toUpperCase(), C.name + '    /    02', mid, ry, d - 0.65, 7.24, Math.PI);
      for (const side of [-1, 1]) lit(mid + side * 4.35, ry, d - 0.66, 1.06, 1.48, 0.06, tint);
    }
  }
  // Fully dressed stations and personal effects use the same footprints
  // as the collision model and the crew's hand targets.
  for (const [i, p] of L.props.entries()) {
    const x = (p.x0 + p.x1) / 2,
      z = (p.z0 + p.z1) / 2,
      y = p.y,
      w = p.x1 - p.x0,
      d = p.z1 - p.z0;
    if (p.h > 0.34 && w < 9 && d < 9) ao(x, y, z, w * 1.45 + 0.47, d * 1.56 + 0.5);
    if (p.kind === 'console' || p.kind === 'levers' || p.kind === 'bank' || p.kind === 'mimic') {
      const yaw = Math.PI - p.face * half,
        dx = Math.sin(yaw),
        dz = Math.cos(yaw);
      const large = p.h > 2,
        dist = (p.face % 2 ? w : d) / 2,
        h = y + (large ? 1.96 : 1.224);
      const sw = large ? Math.min((p.face % 2 ? d : w) * 0.85, 3.05) : 0.94;
      const reach = large ? dist + 0.075 : 0.06;
      box(x + reach * dx, h, z + reach * dz, sw + 0.08, sw * 0.58 + 0.075, 0.098, black, 0, yaw);
      S.screen(x + (reach + 0.052) * dx, h, z + (reach + 0.052) * dz, sw, sw * 0.58, yaw);
      if (!large) {
        box(x + 0.47 * dx, y + 0.76, z + 0.47 * dz, 0.72, 0.049, 0.28, black, 0, yaw);
        for (let n = -3; n <= 3; n++)
          lit(
            x + 0.525 * dx + 0.085 * n * dz,
            y + 0.794,
            z + 0.525 * dz - 0.085 * n * dx,
            0.056,
            0.012,
            0.07,
            n % 2 ? steel : tint,
            0,
            yaw,
          );
      }
    } else if (p.kind === 'machine') {
      const h = y + p.h;
      for (const dx of [-1, 1]) {
        box(x + dx * w * 0.43, y + 0.84, z - d * 0.51, 0.088, 1.52, 0.092, trim);
        lit(x + dx * w * 0.43, h - 0.31, z - d * 0.56, 0.046, 0.35, 0.059, tint);
      }
      if (L.rooms[p.room].label === 'water recovery') continue;
      for (const dx of [-0.46, 0.46]) {
        drum(x + dx, h + 0.47, z, 0.36, 0.96, trim);
        for (const dy of [0.1, 0.21, 0.85]) drum(x + dx, h + dy, z, 0.389, 0.054, dy === 0.21 ? tint : alloy);
      }
      S.screen(x, y + 1.29, z - d * 0.5 - 0.14, 0.69, 0.42, Math.PI);
    } else if (p.kind === 'table') {
      for (let j = 0; j < 2; j++) {
        const tx = x + (j ? 1 : -1) * w * 0.266,
          tz = z + 0.15 * Math.cos(i + j);
        drum(tx, y + p.h + 0.102, tz, 0.071, 0.19, j ? white : trim);
        drum(tx, y + p.h + 0.202, tz, 0.059, 0.009, 0x492c11);
        if (w > 1.6) drum(tx + 0.26, y + p.h + 0.032, tz, 0.145, 0.038, white);
      }
      if (liner || urban) {
        drum(x, y + p.h + 0.24, z, 0.042, 0.48, bronze);
        drum(x, y + p.h + 0.51, z, 0.185, 0.27, whiteLight, 0, 0, 'glow');
      }
    } else if (p.kind === 'bed') {
      for (const h of [0.68, 1.73]) lit(x - 0.63, y + h, z, 0.52, 0.064, 0.11, whiteLight);
      box(x, y + 2.08, z, w, 0.12, d, trim);
    } else if (p.kind === 'rack') {
      for (let j = 0; j < 4; j++) {
        const u = x - 0.76 + 0.48 * j;
        if (w > 1.96)
          box(u, y + p.h + 0.176, z, 0.44, 0.33, Math.min(d, 0.57), [trim, tint, white, steel][(i + j) % 4]);
      }
    }
  }
}

export function fitInterior(C, L, D) {
  const root = new T.Group();
  root.name = 'Working decks';
  C.decks.add(root);
  const K = kit(root, C.model),
    S = signage(root, C, D.spec);
  furnish(K, S, L, D, C);
  const habitat = C.model === 'meridian' ? meridianInterior(K, S, L, root) : null;
  K.finish();
  const work = equipment(root, D, S);
  return (state, t, port) => {
    work(state);
    S.update(state, port);
    habitat?.(t);
  };
}
