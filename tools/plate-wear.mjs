// Development-only browser test. Run with Chrome and Playwright, against
// the local game server. No game initialization or persistent storage.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const app = process.argv[2] || 'http://127.0.0.1:8517';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/model-check', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/addons/"}}</script>',
    }),
  );
  await page.goto(new URL('/model-check', app).href);
  const results = await page.evaluate(async () => {
    const T = await import('three');
    const { loadAdventurer } = await import('/js/player/adventurer.js');
    const { surfaceImpact, attachDamage, clearDamage } = await import('/js/render/impact-wear.js');
    const a = await loadAdventurer('./assets/soldier.glb');
    const root = a.object;
    a.planet = {};
    a.setHeld('rf_varga_line');
    for (let j = 0; j < 52; j++) a.update(1 / 24, 0, true);
    let chest;
    root.traverseVisible((o) => {
      if (o.name?.includes('Carapace') && !o.name.includes('_')) chest = o;
    });
    const original = chest.geometry,
      material = chest.material,
      P = original.attributes.position;
    const before = P.array.slice(),
      v = new T.Vector3(),
      u = new T.Vector3();
    function depth() {
      let max = 0;
      for (let i = 0; i < P.count; i++)
        max = Math.max(
          max,
          v.fromBufferAttribute(P, i).distanceTo(u.fromBufferAttribute(chest.geometry.attributes.position, i)),
        );
      return max;
    }
    function reset() {
      clearDamage(root);
      if (chest.material !== material || chest.geometry !== original || !P.array.every((n, i) => n === before[i]))
        throw Error('Shared armor changed or a replacement retained damage');
    }
    const hit = (x, y, id) => surfaceImpact(root, [x, y, 3], [x, y, 0], id)?.mark;
    if (hit(0.91, 1.25, 'rifle')) throw Error('A miss marked armor');
    const hammer = hit(0.075, 1.355, 'hammer');
    const single = depth();
    if (hammer?.kind !== 'dent' || single < 0.006 || chest.geometry === original) throw Error('Missing dent');
    const pos = chest.geometry.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const delta = v.fromBufferAttribute(pos, j).sub(u.fromBufferAttribute(P, j));
      if (delta.dot(new T.Vector3(...hammer.axis)) > 0.0001) throw Error('Raised impact geometry');
    }
    reset();
    for (let i = 0; i < 8; i++) attachDamage(root, hammer);
    const repeated = depth();
    if (repeated < single || repeated > 0.0131) throw Error('Overlapping dents exceeded depth limit');
    reset();
    const chip = hit(-0.081, 1.32, 'rifle');
    if (chip?.kind !== 'chip' || depth() !== 0) throw Error('Incorrect paint chip');
    reset();
    const { at, bone, q, kind } = chip;
    attachDamage(root, { at, bone, q, kind });
    if (chest.material === material) throw Error('Historical mark missing');
    reset();
    // Approach the same triangle at a glancing angle in the moving chest frame.
    const joint = root.getObjectByName(bone);
    const basis = joint.getWorldQuaternion(new T.Quaternion()).multiply(new T.Quaternion(...q));
    const n = new T.Vector3(0, 0, 1).applyQuaternion(basis);
    const point = joint.localToWorld(new T.Vector3(...at)).addScaledVector(n, -0.001);
    const start = new T.Vector3(0.025, 0, 0.006).applyQuaternion(basis).add(point);
    const graze = surfaceImpact(root, start.toArray(), point.toArray(), 'rifle')?.mark;
    if (graze?.kind !== 'graze' || !graze.tangent) throw Error('Missing glancing scrape');
    reset();
    for (const m of JSON.parse(JSON.stringify([hammer, chip, graze]))) attachDamage(root, m);
    if (Math.abs(depth() - single) > 0.0001) throw Error('Restored shape drifted');
    const renderer = new T.WebGLRenderer(),
      scene = new T.Scene(),
      camera = new T.PerspectiveCamera(35, 1, 0.05, 8);
    renderer.setSize(256, 256);
    camera.position.set(0, 1.35, 1);
    camera.lookAt(0, 1.35, 0);
    scene.add(root, new T.HemisphereLight(0xffffff, 0x505050, 1.5));
    for (let i = 0; i < 16; i++) {
      a.update(1 / 24, 1.5, true);
      renderer.render(scene, camera);
    }
    reset();
    renderer.dispose();
    return { single, repeated, restored: [hammer.kind, chip.kind, graze.kind] };
  });
  if (errors.length) throw Error(errors.join('\n'));
  console.log(results);
} finally {
  await browser.close();
}
