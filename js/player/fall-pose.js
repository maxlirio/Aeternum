// Modify the sampled take, never last frame's result. Both rigs can seek
// straight to any point in a fall, including its final frame.
import { infoOf, lib, poseCrowd } from './mixamo.js';
import { MathUtils, Object3D, Quaternion, Vector3 } from 'three';

const up = new Vector3(0,1,0), localUp = new Vector3(0,0,1);
const q = new Quaternion(), swap = new Quaternion(), axis = new Vector3();
const current = new Vector3(), wanted = new Vector3();
const { smoothstep, clamp } = MathUtils;
const impact = { death_front: 2.17, death_back: 2.64, dying: 2.24, death_blast: .97 };

function reflect(a, b, w) {
  const l = a.quaternion, r = b.quaternion;
  swap.set(l.x, -l.y, -l.z, l.w);
  if (l !== r) l.slerp(q.set(r.x, -r.y, -r.z, r.w), w);
  r.slerp(swap, w);
}

// Reflect rotations across the character's centre plane, exchanging
// paired bones. The mesh, weapon mounts and wound attachments keep their
// handedness. Cache the pairs only on rigs that actually need them.
const pairs = new WeakMap();
function skeleton(by) {
  let list = pairs.get(by);
  if (!list) {
    list = [];
    for (const name of ['pelvis','spine_01','spine_02','spine_03','neck_01','head'])
      list.push([by[name],by[name]]);
    for (const key of Object.keys(by)) {
      if (!/^(clavicle|upperarm|lowerarm|hand|thigh|calf|foot|ball|(?:thumb|index|middle|ring|pinky)_0[123])_l$/.test(key)) continue;
      const other = by[key.slice(0,-1) + 'r'];
      if (other) list.push([by[key], other]);
    }
    pairs.set(by, list);
  }
  return list;
}

// Turn about the vertical in the parent's frame, without moving the
// joint out of its socket or changing the limb's length.
function fan(bone, angle) {
  axis.copy(up).applyQuaternion(bone.parent.getWorldQuaternion(q).invert());
  bone.quaternion.premultiply(q.setFromAxisAngle(axis, angle));
}

function bend(joint, end, delta) {
  current.copy(joint.position).normalize();
  wanted.copy(end.position).normalize().applyQuaternion(joint.quaternion);
  axis.crossVectors(current, wanted);
  if (axis.lengthSq() < .002) return;
  const angle = current.angleTo(wanted);
  const change = clamp(angle + delta, .055, 2.44) - angle;
  joint.quaternion.premultiply(q.setFromAxisAngle(axis.normalize(), change));
}

function limb(by, side, plan, sign, spread, settle) {
  fan(by['upperarm_' + side], sign * plan.arm * spread);
  fan(by['thigh_' + side], sign * plan.hip * spread);
  bend(by['lowerarm_' + side], by['hand_' + side], plan.elbow * settle);
  bend(by['calf_' + side], by['foot_' + side], plan.knee * settle);
}

function trajectory(hips, vertical, plan, t, w) {
  const end = impact[plan.clip];
  const steer = smoothstep(t, .04, end * .83) * w;
  const yaw = plan.turn * steer;
  const p = hips.position;
  if (plan.mirror) p.x *= 1 - 2 * w;
  const length = 1 + (plan.travel - 1) * steer;
  p.x *= length;
  if (vertical === localUp) p.y *= length;
  else p.z *= length;
  p.applyAxisAngle(vertical, yaw);
  hips.quaternion.premultiply(q.setFromAxisAngle(vertical, yaw));
}

function steer(by, plan, t, weight) {
  if (plan.mirror) for (const [a,b] of skeleton(by)) reflect(a, b, weight);
  trajectory(by.pelvis, localUp, plan, t, weight);
  const end = impact[plan.clip], sign = plan.mirror ? -1 : 1;
  const spread = smoothstep(t, end * .52, end + .04);
  if (!spread) return;
  by.pelvis.rotateY(sign * plan.roll * smoothstep(t, end * .76, end + .51));
  fan(by.spine_01, plan.twist * spread);
  const settle = smoothstep(t, end, end + .4);
  by.head.rotateY(plan.look * settle);
  limb(by, 'l', plan.mirror ? plan.right : plan.left, sign, spread, settle);
  limb(by, 'r', plan.mirror ? plan.left : plan.right, sign, spread, settle);
}

// Sample two fixed keys from the recorded motion. Solve the resting
// contacts once, then ease out of the impact into those joint angles.
// Re-solving a tumbling limb every frame can flip its bending plane.
const landings = new WeakMap();
function keys(by, plan, clip, frame, terrain, level) {
  const bones = lib.bones.map(name => by[name]);
  function read(i, final) {
    by.pelvis.position.fromArray(clip.P, i * 3);
    for (let j = 0; j < bones.length; j++)
      bones[j].quaternion.fromArray(clip.Q, 4 * (i * bones.length + j)).normalize();
    steer(by, plan, i / clip.fps, 1);
    if (final && terrain) {
      conform(by, terrain, level, plan);
      support(by, terrain, level);
    }
    return { hips: by.pelvis.position.clone(), turns: bones.map(b => b.quaternion.clone()) };
  }
  return { plan, bones, from: read(frame, false), to: read(clip.frames - 1, true) };
}

