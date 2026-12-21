// Run against a local game server with Playwright and Chrome installed.
// Pass the server URL and "player-sidearms" to exercise the alternate
// player rig on the same pistol shots and slopes.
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
  const result = await page.evaluate(async (playerSidearms) => {
    const T = await import('three');
    const { loadAdventurer } = await import('/js/player/adventurer.js');
    const { lookOf } = await import('/js/game/outfits.js');
    const { ARMS } = await import('/js/gen/weapons.js');
    const { SUPPORT } = await import('/js/player/support-grip.js');
    const actor = playerSidearms
      ? await loadAdventurer('./assets/adventurer.glb')
      : await loadAdventurer('./assets/soldier.glb', lookOf('trooper'));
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
        .filter((w) => w.ranged && (!playerSidearms || !w.two))
        .map((w) => w.adv),
    );
    const failures = [];
    const hand = actor.object.getObjectByName('hand_l');
    const eye = actor.object.getObjectByName('eye_r');
    const finger = actor.object.getObjectByName('index_03_r');
    const mm = (n) => Math.round(n * 10000) / 10;
    let sidearms = 0,
      sightError = 0,
      wristDrift = 0;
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
      let support, indexed, freeWrist;
      function sample(pose, aimed = false) {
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
        // During aim the two gloves share a single pistol grip. Test in
        // gun space so world movement and the slide stroke cancel out.
        if (!ARMS[id].two) {
          const point = (bone) => bone.getWorldPosition(new T.Vector3()).applyMatrix4(inverse);
          const supportAt = point(hand);
          // The lowered pistol is carried one-handed. During the raise the
          // support wrist must approach the firing hand before locking on.
          const separation = point(actor.object.getObjectByName('hand_r')).distanceTo(supportAt);
          if (pose === 'low') {
            freeWrist = separation;
            if (separation < 0.27) failures.push({ id, pose, separation });
          } else if (pose === 'raise') {
            if (separation >= freeWrist) failures.push({ id, pose, separation, freeWrist });
          } else {
            support ??= supportAt;
            const drift = supportAt.distanceTo(support);
            wristDrift = Math.max(wristDrift, drift);
            if (separation > 0.18 || drift >= 0.002)
              failures.push({ id, pose, separation, wristDriftMm: mm(drift) });
          }
          const tip = point(finger);
          indexed ??= tip;
          if (aimed) {
            const { x, y, z } = point(eye);
            const error = Math.hypot(x, y - (gun.userData.sightHeight ?? 0.073));
            sightError = Math.max(sightError, error);
            if (!(error < 0.006 && z < -0.27)) failures.push({ id, pose, sightErrorMm: mm(error), eyeZ: z });
            // Use the pad, not just the knuckle. A long backstrap
            // puts the crease several millimetres farther from the trigger.
            const pad = finger.localToWorld(new T.Vector3(0, 0.012, 0)).applyMatrix4(inverse);
            const trigger = gun.getObjectByName('trigger');
            const face = trigger.geometry.boundingBox
              .clone()
              .applyMatrix4(tmp.multiplyMatrices(inverse, trigger.matrixWorld));
            const offset = pad.z - face.max.z;
            if (!(
              tip.x > indexed.x + 0.009 &&
              pad.x > face.min.x &&
              Math.abs(pad.y - face.getCenter(new T.Vector3()).y) < 0.005 &&
              offset > 0.003 &&
              offset < 0.014
            ))
              failures.push({ id, pose, trigger: 'pad missed trigger', offsetMm: mm(offset) });
          } else if (pose.startsWith('cycle') && !(tip.distanceTo(indexed) < 0.002)) {
            failures.push({ id, pose, trigger: 'finger moved during inspection' });
          }
        }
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
        if (i === 5 || i === 39) sample(i === 5 ? 'raise' : 'level', i === 39);
      }
      for (const cycle of [0.5, 1]) {
        actor.presentWeapon({ cycle });
        actor.update(1 / 60, 0, true);
        sample('cycle ' + cycle);
      }
      if (!ARMS[id].two) {
        sidearms++;
        actor.presentWeapon(null);
        for (const pitch of [-0.62, -0.87, 0.62, 0.87]) {
          actor.aimGun(1, pitch);
          for (let i = 0; i < 60; i++) actor.update(1 / 60, 0, true);
          sample('pitch ' + pitch, true);
        }
        actor.fired();
        for (let i = 0; i < 12; i++) {
          actor.update(1 / 60, 0, true);
          if (i === 1 || i === 5 || i === 11) sample('recoil ' + i);
        }
      }
    }
    return {
      models: models.size,
      sidearms,
      sightErrorMm: mm(sightError),
      wristDriftMm: mm(wristDrift),
      frames,
      vertices: points.length,
      worstBoxDepthMm: Math.round(deepest * 10000) / 10,
      failures,
    };
  }, process.argv[3] === 'player-sidearms');
  console.log(JSON.stringify(result));
  if (result.failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
