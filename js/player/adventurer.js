import { suitImages } from '../render/image-budget.js';
import { handPose, fitThumbs, softenGrip } from './hand-pose.js';
// You, as the ADVENTURER body (assets/adventurer.glb, packed from ~/Developer/ADVENTURER by tools/pack-adventurer.mjs):
// the same interface as the placeholder (player/avatar.js createPlaceholderAvatar), so the game swaps one for the other
// once it has loaded. Walking and running are the body's own recorded clips, blended by speed and kept in step with
// it; sitting, lying and swimming are put on the skeleton directly; on a wall every joint comes from the climber
// (player/limbik.js) and the hands from what they're holding (player/grasp.js, player/handhold.js).
import { muzzlePlume, flashAt } from '../render/muzzle.js';
import { recoilMotion } from '../game/weapon-feel.js';
import { landing } from '../sim/landing.js';
import { poseFall } from './fall-pose.js';
import { soldierMotion } from './soldier-motion.js';
import { startStroke, driveStroke } from './point-work.js';
import { haftPose } from './haft-pose.js';
import { bladePose, dropBlade, fitKnifeWrist } from './blade-pose.js';
import { knifePose, knifeStroke } from './knife-pose.js';
import { freeMotion, cadence, plant } from './free-run.js';
import { meleeGaze } from './melee-gaze.js';
import { elbowGuards } from './elbow-guard.js';
import { weaponCarry } from './weapon-carry.js';
import {firearmPose} from './firearm-pose.js';
import { advanceAction, pointMove, HAFT_IMPACT, haftDuration, isKnife } from '../sim/performance.js';
import { copyRig } from '../render/sparring.js';
import { boxingStrikes } from '../render/boxing.js';
import { stabContact } from '../render/impact-wear.js';
import { poseContact } from './pose-contact.js';
import { bootContact } from './grounding.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { captureRest, applyClimbPose, solveLimb } from './limbik.js';
import { captureHand } from './grasp.js';
import { armObject, gripsReady, gripOf } from '../render/weapons.js';
import { supportPattern } from './support-grip.js';
import { Holder } from './hold/grip.js';
import { ARMS } from '../gen/weapons.js';
import { WEAPONS } from '../sim/processes/combat.js';
import { loadMixamo, clipFor, infoOf } from './mixamo.js';
import { adventurerContact } from './contact.js';
import { wear } from './outfit.js';

const GAITS = [['idle', 0], ['walk', 1.45], ['jog', 3.4], ['sprint', 7.05, 6.4]];      // (m/s each clip covers: measured from the feet at load, these if it can't be; and the speed it's the whole of the gait at, if not that: the recorded sprint is your run)
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion();
function setWorldQuat(b, q) { b.parent.getWorldQuaternion(_p).invert(); b.quaternion.copy(_p).multiply(q); b.updateMatrixWorld(true); }
function aim(bone, child, dir) { bone.getWorldPosition(_v); const c = child.getWorldPosition(new THREE.Vector3()).sub(_v).normalize(); _q.setFromUnitVectors(c, dir); bone.getWorldQuaternion(_p); setWorldQuat(bone, _q.multiply(_p).clone()); }

// The armoury, the player and every new squad use one decoded source.
// Never dress the template itself. Bones, material dyes and mixers are private.
const soldierURL = './assets/soldier.glb';
let soldierSource;
export function soldierRig() {
  return soldierSource ??= new GLTFLoader().register(suitImages).loadAsync(soldierURL)
    .catch(error=>{ soldierSource = null; throw error; });
}
async function soldierCopy() {
  const source = await soldierRig();
  const scene = copyRig(source.scene);
  scene.traverse(node=>{
    if (!node.isMesh) return;
    node.material = Array.isArray(node.material) ? node.material.map(m=>m.clone()) : node.material.clone();
  });
  return {scene, animations:(source.preparedClips || source.animations).slice(), prepared:!!source.preparedClips};
}

