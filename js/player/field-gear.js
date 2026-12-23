import * as T from 'three';
import { workshop } from './kit-shapes.js';
import { PACKS } from '../game/field-kit.js';

const shell = 'shell',
  rubber = 0x1b2429,
  web = 0x343d41,
  edge = 0x596168,
  sand = 0xc0ab7c;
const chalk = 0xe3e2ce,
  orange = 0xff8435,
  red = 0xb93829,
  aqua = 0x72dbcf;
const alloy = '*839199',
  steel = '*454f5a',
  brass = '*d3a358';
const cache = new WeakMap();
// Distribute the load across the upper and middle back. Every point
// on the frame uses the same weights, so hard elements stay together.
const frame = { spine_03: 0.72, spine_02: 0.28 };

export function drawPack(kit, kind, base) {
  const { tile, panel, pipe, run } = kit;
  kit.bind(frame);
  const plate = ['recon', 'relay', 'scout'].includes(kind);
  const tall = kind === 'ice' || kind === 'trek',
    soft = kind === 'trail' || tall;
  const tools = kind === 'tools' || kind === 'salvage';
  const rescue = kind === 'rescue' || kind === 'medic';
  const mail = kind === 'parcel' || kind === 'sling';
  const jet = kind === 'jet',
    air = kind === 'oxygen';
  const trim = kind === 'relay' ? aqua : rescue ? chalk : tall ? orange : tools ? 0xe2b74e : plate ? sand : orange;
  const y = mail ? 300 : plate ? 321 : 301;
  const w = jet ? 226 : mail ? 299 : plate ? 241 : air ? 233 : 254;
  const h = mail ? 229 : tall ? 365 : air ? 339 : jet ? 309 : kind === 'scout' ? 294 : 321;
  const t = plate ? 82 : mail ? 88 : tall ? 132 : jet ? 100 : air ? 81 : 114;
  const top = y + h / 2,
    bottom = y - h / 2,
    face = base + t + 8;
  // The two broad pads bury their inner faces in the vest. The backplate,
  // grab handle and load are all rigid on the same upper-spine joint.
  for (const s of [-1, 1]) {
    tile(s * 66, y, base - 12, 92, h - 30, 95, rubber, 23, 15);
    tile(s * 82, y, base + 11, 55, h - 18, 34, web, 16, 7);
  }
  tile(0, y, base + 21, w - 9, h - 10, 50, rubber, 28, 11);
  tile(0, y, base + t * 0.5 + 9, w, h, t, shell, 30, 19);
  if (!tall && !jet) {
    pipe(
      [
        [-48, top - 8, base + 42],
        [-41, top + 17, base + 43],
        [0, top + 21, base + 43],
        [41, top + 17, base + 43],
        [48, top - 8, base + 42],
      ],
      6,
      rubber,
      14,
    );
    tile(0, top + 20, base + 43, 68, 15, 18, web, 6, 4);
  }
  // Recessed side rails protect the small buckles from knocks.
  if (!jet && !air) {
    for (const s of [-1, 1]) {
      const d = base + Math.round(t * 0.56) + 8;
      tile(s * w * 0.5, top - 61, d, 9, 74, t * 0.56, web, 4, 1);
      tile(s * (w * 0.5 + 5), top - 58, d, 6, 41, t * 0.42, rubber, 2, 1);
      for (const j of [-1, 1]) tile(s * (w * 0.5 + 8), top - 58 + 8 * j, d, 4, 7, t * 0.27, alloy, 1);
      tile(s * (w * 0.5 + 4), top - 86, d, 5, 9, t * 0.43, trim, 2);
    }
  }
  function fastener(x, y, z) {
    tile(x, y, z, 23, 19, 8, steel, 4, 1.8);
    tile(x, y, z + 4, 16, 11, 3, rubber, 2);
    tile(x, y, z + 6, 11, 5, 3, alloy, 1);
  }
  function tag(x, y, z, width = 47) {
    tile(x, y, z, width, 17, 4, rubber, 2);
    for (let k = 0; k < 3; k++) tile(x + width * 0.5 - 7 - k * 6, y, z + 2.3, 3, 9, 1, trim, 0, 0, -0.32);
    for (let k = 0; k < 6; k++)
      tile(x - width * 0.5 + 4 + 3 * k, y, z + 2.3, k % 3 ? 1 : 1.9, k === 1 ? 5 : 8, 1, chalk);
  }
  function latch(x, y, z) {
    tile(x, y, z, 28, 37, 12, steel, 5, 2);
    tile(x, y, z + 6, 21, 25, 4, rubber, 3);
    tile(x, y - 2, z + 9, 15, 16, 4, alloy, 2, 1);
    tile(x, y + 6, z + 10, 14, 4, 3, trim, 1);
  }
  function panelZip(x, y, z, w, h) {
    tile(x, y, z, w, h, 10, rubber, 15, 3);
    tile(x, y, z + 5, w - 6, h - 6, 11, shell, 14, 4);
    tile(x, y + h * 0.5 - 12, z + 11, w - 27, 5, 3, rubber, 2);
    pipe(
      [
        [x + w * 0.5 - 21, y + h * 0.5 - 12, z + 12],
        [x + w * 0.5 - 28, y + h * 0.5 - 24, z + 17],
        [x + w * 0.5 - 24, y + h * 0.5 - 34, z + 14],
      ],
      2,
      alloy,
      4,
    );
    tile(x + w * 0.5 - 25, y + h * 0.5 - 34, z + 16, 7, 16, 4, trim, 2, 1, -0.25);
  }
  if (plate) {
    // Bevelled cut corners, recessed spine and a replaceable service lid.
    const cut = (u, v, a, b, e, z, thick, c) =>
      panel(
        [
          [u - a + e, v - b],
          [u + a - e, v - b],
          [u + a, v - b + e],
          [u + a, v + b - e],
          [u + a - e, v + b],
          [u - a + e, v + b],
          [u - a, v + b - e],
          [u - a, v - b + e],
        ],
        z,
        thick,
        c,
        Math.min(4, e * 0.4),
      );
    const z = face;
    cut(0, y, 105, h * 0.5 - 14, 21, z, 19, rubber);
    cut(0, y + 53, 96, h * 0.5 - 76, 19, z + 11, 18, shell);
    cut(0, y + 60, 53, 46, 14, z + 20, 7, steel);
    cut(0, y + 60, 48, 41, 11, z + 24, 5, rubber);
    for (let i = 0; i < 5; i++) {
      tile(0, y + 38 + i * 11, z + 27, 67, 6, 5, edge, 2, 1);
      tile(0, y + 38 + i * 11 + 2, z + 30, 65, 2, 2, alloy);
    }
    tile(0, y + 93, z + 29, 25, 4, 3, trim);
    for (const s of [-1, 1]) {
      tile(s * 82, y + 44, z + 20, 17, 125, 6, web, 4, 2);
      for (let j = 0; j < 4; j++) tile(s * 82, y + j * 22, z + 25, 22, 12, 7, steel, 2, 1);
      tile(s * 82, y + 92, z + 24, 16, 19, 4, trim, 2);
      tile(s * 107, y - 46, base + t * 0.57, 51, 147, 85, web, 14, 8);
      tile(s * 111, y - 38, base + t * 0.57, 52, 26, 89, rubber, 5, 2);
      tile(s * 111, y + 13, base + t * 0.57, 53, 37, 90, shell, 9, 4);
      fastener(s * 70, y + 118, z + 20);
    }
    panelZip(0, bottom + 73, z + 15, 179, 103);
    for (const s of [-1, 1]) {
      tile(s * 62, bottom + 65, z + 27, 20, 85, 7, web, 3, 1);
      latch(s * 62, bottom + 70, z + 31);
    }
    tag(0, bottom + 75, z + 28);
    if (kind !== 'scout') {
      for (const s of kind === 'relay' ? [-1, 1] : [-1]) {
        const x = s * 104,
          D = base + 56;
        tile(x, top - 53, D, 45, 137, 64, rubber, 9, 5);
        tile(x, top - 42, D, 47, 86, 66, steel, 8, 3);
        tile(x, top + 23, D, 20, 23, 21, alloy, 5, 3);
        const tip = top + (s === 1 ? 96 : 136);
        pipe(
          [
            [x, top + 31, D],
            [x + s * 5, tip - 50, D + 3],
            [x + s * 11, tip, D + 11],
          ],
          3.2,
          rubber,
          5,
        );
        tile(x + s * 11, tip, D + 11, 7, 11, 8, trim, 2);
      }
    }
  } else if (air || jet) {
    // Pressure housing with independent tank cradles and service connectors.
    const z = face;
    tile(0, y, z, 136, h - 28, 21, rubber, 19, 6);
    tile(0, y + 23, z + 13, 111, h - 113, 22, shell, 13, 5);
    for (let s of [-1, 1]) {
      const x = s * (jet ? 103 : 96),
        D = base + (jet ? 95 : 78);
      const block = (l, b, r, c) =>
        pipe(
          [
            [x, l, D],
            [x, b, D],
          ],
          r,
          c,
        );
      block(bottom + 24, top - 42, jet ? 47 : 33, steel);
      block(bottom + 50, top - 55, jet ? 49 : 35, shell);
      block(top - 61, top - 42, jet ? 44 : 32, alloy);
      block(top - 44, top - 29, jet ? 38 : 26, rubber);
      block(top - 32, top - 21, jet ? 31 : 21, steel);
      block(top - 22, top - 15, jet ? 23 : 15, trim);
      for (let l of [bottom + 74, top - 101]) {
        block(l, l + 17, jet ? 51 : 38, rubber);
        block(l + 3, l + 12, jet ? 52 : 39, alloy);
        tile(x, l + 8, D + (jet ? 51 : 38), 16, 14, 7, steel, 2);
      }
      if (jet) {
        block(bottom + 8, bottom + 32, 43, rubber);
        block(bottom - 9, bottom + 10, 39, alloy);
        block(bottom - 53, bottom - 6, 44, steel);
        block(bottom - 56, bottom - 45, 47, alloy);
        block(bottom - 58, bottom - 54, 39, rubber);
        for (let j = 0; j < 5; j++)
          tile(x + (j - 2) * 14, bottom - 28, D + 42 - 2 * (j - 2) ** 2, 6, 30, 6, rubber, 2);
      } else block(bottom + 12, bottom + 32, 32, alloy);
      pipe(
        [
          [x, top - 20, D],
          [x, top + 1, D - 4],
          [s * 55, top + 5, D - 12],
          [s * 38, top - 19, D - 17],
        ],
        7,
        rubber,
        10,
      );
    }
    for (let i = 0; i < 7; i++) tile(0, y + 7 + i * 12, z + 25, 79, 7, 5, steel, 3, 1);
    tile(0, y - 49, z + 27, 64, 52, 16, steel, 7, 3);
    tile(0, y - 49, z + 35, 53, 38, 4, rubber, 5);
    for (let i = 0; i < 5; i++) tile(16 - 8 * i, y - 49, z + 38, 5, 20, 2, i === 4 ? orange : aqua);
    tag(0, top - 37, z + 14);
    for (let s of [-1, 1]) fastener(s * 43, bottom + 44, z + 21);
  } else {
    const z = face;
    // A dark recessed perimeter between the two layers of the outer bag.
    tile(0, y, z - 20, w + 2, h + 1, 11, rubber, 26, 3);
    tile(0, y, z - 13, w + 1, h, 6, edge, 26, 2);
    panelZip(0, y - 28, z, w - 34, h - 116);
    if (rescue) {
      tile(0, y - 23, z + 13, 116, 111, 7, kind === 'medic' ? red : 0xa64329, 17, 3);
      tile(0, y - 23, z + 17, 17, 69, 3, chalk, 1);
      tile(0, y - 23, z + 17, 69, 17, 3, chalk, 1);
      tile(0, top - 43, z + 1, w - 48, 26, 6, rubber, 4, 1);
      for (let i = -2; i <= 2; i++) tile(i * 35, top - 43, z + 5, 21, 22, 3, chalk, 0, 0, -0.46);
      for (const s of [-1, 1]) {
        tile(s * 123, y - 25, base + 65, 44, 162, 101, shell, 16, 9);
        tile(s * 124, y + 10, base + 65, 45, 22, 104, chalk, 5, 2);
      }
    } else if (tools) {
      for (let j = -2; j <= 2; j++) {
        const x = 33 * j;
        tile(x, y - 32, z + 17, 24, 158, 10, rubber, 4);
        tile(x, y - 29, z + 24, 9, 129, 8, alloy, 3);
        tile(x, y - 62, z + 28, 17, 68, 13, j % 2 ? orange : edge, 6, 3);
        tile(x, y + 33, z + 23, 21, 18, 9, alloy, 6);
        tile(x, y + 37, z + 28, 10, 11, 3, rubber, 2);
      }
      for (let v of [y + 2, y - 78]) tile(0, v, z + 35, 202, 24, 10, web, 4, 2);
      tile(0, top - 41, z, 186, 30, 12, steel, 6, 2);
      tag(0, top - 41, z + 7);
      if (kind === 'salvage') {
        pipe(
          [
            [122, y + 41, base + 59],
            [157, y + 41, base + 59],
          ],
          46,
          steel,
        );
        pipe(
          [
            [131, y + 41, base + 59],
            [151, y + 41, base + 59],
          ],
          48,
          orange,
        );
        pipe(
          [
            [152, y + 41, base + 59],
            [162, y + 41, base + 59],
          ],
          30,
          rubber,
        );
      }
    } else {
      tile(0, top - 48, z + 4, w - 15, 80, 24, shell, 13, 7);
      tile(0, top - 83, z + 16, w - 39, 6, 4, edge, 2);
      for (const s of [-1, 1]) {
        const x = s * (mail ? 103 : 77);
        tile(x, y + 5, z + 16, 22, h - 47, 7, web, 3, 1);
        tile(x - 7, y + 5, z + 20, 2, h - 52, 1, edge);
        latch(x, top - 95, z + 22);
        tile(x, bottom + 47, z + 21, 18, 8, 3, trim);
        if (soft) {
          tile(s * 119, bottom + 91, base + 67, 60, 137, 103, web, 18, 10);
          tile(s * 119, bottom + 144, base + 67, 62, 24, 105, rubber, 6, 2);
        }
      }
      tag(0, top - 51, z + 18, 61);
      if (mail) {
        tile(0, y - 36, z + 15, 151, 38, 7, rubber, 4);
        for (let j = -2; j <= 2; j++) tile(j * 24, y - 36, z + 20, 14, 25, 3, j > 0 ? chalk : trim, 0, 0, 0.45);
      } else {
        for (let j = 0; j < 4; j++)
          pipe(
            [
              [(j % 2 ? 1 : -1) * 74, y + 26 - j * 33, z + 22],
              [0, y + 10 - j * 33, z + 16],
              [(j % 2 ? -1 : 1) * 74, y - 7 - j * 33, z + 22],
            ],
            2.6,
            rubber,
            4,
          );
      }
      if (tall) {
        const roll = (x1, x2, r, c) =>
          pipe(
            [
              [x1, top - 2, base + 82],
              [x2, top - 2, base + 82],
            ],
            r,
            c,
          );
        roll(-152, 152, 48, kind === 'ice' ? orange : 0x817865);
        for (let s of [-1, 1]) {
          roll(s * 67, s * 91, 51, rubber);
          roll(s * 71, s * 87, 52, web);
          roll(s * 149, s * 154, 44, edge);
          roll(s * 154, s * 156, 34, web);
          if (kind === 'ice') {
            const tube = (lo, hi, r, c) =>
              pipe(
                [
                  [s * 132, lo, base + 67],
                  [s * 132, hi, base + 67],
                ],
                r,
                c,
              );
            tube(y - 63, y + 81, 24, alloy);
            tube(y + 64, y + 83, 26, orange);
            tube(y + 8, y + 24, 26, rubber);
          }
        }
      }
    }
  }
}

