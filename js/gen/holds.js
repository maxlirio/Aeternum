// Handholds: what a climber can actually hold on a wall. Logical data, read by the climber
// (player/climber.js) and drawn by whatever draws walls; the mesh never decides anything.
//
// A Face is one flat side of a building in world space:
//   { key, o:[x, z] (world, at a = 0), t:[x, z] (unit, along the wall), n:[x, z] (unit, outward),
//     w (length), y0, y1 (absolute), rows:[{ y, kind, win? , spans? }], next(), prev() }
// A hold is a point on a row: { p:[x, y, z], n:[x, z], a, kind, face }.
// Rows come from the facade itself: string courses at the window sills and lintels, floor
// bands, the parapet at the top, and where a storey leaves too long a blank stretch, rails. Glass curtain walls
// and round towers have nothing to hold.
import { STYLES, blocksNear, CURB } from './city.js';
import { sitesNear } from './outposts.js';
import { towerOf } from './towers.js';
import { formLip, formLipOut } from './formshape.js';

export { MAX_GAP };
export const STEP_A = 0.45;       // spacing of holds along a row (m)
const MAX_GAP = 0.45;             // no blank stretch of wall taller than this: the feet three or four holds under the hands (1.2–1.6 m, a body hanging long off its arms, not squatting on its feet) and the next hold still in reach
const SHOP = 5.2;                 // the ground-floor band of a city facade (matches the shader)

const fill = rows => {            // rails through any stretch too tall to reach across. A sill or a lintel is only under or over its window, so it
  rows.sort((p, q) => p.y - q.y);  // doesn't close a gap across the rest of the wall: the stretch is measured between rows that run the whole way.
  const partial = r => !!r.spans || (!!r.win && (r.kind === 'sill' || r.kind === 'head')), full = rows.filter(r => !partial(r)), out = rows.slice();
  for (let i = 0; i + 1 < full.length; i++) {
    const a = full[i], b = full[i + 1], gap = b.y - a.y, n = Math.ceil(gap / MAX_GAP);
    for (let k = 1; k < n; k++) { const y = a.y + gap * k / n, near = rows.find(r => partial(r) && Math.abs(r.y - y) < 0.14);
      if (!near) { out.push({ y, kind: 'rail' }); continue; }
      // where a rail would meet a sill or a lintel, that course runs the whole width instead (a continuous lintel course; on a plain wall, a steel rail at the window heads)
      if (near.spans) { near.kind = 'rail'; delete near.spans; } else delete near.win; }
  }
  out.sort((p, q) => p.y - q.y);
  const kept = []; for (const r of out) { const prev = [...kept].reverse().find(q => !partial(q)); if (!prev || r.y - prev.y > 0.12 || r.kind === 'top' || partial(r)) kept.push(r); }
  return kept;
};

