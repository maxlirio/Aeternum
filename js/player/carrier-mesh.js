import {
  BufferGeometry,
  Float32BufferAttribute,
  Vector3 as V,
  Matrix4,
  Quaternion,
  Color,
  Mesh,
  MeshStandardMaterial,
  DoubleSide,
  DataTexture,
  RepeatWrapping,
  LinearMipmapLinearFilter,
  LinearFilter,
} from 'three';
import { carrierPattern } from './carrier-fit.js';

// Support planes of a convex section, in the carrier's transverse plane.
const angles = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)]);
const polymer = 0x202933,
  lip = 0x47535c,
  trim = 0x657480,
  web = 0x1a2026,
  steel = 0x9ca7aa,
  inside = 0x10151b,
  latch = 0xbc874d;
const mat = new MeshStandardMaterial({ vertexColors: true, metalness: 0.23, roughness: 0.61, side: DoubleSide });
// A small repeatable grain shared by every cut of leather. No per-suit
// texture allocations or calls to the world's random number generator.
function leatherMaterial() {
  const size = 128,
    data = new Uint8Array(size * size * 4);
  let seed = 417;
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = data[i + 1] = data[i + 2] = 168 + (seed >>> 26);
    data[i + 3] = 255;
  }
  const map = new DataTexture(data, size, size);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new MeshStandardMaterial({
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: 0.00055,
    roughness: 0.72,
    metalness: 0.025,
    side: DoubleSide,
  });
}
const leather = leatherMaterial();
const forms = new Map();

// Measure the loaded parts after stock sizing and rolling broad tools flat.
// Clip triangles at every station. Long spars and thin blades frequently
// have no vertices at all between the throat and the tip.
function measure(gun, model, roll, back) {
  const recipe = carrierPattern(model, back);
  const stations = [];
  if (back) {
    for (const d of recipe) stations.push(d - 0.017, d + 0.017);
  } else {
    const [mouth, toe] = recipe;
    const steps = Math.ceil((toe - mouth) / 0.012);
    for (let j = 0; j <= steps; j++) stations.push(mouth - model.grip[2] + ((toe - mouth) * j) / steps);
  }
  const bins = Array.from({ length: stations.length + 1 }, () => new Float64Array(24).fill(-Infinity));
  let minX = Infinity,
    maxX = -Infinity;
  const add = (bin, x, y) => {
    for (let i = 0; i < angles.length; i++) {
      const d = x * angles[i][0] + y * angles[i][1];
      if (d > bin[i]) bin[i] = d;
    }
  };
  gun.updateWorldMatrix(true, true);
  const toLocal = new Matrix4()
    .makeRotationFromQuaternion(roll)
    .multiply(new Matrix4().makeTranslation(...model.grip.map((v) => -v)))
    .multiply(gun.matrixWorld.clone().invert());
  gun.traverse((obj) => {
    if (!obj.isMesh) return;
    const m = new Matrix4().multiplyMatrices(toLocal, obj.matrixWorld);
    const {
      attributes: { position: p },
      index,
    } = obj.geometry;
    const vertices = [];
    for (let i = 0; i < p.count; i++) {
      const v = new V().fromBufferAttribute(p, i).applyMatrix4(m);
      let k = 0;
      while (k < stations.length && v.z >= stations[k]) k++;
      vertices.push({ v, k });
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      add(bins[k], v.x, v.y);
    }
    const vertex = (i) => vertices[index ? index.getX(i) : i];
    function edge(a, b) {
      if (a.k > b.k) {
        const swap = a;
        a = b;
        b = swap;
      }
      for (let i = a.k; i < b.k; i++) {
        const t = (stations[i] - a.v.z) / (b.v.z - a.v.z);
        const x = a.v.x + (b.v.x - a.v.x) * t,
          y = a.v.y + (b.v.y - a.v.y) * t;
        add(bins[i], x, y);
        add(bins[i + 1], x, y);
      }
    }
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      const a = vertex(i),
        b = vertex(i + 1),
        c = vertex(i + 2);
      if (a.k === b.k && b.k === c.k) continue;
      edge(a, b);
      edge(b, c);
      edge(c, a);
    }
  });
  if (back) return { recipe, bands: [bins[1], bins[3]], minX, maxX };

  // Sweep out along -Z. The mouth must admit every cross-section that
  // passes through it. Extend each slab to both neighbouring rings.
  const sections = bins.slice(1);
  for (let i = sections.length - 2; i >= 0; i--)
    for (let j = 0; j < 24; j++) sections[i][j] = Math.max(sections[i][j], sections[i + 1][j]);
  const rings = stations.map((z, i) => ({ z, h: sections[Math.max(0, i - 1)] }));
  // The blade sheath ends just past the tip, never in an infinite section.
  for (let i = 1; i < rings.length; i++) if (!isFinite(rings[i].h[0])) rings[i].h = rings[i - 1].h;
  return { recipe, rings, minX, maxX };
}

