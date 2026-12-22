import {clearDamage, restoreWounds} from './impact-wear.js';
import {scopeOffset} from './scope-detail.js';
import {workingPose} from './routine-pose.js';
import * as THREE from 'three';
import { boxing } from './boxing.js';
import { bootContact, copyRig, separatePair, recoil } from './sparring.js';
import { loadOutfit, wear } from '../player/outfit.js';
import { lookOf } from '../game/outfits.js';
import { hashStr } from '../core/hash.js';
import { clipFor } from '../player/mixamo.js';
import { residentFace } from './resident-face.js';
import {genderOf,wardrobe,women,men} from '../gen/resident-style.js';
import {cutFor} from '../gen/orbit.js';
import {tailor} from './resident-wardrobe.js';
import { poseFall } from '../player/fall-pose.js';
import { adventurerContact } from '../player/contact.js';
import { solveLimb } from '../player/limbik.js';

const smooth = THREE.MathUtils.smoothstep;
const downClips = ['death_front', 'death_back', 'dying', 'dazed', 'get_up'];
const grounded = agent => downClips.includes(agent.clip?.id);

async function citizen(group, outfit, clips, gender) {
  const look = lookOf(outfit);
  const actor = copyRig((await loadOutfit(look.file)).scene);
  await wear(actor, look, { slimSleeves: gender === 'woman' });
  // A clean dressed template lets neighbours wear the same cut.
  // The player's wardrobe bookkeeping includes references to the whole scene.
  delete actor.userData.outfit;
  const spawn=()=>{
    const instance=copyRig(actor);
    for(const name of ['DailyDrink','DailyMeal'])instance.getObjectByName(name)?.removeFromParent();
    instance.traverse(m=>{ if(m.isMesh) m.material=m.material.clone(); });
    return makeCitizen(group,outfit,clips,gender,instance,spawn);
  };
  return spawn();
}
function makeCitizen(group,outfit,clips,gender,actor,spawn) {
  const fit=gender==='woman'?tailor(actor,outfit):null;
  const face = residentFace(actor);
  const jaw=actor.getObjectByName('jaw');
  const hinge=new THREE.Quaternion(), axis=new THREE.Vector3(1,0,0);
  const mixer = new THREE.AnimationMixer(actor), actions = new Map();
  const spine = actor.getObjectByName('spine_03'), head = actor.getObjectByName('head');
  const plant = bootContact(actor);
  const bones = {};
  actor.traverse(node => { if (node.isBone) bones[node.name] = node; });
  const contact = adventurerContact(bones);
  const hips = bones.pelvis.position.clone();
  let settled = false;
  const daily=workingPose(actor);
  const arm = ['upperarm_r','lowerarm_r','hand_r'].map(name => actor.getObjectByName(name));
  const restArms=fit?['l','r'].map(side=>['upperarm','lowerarm','hand'].map(part=>actor.getObjectByName(part+'_'+side))):[];
  // The body scale narrows the clavicles as well as the rib cage. Preserve
  // space for the upper arm when the sleeves hang alongside the ribs.
  const shoulders = restArms.map(([upper]) => upper.position.clone().multiplyScalar(1.10));
  const target = new THREE.Vector3(), pole = new THREE.Vector3(), wrist = new THREE.Vector3();
  const clothing = [];
  actor.traverse(node => {
    if (!node.isMesh || !/^(Field|Track|Officer|Joggers|Crew|Shirt|Slacks|Cargo|Jacket|Training|Suit|Flight|Cap|Bomber|Mock|Longtee|Tee|Gilet)/.test(node.name)) return;
    clothing.push([node.material, node.material.color.clone(),/^(Cargo|Slacks|Joggers)/.test(node.name)]);
  });
  const markings=[];
  actor.traverse(node=>{ if(node.material?.livery) markings.push(node.material.livery); });
  const offsets = [];
  actor.traverse(node => {
    if (node.isBone && /^(head$|jaw$|neck_01$|spine_0[123]$|upperarm_[lr]$|lowerarm_[lr]$|hand_[lr]$|thigh_[lr]$|calf_[lr]$|foot_[lr]$)/.test(node.name))
      offsets.push([node, node.quaternion.clone()]);
  });
  let phase = 0, walk = 0, gaze = 0, owner, previousPose, previousTime = 0;
  let pattern;
  const active = new Set();
  function pose(name, time, weight) {
    if (weight <= 0) return;
    const clip = clips.get(name);
    let action = actions.get(name);
    if (!action) {
      action = mixer.clipAction(clip);
      action.paused = true;
      actions.set(name, action);
    }
    action.play();
    action.weight = weight;
    action.time = time % clip.duration;
    active.add(name);
  }
  actor.visible = false;
  group.add(actor);
  return { actor, outfit, gender, spawn, feet:['foot_l','foot_r','pelvis'].map(name=>actor.getObjectByName(name)), show(agent, dt, look, terrain) {
    if (owner !== agent.id || pattern !== agent.badge?.pattern) {
      clearDamage(actor);
      pattern=agent.badge?.pattern;
      owner = agent.id;
      settled = false;
      contact.reset();
      previousPose = null;
      face(agent);
      phase = hashStr(71, String(owner)) % 1000 / 100;
      gaze = 0;
      walk = Number(!!agent.moving);
      fit?.(owner);
      const palette=[0x9f4d40,0x3c7c80,0xb07635,0x7b4b75,0x324963,0x697052,0xb9af91];
      const color = new THREE.Color(fit ? palette[hashStr(148,owner)%palette.length] : look.suit);
      const legs = new THREE.Color([0x243040,0x4a3832,0x3a4044,0x243732][hashStr(247,owner)%4]);
      const badge=agent.badge;
      const trim=new THREE.Color(badge?.accent ?? 0);
      for (const mark of markings) mark.set(trim.r,trim.g,trim.b,pattern||0);
      if (badge) { color.set(badge.suit); legs.set(badge.pad); }
      for (const [material,base,pants] of clothing) material.color.copy(base).lerp(pants?legs:color,badge?.97:fit?.82:.66);
      restoreWounds(actor, agent.person);
    }
    const down = grounded(agent), dead = agent.activity === 'dead';
    if (dead && settled) {
      actor.visible = true;
      actor.position.fromArray(agent.pos);
      actor.position.y += settled.lift;
      return;
    }
    settled = false;
    bones.pelvis.position.copy(hips);
    for (const [bone, rotation] of offsets) bone.quaternion.copy(rotation);
    actor.visible = true;
    actor.position.fromArray(agent.pos);
    actor.rotation.set(0,agent.facing,0,'YXZ');
    daily.reset();
    if (agent.dialogue) dt=agent.dialogue.dt;
    const frame = agent.duel, weight = down ? (agent.clip.id === 'get_up' ? 1 : smooth(agent.clip.t, 0, .12)) : frame ? frame.weight * (1 - (frame.release || 0)) : agent.clip?.w ?? 0;
    walk = THREE.MathUtils.damp(walk, Number(!!agent.moving), 10, dt);
    phase += dt * (agent.backing ? -1 : 1);
    active.clear();
    const carry = previousPose && agent.clip?.id === 'punched' && agent.clip.t < 1.04 ? 1 - weight : 0;
    if (carry) pose(previousPose, previousTime, carry);
    pose('idle', phase + 100, (1 - weight - carry) * (1 - walk));
    pose('walk', phase + 100, (1 - weight - carry) * walk);
    if (frame) pose(frame.name, frame.time, weight);
    if (agent.clip?.box) pose(agent.clip.box, agent.clip.boxTime, weight);
    else if (agent.clip) pose(agent.clip.id, Math.min(agent.clip.t, clips.get(agent.clip.id).duration - 0.001), weight);
    if (agent.clip?.id !== 'punched') {
      previousPose = frame?.name || agent.clip?.box || agent.clip?.id;
      previousTime = frame?.time ?? agent.clip?.boxTime ?? agent.clip?.t ?? 0;
    }
    for (const [name, action] of actions) if (!active.has(name)) action.weight = 0;
    mixer.update(0);
    // The idle and walk clips key the original shoulder offsets.
    for (let i = 0; i < restArms.length; i++) restArms[i][0].position.copy(shoulders[i]);
    hips.copy(bones.pelvis.position);
    for (const [bone, rotation] of offsets) rotation.copy(bone.quaternion);
    gaze = THREE.MathUtils.damp(gaze, agent.glance ?? 0.19 * Math.sin(phase * 1.4), 6, dt);
    head.rotateY(gaze * (1 - weight));
    const mouth=agent.clip || frame ? null : agent.speech;
    if(jaw && mouth) jaw.quaternion.premultiply(hinge.setFromAxisAngle(axis,mouth.open*.255));
    face.speak?.(mouth,dt);
    if (agent.dialogue) {
      const t=agent.dialogue.elapsed;
      head.rotateX(.018*Math.sin(3.4*t)+.046*(mouth?.open||0));
      head.rotateY(.028*Math.sin(2.9*t));
    }
    if (fit && !frame && !agent.clip && walk<.98) {
      // In the neutral take the fists are braced wide. Relax the elbows for conversation.
      actor.updateWorldMatrix(true,false);
      for(const limb of restArms){
        const side=Math.sign(actor.worldToLocal(limb[0].getWorldPosition(wrist)).x);
        target.set(side*.248,.871,.09+.021*Math.sin(phase*1.8+side));
        pole.set(side*.32,1.14,-.19);
        actor.localToWorld(target);actor.localToWorld(pole);
        limb[2].getWorldPosition(wrist);
        solveLimb(...limb,wrist.lerp(target,(1-walk)*.82),pole);
      }
    }
    if (agent.exchange && !agent.clip && !frame) {
      const { gesture, nod, beat } = agent.exchange;
      head.rotateX(nod*.14);
      spine.rotateX(.055*gesture);
      if (gesture > .001 && agent.task!=='caucus' && arm.every(Boolean)) {
        actor.updateWorldMatrix(true,false);
        const side = Math.sign(actor.worldToLocal(arm[0].getWorldPosition(wrist)).x);
        target.set(side*(.23+.07*Math.sin(beat*4)),1.19+.08*Math.sin(beat*6),.39);
        pole.set(side*.47,.81,-.1);
        actor.localToWorld(target); actor.localToWorld(pole);
        arm[2].getWorldPosition(wrist);
        solveLimb(...arm,wrist.lerp(target,gesture),pole);
      }
    }
    spine.rotateX((agent.watching || 0) * 0.08);
    const age = agent.clip?.id === 'punched' ? Math.max(0, (agent.clip.t - 0.9) / 1.4) : 0;
    if (!frame?.boxing) recoil(spine, head, frame?.response || (age / 0.07) * Math.exp(1 - age / 0.07));
    if (down) {
      if (dead && agent.clip.landing) poseFall(bones, agent.clip.landing, agent.clip.t, weight, terrain, agent.pos[1]);
      plant(0, agent.pos[1] + .043);
      if (terrain) {
        actor.updateMatrixWorld(true);
        contact.apply(terrain, dt, agent.pos[1]);
      }
      // Clamp the final pose and let the floating origin move it as a unit.
      if (dead && agent.clip.t >= clips.get(agent.clip.id).duration) settled = { lift: actor.position.y - agent.pos[1] };
      return;
    }
    contact.reset();
    if (frame || agent.clip) plant(frame?.rest || 0, agent.pos[1] + 0.043, 0.15, (frame?.lower || 0) * weight);
    else actor.position.y += 0.043;
    daily.apply(agent);
  } };
}

