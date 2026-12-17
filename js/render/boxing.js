import * as THREE from 'three';
import { solveLimb } from '../player/limbik.js';
import { punches, performanceAt } from '../sim/performance.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const point = bone => bone.getWorldPosition(V());
const turn = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const smooth = THREE.MathUtils.smoothstep;
const length = 5.38;
function orient(bone, q) {
  bone.quaternion.copy(bone.parent.getWorldQuaternion(Q()).invert()).multiply(q);
}
function basis(direction, up) {
  const z = direction.normalize(), x = up.cross(z).normalize();
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
}

// The leading boot steps first on entry. On retreat the rear boot opens the stance.
const steps = [
  [[0.24, 0.23], [1.4, -0.15], [1.99, 0.17], [2.59, -0.16], [3.81, 0.19], [4.73, -0.14]],
  [[1.24, -0.17], [1.58, 0.23], [2.45, -0.22], [2.75, 0.24], [3.94, -0.11], [4.54, -0.27]]
];
function footwork(i, t) {
  const feet = [0, 0], lift = [0, 0];
  for (const [at, distance] of steps[i]) for (const j of [0, 1]) {
    const start = at + (j === Number(distance < 0) ? 0 : 0.18);
    const u = smooth(t, start, start + 0.21);
    feet[j] += u * distance;
    lift[j] += 0.052 * Math.sin(u * Math.PI);
  }
  const center = (feet[0] + feet[1]) / 2;
  return { feet, lift, center, forward: (i ? 1 : -1) * (0.658 - center) };
}

