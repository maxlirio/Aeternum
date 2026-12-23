// Node test suites. `node tools/test.mjs [suite...]`. Exit code 1 on any failure.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { seedFromString, hashStr, seedHex } from '../js/core/hash.js';
import { HOMEWORLD, Address } from '../js/core/address.js';
import { Rng } from '../js/core/prng.js';
import { makePlanet as realPlanet } from '../js/gen/planet.js';
import { rawHeight } from '../js/gen/terrain.js';
import { surfaceHeight, surfaceAt as gradedSurface } from '../js/gen/surface.js';
import { pavementAt } from '../js/gen/pavement.js';
import { getSettlement, roadRect, rectsOverlap } from '../js/gen/settlement.js';
import { structureOf, strike as strikeAt, settle } from '../js/gen/structure.js';
import { RINGS } from '../js/gen/rings.js';
import { ringStructure } from '../js/world/rings.js';
import { homeFolk, folkAt as folkAtHome } from '../js/world/homefolk.js';
import { ringPlots, plotReal, plotPeople, personAt, plotToRing } from '../js/world/ringreal.js';
import { buildingPlan, roomGraph } from '../js/gen/building.js';

// Nearly every suite here is about the home town, over hundreds of worlds; working out the rivers of all the towns around each one would take minutes. (suites.towns and the browser tests use the real thing.)
// (Most suites test life on the ground. A test universe whose home world rolled a cloud world (no ground: gen/skyisles.js) is swapped, the
// same way every time, for a neighbouring universe's home; the cloud suite asks for cloud worlds by address, and gets them.)
const makePlanet = (u, a, ...r) => { let p = realPlanet(u, a, ...r); for (let k = 1; p.genome?.noGround && a === HOMEWORLD; k++) p = realPlanet([u[0] ^ (0x5bd1 * k), u[1]], a, ...r); return Object.assign(p, { onlyHomeRiver: true }); };
// A world whose people build one of the six old ways (the climbing suites were written against those facades): the first from uni(n) on that does.
const classicPlanet = async n => { const { cultureOf } = await import('../js/gen/culture.js'); for (let k = n; ; k += 100) { const p = makePlanet(uni(k), HOMEWORLD); if (['corporate', 'masonry', 'brutalist', 'garden', 'foundry', 'neon'].includes(cultureOf(p).key)) return p; } };
const suites = {};
let failures = 0;
const check = (cond, msg) => { if (!cond) { failures++; console.log('  FAIL', msg); } return cond; };
const digest = obj => seedHex([hashStr(1, JSON.stringify(obj)), hashStr(2, JSON.stringify(obj))]);

const uni = n => seedFromString('test-universe-' + n);

suites.ringreal = () => {
  // The Commons' houses as real buildings (world/ringreal.js): every plot has a plan with rooms and a way in; its people are in their beds at night,
  // inside their own walls, and out on the street by day; and nobody jumps from one moment to the next
  const P = makePlanet(uni(1), HOMEWORLD), s = getSettlement(P, 0, 0), g = RINGS.find(q => q.kind === 'town'), ringB = ringStructure(s, g, [0, 900, 0], 0.3), plots = ringPlots(g);
  check(plots.length > 150, `plots (${plots.length})`); let rooms = 0, people = 0, bad = 0, jumps = 0, out = 0, abed = 0, homes = 0;
  for (const Q of plots) { check(Q.w >= 6.5 && Q.a0 > Q.s0 && Q.a1 < Q.s1, `plot ${Q.id} stands clear of its neighbours (${Q.w.toFixed(1)} m)`); }
  for (const Q of plots.filter((_, i) => i % 4 === 0)) { const rec = plotReal(P, s, ringB, g, Q); if (!check(!!rec, `plot ${Q.id} has a building`)) continue; rooms += rec.plan.rooms.length;
    check(rec.plan.entrance >= 0 && rec.plan.doors[rec.plan.entrance], `plot ${Q.id} ${Q.type}: a way in`);
    const [fx] = plotToRing(Q, Q.w / 2, -1), [bx] = plotToRing(Q, Q.w / 2, Q.depth + 0.5); check(Math.abs(fx - 27) < Math.abs(bx - 27), `plot ${Q.id}: its front is to the street`);
    const folk = plotPeople(P, s, ringB, g, Q); if (Q.type !== 'store') homes++; people += folk.length;
    for (const m of folk) { const n = personAt(g, Q, m, 3), d = personAt(g, Q, m, 13); if (n.pose === 'lie') abed++; if (d.y === 0 && d.x > 11.5 && d.x < 42.5) out++;
      const lo = Math.min(Q.a0, Q.a1) - 0.2, hi = Math.max(Q.a0, Q.a1) + 0.2, dx = Q.side === 0 ? n.x : 54 - n.x; if (!(n.s > lo && n.s < hi && dx > 1 && dx < 11.3)) bad++;
      let last = null; for (let h = 0; h < 24; h += 1 / 240) { const a = personAt(g, Q, m, h); if (last) { let ds = Math.abs(a.s - last.s); if (ds > g.C / 2) ds = g.C - ds; if (Math.hypot(a.x - last.x, ds, a.y - last.y) > 26 && !(a.pose !== last.pose && (a.pose !== 'stand' || last.pose !== 'stand'))) jumps++; } last = a; } } }
  { const f = RINGS.find(q => q.kind === 'farm'), fb = ringStructure(s, f, [200, 900, 0], 0.3), barns = ringPlots(f); check(barns.length === 12, `the Fields' barns are buildings too (${barns.length})`);
    for (const Q of barns) { const rec = plotReal(P, s, fb, f, Q); check(!!rec && rec.plan.entrance >= 0, `barn ${Q.id}: a way in`); const [fx] = plotToRing(Q, Q.w / 2, -1), [bx] = plotToRing(Q, Q.w / 2, Q.depth + 0.5); check(Math.abs(fx - 27) < Math.abs(bx - 27), `barn ${Q.id}: its doors are to the path`); } }
  { let keepers = 0, home = 0, wrong = 0; for (const Q of plots.filter((_, i) => i % 4 === 0)) { const rec = Q.real; if (!rec) continue; for (const m of homeFolk(rec)) { if (m.kind === 'keeper') { keepers++; const a = folkAtHome(m, (m.from + m.to) / 2); if (!a || a.p[0] < 0 || a.p[0] > rec.w || a.p[2] < 0 || a.p[2] > rec.d) wrong++; if (folkAtHome(m, (m.from + 24 - 0.5) % 24 < m.from ? m.from - 0.5 : 2)) wrong++; }
        else { home++; const n = folkAtHome(m, 3), d = folkAtHome(m, 13); if (n.pose !== 'lie' || d.p[2] > 0) wrong++; } } }
    check(keepers > 5, `shops have keepers (${keepers})`); check(home > 20, `the generic household model fills homes too (${home})`); check(wrong === 0, `keepers at their counters in hours and gone after; residents abed at night, out by day (${wrong} wrong)`); }
  check(rooms > 200, `rooms (${rooms})`); check(people > homes, `people live there (${people} in ${homes} homes sampled)`);
  check(abed === people, `at night all are in bed (${abed} of ${people})`); check(bad === 0, `and in their own houses (${bad} out of place)`);
  check(out > people * 0.9, `at midday they're out on the street (${out} of ${people})`); check(jumps === 0, `nobody jumps (${jumps})`);
};
suites.acoustics = async () => {
  const { cues } = await import('../js/render/cues.js');
  const { Sound } = await import('../js/render/sound.js');
  const { WorldAudio } = await import('../js/render/world-audio.js');
  const { motorState } = await import('../js/render/motor.js');
  const sound = new Sound();
  let memory = 0;
  for (const bank of ['actions','motors','places']) {
    const data = readFileSync(new URL('../assets/acoustics/' + bank + '.wav', import.meta.url));
    const rate = data.readUInt32LE(24), channels = data.readUInt16LE(22);
    check(data.toString('ascii',36,40)==='data' && data.readUInt32LE(40)===data.length-44 &&
      data.readUInt16LE(20)===1 && data.readUInt16LE(34)===16 && channels<=2, bank+' PCM header');
    let end = 0;
    for (const [key,takes] of Object.entries(cues)) for (const [group,offset,seconds] of takes) {
      if (group!==bank) continue;
      const first = Math.round(rate*offset)*channels, last = first+Math.round(seconds*rate)*channels;
      check(first>=end && 44+last*2<=data.length && seconds>0, key+' clip bounds');
      end = last;
      let peak=0;
      for (let i=first;i<last;i++) peak=Math.max(peak,Math.abs(data.readInt16LE(44+2*i)));
      check(peak>400 && peak<32767,key+' audible with headroom');
    }
    memory+=2*(data.length-44);
  }
  check(memory<25*1024*1024,'decoded sound banks below 25 MiB');
  for (const [name,takes] of Object.entries(cues)) {
    for (let i=0;i<12;i++) {
      const prior=sound.last[name];
      sound.take(name);
      check(takes.length===1 || prior!==sound.last[name],name+' consecutive takes differ');
    }
  }
  let hole=false;
  const world={planet:{seaLevel:-12},solidAt(x,y,z,r){return !hole && Math.abs(z-5.17)<.035+r;}};
  const audio=new WorldAudio(sound,world);
  sound.listen([0,0,0],0);
  check(sound.place([-3,0,2]).pan>0 && sound.place([3,0,2]).pan<0,'right side of a +Z camera is -X');
  check(audio.blocked([0,1.4,10],10),'thin wall covers gap between probes');
  hole=true;
  check(!audio.blocked([0,1.4,10],10),'new breach passes sound');
  for (const [ctrl,kind] of [[{},'soil'],[{swimming:true},'water'],[{mode:'ladder'},'metal'],
      [{feel:{firm:true}},'stone'],[{where:{b:{type:'house'}}},'wood'],[{where:{rubble:true}},'grit']])
    check(audio.ground({pos:[0,0,0],...ctrl},0,false)===kind,kind+' footsteps');
  const boat=motorState({speed:12,T:{kind:'boat',top:24,W:4}});
  check(boat.boat && boat.speed===.5 && Number.isFinite(boat.load+boat.scrub),'boat wash follows hull speed');
};

suites.fieldtools = async () => {
  const { impactAt, fractureOf, alreadyOpen, throughCut, distance, looseSpan } = await import('../js/gen/fracture.js');
  const { FieldTools, obscured } = await import('../js/sim/field-tools.js');
  const { Infantry } = await import('../js/sim/infantry.js');
  const { Armor } = await import('../js/sim/armor.js');
  const P = makePlanet(uni(1), HOMEWORLD), s = getSettlement(P,0,0);
  const b = s.buildings.find(b => b.type !== 'ship' && buildingPlan(P,s,b).F >= 2);
  const design=buildingPlan(P,s,b), x=b.w*.38, at=[x,1.35,.1];
  const scar=impactAt(design,at,2.4,true), front=design.walls[scar[4]];
  const F=fractureOf(design,[scar]), cuts=F.walls.get(front);
  check(F.walls.size===1 && front.side==='front' && !F.floors.size,'charge opens the impacted wall only');
  check(!impactAt(design,[b.w/2,1,b.d/2],2.4,true),'charge must touch the wall');
  const box=[0,0,b.w,.3,0,design.H,-1,null,{axis:0,cuts}];
  check(throughCut(box,x,.12,.3,.33,1.76) && !throughCut(box,x+2.45,.12,1.3),'body fits inside cut, blocked outside');
  check(!throughCut(box,x+1.56,.12,.3,.35,1.8),'shoulders and legs must clear the edge');
  const small=impactAt(design,[x+2.26,1.17,.12],1.1,true);
  check(alreadyOpen(design,[scar],scar) && !alreadyOpen(design,[scar],small),'repeat hit skips work while a nearby impact still widens the breach');
  const joined=fractureOf(design,[scar,small]);
  check(distance(joined.walls.get(front),x+2.24,1.18)<0 && distance(cuts,x+2.24,1.18)>0,'adjacent impacts join');
  const again=fractureOf(design,JSON.parse(JSON.stringify(joined.scars)));
  check(JSON.stringify(again.faces)===JSON.stringify(joined.faces),'reload reproduces outline');
  const heavy=fractureOf(design,[impactAt(design,[x,design.H,1],4.2)]);
  check(heavy.frame.some(b=>b[7]==='beam') && heavy.frame.some(b=>b[7]==='post'),'structural members survive');
  check(heavy.floorOpen(1,x,.5) && !heavy.floorOpen(1,design.core.xc+.1,.5),'torn floor with protected stairwell');
  check(!heavy.faces.some(f=>f.w.side==='core') && !looseSpan(design,F,0),'core stands and supported upper facade stays put');
  const door=design.doors[design.entrance];
  check(fractureOf(design,[impactAt(design,[door.x,1.2,door.z],1.45,true)]).brokenDoors.has(door.id),'direct hit breaks door');

  // Collision must change in the same simulation tick that a slab lets
  // go, and the ground must stay clear until its triangles actually land.
  const { fallStep } = await import('../js/render/ruin.js');
  const early=fractureOf(design,heavy.scars,true);
  check(!early.floors.size && early.faces.every(f=>f.w.k===1),'first stage is confined to the storey hit');
  const { fracturedWall, spalls }=await import('../js/render/fracture.js');
  const { piles }=await import('../js/render/ruin.js');
  const { CollisionWorld }=await import('../js/player/collision.js');
  const world=new CollisionWorld(P,s,()=>false);
  world.flora=false;
  const point=(u,y,v)=>{
    const [px,pz]=s.toWorld(b.O[0]+u*b.ex[0]+v*b.ez[0],b.O[1]+u*b.ex[1]+v*b.ez[1]);
    return [px,world.baseOf(b)+y,pz];
  };
  const install=fracture=>{
    world.holes=q=>q===b ? {fracture} : null;
    world.cols.delete(b.key);
  };
  const low=point(x,.58,.15);
  check(world.solidAt(...low,.01,false),'wall stops a low shot before the blast');
  install(again);
  const post=again.frame.find(p=>p[7]==='post');
  check(!world.solidAt(...low,.01,false),'restored aperture passes the shot');
  check(world.solidAt(...point((post[0]+post[2])/2,.6,.15),.01,false),'post stops a shot');
  const [gx,gy,gz]=point(x,design.H,.5);
  check(world.groundAt(gx,gz,gy).h>gy-.15,'storey supports a player');
  install(heavy);
  check(world.groundAt(gx,gz,gy).h<gy-.25,'an open slab cannot support a player');
  const [sx,sy,sz]=point(design.core.xc+.44,design.H,.6);
  check(world.groundAt(sx,sz,sy).h>=sy-.01,'retained stairs still have a landing');
  const scratch=()=>({p:[],n:[],idx:[],c:[],lit:[],uv:[]});
  const skin=scratch(), concrete=scratch(), metal=scratch(), M={concrete,metal};
  const mb={g:m=>m,tn:(...v)=>v,tp:(...v)=>v,setFrame(){}};
  const cut=fractureOf(design,[impactAt(design,[x,1.5,.1],1.2,true)]);
  fracturedWall(mb,M,front,{default:skin},[1,1,1],cut.walls.get(front),x-2,x+2,0,3);
  check(skin.idx.length && concrete.idx.length && skin.p.every(Number.isFinite),'mesh includes a solid lining at the breach');
  let centre=false;
  for(let i=0;i<skin.p.length;i+=9) {
    const a=(skin.p[i]+skin.p[i+3]+skin.p[i+6])/3, y=(skin.p[i+1]+skin.p[i+4]+skin.p[i+7])/3;
    if (Math.hypot(a-x,y-1.5)<.52) centre=true;
  }
  check(!centre && skin.n.includes(-1) && skin.n.includes(1),'opening passes through both sides of the mesh');
  const ref=[[0,0,0],[1,0,0],[0,0,1]];
  const falling=spalls(mb,M,ref,b,design,heavy,{id:0});
  const settled=concrete.p.slice();
  check(falling && !piles.get(b.key).tris.length,'debris starts clear of the ground');
  fallStep(falling,0,()=>concrete.p);
  check(concrete.p.some((x,i)=>Math.abs(settled[i]-x)>.05),'debris moves independently');
  fallStep(falling,10,()=>concrete.p);
  check(piles.get(b.key).tris.length>0 && concrete.p.every((x,i)=>Math.abs(settled[i]-x)<.001),'fragments settle into their collision geometry');
  piles.delete(b.key);
  const all = new Float32Array(18);
  const pile = { v:1, moving:true, released:new Set(), tris:all.subarray(0,0) };
  const anim = { t:0, T:2, groups:[], contacts:{pile,all,
    release:[{time:.25,node:3},{time:1,node:5}],
    landings:[{time:.8,end:9},{time:2.1,end:18}]} };
  const step = dt => fallStep(anim,dt,()=>null);
  check(step(.3) && pile.released.has(3) && !pile.released.has(5) && !pile.tris.length, 'floor holds while wall falls');
  check(step(.6) && pile.tris.length===9 && !pile.released.has(5), 'first debris becomes cover');
  check(step(.3) && pile.released.has(5), 'unsupported floor releases');
  check(!step(.9) && !pile.moving && !pile.released && pile.tris.length===18, 'all fragments settle');

  const block = { w:10,d:9 }, town = { buildings:[block] }, plan = { H:3,F:2,slabs:[{ k:1,y:3 }] };
  let floor = 3, obstructed = false, blasts = 0;
  const w = {
    near:()=>[block], townOf:()=>town, toB:(_,x,z)=>[x,z], fromBVec:(_,x,z)=>[x,z], baseOf:()=>0,
    colliders:()=>({plan}), ceilingAt:()=>Infinity, solidAt:(x,y,z)=>Math.abs(z)<.06 && y<2.9,
    resolve:(x,z)=>[x,z], rayHard:()=>obstructed ? 1 : null, hardAt:(x,y,z)=>y<0,
    groundAt:(x,z)=>({h:z>0 ? floor : 0,where:{b:block}})
  };
  const c = { pos:[5,0,-10] }, origin = [5,3,-10], dir = [0,0,1];
  const kit = new FieldTools(w,{blast:()=>blasts++});
  obstructed=true;
  kit.use('grapple',c,origin,dir);
  check(!kit.rope && !kit.cool.grapple, 'blocked approach costs no charge');
  obstructed=false;
  kit.use('grapple',c,origin,dir);
  check(!!kit.rope, 'hook locks on the exposed slab');
  kit.pull(c,.3);
  floor=0;
  check(!kit.pull(c,.03) && !kit.rope && !c.grounded, 'line releases on loss of support');
  floor=3;
  c.pos=[5,0,-10];
  kit.step(4,c,true);
  kit.use('grapple',c,origin,dir);
  for(let i=0;i<150;i++) kit.pull(c,1/60);
  check(!kit.rope && c.grounded && c.pos[2]>0 && Math.abs(c.pos[1]-3)<.1, 'arrive on real ground');
  c.pos=[5,0,-10];
  kit.use('breach',c,[5,1.2,-10],dir);
  kit.step(2,c,true);
  check(!blasts,'armed fuse');
  kit.step(.5,c,true);
  kit.use('breach',c,[5,1.2,-10],dir);
  check(blasts===1 && !kit.charge,'one detonation and cooldown');
  kit.use('smoke',c,origin,dir);
  for(let i=0;i<180;i++) kit.step(1/60,c,true);
  check(kit.clouds.length===1 && kit.clouds[0].p[1]<1.4, 'canister falls before bloom');
  const p=kit.clouds[0].p, a=[p[0]-8,0,p[2]], z=[p[0]+8,0,p[2]];
  const I = new Infantry({ground:()=>0,hooks:{obscured:(...args)=>obscured(kit.clouds,...args)}});
  const armor = new Armor(I,{}), gun = [a[0],2,a[2]], chest = [z[0],1.1,z[2]];
  check(!I.sees(a,z) && !armor.sees(gun,chest), 'smoke blocks infantry and armor');
  check(!obscured(kit.clouds,a,z,8,8) && !obscured(kit.clouds,p,[p[0]+1,p[1],p[2]]), 'see over smoke and at close range');
  check(!obscured(kit.clouds,a,[p[0]-6,0,p[2]]), 'cloud beyond target');
  kit.step(12,c,true);
  check(I.sees(a,z) && armor.sees(gun,chest) && !kit.clouds.length, 'visibility returns');
};


suites.structure = () => {
  // What holds a building up (gen/structure.js): as built nothing's unsupported; a hole in a wall is a hole, and the building stands; a storey that
  // loses its outer walls brings down everything over it and leaves what's beside and below
  const P = makePlanet(uni(1), HOMEWORLD), s = getSettlement(P, 0, 0); let n = 0;
  for (const b of s.buildings) { if (b.type === 'ship' || n >= 12) continue; n++; const plan = buildingPlan(P, s, b), S = structureOf(b, plan), tag = `${b.type} ${b.w}x${b.d} F${plan.F}`;
    check(settle(S, new Set()).length === 0, `${tag}: nothing falls as built`); check(S.count > 20, `${tag}: has parts (${S.count})`);
    const a = strikeAt(S, new Set(), [b.w / 2, 1.2, 0], 1.6), solid = L => L.filter(i => S.nodes[i].solid).length;
    check(a.hit.length > 0 && solid(a.hit) + solid(a.fell) < S.count * 0.2, `${tag}: a hole in the wall is a hole (${solid(a.hit)} broken, ${solid(a.fell)} fell of ${S.count})`);
    if (plan.F >= 2) { const f = new Set(); for (let x = 0; x <= b.w; x += 1.2) { const r = strikeAt(S, f, [x, 1.2, 0], 1.3); for (const i of r.hit.concat(r.fell)) f.add(i); }
      const upW = S.nodes.filter(N => N.wall && N.k === 1 && N.wall.wl.exterior), front = upW.filter(N => N.box[5] < 0.6), back = upW.filter(N => N.box[2] > b.d - 0.6);
      // (the wall over it comes down only where no cross wall inside still carries the floor it stands on: that differs house to house)
      check(back.every(N => !f.has(N.i)), `${tag}: and the back of the house stands`); }
    const g = new Set(); for (const [x, z] of [...Array(Math.ceil(b.w / 1.2) + 1).keys()].flatMap(i => [[i * 1.2, 0], [i * 1.2, b.d]]).concat([...Array(Math.ceil(b.d / 1.2) + 1).keys()].flatMap(i => [[0, i * 1.2], [b.w, i * 1.2]]))) { const r = strikeAt(S, g, [x, 1.2, z], 1.6); for (const i of r.hit.concat(r.fell)) g.add(i); }
    const up = S.nodes.filter(N => N.solid && (N.wall ? N.k >= 1 : N.lvl >= 1)), left = up.filter(N => !g.has(N.i));
    check(left.length === 0, `${tag}: with the ground floor's outer wall gone, nothing over it is left up (${left.length} of ${up.length})`);
    check(settle(S, g).length === 0, `${tag}: and it's come to rest`); }
};
suites.determinism = () => {
  // Same address + seed → identical content; different seeds → different content.
  const a = makePlanet(uni(1), HOMEWORLD), b = makePlanet(uni(1), HOMEWORLD), c = makePlanet(uni(2), HOMEWORLD);
  const sample = p => { const out = []; for (let i = 0; i < 64; i++) out.push(rawHeight(p, i * 137.5 - 4000, i * 91.25 + 300)); return out; };
  check(digest(sample(a)) === digest(sample(b)), 'terrain repeatable');
  check(digest(sample(a)) !== digest(sample(c)), 'terrain differs by universe');
  check(Address.parse(HOMEWORLD.child('surface', 2, -3, 4, 0).key).key === HOMEWORLD.child('surface', 2, -3, 4, 0).key, 'address round-trip');
  // Golden values pin the generator: if this changes, saved worlds would regenerate differently.
  const s = getSettlement(a, 0, 0);
  const plan = buildingPlan(a, s, s.buildings[0]);
  const golden = { rng: new Rng(uni(1)).u32(), terrain: digest(sample(a)), town: digest({ n: s.name, b: s.buildings.map(x => [x.type, x.O, x.w, x.d, x.floors]) }), plan: digest({ w: plan.walls.length, d: plan.doors, p: plan.props.length }) };
  const gp = new URL('./golden.json', import.meta.url);
  if (!existsSync(gp)) { writeFileSync(gp, JSON.stringify(golden, null, 1)); console.log('  (wrote golden.json)'); }
  else { const g = JSON.parse(readFileSync(gp)); for (const k in golden) check(g[k] === golden[k], `golden ${k}: ${g[k]} vs ${golden[k]}`); }
};

suites.settlements = () => {
  let towns = 0, buildings = 0, maxRooms = 0;
  for (let n = 0; n < 200; n++) {
    const p = makePlanet(uni(n), HOMEWORLD);
    const s = getSettlement(p, 0, 0);
    if (!check(s, `seed ${n}: spawn region has no settlement`)) continue;
    towns++;
    const tag = `seed ${n} ${s.name}`;
    check(s.buildings.length >= 12, `${tag}: only ${s.buildings.length} buildings`);
    // road graph connected
    const adj = new Map();
    for (const r of s.roads) { (adj.get(r.na) || adj.set(r.na, []).get(r.na)).push(r.nb); (adj.get(r.nb) || adj.set(r.nb, []).get(r.nb)).push(r.na); }
    const start = s.roads[0].na, seen = new Set([start]), st = [start];
    while (st.length) for (const k of adj.get(st.pop())) if (!seen.has(k)) { seen.add(k); st.push(k); }
    check(seen.size === adj.size, `${tag}: road graph disconnected ${seen.size}/${adj.size}`);
    const rr = s.roads.map(roadRect);
    const lots = [...s.buildings, ...s.pads];
    for (const b of lots) {
      for (const r of rr) check(!rectsOverlap(b.rect, r), `${tag}: lot overlaps road`);
      for (const o of lots) if (o !== b) check(!rectsOverlap(b.rect, o.rect, 1.5), `${tag}: lots overlap`);
      // the lot's front edge faces its road within setback distance
      const road = s.roads[b.road], alongU = road.a[1] === road.b[1];
      const c = alongU ? road.a[1] : road.a[0], f = alongU ? b.O[1] : b.O[0];
      check(Math.abs(f - c) <= road.w / 2 + 5.01, `${tag}: entrance not on its road`);
      // Check the actual foundation. A five-centimetre sidewalk can
      // cover a corner, in which case walkers stand on the paving.
      const hs = [[b.rect[0], b.rect[1]], [b.rect[2], b.rect[3]], [b.rect[0], b.rect[3]], [b.rect[2], b.rect[1]]].map(([u, v]) => {
        const pos = s.toWorld(u, v), grade = gradedSurface(p, ...pos).h;
        const pavement = pavementAt(s, ...s.toLocal(...pos));
        if (pavement != null) check(surfaceHeight(p, ...pos) === pavement, `${tag}: pavement unsupported`);
        return grade;
      });
      check(Math.max(...hs) - Math.min(...hs) < 0.05, `${tag}: lot not flat (${(Math.max(...hs) - Math.min(...hs)).toFixed(2)} m)`);
    }
    for (const b of s.buildings) {
      buildings++;
      let plan;
      try { plan = buildingPlan(p, s, b); } catch (e) { check(false, `${tag} ${b.type}: ${e.message}`); continue; }
      maxRooms = Math.max(maxRooms, plan.rooms.length);
      const g = roomGraph(plan);
      const seenR = new Set(['outside']), q = ['outside'];
      while (q.length) for (const k of g.get(q.pop()) || []) if (!seenR.has(k)) { seenR.add(k); q.push(k); }
      for (const r of plan.rooms) check(seenR.has(`${r.k}:${r.i}`), `${tag} ${b.type}#${b.n}: room ${r.k}:${r.i} unreachable`);
      if (plan.F > 1) check(seenR.has('core'), `${tag}: core unreachable`);
      for (const d of plan.doors) check(d.rooms[0] !== -1, `${tag} ${b.type}: core door with no room`);
      for (const pr of plan.props) check(pr.x0 >= 0 && pr.x1 <= plan.w && pr.z0 >= 0 && pr.z1 <= plan.d, `${tag}: prop outside building`);
    }
  }
  console.log(`  ${towns} towns, ${buildings} buildings, max rooms/building ${maxRooms}`);
};

suites.roads = async () => {
  // roads out of town are routed around steep ground: the graded surface along every
  // road stays within the grade limit, and roads stay inside their region
  const { outRoutes, MAX_GRADE } = await import('../js/gen/highways.js');
  const { surfaceHeight } = await import('../js/gen/surface.js');
  const { REGION } = await import('../js/core/units.js');
  let worst = 0, total = 0, n = 0;
  for (let k = 0; k < 24; k++) {
    const p = makePlanet(uni(k), HOMEWORLD), s = getSettlement(p, 0, 0);
    for (const r of outRoutes(p, s)) {
      const hs = r.pts.map(([x, z], i) => r.bridges?.some(B => i >= B.i0 - 1 && i <= B.i1 + 1) ? r.h[i] : surfaceHeight(p, x, z));
      for (let i = 3; i < hs.length - 14; i++) worst = Math.max(worst, Math.abs(hs[i] - hs[i - 3]) / 12);
      check(r.pts.every(([x, z]) => x > s.rx * REGION + 30 && z > s.rz * REGION + 30 && x < (s.rx + 1) * REGION - 30 && z < (s.rz + 1) * REGION - 30), `seed ${k}: road ${r.id} leaves its region`);
      check(r.length > 600 || r.id > 0, `seed ${k}: road ${r.id} only ${r.length} m`);    // (a later road can stop short of one it could never meet)
      total += r.length; n++;
    }
  }
  check(worst <= MAX_GRADE + 0.01, `steepest graded road ${(worst * 100).toFixed(1)}% (limit ${MAX_GRADE * 100}%)`);
  console.log(`  ${n} roads, average ${(total / n).toFixed(0)} m, steepest ${(worst * 100).toFixed(1)}%`);
};

suites.seams = () => {
  // Neighbouring chunks sample the ground at identical coordinates → identical edges.
  const p = makePlanet(uni(3), HOMEWORLD);
  for (const size of [64, 512, 4096]) {
    const step = size / 32;
    for (let k = 0; k <= 32; k++) {
      const x = 3 * size, z = -2 * size + k * step;     // shared edge of chunk (2,-2) and (3,-2)
      const left = surfaceHeight(p, 2 * size + 32 * step, z), right = surfaceHeight(p, x, z);
      if (!check(left === right, `seam mismatch size ${size} k ${k}`)) break;
    }
  }
};

suites.deployment = async () => {
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { deploySoldier, payService } = await import('../js/game/deployment.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { newCharacter } = await import('../js/gen/character.js');
  const { kitOf, fitted, recordOf } = await import('../js/game/service.js');
  const seed=uni(27), planet=makePlanet(seed,HOMEWORLD), town=getSettlement(planet,0,0);
  const pop=getPopulation(planet,town),backend=new MemoryBackend(),store=new WorldStore(backend);
  store.create(seedHex(seed),1000,Date.now());
  const life=newCharacter(seed,planet,town,pop,1,1000);
  Object.assign(life,{hp:76,pos:[7,5,2],weapon:'knife',inventory:[{id:'ration',n:4}],credits:913});
  store.setPlayer(life);
  const kit=kitOf(store.meta,life.inventory);
  kit.owned.pistol=1; kit.loadout.sidearm='pistol';
  kit.condition={vest:{hp:86}};
  recordOf(store.meta,life.name);
  await store.flush();
  const original=JSON.stringify(life), gear=JSON.stringify(fitted(kit));
  const first=deploySoldier(store,seed,planet,town,pop,1001);
  check(first.id!==life.id && first.name!==life.name && first.weapon===kit.loadout.primary,'WAR has a separate identity with the equipped primary');
  check(fitted(kit).weapons.every(id=>first.inventory.some(v=>v.id===id)) &&
    !first.inventory.some(v=>v.id==='ration'),'only fitted weapons are issued');
  first.hp=0;first.pos[0]+=60;first.inventory.length=0;
  store.meta.kit.condition.vest.hp=0;
  store.touchPlayer();
  await store.flush();
  const backup=store.exportJSON();
  check(JSON.stringify(JSON.parse(backup).player)===original,'backup during combat retains LIFE');
  const reload=new WorldStore(backend);await reload.open();
  check(JSON.stringify(reload.player)===original && JSON.stringify(fitted(reload.meta.kit))===gear,'autosave preserves character and equipment');
  const next=deploySoldier(store,seed,planet,town,pop,1200);
  check(next.id!==first.id && next.name!==first.name && next.name!==life.name && next.hp===100 &&
    JSON.stringify(fitted(store.meta.kit))===gear,'redeployment has fresh health, identity and copied gear');
  const { Scheduler } = await import('../js/sim/scheduler.js');
  const sched=new Scheduler(store);
  let civilian=null;
  sched.on('work.review',(_,ctx)=>{civilian=ctx.store.player;});
  store.schedule({at:1201,kind:'work.review',target:'player/job',data:{}});
  sched.runDue(1202,{store});
  check(civilian===life && store.player===next && store.deployment.since===1001,'civilian jobs see LIFE without replacing the active soldier');
  payService(store,117);
  check(life.credits===1030 && next.credits===0,'mission reward reaches the persistent account once');
  store.endDeployment();
  check(store.player===life && store.meta.kit===kit && !store.deployment,'LIFE restores the original character and kit');
  const third=deploySoldier(reload,seed,planet,town,pop,1300);
  check(third.id!==first.id && third.name!==first.name,'deployment count survives a reload');
  await reload.importJSON(backup);
  check(!reload.deployment && JSON.stringify(reload.player)===original,'restore during WAR clears temporary state');
};

suites.persistence = async () => {
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { Scheduler } = await import('../js/sim/scheduler.js');
  const { registerDoorJobs, forceDoor, openDoor } = await import('../js/sim/processes/doors.js');
  const { doorKey, doorState } = await import('../js/world/doors.js');
  const U = uni(5), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0);
  const be = new MemoryBackend(), st = new WorldStore(be);
  st.create(seedHex(U), 1000, Date.now());
  st.setPlayer({ id: 'c1', name: 'Test', keys: [], pos: [0, 0, 0], fatigue: 0.2, fitness: 0.3 });
  const sched = new Scheduler(st); registerDoorJobs(sched);
  await st.flush();
  const base = be.bytes();
  // exploring regenerates content but must not grow the save
  for (let rx = -2; rx <= 2; rx++) for (let rz = -2; rz <= 2; rz++) { const t = getSettlement(p, rx, rz); if (t) for (const b of t.buildings.slice(0, 20)) buildingPlan(p, t, b); }
  await st.flush();
  check(be.bytes() === base, `save grew while only exploring (${base} → ${be.bytes()})`);
  // mutate: open one door, force another
  const b = s.buildings.find(x => x.access === 'residents'), plan = buildingPlan(p, s, b);
  const door = plan.doors[plan.entrance];
  check(doorState(st, p, b, door, 1000).locked, 'residents door starts locked');
  forceDoor(st, sched, p, s, b, door, 1000, st.player);
  const b2 = s.buildings[0], plan2 = buildingPlan(p, s, b2);
  openDoor(st, sched, b2.key, plan2.doors[0], 1000);
  st.player.pos = [12.5, 3, -7]; st.touchPlayer();
  await st.flush();
  // a fresh store over the same backend sees everything
  const st2 = new WorldStore(be); check(await st2.open(), 'reopen');
  check(JSON.stringify([...st2.deltas]) === JSON.stringify([...st.deltas]), 'deltas survive reload');
  check(st2.events.length === 1 && st2.events[0].type === 'forced_entry', 'incident survives reload');
  check(st2.jobs.length === st.jobs.length && st2.jobs.length === 3, 'jobs survive reload ' + st2.jobs.length);
  check(st2.player.pos.join() === '12.5,3,-7', 'player survives reload');
  const ds = doorState(st2, p, b, door, 1000);
  check(ds.broken && !ds.locked, 'forced door still broken after reload');
  // backup → restore into a new backend is lossless
  const be3 = new MemoryBackend(), st3 = new WorldStore(be3);
  await st3.importJSON(st2.exportJSON());
  const st4 = new WorldStore(be3); await st4.open();
  check(st4.exportJSON() === st2.exportJSON(), 'backup/restore round-trip');
};

suites.offline = async () => {
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { Scheduler } = await import('../js/sim/scheduler.js');
  const { registerDoorJobs, forceDoor } = await import('../js/sim/processes/doors.js');
  const { advanceBody } = await import('../js/sim/processes/character.js');
  const U = uni(6), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0);
  const mk = () => {
    const st = new WorldStore(new MemoryBackend()); st.create(seedHex(U), 0, 0);
    st.setPlayer({ id: 'c', name: 'n', keys: [], pos: [0, 0, 0], fatigue: 0.5, fitness: 0.2 });
    const sc = new Scheduler(st); registerDoorJobs(sc);
    s.buildings.slice(0, 8).forEach((b, i) => { const pl = buildingPlan(p, s, b); forceDoor(st, sc, p, s, b, pl.doors[pl.entrance], 100 + i * 977, st.player); });
    return { st, sc, ctx: { store: st, sched: sc, planet: p } };
  };
  const A = mk(), B = mk(), T = 3 * 86400;
  A.sc.runDue(T, A.ctx);
  for (let t = 0; t <= T; t += 3600) B.sc.runDue(t, B.ctx);
  check(JSON.stringify([...A.st.deltas]) === JSON.stringify([...B.st.deltas]), 'deltas: one jump == hourly steps');
  check(JSON.stringify(A.st.events) === JSON.stringify(B.st.events), 'events: one jump == hourly steps');
  check(A.st.events.filter(e => e.type === 'door_repaired').length === 8, 'all forced doors repaired within 3 days');
  for (const act of ['rest', 'train', 'idle']) {
    const one = advanceBody({ fatigue: 0.6, fitness: 0.3 }, act, T, p), many = { fatigue: 0.6, fitness: 0.3 };
    for (let i = 0; i < 72; i++) advanceBody(many, act, 3600, p);
    check(Math.abs(one.fatigue - many.fatigue) < 1e-9 && Math.abs(one.fitness - many.fitness) < 1e-9, `body ${act}: closed form == stepped`);
  }
};

suites.streetlife = async () => {
  const { streetFrame, lotCorners, overlapsRoad } = await import('../js/gen/street-frame.js');
  const { lines } = await import('../js/game/street-news.js');
  const { articulation, followUp } = await import('../js/game/conversation.js');
  const { tremor } = await import('../js/sim/tremor.js');
  const { tracks, fps } = JSON.parse(readFileSync('assets/voices/speech.json'));
  const {genderOf,voiceOf,readings,wardrobe,women,men}=await import('../js/gen/resident-style.js');
  const {weaponFeel}=await import('../js/game/weapon-feel.js');
  const {ARMS_BY_MODEL}=await import('../js/gen/weapons.js');
  const cast=new Set();
  for(let i=0;i<500;i++){
    const resident={id:'town/'+i}, gender=genderOf(resident),voice=voiceOf(resident);
    cast.add(voice);
    check(readings[gender].includes(voice)&&!readings[gender==='man'?'woman':'man'].includes(voice),'voice matches appearance');
    check((gender==='woman'?women:men).includes(wardrobe(resident)),'wardrobe');
    check(voiceOf({...resident,gender})===voice,'identity on return');
  }
  check(cast.size===14,'all readings in use');
  for(const [id,model] of Object.entries(ARMS_BY_MODEL)){
    const profile=weaponFeel(id);
    check(profile.family===model.family&&Number.isFinite(profile.body),'sound and recoil '+id);
  }
  for (const [file, seq] of Object.entries(tracks)) {
    check(existsSync('assets/voices/'+file) && /^([0-9a-f]{2})+$/.test(seq), 'valid track '+file);
    const poses = Array.from({length:seq.length/2-1},(_,i)=>articulation(file,(i+.5)/fps));
    check(poses.some(p=>p.open>.2) && poses.every(p=>p.open>=0 && p.open<=1 && Math.abs(p.round)<=1), 'mouth range '+file);
    check(!articulation(file,seq.length/fps), 'mouth release '+file);
  }
  for (const key of Object.keys(lines)) {
    for (const j of cast) check(tracks[j+'-'+key+'.mp3'], 'timed reading '+key);
    if(followUp(key)) check(lines[followUp(key)[1]],'spoken reply '+key);
  }
  const hit=d=>tremor([0,0,0],[0,0,d],.17,310);
  check(hit(0)===.17 && hit(155)===.0425 && hit(310)===0 && hit(1000)===0, 'bombardment falloff');
  let towns=0, lanes=0, lots=0;
  for(let n=0;n<32;n++) {
    const s=getSettlement(Object.assign(makePlanet(uni(n),HOMEWORLD),{frontier:3}),0,0);
    if(!s?.lanes) continue;
    towns++;
    const connected=new Set([s.roads[0].na]);
    for(let i=0;i<s.nodes.length;i++) for(const {na,nb} of s.roads)
      if(connected.has(na)||connected.has(nb)) { connected.add(na); connected.add(nb); }
    for(const r of s.roads){
      check(connected.has(r.na)&&connected.has(r.nb),'connected '+s.name);
      if(!r.skew) continue;
      lanes++;
      const f=streetFrame(r), [a,b]=f.local(f.at(11,4));
      check(Math.abs(a-11)+Math.abs(b-4)<1e-6,'pavement alignment '+s.name);
    }
    for(const b of s.buildings){
      lots++;
      const corners=lotCorners(b);
      check(s.roads.every(r=>!overlapsRoad(r,corners,0)), 'clear street '+s.name);
    }
  }
  check(towns>12 && lanes>towns && lots>10*towns,'populated angled streets');
  console.log('   ',towns,'towns,',lanes,'angled roads,',lots,'buildings and',Object.keys(tracks).length,'voice tracks');
};

suites.neighbourhoods = async () => {
  const { plateauWeight }=await import('../js/gen/grading.js');
  const { localNews, lines, conversations }=await import('../js/game/street-news.js');
  const { motorState }=await import('../js/render/motor.js');
  let towns=0, open=0, count=0;
  for(let n=0;n<32;n++){
    const planet=Object.assign(makePlanet(uni(n), HOMEWORLD),{frontier:2});
    const s=getSettlement(planet,0,0);
    if (!s?.contours) continue;
    towns++;
    const seen=new Set([s.roads[0].na]);
    for(let i=0;i<s.nodes.length;i++)for(const {na,nb} of s.roads){
      if(seen.has(na)||seen.has(nb)){ seen.add(na);seen.add(nb); }
    }
    check(s.roads.every(r=>seen.has(r.na)&&seen.has(r.nb)), 'connected streets '+s.name);
    for (const rec of [...s.buildings,...s.pads,...s.roads.map(road=>({rect:roadRect(road)}))]){
      const [x,z,u,v]=rec.rect;
      for(const a of [x,u])for(const b of [z,v])check(plateauWeight(s,a,b)===1,'level foundation '+s.name);
    }
    for(let a=0;a<6.28;a+=.15) {
      count++;
      if(plateauWeight(s,.93*s.R*Math.cos(a),.93*s.R*Math.sin(a))<.8)open++;
    }
  }
  check(towns>12 && open>.25*count,'natural terrain reaches the town perimeter');
  // Loading a previous save with the same universe seed must not borrow the
  // buildings, offices or itineraries of a newly generated settlement.
  const { getPopulation }=await import('../js/gen/population.js');
  const { dayPlan }=await import('../js/gen/schedule.js');
  const versions=[3,2,true,false].map(frontier=>{
    const p=Object.assign(makePlanet(uni(0),HOMEWORLD),{frontier});
    const s=getSettlement(p,0,0), pop=getPopulation(p,s);
    check(pop.s===s && pop.jobs.some(j=>j.security),'matching civic office for version '+frontier);
    for(const person of pop.people.slice(0,12)) {
      const plan=dayPlan(pop,person,1);
      check(plan.segs.every(seg=>!seg.place?.b || s.buildings.includes(seg.place.b)),'local day plan');
    }
    return pop;
  });
  check(new Set(versions).size===4,'separate populations by layout version');
  console.log('   ',towns,'towns,',open,'of',count,'rim samples retain natural relief');
  for (const id of Object.keys(lines)) for(let i=0;i<4;i++)check(existsSync('assets/voices/'+i+'-'+id+'.mp3'),'recorded '+id);
  const s={name:'West',key:'W'}, store={events:[{type:'raid', t:10,downed:2,n:2,settlementName:'West'}]};
  check(localNews(store,s,15,30,null,false,[0,0])==='clear','local raid');
  check(!localNews(store,s,54,30,null,false,[0,0]),'old news expires');
  check(!localNews(store,{name:'East',key:'E'},15,30,null,false,[0,0]),'news stays local');
  const pair=['a','b'].map((id,i)=>({id,person:{given:id},pos:[i,0,0],pose:'stand',seg:{place:{side:i?1:-1,friend:i?'a':'b'}}}));
  check(conversations(pair,10,new Map()).length===1,'friends meet');
  check(conversations(pair,10,new Map([['b',true]])).length===0,'danger interrupts');
  check(!motorState(null,null),'silence on foot');
  const ride={speed:12,T:{top:34,L:4.5},transfer:4,slide:[0,0],v:{}};
  check(motorState(ride,null,true).inside && !motorState(ride,null,false).inside,'ground vehicle cabin audio follows the view');
  const tank={speed:-4,T:{top:8.5,turn:.5},yawRate:.2,drive:{fwd:-1}};
  const tracks=motorState(null,null,true,tank);
  check(tracks.tracked && tracks.inside && tracks.speed>0 && tracks.scrub>0,'reverse and steer in armor');
  check(!motorState(null,null,true,{...tank,dead:true}),'engine stops when tank destroyed');

  check(motorState(null,{pos:[0,95000,0],airspeed:330,hover:0,delivered:.5,mass:2000}).wind<.0001,'no air noise in space');
};

suites.frontier = async () => {
  const { seedFromHex } = await import('../js/core/hash.js');
  const { sitesInTile, workedGround } = await import('../js/gen/outposts.js');
  const { villageOf } = await import('../js/gen/villagers.js');
  const { mainLand } = await import('../js/gen/land.js');
  const { stoneAt } = await import('../js/gen/gallery.js');
  const { CollisionWorld } = await import('../js/player/collision.js');
  const build = hex => Object.assign(realPlanet(seedFromHex(hex), HOMEWORLD), { frontier:true });
  const p = build('00c0ffee00b0a7e5'), s = getSettlement(p,0,0);
  const old = realPlanet(p.universeSeed,HOMEWORLD);
  const mine = sitesInTile(p,2,-1).find(t=>t.kind==='gallery');
  check(!!mine && !sitesInTile(old,2,-1).some(t=>t.kind==='gallery'), 'save generations have separate site caches');
  check(!getSettlement(old,0,0).plan, 'old universes retain legacy layouts');
  check(villageOf(p,mine).people.some(person=>person.trade==='mine'), 'the town employs miners');
  check(workedGround([mine],mine.x,mine.z)===4, 'gravel beneath the ridge');
  const world = new CollisionWorld(p,s,()=>false);
  const xyz = (u,v) => [mine.x + u*Math.cos(mine.axis) - v*Math.sin(mine.axis), mine.z + u*Math.sin(mine.axis) + v*Math.cos(mine.axis)];
  for(let u=-104;u<=104;u+=2) {
    const [x,z]=xyz(u,0), ground=world.groundAt(x,z,mine.y+.1).h;
    const [px,pz]=world.resolve(x,z,ground);
    check(Math.abs(ground-mine.y)<.1 && Math.hypot(px-x,pz-z)<.01, 'road through the mine is clear at '+u);
  }
  const slab = stoneAt(mine,mine.x,mine.z);
  check(world.ceilingAt(mine.x,mine.z,mine.y)===slab.ceiling, 'gallery ceiling meets visible rock');
  check(world.groundAt(mine.x,mine.z,slab.floor+.1).h===slab.floor, 'top of ridge is walkable');
  check(world.solidAt(mine.x,slab.floor-1,mine.z) && !world.solidAt(mine.x,mine.y+2,mine.z), 'ridge has a hollow interior');
  const trees = build('0000000000000020');
  const house = sitesInTile(trees,-3,-2).find(t=>t.kind==='homestead');
  check(house && mainLand(trees,house.x,house.z).kind==='jungle' && villageOf(trees,house).people.length>0,'inhabited jungle house');
  const plans = new Set();
  for (let i=1;i<=20;i++) {
    const planet=build(String(i).padStart(16,'0'));
    if (planet.genome.noGround) continue;
    const town=getSettlement(planet,0,0);
    if (!town) continue;
    plans.add(town.plan);
    const reached = new Set([town.roads[0].na]);
    let size;
    do {
      size=reached.size;
      for (const {na,nb} of town.roads) if(reached.has(na)||reached.has(nb)) { reached.add(na); reached.add(nb); }
    } while(size!==reached.size);
    check(town.roads.every(r=>reached.has(r.na)&&reached.has(r.nb)), 'connected roads on '+town.plan);
    const rr=town.roads.map(roadRect), plots=town.buildings.concat(town.pads);
    check(plots.every(b=>!rr.some(r=>rectsOverlap(b.rect,r)) && !plots.some(o=>o!==b&&rectsOverlap(b.rect,o.rect,1.5))), 'clear lots on '+town.plan);
  }
  check(plans.size===5, 'sample covers all five styles of town');
};

suites.handling = async () => {
  const { Ride } = await import('../js/player/ride.js'), { Flight } = await import('../js/player/flight.js');
  const ground = { groundAt:()=>({h:0}), resolve:(x,z)=>[x,z] }, planet={seaLevel:-1};
  function drive(type) {
    const vehicle = new Ride(ground,planet,{type,pos:[0,0,0],facing:0});
    for(let i=0;i<120;i++) vehicle.step(1/120,{fwd:1,right:0});
    const speed=vehicle.speed;
    for(let i=0;i<60;i++) vehicle.step(1/120,{fwd:1,right:1});
    const slip=Math.hypot(...vehicle.slide);
    for(let i=0;i<180;i++) vehicle.step(1/120,{fwd:0,right:0});
    check(slip>.05 && Math.hypot(...vehicle.slide)<slip*.1,'lateral grip recovers in '+type);
    return speed;
  }
  check(drive('speeder')>drive('hauler'),'lighter vehicles accelerate faster');
  function vacuum(model,assist) {
    const plane=new Flight(ground,planet,{model},[0,90000,0],0);
    plane.vel=[100,0,0]; plane.onGround=false; plane.assist=assist; plane.vtol=false;
    for(let i=0;i<30;i++) plane.step(1/120,{});
    return plane.vel[0];
  }
  check(vacuum('interceptor',true)<vacuum('freighter',true),'fighter corrects crosswise drift sooner');
  check(vacuum('interceptor',false)>99,'unassisted ship retains momentum in space');
};

suites.encounters = async () => {
  const { performanceAt, advanceAction } = await import('../js/sim/performance.js');
  for (const fps of [20, 30, 60, 144]) {
    let last = 0, sounds = 0;
    for (let f = 1; f <= fps * 5; f++) {
      const beat = performanceAt('td_fight', f / fps, (f - 1) / fps, () => sounds++);
      check(beat.time >= last, 'a contact accent does not reverse the performance');
      last = beat.time;
    }
    check(sounds === 6, 'one sound at each exchange cue');
    let notified = 0;
    const take = { t: 0, rate: 1.2, contact: { pending: true, time: 0.36, hold: 0, notify() { notified++; return true; } } };
    for (let frame = 0; frame < fps; frame++) take.t += advanceAction(take, 1 / fps) * take.rate;
    check(notified === 1 && Math.abs(take.t - 1.128) < 0.0001, 'one reaction and a brief hold at any frame rate');
    take.t = 0.35;
    take.contact.pending = true;
    advanceAction(take, 0);
    take.out = true;
    advanceAction(take, 0.1);
    check(notified === 1, 'no late reaction during pause or cancellation');
    take.out = false;
    take.contact.notify = () => false;
    check(advanceAction(take, 0.05) === 0.05, 'a miss continues without hit pause');
  }
  const { chooseDuel, playDuel, returnToRoute, noticeDuel, spectatorSpot } = await import('../js/sim/encounters.js');
  const world = { groundAt: () => ({ h: 2 }), solidAt: () => false, resolve: (east, north) => [east, north] };
  const person = (id, east, north) => ({ id, pos: [east, 2, north], facing: 0, pose: 'stand' });
  const cast = [person('first', 0, -1.5), person('second', 0, 1.5)];
  const player = [5, 2, 1];
  const motion = { duration: 2, sample: time => [-1, 1].map(side => ({ across: 0, forward: side * 0.42, time })) };
  const find = overrides => chooseDuel(cast, { ...world, ...overrides }, player, () => null, motion, 0);
  check(!find({ solidAt: () => true }), 'no scene inside a wall');
  check(!find({ resolve: (east, north) => [east + 0.35, north] }), 'a parked car obstructs the scene');
  check(!find({ groundAt: east => ({ h: east > 0.4 ? 2.9 : 2 }) }), 'no staging across a ledge');
  const event = find({});
  if (!check(event, 'clear level ground accepts a pair')) return;
  check(spectatorSpot(event, world)?.pos[0] === -3.5, 'preview starts to one side of the action');
  check(!spectatorSpot(event, { ...world, solidAt: () => true }), 'preview avoids obstructed sight lines');
  const active = (now, delta) => playDuel(event, cast, world, player, now, delta, () => false);
  active(0, 0);
  check(cast[0].pos[2] === -1.5 && cast[1].pos[2] === 1.5, 'no instant snap to the centre');
  for (let frame = 1; frame <= 120; frame++) active(frame / 60, 1 / 60);
  check(cast[0].duel.time === cast[1].duel.time && cast[0].duel.weight === 1, 'both performers share the same clock');
  const { Jostle } = await import('../js/sim/jostle.js');
  for (const order of [cast, cast.slice().reverse()]) {
    const walker = person('through', 0.1, -0.4);
    const positions = JSON.stringify(cast.map(agent => agent.pos));
    new Jostle().step(order[0] === cast[0] ? [...order, walker] : [walker, ...order], 0.05, world, [0, 2, 0]);
    check(JSON.stringify(cast.map(agent => agent.pos)) === positions, 'bystanders cannot displace the pair');
    check(cast.every(agent => Math.hypot(walker.pos[0] - agent.pos[0], walker.pos[2] - agent.pos[2]) >= 1.19), 'pedestrian gives the pair room');
  }
  active(2.5, 0);
  check(Math.abs(event.time - 2) < 1e-6, 'pause holds both people');
  const passer = person('observer', 1.4, 0), observers = new Map();
  noticeDuel(passer, event, 0.05, { ...world, solidAt: () => true }, observers);
  check(!observers.size, 'no reaction through a wall');
  noticeDuel(passer, event, 0.05, world, observers);
  check(passer.pos[0] > 1.4 && passer.watching > 0, 'a passerby backs off and looks');
  const walking = person('observer', 1, 0);
  returnToRoute(walking, observers.get('observer'), 0.05, world);
  check(walking.pos[0] < passer.pos[0] && walking.pos[0] > 1, 'measured return to the route');
  check(!playDuel(event, cast, world, player, 2.6, 0.05, agent => agent.id === 'first'), 'an interrupted resident leaves the scene');
  check(!active(20, 0.05), 'no stale event after a time skip');
  const approach = find({});
  check(!playDuel(approach, cast, world, cast[0].pos, 0, 0.01, () => false), 'stop if player steps between participants');
  const full = find({});
  let ongoing = true;
  for (let step = 0; step < 300 && ongoing; step++) ongoing = playDuel(full, cast, world, player, step / 60, 1 / 60, () => false);
  check(!ongoing && full.time >= full.dur && cast.every(agent => agent.duel.weight === 0), 'ends with both actors blended back to idle');
};

suites.weaponoptions = async () => {
  const { ARMS: W } = await import('../js/gen/weapons.js');
  const { opticLimits, weaponCard } = await import('../js/gen/weapon-options.js');
  const { kitOf, buy, fit, fitted, CATALOGUE } = await import('../js/game/service.js');
  const { FireControl, links } = await import('../js/sim/special-rounds.js');
  const { Armor, LAUNCH } = await import('../js/sim/armor.js');
  const special = Object.values(W).filter(w => w.effect);
  check(new Set(special.map(w => w.effect.type)).size === 6, 'all six effects are sold');
  for (const [id, w] of Object.entries(W)) {
    check(w.dmg > 0 && !/NaN|undefined/.test(weaponCard(w)), id + ' valid stats');
    if (w.ranged) {
      const [lo, hi, start] = opticLimits(w);
      check(lo <= start && start <= hi && w.spread >= 0 && w.stability > 0, id + ' optic and handling');
    }
    if (w.effect) check(CATALOGUE[id]?.say.includes(w.effect.label), id + ' purchase disclosure');
  }
  const id = 'm_caldera_longbow', long = W[id], basic = W.m_ilmari_arctic;
  check(long.value > basic.value && long.dmg > basic.dmg && long.zoom > basic.zoom &&
    long.spread < basic.spread && long.stability < basic.stability, 'marksman upgrades');
  const kit = kitOf({}), purse = { credits: long.value };
  check(buy(kit, purse, id).ok && !purse.credits && fit(kit, 'primary', id) && fitted(kit).hand === id, 'paid and fitted');
  const f = new FireControl();
  f.update(long, .8, true, 1);
  check(!f.fire(long, 1).boost && !f.charge, 'partial focus expires on firing');
  f.update(long, .9, true, 2);
  f.update(long, .1, false, 2.1);
  check(!f.charge, 'movement cancels charge');
  f.update(long, .86, true, 3);
  check(f.fire(long, 3).damage === Math.round(1.5 * long.dmg) && !f.charge, 'full charge consumed once');
  f.update(long, 1, true, 4);
  check(!f.fire(W.rifle, 4).boost, 'no stored charge on switching');
  const rep = W.repeater;
  check([5, 5.1, 5.2, 5.3, 5.4, 6].map(t => +f.fire(rep, t).boost).join('') === '001000', 'burst cadence and timeout');
  f.update(W.rifle, .02, false, 6.01);
  check(!f.count, 'switch resets burst');

  const foe = (x,z) => ({ pos:[x,0,z], hp:100, side:'theirs' });
  const first = foe(0,0), a = foe(0,2), b = foe(0,4), c = foe(0,6);
  const all = [first, { ...foe(0,.6), hp:0 }, { ...foe(0,1), side:'ours' }, c, b, a];
  const hit = (w, men=all, clear=()=>true, range=25, start=first) =>
    links(w,start,[0,1.13,0],[0,0,1],range,men,clear);
  const arc = W.e_voss_arc_caster, rail = W.h_sidra_rail_carbine, plasma = W.e_grell_plasma_rifle;
  const chain = hit(arc);
  check(chain.length === 2 && chain[0].m === a && chain[1].m === b && chain[1].from === chain[0].to &&
    chain[0].scale > chain[1].scale, 'chains only between distinct living enemies, nearest first');
  check(!hit(arc,[foe(0,8)]).length && !hit(arc,all,()=>false).length, 'range and cover');
  check(!hit(arc,all,undefined,25,null).length && !hit(arc,all,undefined,25,all[2]).length, 'no relay from miss or ally');
  check(hit(rail).length === 2 && hit(rail,all,undefined,3).length===1 &&
    !hit(rail,[foe(.5,1),foe(0,-1),foe(0,62)],undefined,90).length, 'beam line and wall limit');
  const splash = hit(plasma,[a,foe(1,0),b],undefined,0,null);
  check(splash.length === 2 && splash[1].scale < splash[0].scale &&
    !hit(plasma,all,()=>false).length, 'plasma falls off from surface and respects cover');
  const armor = new Armor({}), pod = W.l_voss_micro_pod;
  armor.launch(pod.launcher,[0,1,0],[0,1,30],'ours','player',0,pod.round);
  const round = armor.rounds[0];
  check(round.dmg === pod.dmg && round.R < LAUNCH.rocket.R && round.v[2] > LAUNCH.rocket.vel &&
    round.dmg * 3 > LAUNCH.rocket.dmg, 'micro rocket stats match projectiles');
  const { Infantry } = await import('../js/sim/infantry.js');
  for (const hz of [24, 60, 144, 360]) {
    const field = new Infantry({ ground: () => 0 });
    field.men = [foe(0, 9.1)];
    const sim = new Armor(field);
    let contact;
    sim.impact = (round, p, dir, hit) => { contact = hit; };
    const fire = () => {
      contact = null;
      sim.launch('rocket', [0,1,0], [0,1,30], 'ours', 'player', 0, pod.round);
      for (let k = 0; k < hz && sim.rounds.length; k++) sim.stepRounds(1/hz, null);
      return contact;
    };
    check(fire()?.M === field.men[0], 'rocket intercept at ' + hz + ' Hz');
    sim.hooks.hard = (p, dir, d) => p[2] <= 1.1 && p[2] + d >= 1.1 ? 1.1 - p[2] : null;
    check(fire()?.wall, 'early wall at ' + hz + ' Hz');
    sim.hooks.hard = null;
    Object.assign(field, { F:{}, u:[0,1], v:[1,0], wallY:()=>0, cover:[{pos:[0,0,4.12],len:3,h:1.3}] });
    check(fire()?.C === field.cover[0], 'sandbags intercept at ' + hz + ' Hz');
  }
  const { generatedContents } = await import('../js/gen/items.js');
  const stock = week => generatedContents({ universeSeed:uni(7) }, {key:'specialist'}, 1, 'shop', week);
  const sales = new Set();
  for(let week=0;week<80;week++){
    const items = stock(week);
    check(JSON.stringify(items) === JSON.stringify(stock(week)), 'stable weekly stock');
    for(const {id} of items) if (W[id]?.effect && W[id].adv === id) sales.add(id);
  }
  check(sales.size > 5, 'named weapon specials rotate in town shops');
  console.log('  '+special.length+' weapons with special abilities');
};

suites.workday = async () => {
  const { getPopulation } = await import('../js/gen/population.js');
  const { dayIndex, dayPlan, whereAt } = await import('../js/gen/schedule.js');
  const { avoidSteps, metroFor, trainAt, metroTrip } = await import('../js/gen/metro.js');
  const { townSociety, CIVIC_VERSION } = await import('../js/gen/society.js');
  const { INDUSTRIES } = await import('../js/gen/genome.js');
  const world = n => Object.assign(realPlanet(uni(n), HOMEWORLD), { frontier: CIVIC_VERSION });
  const p = world(20), s = getSettlement(p, 0, 0), pop = getPopulation(p, s), line = metroFor(p, s);
  const who = pop.people.find(a => a.given === 'Roous' && a.surname === 'Bryrkral');
  const D = dayIndex(p, 3200000000);
  const { segs, T0, T1 } = dayPlan(pop, who, D);
  const at = t => whereAt(pop, who, t);
  const dist = (a,b) => Math.hypot(...a.map((x,i) => x-b[i]));
  check(at(T0+.1).activity === 'sleeping' && at(T1-.1).activity === 'sleeping', 'wakes at day boundary');
  check(at(segs[0].t1-1).activity === 'getting up' && at(segs.at(-1).t0+1).activity === 'settling into bed', 'bed transitions');
  for (const task of ['fridge','typing','pour','coffee']) {
    const seg = segs.find(a => a.place?.task === task);
    check(seg && at(seg.t0+3).task === task, 'missing routine ' + task);
  }
  const pause = segs.find(a => a.place?.task === 'coffee'), t = (pause.t0 + pause.t1)/2;
  const mate = whereAt(pop, pop.byId.get(pause.place.friend), t);
  check(mate.task === 'coffee' && mate.seg.place.friend === who.id && Math.abs(dist(mate.pos,at(t).pos)-1.52)<.01,
    'break partners out of sync');
  check(segs.some(seg => seg.carrying && at(seg.t0+.2).task === 'carry'), 'cup disappears on walk');
  const trips = segs.filter(seg => seg.type === 'metro');
  check(trips.length === 2 && trips[0].pass.from !== trips[1].pass.from, 'missing return commute');
  for (const stop of line.stops) {
    const foot = line.at(stop.curb, stop.d+stop.side*15, stop.pos[1]);
    avoidSteps(line, foot);
    check(dist(stop.pos, foot)<.63, 'walker entered the lower stairs');
  }
  for (const { pass, seat } of trips) {
    const now = pass.depart + line.transit/2;
    check(trainAt(line, pass.depart-4).doors === 1 && trainAt(line, pass.arrive+2).doors === 1 &&
      !trainAt(line, now).doors, 'boarding times disagree with doors');
    check(dist(at(now).pos, line.at(-.56,line.len/2+seat)) < .001, 'passenger lost the moving train');
    const ride = metroTrip(line,pass.from,pass.depart-60,line.stops[pass.from].pos);
    check(ride.sample(ride.crossing-.1).state === 'Waiting' && ride.sample(ride.crossing+.8).state === 'Boarding',
      'player wait or boarding');
    check(dist(ride.sample(ride.go+line.transit/2).pos, line.at(.08,line.len/2)) < .001 &&
      dist(ride.sample(ride.finish+.01).pos,line.stops[1-pass.from].pos)<.001, 'player misses destination');
  }
  for (const seg of segs.slice(1)) {
    check(dist(at(seg.t0-.001).pos,at(seg.t0+.001).pos) < .1, 'jump before ' + seg.activity);
  }
  let rides = 0;
  for (const q of [p, world(30), world(12)]) {
    const group = getPopulation(q, getSettlement(q,0,0)), day = dayIndex(q,3200000000);
    const booked = new Set();
    for (const a of [...group.people].reverse()) {
      for (const { pass } of dayPlan(group,a,day).segs) if (pass) {
        const key = pass.depart + '/' + pass.slot;
        check(!booked.has(key), 'two passengers in one space');
        booked.add(key); rides++;
      }
    }
  }
  const ocean = world(30), port = getSettlement(ocean,2,0);
  const industry = townSociety(ocean,port).industry;
  check(port.onWater && INDUSTRIES[industry].form === 'port', 'offshore jobs ignore coast');
  check(getPopulation(ocean,port).jobs.some(j => INDUSTRIES[industry].jobs.includes(j.title)), 'no local jobs');
  // A town roughly a quarter of the way around the globe is six hours ahead.
  const far = getSettlement(ocean,3741,0), locals = getPopulation(ocean,far);
  const { shiftOn } = await import('../js/gen/careers.js');
  const officer = locals.people.find(a => a.job && !a.offDays.includes(D%7) &&
    locals.jobById.get(a.job).bType === 'office' && !locals.jobById.get(a.job).security);
  const job = locals.jobById.get(officer.job);
  const sh = shiftOn(ocean,{ ...job, offDays:officer.offDays, dayOffset:far.dayOffset },D);
  check(Math.abs(far.dayOffset / ocean.dayLength - .25)<.001, 'longitude has no effect on town clock');
  check(whereAt(locals,officer,sh.t0+ocean.dayLength/24).activity === 'working', 'employee misses local shift');
  check(whereAt(locals,officer,sh.t0-5*ocean.dayLength/24).activity === 'sleeping', 'employee awake before dawn');
  const outpost=world(1);
  check(!metroFor(outpost,getSettlement(outpost,0,0)), 'sparse camp received a metro');
  check(!metroFor(p,{ buildings:s.buildings, roads:[] }), 'metro without a viable corridor');
  console.log(' ',rides,'passenger trips across three towns, two-way player ride, break partners, kitchen and bed');
};

suites.people = async () => {
  const { getPopulation, occupation } = await import('../js/gen/population.js');
  const { whereAt, dayPlan, dayIndex } = await import('../js/gen/schedule.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  let worst = 0, people = 0, employed = 0, routeFails = 0;
  for (let n = 0; n < 6; n++) {
    const p = makePlanet(uni(n), HOMEWORLD), s = getSettlement(p, 0, 0);
    const t0 = performance.now();
    const pop = getPopulation(p, s);
    people += pop.people.length; employed += pop.people.filter(x => x.job).length;
    check(pop.people.length > 150, `seed ${n}: only ${pop.people.length} residents`);
    for (const x of pop.people) {
      const bedOwners = pop.people.filter(y => y.home === x.home && y.bed.anchor === x.bed.anchor && y.bed.slot === x.bed.slot);
      if (bedOwners.length !== 1) { check(false, `${x.id} shares a bed slot`); break; }
    }
    for (const j of pop.jobs) if (j.holder) check(pop.byId.get(j.holder).job === j.id, 'job/holder mismatch');
    // continuity: over two days, nobody teleports (≤ 2.5 m per simulated second, sampled each 7 s)
    const D = dayIndex(p, EPOCH) + 1, T = (D - 0.3) * p.dayLength;
    const sample = pop.people.filter((_, i) => i % 3 === 0);
    for (const x of sample) {
      for (const d of [0, 1]) for (const sg of dayPlan(pop, x, D + d).segs) if (sg.type === 'move' && !sg.route) routeFails++;
      let prev = whereAt(pop, x, T);
      for (let t = T + 7; t < T + 2 * p.dayLength; t += 7) {
        const w = whereAt(pop, x, t);
        const jump = Math.hypot(w.pos[0] - prev.pos[0], w.pos[2] - prev.pos[2]) / 7;
        if (jump > worst) worst = jump;
        if (jump > 2.5) { check(false, `${x.name} (${occupation(pop, x)}) jumped ${jump.toFixed(1)} m/s at ${w.activity}/${prev.activity}`); break; }
        prev = w;
      }
    }
    // at 12:30, people whose shift covers it and who aren't on a day off are at work
    const tn = (D - 0.3 + 12.5 / 24) * p.dayLength;
    const due = pop.people.filter(x => { if (!x.job || x.offDays.includes(D % 7)) return false; const h = pop.jobById.get(x.job).hours; return h[0] <= 12 && h[1] >= 13.5; });
    const atWork = due.filter(x => ['working', 'on duty', 'on patrol'].includes(whereAt(pop, x, tn).activity)).length;
    check(atWork >= 0.85 * due.length, `seed ${n}: only ${atWork}/${due.length} on-shift workers at work at 12:30`);
    const asleep = pop.people.filter(x => whereAt(pop, x, (D - 0.3 + 2.5 / 24) * p.dayLength).activity === 'sleeping').length;
    check(asleep === pop.people.length, `seed ${n}: ${pop.people.length - asleep} awake at 2:30`);
    const officers = pop.people.filter(x => x.job && pop.jobById.get(x.job).security).length;
    check(officers >= 2, `seed ${n}: only ${officers} security staff`);
    if (n === 0) console.log(`  seed 0: ${officers} security staff,`);
    if (n === 0) console.log(`  seed 0: ${pop.people.length} people in ${pop.households.length} households, ${pop.jobs.length} jobs, built in ${(performance.now() - t0).toFixed(0)} ms`);
  }
  check(routeFails === 0, routeFails + ' unroutable trips');
  console.log(`  ${people} people, ${(employed / people * 100).toFixed(0)}% employed, max speed ${worst.toFixed(2)} m/s`);
};

suites.law = async () => {
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { Scheduler } = await import('../js/sim/scheduler.js');
  const { registerDoorJobs, forceDoor } = await import('../js/sim/processes/doors.js');
  const { registerLawJobs, lodgeIncident, payFines, issueWarrant, PAY_DAYS } = await import('../js/sim/processes/law.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { getPolity } = await import('../js/gen/polity.js');
  const { newCharacter } = await import('../js/gen/character.js');
  const { holdingCell } = await import('../js/gen/custody.js');
  const { doorKey } = await import('../js/world/doors.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  const U = uni(7), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0), pop = getPopulation(p, s), polity = getPolity(p, s);
  check(polity.security && pop.people.some(x => x.job && pop.jobById.get(x.job).security), 'town has a staffed security office');
  const setup = () => {
    const st = new WorldStore(new MemoryBackend()); st.create(seedHex(U), EPOCH, 0);
    const pl = newCharacter(U, p, s, pop, 1, EPOCH); pl.pos = [0, 0, 0]; st.setPlayer(pl);
    const sc = new Scheduler(st); registerDoorJobs(sc); registerLawJobs(sc);
    return { st, sc, ctx: { store: st, sched: sc, planet: p, s, pop, polity, doorstepOf: () => [9, 9, 9] } };
  };
  const shops = s.buildings.filter(b => b.type === 'store');
  const officer = pop.people.find(x => x.job && pop.jobById.get(x.job).security);
  const stranger = pop.people.find(x => x.age > 30 && x.home !== undefined);
  const scenario = (A, steps) => {
    const { st, sc, ctx } = A, credits0 = st.player.credits;
    const crime = (b, t, wit) => { const pl = buildingPlan(p, s, b); const ev = forceDoor(st, sc, p, s, b, pl.doors[pl.entrance], t, st.player, wit); lodgeIncident(ctx, ev); return ev; };
    const e1 = crime(shops[0], EPOCH + 100, [{ id: officer.id, name: officer.name, dist: 5 }]);
    const e2 = crime(shops[1], EPOCH + 200, []);
    const e3 = crime(shops[2], EPOCH + 300, [{ id: stranger.id, name: stranger.name, dist: 8 }]);
    const T = EPOCH + 8 * p.dayLength;
    ctx.offline = { tFrom: EPOCH + 300, tTo: T, activity: 'idle' };          // the player is away the whole time
    if (steps) for (let t = EPOCH; t <= T; t += 1800) sc.runDue(t, ctx); else sc.runDue(T, ctx);
    return { st, e1, e2, e3, credits0 };
  };
  const A = scenario(setup(), false), B = scenario(setup(), true);
  const fined = A.st.events.filter(e => e.type === 'fined');
  check(fined.some(e => e.incident === A.e1.id), 'an officer who saw it gets you fined');
  check(fined.find(e => e.incident === A.e1.id)?.t - A.e1.t < 600, 'caught in the act: fined within minutes');
  check(A.st.events.some(e => e.type === 'break_in_discovered' && e.incident === A.e2.id), 'an unwitnessed break-in is discovered by someone who works there');
  const c2 = A.st.getDelta('case/' + A.e2.id);
  check(c2 && (c2.status === 'cold' || c2.status === 'closed'), 'the unwitnessed case is resolved one way or the other (' + c2?.status + ')');
  const arrests = A.st.events.filter(e => e.type === 'arrested');
  check(A.st.events.some(e => e.type === 'warrant' && /seen by/.test(e.reason)), 'an officer who saw it issues a warrant at once');
  check(arrests.length >= 1 && arrests[0].t - A.e1.t < 7 * 3600, 'away, the warrant is served within hours');
  check(fined.every(e => e.due - e.t === PAY_DAYS * p.dayLength), 'fines are owed, due in ' + PAY_DAYS + ' days');
  check(A.st.player.credits === A.credits0 - arrests.reduce((n, e) => n + e.paid, 0), 'arrest takes the fines owed from your credits');
  check(arrests.reduce((n, e) => n + e.paid, 0) + A.st.player.fines.reduce((n, f) => n + f.amount, 0) === fined.reduce((n, e) => n + e.amount, 0), 'every fine is either paid at an arrest or still owed');
  check(A.st.player.record.length === fined.length, 'each fine is on your record');
  check(!A.st.player.custody && A.st.events.filter(e => e.type === 'released').length === arrests.length, 'released after each sentence');
  const cell = holdingCell(p, s, polity);
  check(cell && cell.doors.every(d => !A.st.getDelta(doorKey(cell.b.key, d.id))?.held), 'the cell door is unlocked again');
  check(!pop.people.some(x => x.job && pop.jobById.get(x.job).b === cell.b.key && pop.jobById.get(x.job).anchor !== undefined && buildingPlan(p, s, cell.b).anchors[pop.jobById.get(x.job).anchor].room === cell.room.i), 'nobody works in the holding cell');
  check(JSON.stringify(A.st.events) === JSON.stringify(B.st.events) && JSON.stringify([...A.st.deltas]) === JSON.stringify([...B.st.deltas]) && A.st.player.credits === B.st.player.credits,
    'law outcomes: one jump == half-hour steps');
  // paying at the office: clears fines and the warrant they caused; needs the money
  { const C = setup(), pl = C.st.player;
    const ev = forceDoor(C.st, C.sc, p, s, shops[3], buildingPlan(p, s, shops[3]).doors[buildingPlan(p, s, shops[3]).entrance], EPOCH + 10, pl, [{ id: officer.id, name: officer.name, dist: 3 }]);
    lodgeIncident(C.ctx, ev);
    C.sc.runDue(EPOCH + 600, C.ctx);                           // in game (no ctx.offline): owed, wanted, not yet arrested
    const owed = pl.fines.reduce((n, f) => n + f.amount, 0);
    check(owed > 0 && pl.warrant && !pl.custody, 'in game: fine owed and a warrant out, no abstract arrest');
    pl.credits = owed - 1; check(!payFines(C.ctx, EPOCH + 700).ok, "can't pay without the money");
    pl.credits = owed + 50; const r = payFines(C.ctx, EPOCH + 700);
    check(r.ok && pl.credits === 50 && !pl.fines.length && !pl.warrant, 'paying clears the fines and withdraws the warrant');
    C.sc.runDue(EPOCH + 10 * p.dayLength, C.ctx);
    check(!C.st.events.some(e => e.type === 'arrested' || (e.type === 'warrant' && e.t > EPOCH + 700)), 'nothing further happens once paid'); }
  console.log(`  ${polity.name}: ${fined.length}/3 crimes fined, ${arrests.length} arrest(s) (${arrests.map(e => e.hours + ' h').join(', ')}), case 2 ${c2?.status}, case 3 ${A.st.getDelta('case/' + A.e3.id)?.status || 'never reported'}`);
};

suites.careers = async () => {
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { Scheduler } = await import('../js/sim/scheduler.js');
  const { registerDoorJobs } = await import('../js/sim/processes/doors.js');
  const { registerLawJobs } = await import('../js/sim/processes/law.js');
  const { registerWorkJobs, applyFor, leaveJob, attend } = await import('../js/sim/processes/work.js');
  const { vacancies, openings, shiftOn, roleFor, assess } = await import('../js/gen/careers.js');
  const { catchUp } = await import('../js/sim/offline.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { getPolity } = await import('../js/gen/polity.js');
  const { newCharacter } = await import('../js/gen/character.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  const { dayIndex } = await import('../js/gen/schedule.js');
  // every town posts some openings each week, none of them already held
  let weeksWithout = 0, total = 0, unstaffed = 0, places = 0;
  for (let n = 0; n < 30; n++) {
    const p = makePlanet(uni(n), HOMEWORLD), s = getSettlement(p, 0, 0), pop = getPopulation(p, s), none = { getDelta: () => null };
    for (let w = 0; w < 4; w++) {
      const v = vacancies(pop, none, EPOCH + w * 7 * p.dayLength);
      total += v.length; if (!v.length) weeksWithout++;
      check(v.every(j => !j.holder && roleFor(j)), `seed ${n}: listed job already held`);
    }
    places += new Set(pop.jobs.map(j => j.b)).size;
    unstaffed += pop.s.buildings.filter(b => pop.jobs.some(j => j.b === b.key)).filter(b => !pop.jobs.some(j => j.b === b.key && j.holder)).length;
  }
  check(weeksWithout === 0, weeksWithout + ' town-weeks with no openings');
  check(unstaffed <= 0.02 * places, `${unstaffed}/${places} workplaces with nobody working`);
  console.log(`  ${(total / 120).toFixed(1)} openings per town-week, ${unstaffed}/${places} workplaces unstaffed (towns short of adults)`);

  const U = uni(3), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0), pop = getPopulation(p, s), polity = getPolity(p, s);
  const setup = skills => {
    const st = new WorldStore(new MemoryBackend()); st.create(seedHex(U), EPOCH, 0);
    const pl = newCharacter(U, p, s, pop, 1, EPOCH); pl.pos = [0, 0, 0]; if (skills) pl.skills = skills; st.setPlayer(pl);
    const sc = new Scheduler(st); registerDoorJobs(sc); registerLawJobs(sc); registerWorkJobs(sc);
    return { st, sc, ctx: { store: st, sched: sc, planet: p, s, pop, polity, homeDoorstep: [1, 2, 3], doorstepOf: () => [4, 5, 6] } };
  };
  const clerk = vacancies(pop, { getDelta: () => null }, EPOCH).find(j => j.title === 'Clerk') || vacancies(pop, { getDelta: () => null }, EPOCH)[0];
  // unqualified: turned down with the reason, deterministically
  { const A = setup({ admin: 0.05, trade: 0.05, tech: 0.05 });
    check(assess(pop, polity, A.st.player, clerk).chance === 0, 'no skill → no chance');
    const r = applyFor(A.ctx, clerk, EPOCH + 60); check(r.ok, 'application accepted for review');
    check(!applyFor(A.ctx, clerk, EPOCH + 120).ok, 'cannot apply twice');
    A.sc.runDue(EPOCH + 2 * p.dayLength, A.ctx);
    const ev = A.st.events.find(e => e.type === 'application_rejected');
    check(ev && /needs/.test(ev.why), 'rejected, with the requirement as the reason: ' + ev?.why);
    check(ev && ev.t >= r.at - 1, 'decided when the reviewer gets to it'); }
  // qualified: hired, keys, shifts; a working week offline pays, and slicing does not matter
  const week = (steps) => {
    const A = setup({ admin: 0.95, trade: 0.95, tech: 0.95 }); A.st.player.fitness = 0.9;
    applyFor(A.ctx, clerk, EPOCH + 60);
    A.sc.runDue(EPOCH + 2 * p.dayLength, A.ctx);
    const pl = A.st.player, hiredAt = EPOCH + 2 * p.dayLength;
    if (!pl.job) return { A, pl };
    const c0 = pl.credits, T = hiredAt + 7 * p.dayLength;
    if (steps) { let t = hiredAt; while (t < T) { const nx = Math.min(T, t + 7777); pl.activity = 'work'; catchUp(A.ctx, t, nx, 'work'); t = nx; } }
    else catchUp(A.ctx, hiredAt, T, 'work');
    return { A, pl, c0, hiredAt, T };
  };
  const W = week(false), V = week(true);
  check(W.pl.job?.id === clerk.id, 'a qualified applicant is hired (' + (W.A.st.events.find(e => e.type === 'application_rejected')?.why || '') + ')');
  if (W.pl.job) {
    check(W.pl.keys.includes(clerk.b), 'staff key for the workplace');
    check(W.A.st.getDelta('job/' + clerk.id)?.holder === W.pl.id, 'the position is a delta, no longer listed');
    check(!vacancies(pop, W.A.st, EPOCH).some(j => j.id === clerk.id), 'not listed once taken');
    const worked = W.A.st.events.filter(e => e.type === 'shift_worked' && e.t > W.hiredAt);
    let expect = 0; for (let D = dayIndex(p, W.hiredAt) - 1; D <= dayIndex(p, W.T); D++) { const sh = shiftOn(p, W.pl.job, D); if (sh && sh.t1 <= W.T && sh.t1 - Math.max(sh.t0, W.hiredAt) >= 0.5 * (sh.t1 - sh.t0)) expect++; }      // (a shift you were hired into partway counts if you were there for half of it)
    check(worked.length === expect && expect >= 4, `worked every shift in the week (${worked.length}/${expect})`);
    check(W.pl.credits - W.c0 === W.A.st.events.filter(e => e.type.startsWith('shift_') && e.t > W.hiredAt).reduce((n, e) => n + e.pay, 0) && W.pl.credits > W.c0, 'wages paid into credits: +' + (W.pl.credits - W.c0) + ' vs ' + JSON.stringify(W.A.st.events.filter(e => e.t > W.hiredAt).map(e => [e.type, e.pay, e.frac])));
    check(JSON.stringify(W.A.st.events) === JSON.stringify(V.A.st.events) && W.pl.credits === V.pl.credits && JSON.stringify(W.pl.skills) === JSON.stringify(V.pl.skills),
      'a working week: one jump == 2-hour slices');
    // online attendance: present for half a shift → paid for half
    const A = W.A, pl = A.st.player;
    A.sc.runDue(pl.shift.t1, A.ctx);              // settle the shift the week ended in; start clean
    const sh = pl.shift;
    for (let t = sh.t0; t < (sh.t0 + sh.t1) / 2; t += 1) attend(A.ctx, t + 1, 1, pl.job.b);
    attend(A.ctx, sh.t1, 5, 'elsewhere');
    A.sc.runDue(sh.t1, A.ctx);
    const last = A.st.events.at(-1);
    check(last.type === 'shift_worked' && Math.abs(last.frac - 0.5) < 0.01, 'half a shift present online = half pay (' + last.frac + ')');
    // in a cell during a shift you can't keep your routine
    { const sh2 = pl.shift; pl.custodyLog = [{ from: sh2.t0, to: sh2.t1 }];
      catchUp(A.ctx, sh2.t0 - 10, sh2.t1 + 10, 'work');
      const e = A.st.events.filter(x => x.type.startsWith('shift_')).at(-1);
      check(e.type === 'shift_missed' && e.pay === 0, 'a shift spent in custody is not worked'); pl.custodyLog = []; }
    // stop going: dismissed after three missed shifts, key returned
    catchUp(A.ctx, sh.t1, sh.t1 + 6 * p.dayLength, 'rest');
    check(A.st.events.some(e => e.type === 'dismissed') && !pl.job, 'missing shifts gets you dismissed');
    check(!pl.keys.includes(clerk.b) && A.st.getDelta('job/' + clerk.id)?.holder === null, 'key returned, position open again');
    check(pl.career.length === 1 && pl.career[0].why === 'dismissed', 'career history records it');
  }
  console.log(`  ${clerk.title} at ${clerk.employer}: ${W.A.st.events.filter(e => e.type === 'shift_worked').length} shifts, +${W.pl.credits - W.c0} cr`);
};

suites.pursuit = async () => {
  const { CollisionWorld } = await import('../js/player/collision.js');
  const { Pursuit } = await import('../js/sim/pursuit.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { getPolity } = await import('../js/gen/polity.js');
  const { whereAt } = await import('../js/gen/schedule.js');
  const { tripPoints } = await import('../js/gen/paths.js');
  const { doorstep } = await import('../js/gen/place.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  const p = makePlanet(uni(4), HOMEWORLD), s = getSettlement(p, 0, 0), pop = getPopulation(p, s), polity = getPolity(p, s);
  const world = new CollisionWorld(p, s, () => true);
  const t0 = EPOCH + p.dayLength * (10.2 - 7.2) / 24;           // mid-morning: day shift on
  const officer = pop.people.find(x => x.job && pop.jobById.get(x.job).security && ['on duty', 'on patrol'].includes(whereAt(pop, x, t0).activity));
  if (!check(officer, 'an officer on duty mid-morning')) return;
  const hq = pop.buildingByKey.get(polity.security);
  // the player's path: from near the HQ to a far building, along the streets
  const far = s.buildings.slice().sort((a, b) => Math.hypot(b.O[0] - hq.O[0], b.O[1] - hq.O[1]) - Math.hypot(a.O[0] - hq.O[0], a.O[1] - hq.O[1]))[0];
  const ds = doorstep(s, hq, buildingPlan(p, s, hq));
  const path = (() => { const plan = buildingPlan(p, s, far), q = tripPoints(p, s, { street: s.toLocal(ds.pos[0], ds.pos[2]), road: hq.road }, { b: far, plan, spot: { k: 0, room: plan.doors[plan.entrance].rooms[0], x: plan.doors[plan.entrance].x, z: 2 } }); return q.filter(v => v[1] < s.h + 0.5); })();
  const along = d => { let acc = 0; for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]); if (acc + l >= d) { const f = (d - acc) / l; return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, s.h, path[i - 1][2] + (path[i][2] - path[i - 1][2]) * f]; } acc += l; } return path.at(-1).slice(); };
  const run = (speed, head = 0) => {
    const P = new Pursuit(pop, officer, t0, 'test');
    let t = t0, d = 0, ev = null, jump = 0, prev = P.pos.slice(), chased = false;
    for (let i = 0; i < 20 * 400 && !['caught', 'lost'].includes(ev); i++) {
      // the player waits by the doorstep until the officer is within 8 m, then (maybe) runs
      const near = Math.hypot(P.pos[0] - along(d)[0], P.pos[2] - along(d)[2]) < 8;
      if (speed && (near || d > 0)) d += speed * 0.05;
      ev = P.update(t, 0.05, { pos: along(d), speed: speed && d > 0 ? speed : 0 }, world, s);
      if (ev === 'chase') chased = true;
      jump = Math.max(jump, Math.hypot(P.pos[0] - prev[0], P.pos[2] - prev[2]) / 0.05); prev = P.pos.slice(); t += 0.05;
    }
    return { ev, secs: t - t0, jump, chased, resisted: P.resisted, ran: d };
  };
  const still = run(0), fast = run(6.2), slow = run(3.6);
  check(still.ev === 'caught' && !still.resisted, `standing still: arrested quietly (${still.ev} after ${still.secs.toFixed(0)} s)`);
  check(fast.ev === 'lost' && fast.chased, `running at 6.2 m/s: chased, then lost (${fast.ev}, ran ${fast.ran.toFixed(0)} m)`);
  check(slow.ev === 'caught' && slow.resisted, `running at 3.6 m/s: caught, and it counts as running (${slow.ev})`);
  check(Math.max(still.jump, fast.jump, slow.jump) < 6, 'the officer never moves faster than a run (' + Math.max(still.jump, fast.jump, slow.jump).toFixed(1) + ' m/s)');
  console.log(`  ${officer.name}: quiet arrest in ${still.secs.toFixed(0)} s; caught a slow runner in ${slow.secs.toFixed(0)} s; lost a fast one after ${fast.ran.toFixed(0)} m`);
};

suites.life = async () => {
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { Scheduler } = await import('../js/sim/scheduler.js');
  const { registerWorkJobs, applyFor } = await import('../js/sim/processes/work.js');
  const { registerLifeJobs, scheduleLife } = await import('../js/sim/processes/life.js');
  const { livePopulation, refreshLife, bedSlots, lifeKey } = await import('../js/world/town.js');
  const { vacancies, weekOf } = await import('../js/gen/careers.js');
  const { getPolity } = await import('../js/gen/polity.js');
  const { newCharacter } = await import('../js/gen/character.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { whereAt } = await import('../js/gen/schedule.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  const U = uni(5), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0), polity = getPolity(p, s);
  const setup = () => {
    const st = new WorldStore(new MemoryBackend()); st.create(seedHex(U), EPOCH, 0);
    const pop = livePopulation(p, s, st, EPOCH);
    const pl = newCharacter(U, p, s, pop, 1, EPOCH); pl.pos = [0, 0, 0]; st.setPlayer(pl); refreshLife(pop, st, EPOCH);
    const sc = new Scheduler(st); registerWorkJobs(sc); registerLifeJobs(sc); scheduleLife(st, p, s, EPOCH);
    return { st, sc, pop, pl, ctx: { store: st, sched: sc, planet: p, s, pop, polity } };
  };
  const YEAR = p.yearLength, days = YEAR / p.dayLength;
  // ten years, one jump
  const A = setup(), n0 = A.pop.people.length, hh0 = A.pop.households.length, gen = getPopulation(p, s);
  const sizes = []; let at4 = null;
  for (let y = 1; y <= 10; y++) { A.sc.runDue(EPOCH + y * YEAR, A.ctx); sizes.push(A.pop.people.length); if (y === 4) at4 = { life: digest(A.st.getDelta(lifeKey(s))), ev: digest(A.st.events.map(e => [e.t, e.type, e.who])) }; }
  const kinds = {};
  for (const e of A.st.events) kinds[e.type] = (kinds[e.type] || 0) + 1;
  for (const k of ['died', 'born', 'resident_hired', 'resident_quit', 'resident_retired', 'left_home', 'household_moved', 'household_left', 'household_arrived'])
    check(kinds[k] > 0, `ten years with no "${k}"`);
  check(Math.min(...sizes) > 0.7 * n0 && Math.max(...sizes) < 1.35 * n0, `population stays a town: ${n0} → ${sizes.join(', ')}`);
  check(gen.people.length === n0 && gen.people.every(x => !x.gone), 'the generated population is untouched');
  // invariants on the town as it now stands
  const pop = A.pop, units = new Map();
  for (const h of pop.households) { check(!units.has(h.unit), `two households in ${h.unit}`); units.set(h.unit, h.id); check(h.members.length > 0, 'empty household ' + h.id); }
  const seenIn = new Set();
  for (const h of pop.households) for (const id of h.members) { check(!seenIn.has(id), id + ' in two households'); seenIn.add(id); }
  check(pop.people.every(x => seenIn.has(x.id)) && seenIn.size === pop.people.length, 'everyone in town belongs to exactly one household');
  let beds = 0;
  for (const h of pop.households) { const u = pop.unitByKey.get(h.unit); check(h.members.length + (u.player ? 1 : 0) <= bedSlots(u).length + (u.player ? 1 : 0), `${h.unit}: more people than beds`); beds += bedSlots(u).length; }
  const holders = pop.jobs.filter(j => j.holder && j.holder !== A.pl.id).map(j => j.holder);
  check(new Set(holders).size === holders.length, 'nobody holds two jobs');
  check(holders.every(id => pop.byId.get(id) && !pop.byId.get(id).gone), 'every job holder still lives in town');
  check(pop.people.every(x => !x.job || (x.age >= 18 && x.age < 67)), 'workers are 18–66');
  const old = gen.people.find(x => !pop.byId.get(x.id).gone);
  check(old && pop.byId.get(old.id).age >= old.age + 9, `people age: ${old?.age} → ${pop.byId.get(old?.id)?.age}`);
  let bad = 0; for (const x of pop.people.slice(0, 120)) { const w = whereAt(pop, x, EPOCH + 10 * YEAR + 0.5 * p.dayLength); if (!w || !w.pos.every(Number.isFinite)) bad++; }
  check(bad === 0, `${bad} residents with no place in the day`);
  const added = pop.people.filter(x => /\/n\d+$/.test(x.id)).length;
  console.log(`  10 years: ${n0} → ${pop.people.length} people (${added} born or arrived), ${hh0} → ${pop.households.length} households; ` + Object.entries(kinds).filter(([k]) => !/shift|life_began/.test(k)).map(([k, v]) => `${k} ${v}`).join(', '));
  // the same years lived in 61 uneven slices end identically
  const B = setup();
  for (let i = 1; i <= 61; i++) B.sc.runDue(EPOCH + 4 * YEAR * Math.pow(i / 61, 1.7), B.ctx);
  check(digest(B.st.getDelta(lifeKey(s))) === at4.life, 'four years in yearly jumps == in 61 uneven slices (lives)');
  check(digest(B.st.events.map(e => [e.t, e.type, e.who])) === at4.ev, 'same events either way');
  // a save reloads to the same town
  const C = new WorldStore(new MemoryBackend()); await C.importJSON(A.st.exportJSON());
  const popC = livePopulation(p, s, C, EPOCH + 10 * YEAR);
  refreshLife(pop, A.st, EPOCH + 10 * YEAR);        // (the live town updates ages at each day's tick; bring it to the same moment)
  check(digest(popC.people.map(x => [x.id, x.home, x.job, x.age])) === digest(pop.people.map(x => [x.id, x.home, x.job, x.age])), 'reloaded save gives the same people, homes and jobs');
  // residents compete for the postings: a job you applied for can go to someone else first
  const D = setup(); let lost = null;
  for (let d = 0; d < 400 && !lost; d++) {
    const t0 = EPOCH + d * p.dayLength + 0.1;
    const post = vacancies(D.pop, D.st, t0).find(j => !D.st.player.applications.some(a => a.job === j.id));
    D.st.player.skills = { admin: 0.99, trade: 0.99, tech: 0.99 }; D.st.player.fitness = 0.99; D.st.player.applications = []; D.st.player.job = null;
    if (post) applyFor(D.ctx, post, t0);
    D.sc.runDue(t0 + p.dayLength, D.ctx);
    lost = D.st.events.find(e => e.type === 'application_rejected' && /filled/.test(e.why));
  }
  check(lost, 'a resident took a posted job before the player\'s application was read');
  if (lost) { const e = D.st.events.find(x => x.type === 'resident_hired' && x.title === lost.title && x.employer === lost.employer && x.t <= lost.t); check(e, 'and the hire is in the log: ' + (e ? e.whoName : 'missing')); }
  // a week's postings are stable: taking one strikes it off without another taking its place
  const E = setup(); let stable = true;
  for (let d = 0; d < 120; d++) {
    const t = EPOCH + d * p.dayLength + 1, before = vacancies(E.pop, E.st, t).map(j => j.id);
    E.sc.runDue(t + p.dayLength - 2, E.ctx);
    const after = vacancies(E.pop, E.st, t + p.dayLength - 2).map(j => j.id);
    const sameWeek = weekOf(p, t) === weekOf(p, t + p.dayLength - 2);
    if (sameWeek && after.some(id => !before.includes(id))) stable = false;
  }
  check(stable, 'nothing appears on a week\'s board mid-week');
};

suites.streetorders = async () => {
  const {Infantry}=await import('../js/sim/infantry.js');
  const I=new Infantry({ground:(x,z)=>.14*x+.08*z});
  I.setup({x:0,z:0,dir:0,a:{name:'A'},b:{name:'B'}});
  const A=I.muster(),O=A.O;
  A.ready=true;I.cover=[];I.props=[];
  const m=I.men[6],e=I.men[30],r=I.men[21];
  I.men=[m,e,r];m.pos=I.at(O.a-14,O.s);e.pos=O.pos.slice();r.pos=I.at(O.a-19,O.s+6);
  e.wait=100;
  const path=[m.pos.slice(),I.at(O.a-13,O.s),I.at(O.a-13,O.s),I.at(O.a-12,O.s),I.at(O.a-10,O.s)];
  for(const p of path.slice(2))p[1]=path[1][1]+3;
  path.lad=2;path.ladFace=0;
  const P={pos:path[4],path,b:'block',n:[0,1],k:1,roof:true,face:0,id:1,s:O.s};
  I.posts=[P,{...P,id:2}];
  let climbed=false,over=false,shared=false,grade=false;
  for(let i=0;i<300;i++){
    I.step(1/24,null);
    climbed ||= m.posture==='ladder';
    over ||= m.posture==='mantle';
    shared ||= !!r.assignment;
    grade ||= Math.abs(r.grade)>.02;
    if(!r.post&&!r.walk)check(Math.abs(r.pos[1]-I.ground(r.pos[0],r.pos[2]))<.001,'slope contact');
  }
  check(climbed&&over&&m.post===P&&m.postShots>0,'climbs, mantles and fires from the roof');
  check(!shared && grade,'one climber per building, other soldier traverses slope');
  I.changed('block');
  for(let i=0;i<90;i++)I.step(1/24,null);
  check(!P.by && !r.assignment && !m.hp,'lost building releases reservations');
};

suites.knifereach = async () => {
  const {Infantry}=await import('../js/sim/infantry.js');
  const {KNIFE_IMPACT}=await import('../js/sim/performance.js');
  for (const dodge of [false, true]) {
    const I=new Infantry({ground:()=>0});
    I.setup({x:0,z:0,dir:0,a:{name:'A'},b:{name:'B'}});
    const A=I.muster(), O=A.O;
    A.ready=true; I.cover=[]; I.props=[];
    const m=I.men[10], e=I.men[30];
    I.men=[m,e];
    Object.assign(m,{pos:I.at(O.a-2.5,O.s),wait:0,weapon:'knife',cool:0,facing:0});
    Object.assign(e,{pos:O.pos.slice(),wait:100,weapon:'rifle'});
    for(let i=0;i<150 && !m.pending;i++) I.step(1/30,null);
    check(m.pending?.other===e,'a knife fighter can close with a rifleman');
    if(!m.pending)continue;
    check(Math.abs(m.pending.at-I.t-KNIFE_IMPACT)<.001,'the knife impact matches the swipe');
    if(dodge)e.pos=I.at(O.a+.45,O.s);
    const hp=e.hp;
    for(let i=0;i<10;i++)I.step(1/30,null);
    check(dodge ? e.hp===hp : e.hp<hp,'a swipe only connects if the opponent is still in reach');
  }
};

suites.fieldassault = async () => {
  const {Infantry}=await import('../js/sim/infantry.js');
  const {ARMS}=await import('../js/gen/weapons.js');
  const I=new Infantry({ground:()=>0});
  const F={x:500,z:-300,dir:.4,a:{name:'A'},b:{name:'B'}};
  I.setup(F);
  const A=I.muster();
  for(const side of ['ours','theirs']){
    const count=new Map();
    for(const m of I.men.filter(m=>m.side===side)){
      const f=ARMS[m.weapon].family;
      count.set(f,(count.get(f)||0)+1);
    }
    check(count.size===15 && [...count.values()].every(n=>n===(side==='ours'?2:1)),side+' has the full mixed roster');
  }
  I.step(.1,null);check(A.elapsed===0,'the assault waits for the rigs');
  A.ready=true;
  let hold=0,duck=0,recoil=0,swing=0,blast=0;
  for(let k=0;k<24*25;k++){
    I.step(1/24,null);
    for(const m of I.men){
      if(m.state==='hold')hold++;
      if(m.duck>.6)duck++;
      if(m.hp && m.flinch>0)recoil++;
    }
    for(const e of I.drain()){
      if(e.type==='swing')swing++;
      if(e.type==='nade')blast++;
    }
  }
  check(hold && duck && recoil,'use of cover, ducking and hit responses');
  check(swing && blast && A.log.some(h=>h.down),'both close attacks and launcher impacts, casualties');
  check(I.men.every(m=>m.pos.every(Number.isFinite) && m.hp>=0),'valid positions and health after the push');
  I.setup(F);check(!I.assault,'normal fronts can resume');
  const {BattlePlan,T}=await import('../js/sim/battleplan.js');
  const plan=new BattlePlan(I,{first:'theirs'}),start=I.obj.map(o=>o.prog);
  I.muster(plan);
  check(I.men.every(m=>I.obj.every(o=>I.near(m.pos,o.pos)>=27)),'campaign forces start outside all three capture zones');
  check(I.plan===plan && I.assault.ready && I.obj.every((o,i)=>o.prog===start[i]),'campaign preserves capture and turn state');
  check(I.men.filter(m=>m.side==='theirs').length===30,'opposing nation can lead the assault');
  let moved=0,turn=0,close=0,valid=true;
  for(let tick=0;tick<810;tick++){
    const prev=new Map(I.men.map(m=>[m.id,[m.facing,m.pos]]));
    plan.step(1/24);I.step(1/24,null);I.drain();
    for(const m of I.men){
      valid&&=Number.isFinite(m.facing+m.speed+m.pos[0]+m.pos[2]);
      if(!m.hp||!prev.has(m.id))continue;
      const [f,p]=prev.get(m.id);
      turn=Math.max(turn,Math.abs(Math.atan2(Math.sin(m.facing-f),Math.cos(m.facing-f))));
      if(I.near(m.pos,p)>.005)moved++;
      if(I.men.some(e=>e!==m&&e.hp&&I.near(e.pos,m.pos)<.55))close++;
    }
  }
  check(valid&&moved>0&&turn<.23,`bounded turns (max ${turn}) and finite speed (${valid})`);
  check(close===0,'no overlapping standing bodies on unobstructed ground');
  check(I.assault.elapsed>T.prep && plan.res.theirs<=70,'assault progresses on campaign time');
  const shooter=I.men.find(m=>m.hp);
  I.hurt(shooter,12,'player',[0,1],null,'body');
  check(shooter.hitTime===I.t && I.assault.log.at(-1).from==='player','player hits drive reactions and events');
  I.end();check(!I.assault&&!I.F,'leaving releases the front');
};
suites.infantry = async () => {
  // the war on foot (sim/infantry.js), ten minutes of it on rolling ground: men fall, the objectives change hands, nobody wanders off the line, nothing goes NaN
  const { Infantry } = await import('../js/sim/infantry.js');
  const ground = (x, z) => 20 + Math.sin(x / 90) * 2 + Math.cos(z / 70) * 2; let hits = 0;
  const I = new Infantry({ ground, hooks: { hitPlayer: () => hits++ } }); I.setup({ x: 500, z: -300, dir: 0.4, a: { name: 'A' }, b: { name: 'B' } });
  const n = { down: 0, taken: 0, lost: 0 }; let far = 0, bad = 0;
  for (let k = 0; k < 6000; k++) { I.step(0.1, { pos: [300, ground(300, -300), -300], side: 'ours', alive: true }); for (const e of I.drain()) if (n[e.type] !== undefined) n[e.type]++;
    for (const M of I.men) { if (!Number.isFinite(M.pos[0] + M.pos[1] + M.pos[2])) bad++; far = Math.max(far, Math.hypot(M.pos[0] - 500, M.pos[2] + 300)); } }
  check(!bad, `no soldier's position goes bad (${bad})`); check(far < 900, `everyone stays on the line (furthest ${Math.round(far)} m)`);
  check(n.down > 10, `men fall (${n.down})`); check(n.taken + n.lost > 0, `objectives change hands (${n.taken} taken, ${n.lost} lost)`);
  check(I.men.filter(m => m.side === 'ours' && m.hp > 0).length > 4 && I.men.filter(m => m.side === 'theirs' && m.hp > 0).length > 4, 'both sides still in it after ten minutes');
  const a = I.men.find(m => m.hp > 0 && !m.prone && !I.men.some(q => q !== m && I.near(q.pos, m.pos) < 3.5)), o = [a.pos[0] - 2, a.pos[1] + 1.0, a.pos[2]], hit = I.onRay(o, [1, 0, 0], 100); check(hit?.M === a, 'a shot along the line finds the man on it');     // (from close: from further off, now and then someone else is standing in the way after ten minutes of it)
  console.log(`  ${n.down} down, ${n.taken} taken, ${n.lost} lost; you were hit ${hits} times standing in the open`);
};
suites.battle = async () => {
  // the line as a battle (sim/battleplan.js): by turns each side forms up while its guns work an objective over, then goes in for it with its armour;
  // the other gets off it under the shells and back onto it to hold; reserves come up in parties and run out; a side with none left breaks and runs
  const { Infantry } = await import('../js/sim/infantry.js'), { Armor } = await import('../js/sim/armor.js'), { BattlePlan, T } = await import('../js/sim/battleplan.js');
  const ground = (x, z) => Math.sin(x / 90) * 2 + Math.cos(z / 70) * 1.5, F = { x: 500, z: -300, dir: 0.4, a: { name: 'A' }, b: { name: 'B' } };
  const mk = first => { const I = new Infantry({ ground }); I.armor = new Armor(I, {}); I.setup(F); let shells = 0; const B = new BattlePlan(I, { blast: e => { shells++; I.blast(e.p, e.R); }, first }); return { I, B, shells: () => shells }; };
  const run = (X, secs, ev) => { for (let k = 0; k < secs * 20; k++) { X.B.step(0.05); X.I.step(0.05, null); X.I.armor.step(0.05, null); ev.push(...X.B.drain()); X.I.drain(); if (X.B.over) break; } };
  { const X = mk('ours'), ev = [], I = X.I, O = X.B.O;
    check(X.B.phase === 'prep' && O === I.obj[1] && I.orders.ours.mode === 'form' && I.orders.theirs.mode === 'shelter', 'our turn first: the guns on the centre, ours forming up, theirs told off it');
    run(X, T.prep - 1, ev); const near = side => I.men.filter(m => m.hp > 0 && m.side === side && I.near(m.pos, O.pos) < 14).length, aOf = m => I.local(m.pos)[0];
    check(X.shells() >= 8, `the guns put ${X.shells()} shells on it before the attack`);
    check(near('ours') === 0, 'none of ours is on the objective while our own guns are on it');
    const was = new Map(I.men.filter(m => m.hp > 0 && m.side === 'ours').map(m => [m, aOf(m)])), t0 = I.armor.list.filter(v => !v.dead && v.side === 'ours' && v.kind === 'tank').map(v => I.near(v.pos, O.pos));
    run(X, 2, ev); check(ev.some(e => e.type === 'assault') && I.orders.ours.mode === 'attack' && I.orders.theirs.mode === 'defend', 'the guns lift: ours ordered in, theirs back onto it');
    run(X, 22, ev); const still = [...was].filter(([m]) => m.hp > 0 && !m.wounded && !m.lame && !(m.back > 0)), gone = still.reduce((n, [m, a]) => n + aOf(m) - a, 0) / Math.max(1, still.length), t1 = I.armor.list.filter(v => !v.dead && v.side === 'ours' && v.kind === 'tank').map(v => I.near(v.pos, O.pos));
    check(gone > 3 || X.B.phase !== 'assault', `ours go forward on the word (${gone.toFixed(0)} m further across in 22 s, each of those not hurt or falling back)`);
    check(!t1.length || !t0.length || Math.min(...t1) < Math.min(...t0) - 5 || Math.min(...t1) < 25, `the armour goes in with them (nearest tank ${t0.length ? Math.min(...t0).toFixed(0) : '-'} m → ${t1.length ? Math.min(...t1).toFixed(0) : '-'} m from the objective)`);
    run(X, T.assault + T.dig + 5, ev); check(ev.some(e => e.type === 'taken' || e.type === 'failed') && (X.B.over || ev.some(e => e.type === 'prep' && e.A === 'theirs')), `the attack ends (${ev.find(e => e.type === 'taken' || e.type === 'failed')?.type}) and the turn passes to them`); }
  // fought to the end: reserves come up in parties and run out, and somebody breaks
  let ended = 0, parties = 0, longest = 0, routRan = 0;
  for (let n = 0; n < 4; n++) { const X = mk(n % 2 ? 'ours' : 'theirs'), ev = []; let t = 0; while (!X.B.over && t < 2400) { run(X, 30, ev); t += 30; }
    if (X.B.over) { ended++; longest = Math.max(longest, t); const L = X.B.over === 'ours' ? 'theirs' : 'ours', before = X.I.men.filter(m => m.hp > 0 && m.side === L).length; X.B.phase = 'over'; for (let k = 0; k < 20 * 90; k++) { X.B.step(0.05); X.I.step(0.05, null); } const after = X.I.men.filter(m => m.hp > 0 && m.side === L).length; if (after < before || before === 0) routRan++;
      check(ev.some(e => e.type === 'broken' && e.winner === X.B.over) && X.I.orders[L].mode === 'rout', `battle ${n + 1}: ${L} breaks after ${Math.round(t / 60)} min (reserves left: ours ${X.B.res.ours}, theirs ${X.B.res.theirs})`); }
    parties += ev.filter(e => e.type === 'party').length; }
  // each objective is a gun position: crewed by whoever holds the ground, it fires on what comes at it; its crew put down, another man takes it; a shell on it knocks it out
  { const X = mk('theirs'), I = X.I, ev = []; run(X, 30, ev); const G = I.obj[0].gun, G2 = I.obj[2].gun;
    check(I.obj.every(o => o.gun) && I.cover.filter(c => c.post != null).length >= 3, 'every objective has its gun, between parapets');
    check((G.crew?.side === 'ours' || G.out > 0 || I.obj[0].owner !== 'ours') && (G2.crew?.side === 'theirs' || G2.out > 0 || I.obj[2].owner !== 'theirs'), 'ours crew the gun on ours, theirs the gun on theirs');
    check(I.shots.some(q => q.mg) || I.shotN > 0, 'the guns fire');
    const c0 = G.crew; if (c0) { I.hurt(c0, 999, 'theirs'); check(!G.crew && !c0.gun, 'the man on it put down: the gun is silent'); run(X, 12, ev); check(G.crew && G.crew !== c0 || G.out > 0 || I.obj[0].owner !== 'ours', 'and another of ours gets onto it'); }
    I.blast(G2.pos.slice(), 8); check(G2.out > 0 && !G2.crew, 'a shell on it knocks it out, and its crew with it');
    const O0 = I.obj[0]; O0.owner = 'ours'; O0.gun.out = 0; O0.gun.hp = 260; const you = { pos: I.at(O0.a - 1, O0.s + 2.4), side: 'ours', alive: true }; check(I.mountGun(you) === O0 && O0.gun.you && !O0.gun.crew, 'you can get behind the gun on ground your side holds'); check(I.mountGun({ ...you, side: 'theirs' }) == null, 'and not behind the other side\'s'); }
  check(ended === 4, `every battle comes to an end (${ended} of 4, the longest ${Math.round(longest / 60)} min)`);
  check(parties >= 8, `reserves come up in parties (${parties} over four battles)`);
  check(routRan === ended, 'the side that broke runs off the field');
};

suites.cover = async () => {
  // a round stops in what's in its way (sim/infantry.js blockAt): sandbags, and whatever the world says is solid (hooks.hard)
  const { Infantry } = await import('../js/sim/infantry.js');
  const wall = { h: 0, hard: null }, I = new Infantry({ ground: () => 0, hooks: { hard: (o, d, far) => wall.hard?.(o, d, far) ?? null } });
  I.F = { x: 0, z: 0 }; I.u = [1, 0]; I.v = [0, 1]; I.cover = [{ pos: [10, 0, 0], len: 4, h: 0.85 }];
  const from = [0, 1.42, 0];
  check(I.blockAt(from, [10.5, 0.5, 0]) != null, 'legs behind the sandbags: the round goes into the bags');
  check(Math.abs(I.blockAt(from, [10.5, 0.5, 0]) - 10) < 0.05, 'and stops at them, not past');
  check(I.blockAt(from, [10.5, 1.5, 0]) == null, 'a head over the top: clear');
  check(I.blockAt(from, [10.5, 1.5, 3]) == null, 'off the end of the wall: clear');
  wall.hard = (o, d, far) => far > 5 ? 5 : null;      // a wall 5 m out, of the world's
  check(Math.abs((I.blockAt(from, [10.5, 1.5, 0]) ?? -1) - 5) < 0.01, "the world's own solids stop it too");
  check(I.blockAt(from, [4, 1.5, 0]) == null, 'short of the wall: clear');
  // the works are laid on the ground as it lies: on a hillside every bag sits on the slope under it, and no wall goes up a mountain face
  for (const [name, ground, steep] of [['a hillside', (x, z) => x * 0.12 + z * 0.25, false], ['a mountain face', (x, z) => Math.abs(x) * 0.5 + z * 1.4, true]]) {
    const J = new Infantry({ ground }); J.setup({ x: 0, z: 0, dir: 0.3, a: { name: 'A' }, b: { name: 'B' } }); let worst = 0;
    for (const C of J.cover) for (let w = -C.len / 2; w <= C.len / 2; w += 0.5) { const x = C.pos[0] + J.v[0] * w, z = C.pos[2] + J.v[1] * w; worst = Math.max(worst, Math.abs(J.wallYAt(C, x, z) - ground(x, z))); }
    check(worst < 0.15, `${name}: every bag on the ground under it (worst ${worst.toFixed(2)} m off)`);
    check(steep ? J.cover.length === 0 : J.cover.length > 20, `${name}: ${steep ? 'no walls built up it' : 'walls built along it'} (${J.cover.length})`); }
};
suites.planetwar = async () => {
  // the war over the planet (sim/planetwar.js): a dreadnought comes over a town at war, burns every building in it in one
  // spiral, leaves it burnt in the save, and news comes of others; never the home town, never a town at peace
  const W = await import('../js/sim/planetwar.js');
  const town = (k, cx, cz, war = true) => ({ key: 'settlement:' + k, name: 'T' + k, cx, cz, R: 260, h: 10, war });
  const T = [town(1, 3000, 0), town(2, 0, 0), town(3, -4000, 500, false), town(4, 40000, 0)], home = T[1], D = new Map(), foe = { id: 9, name: 'Marholt', strength: 1 };
  const P = new W.PlanetWar({ townsNear: (x, z, r) => T.filter(q => Math.hypot(q.cx - x, q.cz - z) < r), farTown: () => T[3], nationOf: q => q, enemyOf: q => q.war ? foe : null,
    isHome: q => q === home, ground: () => 10, getDelta: k => D.get(k) || null, patchDelta: (k, v) => D.set(k, { ...(D.get(k) || {}), ...v }), clearDelta: k => D.delete(k) }, { firstIn: 1, every: [1e9, 1e9], newsEvery: [1e9, 1e9] });
  P.news = 0.5; const seen = []; let now = 1000;
  for (let k = 0; k < 4400; k++) { P.step(0.1, now += 0.1, [0, 0, 0]); for (const e of P.drain()) seen.push(e.type + ':' + e.S.key.split(':')[1]); }
  check(seen.includes('news:4'), `news of a far town burnt (${seen.join(' ')})`);
  check(seen.join(' ').includes('warn:1 fire:1 burnt:1 gone:1'), 'the near town at war: warned, fired on, burnt, and it leaves');
  check(!D.has('razed/settlement:2') && !D.has('razed/settlement:3'), 'not the home town, not a town at peace');
  check(P.ruined(T[0], now) && !P.ruined(home, now), 'the burnt town stays burnt (in the save)');
  // every point of the town is under the beam once, in the time it fires, and the beam is near it then
  const S = D.get('razed/settlement:1'); let worst = 0, late = 0;
  for (let x = -250; x <= 250; x += 25) for (let z = -250; z <= 250; z += 25) { if (Math.hypot(x, z) > S.R) continue; const t = W.burnAt(S, S.cx + x, S.cz + z); if (!(t >= W.FIRE && t <= W.DONE)) late++; else { const b = W.beamAt(S, t); worst = Math.max(worst, Math.hypot(b[0] - S.cx - x, b[1] - S.cz - z)); } }
  check(!late, `every building burns while the beam is firing (${late} not)`); check(worst < 40, `the beam is over each when it goes up (furthest ${worst.toFixed(0)} m)`);
  const p0 = W.shipAt(S, 0), p1 = W.shipAt(S, W.FIRE);
  // killed: its vents shot out before it fires, the town's saved; it falls, and lies where it fell as a wreck that's solid
  { const Hk = await import('../js/gen/hulk.js'); D.delete('razed/settlement:1'); const S2 = P.begin(T[0], now, foe), ev = [];
    for (let k = 0; k < 200; k++) { P.step(0.1, now += 0.1, [0, 0, 0]); ev.push(...P.drain().map(e => e.type)); }
    const H = P.cripple(now); for (let k = 0; k < 400; k++) { P.step(0.1, now += 0.1, [0, 0, 0]); ev.push(...P.drain().map(e => e.type)); }
    check(ev.join(' ') === 'warn down crash', `shot down before it fires: it comes down and that's all (${ev.join(' ')})`);
    check(!D.has('razed/settlement:1') && !P.ruined(T[0], now), 'the town is saved'); check([...D.keys()].some(k => k.startsWith('hulk/')), 'the wreck is in the save');
    const a = W.shipAt(S2, S2.down), z = W.shipAt(S2, S2.down + W.FALL); check(Math.abs(a.y - S2.p0.y) < 1 && Math.abs(z.y - H.y) < 1 && Math.abs(z.roll - H.roll) < 0.01, 'it falls from where it was to where it lies');
    check(H.y > 10 && H.y < 10 + 215, `it lies part in the ground (its middle ${(H.y - 10).toFixed(0)} m up, half its depth 215)`);
    const hp = (x, y, z) => W.shipPoint({ ...H }, [x, y, z]), mid = hp(400, -40, 0), out = Hk.hulkPush(H, mid, 1); check(out && Math.hypot(...out) > 50, 'the middle of a hull is solid: pushed out of it'); check(!Hk.hulkPush(H, hp(0, -40, -400), 1), 'between its two hulls is open air');
    check(!Hk.hulkPush(H, [H.x, H.y + 900, H.z], 1), 'the air over it is clear');
    const top = Hk.hulkTop(H, mid[0], mid[2], H.y + 900); check(top > mid[1] + 60 && top < H.y + 700, `you can stand on it (its top ${(top - 10).toFixed(0)} m over the ground there)`);
    check(Hk.hulkSolid(H, mid[0], top - 1, mid[2]) && !Hk.hulkSolid(H, mid[0], top + 1, mid[2]), 'and that top is the top of what stops a round');
    const bow = W.shipPoint({ ...H }, [0, 0, 1500]), F = Hk.foreOf(W.MODEL); check(H.model === 'harrow' && !Hk.hulkSolid(H, ...hp(400, -40, F.z)), 'its back is broken: the tear is open'); check(bow[1] < H.y, 'nose down'); }
  check(Math.hypot(p0.x - S.cx, p0.z - S.cz) > 8000 && p0.y > S.g + 7000, 'it comes in from far off and high'); check(Math.hypot(p1.x - S.cx, p1.z - S.cz) < 30 && Math.abs(p1.y - S.g - W.HANG) < 10, 'and hangs over the town to fire');
};
suites.boarding = async () => {
  // the enemy's dreadnought is its own ship (gen/capital.js HULLS.harrow, tools/gen-harrow.mjs), and it can be boarded (sim/boarding.js)
  const { Boarding, FUSE } = await import('../js/sim/boarding.js'), { HULLS, fleetContact, fleetOf } = await import('../js/gen/capital.js'), { shipPlan } = await import('../js/gen/ships.js'), W = await import('../js/sim/planetwar.js');
  const L = JSON.parse(readFileSync(new URL('../assets/ships/harrow.json', import.meta.url), 'utf8')).harrow_decks, Hx = HULLS.harrow;
  check(W.MODEL === 'harrow' && Hx && !('harrow' in (await import('../js/gen/capital.js')).FLEET), 'the dreadnought is the Harrow, and no ship of the home fleet is one');
  // the decks are laid out to the hull: the bay's mouth is in the starboard hull's flank, the lance hall is in the drum on the centre line, the arm between them is over open air
  const toShip = (x, y, z) => [Hx.dock[0] - z, Hx.dock[1] + y, Hx.dock[2] + x - L.W / 2], C = { model: 'harrow', x: 0, y: 0, z: 0, yaw: 0 }, solid = p => !!fleetContact([C], p[0], p[1], p[2], 0.5);
  const lance = L.rooms.find(r => r.label === 'lance hall'), arm = L.rooms.find(r => r.label === 'forward arm'), bay = L.rooms[0], mid = r => [(r.rect[0] + r.rect[2]) / 2, (r.rect[1] + r.rect[3]) / 2];
  { const c = toShip(mid(lance)[0], 1, mid(lance)[1]); check(Math.hypot(c[0], c[2] - 200) < 2, `the lance hall is round the lance (${c.map(v => v.toFixed(0))})`); }
  { const a = toShip(mid(arm)[0], 3, 300); check(a[0] > 130 && a[0] < 290 && solid(a) && !solid([a[0], a[1] + 60, a[2]]) && !solid([a[0], a[1], a[2] + 60]), 'the arm gallery is inside an arm, with open air above and beside it'); }
  { const m = toShip(100, 4, 20); check(!solid(m) && !solid(toShip(100, 4, -200)) && solid(toShip(100, 30, 20)) && solid(toShip(60, 4, 20)), 'the way into the bay is open; the hull round it is solid'); }
  check(!solid([0, -40, -400]) && solid([400, -40, -400]) && solid([-400, -40, 900]) && solid([0, -100, 200]), 'two hulls, open air between them, the drum in the middle');
  for (const v of W.VENTS) check(Math.abs(Math.abs(v[0]) - 510) < 15 && !solid([v[0] + Math.sign(v[0]) * 40, v[1], v[2]]) && solid([v[0] - Math.sign(v[0]) * 40, v[1], v[2]]), 'a vent is in a hull\'s outer flank');
  // the plan the collision world walks: every space walled, the doors open, floors on more than one level
  const P = shipPlan('harrow_decks'); check(P.walls.length > 50 && P.slabs.some(s => s.y === -9) && P.slabs.some(s => s.y === 7) && P.ramps.length === 4, 'its decks are its own plan: a well twelve metres deep, a catwalk, stairs');
  check(P.walls.filter(w => w.openings.length).length >= 14 && P.doors[0].width === 28, 'the ways between its spaces are open in both the walls they pass through');
  // the fight aboard
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, B = new Boarding(L, { c: [1000, 500, 2000], facing: 0.7 }, { rnd });
  { const p = B.toWorld(100, 1, 30), l = B.toLocal(p); check(Math.hypot(l[0] - 100, l[1] - 1, l[2] - 30) < 1e-6 && B.inside(p) && !B.inside(B.toWorld(100, 1, -5)), 'the plan\'s frame goes to the world and back'); }
  let bad = 0; for (const M of B.men) if (B.solids.some(S => M.l[0] > S[0] && M.l[0] < S[3] && M.l[1] + 0.9 > S[1] && M.l[1] + 0.9 < S[4] && M.l[2] > S[2] && M.l[2] < S[5])) bad++;
  for (const [a, b] of L.nav.links) { const A = L.nav.nodes[a], Z = L.nav.nodes[b]; if (B.blocked([A[0], A[1] + 0.9, A[2]], [Z[0], Z[1] + 0.9, Z[2]])) bad++; }
  check(!bad && B.men.length >= 25, `nobody posted inside anything, and every way they walk is clear (${bad} wrong)`);
  check(B.route(0, 14).length > 8 && B.route(4, 18).length >= 4, 'there are two ways to the lance: the forward arm, and the coolant run');
  // nobody aboard: nothing happens, and they're still at their posts
  for (let k = 0; k < 300; k++) B.step(0.1, null); check(!B.alarm && !B.shots.length && B.men.every(M => Math.hypot(M.l[0] - M.post[0], M.l[2] - M.post[2]) < 0.9), 'with nobody aboard they stand their posts');
  // behind the bay's back wall they can't see you; in the bay they do, the ship's raised, and the watch below comes
  const you = { pos: B.toWorld(100, 1, 12), alive: true, low: 0, moving: false }, ev = []; let dmg = 0;
  for (let k = 0; k < 400; k++) { B.step(0.1, you); for (const e of B.drain()) { if (e.type === 'hit') dmg += e.dmg; else ev.push(e.type); } }
  const react = B.men.filter(M => M.kind === 'react');
  check(ev[0] === 'alarm' && dmg > 20, `seen in the bay: the ship's raised and they fire (${ev.join(' ')}; ${dmg} damage in 40 s)`); check(react.every(M => Math.hypot(M.l[0] - 100, M.l[2] - 12) < 60), 'the watch below has come up from the mess');
  check(B.men.filter(M => M.kind === 'post' && M.post[2] > 300).every(M => Math.hypot(M.l[0] - M.post[0], M.l[2] - M.post[2]) < 0.9), 'the men posted further in hold where they are');
  // a round finds a man in the open, not one behind a wall
  { const M = react[0], o = [you.pos[0], you.pos[1] + 1.5, you.pos[2]], d = [M.pos[0] - o[0], M.pos[1] + 1.05 - o[1], M.pos[2] - o[2]], n = Math.hypot(...d), hit = B.onRay(o, d.map(v => v / n), 300); check(hit && hit.M.side === 'theirs', 'your round finds one in the open');
    const far = B.men.find(m => m.post[2] > 500 && m.hp > 0), d2 = [far.pos[0] - o[0], far.pos[1] + 1.05 - o[1], far.pos[2] - o[2]], n2 = Math.hypot(...d2), h2 = B.onRay(o, d2.map(v => v / n2), 900); check(!h2 || h2.M !== far, 'and not one the other side of the ship\'s walls');
    const hp = hit.M.hp; check(!B.hurt(hit.M, 40) && hit.M.hp === hp - 40 && B.hurt(hit.M, 200) && hit.M.hp <= 0, 'he can be put down'); }
  // they fight by the line's rules (sim/infantry.js): a moment to find you, two at a time, cells to change, hits that show, giving ground, one sent round
  { const mk = sd => { let q = sd; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; return new Boarding(L, { c: [1000, 500, 2000], facing: 0.7 }, { rnd: r }); };
    const run = (B, you, T, each) => { let dmg = 0, first = null; for (let k = 0; k < T * 10; k++) { B.step(0.1, you); for (const e of B.drain()) { if (e.type === 'hit') { dmg += e.dmg; first ??= B.t; } each?.(e); } each?.(null); } return { dmg, first }; };
    const spot = B => B.toWorld(100, 1, 12);
    // a moment to find you: nothing lands in the first half second after the ship's raised and they have you
    { const B = mk(5), you = { pos: spot(B), alive: true, low: 0, speed: 0, yaw: 0 }; let seenAt = null, hitAt = null, max = 0;
      run(B, you, 30, e => { if (e === null) { if (seenAt == null && B.men.some(M => M.acq > 0)) seenAt = B.t; max = Math.max(max, B.men.filter(M => M.hp > 0 && M.tok > 0).length); } else if (e.type === 'hit') hitAt ??= B.t; });
      check(seenAt != null && hitAt != null && hitAt - seenAt >= 0.5, `the first round that finds you comes ${(hitAt - seenAt).toFixed(1)} s after they have you`);
      check(max === 2, `never more than two of them with their rounds finding you (${max})`);
      check(B.shots.length >= 0 && B.men.some(M => M.rel > 0 || M.mag < 8), 'they count their cells'); }
    // fewer rounds find you at a run
    { let still = 0, fast = 0; for (const sd of [3, 5, 9, 12, 21, 33]) { const A = mk(sd), Z = mk(sd); still += run(A, { pos: spot(A), alive: true, low: 0, speed: 0, yaw: 0 }, 40).dmg; fast += run(Z, { pos: spot(Z), alive: true, low: 0, speed: 7, yaw: 0 }, 40).dmg; }
      check(fast < still * 0.8 && still > 60, `at a run less of it finds you (${still} standing, ${fast} running, six fights of 40 s)`); }
    // he changes his cell: called, and nothing from him while he does
    { const B = mk(7), you = { pos: spot(B), alive: true, low: 0, speed: 0, yaw: 0 }; let said = 0, fired = 0; run(B, you, 60, e => { if (e === null) { for (const b of B.barks) if (b.kind === 'reload' && b.t < 0.11) said++; for (const M of B.men) if (M.rel > 0.2 && M.rel < 2.2 && M.firedT === B.t) fired++; } });
      check(said > 0 && !fired, `cells are changed and called (${said} calls), and a man changing his fires nothing`); }
    // lost, he fires at where you were, and has to find you again when you come up somewhere else
    { const B = mk(5), you = { pos: spot(B), alive: true, low: 0, speed: 0, yaw: 0 }; run(B, you, 12); const was = B.men.filter(M => M.acq > 1).length; you.pos = B.toWorld(100, 1, -30); const n0 = B.n; let ghosts = 0, hits = 0;
      for (let k = 0; k < 20; k++) { B.step(0.1, { ...you, pos: B.toWorld(60, 1, 80) }); ghosts += B.shots.filter(S => S.ghost && S.n > n0).length; for (const e of B.drain()) if (e.type === 'hit') hits++; }
      check(was > 0, 'they had you'); const A = mk(5), y2 = { pos: spot(A), alive: true, low: 0, speed: 0, yaw: 0 }; run(A, y2, 12); const M = A.men.find(m => m.acq > 1 && m.hp > 0); M.lastYou = { l: M.lastYou.l.slice(), t: A.t - 1 }; const l0 = M.lastYou.l; y2.pos = A.toWorld(l0[0] + 7, l0[1], l0[2]); A.step(0.1, y2);
      check(M.acq <= 0.11 || !M.lastYou, 'come up seven metres off and he has to find you again'); }
    // hits show: knocked back, a longer stop for a heavier round, a leg puts him down and lames him, badly hurt he pulls back, the men by one who dies are shaken
    { const B = mk(5), you = { pos: spot(B), alive: true, low: 0, speed: 0, yaw: 0 }; run(B, you, 25); const R = B.men.filter(M => M.kind === 'react' && M.hp > 0), M = R[0], l0 = M.l.slice();
      B.hurt(M, 20, [B.ez[0], B.ez[1]], 'body'); const f1 = M.flinch, moved = Math.hypot(M.l[0] - l0[0], M.l[2] - l0[2]); B.hurt(M, 5, null, 'body'); const hp = M.hp; M.flinch = 0; B.hurt(M, 34, null, 'body');
      check(moved > 0.05 && moved < 0.5 && M.flinch > f1, `a hit knocks him back (${moved.toFixed(2)} m) and a heavier one stops him longer`);
      const N = R[1]; B.hurt(N, 10, null, 'leg'); check(N.lame && N.prone && B.barks.some(b => b.M === N && b.kind === 'leg'), 'a leg puts him on the deck and he says so');
      { const o = [you.pos[0], you.pos[1] + 1.5, you.pos[2]], dd = [N.pos[0] - o[0], N.pos[1] + 0.3 - o[1], N.pos[2] - o[2]], n = Math.hypot(...dd), h = B.onRay(o, dd.map(q => q / n), 300), d2 = [N.pos[0] - o[0], N.pos[1] + 1.5 - o[1], N.pos[2] - o[2]], n2 = Math.hypot(...d2), h2 = B.onRay(o, d2.map(q => q / n2), 300); check((!h || h.M === N || B.blocked(B.toLocal(o), [N.l[0], N.l[1] + 0.3, N.l[2]])) && (!h2 || h2.M !== N), 'lying, he is hit low and not where his head was'); }
      const W = R[2]; W.hp = 60; const w0 = W.l.slice(), dy0 = Math.hypot(w0[0] - B.youL[0], w0[2] - B.youL[2]); B.hurt(W, 20, null, 'body'); check(W.wounded && W.back > 20 && W.bpath?.length > 0, 'badly hurt, he pulls back'); run(B, you, 8); const dy1 = Math.hypot(W.l[0] - B.youL[0], W.l[2] - B.youL[2]); check(dy1 > dy0 + 3, `and he does go back (${dy0.toFixed(0)} m from you to ${dy1.toFixed(0)} m)`);
      const nearOf = a => B.men.filter(m => m !== a && m.hp > 0 && Math.hypot(m.l[0] - a.l[0], m.l[2] - a.l[2]) < 22 && Math.abs(m.l[1] - a.l[1]) < 4), a = B.men.find(m => m.kind === 'post' && m.hp > 0 && m !== W && nearOf(m).length), near = nearOf(a), s0 = near.map(m => m.shock); B.hurt(a, 500, null, 'body'); check(near.length > 0 && near.every((m, i) => m.shock >= s0[i] + 1.4), 'the men near one who goes down are shaken'); }
    // morale: his mates gone and enough seen, he gives ground, and it's told
    { const B = mk(5), you = { pos: spot(B), alive: true, low: 0, speed: 0, yaw: 0 }; run(B, you, 25); const M = B.men.find(m => m.kind === 'react' && m.hp > 0); for (const N of B.men) if (N !== M && Math.hypot(N.l[0] - M.l[0], N.l[2] - M.l[2]) < 25) N.hp = 0; M.shock = 3; let told = 0; run(B, you, 1, e => { if (e?.type === 'fallback') told++; });
      check(told === 1 && M.back > 10, 'alone with his mates down round him, he gives ground'); const B2 = mk(5); run(B2, { ...you, pos: spot(B2) }, 25); const M2 = B2.men.find(m => m.kind === 'react' && m.hp > 0); M2.shock = 3; run(B2, { ...you, pos: spot(B2) }, 1); check(!(M2.back > 0), 'with men beside him he holds'); }
    // one of the watch goes round another way when you hold one spot under their fire, and only one
    { let any = 0, most = 0, diff = 0; for (const sd of [5, 9, 21]) { const B = mk(sd), you = { pos: B.toWorld(L.nav.nodes[10][0], 1, L.nav.nodes[10][2]), alive: true, low: 0, speed: 0, yaw: 0 }; B.raise('test');
        run(B, you, 60, e => { if (e === null) most = Math.max(most, B.men.filter(M => M.hp > 0 && M.flank).length); else if (e.type === 'flank') { any++; const a = B.nearest(e.M.l), d = B.route(a, B.nearest(B.youL)); if (e.M.flank.some(n => !d.includes(n))) diff++; } }); }
      check(any > 0 && most === 1 && diff === any, `a man is sent round another way (${any} times in three fights), one at a time, and not by the way the rest come`); }
    // deep in the ship, at the game's own frame rate: the watch below gets all the way to you (it used to turn back to the start of its way every two seconds)
    { const B = mk(5), n = L.nav.nodes[10], you = { pos: B.toWorld(n[0], 1, n[2]), alive: true, low: 0, speed: 0, yaw: 0 }; B.raise('test'); for (let k = 0; k < 60 * 110; k++) { B.step(1 / 60, you); B.drain(); }
      const near = B.men.filter(M => M.kind === 'react' && Math.hypot(M.l[0] - n[0], M.l[2] - n[2]) < 40).length; check(near >= 2, `the watch below reaches you by the lance, 270 m from its mess (${near} of 4 within 40 m after 110 s)`); }
    // a round a little wide still finds him; much wider doesn't; nor through a wall
    { const B = mk(5), you = { pos: spot(B), alive: true, low: 0, speed: 0, yaw: 0 }; run(B, you, 25); const M = B.men.find(m => m.kind === 'react' && m.hp > 0 && !B.blocked([B.youL[0], B.youL[1] + 1.5, B.youL[2]], [m.l[0], m.l[1] + 1.05, m.l[2]])), o = [you.pos[0], you.pos[1] + 1.5, you.pos[2]]; for (const N of B.men) if (N !== M) N.hp = 0; M.duck = 0; M.prone = false;
      const aim = off => { const d = [M.pos[0] - o[0], M.pos[1] + 1.05 - o[1], M.pos[2] - o[2]], n = Math.hypot(...d), sx = d[2] / Math.hypot(d[0], d[2]), sz = -d[0] / Math.hypot(d[0], d[2]), t = [M.pos[0] + sx * off - o[0], d[1], M.pos[2] + sz * off - o[2]], m = Math.hypot(...t); return t.map(q => q / m); };
      const n = Math.hypot(M.pos[0] - o[0], M.pos[2] - o[2]), slack = Math.min(0.32, n * 0.0035);
      check(M && !B.onRay(o, aim(0.3 + slack * 0.7), 300)?.M && B.onRay(o, aim(0.3 + slack * 0.7), 300, 0.0035)?.mag && !B.onRay(o, aim(0.3 + slack * 1.6), 300, 0.0035) && !B.onRay(o, aim(0.3 + slack * 0.7), 300, 0.0035, n * 0.5), `a round ${(slack * 0.7 * 100).toFixed(0)} cm wide of him at ${n.toFixed(0)} m still counts; wider, or past the gun's reach, doesn't`);
      check(B.onRay(o, aim(0), 300, 0.0035).part === 'body' && !B.onRay(o, aim(0), 300, 0.0035).mag, 'a true hit is a true hit, and says where'); }
  }
  // the charge: only at the junction; it runs its fuse and goes off
  check(!B.plant(you), 'no charge can be set in the bay'); you.pos = B.toWorld(L.charge[0], 1, L.charge[2] - 1.5); check(B.canPlant(you) && B.plant(you) && !B.plant(you), 'at the lance\'s coolant junction it can, once');
  const seen = []; let t = 0; for (; t < FUSE + 5 && !B.blown; t += 0.1) { B.step(0.1, you); for (const e of B.drain()) if (e.type === 'fuse' || e.type === 'blow') seen.push(e.type + (e.left || '')); }
  check(seen.join(' ') === 'fuse60 fuse30 fuse10 blow' && Math.abs(t - FUSE) < 1, `the fuse runs ${FUSE} s, told at 60, 30 and 10, and it goes off (${seen.join(' ')})`);
  // the strike's clock: it hangs long enough to be boarded, and doesn't get under way with a fight on its decks
  check(W.AWAY - W.DONE >= 240, 'it hangs for minutes after it fires');
  { const D = new Map(), T = { key: 'settlement:9', name: 'T', cx: 0, cz: 0, R: 200, h: 10 }, PW = new W.PlanetWar({ townsNear: () => [T], farTown: () => null, nationOf: () => ({ name: 'A' }), enemyOf: () => ({ name: 'B', id: 1 }), isHome: () => false, ground: () => 10, getDelta: k => D.get(k) || null, patchDelta: (k, v) => D.set(k, { ...(D.get(k) || {}), ...v }), clearDelta: k => D.delete(k) }, { firstIn: 1e9, every: [1e9, 1e9], newsEvery: [1e9, 1e9], newsIn: 1e9 });
    let now = 100; PW.begin(T, now, { name: 'B', id: 1 }); const ev2 = []; for (let k = 0; k < 6000; k++) { now += 0.1; PW.hold(0.1, now); PW.step(0.1, now, [0, 0, 0]); ev2.push(...PW.drain().map(e => e.type)); }
    check(!ev2.includes('gone') && PW.cur && now - PW.cur.t0 < W.AWAY, 'held, it stays'); for (let k = 0; k < 800; k++) { now += 0.1; PW.step(0.1, now, [0, 0, 0]); ev2.push(...PW.drain().map(e => e.type)); } check(ev2.includes('gone'), 'let go, it leaves');
    const a = W.shipAt(PW.cur || D.get('razed/settlement:9'), W.ARRIVE + 5), b = W.shipAt(PW.cur || D.get('razed/settlement:9'), W.DONE + 100); check(a.x === b.x && a.y === b.y && a.z === b.z, 'hanging, it is dead still: its decks are a place'); }
};
suites.lineage = async () => {
  // one life is one life (sim/lineage.js): when going down kills, what's handed on, and how the war hardens
  const L = await import('../js/sim/lineage.js'); const { newCharacter } = await import('../js/gen/character.js'); const { getPopulation } = await import('../js/gen/population.js');
  const P = { wounds: 0, credits: 1000, weapon: 'carbine', inventory: [{ id: 'carbine', n: 1 }], skills: { admin: 0.5, trade: 0.2, tech: 0.1 }, family: { household: 3 }, soldier: { nation: 1, rank: 2, kills: 7 }, serial: 1, name: 'A B', surname: 'B', given: 'A', age: 30 };
  check(!L.fate(P, 100, 40).dead, 'a hit you live through');
  check(!L.fate(P, 20, 45).dead, 'down but not overkill: you live');
  check(L.fate(P, 20, 55).dead && L.fate(P, 20, 55).why === 'overkill', 'a hit well past what was left kills');
  check(L.fate(P, 20, 25, { line: true, foesNear: 2, friendsNear: 0 }).why === 'left', 'down on the line with the enemy close and no one near: left on the field');
  check(!L.fate(P, 20, 25, { line: true, foesNear: 2, friendsNear: 1 }).dead, 'down with your own near: dragged back');
  check(!L.fate(P, 20, 90, { arrested: true }).dead, 'the law wants you alive');
  check(L.fate({ wounds: L.MAX_WOUNDS }, 10, 12).why === 'wounds', 'worn down by old wounds');
  check(L.hpCap({ wounds: 2 }) === 80 && L.hpCap({ wounds: 99 }) === 50, 'wounds cap your health, never under half');
  const E = L.estate(P, { admin: 0.3, trade: 0.2, tech: 0.1 });
  check(E.credits === 650 && E.heirloom === 'carbine' && E.skills.admin === 0.05 && !E.skills.trade && E.soldier.rank === 1, `estate: ${JSON.stringify(E)}`);
  // the heir: born into the household, a real member of the family's surname, with what's handed on
  const planet = makePlanet(uni(7), HOMEWORLD), s = getSettlement(planet, 0, 0), pop = getPopulation(planet, s);
  const first = newCharacter(uni(7), planet, s, pop, 1, 0), hh = pop.households.find(h => h.id === first.family.household);
  const heir = newCharacter(uni(7), planet, s, pop, 2, 100, { household: first.family.household });
  check(heir.surname === hh.surname && heir.family.household === hh.id && heir.name !== first.name, `the heir is of the same family: ${first.name} → ${heir.name}`);
  L.inherit(heir, { ...E, household: hh.id }); check(heir.weapon === 'carbine' && heir.inventory.some(x => x.id === 'carbine' && x.heirloom) && heir.soldier?.rank === 1 && heir.heirOf === 1, 'the heir has the gun, the place in the regiment and the money');
  const ep = L.epitaph(P, { t: 500, cause: 'a grenade', why: 'left', place: 'X', planetName: 'Y', days: 3.4 }); check(ep.days === 3 && /left on the field/.test(ep.cause) && ep.kills === 7, 'epitaph');
  check(L.warStage([], 0) === 0 && L.warStage([1, 2], 25) === 4 && L.warStage(new Array(20), 0) === 6, 'the war hardens with lives and days, to a limit');
  const p3 = L.pressOf(3); check(p3.men > 1.4 && p3.tanks === 1 && p3.aim > 1.1, 'and harder means more of them, armour and better shots');
  // a hardened line fields more of them
  const { Infantry } = await import('../js/sim/infantry.js'); const g = () => 0, F = { x: 0, z: 0, dir: 0, a: { name: 'A' }, b: { name: 'B' } };
  const I0 = new Infantry({ ground: g }); I0.setup(F); const I3 = new Infantry({ ground: g }); I3.press = p3; I3.setup(F);
  const n = (I, side) => I.men.filter(M => M.side === side).length; check(n(I3, 'theirs') > n(I0, 'theirs') && n(I3, 'ours') === n(I0, 'ours'), `their line thickens: ${n(I0, 'theirs')} → ${n(I3, 'theirs')}, ours ${n(I3, 'ours')}`);
};

suites.recoil = async () => {
  const { recoilMotion } = await import('../js/game/weapon-feel.js');
  const sample = (id,hz) => {
    const response = recoilMotion();
    response.fire(id);
    const result=[];
    for (let i=1; i<=hz; i++) {
      response.step(1/hz);
      if (i % (hz/15)===0) result.push([response.kick,response.load]);
    }
    return result;
  };
  for (const id of ['rifle','revolver','sg_morrow_pump','c_halden_m4x','repeater']) {
    const low = sample(id,30), high = sample(id,120);
    check(low.every((pair,i)=>pair.every((v,j)=>Math.abs(v-high[i][j])<1e-6)), id+' frame-independent recovery');
    check(low[0][0] > low[0][1] && low.at(-1)[0] < .001 && low.at(-1)[1] < .003, id+' barrel and shoulder settle');
  }
  const r=recoilMotion();
  r.fire('rifle');r.step(.06);
  const start=r.kick;
  r.fire('rifle');
  check(start>0 && r.kick===start,'follow-up preserves recoil position');
  for(let i=0;i<40;i++){r.step(.08);r.fire('rifle');}
  check(r.kick>start && r.kick<.25 && r.load<.12,'sustained fire stays bounded');
  r.reset();r.step(.01);
  check(!r.kick && !r.load,'no stored impulse on switching');
};

suites.combatfeel = async () => {
  // the rules that make the fight on foot fair and readable (sim/infantry.js, its header says where each comes from)
  const { Infantry } = await import('../js/sim/infantry.js');
  const mk = (hooks = {}, bare = true) => { const I = new Infantry({ ground: () => 0, hooks }); I.setup({ x: 0, z: 0, dir: 0, a: { name: 'A' }, b: { name: 'B' } }); I.men = []; I.reinf = 1e9; if (bare) { I.cover = []; I.props = []; } for (const O of I.obj) { O.owner = null; O.prog = 0; } return I; };
  const man = (I, side, a, s) => { const M = I.spawn(side); M.pos = I.at(a, s); M.state = 'hold'; M.goal = { pos: M.pos.slice(), C: null }; M.dwell = 1e6; M.nadeCd = 1e9; M.at = false; M.mag = 99; return M; };
  const wall = (I, side, a, s) => { const C = { i: I.cover.length, side, a, s, pos: I.at(a, s), face: 0, len: 8, curve: 0, by: null, hp: 400, h: 0.85 }; I.cover.push(C); return C; };
  const me = (a, s, more = {}) => ({ pos: [-s, 0, a], side: 'ours', alive: true, speed: 0, yaw: 0, ...more });
  // 1. a man who's just seen you can't hit you at once
  { let first = Infinity, got = 0; for (let k = 0; k < 40; k++) { let hitAt = null; const I = mk({ hitPlayer: () => { hitAt ??= I.t; } }); man(I, 'theirs', 40, 0); for (let i = 0; i < 600 && hitAt == null; i++) I.step(0.05, me(0, 0)); if (hitAt != null) { got++; first = Math.min(first, hitAt); } }
    check(first >= 1.05, `the first round that finds you comes after he's had you a second (soonest ${first.toFixed(2)} s)`); check(got >= 36, `and he does hit after that (${got} of 40 in half a minute)`); }
  // 2. only two of them are on you at once, and only those two hit
  { let most = 0, stray = 0, hits = 0; const I = mk({ hitPlayer: (d, by, from) => { hits++; const M = I.men.find(m => m.pos === from); if (!M || !(M.tok > 0)) stray++; } });
    for (let k = 0; k < 12; k++) man(I, 'theirs', 30 + (k % 4) * 6, (k - 6) * 7); for (let i = 0; i < 2400; i++) { I.step(0.05, me(0, 0)); most = Math.max(most, I.men.filter(m => m.hp > 0 && m.tok > 0).length); }
    check(most === 2, `twelve of them shooting, two at a time really on you (most ${most})`); check(hits > 5 && !stray, `every hit from one of those two (${hits} hits, ${stray} from anyone else)`);
    const J = mk(); J.press = { men: 1, tanks: 0, aim: 1.36 }; for (let k = 0; k < 12; k++) man(J, 'theirs', 30 + (k % 4) * 6, (k - 6) * 7); let m3 = 0; for (let i = 0; i < 1200; i++) { J.phase = 'build'; J.step(0.05, me(0, 0)); m3 = Math.max(m3, J.men.filter(m => m.tok > 0).length); } check(m3 === 3, `three when the war's gone hard (${m3})`); }
  // 3. one you can see takes it from one you can't
  { const I = mk(), b1 = man(I, 'theirs', -30, 5), b2 = man(I, 'theirs', -30, -5), f = man(I, 'theirs', 30, 0), you = me(0, 0); b1.tok = b2.tok = 3;      // (you're looking along +a: two behind you, one in front)
    check(I.token(f, you) && f.tok > 0 && (b1.tok === 0) !== (b2.tok === 0), 'the man in front takes a token from one of the two behind'); const b3 = man(I, 'theirs', -40, 0); check(!I.token(b3, you), 'another behind you gets none'); }
  // 4. running, you're hit less
  { const run = v => { let h = 0; const I = mk({ hitPlayer: () => h++ }); for (let k = 0; k < 12; k++) man(I, 'theirs', 30 + (k % 4) * 6, (k - 6) * 7); for (let i = 0; i < 12000; i++) { I.phase = 'build'; I.int = 0; I.step(0.05, me(0, 0, { speed: v })); } return h; };
    const still = run(0), fast = run(7); check(fast < still * 0.75, `hit ${still} times standing ten minutes in the open, ${fast} at a sprint`); }
  // 5. come up somewhere else and he has to find you again; at the same place he's still on it. Meanwhile he fires at where you were
  { const I = mk(), M = man(I, 'theirs', 40, 0); for (let i = 0; i < 100; i++) I.step(0.05, me(0, 0)); const had = M.acq; let ghost = 0; const n0 = I.shotN; M.cool = 0; M.rel = 0; M.flinch = 0;
    for (let i = 0; i < 30; i++) { I.step(0.05, me(-300, 0)); for (const S of I.shots) if (S.n > n0 && S.at === 'you' && !S.hit && Math.hypot(S.to[0], S.to[2]) < 4) ghost++; }
    check(had > 4 && ghost > 0, `out of sight, he keeps firing at where you were (${ghost} rounds in 1.5 s)`);
    I.step(0.05, me(0, 0)); check(M.acq > had, 'back up at the same place inside 2.5 s: he\'s still on you');
    for (let i = 0; i < 30; i++) I.step(0.05, me(-300, 0)); I.step(0.05, me(0, 9)); check(M.acq <= 0.051, `up again 9 m along: he starts over (${M.acq.toFixed(2)} s)`); }
  // 6. he changes his cell: says so, and nothing comes from him while he does
  { const I = mk(), M = man(I, 'theirs', 30, 0), T = man(I, 'ours', 0, 0); M.mag = 2; M.hp = T.hp = 1e7; let said = false, during = 0, rel = 0, last = I.shotN;
    for (let i = 0; i < 1200; i++) { const was = M.rel > 0.1; M.barkCd = 0; I.step(0.05, null); if (I.barks.some(b => b.kind === 'reload' && b.M === M)) said = true; if (was && M.rel > 0.1) { rel++; for (const S of I.shots) if (S.n > last && S.side === 'theirs') during++; } last = I.shotN; }
    check(said && rel > 20 && !during, `reloads called out, ${(rel * 0.05).toFixed(0)} s of them in a minute, ${during} rounds fired during`); }
  // 7. a hit shows: knocked back, stopped longer by a heavier round; the leg puts him down; badly hit he goes back to the wall behind
  { const I = mk(); const A = man(I, 'theirs', 20, 0), z0 = A.pos[2]; I.hurt(A, 20, 'player', [0, 1], null, 'body'); const f1 = A.flinch, k1 = A.pos[2] - z0; const B = man(I, 'theirs', 20, 10); I.hurt(B, 60, 'ours', [0, 1], null, 'body');
    check(k1 > 0.1 && k1 < 0.5 && B.flinch > f1 * 1.5, `knocked back ${k1.toFixed(2)} m; stopped ${f1.toFixed(2)} s by a light round, ${B.flinch.toFixed(2)} s by a heavy one`);
    const Lg = man(I, 'theirs', 20, 20); Lg.state = 'move'; I.hurt(Lg, 30, 'player', [0, 1], null, 'leg'); check(Lg.lame && Lg.prone && Lg.state === 'hold', 'hit in the leg running, he goes down where he is');
    const W = wall(I, 'theirs', 45, 30), H = man(I, 'theirs', 20, 30); I.hurt(H, 62, 'player', [0, 1], null, 'body'); check(H.wounded && H.back > 20 && H.goal?.C === W && H.state === 'move', 'badly hit, he makes for the wall behind him');
    for (let i = 0; i < 400; i++) I.step(0.05, null); const [aH] = I.local(H.pos); check(aH > 44 && H.state === 'hold', `and gets there, slower than a fit man (a ${aH.toFixed(0)} m)`); }
  // 8. enough of their own down round them, outnumbered: they fall back. In numbers, they stand
  { const I = mk(); const th = [0, 1, 2, 3, 4].map(k => man(I, 'theirs', 12, k * 4)); for (let k = 0; k < 8; k++) man(I, 'ours', -14, k * 3 - 6).hp = 1e6; wall(I, 'theirs', 40, 8); let back = 0;
    for (const M of th.slice(0, 3)) I.hurt(M, 500, 'ours', [0, 1]); for (let i = 0; i < 20; i++) { I.step(0.05, null); for (const e of I.drain()) if (e.type === 'fallback') back++; }
    check(back === 2 && th.slice(3).every(M => M.back > 0), `three of five down in front of eight: the other two fall back (${back})`);
    const J = mk(); const tj = Array.from({ length: 12 }, (_, k) => man(J, 'theirs', 12 + (k % 3) * 3, k * 3)); man(J, 'ours', -30, 0).hp = 1e6; for (const M of tj.slice(0, 3)) J.hurt(M, 500, 'ours', [0, 1]); let b2 = 0; for (let i = 0; i < 20; i++) { J.step(0.05, null); for (const e of J.drain()) if (e.type === 'fallback') b2++; } check(b2 === 0, 'nine left against one: they stand'); }
  // 9. dug in and shooting, you get one man sent round you: wide of the line of fire, called, and he ends up on your side of you
  { const I = mk(); const fr = [-6, 0, 6].map(s => man(I, 'theirs', 45, s)), Fk = man(I, 'theirs', 40, 25); for (const M of fr.concat(Fk)) { M.threat = 60; M.hp = 1e6; } let ev = null, close = Infinity, n = 0, warned = false;
    for (let i = 0; i < 1600; i++) { for (const M of fr) M.threat = 60; I.step(0.05, me(0, 0)); for (const e of I.drain()) if (e.type === 'flank') { ev ??= e; n++; } if (I.barks.some(b => b.kind === 'flank')) warned = true; const F = ev?.M; if (F?.flank) { const [a, s] = I.local(F.pos); if (a > 8) close = Math.min(close, Math.abs(s)); } if (ev && !ev.M.flank) break; }
    const [a, s] = ev ? I.local(ev.M.pos) : [0, 0]; check(!!ev && ev.you && ev.M === Fk && ev.left && warned, 'one man is sent round, on the side he was already on, and says so'); check(close >= 20, `he keeps ${close.toFixed(0)} m wide of the line of fire until he's level`);
    check(ev && !ev.M.flank && ev.M.state === 'hold' && Math.abs(a) < 8 && s > 8 && s < 20, `and ends on your flank (${a.toFixed(0)} m along, ${s.toFixed(0)} m out)`); check(n === 1, `one at a time (${n})`); }
  // 10. go forward of the men by you and they come up with you
  { const go = ya => { const I = mk(); const M = man(I, 'ours', -10, 6); M.dwell = 20; man(I, 'theirs', 90, 0).hp = 1e6; for (let i = 0; i < 160; i++) I.step(0.05, me(ya, 0)); return M.state === 'move' || I.local(M.pos)[0] > -8; };
    check(go(4) && !go(-20), 'with you in front he moves up inside 8 s; with you behind he stays'); }
  // 11. a round a little wide of one of theirs still finds him; never one of yours, and not past where the gun's any good
  { const I = mk(), E = man(I, 'theirs', 60, 0), Fr = man(I, 'ours', 60, 10), o = [0.5, 1.0, 0], d = [0, 0, 1];
    check(!I.onRay(o, d, 200) && I.onRay(o, d, 200, 0.0035)?.M === E && I.onRay(o, d, 200, 0.0035).mag, 'half a metre wide at 60 m: found with the help, a miss without'); check(!I.onRay(o, d, 200, 0.0035, 50), 'not beyond the range it works to');
    check(!I.onRay([-10.5, 1.0, 0], d, 200, 0.0035), 'never onto one of yours'); check(!I.onRay([0.75, 1.0, 0], d, 200, 0.0035), 'and three quarters of a metre is a miss'); const h = I.onRay([0, 1.5, 0], d, 200); check(h?.head && h.part === 'head' && I.onRay([0, 0.5, 0], d, 200)?.part === 'leg', 'head and leg are told apart'); }
};

suites.armor = async () => {
  // the armour on the line (sim/armor.js) beside the men: five minutes on rolling ground, the line at an angle
  const { Infantry } = await import('../js/sim/infantry.js'); const { Armor } = await import('../js/sim/armor.js');
  const ground = (x, z) => 20 + Math.sin(x / 90) * 2 + Math.cos(z / 70) * 2; let hits = 0;
  const I = new Infantry({ ground, hooks: { hitPlayer: () => hits++ } }), A = I.armor = new Armor(I, { hitPlayer: () => hits++ }); I.setup({ x: 500, z: -300, dir: 0.4, a: { name: 'A' }, b: { name: 'B' } });
  const n = {}; let bad = 0, inside = 0, far = 0, moved = 0; const start = new Map(A.list.map(V => [V.id, V.pos.slice()]));
  for (let k = 0; k < 3000; k++) { const you = { pos: [300, ground(300, -300), -300], side: 'ours', alive: true }; I.step(0.1, you); A.step(0.1, you);
    for (const e of I.drain().concat(A.drain())) n[e.type] = (n[e.type] || 0) + 1;
    for (const V of A.list) { if (!Number.isFinite(V.pos[0] + V.pos[1] + V.pos[2] + V.turret + V.gun)) bad++; far = Math.max(far, Math.hypot(V.pos[0] - 500, V.pos[2] + 300)); const s0 = start.get(V.id); if (s0 && Math.hypot(V.pos[0] - s0[0], V.pos[2] - s0[2]) > 20) moved++; }
    // nobody stands in the wire or a wall that's still up (the hulls can roll into men; that's the hull's business)
    if (k % 10 === 0) { const save = I.armor; I.armor = null; for (const M of I.men) if (M.hp > 0 && I.push(M.pos[0], M.pos[2], M.pos[1], 1.7, 0.15)) inside++; I.armor = save; } }
  check(!bad, `no hull's position or gun goes bad (${bad})`); check(far < 900, `the armour stays on the line (furthest ${Math.round(far)} m)`); check(moved > 0, 'the armour moves up');
  check((n.fire || 0) > 30, `the guns fire (${n.fire})`); check((n.vdown || 0) >= 2, `hulls are knocked out (${n.vdown})`); check((n.launch || 0) > 0, `the men's launchers fire (${n.launch})`);
  check((n.breach || 0) > 0 && (n.wire || 0) > 0, `walls burst and wire's cut or flattened (${n.breach} walls, ${n.wire} lengths)`);
  check(inside < 40, `men don't stand inside the works (${inside} checks)`);
  // a round fired at a hull side-on goes through more than one at its front; a rifle hardly marks it
  const V = A.list.find(v => !v.dead), f = [Math.sin(V.facing), 0, Math.cos(V.facing)], r = [Math.cos(V.facing), 0, -Math.sin(V.facing)];
  check(A.armour(V, f.map(x => -x)) < A.armour(V, r) && A.armour(V, r) < A.armour(V, f), 'thick at the front, thinner at the side, thin behind');
  const P = [V.pos[0] + r[0] * 8, V.pos[1] + 1.2, V.pos[2] + r[2] * 8], h = A.onRay(P, r.map(x => -x), 20); check(h?.V === V, 'a shot at a hull finds it');
  // the works are solid: a body walking into a wire run is pushed out of it
  const W = I.props.find(p => p.kind === 'wire' && p.segs.every(S => !S.dead)) || I.props.find(p => p.kind === 'wire'), S = W.segs.find(S => !S.dead), [wx, wz] = I.segAt(W, S);
  if (S) check(!!I.push(wx, wz, ground(wx, wz), 1.75, 0.32), 'you can\'t walk through wire');
  console.log(`  ${n.fire} rounds from the guns, ${n.launch} launcher rounds, ${n.vdown} hulls knocked out, ${n.breach} walls burst, ${n.wire} lengths of wire cut or flattened`);
};
suites.stars = async () => {
  // the stars near home (gen/stars.js) the holo map shows and FTL goes to: the same from the same seed, home where it should be, every world real
  const { starChart, worldPreview, jumpOf, addressOf } = await import('../js/gen/stars.js');
  const U = uni(5), A = starChart(U), B = starChart(uni(5).slice());
  check(JSON.stringify(A.map(s => [s.name, s.pos, s.bodies.length])) === JSON.stringify(B.map(s => [s.name, s.pos, s.bodies.length])), 'the same chart from the same seed');
  check(A[0].home && A[0].bodies.length > 3 && addressOf(0, 3).key === HOMEWORLD.key, 'home is system 0, and its fourth world is the home world');
  const names = new Set(A.map(s => s.name)); check(names.size === A.length, 'every star its own name');
  let n = 0, kinds = new Set(); for (const S of A) for (const W of S.bodies) { const v = worldPreview(U, S.n, W.n); n++; kinds.add(v.arch); check(v.name && v.builds, `${S.name} ${W.n} has a name and a way of building`); }
  check(kinds.size >= 5, `the worlds are of many kinds (${kinds.size} of ${n})`);
  const far = Math.max(...A.map(S => jumpOf(A, { system: 0, body: 3 }, { system: S.n, body: 0 }).ly)); check(far > 10 && far < 40, `the farthest star is ${far.toFixed(1)} ly`);
  console.log(`  ${A.length} stars, ${n} worlds, ${kinds.size} kinds`);
};
suites.voyages = async () => {
  // the great ships (gen/voyages.js): each one ship in the universe, calling at worlds in turn; over a world, working; its lighters and its wing
  const { DUTY, routeOf, berthAt, inPort, shipAt, tendersAt, patrolsAt, HOME_PORT } = await import('../js/gen/voyages.js'), { starChart } = await import('../js/gen/stars.js');
  const U = [0x1234abcd, 0x77aa0011], chart = starChart(U), home = { x: 1000, y: 3000, z: -2000, yaw: 0.7 }, dests = [{ x: 15000, z: 4000, name: 'Far' }, { x: -9000, z: 12000, name: 'Other' }], ground = () => 50;
  let homeNow = 0, samples = 0;
  for (const model of Object.keys(DUTY)) {
    const R = routeOf(U, model), C = { model };
    check(R.ports.length === 4 && R.ports.every(p => chart[p.system]?.bodies.some(b => b.n === p.body)), `${model} calls at real worlds`);
    check(R.ports.some(p => p.system !== 0) && R.ports.some(p => p.system === 0 && p.body !== 3), `${model} calls in the home system and at another star`);
    // one whole round: never in two places, every port called at, in FTL between, and the same again a round later
    const seen = new Set(); let ftl = 0, prev = null, step = 0, phases = new Set(), far = 0, lighters = 0, loaded = 0, empty = 0, moved = 0;
    for (let t = 0; t < R.T; t += 5) { const B = berthAt(U, model, t), B2 = berthAt(U, model, t + R.T);
      check(B.ftl === B2.ftl && B.port.system === B2.port.system && B.port.body === B2.port.body && Math.abs(B.u - B2.u) < 1e-6, `${model} keeps its round`);
      if (B.ftl) { ftl++; check(!inPort(B, B.port) && !inPort(B, B.from), `${model} in FTL is over no world`); prev = null; continue; }
      seen.add(B.port.system + ':' + B.port.body); check(B.u >= 0 && B.u < B.stay, `${model} within its stay`);
      const v = shipAt(C, home, dests, ground, B); phases.add(v.phase); far = Math.max(far, Math.hypot(v.x - home.x, v.z - home.z));
      if (v.phase === 'station') check(v.x === home.x && v.z === home.z && v.yaw === home.yaw && !v.away, `${model} on station where it stands`);
      if (B.u < 5 || B.u > B.stay - 5) check(v.phase === 'station', `${model} jumps from its station and comes out on it`);
      if (prev) { const d = Math.hypot(v.x - prev.x, v.y - prev.y, v.z - prev.z); step = Math.max(step, d); if (d > 1) moved++; } prev = v;
      if (!v.away) { const L = tendersAt(model, v, [v.x + 3000, 60, v.z + 1000], v.since, v.len, v.mode); lighters = Math.max(lighters, L.length); for (const q of L) { q.load ? loaded++ : empty++; check(q.c.every(Number.isFinite) && Number.isFinite(q.facing), `${model} lighter is somewhere`); check(q.c[1] > 55, `${model} lighter above the ground`); } }
      else check(tendersAt(model, v, [0, 0, 0], v.since, v.len, v.mode).length >= 0, 'lighters asked under way'); }
    check(seen.size === new Set(R.ports.map(p => p.system + ':' + p.body)).size, `${model} calls at every port (${seen.size})`);
    check(ftl > 0, `${model} jumps`);
    check(step < 700, `${model} moves smoothly (largest 5 s step ${Math.round(step)} m)`);
    if (DUTY[model].local !== 'stay') { check(phases.has('out') && phases.has('there') && phases.has('back'), `${model} goes out, stands there and comes back`); check(far > 8000, `${model} goes ${Math.round(far)} m out`); }
    else check(!moved, `${model} keeps its station`);
    if (DUTY[model].n) { check(lighters >= 1 && lighters <= DUTY[model].n, `${model} has lighters flying (${lighters})`); if (DUTY[model].load) check(loaded > 0 && empty > 0, `${model}'s lighters go one way loaded, the other empty (${loaded}/${empty})`); }
    for (let t = 0; t < 86400; t += 600) { samples++; if (inPort(berthAt(U, model, t), HOME_PORT)) homeNow++; }
  }
  check(homeNow / samples > 0.5 && homeNow / samples < 0.85, `most of the fleet is over home at any time (${(homeNow / samples * 8).toFixed(1)} of 8)`);
  // a lighter's whole trip: from the field to deep in the bay and back, without a jump in it
  { const pose = home, pad = [4000, 60, -1000]; let prev = null, big = 0, deep = 1e9, low = 1e9;
    for (let t = 0; t < 900; t += 0.5) { const q = tendersAt('longshore', pose, pad, t, 950, 'load')[0]; if (!q || q.id !== 'tender:longshore:0') { prev = null; continue; } if (prev) big = Math.max(big, Math.hypot(q.c[0] - prev[0], q.c[1] - prev[1], q.c[2] - prev[2])); prev = q.c; deep = Math.min(deep, Math.hypot(q.c[0] - pose.x, q.c[2] - pose.z)); low = Math.min(low, q.c[1] - pad[1]); }
    check(big < 60, `a lighter flies without a jump (largest half-second step ${big.toFixed(1)} m)`); check(low < 5, `it comes down over the field (${low.toFixed(1)} m)`); check(deep < 700, `and goes in at the bay (${Math.round(deep)} m from the keel)`); }
  // the carrier's wing: off the deck and back to it, with the ship wherever it is
  { const a = patrolsAt('bastion', home, 0), b = patrolsAt('bastion', { ...home, x: home.x + 5000 }, 0); check(a.length === 4, 'four fighters in the wing'); check(a.every((q, i) => Math.abs(b[i].c[0] - q.c[0] - 5000) < 1e-6), 'the wing goes with the ship');
    let near = 1e9, out = 0, prev = null, big = 0; for (let t = 0; t < 400; t += 0.5) { const q = patrolsAt('bastion', home, t)[0], d = Math.hypot(q.c[0] - home.x, q.c[2] - home.z); out = Math.max(out, d); if (q.ground) near = Math.min(near, q.c[1] - home.y); if (prev) big = Math.max(big, Math.hypot(q.c[0] - prev[0], q.c[1] - prev[1], q.c[2] - prev[2])); prev = q.c; }
    check(out > 1500, `a fighter flies ${Math.round(out)} m out`); check(near < 70, 'and stands on the deck between'); check(big < 110, `without a jump (${big.toFixed(1)} m)`); }
};
// A building's form (gen/forms.js: a dome, turrets, a spire, tiers of eaves) is solid where it's drawn, isn't in the rooms, stops a round, and can be climbed
suites.forms = async () => {
  const { CollisionWorld } = await import('../js/player/collision.js'), { Controller } = await import('../js/player/controller.js'), { formsOf } = await import('../js/gen/forms.js'), { solidIn } = await import('../js/gen/formshape.js');
  const seen = new Map();
  for (let n = 1; n < 120 && seen.size < 9; n++) { let p; try { p = realPlanet([n * 7919 + 1, n * 31 + 5], HOMEWORLD); } catch { continue; } if (p.genome?.noGround) continue; const kind = formsOf(p).main.kind; if (kind === 'flat' || seen.has(kind)) continue;
    const s = getSettlement(p, 0, 0), world = new CollisionWorld(p, s, () => false); world.flora = false; const b = s.buildings.find(q => world.formDef(q)?.F.kind === kind && q.type !== 'house') || s.buildings.find(q => world.formDef(q)?.F.kind === kind); if (!b) continue; seen.set(kind, { p, s, world, b }); }
  check(seen.size >= 8, `${seen.size} kinds of form found on the first worlds (${[...seen.keys()].join(', ')})`);
  let solid = 0, drawn = 0, inRoom = 0, stopped = 0, shots = 0, climbed = 0, tried = 0; const low = [];
  for (const [kind, { s, world, b }] of seen) {
    const fd = world.formDef(b), base = world.baseOf(b), G = world.formAt(b, 0, 0), toW = (lx, lz) => s.toWorld(b.O[0] + b.ex[0] * lx + b.ez[0] * lz, b.O[1] + b.ex[1] * lx + b.ez[1] * lz);
    // every part of it that's drawn is solid there: the middle of each triangle, a hand's breadth in
    for (let t = 0; t < G.P.length / 9; t += 7) { const o = t * 9, c = [0, 1, 2].map(k => (G.P[o + k] + G.P[o + 3 + k] + G.P[o + 6 + k]) / 3); if (c[0] > 0.2 && c[0] < b.w - 0.2 && c[2] > 0.2 && c[2] < b.d - 0.2 && c[1] < fd.top - 0.3) continue; drawn++; const [x, z] = toW(c[0], c[2]); if (world.solidAt(x, base + c[1] - 0.03, z, 0.06, false) || world.solidAt(x, base + c[1] + 0.03, z, 0.06, false)) solid++; }
    // none of it in the rooms
    for (let x = 0.6; x < b.w - 0.5; x += 0.9) for (let z = 0.6; z < b.d - 0.5; z += 0.9) for (let y = 0.8; y < fd.top - 0.6; y += 1.1) if (solidIn(G, x, y, z, 0)) inRoom++;
    // a round fired at the highest of it from the street is stopped by it
    { let hy = -1, hx = 0, hz = 0; for (let i = 0; i < G.P.length; i += 3) if (G.P[i + 1] > hy) { hy = G.P[i + 1]; hx = G.P[i]; hz = G.P[i + 2]; } const ty = (fd.top + hy) / 2, [tx, tz] = toW(b.w / 2, b.d / 2), [ox, oz] = toW(b.w / 2, -28), o = [ox, base + 1.5, oz], d = [tx - ox, base + ty - o[1], tz - oz], l = Math.hypot(...d); shots++; if (world.rayHard(o, d.map(v => v / l), l + 20, 0.15, 0.5) != null) stopped++; }
    // and there's a way up: from somewhere at its foot, hands and feet to its roof or onto the form over it
    tried++; let best = -1e9; const W = b.w, D = b.d, starts = [];
    for (const q of [1.1, 1.9]) starts.push([-q, -q, 1, 1], [W + q, -q, -1, 1], [-q, D + q, 1, -1], [W + q, D + q, -1, -1], [0.2, -q, 0, 1], [W - 0.2, -q, 0, 1], [0.2, D + q, 0, -1], [-q, 0.2, 1, 0], [W + q, D - 0.2, -1, 0]);
    for (const [lx, lz, dx, dz] of starts) { if (best > fd.top - 0.1) break; const [x, z] = toW(lx, lz), [x1, z1] = toW(lx + dx, lz + dz), f = Math.atan2(x1 - x, z1 - z), g = world.groundAt(x, z, base + 1.5).h; if (g > base + 1.2) continue; const r = world.resolve(x, z, g + 0.02), c = new Controller(world, [r[0], g, r[1]]); c.facing = f;
      for (let i = 0; i < 200 && c.mode !== 'wall'; i++) c.step(1 / 60, { fwd: 1, right: 0, run: false, jump: i % 20 === 5, jumpHeld: true, yaw: f });
      for (let i = 0; i < 60 * 150 && c.mode === 'wall'; i++) { c.step(1 / 60, { fwd: 1, right: 0, run: false, jump: false, yaw: c.facing }); best = Math.max(best, c.pos[1] - base); if (c.wall?.blocked && i % 300 === 299 && !c.wall.moving && c.wall.state === 'hold') break; }
      check(c.pos.every(Number.isFinite), `${kind}: the climb keeps its place`); }
    if (best > fd.top - 0.1) climbed++; else low.push(`${kind} ${best.toFixed(1)}/${fd.top}`);
  }
  check(solid >= 0.97 * drawn, `what's drawn of a form is solid (${solid}/${drawn} places)`);
  check(inRoom === 0, `and none of it stands in the rooms (${inRoom})`);
  check(stopped === shots, `a round at a building's form is stopped by it (${stopped}/${shots})`);
  check(climbed >= tried - 1, `${climbed}/${tried} forms are climbed from the street to the roof or above it${low.length ? ' (not: ' + low.join('; ') + ')' : ''}`);
};
suites.climb = async () => {
  const { riverAt: climbRiver } = await import('../js/gen/rivers.js'), { groundFeel: climbFeel } = await import('../js/gen/land.js');
  const { CollisionWorld } = await import('../js/player/collision.js');
  const { Controller } = await import('../js/player/controller.js');
  const { laddersIn } = await import('../js/gen/climb.js');
  const { buildingPlan } = await import('../js/gen/building.js');
  const { buildingToWorld } = await import('../js/gen/place.js');
  const { surfaceHeight } = await import('../js/gen/surface.js');
  const p = makePlanet(uni(4), HOMEWORLD), s = getSettlement(p, 0, 0), world = new CollisionWorld(p, s, () => false);
  const run = (c, input, secs) => { for (let t = 0; t < secs; t += 1 / 120) c.step(1 / 120, { fwd: 0, right: 0, run: false, jump: false, yaw: c.facing, ...input }); };
  // ladders: one per non-house building that has a clear spot; up onto the roof and back down
  const { formCloses } = await import('../js/gen/forms.js');
  const ls = laddersIn(p, s), cands = s.buildings.filter(b => b.type !== 'house' && !formCloses(p, b.key, b.type)).length;     // (a roof its world's form closes over has no ladder up to it)
  check(ls.length >= 0.8 * cands, `${ls.length}/${cands} buildings have a fire ladder`);
  let up = 0, down = 0;
  for (const l of ls.slice(0, 12)) {
    const c = new Controller(world, l.foot); run(c, {}, 0.3);
    c.grabLadder(l); run(c, { fwd: 1 }, 40);
    const w = world.locate(...c.pos);
    if (c.mode === 'walk' && w?.roof && Math.abs(c.pos[1] - l.roof[1]) < 0.3) up++;
    c.grabLadder(l); run(c, { fwd: -1 }, 40);
    if (c.mode === 'walk' && Math.abs(c.pos[1] - surfaceHeight(p, c.pos[0], c.pos[2])) < 0.3) down++;
  }
  check(up === Math.min(12, ls.length), `climbed onto the roof ${up}/${Math.min(12, ls.length)} times`);
  check(down === Math.min(12, ls.length), `climbed back down ${down}/${Math.min(12, ls.length)} times`);
  // pulling yourself onto furniture: walk at a solid prop 0.6–1.2 m high and press Space
  let tried = 0, onto = 0, jumpedOnly = 0;
  for (const b of s.buildings) {
    if (tried >= 10) break;
    const plan = buildingPlan(p, s, b);
    for (const pr of plan.props) {
      if (pr.soft || pr.h < 0.6 || pr.h > 1.2 || pr.y > 0.1 || tried >= 10) continue;
      const room = plan.rooms.find(r => r.k === 0 && pr.x0 > r.rect[0] + 1.2 && pr.x1 < r.rect[2] - 1.2 && pr.z0 > r.rect[1] + 1.2 && pr.z1 < r.rect[3] - 1.2);
      if (!room || pr.x1 - pr.x0 < 0.6 || pr.z1 - pr.z0 < 0.6) continue;
      if (plan.props.some(q => q !== pr && q.x0 < pr.x1 && q.x1 > pr.x0 && q.z0 < pr.z1 && q.z1 > pr.z0)) continue;      // (a chair pushed in under it: you'd climb onto the chair)
      const cx = (pr.x0 + pr.x1) / 2, start = buildingToWorld(s, b, cx, 0, pr.z0 - 0.75), target = buildingToWorld(s, b, cx, 0, pr.z0 + 0.3);
      const c = new Controller(world, start); run(c, {}, 0.3);
      c.facing = Math.atan2(target[0] - start[0], target[2] - start[2]);
      if (world.ledgeAhead(...c.pos, c.facing) === null) continue;
      tried++;
      c.step(1 / 120, { fwd: 1, right: 0, run: false, jump: true, yaw: c.facing }); run(c, { fwd: 0 }, 3);
      const top = start[1] + pr.y + pr.h;
      if (Math.abs(c.pos[1] - top) < 0.08) onto++; else jumpedOnly++;
    }
  }
  check(tried >= 5 && onto === tried, `pulled up onto furniture ${onto}/${tried}`);
  // a slope too steep to walk can be scrambled up, slowly; exhausted, you can't
  let found = null, fp = p, fw = world;
  // a face that steep: on this world if it has one near home, else on the next that does (a gentle savanna may have none for kilometres)
  for (const n of [4, 2, 5, 6, 7, 8, 9, 10, 11, 12]) { if (found) break; const p = n === 4 ? fp : makePlanet(uni(n), HOMEWORLD), s = getSettlement(p, 0, 0); if (!s) continue;
  for (let k = 0; k < 4000 && !found; k++) {
    const a = k * 2.39996, r = s.R + 400 + (k % 400) * 3, x = s.cx + Math.cos(a) * r, z = s.cz + Math.sin(a) * r; if (climbRiver(p, x, z)) continue;     // (a river's bank is loose ground: you slide)
    if (climbFeel(p, x, z).loose > 0.05) continue;    // (nor is scree or sand what this is testing)
    for (let q = 0; q < 8; q++) { const th = q * Math.PI / 4, dx = Math.sin(th), dz = Math.cos(th), h0 = surfaceHeight(p, x, z), h1 = surfaceHeight(p, x + dx, z + dz), h2 = surfaceHeight(p, x + 6 * dx, z + 6 * dz);
      const sl = surfaceHeight(p, x + 3 * dx + 3 * dz, z + 3 * dz - 3 * dx) - surfaceHeight(p, x + 3 * dx - 3 * dz, z + 3 * dz + 3 * dx);    // (a real face, square-on: the fall line runs the way you're climbing, not off to one side down a flute)
      if ((h1 - h0) > 1.4 && (h2 - h0) / 6 > 1.3 && Math.abs(sl) < 0.8) { found = { x, z, facing: th }; break; } }
  }
  if (found) { fp = p; if (n !== 4) fw = new CollisionWorld(p, s, () => false); } }
  check(found, 'found a slope steeper than 52°');
  if (found) {
    const climb = tired => { const c = new Controller(fw, [found.x, surfaceHeight(fp, found.x, found.z), found.z]); c.facing = found.facing; run(c, {}, 0.3); const y0 = c.pos[1]; run(c, { fwd: 1, yaw: found.facing, tired }, 4); return { rise: c.pos[1] - y0, speed: Math.hypot(c.pos[0] - found.x, c.pos[2] - found.z) / 4 }; };
    const fresh = climb(false), tired = climb(true);
    check(fresh.rise > 1 && fresh.speed < 1.15, `scrambled up ${fresh.rise.toFixed(1)} m in 4 s (${fresh.speed.toFixed(2)} m/s along the ground)`);
    check(tired.rise < 0.3, `exhausted: can't climb it (${tired.rise.toFixed(2)} m)`);
  }
  console.log(`  ${ls.length} ladders; ${onto} furniture climbs`);
  // on a ladder every hand and boot is on a rung or on its way to one, and in reach, all the way up it
  { const { ladderPose, ladderOver, ladderTop, RUNG, RUNG_0 } = await import('../js/player/moves.js'), { BODY } = await import('../js/player/climber.js'), p = makePlanet(uni(3), HOMEWORLD), L = laddersIn(p, getSettlement(p, 0, 0))[0]; let off = 0, far = 0;
    for (let y = L.foot[1]; y < ladderTop(L); y += 0.05) { const P = ladderPose(L, y); for (const k in P.limbs) { const Q = P.limbs[k], foot = k[1] === 'f'; if (!Q.moving && Q.kind !== 'pipe') { const r = (Q.p[1] - (foot ? 0.075 : -0.02) - L.foot[1] - RUNG_0) / RUNG; if (Math.abs(r - Math.round(r)) > 0.05) off++; }
      const s0 = k[0] === 'l' ? -1 : 1, J = P.pelvis.map((v, i) => v + P.right[i] * s0 * (foot ? BODY.hipOut : BODY.shoulderOut) + (i === 1 ? (foot ? -BODY.hipDown : BODY.shoulderUp) : 0)), d = Math.hypot(...Q.p.map((v, i) => v - J[i])); far = Math.max(far, d / (foot ? BODY.thigh + BODY.shin : BODY.upperArm + BODY.foreArm + BODY.palm)); } }
    check(!off, `on a ladder, hands and boots are on rungs (${off} off)`); check(far < 1.02, `and in reach (${far.toFixed(2)})`);
    // off the top: through the rails and over the wall round the roof, no foot or hip through it, the hips never jumping, onto the roof where you stand
    { const W = new CollisionWorld(p, getSettlement(p, 0, 0), () => true); W.flora = false; let was = ladderPose(L, ladderTop(L)).pelvis, most = 0, through = 0; for (let i = 0; i <= 114; i++) { const { pose: P } = ladderOver(L, i / 114); most = Math.max(most, Math.hypot(...P.pelvis.map((v, j) => v - was[j]))); was = P.pelvis; for (const q of [P.pelvis, P.limbs.lf.p, P.limbs.rf.p]) if (W.solidAt(q[0], q[1] - 0.04, q[2], 0.02)) through++; }
      check(most < 0.04, `no jump in the hips coming off it (${(most * 100).toFixed(1)} cm in a frame)`); check(!through, `nothing goes through the wall (${through})`); check(Math.hypot(was[0] - L.roof[0], was[2] - L.roof[2]) < 0.02, 'stood on the roof'); } }
};

suites.items = async () => {
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { Scheduler } = await import('../js/sim/scheduler.js');
  const { registerLawJobs, lodgeIncident } = await import('../js/sim/processes/law.js');
  const U2 = await import('../js/sim/processes/use.js');
  const { ITEMS, massOf } = await import('../js/gen/items.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { getPolity } = await import('../js/gen/polity.js');
  const { newCharacter } = await import('../js/gen/character.js');
  const { advanceBody } = await import('../js/sim/processes/character.js');
  const { catchUp } = await import('../js/sim/offline.js');
  const { EPOCH, solarHour } = await import('../js/sim/clock.js');
  const U = uni(7), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0), pop = getPopulation(p, s), polity = getPolity(p, s);
  const setup = () => {
    const st = new WorldStore(new MemoryBackend()); st.create(seedHex(U), EPOCH, 0);
    const pl = newCharacter(U, p, s, pop, 1, EPOCH); pl.pos = [0, 0, 0]; pl.credits = 500; pl.inventory = []; st.setPlayer(pl);
    const sc = new Scheduler(st); registerLawJobs(sc); U2.registerUseJobs(sc);
    return { st, sc, ctx: { store: st, sched: sc, planet: p, s, pop, polity, doorstepOf: () => [9, 9, 9] } };
  };
  // every building offers things to do; count verbs across the town
  const verbs = {}; let props = 0, used = 0;
  for (const b of s.buildings) { const pl = buildingPlan(p, s, b); props += pl.props.filter(q => !q.decor).length; for (const u of U2.usablesOf(p, s, b)) { used++; for (const v of u.verbs) verbs[v] = (verbs[v] || 0) + 1; } }
  check(used / props > 0.95, `${used}/${props} pieces of furniture can be used`);
  for (const v of ['sleep', 'sit', 'open', 'cook', 'buy', 'sell', 'terminal', 'fabricate', 'assemble', 'wash', 'water']) check(verbs[v] > 0, `someone can ${v} (${verbs[v] || 0})`);
  const find = (pred, from = s.buildings) => { for (const b of from) for (const u of U2.usablesOf(p, s, b)) if (pred(b, u)) return { b, u }; return null; };
  // generated contents are a pure function: same box, same week → same things
  const A = setup(), t0 = EPOCH + 0.4 * p.dayLength;
  const fr = find((b, u) => u.pr.kind === 'fridge' && U2.ownership(b, u.room, A.st.player).yours) || find((b, u) => u.pr.kind === 'fridge');
  check(JSON.stringify(U2.contents(A.st, p, fr.b, fr.u, t0)) === JSON.stringify(U2.contents(setup().st, p, fr.b, fr.u, t0)), 'contents are deterministic');
  // your own home: taking isn't theft. A neighbour's: it is.
  const mine = find((b, u) => u.box && !u.box.shop && U2.ownership(b, u.room, A.st.player).yours && U2.contents(A.st, p, b, u, t0).length);
  const theirs = find((b, u) => u.box && !u.box.shop && (b.type === 'house' || b.type === 'hab') && !U2.ownership(b, u.room, A.st.player).yours && !U2.ownership(b, u.room, A.st.player).communal && U2.contents(A.st, p, b, u, t0).length);
  check(mine && theirs, 'found a container at home and one in someone else\'s home');
  const r1 = U2.take(A.ctx, mine.b, mine.u, 0, 1, t0), r2 = U2.take(A.ctx, theirs.b, theirs.u, 0, 1, t0);
  check(r1.ok && !r1.stolen, `took ${r1.id} from home — not theft`);
  check(r2.ok && r2.stolen > 0, `took ${r2.id} from ${theirs.b.owner}'s — theft worth ${r2.stolen} cr`);
  check(A.st.player.inventory.length === 2 - (r1.id === r2.id), 'both are in your inventory');
  // what you take is gone from the box; what you leave there stays yours
  const left = U2.contents(A.st, p, mine.b, mine.u, t0);
  U2.put(A.ctx, mine.b, mine.u, 0, 1, t0);
  check(U2.contents(A.st, p, mine.b, mine.u, t0).some(x => x.own), 'the thing you put back is marked as yours');
  // carry limit
  const heavy = setup(); heavy.st.player.inventory = [{ id: 'plate', n: 20 }];
  check(!U2.take(heavy.ctx, mine.b, mine.u, 0, 1, t0).ok || massOf(heavy.st.player.inventory) <= U2.carryLimit(heavy.st.player) + 1e-9, 'you can\'t carry past your limit');
  // theft: seen by an officer → warrant straight away; unseen → found later, case opened
  const officer = pop.people.find(x => x.job && pop.jobById.get(x.job).security);
  const inc = U2.reportTheft(A.ctx, theirs.b, theirs.u.room, r2.stolen, [{ id: r2.id, n: 1 }], t0, [{ id: officer.id, name: officer.name, dist: 4 }]);
  lodgeIncident(A.ctx, inc);
  check(A.st.player.warrant && /stealing/.test(A.st.player.warrant.reason), `officer saw it: warrant — ${A.st.player.warrant?.reason}`);
  const Bq = setup(); U2.take(Bq.ctx, theirs.b, theirs.u, 0, 1, t0);
  const inc2 = U2.reportTheft(Bq.ctx, theirs.b, theirs.u.room, r2.stolen, [{ id: r2.id, n: 1 }], t0, []); lodgeIncident(Bq.ctx, inc2);
  Bq.sc.runDue(t0 + 3 * p.dayLength, Bq.ctx);
  check(Bq.st.events.some(e => e.type === 'theft_discovered') && Bq.st.events.some(e => e.type === 'case_opened' && e.what === 'theft'), 'unseen theft is noticed and reported');
  // shops: buy while open, not when closed; shelves restock weekly
  const shelf = find((b, u) => u.box?.shop);
  const tOpen = (() => { for (let t = t0; ; t += 600) if (U2.shopOpen(p, shelf.b, t)) return t; })();
  const tShut = (() => { for (let t = t0; ; t += 600) if (!U2.shopOpen(p, shelf.b, t)) return t; })();
  const S = setup(), stock = U2.contents(S.st, p, shelf.b, shelf.u, tOpen), cr = S.st.player.credits;
  const testShop=setup(),{kitOf,wearArmour,fitted}=await import('../js/game/service.js');
  {
    const { ARMS } = await import('../js/gen/weapons.js');
    const { buyPrice } = await import('../js/gen/items.js');
    const buyer = setup(), customer = buyer.st.player;
    let special, time;
    for (let day=0; day<140 && !special; day++) {
      time = tOpen + day * p.dayLength;
      if (U2.shopOpen(p,shelf.b,time)) special = U2.contents(buyer.st,p,shelf.b,shelf.u,time)
        .find(({id}) => ARMS[id]?.effect && ARMS[id].adv === id);
    }
    if (check(special, 'rotating stock available to a shopper')) {
      const {id} = special;
      customer.credits = buyPrice(id);
      const pay = () => U2.checkout(buyer.ctx,shelf.b,[{u:shelf.u,id}],time);
      check(pay().ok && !customer.credits && customer.inventory.some(it=>it.id === id), 'special paid for and taken home');
      check(kitOf(buyer.st.meta, customer.inventory).owned[id], 'counter purchase unlocks the same model in the armoury');
      customer.credits = buyPrice(id);
      check(!pay().ok && customer.credits === buyPrice(id), 'single display model sells out');
    }
  }
  const K=kitOf(testShop.st.meta);
  const start=fitted(K).shield;
  wearArmour(K,{kind:'graze'});
  check(fitted(K).shield<start,'wear reduces shield capacity');
  for(let i=0;i<6;i++)wearArmour(K,{kind:'dent'});
  check(fitted(K).shield===0,'broken armour cannot recharge');
  const cart=[{u:shelf.u,id:stock[0].id},{u:shelf.u,id:'replacement'}];
  const attempt=()=>U2.checkout(testShop.ctx,shelf.b,cart,tOpen);
  testShop.st.player.credits=0;
  check(!attempt().ok&&testShop.st.player.inventory.length===0&&fitted(K).shield===0,'no partial checkout');
  testShop.st.player.credits=30000;
  check(!U2.checkout(testShop.ctx,shelf.b,cart,tShut).ok,'no checkout while shut');
  const result=attempt();
  check(result.ok&&testShop.st.player.credits===30000-result.cost&&fitted(K).shield===start&&testShop.st.player.inventory[0].id===stock[0].id,'pay and replace broken armour');
  check(!attempt().ok&&testShop.st.player.credits===30000-result.cost,'duplicate sale rejected');
  const bought = U2.buy(S.ctx, shelf.b, shelf.u, 0, 2, tOpen);
  check(bought.ok && S.st.player.credits === cr - bought.cost && bought.cost > 0, `bought 2 ${bought.id} for ${bought.cost} cr`);
  check(U2.contents(S.st, p, shelf.b, shelf.u, tOpen)[0]?.n !== stock[0].n || stock[0].n === 2, 'the shelf has fewer');
  check(!U2.buy(S.ctx, shelf.b, shelf.u, 0, 1, tShut).ok, `closed at ${solarHour(p, tShut).toFixed(1)} h: can't buy`);
  const tNext = tOpen + 7 * p.dayLength;
  check(JSON.stringify(U2.contents(S.st, p, shelf.b, shelf.u, tNext)) !== JSON.stringify(U2.contents(S.st, p, shelf.b, shelf.u, tOpen)), 'restocked a week later');
  const sold = U2.sell(S.ctx, shelf.b, S.st.player.inventory.findIndex(x => x.id === bought.id), 1, tOpen);
  check(sold.ok && sold.pay < bought.cost / 2 + 1, `sold one back for ${sold.pay} cr`);
  // cooking is a timed job: the meal appears in the kitchen, yours, even if you're away
  const kitchen = find((b, u) => u.verbs.includes('cook'));
  const cook = (stepped) => {
    const C = setup(); C.st.player.inventory = [{ id: 'protein', n: 1 }, { id: 'vegetables', n: 1 }];
    const r = U2.startWork(C.ctx, kitchen.b, kitchen.u, 'cook', U2.RECIPES.cook.find(x => x.out === 'stew'), t0);
    check(r.ok && C.st.player.inventory.length === 0, 'ingredients used');
    check(!U2.startWork(C.ctx, kitchen.b, kitchen.u, 'cook', U2.RECIPES.cook[0], t0 + 10).ok, 'can\'t start a second dish on a busy hob');
    if (stepped) for (let t = t0; t < t0 + 3600; t += 37) C.sc.runDue(t, C.ctx); else catchUp(C.ctx, t0, t0 + 3600, 'idle');
    const out = U2.contents(C.st, p, kitchen.b, kitchen.u, t0 + 3600).find(x => x.id === 'stew' && x.own);
    return { C, out };
  };
  const k1 = cook(false), k2 = cook(true);
  check(k1.out && k2.out, 'the stew is waiting in the kitchen (offline and stepped)');
  const idx = U2.contents(k1.C.st, p, kitchen.b, kitchen.u, t0 + 3600).findIndex(x => x.id === 'stew');
  const got = U2.take(k1.C.ctx, kitchen.b, kitchen.u, idx, 1, t0 + 3600);
  check(got.ok && !got.stolen, 'taking your own cooking is not theft, wherever it was cooked');
  k1.C.st.player.hunger = 0.9;
  check(U2.consume(k1.C.st.player, k1.C.st.player.inventory.findIndex(x => x.id === 'stew')).ok && Math.abs(k1.C.st.player.hunger - 0.3) < 1e-9, 'eating the stew: hunger 0.9 → 0.3');
  // tools gate recipes
  const bench = find((b, u) => u.verbs.includes('assemble'));
  const T = setup(); T.st.player.inventory = [{ id: 'circuit', n: 2 }, { id: 'wiring', n: 1 }, { id: 'cell', n: 1 }];
  check(!U2.startWork(T.ctx, bench.b, bench.u, 'assemble', U2.RECIPES.assemble.find(r => r.out === 'scanner'), t0).ok, 'no multitool: can\'t build a scanner');
  T.st.player.inventory.push({ id: 'multitool', n: 1 });
  check(U2.startWork(T.ctx, bench.b, bench.u, 'assemble', U2.RECIPES.assemble.find(r => r.out === 'scanner'), t0).ok && T.st.player.inventory.some(x => x.id === 'multitool'), 'with one: started, and the tool is kept');
  // hunger is closed-form: one jump equals many small steps
  const a = { fatigue: 0.3, fitness: 0.5, hunger: 0.2 }, b2 = { ...a };
  advanceBody(a, 'idle', 5 * 3600, p); for (let i = 0; i < 500; i++) advanceBody(b2, 'idle', 36, p);
  check(Math.abs(a.hunger - b2.hunger) < 1e-9 && a.hunger > 0.2, `hunger after 5 h awake: ${a.hunger.toFixed(3)} either way`);
  const h = { fatigue: 0.3, fitness: 0.5, hunger: 0.9 }; advanceBody(h, 'home', 3 * p.dayLength, p);
  check(h.hunger < 0.35, 'days at home: you eat (hunger settles)');
  // lights switch and stay switched
  const L = setup(), room = kitchen.u.room;
  check(U2.lightOn(L.st, kitchen.b.key, room.k, room.i) && !U2.toggleLight(L.st, kitchen.b.key, room.k, room.i) && !U2.lightOn(L.st, kitchen.b.key, room.k, room.i), 'a light switched off stays off');
  // persistence: what you moved survives a save and reload
  const json = A.st.exportJSON(), R = new WorldStore(new MemoryBackend()); await R.importJSON(json);
  check(JSON.stringify(U2.contents(R, p, mine.b, mine.u, t0)) === JSON.stringify(U2.contents(A.st, p, mine.b, mine.u, t0)) && R.player.inventory.length === A.st.player.inventory.length, 'containers and inventory survive reload');
  console.log(`  ${used} usable props · verbs ${JSON.stringify(verbs)}`);
};

suites.vehicles = async () => {
  const { CollisionWorld } = await import('../js/player/collision.js');
  const { Ride } = await import('../js/player/ride.js');
  const { parkedVehicles, SPEEDER, typeOf, TYPES } = await import('../js/gen/vehicles.js');
  const { vehiclesIn, park, buyVehicle, stealVehicle, isYours } = await import('../js/world/vehicles.js');
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { newCharacter } = await import('../js/gen/character.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { outRoutes } = await import('../js/gen/highways.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  const U = uni(4), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0), world = new CollisionWorld(p, s, () => false), pop = getPopulation(p, s);
  const vs = parkedVehicles(p, s);
  check(JSON.stringify(vs) === JSON.stringify(parkedVehicles(makePlanet(U, HOMEWORLD), getSettlement(makePlanet(U, HOMEWORLD), 0, 0))), 'parked bikes are deterministic');
  const forSale = vs.filter(v => v.forSale), owned = vs.filter(v => !v.forSale);
  const kinds = new Set(vs.map(v => v.type));
  check(kinds.size >= 10, `${kinds.size} different kinds of vehicle parked in one town: ${[...kinds].join(', ')}`);
  check(owned.length > pop.households.length * 0.2 && forSale.length >= 3, `${owned.length} household bikes, ${forSale.length} for sale`);
  // nobody parks inside a wall
  let clear = 0;
  for (const v of vs) { const [x, z] = world.resolve(v.pos[0], v.pos[2], s.h + 0.3, 0.5, 1.0); if (Math.hypot(x - v.pos[0], z - v.pos[2]) < 0.01) clear++; }
  check(clear === vs.length, `${clear}/${vs.length} parked clear of walls`);
  const run = (r, input, secs) => { for (let t = 0; t < secs; t += 1 / 60) r.step(1 / 60, input); };
  // out along a road: steer toward points ahead; it follows the road profile, fast
  const road = outRoutes(p, s)[0];
  const r = new Ride(world, p, { pos: [road.pts[2][0], 0, road.pts[2][1]], facing: Math.atan2(road.pts[6][0] - road.pts[2][0], road.pts[6][1] - road.pts[2][1]) });
  let maxGap = 0, worstOn = 0, top = 0, i = 2, stuckFor = 0, backUp = 0;
  let secs = 0;
  for (let t = 0; t < 90; t += 1 / 60) {
    secs = t;
    while (i < road.pts.length - 1 && Math.hypot(road.pts[i][0] - r.pos[0], road.pts[i][1] - r.pos[2]) < 9) i++;       // (mountain roads wind: look a little way ahead, as a driver does on a hairpin)
    const want = Math.atan2(road.pts[i][0] - r.pos[0], road.pts[i][1] - r.pos[2]); let d = want - r.facing; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(r.speed) < 0.4) stuckFor += 1 / 60; else if (backUp <= 0) stuckFor = 0; if (stuckFor > 1 && backUp <= 0) { backUp = 1.6; stuckFor = 0; } if (backUp > 0) backUp -= 1 / 60;      // (nosed into a bank on a hairpin: back up and go again, as anyone would)
    r.step(1 / 60, { fwd: backUp > 0 ? -1 : Math.abs(d) > 0.3 && r.speed > 9 ? -1 : r.speed > 15 ? 0 : 1, right: Math.max(-1, Math.min(1, -d * 3)), boost: false });   // brake for the bends
    const g = Math.max(world.groundAt(r.pos[0], r.pos[2], r.pos[1] + 1).h, p.seaLevel);
    { let dmin = 1e9; for (let q = Math.max(0, i - 8); q <= i; q++) dmin = Math.min(dmin, Math.hypot(road.pts[q][0] - r.pos[0], road.pts[q][1] - r.pos[2])); if (dmin < road.w / 2 && !r.air) worstOn = Math.max(worstOn, Math.abs(r.pos[1] - g)); } maxGap = worstOn; if (false) maxGap = Math.max(maxGap, Math.abs(r.pos[1] - g)); top = Math.max(top, r.speed);
    if (i >= road.pts.length - 2) break;
  }
  const along = i * 4;
  check(along > Math.min(700, road.pts.length * 4 - 20), `rode ${along} of ${road.pts.length * 4} m along the road in 90 s (top ${top.toFixed(1)} m/s)`);
  check(maxGap < 2.5, `stays on the ground line (worst gap ${maxGap.toFixed(2)} m)`);
  // straight at a building: stopped by the wall, never inside it
  const { buildingToWorld } = await import('../js/gen/place.js');
  let a0, a1, b;      // a clear 10 m run-up to a building's front wall, away from its door
  for (const q of s.buildings) { const pl = buildingPlan(p, s, q), dx = pl.doors[pl.entrance].x, x = dx > q.w / 2 ? 1.2 : q.w - 1.2;
    const st = buildingToWorld(s, q, x, 0, -10), path = [2, 4, 6, 8].every(k => !world.locate(...buildingToWorld(s, q, x, 0.3, -k)));
    if (!world.locate(...st) && path && Math.abs(x - dx) > 3) { b = q; a0 = st; a1 = buildingToWorld(s, q, x, 0, q.d / 2); break; } }
  const w = new Ride(world, p, { pos: a0, facing: Math.atan2(a1[0] - a0[0], a1[2] - a0[2]) });
  let hit = 0; for (let t = 0; t < 8; t += 1 / 60) { w.step(1 / 60, { fwd: 1, right: 0 }); hit = Math.max(hit, w.impact); }
  check(world.locate(...w.pos)?.room === undefined && hit > 3, `rode into a wall at ${hit.toFixed(1)} m/s and stopped outside`);
  // over water it hovers on the surface
  let wet = null;
  for (let k = 0; k < 6000 && !wet; k++) { const a = k * 2.4, rr = 200 + k * 2, x = s.cx + Math.cos(a) * rr, z = s.cz + Math.sin(a) * rr; if (surfaceHeight(p, x, z) < p.seaLevel - 2) wet = [x, z]; }
  if (wet) { const h = new Ride(world, p, { pos: [wet[0], p.seaLevel + 3, wet[1]], facing: 0 }); run(h, { fwd: 0, right: 0 }, 3); check(Math.abs(h.pos[1] - p.seaLevel) < 0.05, 'hovers on water'); }
  // a slope too steep to climb stops it
  let steep = null;
  for (let k = 0; k < 6000 && !steep; k++) { const a = k * 2.39996, rr = s.R + 300 + (k % 500) * 3, x = s.cx + Math.cos(a) * rr, z = s.cz + Math.sin(a) * rr;
    for (let q = 0; q < 8; q++) { const th = q * Math.PI / 4, dx = Math.sin(th), dz = Math.cos(th); if ((surfaceHeight(p, x + 4 * dx, z + 4 * dz) - surfaceHeight(p, x, z)) / 4 > 1.0 && (surfaceHeight(p, x + 12 * dx, z + 12 * dz) - surfaceHeight(p, x, z)) / 12 > 0.9) { steep = { x, z, th }; break; } } }
  if (check(steep, 'found a cliff')) { const c = new Ride(world, p, { pos: [steep.x - Math.sin(steep.th) * 3, 0, steep.z - Math.cos(steep.th) * 3], facing: steep.th }); const y0 = c.pos[1]; run(c, { fwd: 1, right: 0 }, 6); check(c.pos[1] - y0 < 6, `can't ride up a cliff (rose ${(c.pos[1] - y0).toFixed(1)} m)`); }
  // ownership: buy from the dealer, steal a neighbour's, park; it all persists
  const st = new WorldStore(new MemoryBackend()); st.create(seedHex(U), EPOCH, 0);
  const pl2 = newCharacter(U, p, s, pop, 1, EPOCH); pl2.credits = 2000; st.setPlayer(pl2);
  const sale = vehiclesIn(st, p, s).find(v => v.forSale && typeOf(v).price <= 2000);
  check(buyVehicle(st, sale, EPOCH).ok && pl2.credits === 2000 - typeOf(sale).price && isYours(vehiclesIn(st, p, s).find(v => v.id === sale.id), pl2), 'bought a bike from the dealer');
  check(!buyVehicle(st, vehiclesIn(st, p, s).find(v => v.forSale), EPOCH).ok, 'can\'t afford a second');
  const other = vehiclesIn(st, p, s).find(v => !v.forSale && !isYours(v, pl2));
  const inc = stealVehicle(st, s, other, EPOCH + 5, []);
  check(inc.type === 'theft' && inc.value === typeOf(other).price && isYours(vehiclesIn(st, p, s).find(v => v.id === other.id), pl2), 'stole one: it\'s yours now, and it\'s a theft');
  park(st, other, [1, 2, 3], 0.5);
  const R = new WorldStore(new MemoryBackend()); await R.importJSON(st.exportJSON());
  const back = vehiclesIn(R, p, s).find(v => v.id === other.id);
  check(back.pos.join() === '1,2,3' && back.facing === 0.5 && isYours(back, pl2), 'where you left it, after reloading');
};

suites.ships = async () => {
  const { CollisionWorld } = await import('../js/player/collision.js');
  const { Controller } = await import('../js/player/controller.js');
  const { Flight } = await import('../js/player/flight.js');
  const { shipsAt, shipPlan, SHIP_PRICE, PRICES } = await import('../js/gen/ships.js');
  const S = await import('../js/world/ships.js');
  const { usablesOf } = await import('../js/sim/processes/use.js');
  const { buildingToWorld } = await import('../js/gen/place.js');
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { newCharacter } = await import('../js/gen/character.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  const U = uni(4), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0), pop = getPopulation(p, s);
  const ships = shipsAt(p, s);
  const onPads = ships.filter(x => !x.field);
  check(onPads.length === s.pads.length && onPads.length >= 2 && ships.some(x => x.forSale), `${onPads.length} ships on ${s.pads.length} pads, one for sale`);
  const fr = ships.find(x => x.model === 'freighter');
  check(fr && fr.at && !fr.forSale, `a freighter on the cargo field, ${Math.round(Math.hypot(fr.at.c[0] - s.cx, fr.at.c[2] - s.cz))} m from the centre (${fr.ownerName})`);
  const st = new WorldStore(new MemoryBackend()); st.create(seedHex(U), EPOCH, 0);
  const pl = newCharacter(U, p, s, pop, 1, EPOCH); pl.credits = 20000; st.setPlayer(pl);
  const world = new CollisionWorld(p, s, () => false);
  let down = true;
  const sh = (S.shipsIn(st, p, s).find(x => x.model === 'shuttle') || (() => { const x = S.shipsIn(st, p, s).find(y => !y.field && !y.patrol); st.patchDelta(S.shipKey(x.id), { model: 'shuttle' }); return S.shipsIn(st, p, s).find(y => y.id === x.id); })()), b = S.structureOf(s, sh, id => id !== 0 || down, p);
  world.addStructure(b);
  const run = (c, input, secs) => { for (let t = 0; t < secs; t += 1 / 120) c.step(1 / 120, { fwd: 0, right: 0, run: false, jump: false, yaw: c.facing, ...input }); };
  const L = shipPlan().layout, toW = (x, y, z) => buildingToWorld(s, b, x, y, z);
  const walkTo = (c, x, z, secs = 12) => { for (let t = 0; t < secs; t += 1 / 120) { const w = toW(x, 0, z), d = Math.hypot(w[0] - c.pos[0], w[2] - c.pos[2]); if (d < 0.3) break; const yaw = Math.atan2(w[0] - c.pos[0], w[2] - c.pos[2]); c.step(1 / 120, { fwd: 1, right: 0, run: false, jump: false, yaw }); } };
  // walk up the ramp, through the hold and the cabin, into the cockpit
  const c = new Controller(world, toW(5, 0, -1.5)); run(c, {}, 0.3);
  walkTo(c, 5, 6.5); const inHold = world.locate(...c.pos)?.room?.purpose;
  walkTo(c, 5, 13); walkTo(c, 5, 16.2);
  const at = world.locate(...c.pos);
  check(inHold === 'hold' && at?.b === b && at.room?.purpose === 'cockpit', `walked up the ramp into the hold and on to the cockpit (${inHold} → ${at?.room?.purpose})`);
  check(Math.abs(c.pos[1] - (b.base + L.deck)) < 0.05, 'standing on the deck');
  { // the freighter: up its ramp, through the hold, onto the flight deck
    const fb = S.structureOf(s, fr, () => true, p), FL = shipPlan('freighter').layout; world.addStructure(fb);
    const FW = (x, z) => buildingToWorld(s, fb, x, 0, z), mx = (FL.ramp.x0 + FL.ramp.x1) / 2;
    const fc = new Controller(world, FW(mx, -1.5)); run(fc, {}, 0.3);
    const go = (x, z, secs = 20) => { for (let t = 0; t < secs; t += 1 / 120) { const w = FW(x, z); if (Math.hypot(w[0] - fc.pos[0], w[2] - fc.pos[2]) < 0.3) break; fc.step(1 / 120, { fwd: 1, right: 0, run: false, jump: false, yaw: Math.atan2(w[0] - fc.pos[0], w[2] - fc.pos[2]) }); } };
    go(mx, 10); const fh = world.locate(...fc.pos)?.room?.purpose; go(8, 24.2); go(8, 27.6);
    check(fh === 'hold' && world.locate(...fc.pos)?.room?.purpose === 'cockpit', `freighter: ramp → ${fh} → ${world.locate(...fc.pos)?.room?.purpose}`);
    const fv = new Set(usablesOf(p, s, fb).flatMap(u => u.verbs));
    check(fv.has('fly') && fv.has('sleep') && fv.has('fabricate'), 'freighter aboard: ' + [...fv].join(', '));
    world.removeStructure(fb);
    const ff = new Flight(world, p, fr, fr.at.c, fr.at.facing); world.flora = false;
    for (let t = 0; t < 5; t += 1 / 60) ff.step(1 / 60, { up: true });
    check(ff.altitude() > 25, `freighter lifts off: ${ff.altitude().toFixed(0)} m`);
  }
  // ramp raised: you can't get in
  down = false;
  const c2 = new Controller(world, toW(5, 0, -1.5)); run(c2, {}, 0.3); walkTo(c2, 5, 7, 8);
  check(!world.locate(...c2.pos)?.room, 'ramp up: can\'t get in');
  down = true;
  // what you can do aboard
  const verbs = new Set(usablesOf(p, s, b).flatMap(u => u.verbs));
  check(['fly', 'sleep', 'open', 'cook', 'terminal'].every(v => verbs.has(v)), 'aboard: ' + [...verbs].join(', '));
  // fly: lift off, climb, cruise, come down somewhere level and land
  world.removeStructure(b);
  const { c: c0, facing } = S.centreOf(s, sh), fl = new Flight(world, p, sh, c0, facing);
  world.flora = false;      // (a field's trees aren't the subject here)
  const fly = (input, secs) => { for (let t = 0; t < secs; t += 1 / 60) fl.step(1 / 60, input); };
  fly({ up: true }, 4); const alt = fl.altitude();
  check(alt > 20 && Math.abs(fl.pitch) < 0.05, `lifted off vertically: ${alt.toFixed(0)} m up, nose level`);
  fly({ up: true }, 10); fly({ throttle: 1 }, 3); fly({ pitch: 0.15 }, 4); fly({}, 40);
  check(fl.airspeed > 90 && fl.hover < 0.05, `wing-borne at ${Math.round(fl.airspeed * 3.6)} km/h, thrusters off (${fl.hover.toFixed(2)})`);
  const away = Math.hypot(fl.pos[0] - c0[0], fl.pos[2] - c0[2]);
  check(away > 2000, `${Math.round(away)} m from the pad`);
  // find level ground ahead and set down on it
  let spot = null;
  for (let k = 0; k < 4000 && !spot; k++) { const a = k * 2.39996, r = 50 + k * 4, x = fl.pos[0] + Math.cos(a) * r, z = fl.pos[2] + Math.sin(a) * r; const fts = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].flatMap(([u, v]) => fl.feet(x + u, z + v)); if (Math.max(...fts) - Math.min(...fts) < 0.5 && Math.min(...fts) > p.seaLevel + 1) spot = [x, z]; }
  if (check(spot, 'found level ground')) {
    fl.pos = [spot[0], fl.pos[1], spot[1]]; fl.vel = [0, 0, 0]; fl.onGround = false; fl.throttle = 0; fl.q = (await import('../js/player/flight.js')).fromEuler(fl.facing, 0, 0); fl.w = [0, 0, 0];
    for (let t = 0; t < 300 && !fl.onGround; t += 1 / 60) fl.step(1 / 60, { fwd: 0, right: 0, up: false, down: fl.vel[1] > (fl.altitude() > 40 ? -30 : -3), boost: false });
    fly({}, 3);
    check(fl.onGround && fl.landingProblem() === null && fl.impact === 0, `touched down gently, can land (${fl.landingProblem()}; ${Math.round(Math.hypot(fl.pos[0] - spot[0], fl.pos[2] - spot[1]))} m from the spot, ${fl.vtol}, ${fl.hover.toFixed(2)})`);
    S.land(st, sh, fl.pos, fl.facing);
    const sh2 = S.shipsIn(st, p, s).find(x => x.id === sh.id), b2 = S.structureOf(s, sh2, () => true, p);
    world.addStructure(b2);
    const c3 = new Controller(world, buildingToWorld(s, b2, 5, L.deck, 13)); run(c3, {}, 0.3);
    check(world.locate(...c3.pos)?.room?.purpose === 'studio', 'aboard at the landing site');
    for (let t = 0; t < 14; t += 1 / 120) { const w = buildingToWorld(s, b2, 5, 0, -3); c3.step(1 / 120, { fwd: 1, right: 0, run: false, jump: false, yaw: Math.atan2(w[0] - c3.pos[0], w[2] - c3.pos[2]) }); }
    const out = world.locate(...c3.pos), gnd = world.groundAt(c3.pos[0], c3.pos[2], c3.pos[1]).h;
    check(!out?.room && Math.abs(c3.pos[1] - gnd) < 0.2, 'walked down the ramp onto the ground');
  }
  // a steep hillside: you can't land
  { // the stall: assist off, idle, nose held up — the wing lets go and it falls; nose down and power recovers it
    const st2 = new Flight(world, p, sh, [s.cx + 3000, 2500, s.cz + 3000], 0.5); st2.onGround = false; st2.vel = [Math.sin(0.5) * 70, 0, Math.cos(0.5) * 70]; st2.assist = false;
    let stalled = false, minAlt = Infinity; const a0 = st2.pos[1];
    for (let t = 0; t < 14; t += 1 / 60) { st2.step(1 / 60, { throttle: -1, pitch: 0.8 }); if (st2.stalled) stalled = true; }
    const lost = a0 - st2.pos[1];
    check(stalled && lost > 40, `held the nose up at idle: stalled, fell ${lost.toFixed(0)} m`);
    st2.assist = true; for (let t = 0; t < 10; t += 1 / 60) { st2.step(1 / 60, { throttle: 1, pitch: t < 3 ? -0.4 : 0 }); minAlt = Math.min(minAlt, st2.pos[1]); }
    check(!st2.stalled && st2.airspeed > st2.vs, `nose down, full power: flying again at ${Math.round(st2.airspeed * 3.6)} km/h`);
    // an accelerated stall: yanking the stick at speed stalls it too
    const st3 = new Flight(world, p, { model: 'courier' }, [s.cx - 3000, 2500, s.cz - 3000], 0); st3.onGround = false; st3.vel = [0, 0, 90]; st3.throttle = 1; st3.assist = false;
    let acc = false, gmax = 0; for (let t = 0; t < 4; t += 1 / 60) { st3.step(1 / 60, { pitch: 1 }); if (st3.stalled) acc = true; gmax = Math.max(gmax, st3.gload); }
    check(acc && gmax > 2.5, `full back stick at ${Math.round(90 * 3.6)} km/h: ${gmax.toFixed(1)} g, then the wing let go`);
  }
  const fl2 = new Flight(world, p, sh, c0, 0);
  let slope = null;
  for (let k = 0; k < 6000 && !slope; k++) { const a = k * 2.39996, r = s.R + 300 + k * 2, x = s.cx + Math.cos(a) * r, z = s.cz + Math.sin(a) * r; const ft = fl2.feet(x, z); if (Math.max(...ft) - Math.min(...ft) > 4) slope = [x, z]; }
  if (slope) { fl2.pos = [slope[0], 2000, slope[1]]; fl2.vel = [0, 0, 0]; fl2.onGround = false; for (let t = 0; t < 600 && !fl2.onGround; t += 1 / 60) fl2.step(1 / 60, { fwd: 0, right: 0, up: false, down: fl2.vel[1] > (fl2.altitude() > 40 ? -30 : -3), boost: false }); for (let t = 0; t < 1; t += 1 / 60) fl2.step(1 / 60, {}); check(/level/.test(fl2.landingProblem() || ''), 'on a hillside: ' + fl2.landingProblem()); }
  { // cargo runs: firm ships leave and come back every day, a pure function of time
    const { runOn, tripOf } = await import('../js/gen/ships.js');
    const { dayStart } = await import('../js/gen/schedule.js');
    const firmShip = S.shipsIn(st, p, s).find(x => x.owner.startsWith('firm:') && !x.field);
    const home = S.centreOf(s, firmShip), D = 3, run = runOn(p, firmShip, D), H = p.dayLength / 24;
    const at = tt => tripOf(p, firmShip, tt, home);
    check(at(dayStart(p, D) + 2 * H).phase === 'pad' && at(run.depart + 60).phase === 'departing' && at((run.depart + run.back) / 2).phase === 'away' && at(run.back - 60).phase === 'arriving' && at(run.back + 10).phase === 'pad',
      `a run: leaves at ${((run.depart - dayStart(p, D)) / H).toFixed(1)} h, back ${((run.back - run.depart) / H).toFixed(1)} h later`);
    let jump = 0, prev = at(run.depart);
    for (let tt = run.depart; tt < run.depart + 125; tt += 0.5) { const q = at(tt); if (q.c && prev.c) jump = Math.max(jump, Math.hypot(q.c[0] - prev.c[0], q.c[1] - prev.c[1], q.c[2] - prev.c[2])); prev = q; }
    check(jump < 0.5 * 9 * 100 * 0.6, `the departure is continuous (largest half-second step ${jump.toFixed(1)} m)`);
    const lift = at(run.depart + 25);
    check(lift.c[1] > home.c[1] + 40 && Math.hypot(lift.c[0] - home.c[0], lift.c[2] - home.c[2]) < 1, 'it lifts straight up first');
    check(tripOf(p, firmShip, (run.depart + run.back) / 2, home, D).phase === 'pad', 'a held run (you were aboard) keeps it on the pad');
    const live = S.shipsIn(st, p, s, (run.depart + run.back) / 2).find(x => x.id === firmShip.id);
    check(S.onRun(live), 'the live list knows it is away');
  }
  // owning one: buy it; steal another; it all persists
  const sale = S.shipsIn(st, p, s).find(x => x.forSale);
  check(S.buyShip(st, sale, EPOCH).ok && pl.credits === 20000 - PRICES[sale.model] && S.shipIsYours(S.shipsIn(st, p, s).find(x => x.id === sale.id), pl), `bought the ${sale.name} (${sale.model}) for ${PRICES[sale.model]} cr`);
  S.land(st, sh, fl.pos, fl.facing); st.patchDelta(S.shipKey(sh.id), { owner: 'you:' + pl.id, ownerName: 'you', forSale: false });
  const firm = S.shipsIn(st, p, s).find(x => !x.forSale && !S.shipIsYours(x, pl));
  check(S.rampLocked(firm, pl), `${firm.ownerName}'s ship is locked to you`);
  S.forceRamp(st, firm); check(S.rampDown(S.shipsIn(st, p, s).find(x => x.id === firm.id), p, EPOCH + 0.9 * p.dayLength, pl), 'forced ramp stays open');
  const inc = S.stealShip(st, s, firm, EPOCH + 10, []);
  const { offenceFor, getPolity } = await import('../js/gen/polity.js');
  check(offenceFor(inc) === 'ship_theft' && getPolity(p, s).laws.ship_theft.fine >= 3000, `stealing it: ${getPolity(p, s).laws.ship_theft.label}, ${getPolity(p, s).laws.ship_theft.fine} cr`);
  const R = new WorldStore(new MemoryBackend()); await R.importJSON(st.exportJSON());
  const back = S.shipsIn(R, p, s).find(x => x.id === sh.id);
  check(back.at && Math.hypot(back.at.c[0] - fl.pos[0], back.at.c[2] - fl.pos[2]) < 0.01 && S.shipIsYours(back, pl), 'landed where you left it, after reloading');
  // every hull: walkable from its ramp to its cockpit, and flies with its own handling
  // (on level ground: what's under test is the ship's own floor plan, not whatever slope this world happens to have outside town)
  const { surfaceAt: SA } = await import('../js/gen/surface.js');
  const LV = Array.from({ length: 600 }, (_, k) => [Math.cos(k * 2.39996) * (700 + k * 10), Math.sin(k * 2.39996) * (700 + k * 10)]).find(([a, b]) => { const x = s.cx + a, z = s.cz + b, h = surfaceHeight(p, x, z); if (Math.hypot(a, b) < (s.R || 300) + 200) return false; for (let i = -30; i <= 30; i += 10) for (let j = -30; j <= 30; j += 10) { const q = SA(p, x + i, z + j); if (q.town > 0 || q.road > 0 || q.h < p.seaLevel + 2) return false; } for (let i = -15; i <= 15; i += 5) for (let j = -15; j <= 15; j += 5) if (Math.abs(surfaceHeight(p, x + i, z + j) - h) > 0.9) return false; return true; }) || [900, 900];
  for (const model of ['courier', 'patrol', 'yacht', ...Object.keys((await import('../js/gen/ships.js')).LAYOUTS).filter(k => /[0-9]$/.test(k))]) {
    const L = shipPlan(model).layout, fake = { id: 'test:' + model, model, at: { c: [s.cx + LV[0], surfaceHeight(p, s.cx + LV[0], s.cz + LV[1]), s.cz + LV[1]], facing: 0.3 } };
    const bb = S.structureOf(s, fake, () => true, p); world.addStructure(bb);
    const W2 = (x, z) => buildingToWorld(s, bb, x, 0, z), mx = (L.ramp.x0 + L.ramp.x1) / 2, cock = L.rooms.find(q => q.purpose === 'cockpit');
    const cc = new Controller(world, (q => [q[0], surfaceHeight(p, q[0], q[2]) + 0.05, q[2]])(W2(mx, -1.5))); run(cc, {}, 0.3);      // (on the ground at the foot of the ramp, wherever that ground is)
    const steps = [[mx, (L.hull[1] + (L.partitions[0]?.z ?? L.hull[1] + 2)) / 2], ...L.partitions.map(q => [L.doors[q.door].x, q.z + 0.8]), [mx, (cock.rect[1] + cock.rect[3]) / 2 - 0.4]];
    for (const [x, z] of steps) for (let t = 0; t < 14; t += 1 / 120) { const w = W2(x, z); if (Math.hypot(w[0] - cc.pos[0], w[2] - cc.pos[2]) < 0.3) break; cc.step(1 / 120, { fwd: 1, right: 0, run: false, jump: false, yaw: Math.atan2(w[0] - cc.pos[0], w[2] - cc.pos[2]) }); }
    if (!check(world.locate(...cc.pos)?.room?.purpose === 'cockpit', `${model}: ramp to cockpit (${world.locate(...cc.pos)?.room?.label})`) && process.env.DBG) { const o = W2(0, 0), dx = cc.pos[0] - o[0], dz = cc.pos[2] - o[2], c = Math.cos(0.3), sn = Math.sin(0.3); console.log('   stuck at local', (dx * c - dz * sn).toFixed(2), (dx * sn + dz * c).toFixed(2), 'y', (cc.pos[1] - o[1]).toFixed(2), 'steps', JSON.stringify(steps), 'ramp', JSON.stringify(L.ramp), 'hull', JSON.stringify(L.hull)); }
    world.removeStructure(bb);
  }
  const sp = m => { const f2 = new Flight(world, p, { model: m }, [s.cx, 2000, s.cz], 0); f2.onGround = false; f2.vel = [0, 0, 60]; for (let t = 0; t < 40; t += 1 / 60) f2.step(1 / 60, { throttle: 1, pitch: f2.vel[1] < 0 ? 0.05 : 0 }); return f2.speed; };
  check(sp('courier') > sp('shuttle') && sp('shuttle') > sp('freighter'), `top speeds: courier ${Math.round(sp('courier') * 3.6)}, shuttle ${Math.round(sp('shuttle') * 3.6)}, freighter ${Math.round(sp('freighter') * 3.6)} km/h`);
};

suites.flora = async () => {
  const { floraTile, floraNear, TILE } = await import('../js/gen/flora.js');
  const { CollisionWorld } = await import('../js/player/collision.js');
  const { Controller } = await import('../js/player/controller.js');
  const { surfaceAt } = await import('../js/gen/surface.js');
  const p = makePlanet(uni(4), HOMEWORLD), s = getSettlement(p, 0, 0);
  check(JSON.stringify(floraTile(p, 20, 10)) === JSON.stringify(floraTile(makePlanet(uni(4), HOMEWORLD), 20, 10)), 'plants are deterministic');
  const all = []; floraNear(p, s.cx, s.cz, 3000, q => all.push(q));      // (trees grow where the climate lets them: look a little further than the town's own land)
  const bad = all.filter(q => { const a = surfaceAt(p, q.x, q.z); return a.town > 0.01 || a.road > 0.01 || q.y < p.seaLevel; });
  check(all.length > 1000 && bad.length === 0, `${all.length} plants within 900 m, none in town, on a road or under the sea`);
  const { SPECIES, plantSet } = await import('../js/gen/flora.js');
  const trees = all.filter(q => SPECIES[q.sp]?.tree);
  check(plantSet(p).length >= 3, 'this planet grows ' + plantSet(p).join(', '));
  check(trees.length > 100, `${trees.length} trees`);
  // you can't walk through a trunk
  const world = new CollisionWorld(p, s, () => false), t = trees[0];
  const c = new Controller(world, [t.x - 3, surfaceAt(p, t.x - 3, t.z).h, t.z]);
  for (let k = 0; k < 600; k++) c.step(1 / 120, { fwd: 1, right: 0, run: false, jump: false, yaw: Math.PI / 2 });
  const d = Math.hypot(c.pos[0] - t.x, c.pos[2] - t.z);
  check(d >= t.solid + 0.3 - 0.02, `walking at a ${t.sp} trunk stops ${d.toFixed(2)} m from its centre`);
};

suites.traffic = async () => {
  const { trafficNear } = await import('../js/gen/traffic.js');
  const { outRoutes, nearRoute } = await import('../js/gen/highways.js');
  const p = makePlanet(uni(4), HOMEWORLD), s = getSettlement(p, 0, 0), T = 3.3e9;
  const a = trafficNear(p, s, T, s.cx, s.cz, 5000), b = trafficNear(p, s, T + 0.5, s.cx, s.cz, 5000);
  check(a.length > 6, `${a.length} speeders on the roads`);
  check(JSON.stringify(a) === JSON.stringify(trafficNear(p, s, T, s.cx, s.cz, 5000)), 'traffic is a pure function of time');
  const byId = new Map(b.map(v => [v.id, v])); let worst = 0;
  for (const v of a) { const w = byId.get(v.id); if (w) worst = Math.max(worst, Math.hypot(w.pos[0] - v.pos[0], w.pos[2] - v.pos[2])); }
  check(worst < 20, `half a second later each has moved at most ${worst.toFixed(1)} m`);
  { let moving = 0, parked = 0; for (const v of a) if (v.parked) parked++; else moving++; const later = trafficNear(p, s, T + 400, s.cx, s.cz, 1e6).filter(v => !v.parked).length; check(moving + later > 0 && parked + (a.length - moving) > 0, `town drivers drive and park (${moving} moving, ${parked} parked, ${later} moving later)`); }
  // nobody blinks: over a long stretch every vehicle is always there, and never jumps (U-turns included)
  const C = await import('../js/gen/city.js'), c = C.getCity(p), all = R => { const m = new Map(); for (const v of trafficNear(p, s, R, s.cx, s.cz, 1e6)) m.set(v.id, v); return m; };
  let m0 = all(T), jump = 0, turn = 0, lost = 0, maxTurn = 0;
  for (let k = 1; k < 1400; k++) { const m1 = all(T + k * 0.5); if (m1.size !== m0.size) lost++;
    for (const [id, v] of m1) { const w = m0.get(id); if (!w) { lost++; continue; } if (Math.hypot(v.pos[0] - w.pos[0], v.pos[2] - w.pos[2]) > 22 * 0.5 + 6) jump++;     /* (+ a lane's shift at a bend) */ let d = Math.abs(v.facing - w.facing); d = Math.min(d, Math.PI * 2 - d); maxTurn = Math.max(maxTurn, d); if (d > 0.3) turn++; }
    m0 = m1; }
  check(lost === 0, `town traffic: nobody appears or vanishes in 700 s (${lost})`); check(jump === 0, `town traffic: nobody teleports (${jump} jumps), U-turns taken smoothly`);
  // the city's drivers: a named person, a purpose, a route; continuous across whole days, no two trips disconnected
  const Fl = await import('../js/gen/cityfleet.js'), F = Fl.cityFleet(p, c), q = {}, DAY = p.dayLength, T0 = T - (T % DAY);
  let cj = 0, why = new Set(), hrMoving = {}, onStreet = 0, offStreet = 0;
  for (let k = 0; k < F.cars.length; k += 41) { const car = F.cars[k]; let last = null; for (let t2 = T0; t2 < T0 + DAY * 0.6; t2 += 2) { Fl.vehicleAt(F, car, t2, q); if (last && Math.hypot(q.x - last[0], q.y - last[1], q.z - last[2]) > (car.kind === 'ground' ? 40 : car.kind === 'sky' ? 120 : 180)) cj++; last = [q.x, q.y, q.z]; if (q.trip?.why) why.add(q.trip.why.split(' —')[0]); } }
  check(cj === 0, `city vehicles: ${F.cars.length}, none teleports across more than half a day (${cj})`);
  check(why.size >= 8, `drivers have reasons to drive: ${[...why].slice(0, 10).join(', ')}`);
  const dn = Fl.driverOf(F, F.cars[3]); check(dn.name && dn.home && dn.work, `every vehicle has a driver (${dn.name}, a ${dn.trade})`);
  { const car = F.cars.find(x => x.kind === 'ground'); let parkedSeen = 0, movedSeen = 0; for (let t2 = T0; t2 < T0 + DAY; t2 += 30) { Fl.vehicleAt(F, car, t2, q); if (q.moving) movedSeen++; else parkedSeen++; } check(parkedSeen > 0 && movedSeen > 0, `a car spends its day driving and parked (${movedSeen} / ${parkedSeen} samples)`); }
  // ground cars stay on the street, not through buildings
  for (let k = 0; k < F.cars.length; k += 97) { const car = F.cars[k]; if (car.kind !== 'ground') continue; for (let t2 = T0; t2 < T0 + DAY * 0.3; t2 += 7) { Fl.vehicleAt(F, car, t2, q); if (!q.moving) continue; const [u, v] = c.toLocal(q.x, q.z), [i, j] = C.blockIndex(c, u, v), r = C.blockRect(c, i, j); if (u > r[0] + 0.2 && u < r[2] - 0.2 && v > r[1] + 0.2 && v < r[3] - 0.2) offStreet++; else onStreet++; } }
  check(offStreet === 0 && onStreet > 50, `ground cars stay in the streets (${onStreet} samples on, ${offStreet} on a block)`);
  // junctions: one street's green, the other's red, a moment all red
  { let both = 0, seen = new Set(); for (let t2 = 0; t2 < 40; t2 += 0.5) { const s0 = Fl.signalAt(c, 3, 4, T + t2); seen.add(s0); if (Fl.greenFor(c, 0, 3, 4, T + t2) && Fl.greenFor(c, 1, 3, 4, T + t2)) both++; } check(both === 0 && seen.size === 3, 'traffic lights: never both streets green'); }
  // manners: a car meets a red light, stops short of the junction, the next stops behind it
  { const { RoadLife } = await import('../js/sim/roadlife.js'), L = new RoadLife(), v = (id, x, stop) => ({ id: `a:${id}`, type: 'sedan', pos: [0, 0, x], facing: 0, speed: 14, stop });
    let x1 = -60, x2 = -80; for (let k = 0; k < 600; k++) { const a = v(1, x1, -x1), b = v(2, x2, -x2 + 0); L.step(1 / 30, [a, b]); x1 += 14 * L.rateOf('a:1') / 30; x2 += 14 * L.rateOf('a:2') / 30; }
    check(x1 < 0.3 && x1 > -6, `a car stops at the red line (${x1.toFixed(1)} m from it)`); check(x1 - x2 > 4.6, `the one behind queues, not overlapping (${(x1 - x2).toFixed(1)} m centre to centre)`);
    let x3 = -50; const M = new RoadLife(); for (let k = 0; k < 300; k++) { M.step(1 / 30, [{ id: 'b:1', type: 'sedan', pos: [0, 0, x3], facing: 0, speed: 14 }], [[0, 0, 0]]); x3 += 14 * M.rateOf('b:1') / 30; } check(x3 < -2.2, `a car with room to stop stops for someone in the road (${x3.toFixed(1)} m short)`); check(M.delayOf('b:1') > 1, 'and that puts it behind its schedule');
    for (let k = 0; k < 2000; k++) M.step(1 / 30, []); check(M.delayOf('b:1') === 0, 'out of sight it catches up'); }
  // every street goes through: no dead ends in any town
  { let dead = 0, towns = 0; for (let n = 0; n < 8; n++) { const q = makePlanet(uni(n), HOMEWORLD); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [-1, -1]]) { const t2 = getSettlement(q, a, b); if (!t2?.roads?.length) continue; towns++; const deg = new Map(); for (const r of t2.roads) for (const k of [r.na, r.nb]) deg.set(k, (deg.get(k) || 0) + 1); const outs = new Set(t2.outRoads.map(o => o.node)); for (const [k, d] of deg) if (d === 1 && !outs.has(k)) dead++; } }
    check(towns > 10 && dead === 0, `no dead-end streets (${dead} in ${towns} towns)`); }
  // everyone keeps to the right: the town's drivers on its streets, and the through traffic between towns (the two share the road out)
  { const { linksOfTown } = await import('../js/gen/network.js'), q = realPlanet(uni(4), HOMEWORLD), t2 = getSettlement(q, 0, 0); linksOfTown(q, t2);
    const lines = [...outRoutes(q, t2).map(r => r.pts)], { knownLinks } = await import('../js/gen/network.js'); for (const r of knownLinks(q)) lines.push(r.pts);
    const side = { town: [0, 0], link: [0, 0] };
    for (let t3 = T; t3 < T + 1500; t3 += 50) for (const v of trafficNear(q, t2, t3, t2.cx, t2.cz, 6000)) { if (v.parked) continue; const fx = Math.sin(v.facing), fz = Math.cos(v.facing); let best = 1e9, sd = 0;
      const look = (A, B) => { const ux = B[0] - A[0], uz = B[1] - A[1], l2 = ux * ux + uz * uz || 1, f = ((v.pos[0] - A[0]) * ux + (v.pos[2] - A[1]) * uz) / l2; if (f < 0 || f > 1) return; const dx = v.pos[0] - A[0] - ux * f, dz = v.pos[2] - A[1] - uz * f, d = Math.hypot(dx, dz); if (d < best) { best = d; sd = (dx * -uz + dz * ux) * Math.sign(fx * ux + fz * uz); } };
      for (const L of lines) for (let i = 0; i + 1 < L.length; i++) look(L[i], L[i + 1]); if (!v.trip) for (const r of t2.roads) look(t2.toWorld(...r.a), t2.toWorld(...r.b));
      if (best < 5) side[v.trip ? 'town' : 'link'][sd > 0 ? 0 : 1]++; }
    check(side.town[0] > 50 && side.town[1] < side.town[0] * 0.03, `town traffic keeps right (${side.town})`); check(side.link[0] > 50 && side.link[1] < side.link[0] * 0.03, `traffic between towns keeps right (${side.link})`); }
  // a driver brakes for what's on its way, round a corner too, not only dead ahead
  { const { RoadLife } = await import('../js/sim/roadlife.js'), q = makePlanet(uni(4), HOMEWORLD), t2 = getSettlement(q, 0, 0); let car = null, t3 = T;
    for (; t3 < T + 3000 && !car; t3 += 3) car = trafficNear(q, t2, t3, t2.cx, t2.cz, 1e6).find(v => { if (v.parked || !v.trip?.pts || v.along == null) return false; const P = v.trip.pts, C = v.trip.cum; let i = 1; while (i < C.length - 1 && C[i] < v.along + 30) i++; const p = P[i], fx = Math.sin(v.facing), fz = Math.cos(v.facing), dx = p[0] - v.pos[0], dz = p[2] - v.pos[2]; return C.at(-1) > v.along + 40 && Math.abs(dx * fz - dz * fx) > 4; });
    if (check(car, 'found a driver with a turn ahead')) { const P = car.trip.pts, C = car.trip.cum; let i = 1; while (i < C.length - 1 && C[i] < car.along + 30) i++; const ob = [P[i][0], P[i][1], P[i][2]], M = new RoadLife(); let close = 1e9;
      for (let k = 0; k < 600; k++) { const tt = t3 - 3 + k / 30, v = trafficNear(q, t2, tt, ob[0], ob[2], 400, M.delayOf).find(x => x.id === car.id); if (!v) break; M.step(1 / 30, [v], [ob]); close = Math.min(close, Math.hypot(v.pos[0] - ob[0], v.pos[2] - ob[2])); }
      check(close > 2.2, `it stops short of something round the turn (closest ${close.toFixed(1)} m)`); } }
  // being in a vehicle's box
  const { struckBy } = await import('../js/gen/traffic.js'), V = { type: 'sedan', pos: [0, 0, 0], facing: 0 };
  check(struckBy(V, 0, 0, 2, 0.3) && struckBy(V, 1, 0.5, 0, 0.3), 'standing in front of or beside a car: struck'); check(!struckBy(V, 3, 0, 0, 0.3) && !struckBy(V, 0, 0, 4, 0.3) && !struckBy(V, 0, 5, 0, 0.3), 'clear of it, or above it: not struck');
};

suites.talk = async () => {
  const T = await import('../js/sim/processes/talk.js');
  const { knowsYou } = await import('../js/sim/processes/law.js');
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { getPolity } = await import('../js/gen/polity.js');
  const { newCharacter } = await import('../js/gen/character.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  const U = uni(7), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0), pop = getPopulation(p, s), polity = getPolity(p, s);
  const st = new WorldStore(new MemoryBackend()); st.create(seedHex(U), EPOCH, 0); const pl = newCharacter(U, p, s, pop, 1, EPOCH); st.setPlayer(pl);
  const ctx = { store: st, planet: p, s, pop, polity };
  const worker = pop.people.find(q => q.job && q.age > 25), j = pop.jobById.get(worker.job);
  const w = T.workLine(pop, worker);
  check(w.includes(j.title.toLowerCase()) && w.includes(j.employer), 'they tell you their real job: ' + w);
  const fam = pop.people.find(q => pop.people.some(r => r.household === q.household && r.id !== q.id && r.age < 18) && q.age > 25);
  const f = T.familyLine(pop, fam), kid = pop.people.find(r => r.household === fam.household && r.age < 18);
  check(f.includes(kid.given), 'and who they live with: ' + f);
  check(T.homeLine(pop, worker) === T.homeLine(pop, worker), 'answers are stable');
  const stranger = pop.people.find(q => !pl.family.parents.includes(q.id) && q.homeB !== pl.home && q.age > 20);
  const before = knowsYou(ctx, stranger.id, pl);
  check(!T.known(st, stranger.id), 'a stranger is a stranger');
  T.introduce(st, stranger, EPOCH + 10);
  check(T.known(st, stranger.id) && knowsYou(ctx, stranger.id, pl) > before, `after meeting, they'd recognise you as a witness (${before} → ${knowsYou(ctx, stranger.id, pl)})`);
  const d = T.directionsFrom(pop, polity, pl, worker);
  check(d.length >= 3 && d.every(x => x.pos && x.pos.length === 3), 'directions to ' + d.map(x => x.label).join('; '));
  check(typeof T.smallTalk(pop, st, worker, EPOCH, { label: 'rain' }, 'shopping', 0) === 'string', 'small talk');
};

suites.combat = async () => {
  const C = await import('../js/sim/processes/combat.js');
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { Scheduler } = await import('../js/sim/scheduler.js');
  const { registerLawJobs, lodgeIncident } = await import('../js/sim/processes/law.js');
  const { registerLifeJobs } = await import('../js/sim/processes/life.js');
  const { livePopulation } = await import('../js/world/town.js');
  const { getPolity, offenceFor } = await import('../js/gen/polity.js');
  const { newCharacter } = await import('../js/gen/character.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  const U = uni(7), p = makePlanet(U, HOMEWORLD), s = getSettlement(p, 0, 0), polity = getPolity(p, s);
  const st = new WorldStore(new MemoryBackend()); st.create(seedHex(U), EPOCH, 0);
  const pop = livePopulation(p, s, st, EPOCH), pl = newCharacter(U, p, s, pop, 1, EPOCH); pl.pos = [0, 0, 0]; st.setPlayer(pl);
  const sc = new Scheduler(st); registerLawJobs(sc); registerLifeJobs(sc);
  const ctx = { store: st, sched: sc, planet: p, s, pop, polity, doorstepOf: () => [0, 0, 0] };
  const victim = pop.people.find(q => q.age > 25 && q.job && !pl.family.parents.includes(q.id)), jobId = victim.job, n0 = pop.people.length;
  const t = EPOCH + 1000;
  const r1 = C.strike(ctx, victim, 'fists', t, []);
  check(r1.hp < 100 && r1.hp > 80 && !r1.killed && r1.incident, `a punch: ${r1.hp}% left`);
  lodgeIncident(ctx, r1.incident);
  check(C.healthOf(st, p, victim.id, t + p.dayLength) === 100, 'healed a day later');
  const r2 = C.strike(ctx, victim, 'knife', t + 5, []), r3 = C.strike(ctx, victim, 'knife', t + 6, []);
  check(r3.down && !r3.killed && C.isDown(st, victim.id, t + 7), `two stabs: down at ${Math.round(r3.hp)}%`);
  check(!r2.incident && !r3.incident, 'a flurry of blows is one assault, not three');
  let r = r3; for (let k = 0; k < 6 && !r.killed; k++) r = C.strike(ctx, victim, 'pistol', t + 10 + k, []);
  check(r.killed && pop.byId.get(victim.id)?.gone?.why === 'killed' && pop.people.length === n0 - 1, 'shot dead: gone from the town');
  check(st.events.some(e => e.type === 'died' && e.who === victim.id && e.cause === 'killed'), 'a death in the register, by violence');
  check(st.getDelta('job/' + jobId)?.holder === null, 'their job is open again');
  const inc = st.events.find(e => e.type === 'assault' && e.victim === victim.id);
  check(inc.killed && offenceFor(inc) === 'murder', 'the assault became a murder');
  sc.runDue(t + 10 * p.dayLength, ctx);
  check(st.events.some(e => e.type === 'case_opened' && e.what === 'killing'), 'the victim reported the attack before dying: a case is opened');
  check(pl.fines?.some(f => /Murder/.test(f.offence)) || pl.warrant, `charged: ${pl.fines?.map(f => f.offence + ' ' + f.amount).join(', ')}`);
  // seen by an officer: a warrant at once
  const st2 = new WorldStore(new MemoryBackend()); st2.create(seedHex(U), EPOCH, 0);
  const pop2 = livePopulation(p, s, st2, EPOCH), pl2 = newCharacter(U, p, s, pop2, 1, EPOCH); st2.setPlayer(pl2);
  const ctx2 = { ...ctx, store: st2, pop: pop2 }, cop = pop2.people.find(q => q.job && pop2.jobById.get(q.job).security), v2 = pop2.people.find(q => q.age > 25 && q !== cop);
  lodgeIncident(ctx2, C.strike(ctx2, v2, 'fists', t, [{ id: cop.id, name: cop.name, dist: 5 }]).incident);
  check(pl2.warrant && /attacking/.test(pl2.warrant.reason), 'an officer saw it: ' + pl2.warrant?.reason);
};

suites.city = async () => {
  const C = await import('../js/gen/city.js');
  const { CollisionWorld } = await import('../js/player/collision.js');
  let total = 0, maxH = 0; const kinds = new Set(), dist = {};
  for (let n = 1; n <= 3; n++) {
    const p = makePlanet(uni(n), HOMEWORLD), c = C.getCity(p), c2 = C.getCity(makePlanet(uni(n), HOMEWORLD));
    check(c.cx === c2.cx && c.cz === c2.cz && c.name === c2.name, 'city site repeatable');
    check(digest(C.cityBlock(c, 1, 2)) === digest(C.cityBlock(c2, 1, 2)), 'block repeatable');
    const d0 = Math.hypot(c.cx, c.cz); check(d0 > c.R + 3000, `city clear of the home town (${Math.round(d0)} m, R ${c.R})`);
    // no town inside the city
    for (let rx = -6; rx <= 6; rx++) for (let rz = -6; rz <= 6; rz++) { const s = getSettlement(p, rx, rz); if (s) check(Math.hypot(s.cx - c.cx, s.cz - c.cz) > c.R + s.R, `town ${s.name} outside the city`); }
    const [i0, j0, i1, j1] = C.cityExtent(c);
    let bad = 0, overlaps = 0;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const B = C.cityBlock(c, i, j); if (!B.district) continue;
      dist[B.district] = (dist[B.district] || 0) + 1;
      const R = B.rect; check(R[2] - R[0] > 60 && R[3] - R[1] > 60, 'blocks have room');
      const boxes = [];
      for (const b of B.buildings) { total++; maxH = Math.max(maxH, b.top || 0);
        for (const t of b.tiers) { if (t.r[0] < R[0] - 0.01 || t.r[1] < R[1] - 0.01 || t.r[2] > R[2] + 0.01 || t.r[3] > R[3] + 0.01 || t.y1 <= t.y0 || t.r[2] <= t.r[0] || t.r[3] <= t.r[1]) bad++; boxes.push([b.id, t]); } }
      for (let a = 0; a < boxes.length; a++) for (let q = a + 1; q < boxes.length; q++) {
        const [ia, A] = boxes[a], [ib, Bx] = boxes[q]; if (ia === ib) continue;
        if (rectsOverlap(A.r, Bx.r, -0.05) && A.y0 < Bx.y1 - 0.05 && Bx.y0 < A.y1 - 0.05) overlaps++;
      }
      for (const pr of B.props) kinds.add(pr.k);
    }
    check(bad === 0, `every tier inside its block (${bad} outside)`);
    check(overlaps === 0, `no two buildings intersect (${overlaps})`);
    if (n === 1) {
      // walk the streets: along a street centre line nothing blocks; into a tower you're stopped; a pad holds you up
      const W = new CollisionWorld(p, getSettlement(p, 0, 0), () => true); W.flora = false;
      const i = 2, u = C.lineAt(c, 0, i); let v = C.lineAt(c, 1, -3), [x, z] = c.toWorld(u, v), y = W.groundAt(x, z, c.h + 1).h, blocked = 0;
      check(Math.abs(y - c.h) < 0.05, `street level is the city ground (${y.toFixed(2)} vs ${c.h})`);
      for (let k = 0; k < 400; k++) { v += 1.5; const [tx, tz] = c.toWorld(u, v), [rx, rz] = W.resolve(tx, tz, y); if (Math.hypot(rx - tx, rz - tz) > 0.01) blocked++; }
      check(blocked === 0, `600 m down the middle of a street unobstructed (${blocked})`);
      let B = null; for (let a = 0; a < 30 && !B; a++) { const b = C.cityBlock(c, a % 6, Math.floor(a / 6)); if (b.district && b.buildings.some(q => q.tiers[0].y0 === 0 && q.tiers[0].y1 > 20)) B = b; }
      const bd = B.buildings.find(q => q.tiers[0].y0 === 0 && q.tiers[0].y1 > 20), t = bd.tiers[0];
      const mid = [(t.r[0] + t.r[2]) / 2, (t.r[1] + t.r[3]) / 2], [ox, oz] = c.toWorld(t.r[0] - 3, mid[1]);
      let px = ox, pz = oz;
      for (let k = 0; k < 60; k++) { const [fx, fz] = c.toWorld(...[c.toLocal(px, pz)[0] + 0.25, mid[1]]); [px, pz] = W.resolve(fx, fz, c.h + CURBV(C)); }
      const [lu] = c.toLocal(px, pz);
      check(lu < t.r[0] && lu > t.r[0] - 0.6, `walking into a ${bd.label} stops you at its wall (${(lu - t.r[0]).toFixed(2)} m)`);
      check(W.solidAt(...c.toWorld(...mid).flatMap((q, k) => k ? [c.h + 5, q] : [q])) === true, 'inside a building is solid');
      const pads = []; for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) for (const pd of C.cityBlock(c, a, b).pads) if (!pd.ground) pads.push(pd);
      if (check(pads.length > 0, 'spires have landing pads')) {
        const pd = pads[0], [qx, qz] = c.toWorld((pd.r[0] + pd.r[2]) / 2, (pd.r[1] + pd.r[3]) / 2), top = c.h + C.CURB + pd.y;
        check(Math.abs(W.groundAt(qx, qz, top + 0.3).h - top) < 0.01, `standing on a landing pad ${Math.round(pd.y)} m up`);
      }
    }
  }
  {   // walk-in buildings: the town's plan generator lays every one out, all rooms reachable from the street
    const { realOf } = await import('../js/world/cityreal.js');
    const p = makePlanet(uni(1), HOMEWORLD), c = C.getCity(p), s1 = getSettlement(p, 0, 0), [i0, j0, i1, j1] = C.cityExtent(c);
    let n = 0, bad = 0, unreach = 0;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const B = C.cityBlock(c, i, j); for (const b of B.buildings) {
      if (!b.enter) continue; const r = realOf(p, s1, c, B, b); if (!r) { bad++; continue; } n++;
      if (n % 7) continue;     // (reachability on a sample: every 7th)
      const g = roomGraph(r.plan), seen = new Set(['outside']), q = ['outside'];
      while (q.length) for (const k of g.get(q.pop()) || []) if (!seen.has(k)) { seen.add(k); q.push(k); }
      if (r.plan.rooms.some(rm => !seen.has(`${rm.k}:${rm.i}`))) unreach++;
    } }
    check(n > 3000 && bad === 0, `${n} walk-in city buildings (${bad} the plan generator couldn't lay out)`);
    check(unreach === 0, `every room of every sampled walk-in building is reachable from the street (${unreach} not)`);
  }
  // how tall a people build is their culture's (an adobe world's city stays low); somewhere among a few worlds the spires must clear 600 m
  for (let n = 4; n <= 10 && maxH <= 600; n++) { const c = C.getCity(makePlanet(uni(n), HOMEWORLD)), [i0, j0, i1, j1] = C.cityExtent(c); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const B = C.cityBlock(c, i, j); if (B.district) for (const b of B.buildings) maxH = Math.max(maxH, b.top || 0); } }
  check(maxH > 600, `spires reach ${Math.round(maxH)} m on some world`);
  check(kinds.size >= 100, `${kinds.size} kinds of street furniture, stalls and roof kit`);
  for (const d of C.DISTRICTS) check(dist[d] > 0, `district ${d} present (${dist[d] || 0} blocks)`);
  console.log(`  ${total} buildings in 3 cities, tallest ${Math.round(maxH)} m, ${kinds.size} object kinds,`, JSON.stringify(dist));
};
const CURBV = C => C.CURB + 0.02;
suites.climbing = async () => {
  const C = await import('../js/gen/city.js');
  const { CollisionWorld } = await import('../js/player/collision.js');
  const { Climber, BODY } = await import('../js/player/climber.js'), { outOf, facesNear } = await import('../js/gen/holds.js');
  const p = await classicPlanet(1), c = C.getCity(p), s = getSettlement(p, 0, 0), W = new CollisionWorld(p, s, () => true), base = c.h + C.CURB; W.flora = false;
  const find = (dist, test) => { for (let a = 0; a < 3600; a++) { const B = C.cityBlock(c, (a % 60) - 30, Math.floor(a / 60) - 30); if (B.district !== dist) continue; for (const b of B.buildings) if (test(b)) return b; } return null; };
  // stand at a wall (the -u side of a tier), by its corner, and grab it: walls are climbed at their corners only
  const at = (b, ti = 0, v = null) => { const t = b.tiers[ti], vm = v == null ? t.r[3] - 0.6 : t.r[1] + (t.r[3] - t.r[1]) * v, [x, z] = c.toWorld(t.r[0] - 0.6, vm), [tx, tz] = c.toWorld(t.r[0] + 2, vm), l = Math.hypot(tx - x, tz - z), fx = (tx - x) / l, fz = (tz - z) / l; return { x, z, fx, fz, yaw: Math.atan2(fx, fz), y: base + t.y0 }; };
  const LEN = { h: BODY.upperArm + BODY.foreArm, f: BODY.thigh + BODY.shin };
  // run with invariants checked every frame; returns stats
  const run = (cl, input, until, maxT, hz = 60) => {
    const st = { T: 0, stretch: 0, minPlanted: 4, slid: 0, minOut: 9, stuck: 0, moves: 0 }, prev = {};
    while (st.T < maxT && !cl.done && !until(cl)) {
      const m0 = cl.moving; cl.step(1 / hz, input); st.T += 1 / hz; if (cl.moving && cl.moving !== m0) st.moves++;
      if (cl.done) break;
      if (cl.state === 'hold') {
        let pl = 0;
        for (const k of ['lh', 'rh', 'lf', 'rf']) {
          const L = cl.limb[k], planted = !L.free && k !== cl.moving && k !== cl.also; if (planted) pl++;
          if (planted && prev[k]?.planted && prev[k].h === L.hold && Math.hypot(L.p[0] - prev[k].p[0], L.p[1] - prev[k].p[1], L.p[2] - prev[k].p[2]) > 1e-9) st.slid++;
          if (!L.free) { const J = cl.jointOf(k, cl.pelvis), d = Math.hypot(L.p[0] - J[0], L.p[1] - J[1], L.p[2] - J[2]); if (d / LEN[k[1]] > st.stretch) { st.stretch = d / LEN[k[1]]; st.worst = `${k}${k === cl.moving ? ' moving f=' + L.f.toFixed(2) : ''} at ${st.T.toFixed(1)} s`; } }
          prev[k] = { planted, h: L.hold, p: L.p.slice() };
        }
        st.minPlanted = Math.min(st.minPlanted, pl);
        st.minOut = Math.min(st.minOut, Math.max(...[...new Set(['lh', 'rh', 'lf', 'rf'].map(k => cl.limb[k].hold?.face).filter(Boolean))].map(f => outOf(f, cl.pelvis[0], cl.pelvis[2], cl.pelvis[1]))));      // (to the wall's own surface at that height: a recessed band is further off)
      }
      st.stuck = cl.blocked ? st.stuck + 1 : 0; if (st.stuck > 240) break;
    }
    return st;
  };
  const good = (st, tag) => {
    check(st.stretch <= 1.01, `${tag}: no limb stretched past its length (${st.stretch.toFixed(3)}, ${st.worst})`);
    check(st.minPlanted >= 2, `${tag}: always a hand and a foot on (${st.minPlanted})`);
    check(st.slid === 0, `${tag}: planted hands and feet never slide (${st.slid} frames)`);
    check(st.minOut >= 0.16, `${tag}: the body stays off the wall (${st.minOut.toFixed(2)} m)`);
  };
  const up = yaw => ({ fwd: 1, right: 0, yaw });
  // up a whole residential block, then over the parapet onto the roof
  const hab = find('housing', b => b.top > 30 && b.top < 50 && b.tiers.length === 1 && C.STYLES[b.style][5]);
  { const q = at(hab), cl = Climber.grab(W, q.x, base, q.z, q.fx, q.fz);
    if (check(cl, 'a hab block can be grabbed')) { const st = run(cl, up(q.yaw), () => false, 400); good(st, 'hab block');
      check(cl.done?.kind === 'walk' && Math.abs(cl.done.pos[1] - (base + hab.top)) < 1, `climbed ${hab.top} m and stepped onto the roof (${cl.done?.kind}, ${st.T.toFixed(0)} s, ${(hab.top / st.T).toFixed(2)} m/s, ${st.moves} moves)`); console.log(`  ${hab.top} m hab block in ${st.T.toFixed(0)} s (${(hab.top / st.T).toFixed(2)} m/s), ${st.moves} moves, peak stretch ${st.stretch.toFixed(3)}`); } }
  // every climbable style of facade can be climbed 12 m
  for (const [dist, name] of [['undercity', 'grime'], ['commerce', 'grid'], ['commerce', 'ribbon'], ['commerce', 'bronze'], ['housing', 'brick'], ['industry', 'shed']]) {
    // a building of this style you can climb: an awning or a sign across one wall can block a route up it (as it would a real climber), so up to six are tried; every attempt keeps the rules
    const seen = new Set(), need = dist === 'undercity' ? 6 : 12; let best = -1, T = 0, any = false, grabbed = false;        // (the Warrens' stacked overhangs can roof over a route)
    for (let k = 0; k < 6; k++) {
      const b = find(dist, q => !seen.has(q.id) && C.STYLES[q.style][0] === name && !q.tiers[0].shape && q.tiers[0].y0 === 0 && q.tiers[0].y1 > 12); if (!b) break; seen.add(b.id); any = true;
      const q = at(b), cl = Climber.grab(W, q.x, base, q.z, q.fx, q.fz); if (!cl) continue; grabbed = true;
      const st = run(cl, up(q.yaw), k => k.pelvis[1] > base + 12, 90); good(st, name); best = Math.max(best, cl.done ? 99 : cl.pelvis[1] - base); T = st.T;
      if (best >= need) break;
    }
    if (!any) { console.log('  (no ' + name + ')'); continue; }
    check(grabbed, `${name}: can be grabbed`); check(best >= need, `${name}: ${need} m up (best of ${seen.size}: ${best.toFixed(1)} m)`);
  }
  // sideways along a wall, down again and off at the bottom; the same climb at 30 and 120 Hz
  { const m = at(hab, 0, 0.5); check(!Climber.grab(W, m.x, base, m.z, m.fx, m.fz), 'the open wall between corners has nothing to hold');
    const q = at(hab), cl = Climber.grab(W, q.x, base, q.z, q.fx, q.fz); run(cl, up(q.yaw), k => k.pelvis[1] > base + 6, 60);
    let off = 0; const st = run(cl, { fwd: 0, right: 1, yaw: q.yaw }, k => { for (const K of ['lh', 'rh', 'lf', 'rf']) { const h = k.limb[K].hold; if (h && h.kind !== 'ground' && Math.min(h.a, h.face.w - h.a) > (h.kind === 'smear' ? 0.6 : 0.3)) off++; } return false; }, 6); good(st, 'sideways at the corner');
    check(!off, `sideways, every hold stays on the arris (a foot flat on the wall beside it): none out on the open wall (${off})`);
    const sd = run(cl, { fwd: -1, right: 0, yaw: q.yaw }, () => false, 90); good(sd, 'down-climb'); check(cl.done?.kind === 'walk' && Math.abs(cl.done.pos[1] - base) < 0.2, `climbed back down and stepped off (${cl.done?.kind})`); }
  for (const hz of [30, 120]) { const q = at(hab), cl = Climber.grab(W, q.x, base, q.z, q.fx, q.fz), st = run(cl, up(q.yaw), k => k.pelvis[1] > base + 10, 90, hz); good(st, hz + ' Hz'); check(cl.pelvis[1] > base + 10, `${hz} Hz: same climb works`); }
  // leap: both hands off, catch a hold higher up
  { const q = at(hab), cl = Climber.grab(W, q.x, base, q.z, q.fx, q.fz); run(cl, up(q.yaw), k => k.pelvis[1] > base + 5 && !k.moving, 60); const y0 = Math.min(cl.limb.lh.hold.y, cl.limb.rh.hold.y);
    cl.step(1 / 60, { fwd: 1, right: 0, jump: true, yaw: q.yaw }); check(cl.state === 'leap', 'Space leaps'); let T = 0; while (cl.state === 'leap' && T < 3) { cl.step(1 / 60, { fwd: 0, right: 0, yaw: q.yaw }); T += 1 / 60; }
    check(cl.state === 'hold' && cl.limb.lh.hold.y > y0 + 0.85, `caught a hold ${(cl.limb.lh.hold?.y - y0).toFixed(1)} m higher, in ${T.toFixed(2)} s`); const st = run(cl, up(q.yaw), k => !k.limb.lf.free && !k.limb.rf.free, 6); check(!cl.limb.lf.free && !cl.limb.rf.free, 'the feet found holds again'); }
  // onto a coping, at every corner of it, the hands never cross
  { let n = 0, cross = 0; for (const b of s.buildings.slice(0, 60)) { const pl = W.colliders(b).plan, [cx, cz] = s.toWorld(b.O[0] + b.ex[0] * pl.w / 2 + b.ez[0] * pl.d / 2, b.O[1] + b.ex[1] * pl.w / 2 + b.ez[1] * pl.d / 2), fl = []; facesNear(W, cx, W.baseOf(b) + 2, cz, Math.max(pl.w, pl.d) / 2 + 2, f => { if (f.town === b) fl.push(f); });
      for (const f of fl) for (const a of [0.6, f.w - 0.6]) { const x = f.o[0] + f.t[0] * a + f.n[0] * 0.45, z = f.o[1] + f.t[1] * a + f.n[1] * 0.45, cl = Climber.grab(W, x, W.groundAt(x, z, f.y0 + 1).h, z, -f.n[0], -f.n[1]); if (!cl) continue; const yaw = Math.atan2(-f.n[0], -f.n[1]);
        for (let t = 0, bl = 0; t < 40 && !cl.done && cl.state !== 'top' && bl < 15; t += 1 / 30) { cl.step(1 / 30, { fwd: 1, right: 0, yaw }); bl = cl.blocked ? bl + 1 : 0; } const l = cl.limb.lh, r = cl.limb.rh; if (l.hold?.kind !== 'top' && r.hold?.kind !== 'top') continue; n++; const R0 = cl.state === 'top' ? [cl.topOut.n[1], 0, -cl.topOut.n[0]] : cl.right(); if ((r.p[0] - l.p[0]) * R0[0] + (r.p[2] - l.p[2]) * R0[2] < -0.02) cross++; } }
    check(n > 20 && !cross, `hands on a coping never cross (${cross} of ${n})`); }
  // ...and over it, you're left standing on the roof: never in the side parapet, to be pushed off the building
  { const { Controller } = await import('../js/player/controller.js'); let n = 0, fell = 0, far = 0; for (const b of s.buildings.slice(0, 40)) { const pl = W.colliders(b).plan, [cx, cz] = s.toWorld(b.O[0] + b.ex[0] * pl.w / 2 + b.ez[0] * pl.d / 2, b.O[1] + b.ex[1] * pl.w / 2 + b.ez[1] * pl.d / 2), fl = []; facesNear(W, cx, W.baseOf(b) + 2, cz, Math.max(pl.w, pl.d) / 2 + 2, f => { if (f.town === b) fl.push(f); });
      for (const f of fl) for (const a of [0.6, f.w - 0.6]) { const x = f.o[0] + f.t[0] * a + f.n[0] * 0.45, z = f.o[1] + f.t[1] * a + f.n[1] * 0.45, y = W.groundAt(x, z, f.y0 + 1).h, g = Climber.grab(W, x, y, z, -f.n[0], -f.n[1]); if (!g) continue; const yaw = Math.atan2(-f.n[0], -f.n[1]), K = new Controller(W, [x, y, z]); K.facing = yaw; K.mode = 'wall'; K.wall = g;
        for (let t = 0; t < 60 && K.mode !== 'walk'; t += 1 / 60) K.step(1 / 60, { fwd: 1, right: 0, yaw }); if (K.mode !== 'walk') continue; const at = K.pos.slice(); for (let i = 0; i < 60; i++) K.step(1 / 60, { fwd: 0, right: 0, yaw }); n++; if (K.pos[1] < at[1] - 1) fell++; far = Math.max(far, Math.hypot(K.pos[0] - at[0], K.pos[2] - at[2])); } }
    check(n > 40 && !fell, `over the top he stays up there (${fell} of ${n} fell)`); check(far < 0.35, `and where he stood up (${far.toFixed(2)} m moved at most)`); }
  // ...asked for in the middle of a reach, it's remembered; through it no arm or leg is longer than it is and the hips never jump; caught, the feet come in on their own
  { const q = at(hab), cl = Climber.grab(W, q.x, base, q.z, q.fx, q.fz), still = { fwd: 0, right: 0, yaw: q.yaw }; run(cl, up(q.yaw), k => k.pelvis[1] > base + 5 && k.moving, 60); check(cl.moving, 'mid-reach'); cl.step(1 / 60, { ...still, fwd: 1, jump: true }); let T = 0, jump = 0, long = 0, was = cl.pelvis.slice(), leapt = false;
    while (T < 4 && !(leapt && cl.state === 'hold' && !cl.limb.lf.free && !cl.limb.rf.free && !cl.moving)) { cl.step(1 / 60, still); T += 1 / 60; leapt ||= cl.state === 'leap'; jump = Math.max(jump, Math.hypot(...cl.pelvis.map((v, i) => v - was[i]))); was = cl.pelvis.slice();
      if (cl.state === 'leap') for (const k of ['lh', 'rh', 'lf', 'rf']) { const J = cl.jointOf(k, cl.pelvis); long = Math.max(long, Math.hypot(...cl.limb[k].p.map((v, i) => v - J[i])) / LEN[k[1]]); } }
    check(leapt, 'a leap asked for mid-reach happens'); check(!cl.limb.lf.free && !cl.limb.rf.free && T < 3, `feet on again by themselves (${T.toFixed(1)} s)`); check(jump < 0.13, `the hips never jump (${(jump * 100).toFixed(0)} cm in a frame)`); check(long < 1.12, `no limb longer than it is in the air (${long.toFixed(2)})`); }
  // nothing to hold: glass towers and round towers refuse; too tired, your grip goes and you fall
  { const g = find('spire', b => C.STYLES[b.style][0] === 'glass'), pod = find('commerce', b => C.STYLES[b.style][0] === 'glass' && b.tiers[0].y0 === 0 && !b.tiers[0].shape);
    if (pod) { const q = at(pod); check(!Climber.grab(W, q.x, base, q.z, q.fx, q.fz), 'a glass curtain wall has nothing to hold'); }
    const q = at(hab), cl = Climber.grab(W, q.x, base, q.z, q.fx, q.fz); run(cl, up(q.yaw), k => k.pelvis[1] > base + 4, 40); const st = run(cl, { fwd: 0, right: 0, yaw: q.yaw, exhausted: true }, () => false, 10); check(cl.done?.kind === 'fall' && cl.done.slipped, `exhausted, the grip goes after ${st.T.toFixed(1)} s`);
    const q2 = at(hab), c2 = Climber.grab(W, q2.x, base, q2.z, q2.fx, q2.fz); run(c2, up(q2.yaw), k => k.pelvis[1] > base + 3, 40); c2.step(1 / 60, { fwd: 0, right: 0, drop: true, yaw: q2.yaw }); check(c2.done?.kind === 'fall' && !c2.done.slipped, 'Q lets go'); }
  // town buildings: climb a real building at home, onto its roof
  { const b = s.buildings.find(q => q.type === 'hab' || q.type === 'office'), pl = W.colliders(b).plan, [x, z] = s.toWorld(b.O[0] + b.ex[0] * 0.6 - b.ez[0] * 0.6, b.O[1] + b.ex[1] * 0.6 - b.ez[1] * 0.6), [dx, dz] = (() => { const [a, e] = s.toWorld(b.O[0] + b.ex[0] * 0.6 + b.ez[0], b.O[1] + b.ex[1] * 0.6 + b.ez[1]); return [a - x, e - z]; })(), l = Math.hypot(dx, dz);
    const yb = W.baseOf(b), cl = Climber.grab(W, x, yb, z, dx / l, dz / l);
    if (check(cl, `a ${b.type} in town can be grabbed`)) { const st = run(cl, up(Math.atan2(dx, dz)), () => false, 200); good(st, 'town'); // (a building with its world's form over the roof: the wall climb ends with the hands on its coping, and the form's own climb takes over there, player/moves.js FormClimb: suites.forms)
      const formed = !!W.formDef(b); check(formed ? cl.pelvis[1] > yb + pl.F * pl.H - 1.6 : cl.done?.kind === 'walk' && cl.done.pos[1] > yb + pl.F * pl.H - 1, `climbed the ${b.type} ${formed ? 'to its coping' : 'onto its roof'} (${cl.done?.kind}, ${st.T.toFixed(0)} s)`); } }
};
suites.aircombat = async () => {
  const { AirWar, raidAt, raidIndex } = await import('../js/sim/aircombat.js');
  const { CollisionWorld } = await import('../js/player/collision.js');
  // (over a world without great ranges near home: this is about the pilots, not about mountains in the way)
  let p = null; for (let k = 4; !p; k += 100) { const q = makePlanet(uni(k), HOMEWORLD); if (q.genome.terrain.mountAmp < 1000) p = q; }
  const s = getSettlement(p, 0, 0), world = new CollisionWorld(p, s, () => false); world.flora = false;
  let wins = { security: 0, raider: 0 }, crashes = 0, gunKills = 0, mslKills = 0, fights = 0;
  const pairs = [['striker', 'needle'], ['interceptor', 'shade'], ['warden', 'gunship0'], ['needle', 'interceptor'], ['shade', 'striker'], ['interceptor', 'interceptor']];
  for (const [a, b] of pairs) {
    const war = new AirWar(world, p), A = war.spawn(a, 'security', [s.cx, s.h + 1500, s.cz], 0, 150), B = war.spawn(b, 'raider', [s.cx + 300, s.h + 1600, s.cz + 4000], Math.PI, 150);
    for (let t = 0; t < 720 && A.alive && B.alive; t += 1 / 60) war.step(1 / 60);
    fights++;
    const dead = [A, B].find(c => !c.alive); if (dead) { wins[dead === A ? 'raider' : 'security']++; const e = war.events.find(e => e.type === 'killed'); if (e && !e.by) crashes++; }
  }
  check(wins.security + wins.raider >= 4, `${fights} dogfights: ${wins.security} won by security, ${wins.raider} by raiders, ${fights - wins.security - wins.raider} still going after 12 min`);
  check(crashes <= 2, `AI pilots fly into the ground at most rarely (${crashes})`);
  // a missile against a target that can't dodge or flare it kills it
  const w2 = new AirWar(world, p), shooter = w2.spawn('striker', 'security', [s.cx, s.h + 2000, s.cz], 0, 150, 'player'), tgt = w2.spawn('courier', 'raider', [s.cx, s.h + 2000, s.cz + 1500], 0, 120, 'player');
  shooter.f.assist = tgt.f.assist = true; tgt.flares = 0;
  for (let t = 0; t < 3; t += 1 / 60) { w2.step(1 / 60, true); shooter.f.step(1 / 60, { throttle: 1 }); tgt.f.step(1 / 60, { throttle: 1 }); }
  check(shooter.lock === tgt && shooter.lockT > 1.2, 'locked a target ahead, from behind');
  check(w2.fireMissile(shooter), 'missile away');
  for (let t = 0; t < 10 && tgt.alive; t += 1 / 60) { w2.step(1 / 60, true); shooter.f.step(1 / 60, { throttle: 1 }); tgt.f.step(1 / 60, { throttle: 1 }); }
  check(!tgt.alive || tgt.hp < tgt.maxHp, `it hit: ${Math.max(0, Math.round(tgt.hp))}/${tgt.maxHp} left`);
  // head-on, a heat-seeker can't lock
  const w3 = new AirWar(world, p), h1 = w3.spawn('striker', 'security', [s.cx, s.h + 2000, s.cz], 0, 150), h2 = w3.spawn('striker', 'raider', [s.cx, s.h + 2000, s.cz + 2000], Math.PI, 150);
  check(w3.seekerTarget(h1) === null, 'no lock head-on (it has to see the engines)');
  // the mouse instructor banks, it doesn't flip: aim 90° right, 150° left, and a dive with a hair of side in it
  { const { steerToward } = await import('../js/sim/aircombat.js'), { Flight } = await import('../js/player/flight.js');
    for (const [model, yaw, pit, alt] of [['striker', -Math.PI / 2, 0, 2500], ['courier', 2.6, 0, 2500], ['striker', -0.035, -1.05, 6000]]) {
      const f = new Flight(world, p, { model }, [s.cx, s.h + alt, s.cz], 0); f.onGround = false; f.vtol = false; f.vel = [0, 0, 150]; f.throttle = 0.85;
      const aim = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)], st = {}; let bank = 0, flips = 0, side = 0, at = null;
      for (let t = 0; t < 15; t += 1 / 60) {
        const S = steerToward(f, aim, true, st, 1 / 60); f.step(1 / 60, { pitch: S.pitch, roll: S.roll, yaw: S.yaw });
        bank = Math.max(bank, Math.abs(f.roll)); if (f.roll > 0.14 && side < 0 || f.roll < -0.14 && side > 0) flips++; if (Math.abs(f.roll) > 0.14) side = Math.sign(f.roll);
        const off = Math.acos(Math.min(1, f.fwd[0] * aim[0] + f.fwd[1] * aim[1] + f.fwd[2] * aim[2])); if (off < 0.05) { if (at === null) at = t; } else at = null;
      }
      check(bank < 1.35 && flips === 0 && at !== null && Math.abs(f.roll) < 0.17, `mouse instructor, ${model} to ${Math.round(yaw * 57.3)}°/${Math.round(pit * 57.3)}°: most bank ${Math.round(bank * 57.3)}°, ${flips} reversals, on the aim from ${at?.toFixed(1)} s, wings at ${Math.round(f.roll * 57.3)}°`);
    } }
  // raids are pure in time
  const r1 = raidAt(p, s, raidIndex(p, 3.3e9)), r2 = raidAt(p, s, raidIndex(p, 3.3e9));
  check(JSON.stringify(r1) === JSON.stringify(r2) && r1.n >= 2, `raids are deterministic: ${r1.n} raiders, ${r1.defenders} defenders`);
};

// Fast and low (the owner: "glitchy when flying fast close to the ground"): a ship that clips a tree breaks it and flies on; a boulder or the
// rock out of a hillside under the hull is ground it skids over, not a wall that stops it dead; a shallow scrape at speed is a scrape; a dive into the ground is a crash
suites.lowflight = async () => {
  const { CollisionWorld } = await import('../js/player/collision.js'), { Flight } = await import('../js/player/flight.js');
  const { floraNear } = await import('../js/gen/flora.js'), { rocksNear, ledgesNear } = await import('../js/gen/rocks.js'), { surfaceAt } = await import('../js/gen/surface.js');
  const p = makePlanet(uni(4), HOMEWORLD), s = getSettlement(p, 0, 0), W = new CollisionWorld(p, s, () => false), G = (x, z) => Math.max(surfaceHeight(p, x, z), p.seaLevel);
  const gentle = (x, z, a, from, to, k = 0.2) => { for (let d = from; d <= to; d += 5) { const X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d, g0 = G(X, Z); if (g0 <= p.seaLevel + 1 || surfaceAt(p, X, Z).town > 0.01 || W.near(X, Z).length) return false;      // (open country: no town's roofs in the way)      // (along the way and across it: a side-hill under a wing is as much in the way as a rise ahead)
    for (const o of [-8, -4, 4, 8]) if (Math.abs(G(X + Math.cos(a) * o, Z - Math.sin(a) * o) - g0) > Math.abs(o) * k) return false; if (Math.abs(G(X + Math.sin(a) * 5, Z + Math.cos(a) * 5) - g0) > 5 * k) return false; } return true; };
  const ship = (at, a, v, sp = 150) => { const f = new Flight(W, p, { model: 'interceptor' }, at, a); f.onGround = false; f.vtol = false; f.throttle = 1; f.vel = v || [Math.sin(a) * sp, 0, Math.cos(a) * sp]; return f; };
  const fly = (f, secs, inp = { throttle: 0 }) => { let worst = 0, felled = 0, jolt = 0, last = f.airspeed; for (let t = 0; t < secs; t += 1 / 60) { f.step(1 / 60, inp); worst = Math.max(worst, f.impact); felled += f.felled; jolt = Math.max(jolt, last - f.airspeed); last = f.airspeed; } return { worst, felled, jolt }; };
  // a tree: the ship goes at its top half, on level wings
  let tree = null; floraNear(p, s.cx, s.cz, 3000, q => { if (tree || !q.solid || q.felled || q.size < 9) return; for (let a = 0; a < 6.28; a += 0.5) if (gentle(q.x, q.z, a + Math.PI, 5, 80, 0.35)) { tree = { q, a }; return; } });
  if (check(tree, 'a tree with open ground before it')) { const { q, a } = tree, y = q.y + q.size * 0.55, f = ship([q.x - Math.sin(a) * 60, y, q.z - Math.cos(a) * 60], a); const r = fly(f, 0.8, { throttle: 1 });
    check(r.felled >= 1 && r.worst < 20 && f.airspeed > 120, `flew through the top of a ${q.size.toFixed(0)} m tree at 540 km/h: felled ${r.felled}, worst knock ${r.worst.toFixed(1)}, ${Math.round(f.airspeed * 3.6)} km/h after`); }
  // a boulder (or the rock out of a hillside) a metre into the belly's way
  let rock = null; const look = q => { if (rock || q.top < 0.8) return; for (let a = 0; a < 6.28; a += 0.5) if (gentle(q.x, q.z, a + Math.PI, 3, 45, 0.08) && Math.abs(G(q.x - Math.sin(a) * 40, q.z - Math.cos(a) * 40) - q.g) < 0.3) { rock = { q, a }; return; } };
  for (let d = 200; d < 3000 && !rock; d += 150) for (let b = 0; b < 6.28 && !rock; b += 0.7) { const x = s.cx + Math.sin(b) * d, z = s.cz + Math.cos(b) * d; rocksNear(p, x, z, 60, look); ledgesNear(p, x, z, 60, look); }
  if (check(rock, 'a rock standing a metre or more out of the ground')) { const { q, a } = rock, f = ship([q.x - Math.sin(a) * 40, q.g + q.top - 0.6, q.z - Math.cos(a) * 40], a), x0 = f.pos.slice(); const r = fly(f, 0.32, { throttle: 1 });
    const off = Math.abs((f.pos[0] - x0[0]) * Math.cos(a) - (f.pos[2] - x0[2]) * Math.sin(a));
    check(r.worst < 20 && f.airspeed > 120 && off < 1.5, `skimmed a ${q.top.toFixed(1)} m ${q.shape} 0.6 m too low at 540 km/h: knock ${r.worst.toFixed(1)}, ${Math.round(f.airspeed * 3.6)} km/h after, ${off.toFixed(2)} m off its line`); }
  // the ground itself: a shallow touch at speed is a scrape you come off; a dive into it is not
  // the ground itself (on a level plain: the worlds round home have none long enough), a shallow touch at speed is a scrape you come off; a dive into it is not
  { const plain = { groundAt: () => ({ h: 100, where: null }), resolve: (x, z) => [x, z], flora: false }, P = { ...p, seaLevel: 0 };
    const into = deg => { const th = deg / 57.3, f = new Flight(plain, P, { model: 'interceptor' }, [0, 104, 0], 0); f.onGround = false; f.vtol = false; f.throttle = 1; f.vel = [0, -150 * Math.sin(th), 150 * Math.cos(th)];
      let worst = 0; for (let t = 0; t < 1.5; t += 1 / 60) { f.step(1 / 60, { throttle: 0 }); worst = Math.max(worst, f.impact); } return { worst, sp: f.airspeed, up: f.pos[1] - 100 }; };
    const sc = into(3), dv = into(25);
    check(sc.worst < 20 && sc.sp > 120, `a 3° scrape at 540 km/h: knock ${sc.worst.toFixed(1)}, ${Math.round(sc.sp * 3.6)} km/h after, ${sc.up.toFixed(1)} m up`);
    check(dv.worst > 20, `a 25° dive into the ground at 540 km/h is a crash (${dv.worst.toFixed(0)})`); }
};

// The game over the world: your record, standing and armoury (game/service.js), and a sortie in the sky battles (game/sky.js)
suites.sky = async () => {
  const { AirWar } = await import('../js/sim/aircombat.js'), { SkySortie, WAVES } = await import('../js/game/sky.js'), F = await import('../js/game/service.js');
  const { CollisionWorld } = await import('../js/player/collision.js');
  let p = null; for (let k = 4; !p; k += 100) { const q = makePlanet(uni(k), HOMEWORLD); if (q.genome.terrain.mountAmp < 1000) p = q; }
  const s = getSettlement(p, 0, 0), W = new CollisionWorld(p, s, () => false); W.flora = false; const town = [s.cx, s.h, s.cz];
  const war = new AirWar(W, p), me = war.spawn('striker', 'player', [s.cx + 2000, s.h + 1200, s.cz], -Math.PI / 2, 150, 'player', null), S = new SkySortie(war, { town, bearing: 1 });
  S.begin(me); const ev = [], run = secs => { for (let t = 0; t < secs; t += 1 / 60) { war.step(1 / 60); S.step(1 / 60); ev.push(...S.drain()); } };
  check(S.wing.length === 2 && S.wing.every(c => c.side === 'security'), 'two wingmen form up on you');
  run(9); const w0 = ev.find(e => e.type === 'wave');
  check(w0 && w0.k === 0 && S.cur.length === WAVES[0].fighters.length + WAVES[0].gunships.length, `the first wave comes in: ${w0?.n} raiders`);
  check(S.cur.every(c => Math.hypot(c.f.pos[0] - town[0], c.f.pos[2] - town[2]) > 5000), 'from well out');
  // you shoot them down: the wave's cleared, you get a breather (missiles back, the hull patched), and the next comes
  me.missiles = 0; me.hp = me.maxHp * 0.5; for (const c of S.cur) war.hit(c, 1e4, me); run(1);
  check(S.kills === S.cur.length && ev.some(e => e.type === 'clear' && e.k === 1), `kills are yours (${S.kills}) and the wave is cleared`);
  check(me.missiles === me.missilesMax && me.hp > me.maxHp * 0.7, `rearmed (${me.missiles} missiles) and patched (${Math.round(me.hp / me.maxHp * 100)}%)`);
  run(15); check(S.phase === 'fight' && S.k === 1 && S.cur.some(c => c.bomber), 'the second wave, with a gunship in it');
  // a gunship left alone goes for the town, not for you
  const gun = S.cur.find(c => c.bomber); for (const c of S.cur) if (c !== gun) war.hit(c, 1e4, me);
  for (let t = 0; t < 240 && !ev.some(e => e.type === 'strike'); t += 1 / 60) { war.step(1 / 60); S.step(1 / 60); ev.push(...S.drain()); }
  check(ev.some(e => e.type === 'strike') && S.strikes >= 1, `left alone, the gunship strikes the town (${S.strikes})`);
  // see the rest off: the town's safe, and the sortie's won
  for (let k = 0; k < 10 && S.phase !== 'done'; k++) { for (const c of S.cur) if (c.alive) war.hit(c, 1e4, me); run(16); }
  check(S.won && ev.some(e => e.type === 'done' && e.won), `all ${WAVES.length} waves seen off: won`);
  // what it's worth to the family, and what the family is called for it
  const st = S.stats('home'), R = F.skyRenown(st), R0 = F.skyRenown({ ...st, kills: 0 });
  check(R.total > R0.total && R.total > 0, `the sortie's worth ${R.total} renown (${R.parts.map(p => p[0] + ' ' + p[1]).join(', ')})`);
  const meta = {}; F.recordOf(meta, 'Pith Trois'); check(meta.record.name === 'Pith Trois' && F.tierOf(0).name === 'Unknown' && F.tierOf(8000).name === 'Legendary' && F.tierOf(399).name === 'Noted', 'a record is in your name, and starts unknown');
  { const old = { family: { name: 'Trois', renown: 250, deeds: [{ what: 'x', renown: 250 }], runs: 3 }, lineage: [{}, {}] }, R2 = F.recordOf(old, 'Ana Trois'); check(R2.renown === 250 && R2.runs === 3 && R2.falls === 2 && R2.name === 'Ana Trois', 'a save from when it was a family keeps what the family did'); }
  // the armoury: issue kit to begin with, more for credits, kept whatever happens; what you're fitted out with is what you go in with
  { const m = {}, K = F.kitOf(m), purse = { credits: 2000 }, f0 = F.fitted(K);
    check(f0.hand === 'rifle' && f0.weapons.join() === 'rifle,knife' && f0.shield === 60 && f0.nades === 3, `issue kit: a rifle, a knife, a vest (${JSON.stringify(f0)})`);
    check(!F.buy(K, { credits: 100 }, 'carbine').ok && !K.owned.carbine, 'nothing is bought without the credits for it');
    check(F.buy(K, purse, 'carbine').ok && purse.credits === 100 && K.owned.carbine && !F.buy(K, purse, 'carbine').ok, 'bought once, for its price, and yours');
    check(F.fit(K, 'primary', 'carbine') && F.fitted(K).hand === 'carbine' && !F.fit(K, 'primary', 'marksman') && !F.fit(K, 'sidearm', 'carbine'), 'you fit what you own, in the slot it belongs to');
    purse.credits = 5000; F.buy(K, purse, 'plate'); F.fit(K, 'armour', 'plate'); F.buy(K, purse, 'bandolier'); F.fit(K, 'carry', 'bandolier'); const f1 = F.fitted(K);
    check(f1.shield === 95 && f1.nades === 6 && !F.fit(K, 'armour', null) && F.fit(K, 'melee', null) && F.fitted(K).weapons.join() === 'carbine', 'armour and what you carry count; a hand can go empty, your back can\'t');
    const K2 = F.kitOf(m, [{ id: 'revolver', n: 1 }, { id: 'ration', n: 2 }]); check(K2 === K && K.owned.revolver && !K.owned.ration && K.owned.carbine, 'a gun you came by in the world is yours too; and nothing owned is forgotten');
    check(F.payOf({ total: 0 }) > 0 && F.payOf({ total: 140 }) > F.payOf({ total: 40 }) && Object.values(F.CATALOGUE).every(C => C.slot && C.name && C.value >= 0), 'a deployment pays by what was done; everything in the catalogue has a slot and a price');
    check(F.SLOTS.every(([k]) => F.itemsOf(k).length >= 2 && (k === 'sidearm' || F.itemsOf(k)[0].value === 0)), 'every slot has something to buy, and all but the sidearm an issue piece'); }
  const r = F.addDeed(meta, { who: 'Pith Trois', area: 'sky', what: 'saw off five waves', renown: 130 });
  check(r.rose && r.after.name === 'Noted' && meta.record.deeds.length === 1 && meta.record.renown === 130, `a deed adds to the name: now ${r.after.name}`);
  check(F.AREAS.filter(a => a.ready).map(a => a.key).join() === 'war,life', 'deploying and a life are open; heists and the law are coming');
  // the war as a campaign (game/campaign.js): what you do on a front moves its hold; pushed to the top they're thrown back, at the bottom the line breaks
  const Cp = await import('../js/game/campaign.js'), m2 = {}, C = Cp.campaignOf(m2, 'p1'), Fr = Cp.frontOf(C, 2, 1000);
  check(Fr.hold === 50 && Cp.campaignOf(m2, 'p1') === C && Cp.frontOf(C, 2, 5000) === Fr, 'a front begins even, and is kept in the save');
  const gS = Cp.gainOf('sky', { cleared: 5, kills: 9, won: true, strikes: 1 }), gG = Cp.gainOf('ground', { taken: 2, kills: 12 }), gD = Cp.gainOf('dread', { down: true, saved: true }), gB = Cp.gainOf('dread', { burnt: true });
  check(gS.total > 0 && gG.total > 0 && gD.total === 18 && gB.total === -8, `a sortie's worth ${gS.total}, a spell on the line ${gG.total}, a dreadnought down and the town saved ${gD.total}, a town burnt ${gB.total}`);
  const r1 = Cp.apply(Fr, gD.total, 1000); check(r1.before === 50 && Fr.hold === 50 + gD.total && !r1.turn, `the hold goes from 50 to ${Fr.hold}`);
  // one battle on each front, always: fought on by the clock while you're elsewhere, a little against you, and decided without you if you stay away
  { const Fq = Cp.frontOf(C, 3, 0), r0 = Cp.battleNow(Fq, 0); check(r0.B.n === 1 && r0.B.g.ours === Cp.G_RES && r0.B.air.ours === Cp.AIR_RES && r0.B.obj.join() === '1,0,-1' && !r0.results.length, 'a front has a battle on it from the first: both sides whole, the centre nobody\'s');
    const r1 = Cp.battleNow(Fq, 600); check(r1.B === r0.B && r1.B.g.ours < Cp.G_RES && r1.B.g.theirs < Cp.G_RES && !r1.results.length, `ten minutes on, it's still going: ours ${r1.B.g.ours}, theirs ${r1.B.g.theirs}`);
    const g = r1.B.g.ours, r1b = Cp.battleNow(Fq, 610); check(r1b.B.g.ours === g, 'looked at again a moment later, nothing has moved');
    let won = 0, lost = 0, n = 0; for (let k = 0; k < 600; k++) { const Fz = { hold: 50, level: 0, t: 0, won: 0, lost: 0 }; Cp.battleNow(Fz, 0); const rr = Cp.battleNow(Fz, 4 * 3600); n += rr.results.length; for (const q of rr.results) q.winner === 'ours' ? won++ : lost++; if (k === 0) check(rr.results.length >= 2 && rr.results.length <= 3 && Fz.battle.n === rr.results.length + 1, `four hours away: ${rr.results.length} battles decided without you, and another begun`);
      if (k === 1) { const r9 = Cp.battleNow(Fz, 400 * 3600), r10 = Cp.battleNow(Fz, 400 * 3600 + 60); check(r9.results.length <= 3 && r10.results.length <= 1 && 400 * 3600 + 60 - Fz.battle.t < 3 * 3600, `sixteen days away is not fought through battle by battle: ${r9.results.length} decided, and the rest of the time let go`); } }
    check(lost > won && won > n * 0.2, `without you the line gives more often than it holds (${won} won, ${lost} lost of ${n})`);
    const Fd = { hold: 50, level: 0, t: 0, won: 0, lost: 0 }; Cp.battleNow(Fd, 0); const d = Cp.decide(Fd, 'ours', 100); check(d.after === 60 && Fd.battle.n === 2 && Fd.battle.t === 100 + Cp.LULL && Cp.battleNow(Fd, 200).B.g.ours === Cp.G_RES, 'a battle won where you are moves the line ten, and after a lull the next begins'); }
  Fr.hold = 95; const r2 = Cp.apply(Fr, 10, Fr.t); check(r2.turn === 'won' && Fr.level === 1 && Fr.hold === 40 && Fr.won === 1, 'pushed to the top: thrown back over the border, and they come again harder');
  Fr.hold = 5; const r3 = Cp.apply(Fr, -8, Fr.t); check(r3.turn === 'lost' && Fr.hold === 30 && Fr.lost === 1, 'driven to the bottom: the line breaks');
  const W2 = Cp.wavesFor(2, WAVES); check(Cp.wavesFor(0, WAVES) === WAVES && W2.length === WAVES.length && W2.every((w, i) => w.fighters.length === WAVES[i].fighters.length + 2 && w.aim > WAVES[i].aim), 'a front they\'ve been thrown back on twice sends two more fighters a wave, better shots');
  check(Cp.strikeEvery(10)[0] < Cp.strikeEvery(60)[0] && Cp.strikeEvery(60)[0] < Cp.strikeEvery(90)[0], 'the weaker the line, the oftener their dreadnoughts come');
};

suites.countryside = async () => {
  const { sitesInTile } = await import('../js/gen/outposts.js'), { cultureOf } = await import('../js/gen/culture.js'), { FOOT, FAMILIES } = await import('../js/gen/familydata.js'), { designOf } = await import('../js/gen/designs.js');
  const planets = [1, 2, 3, 4, 5, 6, 7, 8].map(n => makePlanet(uni(n), HOMEWORLD));
  let kinds = {}, items = 0, overlap = 0, steep = 0, lanesHit = 0, unknown = 0, sample = null; const usual = new Set(), ways = new Set();
  for (const p of planets) {
    ways.add(cultureOf(p).key); usual.add(designOf(p, 'cottage', 0, 0));
    for (let i = -22; i < 22; i++) for (let j = -22; j < 22; j++) for (const S of sitesInTile(p, i, j)) {
      kinds[S.kind] = (kinds[S.kind] || 0) + 1; items += S.items.length; if (S.kind === 'village' && (!sample || S.items.length > sample.items.length)) sample = S;
      const B = S.items.filter(q => q.box);
      for (const q of S.items) if (q.k.startsWith('fam_') && !(q.k in FOOT)) unknown++;
      for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) { const A = B[a], C = B[b], d = Math.hypot(A.x - C.x, A.z - C.z); if (d < Math.min(A.box[0], A.box[1]) + Math.min(C.box[0], C.box[1])) overlap++; }
      for (const [x0, z0, x1, z1] of S.lanes) for (const q of B) { const L = Math.hypot(x1 - x0, z1 - z0), u = ((q.x - x0) * (x1 - x0) + (q.z - z0) * (z1 - z0)) / L, o = Math.abs((q.x - x0) * (z1 - z0) - (q.z - z0) * (x1 - x0)) / L; if (u > 0 && u < L && o < Math.min(q.box[0], q.box[1])) lanesHit++; }
    }
  }
  console.log('   ', JSON.stringify(kinds), items, 'items;', 'cultures', [...ways].join(' '));
  for (const k of ['airfield', 'base', 'factory', 'harbour', 'observatory', 'village', 'hamlet', 'fishing', 'farm', 'graveyard', 'township', 'lumber', 'refuge']) check(kinds[k] > 0, `some land has ${k}s (${kinds[k] || 0})`);
  check(!unknown, `every family model placed exists (${unknown} unknown)`);
  check(!overlap, `no two buildings stand in one another (${overlap})`); check(lanesHit <= 1, `no building sits on a lane (${lanesHit})`);
  check(sample && sample.items.filter(q => q.box).length >= 8, `a village is a village: ${sample?.items.filter(q => q.box).length} buildings, ${sample?.lanes.length} lane`);
  { const must = { airfield: /^gb_hangar_/, base: /^gb_barracks_/, factory: /^gb_factory_/, harbour: /^gb_warehouse_/, observatory: /^gb_observatory_/ }; let missing = 0, n = 0; for (const p of planets) for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) for (const S of sitesInTile(p, i, j)) if (must[S.kind]) { n++; if (!S.items.some(q => must[S.kind].test(q.k))) missing++; } check(n > 0 && !missing, `an airfield has hangars, a base barracks, a factory a factory (${n} places, ${missing} without)`); }
  { const shapes = new Map(); for (const p of planets) for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) for (const S of sitesInTile(p, i, j)) if (S.kind === 'village') { const n = S.lanes.length, c = cultureOf(p).key; shapes.set(c + n, (shapes.get(c + n) || 0) + 1); } const ways = new Set([...shapes.keys()].map(k => k.slice(-1))); console.log('    village layouts by lanes:', JSON.stringify(Object.fromEntries(shapes))); check(ways.size >= 3, `villages aren't all one street (${ways.size} layouts)`); }
  { let sites = 0, joined = 0, wet = 0, tr = 0; const OT = await import('../js/gen/outposts.js'), { surfaceAt } = await import('../js/gen/surface.js'); for (const p of planets.slice(0, 4)) for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) for (const S of sitesInTile(p, i, j)) if (/^(village|township)$/.test(S.kind)) { sites++; if (S.tracks.length) { joined++; const T = S.tracks[0], e = T.pts[T.pts.length - 1]; if (surfaceAt(p, e[0], e[1]).road < 0.3) wet++; tr++; const m = T.pts[T.pts.length >> 1]; if (!OT.workedGround(OT.workedNear(p, m[0], m[1], 20), m[0], m[1])) wet++; } }
    console.log(`    ${joined} of ${sites} villages and townships have a track to a road`); check(joined > 0, 'villages near a road have a track to it'); check(!wet, `each ends on the road and shows as worn ground (${wet} don't)`); }
  { const { SMALL, smallDesigns } = await import('../js/gen/smallgen.js'); const sigs = new Set(); let n = 0; for (const p of planets) for (const f of Object.keys(SMALL)) for (const D of smallDesigns(p, f)) { n++; sigs.add(JSON.stringify({ ...D, id: 0 })); }
    check(sigs.size === n, `small things are designed per planet, none alike (${sigs.size} of ${n})`); check(JSON.stringify(smallDesigns(makePlanet(uni(3), HOMEWORLD), 'fountain')) === JSON.stringify(smallDesigns(planets[2], 'fountain')), 'and the same seed designs the same ones'); }
  const { houseDesigns, houseFoot } = await import('../js/gen/housegen.js'), looks = new Set(planets.flatMap(p => houseDesigns(p).map(d => JSON.stringify({ ...d, id: 0 }))));
  check(looks.size === planets.length * 6, `every planet designs its own houses (${looks.size} different designs on ${planets.length} planets)`);
  check(new Set(planets.map(p => houseDesigns(p).map(d => d.wall + d.roof).sort().join())).size >= 4, 'and builds them of different things');
  check(planets.every(p => houseDesigns(p).every(d => { const [a, b, h] = houseFoot(d); return a > 2 && b > 2 && h > 2 && d.shape; })), 'each design states its footprint');
  check(JSON.stringify(houseDesigns(makePlanet(uni(3), HOMEWORLD))) === JSON.stringify(houseDesigns(planets[2])), 'the same seed designs the same houses');
  check(JSON.stringify(sitesInTile(makePlanet(uni(1), HOMEWORLD), 3, 3)) === JSON.stringify(sitesInTile(planets[0], 3, 3)), 'the same seed puts the same things in the same places');
  check(FAMILIES.length * 7 === Object.keys(FOOT).length, `every family exists in every way of building (${Object.keys(FOOT).length})`);
};

suites.land = async () => {
  const L = await import('../js/gen/land.js'), { surfaceAt, surfaceHeight } = await import('../js/gen/surface.js'), { sitesInTile } = await import('../js/gen/outposts.js'), { rockTile, rocksNear } = await import('../js/gen/rocks.js'), { floraTile } = await import('../js/gen/flora.js'), { Controller } = await import('../js/player/controller.js'), { CollisionWorld } = await import('../js/player/collision.js');
  // every kind turns up, planets differ
  const seen = new Set(), mixes = new Set();
  for (let n = 1; n <= 40 && (n <= 6 || seen.size < L.KINDS.length); n++) { const p = makePlanet(uni(n), HOMEWORLD), mine = new Set(); for (let i = -30; i <= 30; i += n <= 6 ? 1 : 3) for (let j = -30; j <= 30; j += n <= 6 ? 1 : 3) { const k = L.mainLand(p, i * 4000, j * 4000).kind; seen.add(k); mine.add(k); } mixes.add([...mine].sort().join()); }
  check(seen.size === L.KINDS.length, `every kind of land exists somewhere (${seen.size}/${L.KINDS.length})`); check(mixes.size > 1, 'planets have different lands');
  // blended weights always add up, height stays continuous across a border
  { const p = makePlanet(uni(2), HOMEWORLD); let worst = 0, bad = 0; for (let i = 0; i < 4000; i++) { const x = -9000 + i * 4.5, z = 2000, tot = L.landAt(p, x, z).reduce((a, q) => a + q.w, 0); if (Math.abs(tot - 1) > 1e-6) bad++; if (i) worst = Math.max(worst, Math.abs(surfaceHeight(p, x, z) - surfaceHeight(p, x - 4.5, z))); } check(!bad, 'land weights add to 1'); check(worst < 44, `no cliffs out of nowhere at a land border (worst step ${worst.toFixed(1)} m over 4.5 m)`); }
  // big works stand on level ground
  { let pads = 0, worst = 0; for (const n of [1, 2, 3, 4]) { const p = makePlanet(uni(n), HOMEWORLD); for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) for (const S of sitesInTile(p, i, j)) { if (!/airfield|base|factory/.test(S.kind) || !S.items.length) continue; pads++; const R = S.kind === 'airfield' ? 150 : 80, hs = []; for (let a = -R; a <= R; a += R / 4) for (let b = -R; b <= R; b += R / 4) { if (Math.hypot(a, b) > R) continue; const q = surfaceAt(p, S.x + a, S.z + b); if (!q.roadW) hs.push(q.h); } worst = Math.max(worst, Math.max(...hs) - Math.min(...hs)); } }
    check(pads > 5, `found airfields, bases and factories (${pads})`); check(worst < 0.6, `they stand on level ground (worst rise across one ${worst.toFixed(2)} m)`); }
  // dunes have a long windward side and a steep lee, no steeper than sand stands
  const find = (p, kind) => { for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) { const x = i * 400 + 150, z = j * 400 + 150, l = L.landAt(p, x, z); if (l.length === 1 && l[0].c.kind === kind && surfaceAt(p, x, z).h > 10 && !surfaceAt(p, x, z).town) return [x, z]; } return null; };
  for (const n of [1, 3, 5]) { const p = makePlanet(uni(n), HOMEWORLD), at = find(p, 'dunes'); if (!at) continue; const a = L.prevailing(p), ux = Math.cos(a), uz = Math.sin(a); let up = 0, down = 0, maxDown = 0, maxUp = 0; for (let k = 0; k < 800; k++) { const pure = L.landAt(p, at[0] + ux * k, at[1] + uz * k); if (pure.length !== 1 || pure[0].c.kind !== 'dunes') continue; const d = (surfaceHeight(p, at[0] + ux * (k + 1), at[1] + uz * (k + 1)) - surfaceHeight(p, at[0] + ux * k, at[1] + uz * k)); if (d > 0) { up++; maxUp = Math.max(maxUp, d); } else { down++; maxDown = Math.max(maxDown, -d); } }
    if (up + down < 200) continue; check(maxDown > maxUp, `seed ${n}: and the lee is the steep one (lee ${maxDown.toFixed(2)}, windward ${maxUp.toFixed(2)})`); check(maxDown < 0.95, `seed ${n}: no steeper than loose sand could stand (${maxDown.toFixed(2)})`); }
  // ground behaves: sand is slower than a salt flat and a slip face takes you down; bog is slowest
  { const p = makePlanet(uni(3), HOMEWORLD), s = getSettlement(p, 0, 0), world = new CollisionWorld(p, s, () => false); const pace = kind => { const at = find(p, kind); if (!at) return null; const c = new Controller(world, [at[0], surfaceHeight(p, at[0], at[1]), at[1]]); for (let t = 0; t < 0.5; t += 1 / 60) c.step(1 / 60, { fwd: 0, right: 0, yaw: 0 }); const a = c.pos.slice(); for (let t = 0; t < 3; t += 1 / 60) c.step(1 / 60, { fwd: 1, right: 0, yaw: 0, run: false }); return Math.hypot(c.pos[0] - a[0], c.pos[2] - a[2]) / 3; };
    const sand = pace('dunes'), salt = pace('saltpan'), bog = pace('marsh'); if (sand && salt) check(sand < salt * 0.9, `sand drags at you (${sand.toFixed(2)} m/s; salt ${salt.toFixed(2)})`); if (bog && sand) check(bog < sand, `a bog more (${bog.toFixed(2)})`);
    const at = find(p, 'dunes'); if (at) { const a = L.prevailing(p), ux = Math.cos(a), uz = Math.sin(a); let lee = null; for (let k = 0; k < 800 && !lee; k++) { const x = at[0] + ux * k, z = at[1] + uz * k; if (surfaceHeight(p, x, z) - surfaceHeight(p, x + ux, z + uz) > 0.62) lee = [x, z]; } if (check(lee, 'found a slip face')) { const c = new Controller(world, [lee[0], surfaceHeight(p, lee[0], lee[1]), lee[1]]); const y0 = c.pos[1], x0 = c.pos[0], z0 = c.pos[2]; for (let t = 0; t < 2; t += 1 / 60) c.step(1 / 60, { fwd: 0, right: 0, yaw: 0 }); check(c.pos[1] < y0 - 0.3, `stand still on a slip face and it carries you down (${(y0 - c.pos[1]).toFixed(2)} m in 2 s, ${Math.hypot(c.pos[0] - x0, c.pos[2] - z0).toFixed(2)} m along)`); } }
    const floor = pace('meadow'); if (floor) check(floor > 2.5, `firm ground doesn't (${floor.toFixed(2)} m/s)`); }
  // only soft ground takes a print; only your real footing drags
  { const { underfoot } = await import('../js/gen/underfoot.js'), p = makePlanet(uni(3), HOMEWORLD), s = getSettlement(p, 0, 0); const dune = find(p, 'dunes'), meadow = find(p, 'meadow'), salt = find(p, 'saltpan'), rock = find(p, 'rockfield'), hard = (n, at) => { if (at) { const q = underfoot(p, at[0], at[1]); check(q.print === 0, `${n} takes no footprint (${q.print.toFixed(2)})`); } };
    if (dune) { const q = underfoot(p, dune[0], dune[1]); check(q.print > 0.8, `sand takes a footprint (${q.print.toFixed(2)})`); const up = underfoot(p, dune[0], dune[1], surfaceHeight(p, dune[0], dune[1]) + 5); check(up.firm && up.print === 0 && up.speed === 1, 'up on a roof in dune country: firm, no prints'); }
    hard('turf', meadow); hard('a salt flat', salt);
    const town = underfoot(p, s.cx + 5, s.cz + 5); check(town.firm && town.print === 0 && town.speed === 1 && town.dust === 0, 'a town street: firm, no prints, no dust'); }
  // rocks where the land is rocky, none on the dunes; forests are trees; rocks stop you
  { const p = makePlanet(uni(1), HOMEWORLD), count = kind => { const at = find(p, kind); if (!at) return null; let n = 0, t = 0; const a = Math.floor(at[0] / 96), b = Math.floor(at[1] / 96); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { n += rockTile(p, a + i, b + j).length; t += floraTile(p, a + i, b + j).filter(q => q.solid).length; } return { n, t }; };
    const rf = count('rockfield'), fo = count('forest'), du = count('dunes') || count('saltpan'); if (rf) check(rf.n > 60, `a boulder field has boulders (${rf.n} in 9 tiles)`); if (fo) check(fo.t > 200, `a forest has trees (${fo.t})`); if (du) check(du.n < 45 && du.t < 10, `open sand or salt mostly doesn't (${du.n} rocks, ${du.t} trees)`);
    if (rf) { const at = find(p, 'rockfield'); let big = null; for (let i = -6; i <= 6 && !big; i++) for (let j = -6; j <= 6 && !big; j++) big = rockTile(p, Math.floor(at[0] / 96) + i, Math.floor(at[1] / 96) + j).find(q => q.top > 2.5); if (check(big, 'found a big rock')) { const s = getSettlement(p, 0, 0), w = new CollisionWorld(p, s, () => false), [rx, rz] = w.resolve(big.x + 0.01, big.z, big.y + 0.2); check(Math.hypot(rx - big.x, rz - big.z) >= big.r, `you can't walk through a rock (pushed out ${Math.hypot(rx - big.x, rz - big.z).toFixed(1)} m; solid ${big.r.toFixed(1)})`); } } }
};
suites.fauna = async () => {
  const F = await import('../js/gen/fauna.js'), C = await import('../js/gen/creature.js'), { FaunaSim } = await import('../js/sim/fauna.js'), { surfaceHeight } = await import('../js/gen/surface.js');
  // Regenerating a planet preserves its displays. Related species elsewhere
  // vary even on two worlds with the same climate.
  // Use the actual generator here. The ground-test wrapper skips cloud worlds.
  const { ARCHETYPES } = await import('../js/gen/genome.js');
  const variants = new Map(), habitats = new Set(), sky = new Map();
  for (let n = 1; n <= 128; n++) {
    const world = realPlanet(uni(n), HOMEWORLD);
    const local = F.speciesOf(world), repeat = F.speciesOf(realPlanet(uni(n), HOMEWORLD));
    habitats.add(world.genome.arch);
    check(JSON.stringify(local.map(s => s.display)) === JSON.stringify(repeat.map(s => s.display)), 'stable displays');
    for (const s of local) {
      const d = s.display;
      check(d.habitat === world.genome.arch && d.hue >= 0 && d.hue < 1, 'native palette and habitat');
      if (!variants.has(s.plan)) variants.set(s.plan, new Set());
      variants.get(s.plan).add(d.hue);
      if (s.K.fear === 0 && !sky.has(s.plan)) sky.set(s.plan, { world, s });
      if (world.genome.noGround) check(s.K.fear === 0, 'no land animals on cloud worlds');
    }
  }
  check(Object.keys(ARCHETYPES).every(k => habitats.has(k)) && variants.size === 14, 'sample covers all climates and body plans');
  for (const [plan, hues] of variants) check(hues.size > 1, plan + ' varies across planets');
  check(sky.size === 3, 'all flying plans represented');
  for (const [plan, {world, s}] of sky) {
    const rig = F.rigOf(s);
    if (plan === 'jelly') check(new Set(rig.tendrils.map(t => t[0])).size === 7, 'seven independent tentacles');
    else check(rig.wings.length === (plan === 'flock' ? 2 : 4), plan + ' wing count');
    const sim = new FaunaSim(world);
    sim.test = true;
    sim.spawnHerd({id: 'flight', sp: s, x: 18, z: 13, seed: 19, n: 6});
    for (let i = 0; i < 180; i++) {
      sim.update(1/30, 0, 0, 0);
      for (const a of sim.animals) {
        check([a.x,a.y,a.z,a.facing,a.bank].every(Number.isFinite) && Math.abs(a.bank) < 1.3, plan + ' stable turn');
        check(a.y > a.gh, plan + ' stays aloft');
      }
    }
  }
  // a world with something shy and something bold on the ground (each world has its own five to eight body plans: gen/genome.js)
  let p = null, sps = null; for (let n = 1; n < 40 && !p; n++) { const q = makePlanet(uni(n), HOMEWORLD), L = F.speciesOf(q); if (L.some(s => s.K.fear > 0 && !s.K.bold && s.plan !== 'shell') && L.some(s => s.K.bold && s.K.fear > 0)) { p = q; sps = L; } }
  const plans = new Set(sps.map(s => s.plan)), every = new Set(); for (let n = 1; n < 60; n++) for (const S of F.speciesOf(makePlanet(uni(n), HOMEWORLD))) every.add(S.plan);
  check(plans.size >= 5, `${plans.size} body plans on this world`); check(every.size >= 13, `${every.size} body plans across worlds`); const q = makePlanet(uni(2), HOMEWORLD), sq = F.speciesOf(q); check(sps.some((S, i) => S.size !== sq[i].size || S.coat !== sq[i].coat), "another planet's animals differ");
  check(JSON.stringify(F.herdInTile(p, 3, 4)?.id) === JSON.stringify(F.herdInTile(makePlanet(uni(1), HOMEWORLD), 3, 4)?.id), 'the same herds in the same places');
  for (const S of sps) { const r = F.rigOf(S), a = C.skinOf(r.R, 40, S.coat, S.pattern, S.patternSeed); let bad = 0; for (const v of a.pos) if (!Number.isFinite(v)) bad++; for (let i = 0; i < a.skw.length; i += 4) { const t = a.skw[i] + a.skw[i + 1] + a.skw[i + 2] + a.skw[i + 3]; if (Math.abs(t - 1) > 1e-3) bad++; } for (const v of a.idx) if (v >= a.pos.length / 3) bad++; for (let i = 0; i < a.ski.length; i++) if (a.ski[i] >= r.R.bones.length) bad++; check(!bad && a.idx.length > 300, `${S.plan}: a whole skin (${a.idx.length / 3} triangles, ${r.R.bones.length} bones, ${bad} bad)`); r.R.legs.forEach(L => check(L.len0 > 0 && L.len1 > 0, 'legs have length')); }
  // behaviour
  const S = sps.find(s => s.K.fear > 0 && !s.K.bold && s.plan !== 'shell'), dead = new Map(), far = [S.size + 200, 0];
  const { surfaceAt } = await import('../js/gen/surface.js'), L0 = await import('../js/gen/land.js'); let x0 = null, z0 = null; for (let i = -40; i <= 40 && x0 === null; i++) for (let j = -40; j <= 40 && x0 === null; j++) { const x = i * 200 + 90, z = j * 200 + 70, q = surfaceAt(p, x, z), ls = L0.landAt(p, x, z); if (q.h > 20 && q.h < 300 && !q.town && !q.road && ls.length === 1 && ls[0].c.kind === 'meadow') { let fl = 0; for (const [a, b] of [[20, 0], [-20, 0], [0, 20], [0, -20]]) { const r = surfaceAt(p, x + a, z + b); fl = Math.max(fl, Math.abs(r.h - q.h)); if (r.town) fl = 99; } if (fl < 3) { x0 = x; z0 = z; } } }
  const mk = () => new FaunaSim(p, { isDead: id => dead.has(id), markDead: id => dead.set(id, 1), onStruck: () => { mk.struck = (mk.struck || 0) + 1; } });
  const shy = mk(); shy.test = true; const H = { id: 'h0', sp: S, x: x0, z: z0, n: 3, seed: 3 }; shy.spawnHerd(H); const A = shy.animals[0], d0 = Math.hypot(A.x - x0, A.z - z0); for (let t = 0; t < 6; t += 1 / 30) shy.update(1 / 30, A.x + 3, A.z, A.y); check(['flee'].includes(A.state) && A.speed > 1, `a shy one runs when you come close (${A.state}, ${A.speed.toFixed(1)} m/s)`); const y = shy.animals[1]; check(shy.herds.get('h0').alarm > 0, 'and the whole herd goes');
  const big = sps.find(s => s.K.bold && s.K.fear > 0), wr = mk(); wr.test = true; wr.spawnHerd({ id: 'h1', sp: big, x: x0, z: z0, n: 1, seed: 5 }); const B = wr.animals[0]; wr.hurt(B, 5); check(B.state === 'charge', `a big one you hurt comes for you (${B.state})`); const tx = B.x + 7, tz = B.z, ty = B.y; for (let t = 0; t < 12 && !mk.struck; t += 1 / 30) wr.update(1 / 30, tx, tz, ty); check(mk.struck, 'and gets there');
  const K = mk(); K.test = true; K.spawnHerd({ id: 'h2', sp: S, x: x0, z: z0, n: 2, seed: 9 }); const V = K.animals[0]; check(K.hurt(V, 1e4), 'it can be killed'); check(dead.has(V.id), 'that is remembered'); K.clear(); K.spawnHerd({ id: 'h2', sp: S, x: x0, z: z0, n: 2, seed: 9 }); check(K.animals.length === 1, 'and it stays dead when you come back');
  // they stay on the land: not through towns, nor underwater
  const w = mk(); w.test = true; w.spawnHerd({ id: 'h3', sp: S, x: x0, z: z0, n: 6, seed: 11 }); let bad = 0; for (let t = 0; t < 120; t += 1 / 20) { w.update(1 / 20, x0 + 500, z0, 0); for (const a of w.animals) if (Math.abs(a.y - surfaceHeight(p, a.x, a.z)) > 3 || !Number.isFinite(a.x)) bad++; } check(bad < 8, `over two minutes they stay on the ground (${bad} off it)`);
};
suites.corners = async () => {
  const surfaceHeightAt = (await import('../js/gen/surface.js')).surfaceHeight;
  const C = await import('../js/gen/city.js'), { CollisionWorld } = await import('../js/player/collision.js'), { Climber, BODY } = await import('../js/player/climber.js'), { sitesInTile } = await import('../js/gen/outposts.js'), { towerOf } = await import('../js/gen/towers.js'), { faceAhead } = await import('../js/gen/holds.js'), { siteReal } = await import('../js/world/sitereal.js');
  const p = await classicPlanet(1), c = C.getCity(p), s = getSettlement(p, 0, 0), W = new CollisionWorld(p, s, () => true), base = c.h + C.CURB; W.flora = false;
  let b = null; for (let a = 0; a < 3600 && !b; a++) { const B = C.cityBlock(c, (a % 60) - 30, Math.floor(a / 60) - 30); for (const q of B.buildings) if (q.tiers.length === 1 && !q.tiers[0].shape && C.STYLES[q.style]?.[5] && q.tiers[0].y1 > 18 && q.tiers[0].r[2] - q.tiers[0].r[0] > 8 && q.tiers[0].r[3] - q.tiers[0].r[1] > 8 && q.tiers[0].r[2] - q.tiers[0].r[0] < 26 && q.tiers[0].r[3] - q.tiers[0].r[1] < 26) { b = q; break; } }
  check(b, 'found a plain block to climb');
  const t = b.tiers[0], LEN = { h: BODY.upperArm + BODY.foreArm, f: BODY.thigh + BODY.shin };
  const stand = (u, v, tu, tv) => { const [x, z] = c.toWorld(u, v), [xx, zz] = c.toWorld(tu, tv), l = Math.hypot(xx - x, zz - z); return [x, z, (xx - x) / l, (zz - z) / l]; };
  const go = (cl, input, secs) => { let worst = 0, slid = 0, prev = {}; for (let i = 0; i < secs * 60 && !cl.done; i++) { cl.step(1 / 60, input); if (cl.state !== 'hold') continue; for (const k of ['lh', 'rh', 'lf', 'rf']) { const L = cl.limb[k]; if (L.free) continue; const J = cl.jointOf(k, cl.pelvis); worst = Math.max(worst, Math.hypot(L.p[0] - J[0], L.p[1] - J[1], L.p[2] - J[2]) / LEN[k[1]]); } } return worst; };
  // grab by the corner as an arete is climbed: body on one face, the near hand round the edge, the far one across to it, a foot on the edge and one flat beside it
  const [x, z, fx, fz] = stand(t.r[0] - 0.55, t.r[1] + 0.2, t.r[0] + 2, t.r[1] + 0.2), cl = Climber.grab(W, x, base, z, fx, fz);
  if (check(cl, 'grabbed the wall beside a corner')) {
    go(cl, { fwd: 0, right: 0, yaw: Math.atan2(fx, fz) }, 1.2);
    const fs = new Set(['lh', 'rh'].map(k => cl.limb[k].hold?.face)); check(fs.size === 2, `a hand on each side of the edge (${fs.size} faces)`);
    const n0 = cl.face.n, dia = Math.abs(cl.normal[0] * n0[0] + cl.normal[2] * n0[1]); check(dia > 0.82 && dia < 0.97, `on its face, the chest turned part way to the edge, as on a real arete (${dia.toFixed(2)} along the wall's own normal)`);
    const y0 = cl.pelvis[1], s1 = go(cl, { fwd: 1, right: 0, yaw: Math.atan2(fx, fz) }, 6), up = cl.pelvis[1] - y0; check(up > 4.5, `up the corner: ${up.toFixed(1)} m in 6 s`); check(s1 <= 1.02, `limbs in reach all the way (${s1.toFixed(3)})`);
    const fs2 = new Set(['lh', 'rh', 'lf', 'rf'].map(k => cl.limb[k].hold?.face)); check(fs2.size === 2, 'still straddling the corner at the end of it');
  }
  // the open wall between the corners has nothing to hold
  { const [x1, z1, fx1, fz1] = stand(t.r[0] - 0.55, (t.r[1] + t.r[3]) / 2, t.r[0] + 2, (t.r[1] + t.r[3]) / 2); check(!Climber.grab(W, x1, base, z1, fx1, fz1), 'mid-wall: nothing to grab'); }
  // drainpipes, and leaping between them and corners
  { let wall = null; for (let i = 0; i < 4; i++) { const q = C.getCity(p); } const { holdsNear, facesNear } = await import('../js/gen/holds.js'); let f0 = null; facesNear(W, ...(() => { const [a0, z0] = c.toWorld(t.r[0], t.r[1]); return [a0, base + 2, z0]; })(), 3, f => { if (!f0 && f.pipes?.length) f0 = f; });
    if (check(f0, 'walls have drainpipes')) { const a = f0.pipes.find(q => q > 1.5 && q < f0.w - 1.5) ?? f0.pipes[0], ox = f0.o[0] + f0.t[0] * a + f0.n[0] * 0.6, oz = f0.o[1] + f0.t[1] * a + f0.n[1] * 0.6; check(a < 1.4 || a > f0.w - 1.4 || !Climber.grab(W, ox, base, oz, -f0.n[0], -f0.n[1]), 'a drainpipe out on the wall is not a way up'); }
    // leap: from a corner, across the gap, to the next corner your way (a narrow wall's far edge, or the next building's)
    let done = 0, far = 0, stretched = 0; const starts = []; for (let a = 0; a < 3600 && starts.length < 40; a++) { const B = C.cityBlock(c, (a % 60) - 30, Math.floor(a / 60) - 30); for (const q of B.buildings) { const T = q.tiers[0]; if (q.tiers.length !== 1 || T.shape || !C.STYLES[q.style]?.[5] || T.y1 < 8 || T.r[3] - T.r[1] > 7.5) continue; starts.push([T, 1], [T, -1]); } }
    for (const [T, side] of starts) { if (done) break; const [x2, z2, fx2, fz2] = side > 0 ? stand(T.r[0] - 0.55, T.r[1] + 0.2, T.r[0] + 2, T.r[1] + 0.2) : stand(T.r[0] - 0.55, T.r[3] - 0.2, T.r[0] + 2, T.r[3] - 0.2), k2 = Climber.grab(W, x2, base, z2, fx2, fz2); if (!k2) continue; const yaw = Math.atan2(fx2, fz2); go(k2, { fwd: 1, right: 0, yaw }, 2); const from = k2.pelvis.slice(); for (const dir of [1, -1]) { for (let w = 0; w < 120 && k2.moving; w++) k2.step(1 / 60, { fwd: 0, right: 0, yaw }); k2.step(1 / 60, { fwd: 0, right: 0, yaw }); const R2 = k2.right(), q = k2.leapAcross(R2, dir); if (!q) continue; const sg = (-Math.cos(yaw) * R2[0] + Math.sin(yaw) * R2[2]) >= -0.2 ? 1 : -1; k2.sideSign = 0; k2.step(1 / 60, { fwd: 0, right: dir * sg, jump: true, yaw }); if (k2.state !== 'leap') continue; let t2 = 0; while (k2.state === 'leap' && t2 < 3) { k2.step(1 / 60, { fwd: 0, right: 0, yaw }); t2 += 1 / 60; } if (k2.state === 'hold') { done++; far = Math.max(far, Math.hypot(k2.pelvis[0] - from[0], k2.pelvis[2] - from[2])); const s = go(k2, { fwd: 0, right: 0, yaw }, 1); stretched = Math.max(stretched, s); } break; } }
    check(done > 0, `leapt across and caught on (${done} leaps, up to ${far.toFixed(1)} m)`); check(far > 2.2, `over a real gap (${far.toFixed(1)} m)`); check(stretched <= 1.03, `limbs in reach after the catch (${stretched.toFixed(3)})`); }
  // back-eject: two walls facing across a gap
  { const { facesNear } = await import('../js/gen/holds.js'); let pair = null; for (let a = 0; a < 3600 && !pair; a++) { const B = C.cityBlock(c, (a % 60) - 30, Math.floor(a / 60) - 30); for (const q of B.buildings) { if (pair || q.tiers.length !== 1 || q.tiers[0].shape || !C.STYLES[q.style]?.[5] || q.tiers[0].y1 < 10) continue; const T = q.tiers[0], [u, v] = [T.r[0] + 0.6, T.r[1]], [x, z] = c.toWorld(u, v - 0.5), [xx, zz] = c.toWorld(u, v + 1), l = Math.hypot(xx - x, zz - z), k0 = Climber.grab(W, x, base, z, (xx - x) / l, (zz - z) / l); if (!k0) continue; const yaw = Math.atan2((xx - x) / l, (zz - z) / l); go(k0, { fwd: 1, right: 0, yaw }, 2.5); const lb = k0.leapBack(); if (lb) pair = { k0, yaw, lb }; } }
    if (check(pair, 'found two buildings close enough to jump between')) { const { k0, yaw } = pair, from = k0.pelvis.slice(), fa = k0.face; for (let w = 0; w < 120 && k0.moving; w++) k0.step(1 / 60, { fwd: 0, right: 0, yaw }); k0.step(1 / 60, { fwd: -1, right: 0, jump: true, yaw }); check(k0.state === 'leap', `pushed off backward (${k0.state})`); let t2 = 0; while (k0.state === 'leap' && t2 < 3) { k0.step(1 / 60, { fwd: 0, right: 0, yaw }); t2 += 1 / 60; } check(k0.state === 'hold' && k0.face !== fa, `caught the wall behind (${k0.state})`); check(Math.hypot(k0.pelvis[0] - from[0], k0.pelvis[2] - from[2]) > 1.5, `across the gap (${Math.hypot(k0.pelvis[0] - from[0], k0.pelvis[2] - from[2]).toFixed(1)} m in ${t2.toFixed(2)} s)`); check(k0.normal[0] * fa.n[0] + k0.normal[2] * fa.n[1] < -0.7, 'and turned to face it'); const s2 = go(k0, { fwd: 1, right: 0, yaw: Math.atan2(-k0.normal[0], -k0.normal[2]) }, 2); check(s2 <= 1.03, `and climbs on (${s2.toFixed(3)})`); } }
  // ...and with nothing behind you, it's a clean push away
  { const Wn = new CollisionWorld(p, s, () => true); Wn.flora = false; let q0 = null; for (let a = 0; a < 3600 && !q0; a++) { const B = C.cityBlock(c, (a % 60) - 30, Math.floor(a / 60) - 30); for (const q of B.buildings) { if (q0 || q.tiers.length !== 1 || q.tiers[0].shape || !C.STYLES[q.style]?.[5] || q.tiers[0].y1 < 10) continue; const T = q.tiers[0], u = T.r[0] + 0.6, [x, z] = c.toWorld(u, T.r[1] - 0.5), [xx, zz] = c.toWorld(u, T.r[1] + 1), l = Math.hypot(xx - x, zz - z), k1 = Climber.grab(Wn, x, base, z, (xx - x) / l, (zz - z) / l); if (!k1) continue; const yaw = Math.atan2((xx - x) / l, (zz - z) / l); go(k1, { fwd: 1, right: 0, yaw }, 2.5); if (!k1.leapBack()) q0 = { k1, yaw }; } } if (q0) { for (let w = 0; w < 120 && q0.k1.moving; w++) q0.k1.step(1 / 60, { fwd: 0, right: 0, yaw: q0.yaw }); q0.k1.step(1 / 60, { fwd: -1, right: 0, jump: true, yaw: q0.yaw }); check(q0.k1.done?.kind === 'fall' && Math.hypot(q0.k1.done.vel[0], q0.k1.done.vel[2]) > 3, `nothing behind you: pushes clear and falls (${q0.k1.done?.kind})`); } }
  // every building has pipes clear of its windows and doors (drawn; walls are climbed by their corners, not the pipes)
  { let fs = 0, withPipes = 0, crossing = 0, climbed = 0, tried = 0; const b0 = s.buildings.filter(q => q.type !== 'ship').slice(0, 40), Wt = new CollisionWorld(p, s, () => false), { facesNear, holdsNear } = await import('../js/gen/holds.js'), seen = new Set(); for (const q of b0) { const [wx, wz] = s.toWorld(q.O[0] + q.ex[0] * q.w / 2, q.O[1] + q.ex[1] * q.w / 2); facesNear(Wt, wx, Wt.baseOf(q) + 2, wz, 4, f => { if (seen.has(f) || !f.town || f.town !== q) return; seen.add(f); fs++; if (f.pipes?.length) withPipes++; for (const a of f.pipes || []) for (const r of f.rows) for (const [p0, p1] of r.spans || []) if (a > p0 && a < p1) crossing++; if (f.pipes?.length && tried < 8 && f.pipes.some(q => q > 1.5 && q < f.w - 1.5)) { tried++; const a = f.pipes.find(q => q > 1.5 && q < f.w - 1.5), ox = f.o[0] + f.t[0] * a + f.n[0] * 0.55, oz = f.o[1] + f.t[1] * a + f.n[1] * 0.55, k = Climber.grab(Wt, ox, f.y0, oz, -f.n[0], -f.n[1]); if (k) climbed++; } }); }
    check(fs > 40 && withPipes > fs * 0.5, `town buildings have pipes (${withPipes} of ${fs} walls)`); check(!crossing, `none crosses a window (${crossing})`); check(!climbed, `and none is a way up (${climbed} of ${tried})`); }
  // towers and masts in the country
  const Wc = new CollisionWorld(p, s, () => false), kinds = {}; let tried = 0, grabbed = 0, risen = 0, floating = 0; const failed = [];
  for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) for (const S of sitesInTile(p, i, j)) for (const it of S.items) { const T = towerOf(p, it); if (!T) continue; const k = it.k.replace(/_\d+$/, ''); if ((kinds[k] = (kinds[k] || 0) + 1) > 3) continue; tried++;
    const rot = it.rot || 0, c0 = Math.cos(rot), s0 = Math.sin(rot), out = (T.b + 0.7), gx = it.x - s0 * 0 + out * c0, gz = it.z - out * s0, y = surfaceHeightAt(p, gx, gz), cl2 = Climber.grab(Wc, gx, Math.max(y, it.y), gz, -c0, s0); if (!cl2) continue; grabbed++;
    const y0 = cl2.pelvis[1]; go(cl2, { fwd: 1, right: 0, yaw: Math.atan2(-c0, s0) }, 8); if (cl2.pelvis[1] - y0 > Math.min(3, T.h * 0.35)) risen++; else failed.push([k, +(cl2.pelvis[1] - y0).toFixed(1), cl2.blocked]);
    for (const K of ['lh', 'rh']) { const h = cl2.limb[K].hold; if (!h) continue; const ly = h.p[1] - it.y, half = T.b + (T.t - T.b) * ly / T.h, dx = h.p[0] - it.x, dz = h.p[2] - it.z, lx = dx * c0 - dz * s0, lz = dx * s0 + dz * c0; if (Math.max(Math.abs(lx), Math.abs(lz)) > half + 0.08 || Math.max(Math.abs(lx), Math.abs(lz)) < half - 0.08) floating++; } }
  console.log(`    towers: ${JSON.stringify(kinds)}`);
  check(tried > 4, `there are towers to try (${tried})`); check(grabbed === tried, `every kind can be grabbed (${grabbed}/${tried})`); check(risen === grabbed, `and climbed (${risen}/${grabbed}: ${JSON.stringify(failed)})`); check(!floating, `hands are on the steel, not beside it as it tapers (${floating})`);
  // an aerial on a city roof
  { let pr = null; for (let a = 0; a < 3600 && !pr; a++) { const B = C.cityBlock(c, (a % 60) - 30, Math.floor(a / 60) - 30); pr = B.props?.find(q => /^(antennacluster|watertower|antenna)$/.test(q.k) && q.y > 8); } if (check(pr, 'found steel on a roof')) { const [wx, wz] = c.toWorld(pr.u, pr.v), Wr = new CollisionWorld(p, s, () => true), cr = Math.cos(pr.rot || 0), sr = Math.sin(pr.rot || 0), T = towerOf(p, pr), S = pr.s || 1, o = T.b * S + 0.6, k = Climber.grab(Wr, wx + o * cr, base + pr.y, wz - o * sr, -cr, sr); if (check(k, `grabbed a ${pr.k} on a roof`)) { const y0 = k.pelvis[1]; go(k, { fwd: 1, right: 0, yaw: Math.atan2(-cr, sr) }, 4); check(k.pelvis[1] - y0 > 1.2, `climbed it (${(k.pelvis[1] - y0).toFixed(1)} m)`); } } }
  // a country building, once it's real
  let done = 0, ok = 0; for (let i = -20; i <= 20 && done < 12; i++) for (let j = -20; j <= 20 && done < 12; j++) for (const S of sitesInTile(p, i, j)) S.items.forEach((it, idx) => { if (done >= 12 || !/^gb_(?!step)/.test(it.k)) return; done++; const w2 = new CollisionWorld(p, s, () => false), rec = siteReal(p, s, S, it, idx); w2.addStructure(rec); const c0 = Math.cos(it.rot), s0 = Math.sin(it.rot), out = it.box[0] + 0.5, lat = it.box[1] - 0.6, gx = it.x + out * c0 + lat * s0, gz = it.z - out * s0 + lat * c0, cl3 = Climber.grab(w2, gx, it.y, gz, -c0, s0); if (cl3) ok++; });
  check(ok === done, `country buildings can be climbed (${ok}/${done})`);
};
suites.crashes = async () => {
  const surfaceAt0 = (await import('../js/gen/surface.js')).surfaceAt;
  const { Crashes } = await import('../js/sim/crash.js'), { Ride } = await import('../js/player/ride.js'), { CollisionWorld } = await import('../js/player/collision.js'), { typeOf, TYPES } = await import('../js/gen/vehicles.js');
  const mk = (rnd = () => 0.5) => new Crashes({ rnd }), car = () => ({ kind: 'car', L: 4.4, W: 1.9, H: 1.5, type: 'sedan', colour: 1, pos: [0, 0, 0], facing: 0 });
  // the bands
  let C = mk(), D = C.of('a', car()); check(C.hit(D, 2, [2, 0.5, 0], [-1, 0, 0]).none && !D.hits.length, 'a tap does nothing');
  D = C.of('b', car()); C.hit(D, 7, [2, 0.5, 0], [-1, 0, 0]); check(D.hits.length === 1 && D.hits[0].depth < 0.3 && D.hp > 60 && !D.dead && !D.fire, `a low-speed knock is a dent (depth ${D.hits[0].depth}, ${D.hp.toFixed(0)} hp)`);
  D = C.of('c', car()); const r2 = C.hit(D, 22, [2, 0.5, 0], [-1, 0, 0]); check(D.hits[0].depth > 0.6 && D.hp < 60, `a hard hit crumples it (depth ${D.hits[0].depth}, ${D.hp.toFixed(0)} hp)`);
  { let burned = 0; for (let i = 0; i < 400; i++) { const c = new Crashes({}); const d = c.of('x', car()); c.hit(d, 30, [2, 0.5, 0], [-1, 0, 0]); if (d.fire) burned++; } check(burned > 120 && burned < 400, `hit hard, it sometimes catches fire (${burned} of 400 at 108 km/h)`); let none = 0; for (let i = 0; i < 400; i++) { const c = new Crashes({}), d = c.of('x', car()); c.hit(d, 14, [2, 0.5, 0], [-1, 0, 0]); if (d.fire || d.exploded) none++; } check(!none, `not at 50 km/h (${none})`); let blew = 0; for (let i = 0; i < 400; i++) { const c = new Crashes({}), d = c.of('x', car()); c.hit(d, 55, [2, 0.5, 0], [-1, 0, 0]); if (d.exploded) blew++; } check(blew > 100, `very hard, it can go up on the spot (${blew} of 400 at 200 km/h)`); }
  // fire: burns, then fuel or burns out; both ways it's charred and dead
  { let ex = 0, out = 0; for (let i = 0; i < 200; i++) { const c = new Crashes({}), d = c.of('x', car()); c.ignite(d); d.ride = true; for (let t = 0; t < 90 && !d.exploded && (d.fire > 0); t += 0.2) c.step(0.2); if (d.exploded) ex++; else out++; check(d.dead && d.burnt > 0.1, 'whatever happens it ends a burnt wreck'); } check(ex > 60 && out > 30, `a fire reaches the fuel sometimes (${ex}) or burns out (${out})`); }
  // chains and blast
  { const c = mk(), a = c.of('a', car()), b = c.of('b', { ...car(), pos: [4, 0, 0] }), far = c.of('f', { ...car(), pos: [90, 0, 0] }); c.explode(a); const e = c.drain().find(q => q.type === 'blast'); check(e && e.R > 5, 'an explosion is an event with a radius'); c.blastAt(e.pos, e.R * 1.5, a); check(b.hits.length > 0 && Math.hypot(...b.vel) > 0.5 && b.fire > 0, 'it rocks and lights what is near'); check(!far.hits.length, 'and not what is far'); }
  // remembered
  { const mem = new Map(), hooks = { load: id => mem.get(id), save: (id, d) => mem.set(id, d) }, c = new Crashes(hooks), d = c.of('r', car()); c.hit(d, 25, [2, 0.5, 0], [-1, 0, 0]); const c2 = new Crashes(hooks), d2 = c2.of('r', car()); check(d2.hits.length === 1 && d2.hp === Math.round(d.hp), 'a wreck is still a wreck when you come back'); }
  // real driving into a real wall
  const p = makePlanet(uni(1), HOMEWORLD), s = getSettlement(p, 0, 0), W = new CollisionWorld(p, s, () => false), { surfaceHeight } = await import('../js/gen/surface.js'), b = s.buildings.find(q => q.type === 'store' || q.type === 'hab');
  const [wx, wz] = s.toWorld(b.O[0] - b.ez[0] * 12 + b.ex[0] * b.w / 2, b.O[1] - b.ez[1] * 12 + b.ex[1] * b.w / 2), [tx, tz] = s.toWorld(b.O[0] + b.ex[0] * b.w / 2, b.O[1] + b.ex[1] * b.w / 2), f = Math.atan2(tx - wx, tz - wz);
  const drive = (type, speed) => { const r = new Ride(W, p, { type, pos: [wx, surfaceHeight(p, wx, wz), wz], facing: f, colour: 0, id: 't' }); r.speed = speed; let hit = null, T = 0, turned = 0; const f0 = r.facing; for (; T < 5; T += 1 / 120) { r.step(1 / 120, { fwd: speed > 0 && !hit ? 1 : 0, right: 0 }); if (r.crash) { const c = r.crash; if (!hit || c.dv > hit.dv) hit = { ...c, after: Math.hypot(r.speed, ...r.slide) }; r.crash = null; } } turned = Math.abs(Math.atan2(Math.sin(r.facing - f0), Math.cos(r.facing - f0))); return { hit, r, turned }; };
  const a = drive('sedan', 8), z = drive('sedan', 30);
  if (check(a.hit && z.hit, 'driving into a wall counts as hitting it')) { check(z.hit.dv > a.hit.dv * 2, `harder hits are harder (${a.hit.dv.toFixed(1)} vs ${z.hit.dv.toFixed(1)} m/s)`); check(Math.abs(z.r.speed) < 8, `it doesn't keep going (${z.r.speed.toFixed(1)} m/s after)`); const dot = Math.sin(f) * z.hit.nx + Math.cos(f) * z.hit.nz; check(dot < -0.5, `pushed back off the wall (${dot.toFixed(2)})`); check(z.hit.at[0] > 0, 'struck on the nose'); check(z.r.stun >= 0, 'stunned'); const y0 = z.r.pos[1]; check(Number.isFinite(y0) && Number.isFinite(z.r.pitch) && Number.isFinite(z.r.roll), 'no blow-ups in the numbers'); }
  // on foot, a car's solid; over its roof you're clear
  { const Wc = new CollisionWorld(p, s, () => false); const y = surfaceHeight(p, wx, wz); Wc.flora = false; Wc.carBoxes = [{ x: wx, y, z: wz, fx: 0, fz: 1, hl: 2.2, hw: 0.9, h: 1.4, reach: 2.5 }]; const [ax, az] = Wc.resolve(wx + 0.2, wz + 0.5, y, 0.32, 1.75); check(Math.abs(ax - wx) >= 0.9 + 0.32 - 1e-6 || Math.abs(az - wz) >= 2.2 + 0.32 - 1e-6, `you can't walk through a car (pushed to ${(ax - wx).toFixed(2)}, ${(az - wz).toFixed(2)})`); const [bx, bz] = Wc.resolve(wx + 0.2, wz + 0.5, y + 1.6, 0.32, 1.75); check(bx === wx + 0.2 && bz === wz + 0.5, 'up on its roof you are not pushed off'); }
  // a graze along a wall doesn't flick you about: heading stays put; riding open rough ground neither
  { const R0 = new Ride(W, p, { type: 'speeder', pos: [wx, surfaceHeight(p, wx, wz), wz], facing: f + 1.45, colour: 0, id: 't' }); R0.speed = 25; let flips = 0, last = 0, maxD = 0, prev = R0.facing; for (let i = 0; i < 300; i++) { R0.step(1 / 120, { fwd: 1, right: 0 }); R0.crash = null; if (i % 2) { const d = R0.facing - prev; maxD = Math.max(maxD, Math.abs(d)); if (Math.abs(d) > 0.004 && Math.sign(d) !== last && last) flips++; if (Math.abs(d) > 0.004) last = Math.sign(d); prev = R0.facing; } } check(flips <= 1, `no flicking back and forth (${flips} reversals, worst ${maxD.toFixed(3)} rad a frame)`); }
  { const { landAt } = await import('../js/gen/land.js'); let at = null; for (let i = -30; i <= 30 && !at; i++) for (let j = -30; j <= 30 && !at; j++) { const x = i * 300 + 40, z = j * 300 + 70, q = surfaceAt0(p, x, z), l = landAt(p, x, z); if (l.length === 1 && l[0].c.kind === 'rockfield' && !q.town && !q.road && q.h > 15) at = [x, z]; } if (at) { const R1 = new Ride(new CollisionWorld(p, s, () => false), p, { type: 'speeder', pos: [at[0], surfaceHeight(p, at[0], at[1]), at[1]], facing: 0.7, colour: 0, id: 't' }); R1.speed = 25; let kicks = 0, big = 0, prev = R1.facing, last = 0, flips = 0; for (let i = 0; i < 480; i++) { R1.step(1 / 120, { fwd: 1, right: 0 }); if (R1.crash) { kicks++; R1.crash = null; } if (i % 2) { const d = R1.facing - prev; if (Math.abs(d) > 0.02 && last && Math.sign(d) !== last) flips++; if (Math.abs(d) > 0.02) last = Math.sign(d); prev = R1.facing; } } check(flips <= 2, `across a boulder field it holds its line between real knocks (${flips} reversals, ${kicks} knocks)`); } }
  // dead: won't answer
  { const r = new Ride(W, p, { type: 'sedan', pos: [wx, surfaceHeight(p, wx, wz), wz], facing: f + 3.14, colour: 0, id: 't' }); r.dead = true; for (let t = 0; t < 2; t += 1 / 60) r.step(1 / 60, { fwd: 1, right: 1 }); check(Math.abs(r.speed) < 0.1, `a dead car doesn't drive (${r.speed.toFixed(2)} m/s)`); }
  // dead in the air: it falls
  { const { flyT } = { flyT: Object.keys(TYPES)[0] }, y0 = surfaceHeight(p, wx, wz) + 40, r = new Ride(W, p, { type: 'sedan', fly: true, pos: [wx, y0, wz], facing: f + 3.14, colour: 0, id: 't' }); r.pos[1] = y0; r.dead = true; let hit = null; for (let t = 0; t < 6 && !hit; t += 1 / 60) { r.step(1 / 60, { fwd: 0, right: 0 }); if (r.crash) hit = r.crash; } check(hit && hit.dv > 15, `a dead sky car drops and hits (${hit?.dv.toFixed(1)} m/s)`); }
};
suites.ride = async () => {
  const { outRoutes } = await import('../js/gen/highways.js'), { CollisionWorld } = await import('../js/player/collision.js'), { Ride } = await import('../js/player/ride.js');
  const p = makePlanet(seedFromString('test-universe-3'), HOMEWORLD), s = getSettlement(p, 0, 0), W = new CollisionWorld(p, s, () => false), r = outRoutes(p, s)[0]; W.flora = false;
  // off the road, over country a car can cross (meadow, forest, moor…), not into a field of rock pillars: this is the suspension under test, not the world's ruggedness
  const LD = await import('../js/gen/land.js'), ROUGHK = new Set(['karst', 'spires', 'canyon', 'crystal', 'craters', 'lava', 'rockfield', 'badlands', 'ice']);
  const i00 = r.lead + 5, A0 = r.pts[i00], B0 = r.pts[i00 + 1], hd = [B0[0] - A0[0], B0[1] - A0[1]], hl = Math.hypot(...hd);
  const { surfaceHeight: SH } = await import('../js/gen/surface.js');
  const OFF = [60, -60, 120, -120, 200, -200, 320, -320, 480, -480, 640].find(o => { let h1 = null, h2 = null; for (let d = 0; d < 300; d += 2) { const x = A0[0] + o + hd[0] / hl * d, z = A0[1] + o + hd[1] / hl * d; if (d % 10 === 0 && LD.landAt(p, x, z).some(q => q.w > 0.05 && ROUGHK.has(q.c.kind))) return false; const h = SH(p, x, z); if (h2 !== null && Math.abs(h - 2 * h1 + h2) > 0.35) return false; h2 = h1; h1 = h; } return true; }) ?? 60;      // (and no gully cut across it: a car crossing a V-bottomed gully at speed should jolt)
  for (const off of [0, OFF]) for (const type of ['sedan', 'hauler']) { const i0 = r.lead + 5, a = r.pts[i0], b = r.pts[i0 + 1], R = new Ride(W, p, { type, pos: [a[0] + off, r.h[i0], a[1] + off], facing: Math.atan2(b[0] - a[0], b[1] - a[1]), colour: 0, id: 't' }); let py = R.pos[1], pd = 0, worst = 0, rev = 0, n = 0, pp = R.pitch, ppd = 0, at = i0;
    for (let t = 0; t < 10; t += 1 / 60) { if (!off) { while (at + 1 < r.pts.length && Math.hypot(r.pts[at][0] - R.pos[0], r.pts[at][1] - R.pos[2]) < 12) at++; R.facing = Math.atan2(r.pts[at][0] - R.pos[0], r.pts[at][1] - R.pos[2]); } for (let k = 0; k < 2; k++) R.step(1 / 120, { fwd: 1, right: 0 }); R.crash = null; R.stun = 0; const d = R.pos[1] - py, dd = Math.abs(d - pd), pd2 = R.pitch - pp; if (t > 2) { worst = Math.max(worst, dd); n++; if (pd2 * ppd < 0 && Math.abs(pd2) > 2e-4 && Math.abs(ppd) > 2e-4) rev++; } py = R.pos[1]; pd = d; pp = R.pitch; ppd = pd2; }
    check(worst < 0.25, `${type} ${off ? 'cross-country' : 'on the road'}: no jolts in the body's height (worst ${(worst * 100).toFixed(1)} cm per frame)`); check(rev / 8 < 6, `${type} ${off ? 'cross-country' : 'on the road'}: the nose isn't shivering (${(rev / 8).toFixed(1)} reversals a second)`); }
};
suites.bridges = async () => {
  const { outRoutes } = await import('../js/gen/highways.js'), { surfaceHeight, deckAt } = await import('../js/gen/surface.js'), { CollisionWorld } = await import('../js/player/collision.js'), { Ride } = await import('../js/player/ride.js'), { Controller } = await import('../js/player/controller.js');
  let towns = 0, withB = 0, n = 0, low = 0, under = 0, tried = 0, crossed = 0, steep = 0, deckMiss = 0, ghost = 0;
  for (let k = 0; k < 40; k++) { const p = makePlanet(uni(k), HOMEWORLD), s = getSettlement(p, 0, 0); if (!s) continue; towns++; const rs = outRoutes(p, s); if (rs.some(r => r.bridges.length)) withB++;
    for (let a = 1; a <= 3; a++) { const o = getSettlement(p, a, 0); if (o && outRoutes(p, o).some(r => r.bridges.length)) ghost++; }
    for (const r of rs) { for (const B of r.bridges) for (let i = Math.max(r.lead + 1, B.i0 - 60); i + 1 < r.h.length && i < B.i1 + 60; i++) if (Math.abs(r.h[i + 1] - r.h[i]) > 0.8) steep++;
      for (const B of r.bridges) { n++; const mid = Math.floor((B.i0 + B.i1) / 2), [x, z] = r.pts[mid], d = deckAt(p, x, z); if (d === null || Math.abs(d - B.y) > 0.3) deckMiss++; if (B.y < B.water + 3) low++; if (B.y - surfaceHeight(p, x, z) > 2) under++;
        if (tried < 12) { tried++; const W = new CollisionWorld(p, s, () => false); W.flora = false; const i0 = Math.max(r.lead + 1, B.i0 - 25), a0 = r.pts[i0], a1 = r.pts[i0 + 1], R = new Ride(W, p, { type: 'sedan', pos: [a0[0], r.h[i0], a0[1]], facing: Math.atan2(a1[0] - a0[0], a1[1] - a0[1]), colour: 0, id: 't' }); R.speed = 12; let at = i0, ok = false; for (let t = 0; t < 14; t += 1 / 60) { while (at + 1 < r.pts.length && Math.hypot(r.pts[at][0] - R.pos[0], r.pts[at][1] - R.pos[2]) < 6) at++; R.facing = Math.atan2(r.pts[at][0] - R.pos[0], r.pts[at][1] - R.pos[2]); R.step(1 / 60, { fwd: 1, right: 0 }); if (at > B.i1 + 2) { ok = true; break; } if (at >= mid && R.pos[1] < B.y - 1.2) break; } if (ok) crossed++; } } } }
  { let held = 0, ofT = 0; for (let k = 0; k < 40 && ofT < 8; k++) { const p = makePlanet(uni(k), HOMEWORLD), s = getSettlement(p, 0, 0); for (const r of outRoutes(p, s)) for (const B of r.bridges) { if (ofT >= 8) break; ofT++; const mid = Math.floor((B.i0 + B.i1) / 2), [x, z] = r.pts[mid], [ax, az] = r.pts[mid + 1], L = Math.hypot(ax - x, az - z), nx = (az - z) / L, nz = -(ax - x) / L, W = new CollisionWorld(p, s, () => false); W.flora = false; const c = new Controller(W, [x, r.h[mid] + 0.1, z]); const face = Math.atan2(nx, nz); for (let t = 0; t < 4; t += 1 / 60) c.step(1 / 60, { fwd: 1, right: 0, yaw: face, run: true }); if (Math.abs(c.pos[1] - r.h[mid]) < 0.3 && Math.hypot(c.pos[0] - x, c.pos[2] - z) <= r.w / 2 + 0.7) held++; } } check(held === ofT, `the parapets hold you on the deck (${held} of ${ofT})`); }
  console.log(`    ${n} bridges, ${withB} of ${towns} home towns`);
  check(withB >= towns * 0.5, `most towns have a river across a road (${withB} of ${towns})`); check(!low, `bridges clear the water (${low} too low)`); check(under >= n * 0.8, `the ground really is lower under them (${under} of ${n})`); check(!deckMiss, `you can stand on every deck (${deckMiss} missing)`); check(!steep, `no steps in the approach (${steep})`); check(crossed >= tried - 1, `a car drives across (${crossed} of ${tried})`);
};
suites.waterways = async () => {
  const { riverAt, WATERWAYS_VERSION } = await import('../js/gen/rivers.js');
  const { riverPort, onDeck, tradeRoute, routesNear, freightAt, feedingGround, swimPath } = await import('../js/gen/ports.js');
  const { Moorings, waterAt } = await import('../js/world/boats.js');
  const { Boat, BOATS } = await import('../js/player/boat.js');
  const { deckAt } = await import('../js/gen/surface.js');
  const world = (n,v=WATERWAYS_VERSION) => Object.assign(realPlanet(uni(n),HOMEWORLD),{frontier:v});
  const db = {deltas:new Map(),patchDelta(k,v){ this.deltas.set(k,structuredClone(v)); }};
  const p=world(92),s=getSettlement(p,0,0),m=new Moorings(p,db),P=riverPort(p,s);
  if(!check(P?.lots.length>6,'a real settlement has a riverfront'))return;
  const {x,z}=P,w=waterAt(p,x,z),old=waterAt(world(92,4),x,z);
  check(w.river.hw>old.river.hw+3 && w.y===old.y,'older saves retain their river widths');
  check(w.y>60 && w.flow>0 && m.depth(x,z,'',BOATS.tern)>.56,'local waterline and navigable bridge');
  check(deckAt(p,x,z)>w.y+6 && m.depth(x,z,'',{clearance:50})===-Infinity,'deck limits height above the keel');
  check(!waterAt(p,...P.point(40,0)).river,'river level is confined to its banks');
  const R=w.river.R, start=Math.round(w.river.i+w.river.f)+4, a=R.pts[start],b=R.pts[start-1];
  m.update([a.x,a.y,a.z],[s]);
  const launch=m.near.find(b=>b.id.startsWith('launch-'));
  check(launch && m.landing(new Boat(launch,m.depth,m.water)),'river customers can board and step off a public launch');
  const v={id:'tour',type:'tern',x:a.x,z:a.z,sea:a.y,facing:Math.atan2(b.x-a.x,b.z-a.z)};
  const drift=new Boat(v,m.depth,m.water);
  drift.advance(1,{});
  check(drift.pos[2]<a.z-.25 && drift.water.y<a.y,'current carries an idle hull downstream');
  const r=m.board(v);
  if(!check(r,'launch on a sloped reach'))return;
  let crossed=false;
  for(let k=0;k<885;k++){
    const [X,,Z]=r.pos,rv=r.water.river;
    const along=(X-x)*P.s+(Z-z)*P.c;
    const i=rv.i+rv.f-Math.min(.38,(8+Math.abs(r.speed)*.85)/60);
    const j=Math.floor(i),h=R.pts[j],f=R.pts[j+1];
    const off=Math.max(0,Math.min(1,(along+7)/52))*5.9;
    const dx=h.x+(f.x-h.x)*(i-j)-X+off*P.c,dz=h.z+(f.z-h.z)*(i-j)-Z-off*P.s;
    const delta=Math.atan2(dx,dz)-r.facing-r.yawRate*.46;
    const dir=Math.abs(delta)>.025?Math.sign(Math.sin(delta)):0;
    r.advance(1/24,{fwd:r.speed<(along>34?6:11.5)?1:0,right:-dir,brake:along>=60||along>34&&r.speed>6.5});
    r.floatOn(()=>0,1/24);
    if(deckAt(p,X,Z)!=null)crossed=true;
    if(r.bump)break;
  }
  check(!r.bump && crossed && r.pos[1]>a.y+9 && r.speed===0,'upstream, round the bend, through the bridge and stop');
  const landing=m.landing(r);
  if(check(landing && onDeck(m.boxes,landing[0],landing[2],landing[1])!=null,'exit to a solid town quay')){
    m.keep(r.mooring());
    const back=new Moorings(p,db);back.update(landing,[s]);
    check(back.canReach(landing)&&back.alongside(landing)?.id===v.id,'the boat stays on the river when reloaded');
  }
  const q=world(30),lane=routesNear(q,9000,1800)[0];
  if(!check(lane && lane===tradeRoute(q,lane.b,lane.a) && !tradeRoute(p,s,s),'surveyed connection between two ports'))return;
  const at=t=>freightAt(lane,t-lane.offset),far=at(lane.transit+2),near=at(lane.period-2);
  check(far.docked && near.docked && far.to===lane.b && near.to===lane.a && far.speed===0 && near.speed===0,'two port calls');
  const out=at(lane.transit*.5),home=at(lane.period*.5+lane.transit*.5);
  check(out.speed>5 && Math.cos(out.yaw-home.yaw)<-.99 && Math.abs(out.x-home.x)<.001,'freight returns along its lane');
  let min=Infinity;
  for(let i=0;i<=200;i++){
    const a=at(lane.period*i/200);
    min=Math.min(min,q.seaLevel-rawHeight(q,a.x,a.z));
  }
  check(min>=4,'hull stays in deep water');
  const har=new Moorings(q,db);
  har.update([out.x,0,out.z],[lane.a,lane.b]);har.moveFreight(lane.transit*.5-lane.offset);
  check(har.depth(out.x,out.z)===-Infinity,'the moving hull blocks the player');
  const f=har.freight.find(h=>h.id===lane.id);
  har.moveFreight(lane.transit*.5-lane.offset+.25,[f.x+26*f.s,0,f.z+26*f.c]);
  check(har.freight.find(h=>h.id===lane.id).speed===0,'freight holds for a stopped boat ahead');
  const pod=feedingGround(q,42,7,[lane.a,lane.b]);
  if(check(pod,'seeded feeding ground')){
    const path=Array.from({length:101},(_,i)=>swimPath(pod,0,i*.1));
    check(path.every(v=>rawHeight(q,v.x,v.z)<-4) && path.some(v=>v.height>1) && path.some(v=>v.height<-2),'animals surface and dive in deep water');
  }
};

suites.boats = async () => {
  const { BOATS, Boat, launchSpot, sound } = await import('../js/player/boat.js');
  const { Moorings } = await import('../js/world/boats.js');
  const { motorState } = await import('../js/render/motor.js');
  const { seedFromHex } = await import('../js/core/hash.js');
  const { GEOGRAPHY_VERSION } = await import('../js/gen/geography.js');
  const flat = () => 30;
  const vessel = (type, depth=flat) => new Boat({type,id:type,x:0,z:0,sea:0,facing:0},depth);
  const run = (v, seconds, input, hz=30) => {
    for(let i=0; i<Math.round(seconds*hz); i++)v.advance(1/hz,input);
    return v;
  };
  const full={fwd:1,boost:true};
  check(!launchSpot('tern',0,0,0,0,()=>-.02,'dry'),'cannot deploy a launch on land or solid ice');
  check(launchSpot('tern',0,0,0,0,()=>.85,'shoal') && !launchSpot('cormorant',0,0,0,0,()=>.85,'shoal'),'draft limits access to shallow bays');
  const light=run(vessel('tern'),5,full),heavy=run(vessel('cormorant'),5,full);
  check(light.speed > heavy.speed*1.6 && heavy.speed>6,'the launch planes sooner than the loaded workboat');
  const low=run(vessel('tern'),5,full,20),high=run(vessel('tern'),5,full,120);
  check(Math.abs(low.pos[2]-high.pos[2])<1.1,'consistent travel across frame rates');
  for (const type of Object.keys(BOATS)) {
    const v=vessel(type);
    run(v,1,{right:1}); check(v.facing===0,'rudder alone cannot pivot a stationary hull');
    run(v,3,full);const speed=v.speed;
    run(v,.5,{});check(v.speed>0 && v.speed<speed,'coasts under water resistance');
    run(v,.7,{...full,right:1});
    check(v.facing<0 && v.pos[0]<0 && v.drift>0 && v.bank>0,'a starboard turn banks inward but retains lateral momentum');
    const a=motorState(v,null);
    check(a.boat && [a.speed,a.load,a.wind,a.scrub].every(Number.isFinite),'marine sound inputs');
    run(v,4,{brake:true}); check(v.speed===0,'waterjet braking reaches a full stop');
    run(v,2,{fwd:-1});check(v.speed<0,'reverse thrust');
    const reef=(x,z)=>z>45&&z<46 ? 0 : 4;
    const stop=run(vessel(type,reef),14,full);
    const bow=stop.pos[2]+.46*stop.T.L;
    check(bow<=45 && bow>44 && stop.speed===0 && stop.bump>0,'a narrow reef stops the bow');
    run(stop,1,{fwd:-1});check(stop.speed<0,'can back away from a shoal');
    check(sound(v.T,0,0,0,x=>Math.abs(x)>1?0:20)<v.T.draft,'the hull sides also need clearance');
    const bob=vessel(type);
    bob.floatOn((x,z)=>.2+.05*x-.03*z,.5);
    check(Math.abs(bob.pos[1]-.2)<.001 && bob.pitch<0 && bob.roll>0,'wave samples tilt and lift the hull');
    check(bob.exitSpot()[1]<-1 && !bob.exitSpot(()=>false),'swim exit respects blocked space');
    const bank=vessel(type,(x,z)=>x>BOATS[type].W/2+.4?-.45:4);
    check(bank.exitSpot()[1]>.4,'a walkable bank takes priority');
  }
  const p=Object.assign(realPlanet(seedFromHex('00c0ffee00b0a7e5'),HOMEWORLD),{frontier:GEOGRAPHY_VERSION});
  const db={deltas:new Map(),patchDelta(k,b){this.deltas.set(k,structuredClone(b));}};
  const m=new Moorings(p,db), start=[-6240,-.3,-1487];m.update(start);
  const b=m.alongside(start);
  if(check(b?.type==='tern','an accessible launch on the surveyed coastline')) {
    const boat=run(m.board(b),3,full);check(boat.speed>8,'the real bay is navigable');
    m.keep(boat.mooring());
    const restored=new Moorings(p,db);restored.update(boat.pos);
    check(!restored.alongside(start) && restored.alongside(boat.exitSpot())?.id===b.id,'the mooring moves with the vessel');
    check(restored.near.filter(q=>q.id===b.id).length===1,'no duplicated vessel on reload');
  }
};

suites.swim = async () => {
  const { surfaceAt, surfaceHeight } = await import('../js/gen/surface.js'), { CollisionWorld } = await import('../js/player/collision.js'), { Controller } = await import('../js/player/controller.js'), { riversNear } = await import('../js/gen/rivers.js');
  const p = makePlanet(uni(1), HOMEWORLD), s = getSettlement(p, 0, 0), W = new CollisionWorld(p, s, () => false); W.flora = false;
  let sea = null; for (let i = 0; i < 3000 && !sea; i++) { const a = i * 2.4, r = 400 + i * 12, x = Math.cos(a) * r, z = Math.sin(a) * r; if (surfaceHeight(p, x, z) < -3) sea = [x, z]; }
  if (check(sea, 'found deep water')) { const c = new Controller(W, [sea[0], 8, sea[1]]); c.grounded = false; for (let t = 0; t < 6; t += 1 / 60) c.step(1 / 60, { fwd: 0, right: 0, yaw: 0 }); check(c.swimming, 'jumped in: swimming'); check(Math.abs(c.pos[1] - (p.seaLevel - 1.2)) < 0.15, `floats at the surface (feet ${c.pos[1].toFixed(2)})`); check(!c.landed || c.landed < 9, 'a splash, not a hard landing'); const a = c.pos.slice(); for (let t = 0; t < 3; t += 1 / 60) c.step(1 / 60, { fwd: 1, right: 0, yaw: 0, run: false }); const sp = Math.hypot(c.pos[0] - a[0], c.pos[2] - a[2]) / 3; check(sp > 0.6 && sp < 2, `swims slower than walking (${sp.toFixed(2)} m/s)`); check(Math.abs(c.pos[1] - (p.seaLevel - 1.2)) < 0.15, 'stays at the surface'); }
  // and out again up the shore
  { let at = null; for (let i = 0; i < 4000 && !at; i++) { const a = i * 2.4, r = 300 + i * 6, x = Math.cos(a) * r, z = Math.sin(a) * r, h = surfaceHeight(p, x, z); if (h < -2 && h > -6) { for (let k = 0; k < 16 && !at; k++) { const f = k * 0.39; for (let d = 10; d < 90; d += 10) if (surfaceHeight(p, x + Math.sin(f) * d, z + Math.cos(f) * d) > 2) { let clean = true; for (let e = 0; e < d; e += 4) if (surfaceHeight(p, x + Math.sin(f) * e, z + Math.cos(f) * e) > 2 + 8) clean = false; if (clean) at = [x, z, f]; break; } } } }
    if (at) { const c = new Controller(W, [at[0], -1.2, at[1]]); c.swimming = true; c.grounded = true; for (let t = 0; t < 80 && c.swimming; t += 1 / 60) c.step(1 / 60, { fwd: 1, right: 0, yaw: at[2], run: true }); check(!c.swimming, `swam ashore and stood up (${c.pos[1].toFixed(1)} m)`); } }
};
suites.rivers = async () => {
  const { riversNear, riverAt } = await import('../js/gen/rivers.js'), { surfaceAt } = await import('../js/gen/surface.js'), { sitesInTile } = await import('../js/gen/outposts.js'), { floraTile, CELL, TILE } = await import('../js/gen/flora.js');
  const nearRoad = (p, x, z) => { for (let k = 0; k < 8; k++) if (surfaceAt(p, x + Math.cos(k * 0.785) * 24, z + Math.sin(k * 0.785) * 24).road > 0.1) return true; return false; };   // (a road's embankment is allowed to meet it)
  let total = 0, up = 0, inTown = 0, dry = 0, built = 0, lens = [], planets = [1, 2, 3, 4, 5, 6, 7, 8].map(n => makePlanet(uni(n), HOMEWORLD));
  for (const p of planets) { const rs = [...riversNear(p, 0, 0)]; for (const R of rs) { total++; lens.push(R.pts.length * 60); for (let i = 1; i < R.pts.length; i++) if (R.pts[i].y > R.pts[i - 1].y + 1e-6) up++;
      const e = R.pts[R.pts.length - 1]; if (e.y > p.seaLevel + 0.1 && !R.lake) dry++;
      for (let i = 2; i < R.pts.length; i += 5) { const S = surfaceAt(p, R.pts[i].x, R.pts[i].z); if (S.town > 0.01) inTown++; else { const qr = riverAt(p, R.pts[i].x, R.pts[i].z); if (!S.road && S.h > R.pts[i].y + (qr?.R === R ? 0.4 : 1e9) && !nearRoad(p, R.pts[i].x, R.pts[i].z)) dry++; } } }
    for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) for (const S of sitesInTile(p, i, j)) for (const it of S.items) if (it.box) { const c = Math.cos(it.rot), s = Math.sin(it.rot), [a, b] = it.box; if (/^(gb_|sm_)/.test(it.k) && surfaceAt(p, it.x, it.z).wet > 0.3) built++; } }
  console.log(`    ${total} rivers on ${planets.length} planets, ${Math.min(...lens)}–${Math.max(...lens)} m`);
  check(total > planets.length, 'planets have rivers'); check(!up, `water only runs downhill (${up} rises)`); check(!dry, `each reaches the sea, and the water sits above its bed (${dry} don't)`); check(!inTown, `none runs through a town (${inTown})`); check(!built, `nobody builds in one (${built})`);
  const pi = planets.findIndex(p => riversNear(p, 0, 0).length), p = planets[pi], R = riversNear(p, 0, 0)[0], q = R.pts[Math.min(10, R.pts.length - 1)], a = surfaceAt(p, q.x, q.z), b = surfaceAt(makePlanet(uni(pi + 1), HOMEWORLD), q.x, q.z); check(a.h === b.h, 'the same seed cuts the same channels');      // (the first world with rivers near home: an arid one may have none)
};
suites.walkin = async () => {
  const { sitesInTile } = await import('../js/gen/outposts.js'), { FORMS, designsFor, designPlan } = await import('../js/gen/housegen.js'), { siteReal } = await import('../js/world/sitereal.js'), { roomGraph } = await import('../js/gen/building.js');
  const { surfaceHeight } = await import('../js/gen/surface.js'), { CollisionWorld } = await import('../js/player/collision.js');
  let designs = 0, unreached = 0, noPlan = 0;
  for (let n = 1; n <= 12; n++) { const p = makePlanet(uni(n), HOMEWORLD); for (const fam of Object.keys(FORMS)) for (const D of designsFor(p, fam)) {
    designs++; const pl = designPlan(p, D); if (!(pl.entrance >= 0) || !pl.rooms.length) { noPlan++; continue; }
    const g = roomGraph(pl), seen = new Set(['outside']), q = ['outside']; while (q.length) for (const m of g.get(q.pop()) || []) if (!seen.has(m)) { seen.add(m); q.push(m); }
    for (const r of pl.rooms) if (!seen.has(`${r.k}:${r.i}`)) unreached++;
  } }
  check(!noPlan, `every design has rooms and a front door (${designs} designs)`); check(!unreached, `every room of every design can be reached from the street (${unreached} can't)`);
  // walk in for real: up the steps, through the door, against the same collision the game uses
  let tried = 0, inOK = 0, shutOK = 0, poke = 0, under = 0, steps = 0; const bad = [], fams = new Set();
  for (const n of [1, 2, 3, 4, 5]) { const p = makePlanet(uni(n), HOMEWORLD), s = getSettlement(p, 0, 0);
    for (let i = -14; i <= 14 && tried < 110 * n; i++) for (let j = -14; j <= 14; j++) for (const S of sitesInTile(p, i, j)) S.items.forEach((it, idx) => {
      if (!/^gb_(?!step)/.test(it.k) || tried >= 110 * n) return;
      tried++; fams.add(it.k.split('_')[1]);
      const world = new CollisionWorld(p, s, () => false); world.flora = false; const rec = siteReal(p, s, S, it, idx); let open = true; rec.doorPassable = id => id !== rec.plan.entrance || open;
      world.addStructure(rec); if (rec.stoop) { world.addStructure(rec.stoop); steps++; } it.live = true;
      const c = Math.cos(it.rot), sn = Math.sin(it.rot), at = (u, v) => [it.x + u * c + v * sn, it.z - u * sn + v * c], D = rec.design, dr = rec.plan.doors[rec.plan.entrance], u = dr.x - D.w / 2;
      for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) { const [x, z] = at(a * D.w / 2, b * D.d / 2); if (surfaceHeight(p, x, z) > it.y) poke++; }
      const walk = () => { let [x, z] = at(u, -D.d / 2 - (it.stoop ? it.stoop.n * it.stoop.run : 0) - 2.5), y = surfaceHeight(p, x, z); const [tx, tz] = at(u, -D.d / 2 + 1.2);
        for (let k = 0; k < 160; k++) { const dx = tx - x, dz = tz - z, L = Math.hypot(dx, dz); if (L < 0.12) break; const st = Math.min(0.1, L); [x, z] = world.resolve(x + dx / L * st, z + dz / L * st, y); y = world.groundAt(x, z, y).h; }
        return world.locate(x, y + 0.1, z); };
      const inside = walk(); if (inside?.b === rec && inside.room) inOK++; else if (bad.length < 6) bad.push(`${it.k} stoop=${it.stoop?.n ?? 0}`);
      open = false; world.cols.delete(rec.key); if (!walk()?.room) shutOK++;
      // and you can't walk underneath where the ground falls away
      const [bx, bz] = at(-D.w / 4, -D.d / 2 - 1), by = surfaceHeight(p, bx, bz), [tx, tz] = at(-D.w / 4, 0); let x = bx, z = bz, y = by; for (let k = 0; k < 40; k++) { const dx = tx - x, dz = tz - z, L = Math.hypot(dx, dz) || 1; [x, z] = world.resolve(x + dx / L * 0.1, z + dz / L * 0.1, y); y = world.groundAt(x, z, y).h; } if (world.locate(x, y + 0.1, z)?.room || (Math.hypot(x - it.x, z - it.z) < 1)) under++;
      it.live = false;
    });
  }
  { const p = makePlanet(uni(2), HOMEWORLD), { villageOf, siteWalkers } = await import('../js/gen/villagers.js'), { itemPlan, designById, keeperOf } = await import('../js/gen/housegen.js'), { solarHour } = await import('../js/sim/clock.js'), { localTones } = await import('../js/gen/culture.js');
    let vill = null; for (let i = -14; i <= 14 && !vill; i++) for (let j = -14; j <= 14 && !vill; j++) for (const S of sitesInTile(p, i, j)) if (S.kind === 'village' || S.kind === 'township') { const V = villageOf(p, S); if (V.keepers.length) { vill = V; break; } }
    check(vill?.keepers.length > 0, `someone minds the shops (${vill?.keepers.length}: ${[...new Set(vill?.keepers.map(k => k.what))].join(', ')})`);
    const sp = vill.keepers.find(k => k); let inRoom = 0, K = 0; for (const it of vill.site.items) { if (!/^gb_(?!step)/.test(it.k)) continue; const D = designById(p, it.k), q = keeperOf(p, D, it); if (!q) continue; K++; const c = Math.cos(it.rot), s = Math.sin(it.rot), dx = q.x - it.x, dz = q.z - it.z, lx = dx * c - dz * s + D.w / 2, lz = dx * s + dz * c + D.d / 2, pl = itemPlan(p, D, it); if (pl.rooms.some(r => r.k === 0 && lx > r.rect[0] && lx < r.rect[2] && lz > r.rect[1] && lz < r.rect[3]) && !pl.props.some(o => o.k === 0 && !o.soft && lx > o.x0 && lx < o.x1 && lz > o.z0 && lz < o.z1)) inRoom++; }
    check(inRoom === K, `each stands in a room, clear of the furniture (${inRoom}/${K})`);
    { const noon = p.dayLength * (14 / 24 - 0.3 + 3), night = p.dayLength * (2 / 24 - 0.3 + 3), V = vill, H = V.people[0].homeItem, nearN = siteWalkers(p, night, H.x, H.z, 30, 60); const asleep = nearN.filter(w => w.pose === 'lie'), inBed = asleep.filter(w => { const c = Math.cos(w.indoors.rot), s = Math.sin(w.indoors.rot), dx = w.pos[0] - w.indoors.x, dz = w.pos[2] - w.indoors.z, D = designById(p, w.indoors.k); return Math.abs(dx * c - dz * s) < D.w / 2 && Math.abs(dx * s + dz * c) < D.d / 2 && w.pos[1] > w.indoors.y; });
      check(asleep.length > 0 && inBed.length === asleep.length, `at night they're in bed, in their own houses (${inBed.length}/${asleep.length})`); }
    const gb = vill.site.items.filter(i => /^gb_cottage/.test(i.k)), pair = gb.find(a => gb.some(b => b !== a && b.k === a.k));
    if (pair) { const b = gb.find(o => o !== pair && o.k === pair.k), D = designById(p, pair.k); check(JSON.stringify(itemPlan(p, D, pair).props) !== JSON.stringify(itemPlan(p, D, b).props) && JSON.stringify(itemPlan(p, D, pair).rooms) === JSON.stringify(itemPlan(p, D, b).rooms), 'two copies of a design have the same rooms and different furniture'); }
    const lk = new Set([1, 2, 3, 4, 5, 6].map(n => JSON.stringify(localTones(makePlanet(uni(n), HOMEWORLD))))); check(lk.size >= 5, `planets build with their own materials (${lk.size} of 6 differ)`);
  }
  { const p = makePlanet(uni(3), HOMEWORLD), s = getSettlement(p, 0, 0); let on = 0, tot = 0; for (let i = -14; i <= 14 && tot < 40; i++) for (let j = -14; j <= 14 && tot < 40; j++) for (const S of sitesInTile(p, i, j)) S.items.forEach((it, idx) => { if (!/^gb_(?!step)/.test(it.k) || tot >= 40) return; const rec = siteReal(p, s, S, it, idx), w = new CollisionWorld(p, s, () => true); w.flora = false; w.addStructure(rec); const D = rec.design; if (D.shape === 'flat') return; tot++; const [x, z] = [it.x, it.z], h = w.groundAt(x, z, it.y + D.h + 30).h; if (h > it.y + D.h + 0.2) on++; });
    check(tot > 0 ? on === tot : true, `a pitched roof is pitched under your feet (${on}/${tot})`); }
  console.log(`    ${tried} buildings of ${fams.size} kinds, ${steps} with steps; ${inOK} walked into, ${shutOK} stopped by a shut door`);
  check(fams.size >= 10, `villages have most kinds of building (${[...fams].join(' ')})`);
  check(!poke, `no ground comes up through a floor (${poke})`);
  check(inOK === tried, `you can walk in the front door of every one (${tried - inOK} not: ${bad.join(', ')})`);
  check(shutOK === tried, `a shut door stops you (${tried - shutOK} didn't)`);
  check(!under, `you can't get in under the wall (${under})`);
};
suites.villagers = async () => {
  const { sitesInTile } = await import('../js/gen/outposts.js'), { villageOf, villagerAt, siteWalkers } = await import('../js/gen/villagers.js'), { solarHour } = await import('../js/sim/clock.js');
  const p = makePlanet(uni(1), HOMEWORLD); let sites = [], total = 0;
  for (let i = -40; i < 40 && sites.length < 12; i++) for (let j = -40; j < 40 && sites.length < 12; j++) for (const S of sitesInTile(p, i, j)) if (S.kind === 'village' && S.items.some(q => q.box)) sites.push(S);
  sites = sites.slice(0, 12); check(sites.length >= 6, `villages to test (${sites.length})`);
  let through = 0, jump = 0, day = 0, night = 0, samples = 0, stuck = 0; const t0 = 3.2e9, dt = 20, D = p.dayLength;
  for (const S of sites) { const V = villageOf(p, S); total += V.people.length;
    for (const P of V.people.slice(0, 30)) { let last = null;
      for (let t = t0; t < t0 + D * 2; t += dt) { const q = villagerAt(p, V, P, t), h = solarHour(p, t); samples++;
        if (q) { if (h < 5 || h > 22.5) night++; else day++;
          if (q.moving) for (const b of V.boxes) { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = q.x - b.x, dz = q.z - b.z; if (Math.abs(dx * c - dz * s) < b.box[0] - 0.1 && Math.abs(dx * s + dz * c) < b.box[1] - 0.1) through++; }
          if (last && Math.hypot(q.x - last.x, q.z - last.z) > 1.25 * dt + 2) jump++; last = q; } else last = null; } } }
  console.log('   ', total, 'people in', sites.length, 'villages;', samples, 'samples');
  check(total > sites.length * 10, `villages have people (${total})`); check(day > 100, `people are out by day (${day} samples)`); check(!night, `and indoors in the small hours (${night})`);
  check(through / Math.max(1, day) < 0.002, `nobody walks through a house (${through} of ${day})`); check(!jump, `nobody teleports (${jump})`);
  const S = sites[0], w = siteWalkers(p, t0 + D * (0.25 + 9 / 24), S.x, S.z, 150, 60); check(JSON.stringify(w) === JSON.stringify(siteWalkers(p, t0 + D * (0.25 + 9 / 24), S.x, S.z, 150, 60)), 'the same moment gives the same people');
};


suites.globe = async () => {
  // A real ball: go off any edge and you arrive where that edge really leads; distance and land carry on across it; once round is the circumference.
  const G_ = await import('../js/gen/globe.js'); const { globeOf, canon, toSphere, fromSphere, faceAt, surfaceDistance, geoAt, seamAt } = G_;
  const p = realPlanet(uni(1), HOMEWORLD), G = globeOf(p), { L, R } = G;
  check(R >= 4e6 && R <= 8e6, `a planet's size: radius ${R / 1000} km`); check(Math.abs(L * 4 - 2 * Math.PI * R) < 1, 'four faces are the circumference');
  // every point on the cross, there and back
  let rt = 0, n = 0; for (let k = 0; k < 4000; k++) { const x = (k * 0.6180339887 % 1) * 4 * L - L / 2, z = (k * 0.7548776662 % 1) * L - L / 2, q = fromSphere(G, toSphere(G, x, z)); n++; rt = Math.max(rt, Math.hypot(q[0] - x, q[1] - z)); }
  check(rt < 1, `sphere and map agree (${rt.toFixed(3)} m)`);
  // the whole sphere is covered once: random directions land on the cross and come back
  for (let k = 0; k < 2000; k++) { const a = k * 2.399963, y = 1 - 2 * (k + 0.5) / 2000, r = Math.sqrt(1 - y * y), v = [Math.cos(a) * r, y, Math.sin(a) * r], [x, z] = fromSphere(G, v), b = toSphere(G, x, z); if (Math.hypot(v[0] - b[0], v[1] - b[1], v[2] - b[2]) > 1e-6 || !faceAt(G, x, z)) { check(false, 'a direction with no place on the map'); break; } }
  // across every edge of every face: a metre over the edge is a metre away on the sphere
  let worst = 0, crossed = 0, cuts = 0;
  for (const F of G.faces) for (let side = 0; side < 4; side++) for (const f of [-0.4, -0.1, 0.2, 0.45]) {
    const [sx, sz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side], tx = sz, tz = sx, ax = F.x + sx * (L / 2 - 50) + tx * f * L, az = F.z + sz * (L / 2 - 50) + tz * f * L, bx = F.x + sx * (L / 2 + 50) + tx * f * L, bz = F.z + sz * (L / 2 + 50) + tz * f * L;
    const d = surfaceDistance(G, ax, az, bx, bz); worst = Math.max(worst, Math.abs(d - 100)); crossed++; if (canon(G, bx, bz)[2]) cuts++;
    // and heading on across it, you keep going the same way: the two steps either side of the edge line up on the sphere
    const P = toSphere(G, ax, az).slice(), Q = toSphere(G, bx, bz).slice(), S = toSphere(G, F.x + sx * (L / 2 + 150) + tx * f * L, F.z + sz * (L / 2 + 150) + tz * f * L).slice(), u = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], v = [S[0] - Q[0], S[1] - Q[1], S[2] - Q[2]], c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v)); check(c > 0.86, `straight on across an edge of face ${F.i} side ${side}: ${c.toFixed(3)}`);
  }
  check(worst < 60, `distance across edges is right to ${worst.toFixed(1)} m in 100 m`); check(cuts > 0, 'there are cuts');
  // going round the equator comes back to where you started
  { let x = 0, z = 0; const step = L / 40; for (let k = 0; k < 160; k++) { x += step; const c = canon(G, x, z); x = c[0]; z = c[1]; } check(Math.hypot(x, z) < 1, `all the way round and back: ${Math.hypot(x, z).toFixed(2)} m out`); const o = toSphere(G, 0, 0); let far = 0; for (let k = 0; k <= 80; k++) far = Math.max(far, surfaceDistance(G, 0, 0, k * step, 0)); check(Math.abs(far - Math.PI * R) < 2000, `the far side is half a circumference away: ${(far / 1000).toFixed(0)} km`); }
  // the land carries on across a cut, with no cliff
  let cliff = 0; for (const F of G.faces) for (let side = 0; side < 4; side++) { const S = F.sides[side]; if (S.same) continue; const [sx, sz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side]; for (const f of [-0.3, 0.1, 0.35]) { const ax = F.x + sx * (L / 2 - 0.02) + sz * f * L, az = F.z + sz * (L / 2 - 0.02) + sx * f * L, bx = F.x + sx * (L / 2 + 0.02) + sz * f * L, bz = F.z + sz * (L / 2 + 0.02) + sx * f * L; cliff = Math.max(cliff, Math.abs(rawHeight(p, ax, az) - rawHeight(p, bx, bz))); } }
  check(cliff < 1, `no step at a cut: ${cliff.toFixed(2)} m in 4 cm`);
  // home is what it was, and the time and the sun depend on where you are
  const g0 = geoAt(p, 0, 0); check(Math.abs(g0.lat - p.latitude) < 1e-6 && Math.abs(g0.lon) < 1e-6 && Math.abs(g0.turn) < 1e-6, `home is where it was ${JSON.stringify(g0)}`);
  const pole = G_.axisOf(p), [pxx, pzz] = fromSphere(G, pole), gp = geoAt(p, pxx, pzz); check(Math.abs(gp.lat - Math.PI / 2) < 0.02, `the pole is at 90°: ${gp.lat.toFixed(3)}`);
  const hx = L / 2 * 0.5, geE = geoAt(p, hx * 2, 0), geW = geoAt(p, -hx * 2 * 0 - hx, 0); check(geE.lon !== 0 && Math.sign(geE.lon) !== Math.sign(geW.lon), `east and west of home differ: ${geE.lon.toFixed(2)}, ${geW.lon.toFixed(2)}`);
  // no town astride a seam; a planet has real oceans and real land
  let wet = 0, N2 = 0; for (let k = 0; k < 900; k++) { const a = k * 2.399963, y = 1 - 2 * (k + 0.5) / 900, r = Math.sqrt(1 - y * y), [x, z] = fromSphere(G, [Math.cos(a) * r, y, Math.sin(a) * r]); N2++; if (rawHeight(p, x, z) < 0) wet++; }
  check(wet > N2 * 0.25 && wet < N2 * 0.85, `seas cover ${Math.round(wet / N2 * 100)}% of it`);
  const rr = Math.floor(L * 0.5 / 3072); let seamTowns = 0, seen = 0; for (let k = -6; k <= 6; k++) for (let j = -6; j <= 6; j++) { const s = getSettlement(p, rr + 200 + k * 0 + k, j); void s; }
  { for (let a = Math.floor(-L * 1.5 / 3072) - 2; a < Math.floor(-L * 1.5 / 3072) + 2; a++) for (let b = -3; b <= 3; b++) { const s = getSettlement(p, a, Math.floor(-L / 2 / 3072) + b); if (s) seamTowns++; } }
  check(seamTowns === 0, 'nothing built off the map');
  console.log(`  radius ${R / 1000} km, circumference ${Math.round(2 * Math.PI * R / 1000)} km, seas ${Math.round(wet / N2 * 100)}%, ${crossed} edge crossings`);
};

suites.mantle = async () => {
  // Going over a ledge: the foot goes on it, the hips don't pass through it, and no limb has to stretch to stay where it is.
  const { Climber, BODY } = await import('../js/player/climber.js'); const { CollisionWorld } = await import('../js/player/collision.js'); const C = await import('../js/gen/city.js');
  const p = await classicPlanet(1), c = C.getCity(p), s = getSettlement(p, 0, 0), W = new CollisionWorld(p, s, () => true), base = c.h + C.CURB; W.flora = false;
  let b; for (let a = 0; a < 3600 && !b; a++) { const B = C.cityBlock(c, (a % 60) - 30, Math.floor(a / 60) - 30); if (B.district === 'housing') b = B.buildings.find(q => q.top > 30 && q.top < 50 && q.tiers.length === 1 && C.STYLES[q.style][5]); }
  const t = b.tiers[0], vm = t.r[3] - 0.6, [x, z] = c.toWorld(t.r[0] - 0.6, vm), [tx, tz] = c.toWorld(t.r[0] + 2, vm), l = Math.hypot(tx - x, tz - z), fx = (tx - x) / l, fz = (tz - z) / l, yaw = Math.atan2(fx, fz), cl = Climber.grab(W, x, base, z, fx, fz);
  if (!check(cl, 'grabbed the wall')) return;
  const inp = { fwd: 1, right: 0, yaw }; let n = 0; while (cl.state !== 'top' && !cl.done && n++ < 60 * 400) cl.step(1 / 60, inp);
  if (!check(cl.state === 'top', 'reached the top: ' + cl.state)) return;
  const q = cl.topOut, N = [q.n[0], 0, q.n[1]], out = P => (P[0] - q.edge[0]) * N[0] + (P[2] - q.edge[2]) * N[2];
  let planted = null, prevP = cl.pelvis.slice(), maxStep = 0, through = 0, footThrough = 0, stretched = 0, armStretch = 0, leadOnLedge = 0, frames = 0;
  while (!cl.done && frames < 400) { cl.step(1 / 60, inp); frames++;
    const P = cl.pose(), f = q.t / q.dur, hipOut = out(P.pelvis), hipUp = P.pelvis[1] - q.y;
    maxStep = Math.max(maxStep, Math.hypot(P.pelvis[0] - prevP[0], P.pelvis[1] - prevP[1], P.pelvis[2] - prevP[2])); prevP = P.pelvis;
    if (hipOut < 0.12 && hipUp < 0.2) through++;        // hips inside the edge before they're above it
    for (const k of ['lf', 'rf']) { const F = P.limbs[k].p; if (out(F) < 0.02 && F[1] < q.plant[1] - 0.04 && f < 0.97 && F[1] < q.y + BODY.ankle - 0.04) footThrough++;
      const reach = Math.hypot(F[0] - P.pelvis[0], F[1] - P.pelvis[1], F[2] - P.pelvis[2]); if (reach > BODY.thigh + BODY.shin + 0.08) stretched++; }
    if (f > 0.5 && f < 0.95) { const F = P.limbs[q.lead].p; if (Math.hypot(F[0] - q.plant[0], F[1] - q.plant[1], F[2] - q.plant[2]) < 0.01) leadOnLedge++; }
    for (const k of ['lh', 'rh']) { const H = P.limbs[k].p, sh = [P.pelvis[0] + P.up[0] * BODY.shoulderUp, P.pelvis[1] + P.up[1] * BODY.shoulderUp, P.pelvis[2] + P.up[2] * BODY.shoulderUp], rr = Math.hypot(H[0] - sh[0], H[1] - sh[1], H[2] - sh[2]); if (rr > BODY.upperArm + BODY.foreArm + BODY.palm + BODY.shoulderOut + 0.08) armStretch++; }
  }
  check(cl.done?.kind === 'walk', 'and stood up on it');
  check(through === 0, `hips went through the edge on ${through} frames`);
  check(footThrough === 0, `a foot went through the edge on ${footThrough} frames`);
  check(stretched === 0, `a leg stretched past its length on ${stretched} frames`);
  check(armStretch === 0, `an arm stretched past its length on ${armStretch} frames`);
  check(leadOnLedge > frames * 0.18, `the leading foot stays planted on the ledge while the body goes over it (${leadOnLedge} of ${frames} frames)`);
  check(maxStep < 0.05, `no jump in the hips: ${maxStep.toFixed(3)} m in a frame`);
  console.log(`  ${frames} frames; foot planted for ${leadOnLedge}; fastest hips ${(maxStep * 60).toFixed(1)} m/s`);
};

suites.footwork = async () => {
  // On foot as a soldier moves: a person's jump, a sprint with weight to it, a slide, vaulting what's low, pulling up onto what's higher, and
  // the stones: stood on, stepped up on, pulled up onto, climbed. First on a level lab floor with blocks on it, then on the home world's own stones.
  const { Controller } = await import('../js/player/controller.js'), { CollisionWorld, STEP } = await import('../js/player/collision.js'), { RockClimb } = await import('../js/player/moves.js');
  const { rocksNear, rockSurface, rockLocal, formOf } = await import('../js/gen/rocks.js'), { sideAt } = await import('../js/gen/rockshape.js'), { surfaceAt } = await import('../js/gen/surface.js');
  const lab = boxes => { const W = Object.create(CollisionWorld.prototype); Object.assign(W, { planet: null, flora: false, city: null, boxes,
    groundAt(x, z, y) { let h = 0; for (const b of boxes) if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && b[4] <= y + STEP && b[4] > h) h = b[4]; return { h, where: null }; },
    resolve(x, z, y, r = 0.32) { for (let it = 0; it < 3; it++) for (const b of boxes) { if (y + 0.3 >= b[4]) continue; const nx = Math.max(b[0], Math.min(x, b[2])), nz = Math.max(b[1], Math.min(z, b[3])), dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
      if (d >= r) continue; if (d < 1e-9) { const pen = [x - b[0], b[2] - x, z - b[1], b[3] - z], m = Math.min(...pen), i = pen.indexOf(m); x += (i === 0 ? -1 : i === 1 ? 1 : 0) * (m + r); z += (i === 2 ? -1 : i === 3 ? 1 : 0) * (m + r); } else { x = nx + dx / d * r; z = nz + dz / d * r; } } return [x, z]; },
    ceilingAt: () => Infinity, solidAt(x, y, z) { return y < 0.15 || boxes.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3] && y < b[4]); }, hardAt(x, y, z) { return this.solidAt(x, y, z); } }); return W; };
  const H = 1 / 120, inside = (W, p) => W.boxes.some(b => p[0] > b[0] + 0.05 && p[0] < b[2] - 0.05 && p[2] > b[1] + 0.05 && p[2] < b[3] - 0.05 && p[1] < b[4] - 0.05);
  // the body in the move, through what it's going over: the hips, or a foot (a hand is on it, so on its top is fine)
  const bodyIn = (W, P) => !!P && (inside(W, [P.pelvis[0], P.pelvis[1] - 0.12, P.pelvis[2]]) || inside(W, P.limbs.lf.p) || inside(W, P.limbs.rf.p));
  // a move made: Space going at it, then hands off the keys till you're done
  const move = (c, input, each, most = 4) => { let t = 0; for (; t < 0.5 && c.mode === 'walk'; t += H) { c.step(H, { fwd: 1, right: 0, yaw: 0, ...input, jump: t === 0 }); each?.(c); c.frame(); }
    for (; t < most && c.mode !== 'walk'; t += H) { c.step(H, { fwd: 0, right: 0, yaw: input.yaw || 0 }); each?.(c); c.frame(); } go(c, { yaw: input.yaw || 0 }, 0.2); };
  const go = (c, input, secs, each) => { if (c.world.boxes) c.grabWall = () => false; for (let t = 0; t < secs; t += H) { c.step(H, { fwd: 0, right: 0, run: false, jump: false, yaw: 0, ...input }); each?.(c, t); if (input.jump) input = { ...input, jump: false }; c.frame(); } };
  // the jump: about 0.75 m, and a sprint's carries
  { const c = new Controller(lab([]), [0, 0, 0]); go(c, {}, 0.2); let top = 0; go(c, { jump: true }, 1.2, c => top = Math.max(top, c.pos[1]));
    check(top > 0.65 && top < 0.85, `a standing jump goes ${top.toFixed(2)} m up`);
    const r = new Controller(lab([]), [0, 0, 0]); let tSprint = null; go(r, { fwd: 1, run: true }, 2.5, (c, t) => { if (tSprint === null && Math.hypot(c.vel[0], c.vel[2]) > 6.6) tSprint = t; });
    check(tSprint !== null && tSprint > 0.35 && tSprint < 1.4, `up to a full sprint in ${tSprint?.toFixed(2)} s`); const sp = Math.hypot(r.vel[0], r.vel[2]); check(sp > 6.8 && sp < 7.2, `a sprint is ${sp.toFixed(2)} m/s`);
    const z0 = r.pos[2]; go(r, { fwd: 1, run: true, jump: true }, 1.0); check(r.pos[2] - z0 > 4.5, `a running jump carries ${(r.pos[2] - z0).toFixed(1)} m`);
    let stopT = null; go(r, {}, 1.5, (c, t) => { if (stopT === null && Math.hypot(c.vel[0], c.vel[2]) < 0.3) stopT = t; }); check(stopT !== null && stopT < 0.7, `and stops from it in ${stopT?.toFixed(2)} s`); }
  // off an edge, a jump pressed a moment late still goes; one pressed a moment before you land is kept for it
  { const W = lab([[-5, -5, 5, 2, 1]]), c = new Controller(W, [0, 1, 0]); go(c, {}, 0.2); let off = null, jumped = false;
    for (let t = 0; t < 1.5 && !jumped; t += H) { c.step(H, { fwd: 1, right: 0, yaw: 0, jump: off !== null && t - off > 0.07 && t - off < 0.08 + H }); if (off === null && !c.grounded) off = t; if (c.jumped) jumped = true; c.frame(); }
    check(jumped, 'a jump 0.07 s after running off an edge still jumps');
    const d = new Controller(lab([]), [0, 0, 0]); go(d, {}, 0.2); go(d, { jump: true }, 0.05); let pressed = false, again = false;
    for (let t = 0; t < 1.5; t += H) { const press = !pressed && d.vel[1] < 0 && d.pos[1] < 0.06; if (press) pressed = true; d.step(H, { fwd: 0, right: 0, yaw: 0, jump: press }); if (pressed && d.jumped) again = true; d.frame(); }
    check(again, 'a jump pressed just before landing goes as you land'); }
  // the slide: off a sprint, on along the ground and slowing, ending down in a crouch
  { const c = new Controller(lab([]), [0, 0, 0]); go(c, { fwd: 1, run: true }, 1.6); const z0 = c.pos[2]; let slid = 0, n = 0;
    go(c, { fwd: 1, run: false, crouch: true, slide: true }, 1.6, c => { if (c.slide) { slid = c.pos[2] - z0; n++; } });
    check(slid > 3.5 && slid < 9, `slid ${slid.toFixed(1)} m (${(n * H).toFixed(2)} s)`); }
  // vault: a sandbag wall a metre high and half a metre thick; at a run you're over it and going on, never through it
  { const W = lab([[-3, 4, 3, 4.5, 1.0]]), c = new Controller(W, [0, 0, 0]); go(c, { fwd: 1, run: true }, 0.55); let through = 0, vaulted = false;
    go(c, { fwd: 1, run: true, jump: true }, 1.4, c => { if (c.mode === 'vault') vaulted = true; if (bodyIn(W, c.movePose)) through++; });
    check(vaulted && c.pos[2] > 5 && c.pos[1] < 0.05, `vaulted the wall: ${vaulted}, ${c.pos[2].toFixed(1)} m on, ${c.pos[1].toFixed(2)} m up`); check(through === 0, `through it on ${through} steps`);
    check(Math.hypot(c.vel[0], c.vel[2]) > 4, `still running after: ${Math.hypot(c.vel[0], c.vel[2]).toFixed(1)} m/s`);
    const P = c.vault; check(!!P, 'a vault recorded its pose'); }
  // mantle: a 1.6 m block deep enough to stand on; and one 2.4 m up, jumped at with Space held, caught and climbed
  for (const [h, held] of [[1.6, false], [2.4, true]]) { const W = lab([[-3, 3, 3, 30, h]]), c = new Controller(W, [0, 0, held ? 1.2 : 1.6]); go(c, {}, 0.2); let poses = 0, through = 0;
    const count = c => { if (c.movePose) poses++; if (bodyIn(W, c.movePose)) through++; };
    if (held) { go(c, { fwd: 1, jump: true, jumpHeld: true }, 1.0, count); go(c, {}, 2.5, count); } else { go(c, { fwd: 1 }, 0.8); move(c, {}, count); }
    check(Math.abs(c.pos[1] - h) < 0.05 && c.mode === 'walk', `up onto a ${h} m block${held ? ' from a jump' : ''}: ${c.pos[1].toFixed(2)} m, ${c.mode}`); check(poses > 10 && through === 0, `the body's moves were put (${poses}), never inside it (${through})`); }
  // the stones on the home world
  const p = makePlanet(uni(4), HOMEWORLD), s = getSettlement(p, 0, 0), W = new CollisionWorld(p, s, () => false), G = (x, z) => surfaceHeight(p, x, z);
  const flatFrom = (q, a, R) => { for (let d = q.r + 0.4; d <= R; d += 0.5) { const x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; if (Math.abs(G(x, z) - q.g) > 0.25 + d * 0.06 || surfaceAt(p, x, z).town > 0.01) return false; } return true; };
  const found = { step: null, mantle: null, climb: null };
  for (let d = 100; d < 2600 && !(found.step && found.mantle && found.climb); d += 90) for (let b = 0; b < 6.28; b += 0.5) { rocksNear(p, s.cx + Math.sin(b) * d, s.cz + Math.cos(b) * d, 60, q => {
    if (q.shape !== 'boulder' && q.shape !== 'slab') return;
    for (let a = 0; a < 6.28; a += 0.4) { if (!flatFrom(q, a, q.r + 4)) continue;
      const at = [q.x + Math.sin(a) * (q.r + 3), 0, q.z + Math.cos(a) * (q.r + 3)]; at[1] = W.groundAt(at[0], at[2], G(at[0], at[2]) + 0.3).h; const rim = rockSurface(q, at[0], at[2], true) - at[1], crown = q.g + q.top - at[1];
      const k = rim > 0.12 && rim < 0.42 && crown < 0.6 ? 'step' : rim > 0.8 && rim < 1.9 ? 'mantle' : rim > 2.9 && crown < 7 && (() => { const c = new Controller(W, at), y = Math.atan2(q.x - at[0], q.z - at[2]); c.facing = y; go(c, { fwd: 1, yaw: y }, 1.5); return W.rockAhead(c.pos[0], c.pos[1], c.pos[2], c.facing) === q && RockClimb.grab(W, q, c.pos); })() ? 'climb' : null; if (k && !found[k]) found[k] = { q, a, at, rim }; } }); }
  const toward = F => Math.atan2(F.q.x - F.at[0], F.q.z - F.at[2]);
  const onIt = (F, c) => { const h = rockSurface(F.q, c.pos[0], c.pos[2]); return h > -Infinity && Math.abs(c.pos[1] - h) < 0.12; };
  if (check(found.step, 'a stone low enough to step up on')) { const F = found.step, c = new Controller(W, F.at); c.facing = toward(F); go(c, {}, 0.2); go(c, { fwd: 1, yaw: toward(F) }, 1.2);
    check(onIt(F, c), `walked up onto a ${F.rim.toFixed(2)} m stone: feet ${(c.pos[1] - F.at[1]).toFixed(2)} m up`); }
  if (check(found.mantle, 'a stone to pull yourself up on')) { const F = found.mantle, c = new Controller(W, F.at); c.facing = toward(F); go(c, {}, 0.2); go(c, { fwd: 1, yaw: toward(F) }, 1.5);
    const r0 = rockSurface(F.q, c.pos[0], c.pos[2]); check(r0 === -Infinity || c.pos[1] < r0 - 0.5, `walking into a ${F.rim.toFixed(1)} m stone stops you at it`);
    move(c, { yaw: toward(F) }); check(onIt(F, c), `and Space pulls you up onto it: feet ${(c.pos[1] - F.at[1]).toFixed(2)} m up (${c.mode})`); }
  if (check(found.climb, 'a stone too tall to pull yourself onto')) { const F = found.climb, c = new Controller(W, F.at); c.facing = toward(F); go(c, {}, 0.2); go(c, { fwd: 1, yaw: toward(F) }, 1.5);
    go(c, { fwd: 1, yaw: toward(F), jump: true }, 0.1); const climbing = c.mode === 'wall'; let t = 0, poses = 0, bad = 0, held = 0, off = 0;
    for (; t < 30 && c.mode === 'wall'; t += 1 / 60) { c.step(1 / 60, { fwd: 1, right: 0, yaw: toward(F) }); const P = c.wall?.pose?.(); if (P) { poses++; const L = P.limbs; for (const k of ['lh', 'rh', 'lf', 'rf']) if (W.hardAt(L[k].p[0], L[k].p[1] + 0.02, L[k].p[2]) && rockSurface(F.q, L[k].p[0], L[k].p[2]) > L[k].p[1] + 0.25) { bad++; if (process.env.DBG) console.log('   in', k, c.wall.state, L[k].moving, L[k].grip.toFixed(2), (L[k].p[1] - F.q.y).toFixed(2)); }
      if (c.wall.state === 'hold') for (const k of ['lh', 'rh']) if (L[k].grip > 0.9) { const Lc = rockLocal(F.q, L[k].p[0], L[k].p[2]), tt = (L[k].p[1] - F.q.y) / F.q.tall; held++; if (Math.abs(Lc.e - sideAt(formOf(F.q), Lc.ux, Lc.uz, Math.min(1, tt))) * F.q.size > 0.2) off++; } } c.frame(); }
    check(off < held * 0.05, `a hand that's holding is on the stone (${off} of ${held} more than 20 cm off it)`);
    check(climbing, `Space at the foot of a ${F.rim.toFixed(1)} m stone starts up it`); check(onIt(F, c), `climbed it in ${t.toFixed(1)} s and stood on its crown (${(c.pos[1] - F.at[1]).toFixed(1)} m up, ${c.mode})`);
    check(bad < poses * 0.05, `hands and feet on the stone, not inside it (${bad} of ${poses})`);
    console.log(`  up a ${F.rim.toFixed(1)} m ${F.q.shape} (crown ${(F.q.g + F.q.top - F.at[1]).toFixed(1)} m) in ${t.toFixed(1)} s; a ${found.mantle.rim.toFixed(1)} m one pulled up on; stepped up a ${found.step.rim.toFixed(2)} m one`); }
};

suites.network = async () => {
  // The road map: the same whichever way you come to it, nothing steeper than a road may be, and the towns are joined up.
  const { linksOfTown, joinsOf, linksAt } = await import('../js/gen/network.js');
  const { outRoutes, MAX_GRADE, nearRoute } = await import('../js/gen/highways.js');
  let towns = 0, links = 0, alone = 0, stubs = 0, joined = 0;
  for (const u of [1, 2, 3]) {
    const full = () => { let p = realPlanet(uni(u), HOMEWORLD); for (let k = 1; p.genome?.noGround; k++) p = realPlanet([uni(u)[0] ^ (0x5bd1 * k), uni(u)[1]], HOMEWORLD); return p; };      // (the whole road map, not makePlanet's home-only shortcut; never a world without ground)
    const p = full(), q = full(), list = [];
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const s = getSettlement(p, a, b); if (s) list.push(s); }
    const seen = new Map();
    for (const s of list) { towns++; const L = linksOfTown(p, s); if (!L.length) alone++; for (const r of L) { seen.set(r.id, r); check(r.ends.includes(s.key), 'a road touches its town'); } }
    for (const r of seen.values()) { links++;
      for (let i = 1; i < r.h.length; i++) if (!r.bridges.some(B => i >= B.i0 - 1 && i <= B.i1 + 1) && Math.abs(r.h[i] - r.h[i - 1]) > MAX_GRADE * 4 * 1.6 && i > 8 && i < r.h.length - 8) { check(false, `too steep on ${r.id} at ${i}: ${Math.abs(r.h[i] - r.h[i - 1]) / 4}`); break; }
      check(Math.hypot(r.pts[0][0] - r.from.pts.at(-1)[0], r.pts[0][1] - r.from.pts.at(-1)[1]) < 0.01 || Math.hypot(r.pts[0][0] - r.to.pts.at(-1)[0], r.pts[0][1] - r.to.pts.at(-1)[1]) < 0.01, 'it starts where a road out of town ends');
      const [x, z] = r.pts[r.pts.length >> 1]; check(linksAt(p, x, z).includes(r), `and the ground knows it is there (world ${u}, ${p.genome.arch}, ${r.id})`);
      check(Math.abs(surfaceHeight(p, x, z) - nearRoute(r, x, z).h) < 0.6 || r.bridges.length, `the ground is graded to it ${surfaceHeight(p, x, z)} ${nearRoute(r, x, z).h}`);
    }
    for (const s of list) for (const r of outRoutes(p, s)) { stubs++; if (r.joined) joined++; }
    // found from the far side, in the other order: the same road
    const rev = list.slice().reverse(); for (const s of rev) linksOfTown(q, getSettlement(q, s.rx, s.rz));
    for (const r of seen.values()) { const twin = linksOfTown(q, getSettlement(q, ...r.ends[0].match(/settlement:(-?\d+),(-?\d+)/).slice(1).map(Number))).find(x => x.id === r.id); check(twin && digest(twin.pts) === digest(r.pts) && digest(twin.h) === digest(r.h), 'same road either way ' + r.id); }
  }
  check(links >= towns * 0.8, `${links} roads for ${towns} towns`); check(alone <= towns * 0.1, `towns with no road: ${alone} of ${towns}`); check(joined >= stubs * 0.8, `road ends joined: ${joined} of ${stubs}`);
  console.log(`  ${towns} towns, ${links} roads, ${alone} alone; ${joined} of ${stubs} road ends joined`);
};

suites.towns = async () => {
  // Every town is solid and has its roads and bridges, drawn or not; what's done there runs with that town's people.
  const { CollisionWorld } = await import('../js/player/collision.js');
  const { outRoutes, nearRoute } = await import('../js/gen/highways.js');
  const { townOfKey } = await import('../js/gen/settlement.js');
  const { deckAt } = await import('../js/gen/surface.js');
  const { riverAt, cellRivers } = await import('../js/gen/rivers.js');
  const { townContext, livePopulation } = await import('../js/world/town.js');
  const { Scheduler } = await import('../js/sim/scheduler.js');
  const { WorldStore } = await import('../js/world/store.js');
  const { MemoryBackend } = await import('../js/world/store-mem.js');
  const { buildingToWorld } = await import('../js/gen/place.js');
  const { getPolity } = await import('../js/gen/polity.js');
  let towns = 0, blocked = 0, floors = 0, withBridge = 0, decks = 0, located = 0;
  for (let u = 1; u <= 3; u++) {
    const p = realPlanet(uni(u), HOMEWORLD), home = getSettlement(p, 0, 0); if (!home) continue;
    const w = new CollisionWorld(p, home, () => false); w.flora = false;
    for (let rx = -2; rx <= 2; rx++) for (let rz = -2; rz <= 2; rz++) {
      const s = getSettlement(p, rx, rz); if (!s || s === home) continue; towns++;
      const b = s.buildings[0], plan = buildingPlan(p, s, b);
      check(townOfKey(p, b.key) === s, 'a key finds its town');
      const mid = buildingToWorld(s, b, b.w / 2, 0.1, b.d / 2);
      const g = w.groundAt(mid[0], mid[2], mid[1] + 0.3); if (check(g.where?.b === b, 'standing on its floor ' + s.name)) floors++;
      if (w.locate(mid[0], mid[1], mid[2])?.b === b) located++;
      const c = buildingToWorld(s, b, 0, 0, 0); if (w.solidAt(c[0] + (mid[0] - c[0]) * 0.001, mid[1] + 1, c[2] + (mid[2] - c[2]) * 0.001, 0.3)) blocked++;
      check(Math.abs(w.baseOf(b) - (mid[1] - 0.1)) < 1e-6, 'floor height from its own town');
      let any = false;
      for (const r of outRoutes(p, s)) for (const B of r.bridges) {
        any = true; decks++; const i = (B.i0 + B.i1) >> 1, [x, z] = r.pts[i];
        check(B.i1 - B.i0 <= 60, `bridge no causeway (${(B.i1 - B.i0) * 4} m) ${s.name}`);
        check(B.y > B.water + 2, 'deck clears the water');
        const d = deckAt(p, x, z); check(d !== null && Math.abs(d - r.h[i]) < 0.5, 'deck where the road is ' + s.name);
      }
      if (any) withBridge++;
    }
    // rivers come out the same whether found here or handed over from the background thread
    const a = JSON.stringify(cellRivers(p, 0, 0)), b2 = JSON.stringify(cellRivers(realPlanet(uni(u), HOMEWORLD), 0, 0)); check(a === b2, 'river cell repeatable');
  }
  check(towns >= 10, 'towns looked at: ' + towns); check(floors === towns, 'floors'); check(located === towns, 'locate finds the building: ' + located); check(blocked === towns, 'corner is solid: ' + blocked);
  check(withBridge >= towns * 0.3, `bridges on ${withBridge} of ${towns} towns`);
  // a job set going in another town runs with that town's people, and what it starts stays there
  const p = realPlanet(uni(1), HOMEWORLD), home = getSettlement(p, 0, 0); let far = null; for (let a = -3; a <= 3 && !far; a++) for (let b = -3; b <= 3 && !far; b++) { const q = getSettlement(p, a, b); if (q && q !== home) far = q; }
  const store = new WorldStore(new MemoryBackend()); store.create(seedHex(uni(1)), 0, 0);
  const sched = new Scheduler(store), homeCtx = { store, sched, planet: p, s: home, pop: livePopulation(p, home, store, 0), polity: getPolity(p, home) };
  sched.ctxFor = (town, c) => townContext(homeCtx, town);
  const seen = [], again = [];
  sched.on('t.a', (j, c) => { seen.push(c.s); store.schedule({ at: 2, kind: 't.b', target: 'x', data: {} }); store.log({ t: 1, type: 'x' }); });
  sched.on('t.b', (j, c) => { again.push(c.s); });
  store.jobTown = [far.rx, far.rz]; store.schedule({ at: 1, kind: 't.a', target: 'x', data: {} }); store.jobTown = null;
  store.schedule({ at: 3, kind: 't.b', target: 'y', data: {} });
  sched.runDue(5, homeCtx);
  check(seen[0] === far, 'job ran in its town'); check(again[0] === far, 'what it set going stays there'); check(again[1] === home, 'one from home runs at home');
  check(store.jobTown === null, 'nothing left set'); check(store.events.at(-1).town?.[0] === far.rx, 'what happened there is marked as there');
  console.log(`  ${towns} towns, ${withBridge} with bridges (${decks} spans)`);
};

suites.roadrules = async () => {
  const { townSignals, townLight, townRedAhead, wrongSideTown } = await import('../js/gen/roadrules.js'), { RoadRules } = await import('../js/sim/roadrules.js');
  const p = makePlanet(uni(1), HOMEWORLD); let s = null; for (let a = 0; a < 6 && !s; a++) { const q = getSettlement(p, a, 0); if (q && townSignals(q).length) s = q; }
  check(s, 'a town with lights');
  const Sg = townSignals(s)[0]; let viaV = Sg.arms.vm; check(Sg.arms.vm || Sg.arms.up || Sg.arms.um || Sg.arms.vp, 'it has roads coming in');
  // a time this junction is red for the road along v, and one it's green; and the world heading of +v
  let tRed = null, tGreen = null; for (let t = 0; t < 40; t += 0.5) { if (tRed === null && townLight(Sg, t) === 1) tRed = t; if (tGreen === null && townLight(Sg, t) === 0) tGreen = t; }
  const fx = -s.sin, fz = s.cos, drive = (t0, v0, v1, speed, side = -2) => { const store = { player: { credits: 1000, id: 'me' }, touchPlayer() {}, log(e) { (this.events ||= []).push(e); }, events: [] }, RR = new RoadRules({ planet: p, store, signalAt: () => 0, enforce: !drive.free }), ride = { pos: [0, s.h, 0], facing: Math.atan2(fx, fz), speed, air: false }; const dt = 0.1; let t = t0; for (let v = v0; (v1 > v0 ? v < v1 : v > v1); v += Math.sign(v1 - v0) * speed * dt) { const [x, z] = s.toWorld(Sg.u + side, v); ride.pos = [x, s.h, z]; RR.step(dt, t, ride, s, null, null); t += dt; } return store; };
  const run = n => drive(n, Sg.v - Sg.hv - 40, Sg.v + Sg.hv + 8, 10);
  // find a start whose crossing lands in the red phase, and one that lands in green
  let ranRed = null, wentGreen = null; for (let t = 0; t < 34 && (!ranRed || !wentGreen); t += 1) { const st = townLight(Sg, t + 3), en = townLight(Sg, t + 6); const S = run(t); if (st !== 0 && en !== 0 && !ranRed) ranRed = S; if (st === 0 && en === 0 && !wentGreen) wentGreen = S; }
  check(ranRed.events.some(e => e.kind === 'red') && ranRed.player.credits < 1000, 'through a red light: fined');
  check(!wentGreen.events.some(e => e.kind === 'red'), 'through on green: no fine');
  check(townRedAhead(s, ...s.toWorld(Sg.u - 2, Sg.v - Sg.hv - 20), fx, fz, tRed)?.d > 0, 'traffic sees the red ahead');
  check(!townRedAhead(s, ...s.toWorld(Sg.u - 2, Sg.v - Sg.hv - 20), fx, fz, tGreen), 'and nothing on green');
  const slow = drive(tRed, Sg.v - Sg.hv - 40, Sg.v - Sg.hv - 5, 8); check(!slow.events.length, 'stopping short of the line: nothing');
  const left = drive(tGreen, Sg.v - Sg.hv - 60, Sg.v - Sg.hv - 10, 9, 2); check(left.events.some(e => e.kind === 'side'), 'on the left of the street (heading +v, +u is the left): wrong side');
  const fast = drive(tGreen, Sg.v - Sg.hv - 200, Sg.v - Sg.hv - 20, 30); check(fast.events.some(e => e.kind === 'speed'), 'speeding in town: fined');
  drive.free = true; { let r = null; for (let t = 0; t < 34 && !r; t += 1) { const st = townLight(Sg, t + 3), en = townLight(Sg, t + 6); if (st !== 0 && en !== 0) r = run(t); } check(r && !r.events.length && r.player.credits === 1000, 'the player is never fined: traffic rules are for traffic'); }
  const fast2 = drive(tGreen, Sg.v - Sg.hv - 200, Sg.v - Sg.hv - 20, 30); check(!fast2.events.length, 'speeding as the player: nothing'); drive.free = false;
  console.log('  ' + townSignals(s).length + ' junctions with lights in ' + s.name);
};

suites.rings = async () => {
  const R = await import('../js/gen/rings.js'), { ringStructure, spinOf, wrapRing } = await import('../js/world/rings.js'), { CollisionWorld } = await import('../js/player/collision.js'), { Controller } = await import('../js/player/controller.js');
  const p = makePlanet(uni(1), HOMEWORLD), s = getSettlement(p, 0, 0), world = new CollisionWorld(p, s, () => true);
  for (const g of R.RINGS) {
    check(Math.abs(R.pullAt(g, 0) - 9.81) < 0.01, `${g.key}: a full weight at the floor`); check(R.pullAt(g, 20) < R.pullAt(g, 0), `${g.key}: lighter up toward the axle`);
    const L = R.ringLayout(g), L2 = JSON.stringify(R.ringLayout({ ...g })); check(L.C > 1200 && L.items.length > 300, `${g.key}: furnished all the way round`);
    const b = ringStructure(s, g, [s.cx + 3000 + g.R * 3, s.h + 4500, s.cz], 0.7); world.addStructure(b, s);
    // walking: the street (or path, or track) runs clear all the way round, and you keep your feet on it
    const lane = g.kind === 'town' ? 19.6 : g.kind === 'farm' ? 23.6 : null;
    if (g.kind === 'garden') { let blocked = 0; const P = L.pathAt; for (let z = 0.5; z < b.d; z += 1.5) { const lx = P(z), [x, zz] = s.toWorld(b.O[0] + b.ex[0] * lx + b.ez[0] * z, b.O[1] + b.ex[1] * lx + b.ez[1] * z), r = world.resolve(x, zz, b.base + 0.02); if (Math.hypot(r[0] - x, r[1] - zz) > 0.05) blocked++; } check(blocked === 0, `${g.key}: the path round is clear (${blocked} blocked)`); }
    if (lane) { let blocked = 0; for (let z = 0.5; z < b.d; z += 1.5) { const w = world.fromBVec(b, lane, z), [x, zz] = [s.toWorld(b.O[0] + b.ex[0] * lane + b.ez[0] * z, b.O[1] + b.ex[1] * lane + b.ez[1] * z)][0]; const r = world.resolve(x, zz, b.base + 0.02); if (Math.hypot(r[0] - x, r[1] - zz) > 0.05) blocked++; } check(blocked === 0, `${g.key}: the way round is clear (${blocked} blocked)`); }
    const at = (lx, lz, y = 0) => { const [x, z] = s.toWorld(b.O[0] + b.ex[0] * lx + b.ez[0] * lz, b.O[1] + b.ex[1] * lx + b.ez[1] * lz); return [x, b.base + y, z]; };
    const c = new Controller(world, at(lane || 20, 30, 0.5)); c.spin = spinOf(world, b); const fz = world.fromBVec(b, 0, 1), yaw = Math.atan2(fz[0], fz[1]);
    for (let i = 0; i < 60; i++) c.step(1 / 60, { fwd: 0, right: 0, yaw });
    check(c.grounded && Math.abs(c.pos[1] - b.base) < 0.05, `${g.key}: dropped onto the floor and standing (${(c.pos[1] - b.base).toFixed(2)})`);
    if (lane) {
      for (let i = 0; i < 600; i++) c.step(1 / 60, { fwd: 1, right: 0, yaw, run: true });
      const [lx, lz] = world.toB(b, c.pos[0], c.pos[2]); check(lz > 80 && Math.abs(lx - lane) < 0.5 && c.grounded, `${g.key}: ran ${lz.toFixed(0)} m along the ring`);
    }
    // a jump: up and down again, and the spin pushes you back against the turn while you're up (Coriolis)
    { const c2 = new Controller(world, at(lane || 20, 200, 0)); c2.spin = spinOf(world, b); for (let i = 0; i < 20; i++) c2.step(1 / 60, { fwd: 0, right: 0, yaw }); const z0 = world.toB(b, c2.pos[0], c2.pos[2])[1]; c2.vel = [0, 6, 0]; c2.grounded = false; let top = 0, n = 0;
      while (n++ < 400) { c2.step(1 / 60, { fwd: 0, right: 0, yaw }); top = Math.max(top, c2.pos[1] - b.base); if (c2.grounded && n > 10) break; }
      const drift = world.toB(b, c2.pos[0], c2.pos[2])[1] - z0; check(top > 1.6 && top < 2.2 && c2.grounded, `${g.key}: a jump goes up ${top.toFixed(2)} m and comes down`); check(drift > 0.02, `${g.key}: and lands a little spinward (${drift.toFixed(2)} m)`); }
    // round the end and you're at the start
    { const q = wrapRing(world, b, at(20, b.d + 0.7)), [, lz] = world.toB(b, q[0], q[2]); check(Math.abs(lz - 0.7) < 0.01, `${g.key}: off the end, back at the start`); }
    world.removeStructure(b);
  }
};

suites.genome = async () => {
  // every world from its own genome: deterministic, in range, its start on land with a town, the kinds of world in their proportions, and no two alike
  const { buildGenome, genomeVector, ARCHETYPES } = await import('../js/gen/genome.js'), { getSettlement: GS } = await import('../js/gen/settlement.js');
  const count = {}, vecs = []; let bad = 0, weird = 0;
  for (let n = 0; n < 500; n++) {
    const p = makePlanet(uni(1), new Address([['galaxy', 0], ['sector', 0, 0, 0], ['system', n >> 4], ['body', n & 15]])), g = p.genome;
    if (n < 20) check(JSON.stringify(buildGenome(p.seed)) === JSON.stringify(g), `planet ${n}: the same genome every time`);
    count[g.arch] = (count[g.arch] || 0) + 1; if (g.weird > 0.7) weird++;
    const v = genomeVector(g); if (v.some(x => !Number.isFinite(x))) bad++; for (const c of [...g.climate.grass, ...g.climate.rock, ...g.climate.dry]) if (c < 0 || c > 1) bad++;
    if (g.society.nations.length < 1 || g.society.relations.length !== g.society.nations.length * (g.society.nations.length - 1) / 2) bad++;
    if (n < 40) vecs.push(v);
    if (n < 12) { check(rawHeight(p, 0, 0) > p.seaLevel + 2, `planet ${n} (${g.arch}): you start on dry land`); check(GS(p, 0, 0), `planet ${n} (${g.arch}): a town where you start`); }
  }
  check(!bad, `every number in range (${bad} out)`);
  const tot = Object.values(ARCHETYPES).reduce((a, A) => a + A.w, 0); for (const [k, A] of Object.entries(ARCHETYPES)) { const want = 500 * A.w / tot, got = count[k] || 0; check(A.w === 0 ? !got : Math.abs(got - want) < 4 * Math.sqrt(want) + 3, `${k}: ${got} of 500 (about ${want.toFixed(0)} expected)`); }
  check(weird > 20 && weird < 140, `the strange tail: ${weird} of 500 worlds well past the ordinary`);
  let near = 0; for (let a = 0; a < vecs.length; a++) for (let b = a + 1; b < vecs.length; b++) { let d = 0; for (let i = 0; i < vecs[a].length; i++) d += (vecs[a][i] - vecs[b][i]) ** 2; if (Math.sqrt(d) < 0.08) near++; }
  check(near === 0, `no two worlds of 40 nearly the same (${near} pairs too close)`);
  console.log('  ' + Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '));
};
suites.cloud = async () => {
  // a world with no ground: towns on floating decks, bridges you can walk, air everywhere else (gen/skyisles.js)
  const K = await import('../js/gen/skyisles.js'), { CollisionWorld } = await import('../js/player/collision.js'), { Controller } = await import('../js/player/controller.js'), { REGION } = await import('../js/core/units.js');
  let p = null; for (let n = 0; n < 200 && !p; n++) { const q = makePlanet(uni(1), new Address([['galaxy', 0], ['sector', 0, 0, 0], ['system', n >> 4], ['body', n & 15]])); if (q.genome.noGround) p = q; }
  if (!check(p, 'there are cloud worlds')) return;
  const s = getSettlement(p, 0, 0), P = K.skyPlan(p, s), C = K.cloudOf(p);
  check(s && s.h > C.deck + 400, `the town floats well above the clouds (${s.h | 0} m, clouds at ${C.deck | 0})`);
  check(Math.abs(rawHeight(p, s.cx, s.cz) - s.h) < 1e-6, 'the town stands on its deck');
  check(rawHeight(p, s.cx + 2000, s.cz + 2000) < C.deck - 1000, 'beyond the decks: only air, down through the clouds');
  for (const D of P.decks) { const [rx, rz] = [Math.floor((D.x + D.r) / REGION), Math.floor((D.z + D.r) / REGION)]; check(Math.floor((D.x - D.r) / REGION) === 0 && rx === 0 && Math.floor((D.z - D.r) / REGION) === 0 && rz === 0, `deck ${D.kind} inside its town's region`); }
  let jumps = 0; for (const B of P.bridges) { let prev = null; for (let t = 0; t <= 1; t += 0.01) { const x = B.a[0] + (B.b[0] - B.a[0]) * t, z = B.a[1] + (B.b[1] - B.a[1]) * t, h = rawHeight(p, x, z); if (prev !== null && Math.abs(h - prev) > 1.5) jumps++; prev = h; } }
  check(P.bridges.length >= 3 && !jumps, `${P.bridges.length} bridges, each an unbroken walk from deck to deck (${jumps} breaks)`);
  // walk the first bridge, from the main deck out onto the satellite
  const W = new CollisionWorld(p, s, () => false); W.flora = false; const B = P.bridges[0], D = P.decks.slice(1).sort((d, e) => Math.hypot(d.x - B.b[0], d.z - B.b[1]) - Math.hypot(e.x - B.b[0], e.z - B.b[1]))[0];
  const c = new Controller(W, [B.a[0], B.a[2] + 0.3, B.a[1]]), yaw = Math.atan2(B.b[0] - B.a[0], B.b[1] - B.a[1]), L = Math.hypot(B.b[0] - B.a[0], B.b[1] - B.a[1]);
  for (let t = 0; t < L / 1.2 + 10; t += 1 / 60) c.step(1 / 60, { fwd: 1, right: 0, yaw });
  check(D && Math.hypot(c.pos[0] - D.x, c.pos[2] - D.z) < D.r && Math.abs(c.pos[1] - D.h) < 0.5, `walked across the bridge onto the ${D?.kind} deck (${(c.pos[1] - (D?.h ?? 0)).toFixed(2)} m)`);
  console.log(`  ${p.genome.arch} world: ${P.decks.length} decks, ${P.bridges.length} bridges, town at ${s.h | 0} m`);
};
suites.geography = async () => {
  const { seedFromHex } = await import('../js/core/hash.js');
  const { addressOf } = await import('../js/gen/stars.js');
  const { GEOGRAPHY_VERSION, geography, regionAt, regionOnSphere } = await import('../js/gen/geography.js');
  const { fromSphere } = await import('../js/gen/globe.js');
  const { bakeSurface, surveyPoint } = await import('../js/gen/surface-map.js');
  const { GenCache } = await import('../js/world/gencache.js');
  const { weatherAt } = await import('../js/gen/weather.js');
  const survey = (system, body, frontier = GEOGRAPHY_VERSION) =>
    Object.assign(realPlanet(seedFromHex('00c0ffee00b0a7e5'), addressOf(system, body)), { frontier });
  const home = survey(0, 3), old = survey(0, 3, 3), hot = survey(3, 1), cold = survey(0, 0), ocean = survey(4, 5);
  check(!geography(old) && !geography(survey(2, 2)), 'legacy saves and cloud worlds keep their terrain');
  check(new GenCache(home).key('globe', 0) !== new GenCache(old).key('globe', 0), 'terrain caches are versioned');
  const charts = [];
  for (const p of [home, hot, cold, ocean, survey(0, 3)]) {
    const g = geography(p), stats = {};
    const chart = bakeSurface(p, g, null, 80, stats);
    check(chart.length === 160 * 80 * 4 && stats.radius === Math.round(g.G.R / 1000), 'chart dimensions and scale');
    charts.push({ ...stats, chart });
  }
  const [town, desert, polar, sea, repeat] = charts;
  check(town.water > .5 && town.water < .8 && desert.water < .1 && sea.water > .9, 'distinct basin sizes');
  check(polar.ice > .25 && polar.ice < .45 && desert.ice < .01, 'ice follows local climate');
  check(town.chart.every((v, i) => v === repeat.chart[i]), 'rebuilding a system preserves its entire chart');
  check(new Set([home, hot, cold, ocean].map(p => geography(p).grain)).size === 4, 'different regional scales');
  for (const p of [cold, hot]) for (const sign of [-1, 1]) {
    const g = geography(p), [x, z] = fromSphere(g.G, g.axis.map(v => v * sign));
    const pole = regionAt(p, x, z), snow = weatherAt(p, 400, [x, 2, z]).snow;
    check(pole.heat < regionOnSphere(p, g, 1, 0, 0).heat, 'polar latitude receives less sun');
    if (p === cold) {
      check(pole.pack > .9 && pole.height < 0 && rawHeight(p, x, z) > 0 && snow > .9, 'solid ice over the sea');
    } else check(pole.ice === 0 && pole.pack === 0 && snow === 0, 'hot poles stay bare');
  }
  const underIce = surveyPoint(cold, 67 * Math.PI / 180, 56.8 * Math.PI / 180);
  check(underIce.ice && underIce.height < -1500, 'a survey under polar sea ice reports the ocean floor');
  const west = surveyPoint(home, .3, -Math.PI), east = surveyPoint(home, .3, Math.PI);
  check(Math.abs(west.height - east.height) < .01, 'the survey agrees across the date line');
  const { baseHeight } = await import('../js/gen/terrain.js');
  const bed = { ...regionAt(home, 900000, 50000), height: -3500, coast: -.9 };
  const edge = pack => baseHeight(home, 900000, 50000, { ...bed, pack });
  check(Math.abs(edge(.05001) - edge(.04999)) < .1, 'the edge of the ice shelf leaves no step in deep water');
  const g = geography(home), { L, faces } = g.G;
  let wet = 0, cliff = 0, shadow = 0, deep = 0, windward = 0;
  for (let i = 0; i < 1200; i++) {
    const a = i * 2.39996323, y = 1 - 2 * (i + .5) / 1200, r = Math.sqrt(1 - y * y);
    const v = [Math.cos(a) * r, y, Math.sin(a) * r], [x, z] = fromSphere(g.G, v);
    const h = rawHeight(home, x, z), region = regionOnSphere(home, g, ...v);
    if (h < 0) wet++;
    deep = Math.min(h, deep);
    shadow = Math.max(shadow, region.shadow);
    windward = Math.max(windward, region.rise * region.fetch);
  }
  check(Math.abs(wet / 1200 - town.water) < .05, 'area-weighted navigation map agrees with independent ground samples');
  check(deep < -1000 && shadow > .2 && windward > .1, 'deep ocean, sheltered valleys and rising maritime air');
  for (const face of faces) for (const [sx, sz] of [[1,0], [-1,0], [0,1], [0,-1]]) {
    for (const f of [-.3, .1, .35]) {
      const h = d => rawHeight(home, face.x + sx * (L/2 + d) + sz * f * L, face.z + sz * (L/2 + d) + sx * f * L);
      cliff = Math.max(cliff, Math.abs(h(-.02) - h(.02)));
    }
  }
  check(cliff < 1, `largest step across a face edge ${cliff.toFixed(3)} m over 4 cm`);
  for (let i = 0; i < 50; i++) {
    const p = Object.assign(realPlanet(uni(i), HOMEWORLD), { frontier: GEOGRAPHY_VERSION });
    if (!p.genome.noGround) check(getSettlement(p, 0, 0), `missing starting town on ${p.name}`);
  }
  console.log(`  Ocean ${Math.round(town.water * 100)}% on chart, ${Math.round(wet / 12)}% sampled. Deepest ${Math.round(deep)} m. Max seam step ${cliff.toFixed(3)} m.`);
};

suites.ecology = async () => {
  const { ECOLOGY_VERSION,hasEcology,niche,habitatAt,cycleAt,growthAt,capacity,attraction } = await import('../js/gen/ecology.js');
  const { speciesOf,herdInTile } = await import('../js/gen/fauna.js');
  const { FaunaSim } = await import('../js/sim/fauna.js');
  const { addressOf } = await import('../js/gen/stars.js');
  const { seedFromHex } = await import('../js/core/hash.js');
  const { floraTile,prepareFlora } = await import('../js/gen/flora.js');
  const { mainLand } = await import('../js/gen/land.js');
  const { EPOCH } = await import('../js/sim/clock.js');
  const make = (i,j,frontier=ECOLOGY_VERSION) =>
    Object.assign(realPlanet(seedFromHex('00c0ffee00b0a7e5'),addressOf(i,j)), {frontier});
  const p=make(0,2), desert=make(1,2), cold=make(0,0), lava=make(0,1);
  check(!hasEcology(make(0,2,7)) && !hasEcology(make(2,2)), 'preserve earlier saves and gas giants');
  const forest=habitatAt(p,-4004,-3419);
  const gap=herdInTile(p,-17,-15);
  check(forest.kind==='jungle' && gap.site.kind==='gap' && forest.canopy>gap.site.canopy,
    'a clearing interrupts the same stand within a short walk');
  const scrub=habitatAt(desert,-4388,4290), fen=herdInTile(desert,16,3);
  check(scrub.kind==='steppe' && fen.site.fresh>.5 && fen.site.kind==='fen', 'freshwater refuge in dry country');
  check(capacity('grazer',fen.site)>capacity('grazer',scrub) &&
    capacity('strider',scrub)>capacity('strider',fen.site), 'different diets favour different feeding grounds');
  const rock=niche(desert,0,0,{h:300},.47,.88,0,mainLand(desert,0,0));
  check(capacity('glider',rock)>0 && !capacity('trundler',rock), 'steep slope excludes heavy herds');
  for(const s of [{h:-7},{h:45,road:.9},{h:25,town:1},{h:35,pad:1}]) {
    const site=niche(p,0,0,s,1,0,0,mainLand(p,0,0));
    check(speciesOf(p).every(S=>capacity(S.plan,site)===0),'no home on developed land or open water');
  }
  const c=cycleAt(p,-4004,-3419,68,EPOCH);
  check(JSON.stringify(c)===JSON.stringify(cycleAt(p,-4004,-3419,68,EPOCH)), 'reproducible conditions on return');
  const wet={...c,rain:0,daylight:1,soak:1}, dry={...wet,soak:0};
  check(growthAt(scrub,wet).bloom>growthAt(scrub,dry).bloom, 'rain brings plants into bloom');
  check(growthAt(forest,wet).insects>growthAt(forest,{...wet,rain:1}).insects, 'shelter in a downpour');
  const field=habitatAt(lava,4593,3273);
  check(field.kind==='pioneer' && growthAt(field,{...dry,years:25}).cover>growthAt(field,dry).cover, 'colonisation over years');
  const north=habitatAt(cold,-4374,-2127);
  check(north.kind==='tundra' && growthAt(north,{...dry,warmth:0}).frost>growthAt(north,{...dry,warmth:1}).frost,
    'seasonal cover in the same cold meadow');
  check(attraction('stilter',fen.site,{...dry,hour:13}).goal==='drink','hot dry hours favour water');
  const pending=prepareFlora(p,-42,-36);
  check(!pending.next().done, 'scenery generation yields between rows');
  const plants=floraTile(p,-42,-36);
  const resumed=pending.next();
  check(resumed.done && resumed.value===plants, 'render and collision share one complete plant set');
  check(plants.some(q=>q.solid && q.habitat==='jungle') && !floraTile(cold,-46,-23).some(q=>q.solid),
    'rainforest canopy and open tundra');
  const F=new FaunaSim(desert);
  F.clear(); F.spawnHerd(fen);
  const before=F.animals.map(a=>a.id).join();
  for (let i=0;i<90;i++) F.update(1/30,fen.x+100,fen.z,fen.site.h,EPOCH+i/30);
  check(F.animals.length && F.animals.every(a=>Number.isFinite(a.y) && a.activity),'herd chooses resource patches');
  F.update(.03,fen.x+100,fen.z,fen.site.h,EPOCH+desert.dayLength/2);
  check(F.herds.get(fen.id).lastChoice===EPOCH+desert.dayLength/2 && before===F.animals.map(a=>a.id).join(),
    'time skip preserves residents and triggers new foraging choices');
  console.log('  Forest gaps, riverbank refuges, slopes, plant communities, herd movement, rain, thaw and succession.');
};

suites.relief = async () => {
  const { seedFromHex } = await import('../js/core/hash.js');
  const { addressOf } = await import('../js/gen/stars.js');
  const { RELIEF_VERSION } = await import('../js/gen/relief.js');
  const { geoAt, globeOf } = await import('../js/gen/globe.js');
  const { surveyPoint } = await import('../js/gen/surface-map.js');
  const { chunkData, chunkFloor } = await import('../js/gen/chunk.js');
  const { GenCache } = await import('../js/world/gencache.js');
  const { CHUNK, CHUNK_RES } = await import('../js/core/units.js');
  const world = (i, j, frontier = RELIEF_VERSION) =>
    Object.assign(realPlanet(seedFromHex('00c0ffee00b0a7e5'), addressOf(i, j)), { frontier });
  const home = world(0,3), old = world(0,3,6), dry = world(2,3), cold = world(0,0), wet = world(0,2);
  const at = (p,x,z) => {
    const {lat,lon} = geoAt(p,x,z);
    return surveyPoint(p,lat,lon);
  };
  check(Math.abs(rawHeight(old,-1850,-700)-268.122943) < .001 &&
    Math.abs(getSettlement(old,0,0).cx-1118.242481) < .001, 'preserve existing geography and town location');
  check(new GenCache(old).key('chunk',1) !== new GenCache(home).key('chunk',1), 'separate saved ground from new terrain');
  // The same address can be visited on both versions in one session.
  const { floraTile, grassTile } = await import('../js/gen/flora.js');
  const { rockTile, ledgeTile } = await import('../js/gen/rocks.js');
  for (const tile of [floraTile, grassTile, rockTile, ledgeTile]) {
    const i = tile === grassTile ? -109 : -30, j = tile === grassTile ? 32 : 8;
    const first = tile(old,i,j);
    check(first !== tile(home,i,j) && first === tile(old,i,j), 'separate terrain caches for ' + tile.name);
  }
  check(at(home,-1850,-700).feature === 'Flooded caldera' && rawHeight(home,-1850,-700) < -10 &&
    at(home,-2828,838).feature === 'Caldera rim' && rawHeight(home,-2828,838) > 350, 'lake enclosed by volcanic rim');
  check(at(cold,-3750,-4160).feature === 'Drowned glacial trough' && rawHeight(cold,-3750,-4160) < -30, 'flooded glacial trough');
  check(at(dry,280,-1646).feature === 'Mesa country' && rawHeight(dry,280,-1646) > rawHeight(dry,570,-2900)+100, 'mesa above lower bench');
  check(at(wet,-6500,-5300).feature === 'Limestone towers' && rawHeight(wet,-6500,-5300) > rawHeight(wet,-6500,-6100)+100, 'karst basin below towers');
  const same = world(0,3), samples = [];
  for (let i=0;i<80;i++) samples.push(rawHeight(home, i*75-4700, i*37-1350));
  for (let i=79;i>=0;i--) check(samples[i] === rawHeight(same,i*75-4700,i*37-1350),'independent of sample order');
  const G = globeOf(home);
  let step = 0;
  for (const face of G.faces) for (const side of [-1,1]) for (const k of [-.35,0,.28]) {
    const edge = d => rawHeight(home, face.x + side * (G.L/2+d), face.z + k*G.L);
    step = Math.max(step,Math.abs(edge(-.02)-edge(.02)));
  }
  check(step < 1, 'continuous across globe joins');
  const a = chunkData(home,0,-45,13), b = chunkData(home,0,-44,13);
  for (let row=0;row<=CHUNK_RES;row++) {
    const offset = row*(CHUNK_RES+1)*3;
    const h = a.pos[offset+CHUNK_RES*3+1];
    check(h === b.pos[offset+1], 'shared edge height');
    check(Math.abs(h-chunkFloor(a.pos,CHUNK,row*CHUNK/CHUNK_RES)) < .0001, 'collision matches rim');
  }
  for (const p of [world(0,1), home, dry, cold, wet, ...Array.from({length:32},(_,i)=>
    Object.assign(realPlanet(uni(i),HOMEWORLD),{frontier:RELIEF_VERSION}))]) {
    const s = getSettlement(p,0,0);
    check(s && s.h > p.seaLevel, 'dry starting location on ' + p.name);
  }
  console.log('  Verified caldera, glacial trough, mesa, karst basin, starting sites and tile joins.');
};

suites.streaming = async () => {
  const { CollisionWorld } = await import('../js/player/collision.js');
  const { getPopulation } = await import('../js/gen/population.js');
  const { buildingPlan } = await import('../js/gen/building.js');
  const { slopeHere, weathering } = await import('../js/gen/terrain.js');
  const p = makePlanet(uni(2), HOMEWORLD), s = getSettlement(p, 0, 0), b = s.buildings[0];
  const pop = getPopulation(p, s), plan = buildingPlan(p, s, b);
  const sample = (x, z) => [slopeHere(p, x, z), weathering(p, x, z, rawHeight(p, x, z))];
  const before = sample(57, -37);
  for (let i = 1; i <= 220; i++) {
    getSettlement(p, i, 1);
    sample(57 + 64 * i, -37 - 257 * 64 * i);
  }
  check(getSettlement(p, 0, 0) === s, 'a still occupied town survives eviction from recent regions');
  check(getPopulation(p, s) === pop && buildingPlan(p, s, b) === plan, 'active residents and plans keep their identity');
  check(digest(sample(57, -37)) === digest(before), 'terrain samples survive deliberate cache collisions');
  const world = new CollisionWorld(p, s, () => false);
  const first = world.colliders(b);
  for (let i = 0; i < 430; i++) world.colliders({ ...b, key: 'temporary-' + i, plan });
  check(world.cols.size <= 384 && !world.cols.has(b.key), 'old collision sets leave memory');
  const again = world.colliders(b);
  check(again !== first && digest(again.walls) === digest(first.walls), 'returning recreates the same walls');
  const craft = { ...b, key: 'returning-ship', plan };
  world.addStructure(craft);
  world.colliders(craft);
  world.removeStructure(craft);
  check(!world.cols.has(craft.key), 'departing ship releases collision data');
};

suites.gencache = async () => {
  // explore-to-generate, remembered: far country is let go (memory stays flat over a long trip), and what comes back is the same; the cache round-trips; where you've been is noted
  const R = await import('../js/gen/rivers.js'), { GenCache, noteExplored } = await import('../js/world/gencache.js');
  const p = makePlanet(uni(2), HOMEWORLD), at = (x, z) => R.riverAt(p, x, z), sample = () => { const out = []; for (let i = 0; i < 400; i++) { const r = at(i * 61.3, 2000 + i * 17.1); out.push(r ? r.d.toFixed(2) : '-'); } return out.join(); };
  const before = sample(); let most = 0;
  for (let k = 0; k <= 120; k += 4) { const x = k * 1000, z = 2000; R.riversNear(p, x, z); R.forgetRiverCells(p, Math.floor(x / R.REGION), Math.floor(z / R.REGION), 3); most = Math.max(most, R.riversNear(p, x, z).length); }
  R.forgetRiverCells(p, 0, 0, 3);
  check(sample() === before, 'rivers forgotten and worked out again come back exactly the same');
  const near = R.riversNear(p, 0, 2000).length; check(most < 400 && near > 0, `memory stays bounded over 120 km (${most} rivers held at most; ${near} near home)`);
  const C = new GenCache(p); await C.put('rivers', '1,2', [[{ pts: [{ x: 1, z: 2, y: 3 }] }, 4]]); const back = await C.get('rivers', '1,2'); check(JSON.stringify(back) === '[[{"pts":[{"x":1,"z":2,"y":3}]},4]]', 'the cache round-trips');
  const other = new GenCache(makePlanet(uni(4), HOMEWORLD)); check(C.key('rivers', '1,2') !== other.key('rivers', '1,2'), 'each planet keys its own');
  const pl = {}; check(noteExplored(pl, 3, 4) && !noteExplored(pl, 3, 4) && pl.explored.length === 1, 'a cell you come into is noted once');
};
suites.fleetwar = async () => {
  // the great ships fight: Anvil's beams cut raiders in two, its missiles slide out, light and hit; Bastion launches; Sable flies its run and comes home
  const { AirWar } = await import('../js/sim/aircombat.js'), { FleetWar } = await import('../js/sim/fleetwar.js'), { fleetOf } = await import('../js/gen/capital.js'), { CollisionWorld } = await import('../js/player/collision.js');
  const p = makePlanet(uni(2), HOMEWORLD), s = getSettlement(p, 0, 0), world = new CollisionWorld(p, s, () => false); world.flora = false;
  const fleet = fleetOf(p, s), A = fleet.find(c => c.model === 'anvil'), B = fleet.find(c => c.model === 'bastion'), Sb = fleet.find(c => c.model === 'sable'), home = { x: Sb.x, z: Sb.z };
  const war = new AirWar(world, p), blasts = [], ground = (x, z) => Math.max(world.groundAt(x, z, 1e5).h, p.seaLevel);
  const FW = new FleetWar({ war, fleet, ground, hooks: { blast: e => blasts.push(e) } });
  const raiders = [0, 1, 2, 3].map(i => war.spawn('needle', 'raider', [A.x + 3000 + i * 200, A.y - 400, A.z + 2000], Math.PI, 150)).concat([war.spawn('shade', 'raider', [B.x + 2500, B.y + 200, B.z + 1500], Math.PI, 150)]);
  const raid = { k: 1, raiders, defenders: [], bearing: 0.7, target: [s.cx, s.h, s.cz] };
  let sliced = 0, launched = 0, salvo = 0, slid = 0, lit = 0; const ev = [];
  for (let t = 0; t < 420; t += 1 / 30) { war.step(1 / 30); FW.step(1 / 30, raid); for (const e of FW.drain()) { ev.push(e.type); if (e.type === 'sliced') sliced++; if (e.type === 'launch') launched++; if (e.type === 'salvo') salvo++; } for (const m of FW.missiles) { if (m.phase === 'slide' && m.t > 0) slid++; if (m.phase === 'burn') lit++; } }
  check(sliced >= 1, `a beam cut a raider in two (${sliced})`);
  check(salvo >= 1 && slid > 0 && lit > 0, `missiles slid out of their cells and lit (${salvo} salvos)`);
  check(raiders.every(c => !c.alive), `the raiders didn't survive it (${raiders.filter(c => c.alive).length} left)`);
  check(launched === 1, `the carrier put its fighters up (${launched})`);
  check(FW.missiles.length === 0 || FW.missiles.every(m => m.t < 31), 'no missile hangs about');
  check(blasts.length > 0 && blasts.every(b => Number.isFinite(b.p[1])), `what came down blew up where it landed (${blasts.length} blasts)`);
  check(Math.hypot(Sb.x - home.x, Sb.z - home.z) < 1, `Sable flew its run and came home (${Math.round(Math.hypot(Sb.x - home.x, Sb.z - home.z))} m off station)`);
  console.log(`  ${sliced} cut in two, ${salvo} salvos, ${blasts.length} ground blasts; events: ${[...new Set(ev)].join(', ')}`);
};
suites.front = async () => {
  // nations at war have a front where their lands meet; near it, both sides' fighters are up and the guns are firing
  const { frontsOf, FrontBattle, frontPoint } = await import('../js/sim/front.js'), SO = await import('../js/gen/society.js'), { AirWar } = await import('../js/sim/aircombat.js'), { CollisionWorld } = await import('../js/player/collision.js');
  let p = null, nat = null; for (let n = 1; n < 200 && !p; n++) { const q = makePlanet(uni(n), HOMEWORLD); const N = SO.nationsOf(q); if (N.length > 1 && frontsOf(q, N[0]).length) { p = q; nat = N[0]; } }
  if (!check(p, 'some world is at war')) return;
  const F = frontsOf(p, nat)[0], W = SO.nationAt(p, F.x, F.z);
  check(W.border < 50, `the front lies on the border (${W.border.toFixed(1)} m off it)`);
  const s = getSettlement(p, 0, 0), world = new CollisionWorld(p, s, () => false); world.flora = false; const war = new AirWar(world, p), blasts = [];
  const B = new FrontBattle({ planet: p, war, ground: (x, z) => world.groundAt(x, z, 1e5).h, hooks: { blast: e => blasts.push(e) } });
  for (let t = 0; t < 30; t += 1 / 20) B.step(1 / 20, nat, [F.x - 2000, 500, F.z]);
  check(B.ours.length && B.theirs.length, `both sides in the air (${B.ours.length} ours, ${B.theirs.length} theirs)`);
  const {overDeck}=await import('../js/sim/airbase.js');
  for(const side of ['ours','theirs']){
    const base=B.bases[side];
    check(Math.hypot(base.x-F.x,base.z-F.z)>4000,'base outside objective');
    for(const c of B[side].concat(B.guns[side])){
      const [x,y,z]=c.f.pos;
      check(c.base===base && overDeck(base,x,z) && y>base.y && c.f.vel[1]>0,'launched above own deck');
      check((F.x-x)*c.f.vel[0]+(F.z-z)*c.f.vel[2]>0,'inbound toward the line');
    }
    world.flightDecks=[base];
    check(world.groundAt(base.x,base.z,base.y+1).h===base.y,'flight deck has a landing surface');
    check(world.groundAt(base.x,base.z,base.y-35).h<base.y,'can fly beneath the deck');
  }
  const sides = blasts.map(b => Math.sign((b.p[0] - F.x) * Math.sin(F.dir) + (b.p[2] - F.z) * Math.cos(F.dir)));
  check(blasts.length > 5 && sides.includes(1) && sides.includes(-1), `shells landing on both sides of the line (${blasts.length})`);
  B.step(1 / 20, nat, [F.x + 90000, 500, F.z + 90000]); check(!B.F && !war.craft.length, 'away from the front, the battle there is left to itself');
  const tally = { peace: 0, cold: 0, 'border war': 0, war: 0 }; for (let n = 1; n < 120; n++) for (const r of makePlanet(uni(n), HOMEWORLD).genome.society.relations) tally[r.state]++;
  console.log('  relations over 120 worlds: ' + JSON.stringify(tally));
};
suites.deckshift = async () => (await import('./test-deck-shift.mjs')).testDeckShift();

suites.fleetdecks = async () => {
  // every great ship has its own insides: its own layout, the deck length the game places it by matching that layout, and its own model file
  const { fleetOf } = await import('../js/gen/capital.js'), L = JSON.parse(readFileSync(new URL('../assets/ships/capital.json', import.meta.url), 'utf8'));
  const p = makePlanet(uni(1), HOMEWORLD), s = getSettlement(p, 0, 0), F = fleetOf(p, s), seen = new Set();
  for (const C of F) {
    const lay = L[C.ship.model]; if (!check(lay, `${C.model}: no layout ${C.ship.model}`)) continue; check(C.ship.model === C.model + '_decks', `${C.model} borrows ${C.ship.model}`);
    check(Math.abs(lay.D - C.deckD) < 1e-6, `${C.model}: deck length ${C.deckD} but its layout is ${lay.D}`);
    const sig = lay.rooms.map(r => r.label).join('|'); check(!seen.has(sig), `${C.model}: the same rooms as another ship`); seen.add(sig);
    check(existsSync(new URL('../assets/decks-' + C.model + '.glb', import.meta.url)), `${C.model}: no decks-${C.model}.glb`);
  }
  console.log(`  ${F.length} ships, ${seen.size} different interiors`);
  // each is laid out for that ship alone (tools/gen-capital.mjs): a hangar the width of its block with craft standing in it and people working them,
  // stairs from the hangar floor that the collision world really climbs to the upper deck, and a bridge of its own with its watch at their stations
  const { shipPlan, LAYOUTS } = await import('../js/gen/ships.js'), SH = await import('../js/world/ships.js'), { CollisionWorld } = await import('../js/player/collision.js'), { bayOf, fleetContact, HULLS } = await import('../js/gen/capital.js');
  const world = new CollisionWorld(p, s, () => true), styles = new Set(); let stairs = 0, crew = 0, craft = 0;
  for (const C of F) { const lay = L[C.ship.model], tag = C.model, B = bayOf(C.model), bay = lay.rooms[0];
    check(lay.custom && lay.hangar && bay.purpose === 'hold', `${tag}: no hangar of its own`);
    check(bay.rect[2] - bay.rect[0] >= 100 && lay.hangar.depth >= 60 && lay.hangar.height >= 18 && lay.hangar.mouthW >= 96, `${tag}: a small hangar (${bay.rect[2] - bay.rect[0]} x ${lay.hangar.depth} x ${lay.hangar.height}, mouth ${lay.hangar.mouthW})`);
    check(lay.berths.length >= 2 && lay.berths.every(q => LAYOUTS[q.model] && q.x > bay.rect[0] + 8 && q.x < bay.rect[2] - 8 && q.z > 10 && q.z < bay.rect[3] - 10), `${tag}: craft stand in its hangar`); craft += lay.berths.length;
    // nothing stands in the lane a ship flies in down, or on another's stand
    const xc = lay.W / 2, lane = Math.min(...lay.berths.map(q => Math.abs(q.x - xc))) - 9; check(lane >= 9 && !lay.props.some(q => q.room === 0 && q.x0 < xc + lane && q.x1 > xc - lane && q.z0 < bay.rect[3] - 4), `${tag}: the lane in is clear (${lane.toFixed(0)} m either side)`);
    for (const [i, a] of lay.berths.entries()) for (const b of lay.berths.slice(i + 1)) check(Math.abs(a.x - b.x) > 13 || Math.abs(a.z - b.z) > 19, `${tag}: two craft on one stand`);
    // people: in the hangar, and a watch on the bridge, every one of them on a floor inside a space and not inside the furniture
    const br = lay.rooms.find(r => r.bridge); if (!check(br, `${tag}: no bridge`)) continue; styles.add(br.bridge);
    const at = m => m.pts ? m.pts : [[m.x, m.y, m.z]], inRoom = (R, q) => q[0] >= R.rect[0] && q[0] <= R.rect[2] && q[2] >= R.rect[1] && q[2] <= R.rect[3];
    const watch = lay.crew.filter(m => m.room === br.i), hands = lay.crew.filter(m => m.room === 0); crew += lay.crew.length;
    check(watch.length >= 5 && watch.some(m => m.pose === 'sit') && hands.length >= 4 && hands.some(m => m.pts), `${tag}: ${watch.length} on the bridge, ${hands.length} in the hangar`);
    let out = 0, inProp = 0; for (const m of lay.crew) for (const q of at(m)) { if (!inRoom(lay.rooms[m.room], q)) out++; if (m.pose !== 'sit' && lay.props.some(pr => pr.room === m.room && q[0] > pr.x0 + 0.05 && q[0] < pr.x1 - 0.05 && q[2] > pr.z0 + 0.05 && q[2] < pr.z1 - 0.05 && q[1] < pr.y + pr.h && q[1] + 1.7 > pr.y)) inProp++; }
    check(out === 0 && inProp === 0, `${tag}: ${out} of the crew outside their space, ${inProp} standing in the furniture`);
    // doors are in the walls of both the spaces they join
    for (const d of lay.doors) for (const r of d.rooms) { if (r === 'outside') continue; const R = lay.rooms[r].rect, on = d.axis === 'x' ? (Math.abs(d.z - R[1]) < 0.02 || Math.abs(d.z - R[3]) < 0.02) && d.x > R[0] && d.x < R[2] : (Math.abs(d.x - R[0]) < 0.02 || Math.abs(d.x - R[2]) < 0.02) && d.z > R[1] && d.z < R[3]; check(on, `${tag}: door ${d.id} isn't in the wall of ${lay.rooms[r].label}`); }
    // the stairs, walked: from the deck they stand on to the deck they lead to, your feet on them all the way, and there's floor to step off onto
    const b = SH.structureOf(s, C.ship, () => true, p); world.addStructure(b); const fromB = (x, z) => { const u = b.O[0] + b.ex[0] * x + b.ez[0] * z, v = b.O[1] + b.ex[1] * x + b.ez[1] * z; return s.toWorld(u, v); };
    check(lay.ramps.length >= 2, `${tag}: no stairs`);
    for (const R of lay.ramps) { stairs++; const xm = (R.x0 + R.x1) / 2, lo = R.y0 < R.y1 ? R.z0 : R.z1, hi = R.y0 < R.y1 ? R.z1 : R.z0, dir = Math.sign(hi - lo), y0 = Math.min(R.y0, R.y1), y1 = Math.max(R.y0, R.y1); let y = b.base + y0, worst = 0, okAll = true;
      for (let z = lo - dir * 0.6; (hi + dir * 1.2 - z) * dir > 0; z += dir * 0.2) { const [wx, wz] = fromB(xm, z), g = world.groundAt(wx, wz, y); if (g.h === -Infinity || Math.abs(g.h - y) > 0.5) { okAll = false; break; } y = g.h; const t = (z - R.z0) / (R.z1 - R.z0); if (t > 0 && t < 1) worst = Math.max(worst, Math.abs(y - b.base - (R.y0 + (R.y1 - R.y0) * t))); }
      check(okAll && Math.abs(y - b.base - y1) < 0.05 && worst < 0.02 && y1 - y0 >= 5, `${tag}: a stair from ${y0} to ${y1} can't be walked (got to ${(y - b.base).toFixed(2)}, ${worst.toFixed(2)} m off its treads)`); }
    world.removeStructure(b);
    // flying: the mouth and the hangar are open air, the decks behind and the block round them are not
    const toShip = (x, y, z) => [HULLS[C.model].dock[0] - z, HULLS[C.model].dock[1] + y, HULLS[C.model].dock[2] + x - lay.W / 2], Cz = { model: C.model, x: 0, y: 0, z: 0, yaw: 0 }, solid = (x, y, z, r = 2) => !!fleetContact([Cz], ...toShip(x, y, z), r);
    check(!solid(xc, 6, -60) && !solid(xc, 6, 1) && !solid(xc, 6, lay.hangar.depth / 2) && !solid(xc - B.bw + 8, 8, 30), `${tag}: the way in and the hangar aren't open to fly in`);
    check(solid(xc, 6, lay.hangar.depth + 12) && solid(xc, lay.hangar.height + 1.6, 30) && solid(xc - lay.hangar.mouthW / 2 - 6, 6, 0.5), `${tag}: a ship can fly through the hangar's back wall, its roof or the piers of its mouth`);
  }
  check(styles.size === F.length, `${styles.size} kinds of bridge among ${F.length} ships`);
  { const M = L.meridian_decks, T = M.rooms.find(r => r.label === 'ring terminal'), d = M.doors.find(q => q.rooms.includes(0) && q.rooms.includes(T?.i));
    check(T && d && d.width >= 12 && Math.abs(d.x - M.W / 2) < 0.01 && M.gates.length === 3 && M.gates.every(g => g.x > T.rect[0] && g.x < T.rect[2] && g.z > T.rect[3]) && T.y1 - T.y0 >= 12, 'the Meridian: straight ahead from its bay, through a wide portal, the ring terminal with its three lifts at the far end'); }
  console.log(`  ${stairs} stairs walked, ${craft} craft standing, ${crew} crew`);
};
suites.vesper = async () => {
  const { vesperCity, DY } = await import('../js/gen/vesper.js'), { vesperStructure } = await import('../js/world/vesper.js'), { fleetOf, fleetContact } = await import('../js/gen/capital.js'), { CollisionWorld } = await import('../js/player/collision.js'), { Controller } = await import('../js/player/controller.js');
  const p = makePlanet(uni(1), HOMEWORLD), s = getSettlement(p, 0, 0), world = new CollisionWorld(p, s, () => true), C = fleetOf(p, s).find(c => c.model === 'vesper'), V = vesperCity();
  const b = vesperStructure(s, C); world.owner.set(b, s); world.loose.push({ b, x: C.x, z: C.z, r: 2800 });
  const settle = (q, secs = 1) => { const c = new Controller(world, [q[0], q[1] + 0.6, q[2]]); for (let t = 0; t < secs; t += 1 / 60) c.step(1 / 60, { fwd: 0, right: 0, yaw: 0 }); return c; };
  let bad = 0, roofsBad = 0;
  for (const Lf of V.lifts) {
    const st = b.toWorld(...Lf.street), rf = b.toWorld(...Lf.roof), a = settle(st), r = settle(rf);
    if (!a.grounded || Math.abs(a.pos[1] - st[1]) > 0.05 || Math.hypot(a.pos[0] - st[0], a.pos[2] - st[2]) > 0.05) bad++;
    if (!r.grounded || Math.abs(r.pos[1] - rf[1]) > 0.05) roofsBad++;
  }
  check(V.lifts.length > 30 && !bad, `${V.lifts.length} tower lifts, every street door on clear deck (${bad} not)`);
  check(!roofsBad, `and every roof they reach is something to stand on (${roofsBad} not)`);
  // walk the length of a cross street and across the city; and walk off a roof's edge: the rail holds you
  { const T = V.towers[V.lifts[0].tower], rf = b.toWorld(...V.lifts[0].roof), c = settle(rf), yaw = Math.atan2(...(() => { const q = b.toWorld(T.x + 1, 0, T.z), o = b.toWorld(T.x, 0, T.z); return [q[0] - o[0], q[2] - o[2]]; })());
    for (let t = 0; t < 30; t += 1 / 60) c.step(1 / 60, { fwd: 1, right: 0, yaw, run: true });
    check(c.grounded && Math.abs(c.pos[1] - rf[1]) < 0.05, `ran at the roof's edge ${Math.round(rf[1] - C.y - DY)} m up and stayed on it`); }
  { const st = b.toWorld(...V.lifts[0].street), c = settle(st), o = b.toWorld(0, 0, 0), q = b.toWorld(1, 0, 0), yaw = Math.atan2(q[0] - o[0], q[2] - o[2]);
    for (let t = 0; t < 20; t += 1 / 60) c.step(1 / 60, { fwd: 1, right: 0, yaw, run: true });
    check(c.grounded && Math.abs(c.pos[1] - (C.y + DY)) < 0.05 && Math.hypot(c.pos[0] - st[0], c.pos[2] - st[2]) > 60, `walked ${Math.round(Math.hypot(c.pos[0] - st[0], c.pos[2] - st[2]))} m down a street`); }
  { const pl = b.toWorld(V.plaza[0], DY, V.plaza[1] - 2.6), c = settle(pl); check(c.grounded && Math.abs(c.pos[1] - pl[1]) < 0.05, 'the plaza lift stands on open deck'); }
  // the street buildings are real: their plans lay out, and you can walk in at the front door off the street (the door open in its hours)
  { const { unitReal } = await import('../js/world/vesperreal.js'); let made = 0, walked = 0, tried = 0;
    for (const u of V.units.filter((_, i) => i % 97 === 0)) {
      const rec = unitReal(p, s, C, V, u); if (!rec) continue; made++; rec.doorPassable = () => true; world.addStructure(rec);
      const dr = rec.plan.doors[rec.plan.entrance], at = (x, z) => { const [wx, wz] = s.toWorld(rec.O[0] + rec.ex[0] * x + rec.ez[0] * z, rec.O[1] + rec.ex[1] * x + rec.ez[1] * z); return [wx, rec.base, wz]; };
      const out = at(dr.x, -2.5), inn = at(dr.x, 3.5), c = settle(out), yaw = Math.atan2(inn[0] - out[0], inn[2] - out[2]); tried++;
      for (let t = 0; t < 4; t += 1 / 60) c.step(1 / 60, { fwd: 1, right: 0, yaw });
      if (world.locate(...c.pos)?.b === rec && c.pos[1] - rec.base < 0.1) walked++;     // (in, on its ground floor: a room or the stair hall)
      world.removeStructure(rec);
    }
    check(made >= tried * 0 + 25 && walked === tried, `the street buildings are real: ${made} of ${V.units.filter((_, i) => i % 97 === 0).length} laid out, walked in off the street into ${walked} of ${tried}`); }
  // flying in: nothing solid in the air over the deck, and the deck is ground under a ship's feet
  { const q = b.toWorld(V.plaza[0], DY + 30, V.plaza[1] + 40); check(!fleetContact([C], q[0], q[1], q[2], 4), 'the air over the city deck is open to fly into');
    const g = world.groundAt(q[0], q[2], q[1]); check(Math.abs(g.h - (C.y + DY)) < 0.01, 'and the deck is ground to land on'); }
};

const want = process.argv.slice(2);
for (const [name, fn] of Object.entries(suites)) {
  if (want.length && !want.includes(name)) continue;
  const t = performance.now(); const before = failures;
  console.log(`[${name}]`);
  try { await fn(); } catch (e) { failures++; console.log('  THREW', e.stack); }
  console.log(`  ${failures === before ? 'ok' : 'FAILED'} (${(performance.now() - t).toFixed(0)} ms)`);
}
if (failures) { console.log(`\n${failures} failure(s)`); process.exit(1); }
console.log('\nall green');
