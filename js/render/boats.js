import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOATS, Boat } from '../player/boat.js';
import { panelGeometry, vehicleFinish } from './coachwork.js';
import { wearMap } from './weathering.js';

const UP = new T.Vector3(0, 1, 0);
function build(type) {
  const work = type === 'cormorant',
    { L, W, draft } = BOATS[type],
    deck = work ? 1.03 : 0.73;
  const group = new T.Group(),
    deckParts = new Map(),
    cabinParts = new Map();
  let batches = deckParts;
  const material = (color, metalness = 0.22, roughness = 0.44, light = false) =>
    new T.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      side: T.DoubleSide,
      ...(light ? { emissive: color, emissiveIntensity: 2.4 } : { roughnessMap: wearMap() }),
    });
  const steel = material(0x98abb1, 0.73, 0.34),
    rubber = material(0x171d24, 0.04, 0.84),
    base = material(0x203544, 0.42),
    paint = material(work ? 0xd1551e : 0x159591, 0.4, 0.34),
    ivory = material(0xeae8de, 0.24, 0.42),
    yellow = material(0xf4b142),
    cabin = work ? ivory : base,
    window = material(0x102838, 0.66, 0.14),
    decking = material(work ? 0x536061 : 0x899794, 0.15, 0.75),
    light = material(0xffedd4, 0, 0.48, true);
  vehicleFinish(window, 'glass');
  vehicleFinish(paint, 'enamel');
  vehicleFinish(steel, 'alloy');
  function part(m, g) {
    if (!batches.has(m)) batches.set(m, []);
    const o = g.index ? g.toNonIndexed() : g;
    o.deleteAttribute('uv');
    batches.get(m).push(o);
  }
  const box = (m, x, y, z, w, h, l, round = 0.02, rot = 0) =>
    part(m, panelGeometry(w, h, l, round).rotateX(rot).translate(x, y, z));
  const pipe = (m, r, a, b, n = 9) => {
    const p = new T.Vector3(...a),
      q = new T.Vector3(...b),
      v = q.clone().sub(p);
    const g = new T.CylinderGeometry(r, r, v.length(), n).applyQuaternion(
      new T.Quaternion().setFromUnitVectors(UP, v.normalize()),
    );
    part(m, g.translate(...p.lerp(q, 0.5).toArray()));
  };
  function panels(m, A, B, loop = false) {
    const v = [];
    for (let i = 0; i < A.length - (loop ? 0 : 1); i++) {
      const j = (i + 1) % A.length;
      v.push(...A[i], ...A[j], ...B[j], ...B[j], ...B[i], ...A[i]);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    geo.computeVertexNormals();
    part(m, geo);
  }

  // Lofts along the keel. Each station defines half beam and sheer. The
  // lower chines end short of the stem, giving the prow its forward rake.
  const stations = work
    ? [
        [-0.49, 0.92, 0],
        [-0.33, 0.99, 0],
        [0.07, 1, 0],
        [0.24, 0.98, 0.06],
        [0.38, 0.75, 0.22],
        [0.46, 0.4, 0.31],
        [0.5, 0.04, 0.37],
      ]
    : [
        [-0.47, 0.78, 0],
        [-0.37, 0.93, 0],
        [-0.11, 1, 0],
        [0.15, 0.95, 0.02],
        [0.29, 0.78, 0.085],
        [0.42, 0.44, 0.21],
        [0.5, 0.023, 0.26],
      ];
  function line(side, beam, h, rake = 0) {
    return stations.map(([f, w, rise]) => [
      side * w * W * 0.5 * beam,
      h + rise * Math.max(0.25, h / deck),
      f * L - rake * Math.max(0, f * 2) ** 3,
    ]);
  }
  const bands = [
    [0.06, -draft, 1],
    [0.74, -draft * 0.55, 0.68],
    [0.95, 0.09, 0.4],
    [0.984, 0.2, 0.26],
    [1, deck - 0.17, 0.05],
    [1.025, deck - 0.12, 0.03],
    [1.025, deck - 0.045, 0.01],
    [1, deck, 0],
  ];
  const colours = [rubber, base, ivory, paint, base, rubber, ivory];
  for (let k = 1; k < bands.length; k++) {
    const A = line(1, ...bands[k - 1]),
      B = line(1, ...bands[k]);
    const C = line(-1, ...bands[k - 1]),
      D = line(-1, ...bands[k]);
    const m = colours[k - 1];
    panels(m, A, B);
    panels(m, C, D);
    for (const j of [0, A.length - 1]) panels(m, [A[j], C[j]], [B[j], D[j]]);
  }
  panels(decking, line(1, 1, deck), line(-1, 1, deck));
  panels(base, line(1, ...bands[0]), line(-1, ...bands[0]));
  // Pilothouse with raked windows, a wraparound brow and separate mullions.
  const cabinZ = work ? 1.13 : 0.01,
    width = work ? 1.39 : 1.055,
    sill = work ? 1.91 : 1.08,
    roof = work ? 3 : 2.07;
  function ring(y, w, f, b) {
    return [
      [0.69, f],
      [1, f - 0.4],
      [1, -b + 0.25],
      [0.77, -b],
      [-0.77, -b],
      [-1, -b + 0.25],
      [-1, f - 0.4],
      [-0.69, f],
    ].map(([x, z]) => [x * w, y, z + cabinZ]);
  }
  batches = cabinParts;
  const foot = ring(deck - 0.04, width, work ? 2.03 : 2.24, work ? 1.63 : 1.33);
  const A = ring(sill, width * 0.97, work ? 1.82 : 2.1, work ? 1.57 : 1.29);
  const B = ring(roof, width * 0.84, work ? 1.99 : 1.08, work ? 1.42 : 1.05);
  panels(cabin, foot, A, true);
  panels(window, A, B, true);
  for (let j = 0; j < A.length; j++) {
    pipe(cabin, 0.055, A[j], B[j]);
    pipe(base, 0.044, A[j], A[(j + 1) % 8]);
  }
  for (const s of [-1, 1]) {
    pipe(base, 0.035, [0, sill, A[0][2]], [0, roof, B[0][2]]);
    pipe(cabin, 0.046, [s * width * 0.97, sill, cabinZ + 0.06], [s * width * 0.84, roof, cabinZ - 0.29]);
  }
  const brow = ring(roof + 0.12, width * 0.96, work ? 2.21 : 1.34, work ? 1.68 : 1.32);
  panels(
    ivory,
    brow,
    brow.map(([x, y, z]) => [x, y - 0.16, z]),
    true,
  );
  panels(
    ivory,
    brow,
    brow.map(() => [0, roof + 0.12, cabinZ]),
    true,
  );
  box(base, 0, roof + 0.136, cabinZ, 1.32, 0.055, work ? 2.3 : 1.65);
  for (let i = -3; i <= 3; i++)
    box(window, 0, roof + 0.17, cabinZ + i * (work ? 0.305 : 0.202), 1.24, 0.025, work ? 0.28 : 0.19, 0.004);
  // Cab roof, windows and pillars hide together in helm view. Keep the
  // bow, anchor locker, toe rail and foredeck in sight.
  batches = deckParts;
  // Bow rails, rub strakes, navigation lights and cleats.
  for (const side of [-1, 1]) {
    const edge = line(side, 0.927, deck);
    let prev;
    for (let j = work ? 0 : 3; j < edge.length; j++) {
      const [x, y, z] = edge[j],
        top = [x, y + (work ? 0.65 : 0.29), z - 0.06];
      if (prev) pipe(steel, 0.026, prev, top);
      pipe(steel, 0.02, [x, y, z], top);
      prev = top;
    }
    for (const z of [-L * 0.392, L * 0.237]) {
      const x = side * W * 0.38;
      box(steel, x, deck + 0.08, z, 0.068, 0.055, 0.31);
      pipe(steel, 0.037, [x, deck, z], [x, deck + 0.07, z]);
    }
    batches = cabinParts;
    box(base, side * width * 0.882, roof + 0.145, cabinZ + 0.58, 0.153, 0.12, 0.37);
    box(
      material(side === 1 ? 0xff2820 : 0x35ffa3, 0, 0.36, true),
      side * width * 0.927,
      roof + 0.173,
      cabinZ + 0.61,
      0.055,
      0.085,
      0.23,
    );
    box(light, side * 0.49, roof - 0.025, brow[0][2] + 0.012, 0.35, 0.049, 0.034);
    batches = deckParts;
    // Stern jet pumps with stainless retaining rings.
    const x = side * W * 0.21,
      z = stations[0][0] * L;
    box(base, x, 0.28, z, 0.65, 0.61, 0.6, 0.075);
    for (const [r, len, m] of [
      [0.267, 0.39, steel],
      [0.224, 0.43, rubber],
      [0.1, 0.45, base],
    ])
      pipe(m, r, [x, 0.17, z - 0.22], [x, 0.17, z - len], 20);
    if (work) {
      for (let i = 0; i < 4; i++) {
        const fz = -4.45 + 2.43 * i,
          fx = side * (W * 0.49 + 0.14);
        pipe(rubber, 0.135, [fx, 0.38, fz], [fx, 1.01, fz], 12);
        pipe(yellow, 0.138, [fx, 0.85, fz], [fx, 0.94, fz], 12);
        pipe(steel, 0.022, [fx, 1, fz], [fx * 0.87, 1.58, fz]);
      }
      const X = side * (width + 0.05);
      part(yellow, new T.TorusGeometry(0.33, 0.083, 10, 32).rotateY(Math.PI / 2).translate(X, 1.64, 0.54));
      for (const off of [-0.33, 0.33]) box(ivory, X, 1.64, 0.54 + off, 0.18, 0.14, 0.166);
    } else {
      box(base, side * 0.85, deck + 0.07, -2.23, 0.55, 0.14, 1.43);
      for (let i = 0; i < 10; i++)
        box(steel, side * 0.85, deck + 0.162, -2.78 + i * 0.125, 0.49, 0.034, 0.055, 0.007, 0.22);
      box(light, side * 1.01, 0.536, -3.974, 0.24, 0.049, 0.04);
    }
  }
  batches = cabinParts;
  const mastZ = cabinZ - (work ? 1.31 : 1);
  pipe(steel, 0.052, [0, roof, mastZ], [0, roof + (work ? 1.32 : 0.69), mastZ]);
  box(light, 0, roof + (work ? 1.32 : 0.69), mastZ, 0.1, 0.092, 0.1);
  if (work) {
    box(base, 0, roof + 0.74, mastZ, 1.81, 0.12, 0.14);
    box(ivory, 0, roof + 0.944, mastZ, 1.4, 0.17, 0.24);
    for (const s of [-1, 1])
      pipe(steel, 0.019, [s * 0.72, roof + 0.77, mastZ], [s * 0.8, roof + 1.91, mastZ - 0.22]);
    batches = deckParts;
    // Cargo pallets, ribs, tiedowns and a folded deck crane.
    for (const [x, z, h, m] of [
      [0.92, -1.64, 0.82, yellow],
      [-0.88, -1.83, 0.78, base],
      [0.79, -3.78, 1.13, paint],
    ]) {
      box(m, x, deck + h / 2, z, 1.38, h, 1.78, 0.045);
      for (const u of [-0.49, 0.49]) box(rubber, x + u, deck + h * 0.5, z, 0.064, h + 0.045, 1.84);
      for (const v of [-0.75, 0.75]) box(steel, x, deck + h + 0.025, z + v, 1.37, 0.054, 0.063);
    }
    pipe(base, 0.356, [-1.1, deck, -4.45], [-1.1, deck + 0.66, -4.45], 16);
    pipe(yellow, 0.175, [-1.1, 1.6, -4.45], [-1.1, 2.72, -3.48]);
    pipe(yellow, 0.126, [-1.1, 2.72, -3.48], [-1.12, 2.35, -5.35]);
    pipe(base, 0.026, [-1.12, 2.35, -5.35], [-1.12, 1.6, -5.35]);
    part(steel, new T.TorusGeometry(0.116, 0.03, 8, 16, 5).translate(-1.12, 1.54, -5.35));
  } else {
    batches = deckParts;
    box(base, 0, deck + 0.11, -2.6, 1.01, 0.26, 2.2, 0.11);
    for (let j = -1; j <= 1; j++) box(paint, 0, deck + 0.24, -2.6 + j * 0.53, 0.927, 0.048, 0.49, 0.022);
    box(ivory, 0, roof + 0.32, mastZ, 0.86, 0.104, 0.148);
  }
  box(base, 0, deck + (work ? 0.15 : 0.05), L * 0.334, work ? 1.19 : 0.72, 0.164, 0.78, 0.07);
  // Stencilled identification plate on the transom.
  const mark = document.createElement('canvas');
  mark.width = 512;
  mark.height = 96;
  const ctx = mark.getContext('2d');
  ctx.fillStyle = '#192735';
  ctx.fillRect(0, 0, 512, 96);
  ctx.font = 'bold 53px system-ui';
  ctx.fillStyle = '#f4f0dd';
  ctx.textAlign = 'center';
  ctx.fillText(work ? 'CORMORANT  12' : 'T E R N   0 8', 256, 67);
  const map = new T.CanvasTexture(mark);
  map.colorSpace = T.SRGBColorSpace;
  const label = new T.Mesh(
    new T.PlaneGeometry(work ? 1.63 : 1.12, work ? 0.3 : 0.21),
    new T.MeshStandardMaterial({ map }),
  );
  label.position.set(0, work ? 0.71 : 0.425, L * stations[0][0] - 0.012);
  label.rotation.y = Math.PI;
  group.add(label);
  for (const stack of [deckParts, cabinParts])
    for (const [mat, parts] of stack) {
      const geometry = mergeGeometries(parts);
      geometry.setAttribute(
        'uv',
        new T.BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2),
      );
      const p = geometry.attributes.position,
        uv = geometry.attributes.uv;
      for (let i = 0; i < p.count; i++)
        uv.setXY(i, p.getX(i) * 0.7 + p.getY(i) * 0.43, p.getZ(i) * 0.76 + p.getY(i) * 0.68);
      const mesh = new T.Mesh(geometry, mat);
      mesh.name = stack === cabinParts ? 'cab' : 'hull';
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
  return group;
}

