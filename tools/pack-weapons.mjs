// The held weapons, from the character project (read only): ~/Developer/ADVENTURER/out/weapons/*.glb with their wear and surface textures,
// and the stored grips (game/grip/grips.json: for each weapon and hand, where the weapon lies in the hand's socket and how each finger is
// closed on it). Copies them to assets/weapons and writes js/gen/armsdata.js (what the game's rules need of each: name, family, hands, the
// grip points, the muzzle, the stock). Run again whenever the weapons or the grips change there:  node tools/pack-weapons.mjs
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const SRC = process.env.ADVENTURER || join(process.env.HOME, 'Developer/ADVENTURER'), W = join(SRC, 'out/weapons'), OUT = 'assets/weapons';
const idx = JSON.parse(readFileSync(join(W, 'index.json'), 'utf8')), list = idx.weapons || idx;
mkdirSync(join(OUT, 'wear'), { recursive: true }); mkdirSync(join(OUT, 'tex'), { recursive: true });
let bytes = 0; const used = new Set();
for (const w of list) { const f = join(W, w.id + '.glb'), b = readFileSync(f); copyFileSync(f, join(OUT, w.id + '.glb')); bytes += b.length;
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); for (const im of j.images || []) if (im.uri) used.add(im.uri); }
for (const u of used) { const f = join(W, u); if (!existsSync(f)) { console.warn('missing', u); continue; } copyFileSync(f, join(OUT, u)); bytes += readFileSync(f).length; }
const r3 = v => v ? v.map(x => +x.toFixed(4)) : null;
const data = list.map(w => ({ id: w.id, name: w.name, family: w.family, hands: w.hands, len: +w.length.toFixed(3), cls: w.hint?.class || null, grip: r3(w.grips?.[0]?.pos), grip2: r3(w.grips?.[1]?.pos), muzzle: r3(w.muzzle), stock: r3(w.stock), lo: r3(w.bounds?.lo), hi: r3(w.bounds?.hi), palette: w.palette }));
writeFileSync('js/gen/armsdata.js', `// Made by tools/pack-weapons.mjs from the character project's weapons (out/weapons/index.json). Do not edit: run the tool.\n// Each: where the main hand takes it (grip), the second hand (grip2), the muzzle, the stock's end, its box (lo, hi): metres, +z forward, +y up.\nexport const ARMS_DATA = ${JSON.stringify(data).replace(/\},\{/g, '},\n  {').replace(/^\[/, '[\n  ').replace(/\]$/, '\n]')};\n`);
const grips = JSON.parse(readFileSync(join(SRC, 'game/grip/grips.json'), 'utf8')).filter(g => g.kind === 'grip').map(g => ({ weapon: g.weapon, hand: g.hand, p: g.offset.p, q: g.offset.q, fingers: g.fingers, spin: !!g.derived?.spin }));
writeFileSync(join(OUT, 'grips.json'), JSON.stringify(grips));
// the body with the recorded takes baked in (the moves page's own pack), and the holder (its clip builders: the takes joined to their stances)
{ const pack = join(SRC, 'web/assets/packs/soldier.glb'); if (existsSync(pack)) { copyFileSync(pack, 'assets/soldier.glb'); console.log('body pack', (readFileSync(pack).length / 1e6).toFixed(1), 'MB'); }
  mkdirSync('js/player/hold', { recursive: true }); copyFileSync(join(SRC, 'game/grip/grip.js'), 'js/player/hold/grip.js'); copyFileSync(join(SRC, 'game/grip/grips.json'), 'js/player/hold/grips.json'); }
console.log(`${list.length} weapons, ${used.size} textures, ${(bytes / 1e6).toFixed(1)} MB; ${grips.length} stored grips (${new Set(grips.map(g => g.weapon)).size} weapons)`);
