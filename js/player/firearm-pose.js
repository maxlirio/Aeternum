import { Vector3 as V, Quaternion as Q, Euler, MathUtils } from 'three';
import { weaponClearance, profile } from './weapon-clearance.js';
import { solveLimb } from './limbik.js';
import { ARMS_BY_MODEL } from '../gen/weapons.js';

const up = new V(0, 1, 0);
const position = (b) => b.getWorldPosition(new V());
const rotation = (b) => b.getWorldQuaternion(new Q());
const set = (b, q) => {
  b.quaternion.copy(rotation(b.parent).invert().multiply(q));
  b.updateMatrixWorld(true);
};
const mix = MathUtils.lerp;

// Transport the previous bend into the new shoulder-to-wrist plane.
// Store in actor space so turns and changes of world origin do not drag the elbow.
function bendGuide(memory, shoulder, wrist, hint, base, dt) {
  const inverse = base.clone().invert();
  const axis = wrist.clone().sub(shoulder).applyQuaternion(inverse).normalize();
  const next = hint.sub(shoulder).applyQuaternion(inverse).projectOnPlane(axis);
  const strength = MathUtils.smoothstep(next.length(), 0.025, 0.12);
  if (memory.axis && memory.axis.dot(axis) > -0.9) {
    const prev = memory.bend.applyQuaternion(new Q().setFromUnitVectors(memory.axis, axis));
    prev.projectOnPlane(axis).normalize();
    const angle = Math.atan2(axis.dot(prev.clone().cross(next)), prev.dot(next));
    const step = MathUtils.clamp(angle * strength * (1 - Math.exp(-22 * dt)), -4.2 * dt, 4.2 * dt);
    next.copy(prev.applyAxisAngle(axis, step));
  } else if (strength < 0.01) {
    next.set(0, -1, 0).projectOnPlane(axis);
    if (next.lengthSq() < 0.001) next.set(0, 0, 1).projectOnPlane(axis);
  }
  memory.axis = axis;
  memory.bend = next.normalize();
  return next.clone().applyQuaternion(base).add(shoulder);
}

