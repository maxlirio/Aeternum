import {clearDamage} from './impact-wear.js';
import {ladderPose,ladderTop,ladderOver} from '../player/moves.js';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {copyRig as clone} from './sparring.js';
import {groundShadows} from './street-cast.js';
import {bootContact} from '../player/grounding.js';
import {lookOf} from '../game/outfits.js';
import {loadAdventurer} from '../player/adventurer.js';
import {ARMS} from '../gen/weapons.js';

export class FieldSection{
  constructor(view,I) {
    this.group=new THREE.Group();
    view.group.add(this.group);
    this.toRender=view.toRender;this.contact=view.contact;this.loading=new Set();
    this.slots=new Map();
    this.group.visible=false;
    this.shadows=groundShadows(this.group,128,.056);
    const assault=I.assault;
    this.prepared=this.prepare(I,assault).catch(error=>{
      if(this.disposed || I.assault!==assault)return;
      console.warn('Field models unavailable, falling back to standard infantry',error);
      this.dispose();
      this.fallback=true;
      assault.ready=true;
    });
  }
  async prepare(I,assault){
    const source=await new GLTFLoader().loadAsync('./assets/soldier.glb');
    if(this.disposed || I.assault!==assault)return;
    const shared={};
    this.equip=async m=>{
      this.loading.add(m.id);
      try{
        const ours=m.side==='ours', suit=ours?'warden':'lancer';
        const look={...lookOf(suit),dyes:{plates:ours?'#345972':'#933e29',top:ours?'#2f4752':'#4c3730',
          legs:ours?'#394853':'#554134',helm:ours?'#7096a2':'#b85227'}};
        const a=await loadAdventurer(null,look,{scene:clone(source.scene),field:shared,ranged:!!ARMS[m.weapon].ranged,
          prepared:!!shared.clips,animations:(shared.clips||source.animations).slice()},m.id);
        if(this.disposed || I.assault!==assault)return;
        a.planet={};a.setHeld(m.weapon);
        a.object.traverse(node=>{if(node.isMesh)node.frustumCulled=true;});
        a.object.visible=false;
        this.group.add(a.object);
        const light=new THREE.Mesh(new THREE.IcosahedronGeometry(.058),new THREE.MeshBasicMaterial({color:ARMS[m.weapon].energy?0x72ebff:0xffea9c}));
        light.visible=false;this.group.add(light);
        if(this.contact)a.setContact(this.contact);
        const feet=['foot_l','foot_r','pelvis'].map(name=>a.object.getObjectByName(name)).filter(Boolean);
        this.slots.set(m.id,{a,light,actor:a.object,feet,floor:0,plant:bootContact(a.object,true),fired:-10,stab:-10,hit:-10});
        for(let j=0;j<9;j++)a.update(.06,0,true);
      }finally{this.loading.delete(m.id);}
    };
    for(const m of I.men)if(m.weapon)await this.equip(m);

    const waiting=()=>[...this.slots.values()].some(({a})=>!a.heldObject()?.userData.ready);
    for(let j=0;j<300&&waiting();j++)await new Promise(r=>setTimeout(r,30));
    if(this.disposed || I.assault!==assault)return;
    if(waiting())throw Error('Missing infantry weapon');
    this.ready=assault.ready=true;
  }
  update(I,dt){
    if(!I.assault.ready || this.disposed)return;
    if(!this.ready)return;
    this.group.visible=true;
    const active=new Set(I.men.map(m=>m.id));
    for(const [id,slot] of this.slots)if(!active.has(id)){
      this.release(slot);this.slots.delete(id);
    }
    for(const m of I.men){
      const s=this.slots.get(m.id);
      if(!s){
        if(m.weapon && this.equip && !this.loading.has(m.id))this.equip(m).catch(error=>console.warn('Replacement soldier',error));
        continue;
      }
      const {a,light}=s,arm=ARMS[m.weapon];
      a.object.visible=true;
      a.object.position.set(...this.toRender(...m.pos));
      a.object.rotation.set(0,m.facing,0);
      const ladder=m.walk?.P.path.ladder;
      if(m.hp && m.climb && ladder){
        const pose=m.posture==='mantle'?ladderOver(ladder,m.overEdge).pose:
          ladderPose(ladder,Math.min(ladderTop(ladder),m.pos[1]),1,null,1.28*m.walk.dir);
        a.update(dt,0,false,{moving:true});
        a.climb(pose,this.toRender);
        s.wasClimbing=true;s.floor=-10000;light.visible=false;
        continue;
      }
      if(s.wasClimbing){
        a.update(0,0,true);
        a.object.rotation.set(0,m.facing,0);
        s.wasClimbing=false;
      }
      if(!m.hp && !s.dead){
        s.dead=true;
        a.die(Math.cos(m.fall-m.facing)>0?'death_back':'death_front');
      } else if(m.hp){
        if(m.hitTime>s.hit){s.hit=m.hitTime;a.flinch(null,Math.round(m.hitTime*1000));}
        if(m.firedT>s.fired){s.fired=m.firedT;a.fired();}
        if(m.stab>s.stab){
          s.stab=m.stab;
          const swing=m.pending;
          const other=swing && swing.other.player?I.hooks?.actor?.():this.slots.get(swing.other.id)?.a.object;
          if(other && I.t-m.stab<.15){
            const contact=strike=>{
              if(m.pending!==swing || !swing.other.hp || !m.hp)return false;
              swing.touch=true;swing.strike=strike;
              return true;
            };
            contact.model=()=>m.pending===swing?other:null;
            swing.swept=!!a.melee(m.weapon,contact);
          }else if(I.t-m.stab<.15)a.melee(m.weapon);
        }
      }
      a.crouch(m.hp ? m.duck*(1-THREE.MathUtils.smoothstep(m.speed,.28,1.1)) : 0);
      a.aimGun(m.hp && arm.ranged?m.aim:0,m.pitch||0);
      a.moveDir(m.stride||0);
      const y=s.floor=a.object.position.y;
      a.update(dt,m.hp?m.speed||0:0,true);
      if(this.contact){
        if(m.hp || m.dead<2){
          s.plant(0,y,0,0,this.contact);
          s.restLift=a.object.position.y-y;
        }else a.object.position.y+=s.restLift||0;
      }
      light.visible=m.hp>0 && I.t-s.fired<.06;
      if(light.visible){const p=a.muzzle();if(p)light.position.copy(p);else light.visible=false;}
      if(!m.hp && m.dead>1.5 && a.heldObject())a.heldObject().visible=false;
    }
    this.shadows(this.slots);
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.shadows.dispose();
    this.group.removeFromParent();
    for(const slot of this.slots.values())this.release(slot);
    this.slots.clear();
  }
  release({a,light}){
      clearDamage(a.object);
      a.object.removeFromParent();light.removeFromParent();
      for(const [node] of a.object.userData.outfit?.on||[])for(const mat of [].concat(node.material))mat.dispose();
      light.geometry.dispose();light.material.dispose();
  }
}
