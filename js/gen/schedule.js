// Daily lives. A person's day is a pure function of (person, day number): a list of
// segments, each either AT an anchor (sleeping, working, eating, browsing) or MOVING
// along a route. So where anyone is at any time is a closed-form lookup:
//   whereAt(pop, person, t)  →  position, facing, pose, building, floor
// The same function serves distant people (never rendered), nearby people (rendered
// every frame), offline time and witnesses — no per-person state is ever stored.
import { Rng } from '../core/prng.js';
import { derive, hashStr } from '../core/hash.js';
import { buildingPlan } from './building.js';
import { tripPoints } from './paths.js';
import { parkedVehicles, typeOf } from './vehicles.js';
import { interests, streetInterest } from './orbit.js';
import { townSociety } from './society.js';
import { pavement } from './street-frame.js';
import { buildingToWorld } from './place.js';

import { metroFor, ticket, stationPath, trainAt } from './metro.js';
import { bedside, fridgePlace, breakFor } from './routine.js';

const WALK = 1.3;                                 // m/s

export function dayIndex(planet, t, offset = 0) { return Math.floor((t + offset) / planet.dayLength + 0.3); }
export function dayStart(planet, D, offset = 0) { return (D - 0.3) * planet.dayLength - offset; }

// ---- places
function anchorPlace(pop, bKey, ai, slot = 0) {
  const b = pop.buildingByKey.get(bKey), plan = buildingPlan(pop.planet, pop.s, b), a = plan.anchors[ai];
  let x = a.x, z = a.z;
  if (slot) { x += Math.cos(a.facing) * 0.38 * slot; z -= Math.sin(a.facing) * 0.38 * slot; } // second sleeper beside the first
  return { b, plan, anchor: a, spot: { k: a.k, room: a.room, x, z }, y: a.y, facing: a.facing, pose: a.pose };
}
const homeAnchors = (pop, p, kinds) => {
  const unit = pop.unitByKey.get(p.home);
  return unit.anchors.filter(({ a }) => kinds.includes(a.kind) || kinds.includes(a.purpose));
};

