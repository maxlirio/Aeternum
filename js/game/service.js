// The game over the world: one of you, who keeps everything they earn. You fit yourself out from your armoury (what you own: guns, blades,
// armour, what you carry), choose where to go (a deployment on the war, or just a life in the world, with the same kit either way), and what
// you do there pays: credits, to buy more with, and standing, which is what the world calls your name. Going down ends the deployment, not
// you: you're carried out, and everything you own and have earned is still yours. Pure: no three.js, no store, no DOM.
import { ARMS } from '../gen/weapons.js';
import { WARDROBE, ISSUE_OUTFIT } from './outfits.js';

export const TIERS = [
  { at: 0, name: 'Unknown', say: 'Nobody outside the street knows the name.' },
  { at: 100, name: 'Noted', say: 'The name comes up, now and then.' },
  { at: 400, name: 'Respected', say: 'People know the name, and what it did.' },
  { at: 1200, name: 'Renowned', say: 'The name is known across the world.' },
  { at: 3000, name: 'Famed', say: 'Songs, and arguments, about the name.' },
  { at: 8000, name: 'Legendary', say: 'The name will outlast the one who carries it.' },
];
// where you can go; ready false: not open yet (it says what it will be)
export const AREAS = [
  { key: 'war', name: 'Deploy', say: 'Choose where on the war you go, and how you go in: in a fighter, or on foot with what you\'ve fitted out.', ready: true },
  { key: 'life', name: 'A life', say: 'No orders. Work, people, trouble: the world as it is, with everything you own.', ready: true },
  { key: 'heist', name: 'Heists', say: 'Plan it, break in, get out with it, lose the law.', ready: false },
  { key: 'law', name: 'Law enforcement', say: 'The other side of a heist: answer the call, give chase, bring them in.', ready: false },
];
export const areaOf = k => AREAS.find(a => a.key === k) || null;

export function tierOf(renown = 0) {
  let i = 0; while (i + 1 < TIERS.length && renown >= TIERS[i + 1].at) i++;
  const T = TIERS[i], N = TIERS[i + 1] || null;
  return { i, ...T, next: N, toNext: N ? N.at - renown : 0, frac: N ? (renown - T.at) / (N.at - T.at) : 1 };
}

// your record on the save: { name, renown, deeds, runs, falls }. (A save from when the game was a family's keeps that family's name and deeds.)
export function recordOf(meta, name = null) {
  if (!meta.record) { const F = meta.family; meta.record = F ? { name: name || F.name, renown: F.renown || 0, deeds: F.deeds || [], runs: F.runs || 0, falls: (meta.lineage || []).length } : { name: name || 'Nameless', renown: 0, deeds: [], runs: 0, falls: 0 }; }
  if (name && meta.record.name !== name) meta.record.name = name;
  return meta.record;
}
// a deed: { t, who, area, what, renown } — added to the record; says whether it raised your standing
export function addDeed(meta, deed) {
  const R = recordOf(meta), before = tierOf(R.renown);
  R.renown += Math.max(0, Math.round(deed.renown || 0)); R.runs++;
  R.deeds = [{ ...deed, renown: Math.round(deed.renown || 0) }, ...R.deeds].slice(0, 80);
  const after = tierOf(R.renown);
  return { before, after, rose: after.i > before.i };
}
// what a sortie is worth: each kill, each wave seen off, the town kept whole, coming home; an ace (five in one sortie) is remembered
export function skyRenown(S) {
  const kills = S.kills || 0, waves = S.cleared || 0, hits = S.strikes || 0;
  const parts = [[`${kills} shot down`, kills * 12], [`${waves} wave${waves === 1 ? '' : 's'} seen off`, waves * 30]];
  if (S.won) parts.push(['the town kept safe', Math.max(0, 80 - hits * 20)]);
  if (kills >= 5) parts.push(['an ace in one sortie', 60]);
  if (S.end === 'home') parts.push(['brought the fighter home', 25]);
  if (S.end === 'ejected') parts.push(['shot down, and lived', 5]);
  const total = parts.reduce((n, p) => n + p[1], 0);
  return { parts: parts.filter(p => p[1] > 0), total };
}
// and a spell on the line
export function groundRenown(S) {
  const parts = [[`${S.kills || 0} of theirs put down`, (S.kills || 0) * 10], [`${S.taken || 0} objective${S.taken === 1 ? '' : 's'} taken`, (S.taken || 0) * 40]];
  return { parts: parts.filter(p => p[1] > 0), total: parts.reduce((n, p) => n + p[1], 0) };
}
// what a deployment pays, in credits: by what was done there (PAY a point of standing), and a little for turning out at all
export const PAY = 5, TURNOUT = 60;
export const payOf = R => TURNOUT + PAY * Math.max(0, Math.round(R?.total || 0));
export function deedLine(D) { return `${D.who}: ${D.what}`; }

