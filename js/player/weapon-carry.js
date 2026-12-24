import { makeJetpack } from './jetpack.js';
import { reserveBack } from './outfit.js';
// Mounts stay on the skeleton. During a transfer the visible model follows
// a grip-space path between that moving mount and the current combat pose.
import { Vector3 as V, Quaternion as Q, Euler, Matrix4, Group, MathUtils } from 'three';
import { carrierForm, carrierRoll, makeCarrier, fitThigh } from './carrier-mesh.js';
import { carrierPattern } from './carrier-fit.js';
import { MOUNTS } from '../game/service.js';
import { ARMS, ARMS_BY_MODEL } from '../gen/weapons.js';
import { armObject } from '../render/weapons.js';
import { marksmanDraw, barrelHold } from './marksman-draw.js';
import { shoulderDraw, windUp } from './shoulder-draw.js';
import { looseHand } from './holster-clearance.js';
import { solveLimb } from './limbik.js';
import { crossDraw, alignSheath } from './knife-draw.js';

const P = (b) => b.getWorldPosition(new V());
const R = (b) => b.getWorldQuaternion(new Q());
const ease = (x, a, b) => MathUtils.smootherstep(x, a, b);
const turn = (x, y, z) => new Q().setFromEuler(new Euler(x, y, z, 'YXZ'));