// Turn broad heads flat against the rail. Mount blades and hammers
// edge-out so the fingers can keep their purchase as the edge comes
// forward. Flipping a tool after pickup would spin it inside the palm.
export function carrierRoll(arm, model, back) {
  const flat = !arm.ranged && model.hi[0] - model.lo[0] > model.hi[1] - model.lo[1];
  const reverse = back && (arm.form === 'blade' || arm.form === 'maul' || (arm.form === 'lance' && !flat));
  const angle = (flat ? Math.PI / 2 : 0) - (reverse ? Math.PI : 0);
  return new Quaternion().setFromAxisAngle(new V(0, 0, 1), angle);
}

export function carrierForm(gun, model, roll, back) {
  const key = model.id;
  if (!forms.has(key)) forms.set(key, measure(gun, model, roll, back));
  return forms.get(key);
}

// Offset the measured silhouette by the lining and wall thickness. Adjacent
// support lines intersect at each corner of the mould, including sight rails.
function loop(h, z, pad) {
  return angles.map(([x, y], i) => {
    const j = (i + 1) % 24,
      [u, v] = angles[j],
      det = x * v - y * u;
    const a = h[i] + pad,
      b = h[j] + pad;
    return [(a * v - y * b) / det, (x * b - a * u) / det, z];
  });
}

// Batch the liner, rolled edges, webbing and fasteners into a single draw.
function workshop(material = mat) {
  const xyz = [],
    colors = [],
    uv = [],
    idx = [],
    c = new Color();
  function path(points, color) {
    c.setHex(color);
    const start = xyz.length / 3;
    for (const p of points) {
      xyz.push(...p);
      if (material === leather) uv.push((p[0] + p[1] * 0.67) * 18, (p[2] + p[1] * 0.34) * 18);
      colors.push(c.r, c.g, c.b);
    }
    return { start, n: points.length };
  }
  function join(a, b, open = false) {
    for (let i = 0; i < a.n - (open ? 1 : 0); i++) {
      const j = (i + 1) % a.n;
      idx.push(a.start + i, a.start + j, b.start + j, a.start + i, b.start + j, b.start + i);
    }
  }
  function cap(a, reverse = false) {
    for (let i = 1; i < a.n - 1; i++)
      idx.push(a.start, a.start + i + (reverse ? 1 : 0), a.start + i + (reverse ? 0 : 1));
  }
  function block(color, x, y, z, w, h, d, bevel = 0.003) {
    const r = Math.min(w * 0.24, h * 0.24, d * 0.24, bevel);
    const ring = (at, inset) => {
      const a = w * 0.5 - inset,
        b = h * 0.5 - inset;
      return path(
        [
          [-a + r, -b],
          [a - r, -b],
          [a, -b + r],
          [a, b - r],
          [a - r, b],
          [-a + r, b],
          [-a, b - r],
          [-a, -b + r],
        ].map(([u, v]) => [x + u, y + v, z + at]),
        color
      );
    };
    const a = ring(-d * 0.5, r * 0.45),
      b = ring(-d * 0.5 + r, 0),
      e = ring(d * 0.5 - r, 0),
      f = ring(d * 0.5, r * 0.45);
    cap(a, true);
    join(a, b);
    join(b, e);
    join(e, f);
    cap(f);
  }
  function stud(x, y, z, sign, r = 0.004) {
    const circle = (dx, radius, color) =>
      path(
        angles
          .filter((_, i) => i % 2 === 0)
          .map(([u, v]) => [x + sign * dx, y + u * radius, z + sign * v * radius]),
        color
      );
    const base = circle(-0.001, r, inside),
      rim = circle(0.0012, r, material === leather ? 0x956032 : trim),
      top = circle(0.0019, r * 0.73, material === leather ? 0xe1ac66 : steel),
      hex = circle(0.002, r * 0.37, inside);
    join(base, rim);
    join(rim, top);
    join(top, hex);
    cap(hex);
  }
  function finish() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    if (uv.length) g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { path, join, cap, block, stud, finish };
}

