// Raw planetary terrain: a pure function height(x, z) in metres on the surface patch.
// "Raw" means before settlements grade the land (see gen/surface.js).
import { clamp, smoothstep, lerp } from '../core/noise.js';
import { shapeLand, setLandBase, landRill, landRough } from './land.js';
import { globeOf, canon, seamAt, continentDrop, cornerDrop, HOME_LAND } from './globe.js';
import { skyHeight } from './skyisles.js';

import { reliefHeight, RELIEF_VERSION } from './relief.js';
import { hasGeography, regionAt } from './geography.js';
const region = {};
// Bring the bed up gradually beneath perennial ice. At the outer edge this
// must return the original depth even where the ocean is kilometres deep.
function packSurface(h, pack, brash, floe) {
  const cover = smoothstep(.29, .56, pack + .08 * brash);
  const underIce = lerp(-30, floe, cover);
  return lerp(h, Math.max(h, underIce), smoothstep(.05, .32, pack));
}

// The bare continental shape: sea, ranges and rolling hills, before the kinds of land work on it.
export function baseHeight(planet, x, z, sample = null, belowIce = false, survey = null) {
  const N = planet.noise, T = planet.genome?.terrain || DEFAULT_T;
  // Domain warp gives the continents and ranges non-grid, flowing shapes.
  const wx = x + T.warp * N.warp.fbm(x / 6000, z / 6000, 3);
  const wz = z + T.warp * N.warp.fbm(x / 6000 + 5.2, z / 6000 - 1.3, 3);
  const cont = N.cont.fbm(wx / T.contScale, wz / T.contScale, 4);                  // [-1,1]
  // Keep the origin (where you start) on dry land, however drowned the world.
  const r = Math.sqrt(x * x + z * z);
  const landBias = (0.45 + Math.max(0, -T.contBias + 40) / 300) * (1 - smoothstep(4000, 14000, r));
  const c = cont + landBias;
  let h = T.contAmp * c + T.contBias;                                              // lowlands & seas
  let mountMask = smoothstep(T.mountFrom, T.mountFrom + 0.5, c + 0.35 * N.mount.fbm(wx / 9000, wz / 9000, 2));
  let regional = 0, hills = 1;
  const R = sample || (hasGeography(planet) && regionAt(planet, x, z, region));
  if (R) {
    // Preserve a small dry foundation for the starting district. The first
    // drive out of town already crosses the real regional relief.
    regional = smoothstep(2300, 10800 + 2700 * N.warp.n(x / 9000, z / 9000), r);
    const coastal = 1 - smoothstep(.025,.26,Math.abs(R.coast));
    const local = T.contAmp * cont * (.32 + .52 * R.belt + .36 * coastal);
    h = lerp(h, R.height + local, regional);
    const fold = N.mount.fbm(wx / 18600 + 13.8, wz / 18600, 2);
    const range = smoothstep(.06,.8,R.belt + .53 * fold);
    mountMask = lerp(mountMask, (.14 + range * 1.23) * smoothstep(-.06,.22,R.coast + .27*cont)
      * smoothstep(-.31,.32,cont + .5 * fold + R.belt * .63), regional);
    hills = lerp(1,.38 + R.belt + .49 * range,regional);
  }
  if (R && planet.frontier >= RELIEF_VERSION) {
    h = reliefHeight(planet, R, x, z, wx, wz, h, mountMask, hills, regional, survey);
  } else {
    let m = N.mount.ridged(wx / T.mountScale, wz / T.mountScale, 4);                 // ranges (their finer shape is what water cut: see weathering)
    if (T.mount === 'domed') m = 0.55 * m + 0.45 * (0.5 + 0.5 * N.mount.fbm(wx / (T.mountScale * 1.6), wz / (T.mountScale * 1.6), 3));      // rounded old hills, worn down
    else if (T.mount === 'spire') m = m * m * (1 + T.spire * 2.2);                                                                       // knife ridges and needles
    let mh = T.mountAmp * mountMask * m;
    if (T.terrace > 0 && mh > 8) {                                                   // mesas: the risen ground in strata, each a flat shelf ended by a short cliff (the plains between stay smooth)
      const k = Math.floor(mh / T.terrace), f = mh / T.terrace - k, cliff = f < 0.8 ? f * 0.12 : 0.096 + (f - 0.8) / 0.2 * 0.904;
      mh += Math.min(1, (mh - 8) / 40) * ((k + cliff) * T.terrace - mh);
    }
    h += mh;
    h += hills * T.hillAmp * N.hill.fbm(x / T.hillScale, z / T.hillScale, 5);              // rolling hills
  }
  if (R && regional > 0 && !belowIce) {
    // Perennial pack has a solid freeboard. Ease up from the ocean bed,
    // preserving channels near the ragged edge instead of a vertical wall.
    if (R.pack > .05) {
      const brash = N.detail.fbm(x/660,z/660,3);
      const floe = 1.6+1.25*brash+.32*N.detail.n(x/19,z/19);
      h = lerp(h, packSurface(h, R.pack, brash, floe), regional);
    }
    if (h>0 && R.ice>.1) h += regional * smoothstep(0,105,h) * R.ice * (80 + 57*N.hill.n(x/5200,z/5200));
  }
  // (the ground's small roughness isn't here: it depends on how closely it's being looked at. See weathering.)
  return h;
}
const DEFAULT_T = { warp: 900, contScale: 14000, contAmp: 260, contBias: 40, mountAmp: 820, mountScale: 3200, mountFrom: 0.05, mount: 'ridged', hillAmp: 55, hillScale: 800, terrace: 0, spire: 0 };
setLandBase(baseHeight);

