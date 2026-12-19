// Flying a ship in the atmosphere — a real flight model, kept playable.
//   Throttle: set it (W/S) and it stays; Shift is the afterburner.
//   Stick: pitch and roll (mouse, or the arrow keys); rudder on A/D.
//   Wings: lift = ½ρV²·S·CL(α). CL rises with angle of attack up to the critical angle
//   (~15°), then the wing STALLS: lift collapses, drag soars, the nose drops and a wing
//   drops with it. You stall by flying too slowly, or by pulling too hard at any speed.
//   Lift thrusters (VTOL): hover, take off and land vertically. Strong at a standstill,
//   they fade out between ~25 and ~70 m/s as the engines swing aft, so fast flight is
//   wing-borne and the stall is real. (Fighters have weak ones: they want a runway.)
//   Flight assist (X, on by default): levels the wings when you let go, damps the rates,
//   coordinates turns, and in a hover holds your height (Space up, Q down). Off, Space
//   is raw thruster power and nothing catches you.
// Plain numbers throughout; the hull's size comes from its layout, never the model.
import { shipPlan } from '../gen/ships.js';
import { floraNear, felledOf, fellKey } from '../gen/flora.js';
import { rocksNear, ledgesNear, outOfRock, rockSurface } from '../gen/rocks.js';

