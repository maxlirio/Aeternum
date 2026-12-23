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
  [.125, -.314, .226, .69, -.438, .252, .84],
  [.18, -.435, .283, 1.03, -.557, .341, 1.10],
  [.254, -.537, .38, 1.22, -.631, .47, 1.31],
  [.35, -.52, .45, 1.32, -.57, .61, 1.51],
  [.47, -.282, .41, 1.13, -.264, .535, 1.26],
  [.6, .049, .328, .74, .115, .4, .73],
  [.719, .272, .25, .24, .341, .289, .21],
  [.784, .316, .207, .056, .39, .231, .04],
  [.836, .291, .166, -.059, .371, .19, -.044],
  [.88, .231, .142, -.06, .318, .151, -.039],
  [.9375, .123, .133, 0, .206, .133, 0],
];

// Match position and velocity at both ends of ground contact. The ankle
// moves at ground speed during the flat plant, including at blended speeds.
function flightValue(key, axis, pace, stride) {
  if (axis === 1) {
    if (key === flight[0]) return -.125 * stride - .023 + .048 * pace;
    if (key === flight[flight.length - 1]) return .0625 * stride - .023;
  }
  return lerp(key[axis], key[axis + 3], pace);
}

function swing(t, pace, axis, stride) {
  let i = 0;
  while (i < flight.length - 2 && t > flight[i + 1][0]) i++;
  const l = flight[Math.max(i - 1, 0)], a = flight[i], b = flight[i + 1], r = flight[Math.min(i + 2, flight.length - 1)];
  const span = b[0] - a[0], u = (t - a[0]) / span;
  const A = flightValue(a, axis, pace, stride), B = flightValue(b, axis, pace, stride);
  const m = a === l ? (axis === 1 ? -stride + 1.54 * pace : axis === 2 ? 1.08 + .3 * pace : 7 + 1.5 * pace) * span
    : (B - flightValue(l, axis, pace, stride)) * span / (b[0] - l[0]);
  const n = b === r ? (axis === 1 ? -stride : 0) * span
    : (flightValue(r, axis, pace, stride) - A) * span / (r[0] - a[0]);
  return lerp(A, B, u*u*(3 - 2*u)) + u*(1-u)*((1-u)*m - u*n);
}

// Build the stride relative to the actor. Each bone is aimed from its own
// bind axis, keeping limb lengths and leaving final foot placement to terrain.
export function freeMotion(rig, by, hands) {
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

  // Once thrust takes over, brace against the harness. Keep the knees
  // forward of the exhaust and bring the feet underneath before landing.
  function boost(speed, vertical, weight, freeArms) {
    mix = weight;
    root.getWorldQuaternion(base);
    const drive = smoothstep(speed, .15, 6);
    const rise = smoothstep(vertical, -5, 5);
    const lean = .045 + .17 * drive - .07 * (1 - rise);
    point.set(0, .962, .01);
    pelvis.position.lerp(pelvis.parent.worldToLocal(root.localToWorld(point)), mix);
    pose(pelvis, .04, -.08, .016);
    pose(by.spine_01, lean * .65, -.024, 0);
    pose(by.spine_02, lean * .86, .018, -.018);
    pose(by.spine_03, lean, .07, -.026);
    pose(by.neck_01, -.075, .025, 0);
    pose(by.head, .16 - .2 * rise, 0, 0);
    for (const limb of limbs) {
      const { hip, knee, foot, arm, elbow, wrist, hand, sign } = limb;
      const tuck = sign > 0 ? .46 : .19;
      const thigh = .25 + tuck * rise + .06 * drive;
      const shin = -.27 - (.11 + tuck * .4) * rise;
      aim(hip, limb.thigh, axis.set(sign * .11, -Math.cos(thigh), Math.sin(thigh)).normalize());
      aim(knee, limb.shin, axis.set(sign * .035, -Math.cos(shin), Math.sin(shin)).normalize());
      pose(foot, .09 + .36 * rise, sign * .07, 0);
      if (!freeArms) continue;
      aim(arm, limb.upper, axis.set(sign * (.41 - .18 * rise), -.94, -.26).normalize());
      fore.set(sign * .07, -.38 + .24 * rise, .78 + .15 * sign).normalize();
      aim(elbow, limb.lower, fore);
      up.set(0, fore.z, -fore.y).normalize();
      if (hand) set(wrist, hand.orientation(fore, up));
    }
  }

  function stridePose(phase, speed, weight, swingArms) {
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
      if (p > .125 && p < .9375) {
        z = swing(p, pace, 1, stride);
        y = swing(p, pace, 2, stride);
        pitch = swing(p, pace, 3, stride);
      } else {
        const u = p > .5 ? p - 1 : p;
        const rise = Math.max(0, u / .125);
        // Shorten contact at a sprint. Unload the toe gradually as
        // the heel comes up, matching the velocity of the recovery arc.
        const unload = Math.max(0, (u - .0625) / .0625);
        z = -stride * u - .023 + .048 * pace * unload * unload;
        y = .133 + (.093 + .026 * pace) * rise * rise * (1.6 - .6 * rise);
        pitch = (.69 + .15 * pace) * rise * rise * (1.7 - .7 * rise);
      }
      root.worldToLocal(hip.getWorldPosition(point));
      const drop = point.y - y, travel = z - point.z;
      // Ease into extension so the knee never locks and reverses at landing.
      const reach = Math.hypot(drop, travel), soft = (a+b) * .91;
      const distance = reach < soft ? Math.max(Math.abs(a-b)+.001, reach)
        : soft + (a+b)*.066 * Math.tanh((reach-soft)/((a+b)*.066));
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
      const shoulder = -.36 + (.67 + .185 * pace) * pump + (.18 + .13 * pace) * Math.min(pump, 0) ** 2;
      const bend = 1.38 + .25 * pump + .11 * Math.cos(t + .28) * sign;
      const lower = shoulder + bend;
      const spread = .31 - .128 * pump;
      aim(arm, limb.upper, axis.set(sign*spread, -Math.cos(shoulder), Math.sin(shoulder)).normalize());
      fore.set(-sign * (.108 + .215 * pump), -Math.cos(lower), Math.sin(lower)).normalize();
      aim(elbow, limb.lower, fore);
      up.set(0, Math.sin(lower), Math.cos(lower));
      if (hand) set(wrist, hand.orientation(fore, up));
    }
  }
  return { stridePose, boost };
}