// look: what's worn (game/outfits.js worn(): a look's file bound to this body's bones, and its dyes); null: the body as its file has it
export async function loadAdventurer(url = './assets/adventurer.glb', look = null, pack = null, soldierId = null) {
  const motion = soldierId == null ? null : soldierMotion(soldierId);
  let motionTime = 0, sightLean = 0;
  const [g] = await Promise.all([pack || (url===soldierURL ? soldierCopy() : new GLTFLoader().register(suitImages).loadAsync(url)), loadMixamo().catch(e => console.warn('recorded clips', e)), gripsReady()]), root = g.scene, by = {};
  // The bare character pack predates the two-handed thrust. Reuse just
  // the soldier animation so the bare rig never falls back to a sword swing.
  if (!pack && url === './assets/adventurer.glb' && !g.animations.some(a => a.name === 'kv_pole_thrust')) {
    try {
      const pole = await new GLTFLoader().loadAsync('./assets/anims/pole-thrust.glb');
      g.animations.push(...pole.animations);
    } catch (error) { console.warn('Bare rig spear animation', error); }
  }
  if (look || root.getObjectByName('Helm')) try { await wear(root, look || {}); } catch (e) { console.warn('outfit', e); }
  else root.traverse(fitThumbs);
  for (const id of ['sprint', 'rifle_walk', 'rifle_run', 'rifle_strafe_l', 'rifle_strafe_r', 'rifle_back', 'strafe_l', 'strafe_r', 'rifle_aim', 'rifle_fire', 'rifle_draw', 'bayonet', 'slash', 'hook', 'grenade', 'hit_a', 'hit_b', 'punched', 'land_hard', 'jump_down', 'get_up', 'dazed', 'death_front', 'death_back', 'death_blast', 'dying', 'prone_fire', 'fight_a', 'fight_b', 'nade_stand', 'nade_crouch', 'jump_run', 'jump_up', 'fall']) { const c = clipFor(id); if (c && !g.animations.some(a => a.name === id)) g.animations.push(c); }      // (the recorded takes: player/mixamo.js)
  root.traverse(o => { if (o.name && !by[o.name]) by[o.name] = o; if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  root.traverse(o => { if (o.isBone) o.userData.q0 = o.quaternion.clone(); });
  // the recorded takes joined to their stances (the character project's holder builds them from the pack's clips: a one-handed weapon's library cuts
  // on the sword stance's feet, the knife stance and stab cut from their take, the two-handed cuts mirrored to the right hand); the body is put back after
  if(!g.prepared){ const p0 = []; root.traverse(o => { if (o.isBone) p0.push([o, o.position.clone()]); }); try { new Holder(root, g.animations); } catch (e) { console.warn('recorded takes', e); }
    for (const [o, p] of p0) { o.position.copy(p); o.quaternion.copy(o.userData.q0); } root.updateMatrixWorld(true); }
  if (!pack && url===soldierURL && !g.prepared) (await soldierRig()).preparedClips = g.animations.slice();
  if(pack?.field) {
    pack.field.clips??=g.animations.slice();
    g.animations=g.animations.filter(c=>/^(idle|walk|jog|sprint|strafe_l|strafe_r|rifle_back|hit_a|hit_b|prone_fire|death_front|death_back|death_blast|dying)$/.test(c.name)
      || (pack.ranged?/^(rifle_|pistol_)/:/^(sword_|knife_|mx_stable|kv_|cut_|slash)/).test(c.name));
  }
  const skinned = []; root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  const body = skinned.find(m => /body/i.test(m.name)) || skinned[0];
  const fing = (f, s) => ['01', '02', '03'].map(k => by[`${f}_${k}_${s}`]);
  const rig = captureRest({ root, pelvis: by.pelvis, spine: [by.spine_01, by.spine_02, by.spine_03], neck: by.neck_01, head: by.head,
    arms: { l: [by.upperarm_l, by.lowerarm_l, by.hand_l], r: [by.upperarm_r, by.lowerarm_r, by.hand_r] }, legs: { l: [by.thigh_l, by.calf_l, by.foot_l], r: [by.thigh_r, by.calf_r, by.foot_r] },
    toe: { l: by.ball_l, r: by.ball_r } });
  rig.handBones = {}; for (const s of ['l', 'r']) rig.handBones[s] = { hand: by['hand_' + s], index: fing('index', s), middle: fing('middle', s), ring: fing('ring', s), pinky: fing('pinky', s), thumb: fing('thumb', s) };
  const freeHands = [handPose(by.hand_r), handPose(by.hand_l)];
  const flesh = skinned.filter(m => /body|glove/i.test(m.name)); rig.hands = { l: captureHand(rig, 'l', flesh), r: captureHand(rig, 'r', flesh) };      // (in gloves, the glove is the surface that grips)
  // the clips, and how fast each one walks (the planted foot's travel against the hips, over a cycle)
  const mixer = new THREE.AnimationMixer(root), clip = n => g.animations.find(a => a.name === n), act = {};
  if (clip('td_fight_a')) g.animations.push(...boxingStrikes(root,clip('td_fight_a')));
  for (const a of g.animations) { act[a.name] = mixer.clipAction(a); }
  const speedOf = name => { const c = clip(name); if (!c) return 0; const A = mixer.clipAction(c); A.play(); A.weight = 1; let lo = Infinity, hi = -Infinity; for (let i = 0; i <= 24; i++) { mixer.setTime(c.duration * i / 24); root.updateMatrixWorld(true); const z = by.ball_l.getWorldPosition(_v).z - by.pelvis.getWorldPosition(new THREE.Vector3()).z; lo = Math.min(lo, z); hi = Math.max(hi, z); } A.stop(); return (hi - lo) / (c.duration / 2); };
  const gaits = GAITS.map(([n, v, at]) => { const m = n === 'idle' ? 0 : speedOf(n), V = m > 0.5 && m < 12 ? m : v; return { n, v: V, at: at ?? V, a: act[n] }; }).filter(x => x.a);
  for (const b of Object.values(by)) if (b.isBone) b.quaternion.copy(b.userData.q0);
  // the idle pose's joints, each against its parent: what the climber keeps the torso, neck, head and collarbones at, so the body is the same shape on a wall as standing
  if (act.idle) { const A = act.idle; A.play(); A.weight = 1; mixer.setTime(0); root.updateMatrixWorld(true); for (const b of Object.values(by)) if (b.isBone) b.userData.qi = b.quaternion.clone(); A.stop(); for (const b of Object.values(by)) if (b.isBone) b.quaternion.copy(b.userData.q0); }
  rig.clavicles = { l: by.clavicle_l, r: by.clavicle_r };
  for (const G of gaits) { G.a.play(); G.a.weight = 0; G.a.enabled = true; }
  if (motion) {
    for (const action of [act.idle, act.rifle_aim, act.pistol_idle]) {
      if (!action) continue;
      action.time = motion.rest * action.getClip().duration;
      action.timeScale = motion.tempo;
    }
  }
  const mats = []; root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { if (!mats.includes(m)) { m.userData.t0 = m.transparent; m.userData.d0 = m.depthWrite; mats.push(m); } } });
  let opacity = 1, onWall = false, phase = motion?.step ?? 0, oneShot = null, heldId = null, aimIdle = null, gunUp = 0, gunTarget = 0, gunPitch = 0, ranged = false, crouchK = 0, moveAng = 0, guard = false, long = false, prone = false, proneFire = 0, firing = 0, side = 0;
  // The recorded takes (player/mixamo.js) played over the body: a stretch of one (from..to s, at a rate), the whole body or the upper half, weighted, eased in and out;
  // held on its last frame (a death), or let go. still: the hips kept over the feet (a stumble or a landing mustn't carry the body off from where you are).
  const takes = [], AIR = /^(jump_|fall$)/; let jumping = false;
  const play = (id, o = {}) => { const c = clip(id); if (!c) return null; let A = o.upper ? (upperActs[id] ||= upperOf(id)) : act[id]; if (!A) return null;
    if (takes.some(T => T.A === A)) {
      const alt = altActs[id + (o.upper ? ':upper' : '')] ||= [];
      A = alt.find(action => !takes.some(take => take.A === action)) || (alt.push(mixer.clipAction(A.getClip().clone())), alt.at(-1));
    }
    for (const T of takes) if (T.A === A || T.id === id || (!o.upper && !T.upper && !T.hold)) T.out = true;
    const T = { id, A, from: o.from || 0, t: o.from || 0, to: o.to ?? c.duration, rate: o.rate || 1, w: o.w ?? 1, k: 0, upper: !!o.upper, hold: !!o.hold, still: !!o.still, loop: !!o.loop, flat: !!o.flat, fast: !!o.fast, out: false, done: o.done || null };
    A.play(); A.enabled = true; A.timeScale = 0; A.weight = 0; takes.push(T); return T; };
  const upperActs = {}, altActs = {};
  const accents = new Map();
  function accent(take) {
    if (accents.has(take.id)) return accents.get(take.id);
    const tracks = clip(take.id).tracks.filter(part => /^(spine_03|upperarm_[lr]|lowerarm_[lr])\.quaternion$/.test(part.name));
    const curves = tracks.map(part => part.createInterpolant());
    const a = new THREE.Quaternion(), b = a.clone();
    const length = take.to - take.from;
    let best = 0, time = take.from + length * 0.42;
    for (let s = 0.21; s <= 0.64; s += 0.015) {
      const t = take.from + length * s;
      let energy = 0;
      for (const curve of curves) {
        a.fromArray(curve.evaluate(t - 0.04));
        b.fromArray(curve.evaluate(t + 0.04));
        energy += a.angleTo(b);
      }
      energy *= 1 - 4 * (s - 0.39) ** 2;
      if (energy > best) { best = energy; time = t; }
    }
    accents.set(take.id, time);
    return time;
  }
  function gesture(take, notify) {
    if (!take) return false;
    take.swing = true;
    take.end = take.to;
    const boxing = take.id.startsWith('box_');
    const time = take.knife || take.pointWork ? take.impact : boxing ? .36 : fitBlade
      ? take.from + (take.haft ? HAFT_IMPACT : .5) * (take.to - take.from)
      : accent(take);
    if (!take.haft) take.rate = Math.max(take.rate, Math.min(2.2, (time - take.from) / 0.45));
    if (notify?.model) {
      if (take.knife || (take.pointWork && !take.sword))
        take.focus = notify.model()?.getObjectByName?.('neck_01');
      const prop = held.children[0];
      take.touch = take.pierce ? actor => stabContact(actor, prop) : boxing ? poseContact(null,[take.id === 'box_jab' ? by.hand_l : by.hand_r])
        : poseContact(prop, take.knife ? [by.hand_r] : [by.hand_r, by.hand_l]);
      take.notify = notify;
      take.startCheck = take.pointWork ? time - (take.sweep || take.cut ? .082 : .009) : take.knife ? time - .098 : take.from + (take.haft ? (take.to - take.from) * .33 : (time - take.from) * .49);
    } else if (notify) take.contact = { time, notify, pending: true, hold: 0 };
    return true;
  }
  const fullK = () => takes.reduce((m, T) => T.upper ? m : Math.max(m, T.k * T.w), 0);
  function stepTakes(dt) {
    for (const T of takes) { if (!T.out) { T.t += advanceAction(T, dt) * T.rate; if (T.t >= T.to) { if (T.loop) T.t = T.t - T.to + (T.from || 0); else if (T.hold) T.t = T.to - 1e-3; else { T.t = T.to - 1e-3; T.out = true; T.done?.(); } } }
      if (T.swing && !T.out) {
        const elapsed = (T.t - T.from) / T.rate, remaining = (T.to - T.t) / T.rate;
        T.k = THREE.MathUtils.smoothstep(elapsed, 0, 0.14) * THREE.MathUtils.smoothstep(remaining, 0, T.haft ? (T.end-T.from)/T.rate*.32 : T.pointWork ? .10 : .23);
      } else T.k = Math.max(0, Math.min(1, T.k + (T.out ? -1 : 1) * dt * (T.fast ? 16 : T.hold && !T.loop ? 4 : 7)));
      if (!T.A) continue; // Procedural strokes have no mixer action.
      T.A.time = T.t; T.A.weight = T.k * T.w * (T.upper ? 4 : 1); }
    for (let i = takes.length - 1; i >= 0; i--) {
      const take = takes[i];
      if (!take.out || take.k > 0) continue;
      if (take.A) { take.A.weight = 0; take.A.stop(); }
      takes.splice(i, 1);
    }
  }
  const stillHips = () => { const k = takes.reduce((m, T) => T.still ? Math.max(m, T.k) : m, 0); if (k <= 0 || !pelvis0) return; const P = by.pelvis.position, up = upAxis;
    for (const a of ['x', 'y', 'z']) if (a !== up) P[a] += (pelvis0[a] - P[a]) * k;
    for (const T of takes) if (T.flat) P[up] += (pelvis0[up] - P[up]) * T.k * T.w; };      // (flat: the hips at standing height, the clip's own rise and fall left out: a jump that was recorded off a ledge, flown here by the jump you made)
  const pelvis0 = by.pelvis?.position.clone(), upAxis = pelvis0 ? ['x', 'y', 'z'].reduce((m, a) => Math.abs(pelvis0[a]) > Math.abs(pelvis0[m]) ? a : m, 'x') : 'y';      // (the pelvis's height is along whichever of its axes it stands furthest out on)
  // the gun up to the eye: the aiming clips' upper body only (spine, arms, head), laid over whatever the legs are doing, turned up or down
  // with where you look. (Weighted well over the gait's 1 so the arms hold the gun, not swing.)
  const UPPER = /^(spine|neck|head|jaw|eye|clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb|socket_(hand|forearm|shoulder|chest|head))/;
  const upperOf = n => { const c = clip(n); if (!c) return null; const A = mixer.clipAction(new THREE.AnimationClip(n + '_upper', c.duration, c.tracks.filter(t => UPPER.test(t.name.split('.')[0])))); A.play(); A.weight = 0; return A; };
  // Keep the recorded shoulders, elbows and head of the rifle takes on
  // moving characters. Locomotion below the waist remains terrain driven.
  const rifleTakes=['walk','run','back','strafe_l','strafe_r','aim','fire'].map(key=>{
    const action=upperOf('rifle_'+key);
    if(action)action.timeScale=0;
    return {key,action};
  });
  let stridePhase = phase;
  if (motion) {
    const aim = rifleTakes.find(t => t.key === 'aim').action;
    if (aim) aim.time = motion.rest * aim.getClip().duration;
  }
  function rifleMotion(dt,speed,pose,fallen){
    const on=long&&!pose&&!prone&&!fallen;
    const stride=THREE.MathUtils.smoothstep(speed,1.5,4.2);
    // Sample the gait already playing on the legs. A separate distance
    // clock lets the support arm drift half a stride away from the foot.
    stridePhase=dirGaits.back?.weight>.5 || dirGaits.l?.weight>.5 || dirGaits.r?.weight>.5 ? dirPh : phase;
    const aim=THREE.MathUtils.smoothstep(gunUp,0,1),running=stride*(1-aim);
    const direction=speed<.3?'walk':Math.cos(moveAng)<-.55?'back':Math.abs(Math.sin(moveAng))>.75?(Math.sin(moveAng)>0?'strafe_l':'strafe_r'):'walk';
    const fire=.16*THREE.MathUtils.smoothstep(firing,0,.15);
    const moving=THREE.MathUtils.smoothstep(speed,.12,1.6);
    const hold=aim*(1-.21*moving);
    for(const {action,key} of rifleTakes){
      if(!action)continue;
      const weight=key==='aim'?hold*(1-fire):key==='fire'?hold*fire:key==='run'?running:key===direction?1-hold-running:0;
      const w=on?weight*(1-fullK())*9:0;
      action.weight=THREE.MathUtils.damp(action.weight,w,16,dt);
      if(!on||action.weight<.0001)action.weight=0;
      action.time=key==='fire'?Math.min(.35-firing,action.getClip().duration):key==='aim'?(action.time+dt*(motion?.tempo ?? 1))%action.getClip().duration:stridePhase*action.getClip().duration;
    }
  }
  const pistolAim = upperOf('pistol_aim');
  const socket = by.socket_hand_r || by.hand_r, held = new THREE.Group(); socket.add(held);
  // the stored grips of what's held (r: the hand it's in, l: the other on it), and putting them on: a hand that holds a thing one-handed is turned so the
  // thing points as the stance means it to (the stances were made for a thing lying square in the hand; a stored grip lies it as a hand really holds it)
  const stored = { r: null, l: null }, _gq = new THREE.Quaternion();
  // what's fought with how (the recorded takes of each kind of thing, those that are in the pack): its stance, and its blows in the order they're thrown
  const FIGHT = { sword: { idle: 'sword_idle', blows: ['mx_stable_sword_inward_slash_sw', 'cut_lunge_sw', 'cut_double_sw', 'cut_combo_sw'] }, knife: { idle: 'knife_ready' },
    great: { idle: 'sword_guard_r', blows: ['cut_a_g', 'cut_b_g', 'cut_c_g'], two: true, hilt: true }, pole: { idle: 'kv_pole_thrust', still: true, blows: ['kv_pole_thrust'], two: true } };
  const fightOf = id => { const A = ARMS[id]; if (!A || A.ranged) return null; const k = A.form === 'lance' ? 'pole' : A.two ? 'great' : isKnife(A) ? 'knife' : 'sword', F = FIGHT[k];
    if (k === 'knife') return { ...F, kind: k };
    // Both body packs include the standing cuts. Only some packs include
    // the travelling one-handed takes, whose root spins away from the target.
    const useBlade = A.form === 'blade' && FIGHT.great.blows.every(n => clip(n));
    const haft = haftDuration(A) > 0;
    const blows = (useBlade || haft ? FIGHT.great : F).blows.filter(n => clip(n));
    return blows.length && clip(F.idle) ? { ...F, kind: k, blows, useBlade, haft } : null; };
  // the left hand onto its stored grip on what the right hand holds (a greatsword's hilt, a hammer's haft): its socket where the thing wants it, the arm after it
  const leftOn = k => { const gun = held.children[0], S = by.socket_hand_l; if (!gun || !stored.l || !S || !by.upperarm_l) return; root.updateMatrixWorld(true);
    const gq = gun.getWorldQuaternion(new THREE.Quaternion()), gp = gun.getWorldPosition(new THREE.Vector3()), oq = new THREE.Quaternion().fromArray(stored.l.q), op = new THREE.Vector3().fromArray(stored.l.p);
    const sq = gq.multiply(oq.invert()), sp = gp.sub(op.applyQuaternion(sq)), hqW = sq.clone().multiply(S.quaternion.clone().invert()), wl = by.hand_l.getWorldPosition(new THREE.Vector3()).lerp(sp.sub(S.position.clone().applyQuaternion(hqW)), k);
    const shL = by.upperarm_l.getWorldPosition(new THREE.Vector3()), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())), left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    solveLimb(by.upperarm_l, by.lowerarm_l, by.hand_l, wl, shL.clone().addScaledVector(UP, -0.8).addScaledVector(left, 0.35).addScaledVector(fwd, 0.1));
    const q0 = by.hand_l.getWorldQuaternion(new THREE.Quaternion()); setWorldQuat(by.hand_l, q0.slerp(hqW, k)); };
  let knifeReady = 0, knifeHold = 0;
  // The fall ends before the casualty is removed. Keep the prop until
  // the actor is reused, even if its landing was fast-forwarded.
  let droppedBlade = null;
  let fitBlade = null, fitPole = null, fallingBlade = null, fight = null, blowN = 0, fightUp = null, graspTime = 0;
  // the thing in the hand: as its stored grip has it; or (laid) square in the hand with its grip point there, for when it's laid along the line between the two hands
  const seatOffset = new THREE.Vector3(), neutral = new THREE.Quaternion();
  const seat = weight => {
    const prop = held.children[0];
    if (!prop?.userData.meta?.adv || !stored.r) return;
    seatOffset.fromArray(prop.userData.meta.grip).negate();
    prop.position.fromArray(stored.r.p).lerp(seatOffset, weight);
    prop.quaternion.fromArray(stored.r.q).slerp(neutral, weight);
  };
  const closeHand = (G, k) => { if (!G) return; for (const n in G.fingers) { const b = by[n]; if (!b) continue; _gq.fromArray(G.fingers[n]); if (k >= 0.999) b.quaternion.copy(_gq); else b.quaternion.slerp(_gq, k); } };
  const squareHand = () => { const G = stored.r, h = by.hand_r; if (!G || !h || socket === h) return; root.updateMatrixWorld(true);
    const sw = socket.getWorldQuaternion(new THREE.Quaternion()), want = sw.multiply(_gq.fromArray(G.q).invert()).multiply(socket.quaternion.clone().invert()); setWorldQuat(h, want); };
  const dirGaits = { back: act.rifle_back, l: act.strafe_l, r: act.strafe_r }; for (const A of Object.values(dirGaits)) if (A) { A.play(); A.weight = 0; A.timeScale = 0; }
  let dirPh = phase, guardUp = null; setTimeout(() => { guardUp = upperOf('strafe_l'); if (guardUp) guardUp.timeScale = 0; }, 0);
  let locomotion, freeStride = 0, plantOffset = null;
  let verticalSpeed = null, boostWeight = 0;
  const setGait = (speed, dt) => {      // the two clips either side of this speed, in step with it; going backwards with a long gun, or sideways with your fists up, their own clips
    const back = (long || guard || fitBlade) && speed > 0.35 && Math.cos(moveAng) < -0.55 ? 1 : 0, sideways = (pack?.field || fitBlade || guard && !ranged) && speed > 0.35 && Math.abs(Math.sin(moveAng)) > 0.75 ? (Math.sin(moveAng) > 0 ? 'l' : 'r') : null;
    const D = back ? dirGaits.back : sideways ? dirGaits[sideways] : null;
    for (const [k, A] of Object.entries(dirGaits)) if (A) { const w = A === D ? 1 : 0; A.weight += (w - A.weight) * Math.min(1, dt * 10); }
    // backing off with your fists up: the walk back's legs, the boxer's guard above them
    if (guardUp) { guardUp.time = 0.3; guardUp.weight += ((back && guard ? 4 : 0) - guardUp.weight) * Math.min(1, dt * 10); }
    if (D) { const I = infoOf(back ? 'rifle_back' : 'strafe_' + sideways); dirPh = (dirPh + dt * speed / Math.max(0.5, I?.speed || 1) / D.getClip().duration) % 1; D.time = dirPh * D.getClip().duration; for (const G of gaits) G.a.weight += (0 - G.a.weight) * Math.min(1, dt * 10); return; }
    let i = 0; while (i < gaits.length - 2 && speed > gaits[i + 1].at) i++;
    const A = gaits[i], B = gaits[i + 1], f = B ? THREE.MathUtils.clamp((speed - A.at) / (B.at - A.at), 0, 1) : 0;
    for (const G of gaits) { const w = G === A ? 1 - f : G === B ? f : 0; G.a.weight += (w - G.a.weight) * Math.min(1, dt * 10); }
    const cyc = B && B.n !== 'idle' ? (A.n === 'idle' ? B : (f > 0.5 ? B : A)) : null;
    if (cyc && speed > .05) {
      const recorded = speed / (cyc.v * cyc.a.getClip().duration);
      const frequency = freeStride ? THREE.MathUtils.lerp(recorded, cadence(speed), freeStride) : recorded;
      // Keep the supporting foot consistent as the dominant clip changes.
      // Only change the phase reference while the run fully owns the legs.
      if (freeStride && plantOffset == null) plantOffset = plant[cyc.n];
      if (freeStride === 1 && plantOffset !== plant[cyc.n]) {
        phase = (1 + phase + plant[cyc.n] - plantOffset) % 1;
        plantOffset = plant[cyc.n];
      }
      phase = (phase + dt * frequency) % 1;
      for (const G of gaits) if (G.n !== 'idle') {
        // Take the short way around the loop when blending back to the
        // original weapon or walking rhythm.
        const delta = freeStride ? (1.5 + plant[G.n] - plantOffset) % 1 - .5 : 0;
        const sample = freeStride ? (1 + phase + delta * freeStride) % 1 : phase;
        G.a.time = sample * G.a.getClip().duration;
        G.a.timeScale = 0;
      }
    }
  };
  // A long gun in the shoulder: the butt in the pocket inside the right shoulder, the bore along the line you're looking down,
  // a hand's width under the eye; the right hand on the grip with its elbow out and down, the left under the handguard with
  // its elbow under the gun. (How it's done by real riflemen: stock in the pocket, cheek on the stock, support elbow down.)
  const UP = new THREE.Vector3(0, 1, 0), wq = new THREE.Quaternion(), wq2 = new THREE.Quaternion();
  const setWorldQuat = (b, q) => { b.parent.getWorldQuaternion(wq2).invert(); b.quaternion.copy(wq2.multiply(q)); b.updateMatrixWorld(true); };
  const recoil=recoilMotion();
  let presentation = null;
  let kick=0, shotAge=Infinity, plume=null, shotIndex=0;
  function shoulderGun(k) {
    const gun = held.children[0], meta = gun?.userData.meta; if (!meta?.two || !by.upperarm_r) return;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(wq)); fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, UP).normalize(), pitch = gunPitch * 0.85 - kick;
    const D = fwd.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, -Math.sin(pitch)).normalize();
    const sh = by.upperarm_r.getWorldPosition(new THREE.Vector3()), shL = by.upperarm_l.getWorldPosition(new THREE.Vector3());
    // the butt in the pocket between the shoulder joint and the collarbone, the shoulder hitched up a little to meet it; the bore through it
    const pocket = sh.clone().addScaledVector(right, -0.075).addScaledVector(fwd, 0.08 - kick*.32).addScaledVector(UP, 0.05);
    if (gun.userData.butt == null) { const b = new THREE.Box3(); gun.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox); } }); gun.userData.butt = Math.max(0.12, -b.min.z); }      // (the butt: how far the stock reaches back behind the grip)
    const grip = pocket.clone().addScaledVector(D, gun.userData.butt + 0.01).addScaledVector(UP, -(gun.userData.drop ?? 0.06));
    // the gun's frame: +z down the bore, +y up
    const X = new THREE.Vector3().crossVectors(UP, D).normalize(), Y = new THREE.Vector3().crossVectors(D, X), Qg = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, D));
    // the right hand turned so the gun lies that way, then the arm put so the palm's on the grip
    const hand = by.hand_r, hq = hand.getWorldQuaternion(new THREE.Quaternion()), gq = gun.getWorldQuaternion(new THREE.Quaternion()), off = hq.clone().invert().multiply(gq);
    const hq1 = hq.clone().slerp(Qg.clone().multiply(off.clone().invert()), k), hp = hand.getWorldPosition(new THREE.Vector3()), gp = gun.getWorldPosition(new THREE.Vector3());
    const v = gp.sub(hp).applyQuaternion(hq1.clone().multiply(hq.clone().invert())), wrist = hp.clone().lerp(grip.clone().sub(v), k);
    solveLimb(by.upperarm_r, by.lowerarm_r, hand, wrist, sh.clone().addScaledVector(UP, -0.7).addScaledVector(right, 0.55).addScaledVector(fwd, -0.15));
    setWorldQuat(hand, hq1);
    // the left hand under the handguard: palm up against it, the fingers round it from the left and over the top
    // the left hand where its stored grip has it on this weapon (render/weapons.js gripOf): the socket put where the weapon wants it, the arm following
    if (stored.l && by.upperarm_l && by.socket_hand_l) { root.updateMatrixWorld(true); const S = by.socket_hand_l, gq2 = gun.getWorldQuaternion(new THREE.Quaternion()), gp2 = gun.getWorldPosition(new THREE.Vector3());
      const oq = new THREE.Quaternion().fromArray(stored.l.q), op = new THREE.Vector3().fromArray(stored.l.p), sq = gq2.clone().multiply(oq.clone().invert()), sp = gp2.clone().sub(op.clone().applyQuaternion(sq));      // (socket: weapon = socket × offset)
      const hqW = sq.clone().multiply(S.quaternion.clone().invert()), wl0 = by.hand_l.getWorldPosition(new THREE.Vector3()), wl = wl0.clone().lerp(sp.clone().sub(S.position.clone().applyQuaternion(hqW)), k), hq0 = by.hand_l.getWorldQuaternion(new THREE.Quaternion());
      solveLimb(by.upperarm_l, by.lowerarm_l, by.hand_l, wl, shL.clone().addScaledVector(UP, -1).addScaledVector(right, 0.1).addScaledVector(fwd, 0.2));
      setWorldQuat(by.hand_l, hq0.slerp(hqW, k)); }
    else if (meta.off && by.upperarm_l && handAxes.l) { root.updateMatrixWorld(true); const o = gun.localToWorld(new THREE.Vector3(...meta.off)), A = handAxes.l;
      const F = right.clone().multiplyScalar(0.55).addScaledVector(D, 0.3).addScaledVector(UP, 0.6).normalize(), N0 = UP.clone().multiplyScalar(0.8).addScaledVector(right, 0.35), N = N0.addScaledVector(F, -N0.dot(F)).normalize();
      const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, N, new THREE.Vector3().crossVectors(F, N))).multiply(A.frame.clone().invert());
      const hq0 = by.hand_l.getWorldQuaternion(new THREE.Quaternion()), hq = hq0.clone().slerp(want, k);
      // the palm's middle 3 cm under the handguard's middle: the wrist is back from it along the hand
      const palm = A.palm.clone().applyQuaternion(hq), wl = by.hand_l.getWorldPosition(new THREE.Vector3()).lerp(o.addScaledVector(UP, -0.022).addScaledVector(right, -0.012).sub(palm), k);
      solveLimb(by.upperarm_l, by.lowerarm_l, by.hand_l, wl, shL.clone().addScaledVector(UP, -1).addScaledVector(right, 0.1).addScaledVector(fwd, 0.2));
      setWorldQuat(by.hand_l, hq); }
    if(prone) return;
    // the head down and over onto the stock, the right eye behind the sights
    for (const [b, f, r] of [[by.spine_03, 0.08, 0.04], [by.neck_01, 0.3, 0.1], [by.head, 0.22, 0.16]]) if (b) { const q0 = b.getWorldQuaternion(new THREE.Quaternion()), tilt = new THREE.Quaternion().setFromAxisAngle(right, -f * k).multiply(new THREE.Quaternion().setFromAxisAngle(fwd, r * k)); setWorldQuat(b, tilt.multiply(q0)); b.updateMatrixWorld(true); }
  }
  // A long gun carried at your side when it isn't up: the right arm hanging a little out from the leg, the hand round the grip, the
  // gun lying forward and down along the thigh, the stock back past the hip. The hand's grip on the gun is the one it aims with
  // (the gun doesn't move in the hand); the wrist turns to lie it so. shoulderGun takes it from here up to the shoulder.
  function sideCarry() {
    const gun = held.children[0]; if (!gun || !by.upperarm_r) return; root.updateMatrixWorld(true);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(wq)); fwd.y = 0; fwd.normalize(); const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
    const sh = by.upperarm_r.getWorldPosition(new THREE.Vector3()), hand = by.hand_r;
    const off = hand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(gun.getWorldQuaternion(new THREE.Quaternion()));
    solveLimb(by.upperarm_r, by.lowerarm_r, hand, sh.clone().addScaledVector(UP, -0.56).addScaledVector(right, 0.13).addScaledVector(fwd, 0.07), sh.clone().addScaledVector(UP, -0.3).addScaledVector(fwd, -0.6).addScaledVector(right, 0.2));
    const a = 0.5, D = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(UP, -Math.sin(a)).addScaledVector(right, 0.06).normalize();
    const X = new THREE.Vector3().crossVectors(UP, D).normalize(), Y = new THREE.Vector3().crossVectors(D, X), Qg = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, D));
    setWorldQuat(hand, Qg.multiply(off.invert()));
  }
  // A thing carried while you move, or in the air: where its grip is from the middle of the shoulders ([to your right, up, forward], m) and where it
  // points, at a walk and at a run. A long gun low across the front, then up across the chest (port arms) at a run; a heavy one level at the hip; a
  // pistol low in front of you; a blade low at your side, trailing behind at a run; a hammer or a great blade up across the chest; a hammer or a long axe (the right hand
  // up under its head, the left at the butt) from the left hip up to the right shoulder; a pole slanted forward and up, the right hand back at the hip. Things for two hands have the left on its stored grip throughout. mix: how much of the gait's own arm swing shows.
  const CARRY = {
    long: [{ g: [0.13, -0.42, 0.2], d: [-0.42, -0.5, 0.76] }, { g: [0.16, -0.38, 0.2], d: [-0.72, 0.4, 0.45] }],
    heavy: [{ g: [0.2, -0.46, 0.1], d: [-0.12, -0.12, 1] }, { g: [0.2, -0.42, 0.12], d: [-0.3, 0.12, 0.95] }],
    pistol: [{ g: [0.2, -0.43, 0.2], d: [0, -0.55, 0.83], mix: 0.3 }, { g: [0.19, -0.33, 0.24], d: [-0.05, -0.3, 0.95], mix: 0.4 }],
    blade: [{ g: [0.27, -0.55, 0.12], d: [0.1, -0.25, 0.96], mix: 0.35 }, { g: [0.3, -0.5, 0], d: [0.3, -0.35, -0.89], mix: 0.4 }],
    great: [{ g: [0.1, -0.52, 0.2], d: [-0.6, 0.72, 0.3] }, { g: [0.1, -0.47, 0.2], d: [-0.66, 0.62, 0.34] }],
    haft: [{ g: [-0.2, -0.54, 0.16], d: [0.6, 0.72, 0.22] }, { g: [-0.2, -0.5, 0.18], d: [0.62, 0.66, 0.26] }],
    pole: [{ g: [0.17, -0.47, 0.1], d: [-0.33, 0.26, 0.9] }, { g: [0.17, -0.42, 0.12], d: [-0.4, 0.36, 0.84] }] };
  const carryKind = () => { const W = heldId && WEAPONS[heldId]; if (!W || heldId === 'fists' || !held.children[0]) return null;
    return W.ranged ? (W.two ? (W.form === 'heavy' ? 'heavy' : 'long') : 'pistol') : W.form === 'lance' ? 'pole' : W.two ? (handUp() > 0.3 ? 'haft' : 'great') : 'blade'; };
  // how far up the thing the right hand is from the left, by their stored grips (a hammer's is under the head, a great blade's on the hilt by the other)
  const _hz = g => new THREE.Vector3().fromArray(g.p).applyQuaternion(_gq.fromArray(g.q).invert()).z, handUp = () => stored.r && stored.l ? _hz(stored.l) - _hz(stored.r) : 0;
  let carryK = 0, runK = 0, airK = 0;
  function carry(kind, k, run) {
    const gun = held.children[0], P = CARRY[kind]; if (!gun || !P || !by.upperarm_r || !by.upperarm_l || k < 0.01) return;
    held.quaternion.identity(); root.updateMatrixWorld(true);
    const fwd0 = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(wq)); fwd0.y = 0; fwd0.normalize();
    const sh = by.upperarm_r.getWorldPosition(new THREE.Vector3()), shL = by.upperarm_l.getWorldPosition(new THREE.Vector3());
    // (the frame: a third the way your shoulders are turned, the rest the way you're going, so a thing in two hands goes with the trunk without being thrown about by it)
    const across = sh.clone().sub(shL); across.y = 0; across.normalize(); const right = new THREE.Vector3().crossVectors(fwd0, UP).normalize().addScaledVector(across, 0.5).normalize(), fwd = new THREE.Vector3().crossVectors(UP, right);
    const C = sh.clone().add(shL).multiplyScalar(0.5), L = (a, b) => a + (b - a) * run, at = (i, o) => o.addScaledVector(right, L(P[0][i][0], P[1][i][0])).addScaledVector(UP, L(P[0][i][1], P[1][i][1])).addScaledVector(fwd, L(P[0][i][2], P[1][i][2]));
    const G = at('g', C.clone()).addScaledVector(UP, 0.07 * airK).addScaledVector(fwd, 0.06 * airK), D = at('d', new THREE.Vector3()).normalize(), mix = L(P[0].mix || 0, P[1].mix || 0);
    const X = new THREE.Vector3().crossVectors(UP, D).normalize(), Y = new THREE.Vector3().crossVectors(D, X), Qg = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, D));
    const hand = by.hand_r, hq = hand.getWorldQuaternion(new THREE.Quaternion()), off = hq.clone().invert().multiply(gun.getWorldQuaternion(new THREE.Quaternion()));
    const hq1 = hq.clone().slerp(Qg.multiply(off.invert()), k), hp = hand.getWorldPosition(new THREE.Vector3()), v = gun.getWorldPosition(new THREE.Vector3()).sub(hp).applyQuaternion(hq1.clone().multiply(hq.clone().invert()));
    solveLimb(by.upperarm_r, by.lowerarm_r, hand, hp.clone().lerp(G.sub(v), k * (1 - mix)), sh.clone().addScaledVector(UP, -0.5).addScaledVector(right, 0.5).addScaledVector(fwd, -0.4));
    setWorldQuat(hand, hq1);
    if (stored.l && !P[0].mix) leftOn(k);
  }
  // Crouched: the hips down and back, the feet where they were (the legs bent to reach them, knees out over the toes), the back
  // bent forward over them, the way a rifleman crouches behind cover or moves low.
  function crouchLegs(k) {
    if (!by.pelvis || !by.thigh_l) return; root.updateMatrixWorld(true);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(wq)); fwd.y = 0; fwd.normalize(); const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
    const feet = ['l', 'r'].map(s => ({ s, p: by['foot_' + s].getWorldPosition(new THREE.Vector3()), q: by['foot_' + s].getWorldQuaternion(new THREE.Quaternion()) }));
    const pw = by.pelvis.getWorldPosition(new THREE.Vector3()).addScaledVector(UP, -0.4 * k).addScaledVector(fwd, -0.1 * k);
    // Shift weight between the planted feet. Solve both legs to the original
    // ankle targets so a wider knee angle does not spread the boots.
    if (motion) pw.addScaledVector(right, motion.hipShift * k);
    by.pelvis.position.copy(by.pelvis.parent.worldToLocal(pw)); by.pelvis.updateMatrixWorld(true);
    for (const F of feet) { const th = by['thigh_' + F.s], side = F.s === 'l' ? -1 : 1, pole = th.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, 1.2).addScaledVector(right, side * (motion?.kneeSpread ?? 0.25));
      solveLimb(th, by['calf_' + F.s], by['foot_' + F.s], F.p, pole); setWorldQuat(by['foot_' + F.s], F.q); }
    if (by.spine_01) { const q = by.spine_01.getWorldQuaternion(new THREE.Quaternion()); setWorldQuat(by.spine_01, new THREE.Quaternion().setFromAxisAngle(right, -(motion?.crouchLean ?? 0.32) * k).multiply(q)); }
    if (by.neck_01) { const q = by.neck_01.getWorldQuaternion(new THREE.Quaternion()); setWorldQuat(by.neck_01, new THREE.Quaternion().setFromAxisAngle(right, 0.22 * k).multiply(q)); }      // (head back up, eyes level)
  }
  const handAxes = {};
  { root.updateMatrixWorld(true); for (const s of ['l', 'r']) { const h = by['hand_' + s], m = by['middle_01_' + s], i = by['index_01_' + s], pk = by['pinky_01_' + s]; if (!h || !m || !i || !pk) continue;
    const hp = h.getWorldPosition(new THREE.Vector3()), hq = h.getWorldQuaternion(new THREE.Quaternion()).invert(), loc = b => b.getWorldPosition(new THREE.Vector3()).sub(hp).applyQuaternion(hq);
    const F = loc(m).normalize(), across = loc(i).sub(loc(pk)).normalize(), N = new THREE.Vector3().crossVectors(across, F).multiplyScalar(s === 'l' ? 1 : -1); N.addScaledVector(F, -N.dot(F)).normalize();
    handAxes[s] = { frame: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, N, new THREE.Vector3().crossVectors(F, N))), palm: loc(m).multiplyScalar(0.55).addScaledVector(N, 0.025) }; } }
  const fitGun=firearmPose(by,root,motion,freeHands[1]);
  // Apply the small posture changes in the actor's facing frame. The mixer
  // snapshot above the additive layer keeps these rotations from accumulating.
  const basis = new THREE.Quaternion(), inverseBasis = basis.clone(), deltaQ = basis.clone(), localTurn = new THREE.Euler();
  function posture(bone, pitch, yaw, roll) {
    if (!bone) return;
    deltaQ.setFromEuler(localTurn.set(pitch, yaw, roll, 'YXZ'));
    deltaQ.premultiply(basis).multiply(inverseBasis).multiply(bone.getWorldQuaternion(wq));
    setWorldQuat(bone, deltaQ);
  }
  const contact = adventurerContact(by); let contactQ = null, airT = 0, lastSpeed = 0;
  let groundBoots, hammerAge = Infinity;
  const sampledPose = Object.values(by).filter(b => b.isBone).map(b => [b, b.userData.q0.clone()]);
  const sampledHips = pelvis0?.clone();
  const resetBones = () => { for (const [bone, q] of sampledPose) bone.quaternion.copy(q); if (sampledHips) by.pelvis.position.copy(sampledHips); };
  let mounts;
  const fitGuards = elbowGuards(by);
  let lookAhead;
  const api = {
    object: root, rig, isPlaceholder: false,
    streetClips: g.animations.filter(clip => /^(idle|walk|box_jab|box_cross|td_fight_a)$/.test(clip.name)),
    // world hooks for the hands: what to probe, and how to get from render space back to the world
    setWorld(probe, fromRender) { rig.probe = probe; rig.fromRender = fromRender; },
    // the ground and the walls, for the takes to stop against (player/contact.js): { floor(x, y, z), solid(x, y, z) } in render space
    setContact(q) { contactQ = q; },
    // on a wall, over a ledge, a stone, a vault: the IK puts every joint (player/limbik.js); the hands are on what you're climbing, so what
    // was in them goes on you: a long gun slung across the back, muzzle up over the left shoulder; a sidearm at the back of the belt and a blade at the hip
    climb(pose, toRender, o = {}) { onWall = true; root.position.set(0, 0, 0); applyClimbPose(rig, pose, toRender);
      if (o.sling !== false && held.children.length && by.spine_03) {
        root.updateMatrixWorld(true);
        const gun=held.children[0], point=b=>b.getWorldPosition(new THREE.Vector3());
        const hip=point(by.pelvis),chest=point(by.spine_03);
        const U=point(by.neck_01).sub(hip).normalize();
        const Rt=point(by.upperarm_r).sub(point(by.upperarm_l)).projectOnPlane(U).normalize();
        const back=new THREE.Vector3().crossVectors(Rt,U).normalize();
        const Z=long?U.clone().multiplyScalar(.8).addScaledVector(Rt,-.6):U.clone().negate();
        const Y=ranged?back:Rt;
        const X=new THREE.Vector3().crossVectors(Y,Z).normalize();
        const at=long?chest.addScaledVector(Z,-.14):hip.addScaledVector(Rt,ranged?.12:.21).addScaledVector(U,.02);
        const want=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,Y,Z));
        if(ranged){
          fitGun.sling(gun,want,at,back);
          // The mount is the parent of an already rotated, offset grip.
          // Cancel that local transform before expressing it in hand space.
          want.multiply(gun.quaternion.clone().invert());
          at.sub(gun.position.clone().applyQuaternion(want));
        }
        held.quaternion.copy(socket.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want));
        held.position.copy(socket.worldToLocal(at));
        held.userData.slung = true; } },
    // out of the daylight (the decks of a dead ship): the sun's kept off you, all but a little
    setShade(k) { if (Math.abs(k - (this._shade ?? 1)) < 0.01) return; this._shade = k; for (const m of mats) { if (!m.color) continue; m.userData.c0 ||= m.color.clone(); m.userData.e0 ??= m.envMapIntensity ?? 1; m.color.copy(m.userData.c0).multiplyScalar(k); m.envMapIntensity = m.userData.e0 * k; } },
    setOpacity(o) {
      if (Math.abs(o - opacity) < 0.01) return; opacity = o; root.visible = o > 0.02;
      for (const m of mats) { m.transparent = o < 0.99 || m.userData.t0; m.opacity = o; m.depthWrite = o >= 0.99 ? m.userData.d0 : false; }
    },
    setLoadout(loadout, inventory) {
      mounts ??= weaponCarry(root, by, freeHands, held, id => this.equipHeld(id,true), fitGun.sling);
      mounts.load(this.planet,loadout,inventory);
    },
    thrust(power, dt, vertical) {
      verticalSpeed = vertical;
      mounts?.thrust(power, dt);
    },
    handling() { return mounts?.handling(); },
    weaponReady(id) { return !mounts || mounts.ready(id); },
    presentWeapon(pose) { presentation = pose; },
    setHeld(id, preview = false) {
      if (mounts) return preview ? mounts.instant(id) : mounts.request(id);
      this.equipHeld(id,preview);
    },
    equipHeld(id, preview) {
      this._requested = id;
      if (this._stowing) return;
      if (heldId === id) return; const was = heldId && WEAPONS[heldId], W = id && WEAPONS[id];
      // a long gun put away: the recorded put-back over the shoulder, the gun in the hand until it's there
      if (!preview && was?.ranged && was.two && !(W?.ranged && W.two) && clip('rifle_draw')) {
        this._stowing = true;
        play('rifle_draw', { from: 3.3, to: 5.6, rate: 1.9, upper: true, done: () => {
          this._stowing = false;
          heldId = '__stowed';
          this.setHeld(this._requested);
        } });
        return;
      }
      for (const take of takes) if (take.swing) take.out = true;
      knifeReady = knifeHold = 0;
      recoil.reset(); shotAge=Infinity; firing=0; kick=0; heldId = id; held.clear(); plume=null; graspTime = 0; fitBlade = fitPole = null; fight = id && id !== 'fists' ? fightOf(id) : null; blowN = 0;
      if (!preview && !pack?.field && W?.ranged && W.two && !(was?.ranged && was.two) && clip('rifle_draw')) play('rifle_draw', { from: 0.5, to: 3.1, rate: 1.9, upper: true });      // (and one taken up: off the back, into the hands)
      long = !!(W && W.ranged && W.two);
      const idleWas = aimIdle, stance = n => fight.still ? (act[n + ':held'] ||= mixer.clipAction(clip(n).clone())) : act[n];      // (a stance that's one held frame of a take has an action of its own: the take itself is played over it)
      aimIdle = W && id !== 'fists' && fight?.kind !== 'knife' && !(W.ranged && W.two) ? (W.ranged ? act.pistol_idle : fight ? stance(fight.idle) : act.sword_idle) || null : null; if (idleWas && idleWas !== aimIdle) { idleWas.weight = 0; idleWas.stop(); } if (fight?.still && aimIdle) { aimIdle.timeScale = 0; aimIdle.time = 0; } else if (aimIdle) aimIdle.timeScale = 1;
      if (fightUp) fightUp.weight = 0; fightUp = fight ? (upperActs[fight.idle + ':st'] ||= upperOf(fight.idle)) : null; if (fightUp && fight.still) { fightUp.timeScale = 0; fightUp.time = 0; } ranged = !!(W && W.ranged);      // (a long gun has no idle of its own: it's carried at your side, sideCarry)
      stored.r = stored.l = null;
      if (id && this.planet && W && id !== 'fists') { const gun = armObject(this.planet, id), adv = gun.userData.meta?.adv; held.add(gun);
        if (W.ranged && !W.launcher) { plume=muzzlePlume(W.energy); held.add(plume); }
        // a make with stored grips lies in the hand as its grip has it; one without, by its grip point in the middle of the palm
        if (adv) { stored.r = softenGrip(gripOf(adv, 'r'), 'r', by); stored.l = softenGrip(gripOf(supportPattern(adv), 'l'), 'l', by); if (stored.r) { gun.position.fromArray(stored.r.p); gun.quaternion.fromArray(stored.r.q); } else gun.position.fromArray(gun.userData.meta.grip).multiplyScalar(-1); }
        if (adv && fight?.useBlade) fitBlade = bladePose(root, by, gun, stored);
        if (adv && fight?.haft) fitBlade = haftPose(root, by, gun, stored, W.form);
        if (adv && fight?.kind === 'pole') fitPole = haftPose(root, by, gun, stored, W.form);
      }
    },
    // k 0..1 how far the gun's up; pitch the camera's (+ looking down)
    aimGun(k, pitch) { gunTarget = motion ? motion.lift(k) : k; gunPitch = pitch; },
    crouch(k) { crouchK = motion ? motion.bend(k) : k; },
    punch() { side ^= 1; if (side && clip('hook')) { play('hook', { from: 0.45, to: 1.75, rate: 1.7, upper: true }); return; } const a = act.punch_jab || act.strike_straight_r_1; if (!a) return; oneShot = a; a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; a.weight = 1; a.timeScale = 1.2; a.play(); },
    // a blow with what's in your hand: fists, a blade (an inward slash), a long gun (the bayonet, or the muzzle, driven in)
    melee(id, notify, sequence) {
      const W = WEAPONS[id];
      if (W?.ranged && W.two) return play('bayonet', { from: 0.55, to: 2.5, rate: 1.6, still: true });
      for (const take of takes) if (take.swing) take.out = true;
      if (!W || id === 'fists') {
        side ^= 1;
        if (act.box_jab) return gesture(play(side ? 'box_jab' : 'box_cross', { upper: lastSpeed > .6, rate: side ? 1.22 : 1 }),notify);
        if (side && clip('hook')) return gesture(play('hook', { from: 0.45, to: 1.75, rate: 1.7, upper: true }), notify);
        return gesture(play(act.punch_jab ? 'punch_jab' : 'strike_straight_r_1', { upper: true, rate: 1.2 }), notify);
      }
      if (!fight) return gesture(play('slash', { from: 0.3, to: 1.9, rate: 1.5, upper: true }), notify);
      if (fight.kind === 'knife') {
        knifeHold = 1.3;
        const stroke = knifeStroke(blowN++ % 2 === 0);
        takes.push(stroke);
        return gesture(stroke, notify);
      }
      const index = sequence ?? blowN++;
      const move = pointMove(W, index);
      if (move && (fitPole || fitBlade)) {
        const stroke = startStroke(move, W, root, notify, contactQ);
        takes.push(stroke);
        return gesture(stroke, notify);
      }
      const name = fight.blows[index % fight.blows.length];
      const take = play(name, { rate: 1.08, upper: lastSpeed > 0.6 });
      if (take && fight.haft && fitBlade) {
        take.haft = true;
        // Use the clip clock only for heavy blows. Its sword footwork
        // would otherwise pull the hips off the planted feet.
        if (W.two) {
          take.heavy = true;
          take.w = 0;
        }
        take.rate = (take.to - take.from) / haftDuration(W);
      }
      return gesture(take, notify);
    },
    moveDir(a) { moveAng = a; },
    guard(on) { guard = !!on; },      // (fists up, squared up to someone: you step round them sideways)
    weights() { const o = {}; for (const A of mixer._actions) if (A.weight > 0.05 && mixer._isActiveAction(A)) o[A.getClip().name] = +A.weight.toFixed(2); if (window.__dbg) Object.assign(o, { _guard: guard, _ang: +moveAng.toFixed(2), _ranged: ranged, _gunUp: +gunUp.toFixed(2), _two: !!held.children[0]?.userData.meta?.two, _held: held.children.length }); return o; },      // (what's playing: for the tests)      // which way you're going, against the way you face (+ to your left)
    fired() { shotIndex++; shotAge=0; recoil.fire(heldId, motion); firing = 0.35; proneFire = 0.4; },
    heldObject() { return held.children[0]; },
    muzzle() {
      const gun=held.children[0];
      return gun?.userData.meta?.tip ? gun.localToWorld(new THREE.Vector3(...gun.userData.meta.tip)) : null;
    },
    setProne(on) { prone = !!on; },
    // down again. The landing take starts at the moment the feet meet the ground (the recorded fall's landing: the knees give, and up), so it's
    // brought in at once, deeper the harder you come down; from a real height, the recorded jump down's landing, right down into a crouch
    land(v) { for (const T of takes) if (AIR.test(T.id)) T.out = T.fast = true; jumping = false;
      if (v > 12) play('jump_down', { from: 1.9, rate: 1.2, still: true, fast: true }); else if (clip('land_hard')) play('land_hard', { from: 0.04, rate: v > 6.5 ? 1.15 : 1.5, w: Math.min(1, 0.5 + v / 14), still: true, fast: true }); },
    // a jump: only the push off of the recorded one (off one foot at a run, the spring from a stand), and then, for as long as you're in the air,
    // the recorded fall: arms out for balance, legs loose under you (update), till land()
    jump(speed = 0) { if (prone || !clip('jump_down') || takes.some(T => AIR.test(T.id) && !T.out)) return; jumping = true;
      if (speed > 3.5 && clip('jump_run')) play('jump_run', { from: 0.1, to: 0.4, rate: 0.95, still: true, flat: true });
      else if (clip('jump_up')) play('jump_up', { from: 0.38, to: 0.66, rate: 1, still: true, flat: true }); },
    // knocked over: up off the ground over `sec` seconds
    knockedDown(sec = 3) { const I = infoOf('get_up'); if (!I) return; play('get_up', { from: 1.6, to: 6.6, rate: Math.max(1, Math.min(3.2, 5 / sec)), still: true }); },
    // killed: the way the shot (or whatever it was) took you; held there
    die(kind = 'dying', terrain = contactQ, elapsed = 0, plan = landing(soldierId ?? 'player', kind)) {
      hammerAge = Infinity;
      if ((fitBlade || fitPole) && held.children[0]) {
        droppedBlade = held.children[0];
        fallingBlade = dropBlade(root, droppedBlade, terrain);
        fitBlade = fitPole = fight = stored.r = stored.l = null;
      }
      for (const T of takes) T.out = true;
      const fall = play(kind, { hold: true, rate: plan.rate });
      if (fall) {
        fall.landing = plan;
        fall.terrain = terrain;
      }
      // A replacement model may first appear partway through the fall or
      // after it ended. Seek both the clip and its blend out of standing.
      if (fall && elapsed > 0) {
        fall.t = Math.min(fall.to - 1e-3, elapsed * fall.rate);
        fall.k = Math.min(1, elapsed * 4);
        if (fallingBlade?.(elapsed)) fallingBlade = null;
      }
      return fall ? fall.to / fall.rate : 0;
    },
    revive() {
      for (const T of takes) T.out = true;
      if (droppedBlade) {
        droppedBlade.removeFromParent();
        droppedBlade = fallingBlade = null;
        // Invalidate the empty grip even when reissuing the same model.
        this.setHeld(null, true);
      }
    },
    // a grenade lobbed; a round taken in the chest (a jolt, not the whole clip: you keep fighting)
    // → how long till it leaves the hand (s), so the game can let it go then
    // a recorded take by name, played over the body (the armoury's reach down for a thing: ui/armoury.js); → the take, or null if the pack hasn't got it
    take(id, o = {}) { return play(id, o); },
    throwIt() { if (prone && clip('grenade')) { play('grenade', { from: 0.5, to: 2.6, rate: 1.5, still: true }); return 0.55; }
      // standing or crouched: the recorded throws (the wind-up, the arm over, the follow-through); on the move, just its upper half over your legs
      const id = crouchK > 0.5 ? 'nade_crouch' : 'nade_stand'; if (clip(id)) { const moving = lastSpeed > 0.6, [from, rel, to] = id === 'nade_stand' ? [1.0, 1.97, 2.6] : [1.1, 2.0, 2.9], rate = 1.6;
        play(id, { from, to, rate, still: true, upper: moving }); return (rel - from) / rate; }
      const a = act.throw; if (!a) return; if (oneShot) oneShot.stop(); oneShot = a; a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; a.weight = 1; a.timeScale = 1.6; a.play(); return 0; },
    flinch(kind = null, event = null) {
      if (kind === 'hammer' && !prone) {
        for (const t of takes) if (t.swing) t.out = true;
        hammerAge = 0;
        return;
      }
      if (prone || takes.some(T => !T.upper && !T.out && T.k * T.w > 0.5 && !/^(hit_a|hit_b|punched)$/.test(T.id))) return; if (kind === 'punch' && clip('punched')) { play('punched', { from: 0.9, to: 2.5, rate: 1.4, w: 0.85, still: true }); return; }
      const id = (motion ? motion.hitSide(event) : Math.random() < 0.5) ? 'hit_a' : 'hit_b';
      const rate = motion?.hitRate ?? 1;
      if (clip(id)) {
        play(id, id === 'hit_a' ? { from: 0.35, to: 1.5, rate: 1.6 * rate, w: 0.6, still: true }
          : { rate: 1.2 * rate, w: 0.55, still: true });
        return;
      }
      const a = act.hit_chest; if (!a || oneShot) return; oneShot = a; a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; a.weight = 0.55; a.timeScale = 1.8; a.play(); },
    update(dt, speed, grounded, climb = null, pose = null) {
      lastSpeed = speed; if (onWall) { onWall = false; root.quaternion.identity(); }
      if (climb || pose) { fitGun.reset(); if(plume)plume.visible=false; }
      if (climb || pose) for (const take of takes) if (take.swing) take.out = true;
      if (climb && !pose) { mounts?.align(); return; }       // (the climber puts every joint; climb() comes after this)
      held.visible = !pose;
      resetBones();
      // Smooth abrupt pose requests (including the armoury preview).
      // Gameplay already supplies a ramp, so follow it without extra lag.
      gunUp += THREE.MathUtils.clamp(gunTarget-gunUp, -3.8*dt, 5.4*dt);
      recoil.step(dt);
      shotAge+=dt;
      kick = ranged && !pose ? recoil.kick : 0;
      const empty = !heldId || heldId === 'fists';
      const free = empty && !guard && !oneShot && !pose && !climb && !prone && grounded
        && !takes.some(t => !t.out && t.upper) && Math.cos(moveAng) > .55;
      const stride = free ? THREE.MathUtils.smoothstep(speed, 1.56, 2.93) * (1 - crouchK) : 0;
      freeStride += THREE.MathUtils.clamp(stride - freeStride, -dt * 8, dt * 8);
      if (pose || climb || prone || !grounded) freeStride = 0;
      if (!freeStride) plantOffset = null;
      if (pose === 'sit' || pose === 'lie') { for (const G of gaits) G.a.weight = G.n === 'idle' ? 1 : 0; }
      else if (pose === 'swim') setGait(Math.min(speed, 1.4), dt);
      else setGait(grounded ? speed : 0, dt);
      // In transit the gait owns the chest. Let a cut finish and keep
      // the guard through a follow-up before lowering the hands again.
      const knife = fight?.kind === 'knife';
      if (knife) {
        knifeHold = Math.max(0, knifeHold - dt);
        const ready = guard || knifeHold > 0 ? 1 : THREE.MathUtils.smoothstep(gunUp, .05, .8);
        knifeReady += THREE.MathUtils.clamp(ready - knifeReady, -dt / .42, dt / .145);
      }
      const guardWeight = THREE.MathUtils.smoothstep(knifeReady, 0, 1);
      // a long gun ready (the recorded rifleman's stance, firing when you are); else the weapon's own idle
      { const up = long && gunUp > 0.3, want = up ? act.rifle_aim || aimIdle : aimIdle; for (const A of [act.rifle_aim, act.rifle_fire, aimIdle]) if (A && A !== want) A.weight += (0 - A.weight) * Math.min(1, dt * 6);
        if (want && !pose) { want.play(); want.weight += ((speed < 0.3 ? 1 : 0) * (up ? 1 : 1 - gunUp) - want.weight) * Math.min(1, dt * 6); } }
      if (aimIdle && mounts) aimIdle.weight = Math.min(aimIdle.weight, mounts.stance());
      const poleGuard = fight?.kind === 'pole' && fightUp;
      if (fightUp) {
        const moving = (poleGuard || knife) && !pose && !climb && !prone && !takes.some(t => t.swing && !t.knife && !t.pointWork && !t.out);
        const target = moving ? 8 * (knife ? guardWeight : THREE.MathUtils.smoothstep(speed, .15, 1)) * (mounts?.stance() ?? 1) : 0;
        fightUp.weight += (target - fightUp.weight) * Math.min(1, dt * 12);
      }
      firing = Math.max(0, firing - dt);
      // prone: down on your front, the rifle in front of you (the recorded take, its shots played while you fire)
      if (prone && !pose && !climb) { if (!takes.some(T => T.id === 'prone_fire' && !T.out)) play('prone_fire', { loop: true, rate: 0, still: true }); const P = takes.find(T => T.id === 'prone_fire' && !T.out); if (P) P.rate = proneFire > 0 ? 1 : 0; proneFire = Math.max(0, proneFire - dt); }
      else for (const T of takes) if (T.id === 'prone_fire') T.out = true;
      stepTakes(dt);
      { const f = fullK(); if (f > 0) for (const G of gaits) G.a.weight *= 1 - f; for (const A of Object.values(dirGaits)) if (A) A.weight *= 1 - f; for (const A of [act.rifle_aim, act.rifle_fire, aimIdle]) if (A) A.weight *= 1 - f; }
      // A newly visible casualty must not retain a damped walk/aim layer
      // or solve both arms onto a gun after the fall has taken over.
      const fall = takes.find(t => t.landing && !t.out);
      const fallen = !!fall && fall.k >= 1;
      rifleMotion(dt,speed,pose,fallen);
      // Use the level take for the stance. The high and low takes already
      // bend the entire torso and would apply the aim pitch a second time.
      if (pistolAim) pistolAim.weight = ranged && !long && !pose ? gunUp * 5 * (1-fullK()) : 0;
      if (oneShot && !oneShot.isRunning()) { oneShot.stop(); oneShot = null; }
      mixer.update(dt);
      for (const [bone, q] of sampledPose) q.copy(bone.quaternion);
      sampledHips?.copy(by.pelvis.position);
      const running = freeStride * (1 - fullK());
      const powered = verticalSpeed != null && !grounded && !pose && !climb && !fall && !prone;
      boostWeight += THREE.MathUtils.clamp(Number(powered) - boostWeight, -dt * 8, dt * 6);
      if (fall || pose || climb || prone) boostWeight = 0;
      if (running > 0 || boostWeight) locomotion ??= freeMotion(rig, by, freeHands);
      if (running > 0) locomotion.stridePose((1 + phase - plantOffset) % 1, speed, running, empty);
      if (boostWeight) locomotion.boost(speed, verticalSpeed ?? -7, boostWeight, empty && !guard);
      stillHips();
      if (pelvis0 && takes.some(take => take.swing && !take.upper)) {
        const delta = _v.copy(by.pelvis.position).sub(pelvis0);
        delta[upAxis] = 0;
        const length = delta.length();
        if (length > 0.001) by.pelvis.position.addScaledVector(delta, 0.32 * Math.tanh(length / 0.32) / length - 1);
      }
      root.updateMatrixWorld(true);
      const flying = takes.some(T => !T.out && (AIR.test(T.id) || T.id === 'land_hard')), acting = takes.some(T => !T.out && !AIR.test(T.id) && T.id !== 'land_hard');
      const busy = !flying && fullK() > 0.5;      // (a take with the whole body: a fall, a death, prone, a draw's reach; the IK keeps out of it)
      // A descending blow drives the receiver down onto bent legs.
      // Retain their existing crouch and leave both boots on the ground.
      hammerAge += dt;
      if (!pose && !climb && grounded && !busy) {
        const crush = hammerAge < .58 ? THREE.MathUtils.smoothstep(hammerAge, 0, .115)
          * (1 - THREE.MathUtils.smoothstep(hammerAge, .16, .58)) : 0;
        const knee = crouchK + (1 - crouchK) * .43 * crush;
        if (knee > .01) crouchLegs(knee);
        if (crush) {
          root.getWorldQuaternion(basis);
          inverseBasis.copy(basis).invert();
          posture(by.spine_02, .21 * crush, -.11 * crush, .10 * crush);
          posture(by.neck_01, .20 * crush, 0, 0);
        }
      }
      // Follow steep sights with the chest and neck so the shoulders share
      // the reach. Ease across the horizon and yield to authored actions.
      const slope = ranged && !pose && !prone && !climb
        ? THREE.MathUtils.clamp(gunPitch, -.82, .82) * THREE.MathUtils.smoothstep(gunUp, .1, 1) : 0;
      sightLean = THREE.MathUtils.damp(sightLean, slope, 14, dt);
      let sightFit=0;
      if (motion || ranged || Math.abs(sightLean) > .001) {
        motionTime += dt;
        const freedom = pose || prone || !grounded ? 0 : 1 - takes.reduce((k,t) => Math.max(k, t.k), 0);
        motion?.sample(motionTime, speed, gunUp, freedom);
        if (freedom > 0) {
          root.getWorldQuaternion(basis);
          inverseBasis.copy(basis).invert();
          const tilt = sightLean * freedom, look = motion?.look || 0, roll = motion?.roll || 0;
          posture(by.spine_01, (motion?.lean || 0) + .22 * tilt, look * .16, roll);
          if (ranged) {
            // Seat the stock through the rib cage. Ease out the shrug in
            // the retargeted clips, keeping the original clavicle lengths.
            const ready=THREE.MathUtils.smoothstep(gunUp,0,1);
            // Bring the eye toward the sights, keeping the neck mobile.
            // A pistol has no stock, so the chest can stay square.
            if (!long) {
              sightFit = ready * freedom;
              posture(by.spine_02, .17*sightFit + .13*tilt, .095*sightFit, 0);
              // The level take tips the chin up. Tuck it back toward the
              // sight line and follow the lowered slide during inspection.
              posture(by.neck_01, .14*sightFit + .1*tilt, -.095*sightFit, -.05*sightFit);
              posture(by.head, .04*sightFit + (.072 + (presentation?.lookDown || 0))*freedom, .06*sightFit, 0);
            } else if (!ARMS[heldId]?.launcher) {
              sightFit = ready*freedom*(1-THREE.MathUtils.smoothstep(Math.abs(gunPitch),.12,.62));
              posture(by.neck_01, 0.17*sightFit, 0, 0.16*sightFit);
              posture(by.head, 0.055*sightFit, 0, 0);
            }
            const load=recoil.load*freedom;
            const breath=(motion?.breath ?? .003*Math.sin(motionTime*2.8))*freedom;
            posture(by.spine_02, breath*2.1 - .58*load, -.33*load, -.13*load);
            posture(by.spine_03, - .28*load, -.18*load, 0);
            for (const b of [by.clavicle_l,by.clavicle_r]) {
              if (b?.userData.qi) {
                b.quaternion.slerp(b.userData.qi,freedom*(.42-.14*ready));
                b.updateMatrixWorld(true);
              }
            }
            posture(by.clavicle_r,0,-.73*load,.12*load);
            posture(by.neck_01,.48*load-breath*1.4,.27*load,.08*load);
          }
          posture(by.neck_01, (motion?.nod || 0) + .5 * tilt, look * .84, -roll * .62);
        }
      }
      const drawing = takes.some(T => T.upper && T.id === 'rifle_draw' && !T.out);
      const fitted=ranged && stored.r && (!long || stored.l) && !pose && !climb;
      if (!fitted && long && !pose && !climb && !busy && !drawing) sideCarry();      // (at your side; shoulderGun brings it up from there)
      if (!fitted && stored.r && !pose && !climb && ranged && !long && !busy) squareHand();
      // carried: moving, or in the air, with nothing else being done with it (a blow, a reload, the gun up to the eye)
      { const kind = poleGuard || knife ? null : carryKind(), mv = flying || kind === 'great' || kind === 'haft' ? 1 : Math.max(0, Math.min(1, (speed - 0.3) / 0.6)),      /* (a hammer or a great blade is held in both hands standing too) */ want = kind && !pose && !climb && !busy && !acting && !prone ? mv * (ranged ? 1 - Math.min(1, gunUp * 1.5) : 1) : 0;
        carryK += (want - carryK) * Math.min(1, dt * 8); runK += ((flying || speed > 2.6 ? 1 : 0) - runK) * Math.min(1, dt * 5); airK += ((flying && !grounded ? 1 : 0) - airK) * Math.min(1, dt * 6); if (kind && !fitted && !fitBlade) carry(kind, carryK, runK); }

      // A prone rifle still needs the stored grip and the bore above ground.
      const proneAim=prone && long && !pose && !climb && !drawing &&
        !takes.some(t=>t.id!=='prone_fire' && t.k>.1);
      if (!fitted && proneAim) shoulderGun(1);
      else if (!fitted && ranged && !pose && !climb && gunUp > 0.02 && !busy && !drawing) shoulderGun(gunUp);
      // in a take with the whole body (flat on your front, the bayonet) the take's own hands hold a long gun: it lies from the right hand to the left
      const both = !!fight?.two && !pose && !climb;      // (a thing fought with in two hands: both on it, always)
      const lay = both && !fight.hilt && !fitPole; // Fallback for models without two fitted grips.
      const paired = fitted ? 0 : lay ? 1 : long && !proneAim ? THREE.MathUtils.smoothstep(fullK(), 0.05, 0.95) : 0;
      seat(paired);
      // The locomotion clips have clenched hands. Open only free hands,
      // before the fitted grips and riding/climbing controls take over.
      const boxing = guard || oneShot?.isRunning() || takes.some(t => t.id.startsWith('box_') || t.id === 'hook');
      if ((running || boostWeight) && empty && !boxing && !acting) {
        for (const hand of freeHands) hand?.pose('rest', 'fist', Math.max(running, boostWeight) * .46);
      } else if (!climb && (!acting || boxing || pose)) {
        const shape = boxing && !pose ? 'fist' : 'rest';
        if (pose || empty) freeHands[0]?.pose(shape);
        if (pose || (!ranged && !both)) freeHands[1]?.pose(shape);
      }
      if (stored.r && !pose && !climb) {
        graspTime += dt;
        const closed = THREE.MathUtils.smoothstep(graspTime, 0, 0.13);
        closeHand(stored.r, closed);
        const support = fitted || both || proneAim ? 1 : long ? Math.max(paired, carryK, drawing ? 0 : Math.min(1, gunUp * 1.4)) : 0;
        if (support > 0) closeHand(stored.l, support * closed);
      }
      held.quaternion.identity(); if (held.userData.slung) { held.position.set(0, 0, 0); held.userData.slung = false; }

      if (fitted && !long && !presentation && gunUp < .76) freeHands[1]?.pose('rest');
      if (!fitBlade && both && fight.hilt && stored.l) leftOn(1);
      if (paired > 0 && by.hand_l) { root.updateMatrixWorld(true); const r = (by.socket_hand_r || by.hand_r).getWorldPosition(new THREE.Vector3()), l = (by.socket_hand_l || by.hand_l).getWorldPosition(new THREE.Vector3()), d = l.sub(r), n = d.length();
        if (n > 0.1 && n < 1.2) { d.normalize(); { const m = held.children[0]?.userData.meta; if (lay && m?.off && m.grip && m.off[2] < m.grip[2]) d.negate(); }      /* (the second hand behind the first on it, as on a greatsword's hilt: the thing points the other way along them) */ const X = new THREE.Vector3().crossVectors(UP, d).normalize(), Y = new THREE.Vector3().crossVectors(d, X), want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, d));
          held.quaternion.copy(socket.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want));
          held.quaternion.slerp(neutral, lay && !poleGuard ? carryK : 1 - paired); } }
      if (pose === 'sit') {      // thighs level, shins down, hands on the knees
        const f = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(_q)), down = new THREE.Vector3(0, -1, 0);
        root.position.y -= 0.45; root.updateMatrixWorld(true);
        for (const s of ['l', 'r']) { aim(by['thigh_' + s], by['calf_' + s], f.clone().addScaledVector(down, 0.05).normalize()); aim(by['calf_' + s], by['foot_' + s], down.clone().addScaledVector(f, 0.12).normalize());
          aim(by['upperarm_' + s], by['lowerarm_' + s], down.clone().addScaledVector(f, 0.35).normalize()); aim(by['lowerarm_' + s], by['hand_' + s], f.clone().addScaledVector(down, 0.5).normalize()); }
      } else if (pose === 'lie') { root.rotateX(-Math.PI / 2); root.position.y += 0.12; }
      else if (pose === 'swim') { root.rotateX(1.25); root.position.y += 0.75; }
      // in the air: the recorded fall, looped, once the push off's done (or a moment after you've walked off an edge); down, it's let go (land() plays the landing)
      airT = grounded || climb || pose ? 0 : airT + dt;
      if (airT > (jumping ? 0.04 : 0.3) && !takes.some(T => AIR.test(T.id) && !T.out)) play(clip('fall') ? 'fall' : 'jump_down', clip('fall') ? { loop: true, hold: true, still: true, flat: true } : { from: 1.4, to: 1.75, rate: 0.8, hold: true, still: true, flat: true });
      if ((grounded || climb || pose) && airT === 0 && !jumping) for (const T of takes) if (AIR.test(T.id) && T.hold) T.out = true;
      if (jumping && airT > 0.1) jumping = 1; else if (jumping === 1 && airT === 0) jumping = false;      // (a jump that never got a landing call: over once you're down)
      if (fall) poseFall(by, fall.landing, fall.t, fall.k, fall.terrain, root.position.y);
      // a take with the whole body (a death, a fall, a flinch, getting up) or lying stunned: the clip guides, the ground and the walls stop it
      if (contactQ && !climb && pose !== 'sit' && pose !== 'swim' && (fullK() > 0.02 || pose === 'lie')) { root.updateMatrixWorld(true); contact.apply(contactQ, dt, root.getWorldPosition(_v).y); }
      else contact.reset();
      // Step before the terrain pass so the new landing point gets the
      // same ground and slope correction as an ordinary walking stride.
      if ((fitPole || (fitBlade && fight?.useBlade)) && !pose && !climb && !fallen && !prone) {
        root.getWorldQuaternion(basis);
        inverseBasis.copy(basis).invert();
        // Unwind the bent-knee stance while the blade is being stowed.
        const stance = Math.min(mounts?.stance() ?? 1, THREE.MathUtils.smoothstep(graspTime, 0, .20)) * (1 - fullK());
        driveStroke(root, by, takes, posture, grounded ? speed : Infinity, !!fitBlade, stance);
      }
      if (contactQ && grounded && !climb && !pose && ((contactQ.walker && !prone && fullK() < .02) || takes.some(take => take.swing && !take.upper))) {
        groundBoots ??= bootContact(root, !!contactQ.walker);
        groundBoots(0, root.position.y, 0, 0, contactQ, free ? THREE.MathUtils.smoothstep(speed, .25, 1) : running);
      }
      // Body contact and recoil must finish before constraining the weapon.
      if (fallingBlade?.(dt)) fallingBlade = null;
      // Correct the pole guard before measuring shaft clearance around
      // the helmet. The knife turns the chest later, inside knifePose.
      const freeLook = (poleGuard || knife) && !pose && !climb && !prone && !fall ? 1 - fullK() : 0;
      if (freeLook) lookAhead ??= meleeGaze(rig);
      if (poleGuard && freeLook) lookAhead(dt, fight, freeLook, takes, motion, speed, stridePhase);
      if (fitPole && !pose && !climb && !fallen) fitPole(takes, speed);
      else if (fitBlade && !pose && !climb) fitBlade(takes, speed);
      else if (knife && !pose && !climb) {
        // A flinch moves both shoulders. Keep the hands relative to them
        // instead of dropping the guard the instant the torso recoils.
        if (prone || takes.some(t => !t.knife && !t.out && !/^hit_[ab]$/.test(t.id))) fitKnifeWrist(by);
        else {
          root.getWorldQuaternion(basis);
          inverseBasis.copy(basis).invert();
          knifePose(root, by, freeHands, takes, posture, grounded ? speed : Infinity, guardWeight);
          // The recorded upper body can still influence the neck for a few
          // frames after the hands lower. Follow the real mixer weight.
          const raised = Math.max(guardWeight, THREE.MathUtils.smoothstep(fightUp?.weight || 0, 0, .16));
          if (freeLook) lookAhead(dt, fight, freeLook * raised, takes, motion, speed, stridePhase);
        }
      }
      if (fitted && !fallen) fitGun(held.children[0], stored, ARMS[heldId], dt, speed, prone ? 1 : gunUp, gunPitch, kick, stridePhase, shotAge, sightFit, presentation);
      mounts?.update(dt, !pose && !climb && !busy && !fallen, !long && !fitPole && !(fitBlade && fight?.useBlade && fight.two) && gunUp < 0.06, empty ? running : 0);
      if (!pose && !climb) {
        const rifle = fitted && !fallen && mounts;
        fitGuards(rifle ? mounts.rifleHinge() : empty ? Math.max(running, boostWeight) : 0, rifle ? mounts.shoulderReach() : 0);
      }
      if (plume) flashAt(plume, held.children[0], shotAge, ARMS[heldId], 1+.17*Math.sin(shotIndex*8.4));
      for (const take of takes) {
        if (!take.touch || take.out || dt <= 0 || take.t < take.startCheck || take.k < 0.45) continue;
        if (take.pointWork && take.t > take.impact + .106) { take.touch = null; continue; }
        if (take.knife && take.t > take.impact + .092) { take.touch = null; continue; }
        if (take.haft && take.t > take.from + .73 * (take.end - take.from)) { take.touch=null; continue; }
        if (take.id.startsWith('box_') && take.t > .5) { take.touch=null; continue; }
        const person = take.notify.model();
        const previous = take.lastSample ?? take.t;
        take.lastSample = take.t;
        const strike = take.touch(person);
        if (take.pierce) take.touch = null; // One surface trace per thrust, including a miss.
        if (!strike) continue;
        take.touch = null;
        if (take.notify(strike)) {
          take.contact = { pending: false, hold: take.knife || take.heavy ? .02 : .06 };
          if (take.pointWork) {
            if (take.sweep || take.cut) take.struckAt = previous + (take.t - previous) * (strike.fraction ?? 1);
            take.contact.hold = take.sweep || take.cut ? .036 : .019;
            continue;
          }
          if (take.knife) continue; // Carry the edge through the contact.
          if (take.heavy && fitBlade) {
            take.struckAt = previous + (take.t - previous) * (strike.fraction ?? 1);
            fitBlade(takes, speed, true);
          } else if (fitBlade) take.struckAt = take.t;
          else {
            take.to = Math.min(take.to, take.t + 0.235 * take.rate);
            take.rate *= 0.64;
          }
        }
      }
    },
  };
  return api;
}
