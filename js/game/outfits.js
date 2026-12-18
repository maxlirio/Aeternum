// What you wear: looks you own, and the dyes you own to colour them with. A look is a whole outfit, made as one (its layers fitted to each
// other in the character project, exported by tools/outfits); its parts (jacket, trousers, plates, helmet…) each take a dye. Bought with
// credits like anything else in the armoury (game/service.js), and yours for good. What you wear changes how you look, not what you can take.
// Pure: no three.js, no DOM.
import { CUTS, PACKS } from './field-kit.js';
import { OUTFIT_DATA } from '../gen/outfitdata.js';

// What a mesh is, by the name the wardrobe gave it (the pack joins the meshes of one material: 'Bomber+Bomber_pocket'). A part that takes a
// dye is a garment's own cloth or shell; its bindings, straps, buckles and soles (…_strap, …_metal, …_trim) stay as they're made.
export const ZONES = [
  ['jacket', 'Jacket', /^(Bomber|Officer|Puffer|Gilet|Field|Track|Jacket)$/],
  ['top', 'Top', /^(Crew|Mock|Pilot|Training|Tee|Longtee|Tank)$/],
  ['suit', 'Suit', /^(Suit|Undersuit|Flight)$/],
  ['legs', 'Trousers', /^(Cargo|Slacks|Joggers|Shorts|Leggings)$/],
  ['plates', 'Armour', /^(Carapace|Shell|Bracer|ThighPlate|Vest|Pad|Pads|Knee|Knees|Elbow|Elbows)$/],
  ['helm', 'Headgear', /^(Helm|Cap)$/],
  ['feet', 'Boots', /^(Boot|Sneaker)$/],
  ['pack', 'Pack', /^(Pack|Lifepack|Jet|Jetpack)$/],
];
// (hard boots are made of the plates' own shell, and joined with them: armour, when any of it is armour)
export function zoneOf(name) {
  const hit = String(name || '').split('+').map(q => ZONES.find(Z => Z[2].test(q))).filter(Boolean); if (!hit.length) return null;
  const Z = hit.find(Z => Z[0] === 'plates') || hit[0]; return { key: Z[0], label: Z[1] };
}

