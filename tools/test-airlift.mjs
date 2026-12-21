import assert from 'node:assert/strict';
import {airbase,carrierAt,catapult,deckCoords,launchPosition} from '../js/sim/airbase.js';
import {Airlift,dropSite,streetApproach} from '../js/sim/airlift.js';
import {fastRopePose} from '../js/player/moves.js';
import {SkySortie} from '../js/game/sky.js';

for(let dir=0;dir<6.28;dir+=.33){
  const axis={x:-12000,z:4800,dir};
  const pair=['ours','theirs'].map(side=>airbase(axis,side,()=>38));
  for(const b of pair){
    const carrier=carrierAt(b,b.side);
    const [lane,depth]=deckCoords(b,carrier.ship.at.c);
    assert(Math.abs(lane)<1e-6 && Math.abs(depth+60)<1e-6);
    assert.equal(carrier.ship.at.c[1]+1,b.y);
    assert(Math.cos(carrier.ship.at.facing-b.facing)<-.9999);
    const fighter={};
    for(let frame=0;frame<=135;frame++){
      const end=catapult(fighter,b,frame/60);
      const [l,d]=deckCoords(b,fighter.pos);
      assert(Math.abs(l)<1e-6 && fighter.pos[1]>=b.y);
      if(d<=0)assert(fighter.pos[1]<b.y+1);
      assert.equal(end,frame===135);
    }
    assert(Math.hypot(...fighter.vel)>150);
  }
  const war={events:[],spawn:(model,side,pos,facing)=>({model,side,f:{pos,facing,vel:[0,0,0]}})};
  const mission=new SkySortie(war,{town:[axis.x,0,axis.z],bearing:dir});
  [mission.base,mission.enemyBase]=pair;
  mission.begin({f:{pos:launchPosition(pair[0]),left:[1,0,0],fwd:[0,0,1],vel:[0,0,135]}});
  mission.spawnWave();
  assert(mission.cur.length && mission.wing.length);
  for(const c of [...mission.cur,...mission.wing]){
    const base=pair[+(c.side==='raider')];
    assert.equal(c.base,base);
    assert(Math.abs(deckCoords(base,c.f.pos)[1]+10)<1e-6);
  }
}
const road={roads:[{a:[-30,10],b:[30,10],w:9}],toLocal:(x,y)=>[x,y],toWorld:(x,y)=>[x,y]};
const approach=streetApproach([0,0,7],Math.PI*.4,road);
assert.deepEqual(approach.at,[0,0,10]);
assert(Math.abs(approach.yaw-Math.PI/2)<1e-6);
assert(!dropSite([0,0,0],0,()=>0,()=>false));
for(const hz of [20,60,120]){
  const I={F:{},men:Array.from({length:3},(_,i)=>({id:i,side:'ours',hp:100}))};
  const originals=I.men.slice();
  const flights=new Airlift((at,dir)=>dropSite(at,dir,x=>.09*x,()=>true));
  flights.embark([5,0,0],.37);
  const ship=flights.player;
  flights.aboard(I,ship,originals);
  assert.equal(I.men.length,0);
  assert.equal(ship.ramp,0);
  let steps=0,sliding=0;
  while(flights.flights.length){
    flights.step(1/hz);
    for(const s of ship.seats){
      if(s.rope){
        sliding++;
        assert(ship.ramp===1 && ship.ropes[s.lane].length===1);
        const {limbs}=fastRopePose(s.pos,s.facing,s.rope);
        for(const {p} of [limbs.lh,limbs.rh])
          assert(Math.hypot(p[0]-s.rope.anchor[0],p[2]-s.rope.anchor[2])<.04);
      }
      if(s.landed)assert(Math.abs(s.pos[1]-ship.site.floors[s.lane])<1e-6);
      if(s.man)assert.equal(I.men.includes(s.man),s.landed);
    }
    assert(++steps<30*hz);
  }
  assert(sliding>hz && !flights.player && !ship.ramp && !I.inbound.length);
  assert.equal(I.men.length,3);
  assert.equal(new Set(I.men).size,3);
}
console.log('Bastion hangars, opposing waves, catapults, landing sites and fast ropes at 20/60/120 Hz passed');
