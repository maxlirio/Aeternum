// The final ground surface: raw terrain graded by settlements (a flat town plateau
// with a natural falloff, and out-of-town roads cut/filled to a grade-limited profile).
// Everything that needs "the ground" — terrain meshes, collision, building pads —
// uses this one function, so they can never disagree.
import { rawHeight, weathering } from './terrain.js';
import { pavementAt } from './pavement.js';
import { settlementNear } from './settlement.js';
import { outRoutes, nearRoute } from './highways.js';
import { linksAt } from './network.js';
import { lerp, smoothstep } from '../core/noise.js';
import { getCity, cityWeight, CURB } from './city.js';
import { carve, riverAt, WATERWAYS_VERSION } from './rivers.js';
import { padAt } from './outposts.js';

const NO_LINKS = [];
const roadsAt = (planet, x, z) => { const s = settlementNear(planet, x, z), links = linksAt(planet, x, z); return s ? outRoutes(planet, s).concat(links) : links; };
import { plateauWeight, clearance } from './grading.js';
export { plateauWeight };

// The ground with everything but the graded sites. (What chooses those sites has to read this: it can't read itself.)
// step: how far apart the caller's samples are, so a coarse tile doesn't sample gullies it can't hold (it would alias into teeth).
export function bareSurfaceAt(planet, x, z, far = false, step = 0) {
  const raw0 = rawHeight(planet, x, z), cut = weathering(planet, x, z, raw0, step), K = carve(planet, x, z, raw0), wet = K.wet, near = K.river ? smoothstep(K.river.hw + 8, K.river.hw + 130, K.river.d) : 1, raw = K.h + cut * near;
  const c = getCity(planet), cw = cityWeight(c, x, z);
  if (cw > 0) return { h: lerp(raw, c.h, cw), town: cw, road: 0, city: cw };     // the megacity stands on one graded level
  const s = settlementNear(planet, x, z), links = far ? NO_LINKS : linksAt(planet, x, z);     // (a distant tile's samples are further apart than a road is wide)
  // Distance above and away from fresh water. Reuse the river query
  // used to carve this point, including on a dry bank well above the bed.
  const bank = K.river ? (1 - smoothstep(3, 66, K.river.d - K.river.hw))
    * (1 - smoothstep(2, 11, Math.abs(raw - K.river.y))) : 0;
  if (!s && !links.length) return { h: raw, town: 0, road: 0, wet, bank };
  let wp = 0, town = 0;
  if (s) {
    const [u,v] = s.toLocal(x,z);
    wp = plateauWeight(s,u,v);
    // Grass and trees return much sooner than the end of the earthworks.
    town = s.contours && wp ? 1 - smoothstep(2, 12, clearance(s,u,v)) : wp;
  }
  let h = wp > 0 ? lerp(raw, s.h, wp) : raw;
  let road = 0, roadW = 0, deck = 0;
  // two roads running close share the ground between them, so neither leaves a step where the other starts
  let sumW = 0, sumH = 0, sumL = 0, top = 0;
  for (const r of s ? (links.length ? outRoutes(planet, s).concat(links) : outRoutes(planet, s)) : links) {
    const q = nearRoute(r, x, z); if (!q || q.d > r.w / 2 + 16) continue;
    const hw = r.w / 2, endFade = r.link || r.joined ? 1 : 1 - smoothstep(r.pts.length - 12, r.pts.length - 2, q.i + q.f);   // the cut eases out at the far end
    let w = (1 - smoothstep(hw + 3, hw + 18, q.d)) * endFade; if (w <= 0) continue;
    // A road running beside the channel can have a broad graded shoulder.
    // Keep the pavement, but taper the shoulder before it fills the fairway.
    if (planet.frontier >= WATERWAYS_VERSION && K.river && q.d > hw+1) {
      w *= 1 - smoothstep(hw+1, hw+5, q.d) * (1-smoothstep(.65,1.17,K.river.d/K.river.hw));
    }
    // on a bridge the ground stays where the river left it: the road's up on the deck
    if (r.bridges?.length) { const qi = q.i + q.f; let gap = 0; for (const B of r.bridges) if (qi > B.i0 - 1 && qi < B.i1 + 1) { gap = Math.max(gap, Math.min(1, Math.min(qi - (B.i0 - 1), (B.i1 + 1) - qi))); } if (gap > 0) { w *= 1 - gap; deck = 1; if (gap > 0.6) continue; } }
    const near = 1 / (1e-3 + q.d ** 4);      // (each road rules its own centreline: two passing at different heights mustn't average into a ramp)
    sumW += near; sumH += near * q.h; top = Math.max(top, w);
    road = Math.max(road, (1 - smoothstep(hw, hw + 1.5, q.d)) * (endFade > 0.5 ? 1 : 0));
  }
  if (sumW > 0) { h = lerp(h, sumH / sumW, top); roadW = top; }      // (the profile already starts flat at the plateau)
  return { h, town, road, wet, roadW, deck, bank };
}

