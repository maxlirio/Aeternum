import { Vector3 as V, Quaternion as Q, Matrix4, MathUtils } from 'three';
import { TRIGGER_TRAVEL } from './weapon-action.js';

// X runs toward the support side, Z along the barrel. Build a neutral
// wrist frame from the actual knuckles, independent of the rig's bone axes.
function palm(index, pinky) {
  const z = index.clone().add(pinky).normalize();
  const y = index.clone().sub(pinky).projectOnPlane(z).normalize();
  return new Q().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z), y, z));
}

// Phalanx directions in pistol space. Wrap the outside of the strong hand
// under the guard. The support thumb continues forward below the slide.
const wrap = {
  index: [
    [-36, -5, 19],
    [-26, 0, -1],
    [-16, 0, -11],
  ],
  middle: [
    [-43, -2, 15],
    [-28, 0, -4],
    [-15, 2, -15],
  ],
  ring: [
    [-38, -1, 13],
    [-25, 0, -5],
    [-15, 3, -14],
  ],
  pinky: [
    [-29, 0, 12],
    [-20, 1, -5],
    [-12, 3, -10],
  ],
  thumb: [
    [-23, 24, 30],
    [-11, 12, 29],
    [-3, 6, 25],
  ],
};
const indexed = {
  index: [
    [7, 9, 40],
    [2, 2, 26],
    [0, 0, 19],
  ],
};

// Compute in the wrist's local space once. Starting from bind rotations
// prevents the previous weapon or animation from changing the finger roll.
function shape(by, side, wrist, paths) {
  const joints = [];
  for (const [name, path] of Object.entries(paths)) {
    const metacarpal = by[name + '_metacarpal_' + side];
    let parent = metacarpal ? wrist.clone().multiply(metacarpal.userData.q0) : wrist;
    for (let i = 0; i < path.length; i++) {
      const joint = by[name + '_0' + (i + 1) + '_' + side];
      const link = by[name + '_0' + Math.min(3, i + 2) + '_' + side];
      if (!joint || !link) break;
      const q = joint.userData.q0.clone();
      const from = link.position.clone().normalize().applyQuaternion(q);
      const to = new V(...path[i]).normalize().applyQuaternion(parent.clone().invert());
      q.premultiply(new Q().setFromUnitVectors(from, to));
      joints.push([joint, q]);
      parent = parent.clone().multiply(q);
    }
  }
  return joints;
}

// Place the crease outside the guard, then bend around the trigger face.
// The pad approaches from the side. Its distance from the knuckle varies
// between a shallow pistol grip and the longer backstrap of a revolver.
function triggerPath(by, base, box, travel) {
  const y = (box.min.y + box.max.y) * 0.5 - 0.001;
  const z = box.max.z + 0.009 - travel;
  const first = new V(0.008, y - base.y, 0);
  first.z = Math.sqrt(Math.max(0, by.index_02_r.position.lengthSq() - first.lengthSq()));
  const joint = base.clone().add(first);
  const dz = z - joint.z;
  const second = new V(0, 0, MathUtils.clamp(dz * 0.72, -0.005, 0.021));
  second.x = Math.sqrt(Math.max(0, by.index_03_r.position.lengthSq() - second.lengthSq()));
  const end = joint.add(second);
  const last = new V(Math.max(0.01, -end.x), 0, z - end.z);
  return { index: [first.toArray(), second.toArray(), last.toArray()] };
}

