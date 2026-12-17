// Long-lived geography on the sphere. The same fields feed the orbital map,
// terrain, plant habitats and weather. All lengths below are in metres.
import { derive } from '../core/hash.js';
import { Rng } from '../core/prng.js';
import { clamp, lerp, smoothstep } from '../core/noise.js';
import { globeOf, axisOf, toSphere } from './globe.js';

export const GEOGRAPHY_VERSION = 4;
export const hasGeography = (p) => p.frontier >= GEOGRAPHY_VERSION && !!p.genome && !p.genome.noGround;
const unit = (t) => clamp(t, 0, 1);
const memo = new WeakMap();
const waters = {
  temperate: [0.44, 0.77],
  steppe: [0.18, 0.46],
  highland: [0.36, 0.67],
  jungle: [0.53, 0.8],
  savanna: [0.32, 0.54],
  arid: [0.018, 0.16],
  archipelago: [0.73, 0.91],
  ocean: [0.91, 0.982],
  frozen: [0.31, 0.78],
  canyonland: [0.08, 0.32],
  volcanic: [0.18, 0.62],
  fungal: [0.41, 0.76],
  crystal: [0.16, 0.55],
  spireforest: [0.34, 0.69],
  cratered: [0.006, 0.128],
};

export function geography(p) {
  if (!hasGeography(p)) return null;
  let terrain = memo.get(p);
  if (terrain) return terrain;
  const rng = new Rng(derive(p.seed, 'lithosphere'));
  const { arch, terrain: t } = p.genome;
  const G = globeOf(p),
    axis = axisOf(p);
  const drowned = arch === 'ocean' || arch === 'archipelago';
  const [lo, hi] = waters[arch] || [0.2, 0.8];
  const target = rng.range(lo, hi);
  // Vary both the number of large continental masses and the amount of
  // coastal fragmentation. Small islands can occur even on a supercontinent.
  const scale = drowned ? rng.range(1.45, 3.8) : rng.range(0.53, 2.32);
  const breakup = drowned ? rng.range(0.44, 0.82) : rng.range(0.19, 0.56);
  const plates = [];
  const count = rng.int(7, 17);
  for (let i = 0; i < count; i++) {
    const y = rng.range(-1, 1),
      r = Math.sqrt(1 - y * y),
      a = rng.range(0, 2 * Math.PI);
    plates.push({
      x: r * Math.cos(a),
      y,
      z: r * Math.sin(a),
      w: rng.range(-0.08, 0.08),
      ax: rng.range(-1, 1),
      ay: rng.range(-1, 1),
      az: rng.range(-1, 1),
    });
  }
  terrain = {
    G,
    axis,
    scale,
    breakup,
    target,
    plates,
    phase: rng.range(-20, 20),
    shelf: rng.range(0.064, 0.22),
    depth: rng.range(1600, 4400),
    relief: t.mountAmp / 820,
    plains: rng.range(0.55, 1.25),
    wind: rng.range(-0.22, 0.22),
    grain: rng.range(0.6, 2.2),
    grid: new Map(),
  };
  // Measure the distribution at equal-area samples. A sea level in the noise
  // distribution is not itself a fraction of a sphere's area.
  const samples = new Float64Array(1024);
  for (let i = 0; i < samples.length; i++) {
    const y = 1 - (2 * (i + 0.5)) / samples.length,
      r = Math.sqrt(1 - y * y),
      a = i * 2.399963229728653;
    samples[i] = crust(terrain, r * Math.cos(a), y, r * Math.sin(a)).mass;
  }
  samples.sort();
  terrain.level = samples[Math.floor(target * samples.length)];
  // Rotate the entire geology to put home on a naturally emerging coast
  // or inland shoulder. Rotation leaves the measured ocean fraction intact.
  const wanted = terrain.level + (drowned ? 0.022 : rng.range(0.025, 0.265));
  let best = Infinity;
  for (let i = 0; i < 96; i++) {
    const a = i * 2.399963229728653,
      c = Math.cos(a),
      s = Math.sin(a);
    const diff = Math.abs(crust(terrain, s, 0, c).mass - wanted);
    if (diff < best) {
      best = diff;
      terrain.cos = c;
      terrain.sin = s;
    }
  }
  memo.set(p, terrain);
  return terrain;
}

