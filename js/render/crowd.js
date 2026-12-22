import { rideBike } from '../player/bike.js';
// Draws the people near the player. Input per frame is plain data — position, facing,
// pose, gait — from gen/schedule.js; this view poses one template rig per person and
// copies the part transforms into instanced meshes (one draw call per body part for
// the whole crowd). Swap this module to change how people look; nothing else changes.
import * as THREE from 'three';
import { buildRig, applyPose } from '../player/avatar.js';
import { poseCrowdFall } from '../player/fall-pose.js';
import { poseCrowd } from '../player/mixamo.js';
import { Rng } from '../core/prng.js';
import { seedFromString } from '../core/hash.js';
import { StreetCast } from './street-cast.js';
import {genderOf} from '../gen/resident-style.js';

const MAX = 96;
const SUITS = [0x46505a, 0x5a4a3e, 0x3e4f46, 0x6a6458, 0x2f3a4a, 0x744c3c, 0x585e66, 0x3c3c44, 0x7a7262, 0x4a5a6a];
const SKIN = [0xe2b99a, 0xc9967a, 0xb48a6e, 0x8d5f45, 0x6b4532, 0xd8a888, 0xa87458];
const HAIR = [0x1e1a16, 0x3a2a1e, 0x5a3e28, 0x8a6a48, 0xb0a090, 0x2a2e33, 0x6a3020];
const ACCENT = [0xc98b2a, 0x3a8ac9, 0xc94a3a, 0x6aa04a, 0xd0d0c8, 0x8a5ac9];

export class CrowdView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.cast = new StreetCast(this.group);
    this.time = 0;
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const mats = { suit: white, pad: white, skin: white, hair: white, accent: white };
    this.rig = buildRig(mats);
    const bun=new THREE.Mesh(new THREE.SphereGeometry(.064,12,10),white);
    bun.position.set(0,.785,-.104);
    this.rig.torso.add(bun);
    this.rig.parts.push({mesh:bun,kind:'hair'});
    this.bun=bun;
    this.meshes = this.rig.parts.map(({ mesh, kind }) => {
      const im = new THREE.InstancedMesh(mesh.geometry, white, MAX);
      im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      im.userData.kind = kind; this.group.add(im);
      return im;
    });
    this.looks = new Map();
    this.color = new THREE.Color();
    this.gait = new Map();     // id -> phase
  }
  look(id) {
    let l = this.looks.get(id);
    if (!l) {
      const r = new Rng(seedFromString(id));
      l = { suit: r.pick(SUITS), pad: r.pick([0x2a2e33, 0x3a3530, 0x22262a, 0x4a4038]), skin: r.pick(SKIN), hair: r.pick(HAIR), accent: r.pick(ACCENT), scale: r.range(0.92, 1.06) };
      l.phase = r.range(0, 6.28);
      l.pace = r.range(0.9, 1.1);
      // Colours and gait seeds regenerate from the id. Don't keep a record of
      // every passer-by ever seen during a long flight across the planet.
      if (this.looks.size >= MAX * 8) {
        const first = this.looks.keys().next().value;
        this.looks.delete(first);
        this.gait.delete(first);
      }
      this.looks.set(id, l);
    }
    return l;
  }
  // agents: [{ id, pos:[x,y,z] (render space), facing, pose, moving, age }]
  update(agents, dt, eye, scope) {
    this.time += dt;
    if (eye) agents = this.cast.update(agents, dt, eye, id => this.look(id), scope);
    const n = Math.min(MAX, agents.length), rig = this.rig;
    for (let i = 0; i < n; i++) {
      // a uniform; a gang's colours (gen/gangs.js) on its members: the jacket in them, dark below, the trim bright
      const a = agents[i], L = a.badge ? { ...this.look(a.id), suit:a.badge.suit, pad:a.badge.pad, accent:a.badge.accent } : a.uniform ? { ...this.look(a.id), suit: 0x1f2a3c, pad: 0x14181e, accent: 0xd9b53a } : a.crew ? { ...this.look(a.id), suit: this.color.setRGB(...a.crew.map(v => v * 0.8)).getHex(), pad: 0x121316, accent: this.color.setRGB(...a.crew.map(v => Math.min(1, v * 1.3 + 0.1))).getHex() } : this.look(a.id);
      let ph = this.gait.get(a.id) ?? L.phase;
      if (a.moving) ph += dt * 4.95 * L.pace * (a.backing ? -1 : 1);
      this.gait.set(a.id, ph);
      const child = a.age < 16 ? 0.55 + a.age * 0.028 : 1;
      rig.root.position.set(a.pos[0], a.pos[1], a.pos[2]);
      rig.root.rotation.set(0, a.facing, 0);
      const woman=a.person && genderOf(a.person)==='woman';
      rig.root.scale.setScalar(L.scale*child*(woman?.949:1));
      rig.torso.scale.set(woman?.89:1,1,1);
      this.bun.scale.setScalar(woman && !a.uniform ? 1 : 0);
      // a recorded take (player/mixamo.js): a fall, getting up, a blow, a fight; laid over the standing pose
      const acted = a.clip && (applyPose(rig, { mode: 'stand', phase: ph, blend: 0, k: 0 }), poseCrowd(rig, a.clip.id, a.clip.t, a.clip.w ?? 1));
      if (acted && a.clip.landing) poseCrowdFall(rig, a.clip.landing, a.clip.t);
      if (!acted) applyPose(rig, { mode: a.moving ? 'walk' : a.pose === 'lie' ? 'lie' : a.pose === 'sit' ? 'sit' : 'stand', phase: ph, blend: a.moving ? 1 : 0, k: 0 });
      if (!acted && a.pose !== 'lie') {
        const wave = this.time * L.pace + L.phase;
        rig.torso.rotation.y += (a.glance || 0) * 0.42;
        if (!a.moving) {
          rig.torso.rotation.z = 0.034 * Math.sin(wave * 0.86);
          rig.torso.rotation.x += 0.022 * Math.sin(wave * 1.76) + 0.09 * (a.watching || 0);
          rig.armR.lower.rotation.x -= 0.07 * (1 + Math.sin(wave)) + 0.5 * (a.watching || 0);
        }
      }
      if (a.q) rig.root.quaternion.copy(a.q);
      if (a.pose === 'lie' && !a.moving && !acted) { // lie centred on the anchor, on its back
        rig.root.position.x += Math.sin(a.facing) * 0.87 * child; rig.root.position.z += Math.cos(a.facing) * 0.87 * child; rig.root.position.y += 0.14;
      }
      if (a.bike) rideBike(rig, a.bike, a.motion, a.pos);
      else if (a.pose === 'sit' && !a.moving) { rig.root.position.x -= Math.sin(a.facing) * 0.12; rig.root.position.z -= Math.cos(a.facing) * 0.12; }
      rig.root.updateMatrixWorld(true);
      for (let j = 0; j < this.meshes.length; j++) {
        const im = this.meshes[j];
        im.setMatrixAt(i, rig.parts[j].mesh.matrixWorld);
        im.setColorAt(i, this.color.setHex(L[im.userData.kind]));
      }
    }
    for (const im of this.meshes) { im.count = n; im.visible = n>0; im.instanceMatrix.needsUpdate = n>0; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
}