// ---- day plan
const calendars = new WeakMap();
// Friends who have the same day off walk to opposite ends of a shop window.
// Reserve each frontage only once, with a staggered break by neighbourhood.
const breaks = new WeakMap();
function meetups(pop, day) {
  if (breaks.get(pop)?.day === day) return breaks.get(pop).places;
  const places = new Map(), order = new Rng(derive(pop.s.seed, 'neighbours', [day]));
  const people = pop.people.filter(p => p.age >= 18 && (!p.job || p.offDays.includes(day%7)))
    .map(p => [p, order.range(0,1) + p.social*.5]).sort((a,b) => b[1]-a[1]);
  const shops = pop.s.buildings.filter(b => b.type === 'store' && b.w >= 10 && b.hours[0] <= 12 && b.hours[1] >= 14)
    .sort((a,b) => Math.hypot(...a.O)-Math.hypot(...b.O));
  for (let i=0; i<Math.min(shops.length,Math.floor(people.length*.33),18); i++) {
    const shop=shops[i];
    const hour = i%5===3 ? Math.max(shop.hours[0],9.6) :
      i%5===4 ? Math.min(shop.hours[1]-1.6,15.35) : 11.72;
    const start=hour+order.range(0,.6), end=start+order.range(.52,.96);
    for (const side of [-1,1]) {
      const p=people[2*i+(side===1?1:0)][0], mate=people[2*i+(side===1?0:1)][0];
      const street=shop.O.map((v,j) => v+shop.ex[j]*(shop.w*.21+.86*side)-shop.ez[j]*1.48);
      const [x,z]=pop.s.toWorld(...street);
      const face=worldFacing(pop.s,shop,-side*1.68);
      places.set(p.id,{ start,end, place:{ street,road:shop.road,pos:[x,pop.s.h+.05,z],facing:face,pose:'stand',friend:mate.id,side } });
    }
  }
  breaks.set(pop,{ day,places });
  return places;
}
// Evening caucuses use the same path planner, witnesses and clock as work.
// Reserve a stretch of pavement by each host building. Seats rotate so the
// same six delegates do not monopolise the meeting every night.
const meetings=new WeakMap();
export function assemblies(pop,day) {
  const last=meetings.get(pop);
  if(last?.day===day)return last.places;
  const places=new Map(),s=pop.s,nation=townSociety(pop.planet,s)?.nation;
  if(!nation)return places;
  const c=interests(pop.planet,nation),bySide={state:[],cartel:[],union:[]};
  for(const p of pop.people){
    const badge=streetInterest(c,pop,p);
    if(!badge || pop.gangOf?.(p.id) || pop.jobById.get(p.job)?.security)continue;
    bySide[badge.side].push(p);
  }
  const used=new Set(), parked=parkedVehicles(pop.planet,s);
  const rng=new Rng(derive(s.seed,'assemblies',[day]));
  for(const [side,tag,activity] of [['state','office','hearing petitions'],['union','workshop','at a union meeting'],['cartel','store','meeting a fixer']]){
    const people=rng.shuffle(bySide[side]).slice(0,side==='cartel'?3:5);
    if(people.length<2)continue;
    const sites=s.buildings.filter(b=>b.w>10 && b.road>=0 && !used.has(b.key) && ['store','office','workshop','hangar'].includes(b.type));
    const candidates=rng.shuffle(sites).sort((a,b)=>Number(b.type===tag)-Number(a.type===tag));
    // Keep the entrance and the loading lane free, including long vans
    // which often occupy one whole side of a workshop.
    for(const b of candidates){
      const plan=buildingPlan(pop.planet,s,b), door=plan.doors[plan.entrance];
      const lane=[.24,.76].find(f=>{
        if(Math.abs(b.w*f-door.x)<door.width*.5+1.86)return false;
        const [x,,z]=buildingToWorld(s,b,b.w*f,0,-1.82);
        return parked.every(v=>{
          const T=typeOf(v), dx=v.pos[0]-x,dz=v.pos[2]-z,si=Math.sin(v.facing),co=Math.cos(v.facing);
          return Math.abs(si*dx+co*dz)>T.L*.5+1.83 || Math.abs(co*dx-si*dz)>T.W*.5+1.83;
        });
      });
      if(!lane)continue;
      used.add(b.key);
      people.forEach((p,i)=>{
        const a=(i+.23)*2*Math.PI/people.length;
        const street=b.O.map((v,j)=>v+b.ex[j]*(b.w*lane+1.22*Math.sin(a))-b.ez[j]*(1.82+.83*Math.cos(a)));
        const [x,z]=s.toWorld(...street);
        const facing=worldFacing(s,b,Math.atan2(-1.22*Math.sin(a),.83*Math.cos(a)));
        places.set(p.id,{street,road:b.road,pos:[x,s.h+.05,z],pose:'stand',facing,activity,side,seat:i,task:'caucus'});
      });
      break;
    }
  }
  meetings.set(pop,{day,places});
  return places;
}

export function dayPlan(pop, p, D) {
  let days = calendars.get(pop);
  if (!days) calendars.set(pop, days = new Map());
  const key = (pop.planet.frontier || 0) + '|' + D;
  let day = days.get(key);
  if (!day) {
    if (days.size >= 4) days.delete(days.keys().next().value);
    day = { plans: new Map(), bookings: new Map(), next: 0 };
    days.set(key, day);
  }
  const cached = day.plans.get(p.id);
  if (cached && cached.rev === p.rev) return cached;
  function schedule(person) {
    const plan = buildDay(pop, person, D, day.bookings);
    plan.rev = person.rev;
    day.plans.set(person.id, plan);
    return plan;
  }
  // Allocate carriage spaces in stable census order even if a distant
  // witness is queried first. Warm the ordinary daily cache as we go.
  if (p.job && metroFor(pop.planet, pop.s)) {
    while (day.next < pop.people.length) {
      const person = pop.people[day.next++];
      if (person.id === p.id) break;
      if (person.job && !day.plans.has(person.id)) schedule(person);
    }
  }
  return schedule(p);
}

