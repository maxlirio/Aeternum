import { streetFrame } from '../gen/street-frame.js';
import { LAYOUTS } from '../gen/ships.js';

const sat=x=>Math.min(1,Math.max(0,x));
const smooth=x=>{ const u=sat(x); return u*u*(3-2*u); };
const gap=1.58, opening=2.45, descent=2.4;
const lanes=[-.53,.53];

// World-space landing points, each with its own surface height. The rear
// sill, deployed ramp and rope anchors all use the actual ship layout.
export function dropSite(at,facing,surface,clear,preferred=null){
  const ux=Math.sin(facing),uz=Math.cos(facing);
  const place=(x,z,l,d)=>[x+uz*l+ux*d,z-ux*l+uz*d];
  let alternate=null;
  for(let k=0;k<100;k++){
    const r=k?2.6*Math.sqrt(k):0;
    const x=at[0]+r*Math.cos(k*2.4),z=at[2]+r*Math.sin(k*2.4);
    const good=!preferred || preferred(x,z);
    if(!good && alternate)continue;
    const y=surface(x,z);
    if(!Number.isFinite(y))continue;
    const floors=lanes.map(l=>surface(...place(x,z,l,0)));
    if(floors.some(h=>!Number.isFinite(h)||Math.abs(h-y)>.75))continue;
    let ok=true;
    for(const l of [-1.4,0,1.4]){
      for(const d of [-2.2,.5,3.4,6.2]){
        const [a,b]=place(x,z,l,d);
        if(!clear(a,y,b,2) || Math.abs(surface(a,b)-y)>1){ok=false;break;}
      }
      if(!ok)break;
    }
    if(!ok)continue;
    // Reject a courtyard too narrow for the wings, or an approach through
    // a roof. Try a higher hover if the only nearby obstacle is a low roof.
    for(const h of [9,15,23]){
      let blocked=false;
      for(const d of [-22,-11,0,6,12,18])for(const l of [-5,0,5]){
        const [a,b]=place(x,z,l,d);
        if(!clear(a,y+h+Math.max(0,-d)*.18,b,5)){blocked=true;break;}
      }
      if(!blocked && lanes.every(l=>clear(x+uz*l,y,z-ux*l,h))){
        const site={x,z,y:y+h,ux,uz,facing,floors};
        if(good)return site;
        alternate=site;
        break;
      }
    }
  }
  return alternate;
}

// Align the approach and the dismount with a nearby street when possible.
// Only translate the point a short distance, keeping the squad behind the line.
export function streetApproach(at,facing,town){
  if(!town?.roads?.length)return null;
  const uv=town.toLocal(at[0],at[2]);
  let best=null;
  for(const road of town.roads){
    const frame=streetFrame(road);
    if(road.w<6 || frame.length<24)continue;
    const d=Math.min(frame.length-10,Math.max(10,frame.local(uv)[0]));
    const [x,z]=town.toWorld(...frame.at(d));
    const dist=Math.hypot(at[0]-x,at[2]-z);
    if(dist>26)continue;
    const [x1,z1]=town.toWorld(...frame.at(d+1));
    let yaw=Math.atan2(x1-x,z1-z);
    const dot=Math.cos(yaw-facing);
    if(dot<0)yaw+=Math.PI;
    const score=dist+11*(1-Math.abs(dot))-.4*Math.min(road.w,12);
    if(!best || best.score>score)best={at:[x,at[1],z],yaw,score};
  }
  return best;
}

