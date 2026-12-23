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

export function crossDraw(root, by, hands, slot, source, t, stowing, clearTool) {
  const { carrier, gun, grip } = slot;
  const gaze = by.neck_01 && R(by.neck_01);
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
  // Give the point time to line up on the return. The same path runs
  // both ways, including when the player reverses a half-finished draw.
  t += stowing * .033 * Math.sin(2 * Math.PI * t);
  const grab = ease(t, 0, .32),
    lift = 1.10 * ease(t, .345, .605),
    sweep = ease(t, .54, .95),
    finish = ease(t, .66, .985);
  const ready = P(wrist), readyPole = P(elbow);
  const joints = [upper, elbow, wrist, by.upperarm_l, by.lowerarm_l, by.hand_l, ...hands[1].bones];
  const rest = joints.map((b) => b.quaternion.clone());
  const lean = ease(t, 0, .35) * (1 - ease(t, .36, .803));
  for (const [bone, w] of [
    [by.spine_01, 0.38],
    [by.spine_02, 0.36],
    [by.spine_03, 0.26],
  ]) {
    bone.quaternion.multiply(turn(0.24 * w * lean, 0.76 * w * lean, 0.14 * w * lean));
  }
  const tilt = base.clone().multiply(turn(.173 * lean, 0, 0)).multiply(base.clone().invert());
  const chest = R(by.spine_02.parent);
  by.spine_02.quaternion.premultiply(chest.clone().invert().multiply(tilt).multiply(chest));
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
  // A glance leads the reach, especially when finding the mouth of the
  // sheath on the return. Keep the eyes level as the shoulders turn.
  if (gaze) {
    const glance = ease(t, 0, .26) * (1 - ease(t, .37, .84));
    const look = turn((.18 + .20 * stowing) * glance, .24 * glance, -.02 * glance);
    look.premultiply(base).multiply(base.clone().invert()).multiply(gaze);
    by.neck_01.quaternion.copy(R(by.neck_01.parent).invert()).multiply(look);
    by.neck_01.updateMatrixWorld(true);
  }
  const shoulder = P(upper),
    other = P(by.upperarm_l);

  // The free hand stays open and clear above the draw path.
  const guard = other.clone().add(rel(.215 - .044 * grab, -.311 + .224 * grab, .147 + .02 * grab));
  solveLimb(by.upperarm_l, by.lowerarm_l, by.hand_l, guard, other.clone().add(rel(.36, -.4, -.194)));
  by.hand_l.quaternion.copy(by.hand_l.userData.q0);
  hands[1].pose('rest', 'cup', .44 * grab);
  by.hand_l.updateMatrixWorld(true);
  // One continuous outward curve from the moving sheath to the actual
  // guard. Let the elbow drop as the forearm turns the point forward.
  at.lerp(ready, sweep).addScaledVector(rel(-.025, .072, .084), 4 * sweep * (1 - sweep));
  const rotation = q.clone().multiply(socket);
  const home = shoulder.clone().add(rel(-.245, -.416, .202));
  const arc = 4 * grab * (1 - grab);
  at.lerp(home, 1 - grab).addScaledVector(rel(-.025, .075, .145), arc);
  const pole = shoulder.clone().add(rel(-.46, -.2, .33)).lerp(readyPole, sweep);
  solveLimb(upper, elbow, wrist, at, pole);
  const fore = P(wrist).sub(P(elbow)).normalize();
  const neutral = shoulder.clone().sub(P(elbow)).projectOnPlane(fore).normalize();
  const hand = hands[0];
  const goal = hand.orientation(fore, neutral).slerp(rotation, grab * (1 - sweep));
  orientWrist(elbow, wrist, fore, goal);
  hand.approach(grab, ease(t, 0.238, 0.346), axis.clone().applyQuaternion(socket.clone().invert()));
  joints.forEach((b, i) => b.quaternion.slerp(rest[i], i < 3 ? finish : ease(t, .66, .973)));
  upper.updateMatrixWorld(true);
  by.upperarm_l.updateMatrixWorld(true);
  // The relaxed carry passes the opposite holster earlier than the guard.
  clearTool(ease(t, .705, .84));
  // Hold the blade on the sheath axis until the point clears the lip.
  // From there the wrist drives the model, rolling only around the hilt.
  const lock = ease(t, 0.55, 0.582);
  const rot = R(source).multiply(turn(0, 0, wrap * (1 - sweep)));
  const pos = draw.lerp(source.localToWorld(grip.clone()), lock);
  gun.quaternion.copy(R(carrier).invert()).multiply(start.slerp(rot, lock));
  gun.position.copy(carrier.worldToLocal(pos)).sub(grip.clone().applyQuaternion(gun.quaternion));
}
