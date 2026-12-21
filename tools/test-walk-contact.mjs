import assert from 'node:assert/strict';
import { makePlanet } from '../js/gen/planet.js';
import { HOMEWORLD } from '../js/core/address.js';
import { CHUNK, CHUNK_RES } from '../js/core/units.js';
import { getSettlement } from '../js/gen/settlement.js';
import { chunkFloor } from '../js/gen/chunk.js';
import { CollisionWorld } from '../js/player/collision.js';
import { streetFrame } from '../js/gen/street-frame.js';
import { Controller } from '../js/player/controller.js';

const planet = makePlanet([0xc0ffee, 0xb0a7e5], HOMEWORLD);
const s = getSettlement(planet, 0, 0);
let open = false;
const w = new CollisionWorld(planet, s, () => open);
w.flora = false;
const grid = new Float32Array(3 * (CHUNK_RES + 1) ** 2);
const step = CHUNK / CHUNK_RES;
grid[1] = 1;
grid[4] = 3;
grid[3 * (CHUNK_RES + 1) + 1] = 5;
grid[3 * (CHUNK_RES + 2) + 1] = 11;
assert.equal(chunkFloor(grid, 0.25 * step, 0.25 * step), 2.5);
assert.equal(chunkFloor(grid, 0.75 * step, 0.75 * step), 7.5);
assert.equal(chunkFloor(grid, 0.5 * step, 0.5 * step), 4);
assert.equal(chunkFloor(grid, CHUNK, CHUNK), 0);

const road = s.roads.find((r) => streetFrame(r).length > 30);
const frame = streetFrame(road),
  [x, z] = s.toWorld(...frame.at(frame.length / 2));
const deck = w.groundAt(x, z, s.h).h;
w.terrainFloor = () => deck - 4;
assert.equal(w.walkGround(x, z, deck - 2).h, deck);
w.terrainFloor = () => deck + 0.28;
const walker = new Controller(w, [x, deck - 0.18, z]);
walker.step(1 / 120, { yaw: 0, fwd: 0, right: 0 });
assert.ok(Math.abs(walker.pos[1] - deck - 0.28) < 1e-5);
w.terrainFloor = () => null;
assert.equal(w.walkGround(x, z, deck).h, deck);

// Isolate one thin, rotated wall from unrelated town furniture. Exercise
// the real building and door solver in both directions and tangent to it.
const b = s.buildings.find((q) => q.w > 4 && q.d > 4);
const y = w.baseOf(b);
const at = (u, v) => s.toWorld(b.O[0] + u * b.ex[0] + v * b.ez[0], b.O[1] + u * b.ex[1] + v * b.ez[1]);
const wall = [0, 1.98, b.w, 2.02, 0, 2.8, -1];
w.near = () => [b];
w.formAt = w.pileAt = () => null;
w.cols.set(b.key, { walls: [wall], props: [], soft: [] });
const walk = (u, v, a, c) => w.toB(b, ...w.walkMove(...at(u, v), y, ...at(a, c)));
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' expected ' + b);
close(walk(1, 1, 1, 3)[1], 1.66);
close(walk(1, 3, 1, 1)[1], 2.34);
const slide = walk(1, 1, 3, 3);
close(slide[0], 3);
close(slide[1], 1.66);
const [ax, az] = at(1, 1.56);
w.bodies = [[ax, y, az]];
close(walk(1, 1.66, 1, 1.7)[1], 1.66);
w.bodies = [];
wall[6] = 1;
close(walk(1, 1, 1, 3)[1], 1.66);
open = true;
close(walk(1, 1, 1, 3)[1], 3);
console.log('Terrain triangles, road support, crowd push, thin walls, wall slides and doors passed.');
