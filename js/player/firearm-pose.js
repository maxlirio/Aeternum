import { Vector3 as V, Quaternion as Q, Euler, MathUtils } from 'three';
import { SUPPORT, forwardPickup, boxSupport, gloveSpread, thumbClearance } from './support-grip.js';
import { weaponClearance } from './weapon-clearance.js';
import { sidearmHands, presentSidearm } from './sidearm-pose.js';
import { solveLimb } from './limbik.js';
import { fittedModel, cycleAction } from './weapon-action.js';

const zAxis = new V(0,0,1);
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
export function firearmPose(by, root, motion = null, supportHand = null) {
  const arms = ['r', 'l'].map((side) => ({
    top: by['upperarm_' + side],
    elbow: by['lowerarm_' + side],
    hand: by['hand_' + side],
    socket: by['socket_hand_' + side],
  }));
  const clear = weaponClearance(root);
  const history = [{}, {}];
  const previous = new V();
  const hands = sidearmHands(by);
  let current,
    lastCarry,
    lastYaw,
    roll = 0;
  fit.reset = () => {
    current = null;
  };
  let pace = 0,
    clock = 0;
  function fit(
    gun,
    grips,
    weapon,
    dt,
    speed,
    aim,
    pitch,
    kick,
    stride = 0,
    shotAge = Infinity,
    sightFit = 0,
    display = null,
  ) {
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
    // The firing hand carries the pistol clear of the holster. The other
    // hand joins only as the gun comes up to the sight line.
    const single = pistol && !display ? 1 - MathUtils.smoothstep(aim, 0.06, 0.76) : 0;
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
    const low = pistol ? 0.34 + 0.09 * pace : MathUtils.clamp(carryPitch + refPitch, 0.32, 0.65);
    const carry = MathUtils.clamp(low + (motion?.low || 0), 0.24, 0.74);
    const step = stride * 2 * Math.PI;
    const swing = Math.sin(step) * pace;
    const bounce = Math.sin(2 * step - 0.6) * pace;
    const bank = free * ((pistol ? 0.1 : 0.067) + 0.055 * swing);
    const response = MathUtils.clamp(20 - (weapon.kg || 0) * 0.65, 11, 20);
    lastCarry = reset ? carry : MathUtils.damp(lastCarry, carry, response, dt);
    lastYaw = reset ? yaw : MathUtils.damp(lastYaw, yaw, response, dt);
    roll = reset ? bank : MathUtils.damp(roll, bank, response, dt);
    const tilt = mix(lastCarry + 0.058 * bounce, pitch, ready) + single * (0.81 - 0.26 * pace) - kick;
    const heading = free * (lastYaw + 0.024 * swing) + (display?.turn || 0);
    const frame = base
      .clone()
      .multiply(
        new Q().setFromEuler(new Euler(tilt, heading, roll * free + 0.14 * kick + (display?.bank || 0), 'YXZ')),
      );
    const modelPoint = (v) => new V(...v).applyQuaternion(frame);
    const anchor = pistol
      ? mid
          .clone()
          .addScaledVector(front, 0.462 - 0.071 * pace)
          .addScaledVector(up, -0.211 + 0.07 * pace)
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
      const length = position(top).distanceTo(position(elbow)) + position(elbow).distanceTo(position(hand));
      if (i && pistol) return hands.support(model, frame, length);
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
      return { offset, q, length };
    });
    if (single) {
      const atHip = shoulder[0].clone()
        .addScaledVector(right, .105 + .012 * swing)
        .addScaledVector(front, .255 + .095 * pace + .05 * swing)
        .addScaledVector(up, -.49 + .112 * pace + .017 * bounce);
      anchor.lerp(atHip.sub(modelPoint(model.grip)), single);
    }
    if (pistol && by.eye_r) {
      presentSidearm(
        anchor,
        frame,
        shoulder,
        targets,
        position(by.eye_r),
        gun.userData.sightHeight ?? 0.073,
        ready,
        kick,
      );
    } else if (sightFit && by.eye_r) {
      // Approach the dominant eye before testing the cheek, helmet and
      // shoulder. Keep the stock seated even if the optic cannot line up.
      const eye = position(by.eye_r).sub(anchor);
      const height = gun.userData.sightHeight ?? (model.family === 'marksman' ? 0.082 : 0.073);
      anchor.addScaledVector(up, sightFit * MathUtils.clamp(eye.dot(up) - height, -0.012, 0.069));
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
    if (!pistol && free && supportHand && forwardPickup(model) && by.clavicle_l) {
      // At low ready let the left shoulder reach ahead of the vest.
      // The whole rifle follows that arc so the grip doesn't change.
      const clav = by.clavicle_l;
      const pivot = position(clav);
      const across = shoulder[1].clone().sub(pivot);
      const ahead = zAxis.clone().applyQuaternion(rotation(by.spine_03));
      const axis = across.clone().cross(ahead).normalize();
      const arc = Math.asin(MathUtils.clamp(across.dot(ahead) / across.length(), -1, 1));
      const turn = MathUtils.clamp(.52 - arc, 0, .68) * free;
      const q = new Q().setFromAxisAngle(axis, turn);
      set(clav, q.multiply(rotation(clav)));
      const end = position(by.upperarm_l);
      anchor.add(end.clone().sub(shoulder[1]));
      shoulder[1] = end;
    }
    // Keep the stock outside the suit. A shorter reach slides the support
    // hand back on the fore-end, without pulling the receiver into the collar.
    const bore = new V(0, 0, 1).applyQuaternion(frame);
    const down = new V(0, -1, 0).applyQuaternion(frame);
    const outward = new V(-1, 0, 0).applyQuaternion(frame);

    const pump = cycleAction(gun, shotAge, weapon.every, display?.cycle);
    arms.forEach(({ top, elbow, hand }, i) => {
      const { q, offset, length } = targets[i];
      const wrist = anchor.clone().add(offset);
      const short = i && supportHand && forwardPickup(model);
      const cradle = i && model.family === 'marksman' && supportHand;
      if (i && !pistol && SUPPORT[model.id]) {
        const grip = new V().fromArray(SUPPORT[model.id]).multiplyScalar(0.001);
        // Rotate the grip around a horizontal rail only. An upright
        // foregrip already has the thumb and elbow in the same plane.
        if (short && SUPPORT[model.id][3] !== 'c_ilmari_frontier') {
          const wrap = new Q().setFromAxisAngle(zAxis, .47);
          const center = new V(0, model.muzzle[1] - .012, grip.z);
          grip.sub(center).applyQuaternion(wrap).add(center);
          q.premultiply(new Q().setFromAxisAngle(bore, .47));
        }
        grip.z -= pump;
        wrist.copy(anchor).add(grip.applyQuaternion(frame));
        if (boxSupport(model.id)) q.premultiply(new Q().setFromAxisAngle(bore, Math.PI * 0.5));
        // Allow the shoulder girdle to reach forward before drawing the
        // glove toward the magazine. Keep both clavicle and arm lengths.
        const clav = by.clavicle_l;
        if (clav) {
          const pivot = position(clav);
          const near = shoulder[i].clone().sub(pivot).normalize();
          const far = wrist.clone().sub(pivot).normalize();
          const arc = near.angleTo(far);
          const deficit = wrist.distanceTo(shoulder[i]) - length * 0.916;
          const extend = cradle
            ? 0.64 * Math.tanh(Math.max(0, deficit) / 0.085)
            : 0.41 * Math.tanh(Math.max(0, deficit) / 0.083);
          const delta = new Q().setFromUnitVectors(near, far);
          const turn = new Q().slerp(delta, Math.min(1, extend / Math.max(0.001, arc)));
          set(clav, turn.multiply(rotation(clav)));
          shoulder[i] = position(top);
        }
      }
      // Near full extension a millimetre of wrist movement can swing
      // the elbow several centimetres. Ease into the reach limit.
      if (i && !pistol) {
        const delta = wrist.clone().sub(shoulder[i]);
        const limit = length * 0.964,
          slack = length * 0.029;
        if (delta.length() > limit) {
          const allowed = limit + slack * Math.tanh((delta.length() - limit) / slack);
          if (cradle) {
            // Slide along the rail first, so the reach limit does not
            // push the fingers sideways into the handguard.
            const along = delta.dot(bore);
            const span = Math.sqrt(Math.max(0, allowed * allowed - delta.lengthSq() + along * along));
            delta.addScaledVector(bore, -MathUtils.clamp(along - span, 0, 0.04));
          }
          wrist.copy(shoulder[i]).add(delta.clampLength(0, allowed));
        }
      }
      const hint = shoulder[i]
        .clone()
        .addScaledVector(down, 0.42)
        .addScaledVector(outward, i ? -0.2 : 0.26 + (bare ? 0.26 : 0.117) * free)
        .addScaledVector(front, -0.12 * free);
      if (single) {
        hint.lerp(shoulder[i].clone().addScaledVector(right, i ? -.20 : .20)
          .addScaledVector(up, -.31).addScaledVector(front,-.20),single);
        if (i) {
          const loose = shoulder[i].clone().addScaledVector(right,-.128)
            .addScaledVector(up, -.534 + .11 * pace)
            .addScaledVector(front,.123 - .165 * swing + .09 * pace);
          wrist.lerp(loose,single);
          wrist.addScaledVector(front,.095 * Math.sin(Math.PI * single));
        }
      }
      const pole = poles[i].lerp(hint, pistol ? 0.77 : i ? 0.61 : 0.7);
      let guide;
      if (cradle || short) {
        // Bring the elbow under the long fore-end so the forearm can
        // support the cradle without twisting the palm upside down.
        const reach = wrist.clone().sub(shoulder[i]).normalize();
        const axis = supportHand.thumbAxis(q, reach);
        const natural = shoulder[i].clone().sub(pole).projectOnPlane(reach).normalize();
        const angle = Math.atan2(reach.dot(natural.clone().cross(axis)), natural.dot(axis));
        const roll = short ? -MathUtils.clamp(angle, -1.16, 1.16) : 1.21;
        guide = axis.negate().applyAxisAngle(reach, roll).add(shoulder[i]);
      } else {
        guide = bendGuide(history[i], shoulder[i], wrist, pole, base, dt);
      }
      solveLimb(top, elbow, hand, wrist, guide);
      if (i && single) q.slerp(rotation(elbow).multiply(hand.userData.q0),single);
      set(hand, q);
      if (pistol) {
        const engage = display
          ? 0
          : Math.max(MathUtils.smoothstep(aim, 0.58, 0.95), 1 - MathUtils.smoothstep(shotAge, 0.11, 0.25));
        hands.close(i, gun, grips.r, frame, q, engage, 1 - single);
        hand.updateMatrixWorld(true);
      }
      if (cradle) {
        supportHand.pose(model.id === 'm_tern_sentinel' ? 'cradleWide' : 'cradle');
        hand.updateMatrixWorld(true);
        return;
      }
      const spread = i && !pistol && gloveSpread(model.id);
      const clearance = i && !pistol && thumbClearance[model.id];
      if (spread || clearance) {
        const inverse = q.clone().invert();
        const axis = bore.clone().applyQuaternion(inverse);
        const open = new Q().setFromAxisAngle(axis, spread);
        for (const finger of ['index', 'middle', 'ring', 'pinky'])
          by[finger + '_01_l']?.quaternion.premultiply(open);
        by.thumb_01_l?.quaternion.premultiply(open.invert());
        if (clearance) {
          const turn = new V(...clearance);
          const angle = turn.length();
          turn.normalize().applyQuaternion(frame).applyQuaternion(inverse);
          by.thumb_01_l?.quaternion.premultiply(open.setFromAxisAngle(turn, angle));
        }
        hand.updateMatrixWorld(true);
      }
    });
  }
  fit.sling = (gun, frame, at, back) => {
    const model = fittedModel(gun);
    if (model) clear.sling(gun, model, frame, at, back);
  };
  return fit;
}
