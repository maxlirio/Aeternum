import { Vector3 as V, Quaternion as Q, Euler, MathUtils } from 'three';
import { solveLimb, orientWrist } from './limbik.js';

const P = (b) => b.getWorldPosition(new V()),
  R = (b) => b.getWorldQuaternion(new Q());
const ease = MathUtils.smoothstep;
const turn = (x, y, z) => new Q().setFromEuler(new Euler(x, y, z, 'YXZ'));
const axis = new V(0, 0, 1);

// The leather stays on the thigh. Its pin lets the handle sit forward
// of the hip, even as the knee comes up during a stride.
export function alignSheath(root, carrier, pivot, gun, grip, roll) {
  const forward = axis.clone().applyQuaternion(R(root)).applyQuaternion(R(carrier).invert());
  const tilt = Math.atan2(forward.z, forward.y);
  pivot.quaternion.copy(turn(MathUtils.clamp(tilt + 1.1, 0.25, 2.1), 0, 0));
  gun.quaternion.copy(pivot.quaternion).multiply(roll);
  gun.position
    .set(0, 0, -pivot.position.z)
    .applyQuaternion(pivot.quaternion)
    .add(pivot.position)
    .sub(grip.clone().applyQuaternion(gun.quaternion));
}

// Some adventurer rigs have no recorded knife stance. Give the right
// wrist a stable destination in front of the moving thigh on those rigs.
export function knifeGuard(root, by, hand) {
  const base = R(root),
    shoulder = P(by.upperarm_r);
  const target = new V(-0.106, -0.37, 0.27).applyQuaternion(base).add(shoulder);
  const pole = new V(-0.34, -0.42, -0.14).applyQuaternion(base).add(shoulder);
  solveLimb(by.upperarm_r, by.lowerarm_r, by.hand_r, target, pole);
  const elbow = P(by.lowerarm_r);
  const fore = P(by.hand_r).sub(elbow).normalize();
  const up = shoulder.sub(elbow).projectOnPlane(fore).normalize();
  orientWrist(by.lowerarm_r, by.hand_r, fore, hand.orientation(fore, up));
}

export function crossDraw(root, by, hands, slot, source, t, clearTool) {
  const { carrier, gun, grip } = slot;
  const base = R(root),
    rel = (x, y, z) => new V(x, y, z).applyQuaternion(base);
  const upper = by.upperarm_r,
    elbow = by.lowerarm_r,
    wrist = by.hand_r;
  // Sample the fitted right-hand socket before turning the chest. Keep
  // this grip fixed to the hilt through both directions of the transfer.
  const seat = source.localToWorld(grip.clone()),
    inverse = R(source).invert();
  const offset = P(wrist).sub(seat).applyQuaternion(inverse);
  const socket = inverse.multiply(R(wrist));
  const grab = ease(t, 0, 0.32),
    lift = ease(t, 0.35, 0.565),
    sweep = ease(t, 0.56, 0.8),
    finish = ease(t, 0.77, 1);
  const joints = [upper, elbow, wrist, by.upperarm_l, by.lowerarm_l, by.hand_l, ...hands[1].bones];
  const rest = joints.map((b) => b.quaternion.clone());
  const lean = ease(t, 0, 0.31) * (1 - ease(t, 0.39, 0.77));
  for (const [bone, w] of [
    [by.spine_01, 0.38],
    [by.spine_02, 0.36],
    [by.spine_03, 0.26],
  ]) {
    bone.quaternion.multiply(turn(0.29 * w * lean, 0.95 * w * lean, 0.205 * w * lean));
  }
  by.neck_01?.quaternion.multiply(turn(0.09 * lean, -0.66 * lean, -0.12 * lean));
  by.spine_01.updateMatrixWorld(true);
  const start = R(gun);
  const dock = gun.localToWorld(grip.clone());
  const draw = dock
    .clone()
    .addScaledVector(axis.clone().applyQuaternion(start), -(slot.drawLength + 0.016) * lift);
  const wrap = 0.71;
  const q = start.clone().multiply(turn(0, 0, -wrap));
  const at = draw.clone().add(offset.applyQuaternion(q));
  // At the back of a running stride, turn at the waist through the
  // missing angle so the elbow can still bend without stretching the arm.
  const waist = P(by.spine_01),
    radius = P(upper).sub(waist),
    to = at.clone().sub(waist);
  const span = elbow.position.length() + wrist.position.length();
  const angle = Math.acos(
    MathUtils.clamp(
      (radius.lengthSq() + to.lengthSq() - (span * 0.947) ** 2) / (2 * radius.length() * to.length()),
      -1,
      1
    )
  );
  const delta = MathUtils.clamp(radius.angleTo(to) - angle, 0, 0.54) * grab * (1 - sweep);
  if (delta > 0) {
    const adjust = new Q().setFromAxisAngle(radius.cross(to).normalize(), delta);
    const parent = R(by.spine_01.parent);
    by.spine_01.quaternion.premultiply(parent.clone().invert().multiply(adjust).multiply(parent));
    by.spine_01.updateMatrixWorld(true);
  }
  const shoulder = P(upper),
    other = P(by.upperarm_l);
  const center = shoulder.clone().lerp(other, 0.5);
  // The free hand stays open and clear above the draw path.
  const guard = other.clone().add(rel(0.16, -0.23, 0.18));
  solveLimb(by.upperarm_l, by.lowerarm_l, by.hand_l, guard, other.clone().add(rel(0.37, -0.35, -0.24)));
  by.hand_l.quaternion.copy(by.hand_l.userData.q0);
  hands[1].pose('rest');
  by.hand_l.updateMatrixWorld(true);
  at.lerp(center.clone().add(rel(-0.18, -0.285, 0.378)), sweep);
  const rotation = q.clone().multiply(socket);
  const home = shoulder.clone().add(rel(-0.185, -0.438, 0.202));
  const arc = 4 * grab * (1 - grab);
  at.lerp(home, 1 - grab).addScaledVector(rel(-0.025, 0.075, 0.145), arc);
  const pole = shoulder.clone().add(rel(-0.46, -0.2, 0.33));
  solveLimb(upper, elbow, wrist, at, pole);
  const fore = P(wrist).sub(P(elbow)).normalize();
  const neutral = shoulder.clone().sub(P(elbow)).projectOnPlane(fore).normalize();
  const hand = hands[0];
  const goal = hand.orientation(fore, neutral).slerp(rotation, grab * (1 - sweep));
  orientWrist(elbow, wrist, fore, goal);
  hand.approach(grab, ease(t, 0.238, 0.346), axis.clone().applyQuaternion(socket.clone().invert()));
  joints.forEach((b, i) => b.quaternion.slerp(rest[i], finish));
  upper.updateMatrixWorld(true);
  by.upperarm_l.updateMatrixWorld(true);
  clearTool(ease(t, 0.79, 0.96));
  // Hold the blade on the sheath axis until the point clears the lip.
  // From there the wrist drives the model, rolling only around the hilt.
  const lock = ease(t, 0.555, 0.61);
  const rot = R(source).multiply(turn(0, 0, wrap * (1 - ease(t, 0.56, 0.84))));
  const pos = draw.lerp(source.localToWorld(grip.clone()), lock);
  gun.quaternion.copy(R(carrier).invert()).multiply(start.slerp(rot, lock));
  gun.position.copy(carrier.worldToLocal(pos)).sub(grip.clone().applyQuaternion(gun.quaternion));
}