// A folded strip with burnished edges and contrasting saddle stitches.
// The profile wraps the entire measured cross-section, including the
// sight line, so the empty loops still have an open path for the slide.
const hide = 0x653a27,
  grain = 0x49251c,
  edge = 0x955738,
  lining = 0x341d18,
  thread = 0xd4a265;
function strapLoop(shop, h, z, width, pad, offset = 0) {
  const { path, join } = shop;
  const half = width * 0.5;
  const ring = (dz, thickness) => loop(h, z + dz, pad + thickness).map(([x, y, d]) => [x + offset, y, d]);
  const start = path(ring(-half, 0), lining);
  let prev = start;
  for (const [dz, thick, color] of [
    [-half, 0.0026, lining],
    [-half + 0.001, 0.0037, edge],
    [-half + 0.002, 0.004, grain],
    [-half + 0.004, 0.004, hide],
    [half - 0.004, 0.004, hide],
    [half - 0.002, 0.004, grain],
    [half - 0.001, 0.0037, edge],
    [half, 0.0026, lining],
    [half, 0, lining],
  ]) {
    const next = path(ring(dz, thick), color);
    join(prev, next);
    prev = next;
  }
  join(prev, start);
  // Split at every corner so stitches never cut across the leather.
  const rim = ring(0, 0.00425);
  for (let i = 0; i < rim.length; i++) {
    const [x, y] = rim[i],
      [u, v] = rim[(i + 1) % rim.length];
    const n = Math.round(Math.hypot(u - x, v - y) / 0.0055);
    for (let j = 0; j < n; j++) {
      const a = (j + 0.16) / n,
        b = (j + 0.84) / n;
      for (const side of [-1, 1]) {
        const at = z + side * (half - 0.003);
        const stitch = (t, dz) => [x + (u - x) * t, y + (v - y) * t, at + dz];
        shop.cap(path([stitch(a, -0.00045), stitch(b, -0.0003), stitch(b, 0.00045), stitch(a, 0.0003)], thread));
      }
    }
  }
}

// A thin tongue behind the weapon ties the two loops to the thigh
// strap. Taper both ends and round the edges instead of a rigid plate.
function tongue(shop, x, y, from, to, width) {
  const { path, join, cap } = shop;
  let prev;
  for (const [z, f] of [
    [from, 0.55],
    [from + 0.004, 0.88],
    [from + 0.009, 1],
    [to - 0.009, 1],
    [to - 0.004, 0.88],
    [to, 0.55],
  ]) {
    const r = (width * f) / 2;
    const points = [
      [-0.002, -r + 0.001],
      [0, -r],
      [0.002, -r + 0.001],
      [0.002, r - 0.001],
      [0, r],
      [-0.002, r - 0.001],
    ];
    const next = path(
      points.map(([dx, dy]) => [x + dx, y + dy, z]),
      grain
    );
    if (prev) join(prev, next);
    else cap(next, true);
    prev = next;
  }
  cap(prev);
}

function loops(shop, form, side, blade) {
  const { rings } = form,
    first = rings[0],
    last = rings.at(-1);
  const start = blade ? first.z + 0.008 : Math.min(last.z - 0.047, Math.max(0.098, first.z + 0.033));
  const end = last.z - 0.003;
  const width = Math.min(0.026, (end - start) * 0.36);
  const face = side === 1 ? 0 : 12;
  const at = (z) => rings.findLast((r) => r.z <= z) || first;
  if (blade) {
    // A continuous flexible liner protects the cutting edge and point.
    let prev;
    for (const { h, z } of rings) {
      const next = shop.path(loop(h, z, 0.0028), lining);
      if (prev) shop.join(prev, next);
      prev = next;
    }
    shop.cap(prev);
  }
  const back = at(start).h;
  const mid = (back[6] - back[18]) * 0.5;
  const x = -side * (back[12 - face] + 0.006);
  const pivot = form.recipe[2];
  tongue(shop, x, mid, Math.min(start, pivot - 0.012), end, Math.min(0.035, back[6] + back[18]));
  // Fold the inboard leather around the pivot that joins it to the thigh.
  shop.block(lining, x - side * 0.002, (mid + 0.012) * 0.5, pivot, 0.005, Math.abs(mid - 0.012) + 0.014, 0.016);
  shop.block(lining, x - side * 0.015, 0.012, pivot, 0.03, 0.014, 0.012);
  for (const z of [start, end - width]) {
    const { h } = at(z);
    const pad = blade ? 0.003 : 0.0017;
    strapLoop(shop, h, z + width * 0.5, width, pad);
    const centre = (h[6] - h[18]) * 0.5;
    // Two brass snaps on the exposed overlap.
    for (const dy of [-1, 1]) {
      const y = centre + dy * Math.min(0.009, (h[6] + h[18]) * 0.18);
      shop.stud(side * (h[face] + pad + 0.004), y, z + width * 0.5, side, 0.0034);
    }
  }
}

