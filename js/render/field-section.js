import {clearDamage,restoreWounds} from './impact-wear.js';
import {fastRopePose,ladderPose,ladderTop,ladderOver} from '../player/moves.js';
import * as THREE from 'three';
import {copyRig as clone} from './sparring.js';
import {groundShadows} from './street-cast.js';
import {bootContact} from '../player/grounding.js';
import {loadOutfit} from '../player/outfit.js';
import {lookOf} from '../game/outfits.js';
import {loadAdventurer, soldierRig} from '../player/adventurer.js';
import {ARMS} from '../gen/weapons.js';

import {scopeOffset} from './scope-detail.js';
import {soldierLanding} from '../sim/landing.js';
import {fieldDetail, shareSkeletons} from './field-detail.js';

// Cloned materials reference the same texture objects. Upload these during
// the terrain stream so a first sighting doesn't upload both squads at once.
const warming = new WeakMap();
export function warmFieldKits(renderer) {
  if (warming.has(renderer)) return warming.get(renderer);
  const pending = (async () => {
    const suits = await Promise.all(['warden','lancer'].map(id=>loadOutfit(lookOf(id).file)));
    const maps = new Set();
    for (const {scene} of suits) scene.traverse(node=>{
      if (!node.isMesh) return;
      for (const mat of [].concat(node.material))
        for (const value of Object.values(mat)) if (value?.isTexture) maps.add(value);
    });
    let start = performance.now();
    for (const map of maps) {
      renderer.initTexture(map);
      if (performance.now()-start > 3) {
        await new Promise(resolve=>setTimeout(resolve,0));
        start = performance.now();
      }
    }
  })().catch(error=>{
    warming.delete(renderer);
    console.warn('Uniforms will load on demand',error);
  });
  warming.set(renderer,pending);
  return pending;
}

