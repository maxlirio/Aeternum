// Run with Node 22.15+ from the repo. No browser, save, server or npm packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Match the game's import map using the vendored copy of Three.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') specifier = new URL('../vendor/three/build/three.module.js', import.meta.url).href;
    if (specifier.startsWith('three/addons/')) specifier = new URL('../vendor/' + specifier, import.meta.url).href;
    return next(specifier, context);
  }
});

async function checkRendering() {
  const { SphereGeometry, Group } = await import('three');
  const { coarse } = await import('../js/render/lod.js');
  const hull = new SphereGeometry(10, 128, 128);
  const whole = coarse(hull.clone(), .5);
  const now = performance.now.bind(performance);
  let tick = 0, resumed = null, calls = 0;
  // Make the clock advance deterministically at each budget check.
  try {
    performance.now = () => ++tick;
    while (!resumed && calls++ < 200) resumed = coarse(hull, .5, tick + 3);
  } finally {
    delete performance.now;
  }
  if (!resumed || calls < 2 || coarse(hull, .5, now() - 1) !== resumed) throw new Error('LOD did not resume or cache');
  for (const key of ['index', 'position', 'normal', 'uv']) {
    const array = g => (key === 'index' ? g.index : g.attributes[key]).array;
    const a = array(whole), b = array(resumed);
    if (a.length !== b.length || a.some((v,i) => v !== b[i])) throw new Error('LOD changed ' + key);
  }
  const { GrassField } = await import('../js/render/grass.js');
  const { CityView } = await import('../js/render/city.js');
  const { makePlanet } = await import('../js/gen/planet.js');
  const { HOMEWORLD } = await import('../js/core/address.js');
  const planet = makePlanet([0xc0ffee, 0xb0a7e5], HOMEWORLD);
  // Only NPC craft change collision detail, and they must switch back on approach.
  const { AirWar } = await import('../js/sim/aircombat.js');
  const local = { groundAt: () => ({h:0}), resolve: (x,z) => [x,z], solidAt: () => false };
  const remote = { ...local };
  const war = new AirWar(local, planet);
  const pilot = war.spawn('striker', 'security', [0, 1200, 0], 0, 160);
  const player = war.spawn('striker', 'security', [50, 1200, 0], 0, 160, 'player');
  war.airspace = () => remote;
  war.step(1/60);
  assert.equal(pilot.f.world, remote);
  assert.equal(player.f.world, local);
  war.airspace = () => local;
  war.step(1/60);
  assert.equal(pilot.f.world, local);

  const { TerrainStreamer } = await import('../js/render/terrain.js');
  const { chunkData } = await import('../js/gen/chunk.js');
  const terrain = new TerrainStreamer(planet, new Group());
  const key = terrain.key(0, 0, 0);
  const tile = { lod: 0, i: 0, j: 0, mesh: terrain.buildTile(0, 0, 0) };
  const original = tile.mesh;
  const height = () => tile.mesh.geometry.attributes.position.getY(16*33+16);
  const before = height();
  terrain.lastSplit = '0,0,0';
  terrain.desired.add(key);
  terrain.tiles.set(key, tile);
  const sent = [];
  const worker = { postMessage(msg) { sent.push(msg); } };
  terrain.inflight = new Map();
  terrain.pool = [worker];
  planet.craters = [{ x:32, z:32, r:6, d:2 }];
  terrain.refresh(32, 32, 10);
  terrain.update(0, 0);
  // Another hit arrives while the first rebuild is in progress.
  planet.craters.push({ x:32, z:32, r:8, d:4 });
  terrain.refresh(32, 32, 14);
  terrain.refresh(32, 32, 14);
  terrain.landed(worker, null);
  assert.equal(tile.mesh, original);
  assert.equal(terrain.pending, 1);
  terrain.update(0, 0);
  assert.equal(sent.length, 2);
  terrain.landed(worker, chunkData(planet, 0, 0, 0));
  assert.notEqual(tile.mesh, original);
  assert(Math.abs(height() - before + 4) < .001);
  assert.equal(terrain.parent.children.length, 1);
  assert.equal(terrain.pending, 0);
  planet.craters = [];
  const field = new GrassField(planet);
  const empty = new Float32Array(0);
  // A tiny area of meadow with flowers, surrounded by pavement.
  field.patch = function (i, j, far) {
    const data = j || i < 0 || i > 3 ? empty : new Float32Array([
      i * 10, 0, 1, 0, .4, .03, .3, .5, .2, .3, .2,
      i * 10, 0, 2, 0, .6, .05, .1, far ? .3 : 2, .4, .3, .2,
    ]);
    return this.remember(i + ',' + j + (far ? 'f' : 'n'), data);
  };
  function move(x) {
    for (let i = 0; i < 50; i++) {
      field.update(x, 5, 1/60);
      if (field.at) break;
    }
    if (!field.at) throw new Error('Meadow did not settle');
    return field.layers.map(({ geo, mesh }) => {
      if (mesh.visible !== !!geo.instanceCount) throw new Error('Empty field submitted');
      const values = [];
      for (let i = 0; i < geo.instanceCount; i++) {
        if (!(geo.attributes.aShape.getX(i) > 0)) throw new Error('Zero-sized blade');
        values.push(geo.attributes.aPos.getX(i));
      }
      return values.sort((a,b) => a-b);
    });
  }
  const grass = [move(15), move(35), move(240), move(15)];
  // A distant group must preserve every instance and every facade. Approaching
  // or changing the floating origin must restore the original transforms.
  const city = new CityView(planet), c = city.city;
  const far = [c.cx + c.R + 12000, c.h, c.cz];
  for (let k = 0; k < 500 && !city.done; k++) city.update(far, 0, 25);
  for (let k = 0; k < city.patches.size; k++) city.update(far, 1);
  city.group.updateMatrixWorld(true);
  let full = 0, distant = 0, facades = 0;
  for (const p of city.patches.values()) {
    if (p.detail.visible || !p.skyline?.visible) throw new Error('Missing distant skyline');
    const totals = group => {
      let n = 0;
      group.traverse(m => {
        if (!m.isInstancedMesh || (!m.userData.skyline && group === p.detail)) return;
        n += m.count;
        const attr = m.geometry.attributes.aCity;
        if (attr && attr.count !== m.count) throw new Error('Facade count mismatch');
        if (attr && group === p.skyline) facades += attr.count;
      });
      return n;
    };
    if (totals(p.detail) !== totals(p.skyline)) throw new Error('Skyline lost a building');
    for (const sector of p.detail.children) full += sector.children.length;
    distant += p.skyline.children.length;
  }
  city.update([c.cx, c.h, c.cz], 0);
  city.group.position.x -= 256;
  city.group.updateMatrixWorld(true);
  const nearby = [...city.patches.values()].filter(p => p.detail.visible);
  for (const p of nearby) {
    if (p.skyline.visible) throw new Error('Overlapping skyline');
    for (const s of p.detail.children) if (!s.matrixWorld.equals(city.group.matrixWorld)) {
      throw new Error('Stale city transform');
    }
  }
  return { calls, grass, full, distant, facades, near: nearby.length };
}

