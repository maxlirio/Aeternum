// Climbing a wall one limb at a time. Pure logic: no three.js, no meshes, runs in Node.
//
// Two hands and two feet each hold a real hold (gen/holds.js). One limb moves at a time; the
// other three stay exactly where they are, and the body hangs between them: its position is
// solved each step from what the planted limbs can reach. Nothing here is a canned animation,
// so the output (pose(), below) is a set of IK targets any skeleton can follow — a primitive
// placeholder or a full rig (player/limbik.js).
//   W/A/S/D climb · Shift faster · Space leap (both hands off, catch a hold further on) · Q let go
// Proportions are the ADVENTURER body's (metres): the planner must plan for the real reach.
import { faceAhead, faceBelowEdge, holdsNear, aOf, outOf, facesNear, CORNER_STEP, SMEAR_IN } from '../gen/holds.js';

export const BODY = { upperArm: 0.294, foreArm: 0.263, palm: 0.09, thigh: 0.45, shin: 0.415, ankle: 0.085,
  shoulderUp: 0.47, shoulderOut: 0.19, hipDown: 0.05, hipOut: 0.10, hipHeight: 0.95 };
const ARM = BODY.upperArm + BODY.foreArm, LEG = BODY.thigh + BODY.shin;
const seg = (f, a, b) => ease(clamp((f - a) / (b - a), 0, 1));
// Where a bent knee goes. hip, foot: the joint and the ankle; pole: where it would like to point; sd: that side. Where there's a wall in front
// (clear: its edge E, the way out n, its top y) it turns out to the side, only as far as keeps it off it → the pole to use, and the knee
const KNEE_OFF = 0.075;
export function kneeClear(hip, foot, pole, sd, clear) {
  const d = sub(foot, hip), l0 = len(d) || 1, l = Math.min(l0, LEG * 0.999), u = d.map(v => v / l0), a = (BODY.thigh ** 2 - BODY.shin ** 2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, BODY.thigh ** 2 - a * a));
  const flat = v => { const w = add(v, u, -dot(v, u)), m = len(w) || 1; return w.map(q => q / m); }, w = flat(sub(pole, hip)), raw = add(flat(sd), w, -dot(flat(sd), w)), m = len(raw) || 1, side = raw.map(q => q / m), knee = t => { const c = Math.cos(t), s = Math.sin(t); return add(add(hip, u, a), [0, 1, 2].map(i => w[i] * c + side[i] * s), h); };
  let best = null, bo = -9, bt = 0; if (!clear) return { pole, knee: knee(0) };
  const off = (P, r) => P[1] > clear.y + r ? 9 : Math.max(dot(sub(P, clear.E), clear.n), P[1] - clear.y) - r;      // (how far off the wall: out from it, or up over it)
  for (let t = 0; t <= 1.35; t += 0.09) { const K = knee(t), o = Math.min(off(K, KNEE_OFF), off(lerp3(K, foot, 0.4), 0.06), off(lerp3(K, hip, 0.35), 0.08)); if (o > bo + 1e-4) { bo = o; best = K; bt = t; } if (o >= 0) break; }
  return { pole: add(add(hip, sub(best, add(hip, u, a)), 2), u, a), knee: best, t: bt };
}
// a smooth path through keys [[f, v, v, ...], ...], still at both ends → the values at f
export function spline(K, f) { let k = 0; while (k < K.length - 2 && f > K[k + 1][0]) k++; const A = K[k], B = K[k + 1], P = K[Math.max(0, k - 1)], Q = K[Math.min(K.length - 1, k + 2)], d = B[0] - A[0], u = clamp((f - A[0]) / d, 0, 1), u2 = u * u, u3 = u2 * u;
  return A.slice(1).map((_, i) => { const c = i + 1, m0 = k === 0 ? 0 : (B[c] - P[c]) / (B[0] - P[0]) * d, m1 = k + 2 >= K.length ? 0 : (Q[c] - A[c]) / (Q[0] - A[0]) * d; return (2 * u3 - 3 * u2 + 1) * A[c] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * B[c] + (u3 - u2) * m1; }); }
const LIMBS = ['lh', 'rh', 'lf', 'rf'], isHand = k => k === 'lh' || k === 'rh', isLeft = k => k === 'lh' || k === 'lf';
const STRIDE = { hand: 0.62, foot: 0.5 };
const EDGE_TURN = 0.45;                              // ...and the chest turned this far (rad) toward it
const EDGE_IN = 0.15, EDGE_SWAY = 0.07;             // on an arete: the pelvis this far in from the edge, so the edge is at the near shoulder; and over toward whichever hand is the high one, the weight hung under it
const EDGE_OFF = 0.3, EDGE_BACK = 0.1;            // ...this far off the wall, the shoulders leant back off it a little more, on long arms
const WALL = 0.3;                                   // pelvis stands this far off the wall
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.sqrt(dot(a, a));
const lerp3 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const ease = f => f * f * (3 - 2 * f);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// Where a foot is on its hold. The toe end of the boot is what stands: on a ledge, the ball of the foot on it and the toe to the wall, the heel
// out over nothing, a little up; on plain wall, the sole pressed to it at the ball, the toe turned up, the heel dropped.
export const SOLE = 0.158;                         // ankle to the ball of the foot
const BALL = { out: 0.075, up: 0.03, flat: 0.34, heel: 0.3 };
const toeOf = h => { const L = h.felt?.ledge && h.felt, o = L ? clamp(L.lip - 0.03, 0.04, Math.max(0.04, L.lip - L.d + BALL.out)) : BALL.out; return [h.p[0] + h.n[0] * o, h.p[1] + (L ? BALL.up : 0), h.p[2] + h.n[1] * o]; };
// where the wrist or ankle goes for a hold: fingers over the ledge, the ball of the foot on it
const endAt = (k, h) => { if (isHand(k)) { const o = 0.06 + (h.felt?.ledge ? h.felt.lip * 0.6 + 0.04 : 0); return [h.p[0] + h.n[0] * o, h.p[1] + (h.felt?.ledge ? -0.03 : h.kind === 'corner' && !h.face.tower ? -0.065 : 0.05), h.p[2] + h.n[1] * o]; }      // (on an arris the hand lies up the edge, the wrist below it)
  if (h.kind === 'ground') return [h.p[0] + h.n[0] * 0.3, h.p[1] + BODY.ankle, h.p[2] + h.n[1] * 0.3];
  const T = toeOf(h), a = h.felt?.ledge ? BALL.heel : -BALL.flat, c = Math.cos(a) * SOLE; return [T[0] + h.n[0] * c, T[1] + Math.sin(a) * SOLE, T[2] + h.n[1] * c]; };

const CORNER_GRAB = 1.3;      // how near a corner you have to be standing to take it
// Would you stay where you stood up, at (x, z) on ground at h? What's built pushes you out of it, and the ground may fall away as it does (the
// flank of a dome): followed for a moment as walking does. → how far you'd end up from there, Infinity if it's off the edge
export function stays(W, x, z, h) {
  let px = x, pz = z, y = h; for (let i = 0; i < 16; i++) { const r = W.resolve(px, pz, y, undefined, undefined, false, true), m = Math.hypot(r[0] - px, r[1] - pz); px = r[0]; pz = r[1]; const g = W.groundAt(px, pz, y + 0.5).h; if (g < h - 0.6) return Infinity; y = g; if (m < 0.004) break; }
  return Math.hypot(px - x, pz - z);
}

