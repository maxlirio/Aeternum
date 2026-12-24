import { forwardPickup, pickupStation } from './support-grip.js';
import { Vector3 as V, Quaternion as Q, Matrix4, MathUtils } from 'three';
import { gripOf } from '../render/weapons.js';
import { softenGrip } from './hand-pose.js';
import { FOREARM_ROLL } from './grasp.js';
import { solveLimb, orientWrist } from './limbik.js';
import { shoulderDraw, windUp } from './shoulder-draw.js';

const pos = (b) => b.getWorldPosition(new V());
const rot = (b) => b.getWorldQuaternion(new Q());
const ease = MathUtils.smoothstep;
const z = new V(0, 0, 1);
// Pivot of the swing along each receiver, in metres from the model origin.
// A grip can slide with the shoulder without pulling the rifle into the helmet.
const pivotZ = {
  m_caldera_longbow: 0.146,
  m_tern_sentinel: 0.142,
  m_caldera_bullpup: 0.129,
  m_ilmari_arctic: 0.149,
  m_voss_anti_materiel: 0.163,
};

// Use the sword's right-hand socket as a cylindrical grip. The barrel
// points opposite the blade, so only the grasp frame needs reversing.
// Missing grip data leaves the ordinary long-gun draw available.
export function barrelHold(by, model, supportHand) {
  const short = forwardPickup(model);
  if (!supportHand || (!short && (model.family !== 'marksman' || !model.grip2))) return null;
  const grip = softenGrip(gripOf('b_greatsword', 'r'), 'r', by);
  if (!grip?.fingers) return null;
  const inv = new Q().fromArray(grip.q).normalize().invert();
  const socket = by.socket_hand_r;
  const hand = inv.clone().multiply(socket.quaternion.clone().invert());
  const offset = new V(...grip.p).negate().applyQuaternion(inv).sub(socket.position.clone().applyQuaternion(hand));
  offset.z = 0;
  const wide = model.id === 'm_tern_sentinel';
  const seat = new V(...model.muzzle);
  if (short) seat.z = pickupStation(model);
  else seat.z -= wide ? .082 : .056;
  const keys = Object.entries(grip.fingers).map(([name, q]) => [by[name], new Q().fromArray(q)]);

  // Thumb toward the stock as the upright fore-end comes down.
  const catchRotation = supportHand.orientation(new V(0, 0.73, -0.69), new V(0, -0.69, -0.73));
  const reach = short ? Math.min(seat.z - .119, (model.grip2?.[2] ?? .2) + .026) : model.grip2[2] + 0.08;
  const pivot = short ? reach - .088 : pivotZ[model.id] ?? 0.15;
  return { hand, offset, seat, wide, short, keys, reverse: new Q(1, 0, 0, 0), reach, pivot, catchRotation };
}

// The support hand has to carry the full weight while the right hand
// moves from the trigger to the muzzle. Cache the glove indices by suit.
const pads = new WeakMap();
function supportContact(root, gun, barrel, frame, origin) {
  const suit = root.userData.outfit?.on || root;
  let sample = pads.get(root);
  if (sample?.suit !== suit) {
    const meshes = [];
    root.traverseVisible((mesh) => {
      if (!mesh.isSkinnedMesh) return;
      const skin = mesh.geometry.attributes.skinIndex;
      const digits = mesh.skeleton.bones.map((b) => /^(index|middle|ring|pinky)_0[123]_l$/.test(b.name));
      const ids = [];
      for (let i = 0; i < skin.count; i++) if (digits[skin.getX(i)]) ids.push(i);
      if (ids.length) meshes.push({ mesh, ids });
    });
    sample = { suit, meshes };
    pads.set(root, sample);
  }
  if (!barrel.rails) {
    gun.updateWorldMatrix(true, true);
    const inverse = gun.matrixWorld.clone().invert();
    barrel.rails = [];
    const surfaces = barrel.short
      ? /^(handguard|barrel|barrel_shroud|pump_handguard|foregrip|receiver|mag_tube|coil_core|rail_bottom|rail_teeth_bottom)$/
      : /^(handguard|rail_bottom|rail_teeth_bottom)$/;
    gun.traverse((part) => {
      if (!part.isMesh || !surfaces.test(part.name)) return;
      if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
      const box = part.geometry.boundingBox
        .clone()
        .applyMatrix4(new Matrix4().multiplyMatrices(inverse, part.matrixWorld));
      // The support fingers roll over a 12 mm radius on the top of the
      // handguard. Its bounding box alone can report contact in midair.
      barrel.rails.push({ box, radius: part.name === 'handguard' ? 0.012 : 0 });
    });
  }
  const inv = frame.clone().invert(),
    p = new V(),
    shift = new V();
  let closest = Infinity;
  for (const { mesh, ids } of sample.meshes) {
    for (const i of ids) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).sub(origin).applyQuaternion(inv);
      for (const {
        box: { min, max },
        radius,
      } of barrel.rails) {
        if (p.z < min.z || p.z > max.z) continue;
        const r = p.y > max.y - radius ? radius : 0;
        let x = MathUtils.clamp(p.x, min.x + r, max.x - r) - p.x;
        let y = MathUtils.clamp(p.y, min.y, max.y - r) - p.y;
        if (r) {
          // Allow for the rounded lip while leaving space for the glove.
          const scale = Math.max(0, 1 - (r + 0.002) / (Math.hypot(x, y) || 1e-9));
          x *= scale;
          y *= scale;
        }
        const d = x * x + y * y;
        if (d < closest) {
          closest = d;
          shift.set(x, y, 0);
        }
      }
    }
  }
  // The glove compresses slightly at the bevel on the underside.
  if (closest > 0 && Number.isFinite(closest)) shift.setLength(Math.min(barrel.short ? .065 : .046, Math.sqrt(closest) + 0.0026));
  else shift.set(0, 0, 0);
  return shift.applyQuaternion(frame);
}

