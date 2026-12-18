// Charge and burst tracking belong to the current shooter, not the catalog.
export class FireControl {
  constructor() {
    this.select(null);
  }
  select(w) {
    this.weapon = w;
    this.charge = 0;
    this.count = 0;
    this.last = -Infinity;
  }
  update(w, dt, steady, time) {
    if (this.weapon !== w) this.select(w);
    this.charge = steady && w?.effect?.type === 'focus' ? Math.min(1, this.charge + dt / 0.85) : 0;
    if (this.count && time - this.last > Math.max(0.39, w.every * 2.5)) this.count = 0;
  }
  fire(w, time) {
    if (w !== this.weapon) this.select(w);
    const focus = this.charge >= 1;
    const burst = w.effect?.type === 'surge';
    if (burst) this.count = time - this.last <= Math.max(0.39, w.every * 2.5) ? (this.count + 1) % 3 : 1;
    const surge = burst && this.count === 0;
    this.last = time;
    this.charge = 0;
    return { damage: Math.round(w.dmg * (focus ? 1.5 : surge ? 1.55 : 1)), boost: focus || surge, focus };
  }
}

const chest = (m) => [m.pos[0], m.pos[1] + (m.prone ? 0.32 : m.duck > 0.5 ? 0.81 : 1.13), m.pos[2]];
const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
// Resolve secondary contacts in world space. Never relay off a bystander,
// squadmate or corpse. Each link must have a clear route of its own.
export function links(w, first, point, dir, remaining, men, clear) {
  const e = w.effect;
  if (!e?.count || (first && first.side !== 'theirs') || (!first && e.type !== 'plasma')) return [];
  const seen = new Set([first]),
    hits = [];
  let from = point;
  for (let i = 0; i < e.count; i++) {
    let choice,
      closest = Infinity;
    for (const m of men) {
      if (m.hp <= 0 || m.side !== 'theirs' || seen.has(m)) continue;
      const to = chest(m);
      let d = distance(from, to);
      if (e.type === 'rail') {
        const delta = to.map((n, j) => n - point[j]);
        const depth = delta.reduce((v, n, j) => v + n * dir[j], 0);
        if (depth < 0.45 || depth > remaining || depth > 60) continue;
        const beam = point.map((n, j) => n + dir[j] * depth);
        if (
          Math.hypot(beam[0] - to[0], beam[2] - to[2]) > 0.34 ||
          Math.abs(beam[1] - to[1]) > (m.prone ? 0.24 : 0.61)
        )
          continue;
        to.splice(0, 3, ...beam);
        d = depth;
      } else if (d > e.radius) continue;
      if (d >= closest || !clear(from, to)) continue;
      const scale =
        e.type === 'rail'
          ? 0.72 ** (i + 1)
          : e.type === 'arc'
            ? 0.67 ** (i + 1)
            : 0.64 * (1 - (0.84 * d) / e.radius);
      choice = { m, from, to, scale };
      closest = d;
    }
    if (!choice) break;
    hits.push(choice);
    seen.add(choice.m);
    if (e.type === 'arc') from = choice.to;
  }
  return hits;
}
