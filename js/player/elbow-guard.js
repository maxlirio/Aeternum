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
      cuff: by['lowerarm_twist2_' + side],
      sign: side === 'r' ? 1 : -1,
    }))
    .filter((a) => a.cuff && a.hand?.parent === a.elbow);
  const shoulder = new Vector3(),
    joint = new Vector3(),
    axis = new Vector3();
  const outside = new Vector3(),
    back = new Vector3(),
    delta = new Quaternion();
  return () => {
    if (!axes.length) return;
    by.spine_03.getWorldQuaternion(delta);
    outside.set(-1, 0, 0).applyQuaternion(delta);
    for (const { upper, elbow, hand, cuff, sign } of axes) {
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
      elbow.updateMatrixWorld(true);
    }
  };
}