// The looks, including fitted variants from field-kit.js. `line` is the family it belongs to (how the armoury groups them). The issue hardsuit is the body the game loads as it is: no file of its own.
export const BASE = 'trooper';
export const OUTFITS = {
  trooper: { name: 'Line hardsuit', line: 'Armour', value: 0, say: 'Issue. Sealed helm, carapace, shells and bracers over a bodyglove, life-support on the back.' },
  bodyglove: { name: 'Bodyglove', line: 'Armour', value: 400, say: 'The undersuit on its own, with boots, belt and gloves. What goes under everything else.' },
  scout: { name: 'Pathfinder rig', line: 'Armour', value: 2200, say: 'A plate vest over the bodyglove, cargo trousers, a daypack, a cap and dark glasses.' },
  breacher: { name: 'Breacher rig', line: 'Armour', value: 2900, say: 'A plate vest over a dark knit, elbow and knee guards, a bump helmet, a pistol rig on the thigh.' },
  lancer: { name: 'Recon rig', line: 'Armour', value: 3400, say: 'Vest, shoulder pads, elbow and knee guards, respirator and bump helmet, a wrist computer and a pack.' },
  warden: { name: 'Warden plate', line: 'Armour', value: 3600, say: 'The carapace worn over the crew top, sealed helm, cargo trousers, elbows and knees guarded.' },
  sentinel: { name: 'Sentinel hardsuit', line: 'Armour', value: 3800, say: 'The line hardsuit with the helm off and a headset on.' },
  jumper: { name: 'Jump hardsuit', line: 'Armour', value: 5200, say: 'The line hardsuit with a jetpack mounted where the life-support sits.' },
  deckhand: { name: 'Deck crew suit', line: 'Flight', value: 1100, say: 'A one-piece flight suit, gloves and a headset: the hangar floor.' },
  aviator: { name: 'Aviator', line: 'Flight', value: 1600, say: 'A bomber jacket over the flight suit, a cap and dark glasses.' },
  pilot: { name: 'Pilot\'s flight suit', line: 'Flight', value: 1800, say: 'Flight suit, sealed helm, gloves and a wrist computer.' },
  crew: { name: 'Ship\'s crew uniform', line: 'Service', value: 700, say: 'The fitted crew top with its dark shoulders, tech trousers, boots and a belt.' },
  bridge: { name: 'Bridge watch', line: 'Service', value: 900, say: 'A panelled pilot top, tech trousers, a headset and a wrist computer.' },
  officer: { name: 'Officer\'s dress', line: 'Service', value: 2400, say: 'The asymmetric dress jacket with its tall collar, over a knit; pressed trousers and boots.' },
  offduty: { name: 'Off duty', line: 'Civil', value: 200, say: 'A tee, cargo trousers, boots and a cap.' },
  gym: { name: 'Training kit', line: 'Civil', value: 250, say: 'A training top, utility shorts and sneakers.' },
  runner: { name: 'Runner', line: 'Civil', value: 300, say: 'A tank top, leggings, sneakers, headphones and dark glasses.' },
  track: { name: 'Track jacket', line: 'Civil', value: 500, say: 'A striped track jacket, joggers, sneakers and headphones.' },
  gilet: { name: 'Quilted gilet', line: 'Civil', value: 600, say: 'A sleeveless quilted gilet over a long-sleeved tee, cargo trousers and boots.' },
  bomber: { name: 'Bomber jacket', line: 'Civil', value: 650, say: 'A cropped bomber with rib cuffs over a tee, cargo trousers and sneakers.' },
  puffer: { name: 'Cold-weather puffer', line: 'Civil', value: 800, say: 'A quilted jacket with a padded collar, a knit under it, joggers and sneakers.' },
  courier: { name: 'Courier', line: 'Civil', value: 850, say: 'A gilet over a pilot top, joggers, a daypack and goggles.' },
  field: { name: 'Field jacket', line: 'Civil', value: 950, say: 'A four-pocket field jacket, cargo trousers, boots and a daypack.' },
  hood: { name: 'Hooded shell', line: 'Civil', value: 1200, say: 'A hooded jacket, cargo trousers, a respirator and goggles.' },
  ranger: { name: 'Ranger', line: 'Armour', value: 2600, say: 'A plate vest over a pilot top, elbow and knee guards, a cap and a daypack.' },
  vanguard: { name: 'Vanguard plate', line: 'Armour', value: 4400, say: 'Carapace, shells and bracers over cargo trousers, with a bump helmet and respirator.' },
  mechanic: { name: 'Deck mechanic', line: 'Flight', value: 1300, say: 'A flight suit with a cap, gloves and a daypack of tools.' },
  rocketeer: { name: 'Rocketeer', line: 'Flight', value: 3900, say: 'A flight suit and sealed helm under a jetpack, elbows guarded.' },
  stoker: { name: 'Engine room', line: 'Service', value: 450, say: 'A tank top, cargo trousers, gloves and goggles.' },
  cadet: { name: 'Cadet', line: 'Service', value: 500, say: 'A training top, pressed trousers, boots and a cap.' },
  medic: { name: 'Corpsman', line: 'Service', value: 1000, say: 'A gilet over the crew top, a headset and a pack.' },
  marshal: { name: 'Marshal', line: 'Service', value: 2000, say: 'The dress jacket worn in the field: cargo trousers, belt, a pistol rig on the thigh.' },
  envoy: { name: 'Envoy', line: 'Service', value: 2100, say: 'The dress jacket with pressed trousers, sneakers and dark glasses.' },
  shoreleave: { name: 'Shore leave', line: 'Civil', value: 220, say: 'A tee, utility shorts, sneakers and dark glasses.' },
  lounger: { name: 'Lounger', line: 'Civil', value: 280, say: 'A long-sleeved tee, joggers, sneakers and a cap.' },
  striker: { name: 'Street', line: 'Civil', value: 900, say: 'A track jacket, cargo trousers, boots, a cap and a respirator.' },
  drifter: { name: 'Drifter', line: 'Civil', value: 1000, say: 'A hooded jacket over a knit, joggers and a daypack.' },
  expedition: { name: 'Expedition', line: 'Civil', value: 1400, say: 'A quilted jacket, cargo trousers, boots, goggles and a daypack.' },
  ...CUTS,
};
const foundation = id => CUTS[id]?.base || id;
export const hasLook = id => id === BASE || !!OUTFIT_DATA[foundation(id)];
export const lookFile = id => id && id !== BASE && hasLook(id) ? `./assets/outfits/${foundation(id)}.glb` : null;
export const lookOf = id => ({
  file:lookFile(id),
  hair:OUTFIT_DATA[foundation(id)]?.hair ? './assets/outfits/hair.glb' : null,
  cut:CUTS[id] ? id : null,
});

