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
    cast.terrain = { floor: () => 0 };
    const eye = new T.Vector3(0, 1.6, 0);
    const residents = Array.from({length: 10}, (_, i) => {
      const id = 'resident-' + i;
      return { id, age: 30, person: { id, gender: i % 2 ? 'woman' : 'man' }, pos: [i - 4,0,3], facing: 0 };
    });
    const update = list => cast.update(list, 1/30, eye, () => ({suit: 0x406080}));
    const subjects = residents.slice(0, 4);
    update(subjects);
    const originals = subjects.map(a => cast.assigned.get(a.id).actor);
    const clips = ['death_front','death_back','dying','dazed'];
    let lowDetail = 0, changed = 0;
    for (const t of [0, .1, .5, 1, 2, 3, 4, 5, 6, 10]) {
      subjects.forEach((agent, i) => {
        agent.activity = i === 3 ? 'hurt, on the ground' : 'dead';
        agent.pose = 'lie';
        agent.clip = {id: clips[i], t};
      });
      lowDetail += update(residents).length;
      changed += subjects.filter((a,i) => cast.assigned.get(a.id)?.actor !== originals[i] || !originals[i].visible).length;
    }
    const heights = originals.map(a => a.getObjectByName('head').getWorldPosition(new T.Vector3()).y);
    subjects[3].clip = { id: 'get_up', t: 4, w: 1 };
    update(residents);
    const recovering = cast.assigned.get(subjects[3].id)?.actor === originals[3];
    update([]);
    return { motions: cast.duels.map(d => d.name), lowDetail, changed, heights, recovering, released: cast.assigned.size === 0 };
  });
  assert.deepEqual(result.motions, ['td_fight']);
  assert.equal(result.lowDetail, 0);
  assert.equal(result.changed, 0);
  // The fourth subject is sitting up dazed. Only the three fatal takes end prone.
  assert.ok(result.heights.slice(0, 3).every(y => y > 0 && y < .58), JSON.stringify(result.heights));
  assert.ok(result.heights[3] > 0 && result.heights[3] < 1, 'dazed resident should still be down');
  assert.ok(result.recovering && result.released);
  console.log('Resident fall, appearance, recovery and release checks passed.', result);
} finally {
  await browser.close();
}
