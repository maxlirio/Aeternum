import { Vector3 as V, Quaternion as Q, Matrix4, MathUtils } from 'three';
import { gripOf } from '../render/weapons.js';
import { softenGrip } from './hand-pose.js';
import { solveLimb, orientWrist } from './limbik.js';
import { segment } from './shoulder-draw.js';

const pos = (b) => b.getWorldPosition(new V());
const rot = (b) => b.getWorldQuaternion(new Q());
const ease = MathUtils.smoothstep;
const z = new V(0, 0, 1);

// Use the stored left hand pose for a round shaft. A missing grip
// library falls back to the regular shoulder draw at mount creation.
const wrapModel = 'a_battle_axe';
const suppressed = 'm_tern_sentinel';

export function barrelSeat(model) {
  if (model.family !== 'marksman' || !gripOf(wrapModel, 'l')?.fingers) return null;
  return new V(...model.muzzle).addScaledVector(z, model.id === suppressed ? -0.082 : -0.056);
}

// The same cylindrical wrap used on a round haft, index toward the
// receiver. Locate the wrist from the actual hand socket on this rig.
function barrelHold(by, slot) {
  const grip = softenGrip(gripOf(wrapModel, 'l'), 'l', by);
  const socket = by.socket_hand_l;
  const inverse = new Q().fromArray(grip.q).normalize().invert();
  const hand = inverse.clone().multiply(socket.quaternion.clone().invert());
  const offset = new V(...grip.p)
    .negate()
    .applyQuaternion(inverse)
    .sub(socket.position.clone().applyQuaternion(hand));
  offset.z = 0;
  const wide = slot.gun.userData.meta.adv === suppressed;
  offset.x -= wide ? 0.008 : 0.001;
  const flip = new Q(1, 0, 0, 0);
  offset.applyQuaternion(flip);
  hand.premultiply(flip);
  const palm = by.middle_01_l.position.clone().applyQuaternion(hand);
  const keys = Object.entries(grip.fingers).map(([k, v]) => [by[k], new Q().fromArray(v)]);
  return { offset, hand, keys, wide, angle: Math.atan2(palm.y, palm.x) };
}

function receiveGrip(bone, hand, fore, goal, weight) {
  const q = rot(bone).multiply(hand.userData.q0);
  orientWrist(bone, hand, fore, q.slerp(goal, weight));
}

