// Civilian road closures in world coordinates. Keep these separate from
// physical obstacles so a player or a military driver can still cross.
import { INF } from './infantry.js';
import { sitesNear } from '../gen/outposts.js';

function area(x, z, ux, uz, a, b) {
  return { x, z, ux, uz, a, b, rx: Math.abs(ux) * a + Math.abs(uz) * b, rz: Math.abs(uz) * a + Math.abs(ux) * b };
}

// First fraction of a road segment inside an oriented rectangle. A long
// street can cross the entire restricted area between two safe junctions.
function entry(q, x, z, X, Z, pad) {
  const dx = x - q.x,
    dz = z - q.z,
    vx = X - x,
    vz = Z - z;
  const u = dx * q.ux + dz * q.uz,
    v = dz * q.ux - dx * q.uz;
  const du = vx * q.ux + vz * q.uz,
    dv = vz * q.ux - vx * q.uz;
  const a = q.a + pad,
    b = q.b + pad;
  let lo = 0,
    hi = 1;
  if (Math.abs(du) < 1e-9) {
    if (Math.abs(u) > a) return Infinity;
  } else {
    const l = (-a - u) / du,
      r = (a - u) / du;
    lo = Math.max(lo, Math.min(l, r));
    hi = Math.min(hi, Math.max(l, r));
    if (lo > hi) return Infinity;
  }
  if (Math.abs(dv) < 1e-9) {
    if (Math.abs(v) > b) return Infinity;
  } else {
    const l = (-b - v) / dv,
      r = (b - v) / dv;
    lo = Math.max(lo, Math.min(l, r));
    hi = Math.min(hi, Math.max(l, r));
  }
  return lo <= hi ? lo : Infinity;
}

export class MilitaryRoads {
  constructor() {
    this.zones = [];
    this.version = 0;
    this.routes = new WeakMap();
    this.bases = [];
    this.drops = [];
  }
  update(planet, pos, F, flights) {
    // Reuse the world's nearby sites. Never search the entire highway
    // network or regenerate towns to find a base.
    const [x, , z] = pos;
    let changed = false;
    if (!this.centre || Math.hypot(x - this.centre[0], z - this.centre[1]) > 180) {
      this.centre = [x, z];
      const bases = [];
      sitesNear(planet, x, z, 720, (s) => {
        if (s.kind === 'base') bases.push({ id: s.id, x: s.x, z: s.z, axis: s.axis });
      });
      changed = bases.length !== this.bases.length || bases.some((b, i) => b.id !== this.bases[i].id);
      this.bases = bases;
    }
    // Reopen once the ropes are up and the transport has cleared the street.
    const live = flights.length ? flights.filter((f) => f.t <= f.release + 3) : flights;
    if (
      changed ||
      this.front !== F ||
      live.length !== this.drops.length ||
      live.some((f, i) => f.site !== this.drops[i])
    ) {
      this.set(
        this.bases,
        F,
        live.map((f) => f.site)
      );
    }
  }
  set(bases, F, drops = []) {
    this.front = F;
    this.drops = drops;
    const zones = [];
    // Military compounds have a 62 m half-width fence, including the gate.
    for (const b of bases) zones.push(area(b.x, b.z, Math.cos(b.axis), Math.sin(b.axis), 74, 74));
    if (F) {
      const ux = Math.sin(F.dir),
        uz = Math.cos(F.dir);
      zones.push(area(F.x, F.z, ux, uz, INF.LINE + 38, INF.SPAN + 30));
      for (const sign of [-1, 1]) {
        const d = (sign * (INF.LINE + INF.RALLY)) / 2;
        zones.push(area(F.x + ux * d, F.z + uz * d, ux, uz, (INF.RALLY - INF.LINE) / 2 + 40, 48));
      }
    }
    for (const p of drops) zones.push(area(p.x, p.z, p.ux, p.uz, 29, 22));
    this.zones = zones;
    this.version++;
  }
  near(x, z, r) {
    for (const q of this.zones) if (Math.abs(q.x - x) <= q.rx + r && Math.abs(q.z - z) <= q.rz + r) return true;
    return false;
  }
  hit(x, z, X, Z, pad = 0) {
    let first = Infinity;
    for (const q of this.zones) {
      const a = q.rx + pad * 1.415,
        b = q.rz + pad * 1.415;
      if (
        Math.min(x, X) > q.x + a ||
        Math.max(x, X) < q.x - a ||
        Math.min(z, Z) > q.z + b ||
        Math.max(z, Z) < q.z - b
      )
        continue;
      first = Math.min(first, entry(q, x, z, X, Z, pad));
    }
    return first;
  }
  // Follow the actual bends ahead (town, city or inter-town link).
  // A cordon raised around a moving driver must allow them to leave.
  gap(v, T) {
    let [x, , z] = v.pos;
    const limit = Math.max(80, (v.speed * v.speed) / 10 + 24);
    if (!this.near(x, z, limit + 12) || this.hit(x, z, x, z) === 0) return Infinity;
    const path = v.trip?.pts || v.link;
    let k = v.next,
      walked = 0;
    const dir = v.dir || 1;
    while (walked < limit) {
      const p = path?.[k];
      if (path && !p) break;
      const X = p ? p[0] : x + limit * Math.sin(v.facing),
        Z = p ? p[2] : z + limit * Math.cos(v.facing);
      const l = Math.hypot(X - x, Z - z);
      // The inter-town path is a centreline, 1.9 m from the actual lane.
      const f = this.hit(x, z, X, Z, T.W / 2 + (v.link ? 2 : 0));
      if (f !== Infinity) return walked + f * l - T.L / 2 - 5;
      if (!path) break;
      walked += l;
      x = X;
      z = Z;
      k += dir;
    }
    return Infinity;
  }
}
