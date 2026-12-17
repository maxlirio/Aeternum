import {ARMS} from '../gen/weapons.js';

const height=(p,h=1.35)=>[p[0],p[1]+h,p[2]];
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const turn=(m,angle,dt)=>{m.facing+=Math.max(-4*dt,Math.min(4*dt,wrap(angle-m.facing)));};

// Evaluate both approaches in the objective's local frame. Prefer a screened
// route with a short final crossing and avoid sending another file into a loss.
function corridor(I,O,team,flank){
  const sign=team==='ours'?1:-1;
  let best;
  for(const offset of [8,13,19]){
    const s=O.s+offset*flank;
    const entry=I.at(...I.clear(O.a-3*sign,s,.68));
    const corner=I.at(...I.clear(O.a-10*sign,s,.7));
    const beyond=I.at(O.a+8*sign,O.s);
    const ramp=Math.abs(corner[1]-entry[1])/Math.max(1,I.near(corner,entry));
    const screen=!I.sees(corner,beyond);
    const obstacles=I.built(O.a-6*sign,s,1.35);
    const barricade=I.cover.find(c=>!c.down&&c.side===team&&I.near(c.pos,corner)<5);
    const exposed=I.men.filter(n=>n.side===team&&I.near(n.pos,entry)<9)
      .reduce((k,n)=>k+(n.hp?n.sup: n.dead<12?1.7:0),0);
    const score=(screen?5:0)+(barricade?4:0)-(obstacles?4:0)-ramp*15-exposed*2-I.near(entry,O.pos)*.17;
    if(!best||score>best.score)best={entry,corner,score,screen,barricade,flank};
  }
  return best;
}

function vantage(I,m,O,roof,occupied){
  const choices=[];
  for(const post of I.posts){
    if(post.dead||post.by||post.roof!==roof||!post.k||occupied.has(post.b))continue;
    const dist=I.near(post.pos,O.pos),approach=I.near(m.pos,post.path[0]);
    if(dist<6||dist>60||approach>55||Math.abs(post.pos[1]-O.pos[1])>18)continue;
    const view=((O.pos[0]-post.pos[0])*post.n[0]+(O.pos[2]-post.pos[2])*post.n[1])/dist;
    if(view<.25)continue;
    const angle=Math.abs(post.s-O.s)/dist;
    const score=angle*9+view*6-approach*.49-dist*.14-post.path.length*.14;
    choices.push({post,score});
  }
  for(const {post} of choices.sort((a,b)=>b.score-a.score).slice(0,20)){
    if(!I.sees(post.pos,O.pos,{post}))continue;
    if(roof&&I.blockAt(height(post.pos),height(O.pos))!==null)continue;
    if(I.nav&&!I.nav.path(...I.local(m.pos),post.ea,post.es))continue;
    return post;
  }
}

// Reconsider the lanes as cover goes down. Keep a post reserved for the entire
// approach, including the return trip, so no two soldiers share a ladder.
export function streetOrders(I,alive){
  const A=I.assault,O=I.plan?.O||A.O;
  if(A.review>I.t&&A.focus===O)return;
  A.review=I.t+3;A.focus=O;
  const claimed=new Set();
  for(const m of I.men){
    const P=m.assignment;
    if(!P)continue;
    if(P.dead||!m.hp){
      if(P.by===m.id)P.by=null;
      m.assignment=null;m.post=null;m.walk=null;m.climb=false;continue;
    }
    claimed.add(P.b);
  }
  for(const side of ['ours','theirs']){
    const team=alive.filter(m=>m.side===side&&m.weapon);
    const left=corridor(I,O,side,-1),right=corridor(I,O,side,1);
    const lane=left.score>right.score?left:right;
    const support=lane===left?right:left;
    const defenders=side!==(I.plan?.A||'ours');
    const split=Math.abs(left.score-right.score)<3;
    for(const m of team){
      const family=ARMS[m.weapon].family;
      if(m.assignment)continue;
      if(m.wounded){m.role='withdraw';continue;}
      m.lanePlan=split && m.lane*lane.flank<0?support:lane;
      m.role=defenders?'hold':'advance';
      if(['marksman','heavy'].includes(family)&&I.posts.length&&I.near(m.pos,O.pos)<52&&!(m.postCd>I.t)){
        const roof=family==='marksman';
        const P=vantage(I,m,O,roof,claimed);
        if(P){
          P.by=m.id;m.assignment=P;m.postObjective=O;m.deadline=I.t+31;
          m.role=roof?'roof':'window';claimed.add(P.b);
          m.path=null;continue;
        }
        m.postCd=I.t+14;
      }
      if(!ARMS[m.weapon].ranged){m.role='intercept';continue;}
      if(['marksman','heavy','launcher'].includes(family))m.role='overwatch';
      else if(['smg','shotgun','carbine'].includes(family)){
        m.role=defenders?'ambush':'hook';
      }else if(m.file===1||m.file===3)m.role='reserve';
    }
  }
}

function release(m,I){
  const P=m.assignment;
  if(P?.by===m.id)P.by=null;
  m.climb=false;m.assignment=null;m.walk=null;m.post=null;m.path=null;
  m.postCd=I.t+14;m.role='advance';m.think=0;
}

// Path vertices are authored by the building generator, including the exterior
// door, stair landings, ladder rungs and roof edge. Traverse in reverse to leave.
export function followPost(I,m,O,dt,stride){
  const P=m.assignment;
  if(!P)return false;
  const route=P.path,back=O!==m.postObjective||I.plan?.over||P.dead;
  if(P.dead){release(m,I);return false;}
  if(m.post){
    if(!back && !(m.wounded&&m.sup>.35))return false;
    m.walk={P,i:route.length-1,dir:-1};m.post=null;
  }
  m.duck=0;m.aim=0;m.goal=null;m.state='move';
  if(!m.walk){
    if(back||I.t>m.deadline){release(m,I);return false;}
    if(I.near(m.pos,route[0])>.69){
      m.posture='approaching '+m.role;
      stride(I,m,dt,route[0],3.65,null);return true;
    }
    m.walk={P,i:-1,dir:1};m.vx=m.vz=0;
  }
  const w=m.walk,j=w.i+w.dir;
  if(j<0||j>=route.length){
    if(w.dir>0){
      m.post=P;m.walk=null;m.speed=0;m.climb=false;m.moving=false;m.state='hold';
      if(!P.roof)I.hooks.glass?.(P);
    }else release(m,I);
    return true;
  }
  const a=m.pos,b=route[j],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const rung=route.lad&&Math.max(w.i,j)===route.lad;
  const ledge=route.lad&&Math.max(w.i,j)===route.lad+1;
  if(b.door)I.hooks.door?.(b.door);
  if(route[w.i]?.door)I.hooks.door?.(route[w.i].door);
  const d=Math.hypot(dx,dy,dz),pace=rung?1.28:ledge?.71:Math.abs(dy)>.1?1.85:2.88;
  const step=Math.min(1,pace*dt/Math.max(.0001,d));
  m.climb=!!(rung||ledge);
  m.posture=rung?'ladder':ledge?'mantle':Math.abs(dy)>.1?'stairs':'crossing';
  turn(m,m.climb?route.ladFace:Math.atan2(dx,dz),dt);
  m.pos=[a[0]+dx*step,a[1]+dy*step,a[2]+dz*step];
  m.moving=true;m.speed=pace;m.stride=0;
  if(ledge)m.overEdge=Math.min(1,I.near(m.pos,route[2])/Math.max(.1,I.near(route[2],route[3])));
  if(step===1)w.i=j;
  return true;
}
