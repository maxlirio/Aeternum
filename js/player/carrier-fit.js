import { forwardPickup, pickupStation } from './support-grip.js';
// Mouth and toe stations in mm along each source model's bore. Leave the
// grip and controls clear. Berths for suppressors, cells and long slides
// end before the muzzle. The last column locates the stabilising strap.
const patterns = {
  p_varga_k9: [2, 118, 116],
  p_varga_k9c: [1, 105, 111],
  p_halden_duty: [1, 128, 116],
  p_brakk_heavy: [0, 165, 104],
  p_kestrel_longslide: [3, 162, 111],
  p_nyx_pocket: [4, 96, 106],
  p_tern_shadow: [3, 149, 102],
  p_orrin_match: [1, 156, 108],
  p_voss_plasma: [2, 143, 101],
  p_sidra_arc: [2, 136, 93],
  r_caldera_hunter: [-11, 197, 127],
  r_morrow_6: [-12, 146, 100],
  r_morrow_snub: [-10, 126, 111],
  r_grell_charge: [-13, 157, 111],
  r_tessaly_duellist: [-12, 188, 121],
  e_voss_arc_pistol: [1, 130, 92],
  e_nyx_beam_pistol: [3, 142, 103],
  e_grell_plasma_pistol: [0, 122, 90],
  s_tern_machine_pistol: [4, 166, 115],
  s_voss_compact: [4, 183, 133],
  b_combat_knife: [73, 265, 146],
  b_serrated_knife: [73, 295, 168],
  b_vibro_knife: [73, 285, 157],
  t_cutting_torch: [82, 249, 139],
  t_arc_welder: [4, 155, 103],
  t_spike_driver: [4, 163, 111],
};

// Back catches straddle the receiver or support two separate points on
// the blade/shaft. Stations here are measured from the hand, in mm.
// Keep the action, magazine, optics, striking head and rear hand free.
const catches = {
  rf_varga_line: [194, 358],
  rf_halden_battle: [197, 375],
  rf_tern_ranger: [218, 404],
  rf_brakk_trench: [181, 319],
  rf_ilmari_marksline: [198, 372],
  rf_orrin_bullpup_scout: [127, 282],
  rf_kestrel_assault: [190, 338],
  rf_varga_bullpup: [130, 316],
  c_tern_skirmisher: [172, 294],
  c_ilmari_frontier: [184, 326],
  c_varga_grenadier: [196, 355],
  c_brakk_stubby: [159, 281],
  c_halden_recce: [188, 363],
  c_halden_m4x: [172, 301],
  c_sidra_quiet: [180, 332],
  c_kestrel_breacher: [168, 295],
  m_ilmari_arctic: [205, 389],
  m_tern_sentinel: [213, 394],
  m_caldera_bullpup: [139, 351],
  m_voss_anti_materiel: [211, 388],
  m_caldera_longbow: [202, 382],
  sg_caldera_auto: [160, 342],
  sg_morrow_pump: [180, 381],
  sg_grell_drum: [216, 355],
  sg_morrow_breacher: [156, 306],
  sg_halden_riot: [186, 360],
  sg_tern_coach: [153, 331],
  s_brakk_sweeper: [145, 264],
  s_ilmari_pdw: [139, 240],
  s_halden_sidefeed: [152, 254],
  s_kestrel_vector: [151, 247],
  s_sidra_hush: [158, 288],
  s_orrin_bullhorn: [151, 272],
  e_sidra_beam_carbine: [163, 287],
  e_grell_plasma_rifle: [176, 315],
  e_sidra_beam_rifle: [185, 334],
  e_oskaria_lance: [191, 346],
  e_voss_arc_caster: [169, 307],
  l_halden_gl_short: [145, 253],
  l_brakk_revolving: [215, 299],
  l_tern_rocket_short: [159, 303],
  l_halden_gl: [172, 323],
  l_caldera_rocket: [193, 359],
  l_voss_micro_pod: [155, 269],
  h_brakk_rotary: [213, 361],
  h_halden_saw: [198, 376],
  h_varga_lmg_short: [202, 349],
  h_grell_caster: [185, 365],
  h_voss_rail: [201, 384],
  h_sidra_rail_carbine: [187, 367],
  a_hand_axe: [150, 370],
  a_plasma_axe: [185, 405],
  a_tomahawk: [149, 358],
  a_battle_axe: [176, 447],
  b_machete: [169, 369],
  b_energy_shortsword: [172, 382],
  b_energy_sword: [189, 402],
  b_cutlass: [196, 387],
  b_vibro_sword: [190, 389],
  b_greatsword: [213, 441],
  b_monoblade: [197, 412],
  k_shock_baton: [172, 349],
  k_riot_baton: [185, 373],
  k_war_mace: [189, 396],
  k_stun_mace: [180, 364],
  k_breaker_hammer: [166, 431],
  k_sledge: [162, 403],
  t_breaker_wrench: [151, 313],
  t_pry_bar: [164, 355],
  q_electro_spear: [162, 425],
  q_halberd: [195, 473],
  q_glaive: [186, 454],
  q_spear: [177, 443],
  q_staff: [181, 431],
};

export function carrierPattern(model, back) {
  const recipe = (back ? catches : patterns)[model.id];
  if (!recipe) throw new Error('Missing carrier dimensions for ' + model.id);
  const dimensions = recipe.map(n => n * .001);
  if (back && forwardPickup(model)) {
    // Reserve a glove width and the space swept by the thumb on entry.
    const end = Math.min(dimensions[1], pickupStation(model) - model.grip[2] - .151);
    return [Math.min(dimensions[0], end - .104), end];
  }
  return dimensions;
}
