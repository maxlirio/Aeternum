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
    const { Vector3: V, Quaternion: Q, Matrix4 } = await import('three');
    const { loadAdventurer } = await import('/js/player/adventurer.js');
    const { lookOf } = await import('/js/game/outfits.js');
    const { itemsOf } = await import('/js/game/service.js');
    const { ARMS, ARMS_BY_MODEL: M } = await import('/js/gen/weapons.js');
    const a = await loadAdventurer('./assets/soldier.glb', lookOf('warden'));
    a.planet = {};
    const root = a.object,
      B = (n) => root.getObjectByName(n),
      P = (n) => B(n).getWorldPosition(new V());
    const results = [];
    const degrees = (angle) => Math.round((angle * 180) / Math.PI);
    const fingers = ['thumb', 'index', 'middle', 'ring', 'pinky'];
    const watch = ['r', 'l'].flatMap((side) =>
      ['lowerarm', 'hand', ...fingers.flatMap((name) => ['01', '02', '03'].map((k) => name + '_' + k))].map(
        (name) => B(name + '_' + side)
      )
    );
    // Check the actual skinned fingers as they approach the handguard.
    // The handguard's local box is conservative around its bevels.
    const points = [];
    root.traverseVisible((mesh) => {
      if (!mesh.isSkinnedMesh) return;
      const indices = mesh.geometry.attributes.skinIndex;
      for (let i = 0; i < indices.count; i++) {
        const bone = mesh.skeleton.bones[indices.getX(i)].name;
        if (/^(?:thumb|index|middle|ring|pinky)_0[123]_l$/.test(bone)) points.push({ mesh, i });
      }
    });
    if (!points.length) throw Error('No skinned glove');
    // Unsigned joint angles can pass even with a thumb bent backwards.
    // Use the actual palm, including its roll, as the reference for all links.
    function checkCurl(id, frame) {
      const forward = P('middle_01_l').sub(P('hand_l')).normalize();
      const across = P('index_01_l').sub(P('pinky_01_l')).projectOnPlane(forward).normalize();
      const pad = forward.clone().cross(across);
      for (const digit of fingers) {
        let previous = digit === 'thumb' ? 1 : -0.01;
        for (let k = 1; k <= 3; k++) {
          const bone = B(digit + '_0' + k + '_l');
          const next = B(digit + '_0' + Math.min(3, k + 1) + '_l');
          const link = next.position.clone().normalize().applyQuaternion(bone.getWorldQuaternion(new Q()));
          const side = link.dot(across), out = link.dot(pad), along = link.dot(forward);
          const curl = Math.atan2(out, along);
          const valid = digit === 'thumb'
            ? out > 0 && along >= 0 && side < previous
            : Math.abs(side) < 0.14 && curl >= previous && curl - previous < 1.7;
          if (!valid) throw Error(id + ' reversed or twisted ' + bone.name + ' at frame ' + frame);
          previous = digit === 'thumb' ? side : curl;
        }
      }
    }
    let guardFrames = 0;
    function checkSupport(gun, s) {
      const guard = gun.getObjectByName('handguard');
      if (!guard) throw Error('No handguard');
      guardFrames++;
      guard.geometry.boundingBox || guard.geometry.computeBoundingBox();
      const { min, max } = guard.geometry.boundingBox;
      const inv = new Matrix4().copy(guard.matrixWorld).invert(),
        p = new V();
      for (const { mesh, i } of points) {
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
        const d = Math.min(p.x - min.x, max.x - p.x, p.y - min.y, max.y - p.y, p.z - min.z, max.z - p.z);
        s.inside = Math.max(s.inside, Math.round(d * 1000));
      }
    }
    for (const slot of ['primary', 'sidearm', 'melee']) {
      const seen = new Set();
      for (const { id } of itemsOf(slot)) {
        const m = M[ARMS[id].adv];
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        a.setHeld(null, true);
        a.setLoadout({ [slot]: id });
        for (let i = 0; i < 30; i++) a.update(1 / 60, 0, true);
        const g = B('carried_' + id);
        const sniper = m.family === 'marksman';
        let last = P('lowerarm_r'),
          prev = g.getWorldQuaternion(new Q());
        const previous = watch.map((j) => j.quaternion.clone());
        const s = {
          id,
          slot,
          bend: 0,
          step: 0,
          turn: 0,
          rise: 0,
          handoff: 0,
          lift: 0,
          over: 0,
          grip: Infinity,
          inside: 0,
          arm: 0,
          finger: 0,
          slip: 0,
        };
        a.setHeld(id);
        const source = a.heldObject();
        for (let i = 0; i < 500 && (!g.userData.ready || !source.userData.ready); i++)
          await new Promise((r) => setTimeout(r, 10));
        if (!source.userData.ready || !g.userData.ready) throw Error('Model failed ' + id);
        const wrist = new V(),
          grip = new V(...m.grip);
        const pickup = sniper ? g.worldToLocal(P('mount_0')) : grip;
        if (sniper && pickup.distanceTo(new V(...m.muzzle)) > 0.095)
          throw Error(id + ' pickup too far from muzzle');
        for (const next of [id, null]) {
          a.setHeld(next);
          let ready = 0;
          for (let i = 0; ready < 14 && i < 142; i++) {
            a.update(1 / 60, 0, true);
            if (a.weaponReady(next)) ready++;
            const el = P('lowerarm_r'),
              sh = P('upperarm_r'),
              wr = P('hand_r'),
              pm = P('middle_01_r');
            const gun = g.visible ? g : source;
            const q = gun.getWorldQuaternion(new Q());
            s.step = Math.max(s.step, Math.round(last.distanceTo(el) * 1000));
            s.turn = Math.max(s.turn, degrees(prev.angleTo(q)));
            last = el;
            prev = q;
            watch.forEach((joint, j) => {
              const key = /^hand|^lowerarm/.test(joint.name) ? 'arm' : 'finger';
              s[key] = Math.max(s[key], degrees(previous[j].angleTo(joint.quaternion)));
              previous[j].copy(joint.quaternion);
            });
            if (sniper) {
              checkSupport(gun, s);
              checkCurl(id, i);
            }
            if (next && ready === 1) {
              // Local X points through the outer cap, mirrored on the left.
              for (const arm of ['l', 'r']) {
                const elbow = P('lowerarm_' + arm);
                const fore = P('hand_' + arm)
                  .sub(elbow)
                  .normalize();
                const hinge = elbow
                  .sub(P('upperarm_' + arm))
                  .normalize()
                  .projectOnPlane(fore);
                const cap = new V(arm === 'r' ? 1 : -1, 0, 0).applyQuaternion(
                  B('lowerarm_' + arm).getWorldQuaternion(new Q())
                );
                if (hinge.length() > 0.72 && cap.dot(hinge) <= 0) throw Error(id + ' inward elbow guard ' + arm);
              }
            }
            if (slot === 'primary') {
              // A raised elbow alone also passes on a sideways pull. Track
              // the actual handle relative to the carrier as the torso turns.
              const point = gun.localToWorld(pickup.clone());
              if (sniper && next && pm.distanceTo(point) < 0.06) {
                // The support hand catches the forward end before sliding to grip2.
                const left = gun.worldToLocal(P('middle_01_l'));
                if (Math.hypot(left.x, left.y) < 0.075 && left.z > m.grip2[2] && left.z < pickup.z - 0.06)
                  s.handoff++;
              }
              const delta = point.sub(P('mount_0'));
              const mounted = delta.length() < 0.002;
              const chest = B('spine_03').getWorldQuaternion(new Q()).invert();
              const axis = new V(0, 0, 1).applyQuaternion(q).applyQuaternion(chest);
              delta.applyQuaternion(chest);
              if (next) s.lift = Math.max(s.lift, Math.round(delta.y * 1000));
              if (next && (sniper ? axis.z > 0.7 : axis.z < -0.7))
                s.over = Math.max(s.over, Math.round((wr.y - sh.y) * 1000));
              if (mounted) {
                s.rise = Math.max(s.rise, Math.round((el.y - sh.y) * 1000));
                s.grip = Math.min(s.grip, Math.round(pm.distanceTo(P('mount_0')) * 1000));
              }
              s.bend = Math.max(s.bend, degrees(pm.sub(wr).angleTo(wr.sub(el))));
              if (sniper) {
                // The trigger hand can clear the ear while the off hand
                // folds up to the visor. Check both draw and stow in chest space.
                const wrist = P('hand_l');
                const elbow = P('lowerarm_l');
                const palm = P('middle_01_l').sub(wrist);
                const bend = degrees(palm.angleTo(wrist.sub(elbow)));
                const rise = elbow.sub(P('upperarm_l')).applyQuaternion(chest).y;
                if (!ready && (rise > 0 || bend > 30))
                  throw Error(id + ' left arm at frame ' + i + ', elbow height ' + rise + ', wrist bend ' + bend);
                s.bend = Math.max(s.bend, bend);
              }
            } else if (next && ready === 1) {
              // The final wrist must already be seated before the visible
              // copy on the holster switches to the held model.
              s.slip = Math.round(wrist.distanceTo(gun.worldToLocal(wr)) * 1000);
            } else if (next && !ready) wrist.copy(gun.worldToLocal(wr));
          }
          if (ready < 14) throw Error('Stalled transfer ' + id);
        }
        if (slot === 'primary') {
          if (sniper && s.handoff < 3) throw Error(id + ' released before the other hand caught the rifle');
          if (s.lift < 145) throw Error(id + ' failed to lift clear of the clips ' + s.lift);
          if ((sniper || !ARMS[id].ranged) && s.over < 150) throw Error(id + ' went around the waist ' + s.over);
        }
        results.push(s);
      }
    }
    if (!guardFrames) throw Error('Missing support-hand check');
    // Test several full strides. A stationary guard can mask a sharply bent
    // wrist as the running animation pulls the shoulder away from the grip.
    for (const [id, slot, hands] of [
      ['b_greatsword', 'primary', ['r', 'l']],
      ['b_vibro_knife', 'melee', ['r']],
      ['q_halberd', 'primary', ['r', 'l']],
    ]) {
      a.setLoadout({ [slot]: id });
      a.setHeld(id, true);
      const source = a.heldObject();
      for (let i = 0; i < 500 && !source.userData.ready; i++) await new Promise((r) => setTimeout(r, 10));
      if (!source.userData.ready) throw Error('Model failed ' + id);
      for (const speed of [1.5, 2.5, 4]) {
        for (let i = 0; i < 120; i++) {
          a.update(1 / 60, speed, true);
          for (const side of hands) {
            const wrist = P('hand_' + side);
            const palm = P('middle_01_' + side).sub(wrist);
            const bend = degrees(palm.angleTo(wrist.sub(P('lowerarm_' + side))));
            if (!(bend <= 55)) throw Error(id + ' at ' + speed + ' m/s, ' + side + ' wrist bent ' + bend);
          }
        }
      }
      a.setHeld(null, true);
    }
    return results;
  });
  console.log(data.length, 'mounts');
  for (const key of ['arm', 'finger', 'inside', 'slip', 'step', 'turn', 'grip', 'bend']) {
    const rows = data.filter((r) => Number.isFinite(r[key])).sort((a, b) => b[key] - a[key]);
    console.log(
      key,
      rows
        .slice(0, 3)
        .map((r) => r.id + ' ' + r[key])
        .join(', ')
    );
  }
  const failures = data.filter((s) =>
    s.slot === 'primary' ? !(s.rise > 150 && s.grip < 60 && s.bend <= 55 && s.step < 65 && s.turn < 25) : s.slip > 2
  );
  assert.deepEqual(failures, []);
  assert.deepEqual(
    data.filter((s) => s.inside > 4 || s.arm > 35 || s.finger > 25),
    []
  );
} finally {
  await browser.close();
}
