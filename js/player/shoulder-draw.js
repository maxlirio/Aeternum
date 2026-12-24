// The right elbow leads the reach. Interpolate two unit directions, not
// hand positions through the chest. At the latch solve the triangle exactly
// so the same motion works with different arm lengths and backpack depths.
import { Vector3 as V, Quaternion as Q, MathUtils, Euler, Matrix4 } from 'three';
import { solveLimb, orientWrist } from './limbik.js';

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

// Pull back the drawing shoulder, make room beside the ear and unwind
// into the catch. Keep the legs on the walking/standing animation.
export function windUp(by, t, ranged) {
  const reach = ease(t, 0, 0.32) * (1 - ease(t, 0.385, 0.79));
  const pull = ease(t, 0.31, 0.5) * (1 - ease(t, 0.5, 0.82));
  const catchWeight = ease(t, 0.56, 0.81) * (1 - ease(t, 0.81, 1));
  const yaw = -0.28 * reach + (ranged ? 0.08 : 0.19) * catchWeight;
  const roll = -0.1 * reach - 0.055 * pull + 0.046 * catchWeight;
  const lean = 0.1 * reach - 0.06 * pull + 0.075 * catchWeight;
  for (const [bone, weight] of [
    [by.spine_01, 0.35],
    [by.spine_02, 0.4],
    [by.spine_03, 0.25],
  ]) {
    bone.quaternion.multiply(new Q().setFromEuler(new Euler(lean * weight, yaw * weight, roll * weight, 'YXZ')));
  }
  by.neck_01?.quaternion.multiply(new Q().setFromEuler(new Euler(0.11 * reach, -0.82 * yaw, -0.09 * reach, 'YXZ')));
  by.spine_01.updateMatrixWorld(true);
}