// Sample the path in world metres, then expand and fade both shoulders of
// the wake. Older water stays behind when the boat turns or comes to rest.
export class Wake {
  constructor() {
    this.rows = [];
    this.age = 0;
    const n = 128 * 11,
      g = new T.BufferGeometry();
    for (const [k, w] of [
      ['position', 3],
      ['color', 4],
    ])
      g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * w), w).setUsage(T.DynamicDrawUsage));
    const ids = [];
    for (let i = 0; i < 127; i++)
      for (let j = 0; j < 10; j++) {
        const k = i * 11 + j;
        ids.push(k, k + 11, k + 1, k + 1, k + 11, k + 12);
      }
    g.setIndex(ids);
    const m = new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.grain = { value: wearMap() };
      sh.vertexShader =
        'varying vec2 patchXZ;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n patchXZ=position.xz;');
      sh.fragmentShader =
        'uniform sampler2D grain; varying vec2 patchXZ;\n' +
        sh.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        float churn=texture2D(grain,patchXZ*.39).r+texture2D(grain,patchXZ*1.12).g;
        diffuseColor.a*=smoothstep(.54,1.32,churn);
      `,
        );
    };
    this.mesh = new T.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }
  update(v, wave, dt) {
    const rows = this.rows,
      g = this.mesh.geometry;
    if (v && v.v.id !== this.id) {
      rows.length = 0;
      this.id = v.v.id;
    }
    for (const r of rows) r.age += dt;
    while (rows.at(-1)?.age > 4.6) rows.pop();
    if (v && Math.abs(v.speed) > 1.2) {
      const sn = Math.sin(v.facing),
        cs = Math.cos(v.facing),
        d = (v.speed > 0 ? -0.43 : 0.33) * v.T.L;
      const x = v.pos[0] + sn * d,
        z = v.pos[2] + cs * d;
      const last = rows[0],
        dist = last ? Math.hypot(last.x - x, last.z - z) : 0;
      if (!last || dist > 25) rows.length = 0;
      if (!rows.length || dist > 0.42 || last.age > 0.08)
        rows.unshift({
          x,
          z,
          sn,
          cs,
          age: 0,
          beam: v.T.W * 0.48,
          power: Math.min(1, Math.abs(v.speed) / 11),
          depth: v.depth,
          level:v.waterAt?.(x,z).y??v.water.y,
          channel:v.water.river?.hw,
        });
      if (rows.length > 128) rows.pop();
    }
    this.mesh.visible = rows.length > 1;
    if (!this.mesh.visible) return;
    const p = g.attributes.position,
      c = g.attributes.color;
    let k = 0;
    for (const r of rows) {
      const spread = r.age * (1.2 + 2.3 * r.power);
      const width = Math.min(r.beam + spread,r.channel??Infinity);
      for (let j = -5; j <= 5; j++, k++) {
        const a = Math.abs(j),
          f = [0, 0.19, 0.4, 0.71, 0.84, 1][a] * Math.sign(j),
          d = width * f;
        const x = r.x + d * r.cs,
          z = r.z - d * r.sn;
        const noise = 0.74 + 0.23 * Math.sin(38.1 * x + 57.4 * z + r.age * 5);
        const opacity = [0.69, 0.86, 0.36, 0.14, 0.85, 0][a] * noise * r.power * Math.pow(1 - r.age / 4.6, 1.7);
        p.setXYZ(k, x, r.level + .055 + wave(x,z,r.depth)*(r.channel?.23:1) + (a === 4 ? 0.095 : 0.047) * opacity, z);
        c.setXYZW(k, 0.78, 0.96, 1, opacity);
      }
    }
    g.setDrawRange(0, (rows.length - 1) * 60);
    p.needsUpdate = c.needsUpdate = true;
  }
}

// Aerated spray thrown out by the bow and the two accelerating waterjets.
// Sample short ballistic arcs, with a softer and finer mist at the stern.
class Spray {
  constructor() {
    this.time = 0;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(780 * 3), 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('mist', new T.BufferAttribute(new Float32Array(780), 1).setUsage(T.DynamicDrawUsage));
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute float mist;
        varying float fade;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp((26.+mist*44.)/max(1.,-p.z),1.,14.);
          fade=mist;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying float fade;
        void main(){
          #include <logdepthbuf_fragment>
          float a=1.-smoothstep(.03,.5,distance(gl_PointCoord,vec2(.5)));
          gl_FragColor=vec4(.82,.94,1.,a*fade);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new T.Points(g, m);
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
  }
  update(v, dt) {
    this.mesh.visible = !!v && v.speed > 1.7;
    if (!this.mesh.visible) return;
    const amount = Math.min(1, (v.speed - 1.7) / 12),
      { position: p, mist } = this.mesh.geometry.attributes;
    this.time += dt;
    const s = Math.sin(v.facing),
      c = Math.cos(v.facing);
    for (let k = 0; k < p.count; k++) {
      const jet = k % 4 >= 2,
        side = k % 2 ? 1 : -1,
        seed = (k * 0.618033989) % 1;
      const t = (this.time * (jet ? 2.74 : 1.94) + seed * 4.7 + k * 0.183) % 1;
      const flight = t * (jet ? 0.36 : 0.54),
        spread = (k * 0.724343) % 1;
      const up = (jet ? 1.35 : 2.6) * (0.59 + 0.56 * spread) * Math.sqrt(amount);
      const y = 0.075 + up * flight - 4.905 * flight * flight;
      const f = (jet ? -0.49 : 0.215 - 0.24 * seed) * v.T.L - flight * (jet ? 6 + 0.52 * v.speed : 0.72 * v.speed);
      const w = side * ((jet ? 0.21 : 0.43) * v.T.W + flight * (1.2 + spread * 2.14) * amount);
      p.setXYZ(k, v.pos[0] + s * f + c * w, v.water.y + y, v.pos[2] + c * f - s * w);
      mist.setX(k, y < 0 ? 0 : amount * (1 - t) * (0.17 + spread * 0.58));
    }
    p.needsUpdate = mist.needsUpdate = true;
  }
}

export class BoatView {
  constructor() {
    this.group = new T.Group();
    this.group.name = 'Watercraft';
    this.models = new Map();
    this.pool = new Map();
    this.wake = new Wake();
    this.spray = new Spray();
    this.group.add(this.wake.mesh, this.spray.mesh);
  }
  update(boats, active, eye, sea, dt, pos) {
    const shown = new Set();
    const draw = (v) => {
      const b = v.v;
      shown.add(b.id);
      let item = this.pool.get(b.id);
      if (!item) {
        if (!this.models.has(b.type)) this.models.set(b.type, build(b.type));
        const hull = this.models.get(b.type).clone();
        this.group.add(hull);
        item = { hull, moored: v };
        this.pool.set(b.id, item);
      }
      const { hull } = item;
      hull.position.set(...v.pos);
      hull.rotation.set(-v.pitch, v.facing, v.roll, 'YXZ');
      for (const part of hull.children) part.visible = part.name !== 'cab' || v !== active || !eye;
    };
    for (const b of boats.near) {
      if (b.id === active?.v.id || Math.hypot(b.x - pos[0], b.z - pos[2]) > 300) continue;
      let v = this.pool.get(b.id)?.moored;
      if (!v || v.v !== b) v = new Boat(b, boats.depth,boats.water);
      v.floatOn(sea.wave, dt);
      draw(v);
      this.pool.get(b.id).moored = v;
    }
    if (active) draw(active);
    for (const [id, { hull }] of this.pool)
      if (!shown.has(id)) {
        this.group.remove(hull);
        this.pool.delete(id);
      }
    this.wake.update(active, sea.wave, dt);
    this.spray.update(active, dt);
  }
}
