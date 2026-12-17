import { bikeFit, gripRadius, liftPods } from '../gen/hover.js';
import { streetProbe, localWeight } from './road-reflections.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wearMap } from './weathering.js';

// Rounded edges with true flat centres. Vertices on adjacent faces share
// the same radial normal at the seams, including the corners.
export function panelGeometry(w, h, d, r = 0.012) {
  const [a, b, c] = [w / 2, h / 2, d / 2];
  r = Math.min(r, a * 0.92, b * 0.92, c * 0.92);
  if (r < 0.002) return new T.BoxGeometry(w, h, d);
  const geo = new T.BoxGeometry(2, 2, 2, 3, 3, 3),
    p = geo.attributes.position,
    n = geo.attributes.normal;
  const v = new T.Vector3(),
    base = v.clone(),
    radius = v.clone();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    base.set(Math.sign(v.x) * (a - r), Math.sign(v.y) * (b - r), Math.sign(v.z) * (c - r));
    radius.set(...v.toArray().map((q) => (Math.abs(q) > 0.8 ? Math.sign(q) : 0))).normalize();
    n.setXYZ(i, radius.x, radius.y, radius.z);
    base.addScaledVector(radius, r);
    p.setXYZ(i, base.x, base.y, base.z);
  }
  return geo;
}