function mount(root, by, planet, id, index, sling, supportHand) {
  const back = index === 0,
    left = index === 2;
  const arm = ARMS[id],
    model = ARMS_BY_MODEL[arm.adv];
  const cross = left && arm.form === 'blade';
  // Hang the knife high on the left thigh, with the pommel in front of the hip.
  const along = cross ? -0.053 : 0.055;
  const bone = back ? by.spine_03 : left ? by.thigh_l : by.thigh_r;
  const carrier = new Group(),
    gun = armObject(planet, id);
  const pivot = new Group();
  const side = left ? 1 : -1;
  let hardware,
    depth = 0.13;
  const barrel = back ? barrelHold(by, model, supportHand) : null;
  const grip = barrel?.seat ?? new V(...model.grip);
  const [mouth, , strapHeight] = carrierPattern(model, back);
  const roll = carrierRoll(arm, model, back);
  if (cross) pivot.position.set(0, 0.058, strapHeight);
  carrier.name = 'mount_' + index;
  gun.name = 'carried_' + id;
  bone.add(carrier);
  carrier.add(pivot, gun);
  gun.quaternion.copy(roll);
  gun.position.copy(grip).applyQuaternion(roll).negate();
  if (back) {
    const angle = arm.form === 'lance' ? 0.8 : barrel?.short ? .73 : 0.64;
    // Local +X points away from the suit, +Z follows the weapon.
    const x = new V(0, 0, -1),
      z = new V(Math.sin(angle), -Math.cos(angle), 0);
    if (barrel) z.negate();
    carrier.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z));
    if (barrel?.short) carrier.position.set(-.235, .344, -.285);
    else carrier.position.set(-0.204, arm.ranged && !barrel ? 0.141 : 0.305, -0.285);
    if (barrel) {
      // The mount follows the pickup point. Keep the measured clips
      // on the receiver, below the hand and clear of the folded bipod.
      pivot.position.fromArray(model.grip).sub(grip);
    }
  }
  const knee = left ? by.calf_l : by.calf_r;
  // On a cold swap the knife can load before the opposite holster.
  // Keep the glove outside the thigh until build() fits the real straps.
  let fitted, clearance = back ? null : {
    out: .058, front: .13, rear: .13, end: model.hi[2] - grip.z,
  };
  function disposeHardware() {
    if (!hardware) return;
    for (const part of [hardware.strap, hardware.shell]) {
      part?.removeFromParent();
      part?.geometry.dispose();
    }
  }
  function build() {
    const form = carrierForm(gun, model, roll, back);
    const band = back ? null : fitThigh(root, bone, carrier, form, side, along);
    // The measured catches can be high on a short rifle. Project a
    // separate suit attachment into their frame, including the offset
    // from the trigger grip to the pickup point on a reversed barrel.
    const anchor = back ? new V(0, 0, 0).sub(carrier.position)
      .applyQuaternion(carrier.quaternion.clone().invert()).sub(pivot.position) : null;
    depth = back ? -anchor.x : band.depth;
    disposeHardware();
    hardware = makeCarrier(form, back, side, depth, arm.form === 'blade', band?.h, pivot.position.y, anchor);
    if (hardware.strap) {
      const bounds = form.rings[0].h;
      clearance = {
        out: Math.max(side === 1 ? form.maxX : -form.minX, bounds[side === 1 ? 0 : 12] + 0.009),
        front: Math.max(bounds[6] + 0.008, band.h[6] + 0.006),
        rear: Math.max(bounds[18] + 0.008, band.h[18] + 0.006),
        end: form.rings.at(-1).z,
      };
      carrier.add(hardware.strap);
      pivot.position.z = strapHeight;
      hardware.shell.position.z = -strapHeight;
    }
    pivot.add(hardware.shell);
  }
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
        carrier.position.z = Math.min(barrel?.short ? -.216 : -.191, bone.worldToLocal(origin).z - .008);
        build();
        fitted = suit;
      }
      return;
    }

    const z = knee.position.clone().normalize();
    const x = P(by.thigh_l).sub(P(by.thigh_r)).applyQuaternion(R(bone).invert()).projectOnPlane(z).normalize();
    if (cross) x.applyAxisAngle(z, 0.16);
    const y = z.clone().cross(x);
    carrier.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
    const suit = root.userData.outfit?.on || root;
    if (fitted !== suit && gun.userData.ready) {
      build();
      fitted = suit;
    }
    carrier.position
      .copy(x)
      .multiplyScalar(side * depth)
      .addScaledVector(z, along)
      .addScaledVector(y, 0.012);
    if (cross) alignSheath(root, carrier, pivot, gun, grip, roll);
  }
  return {
    id,
    back,
    barrel,
    cross,
    ranged: !!arm.ranged,
    two: !!arm.two,
    pole: arm.form === 'lance',
    heavy: arm.two && (arm.form === 'maul' || arm.form === 'axe'),
    left,
    carrier,
    gun,
    grip,
    roll,
    pivot,
    get clearance() {
      return clearance;
    },
    play: back ? 0 : Math.max(0.04, (model.hi[2] - grip.z - strapHeight) * 0.56),
    tool: !back && !arm.ranged,
    blade: arm.form === 'blade',
    // Keep the muzzle or blade moving straight until clear of the rolled lip.
    drawLength: back ? 0 : model.hi[2] - mouth + 0.008,
    align,
    dispose() {
      carrier.removeFromParent();
      disposeHardware();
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
  if (orientation) wrist.quaternion.copy(R(elbow).invert().multiply(orientation));
  else wrist.quaternion.copy(wrist.userData.q0);
  [arm, elbow, wrist].forEach((b, i) => b.quaternion.slerp(start[i], 1 - weight));
  arm.updateMatrixWorld(true);
}

// A pinching grip can roll as a handle leaves its sheath. Limit the
// angle of the wrist by rolling about the grip, preserving palm contact.
function graspAt(by, side, at, offset, orientation, pole, amount) {
  const arm = by['upperarm_' + side],
    elbow = by['lowerarm_' + side],
    hand = by['hand_' + side];
  const localPalm = P(by['middle_01_' + side])
    .sub(P(hand))
    .normalize()
    .applyQuaternion(R(hand).invert());
  const initial = arm.quaternion.clone(),
    fore = elbow.quaternion.clone();
  const goal = at.clone().add(offset);
  for (let i = 0; i < 2 && amount > 0; i++) {
    solveLimb(arm, elbow, hand, goal, pole);
    const palm = localPalm.clone().applyQuaternion(orientation);
    const axis = P(hand).sub(P(elbow)).normalize();
    const bend = palm.angleTo(axis);
    if (bend < 0.66) break;
    const q = new Q().slerp(new Q().setFromUnitVectors(palm, axis), (1 - 0.66 / bend) * amount);
    orientation.premultiply(q);
    goal.copy(offset.applyQuaternion(q)).add(at);
  }
  arm.quaternion.copy(initial);
  elbow.quaternion.copy(fore);
  arm.updateMatrixWorld(true);
  return goal;
}

function palmFrame(forward, across) {
  const z = forward.normalize(),
    y = across.projectOnPlane(z).normalize();
  return new Q().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z), y, z));
}

