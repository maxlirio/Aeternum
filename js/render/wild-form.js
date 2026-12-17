import * as T from 'three';

const V = (x, y, z) => new T.Vector3(x, y, z);
const TAU = Math.PI * 2;

// These forms are grown in the bind pose, then appended to the same
// skinned mesh. An entire herd shares one geometry at each resolution.
export function ornament(data, S, r, near) {
  const { R, nt, hr, head, mid, chest, pelvis } = r,
    { plan, size, display: D } = S;
  const pos = [],
    nrm = [],
    col = [],
    idx = [],
    ski = [],
    skw = [],
    signal = [];
  const color = new T.Color().setHSL(D.hue, 0.78, 0.51).toArray();
  const ice = new T.Color().setHSL((D.hue + 0.105) % 1, 0.86, 0.71).toArray();
  const base = S.coat[2].map((t) => t * 0.38),
    ivory = [0.8, 0.622, 0.36],
    lip = [0.023, 0.014, 0.017];
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const at = (joint, x = 0, y = 0, z = 0) => V(...R.bones[joint].at).add(V(x, y, z).multiplyScalar(size));
  const face = (x, y, z) => V(...nt).add(V(x, y, z).multiplyScalar(hr));
  function vertex(p, normal, b, c, power = 0) {
    pos.push(p.x, p.y, p.z);
    nrm.push(normal.x, normal.y, normal.z);
    col.push(...c);
    ski.push(b, 0, 0, 0);
    skw.push(1, 0, 0, 0);
    signal.push(power);
  }
  function join(a, b, c, d) {
    idx.push(a, b, c, b, d, c);
  }
  // Tapered, curved growth with lengthwise ridges and coloured tips.
  function spine(bone, pts, radius, end, tip = ice, light = 0.2, start = base, flat = 1) {
    const path = new T.CatmullRomCurve3(pts),
      steps = near ? 12 : 5,
      sides = near ? 9 : 5;
    const frames = path.computeFrenetFrames(steps, false);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        center = path.getPointAt(t),
        rad = (radius + (end - radius) * t) * (0.955 + 0.045 * Math.cos(t * 36));
      const c = mix(start, tip, t ** 1.25);
      for (let j = 0; j < sides; j++) {
        const a = (TAU * j) / sides;
        const n = frames.normals[i]
          .clone()
          .multiplyScalar(Math.cos(a))
          .addScaledVector(frames.binormals[i], Math.sin(a) * flat);
        const k = pos.length / 3;
        vertex(center.clone().addScaledVector(n, rad), n.normalize(), bone, c, light * t ** 3);
        if (i) {
          const next = j === sides - 1 ? k + 1 - sides : k + 1;
          join(k - sides, next - sides, k, next);
        }
      }
    }
  }
  function bead(bone, center, x, y, z, c, power = 0) {
    const w = near ? 12 : 7,
      h = near ? 8 : 4;
    for (let i = 0; i <= h; i++)
      for (let j = 0; j <= w; j++) {
        const a = (TAU * j) / w,
          e = Math.PI * (i / h - 0.5),
          n = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
        const k = pos.length / 3;
        vertex(
          center.clone().add(V(x * n.x, y * n.y, z * n.z)),
          V(n.x / x, n.y / y, n.z / z).normalize(),
          bone,
          c,
          power,
        );
        if (i && j) join(k - w - 2, k - 1, k - w - 1, k);
      }
  }
  // Curved display vanes with a raised midrib, dark margin and an eyespot.
  function vane(bone, root, tip, width, side, light = 0.48) {
    const length = tip.distanceTo(root),
      axis = tip.clone().sub(root).normalize();
    const right = side.clone().projectOnPlane(axis).normalize(),
      normal = V().crossVectors(axis, right).normalize();
    const rows = near ? 13 : 6,
      cols = near ? 8 : 4;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows,
        f = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.69),
        w = width * (0.022 + f * (0.6 + 0.73 * t));
      for (let j = 0; j <= cols; j++) {
        const u = (j / cols) * 2 - 1,
          k = pos.length / 3;
        const p = root
          .clone()
          .lerp(tip, t)
          .addScaledVector(right, u * w)
          .addScaledVector(normal, f * (length * 0.081 - w * 0.34 * Math.abs(u)));
        const n = normal
          .clone()
          .addScaledVector(right, u * 0.65)
          .addScaledVector(axis, 0.32 * (t - 0.49))
          .normalize();
        const spot = Math.hypot((t - 0.74) * 6, u * 1.8);
        let c = mix(base, color, Math.min(1, 0.18 + t * 1.5));
        if (Math.abs(u) > 0.86) c = base;
        if (spot < 0.78) c = spot < 0.46 ? lip : ice;
        if (j === cols / 2) c = mix(c, ice, 0.46);
        vertex(p, n, bone, c, light * (t ** 3 + 0.28 * (j === cols / 2)));
        if (i && j) join(k - cols - 2, k - 1, k - cols - 1, k);
      }
    }
  }
  const both = [-1, 1];
  const coast = ['archipelago', 'ocean'].includes(D.habitat),
    frost = D.cold > 0.72;
  const desert = ['arid', 'canyonland', 'savanna'].includes(D.habitat);
  const mineral = ['volcanic', 'crystal', 'cratered'].includes(D.habitat);
  const spore = D.habitat === 'fungal';
  if (plan === 'jelly') {
    // Meridians sweep over the bell into the luminous fringe. Each
    // pendant is attached to the end of its own articulated tentacle.
    for (let j = 0; j < 14; j++) {
      const a = (j * TAU) / 14;
      const point = (radius, h) => face(Math.cos(a) * radius, h, Math.sin(a) * radius);
      spine(
        chest,
        [point(0, 1.045), point(0.69, 0.77), point(1.105, 0.26), point(1.16, -0.18), point(1.04, -0.55)],
        hr * 0.045,
        hr * 0.012,
        ice,
        1.3,
        color,
      );
      vane(
        chest,
        point(0.82, -0.03),
        point(1.38, -0.995 - 0.36 * (j % 2)),
        hr * 0.28,
        V(-Math.sin(a), 0, Math.cos(a)),
        1.35,
      );
      bead(chest, point(1.145, -0.29), hr * 0.072, hr * 0.088, hr * 0.072, ice, 1.8);
    }
    for (const chain of r.tendrils) {
      bead(chain.at(-1), at(chain.at(-1)), 0.024 * size, 0.067 * size, 0.024 * size, ice, 1.9);
      for (let i = 0; i < chain.length - 1; i++) {
        const p = at(chain[i]),
          q = at(chain[i + 1]);
        spine(chain[i], [p, p.clone().lerp(q, 0.5), q], 0.013 * size, 0.013 * size, color, 0.84, ice);
      }
    }
  } else {
    // Eyebrows, muzzle, paired scent pits and a dark line between jaws.
    for (const e of R.eyes) {
      const s = Math.sign(e.at[0]),
        p = V(...e.at);
      const q = (x, y, z) => p.clone().add(V(s * x, y, z).multiplyScalar(e.r));
      spine(
        e.bone,
        [q(-0.43, 0.15, -1.5), q(0.05, 1.03, -0.15), q(-0.42, 0.36, 1.24)],
        e.r * 0.31,
        e.r * 0.12,
        color,
        0.25,
      );
      if (near) {
        const depth = r.hop ? 1.24 : plan === 'strider' ? 1.91 : 1.59;
        bead(head, face(s * 0.26, 0.016, depth), hr * 0.09, hr * 0.064, hr * 0.101, lip);
        if (!r.trunk)
          spine(
            head,
            [face(s * 0.61, -0.34, 0.78), face(s * 0.48, -0.32, depth - 0.12), face(0, -0.34, depth + 0.105)],
            hr * 0.022,
            hr * 0.024,
            lip,
            0,
            lip,
          );
      }
    }
    // Climate changes the animal's profile as well as the coat. These
    // attachments move with the jaw, feelers or tail, even at the far LOD.
    if (frost && !r.flies) {
      const wool = mix(S.coat[1], [0.8, 0.88, 0.94], 0.7);
      for (const s of both)
        for (let i = 0; i < 8; i++) {
          const u = i / 7,
            reach = (1 - u) * 0.55 + 1;
          const p = face(s * (0.49 + 0.15 * u), 0.48 - u * 0.97, -0.3 + 0.36 * u);
          const q = face(s * (1.66 - 0.43 * u), 0.4 - 1.58 * u, -0.53);
          const end = face(s * (1.86 - 0.89 * u), 0.28 - 2.16 * u, -reach);
          spine(head, [p, q, end], hr * 0.29, hr * 0.01, wool, 0, S.coat[1]);
        }
    } else if (desert && !r.flies) {
      for (const s of both)
        for (let j = 0; j < 3; j++) {
          const end = face(s * (2.99 - j * 0.32) * D.spread, 1.03 - j * 0.72, -1.85);
          vane(head, face(s * 0.41, 0.1, -0.31), end, hr * 0.48, V(0, 1, 0), 0.24);
        }
    } else if (coast && r.tail) {
      const b = r.tail.at(-1);
      for (const s of both)
        for (let j = 0; j < 3; j++) {
          const tip = at(b, s * (0.26 - j * 0.085), 0.06 - j * 0.053, -0.26 - j * 0.145);
          vane(b, at(b), tip, size * 0.058, V(1, 0, 0), 0.95);
        }
    }
    if (plan === 'crawler')
      for (const e of r.ears) {
        const s = e.side,
          tip = face(s * 1.6, 1.2, 3.4);
        spine(
          e.bone,
          [face(s * 0.4, 0.4, 0.8), face(s * 1.14, 0.87, 2.25), tip],
          hr * 0.094,
          hr * 0.045,
          ice,
          0.33,
        );
        bead(e.bone, tip, hr * 0.119, hr * 0.129, hr * 0.192, ice, spore ? 1.61 : 0.44);
      }
    if (['grazer', 'browser', 'trundler'].includes(plan)) {
      const n = plan === 'grazer' ? D.fork : plan === 'browser' ? 3 : 1;
      for (const s of both) {
        const p = (x, y, z) => face(s * x * D.spread, y, z);
        const reach = plan === 'browser' ? 3.8 : plan === 'grazer' ? 3 : 1.92;
        spine(
          head,
          [p(0.45, 0.36, 0), p(1.38, 0.98, -0.28), p(2.13, reach * 0.71, -0.94), p(2.04, reach, -1.56)],
          hr * 0.285,
          hr * 0.016,
          ivory,
          0.05,
        );
        for (let i = 0; i < n; i++) {
          const f = i / n,
            q = p(1.33 + 0.84 * f, 0.93 + (reach * 0.67 - 0.87) * f, -0.25 - 0.67 * f);
          spine(
            head,
            [
              q,
              q.clone().add(V(0.41 * s, 0.46, 0.18).multiplyScalar(hr)),
              q.clone().add(V(0.66 * s, 1.13 + 0.53 * f, 0.48).multiplyScalar(hr)),
            ],
            hr * 0.143,
            hr * 0.009,
            ice,
            0.46,
          );
        }
        for (let j = 0; j < 3; j++)
          vane(head, p(0.49, -0.075, -0.26), p(1.96 - j * 0.27, 0.31 - 0.52 * j, -1.33), hr * 0.29, V(0, 1, 0));
      }
    }
    if (['strider', 'stilter', 'serpent', 'hopper', 'rooter', 'burrower'].includes(plan)) {
      const n = r.hop ? 3 : D.rays,
        height = r.hop ? 0.98 : plan === 'burrower' ? 0.87 : plan === 'rooter' ? 1.24 : 2.72;
      for (let i = 0; i < n; i++) {
        const a = (i / (n - 1) - 0.5) * 2.28,
          s = Math.sin(a),
          c = Math.cos(a);
        const b = r.crest ?? head;
        const root = face(0.43 * s, 0.52 * c, -0.21);
        const tip = face(height * s * D.spread, height * c * D.sail + 0.62, -(r.hop ? 0.81 : 1.88) - 0.34 * c);
        vane(b, root, tip, (hr * height * 1.28) / n, V(c, -s, 0.05));
      }
      if (r.trunk || r.hop || plan === 'burrower') {
        for (const s of both)
          for (let i = 0; i < 3; i++)
            spine(
              head,
              [
                face(s * 0.44, -0.18, 1),
                face(s * 1.14, 0.01 - i * 0.23, 1.48),
                face(s * 1.91, -0.13 - i * 0.36, 1.89),
              ],
              hr * 0.017,
              hr * 0.004,
              ivory,
              0,
            );
      }
    }
    if (['shell', 'trundler', 'crawler', 'serpent', 'strider'].includes(plan)) {
      const count = plan === 'serpent' ? 17 : plan === 'shell' ? 6 : 9;
      const a = at(pelvis),
        b = at(chest),
        g = R.prims[1].ra;
      for (let j = 0; j < count; j++) {
        const f = j / (count - 1),
          p = a.clone().lerp(b, f),
          h = 0.53 + 0.47 * Math.sin(Math.PI * f);
        const bone = plan === 'shell' ? mid : f < 0.22 ? pelvis : f > 0.72 ? chest : mid;
        if (plan === 'shell' || plan === 'crawler') {
          for (const s of [-1, 0, 1]) {
            const width = plan === 'shell' ? 1.19 : 1;
            const origin = p.clone().add(V(s * g * 0.85, g * (1.22 - 0.315 * Math.abs(s)), 0));
            bead(bone, origin, g * 0.63 * width, g * 0.365, g * 0.57, mix(base, color, 0.27 + 0.35 * f));
            const normal = V(s * 0.58, 0.66 * h, -0.55);
            if (spore) {
              const top = origin
                .clone()
                .add(V(s * 0.38, h * (0.73 + 0.3 * Math.cos(4 * j + s)), -0.21).multiplyScalar(g));
              spine(bone, [origin, origin.clone().lerp(top, 0.52), top], g * 0.15, g * 0.084, ice, 0.6);
              bead(bone, top, g * 0.3, g * 0.19, g * 0.3, ice, 1.02);
            } else if (mineral) {
              const length = (1.27 + 0.35 * Math.sin(2.31 * j + s)) * (s === 0 ? 1.63 : 1.05);
              const q = origin.clone().addScaledVector(normal, g * length);
              const tip = D.habitat === 'volcanic' ? [1, 0.23, 0.03] : ice;
              spine(bone, [origin, origin.clone().lerp(q, 0.74), q], g * 0.33, g * 0.02, tip, 1.21, base);
            } else if (coast || D.habitat === 'jungle') {
              const q = origin.clone().addScaledVector(normal, g * (coast ? 1.58 : 1.95));
              vane(bone, origin, q, g * 0.39, V(1, 0, 0), 0.75);
            } else if (!frost) {
              const tip = origin.clone().addScaledVector(normal, g);
              spine(
                bone,
                [
                  origin,
                  origin
                    .clone()
                    .lerp(tip, 0.58)
                    .add(V(0, g * 0.12, 0)),
                  tip,
                ],
                g * 0.19,
                g * 0.012,
                ice,
                0.7,
              );
            }
          }
        } else {
          const root = p.clone().add(V(0, g * 0.75, 0)),
            reach = g * (plan === 'strider' ? 1.42 : 1.08) * h * D.sail;
          vane(bone, root, root.clone().add(V(0, reach, -reach * 0.48)), g * 0.38, V(0, 0, 1));
        }
      }
    }
    if (r.wings) {
      for (const { bones, pts, side, cord } of R.fans) {
        const b = bones[1],
          p = V(...pts[1]),
          q = V(...pts[2]);
        for (let i = 0; i < 7; i++) {
          const t = i / 7,
            root = p.clone().lerp(q, t),
            len = cord * (0.74 + 0.56 * t);
          vane(
            b,
            root,
            root.clone().add(V(side * len * (0.36 + t * 0.44), -0.17 * len, -len)),
            cord * 0.135,
            V(1, 0, 0),
            0.85,
          );
        }
      }
      const b = r.tail.at(-1);
      if (!coast)
        for (const s of both)
          vane(b, at(b), at(b, s * 0.19, 0.01, plan === 'flock' ? -0.52 : -0.31), size * 0.067, V(1, 0, 0));
    }
    if (near && !coast && r.tail && ['rooter', 'hopper', 'serpent', 'browser'].includes(plan)) {
      const b = r.tail.at(-1);
      for (const s of both) vane(b, at(b), at(b, 0.042 * s, 0.05, -0.125), 0.043 * size, V(0, 1, 0), 0.38);
    }
  }
  const count = data.pos.length / 3;
  const out = {};
  for (const [key, arr] of Object.entries({ pos, nrm, col, ski, skw, idx })) {
    const src = data[key],
      dst = new src.constructor(src.length + arr.length);
    dst.set(src);
    dst.set(arr, src.length);
    if (key === 'idx') for (let i = src.length; i < dst.length; i++) dst[i] += count;
    out[key] = dst;
  }
  out.signal = new Float32Array(count + signal.length);
  out.signal.set(signal, count);
  return out;
}
