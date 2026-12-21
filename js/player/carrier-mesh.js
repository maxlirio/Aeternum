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
} from 'three';
import { carrierPattern } from './carrier-fit.js';

// Support planes of a convex section, in the carrier's transverse plane.
const angles = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)]);
const polymer = 0x202933,
  lip = 0x47535c,
  trim = 0x657480,
  web = 0x1a2026,
  seam = 0x3b444a,
  steel = 0x9ca7aa,
  inside = 0x10151b,
  latch = 0xbc874d;
const mat = new MeshStandardMaterial({ vertexColors: true, metalness: 0.23, roughness: 0.61, side: DoubleSide });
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
function workshop() {
  const xyz = [],
    colors = [],
    idx = [],
    c = new Color();
  function path(points, color) {
    c.setHex(color);
    const start = xyz.length / 3;
    for (const p of points) {
      xyz.push(...p);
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
      rim = circle(0.0012, r, trim),
      top = circle(0.0019, r * 0.73, steel),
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
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new Mesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { path, join, cap, block, stud, finish };
}

function sheath(shop, form, side, knife) {
  const { path, join, cap, block, stud } = shop;
  const rings = form.rings,
    first = rings[0],
    last = rings.at(-1);
  const length = last.z - first.z;
  // Rake the mouth back from the sights. Keep the trigger side covered.
  const rake = knife ? 0 : Math.min(length * 0.23, 0.035);
  const cut = (y, z) =>
    rake * Math.max(0, Math.min(1, (y - 0.046) / 0.052)) * Math.max(0, 1 - (z - first.z) / length);
  let prev;
  function section({ z, h }, pad, color, shift = 0) {
    const points = loop(h, z + shift, pad);
    for (const p of points) p[2] += cut(p[1], z);
    const edge = path(points, color);
    if (prev) join(prev, edge);
    prev = edge;
    return edge;
  }
  const tip = section(last, 0.002, inside, -0.001);
  for (let i = rings.length - 2; i >= 0; i--) section(rings[i], 0.002, inside);
  section(first, 0.003, trim, -0.002);
  section(first, 0.006, lip, -0.002);
  section(first, 0.007, lip);
  section(first, 0.007, polymer, 0.005);
  section(first, 0.005, polymer, 0.007);
  for (let i = 1; i < rings.length; i++) section(rings[i], 0.005, polymer);
  section(last, 0.0045, lip, 0.002);
  const bottom = section(last, 0.0025, inside, 0.003);
  if (knife) {
    cap(bottom);
    cap(tip, true);
  } else join(bottom, tip);
  // Low thumb release and recessed rivets on the outside of the shell.
  const middle = (first.h[6] - first.h[18]) * 0.5;
  const surface = first.h[side === 1 ? 0 : 12];
  const release = first.z + cut(middle, first.z);
  const width = Math.min(0.026, (first.h[6] + first.h[18]) * 0.42);
  block(lip, side * (surface + 0.005), middle, release + 0.012, 0.005, width, 0.027);
  block(latch, side * (surface + 0.008), middle, release + 0.004, 0.002, width * 0.62, 0.004);
  stud(side * (surface + 0.008), middle, release + 0.018, side);
  // Moulded stiffening flute follows the changing outside face.
  let lastStrip;
  const ix = side === 1 ? 0 : 12;
  for (const { h, z } of rings.slice(2, -1)) {
    const y = (h[6] - h[18]) * 0.5,
      r = Math.min(0.013, (h[6] + h[18]) * 0.15);
    const ring = path(
      [
        [-r, -0.003],
        [-r, 0.0003],
        [-r * 0.7, 0.0018],
        [r * 0.7, 0.0018],
        [r, 0.0003],
        [r, -0.003],
      ].map(([dy, dx]) => [side * (h[ix] + 0.005 + dx), y + dy, z + cut(y + dy, z)]),
      web
    );
    if (lastStrip) join(lastStrip, ring);
    else cap(ring, true);
    lastStrip = ring;
  }
  if (lastStrip) cap(lastStrip);
  for (const j of [0.41, 0.77]) {
    const { h, z } = rings[Math.floor((rings.length - 1) * j)];
    stud(
      side * (h[side === 1 ? 0 : 12] + 0.0066),
      (h[6] - h[18]) * 0.5,
      z + cut((h[6] - h[18]) * 0.5, z),
      side,
      0.0035
    );
  }
}

// Fit a band to the worn trousers and cargo pockets at the selected
// height. Cache the thigh samples, never reskin the outfit on each frame.
const legVertices = new WeakMap();
export function fitThigh(root, bone, carrier, form, side) {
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
    p.z -= 0.055;
    if (p.z < -0.028 || p.z > form.rings.at(-1).z + 0.02 || Math.abs(p.x) > 0.15 || Math.abs(p.y) > 0.15) continue;
    if (p.y > -0.058 && p.y < 0.126) extent = Math.max(extent, p.x * side);
    if (Math.abs(p.z - z) > 0.028) continue;
    for (let i = 0; i < h.length; i++) h[i] = Math.max(h[i], p.x * angles[i][0] + p.y * angles[i][1]);
  }
  const pad = side === 1 ? -form.minX : form.maxX;
  return { h, depth: extent + pad + 0.012 };
}

function hanger(shop, form, side, standOff, bandShape) {
  const { path, join, block, stud } = shop;
  const z = form.recipe[2],
    offset = -side * standOff;
  const band = (dz, thick, color) =>
    path(
      loop(bandShape, z + dz, thick + 0.001 - dz * 0.12).map(([x, y, d]) => [x + offset, y, d]),
      color
    );
  let p = band(-0.014, 0, web);
  const start = p;
  for (const [dz, t, c] of [
    [-0.014, 0.003, seam],
    [-0.012, 0.004, seam],
    [-0.01, 0.004, web],
    [0.01, 0.004, web],
    [0.012, 0.004, seam],
    [0.014, 0.003, seam],
    [0.014, 0, web],
  ]) {
    const q = band(dz, t, c);
    join(p, q);
    p = q;
  }
  join(p, start);
  const pad = form.rings[0].h[side === 1 ? 12 : 0];
  const ny = (form.rings[0].h[6] - form.rings[0].h[18]) * 0.5;
  const clip = -side * (pad + 0.009);
  block(web, clip, ny * 0.55, z * 0.53, 0.009, 0.045, z + 0.066);
  block(lip, clip, ny * 0.34, z, 0.015, 0.055, 0.03);
  block(trim, clip, ny * 0.34, z, 0.016, 0.032, 0.019);
  block(polymer, clip, ny * 0.75, z * 0.78, 0.012, Math.abs(ny) * 0.65 + 0.024, 0.055);
  stud(clip + side * 0.008, ny * 0.34, z, side, 0.005);
}

function backClips(shop, form, depth) {
  const { block, stud } = shop;
  const [start, end] = form.recipe;
  // Two open catches leave a clear line of travel out of the back plate.
  // Their saddles contact the inboard face at the measured width of each
  // station, so a thin shaft and a wide receiver sit at different depths.
  const rail = Math.min(-0.035, form.minX - 0.012);
  const spacer = Math.max(0.022, depth - 0.145 + rail);
  block(web, rail - spacer * 0.5, 0, (start + end) * 0.5, spacer, 0.072, Math.min(0.157, end - start + 0.028));
  block(polymer, rail, 0, (start + end) * 0.5, 0.014, 0.039, end - start + 0.041);
  block(lip, rail + 0.007, 0, (start + end) * 0.5, 0.004, 0.017, end - start - 0.025);
  for (let i = 0; i < 2; i++) {
    const h = form.bands[i],
      z = form.recipe[i],
      x = -h[12] - 0.003;
    const mid = (h[6] - h[18]) * 0.5,
      half = (h[6] + h[18]) * 0.5 + 0.006;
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

export function makeCarrier(form, back, side, depth, knife, bandShape) {
  const shop = workshop();
  let strap;
  if (back) backClips(shop, form, depth);
  else {
    const belt = workshop();
    hanger(belt, form, side, depth, bandShape);
    strap = belt.finish();
    strap.name = 'Thigh hanger';
    sheath(shop, form, side, knife);
    // Sliding pin on the inboard face runs into the hanger. It stays
    // seated as the shell tilts out to release the handle.
    const z = form.recipe[2];
    const h = form.rings.find((r) => r.z >= z).h;
    const x = -side * (h[side === 1 ? 12 : 0] + 0.004);
    shop.block(trim, x - side * 0.023, (h[6] - h[18]) * 0.25, z, 0.048, 0.021, 0.014);
  }
  const shell = shop.finish();
  shell.name = back ? 'Back catches' : knife ? 'Blade sheath' : 'Moulded holster';
  return { shell, strap };
}