export function poseFall(by, plan, t, weight, terrain, level) {
  const clip = infoOf(plan.clip);
  if (!clip || !(plan.clip in impact)) return;
  const frame = Math.round(impact[plan.clip] * clip.fps);
  const start = frame / clip.fps;
  if (t < start) {
    steer(by, plan, t, weight);
    if (terrain && t >= .15) support(by, terrain, level);
    return;
  }
  let pose = landings.get(by);
  if (pose?.plan !== plan) {
    pose = keys(by, plan, clip, frame, terrain, level);
    landings.set(by, pose);
  }
  const settled = blend(pose.bones, pose, t - start);
  if (terrain && !settled) support(by, terrain, level);
}

function blend(bones, { plan, from, to }, elapsed) {
  const k = smoothstep(elapsed, 0, plan.roll < -1 ? .90 : .56);
  bones[0].position.lerpVectors(from.hips, to.hips, k);
  for (let i = 0; i < bones.length; i++)
    bones[i].quaternion.slerpQuaternions(from.turns[i], to.turns[i], k);
  return k === 1;
}

// Distant soldiers and passers-by share one rig per draw batch. Only
// modify joints which poseCrowd resets for the next person.
const proxyBones = new WeakMap(), proxyKeys = new WeakMap();
function crowdBones(rig) {
  const {hips, torso, armL, armR, legL, legR} = rig;
  // The crowd has no wrist or ankle bones. Use the ends of the capsules
  // as contact points, once per shared rig.
  const tip = (parent, y) => {
    const node = new Object3D();
    node.position.y = y;
    parent.add(node);
    return node;
  };
  const by = { pelvis: hips, head: tip(torso, .71) };
  for (const [side, arm, leg] of [['l', armL, legL], ['r', armR, legR]]) {
    by['upperarm_' + side] = arm.upper;
    by['lowerarm_' + side] = arm.lower;
    by['hand_' + side] = tip(arm.lower, -.25);
    by['thigh_' + side] = leg.upper;
    by['calf_' + side] = leg.lower;
    by['foot_' + side] = tip(leg.lower, -.42);
  }
  const result = { by, bones: [hips, torso, armL.upper, armL.lower, armR.upper, armR.lower,
    legL.upper, legL.lower, legR.upper, legR.lower] };
  proxyBones.set(rig, result);
  return result;
}

export function poseCrowdFall(rig, plan, t) {
  const start = impact[plan.clip];
  if (t < start) return steerCrowd(rig, plan, t);
  const {by, bones} = proxyBones.get(rig) ?? crowdBones(rig);
  let pose = proxyKeys.get(plan);
  if (!pose) {
    const level = rig.root.getWorldPosition(point).y;
    const sample = (time, final) => {
      poseCrowd(rig, plan.clip, time);
      steerCrowd(rig, plan, time);
      if (final) conform(by, {floor: () => level}, level, plan);
      return { hips: rig.hips.position.clone(), turns: bones.map(b => b.quaternion.clone()) };
    };
    pose = {plan, from: sample(start, false), to: sample(infoOf(plan.clip).dur, true)};
    proxyKeys.set(plan, pose);
  }
  blend(bones, pose, t - start);
}

function steerCrowd(rig, plan, t) {
  const {hips, torso, armL, armR, legL, legR} = rig;
  if (plan.mirror) {
    reflect(hips, hips, 1);
    reflect(torso, torso, 1);
    reflect(armL.upper, armR.upper, 1);
    reflect(armL.lower, armR.lower, 1);
    reflect(legL.upper, legR.upper, 1);
    reflect(legL.lower, legR.lower, 1);
  }
  trajectory(hips, up, plan, t, 1);
  const end = impact[plan.clip], k = smoothstep(t, end * .52, end + .04);
  if (!k) return;
  const left = plan.mirror ? plan.right : plan.left;
  const right = plan.mirror ? plan.left : plan.right;
  const sign = plan.mirror ? -k : k;
  hips.rotateY((plan.mirror ? -1 : 1) * plan.roll * smoothstep(t, end * .76, end + .51));
  axis.copy(up).applyQuaternion(q.copy(hips.quaternion).invert());
  torso.quaternion.premultiply(q.setFromAxisAngle(axis, plan.twist * k));
  legL.upper.quaternion.premultiply(q.setFromAxisAngle(axis, sign * left.hip));
  legR.upper.quaternion.premultiply(q.setFromAxisAngle(axis, sign * right.hip));
  axis.applyQuaternion(q.copy(torso.quaternion).invert());
  armL.upper.quaternion.premultiply(q.setFromAxisAngle(axis, sign * left.arm));
  armR.upper.quaternion.premultiply(q.setFromAxisAngle(axis, sign * right.arm));
}

