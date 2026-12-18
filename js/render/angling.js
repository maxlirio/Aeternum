import * as T from 'three';
import { buildRig } from '../player/avatar.js';

const V = (...a) => new T.Vector3(...a);
const down = V(0, -1, 0);
const smooth = (a, b, t) => T.MathUtils.smoothstep(t, a, b);

// Both hands meet a common grip. Solve each arm toward it with the elbows
// tucked back on the windup and out on the pull, without changing limb length.
function arm(A, target, side) {
  const delta = target.clone().sub(A.upper.position),
    l = delta.length();
  const dir = delta.normalize(),
    pole = V(0.48 * side, -1, -0.48);
  pole.addScaledVector(dir, -dir.dot(pole)).normalize();
  const a = -A.lower.position.y,
    b = -A.tip.position.y;
  const h = Math.min(a, (a * a - b * b + l * l) / (2 * l));
  const upper = dir.multiplyScalar(h).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - h * h)));
  const lower = target.clone().sub(A.upper.position).sub(upper);
  A.upper.quaternion.setFromUnitVectors(down, upper.normalize());
  A.lower.quaternion
    .copy(A.upper.quaternion)
    .invert()
    .multiply(new T.Quaternion().setFromUnitVectors(down, lower.normalize()));
}
const mat = (color) => new T.MeshStandardMaterial({ color, roughness: 0.64 });
function part(parent, g, m, x, y, z) {
  const obj = new T.Mesh(g, m);
  obj.position.set(x, y, z);
  obj.castShadow = true;
  parent.add(obj);
  return obj;
}
function segment(parent, m, r, length, z) {
  return part(parent, new T.CylinderGeometry(r * 0.77, r, length, 8).rotateX(Math.PI / 2), m, 0, 0, z);
}
export function angler(seed, water = -1.05) {
  const skin = mat([0x8b5436, 0xd69765, 0xad7153, 0xe4ad87][seed % 4]);
  const orange = mat(seed % 3 === 1 ? 0xedb432 : 0xe45824),
    black = mat(0x192638),
    metal = mat(0x9ca9a4);
  const r = buildRig({ skin, suit: mat(seed % 2 ? 0x264658 : 0x556560), pad: black, accent: orange, hair: black });
  const { root, torso } = r;
  for (const side of [-1, 1]) {
    part(torso, new T.BoxGeometry(0.088, 0.31, 0.262), orange, 0.104 * side, 0.382, 0.008);
    part(torso, new T.BoxGeometry(0.091, 0.042, 0.265), metal, 0.104 * side, 0.415, 0.009);
    part(torso, new T.SphereGeometry(0.031, 10, 7), black, side * 0.042, 0.728, 0.087).scale.set(1.3, 0.69, 0.49);
  }
  part(torso, new T.CylinderGeometry(0.102, 0.111, 0.083, 18), orange, 0, 0.804, -0.006);
  part(torso, new T.CylinderGeometry(0.129, 0.129, 0.015, 18), black, 0, 0.767, 0.04);
  part(torso, new T.SphereGeometry(0.019, 8, 7), skin, 0, 0.695, 0.1);
  const grip = new T.Group();
  torso.add(grip);
  segment(grip, black, 0.027, 0.56, -0.04);
  const reel = part(
    grip,
    new T.CylinderGeometry(0.065, 0.065, 0.065, 14).rotateZ(Math.PI / 2),
    metal,
    0.022,
    -0.069,
    0.026,
  );
  const pole = new T.Group();
  grip.add(pole);
  segment(pole, black, 0.016, 1.56, 1);
  const tip = new T.Group();
  tip.position.z = 1.78;
  pole.add(tip);
  segment(tip, orange, 0.012, 1.2, 0.6);
  const lineGeometry = new T.BufferGeometry().setFromPoints(Array.from({ length: 13 }, () => V()));
  const line = new T.Line(
    lineGeometry,
    new T.LineBasicMaterial({ color: 0xb7d3cd, opacity: 0.77, transparent: true }),
  );
  root.add(line);
  line.frustumCulled = false;
  const float = part(root, new T.SphereGeometry(0.049, 8, 6), orange, 0, 0, 0);
  const catchFish = part(root, new T.SphereGeometry(0.098, 12, 9), metal, 0, 0, 0);
  catchFish.scale.set(0.57, 1.86, 0.83);
  const fin = part(catchFish, new T.ConeGeometry(0.106, 0.111, 5), black, 0, -0.107, 0);
  const phase = seed * 0.372,
    period = 10 + (seed % 4);
  function update(t, wave = 0) {
    const a = ((t + phase) % period) / period;
    const cast = smooth(0.087, 0.142, a),
      lift = smooth(0.69, 0.81, a),
      reset = smooth(0.91, 1, a);
    const tension = smooth(0.63, 0.7, a) * (1 - reset);
    const crank = Math.sin(19 * t + phase) * tension;
    const pitch =
      0.62 +
      1.21 * smooth(0.01, 0.087, a) -
      1.63 * cast +
      0.93 * lift -
      0.51 * reset +
      0.042 * Math.sin(3 * t + phase);
    torso.rotation.x = 0.078 - 0.12 * Math.sin(pitch) + 0.045 * crank;
    r.legL.upper.rotation.z = 0.085;
    r.legR.upper.rotation.z = -0.085;
    grip.position.set(-0.035, 0.286 + 0.128 * Math.sin(pitch), 0.401 + 0.027 * crank);
    grip.rotation.x = -pitch;
    tip.rotation.x = 0.08 + 0.29 * tension + 0.125 * crank;
    const hand = (x, y, z) => V(x, y, z).applyQuaternion(grip.quaternion).add(grip.position);
    arm(r.armR, hand(-0.022, 0, -0.105), -1);
    arm(r.armL, hand(0.052, -0.035, 0.075), 1);
    reel.rotation.x = t * 5;
    const start = V(0, 0, 1.2);
    for (const obj of [tip, pole, grip, torso, r.hips]) {
      obj.updateMatrix();
      start.applyMatrix4(obj.matrix);
    }
    const flight = smooth(0.108, 0.211, a),
      draw = smooth(0.685, 0.824, a);
    const slack = flight * (1 - draw),
      arc = Math.sin(Math.PI * flight);
    const end = float.position.set(
      0.13 * Math.sin(2 * t),
      0.85 + (water + wave - 0.85) * slack + 1.42 * arc + 0.027 * Math.sin(4 * t),
      1.39 + slack * 4.9,
    );
    end.y += 0.33 * lift * (1 - reset);
    catchFish.visible = a > 0.784 && a < 0.93;
    catchFish.position.copy(end);
    catchFish.position.y -= 0.16;
    catchFish.rotation.z = 0.54 * Math.sin(t * 21);
    const attr = lineGeometry.attributes.position;
    for (let k = 0; k <= 12; k++) {
      const f = k / 12,
        q = start.clone().lerp(end, f);
      attr.setXYZ(k, q.x, q.y - Math.sin(Math.PI * f) * (0.14 + 0.29 * arc), q.z);
    }
    attr.needsUpdate = true;
  }
  return { root, update };
}