export function marksmanDraw(root, by, hands, slot, source, t, stowing) {
  // Match the greatsword's reach in real time. The extra time in the
  // rifle draw is for the handoff, after the stock has cleared the head.
  const swordTime = t * 1.29;
  windUp(by, Math.min(swordTime, 1), false);
  const { carrier, gun, barrel } = slot;
  const chest = rot(by.spine_03);
  const rel = (x, y, z) => new V(x, y, z).applyQuaternion(chest);
  const r = by.hand_r,
    l = by.hand_l,
    er = by.lowerarm_r,
    el = by.lowerarm_l;
  const finalR = pos(r),
    finalL = pos(l),
    finalEr = pos(er),
    finalEl = pos(el);
  const upperQ = by.upperarm_r.quaternion.clone();
  const readyR = rot(r),
    readyL = rot(l),
    end = rot(source),
    dock = rot(carrier);
  const toWrist = finalL.clone().sub(pos(source)).applyQuaternion(end.clone().invert());
  const u = Math.min(0.845, swordTime);
  const { direction, pickup, mounted } = shoulderDraw(by, hands, slot, source, u, stowing);
  // Roll the receiver around the barrel without moving the grasp point.
  // Keep the scope upright as the stock swings over the shoulder.
  const x = rel(0, 0, -1)
    .lerp(rel(1, 0, -0.12), ease(u, 0.38, 0.575))
    .lerp(rel(0.89, 0.35, -0.32), ease(u, 0.61, 0.801))
    .projectOnPlane(direction)
    .normalize();
  const frame = new Q().setFromRotationMatrix(new Matrix4().makeBasis(x, direction.clone().cross(x), direction));
  const origin = pickup.sub(barrel.seat.clone().applyQuaternion(frame));
  // Meet the left hand farther forward on the rail. Once closed, that
  // hand carries the rifle and slides back to its fitted support socket.
  const move = ease(t, 0.705, 0.934);
  const slide = (barrel.short ? 0 : barrel.wide ? 0.133 : 0.141) * (1 - move);
  toWrist.z += slide;
  toWrist.y -= (barrel.wide ? 0.016 : 0.018) * (1 - move);
  if (barrel.wide)
    toWrist.x -= 0.005 * (1 - ease(t, 0.764, 0.819)) + 0.004 * ease(t, 0.8, 0.85) * (1 - ease(t, 0.92, 0.96));
  const pivot = toWrist.clone();
  pivot.z = barrel.pivot + slide;
  const seat = finalL.clone().addScaledVector(z.clone().applyQuaternion(end), pivot.z - toWrist.z);
  const support = origin.clone().add(pivot.clone().applyQuaternion(frame)).lerp(seat, move);
  frame.slerp(end, move);
  const gunOrigin = support.sub(pivot.applyQuaternion(frame));
  if (!mounted) {
    gun.position.copy(carrier.worldToLocal(gunOrigin.clone()));
    gun.quaternion.copy(dock.invert()).multiply(frame);
  }

  // Keep the support arm independent of the muzzle trajectory. Reach
  // from below, catch the side of the fore-end, then roll underneath.
  const other = pos(by.upperarm_l);
  const brace = ease(t, 0.1, 0.45);
  const wait = other.clone().add(rel(0.195 - 0.171 * brace, -0.44 + 0.26 * brace, 0.205 + 0.095 * brace));
  const meet = ease(t, 0.53, 0.679);
  // Keep the support palm seated as the firing hand leaves the grip.
  const roll = barrel.short ? ease(t, .681, .931) : MathUtils.lerp(ease(t, 0.72, 0.925), 1, stowing * ease(t, 0.8, 0.892));
  const wrist = new V(barrel.short ? .063 : .051, -0.029, barrel.reach).lerp(toWrist, roll);
  // Approach outside the bipod, then trace the bottom edge of the
  // handguard with the fingers before closing the final cradle.
  wrist.x += 0.115 * (1 - ease(t, 0.584, 0.68));
  const clear = barrel.short ? .31 * 4 * roll * (1 - roll) : ease(t, 0.724, 0.82) * (1 - ease(t, 0.86, 0.953));
  wrist.y -= (barrel.wide ? 0.127 : 0.117) * clear;
  if (!barrel.short) wrist.y += (barrel.wide ? 0.018 : 0.026) * ease(t, 0.828, 0.864) * (1 - ease(t, 0.866, 0.901));
  wrist.x += (barrel.short ? .014 : .035) * ease(t, 0.723, 0.78) * (1 - ease(t, 0.796, 0.833));
  if (barrel.wide) wrist.x -= 0.005 * ease(t, 0.87, 0.896) * (1 - ease(t, 0.927, 0.95));
  const planted = stowing * ease(t, 0.852, 0.902) * (1 - ease(t, 0.927, 0.948));
  if (!barrel.short && planted > 0) {
    const seated = toWrist.clone();
    seated.y += (barrel.wide ? 0.016 : 0.018) * (1 - move);
    wrist.lerp(seated, planted);
  }
  if (!barrel.short) wrist.x += (barrel.wide ? .012 : .013) * ease(t, .57, .67) * (1 - ease(t, .785, .852));
  const target = wait.lerp(wrist.applyQuaternion(frame).add(gunOrigin), meet);
  const pole = other
    .clone()
    .add(rel(0.29 - 0.29 * meet, -0.39, -0.08))
    .lerp(finalEl, move);
  // Guide the elbow around the ribs while the hand crosses to the
  // fore-end. Keep the catch point fixed in the weapon frame.
  const braceOut = ease(t, .46, .636) * (1 - ease(t, .765, .907));
  pole.lerp(other.clone().add(rel(.30, -.34, .055)), braceOut * (barrel.short ? 1 : .36));
  solveLimb(by.upperarm_l, el, l, target, pole);
  const fore = pos(l).sub(pos(el)).normalize();
  const neutral = other.clone().sub(pos(el)).projectOnPlane(fore).normalize();
  const hand = hands[1];
  let arrival, digits;
  if (barrel.short && roll > 0) {
    // The two local sockets can be almost 180 degrees apart. Blend
    // signed roll in the elbow plane so the thumb stays on its side.
    digits = hand.bones.map(b => b.quaternion.clone());
    const rollAt = (q, arm, up) => {
      const thumb = hand.thumbAxis(q, arm);
      return Math.atan2(arm.dot(up.clone().cross(thumb)), up.dot(thumb));
    };
    const endAxis = finalL.clone().sub(finalEl).normalize();
    const endUp = other.clone().sub(finalEl).projectOnPlane(endAxis).normalize();
    const aligned = readyL.clone().premultiply(new Q().setFromUnitVectors(endAxis, fore));
    const close = frame.clone().multiply(barrel.catchRotation);
    const rotate = MathUtils.lerp(rollAt(close, fore, neutral), rollAt(readyL, endAxis, endUp), roll);
    const startFinger = hand.forward.clone().applyQuaternion(close);
    const endFinger = hand.forward.clone().applyQuaternion(aligned);
    const knuckles = startFinger.lerp(endFinger, roll).normalize();
    const palm = neutral.clone().applyAxisAngle(fore, rotate)
      .applyQuaternion(new Q().setFromUnitVectors(fore, knuckles));
    arrival = hand.orientation(knuckles, palm);
  } else {
    // Follow the elbow until the hand meets the fore-end.
    const free = hand.orientation(fore, neutral);
    const cradle = end.clone().invert().multiply(readyL);
    const catchGrip = barrel.catchRotation.clone().slerp(cradle, roll);
    arrival = free.slerp(frame.clone().multiply(catchGrip), ease(t, 0.595, 0.68));
  }

  // A straight wrist can still be upside down. Bound forearm roll
  // separately from flexion, including when stowing mid-stride.
  function seatWrist(axis, reference, limit) {
    const thumb = hand.thumbAxis(arrival, axis);
    const twist = Math.atan2(axis.dot(reference.clone().cross(thumb)), reference.dot(thumb));
    const excess = twist - MathUtils.clamp(twist, -FOREARM_ROLL, FOREARM_ROLL);
    const knuckleAxis = hand.forward.clone().applyQuaternion(arrival);
    if (excess) arrival.premultiply(new Q().setFromAxisAngle(knuckleAxis, -excess));
    const angle = knuckleAxis.angleTo(axis);
    if (angle > limit)
      arrival.premultiply(new Q().slerp(new Q().setFromUnitVectors(knuckleAxis, axis), 1 - limit / angle));
    orientWrist(el, l, axis, arrival, move);
  }
  seatWrist(fore, neutral, 0.38 + 0.12 * ease(t, 0.86, 0.93));
  // Move the forearm around the rifle. Keep the thumb opposed in the
  // palm frame throughout, including on the way back to the carrier.
  if (t < 0.63) hand.pose('rest', 'reachRail', ease(t, 0.35, 0.61));
  else if (!roll) hand.pose('reachRail', 'catchRail', ease(t, 0.63, 0.71));
  else hand.pose('catchRail', barrel.wide ? 'cradleWide' : 'cradle', roll);
  if (digits) hand.bones.forEach((b, i) => b.quaternion.slerp(digits[i], roll));
  const thumbGrip = stowing * ease(t, 0.704, 0.776) * (1 - ease(t, 0.844, 0.867));
  if (!barrel.short && thumbGrip > 0) hand.tuckThumb(thumbGrip);
  l.updateMatrixWorld(true);

  const bearing = barrel.short
    ? ease(t, .659, .69) * (1 - ease(t, .897, .935))
    : stowing * ease(t, 0.724, 0.756) * (1 - ease(t, 0.921, 0.949));
  if (bearing > 0) {
    const shift = supportContact(root, gun, barrel, frame, gunOrigin);
    if (shift.lengthSq() > 0) {
      solveLimb(by.upperarm_l, el, l, pos(l).addScaledVector(shift, bearing), pole);
      const axis = pos(l).sub(pos(el)).normalize();
      seatWrist(axis, other.clone().sub(pos(el)).projectOnPlane(axis).normalize(), 0.5);
    }
  }

  // The receiving hand is in place before the right hand opens.
  // Clear the brake, return beneath the receiver and seat the wrist.
  const release = ease(t, 0.692, 0.941);
  if (t > 0.692) {
    const wrist = pos(r),
      poleR = pos(er).lerp(finalEr, release);
    const clear = 4 * release * (1 - release);
    const dest = wrist.lerp(finalR, release).addScaledVector(
      barrel.short ? rel(-.095, -.102, -.032) : rel(-0.081, -0.139, -0.019), clear);
    dest.addScaledVector(
      new V(0.008, 0.055, 0.041).applyQuaternion(frame),
      ease(t, 0.697, 0.75) * (1 - ease(t, 0.768, 0.842))
    );
    const before = pos(r).sub(pos(er)).normalize(),
      start = rot(r);
    if (barrel.short) {
      const shoulder = pos(by.upperarm_r);
      const span = er.position.length() + r.position.length();
      const offset = dest.clone().sub(shoulder);
      if (offset.length() > .91 * span) {
        const excess = offset.length() / span - .91;
        dest.copy(shoulder).add(offset.setLength(span * (.91 + .046 * Math.tanh(excess / .046))));
      }
    }
    by.upperarm_r.quaternion.slerp(upperQ, release);
    by.upperarm_r.updateMatrixWorld(true);
    solveLimb(by.upperarm_r, er, r, dest, poleR);
    const axis = pos(r).sub(pos(er)).normalize();
    start.premultiply(new Q().setFromUnitVectors(before, axis));
    const arrive = readyR
      .clone()
      .premultiply(new Q().setFromUnitVectors(finalR.clone().sub(finalEr).normalize(), axis));
    orientWrist(er, r, axis, start.slerp(arrive, ease(t, 0.7, 0.89)), ease(t, 0.865, 0.935));
  }
  // Pass through a relaxed open hand between the two finger poses.
  if (t <= 0.802) {
    for (const [bone, q] of barrel.keys) bone.quaternion.copy(q);
    const contact = ease(u, 0.317, 0.38) * (1 - ease(t, 0.683, 0.734));
    hands[0]?.approach(
      ease(u, 0.113, 0.251) * (1 - ease(t, 0.74, 0.802)),
      contact * (barrel.wide ? 0.52 : 0.69),
      z.clone().negate().applyQuaternion(barrel.hand.clone().invert())
    );
    if (barrel.wide) {
      const axis = z.clone().applyQuaternion(barrel.hand.clone().invert());
      by.thumb_01_r.quaternion.premultiply(
        new Q().setFromAxisAngle(axis, 0.28 * ease(u, 0.22, 0.29) * (1 - ease(t, 0.76, 0.8)) * (1 - contact))
      );
    }
  } else {
    hands[0]?.approach(
      ease(t, 0.802, 0.883),
      MathUtils.clamp((t - 0.88) / 0.097, 0, 1),
      new V(0, -1, 0).applyQuaternion(readyR.clone().invert().multiply(end))
    );
  }
  r.updateMatrixWorld(true);
}
