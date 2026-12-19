// Run with Playwright and Chrome against a local server. No save is opened.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.route('**/street-check', r => r.fulfill({ contentType: 'text/html', body:
    '<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>' }));
  await page.goto(new URL('/street-check', process.argv[2] || 'http://127.0.0.1:8517').href);
  const result = await page.evaluate(async () => {
    const T = await import('three');
    const { loadAdventurer } = await import('/js/player/adventurer.js');
    const { StreetCast } = await import('/js/render/street-cast.js');
    const actor = await loadAdventurer('./assets/soldier.glb');
    const cast = new StreetCast(new T.Group());
    await cast.prepare(actor.streetClips);
    const { ARMS } = await import('/js/gen/weapons.js');
    const failures = [], eye = new T.Vector3(0, 1.4, 2);
    let samples = 0;
    function check(root, label, open = false) {
      for (const side of ['l', 'r']) {
        const chain = name => [1, 2, 3].map(i => root.getObjectByName(name + '_0' + i + '_' + side));
        // Measure in the parent joint frame, independently of body scaling,
        // wrist orientation, and the directions of the rig's local axes.
        function bends(name) {
          const [, middle, tip] = chain(name);
          const a = middle.position.clone().normalize();
          const b = tip.position.clone().normalize();
          const deg = T.MathUtils.radToDeg;
          return [deg(a.angleTo(b.clone().applyQuaternion(middle.quaternion))),
            deg(b.angleTo(b.clone().applyQuaternion(tip.quaternion)))];
        }
        const [base, end] = bends('thumb');
        if (!(base <= 56 && end <= 55)) failures.push({ label, side, base, end });
        if (open) for (const finger of ['index', 'middle', 'ring', 'pinky']) {
          const [, curl] = bends(finger);
          if (!(curl < 35)) failures.push({ label, side, finger, curl });
        }
        samples++;
      }
    }

    const residents = ['woman', 'man'].map((gender, i) => ({
      id: gender, person: { id: gender, gender }, age: 32, workwear: 'crew',
      pos: [i, 0, 0], facing: 0, remaining: 20,
    }));
    // Include returns to idle. A mixer may skip an unchanged finger track.
    for (const task of ['idle', 'walk', 'caucus', 'ledger', 'typing', 'carry', 'coffee', 'meal', 'idle']) {
      for (let i = 0; i < 24; i++) {
        for (const a of residents) {
          a.task = task === 'walk' || task === 'idle' ? null : task;
          a.moving = task === 'walk';
          a.elapsed = 2 + i / 30;
          a.exchange = task === 'caucus' ? { gesture: i / 23, nod: 0, beat: a.elapsed } : null;
        }
        cast.update(residents, 1 / 30, eye, () => ({ suit: 0x7588a0 }));
        if (i === 0 || i === 12 || i === 23) for (const a of residents) {
          check(cast.assigned.get(a.id).actor, task, !['carry', 'coffee', 'meal'].includes(task));
        }
      }
    }

    actor.planet = {};
    const models = new Set(Object.values(ARMS).map(w => w.adv).filter(Boolean));
    for (const id of models) {
      actor.setHeld(id, true);
      const gun = actor.heldObject();
      for (let i = 0; !gun.userData.ready && i < 400; i++) await new Promise(r => setTimeout(r, 10));
      if (!gun.userData.ready) throw Error('Missing model ' + id);
      actor.aimGun(1, 0);
      for (let i = 0; i < 40; i++) actor.update(1 / 30, 0, true);
      check(actor.object, id);
    }
    actor.setHeld(null, true);
    for (const guard of [false, true, false]) {
      actor.guard(guard);
      for (let i = 0; i < 10; i++) actor.update(1 / 30, 0, true);
      check(actor.object, guard ? 'guard' : 'empty', !guard);
    }
    // Use the live jab and cross clips against a standing resident.
    // A close strike should register once, and a short punch should miss.
    actor.guard(true);
    for (const fps of [20, 30, 60]) for (const distance of [.72, 1.55]) {
      const target = residents[0];
      target.facing = Math.PI;
      target.pos = [0, 0, distance];
      cast.update([target], 1 / 30, eye, () => ({ suit: 0x7588a0 }));
      for (let swing = 0; swing < 2; swing++) {
        let hits = 0;
        const touch = () => { hits++; return true; };
        touch.model = () => cast.assigned.get(target.id).actor;
        actor.melee('fists', touch);
        for (let i = 0; i < fps * 1.2; i++) {
          actor.update(1 / fps, 0, true);
          if (i === Math.round(.27 * fps)) check(actor.object, 'punch ' + swing);
        }
        if (hits !== (distance < 1 ? 1 : 0)) failures.push({ fps, distance, swing, hits });
      }
    }
    return { models: models.size, samples, failures };
  });
  assert.ok(result.models > 0);
  assert.deepEqual(result.failures, []);
  console.log(result.models, 'weapon models and', result.samples, 'hand samples passed.');
} finally {
  await browser.close();
}
