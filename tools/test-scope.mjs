// Run against tools/serve.py with Chrome and Playwright. Uses the live
// battlefield model loader and skeleton, with no player or save attached.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/scope-check', r => r.fulfill({ contentType: 'text/html', body:
    '<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>' }));
  await page.goto(new URL('/scope-check', process.argv[2] || 'http://127.0.0.1:8517').href);
  const results = await page.evaluate(async () => {
    const T = await import('three');
    const { FieldSection } = await import('/js/render/field-section.js');
    const { scopeOffset } = await import('/js/render/scope-detail.js');
    const camera = new T.PerspectiveCamera(5, 16/9, .1, 1000);
    camera.position.set(0, 1.6, 0);
    camera.lookAt(0, 1.6, 420);
    camera.updateMatrixWorld();
    // Within the rectangular viewport, outside the rifle's circular mask.
    const edge = [20, .6, 420];
    if (scopeOffset(camera, edge) <= 1 || scopeOffset(camera, edge, false, false, 0, true) > 1)
      throw Error('Incorrect scope aperture');
    camera.fov = 10;
    camera.updateProjectionMatrix();
    if (scopeOffset(camera, edge) > 1) throw Error('Scope did not follow zoom');
    camera.fov = 5;
    camera.updateProjectionMatrix();
    const eye = {pos: [0,0,0], yaw: 0, scoped: true, camera};
    const view = {group: new T.Group(), toRender: (...p) => p, contact: {floor: () => 0, solid: () => false},
      gunMake: {theirs: 'rf_varga_line'}};
    const results = [];
    for (const [weapon, fall, person, diedBy] of [
      ['rifle', 0, 9], ['b_greatsword', Math.PI, 9], [null, Math.PI, 9],
      ['rifle', 0, 6], ['rifle', 0, 9, 'blast']
    ]) {
      const m = {id:'inf:theirs:' + person, diedBy, pos:[0,0,420], facing:Math.PI, weapon, side:'theirs',
        dead:0, hp:100, duck:0, aim:0, speed:0, fall};
      const I = {men:[m], t:0, assault:weapon ? {} : null};
      const field = new FieldSection(view, I, eye);
      await field.prepared;
      const draw = () => field.update(I, 1/60, eye);
      const show = async () => {
        eye.scoped = true;
        camera.lookAt(0, .8, m.pos[2]);
        camera.updateMatrixWorld();
        for (let i=0; i<500; i++) {
          draw();
          if (field.visible.has(m.id)) return field.slots.get(m.id);
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        throw Error('No detailed model at ' + m.pos[2]);
      };
      const hide = () => {
        eye.scoped = false;
        draw();
        if (field.slots.size) throw Error('Distant model retained out of scope');
      };
      const point = (s, name) => s.actor.getObjectByName(name).getWorldPosition(new T.Vector3());
      let s = await show();
      if (point(s,'head').y < 1.2) throw Error('Missing live stance');
      camera.lookAt(0, 60, 420);
      camera.updateMatrixWorld();
      draw();
      if (field.slots.size) throw Error('Off-screen target retained above the scope');
      s = await show();
      m.hp = 0;
      for (let i=1; i<=240; i++) {
        m.dead = I.t = i/60;
        draw();
        if (!field.visible.has(m.id)) throw Error('Lost model during fall');
        if (i!==42 && i!==82 && i!==240) continue;
        const joints = ['pelvis', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r'];
        const expected = joints.map(name => point(s, name));
        hide();
        s = await show();
        const delta = Math.max(...joints.map((name,j) => point(s,name).distanceTo(expected[j])));
        if (delta > .005) throw Error('Fall restarted at ' + m.dead + 's on ' + weapon + ', error ' + delta);
      }
      for (const z of [380, 265, 95, 6]) {
        hide();
        m.pos[2] = z;
        m.dead += 4;
        s = await show();
        if (z===6) { eye.scoped = false; draw(); }
        const height = point(s,'head').y;
        if (!(height < .6 && height > -.2 && s.settled && field.visible.has(m.id))) throw Error('Body at ' + height);
        results.push({weapon:s.weapon, z, height:Math.round(height*1000)});
      }
      field.dispose();
    }
    return results;
  });
  assert.deepEqual(errors, []);
  console.log(results.length, 'settled body checks passed');
} finally {
  await browser.close();
}
