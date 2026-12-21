// The right elbow leads the reach. Interpolate two unit directions, not
// hand positions through the chest. At the latch solve the triangle exactly
// so the same motion works with different arm lengths and backpack depths.
import { Vector3 as V, Quaternion as Q, MathUtils, Euler, Matrix4 } from 'three';
import { solveLimb } from './limbik.js';

const pos = (n) => n.getWorldPosition(new V());
const rot = (n) => n.getWorldQuaternion(new Q());
const ease = MathUtils.smoothstep;
const zAxis = new V(0, 0, 1);

function segment(points, t) {
  let i = 0;
  while (i + 2 < points.length && points[i + 1][0] < t) i++;
  const a = points[i],
    b = points[i + 1];
  const u = (t - a[0]) / (b[0] - a[0]);
  // Hermite interpolation with shared tangents, zero speed at the latch.
  return (column) => {
    const p = points[i - 1] || a,
      n = points[i + 2] || b;
    const v = a[column].clone().lerp(b[column], u * u * (3 - 2 * u));
    if (p !== a)
      v.addScaledVector(b[column].clone().sub(p[column]), (u * (1 - u) ** 2 * (b[0] - a[0])) / (b[0] - p[0]));
    if (n !== b)
      v.addScaledVector(n[column].clone().sub(a[column]), (-u * u * (1 - u) * (b[0] - a[0])) / (n[0] - a[0]));
    return v.normalize();
  };
}

// Point the forearm along the solved bones and let it take the roll.
// Otherwise the glove twists around a motionless cuff.
function orient(elbow, hand, axis, desired) {
  const fore = desired.clone().multiply(hand.userData.q0.clone().invert());
  const line = hand.position.clone().normalize().applyQuaternion(fore);
  fore.premultiply(new Q().setFromUnitVectors(line, axis));
  elbow.quaternion.copy(rot(elbow.parent).invert()).multiply(fore);
  hand.quaternion.copy(fore.invert()).multiply(desired);
  elbow.updateMatrixWorld(true);
}

