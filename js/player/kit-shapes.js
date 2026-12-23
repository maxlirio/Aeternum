import * as T from 'three';

// Hardware is drafted in mm in the pelvis rest frame. Depth is positive
// towards the back. Batch by finish, with a separate dyeable outer fabric.
// All parts share the garment skeleton, including in the wardrobe mirror.
const V = T.Vector3;
const chest = { spine_03: 1 };
export function workshop(source) {
  // Rigid equipment can also use the workshop without a skin.
  const sk = source?.skeleton;
  const ids = new Map(sk?.bones.map((b, i) => [b.name, i]));
  const local = sk?.boneInverses[ids.get('pelvis')].clone().multiply(source.bindMatrix).invert();
  const batches = new Map();
  const colour = new T.Color();
  let batch,
    weights = chest;
  function bind(value = chest) {
    weights = value;
  }
  // Numbers are fixed cloth colours. A leading * means anodised metal.
  function paint(c) {
    const metal = typeof c === 'string' && c.startsWith('*');
    const name = metal ? 'Hardware' : c === 'shell' ? 'Pack' : 'Webbing';
    if (!batches.has(name)) batches.set(name, { positions: [], colors: [], index: [], bones: [], weights: [] });
    batch = batches.get(name);
    if (metal) colour.setHex(parseInt(c.slice(1), 16));
    else colour.setHex(c === 'shell' ? 0xffffff : c);
    return batch.positions.length / 3;
  }
  function point(x, y, d) {
    batch.positions.push(x * 0.001, y * 0.001, -d * 0.001);
    batch.colors.push(colour.r, colour.g, colour.b);
    if (!sk) return;
    const w = typeof weights === 'function' ? weights(x, y, d) : weights;
    let n = 0;
    for (const k in w) {
      if (!w[k]) continue;
      if (!ids.has(k)) throw Error('Missing kit joint ' + k);
      batch.bones.push(ids.get(k));
      batch.weights.push(w[k]);
      n++;
    }
    for (; n < 4; n++) {
      batch.bones.push(0);
      batch.weights.push(0);
    }
  }
  function join(start, n) {
    for (let i = 0; i < n; i++) {
      const a = start + i,
        b = start + ((i + 1) % n);
      batch.index.push(a, a + n, b, b, a + n, b + n);
    }
  }
  function cap(start, n, reverse) {
    for (let i = 1; i < n - 1; i++)
      batch.index.push(start, start + i + (reverse ? 1 : 0), start + i + (reverse ? 0 : 1));
  }
  // A rolled edge on a convex outline. Separate flat end faces keep
  // panel highlights clean, including on the long narrow buckle bars.
  function panel(outline, d, thick, c, bevel = 0) {
    let start = paint(c);
    const n = outline.length;
    const r = Math.min(bevel, thick * 0.47);
    const rings = r
      ? [
          [0, r],
          [r * 0.32, r * 0.27],
          [r, 0],
          [thick - r, 0],
          [thick - r * 0.32, r * 0.27],
          [thick, r],
        ]
      : [
          [0, 0],
          [thick, 0],
        ];
    const directions = outline.map(([x, y], i) => {
      const [a, b] = outline[(i + 1) % n],
        l = Math.hypot(a - x, b - y) || 1;
      return [(y - b) / l, (a - x) / l];
    });
    const inset = directions.map(([x, y], i) => {
      const [a, b] = directions[(i + n - 1) % n],
        den = Math.max(0.36, 1 + x * a + y * b);
      return [(x + a) / den, (y + b) / den];
    });
    function layer([z, t]) {
      for (let i = 0; i < n; i++)
        point(outline[i][0] + inset[i][0] * t, outline[i][1] + inset[i][1] * t, d - thick * 0.5 + z);
    }
    layer(rings[0]);
    cap(start, n, false);
    start += n;
    for (let i = 0; i < rings.length; i++) {
      layer(rings[i]);
      if (i) join(start - n, n);
      start += n;
    }
    layer(rings[rings.length - 1]);
    cap(start, n, true);
  }
  function tile(x, y, d, w, h, t, c, r = 0, b = 0, tilt = 0) {
    const path = [],
      a = Math.min(r, 0.49 * w, 0.49 * h),
      steps = r > 9 ? 4 : r > 2 ? 2 : 1;
    for (let j = 0; j < 4; j++) {
      const cx = (j === 0 || j === 3 ? 1 : -1) * (w * 0.5 - a),
        cy = (j < 2 ? 1 : -1) * (h * 0.5 - a);
      for (let i = 0; i <= (a ? steps : 0); i++) {
        const ang = (j + i / steps) * Math.PI * 0.5;
        const u = cx + a * Math.cos(ang),
          v = cy + a * Math.sin(ang);
        path.push([x + u * Math.cos(tilt) - v * Math.sin(tilt), y + u * Math.sin(tilt) + v * Math.cos(tilt)]);
      }
    }
    panel(path, d, t, c, Math.min(a * 0.87, b));
  }
  // Rectangular webbing follows the torso. Round runs are piping, cables
  // and grab handles. Parallel transport keeps the ribbon from twisting.
  function run(path, w, t, c, steps = path.length - 1, round = false) {
    const curve = new T.CatmullRomCurve3(path.map((v) => new V(...v)));
    const n = round ? 8 : 4;
    let start = paint(c),
      across = new V(1, 0, 0);
    for (let i = 0; i <= steps; i++) {
      const p = curve.getPoint(i / steps),
        axis = curve.getTangent(i / steps);
      across.projectOnPlane(axis);
      if (across.lengthSq() < 0.00001) across.set(0, 0, 1).projectOnPlane(axis);
      across.normalize();
      const normal = new V().crossVectors(axis, across).normalize();
      for (let j = 0; j < n; j++) {
        const a = (j * Math.PI * 2) / n;
        const q = p
          .clone()
          .addScaledVector(across, w * 0.5 * (round ? Math.cos(a) : j === 0 || j === 3 ? 1 : -1))
          .addScaledVector(normal, t * 0.5 * (round ? Math.sin(a) : j < 2 ? 1 : -1));
        point(q.x, q.y, q.z);
      }
      if (i) join(start - n, n);
      else cap(start, n, false);
      start += n;
    }
    cap(start - n, n, true);
  }
  function pipe(path, r, c, n = path.length - 1) {
    run(path, 2 * r, 2 * r, c, n, true);
  }
  // Loft a continuous fold with independent inner and outer surfaces.
  function loft(rows, n, c, profile) {
    let start = paint(c);
    for (let k = 0; k < rows.length; k++) {
      for (let j = 0; j < n; j++) point(...profile(rows[k], (Math.PI * 2 * j) / n));
      if (k) join(start - n, n);
      start += n;
    }
  }
  function finish(base) {
    return [...batches].map(([name, b]) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(b.positions, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(b.colors, 3));
      if (sk) g.setAttribute('skinIndex', new T.Uint16BufferAttribute(b.bones, 4));
      if (sk) g.setAttribute('skinWeight', new T.Float32BufferAttribute(b.weights, 4));
      g.setIndex(b.index);
      g.computeVertexNormals();
      if (sk) g.applyMatrix4(local);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      return { geometry: g, name, color: name === 'Pack' ? base : 0xffffff };
    });
  }
  return { bind, panel, tile, run, pipe, loft, finish };
}