function transfer(root, by, hands, slot, source, t, stowing, clearTool) {
  const { back, left, grip, carrier, gun } = slot;
  const base = R(root);
  const rel = (x, y, z) => new V(x, y, z).applyQuaternion(base);
  if (slot.cross) return crossDraw(root, by, hands, slot, source, t, stowing, clearTool);
  if (back && !slot.barrel) windUp(by, t, slot.ranged);
  const shoulder = P(by.upperarm_r),
    other = P(by.upperarm_l);
  if (back) {
    gun.position.copy(grip).applyQuaternion(slot.roll).negate();
    gun.quaternion.copy(slot.roll);
    if (slot.barrel) return marksmanDraw(root, by, hands, slot, source, t, stowing);
    // Capture the fitted support wrist before the right arm moves the
    // hidden reference weapon. Approach the moving fore-end from below.
    const goal = P(by.hand_l);
    const socket = source.worldToLocal(goal.clone());
    const fingerFrame = R(by.hand_l).invert().multiply(R(source));
    const wrist = by.hand_l.quaternion.clone();
    const elbow = P(by.lowerarm_l);
    // Bring the weight in first. Give the off hand the last part
    // of the beat to take the weight without chasing the muzzle.
    shoulderDraw(by, hands, slot, source, t);
    // The free hand comes up to brace during the reach, then receives
    // the fore-end from below. It follows a heavy haft sooner.
    const approach = slot.ranged ? ease(t, 0.61, 0.952) : ease(t, 0.56, 0.9);
    const seat = slot.two ? ease(t, 0.921, 0.976) : ease(t, 0.5, 0.932);
    const brace = ease(t, 0.065, 0.42) * (1 - ease(t, 0.7, 0.9));
    const rest = other.clone().add(rel(0.115 - 0.165 * brace, -0.49 + 0.246 * brace, 0.139 + 0.161 * brace));
    const pole = other
      .clone()
      .add(rel(0.215, -0.41, -0.17))
      .lerp(elbow, slot.two ? approach : 0);
    if (slot.two) {
      const target = gun.localToWorld(socket);
      const gap = 4 * approach * (1 - approach);
      const follow = target.sub(goal).clampLength(0, slot.ranged ? 0.05 : slot.heavy ? 0.19 : 0.115);
      rest.lerp(goal.addScaledVector(follow, ease(t, 0.69, 0.866)), approach);
      rest.addScaledVector(rel(0.033, -0.055, -0.018), gap);
      const below = ease(t, 0.67, 0.81) * (1 - ease(t, 0.837, 0.967));
      rest.addScaledVector(slot.ranged ? rel(0.004, -0.095, -0.019) : rel(0.066, -0.018, -0.022), below);
      const reachLimit = (by.lowerarm_l.position.length() + by.hand_l.position.length()) * 0.959;
      const delta = rest.clone().sub(other);
      if (delta.length() > reachLimit) rest.copy(other).add(delta.setLength(reachLimit));
    }
    reach(by, 'l', rest, null, pole, 1 - seat);
    by.hand_l.quaternion.slerpQuaternions(by.hand_l.userData.q0, wrist, ease(t, 0.625, 0.906));
    const axis = slot.ranged ? new V(0, 0, 1).applyQuaternion(fingerFrame) : undefined;
    const curl = slot.ranged ? (t - 0.881) / 0.115 : (t - 0.837) / 0.13;
    hands[1]?.approach(ease(t, 0.56, 0.792), MathUtils.clamp(curl, 0, 1), axis);
    by.hand_l.updateMatrixWorld(true);
    return;
  }
  const center = shoulder.clone().lerp(other, 0.5);
  const ready = source.localToWorld(grip.clone()),
    end = R(source);
  // The shell rocks out on the hanger as the hand closes, so a wide stance
  // doesn't aim the withdrawal into the belt. The webbing stays on the leg.
  const { pivot } = slot,
    sign = left ? 1 : -1;
  const side = rel(sign, 0, 0);
  const axis = new V(0, 0, -1).applyQuaternion(R(carrier));
  const cant = MathUtils.clamp(0.085 - axis.dot(side), 0, 0.45);
  const rock = ease(t, 0.08, 0.23) * (1 - ease(t, 0.5, 0.72));
  pivot.quaternion.copy(turn(0.13 * rock, -sign * cant * rock, 0));
  pivot.position.x = sign * rock * slot.play * cant;
  const from = pivot.localToWorld(new V(0, 0, -pivot.position.z)),
    start = R(pivot).multiply(slot.roll);
  const grasp = ease(t, 0, 0.22);
  const out = ease(t, 0.23, 0.49),
    across = ease(t, 0.49, 0.77),
    finish = ease(t, 0.68, 1);
  const at = from.clone(),
    rotation = start.clone();
  {
    // Draw along the sheath axis before turning the barrel or cutting edge.
    const lift = from.clone().add(new V(0, 0, -Math.max(0.195, slot.drawLength)).applyQuaternion(start));
    const meet = center.clone().add(rel(left ? 0.04 : -0.235, -0.275, 0.385));
    at.lerp(lift, out).lerp(meet, across).lerp(ready, finish);
    const sweep = 4 * across * (1 - across);
    at.addScaledVector(side, (left ? 0.1 : 0.05) * sweep).addScaledVector(rel(0, 0, 1), 0.09 * sweep);
    if (left) {
      at.addScaledVector(rel(0, 0, 1), 0.16 * 4 * finish * (1 - finish));
      at.addScaledVector(rel(-0.075, 0, 0), 4 * finish * (1 - finish));
    }
    rotation.slerp(base.clone().multiply(turn(0.81, 0, 0)), across).slerp(end, finish);
  }

  // Recover the exact gun-to-wrist transform from the fitted combat pose.
  const inverse = end.clone().invert();
  const offset = P(by.hand_r).sub(ready).applyQuaternion(inverse);
  const handQ = inverse.multiply(R(by.hand_r));
  if (slot.blade) {
    const twist = new Q().setFromAxisAngle(new V(0, 0, 1), -2.72 * (1 - ease(t, 0.386, 0.744)));
    offset.applyQuaternion(twist);
    handQ.premultiply(twist);
  }

  const wrist = rotation.clone().multiply(handQ);
  const pole = shoulder.clone().add(rel(-0.56, -0.065, -0.12 - 0.27 * across));
  const right = graspAt(by, 'r', at, offset.applyQuaternion(rotation), wrist, pole, 1 - ease(t, 0.77, 0.95));
  const rest = shoulder.clone().add(rel(-0.23, -0.46, 0.15));
  if (!left) {
    right.addScaledVector(side, 0.081 * 4 * grasp * (1 - grasp));
    right.addScaledVector(axis, 0.11 * 4 * grasp * (1 - grasp));
  }
  if (!left && !slot.ranged && !slot.blade) right.addScaledVector(side, 0.014 * (1 - ease(t, 0.26, 0.46)));
  if (left) {
    // The left hand lifts a left-side item into reach. The right hand
    // receives it in front of the torso instead of reaching through a leg.
    const take = ease(t, 0.44, 0.7);
    right.lerp(rest, 1 - take);
    right.addScaledVector(rel(0, 0.088, 0.065), 4 * take * (1 - take));
    wrist.slerp(R(by.lowerarm_r).multiply(by.hand_r.userData.q0), 1 - take);
    hands[0]?.approach(take, MathUtils.clamp((t - 0.58) / 0.16, 0, 1));
  } else {
    right.lerp(rest, 1 - grasp);
    wrist.slerp(R(by.lowerarm_r).multiply(by.hand_r.userData.q0), 1 - grasp);
    hands[0]?.approach(
      grasp,
      MathUtils.clamp((t - 0.115) / 0.16, 0, 1),
      slot.ranged ? new V(0, -1, 0).applyQuaternion(handQ.invert()) : undefined
    );
  }
  reach(by, 'r', right, wrist, pole, 1 - ease(t, 0.82, 1));
  if (slot.tool) clearTool(ease(t, 0.73, 0.846));
  // Keep the trigger finger indexed outside the leather until the
  // forward loop has cleared the muzzle.
  if (!left && slot.ranged && t < 0.44) {
    const lift = ease(t, 0.06, 0.19) * (1 - ease(t, 0.33, 0.44));
    const index = by.index_01_r;
    const up = new V(0, 1, 0).applyQuaternion(rotation).applyQuaternion(R(index.parent).invert());
    index.quaternion.premultiply(new Q().setFromAxisAngle(up, -0.23 * lift));
    index.updateMatrixWorld(true);
  }
  // Once the tip is clear, drive the visible item from the actual
  // hand socket. The arm may reach its limit before the nominal track.
  const locked = left ? ease(t, 0.642, 0.75) : ease(t, 0.49, 0.614);
  if (locked > 0) {
    at.lerp(source.localToWorld(grip.clone()), locked);
    rotation.slerp(R(source), locked);
  }
  gun.quaternion.copy(R(carrier).invert()).multiply(rotation);
  gun.position.copy(carrier.worldToLocal(at.clone())).sub(grip.clone().applyQuaternion(gun.quaternion));
  const hold = left ? grasp * (1 - ease(t, 0.607, 0.807)) : 0;
  const support = other.clone().add(rel(0.192, -0.5, 0.155));
  if (left) support.addScaledVector(side, 0.086 * 4 * grasp * (1 - grasp));
  const normal = R(by.lowerarm_l).multiply(by.hand_l.userData.q0);
  const leftPole = other.clone().add(rel(0.48, -0.045, -0.38));
  if (left) {
    // The thumb leads as the left hand cups the handle. Derive the
    // socket from this glove's knuckles instead of mirroring a gun grip.
    const palm = palmFrame(P(by.middle_01_l).sub(P(by.hand_l)), P(by.index_01_l).sub(P(by.pinky_01_l)));
    const forward = rel(-0.045, -0.066, 0.029).lerp(rel(-0.042, -0.01, 0.064), across);
    const contact = palmFrame(forward, rel(0, across, 1 - across))
      .multiply(palm.invert())
      .multiply(R(by.hand_l));
    const leftOffset = forward.multiplyScalar(-0.078).add(rel(0.029, 0.002, 0));
    support.lerp(graspAt(by, 'l', at, leftOffset, contact, leftPole, 1), hold);
    support.addScaledVector(axis, 0.126 * 4 * grasp * (1 - grasp));
    normal.slerp(contact, hold);
  }
  reach(by, 'l', support, normal, leftPole, 1 - finish);
  // Close around the left-side item, then release it finger by finger
  // once the right hand has arrived.
  const close = left ? ease(t, 0.135, 0.26) * (1 - ease(t, 0.565, 0.682)) : 0;
  if (t < 0.86) hands[1]?.cup(hold, close * 0.36);
  else hands[1]?.approach(0, (t - 0.86) / 0.14);
}