const plain0 = (planet, x, z) => shapeLand(planet, x, z, baseHeight(planet, x, z));
// a town built out over the water (gen/settlement.js onWater): its deck stands on piles above the sea; under it and around it, the sea floor as it was
let townNearFn = null; export const bindWaterTowns = f => { townNearFn = f; };
const plain = (planet, x, z) => { const h = plain0(planet, x, z); if (h < planet.seaLevel + 3 && townNearFn && planet.genome) { const s = townNearFn(planet, x, z); if (s?.onWater && Math.hypot(x - s.cx, z - s.cz) < s.R + 40) return s.h; } return h; };
// The land at (x, z) on the planet. Near home the pattern simply runs on; further out, oceans lie over it, and along a seam
// of the unfolded globe (gen/globe.js) the two sides are blended so a walk across doesn't meet a cliff.
export function rawHeight(planet, x, z) {
  if (planet.genome?.noGround) return skyHeight(planet, x, z);          // (a world with no ground: decks in the air, gen/skyisles.js)
  if (x * x + z * z < HOME_LAND * HOME_LAND) return plain(planet, x, z);
  const G = globeOf(planet), [a, b] = canon(G, x, z), S = seamAt(G, a, b);
  let h = plain(planet, a, b); if (S) h += (plain(planet, S.x, S.z) - h) * S.w;
  if (hasGeography(planet)) {
    // Only the local detail must disappear at three-way joins.
    const corner=cornerDrop(G,a,b);
    if (corner) {
      const r=regionAt(planet,a,b,region);
      h = lerp(h, packSurface(r.height, r.pack, 0, 1.6), corner);
    }
    return h;
  }
  h -= continentDrop(planet, G, a, b);
  const c = cornerDrop(G, a, b); if (c) h += (-140 - h) * c;
  return h;
}

