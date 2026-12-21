// Manners for the traffic near you. Traffic is a closed-form function of time (gen/traffic.js,
// gen/citytraffic.js); this gives each nearby car a delay, so it runs a little behind its
// schedule: position = where the schedule had it `delay` seconds ago. Waiting at a red light,
// queueing behind the car ahead or braking for someone in the road is the delay growing. Out of
// your sight it catches up. Ambient only: nothing here is saved, and no rule depends on it.
import { TYPES } from '../gen/vehicles.js';

const CATCH_UP = 0.4, PLAN_DECEL = 6, MAX_DECEL = 8.5, ACCEL = 2.6, GAP = 1.8;      // m/s²: real cars take room to stop
// How far along a car's route it can go before its box meets p: the route's own line, looked down 50 m ahead
const AHEAD = 50, STEP = 1;
function pathGap(trip, along, p, T) {
  const { pts, cum } = trip, end = Math.min(cum.at(-1), along + AHEAD), reach = T.W / 2 + 0.9; let i = 1;
  for (let d = along + STEP; d <= end; d += STEP) {
    while (i < cum.length - 1 && cum[i] < d) i++;
    const A = pts[i - 1], B = pts[i], f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), x = A[0] + (B[0] - A[0]) * f, z = A[2] + (B[2] - A[2]) * f;
    if (Math.hypot(p[0] - x, p[2] - z) < reach) return d - along - T.L / 2 - 1.2;
  }
  return Infinity;
}
// A new landing zone can cut across a street inside braking distance.
// Bound both the rendered clock and the stored delay by the same stop
// line, even if the next frame arrives late.
function lost(c,elapsed){
  if(c.limit!=null)return elapsed-Math.min(elapsed*c.r,c.limit);
  return (1-c.r)*Math.min(.5,elapsed);
}
export class RoadLife {
  constructor() { this.cars = new Map(); }           // id → { d (seconds behind), r (0 stopped .. 1 at pace) }
  // how far behind its schedule a car is at this.now (the clock the frame's positions are asked at, set by whoever asks): what it had when last
  // stepped, and what it's lost since at the pace it was left at. A car held at a light loses exactly the time that's passed, so it stays exactly
  // where it stopped (counted a frame late, in frames of uneven length, it shook back and forth by the difference)
  now = null;
  delayOf = id => { const c = this.cars.get(id); return c ? c.d + (this.now != null && c.t != null ? lost(c,Math.max(0,this.now-c.t)) : 0) : 0; };
  rateOf = id => this.cars.get(id)?.r ?? 1;
  // list: the cars near you, each { id, pos, facing, speed, type, stop? (metres to a stop line it
  // must obey) }; people: [[x, y, z]] in the road, the cars will brake for them.
  step(dt, list, people = [], t = null) {
    const groups = new Map();
    for (const v of list) { const g = v.id.slice(0, v.id.lastIndexOf(':')); (groups.get(g) || groups.set(g, []).get(g)).push(v); }
    const seen = new Set();
    for (const group of groups.values()) for (const v of group) {
      seen.add(v.id);
      const T = TYPES[v.type] || TYPES.sedan, fx = Math.sin(v.facing), fz = Math.cos(v.facing);
      const boundary=this.closures?.zones.length?this.closures.gap(v,T):Infinity;
      let D=Math.min(v.stop??Infinity,boundary);
      // the car ahead, in this lane and going the same way
      for (const o of group) {
        if (o === v) continue;
        const dx = o.pos[0] - v.pos[0], dz = o.pos[2] - v.pos[2], a = dx * fx + dz * fz;
        if (a <= 0 || a > 60 || Math.abs(dx * fz - dz * fx) > 1.6) continue;
        const gap = a - T.L / 2 - (TYPES[o.type] || TYPES.sedan).L / 2 - GAP; if (gap < D) D = gap;
      }
      for (const p of people) {       // someone (or something: you, your car, a wreck) in the road
        if (Math.abs(p[1] - v.pos[1]) > 2) continue;
        const dx = p[0] - v.pos[0], dz = p[2] - v.pos[2], a = dx * fx + dz * fz;
        if (a > 0 && Math.abs(dx * fz - dz * fx) <= T.W / 2 + 0.7) { const gap = a - T.L / 2 - 1.2; if (gap < D) D = gap; }
        const g = v.trip?.pts && v.along != null ? pathGap(v.trip, v.along, p, T) : Infinity; if (g < D) D = g;      // (and along where it's going: round the corner, back from a turn)
      }
      // the speed from which it could still stop in the room it has; it can't brake harder than a car can
      const pace = Math.max(1, v.speed), safe = D === Infinity ? pace : Math.sqrt(2 * PLAN_DECEL * Math.max(0, D - 0.4)), want = Math.min(1, safe / pace), c = this.cars.get(v.id) || { d: 0, r: 1 };
      const elapsed=t==null ? dt : Math.max(0,t-(c.t??t));
      const el=Math.min(.5,elapsed);
      c.d+=lost(c,elapsed);
      if(t!=null)c.t=t;
      c.limit=boundary===Infinity?null:Math.max(0,boundary/pace);
      c.r = want < c.r ? Math.max(want, c.r - MAX_DECEL / pace * el) : Math.min(want, c.r + ACCEL / pace * el);
      if(c.limit===0)c.r=0;
      this.cars.set(v.id, c);
    }
    for (const [id, c] of this.cars) if (!seen.has(id)) { c.d -= CATCH_UP * dt; c.r = 1; c.limit=null; if (t != null) c.t = t; if (c.d <= 0) this.cars.delete(id); }
  }
}
