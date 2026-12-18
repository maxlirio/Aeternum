// The exported wardrobe drops hidden triangles, including the skin under
// a sealed helmet. Give the layers an opaque interior even at full reach.
// Sections below are measured in metres in the pelvis bind frame. Each
// outfit has its own quantization transform and joint ordering.
import * as T from 'three';

const cache = new WeakMap();
function liningGeometry(mesh, sealed) {
  const sk = mesh.skeleton;
  const ids = new Map(sk.bones.map((b, i) => [b.name, i]));
  const toMesh = sk.boneInverses[ids.get('pelvis')].clone().invert();
  const xyz = [],
    rgb = [],
    joints = [],
    weights = [],
    tri = [];
  const point = new T.Vector3(),
    colour = new T.Color();
  function vertex(x, y, z, tone, blend) {
    point.set(x, y, z).applyMatrix4(toMesh);
    xyz.push(point.x, point.y, point.z);
    colour.setHex(tone);
    rgb.push(colour.r, colour.g, colour.b);
    const list = Object.entries(blend);
    for (let j = 0; j < 4; j++) {
      joints.push(j < list.length ? ids.get(list[j][0]) : 0);
      weights.push(j < list.length ? list[j][1] : 0);
    }
  }
  // Each tube is closed, overlaps the next section and shares its joint
  // weights at the join. The cross section can tilt with the sleeve.
  function tube(rows, n = 18, tilt = 0) {
    const first = xyz.length / 3;
    const c = Math.cos(tilt),
      s = Math.sin(tilt);
    const inset = n === 40 ? 1 : tilt ? 0.58 : 0.71;
    for (const [index, [x, y, z, w, d, blend, tone = 0x1d252e]] of rows.entries()) {
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * Math.PI) / n,
          dx = w * inset * Math.sin(a),
          k = xyz.length / 3;
        vertex(x + c * dx, y + s * dx, z + d * inset * Math.cos(a), tone, blend);
        const next = k + (i === n - 1 ? 1 - n : 1);
        if (index) tri.push(k - n, next - n, k, k, next - n, next);
      }
    }
    const last = xyz.length / 3 - n;
    for (let i = 1; i < n - 1; i++) tri.push(first, first + i + 1, first + i, last, last + i, last + i + 1);
  }
  const hips = { pelvis: 1 },
    lower = { spine_01: 1 },
    waist = { spine_02: 1 },
    chest = { spine_03: 1 };
  const collar = { spine_03: 0.5, clavicle_l: 0.25, clavicle_r: 0.25 };
  tube(
    [
      [0, -0.055, 0, 0.113, 0.07, hips],
      [0, -0.036, -0.012, 0.139, 0.089, hips],
      [0, 0.045, -0.01, 0.134, 0.088, lower],
      [0, 0.15, 0, 0.132, 0.088, waist],
      [0, 0.283, 0.01, 0.151, 0.099, { spine_02: 0.35, spine_03: 0.65 }],
      [0, 0.388, 0, 0.162, 0.095, chest],
      [0, 0.464, 0, 0.172, 0.076, collar],
      [0, 0.507, 0, 0.135, 0.057, collar],
      [0, 0.525, 0, 0.083, 0.047, collar],
    ],
    28,
  );
  for (const sign of [-1, 1]) {
    const side = sign === 1 ? 'l' : 'r';
    const joint = (a, b, t) => ({ [a + '_' + side]: 1 - t, [b + '_' + side]: t });
    // Back just the armholes. Covering the shin and elbow as well would
    // break through exposed skin when a knee or a forearm twists.
    tube(
      [
        [0.249 * sign, 0.404, -0.005, 0.04, 0.038, joint('clavicle', 'upperarm', 0.9)],
        [0.196 * sign, 0.455, -0.006, 0.062, 0.066, joint('clavicle', 'upperarm', 0.68)],
        [0.141 * sign, 0.458, 0, 0.054, 0.056, collar],
        [0.093 * sign, 0.43, 0, 0.04, 0.049, chest],
      ],
      16,
      (sign * Math.PI) / 4,
    );
  }
  if (sealed) {
    // Flared shoulder bib, compression bellows and a locking ring inside
    // the helmet. The top must follow the jaw opening even looking up.
    const rows = [
      [0, 0.416, 0, 0.135, 0.09, chest, 0x10161c],
      [0, 0.488, 0.003, 0.147, 0.095, collar, 0x1b2127],
      [0, 0.514, 0.006, 0.139, 0.087, collar, 0x2a333a],
      [0, 0.524, 0.009, 0.119, 0.081, collar, 0x101519],
    ];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14,
        edge = i % 2,
        head = t * t;
      const mix = { spine_03: (1 - t) ** 2, neck_01: 2 * t * (1 - t), head };
      rows.push([
        0,
        0.526 + 0.075 * t,
        0.012 + 0.028 * t,
        0.089 - 0.015 * t + 0.006 * edge,
        0.073 + 0.006 * edge,
        mix,
        edge ? 0x303a40 : 0x101419,
      ]);
    }
    rows.push(
      [0, 0.605, 0.04, 0.08, 0.076, { head: 1 }, 0x1f2c33],
      [0, 0.624, 0.045, 0.069, 0.069, { head: 1 }, 0x171e24],
    );
    tube(rows, 40);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  g.setIndex(tri);
  g.computeVertexNormals();
  return g;
}

export function addLining(pieces) {
  const pair = pieces.find(([m]) => m.isSkinnedMesh && m.skeleton.bones.some((b) => b.name === 'pelvis'));
  if (!pair) return;
  const [mesh, parent] = pair;
  let geom = cache.get(mesh.geometry);
  if (!geom) {
    const sealed = pieces.some(([m]) => m.name === 'Helm');
    geom = liningGeometry(mesh, sealed);
    cache.set(mesh.geometry, geom);
  }
  const m = new T.SkinnedMesh(
    geom,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79, metalness: 0.09, side: T.DoubleSide }),
  );
  m.name = 'InnerLining';
  m.bind(mesh.skeleton, mesh.bindMatrix);
  pieces.push([m, parent]);
}
