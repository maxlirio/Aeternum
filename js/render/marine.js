import * as T from 'three';
import { swimPath } from '../gen/ports.js';
import { rawHeight } from '../gen/terrain.js';

// Cross sections from tail to snout. Build the markings in the skin so the
// pale belly and lateral stripes wrap around the animal as it banks.
function animal(ray, hue, seed) {
  const body = new T.Group(),
    tail = new T.Group(),
    fins = [];
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.13 });
  const dark = new T.Color().setHSL(hue, 0.53, 0.226),
    silver = new T.Color(0xc3e8df);
  const band = new T.Color().setHSL((hue + 0.43) % 1, 0.68, 0.56);
  const flesh = new T.MeshStandardMaterial({ color: dark, roughness: 0.27, side: T.DoubleSide });
  const eye = new T.MeshStandardMaterial({ color: 0x061524, roughness: 0.08 });
  const ring = [
    [-1.76, 0.078, 0.084, -0.06],
    [-1.15, 0.146, 0.217, -0.054],
    [-0.49, 0.287, 0.329, -0.01],
    [0.21, 0.37, 0.412, 0],
    [0.73, 0.352, 0.371, 0.018],
    [1.07, 0.292, 0.285, 0.01],
    [1.22, 0.212, 0.212, -0.025],
    [1.32, 0.128, 0.086, -0.092],
    [1.71, 0.102, 0.068, -0.08],
    [1.81, 0.013, 0.012, -0.071],
  ];
  const vertices = [],
    colors = [],
    ids = [];
  for (const [z, w, h, y] of ring)
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        s = Math.sin(a),
        c = Math.cos(a),
        k = vertices.length / 3;
      vertices.push(c * w * (ray ? 1.68 : 1), y + s * h * (ray ? 0.52 : 1), z * (ray ? 0.72 : 1));
      const shade = dark.clone().lerp(silver, s < -0.12 ? 0.94 : Math.max(0, 0.31 - s * 0.37));
      if (s > 0.1 && s < 0.39 && z < 1.02) shade.lerp(band, 0.89);
      colors.push(...shade.toArray());
      const n = i === 23 ? k - 23 : k + 1;
      if (k >= 24) ids.push(k - 24, n - 24, k, n - 24, n, k);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(ids);
  g.computeVertexNormals();
  body.add(new T.Mesh(g, skin));
  function blade(parent, points) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 1]);
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, flesh);
    parent.add(m);
    return m;
  }
  tail.position.set(0, -0.06, ray ? -1.19 : -1.62);
  body.add(tail);
  const eyes = new T.SphereGeometry(0.051, 10, 8);
  for (const s of [-1, 1]) {
    const e = new T.Mesh(eyes, eye);
    body.add(e);
    e.position.set(s * (ray ? 0.49 : 0.29), 0.04, ray ? 0.745 : 1.034);
    const fin = blade(body, [
      [0.41 * s, 0.036, -0.11],
      [0, 0, 0.55],
      [0.31 * s, 0.02, 0.4],
      [1.05 * s, -0.08, -0.39],
      [0.51 * s, -0.03, -0.255],
      [0, 0, -0.49],
    ]);
    fin.position.set(s * (ray ? 0.34 : 0.237), ray ? 0 : -0.126, 0.162);
    if (ray) fin.scale.set(1.86, 1, 2.35);
    fins.push(fin);
    blade(tail, [
      [0.16 * s, 0.058, -0.17],
      [0, 0, 0.09],
      [0.38 * s, 0.053, -0.08],
      [0.65 * s, 0.121, -0.39],
      [0.28 * s, 0, -0.29],
      [0, 0, -0.32],
    ]);
  }
  if (!ray)
    blade(body, [
      [0, 0.459, -0.14],
      [0, 0.21, 0.25],
      [0, 0.5, -0.085],
      [0, 0.836, -0.53],
      [0, 0.432, -0.383],
      [0, 0.17, -0.666],
    ]);
  const ripple = new T.Mesh(
    new T.RingGeometry(0.69, 1, 40),
    new T.MeshBasicMaterial({ color: 0xd5fff9, transparent: true, depthWrite: false, side: T.DoubleSide }),
  );
  ripple.rotation.x = -Math.PI / 2;
  const droplets = new T.BufferGeometry(),
    pos = new T.BufferAttribute(new Float32Array(84), 3);
  droplets.setAttribute('position', pos);
  const spray = new T.Points(
    droplets,
    new T.PointsMaterial({ size: 0.082, transparent: true, depthWrite: false, color: 0xe7ffff }),
  );
  spray.frustumCulled = false;
  body.scale.setScalar(0.86 + (seed % 411) / 1000);
  return { body, tail, fins, ripple, spray, pos };
}

