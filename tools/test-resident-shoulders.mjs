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
    const { women } = await import('/js/gen/resident-style.js');
    const residents = women.map((workwear, i) => {
      const id = 'fit-' + workwear;
      return { id, workwear, age: 32, person: { id, gender: 'woman' },
        pos: [i - 2.5, 0, 0], facing: 0, task: 'caucus' };
    });
    function sleeve(actor, side) {
      // Measure the visible edge outwards from the actual shoulder–elbow axis.
      const suffix = side > 0 ? '_l' : '_r';
      const joint = name => actor.getObjectByName(name + suffix).getWorldPosition(new T.Vector3());
      const start = joint('upperarm'), down = joint('lowerarm').sub(start);
      const length = down.length();
      down.normalize();
      const outward = new T.Vector3(-down.y, down.x, 0).normalize().multiplyScalar(side);
      const depth = outward.clone().cross(down);
      const p = new T.Vector3(), sleeve = [], torso = [];
      let upper = 0, elbow = 0;
      actor.traverse(m => {
        if (!m.isSkinnedMesh || !/^(Field\+|Tee$|Bomber\+|Officer$|Crew$|Gilet\+|Track\+)/.test(m.name)) return;
        const { position, skinWeight, skinIndex } = m.geometry.attributes;
        const arms = m.skeleton.bones.map(b => /arm/.test(b.name));
        for (let i = 0; i < position.count; i++) {
          if (side * position.getX(i) < .07) continue;
          m.getVertexPosition(i, p);
          m.localToWorld(p).sub(start);
          const t = down.dot(p) / length;
          const x = outward.dot(p), z = depth.dot(p);
          if (t > .24 && t < .45) upper = Math.max(upper, x);
          if (t > .74 && t < .91) elbow = Math.max(elbow, x);
          // The sleeves and torso are usually the same mesh. Use joint
          // weights to distinguish the panels below the shared armhole.
          if (t < .545 || t > .815 || x > 0 || Math.abs(z) > .07) continue;
          let weight = 0;
          for (let k = 0; k < 4; k++) {
            if (arms[skinIndex.getComponent(i, k)]) weight += skinWeight.getComponent(i, k);
          }
          if (weight > .72) sleeve.push({ x, t, z });
          else if (weight < .28) torso.push({ x, t, z });
        }
      });
      // Compare only points close in depth and height. A sleeve passing
      // in front of the chest is not necessarily intersecting it.
      let clearance = Infinity;
      for (const a of sleeve) for (const b of torso) {
        if (Math.abs(a.t - b.t) < .07 && Math.abs(a.z - b.z) < .016)
          clearance = Math.min(clearance, a.x - b.x);
      }
      return { upper, elbow, clearance };
    }

    const eye = new T.Vector3(0, 1.5, 2);
    const checks = [];
    for (const pose of ['caucus', 'idle', 'walk', 'ledger', 'gesture']) {
      for (const a of residents) {
        a.task = pose === 'gesture' ? 'caucus' : pose === 'idle' || pose === 'walk' ? null : pose;
        a.moving = pose === 'walk';
      }
      for (let i = 0; i <= 90; i++) {
        for (const a of residents) {
          a.elapsed = i / 30;
          a.exchange = pose === 'gesture' ? { gesture: Math.sin(Math.PI * i / 90), beat: a.elapsed, nod: 0 } : null;
        }
        cast.update(residents, 1 / 30, eye, () => ({ suit: 0x7588a0 }));
        if (i < 18 || i % 12 !== 6) continue;
        for (const a of residents) {
          const model = cast.assigned.get(a.id).actor;
          model.updateMatrixWorld(true);
          for (const side of [-1, 1]) {
            checks.push({ outfit: a.workwear, pose, frame: i, side, ...sleeve(model, side) });
          }
        }
      }
    }
    return checks;
  });
  // On the pinched jackets the upper sleeve was narrower than the elbow.
  assert.ok(result.length);
  for (const check of result) {
    if (['idle', 'caucus', 'walk'].includes(check.pose))
      assert.ok(check.upper > check.elbow && check.elbow > 0, JSON.stringify(check));
    assert.ok(Number.isFinite(check.clearance) && check.clearance > 0, JSON.stringify(check));
  }
  console.log(result.length, 'shoulder samples passed. Checked taper and clearance from the ribs.');
} finally {
  await browser.close();
}
