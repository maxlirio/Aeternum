// With tools/serve.py running, exercise the actual models without loading a save.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.route('**/stride-check', route => route.fulfill({
    contentType: 'text/html',
    body: '<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>',
  }));
  await page.goto(new URL('/stride-check', process.argv[2] || 'http://127.0.0.1:8517').href);
  const results = await page.evaluate(async () => {
    const { Euler, Group, Vector3, Quaternion } = await import('three');
    const { loadAdventurer } = await import('/js/player/adventurer.js');
    const { lookOf } = await import('/js/game/outfits.js');
    const rows = [];
    for (const [model, fps] of [['soldier', 60], ['adventurer', 30]]) {
      const actor = await loadAdventurer('./assets/' + model + '.glb', model === 'soldier' ? lookOf('warden') : null);
      actor.planet = {};
      actor.setContact({ walker: true, floor: () => 0, solid: () => false });
      const { root, head, rest, rootRest, arms, legs } = actor.rig;
      root.position.set(21, 0, -43);
      root.rotation.y = .91;
      const bindInverse = rest.get(head).clone().invert().multiply(rootRest);
      const local = bone => root.worldToLocal(bone.getWorldPosition(new Vector3()));
      const gaze = () => new Euler().setFromQuaternion(root.getWorldQuaternion(new Quaternion()).invert()
        .multiply(head.getWorldQuaternion(new Quaternion())).multiply(bindInverse), 'YXZ');
      function step(speed) {
        root.position.y = 0;
        actor.update(1 / fps, speed, true);
        root.updateMatrixWorld(true);
      }
      const feet = () => [local(legs.r[2]), local(legs.l[2])];
      async function equip(id) {
        actor.setLoadout({ primary: id === 'spear' ? id : 'rifle', sidearm: 'pistol', melee: 'knife' });
        actor.setHeld(id, true);
        const ready = () => [0, 1, 2].every(i => root.getObjectByName('mount_' + i)?.children[1].userData.ready)
          && (!id || actor.heldObject()?.userData.ready);
        for (let i = 0; i < 500 && !ready(); i++) await new Promise(r => setTimeout(r, 10));
        if (!ready()) throw Error('Could not load kit for ' + model);
      }
      actor.setLoadout({ primary: 'jetpack', sidearm: 'pistol', melee: 'knife' });
      const pack = root.getObjectByName('Kestrel jetpack');
      if (!pack || root.getObjectByName('mount_0')) throw Error('Back slot must be exclusive');
      if (model === 'soldier') {
        const { wear } = await import('/js/player/outfit.js');
        for (const look of ['scout', 'jumper', 'trooper', 'warden']) {
          await wear(root, lookOf(look));
          if (root.getObjectByName('Kestrel jetpack') !== pack) throw Error('Lost pack on ' + look);
          root.traverse(o => {
            if (o.userData.backpack) throw Error('Outfit backpack overlaps the mount on ' + look);
          });
        }
      }
      actor.thrust(1, 1 / fps, 3);
      if (!pack.getObjectByName('exhaust').visible) throw Error('No thrust effect');
      actor.thrust(0, 1 / fps, null);
      await equip(null);
      if (pack.parent || pack.getObjectByName('exhaust').visible) throw Error('Jetpack still active');
      // A knee snapping straight before contact can pass a stride-length check.
      // Measure how much its displacement changes between adjacent frames.
      if (fps === 60) for (const speed of [1.6, 3.4, 7]) {
        for (let i = 0; i < fps; i++) step(speed);
        let earlier, last, peak = 0;
        for (let i = 0; i < 3 * fps; i++) {
          step(speed);
          const knees = [local(legs.r[1]), local(legs.l[1])];
          if (earlier) knees.forEach((k, j) => {
            peak = Math.max(peak, k.clone().addScaledVector(last[j], -2).add(earlier[j]).length());
          });
          earlier = last;
          last = knees;
        }
        if (peak > .065) throw Error('Knee snap at speed ' + speed + ': ' + peak);
      }
      for (const speed of [3.4, 7]) {
        for (let i = 0; i < fps; i++) step(speed);
        let prev = 0, steps = 0, opposite = 0, bob = [], tilt = 0;
        for (let i = 0; i < 4 * fps; i++) {
          step(speed);
          const [right, left] = feet(), stride = right.z - left.z;
          if (stride * prev < 0) steps++;
          if (stride * (local(arms.l[2]).z - local(arms.r[2]).z) > 0) opposite++;
          prev = stride;
          bob.push(local(head).y);
          tilt = Math.max(tilt, Math.abs(gaze().x));
        }
        rows.push({ model, speed, steps, opposition: opposite / (4 * fps), bob: Math.max(...bob) - Math.min(...bob), tilt });
      }
      // A change in dominant gait used to send a boot half a metre
      // forward in a single frame when coming back down to a walk.
      let previous = feet(), worst = 0;
      for (let i = 0; i <= 2 * fps; i++) {
        step(7 * (1 - i / (2 * fps)));
        const current = feet();
        current.forEach((p, j) => { worst = Math.max(worst, p.distanceTo(previous[j]) * fps); });
        previous = current;
      }
      rows.push({ model, worst });
      const opponent = new Group(), neck = new Group();
      neck.name = 'neck_01';
      opponent.add(neck);
      const notify = () => false;
      notify.model = () => opponent;
      for (const weapon of ['spear', 'knife']) {
        await equip(weapon);
        const speed = weapon === 'spear' ? 1.6 : 0;
        for (let i = 0; i < fps; i++) step(speed);
        let pitch = 0, yaw = 0, roll = 0;
        for (let i = 0; i < 2 * fps; i++) {
          if (i === fps) actor.melee(weapon, null, 0);
          step(speed);
          const view = gaze();
          pitch = Math.max(pitch, Math.abs(view.x));
          yaw = Math.max(yaw, Math.abs(view.y));
          roll = Math.max(roll, Math.abs(view.z));
        }
        const tracking = [];
        for (const sign of [-1, 1]) {
          opponent.position.copy(root.localToWorld(new Vector3(sign * .4, 1.45, 1.25)));
          actor.melee(weapon, notify, 0);
          let turn = 0;
          for (let i = 0; i < fps; i++) {
            step(speed);
            turn = Math.max(turn, sign * gaze().y);
          }
          tracking.push(turn);
        }
        rows.push({ model, weapon, pitch, yaw, roll, tracking });
      }
    }
    return rows;
  });
  for (const row of results) {
    const detail = JSON.stringify(row);
    console.log(detail);
    if (row.speed) {
      const expected = row.speed === 7 ? 15 : 11;
      assert.ok(Math.abs(row.steps - expected) <= 1 && row.opposition > .78, detail);
      assert.ok(row.bob < .14 && row.tilt < .18, detail);
    } else if (row.weapon) {
      assert.ok(row.pitch < .26 && row.yaw < .18 && row.roll < .15, detail);
      assert.ok(row.tracking.every(angle => angle > .09 && angle < .52), detail);
    } else assert.ok(row.worst < 13, detail);
  }
} finally {
  await browser.close();
}