export function shoulderDraw(by, hands, slot, source, t) {
  const { carrier, gun, grip, roll, ranged } = slot;
  const chest = rot(by.spine_03);
  const dir = (x, y, z) => new V(x, y, z).normalize().applyQuaternion(chest);
  const upper = by.upperarm_r,
    elbow = by.lowerarm_r,
    hand = by.hand_r;
  // The collarbone elevates as the elbow rises. Its length stays fixed.
  const lift = ease(t, 0.045, 0.248) * (1 - ease(t, 0.48, 0.77));
  const clav = by.clavicle_r;
  if (clav && lift > 0) {
    const axis = dir(0, 0, 1);
    const q = new Q().setFromAxisAngle(axis, -0.21 * lift);
    const before = rot(clav);
    clav.quaternion.copy(rot(clav.parent).invert()).multiply(q).multiply(before);
    clav.updateMatrixWorld(true);
  }
  const finalElbow = elbow.quaternion.clone(),
    finalWrist = hand.quaternion.clone();
  const shoulder = pos(upper);
  const finalUpper = pos(elbow).sub(shoulder),
    finalFore = pos(hand).sub(pos(elbow));
  const a = finalUpper.length(),
    b = finalFore.length();
  const finalHand = rot(hand),
    end = rot(source),
    dock = rot(carrier).multiply(roll);
  const palm = pos(by.middle_01_r).sub(pos(hand)).normalize().applyQuaternion(finalHand.clone().invert());
  const socket = end.clone().invert().multiply(finalHand);
  const offset = pos(hand).sub(source.localToWorld(grip.clone())).applyQuaternion(end.clone().invert());

  // A round haft can turn in the palm. Match the projected palm to the
  // reach behind the ear, then roll into the authored fighting grip.
  const localPalm = palm.clone().applyQuaternion(socket);
  const approach = dir(0.21, -0.48, -0.86).applyQuaternion(dock.clone().invert());
  const angle = Math.atan2(approach.y, approach.x) - Math.atan2(localPalm.y, localPalm.x);
  const twist = ranged ? 0 : Math.atan2(Math.sin(angle), Math.cos(angle));
  const wrap = new Q().setFromAxisAngle(zAxis, twist);
  const gripOffset = offset.clone().applyQuaternion(wrap);
  if (!ranged) gripOffset.z = 0;
  const latch = pos(carrier).add(gripOffset.applyQuaternion(dock));
  const pole = shoulder.clone().add(ranged ? dir(-0.93, 0.95, 0.62) : dir(-0.24, 1, 0.62));
  solveLimb(upper, elbow, hand, latch, pole);
  const caughtUpper = pos(elbow).sub(shoulder).normalize(),
    caughtFore = pos(hand).sub(pos(elbow)).normalize();
  const latchHand = dock.clone().multiply(wrap).multiply(socket);
  const handAt = 0.36,
    freeAt = 0.405;
  const pick = [handAt, caughtUpper, caughtFore];
  const entry = [
    [0, dir(-0.37, -0.91, 0.11), dir(-0.04, -0.94, 0.31)],
    [0.093, dir(-0.51, -0.61, 0.63), dir(-0.11, 0.42, 0.9)],
    [0.181, dir(-0.54, 0.27, 0.8), dir(0.045, 0.97, -0.23)],
    [0.263, dir(-0.54, 0.75, 0.42), dir(0.26, -0.25, -0.93)],
    pick,
  ];
  const exit = [
    [freeAt, caughtUpper, caughtFore],
    [0.51, dir(-0.77, 0.62, -0.13), dir(-0.05, -0.52, -0.85)],
    [0.64, dir(-0.97, 0.19, -0.1), dir(-0.47, -0.86, 0.12)],
    [0.77, dir(-0.74, -0.65, 0.15), dir(-0.04, -0.32, 0.95)],
    [0.88, dir(-0.46, -0.85, 0.18), dir(0.35, 0.055, 0.94)],
    [1, finalUpper.normalize(), finalFore.normalize()],
  ];
  const sample = t < handAt ? segment(entry, t) : segment(exit, Math.max(t, freeAt));
  const arm = sample(1),
    fore = sample(2);
  const pivot = shoulder.clone().addScaledVector(arm, a);
  solveLimb(upper, elbow, hand, pivot.clone().addScaledVector(fore, b), pivot);

  let desired;
  if (t <= freeAt) {
    // Unfold the reach backwards from contact, transporting the open hand
    // along the same arc past the ear. Close only after reaching the handle.
    desired = latchHand.clone();
    let last = caughtFore;
    for (let i = entry.length - 2; i >= 0; i--) {
      const next = t >= entry[i][0] ? fore : entry[i][2];
      desired.premultiply(new Q().setFromUnitVectors(last, next));
      last = next;
      if (t >= entry[i][0]) break;
    }
    if (t < 0.35) hands[0]?.pose('rest', 'cup', ease(t, 0.19, 0.35));
  } else {
    const seat = ease(t, 0.75, 1);
    wrap.setFromAxisAngle(zAxis, twist * (1 - ease(t, 0.49, 0.92)));
    let frame;
    if (ranged) {
      // Keep the arm below and outside the stock as it comes around.
      const carry = chest.clone().multiply(new Q().setFromEuler(new Euler(1.42, 0, 0)));
      frame = dock
        .clone()
        .slerp(carry, ease(t, 0.47, 0.79))
        .slerp(end, seat);
      const line = new V(0.38, 0.49, 0.85).normalize().applyQuaternion(frame);
      const free = ease(t, freeAt, 0.53) * (1 - ease(t, 0.8, 0.97));
      frame.premultiply(new Q().slerp(new Q().setFromUnitVectors(line, fore), free));
    } else {
      // Roll a long haft outboard before swinging its head forwards.
      // Carry its axis perpendicular to the palm, with the butt behind.
      const axis = segment(
        [
          [freeAt, zAxis.clone().applyQuaternion(dock)],
          [0.495, dir(-0.205, -0.97, 0.05)],
          [0.565, dir(-0.19, -0.59, 0.82)],
          [0.645, dir(-0.08, 0.11, 0.99)],
          [0.765, dir(0.12, 0.98, 0.07)],
          [0.875, dir(0.026, 0.99, 0.1)],
          [1, zAxis.clone().applyQuaternion(end)],
        ],
        t
      )(1);
      const x = fore.clone().projectOnPlane(axis).normalize();
      const tangent = new V().crossVectors(axis, x);
      const w = localPalm.clone().applyQuaternion(wrap);
      const carry = new Q()
        .setFromRotationMatrix(new Matrix4().makeBasis(x, tangent, axis))
        .multiply(new Q().setFromAxisAngle(zAxis, -Math.atan2(w.y, w.x)));
      frame = dock
        .clone()
        .slerp(carry, ease(t, freeAt, 0.49))
        .slerp(end, ease(t, 0.8, 1));
    }
    desired = frame.multiply(wrap).multiply(socket);
  }
  // At either endpoint the authored socket wins. While the weapon is
  // free, swing it about the wrist instead of folding the wrist back.
  const knuckles = palm.applyQuaternion(desired);
  const bend = knuckles.angleTo(fore);
  const limit = 0.18 + 0.31 * ease(t, 0.16, 0.3);
  if (bend > limit) {
    const weight = (1 - limit / bend) * (1 - ease(t, 0.94, 1)) * (1 - ease(t, 0.28, 0.36) + ease(t, freeAt, 0.51));
    desired.premultiply(new Q().slerp(new Q().setFromUnitVectors(knuckles, fore), weight));
  }
  orient(elbow, hand, fore, desired);
  if (t > 0.97) {
    elbow.quaternion.slerp(finalElbow, ease(t, 0.97, 1));
    hand.quaternion.slerp(finalWrist, ease(t, 0.97, 1));
    elbow.updateMatrixWorld(true);
  }
  if (t <= freeAt) return;
  const frame = desired.multiply(socket.invert()).multiply(wrap.clone().invert());
  if (!ranged) offset.z *= ease(t, 0.54, 0.93);
  const at = pos(hand).sub(offset.applyQuaternion(wrap).applyQuaternion(frame));
  gun.position.copy(carrier.worldToLocal(at));
  gun.quaternion.copy(rot(carrier).invert()).multiply(frame);
  gun.position.sub(grip.clone().applyQuaternion(gun.quaternion));
}