// ---- The ground as weather has cut it. ----
// rawHeight is what towns, rivers and roads are planned on. On top of that, water has run down every slope for a long time: each slope
// is fluted with gullies running straight down it, and each finer set of gullies follows the ones it runs into, so they branch like
// real drainage. Stripes aligned to the local fall line, in overlapping patches (Phacelle noise). Only + - * / and sqrt, as all generation.
const LAT = 64;
// Fixed-size slots per active planet and worker. A collision only recomputes a
// sample. Keep full precision and never flush hundreds of thousands of entries at once.
const lattice = new WeakMap();
function latH(planet, i, j) {
  let M = lattice.get(planet);
  if (!M) lattice.set(planet, M = { keys: new Float64Array(65536).fill(NaN), values: new Float64Array(65536) });
  const k = i * 67108864 + j, slot = (Math.imul(i, 257) + j) & 65535;
  if (M.keys[slot] === k) return M.values[slot];
  const h = rawHeight(planet, i * LAT, j * LAT);
  M.keys[slot] = k; M.values[slot] = h; return h;
}
const hashCell = (i, j, salt) => { let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ salt; h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };
let GX = 0, GZ = 0;
function fallAt(planet, x, z) {
  const u = x / LAT, v = z / LAT, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j; GX = 0; GZ = 0;
  for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const w = (a ? fu : 1 - fu) * (b ? fv : 1 - fv), p = i + a, q = j + b; GX += w * (latH(planet, p + 1, q) - latH(planet, p - 1, q)); GZ += w * (latH(planet, p, q + 1) - latH(planet, p, q - 1)); }
  GX /= 2 * LAT; GZ /= 2 * LAT;
}
const ROUGH = [[150, 1.1], [70, 1], [33, 0.55], [15, 0.26], [7, 0.12]];
const OCT = [[640, 40], [320, 16], [160, 6], [80, 2.6], [40, 1], [20, 0.35]];      // (mostly the big buttresses: a lot of small deep gullies turns a mountain into a thicket of needles)
const FINISH = [.19, .39, .67, .8, .9, 1];
const patches = new WeakMap();
// One patch of gullies. Straight within itself: it takes one direction, read at its centre. Its direction is the fall of the land there plus the sides of the
// larger gullies it lies on, so finer ones run into coarser ones and the whole thing branches like drainage.
function patch(planet, o, i, j) {
  let M = patches.get(planet);
  if (!M) patches.set(planet, M = { keys: new Float64Array(32768).fill(NaN), values: new Array(32768) });
  const key = (i + 2097152) * 2 ** 25 + (j + 2097152) * 8 + o;
  const slot = (Math.imul(i, 181) + j + o * 5471) & 32767;
  if (M.keys[slot] === key) return M.values[slot];
  const W = OCT[o][0], cell = W * 2.6, h = hashCell(i, j, 0x51ed + o * 977), cx = (i + ((h & 255) / 255 - 0.5) * 0.7) * cell, cz = (j + (((h >>> 8) & 255) / 255 - 0.5) * 0.7) * cell;
  fallAt(planet, cx, cz); let gx = GX, gz = GZ;
  if (o > 0) { stripes(planet, cx, cz, o - 1); gx += OCT[o - 1][1] * SW.dx * 0.55; gz += OCT[o - 1][1] * SW.dz * 0.55; }
  const len = Math.sqrt(gx * gx + gz * gz) || 1;
  const P = { px: -gz / len, pz: gx / len, cx, cz, ph: ((h >>> 16) & 255) / 255 };
  M.keys[slot] = key; M.values[slot] = P; return P;
}
const SW = { v: 0, dx: 0, dz: 0 };
function stripes(planet, x, z, o) {
  const W = OCT[o][0], cell = W * 2.6, u = x / cell, v = z / cell, i = Math.floor(u + 0.5) - 1, j = Math.floor(v + 0.5) - 1, fu = u + 0.5 - (i + 1), fv = v + 0.5 - (j + 1), su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
  let C = 0, S = 0, tx = 0, tz = 0;
  for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
    const P = patch(planet, o, i + a, j + b), w = (a ? su : 1 - su) * (b ? sv : 1 - sv);
    const t = ((x - P.cx) * P.px + (z - P.cz) * P.pz) / W + P.ph, f = t - Math.floor(t), g = Math.abs(2 * f - 1), t2 = t + 0.25, f2 = t2 - Math.floor(t2), g2 = Math.abs(2 * f2 - 1);
    const c = 2 * g * g * (3 - 2 * g) - 1, sn = 2 * g2 * g2 * (3 - 2 * g2) - 1;
    C += w * c; S += w * sn; tx += w * sn * P.px; tz += w * sn * P.pz;
  }
  const m = Math.sqrt(C * C + S * S) || 1e-9, c = C / m, sn = S / m, k = m >= 0.5 ? 1 : (m / 0.5) * (m / 0.5) * (3 - 2 * m / 0.5);   // (where the patches cancel out the phase has no meaning: the stripes die away there, or the ground would tear)
  // crests sharper than a sine: a knife ridge above a V, as cut rock has
  SW.v = k * (c > 0 ? 1 - 1.15 * sn * sn + 0.15 * sn * sn * sn * sn : c);
  const d = -k * 6.283 / W / m; SW.dx = d * tx; SW.dz = d * tz;
  return SW;
}
// How far the ground here stands above or below its planned height. step: how far apart the caller's samples are (0: as finely as it can be asked).
export function weathering(planet, x, z, h, step = 0) {
  if (planet.genome?.noGround) return 0;
  const sea = planet.seaLevel; if (h < sea - 3) return 0;
  // the small roughness of the ground, only at sizes the sampling can hold. Finer than that it aliases into flakes.
  const rough = landRough(planet, x, z), D = planet.noise.detail; let bumps = 0;
  if (rough > 0) for (let o = 0; o < ROUGH.length; o++) { const W = ROUGH[o][0], keep = step > 0 ? smoothstep(3.5 * step, 9 * step, W) : 1; if (keep <= 0) break; bumps += rough * ROUGH[o][1] * keep * D.n(x / W + o * 17.31, z / W - o * 9.73); }
  bumps *= smoothstep(sea, sea + 4, h);
  if (h < sea + 2) return bumps;
  const fall = landRill(planet, x, z); if (fall <= 0) return bumps;
  fallAt(planet, x, z);
  const slope = Math.sqrt(GX * GX + GZ * GZ), e = smoothstep(0.11, 0.48, slope) * fall * smoothstep(sea + 2, sea + 32, h); if (e <= 0) return bumps;
  // No gully runs ruler-straight: everything wanders, by an amount in proportion to its size.
  const N = planet.noise.warp, m1 = N.n(x / 210, z / 210), m2 = N.n(x / 210 + 9.1, z / 210 - 5.3), m3 = N.n(x / 53 - 3.7, z / 53 + 7.9), m4 = N.n(x / 53 + 2.2, z / 53 + 1.4);
  let out = 0;
  for (let o = 0; o < OCT.length; o++) {
    const W = OCT[o][0], keep = step > 0 ? smoothstep(3.5 * step, 9 * step, W) : 1; if (keep <= 0) break;
    // Don't let the old broad fluting bury shelves and valley floors.
    const strength = planet.frontier >= RELIEF_VERSION ? FINISH[o] : 1;
    out += strength * OCT[o][1] * e * stripes(planet, x + W * (0.3 * m1 + 0.14 * m3), z + W * (0.3 * m2 + 0.14 * m4), o).v * keep;
  }
  return out + bumps;
}
// How steep the land lies here, over a few tens of metres (cheap: read from the same lattice).
export function slopeHere(planet, x, z) { fallAt(planet, x, z); return Math.sqrt(GX * GX + GZ * GZ); }

function wet(planet,x,z) {
  const local=planet.noise.moist.fbm(x / 5000, z / 5000, 4);
  if (hasGeography(planet)) return clamp(regionAt(planet,x,z,region).rain+.32*local,0,1);
  return clamp(.5+.5*local+planet.climate.moistBias,0,1);
}
export function moisture(planet, x, z) {
  if (x < HOME_LAND && x > -HOME_LAND && z < HOME_LAND && z > -HOME_LAND) return wet(planet, x, z);
  const G = globeOf(planet), [a, b] = canon(G, x, z), S = seamAt(G, a, b), m = wet(planet, a, b);
  return S ? m + (wet(planet, S.x, S.z) - m) * S.w : m;
}
