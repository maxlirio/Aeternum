// Plants and boulders on open ground. Pure: one candidate per 6 m cell, kept or not by a
// hash against a density that reads the same things the ground colour does (moisture,
// slope, height above the sea and below the treeline) and stays off towns and roads.
// A plant is logical data — species, position, size, and for trees and boulders a solid
// radius the collision world blocks — so the models (tools/assets/build.py) can change freely.
import { sitesNear, tracksNear, onTrack } from './outposts.js';
import { hashInts, hashStr } from '../core/hash.js';
import { surfaceAt, cleared } from './surface.js';
import { treeLine,regionAt } from './geography.js';
import { moisture } from './terrain.js';
import { smoothstep } from '../core/noise.js';
import { hasEcology, niche } from './ecology.js';
import { landTraits, gridTraits, mainLand } from './land.js';
import { settlementNear } from './settlement.js';
import { shipsAt, LAYOUTS } from './ships.js';

// ground kept clear for ships standing outside town (cargo fields): [x, z, radius]
function clearings(planet, x, z) {
  const s = settlementNear(planet, x, z); if (!s) return [];
  return shipsAt(planet, s).filter(sh => sh.field && sh.at).map(sh => [sh.at.c[0], sh.at.c[2], LAYOUTS[sh.model].D * 0.6 + 4]);
}

export const CELL = 6, TILE = 96;               // candidate spacing; flora is generated and cached per tile
export const SPECIES = {
  // trees: h = height range (m); habitat: preferred moisture (0..1) and how high above the sea (fraction of the treeline)
  oak:     { tree: true, solid: 0.4, h: [8, 15], moist: 0.65, alt: 0.3, alien: false },
  birch:   { tree: true, solid: 0.2, h: [9, 16], moist: 0.7, alt: 0.5, alien: false },
  spruce:  { tree: true, solid: 0.3, h: [10, 22], moist: 0.6, alt: 0.75, alien: false },
  pine:    { tree: true, solid: 0.3, h: [10, 18], moist: 0.4, alt: 0.6, alien: false },
  parasol: { tree: true, solid: 0.45, h: [6, 11], moist: 0.35, alt: 0.35, alien: true },
  spiral:  { tree: true, solid: 0.3, h: [6, 10], moist: 0.85, alt: 0.25, alien: true },
  bottle:  { tree: true, solid: 0.7, h: [5, 9], moist: 0.2, alt: 0.3, alien: true },
  palm:    { tree: true, solid: 0.25, h: [7, 15], moist: 0.62, alt: 0.2, alien: false },
  weeping: { tree: true, solid: 0.4, h: [7, 12], moist: 0.82, alt: 0.3, alien: false },
  columnar:{ tree: true, solid: 0.35, h: [3, 8], moist: 0.12, alt: 0.4, alien: false },
  fungus:  { tree: true, solid: 0.5, h: [4, 12], moist: 0.72, alt: 0.3, alien: true },
  coral:   { tree: true, solid: 0.5, h: [3, 7], moist: 0.6, alt: 0.3, alien: true },
  crystal: { tree: true, solid: 0.5, h: [3, 9], moist: 0.2, alt: 0.5, alien: true },
  shrub:   { solid: 0, h: [0.8, 2.0] },
  fern:    { solid: 0, h: [0.5, 1.1] },
};
export const TREES = Object.keys(SPECIES).filter(k => SPECIES[k].tree);
// Which trees grow on this planet: a few familiar ones and some that aren't, by the planet's seed.
const sets = new Map();
export function plantSet(planet) {
  const ck = planet.seed.join(':');
  if (sets.has(ck)) return sets.get(ck);
  // the planet's genome says which body plans grow here (gen/genome.js); only the ones there are models for can stand yet
  let chosen = (planet.genome?.flora.trees || []).filter(k => SPECIES[k]?.tree);
  if (chosen.length < 3) {      // fill up from what fits the world, nearest to its strangeness
    const alien = planet.genome ? planet.genome.weird : 0.4, h = k => hashInts(planet.seed[0] ^ 0x7ee5, [planet.seed[1], k]) / 4294967296;
    const pool = TREES.filter(k => !chosen.includes(k)).map((k, i) => ({ k, w: (SPECIES[k].alien ? alien : 1 - alien * 0.6) * (0.4 + h(i + 1)) })).sort((a, c) => c.w - a.w);
    chosen = chosen.concat(pool.slice(0, 3 - chosen.length + Math.floor(h(20) * 2)).map(x => x.k));
  }
  sets.set(ck, chosen);
  return chosen;
}