export const LAND_SPEED = 3, LAND_SINK = 4, LAND_LEVEL = 1.6;   // m/s across and down; worst height difference under the gear (m)
const G = 9.81, RHO0 = 1.15, RHO = RHO0, CEILING = 4e8, SCALE_H = 8500;
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const A_CRIT = 0.27, CL_A = 4.6, CL_MAX = CL_A * A_CRIT;          // stalls past ~15.5°, CLmax ≈ 1.24
const STALL_TAU = 0.3;

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qrot = (q, v) => { const u = [q[0], q[1], q[2]], t = cross(u, v).map(x => x * 2); return add(add(v, t, q[3]), cross(u, t)); };
const qaxis = (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
const qnorm = q => { const l = Math.hypot(...q); return q.map(x => x / l); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// heading f, pitch p (nose up +), roll r (right wing down +) → quaternion Ry(f)·Rx(−p)·Rz(r), as the renderer draws it
export function fromEuler(f, p, r) { return qmul(qmul(qaxis([0, 1, 0], f), qaxis([1, 0, 0], -p)), qaxis([0, 0, 1], r)); }

export class Flight {
  constructor(world, planet, sh, c, facing) {
    this.world = world; this.planet = planet; this.ship = sh;
    this.L = shipPlan(sh.model).layout;
    const L = this.L, F = L.flight || {};
    const top = F.top ?? 160, acc = F.thrust ?? 16;
    this.mass = Math.round(55 * L.W * L.D * L.H);
    this.vs = F.stall ?? clamp(top * 0.24, 28, 60);                       // clean stall speed (m/s)
    this.S = 2 * this.mass * G / (RHO * this.vs * this.vs * CL_MAX);      // the wing area that gives it
    this.tw = F.tw ?? clamp(acc / 42, 0.22, 0.9);                         // thrust-to-weight: transports ~0.3, fighters ~1.1
    this.thrustMax = this.mass * G * this.tw;
    this.cd0 = 2 * this.thrustMax / (RHO * top * top * this.S);           // full dry thrust holds `top`
    this.k = 0.055;
    this.hoverMax = this.mass * G * (F.vtol ?? 1.45);
    this.agility = clamp(F.yaw ?? 0.9, 0.4, 2.4);
    // Rate response and engine spool depend on the airframe, independently of top speed.
    this.response = L.jet ? 1.48 : ['racer','arrow','wraith'].includes(L.cls) ? 1.28 :
      clamp(Math.sqrt(18 / L.D), 0.58, 1.08);
    this.delivered = 0;
    this.top = top;
    this.pos = c.slice(); this.vel = [0, 0, 0]; this.q = fromEuler(facing, 0, 0); this.w = [0, 0, 0];
    this.throttle = 0; this.hover = 0; this.vtol = true; this.assist = true; this.stall = 0; this.aoa = 0; this.slip = 0; this.wobble = 0;
    this.onGround = true; this.impact = 0; this.gload = 1;
    this.syncEuler();
  }
  get fwd() { return qrot(this.q, [0, 0, 1]); }
  get up() { return qrot(this.q, [0, 1, 0]); }
  get left() { return qrot(this.q, [1, 0, 0]); }
  syncEuler() {
    const f = this.fwd, X = this.left, Y = this.up;
    this.facing = Math.atan2(f[0], f[2]); this.pitch = Math.asin(clamp(f[1], -1, 1)); this.roll = Math.atan2(X[1], Y[1]);
  }
  feet(x, z, f = this.facing) {
    const fx = Math.sin(f), fz = Math.cos(f), rx = -Math.cos(f), rz = Math.sin(f), a = this.L.D * 0.32, b = this.L.W * 0.3;
    return [[a, b], [a, -b], [-a, b], [-a, -b]].map(([u, v]) => { const px = x + fx * u + rx * v, pz = z + fz * u + rz * v; return Math.max(this.world.groundAt(px, pz, this.pos[1] + 2, this.ai).h, this.planet.seaLevel); });
  }
  // the top of the highest boulder (or rock standing out of a hillside) under the hull: its middle, its four corners and its nose
  rockUnder(x, z, f = this.facing) {
    if (!this.world.flora) return -Infinity;
    const fx = Math.sin(f), fz = Math.cos(f), rx = -Math.cos(f), rz = Math.sin(f), a = this.L.D * 0.32, b = this.L.W * 0.3; let top = -Infinity;
    for (const [u, v] of [[0, 0], [a, b], [a, -b], [-a, b], [-a, -b], [this.L.D * 0.45, 0]]) { const px = x + fx * u + rx * v, pz = z + fz * u + rz * v, on = q => { if (q.g + q.top <= top || !outOfRock(q, px, pz, 0.3)) return; let h = rockSurface(q, px, pz); if (h === -Infinity) h = rockSurface(q, px, pz, true); if (h > top) top = h; };
      rocksNear(this.planet, px, pz, 0.5, on); ledgesNear(this.planet, px, pz, 0.5, on); }
    return top;
  }
  // input: { throttle: −1..1 (rate of change), pitch, roll, yaw: −1..1, up, down, boost, brake, wind: [x, z] }
  step(dt, inp = {}) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    this.impact = 0; this.belly = false; this.felled = 0; this.struck = null;
    for (let i = 0; i < n; i++) this.sub(dt / n, inp);
    this.syncEuler();
  }
  sub(dt, inp) {
    const m = this.mass, F = this.fwd, U = this.up, X = this.left, y0 = this.pos[1], rho = RHO0 * Math.exp(-Math.max(0, y0 - 3000) / SCALE_H), vac = sstep(12000, 40000, y0), thin = Math.min(1, rho / 0.2);
    const wind = inp.wind && !vac ? [inp.wind[0], 0, inp.wind[1]] : [0, 0, 0];
    // Spatial gusts move through the air-relative velocity calculation. They
    // vanish in a sheltered bay, on the landing gear and outside the atmosphere.
    if (!this.ai && !this.onGround && !vac && inp.wind) {
      const k = Math.min(1.8,Math.hypot(wind[0],wind[2])*.13);
      const phase = this.pos[0]*.018 + this.pos[2]*.011 + y0*.021;
      wind[1] = k*(.54*Math.sin(phase)+.28*Math.sin(phase*2.41));
      wind[0] += k*Math.cos(phase*.69);
      wind[2] += k*.7*Math.sin(phase*1.43);
    }
    this.throttle = clamp(this.throttle + (inp.throttle || 0) * dt * 0.45, -0.6, 1);      // (back through zero is reverse thrust: hold S and it slows you, then backs you)
    if (this.dead) { this.throttle = 0; inp = { ...inp, up: false, down: false, boost: false }; this.assist = false; }     // nothing's answering
    const burner = !!inp.boost && this.throttle > 0.95;
    const va = add(this.vel, wind, -1), V = len(va), vh = V > 0.5 ? norm(va) : F;
    const vf = dot(va, F), vu = dot(va, U), vl = dot(va, X);
    const aoa = V > 2 ? Math.atan2(-vu, Math.max(0.1, vf)) : 0, slip = V > 2 ? Math.asin(clamp(vl / V, -1, 1)) : 0;
    this.aoa = aoa; this.slip = slip;
    const over = Math.abs(aoa) > A_CRIT && vf > this.vs * 0.45 && !this.onGround && rho > 0.08;   // (only with real airflow over the wing)
    this.stall += ((over ? 1 : 0) - this.stall) * Math.min(1, dt / STALL_TAU);
    const attached = CL_A * clamp(aoa, -A_CRIT, A_CRIT);
    const separated = Math.sign(aoa) * 0.7 * Math.abs(Math.sin(2 * aoa));
    const CL = attached * (1 - this.stall) + separated * this.stall;
    const CD = this.cd0 + this.k * CL * CL + 1.2 * this.stall * Math.sin(aoa) ** 2 + 0.4 * Math.abs(Math.sin(slip));
    const qd = 0.5 * rho * V * V, aero = Math.min(1, Math.max(0, vf) / this.vs) ** 2 * thin;
    let force = [0, -m * G * (1 - vac), 0];          // (up in space nothing pulls you down: the ship stays where you leave it)
    if (V > 0.5) {
      const liftDir = norm(add(U, vh, -dot(U, vh)));
      force = add(force, liftDir, qd * this.S * CL);
      force = add(force, vh, -qd * this.S * CD);
      force = add(force, X, -qd * this.S * 0.9 * Math.sin(slip));
    }
    // At speed the wings carry the weight (any wing that can't, the assist trims it with the lift jets): you fly level without sinking, and climb by
    // pulling up. Only across the path, so climbing still costs speed, and only when fast — slow down and the weight comes back on.
    if (V > 0.5 && !this.onGround && !this.dead && !this.ai && !this.vtol) { const fast = sstep(this.vs * 0.7, this.vs * 1.1, V) * (1 - this.stall), w = m * G * (1 - vac) * fast, up = [0, 1, 0], c = dot(up, vh); force = add(force, add(up, vh, -c), w);
      // banked, the wing that holds the weight up leans with it, and the lean turns you: a level, coordinated turn at g·tan(bank), as a real
      // wing gives when it's flown right (up to ~65°; past the knife-edge none of it). Pull, and the turn tightens.
      const sx = cross(up, vh), sl = len(sx);
      if (sl > 0.15) { const S = sx.map(v => v / sl), Lu = cross(vh, S), su = dot(U, S), cu = dot(U, Lu); if (cu > 0) force = add(force, S, w * su / Math.max(cu, 0.42) * sstep(0, 0.25, cu) * sstep(0.15, 0.4, sl)); } }
    const response = this.ai ? 1 : this.response;
    const spool = (Math.abs(this.throttle) < Math.abs(this.delivered) ? 10 : 5) * response;
    this.delivered += (this.throttle - this.delivered) * (1 - Math.exp(-spool * dt));
    if (this.dead || this.ai) this.delivered = this.throttle;
    force = add(force, F, this.thrustMax * this.delivered * (burner ? 1.9 : 1) * (1 + vac * (burner ? 180 : 40)));
    if (inp.brake && !this.onGround && !this.dead && V > 1) {
      const drag = Math.min(16, V * V * 0.0012) * thin;
      force = add(force, vh, -m * drag);
    }
    if (inp.brake && vac) force = add(force, this.vel, -m * 1.5 * vac);
    if (V > 30000) force = add(force, vh, -(V - 30000) * m);
    const fade = Math.max(1 - clamp((V - 25) / 45, 0, 1), sstep(1500, 6000, y0));
    // The lift jets hold you up only when you've asked for them: Space or Q, or lifting off the ground. Flying on the wings with the throttle
    // back, nothing catches you: lose your airspeed and you fall, as anything does.
    if (inp.up || inp.down || this.onGround) this.vtol = true;
    else if (this.vtol && this.throttle > 0.15 && V > this.vs) this.vtol = false;
    let h;
    if (this.assist && this.vtol && U[1] > 0.55) {
      const agl = this.pos[1] - Math.max(this.world.groundAt(this.pos[0], this.pos[2], this.pos[1], this.ai).h, this.planet.seaLevel);
      const want = inp.up ? 10 + Math.min(20000, Math.max(0, agl) * 0.25) : inp.down && agl > 2000 ? -Math.min(20000, agl * 0.25) : inp.down ? -Math.min(8, 0.6 + agl * 0.35) : 0, uy = Math.max(0.2, U[1]);   // a hover descent flares near the ground
      const need = m * (G + 2.2 * (want - this.vel[1])) - (force[1] + m * G);
      h = this.onGround && !inp.up ? 0 : clamp(need / (this.hoverMax * (1 + vac * 60 + sstep(200, 1500, y0) * 2.5) * uy), 0, 1);
    } else h = inp.up && U[1] > 0.2 ? 1 : 0;
    this.hover += (h * fade - this.hover) * Math.min(1, dt * 5);
    force = add(force, U, this.hoverMax * (1 + vac * 60 + sstep(200, 1500, y0) * 2.5) * this.hover);
    if (this.assist && this.vtol && V < this.vs && this.throttle < 0.15 && !this.onGround) {   // assist in a hover: RCS jets kill the drift
      force = add(force, [this.vel[0], 0, this.vel[2]], -m * 0.8 * (1 - aero));
    }
        this.gload = dot(add(force, [0, m * G, 0]), U) / (m * G);
    this.vel = add(this.vel, force, dt / m);
    // With assist off, turning in vacuum leaves the velocity vector alone.
    if (vac > 0.01 && !this.onGround && (this.assist || this.ai) && !this.dead) {
      const speed = len(this.vel);
      if (speed > 0.5) {
        const along = Math.sign(dot(this.vel, F) || 1);
        const gain = 1 - Math.exp(-dt * 3.7 * response * vac);
        const trimmed = add(this.vel, add(F.map(x => x * speed * along), this.vel, -1), gain);
        const scale = speed / (len(trimmed) || 1);
        this.vel = trimmed.map(x => x * scale);
      }
    }

    // rotation: the stick commands a rate; authority from the air, plus a little from RCS jets
    const feel = Math.max(aero, vac), auth = 0.3 + 0.7 * feel * (1 - 0.6 * this.stall), A = this.agility, resp = 4 * auth * response;      // (in space, the attitude jets give it the feel it has in the air)
    let p = dot(this.w, F), qr = -dot(this.w, X), r = -dot(this.w, U);         // roll right, nose up, yaw right
    const stick = x => this.ai ? x || 0 : (x || 0) * (0.68 + 0.32 * (x || 0) ** 2);
    const sp = stick(inp.pitch), sr = stick(inp.roll), sy = stick(inp.yaw);
    const level = this.assist && !sr && !sp && Math.abs(this.pitch) < 1.0 ? -this.roll * 1.6 * (1 - sstep(0.6, 1.0, Math.abs(this.pitch))) : 0;     // (going over the top of a loop is not a reason to roll upright)
    if (sr || this.assist) p += (sr * 2.4 * A + level - p) * Math.min(1, dt * resp);
    const hoverHold = this.assist && !sp && V < this.vs * 1.1 ? -this.pitch * 1.5 * (1 - aero) : 0;   // assist in a hover: hold the nose level
    // with the assist on, the stick asks for as much turn as the wing will give without stalling: hold it and the nose keeps coming round
    // (a loop), not up past the stall and back down again, over and over
    let cmd = sp * 1.1 * A;
    if (this.assist && sp && aero > 0.15 && !this.onGround && !this.ai) { const room = (A_CRIT * 0.85 - Math.sign(sp) * aoa) / 0.08; cmd *= clamp(room, 0, 1); }
    if (sp || this.assist) qr += (cmd + (this.vtol ? hoverHold : 0) - qr) * Math.min(1, dt * resp);
    // A vertical takeoff exposes the side of the hull to a crosswind. Only
    // coordinate a forward turn once air is actually flowing along the wings.
    const coordinated = this.ai ? 1 : aero;
    const yawResponse = this.assist && this.vtol && !this.ai ? Math.max(3.8,resp) : resp;
    if (sy || this.assist) r += (sy*.6*A - (this.assist ? slip*2*coordinated : 0) - r) * Math.min(1,dt*yawResponse);
    qr += -aoa * 3.2 * aero * dt * (1 + 2.5 * this.stall);                    // noses into the airflow
    // run out of airspeed nose-high and the nose falls through: the weight's behind the wing that's no longer holding it
    if (!this.onGround && !this.vtol && rho > 0.02) qr -= 2.2 * (1 - aero) * Math.max(0, F[1] + 0.25) * dt;
    r += slip * 2.2 * aero * dt;
    if (this.stall > 0.05) { qr -= Math.sign(aoa) * 1.4 * this.stall * dt; this.wobble += dt * 2.3; p += Math.sin(this.wobble) * 3 * this.stall * dt; }   // the nose drops; a wing goes
    if (!this.assist) { p *= 1 - 0.25 * feel * dt; qr *= 1 - 0.9 * feel * dt; r *= 1 - 0.6 * feel * dt; }
    if (this.onGround) { p = -this.roll * 4; qr = Math.max(qr, -this.pitch * 3); if (this.pitch > 0.3) qr = Math.min(qr, 0); r = sy * 0.5 * Math.min(1, 0.4 + this.speed / 6); }
    this.w = add(add(F.map(x => x * p), X, -qr), U, -r);
    const wl = len(this.w);
    if (wl > 1e-6) this.q = qnorm(qmul(qaxis(this.w.map(x => x / wl), wl * dt), this.q));
    // move; the town's walls are in the way
    let [x, y, z] = add(this.pos, this.vel, dt);
    const nf = this.fwd, hl = Math.hypot(nf[0], nf[2]) || 1, hx = nf[0] / hl, hz = nf[2] / hl;
    // An AI pilot already measured its clearance before this short step.
    // Skip tree, boulder and landing-gear samples high over open ground.
    // Keep the wall sweep, and all checks for the player's ship, the
    // megacity, elevated structures, steep approaches and low passes.
    const city = this.world.city;
    const high = this.ai && inp.clearance > 200 && !this.onGround && this.airspeed < 950 &&
      !this.planet.genome?.noGround && (!city || Math.abs(x-city.cx) > city.R+1500 || Math.abs(z-city.cz) > city.R+1500) &&
      !this.world.near?.(x, z)?.length;
    let push = 0;
    for (const k of [-0.3, 0, 0.3]) {
      const cx = x + hx * this.L.D * k, cz = z + hz * this.L.D * k;
      const [rx, rz] = this.world.resolve(cx, cz, y, this.L.W * 0.45, this.L.H, false, false, false, high);
      if (rx !== cx || rz !== cz) { x += rx - cx; z += rz - cz; push = Math.max(push, Math.hypot(rx - cx, rz - cz)); }
    }
    // a tree in the way: a hull going at it breaks it and goes on, a little slower and dented, the more so the bigger the tree (a car's way with a sapling)
    if (!high && this.world.flora && !this.onGround) { const r = this.L.W * 0.45, sp = len(this.vel);
      floraNear(this.planet, x, z, r + 1.5, P => { if (!P.solid || P.felled || y > P.y + P.size || y + this.L.H < P.y || Math.hypot(x - P.x, z - P.z) > r + P.solid) return;
        if (sp < 12) { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1, R = r + P.solid; x = P.x + dx / d * R; z = P.z + dz / d * R; return; }     // (slow, a trunk's a trunk: it holds you off, as it holds off someone walking)
        felledOf(this.planet).set(fellKey(P), +this.facing.toFixed(2)); P.felled = { a: this.facing }; this.felled++;
        const k = Math.min(0.18, P.size * P.solid / 120); this.vel = this.vel.map(v => v * (1 - k));
        this.impact = Math.max(this.impact, Math.min(18, 4 + P.size * 0.3 + P.solid * 4)); this.struck ??= 'a tree'; });
    }
    // a rock in the way: up to about half the hull's height it rides up over it, scraping (sparks, a dent, a hop, a little speed lost); taller, it's a wall
    { const hs = Math.hypot(this.vel[0], this.vel[2]), top = !high && hs > 12 ? this.rockUnder(x, z, Math.atan2(hx, hz)) : -Infinity;
      if (top > y) { const step = top - y;
        if (step < this.L.H * 0.5) { y = top; this.vel[1] = Math.max(this.vel[1], Math.min(6, step * 5)); const k = 1 - Math.min(0.06, step * 0.04); this.vel = this.vel.map(v => v * k); this.impact = Math.max(this.impact, Math.min(18, 5 + step * 8)); this.belly = true; this.struck = 'a rock'; }
        else { this.impact = Math.max(this.impact, hs); this.struck = 'a rock'; this.vel[0] *= 0.2; this.vel[2] *= 0.2; } } }
    if (push > 0.01 && Math.hypot(this.vel[0], this.vel[2]) > 3) { this.impact = Math.max(this.impact, Math.hypot(this.vel[0], this.vel[2])); this.struck = 'a wall'; this.vel[0] *= 0.2; this.vel[2] *= 0.2; }
    // the ground: gear takes a gentle touchdown; hard, steep or banked is a crash
    const g = high ? -Infinity : Math.max(...this.feet(x, z, Math.atan2(hx, hz)));
    if (y <= g) {
      const sink = -this.vel[1], hspd = Math.hypot(this.vel[0], this.vel[2]);
      if (!this.onGround && (sink > LAND_SINK * 2 || Math.abs(this.roll) > 0.45 || this.pitch < -0.25)) { this.impact = Math.max(this.impact, sink + hspd * 0.3); this.belly = sink > hspd; }
      // the ground came up into it this step (a rise, a rock, a skim): how hard is how fast it closed, across the ground, not along it. A glancing scrape
      // at speed is a scrape (sparks, a dent, a bounce); flying into a hillside closes at most of your speed, and that's a crash
      const close = Math.max(0, (g - y) / dt);      // (y is where it would have got to, so this has the sink in it too)
      if (g - y > 0.05 && hspd > 15) { this.impact = Math.max(this.impact, close < 15 ? close * 0.5 : close * 1.2); this.struck = 'the ground'; this.belly = true; if (close < 30) this.vel[1] = Math.max(this.vel[1], close * 0.3); }      // (under ~6° at 150 m/s you come off it scraped; much steeper, you don't)
      y = g; if (this.vel[1] < 0) this.vel[1] = 0;
      const fr = (inp.brake ? 6 : 0.6) + (this.throttle < 0.05 ? 3 : 0), k = Math.max(0, 1 - fr * dt / Math.max(hspd, 0.01));
      this.vel[0] *= k; this.vel[2] *= k;
      // on its gear it rolls the way it points
      const along = this.vel[0] * hx + this.vel[2] * hz; this.vel[0] = hx * along; this.vel[2] = hz * along;
      this.onGround = true;
    } else this.onGround = y - g < 0.05 && this.vel[1] <= 0.5;
    this.pos = [x, Math.min(y, CEILING), z];
  }
  get speed() { return Math.hypot(this.vel[0], this.vel[2]); }
  get airspeed() { return len(this.vel); }
  get stalled() { return this.stall > 0.5; }
  get vs_() { return this.vel[1]; }
  altitude() { return this.pos[1] - Math.max(this.world.groundAt(this.pos[0], this.pos[2], this.pos[1], this.ai).h, this.planet.seaLevel); }
  landingProblem() {
    if (!this.onGround) return 'not on the ground';
    if (this.speed > LAND_SPEED) return 'still moving';
    const ft = this.feet(this.pos[0], this.pos[2]);
    if (Math.max(...ft) - Math.min(...ft) > LAND_LEVEL) return 'the ground here isn\'t level enough';
    if (this.pos[1] <= this.planet.seaLevel + 0.01 && ft.every(h => h <= this.planet.seaLevel + 0.01)) return 'that\'s water';
    return null;
  }
}
