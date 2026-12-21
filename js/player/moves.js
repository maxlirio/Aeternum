// The body's own moves over what's in the way, as IK targets (the same pose a wall climb gives, player/climber.js pose(), put on the
// skeleton by player/limbik.js applyClimbPose), so the hands go where the stone or the wall really is and nothing passes through it:
//   mantlePose  — hands on the edge, a press up, the lead foot on, over and stand
//   vaultPose   — at a run: a hand planted on top, the hips swung over it with the legs tucked, down the far side still running
//   RockClimb   — up the side of a boulder too tall to pull yourself onto: hand over hand on the stone, then over its crown
// Pure: no three.js. Proportions are the ADVENTURER body's (climber.js BODY).
import { stays, spline, BODY } from './climber.js';
import { RAIL_WIDE, RAIL_UP } from '../gen/climb.js';
import { rockLocal, rockSurface, formOf } from '../gen/rocks.js';
import { sideAt, outAt } from '../gen/rockshape.js';

const LEG = BODY.thigh + BODY.shin, ARM = BODY.upperArm + BODY.foreArm;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const lerp3 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ease = f => f * f * (3 - 2 * f);
const seg = (f, a, b) => ease(clamp((f - a) / (b - a), 0, 1));
// keep a limb's end within its length of its joint
const within = (p, j, most) => { const d = sub(p, j), l = len(d); return l > most ? add(j, d, most / l) : p; };
// piecewise path through keys [[f, v], ...] (eased between)
const path = (K, f) => { let i = 0; while (i < K.length - 2 && f > K[i + 1][0]) i++; const [a, A] = K[i], [b, B] = K[i + 1], u = ease(clamp((f - a) / (b - a), 0, 1)); return A + (B - A) * u; };

function limb(p, n = null, grip = 0, hold = null) { return { p, n, grip, moving: false, kind: hold?.kind || null, hold }; }
function frame(n) { const f = [-n[0], 0, -n[2]], R = [n[2], 0, -n[0]]; return { f, R }; }     // (n: out of the face toward you; f: into it; R: your right)
function poseOf(state, pelvis, n, lean, limbs, lookAt) {
  const { f, R } = frame(n), up0 = [f[0] * lean, 1, f[2] * lean], ul = len(up0), up = up0.map(v => v / ul);
  const { lh, rh, lf, rf } = limbs;
  return { state, pelvis, right: R, up, forward: f, tilt: clamp((lh.p[1] - rh.p[1]) * 0.22, -0.3, 0.3), hipTilt: clamp((lf.p[1] - rf.p[1]) * 0.18, -0.25, 0.25), lookAt, limbs };
}
const shoulderOf = (pelvis, up, R, s) => add(add(pelvis, up, BODY.shoulderUp), R, s * BODY.shoulderOut);
const hipOf = (pelvis, R, s) => add(add(pelvis, [0, -BODY.hipDown, 0], 1), R, s * BODY.hipOut);
function holdAt(p, n, key) { return { p, n: [n[0], n[2]], kind: 'top', a: 0, face: { key, t: [n[2], -n[0]], w: 1 } }; }

// A mantle: m = { from (feet), to (feet, on top), E (the edge: on its lip, level with the top), n (out of the face, toward where you
// were), lead ('lf'|'rf') }. f 0..1 through it. → { pose, feet } (feet: where the controller's feet are, under the hips)
export function mantlePose(m, f) {
  const { n, E } = m, { f: F, R } = frame(n), top = E[1], rise = top - m.from[1];
  const out = P => (P[0] - E[0]) * n[0] + (P[2] - E[2]) * n[2], o0 = Math.max(0.3, out(m.from)), o1 = out(m.to);
  const side0 = (m.from[0] - E[0]) * R[0] + (m.from[2] - E[2]) * R[2], side1 = (m.to[0] - E[0]) * R[0] + (m.to[2] - E[2]) * R[2];
  // the hips: in to the face and down a little as the hands go on, pressed up to the edge, over it, and up to stand
  const hy = path([[0, m.from[1] + BODY.hipHeight], [0.22, m.from[1] + BODY.hipHeight - 0.1 * Math.min(1, rise)], [0.55, Math.max(m.from[1] + BODY.hipHeight - 0.1, top + 0.12)], [0.78, top + 0.62], [1, m.to[1] + BODY.hipHeight]], f);
  const ho = path([[0, o0], [0.22, Math.min(o0, 0.36)], [0.55, 0.3], [0.78, -0.12], [1, o1]], f), hs = side0 + (side1 - side0) * seg(f, 0.4, 1);
  const pelvis = [E[0] + n[0] * ho + R[0] * hs, hy, E[2] + n[2] * ho + R[2] * hs];
  const lean = 0.9 * Math.sin(Math.PI * clamp((f - 0.3) / 0.7, 0, 1)) ** 1.2, upv = (() => { const u = [F[0] * lean, 1, F[2] * lean], l = len(u); return u.map(v => v / l); })();
  // the hands: from the sides up onto the lip a shoulder apart, there while the body presses up over them, then away
  const hands = {};
  for (const [k, s, t0] of [['lh', -1, 0.6], ['rh', 1, 0.66]]) {
    const rest = m.start?.[k] || add(add(pelvis, R, s * 0.25), [0, 0.05, 0]), on = add(add(E, R, s * 0.24 + hs * 0.6), n, 0.02), up = [on[0], on[1] + 0.05, on[2]], turn = rise > 1.2 ? clamp(Math.abs(f - 0.4 - (s > 0 ? 0.05 : 0)) / 0.07, 0, 1) : 1, press = rise <= 1.2 || f > 0.4 + (s > 0 ? 0.05 : 0);      // (hung under it, hooked over; then turned over, one after the other, to press down on it)
    const g = seg(f, 0, 0.2), off = seg(f, t0, Math.min(1, t0 + 0.28));
    let p = off > 0 ? lerp3(up, add(add(pelvis, R, s * 0.22), [0, -0.05, 0]), off) : lerp3(rest, up, g);
    p = within(p, shoulderOf(pelvis, upv, R, s), ARM + BODY.palm);
    hands[k] = limb(p, n, off > 0 ? Math.max(0, 1 - off * 3) : g * turn, off < 0.33 && g > 0.6 ? { ...holdAt(on, n, 'm' + m.key), press } : null);
  }
  // the feet: walking up the face as the hips rise, the lead one onto the top, the other swung over after it
  const feet = {};
  for (const [k, s] of [['lf', -1], ['rf', 1]]) {
    const lead = k === m.lead, stand = add(add(m.to, R, s * 0.11), [0, BODY.ankle, 0]), base = m.start?.[k] || add(add(m.from, R, s * 0.11), [0, BODY.ankle, 0]);
    const pin = m.deep ? Math.min(0.25, m.deep * 0.6) : 0.25, drop = Math.max(0, top - m.to[1]), plant = [E[0] - n[0] * pin + R[0] * s * 0.12, top + BODY.ankle, E[2] - n[2] * pin + R[2] * s * 0.12];
    const t0 = lead ? 0.42 : 0.6, t1 = lead ? 0.62 : 0.86, u = seg(f, t0, t1);
    // before it goes over: on the face below the hips, smearing up it (out from it a little, never in)
    const onFace = [pelvis[0] + n[0] * Math.max(0.12, ho - 0.15) - n[0] * 0 + R[0] * s * 0.12, Math.max(m.from[1], Math.min(top - 0.25, pelvis[1] - LEG * 0.92)) + BODY.ankle, pelvis[2] + n[2] * Math.max(0.12, ho - 0.15) + R[2] * s * 0.12];
    const pre = lerp3(base, rise > 0.9 ? onFace : base, seg(f, lead ? 0.15 : 0.25, lead ? 0.42 : 0.6));
    const ao = drop > 0.1 ? -0.15 : 0.25, arcTop = [E[0] + n[0] * ao + R[0] * s * 0.13, top + 0.35 + drop * 1.6, E[2] + n[2] * ao + R[2] * s * 0.13];      // (a wall with a roof lower behind it: higher over, and down the far side)
    const bez = (a, c, b, v) => { const w = 1 - v; return [w * w * a[0] + 2 * w * v * c[0] + v * v * b[0], w * w * a[1] + 2 * w * v * c[1] + v * v * b[1], w * w * a[2] + 2 * w * v * c[2] + v * v * b[2]]; };
    let p = u > 0 ? bez(pre, arcTop, lead ? plant : stand, u) : pre;
    if (lead) { const w = seg(f, 0.84, 1); p = add(lerp3(p, stand, w), [0, 1, 0], Math.sin(w * Math.PI) * (0.02 + drop * 0.5)); }
    feet[k] = limb(within(p, hipOf(pelvis, R, s), LEG * 0.99)); if (u > 0) { feet[k].toe = add(add(feet[k].p, F, 0.14), [0, -0.045, 0]); feet[k].toeK = clamp((u - 0.75) * 4, 0, 1); }      // (flat where it's put down)
  }
  return { pose: poseOf('top', pelvis, n, lean, { ...hands, ...feet }, E), feet: [pelvis[0], pelvis[1] - BODY.hipHeight, pelvis[2]] };
}

