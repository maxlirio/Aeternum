// The looks exported from the ADVENTURER wardrobe (tools/outfits/export-looks.sh → ~/Developer/ADVENTURER/out/game/aeternum/looks/<id>.glb),
// made into what the game wears: assets/outfits/<id>.glb holds the look's meshes on the body's own skeleton and nothing else. The clips stay with
// the body the game loads (the look is bound to that skeleton by bone name: js/player/outfit.js), and the pictures go to assets/outfits/tex/ under
// the hash of what's in them, so a cloth weave that twenty looks share is one file. Also writes js/gen/outfitdata.js: for each look, the parts
// that can be dyed (which meshes, and the colour they're made in).
//   node tools/outfits/pack-outfits.mjs [id ...]
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'fs';
import { createHash } from 'crypto';
import { join } from 'path';
import { zoneOf } from '../../js/game/outfits.js';

const SRC = process.env.LOOKS || process.env.HOME + '/Developer/ADVENTURER/out/game/aeternum/looks', OUT = 'assets/outfits', TEX = join(OUT, 'tex');
mkdirSync(TEX, { recursive: true });
const only = process.argv.slice(2);
const ids = readFileSync('tools/outfits/looks.txt', 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('|')[0]).filter(id => existsSync(join(SRC, id + '.glb')));

const hex = c => '#' + [0, 1, 2].map(i => { const v = Math.max(0, Math.min(1, c[i])), s = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(s * 255).toString(16).padStart(2, '0'); }).join('');

const HAIR = /^Cards_Scalp/, HAIR_FROM = 'gym';
// a glb of J with only what its nodes still use: the meshes they name, the accessors those and the skins read, the views under them
function glbOf(J, BIN) {
  const view = i => { const V = J.bufferViews[i]; return BIN.subarray(V.byteOffset || 0, (V.byteOffset || 0) + V.byteLength); };
  const accMap = new Map(), accs = [], viewMap = new Map(), views = [], chunks = []; let off = 0;
  const keepView = v => { if (viewMap.has(v)) return viewMap.get(v); const V = J.bufferViews[v], raw = view(v), pad = (4 - off % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; }
    const o = { buffer: 0, byteOffset: off, byteLength: raw.length }; if (V.byteStride) o.byteStride = V.byteStride; if (V.target) o.target = V.target; chunks.push(raw); off += raw.length; views.push(o); viewMap.set(v, views.length - 1); return views.length - 1; };
  const keep = a => { if (a == null) return a; if (accMap.has(a)) return accMap.get(a); const A = { ...J.accessors[a] }; if (A.bufferView != null) A.bufferView = keepView(A.bufferView); if (A.sparse) throw new Error('sparse accessor'); accs.push(A); accMap.set(a, accs.length - 1); return accs.length - 1; };
  const meshMap = new Map(), meshes = [];
  for (const n of J.nodes) { if (n.mesh == null) continue; if (!meshMap.has(n.mesh)) { const m = JSON.parse(JSON.stringify(J.meshes[n.mesh]));
      for (const p of m.primitives) { for (const k of Object.keys(p.attributes)) p.attributes[k] = keep(p.attributes[k]); if (p.indices != null) p.indices = keep(p.indices); if (p.targets) p.targets = p.targets.map(t => Object.fromEntries(Object.entries(t).map(([k, a]) => [k, keep(a)]))); }
      meshes.push(m); meshMap.set(n.mesh, meshes.length - 1); } n.mesh = meshMap.get(n.mesh); }
  for (const s of J.skins || []) s.inverseBindMatrices = keep(s.inverseBindMatrices);
  J.meshes = meshes; J.accessors = accs; J.bufferViews = views;
  const bin = Buffer.concat(chunks), binPad = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]); J.buffers = [{ byteLength: binPad.length }];
  let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binPad.length, 8);
  const c0 = Buffer.alloc(8); c0.writeUInt32LE(js.length, 0); c0.writeUInt32LE(0x4e4f534a, 4); const c1 = Buffer.alloc(8); c1.writeUInt32LE(binPad.length, 0); c1.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, c0, js, c1, binPad]);
}

const data = existsSync('js/gen/outfitdata.js') ? JSON.parse(readFileSync('js/gen/outfitdata.js', 'utf8').replace(/^[\s\S]*?export const OUTFIT_DATA = /, '').replace(/;\s*$/, '')) : {};
for (const id of ids) {
  if (only.length && !only.includes(id)) continue;
  const glb = readFileSync(join(SRC, id + '.glb')), jl = glb.readUInt32LE(12), J = JSON.parse(glb.subarray(20, 20 + jl).toString()), binAt = 20 + jl + 8, BIN = glb.subarray(binAt, binAt + glb.readUInt32LE(20 + jl));
  const view = i => { const V = J.bufferViews[i]; return BIN.subarray(V.byteOffset || 0, (V.byteOffset || 0) + V.byteLength); };
  // the pictures, out
  J.images = (J.images || []).map(im => { const raw = view(im.bufferView), ext = im.mimeType === 'image/webp' ? 'webp' : im.mimeType === 'image/png' ? 'png' : 'jpg', name = createHash('sha1').update(raw).digest('hex').slice(0, 14) + '.' + ext, f = join(TEX, name);
    if (!existsSync(f)) writeFileSync(f, raw); return { uri: 'tex/' + name }; });
  delete J.animations;
  // the hair is the same on every bare head (127,000 vertices of it): one file of its own (hair.glb), worn with any look that shows it
  const bare = J.nodes.some(n => HAIR.test(n.name || ''));
  if (bare && (!existsSync(join(OUT, 'hair.glb')) || id === HAIR_FROM)) { const H = JSON.parse(JSON.stringify(J)); for (const n of H.nodes) if (n.mesh != null && !HAIR.test(n.name || '')) { delete n.mesh; delete n.skin; } writeFileSync(join(OUT, 'hair.glb'), glbOf(H, BIN)); }
  for (const n of J.nodes) if (HAIR.test(n.name || '')) { delete n.mesh; delete n.skin; }
  // what can be dyed
  const zones = {}; let tris = 0;
  for (const n of J.nodes) { if (n.mesh == null) continue; const M = J.meshes[n.mesh]; for (const p of M.primitives) tris += (p.indices != null ? J.accessors[p.indices].count : J.accessors[p.attributes.POSITION].count) / 3;
    const z = zoneOf(n.name); if (!z) continue; z.label ??= z.name; const c = J.materials[M.primitives[0].material]?.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1];
    (zones[z.key] ||= { name: z.label, meshes: [], colour: hex(c) }).meshes.push(n.name); }
  const out = glbOf(J, BIN); writeFileSync(join(OUT, id + '.glb'), out);
  data[id] = { zones, hair: bare, lamp: J.nodes.some(n => n.mesh != null && /Helm_visor/.test(n.name || '')), tris: Math.round(tris), kb: Math.round(out.length / 1024) };
  console.log(id.padEnd(10), (data[id].kb / 1024).toFixed(2) + ' MB', Math.round(tris) + ' tris', Object.entries(zones).map(([k, z]) => `${k} ${z.colour}`).join(' '), '|', J.nodes.filter(n => n.mesh != null && !zoneOf(n.name)).map(n => n.name || '·').join(' '));
}
writeFileSync('js/gen/outfitdata.js', `// Written by tools/outfits/pack-outfits.mjs: each look in assets/outfits, the parts of it that take a dye (their meshes, the colour they're made in), whether the head is bare.\nexport const OUTFIT_DATA = ${JSON.stringify(data, null, 1)};\n`);
console.log('pictures:', readdirSync(TEX).length, 'files');