// ---- the city
// The rows of a city facade, in metres above the city ground. The pattern is the shader's:
// a ground-floor band, then storeys of b.floor with a window of winY centred at .55 of it.
function cityRows(b, y0, y1) {
  const st = STYLES[b.style], winX = st[3], winY = st[4], rows = [];
  if (y0 < SHOP) { for (const y of [0.57, 3.8]) if (y > y0 + 0.2 && y < y1 - 0.2) rows.push({ y, kind: 'shop' }); if (SHOP < y1 - 0.2 && SHOP > y0 + 0.2) rows.push({ y: SHOP, kind: 'band' }); }
  for (let k = Math.max(0, Math.floor((y0 - SHOP) / b.floor)); ; k++) {
    const base = SHOP + k * b.floor; if (base > y1) break;
    const sill = base + (0.55 - winY / 2) * b.floor, head = base + (0.55 + winY / 2) * b.floor, band = base + b.floor;
    const win = { bay: b.bay, frac: winX };
    if (winY > 0.05) {
      if (sill > y0 + 0.2 && sill < y1 - 0.2) rows.push({ y: sill, kind: 'sill', win });
      if (head > y0 + 0.2 && head < y1 - 0.2) rows.push({ y: head, kind: 'head', win });
    }
    if (band > y0 + 0.2 && band < y1 - 0.2) rows.push({ y: band, kind: 'band' });
  }
  rows.push({ y: y1, kind: 'top' });
  return fill([{ y: y0, kind: 'ground' }, ...rows]);
}
// Where drainpipes run down a wall: usually one near a corner (set back 1.5 m: the arris is the way up, and a pipe there is in the climber's way), and on a long wall others between the window bays. By the wall's own numbers.
function pipesOf(f, bay, clear = []) {
  let h = 0; for (const ch of f.key) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  const out = [], r = k => ((h ^ Math.imul(k + 1, 2654435761)) >>> 0) % 1000 / 1000;
  if (f.w < 5) return out;
  const free = q => !clear.some(([p0, p1]) => q > p0 - 0.25 && q < p1 + 0.25);    // (a pipe doesn't cross a window or a door)
  if (r(0) < 0.85) { const e = r(1) < 0.5 ? 1.5 : f.w - 1.5; if (free(e)) out.push(e); }
  const b = bay > 1 ? bay : 4.5, gap = 6 + r(2) * 2; for (let a = gap; a < f.w - 3; a += gap) { const q = Math.round(a / b) * b;   // (the first always: there's something to leap to from the corner)
      let spot = q; if (!free(spot)) { spot = null; for (const d of [0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4]) if (free(q + d)) { spot = q + d; break; } } if (spot != null && spot > 2 && spot < f.w - 2 && !out.includes(spot) && (a === gap || r(3 + out.length) < 0.62)) out.push(spot); }
  return out;
}
const SIDES = [   // the four sides of a tier in the order you meet them going round (a increasing)
  (r) => ({ o: [r[2], r[1]], t: [0, 1], n: [1, 0], w: r[3] - r[1] }),
  (r) => ({ o: [r[2], r[3]], t: [-1, 0], n: [0, 1], w: r[2] - r[0] }),
  (r) => ({ o: [r[0], r[3]], t: [0, -1], n: [-1, 0], w: r[3] - r[1] }),
  (r) => ({ o: [r[0], r[1]], t: [1, 0], n: [0, -1], w: r[2] - r[0] }),
];
export const climbableStyle = style => !!STYLES[style]?.[5];
// One object per face, so a hold's face can be compared (and rows aren't rebuilt per query).
function memo(world, key, make) {
  const m = world.faces || (world.faces = new Map());
  let f = m.get(key); if (f) return f;
  if (m.size > 600) m.clear();
  f = make(); m.set(key, f); return f;
}
const cityFace = (world, b, ti, side) => memo(world, `c:${b.id}:${ti}:${side}`, () => makeCityFace(world, b, ti, side));
function makeCityFace(world, b, ti, side) {
  const c = world.city, base = c.h + CURB, t = b.tiers[ti], S = SIDES[side](t.r);
  // a tier flush with the one above it is one wall: keep going up it
  let top = t.y1;
  for (let k = ti + 1; k < b.tiers.length; k++) {
    const q = b.tiers[k], Q = SIDES[side](q.r);
    if (q.shape || Math.abs(Q.o[0] * S.n[0] + Q.o[1] * S.n[1] - (S.o[0] * S.n[0] + S.o[1] * S.n[1])) > 0.01 || Math.abs(q.y0 - top) > 0.01) break;
    top = q.y1;
  }
  const w = (a, e) => [a * c.cos - e * c.sin, a * c.sin + e * c.cos];
  const [ox, oz] = c.toWorld(S.o[0], S.o[1]);
  const f = { key: `c:${b.id}:${ti}:${side}`, o: [ox, oz], t: w(...S.t), n: w(...S.n), w: S.w, y0: base + t.y0, y1: base + top, b,
    rows: cityRows(b, t.y0, top).map(r => ({ ...r, y: base + r.y })), label: b.label };
  f.pipes = pipesOf(f, b.bay);
  f.next = () => cityFace(world, b, ti, (side + 1) % 4);
  f.prev = () => cityFace(world, b, ti, (side + 3) % 4);
  return f;
}
function cityFaces(world, x, y, z, r, fn) {
  const c = world.city;
  if (Math.abs(x - c.cx) > c.R + 300 || Math.abs(z - c.cz) > c.R + 300) return;
  const [u, v] = c.toLocal(x, z), base = c.h + CURB;
  blocksNear(c, u, v, r + 1, B => { for (const b of B.buildings) {
    if (!climbableStyle(b.style)) continue;
    b.tiers.forEach((t, ti) => {
      if (t.shape || y < base + t.y0 - r || y > base + t.y1 + r) return;
      if (u < t.r[0] - r || u > t.r[2] + r || v < t.r[1] - r || v > t.r[3] + r) return;
      for (let s = 0; s < 4; s++) fn(cityFace(world, b, ti, s));
    });
  } });
}

