import {streetOrders,followPost} from './street-orders.js';
import { HAFT_IMPACT, haftDuration, isKnife, KNIFE_IMPACT, pointMove } from './performance.js';
import {ARMS} from '../gen/weapons.js';

// Two sections advance into a defended objective. One of each family per section.
export const sections=[
 ['rf_varga_line','c_halden_m4x','s_kestrel_vector','sg_morrow_pump','p_varga_k9','r_morrow_6','m_caldera_longbow','h_halden_saw','e_sidra_beam_rifle','l_halden_gl','b_greatsword','a_hand_axe','k_shock_baton','q_electro_spear','t_pry_bar'],
 ['rf_kestrel_assault','c_sidra_quiet','s_brakk_sweeper','sg_grell_drum','p_brakk_heavy','r_caldera_hunter','m_ilmari_arctic','h_voss_rail','e_grell_plasma_rifle','l_caldera_rocket','b_energy_sword','a_plasma_axe','k_breaker_hammer','q_glaive','t_arc_welder'],
 ['rf_varga_bullpup','c_varga_grenadier','s_halden_sidefeed','sg_halden_riot','p_halden_duty','r_tessaly_duellist','m_tern_sentinel','h_brakk_rotary','e_voss_arc_caster','l_brakk_revolving','b_cutlass','a_battle_axe','k_war_mace','q_halberd','t_breaker_wrench']
];
const plus=(p,y)=>[p[0],p[1]+y,p[2]];
const turn=(a,b)=>Math.atan2(b[0]-a[0],b[2]-a[2]);
export function muster(I,plan=null){
  I.men=[];I.n=0;if(!plan){I.plan=null;I.orders=null;}I.shots=[];I.stabs=[];
  if(!plan)I.armor?.end();
  const O=plan?.O||I.obj[1];
  if(!plan){O.prog=-1;O.owner='theirs';}
  const A=I.assault={elapsed:0,ready:!!plan,campaign:!!plan,O,rounds:[],log:[]};
  // Extra interrupted parapets on the streets, using the same collision and
  // render data as the existing objective's works.
  for(const [da,ds,len] of [[-8,-9,6],[-8,13,5],[8,-6,6],[7,15,5]]){
    const a=O.a+da,s=O.s+ds;
    if([-1,0,1].some(k=>I.built(a,s+k*len/2,.6)))continue;
    const ys=Array.from({length:len+1},(_,i)=>I.at(a,s-len/2+i)[1]);
    if(Math.max(...ys)-Math.min(...ys)>.7)continue;
    I.cover.push({i:I.cover.length,a,s,side:da<0?'ours':'theirs',pos:I.at(a,s),
      hp:440,h:.85,face:I.dir+(da<0?0:Math.PI),curve:0,len,ys});
  }
  const reserved=[];
  for(const [squad,list] of sections.entries()){
    const side=squad===2?(plan?.D||'theirs'):(plan?.A||'ours'),sign=side==='ours'?1:-1;
    const walls=I.cover.filter(c=>c.side===side && !c.down && I.near(c.pos,O.pos)<19);
    const slots=walls.flatMap(C=>Array.from({length:Math.floor(C.len/1.65)},(_,i)=>{
      const pos=I.at(C.a-sign*1.23,C.s-C.len/2+1+i*1.65);
      return {C,pos};
    }));
    for(const [j,id] of list.entries()){
      const m=I.spawn(side),lane=((j*7+3*squad)%15-6)*2.15;
      const w=ARMS[id];
      // Campaign squads form up behind their own line and move into the
      // capture radius during preparation. Keep the short range drill separate.
      const localA=-sign*(plan ? (squad===1?56:43) : (squad===0?17:squad===1?24:12));
      const origin=I.at(...I.clear(O.a+localA,O.s+lane,.6));
      let start=plan ? m.pos : origin;
      for(let i=0;i<64;i++){
        const [a,s]=I.local(origin),d=.32*i;
        const x=a+d*Math.cos(i*2.4),y=s+d*Math.sin(i*2.4),p=I.at(x,y);
        if(plan && ((O.a-x)*sign<28 || I.obj.some(o=>I.near(o.pos,p)<27)))continue;
        if(!I.built(x,y,.48)&&!I.push(p[0],p[2],p[1])&&I.men.every(n=>n===m||I.near(n.pos,p)>1.24)){start=p;break;}
      }
      const slot=slots.filter(q=>!reserved.some(p=>I.near(q.pos,p)<1.3))
        .sort((a,b)=>I.near(a.pos,start)-I.near(b.pos,start))[0];
      if(slot&&w.ranged)reserved.push(slot.pos);
      Object.assign(m,{pos:start,weapon:id,squad,at:false,aim:0,duck:0,wait:.09*(j%5),
        firedT:-10,stab:-10,coverSlot:w.ranged?slot:null,cycle:j*.43,
        lane,sign,cool:.5+Math.random(),pushAt:3.4+(j%5)*1.09+(squad===1?2:0)});
    }
  }
  for(const [i,m] of I.men.entries()) train(m,i);
  return A;
}

