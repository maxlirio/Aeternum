import { fitBindShape } from './bind-shape.js';
import { Vector3, Quaternion, Matrix4, MathUtils } from 'three';

// Directions in the hand's own frame: across toward the index, forward
// along the palm, out through the pads. The three rows of a thumb pose
// describe the metacarpal, proximal phalanx and tip, respectively.
const thumbs = {
  rest: [[30, 88, 36], [7, 90, 43], [-14, 93, 32]],
  speak: [[40, 84, 35], [26, 89, 35], [10, 96, 26]],
  keys: [[48, 85, 23], [25, 95, 20], [3, 98, 18]],
  fist: [[18, 58, 80], [-36, 52, 76], [-93, 31, 24]],
  cup: [[21, -38, 90], [-14, 3, 99], [-24, 49, 84]],
  carton: [[18, -51, 84], [-9, -3, 99], [-21, 12, 97]],
  support: [[42, 76, 49], [11, 79, 57], [-22, 86, 46]],
  reachRail: [[70, 47, 54], [49, 43, 76], [22, 44, 86]],
  catchRail: [[70, 34, 64], [48, 25, 84], [20, 21, 94]],
  cradle: [[35, 63, 70], [-3, 64, 77], [-21, 61, 76]],
  cradleWide: [[26, 46, 85], [-18, 54, 82], [-31, 52, 79]],
};
// Cumulative flexion in each finger's own plane, from index to little
// finger. The index passes under the rail, the outer fingers cup its side.
const railCurl = {
  reachRail: [[9, 34, 46], [12, 37, 50], [15, 39, 52], [18, 42, 56]],
  catchRail: [[9, 34, 55], [11, 44, 69], [18, 54, 76], [22, 59, 80]],
  cradle: [[1, 45, 85], [23, 72, 111], [52, 82, 111], [56, 83, 108]],
  cradleWide: [[0, 43, 78], [25, 68, 100], [49, 76, 103], [51, 73, 98]],
};
// Cumulative flexion from the palm, increasing gently toward the little
// finger. Uncurl the last link too when a fist opens.
const curl = {
  rest: [11, 32, 44, 5],
  speak: [4, 13, 19, 3],
  keys: [1, 26, 40, 2],
  tap: [15, 40, 56, 2],
  fist: [77, 156, 222, 2],
  cup: [49, 82, 116, 1],
  carton: [28, 78, 94, 1],
};

function frame(forward, across) {
  const z = forward.clone().normalize(), y = across.clone().projectOnPlane(z).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z), y, z));
}

// Capture before the mixer runs. Compute local rotations once per hand
// and pose, including rigs whose fingers have extra metacarpal parents.
export function handPose(wrist) {
  const side = wrist.name.slice(-1);
  const digits = ['index', 'middle', 'ring', 'pinky', 'thumb'].map(name =>
    [1, 2, 3].map(i => wrist.getObjectByName(name + '_0' + i + '_' + side)));
  if (digits.flat().some(b => !b)) return null;
  const rest = digits.map(chain => chain.map(b => b.quaternion.clone()));
  const parents = digits.map(([base]) => base.parent === wrist ? new Quaternion() : base.parent.quaternion.clone());
  const knuckles = digits.map(([base]) => base.parent === wrist ? base.position.clone()
    : base.position.clone().applyQuaternion(base.parent.quaternion).add(base.parent.position));
  const forward = knuckles[1].clone().normalize();
  const across = knuckles[0].clone().sub(knuckles[3]).projectOnPlane(forward).normalize();
  const normal = across.clone().cross(forward).multiplyScalar(side === 'r' ? 1 : -1);
  const inverse = frame(forward, across).invert();
  const poses = new Map();
  function shape(name) {
    if (poses.has(name)) return poses.get(name);
    const [base, middle, tip, stagger] = curl[name] || curl.rest;
    const result = digits.map((chain, d) => {
      const parent = parents[d].clone();
      return chain.map((bone, j) => {
        const q = rest[d][j].clone();
        const link = chain[Math.min(j + 1, 2)].position.clone().normalize().applyQuaternion(q);
        const bend = MathUtils.degToRad(railCurl[name]?.[d]?.[j] ?? ([base, middle, tip][j] + stagger * d));
        const spread = name === 'speak' ? .055 : .018;
        const [x, y, z] = d === 4 ? thumbs[name === 'tap' ? 'keys' : name][j]
          : [(1.1 - d) * spread, Math.cos(bend), Math.sin(bend)];
        const to = across.clone().multiplyScalar(x).addScaledVector(forward, y).addScaledVector(normal, z)
          .normalize().applyQuaternion(parent.clone().invert());
        q.premultiply(new Quaternion().setFromUnitVectors(link, to));
        parent.multiply(q);
        return q;
      });
    });
    poses.set(name, result);
    return result;
  }
  const orientation = (direction, up) => frame(direction, up).multiply(inverse);
  const bones = digits.flat();
  const target = bones.map(() => new Quaternion());
  return {
    bones,
    forward,
    orientation,
    // Compare the thumb edge of this glove to the elbow plane after
    // taking out wrist bend. This also works with metacarpal parents.
    thumbAxis(rotation, axis) {
      const from = forward.clone().applyQuaternion(rotation);
      return across.clone().applyQuaternion(rotation).applyQuaternion(new Quaternion().setFromUnitVectors(from, axis));
    },
    tuckThumb(weight) {
      const target = shape('support')[4];
      digits[4].forEach((joint, i) => joint.quaternion.slerp(target[i], weight));
    },
    // Blend both the reach and the curl through the handoff. In
    // particular the thumb web must not snap open as the fingers leave.
    cup(hold, curl) {
      const open = shape('rest'),
        curved = shape('cup'),
        closed = shape('fist');
      digits.forEach((chain, d) =>
        chain.forEach((joint, j) => {
          joint.quaternion.slerpQuaternions(curved[d][j], closed[d][j], curl).slerp(open[d][j], 1 - hold);
        })
      );
    },
    // The weapon solver has already shaped these fingers for the exact
    // handle and trigger. Preserve that fit as the hand closes in sequence.
    approach(open, contact, axis) {
      if (contact >= 1) return;
      if (axis && open > 0) {
        // Use an open version of this particular grip. The thumb stays
        // on the far side while each fingertip rolls around the handle.
        const spread = 1 - MathUtils.smoothstep(contact, 0.04, 1);
        for (const [index, chain] of digits.entries()) {
          const thumb = index === 4;
          const local = axis.clone().applyQuaternion(parents[index].clone().invert());
          const lift = (thumb ? -0.37 : index === 0 ? 0.72 : 0.62) * spread;
          chain[0].quaternion.premultiply(new Quaternion().setFromAxisAngle(local, lift));
          for (let k = 1; k < 3; k++) chain[k].quaternion.slerp(rest[index][k], (thumb ? 0.17 : 0.35) * spread);
        }
        if (open >= 1) return;
        bones.forEach((b, i) => target[i].copy(b.quaternion));
        this.pose('rest');
        bones.forEach((b, i) => b.quaternion.slerp(target[i], open));
        return;
      }
      if (contact > 0) bones.forEach((b, i) => target[i].copy(b.quaternion));
      this.pose('rest', 'cup', open);
      if (contact <= 0) return;
      const lag = [0.12, 0, 0.04, 0.08, 0.16];
      bones.forEach((b, i) => {
        const delay = lag[Math.floor(i / 3)] + 0.04 * (i % 3);
        b.quaternion.slerp(target[i], MathUtils.smoothstep(contact, delay, 1));
      });
    },
    orient(direction, up) {
      wrist.quaternion
        .copy(wrist.parent.getWorldQuaternion(new Quaternion()).invert())
        .multiply(orientation(direction, up));
    },
    pose(name, toward, amount = 0) {
      const start = shape(name),
        end = toward && shape(toward);
      for (let i = 0; i < digits.length; i++) {
        const t = typeof amount === 'function' ? amount(i) : amount;
        for (let j = 0; j < 3; j++) {
          const q = digits[i][j].quaternion.copy(start[i][j]);
          if (end && t > 0) q.slerp(end[i][j], t);
        }
      }
    },
  };
}

