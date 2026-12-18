// The platforms, guideway, passenger timetable and carriage share one world frame.
// A line only fits over an uninterrupted, straight public right of way.
import { townSociety } from './society.js';
import { hashStr } from '../core/hash.js';

const lines = new WeakMap();
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function metroFor(planet, s) {
  if (lines.has(s)) return lines.get(s);
  lines.set(s, null);
  if (!planet.frontier || !s.roads || s.buildings.length < 65 || planet.genome?.noGround) return null;
  // A long haul road through a small industrial camp isn't a commuter line.
  const homes = s.buildings.reduce((count, b) => count + (b.type === 'hab' ? 3 : b.type === 'house' ? 1 : 0), 0);
  const jobs = s.buildings.filter((b) => ['office', 'store', 'hangar', 'workshop'].includes(b.type)).length;
  if (homes < 70 || jobs < 16) return null;
  const groups = new Map();
  for (const [i, r] of s.roads.entries()) {
    const key = r.line ?? (r.a[0] === r.b[0] ? 'v' + r.a[0] : 'u' + r.a[1]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...r, i });
  }
  let choice;
  for (const roads of groups.values()) {
    for (const first of roads) {
      const path = [first];
      let end = first;
      for (let j = 1; j < roads.length; j++) {
        const next = roads.find((r) => r.na === end.nb && !path.includes(r));
        if (!next) break;
        path.push(next);
        end = next;
        const length = dist(first.a, end.b);
        if (length < 155) continue;
        const u = (end.b[0] - first.a[0]) / length,
          v = (end.b[1] - first.a[1]) / length;
        if (path.some((r) => Math.abs((r.b[0] - first.a[0]) * v - (r.b[1] - first.a[1]) * u) > r.w * 0.26))
          continue;
        // Put the headhouses near job and housing clusters, rather than
        // running the line all the way out to the edge of the last block.
        const inset = Math.min(41, length * 0.13);
        const catchment = [inset, length - inset].map((d) => {
          let jobs = 0,
            homes = 0;
          for (const b of s.buildings) {
            const dist = Math.hypot(b.O[0] - first.a[0] - d * u, b.O[1] - first.a[1] - d * v);
            const reach = Math.max(0, 1 - dist / 130);
            if (b.type === 'house' || b.type === 'hab') homes += reach;
            else jobs += reach;
          }
          return { jobs, homes };
        });
        const [a, b] = catchment;
        if (a.jobs * b.homes + b.jobs * a.homes < 1) continue;
        const score =
          length * (first.arterial ? 1.13 : 1) * (1 + Math.sqrt(a.jobs * b.homes + b.jobs * a.homes) * 0.21);
        if (!choice || score > choice.score) choice = { first, end, length, score, u, v, path: path.slice() };
      }
    }
  }
  if (!choice) return null;
  const { first, end, length, u, v, path } = choice;
  const [x, z] = s.toWorld(...first.a),
    sn = u * s.cos - v * s.sin,
    cs = u * s.sin + v * s.cos;
  const inset = Math.min(41, length * 0.13),
    len = length - inset * 2,
    level = s.h + 6.3;
  const at = (cross, along, y = level) => [
    x + sn * (along + inset) + cs * cross,
    y,
    z + cs * (along + inset) - sn * cross,
  ];
  const society = townSociety(planet, s);
  const stops = [first, end].map((r, i) => {
    const d = i * len,
      side = i ? -1 : 1;
    const curb = r.w * 0.5 + 1.22;
    const entrance = at(curb, d + side * 16, s.h + 0.05);
    const street = s.toLocal(entrance[0], entrance[2]);
    const nearest = s.buildings
      .slice()
      .sort((a, b) => dist(a.O, street) - dist(b.O, street))
      .slice(0, 8);
    const workers = nearest.filter((b) => ['workshop', 'hangar', 'office', 'store'].includes(b.type)).length;
    const industry = (society?.industryLabel || 'Commerce').replace(/\b[a-z]/g, c => c.toUpperCase());
    const district = workers >= 4 ? industry + ' Exchange' : s.onWater ? 'Quays' : 'Heights';
    const direction =
      Math.abs(sn) > Math.abs(cs)
        ? (i ? sn : -sn) > 0
          ? 'East'
          : 'West'
        : (i ? cs : -cs) > 0
          ? 'South'
          : 'North';
    return {
      d,
      curb,
      side,
      pos: entrance,
      street,
      road: r.i,
      name: direction + ' ' + district,
      pose: 'stand',
      facing: Math.atan2(sn, cs),
    };
  });
  const transit = Math.ceil(len / 12 + 7),
    dwell = 18,
    half = transit + dwell;
  const line = {
    len,
    level,
    at,
    stops,
    transit,
    dwell,
    half,
    yaw: Math.atan2(sn, cs),
    phase: s.seed[1] % (half * 2),
    name: s.name,
    industry: society?.industryLabel,
    code: 'M' + ((s.seed[0] % 9) + 1),
    supports: [],
  };
  for (const road of path) {
    const m = (road.a[0] - first.a[0]) * u + (road.a[1] - first.a[1]) * v - inset;
    for (const f of [0.25, 0.75]) line.supports.push([road.w * 0.5 + 0.61, m + dist(road.a, road.b) * f]);
  }
  lines.set(s, line);
  return line;
}
export function trainAt(line, t) {
  const { half, phase, dwell, len, transit } = line;
  const q = (((t - phase) % (2 * half)) + 2 * half) % (2 * half);
  const from = Number(q >= half),
    local = q - from * half;
  const u = Math.max(0, (local - dwell) / transit),
    r = 0.22;
  const k = (u < r ? (u * u) / (2 * r) : u > 1 - r ? 1 - r - (1 - u) ** 2 / (2 * r) : u - r / 2) / (1 - r);
  const doors = Math.max(0, Math.min(1, local / 1.25, (dwell - local) / 1.25));
  return { from, d: (from ? 1 - k : k) * len, doors, departure: t + dwell - local };
}
export function nextTrain(line, from, t) {
  const period = line.half * 2,
    first = line.phase + from * line.half + line.dwell;
  return first + period * Math.ceil((t - first) / period);
}
export function stationPath(line, from, slot) {
  const { d, side, curb, pos } = line.stops[from];
  const gate = slot % 2 ? 2.65 : -2.65,
    seat = gate + (Math.floor(slot / 2) % 2 ? 1.02 : -1.02);
  const path = [
    pos,
    line.at(curb, d + side * 15, pos[1]),
    line.at(curb, d + side * 4),
    line.at(3.23, d + side * 4),
    line.at(3.23 + (slot >= 2 ? 0.82 : 0), d + gate),
  ];
  return {
    path,
    gate,
    seat,
    inside: [line.at(1.45, d + gate), line.at(0.06, d + gate), line.at(-0.56, d + seat)],
  };
}
export function ticket(line, person, from, arrival, bookings) {
  const first = hashStr(841, person.id) % 4;
  const depart = nextTrain(line, from, arrival + 8);
  const used = bookings.get(depart);
  for (let i = 0; i < 4; i++) {
    const slot = (first + i) % 4;
    if (!used?.has(slot) || used.get(slot) === person.id)
      return { line, from, slot, depart, arrive: depart + line.transit };
  }
  return null;
}

