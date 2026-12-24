// Against a running local game server, with Chrome, Playwright and
// three-mesh-bvh@0.8.3 available to Node (development dependencies only).
// node tools/weapon-contact.mjs http://127.0.0.1:8517 [soldier|warden|lancer|player] [poses|movement|ladder|blades|poles|knives|hafts|carry|compact|holsters|rifles] [soldier-id]
// Holsters checks hand contact with the worn hardware and the rifle handoff.
// Knives checks the free hand too. No game state or save file is loaded.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const modulePath = join(dirname(require.resolve('three-mesh-bvh')), 'index.module.js');
const [url = 'http://127.0.0.1:8517', suit = 'soldier', mode = 'poses', soldierId = null] = process.argv.slice(2);
if (!['soldier', 'warden', 'lancer', 'player'].includes(suit) || !['poses', 'movement', 'ladder', 'blades', 'poles', 'knives', 'hafts', 'carry', 'compact', 'holsters', 'rifles'].includes(mode))
  throw Error('Invalid suit or test');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.route('**/model-check', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>',
    }),
  );
  await page.route('**/bvh.js', (r) => r.fulfill({ contentType: 'application/javascript', path: modulePath }));
  await page.goto(new URL('/model-check', url).href);
  const result = await page.evaluate(
    async ({ suit, mode, soldierId }) => {
      const T = await import('three'),
        V = T.Vector3;
      const { loadAdventurer } = await import('/js/player/adventurer.js');
      const { ARMS } = await import('/js/gen/weapons.js');
      const { lookOf } = await import('/js/game/outfits.js');
      const { ladderPose, ladderOver } = await import('/js/player/moves.js');
      const a = await loadAdventurer(
        suit === 'player' ? './assets/adventurer.glb' : './assets/soldier.glb',
        ['warden', 'lancer'].includes(suit) ? lookOf(suit) : null,
        null, soldierId,
      );
      a.planet = {};
      // Reserve the playable back slot before taking the geometry snapshot.
      // Otherwise the test keeps checking a backpack removed on first equip.
      a.setLoadout({});
      const root = a.object;

      const { MeshBVH } = await import('/bvh.js');
      const { mergeGeometries } = await import('/vendor/three/addons/utils/BufferGeometryUtils.js');
      const actorGroups = {};
      const tmp = new V(),
        q = new V();
      root.updateMatrixWorld(true);
      root.traverseVisible((o) => {
        if (!o.isSkinnedMesh) return;
        const { skinIndex: idx, skinWeight: w, position: pos } = o.geometry.attributes,
          g = o.geometry;
        const group = (i) => {
          const name = o.skeleton.bones[idx.getX(i)].name;
          if (mode === 'knives' && /^(hand|index|middle|ring|pinky|thumb).*_l$/.test(name)) return 'offhand';
          if (mode === 'holsters' || mode === 'rifles')
            return /^(hand|index|middle|ring|pinky|thumb).*_[lr]$/.test(name) ? 'glove' : 'hands';
          return /head|neck|jaw|eye/i.test(name) || /^Helm/.test(o.name)
            ? 'helmet'
            : /spine|pelvis|clavicle/.test(name)
              ? 'torso'
              : /lowerarm|upperarm/.test(name)
                ? name
                : /thigh|calf|foot/.test(name)
                  ? 'legs'
                  : 'hands';
        };
        const lists = {};
        for (let i = 0; i < (g.index?.count || pos.count); i += 3) {
          const a = g.index ? g.index.getX(i) : i,
            b = g.index ? g.index.getX(i + 1) : i + 1,
            c = g.index ? g.index.getX(i + 2) : i + 2;
          const k = group(a);
          if (k === 'hands') continue;
          const l = (lists[k] ??= { loc: new Map(), idx: [], verts: [] });
          for (const v of [a, b, c]) {
            if (!l.loc.has(v)) {
              l.loc.set(v, l.verts.length);
              l.verts.push(v);
            }
            l.idx.push(l.loc.get(v));
          }
        }
        for (const [k, l] of Object.entries(lists)) {
          const h = new T.BufferGeometry(),
            P = new T.BufferAttribute(new Float32Array(l.verts.length * 3), 3);
          h.setAttribute('position', P);
          h.setIndex(l.idx);
          const step = () => {
            const bones = [];
            for (let i = 0; i < l.verts.length; i++) {
              const v = l.verts[i];
              tmp.fromBufferAttribute(pos, v).applyMatrix4(o.bindMatrix);
              q.set(0, 0, 0);
              for (let j = 0; j < 4; j++) {
                const wt = w.getComponent(v, j);
                if (!wt) continue;
                const id = idx.getComponent(v, j),
                  m = (bones[id] ??= new T.Matrix4().multiplyMatrices(
                    o.skeleton.bones[id].matrixWorld,
                    o.skeleton.boneInverses[id],
                  ).elements),
                  x = tmp.x,
                  y = tmp.y,
                  z = tmp.z;
                q.x += wt * (x * m[0] + y * m[4] + z * m[8] + m[12]);
                q.y += wt * (x * m[1] + y * m[5] + z * m[9] + m[13]);
                q.z += wt * (x * m[2] + y * m[6] + z * m[10] + m[14]);
              }
              q.applyMatrix4(o.bindMatrixInverse).applyMatrix4(o.matrixWorld);
              P.setXYZ(i, q.x, q.y, q.z);
            }
            h.computeBoundingBox();
            if (h.boundsTree) h.boundsTree.refit();
            else h.boundsTree = new MeshBVH(h);
          };
          (actorGroups[k] ??= []).push({ h, step, name: o.name });
        }
      });
      const weapons = new Map();
      const geometryFor = (g) => {
        const key = g.userData.meta?.adv ?? g.uuid;
        if (!weapons.has(key)) {
          let all = [];
          g.traverseVisible((m) => {
            if (!m.isMesh) return;
            const p = m.geometry.clone().applyMatrix4(g.matrixWorld.clone().invert().multiply(m.matrixWorld));
            for (let k of Object.keys(p.attributes)) if (k !== 'position') p.deleteAttribute(k);
            all.push(p.index ? p.toNonIndexed() : p);
          });
          if (!all.length) throw Error('no weapon ' + key);
          const gg = mergeGeometries(all);
          gg.boundsTree = new MeshBVH(gg);
          weapons.set(key, gg);
        }
        return weapons.get(key);
      };
      const checkGeo = (parts = Object.keys(actorGroups), g = a.heldObject()) => {
        root.updateMatrixWorld(true);
        const weapon = geometryFor(g),
          out = {};
        for (let k of parts)
          for (const { h, step, name } of actorGroups[k] || []) {
            step();
            if (
              h.boundsTree.bvhcast(weapon.boundsTree, g.matrixWorld, {
                intersectsTriangles: (a, b) =>
                  a.getArea() > 1e-11 && b.getArea() > 1e-11 && a.intersectsTriangle(b),
              })
            )
              out[k] = name.split('+')[0];
          }
        return out;
      };

      if (mode === 'holsters' || mode === 'rifles') {
        const { itemsOf } = await import('/js/game/service.js');
        const { ARMS_BY_MODEL } = await import('/js/gen/weapons.js');
        const { forwardPickup } = await import('/js/player/support-grip.js');
        const gloves = actorGroups.glove, bounds = new T.Box3();
        if (!gloves?.length) throw Error('Missing hand geometry');
        a.setContact({ walker: true, floor: () => 0, solid: () => false });
        const seen = new Set(), failures = [];
        const rightSocket = root.getObjectByName('socket_hand_r');
        const leftPalm = root.getObjectByName('middle_01_l');
        let frames = 0, supported = 0, crossDraws = 0;
        for (const slot of mode === 'rifles' ? ['primary'] : ['sidearm', 'melee', 'primary']) {
          for (const { id } of itemsOf(slot).filter(item => item.weapon)) {
            const key = ARMS[id].adv;
            if (mode === 'rifles' ? !forwardPickup(ARMS_BY_MODEL[key])
              : slot === 'primary' && ARMS_BY_MODEL[key].family !== 'marksman') continue;
            if (seen.has(slot + key)) continue;
            seen.add(slot + key);
            const crossKnife = slot === 'melee' && ARMS[id].form === 'blade';
            const kit = { primary: 'marksman', sidearm: 'pistol', melee: 'b_vibro_knife', [slot]: id };
            if (slot === 'melee' && id === 'pistol') kit.sidearm = 'b_vibro_knife';
            if (slot === 'sidearm' && id === 'b_vibro_knife') kit.melee = 'pistol';
            a.setLoadout(kit);
            const guns = Object.values(kit).map(n => root.getObjectByName('carried_' + n));
            const mounted = root.getObjectByName('carried_' + id);
            for (const speed of [0, 4]) {
              for (const stage of ['idle', 'draw', 'stow']) {
                const next = stage === 'draw' ? id : null;
                let carried = 0;
                if (stage !== 'idle') a.setHeld(next);
                const ready = () => guns.every(g => g.userData.ready) && (!next || a.heldObject()?.userData.ready);
                for (let j = 0; j < 500 && !ready(); j++) await new Promise(r => setTimeout(r, 10));
                if (!ready()) throw Error('Model failed ' + id);
                for (let i = 0; i < (stage === 'idle' ? 30 : 146); i++) {
                  root.position.y = 0;
                  a.update(1 / 60, speed, true);
                  root.updateMatrixWorld(true);
                  frames++;
                  for (const { step } of gloves) step();
                  for (const gun of guns) {
                    const [pivot, , band] = gun.parent.children;
                    const parts = [pivot.children[0]];
                    if (gun !== guns[0]) parts.push(band);
                    for (const part of parts) {
                      const target = geometryFor(part);
                      if (!target.boundingBox) target.computeBoundingBox();
                      bounds.copy(target.boundingBox).applyMatrix4(part.matrixWorld);
                      if (gloves.some(({ h }) => h.boundingBox.intersectsBox(bounds) && h.boundsTree.bvhcast(target.boundsTree, part.matrixWorld, {
                        intersectsTriangles: (u, v) => u.getArea() > 1e-11 && v.getArea() > 1e-11 && u.intersectsTriangle(v),
                      }))) failures.push({ id, slot, stage, speed, i, part: part.name });
                    }
                  }
                  // As soon as the knife leaves the leather, its handle must
                  // stay in the right palm all the way to the fighting grip.
                  if (crossKnife && stage !== 'idle') {
                    const pivot = mounted.parent.children[0];
                    const dock = pivot.localToWorld(new V(0, 0, -pivot.position.z));
                    const knife = mounted.visible ? mounted : a.heldObject();
                    const grip = knife.localToWorld(new V(...ARMS_BY_MODEL[key].grip));
                    const left = leftPalm.getWorldPosition(new V()).distanceTo(grip);
                    if (left < 0.1) failures.push({ id, stage, speed, i, left });
                    if (dock.distanceTo(grip) > 0.002) {
                      const gap = rightSocket.getWorldPosition(new V()).distanceTo(grip);
                      if (gap > 0.009) failures.push({ id, stage, speed, i, rightGap: gap });
                      carried++;
                    }
                  }
                  // During the switch from the grip to the muzzle at least
                  // one glove should remain within 4 mm of the real rifle.
                  const transfer = mode === 'rifles'
                    ? (stage === 'draw' && i >= 74 && i <= 103) || (stage === 'stow' && i >= 6 && i <= 35)
                    : stage === 'stow' && i >= 6 && i <= 35;
                  if (slot === 'primary' && transfer) {
                    const target = geometryFor(mounted);
                    let gap = Infinity;
                    for (const { h } of gloves) {
                      const nearest = h.boundsTree.closestPointToGeometry(
                        target, mounted.matrixWorld, {}, null, 0.004, 0.1
                      );
                      if (nearest) gap = Math.min(gap, nearest.distance);
                      if (gap <= 0.004) break;
                    }
                    if (gap <= 0.004) supported++;
                    else failures.push({ id, stage, speed, i, gap });
                  }
                  if (stage !== 'idle' && a.weaponReady(next)) break;
                }
                if (!a.weaponReady(next)) throw Error('Stalled ' + stage + ' ' + id);
                if (crossKnife && stage !== 'idle') {
                  if (carried < 20) throw Error('Missing cross-draw frames ' + id);
                  crossDraws++;
                }
              }
            }
          }
        }
        if (!supported) throw Error('No rifle contacts checked');
        if (mode === 'holsters' && !crossDraws) throw Error('No left-side knives tested');
        return { suit, mode, mounts: seen.size, frames, supported, crossDraws, failures };
      }
      if (!actorGroups.helmet || !actorGroups.torso || !actorGroups.legs || !actorGroups.lowerarm_r)
        throw Error('Missing body regions');
      const poses = [
        ['carry', 0, 0, 0],
        ['walk', 0, 0, 1.48],
        ['run', 0, 0, 4],
        ['raise', 0.5, 0, 1],
        ['aim', 1, 0, 0],
        ['up', 1, -0.55, 0],
        ['down', 1, 0.55, 0],
        ['low', 1, 0, 0, 1],
        ['lowWalk', 0.45, 0, 1.5, 1],
        ['prone', 1, 0, 0, 0],
      ];
      const ladder = { foot: [0, 0, 0], head: [0, 4, 0], roof: [0, 4, 1.3], facing: 0, par: 0.4 };
      const failures = [];
      let frames = 0;
      if (mode === 'knives') {
        const { isKnife, KNIFE_IMPACT } = await import('/js/sim/performance.js');
        const ids = Object.keys(ARMS).filter(id => isKnife(ARMS[id]) && id === ARMS[id].adv);
        const receiver = await loadAdventurer('./assets/soldier.glb');
        receiver.object.rotation.y = Math.PI;
        const bone = name => root.getObjectByName(name);
        const p = name => bone(name).getWorldPosition(new V());
        const socket = bone('socket_hand_r');
        let strides = 0, impacts = 0, maxBend = 0, maxStep = 0, maxDrift = 0;
        if (!ids.length || !actorGroups.offhand) throw Error('Missing knives or free hand');
        a.setContact({ walker: true, floor: () => 0, solid: () => false });
        for (const id of ids) {
          a.setLoadout({ primary: 'marksman', sidearm: 'pistol', melee: id });
          a.setHeld(id, true);
          const gun = a.heldObject();
          for (let i = 0; !gun.userData.ready && i < 500; i++) await new Promise(r => setTimeout(r, 10));
          if (!gun.userData.ready) throw Error('No model for ' + id);
          // A normal walk must release the guard. Check the real blade,
          // both boot phases, and the return to guard without a cut.
          const advance = (speed) => { root.position.y = 0; a.update(1/60, speed, true); };
          const holster = bone('mount_1');
          for (let i = 0; !holster.children[1].userData.ready && i < 500; i++) await new Promise(r => setTimeout(r, 10));
          for (const speed of [1.55, 4]) {
            let min = Infinity, max = -Infinity;
            for (let i = 0; i < 120; i++) {
              advance(speed);
              if (i < 30) continue;
              strides++;
              const contacts = checkGeo();
              const grip = gun.localToWorld(new V(...gun.userData.meta.grip));
              const gap = socket.getWorldPosition(new V()).distanceTo(grip);
              const left = p('hand_l'), right = p('hand_r');
              const rise = Math.max(left.y, right.y) - p('pelvis').y;
              const swing = left.z - p('upperarm_l').z;
              min = Math.min(min, swing);
              max = Math.max(max, swing);
              const sheath = holster.children[0].children[0];
              const worn = geometryFor(sheath);
              const relative = gun.matrixWorld.clone().invert().multiply(sheath.matrixWorld);
              const clipped = geometryFor(gun).boundsTree.bvhcast(worn.boundsTree, relative, {
                intersectsTriangles: (u, v) => u.getArea() > 1e-11 && v.getArea() > 1e-11 && u.intersectsTriangle(v),
              });
              if (Object.keys(contacts).length || gap > .009 || rise > .26 || clipped)
                failures.push({ id, speed, i, contacts, gap, rise, clipped });
            }
            if (max - min < .15) failures.push({ id, speed, min, max });
          }
          for (const up of [1, 0]) {
            a.aimGun(up, 0);
            for (let i = 0; i < 45; i++) advance(1.55);
            const lift = p('hand_l').y - p('pelvis').y;
            if (up ? lift < .24 : lift > .16) failures.push({ id, up, lift });
          }
          for (const [speed, distance, hz] of [[0, 1, 60], [0, 2, 30], [1.5, 2, 30], [4, 2, 30]]) {
            receiver.object.position.z = distance;
            receiver.update(1/30, 0, true);
            const step = () => { root.position.y = 0; a.update(1/hz, speed, true); };
            for (let i = 0; i < hz; i++) step();
            for (const cut of ['swipe', 'thrust']) {
              let time = 0, previous, low = Infinity, high = -Infinity, lead = -Infinity;
              const hits = [], feet = [p('foot_r'), p('foot_l')];
              const hit = () => { hits.push(time); impacts++; return true; };
              hit.model = () => receiver.object;
              if (!a.melee(id, hit)) throw Error('No attack for ' + id);
              for (let i = 1; i <= hz; i++) {
                time = i / hz;
                step();
                frames++;
                const contacts = checkGeo();
                const tip = a.muzzle(), wrist = p('hand_r'), left = p('hand_l');
                const bend = p('middle_01_r').sub(wrist).angleTo(wrist.clone().sub(p('lowerarm_r')));
                const rotation = bone('hand_r').getWorldQuaternion(new T.Quaternion());
                const turn = previous ? rotation.angleTo(previous) : 0;
                previous = rotation;
                maxStep = Math.max(maxStep, turn);
                maxBend = Math.max(maxBend, bend);
                const grip = gun.localToWorld(new V(...gun.userData.meta.grip));
                const gap = socket.getWorldPosition(new V()).distanceTo(grip);
                if (Object.keys(contacts).length || gap > .009 || bend > .75 || turn > 1.08)
                  failures.push({ id, speed, cut, i, contacts, gap, bend, turn });
                if (!speed) maxDrift = Math.max(maxDrift, feet[0].distanceTo(p('foot_r')), feet[1].distanceTo(p('foot_l')));
                if (time < .46) {
                  low = Math.min(low, tip.x);
                  high = Math.max(high, tip.x);
                  lead = Math.max(lead, tip.z - left.z);
                }
              }
              if (cut === 'swipe' && (high - low < .44 || lead < .36))
                failures.push({ id, speed, cut, low, high, lead });
              if (hits.length !== Number(distance === 1) || hits.some(t => Math.abs(t - KNIFE_IMPACT) > .095))
                failures.push({ id, speed, cut, distance, hits });
            }
          }
        }
        if (maxDrift > .046) failures.push({ maxDrift });
        return { suit, mode, frames, strides, impacts, maxBend, maxStep, maxDrift, failures };
      }
      if (mode === 'carry' || mode === 'compact') {
        const { itemsOf } = await import('/js/game/service.js');
        const seen = new Set();
        for (const slot of mode === 'carry' ? ['primary'] : ['sidearm', 'melee']) {
          for (const { id } of itemsOf(slot).filter(item => item.weapon)) {
            const key = slot + ARMS[id].adv;
            if (seen.has(key)) continue;
            seen.add(key);
            a.setLoadout({ [slot]: id });
            const mounted = root.getObjectByName('carried_' + id);
            a.setHeld(id);
            const inHand = a.heldObject();
            for (let j = 0; j < 500 && (!mounted.userData.ready || !inHand.userData.ready); j++)
              await new Promise((r) => setTimeout(r, 10));
            if (!inHand.userData.ready || !mounted.userData.ready) throw Error('Failed to load ' + id);
            for (const next of [id, null]) {
              a.setHeld(next);
              for (let i = 0; i < 142 && !a.weaponReady(next); i++) {
                a.update(1 / 60, 0, true);
                const contacts = checkGeo(undefined, mounted.visible ? mounted : inHand);
                frames++;
                if (Object.keys(contacts).length)
                  failures.push({ id, slot, stage: next ? 'draw' : 'stow', i, contacts });
              }
              if (!a.weaponReady(next)) throw Error('Stalled transfer ' + id);
            }
          }
        }
        return { suit, mode, frames, mounts: seen.size, failures };
      }
      const ids = Object.keys(ARMS).filter((id) => mode === 'hafts'
        ? ['axe','maul'].includes(ARMS[id].form) && id === ARMS[id].adv
        : mode === 'poles'
        ? ARMS[id].form === 'lance' && id === ARMS[id].adv
        : mode === 'blades'
        ? ARMS[id].form === 'blade' && ARMS[id].reach >= 1.75 && id === ARMS[id].adv
        : ARMS[id].ranged);
      if (!ids.length) throw Error('No matching weapons');
      const { gripOf } = await import('/js/render/weapons.js');
      const receiver = mode === 'hafts' ? await loadAdventurer('./assets/soldier.glb') : null;
      const { haftDuration, HAFT_IMPACT } = await import('/js/sim/performance.js');
      let maxGap = 0, maxBend = 0, maxStep = 0, impacts = 0;
      const swings = [];
      const pelvis = root.getObjectByName('pelvis'), foot = root.getObjectByName('foot_l');
      for (const id of ids) {
        a.setHeld(id);
        for (let j = 0; j < 48; j++) a.update(1 / 30, 0, true);
        const gun = a.heldObject();
        for (let j = 0; !gun.userData.ready && j < 250; j++) await new Promise((r) => setTimeout(r, 10));
        if (!gun.userData.ready) throw Error('Weapon did not load ' + id);
        const check = (state) => {
          const contacts = checkGeo();
          frames++;
          if (Object.keys(contacts).length) failures.push({ id, state, contacts });
        };
        if (mode === 'blades' || mode === 'hafts' || mode === 'poles') {
          const meta = gun.userData.meta;
          const marks = (meta.two ? ['r', 'l'] : ['r']).map(side => {
            const grip = gripOf(meta.adv, side), socket = root.getObjectByName('socket_hand_' + side);
            const handle = mode === 'hafts' || mode === 'poles'
              ? new V(0,0,-new V(...grip.p).applyQuaternion(new T.Quaternion(...grip.q).normalize().invert()).z)
              : new V().fromArray(side === 'r' ? meta.grip : meta.off);
            // A round handle can roll, but the corresponding points on the
            // palm and the centreline of the handle must stay together.
            const palm = handle.clone().applyQuaternion(new T.Quaternion().fromArray(grip.q)).add(new V().fromArray(grip.p));
            const bone=k=>root.getObjectByName(k+'_'+side);
            return { side, socket, handle, palm, wrist:bone('hand'),knuckle:bone('middle_01'),elbow:bone('lowerarm') };
          });
          // Repeat the standing moves against a real opponent. Returning
          // from a stopped blow follows a different path from a full miss.
          const cases = [[0, false], [2.5, false]];
          if (receiver) cases.push([0, true]);
          if (receiver && meta.two) cases.push([0, true, true]);
          for (const [speed, contact, inside = false] of cases) {
            if (contact) {
              receiver.object.rotation.y = Math.PI;
              receiver.object.position.z = inside ? .92 : meta.two ? 1.32 : 1;
              receiver.update(1 / 30, 0, true);
              receiver.object.updateMatrixWorld(true);
            }
            for (let i = 0; i < 16; i++) a.update(1 / 30, speed, true);
            for (const m of marks)m.last=null;
            for (let cut = 0; cut < (mode === 'hafts' ? 3 : 4); cut++) {
              let elapsed = 0;
              const times = [];
              const heavy = mode === 'hafts' && meta.two && speed === 0;
              const hipY = pelvis.getWorldPosition(new V()).y;
              const face = meta.strikeFace;
              const headAt = () => gun.localToWorld(new V(face.x, face.y, face.z));
              let last = heavy && headAt(), plant, drift = 0, drop = 0, peak = 0, when = 0, windup = 0, low = Infinity;
              const hit = () => { times.push(elapsed); impacts++; return true; };
              hit.model = () => receiver.object;
              if (!a.melee(id, contact ? hit : null)) throw Error('No cut for ' + id);
              for (let i = 0; i < (mode==='hafts'?38:32); i++) {
                elapsed = (i + 1) / 30;
                a.update(1 / 30, speed, true);
                if (heavy) {
                  const phase = elapsed / haftDuration(ARMS[id]);
                  const pos = headAt(), velocity = pos.distanceTo(last) * 30;
                  last = pos;
                  if (phase < .4) windup = Math.max(windup, velocity);
                  if (velocity > peak) { peak = velocity; when = phase; }
                  if (phase > .36 && phase < .69) {
                    const toe = foot.getWorldPosition(new V());
                    plant ??= toe;
                    drift = Math.max(drift, toe.distanceTo(plant));
                    drop = Math.max(drop, hipY - pelvis.getWorldPosition(new V()).y);
                  }
                  if (phase > .50) low = Math.min(low, pos.y);
                }
                const state = { speed, cut, frame: i, contact, inside };
                check(state);
                for (const m of marks) {
                  const {side,socket,handle,palm}=m;
                  const local=gun.worldToLocal(socket.localToWorld(palm.clone()));
                  if (mode === 'poles') {
                    // Both palms must track the shaft. Only the guide
                    // hand is allowed to travel along its axis.
                    const slide = local.z - marks[0].handle.z;
                    const gap = side === 'r' ? local.distanceTo(handle) : Math.hypot(local.x, local.y);
                    maxGap = Math.max(maxGap, gap);
                    if (!(gap < .002) || (side === 'l' && (slide < .20 || slide > .60)))
                      failures.push({ id, state, side, gap, slide });
                    continue;
                  }
                  if(mode==='hafts'){
                    const P=b=>b.getWorldPosition(new V()), joint=P(m.wrist);
                    const bend=P(m.knuckle).sub(joint).angleTo(joint.sub(P(m.elbow)))*180/Math.PI;
                    const rot=m.wrist.getWorldQuaternion(new T.Quaternion()).normalize();
                    const step=m.last?rot.angleTo(m.last)*180/Math.PI:0;
                    m.last=rot;
                    maxBend=Math.max(maxBend,bend);
                    maxStep=Math.max(maxStep,step);
                    if(bend>55 || step>65)failures.push({id,state,side,bend,step});
                    if(side==='r' && meta.two){
                      if(local.z<.13 || local.z>handle.z+.004)failures.push({id,state,z:local.z});
                      local.z=handle.z;
                    }
                  }
                  const gap=local.distanceTo(handle);
                  if (!(gap <= .003)) failures.push({ id, state, side, gap });
                  maxGap = Math.max(maxGap, gap);
                }
              }
              if (heavy) {
                // The legs should carry the load, with the planted foot
                // steady through impact. A miss carries well past a hit.
                const motion = { id, cut, contact, inside, peak, when, windup, drift, drop, low };
                swings.push(motion);
                if (drift > .04 || drop < .09 || (contact ? low < 1.05 :
                    low > .88 || peak < windup * 1.6 || when < .47 || when > .63))
                  failures.push({ id, motion });
              }
              if (contact) {
                const expected = HAFT_IMPACT * haftDuration(ARMS[id]);
                if (times.length !== 1 || Math.abs(times[0] - expected) > .09)
                  failures.push({ id, cut, times, expected });
              }
            }
          }
        } else if (mode === 'poses') {
          for (const [name, aim, pitch, speed, crouch = 0] of poses) {
            a.setProne(name === 'prone');
            a.aimGun(aim, pitch);
            a.crouch(crouch);
            for (let j = 0; j < 14; j++) a.update(1 / 24, speed, true);
            check(name);
          }
          a.setProne(false);
          a.crouch(0);
          a.aimGun(0, 0);
        } else if (mode === 'ladder') {
          for (let j = 0; j < 24; j++) {
            const pose =
              j < 12 ? ladderPose(ladder, 0.81 + j * 0.05, 1, null, 1.28) : ladderOver(ladder, (j - 12) / 11).pose;
            a.update(0.04, 0, false, { moving: true });
            a.climb(pose, (...p) => p);
            check(j);
          }
          a.update(0, 0, true);
        } else {
          for (let k = 0; k < 120; k++) {
            const aim = Math.min(1, Math.max(0, (k - 16) / 22), Math.max(0, (108 - k) / 15)),
              pitch = k < 42 ? 0 : k < 72 ? 0.86 * Math.sin(((k - 42) / 30) * 2 * Math.PI) : 0;
            const speed = k < 20 ? 4.6 : k < 35 ? 1.6 : k < 75 ? 0 : k < 90 ? 1.5 : 0;
            a.crouch(k >= 64 && k < 96 ? Math.min(1, (k - 64) / 9, (96 - k) / 7) : 0);
            a.moveDir(k > 72 && k < 91 ? Math.PI / 2 : 0);
            if (k === 74 || k === 38 || k === 48 || k === 60) a.fired();
            if (k === 86) {
              // Reproduce both choices of flinch across the catalogue.
              const random = Math.random;
              try {
                Math.random = () => ids.indexOf(id) % 2;
                a.flinch();
              } finally {
                Math.random = random;
              }
            }
            a.aimGun(aim, pitch);
            a.update(1 / 30, speed, true);

            check(k);
          }
        }
      }
      return { suit, mode, soldierId, weapons: ids.length, frames, impacts, maxGap, maxBend, maxStep, swings, failures };
    },
    { suit, mode, soldierId },
  );
  console.log(JSON.stringify(result));
  if (result.failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
