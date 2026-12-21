// One rigid handle, with a grip that can turn around it in either palm.
// The motion clips supply feet, hips and shoulders. Fit the hands last.
import { Vector3 as V, Quaternion as Q, Matrix4, MathUtils } from 'three';
import { solveLimb } from './limbik.js';
const up = new V(0, 1, 0),
  along = new V(0, 0, 1);
const { smoothstep: smooth, clamp } = MathUtils;

function arm(by, s, g) {
  const socket = by['socket_hand_' + s],
    hand = by['hand_' + s];
  const inv = new Q().fromArray(g.q).normalize().invert();
  const rotation = inv.clone().multiply(socket.quaternion.clone().invert());
  const offset = new V().fromArray(g.p).negate().applyQuaternion(inv);
  const z = offset.z;
  offset.z = 0;
  offset.sub(socket.position.clone().applyQuaternion(rotation));
  const palm = by['middle_01_' + s].position.clone().normalize().applyQuaternion(rotation);
  return {
    upper: by['upperarm_' + s],
    lower: by['lowerarm_' + s],
    hand,
    sign: s === 'r' ? -1 : 1,
    rotation,
    offset,
    palm,
    z,
    shoulder: new V(),
    target: new V(),
    pole: new V(),
    reach: 0,
    fore: 0,
    upperLength: 0,
    neutral: hand.userData.q0.clone().invert(),
    rest: hand.position.clone().normalize(),
  };
}