// ---- the armoury: what there is to own, what you own, and what you've fitted out with
// Slots: primary (a long gun, two hands), sidearm, melee, armour (its shield on the line), carry (what's on your belt). Each thing has a
// price in credits; what you start with is issue, and free.
const slotOf = A => A.ranged ? (A.two ? 'primary' : 'sidearm') : 'melee';
const ARMOUR = {
  vest: { name: 'Field vest', slot: 'armour', shield: 60, value: 0, say: 'Issue. A shield cell good for 60.' },
  plate: { name: 'Plate carrier', slot: 'armour', shield: 95, value: 1500, say: 'Ceramic plate over a larger cell: a shield of 95.' },
  carapace: { name: 'Carapace', slot: 'armour', shield: 140, value: 4200, say: 'Full hard shell, twin cells: a shield of 140.' },
};
const CARRY = {
  webbing: { name: 'Issue webbing', slot: 'carry', nades: 3, rockets: 3, value: 0, say: 'Issue. Three grenades, three rockets for the launcher.' },
  bandolier: { name: 'Grenadier\'s bandolier', slot: 'carry', nades: 6, rockets: 3, value: 900, say: 'Six grenades, three rockets.' },
  satchel: { name: 'Breacher\'s satchel', slot: 'carry', nades: 4, rockets: 6, value: 1300, say: 'Four grenades, six rockets.' },
};
const say = A => A.launcher ? (A.launcher === 'rocket' ? 'A shoulder launcher: rockets, flat and fast, that break armour.' : 'A shoulder launcher: grenade rounds, lobbed, that burst wide.') + ' Carries five rounds of its own.' : A.ranged ? `${A.dmg} a round, ${Math.round(60 / A.every)} a minute, good to ${A.reach} m${A.energy ? ', energy' : ''}${A.scope || A.optic ? ', sighted' : ''}.` : `${A.dmg} a blow, reach ${A.reach} m${A.stun ? ', stuns' : ''}${A.two ? ', two hands' : ''}.`;
export const CATALOGUE = {
  ...Object.fromEntries(Object.entries(ARMS).map(([id, A]) => [id, { name: A.name, slot: slotOf(A), value: A.value, weapon: true, say: say(A) }])),
  ...ARMOUR, ...CARRY, ...WARDROBE,      // (the looks and the dyes: game/outfits.js)
};
export const SLOTS = [['primary', 'Primary'], ['sidearm', 'Sidearm'], ['melee', 'Blade or tool'], ['armour', 'Armour'], ['carry', 'Carried'], ['outfit', 'Outfit']];
export const ISSUE = { rifle: 1, knife: 1, vest: 1, webbing: 1, [ISSUE_OUTFIT]: 1 };      // what everyone starts with
for (const id of Object.keys(ISSUE)) CATALOGUE[id] = { ...CATALOGUE[id], value: 0, issue: true };
export const itemsOf = slot => Object.entries(CATALOGUE).filter(([, C]) => C.slot === slot).map(([id, C]) => ({ id, ...C })).sort((a, b) => a.value - b.value);

// your kit on the save: { owned: { id: 1 }, loadout: { slot: id | null } }. Anything you carry that's a weapon is yours (inventory: the
// player's, so what was bought over a counter or taken off a field in a life counts too).
export function kitOf(meta, inventory = null) {
  const K = meta.kit ??= { owned: { ...ISSUE }, loadout: { primary: 'rifle', sidearm: null, melee: 'knife', armour: 'vest', carry: 'webbing', outfit: ISSUE_OUTFIT } };
  for (const id of Object.keys(ISSUE)) K.owned[id] ??= 1;
  if (inventory) for (const it of inventory) if (CATALOGUE[it.id]?.weapon) K.owned[it.id] = 1;
  for (const [slot] of SLOTS) { const id = K.loadout[slot]; if (id && (!K.owned[id] || CATALOGUE[id]?.slot !== slot)) K.loadout[slot] = null; }
  K.loadout.armour ||= 'vest'; K.loadout.carry ||= 'webbing'; K.loadout.outfit ||= ISSUE_OUTFIT;
  return K;
}
export const owns = (K, id) => !!K.owned[id];
// buy a thing with the credits in `purse` ({ credits }): → { ok, why }
export function buy(K, purse, id) {
  const C = CATALOGUE[id]; if (!C) return { ok: false, why: 'no such thing' }; if (K.owned[id]) return { ok: false, why: 'already yours' };
  if ((purse.credits ?? 0) < C.value) return { ok: false, why: `${C.value - (purse.credits ?? 0)} cr short` };
  purse.credits = (purse.credits ?? 0) - C.value; K.owned[id] = 1; if (C.slot !== 'dye' && !K.loadout[C.slot]) K.loadout[C.slot] = id; return { ok: true };
}
// fit a slot with something you own (null: leave it empty; armour and what you carry are never empty)
export function fit(K, slot, id) {
  if (id == null) { if (slot === 'armour' || slot === 'carry' || slot === 'outfit') return false; K.loadout[slot] = null; return true; }
  const C = CATALOGUE[id]; if (!C || C.slot !== slot || !K.owned[id]) return false; K.loadout[slot] = id; return true;
}
// what you go in with: the weapons in the order you'd reach for them, the shield your armour gives, what's on your belt
export function fitted(K) {
  const L = K.loadout, A = CATALOGUE[L.armour] || ARMOUR.vest, C = CATALOGUE[L.carry] || CARRY.webbing;
  return { weapons: [L.primary, L.sidearm, L.melee].filter(Boolean), hand: L.primary || L.sidearm || L.melee || null, shield: Math.ceil(A.shield * (K.condition?.[L.armour]?.hp ?? 100) / 100), nades: C.nades, rockets: C.rockets + (ARMS[L.primary]?.launcher ? 5 : 0) };      // (a launcher comes with rounds of its own)
}


// Saved per fitted armour. Swapping equipment cannot restore a spent cell.
export function wearArmour(K,mark){
  const id=K.loadout.armour;
  const state=(K.condition??={})[id]??={hp:100,marks:[]};
  if(state.hp===0)return state;
  state.hp=Math.max(0,state.hp-({dent:19,graze:3,chip:8}[mark.kind]||0));
  state.marks.push(mark);if(state.marks.length>32)state.marks.shift();
  return state;
}