// Rotating plates on a perturbed spherical Voronoi diagram. Resolve the
// relative velocity across each nearby boundary. Blend at triple junctions.
function crust(g, x, y, z) {
  const a = g.G.noise,
    b = g.G.noise2,
    f = g.scale;
  const u = x + 0.081 * b.n(3 * x, 3 * y, 3 * z + 13),
    v = y + 0.084 * a.n(3 * x - 7, 3 * y, 3 * z),
    w = z + 0.075 * b.n(3 * x, 3 * y + 8, 3 * z);
  const s = g.phase;
  const big = a.n(u * f + s, v * f, w * f);
  const fracture = b.n(u * f * 2.47, v * f * 2.47 + s, w * f * 2.47);
  const coast =
    a.n(11 * u, 11 * v, 11 * w + s) * 0.21 +
    b.n(29 * x + s, 29 * y, 29 * z) * 0.106 +
    a.n(88 * x, 88 * y + s, 88 * z) * 0.048 +
    b.n(200 * x, 200 * y, 200 * z) * 0.023;
  let mass = big + g.breakup * fracture + coast;
  let first = -Infinity,
    second = -Infinity,
    third = -Infinity,
    A,
    B;
  for (const p of g.plates) {
    const d = p.x * u + p.y * v + p.z * w + p.w;
    if (d > first) {
      third = second;
      second = first;
      B = A;
      first = d;
      A = p;
    } else if (d > second) {
      third = second;
      second = d;
      B = p;
    } else if (d > third) {
      third = d;
    }
  }
  const boundary = 1 - smoothstep(0, 0.074, first - second);
  let convergence = 0,
    rift = 0,
    arc = 0;
  if (boundary > 0) {
    const dx = B.x - A.x,
      dy = B.y - A.y,
      dz = B.z - A.z;
    const ax = A.ax - B.ax,
      ay = A.ay - B.ay,
      az = A.az - B.az;
    const closing =
      ((ay * z - az * y) * dx + (az * x - ax * z) * dy + (ax * y - ay * x) * dz) /
      Math.max(0.1, Math.sqrt(dx * dx + dy * dy + dz * dz));
    const junction = smoothstep(0, 0.032, second - third);
    convergence = unit(closing) * boundary * junction;
    rift = unit(-closing) * boundary * junction;
    // Island chains parallel to a trench, on the overriding side.
    const side = A.w > B.w ? 1 : -1;
    const offset = side * (first - second);
    arc = unit(closing) * junction * (1 - smoothstep(0, 0.017, Math.abs(offset - 0.022)));
    mass += arc * (0.25 + 0.21 * b.n(x * 72, y * 72, z * 72)) - 0.057 * rift;
  }
  return { mass, convergence, rift, arc };
}

function bed(g, x, y, z) {
  const f = crust(g, g.cos * x + g.sin * z, y, g.cos * z - g.sin * x);
  const d = f.mass - g.level;
  const shelf = g.shelf * (1.12 - 0.68 * f.convergence);
  const inland = smoothstep(0, 0.72, d);
  const deep = smoothstep(shelf, shelf + 0.37, -d);
  const relief = g.G.noise2.n(13 * x, 13 * y, 13 * z);
  const shield = smoothstep(-0.49, 0.74, relief);
  const belt = unit(f.convergence * 1.42 + 0.34 * shield + 0.45 * f.arc);
  const h =
    d < 0
      ? -155 * smoothstep(0, shelf + 0.04, -d) -
        deep * (g.depth * (1 - 0.41 * f.rift + 0.09 * relief) + 990 * f.convergence)
      : 82 * smoothstep(0, 0.16, d) +
        inland * (132 + 230 * shield) * g.plains +
        g.relief * smoothstep(0, 0.11, d) * (f.convergence * (990 + 350 * relief) + 310 * f.arc);
  return { height: h, belt, coast: d, convergence: f.convergence };
}

