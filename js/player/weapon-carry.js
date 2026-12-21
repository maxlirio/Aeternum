// Mounts stay on the skeleton. During a transfer the visible model follows
// a grip-space path between that moving mount and the current combat pose.
import {
  Vector3 as V,
  Quaternion as Q,
  Euler,
  Matrix4,
  Group,
  BoxGeometry,
  MeshStandardMaterial,
  InstancedMesh,
  Color,
  MathUtils,
} from 'three';
import { MOUNTS } from '../game/service.js';
import { ARMS, ARMS_BY_MODEL } from '../gen/weapons.js';
import { armObject } from '../render/weapons.js';
import { solveLimb } from './limbik.js';

const P = (b) => b.getWorldPosition(new V());
const R = (b) => b.getWorldQuaternion(new Q());
const ease = (x, a, b) => MathUtils.smootherstep(x, a, b);
const turn = (x, y, z) => new Q().setFromEuler(new Euler(x, y, z, 'YXZ'));

const box = new BoxGeometry(1, 1, 1);
const shell = new MeshStandardMaterial({ roughness: 0.52, metalness: 0.42 });
const web = 0x262c32,
  frame = 0x43505a,
  edge = 0x89959b,
  lock = 0xdf9945;

// One draw call per carrier including the bands, open mouth and release catch.
// All dimensions are in the weapon frame, measured from the grip.
function hardware(model, back, left, ranged) {
  const parts = [];
  const plate = (color, x, y, z, w, h, d) => parts.push([color, x, y, z, w, h, d]);
  const length = model.hi[2] - model.grip[2];
  if (back) {
    const center = Math.min(0.29, length * 0.44);
    plate(web, -0.067, 0, center, 0.064, 0.105, 0.44);
    plate(frame, -0.089, 0, center, 0.078, 0.164, 0.242);
    for (const y of [-0.067, 0.067]) plate(edge, -0.046, y, center, 0.018, 0.012, 0.207);
    plate(frame, -0.043, 0, center, 0.018, 0.058, 0.425);
    for (const z of [center - 0.15, center + 0.15]) {
      plate(edge, -0.034, 0, z, 0.016, 0.126, 0.052);
      for (const side of [-1, 1]) plate(web, -0.012, side * 0.059, z, 0.048, 0.018, 0.055);
      plate(lock, 0.014, -0.059, z, 0.008, 0.015, 0.027);
    }
  } else {
    const side = left ? 1 : -1;
    const depth = ranged ? Math.min(0.176, length - 0.038) : length - 0.053;
    const width = ranged ? 0.058 : 0.043;
    const mid = ranged ? 0.057 : 0;
    const z = 0.061 + depth / 2;
    // Wrap two bands from the outside plate around the leg.
    for (const at of [0.062, 0.181]) {
      const cx = -side * 0.157;
      for (const i of [-1, 1]) {
        plate(web, cx, i * 0.095, at, 0.168, 0.014, 0.034);
        plate(web, cx + i * 0.085, 0, at, 0.014, 0.185, 0.034);
      }
      plate(frame, -side * 0.063, 0.024, at, 0.055, 0.092, 0.041);
    }
    plate(web, -side * 0.043, 0.022, 0.116, 0.018, 0.132, 0.228);
    for (const s of [-1, 1]) {
      plate(web, s * 0.035, mid, z, 0.012, width * 2, depth);
      plate(frame, 0, mid + width * s, z, 0.08, 0.012, depth);
    }
    plate(frame, side * 0.043, mid, z, 0.01, width * 1.52, depth * 0.78);
    for (const y of [-0.68, 0.68]) plate(web, side * 0.048, mid + width * y, z, 0.008, 0.008, depth * 0.74);
    for (const n of [-1, 0, 1])
      plate(web, side * 0.05, mid, z + depth * (0.12 + n * 0.09), 0.008, width * 0.84, 0.006);
    plate(edge, side * 0.05, mid, 0.076, 0.007, width * 1.7, 0.019);
    plate(lock, side * 0.055, mid + 0.016, 0.076, 0.005, 0.019, 0.012);
    if (!ranged) plate(web, 0, mid, z + depth * 0.5, 0.08, 0.094, 0.013);
  }
  const mesh = new InstancedMesh(box, shell, parts.length);
  const mat = new Matrix4(),
    color = new Color();
  parts.forEach(([c, x, y, z, w, h, d], i) => {
    mesh.setMatrixAt(i, mat.makeScale(w, h, d).setPosition(x, y, z));
    mesh.setColorAt(i, color.setHex(c));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function mount(root, by, planet, id, index, sling) {
  const back = index === 0,
    left = index === 2;
  const arm = ARMS[id],
    model = ARMS_BY_MODEL[arm.adv];
  const bone = back ? by.spine_03 : left ? by.thigh_l : by.thigh_r;
  const carrier = new Group(),
    gun = armObject(planet, id);
  const clip = hardware(model, back, left, arm.ranged);
  const grip = new V(...model.grip);
  // Turn broad hammer heads and crossguards flat against the rail.
  const flat = back && !arm.ranged && model.hi[0] - model.lo[0] > model.hi[1] - model.lo[1];
  const roll = flat ? turn(0, 0, Math.PI / 2) : new Q();
  carrier.name = 'mount_' + index;
  gun.name = 'carried_' + id;
  bone.add(carrier);
  carrier.add(clip, gun);
  gun.quaternion.copy(roll);
  gun.position.copy(grip).applyQuaternion(roll).negate();
  if (back) {
    const angle = arm.form === 'lance' ? 0.8 : 0.64;
    // Local +X points away from the suit, +Z follows the weapon.
    const x = new V(0, 0, -1),
      z = new V(Math.sin(angle), -Math.cos(angle), 0);
    carrier.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z));
    carrier.position.set(-0.198, 0.12, -0.355);
  }
  const knee = left ? by.calf_l : by.calf_r;
  let fitted;
  function align() {
    if (back) {
      // Seat the rail against the outermost worn layer. Refit only after
      // changing outfits, not every time a breathing clip moves the spine.
      const suit = root.userData.outfit?.on || root;
      if (fitted !== suit && gun.userData.ready) {
        root.updateMatrixWorld(true);
        const backAxis = new V(0, 0, -1).applyQuaternion(R(bone));
        const origin = P(carrier);
        sling(gun, R(carrier).multiply(roll), origin, backAxis);
        carrier.position.z = Math.min(-0.193, bone.worldToLocal(origin).z - 0.023);
        fitted = suit;
      }
      return;
    }
    const z = knee.position.clone().normalize();
    const x = P(by.thigh_l).sub(P(by.thigh_r)).applyQuaternion(R(bone).invert()).projectOnPlane(z).normalize();
    const y = z.clone().cross(x);
    carrier.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
    carrier.position
      .copy(x)
      .multiplyScalar(left ? 0.157 : -0.157)
      .addScaledVector(z, 0.036)
      .addScaledVector(y, 0.016);
  }
  return {
    id,
    back,
    left,
    carrier,
    gun,
    grip,
    roll,
    depth: model.hi[2] - grip.z - 0.035,
    align,
    dispose() {
      carrier.removeFromParent();
      clip.dispose();
    },
  };
}

// Solve the wrist, including the offset between the palm and the socket.
// Preserve the fitted pose exactly as the animation finishes.
function reach(by, side, target, orientation, pole, weight) {
  if (weight <= 0) return;
  const arm = by['upperarm_' + side],
    elbow = by['lowerarm_' + side],
    wrist = by['hand_' + side];
  const start = [arm, elbow, wrist].map((b) => b.quaternion.clone());
  solveLimb(arm, elbow, wrist, target, pole);
  wrist.quaternion.copy(R(elbow).invert().multiply(orientation));
  [arm, elbow, wrist].forEach((b, i) => b.quaternion.slerp(start[i], 1 - weight));
  arm.updateMatrixWorld(true);
}

function transfer(root, by, hands, slot, source, t) {
  const { back, left, grip, carrier, gun } = slot;
  const base = R(root);
  const rel = (x, y, z) => new V(x, y, z).applyQuaternion(base);
  const shoulder = P(by.upperarm_r),
    other = P(by.upperarm_l);
  const center = shoulder.clone().lerp(other, 0.5);
  const ready = source.localToWorld(grip.clone()),
    end = R(source);
  const from = P(carrier),
    start = R(carrier).multiply(slot.roll);
  const grasp = ease(t, 0, 0.22);
  const out = ease(t, 0.21, 0.49),
    across = ease(t, 0.46, 0.77),
    finish = ease(t, 0.68, 1);
  const at = from.clone(),
    rotation = start.clone();
  if (back) {
    // Unclip sideways first. Keep the muzzle behind the shoulder until
    // the stock clears the helmet, then swing the barrel out in front.
    const raised = shoulder.clone().add(rel(-0.255, 0.125, -0.16));
    const outside = shoulder.clone().add(rel(-0.29, -0.055, 0.275));
    // Release the grips from behind the shoulder along the normal of
    // the cradle. The rest of the swing travels around the outside.
    at.add(new V(0.071 * ease(t, 0.21, 0.32), 0, 0).applyQuaternion(R(carrier)));
    at.lerp(raised, out).lerp(outside, across).lerp(ready, finish);
    rotation
      .slerp(base.clone().multiply(turn(1.57, 0, 0)), out)
      .slerp(base.clone().multiply(turn(0.95, 0, 0)), across)
      .slerp(end, finish);
  } else {
    // Draw along the sheath axis before turning the barrel or cutting edge.
    const lift = from.clone().add(new V(0, 0, -Math.max(0.195, slot.depth)).applyQuaternion(start));
    const meet = center.clone().add(rel(left ? 0.06 : -0.235, -0.275, 0.335));
    at.lerp(lift, out).lerp(meet, across).lerp(ready, finish);
    rotation.slerp(base.clone().multiply(turn(0.81, 0, 0)), across).slerp(end, finish);
  }
  const local = R(carrier).invert();
  gun.quaternion.copy(local).multiply(rotation);
  gun.position.copy(at).sub(from).applyQuaternion(local).sub(grip.clone().applyQuaternion(gun.quaternion));

  // Recover the exact gun-to-wrist transform from the fitted combat pose.
  const inverse = end.clone().invert();
  const offset = P(by.hand_r).sub(ready).applyQuaternion(inverse);
  const handQ = inverse.multiply(R(by.hand_r));
  const right = at.clone().add(offset.applyQuaternion(rotation));
  const wrist = rotation.clone().multiply(handQ);
  const pole = shoulder.clone().add(rel(-0.41, back ? 0.12 - 0.52 * across : -0.32, -0.18));
  const rest = shoulder.clone().add(rel(-0.133, -0.505, 0.107));
  if (left) {
    // The left hand lifts a left-side item into reach. The right hand
    // receives it in front of the torso instead of reaching through a leg.
    const take = ease(t, 0.44, 0.7);
    right.lerp(rest, 1 - take);
    wrist.slerp(R(by.lowerarm_r).multiply(by.hand_r.userData.q0), 1 - take);
    if (t < 0.64) hands[0]?.pose('rest', 'cup', take);
  } else {
    right.lerp(rest, 1 - grasp);
    wrist.slerp(R(by.lowerarm_r).multiply(by.hand_r.userData.q0), 1 - grasp);
    if (t < 0.19) hands[0]?.pose('rest', 'cup', grasp);
  }
  reach(by, 'r', right, wrist, pole, 1 - ease(t, 0.82, 1));
  const hold = left ? grasp * (1 - ease(t, 0.66, 0.86)) : 0;
  const support = other.clone().add(rel(0.135, -0.52, 0.135));
  const normal = R(by.lowerarm_l).multiply(by.hand_l.userData.q0);
  if (left) {
    support.lerp(at.clone().add(new V(0.026, 0.009, -0.085).applyQuaternion(rotation)), hold);
    const contact = rotation.clone().multiply(new Q(handQ.x, -handQ.y, -handQ.z, handQ.w));
    normal.slerp(contact, hold);
  }
  reach(by, 'l', support, normal, other.clone().add(rel(0.26, -0.34, -0.15)), 1 - finish);
  if (t < 0.75) hands[1]?.pose('rest', 'cup', hold);
}

export function weaponCarry(root, by, hands, held, equip, sling) {
  const rack = [null, null, null];
  let active = null,
    desired = null,
    action = null;
  const find = (id) => rack.find((slot) => slot && slot.id === id);
  function reset(slot) {
    if (!slot) return;
    slot.gun.position.copy(slot.grip).applyQuaternion(slot.roll).negate();
    slot.gun.quaternion.copy(slot.roll);
  }
  function instant(id) {
    reset(action?.slot);
    action = null;
    active = desired = id;
    equip(id);
    held.visible = !!id;
    for (const slot of rack) if (slot) slot.gun.visible = slot.id !== id;
  }
  function begin() {
    if (action || active === desired) return;
    const drawing = !active,
      id = active || desired,
      slot = find(id);
    if (!slot) {
      // A LIFE inventory swap or confiscation can remove a mount mid-cycle.
      if (active) {
        active = null;
        equip(null);
        begin();
      } else instant(desired);
      return;
    }
    if (drawing) {
      active = id;
      equip(id);
    }
    action = { slot, drawing, age: 0, duration: slot.back ? 0.89 : slot.left ? 0.76 : 0.53 };
  }
  return {
    load(planet, loadout, inventory) {
      if (!planet) return;
      for (let i = 0; i < 3; i++) {
        const item = loadout?.[MOUNTS[i]];
        const id = item && ARMS[item]?.adv && (!inventory || inventory.some((q) => q.id === item)) ? item : null;
        if ((rack[i]?.id ?? null) === id) continue;
        if (action && action.slot === rack[i]) instant(null);
        rack[i]?.dispose();
        rack[i] = id ? mount(root, by, planet, id, i, sling) : null;
      }
    },
    request(id) {
      desired = id;
      if (action && action.drawing !== (desired === active)) {
        // Reverse the same curve without jumping back to either endpoint.
        action.drawing = !action.drawing;
        action.age = action.duration - action.age;
      }
      begin();
    },
    handling() {
      return action ? (action.drawing ? 'Drawing ' : 'Stowing ') + ARMS[active].name : '';
    },
    instant,
    align() {
      for (const slot of rack) slot?.align();
    },
    ready(id) {
      return !action && active === id && (!id || !!held.children[0]?.userData.ready);
    },
    update(dt) {
      for (const slot of rack)
        if (slot) {
          slot.align();
          slot.gun.visible = slot.id !== active || action?.slot === slot;
        }
      if (!action) return;
      const { slot, drawing, duration } = action;
      held.visible = false;
      if (!slot.gun.userData.ready || !held.children[0]?.userData.ready) {
        // Never strand the player in a failed or interrupted model load.
        action.wait = (action.wait || 0) + dt;
        if (action.wait > 2 || slot.gun.userData.failed) instant(desired);
        return;
      }
      action.age += dt;
      const progress = Math.min(1, action.age / duration);
      transfer(root, by, hands, slot, held.children[0], drawing ? progress : 1 - progress);
      if (progress < 1) return;
      reset(slot);
      action = null;
      if (!drawing) {
        active = null;
        equip(null);
      }
      slot.gun.visible = !drawing;
      held.visible = drawing;
      begin();
    },
  };
}