function harness(kit, kind, base) {
  const { tile, run, bind } = kit;
  const plate = ['scout', 'recon', 'relay'].includes(kind);
  const fat = ['ice', 'trek', 'medic', 'parcel'].includes(kind);
  const work = ['tools', 'salvage', 'rescue'].includes(kind);
  if (kind === 'oxygen' || kind === 'jet') return;
  const thick = work ? -10 : fat ? 8 : 0;
  const bright = kind === 'ice' || kind === 'rescue';
  // The sternum end follows the ribs. The crown takes a fraction of the
  // clavicle rotation and the pack end always stays with its frame.
  function webWeights(x, y, d) {
    const torso = 0.95 * (1 - T.MathUtils.smoothstep(y, 178, 353));
    const rib = T.MathUtils.lerp(torso, frame.spine_02, T.MathUtils.smoothstep(d, 32, 118));
    const collar = 0.38 * T.MathUtils.smoothstep(y, 388, 503) * (1 - T.MathUtils.smoothstep(d, 80, 134));
    return { spine_03: 1 - rib - collar, spine_02: rib, [x > 0 ? 'clavicle_l' : 'clavicle_r']: collar };
  }
  bind(webWeights);
  if (kind === 'sling') {
    const path = [
      [-109, 412, 187],
      [-119, 495, 138],
      [-113, 548, 53],
      [-110, 560, -18],
      [-101, 513, -99],
      [-76, 447, -141],
      [-26, 382, -167],
      [63, 285, -165],
      [130, 204, -132],
      [171, 164, -70],
      [179, 158, 7],
      [152, 159, 105],
      [92, 219, 173],
    ];
    run(path, 58, 15, rubber, 36);
    run(path, 45, 18, web, 36);
    tile(-26, 383, -180, 66, 50, 13, steel, 8, 3, 0.69);
    tile(-26, 383, -189, 42, 24, 8, rubber, 3, 1, 0.69);
    tile(-26, 383, -195, 26, 11, 5, orange, 2, 1, 0.69);
  } else if (plate) {
    // The load-bearing vest already includes the front straps.
    for (const s of [-1, 1]) {
      run(
        [
          [s * 77, 425, base + 32],
          [s * 84, 453, 132],
          [s * 90, 457, 88],
        ],
        40,
        21,
        rubber,
        5,
      );
      run(
        [
          [s * 118, 503, -51],
          [s * 113, 465, -94],
          [s * 112, 437, -104],
          [s * 108, 402, -124],
          [s * 102, 379, -142],
        ],
        44,
        48,
        web,
        10,
      );
      tile(s * 112, 439, -119, 31, 37, 16, steel, 5, 2, 0.14 * s);
      tile(s * 112, 440, -126, 20, 22, 6, rubber, 3);
      tile(s * 112, 439, -129, 14, 6, 2, kind === 'relay' ? aqua : sand);
    }
  } else {
    for (const s of [-1, 1]) {
      const path = [
        [75, 413, base + 36],
        [105, 475, 139 + thick],
        [114, 522, 95 + thick],
        [114, 549 + thick, 37],
        [110, 551 + thick, -20],
        [111, 517, -92 - thick],
        [112, 459, -129 - thick],
        [115, 379, -159 - thick],
        [112, 303, -165 - thick],
        [105, 244, -157 - thick],
        [107, 193, -141 - thick],
        [148, 157, -107 - thick],
        [181, 143, -26],
        [171, 153, 77],
        [109, 185, base + 43],
      ];
      const side = path.map(([x, y, z]) => [s * x, y, z]);
      run(side, 34, 21, rubber, 42);
      // Soft backing underneath the crown and the front of the harness.
      run(
        side.slice(1, 10).map(([x, y, d]) => [x, y - 10, d * 0.88]),
        48,
        43,
        rubber,
        27,
      );
      run(side.slice(0, 10), 51, 19, web, 29);
      run(side.slice(0, 10), 35, 22, kind === 'rescue' ? orange : kind === 'ice' ? 0x386180 : 0x454b4d, 29);
      for (let j = 0; j < 3; j++) tile(s * 114, 353 + 23 * j, -171 - thick + 3 * j, 42, 13, 9, rubber, 2);
      tile(s * 113, 305, -178 - thick, 45, 33, 11, steel, 6, 2);
      tile(s * 113, 305, -184 - thick, 34, 18, 5, rubber, 2);
      tile(s * 113, 305, -188 - thick, 24, 6, 4, bright ? orange : alloy);
    }
    run(
      [
        [-112, 305, -171 - thick],
        [0, 305, -178 - thick],
        [112, 305, -171 - thick],
      ],
      24,
      9,
      web,
      8,
    );
    tile(-12, 305, -186 - thick, 43, 32, 16, rubber, 6, 2);
    tile(-9, 305, -195 - thick, 24, 23, 6, steel, 3, 1);
    tile(-9, 305, -199 - thick, 14, 10, 3, orange, 2);
  }
  bind();
}