// Fit a band to the worn trousers and cargo pockets at the selected
// height. Cache the thigh samples, never reskin the outfit on each frame.
const legVertices = new WeakMap();
export function fitThigh(root, bone, carrier, form, side, along = 0.055) {
  const suit = root.userData.outfit?.on || root;
  let old = legVertices.get(bone);
  if (!old || old.suit !== suit) {
    const vertices = [];
    root.updateMatrixWorld(true);
    const inverse = bone.matrixWorld.clone().invert();
    for (const node of root.children)
      node.traverseVisible((o) => {
        if (!o.isSkinnedMesh) return;
        const idx = o.geometry.attributes.skinIndex,
          bones = o.skeleton.bones;
        const transform = inverse.clone().multiply(o.matrixWorld);
        for (let i = 0; i < idx.count; i++)
          if (bones[idx.getX(i)] === bone) {
            vertices.push(o.getVertexPosition(i, new V()).applyMatrix4(transform));
          }
      });
    old = { suit, vertices };
    legVertices.set(bone, old);
  }
  const h = new Float64Array(24).fill(0.073);
  const q = carrier.quaternion.clone().invert(),
    p = new V();
  const z = form.recipe[2];
  let extent = 0.09;
  for (const v of old.vertices) {
    p.copy(v).applyQuaternion(q);
    p.y -= 0.012;
    p.z -= along;
    if (p.z < -0.028 || p.z > form.rings.at(-1).z + 0.02 || Math.abs(p.x) > 0.15 || Math.abs(p.y) > 0.15) continue;
    if (p.y > -0.058 && p.y < 0.126) extent = Math.max(extent, p.x * side);
    if (Math.abs(p.z - z) > 0.028) continue;
    for (let i = 0; i < h.length; i++) h[i] = Math.max(h[i], p.x * angles[i][0] + p.y * angles[i][1]);
  }
  const pad = side === 1 ? -form.minX : form.maxX;
  return { h, depth: extent + pad + 0.012 };
}

// A small brass buckle at the front quarter of the thigh. Set its
// tangent from the same two corners as the strap, even over a pocket.
function buckle(shop, h, z, offset, side) {
  const rim = loop(h, z, 0.005);
  const face = side === 1 ? 3 : 9;
  const [nx, ny] = angles[face];
  const x = (rim[face - 1][0] + rim[face][0]) * 0.5 + offset;
  const y = (rim[face - 1][1] + rim[face][1]) * 0.5;
  const at = (u, v, r) => [x - u * ny + r * nx, y + u * nx + r * ny, z + v];
  const frame = (w, d, depth, color) => {
    const a = w - 0.003,
      b = d - 0.003;
    return shop.path(
      [
        [-a, -d],
        [a, -d],
        [w, -b],
        [w, b],
        [a, d],
        [-a, d],
        [-w, b],
        [-w, -b],
      ].map(([u, v]) => at(u, v, depth)),
      color
    );
  };
  const outer = frame(0.016, 0.021, -0.003, lining);
  const top = frame(0.016, 0.021, 0.002, latch);
  const inner = frame(0.012, 0.017, 0.002, 0xf4c783);
  shop.join(outer, top);
  shop.join(top, inner);
  shop.join(inner, frame(0.012, 0.017, -0.003, grain));
  const bar = (u) =>
    shop.path([at(u, -0.0015, 0), at(u, 0.0015, 0), at(u, 0.0015, 0.003), at(u, -0.0015, 0.003)], latch);
  shop.join(bar(-0.014), bar(0.014));
}