// what a climb last showed: where each hand and foot was, for the move that follows it to start from
const shown = o => ({ lh: o.limbs.lh.p.slice(), rh: o.limbs.rh.p.slice(), lf: o.limbs.lf.p.slice(), rf: o.limbs.rf.p.slice() });
// the boot's toe on the face it's on (a foot's end is its ankle, OUT_F off the surface), flat out from it
const OUT_F = 0.2;
const toed = (L, n) => { L.toe = add(add(L.p, n, -0.125), [0, 0.045, 0]); L.toeK = 1; return L; };

// A vault: v = { from (feet), to (feet, the far side), E (the near edge, on its top), n (out of its near face), top, lead }.
export function vaultPose(v, f) {
  const { n, E, top } = v, { f: F, R } = frame(n), s0 = v.lead === 'lf' ? 1 : -1;      // (the legs go over on the side away from the planted hand)
  const P0 = [v.from[0], v.from[1] + BODY.hipHeight, v.from[2]], P1 = [v.to[0], v.to[1] + BODY.hipHeight, v.to[2]];
  const over = Math.max(top + 0.45, P0[1] - 0.05), y = f < 0.5 ? P0[1] + (over - P0[1]) * Math.sin(f / 0.5 * Math.PI / 2) : over + (P1[1] - over) * (1 - Math.cos((f - 0.5) / 0.5 * Math.PI / 2));
  const pelvis = [P0[0] + (P1[0] - P0[0]) * f, y, P0[2] + (P1[2] - P0[2]) * f];
  const lean = 0.6 * Math.sin(Math.PI * f);
  const upv = (() => { const u = [F[0] * lean, 1, F[2] * lean], l = len(u); return u.map(q => q / l); })();
  const hands = {};
  for (const [k, s] of [['lh', -1], ['rh', 1]]) {
    const planted = (s > 0) === (s0 < 0), on = add(add(E, R, s * 0.2), F, 0.18), rest = add(add(pelvis, R, s * 0.25), [0, 0.05, 0]);
    const g = planted ? seg(f, 0, 0.22) * (1 - seg(f, 0.62, 0.85)) : seg(f, 0.05, 0.25) * (1 - seg(f, 0.4, 0.6));
    const p = within(lerp3(rest, [on[0], top + 0.03, on[2]], g), shoulderOf(pelvis, upv, R, s), ARM + BODY.palm);
    hands[k] = limb(p, [0, 1, 0], g, g > 0.6 ? holdAt([on[0], top, on[2]], n, 'v' + v.key + k) : null);
  }
  const feet = {};
  for (const [k, s] of [['lf', -1], ['rf', 1]]) {
    // tucked up under the hips going over, swung off to the side away from the planted hand; over the top of it, always above it
    // (a lazy vault: the hips turned off to one side over the planted hand, both legs swung out the other way, nearly straight, the near one leading)
    const tuck = Math.sin(Math.PI * clamp((f - 0.08) / 0.8, 0, 1)), lead = (s > 0) === (s0 > 0), p0 = add(add([pelvis[0], pelvis[1] - LEG * (1 - 0.3 * tuck) + (lead ? 0.12 : 0) * tuck, pelvis[2]], R, s * 0.12 * (1 - tuck) + s0 * 0.62 * tuck), F, (lead ? 0.3 : 0.05) * tuck);
    const along = (p0[0] - E[0]) * F[0] + (p0[2] - E[2]) * F[2], ground = along < (v.depth ?? 0.6) / 2 ? v.from[1] : v.to[1];
    const over = along > -0.12 && along < (v.depth ?? 0.6) + 0.12, p = [p0[0], Math.max(ground + BODY.ankle, over ? top + 0.08 : -1e9, p0[1]), p0[2]];
    feet[k] = limb(within(p, hipOf(pelvis, R, s), LEG * 0.99));
  }
  return { pose: poseOf('top', pelvis, n, lean, { ...hands, ...feet }, add(E, F, 1.5)), feet: [pelvis[0], pelvis[1] - BODY.hipHeight, pelvis[2]] };
}