export function haftPose(root, by, prop, stored, axe) {
  const two = prop.userData.meta.two;
  if (!stored.r || !by.socket_hand_r || (two && (!stored.l || !by.socket_hand_l))) return null;
  const right = arm(by, 'r', stored.r);
  const arms = two ? [right, arm(by, 'l', stored.l)] : [right];
  const base = two ? arms[1].z : right.z;
  const front = new V(),
    side = new V(),
    rise = new V(),
    axis = new V(),
    edge = new V(),
    cross = new V();
  const center = new V(),
    grip = new V(),
    dir = new V(),
    pole = new V(),
    tangent = new V();
  const tmp = new V(),
    v = new V(),
    w = new V(),
    radial = new V(),
    wrist = new V();
  const frame = new Q(),
    q = new Q(),
    rot = new Q(),
    basis = new Matrix4();
  const body = ['spine_01', 'spine_02', 'spine_03', 'pelvis', 'head'].map((k) => ({
    bone: by[k],
    pos: new V(),
    r: k === 'head' ? 0.21 : 0.245,
  }));
  const end = prop.userData.meta.tip[2] - base;
  const seated = new Q().fromArray(stored.r.q).normalize();
  const origin = new V().fromArray(stored.r.p);
  let extension = 0,
    raised = 0;
  function locate(a) {
    grip.copy(center).addScaledVector(axis, a.slide);
    dir.subVectors(grip, a.shoulder);
    const d = Math.max(0.01, dir.length());
    dir.multiplyScalar(1 / d);
    // Approximate the palm as an extension of the forearm to find an
    // elbow plane. Steer it toward a square wrist without changing sides.
    const length = a.fore + a.offset.length();
    const mid = (d * d + a.upperLength * a.upperLength - length * length) / (2 * d);
    const h = Math.sqrt(Math.max(0, a.upperLength * a.upperLength - mid * mid));
    const drive = a === right ? extension : raised + 0.32 * (1 - raised);
    pole
      .copy(up)
      .multiplyScalar(-0.99 + 0.66 * drive)
      .addScaledVector(side, a.sign * (0.66 + 0.34 * drive))
      .addScaledVector(front, -0.24 + 0.355 * drive);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    tangent.crossVectors(dir, pole);
    const error = (d - mid) * dir.dot(axis) - h * pole.dot(axis) - a.palm.z * a.fore;
    const gradient = h * tangent.dot(axis);
    const turn = clamp((error * gradient) / (gradient * gradient + 0.03), -0.66, 0.66);
    pole.applyAxisAngle(dir, turn);
    a.pole.copy(a.shoulder).add(pole);
    radial
      .copy(dir)
      .multiplyScalar(d - mid)
      .addScaledVector(pole, -h);
    // In handle coordinates, match the projected forearm to the measured
    // wrist-to-knuckle direction. Account for the socket's lateral offset.
    radial.applyQuaternion(q.copy(frame).invert());
    v.copy(a.palm).multiplyScalar(a.fore).sub(a.offset);
    a.roll = Math.atan2(radial.y, radial.x) - Math.atan2(v.y, v.x);
    rot.setFromAxisAngle(along, a.roll).premultiply(frame);
    a.target.copy(a.offset).applyQuaternion(rot).add(grip);
  }
  function fit(a) {
    solveLimb(a.upper, a.lower, a.hand, a.target, a.pole);
    rot.setFromAxisAngle(along, a.roll).premultiply(frame).multiply(a.rotation);
    // Twist the forearm with the glove. Only the remaining bend is left
    // at the cuff. Both rotations preserve the solved wrist position.
    a.hand.getWorldPosition(wrist);
    dir.subVectors(wrist, a.lower.getWorldPosition(tmp)).normalize();
    const desired = q.copy(rot).multiply(a.neutral);
    v.copy(a.rest).applyQuaternion(desired);
    desired.premultiply(bend.setFromUnitVectors(v, dir));
    a.lower.quaternion.copy(a.upper.getWorldQuaternion(parent).invert()).multiply(desired);
    a.hand.quaternion.copy(desired.invert()).multiply(rot);
    a.lower.updateMatrixWorld(true);
  }
  const bend = new Q(),
    parent = new Q();
  return (takes, speed) => {
    root.updateMatrixWorld(true);
    front.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(q)).setY(0).normalize();
    side.crossVectors(up, front);
    center.lerpVectors(by.upperarm_l.getWorldPosition(tmp), by.upperarm_r.getWorldPosition(w), 0.5);
    const run = smooth(speed, 0.5, 4);
    let x = two ? 0.135 : -0.29,
      y = (two ? -0.31 : -0.38) - 0.045 * run,
      z = two ? 0.37 : 0.345;
    let plane = two ? 0.89 : 0.35,
      angle = two ? 1.38 : 0.97;
    const wide = Math.min(0.44, right.z - base);
    let spread = wide,
      yaw = 0;
    extension = raised = 0;
    for (const t of takes) {
      if (!t.haft || t.k <= 0) continue;
      const phase = ((t.struckAt ?? t.t) - t.from) / (t.end - t.from);
      const high = t.id === 'cut_a_g',
        low = t.id === 'cut_c_g';
      const load = smooth(phase, 0, 0.3),
        swing = smooth(phase, 0.3, 0.695);
      const check = t.struckAt == null ? 0 : smooth(t.t - t.struckAt, 0, 0.15);
      const reach = Math.sin(Math.PI * swing),
        weight = t.k;
      // Draw the head back outside the elbow instead of reversing
      // along the extended forearm through the centre of the chest.
      if (two) yaw -= (high ? 0.17 : 0.42) * smooth(phase, 0.46, 0.73) * weight;
      extension += smooth(phase, 0.18, 0.52) * weight;
      raised += smooth(phase, 0.02, 0.29) * (1 - smooth(phase, 0.55, 0.72)) * weight;
      const slope = high ? (axe ? 0.48 : 0.24) : low ? 0.69 : 0.53;
      plane += (slope - plane) * load * weight;
      angle += (1.25 + (axe ? 0.61 : 0.74) * load - (axe ? 2.38 : 2.53) * swing + 0.105 * check - angle) * weight;
      const pull = two ? (high ? 0.16 : 0.23) : high ? 0.07 : 0.11;
      x +=
        ((two ? 0.12 : -0.27) - pull * load + (two ? (high ? 0.1 : 0.174) : high ? 0.19 : 0.3) * swing - x) *
        weight;
      y +=
        (-0.31 +
          (high ? 0.43 : 0.28) * load -
          (high ? 0.365 : 0.205) * swing +
          (two ? 0 : 0.098) * swing +
          0.05 * reach -
          y) *
        weight;
      z += (0.375 + 0.035 * load - 0.065 * swing - 0.045 * check - z) * weight;
      // The lower hand stays planted while the upper hand slides down
      // for leverage. Recover the wide grip as the head comes back up.
      spread += (two ? 0.135 - wide : 0) * smooth(phase, 0.11, 0.51) * weight;
    }
    rise.copy(up).multiplyScalar(Math.cos(plane)).addScaledVector(side, -Math.sin(plane));
    axis.copy(rise).multiplyScalar(Math.sin(angle)).addScaledVector(front, Math.cos(angle));
    edge.copy(front).multiplyScalar(Math.sin(angle)).addScaledVector(rise, -Math.cos(angle));
    axis.applyAxisAngle(up, yaw);
    edge.applyAxisAngle(up, yaw);
    cross.crossVectors(axis, edge);
    // Axe blades lead along model -Y. The hammer's striking face is +X.
    frame.setFromRotationMatrix(
      axe ? basis.makeBasis(cross, edge.negate(), axis) : basis.makeBasis(edge, cross, axis)
    );
    const minForward = center.dot(front) + 0.245;
    center.addScaledVector(side, x).addScaledVector(up, y).addScaledVector(front, z);
    for (const a of arms) {
      a.slide = a === right ? spread : 0;
      a.upper.getWorldPosition(a.shoulder);
      a.lower.getWorldPosition(tmp);
      a.upperLength = tmp.distanceTo(a.shoulder);
      a.fore = tmp.distanceTo(a.hand.getWorldPosition(wrist));
      a.reach = 0.972 * (a.upperLength + a.fore);
    }
    // A forearm in line with the haft would fold the wrist back over
    // itself. Keep the near end within a bent arm's reach along the axis.
    for (const a of arms) {
      const dist = dir.subVectors(center, a.shoulder).dot(axis) + a.slide;
      const max = a.upperLength + (two ? 0.106 : 0.055);
      if (dist > max) center.addScaledVector(axis, max - dist);
    }
    for (const part of body) part.bone.getWorldPosition(part.pos);
    for (let pass = 0; pass < 8; pass++) {
      let moved = false;
      const push = minForward - center.dot(front);
      if (two && push > 0.0001) {
        center.addScaledVector(front, push);
        moved = true;
      }
      for (const { pos, r } of body) {
        dir.subVectors(center, pos);
        dir.addScaledVector(axis, clamp(-dir.dot(axis), -0.095, end));
        const gap = r - dir.length();
        if (gap > 0.0001) {
          center.addScaledVector(dir.normalize(), gap);
          moved = true;
        }
      }
      for (const a of arms) {
        locate(a);
        dir.subVectors(a.target, a.shoulder);
        const gap = dir.length() - a.reach;
        if (gap > 0.0001) {
          center.addScaledVector(dir.normalize(), -gap);
          moved = true;
        }
      }
      if (!moved) break;
    }
    for (const a of arms) {
      locate(a);
      fit(a);
    }
    prop.quaternion.copy(seated).multiply(q.setFromAxisAngle(along, -right.roll));
    prop.position.copy(origin).add(v.set(0, 0, right.z - base - spread).applyQuaternion(prop.quaternion));
    if (!two) {
      by.upperarm_l.getWorldPosition(center);
      grip.copy(center).addScaledVector(front, 0.235).addScaledVector(up, -0.13).addScaledVector(side, 0.08);
      pole.copy(center).addScaledVector(side, 0.56).addScaledVector(up, -1);
      solveLimb(by.upperarm_l, by.lowerarm_l, by.hand_l, grip, pole);
    }
  };
}