// Solve one rigid weapon and two wrist targets. Socket offsets are authored in the
// gun's frame, which is different for each model. Never blend two independent hands.
export function firearmPose(by, root, motion = null) {
  const arms = ['r', 'l'].map((side) => ({
    top: by['upperarm_' + side],
    elbow: by['lowerarm_' + side],
    hand: by['hand_' + side],
    socket: by['socket_hand_' + side],
  }));
  const clear = weaponClearance(root);
  const history = [{}, {}];
  let current, lastCarry, lastYaw, recoil;
  fit.reset = () => {
    current = null;
  };
  let pace = 0,
    clock = 0;
  function fit(gun, grips, weapon, dt, speed, aim, pitch, kick) {
    const model = ARMS_BY_MODEL[gun.userData.meta.adv];
    const reset = current !== gun || dt > 0.14;
    if (reset) {
      current = gun;
      history[0] = {};
      history[1] = {};
    }
    const pistol = !weapon.two,
      launcher = !!weapon.launcher;
    const ready = MathUtils.smoothstep(aim, 0, 1);
    clock += dt;
    pace = MathUtils.damp(pace, MathUtils.smoothstep(speed, 0.4, 4.6), 8, dt);
    const breath = motion ? motion.breath : 0.003 * Math.sin(clock * 2.8);
    const base = rotation(root),
      right = new V(-1, 0, 0).applyQuaternion(base),
      front = new V(0, 0, 1).applyQuaternion(base);
    // Use the sampled mocap shoulders, elbows and both wrist sockets as
    // references. Recover the carry angle from the recorded two-hand line.
    const shoulder = arms.map((a) => position(a.top)),
      mid = shoulder[0].clone().lerp(shoulder[1], 0.5);
    const poles = arms.map((a) => position(a.elbow));
    const sockets = arms.map((a) => position(a.socket));
    const line = sockets[1].clone().sub(sockets[0]);
    const carryYaw = Math.atan2(-line.dot(right), line.dot(front));
    const carryPitch = Math.atan2(-line.y, Math.hypot(line.x, line.z));
    const refPitch = model.grip2 ? Math.atan2(model.grip2[1] - model.grip[1], model.grip2[2] - model.grip[2]) : 0;
    // Across-body travel stops at the angle where the butt clears the
    // inside of the trigger forearm.
    const stockDepth = Math.max(0.1, model.grip[2] - model.lo[2]);
    const yaw = pistol
      ? 0
      : (1 - ready) *
        MathUtils.clamp(carryYaw, 0, Math.atan2(model.id.includes('bullpup') ? 0.05 : 0.105, stockDepth));
    const low = pistol ? 0.57 : MathUtils.clamp(carryPitch + refPitch, 0.02, 0.63);
    const carry = motion ? MathUtils.clamp(low + motion.low, 0.02, 0.65) : low;
    // Shoulder and forearm take up the impulse over a few frames. Leave
    // aim, shot timing and the actual trajectory under gameplay control.
    recoil = reset || pistol ? kick : MathUtils.damp(recoil, kick, 23, dt);
    kick = recoil;
    lastCarry = reset ? carry : MathUtils.damp(lastCarry, carry, 17, dt);
    lastYaw = reset ? yaw : MathUtils.damp(lastYaw, yaw, 22, dt);
    const tilt = mix(lastCarry, pitch, ready) - kick;
    const frame = base
      .clone()
      .multiply(new Q().setFromEuler(new Euler(tilt, lastYaw * (1 - ready) + yaw * ready, 0, 'YXZ')));
    const modelPoint = (v) => new V(...v).applyQuaternion(frame);
    const anchor = pistol
      ? mid
          .clone()
          .addScaledVector(front, 0.33 + 0.22 * ready)
          .addScaledVector(up, mix(-0.25, 0.025, ready) + 0.035 * pace)
          .sub(modelPoint(model.grip))
      : sockets[0].clone().sub(modelPoint(model.grip));
    if (!pistol) {
      const stock = model.stock || [0, 0.025, -gun.userData.butt];
      const pocket = shoulder[0]
        .clone()
        .addScaledVector(front, 0.075)
        .addScaledVector(up, (launcher ? 0.078 : 0.062) + Math.max(0, -Math.sin(tilt)) * 0.135)
        .sub(modelPoint(stock));
      anchor.lerp(pocket, 0.85 + 0.15 * ready);
    }
    anchor.addScaledVector(up, breath).addScaledVector(front, -0.18 * kick);
    const targets = arms.map(({ top, elbow, hand, socket }, i) => {
      const grip = i ? grips.l : grips.r;
      const mount = new Q(...grip.q).normalize(),
        mountAt = new V(...grip.p);
      // Roll the trigger wrist around the handle axis where a bullpup's
      // magazine or a high grip would otherwise occupy the same space.
      if (!i && !pistol) {
        const wrap = /bullpup|revolving/.test(model.id) || model.family === 'shotgun';
        if (wrap) {
          const pivot = new V(...model.grip);
          mountAt.add(pivot.clone().applyQuaternion(mount));
          mount.multiply(
            new Q().setFromEuler(
              new Euler(
                model.id.includes('revolving') ? 0.36 : 0.09,
                model.family === 'shotgun' ? -0.15 : -0.37,
                0,
              ),
            ),
          );
          mountAt.sub(pivot.applyQuaternion(mount));
          gun.quaternion.copy(mount);
          gun.position.copy(mountAt);
        }
      }
      const socketQ = frame.clone().multiply(mount.invert());
      const q = socketQ.clone().multiply(socket.quaternion.clone().invert());
      const offset = mountAt.applyQuaternion(socketQ).negate().sub(socket.position.clone().applyQuaternion(q));
      if (i && pistol)
        offset
          .add(modelPoint(model.grip))
          .sub(modelPoint(ARMS_BY_MODEL.l_caldera_rocket.grip2))
          .add(modelPoint([0.034, -0.014, 0.021]));
      const length = position(top).distanceTo(position(elbow)) + position(elbow).distanceTo(position(hand));
      return { offset, q, length };
    });
    clear(gun, model, frame, anchor, shoulder[0], front, right, up);
    // Keep the stock outside the suit. A shorter reach slides the support
    // hand back on the fore-end, without pulling the receiver into the collar.
    const bore = new V(0, 0, 1).applyQuaternion(frame);
    const down = new V(0, -1, 0).applyQuaternion(frame);
    const outward = new V(-1, 0, 0).applyQuaternion(frame);
    const bounds = profile(gun, model);
    arms.forEach(({ top, elbow, hand }, i) => {
      const { q, offset, length } = targets[i];
      const wrist = anchor.clone().add(offset);
      if (i && !pistol) {
        const d = wrist.clone().sub(shoulder[i]),
          z = d.dot(bore);
        const max = Math.sqrt(Math.max(0, (length * 0.989) ** 2 - d.lengthSq() + z * z));
        if (z > max) wrist.addScaledVector(bore, -Math.min(z - max, Math.max(0, (model.grip2?.[2] ?? 0) - 0.065)));
      }
      if (i && !pistol) {
        const z = bore.dot(wrist.clone().sub(anchor));
        const below = down.dot(wrist.clone().sub(anchor));
        const side = -outward.dot(wrist.clone().sub(anchor));
        let bottom = 0,
          width = 0;
        for (let j = 0; j < bounds.length; j += 2) {
          const lo = bounds[j],
            hi = bounds[j + 1];
          if (hi[2] < z - 0.038 || lo[2] > z + 0.031) continue;
          if (-lo[1] > below - 0.035) width = Math.max(width, hi[0]);
          if (hi[0] > 0.014) bottom = Math.max(bottom, -lo[1]);
        }
        const drum = model.family === 'heavy' && model.grip2?.[1] < -0.05;
        const depth = Math.max(0, bottom + 0.036 - below);
        const across = Math.max(0, width + 0.036 - side);
        // Keep the support palm on the fore-end. Prefer clearing a magazine
        // to the side rather than dropping the wrist below the whole box.
        const lateral = MathUtils.smoothstep(depth - across, -0.02, 0.02);
        wrist.addScaledVector(down, Math.min(0.046, depth) * (1 - lateral));
        wrist.addScaledVector(outward, -Math.min(0.052, across) * lateral);
        if (drum) wrist.addScaledVector(down, 0.019).addScaledVector(outward, -0.012);
        // A support grip above the box leaves the cuff alongside the box
        // as the arm folds. Clear the outer face along the whole cuff.
        if (model.family === 'heavy' && model.grip2?.[1] >= 0) {
          const lip = model.hi[0] - side - Math.min(0.052, across) * lateral;
          wrist.addScaledVector(outward, -MathUtils.clamp(lip + 0.031, 0, 0.038));
        }
      }
      const hint = shoulder[i]
        .clone()
        .addScaledVector(down, 0.42)
        .addScaledVector(outward, i ? -0.24 : 0.32);
      const pole = poles[i].lerp(hint, pistol ? 0.7 : i ? 0.35 : 0.55);
      solveLimb(top, elbow, hand, wrist, bendGuide(history[i], shoulder[i], wrist, pole, base, dt));
      set(hand, q);
    });
  }
  fit.sling = (gun, frame, at, back) => {
    const model = ARMS_BY_MODEL[gun.userData.meta?.adv];
    if (model) clear.sling(gun, model, frame, at, back);
  };
  return fit;
}