// ---- up a ladder: a hand and the foot across from it, then the other two, a rung apart. Where everything is follows from how high you are
// (y: your feet), so it's the same climb down backwards; every hand is round a rung and every boot on one, or on its way between two. The hands
// take a rung above the shoulder and are done with it at the chest, on long arms; the legs do the lifting, in a push a step. Above the last
// rung the hands go on up the rails.
// L: the ladder (gen/climb.js: its foot and head, the way you face on it); k: 0..1 how far onto it you are, from where you stood (from: your feet then)
export const RUNG = 0.3, RUNG_0 = 0.3;
const AIR = 0.37;      // how much of a stride a limb's off the ladder for (under half: between steps you've all four on)
const sillOf = L => L.head[1] - L.foot[1] + (L.par || 0), topRung = L => RUNG * Math.floor((sillOf(L) + 0.049 - RUNG_0) / RUNG + 1e-6) + RUNG_0;
export const ladderTop = L => L.foot[1] + topRung(L) - RUNG;      // your feet when you're as high as it goes: on the last two rungs, the rails in your hands
const ladderAt = L => { const n = [-Math.sin(L.facing), 0, -Math.cos(L.facing)], { f: F, R } = frame(n), foot = L.foot; return { n, F, R, at: (h, side, out) => [foot[0] + R[0] * side + n[0] * out, foot[1] + h, foot[2] + R[2] * side + n[2] * out] }; };
const leaned = (F, lean) => { const q = [F[0] * lean, 1, F[2] * lean], l = len(q); return q.map(v => v / l); };
export function ladderPose(L, y, k = 1, from = null, dy = 0) {
  const { n, F, R, at } = ladderAt(L), h0 = y - L.foot[1], top = topRung(L), hiHand = sillOf(L) + RAIL_UP - 0.1, u = h0 / (2 * RUNG);
  // a limb's rung at this height: it moves two rungs at a time, knee or elbow out of the way
  const on = (ph, off, lo, hi) => { const v = u + ph, i = Math.floor(v + 1e-9), q = clamp((v - i) / AIR, 0, 1), g = RUNG * 2 * (i - ph) + off, a = clamp(g, lo, hi), b = clamp(g + 2 * RUNG, lo, hi), e = ease(q); return { a, b, e, h: a + (b - a) * e, air: a !== b && q < 1 ? Math.sin(q * Math.PI) : 0, q }; };
  const sway = Math.sin((u - AIR / 2 + 0.25) * 2 * Math.PI), push = 0.026 * Math.sin((u - AIR / 2) * 4 * Math.PI), lean = -0.05;      // (over the foot you're standing on; up in a push as the other three move, easy between)
  const pelvis = at(h0 + BODY.hipHeight + push, sway * 0.03, 0.31), P = from && k < 1 ? lerp3([from[0], from[1] + BODY.hipHeight, from[2]], pelvis, ease(k)) : pelvis, upv = leaned(F, lean), limbs = {};
  for (const [id, s, ph, off] of [['lh', -1, 0, 1.2], ['rf', 1, 0, 0], ['rh', 1, 0.5, 1.2], ['lf', -1, 0.5, 0]]) {
    const hand = id[1] === 'h', q = on(ph, off, RUNG_0, hand ? hiHand : top), kk = ease(clamp(hand ? k * 1.4 : k * 1.4 - 0.4, 0, 1)), rail = h => hand && h > top + 0.01;
    const spot = h => !hand ? at(h + 0.075, s * 0.11, 0.1) : rail(h) ? at(h, s * (RAIL_WIDE + 0.05), 0.06) : at(h - 0.02, s * 0.16, 0.07);
    const wrist = add(add(lerp3(spot(q.a), spot(q.b), q.e), n, q.air * (hand ? 0.09 : 0.11)), [0, 1, 0], q.air * (hand ? 0.04 : 0.05)), rest = add(add(P, R, s * (hand ? 0.25 : 0.12)), [0, hand ? 0.05 : -LEG, 0]);
    const p = within(kk < 1 ? lerp3(rest, wrist, kk) : wrist, hand ? shoulderOf(P, upv, R, s) : hipOf(P, R, s), hand ? ARM + BODY.palm : LEG * 0.995), grip = !hand || kk < 1 ? 0 : q.air ? q.q < 0.25 ? 1 - q.q * 4 : clamp((q.q - 0.7) / 0.3, 0, 1) : 1;
    limbs[id] = limb(p, n, grip, grip > 0 ? ladderHold(L, q.q < 0.5 ? q.a : q.b, s, rail(q.q < 0.5 ? q.a : q.b)) : null);
    limbs[id].moving = q.air > 0.01; limbs[id].h = q.b; if (!hand && kk >= 1) { limbs[id].toe = at(q.h + 0.045, s * 0.11, -0.035 + q.air * 0.1); limbs[id].toeK = 1; } }
  const o = poseOf('ladder', P, n, lean, limbs, at(h0 + (dy < 0 ? 1.0 : 2.3), 0, 0)); o.tilt *= 0.5; o.twist = -Math.sin((u + 0.5 - AIR / 2) * 2 * Math.PI) * 0.08; return o;
}
function ladderHold(L, h, s, rail) { const { n, at } = ladderAt(L), side = s * (rail ? RAIL_WIDE : 0.16); return { p: at(h, side, 0), n: [n[0], n[2]], kind: rail ? 'pipe' : 'rung', r: rail ? 0.027 : 0, a: side, face: { key: 'lad' + L.b, t: [n[2], -n[0]], w: 1 } }; }
// Off the top of a ladder: from its last rungs, through between the rails and over the wall: a hand on each rail at the chest, the lower foot up
// onto the wall's top, up on it as the hips go through, the other past it and down onto the roof, and the first one after it. f: 0 on the
// ladder → 1 standing on the roof; backwards, it's how you get onto a ladder from up there. → { pose, feet }
export function ladderOver(L, f) {
  const { n, F, R, at } = ladderAt(L), S = sillOf(L), roof = L.head[1] - L.foot[1], y0 = topRung(L) - RUNG, A = ladderPose(L, L.foot[1] + y0), in1 = Math.hypot(L.roof[0] - L.foot[0], L.roof[2] - L.foot[2]), pin = A.pelvis, rel = [pin[1] - L.foot[1], 0.31];
  const end = roof + BODY.hipHeight, K = [[0, rel[1], rel[0], -0.05], [0.2, 0.27, rel[0] + 0.07, 0.12], [0.42, -0.04, S + 0.8, 0.3], [0.6, -0.42, S + 0.86, 0.2], [0.8, -0.86, (L.par || 0) > 0.3 ? S + 0.5 : end - 0.02, 0.22], [1, -in1, end, 0]];
  const [o, h, lean] = spline(K, f), pelvis = at(h, 0, o), upv = leaned(F, lean), limbs = {}, lead = A.limbs.lf.h < A.limbs.rf.h ? 'lf' : 'rf';
  for (const [id, s] of [['lf', -1], ['rf', 1]]) { const p0 = A.limbs[id].p, st = at(roof + BODY.ankle, s * 0.11, -in1), bez = (a, c, b, v) => { const w = 1 - v; return [0, 1, 2].map(i => w * w * a[i] + 2 * w * v * c[i] + v * v * b[i]); }; let p, flat;
    if (id === lead) { const on = at(S + BODY.ankle, s * 0.1, -0.52), u = seg(f, 0.1, 0.34), w = seg(f, 0.82, 1); p = w > 0 ? add(lerp3(on, st, w), [0, 1, 0], Math.sin(w * Math.PI) * 0.32) : bez(p0, at(S + 0.5, s * 0.14, 0.12), on, u); flat = u < 1 ? (u > 0.8 ? (u - 0.8) * 5 : 0) : 1; }
    else { const u = seg(f, 0.46, 0.92); p = u > 0 ? bez(p0, at(S + 0.95, s * 0.15, -0.85), st, u) : p0; flat = u > 0.8 ? (u - 0.8) * 5 : 0; }
    const start = id === lead ? f <= 0.1 : f <= 0.46; p = within(p, hipOf(pelvis, R, s), LEG * 0.995); limbs[id] = limb(p); limbs[id].toe = start ? A.limbs[id].toe : add(add(p, F, 0.14), [0, -0.045, 0]); limbs[id].toeK = start ? 1 : flat; }
  for (const [id, s, t0] of [['lh', -1, lead === 'lf' ? 0.5 : 0.6], ['rh', 1, lead === 'rf' ? 0.5 : 0.6]]) { const B = A.limbs[id], g = seg(f, t0, t0 + 0.3), rest = add(add(add(pelvis, R, s * 0.26), [0, -0.06, 0]), F, 0.05);
    limbs[id] = limb(within(g > 0 ? add(lerp3(B.p, rest, g), R, s * 0.08 * Math.sin(g * Math.PI)) : B.p, shoulderOf(pelvis, upv, R, s), ARM + BODY.palm), n, g > 0 ? 0 : 1, g > 0 ? null : B.hold); }
  return { pose: poseOf('ladder', pelvis, n, lean, limbs, at(S + 1.2, 0, -4)), feet: [pelvis[0], pelvis[1] - BODY.hipHeight, pelvis[2]] };
}

