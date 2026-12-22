import { hashStr, mix32 } from '../core/hash.js';

const tau = Math.PI * 2;
const unit = n => mix32(n) / 4294967296;
function smooth(t) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// Both battlefield rigs sample the same clip at the same simulation age.
export function soldierFall(m, variation = soldierMotion(m.id).fall) {
  if (m.diedBy === 'blast') return 'death_blast';
  if (variation < .2) return 'dying';
  return Math.cos(m.fall - m.facing) > 0 ? 'death_back' : 'death_front';
}

export const fallRate = id => id === 'dying' ? 1.4 : id === 'death_blast' ? 1.1 : 1;

// One profile per person. Neither the render order nor the gameplay RNG
// determines which foot leads, how they carry the weapon or where they look.
export function soldierMotion(id) {
  const seed = hashStr(0x513ad8, String(id));
  const rand = i => unit(seed + i), bias = i => 2 * rand(i) - 1;
  const breathStart = tau * rand(1), breathRate = 1.78 + rand(2) * .84;
  const shiftStart = tau * rand(3), shiftRate = .76 + .55 * rand(4);
  const scanPeriod = 3.4 + 2.6 * rand(5), scanOffset = rand(6);
  const carry = .105 * bias(7), forward = .049 * bias(8), side = .045 * bias(9);
  const raise = .51 * bias(10), brace = bias(11), bend = .72 * bias(18);
  let reactions = 0;
  return {
    step: rand(12), rest: rand(13), tempo: 1 + .074 * bias(14),
    recoil: 1 + brace * .085, recovery: 1 + brace * .11,
    hitRate: 1 + .095 * bias(15), fall: rand(16),
    hipShift: .045 * bias(19), kneeSpread: .25 + .11 * bias(20), crouchLean: .32 + .055 * bias(21),
    bend(k) { return k + bend * k * (1 - k); },
    breath: 0, lean: 0, roll: 0, look: 0, nod: 0, low: 0,
    hitSide(event) { return unit(seed ^ mix32(event ?? ++reactions)) < .5; },
    // Shape the middle of the raise. Preserve the exact endpoints so a
    // shot is never delayed and a fully raised muzzle stays on target.
    lift(k) { return k + raise * k * (1 - k); },
    sample(t, speed, aim, weight = 1) {
      const moving = smooth(speed / 2.6);
      const free = 1 - smooth(aim / .86);
      const breath = Math.sin(breathStart + t * breathRate);
      const shift = Math.sin(shiftStart + t * shiftRate);
      // Look aside, hold briefly, then return. Select direction and duration
      // once per interval. No head noise while acquiring or tracking a target.
      const cycle = t / scanPeriod + scanOffset;
      const index = Math.floor(cycle), age = (cycle - index) * scanPeriod;
      const key = seed ^ mix32(index + 17);
      const hold = .55 + unit(key) * .56;
      const glance = smooth(age / .32) * (1 - smooth((age - hold) / .41));
      const angle = (.22 + .24 * unit(key + 1)) * (unit(key + 2) < .5 ? -1 : 1);
      this.look = weight * free * (1 - .52 * moving) * angle * glance;
      this.nod = weight * free * (.025 * breath + .058 * glance * (2 * unit(key + 3) - 1));
      this.breath = weight * (.0029 - .0017 * aim) * breath;
      this.lean = weight * (forward * (.55 + .45 * free) + breath * .012);
      this.roll = weight * (side + shift * .036 * (1 - .78 * moving)) * (.55 + .45 * free);
      this.low = weight * (carry + .027 * shift + .014 * breath);
      return this;
    },
  };
}
