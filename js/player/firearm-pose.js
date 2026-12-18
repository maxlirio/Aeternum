import { Vector3 as V, Quaternion as Q, Euler, MathUtils } from 'three';
import { weaponClearance, profile } from './weapon-clearance.js';
import { solveLimb } from './limbik.js';
import { fittedModel, cycleAction } from './weapon-action.js';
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
  const previous = new V();
  let current,
    lastCarry,
    lastYaw,
    roll = 0;
  fit.reset = () => {
    current = null;
  };
  let pace = 0,
    clock = 0;
  function fit(gun, grips, weapon, dt, speed, aim, pitch, kick, stride = 0, shotAge = Infinity, sightFit = 0) {
    const model = fittedModel(gun);
    const reset = current !== gun || dt > 0.14;
    if (reset) {
      current = gun;
      history[0] = {};
      history[1] = {};
    }
    const pistol = !weapon.two,
      launcher = !!weapon.launcher;
    const ready = MathUtils.smoothstep(aim, 0, 1);
    const free = 1 - ready;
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
        MathUtils.clamp(carryYaw, 0, Math.atan2(model.id.includes('bullpup') ? 0.036 : 0.089, stockDepth));
    // Retain the recorded hand line, but keep a running muzzle down.
    // The stock comes home before the muzzle finishes rising. The roll
    // and small vertical movement are locked to the footfalls.
    const bare = !root.userData.outfit;
    const low = pistol ? 0.72 : MathUtils.clamp(carryPitch + refPitch, 0.32, 0.65);
    const carry = MathUtils.clamp(low + (motion?.low || 0), 0.24, 0.74);
    const step = stride * 2 * Math.PI;
    const swing = Math.sin(step) * pace;
    const bounce = Math.sin(2 * step - 0.6) * pace;
    const bank = free * ((pistol ? 0.1 : 0.067) + 0.055 * swing);
    const response = MathUtils.clamp(20 - (weapon.kg || 0) * 0.65, 11, 20);
    lastCarry = reset ? carry : MathUtils.damp(lastCarry, carry, response, dt);
    lastYaw = reset ? yaw : MathUtils.damp(lastYaw, yaw, response, dt);
    roll = reset ? bank : MathUtils.damp(roll, bank, response, dt);
    const tilt = mix(lastCarry + 0.058 * bounce, pitch, ready) - kick;
    const heading = free * (lastYaw + 0.024 * swing);
    const frame = base
      .clone()
      .multiply(new Q().setFromEuler(new Euler(tilt, heading, roll * free + 0.14 * kick, 'YXZ')));
    const modelPoint = (v) => new V(...v).applyQuaternion(frame);
    const anchor = pistol
      ? mid
          .clone()
          .addScaledVector(front, 0.3 + 0.195 * ready)
          .addScaledVector(up, mix(-0.24, 0.034, ready) + 0.035 * pace)
          .sub(modelPoint(model.grip))
      : sockets[0].clone().sub(modelPoint(model.grip));
    if (!pistol) {
      const stock = model.stock || [0, 0.025, -gun.userData.butt];
      const pocket = shoulder[0]
        .clone()
        .addScaledVector(front, 0.054)
        .addScaledVector(right, -0.023)
        .addScaledVector(
          up,
          (launcher ? 0.078 : 0.049) + Math.max(0, -Math.sin(tilt)) * 0.135 - (bare ? 0.023 : 0.073) * free,
        )
        .sub(modelPoint(stock));
      anchor.lerp(pocket, 0.88 + 0.12 * ready);
    }
    anchor
      .addScaledVector(up, breath + 0.012 * bounce * free)
      .addScaledVector(front, (pistol ? -0.22 : -0.055) * kick);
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
    if (sightFit && by.eye_r) {
      // Approach the dominant eye before testing the cheek, helmet and
      // shoulder. Keep the stock seated even if the optic cannot line up.
      const eye = position(by.eye_r).sub(anchor);
      const height = gun.userData.sightHeight ?? (model.family === 'marksman' ? 0.082 : 0.073);
      anchor.addScaledVector(up, sightFit * MathUtils.clamp(eye.dot(up) - height, -0.012, pistol ? 0.095 : 0.069));
      anchor.addScaledVector(right, sightFit * MathUtils.clamp(eye.dot(right), -0.045, 0.073));
    }
    const origin = anchor.clone();
    clear(gun, model, frame, anchor, shoulder[0], front, right, up, sightFit);
    const correction = anchor.clone().sub(origin).applyQuaternion(base.clone().invert());
    // Contact can switch from the chin to a side plane during a flinch.
    // Move out immediately, then ease the stock back in along the path
    // that has just opened. Remember only the displacement in rig space.
    if (!reset) {
      const dx = Math.min(0, previous.x - correction.x + 0.018);
      const dz = Math.max(0, previous.z - correction.z - 0.018);
      if (dx || dz) {
        anchor.addScaledVector(right, -dx * Math.exp(-dt * 13)).addScaledVector(front, dz * Math.exp(-dt * 13));
        correction.copy(anchor).sub(origin).applyQuaternion(base.clone().invert());
      }
    }
    previous.copy(correction);
    // Keep the stock outside the suit. A shorter reach slides the support
    // hand back on the fore-end, without pulling the receiver into the collar.
    const bore = new V(0, 0, 1).applyQuaternion(frame);
    const down = new V(0, -1, 0).applyQuaternion(frame);
    const outward = new V(-1, 0, 0).applyQuaternion(frame);
    const bounds = profile(gun, model);
    const pump = cycleAction(gun, shotAge, weapon.every);
    arms.forEach(({ top, elbow, hand }, i) => {
      const { q, offset, length } = targets[i];
      const wrist = anchor.clone().add(offset);
      if (i && !pistol) {
        const d = wrist.clone().sub(shoulder[i]),
          z = d.dot(bore);
        // Reserve elbow flexion for absorbing recoil, even at full aim.
        const reach = length * (0.897 + 0.045 * ready);
        const max = Math.sqrt(Math.max(0, reach * reach - d.lengthSq() + z * z));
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
      if (i && gun.userData.pump) {
        // Keep the wrist in front of the trigger guard. In close poses
        // the fingers can reach the rear edge of the sliding fore-end.
        const along = bore.dot(wrist.clone().sub(anchor));
        wrist.addScaledVector(bore, Math.max(0, 0.131 - along) - pump);
        wrist.addScaledVector(outward, -pump * 0.19);
      }
      // Near full extension a millimetre of wrist movement can swing
      // the elbow several centimetres. Ease into the reach limit.
      if (i) {
        const delta = wrist.clone().sub(shoulder[i]);
        const limit = length * 0.927,
          slack = length * 0.046;
        if (delta.length() > limit)
          wrist
            .copy(shoulder[i])
            .add(delta.setLength(limit + slack * Math.tanh((delta.length() - limit) / slack)));
      }
      const hint = shoulder[i]
        .clone()
        .addScaledVector(down, 0.42)
        .addScaledVector(outward, i ? -0.2 : 0.26 + (bare ? 0.26 : 0.117) * free)
        .addScaledVector(front, -0.12 * free);
      const pole = poles[i].lerp(hint, pistol ? 0.77 : i ? 0.61 : 0.7);
      solveLimb(top, elbow, hand, wrist, bendGuide(history[i], shoulder[i], wrist, pole, base, dt));
      set(hand, q);
    });
  }
  fit.sling = (gun, frame, at, back) => {
    const model = fittedModel(gun);
    if (model) clear.sling(gun, model, frame, at, back);
  };
  return fit;
}