// ---- up a boulder: hand over hand on its side, the feet on it below, one limb at a time; over its crown when the hands are on it
// Same interface as player/climber.js Climber: step(dt, input), pose(), feet, facing, effort, blocked, done.
export class RockClimb {
  // q: the stone; at: where your feet are (on the ground at its foot); the stone's crown has to be more than you can pull yourself onto
  static grab(world, q, at) {
    const c = new RockClimb(world, q, at); return c.ok ? c : null;
  }
  constructor(world, q, at) {
    this.world = world; this.q = q; this.t = 0; this.done = null; this.effort = 1; this.blocked = null; this.state = 'mount';
    const L = rockLocal(q, at[0], at[2]); this.th = Math.atan2(L.lz / (q.az / (q.k || 1)), L.lx / (q.ax / (q.k || 1)));     // (round the stone: where on its rim you are)
    this.base = at[1]; this.y = at[1] + BODY.hipHeight;     // the pelvis height
    this.crown = rockSurface(q, ...this.rimXZ(this.th, 1), true);
    // only a face you can get your feet on: where the stone's undercut (wider at its middle than at its foot: a slab's lip) leaves more than
    // most of a metre of air under you, there's nothing to climb — the lip's for jumping up and catching, if it's in reach
    const [rx, rz] = this.rimXZ(this.th, 1), Rr = Math.hypot(rx - q.x, rz - q.z), tg = (at[1] + 0.4 - q.y) / q.tall;
    this.ok = !!formOf(q) && this.crown - at[1] > 1.6 && Rr * (this.out(this.th) - this.side(this.th, clamp(tg, 0, 1))) < 0.9;
    // the limbs: each on the stone, at a height
    this.limb = { lh: { y: this.y + 0.75 }, rh: { y: this.y + 0.5 }, lf: { y: at[1] + 0.35 }, rf: { y: at[1] + 0.1 } };
    const [r1x, r1z] = this.rimXZ(this.th, 1), R1 = Math.max(0.5, Math.hypot(r1x - q.x, r1z - q.z)); this.R1 = R1;      // (metres round the stone per radian, here)
    for (const k in this.limb) { const Lm = this.limb[k]; Lm.th = this.th + (k[1] === 'h' ? 0.24 : 0.13) / R1 * (k[0] === 'l' ? 1 : -1) * this.dirSign(); Lm.p = this.onStone(Lm.th, Lm.y, k[1] === 'h'); Lm.from = Lm.p; Lm.f = 1; }
    this.order = ['lh', 'rf', 'rh', 'lf']; this.next = 0; this.moving = null; this.mountT = 0;
    this.mountFrom = [at[0], at[1] + BODY.hipHeight, at[2]]; this.settle();
  }
  // which way along the rim is your left, facing the stone (angles go anticlockwise seen from above in the stone's frame)
  dirSign() { const a = this.rimXZ(this.th, 1), b = this.rimXZ(this.th + 0.01, 1), n = this.normal(this.th), R = [n[2], 0, -n[0]], d = [(b[0] - a[0]), 0, (b[1] - a[1])]; return d[0] * R[0] + d[2] * R[2] > 0 ? -1 : 1; }
  // the drawn stone round at th (measured, gen/rockshape.js): how far out it comes at height fraction t; how far out at all
  side(th, t) { return sideAt(formOf(this.q), Math.cos(th), Math.sin(th), t); }
  out(th) { return outAt(formOf(this.q), Math.cos(th), Math.sin(th)); }
  rimXZ(th, k = 1) { const q = this.q, kk = q.k || 1, lx = Math.cos(th) * q.ax / kk * k, lz = Math.sin(th) * q.az / kk * k, c = Math.cos(q.rot || 0), sn = Math.sin(q.rot || 0); return [q.x + lx * c + lz * sn, q.z - lx * sn + lz * c]; }
  normal(th) { const q = this.q, kk = q.k || 1, A = q.ax / kk, B = q.az / kk, lx = Math.cos(th) / A, lz = Math.sin(th) / B, c = Math.cos(q.rot || 0), sn = Math.sin(q.rot || 0), x = lx * c + lz * sn, z = -lx * sn + lz * c, l = Math.hypot(x, z) || 1; return [x / l, 0, z / l]; }
  // a point on the stone's side at height y, round at th (hand: fingers on the stone, a little proud of it; foot: the ball of it on it)
  onStone(th, y, hand) {
    const q = this.q, lo = Math.min(q.y, q.g), T = dy => clamp((y + dy - q.y) / q.tall, 0, 1), k = Math.max(this.side(th, T(0)), this.side(th, T(0.15)), this.side(th, T(-0.15))), [x, z] = this.rimXZ(th, k);
    const dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz) || 1, o = hand ? 0.05 : OUT_F;      // (on the stone as it is drawn there, a little proud of it: out from its middle)
    return [x + dx / l * o, Math.max(lo, y), z + dz / l * o];
  }
  get facing() { const n = this.normal(this.th); return Math.atan2(-n[0], -n[2]); }
  get feet() { const P = this.pelvisAt(); return [P[0], P[1] - BODY.hipHeight, P[2]]; }
  // the body hangs off the stone at the hips: out from its side by enough to clear it (more where it bulges out below you)
  pelvisAt(y = this.y, th = this.th) {
    const q = this.q, T = dy => clamp((y + dy - q.y) / q.tall, 0, 1), k = Math.max(this.side(th, T(0)), this.side(th, T(-0.6)), this.side(th, T(0.5))), [x, z] = this.rimXZ(th, k), n = this.normal(th);      // (clear of the widest of the stone from the knees to the chest)
    return [x + n[0] * 0.34, y, z + n[2] * 0.34];
  }
  step(dt, input) {
    this.t += dt; this.blocked = null; this.effort = 0.3;
    if (this.state === 'mount') { this.mountT += dt; this.effort = 1; if (this.mountT > 0.35) this.state = 'hold'; return; }
    if (this.state === 'top') { this.top.t += dt; this.effort = 1; if (this.top.t >= this.top.dur) this.done = { kind: 'walk', pos: this.top.m.to.slice(), facing: this.facing }; return; }
    if (input.drop || input.jump) { const n = this.normal(this.th), P = this.pelvisAt(); this.done = { kind: 'fall', slipped: false, pos: [P[0] + n[0] * 0.2, P[1] - BODY.hipHeight, P[2] + n[2] * 0.2], vel: [n[0] * (input.jump ? 2.5 : 1), input.jump ? 2 : 0.2, n[2] * (input.jump ? 2.5 : 1)], facing: this.facing }; return; }
    if (input.exhausted) { this.slip = (this.slip || 0) + dt; if (this.slip > 4) { const n = this.normal(this.th), P = this.pelvisAt(); this.done = { kind: 'fall', slipped: true, pos: [P[0], P[1] - BODY.hipHeight, P[2]], vel: [n[0], -0.5, n[2]], facing: this.facing }; return; } }
    const pace = (input.run ? 1.4 : 1) * (input.tired ? 0.45 : 1);
    if (this.moving) {
      const L = this.limb[this.moving]; L.f = Math.min(1, L.f + dt / L.dur); this.effort = 1;
      const e = ease(L.f), to = this.onStone(L.th, L.y, this.moving[1] === 'h'), n = this.normal(L.th), arc = Math.sin(L.f * Math.PI) * 0.12;
      L.p = this.clear(add(lerp3(L.from, to, e), n, arc), 0.06);
      if (L.f >= 1) { L.p = to; this.moving = null; }
      this.settle(); return;
    }
    // hands within reach of the crown: up and over it
    const hy = Math.max(this.limb.lh.y, this.limb.rh.y), crown = rockSurface(this.q, ...this.rimXZ(this.th, 1), true);
    if (input.fwd > 0 && hy > crown - 0.15) { if (this.startTop()) return; }
    if (input.fwd < 0 && Math.max(this.limb.lf.y, this.limb.rf.y) < this.base + 0.4) { const n = this.normal(this.th), P = this.pelvisAt(); this.done = { kind: 'walk', pos: [P[0] + n[0] * 0.15, this.base, P[2] + n[2] * 0.15], facing: this.facing }; return; }
    if (!input.fwd && !input.right) return;
    // the next limb in the order, a stride up (or down, or round)
    const k = this.order[this.next % 4]; this.next++;
    const L = this.limb[k], hand = k[1] === 'h', st = hand ? 0.5 : 0.42, dy = input.fwd * st, dth = (input.right ? -input.right * this.dirSign() : 0) * 0.4 / this.R1;
    const other = this.limb[k[0] === 'l' ? 'r' + k[1] : 'l' + k[1]];
    let y = (input.fwd > 0 ? Math.max(L.y, other.y) : input.fwd < 0 ? Math.min(L.y, other.y) : L.y) + dy;
    if (hand) y = Math.min(y, crown - 0.05); else y = Math.min(y, Math.min(this.limb.lh.y, this.limb.rh.y) - 1.0);
    y = Math.max(y, hand ? this.base + 1.2 : this.base);
    if (Math.abs(y - L.y) < 0.05 && !dth) { this.blocked = hand && y >= crown - 0.06 ? null : 'no hold in reach'; return; }
    L.from = L.p; L.y = y; L.th += dth; L.f = 0; L.dur = (hand ? 0.34 : 0.25) / pace; this.moving = k;
  }
  // a point kept outside the drawn stone (out from its middle to its side there, and `m` beyond)
  clear(p, m = 0.04) {
    const q = this.q, F = formOf(q), L = rockLocal(q, p[0], p[2]), t = (p[1] - q.y) / q.tall; if (t < 0 || t > 1 || p[1] > rockSurface(q, p[0], p[2])) return p;
    const k = sideAt(F, L.ux, L.uz, t), lm = Math.hypot(L.lx, L.lz) || 1e-6, want = lm * k / Math.max(1e-6, L.e) + m; if (lm >= want) return p;
    const f = want / lm; return [q.x + (p[0] - q.x) * f, p[1], q.z + (p[2] - q.z) * f];
  }
  // the body hangs where every limb reaches it: hips high enough for the higher hand and over the feet, low enough to hang off the lower
  // hand and to stand on the feet; round the stone between them. Put every step from where the limbs are (they move smoothly, so it does).
  settle() {
    const L = this.limb, A = (ARM + BODY.palm) * 0.93, Lg = LEG * 0.95;
    this.th = (L.lh.th + L.rh.th + L.lf.th + L.rf.th) / 4;
    // (how far up or down a limb reaches from its joint is less the further out it has to go across: so, worked out at where the hips will be, twice)
    const across = (p, y) => { const P = this.pelvisAt(y); return Math.hypot(p[0] - P[0], p[2] - P[2]); };
    let y = this.y;
    for (let it = 0; it < 3; it++) {
      const up = p => Math.sqrt(Math.max(0.05, A * A - across(p, y) ** 2)), dn = p => Math.sqrt(Math.max(0.05, Lg * Lg - across(p, y) ** 2));
      const lo = Math.max(L.lh.p[1] - BODY.shoulderUp - up(L.lh.p), L.rh.p[1] - BODY.shoulderUp - up(L.rh.p), Math.max(L.lf.p[1], L.rf.p[1]) + BODY.hipDown + 0.3);
      const hi = Math.min(Math.min(L.lh.p[1], L.rh.p[1]) - BODY.shoulderUp + 0.1, L.lf.p[1] + BODY.hipDown + dn(L.lf.p), L.rf.p[1] + BODY.hipDown + dn(L.rf.p));
      y = lo <= hi ? lo * 0.35 + hi * 0.65 : lo;      // (can't have both: the hands win, the feet come off)
    }
    this.y = y;
  }
  startTop() {
    const q = this.q, n = this.normal(this.th), o = this.out(this.th), [ex, ez] = this.rimXZ(this.th, o * 0.985), top = rockSurface(q, ex, ez); if (top === -Infinity) return false;
    const [ix, iz] = this.rimXZ(this.th, o * 0.68), stand = rockSurface(q, ix, iz), W = this.world;
    if (stand === -Infinity || Math.abs(W.groundAt(ix, iz, stand + 0.1).h - stand) > 0.3 || W.ceilingAt(ix, iz, stand) < stand + 1.9) { this.blocked = 'nothing to stand on up there'; return false; }
    const P = this.pelvisAt();
    this.top = { t: 0, dur: 1.0, m: { from: [P[0], P[1] - BODY.hipHeight, P[2]], to: [ix, stand, iz], E: [ex, top, ez], n, lead: 'rf', key: 'rock' + q.x.toFixed(1) + q.z.toFixed(1) } };
    this.state = 'top'; return true;
  }
  pose() {
    if (this.state === 'top') { this.top.m.start ||= this._shown; return mantlePose(this.top.m, Math.min(1, this.top.t / this.top.dur)).pose; }
    const n = this.normal(this.th), P = this.pelvisAt(), { R } = frame(n), mf = this.state === 'mount' ? ease(Math.min(1, this.mountT / 0.35)) : 1;
    const pelvis = lerp3(this.mountFrom, P, mf), lean = 0.18, upv = (() => { const f = [-n[0] * lean, 1, -n[2] * lean], l = len(f); return f.map(v => v / l); })(), limbs = {};
    for (const k of ['lh', 'rh', 'lf', 'rf']) { const L = this.limb[k], hand = k[1] === 'h', s = k[0] === 'l' ? -1 : 1;
      let p = this.clear(within(L.p, hand ? shoulderOf(pelvis, upv, R, s) : hipOf(pelvis, R, s), hand ? ARM + BODY.palm : LEG * 0.99), 0.03);
      if (mf < 1) p = lerp3(this.startFrom?.[k] || add(add(pelvis, R, s * (hand ? 0.25 : 0.12)), [0, hand ? 0.05 : -LEG, 0]), p, mf);
      limbs[k] = limb(p, n, hand && this.moving !== k ? mf : 0, hand && this.moving !== k ? holdAt(this.onStone(L.th, L.y, true), n, 'rc' + k + L.y.toFixed(2)) : null);
      limbs[k].moving = this.moving === k; if (!hand && mf >= 1) toed(limbs[k], n); }
    const o = poseOf('hold', pelvis, n, lean, limbs, this.moving ? this.limb[this.moving].p : null); this._shown = shown(o); return o;
  }
}