export class Climber {
  // (the near hand's hold is round the edge, but it's the edge itself it takes, from this side: gripHold)
  endOf(k, h) { return endAt(k, isHand(k) ? this.gripHold(k, h) : h); }
  real(h, hand = true) {
    const contact=this.world.climbContact;
    if (!h || h.felt || h.kind === 'ground' || h.face.tower || !contact) return h;
    const q=contact.feel(h,hand);
    if (!q) return null;
    return { ...h, felt: q, p: [h.p[0] + h.n[0] * (q.ledge ? 0 : q.proud), h.p[1] + (q.ledge ? q.dy : 0), h.p[2] + h.n[1] * (q.ledge ? 0 : q.proud)] }; }
  // face: the wall; from: [x, y, z] your feet now. Returns null from Climber.grab if nothing's in reach.
  static grab(world, x, y, z, fx, fz, moving = false) {
    const f = faceAhead(world, x, y, z, fx, fz, moving ? 1.6 : 1.0); if (!f) return null;
    const c = new Climber(world, f, [x, y, z]);
    return c.ok ? c : null;
  }
  // Over the edge of a roof you're standing on, looking out: turn round and lower yourself onto the wall.
  static grabDown(world, x, y, z, fx, fz) {
    const f = faceBelowEdge(world, x, y, z, fx, fz); if (!f) return null;
    const a = aOf(f, x, z), c = new Climber(world, f, [f.o[0] + f.t[0] * a + f.n[0] * 0.35, f.y1 - 1.9, f.o[1] + f.t[1] * a + f.n[1] * 0.35]);
    if (!c.ok) return null;
    c.pelvis = [x, y + BODY.hipHeight, z]; c.mountFrom = c.pelvis.slice(); c.mountDur = 1.3;
    for (const k of LIMBS) { const L = c.limb[k]; L.from = c.restEnd(k, c.pelvis); L.p = L.from.slice(); }
    return c;
  }
  constructor(world, face, from) {
    this.world = world; this.face = face; this.state = 'mount'; this.t = 0; this.done = null;
    this.limb = {}; this.cycle = 0; this.last = null; this.blocked = null; this.slip = 0; this.effort = 0;
    this.normal = [face.n[0], 0, face.n[1]]; this.vel = [0, 0, 0];
    const a = aOf(face, from[0], from[2]), start = [from[0], from[1] + BODY.hipHeight, from[2]];
    // a wall is taken at a corner or not at all (steelwork: by its legs)
    const edge = face.tower ? (a < face.w / 2 ? -1 : 1) : a < CORNER_GRAB ? -1 : a > face.w - CORNER_GRAB ? 1 : 0;
    if (!edge) { this.ok = false; return; }
    const R = this.right(), sgn = (face.t[0] * R[0] + face.t[1] * R[2]) > 0 ? 1 : -1, hold = {};       // +a is your right, or your left
    // At a corner, take it the way a climber takes an arete: body on this face with the edge at one shoulder, both hands on the edge one above
    // the other (the near hand high, the far one crossing to it lower), the near foot on the edge and the far one flat on the wall beside it.
    if (!face.tower) {
      const near = edge * sgn > 0 ? ['rh', 'rf'] : ['lh', 'lf'], far = edge * sgn > 0 ? ['lh', 'lf'] : ['rh', 'rf'], side = edge > 0 ? face.next() : face.prev();
      this.nearHand = near[0]; this.sideFace = side;
      const pick = (kind, A, want, ry, F = face) => { let b = null, bd = Infinity; holdsNear(world, F, A, want, 0.12, ry, h => { if (h.kind !== kind) return; const d = Math.abs(h.y - want) + 3 * Math.abs(h.a - A); if (d < bd) { bd = d; b = h; } }); return b; };
      const aHere = edge > 0 ? face.w - 0.05 : 0.05, aSmear = edge > 0 ? face.w - SMEAR_IN : SMEAR_IN;
      const hR = from[1] + 1.8, fR = Math.max(from[1] + 0.45, hR - 1.45), H1 = pick('corner', edge > 0 ? 0.05 : side.w - 0.05, hR + 0.45, 0.3, side), H2 = pick('corner', aHere, hR, 0.3), F1 = pick('corner', aHere, fR + 0.45, 0.3), F2 = pick('smear', aSmear, fR, 0.3);      // (a hand reaches off the far side's leg: the far hand goes up standing on the foot that's on the edge)
      if (H1 && H2 && F1 && F2) { hold[near[0]] = H1; hold[near[1]] = F1; hold[far[0]] = H2; hold[far[1]] = F2; }
      else { this.ok = false; return; }
    }
    // (steelwork: a hand and a foot on each side of the leg, body square to it)
    else {
      const near = edge * sgn > 0 ? ['rh', 'rf'] : ['lh', 'lf'], far = edge * sgn > 0 ? ['lh', 'lf'] : ['rh', 'rf'], side = edge > 0 ? face.next() : face.prev(), pickEdge = (f, A, want, ry) => { let b = null, bd = Infinity; holdsNear(world, f, A, want, Math.max(0.8, f.w), ry, h => { if (h.kind !== 'corner') return; const d = Math.abs(h.y - want) + 3 * Math.abs(h.a - A); if (d < bd) { bd = d; b = h; } }); return b; };
      const aHere = edge > 0 ? face.w - 0.05 : 0.05, aThere = edge > 0 ? 0.05 : side.w - 0.05;
      const hR = from[1] + 1.85, fR = Math.max(from[1] + 0.45, hR - 1.5), H1 = pickEdge(side, aThere, hR, 0.5), H2 = pickEdge(face, aHere, hR + 0.45, 0.5), F1 = pickEdge(side, aThere, fR + 0.45, 0.5), F2 = pickEdge(face, aHere, fR, 0.5);
      if (H1 && H2 && F1 && F2) { hold[near[0]] = H1; hold[near[1]] = F1; hold[far[0]] = H2; hold[far[1]] = F2; }
      else { this.ok = false; return; }
    }
    for (const k of LIMBS) {
      hold[k] = this.real(hold[k], isHand(k)); if(!hold[k]){this.ok=false;return;} const stand = this.restEnd(k, start);
      this.limb[k] = { k, hold: hold[k], p: stand, from: stand, to: hold[k] ? this.endOf(k, hold[k]) : null, f: 0, dur: 0, free: !hold[k] };
    }
    this.pelvis = start; this.mountFrom = start; this.mountDur = 0.95 + Math.max(0, Math.min(hold.lh.y, hold.rh.y) - (from[1] + 2.0)) * 0.5;
    this.ok = true;
  }
  right() { const n = this.normal; return [n[2], 0, -n[0]]; }       // your right, facing the wall (forward = -n)
  restEnd(k, pelvis) { const s = isLeft(k) ? -1 : 1, R = this.right(); return isHand(k) ? add(add(pelvis, R, s * 0.25), [0, 0.1, 0]) : add(add(pelvis, R, s * 0.12), [0, -LEG, 0]); }
  // a shoulder or a hip. Hips sat back off the wall, the chest leans in over them (the torso tips toward the wall, up to 21 cm at the shoulders),
  // as the posed body does: the planner must reach from where the shoulders really are
  jointOf(k, pelvis, R = this.right()) { const s = isLeft(k) ? -1 : 1; if (!isHand(k)) return add(add(pelvis, [0, -BODY.hipDown, 0]), R, s * BODY.hipOut);
    const n = this.normal, o = this.face && !this.face.tower ? outOf(this.face, pelvis[0], pelvis[2], pelvis[1]) : 0, lean = this.edgeTurn() ? -BODY.shoulderUp * EDGE_BACK : clamp(o - 0.24, 0, 0.21);     // (up an arete the body leans back off the edge, not in to the wall)
    return add(add(add(pelvis, [0, BODY.shoulderUp - lean * lean + (this.edgeTurn() ? 0.035 : 0), 0]), R, s * BODY.shoulderOut), [n[0], 0, n[2]], -lean); }

  // Where the body goes for these limb ends: as comfortable as it can be, with each limb within
  // its length. → { p, slack } slack = how far the worst limb is short of its hold (0 = feasible).
  solve(ends) {
    const R = this.right(), n = this.normal; let hy = 0, hn = 0, fy = 0, fn = 0, cx = 0, cz = 0, c = 0;
    for (const k of LIMBS) { const e = ends[k]; if (!e) continue; if (isHand(k)) { hy += e[1]; hn++; } else { fy += e[1]; fn++; } cx += e[0]; cz += e[2]; c++; }
    hy /= hn || 1; fy /= fn || 1;
    let hlo = Infinity; for (const k of ['lh', 'rh']) if (ends[k]) hlo = Math.min(hlo, ends[k][1]); if (hlo === Infinity) hlo = hy;     // (the body hangs from the lower hand: the higher one reaches, the lower one still has its arm long)
    const arete = !!this.edgeTurn(); let hhi = -Infinity; for (const k of ['lh', 'rh']) if (ends[k]) hhi = Math.max(hhi, ends[k][1]);
    const wantY = fn ? (arete ? Math.min(hhi - BODY.shoulderUp - ARM * 0.74, fy + BODY.hipDown + LEG * 0.94) : Math.min(hlo - BODY.shoulderUp - ARM * 0.8, fy + BODY.hipDown + LEG * 0.82 + BODY.ankle * 0)) : hy - BODY.shoulderUp - ARM * 0.97;     // (up an arete: hung from the high hand, the low one in front of the chest; legs long)     // (hanging off nearly straight arms, as a climber rests)
    const high = fn && hn && !this.face.tower && !this.atCorner() ? clamp(1.65 - (hy - fy), 0, 0.5) : 0;     // (1.65 m: hands to feet of a body hanging long; closer than that, the knees bend and the hips sit back, the shoulders stay where they hang)     // feet up near the hands: sit back off them, hips out and down, arms long, knees up (not squatting on them)
    const corner = !this.face.tower && this.atCorner(), off = this.face.tower ? 0.1 : this.edgeTurn() ? WALL - 0.08 : WALL + high * 0.6; let p = [cx / c + n[0] * off, Math.max(wantY, fn ? fy + 0.32 : -1e9), cz / c + n[2] * off];
    if (corner) {     // (on an arete the body sits on its face with the edge at one shoulder, not out over the edge between the hands and feet)
      const f = this.face, hs = ['lh', 'rh'].map(k => this.limb[k]?.hold).filter(h => h && h.face === f && h.kind === 'corner');
      if (hs.length) { const aE = hs[0].a, s = aE < f.w / 2 ? 1 : -1, nh = this.nearHand && ends[this.nearHand], fh = this.nearHand && ends[this.nearHand === 'lh' ? 'rh' : 'lh'], sway = nh && fh ? clamp((nh[1] - fh[1]) / 0.45, -1, 1) * EDGE_SWAY : 0, want = aE + s * (EDGE_IN + sway), da = want - aOf(f, p[0], p[2]), dO = EDGE_OFF - outOf(f, p[0], p[2], p[1]); p = [p[0] + f.t[0] * da + f.n[0] * dO, p[1], p[2] + f.t[1] * da + f.n[1] * dO]; }
    }
    for (let it = 0, N = arete ? 28 : 10; it < N; it++) {
      for (const k of LIMBS) { const e = ends[k]; if (!e) continue;
        const v = sub(e, this.jointOf(k, p, R)), d = len(v), L = (isHand(k) ? ARM : LEG) * 0.985, min = isHand(k) ? (this.face.tower ? 0.2 : corner ? 0.38 : ends[k] && this.limb[k]?.hold?.kind === 'top' ? 0.42 : 0.32) : 0.3;     // (a hand no nearer its shoulder than an elbow bent past a right angle; on steelwork you hug in)     // (a hand no nearer its shoulder than an elbow bent past a right angle)
        if (d > L) p = add(p, v, (1 - L / d) * 0.7); else if (d < min && d > 1e-4) p = add(p, v, (1 - min / d) * 0.5);
      }
      p = this.offWall(p);
    }
    let slack = -Infinity;
    for (const k of LIMBS) { const e = ends[k]; if (!e) continue; slack = Math.max(slack, len(sub(e, this.jointOf(k, p, R))) - (isHand(k) ? ARM : LEG)); }
    return { p, slack };
  }
  // The pelvis stays outside every wall a limb is on (at a corner: outside either one is enough).
  offWall(p) {
    const faces = this.leapFaces || new Set(); if (!this.leapFaces) { for (const k of LIMBS) { const h = this.limb[k]?.hold; if (h) faces.add(h.face); } faces.add(this.face); }      // (in the air, only the wall you're going to counts)
    let best = -Infinity, bf = null;
    for (const f of faces) { const o = outOf(f, p[0], p[2], p[1]); if (o > best) { best = o; bf = f; } }
    const lo = this.face.tower ? 0.04 : 0.2, hi = 0.62;     // (on steelwork you hug the leg)
    if (best < lo) return [p[0] + bf.n[0] * (lo - best), p[1], p[2] + bf.n[1] * (lo - best)];
    if (faces.size === 1 && best > hi) return [p[0] - bf.n[0] * (best - hi), p[1], p[2] - bf.n[1] * (best - hi)];
    return p;
  }
  ends(over = null) { const o = {}; for (const k of LIMBS) { const L = this.limb[k]; o[k] = over?.[k] || (L.free || L.loose ? null : L.to || L.p); } return o; }
  planted() { return LIMBS.filter(k => { const L = this.limb[k]; return !L.free && L.f >= 1 && L.dur >= 0; }).length; }

