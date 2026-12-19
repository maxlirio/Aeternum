// Loading the game's models. They're stored compressed (tools/pack-assets.sh): a third of the download, and small integers in place of floats until they arrive.
import { BufferAttribute, BufferGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
export const gltfLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Copy only the final attributes, never a temporary clone of an entire
// interleaved glTF buffer. Dynamic props still need editable floats. Static
// hulls, decks and rings can keep normal and colour precision from the file.
export function bakedPart(o, compact = false) {
  const src = o.geometry, g = new BufferGeometry();
  if (src.index) g.setIndex(src.index.clone());
  for (const group of src.groups) g.addGroup(group.start, group.count, group.materialIndex);
  g.setDrawRange(src.drawRange.start, src.drawRange.count);
  for (const [key, a] of Object.entries(src.attributes)) {
    const n = a.itemSize;
    const packed = compact && a.normalized && (key === 'normal' || key === 'color');
    if (!a.isInterleavedBufferAttribute && (packed || (a.array instanceof Float32Array && !a.normalized))) {
      g.setAttribute(key, a.clone());
      continue;
    }
    const ArrayType = packed ? a.array.constructor : Float32Array;
    const out = new BufferAttribute(new ArrayType(a.count * n), n, packed);
    for (let i = 0; i < a.count; i++) {
      out.setX(i, a.getX(i));
      if (n > 1) out.setY(i, a.getY(i));
      if (n > 2) out.setZ(i, a.getZ(i));
      if (n > 3) out.setW(i, a.getW(i));
    }
    g.setAttribute(key, out);
  }
  g.applyMatrix4(o.matrixWorld);
  return g;
}