// Support the trunk on a local ground plane, then let the limbs settle
// separately. The battlefield stops updating these bones after the take.
const pivot = new Vector3(), point = new Vector3(), normal = new Vector3();
const tilt = new Quaternion(), parent = new Quaternion();
function rotateWorld(bone, rotation) {
  bone.parent.getWorldQuaternion(parent);
  bone.quaternion.premultiply(q.copy(parent).invert().multiply(rotation).multiply(parent));
}

const heading = new Vector3(), outward = new Vector3();
function rest(bone, tip, clearance, floor, angle, onlyLift = false) {
  tip.getWorldPosition(point);
  if (onlyLift && point.y >= floor(point.x, point.z) + clearance) return;
  bone.getWorldPosition(pivot);
  if (angle != null) wanted.copy(heading).multiplyScalar(-Math.cos(angle)).addScaledVector(outward, Math.sin(angle));
  else wanted.subVectors(point, pivot).setY(0).normalize();
  const reach = point.distanceTo(pivot);
  const height = floor(pivot.x + wanted.x * reach, pivot.z + wanted.z * reach) + clearance;
  current.subVectors(point, pivot);
  if (reach < .001 || wanted.lengthSq() < .001) return;
  // Only turn the socket, preserving both segment lengths.
  const y = clamp((height - pivot.y) / reach, -.96, .96);
  wanted.multiplyScalar(Math.sqrt(1 - y*y)).setY(y);
  tilt.setFromUnitVectors(current.normalize(), wanted);
  rotateWorld(bone, tilt);
}
// During the roll, keep the low shoulder and the hands above the
// surface, even when seeking into a fall without any previous frames.
function support(by, terrain, level) {
  const floor = (x,z) => surface(terrain, level, x, z);
  let lift = 0;
  for (const name of ['pelvis','head','upperarm_l','upperarm_r']) {
    by[name].getWorldPosition(point);
    const min = name === 'pelvis' ? .17 : name === 'head' ? .175 : .104;
    if (point.y - level < .82) lift = Math.max(lift, floor(point.x,point.z) + min - point.y);
  }
  if (lift > 0) {
    by.pelvis.getWorldPosition(point);
    point.y += lift;
    by.pelvis.position.copy(by.pelvis.parent.worldToLocal(point));
  }
  for (const s of ['l','r']) {
    const elbow = by['lowerarm_' + s], knee = by['calf_' + s];
    rest(by['upperarm_' + s], elbow, .102, floor, null, true);
    rest(elbow, by['hand_' + s], .088, floor, null, true);
    rest(by['thigh_' + s], knee, .122, floor, null, true);
    rest(knee, by['foot_' + s], .114, floor, null, true);
  }
}
function surface(terrain, level, x, z) {
  const y = terrain.floor(x, level + .16, z);
  return Math.abs(y - level) < .88 ? y : level;
}
function conform(by, terrain, level, plan) {
  const floor = (x,z) => surface(terrain, level, x, z);
  const hips = by.pelvis;
  hips.getWorldPosition(pivot);
  const {x,z} = pivot;
  const h = floor(x,z);
  const slopeX = (floor(x+.35,z) - floor(x-.35,z)) / .7;
  const slopeZ = (floor(x,z+.35) - floor(x,z-.35)) / .7;
  normal.set(-clamp(slopeX,-.5,.5),1,-clamp(slopeZ,-.5,.5)).normalize();
  rotateWorld(hips, tilt.setFromUnitVectors(up, normal));
  pivot.y = h + .21;
  hips.position.copy(hips.parent.worldToLocal(pivot));
  rest(hips, by.head, .218, floor);
  // As the trunk rolls onto its back, let the knees unwind and the
  // arms open to either side. A side landing keeps the lower leg bent.
  const back = plan.roll < -1;
  heading.subVectors(by.head.getWorldPosition(point), hips.getWorldPosition(pivot)).setY(0).normalize();
  outward.crossVectors(up, heading);
  for (const s of ['l','r']) {
    const sign = s === 'l' ? -1 : 1;
    const limb = (s === 'l') !== plan.mirror ? plan.left : plan.right;
    const elbow = by['lowerarm_' + s], knee = by['calf_' + s];
    const a = back ? sign * limb.reach : null;
    const prone = plan.clip === 'death_back' || plan.clip === 'dying';
    const l = back ? sign * limb.splay : prone ? -sign * (limb.splay + .14) : null;
    const shin = back ? l + sign * limb.hip : prone ? -sign * (.08 + limb.knee * .7) : null;
    rest(by['upperarm_' + s], elbow, .132, floor, a);
    rest(elbow, by['hand_' + s], .104, floor, back ? a + sign * (.25 - limb.elbow) : null);
    rest(by['thigh_' + s], knee, .144, floor, l);
    rest(knee, by['foot_' + s], .15, floor, shin);
  }
}
