// One rigid handle, with a grip that can turn around it in either palm.
// Resolve the body motion before fitting the hands.
import { Vector3 as V, Quaternion as Q, Matrix4, MathUtils } from 'three';
import { heavySwing } from './heavy-swing.js';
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
    elbow: new V(),
    target: new V(),
    pole: new V(),
    reach: 0,
    fore: 0,
    upperLength: 0,
    neutral: hand.userData.q0.clone().invert(),
    rest: hand.position.clone().normalize(),
  };
}

// Leave space for the shaft under the glove pads. Ease the middle
// knuckle only in its own curl plane, without changing finger splay.
function poleGrip(by, side, grip) {
  const fingers = { ...grip.fingers };
  for (const digit of ['index', 'middle', 'ring', 'thumb']) {
    const joint = digit + '_02_' + side,
      tip = digit + '_03_' + side;
    if (!by[joint] || !by[tip] || !fingers[joint]) continue;
    const rotation = new Q().fromArray(fingers[joint]).normalize();
    const from = by[tip].position.clone().normalize().applyQuaternion(rotation);
    const to = by[joint].position.clone().normalize();
    const open = new Q().setFromUnitVectors(from, to);
    fingers[joint] = rotation.premultiply(new Q().slerp(open, digit === 'thumb' ? 0.08 : 0.105)).toArray();
  }
  return { ...grip, fingers };
}