// ---- town buildings: the real windows and storey bands of the plan
const townFace = (world, b, side) => memo(world, `t:${b.key}:${side}`, () => makeTownFace(world, b, side));
function makeTownFace(world, b, side) {
  const s = world.townOf(b), plan = world.colliders(b).plan, { w, d, F, H } = plan, base = world.baseOf(b);
  const toW = (lx, lz) => s.toWorld(b.O[0] + b.ex[0] * lx + b.ez[0] * lz, b.O[1] + b.ex[1] * lx + b.ez[1] * lz);
  const dir = (lx, lz) => { const [a, e] = toW(lx, lz), [a0, e0] = toW(0, 0); return [a - a0, e - e0]; };
  const def = [
    { sd: 'right', o: [w, 0], t: [0, 1], n: [1, 0], L: d },
    { sd: 'back', o: [w, d], t: [-1, 0], n: [0, 1], L: w },
    { sd: 'left', o: [0, d], t: [0, -1], n: [-1, 0], L: d },
    { sd: 'front', o: [0, 0], t: [1, 0], n: [0, -1], L: w },
  ][side];
  const rows = [{ y: 0, kind: 'ground' }];
  const lat = def.t[0] !== 0 ? (v) => (def.t[0] > 0 ? v : w - v) : (v) => (def.t[1] > 0 ? v : d - v);   // wall coordinate → a
  for (let k = 0; k < F; k++) {
    if (k) rows.push({ y: k * H, kind: 'band' });
    const spans = new Map();
    for (const wl of plan.walls) if (wl.exterior && wl.side === def.sd && wl.k === k) for (const o of wl.openings) if (o.kind === 'window') {
      for (const [key, y] of [['sill', o.y0], ['head', o.y1]]) (spans.get(key + y) || spans.set(key + y, { y, kind: key, spans: [] }).get(key + y)).spans.push([Math.min(lat(o.a), lat(o.b)), Math.max(lat(o.a), lat(o.b))]);
    }
    rows.push(...spans.values());
  }
  const fd = world.formDef?.(b), lip = fd ? formLip(fd.F) : 0.7;     // (a building with a form has no parapet: its coping, and the form on it)
  rows.push({ y: F * H + lip, kind: 'top' });    // the parapet
  const f = { key: `t:${b.key}:${side}`, o: toW(...def.o), t: dir(...def.t), n: dir(...def.n), w: def.L, y0: base, y1: base + F * H + lip, town: b, formed: !!fd, topOut: fd ? formLipOut(fd.F) : 0, label: b.owner,
    rows: fill(rows).map(r => ({ ...r, y: base + r.y })) };
  { const clear = []; f.openings = []; for (const wl of plan.walls) if (wl.exterior && wl.side === def.sd) for (const o of wl.openings) { const a0 = Math.min(lat(o.a), lat(o.b)), a1 = Math.max(lat(o.a), lat(o.b)); clear.push([a0, a1]); f.openings.push({ a0, a1, y0: base + wl.k * H + o.y0, y1: base + wl.k * H + o.y1, door: o.kind !== 'window' }); } f.pipes = pipesOf(f, 0, clear); }
  f.next = () => townFace(world, b, (side + 1) % 4);
  f.prev = () => townFace(world, b, (side + 3) % 4);
  return f;
}
function townFaces(world, x, y, z, r, fn) {
  for (const b of world.near(x, z)) {
    if (b.city && !b.vesper || b.type === 'ship' || b.type === 'ring') continue;      // (the Vesper's street buildings are climbed like a town's; a ring's own shell isn't a wall)
    const [lx, lz] = world.toB(b, x, z);
    if (!world.inside(b, lx, lz, r)) continue;
    const plan = world.colliders(b).plan, base = world.baseOf(b);
    if (y < base - r || y > base + plan.F * plan.H + 0.7 + r) continue;
    for (let s = 0; s < 4; s++) fn(townFace(world, b, s));
  }
}

