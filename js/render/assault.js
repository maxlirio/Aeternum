import * as T from 'three';
import {yard,sentry} from './range-yard.js';
import {loadAdventurer} from '../player/adventurer.js';
import {lookOf} from '../game/outfits.js';
import {ARMS,ARMS_BY_MODEL} from '../gen/weapons.js';
import {Sound} from './sound.js';

const sections=[
 ['Rifles','rf_varga_line','rf_kestrel_assault','rf_varga_bullpup'],
 ['Carbines','c_halden_m4x','c_sidra_quiet','c_varga_grenadier'],
 ['Submachine guns','s_tern_machine_pistol','s_kestrel_vector','s_halden_sidefeed'],
 ['Shotguns','sg_morrow_pump','sg_grell_drum','sg_tern_coach'],
 ['Pistols','p_varga_k9','p_brakk_heavy','p_tern_shadow'],
 ['Revolvers','r_morrow_6','r_grell_charge','r_caldera_hunter'],
 ['Marksman rifles','m_ilmari_arctic','m_caldera_bullpup','m_voss_anti_materiel'],
 ['Heavy weapons','h_brakk_rotary','h_halden_saw','h_voss_rail'],
 ['Energy weapons','e_grell_plasma_pistol','e_sidra_beam_rifle','e_voss_arc_caster'],
 ['Launchers','l_halden_gl','l_caldera_rocket','l_brakk_revolving'],
 ['Blades','b_combat_knife','b_energy_sword','b_greatsword'],
 ['Axes','a_hand_axe','a_plasma_axe','a_battle_axe'],
 ['Blunt weapons','k_shock_baton','k_war_mace','k_breaker_hammer'],
 ['Polearms','q_electro_spear','q_staff','q_halberd'],
 ['Tools','t_breaker_wrench','t_pry_bar','t_arc_welder']
];
const $=id=>document.getElementById(id), group=$('group'),item=$('item'),play=$('play'),status=$('status');
const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d',{alpha:false});
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(1280,720);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.09;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(42,16/9,.035,100);
yard(scene);
const sound=new Sound(),V=T.Vector3;
const record=new URLSearchParams(location.search).has('capture');
const cast=await Promise.all(['warden','breacher','lancer'].map(async (look,i)=>{
  const a=await loadAdventurer('./assets/soldier.glb',lookOf(look),null,'range:'+look);
  a.planet={seed:0,universeSeed:[0,1]};scene.add(a.object);
  const drone=sentry(scene);
  const light=new T.PointLight(0xffb863,0,3);scene.add(light);
  return {a,drone,light,x:(i-1)*2.85,z:(1-i)*.65};
}));
const sparks=[],lines=[],smooth=T.MathUtils.smoothstep;
function burst(pos,color,count,power) {
  for(let i=0;i<count;i++){
    const m=new T.Mesh(new T.BoxGeometry(.012,.012,.055),new T.MeshBasicMaterial({color}));
    m.position.copy(pos);
    const v=new V(Math.random()-.5,Math.random()*.9-.15,-Math.random()).multiplyScalar(power);
    scene.add(m);sparks.push({m,v,t:.14+Math.random()*.29});
  }
}
function trace(p,q,color,width,life) {
  const m=new T.Mesh(new T.BoxGeometry(width,width,p.distanceTo(q)),new T.MeshBasicMaterial({color,transparent:true}));
  m.position.lerpVectors(p,q,.5);m.lookAt(q);scene.add(m);lines.push({m,t:life});
}
function clearFx(dt){
  for(const list of [sparks,lines]) for(let i=list.length-1;i>=0;i--){
    const f=list[i],m=f.m;
    if((f.t-=dt)<=0){scene.remove(m);m.geometry.dispose();m.material.dispose();list.splice(i,1);continue;}
    if(f.v){f.v.y-=dt*8;m.position.addScaledVector(f.v,dt);m.lookAt(m.position.clone().add(f.v));}
    else if(f.blast){m.scale.setScalar(1.42-4*f.t);m.material.opacity=f.t*2.1;}
    else m.material.opacity=Math.min(1,f.t*14);
  }
}
let time=0,chapter=0,ids=[],paused=true,busy=false;
const lead=1.35,slot=2.1,duration=lead+slot*3+1.85;
const events=[];
function cue(name,...args){
  if(record) events.push([time,cam.position.toArray(),sound.ear.yaw,name,args]);
  else sound[name](...args);
}
function hit(s){
  const p=s.drone.g.position.clone();p.z-=.2;
  burst(p,0xffd577,s.w.launcher?44:16,s.w.launcher?6:2.6);
  if(s.w.launcher) {
    cue('boom',p.toArray(),6);
    for(const [scale,color] of [[.47,0xfff6bc],[.82,0xff9635],[1.16,0xff5500]]) {
      const m=new T.Mesh(new T.IcosahedronGeometry(scale,1),new T.MeshBasicMaterial({color,transparent:true,opacity:.45,blending:T.AdditiveBlending,depthWrite:false}));
      m.position.copy(p);scene.add(m);lines.push({m,t:.13+scale*.14,blast:true});
    }
  }
  else if(!s.w.ranged)cue('contact',p.toArray(),.82,false,s.id);
  else cue('impact',p.toArray(),s.id);
  s.hit=time;return true;
}
function fire(s){
  const p=s.a.muzzle(),q=s.drone.g.position.clone(),w=s.w;
  s.a.fired();s.light.position.copy(p);s.light.intensity=w.energy?3:5;
  s.light.color.setHex(w.energy?0x5fe5ff:0xffa34b);
  cue('shot',p.toArray(),{id:s.id});
  if(w.launcher)cue('rocket',p.toArray());
  const hue=w.energy?0x67edff:0xffdc91;
  burst(p,hue,w.energy?3:6,.76);
  trace(p,q,hue,w.launcher?.038:w.energy?.017:.008,w.energy?.126:.057);
  hit(s);
}
function update(dt,pre=false){
  clearFx(dt);
  const t=time-lead, active=Math.floor(t/slot), local=t-active*slot;
  const s=cast[Math.max(0,Math.min(2,active))],near=!s.w.ranged;
  cam.fov=near && active>=0 && active<3 ? 57 : 42;
  cam.updateProjectionMatrix();
  if(active<0){
    cam.position.set(-3.4+time*.62,2.38-time*.33,-5.95+time*.86);
    cam.lookAt(0,.96,.85+time);
  }else if(active===3){
    cam.position.set(near?-3.7:-4.35,near?3.3:2.25,-6.1+local*.68);
    cam.lookAt(0,1.03,near?.42:2.6);
  }else{
    const side=active===1?1:-1;
    const range=near?2.17:s.w.two?2.02:1.76;
    cam.position.set(s.x+side*range,near?1.19:1.48,s.z+(near?.62:active===2?-.76:1.16)-local*(near?.22:.51));
    cam.lookAt(s.x,near?.97:1.34,s.z+(near?.62:.38));
  }
  const v=cam.getWorldDirection(new V());sound.listen(cam.position.toArray(),Math.atan2(v.x,v.z));
  for(const [i,c] of cast.entries()){
    const {a,w,x,z,drone}=c,age=t-i*slot;
    if(active===3 && !c.salvo) {
      c.salvo=true;
      c.next=age+.08+i*.22;
    }
    c.a.object.visible=drone.g.visible=active<0 || active===3 || i===active || Math.abs(x-cam.position.x)>1.15;
    const approach=w.ranged?time:age+.9;
    const remain=Math.min(1.48,Math.max(0,1.04-approach));
    const run=remain>=1.48 ? 0 : Math.min(1,remain*5);
    a.object.position.set(x,0,z-(remain>.2 ? remain-.1 : remain*remain*2.5)*2.65);
    a.object.rotation.y=0;
    if(!pre && run>.2 && time>0 && time>=c.nextStep){cue('step',a.object.position.toArray(),'metal',2.65);c.nextStep=time+.315;}
    a.aimGun(w.ranged?smooth(time,.57,1.29):0,0);
    const range=w.ranged?7.25:w.form==='lance'?1.68:w.two?1.18:w.form==='blade'&&w.reach<1.75?.72:.94;
    const recoil=time-c.hit,impulse=Math.max(0,recoil*16*Math.exp(1-recoil*16));
    drone.g.position.set(x,1.26+Math.sin(4*time+i)*.044,z+range+impulse*(w.ranged?.24:.37));
    drone.shell.rotation.x=.07*Math.sin(time*3+i)+impulse*.31;
    drone.shell.rotation.z=.045*Math.cos(time*3+i);
    drone.eye.material.emissive.setHex(recoil<.18?0xffcf71:0xff3300);
    c.light.intensity*=Math.exp(-dt*34);
    if(age>=c.next && !pre){
      if(w.ranged){
        fire(c); c.next+=Math.max(.09,w.every);
        if(c.salvo ? c.next+i*slot>slot*3+1.14 : c.next>1.67)c.next=Infinity;
      }else{
        cue('swing',a.object.position.toArray(),c.id);
        a.melee(c.id,()=>hit(c));c.next=Infinity;
      }
    }
    a.update(dt,run*2.65,true);
  }
}
function draw(){
  renderer.render(scene,cam);
  ctx.drawImage(renderer.domElement,0,0);
  const focus=Math.floor((time-lead)/slot),section=sections[chapter];
  const fade=ctx.createLinearGradient(0,540,0,720);fade.addColorStop(0,'#03151d00');fade.addColorStop(1,'#04101bf2');
  ctx.fillStyle=fade;ctx.fillRect(0,540,1280,180);
  ctx.fillStyle='#0a1c28dd';ctx.fillRect(27,25,331,43);
  ctx.fillStyle='#88ead4';ctx.font='bold 16px monospace';ctx.fillText('AETERNUM    /    ASSAULT RANGE',44,52);
  ctx.fillStyle='#a4eedf';ctx.font='bold 18px monospace';
  ctx.fillText(String(chapter+1).padStart(2,'0')+'  /  15     '+section[0].toUpperCase(),43,625);
  ctx.fillStyle='#fff';ctx.font='bold 36px Helvetica';ctx.fillText(focus<0?'Squad advance':focus===3?'Combined attack':cast[focus].w.name,41,673,865);
  for(let i=0;i<3;i++){
    ctx.fillStyle=focus===i?'#94f1d3':'#96a4ac';ctx.fillRect(967+92*i,659,78,5);
  }
  ctx.fillStyle='#8df0d8';ctx.fillRect(0,716,1280*time/duration,4);
}
async function reset(n,first){
  busy=true;play.disabled=true;status.textContent='Equipping…';
  group.disabled=item.disabled=$('again').disabled=true;
  chapter=n;time=0;events.length=0;clearFx(10);
  ids=sections[n].slice(1);
  if(first)ids=[first,...ids.filter(id=>id!==first)].slice(0,3);
  for(const [i,s] of cast.entries()){
    const id=ids[i];Object.assign(s,{id,w:ARMS[id],hit:-9,salvo:false,next:.24,nextStep:i*.08});
    s.a.setHeld(id);s.light.intensity=0;
  }
  for(let i=0;i<93;i++)update(1/30,true);
  for(let j=0;j<450 && cast.some(c=>!c.a.heldObject()?.userData.ready);j++)await new Promise(r=>setTimeout(r,16));
  if(cast.some(c=>!c.a.heldObject()?.userData.ready))throw Error('Weapon loading failed');
  draw();status.textContent=(n+1)+' / '+sections.length;busy=false;play.disabled=false;
  group.disabled=item.disabled=$('again').disabled=false;
}
function tick(dt){
  if(busy)return;
  time+=dt;update(dt);draw();
}
function menus(){
  item.replaceChildren(new Option('Squad selection',''));
  const key=ARMS[sections[group.selectedIndex][1]].family;
  for(const model of Object.values(ARMS_BY_MODEL))if(model.family===key)item.add(new Option(model.name,model.id));
}
sections.forEach(([name],i)=>group.add(new Option(name,String(i))));
group.onchange=()=>{menus();reset(group.selectedIndex);};
item.onchange=$('again').onclick=()=>reset(group.selectedIndex,item.value);
play.onclick=()=>{sound.wake();paused=!paused;play.textContent=paused?'Play':'Pause';};
menus();await reset(0);
if(record) window.rangeCapture={reset,tick,events,sections,duration,cast,sound};
else{
  let last=performance.now();
  function frame(now){
    const dt=Math.min(.05,(now-last)/1000);last=now;
    if(!paused&&!busy){
      if(time>=duration){group.selectedIndex=(chapter+1)%sections.length;menus();reset(group.selectedIndex);}
      else tick(dt);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
