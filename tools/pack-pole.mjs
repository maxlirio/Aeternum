// The optional bare rig has the same joints, but lacks the soldier's thrust.
// Copy only that animation when updating assets/soldier.glb.
import { readFileSync, writeFileSync } from 'node:fs';

const glb = readFileSync('assets/soldier.glb');
const end = 20 + glb.readUInt32LE(12);
const source = JSON.parse(glb.subarray(20, end));
const clip = source.animations.find(a => a.name === 'kv_pole_thrust');
const nodes = [], accessors = [], chunks = [], joints = new Map(), tracks = new Map();
let bytes = 0;
function track(index) {
  if (tracks.has(index)) return tracks.get(index);
  const a = source.accessors[index], view = source.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
  if (!n || a.componentType !== 5126 || view.byteStride || a.sparse) throw Error('Unexpected track layout');
  const start = end + 8 + (view.byteOffset || 0) + (a.byteOffset || 0);
  chunks.push(glb.subarray(start, start + 4 * n * a.count));
  tracks.set(index, accessors.length);
  accessors.push({ ...a, bufferView: 0, byteOffset: bytes });
  bytes += 4 * n * a.count;
  return tracks.get(index);
}
for (const { target } of clip.channels) {
  const { node } = target;
  if (!joints.has(node)) {
    joints.set(node, nodes.length);
    nodes.push({ name: source.nodes[node].name });
  }
  target.node = joints.get(node);
}
for (const s of clip.samplers) {
  s.input = track(s.input);
  s.output = track(s.output);
}
const json = JSON.stringify({
  asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }],
  animations: [clip], nodes, accessors, bufferViews: [{ buffer: 0, byteLength: bytes }], buffers: [{ byteLength: bytes }]
});
const meta = Buffer.from(json + ' '.repeat((4 - Buffer.byteLength(json) % 4) % 4));
const word = (value) => { const b = Buffer.alloc(4); b.writeUInt32LE(value); return b; };
writeFileSync('assets/anims/pole-thrust.glb', Buffer.concat([
  Buffer.from('glTF'), word(2), word(28 + meta.length + bytes), word(meta.length), Buffer.from('JSON'),
  meta, word(bytes), Buffer.from('BIN\0'), ...chunks
]));
