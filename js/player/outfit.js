import { suitImages } from '../render/image-budget.js';
// Putting a look on the body. The body the game loads (its skeleton, its clips, the issue hardsuit) stays; a look's file (assets/outfits/<id>.glb,
// tools/outfits) holds only meshes, skinned to the same bones, and they're bound to the loaded skeleton by bone name. The issue look's own meshes
// are kept aside, so it can be put back. Then the dyes: each part of the look that takes one gets its colour, the rest stay as they're made.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finishGarment } from './garment-finish.js';
import { fitGear } from './field-gear.js';
import { CUTS } from '../game/field-kit.js';
import { fitThumbs } from './hand-pose.js';
import { fitShoulders } from './shoulders.js';
import { addLining } from './lining.js';
import { zoneOf } from '../game/outfits.js';

const nameOf = (o) => o.userData?.name ?? o.name ?? '';
// Outfits use the same content-addressed images. Coalesce even simultaneous loads,
// but keep samplers, UV transforms and colour space local to each glTF texture.
const sources = new Map();
const outfitLoader = new GLTFLoader().register(suitImages).register((parser) => {
  const decode = parser.loadImageSource.bind(parser);
  parser.loadImageSource = (index, loader) => {
    const uri = parser.json.images[index].uri;
    if (!uri?.startsWith('tex/')) return decode(index, loader);
    const key = new URL(uri, new URL(parser.options.path, document.baseURI)).href;
    let source = sources.get(key);
    if (!source) {
      source = decode(index, loader);
      sources.set(key, source);
      source.catch(() => sources.delete(key));
    }
    return source.then((texture) => texture.clone());
  };
  return { name: 'SharedOutfitImages' };
});
const files = new Map(); // url → the loaded file (one fetch however often it's put on)
const load = (url) => {
  let p = files.get(url);
  if (!p) {
    p = outfitLoader.loadAsync(url).then(({ scene }) => ({ scene }));
    files.set(url, p);
    p.catch(() => files.delete(url));
  }
  return p;
};

export { load as loadOutfit };

// The hooded shell shares the off-duty tee, whose loose lower hem
// projects past the jacket. Tuck just that layer inside the trousers.
const tucked = new WeakMap();
function tuckHem(mesh) {
  const src = mesh.geometry;
  if (tucked.has(src)) {
    mesh.geometry = tucked.get(src);
    return;
  }
  const g = src.clone(),
    p = g.attributes.position,
    sk = mesh.skeleton;
  const toRest = sk.boneInverses[sk.bones.findIndex((b) => b.name === 'pelvis')].clone().multiply(mesh.bindMatrix);
  const out = toRest.clone().invert(),
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(toRest);
    const k = 1 - THREE.MathUtils.smoothstep(v.y, 0.086, 0.32);
    if (k === 0) continue;
    v.x *= 1 - 0.31 * k;
    v.z *= 1 - 0.39 * k;
    v.y += 0.024 * k;
    v.applyMatrix4(out);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  tucked.set(src, g);
  mesh.geometry = g;
}

// Recolouring a worn item must not apply the two shape adjustments again.
const fittedMeshes = new WeakSet();

// The playable rig owns its back slot. NPC outfits without a loadout
// can still carry the occupational gear that goes with their work.
export function reserveBack(root) {
  const outfit = root.userData.outfit;
  if (!outfit || outfit.reserved) return;
  outfit.reserved = true;
  for (const [m] of outfit.file ? outfit.on : outfit.base)
    if (m.userData.backpack) m.removeFromParent();
}

