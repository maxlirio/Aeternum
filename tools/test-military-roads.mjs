// node tools/test-military-roads.mjs
import assert from 'node:assert/strict';
import { HOMEWORLD } from '../js/core/address.js';
import { makePlanet } from '../js/gen/planet.js';
import { getSettlement } from '../js/gen/settlement.js';
import { trafficNear } from '../js/gen/traffic.js';
import { TYPES } from '../js/gen/vehicles.js';
import { MilitaryRoads } from '../js/sim/military-roads.js';
import { RoadLife } from '../js/sim/roadlife.js';

const R = new MilitaryRoads();
R.set([{ axis: Math.PI / 4, x: 0, z: 0 }], null);
assert(R.hit(-400, 0, 400, 0) > 0.35 && R.hit(-400, 0, 400, 0) < 0.4);
assert.equal(R.hit(-400, 125, 400, 125), Infinity);
assert.equal(R.hit(92, 92, 92, 92), Infinity);
const front = { x: 1000, z: 500, dir: Math.PI / 2 };
R.set([], front);
assert.equal(R.hit(1150, 500, 1150, 500), 0); // rally
assert.equal(R.hit(1000, 710, 1000, 710), 0); // defensive line
assert.equal(R.hit(1150, 660, 1150, 660), Infinity);

const at = { x: 0, z: 0, ux: 0, uz: 1 };
R.set([], null, [at]);
const car = { id: 'tr:x:1', speed: 15, type: 'sedan', pos: [0, 0, -80], facing: 0 };
const path = [car.pos, [0, 0, -60], [100, 0, -60]];
assert.equal(R.gap({ ...car, trip: { pts: path }, next: 1 }, TYPES.sedan), Infinity); // turns away
const bend = [
  [-20, 0, -50],
  [0, 0, -50],
  [0, 0, 80],
];
assert(R.gap({ ...car, pos: bend[0], trip: { pts: bend }, next: 1 }, TYPES.sedan) < 42);
assert(R.gap({ ...car, pos: bend[2], link: bend, dir: -1, next: 1 }, TYPES.sedan) < 50);
assert.equal(R.gap({ ...car, pos: [0, 0, 10] }, TYPES.sedan), Infinity); // exit
// Drop announced at short notice, followed by a stalled frame.
const late = new RoadLife();
late.closures = R;
late.now = 0;
late.step(0, [{ ...car, pos: [0, 0, -40], speed: 24 }], [], 0);
late.now = 1.25;
const heldAt = -40 + (late.now - late.delayOf(car.id)) * 24;
assert(heldAt >= -40 && heldAt < -29 - TYPES.sedan.L / 2);
late.step(1.25, [{ ...car, pos: [0, 0, heldAt], speed: 24 }], [], late.now);
assert(Math.abs(heldAt - (-40 + (late.now - late.delayOf(car.id)) * 24)) < 1e-6);

for (const hz of [15, 30, 60, 120]) {
  const life = new RoadLife();
  life.closures = R;
  const speed = 24;
  let last = -125,
    stopped;
  for (let k = 0; k <= hz * 17; k++) {
    const t = k / hz;
    life.now = t;
    const z = -125 + (t - life.delayOf(car.id)) * speed;
    assert(z >= last - 1e-6 && z - last <= speed / hz + 0.001);
    if (t < 10) assert(z < -29 - TYPES.truck.L / 2);
    if (t === 9) stopped = z;
    if (t === 10) {
      assert(Math.abs(stopped - z) < 0.01 && life.rateOf(car.id) < 0.001);
      R.set([], null);
    }
    life.step(1 / hz, [{ ...car, type: 'truck', speed, pos: [0, 0, z] }], [], t);
    last = z;
  }
  assert(last > 0);
  R.set([], null, [at]);
}

// Exercise the generated graph, including corners and both kerbs.
// Regular traffic queries must stay independent of the live closure state.
const p = makePlanet([0xc0ffee, 0xb0a7e5], HOMEWORLD),
  s = getSettlement(p, 0, 0);
const scan = (t, r) => trafficNear(p, s, t, s.cx, s.cz, 6000, null, r);
const f = { x: s.cx + 210, z: s.cz, dir: 0 };
R.set([], f);
const crosses = ({ trip }) =>
  trip?.pts?.some((a, i, P) => i && R.hit(P[i - 1][0], P[i - 1][2], a[0], a[2], 3) < Infinity);
const initial = scan(120),
  before = new Map(initial.map((v) => [v.id, v]));
const detour = scan(120, R);
assert(!detour.some(crosses));
const routed = detour.filter((v) => v.trip?.pts && crosses(before.get(v.id)));
assert(routed.length > 0);
for (const v of routed) assert.deepEqual(v.trip.B, before.get(v.id).trip.B);
assert.deepEqual(scan(120), initial);
// Activate the same front during existing trips. No snaps to a new route,
// no replacement of moving cars with parked ones and no jump on reopening.
const live = new MilitaryRoads();
let last = scan(120, live);
for (const open of [false, true]) {
  live.set([], open ? null : f);
  const cars = scan(120, live);
  for (let i = 0; i < cars.length; i++) {
    assert.equal(cars[i].id, last[i].id);
    assert.deepEqual(cars[i].pos, last[i].pos);
  }
  last = cars;
}
const held = detour.find((v) => !v.trip?.pts && crosses(before.get(v.id)));
assert(held);
R.set([], null);
const resumed = scan(120.1, R).find((v) => v.id === held.id);
assert.deepEqual(resumed.pos, held.pos);
console.log(
  'Rotated bases, rally points, bends, stop and restart, and ' + routed.length + ' real street detours passed.'
);