  // ---- choosing the next move
  dirOf(input) {
    // A/D are screen-left and right — and stay that way while held, even as a corner turns you
    const R = this.right(), cr = [-Math.cos(input.yaw), 0, Math.sin(input.yaw)];
    if (!input.right) this.sideSign = 0; else if (!this.sideSign) this.sideSign = dot(cr, R) >= -0.2 ? 1 : -1;
    return { R, right: input.right * (this.sideSign || 1), up: input.fwd };
  }
  // Holds near the point, on the faces in play: this wall, and round the corner when near one.
  candidates(at, ra, ry, fn) {
    const f = this.face, a = aOf(f, at[0], at[2]);
    if (f.tower) { for (const q of [f, f.next(), f.prev()]) holdsNear(this.world, q, aOf(q, at[0], at[2]), at[1], ra, ry, fn); return; }   // (it draws in as it rises: a corner isn't where the straight line says)
    holdsNear(this.world, f, a, at[1], ra, ry, fn);
    if (a > f.w - ra) holdsNear(this.world, f.next(), a - f.w, at[1], ra, ry, fn);
    if (a < ra) { const p = f.prev(); holdsNear(this.world, p, p.w + a, at[1], ra, ry, fn); }
  }
  // How far along your right a point is, measured round a corner rather than through it.
  along(p, R, face = this.face) { return dot(p, R); }
  // the move to make: going up, with the feet kept well under the hands if any move allows it, else any move at all (across or down, as it comes)
  plan(dir) { if (dir.right || dir.up <= 0) { this.strict = false; const m = this.planWith(dir); this.strict = true; return m; } this.strict = true; let m = this.planWith(dir, true); if (!m) { this.strict = false; m = this.planWith(dir); this.strict = true; if (m) this.relaxed = (this.relaxed || 0) + 1; } else this.strictN = (this.strictN || 0) + 1; return m; }
  planWith(dir, firstTry = false) {
    const { R, right, up } = dir, L = this.limb;
    const order = up > 0 && !right ? (this.face.tower ? ['lh', 'rf', 'rh', 'lf'] : ['rf', 'lh', 'lf', 'rh']) : up < 0 && !right ? ['lf', 'rh', 'rf', 'lh'] : right > 0 ? ['rh', 'rf', 'lh', 'lf'] : ['lh', 'lf', 'rh', 'rf'];
    for (const k of LIMBS) if (L[k].free && !isHand(k)) { const m = this.moveFor(k, { R, right: 0, up: 0 }); if (m) return m; }   // feet swinging: find them a hold first
    // up an edge: the hand that's lower goes up past the other, and as the body rises off the standing leg the foot across from it comes up too
    if (up && !right && !this.face.tower && this.atCorner() && !L.lf.free && !L.rf.free && L.lh.hold && L.rh.hold) {
      const k = (L.lh.hold.y <= L.rh.hold.y) === up > 0 ? 'lh' : 'rh', q = k === 'lh' ? 'rf' : 'lf', Q = L[q];
      for (const kf of [q, q === 'rf' ? 'lf' : 'rf']) { const F = L[kf]; if ((F.hold.y - L[kf === 'rf' ? 'lf' : 'rf'].hold.y) * up > 0.1) continue;
        F.loose = true; const m = this.moveFor(k, dir); let m2 = null;
        if (m) { const H = L[k], keep = [H.hold, H.to]; H.hold = m.hold; H.to = this.endOf(k, m.hold); F.loose = false; m2 = this.moveFor(kf, dir); [H.hold, H.to] = keep; } F.loose = false;
        if (m && m2) { this.cycle = order.indexOf(kf === 'rf' ? 'lf' : 'rf'); return { ...m, also: m2 }; } } void Q;
    }
    for (let n = 0; n < 4; n++) {
      const k = order[(this.cycle + n) % 4], m = this.moveFor(k, dir);
      if (m) { this.cycle = (this.cycle + n + 1) % 4; return m; }
    }
    // stretched out on a traverse with one hand far above the other: bring the high one down level (only once a foot coming up under the hands won't do)
    if (right && !up && !firstTry) {
      const [hi, lo] = (L.lh.hold?.p[1] ?? 0) > (L.rh.hold?.p[1] ?? 0) ? ['lh', 'rh'] : ['rh', 'lh'], gap = L[hi].hold.p[1] - L[lo].hold.p[1];
      if (gap > 0.3) { const m = this.moveFor(hi, { R, right: 0, up: -1 }); if (m) return m; }
    }
    return null;
  }
  moveFor(k, dir) {
    const { R, right, up } = dir, L = this.limb[k], hand = isHand(k), other = this.limb[{ lh: 'rh', rh: 'lh', lf: 'rf', rf: 'lf' }[k]];
    const ml = Math.hypot(right, up) || 1, st = hand ? STRIDE.hand : STRIDE.foot;
    const cur = L.hold ? [L.hold.p[0], L.hold.y, L.hold.p[2]] : sub(this.pelvis, [0, LEG, 0]);
    // aim from the partner limb's height, so limbs leapfrog instead of creeping
    const baseY = up > 0 ? Math.max(cur[1], other.hold?.y ?? cur[1]) : up < 0 ? Math.min(cur[1], other.hold?.y ?? cur[1]) : cur[1];
    const ideal = add([cur[0], baseY, cur[2]], [R[0] * right / ml * st, up / ml * st, R[2] * right / ml * st]);
    const found = [];
    const hands = [this.limb.lh, this.limb.rh], feet = [this.limb.lf, this.limb.rf];
    this.candidates(ideal, 0.8, 0.8, h => {
      if (h === L.hold || (L.hold && h.a === L.hold.a && h.y === L.hold.y && h.face === L.hold.face)) return;
      if (hand && (h.kind === 'ground' || h.foot)) return;
      if (!hand && this.nearHand && !this.face.tower && (h.kind === 'corner' || h.kind === 'smear') && h.kind !== (k[0] === this.nearHand[0] ? 'corner' : 'smear')) return;     // (on an arete the near foot on the edge, the far one flat on the wall beside it)
      if (this.atCorner() && !this.face.tower && (!right || !hand) && h.kind !== 'top') {     // (up an arete the body stays on its one face: the near hand round the edge on the other side of it, the far one across on this side, the feet on this side)
        const own = hand && k === this.nearHand && this.sideFace ? this.sideFace : this.face; if (h.face !== own) return; }
      if (other.hold && other.hold.face === h.face && other.hold.a === h.a && other.hold.y === h.y && (hand || h.kind !== 'pipe')) return;      // (both feet can share a bracket)
      const d = sub(h.p, cur), prog = (d[0] * R[0] + d[2] * R[2]) * right + d[1] * up;
      if (L.hold && prog < 0.12 * ml && (right || up)) return;      // it has to get you somewhere
      // left stays left; hands above feet by a body's span; not spreadeagled
      if (other.hold) {
        const sep = dot(sub(h.p, other.hold.p), R) * (isLeft(k) ? -1 : 1), gapY = Math.abs(h.y - other.hold.y);
        if (hand && h.kind === 'top' && sep < (other.hold.kind === 'top' ? 0.06 : -0.3)) return;      // (on a coping each hand keeps to its own side of the other, whichever face it's on: never arms crossed)
        if ((sep < (hand ? 0.1 : 0.04) && h.face === other.hold.face && !((h.kind === 'pipe' || h.kind === 'corner') && h.kind === other.hold.kind && h.a === other.hold.a)) || Math.abs(sep) > (hand ? 1.05 : 1.0) || gapY > 1.2) return;
      }
      // hands well above the feet: a foot doesn't come up under the hands (you'd squat under them, elbows folded, head down on the wall); a
      // hand reaching up needs less (on a pipe or a corner you can bunch up more)
      const tuck = h.kind === 'pipe' || h.kind === 'corner' ? 0.44 : 0.55, footTuck = this.face.tower ? tuck : hands.every(H => H.hold?.kind === 'top') || this.strict === false && up > 0 && this.face.y1 - Math.max(...hands.map(H => H.hold?.y ?? -1e9)) < 1.3 ? 0.42 : this.strict === false ? (h.kind === 'corner' || h.kind === 'smear' ? 0.85 : tuck) : this.atCorner() ? 0.88 : 1.15;     // (unless nothing else will go; up an arris the feet stay well down too, or the body rides up between the hands and folds the arms)
      if (hand) { for (const F of feet) if (F.hold && h.y - F.hold.y < tuck) return; }
      else for (const H of hands) if (H.hold && H.hold.y - h.y < footTuck) return;
      if (hand && h.kind === 'corner' && up > 0 && !right && this.atCorner() && other.hold && h.y > other.hold.y + CORNER_STEP + 0.05) return;
      if (hand && h.kind === 'top' && this.face.formed && up > 0 && !right && other.hold && other.hold.kind !== 'top' && h.y > other.hold.y + 0.6) return;      // (a coping's taken with the other hand just under it, or there's no pulling over it)
      if (hand && h.kind === 'corner' && other.hold?.kind === 'corner' && this.edgeTurn() && Math.abs(h.y - other.hold.y) < CORNER_STEP * 0.6) return;     // (never level: the two hands on an arete meet over the head)     // (up an arete the hands go one over the other, a step apart: the low one comes up past the high one, never the high one further off)
      const over = { [k]: this.endOf(k, h) }, sol = this.solve(this.ends(over));
      if (sol.slack > (hand ? (h.kind === 'top' ? 0.004 : -0.005) : 0.002)) return;     // (a foot coming up is what gives the hands room: it may leave them at full stretch for the moment)
      // (not at the very end of an arm: the body has to be able to settle there)
      // on a corner, stay on it going up: it's the fast way, the legs of a tower most of all
      const s = len(sub(h.p, ideal)) - 0.25 * prog + (h.kind === 'rail' ? 0.08 : 0) - ((h.kind === 'corner' || h.kind === 'pipe') && up > 0 && !right && this.atCorner() ? 0.45 : 0);
      found.push([s - (h.face.rows.some(r => r.kind === 'band' && Math.abs(r.y + 0.08 - h.y) < 0.23) ? 0.2 : 0), h]);      // (a storey's band is a ledge: better than bare wall)
    });
    // the best of them as it really is there (a ledge near it, the surface standing out a little): still in reach?
    found.sort((a, b) => a[0] - b[0]);
    let near = null, ns = 0.05;
    for (let i = 0; i < Math.min(5, found.length); i++) { const h = this.real(found[i][1], hand); if(!h)continue; if (h === found[i][1]) return { k, hold: h }; const sl = this.solve(this.ends({ [k]: endAt(k, hand ? this.gripHold(k, h) : h) })).slack; if (sl <= (hand ? 0 : 0.004)) return { k, hold: h }; if (sl < ns) { ns = sl; near = h; } }
    return near ? { k, hold: near } : null;
  }
  // Up an arete, the chest turns part way to the edge (as a climber's does: the near shoulder back off it, the far one round toward it), not
  // square to the face, nor to the arris. → the facing [nx, nz], or null when not on one.
  edgeTurn() { const f = this.face, a0 = this.limb.lh.hold, b0 = this.limb.rh.hold; const on = h => h && (h.kind === 'corner' || h.kind === 'top' && Math.min(h.a, h.face.w - h.a) < 1); if (!f || f.tower || !on(a0) || !on(b0)) return null; const a = a0.face === f ? a0 : b0.face === f ? b0 : null; if (!a) return null;
    const s = a.a < f.w / 2 ? 1 : -1, c = Math.cos(EDGE_TURN), sn = Math.sin(EDGE_TURN), x = f.n[0] * c + f.t[0] * s * sn, z = f.n[1] * c + f.t[1] * s * sn, m = Math.hypot(x, z); return [x / m, z / m]; }
  atCorner() { const { lh, rh } = this.limb; if (lh.hold && rh.hold && lh.hold.face !== rh.hold.face) return true; const h = lh.hold || rh.hold; if (!h) return false; if (h.kind === 'pipe' || h.kind === 'corner') return true; const e = Math.min(h.a, h.face.w - h.a); return e < 0.8 || !!h.face.tower; }
  startMove({ k, hold, also }, input) {
    this.also = null; if (also) { this.startMove(also, input); this.also = also.k; const F = this.limb[also.k]; F.dur = Math.max(F.dur, 0.3 / (F.run || 1)); F.f = -0.3; if (hold.y < (this.limb[k].hold?.y ?? -1e9)) { F.f = 0; this.lowers = true; } else this.lowers = false; }      // (going up, the foot a moment after the hand; going down, the foot's put first)
    const L = this.limb[k], to = this.endOf(k, hold), dist = len(sub(to, L.p));
    const pace = (input.run ? 1.45 : 1) * (input.tired ? 0.55 : 1);
    L.from = L.p; L.to = to; L.hold = hold; L.f = also && this.lowers ? -0.35 : 0; L.free = false; L.dur = ((isHand(k) ? 0.19 : 0.13) + (isHand(k) ? 0.27 : 0.17) * dist) / pace * (this.face.tower ? 0.7 : 1); L.run = pace;
    this.moving = k; this.last = k; this.lookAt = hold.p;
    if (hold.face !== this.face && isHand(k)) this.turnTo = hold.face;   // a hand round the corner leads the body round
  }