export function haftPose(root, by, prop, stored, form) {
  const axe = form === 'axe',
    lance = form === 'lance';
  const two = prop.userData.meta.two;
  if (!stored.r || !by.socket_hand_r || (two && (!stored.l || !by.socket_hand_l)) || (lance && !two)) return null;
  if (lance) {
    stored.r = poleGrip(by, 'r', stored.r);
    stored.l = poleGrip(by, 'l', stored.l);
  }
  const heavy = two && !lance && heavySwing(by, axe);
  const right = arm(by, 'r', stored.r);
  const arms = two ? [right, arm(by, 'l', stored.l)] : [right];
  const base = two && !lance ? arms[1].z : right.z;
  if (lance) {
    // Oppose the thumbs. Turn the whole forward grip end for end in
    // shaft space, preserving the stored finger curl and palm offset.
    const reverse = new Q().setFromAxisAngle(up, Math.PI);
    const guide = arms[1];
    guide.rotation.premultiply(reverse);
    guide.offset.applyQuaternion(reverse);
    guide.palm.applyQuaternion(reverse);
  }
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
    r: k === 'head' ? 0.21 : lance ? .298 : 0.245,
  }));
  const end = prop.userData.meta.tip[2] - base;
  const seated = new Q().fromArray(stored.r.q).normalize();
  const origin = new V().fromArray(stored.r.p);
  let attack = 0, extension = 0,
    raised = 0;
  const driveWrist = new V(), aim = new V();
  let lock = false;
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
    if (lance) {
      // Follow the recorded elbow plane. Keep the driving elbow out and
      // behind the rear grip when the two hands converge in the clip.
      pole.copy(a.elbow).sub(a.shoulder);
      if (a === right) {
        const settle = (1 - attack) / .48;
        pole.copy(side).multiplyScalar(-.43 + .16 * settle)
          .addScaledVector(up, -.065 - .32 * settle)
          .addScaledVector(front, -.103 - .13 * settle);
      }
    } else {
      const drive = a === right ? extension : raised + 0.32 * (1 - raised);
      pole
        .copy(up)
        .multiplyScalar(-0.99 + 0.66 * drive)
        .addScaledVector(side, a.sign * (0.66 + 0.34 * drive))
        .addScaledVector(front, -0.24 + 0.355 * drive);
    }
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    tangent.crossVectors(dir, pole);
    const error = (d - mid) * dir.dot(axis) - h * pole.dot(axis) - a.palm.z * a.fore;
    const gradient = h * tangent.dot(axis);
    const turn = clamp((error * gradient) / (gradient * gradient + 0.03), -0.66, 0.66);
    pole.applyAxisAngle(dir, turn * (!lance ? 1 : a === right ? .66 * attack : .55));
    a.pole.copy(a.shoulder).add(pole);
    radial
      .copy(dir)
      .multiplyScalar(d - mid)
      .addScaledVector(pole, -h);
    if (lance && a === right) {
      // The forearm projection alone loses its roll near full reach.
      // Keep the palm on the recorded side of the shaft through that turn.
      radial.lerp(w.subVectors(center, driveWrist).setLength(length), 0.4 * (1 - Math.sqrt(attack)));
    }
    // Match the projected forearm to the wrist-to-knuckle direction in shaft space.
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
  return (takes, speed, refit = false) => {
    root.updateMatrixWorld(true);
    front.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(q)).setY(0).normalize();
    side.crossVectors(up, front);

    if (lance) {
      // Carry on the fighting line, with the butt beside the rear hip.
      // The lead hand is already forward when the next action starts.
      const run = smooth(speed, .4, 4);
      grip.lerpVectors(by.upperarm_r.getWorldPosition(tmp), by.upperarm_l.getWorldPosition(w), .5);
      center.copy(grip).addScaledVector(side, -.342).addScaledVector(up, -.308).addScaledVector(front, -.078 + .04 * run);
      axis.copy(front).addScaledVector(side, .484 + .15 * run).addScaledVector(up, .19 + .245 * run).normalize();
      right.hand.getWorldPosition(driveWrist);
      right.slide = 0;
      arms[1].slide = .514 - .041 * run;
      lock = false;
      attack = .52;
      for (const t of takes) {
        if (!t.pointWork || t.sword || !t.k || !t.ready) continue;
        const f = t.ready * t.k, swing = t.sweep;
        const extension = t.drive, arc = t.arc;
        // A beat pushes one hand across as the other draws back. The
        // height of the butt changes before the head accelerates.
        const reverse = swing < 0 ? smooth(speed, .25, 2.5) : 0;
        const x = swing ? -.333 + swing * (.18 * arc - .072) - .026 * run - .124 * reverse : -.355 + (.116 - .121 * run) * extension;
        const y = swing ? -.253 + swing * (.065 - .172 * arc) - .08 * reverse * (1 - extension) : -.261 + (t.finish ? .154 - .115 * run : .087) * extension;
        const z = -.117 * run * extension + (swing ? -.093 + .269 * extension + .127 * reverse : -.214 + (t.finish ? .503 : .46) * extension);
        grip.lerpVectors(by.upperarm_r.getWorldPosition(tmp), by.upperarm_l.getWorldPosition(w), .5);
        grip.addScaledVector(side, x).addScaledVector(up, y).addScaledVector(front, z);
        aim.copy(t.aim).applyQuaternion(root.getWorldQuaternion(q)).add(root.getWorldPosition(tmp));
        dir.subVectors(aim, grip).normalize();
        lock = !swing && f > .99;
        if (swing) {
          dir.applyAxisAngle(up, swing * ((swing < 0 ? .596 - .214 * reverse : .702) - 1.22 * arc));
          dir.addScaledVector(up, swing * (.26 - .43 * arc)).normalize();
        }
        center.lerp(grip, f);
        axis.lerp(dir, f).normalize();
        const spacing = swing ? .537 - .132 * extension : .536 - (t.finish ? .265 : .222) * extension;
        arms[1].slide = MathUtils.lerp(arms[1].slide, spacing, f);
        attack = MathUtils.lerp(attack, 1, f);
      }
      poleFrame();
      return resolve(-Infinity, 0);
    }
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
      if (!t.haft || t.k <= 0 || Boolean(t.heavy) !== two) continue;
      const weight = t.k;
      if (two) {
        // Choose footing during the lift. Commit before release so a
        // dodging opponent cannot drag a planted attacker along with them.
        if (!refit && t.t < t.from + 0.32 * (t.end - t.from)) {
          const target = t.notify?.model?.();
          if (target?.visible) {
            const gap = target.getWorldPosition(tmp).sub(root.getWorldPosition(w)).dot(front);
            const close = 1 - smooth(gap, 0.98, 1.31);
            const delta = (t.t - (t.footSample ?? t.t)) / t.rate;
            t.inside = MathUtils.damp(t.inside ?? close, close, 9, delta);
            t.footSample = t.t;
          }
        }
        const pose = heavy(t, front, side, speed, refit);
        yaw += pose.yaw * weight;
        plane += (pose.plane - plane) * weight;
        angle += (pose.angle - angle) * weight;
        x += (pose.x - x) * weight;
        y += (pose.y - y) * weight;
        z += (pose.z - z) * weight;
        spread += (0.135 - wide) * pose.slide * weight;
        extension += pose.extend * weight;
        raised += pose.raise * weight;
        continue;
      }
      const phase = ((t.struckAt ?? t.t) - t.from) / (t.end - t.from);
      const high = t.id === 'cut_a_g',
        low = t.id === 'cut_c_g';
      const load = smooth(phase, 0, 0.3),
        swing = smooth(phase, 0.3, 0.695);
      const check = t.struckAt == null ? 0 : smooth(t.t - t.struckAt, 0, 0.15);
      extension += smooth(phase, 0.18, 0.52) * weight;
      plane += ((high ? 0.48 : low ? 0.69 : 0.53) - plane) * load * weight;
      angle += (1.25 + 0.61 * load - 2.38 * swing + 0.105 * check - angle) * weight;
      x += (-0.27 - (high ? 0.07 : 0.11) * load + (high ? 0.19 : 0.3) * swing - x) * weight;
      y +=
        (-0.31 +
          (high ? 0.43 : 0.28) * load -
          (high ? 0.267 : 0.107) * swing +
          0.05 * Math.sin(Math.PI * swing) -
          y) *
        weight;
      z += (0.375 + 0.035 * load - 0.065 * swing - 0.045 * check - z) * weight;
    }
    center.lerpVectors(by.upperarm_l.getWorldPosition(tmp), by.upperarm_r.getWorldPosition(w), 0.5);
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
    const minForward = center.dot(front) + 0.245 + (two ? 0.027 * extension : 0);
    center.addScaledVector(side, x).addScaledVector(up, y).addScaledVector(front, z);
    for (const a of arms) a.slide = a === right ? spread : 0;
    resolve(minForward, right.z - base - spread);
  };
  function poleFrame() {
    cross.crossVectors(up, axis);
    if (cross.lengthSq() < 1e-6) cross.crossVectors(front, axis);
    cross.normalize();
    edge.crossVectors(axis, cross);
    frame.setFromRotationMatrix(basis.makeBasis(cross, edge, axis));
  }
  function resolve(minForward, shift) {
    for (const a of arms) {
      a.upper.getWorldPosition(a.shoulder);
      a.lower.getWorldPosition(a.elbow);
      a.upperLength = a.elbow.distanceTo(a.shoulder);
      a.fore = a.elbow.distanceTo(a.hand.getWorldPosition(wrist));
      a.reach = 0.972 * (a.upperLength + a.fore);
    }
    // A forearm in line with the haft would fold the wrist back over
    // itself. Keep the near end within a bent arm's reach along the axis.
    if (!lance) {
      for (const a of arms) {
        const dist = dir.subVectors(center, a.shoulder).dot(axis) + a.slide;
        const max = a.upperLength + (two ? 0.106 : 0.055);
        if (dist > max) center.addScaledVector(axis, max - dist);
      }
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
        dir.addScaledVector(axis, clamp(-dir.dot(axis), lance ? -0.7 : -0.095, end));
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
      if (lock) {
        axis.subVectors(aim, center).normalize();
        poleFrame();
      }
    }
    for (const a of arms) {
      locate(a);
      fit(a);
    }
    prop.quaternion.copy(seated).multiply(q.setFromAxisAngle(along, -right.roll));
    prop.position.copy(origin).add(v.set(0, 0, shift).applyQuaternion(prop.quaternion));
    if (!two) {
      by.upperarm_l.getWorldPosition(center);
      grip.copy(center).addScaledVector(front, 0.235).addScaledVector(up, -0.13).addScaledVector(side, 0.08);
      pole.copy(center).addScaledVector(side, 0.56).addScaledVector(up, -1);
      solveLimb(by.upperarm_l, by.lowerarm_l, by.hand_l, grip, pole);
    }
  }
}
