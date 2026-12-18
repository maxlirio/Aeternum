// Hull axes match the player controller (+Z forward, +X port). Speeds in m/s.
export const BOATS = {
  tern: {
    kind: 'boat',
    name: 'Tern 8',
    L: 8.4,
    W: 2.92,
    H: 2.5,
    draft: 0.56,
    clearance: 2.87,
    top: 26,
    thrust: 6.1,
    turn: 0.87,
    rudder: 4.3,
    eye: 1.76,
    helm: 1.37,
  },
  cormorant: {
    kind: 'boat',
    name: 'Cormorant 12',
    L: 12,
    W: 4.14,
    H: 3.7,
    draft: 1.02,
    clearance: 5.04,
    top: 13,
    thrust: 2.5,
    turn: 0.54,
    rudder: 2.4,
    eye: 2.57,
    helm: 2.15,
  },
};

const damp = (from, to, k, dt) => from + (to - from) * (1 - Math.exp(-k * dt));
const clamp = (a, m) => Math.max(-m, Math.min(m, a));

// Check the waterline at the keel, hard chines, transom and bow. Never let
// the centre jump across a spit, or the stern swing through it while turning.
export function sound(T, x, z, yaw, depth, except) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  let min = Infinity;
  for (const [f, w] of [
    [0, 0.49],
    [0.46, 0.1],
    [-0.46, 0.42],
    [0.25, 0.42],
    [-0.24, 0.48],
  ]) {
    for (const side of [0, 1, -1]) {
      const d = depth(x + f * T.L * s + side * w * T.W * c, z + f * T.L * c - side * w * T.W * s, except, T);
      min = Math.min(min, d);
      if (min < T.draft) return min;
    }
  }
  return min;
}

export function launchSpot(type, x, z, bearing, sea, depth, id) {
  const T = BOATS[type];
  for (const d of [T.L * 0.54 + 1.2, T.L * 0.54 + 4, T.L * 0.54 + 7.5]) {
    for (const i of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
      const facing = bearing + (i * Math.PI) / 6,
        a = x + Math.sin(facing) * d,
        b = z + Math.cos(facing) * d;
      if (depth(a, b, id) < T.draft || sound(T, a, b, facing, depth, id) < T.draft + 0.08) continue;
      if (depth(a + Math.sin(facing) * T.L, b + Math.cos(facing) * T.L, id) < T.draft) continue;
      return { type, id, x: a, z: b, facing, sea };
    }
  }
  return null;
}