// ---- steelwork in the country: a face per side of the frame, drawing in as it rises
const towerFace = (world, it, T, side) => memo(world, `m:${it.k}:${it.x}:${it.z}:${side}`, () => {
  const b = T.b, c = Math.cos(it.rot || 0), s = Math.sin(it.rot || 0), w = (x, z) => [x * c + z * s, -x * s + z * c], at = (x, z) => { const [a, e] = w(x, z); return [it.x + a, it.z + e]; };
  const def = [{ o: [b, -b], t: [0, 1], n: [1, 0] }, { o: [b, b], t: [-1, 0], n: [0, 1] }, { o: [-b, b], t: [0, -1], n: [-1, 0] }, { o: [-b, -b], t: [1, 0], n: [0, -1] }][side];
  const rows = [{ y: it.y, kind: 'ground' }]; for (let y = T.step; y < T.h - 0.2; y += T.step) rows.push({ y: it.y + y, kind: 'rail' }); rows.push({ y: it.y + T.h, kind: 'top' });
  const f = { key: `m:${it.k}:${it.x}:${it.z}:${side}`, o: at(...def.o), t: w(...def.t), n: w(...def.n), w: 2 * b, y0: it.y, y1: it.y + T.h, rows, tower: true, taper: (b - T.t) / T.h, label: 'the tower' };
  f.next = () => towerFace(world, it, T, (side + 1) % 4); f.prev = () => towerFace(world, it, T, (side + 3) % 4);
  return f;
});
// Steelwork on the city's roofs and yards: same frames, on props.
const CITY_STEEL = /^(antenna|aerial|antennacluster|watertower|crane)$/;
function cityTowerFaces(world, x, y, z, r, fn) {
  const c = world.city; if (!c || Math.abs(x - c.cx) > c.R + 200 || Math.abs(z - c.cz) > c.R + 200) return;
  const [u, v] = c.toLocal(x, z), base = c.h + CURB;
  blocksNear(c, u, v, r + 8, B => { for (const p of B.props) { if (!CITY_STEEL.test(p.k) || Math.abs(p.u - u) > r + 5 || Math.abs(p.v - v) > r + 5) continue; const [wx, wz] = c.toWorld(p.u, p.v), wy = base + p.y, T = towerOf(world.planet, p); if (!T || y < wy - r || y > wy + T.h * (p.s || 1) + r) continue; const S = p.s || 1, it = p._it || (p._it = { k: p.k, x: wx, y: wy, z: wz, rot: p.rot || 0 }), TT = p._T || (p._T = S === 1 ? T : { ...T, h: T.h * S, b: T.b * S, t: T.t * S, step: T.step * S }); for (let q = 0; q < 4; q++) fn(towerFace(world, it, TT, q)); } });
}
function towerFaces(world, x, y, z, r, fn) {
  if (world.flora === false || !world.planet) return;
  cityTowerFaces(world, x, y, z, r, fn);
  sitesNear(world.planet, x, z, r + 8, S => { if (Math.abs(S.x - x) > S.clear + 80 || Math.abs(S.z - z) > S.clear + 80) return; for (const it of S.items) {
    if (Math.abs(it.x - x) > r + 5 || Math.abs(it.z - z) > r + 5) continue;
    const T = towerOf(world.planet, it); if (!T || y < it.y - r || y > it.y + T.h + r) continue;
    for (let q = 0; q < 4; q++) fn(towerFace(world, it, T, q));
  } });
}

// ---- reading faces
const insetAt = (f, y) => f.taper && y != null ? f.taper * Math.max(0, y - f.y0) : 0;
export const aOf = (f, x, z) => (x - f.o[0]) * f.t[0] + (z - f.o[1]) * f.t[1];
export const outOf = (f, x, z, y = null) => (x - f.o[0]) * f.n[0] + (z - f.o[1]) * f.n[1] + insetAt(f, y);
export const pointOn = (f, a, y, out = 0) => [f.o[0] + f.t[0] * a + f.n[0] * out, y, f.o[1] + f.t[1] * a + f.n[1] * out];

