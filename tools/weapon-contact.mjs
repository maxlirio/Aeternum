// Against a running local game server, with Chrome, Playwright and
// three-mesh-bvh@0.8.3 available to Node (development dependencies only).
// node tools/weapon-contact.mjs http://127.0.0.1:8517 [soldier|warden|lancer|player] [poses|movement|ladder|blades] [soldier-id]
// Checks the posed skin against the rendered weapon. The hands intentionally
// touch the grips and are excluded. No game state or save file is loaded.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const modulePath = join(dirname(require.resolve('three-mesh-bvh')), 'index.module.js');
const [url = 'http://127.0.0.1:8517', suit = 'soldier', mode = 'poses', soldierId = null] = process.argv.slice(2);
if (!['soldier', 'warden', 'lancer', 'player'].includes(suit) || !['poses', 'movement', 'ladder', 'blades'].includes(mode))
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
      const checkGeo = (parts = Object.keys(actorGroups)) => {
        const g = a.heldObject();
        root.updateMatrixWorld(true);
        const key = g.userData.meta.adv;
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
        const weapon = weapons.get(key),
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
      const ids = Object.keys(ARMS).filter((id) => mode === 'blades'
        ? ARMS[id].form === 'blade' && ARMS[id].reach >= 1.75 && id === ARMS[id].adv
        : ARMS[id].ranged);
      if (!ids.length) throw Error('No matching weapons');
      const { gripOf } = await import('/js/render/weapons.js');
      let maxGap = 0;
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
        if (mode === 'blades') {
          const meta = gun.userData.meta;
          const marks = (meta.two ? ['r', 'l'] : ['r']).map(side => {
            const grip = gripOf(meta.adv, side), socket = root.getObjectByName('socket_hand_' + side);
            const handle = new V().fromArray(side === 'r' ? meta.grip : meta.off);
            // A round handle can roll, but the corresponding points on the
            // palm and the centreline of the handle must stay together.
            const palm = handle.clone().applyQuaternion(new T.Quaternion().fromArray(grip.q)).add(new V().fromArray(grip.p));
            return { side, socket, handle, palm };
          });
          for (const speed of [0, 2.5]) {
            for (let i = 0; i < 16; i++) a.update(1 / 30, speed, true);
            for (let cut = 0; cut < 3; cut++) {
              if (!a.melee(id)) throw Error('No cut for ' + id);
              for (let i = 0; i < 32; i++) {
                a.update(1 / 30, speed, true);
                const state = { speed, cut, frame: i };
                check(state);
                for (const { side, socket, handle, palm } of marks) {
                  const gap = socket.localToWorld(palm.clone()).distanceTo(gun.localToWorld(handle.clone()));
                  if (!(gap <= .003)) failures.push({ id, state, side, gap });
                  maxGap = Math.max(maxGap, gap);
                }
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
      return { suit, mode, soldierId, weapons: ids.length, frames, maxGap, failures };
    },
    { suit, mode, soldierId },
  );
  console.log(JSON.stringify(result));
  if (result.failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