// The dyes: a colour for any one part of any look.
export const DYES = {
  graphite: { name: 'Graphite', hex: '#2b2e33', value: 150 }, bone: { name: 'Bone', hex: '#d8d2c2', value: 150 },
  olive: { name: 'Olive drab', hex: '#4a5038', value: 150 }, sand: { name: 'Desert sand', hex: '#b59a6a', value: 150 },
  slate: { name: 'Slate', hex: '#5b6b7a', value: 200 }, navy: { name: 'Navy', hex: '#1f2c44', value: 200 },
  forest: { name: 'Forest', hex: '#23422d', value: 200 }, rust: { name: 'Rust', hex: '#8a3b1e', value: 250 },
  crimson: { name: 'Crimson', hex: '#8c1c22', value: 300 }, teal: { name: 'Teal', hex: '#1f5f63', value: 300 },
  mustard: { name: 'Mustard', hex: '#c89b2a', value: 300 }, hazard: { name: 'Hazard orange', hex: '#d8601a', value: 350 },
  cobalt: { name: 'Cobalt', hex: '#2449a8', value: 350 }, violet: { name: 'Violet', hex: '#4b2e73', value: 400 },
  rose: { name: 'Rose', hex: '#b0506a', value: 400 }, mint: { name: 'Mint', hex: '#7fbfa0', value: 400 },
  arctic: { name: 'Arctic white', hex: '#eef0ee', value: 400 }, jet: { name: 'Jet black', hex: '#0d0e10', value: 400 },
};
export const dyeKey = id => 'dye_' + id;

// what the armoury sells of these (game/service.js spreads it into its catalogue): a look is fitted in the 'outfit' slot; a dye is just owned
export const WARDROBE = {
  ...Object.fromEntries(Object.entries(OUTFITS).filter(([id]) => hasLook(id)).map(([id, O]) => [id === BASE ? 'outfit_' + BASE : 'outfit_' + id, { name: O.name, slot: 'outfit', value: O.value, say: O.say, line: O.line, look: id, ...(id === BASE ? { issue: true } : {}) }])),
  ...Object.fromEntries(Object.entries(DYES).map(([id, D]) => [dyeKey(id), { name: D.name + ' dye', slot: 'dye', value: D.value, say: 'A dye: colours any one part of any look you own.', hex: D.hex }])),
};
export const ISSUE_OUTFIT = 'outfit_' + BASE;

// the parts of a look that take a dye: [{ key, name, colour (as made) }]; the issue look's are read off the body when it's worn (player/outfit.js)
export function zonesOf(look, seen=null) {
  const zones = {...(OUTFIT_DATA[foundation(look)]?.zones || seen)};
  const pack = PACKS[look];
  if (pack) zones.pack = { name: 'Pack', colour: pack[2] };
  return Object.entries(zones).map(([key,z])=>({
    key, name:z.name, colour:CUTS[look]?.colours[key] || z.colour
  }));
}
// dye a part of a look with a dye you own (null: as it's made). K: the kit on the save (service.js kitOf)
export function setDye(K, look, zone, dye) {
  if (dye && (!DYES[dye] || !K.owned[dyeKey(dye)])) return false;
  const D = (K.dyes ??= {})[look] ??= {}; if (dye) D[zone] = dye; else delete D[zone]; return true;
}
// what you have on: { look, file, hair, lamp (a sealed helm, which carries the lamp), dyes: { zone: '#hex' } }
export function worn(K) {
  const id = K?.loadout?.outfit, look = (id && K.owned?.[id] && WARDROBE[id]?.look) || BASE, L = hasLook(look) ? look : BASE, dyes = {};
  for (const [z, d] of Object.entries(K?.dyes?.[L] || {})) if (DYES[d] && K.owned[dyeKey(d)]) dyes[z] = DYES[d].hex;
  return { look: L, ...lookOf(L), lamp: L === BASE || !!OUTFIT_DATA[foundation(L)]?.lamp, dyes };
}
