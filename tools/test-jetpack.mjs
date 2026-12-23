import assert from 'node:assert/strict';
import { Controller } from '../js/player/controller.js';
import { kitOf, fit, fitted } from '../js/game/service.js';

// Issue the new equipment to existing saves without replacing an equipped rifle.
const kit = kitOf({ kit: { owned: { rifle: 1, pistol: 1 }, loadout: { primary: 'rifle', sidearm: 'pistol', melee: 'knife' } } });
assert.equal(fitted(kit).hand, 'rifle');
assert.ok(!fit(kit, 'sidearm', 'jetpack'));
assert.ok(fit(kit, 'primary', 'jetpack'));
assert.deepEqual(fitted(kit).mounts, [null, 'pistol', 'knife']);
assert.deepEqual(fitted(kit).weapons, ['pistol', 'knife']);
assert.equal(fitted(kit).hand, 'pistol');
assert.equal(fitted(kit).jetpack, true);
assert.ok(fit(kit, 'primary', 'rifle') && !fitted(kit).jetpack);

function jump(jetpack, hold, ceiling = Infinity, hz = 120) {
  const world = { groundAt: () => ({ h: 0 }), ceilingAt: () => ceiling, resolve: (x, z) => [x, z] };
  const actor = new Controller(world, [0, 0, 0]);
  actor.grounded = true;
  actor.grabWall = actor.grabForm = () => false;
  let peak = 0, lowest = 1, landing = 0;
  for (let i = 0; i < 8 * hz; i++) {
    const held = i / hz < hold;
    actor.frame();
    actor.step(1 / hz, { jetpack, jump: i === 0, jumpHeld: held, fwd: 0, right: 0, yaw: 0 });
    if (!held) assert.ok(actor.thrust < 1);
    assert.ok(actor.pos[1] + 1.8 <= ceiling + .001);
    assert.ok(actor.fuel >= 0 && actor.fuel <= 1);
    peak = Math.max(peak, actor.pos[1]);
    lowest = Math.min(lowest, actor.fuel);
    landing = Math.max(landing, actor.landed);
  }
  assert.ok(actor.grounded && !actor.thrust && actor.fuel === 1);
  return { peak, lowest, landing };
}
const ordinary = jump(false, 2);
assert.deepEqual(jump(true, .1), ordinary);
assert.ok(ordinary.peak < .8);
const short = jump(true, .5);
assert.ok(short.peak > ordinary.peak && short.lowest > .6 && short.landing < 9);
assert.ok(jump(true, 2, 3).peak <= 1.201);
for (const hz of [60, 120]) {
  const full = jump(true, 3, Infinity, hz);
  assert.ok(full.lowest < .001 && full.peak > 7 && full.peak < 9.5 && full.landing < 9);
  console.log(hz, full);
}
