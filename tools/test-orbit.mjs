import assert from 'node:assert/strict';
import { seedFromString } from '../js/core/hash.js';
import { HOMEWORLD } from '../js/core/address.js';
import { makePlanet } from '../js/gen/planet.js';
import { getSettlement } from '../js/gen/settlement.js';
import { getPopulation } from '../js/gen/population.js';
import { assemblies, dayPlan } from '../js/gen/schedule.js';
import { orbitalNetwork, accept, endorse, councilState, quote, transact, streetInterest, cutFor } from '../js/gen/orbit.js';
import { women, men, genderOf } from '../js/gen/resident-style.js';
import { parkedVehicles, typeOf } from '../js/gen/vehicles.js';
import { marketOf, priceAt, manifest } from '../js/gen/trade.js';
import { distanceTo, berth, routeTo } from '../js/game/port-call.js';

let meetings=0,routes=0;
const worlds=new Set();
for(let i=0;i<12;i++){
  const planet=makePlanet(seedFromString('orbital-test-'+i), HOMEWORLD);
  planet.onlyHomeRiver=true;
  const town=getSettlement(planet,0,0);
  const net=orbitalNetwork(planet,town,planet.seaLevel);
  assert.deepEqual(net,orbitalNetwork(planet,town,planet.seaLevel));
  worlds.add(net.ports[0].name);
  const pop=getPopulation(planet,town);
  const rally=assemblies(pop,4);
  const cars=parkedVehicles(planet,town);
  for(const seat of rally.values()){
    for(const car of cars){
      const dx=seat.pos[0]-car.pos[0], dz=seat.pos[2]-car.pos[2];
      const si=Math.sin(car.facing),co=Math.cos(car.facing), type=typeOf(car);
      assert(Math.abs(si*dx+co*dz)>type.L/2+.45 || Math.abs(co*dx-si*dz)>type.W/2+.45,'blocked meeting');
    }
  }
  for(const rule of ['union','state','cartel']){
    for(const row of marketOf(planet,town,3,rule)){
      const [buy,sell]=priceAt(planet,town,row.good,3,rule);
      assert.deepEqual([row.buy,row.sell],[buy,sell]);
      assert(buy>sell);
      if(row.made && rule==='union')assert(buy<priceAt(planet,town,row.good,3)[0]);
    }
  }
  for(const p of pop.people){
    const b=streetInterest(net.c,pop,p);
    if(b)assert((genderOf(p)==='woman'?women:men).includes(cutFor(p,b)));
    if(rally.has(p.id) && dayPlan(pop,p,4).segs.some(s=>s.place?.activity===rally.get(p.id).activity))meetings++;
  }
  for(const port of net.ports){
    const s=councilState(net,3), goods={};
    const src=net.ports.find(q=>q.stock===port.needs);
    assert.notEqual(src.id,port.id);
    for(const g of net.goods){
      const rate=quote(port,g,3,s);
      assert(rate.buy>=rate.sell && rate.sell>0);
    }
    assert(endorse(s,port.side));
    assert(!endorse(s,src.side));
    assert(accept(s,port.side,3));
    assert(!accept(s,src.side,3));
    const trade=(q,a,credits=3000)=>transact(net,q,3,s,goods,1,credits,a,port.needs);
    assert.equal(trade(port,'deliver'),null);
    assert.equal(trade(src,'buy',0),null);
    const cost=-trade(src,'buy');
    assert(cost>0);
    assert.equal(trade(src,'buy'),null);
    assert.equal(trade(src,'deliver'),null);
    assert.equal(councilState(net,6,JSON.parse(JSON.stringify(s))).job,null);
    assert(trade(port,'deliver')>cost);
    assert.deepEqual(goods,{});
    assert.equal(trade(port,'deliver'),null);
    assert(!accept(s,port.side,3));
    assert.equal(s.standing[port.side],1);
    const next=councilState(net,6,JSON.parse(JSON.stringify(s)));
    assert.equal(next.policy,port.side);
    assert.equal(next.standing[port.side],1);
    assert(accept(next,port.side,6));
    for(const from of net.ports){
      if(from===port)continue;
      const r=routeTo(berth(from),port);
      assert.deepEqual(r.at(0),berth(from));
      assert(distanceTo(port,r.at(r.seconds))<1000);
      for(let j=0;j<=300;j++){
        const v=r.at(r.seconds*j/300);
        assert(v.every(Number.isFinite));
        assert(net.ports.every(p=>distanceTo(p,v)>560),'route hits a station');
      }
      routes++;
    }
  }
}
assert(meetings>0 && worlds.size>4);
assert.deepEqual(manifest({fruit:2,fake:3,ore:-2,water:9},4),{fruit:2,water:2});
assert.deepEqual(manifest({},3),{});
console.log(worlds.size+' worlds, '+routes+' routes, '+meetings+' scheduled attendees. Cargo, clothing, influence, contracts and rollover passed.');
