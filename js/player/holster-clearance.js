import { Vector3, Quaternion, Matrix4, MathUtils } from 'three';

// Guide the swing from the shoulder. The wrist and finger rotations are
// preserved, including when the character starts a draw halfway through a step.
export function looseHand(by, left) {
  const side = left ? 'l' : 'r',
    sign = left ? 1 : -1;
  const upper = by['upperarm_' + side],
    wrist = by['hand_' + side];
  const joints = [[wrist, 0.04]];
  for (const name of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
    for (const j of [1, 3]) {
      const bone = by[name + '_0' + j + '_' + side];
      if (bone) joints.push([bone, j === 1 ? 0.022 : 0.035]);
    }
  }
  const inverse = new Matrix4(),
    point = new Vector3(),
    n = new Vector3();
  const a = new Vector3(),
    b = new Vector3(),
    delta = new Quaternion(),
    parent = new Quaternion();
  return (slot, weight, running = 0) => {
    if (!slot?.clearance || weight <= 0) return;
    const { carrier, clearance } = slot;
    carrier.updateWorldMatrix(true, false);
    inverse.copy(carrier.matrixWorld).invert();
    wrist.getWorldPosition(point).applyMatrix4(inverse);
    if (point.z < -0.31 || point.z > clearance.end + 0.22) return;

    const ahead = point.y;
    let lateral = 0,
      front = 0,
      rear = 0;
    for (const [joint, radius] of joints) {
      point.setFromMatrixPosition(joint.matrixWorld).applyMatrix4(inverse);
      const z = Math.max(-0.09 - point.z, point.z - clearance.end, 0);
      const pad = radius + 0.006 - Math.max(0, z - radius) * 2;
      lateral = Math.max(lateral, clearance.out + pad - sign * point.x);
      front = Math.max(front, clearance.front + pad - point.y);
      rear = Math.max(rear, clearance.rear + pad + point.y);
    }
    if (!lateral) return;
    if (!running && (!front || !rear)) return;
    const around = ahead > 0 ? front : rear;
    const blend = MathUtils.smoothstep(Math.abs(ahead), 0.02, 0.175);
    n.set(sign * lateral * (1 - blend), Math.sign(ahead) * around * blend, 0);
    let shift = Math.min(.2, MathUtils.lerp(lateral, around, blend) * 1.14);
    if (running) {
      // Begin going around the belt before the fingers reach its edge.
      // A binary overlap test shoved the entire arm sideways in one frame.
      const pass = 1 - MathUtils.smoothstep(Math.abs(ahead), .075, .31);
      n.normalize().multiplyScalar(front && rear ? shift : 0);
      n.multiplyScalar(1 - running);
      n.x += sign * running * pass * Math.min(.124, lateral * 1.09);
      shift = n.length();
    }
    n.transformDirection(carrier.matrixWorld);
    upper.getWorldPosition(a);
    wrist.getWorldPosition(b).sub(a);
    a.copy(b).addScaledVector(n, weight * shift);
    delta.setFromUnitVectors(b.normalize(), a.normalize());
    upper.parent.getWorldQuaternion(parent);
    delta.multiply(parent).premultiply(parent.invert());
    upper.quaternion.premultiply(delta);
    upper.updateMatrixWorld(true);
  };
}
