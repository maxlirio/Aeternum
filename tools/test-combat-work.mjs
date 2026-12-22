// node tools/test-combat-work.mjs
import assert from 'node:assert/strict';
import { CombatClock, stepGround } from '../js/sim/combat-clock.js';
import { FieldMotion, fieldDetail, shareSkeletons } from '../js/render/field-detail.js';
import { MeshJobs } from '../js/core/mesh-jobs.js';
import { makePlanet } from '../js/gen/planet.js';
import { HOMEWORLD } from '../js/core/address.js';
import { roadProfile } from '../js/gen/road-profile.js';
import { formFor } from '../js/gen/forms.js';
import { drawForm, rememberForm } from '../js/render/forms.js';

for (const fps of [15, 24, 30, 60, 144]) {
  for (const near of [true,false]) {
    const clock = new CombatClock();
    const steps = [];
    for (let i=0;i<=fps*10;i++) clock.advance(1000*i/fps,near,dt=>steps.push(dt));
    assert.equal(steps.length,near?300:200);
    assert.ok(steps.every(dt=>dt===1/(near?30:20)));
    clock.reset();
    clock.advance(30000,near,()=>assert.fail('replayed a pause'));
    let catchup = 0;
    clock.advance(60000,near,()=>catchup++);
    assert.equal(catchup,3);
  }
}
const motion = new FieldMotion();
const man = {pos:[0,0,0],facing:Math.PI-.1,hp:100};
motion.capture([man]);
man.pos[2]=.2;
man.facing=-Math.PI+.1;
const between = motion.sample(man,.5);
assert.equal(between.pos[2],.1);
assert.equal(between.facing,Math.PI);
assert.equal(man.pos[2],.2);
man.pos[2]=100;
assert.equal(motion.sample(man,.5),man);

const history = [];
const army = {step:dt=>history.push(['soldiers',dt])};
const armor = {step:dt=>history.push(['armor',dt])};
stepGround(.05,army,armor,dt=>history.push(['orders',dt]),null);
assert.deepEqual(history,[['orders',.05],['soldiers',.05],['armor',.05]]);

const men = Array.from({length:40},(_,id)=>({id, weapon:'rifle', hp:100, pos:[8,0,id+8]}));
men[5].pos=[0,0,-2];
men[14].pos=[0,0,120];
const eye = {pos:[0,0,0], yaw:0};
const nearby = fieldDetail(men,eye,new Map());
assert.equal(nearby.size,7);
assert(nearby.has(5) && !nearby.has(14));
assert(fieldDetail(men,{...eye,scoped:true},new Map()).has(14));
const guards = men.slice(0,8).map(m=>({...m,pos:[1,0,0]}));
const distant = men.slice(8).map(m=>({...m,pos:[m.id-25,0,420]}));
const magnified = fieldDetail(guards.concat(distant),{...eye,scoped:true},new Map(),m=>Math.abs(m.pos[0])/25);
assert.equal(magnified.keys().next().value,25);
assert.equal(magnified.get(25),0);
assert.equal(magnified.size,guards.length+3);
assert(guards.every(m=>magnified.has(m.id)));
const bone = {}, matrix = {equals:other=>other===matrix};
const mesh = (b,m) => ({isSkinnedMesh:true,skeleton:{bones:[b],boneInverses:[m]}});
const suit = [mesh(bone,matrix),mesh(bone,matrix),mesh({},matrix),mesh(bone,{equals:()=>false})];
assert.equal(shareSkeletons({traverse:f=>suit.forEach(f)}).length,3);
assert.equal(suit[0].skeleton,suit[1].skeleton);

// Simulate a delayed worker, two hits during a rebuild, and a worker failure.
const sent = [], applied = [];
globalThis.Worker = class {
  postMessage(data) { sent.push(data); }
  terminate() {}
};
const queue = new MeshJobs('test');
for (const i of [1,2,3]) queue.submit('tower',i,data=>applied.push(data));
queue.submit('garage',4,data=>applied.push(data));
queue.worker.onmessage({data:1});
queue.worker.onmessage({data:3});
queue.worker.onerror();
assert.deepEqual(sent,[1,3,4]);
assert.deepEqual(applied,[3,null]);
assert(!queue.submit('tower',5,()=>assert.fail()));
delete globalThis.Worker;

// Exercise the actual module entry points through structured cloning and
// transferred buffers. The fallback must produce identical terrain and cuts.
let answer;
globalThis.self = {postMessage(data,transfer){answer=structuredClone(data,{transfer});}};
const universe = [0xc0ffee,0xb0a7e5], planet = makePlanet(universe,HOMEWORLD);
const road = {w:6, pts:[[30,4],[33,12],[31,16],[32,25],[29,33]],h:[0,5,6,7,0],bridges:[{i0:2,i1:2}]};
await import('../js/gen/road-worker.js');
self.onmessage({data:structuredClone({universe,address:planet.address.key,frontier:planet.frontier,beds:[],craters:[],road})});
assert.deepEqual(answer,roadProfile(planet,road));
assert.equal(answer[13],6.03);
const {getSettlement} = await import('../js/gen/settlement.js');
const {outRoutes} = await import('../js/gen/highways.js');
const {linksAround, adoptLinks, linksOfTown, knownLinks} = await import('../js/gen/network.js');
const home = getSettlement(planet,0,0);
self.onmessage({data:{universe,address:planet.address.key,frontier:planet.frontier,beds:[],craters:[],
  town:{rx:0,rz:0,key:home.key}}});
linksOfTown(planet,home);
assert(answer.length > 0);
for (const [i,r] of outRoutes(planet,home).entries()) {
  assert.deepEqual(answer[i].profile,roadProfile(planet,r));
  assert.equal(answer[i].joined,r.joined);
}
const form = {...formFor(planet,'house','house',9,10,2),kind:'gable',seed:314,w:9,d:10,j:1,jt:1,tall:1,fat:1};
const damage = {scars:[[4,6,.1,2,0]],early:false}, door={x:1,w:2};
await import('../js/render/form-worker.js');
self.onmessage({data:structuredClone({form,top:6,door,damage})});
const expected = drawForm(form,6,door,1,damage);
assert(Object.keys(expected).length>0);
for(const [slot,values] of Object.entries(expected))
  for (const attr of ['pos','nor','uv']) assert.deepEqual([...answer[slot][attr]],values[attr]);
rememberForm(damage,form,6,door,answer);
assert.equal(drawForm(form,6,door,1,damage),answer);
assert.notEqual(drawForm(form,6,door,1,{...damage}),answer);
delete globalThis.self;
const fresh = makePlanet(universe,HOMEWORLD);
const block = structuredClone(linksAround(planet,0,0,0));
adoptLinks(fresh,block);
const streamed = knownLinks(fresh);
assert(streamed.length);
const near = linksOfTown(fresh,getSettlement(fresh,0,0));
assert.equal(streamed.length,near.length);
for (const link of near) {
  const data=block.find(([id])=>id===link.id)[1];
  assert.equal(link,streamed.find(r=>r.id===link.id));
  assert.deepEqual(link.ends,data.ends);
  for (const key of ['from','to']) {
    assert(link[key].joined);
    assert.deepEqual(link[key].pts,data[key].pts);
    assert.deepEqual(link[key].h,data[key].h);
  }
}
console.log('Combat timing, soldier detail, shared bones, mesh queue and worker parity passed.');