// Paint is applied before instancing. Wear stays in body space as the
// vehicle turns. Rubber, glazing and machined parts keep their own finish.
export function vehicleFinish(m, kind) {
  const armor = kind === 'armor',
    clear = kind === 'enamel',
    glass = kind === 'glass';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.patina = { value: wearMap() };
    sh.vertexShader =
      'varying vec3 vPanel;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPanel=position;');
    sh.fragmentShader = 'uniform sampler2D patina; varying vec3 vPanel;\n' + sh.fragmentShader;
    const patch = (tag, body) => {
      const token = '#include <' + tag + '>';
      sh.fragmentShader = sh.fragmentShader.replace(token, token + '\n' + body + '\n');
    };
    patch(
      'color_fragment',
      `
      vec2 part=vec2(vPanel.x-.73*vPanel.z,vPanel.y+.46*vPanel.z+.24*vPanel.x);
      vec3 wear=texture2D(patina,part/2.38).rgb;
      float grit=texture2D(patina,part*2.45).r;
      float dust=(1.-smoothstep(.03,.71,vPanel.y+.27*wear.r))*(.47+grit);
      #ifdef USE_INSTANCING
        dust*=.5;
      #endif
      ${
        armor
          ? `
        float field=texture2D(patina,part/4.1).r+.043*(grit-.5);
        vec3 camo=mix(vec3(.37,.38,.39),vec3(1.12),smoothstep(.385,.408,field));
        camo=mix(camo,vec3(1.42,1.29,1.04),smoothstep(.66,.69,field));
        float runs=texture2D(patina,part*vec2(3.23,.16)).r;
        float scars=smoothstep(.82,.94,grit*.42+wear.g*.58);
        diffuseColor.rgb*=camo*(.72+.33*wear.r+.24*runs);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.235,.19),scars*.81);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.137,.079),min(.7,dust*.71));
      `
          : clear
            ? `
        diffuseColor.rgb*=.89+.085*wear.r+.09*wear.g;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.139,.096),.24*dust);
      `
            : `diffuseColor.rgb*=.85+.25*wear.r+.09*grit;`
      }
   `,
    );
    patch(
      'roughnessmap_fragment',
      `roughnessFactor=clamp(roughnessFactor+.10*(wear.r-.5)+.074*(grit-.5)+${glass ? '0.' : '.20*dust'},.063,.99);`,
    );
    if (clear || glass || kind === 'alloy') {
      sh.uniforms.streetProbe = streetProbe;
      sh.uniforms.localWeight = localWeight;
      sh.fragmentShader = 'uniform samplerCube streetProbe; uniform float localWeight;\n' + sh.fragmentShader;
      patch(
        'opaque_fragment',
        `
        vec3 e=reflect(-normalize(vViewPosition),normal);
        vec3 dir=inverseTransformDirection(e,viewMatrix);
        vec3 live=textureCube(streetProbe,dir).rgb;
        float sky=smoothstep(.02,.3,dir.y);
        float band=exp(-abs(dir.y-.135)*21.);
        float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        float reflectance=${glass ? '(.34+.35*grazing)' : kind === 'alloy' ? '(.43+.16*grazing)' : '(.048+.19*grazing)'};
        gl_FragColor.rgb=mix(gl_FragColor.rgb,live,localWeight*reflectance);
        gl_FragColor.rgb+=vec3(.51,.68,.83)*(sky*.052+band*.14)*(.27+grazing)*${glass ? '1.' : '0.64'}*saturate(luminance(outgoingLight)*8.+.045);
   `,
      );
    }
  };
  m.customProgramCacheKey = () => 'vehicle-' + kind;
  return m;
}
const cache = new Map();
const sports = new Set(['coupe', 'wedge', 'buggy']);
const shapes = {
  // rear of canopy, top corners, base of windscreen, belt, pillar count
  sedan: [-0.36, -0.198, 0.075, 0.316, 0.61, 1],
  compact: [-0.427, -0.303, 0.111, 0.373, 0.55, 1],
  coupe: [-0.404, -0.13, 0.041, 0.317, 0.638, 0],
  wedge: [-0.439, -0.18, 0.06, 0.441, 0.653, 0],
  estate: [-0.439, -0.349, 0.086, 0.344, 0.565, 2],
  limo: [-0.4, -0.303, 0.176, 0.344, 0.605, 3],
  taxi: [-0.381, -0.239, 0.103, 0.35, 0.57, 1],
  buggy: [-0.318, -0.19, 0.114, 0.252, 0.61, 0],
  pickup: [-0.145, -0.122, 0.136, 0.307, 0.604, 1],
};
const V = (...v) => new T.Vector3(...v);
function build(type) {
  const { id, L, H, W } = type;
  const [tail, back, front, nose, belt, bars] = shapes[id] ?? [],
    sport = sports.has(id),
    wide = id === 'wedge',
    pickup = id === 'pickup';
  const layers = new Map();
  function add(key, geometry) {
    if (!layers.has(key)) layers.set(key, []);
    layers.get(key).push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  const box = (key, w, h, d, x, y, z, r = 0.012, rx = 0, ry = 0, rz = 0) => {
    const g = panelGeometry(w, h, d, r);
    if (rx || ry || rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)));
    add(key, g.translate(x, y, z));
  };
  function stroke(key, p, r, linear = false) {
    if (p.length === 2) {
      const [a, b] = p,
        mid = a.clone().lerp(b, 0.5),
        dir = b.clone().sub(a);
      const geo = new T.CylinderGeometry(r, r, dir.length(), 6, 1, true);
      geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()));
      add(key, geo.translate(...mid.toArray()));
      return;
    }
    add(
      key,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(p, false, linear ? 'catmullrom' : 'centripetal', 0.08),
        Math.max(10, p.length * 2),
        r,
        6,
      ),
    );
  }
  function surface(key, rows, cols, point, reverse = false) {
    const p = [],
      idx = [],
      uv = [];
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        p.push(...point(i / rows, j / cols).toArray());
        uv.push(i / rows, j / cols);
        if (i && j) {
          const d = i * (cols + 1) + j,
            c = d - 1,
            a = c - cols - 1,
            b = a + 1;
          idx.push(a, c, b, c, d, b);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (reverse) idx.reverse();
    g.setIndex(idx);
    g.computeVertexNormals();
    add(key, g);
  }
  // Longitudinal stations define each fairing in metres. The section is
  // a rounded rectangle, with a softer, circular section for pressure vessels.
  function loft(key, sections, exponent = 0.54, count = 28) {
    const shape = (a) => Math.sign(a) * Math.abs(a) ** exponent;
    surface(
      key,
      sections.length - 1,
      count,
      (u, v) => {
        const [x, y, h, z, w] = sections[Math.round(u * (sections.length - 1))],
          a = v * 2 * Math.PI;
        return V(x, y + h * shape(Math.cos(a)), z + w * shape(Math.sin(a)));
      },
      true,
    );
  }
  function barrel(key, a, b, r, r2 = r, n = 20) {
    const d = b.clone().sub(a),
      g = new T.CylinderGeometry(r2, r, d.length(), n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    add(key, g.translate(...a.clone().lerp(b, 0.5).toArray()));
  }
  function rail(key, a, b, r) {
    barrel(key, a, b, r, r, 10);
  }
  function motorcycle() {
    const race = id === 'racer',
      cargo = id === 'hauler';
    const frame = (key, stations, e = 0.57) =>
      loft(
        key,
        stations.map(([x, y, h, w]) => [x * L, y * H, h * H, 0, w * W]),
        e,
      );
    // Split cowling, saddle, frame and a visible induction core below the seat.
    frame('black', [
      [-0.48, 0.56, 0, 0],
      [-0.42, 0.56, 0.11, 0.16],
      [-0.17, 0.44, 0.15, 0.15],
      [0.12, 0.37, 0.2, 0.24],
      [0.37, 0.41, 0.103, 0.19],
      [0.42, 0.44, 0, 0],
    ]);
    frame('rubber', [
      [-0.42, 0.78, 0, 0],
      [-0.385, 0.786, 0.085, 0.186],
      [-0.31, 0.761, 0.097, 0.19],
      [-0.23, 0.727, 0.082, 0.157 / W],
      [-0.12, 0.698, 0.083, 0.115 / W],
      [0.028, 0.7, 0.07, 0.095 / W],
      [0.071, 0.7, 0, 0],
    ]);
    frame(
      'paint',
      [
        [0.003, 0.67, 0, 0],
        [0.047, 0.702, 0.139, 0.19],
        [0.128, 0.694, 0.201, 0.274],
        [0.2, 0.63, 0.195, 0.27],
        [0.36, 0.58, 0.13, 0.206],
        [0.48, 0.58, 0.062, 0.124],
        [0.493, 0.589, 0, 0],
      ],
      0.78,
    );
    frame('glass', [
      [0.11, 0.87, 0, 0],
      [0.132, 0.875, 0.084, 0.185],
      [0.177, 0.858, 0.089, 0.19],
      [0.24, 0.78, 0.038, 0.158],
      [0.291, 0.71, 0, 0],
    ]);
    frame('paint', [
      [-0.494, 0.78, 0, 0],
      [-0.459, 0.78, 0.079, 0.171],
      [-0.407, 0.743, 0.114, 0.229],
      [-0.328, 0.704, 0.079, 0.224],
      [-0.265, 0.69, 0, 0],
    ]);
    for (const s of [-1, 1]) {
      const z = s * W;
      const fair = (key, rows) =>
        loft(
          key,
          rows.map(([x, y, h, lat, w]) => [x * L, y * H, h * H, z * lat, W * w]),
          0.64,
          20,
        );
      fair('paint', [
        [0.062, 0.38, 0, 0.23, 0],
        [0.128, 0.43, 0.12, 0.252, 0.062],
        [0.24, 0.502, 0.156, 0.291, 0.101],
        [0.33, 0.52, 0.127, 0.31, 0.104],
        [0.42, 0.528, 0.081, 0.3, 0.065],
        [0.5, 0.512, 0, 0.24, 0],
      ]);
      fair('black', [
        [0.142, 0.432, 0, 0.32, 0],
        [0.196, 0.435, 0.059, 0.36, 0.027],
        [0.34, 0.507, 0.054, 0.403, 0.021],
        [0.422, 0.542, 0, 0.371, 0],
      ]);
      fair('paint', [
        [-0.496, 0.451, 0, 0.26, 0],
        [-0.445, 0.478, 0.141, 0.26, 0.112],
        [-0.35, 0.471, 0.169, 0.235, 0.125],
        [-0.26, 0.422, 0.103, 0.22, 0.119],
        [-0.169, 0.37, 0, 0.16, 0],
      ]);
      box('black', 0.24 * L, 0.18 * H, 0.064, -0.081 * L, 0.43 * H, 0.166 * z, 0.034);
      for (let n = -2; n <= 2; n++)
        box(
          'steel',
          0.024,
          0.134 * H,
          0.021,
          -0.081 * L + n * 0.049,
          0.43 * H,
          0.166 * z + s * 0.031,
          0.005,
          0,
          0,
          -0.35,
        );
      for (let j = 0; j < 5; j++)
        box(
          'steel',
          0.016,
          0.094,
          0.023,
          L * (0.19 + 0.023 * j),
          H * (0.433 + j * 0.011),
          z * (0.39 + 0.008 * j),
          0,
          0,
          0,
          -0.41,
        );
      stroke(
        'jet',
        [V(0.143 * L, 0.56 * H, z * 0.314), V(0.25 * L, 0.647 * H, z * 0.36), V(0.415 * L, 0.58 * H, z * 0.343)],
        0.009,
      );
      for (let i = 0; i < 2; i++)
        rail(
          i ? 'steel' : 'black',
          V(-0.375 * L, H * (0.46 + 0.16 * i), 0.19 * z),
          V(0.106 * L, H * (0.28 + 0.245 * i), 0.202 * z),
          0.032 - i * 0.01,
        );
      const b = bikeFit(type);
      // The top of the ribbed footboard is the rider's sole target.
      rail('steel', V(b.peg, b.step + 0.035, 0.126 * z), V(b.peg, b.step - 0.042, s * b.stance), 0.021);
      box('steel', 0.181, 0.026, 0.115, b.peg, b.step - 0.026, s * b.stance, 0.009);
      box('rubber', 0.174, 0.014, 0.108, b.peg, b.step - 0.007, s * b.stance, 0.005);

      // Keep all rotating parts in their own draw batches, including the brake levers.
      const h = b.bar,
        p = b.pivot,
        w = b.width;
      if (s === 1) {
        barrel('black', V(0.107 * L, 0.788 * H, 0), V(p, h - 0.064, 0), 0.056, 0.038);
        barrel('steel', V(p, h - 0.085, 0), V(p, h - 0.035, 0), 0.042);
        box('rack:black', 0.086, 0.065, 0.172, p, h - 0.028, 0, 0.016);
        box('rack:jet', 0.008, 0.013, 0.094, p - 0.043, h - 0.026, 0, 0.003);
      }
      const end = (d, y = 0, x = 0) => V(b.grip + x, h + y, s * (w + d));
      stroke(
        'rack:steel',
        [V(p, h - 0.038, 0), V(p - 0.015, h - 0.024, s * 0.135), end(-0.114), end(-0.055)],
        0.016,
      );
      barrel('rack:rubber', end(-0.078), end(0.078), gripRadius);
      for (const d of [-0.08, 0.08]) barrel('rack:steel', end(d - 0.006), end(d + 0.006), 0.022);
      box('rack:black', 0.058, 0.061, 0.044, b.grip, h, s * (w - 0.105), 0.009);
      stroke('rack:steel', [end(-0.103, 0, 0.022), end(-0.081, -0.003, 0.08), end(0.058, -0.018, 0.081)], 0.007);
      box('brake', 0.029, 0.037, W * 0.131, -0.476 * L, 0.79 * H, z * 0.079, 0.01);
      box('led', 0.033, 0.045, W * 0.093, 0.461 * L, 0.546 * H, 0.286 * z, 0.012, 0, s * 0.47);
      // Twin nozzles have a recessed, luminous throat.
      for (const [key, x, r] of [
        ['steel', -0.466, 0.102],
        ['black', -0.474, 0.081],
        ['jet', -0.48, 0.057],
      ])
        barrel(key, V(x * L, 0.48 * H, 0.26 * z), V((x + 0.052) * L, 0.48 * H, 0.26 * z), H * r, H * (r + 0.013));
      if (cargo) {
        box('paint', L * 0.261, H * 0.285, W * 0.243, -0.344 * L, 0.74 * H, z * 0.347, 0.048);
        box('black', L * 0.264, 0.031, W * 0.246, -0.344 * L, 0.817 * H, z * 0.347);
        for (const k of [-1, 1]) box('steel', 0.06, 0.102, 0.022, L * (-0.344 + 0.072 * k), 0.796 * H, z * 0.471);
      }
      if (race)
        fair('black', [
          [-0.498, 0.82, 0, 0.33, 0],
          [-0.42, 0.813, 0.032, 0.285, 0.153],
          [-0.32, 0.77, 0, 0.22, 0],
        ]);
    }
  }
  function commercial() {
    const freight = id === 'truck' || id === 'tanker',
      bus = id === 'minibus';
    const split = freight ? 0.21 : 0.162,
      tail = -0.487 * L,
      cabRear = L * split,
      front = L * 0.492;
    const length = cabRear - tail,
      center = (tail + cabRear) / 2,
      mid = (front + cabRear) / 2;
    const body = (k, rows, e = 0.35) =>
      loft(
        k,
        rows.map(([x, y, h, w]) => [L * x, H * y, H * h, 0, W * w]),
        e,
      );
    body('black', [
      [-0.49, 0.24, 0, 0],
      [-0.484, 0.24, 0.108, 0.428],
      [0.436, 0.24, 0.118, 0.429],
      [0.466, 0.25, 0, 0],
    ]);
    // Cab with a sloping windscreen, broad brow and inset front fascia.
    body('paint', [
      [split - 0.003, 0.43, 0, 0],
      [split, 0.43, 0.236, 0.43],
      [split + 0.012, 0.43, 0.253, 0.468],
      [0.421, 0.424, 0.237, 0.469],
      [0.47, 0.395, 0.215, 0.455],
      [0.489, 0.377, 0.177, 0.43],
      [0.496, 0.37, 0.152, 0.394],
      [0.496, 0.37, 0, 0],
    ]);
    body(
      'glass',
      [
        [split + 0.006, 0.675, 0, 0],
        [split + 0.01, 0.675, 0.226, 0.433],
        [0.375, 0.671, 0.225, 0.444],
        [0.413, 0.676, 0.195, 0.437],
        [0.455, 0.599, 0.102, 0.427],
        [0.474, 0.554, 0.029, 0.392],
        [0.476, 0.55, 0, 0],
      ],
      0.245,
    );
    body('paint', [
      [split - 0.001, 0.914, 0, 0],
      [split, 0.916, 0.061, 0.433],
      [0.33, 0.913, 0.062, 0.465],
      [0.406, 0.901, 0.044, 0.448],
      [0.431, 0.879, 0.014, 0.419],
      [0.435, 0.871, 0, 0],
    ]);
    box('black', 0.09, H * 0.19, W * 0.595, front, 0.37 * H, 0, 0.032);
    for (let i = -3; i <= 3; i++) box('steel', 0.046, 0.011, W * 0.54, front + 0.046, H * (0.37 + 0.023 * i), 0);
    box('steel', 0.101, 0.087, W * 0.88, 0.483 * L, H * 0.18, 0, 0.028);
    box('black', 0.091, 0.124, W * 0.82, 0.477 * L, H * 0.133, 0, 0.03);
    box('steel', 0.104, H * 0.031, 0.2, front + 0.018, 0.39 * H, 0, 0.019);
    box('black', 0.055, 0.078, W * 0.788, 0.414 * L, 0.861 * H, 0);
    for (let j = -2; j <= 2; j++) box('amber', 0.048, 0.028, 0.083, 0.425 * L, 0.901 * H, W * 0.17 * j);
    if (id === 'tanker') {
      const y = 0.6 * H,
        r = W * 0.427;
      const axis = (x) => V(x, y, 0);
      loft(
        'alloy',
        [
          [0, 0],
          [0.006, 0.46],
          [0.024, 0.78],
          [0.052, 0.935],
          [0.09, 1],
          [0.886, 1],
          [0.94, 0.942],
          [0.969, 0.79],
          [0.993, 0.46],
          [1, 0],
        ].map(([f, u]) => [tail + f * length, y, r * u, 0, r * u]),
        1,
        48,
      );
      for (const f of [0.098, 0.23, 0.455, 0.689, 0.88]) {
        const x = tail + f * length;
        barrel('black', axis(x - 0.058), axis(x + 0.058), r + 0.022, r + 0.022, 44);
        barrel('steel', axis(x - 0.036), axis(x + 0.036), r + 0.034, r + 0.034, 44);
        box('black', 0.13, 0.23, W * 0.82, x, 0.277 * H, 0, 0.016);
      }
      for (const f of [0.23, 0.68]) {
        const x = tail + length * f;
        barrel('steel', V(x, y + r - 0.04, 0), V(x, y + r + 0.082, 0), 0.254);
        barrel('black', V(x, y + r + 0.08, 0), V(x, y + r + 0.1, 0), 0.206);
      }
      for (const s of [-1, 1])
        rail('steel', V(tail - 0.031, 0.75, W * 0.15 * s), V(tail - 0.031, 2.26, W * 0.15 * s), 0.023);
      for (let j = 0; j < 7; j++)
        rail(
          'steel',
          V(tail - 0.04, 0.81 + j * 0.216, -W * 0.15),
          V(tail - 0.04, 0.81 + j * 0.216, W * 0.15),
          0.016,
        );
    } else {
      box('paint', length, H * 0.747, W * 0.943, center, H * 0.613, 0, freight ? 0.067 : 0.132);
      for (const s of [-1, 1]) {
        const z = s * W;
        if (bus) {
          box('black', length * 0.946, H * 0.34, 0.057, center, H * 0.682, z * 0.466, 0.023);
          for (let j = 0; j < 5; j++)
            box(
              'glass',
              length * 0.178,
              H * 0.301,
              0.054,
              tail + length * (0.119 + 0.19 * j),
              H * 0.683,
              z * 0.477,
              0.02,
            );
        } else if (freight) {
          for (let j = 0; j < 26; j++)
            box(
              'alloy',
              length * 0.031,
              H * 0.551,
              0.056,
              tail + length * (0.048 + j * 0.036),
              H * 0.624,
              z * 0.466,
              0.018,
            );
        } else {
          for (const k of [0.34, 0.944])
            box('black', 0.016, H * 0.582, 0.018, tail + length * k, H * 0.573, z * 0.47, 0);
          box('steel', length * 0.91, 0.03, 0.025, center, 0.521 * H, z * 0.472);
          box('black', 0.204, 0.05, 0.022, cabRear - 0.48, 0.493 * H, z * 0.477);
        }
        for (const h of [0.287, 0.929]) box('steel', length * 0.98, 0.04, 0.043, center, H * h, z * 0.467, 0.01);
      }
      for (const s of [-1, 1]) {
        box('black', 0.045, H * 0.659, W * 0.436, tail, H * 0.603, W * 0.221 * s);
        box('paint', 0.044, H * 0.64, W * 0.414, tail - 0.021, H * 0.603, W * 0.221 * s);
        if (bus) box('glass', 0.031, H * 0.29, W * 0.383, tail - 0.049, H * 0.682, W * 0.221 * s);
        rail('steel', V(tail - 0.079, H * 0.338, W * 0.148 * s), V(tail - 0.079, H * 0.85, W * 0.148 * s), 0.024);
      }
    }
    for (const s of [-1, 1]) {
      const z = W * s;
      box('paint', 0.103, H * 0.62, 0.115, cabRear + 0.074, H * 0.59, z * 0.43, 0.026);
      stroke(
        'paint',
        [
          V(0.467 * L, 0.505 * H, z * 0.411),
          V(0.437 * L, 0.704 * H, z * 0.428),
          V(0.403 * L, 0.886 * H, z * 0.428),
        ],
        0.048,
      );
      box('black', 0.037, H * 0.364, 0.029, mid, H * 0.695, z * 0.448);
      box('black', 0.169, 0.047, 0.031, cabRear + 0.22, 0.485 * H, z * 0.469);
      for (const y of [0.603, 0.752])
        rail('black', V(0.407 * L, y * H, z * 0.405), V(0.402 * L, y * H, z * 0.51), 0.02);
      box('rubber', 0.12, H * 0.212, 0.136, 0.401 * L, H * 0.68, z * 0.516, 0.032);
      box('glass', 0.046, H * 0.18, 0.118, 0.394 * L, H * 0.68, z * 0.516, 0.019);
      box('black', 0.068, H * 0.154, W * 0.117, 0.496 * L, H * 0.387, 0.351 * z, 0.024);
      for (const h of [0.368, 0.417]) box('led', 0.029, 0.034, W * 0.102, 0.496 * L + 0.043, H * h, 0.351 * z);
      box('amber', 0.032, 0.028, W * 0.089, 0.496 * L + 0.041, H * 0.331, 0.35 * z);
      box('black', 0.03, 0.086, W * 0.115, 0.492 * L, H * 0.252, 0.333 * z);
      if (s === 1) box('black', 0.025, 0.02, W * 0.829, 0.497 * L, H * 0.51, 0, 0);
      box('brake', 0.033, 0.14, 0.15, tail - 0.044, H * 0.197, 0.376 * z);
      if (s === 1) box('steel', 0.085, 0.09, 0.903 * W, tail, H * 0.142, 0);
      box('black', L * 0.635, H * 0.14, 0.13, -0.112 * L, H * 0.221, z * 0.426);
      for (let k = 0; k < 10; k++) {
        box(
          k % 2 ? 'steel' : 'amber',
          length * 0.094,
          0.04,
          0.024,
          tail + length * (0.069 + 0.095 * k),
          0.312 * H,
          z * 0.477,
          0,
        );
      }
      if (freight) {
        rail('steel', V(cabRear - 0.11, 0.75, z * 0.413), V(cabRear - 0.11, 0.944 * H, z * 0.413), 0.051);
        for (let j = 0; j < 2; j++)
          rail(
            'steel',
            V(-L * 0.18, H * 0.123 + j * 0.122, z * 0.362),
            V(0.184 * L, H * 0.123 + j * 0.122, z * 0.362),
            0.033,
          );
      }
      if (id === 'tanker') {
        rail(
          'paint',
          V(tail + length * 0.11, H * 0.536, z * 0.453),
          V(cabRear - length * 0.11, H * 0.536, z * 0.453),
          0.057,
        );
        box('amber', 0.242, 0.242, 0.057, center, H * 0.692, z * 0.434, 0.015, 0, 0, 0.785);
      }
    }
  }
  if (['speeder', 'racer', 'hauler'].includes(id)) motorcycle();
  else if (['truck', 'van', 'minibus', 'tanker'].includes(id)) commercial();
  else {
    const smooth = T.MathUtils.smoothstep;
    const sideAt = (x) => W * (0.48 - 0.012 * Math.cos(x * 10) - 0.036 * smooth(Math.abs(x), 0.38, 0.5));
    const deck = (x) =>
      H *
      (belt +
        0.042 -
        0.086 * smooth(x, 0.21, 0.5) -
        (wide ? 0.087 : 0) * smooth(x, 0.12, 0.5) +
        0.028 * smooth(-x, 0.31, 0.49));
    // A continuous, compound-curved hull with a tucked sill and sharp belt crease.
    const stations = [
      [-0.495, 0.86, 0.76],
      [-0.49, 0.94, 0.89],
      [-0.48, 0.99, 0.98],
      ...Array.from({ length: 23 }, (_, i) => [-0.46 + (0.92 * i) / 22, 1, 1]),
      [0.479, 0.98, 0.97],
      [0.489, 0.93, 0.9],
      [0.494, 0.86, 0.82],
    ];
    const profile = [
      [0, 1],
      [0.43, 0.99],
      [0.77, 0.974],
      [0.89, 0.961],
      [0.95, 0.934],
      [0.994, 0.865],
      [1, 0.79],
      [0.993, 0.7],
      [0.985, 0.66],
      [0.979, 0.47],
      [0.964, 0.32],
      [0.915, 0.23],
      [0.82, 0.21],
      [0, 0.21],
    ];
    for (const side of [-1, 1]) {
      const ring = (i, j) => {
        const [x, scale, lift] = stations[i],
          [z, y] = profile[j];
        return V(x * L, deck(x) * (0.47 + (y - 0.47) * lift), side * sideAt(x) * z * scale);
      };
      surface(
        'paint',
        stations.length - 1,
        profile.length - 1,
        (a, b) => ring(Math.round(a * (stations.length - 1)), Math.round(b * (profile.length - 1))),
        side > 0,
      );
      for (const i of [0, stations.length - 1]) {
        const e = ring(i, 0);
        surface(
          'paint',
          profile.length - 1,
          1,
          (a, b) => {
            const q = ring(i, Math.round(a * (profile.length - 1)));
            q.z *= b;
            return q;
          },
          side * (e.x > 0 ? 1 : -1) > 0,
        );
      }
    }
    // Windscreen and rear light flow into the roof. Separate geometry follows
    // the same cross sections for the door glass, seals and roof pillars.
    const cab = (x, f, s) => {
      const rise = x < back ? (x - tail) / (back - tail) : x > front ? (nose - x) / (nose - front) : 1;
      const h = T.MathUtils.clamp(rise, 0, 1);
      const t = 1 - Math.pow(1 - h, 1.32);
      const top = H * (0.984 - 0.028 * x * x);
      const z = W * (0.423 - 0.025 * smooth(Math.abs(x), 0.22, 0.48) - 0.112 * t * Math.pow(f, 1.7));
      return V(x * L, T.MathUtils.lerp(deck(x) * 0.935, top - 0.017 * H, t * f), s * z);
    };
    const crown = (x, t) => {
      const v = cab(x, 1, 1),
        power = Math.min(1, Math.abs(t));
      v.z *= t;
      v.y += H * (0.028 + 0.011 * Math.cos(x * 7)) * (1 - power * power);
      return v;
    };
    const length = nose - tail;
    for (const s of [-1, 1]) {
      surface('glass', 38, 8, (a, b) => cab(tail + a * length, b, s), s < 0);
      for (const f of [0.035, 0.984])
        stroke(
          'black',
          Array.from({ length: 37 }, (_, i) => cab(tail + (i * length) / 36, f, s)),
          0.021,
        );
      stroke(
        'steel',
        Array.from({ length: 34 }, (_, i) => cab(tail + (i * length) / 33, 0.08, s)),
        0.009,
      );
      for (const [xa, xb] of [
        [tail, back],
        [nose, front],
      ]) {
        stroke(
          'paint',
          Array.from({ length: 12 }, (_, j) => cab(xa + ((xb - xa) * j) / 11, 1, s)),
          sport ? 0.037 : 0.047,
        );
      }
      const dividers = Array.from({ length: bars }, (_, i) => back + ((front - back) * (i + 1)) / (bars + 1));
      for (const x of dividers)
        stroke('black', [cab(x - 0.008, 0, s), cab(x, 0.5, s), cab(x - 0.009, 1, s)], 0.038);
      const doors = [
        bars ? Math.max(tail + 0.034, back - 0.058) : tail + 0.13,
        ...dividers,
        Math.min(nose - 0.036, front + 0.116),
      ];
      const flank = (x, f) => V(x * L, deck(x) * f, s * sideAt(x) * (f > 0.67 ? 1.003 : 0.991));
      for (const x of doors) {
        stroke(
          'black',
          [
            flank(x - 0.014, 0.33),
            flank(x, 0.57),
            flank(x, 0.81),
            flank(x, 0.874),
            V(x * L, deck(x) * 0.954, s * sideAt(x) * 0.961),
            cab(x, 0.06, s),
          ],
          0.006,
          true,
        );
      }
      for (const x of doors.slice(0, -1)) {
        const pt = flank(x + 0.044, 0.807);
        box('black', 0.189, 0.045, 0.025, ...pt.toArray(), 0.009);
        pt.z += s * 0.015;
        box('steel', 0.143, 0.019, 0.009, ...pt.toArray(), 0.004);
      }
      const m = cab(front + 0.05, 0.2, s);
      stroke('black', [m, V(m.x - 0.08, m.y + 0.045, s * W * 0.467)], 0.029);
      box('black', 0.192, 0.088, 0.176, m.x - 0.102, m.y + 0.066, s * W * 0.455, 0.038);
      box('paint', 0.181, 0.039, 0.162, m.x - 0.1, m.y + 0.107, s * W * 0.455, 0.016);
      if (['estate', 'pickup', 'buggy'].includes(id)) {
        stroke(
          'black',
          [
            V(back * L, H * 0.96, 0.278 * s * W),
            V((back + 0.032) * L, H * 1.012, 0.278 * s * W),
            V((front - 0.025) * L, H * 1.012, 0.278 * s * W),
            V(front * L, H * 0.96, 0.278 * s * W),
          ],
          0.027,
          true,
        );
      }
      if (id === 'taxi') {
        for (let n = 0; n < 21; n++)
          for (let j = 0; j < 2; j++) {
            const x = (n - 10) * 0.022;
            if ((n + j) % 2 === 0)
              box('black', 0.022 * L, 0.091, 0.012, x * L, deck(x) * 0.53 + j * 0.092, s * sideAt(x) * 0.993, 0);
          }
      }
      if (sport || id === 'pickup') {
        for (let j = 0; j < 4; j++) {
          const x = 0.358 + j * 0.023;
          box('black', 0.042, 0.019, W * 0.153, x * L, deck(x) * 0.989, s * W * 0.23, 0.006, 0, 0, -0.2);
        }
      }
      box('led', 0.117, 0.014, 0.01, m.x - 0.098, m.y + 0.062, s * W * 0.502, 0.003);
      // Dark side-sill channel, floating intake strakes and rocker guards.
      box('black', L * 0.622, 0.135, 0.126, -0.016 * L, 0.195 * H, s * W * 0.434, 0.032);
      box('steel', L * 0.53, 0.022, 0.052, -0.015 * L, 0.154 * H, s * W * 0.462, 0.009);
      stroke(
        'black',
        [-0.45, -0.36, -0.2, 0, 0.16, 0.34, 0.45].map((x) => flank(x, 0.71)),
        0.009,
      );
      const intake = [
        [-0.267, 0.66],
        [-0.132, 0.57],
        [-0.184, 0.32],
        [-0.273, 0.29],
      ];
      surface(
        'black',
        1,
        1,
        (i, j) => {
          const [x, y] = intake[[0, 1, 3, 2][i * 2 + j]];
          const o = flank(x, y);
          o.z += s * 0.016;
          return o;
        },
        s < 0,
      );
      for (let j = 0; j < 3; j++)
        stroke(
          'steel',
          [-0.249, -0.177].map((x) => {
            const p = flank(x, 0.405 + j * 0.073);
            p.z += s * 0.023;
            return p;
          }),
          0.008,
        );
    }
    for (const [x0, x1, key] of [
      [tail, back, 'glass'],
      [back, front, 'paint'],
      [front, nose, 'glass'],
    ])
      surface(key, 14, 16, (a, t) => crown(x0 + a * (x1 - x0), t * 2 - 1), true);
    for (const x of [back, front])
      stroke(
        'black',
        Array.from({ length: 11 }, (_, j) => crown(x, j * 0.2 - 1)),
        0.013,
      );
    // Recessed light housings, heat exchanger and rear diffuser.
    for (const end of [-1, 1]) {
      const x = end * L * 0.491,
        h = deck(end * 0.49);
      box('black', 0.086, h * 0.315, W * 0.81, x, h * 0.46, 0, 0.035);
      box('black', 0.116, h * 0.082, W * 0.893, x * 0.988, h * 0.24, 0, 0.021);
      box('steel', 0.112, 0.023, W * 0.86, x * 0.992, h * 0.192, 0, 0.009);
      if (end < 0 || sport) {
        for (let i = -2; i <= 2; i++)
          box('steel', 0.012, 0.008, W * 0.733, x + end * 0.045, h * (0.45 + i * 0.049), 0, 0);
        if (end < 0) {
          box('black', 0.045, 0.149, 0.416, x + end * 0.051, h * 0.447, 0, 0.014);
          box('steel', 0.013, 0.108, 0.381, x + end * 0.076, h * 0.447, 0, 0.003);
          for (let j = -4; j <= 4; j++)
            box('black', 0.014, 0.051, 0.017, x + end * 0.085, h * 0.45, j * 0.033, 0, 0.35);
        }
      } else
        for (let i = -8; i <= 8; i++)
          box('steel', 0.016, h * 0.24, 0.016, x + end * 0.044, h * 0.452, i * W * 0.042, 0, 0.17);
      box('black', 0.071, h * 0.152, W * 0.833, x, h * 0.726, 0, 0.029);
      for (const s of [-1, 1]) {
        const key = end > 0 ? 'led' : 'brake';
        box(key, 0.013, 0.026, W * 0.309, x + end * 0.04, h * 0.757, s * W * 0.248, 0.006);
        for (let j = 0; j < 4; j++)
          box(key, 0.013, 0.02, W * 0.033, x + end * 0.039, h * 0.672, s * W * (0.366 - 0.041 * j), 0.004);
        stroke(
          key,
          [
            V(x + end * 0.033, h * 0.755, s * W * 0.4),
            V(x - end * 0.038, h * 0.79, s * W * 0.439),
            V(x - end * 0.205, h * 0.81, s * W * 0.481),
          ],
          0.013,
        );
        if (end === 1)
          stroke(
            'steel',
            [0.19, 0.29, 0.405, 0.458].map((q) => V(q * L, deck(q) * 0.981, s * W * (0.235 + 0.17 * (q - 0.19)))),
            0.007,
          );
      }
      box('steel', 0.016, 0.049, 0.136, x + end * 0.04, h * 0.74, 0, 0.005);
      if (end < 0)
        for (let j = -3; j <= 3; j++) box('black', 0.18, 0.115, 0.028, x + 0.074, h * 0.218, j * W * 0.088, 0.006);
    }
    if (sport) {
      for (const s of [-1, 1])
        box('black', 0.111, 0.128, 0.044, -L * 0.445, deck(-0.445) + 0.034, s * W * 0.255, 0.01, 0, 0, 0.21);
      box('black', 0.215, 0.042, 0.824 * W, -L * 0.456, deck(-0.445) + 0.1, 0, 0.018, 0, 0, -0.115);
    }
    if (id === 'buggy') {
      for (const x of [back + 0.05, front - 0.042])
        box('black', 0.072, 0.069, W * 0.62, x * L, H * 1.019, 0, 0.018);
      for (let j = -2; j <= 2; j++) {
        box('black', 0.162, 0.124, 0.154, front * L, H * 1.051, j * 0.162, 0.025);
        box('led', 0.024, 0.075, 0.11, front * L + 0.081, H * 1.053, j * 0.162, 0.01);
      }
    }
    if (id === 'taxi') {
      box('black', 0.32, 0.07, 0.7, 0, H + 0.016, 0, 0.028);
      box('amber', 0.21, 0.082, 0.591, 0, H + 0.064, 0, 0.033);
    }
    if (pickup) {
      box('black', L * 0.304, 0.035, 0.8 * W, -L * 0.32, deck(-0.4) + 0.02, 0, 0.01);
      for (const s of [-1, 1])
        box('paint', L * 0.32, 0.19, 0.069, -L * 0.32, deck(-0.4) + 0.08, s * 0.414 * W, 0.014);
      for (let n = 0; n < 11; n++)
        box('steel', L * 0.298, 0.02, 0.031, -L * 0.32, deck(-0.4) + 0.04, (n - 5) * 0.066 * W, 0);
    }
  }
  // Vectored lift cassettes. A tapered painted shell surrounds the heat sink,
  // followed by a dark break, a bright ceramic band and a recessed throat.
  for (const { x, z, length: l, width: w, height: h, bottom: y, s } of liftPods(type)) {
    const section = (a, b, c, d) => [x + a * l, y + b * h, c * h, z, d * w];
    loft(
      'paint',
      [
        section(-0.53, 0.53, 0, 0),
        section(-0.47, 0.63, 0.2, 0.35),
        section(-0.34, 0.68, 0.31, 0.49),
        section(0.25, 0.69, 0.32, 0.5),
        section(0.43, 0.61, 0.23, 0.443),
        section(0.54, 0.51, 0.096, 0.21),
        section(0.56, 0.51, 0, 0),
      ],
      0.48,
      20,
    );
    const layer = (key, a, b, c, at, lat = 0) =>
      box(key, l * a, h * b, w * c, x, y + at * h, z + s * lat * w, Math.min(0.043, b * h * 0.38, c * w * 0.34));
    layer('black', 0.88, 0.37, 0.94, 0.352);
    layer('steel', 0.852, 0.087, 1, 0.448);
    layer('jet', 0.79, 0.112, 0.965, 0.298);
    layer('black', 0.823, 0.094, 0.989, 0.206);
    layer('steel', 0.849, 0.097, 1.03, 0.13);
    layer('black', 0.803, 0.086, 0.98, 0.059);
    layer('jet', 0.731, 0.033, 0.92, 0.0165);
    layer('led', 0.676, 0.012, 0.71, 0.001);
    layer('black', 0.624, 0.297, 0.068, 0.7, 0.481);
    layer('jet', 0.554, 0.079, 0.032, 0.68, 0.517);
    for (let i = -3; i <= 3; i++) {
      box(
        'steel',
        l * 0.031,
        h * 0.282,
        w * 0.045,
        x + l * 0.077 * i,
        y + h * 0.7,
        z + s * w * 0.536,
        0.003,
        0,
        0,
        -0.29,
      );
      if (i % 2 === 0) box('steel', 0.014, h * 0.096, w * 0.922, x + l * 0.14 * i, y + h * 0.03, z, 0.003);
    }
    box('amber', l * 0.06, 0.02, w * 0.051, x + 0.357 * l, y + 0.589 * h, z + s * 0.473 * w, 0.004);
  }
  const mats = finishes();
  return [...layers].map(([key, list]) => {
    const geometry = mergeGeometries(list);
    geometry.translate(L / 2, 0, W / 2);
    return {
      slot: key,
      geometry,
      material: mats[key.replace('rack:', '')],
      steers: key.startsWith('rack:'),
      tinted: key === 'paint',
    };
  });
}

let materials;
function finishes() {
  const glow = (hex, gain) =>
    new T.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: gain, roughness: 0.22 });
  return (materials ??= {
    rubber: vehicleFinish(
      new T.MeshStandardMaterial({ color: 0x272733, roughness: 0.83, metalness: 0.06 }),
      'hardware',
    ),
    alloy: vehicleFinish(
      new T.MeshPhysicalMaterial({
        color: 0xb0b7bb,
        roughness: 0.264,
        metalness: 0.84,
        clearcoat: 0.45,
        envMapIntensity: 1.77,
      }),
      'alloy',
    ),
    paint: vehicleFinish(
      new T.MeshPhysicalMaterial({
        metalness: 0.51,
        roughness: 0.276,
        clearcoat: 0.92,
        clearcoatRoughness: 0.118,
        envMapIntensity: 1.7,
      }),
      'enamel',
    ),
    steel: new T.MeshStandardMaterial({
      color: 0x89939a,
      roughness: 0.35,
      metalness: 0.82,
      envMapIntensity: 1.42,
    }),
    black: new T.MeshStandardMaterial({ color: 0x242932, metalness: 0.42, roughness: 0.48 }),
    glass: vehicleFinish(
      new T.MeshPhysicalMaterial({
        color: 0x233643,
        metalness: 0.38,
        roughness: 0.115,
        clearcoat: 0.94,
        envMapIntensity: 1.55,
      }),
      'glass',
    ),
    led: glow(0xc9edff, 2.85),
    brake: glow(0xfa2512, 1.8),
    jet: glow(0x5ebbd5, 0.87),
    amber: glow(0xffab32, 2),
  });
}
export function coachwork(type) {
  if (!shapes[type.id] && !['speeder', 'racer', 'hauler', 'van', 'minibus', 'truck', 'tanker'].includes(type.id))
    return null;
  if (!cache.has(type.id)) cache.set(type.id, build(type));
  return cache.get(type.id);
}