// root: the loaded body's scene. look: { file (null: the issue look), hair (its file, with a bare head), dyes: { zone: '#hex' } }. → { zones: { key: { name, colour, meshes } } } of what's on now
export async function wear(root, look = {}, { slimSleeves = false } = {}) {
  const S = (root.userData.outfit ??= { base: null, on: [], file: null });
  if (!S.base) {
    S.base = [];
    root.traverse((o) => {
      if (o.isMesh) S.base.push([o, o.parent]);
    });
    if (S.base.some(([m]) => m.name.includes('Lifepack'))) fitGear(S.base, 'trooper');
    addLining(S.base);
    for (const [m, parent] of S.base) if (!m.parent) parent.add(m);
  }
  const file = look.file || null;
  const cut = look.cut || null;
  if (file !== S.file || cut !== (S.cut || null)) {
    let fresh = null;
    if (file) {
      const gs = await Promise.all([file, look.hair].filter(Boolean).map(load)),
        bones = new Map(),
        nodes = new Map();
      root.traverse((o) => {
        if (o.isBone) bones.set(o.name, o);
        if (o.name && !nodes.has(o.name)) nodes.set(o.name, o);
      });
      const home = S.base.find(([m]) => m.isSkinnedMesh)?.[1] || root;
      fresh = [];
      const src = [];
      for (const g of gs)
        g.scene.traverse((o) => {
          if (o.isMesh) src.push(o);
        });
      for (const m of src) {
        if (m.isSkinnedMesh) {
          const bs = m.skeleton.bones.map((b) => bones.get(b.name));
          if (bs.some((b) => !b))
            throw new Error(
              `look ${file}: a bone the body hasn't got (${m.skeleton.bones.find((b) => !bones.get(b.name))?.name})`,
            );
          const c = new THREE.SkinnedMesh(
            m.geometry,
            Array.isArray(m.material) ? m.material.map((q) => q.clone()) : m.material.clone(),
          );
          c.name = m.name;
          c.userData = { ...m.userData };
          c.bind(
            new THREE.Skeleton(
              bs,
              m.skeleton.boneInverses.map((q) => q.clone()),
            ),
            m.bindMatrix.clone(),
          );
          fresh.push([c, home]);
        } else {
          // (the eyes: plain meshes that ride a head node)
          const p = nodes.get(m.parent?.name);
          if (!p) continue;
          const c = new THREE.Mesh(m.geometry, m.material.clone());
          c.name = m.name;
          c.userData = { ...m.userData };
          c.position.copy(m.position);
          c.quaternion.copy(m.quaternion);
          c.scale.copy(m.scale);
          fresh.push([c, p]);
        }
      }
      if (file.endsWith('/hood.glb')) {
        const tee = fresh.find(([m]) => m.name === 'Tee');
        if (tee) tuckHem(tee[0]);
      }
      fitGear(
        fresh,
        cut ||
          file
            .split('/')
            .pop()
            .replace(/\.glb$/, ''),
      );
      addLining(fresh);
    }
    for (const [m] of S.on) {
      m.parent?.remove(m);
      m.skeleton?.dispose();
      for (const q of [].concat(m.material)) q.dispose();
    }
    for (const [m, p] of S.base) {
      if (fresh || (S.reserved && m.userData.backpack)) p.remove(m);
      else p.add(m);
    }
    S.on = fresh || [];
    for (const [m, p] of S.on) if (!S.reserved || !m.userData.backpack) p.add(m);
    S.file = file;
    S.cut = cut;
  }
  // the dyes
  const zones = {};
  for (const [m] of S.file ? S.on : S.base) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    if (!fittedMeshes.has(m)) {
      if (!m.userData.kit) fitShoulders(m, slimSleeves);
      fitThumbs(m);
      fittedMeshes.add(m);
    }
    finishGarment(m, cut);
    if (m.isSkinnedMesh && !/^(Body|Cards|Eye|Caruncle)/.test(m.name)) {
      for (const q of [].concat(m.material)) q.side = THREE.DoubleSide;
    }
    const z = zoneOf(nameOf(m));
    if (!z) continue;
    for (const q of [].concat(m.material)) {
      q.userData.c0 ??= CUTS[cut]?.colours[z.key] ? new THREE.Color(CUTS[cut].colours[z.key]) : q.color.clone();
      const d = look.dyes?.[z.key];
      if (d) q.color.set(d);
      else q.color.copy(q.userData.c0);
      (zones[z.key] ||= { name: z.label, colour: '#' + q.userData.c0.getHexString(), meshes: [] }).meshes.push(
        nameOf(m),
      );
    }
  }
  return { zones };
}