// Returns { h, town } — town ∈ [0,1] is how much the ground is graded/compacted. An airfield or a
// factory yard is levelled, easing back into the land around it; a road keeps its own grade through it.
export function surfaceAt(planet, x, z, far = false, step = 0) {
  const b = bareSurfaceAt(planet, x, z, far, step), pad = padAt(planet, x, z);
  if (pad) {
    b.h = lerp(b.h, pad.h, pad.w * (1 - (b.roadW || 0)));
    b.pad = pad.w;
  }
  // Keep the terrain beneath intact paving. The asphalt is drawn separately.
  if (planet.craters?.length && b.city !== 1) {
    const cut = craterAt(planet, x, z);
    if (cut && !(b.town && streetAt(planet,x,z) !== null)) b.h -= cut * (1-(b.road || 0));
  }
  // where a great ship has come down (gen/hulk.js bedsOf; part of the save, like craters): the earth before its dock is ploughed level with the dock's
  // floor, and under its decks the ground it drove through is gone (low: only ever lowered, along a line x,z → x2,z2)
  if (planet.beds?.length) for (const B of planet.beds) { const w = bedW(B, x, z); if (w > 0) b.h = B.low ? Math.min(b.h, lerp(b.h, B.h, w)) : lerp(b.h, B.h, w); }
  return b;
}
// Craters blown in the ground (sim/fleetwar.js, main.js): part of the save, laid over what's generated like a felled tree.
// A bowl with a raised, broken rim; the ground thrown out round it.
export function craterAt(planet, x, z) {
  let d = 0;
  for (const C of planet.craters) {
    const dx = x - C.x, dz = z - C.z;
    if (Math.abs(dx) > 1.6 * C.r || Math.abs(dz) > 1.6 * C.r) continue;
    const r = Math.hypot(dx, dz) / C.r; if (r >= 1.6) continue; const v = r < 1 ? C.d * (1 - r * r) - C.d * 0.18 * r ** 4 : -C.d * 0.18 * ((1.6 - r) / 0.6) ** 2; if (Math.abs(v) > Math.abs(d)) d = v; }
  return d;
}

// The top of a bridge at (x, z), if there is one there: { h } or null. Only ever looked up where there's a river.
export function deckAt(planet, x, z) {
  const K = riverAt(planet, x, z); if (!K) return null;
  for (const r of roadsAt(planet, x, z)) { if (!r.bridges?.length) continue; const q = nearRoute(r, x, z); if (!q || q.d > r.w / 2 + 0.7) continue; const qi = q.i + q.f; if (r.bridges.some(B => qi >= B.i0 - 1 && qi <= B.i1 + 1)) return q.h; }
  return null;
}
// A bridge's parapets hold you in: (x, z) moved back inside them if you've walked into one, else null.
export function railHold(planet, x, z, yFeet, reach) {
  const K = riverAt(planet, x, z); if (!K) return null;
  for (const r of roadsAt(planet, x, z)) { if (!r.bridges?.length) continue; const q = nearRoute(r, x, z); if (!q || q.d > r.w / 2 + 1.5) continue; const qi = q.i + q.f; if (!r.bridges.some(B => qi >= B.i0 - 1 && qi <= B.i1 + 1)) continue; if (yFeet > q.h + 0.6 || yFeet < q.h - 1.5) continue;
    const most = Math.max(0.2, r.w / 2 + 0.7 - 0.28 - reach); if (q.d <= most) return null; const a = r.pts[q.i], b = r.pts[Math.min(q.i + 1, r.pts.length - 1)], cx = a[0] + (b[0] - a[0]) * q.f, cz = a[1] + (b[1] - a[1]) * q.f, k = most / (q.d || 1); return [cx + (x - cx) * k, cz + (z - cz) * k]; }
  return null;
}
// Do this before the expensive geology and crater queries. A single street
// can be sampled thousands of times by soldiers, vehicles and visibility rays.
export function streetAt(planet,x,z) {
  const s=settlementNear(planet,x,z);
  if (!s || Math.abs(x-s.cx)>s.R+30 || Math.abs(z-s.cz)>s.R+30) return null;
  return pavementAt(s,...s.toLocal(x,z));
}
export const surfaceHeight = (planet, x, z) => streetAt(planet,x,z) ?? surfaceAt(planet, x, z).h;

// how much a wreck's bed has hold of the ground at (x, z): 0..1
function bedW(B, x, z) {
  let dx = x - B.x, dz = z - B.z; if (B.x2 !== undefined) { const ux = B.x2 - B.x, uz = B.z2 - B.z, t = Math.max(0, Math.min(1, (dx * ux + dz * uz) / (ux * ux + uz * uz))); dx -= ux * t; dz -= uz * t; }
  const d = Math.hypot(dx, dz); if (d >= B.r + B.e) return 0; const w = d < B.r ? 1 : 1 - (d - B.r) / B.e; return w * w * (3 - 2 * w);
}
// nothing grows or lies where one's come down: is (x, z) ground a wreck has taken?
export function cleared(planet, x, z) { if (planet.beds?.length) for (const B of planet.beds) if (bedW(B, x, z) > 0.02) return true; return false; }
