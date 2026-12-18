// Weapons. What each does (the numbers the fight rules read) and what each looks like on this planet: every world's
// gunsmiths and bladesmiths work to their own habit, so a pistol here isn't the pistol on the next world. A design is pure
// numbers; render/weapons.js builds the model. All models share one convention, so any hand can hold them:
//   the origin is the centre of the palm, +z points out along the barrel or blade, +y is up. `off` is where a second hand goes.
import { calibrate } from './weapon-options.js';
import { Rng } from '../core/prng.js';
import { derive, hashStr } from '../core/hash.js';
import { cultureOf } from './culture.js';
import { ARMS_DATA } from './armsdata.js';

export const ARMS = {
  knife:      { name: 'Combat knife', dmg: 34, reach: 1.6, every: 0.5, kg: 0.3, value: 45, form: 'blade' },
  machete:    { name: 'Bush blade', dmg: 42, reach: 1.9, every: 0.62, kg: 0.7, value: 70, form: 'blade' },
  hatchet:    { name: 'Hatchet', dmg: 48, reach: 1.7, every: 0.8, kg: 1.0, value: 60, form: 'axe' },
  arcblade:   { name: 'Arc blade', dmg: 66, reach: 2.0, every: 0.55, kg: 1.1, value: 1400, form: 'blade', glow: true },
  maul:       { name: 'Breaching maul', dmg: 80, reach: 2.1, every: 1.35, kg: 4.2, value: 220, form: 'maul', two: true },
  baton:      { name: 'Shock baton', dmg: 24, reach: 1.9, every: 0.7, kg: 0.8, value: 90, form: 'baton', stun: 8 },
  spear:      { name: 'Shock lance', dmg: 40, reach: 2.8, every: 0.85, kg: 2.0, value: 480, form: 'lance', two: true, stun: 5 },
  pistol:     { name: 'Slug pistol', dmg: 46, reach: 60, every: 0.35, kg: 1.1, value: 650, form: 'pistol', ranged: true, spread: 0.012 },
  revolver:   { name: 'Heavy revolver', dmg: 72, reach: 70, every: 0.7, kg: 1.5, value: 820, form: 'revolver', ranged: true, spread: 0.009 },
  pulsepistol: { name: 'Pulse pistol', dmg: 38, reach: 85, every: 0.22, kg: 0.9, value: 1250, form: 'pistol', ranged: true, spread: 0.01, energy: true },
  carbine:    { name: 'Pulse carbine', dmg: 62, reach: 140, every: 0.12, kg: 3.4, value: 1900, form: 'long', ranged: true, spread: 0.02, two: true, energy: true, optic: true, zoom: 4, under: true },
  rifle:      { name: 'Slug rifle', dmg: 88, reach: 220, every: 0.6, kg: 4.0, value: 1600, form: 'long', ranged: true, spread: 0.005, two: true, stock: 'wood' },
  marksman:   { name: 'Long rifle', dmg: 150, reach: 420, every: 1.5, kg: 6.2, value: 3600, form: 'long', ranged: true, spread: 0.0016, two: true, scope: true, zoom: 8 },
  shotgun:    { name: 'Scatter gun', dmg: 90, reach: 34, every: 0.9, kg: 3.6, value: 780, form: 'scatter', ranged: true, spread: 0.02, wide: 2.6, two: true },
  repeater:   { name: 'Field repeater', dmg: 44, reach: 170, every: 0.07, kg: 9, value: 5200, form: 'heavy', ranged: true, spread: 0.032, two: true, energy: true },
};

// ---- the hundred makes (js/gen/armsdata.js, from the character project: tools/pack-weapons.mjs). Each is a thing of its own to own: what it
// does comes from what kind of thing it is (its family, how many hands, how long), with each make's own leaning (a little harder-hitting, or
// quicker, or surer), and its price from how good that makes it. `adv`: the model it's drawn from (assets/weapons/<adv>.glb).
const ISSUE_MODEL = { knife: 'b_combat_knife', machete: 'b_machete', hatchet: 'a_hand_axe', arcblade: 'b_energy_shortsword', maul: 'k_breaker_hammer', baton: 'k_shock_baton', spear: 'q_electro_spear',
  pistol: 'p_varga_k9', revolver: 'r_morrow_6', pulsepistol: 'e_grell_plasma_pistol', carbine: 'e_sidra_beam_carbine', rifle: 'rf_varga_line', marksman: 'm_caldera_longbow', shotgun: 'sg_morrow_pump', repeater: 'h_halden_saw' };