export function sidearmHands(by) {
  function knuckle(name) {
    const joint = by[name + '_01_l'];
    const v = joint.position.clone();
    const meta = by[name + '_metacarpal_l'];
    return meta ? v.applyQuaternion(meta.userData.q0).add(meta.position) : v;
  }
  let index, local, fingers, straight, last, contact, pressed, pads, middle;
  function fitTrigger(gun, wrist, grip) {
    straight = shape(by, 'r', wrist, indexed);
    // A few pistol sockets were authored with two extended fingers.
    // Keep the index free and wrap the next finger below the guard.
    const base = wrist.clone();
    if (by.middle_metacarpal_r) base.multiply(by.middle_metacarpal_r.userData.q0);
    let along = 0;
    for (const joint of [by.middle_02_r, by.middle_03_r]) {
      const curl = grip.fingers[joint.parent.name];
      if (!curl) break;
      base.multiply(new Q().fromArray(curl));
      along += joint.position.clone().applyQuaternion(base).z;
    }
    middle =
      along > 0.062
        ? shape(by, 'r', wrist, {
            middle: [
              [32, -5, 31],
              [29, -1, -6],
              [7, 0, -21],
            ],
          })
        : [];
    contact = pressed = null;
    const trigger = gun.getObjectByName('trigger');
    if (trigger?.geometry) {
      const g = trigger.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const origin = by.index_01_r.getWorldPosition(new V()).applyMatrix4(gun.matrixWorld.clone().invert());
      const at = (travel) => shape(by, 'r', wrist, triggerPath(by, origin, g.boundingBox, travel));
      contact = at(0);
      pressed = at(TRIGGER_TRAVEL);
    }
    // Open the fingertips a few degrees to allow for glove thickness.
    // Cache the axes of the authored grip in each joint's parent space.
    pads = [];
    for (const [name, amount] of [
      ['thumb', 0.102],
      ['middle', -0.126],
      ['ring', -0.116],
      ['pinky', -0.066],
    ]) {
      const joint = by[name + (name === 'thumb' ? '_01_r' : '_02_r')];
      if (!joint) continue;
      const parent = wrist.clone();
      const meta = by[name + '_metacarpal_r'];
      if (meta) parent.multiply(meta.userData.q0);
      const curl = grip.fingers[joint.parent.name];
      if (curl) parent.multiply(new Q().fromArray(curl));
      const axis = new V(0, 1, 0).applyQuaternion(parent.invert());
      pads.push([joint, new Q().setFromAxisAngle(axis, amount)]);
    }
  }
  return {
    support(model, frame, length) {
      if (!local) {
        index = knuckle('index');
        local = palm(new V(-22, 25, 79), new V(-35, -32, 66)).multiply(palm(index, knuckle('pinky')).invert());
        fingers = shape(by, 'l', local, wrap);
      }
      // Seat the first knuckle just forward of the firing fingers.
      const offset = new V(...model.grip)
        .add(new V(0.044, 0.009, 0.049))
        .sub(index.clone().applyQuaternion(local))
        .applyQuaternion(frame);
      return { offset, q: frame.clone().multiply(local), length };
    },
    close(i, gun, grip, frame, q, engage, support = 1) {
      if (i) {
        for (const [joint, rotation] of fingers) joint.quaternion.slerp(rotation, support);
        return;
      }
      if (last !== gun) {
        fitTrigger(gun, frame.clone().invert().multiply(q), grip);
        last = gun.userData.ready ? gun : null;
      }
      for (const [joint, rotation] of middle) joint.quaternion.copy(rotation);
      for (const [joint, delta] of pads) joint.quaternion.premultiply(delta);
      for (const [n, [joint, rest]] of straight.entries()) {
        if (contact) joint.quaternion.slerpQuaternions(contact[n][1], pressed[n][1], gun.userData.squeeze ?? 0);
        joint.quaternion.slerp(rest, 1 - engage);
      }
    },
  };
}

// Intersect the sight ray with both arms' reach spheres, keeping a little
// bend for recoil. The shorter reach limits the entire pistol, so neither
// wrist has to slide on the grip when the other reaches full extension.
export function presentSidearm(anchor, frame, shoulder, targets, eye, height, ready, kick) {
  // Sight along the resting bore, then let recoil lift the muzzle.
  const steady = frame.clone().multiply(new Q().setFromAxisAngle(new V(1, 0, 0), kick));
  const ray = new V(0, 0, 1).applyQuaternion(steady);
  const line = eye.sub(new V(0, height, 0).applyQuaternion(steady));
  const [a, b] = targets.map(({ offset, length }, i) => {
    const d = line.clone().add(offset).sub(shoulder[i]);
    const z = d.dot(ray);
    return Math.sqrt(Math.max(0, (length * 0.983) ** 2 - d.lengthSq() + z * z)) - z;
  });
  const reach = (a + b - Math.hypot(a - b, 0.018)) * 0.5;
  anchor.lerp(line.addScaledVector(ray, reach - 0.23 * kick), ready);
}
