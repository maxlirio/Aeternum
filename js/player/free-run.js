import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

const { clamp, lerp, smoothstep } = MathUtils;
const tau = Math.PI * 2;

// One revolution contains two footfalls. At zero the right boot is under
// load. These fractions mark the right ankle passing under the pelvis
// in each source clip, measured before the gait layers are blended.
export const plant = { walk: .656, jog: .604, sprint: .982 };
export const cadence = speed => 1.42 + .49 * smoothstep(speed, 2.65, 7);

// Swing trajectory between push-off and the next landing. Each row is
// phase, rear/forward travel, ankle height and shoe pitch for jog and sprint.
const flight = [
  [.15, -.409, .259, .96, -.52, .292, 1.08],
  [.24, -.545, .362, 1.19, -.645, .438, 1.26],
  [.35, -.535, .45, 1.32, -.579, .61, 1.51],
  [.47, -.282, .41, 1.13, -.264, .535, 1.26],
  [.6, .049, .328, .74, .115, .4, .73],
  [.73, .324, .233, .18, .403, .263, .16],
  [.8, .368, .18, -.025, .452, .204, -.018],
  [.87, .285, .14, -.12, .356, .156, -.05],
];

function swing(t, pace, axis) {
  let i = 0;
  while (i < flight.length - 2 && t > flight[i + 1][0]) i++;
  const l = flight[Math.max(i - 1, 0)], a = flight[i], b = flight[i + 1], r = flight[Math.min(i + 2, flight.length - 1)];
  const span = b[0] - a[0], u = (t - a[0]) / span;
  const A = lerp(a[axis], a[axis + 3], pace), B = lerp(b[axis], b[axis + 3], pace);
  const m = (B - lerp(l[axis], l[axis + 3], pace)) * span / (b[0] - l[0]);
  const n = (lerp(r[axis], r[axis + 3], pace) - A) * span / (r[0] - a[0]);
  return lerp(A, B, u*u*(3 - 2*u)) + u*(1-u)*((1-u)*m - u*n);
}

