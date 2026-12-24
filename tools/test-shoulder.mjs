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
    const { forwardPickup, pickupStation } = await import('/js/player/support-grip.js');
    const { FOREARM_ROLL } = await import('/js/player/grasp.js');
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
    // Finger curl and wrist flexion are unchanged by an axial half-turn.
    // Measure the actual knuckles relative to the inside of the elbow
    // after removing wrist bend. Sleeve bones also carry armour offsets.
    function checkRoll(s, frame, side = 'l') {
      const elbow = P('lowerarm_' + side);
      const wrist = P('hand_' + side);
      const fore = wrist.clone().sub(elbow).normalize();
      const neutral = P('upperarm_' + side).sub(elbow).projectOnPlane(fore).normalize();
      const forward = P('middle_01_' + side).sub(wrist).normalize();
      const across = P('index_01_' + side).sub(P('pinky_01_' + side)).projectOnPlane(forward).normalize();
      across.applyQuaternion(new Q().setFromUnitVectors(forward, fore));
      const roll = across.angleTo(neutral);
      if (!(roll <= FOREARM_ROLL + 1e-5))
        throw Error(s.id + ' ' + side + ' hand rolled ' + degrees(roll) + ' degrees at ' + frame);
      s.roll = Math.max(s.roll, degrees(roll));
    }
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
    // On the Warden suit check the sleeve and elbow against the vest in
    // chest space. A correct grip alone can leave an elbow inside the ribs.
    function checkSleeve(id, frame, chest) {
      const chestAt = P('spine_03');
      const local = (p) => p.sub(chestAt).applyQuaternion(chest);
      const left = local(P('lowerarm_l'));
      const sleeve = local(P('upperarm_l')).lerp(left, .63);
      if (Math.hypot(left.x, left.z) < .24 || Math.hypot(sleeve.x, sleeve.z) < .205)
        throw Error(id + ' left sleeve crossed the vest at ' + frame);
      return local;
    }
    let guardFrames = 0;
    function checkSupport(gun, s) {
      // No renderer runs here to propagate the new pose to the skinned meshes.
      root.updateMatrixWorld(true);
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
      for (const { id } of itemsOf(slot).filter(item => item.weapon)) {
        const m = M[ARMS[id].adv];
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        a.setHeld(null, true);
        a.setLoadout({ [slot]: id });
        for (let i = 0; i < 30; i++) a.update(1 / 60, 0, true);
        const g = B('carried_' + id);
        const sniper = m.family === 'marksman';
        const short = slot === 'primary' && forwardPickup(m);
        const forward = sniper || short;
        let last = P('lowerarm_r'),
          prev = g.getWorldQuaternion(new Q());
        const previous = watch.map((j) => j.quaternion.clone());
        const s = {
          id,
          slot,
          bend: 0,
          roll: 0,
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
        const pickup = forward ? g.worldToLocal(P('mount_0')) : grip;
        if (short && Math.abs(pickup.z - pickupStation(m)) > .001)
          throw Error(id + ' missed shroud');
        if (forward && pickup.distanceTo(new V(...m.muzzle)) > 0.095)
          throw Error(id + ' pickup too far from muzzle');
        for (const next of [id, null]) {
          a.setHeld(next);
          let ready = 0;
          const palms = [null, null];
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
            // A wrist can pass the bend limit and still flip through
            // half a turn. Check both palms through the change of grip.
            if (short) {
              for (const [j, side] of ['r', 'l'].entries()) {
                checkRoll(s, (next ? 'draw ' : 'stow ') + i, side);
                const now = B('hand_' + side).getWorldQuaternion(new Q());
                if (palms[j] && degrees(palms[j].angleTo(now)) > 24)
                  throw Error(id + ' snapped ' + side + ' hand at ' + i);
                palms[j] = now;
              }
            }
            if (sniper) {
              checkRoll(s, (next ? 'draw ' : 'stow ') + i);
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
              if (next && (forward ? axis.z > 0.7 : axis.z < -0.7))
                s.over = Math.max(s.over, Math.round((wr.y - sh.y) * 1000));
              if (short && !ready) {
                const local = checkSleeve(id, i, chest);
                if (el.y > sh.y) {
                  const top = B('upperarm_r');
                  const twist = top.userData.q0.clone().invert().multiply(top.quaternion);
                  const angle = 2 * Math.atan2(twist.y, twist.w);
                  if (Math.cos(angle) < .8) throw Error(id + ' twisted the raised sleeve at ' + i);
                }
                if (mounted && !next && (local(el.clone()).y > .37 || local(wr.clone()).y > .37))
                  throw Error(id + ' lifted the empty arm after latching at ' + i);
              }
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
          if ((forward || !ARMS[id].ranged) && s.over < 150) throw Error(id + ' went around the waist ' + s.over);
        }
        if (sniper) {
          // Exercise the handoff between strides and both directions of
          // the transition, including the first frame back under aim IK.
          a.setHeld(id);
          const moving = a.heldObject();
          for (let j = 0; j < 500 && !moving.userData.ready; j++) await new Promise((r) => setTimeout(r, 10));
          if (!moving.userData.ready) throw Error('Model failed ' + id);
          for (let i = 0; i < 580; i++) {
            if (i === 242 && !a.weaponReady(id)) throw Error('Stalled moving draw ' + id);
            if (i === 340) a.setHeld(null);
            const aim = Math.max(0, Math.min(1, (i - 242) / 16, (332 - i) / 16));
            a.aimGun(aim, aim * 0.55 * Math.sin(i / 12));
            a.update(1 / 120, 4, true);
            checkRoll(s, 'moving ' + i);
          }
          if (!a.weaponReady(null)) throw Error('Stalled moving stow ' + id);
        }
        results.push(s);
      }
    }
    // Keep the walking shoulders moving while the weight changes hands.
    a.setLoadout({ primary: 'rifle', sidearm: 'pistol', melee: 'knife' });
    a.setHeld(null, true);
    const loaded = () => [0, 1, 2].every(i => B('mount_' + i).children[1].userData.ready);
    for (let j = 0; j < 500 && !loaded(); j++) await new Promise(r => setTimeout(r, 10));
    if (!loaded()) throw Error('Moving rifle kit not loaded');
    for (let i = 0; i < 70; i++) a.update(1 / 60, 3.4, true);
    for (const next of ['rifle', null]) {
      a.setHeld(next);
      if (next) {
        const rifle = a.heldObject();
        for (let j = 0; j < 500 && !rifle.userData.ready; j++) await new Promise(r => setTimeout(r, 10));
        if (!rifle.userData.ready) throw Error('Moving rifle model not loaded');
      }
      for (let i = 0; i < 145 && !a.weaponReady(next); i++) {
        a.update(1 / 60, 3.4, true);
        checkSleeve('rifle', (next ? 'moving draw ' : 'moving stow ') + i, B('spine_03').getWorldQuaternion(new Q()).invert());
      }
      if (!a.weaponReady(next)) throw Error('Stalled moving rifle transfer');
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
    // Only the guide hand can slide. The rear palm drives the same point on the shaft.
    // Check the stored grip frame against the actual model, with a sidearm
    // and knife equipped so holster clearance also runs during recovery.
    const { gripOf } = await import('/js/render/weapons.js');
    async function checkPoles(actor) {
      const bone = name => actor.object.getObjectByName(name);
      const position = name => bone(name).getWorldPosition(new V());
      for (const id of ['q_spear', 'spear', 'q_staff', 'q_glaive', 'q_halberd']) {
        actor.setLoadout({ primary: id, sidearm: 'pistol', melee: 'knife' });
        actor.setHeld(id, true);
        const shaft = actor.heldObject();
        const grips = ['r', 'l'].map((side) => {
          const g = gripOf(ARMS[id].adv, side);
          return { side, socket: bone('socket_hand_' + side), q: new Q(...g.q), offset: new V(...g.p) };
        });
        for (let i = 0; i < 500 && !shaft.userData.ready; i++) await new Promise((r) => setTimeout(r, 10));
        if (!shaft.userData.ready) throw Error('Model failed ' + id);
        for (const speed of [0, 4]) {
          for (let i = -40; i < 4 * 72; i++) {
            if (i >= 0 && i % 72 === 0 && !actor.melee(id, null, i / 72)) throw Error('No stroke for ' + id);
            actor.update(1 / 60, speed, true);
            if (i < -5) continue;
            const axis = new V(0, 0, 1).applyQuaternion(shaft.getWorldQuaternion(new Q()));
            const origin = shaft.getWorldPosition(new V());
            for (const { side, socket, q, offset } of grips) {
              const line = new V(0, 0, side === 'r' ? 1 : -1).applyQuaternion(socket.getWorldQuaternion(new Q()).multiply(q));
              const delta = socket.localToWorld(offset.clone()).sub(origin);
              if (side === 'r' && Math.abs(delta.dot(axis)) > .002) throw Error(id + ' slipped through rear hand at ' + i);
              const gap = delta.cross(axis).length();
              const wrist = position('hand_' + side);
              const bend = degrees(position('middle_01_' + side).sub(wrist).angleTo(wrist.sub(position('lowerarm_' + side))));
              if (!(line.dot(axis) > 0.999 && gap < 0.002 && bend <= 55))
                throw Error(`${id} ${side} at ${speed} m/s frame ${i}: ${degrees(line.angleTo(axis))}° off, ${gap} m gap, ${bend}° bend`);
            }
          }
        }
        // A warm redeployment reuses the actor and can issue the same
        // spear again. Check both an interrupted fall and a settled prop.
        if (id === 'spear' || id === 'q_glaive') {
          actor.die('death_back', undefined, id === 'spear' ? 0 : 4);
          actor.update(1 / 60, 0, true);
          if (shaft.parent !== actor.object) throw Error(id + ' missing from casualty');
          actor.revive();
          actor.setHeld(id, true);
          for (let i = 0; i < 30; i++) actor.update(1 / 60, 1.6, true);
          if (shaft.parent || !actor.heldObject() || actor.heldObject() === shaft)
            throw Error(id + ' retained across redeployment');
        }
        actor.setHeld(null, true);
      }
    }
    await checkPoles(a);
    const bare = await loadAdventurer();
    bare.planet = {};
    await checkPoles(bare);
    return results;
  });
  console.log(data.length, 'mounts');
  for (const key of ['arm', 'finger', 'inside', 'slip', 'step', 'turn', 'grip', 'bend', 'roll']) {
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
