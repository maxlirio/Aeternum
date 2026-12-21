import { piles } from './ruin.js';
// Every other town on the planet, built as you come to it. Seen from a long way off a town is its
// streets and a block for each building, which costs next to nothing. Coming closer, the real one
// goes up a little each frame: walls, rooms, furniture and doors, the same as your home town's.
// It's taken down again once you've gone. All of it comes from the town's data, so a town rebuilt
// later is the same town; what's happened in it is in the save.
import * as THREE from 'three';
import { getSettlement, regionOf } from '../gen/settlement.js';
import { buildSettlementMesh, buildStreets, buildBlocks } from './settlement-mesh.js';
import { bridgeGroup, bridgesOn } from './bridges.js';
import { prepareRoads } from './roads.js';
import { DoorView } from './doors.js';
import { PropView } from './props.js';

const FAR_IN = 6000, FAR_OUT = 7000;      // from its centre: streets and blocks
const FULL_IN = 1400, FULL_OUT = 2000;    // from its edge: the real thing
const MOST = 2;                           // real towns at once, not counting home
function free(root) {
  // A town owns its signs, notices and pennants. Many building cells use
  // the same sheet. Only release those materials, once, after the last cell.
  const prints = new Set();
  root.traverse(o => {
    if (o.parent?.name === 'props') return;
    if (o.isInstancedMesh) o.dispose();
    o.geometry?.dispose();
    if (o.material?.map?.userData.townPrint) prints.add(o.material);
  });
  for (const m of prints) {
    m.map.dispose();
    m.map.image.width = m.map.image.height = 1;
    m.dispose();
  }
}

export class TownStreamer {
  constructor(planet, root, propLib, home) {
    this.planet = planet; this.propLib = propLib; this.home = home;
    this.group = new THREE.Group(); this.group.name = 'towns'; root.add(this.group);
    this.shells = new Map(); this.full = new Map(); this.busy = null; this.next = 0; this.broken = new Set();
  }
  update(x, z, keep = null, now = performance.now()) {
    if (now < this.next) return; this.next = now + 400;
    const dist = s => Math.hypot(s.cx - x, s.cz - z);
    // far off: one new town at a time, so no one frame pays for several
    const [rx, rz] = regionOf(x, z), reach = Math.ceil(FAR_IN / 3072);
    let want = null, wd = FAR_IN;
    for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) {
      const s = getSettlement(this.planet, rx + a, rz + b); if (!s || s === this.home || this.shells.has(s.key)) continue;
      const d = dist(s); if (d < wd) { wd = d; want = s; }
    }
    this.observer = [x,z];
    if (want && !(this.speed > 1500) && !this.pendingShell) {
      const {rx,rz,key} = want;
      this.pendingShell = key;
      prepareRoads(this.planet,want,{town:{rx,rz,key}},routes=>{
        this.pendingShell = null;
        // An explicit deployment can finish the town ahead of this job.
        const [px,pz] = this.observer;
        if (!this.shells.has(key) && Math.hypot(want.cx-px,want.cz-pz)<FAR_OUT)
          this.shell(want,routes);
      });
    }
    for (const [k, Q] of this.shells) if (dist(Q.s) > FAR_OUT && !this.full.has(k)) this.dropShell(k);
    // near: the closest town you're coming to
    let near = null, nd = Infinity;
    for (const Q of this.shells.values()) { const d = dist(Q.s) - Q.s.R; if (d < FULL_IN && d < nd && !this.full.has(Q.s.key) && !this.broken.has(Q.s.key)) { nd = d; near = Q.s; } }
    if (near && !this.busy) this.build(near).catch(e => { console.error('town', near.name, e); this.busy = null; this.full.delete(near.key); this.broken.add(near.key); });
    // gone by, or more than there's room for: furthest first, and never the one you're standing in
    const ready = [...this.full.values()].filter(T => T.ready && T !== keep).sort((A, B) => dist(B.s) - dist(A.s));
    for (const T of ready) if (dist(T.s) - T.s.R > FULL_OUT || this.full.size > MOST) this.drop(T);
  }
  dropShell(key) {
    const shell = this.shells.get(key);
    if (!shell) return;
    this.group.remove(shell.group);
    free(shell.group);
    this.shells.delete(key);
  }
  shell(s,routes = null) {
    const group = new THREE.Group(); group.name = 'town-far:' + s.name;
    const here = new THREE.Group(); here.position.set(s.cx, 0, s.cz);
    here.add(...buildStreets(this.planet, s, routes));
    const blocks = new THREE.Group(); blocks.add(...buildBlocks(this.planet, s, this.ruinOf?.(s))); here.add(blocks);      // (ruinOf(s): which of its buildings are burnt, sim/planetwar.js)
    group.add(here, routes ? bridgesOn(this.planet,routes) : bridgeGroup(this.planet, s));
    this.group.add(group); this.shells.set(s.key, { s, group, blocks });
    return this.shells.get(s.key);
  }
  async build(s) {
    this.busy = s;
    if (!this.shells.has(s.key)) this.shell(s);
    const propView = this.propLib ? new PropView(this.propLib) : null, T = { s, ready: false, propView };
    this.full.set(s.key, T);
    const town = await buildSettlementMesh(this.planet, s, () => {}, propView, { streets: false, slice: 4, into: this.group, ruin: this.ruinOf?.(s), panes: this.panesOf, holes: this.holesOf });
    T.town = town; T.doorView = new DoorView(s, town.doors); town.group.add(T.doorView.mesh);
    T.doorIndex = new Map(town.doors.map((d, i) => [d.b.key + '#' + d.door.id, i]));
    T.ready = true; this.busy = null;
    this.shells.get(s.key).blocks.visible = false;
    return T;
  }
  // Built by the time this resolves. (Loading a save made in another town.)
  async ensure(s) {
    const T = this.full.get(s.key);
    if (T?.ready) return T;
    if (T || this.busy) { while (!this.full.get(s.key)?.ready) { if (!this.busy && !this.full.has(s.key)) break; await new Promise(r => setTimeout(r, 50)); } if (this.full.get(s.key)?.ready) return this.full.get(s.key); }
    return this.build(s);
  }
  // a town built again in place of itself (its buildings have changed: main.js rebuildTown): the old one's taken out once the new one stands
  retire(T) { this.group.remove(T.town.group); free(T.town.group); T.propView?.release(); }
  drop(T) {
    for (const b of T.s.buildings) piles.delete(b.key);
    this.group.remove(T.town.group); free(T.town.group); T.propView?.release(); this.full.delete(T.s.key);
    const Q = this.shells.get(T.s.key); if (Q) { Q.blocks.visible = true; if (Q.stale) this.reblock(T.s.key); }
  }
  // a building of that town has come down since its far-off blocks were made: they're made again as it stands now (at once if they're what's showing)
  reblock(key) { const Q = this.shells.get(key); if (!Q) return; if (!Q.blocks.visible) { Q.stale = true; return; } free(Q.blocks); Q.blocks.clear(); Q.blocks.add(...buildBlocks(this.planet, Q.s, this.ruinOf?.(Q.s))); Q.stale = false; }
}
