// Run with Playwright and Chrome against the local game server. Exercises
// the real animated skeleton in isolation. No saved game or world needed.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage();
  await p.route('**/motion-check', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>',
    }),
  );
  await p.goto(new URL('/motion-check', process.argv[2] || 'http://127.0.0.1:8517').href);
  const stats = await p.evaluate(async () => {
    const T = await import('three'),
      { loadAdventurer } = await import('/js/player/adventurer.js'),
      { ARMS } = await import('/js/gen/weapons.js');
    const a = await loadAdventurer('./assets/soldier.glb');
    a.planet = {};
    const root = a.object,
      Q = T.Quaternion,
      bone = (n) => root.getObjectByName(n);
    const local = (n) => root.worldToLocal(bone(n).getWorldPosition(new T.Vector3()));
    const ids = Object.keys(ARMS).filter((id) => ARMS[id].ranged);
    const smooth = T.MathUtils.smoothstep,
      failures = [];
    let samples = 0,
      maxTurn = 0,
      maxElbow = 0,
      maxWrist = 0;
    for (const id of ids) {
      a.setHeld(id);
      for (let j = 0; j < 48; j++) a.update(1 / 30, 0, true);
      const gun = a.heldObject();
      for (let j = 0; j < 400 && !gun.userData.ready; j++) await new Promise((r) => setTimeout(r, 10));
      if (!gun.userData.ready) throw Error('Could not load ' + id);
      let last;
      // Measure changes relative to the shoulder. Parallel transport removes
      // rigid rotation of the arm axis from the change in bend direction.
      for (let k = -18; k < 220; k++) {
        const move = 4.4 * (1 - smooth(k, 10, 34)) + 1.68 * smooth(k, 99, 124) * (1 - smooth(k, 139, 161));
        const aim =
          smooth(k, 16, 38) * (1 - smooth(k, 101, 123)) + smooth(k, 138, 167) * (1 - smooth(k, 190, 215));
        const pitch = 0.77 * Math.sin(((k - 44) / 48) * Math.PI * 2) * smooth(k, 40, 48) * (1 - smooth(k, 87, 94));
        if (k === 47 || k === 75 || k === 94 || k === 174) a.fired();
        if (k === 144) {
          const r = Math.random;
          try {
            Math.random = () => 0.24;
            a.flinch();
          } finally {
            Math.random = r;
          }
        }
        a.crouch(smooth(k, 70, 88) * (1 - smooth(k, 95, 111)));
        a.moveDir(k > 109 && k < 141 ? Math.PI / 2 : 0);
        a.aimGun(aim, pitch);
        a.update(1 / 30, move, true);
        root.updateMatrixWorld(true);
        const frame = ['r', 'l'].map((side) => {
          const sh = local('upperarm_' + side),
            e = local('lowerarm_' + side).sub(sh),
            w = local('hand_' + side).sub(sh),
            dir = w.clone().normalize();
          const bend = e.clone().projectOnPlane(dir);
          return { e, dir, w, bend, q: bone('upperarm_' + side).quaternion.clone() };
        });
        if (last && k >= 0)
          for (let i = 0; i < 2; i++) {
            const { e, dir, w, bend, q } = frame[i],
              l = last[i];
            const prev = l.bend.clone().applyQuaternion(new Q().setFromUnitVectors(l.dir, dir));
            const angle = (prev.angleTo(bend) * 180) / Math.PI;
            const jump = e.distanceTo(l.e),
              delta = w.distanceTo(l.w),
              turn = (q.angleTo(l.q) * 180) / Math.PI;
            if (!Number.isFinite(angle + jump + delta + turn)) throw Error('Nonfinite arm pose ' + id);
            maxTurn = Math.max(maxTurn, angle);
            maxElbow = Math.max(maxElbow, jump);
            maxWrist = Math.max(maxWrist, delta);
            samples++;
            if (angle > 10 || jump > 0.1 || delta > 0.1)
              failures.push({ id, k, side: i ? 'left' : 'right', angle, jump, delta });
          }
        last = frame;
      }
    }
    // Exercise the model parts as well as the joints. Run these after
    // the gait sweep so its sequence of strides stays reproducible.
    for (const [id, part] of [
      ['pistol', 'slide'],
      ['rifle', 'charging_handle'],
      ['sg_morrow_pump', 'pump_handguard'],
    ]) {
      a.setHeld(id);
      a.aimGun(1, 0);
      for (let j = 0; j < 70; j++) a.update(1 / 30, 0, true);
      const gun = a.heldObject();
      for (let j = 0; j < 400 && !gun.userData.ready; j++) await new Promise((r) => setTimeout(r, 10));
      a.update(1 / 60, 0, true);
      const piece = gun.getObjectByName(part);
      if (!piece) throw Error('Missing ' + part);
      const start = piece.position.z;
      const grip = () => gun.worldToLocal(bone('socket_hand_l').getWorldPosition(new T.Vector3())).z;
      const rest = grip();
      let travel = 0,
        hand = 0;
      a.fired();
      for (let frame = 0; frame < 72; frame++) {
        a.update(1 / 60, 0, true);
        travel = Math.max(travel, start - piece.position.z);
        hand = Math.max(hand, rest - grip());
      }
      if (travel < 0.02 || Math.abs(piece.position.z - start) > 1e-5 || (part === 'pump_handguard' && hand < 0.02))
        failures.push({ id, part, travel, hand });
    }
    // Swap to an unhelmeted look while hidden in first person. The
    // tightest stock fit must be the same once the actor is shown.
    const { wear } = await import('/js/player/outfit.js');
    const { lookOf } = await import('/js/game/outfits.js');
    await wear(root, lookOf('officer'));
    for (const id of ['m_caldera_longbow', 'pistol']) {
      root.visible = false;
      a.setHeld(id);
      a.aimGun(1, 0);
      // A rifle must finish stowing before the pistol replaces it.
      for (let j = 0; j < 48; j++) a.update(1 / 30, 0, true);
      const gun = a.heldObject();
      if (gun.userData.meta.adv !== ARMS[id].adv) throw Error('Did not equip ' + id);
      for (let j = 0; j < 400 && !gun.userData.ready; j++) await new Promise((r) => setTimeout(r, 10));
      if (!gun.userData.ready) throw Error('Could not load ' + id);
      for (let j = 0; j < 50; j++) a.update(1 / 60, 0, true);
      const eye = () => gun.worldToLocal(bone('eye_r').getWorldPosition(new T.Vector3()));
      const hidden = eye();
      root.visible = true;
      a.update(1 / 60, 0, true);
      const shown = eye();
      const height = gun.userData.sightHeight;
      if (
        !Number.isFinite(height) ||
        Math.abs(shown.y - height) > 0.015 ||
        shown.distanceTo(hidden) > 0.01 ||
        (id === 'pistol' && Math.abs(shown.x) > 0.015)
      )
        failures.push({ id, hidden, shown, height });
    }
    return { weapons: ids.length, samples, maxTurn, maxElbow, maxWrist, failures };
  });
  console.log(JSON.stringify(stats));
  if (!stats.samples || stats.failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
