import { hashInts } from '../core/hash.js';
import { riverPort, onDeck, feedingGround, routesNear, freightAt } from '../gen/ports.js';
import { sitesNear } from '../gen/outposts.js';
import { rawHeight } from '../gen/terrain.js';
import { riverAt } from '../gen/rivers.js';
import { deckAt, surfaceHeight } from '../gen/surface.js';
import { BOATS, Boat, sound, launchSpot } from '../player/boat.js';

// Stable berths on coast crossings. Only resolve the detailed shore when the
// player approaches. A moved boat replaces its original berth in the save.
const SPAN = 240;

// Water level above the datum, and current relative to the fixed banks.
// Restrict the river to its real channel. Height alone would create water
// on nearby land and across every dry road in the same valley.
export function waterAt(p, x, z) {
  const r = riverAt(p, x, z);
  if (!r || r.d > r.hw || r.y <= p.seaLevel) return { y: p.seaLevel, flow: 0, vx: 0, vz: 0 };
  const a = r.R.pts[r.i],
    b = r.R.pts[r.i + 1];
  const dx = b.x - a.x,
    dz = b.z - a.z,
    len = Math.hypot(dx, dz) || 1;
  const grade = Math.max(0, a.y - b.y) / len;
  const flow =
    (0.38 + 6 * Math.sqrt(grade)) *
    (1 - 0.8 * (r.d / r.hw) ** 2) *
    Math.min(1, r.y * 1.8) *
    (r.R.lake ? Math.min(1, (r.R.pts.length - r.i - 1 - r.f) / 9) : 1);
  return { y: r.y, flow, vx: (dx / len) * flow, vz: (dz / len) * flow, river: r };
}
export class Moorings {
  constructor(planet, store) {
    this.p = planet;
    this.sea = planet.seaLevel;
    this.store = store;
    this.seen = new Map();
    this.ports = [];
    this.berths = [];
    this.lanes = [];
    this.freight = [];
    this.traffic = new Map();
    this.schools = [];
    this.grounds = new Map();
    this.boxes = [];
    this.moved = new Map();
    this.near = [];
    this.piers = [];
    for (const [k, v] of store.deltas) if (k.startsWith('boat/') && BOATS[v.type]) this.moved.set(v.id, v);
    this.water = (x, z) => waterAt(this.p, x, z);
    this.depth = (x, z, id, hull) => {
      for (const b of this.near) {
        if (b.id === id || Math.abs(x - b.x) > 8 || Math.abs(z - b.z) > 8) continue;
        const dx = x - b.x,
          dz = z - b.z,
          T = BOATS[b.type],
          s = Math.sin(b.facing),
          c = Math.cos(b.facing);
        if (Math.abs(dx * s + dz * c) < T.L * 0.5 + 0.12 && Math.abs(dx * c - dz * s) < T.W * 0.5 + 0.12)
          return -Infinity;
      }
      for (const h of this.freight) {
        const dx = x - h.x,
          dz = z - h.z;
        if (Math.abs(dx * h.s + dz * h.c) < 17 && Math.abs(dx * h.c - dz * h.s) < 4.9) return -Infinity;
      }
      for (const j of this.piers) {
        const dx = x - j.x,
          dz = z - j.z;
        if (Math.abs(dx * j.s + dz * j.c) < j.length && Math.abs(dx * j.c - dz * j.s) < j.beam) return -Infinity;
      }
      const w = this.water(x, z);
      if (w.river && hull) {
        const bridge = deckAt(this.p, x, z);
        if (bridge != null && bridge - w.y < hull.clearance + 0.91) return -Infinity;
      }
      return w.y - surfaceHeight(this.p, x, z);
    };
  }
  moveFreight(t, pos) {
    // Keep the distant timetable deterministic. Only a vessel on a close
    // approach has to slow for a player occupying the fairway.
    const active = new Map();
    this.freight = this.lanes.map((l) => {
      const previous = this.traffic.get(l.id);
      let delay = previous?.delay || 0;
      const dt = t - previous?.t;
      let rate = 1;
      if (pos && previous && dt >= 0 && dt < 1 && Math.abs(pos[1] - this.sea) < 5) {
        const { x, z, s, c } = previous;
        const dx = pos[0] - x,
          dz = pos[2] - z,
          forward = dx * s + dz * c;
        if (Math.abs(dx * c - dz * s) < 13 && forward >= 0 && forward < 74) {
          rate = Math.max(0, (forward - 29) / 45);
          delay += dt * (1 - rate);
        }
      }
      const h = freightAt(l, t - delay),
        s = Math.sin(h.yaw),
        c = Math.cos(h.yaw);
      active.set(l.id, { x: h.x, z: h.z, s, c, t, delay });
      return { ...h, id: l.id, serial: 100 + (l.a.seed[0] % 900), speed: h.speed * rate, s, c };
    });
    this.traffic = active;
  }
  landing(boat) {
    const [x, y, z] = boat.pos;
    for (const d of this.boxes) {
      if (!d.dock || Math.abs(y - d.top) > 4) continue;
      const along = Math.max(-d.length + 1, Math.min(d.length - 1, (x - d.x) * d.s + (z - d.z) * d.c));
      const cross = Math.max(-d.beam + 1, Math.min(d.beam - 1, (x - d.x) * d.c - (z - d.z) * d.s));
      const X = d.x + d.s * along + d.c * cross,
        Z = d.z + d.c * along - d.s * cross;
      if (
        Math.hypot(X - x, Z - z) < boat.T.W * 0.5 + 3.4 &&
        onDeck(this.boxes, X, Z, y) != null &&
        surfaceHeight(this.p, X, Z) < d.top + 0.28
      )
        return [X, d.top + 0.03, Z];
    }
    return null;
  }
  canReach([x, y, z]) {
    if (Math.abs(y - this.sea) < 4) return true;
    if (onDeck(this.boxes, x, z, y, 0) != null) return true;
    if (y > rawHeight(this.p, x, z) + 12) return false;
    const r = this.water(x, z);
    return !!r.river && Math.abs(y - r.y) < 4;
  }
  coast(i, j, axis) {
    const id = 'shore-' + i + '-' + j + '-' + axis;
    // Leave most undeveloped coastline empty.
    if (hashInts(this.p.seed[0], [i, j, axis]) % 5) return null;
    if (this.seen.has(id)) return this.seen.get(id);
    const x = i * SPAN,
      z = j * SPAN,
      u = axis ? 1 : 0,
      v = axis ? 0 : 1;
    const height = (d) => rawHeight(this.p, x + u * d, z + v * d) - this.sea;
    const a = height(0),
      b = height(SPAN);
    let spot = null;
    if (Math.min(a, b) < -2 && Math.max(a, b) > 1) {
      let land = a > b ? 0 : SPAN,
        wet = SPAN - land;
      for (let k = 0; k < 10; k++) {
        const m = (land + wet) / 2;
        if (height(m) > 0) land = m;
        else wet = m;
      }
      const sign = Math.sign(wet - land),
        type = hashInts(this.p.seed[1], [i, j, axis]) % 3 ? 'tern' : 'cormorant';
      spot = { x: x + u * land, z: z + v * land, id, facing: Math.atan2(sign * u, sign * v), type };
    }
    if (this.seen.size > 1024) this.seen.clear();
    this.seen.set(id, spot);
    return spot;
  }
  update(pos, towns = []) {
    const [x, y, z] = pos;
    if (this.last && Math.hypot(x - this.last[0], z - this.last[2], y - this.last[1]) < 32) return;
    this.last = pos.slice();
    this.near = [];
    this.piers = [];
    this.boxes = [];
    this.ports = [];
    this.schools = [];
    if (Math.abs(y - this.sea) < 86) {
      if (this.grounds.size > 256) this.grounds.clear();
      const I = Math.floor(x / 214),
        J = Math.floor(z / 214);
      for (let i = I - 1; i <= I + 1; i++)
        for (let j = J - 1; j <= J + 1; j++) {
          const id = i + ',' + j;
          if (!this.grounds.has(id)) this.grounds.set(id, feedingGround(this.p, i, j, towns));
          const pod = this.grounds.get(id);
          if (pod && Math.hypot(x - pod.x, z - pod.z) < 255) this.schools.push(pod);
        }
    }
    if (y > this.sea + 160 && y > rawHeight(this.p, x, z) + 30) {
      this.berths = [];
      this.lanes = [];
      return;
    }
    this.lanes = y < this.sea + 150 && towns.some((t) => t.onWater) ? routesNear(this.p, x, z) : [];
    this.berths = [];
    for (const lane of this.lanes)
      for (const end of [0, 1]) {
        const town = end ? lane.b : lane.a;
        const yaw = lane.yaw + Math.PI * end,
          s = Math.sin(yaw),
          c = Math.cos(yaw);
        const [X, Z] = lane.point(end);
        if (Math.hypot(x - X, z - Z) > 1050) continue;
        const dock = {
          x: X + c * 28 - s * 32,
          z: Z - s * 28 - c * 32,
          s,
          c,
          top: town.h,
          low: this.sea - 2,
          beam: 8,
          length: 52,
          dock: true,
        };
        this.berths.push({ laneId: lane.id, id: lane.id + '/' + end, dock, town, yaw });
        this.boxes.push(dock);
        this.piers.push(dock);
      }
    for (const town of towns) {
      if (town.onWater || Math.hypot(x - town.cx, z - town.cz) > 1650) continue;
      const pier = riverPort(this.p, town);
      if (!pier || Math.hypot(x - pier.x, z - pier.z) > 620) continue;
      this.ports.push(pier);
      this.boxes.push(...pier.boxes);
      this.piers.push(...pier.boxes);
    }
    const near = (b) => Math.hypot(b.x - x, b.z - z) < 340;
    for (const boat of this.moved.values()) if (near(boat)) this.near.push(boat);
    // One public launch on river quays with enough room to leave the
    // centreline open. Its stable ID follows it when it moves or is saved.
    for (const p of this.ports) {
      const id = 'launch-' + p.id;
      if (this.moved.has(id)) continue;
      for (const lot of p.lots) {
        if (lot.edge < 7.3 || lot.key < 0.46 || (lot.side === 1 && Math.abs(lot.v) === 54)) continue;
        const [X, Z] = p.point(lot.side * (lot.edge - 2.5), lot.v);
        const w = this.water(X, Z);
        if (!w.river || w.river.d < 4.6 || Math.abs(w.y - lot.top) > 1.6) continue;
        const boat = { id, type: 'tern', x: X, z: Z, facing: p.yaw, sea: w.y };
        if (!near(boat) || sound(BOATS.tern, X, Z, p.yaw, this.depth, id) < BOATS.tern.draft + 0.1) continue;
        this.near.push(boat);
        break;
      }
    }
    for (const town of towns)
      if (town.onWater && Math.hypot(x - town.cx, z - town.cz) < town.R + 450) {
        for (let k = 0; k < 4; k++) {
          const a = k * 1.571 + (town.angle || 0) + 0.4,
            s = Math.cos(a),
            c = Math.sin(a);
          const X = town.cx + s * (town.R + 62.5),
            Z = town.cz + c * (town.R + 62.5);
          const pier = {
            x: X,
            z: Z,
            s,
            c,
            length: 22.5,
            beam: 1.6,
            top: town.h - 0.1,
            low: this.sea - 1,
            dock: true,
            fishKey: town.key + '-' + k,
          };
          this.piers.push(pier);
          this.boxes.push(pier);
          const b = {
            id: 'pier-' + town.key + '-' + k,
            x: X + s * 10 + c * 5,
            z: Z + c * 10 - s * 5,
            facing: Math.atan2(s, c),
            type: k % 2 ? 'tern' : 'cormorant',
            sea: this.sea,
          };
          if (
            !this.moved.has(b.id) &&
            near(b) &&
            sound(BOATS[b.type], b.x, b.z, b.facing, this.depth, b.id) > BOATS[b.type].draft
          )
            this.near.push(b);
        }
      }
    // Outpost jetties and decorative fishing craft have no ground mesh.
    // Reserve their footprints and tie up an additional craft off each end.
    const docks = [];
    sitesNear(this.p, x, z, 500, (site) => {
      for (const item of site.items) {
        const jetty = item.k.startsWith('fam_jetty_');
        if (!jetty && !item.k.startsWith('fam_boat_')) continue;
        const { x: X, z: Z, rot } = item,
          s = Math.sin(rot),
          c = Math.cos(rot);
        this.piers.push({ x: X, z: Z, s, c, length: jetty ? 12.2 : 6.1, beam: jetty ? 1.78 : 1.8 });
        if (!jetty) continue;
        const type = site.kind === 'harbour' ? 'cormorant' : 'tern',
          offset = 13.4 + BOATS[type].L / 2;
        docks.push({
          id: 'dock-' + site.id + '-' + Math.round(X) + '-' + Math.round(Z),
          type,
          x: X + s * offset,
          z: Z + c * offset,
          facing: rot,
          sea: this.sea,
        });
      }
    });
    for (const b of docks) {
      if (!near(b) || this.moved.has(b.id)) continue;
      if (sound(BOATS[b.type], b.x, b.z, b.facing, this.depth, b.id) > BOATS[b.type].draft) this.near.push(b);
    }
    if (y > this.sea + 160) return;
    const I = Math.floor(x / SPAN),
      J = Math.floor(z / SPAN);
    for (let i = I - 2; i <= I + 2; i++)
      for (let j = J - 2; j <= J + 2; j++)
        for (const axis of [0, 1]) {
          const berth = this.coast(i, j, axis);
          if (!berth || this.moved.has(berth.id) || !near(berth)) continue;
          if (berth.boat === undefined)
            berth.boat = launchSpot(berth.type, berth.x, berth.z, berth.facing, this.sea, this.depth, berth.id);
          const b = berth.boat;
          if (b && !this.near.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < 11)) this.near.push(b);
        }
  }
  alongside([x, y, z]) {
    let best = null,
      dist = 3.75;
    for (const b of this.near) {
      if (Math.abs(y - b.sea) > 4) continue;
      const dx = x - b.x,
        dz = z - b.z,
        s = Math.sin(b.facing),
        c = Math.cos(b.facing),
        T = BOATS[b.type];
      const d = Math.hypot(
        Math.max(0, Math.abs(dx * s + dz * c) - T.L / 2),
        Math.max(0, Math.abs(dx * c - dz * s) - T.W / 2),
      );
      if (d <= dist) {
        best = b;
        dist = d;
      }
    }
    return best;
  }
  dispatch(type, [x, y, z], yaw) {
    if (!this.canReach([x, y, z])) return null;
    const id = 'call-' + type;
    const boat = launchSpot(type, x, z, yaw, this.sea, this.depth, id);
    if (boat) {
      boat.sea = this.water(boat.x, boat.z).y;
      if (Math.abs(boat.sea - y) > 4) return null;
      this.keep(boat);
    }
    return boat;
  }
  keep(b) {
    this.moved.set(b.id, b);
    this.store.patchDelta('boat/' + b.id, b);
    this.last = null;
  }
  board(b) {
    if (!b || sound(BOATS[b.type], b.x, b.z, b.facing, this.depth, b.id) < BOATS[b.type].draft) return null;
    this.keep(b);
    return new Boat(b, this.depth, this.water);
  }
}