// A climatology, not a time-stepped weather simulation. Track incoming air
// backwards in the local tangent plane, sampling ocean fetch and barriers.
export function regionOnSphere(p, g, x, y, z) {
  const { axis: A, G } = g;
  const here = bed(g, x, y, z);
  const sn = clamp(x * A[0] + y * A[1] + z * A[2], -1, 1),
    lat = Math.abs(sn);
  const cos = Math.sqrt(Math.max(0, 1 - sn * sn));
  const local = G.noise.n(7 * x, 7 * y, 7 * z);
  const belt = unit(lat + 0.037 * local);
  const west = smoothstep(0.41, 0.6, belt) * (1 - smoothstep(0.81, 0.92, belt));
  const eastward = 2 * west - 1;
  const poleward = (west - 0.52) * Math.sign(sn) * smoothstep(0, 0.08, lat) + g.wind;
  const len = Math.max(0.001, cos * Math.sqrt(eastward * eastward + poleward * poleward));
  const dx = (eastward * (A[1] * z - A[2] * y) + poleward * (A[0] - x * sn)) / len;
  const dy = (eastward * (A[2] * x - A[0] * z) + poleward * (A[1] - y * sn)) / len;
  const dz = (eastward * (A[0] * y - A[1] * x) + poleward * (A[2] - z * sn)) / len;
  function upwind(distance) {
    const t = distance / G.R,
      r = 1 / Math.sqrt(1 + t * t);
    return bed(g, (x - dx * t) * r, (y - dy * t) * r, (z - dz * t) * r);
  }
  const near = upwind(88000),
    far = upwind(490000);
  const fetch = 0.58 * smoothstep(0.08, -0.15, near.coast) + 0.42 * smoothstep(0.08, -0.15, far.coast);
  const sea = smoothstep(0.19, -0.1, here.coast);
  const coast = Math.max(fetch, sea);
  const h = Math.max(0, here.height);
  const rise = clamp((h - Math.max(0, near.height)) / 580, -1, 1);
  const shadow = unit((Math.max(near.height, 0.65 * far.height) - h - 85) / 500);
  // Rotation shifts the dry belt. Stronger summer sun at high tilt
  // makes year-round ice less likely at otherwise similar latitudes.
  const phi = Math.asin(belt) * (86400 / p.dayLength) ** 0.27;
  const rainBand = Math.cos(6 * phi);
  const dry = p.climate.damp < 0.27;
  const heat = p.climate.warm + 0.704 * (cos - 0.72) + 0.061 * local + 0.048 * (sea - 0.5) * (0.65 - cos);
  const rain = unit(
    p.climate.damp +
      0.19 * rainBand +
      0.113 * G.noise2.n(21 * x, 21 * y, 21 * z) +
      (0.32 * fetch + 0.06 * sea - 0.134) * (dry ? 0.55 : 1) +
      0.16 * rise * (0.45 + 0.55 * coast) -
      0.31 * shadow,
  );
  const summer = heat + 0.27 * p.axialTilt * lat * lat;
  const ice = (1 - smoothstep(0.085, 0.19, summer)) * (dry ? 0.38 : 1);
  const pack = 1 - smoothstep(0.056, 0.124, summer + 0.019 * G.noise.n(53 * x, 53 * y, 53 * z));
  return { ...here, heat, rain, ice, pack, fetch, shadow, rise };
}

// Bilinear sampling keeps detailed terrain queries cheap. Work in small,
// sparse, deterministic tiles. Only neighbourhoods the player visits exist.
const STEP = 2048;
function node(p, g, i, j) {
  const key = i * 65536 + j;
  let s = g.grid.get(key);
  if (!s) {
    s = regionOnSphere(p, g, ...toSphere(g.G, i * STEP, j * STEP));
    if (g.grid.size >= 24576) g.grid.clear();
    g.grid.set(key, s);
  }
  return s;
}
export function regionAt(p, x, z, out = {}) {
  const g = geography(p);
  if (!g) return null;
  const u = x / STEP,
    v = z / STEP,
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j;
  const tl = node(p, g, i, j),
    tr = node(p, g, i + 1, j),
    bl = node(p, g, i, j + 1),
    br = node(p, g, i + 1, j + 1);
  const read = (k) => lerp(lerp(tl[k], tr[k], a), lerp(bl[k], br[k], a), b);
  out.height = read('height');
  out.belt = read('belt');
  out.coast = read('coast');
  out.heat = read('heat');
  out.rain = read('rain');
  out.ice = read('ice');
  out.pack = read('pack');
  return out;
}

export function treeLine(p, r) {
  return r ? lerp(p.climate.treeline + 930 * (r.heat - p.climate.warm), -540, r.ice) : p.climate.treeline;
}