const delta=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
const clamp=(k,v)=>Math.min(k,Math.max(-k,v));

function train(m,i){
  m.postCd=0;
  m.file=i%5;
  m.reaction=.16+Math.random()*.31;
  m.think=m.reaction;m.target=null;m.lock=0;
  m.vx=m.vz=m.speed=m.stride=m.pitch=0;
  m.reload=0;m.roundCount=0;m.pause=0;m.nextBound=0;
  m.shelter=0;m.turnBias=i%2?1:-1;
  m.posture='forming';m.prone=false;
}

function reinforce(I,m,i){
  const sign=m.side==='ours'?1:-1;
  const weapon=sections[i%3][(i*7)%15];
  Object.assign(m,{sign,weapon,aim:0,at:false,stab:-10,firedT:-10,wait:0,
    lane:(i%9-4)*2.45,cycle:i*.43,pushAt:0});
  train(m,i);
}

function resolve(I,m,x,z){
  const p=m.pos;
  if(m.walk||m.post)return;
  let y=I.ground(x,z);
  if(I.resolve)[x,z]=I.resolve(x,z,y);
  const q=I.push(x,z,y,1.72,.39);
  if(q)[x,z]=q;
  y=I.ground(x,z);
  if(I.hooks.pavement)y=I.hooks.pavement(x,z,y);
  const rise=y-p[1];
  if(Math.abs(rise)>.33 || !Number.isFinite(x+y+z))return;
  const length=Math.hypot(x-p[0],z-p[2]);
  if(length>.02)m.grade=Math.max(-.56,Math.min(.56,rise/length));
  m.pos=[x,y,z];
}

// Steer toward a street corner, braking for both the destination and a change of heading.
// Look ahead for people about to cross this path before their shoulders touch.
function stride(I,m,dt,goal,pace,look){
  const p=m.pos;
  const corner=goal && (I.nav?I.navNext(m,goal,dt):goal);
  const q=corner && (I.route(p,corner)||corner);
  let vx=0,vz=0;
  const heading=q?turn(p,q):m.facing;
  const face=look??heading;
  m.facing+=clamp(dt*(m.speed>2?3.9:5.1),delta(face,m.facing));
  if(q){
    const d=I.near(p,q);
    const strideScale=1-Math.min(.42,Math.abs(m.grade||0)*.8);
    const speed=Math.min(pace*strideScale,Math.sqrt(11*Math.max(0,d-.16)))*(m.lame?.64:1);
    const push=speed*(look==null?Math.max(0,Math.cos(delta(heading,m.facing))):1);
    vx=Math.sin(heading)*push;vz=Math.cos(heading)*push;
    for(const n of I.men){
      if(m===n||n.hp<=0||Math.abs(n.pos[1]-p[1])>1.25)continue;
      const dx=n.pos[0]-p[0],dz=n.pos[2]-p[2],along=dx*Math.sin(heading)+dz*Math.cos(heading);
      if(along<0||along>2.1)continue;
      const cross=dx*Math.cos(heading)-dz*Math.sin(heading);
      if(Math.abs(cross)>1.05)continue;
      const avoid=(1.05-Math.abs(cross))*(2.1-along);
      const steer=(cross>0?-1:1)*avoid;
      vx=vx*(1-.33*avoid)+Math.cos(heading)*steer;
      vz=vz*(1-.33*avoid)-Math.sin(heading)*steer;
    }
  }
  const acc=Math.min(1,dt*(q?8:13)/Math.max(.0001,Math.hypot(vx-m.vx,vz-m.vz)));
  m.vx+=(vx-m.vx)*acc;m.vz+=(vz-m.vz)*acc;
  if(Math.hypot(m.vx,m.vz)>.015)resolve(I,m,p[0]+dt*m.vx,p[2]+dt*m.vz);
  const d=I.near(p,m.pos),v=d/dt;
  m.speed+=(v-m.speed)*Math.min(1,dt*16);
  m.moving=m.speed>.11;
  if(d>.001)m.stride=delta(turn(p,m.pos),m.facing);
}

