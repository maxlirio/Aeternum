// Contact, receiver, impulse, punching side, target. A slipped punch makes no sound.
export const punches = [
  [0.74, 1, 0.48, 'l', 'guard'], [1.14, 1, 0.87, 'r', 'jaw'],
  [1.99, 0, 0, 'r', 'miss'], [2.34, 1, 0.76, 'l', 'ribs'],
  [3.17, 0, 0.56, 'l', 'guard'], [3.61, 0, 0.82, 'r', 'ribs'],
  [4.48, 1, 1, 'r', 'jaw']
];
const exchange = punches.filter(punch => punch[2]).map(([time, target, strength]) => [time, target, strength]);
const reversal = [[0.54, 1, 0.36], [1.294, 1, 1, true]];

export function performanceAt(name, elapsed, previous = elapsed, impact) {
  const cues = name === 'td_fight' ? exchange : name === 'td_osoto' ? reversal : [];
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

export function advanceAction(take, dt) {
  if (!take.contact || take.out || dt <= 0) return dt;
  const beat = take.contact;
  if (beat.pending && take.t + dt * take.rate >= beat.time) {
    beat.pending = false;
    const until = Math.max(0, beat.time - take.t) / take.rate;
    if (beat.notify()) {
      beat.hold = Math.max(0, 0.06 - (dt - until));
      return until;
    }
  }
  const held = Math.min(dt, beat.hold);
  beat.hold -= held;
  return dt - held;
}