  // ---- each step. input: { fwd, right, run, jump, drop, yaw, tired, exhausted }
  step(dt, input) {
    this.t += dt; this.effort = 0; this.blocked = null;
    if (this.state === 'mount') return this.stepMount(dt);
    if (this.state === 'leap') return this.stepLeap(dt, input);
    if (this.state === 'top') return this.stepTop(dt);
    if (input.drop) { this.fall(input); return; }
    if (input.exhausted) { this.slip += dt; if (this.slip > 5) { this.fall(input, true); return; } } else this.slip = Math.max(0, this.slip - dt);
    if (input.jump) this.wantLeap = 0.6; else this.wantLeap = Math.max(0, (this.wantLeap || 0) - dt);      // (asked for while a limb's on its way: as soon as it's there)
    this.since = (this.since ?? 9) + dt;
    // the moving limb
    if (this.moving || this.also) {
      if (this.moving && this.advance(this.moving, dt)) this.moving = null;
      if (this.also && this.advance(this.also, dt)) this.also = null;
      this.effort = 1;
    } else {
      const moved = input.fwd || input.right;
      if (this.wantLeap > 0) { this.wantLeap = 0; if (this.startLeap(input)) return; }
      // caught, and hanging off the hands: the feet come in to the wall by themselves once the swing's spent, one and then the other
      const loose = this.limb.lf.free || this.limb.rf.free; let fm = null;
      if (loose && this.since > (this.hangFor || 0)) { for (const k of (this.roll || 0) > 0 ? ['lf', 'rf'] : ['rf', 'lf']) if (this.limb[k].free && (fm = this.moveFor(k, { R: this.right(), right: 0, up: 0 }))) break; if (fm) this.startMove(fm, { ...input, run: false }); }
      if (fm || loose && this.since < (this.hangFor || 0) + 0.3) { }
      else if (moved) {
        const dir = this.dirOf(input);
        if (input.fwd > 0 && this.startTop()) return;
        if (input.fwd < 0 && !input.right && this.onGround()) { this.getOff(); return; }
        let m = this.plan(dir);
        // straight up blocked (a window's glass, a door): edge round it, up and to one side, keeping to that side until the way is clear again
        if (this.detour && (this.pelvis[1] > this.detourY + 1.0 || input.right || input.fwd <= 0)) this.detour = 0;
        if ((!m || this.detour) && input.fwd > 0 && !input.right && !(this.atCorner() && !this.face.tower)) {     // (not up an arete: the way round is the edge itself)
          if (!this.detour) { this.detour = this.detourSide(dir.R); this.detourY = this.pelvis[1]; this.detourMiss = 0; }
          const d2 = this.plan({ ...dir, right: this.detour });
          if (d2) { m = d2; this.detourMiss = 0; } else if (!m && ++this.detourMiss > 3) { this.detour = -this.detour; this.detourMiss = 0; }
        }
        if (m) this.startMove(m, input); else this.blocked = input.fwd > 0 ? 'no hold in reach above' : 'no hold in reach';
      }
    }
    if (this.turnTo && this.limb.lh.hold?.face === this.turnTo && this.limb.rh.hold?.face === this.turnTo) { this.face = this.turnTo; this.turnTo = null; }
    this.updateBody(dt);
    if (!this.effort) this.effort = 0.25;      // hanging on is work too
  }
  // a limb on its way to its hold; → there
  advance(k, dt) {
    const L = this.limb[k], M = isHand(k) ? ARM : LEG; if (L.f < 0) { L.f = Math.min(0, L.f + dt / L.dur); return false; }
    // the limb can't arrive before the body has brought its shoulder or hip within reach
    const inReach = len(sub(L.to, this.jointOf(k, this.pelvis))) <= M * 1.005;
    L.wait = inReach ? 0 : (L.wait || 0) + dt;
    L.f = Math.min(inReach || L.wait > 0.5 ? 1 : 0.86, L.f + dt / L.dur);
    const hnd = isHand(k), f = ease(L.f), fy = ease(Math.min(1, L.f * (hnd ? 1.05 : 1.22))), arc = Math.sin(Math.min(1, L.f * 1.08) * Math.PI), n = this.normalOfMove(L), reach = len(sub(L.to, L.from));
    L.p = add(lerp3(L.from, L.to, f), [n[0], 0, n[2]], arc * (hnd ? 0.05 + 0.08 * reach : 0.05 + 0.12 * reach)); L.p[1] = L.from[1] + (L.to[1] - L.from[1]) * fy + (hnd ? 0 : Math.max(0, arc) * 0.05);
    if (L.f < 1) return false; L.p = L.to.slice(); return true;
  }
  inAir(k) { return k === this.moving || k === this.also; }
  // which way round: toward the nearest course above that runs on past what's in the way (+1 your right, -1 your left)
  detourSide(R) {
    const { lh, rh } = this.limb, here = lh.hold && rh.hold ? lerp3(lh.hold.p, rh.hold.p, 0.5) : this.pelvis, hy = Math.max(lh.hold?.p[1] ?? here[1], rh.hold?.p[1] ?? here[1]); let best = 0, bd = Infinity;
    this.candidates([here[0], hy + 0.6, here[2]], 4, 0.45, h => { if (h.kind === 'ground' || h.foot || h.y <= hy + 0.2 || h.kind === 'sill' || h.kind === 'head') return; const side = dot(sub(h.p, here), R), d = Math.abs(side); if (d > 0.3 && d < bd) { bd = d; best = side > 0 ? 1 : -1; } });
    return best || 1;
  }
  normalOfMove(L) { return L.hold ? [L.hold.n[0], 0, L.hold.n[1]] : this.normal; }
  updateBody(dt, stiff = 14) {
    // the body's facing follows the hands
    const a = this.limb.lh.hold, b = this.limb.rh.hold;
    if (a && b) { let nx = a.n[0] + b.n[0], nz = a.n[1] + b.n[1], l = Math.hypot(nx, nz) || 1;
      const t = this.edgeTurn(); if (t) { nx = t[0]; nz = t[1]; l = 1; } const k = 1 - Math.exp(-dt * 5); this.normal = (() => { let x = this.normal[0] + (nx / l - this.normal[0]) * k, z = this.normal[2] + (nz / l - this.normal[2]) * k, m = Math.hypot(x, z) || 1; return [x / m, 0, z / m]; })(); }
    // the body glides to where the finished move needs it. (Reach limits are spheres, so the
    // straight path between two reachable poses stays within reach of every planted limb.)
    const ends = this.ends();
    for (const k of LIMBS) if (this.limb[k].free && !isHand(k)) ends[k] = null;
    const sol = this.solve(ends);
    const L = this.moving ? this.limb[this.moving] : null;
    if (L) {       // ...leaning its weight away from the limb that's off, early in the move
      const R = this.right(), s = (isLeft(L.k) ? 1 : -1) * Math.sin(Math.min(1, L.f * 1.4) * Math.PI) * 0.04;
      sol.p = add(sol.p, R, s);
      // up in steps, not a glide: while a foot comes up the hips stay down over the one that's standing; then the legs push and the arm pulls as the hand goes
      if (!isHand(L.k) && L.to && L.to[1] > L.from[1] + 0.1 && !this.face.tower) sol.p[1] = Math.min(sol.p[1], this.restY ?? this.pelvis[1]) - 0.02 * Math.sin(L.f * Math.PI);
    }
    if (!L || isHand(L.k)) this.restY = this.pelvis[1];
    // the body has weight: it's got moving and brought to a stop (a spring held just short of bouncing, looser hanging off a catch)
    const hang = this.limb.lf.free && this.limb.rf.free, w = hang ? 8.5 : stiff * Math.max(0.8, L?.run ?? 1), z = hang ? 0.55 : 1; let was = this.pelvis, V = this.bodyV || [0, 0, 0];
    for (let i = 0, m = Math.max(1, Math.ceil(dt / 0.009)), h = dt / m; i < m; i++) for (let q = 0; q < 3; q++) { V[q] += (w * w * (sol.p[q] - this.pelvis[q]) - 2 * z * w * V[q]) * h; if (!q) this.pelvis = this.pelvis.slice(); this.pelvis[q] += V[q] * h; }
    this.pelvis = this.offWall(this.pelvis);
    this.swing(dt);
    // planted limbs are law: if the smoothing lags, pull the body back into reach of them
    for (let it = 0; it < 10; it++) for (const q of LIMBS) { const L = this.limb[q]; if (L.free || this.inAir(q)) continue;
      const v = sub(L.p, this.jointOf(q, this.pelvis)), d = len(v), M = isHand(q) ? ARM : LEG; if (d > M) this.pelvis = add(this.pelvis, v, 1 - M / d); }
    { const off = this.offWall(this.pelvis), ok = LIMBS.every(q => { const L = this.limb[q]; return L.free || this.inAir(q) || len(sub(L.p, this.jointOf(q, off))) <= (isHand(q) ? ARM : LEG) * 1.005; }); if (ok) this.pelvis = off; }      // (and off the wall again, if that keeps them all in reach)
    this.bodyV = [0, 1, 2].map(q => clamp((this.pelvis[q] - was[q]) / Math.max(1e-4, dt), -8, 8));
    for (const q of LIMBS) { const L = this.limb[q]; if (L.free && !isHand(q)) L.p = lerp3(L.p, this.hangFoot(q), 1 - Math.exp(-dt * 12)); }
    for (const q of LIMBS) if (this.inAir(q)) {       // a limb in the air stays on the end of its arm or leg
      const L = this.limb[q], J = this.jointOf(L.k, this.pelvis), v = sub(L.p, J), d = len(v), M = isHand(L.k) ? ARM : LEG;
      if (d > M) L.p = add(J, v, M / d);
    }
  }
  // Swinging off the hands: the body turns about the shoulders like the weight it is (this.roll: + the legs out to your left), and settles; quickly with a foot on.
  swing(dt) { const on = !(this.limb.lf.free && this.limb.rf.free), w = on ? 9 : 5.4, z = on ? 1 : 0.2; let a = this.roll || 0, v = this.rollV || 0;
    for (let i = 0; i < 4; i++) { v += (-w * w * a - 2 * z * w * v) * dt / 4; a += v * dt / 4; } this.roll = Math.abs(a) < 1e-4 && Math.abs(v) < 1e-3 ? 0 : clamp(a, -0.6, 0.6); this.rollV = v; }
  // where a foot hangs, with nothing under it: below its hip, the knee a little bent, one a little behind the other, trailing the swing; never in the wall
  hangFoot(k, P = this.pelvis) { const s = isLeft(k) ? -1 : 1, R = this.right(), n = this.normal, r = this.roll || 0; return add(add(add(P, R, s * 0.1 - r * 0.75), [0, -LEG * (s > 0 ? 0.9 : 0.84), 0]), n, s > 0 ? 0.02 : 0.1); }
  stepMount(dt) {
    const f = Math.min(1, this.t / this.mountDur), e = ease(f); this.effort = 1;
    const lead = this.limb.lh.to && this.limb.rh.to && this.limb.lh.to[1] > this.limb.rh.to[1] ? 'lh' : 'rh', first = this.limb.lf.to && this.limb.rf.to && this.limb.lf.to[1] > this.limb.rf.to[1] ? 'rf' : 'lf';
    for (const k of LIMBS) { const L = this.limb[k]; if (!L.to) continue; const [a, b] = this.mountDur > 1.2 ? (isHand(k) ? [0, 0.65] : [0.35, 1]) : isHand(k) ? (k === lead ? [0.44, 0.84] : [0, 0.34]) : k === first ? [0.18, 0.5] : [0.68, 1], ff = clamp((f - a) / (b - a), 0, 1), e2 = ease(ff); L.f = ff >= 1 ? 1 : ff * 0.8;
      const p = add(lerp3(L.from, L.to, e2), [L.hold.n[0], 0, L.hold.n[1]], Math.sin(ff * Math.PI) * 0.1);
      if (!isHand(k) && this.mountDur < 1.2 && ff <= 0) p[1] = L.from[1] + 0; L.p = p; }
    const sol = this.solve(this.ends()), up = ease(clamp((f - 0.36) / 0.5, 0, 1)), over = ease(clamp(f / 0.5, 0, 1));      // (in to the wall as the hands go on; up once a foot's on it to push with)
    this.pelvis = lerp3(this.mountFrom, sol.p, over); this.pelvis[1] = this.mountFrom[1] + (sol.p[1] - this.mountFrom[1]) * (this.mountDur > 1.2 ? e : up) - (this.mountDur > 1.2 ? 0 : 0.07 * Math.sin(clamp(f / 0.5, 0, 1) * Math.PI));
    if (f >= 1) { for (const k of LIMBS) { const L = this.limb[k]; L.f = 1; L.dur = 0; if (L.to) L.p = L.to.slice(); } this.state = 'hold'; this.bodyV = [0, 0, 0]; this.restY = this.pelvis[1]; }
  }
  onGround() { const { lf, rf } = this.limb; return lf.hold?.kind === 'ground' && rf.hold?.kind === 'ground'; }
  getOff() { const n = this.normal, y = Math.min(this.limb.lf.hold.p[1], this.limb.rf.hold.p[1]); this.done = { kind: 'walk', pos: [this.pelvis[0] + n[0] * 0.25, y, this.pelvis[2] + n[2] * 0.25], facing: Math.atan2(-n[0], -n[2]) }; }
  fall(input, slipped = false) { const n = this.normal; this.done = { kind: 'fall', slipped, pos: [this.pelvis[0], this.pelvis[1] - BODY.hipHeight, this.pelvis[2]], vel: [n[0] * 1.1, slipped ? -0.5 : 0.2, n[2] * 1.1], facing: Math.atan2(-n[0], -n[2]) }; }