// Resolve residual overlaps symmetrically, then constrain each correction against scenery.
function separate(I,alive,player){
  const bodies=player?[...alive,player]:alive;
  for(let pass=0;pass<2;pass++)for(let i=0;i<alive.length;i++){
    const m=alive[i];if(!m.hp||m.post||m.walk)continue;
    for(let j=i+1;j<bodies.length;j++){
      const n=bodies[j];if(!n.hp||n.walk||n.post)continue;
      const dx=m.pos[0]-n.pos[0],dz=m.pos[2]-n.pos[2];
      if(Math.abs(dx)>1.38||Math.abs(dz)>1.38||Math.abs(m.pos[1]-n.pos[1])>1)continue;
      // Leave room for long barrels unless a blade fighter closes in.
      // Otherwise separation keeps pushing the attacker out of reach.
      const a=ARMS[m.weapon], b=ARMS[n.weapon];
      const ranged=(a.ranged || (n!==player && b?.ranged)) && a.form !== 'blade' && b?.form !== 'blade';
      const d=Math.hypot(dx,dz),gap=(m.side===n.side?.95:ranged?1.35:.98)-d;
      if(gap<=0)continue;
      const scale=gap*(n===player?1:.5),x=d?dx/d*scale:scale,z=d?dz/d*scale:0;
      resolve(I,m,m.pos[0]+x,m.pos[2]+z);
      if(n!==player)resolve(I,n,n.pos[0]-x,n.pos[2]-z);
    }
  }
}

function damage(I,m,e,dmg,blast=false,trace=null){
  if(!e.hp)return;
  if(trace)I.hooks.impact?.(e,trace,m.weapon,dmg);
  if(e.player){
    I.hooks.hitPlayer?.(Math.max(1,Math.round(dmg*.57)),I.F.b.name,m.pos);
  }else{
    const how = blast ? 'blast' : ARMS[m.weapon]?.form === 'maul' ? 'hammer' : null;
    I.hurt(e,dmg*.69,m.side,[e.pos[0]-m.pos[0],e.pos[2]-m.pos[2]],how);
  }
  I.events.push({type:'contact',weapon:m.weapon,p:e.pos,down:!e.hp});
  I.assault.log.push({t:I.assault.elapsed,from:m.id,to:e.id,id:m.weapon,down:!e.hp});
}
const chest=e=>plus(e.pos,e.duck>.55?.78:1.24);
// Only the distant target search can reuse a sample. Check smoke and
// cover on every decision, and do a fresh collision trace for every shot.
const sightings=new WeakMap();
const moved=(p,x,y,z)=>Math.abs(p[0]-x)+Math.abs(p[1]-y)+Math.abs(p[2]-z)>.32;
const visible=(I,m,e)=>{
  if(!I.sees(m.pos,e.pos,m,e))return false;
  const a=m.pos,b=e.pos;
  if ((a[0]-b[0])**2+(a[2]-b[2])**2<36) return I.blockAt(plus(a,1.42),chest(e))===null;
  const now=I.assault.elapsed, low=e.duck>.55;
  const old=sightings.get(m);
  if (old && old.target===e && now<old.until && old.low===low &&
      !moved(a,old.x,old.y,old.z) && !moved(b,old.u,old.v,old.w)) return old.clear;
  const clear=I.blockAt(plus(a,1.42),chest(e),true)===null;
  sightings.set(m,{target:e,until:now+.085,low,clear,x:a[0],y:a[1],z:a[2],u:b[0],v:b[1],w:b[2]});
  return clear;
};
function clearLane(I,m,e,allies){
  const a=m.pos,b=e.pos,dx=b[0]-a[0],dz=b[2]-a[2],len=dx*dx+dz*dz||1;
  return !allies.some(n=>{
    if(n===m||n.side!==m.side||!n.hp)return false;
    const x=n.pos[0]-a[0],z=n.pos[2]-a[2],k=(x*dx+z*dz)/len;
    const y=a[1]+1.37+(chest(e)[1]-a[1]-1.37)*k-n.pos[1];
    return k>0 && k<1 && y>-.1&&y<(n.duck>.55?1.31:1.95)&&Math.hypot(x-k*dx,z-k*dz)<.49;
  });
}
function shoot(I,m,e,d,w){
  const from=plus(m.pos,1.37),to=chest(e);
  const spread=w.spread*d+(w.launcher?.75:.30)+m.sup*.58+e.speed*.06;
  for(let k=0;k<3;k++)to[k]+=(Math.random()-.5)*spread*2;
  const block=I.blockAt(from,to);
  const end=block===null?to:I.along(from,to,block);
  const hit=block===null && Math.hypot(to[0]-e.pos[0],to[2]-e.pos[2])<.36 && Math.abs(to[1]-chest(e)[1])<.46;
  m.firedT=I.t;
  if(m.post)m.postShots=(m.postShots||0)+1;
  I.shots.push({from,to:end,weapon:m.weapon,shooter:m.id,side:m.side,t:I.t,hit,stop:block!==null,n:++I.shotN});
  if(w.launcher)I.assault.rounds.push({m,end,at:I.t+d/34});
  else if(hit)damage(I,m,e,Math.min(54,Math.max(13,w.dmg*.41)),false,{from,to});
  if(e.hp)e.sup=Math.min(1,e.sup+.27);
  m.burst=(m.burst||0)+1;
  if(w.every<.2&&m.burst<3)m.cool=w.every;
  else{m.cool=.56+w.every+Math.random()*.86;m.burst=0;}
  if(++m.roundCount>=(w.launcher?1:w.every<.2?15:6)){
    m.reload=w.launcher?3.7:1.72;m.roundCount=0;m.burst=0;
  }
}