// Local specialists share space with the world's native tree families.
const stands = {
  jungle: ['palm','oak','parasol'], cloud: ['pine','birch','oak'],
  lagoon: ['oak','palm'], gallery: ['birch','parasol'],
  fungal: ['fungus','fungus','spiral'], pine: ['spruce','pine'],
  savanna: ['parasol','bottle'], steppe: ['columnar','bottle'],
  grove: ['birch','oak','pine'], dunes: ['columnar'],
};
function community(N, density, stand, r, native) {
  if (!N.wild || N.kind==='salt' || N.kind==='ice' || N.ny<.76) return null;
  const cap = N.canopy, deep = smoothstep(.27,.87,cap);
  const spacing = N.kind==='lagoon' ? .6 : N.kind==='savanna' ? .48 : .82;
  const trees = Math.min(.63, cap * density * spacing * (.35+.54*stand+.29*deep));
  const ferns = (.09 + .37*cap + .31*N.marsh + (N.kind==='gap'? .33:0)) * N.wet * (1-N.cold);
  const shrub = N.flat * (.07+.28*N.forage+.13*N.lee) * (1-N.frozen);
  const roll = r(3);
  let sp;
  if (roll<trees) {
    const local = stands[N.kind];
    const set = local && (r(8)<.72 || N.kind==='pine' || N.kind==='lagoon') ? local : native;
    sp=set[Math.floor(r(4)*set.length)];
    if(sp==='weeping' && cap>.2) sp=N.heat>.6 ? 'palm' : 'birch';
  } else if (roll<trees+ferns) sp='fern';
  else if (roll<trees+ferns+shrub) sp='shrub';
  if (!sp) return null;
  const S=SPECIES[sp];
  const scale = N.kind==='lagoon' ? .94 : N.kind==='tundra' ? .42 : 1+.67*deep;
  return {sp, size:(S.h[0]+(S.h[1]-S.h[0])*r(5)**1.5)*(S.tree ? scale : Math.min(.87,scale)),
    solid:S.solid, dry:1-N.wet, habitat:N.kind};
}

// Trees knocked down, by position: part of the save, laid over what's generated.
const fellings = new WeakMap();
export const felledOf = planet => fellings.get(planet) || fellings.set(planet, new Map()).get(planet);
export const fellKey = p => Math.round(p.x * 4) + ',' + Math.round(p.z * 4);
const cache = new Map();
// Everything in the TILE × TILE square whose corner is (ti·TILE, tj·TILE).
// (where a great ship lies, what was there is under it or gone: gen/surface.js cleared)
const kept = new WeakMap();
export function floraTile(planet, ti, tj) { const T = floraTile0(planet, ti, tj), n = planet.beds?.length || 0; if (!n || !T.length) return T; const had = kept.get(T); if (had && had.n === n) return had.T; const out = T.filter(q => !cleared(planet, q.x, q.z)); kept.set(T, { n, T: out.length === T.length ? T : out }); return kept.get(T).T; }
function tileKey(planet,ti,tj) {
  return (planet.frontier || 0) + '|' + planet.seed.join(':') + '|' + ti + ',' + tj;
}

function floraTile0(planet,ti,tj) {
  const ck=tileKey(planet,ti,tj);
  if (cache.has(ck)) return cache.get(ck);
  const job=prepareFlora(planet,ti,tj,ck);
  let step;
  do { step=job.next(); } while (!step.done);
  return step.value;
}

