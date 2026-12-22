import { Vector3 as V, Quaternion as Q, Matrix4, MathUtils } from 'three';
import { gripOf } from '../render/weapons.js';
import { softenGrip } from './hand-pose.js';
import { solveLimb, orientWrist } from './limbik.js';
import { shoulderDraw, windUp } from './shoulder-draw.js';

const pos = (b) => b.getWorldPosition(new V());
const rot = (b) => b.getWorldQuaternion(new Q());
const ease = MathUtils.smoothstep;
const z = new V(0, 0, 1);

// Use the sword's right-hand socket as a cylindrical grip. The barrel
// points opposite the blade, so only the grasp frame needs reversing.
// Missing grip data leaves the ordinary long-gun draw available.
export function barrelHold(by, model) {
  if (model.family !== 'marksman') return null;
  const grip = softenGrip(gripOf('b_greatsword', 'r'), 'r', by);
  if (!grip?.fingers) return null;
  const inv = new Q().fromArray(grip.q).normalize().invert();
  const socket = by.socket_hand_r;
  const hand = inv.clone().multiply(socket.quaternion.clone().invert());
  const offset = new V(...grip.p).negate().applyQuaternion(inv).sub(socket.position.clone().applyQuaternion(hand));
  offset.z = 0;
  const wide = model.id === 'm_tern_sentinel';
  const seat = new V(...model.muzzle).addScaledVector(z, wide ? -0.082 : -0.056);
  const keys = Object.entries(grip.fingers).map(([name, q]) => [by[name], new Q().fromArray(q)]);
  return { hand, offset, seat, wide, keys, reverse: new Q(1, 0, 0, 0) };
}

