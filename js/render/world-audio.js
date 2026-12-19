import { clamp } from './acoustics.js';

// Called from the world tick, after weather, room and character updates.
// Positions here stay in world coordinates even across floating-origin shifts.
export class WorldAudio {
  constructor(sound,world) {
    this.sound=sound;
    this.world=world;
    this.distance=0;
    this.nearby=new Map();
    this.ranges=new Map();
    this.probes=0;
    this.next=0;
    this.shore=0;
    sound.obstructed=(p,d)=>this.blocked(p,d);
  }
  blocked(p,d){
    // Limit ray samples in an assault. Test the building colliders, which
    // include props, open doors, windows, and the current blast contours.
    if(this.probes++>=4)return false;
    const [x,y,z]=this.sound.ear.pos;
    // Cover the space between samples so a thin wall cannot sit entirely
    // between them. Cap the work and the footprint on long outdoor rays.
    const count=Math.min(48,Math.ceil(d/.49));
    const pad=Math.min(.41,d/(2*count));
    for(let i=1;i<count;i++){
      const t=i/count;
      if(this.world.solidAt(x+(p[0]-x)*t,y+1.46+(p[1]+.21-y-1.46)*t,z+(p[2]-z)*t,pad,false))return true;
    }
    return false;
  }
  ground(ctrl,town,deck){
    if(deck||ctrl.mode==='ladder')return 'metal';
    if(ctrl.where?.rubble)return 'grit';
    if(ctrl.where?.b)return ctrl.where.b.type==='house'?'wood':'stone';
    if(ctrl.swimming || ctrl.pos[1]<Math.max(this.world.planet.seaLevel,ctrl._ry??-Infinity)-.04)return 'water';
    if(ctrl.onRock || ctrl.feel?.firm || town>.48)return 'stone';
    if(ctrl.feel?.kind==='ash'||ctrl.feel?.loose>.38)return 'grit';
    return 'soil';
  }
  update(dt,{ctrl,wx,day,town,room,cabin,deck,space,rail,aboard,paused,walking,impact,agents,crowd,watercraft,traffic,ships,origin,feet}) {
    const s=this.sound;
    if(!s.ok())return;
    const {planet}=this.world;
    const [x,y,z]=ctrl.pos;
    const local=clamp(1-(Math.hypot(x-town.cx,z-town.cz)-town.R*.7)/Math.max(25,town.R*.4));
    const air=space?0:Math.exp(-Math.max(0,y-planet.seaLevel-1800)/2800);
    if(this.next<=s.time){
      this.next=s.time+.14;
      this.probes=0;
      this.shore=watercraft || ctrl.swimming?1:ctrl.where||deck?0:
        clamp(1-Math.abs(y-Math.max(planet.seaLevel,ctrl._ry??-Infinity))/4);
      const life=['cratered','arid'].includes(planet.genome?.arch)?0:day*clamp(planet.genome?.flora?.density??0);
      s.environment({room,vacuum:space&&!deck,cabin,town:local,life,air,
        rain:wx.rain*(1-.85*(wx.snow||0)),wind:clamp(Math.hypot(...wx.wind)/15),
        water:this.shore,ship:deck,rail,paused});
      this.traffic(paused||space||deck?null:traffic,ships,origin,room||cabin);
      if(!paused && !aboard)this.listenNearby(agents,crowd,deck,local);
      else this.nearby.clear();
    }
    if(walking && !paused){
      if(ctrl.slid)s.play(null,[['cloth',.27,.71],['grit',.19,.61,.048],['cloth',.13,.64,.14]]);
      else if(ctrl.jumped||ctrl.vaulted)s.play(null,[['cloth',.13,1.07],['swing',.08,.83,.014]]);
    }
    const climb=ctrl.mode==='ladder'&&ctrl.climbing;
    if(paused || !walking || (!climb && ctrl.mode!=='walk') || ctrl.slide ||
        (!climb && !ctrl.swimming && !ctrl.grounded)) { this.distance=0;return; }
    const pace=climb?1.85:ctrl.speed;
    const landing=impact>2.5?clamp(impact/8):0;
    if(pace<.4 && !landing){ this.distance=0;return; }
    this.distance+=dt*pace;
    const stride=climb?.77:ctrl.swimming?1.23:.72*clamp(.72+pace*.1,.72,1.65);
    if(!landing && this.distance<stride*.65)return;
    // Match the footprint emitter. In first person or with hidden feet
    // we still have a distance clock to fall back to.
    let due=this.distance>=stride;
    if(!climb && !ctrl.swimming && feet?.l && feet?.r){
      const dy=feet.l.matrixWorld.elements[13]-feet.r.matrixWorld.elements[13];
      if(Math.abs(dy)>.015){
        const left=dy<0;
        due=left!==this.lastLeft || this.distance>=stride*1.35;
        if(due){this.lastLeft=left;s.left=left;}
      }
    }
    if(landing||due){
      this.distance=0;
      s.step(null,this.ground(ctrl,local,deck),pace,landing);
    }
  }
  // Follow a few actual passing vehicles. Relative radial velocity
  // changes pitch even when only the listener is moving.
  traffic(traffic,ships,origin,inside){
    const s=this.sound,m=s.passers,t=s.time;
    const near=[],ranges=new Map();
    m.begin(t);
    const consider=(id,p,ship,speed)=>{
      const {d,pan}=s.place(p), reach=ship?240:44;
      if(d>=reach)return;
      near.push({id,d,pan,ship,speed,weight:1-d/reach});
    };
    if(traffic){
      for(const v of traffic.road){
        if(v.parked || traffic.gone.has(v.id))continue;
        consider('road'+v.id,v.pos,false,v.speed||0);
      }
      for(const v of traffic.city.nearby){
        if(v.parked || traffic.city.taken.has(v.car?.i) || traffic.gone.has('city:'+v.car?.i))continue;
        consider('city'+v.id,v.pos,!!v.ship,v.speed||0);
      }
      for(const v of ships){
        if(!v.thrust || v.id===traffic.ownShip || !v.c)continue;
        consider('sky'+v.id,[v.c[0]+origin[0],v.c[1]+origin[1],v.c[2]+origin[2]],true,v.thrust*100);
      }
    }
    const elapsed=Math.max(.1,t-(this.passTime??t));
    for(const {id,d,pan,ship,speed,weight} of near.sort((a,b)=>b.weight-a.weight).slice(0,3)){
      const radial=clamp((d-(this.ranges.get(id)??d))/elapsed,-85,100);
      const rate=(ship?.68:.88+.42*clamp(speed/28))*343/(343+radial);
      const gain=(inside?.07:.22)*weight*weight*(.34+.66*clamp(speed/18));
      m.add(id,ship?'jet':'fan',gain,rate,inside?1210:9300/(1+d*.036),pan,.105);
      ranges.set(id,d);
    }
    m.end(.18);
    this.passTime=t;
    this.ranges=ranges;
  }
  listenNearby(agents,crowd,deck,town) {
    const ear=this.sound.ear.pos;
    const next=new Map();
    for(const a of agents) {
      if(!a.moving || a.pose==='lie')continue;
      const [x,y,z]=a.pos;
      if(Math.abs(ear[0]-x)>9 || Math.abs(ear[2]-z)>9 || Math.abs(ear[1]-y)>2.5)continue;
      const gait=crowd.gait.get(a.id);
      if(!Number.isFinite(gait))continue;
      const phase=Math.floor(gait/Math.PI);
      next.set(a.id,phase);
      if(this.nearby.has(a.id)&&phase!==this.nearby.get(a.id))
        this.sound.step(a.pos,deck?'metal':town>.48?'stone':'soil',1.4);
      if(next.size>=5)break;
    }
    this.nearby=next;
  }
}