// On the hardsuits the exporter fused cylinders with boots and armour
// of the same finish. Remove disconnected back components, keeping the
// entire chest, belt and boots. Never cut through a connected surface.
const stripped = new WeakMap();
function stripTank(mesh) {
  const g = mesh.geometry;
  if (stripped.has(g)) {
    mesh.geometry = stripped.get(g);
    return;
  }
  const { position } = g.attributes,
    ix = g.index;
  if (!ix) return;
  const sk = mesh.skeleton,
    basis = sk.boneInverses[sk.bones.findIndex((b) => b.name === 'pelvis')].clone().multiply(mesh.bindMatrix);
  const parents = new Int32Array(position.count),
    p = new T.Vector3(),
    depth = new Float32Array(position.count);
  const find = (i) => {
    while (i !== parents[i]) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  };
  for (let i = 0; i < position.count; i++) {
    parents[i] = i;
    depth[i] = p.fromBufferAttribute(position, i).applyMatrix4(basis).z;
  }
  for (let i = 0; i < ix.count; i += 3) {
    const a = find(ix.getX(i));
    parents[find(ix.getX(i + 1))] = a;
    parents[find(ix.getX(i + 2))] = a;
  }
  const back = new Map(),
    keep = [];
  for (let i = 0; i < position.count; i++) {
    const j = find(i);
    back.set(j, Math.max(back.get(j) ?? -Infinity, depth[i]));
  }
  const limit = mesh.name.includes('Lifepack_metal') ? -0.09 : mesh.name.includes('Lifepack') ? -0.141 : -0.11;
  for (let i = 0; i < ix.count; i += 3)
    if (back.get(find(ix.getX(i))) > limit) keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
  // Compact as well as reindex. Grounding and sling clearance use all
  // vertices, including any that a simple index edit would leave behind.
  const dst = new T.BufferGeometry(),
    used = [...new Set(keep)],
    remap = new Map(used.map((v, i) => [v, i]));
  for (const [key, attr] of Object.entries(g.attributes)) {
    const out = new T.BufferAttribute(
      new attr.array.constructor(used.length * attr.itemSize),
      attr.itemSize,
      attr.normalized,
    );
    for (let i = 0; i < used.length; i++)
      for (let j = 0; j < attr.itemSize; j++) out.setComponent(i, j, attr.getComponent(used[i], j));
    dst.setAttribute(key, out);
  }
  dst.setIndex(keep.map((i) => remap.get(i)));
  dst.computeBoundingBox();
  dst.computeBoundingSphere();
  stripped.set(g, dst);
  mesh.geometry = dst;
}

