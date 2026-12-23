// Wrist centres in weapon space, mm. Fitted against the posed glove, including
// the heel of the palm and little finger, with the pump in battery. Keep the
// hand on the front of the receiver when shoulder reach changes.
// Vertical handles share the same diameter. Locate the heel of the palm
// from the lower lip and centreline of the handle, not the barrel length.
const upright = (lip, centre) => [55.5, lip - 28.5, centre - 36.5, 'c_ilmari_frontier'];
export const SUPPORT = {
  c_brakk_stubby: [26.8, -51.1, 159.5],
  c_halden_m4x: [35.0, -44.1, 147.5],
  c_halden_recce: [30.7, -44.3, 146.0],
  c_ilmari_frontier: upright(-56.6, 262.6),
  c_kestrel_breacher: upright(-56.6, 210.7),
  c_sidra_quiet: [32.5, -42.0, 143.0],
  c_tern_skirmisher: [34.5, -43.5, 150.5],
  c_varga_grenadier: [43.9, -74.2, 146.0],
  e_grell_plasma_rifle: [43.0, -45.3, 137.8],
  e_oskaria_lance: [32.6, -49.0, 141.0],
  e_sidra_beam_carbine: upright(-60.2, 157.1),
  e_sidra_beam_rifle: [41.9, -39.9, 162.0],
  e_voss_arc_caster: [36.9, -43.9, 135.8],
  h_brakk_rotary: [125.5, -86.0, 127.0],
  h_grell_caster: upright(-95.0, 240.0),
  h_halden_saw: [124.5, -82.0, 127.0],
  h_sidra_rail_carbine: upright(-65.0, 232.4),
  h_varga_lmg_short: [124.5, -82.0, 127.0],
  h_voss_rail: upright(-65.0, 267.6),
  l_brakk_revolving: upright(-112.0, 100.0),
  l_caldera_rocket: upright(-44.0, 160.0),
  l_halden_gl: upright(-84.0, 200.0),
  l_halden_gl_short: upright(-84.0, 200.0),
  l_tern_rocket_short: upright(-44.0, 160.0),
  l_voss_micro_pod: upright(-97.0, 160.0),
  // Give the support sleeve clearance past the magazine as the
  // elbow tucks under the barrel. The bullpup has its magazine aft.
  m_caldera_bullpup: [26.5, -46.8, 129.0],
  m_caldera_longbow: [27.4, -45.0, 222.0],
  m_ilmari_arctic: [27.4, -46.0, 219.0],
  m_tern_sentinel: [36.0, -40.9, 192.0],
  m_voss_anti_materiel: [27.4, -46.0, 228.0],
  rf_brakk_trench: [37.1, -41.0, 145.0],
  rf_halden_battle: [29.7, -48.0, 146.0],
  rf_ilmari_marksline: [28.8, -55.4, 146.0],
  rf_kestrel_assault: upright(-55.8, 264.4),
  rf_orrin_bullpup_scout: [36.9, -43.8, 129.0],
  rf_tern_ranger: [31.1, -44.6, 146.0],
  rf_varga_bullpup: [25.6, -78.3, 161.0],
  rf_varga_line: [36.9, -43.3, 149.0],
  s_brakk_sweeper: [40, -53.5, 138, 'rf_varga_line'],
  s_halden_sidefeed: [36, -53.5, 126, 'rf_varga_line'],
  s_ilmari_pdw: [36, -53.5, 118, 'rf_varga_line'],
  s_kestrel_vector: upright(-55.0, 208.0),
  s_orrin_bullhorn: upright(-50.2, 226.0),
  s_sidra_hush: [32.0, -45.2, 171.0],
  sg_caldera_auto: upright(-71.8, 209.6),
  sg_grell_drum: [24.3, -98.4, 177.5],
  sg_halden_riot: [31.8, -62.4, 159.0],
  sg_morrow_breacher: [31.9, -62.2, 159.0],
  sg_morrow_pump: [31.8, -62.4, 159.0],
  sg_tern_coach: [37.8, -55.2, 153.1],
};

// The box replaces the lower handguard on the belt-fed models.
// Cup its outer lower edge with the fingers running under the box.
export const boxSupport = (id) => ['h_brakk_rotary', 'h_halden_saw', 'h_varga_lmg_short'].includes(id);

// Short shrouds lack a second mount. Support the receiver behind
// the barrel collar instead of wrapping the fingers around the muzzle.
export function supportPattern(id) {
  if (boxSupport(id)) return 'sg_morrow_pump';
  return SUPPORT[id]?.[3] ?? id;
}

// Widen the wrap on thick handguards. Rotations in radians around
// the bore, applied to the knuckles after the authored finger curl.
export function gloveSpread(id) {
  switch (id) {
    case 'c_varga_grenadier':
      return 0.21;
    case 'sg_morrow_pump':
    case 'sg_morrow_breacher':
    case 'sg_halden_riot':
      return 0.15;

    case 's_ilmari_pdw':
    case 's_brakk_sweeper':
    case 's_halden_sidefeed':
    case 'rf_varga_line':
    case 'rf_orrin_bullpup_scout':
    case 'rf_brakk_trench':
    case 'c_halden_m4x':
    case 'c_sidra_quiet':
    case 'c_tern_skirmisher':
    case 'e_sidra_beam_rifle':
      return 0.075;
    default:
      return 0;
  }
}

// Small base rotations in gun space (rotation vectors in radians).
// These clear the padded thumb on the receiver after rounding its curl.
export const thumbClearance = {
  s_sidra_hush: [.025, 0, .05],
  c_brakk_stubby: [.025, 0, 0],
  rf_varga_bullpup: [.05, 0, .05],
  rf_ilmari_marksline: [.075, .075, -.05],
  sg_grell_drum: [.025, 0, .05],
  sg_tern_coach: [0, 0, .025],
  e_grell_plasma_rifle: [.05, .025, 0],
};

// Keep the trigger grip on the receiver. Lift compact long guns by the
// forward shroud and hand their weight to the other palm before regripping.
const shrouds = new Set(['rifle', 'carbine', 'energy', 'shotgun', 'smg']);
export const forwardPickup = model => shrouds.has(model.family);
export function pickupStation(model) {
  const end = model.muzzle[2];
  // The vertical grip of the Vector almost reaches the muzzle collar.
  return end - (model.id === 's_kestrel_vector' ? .013 : .051);
}
