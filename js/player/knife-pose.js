// A knife stroke rides on the current planted stance or stride. The take
// owns the same clock as hit detection, including a brief check on contact.
import { Vector3, Quaternion, MathUtils } from 'three';
import { KNIFE_IMPACT } from '../sim/performance.js';
import { orientWrist, solveLimb } from './limbik.js';

const ease = MathUtils.smoothstep;
export function knifeStroke(swipe) {
  return {
    id: swipe ? 'knife_swipe' : 'knife_thrust', knife: true, upper: true,
    t: 0, from: 0, to: swipe ? .68 : .62, rate: 1, k: 0, w: 0,
    impact: KNIFE_IMPACT,
  };
}

// Keep the fitted hilt in the palm. Turn the thumb edge with the
// forearm before adding the small bend that leads with the point.
function reach(upper, elbow, wrist, hand, target, pole, roll, bend) {
  solveLimb(upper, elbow, wrist, target, pole);
  const joint = elbow.getWorldPosition(new Vector3());
  const fore = wrist.getWorldPosition(new Vector3()).sub(joint).normalize();
  const thumb = upper.getWorldPosition(new Vector3()).sub(joint)
    .projectOnPlane(fore).normalize().applyAxisAngle(fore, roll);
  const turn = new Quaternion().setFromAxisAngle(thumb.clone().cross(fore).normalize(), bend);
  orientWrist(elbow, wrist, fore, hand.orientation(fore, thumb).premultiply(turn));
}

// Load the rear leg, then transfer weight onto the lead foot. Solve
// back to the terrain-corrected ankle positions, retaining boot pitch.
export function shiftWeight(by, offset, left = null, right = null) {
  const pos = bone => bone.getWorldPosition(new Vector3());
  const legs = ['l', 'r'].map(side => {
    const hip = by['thigh_' + side], knee = by['calf_' + side], ankle = by['foot_' + side];
    const target = pos(ankle), joint = pos(knee), step = side === 'l' ? left : right;
    if (step) {
      target.add(step);
      joint.addScaledVector(step, .55);
    }
    return { hip, knee, ankle, joint, target, rotation: ankle.getWorldQuaternion(new Quaternion()) };
  });
  const hips = by.pelvis;
  hips.position.copy(hips.parent.worldToLocal(pos(hips).add(offset)));
  hips.updateMatrixWorld(true);
  for (const leg of legs) {
    const { hip, knee, ankle, target, joint, rotation } = leg;
    solveLimb(hip, knee, ankle, target, joint);
    ankle.quaternion.copy(knee.getWorldQuaternion(new Quaternion()).invert()).multiply(rotation);
    ankle.updateMatrixWorld(true);
  }
}

export function knifePose(root, by, hands, takes, posture, speed, ready) {
  const base = root.getWorldQuaternion(new Quaternion());
  const local = (x, y, z) => new Vector3(x, y, z).applyQuaternion(base);
  // The shoulder starts the cut. The elbow comes through next, with
  // the hand still trailing, then the blade crosses and decelerates.
  let load = 0, turn = 0, sweep = 0, extend = 0, point = 0;
  for (const take of takes) {
    if (!take.knife) continue;
    const t = take.t, fade = take.out ? take.k : 1;
    const cut = take.id === 'knife_swipe';
    const weight = fade * (1 - ease(t, .365, take.end));
    const wind = ease(t, 0, .17) * (1 - ease(t, .175, .34));
    load += wind * fade * (cut ? 1 : .33);
    turn += weight * ease(t, .125, .345) - wind * .43 * fade;
    if (cut) {
      sweep += weight * ease(t, .184, .38);
      extend += fade * ease(t, .14, .283) * (1 - ease(t, .283, .488));
    } else {
      point += fade * ease(t, .136, .263) * (1 - ease(t, .288, .55));
    }
  }
  if (turn || load) {
    const planted = 1 - ease(speed, .06, .75);
    if (planted > 0) {
      const shift = local(.039 * turn, -.048 * turn - .026 * load, .072 * turn + .038 * point);
      shiftWeight(by, shift.multiplyScalar(planted));
    }
    const yaw = .76 * turn, dip = .17 * turn + .09 * point - .034 * load;
    posture(by.spine_01, dip * .52, yaw * .39, -.05 * load);
    posture(by.spine_02, dip * .32, yaw * .36, .04 * turn);
    posture(by.spine_03, dip * .16, yaw * .25, .05 * turn);
    posture(by.neck_01, -dip * .7, -yaw * .71, -.05 * turn);
  }
  const right = by.upperarm_r.getWorldPosition(new Vector3());
  const left = by.upperarm_l.getWorldPosition(new Vector3());
  // Use the actual step so the swing changes phase with the feet, even
  // on slopes. The free hand swings further than the one carrying weight.
  const run = ease(speed, 1.8, 5);
  let swing = 0;
  if (ready < 1 && Number.isFinite(speed)) {
    const stride = by.calf_l.getWorldPosition(new Vector3()).sub(by.calf_r.getWorldPosition(new Vector3()));
    swing = MathUtils.clamp(stride.dot(local(0, 0, 1)) * 2.45, -1, 1) * ease(speed, .08, 1);
  }
  function carry(side, shoulder, travel, target) {
    if (ready >= 1) return;
    const span = by['lowerarm_' + side].position.length() + by['hand_' + side].position.length();
    const right = side === 'r';
    const offset = local(right ? -.153 : .129, -.54, .046 + travel + .115 * run);
    offset.setLength(span * (.965 - .106 * run));
    target.lerp(offset.add(shoulder), 1 - ready);
  }
  const guard = left.clone().add(local(.017 + .052 * load, -.108 + .075 * turn, .307 - .126 * turn));
  carry('l', left, -.19 * swing, guard);
  const freePole = local(.14, -.36, -.34).lerp(local(.16, -.49, -.12), ready);
  reach(by.upperarm_l, by.lowerarm_l, by.hand_l, hands[1], guard,
    left.clone().add(freePole), -.16 * ready, .05);
  hands[1].pose('rest', 'cup', .54 * ready);

  const target = right.clone().add(local(
    -.038 - .215 * load + .346 * sweep + .079 * point,
    -.265 + .242 * load - .037 * sweep + .213 * extend + .103 * point,
    .342 - .146 * load - .112 * sweep + .232 * extend + .17 * point
  ));
  const pole = right.clone().add(local(-.21 - .17 * load + .205 * extend, -.45 + .055 * extend, -.15));
  carry('r', right, .128 * swing, target);
  pole.lerp(right.clone().add(local(-.14, -.36, -.34)), 1 - ready);
  reach(by.upperarm_r, by.lowerarm_r, by.hand_r, hands[0], target, pole,
    .33 - .06 * ready + .85 * extend + .40 * sweep + .18 * point, .09 + .23 * ready + .2 * extend + .28 * point);
}
