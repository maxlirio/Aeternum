// Model space is +X forward, +Z right. Coordinates are in metres from the
// centre of the footprint, before pitch, bank and world heading.
export const hoverGap = 0.19;
export const gripRadius = 0.018;

export function bikeFit({ id, L, W, H }) {
  const race = id === 'racer',
    cargo = id === 'hauler';
  const seat = -(cargo ? 0.128 : 0.152) * L;
  const top = H * (0.781 + (-seat / L - 0.12) * (0.028 / 0.11));
  const grip = seat + (race ? 0.59 : cargo ? 0.492 : 0.544);
  return {
    seat,
    top,
    grip,
    pivot: grip + 0.102,
    width: race ? 0.311 : cargo ? 0.366 : 0.342,
    bar: top + (race ? 0.365 : cargo ? 0.456 : 0.417),
    peg: seat + (race ? 0.059 : cargo ? 0.17 : 0.115),
    step: top - (race ? 0.482 : 0.54),
    stance: W * 0.21 + 0.086,
    lean: race ? 0.48 : cargo ? 0.215 : 0.33,
  };
}

// The steering rack and the rider must always sample the same input.
export function steering(v) {
  return -(v.steer || 0) * (0.11 + 0.16 / (1 + Math.abs(v.speed || 0) / 8));
}

export function liftPods({ id, kind, L, W, H }) {
  const bike = kind === 'bike',
    heavy = id === 'truck' || id === 'tanker';
  const spans = heavy ? [-0.393, -0.222, 0.338] : bike ? [-0.352, 0.298] : [-0.329, 0.327];
  const length = L * (heavy ? 0.149 : bike ? 0.219 : 0.224);
  const width = W * (bike ? 0.311 : 0.218);
  const height = Math.min(H * (bike ? 0.244 : 0.254), width * 1.06);
  const bottom = bike ? H * 0.149 : Math.min(0.191, H * 0.092);
  return spans.flatMap((f) =>
    [-1, 1].map((s) => ({
      x: L * f,
      z: s * W * (bike ? (f < 0 ? 0.247 : 0.298) : 0.436),
      length,
      width,
      height,
      bottom,
      s,
    })),
  );
}