// Reassess only after a reaction interval. A nearby threat can interrupt a watch,
// but small changes in distance do not make the soldier swivel to a different target.
function assess(I,m,all,dt){
  m.think-=dt;m.lock-=dt;
  if(m.think>0)return;
  m.think=.17+Math.random()*.17;
  if(m.target?.hp && m.lock>0 && visible(I,m,m.target))return;
  const candidates=[];
  for(const e of all){
    if(e.side===m.side||!e.hp||(!ARMS[m.weapon].ranged&&Math.abs(m.pos[1]-e.pos[1])>1.35))continue;
    const d=I.near(m.pos,e.pos);
    if(m.post && Math.abs(delta(turn(m.pos,e.pos),m.post.face))>(m.post.roof?1.37:.88))continue;
    if(d>(m.post?98:67) || (d>6 && Math.abs(delta(turn(m.pos,e.pos),m.facing))>1.95 && I.t-e.firedT>2))continue;
    const threat=e.player && m.threat>0?6:0;
    candidates.push([d-(m.target===e?3:0)-threat+(e.duck>.6?5:0),e]);
  }
  candidates.sort((a,b)=>a[0]-b[0]);
  const next=candidates.find(([,e])=>visible(I,m,e))?.[1];
  if(next!==m.target){m.target=next;m.aim*=.35;m.cool=Math.max(m.cool,m.reaction);}
  if(next)m.lock=.8+Math.random()*1.2;
}

function objective(I,m,O){
  if(m.order===O)return;
  m.order=O;m.turned=null;
  if(m.coverSlot && I.near(m.coverSlot.pos,O.pos)>21)m.coverSlot=null;
  const s=O.s+Math.max(-12,Math.min(12,m.lane));
  m.approach=I.at(...I.clear(O.a-9*m.sign,s,.6));
  m.rallyPoint=I.at(...I.clear(O.a-23*m.sign,s,.7));
  m.point=I.at(...I.clear(O.a+(m.file-2)*1.43,O.s+Math.max(-7,Math.min(7,m.lane*.49)),.6));
  m.entry=I.at(...I.clear(O.a-m.sign*2,O.s+Math.sign(m.lane||1)*(8+m.file*1.42),.65));
}
function findWall(I,m){
  let best=null,score=27;
  for(const C of I.cover){
    if(C.down || C.side!==m.side || I.near(C.pos,m.order.pos)>22)continue;
    for(let t=1;t<C.len-.25;t+=1.65){
      const pos=I.at(C.a-m.sign*1.35,C.s-C.len/2+t);
      const d=I.near(pos,m.pos);
      if(d>=score||I.built(...I.local(pos),.42)||I.men.some(n=>n!==m&&n.hp&&n.coverSlot&&I.near(n.coverSlot.pos,pos)<1.34))continue;
      best={C,pos};score=d;
    }
  }
  return best;
}

