import * as T from 'three';
import { bikeFit, gripRadius, hoverGap, steering } from '../gen/hover.js';
import { gripHand, wristFor } from './grasp.js';
import { solveLimb } from './limbik.js';

const vec = (...xyz) => new T.Vector3(...xyz);
const rotation = (pitch, yaw = 0, roll = 0) =>
  new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ'));
const world = (bone) => bone.getWorldPosition(vec());
function orient(bone, q) {
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
  bone.updateMatrixWorld(true);
}

// Evaluate after animation blending, in the same banked frame as the visible bike.
// The detailed body uses captured glove dimensions. The simple traffic body
// has a single solid mitten per hand, which doubles as the end of its IK chain.
export function rideBike(rig, type, v, pos) {
  const b = bikeFit(type),
    turn = steering(v);
  const base = vec(...pos);
  base.y += hoverGap;
  const body = rotation(-v.pitch || 0, v.facing, v.roll || 0);
  const at = (x, y, z) => vec(x, y, z).applyQuaternion(body).add(base);
  const rack = body.clone().multiply(rotation(0, turn));
  const pivot = at(0, b.bar, b.pivot);
  const speed = Math.min(1, Math.abs(v.speed || 0) / 24);
  const lean = b.lean + speed * 0.116 - T.MathUtils.clamp((v.transfer || 0) * 0.003, -0.035, 0.035);
  const bank = (v.roll || 0) * 0.21;
  const { root } = rig,
    full = !!rig.pelvis;
  const pelvis = full ? rig.pelvis : rig.hips;
  const seat = at(0, b.top + (full ? 0.182 : 0.116), b.seat);
  root.position.copy(base);
  root.quaternion.copy(body);
  root.updateMatrixWorld(true);
  root.position.add(seat.sub(world(pelvis)));
  root.updateMatrixWorld(true);
  if (full) {
    for (const bone of [...rig.spine, rig.neck, rig.head, rig.clavicles.l, rig.clavicles.r]) {
      if (bone) bone.quaternion.copy(bone.userData.qi || bone.userData.q0);
    }
    orient(
      pelvis,
      body
        .clone()
        .multiply(rotation(lean * 0.64))
        .multiply(rig.rest.get(pelvis)),
    );
    const spine = rig.spine[0];
    orient(
      spine,
      body
        .clone()
        .multiply(rotation(lean * 0.36, turn * 0.52, bank))
        .multiply(body.clone().invert())
        .multiply(spine.getWorldQuaternion(new T.Quaternion())),
    );
    // Look through the bend, with the head steadier than the shoulders.
    orient(
      rig.head,
      body
        .clone()
        .multiply(rotation(0.065, turn * 0.95, -(v.roll || 0) * 0.53))
        .multiply(rig.rest.get(rig.head)),
    );
  } else {
    rig.torso.quaternion.copy(rotation(lean, turn * 0.52, bank));
    root.updateMatrixWorld(true);
  }
  let miss = 0;
  for (const sign of [1, -1]) {
    const side = sign === 1 ? 'l' : 'r';
    const arm = full ? rig.arms[side] : simpleLimb(sign === 1 ? rig.armL : rig.armR);
    const leg = full ? rig.legs[side] : simpleLimb(sign === 1 ? rig.legL : rig.legR);
    if (full) {
      for (const bone of [...arm, ...leg]) bone.quaternion.copy(bone.userData.qi || bone.userData.q0);
      arm[0].updateMatrixWorld(true);
      leg[0].updateMatrixWorld(true);
    }
    const centre = vec(sign * b.width, 0, b.grip - b.pivot)
      .applyQuaternion(rack)
      .add(pivot);
    const hand = rig.hands?.[side];
    // Tilt the palm around the tube to keep the wrist in line with the forearm.
    const grip = {
      kind: 'pipe',
      E: centre.toArray(),
      O: vec(0, -0.303, -0.953).applyQuaternion(rack).toArray(),
      Y: vec(0, 0.953, -0.303).applyQuaternion(rack).toArray(),
      C: [0, 0],
      r: gripRadius,
      standoff: 0.073,
    };
    const wrist = hand ? vec(...wristFor(grip, hand)) : centre;
    // Fold the inside elbow behind the grip while opening the outside arm.
    const elbow = at(
      sign * (b.width + 0.084 - speed * 0.025) - turn * 0.568 + bank * 0.14,
      b.top + 0.126,
      b.seat + 0.057,
    );
    miss = Math.max(miss, solveLimb(...arm, wrist, elbow));
    if (hand) gripHand(hand, grip);
    const ankle = at(sign * b.stance, b.step + (full ? 0.094 : 0.04), b.peg - (full ? 0.062 : 0));
    const knee = at(sign * (b.stance + 0.138), b.top + 0.08, b.seat + 0.57);
    miss = Math.max(miss, solveLimb(...leg, ankle, knee));
    if (full) {
      orient(
        leg[2],
        body
          .clone()
          .multiply(rotation(0.03, sign * 0.064))
          .multiply(rig.rest.get(leg[2])),
      );
      const toe = rig.toe?.[side];
      if (toe) toe.quaternion.copy(toe.userData.q0);
    }
  }
  return miss;
}

function simpleLimb({ upper, lower, tip }) {
  return [upper, lower, tip];
}