export class Boat {
  constructor(v, depth, waterAt = null) {
    this.v = v;
    this.T = BOATS[v.type];
    this.depthAt = depth;
    this.waterAt = waterAt;
    this.water = waterAt?.(v.x, v.z) ?? { y: v.sea, flow: 0, vx: 0, vz: 0 };
    this.pos = [v.x, this.water.y, v.z];
    this.facing = v.facing;
    this.vel = [0, 0, 0];
    this.speed = this.drift = this.steer = this.yawRate = 0;
    this.pitch = this.roll = this.trim = this.bank = this.transfer = this.bump = 0;
    this.depth = depth(v.x, v.z, v.id);
    this.clearance = sound(this.T, v.x, v.z, v.facing, depth, v.id);
  }
  mooring() {
    return { ...this.v, sea: this.water.y, x: this.pos[0], z: this.pos[2], facing: this.facing };
  }
  advance(dt, input) {
    const n = Math.max(1, Math.ceil(dt * Math.max(24, Math.abs(this.speed) * 2.3)));
    for (let k = 0; k < n; k++) this.step(dt / n, input);
  }
  step(dt, { fwd = 0, right = 0, boost = false, brake = false }) {
    const T = this.T,
      prev = this.speed,
      abs = Math.abs(prev);
    this.bump = Math.max(0, this.bump - dt);
    const power = brake ? 0 : fwd < 0 ? -0.55 : fwd * (boost ? 1 : 0.66);
    // Waterjet thrust against quadratic drag. Reverse buckets provide
    // extra braking and a lower top speed when backing away from a bank.
    const drag = 0.05 * prev + (((T.thrust - 0.05 * T.top) * prev * abs) / (T.top * T.top)) * (prev < 0 ? 6 : 1);
    let speed = clamp(prev + (power * T.thrust - drag) * dt, T.top);
    if (brake) speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - dt * (4 + T.thrust));
    if (!fwd && Math.abs(speed) < 0.12) speed = 0;
    this.steer = damp(this.steer, right, T.rudder, dt);
    const helm = (-this.steer * T.turn * Math.tanh(speed / 3.4)) / (1 + 0.026 * abs);
    this.yawRate = damp(this.yawRate, helm, T.rudder * 0.7, dt);
    const yaw = this.facing + this.yawRate * dt,
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    this.drift = damp(this.drift, -speed * this.yawRate * (T.L / 38), T.rudder, dt);
    // Helm and drag act on speed through the water. Current affects the
    // track over the ground. Holding the brake engages station keeping.
    const vx = s * speed + c * this.drift + (brake ? 0 : this.water.vx),
      vz = c * speed - s * this.drift + (brake ? 0 : this.water.vz);
    const x = this.pos[0] + vx * dt,
      z = this.pos[2] + vz * dt;
    const depth = sound(T, x, z, yaw, this.depthAt, this.v.id);
    const next = this.waterAt?.(x, z) ?? this.water;
    if (depth < T.draft || Math.abs(next.y - this.water.y) > 0.55) {
      this.bump = 1.4;
      this.speed = this.yawRate = this.drift = this.steer = 0;
      this.vel.fill(0);
      return;
    }
    this.water = next;
    this.depth = this.depthAt(x, z, this.v.id);
    this.clearance = depth;
    this.vel[0] = vx;
    this.vel[2] = vz;
    this.pos[0] = x;
    this.pos[2] = z;
    this.facing = yaw;
    this.speed = speed;
    this.transfer = damp(this.transfer, (speed - prev) / dt, 4, dt);
    const planing = Math.max(0, speed / T.top);
    this.trim = damp(this.trim, clamp(this.transfer * 0.009, 0.055) + 0.053 * planing, 3, dt);
    this.bank = damp(this.bank, clamp(-this.yawRate * speed * 0.022, 0.205), T.rudder, dt);
  }
  // Four wave samples and the centre of buoyancy. Turning and planing are
  // separate from the swell so a vessel still heaves when at anchor.
  floatOn(wave, dt) {
    const [x, , z] = this.pos,
      s = Math.sin(this.facing),
      c = Math.cos(this.facing);
    const l = this.T.L * 0.37,
      w = this.T.W * 0.4;
    const h = (a, b) => {
      const r = this.water.river;
      if (!r) return wave(x + a, z + b, this.depth);
      const p = r.R.pts[r.i],
        q = r.R.pts[r.i + 1],
        dx = q.x - p.x,
        dz = q.z - p.z;
      return ((q.y - p.y) * (a * dx + b * dz)) / (dx * dx + dz * dz || 1) + wave(x + a, z + b, this.depth) * 0.23;
    };
    const bow = h(l * s, l * c),
      stern = h(-l * s, -l * c),
      port = h(w * c, -w * s),
      star = h(-w * c, w * s);
    const lift = (bow + stern + port + star + h(0, 0)) * 0.2 + 0.105 * Math.max(0, this.speed / this.T.top);
    this.pos[1] = this.water.y + lift;
    this.pitch = damp(this.pitch, this.trim + Math.atan2(bow - stern, 2 * l), 8, dt);
    this.roll = damp(this.roll, this.bank + Math.atan2(port - star, 2 * w), 7, dt);
  }
  // Prefer a walkable bank in reach. Otherwise leave by the swim ladder.
  exitSpot(clear = () => true) {
    const [x, , z] = this.pos,
      s = Math.sin(this.facing),
      c = Math.cos(this.facing),
      T = this.T;
    let wet = null;
    for (const d of [1, 2, 3.5])
      for (const [a, b] of [
        [0, 1],
        [0, -1],
        [-1, 0],
        [1, 0],
      ]) {
        const f = a * (T.L / 2 + d),
          p = b * (T.W / 2 + d),
          X = x + s * f + c * p,
          Z = z + c * f - s * p;
        const depth = this.depthAt(X, Z, this.v.id);
        if (depth < -1.3 || !Number.isFinite(depth)) continue;
        const level = this.waterAt?.(X, Z).y ?? this.water.y;
        const y = level - Math.min(depth, 1.2) + 0.02;
        if (Math.abs(y - this.water.y) > 1.6) continue;
        if (!clear(X, y, Z)) continue;
        if (depth < 0.35) return [X, y, Z];
        wet ??= [X, y, Z];
      }
    return wet;
  }
}