async function checkLiftWash() {
  const { Matrix4, Euler, Group } = await import('three');
  const { LiftWash } = await import('../js/render/lift-wash.js');
  const { TYPES } = await import('../js/gen/vehicles.js');
  const { liftPods, hoverGap } = await import('../js/gen/hover.js');
  const wash = new LiftWash(new Group()), mat = new Matrix4();
  for (const type of [TYPES.speeder, TYPES.truck]) {
    const pods = liftPods(type);
    for (const loaded of [false, true]) {
      const v = { pos: [11, 30, 12], roll: .36, pitch: .12, facing: 1.7, speed: 24 };
      const dx = loaded ? .14 : Math.sin(v.facing)*Math.tan(v.pitch);
      const dz = loaded ? -.1 : Math.cos(v.facing)*Math.tan(v.pitch);
      const road = (x,z) => 30 + dx*(x-11) + dz*(z-12);
      wash.surface = (x,y,z) => loaded ? {h:road(x,z), dx, dz} : null;
      const chassis = new Matrix4().makeRotationFromEuler(new Euler(v.roll,v.facing-Math.PI/2,v.pitch,'YZX'));
      chassis.setPosition(11,30+hoverGap,12);
      wash.begin(.016);
      wash.draw(pods,chassis,v,8);
      wash.end();
      assert.equal(wash.mesh.count,3*pods.length);
      // All corners need clearance, including the downhill side of a turn.
      for (let i=2; i<wash.mesh.count; i+=3) {
        wash.mesh.getMatrixAt(i,mat);
        const e=mat.elements;
        for (const u of [-.5,.5]) for (const w of [-.5,.5]) {
          const at=k=>e[12+k]+e[k]*u+e[4+k]*w;
          const clearance=at(1)-road(at(0),at(2));
          assert(Math.abs(clearance-(loaded ? .038 : .065))<1e-5);
        }
      }
      wash.begin(.016);
      wash.draw(pods,chassis,{...v,air:true},8);
      assert.equal(wash.mesh.count,2*pods.length);
    }
  }
}
await checkLiftWash();
const result = await checkRendering();
hooks.deregister();
assert.deepEqual(result.grass[0], [[0,10,20,30], [], [0,10,20,30]]);
assert.deepEqual(result.grass[1], [[10,20,30], [0,0], [10,20,30]]);
assert.deepEqual(result.grass[2], [[], [], []]);
assert.deepEqual(result.grass[3], result.grass[0]);
assert(result.facades && result.near && result.distant < result.full / 2);
console.log('Mesh simplification, aircraft, crater refresh, grass packing and distant city checks passed', result);