export function marksmanDraw(by, hands, slot, source, t) {
  const { carrier, gun, grip } = slot;
  const chest = rot(by.spine_03);
  const dir = (x, y, z) => new V(x, y, z).normalize().applyQuaternion(chest);
  const rel = (x, y, z) => new V(x, y, z).applyQuaternion(chest);
  const l = by.hand_l,
    r = by.hand_r,
    el = by.lowerarm_l,
    er = by.lowerarm_r;
  const upper = by.upperarm_l,
    shoulder = by.upperarm_r;
  const end = rot(source),
    dock = rot(carrier);
  const finalL = pos(l),
    finalR = pos(r),
    finalEl = pos(el),
    finalEr = pos(er);
  const readyL = rot(l),
    readyR = rot(r);
  // Preserve the fitted grip and wrist orientation in rifle space.
  const aim = end.clone().invert().multiply(readyR);
  const seat = pos(r).sub(pos(source)).applyQuaternion(end.clone().invert());
  const round = (slot.round ??= barrelHold(by, slot));
  const lift = ease(t, 0.04, 0.217) * (1 - ease(t, 0.38, 0.63));
  const clav = by.clavicle_l;
  if (clav && lift) {
    const swing = new Q().setFromAxisAngle(dir(0, 0, 1), 0.2 * lift);
    const before = rot(clav);
    clav.quaternion.copy(rot(clav.parent).invert()).multiply(swing).multiply(before);
    clav.updateMatrixWorld(true);
  }
  const origin = pos(upper),
    other = pos(shoulder);
  const a = pos(el).distanceTo(origin),
    b = pos(l).distanceTo(pos(el));
  const wrap = (frame, fore) => {
    const p = fore.clone().applyQuaternion(frame.clone().invert());
    return frame.clone().multiply(new Q().setFromAxisAngle(z, Math.atan2(p.y, p.x) - round.angle));
  };
  const caught = wrap(dock, dir(-0.21, -0.48, -0.86));
  const latch = pos(carrier).add(round.offset.clone().applyQuaternion(caught));
  solveLimb(upper, el, l, latch, origin.clone().add(dir(0.24, 1, 0.62)));
  const u = pos(el).sub(origin).normalize(),
    v = pos(l).sub(pos(el)).normalize();
  const grab = 0.247,
    release = 0.293,
    pass = 0.58;
  // Chest-relative upper arm and forearm directions keep both segment
  // lengths fixed as the hand goes over the shoulder and out past the pack.
  const entry = [
    [0, dir(0.34, -0.91, 0.12), dir(0.02, -0.61, 0.79)],
    [0.066, dir(0.4, -0.715, 0.57), dir(-0.14, 0.54, 0.84)],
    [0.125, dir(0.575, 0.015, 0.81), dir(-0.24, 0.965, -0.04)],
    [0.183, dir(0.5, 0.61, 0.61), dir(-0.32, 0.045, -0.95)],
    [grab, u, v],
  ];
  const exit = [
    [release, u, v],
    [0.362, dir(0.55, 0.83, -0.18), dir(0.12, -0.11, -0.98)],
    [0.432, dir(0.79, 0.6, 0.15), dir(0.78, -0.08, -0.62)],
    [0.5, dir(0.69, 0.72, 0.025), dir(0.49, -0.29, 0.81)],
    [0.54, dir(0.75, 0.58, 0.34), dir(0.47, -0.105, 0.88)],
    [pass, dir(0.85, 0.41, 0.33), dir(0.497, -0.02, 0.86)],
  ];
  const sample = t < grab ? segment(entry, t) : segment(exit, MathUtils.clamp(t, release, pass));
  const arm = sample(1),
    fore = sample(2);
  const elbow = origin.clone().addScaledVector(arm, a);
  const wrist = elbow.clone().addScaledVector(fore, b);

  // Move the stock behind the shoulder, then turn it in front of the
  // chest. The left palm is the only pivot until the right has closed.
  const up = dir(0.11, 0.99, -0.47),
    forward = dir(0.94, -0.071, 0.16);
  const vertical = new Q().setFromRotationMatrix(
    new Matrix4().makeBasis(dir(0.99, -0.11, 0), up.clone().cross(dir(0.99, -0.11, 0)), up)
  );
  const side = dir(0, 1, 0).cross(forward).normalize();
  const across = new Q().setFromRotationMatrix(new Matrix4().makeBasis(side, forward.clone().cross(side), forward));
  const frame = dock
    .clone()
    .slerp(vertical, ease(t, 0.35, 0.485))
    .slerp(across, ease(t, 0.467, pass));
  frame.premultiply(
    new Q().setFromAxisAngle(dir(0, 1, 0), 0.57 * ease(t, 0.455, 0.518) * (1 - ease(t, 0.538, pass)))
  );
  const roll = caught.clone().slerp(wrap(frame, fore), ease(t, release, 0.365));
  const start = roll.clone().multiply(round.hand);
  const at = t <= release ? pos(carrier) : wrist.clone().sub(round.offset.clone().applyQuaternion(roll));
  const move = ease(t, 0.68, 0.932);
  const right = at.sub(grip.clone().applyQuaternion(frame)).add(seat.clone().applyQuaternion(frame));
  // A bullpup has its grip farther forward. Keep the receiver
  // out in front during the transfer so the stock clears the cuff.
  const compact = gun.userData.meta.adv === 'm_caldera_bullpup';
  right
    .lerp(finalR, move)
    .addScaledVector(
      compact ? rel(-0.005, -0.018, 0.025) : rel(-0.048, -0.044, round.wide ? 0.041 : 0.026),
      ease(t, 0.625, 0.681) * (1 - ease(t, 0.72, 0.818))
    );
  frame.slerp(end, move);
  // Approach the presentation point from below while the stock swings
  // around. The receiving hand closes before the left fingers open.
  const weight = ease(t, 0.45, 0.612);
  const receiving = exit.at(-1);
  const catchWrist = origin.clone().addScaledVector(receiving[1], a).addScaledVector(receiving[2], b);
  const catchPoint = catchWrist
    .sub(round.offset.clone().applyQuaternion(wrap(across, receiving[2])))
    .sub(grip.clone().applyQuaternion(across))
    .add(seat.clone().applyQuaternion(across));
  const rest = other.clone().add(rel(-0.105, -0.49, 0.139));
  rest.addScaledVector(rel(0.038, 0.166, 0.082), ease(t, 0.04, 0.37));
  rest
    .lerp(t < pass ? catchPoint : right, weight)
    .addScaledVector(rel(-0.013, -0.138, -0.05), 4 * weight * (1 - weight));
  const pole = other
    .clone()
    .add(rel(-0.45, -0.66, 0.08))
    .lerp(finalEr, move);
  solveLimb(shoulder, er, r, rest, pole);
  const line = pos(r).sub(pos(er)).normalize();
  receiveGrip(er, r, line, (t < pass ? across : frame).clone().multiply(aim), ease(t, 0.46, 0.606));
  hands[0]?.approach(
    ease(t, 0.34, 0.54),
    MathUtils.clamp((t - 0.542) / 0.071, 0, 1),
    new V(0, -1, 0).applyQuaternion(aim.clone().invert())
  );
  if (t > release) {
    const pivot = right.sub(seat.applyQuaternion(frame));
    gun.position.copy(carrier.worldToLocal(pivot));
    gun.quaternion.copy(dock.clone().invert()).multiply(frame);
  }

  // Peel the empty hand away before coming back under the handguard.
  const support = ease(t, 0.702, 0.917);
  const out = ease(t, 0.693, 0.766) * (1 - ease(t, 0.778, 0.94));
  const dest = wrist.lerp(finalL, support);
  // Bring the open glove radially off the tube before unwinding.
  const hover =
    ease(t, 0.16, 0.222) * (1 - ease(t, 0.222, grab)) + ease(t, 0.626, 0.671) * (1 - ease(t, 0.706, 0.763));
  dest.addScaledVector(new V(-1, 0.35, 0).applyQuaternion(roll), 0.046 * hover);
  if (compact) dest.addScaledVector(rel(0, 0, -0.048), ease(t, 0.661, 0.709) * (1 - ease(t, 0.764, 0.851)));
  dest.addScaledVector(rel(0.076, -0.172, -0.013), out);
  dest.addScaledVector(
    z.clone().applyQuaternion(across),
    0.018 * ease(t, 0.626, 0.686) * (1 - ease(t, 0.704, 0.763))
  );
  dest.addScaledVector(rel(0.022, -0.125, -0.039), ease(t, 0.755, 0.862) * (1 - ease(t, 0.89, 0.992)));
  if (t > 0.61) {
    const d = dest.clone().sub(origin);
    const excess = Math.max(0, d.length() - (a + b) * 0.958);
    dest.addScaledVector(d.normalize(), -excess * ease(t, 0.61, 0.658) * (1 - ease(t, 0.9, 0.984)));
  }
  const leftPole = elbow
    .lerp(origin.clone().add(rel(0.28, -0.41, -0.19)), ease(t, 0.674, 0.81))
    .lerp(finalEl, support);
  solveLimb(upper, el, l, dest, leftPole);
  const actual = pos(l).sub(pos(el)).normalize();
  // Transport the palm along the reach in small arcs. A single shortest
  // rotation flips the wrist near the top of the reach.
  if (t < grab) {
    let last = v;
    for (let i = entry.length - 2; i >= 0; i--) {
      const next = t >= entry[i][0] ? actual : entry[i][2];
      start.premultiply(new Q().setFromUnitVectors(last, next));
      last = next;
      if (t >= entry[i][0]) break;
    }
  }
  const desired = start.premultiply(new Q().setFromUnitVectors(fore, actual));
  const towards = readyL
    .clone()
    .premultiply(new Q().setFromUnitVectors(finalL.clone().sub(finalEl).normalize(), actual));
  desired.slerp(towards, ease(t, 0.666, 0.89));
  orientWrist(el, l, actual, desired, ease(t, 0.869, 0.973));
  if (t <= 0.76) {
    const close = ease(t, 0.228, 0.287) * (1 - ease(t, 0.615, 0.666));
    for (const [bone, q] of round.keys) bone.quaternion.copy(q);
    const barrel = z.clone().negate().applyQuaternion(round.hand.clone().invert());
    hands[1]?.approach(
      ease(t, 0.083, 0.19) * (1 - ease(t, 0.68, 0.757)),
      close * (round.wide ? 0.48 : 0.66),
      barrel
    );
  } else {
    hands[1]?.approach(
      ease(t, 0.76, 0.856),
      MathUtils.clamp((t - 0.904) / 0.095, 0, 1),
      z.clone().applyQuaternion(readyL.clone().invert().multiply(end))
    );
  }
  l.updateMatrixWorld(true);
}
