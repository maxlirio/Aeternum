// Fit the hilt after the recorded footwork, torso and hit reaction are posed.
// +Z runs along the blade. Both wrist frames are fixed in the weapon's space.
import * as THREE from 'three';
import { solveLimb, orientWrist } from './limbik.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
const UP = new V(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep;
const cuts = {
  cut_a_g: { plane: -.56, lift: .32, finish: -.48 },
  cut_b_g: { plane: .61, lift: .17, finish: -.26 },
  cut_c_g: { plane: -.78, lift: .13, finish: -.18 },
};

function wrist(by, side, grip, center, two) {
  const socket = by['socket_hand_' + side];
  const inverse = new Q().fromArray(grip.q).normalize().invert();
  const rotation = inverse.clone().multiply(socket.quaternion.clone().invert());
  const offset = new V().fromArray(grip.p).negate().applyQuaternion(inverse)
    .sub(socket.position.clone().applyQuaternion(rotation)).sub(center);
  // The handle is round. Opposing palms let the wrists pass on either
  // side of the pommel when the blade comes level.
  const roll = new Q().setFromAxisAngle(new V(0,0,1), !two ? .53 : side === 'r' ? 1.57 : -1.48);
  offset.applyQuaternion(roll);
  rotation.premultiply(roll);
  return {
    roll, upper: by['upperarm_' + side], lower: by['lowerarm_' + side], hand: by['hand_' + side],
    sign: side === 'r' ? -1 : 1, rotation, offset, shoulder: new V(), arm: new V(), reach: 0,
  };
}

// Follow through with the whole blade as the wrist reaches its limit.
// The knuckles, forearm and desired hand rotation share a coordinate frame.
function limitBend(by, fore, desired) {
  const palm = by.middle_01_r.position.clone().normalize().applyQuaternion(desired);
  const bend = palm.angleTo(fore);
  if (bend <= .55) return;
  const allowed = .55 + .17 * Math.tanh((bend - .55) / .17);
  const straighten = new Q().setFromUnitVectors(palm, fore);
  desired.premultiply(new Q().slerp(straighten, 1 - allowed / bend));
}

// Knife clips already drive the elbow. Correct only the hand relative to it.
export function fitKnifeWrist(by) {
  if (!by.middle_01_r) return;
  const hand = by.hand_r;
  limitBend(by, hand.position.clone().normalize(), hand.quaternion);
  hand.updateMatrixWorld(true);
}

export function bladePose(root, by, prop, stored) {
  const meta = prop.userData.meta;
  const two = meta.two;
  if (!stored.r || !by.socket_hand_r || (two && (!stored.l || !by.socket_hand_l))) return null;
  const center = new V().fromArray(meta.grip);
  if (two) center.lerp(new V().fromArray(meta.off), .5);
  const arms = [wrist(by, 'r', stored.r, center, two)];
  if (two) arms.push(wrist(by, 'l', stored.l, center, two));

  const seating = new Q().fromArray(stored.r.q).normalize().multiply(arms[0].roll.clone().invert());
  const front = new V(), side = new V(), normal = new V(), axis = new V(), edge = new V();
  const shoulder = new V(), hilt = new V(), target = new V(), delta = new V(), pole = new V();
  const thrust = new Q(), point = new V(), tangent = new V(), across = new V();
  const frame = new Q(), q = new Q(), basis = new THREE.Matrix4();
  const radii = [['pelvis', .235], ['spine_01', .235], ['spine_03', .245], ['head', .205],
    ['thigh_r', .17], ['thigh_l', .17]].map(([name, radius]) => ({ bone: by[name], radius, p: new V() }));
  const base = -prop.userData.butt - center.z, end = meta.tip[2] - center.z;
  return (takes, speed) => {
    prop.quaternion.copy(seating);
    root.updateMatrixWorld(true);
    front.set(0,0,1).applyQuaternion(root.getWorldQuaternion(q)).setY(0).normalize();
    side.crossVectors(UP, front);
    shoulder.lerpVectors(by.upperarm_l.getWorldPosition(target), by.upperarm_r.getWorldPosition(delta), .5);
    // Blend in angle space. The edge travels in the plane of the cut, so it
    // never flips at the top or takes a shortcut through the face on recovery.
    const run = smooth(speed, .5, 4);
    // As the shoulders alternate during a run, tuck the two-handed guard
    // closer to the chest and center it so both elbows have room to flex.
    let plane = two ? .44 * (1 - run) : -.38, angle = two ? 1.04 + .11 * run : 1.26;
    let x = two ? -.055 + .065 * run : -.20, y = -.26 + (two ? .01 : -.045) * run;
    let z = two ? .445 - .135 * run : .38;
    let weight = 0;
    for (const t of takes) {
      if (t.id === 'sword_point' && t.k > 0) {
        weight = t.ready * t.k;
        const hx = (two ? -.01 : .025) - (two ? .18 : .075) * t.gather;
        const hy = (two ? -.35 : -.29) + .048 * t.drive;
        const hz = .29 + (two ? .035 : .068) * t.drive - (two ? .112 : .070) * t.gather;
        hilt.copy(shoulder).addScaledVector(side, hx).addScaledVector(UP, hy).addScaledVector(front, hz);
        delta.copy(t.aim).applyQuaternion(root.getWorldQuaternion(q)).add(root.getWorldPosition(target)).sub(hilt);
        point.copy(delta).normalize();
        // Roll the hilt between the palms without flipping the crossguard
        // as the point crosses the horizontal.
        tangent.copy(UP).negate().projectOnPlane(point).normalize();
        tangent.applyAxisAngle(point, two ? -.1 : 1.25);
        across.crossVectors(point, tangent);
        thrust.setFromRotationMatrix(basis.makeBasis(tangent, across, point));
        x += (hx - x) * weight;
        y += (hy - y) * weight;
        z += (hz - z) * weight;
        continue;
      }
      const cut = t.swing && cuts[t.id];
      if (!cut || t.k <= 0) continue;
      // A landed cut checks on the target. As the recorded torso finishes
      // turning, draw the hilt back rather than sawing through the target.
      const phase = ((t.struckAt ?? t.t) - t.from) / (t.end - t.from);
      const lift = smooth(phase, 0, .29);
      const slash = smooth(phase, .30, .69);
      const reach = Math.sin(Math.PI * slash);
      const recoil = t.struckAt == null ? 0 : smooth(t.t - t.struckAt, 0, .16);
      const w = t.k;
      plane += (cut.plane - plane) * w;
      angle += (1.18 + .56 * lift + (cut.finish - 1.74) * slash - angle) * w;
      x += (Math.sin(cut.plane) * (.24 - .42 * slash) - (two ? 0 : .15) - x) * w;
      y += (cut.lift * lift - .13 - (.12 + cut.lift) * slash - y) * w;
      z += (.39 + .20 * reach + .07 * slash - .105 * recoil - z) * w;
    }
    normal.copy(UP).multiplyScalar(Math.cos(plane)).addScaledVector(side, Math.sin(plane));
    axis.copy(normal).multiplyScalar(Math.sin(angle)).addScaledVector(front, Math.cos(angle));
    edge.copy(front).multiplyScalar(Math.sin(angle)).addScaledVector(normal, -Math.cos(angle));
    frame.setFromRotationMatrix(basis.makeBasis(edge, target.crossVectors(axis, edge), axis));
    if (weight) {
      frame.slerp(thrust, weight);
      axis.set(0, 0, 1).applyQuaternion(frame);
    }
    hilt.copy(shoulder).addScaledVector(side, x).addScaledVector(UP, y).addScaledVector(front, z);

    for (const a of arms) {
      a.upper.getWorldPosition(a.shoulder);
      a.lower.getWorldPosition(target);
      a.reach = .975 * (a.shoulder.distanceTo(target) + target.distanceTo(a.hand.getWorldPosition(delta)));
      a.arm.copy(a.offset).applyQuaternion(frame);
    }
    for (const v of radii) v.bone.getWorldPosition(v.p);
    // Project the *whole* sword out of the body and into the intersection
    // of the wrists' reach spheres. Never move a single hand off its mark.
    for (let pass = 0; pass < 8; pass++) {
      let error = 0;
      for (const {p, radius} of radii) {
        delta.subVectors(hilt, p);
        delta.addScaledVector(axis, THREE.MathUtils.clamp(-delta.dot(axis), base, end));
        const gap = radius - delta.length();
        if (gap > 0) {
          hilt.addScaledVector(delta.normalize(), gap);
          error = Math.max(error, gap);
        }
      }
      for (const a of arms) {
        delta.copy(hilt).add(a.arm).sub(a.shoulder);
        const gap = delta.length() - a.reach;
        if (gap > 0) {
          hilt.addScaledVector(delta.normalize(), -gap);
          error = Math.max(error, gap);
        }
      }
      if (error < .0001) break;
    }
    for (const a of arms) {
      target.copy(hilt).add(a.arm);
      pole.copy(a.shoulder).addScaledVector(side, (.61 + .42 * weight) * a.sign).addScaledVector(UP, -.84 + .75 * weight).addScaledVector(front, -.32 + (two ? -.13 : .24) * weight);
      const desired = q.copy(frame).multiply(a.rotation);
      if (weight) {
        delta.copy(by[a.sign < 0 ? 'middle_01_r' : 'middle_01_l'].position).normalize().applyQuaternion(desired);
        pole.addScaledVector(delta, -.60 * weight);
      }
      solveLimb(a.upper, a.lower, a.hand, target, pole);

      const fore = a.hand.getWorldPosition(target).sub(a.lower.getWorldPosition(delta)).normalize();
      if (!two) {
        if (weight) thrust.copy(desired);
        limitBend(by, fore, desired);
        if (weight) desired.slerp(thrust, weight);
      }
      orientWrist(a.lower, a.hand, fore, desired);
    }
    if (!two) {
      // The free hand guards the left ribs, clear of the cutting arc.
      by.upperarm_l.getWorldPosition(shoulder);
      target.copy(shoulder).addScaledVector(front, .23).addScaledVector(UP, -.115).addScaledVector(side, .062);
      pole.copy(shoulder).addScaledVector(side, .42).addScaledVector(UP,-1);
      solveLimb(by.upperarm_l, by.lowerarm_l, by.hand_l, target, pole);
    }
  };
}

// Release from the actual pose. Keep the blade in the actor's local space
// so it follows origin changes and is cleaned up along with the fallen actor.
export function dropBlade(root, prop, terrain) {
  root.attach(prop);
  const from = prop.position.clone(), turn = prop.quaternion.clone();
  const landing = new V(-.74, .025, .16);
  const slope = new V(-.48, 0, .88).normalize();
  const end = prop.userData.meta.tip[2];
  if (terrain) {
    const probe = new V();
    const height = distance => {
      root.localToWorld(probe.copy(landing).addScaledVector(slope, distance));
      const y = terrain.floor(probe.x, probe.y + .24, probe.z) - probe.y;
      return Math.abs(y) < .3 ? y + .025 : 0;
    };
    const low = height(0), high = height(end);
    slope.y = (high - low) / end;
    landing.y += Math.max(low, height(.5 * end) - .5 * (high - low));
    slope.normalize();
  }
  const cross = new V().crossVectors(UP, slope).normalize();
  const flat = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(cross, slope.clone().cross(cross), slope));
  const duration = Math.sqrt(2 * Math.max(.1, from.y - landing.y) / 9.81);
  let elapsed = 0;
  return dt => {
    elapsed += dt;
    const f = Math.min(1, elapsed / duration);
    prop.position.lerpVectors(from, landing, f);
    prop.position.y = THREE.MathUtils.lerp(from.y, landing.y, f*f);
    prop.quaternion.slerpQuaternions(turn, flat, f);
    return f === 1;
  };
}