function act(I,m,dt,all){
  const A=I.assault,P=I.plan,O=P?.O||A.O;
  const t=P?.t??A.elapsed,attacking=m.side===(P?.A||'ours');
  const staging=P?.phase==='prep'||P?.phase==='back';
  const falling=P?.over&&P.over!==m.side;
  const w=ARMS[m.weapon],p=m.pos;
  objective(I,m,O);
  m.flinch=Math.max(0,m.flinch-dt);m.sup=Math.max(0,m.sup-dt*.31);
  m.cool-=dt;m.reload-=dt;m.pause-=dt;m.nextBound-=dt;m.threat=Math.max(0,m.threat-dt);
  m.barkCd-=dt;
  if(A.elapsed<m.wait)return;
  if(m.assignment && followPost(I,m,O,dt,stride))return;
  assess(I,m,all,dt);
  const e=m.target?.hp?m.target:null,d=e?Math.hypot(I.near(p,e.pos),e.pos[1]-p[1]):Infinity;
  const bearing=e?turn(p,e.pos):null;
  const underFire=m.sup>.48||m.flinch>0||m.reload>0;
  if(underFire)m.shelter=.45+m.reaction;
  else m.shelter=Math.max(0,m.shelter-dt);
  if(m.post){
    const hide=m.shelter>0||m.flinch>0;
    m.duck+=(Number(hide)-m.duck)*Math.min(1,dt*8);
    m.facing+=clamp(dt*3.3,delta(bearing??m.post.face,m.facing));
    m.posture=hide?'taking cover':m.post.roof?'rooftop watch':'window watch';
    m.aim=Math.min(1,Math.max(0,m.aim+dt*(hide?-5:3)));
    m.pitch=e?Math.atan2(p[1]+1.37-chest(e)[1],I.near(p,e.pos)):0;
    if(e&&m.aim>.92&&d<w.reach&&!hide&&m.cool<=0&&Math.abs(delta(bearing,m.facing))<.09
        &&visible(I,m,e)&&clearLane(I,m,e,all)){

      shoot(I,m,e,d,w);
    }
    return;
  }
  if(m.coverSlot?.C.down)m.coverSlot=null;
  if(!m.coverSlot && (m.wounded || (w.ranged && (!attacking||staging))) && !(m.search>0)){
    m.coverSlot=findWall(I,m);m.search=2.5;
  }
  m.search=(m.search||0)-dt;
  const slot=m.coverSlot,inCover=slot&&I.near(p,slot.pos)<.68;
  const duck=(inCover&&(m.shelter>0||staging||m.cool>.67))||(m.flinch>0&&m.sup>.55);
  // Brake before dropping a knee. Running strides fold too far if a crouch is
  // layered onto a leg already swinging behind the hips.
  m.duck+=(Number(duck && m.speed<.35)-m.duck)*Math.min(1,dt*7);
  m.goal=inCover?slot:null;m.state=inCover?'hold':'move';
  const stop=(state,look=bearing)=>{m.posture=state;stride(I,m,dt,null,0,look);};
  const run=(dest,pace,state,look=null)=>{
    m.posture=state;m.aim=Math.max(0,m.aim-dt*2.9);stride(I,m,dt,dest,pace,look);
  };
  if(m.flinch>0){
    m.pending=null;m.aim=Math.max(0,m.aim-dt*4);
    return stop('reeling',null);
  }
  if(m.pending){
    const q=m.pending;
    // The render rig can supply an impact mark. It never decides the hit tick.
    if(q.at<=I.t){
      const v=q.other;
      const reach=q.range ?? (isKnife(w) ? 1.14 : w.reach);
      if(v.hp && Math.hypot(I.near(p,v.pos),v.pos[1]-p[1])<=reach && Math.abs(delta(turn(p,v.pos),m.facing))<.83 && visible(I,m,v))
        damage(I,m,v,w.dmg*.86,false,q.strike);
      m.pending=null;
    }
    return stop('striking',turn(p,q.other.pos));
  }
  if(m.duck>.32 && !duck)return stop('rising');
  if(falling)return run(m.rallyPoint,4.2,'withdrawing');
  if(P?.phase==='dig' && d>9){
    const hold=slot?.pos||m.point;
    return I.near(p,hold)<.65?stop('watching'):run(hold,2.3,'regrouping');
  }
  if(staging&&d>6){
    const dest=w.ranged&&slot?slot.pos:m.approach;
    if(I.near(p,dest)>.54)return run(dest,2.65,'forming');
    return stop('watching',bearing??I.dir+(m.sign<0?Math.PI:0));
  }
  if(duck){m.aim=Math.max(0,m.aim-dt*3);return stop('sheltering');}
  if(!w.ranged){
    // Only two close attackers commit at a time. A third screens a free side
    // until an opening appears instead of piling through the same opponent.
    if(e && d<4.3){
      const occupied=all.filter(n=>n!==m&&n.hp&&n.side===m.side&&n.target===e&&n.weapon&&!ARMS[n.weapon].ranged&&I.near(n.pos,e.pos)<Math.min(2.6,d));
      if(occupied.length>=2){
        const a=bearing+Math.PI+1.16*m.turnBias;
        const gap=[e.pos[0]+Math.sin(a)*2.5,e.pos[1],e.pos[2]+Math.cos(a)*2.5];
        if(I.near(p,gap)<.56)return stop('guarding');
        return run(gap,1.7,'circling',bearing);
      }
      if(e.pending?.other===m && m.cool>.2 && e.pending.at-I.t>.13){
        const a=bearing+m.turnBias*1.96;
        return run([p[0]+Math.sin(a),p[1],p[2]+Math.cos(a)],2.15,'slipping',bearing);
      }
    }
    // Bring the striking face into reach before committing to the swing.
    const swing = haftDuration(w);
    const sequence = m.attackIndex ?? 0;
    const move = pointMove(w, sequence);
    let reach;
    if (move && w.form === 'lance') reach = move.finish ? 1.57 : move.sweep ? 1.41 : 1.30;
    else if (move) reach = move.cut ? (w.two ? 1.27 : 1.05) : (w.two ? 1.16 : 1.04);
    else if (isKnife(w)) reach = .97;
    else if (swing) reach = w.two ? (w.form === 'maul' ? 1.33 : 1.46) : 1.04;
    else reach = Math.min(w.reach * .87, w.two ? 1.46 : 1.18);
    if(e&&d<reach+.08&&visible(I,m,e)){
      if(m.cool>.28 && m.cool<.82){
        const yaw=bearing+Math.PI+m.turnBias*.67;
        return run([p[0]+Math.sin(yaw),p[1],p[2]+Math.cos(yaw)],1.3,'recovering',bearing);
      }
      stop('guarding');
      if(m.cool<=0 && m.speed<.58 && Math.abs(delta(bearing,m.facing))<.25){
        m.stab=I.t;I.events.push({type:'swing',p:m.pos,weapon:m.weapon});
        m.cool=Math.max(w.every,1.35);
        m.attackIndex = sequence + 1;
        const impact = move ? move.impact + .055 : isKnife(w) ? KNIFE_IMPACT : swing ? swing * HAFT_IMPACT : .39;
        m.pending = {at:I.t+impact, other:e, sequence, range:move ? reach + .20 : undefined};
      }
      return;
    }
    if(d>6 && t<m.pushAt*.56)return stop('waiting');
    if(d>7 && (!m.turned || m.turned!==O) && I.near(p,m.entry)>1.8)
      return run(m.entry,3.72,'flanking');
    m.turned=O;
    if(e){
      const angle=bearing+Math.PI+m.turnBias*Math.min(.52,d*.12);
      return run([e.pos[0]+Math.sin(angle)*reach*.67,e.pos[1],e.pos[2]+Math.cos(angle)*reach*.67],
        d<2.7?1.82:3.95,'closing',d<3?bearing:null);
    }
    return run(m.point,2.36,'securing');
  }
  // Give the barrel room without backing through a wall or over a drop.
  // Commit to one escape step, then settle before firing again.
  if(m.breakUntil>I.t && d<3.2)return run(m.breakTo,2.26,'opening space',bearing);
  if(e&&d<(w.two?2.04:1.52)&&!(m.breakCd>I.t)&&!m.lame){
    m.breakCd=I.t+1.65;
    for(const angle of [.56,-.56,1.36,-1.36]){
      const yaw=bearing+Math.PI+angle*m.turnBias;
      const at=I.at(...I.local([p[0]+Math.sin(yaw)*1.46,p[1],p[2]+Math.cos(yaw)*1.46]));
      if(Math.abs(at[1]-p[1])>.29||I.built(...I.local(at),.48)||I.blockAt(plus(p,.56),plus(at,.56))!==null)continue;
      if(all.some(n=>n.hp&&n!==m&&I.near(n.pos,at)<1.05))continue;
      m.breakTo=at;m.breakUntil=I.t+.64;
      return run(at,2.26,'opening space',bearing);
    }
  }
  const plan=m.lanePlan;
  const guarding=m.role==='overwatch'||m.role==='ambush';
  const release=m.pushAt+(m.role==='reserve'?14:m.squad===0?8:1);
  const hold=slot && (m.wounded||!attacking||t<release||guarding&&t<29) && d>4;
  if(!slot&&m.wounded&&d<6&&!m.lame)return run(m.rallyPoint,2.7,'breaking contact',bearing);
  if(m.role==='reserve'&&t<release&&!slot&&d>18)return stop('reserve');
  if(m.role==='ambush' && !slot && plan && d>13 && I.near(p,plan.corner)>1.2)
    return run(plan.corner,2.95,'guarding side street');
  if(m.role==='hook' && plan && t>m.pushAt && m.hooked!==O && d>7){
    const dest=m.rounded===O?plan.entry:plan.corner;
    if(I.near(p,dest)<1.75){
      if(m.rounded===O)m.hooked=O;else m.rounded=O;
    }else if(t<23)return run(dest,3.45,'turning the corner');
  }
  if(hold&&!inCover)return run(slot.pos,3.56,'seeking cover');
  // Paired bounds. During each bound the opposite file stays up and covers.
  const bound=(Math.floor(t/3.7)+m.file+m.squad)%2===0;
  const see=e&&d<w.reach&&visible(I,m,e);
  const blocked=see && (!clearLane(I,m,e,all) || (w.launcher && (d<7||all.some(n=>n.hp&&n.side===m.side&&I.near(n.pos,e.pos)<4.8))));
  const go=!hold && (!see || (attacking && bound && d>8) || blocked);
  if(go && m.pause<=0 && d>3.3 && I.near(p,m.point)>.58){
    if(m.nextBound<=0){m.nextBound=1.7+m.reaction;m.pause=0;}
    if(m.nextBound<.12)m.pause=.66+m.reaction;
    const dest=blocked&&I.near(p,m.entry)<7?m.entry:m.point;
    return run(dest,underFire?3.85:3.1,'bounding');
  }
  stop(see?'covering':'watching',bearing??I.dir+(m.sign<0?Math.PI:0));
  if(!see||blocked||m.reload>0){m.aim=Math.max(0,m.aim-dt*2);return;}
  m.pitch=Math.atan2(p[1]+1.37-chest(e)[1],I.near(p,e.pos));
  if(Math.abs(delta(bearing,m.facing))>.14||m.speed>.54)return;
  m.aim=Math.min(1,m.aim+dt*3.75);
  if(m.cool<=0&&m.aim>.94&&m.duck<.23)shoot(I,m,e,d,w);
}

