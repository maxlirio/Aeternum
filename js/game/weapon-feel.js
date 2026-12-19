import { ARMS, ARMS_BY_MODEL } from '../gen/weapons.js';
import { hashStr } from '../core/hash.js';

// Rise in radians, spring return time, chest tone, action delay and acoustic tail.
const profiles = {
  pistol: [0.122, 0.056, 215, 0.056, 0.38],
  revolver: [0.205, 0.073, 138, 0.1, 0.65],
  smg: [0.038, 0.034, 248, 0.038, 0.28],
  carbine: [0.048, 0.043, 191, 0.052, 0.43],
  rifle: [0.069, 0.05, 153, 0.074, 0.58],
  shotgun: [0.145, 0.086, 96, 0.31, 0.77],
  marksman: [0.137, 0.093, 107, 0.44, 1.14],
  heavy: [0.058, 0.041, 123, 0.043, 0.62],
  energy: [0.041, 0.047, 356, 0.064, 0.46],
  launcher: [0.162, 0.11, 83, 0.19, 1.12],
};
const cache = new Map();
export function weaponFeel(id) {
  if (cache.has(id)) return cache.get(id);
  const arm = ARMS[id],
    model = arm?.adv || id,
    family = ARMS_BY_MODEL[model]?.family || id;
  const [rise, returnTime, body, action, tail] = profiles[family] || profiles.rifle;
  const pitch = 0.88 + (hashStr(129, String(model)) / 4294967296) * 0.24;
  const result = {
    family,
    pitch,
    rise: rise / pitch,
    returnTime,
    body: body * pitch,
    action,
    tail,
    energy: !!arm?.energy || family === 'energy',
    quiet: /quiet|hush|shadow/.test(model),
    metallic: ['blade', 'axe', 'pole', 'tool', 'blunt'].includes(family),
  };
  cache.set(id, result);
  return result;
}

// A shot adds velocity to two critically damped springs. The barrel
// responds first and the shoulder takes the load over a longer interval.
// Keep the displacement and velocity left over from earlier shots.
function spring() {
  let x = 0,
    v = 0,
    rate = 1;
  return {
    reset() {
      x = v = 0;
    },
    impulse(peak, seconds) {
      rate = 1 / seconds;
      v += peak * Math.E * rate;
    },
    step(dt) {
      const decay = Math.exp(-rate * dt),
        c = v + rate * x;
      x = (x + dt * c) * decay;
      v = (v - rate * dt * c) * decay;
      if (x < 1e-6 && Math.abs(v) < 1e-5) x = v = 0;
      return x;
    },
  };
}

export function recoilMotion() {
  const bore = spring(),
    body = spring();
  return {
    kick: 0,
    load: 0,
    reset() {
      bore.reset();
      body.reset();
      this.kick = this.load = 0;
    },
    fire(id, motion) {
      const feel = weaponFeel(id),
        two = ARMS[id]?.two ?? true;
      const time = feel.returnTime * (motion?.recovery ?? 1);
      const rise = feel.rise * (motion?.recoil ?? 1);
      bore.impulse(rise, time);
      body.impulse(rise * (two ? 0.82 : 0.19), time * 1.46);
    },
    step(dt) {
      this.kick = 0.25 * Math.tanh(bore.step(dt) / 0.25);
      this.load = 0.12 * Math.tanh(body.step(dt) / 0.12);
    },
  };
}