export function marksmanDraw(by, hands, slot, source, t) {
  // Match the greatsword's reach in real time. The extra time in the
  // rifle draw is for the handoff, after the stock has cleared the head.
  const swordTime = t * 1.29;
  windUp(by, Math.min(swordTime, 1), false);
  const { carrier, gun, barrel } = slot;
  const chest = rot(by.spine_03);
  const rel = (x, y, z) => new V(x, y, z).applyQuaternion(chest);
  const r = by.hand_r,
    l = by.hand_l,
    er = by.lowerarm_r,
    el = by.lowerarm_l;
  const finalR = pos(r),
    finalL = pos(l),
    finalEr = pos(er),
    finalEl = pos(el);
  const upperQ = by.upperarm_r.quaternion.clone();
  const readyR = rot(r),
    readyL = rot(l),
    end = rot(source),
    dock = rot(carrier);
  const toWrist = finalL.clone().sub(pos(source)).applyQuaternion(end.clone().invert());
  const u = Math.min(0.845, swordTime);
  const { direction, pickup, mounted } = shoulderDraw(by, hands, slot, source, u);
  // Roll the receiver around the barrel without moving the grasp point.
  // Keep the scope upright as the stock swings over the shoulder.
  const x = rel(0, 0, -1)
    .lerp(rel(1, 0, -0.12), ease(u, 0.38, 0.575))
    .lerp(rel(0.89, 0.35, -0.32), ease(u, 0.61, 0.801))
    .projectOnPlane(direction)
    .normalize();
  const frame = new Q().setFromRotationMatrix(new Matrix4().makeBasis(x, direction.clone().cross(x), direction));
  const origin = pickup.sub(barrel.seat.clone().applyQuaternion(frame));
  // Meet the left hand farther forward on the rail. Once closed, that
  // hand carries the rifle and slides back to its fitted support socket.
  const move = ease(t, 0.705, 0.934);
  toWrist.z += (barrel.wide ? 0.133 : 0.141) * (1 - move);
  toWrist.y -= (barrel.wide ? 0.016 : 0.018) * (1 - move);
  if (barrel.wide)
    toWrist.x -= 0.005 * (1 - ease(t, 0.764, 0.819)) + 0.004 * ease(t, 0.8, 0.85) * (1 - ease(t, 0.92, 0.96));
  const support = origin.clone().add(toWrist.clone().applyQuaternion(frame)).lerp(finalL, move);
  frame.slerp(end, move);
  if (!mounted) {
    gun.position.copy(carrier.worldToLocal(support.clone().sub(toWrist.applyQuaternion(frame))));
    gun.quaternion.copy(dock.invert()).multiply(frame);
  }
  // Approach from under the handguard. Guide the elbow out while
  // lifting and lowering it to avoid a sudden change of bend direction.
  const brace = ease(t, 0.07, 0.36);
  const other = pos(by.upperarm_l);
  const wait = other.clone().add(rel(0.14 - 0.18 * brace, -0.47 + 0.295 * brace, 0.13 + 0.14 * brace));
  const meet = ease(t, 0.52, 0.68);
  const target = wait.lerp(support, meet).addScaledVector(rel(0.095, 0.033, 0.089), 4 * meet * (1 - meet));
  const room = ease(t, 0.53, 0.609) * (1 - ease(t, 0.622, 0.684));
  target.addScaledVector(new V(0.058, -0.134, 0).applyQuaternion(frame), room);
  const pole = other
    .clone()
    .add(rel(0.28, -0.47, -0.06))
    .lerp(other.clone().add(rel(0.29, 0.147, -0.06)), ease(t, 0.444, 0.68))
    .lerp(finalEl, move);
  pole.addScaledVector(
    rel(0.02, 0.094, -0.015),
    Math.sin(Math.PI * ease(t, 0.444, 0.68)) + Math.sin(Math.PI * move)
  );
  solveLimb(by.upperarm_l, el, l, target, pole);
  const fore = pos(l).sub(pos(el)).normalize();
  const arrival = frame.clone().multiply(end.clone().invert()).multiply(readyL);
  const knuckle = by.middle_01_l.position.clone().normalize().applyQuaternion(arrival);
  const angle = knuckle.angleTo(fore);
  const limit = 0.12 + 0.72 * ease(t, 0.48, 0.67);
  if (angle > limit)
    arrival.premultiply(new Q().slerp(new Q().setFromUnitVectors(knuckle, fore), 1 - limit / angle));
  orientWrist(el, l, fore, arrival, move);
  const curl = MathUtils.clamp((t - 0.638) / 0.059, 0, 1);
  // Keep a loose hold past the Sentinel's wider guard until fully seated.
  const close = barrel.wide ? 0.81 + 0.19 * ease(t, 0.949, 1) : 1;
  hands[1]?.approach(
    ease(t, 0.367, 0.612),
    curl * close,
    z.clone().applyQuaternion(readyL.clone().invert().multiply(end))
  );
  l.updateMatrixWorld(true);

  // The receiving hand is in place before the right hand opens.
  // Clear the brake, return beneath the receiver and seat the wrist.
  const release = ease(t, 0.692, 0.941);
  if (t > 0.692) {
    const wrist = pos(r),
      poleR = pos(er).lerp(finalEr, release);
    const clear = 4 * release * (1 - release);
    const dest = wrist.lerp(finalR, release).addScaledVector(rel(-0.081, -0.139, -0.019), clear);
    dest.addScaledVector(
      new V(0.008, 0.055, 0.041).applyQuaternion(frame),
      ease(t, 0.697, 0.75) * (1 - ease(t, 0.768, 0.842))
    );
    const before = pos(r).sub(pos(er)).normalize(),
      start = rot(r);
    by.upperarm_r.quaternion.slerp(upperQ, release);
    by.upperarm_r.updateMatrixWorld(true);
    solveLimb(by.upperarm_r, er, r, dest, poleR);
    const axis = pos(r).sub(pos(er)).normalize();
    start.premultiply(new Q().setFromUnitVectors(before, axis));
    const arrive = readyR
      .clone()
      .premultiply(new Q().setFromUnitVectors(finalR.clone().sub(finalEr).normalize(), axis));
    orientWrist(er, r, axis, start.slerp(arrive, ease(t, 0.7, 0.89)), ease(t, 0.865, 0.935));
  }
  // Pass through a relaxed open hand between the two finger poses.
  if (t <= 0.802) {
    for (const [bone, q] of barrel.keys) bone.quaternion.copy(q);
    const contact = ease(u, 0.317, 0.38) * (1 - ease(t, 0.683, 0.734));
    hands[0]?.approach(
      ease(u, 0.113, 0.251) * (1 - ease(t, 0.74, 0.802)),
      contact * (barrel.wide ? 0.52 : 0.69),
      z.clone().negate().applyQuaternion(barrel.hand.clone().invert())
    );
    if (barrel.wide) {
      const axis = z.clone().applyQuaternion(barrel.hand.clone().invert());
      by.thumb_01_r.quaternion.premultiply(
        new Q().setFromAxisAngle(axis, 0.28 * ease(u, 0.22, 0.29) * (1 - ease(t, 0.76, 0.8)) * (1 - contact))
      );
    }
  } else {
    hands[0]?.approach(
      ease(t, 0.802, 0.883),
      MathUtils.clamp((t - 0.88) / 0.097, 0, 1),
      new V(0, -1, 0).applyQuaternion(readyR.clone().invert().multiply(end))
    );
  }
  r.updateMatrixWorld(true);
}