export class Dropship {
  constructor(site,side,player=false){
    this.site=site;
    this.side=side;
    this.model=side==='ours'?'dropship0':'dropship1';
    this.layout=LAYOUTS[this.model];
    this.t=0;
    this.release=0;
    this.seats=[];
    this.ropes=[];
    if(player)this.add(null);
    this.step(0);
  }
  add(man){
    const i=this.seats.length;
    const lane=i%2, start=opening+Math.floor(i/2)*gap+(lane?0:.32);
    const duration=descent+(this.site.y-this.site.floors[lane]-9)*.105;
    this.seats.push({man,lane,start,duration});
    this.release=Math.max(this.release||0,start+1.2+duration);
  }
  step(dt){
    const t=this.t+=dt, b=this.site, L=this.layout;
    const incoming=Math.max(0,1-t/2.55)**2;
    const away=Math.max(0,t-this.release-1.1);
    const along=-28*incoming+away*away*3.5;
    const y=b.y+incoming*5+away*away*.68;
    const at=(l,h,d)=>[b.x+b.uz*l+b.ux*(d+along),y+h,b.z-b.ux*l+b.uz*(d+along)];
    const lip=.68;
    this.c=at(0,0,L.D/2-L.ramp.z0+lip);
    this.ramp=smooth((t-.36)/2.05)*(1-smooth((t-this.release-.65)/1.8));
    this.thrust=Math.min(.95,.18+.46*incoming+away*.23);
    this.done=away>10;
    const length=smooth((t-1.82)/1.56)*(1-smooth((t-this.release)/.97));
    this.ropes=lanes.map((l,i)=>{
      const top=at(l,L.ceiling-.22,.32);
      const end=top.slice();
      end[1]+=(b.floors[i]+.045-top[1])*length;
      return {top,end,length};
    });
    for(const seat of this.seats){
      if(seat.landed)continue;
      const {lane,start,duration}=seat,l=lanes[lane];
      const walk=sat((t-start)/1.2),u=sat((t-start-1.2)/duration);
      const queue=Math.max(0,start-t-.35);
      const d=lip+L.ramp.z1-L.ramp.z0;
      const out=walk*(d+.15);
      const atRamp=Math.max(0,1-out/(L.ramp.z1-L.ramp.z0));
      const p=at(l,atRamp*L.deck,(d-out)*(1-smooth((walk-.84)/.16))+queue);
      p[1]+=(b.floors[lane]-p[1])*smooth(u);
      seat.pos=p;
      seat.facing=b.facing+Math.PI*(1-smooth((walk-.65)/.35));
      seat.rope=walk===1 && u<1?{anchor:this.ropes[lane].top,u}:null;
      seat.speed=walk<1 && t>start?3.1:0;
      seat.landed=u>=1;
    }
  }
}

// Passengers remain the same combatants, counted against their unit's
// reserves. They enter targeting and objective capture only on touchdown.
export class Airlift {
  constructor(site){
    this.site=site;
    this.flights=[];
    this.player=null;
  }
  aboard(I,ship,group){
    ship.unit=I;
    ship.front=I.F;
    for(const m of group){
      const k=I.men.indexOf(m);
      if(k<0 || !m.hp)continue;
      I.men.splice(k,1);
      (I.inbound??=[]).push(m);
      if(I.assault && !m.weapon)m.weapon='rf_varga_line';
      ship.add(m);
    }
    ship.step(0);
    this.apply(ship);
  }
  dispatch(I,group){
    if(!group.length)return;
    const side=group[0].side;
    if(this.flights.some(f=>f.side===side && f.t<f.release+1))return;
    const facing=I.dir+(side==='ours'?0:Math.PI);
    const target=group[0].pos;
    const site=this.site(target,facing);
    if(!site)return;
    const ship=new Dropship(site,side);
    this.aboard(I,ship,group);
    this.flights.push(ship);
  }
  embark(at,facing,town){
    const road=streetApproach(at,facing,town);
    const site=(road && this.site(road.at,road.yaw,town)) || this.site(at,facing,town);
    if(!site)return;
    const ship=new Dropship(site,'ours',true);
    this.flights.push(ship);
    this.player=ship;
    return ship.seats[0];
  }
  apply(ship){
    const I=ship.unit;
    for(const s of ship.seats){
      const m=s.man;
      if(!m || s.returned)continue;
      m.pos=s.pos;m.facing=s.facing;m.speed=s.speed;
      m.moving=!!s.speed;m.climb=!!s.rope;m.rappel=s.rope;
      if(!s.landed)continue;
      s.returned=true;
      m.climb=false;m.rappel=null;
      m.goal=m.walk=m.post=m.path=null;
      m.aim=m.duck=0;
      m.pushAt=0;
      const i=I.inbound.indexOf(m);
      if(i>=0){I.inbound.splice(i,1);I.men.push(m);}
    }
  }
  step(dt){
    for(const ship of this.flights){
      if(ship.unit && ship.front!==ship.unit.F){
        if(ship!==this.player){ship.done=true;continue;}
        ship.unit=null;
        ship.seats.length=1;
      }
      ship.step(dt);
      this.apply(ship);
      if(this.player===ship && ship.seats[0].landed)this.player=null;
    }
    this.flights=this.flights.filter(s=>!s.done);
  }
  reset(){
    for(const ship of this.flights){
      if(ship.unit && ship.front===ship.unit.F){
        ship.step(Math.max(0,ship.release+.01-ship.t));
        this.apply(ship);
      }
    }
    this.flights=[];
    this.player=null;
  }
}