  // ---- leap: gather, let go with everything, fly, catch with both hands; the feet find holds after
  startLeap(input) {
    const dir = this.dirOf(input), { R, right } = dir, up = input.fwd || (right ? 0 : 1), H = this.limb;
    if (input.tired) { this.blocked = 'too tired to leap'; return false; }
    if (right && this.atCorner()) { const q = this.leapAcross(R, right); if (q) { this.beginLeap(q.lh, q.rh, q.far); return true; } }
    // Down and jump: push off backward. To the wall behind you if there's one in range; if not, it's a clean drop away from this one.
    if (input.fwd < 0 && !right) { const q = this.leapBack(); if (q) { this.beginLeap(q.lh, q.rh, true, q.face); return true; } if (!this.onGround()) { const n = this.normal; this.done = { kind: 'fall', pos: [this.pelvis[0], this.pelvis[1] - BODY.hipHeight, this.pelvis[2]], vel: [n[0] * 4.5, 2.6, n[2] * 4.5], facing: Math.atan2(n[0], n[2]) }; return true; } }
    const hy = Math.max(H.lh.hold.p[1], H.rh.hold.p[1]), cx = lerp3(H.lh.hold.p, H.rh.hold.p, 0.5);
    let best = null, bs = Infinity;
    const want = add(add(cx, [0, 1, 0], up > 0 ? 1.5 : up < 0 ? -1.4 : 0.2), R, right * 1.5);
    this.candidates(want, 1.3, 1.3, h => {
      if (h.kind === 'ground' || h.foot || h.face !== this.face) return;
      const dy = h.y - hy, s = len(sub(h.p, want));
      if (Math.hypot(dot(sub(h.p, cx), R), dy) < 0.9 || dy > 2.2 || dy < -2.2) return;
      if (s < bs) { bs = s; best = h; }
    });
    if (!best) return false;
    // the partner hold on the same row, a shoulder's width away
    let other = null, od = Infinity;
    if (best.kind === 'corner') holdsNear(this.world, best.face, best.a, best.y - CORNER_STEP, 0.02, 0.05, h => { if (h.kind === 'corner') other = h; });     // (up an arris: both hands on it, one a little lower)
    if (!other) holdsNear(this.world, best.face, best.a, best.y, 0.7, 0.01, h => { const d = Math.abs(Math.abs(h.a - best.a) - 0.45); if (h.a !== best.a && d < od) { od = d; other = h; } });
    if (!other) return false;
    const leftFirst = dot(sub(best.p, other.p), R) < 0;
    let [L, Rr] = leftFirst ? [best, other] : [other, best];
    if (best.kind === 'corner' && this.sideFace && !this.face.tower) {      // (up an arete the near hand catches round the edge, on the other side of it)
      const lo = Math.min(best.y, other.y), hi = Math.max(best.y, other.y), on = this.face === best.face, near = this.nearHand; let round = null;
      holdsNear(this.world, this.sideFace, best.a > best.face.w / 2 ? 0.05 : this.sideFace.w - 0.05, hi, 0.1, 0.05, h => { if (h.kind === 'corner') round = h; });
      if (on && round) { const mine = best.y === lo ? best : other; if (near === 'lh') { L = round; Rr = mine; } else { L = mine; Rr = round; } }
    }
    this.beginLeap(L, Rr);
    return true;
  }
  // From a corner or a pipe, across open wall to the next corner or pipe your way: on this wall, round to the next, or over the gap to another building.
  leapAcross(R, right, MAX = 8) {
    const H = this.limb, here = lerp3(H.lh.hold.p, H.rh.hold.p, 0.5), opts = []; let best = null;
    const faces = new Set(); facesNear(this.world, here[0], here[1], here[2], MAX, f => faces.add(f));
    for (const f of faces) { if (f.n[0] * this.normal[0] + f.n[1] * this.normal[2] < -0.3) continue;
      holdsNear(this.world, f, aOf(f, here[0], here[2]), here[1] + 0.35, MAX + 1, 1.8, h => {
        if (h.kind !== 'corner' && h.kind !== 'pipe') return;
        const d = sub(h.p, here), side = (d[0] * R[0] + d[2] * R[2]) * right, flat = Math.hypot(d[0], d[2]);
        if (side < 1.1 || flat > MAX || flat < 1.1 || Math.abs(d[1]) > 1.8) return;       // ...has to be across a gap, your way
        opts.push([flat + Math.abs(d[1] - 0.35) * 0.6, h]);
      }); }
    opts.sort((a, b) => a[0] - b[0]); for (const [, h] of opts) if (this.clearTo(h)) { best = h; break; }
    if (!best) return null;
    // the other hand: the same pipe or edge, a little lower
    let other = null; holdsNear(this.world, best.face, best.a, best.y - CORNER_STEP, 0.02, 0.05, h => { if (h.kind === best.kind) other = h; });
    if (!other) holdsNear(this.world, best.face, best.a, best.y + CORNER_STEP, 0.02, 0.05, h => { if (h.kind === best.kind) other = h; });
    if (!other) return null;
    const rFirst = right > 0;     // the leading hand gets there first and higher
    return { lh: rFirst ? other : best, rh: rFirst ? best : other, far: true };
  }
  // Nothing built in the way of the body, from here to hanging off that hold
  clearTo(h) { const A = this.pelvis, B = [h.p[0] + h.n[0] * 0.45, h.p[1] - 0.8, h.p[2] + h.n[1] * 0.45], d = len(sub(B, A)), m = Math.ceil(d / 0.25);
    for (let i = 1; i < m; i++) { const f = i / m; if (f * d < 0.5 || (1 - f) * d < 0.5) continue; const p = lerp3(A, B, f), y = p[1] + 0.8 * f * (1 - f); for (const u of [-0.5, 0.5]) if (this.world.solidAt(p[0], y + u, p[2], 0.12)) return false; } return true; }
  // The wall at your back: nearest face looking at this one, within a long jump, with something to catch a little below you.
  leapBack(MAX = 7.5) {
    const P = this.pelvis, hy = Math.max(this.limb.lh.hold?.p[1] ?? P[1], this.limb.rh.hold?.p[1] ?? P[1]), opts = []; let best = null;
    // (behind either wall you're on: at a corner the body faces the arris, square to neither)
    const backs = [...new Set([this.face, this.limb.lh.hold?.face, this.limb.rh.hold?.face].filter(Boolean))].map(f => [f.n[0], 0, f.n[1]]);
    for (const n of backs) { const faces = new Set(), at = [P[0] + n[0] * MAX * 0.5, P[1], P[2] + n[2] * MAX * 0.5]; facesNear(this.world, at[0], at[1], at[2], MAX * 0.6, f => faces.add(f));
    for (const f of faces) { if (f.n[0] * n[0] + f.n[1] * n[2] > -0.8) continue; const gap = outOf(f, P[0], P[2]); if (gap < 1.2 || gap > MAX) continue;
      holdsNear(this.world, f, aOf(f, P[0], P[2]), hy - 0.5, 3.2, 1.6, h => { if (h.kind === 'ground' || h.foot) return; opts.push([Math.abs(h.y - (hy - 0.5)) + Math.abs(h.a - aOf(f, P[0], P[2])) + gap * 0.2 + (h.kind === 'pipe' || h.kind === 'corner' ? -0.3 : 0), h]); }); } }
    opts.sort((a, b) => a[0] - b[0]); for (const [, h] of opts) if (this.clearTo(h)) { best = h; break; }
    if (!best) return null;
    let other = null, od = Infinity; if (best.kind === 'pipe' || best.kind === 'corner') holdsNear(this.world, best.face, best.a, best.y - CORNER_STEP, 0.02, 0.05, h => { if (h.kind === best.kind) other = h; });
    if (!other) holdsNear(this.world, best.face, best.a, best.y, 0.7, 0.01, h => { const d = Math.abs(Math.abs(h.a - best.a) - 0.45); if (h.a !== best.a && d < od) { od = d; other = h; } });
    if (!other) return null;
    // left and right as you'll be facing that wall
    const r = [best.face.n[1], 0, -best.face.n[0]], leftFirst = dot(sub(best.p, other.p), r) < 0;
    return { lh: leftFirst ? best : other, rh: leftFirst ? other : best, face: best.face };
  }
  // The leap: the hips sink onto long arms and the knees load, away from where you're going; the legs drive, hands still on and pulling, till they're
  // nearly straight; off; the hands come down past the chest and reach, the leading one first, the legs trail, then draw up; caught on bent arms that
  // give, the body swinging under them; then the feet come in (step(): loose).
  beginLeap(lh, rh, far = false, turnFace = null) {
    lh = this.real(lh); rh = this.real(rh);
    if(!lh || !rh){this.blocked='no solid handhold';return false;}
    const n0 = this.normal.slice(), R = this.right(), H = this.limb, P = this.pelvis.slice(); if (turnFace) this.normal = [turnFace.n[0], 0, turnFace.n[1]]; else { const x = lh.n[0] + rh.n[0], z = lh.n[1] + rh.n[1], l = Math.hypot(x, z); if (l > 0.3) this.normal = [x / l, 0, z / l]; }
    this.leapFaces = new Set([lh.face, rh.face]);
    const sol = this.solve({ lh: this.endOf('lh', lh), rh: this.endOf('rh', rh), lf: null, rf: null }), n1 = this.normal; this.normal = n0;
    const to = add(add(sol.p, [0, 1, 0], 0.09), n1, 0.06), side = clamp(dot(sub(to, P), R), -4, 4), turned = !!turnFace;
    // how far it can sink: the arms straight, the knees well bent
    let sink = 0; const low = d => add(add(add(P, [0, -1, 0], d), R, -Math.sign(side) * Math.min(0.12, Math.abs(side) * 0.1)), n0, turned ? -0.05 : 0.05);
    for (let d = 0.05; d <= 0.3; d += 0.05) { const q = low(d); if (['lh', 'rh'].some(k => len(sub(H[k].p, this.jointOf(k, q))) > ARM * 1.0) || ['lf', 'rf'].some(k => !H[k].free && q[1] - BODY.hipDown - H[k].p[1] < 0.36)) break; sink = d; }
    const A = low(sink), feet = !H.lf.free || !H.rf.free, g = 9.81; let off = add(A, [0, 1, 0], 0.4), v = null, T = 0;
    for (let i = 0; i < 4; i++) {
      const dy = to[1] - off[1], dist = Math.hypot(to[0] - off[0], to[2] - off[2]), apex = Math.max(0.1, dy + (far ? 0.12 : 0.05)), vUp = Math.sqrt(2 * g * apex); let t = vUp / g + Math.sqrt(Math.max(0, 2 * (apex - dy) / g)), vy = vUp;
      if (dist / t > 6.2) { t = dist / 6.2; vy = (dy + 0.5 * g * t * t) / t; }     // a long leap is a real arc, not a dart
      T = t; v = [(to[0] - off[0]) / t, vy, (to[2] - off[2]) / t]; const l = len(v); let s = feet ? 0.5 : 0.3;
      // off when the standing leg is straight
      for (; s > 0.12; s -= 0.03) { const q = add(A, v, s / l); if (['lf', 'rf'].some(k => !H[k].free && len(sub(H[k].p, add(q, [0, -BODY.hipDown, 0]))) < LEG * 1.0) || !feet) break; } off = add(A, v, s / l);
    }
    const lead = turned ? 'rh' : Math.abs(side) > 0.6 ? (side > 0 ? 'rh' : 'lh') : lh.p[1] > rh.p[1] + 0.05 ? 'lh' : 'rh';
    this.leap = { lh, rh, t: 0, lead, gather: far ? 0.22 : 0.19, drive: clamp(1.9 * len(sub(off, A)) / len(v), 0.12, 0.26), air: T, from: P, v0: (this.bodyV || [0, 0, 0]).slice(), low: A, off, v, to, n0, n1, turned, side, rel: {}, out: far && !turned ? 0.1 : 0.14, want: sol.p };
    this.state = 'leap'; this.t = 0; this.moving = this.also = null; this.lookAt = (lead === 'lh' ? lh : rh).p; this.roll ||= 0; this.rollV = 0;
  }
  stepLeap(dt, input) {
    const q = this.leap, H = this.limb, was = this.pelvis; q.t += dt; this.effort = 1; const R = this.right(), tA = q.gather, tB = tA + q.drive, sgn = Math.abs(q.side) > 0.5 ? Math.sign(q.side) : 0;
    const herm = (a, va, b, vb, T, u) => { const u2 = u * u, u3 = u2 * u; return [0, 1, 2].map(i => (2 * u3 - 3 * u2 + 1) * a[i] + (u3 - 2 * u2 + u) * va[i] * T + (-2 * u3 + 3 * u2) * b[i] + (u3 - u2) * vb[i] * T); };
    const ez = (a, b, u) => a + (b - a) * ease(clamp(u, 0, 1));
    if (q.t < tB) {     // on the wall still: down, then up
      if (q.t < tA) { const u = q.t / tA; this.pelvis = herm(q.from, q.v0.map(v => clamp(v, -1, 1)), q.low, [0, 0, 0], tA, u); this.roll = ez(this.roll, -sgn * 0.1, dt * 10); this.arch = ez(0, 0.1, u); }
      else { const u = (q.t - tA) / q.drive; this.pelvis = herm(q.low, [0, 0, 0], q.off, q.v, q.drive, u); this.arch = ez(0.1, -0.12, u); this.roll = ez(-sgn * 0.1, sgn * 0.12, u); if (q.turned) this.face2(q, 0.22 * ease(u)); }
      // the toes push till the leg's straight, then come away
      for (const k of ['lf', 'rf']) { const L = H[k], J = this.jointOf(k, this.pelvis), v = sub(L.p, J), d = len(v); if (d > LEG * 0.995) { L.p = add(J, v, LEG * 0.995 / d); L.hold = null; L.free = true; } }
      return;
    }
    const f = Math.min(1, (q.t - tB) / q.air), T = f * q.air;
    if (!q.flew) { q.flew = true; for (const k of LIMBS) { q.rel[k] = this.toBody(sub(H[k].p, this.pelvis)); H[k].hold = null; H[k].f = 0; if (!isHand(k)) H[k].free = true; } }
    if (q.turned) this.face2(q, 0.22 + 0.78 * ease(clamp(f / 0.8, 0, 1))); else this.face2(q, ease(f));
    this.pelvis = [q.off[0] + q.v[0] * T, q.off[1] + q.v[1] * T - 4.905 * T * T, q.off[2] + q.v[2] * T];
    if (!q.turned) this.pelvis = add(this.pelvis, this.normal, q.out * Math.sin(f * Math.PI));      // (out from the wall on the way, clear of what stands out of it)
    if (f > 0.7) this.pelvis = this.offWall(this.pelvis);
    this.arch = f < 0.5 ? ez(-0.12, 0.05, f * 2) : ez(0.05, 0, f * 2 - 1); this.roll = f < 0.35 ? ez(sgn * 0.12, sgn * 0.26, f / 0.35) : ez(sgn * 0.26, -sgn * 0.1, (f - 0.35) / 0.65);      // (off it leaning into the way you're going; the legs catch up and go by)
    const R2 = this.right(), F = [-this.normal[0], 0, -this.normal[2]];
    for (const k of ['lh', 'rh']) {     // down past the chest, then out ahead to the hold
      const s = isLeft(k) ? -1 : 1, first = k === q.lead, a = first ? 0.04 : 0.16, b = first ? 0.8 : 0.97, g = clamp((f - a) / (b - a), 0, 1), J = this.jointOf(k, this.pelvis, R2), tgt = this.endOf(k, q[k]);
      const reach = (() => { const v = sub(tgt, J), d = len(v); return d > ARM * 0.97 ? add(J, v, ARM * 0.97 / d) : tgt; })(), r0 = add(this.pelvis, this.fromBody(q.rel[k])), mid = add(add(add(J, F, 0.3), R2, s * 0.06), [0, first ? 0.12 : -0.08, 0]);
      const w = 1 - g, u = ease(g), wu = 1 - u; let p = [0, 1, 2].map(i => wu * wu * r0[i] + 2 * wu * u * mid[i] + u * u * reach[i]); void w; const v = sub(p, J), d = len(v); if (d > ARM * 0.985) p = add(J, v, ARM * 0.985 / d);
      const o = outOf(q[k].face, p[0], p[2]); if (o < 0.07 && o > -0.5 && g < 1 && !q.turned) p = add(p, [q[k].face.n[0], 0, q[k].face.n[1]], 0.07 - o);      // (in front of the wall, not through it)
      H[k].p = p; H[k].reach = g; }
    for (const k of ['lf', 'rf']) {     // the leg that drove trails straight, the other comes up bent; both draw up and in to meet the wall
      const s = isLeft(k) ? -1 : 1, drove = sgn ? s === -sgn : k[0] !== q.lead[0], J = this.jointOf(k, this.pelvis, R2), l = len(q.v), back = q.v.map(c => -c / l);
      const A0 = drove ? add(add(J, back, LEG * 0.9), [0, -0.1, 0]) : add(add(add(J, [0, -1, 0], LEG * 0.56), F, 0.2), R2, s * 0.06), B0 = add(add(add(J, [0, -1, 0], LEG * (drove ? 0.8 : 0.66)), F, q.turned ? 0.3 : 0.12), R2, s * 0.05 + sgn * 0.12), w = ease(clamp((f - 0.4) / 0.45, 0, 1));
      let p = lerp3(H[k].p, lerp3(A0, B0, w), 1 - Math.exp(-dt * 13)); p = add(p, sub(this.pelvis, was), Math.exp(-dt * 13)); const v = sub(p, J), d = len(v); if (d > LEG * 0.98) p = add(J, v, LEG * 0.98 / d);
      const fc = q.lh.face, o = outOf(fc, p[0], p[2]); if (o < 0.2 && o > -0.4 && (!q.turned || f > 0.6)) p = add(p, [fc.n[0], 0, fc.n[1]], 0.2 - o); H[k].p = p; }
    if (f >= 1) {
      if (input.exhausted) { this.leapFaces = null; for (const k of ['lh', 'rh']) H[k].hold = q[k]; this.fall(input, true); return; }
      for (const k of ['lh', 'rh']) { const L = H[k]; L.hold = q[k]; L.to = this.endOf(k, q[k]); L.p = L.to.slice(); L.from = L.p; L.f = 1; L.dur = 0; L.free = false; L.reach = 0; }
      const vy = q.v[1] - 9.81 * q.air, vs = dot([q.v[0], 0, q.v[2]], R2);
      this.state = 'hold'; this.leap = null; this.moving = null; this.caught = 1; this.face = q.lh.face; this.turnTo = null; this.leapFaces = null; this.normal = q.n1;
      if (!this.face.tower && q.lh.face !== q.rh.face) { const nf = this.faceOf(q.lh, q.rh); if (nf) this.face = nf; }
      this.arch = 0; this.bodyV = [0, Math.min(-0.9, vy * 0.8), 0]; this.rollV = clamp(-vs * 0.62, -3, 3); this.hangFor = Math.abs(vs) > 1.2 ? 0.55 : 0.3; this.since = 0; this.cycle = 0; this.restY = null;
    }
  }
  // (which side of an edge you're on, with a hand on each: the face whose hand is the near one's other)
  faceOf(a, b) { return this.nearHand && this.sideFace ? (a.face === this.sideFace ? b.face : a.face) : null; }
  face2(q, e) { const a0 = Math.atan2(q.n0[0], q.n0[2]), a1 = Math.atan2(q.n1[0], q.n1[2]); let d = a1 - a0; d = Math.atan2(Math.sin(d), Math.cos(d)); if (q.turned && Math.abs(d) > 2.6) d = Math.abs(d); const a = a0 + d * e; this.normal = [Math.sin(a), 0, Math.cos(a)]; }
  toBody(v) { const R = this.right(), n = this.normal; return [dot(v, R), v[1], -dot(v, n)]; }
  fromBody(b) { const R = this.right(), n = this.normal; return [R[0] * b[0] - n[0] * b[2], b[1], R[2] * b[0] - n[2] * b[2]]; }