// Distant scenery can wait between rows. Collision queries still get a
// complete tile immediately, and either path can finish a tile first.
export function* prepareFlora(planet,ti,tj,ck=tileKey(planet,ti,tj)) {
  if (cache.has(ck)) return cache.get(ck);
  const ecology = hasEcology(planet), native = ecology && plantSet(planet);
  const out = [], C = planet.climate, n = TILE / CELL, seed = planet.seed[0] ^ 0x5f10a, clear = clearings(planet, (ti + 0.5) * TILE, (tj + 0.5) * TILE), tracks = tracksNear(planet, (ti + 0.5) * TILE, (tj + 0.5) * TILE, TILE), LT = ecology ? null : gridTraits(planet, ti * TILE, tj * TILE, TILE);
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    if (ecology && a===0 && b>0) {
      yield;
      if (cache.has(ck)) return cache.get(ck);
    }
    const ci = ti * n + a, cj = tj * n + b;
    const r = k => hashInts(seed, [ci, cj, k]) / 4294967296;
    const x = (ci + 0.15 + 0.7 * r(1)) * CELL, z = (cj + 0.15 + 0.7 * r(2)) * CELL;
    const Dn = planet.genome?.flora.density ?? 1, Lt = !ecology && LT(x, z, 'trees') * Dn, Ls = !ecology && LT(x, z, 'shrub') * Dn, Lf = !ecology && LT(x, z, 'fern') * Dn;
    if (!ecology && r(3) > 0.02 + 1.3 * Lt + 0.5 * Ls + 0.6 * Lf) continue;                          // (bare land: don't even look)
    const s = surfaceAt(planet, x, z);
    if (s.town > 0.01 || s.road > 0.01 || s.deck || s.wet > 0.02 || s.h < planet.seaLevel + (ecology ? .42 : 2)) continue;
    if (clear.some(([cx, cz, r]) => (x - cx) ** 2 + (z - cz) ** 2 < r * r)) continue;
    if (onSite(planet, x, z) || tracks.some(T => onTrack(T, x, z))) continue;       // nothing grows through a farm or a mine, or on the track to it
    const e = 1.5, hx = surfaceAt(planet, x + e, z).h - s.h, hz = surfaceAt(planet, x, z + e).h - s.h;
    const ny = e / Math.hypot(hx, e, hz);                                         // 1 = flat
    if (ecology) {
      const N = niche(planet,x,z,s,ny,-hx*ny/e,-hz*ny/e,mainLand(planet,x,z));
      const stand = .5+.5*planet.noise.detail.n(x/58,z/58);
      const plant=community(N,Dn,stand,r,native);
      if (plant) out.push({...plant,x,y:s.h,z,rot:r(6)*Math.PI*2,tint:r(7)});
      continue;
    }
    const moist = moisture(planet, x, z), above = s.h - planet.seaLevel, L = { trees: Lt, shrub: Ls, fern: Lf };
    const line=treeLine(planet,regionAt(planet,x,z));
    const alpine = 1 - smoothstep(line - 150, line + 80, s.h);
    const lush = smoothstep(0.5, 0.85, moist), flat = smoothstep(0.7, 0.88, ny);   // lush: where the ground colour (gen/chunk.js) is turning green
    // patchy: woods come in stands, not an even carpet
    const stand = 0.5 + 0.5 * Math.sin(x / 83 + Math.sin(z / 57) * 2) * Math.cos(z / 71 + Math.sin(x / 49) * 2);
    // the land decides: a forest is close-grown and unbroken, a meadow has only the odd stand, the desert nothing
    const deep = smoothstep(0.55, 0.95, L.trees), standing = deep + (1 - deep) * smoothstep(0.35, 0.75, stand);
    const pTree = Math.min(0.72, (0.3 + 0.75 * L.trees) * (0.4 + 0.6 * lush + 0.5 * deep)) * Math.min(1, L.trees * 1.8) * flat * alpine * standing * smoothstep(4, 15, above);
    const pShrub = (0.12 + 0.25 * (1 - lush) * flat) * Math.min(1, L.shrub * 1.6);
    const roll = r(3);
    let sp = null;
    if (roll < pTree) {     // which tree: the planet's species, weighted by how well this spot suits each
      const set = plantSet(planet), altF = Math.max(0, s.h - planet.seaLevel) / Math.max(1, line - planet.seaLevel);
      let tot = 0; const w = set.map(k => { const S = SPECIES[k]; const v = Math.exp(-((moist - S.moist) ** 2) / 0.08 - ((altF - S.alt) ** 2) / 0.12) + 0.02; tot += v; return v; });
      let q = r(4) * tot; sp = set[set.length - 1];
      for (let i = 0; i < set.length; i++) { q -= w[i]; if (q < 0) { sp = set[i]; break; } }
    }
    else if (roll < pTree + 0.5 * L.fern * flat * alpine) sp = 'fern';                       // undergrowth: ferns where the woods are, and damp
    else if (roll < pTree + pShrub * flat * smoothstep(1, 4, above) * (0.4 + alpine)) sp = 'shrub';
    if (!sp) continue;
    const S = SPECIES[sp], size = (S.h[0] + (S.h[1] - S.h[0]) * r(5) ** 1.5) * (S.tree ? 1 + 0.65 * deep : 1);    // (old woods grow big)
    out.push({ sp, x, y: s.h, z, size, rot: r(6) * Math.PI * 2, tint: r(7), solid: S.solid, dry: +(1 - lush).toFixed(2) });
  }
  const fl = felledOf(planet); if (fl.size) for (const p of out) { const a = fl.get(fellKey(p)); if (a !== undefined) p.felled = { a }; }
  cache.set(ck, out);
  if (cache.size > 4000) cache.delete(cache.keys().next().value);
  return out;
}

