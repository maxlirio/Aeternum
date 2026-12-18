// Run against a local game server with Playwright and Chrome installed.
// Sample the visible left glove in the frame of every gun part. Per-part
// boxes are deliberately conservative near bevels and hollow trigger guards.
// This complements weapon-contact.mjs, which excludes both hands.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.route('**/grip-check', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>',
    }),
  );
  await page.goto(new URL('/grip-check', process.argv[2] || 'http://127.0.0.1:8517').href);
  const result = await page.evaluate(async () => {
    const T = await import('three');
    const { loadAdventurer } = await import('/js/player/adventurer.js');
    const { lookOf } = await import('/js/game/outfits.js');
    const { ARMS } = await import('/js/gen/weapons.js');
    const { SUPPORT } = await import('/js/player/support-grip.js');
    const actor = await loadAdventurer('./assets/soldier.glb', lookOf('trooper'));
    actor.planet = {};
    const points = [],
      tmp = new T.Matrix4(),
      inverse = tmp.clone();
    actor.object.traverseVisible((mesh) => {
      if (!mesh.isSkinnedMesh) return;
      const idx = mesh.geometry.attributes.skinIndex;
      for (let i = 0; i < idx.count; i++) {
        const bone = mesh.skeleton.bones[idx.getX(i)].name;
        if (/^(hand|(?:thumb|index|middle|ring|pinky)_0[123])_l$/.test(bone))
          points.push({ mesh, i, p: new T.Vector3() });
      }
    });
    if (!points.length) throw Error('No visible hand vertices');
    const models = new Set(
      Object.values(ARMS)
        .filter((w) => w.ranged)
        .map((w) => w.adv),
    );
    const failures = [];
    let frames = 0,
      deepest = 0;
    for (const id of models) {
      if (ARMS[id].two && !SUPPORT[id]) throw Error('Missing support fit for ' + id);
      actor.setHeld(id, true);
      const gun = actor.heldObject();
      for (let i = 0; !gun.userData.ready && i < 400; i++) await new Promise((r) => setTimeout(r, 10));
      if (!gun.userData.ready) throw Error('No model for ' + id);
      const parts = [];
      gun.traverse((m) => {
        if (m.isMesh) {
          m.geometry.computeBoundingBox();
          parts.push(m);
        }
      });
      if (!parts.length) throw Error('Empty gun for ' + id);
      function sample(pose) {
        actor.object.updateMatrixWorld(true);
        inverse.copy(gun.matrixWorld).invert();
        const glove = new T.Box3(),
          box = new T.Box3();
        for (const { mesh, i, p } of points) {
          mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
          glove.expandByPoint(p);
        }
        let depth = -Infinity,
          part;
        for (const mesh of parts) {
          tmp.multiplyMatrices(inverse, mesh.matrixWorld);
          box.copy(mesh.geometry.boundingBox).applyMatrix4(tmp);
          if (!box.intersectsBox(glove)) continue;
          const { min, max } = box;
          for (const { p } of points) {
            const gap = Math.min(p.x - min.x, max.x - p.x, p.y - min.y, max.y - p.y, p.z - min.z, max.z - p.z);
            if (gap > depth) {
              depth = gap;
              part = mesh.name;
            }
          }
        }
        const muzzle = gun.userData.meta.tip[2] - glove.max.z;
        const mm = (n) => Math.round(n * 10000) / 10;
        if (depth > 0.002 || (ARMS[id].two && muzzle < 0.018))
          failures.push({ id, pose, part, depthMm: mm(depth), muzzleMm: mm(muzzle) });
        deepest = Math.max(depth, deepest);
        frames++;
      }
      actor.presentWeapon(null);
      actor.aimGun(0, 0);
      for (let i = 0; i < 45; i++) actor.update(1 / 60, 0, true);
      sample('low');
      actor.aimGun(1, 0);
      for (let i = 0; i < 40; i++) {
        actor.update(1 / 60, 0, true);
        if (i === 5 || i === 39) sample(i === 5 ? 'raise' : 'level');
      }
      for (const cycle of [0.5, 1]) {
        actor.presentWeapon({ cycle });
        actor.update(1 / 60, 0, true);
        sample('cycle ' + cycle);
      }
    }
    return {
      models: models.size,
      frames,
      vertices: points.length,
      worstBoxDepthMm: Math.round(deepest * 10000) / 10,
      failures,
    };
  });
  console.log(JSON.stringify(result));
  if (result.failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
