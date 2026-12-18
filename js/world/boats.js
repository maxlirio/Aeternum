import { hashInts } from '../core/hash.js';
import { sitesNear } from '../gen/outposts.js';
import { rawHeight } from '../gen/terrain.js';
import { surfaceHeight } from '../gen/surface.js';
import { BOATS, Boat, sound, launchSpot } from '../player/boat.js';

// Stable berths on coast crossings. Only resolve the detailed shore when the
// player approaches. A moved boat replaces its original berth in the save.
const SPAN = 240;
export class Moorings {
  constructor(planet, store) {
    this.p = planet;
    this.sea = planet.seaLevel;
    this.store = store;
    this.seen = new Map();
    this.moved = new Map();
    this.near = [];
    this.piers = [];
    for (const [k, v] of store.deltas) if (k.startsWith('boat/') && BOATS[v.type]) this.moved.set(v.id, v);
    this.depth = (x, z, id) => {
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
      for (const j of this.piers) {
        const dx = x - j.x,
          dz = z - j.z;
        if (Math.abs(dx * j.s + dz * j.c) < j.length && Math.abs(dx * j.c - dz * j.s) < j.beam) return -Infinity;
      }
      return this.sea - surfaceHeight(this.p, x, z);
    };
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
    if (y > this.sea + 160) return;
    const near = (b) => Math.hypot(b.x - x, b.z - z) < 340;
    for (const boat of this.moved.values()) if (near(boat)) this.near.push(boat);
    for (const town of towns)
      if (town.onWater && Math.hypot(x - town.cx, z - town.cz) < town.R + 450) {
        for (let k = 0; k < 4; k++) {
          const a = k * 1.571 + (town.angle || 0) + 0.4,
            s = Math.cos(a),
            c = Math.sin(a);
          const X = town.cx + s * (town.R + 62.5),
            Z = town.cz + c * (town.R + 62.5);
          this.piers.push({ x: X, z: Z, s, c, length: 22.7, beam: 1.85 });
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
    if (Math.abs(y - this.sea) > 4) return null;
    let best = null,
      dist = 3.75;
    for (const b of this.near) {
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
    if (Math.abs(y - this.sea) > 4) return null;
    const id = 'call-' + type;
    const boat = launchSpot(type, x, z, yaw, this.sea, this.depth, id);
    if (boat) this.keep(boat);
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
    return new Boat(b, this.depth);
  }
}