// Plants within radius R of (x, z): calls fn(plant) for each.
const onSite = (planet, x, z) => { let on = false; sitesNear(planet, x, z, 140, S => { if (Math.hypot(S.x - x, S.z - z) < S.clear) on = true; }); return on; };
export function floraNear(planet, x, z, R, fn) {
  const t0 = Math.floor((x - R) / TILE), t1 = Math.floor((x + R) / TILE), u0 = Math.floor((z - R) / TILE), u1 = Math.floor((z + R) / TILE);
  for (let ti = t0; ti <= t1; ti++) for (let tj = u0; tj <= u1; tj++) for (const p of floraTile(planet, ti, tj)) if ((p.x - x) ** 2 + (p.z - z) ** 2 <= R * R) fn(p);
}

// Grass clumps: much denser than plants, only ever needed near the player. One candidate
// per GCELL m; kept where the ground is green enough and flat, off towns and roads.
// → Float32Array of [x, y, z, size, lush] per clump.
export const GCELL = 0.65, GTILE = 26;
const gcache = new Map();
export function grassTile(planet, ti, tj) {
  const ck = (planet.frontier || 0) + '|' + planet.seed.join(':') + '|g' + ti + ',' + tj;
  if (gcache.has(ck)) return gcache.get(ck);
  const n = GTILE / GCELL, seed = planet.seed[1] ^ 0x6a55, out = [], LG = gridTraits(planet, ti * GTILE, tj * GTILE, GTILE, 2);
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    const ci = ti * n + a, cj = tj * n + b, r = k => hashInts(seed, [ci, cj, k]) / 4294967296;
    const x = (ci + r(1)) * GCELL, z = (cj + r(2)) * GCELL;
    const s = surfaceAt(planet, x, z);
    if (s.town > 0.01 || s.road > 0.01 || s.h < planet.seaLevel + 1.5 || s.h > treeLine(planet,regionAt(planet,x,z)) + 150) continue;
    const moist = moisture(planet, x, z), lush = smoothstep(0.2, 0.75, moist);
    if (r(3) > (0.25 + 0.7 * lush) * LG(x, z, 'grass')) continue;
    out.push(x, s.h, z, 0.35 + 0.55 * r(4) * (0.5 + lush), lush);
  }
  const arr = new Float32Array(out);
  gcache.set(ck, arr);
  if (gcache.size > 3000) gcache.delete(gcache.keys().next().value);
  return arr;
}
