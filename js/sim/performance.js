// Contact, receiver, impulse, punching side, target. A slipped punch makes no sound.
export const punches = [
  [0.74, 1, 0.48, 'l', 'guard'], [1.14, 1, 0.87, 'r', 'jaw'],
  [1.99, 0, 0, 'r', 'miss'], [2.34, 1, 0.76, 'l', 'ribs'],
  [3.17, 0, 0.56, 'l', 'guard'], [3.61, 0, 0.82, 'r', 'ribs'],
  [4.48, 1, 1, 'r', 'jaw']
];
const exchange = punches.filter(punch => punch[2]).map(([time, target, strength]) => [time, target, strength]);

export function performanceAt(name, elapsed, previous = elapsed, impact) {
  const cues = name === 'td_fight' ? exchange : [];
  let time = elapsed;
  const response = [0, 0];
  for (const [at, receiver, amount, fall] of cues) {
    const age = elapsed - at;
    if (previous < at && age >= 0 && elapsed - previous < 0.24) impact?.(amount, fall, receiver);
    const u = age / (age < 0 ? 0.068 : 0.09);
    time -= age * Math.exp(-u * u) * amount * 0.88;
    if (!fall && age >= 0 && age < 0.36) {
      const phase = age / 0.059;
      response[receiver] += amount * phase * Math.exp(1 - phase) * (1 - age / 0.36);
    }
  }
  return { time, response };
}

// The head crosses the target just after mid-swing. Field combat also
// needs this timing when the actor is too far away to pose its skeleton.
export const HAFT_IMPACT = .57;
export const KNIFE_IMPACT = .29;
export const isKnife = weapon => weapon?.form === 'blade' && !weapon.two && weapon.reach < 1.75;
// Combat and the visible rig use the same attack order and contact clock.
const poleMoves = [
  { id: 'pole_jab', impact: .243, to: .62 },
  { id: 'pole_sweep', sweep: 1, impact: .335, to: .765 },
  { id: 'pole_return', sweep: -1, impact: .31, to: .74 },
  { id: 'pole_finish', finish: true, impact: .386, to: .98 },
];
const swordMoves = [
  { id: 'sword_descending', cut: -1, impact: .333, to: .76 },
  { id: 'sword_point', impact: .277, to: .696 },
  { id: 'sword_return', cut: 1, impact: .31, to: .735 },
  { id: 'sword_rising', cut: -1, rising: true, impact: .289, to: .68 },
];
export function pointMove(weapon, index) {
  if (weapon.form === 'lance') return poleMoves[index % poleMoves.length];
  if (weapon.form === 'blade' && !isKnife(weapon)) return swordMoves[index % swordMoves.length];
  return null;
}

export function haftDuration(weapon) {
  if (weapon.form === 'maul') return weapon.adv === 'k_sledge' ? 1.13 : 1.205;
  if (weapon.form === 'axe') return weapon.two ? 1.08 : .71;
  return 0;
}

export function advanceAction(take, dt) {
  if (!take.contact || take.out || dt <= 0) return dt;
  const beat = take.contact;
  if (beat.pending && take.t + dt * take.rate >= beat.time) {
    beat.pending = false;
    const until = Math.max(0, beat.time - take.t) / take.rate;
    if (beat.notify()) {
      if (take.heavy) take.struckAt = beat.time;
      beat.hold = Math.max(0, (take.heavy || take.knife || take.pointWork ? .02 : .06) - (dt - until));
      return until;
    }
  }
  const held = Math.min(dt, beat.hold);
  beat.hold -= held;
  return dt - held;
}
