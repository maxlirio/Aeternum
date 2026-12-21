// With Playwright and Chrome installed, run against a local tools/serve.py.
// Use a fresh browser context and a dedicated slot, never a personal save.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL('/?seed=00c0ffee00b0a7e5&hour=10&still&slot=roadCase', process.argv[2] || 'http://127.0.0.1:8517');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.setDefaultTimeout(120000);
  const click = s => page.locator(s).first().click();
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  // Stage a damaged truck opposite our lane and a fallen bike on the sidewalk.
  await click('.arm [data-k=life]:enabled');
  await page.waitForFunction(()=>window.ORBIS?.ready&&!document.querySelector('.arm'));
  await page.evaluate(async()=>{
    const {s,ctrl,cam,trafficGone,crashRec,wrecks,planet}=ORBIS;
    const {TYPES}=await import('/js/gen/vehicles.js'),{streetFrame}=await import('/js/gen/street-frame.js');
    const {surfaceHeight}=await import('/js/gen/surface.js');
    const road=s.roads.filter(r=>r.w>=8).sort((a,b)=>streetFrame(b).length-streetFrame(a).length)[0];
    const f=streetFrame(road);
    const at=(a,b)=>{const [x,z]=s.toWorld(...f.at(f.length*.52+a,b));return [x,surfaceHeight(planet,x,z),z]};
    const yaw=(a,b)=>Math.atan2(b[0]-a[0],b[2]-a[2]);
    const facing=yaw(at(0,0),at(5,0));
    function drop(id,kind,pos,heading) {
      const T=Object.values(TYPES).find(o=>o.kind===kind);
      const D=crashRec(id,{type:T.id,colour:1,pos,facing:heading},T);
      wrecks.hit(D,8,[T.L/2,T.H*.6,0],[-1,0,0]);
      return D;
    }
    const id='tr:simulator';
    const truck=drop(id,'truck',at(0,-1.8),facing+Math.PI);
    trafficGone.add(id);
    const bike=drop('bike:simulator','bike',at(1,5.25),facing);
    bike.roll=Math.PI/2;bike.dead=true;bike.falling=true;bike.pos[1]+=3;
    ctrl.mode='walk';ctrl.pos=at(-6,1.3);ctrl.pos[1]+=.05;ctrl.vel=[0,0,0];cam.pitch=.2;
    cam.yaw=ctrl.facing=yaw(ctrl.pos,truck.pos);
    window.roadTest={at,truck,bike,facing,id};
  });
  await page.waitForFunction(()=>ORBIS.crowd.cast.assigned.has('tr:simulator:driver') &&
    roadTest.bike.settled && ORBIS.wreckView.items.get(roadTest.bike.id)?.bottomVer===roadTest.bike.ver,null,{timeout:30000});
  const verify=await page.evaluate(async()=>{
    const T=await import('three');
    const {bike,truck,id}=roadTest;
    const g=ORBIS,w=g.wreckView.items.get(bike.id),drv=g.crowd.cast.assigned.get(id+':driver');
    const box=w?new T.Box3().setFromObject(w.obj,true):null;
    return {wardrobe:drv?.outfit,
      bike:bike.pos,truck:truck.pos,ctrl:g.ctrl.pos,roll:bike.roll,lowest:box?g.fromRender(0,box.min.y,0)[1]:null,
      ground:g.world.groundAt(bike.pos[0],bike.pos[2],bike.pos[1],false,false).h};
  });
  await page.evaluate(async()=>{
    const {Ride}=await import('/js/player/ride.js');
    const g=ORBIS,{at,bike,facing}=roadTest;
    const v={id:'bike:road',type:bike.type,colour:2,pos:at(-24,2.45),facing};
    const ride=new Ride(g.world,g.planet,v);
    g.setRideForTest(ride);g.ctrl.pos=ride.pos.slice();
    g.cam.yaw=facing;g.cam.pitch=.22;g.cam.dist=6;
  });
  await page.waitForFunction(()=>{
    const g=ORBIS, r=g.getRide();
    if(!r || !g.vehView.wash.mesh.count)return false;
    const [x,y,z]=g.toRender(...r.pos);
    const wash=g.vehView.wash,m=wash.mesh;
    if(!wash.surface(x,y,z))return false;
    let pools=0;
    for(let i=0;i<m.count;i++){
      if(m.instanceColor.array[3*i+2]<.5)continue;
      const a=m.instanceMatrix.array;
      if(Math.hypot(a[i*16+12]-x,a[i*16+14]-z)<2.6)pools++;
    }
    return pools>=4;
  });
  const glow=await page.evaluate(()=>{
    const g=ORBIS,w=g.vehView.wash,m=w.mesh,r=g.getRide(),arr=m.instanceMatrix.array,eye=g.toRender(...r.pos);
    let result=[];
    for(let i=0;i<m.count;i++){
      if(m.instanceColor.array[3*i+2]<.5)continue;
      const [x,y,z]=arr.slice(i*16+12,i*16+15);
      if(Math.hypot(x-eye[0],z-eye[2])<2.6)result.push(y-(w.surface(x,eye[1],z)?.h??eye[1]));
    }
    return result;
  });
  assert(verify.wardrobe);
  assert(Math.abs(verify.ground-verify.lowest)<.03,JSON.stringify(verify));
  assert(glow.length>=4 && glow.every(n=>n>.02 && n<.12),JSON.stringify(glow));
  // Measure travel along the street instead of relying on frame timing.
  await page.keyboard.down('w');
  await page.waitForFunction(()=>{
    const r=ORBIS.getRide(),{truck,facing}=roadTest;
    return !r || (r.pos[0]-truck.pos[0])*Math.sin(facing)+(r.pos[2]-truck.pos[2])*Math.cos(facing)>10;
  },null,{timeout:15000});
  await page.keyboard.up('w');
  const pass=await page.evaluate(()=>{
    const {truck}=roadTest;
    const ride=ORBIS.getRide(), hit=ORBIS.wrecks.get('bike:road');
    return {speed:ride?.speed,hits:hit?.hits.length,truckHits:truck.hits.length,hp:ORBIS.store.player.hp};
  });
  assert(pass.speed>0 && pass.hits===0 && pass.truckHits===1 && pass.hp===100,JSON.stringify(pass));
  assert.deepEqual(errors,[]);
  console.log('Road check passed: dressed driver, grounded wreck, lift clearance, clean pass.',glow,pass);
} finally {
  await browser.close();
}