// ---- up a building's form (gen/forms.js: a turret, a dome, a spire, a pier, a root, a tier of eaves): hand over hand on the surface as it's
// drawn. Every hand and foot is put where a ray from just outside meets the form (CollisionWorld.surfRay: the form's own triangles; a foot may
// also go on the plain wall under it), so the body follows any shape; where the surface runs out there's a top to pull onto, or an eave
// overhead to reach out to the edge of and go over. Same interface as player/climber.js Climber.
const F_OFF = 1.3, F_FAR = 2.8;
export class FormClimb {
  static grab(world, pos, facing) { const c = new FormClimb(world); return c.take(pos, facing) ? c : null; }
  // from a wall's top, under an eave or against the foot of a dome (player/climber.js has nothing above to stand on): onto the form over it
  static above(world, feet, facing, hand) { let c = new FormClimb(world); if (c.take([feet[0], hand[1] - 1.0, feet[2]], facing, 1.25, [feet[0], feet[1] + BODY.hipHeight, feet[2]])) return c; c = new FormClimb(world); c.n = [-Math.sin(facing), 0, -Math.cos(facing)]; c.pv = [feet[0], feet[1] + BODY.hipHeight, feet[2]]; c.mountFrom = c.pv.slice(); return c.tryLip(hand) ? c : null; }
  constructor(world) { this.world = world; this.t = 0; this.done = null; this.effort = 1; this.blocked = null; this.state = 'mount'; this.mountT = 0; this.form = true; this.order = ['lh', 'rf', 'rh', 'lf']; this.next = 0; this.moving = null; }
  take(pos, facing, back = 0.35, from = null) {
    const f = [Math.sin(facing), 0, Math.cos(facing)], W = this.world, o = y => [pos[0] - f[0] * back, y, pos[2] - f[2] * back];
    const hA = W.surfRay(o(pos[1] + 1.25), f, 1.35 + back), hB = W.surfRay(o(pos[1] + 1.8), f, 1.65 + back), h = hB?.form ? hB : hA?.form ? hA : null; if (!h || !hB) return false;
    const l = Math.hypot(h.n[0], h.n[2]); if (l < 0.55) return false;                                   // (a slope you'd walk, or a ceiling)
    const n = [h.n[0] / l, 0, h.n[2] / l]; if (n[0] * f[0] + n[2] * f[2] > -0.3) return false;      // (facing it)
    this.n = n; this.c = [h.p[0] + n[0] * F_OFF, h.p[2] + n[2] * F_OFF]; this.y = pos[1] + BODY.hipHeight;
    return this.place(pos[1], from || [pos[0], pos[1] + BODY.hipHeight, pos[2]]);
  }
  // the four limbs onto the surface from where the body is: hands high, feet low (a foot with nothing under it hangs)
  place(feetY, from) {
    this.limb = { lh: { y: feetY + BODY.hipHeight + 0.75 }, rh: { y: feetY + BODY.hipHeight + 0.5 }, lf: { y: feetY + 0.35 }, rf: { y: feetY + 0.12 } };
    for (const k in this.limb) { const L = this.limb[k], hand = k[1] === 'h'; let q = this.find(this.rest(k), L.y, hand);
      if (!q && hand) for (let y = L.y - 0.1; y > feetY + 1.2 && !q; y -= 0.1) { q = this.find(this.rest(k), y, true); if (q) L.y = y; }
      if (!q && hand) return false;
      L.free = !q; L.p = q ? q.p : null; L.hn = q ? q.n : this.n; L.f = 1; }
    this.y = Math.min(this.limb.lh.y, this.limb.rh.y) - 0.62;
    for (const k of ['lf', 'rf']) { const L = this.limb[k]; if (L.free) L.p = this.hang(k); L.from = L.p; }
    for (const k of ['lh', 'rh']) this.limb[k].from = this.limb[k].p;
    this.mountFrom = from; this.pv = from.slice(); this.state = 'mount'; this.mountT = 0; this.moving = null; this.settle(); return true;
  }
  get R() { return [this.n[2], 0, -this.n[0]]; }
  rest(k) { return (k[0] === 'l' ? -1 : 1) * (k[1] === 'h' ? 0.24 : 0.13); }
  hang(k) { const P = this.pelvisAt(), R = this.R, s = k[0] === 'l' ? -1 : 1; return [P[0] + R[0] * s * 0.12 - this.n[0] * 0.1, P[1] - LEG * 0.96, P[2] + R[2] * s * 0.12 - this.n[2] * 0.1]; }
  // where the surface is, `s` to your right of the body's middle at height y: straight in from the line you hang along; where that finds nothing
  // (a thing narrower than you are, or its side turning away), in toward its middle. → { p (a little proud of it), n, form } or null
  find(s, y, hand) {
    const n = this.n, R = this.R, W = this.world, o = [this.c[0] + R[0] * s, y, this.c[1] + R[2] * s]; let h = W.surfRay(o, [-n[0], 0, -n[2]], F_FAR);
    if (!h || Math.abs(h.t - F_OFF) > 0.55) { const ax = this.c[0] - n[0] * (F_OFF + 0.3) - o[0], az = this.c[1] - n[2] * (F_OFF + 0.3) - o[2], l = Math.hypot(ax, az) || 1, h2 = W.surfRay(o, [ax / l, 0, az / l], F_FAR); if (h2 && (!h || Math.abs(h2.t - F_OFF) < Math.abs(h.t - F_OFF))) h = h2; }
    if (!h || Math.abs(h.t - F_OFF) > 0.95 || (hand && !h.form && !h.arris) || h.n[1] < -0.75) return null;
    const m = hand ? 0.05 : OUT_F; return { p: [h.p[0] + h.n[0] * m, h.p[1] + Math.max(0, h.n[1]) * m, h.p[2] + h.n[2] * m], n: h.n, form: h.form };
  }
  get facing() { return Math.atan2(-this.n[0], -this.n[2]); }
  get feet() { const P = this.pv || this.pelvisAt(); return [P[0], P[1] - BODY.hipHeight, P[2]]; }
  // the body hangs off the surface at the hips, clear of the most of it from the knees to the chest
  pelvisAt(y = this.y) {
    const n = this.n, W = this.world; let t = Infinity; for (const dy of [0, -0.55, 0.45]) { const h = W.surfRay([this.c[0], y + dy, this.c[1]], [-n[0], 0, -n[2]], F_FAR); if (h && h.t < t) t = h.t; }
    if (t === Infinity) t = F_OFF; t = clamp(t, F_OFF - 0.9, F_OFF + 0.6);
    return [this.c[0] - n[0] * (t - 0.34), y, this.c[1] - n[2] * (t - 0.34)];
  }
  // the hips where every limb reaches them (as on a stone: RockClimb.settle), and the body's line turned to the surface under its hands and feet
  settle() {
    const L = this.limb, A = (ARM + BODY.palm) * 0.93, Lg = LEG * 0.95, on = ['lh', 'rh', 'lf', 'rf'].filter(k => !L[k].free);
    if (!this.moving) {
      let nx = 0, nz = 0, cx = 0, cz = 0; for (const k of on) { const w = k[1] === 'h' ? 1 : 0.6, hl = Math.hypot(L[k].hn[0], L[k].hn[2]); if (hl > 0.2) { nx += L[k].hn[0] / hl * w; nz += L[k].hn[2] / hl * w; } cx += L[k].p[0]; cz += L[k].p[2]; }
      nx = nx * 0.6 + this.n[0] * on.length * 0.4; nz = nz * 0.6 + this.n[2] * on.length * 0.4; const l = Math.hypot(nx, nz); if (l > 1e-3) this.n = [nx / l, 0, nz / l];
      cx /= on.length; cz /= on.length; this.c = [cx + this.n[0] * F_OFF, cz + this.n[2] * F_OFF];
    }
    const across = (p, y) => { const P = this.pelvisAt(y); return Math.hypot(p[0] - P[0], p[2] - P[2]); }, feet = ['lf', 'rf'].filter(k => !L[k].free);
    let y = this.y;
    for (let it = 0; it < 2; it++) {
      const up = p => Math.sqrt(Math.max(0.05, A * A - across(p, y) ** 2)), dn = p => Math.sqrt(Math.max(0.05, Lg * Lg - across(p, y) ** 2));
      const lo = Math.max(L.lh.p[1] - BODY.shoulderUp - up(L.lh.p), L.rh.p[1] - BODY.shoulderUp - up(L.rh.p), feet.length ? Math.max(...feet.map(k => L[k].p[1])) + BODY.hipDown + 0.3 : -Infinity);
      const hi = Math.min(Math.min(L.lh.p[1], L.rh.p[1]) - BODY.shoulderUp + 0.1, ...feet.map(k => L[k].p[1] + BODY.hipDown + dn(L[k].p)));
      y = lo <= hi ? lo * 0.35 + hi * 0.65 : lo;
    }
    this.y = y;
  }
  fall(input, slipped) { const n = this.n, P = this.pv; this.done = { kind: 'fall', slipped, pos: [P[0] + n[0] * 0.2, P[1] - BODY.hipHeight, P[2] + n[2] * 0.2], vel: slipped ? [n[0], -0.5, n[2]] : [n[0] * (input.jump ? 2.5 : 1), input.jump ? 2 : 0.2, n[2] * (input.jump ? 2.5 : 1)], facing: this.facing }; }
  step(dt, input) {
    this.t += dt; this.blocked = null; this.effort = 0.3;
    const want = this.state === 'swing' || this.state === 'top' ? null : this.pelvisAt(); if (want) { const k = 1 - Math.exp(-dt * 9); this.pv = lerp3(this.pv, want, this.state === 'mount' ? 1 : k); }
    if (this.state === 'mount') { this.mountT += dt; this.effort = 1; if (this.mountT > 0.4) this.state = 'hold'; return; }
    if (this.state === 'top') { this.top.t += dt; this.effort = 1; if (this.top.t >= this.top.dur) this.done = { kind: 'walk', pos: this.top.m.to.slice(), facing: this.facing }; return; }
    if (this.state === 'swing') { const S = this.swing; S.t += dt; this.effort = 1; { const u = (S.bars ? Math.min(1, S.t / S.dur) : ease(Math.min(1, S.t / S.dur))) * S.L; let i = 1; while (i < S.cum.length - 1 && S.cum[i] < u) i++; const sp = S.cum[i] - S.cum[i - 1] || 1; this.pv = lerp3(S.path[i - 1], S.path[i], clamp((u - S.cum[i - 1]) / sp, 0, 1)); }
      if (S.t >= S.dur) { if (S.m) { this.top = { t: 0, dur: 1.1, m: S.m }; this.state = 'top'; } else { this.c = S.c; if (!this.place(S.feetY, this.pv.slice())) this.fall(input, true); else { this.state = 'hold'; } } } return; }
    if (input.drop || input.jump) return this.fall(input, false);
    if (input.exhausted) { this.slip = (this.slip || 0) + dt; if (this.slip > 4) return this.fall(input, true); }
    const pace = (input.run ? 1.4 : 1) * (input.tired ? 0.45 : 1), Lm = this.limb, W = this.world, n = this.n;
    if (this.moving) {
      const L = Lm[this.moving]; L.f = Math.min(1, L.f + dt / L.dur); this.effort = 1;
      L.p = add(lerp3(L.from, L.to, ease(L.f)), [n[0], 0, n[2]], Math.sin(L.f * Math.PI) * 0.12);
      if (L.f >= 1) { L.p = L.to; this.moving = null; }
      this.settle(); return;
    }
    for (const k of ['lf', 'rf']) if (Lm[k].free) Lm[k].p = this.hang(k);
    if (!input.fwd && !input.right) return;
    // down onto whatever's just under your feet (the roof beside a turret, the ground)
    if (input.fwd < 0 && !input.right) { const P = this.pv, fy = Math.min(Lm.lf.p[1], Lm.rf.p[1]) - 0.1, g = W.groundAt(P[0] + n[0] * 0.12, P[2] + n[2] * 0.12, fy + 0.3).h;
      if (fy - g < 0.45) { const q = W.resolve(P[0] + n[0] * 0.12, P[2] + n[2] * 0.12, g + 0.02); this.done = { kind: 'walk', pos: [q[0], g, q[1]], facing: this.facing }; return; }
      if (this.stepOff(0)) return; }
    if (input.fwd > 0 && !input.right && this.levelOff()) return;
    const side = input.right ? Math.sign(input.right) * 0.36 : 0;
    for (let tries = 0; tries < 4; tries++) {
      const k = this.order[this.next % 4]; this.next++;
      const L = Lm[k], hand = k[1] === 'h', other = Lm[k[0] === 'l' ? 'r' + k[1] : 'l' + k[1]], st = hand ? 0.5 : 0.42;
      let y = (input.fwd > 0 ? Math.max(L.free ? -1e9 : L.y, other.free ? -1e9 : other.y) : input.fwd < 0 ? Math.min(L.y, other.y) : L.y) + input.fwd * st; if (y < -1e8) y = Math.min(Lm.lh.y, Lm.rh.y) - 1.1;
      if (!hand) y = Math.min(y, Math.min(Lm.lh.y, Lm.rh.y) - 1.0); else y = Math.max(y, Math.max(Lm.lf.free ? -1e9 : Lm.lf.y, Lm.rf.free ? -1e9 : Lm.rf.y) + 0.9);
      if (hand && input.fwd < 0) y = Math.max(y, L.y - st);
      let q = this.find(this.rest(k) + side, y, hand);
      if (!q && hand && input.fwd > 0) for (let yy = y - 0.1; yy > L.y + 0.04 && !q; yy -= 0.1) { q = this.find(this.rest(k) + side, yy, true); if (q) y = yy; }      // (as high as the surface goes)
      if (q && hand && q.n[1] > 0.8 && input.fwd > 0 && this.startTop(q.p)) return;                                                                         // (it's laid back enough to stand on)
      if (!q) { if (!hand) { if (!L.free && input.fwd > 0 && Math.min(Lm.lh.y, Lm.rh.y) - L.y > 1.75) { L.free = true; L.p = this.hang(k); } continue; }
        if (input.fwd > 0 && !side) { if (this.startTop(null) || this.tryLip(L.p)) return; this.blocked ||= 'nothing to stand on up there'; }
        else { if (side && this.stepOff(Math.sign(side))) return; this.blocked = 'no hold in reach'; } continue; }
      if (!L.free && Math.hypot(q.p[0] - L.p[0], q.p[1] - L.p[1], q.p[2] - L.p[2]) < 0.06) continue;
      L.from = L.p; L.to = q.p; L.hn = q.n; L.y = q.p[1]; L.free = false; L.f = 0; L.dur = (hand ? 0.34 : 0.25) / pace; this.moving = k; this.blocked = null; return;
    }
    if (input.fwd > 0 && !side && !this.blocked) { if (this.startTop(null) || this.tryLip(Lm.lh.p)) return; this.blocked = 'nothing to stand on up there'; }
  }
  // nothing built between two places at chest and at knee height above y (a way a body can go: not through a wall into the room behind it)
  open(ax, az, bx, bz, y) { const W = this.world, L = Math.hypot(bx - ax, bz - az), k = Math.max(2, Math.ceil(L / 0.12)); for (let i = 0; i <= k; i++) { const f = i / k, x = ax + (bx - ax) * f, z = az + (bz - az) * f; if (W.solidAt(x, y + 1.25, z, 0.04, false) || W.solidAt(x, y + 0.55, z, 0.04, false)) return false; } return true; }
  // somewhere to stand that isn't a room's floor behind the wall you're on: a roof, a form's own ledge, the ground
  standAt(x, z, yMax) { const q = this.world.groundAt(x, z, yMax), w = q.where; return w && w.b && !w.roof && !w.form ? -Infinity : q.h; }
  // coming up level with a roof or a ledge just in past what you're on: onto it
  levelOff() {
    const W = this.world, n = this.n, R = this.R, P = this.pv, fy = P[1] - BODY.hipHeight; this.lowFy = Math.min(this.lowFy ?? fy, fy); let best = null, bd = Infinity;
    for (const o of [-0.55, -0.9, -1.3]) for (const a of [0, 0.5, -0.5, 0.9, -0.9]) {
      const x = P[0] + R[0] * a + n[0] * o, z = P[2] + R[2] * a + n[2] * o, g = this.standAt(x, z, fy + 0.8); if (g < fy - 0.2 || g > fy + 1.3 || g < this.lowFy + 0.8 || W.ceilingAt(x, z, g) < g + 1.8) continue;
      const r = W.resolve(x, z, g + 0.02); if (Math.hypot(r[0] - x, r[1] - z) > 0.1 || W.solidAt(x, g + 1.0, z, 0.2, false) || stays(W, x, z, g) > 0.25) continue; const d = Math.hypot(a, o); if (d < bd) { bd = d; best = [x, g, z]; } }
    if (!best) return false; const dx = P[0] - best[0], dz = P[2] - best[2], l = Math.hypot(dx, dz) || 1;
    this.top = { t: 0, dur: 0.9, m: { from: [P[0], fy, P[2]], to: best, E: [best[0] + dx / l * 0.45, best[1], best[2] + dz / l * 0.45], n: [dx / l, 0, dz / l], lead: 'rf', key: 'lvl' + best[0].toFixed(1) + best[2].toFixed(1) } }; this.state = 'top'; return true;
  }
  // off it onto something to stand on beside you (a roof next to the turret you're on, a ledge): to the side you're pressing, or (0) anywhere near
  stepOff(side) {
    const W = this.world, n = this.n, R = this.R, P = this.pv, fy = P[1] - BODY.hipHeight; let best = null, bd = Infinity;
    for (const [a, o] of side ? [[side * 0.6, 0], [side * 0.85, 0], [side * 0.6, -0.35], [side * 0.85, -0.5], [side * 0.6, 0.3]] : [[0, 0.5], [0, 0.8], [0.6, 0], [-0.6, 0], [0.6, -0.4], [-0.6, -0.4], [0.5, 0.5], [-0.5, 0.5]]) {
      const x = P[0] + R[0] * a + n[0] * o, z = P[2] + R[2] * a + n[2] * o, g = this.standAt(x, z, fy + 0.7); if (g < fy - 0.45 || g > fy + 0.75 || W.ceilingAt(x, z, g) < g + 1.8) continue;
      const r = W.resolve(x, z, g + 0.02); if (Math.hypot(r[0] - x, r[1] - z) > 0.12 || !this.open(P[0], P[2], x, z, Math.max(g, fy)) || stays(W, x, z, g) > 0.25) continue; const d = Math.abs(g - fy) + Math.hypot(a, o) * 0.3; if (d < bd) { bd = d; best = [x, g, z]; } }
    if (!best) return false; const dx = P[0] - best[0], dz = P[2] - best[2], l = Math.hypot(dx, dz) || 1;
    this.top = { t: 0, dur: 0.7, m: { from: [P[0], fy, P[2]], to: best, E: [(P[0] + best[0]) / 2, best[1], (P[2] + best[2]) / 2], n: [dx / l, 0, dz / l], lead: 'rf', key: 'off' + best[0].toFixed(1) + best[2].toFixed(1) } }; this.state = 'top'; return true;
  }
  // over the top: at p (a laid-back place your hand's on), or in past where the surface ends above your hands
  startTop(p) {
    const W = this.world, n = this.n, Lm = this.limb, hy = Math.max(Lm.lh.y, Lm.rh.y), P = this.pv, feet = [P[0], P[1] - BODY.hipHeight, P[2]];
    const e = p || (() => { const h = W.surfRay([this.c[0], hy - 0.03, this.c[1]], [-n[0], 0, -n[2]], F_FAR); return h ? h.p : null; })(); if (!e) return false;
    for (const d of p ? [0.05, 0.3, 0.55] : [0.4, 0.65, 0.9, 1.15]) { const x = e[0] - n[0] * d, z = e[2] - n[2] * d, g = this.standAt(x, z, hy + 0.9);
      if (g < hy - 0.6 || g > hy + 0.95 || W.ceilingAt(x, z, g) < g + 1.8) continue; const r = W.resolve(x, z, g + 0.02); if (Math.hypot(r[0] - x, r[1] - z) > 0.2 || !this.open(e[0] + n[0] * 0.3, e[2] + n[2] * 0.3, x, z, g) || stays(W, x, z, g) > 0.3) continue;
      this.top = { t: 0, dur: 1.0, m: { from: feet, to: [x, g, z], E: [e[0], g, e[2]], n: [n[0], 0, n[2]], lead: 'rf', key: 'form' + x.toFixed(1) + z.toFixed(1) } }; this.state = 'top'; return true; }
    return false;
  }
  // Something overhead that stands out past you (an eave, a cornice, a cap's rim): out to its edge and onto it. From `hp` (a hand, under it) the
  // edge is the first place going out with nothing overhead. You get there hand over hand along its underside where that's in reach all the way,
  // or with a lunge where the edge is near; then over it to stand, or onto its outer face to climb on.
  tryLip(hp) {
    if (!hp) return false; const W = this.world, n = this.n, yLow = hp[1] - 1.6, at = d => [hp[0] + n[0] * d, hp[2] + n[2] * d], ceil = d => W.ceilingAt(...at(d), yLow);
    let d = 0, found = false; for (d = 0.3; d <= 9; d += 0.15) if (ceil(d) === Infinity) { found = true; break; }
    if (!found || ceil(0.2) === Infinity && ceil(0.5) === Infinity) return false;
    const cy = ceil(d - 0.3); if (cy === Infinity) return false; const [ix, iz] = at(d - 0.3), g = W.groundAt(ix, iz, cy + 1.2).h, thin = g >= cy - 0.05 && g <= cy + 1.3, edgeY = thin ? g : cy;
    // the way out to it
    const path = [], hang = BODY.shoulderUp + ARM * 0.86;
    if (!(d <= 2.5 && Math.abs(edgeY - hp[1]) <= 1.4)) {
      let prev = ceil(0.2); if (prev > hp[1] + 1.25) return false;
      for (let q = 0.2; q < d - 0.3; q += 0.25) { const c = ceil(q); if (c === Infinity || Math.abs(c - prev) > 0.7) return false; prev = c; const [x, z] = at(q + 0.25); path.push([x, c - hang, z]); }
    }
    const E = [...at(d - 0.08)]; E.splice(1, 0, edgeY); const from = this.pv.slice(); let S = null;
    if (thin) {     // over it and stand, where there's somewhere to
      const [sx, sz] = at(d - 0.85), gs = W.groundAt(sx, sz, g + 1.0).h, r = W.resolve(sx, sz, gs + 0.02);
      if (Math.abs(gs - g) < 0.75 && gs >= g - 0.1 && W.ceilingAt(sx, sz, gs) > gs + 1.8 && Math.hypot(r[0] - sx, r[1] - sz) < 0.15) { const under = [E[0] + n[0] * 0.3, g - 1.72 + BODY.hipHeight, E[2] + n[2] * 0.3];
        S = { to: under, m: { from: [under[0], under[1] - BODY.hipHeight, under[2]], to: [sx, gs, sz], E, n: [n[0], 0, n[2]], lead: 'rf', key: 'eave' + sx.toFixed(1) + sz.toFixed(1) } }; }
    }
    if (!S) {     // onto its outer face
      const keep = { c: this.c, limb: this.limb, y: this.y, pv: this.pv, state: this.state, mountFrom: this.mountFrom, mountT: this.mountT, moving: this.moving }; let ok = false, c1 = null, fy = 0, to = null;
      for (let yk = cy - 0.3; yk < cy + 4 && !ok; yk += 0.2) { const [ox, oz] = at(d + 1.0), h = W.surfRay([ox, yk, oz], [-n[0], 0, -n[2]], 1.9); if (!h || !h.form || Math.abs(h.n[1]) > 0.75) continue;
        this.c = [h.p[0] + n[0] * F_OFF, h.p[2] + n[2] * F_OFF]; fy = yk + 0.35 - BODY.hipHeight - 0.75; if (this.place(fy, from)) { ok = true; c1 = this.c; to = this.pelvisAt(); } }
      Object.assign(this, keep); if (!ok) return false; S = { to, c: c1, feetY: fy };
    }
    path.push(S.to); let L = 0, a = from; const cum = [0]; for (const q of path) { L += Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]); cum.push(L); a = q; }
    this.swing = { ...S, t: 0, dur: 0.35 + L * (path.length > 1 ? 0.55 : 0.22), from, path: [from, ...path], cum, L, bars: path.length > 1 };
    if (!this.limb) this.limb = { lh: { p: E, y: E[1] }, rh: { p: E, y: E[1] }, lf: { free: true, y: 0 }, rf: { free: true, y: 0 } };
    this.lipE = E; this.state = 'swing'; return true;
  }
  // a hand on the way out under an overhang: on its underside over the shoulder, one hand then the other reaching on ahead; the edge itself once it's in reach
  barHand(pelvis, R, s) {
    const S = this.swing, n = this.n, E = this.lipE, e = [E[0] + R[0] * s * 0.22, E[1] + 0.03, E[2] + R[2] * s * 0.22];
    if (!S.bars || Math.hypot(e[0] - pelvis[0], e[2] - pelvis[2]) < 0.75) return e;
    const ph = (S.t * 1.6 + (s > 0 ? 0.5 : 0)) % 1, out = 0.34 - 0.5 * ph, x = pelvis[0] + R[0] * s * 0.2 + n[0] * out, z = pelvis[2] + R[2] * s * 0.2 + n[2] * out, c = this.world.ceilingAt(x, z, pelvis[1] - 0.2);
    return [x, c === Infinity ? pelvis[1] + 1.0 : c - 0.02 - (ph > 0.85 ? 0.1 : 0), z];
  }
  pose() {
    if (this.state === 'top') { this.top.m.start ||= this._shown; return mantlePose(this.top.m, Math.min(1, this.top.t / this.top.dur)).pose; }
    const n = this.n, { R } = frame(n), mf = this.state === 'mount' ? ease(Math.min(1, this.mountT / 0.4)) : 1, sw = this.state === 'swing';
    const pelvis = this.state === 'mount' ? lerp3(this.mountFrom, this.pelvisAt(), mf) : this.pv, lean = 0.18, upv = (() => { const f = [-n[0] * lean, 1, -n[2] * lean], l = len(f); return f.map(v => v / l); })(), limbs = {};
    for (const k of ['lh', 'rh', 'lf', 'rf']) { const L = this.limb[k], hand = k[1] === 'h', s = k[0] === 'l' ? -1 : 1, joint = hand ? shoulderOf(pelvis, upv, R, s) : hipOf(pelvis, R, s);
      let p = sw ? (hand ? this.barHand(pelvis, R, s) : [pelvis[0] + R[0] * s * 0.12, pelvis[1] - LEG * 0.96, pelvis[2] + R[2] * s * 0.12]) : L.free || !L.p ? [pelvis[0] + R[0] * s * 0.12 - n[0] * 0.1, pelvis[1] - LEG * 0.96, pelvis[2] + R[2] * s * 0.12 - n[2] * 0.1] : L.p;
      p = within(p, joint, hand ? ARM + BODY.palm : LEG * 0.99);
      if (mf < 1) p = lerp3(this.startFrom?.[k] || add(add(pelvis, R, s * (hand ? 0.25 : 0.12)), [0, hand ? 0.05 : -LEG, 0]), p, mf);
      const held = hand && this.moving !== k && !sw;
      limbs[k] = limb(p, n, held ? mf : 0, held ? holdAt(L.p, n, 'fc' + k + L.p[1].toFixed(2)) : null); limbs[k].moving = this.moving === k; if (!hand && !L.free && !sw && mf >= 1) toed(limbs[k], n); }
    const o = poseOf('hold', pelvis, n, lean, limbs, this.moving ? this.limb[this.moving].p : null); this._shown = shown(o); return o;
  }
}

