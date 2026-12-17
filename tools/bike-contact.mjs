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
      { VehicleView } = await import('/js/render/vehicles.js'),
      { rideBike } = await import('/js/player/bike.js'),
      { gripRadius, bikeFit, hoverGap } = await import('/js/gen/hover.js'),
      { wristFor } = await import('/js/player/grasp.js');
    const view = new VehicleView(null);
    const stats = { poses: 0, worstWrist: 0, worstAnkle: 0, clamped: 0, misses: 0 };
    const V = (...v) => new T.Vector3(...v);
    const a = await loadAdventurer('./assets/soldier.glb');
    const pos = [2.4, 1.1, -5.3];
    for (const K of Object.values(view.types)) {
      if (K.T.kind !== 'bike') continue;
      const b = bikeFit(K.T);
      const index = K.prims.findIndex((part) => part.slot === 'rack:rubber');
      const grips = K.prims[index].geometry.attributes.position;
      // Derive both grip centres from their rendered vertices, independently
      // of the joint target calculation, including the instance transform.
      const boxes = [new T.Box3(), new T.Box3()];
      for (let i = 0; i < grips.count; i++) {
        const point = V().fromBufferAttribute(grips, i);
        boxes[point.z < K.T.W / 2 ? 0 : 1].expandByPoint(point);
      }
      for (const speed of [0, 8, 20, 34]) {
        for (let n = -10; n <= 10; n++) {
          const steer = n / 10;
          const v = {
            pos,
            colour: 1,
            type: K.T.id,
            facing: n * 0.421,
            speed,
            steer,
            roll: steer * Math.min(0.48, speed * 0.022),
            pitch: 0.2 * Math.sin(n),
            transfer: n,
          };
          view.update([v], 1 / 24);
          a.object.position.set(0, 0, 0);
          a.object.quaternion.identity();
          a.update(1 / 24, 0, true, null, 'sit');
          if (rideBike(a.rig, K.T, v, pos) > 0.001) stats.misses++;
          a.object.updateMatrixWorld(true);
          const matrix = new T.Matrix4();
          K.tier[0].meshes[index].im.getMatrixAt(0, matrix);
          const footFrame = V(...pos);
          footFrame.y += hoverGap;
          const q = new T.Quaternion().setFromEuler(new T.Euler(v.roll, v.facing - Math.PI / 2, v.pitch, 'YZX'));
          for (const [i, side] of ['l', 'r'].entries()) {
            const hand = a.rig.hands[side];
            if (hand.wrist.held) stats.clamped++;
            const centre = boxes[i].getCenter(V()).applyMatrix4(matrix);
            const g = {
              kind: 'pipe',
              E: centre.toArray(),
              O: V(-0.953, -0.303, 0).transformDirection(matrix).toArray(),
              Y: V(-0.303, 0.953, 0).transformDirection(matrix).toArray(),
              C: [0, 0],
              r: gripRadius,
              standoff: 0.073,
            };
            const wrist = V(...wristFor(g, hand));
            stats.worstWrist = Math.max(stats.worstWrist, wrist.distanceTo(hand.hand.getWorldPosition(V())));
            const ankle = V(b.peg - 0.062, b.step + 0.094, (i ? 1 : -1) * b.stance)
              .applyQuaternion(q)
              .add(footFrame);
            stats.worstAnkle = Math.max(
              stats.worstAnkle,
              ankle.distanceTo(a.rig.legs[side][2].getWorldPosition(V())),
            );
          }
          stats.poses++;
        }
      }
    }
    return stats;
  });
  console.log(stats);
  if (
    stats.poses !== 252 ||
    stats.clamped ||
    stats.misses ||
    !(stats.worstWrist < 0.001 && stats.worstAnkle < 0.001)
  )
    process.exitCode = 1;
} finally {
  await browser.close();
}
