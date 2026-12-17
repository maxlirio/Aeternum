import { Rng } from '../core/prng.js';
import { seedFromString } from '../core/hash.js';
import { streetFrame } from './street-frame.js';

// Only full towns with the plant models installed have these obstacles.
// Keep them in world coordinates so they survive render-origin changes.
const planted = new WeakMap();
export function plantAvenues(s, planet, lamps) {
  const plots = [],
    climate = planet.climate;
  if (!climate || s.h > climate.treeline + 25 || climate.damp < 0.22 || climate.warm < 0.17) return plots;
  const rng = new Rng(seedFromString(s.key + '/avenues'));
  const streets = s.roads.map((r) => ({ r, ...streetFrame(r) }));
  for (const road of streets) {
    const { r, length, at } = road;
    if (r.w < 8 || (r.w < 10 && !rng.chance(s.plan === 'garden' ? 0.88 : 0.35))) continue;
    for (const side of [-1, 1]) {
      for (let d = rng.range(12, 19); d < length - 11; d += rng.range(11, 18)) {
        const p = at(d, side * (r.w / 2 + 0.57)),
          [u, v] = p;
        if (lamps.some(([a, b]) => Math.hypot(u - a, v - b) < 3.8)) continue;
        if (
          streets.some((other) => {
            if (other === road) return false;
            const [x, y] = other.local(p);
            return x > -7 && x < other.length + 7 && Math.abs(y) < other.r.w / 2 + 2;
          })
        )
          continue;
        const [x, z] = s.toWorld(u, v);
        if (plots.some((t) => Math.hypot(t.x - x, t.z - z) < 6)) continue;
        const size = rng.range(4.8, 7.9);
        plots.push({
          x,
          z,
          y: s.h + 0.05,
          size,
          angle: rng.range(0, Math.PI * 2),
          tint: rng.range(0.74, 1.26),
          radius: size * 0.018,
          height: size * 0.53,
        });
      }
    }
  }
  planted.set(s, plots);
  return plots;
}

export function trunkAt(s, x, z, feet, height, radius) {
  const plots = planted.get(s);
  if (!plots || feet > s.h + 5 || feet + height < s.h) return;
  for (const p of plots) {
    const r = p.radius + radius,
      dx = p.x - x;
    if (Math.abs(dx) < r && feet <= p.y + p.height && dx * dx + (p.z - z) ** 2 < r * r) return p;
  }
}
