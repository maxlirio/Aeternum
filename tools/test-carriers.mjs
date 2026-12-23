// Measure every shipped weapon mesh, including duplicates sharing an asset.
import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { itemsOf } from '../js/game/service.js';
import { ARMS, ARMS_BY_MODEL } from '../js/gen/weapons.js';
import { carrierPattern } from '../js/player/carrier-fit.js';

const hooks = registerHooks({
  resolve(name, ctx, next) {
    if (name === 'three') name = new URL('../vendor/three/build/three.module.js', import.meta.url).href;
    return next(name, ctx);
  },
});
const { GLTFLoader } = await import('../vendor/three/addons/loaders/GLTFLoader.js');
const { carrierForm, carrierRoll, makeCarrier } = await import('../js/player/carrier-mesh.js');
const { Group, Vector3, MeshBasicMaterial } = await import('three');
hooks.deregister();
const loader = new GLTFLoader().register(() => ({
  name: 'GeometryOnly',
  loadMaterial: async () => new MeshBasicMaterial(),
}));
const seen = new Set();
let sides = 0;
for (const slot of ['primary', 'sidearm']) {
  const back = slot === 'primary';
  for (const { id } of itemsOf(slot).filter(item => item.weapon)) {
    const arm = ARMS[id],
      model = ARMS_BY_MODEL[arm.adv];
    const [start, end] = carrierPattern(model, back);
    if (seen.has(model.id)) continue;
    seen.add(model.id);
    const buf = await readFile(new URL('../assets/weapons/' + model.id + '.glb', import.meta.url));
    const { scene } = await loader.parseAsync(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      ''
    );
    const gun = new Group();
    gun.add(scene);
    const roll = carrierRoll(arm, model, back);
    const form = carrierForm(gun, model, roll, back);
    if (back) {
      assert.ok(end < model.hi[2] - model.grip[2], id);
      for (const h of form.bands) assert.ok(h.every(Number.isFinite), id + ' empty catch');
    } else {
      sides++;
      const rings = form.rings;
      assert.ok(start > model.grip[2] && end > start, id);
      for (let i = 1; i < rings.length; i++) {
        const { h, z } = rings[i];
        assert.ok(rings[i - 1].z < z && h.every((v, j) => v <= rings[i - 1].h[j]), id + ' obstructed draw');
      }
      const trigger = scene.getObjectByName('trigger');
      if (trigger) {
        trigger.geometry.computeBoundingBox();
        const box = trigger.geometry.boundingBox;
        assert.ok(box.min.z >= start && box.max.z <= end, id + ' exposed trigger');
      }
      if (arm.form === 'blade') assert.ok(model.hi[2] < end, id + ' exposed tip');
    }
    for (const sign of back ? [1] : [-1, 1]) {
      const { shell, strap } = makeCarrier(
        form,
        back,
        sign,
        back ? 0.26 : 0.134,
        arm.form === 'blade',
        new Float64Array(24).fill(0.092)
      );
      assert.equal(!!strap, !back);
      for (const mesh of strap ? [shell, strap] : [shell]) {
        const geo = mesh.geometry;
        assert.ok(geo.attributes.position.array.every(Number.isFinite), id + ' positions');
        assert.ok(geo.attributes.normal.array.every(Number.isFinite), id + ' normals');
        if (!back) {
          assert.ok(mesh.material.map && mesh.material.bumpMap, id + ' missing leather texture');
          assert.equal(geo.attributes.uv.count, geo.attributes.position.count, id + ' leather UVs');
          assert.ok(geo.attributes.uv.array.every(Number.isFinite), id + ' invalid leather UVs');
        }
        geo.computeBoundingBox();
        const size = geo.boundingBox.getSize(new Vector3());
        assert.ok(size.length() < 0.65, id + ' carrier dimensions ' + size.toArray());
        geo.dispose();
      }
    }
  }
}
console.log('Fitted', sides, 'compact models on both legs and', seen.size - sides, 'back mounts.');
