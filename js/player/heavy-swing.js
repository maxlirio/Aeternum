// A planted stance for long-handled tools. Work in the character's horizontal
// frame so a slope, a turn or a moving platform doesn't rotate the downswing.
import { Vector3 as V, Quaternion as Q, MathUtils } from 'three';
import { solveLimb } from './limbik.js';

const up = new V(0, 1, 0);
const { smoothstep: smooth } = MathUtils;

export function heavySwing(by, axe) {
  const legs = ['l', 'r'].map((s) => ({
    hip: by['thigh_' + s],
    knee: by['calf_' + s],
    ankle: by['foot_' + s],
    sign: s === 'l' ? 1 : -1,
    target: new V(),
    orientation: new Q(),
  }));
  const hip = by.pelvis,
    position = new V(),
    pole = new V();
  const q = new Q(),
    parent = new Q(),
    turn = new Q();
  const pose = {};

  function rotate(bone, axis, angle) {
    if (!bone || !angle) return;
    bone.getWorldQuaternion(q);
    q.premultiply(turn.setFromAxisAngle(axis, angle));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(parent).invert()).multiply(q);
    bone.updateMatrixWorld(true);
  }

  return (t, front, left, speed, refit) => {
    const duration = t.end - t.from,
      p = (t.t - t.from) / duration;
    const high = t.id === 'cut_a_g',
      low = t.id === 'cut_c_g';
    const weight = t.k;
    // The back hip takes the load. Legs and trunk reverse before the
    // hammer turns over. Let the body finish even if the head catches.
    const load = smooth(p, 0.01, 0.34);
    const shift = smooth(p, 0.31, 0.565),
      drop = smooth(p, 0.395, 0.625);
    const set = load * (1 - shift),
      drive = drop * weight;
    const planted = 1 - smooth(speed, 0.15, 1.65);
    // Plant the lead foot before releasing the head. Preserve the current
    // stride when walking and lift the foot again to step back to guard.
    const stride = smooth(p, 0.045, 0.315) * (1 - smooth(p, 0.76, 0.98));
    const step = planted * stride * (t.out ? weight : 1);
    const inside = t.inside || 0;
    const brace = inside * step;
    const depth = (axe ? 0.107 : 0.138) * drive + 0.027 * weight * (1 - load) + 0.027 * step + 0.061 * brace;
    const twist = (axe ? 0.41 : 0.32) * set - (high ? 0.095 : 0.24) * shift;
    const bend = ((axe ? 0.39 : 0.51) * drop - 0.12 * set) * weight - 0.255 * inside * drive;
    const side = (-0.055 * set + 0.036 * shift) * weight;
    if (!refit) {
      for (const leg of legs) {
        leg.ankle.getWorldPosition(leg.target);
        leg.ankle.getWorldQuaternion(leg.orientation);
        // At close quarters make room with a back step instead of
        // advancing the front foot through the target.
        const share = leg.sign > 0 ? 1 - inside : inside;
        leg.target
          .addScaledVector(front, (leg.sign > 0 ? 0.226 : -0.47) * step * share)
          .addScaledVector(left, 0.069 * leg.sign * step * share)
          .addScaledVector(up, 0.068 * Math.sin(Math.PI * stride) * planted * weight * share);
      }
      hip.getWorldPosition(position);
      position
        .addScaledVector(up, -depth * (0.4 + 0.6 * planted))
        .addScaledVector(left, side * planted)
        .addScaledVector(front, (0.071 * shift - 0.033 * set) * weight * planted - 0.442 * brace);
      hip.position.copy(hip.parent.worldToLocal(position));
      hip.updateMatrixWorld(true);
      rotate(hip, up, -0.4 * twist * weight * planted);
      rotate(hip, left, bend * 0.55 * planted);
      for (const leg of legs) {
        pole
          .copy(leg.hip.getWorldPosition(position))
          .addScaledVector(front, 1)
          .addScaledVector(left, leg.sign * 0.31);
        solveLimb(leg.hip, leg.knee, leg.ankle, leg.target, pole);
        leg.ankle.quaternion.copy(leg.knee.getWorldQuaternion(parent).invert()).multiply(leg.orientation);
        leg.ankle.updateMatrixWorld(true);
      }
      rotate(by.spine_01, left, bend * (0.72 - 0.35 * planted));
      rotate(by.spine_02, left, bend * 0.16);
      rotate(by.spine_03, up, -0.6 * twist * weight);
      rotate(by.neck_01, left, -0.52 * bend);
      rotate(by.head, up, 0.72 * twist * weight);
    }

    // The hand nearest the head guides the lift, then slides towards the
    // lower fist. The head lags behind both hands until the final release.
    const caught = t.struckAt != null;
    const flight = caught ? (t.struckAt - t.from) / duration : p;
    const lift = smooth(p, 0, 0.368),
      pull = smooth(p, 0.365, 0.634);
    const release = smooth(flight, axe ? 0.392 : 0.407, 0.654);
    const contactAge = Math.max(0, ((p - flight) * duration) / t.rate);
    // A hammer follows the yielding target briefly, then kicks back.
    // A blade stays seated until the hands pull it out.
    const bounce = !caught
      ? 0
      : axe
        ? 0.072 * smooth(contactAge, 0.08, 0.2)
        : -0.058 * smooth(contactAge, 0, 0.052) + 0.22 * smooth(contactAge, 0.055, 0.187);
    const top = (high ? 2.57 : low ? 2.4 : 2.47) - (axe ? 0.075 : 0);
    const through = (high ? -0.7 : low ? -0.5 : -0.65) + 0.114 * (1 - planted);
    const wind = lift * (1 - shift);
    pose.plane = 0.89 + ((high ? 0.13 : low ? 0.54 : 0.38) + (axe ? 0.09 : 0) - 0.89) * lift;
    pose.angle = 1.38 + (top - 1.38) * lift + (through - top) * release + bounce;
    pose.yaw = -(high ? 0.055 : 0.14) * pull - (high ? 0.19 : 0.092) * smooth(p, 0.59, 0.755);
    pose.x = 0.135 - (high ? 0.175 : 0.202) * lift + (high ? 0.045 : 0.105) * pull;
    pose.y = -0.31 + (high ? 0.644 : 0.535) * lift - (high ? 0.595 : 0.46) * pull;
    pose.z = 0.37 - 0.038 * wind - (0.058 + 0.035 * inside) * pull + 0.009 * smooth(p, 0.6, 0.78);
    pose.slide = smooth(p, 0.22, 0.5);
    pose.raise = lift * (1 - pull);
    pose.extend = smooth(p, 0.21, 0.51);
    return pose;
  };
}