export function shoulderDraw(by, hands, slot, source, t, stowing = 0) {
  const { carrier, gun, grip, roll, heavy, barrel } = slot;
  const ranged = slot.ranged && !barrel;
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
  const shoulder = pos(upper);
  const finalUpper = pos(elbow).sub(shoulder),
    finalFore = pos(hand).sub(pos(elbow));
  const a = finalUpper.length(),
    b = finalFore.length();
  const finalHand = rot(hand),
    end = rot(source),
    dock = rot(carrier).multiply(roll);
  // A muzzle-up rifle is a reversed shaft. In this frame +Z points
  // away from the grasp, toward either the blade tip or the stock.
  if (barrel) dock.multiply(barrel.reverse);
  const palm = pos(by.middle_01_r).sub(pos(hand)).normalize().applyQuaternion(finalHand.clone().invert());
  const socket = barrel ? barrel.hand.clone() : end.clone().invert().multiply(finalHand);
  const offset = barrel
    ? barrel.offset.clone()
    : pos(hand).sub(source.localToWorld(grip.clone())).applyQuaternion(end.clone().invert());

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
  const pole = shoulder.clone().add(ranged ? dir(-0.93, 0.95, 0.62) : dir(barrel ? -.81 - .44 * stowing : -.40, .87 - .27 * stowing, .66));
  solveLimb(upper, elbow, hand, latch, pole);
  const caughtUpper = pos(elbow).sub(shoulder).normalize(),
    caughtFore = pos(hand).sub(pos(elbow)).normalize();
  const latchHand = dock.clone().multiply(wrap).multiply(socket);
  const handAt = 0.323,
    freeAt = 0.366;
  const pick = [handAt, caughtUpper, caughtFore];
  const entry = [
    [0, dir(-0.34, -0.91, 0.12), dir(-0.02, -0.61, 0.79)],
    [0.089, dir(-0.4, -0.715, 0.57), dir(0.14, 0.54, 0.84)],
    [barrel?.short ? .167 : .157, dir(-0.575, 0.015, 0.81), dir(0.24, 0.965, -0.04)],
    [0.232, ranged ? dir(-0.7, 0.56, 0.43) : dir(barrel ? -.78 : -.5, .61, .61), dir(0.32, 0.045, -0.95)],
    pick,
  ];
  let release;
  if (barrel && stowing && t < handAt) {
    // Once the rail has taken the weight, peel the hand out to the
    // side. The elbow drops first, the open palm follows past the
    // shoulder, and the wrist never has to reach back above the head.
    release = [
      entry[0],
      [.063, dir(-.48, -.86, .31), dir(.13, -.24, .96)],
      [.13, dir(-.74, -.58, .35), dir(.23, .88, .42)],
      [.19, dir(-.84, -.15, .51), dir(.09, .7, -.69)],
      [.25, dir(-.87, .31, .39), dir(.13, -.04, -.99)],
      pick,
    ];
  }
  // Each key carries upper arm and forearm directions in chest space.
  // Long guns pass outside the upper arm muzzle down. The stock settles
  // first, leaving the last part of the motion for the support fingers.
  const exit = ranged
    ? [
        [freeAt, caughtUpper, caughtFore],
        [0.464, dir(-0.61, 0.79, 0.06), dir(0.014, -0.045, -0.999)],
        [0.529, dir(-0.79, 0.55, 0.32), dir(-0.42, -0.259, -0.87)],
        [0.613, dir(-0.94, 0.232, 0.25), dir(-0.587, -0.799, -0.09)],
        [0.687, dir(-0.854, -0.135, 0.488), dir(-0.268, -0.68, 0.675)],
        [0.769, dir(-0.575, -0.74, 0.37), dir(0.2, -0.2, 0.96)],
        [0.93, finalUpper.normalize(), finalFore.normalize()],
      ]
    : [
        [freeAt, caughtUpper, caughtFore],
        [0.455, dir(barrel ? -.73 : -.54, .82, .22), dir(0.1, -0.15, -0.985)],
        [0.53, dir(-0.65, 0.54, 0.54), dir(-0.14, 0.54, -0.83)],
        [0.605, dir(-0.66, 0.29, 0.71), dir(0.075, 0.93, -0.36)],
        ...(barrel
          ? [
              [0.68, dir(-0.41, -0.14, 0.9), dir(0.37, 0.91, 0.22)],
              [0.766, dir(barrel.short ? -0.12 : -0.04, -0.67, 0.74), dir(0.55, 0.22, 0.81)],
              [0.845, barrel.short ? dir(.09,-.82,.56) : dir(0.31, -0.77, 0.56),
                barrel.short ? dir(.45,.04,.89) : dir(0.51, -0.13, 0.85)],
            ]
          : [
              [0.68, dir(-0.55, -0.17, 0.82), dir(0.105, 0.96, 0.254)],
              [0.77, dir(-0.46, -0.55, 0.68), dir(0.44, 0.62, 0.75)],
              [0.861, dir(-0.46, -0.73, 0.467), dir(0.473, heavy ? 0.35 : 0.18, 0.87)],
              [1, finalUpper.normalize(), finalFore.normalize()],
            ]),
      ];
  if (ranged) t = Math.min(0.93, t);
  const sample = t < handAt ? segment(entry, t) : segment(exit, Math.max(t, freeAt));
  const arm = sample(1),
    fore = sample(2);
  if (release) {
    const slip = segment(release, t);
    arm.lerp(slip(1), stowing).normalize();
    fore.lerp(slip(2), stowing).normalize();
  }
  const pivot = shoulder.clone().addScaledVector(arm, a);
  const aim = pivot.clone().addScaledVector(fore, b);
  // Bring the thumb around the underside of the stock. Leave the last
  // few centimetres for seating the web of the hand against the grip.
  const under = ranged ? ease(t, 0.185, 0.263) * (1 - ease(t, 0.263, 0.316)) : 0;
  if (under) aim.addScaledVector(new V(-0.018, -0.049, 0.012).applyQuaternion(dock), under);
  if (barrel) {
    // Reach around the brake and pull the heavier receiver clear of the pack.
    aim.addScaledVector(
      new V(-0.007, -0.082, 0).applyQuaternion(dock),
      ease(t, 0.182, 0.269) * (1 - ease(t, 0.29, 0.342))
    );
    aim.addScaledVector(dir(0, 0, -1), 0.068 * ease(t, freeAt, 0.456) * (1 - ease(t, 0.466, 0.561)));
  }
  solveLimb(upper, elbow, hand, aim, pivot);
  if (under || barrel) fore.copy(pos(hand)).sub(pos(elbow)).normalize();

  let desired;
  if (t <= freeAt) {
    // Unfold the reach backwards from contact, transporting the open hand
    // along the same arc past the ear. Close only after reaching the handle.
    const follow = (path) => {
      const palm = latchHand.clone();
      let last = caughtFore;
      for (let i = path.length - 2; i >= 0; i--) {
        const next = t >= path[i][0] ? fore : path[i][2];
        palm.premultiply(new Q().setFromUnitVectors(last, next));
        if (t >= path[i][0]) break;
        last = next;
      }
      return palm;
    };
    desired = follow(entry);
    if (release) desired.slerp(follow(release), stowing);
    const axis = ranged ? new V(0, -1, 0).applyQuaternion(socket.clone().invert()) : undefined;
    // The rifle grip faces away from the resting palm. Spread that
    // roll across the reach so the palm starts facing the thigh.
    if (ranged) desired.premultiply(new Q().setFromAxisAngle(fore, 2.3 * (1 - ease(t, 0, 0.277))));
    if (!barrel) hands[0]?.approach(ease(t, 0.113, 0.251), MathUtils.clamp((t - 0.264) / 0.102, 0, 1), axis);
  } else {
    wrap.setFromAxisAngle(zAxis, twist * (1 - ease(t, 0.47, heavy ? 0.824 : 0.93)));
    let frame;
    if (ranged) {
      // Keep the arm below and outside the stock as it comes around.
      const carry = chest.clone().multiply(new Q().setFromEuler(new Euler(1.42, 0, 0)));
      frame = dock
        .clone()
        .slerp(carry, ease(t, 0.47, 0.79))
        .slerp(end, ease(t, 0.73, 0.93));
      const line = new V(0.435, 0.49, 0.85).normalize().applyQuaternion(frame);
      const free = ease(t, freeAt, 0.53) * (1 - ease(t, 0.79, 0.927));
      frame.premultiply(new Q().slerp(new Q().setFromUnitVectors(line, fore), free));
    } else {
      // Pull up along the rail first. The tip trails behind the high
      // hand, then clears the shoulder as the elbow drops. A pole stays
      // tipped back longer to keep the lower shaft clear of the knees.
      const axis = segment(
        [
          [freeAt, zAxis.clone().applyQuaternion(dock)],
          [0.455, dir(0.51, -0.83, -0.22)],
          [0.53, dir(0.15, -0.78, -0.62)],
          [0.605, dir(-0.085, -0.355, -0.93)],
          ...(barrel
            ? [
                [0.68, dir(-0.52, 0.27, -0.8)],
                [0.766, dir(-0.42, 0.77, -0.36)],
                [0.845, dir(-0.28, 0.92, -0.27)],
              ]
            : [
                [0.68, dir(-0.16, 0.2, -0.97)],
                [0.774, dir(-0.14, 0.83, -0.52)],
                [0.872, slot.pole ? dir(0.19, 0.94, -0.31) : dir(0.03, 0.996, 0.08)],
                [1, zAxis.clone().applyQuaternion(end)],
              ]),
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
        .slerp(end, barrel ? 0 : ease(t, heavy ? 0.715 : 0.802, 1));
    }
    desired = frame.multiply(wrap).multiply(socket);
  }
  // At either endpoint the authored socket wins. While the weapon is
  // free, swing it about the wrist instead of folding the wrist back.
  const knuckles = palm.applyQuaternion(desired);
  const bend = knuckles.angleTo(fore);
  const limit = 0.18 + (barrel ? 0.43 : 0.31) * ease(t, 0.16, 0.3);
  if (bend > limit) {
    const weight =
      (1 - limit / bend) *
      (1 - ease(t, ranged ? 0.87 : 0.94, ranged ? 0.93 : 1)) *
      (1 - ease(t, 0.256, handAt) + ease(t, freeAt, 0.51));
    desired.premultiply(new Q().slerp(new Q().setFromUnitVectors(knuckles, fore), weight));
  }
  orientWrist(elbow, hand, fore, desired, ranged ? ease(t, 0.836, 0.93) : slot.pole ? ease(t, 0.827, 1) : 0);
  if (barrel) {
    const direction = zAxis.clone().applyQuaternion(desired.clone().multiply(socket.invert())).negate();
    const pickup = pos(hand).sub(offset.applyQuaternion(barrel.hand.clone().invert()).applyQuaternion(desired));
    return { direction, pickup, mounted: t <= freeAt };
  }
  if (t <= freeAt) return;
  const frame = desired.multiply(socket.invert()).multiply(wrap.clone().invert());
  if (!ranged) offset.z *= ease(t, 0.5, heavy ? 0.82 : 0.93);
  const at = pos(hand).sub(offset.applyQuaternion(wrap).applyQuaternion(frame));
  gun.position.copy(carrier.worldToLocal(at));
  gun.quaternion.copy(rot(carrier).invert()).multiply(frame);
  gun.position.sub(grip.clone().applyQuaternion(gun.quaternion));
}
