// On-foot equipment. All positions here are world metres. Clocks only
// advance with gameplay so the menu freezes a lit fuse or a moving cable.
export const TOOLS = { Digit4: 'grapple', Digit5: 'smoke', Digit6: 'breach' };
const dist = (a,b) => Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
const along = (a,d,t) => [a[0]+d[0]*t, a[1]+d[1]*t, a[2]+d[2]*t];
const clamp = x => Math.min(1, Math.max(0,x));
const mix = (a,b,t) => a.map((v,i) => v + t*(b[i]-v));

// Optical depth along the part of the sightline inside the plume. A high
// shooter can see over smoke, and someone at arm's length can still fight.
export function obscured(clouds, a, b, eye = 0, target = 0) {
  if (!clouds.length) return false;
  const dx = b[0]-a[0], dy = b[1]+target-a[1]-eye, dz = b[2]-a[2];
  const l2 = dx*dx+dy*dy+dz*dz;
  if (l2 < 2.25) return false;
  let depth = 0;
  for (const c of clouds) {
    const x = c.p[0]-a[0], y = c.p[1]-a[1]-eye, z = c.p[2]-a[2];
    const t = (x*dx+y*dy+z*dz)/l2;
    const r2 = c.radius*c.radius - ((x-t*dx)**2 + (y-t*dy)**2 + (z-t*dz)**2);
    if (r2 <= 0) continue;
    const h = Math.sqrt(r2/l2);
    depth += (clamp(t+h)-clamp(t-h)) * Math.sqrt(l2) * c.density;
    if (depth > 1.45) return true;
  }
  return false;
}

function clearBody(w, p) {
  const [x,y,z] = p;
  const q = w.resolve(x,z,y,.31,1.72);
  if (Math.hypot(q[0]-x,q[1]-z) > .065) return false;
  return !w.solidAt(x,y+.18,z,.1,false) && !w.solidAt(x,y+1.59,z,.18,false)
    && w.ceilingAt(x,z,y) > y+1.73;
}

export function pullPoint(r, f) {
  const u = f*f*(3-2*f), p = mix(r.from,r.to,u);
  // Rise ahead of the cable, then settle over the coping.
  p[1] += (r.lift + .27*(r.to[1]-r.from[1])) * 4*u*(1-u);
  return p;
}

// Intersect the actual street-facing edges, including the empty space
// where a wall used to stand. Only accept exposed floors with headroom.
export function aimFacade(w, feet, origin, dir, hook) {
  const limit = hook ? 34 : 16, seen = new Set(), options = [];
  const hand = [feet[0],feet[1]+1.45,feet[2]];
  for (let t=0; t<=limit+16; t+=4) {
    const at = along(origin,dir,t);
    for (const b of w.near(at[0],at[2])) {
      if (seen.has(b)) continue;
      seen.add(b);
      if (b.type === 'ship' ? !hook || !w.climbContact : b.city || !w.townOf(b)?.buildings?.includes(b)) continue;
      const a = w.toB(b,origin[0],origin[2]), end = w.toB(b,origin[0]+dir[0],origin[2]+dir[2]);
      for (const [axis,size,span] of [[0,b.w,b.d],[1,b.d,b.w]]) {
        const d = end[axis]-a[axis];
        if (Math.abs(d) < .02) continue;
        const side = d>0 ? 0 : size, tHit = (side-a[axis])/d;
        const u = a[1-axis] + tHit*(end[1-axis]-a[1-axis]);
        if (tHit <= 0 || u < .25 || u > span-.25) continue;
        const face = along(origin,dir,tHit), range = dist(hand,face);
        if (range > limit+1) continue;
        const [nx,nz] = w.fromBVec(b,axis ? 0 : Math.sign(d),axis ? Math.sign(d) : 0);
        if ((face[0]-feet[0])*nx + (face[2]-feet[2])*nz < .45) continue;
        const plan = w.colliders(b).plan, base = w.baseOf(b);
        if (!hook) {
          const y = face[1]-base;
          if (y <= .18 || y >= plan.F*plan.H || range>limit || !w.solidAt(...face,.055,false)) continue;
          options.push({ b, p: face, score: tHit, normal: [-nx,0,-nz] });
          continue;
        }
        for (const sl of plan.slabs) {
          if (sl.k < 1) continue;
          const height = base+sl.y, miss = Math.abs(height-face[1]);
          if (miss > 2.1 || height < feet[1]+.85) continue;
          const x = face[0]+nx*.88, z = face[2]+nz*.88;
          const ground = w.groundAt(x,z,height+.35);
          if (ground.where?.b !== b || ground.where.prop || ground.where.rubble || Math.abs(ground.h-height) > .78) continue;
          const to = [x,ground.h+.035,z], p = [face[0]-.13*nx,height-.08,face[2]-.13*nz];
          if(w.climbContact){
            const lip=w.climbContact.edge([face[0],height,face[2]],[-nx,0,-nz]);
            if(!lip || !w.climbContact.stand(to))continue;
            p.splice(0,3,...lip);
          }
          if (dist(hand,p)>limit || !clearBody(w,to)) continue;
          options.push({ b, p, score:tHit+miss, to, from:feet.slice(), lift: .54, length:dist(feet,to) });
        }
      }
    }
  }
  for (const q of options.sort((a,b) => a.score-b.score)) {
    const len = dist(hand,q.p), ray = q.p.map((v,i) => (v-hand[i])/len);
    if (w.rayHard(hand,ray,len-.38,.12,.1) != null) continue;
    if (!hook) return q;
    for (const lift of [.54,1.75,3.15]) {
      q.lift = lift;
      let ok = true;
      const count = Math.ceil(q.length/.32);
      for (let i=1; i<count; i++) {
        if (!clearBody(w,pullPoint(q,i/count))) { ok=false; break; }
      }
      if (ok) return q;
    }
  }
  return null;
}

