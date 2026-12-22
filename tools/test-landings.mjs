// Run with Playwright and Chrome against tools/serve.py. No saved game.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({channel: 'chrome'});
try {
  const page = await browser.newPage();
  await page.route('**/landing-check', r => r.fulfill({contentType: 'text/html', body:
    '<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>'}));
  await page.goto(new URL('/landing-check', process.argv[2] || 'http://127.0.0.1:8517').href);
  const stats = await page.evaluate(async () => {
    const T = await import('three');
    const { Infantry } = await import('/js/sim/infantry.js');
    const { FieldSection } = await import('/js/render/field-section.js');
    const { buildRig } = await import('/js/player/avatar.js');
    const { soldierPose } = await import('/js/render/infantry.js');
    const floor = (x,y,z) => .16 * z;
    const I = new Infantry({ground: (x,z) => floor(x,0,z)});
    I.men = Array.from({length: 7}, (_, i) => ({
      id: 'inf:theirs:' + (4+i), weapon: 'rifle', side: 'theirs', pos: [(i-3)*1.45,0,0],
      hp: 100, aim: 0, speed: 0, facing: 0, duck: 0, sup: 0, shock: 0,
    }));
    const field = new FieldSection({group:new T.Group(), toRender:(...p)=>p, contact:{floor}}, I);
    await field.prepared;
    const step = () => field.update(I, 1/60);
    for (let i = 0; i < 30; i++) step();
    // Same weapon, starting stance and incoming direction, even the
    // same clip. Rotating seven copies alone must not pass this test.
    for (const m of I.men) I.hurt(m, 200, 'test', [0,-1], 'blast');
    const pose = m => {
      const slot = field.slots.get(m.id);
      return ['head','pelvis','hand_l','hand_r','foot_l','foot_r'].map(name =>
        slot.actor.getObjectByName(name).getWorldPosition(new T.Vector3()));
    };
    let previous, maxStep = 0;
    for (let i = 1; i <= 240; i++) {
      for (const m of I.men) m.dead = i/60;
      step();
      const points = I.men.flatMap(pose);
      if (i > 30) points.forEach((p,j) => { maxStep = Math.max(maxStep,p.distanceTo(previous[j])); });
      previous = points;
    }
    const signature = new Set(), distant = new Set(), rig = buildRig({});
    let maxDrift = 0;
    for (const m of I.men) {
      if (!field.slots.get(m.id).settled || m.landing.clip !== 'death_blast') throw Error('Missing blast landing');
      const joints = pose(m);
      for (const p of joints) {
        const gap = p.y - floor(p.x,p.y,p.z);
        if (!(gap > 0 && gap < .45)) throw Error('Resting joint above or below slope ' + gap);
      }
      const [head, , ...ends] = joints;
      signature.add(ends.map(p => Math.round(20 * p.distanceTo(head))).join(','));
      // Sample the shared distant rig in reverse age order.
      m.dead = 6;
      soldierPose(rig, m, 0);
      const point = limb => limb.lower.localToWorld(new T.Vector3(0,-.25,0));
      distant.add([rig.armL,rig.armR].map(a => Math.round(20 * point(a).distanceTo(rig.hips.position))).join(','));
      m.dead = 5;
      step();
      pose(m).forEach((p,j) => { maxDrift = Math.max(maxDrift,p.distanceTo(joints[j])); });
    }
    field.dispose();
    return { distinct:signature.size, distant:distant.size, maxDrift, maxStep };
  });
  assert.ok(stats.distinct >= 6 && stats.distant >= 4, JSON.stringify(stats));
  assert.ok(stats.maxDrift < .001 && stats.maxStep < .30, JSON.stringify(stats));
  console.log('Seven simultaneous falls on a slope passed', stats);
} finally {
  await browser.close();
}