// The player reserves the space by the centre window, clear of the NPC
// boarding lanes. The train does not wait for the player or change its clock.
function steps(pts) {
  const distances = [0];
  for (let i = 1; i < pts.length; i++)
    distances.push(distances.at(-1) + Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])));
  const duration = distances.at(-1) / 1.65;
  return {
    duration,
    at(t) {
      const d = Math.max(0, Math.min(distances.at(-1), t * 1.65));
      let i = 1;
      while (distances[i] < d && i < pts.length - 1) i++;
      const a = pts[i - 1],
        b = pts[i],
        u = (d - distances[i - 1]) / (distances[i] - distances[i - 1] || 1);
      return { pos: a.map((v, k) => v + (b[k] - v) * u), yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), speed: 1.65 };
    },
  };
}
export function metroTrip(line, from, t, pos) {
  const { path, gate } = stationPath(line, from, 0),
    dest = stationPath(line, 1 - from, 0);
  const up = steps([pos, ...path]),
    down = steps(dest.path.slice().reverse());
  const entry = (stop) => [
    line.at(3.23, stop.d + gate),
    line.at(1.45, stop.d + gate),
    line.at(0.08, stop.d + gate),
    line.at(0.08, stop.d),
  ];
  const board = steps(entry(line.stops[from])),
    leave = steps(entry(line.stops[1 - from]).reverse());
  const go = nextTrain(line, from, t + up.duration + 8),
    arrive = go + line.transit;
  const crossing = go - 7.5,
    exit = arrive + 1.64;
  return {
    line,
    from,
    go,
    arrive,
    crossing,
    exit,
    finish: exit + leave.duration + down.duration,
    sample(now) {
      if (now < t + up.duration) return { ...up.at(now - t), state: 'To platform' };
      if (now < crossing) return { pos: path.at(-1), yaw: line.yaw - Math.PI / 2, speed: 0, state: 'Waiting' };
      if (now < crossing + board.duration) return { ...board.at(now - crossing), state: 'Boarding' };
      if (now < exit)
        return {
          pos: line.at(0.08, trainAt(line, now).d),
          yaw: line.yaw + Math.PI / 2,
          speed: 0,
          state: 'Aboard',
        };
      if (now < exit + leave.duration) return { ...leave.at(now - exit), state: 'Alighting' };
      return { ...down.at(now - exit - leave.duration), state: 'To street' };
    },
  };
}

// The foot of the staircase is solid at street level. The guided ride
// owns the ascent. Leave enough headroom to pass under the upper flight.
export function avoidSteps(line, pos) {
  if (!line || Math.abs(pos[1] - (line.level - 6.3)) > 2) return;
  const sn = Math.sin(line.yaw), cs = Math.cos(line.yaw);
  for (const { pos: start, side } of line.stops) {
    const dx = pos[0] - start[0], dz = pos[2] - start[2];
    const x = cs * dx - sn * dz, z = -side * (sn * dx + cs * dz);
    if (Math.abs(x) >= 1.21 || z <= .62 || z >= 5.42) continue;
    const d = Math.min(1.21 - Math.abs(x), z - .62, 5.42 - z);
    const across = d === 1.21 - Math.abs(x) ? (x < 0 ? -d : d) : 0;
    const along = across ? 0 : side * (z < 3.02 ? d : -d);
    pos[0] += cs * across + sn * along;
    pos[2] += cs * along - sn * across;
  }
}