// Build the stride relative to the actor. Each bone is aimed from its own
// bind axis, keeping limb lengths and leaving final foot placement to terrain.
export function freeRun(rig, by, hands) {
  const { root, pelvis, rest } = rig;
  const axis = new Vector3(), fore = new Vector3(), up = new Vector3(), point = new Vector3();
  const base = new Quaternion(), q = new Quaternion(), parent = new Quaternion(), rot = new Euler(0, 0, 0, 'YXZ');
  const bind = new Map();
  const inverse = rig.rootRest.clone().invert();
  for (const [bone, orientation] of rest) bind.set(bone, inverse.clone().multiply(orientation));
  const limbs = ['r', 'l'].map((side, i) => {
    const [hip, knee, foot] = rig.legs[side], [arm, elbow, wrist] = rig.arms[side];
    const direction = (bone, child) => child.position.clone().normalize().applyQuaternion(bind.get(bone));
    return { hip, knee, foot, arm, elbow, wrist, hand: hands[i], sign: i ? 1 : -1,
      thigh: direction(hip, knee), shin: direction(knee, foot), upper: direction(arm, elbow),
      lower: direction(elbow, wrist), a: knee.position.length(), b: foot.position.length() };
  });
  let mix;
  function set(bone, rotation) {
    bone.parent.getWorldQuaternion(parent).invert();
    rotation.premultiply(base).premultiply(parent);
    bone.quaternion.slerp(rotation, mix);
  }
  function pose(bone, pitch, yaw, roll) {
    set(bone, q.setFromEuler(rot.set(pitch, yaw, roll)).multiply(bind.get(bone)));
  }
  function aim(bone, from, dir) {
    set(bone, q.setFromUnitVectors(from, dir).multiply(bind.get(bone)));
  }

  return (phase, speed, weight, swingArms) => {
    mix = weight;
    root.getWorldQuaternion(base);
    const pace = smoothstep(speed, 3, 7);
    const stride = Math.max(2.35, speed) / cadence(speed);
    const t = phase * tau, beat = Math.cos(2*t), drive = Math.sin(t + .36);
    // Lowest over the planted foot. Rise into flight without pitching the
    // entire trunk forward every time a knee comes through.
    const height = .961 - .012 * pace - (.04 + .007 * pace) * beat;
    point.set(-.017 * Math.cos(t), height, 0);
    pelvis.position.lerp(pelvis.parent.worldToLocal(root.localToWorld(point)), mix);
    pose(pelvis, .06, -(.075 + .044 * pace) * drive, .027 * Math.cos(t));
    const lean = .148 + .15 * pace - .021 * beat;
    const twist = (.145 + .052 * pace) * drive;
    pose(by.spine_01, lean * .68, -.15 * twist, -.017 * Math.cos(t));
    pose(by.spine_02, lean * .92, .46 * twist, -.039 * Math.cos(t));
    pose(by.spine_03, lean, twist, -.052 * Math.cos(t));
    pose(by.neck_01, -.08 + .27 * lean, .35 * twist, -.024 * Math.cos(t));
    pose(by.head, .04 + .035 * pace - .022 * beat, .12 * twist, -.016 * Math.cos(t));

    for (const limb of limbs) {
      const { hip, knee, foot, arm, elbow, wrist, hand, sign, a, b } = limb;
      const p = (phase + (sign > 0 ? .5 : 0)) % 1;
      let z, y, pitch;
      if (p > .15 && p < .87) {
        z = swing(p, pace, 1);
        y = swing(p, pace, 2);
        pitch = swing(p, pace, 3);
      } else {
        // Sweep the supporting boot back at ground speed. Roll onto the
        // toe before unloading and lifting the heel.
        const u = p > .5 ? p - 1 : p;
        const push = smoothstep(u, .012, .15), land = 1 - smoothstep(u, -.13, -.04);
        const end = u < 0 ? .285 + .071 * pace : -.409 - .111 * pace;
        z = lerp(-stride * u - .023, end, u < 0 ? 1 - smoothstep(u, -.13, -.073) : smoothstep(u, .085, .15));
        y = .132 + (.127 + .033 * pace) * push + (.008 + .016 * pace) * land;
        pitch = (.96 + .12 * pace) * push - (.12 - .07 * pace) * land;
      }
      root.worldToLocal(hip.getWorldPosition(point));
      const drop = point.y - y, travel = z - point.z;
      const distance = clamp(Math.hypot(drop, travel), Math.abs(a-b)+.001, (a+b)*.997);
      const direction = Math.atan2(travel, drop);
      const thigh = direction + Math.acos(clamp((distance*distance + a*a - b*b) / (2*a*distance), -1, 1));
      const shin = direction - Math.acos(clamp((distance*distance + b*b - a*a) / (2*b*distance), -1, 1));
      aim(hip, limb.thigh, axis.set(-sign*.026, -Math.cos(thigh), Math.sin(thigh)).normalize());
      aim(knee, limb.shin, axis.set(sign*.012, -Math.cos(shin), Math.sin(shin)).normalize());
      pose(foot, pitch, sign*.035, 0);

      if (!swingArms) continue;
      // Lead with the opposite elbow. The hand folds toward the sternum
      // on the forward stroke and opens past the outer hip on the return.
      const pump = -sign * Math.sin(t + .28);
      const shoulder = -.36 + (.67 + .185 * pace) * pump;
      const bend = 1.38 + .25 * pump + .11 * Math.cos(t + .28) * sign;
      const lower = shoulder + bend;
      const spread = .225 - .094 * pump;
      aim(arm, limb.upper, axis.set(sign*spread, -Math.cos(shoulder), Math.sin(shoulder)).normalize());
      fore.set(-sign * (.14 + .17 * pump), -Math.cos(lower), Math.sin(lower)).normalize();
      aim(elbow, limb.lower, fore);
      up.set(0, Math.sin(lower), Math.cos(lower));
      if (hand) set(wrist, hand.orientation(fore, up));
    }
  };
}