  // ---- top-out: over the parapet onto whatever's up there
  startTop() {
    const { lh, rh } = this.limb;
    // both hands on the top; or one, with the other just under it (round a corner, a course below): a body mantles off one hand on the edge
    const T = lh.hold?.kind === 'top' ? lh : rh.hold?.kind === 'top' ? rh : null, O = T === lh ? rh : lh;
    if (!T || (O.hold?.kind !== 'top' && !(O.hold && T.hold.y - O.hold.p[1] < 0.6))) return false;
    const n = T.hold.n, y = T.hold.y, c = O.hold.kind === 'top' ? lerp3(lh.hold.p, rh.hold.p, 0.5) : T.hold.p.slice(), W = this.world;
    // where you end up standing: in from the edge, and clear of everything up there (at a corner the other side's parapet is right beside you: along from it)
    let stand = null, g = 0, sb = Infinity; for (const d of [0.75, 0.9, 1.05]) for (const a of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6, 0.8, -0.8]) {
      const x = c[0] - n[0] * d + n[1] * a, z = c[2] - n[1] * d - n[0] * a, h = W.groundAt(x, z, y + 0.2).h, r = Math.abs(h - y) > 0.8 ? null : W.resolve(x, z, h + 0.02), q = (d - 0.75) + Math.abs(a); if (r && Math.hypot(r[0] - x, r[1] - z) < 0.02 && q < sb && stays(W, x, z, h) < 0.06) { sb = q; stand = [x, y, z]; g = h; } }
    if (!stand) for (const d of [0.75, 0.55, 0.4, 0.95]) for (const a of [0, 0.3, -0.3, 0.6, -0.6]) {      // (no room to spare: a strip of roof at the foot of a dome: wherever you fit, pressed up against it)
      let x = c[0] - n[0] * d + n[1] * a, z = c[2] - n[1] * d - n[0] * a, h = W.groundAt(x, z, y + 0.2).h, mv = 1; if (Math.abs(h - y) > 0.8) continue;
      for (let i = 0; i < 20 && mv > 0.005; i++) { const r = W.resolve(x, z, h + 0.02); mv = Math.hypot(r[0] - x, r[1] - z); x = r[0]; z = r[1]; }
      const h2 = W.groundAt(x, z, y + 0.2).h, q = Math.abs(d - 0.75) + Math.abs(a) + Math.abs(-(x - c[0]) * n[0] - (z - c[2]) * n[1] - d) + mv * 8; if (Math.abs(h2 - h) < 0.1 && q < sb && stays(W, x, z, h2) < 0.5) { sb = q; stand = [x, y, z]; g = h2; } }
    if(W.climbContact && !this.face.tower && (!stand || !W.climbContact.stand([stand[0],g,stand[2]]))){
      this.blocked='nothing to stand on up there';
      return false;
    }
    if (!stand) { stand = [c[0] - n[0] * 0.75, y, c[2] - n[1] * 0.75]; g = W.groundAt(stand[0], stand[2], y + 0.2).h; }
    if (Math.abs(g - y) > 0.8 || W.ceilingAt(stand[0], stand[2], g) < g + 1.9 || W.solidAt(stand[0], g + 1.2, stand[2], 0.25)) { this.blocked = 'nothing to stand on up there'; return false; }
    const lead = this.limb.rf.p[1] >= this.limb.lf.p[1] ? 'rf' : 'lf', trail = lead === 'rf' ? 'lf' : 'rf', R = this.right(), s = lead === 'lf' ? -1 : 1;
    // the edge itself as it's really there, and the hands a shoulder apart on it, clear of a corner
    const F = T.hold.face, ts = Math.sign(F.t[0] * n[1] - F.t[1] * n[0]) || 1, yT = T.hold.felt?.ledge ? T.hold.felt.E[1] : y, aT = T.hold.a, Tk = T === lh ? 'lh' : 'rh', Ok = T === lh ? 'rh' : 'lh';
    const mid = F.w < 0.8 ? F.w / 2 : clamp(aT - ts * (T === lh ? -1 : 1) * 0.22, 0.34, F.w - 0.34), along = da => [F.t[0] * da, 0, F.t[1] * da], place = (a, press) => { const d = along(a - aT), h = { ...T.hold, a, p: add(T.hold.p, d), press, twin: undefined }; if (h.felt?.E) h.felt = { ...h.felt, E: add(h.felt.E, d) }; return h; };
    const spot = k => mid + ts * (isLeft(k) ? -1 : 1) * 0.22, edge = add(T.hold.felt?.ledge ? T.hold.felt.E : T.hold.p, along(mid - aT)); edge[1] = yT;
    const keep = k => ({ t0: 0, t1: 0, p: this.limb[k].p.slice(), hold: this.gripHold(k, this.limb[k].hold) }), hook = k => { const h = place(spot(k), false); return { p: this.endOf(k, h), hold: h }; }, press = k => { const h = place(spot(k), true); return { p: [h.p[0], yT + 0.06, h.p[2]], hold: h }; };
    const hands = { [Tk]: [keep(Tk), { t0: 0.43, t1: 0.54, ...press(Tk) }], [Ok]: [keep(Ok)] };
    if (O.hold.kind !== 'top') { const h = hook(Ok); if ((h.hold.a - aT) * ts * (isLeft(Ok) ? -1 : 1) > 0.16) hands[Ok].push({ t0: 0.02, t1: 0.17, ...h }); }      // (the hand left below comes up beside the other first)
    hands[Ok].push({ t0: 0.33, t1: 0.44, ...press(Ok) });
    // where the leading foot lands: just in from the edge, on whatever's there (a parapet's top, or the roof)
    const E2 = [edge[0] - n[0] * 0.1 + R[0] * s * 0.06, edge[2] - n[1] * 0.1 + R[2] * s * 0.06], gr = W.groundAt(E2[0], E2[1], yT + 0.2).h, plantY = Math.abs(gr - yT) < 0.15 ? gr : yT, drop = yT - g;
    this.topOut = { t: 0, dur: drop > 0.3 ? 2.3 : 2.0, from: this.pelvis.slice(), stand: [stand[0], g, stand[2]], edge, y: yT, n, lead, trail, off: lead === 'rf' ? 'rh' : 'lh', drop, plant: [edge[0] + n[0] * 0.01 + n[1] * s * 0.06, plantY + BODY.ankle, edge[2] + n[1] * 0.01 - n[0] * s * 0.06], feet: { lf: this.limb.lf.p.slice(), rf: this.limb.rf.p.slice() }, hands };
    this.state = 'top'; return true;
  }
  // Over the edge, the way a person heaves up: hung from both hands hooked over it, pulled up while the feet walk up the wall; as the chest
  // comes over, the hands turned over one at a time to press down on it; the arms pressed straight; a foot up on it between them; stood up
  // through that leg, the other foot carried past; and, where the roof's lower than the wall round it, down behind. The hips stay
  // outside the edge until they're above it, so nothing passes through anything.
  stepTop(dt) {
    const q = this.topOut; q.t += dt; this.effort = 1;
    const tf = Math.min(1, q.t / q.dur), f = tf + 0.09 * Math.sin(Math.PI * tf), n = [q.n[0], 0, q.n[1]], R = [n[2], 0, -n[0]], E = q.edge;      // (in the wall's own frame: at a corner the body was turned to the arris, and squares up to the wall as it goes over)
    { q.n0 = q.n0 || this.normal.slice(); const e = seg(f, 0, 0.4), xx = q.n0[0] + (n[0] - q.n0[0]) * e, zz = q.n0[2] + (n[2] - q.n0[2]) * e, l = Math.hypot(xx, zz) || 1; this.normal = [xx / l, 0, zz / l]; }
    const at = (out, up, side = 0) => [E[0] + n[0] * out + R[0] * side, q.y + up, E[2] + n[2] * out + R[2] * side];
    const start0 = sub(q.from, E), o0 = start0[0] * n[0] + start0[2] * n[2], y0 = q.from[1] - q.y, endUp = q.stand[1] - q.y + BODY.hipHeight, sd = sub(q.stand, E), outEnd = sd[0] * n[0] + sd[2] * n[2], sideEnd = sd[0] * R[0] + sd[2] * R[2], side0 = dot(sub(q.from, E), R);
    // the hips and the lean of the back: [f, out from the edge, up from it, lean]
    const low = q.drop > 0.3, K = [[0, o0, y0, 0], [0.12, Math.max(0.37, o0 * 0.6 + 0.15), y0 + 0.04, 0], [0.36, 0.4, -0.3, 0.2], [0.5, 0.37, -0.03, 0.45], [0.6, 0.31, 0.14, 0.62], [0.71, 0.17, 0.38, 0.78], [0.83, -0.16, low ? 0.74 : 0.72, 0.45], [1, outEnd, endUp, 0]];
    const P = spline(K, f); this.pelvis = at(P[0], P[1], side0 * (1 - seg(f, 0, 0.5)) + sideEnd * seg(f, 0.6, 1)); q.lean = Math.max(0, P[2]);
    const sideOf = k => isLeft(k) ? -1 : 1, onTop = k => add(add(q.stand, R, sideOf(k) * 0.11), [0, BODY.ankle, 0]);
    const bez = (a, c, b, v) => { const w = 1 - v; return [0, 1, 2].map(i => w * w * a[i] + 2 * w * v * c[i] + v * v * b[i]); };
    // the feet: up the wall a step each as you pull, then the leading one onto the top, and the other past it to where you stand. A foot on the
    // wall is on the ball of it (toe), on the top flat.
    for (const k of [q.lead, q.trail]) { const L = this.limb[k], lead = k === q.lead, s = sideOf(k) * 0.13; L.hold = null; L.f = 1;
      const w0 = lead ? 0.08 : 0.24, up1 = lead ? -0.98 : -0.78, wall = at(0.2, Math.max(up1, q.feet[k][1] - q.y), s), a = seg(f, w0, w0 + 0.16), t0 = lead ? 0.53 : low ? 0.76 : 0.74, t1 = lead ? 0.66 : low ? 0.96 : 0.9, u = seg(f, t0, t1);
      let p = add(lerp3(q.feet[k], wall, a), n, Math.sin(a * Math.PI) * 0.07), toe = add(add(p, n, -0.125), [0, 0.045, 0]), tk = a > 0 && a < 1 ? 0.6 : 1;
      if (!lead) { const b = seg(f, 0.58, 0.76); if (b > 0) { p = add(add(p, n, 0.3 * b), [0, 1, 0], 0.22 * b); tk *= 1 - b; } const J = add(this.pelvis, [0, -BODY.hipDown, 0]), d = len(sub(p, J)); if (d > LEG * 0.98) { p = add(J, sub(p, J), LEG * 0.98 / d); tk = clamp(1 - (d / LEG - 0.98) / 0.15, 0, 1); } if (u <= 0) q.swing = p.slice(); }      // (left behind as the body goes up, it hangs)
      if (u > 0) { const to = lead ? q.plant : onTop(k), from = lead ? wall : q.swing || p; p = bez(from, lead ? at(0.34, 0.42, s) : at(low ? 0.12 : 0.3, low ? 1.15 : 0.75, s), to, u); tk = u > 0.75 ? (u - 0.75) * 4 : Math.max(0, 1 - u * 5); }
      if (lead) { const w = seg(f, low ? 0.83 : 0.86, 1); if (w > 0) p = add(lerp3(q.plant, onTop(k), w), [0, 1, 0], Math.sin(w * Math.PI) * (low ? 0.34 : 0.08)); }
      if (u > 0) toe = add(add(p, n, -0.14), [0, -0.045, 0]);
      L.p = p; L.toeAt = { toe, k: tk }; L.clear = f < 0.78 ? { E, n, y: q.y } : null; }
    // the hands: hooked over the edge, then turned over to press on it, the one you were hanging by last, then off as the body goes past them
    for (const k of ['lh', 'rh']) { const L = this.limb[k], H = q.hands[k], s = isLeft(k) ? -1 : 1; let i = 0; while (i < H.length - 1 && f >= H[i + 1].t0) i++;
      const A = H[i], B = H[i - 1], v = B ? clamp((f - A.t0) / (A.t1 - A.t0), 0, 1) : 1, away = seg(f, k === q.off ? 0.74 : 0.8, k === q.off ? 0.9 : 0.96);
      if (away > 0) { L.hold = null; L.grip = 0; const rest = add(add(add(this.pelvis, R, s * 0.26), [0, -0.06, 0]), n, -0.05); L.p = add(lerp3(H.at(-1).p, rest, away), add(n, R, s), Math.sin(away * Math.PI) * 0.07); continue; }
      L.p = v < 1 ? add(add(lerp3(B.p, A.p, ease(v)), n, Math.sin(v * Math.PI) * 0.06), [0, 1, 0], Math.sin(v * Math.PI) * 0.07) : A.p;
      L.hold = v < 0.3 && B ? B.hold : A.hold; L.grip = v < 0.3 ? 1 - v / 0.3 : clamp((v - 0.6) / 0.4, 0, 1); L.busy = v < 1; }
    // nothing reaches further than it can: a limb that would comes in as far as it has to
    const L0 = Math.hypot(q.lean, 1), sh = add(this.pelvis, [-n[0] * q.lean / L0, 1 / L0, -n[2] * q.lean / L0], BODY.shoulderUp);
    const within = (p, c, most) => { const d = sub(p, c), l = len(d); return l > most ? add(c, d, most / l) : p; };
    for (const k of ['lf', 'rf']) this.limb[k].p = within(this.limb[k].p, this.pelvis, (BODY.thigh + BODY.shin) * 0.995);
    for (const k of ['lh', 'rh']) this.limb[k].p = within(this.limb[k].p, add(sh, R, (k === 'lh' ? -1 : 1) * BODY.shoulderOut), (BODY.upperArm + BODY.foreArm + BODY.palm) * 0.98);
    this.lookAt = at(-2.5, f < 0.4 ? 0.2 : 0.9);
    if (f >= 1) this.done = { kind: 'walk', pos: q.stand, facing: Math.atan2(-q.n[0], -q.n[1]) };
  }

  // ---- the output: IK targets for any skeleton. World space, y up.
  // { pelvis, right, up (spine), forward (into the wall), chest, lookAt, limbs: { lh|rh|lf|rf: { p, n?, grip (0–1), moving } } }
  // The hold a hand's grip is shaped on. Up an arete the near hand is round the edge, but it takes the edge as a layback does, from this
  // side: palm on this face at the edge, fingers curled round it (from the far side, the fingers would have to point back at the body).
  gripHold(k, h) {
    if (!h || h.kind !== 'corner' || k !== this.nearHand || h.face !== this.sideFace || this.face?.tower) return h || null;
    if (h.twin === undefined) { const f = this.face, A = h.a > h.face.w / 2 ? 0.05 : f.w - 0.05; let t = null; holdsNear(this.world, f, A, h.y, 0.1, 0.02, q => { if (q.kind === 'corner') t = q; }); h.twin = t && this.real(t); }
    return h.twin || h;
  }
  pose() {
    const R = this.right(), f = [-this.normal[0], 0, -this.normal[2]], { lh, rh, lf, rf } = this.limb;
    const hc = lerp3(lh.p, rh.p, 0.5);
    // the spine leans in toward the hands; shoulders tilt with them
    const toHands = sub(hc, this.pelvis), lean = this.state === 'top' ? this.topOut.lean ?? 0 : this.state === 'leap' ? (this.arch || 0) : this.edgeTurn() ? -EDGE_BACK : clamp(dot(toHands, f) / Math.max(0.3, toHands[1]), -0.5, 0.5);
    let up = [f[0] * lean, 1, f[2] * lean]; const ul = len(up); up = [up[0] / ul, up[1] / ul, up[2] / ul];
    const limbs = {};
    for (const k of LIMBS) { const L = this.limb[k]; limbs[k] = { p: L.p.slice(), n: L.hold ? [L.hold.n[0], 0, L.hold.n[1]] : null, grip: L.hold && L.f >= 0.85 ? 1 : L.hold ? (L.f - 0.5) * 2 : 0, moving: this.inAir(k), kind: L.hold?.kind || null, hold: this.gripHold(k, L.hold) }; if (limbs[k].grip < 0) limbs[k].grip = 0;
      if (this.state === 'top') { if (isHand(k)) { limbs[k].grip = L.hold ? L.grip ?? 1 : 0; limbs[k].hold = L.hold; limbs[k].moving = !!L.busy; } else if (L.toeAt) { limbs[k].toe = L.toeAt.toe; limbs[k].toeK = L.toeAt.k; limbs[k].clear = L.clear; } }
      const h = L.hold; if (!isHand(k) && h && h.kind !== 'ground' && !h.face.tower && this.state !== 'leap') {      // the boot on its toe: as the leg above it straightens, the heel comes up
        const T = toeOf(h), J = this.jointOf(k, this.pelvis, R), st = clamp((len(sub(L.p, J)) / LEG - 0.8) / 0.2, 0, 1) * 0.3, c = Math.cos(st), q = this.inAir(k) || this.state === 'mount' ? ease(clamp((L.f - 0.55) / 0.45, 0, 1)) : 1; void c;
        limbs[k].toe = T; limbs[k].toeK = q; limbs[k].ledge = !!h.felt?.ledge; limbs[k].heel = st * q; } }
    // a hand on its way to a hold swings out round the shoulder, never in past it: in a straight line from a low hold to a high one it would
    // brush the shoulder and fold the arm flat (an elbow past 150°); it keeps an arm's bent length off it, out to its own side (not back off the wall:
    // that's behind the body)
    if (this.state === 'hold') for (const k of ['lh', 'rh']) { const L = limbs[k]; if (!L.moving || L.grip >= 1) continue; const J = this.jointOf(k, this.pelvis, R), v = sub(L.p, J), d = len(v), MIN = 0.42;
      if (d < MIN) { const side = isLeft(k) ? -1 : 1, out = d > 1e-4 ? v.map(c => c / d) : [R[0] * side, 0, R[2] * side], dir = add(add(out, R, side * 0.6), f, 0.35), dl = len(dir); L.p = add(J, dir, MIN / dl); } }
    this._shown = { lh: limbs.lh.p, rh: limbs.rh.p, lf: limbs.lf.p, rf: limbs.rf.p };
    return { state: this.state, pelvis: this.pelvis.slice(), right: R, up, forward: f, roll: this.roll || 0, twist: this.twistOf(), tilt: clamp((lh.p[1] - rh.p[1]) * 0.22, -0.3, 0.3), hipTilt: clamp((lf.p[1] - rf.p[1]) * 0.18, -0.25, 0.25), lookAt: this.lookAt || null, limbs };
  }
  // the chest turned with the arm that's reaching (+: the right shoulder forward)
  twistOf() { if (this.state === 'leap') { const a = this.limb.rh.reach || 0, b = this.limb.lh.reach || 0; return clamp((Math.sin(a * Math.PI) - Math.sin(b * Math.PI)) * 0.3, -0.3, 0.3); }
    const L = this.moving && isHand(this.moving) ? this.limb[this.moving] : null; return L ? (isLeft(L.k) ? -1 : 1) * 0.22 * Math.sin(L.f * Math.PI) : 0; }
  get feet() { return [this.pelvis[0], this.pelvis[1] - BODY.hipHeight, this.pelvis[2]]; }
  get facing() { return Math.atan2(-this.normal[0], -this.normal[2]); }
}