function buildDay(pop, p, D, bookings) {
  const { planet } = pop;
  const rng = new Rng(derive(p.seed, 'day', [D]));
  const T0 = dayStart(planet, D, pop.s.dayOffset), T1 = dayStart(planet, D + 1, pop.s.dayOffset);
  const HR = planet.dayLength / 24;
  const at = h => T0 + h * HR;
  const segs = [];
  const bed = anchorPlace(pop, p.homeB, p.bed.anchor, p.bed.slot);
  let here = bed, t = T0;
  const stay = (place, until, activity) => { if (until > t) { segs.push({ type: 'at', t0: t, t1: until, place, activity }); t = until; } };
  const speed=WALK*(.9+.2*p.social);
  const walk=(route,activity,place,extra={})=>{
    const duration=route.length/speed;
    segs.push({type:'move',t0:t,t1:t+duration,route,to:place,activity,...extra});t+=duration;
  };
  const go = (place, activity, travel=false) => {
    const pts = tripPoints(planet, pop.s, here, place);
    if (!pts || pts.length < 2) return false;
    const route=polyline(pts);
    const line=travel && route.length>124 && metroFor(planet,pop.s);
    if(line){
      const [a,b]=line.stops;
      const distance=(u,v)=>Math.hypot(u[0]-v[0],u[2]-v[2]);
      const start=pts[0],end=pts.at(-1);
      const from=Number(distance(start,b.pos)<distance(start,a.pos));
      const origin=line.stops[from],dest=line.stops[1-from];
      if(distance(start,origin.pos)+distance(end,dest.pos)<route.length-60){
        const first=tripPoints(planet,pop.s,here,origin),last=tripPoints(planet,pop.s,dest,place);
        if(first?.length>1&&last?.length>1){
          const entry=polyline(first),exit=polyline(last);
          const pass=ticket(line,p,from,t+entry.length/speed+24,bookings);
          if (!pass) { walk(route,activity,place); here=place; return true; }
          const up=stationPath(line,from,pass.slot),down=stationPath(line,1-from,pass.slot);
          const climb=polyline(up.path),descend=polyline(down.path.slice().reverse());
          const ready=t+(entry.length+climb.length)/speed;
          const leave=pass.depart-7.6+(pass.slot>=2?1.23:0), finish=pass.arrive+8+(descend.length+exit.length)/speed;
          if(ready<=leave && finish<t+route.length/speed && finish<T1){
            if (!bookings.has(pass.depart)) bookings.set(pass.depart, new Map());
            bookings.get(pass.depart).set(pass.slot, p.id);
            walk(entry,'walking to the metro',origin);
            walk(climb,'climbing to the platform',origin,{fixed:true});
            stay({pos:up.path.at(-1),pose:'stand',facing:line.yaw-Math.PI/2},leave,'waiting for the metro');
            walk(polyline([up.path.at(-1),...up.inside]),'boarding the metro',origin,{fixed:true});
            segs.push({type:'metro',t0:t,t1:pass.arrive+1.6,pass,seat:up.seat,activity:'riding the metro'});
            t=pass.arrive+1.6;
            walk(polyline([...down.inside].reverse().concat([down.path.at(-1)])),'leaving the metro',dest,{fixed:true});
            walk(descend,'leaving the station',dest,{fixed:true});
            walk(exit,activity,place);here=place;return true;
          }
        }
      }
    }
    walk(route,activity,place,{carrying:activity==='bringing coffee',meal:here.task==='fridge'&&activity==='breakfast'});
    here=place;
    return true;
  };
  const homeSpot = (kinds) => { const c = homeAnchors(pop, p, kinds); if (!c.length) return null; const { i } = rng.pick(c); return anchorPlace(pop, p.homeB, i); };
  const errand = () => {
    const stores = pop.s.buildings.filter(b => b.type === 'store');
    if (!stores.length) return false;
    const home = pop.buildingByKey.get(p.homeB);
    const near = stores.map(b => [b, Math.hypot(b.O[0] - home.O[0], b.O[1] - home.O[1])]).sort((a, c) => a[1] - c[1]).slice(0, 4);
    const store = rng.pick(near)[0], plan = buildingPlan(planet, pop.s, store);
    const spots = plan.anchors.map((a, i) => ({ a, i })).filter(({ a }) => a.purpose === 'shopfloor' && (a.kind === 'browse' || a.kind === 'stand'));
    if (!spots.length) return false;
    const h = (t - T0) / HR, [o, c] = store.hours;
    if (h < o + 0.2 || h > c - 1.2) return false;
    if (!go(anchorPlace(pop, store.key, rng.pick(spots).i), 'shopping')) return false;
    stay(here, t + rng.range(0.25, 0.7) * HR, 'shopping');
    return true;
  };
  const stroll = () => {
    const home = pop.buildingByKey.get(p.homeB);
    const node = rng.pick(pop.s.nodes.filter((n, k) => pop.s.roads.some(r => r.na === k || r.nb === k) && Math.hypot(n.u - home.O[0], n.v - home.O[1]) < 260 && Math.hypot(n.u - home.O[0], n.v - home.O[1]) > 40));
    if (!node) return;
    const road = pop.s.roads.findIndex(r => r.na === pop.s.nodes.indexOf(node) || r.nb === pop.s.nodes.indexOf(node));
    const r = pop.s.roads[road], off = r.w / 2 + 1.6;
    const uv = r.skew ? pavement(r,node,off) : r.a[1] === r.b[1] ? [node.u, node.v + off] : [node.u + off, node.v];
    const [x, z] = pop.s.toWorld(uv[0], uv[1]);
    // walk further afield: a junction within a few blocks
    go({ street: uv, road, y: pop.s.h, pos: [x, pop.s.h + 0.05, z], facing: rng.range(0, 6.28), pose: 'stand' }, 'out for a walk');
    stay(here, t + rng.range(0.08, 0.35) * HR, 'out for a walk');
  };

  const beat = () => { // patrol stop: any junction in town
    const node = rng.pick(pop.s.nodes), ni = pop.s.nodes.indexOf(node);
    const road = pop.s.roads.findIndex(r => r.na === ni || r.nb === ni);
    if (road < 0) return;
    const r = pop.s.roads[road], off = r.w / 2 + 1.4, uv = r.skew ? pavement(r,node,-off) : r.a[1] === r.b[1] ? [node.u, node.v - off] : [node.u - off, node.v];
    const [x, z] = pop.s.toWorld(uv[0], uv[1]);
    if (go({ street: uv, road, pos: [x, pop.s.h + 0.05, z], facing: rng.range(0, 6.28), pose: 'stand' }, 'on patrol')) stay(here, t + rng.range(0.05, 0.15) * HR, 'on patrol');
  };
  const job = p.job ? pop.jobById.get(p.job) : null;
  const working = job && !p.offDays.includes(D % 7);
  const child = p.age < 16, old = p.age >= 67, infant = p.age < 5;
  const wake = (child ? 7.2 : old ? 6.8 : working ? Math.max(4.5, job.hours[0] - 1.6) : 7.6) + p.wakeBias * 0.5 + rng.range(-0.3, 0.3);
  const sleep = (child ? 20.5 : old ? 21.6 : 22.6) + p.wakeBias * 0.4 + rng.range(-0.4, 0.5);

  const daily = planet.frontier && p.age>=18;
  const exit = daily && bedside(bed,p.bed.slot);
  if (exit) {
    bed.task='bed'; bed.exit=exit;
    bed.shift=bed.anchor.slots>1 ? (p.bed.slot ? .33 : -.33) : 0;
    bed.spot.x=exit.x; bed.spot.z=exit.z;
  }
  stay(bed, at(wake), 'sleeping');
  const fridge=daily && fridgePlace(pop,p);
  if(fridge && go(fridge,'going to the kitchen')) stay(here,t+7.8,'getting breakfast');
  const breakfast = homeSpot(['kitchen', 'livingkitchen']) || homeSpot(['sit']);
  if (breakfast && go(breakfast, 'breakfast')) stay(breakfast, t + rng.range(0.3, 0.6) * HR, 'breakfast');
  if (working) {
    const workPlace = anchorPlace(pop, job.b, job.anchor);
    const lounge = homeSpot(['sit', 'living']);
    const stagger = daily && !job.security ? hashStr(D, p.id) % 91 : 0;
    const leaveBy = at(job.hours[0]) - 0.35 * HR - stagger;
    if (lounge && t < leaveBy - 0.3 * HR && go(lounge, 'at home')) stay(lounge, Math.max(t, leaveBy - 0.05 * HR), 'at home');
    if(daily && !job.security) {
      const prop=workPlace.plan.props[workPlace.anchor.prop];
      workPlace.task=prop?.kind==='chair'?'typing':prop?.kind==='machine'||prop?.kind==='bench'?'assembly':'counter';
      // Allow time for the walk, stairs and a possible missed train.
      if(t<leaveBy)stay({...here, task:null},leaveBy,'at home');
    }
    if (go(workPlace, 'commuting',daily)) {
      if (job.patrol) { // officers alternate desk time with walking a beat through town
        const end = at(job.hours[1]);
        while (t < end - 0.6 * HR) {
          stay(workPlace, Math.min(end, t + rng.range(0.4, 0.9) * HR), 'on duty');
          for (let k = 0; k < 3 && t < end - 0.4 * HR; k++) beat();
          if (here !== workPlace && !go(workPlace, 'on patrol')) break;      // (always walks back to the station: never just reappears at the desk)
        }
        if (here !== workPlace) go(workPlace, 'on patrol');
        if (here === workPlace) stay(workPlace, Math.max(t, end), 'on duty');
      } else {
        const pause=daily&&!job.security&&breakFor(pop,p,D);
        if(pause && t<at(pause.hour)){
          stay(here,at(pause.hour)+pause.delay,'working');
          if(go(pause.counter,'going for coffee')){
            stay(here,t+6.6,'getting coffee');
            if(go(pause.talk,'bringing coffee'))stay(here,at(pause.hour+.17),'on a coffee break');
            go(workPlace,'returning to work');
          }
        }
        stay(here, Math.max(t, at(job.hours[1]) + stagger*.67), 'working');
      }
    }
    if (daily && here===workPlace) {
      const home=lounge || homeSpot(['stand']);
      if(home)go(home,'commuting home',true);
    }
    if (rng.chance(0.35)) errand();
    // free afternoon/evening before dinner
    for (let i = 0; i < 4 && t < at(17.6); i++) {
      if (rng.chance(0.35 + 0.3 * p.social)) stroll();
      const spot = homeSpot(['sit', 'living', 'stand']);
      if (spot && go(spot, 'at home')) stay(spot, Math.min(at(18), t + rng.range(0.5, 1.5) * HR), 'at home');
    }
  } else {
    const meet = !child && planet.frontier && meetups(pop,D).get(p.id);
    if (meet && t < at(meet.start)) {
      const spot = homeSpot(['living','sit','stand']);
      if (spot) go(spot,'at home');
      stay(here,Math.max(t,at(meet.start)-220),'at home');
      if (go(meet.place,'meeting a friend')) stay(here,at(meet.end),meet.start>11.5 && meet.start<13 ? 'on a lunch break' : 'taking a break');
    }
    const n = child ? 0 : rng.int(0, 2);
    for (let i = 0; i < 6 && t < at(17); i++) {
      const spot = homeSpot(['sit', 'stand', 'browse']);
      if (spot && go(spot, 'at home')) stay(spot, t + rng.range(0.6, 2.2) * HR, 'at home');
      if (infant) continue;                       // small children stay home
      if (i < n && rng.chance(0.7)) errand();
      else if (rng.chance((child ? 0.35 : 0.3) + 0.25 * p.social)) stroll();
    }
  }
  if (!child && !infant && t < at(19.5) && rng.chance(0.25 + 0.35 * p.social)) stroll();     // evening walk
  const dinner = homeSpot(['kitchen', 'livingkitchen']) || homeSpot(['sit']);
  if (dinner && t < at(18.2 + rng.range(-0.4, 0.8))) { if (go(dinner, 'dinner')) stay(dinner, Math.max(t, at(18.3 + rng.range(-0.3, 0.6))), 'cooking'); }
  if (dinner && t < at(sleep) - 0.8 * HR && go(dinner, 'dinner')) stay(dinner, Math.min(at(sleep) - 0.6 * HR, t + rng.range(0.4, 0.8) * HR), 'dinner');
  // a gang member's evening is out on the corner with the crew (gen/gangs.js), till late
  const G = pop.gangOf ? pop.gangOf(p.id) : null;
  if (G && t < at(sleep) - 1 * HR) { const n = pop.s.nodes.find(q => q.u === G.turf.u && q.v === G.turf.v), road = n ? pop.s.roads.findIndex(r => r.na === pop.s.nodes.indexOf(n) || r.nb === pop.s.nodes.indexOf(n)) : -1;
    if (road >= 0) { const r = pop.s.roads[road], off = r.w / 2 + 1.5 + rng.range(0, 3), uv = r.skew ? pavement(r,n,off) : r.a[1] === r.b[1] ? [n.u + rng.range(-6, 6), n.v + off] : [n.u + off, n.v + rng.range(-6, 6)], [x, z] = pop.s.toWorld(uv[0], uv[1]);
      if (go({ street: uv, road, pos: [x, pop.s.h + 0.05, z], facing: rng.range(0, 6.28), pose: 'stand' }, 'out with the gang')) stay(here, at(sleep) + 0.5 * HR, 'with the gang'); } }
  if(!G && p.age>=18 && t<at(20.32) && sleep>20.7){
    const meeting=assemblies(pop,D).get(p.id);
    if(meeting){
      stay(here,at(19.16+meeting.seat*.042),'at home');
      if(go(meeting,'heading to a meeting'))stay(here,Math.min(at(sleep-.32),at(20.62+meeting.seat*.037)),meeting.activity);
    }
  }
  const evening = homeSpot(['sit', 'living']);
  if (evening && t < at(sleep) - 0.3 * HR && go(evening, 'at home')) stay(evening, at(sleep) - 0.05 * HR, 'at home');
  if (here !== bed) go(bed, 'going to bed');
  // the day always ends asleep in bed, so it joins the next day seamlessly
  if (t > T1) { // overran (very long commute or errand): compress by ending the last stay early
    for (let i = segs.length - 1; i >= 0 && t > T1; i--) if (segs[i].type === 'at') { const cut = Math.min(segs[i].t1 - segs[i].t0, t - T1); shift(segs, i, -cut); t -= cut; }
  }
  stay(bed, T1, 'sleeping');
  return { D, T0, T1, segs };
}

