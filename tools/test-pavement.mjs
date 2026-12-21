import assert from 'node:assert/strict';
import { makePlanet } from '../js/gen/planet.js';
import { HOMEWORLD } from '../js/core/address.js';
import { getSettlement } from '../js/gen/settlement.js';
import { streetFrame } from '../js/gen/street-frame.js';
import { pavementAt } from '../js/gen/pavement.js';
import { surfaceHeight, craterAt, surfaceAt } from '../js/gen/surface.js';
import { CollisionWorld } from '../js/player/collision.js';
import { trafficNear } from '../js/gen/traffic.js';

const p=makePlanet([0xc0ffee,0xb0a7e5],HOMEWORLD);
const s=getSettlement(p,0,0);
const world=new CollisionWorld(p,s,()=>false);
world.flora=false;
const r=s.roads.find(o=>streetFrame(o).length>30);
const f=streetFrame(r), [x,z]=s.toWorld(...f.at(f.length/2));
const deck=s.h+(r.arterial?.034:.03);
p.craters=[{x,z,r:10,d:4}];
assert.equal(craterAt(p,x,z),4);
for (let i=-8;i<=8;i++) {
  const [a,b]=s.toWorld(...f.at(f.length/2+i));
  assert.equal(surfaceHeight(p,a,b),deck);
  assert.equal(world.groundAt(a,b,s.h-3).h,deck);
  assert.ok(surfaceAt(p,a,b).h<=deck);
}
const traffic=trafficNear(p,s,120,s.cx,s.cz,s.R);
let cars=0;
for (const {pos:[a,h,b]} of traffic) {
  if (pavementAt(s,...s.toLocal(a,b))===null) continue;
  assert.equal(h,surfaceHeight(p,a,b));
  cars++;
}
assert(cars>0);
const soil=[s.cx+s.R+800,s.cz];
const before=surfaceHeight(p,...soil);
p.craters.push({x:soil[0],z:soil[1],r:10,d:4});
assert.equal(surfaceHeight(p,...soil),before-4);

const skew={roads:[{a:[0,0],b:[30,40],na:0,nb:1,w:8,skew:true}],R:80,h:12,lanes:true};
const diagonal=streetFrame(skew.roads[0]);
assert.equal(pavementAt(skew,...diagonal.at(22,0)),12.03);
assert.equal(pavementAt(skew,...diagonal.at(22,5)),12.05);
assert.equal(pavementAt(skew,2,35),null);
console.log('Intact streets, sidewalks, diagonal lots, exposed soil and',cars,'cars passed');

const {registerRoad,roadDeck}=await import('../js/world/road-deck.js');
let dispose;
const mesh={
  attributes:{position:{array:[-5,6,-9, 5,7,-9, 5,7,9, -5,6,9]}},
  index:{array:[0,1,2,0,2,3]},
  addEventListener:(_,fn)=>{dispose=fn;},removeEventListener:()=>{}
};
registerRoad(p,mesh,-130000,41000);
assert.deepEqual(roadDeck(p,-130000,41000,6.4),{h:6.5,dx:.1,dz:0});
assert.equal(roadDeck(p,-130000,41000,0),null);
assert.equal(roadDeck(p,-130003,41005,6.3).h,6.2);
dispose();
assert.equal(roadDeck(p,-130000,41000,6.5),null);

const {vehicleContact}=await import('../js/sim/vehicle-contact.js');
const {Crashes}=await import('../js/sim/crash.js');
const bike={L:2.6,W:1,H:1,kind:'bike'}, truck={L:11,W:2.8,H:3.1};
for(let k=0;k<24;k++){
  const a=k*Math.PI/12;
  const at=(d,t)=>[Math.cos(a)*d+Math.sin(a)*t,0,-Math.sin(a)*d+Math.cos(a)*t];
  for(let t=-12;t<=12;t+=.25)
    assert.equal(vehicleContact(at(3,t),a,bike,[0,0,0],a+Math.PI,truck),null);
  assert.equal(vehicleContact([0,4,0],a,bike,[0,0,0],a,truck),null);
  assert.ok(vehicleContact(at(1.8,1),a,bike,[0,0,0],a,truck));
  assert.ok(vehicleContact(at(0,6.7),a,bike,[0,0,0],a,truck));
  assert.equal(vehicleContact(at(0,7),a,bike,[0,0,0],a,truck),null);
  assert.ok(vehicleContact(at(2.5,0),a+Math.PI/2,bike,[0,0,0],a,truck));
}
const crashed=new Crashes({ground:()=>4,rnd:()=>.5,load:()=>({hp:0,dead:true,pos:[0,18,0]})});
const wreck=crashed.of('bike',{...bike,pos:[0,4,0],facing:0});
for(let i=0;i<600;i++)crashed.step(1/60);
assert.equal(wreck.pos[1],4);
const writes=[];
const reload=new Crashes({ground:()=>4, load:id=>id==='parked' ? null :
  {hp:0,dead:true,pos:[0,id==='falling' ? 5 : 4,0]}, save:(id,d)=>writes.push([id,d.pos[1]])});
for(const id of ['parked','stable','falling'])reload.of(id,{...bike,pos:[0,4,0],facing:0}).falling=true;
for(let i=0;i<120;i++)reload.step(1/60);
assert.deepEqual(writes,[['falling',4]]);
world.carBoxes=[{x,y:deck,z,reach:4,hl:2,hw:2,h:1,fx:0,fz:1,roof:true}];
assert.equal(world.groundAt(x,z,deck+1).h,deck+1);
assert.equal(world.groundAt(x,z,deck+1,false,false).h,deck);
console.log('Sloped road, underpass, unloading, 2,328 adjacent lane passes, direct impacts and wreck support passed');