function rig(source, fist, solo = null) {
  // Copy only the joint hierarchy. A dressed actor carries references to all of its skins.
  function skeleton(node) {
    const copy = new THREE.Object3D();
    copy.name = node.name;
    copy.position.copy(node.position);
    copy.quaternion.copy(node.quaternion);
    copy.scale.copy(node.scale);
    for (const child of node.children) if (!child.isMesh) copy.add(skeleton(child));
    return copy;
  }
  const actor = skeleton(source);
  actor.position.set(0, 0, 0);
  actor.rotation.set(0, 0, 0);
  actor.updateMatrixWorld(true);
  const get = name => actor.getObjectByName(name);
  const joints = new Map();
  for (const name of ['pelvis', 'spine_03', 'head', ...['l', 'r'].flatMap(s =>
    ['thigh','calf','foot','upperarm','lowerarm','hand'].map(b => b + '_' + s))]) {
    const bone = get(name);
    joints.set(name, { bone, rest: bone.getWorldQuaternion(Q()), keys: [] });
  }
  const palms = {};
  for (const s of ['l','r']) {
    const forward = point(get('middle_01_' + s)).sub(point(get('hand_' + s)));
    const up = point(get('index_01_' + s)).sub(point(get('pinky_01_' + s)));
    palms[s] = basis(forward, up).invert().multiply(joints.get('hand_' + s).rest);
  }
  const times = [], hips = [];
  function finish(name) {
    const tracks = [new THREE.VectorKeyframeTrack('pelvis.position', times, hips)];
    for (const [key, joint] of joints) tracks.push(new THREE.QuaternionKeyframeTrack(key + '.quaternion', times, joint.keys));
    // Use just the finger curl from the character's existing closed hand.
    for (const track of fist.tracks) if (/^(thumb|pinky|ring|middle|index)_.*quaternion$/.test(track.name))
      tracks.push(new THREE.QuaternionKeyframeTrack(track.name, [0], track.createInterpolant().evaluate(0.74).slice()));
    return new THREE.AnimationClip(name, times.at(-1), tracks);
  }
  function body(i, t, response) {
    const walk = solo ? { feet:[0,0], lift:[0,0], center:0, forward:-.51 } : footwork(i,t);
    let twist = -0.38, reach = 0, dip = 0, slip = 0, bodyHit = 0, block = 0, opening = 0, active;
    for (const [at, victim, power, side, target] of solo || punches) {
      const age = t - at, sign = side === 'l' ? 1 : -1;
      if (victim === i) {
        if (target === 'jaw') opening = smooth(age, -0.28, -0.04) * (1 - smooth(age, 0.1, 0.44));
        if (!power) slip = smooth(age, -0.24, -0.02) * (1 - smooth(age, 0.04, 0.36));
        if (target === 'ribs' && age >= 0 && age < 0.4) bodyHit = response;
        if (target === 'guard') block = smooth(age, -0.21, -0.02) * (1 - smooth(age, 0.05, 0.29));
        continue;
      }
      const load = smooth(age, -0.37, -0.19) * (1 - smooth(age, -0.19, -0.04));
      const drive = smooth(age, -0.23, 0) * (1 - smooth(age, 0.035, 0.33));
      twist += sign * 0.26 * load + (0.38 - sign * 0.88) * drive;
      reach += 0.093 * drive - 0.055 * load;
      dip += 0.052 * load + (target === 'ribs' ? 0.095 * drive : 0);
      const extension = smooth(age, -0.172, 0) * (1 - smooth(age, 0.016, 0.249));
      if (extension > 0) active = { side, target, extension };
    }
    const snap = response - bodyHit;
    const bob = Math.sin(8 * t + 2.1 * i);
    const hip = get('pelvis');
    const lean = 0.14 + reach - 0.27 * snap + 0.24 * bodyHit + 0.24 * slip;
    const shift = 0.034 * Math.sin(4 * t + i) + 0.068 * slip;
    hip.position.copy(hip.parent.worldToLocal(V(shift, 0.896 + 0.016 * bob - dip - 0.104 * slip - 0.052 * response,
      reach - 0.071 * response + bob * 0.018)));
    const pose = (name, q) => orient(get(name), q.multiply(joints.get(name).rest));
    pose('pelvis', turn(lean * 0.54, twist * 0.55, -0.25 * slip));
    pose('spine_03', turn(lean * 1.45, twist, -0.36 * slip + 0.18 * snap));
    pose('head', turn(0.17 - 0.38 * snap + 0.16 * bodyHit, twist * 0.16 + snap * 0.43, -slip * 0.27 + 0.17 * snap));
    for (const [j, s] of ['l','r'].entries()) {
      const sign = j ? -1 : 1;
      const heel = j ? Math.max(0, twist) : 0;
      solveLimb(get('thigh_' + s), get('calf_' + s), get('foot_' + s),
        V(0.175 * sign, 0.094 + walk.lift[j] + heel * 0.046, sign * 0.242 + walk.feet[j] - walk.center),
        V(sign * 0.38, 0.48, 0.52));
      pose('foot_' + s, turn(heel * 0.28, j ? -0.64 + heel * 0.45 : 0.084, 0));
    }
    return { head: point(get('head')), ribs: point(get('spine_03')), walk, active, block, bob, opening };
  }
  function arms(self, other, t) {
    for (const s of ['l','r']) {
      const sign = s === 'l' ? 1 : -1, strike = self.active?.side === s ? self.active : null;
      const weight = strike?.extension || 0;
      const guard = self.head.clone().add(V(sign * (0.158 - 0.066 * self.block),
        -0.09 + 0.029 * self.bob + self.block * 0.11, (sign > 0 ? 0.238 : 0.135) + self.block * 0.022));
      if (sign > 0) guard.add(V(self.opening * 0.084, -self.opening * 0.16, 0));
      if (strike) {
        const ribs = strike.target === 'ribs', high = strike.target === 'guard';
        const aim = ribs ? other.ribs : other.head;
        const gap = Math.abs(other.walk.forward - self.walk.forward);
        const target = V(-aim.x + sign * (ribs ? 0.123 : 0.052), aim.y + (ribs ? -0.056 : 0.076),
          gap - aim.z - (high ? 0.315 : ribs ? 0.235 : 0.215));
        if (strike.target === 'miss') target.set(0.064, 1.56, 0.94);
        guard.lerp(target, weight);
        if (ribs) guard.x += sign * 0.135 * Math.sin(weight * Math.PI);
      }
      const elbow = get('lowerarm_' + s), hand = get('hand_' + s);
      solveLimb(get('upperarm_' + s), elbow, hand, guard, V(sign * (0.32 + 0.15 * weight), 0.83, 0.16));
      const axis = point(hand).sub(point(elbow));
      orient(hand, basis(axis, V(-sign * 0.19, 0.58, -1 + weight)).multiply(palms[s]));
    }
    times.push(t);
    get('pelvis').position.toArray(hips, hips.length);
    for (const joint of joints.values()) joint.bone.quaternion.toArray(joint.keys, joint.keys.length);
  }
  return { body, arms, finish };
}

// Single strikes share the guard and arm solver with the street performance.
// Foot positions stay local so the walking controller owns all travel.
export function boxingStrikes(actor,fist) {
  return ['l','r'].map((side,i)=>{
    const motion=rig(actor,fist,[[.36,1,1,side,'jaw']]);
    const target={head:V(0,1.51,.036),walk:{forward:.51}};
    for (let frame=0;frame<=38;frame++) {
      const t=frame/50;
      motion.arms(motion.body(0,t,0),target,t);
    }
    return motion.finish(i ? 'box_cross' : 'box_jab');
  });
}

// Bake once. Street actors and the practice deck share the same joint tracks.
export function boxing(actor, fist) {
  const pair = [rig(actor, fist), rig(actor, fist)];
  for (let f = 0; f <= Math.ceil(length * 50); f++) {
    const t = Math.min(length, f / 50), { response } = performanceAt('td_fight', t);
    const frames = pair.map((r, i) => r.body(i, t, response[i]));
    pair.forEach((r, i) => r.arms(frames[i], frames[1-i], t));
  }
  const takes = pair.map((r, i) => r.finish('boxing_' + i));
  return { name: 'td_fight', takes, duration: length, sample(time) {
    return takes.map(({ name }, i) => ({ name, time, forward: footwork(i, time).forward, across: 0, rest: 0, boxing: true }));
  } };
}
