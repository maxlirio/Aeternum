// Local browser regression for same-length IDs, identical equipment and orders.
// Requires the game server, Chrome and Playwright. Does not initialize a save.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.route('**/formation-test', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>',
    }),
  );
  await page.goto(new URL('/formation-test', process.argv[2] || 'http://127.0.0.1:8517').href);
  console.log(
    await page.evaluate(async () => {
      const T = await import('three');
      const { FieldSection } = await import('/js/render/field-section.js');
      const { soldierPose } = await import('/js/render/infantry.js');
      const { buildRig } = await import('/js/player/avatar.js');
      const { soldierMotion } = await import('/js/player/soldier-motion.js');
      const men = Array.from({ length: 5 }, (_, i) => ({
        id: 'inf:ours:' + (10 + i),
        hp: 100,
        file: i,
        weapon: 'rf_varga_line',
        side: 'ours',
        pos: [i, 0, 0],
        speed: 0,
        aim: 0,
        pitch: 0,
        duck: 0,
        facing: 0,
        stab: -10,
        hitTime: -10,
        firedT: -10,
      }));
      const I = { men, t: 0, assault: {} },
        floor = (x, y, z) => 0.05 * x + 0.03 * z;
      const field = new FieldSection(
        { group: new T.Group(), toRender: (...p) => p, contact: { floor, solid: () => false } },
        I,
      );
      await field.prepared;
      if (!field.ready || field.slots.size !== men.length) throw Error('Field squad not loaded');
      field.update(I, 0); // Spawn slots start hidden until the first field update.
      const actors = men.map((m) => field.slots.get(m.id).a);
      const rig = buildRig({});
      const point = (a, name) => a.object.getObjectByName(name).getWorldPosition(new T.Vector3());
      const spread = (s) => Math.max(...s) - Math.min(...s);
      const boots = [];
      for (const a of actors)
        a.object.traverseVisible((o) => {
          if (o.isSkinnedMesh && /(^|[+])Boot/.test(o.name)) boots.push(o);
        });
      if (boots.length < 5) throw Error('Missing boot meshes');
      let gap = Infinity,
        stepSpread = 0,
        lowSpread = 0,
        aligned = 0,
        lightSpread = 0;
      for (let k = 0; k < 225; k++) {
        const light = [];
        for (const m of men) {
          m.speed = k < 90 ? 3.2 : 0;
          m.moving = m.speed > 0;
          m.pos[2] += m.speed / 30;
          m.pos[1] = floor(...m.pos);
          m.aim = T.MathUtils.smoothstep(k, 135, 160);
          m.duck = T.MathUtils.smoothstep(k, 171, 193);
          soldierPose(rig, m, 1 / 30, I.t);
          light.push(rig.legL.upper.quaternion.x);
        }
        field.update(I, 1 / 30);
        I.t += 1 / 30;
        if (k < 90) {
          lightSpread += spread(light) / 90;
          stepSpread += spread(actors.map((a) => point(a, 'foot_l').z - point(a, 'foot_r').z)) / 90;
        }
        const pitch = actors.map((a) => a.heldObject().getWorldDirection(new T.Vector3()).y);
        if (k > 109 && k < 135) lowSpread = Math.max(lowSpread, spread(pitch));
        if (k > 164) aligned = Math.max(aligned, ...pitch.map(Math.abs));
        if (k % 8 === 0)
          for (const mesh of boots) {
            const v = new T.Vector3();
            for (let j = 0; j < mesh.geometry.attributes.position.count; j++) {
              mesh.getVertexPosition(j, v).applyMatrix4(mesh.matrixWorld);
              // settlement-mesh places arterial asphalt 34 mm above the ground query.
              gap = Math.min(gap, v.y - (floor(v.x, v.y, v.z) + 0.034));
            }
          }
      }
      for (const m of men) {
        const a = soldierMotion(m.id),
          b = soldierMotion(m.id);
        a.sample(2, 1, 0);
        a.sample(4, 0, 1);
        b.sample(4, 0, 1);
        if (a.step !== b.step || a.low !== b.low || a.look !== 0 || a.lift(1) !== 1 || a.bend(0) !== 0)
          throw Error('Unstable profile');
      }
      field.dispose();
      const result = { stepSpread, lightSpread, lowSpread, aligned, gap };
      if (!(
        stepSpread > 0.25 &&
        lightSpread > 0.06 &&
        lowSpread > 0.045 &&
        aligned < 0.005 &&
        gap > -0.002 &&
        gap < 0.02 &&
        Number.isFinite(gap)
      ))
        throw Error(JSON.stringify(result));
      return result;
    }),
  );
} finally {
  await browser.close();
}