function hanger(shop, form, side, standOff, bandShape, hinge) {
  const z = form.recipe[2];
  strapLoop(shop, bandShape, z, 0.032, 0.001, -side * standOff);
  buckle(shop, bandShape, z, -side * standOff, side);
  const face = side === 1 ? 0 : 12;
  const x = side * (bandShape[face] + 0.006 - standOff);
  tongue(shop, x, 0.012, z - 0.033, z + 0.033, 0.032);
  if (hinge) {
    // Extend the saddle along the front of the band to the cross-draw pin.
    shop.block(grain, x + 0.002, 0.5 * (hinge + 0.012), z, 0.008, hinge + 0.008, 0.027);
    shop.stud(x + 0.006, hinge, z, side, 0.006);
  }
  for (const dz of [-0.022, 0.022]) shop.stud(x + side * 0.002, 0.012, z + dz, side);
}

function backClips(shop, form, depth, anchor) {
  const { block, stud } = shop;
  const [start, end] = form.recipe;
  // Two open catches leave a clear line of travel out of the back plate.
  // Their saddles contact the inboard face at the measured width of each
  // station, so a thin shaft and a wide receiver sit at different depths.
  const rail = Math.min(-0.035, form.minX - 0.012);
  // Run the track to the shoulder blades even when both catches sit
  // above them. Two padded feet bed into the suit, carrying a bolted plate.
  const z0 = anchor?.z ?? (start + end) * .5;
  const y0 = Math.max(-.072, Math.min(.072, anchor?.y ?? 0));
  const lo = Math.min(start - .02, z0 - .052), hi = Math.max(end + .02, z0 + .052);
  // The receiver can sit a full grip height above its model origin.
  // Centre the track on the two measured cradles, not the trigger.
  const track = form.bands.reduce((y, h) => y + (h[6] - h[18]) / 4, 0);
  const seat = Math.min(rail - .012, .148 - depth);
  const inner = .071 - depth;
  for (const z of [z0 - .044, z0 + .044]) {
    block(web, (seat + inner) / 2, y0, z, seat - inner, .092, .055, .009);
    block(inside, (rail + seat) / 2, (y0 + track) / 2, z, rail - seat + .008, .038 + Math.abs(y0 - track), .036);
  }
  block(polymer, seat, y0, z0, .016, .108, .156, .006);
  for (const sign of [-1, 1]) {
    const y = y0 + sign * .041;
    block(lip, seat + .008, y, z0, .007, .012, .132);
    for (const z of [z0 - .054, z0 + .054]) stud(seat + .012, y, z, 1);
  }
  block(polymer, rail, track, (lo + hi) / 2, .014, .039, hi - lo);
  block(lip, rail + .007, track, (lo + hi) / 2, .004, .017, hi - lo - .028);
  for (let i = 0; i < 2; i++) {
    const h = form.bands[i],
      z = form.recipe[i],
      x = -h[12] - 0.003;
    const mid = (h[6] - h[18]) * 0.5,
      half = (h[6] + h[18]) * 0.5 + 0.006;
    block(inside, rail, (track + mid) / 2, z, .012, Math.abs(track - mid) + .018, .032);
    block(inside, (x + rail) * 0.5, mid, z, x - rail, half * 2, 0.032);
    for (const sign of [-1, 1]) {
      const y = mid + sign * half;
      block(lip, x + 0.007, y, z, 0.023, 0.008, 0.031);
      block(trim, x + 0.016, y, z, 0.007, 0.009, 0.024);
      stud(x + 0.019, y, z, 1, 0.003);
    }
    block(latch, x + 0.011, mid - half, z, 0.003, 0.009, 0.012);
  }
}

export function makeCarrier(form, back, side, depth, knife, bandShape, hinge = 0, anchor = null) {
  const shop = workshop(back ? mat : leather);
  let strap;
  if (back) backClips(shop, form, depth, anchor);
  else {
    const belt = workshop(leather);
    hanger(belt, form, side, depth, bandShape, hinge);
    strap = belt.finish();
    strap.name = 'Leather thigh strap';
    loops(shop, form, side, knife);
  }
  const shell = shop.finish();
  shell.name = back ? 'Back catches' : knife ? 'Leather blade sheath' : 'Leather retention straps';
  return { shell, strap };
}