export function weaponCarry(root, by, hands, held, equip, sling) {
  const rack = [null, null, null];
  let pack;
  const swingR = looseHand(by, false),
    swingL = looseHand(by, true);
  const clearTool = (weight) => swingR(rack[1], weight);
  // Keep transitions in the character's local frame. A step or a camera
  // turn between frames must carry the arms along with the chest.
  const joints = [
    by.spine_01,
    by.spine_02,
    by.spine_03,
    by.neck_01,
    by.head,
    ...['r', 'l'].flatMap((side, i) => [
      ...['clavicle', 'upperarm', 'lowerarm', 'hand'].map((k) => by[k + '_' + side]),
      ...(hands[i]?.bones || []),
    ]),
  ].filter(Boolean);
  const capture = () => joints.map((j) => j.quaternion.clone());
  function blendFrom(pose, weight) {
    if (!pose || weight <= 0) return;
    joints.forEach((j, i) => j.quaternion.slerp(pose[i], weight));
    by.spine_01.updateMatrixWorld(true);
  }
  let release = null;
  let active = null,
    desired = null,
    action = null;
  const find = (id) => rack.find((slot) => slot && slot.id === id);
  function reset(slot) {
    if (!slot) return;
    if (slot.cross) {
      alignSheath(root, slot.carrier, slot.pivot, slot.gun, slot.grip, slot.roll);
      return;
    }
    slot.pivot.position.x = 0;
    slot.pivot.quaternion.identity();
    slot.gun.position.copy(slot.grip).applyQuaternion(slot.roll).negate();
    slot.gun.quaternion.copy(slot.roll);
  }
  function instant(id) {
    release = null;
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
    const origin = drawing ? capture() : null;
    release = null;
    if (drawing) {
      active = id;
      equip(id);
    }
    // Shorter shrouds need less time for the handoff than a marksman rail.
    const backTime = slot.barrel?.short ? 1.79 + .12 * slot.barrel.seat.z
      : slot.barrel ? 1.96 : slot.heavy ? 1.64 : slot.ranged ? 1.46 : 1.53;
    action = {
      slot,
      drawing,
      origin,
      phase: drawing ? 0 : 1,
      stow: drawing ? 0 : 1,
      age: 0,
      duration: slot.back ? backTime : slot.left ? 1.04 : slot.blade || !slot.ranged ? 0.91 : 0.78,
    };
  }
  return {
    load(planet, loadout, inventory) {
      if (!planet) return;
      reserveBack(root);
      if (loadout?.primary === 'jetpack') {
        if (!pack) {
          pack = makeJetpack();
          by.spine_03.add(pack.unit);
        }
      } else if (pack) {
        pack.unit.removeFromParent();
        pack = null;
      }
      for (let i = 0; i < 3; i++) {
        const item = loadout?.[MOUNTS[i]];
        const id = item && ARMS[item]?.adv && (!inventory || inventory.some((q) => q.id === item)) ? item : null;
        if ((rack[i]?.id ?? null) === id) continue;
        if (action && action.slot === rack[i]) instant(null);
        rack[i]?.dispose();
        rack[i] = id ? mount(root, by, planet, id, i, sling, hands[1]) : null;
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
    stance() {
      // Blend the hips into the weapon stance too, including when reversing
      // an interrupted switch. AnimationMixer actions default to full weight.
      if (!action) return 1;
      return ease(action.drawing ? action.age : action.duration - action.age, 0, 0.21);
    },
    shoulderReach() {
      if (!action?.slot.barrel?.short) return 0;
      const t = action.phase;
      return ease(t, 0, .1) * (1 - ease(t, .51, .72));
    },
    rifleHinge() {
      if (!active || !find(active)?.barrel?.short) return 0;
      return action ? ease(action.drawing ? action.age : action.duration - action.age, 0, .15) : 1;
    },
    thrust(power, dt) { pack?.thrust(power, dt); },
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
    update(dt, free, offhand, running) {
      for (const slot of rack)
        if (slot) {
          slot.align();
          slot.gun.visible = slot.id !== active || action?.slot === slot;
        }
      if (!action) {
        if (release) {
          release.age += dt;
          blendFrom(release.pose, 1 - ease(release.age, 0, 0.21));
          if (release.age >= 0.21) release = null;
        }
        if (free && (!active || find(active)?.tool)) swingR(rack[1], 1, running);
        if (free && (!active || offhand)) swingL(rack[2], 1, running);
        return;
      }
      const { slot, drawing, duration } = action;
      held.visible = false;
      if (!slot.gun.userData.ready || !held.children[0]?.userData.ready) {
        if (drawing) blendFrom(action.origin, 1);
        // Never strand the player in a failed or interrupted model load.
        action.wait = (action.wait || 0) + dt;
        if (action.wait > 2 || slot.gun.userData.failed) instant(desired);
        return;
      }
      action.age += dt;
      const progress = Math.min(1, action.age / duration);
      const time = (drawing ? progress : 1 - progress) * duration;
      const t = MathUtils.clamp((time - 0.085) / (duration - 0.085), 0, 1);
      action.phase = t;
      // Crossfade the grip if a change of mind reverses the transfer.
      action.stow = MathUtils.clamp(action.stow + ((drawing ? -1 : 1) * dt) / 0.12, 0, 1);
      transfer(root, by, hands, slot, held.children[0], t, action.stow, clearTool);
      blendFrom(action.origin, 1 - ease(time, 0, slot.barrel?.short ? .19 : slot.cross ? .18 : .156));
      if (slot.back) {
        swingR(rack[1], 1 - ease(t, 0.04, 0.14));
        swingL(rack[2], 1 - ease(t, 0.25, 0.42));
      } else if (slot.cross) {
        swingR(rack[1], 1 - ease(t, 0.01, 0.16));
        swingL(rack[2], 1);
      } else {
        swingR(rack[1], 1 - ease(t, slot.left ? 0.44 : 0.113, slot.left ? 0.61 : 0.19));
        swingL(rack[2], slot.left ? 1 - ease(t, 0.105, 0.169) + ease(t, 0.61, 0.718) : 1);
      }
      if (progress < 1) return;
      reset(slot);
      action = null;
      if (!drawing) {
        release = { pose: capture(), age: 0 };
        active = null;
        equip(null);
      }
      slot.gun.visible = !drawing;
      held.visible = drawing;
      begin();
    },
  };
}
