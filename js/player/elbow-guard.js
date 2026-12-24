import { Quaternion, Vector3 } from 'three';

// Both sleeves have the cap on local X (mirrored on the left).
// Rotate the sleeve around the forearm. The distal twist bone and the
// wrist keep the roll already chosen for the glove and weapon socket.
export function elbowGuards(by) {
  const axes = ['r', 'l']
    .map((side) => ({
      upper: by['upperarm_' + side],
      elbow: by['lowerarm_' + side],
      hand: by['hand_' + side],
      middle: by['lowerarm_twist1_' + side],
      cuff: by['lowerarm_twist2_' + side],
      sign: side === 'r' ? 1 : -1,
    }))
    .filter((a) => a.upper && a.elbow && a.hand?.parent === a.elbow);
  const shoulder = new Vector3(),
    joint = new Vector3(),
    axis = new Vector3();
  const outside = new Vector3(),
    back = new Vector3(),
    delta = new Quaternion();
  const along = new Vector3(0, 1, 0);
  return (hinge = 0, reach = 0) => {
    if (!axes.length) return;
    by.spine_03.getWorldQuaternion(delta);
    outside.set(-1, 0, 0).applyQuaternion(delta);
    for (const { upper, elbow, hand, middle, cuff, sign } of axes) {
      // The two-link solver puts the elbow at the right point but leaves
      // the upper arm free to spin. Keep the inside of the elbow facing
      // the direction of flexion. Counter-rotate the forearm to preserve
      // both the hand frame and every point of contact on the weapon.
      if (hinge) {
        back.copy(hand.position).normalize().applyQuaternion(elbow.quaternion);
        const bend = Math.hypot(back.x, back.z);
        if (bend > .001) {
          const roll = Math.atan2(sign * back.z, -sign * back.x);
          delta.setFromAxisAngle(along, roll * hinge * Math.min(1, bend / .35));
          upper.quaternion.multiply(delta);
          elbow.quaternion.premultiply(delta.invert());
          if (reach && sign === 1) {
            // The elbow hinge can rotate a raised sleeve through half a
            // turn. Separate twist around the humerus from the swing and
            // map both sides of the half-turn onto the same smooth arc.
            delta.copy(upper.userData.q0).invert().multiply(upper.quaternion);
            const angle = 2 * Math.atan2(delta.y, delta.w);
            const twist = Math.atan2(Math.sin(angle), Math.cos(angle));
            // Blend only before the reach starts and after it settles.
            const correction = (.27 * Math.sin(angle) - twist) * reach;
            delta.setFromAxisAngle(along, correction);
            upper.quaternion.multiply(delta);
            elbow.quaternion.premultiply(delta.invert());
          }
        }
      }
      // The unarmoured rig has no separate sleeve or cap.
      if (!cuff) {
        if (hinge) upper.updateMatrixWorld(true);
        continue;
      }
      upper.getWorldPosition(shoulder);
      elbow.getWorldPosition(joint);
      hand.getWorldPosition(axis).sub(joint).normalize();
      // On a bent arm the cap protects the outside of the hinge. The
      // lateral component keeps a straightening elbow facing out too.
      back
        .subVectors(joint, shoulder)
        .normalize()
        .addScaledVector(outside, sign * 0.65)
        .projectOnPlane(axis);
      if (back.lengthSq() < 1e-5) continue;
      back.applyQuaternion(elbow.getWorldQuaternion(delta).invert());
      const angle = Math.atan2(-sign * back.z, sign * back.x);
      delta.setFromAxisAngle(axis.set(0, 1, 0), angle);
      elbow.quaternion.multiply(delta);
      hand.quaternion.premultiply(delta.invert());
      cuff.quaternion.premultiply(delta);
      if (hinge && middle) {
        // Pronation belongs along the length of the sleeve. Measure the
        // axial component only, leaving flexion in the wrist joint.
        delta.copy(hand.userData.q0).invert().premultiply(hand.quaternion);
        const roll = 2 * Math.atan2(delta.y, delta.w);
        const turn = Math.atan2(Math.sin(roll), Math.cos(roll));
        middle.quaternion.slerp(delta.setFromAxisAngle(along, .36 * turn), hinge);
        cuff.quaternion.slerp(delta.setFromAxisAngle(along, .79 * turn), hinge);
      }
      if (hinge) upper.updateMatrixWorld(true);
      else elbow.updateMatrixWorld(true);
    }
  };
}
