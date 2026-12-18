// Putting a look on the body. The body the game loads (its skeleton, its clips, the issue hardsuit) stays; a look's file (assets/outfits/<id>.glb,
// tools/outfits) holds only meshes, skinned to the same bones, and they're bound to the loaded skeleton by bone name. The issue look's own meshes
// are kept aside, so it can be put back. Then the dyes: each part of the look that takes one gets its colour, the rest stay as they're made.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finishGarment } from './garment-finish.js';
import { fitShoulders } from './shoulders.js';
import { addLining } from './lining.js';
import { zoneOf } from '../game/outfits.js';

const nameOf = o => o.userData?.name ?? o.name ?? '';
const files = new Map();      // url → the loaded file (one fetch however often it's put on)
const load = url => { let p = files.get(url); if (!p) { p = new GLTFLoader().loadAsync(url); files.set(url, p); p.catch(() => files.delete(url)); } return p; };

export { load as loadOutfit };

// root: the loaded body's scene. look: { file (null: the issue look), hair (its file, with a bare head), dyes: { zone: '#hex' } }. → { zones: { key: { name, colour, meshes } } } of what's on now
export async function wear(root, look = {}) {
  const S = root.userData.outfit ??= { base: null, on: [], file: null };
  if (!S.base) {
    S.base = [];
    root.traverse(o => { if (o.isMesh) S.base.push([o, o.parent]); });
    addLining(S.base);
    for(const [m,parent] of S.base) if(!m.parent)parent.add(m);
  }
  const file = look.file || null;
  if (file !== S.file) {
    let fresh = null;
    if (file) {
      const gs = await Promise.all([file, look.hair].filter(Boolean).map(load)), bones = new Map(), nodes = new Map();
      root.traverse(o => { if (o.isBone) bones.set(o.name, o); if (o.name && !nodes.has(o.name)) nodes.set(o.name, o); });
      const home = S.base.find(([m]) => m.isSkinnedMesh)?.[1] || root; fresh = [];
      const src = []; for (const g of gs) g.scene.traverse(o => { if (o.isMesh) src.push(o); });
      for (const m of src) {
        if (m.isSkinnedMesh) {
          const bs = m.skeleton.bones.map(b => bones.get(b.name)); if (bs.some(b => !b)) throw new Error(`look ${file}: a bone the body hasn't got (${m.skeleton.bones.find(b => !bones.get(b.name))?.name})`);
          const c = new THREE.SkinnedMesh(m.geometry, Array.isArray(m.material) ? m.material.map(q => q.clone()) : m.material.clone()); c.name = m.name; c.userData = { ...m.userData };
          c.bind(new THREE.Skeleton(bs, m.skeleton.boneInverses.map(q => q.clone())), m.bindMatrix.clone()); fresh.push([c, home]);
        } else {      // (the eyes: plain meshes that ride a head node)
          const p = nodes.get(m.parent?.name); if (!p) continue;
          const c = new THREE.Mesh(m.geometry, m.material.clone()); c.name = m.name; c.userData = { ...m.userData }; c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); fresh.push([c, p]);
        }
      }
      addLining(fresh);
    }
    for (const [m] of S.on) { m.parent?.remove(m); for (const q of [].concat(m.material)) q.dispose(); }
    for (const [m, p] of S.base) { if (fresh) p.remove(m); else p.add(m); }
    S.on = fresh || []; for (const [m, p] of S.on) p.add(m);
    S.file = file;
  }
  // the dyes
  const zones = {};
  for (const [m] of (S.file ? S.on : S.base)) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    fitShoulders(m);
    finishGarment(m);
    if (m.isSkinnedMesh && !/^(Body|Cards|Eye|Caruncle)/.test(m.name)) {
      for (const q of [].concat(m.material)) q.side = THREE.DoubleSide;
    }
    const z = zoneOf(nameOf(m)); if (!z) continue;
    for (const q of [].concat(m.material)) { q.userData.c0 ??= q.color.clone(); const d = look.dyes?.[z.key]; if (d) q.color.set(d); else q.color.copy(q.userData.c0);
      (zones[z.key] ||= { name: z.label, colour: '#' + q.userData.c0.getHexString(), meshes: [] }).meshes.push(nameOf(m)); }
  }
  return { zones };
}