export function advanceAssault(I,dt,alive,you){
  const A=I.assault;
  if(A.log.length>512)A.log.splice(0,128);
  A.elapsed+=dt;
  streetOrders(I,alive);
  const player=A.player??={id:'player',player:true,sup:0,firedT:-10};
  player.hp=you?.alive&&you.side&&!you.tank?100:0;
  if(player.hp)Object.assign(player,{pos:you.pos,side:you.side,weapon:you.weapon,duck:you.low||0,speed:you.speed||0});
  const all=player.hp?[...alive,player]:alive;
  for(const b of A.rounds){
    if(b.at>I.t)continue;
    for(const e of all){
      const d=I.near(e.pos,b.end);
      if(d<4.6 && I.blockAt(plus(b.end,.22),plus(e.pos,1))===null)damage(I,b.m,e,62*(1-d/4.6),true);
    }
    I.events.push({type:'nade',p:b.end,R:4.6});
    I.damageCover(b.end,4.6,62);
  }
  A.rounds=A.rounds.filter(b=>b.at>I.t);
  for(const [i,m] of I.men.entries()){
    if(!m.hp){m.dead+=dt;continue;}
    if(!m.reaction)reinforce(I,m,i);
    if(!m.post&&!m.walk&&I.hooks.pavement)m.pos[1]=I.hooks.pavement(m.pos[0],m.pos[2],m.pos[1]);
    act(I,m,dt,all);
  }
  separate(I,alive,player.hp?player:null);
}