// A slide: on your hip along the ground, the lead leg out in front, the other bent under you, a hand trailing on the ground behind,
// leaning back; t: how long it's been going (it drops into it over the first moment). at: your feet, facing: the way you're going.
export function slidePose(at, facing, t) {
  const F = [Math.sin(facing), 0, Math.cos(facing)], R = [-F[2], 0, F[0]], n = [-F[0], 0, -F[2]], k = ease(clamp(t / 0.18, 0, 1));
  const pelvis = [at[0] - F[0] * 0.1 * k, at[1] + BODY.hipHeight - (BODY.hipHeight - 0.4) * k, at[2] - F[2] * 0.1 * k], lean = -0.55 * k;
  const stand = s => add(add(at, R, s * 0.11), [0, BODY.ankle, 0]);
  const lead = lerp3(stand(1), add(add(at, F, 0.8), R, 0.1).map((v, i) => i === 1 ? at[1] + BODY.ankle + 0.04 : v), k);
  const trail = lerp3(stand(-1), add(add(at, F, -0.05), R, -0.3).map((v, i) => i === 1 ? at[1] + BODY.ankle : v), k);
  const upv = (() => { const u = [F[0] * lean, 1, F[2] * lean], l = len(u); return u.map(v => v / l); })();
  const hl = lerp3(add(add(pelvis, R, -0.25), [0, 0.05, 0]), [at[0] - R[0] * 0.42 - F[0] * 0.2, at[1] + 0.06, at[2] - R[2] * 0.42 - F[2] * 0.2], k);
  const hr = add(add(add(pelvis, F, 0.32), upv, 0.42), R, 0.12);
  const limbs = { lh: limb(within(hl, shoulderOf(pelvis, upv, R, -1), ARM + BODY.palm)), rh: limb(within(hr, shoulderOf(pelvis, upv, R, 1), ARM + BODY.palm)),
    lf: limb(within(trail, hipOf(pelvis, R, -1), LEG * 0.99)), rf: limb(within(lead, hipOf(pelvis, R, 1), LEG * 0.99)) };
  return poseOf('slide', pelvis, n, lean, limbs, add(add(pelvis, F, 4), [0, 0.8, 0]));
}