// The same raised ridge at the first knuckle is in both the bare hand
// and glove exports. Round it toward the web in the original wrist frame.
// The pad, fingertips and sockets retain the authored grip positions.
const contoured = new WeakMap();
export function fitThumbs(mesh) {
  if (!mesh.isSkinnedMesh || !/^(Body|Gloves)/.test(mesh.name)) return;
  if (contoured.has(mesh.geometry)) {
    mesh.geometry = contoured.get(mesh.geometry);
    return;
  }
  const sk = mesh.skeleton;
  const palms = [];
  for (const side of ['l', 'r']) {
    const joint = name => {
      const index = sk.bones.findIndex(b => b.name === name + '_' + side);
      if (index < 0) return null;
      return new Vector3().setFromMatrixPosition(sk.boneInverses[index].clone().invert());
    };
    const wrist = joint('hand'), middle = joint('middle_01'), index = joint('index_01'), pinky = joint('pinky_01');
    if (!wrist || !middle || !index || !pinky) continue;
    const forward = middle.sub(wrist).normalize();
    const across = index.sub(pinky).projectOnPlane(forward).normalize();
    palms.push({ wrist, forward, across });
  }
  const offset = new Vector3(), smooth = MathUtils.smoothstep;
  fitBindShape(mesh, contoured, mesh.bindMatrix, (p, q) => {
    q.copy(p);
    for (const { wrist, forward, across } of palms) {
      if (p.distanceToSquared(wrist) > .14 ** 2) continue;
      offset.subVectors(p, wrist);
      const x = offset.dot(across), y = offset.dot(forward);
      const k = smooth(x, .026, .082) * smooth(y, .009, .042) * (1 - smooth(y, .045, .099));
      if (!k) return false;
      q.addScaledVector(across, -.011 * k).addScaledVector(forward, .008 * k);
      return true;
    }
    return false;
  });
}

// Some stored grips fold almost the entire turn at the first knuckle.
// Share that bend with the base and tip in the plane of the authored
// grip, leaving the wrist, trigger finger and contact sockets untouched.
export function softenGrip(grip, side, bones) {
  if (!grip?.fingers) return grip;
  const names = [1, 2, 3].map(i => 'thumb_0' + i + '_' + side);
  if (!names.every(n => bones[n] && grip.fingers[n])) return grip;
  const [q0, q1, q2] = names.map(n => new Quaternion().fromArray(grip.fingers[n]).normalize());
  const a = bones[names[1]].position.clone().normalize();
  const b = bones[names[2]].position.clone().normalize().applyQuaternion(q1);
  const excess = a.angleTo(b) - MathUtils.degToRad(52);
  if (excess <= 0) return grip;
  const axis = a.cross(b).normalize();
  const turn = k => new Quaternion().setFromAxisAngle(axis, k * excess);
  const tip = q1.clone().invert().multiply(turn(0.50)).multiply(q1);
  q0.multiply(turn(0.50));
  q1.premultiply(turn(-1));
  q2.premultiply(tip);
  const fingers = { ...grip.fingers };
  [q0, q1, q2].forEach((q, i) => { fingers[names[i]] = q.toArray(); });
  return { ...grip, fingers };
}