export function groundShadows(group, count, offset=.049) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ink = canvas.getContext('2d');
  const fade = ink.createRadialGradient(32, 32, 1, 32, 32, 32);
  fade.addColorStop(0, 'rgba(5,8,14,0.74)');
  fade.addColorStop(0.42, 'rgba(5,8,14,0.29)');
  fade.addColorStop(1, 'rgba(5,8,14,0)');
  ink.fillStyle = fade;
  ink.fillRect(0, 0, 64, 64);
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }), count * 3);
  shadows.frustumCulled = false;
  shadows.count = 0;
  group.add(shadows);
  const stamp = new THREE.Object3D();
  const draw=assigned => {
    shadows.count = 0;
    for (const { actor, feet, floor } of assigned.values()) {
      if(!actor.visible)continue;
      for (const joint of feet) {
        joint.getWorldPosition(stamp.position);
        const size = 1 - smooth(stamp.position.y - floor, 0.13, 0.55);
        if (size <= 0 || shadows.count>=count*3) continue;
        stamp.position.y = floor + offset;
        stamp.rotation.y = actor.rotation.y;
        stamp.scale.set(0.51 * size, 1, 0.68 * size);
        stamp.updateMatrix();
        shadows.setMatrixAt(shadows.count++, stamp.matrix);
      }
    }
    shadows.instanceMatrix.needsUpdate = true;
  };
  draw.dispose=()=>{
    shadows.removeFromParent();shadows.dispose();
    shadows.geometry.dispose();shadows.material.map.dispose();shadows.material.dispose();
  };
  return draw;
}

