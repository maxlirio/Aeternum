import assert from 'node:assert/strict';
import { kitOf, fit, fitted, buy, itemsOf } from '../js/game/service.js';
import { ARMS } from '../js/gen/weapons.js';

const legacy = {
  kit: { owned: { maul: 1, pistol: 1 }, loadout: { primary: 'rifle', melee: 'maul', sidearm: 'pistol' } },
};
const kit = kitOf(legacy);
assert.deepEqual(fitted(kit).mounts, ['rifle', 'pistol', null]);
assert.ok(kit.owned.maul);
assert.ok(fit(kit, 'primary', 'maul'));
assert.ok(!fit(kit, 'melee', 'rifle'));
assert.ok(!fit(kit, 'sidearm', 'maul'));
assert.ok(!fit(kit, 'primary', 'knife'));
assert.ok(fit(kit, 'melee', 'knife'));
assert.ok(fit(kit, 'sidearm', 'knife'));
assert.deepEqual(fitted(kitOf(legacy)).mounts, ['maul', 'knife', 'pistol']);
assert.ok(fit(kit, 'sidearm', null));
assert.deepEqual(fitted(kit).mounts, ['maul', null, 'pistol']);
assert.deepEqual(fitted(kit).weapons, ['maul', 'pistol']);
assert.ok(buy(kit, { credits: 1e6 }, 'revolver', 'sidearm').ok);
assert.deepEqual(fitted(kit).mounts, ['maul', 'revolver', 'pistol']);
assert.ok(fit(kit, 'primary', null));
assert.equal(fitted(kit).hand, 'revolver');
assert.ok(!fit(kit, 'melee', 'b_vibro_knife'));
kitOf(legacy, [{ id: 'b_vibro_knife', n: 1 }]);
assert.ok(fit(kit, 'melee', 'b_vibro_knife'));
assert.ok(fit(kit, 'sidearm', 'knife'));
assert.deepEqual(fitted(kit).mounts, [null, 'knife', 'b_vibro_knife']);
const starter = kitOf({});
assert.deepEqual(fitted(starter).mounts, ['rifle', null, 'knife']);
const orphan = kitOf({ kit: { owned: { spear: 1 }, loadout: { melee: 'spear' } } });
assert.deepEqual(fitted(orphan).mounts, ['spear', null, null]);
const catalogue = (slot) => new Set(itemsOf(slot).map((item) => item.id));
const back = catalogue('primary'),
  left = catalogue('melee');
assert.deepEqual(left, catalogue('sidearm'));
for (const id of Object.keys(ARMS)) assert.notEqual(back.has(id), left.has(id), id);
console.log(
  'Carry slots, migration and ownership passed.',
  back.size,
  'back weapons and',
  left.size,
  'compact weapons.'
);
