// The wardrobe's rules (js/game/outfits.js) and its files: node tools/outfits/test.mjs
import { readFileSync, existsSync } from 'fs';
import { OUTFITS, DYES, WARDROBE, BASE, ISSUE_OUTFIT, dyeKey, hasLook, lookFile, zonesOf, setDye, worn, zoneOf } from '../../js/game/outfits.js';
import { CUTS, PACKS } from '../../js/game/field-kit.js';
import { kitOf, buy, fit } from '../../js/game/service.js';
import { OUTFIT_DATA } from '../../js/gen/outfitdata.js';
let bad = 0; const check = (ok, what) => { if (!ok) { bad++; console.log('  FAIL', what); } };
// every look that's been made has a name and a price, and every named look has a file (or is the issue one)
for (const id of Object.keys(OUTFIT_DATA)) check(OUTFITS[id], `look ${id} has a file but no entry`);
for (const id of Object.keys(OUTFITS)) check(hasLook(id), `look ${id} is named but hasn't been made`);
const base = JSON.parse((b => b.subarray(20, 20 + b.readUInt32LE(12)).toString())(readFileSync('assets/soldier.glb'))), bones = new Set(base.nodes.map(n => n.name));
for (const [id, D] of Object.entries(OUTFIT_DATA)) {
  const f = lookFile(id).replace('./', ''); check(existsSync(f), `${f} is there`); if (!existsSync(f)) continue;
  const g = readFileSync(f), J = JSON.parse(g.subarray(20, 20 + g.readUInt32LE(12)).toString());
  check(!J.animations, `${id}: carries no clips`); check(g.length < 4e6, `${id}: under 4 MB (${(g.length / 1e6).toFixed(1)})`);
  for (const im of J.images || []) check(im.uri && existsSync('assets/outfits/' + im.uri), `${id}: picture ${im.uri} is there`);
  for (const j of J.skins[0].joints) check(bones.has(J.nodes[j].name), `${id}: bone ${J.nodes[j].name} is one the body has`);
  check(J.skins.length === 1, `${id}: one skin`); check(Object.keys(D.zones).length > 0, `${id}: something on it takes a dye`);
  for (const z of Object.values(D.zones)) for (const m of z.meshes) check(J.nodes.some(n => n.name === m && n.mesh != null), `${id}: dyed mesh ${m} is in the file`);
  for (const n of J.nodes) if (n.mesh != null && !n.skin && n.skin !== 0) { const p = J.nodes.find(q => (q.children || []).includes(J.nodes.indexOf(n))); check(p && bones.has(p.name), `${id}: a loose mesh rides a node the body has`); }
}
// the armoury's entries
check(WARDROBE[ISSUE_OUTFIT]?.issue && WARDROBE[ISSUE_OUTFIT].value === 0, 'the issue look is free');
check(Object.values(WARDROBE).every(C => C.slot === 'outfit' || C.slot === 'dye'), 'looks and dyes only');
check(zoneOf('Boot+ThighPlate+Carapace').key === 'plates' && zoneOf('Bomber+Bomber_pocket').key === 'jacket' && zoneOf('Bomber_strap') === null && zoneOf('Wrist+Boot').key === 'feet', 'parts are told by their names');
// wearing and dyeing
{ const K = { owned: { [ISSUE_OUTFIT]: 1 }, loadout: { outfit: ISSUE_OUTFIT } }, some = Object.keys(OUTFIT_DATA)[0];
  check(existsSync('assets/outfits/hair.glb') || !Object.values(OUTFIT_DATA).some(D => D.hair), 'the hair has its file');
  check(worn(K).look === BASE && worn(K).file === null, 'the issue look is the body as it loads');
  check(!setDye(K, BASE, 'plates', 'crimson'), 'a dye you don\'t own doesn\'t take');
  K.owned[dyeKey('crimson')] = 1; check(setDye(K, BASE, 'plates', 'crimson') && worn(K).dyes.plates === DYES.crimson.hex, 'one you own does');
  check(setDye(K, BASE, 'plates', null) && !('plates' in worn(K).dyes), 'and comes off');
  if (some) { K.loadout.outfit = 'outfit_' + some; check(worn(K).look === BASE, 'a look you don\'t own isn\'t worn'); K.owned['outfit_' + some] = 1; const W = worn(K); check(W.look === some && W.file === `./assets/outfits/${some}.glb`, 'one you own is');
    check(zonesOf(some).length > 0 && zonesOf(some).every(z => /^#[0-9a-f]{6}$/.test(z.colour)), 'its parts and their colours'); setDye(K, BASE, 'plates', 'crimson'); check(!worn(K).dyes.plates, 'a dye is on the look it was put on, not on the others'); }
  K.loadout.outfit = 'outfit_nothing'; check(worn(K).look === BASE, 'a look that isn\'t there any more falls back to issue'); }
// Each new cut owns its defaults and dyes even if two looks share a base file.
for (const [id, cut] of Object.entries(CUTS)) {
  const sku = 'outfit_' + id;
  const meta = {}, kit = kitOf(meta), purse = { credits: cut.value };
  check(!fit(kit, 'outfit', sku), id + ' needs a purchase');
  check(buy(kit, purse, sku).ok && purse.credits === 0, id + ' charges the listed price');
  check(fit(kit, 'outfit', sku), id + ' equips');
  check(worn(kit).lamp === !!OUTFIT_DATA[cut.base].lamp, id + ' keeps helmet lamp setting');
  const zones = zonesOf(id);
  for (const [key,colour] of Object.entries(cut.colours))
    check(zones.some(z => z.key === key && z.colour === colour), id + ' default ' + key);
  const part = PACKS[id] ? 'pack' : 'jacket';
  kit.owned[dyeKey('mint')] = 1;
  setDye(kit,id,part,'mint');
  const restored = worn(kitOf(JSON.parse(JSON.stringify(meta))));
  check(restored.cut === id && restored.dyes[part] === DYES.mint.hex, id + ' restores its cut and dye');
  check(restored.file === lookFile(cut.base) && !kit.owned['outfit_' + cut.base], id + ' is independent');
}
for (const [id, pack] of Object.entries(PACKS)) {
  check(hasLook(id) && zonesOf(id).some(z => z.key === 'pack' && z.colour === pack[2]), id + ' pack dye');
}
console.log(bad ? `${bad} failed` : `wardrobe: ok (${Object.keys(OUTFITS).length} looks, ${Object.keys(DYES).length} dyes)`); process.exit(bad ? 1 : 0);
