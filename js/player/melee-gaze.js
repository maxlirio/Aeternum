import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

const { clamp, smoothstep } = MathUtils;

// A guard recorded on a planted, turned pelvis looks up and sideways when
// spliced onto a stride. Rebuild the sight line after the chest has turned.
// Bind rotations differ between the neck and skull, even on the same rig.
export function meleeGaze(rig) {
  const { root, head, neck, rest } = rig;
  const chest = neck?.parent;
  if (!head || !neck || !rest.has(chest) || head.parent !== neck) return () => {};
  const bind = bone => rig.rootRest.clone().invert().multiply(rest.get(bone));
  const chestInv = bind(chest).invert(), neckBind = bind(neck), headBind = bind(head);
  const frame = new Quaternion(), torso = new Quaternion(), temp = new Quaternion();
  const angles = new Euler(0, 0, 0, 'YXZ'), target = new Vector3(), pivot = new Vector3();

  const rawNeck = new Quaternion(), rawHead = new Quaternion();
  const heldNeck = new Quaternion(), heldHead = new Quaternion();
  // As the shoulders cross the strike, ease into the available neck
  // rotation. The eyes can finish tracking a target far off to one side.
  function limit(pose, bindPose, start, slack, weight) {
    temp.copy(torso).multiply(chestInv).multiply(bindPose);
    const arc = pose.angleTo(temp);
    if (arc <= start) return;
    const within = start + slack * Math.tanh((arc - start) / slack);
    pose.slerp(temp, weight * (1 - within / arc));
  }

  let lastGuard;
  return (dt, guard, weight, takes, motion, speed, phase) => {
    root.getWorldQuaternion(frame).invert();
    chest.getWorldQuaternion(torso).premultiply(frame);
    rawNeck.copy(torso).multiply(neck.quaternion);
    rawHead.copy(rawNeck).multiply(head.quaternion);
    // Filter in character space. Turning the actor or moving the floating
    // origin should never leave the head behind for a frame.
    const follow = guard === lastGuard ? 1 - weight * Math.exp(-22 * dt) : 1;
    lastGuard = guard;
    if (weight <= 0) {
      heldNeck.copy(rawNeck);
      heldHead.copy(rawHead);
      return;
    }
    angles.setFromQuaternion(temp.copy(torso).multiply(chestInv));
    const { x: lean, y: turn, z: tilt } = angles;

    // Keep a little of the stride and the soldier's own glances. The head
    // stays on the opponent as the shoulders wind up and follow through.
    const stride = smoothstep(speed, .2, 1.6), cycle = 2 * Math.PI * phase;
    let pitch = .023 + .14 * lean + .019 * stride * Math.cos(2 * cycle) + (motion?.nod || 0);
    let yaw = .08 * turn + .022 * stride * Math.sin(cycle) + (motion?.look || 0);
    const roll = .22 * tilt;
    for (const take of takes) {
      if (!(take.knife || take.pointWork) || !take.k) continue;
      const attention = take.k * (1 - smoothstep(take.t, take.impact + .08, take.end));
      let down = .10, across = .05 * turn;
      if (take.focus) {
        take.focus.getWorldPosition(target).sub(neck.getWorldPosition(pivot)).applyQuaternion(frame);
        if (target.z > .18) {
          across = clamp(Math.atan2(target.x, target.z), -.47, .47);
          down = clamp(Math.atan2(.10 - target.y, Math.hypot(target.x, target.z)), -.18, .25);
        }
      }
      yaw += (across - yaw) * attention;
      pitch += (down - pitch) * attention;
    }

    // Let the lower neck carry most of the turn, the skull the last few
    // degrees. Solve the skull against the actual blended neck so the
    // two rotations don't double up when entering or leaving guard.
    angles.set(.25 * pitch + .17 * lean - .12, .68 * yaw + .32 * turn, .48 * tilt);
    rawNeck.slerp(temp.setFromEuler(angles).multiply(neckBind), weight);
    rawHead.slerp(temp.setFromEuler(angles.set(pitch, yaw, roll)).multiply(headBind), weight);
    heldNeck.slerp(rawNeck, follow);
    heldHead.slerp(rawHead, follow);
    limit(heldNeck, neckBind, .55, .18, weight);
    limit(heldHead, headBind, .81, .24, weight);
    neck.quaternion.copy(torso).invert().multiply(heldNeck);
    head.quaternion.copy(heldNeck).invert().multiply(heldHead);
    neck.updateMatrixWorld(true);
  };
}