// The face you'd grab from (x, y, z) looking along (fx, fz): within `reach`, in front of you.
export function faceAhead(world, x, y, z, fx, fz, reach = 1.0) {
  let best = null, bd = Infinity;
  const test = f => {
    const out = outOf(f, x, z), a = aOf(f, x, z);
    if (out < -0.05 || out > reach || a < -0.1 || a > f.w + 0.1) return;
    if (f.n[0] * fx + f.n[1] * fz > -0.35) return;       // you have to be facing it
    if (out < bd) { bd = out; best = f; }
  };
  cityFaces(world, x, y + 1, z, reach, test);
  townFaces(world, x, y + 1, z, reach, test);
  towerFaces(world, x, y + 1, z, reach, test);
  return best;
}
// The wall under the edge you're standing near, on a roof, looking out over it. (Glass and round
// towers have no holds at the top either.)
export function faceBelowEdge(world, x, y, z, fx, fz, reach = 1.4) {
  let best = null, bd = Infinity;
  const test = f => {
    const out = outOf(f, x, z), a = aOf(f, x, z);
    if (out > 0.05 || out < -reach || a < 0.2 || a > f.w - 0.2 || Math.abs(f.y1 - y) > 0.9) return;
    if (f.n[0] * fx + f.n[1] * fz < 0.35) return;
    if (-out < bd) { bd = -out; best = f; }
  };
  cityFaces(world, x, y - 0.5, z, reach, test);
  townFaces(world, x, y - 0.5, z, reach, test);
  return best;
}
// Every climbable wall within r of a point (for what's drawn on them, and for leaping between buildings).
// Country buildings beyond walk-in range: the same walls and pipes they'll have when you get there.
const siteRecs = new WeakMap(); let makeRec = null; export const setSiteRec = f => { makeRec = f; };
export function siteFacesNear(world, x, z, R, fn, budget = 2) {
  if (!world.planet || !makeRec) return true; let done = true;
  sitesNear(world.planet, x, z, R + 10, S => { if (Math.abs(S.x - x) > S.clear + R + 20 || Math.abs(S.z - z) > S.clear + R + 20) return; S.items.forEach((it, i) => { if (!/^gb_(?!step)/.test(it.k) || it.live || Math.hypot(it.x - x, it.z - z) > R) return; let rec = siteRecs.get(it); if (!rec) { if (budget-- <= 0) { done = false; return; } rec = makeRec(world.planet, world.s, S, it, i); siteRecs.set(it, rec); } for (let q = 0; q < 4; q++) fn(townFace(world, rec, q)); }); });
  return done;
}
export function facesNear(world, x, y, z, r, fn) { cityFaces(world, x, y, z, r, fn); townFaces(world, x, y, z, r, fn); towerFaces(world, x, y, z, r, fn); }
// Is there a wall here at all, too smooth to climb? (For telling the player why not.)
export function smoothAhead(world, x, y, z, fx, fz) {
  const q = 0.9; return world.solidAt(x + fx * q, y + 1.2, z + fz * q, 0.05);
}