export class StreetCast {
  constructor(group) {
    this.group = group;
    this.pool = [];
    this.assigned = new Map();
  }
  async prepare(animations) {
    if (this.loading || !animations?.some(clip => clip.name === 'td_fight_a')) return;
    this.loading = true;
    try {
      const clips = new Map(animations.map(clip => [clip.name, clip]));
      for (const name of ['punched', 'hook', 'strafe_l', ...downClips]) {
        const source = clipFor(name);
        if (!source) continue;
        const clip = source.clone();
        const hips = clip.tracks.find(track => track.name === 'pelvis.position').values;
        if (!downClips.includes(name)) for (let index = 0; index < hips.length; index += 3) hips[index] = hips[index + 1] = 0;
        clips.set(name, clip);
      }
      this.clips = clips;
      // Fetch together but fit one body per task. Multiple cached outfits
      // can otherwise finish together and block an entire movement input.
      const people = [...men.map(id=>[id,'man']), ...women.map(id=>[id,'woman'])];
      for (const [id] of people) loadOutfit(lookOf(id).file).catch(()=>{});
      const pool = [];
      for (const [id,gender] of people) {
        await new Promise(resolve=>setTimeout(resolve,0));
        pool.push(await citizen(this.group,id,clips,gender));
      }
      this.pool = pool;
      const duels = [boxing(this.pool[0].actor, clips.get('td_fight_a'))];
      for (const duel of duels) for (const take of duel.takes) clips.set(take.name, take);

      this.shadows = groundShadows(this.group, this.pool.length);
      this.duels = duels;
    } catch (error) { console.warn('Street cast unavailable', error); }
  }
  avoidPlayer(player) {
    if (!player || player.isPlaceholder || !player.object.visible) return;
    const model = player.object;
    for (const slot of this.assigned.values()) {
      if (!slot.inContact || slot.actor.position.distanceToSquared(model.position) > 2.25) continue;
      const axis = new THREE.Vector3().subVectors(slot.actor.position, model.position);
      axis.y = 0;
      separatePair(model, slot.actor, axis.normalize(), true);
    }
  }
  update(list, dt, eye, look, scope) {
    if (!this.duels) return list;
    const candidates = [], fallen = [];
    for (const agent of list) {
      if (!agent.person || agent.age < 18 || (agent.clip && !this.clips.has(agent.clip.id))) continue;
      const distance = Math.hypot(agent.pos[0] - eye.x, agent.pos[1] - eye.y, agent.pos[2] - eye.z);
      const existing = this.assigned.has(agent.id);
      const down = grounded(agent);
      const offset = scope ? scopeOffset(scope, agent.pos, existing, down && agent.clip.t > 1.5) : Infinity;
      const priority = offset <= 1 ? -30 + offset * 20 - (existing ? 1 : 0) : distance;
      if (down) {
        if (offset <= 1 || distance < (existing ? 32 : 26)) fallen.push([priority - (existing ? 4 : 0), agent]);
        continue;
      }
      if ((agent.uniform && !agent.deckRole && !agent.badge) || (!agent.task && (agent.pose === 'lie' || agent.pose === 'sit' || (agent.bKey && !agent.badge)))) continue;
      if (agent.dialogue || agent.duel || offset <= 1 || distance < (existing ? 17 : 13)) candidates.push([agent.dialogue ? -120 : agent.duel ? -100 : priority - (existing ? 2 : 0) - (agent.driver ? 3 : 0), agent]);
    }
    const chosen = candidates.sort((left, right) => left[0] - right[0]).slice(0, 6);
    // A death must not evict the living or lose its own slot to a bystander.
    chosen.push(...fallen.sort((left, right) => left[0] - right[0]).slice(0, 10));
    const ids = new Set(chosen.map(([, agent]) => agent.id));
    for (const [id, slot] of this.assigned) if (!ids.has(id)) {
      slot.actor.visible = false;
      this.assigned.delete(id);
    }
    for (const [, agent] of chosen) {
      let slot = this.assigned.get(agent.id);
      if (!slot) {
        const gender=genderOf(agent.person);
        const preferred=agent.badge ? cutFor(agent.person,agent.badge) : agent.workwear || wardrobe(agent.person);
        const matching=this.pool.filter(item=>item.gender===gender && item.outfit===preferred);
        slot=matching.find(candidate=>!candidate.actor.visible);
        if(!slot) {
          slot=matching[0].spawn();
          this.pool.push(slot);
        }
        this.assigned.set(agent.id, slot);
      }
      slot.floor = agent.pos[1];
      slot.inContact = !!agent.clip && !grounded(agent);
      slot.show(agent, dt, look(agent.id), this.terrain);
    }
    const pair = chosen.filter(([, agent]) => agent.duel).map(([, agent]) => this.assigned.get(agent.id).actor);
    if (pair.length === 2) {
      const angle = pair[0].rotation.y;
      separatePair(...pair, new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)), chosen.some(([, agent]) => agent.duel?.boxing));
    }
    this.shadows(this.assigned);
    return list.filter(agent => !ids.has(agent.id) && !(agent.activity === 'dead' && agent.age >= 18));
  }
}