export class FieldTools {
  constructor(world, events = {}) {
    this.world = world;
    this.events = events;
    this.cool = { grapple:0, smoke:0, breach:0 };
    this.clouds = [];
    this.rope = this.charge = this.can = null;
  }
  use(tool, ctrl, origin, dir) {
    if (this.rope) {
      if (tool === 'grapple') this.detach(ctrl);
      return;
    }
    const tell = this.events.tell;
    if (this.can && !this.can.p) return;
    if (this.cool[tool]>0) return tell?.(tool+' ready in '+Math.ceil(this.cool[tool])+' s');
    if (tool === 'smoke') {
      const delay = this.events.throw?.() || 0;
      this.can = { delay, age:0, p:null, v:[dir[0]*13,dir[1]*13+3.4,dir[2]*13] };
      this.cool.smoke = 8;
      return;
    }
    const hook = tool === 'grapple', q = aimFacade(this.world, ctrl.pos, origin, dir, hook);
    if (!q) return tell?.(hook ? 'Aim at an exposed floor or roof edge within 34 m.' : 'Aim at a solid exterior wall within 16 m.');
    if (hook) {
      this.rope = { ...q, age:0, duration:.48+q.length/12, launch:q.length/55 };
      this.cool.grapple = 3;
      ctrl.slide = null;
      ctrl.facing = Math.atan2(q.to[0]-ctrl.pos[0],q.to[2]-ctrl.pos[2]);
      ctrl.vel = [0,0,0];
      this.events.click?.(ctrl.pos,'grapple');
    } else {
      this.charge = { ...q, fuse:2.4 };
      this.cool.breach = 12;
      this.events.click?.(q.p,'attach');
      tell?.('Charge armed · Stand clear');
    }
  }
  detach(ctrl) {
    if (!this.rope) return;
    this.rope = null;
    ctrl.climbing = false;
    ctrl.vel = [0,0,0];
    ctrl.speed = 0;
  }
  pull(ctrl,dt) {
    const r = this.rope;
    if (!r) return false;
    r.age += dt;
    const f = clamp((r.age-r.launch)/r.duration);
    const [x,y,z] = r.to, floor = this.world.groundAt(x,z,y);
    const next = pullPoint(r,f), n = Math.max(1,Math.ceil(dist(ctrl.pos,next)/.13));
    let ok = floor.where?.b === r.b && !floor.where.rubble && Math.abs(floor.h-y)<.15 && n<30;
    for (let i=1; ok && i<=n; i++) ok = clearBody(this.world,mix(ctrl.pos,next,i/n));
    const surface=this.world.climbContact;
    if(ok && surface)ok=surface.clear(ctrl.pos,next,ctrl.facing) && (f<1 || surface.stand(r.to));
    if (!ok || ctrl.stun>0) {
      this.detach(ctrl);
      this.events.tell?.('Line released');
      return false;
    }
    ctrl.pos = next;
    ctrl.speed = 0;
    ctrl.grounded = false;
    ctrl.climbing = true;
    ctrl.where = null;
    if (f>=1) {
      this.detach(ctrl);
      ctrl.where = floor.where;
      ctrl.grounded = true;
      this.events.click?.(next,'land');
    }
    return true;
  }
  step(dt,ctrl,canUse) {
    for (const k in this.cool) this.cool[k] = Math.max(0,this.cool[k]-dt);
    if (!canUse) this.detach(ctrl);
    if (this.charge && (this.charge.fuse-=dt) <= 0) {
      const charge = this.charge;
      this.charge = null;
      this.events.blast?.(charge);
    }
    const c = this.can;
    if (c && !c.p && !canUse) { this.can = null; this.cool.smoke = 0; }
    else if (c && (c.delay-=dt)<=0) {
      if (!c.p) {
        c.p = [ctrl.pos[0],ctrl.pos[1]+1.45,ctrl.pos[2]];
        this.events.click?.(c.p,'pin');
      }
      const steps = Math.ceil(dt/.008);
      for (let i=0; i<steps; i++) {
        const sub = dt/steps;
        c.v[1] -= 9.81*sub;
        const next = along(c.p,c.v,sub);
        if (this.world.hardAt(...next) || next[1]<=this.world.groundAt(next[0],next[2],c.p[1]).h+.08) {
          this.events.click?.(c.p,'bounce');
          if (c.bounced || c.age>.85) { c.age=2; break; }
          c.bounced = true;
          c.v = [-.21*c.v[0],Math.abs(c.v[1])*.2,-.21*c.v[2]];
        } else c.p=next;
      }
      if ((c.age+=dt)>1.65) {
        this.clouds.push({ p:[c.p[0],c.p[1]+.95,c.p[2]], age:0 });
        this.events.puff?.(c.p);
        this.can = null;
      }
    }
    for (let i=this.clouds.length-1; i>=0; i--) {
      const a = this.clouds[i];
      a.age += dt;
      a.radius = 4.6*(1-Math.exp(-a.age*2.1));
      a.density = clamp(a.age*2.6)*clamp((11-a.age)/2.8);
      if (a.age>=11) this.clouds.splice(i,1);
    }
  }
}