export function shoal(pod, p) {
  const root = new T.Group(),
    { ray, seed } = pod;
  const hue = (0.44 + 0.19 * p.genome.fauna.coatHue + (ray ? 0.11 : 0)) % 1;
  const school = Array.from({ length: pod.count }, (_, k) => {
    const a = animal(ray, hue, seed + k * 163);
    root.add(a.body, a.ripple, a.spray);
    return a;
  });
  const cycle = ray ? 6.7 : 4.4,
    entry = Math.acos(1 - (ray ? 0.95 : 1.76) / 3.4) / (2 * Math.PI);
  return {
    root,
    school,
    pod,
    update(t, d, { pos, freight }, wave) {
      school.forEach(({ body, tail, fins, ripple, spray, pos: attr }, k) => {
        const { x, z, height, heading, pitch, u } = swimPath(pod, k, t);
        const dip = (r, min) => 1 - T.MathUtils.smoothstep(r, min, min + 8);
        let hide = dip(Math.hypot(pos[0] - x, pos[2] - z), 6);
        for (const h of freight) hide = Math.max(hide, dip(Math.hypot(x - h.x, z - h.z), 19));
        const y = height - hide * 5;
        body.visible = y > -2.3 && rawHeight(p, x, z) < p.seaLevel - 4;
        if (body.visible) {
          const beat = (ray ? 3.8 : 6.17) * t + k * 2.16;
          body.position.set(x, p.seaLevel + wave(x, z, 16) + y, z);
          body.rotation.set(-pitch, heading, -0.18 + 0.13 * Math.sin(beat * 0.43), 'YXZ');
          tail.rotation.x = 0.41 * Math.sin(beat);
          for (let i = 0; i < 2; i++)
            fins[i].rotation.z = (i ? 1 : -1) * (ray ? 0.52 * Math.sin(beat) : -0.42 + 0.14 * Math.sin(beat));
        }
        const elapsed = ((u - entry + 1) % 1) * cycle;
        ripple.visible = elapsed < 1.34 && hide < 0.25;
        spray.visible = ripple.visible && elapsed < 0.7 && d < 155;
        if (!ripple.visible) return;
        const at = swimPath(pod, k, t - elapsed);
        if (rawHeight(p, at.x, at.z) > p.seaLevel - 4) {
          spray.visible = ripple.visible = false;
          return;
        }
        ripple.position.set(at.x, p.seaLevel + wave(at.x, at.z, 10) + 0.066, at.z);
        ripple.scale.setScalar(0.47 + elapsed * 1.84);
        ripple.material.opacity = 0.54 * (1 - elapsed / 1.34);
        if (!spray.visible) return;
        spray.position.copy(ripple.position);
        spray.material.opacity = 1 - elapsed / 0.7;
        for (let i = 0; i < 28; i++) {
          const r = ((i % 4) + 1) * elapsed * 0.81;
          attr.setXYZ(
            i,
            r * Math.sin(i * 2.4),
            (3.55 + (i % 7) * 0.34) * elapsed - 5.71 * elapsed * elapsed,
            r * Math.cos(i * 2.4),
          );
        }
        attr.needsUpdate = true;
      });
    },
  };
}