// A powered reel in the right hand, the left hand guards the line. Bring
// the leading knee up under tension and extend both feet for the landing.
export function grapplePose(at, facing, anchor, amount) {
  const n = [-Math.sin(facing), 0, -Math.cos(facing)], { f, R } = frame(n);
  const k = Math.sin(Math.PI*clamp(amount,0,1));
  const pelvis = add(at,[0,BODY.hipHeight+.08*k,0]);
  const lean = -.23*k, up = add([0,1,0], f, lean);
  const rh = add(add(add(pelvis,R,.13),f,.43),[0,.51+k*.14,0]);
  const d = sub(anchor,rh), lh = add(add(rh,d,.15/Math.max(.3,len(d))),R,-.18);
  const foot = s => {
    const p = add(add(at,R,s*.13),f,(s === 1 ? .34 : -.19)*k);
    p[1] += BODY.ankle + (s === 1 ? .38 : .18)*k;
    return limb(within(p,hipOf(pelvis,R,s),LEG*.99));
  };
  return poseOf('hold',pelvis,n,lean,{
    rh:limb(within(rh,shoulderOf(pelvis,up,R,1),ARM)),
    lh:limb(within(lh,shoulderOf(pelvis,up,R,-1),ARM)),
    rf:foot(1),lf:foot(-1)
  },anchor);
}

// A fast rope runs vertically through both palms. Brace the boots on
// either side, lower the upper hand as the lower hand takes the load.
export function fastRopePose(at,facing,{anchor,u}){
  const n=[-Math.sin(facing),0,-Math.cos(facing)],{f,R}=frame(n);
  const k=seg(u,0,.12)*(1-seg(u,.78,1));
  const reach=Math.sin(u*Math.PI*7)*.045*k;
  const pelvis=add(at,[0,BODY.hipHeight-.1*k,0]);
  const hand=(side,h)=>{
    const p=add([anchor[0],pelvis[1]+h,anchor[2]],R,side*.029);
    return limb(p,n,1);
  };
  const boot=side=>{
    const p=add(add(at,R,side*(.11-.07*k)),f,k*(.28+side*.05));
    p[1]+=BODY.ankle+k*(.22+side*.07)+side*reach;
    return limb(within(p,hipOf(pelvis,R,side),LEG*.995));
  };
  return poseOf('hold',pelvis,n,-.16*k,{
    rh:hand(1,.75+reach),lh:hand(-1,.53-reach),rf:boot(1),lf:boot(-1)
  },add(add(pelvis,f,2),[0,-1,0]));
}
