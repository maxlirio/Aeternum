// Manufacturer options for individual makes. Prices are set by the
// catalog before calibration, so purchases and saved inventory keep IDs.
const effects = {
  arc: ['Arc relay', 'Jumps to nearby exposed enemies.'],
  plasma: ['Plasma bloom', 'Bursts on impact and burns nearby enemies.'],
  rail: ['Rail lance', 'Pierces enemies in line until it strikes cover.'],
  focus: ['Focus cell', 'Aim without moving for 0.85 s for a precise shot with 50% more damage.'],
  surge: ['Overdrive', 'Every third shot in a sustained burst hits 55% harder.'],
  salvo: ['Micro salvo', 'Fires three small rockets for one round.'],
};
const makes = {
  arc: [
    'p_sidra_arc',
    's_sidra_hush',
    'e_voss_arc_pistol',
    'e_voss_arc_caster',
    'b_energy_sword',
    'q_electro_spear',
    'arcblade',
  ],
  plasma: [
    'p_voss_plasma',
    'e_grell_plasma_pistol',
    'e_grell_plasma_rifle',
    'sg_tern_coach',
    'c_kestrel_breacher',
    'h_grell_caster',
    'pulsepistol',
  ],
  rail: ['m_voss_anti_materiel', 'h_voss_rail', 'h_sidra_rail_carbine', 'e_oskaria_lance', 'rf_varga_bullpup'],
  focus: [
    'p_orrin_match',
    'p_varga_k9c',
    'r_caldera_hunter',
    'r_tessaly_duellist',
    'c_sidra_quiet',
    'rf_ilmari_marksline',
    'm_caldera_longbow',
    'm_caldera_bullpup',
    'e_sidra_beam_rifle',
    'e_nyx_beam_pistol',
    'marksman',
  ],
  surge: [
    's_kestrel_vector',
    's_voss_compact',
    's_orrin_bullhorn',
    'c_halden_m4x',
    'rf_kestrel_assault',
    'rf_varga_line',
    'h_varga_lmg_short',
    'e_sidra_beam_carbine',
    'repeater',
  ],
  salvo: ['l_voss_micro_pod'],
};
const effectOf = new Map(Object.entries(makes).flatMap(([k, ids]) => ids.map((id) => [id, k])));

export function calibrate(id, weapon, basePrice) {
  const type = effectOf.get(id);
  const grade = Math.max(0, Math.min(1, (weapon.value / basePrice - 0.89) / 0.58));
  if (weapon.ranged) {
    weapon.dmg = Math.round(weapon.dmg * (1 + 0.21 * grade));
    weapon.spread = +(weapon.spread * (1 - 0.29 * grade)).toFixed(5);
    const base = weapon.zoom || (weapon.form === 'pistol' || weapon.form === 'revolver' ? 1.6 : 2);
    const precision = weapon.family === 'marksman';
    weapon.zoom =
      Math.round(
        (base + grade * (precision ? 4 : base < 2 ? 1 : 2) + (type === 'rail' && !precision ? 2 : 0)) * 2,
      ) / 2;
    weapon.optic = weapon.zoom >= 3;
    weapon.stability = 1 - grade * 0.38;
    weapon.rangefinder = !!type || grade >= 0.5 || precision;
  } else if (weapon.value >= 600) {
    weapon.dmg = Math.round(weapon.dmg * (1 + 0.17 * grade));
  }
  if (type) {
    const [label, description] = effects[type];
    const premium = weapon.value >= 3400;
    const radius = type === 'arc' ? (premium ? 7 : 4) : type === 'plasma' ? (premium ? 3.6 : 2.4) : 0;
    const count = type === 'arc' || type === 'rail' ? (premium ? 2 : 1) : type === 'plasma' ? 6 : 0;
    weapon.effect = { type, label, description, radius, count };
  }
  // Match the actual projectile, including a pod's per-rocket damage.
  if (weapon.launcher) {
    const grenade = weapon.launcher === 'grenade';
    const power = (1 + grade * 0.24) * (type === 'salvo' ? 0.48 : 1);
    weapon.round = { power, velocity: 1 + grade * 0.17, radius: type === 'salvo' ? 0.72 : 1 + grade * 0.12 };
    weapon.dmg = Math.round((grenade ? 150 : 520) * power);
  }
}

export function opticLimits(w) {
  const z = w?.zoom || 2;
  return [w?.rangefinder ? 1.5 : Math.max(1.5, z / 2), z * 1.5, z];
}

export function weaponCard(w) {
  const e = w.effect;
  const detail =
    e?.type === 'arc'
      ? 'Up to ' +
        e.count +
        ' extra ' +
        (e.count === 1 ? 'target' : 'targets') +
        ' within ' +
        e.radius +
        ' m per jump.'
      : e?.type === 'rail'
        ? 'Pierces up to ' +
          e.count +
          ' more ' +
          (e.count === 1 ? 'enemy' : 'enemies') +
          ' in line. Cover stops it.'
        : e?.type === 'plasma'
          ? 'Impact burst hits exposed enemies within ' + e.radius + ' m.'
          : e?.description;
  const ability = e ? e.label + ' · ' + detail + ' ' : '';
  if (!w.ranged) return ability + w.dmg + ' damage · ' + w.reach + ' m reach' + (w.stun ? ' · Stun' : '');
  const damage = e?.type === 'salvo' ? '3 × ' + w.dmg : w.dmg;
  const [lo, hi] = opticLimits(w);
  return (
    ability +
    damage +
    (w.launcher ? ' hull damage · ' : ' damage · ') +
    Math.round(60 / w.every) +
    ' rpm · ' +
    w.reach +
    ' m · ' +
    +lo.toFixed(2) +
    '–' +
    +hi.toFixed(2) +
    '×' +
    (w.rangefinder ? ' rangefinder' : '') +
    (w.launcher ? ' · 5 rounds' : '')
  );
}