// Where along a row there's something to hold: under and over each window for a sill or a lintel (a town's from its plan, a
// city facade's from its bays), all along it for a band, a rail or a parapet. → [[a0, a1]…] or null (all of it).
export function rowSpans(f, row, all = false) {
  if (row.kind === 'rail' && f.openings?.length) {      // a rail on a town wall stops at each door it would cross (across a window it's the window's transom bar; all: the stone course, which stops at windows too)
    const cut = f.openings.filter(o => (all || o.door) && row.y > o.y0 - 0.08 && row.y < o.y1 + 0.08).map(o => [o.a0 - 0.1, o.a1 + 0.1]).sort((p, q) => p[0] - q[0]); if (!cut.length) return null;
    const out = []; let a = 0.05; for (const [c0, c1] of cut) { if (c0 - a > 0.3) out.push([a, c0]); a = Math.max(a, c1); } if (f.w - 0.05 - a > 0.3) out.push([a, f.w - 0.05]); return out;
  }
  if (row.spans) return row.spans.map(([a, b]) => [a - (row.kind === 'head' ? 0.12 : 0.05), b + (row.kind === 'head' ? 0.12 : 0.05)]);
  if ((row.kind === 'sill' || row.kind === 'head') && row.win?.bay > 0.5 && f.b) {
    const out = [], B = row.win.bay, W = B * row.win.frac, n = Math.floor(f.w / B);
    for (let i = 0; i < n; i++) { const c = (i + 0.5) * B + (f.w - n * B) / 2; out.push([c - W / 2 - 0.06, c + W / 2 + 0.06]); }
    return out;
  }
  return null;
}
// The holds on a face in a box round (a, y). Each is clear of whatever else stands there. A corner is a hold all the way up:
// a building's arris or a tower's leg is something to wrap your hands round, row or no row.
export const CORNER_STEP = 0.45;
// Walls are climbed at their corners only: the open face between them has nothing a hand can take (no sills, rails or pipes),
// only the arris itself, the parapet's top beside it to pull over, and the ground. CORNER_BAND: how far in from an edge the top still counts.
export const CORNER_BAND = 0.95;
export function holdsNear(world, f, a, y, ra, ry, fn) {
  for (const row of f.rows) {
    if (row.y < y - ry || row.y > y + ry) continue;
    if (row.kind !== 'top' && row.kind !== 'ground') continue;
    const ins = insetAt(f, row.y), a0 = Math.max(0.12 + ins, a - ra), a1 = Math.min(f.w - 0.12 - ins, a + ra);
    const at = []; for (let k = Math.ceil(a0 / STEP_A); k * STEP_A <= a1; k++) at.push(k * STEP_A);
    if (a0 <= 0.15 + ins) at.unshift(0.15 + ins);                     // ...and right up to the corners, to reach round them
    if (a1 >= f.w - 0.15 - ins) at.push(f.w - 0.15 - ins);
    const sp = rowSpans(f, row);
    for (const h of at) {
      if (sp && !sp.some(([s0, s1]) => h >= s0 + 0.07 && h <= s1 - 0.07)) continue;      // (a sill is only under its window)
      if (row.kind === 'top' && h > CORNER_BAND + ins && h < f.w - CORNER_BAND - ins) continue;      // (the top is reached only from the corner)
      const p = pointOn(f, h, row.y, row.kind === 'top' ? (f.topOut || 0) - ins : -ins), n = f.n;
      if (!f.tower && row.kind !== 'top' && row.kind !== 'ground') { if (world.solidAt(p[0] + n[0] * 0.32, row.y + 0.15, p[2] + n[1] * 0.32, 0.05)) continue; }   // someone else's wall is in the way
      fn({ p, n, a: h, y: row.y, kind: row.kind, face: f });
    }
  }
  // (drainpipes are drawn, but not climbed: walls go up by their corners)
  // the corners themselves
  const y0 = Math.max(f.y0 + 0.4, y - ry), y1 = Math.min(f.y1 - 0.15, y + ry);
  for (let k = Math.ceil((y0 - f.y0) / CORNER_STEP); f.y0 + k * CORNER_STEP <= y1; k++) {
    const hy = f.y0 + k * CORNER_STEP, ins = insetAt(f, hy);
    for (const h of [ins + 0.05, f.w - ins - 0.05]) {
      if (Math.abs(h - a) > ra) continue;
      const p = pointOn(f, h, hy, -ins), n = f.n;
      if (!f.tower && !(f.formed && hy > f.y1 - 0.5) && world.solidAt(p[0] + n[0] * 0.32, hy + 0.15, p[2] + n[1] * 0.32, 0.05)) continue;      // (under its own coping isn't in anyone's way)
      fn({ p, n, a: h, y: hy, kind: 'corner', face: f });
    }
    // beside the arris, a foot pressed flat on the wall (a smear: nothing a hand can take, but a climber on an arete keeps the far foot there,
    // the near one on the edge, the body on the one face with the edge at its shoulder)
    if (f.tower || f.w < 2 * SMEAR_IN + 0.6) continue;
    for (const h of [ins + SMEAR_IN, f.w - ins - SMEAR_IN]) {
      if (Math.abs(h - a) > ra) continue;
      const p = pointOn(f, h, hy, -ins), n = f.n;
      if (world.solidAt(p[0] + n[0] * 0.32, hy + 0.15, p[2] + n[1] * 0.32, 0.05)) continue;
      fn({ p, n, a: h, y: hy, kind: 'smear', face: f, foot: true });
    }
  }
}
export const SMEAR_IN = 0.5;
