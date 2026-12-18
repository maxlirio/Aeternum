// Run against the game server, with the same Playwright setup as arm-motion.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/kit-check', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>',
    }),
  );
  await page.goto(new URL('/kit-check', process.argv[2] || 'http://127.0.0.1:8517').href);
  const result = await page.evaluate(async () => {
    const T = await import('three');
    const { OUTFITS, lookOf } = await import('/js/game/outfits.js');
    const { CUTS, PACKS } = await import('/js/game/field-kit.js');
    const { loadAdventurer } = await import('/js/player/adventurer.js');
    const { wear } = await import('/js/player/outfit.js');
    const actor = await loadAdventurer('./assets/soldier.glb');
    const root = actor.object;
    const v = new T.Vector3();
    let checks = 0;
    const verify = (condition, msg) => {
      if (!condition) throw Error(msg);
      checks++;
    };
    const dress = async (id, dyes = {}) => wear(root, { ...lookOf(id), dyes });
    const order = Object.keys(OUTFITS);
    for (const id of [...order, 'trooper']) {
      const cut = CUTS[id];
      if (cut) await dress(cut.base);
      const { zones } = await dress(id);
      const layers = [];
      root.traverseVisible((o) => {
        if (o.isSkinnedMesh) layers.push(o);
      });
      const packs = layers.filter((o) => o.name === 'Pack');
      verify(packs.length === Number(!!PACKS[id]), id + ' pack count');
      verify(!layers.some((o) => /^Pack_/.test(o.name)), id + ' duplicate harness');
      for (const [name, colour] of Object.entries(cut?.colours || {}))
        verify(zones[name]?.colour === colour, id + ' ' + name + ' defaults');
      for (const m of layers.filter((m) => /^(Pack|Webbing|Hardware)$/.test(m.name))) {
        const { position, skinWeight, skinIndex } = m.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          let sum = 0;
          for (let k = 0; k < 4; k++) {
            const w = skinWeight.getComponent(i, k);
            if (!Number.isFinite(w) || w < 0 || !m.skeleton.bones[skinIndex.getComponent(i, k)])
              throw Error(id + ' joint');
            sum += w;
          }
          if (Math.abs(sum - 1) > 0.0001) throw Error(id + ' weight');
        }
      }
      if (packs.length) {
        const [bag] = packs,
          colour = PACKS[id][2];
        verify('#' + bag.material.color.getHexString() === colour, id + ' base colour');
        await dress(id, { pack: '#ab1234' });
        verify(bag.material.color.getHexString() === 'ab1234', id + ' pack dye');
        await dress(id);
        verify('#' + bag.material.color.getHexString() === colour, id + ' dye removed');
        for (const speed of [0, 3.4, 1.3]) {
          actor.crouch(speed === 1.3 ? 1 : 0);
          for (let i = 0; i < 20; i++) actor.update(1 / 30, speed, true);
          root.updateMatrixWorld(true);
          const box = new T.Box3();
          for (let i = 0; i < bag.geometry.attributes.position.count; i++) {
            bag.getVertexPosition(i, v).applyMatrix4(bag.matrixWorld);
            box.expandByPoint(root.worldToLocal(v));
          }
          const chest = root.worldToLocal(root.getObjectByName('spine_03').getWorldPosition(new T.Vector3()));
          verify(box.getCenter(v).distanceTo(chest) < 0.45, id + ' attachment at ' + speed);
          verify(box.getSize(v).length() < 0.84, id + ' stretched at ' + speed);
        }
        actor.crouch(0);
      }
      if (cut) {
        await dress(cut.base);
        verify(root.userData.outfit.cut === null, id + ' returns to foundation');
      }
    }
    return { looks: order.length, checks };
  });
  if (errors.length) throw Error(errors.join('\n'));
  console.log(result);
} finally {
  await browser.close();
}