for (const [k, m] of Object.entries(ISSUE_MODEL)) { ARMS[k].adv = m; calibrate(k, ARMS[k], ARMS[k].value / .89); }
const BASE = {      // by family (and hands): [dmg, reach, every, kg, value, form, extra]
  pistol: [44, 60, 0.34, 1.0, 620, 'pistol', { ranged: true, spread: 0.012 }], revolver: [72, 70, 0.7, 1.4, 840, 'revolver', { ranged: true, spread: 0.009 }],
  smg1: [26, 55, 0.07, 1.6, 980, 'pistol', { ranged: true, spread: 0.03 }], smg: [30, 85, 0.075, 2.6, 1350, 'long', { ranged: true, spread: 0.028, two: true }],
  carbine: [50, 140, 0.11, 3.2, 1800, 'long', { ranged: true, spread: 0.02, two: true, optic: true, zoom: 4, under: true }], rifle: [62, 220, 0.14, 3.9, 2500, 'long', { ranged: true, spread: 0.012, two: true }],
  shotgun: [90, 34, 0.85, 3.6, 900, 'scatter', { ranged: true, spread: 0.02, wide: 2.6, two: true }], marksman: [150, 420, 1.4, 6.0, 3600, 'long', { ranged: true, spread: 0.0016, two: true, scope: true, zoom: 8 }],
  heavy: [46, 180, 0.07, 9.5, 5400, 'heavy', { ranged: true, spread: 0.03, two: true }], energy1: [40, 85, 0.22, 0.9, 1300, 'pistol', { ranged: true, spread: 0.01, energy: true }],
  energy: [60, 160, 0.13, 3.3, 2800, 'long', { ranged: true, spread: 0.016, two: true, energy: true, optic: true, zoom: 4 }], launcher: [170, 300, 2.2, 6.5, 4800, 'heavy', { ranged: true, spread: 0.02, two: true }],      /* (what it throws does the work: sim/armor.js LAUNCH; dmg is only what the shop card says) */
  knife: [34, 1.6, 0.5, 0.3, 60, 'blade', {}], sword: [60, 2.0, 0.6, 1.2, 950, 'blade', {}], sword2: [86, 2.3, 1.0, 2.6, 1700, 'blade', { two: true }],
  blunt: [28, 1.9, 0.7, 0.9, 140, 'baton', { stun: 7 }], blunt2: [82, 2.1, 1.3, 4.4, 520, 'maul', { two: true }], axe: [50, 1.7, 0.8, 1.1, 180, 'axe', {}], axe2: [88, 2.2, 1.2, 3.8, 900, 'axe', { two: true }],
  pole: [46, 2.9, 0.85, 2.1, 560, 'lance', { two: true }], tool: [30, 1.6, 0.7, 1.2, 110, 'baton', {}],
};
const baseOf = w => w.family === 'blade' ? (w.hands > 1 ? 'sword2' : w.len < 0.45 ? 'knife' : 'sword') : w.family === 'blunt' || w.family === 'axe' ? w.family + (w.hands > 1 ? '2' : '') : (w.family === 'smg' || w.family === 'energy') && w.hands === 1 ? w.family + '1' : w.family;
for (const w of ARMS_DATA) {
  const [dmg, reach, every, kg, value, form, extra] = BASE[baseOf(w)], h = k => hashStr(k, w.id) / 4294967296, a = h(71), b = h(72), c = h(73);
  // its leaning: hits harder (a), cycles quicker (b), carries further and surer (c); better all round costs more
  const kd = 0.88 + 0.26 * a, ke = 1.1 - 0.22 * b, kr = 0.9 + 0.24 * c, q = (kd / ke) * (0.6 + 0.4 * kr), glow = /energy|plasma|arc|beam|vibro|shock|electro|stun/i.test(w.name + w.palette);
  ARMS[w.id] = { name: w.name, dmg: Math.round(dmg * kd), reach: extra.ranged ? Math.round(reach * kr / 5) * 5 : +(reach * (0.94 + 0.12 * c)).toFixed(2), every: +(every * ke).toFixed(3), kg: +(kg * (0.9 + 0.2 * h(74))).toFixed(1),
    ...(w.family === 'launcher' ? { launcher: /rocket|missile/i.test(w.name) ? 'rocket' : 'grenade' } : {}),
    value: Math.max(40, Math.round(value * Math.pow(q, 2.2) / 10) * 10), form, ...extra, ...(extra.spread ? { spread: +(extra.spread * (1.15 - 0.3 * c)).toFixed(4) } : {}), ...(glow ? { glow: true } : {}), ...(glow && extra.ranged ? { energy: true } : {}), adv: w.id, family: w.family };
  calibrate(w.id, ARMS[w.id], value);
}
export const advOf = id => ARMS[id]?.adv || null;
export const ARMS_BY_MODEL = Object.fromEntries(ARMS_DATA.map(w => [w.id, w]));

// How this planet's makers build things, from its culture and its seed.
const HABITS = { masonry: { stock: 'wood', grip: 'wood', finish: 'metal' }, corporate: { stock: 'plastic', grip: 'rubber', finish: 'lacquer' }, brutalist: { stock: 'metal', grip: 'rubber', finish: 'lacquer' }, garden: { stock: 'wood', grip: 'leather', finish: 'metal' }, foundry: { stock: 'metal', grip: 'leather', finish: 'rust' } };
const memo = new Map();
export function armDesign(planet, id) {
  const k = planet.universeSeed.join(':') + '|' + (planet.address?.key || '') + '|' + id; if (memo.has(k)) return memo.get(k);
  const A = ARMS[id], rng = new Rng(derive(planet.seed, 'arms', [hashStr(9, id)])), H = HABITS[cultureOf(planet).key] || HABITS.corporate, r = (a, b) => rng.range(a, b);
  const D = { id, form: A.form, glow: A.glow || A.energy || A.stun ? [[0.35, 0.8, 1], [1, 0.45, 0.15], [0.5, 1, 0.55], [0.85, 0.4, 1]][rng.int(0, 3)] : null, stock: A.stock || H.stock, grip: H.grip, finish: H.finish,
    len: r(0.85, 1.2), tall: r(0.85, 1.15), slab: r(0.85, 1.2), rake: r(0.12, 0.42), brake: rng.int(0, 2), mag: rng.int(0, 2), rail: rng.next() < 0.6, vents: rng.int(2, 7), edge: rng.int(0, 2), guard: rng.int(0, 2), two: !!A.two, scope: !!A.scope || !!A.optic || (A.form === 'long' && rng.next() < 0.3) };
  memo.set(k, D);
  return D;
}
