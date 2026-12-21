// Use tools/serve.py on the local game and Playwright with Chrome. A blank
// model viewer exercises the game's real skeleton without opening a save.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.route('**/draw-check', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>',
    })
  );
  await page.goto(new URL('/draw-check', process.argv[2] || 'http://127.0.0.1:8517').href);
  const data = await page.evaluate(async () => {
    const { Vector3: V, Quaternion: Q } = await import('three');
    const { loadAdventurer } = await import('/js/player/adventurer.js');
    const { lookOf } = await import('/js/game/outfits.js');
    const { itemsOf } = await import('/js/game/service.js');
    const { ARMS, ARMS_BY_MODEL: M } = await import('/js/gen/weapons.js');
    const a = await loadAdventurer('./assets/soldier.glb', lookOf('warden'));
    a.planet = {};
    const root = a.object,
      B = (n) => root.getObjectByName(n),
      P = (n) => B(n).getWorldPosition(new V());
    const seen = new Set(),
      results = [];
    for (const { id } of itemsOf('primary')) {
      const m = M[ARMS[id].adv];
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      a.setHeld(null, true);
      a.setLoadout({ primary: id });
      const g = B('carried_' + id);
      a.setHeld(id);
      const source = a.heldObject();
      for (let i = 0; i < 500 && (!g.userData.ready || !source.userData.ready); i++)
        await new Promise((r) => setTimeout(r, 10));
      if (!source.userData.ready || !g.userData.ready) throw Error('Model failed ' + id);
      let last = null,
        prev = null;
      const s = { id, bend: 0, step: 0, turn: 0, rise: 0, error: 0, grip: 0 };
      for (let i = 0; i <= 76; i++) {
        a.update(1 / 60, 0, true);
        const sh = P('upperarm_r'),
          el = P('lowerarm_r'),
          wr = P('hand_r'),
          pm = P('middle_01_r');
        const fore = wr.clone().sub(el),
          palm = pm.clone().sub(wr);
        const gun = g.visible ? g : source;
        const q = gun.getWorldQuaternion(new Q());
        if (i > 0 && i < 69) s.bend = Math.max(s.bend, Math.round((180 / Math.PI) * palm.angleTo(fore)));
        if (last) s.step = Math.max(s.step, Math.round(el.distanceTo(last) * 1000));
        if (prev) s.turn = Math.max(s.turn, Math.round((q.angleTo(prev) * 180) / Math.PI));
        if (i < 30) s.rise = Math.max(s.rise, Math.round(1000 * (el.y - sh.y)));
        if (i === 27) {
          const at = gun.localToWorld(new V(...m.grip));
          s.grip = Math.round(1000 * pm.distanceTo(at));
          s.error = Math.round(1000 * at.distanceTo(B('mount_0').getWorldPosition(new V())));
        }
        last = el;
        prev = q;
      }
      if (!a.weaponReady(id)) throw Error('Unfinished ' + id);
      results.push(s);
    }
    return results;
  });
  console.log(data.length, 'models');
  for (const key of ['bend', 'step', 'turn', 'rise', 'error', 'grip'])
    console.log(
      key,
      data
        .sort((a, b) => (key === 'rise' ? -1 : 1) * (b[key] - a[key]))
        .slice(0, 6)
        .map((d) => d.id + ' ' + d[key])
        .join(', ')
    );
  assert.ok(
    data.every((s) => s.rise > 150 && s.error < 2 && s.grip < 60 && s.bend <= 50 && s.step < 65 && s.turn < 25)
  );
} finally {
  await browser.close();
}
