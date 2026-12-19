import { handPose } from '../player/hand-pose.js';
import * as T from 'three';
import { solveLimb } from '../player/limbik.js';
import { hashStr } from '../core/hash.js';

const V = (...args) => new T.Vector3(...args),
  smooth = T.MathUtils.smoothstep,
  lerp = T.MathUtils.lerp;
const world = (bone) => bone.getWorldPosition(V());
function aim(bone, child, dir) {
  if (!child) return;
  const delta = new T.Quaternion().setFromUnitVectors(world(child).sub(world(bone)).normalize(), dir.normalize());
  bone.quaternion.copy(
    bone.parent
      .getWorldQuaternion(new T.Quaternion())
      .invert()
      .multiply(delta)
      .multiply(bone.getWorldQuaternion(new T.Quaternion())),
  );
}
function drink(actor) {
  const root = new T.Group();
  actor.add(root);
  const ring = (r, h, y, color, top = r) => {
    const part = new T.Mesh(
      new T.CylinderGeometry(top, r, h, 24),
      new T.MeshStandardMaterial({ color, roughness: 0.5 }),
    );
    part.position.y = y;
    root.add(part);
  };
  ring(0.041, 0.132, 0, 0xefe0c4, 0.054);
  ring(0.048, 0.069, -0.004, 0x914829, 0.054);
  ring(0.057, 0.014, 0.065, 0x3b231f);
  ring(0.05, 0.009, 0.075, 0x684633);
  return root;
}
export function workingPose(actor) {
  const bone = (name) => actor.getObjectByName(name);
  const hip = bone('pelvis'),
    waist = bone('spine_01'),
    head = bone('head'),
    chest = bone('spine_03');
  const sides = ['r', 'l'].map((tag, i) => {
    const get = (k) => bone(k + '_' + tag);
    return {
      s: i ? 1 : -1,
      leg: ['thigh', 'calf', 'foot'].map(get),
      arm: ['upperarm', 'lowerarm', 'hand'].map(get),
      knuckle: get('middle_01'),
      hand: handPose(get('hand')),
    };
  });
  const gear = [];
  actor.traverse((m) => {
    if (m.isMesh && /^(Pack|Headset)/.test(m.name)) gear.push([m, m.visible]);
  });
  const cup = drink(actor);
  cup.name = 'DailyDrink';
  cup.visible = false;
  const carton = new T.Group();
  carton.name = 'DailyMeal';
  actor.add(carton);
  carton.visible = false;
  for (const [y, h, c] of [
    [0, 0.187, 0xe39b35],
    [0.029, 0.055, 0xffe0a8],
    [0.107, 0.027, 0x265246],
  ]) {
    const w = y > 0.1 ? 0.062 : 0.105;
    const o = new T.Mesh(new T.BoxGeometry(w, h, w), new T.MeshStandardMaterial({ color: c }));
    o.position.y = y;
    carton.add(o);
  }
  const fingers = sides.flatMap((s) => s.hand.bones.map((n) => [n, n.quaternion.clone()]));
  // Restore only the pose that the previous task overrode. The mixer can
  // skip unchanged tracks, including a fist held closed throughout a bout.
  let restoreFingers = false;
  const reset = () => {
    for (const [m, v] of gear) m.visible = v;
    cup.visible = carton.visible = false;
    if (restoreFingers) {
      for (const [b, rot] of fingers) b.quaternion.copy(rot);
      restoreFingers = false;
    }
  };
  const apply = (a) => {
    const kind = a.task;
    const boxing = a.duel?.boxing || a.clip?.box;
    if (!boxing && (a.clip || a.duel)) return;
    for (const [b, rot] of fingers) rot.copy(b.quaternion);
    restoreFingers = true;
    for (const side of sides) side.hand.pose(boxing ? 'fist' : 'rest');
    if (boxing || !kind || a.dialogue || a.activity === 'running from gunfire') return;
    for (const [m, v] of gear)
      m.visible = v && (kind === 'passenger' || (!m.name.startsWith('Pack') && kind !== 'bed'));
    const t = a.elapsed || 0,
      seed = (hashStr(86, a.id) % 193) * 0.23,
      time = t * (0.93 + 0.12 * Math.sin(seed)) + seed;
    const yaw = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), a.facing),
      origin = V(...a.pos);
    const vec = (...args) => V(...args).applyQuaternion(yaw),
      pt = (...args) => vec(...args).add(origin);
    const locate = (o, point) => o.position.copy(actor.worldToLocal(point.clone()));
    const shift = (target) => {
      actor.position.add(target.sub(world(hip)));
      actor.updateWorldMatrix(true, false);
    };
    const arm = (limb, goal, high = false) => {
      const { s, arm } = limb;
      solveLimb(...arm, goal, pt(s * 0.41, high ? 1.22 : 0.7, high ? -0.19 : -0.15));
    };
    const grasp = (limb, shape = 'carton', tilt = 0) => {
      const c = Math.cos(tilt), s = Math.sin(tilt);
      limb.hand.orient(vec(0, -s, c), vec(0, c, s));
      limb.hand.pose(shape);
    };
    const keys = (limb, beat, active = 1) => {
      limb.hand.orient(vec(-limb.s * .08, -.22, 1), vec(-limb.s, 0, 0));
      limb.hand.pose('keys', 'tap', i => active * Math.max(0, Math.sin(beat + i * 4.19)));
    };
    const legs = (side, x, y, z, kneeY, kneeZ) => {
      const foot = side.leg[2],
        q = foot.getWorldQuaternion(new T.Quaternion());
      solveLimb(...side.leg, pt(x, y, z), pt(x, kneeY, kneeZ));
      foot.quaternion.copy(foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
    };
    if (kind === 'bed') {
      const { rise, turn, stand } = a.rest;
      const recline = 1 - rise;
      actor.rotation.set(-1.56 * recline + 0.17 * rise * (1 - stand), a.facing, 0, 'YXZ');
      shift(pt(0, 0.157 + 0.813 * stand, -0.03 * recline));
      head.rotateX(0.17 * recline);
      head.rotateY(0.14 * recline);
      chest.rotateX(0.042 * rise + 0.011 * Math.sin(time * 2));
      for (const limb of sides) {
        const s = limb.s;
        const foot = limb.leg[2],
          q = foot.getWorldQuaternion(new T.Quaternion());
        const reach = lerp(0.827, 0.39, turn);
        solveLimb(
          ...limb.leg,
          pt(s * 0.126, 0.127 - 0.52 * turn * (1 - stand), lerp(reach, 0.055, stand)),
          pt(s * 0.126, 0.61 + 0.48 * stand, 1.06),
        );
        foot.quaternion.copy(foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
        arm(limb, pt(s * 0.266, 0.142 + 0.82 * stand, 0.12 + 0.16 * rise * (1 - stand)));
      }
      return;
    }
    if (kind === 'seated' || kind === 'typing') {
      const sit = a.deckRole ? 1 : smooth(Math.min(t, a.remaining), 0, 1.17),
        scan = smooth(Math.sin(time * 0.98), 0.66, 0.98);
      actor.rotation.x = sit * (0.115 - 0.068 * scan + 0.022 * Math.sin(1.83 * time));
      shift(pt(0, 0.973 - 0.383 * sit, 0.021 * sit));
      head.rotateX(0.15 - 0.197 * scan);
      head.rotateY(0.05 * Math.sin(time * 0.86));
      for (const limb of sides) {
        const s = limb.s;
        legs(limb, s * 0.126, 0.123, 0.062 + (0.346 + s * 0.032) * sit, 0.67, 0.86);
        if (kind === 'seated') {
          arm(limb,pt(s*.17,.725,.293+.045*Math.sin(time+s)));
          aim(limb.arm[2],limb.knuckle,vec(-s*.13,-.34,1));
          continue;
        }
        const tap = time * 13.3 + s * 1.68;
        const active = 1 - scan * 0.83;
        const wrist = pt(
          s * (0.094 + 0.026 * Math.sin(tap * 0.43)),
          0.84 + 0.011 * Math.sin(tap) * active,
          0.435 + 0.014 * Math.cos(tap * 0.31),
        );
        arm(limb, wrist);
        keys(limb, tap, active);
      }
      return;
    }
    if (a.deckRole) {
      if (kind === 'round' && a.moving) return;
      const beat = Math.sin(time*1.19), scan = smooth(beat,.18,.93);
      head.rotateY(.24*Math.sin(time*.83));
      if (kind === 'watch' || kind === 'round') {
        head.rotateY(.47*beat);
        chest.rotateY(.2*beat);
        return;
      }
      if (kind === 'transfer') {
        const {grip,reach,high}=a.grip;
        if(!grip)return;
        actor.rotation.x=.14*grip+.11*grip*smooth(reach,.42,.57);
        head.rotateX(.17*grip);
        for(const limb of sides){
          const goal=pt(limb.s*.232,high+.015,reach-.044);
          arm(limb,world(limb.arm[2]).lerp(goal,grip));
          grasp(limb);
        }
        return;
      }
      if (kind === 'marshal') {
        for(const limb of sides)arm(limb,pt(limb.s*(.51+.18*beat),1.59+.32*beat,.235),true);
        return;
      }
      const desk=kind==='panel'||kind==='receive', garden=kind==='tend';
      const reach=kind==='inspect'?.273:kind==='maintain'?.54:.433;
      actor.rotation.x=(garden?.24:.112)+.046*beat;
      head.rotateX(.193-.15*scan);
      chest.rotateY(.064*Math.sin(time*2.32));
      for(const limb of sides) {
        const s=limb.s, tap=Math.sin(time*4.12+s*1.64), high=desk&&s===1?scan:0;
        const y=(garden?1.19:kind==='maintain'?1.25:1.07)+.33*high+.047*tap;
        const z=reach+.043*Math.sin(time*2.36+s)+.063*high;
        arm(limb,pt(s*.149+.055*tap,y,z));
        if (desk) keys(limb, time * 4.12 + s * 1.64);
        else aim(limb.arm[2],limb.knuckle,vec(-s*.32,high*.22-.25,1));
      }
      return;
    }
    if(kind==='caucus' || kind==='ledger'){
      // One speaker at a time. Rest the other hand, extend the fingers
      // along the gesture and return the hand to the side between beats.
      const typing=kind==='ledger';
      const speak=a.exchange?.gesture||0;
      head.rotateY(.12*Math.sin(time*.78));
      if(typing) {
        // Lean into the console from the waist so the forearms can bend
        // in front of the ribs while both hands stay on the keys.
        waist.rotateY(.08);
        waist.rotateX(-.19);
        chest.rotateX(.07);
        head.rotateX(.08+.06*Math.sin(time*.64));
      }
      for(const limb of sides){
        const {s}=limb, reach=typing?1:s>0?speak:.14*speak;
        const tap=typing?Math.sin(time*7+s*1.4):0;
        // Rest beside this resident's hip. The console stays in world space.
        const wrist=typing?pt(s*.109+.026*Math.sin(time*1.67+s),1.111+.017*tap,.385):
          pt(s*(.21+.051*Math.cos(time)),1.2+.082*Math.sin(time*2.4),.417);
        if(typing)solveLimb(...limb.arm,wrist,pt(s*.59,1.03,-.1));
        else {
          const rest=pt(s*.27*actor.scale.x,.896*actor.scale.y,.029+.048*Math.sin(time*1.14+s));
          arm(limb,rest.lerp(wrist,reach));
        }
        if (typing) keys(limb, time * 7 + s * 1.4);
        else {
          limb.hand.orient(vec(-s * .13, -1 + 1.14 * reach, .12 + .88 * reach),
            vec(s * .65 * reach, reach, 1 - reach));
          limb.hand.pose('rest', 'speak', reach);
        }
      }
      return;
    }
    if (kind === 'passenger') {
      const sway = 0.035 * Math.sin(time * 1.82);
      chest.rotateZ(sway);
      head.rotateY(-0.28 + 0.13 * Math.sin(time * 0.91));
      for (const limb of sides) arm(limb, pt(limb.s * 0.232, 0.921, 0.06));
      return;
    }
    if (kind === 'counter' || kind === 'assembly') {
      actor.rotation.x = 0.105 + 0.033 * Math.cos(time * 2);
      head.rotateX(0.21 + 0.05 * Math.sin(time * 3));
      for (const limb of sides) {
        const s = limb.s,
          beat = 2.9 * time + s * 1.2;
        const top = a.seg.place.plan.props[a.seg.place.anchor.prop].h;
        arm(
          limb,
          pt(
            s * 0.142 + 0.058 * Math.sin(beat),
            Math.min(1.18, top + 0.141) + 0.047 * Math.sin(beat * 1.3),
            0.395 + 0.066 * Math.sin(beat),
          ),
        );
      }
      return;
    }
    if (kind === 'meal') {
      arm(sides[0], pt(-0.214, 1.05, 0.23));
      grasp(sides[0]);
      carton.visible = true;
      locate(carton, world(sides[0].arm[2]).add(vec(0.078, 0.006, 0.066)));
      return;
    }
    if (kind === 'fridge') {
      const reach = smooth(t, 1.19, 2.86) * (1 - smooth(t, 3.3, 4.95));
      const slide = smooth(t, 0.03, 0.54) * (1 - smooth(t, 1.39, 2.03));
      const look = smooth(t, 4.1, 5.27) * (1 - smooth(t, 6.55, 7.77));
      actor.rotation.x = 0.245 * reach + 0.085 * slide + 0.045 * look;
      shift(pt(0, 0.975 - 0.05 * reach, 0.032 * reach));
      for (const l of sides) legs(l, l.s * 0.145, 0.118, l.s * 0.095, 0.6, 0.79);
      head.rotateX(0.18 + 0.19 * look);
      chest.rotateY(-0.09 * reach);
      arm(sides[1], pt(0.237, 1.01 + 0.3 * slide, 0.065 + 0.34 * slide));
      const goal = pt(
        -0.224 + 0.15 * reach + 0.08 * look,
        1.02 + 0.122 * reach + 0.22 * look,
        0.088 + 0.472 * reach + 0.16 * look,
      );
      arm(sides[0], goal);
      if (t > 2.77) {
        grasp(sides[0]);
        carton.visible = true;
        locate(carton, world(sides[0].arm[2]).add(vec(0.078, 0.006, 0.066)));
      }
      return;
    }
    if (!['pour', 'carry', 'coffee'].includes(kind)) return;
    const pour = kind === 'pour',
      pick = pour ? smooth(t, 3.27, 4.17) * (1 - smooth(t, 4.51, 5.76)) : 0;
    const drinkTime = (t + seed) % 12.68;
    const sip = kind === 'coffee' ? smooth(drinkTime, 0.6, 1.6) * (1 - smooth(drinkTime, 2.39, 3.29)) : 0;
    const button = pour ? smooth(t, 0.13, 0.83) * (1 - smooth(t, 1.29, 2.1)) : 0;
    if (pour) {
      actor.rotation.x = 0.14 * pick + 0.09 * button;
      head.rotateX(0.17);
      shift(pt(0, 0.98, 0.034 * pick));
      arm(sides[0], pt(-0.24, 0.92, 0.085));
    }
    const holding = !pour || t >= 4.1;
    const target = pt(0.227 - 0.114 * sip, 1.06 + 0.429 * sip + 0.024 * Math.sin(time * 3), 0.31 - 0.147 * sip);
    if (pour) target.lerp(pt(0, 1.022, 0.422), pick);
    const hand = sides[1];
    const tilt = -.65 * sip;
    const along = .066 * Math.cos(tilt) + .012 * Math.sin(tilt);
    const height = .012 * Math.cos(tilt) - .066 * Math.sin(tilt);
    const offset = vec(-hand.s * .076, height, along);
    const goal = target.clone().sub(offset);
    if (pour && t < 4.1)
      goal.lerp(pt(0.21 + 0.085 * button, 0.94 + 0.266 * button, 0.079 + 0.33 * button), 1 - pick);
    arm(hand, goal);
    if (holding) grasp(hand, 'cup', tilt);
    cup.visible = holding || t > 0.95;
    const c = holding ? world(hand.arm[2]).add(offset) : pt(0, 1.022, 0.422);
    locate(cup, c);
    cup.rotation.x = tilt;
    if (sip) head.rotateX(-0.1 * sip);
  };
  return { apply, reset };
}