function shift(segs, i, dt) { segs[i].t1 += dt; for (let j = i + 1; j < segs.length; j++) { segs[j].t0 += dt; segs[j].t1 += dt; } }

function polyline(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], (pts[i][1] - pts[i - 1][1]) * 0.6, pts[i][2] - pts[i - 1][2]));
  return { pts, cum, length: cum[cum.length - 1] };
}

function placePos(pop, place) {
  if (place.pos) return place.pos;
  return buildingToWorld(pop.s, place.b, place.spot.x, place.y, place.spot.z);
}
function worldFacing(s, b, a) { // building-local angle → world angle
  const dx = Math.sin(a), dz = Math.cos(a);
  const u = dx * b.ex[0] + dz * b.ez[0], v = dx * b.ex[1] + dz * b.ez[1];
  return Math.atan2(u * s.cos - v * s.sin, u * s.sin + v * s.cos);
}

// Where is person p at time t?
export function whereAt(pop, p, t) {
  const plan = dayPlan(pop, p, dayIndex(pop.planet, t, pop.s.dayOffset));
  let lo = 0, hi = plan.segs.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (plan.segs[m].t0 <= t) lo = m; else hi = m - 1; }
  const seg = plan.segs[lo];
  if(seg.type==='metro'){
    const {line}=seg.pass,train=trainAt(line,t);
    return {pos:line.at(-.56,train.d+seg.seat),facing:line.yaw+Math.PI/2,pose:'stand',moving:false,
      bKey:null,k:null,activity:seg.activity,seg,task:'passenger',elapsed:t-seg.t0};
  }
  if (seg.type === 'at') {
    const pl = seg.place, pos = placePos(pop, pl);
    if(pl.task==='bed'){
      // Sit up first, pivot with hips on the edge, then transfer weight
      // to the feet. At either end of a walk the route meets the bedside.
      const settling = seg.t0 > plan.T0 ? t-seg.t0 : Infinity;
      const waking = seg.t1 < plan.T1 ? seg.t1-t : Infinity;
      const age = Math.min(settling, waking);
      const progress=(a,b)=>{const v=Math.min(1,Math.max(0,(b-age)/(b-a)));return v*v*(3-2*v)};
      const rise=progress(2.5,4.5),turn=progress(1.2,3.4),stand=progress(0,1.22);
      const {anchor:a,exit:{side,edge,offset},shift}=pl;
      const u=shift*(1-turn)+side*((edge-.14)*turn+.42*stand);
      const x=a.x+Math.cos(a.facing)*u+Math.sin(a.facing)*offset*turn;
      const z=a.z-Math.sin(a.facing)*u+Math.cos(a.facing)*offset*turn;
      return {pos:buildingToWorld(pop.s,pl.b,x,pl.y-.55*stand,z),task:'bed',rest:{rise,turn,stand},
        facing:worldFacing(pop.s,pl.b,a.facing+side*turn*Math.PI/2),pose:'lie',moving:false,bKey:pl.b.key,k:pl.spot.k,
        activity:age>4.5?'sleeping':waking<settling?'getting up':'settling into bed',seg};
    }
    return { pos, task:pl.task, elapsed:t-seg.t0, remaining:seg.t1-t, facing: pl.b ? worldFacing(pop.s, pl.b, pl.facing) : pl.facing, pose: pl.pose, moving: false, bKey: pl.b?.key || null, k: pl.b ? pl.spot.k : null, activity: seg.activity, seg };
  }
  const { pts, cum, length } = seg.route;
  const d = Math.min(length, Math.max(0, (t - seg.t0) / (seg.t1 - seg.t0) * length));
  let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
  const a = pts[i - 1], b = pts[i], f = cum[i] > cum[i - 1] ? (d - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0;
  return { pos: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], facing: Math.atan2(b[0] - a[0], b[2] - a[2]), pose: 'walk', moving: true,
    bKey: null, k: null, task:seg.carrying?'carry':seg.meal?'meal':null, elapsed:t-seg.t0, activity: seg.activity, seg, routeIndex: i, nextDoor: b.door || a.door || null };
}
