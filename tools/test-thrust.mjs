// Use tools/serve.py on the local game and Playwright with Chrome. A blank
// model viewer exercises the game's real skeleton without opening a save.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.route('**/thrust-check', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>',
    })
  );
  await page.goto(new URL('/thrust-check', process.argv[2] || 'http://127.0.0.1:8517').href);
  const hits = await page.evaluate(async () => {
    const { Vector3 } = await import('three');
    const { loadAdventurer } = await import('/js/player/adventurer.js');
    const { lookOf } = await import('/js/game/outfits.js');
    const { clearDamage, leaveWound, restoreWounds, stabContact } = await import('/js/render/impact-wear.js');
    const [fighter, victim] = await Promise.all(['warden', 'breacher'].map((look, i) =>
      loadAdventurer('./assets/soldier.glb', lookOf(look), null, i ? 204 : 183)
    ));
    const body = victim.object;
    body.rotation.y = Math.PI;
    for (const actor of [fighter, victim]) {
      actor.planet = {};
      actor.setContact({ walker: true, floor: () => 0, solid: () => false });
    }
    async function equip(actor, id) {
      actor.setHeld(id, true);
      const prop = actor.heldObject();
      for (let i = 0; i < 500 && !prop.userData.ready; i++) await new Promise(r => setTimeout(r, 10));
      if (!prop.userData.ready) throw Error('Missing weapon ' + id);
    }
    function step(frames) {
      for (let i = 0; i < frames; i++) {
        fighter.object.position.y = body.position.y = 0;
        fighter.update(1 / 60, 0, true);
        victim.update(1 / 60, 0, true);
      }
    }
    await equip(victim, 'b_combat_knife');
    const hits = [];
    let deep;
    async function strike(id, sequence, distance) {
      await equip(fighter, id);
      body.position.z = distance;
      step(60);
      const contact = strike => {
        const wound = strike.wound;
        hits.push([id, sequence, wound?.mark?.kind ?? 'blunt', !!wound?.exit]);
        if (wound?.exit && !deep) {
          deep = wound;
          // Shorten this exact path to stop just inside the first surface.
          const model = fighter.heldObject(), meta = model.userData.meta;
          const tip = meta.tip;
          const point = new Vector3(...wound.p).addScaledVector(new Vector3(...wound.d), .012);
          meta.tip = model.worldToLocal(point).toArray();
          const short = stabContact(body, model);
          meta.tip = tip;
          if (!short?.wound?.mark || short.wound.exit) throw Error('Bad shallow contact');
        }
        return true;
      };
      contact.model = () => body;
      const root = fighter.object;
      const foot = side => root.getObjectByName('foot_' + side).getWorldPosition(new Vector3());
      const lead = id.startsWith('b_') ? 'r' : 'l';
      const rear = lead === 'r' ? 'l' : 'r';
      const start = foot(lead), planted = foot(rear);
      if (id === 'q_spear') {
        const tip = root.worldToLocal(fighter.muzzle());
        if (Math.abs(tip.x) > .35 || tip.z < .9) throw Error('Spear lost the line in guard');
      }
      if (!fighter.melee(id, contact, sequence)) throw Error('No attack ' + id);
      let advance = 0, drift = 0;
      for (let i = 0; i < 80; i++) {
        step(1);
        advance = Math.max(advance, foot(lead).z - start.z);
        drift = Math.max(drift, Math.abs(foot(rear).z - planted.z));
      }
      // On a flat surface the back foot stays planted, and the lead
      // foot must gather again. Only the long finisher gets a full step.
      if (drift > .02 || Math.abs(foot(lead).z - start.z) > .02 || advance < .03)
        throw Error('Bad footing ' + [id, sequence, advance, drift]);
      if (id === 'q_spear' && (distance > 2 ? advance < .18 : advance > .09))
        throw Error('Spear step ignored distance ' + advance);
    }
    for (let i = 0; i < 4; i++) await strike('q_spear', i, 1.27);
    await strike('q_spear', 3, 3); // Out of reach, must not add a hit.
    await strike('q_staff', 0, 1.22);
    for (let i = 0; i < 4; i++) await strike('b_greatsword', i, i === 1 ? 1.09 : 1.25);
    await strike('b_energy_sword', 1, 1.04);
    // The shorter blade should only reach the far side at close range.
    await strike('b_cutlass', 1, 1.04);
    await strike('b_cutlass', 1, .86);

    // A pooled character must keep the hit through the fall, lose it on
    // reassignment and regain it only for the same victim.
    const panel = body.getObjectByName(deep.mark.panel), original = panel.material;
    const owner = {};
    leaveWound(body, owner, deep);
    const marked = panel.material;
    victim.die('death_front');
    step(180);
    if (marked === original || panel.material !== marked) throw Error('Lost wound on death');
    clearDamage(body);
    restoreWounds(body, {});
    if (panel.material !== original) throw Error('Hit leaked to another victim');
    restoreWounds(body, owner);
    if (panel.material === original) throw Error('Lost wound on reassignment');
    return hits;
  });
  console.log(hits);
  assert.deepEqual(hits, [
    ['q_spear', 0, 'puncture', true],
    ['q_spear', 1, 'blunt', false],
    ['q_spear', 2, 'blunt', false],
    ['q_spear', 3, 'puncture', true],
    ['q_staff', 0, 'blunt', false],
    ['b_greatsword', 0, 'blunt', false],
    ['b_greatsword', 1, 'puncture', true],
    ['b_greatsword', 2, 'blunt', false],
    ['b_greatsword', 3, 'blunt', false],
    ['b_energy_sword', 1, 'puncture', true],
    ['b_cutlass', 1, 'puncture', false],
    ['b_cutlass', 1, 'puncture', true],
  ]);
} finally {
  await browser.close();
}