export class FieldSection{
  constructor(view,I,eye) {
    this.group=new THREE.Group();
    view.group.add(this.group);
    this.toRender=view.toRender;this.contact=view.contact;this.loading=new Set();
    this.issued=view.gunMake;
    this.live=!!eye;this.failed=new Set();this.visible=new Set();
    this.slots=new Map();
    this.group.visible=false;
    this.shadows=groundShadows(this.group,128,.056);
    const assault=I.assault;
    this.prepared=this.prepare(I,assault).catch(error=>{
      if(this.disposed || I.assault!==assault)return;
      console.warn('Field models unavailable, falling back to standard infantry',error);
      this.dispose();
      this.fallback=true;
      if(assault)assault.ready=true;
    });
  }
  async prepare(I,assault){
    const source=await soldierRig();
    if(this.disposed || I.assault!==assault)return;
    const shared={clips:source.preparedClips};
    this.equip=async m=>{
      this.loading.add(m.id);
      try{
        const weapon=m.weapon || this.issued[m.side];
        const ours=m.side==='ours', suit=ours?'warden':'lancer';
        const look={...lookOf(suit),dyes:{plates:ours?'#345972':'#933e29',top:ours?'#2f4752':'#4c3730',
          legs:ours?'#394853':'#554134',helm:ours?'#7096a2':'#b85227'}};
        const a=await loadAdventurer(null,look,{scene:clone(source.scene),field:shared,ranged:!!ARMS[weapon].ranged,
          prepared:!!shared.clips,animations:(shared.clips||source.animations).slice()},m.id);
        const palettes=shareSkeletons(a.object);
        if(this.disposed || I.assault!==assault || (!I.men.includes(m) && !I.inbound?.includes(m))){
          this.release({a,palettes});return;
        }
        a.planet={};a.setHeld(weapon);
        a.object.traverse(node=>{
          if(!node.isMesh)return;
          node.frustumCulled=true;
          if(node.isSkinnedMesh){
            // Reuse bind pose bounds across the squad. Allow space for
            // outstretched arms, a prone pose and the landing animation.
            const geo=node.geometry;
            if(!geo.boundingSphere)geo.computeBoundingSphere();
            node.boundingSphere=geo.boundingSphere.clone();
            node.boundingSphere.radius+=1.8;
          }
        });
        restoreWounds(a.object, m);
        a.object.visible=false;
        this.group.add(a.object);
        const feet=['foot_l','foot_r','pelvis'].map(name=>a.object.getObjectByName(name)).filter(Boolean);
        this.slots.set(m.id,{a,weapon,palettes,actor:a.object,feet,elapsed:0,floor:0,plant:bootContact(a.object,true),fired:-10,stab:-10,hit:-10});
        a.update(.06,0,true);
      }finally{this.loading.delete(m.id);}
    };
    // Production battles start on the shared instances. The formation
    // viewer (without an observer) still prepares every authored pose.
    if(this.live){this.ready=true;if(assault)assault.ready=true;return;}
    for(const m of I.men)if(m.weapon)await this.equip(m);

    const waiting=()=>[...this.slots.values()].some(({a})=>!a.heldObject()?.userData.ready);
    for(let j=0;j<300&&waiting();j++)await new Promise(r=>setTimeout(r,30));
    if(this.disposed || I.assault!==assault)return;
    if(waiting())throw Error('Missing infantry weapon');
    this.ready=true;
    if(assault)assault.ready=true;
  }
  update(I,dt,eye,drawn=I.men){
    this.visible.clear();
    if(!this.ready || this.disposed)return;
    this.group.visible=true;
    const score=eye?.scoped && eye.camera
      ? (m,held)=>scopeOffset(eye.camera,this.toRender(...m.pos),held,(!m.hp && m.dead > 1.5) || m.prone,m.duck,eye.tank)
      : null;
    const wanted=eye ? fieldDetail(drawn,eye,this.slots,score,this.issued) : new Map(drawn.map(m=>[m.id,0]));
    for(const [id,slot] of this.slots)if(!wanted.has(id)){
      this.release(slot);this.slots.delete(id);
    }
    // Promote one at a time. The distant representation stays up until
    // the new body and its particular gun have both loaded.
    if(!this.loading.size){
      for(const id of wanted.keys()){
        if(this.slots.has(id)||this.failed.has(id))continue;
        const m=drawn.find(m=>m.id===id);
        if(!m || !(m.weapon || this.issued?.[m.side]))continue;
        this.equip(m).catch(error=>{
          this.failed.add(id);
          console.warn('Replacement soldier',error);
        });
        break;
      }
    }
    for(const m of drawn){
      const s=this.slots.get(m.id);
      if(!s || (!s.dead && !s.a.heldObject()?.userData.ready))continue;
      this.visible.add(m.id);
      this.pose(I,m,s,dt,wanted.get(m.id),eye?.motion?.sample(m,eye.alpha) || m);
    }
    this.shadows(this.slots);
  }
  pose(I,m,s,dt,distance,draw){
      const {a,weapon}=s,arm=ARMS[weapon];
      const first=!a.object.visible;
      a.object.visible=true;
      a.object.position.set(...this.toRender(...draw.pos));
      a.object.rotation.set(0,draw.facing,0);
      s.elapsed+=dt;
      const cadence=distance>20 ? 1/18 : distance>12 ? 1/24 : distance>8 ? 1/32 : 0;
      const quiet=(m.hitTime??-10)<=s.hit && (m.firedT??-10)<=s.fired && (m.stab??-10)<=s.stab;
      if(!first && ((s.settled && !m.hp) || (!m.climb && !s.wasClimbing && !m.pending &&
        Boolean(s.dead)===!m.hp && quiet && s.elapsed<cadence))){
        a.object.position.y+=s.restLift||0;
        return;
      }
      // Regular fronts report movement without an assault stride speed.
      // Measure actual travel between pose samples, including skipped frames.
      const [x,,z]=draw.pos;
      const speed=m.speed ?? (!m.moving ? 0 : first || !s.elapsed ? 3.6 :
        Math.min(7,Math.hypot(x-s.x,z-s.z)/s.elapsed));
      s.x=x;s.z=z;
      dt=Math.min(.1,s.elapsed);s.elapsed=0;
      if(m.hp && m.rappel){
        a.update(dt,0,false,{moving:true});
        a.climb(fastRopePose(m.pos,m.facing,m.rappel),this.toRender);
        s.wasClimbing=true;s.floor=-10000;
        return;
      }
      const ladder=m.walk?.P.path.ladder;
      if(m.hp && m.climb && ladder){
        const pose=m.posture==='mantle'?ladderOver(ladder,m.overEdge).pose:
          ladderPose(ladder,Math.min(ladderTop(ladder),m.pos[1]),1,null,1.28*m.walk.dir);
        a.update(dt,0,false,{moving:true});
        a.climb(pose,this.toRender);
        s.wasClimbing=true;s.floor=-10000;
        return;
      }
      if(s.wasClimbing){
        a.update(0,0,true);
        a.object.rotation.set(0,draw.facing,0);
        s.wasClimbing=false;
      }
      if(!m.hp){
        // The simulation keeps time while a low-detail rig is on screen.
        // Consume only the elapsed part of the fall, even on a promotion.
        const age=m.dead ?? 0;
        if(!s.dead){
          s.dead=true;
          dt=Math.min(age,dt);
          const plan=m.landing ?? soldierLanding(m);
          s.duration=a.die(plan.clip,this.contact,age-dt,plan);
        }else dt=Math.max(0,age-s.age);
        s.age=age;
        s.settled=age>=Math.max(s.duration,1.5);
      } else {
        if(m.hitTime>s.hit){s.hit=m.hitTime;a.flinch(m.hitKind,Math.round(m.hitTime*1000));}
        if(m.firedT>s.fired){s.fired=m.firedT;a.fired();}
        if(m.stab>s.stab){
          s.stab=m.stab;
          const swing=m.pending;
          const other=swing?.other.player?I.hooks?.actor?.():this.slots.get(swing?.other.id)?.a.object;
          if(other && I.t-m.stab<.15){
            const contact=strike=>{
              if(m.pending!==swing || !swing.other.hp || !m.hp)return false;
              swing.strike=strike;
              return true;
            };
            contact.model=()=>m.pending===swing?other:null;
            a.melee(weapon,contact,swing.sequence);
          }else if(I.t-m.stab<.15)a.melee(weapon,null,swing?.sequence);
        }
      }
      a.setProne(!!(m.hp && m.prone));
      a.crouch(m.hp ? (m.duck||0)*(1-THREE.MathUtils.smoothstep(speed,.28,1.1)) : 0);
      a.aimGun(m.hp && arm.ranged?m.aim:0,m.pitch||0);
      a.moveDir(m.stride||0);
      const y=s.floor=a.object.position.y;
      a.update(dt,m.hp?speed:0,true);
      if(this.contact){
        s.plant(0,y,0,0,this.contact);
        s.restLift=a.object.position.y-y;
      }
      if(!m.hp && m.dead>=1.5 && a.heldObject())a.heldObject().visible=false;
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.shadows.dispose();
    this.group.removeFromParent();
    for(const slot of this.slots.values())this.release(slot);
    this.slots.clear();
  }
  release({a,palettes}){
      for(const palette of palettes)palette.dispose();
      clearDamage(a.object);
      a.object.removeFromParent();
      for(const [node] of a.object.userData.outfit?.on||[])for(const mat of [].concat(node.material))mat.dispose();
  }
}
