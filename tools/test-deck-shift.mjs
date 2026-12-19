import assert from 'node:assert/strict';
import layouts from '../assets/ships/capital.json' with { type: 'json' };
import { DEPARTMENTS, workDeck, lineCrew, runLine, PERIOD } from '../js/gen/work-decks.js';
import { manifest, deskAction, transact } from '../js/sim/deck-shift.js';
import { DUTY } from '../js/gen/voyages.js';

export function testDeckShift() {
  for (const model of Object.keys(DUTY)) {
    const L = layouts[model + '_decks'],
      D = workDeck(model, L);
    assert.ok(DEPARTMENTS[model] && D.room);
    assert.ok(D.slots.includes('typing'), model + ' has a manned console');
    const intersects = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
    for (const box of D.fixtures) {
      assert.ok(!L.props.some((p) => p.room === box.room && intersects(p, box)), model + ' fixtures');
      assert.ok(!L.ramps.some((r) => intersects(r, box)), model + ' stairs');
      for (const d of L.doors.filter((q) => q.rooms.includes(box.room) && q.y === L.deck)) {
        const dx = d.axis === 'x' ? d.width / 2 : 0.34,
          dz = d.axis === 'z' ? d.width / 2 : 0.34;
        assert.ok(!intersects(box, { x0: d.x - dx, x1: d.x + dx, z0: d.z - dz, z1: d.z + dz }), model + ' hatch');
      }
    }
    let last,
      count = 0;
    for (let i = 0; i <= 60 * PERIOD; i++) {
      const line = runLine(D, i / 60),
        h = line.handler;
      if (last) {
        if (line.completed !== last.completed) count++;
        assert.ok(Math.abs(h.z - last.handler.z) < 0.025, model + ' continuous stride');
        if (line.t > 0.03 && line.t < 20)
          assert.ok(
            Math.hypot(...['x', 'y', 'z'].map((k) => line.parcel[k] - last.parcel[k])) < 0.037,
            model + ' continuous load',
          );
      }
      last = line;
      for (const q of lineCrew(D, line)) {
        const body = { x0: q.x - 0.28, x1: q.x + 0.28, z0: q.z - 0.28, z1: q.z + 0.28 };
        assert.ok(
          !D.fixtures.concat(L.props).some((p) => Math.abs(p.y - q.y) < 0.2 && intersects(p, body)),
          model + ' post clear of machinery',
        );
      }
    }
    assert.equal(count, 1);
    const P = { credits: 0, inventory: [] },
      state = (t = 10) => manifest(D, t, P, { mode: 'load' });
    const act = (kind) => transact(D, state(), P, kind);
    assert.equal(deskAction(D, state(), D.x + 3, D.z + 8.5).type, 'take');
    act('buy');
    assert.equal(state().stock, 3);
    act('take');
    assert.equal(state().stock, 2);
    const order = state().order;
    act('take');
    assert.equal(state().stock, 2);
    const restored = JSON.parse(JSON.stringify(P));
    assert.deepEqual(manifest(D, 40, restored, {}).order, order);
    assert.equal(deskAction(D, state(), D.desk.x, D.desk.z - 1).type, 'deliver');
    assert.ok(!deskAction(D, state(), D.door.x - D.desk.dir * 0.2, D.door.z));
    act('deliver');
    act('deliver');
    assert.equal(P.credits, order.pay);
    P.credits = 200;
    act('buy');
    assert.equal(P.inventory[0].id, D.spec.product);
    act('take');
    act('return');
    assert.equal(state().stock, 0);
    act('buy');
    assert.equal(P.inventory[0].n, 1);
    assert.equal(state(10 + PERIOD).stock, 1);
    assert.equal(state(10000).stock, 3);
    P.inventory = [{ id: 'plate', n: 20 }];
    const before = P.credits;
    transact(D, state(10000), P, 'buy');
    assert.equal(P.credits, before);
  }
  const M = layouts.meridian_decks;
  assert.ok(M.rooms.filter((r) => r.label.startsWith('transit cabin')).length === 6);
  const links = new Set([0]);
  for (const _ of M.rooms)
    for (const {
      rooms: [a, b],
    } of M.doors)
      if (links.has(a) || links.has(b)) {
        links.add(a);
        links.add(b);
      }
  assert.ok(M.rooms.every((r) => links.has(r.i)));
}