export function fitGear(pieces, id) {
  const config = PACKS[id];
  if (!config && id !== 'dockmaster' && id !== 'hood') return;
  const pair = pieces.find(([o]) => o.isSkinnedMesh && o.skeleton.bones.some((b) => b.name === 'spine_03'));
  if (!pair) return;
  const [source, parent] = pair;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const [o] = pieces[i];
    if (/^Pack(?:_|$)/.test(o.name)) {
      o.removeFromParent();
      pieces.splice(i, 1);
    } else if (/Lifepack|\+Jet\b|\+Pack_/.test(o.name)) stripTank(o);
  }
  let styles = cache.get(source.geometry);
  if (!styles) cache.set(source.geometry, (styles = new Map()));
  if (!styles.has(id)) {
    // Keep removable back gear separate from a jacket, hood or apron,
    // even where the two layers use the same material.
    const cloth = workshop(source);
    outerwear(cloth, id);
    const meshes = cloth.finish(config?.[2]);
    if (config) {
      const gear = workshop(source);
      drawPack(gear, ...config);
      harness(gear, ...config);
      for (const part of gear.finish(config[2])) meshes.push({ ...part, backpack: true });
    }
    styles.set(id, meshes);
  }
  for (const { geometry, name, color, backpack } of styles.get(id)) {
    const metal = name === 'Hardware';
    const mat = new T.MeshStandardMaterial({
      color,
      vertexColors: true,
      roughness: metal ? 0.37 : 0.77,
      metalness: metal ? 0.68 : 0.04,
    });
    const m = new T.SkinnedMesh(geometry, mat);
    m.name = name;
    m.userData.kit = true;
    if (backpack) m.userData.backpack = true;
    m.bind(source.skeleton, source.bindMatrix);
    pieces.push([m, parent]);
  }
}
function outerwear({ tile, run, pipe, loft, bind }, id) {
  function tunic(x, y) {
    const a = T.MathUtils.smoothstep(y, 37, 190),
      b = T.MathUtils.smoothstep(y, 182, 348);
    return { spine_01: 1 - a, spine_02: a - b, spine_03: b };
  }
  bind(tunic);
  if (id === 'hood' || id === 'switchback') {
    // Stowed hood. Its mouth folds back on itself around the neck and
    // the extra material rests lower at the back, over the bag strap.
    const fold = ([w, h, r, z, dip], theta) => {
      const side = Math.sin(theta),
        rear = Math.cos(theta);
      const crease = 5 * Math.sin(5 * theta + 0.2) + 4 * Math.cos(theta * 3 + 1);
      return [
        (w + crease) * side,
        h - dip * Math.max(0, rear) ** 2 - 46 * Math.max(0, -rear) ** 4 + crease * 0.7,
        z + (r + crease) * rear + 5 * side,
      ];
    };
    const c = id === 'hood' ? 0x464e5b : 0x743523;
    const rim = [143, 580, 124, 22, 29],
      throat = [107, 565, 93, 7, 26];
    loft(
      [
        [110, 526, 112, 25, 50],
        [140, 529, 147, 35, 57],
        [152, 545, 143, 35, 56],
        [149, 551, 134, 28, 42],
        [160, 568, 146, 30, 39],
        [157, 579, 142, 29, 34],
        rim,
      ],
      56,
      c,
      fold,
    );
    loft([rim, [129, 580, 110, 16, 23], throat, [96, 521, 77, 6, 34]], 56, rubber, fold);
    for (const sign of [-1, 1]) {
      const y = sign > 0 ? 414 : 397;
      pipe(
        [
          [sign * 58, 526, -74],
          [sign * 58, 493, -112],
          [sign * 61, 445, -132],
          [sign * 65, y, -157],
        ],
        3,
        rubber,
        11,
      );
      tile(sign * 65, y, -157, 9, 22, 10, alloy, 4, 2);
    }
  }
  if (id === 'lifeguard') {
    // Two buoyancy chambers folded over the shoulders. Leave the throat
    // and the centre zip clear, with buckles on the webbing underneath.
    for (const s of [-1, 1]) {
      const path = [
        [s * 119, 460, 84],
        [s * 114, 518, 36],
        [s * 108, 518, -44],
        [s * 91, 466, -108],
        [s * 82, 393, -156],
        [s * 78, 307, -170],
        [s * 71, 223, -152],
        [s * 69, 168, -135],
      ];
      run(path, 85, 69, 0xb04124, 30);
      run(path, 76, 75, 0xff7020, 30);
      for (const [y, d] of [
        [366, 201],
        [259, 201],
      ])
        tile(s * 80, y, -d, 76, 17, 10, chalk, 5, 2);
      for (const j of [0, 1]) tile(s * 78, 327 - 13 * j, -208, 39, 5, 5, rubber, 1);
      tile(s * 74, 211, -191, 38, 38, 21, steel, 8, 3);
      tile(s * 74, 211, -204, 24, 21, 10, rubber, 4);
      tile(s * 74, 211, -210, 15, 5, 4, 0xffb341);
    }
    run(
      [
        [-74, 211, -178],
        [0, 211, -160],
        [74, 211, -178],
      ],
      32,
      13,
      rubber,
      6,
    );
  }
  if (id === 'salvage') {
    // Heat-resistant bib, separate chest pocket and leather tool loops.
    const leather = 0x64402d;
    run(
      [
        [0, 408, -130],
        [0, 346, -155],
        [0, 278, -163],
        [0, 161, -140],
        [0, 72, -123],
        [0, 20, -113],
      ],
      207,
      38,
      leather,
      22,
    );
    for (const s of [-1, 1]) {
      run(
        [
          [s * 91, 398, -149],
          [s * 90, 333, -177],
          [s * 89, 263, -182],
          [s * 85, 163, -156],
          [s * 84, 29, -133],
        ],
        8,
        9,
        0xac7a49,
        14,
      );
      tile(s * 88, 376, -173, 19, 19, 8, brass, 8, 3);
    }
    tile(0, 232, -178, 144, 79, 40, 0x452c23, 8, 3);
    // Separate split apron flaps. Only the narrow top of each panel
    // bends at the hip. The pockets follow the thigh rigidly.
    for (const side of [-1, 1]) {
      bind((x, y) => {
        const leg = 1 - T.MathUtils.smoothstep(y, -94, 40);
        return { pelvis: 1 - leg, [side > 0 ? 'thigh_l' : 'thigh_r']: leg };
      });
      const skirt = [
        [67, 65, -122],
        [70, 22, -127],
        [77, -27, -147],
        [86, -81, -163],
        [94, -145, -142],
        [102, -217, -129],
        [109, -267, -111],
      ].map(([x, y, z]) => [x * side, y, z]);
      run(skirt, 155, 22, leather, 14);
      for (const d of [-63, 63])
        run(
          skirt.map(([x, y, z]) => [x + d, y, z - 11]),
          4,
          3,
          0xae7f4e,
          14,
        );
      tile(99 * side, -188, -135, 115, 103, 42, 0x482f24, 10, 4);
      tile(99 * side, -154, -158, 112, 30, 10, leather, 6, 3);
      tile(99 * side, -156, -165, 12, 12, 4, brass, 5, 1);
    }
    bind(tunic);
    tile(0, 260, -201, 147, 19, 11, leather, 4, 2);
    for (let j = 0; j < 3; j++) {
      tile(-48 + j * 21, 218, -199, 12, 60, 12, steel, 4);
      tile(-48 + j * 21, 246, -205, 11, 17, 9, j ? orange : brass, 3);
    }
    tile(6, 102, -150, 264, 55, 24, rubber, 7, 3);
    for (let j = -2; j <= 2; j++) tile(j * 48, 103, -167, 23, 57, 16, j === 0 ? brass : leather, 3, 1);
  }
  if (id === 'dockmaster') {
    // A woven sash, gold braid and two rows of enamel service bars.
    const points = [
      [-120, 477, 71],
      [-124, 542, 27],
      [-115, 542, -37],
      [-111, 494, -94],
      [-94, 428, -134],
      [-53, 364, -165],
      [1, 279, -169],
      [69, 188, -151],
      [125, 108, -112],
      [162, 62, -63],
      [168, 47, 6],
      [141, 51, 69],
    ];
    run(points, 71, 25, 0x621f2a, 36);
    run(points, 54, 29, 0xa33838, 36);
    run(points, 7, 32, brass, 36);
    for (const s of [-1, 1]) {
      pipe(
        points.slice(4, 9).map(([x, y, d]) => [x + s * 23, y + s * 15, d - 15]),
        2.4,
        brass,
        12,
      );
    }
    tile(0, 278, -178, 53, 52, 13, brass, 12, 4, 0.57);
    tile(0, 278, -186, 35, 34, 6, rubber, 9, 1, 0.57);
    tile(0, 278, -190, 20, 20, 5, brass, 8, 1, 0.57);
    tile(76, 369, -138, 78, 41, 47, 0x182129, 4, 2);
    for (let j = 0; j < 6; j++) {
      const x = 54 + (j % 3) * 22,
        y = 359 + Math.floor(j / 3) * 17;
      tile(x, y, -166, 20, 13, 6, [red, 0x328585, chalk, 0x355483, sand, 0xad3d37][j], 2);
      tile(x - 4, y, -170, 3, 12, 3, brass);
    }
    for (let i = 0; i < 2; i++) {
      const x = 144 - i * 16;
      pipe(
        [
          [x, 473, -73],
          [x, 496, -52],
          [x, 508, -12],
          [x, 496, 34],
        ],
        6,
        brass,
        10,
      );
    }
  }
  if (id === 'icefield') {
    // Padded neck gaiter and a clipped survey instrument.
    for (let j = 0; j < 3; j++) {
      const y = 494 + 20 * j;
      pipe(
        [
          [-100, y, -48],
          [-70, y, -101],
          [0, y - 22, -127],
          [70, y, -101],
          [100, y, -48],
        ],
        26 - j * 2,
        j === 2 ? 0x445156 : 0x273f49,
        18,
      );
    }
    tile(-90, 370, -185, 73, 129, 58, rubber, 12, 4);
    tile(-90, 370, -215, 66, 116, 11, steel, 6, 2);
    tile(-90, 389, -222, 49, 47, 6, 0x192b33, 4);
    for (let j = 0; j < 4; j++) tile(-94 - j * 2, 403 - j * 8, -226, 33 - j * 4, 3, 3, aqua);
    for (let j = 0; j < 3; j++) tile(-105 + j * 15, 340, -225, 9, 14, 7, j === 0 ? orange : web, 2);
    pipe(
      [
        [-93, 429, -178],
        [-100, 461, -158],
        [-86, 485, -135],
      ],
      6,
      orange,
      7,
    );
  }
  if (id === 'nightwatch') {
    tile(-89, 342, -173, 67, 97, 98, steel, 8, 3);
    tile(-89, 349, -224, 47, 57, 7, rubber, 3);
    for (let j = 0; j < 4; j++) tile(-89, 366 - j * 11, -228, j === 0 ? 30 : 34, 4, 4, j === 0 ? aqua : edge);
    pipe(
      [
        [-90, 387, -208],
        [-97, 420, -193],
        [-115, 436, -125],
      ],
      5,
      rubber,
      12,
    );
    tile(0, 416, -151, 101, 21, 30, web, 3, 1);
    for (const j of [-1, 0, 1]) tile(25 * j, 416, -168, 19, 5, 5, aqua, 1);
  }
  if (id === 'switchback') {
    bind({ pelvis: 1 });
    tile(108, 46, -107, 143, 108, 101, rubber, 20, 11);
    tile(107, 33, -155, 135, 104, 36, 0x786047, 14, 6);
    tile(107, 57, -174, 131, 52, 18, 0x906d4a, 9, 4);
    for (const s of [-1, 1]) {
      tile(108 + s * 40, 31, -183, 21, 94, 10, web, 3);
      tile(108 + s * 40, 37, -191, 24, 24, 9, brass, 4, 1);
    }
  }
}
