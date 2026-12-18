// Towns grow river districts at their road crossings. Keep a clear corridor
// for the bridge and the navigable span, and follow the actual waterline.
import { outRoutes, nearRoute } from './highways.js';
import { riverAt } from './rivers.js';
import { rawHeight } from './terrain.js';
import { hashInts } from '../core/hash.js';
import { getSettlement, regionOf, settlementNear } from './settlement.js';
import { surfaceHeight } from './surface.js';

const wharves = new WeakMap();
export function riverPort(p, town) {
  if (wharves.has(town)) return wharves.get(town);
  let pick = null;
  const routes = outRoutes(p, town);
  for (const road of routes)
    for (const b of road.bridges || []) {
      for (let k = b.i0; k <= b.i1; k++) {
        const [x, z] = road.pts[k],
          w = riverAt(p, x, z);
        if (!w || w.d > 2.6 || w.hw < 3.6 || w.y <= p.seaLevel + 0.2) continue;
        const score = w.d + Math.hypot(town.cx - x, town.cz - z) / 1000;
        if (!pick || score < pick.score) pick = { w, score };
      }
    }
  let port = null;
  if (pick) {
    const { w } = pick;
    const a = w.R.pts[w.i],
      b = w.R.pts[w.i + 1];
    const yaw = Math.atan2(a.x - b.x, a.z - b.z),
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    const x = a.x + (b.x - a.x) * w.f,
      z = a.z + (b.z - a.z) * w.f;
    const point = (u, v) => [x + c * u + s * v, z - s * u + c * v];
    const boxes = [],
      lots = [],
      seed = town.seed[0];
    for (const side of [-1, 1])
      for (const dir of [1, -1]) {
        const edge = Math.max(w.hw - 1.5, w.hw * 0.83);
        for (let i = 0; i < 6; i++) {
          const v = dir * (24 + 15 * i);
          const [cx, cz] = point(0, v),
            r = riverAt(p, cx, cz);
          if (!r || r.R !== w.R || r.d > 1.8 || Math.abs(r.y - w.y) > 6) break;
          const [fx, fz] = point(side * (edge + 9), v);
          if (
            routes.some((road) => {
              const h = nearRoute(road, fx, fz);
              return h && h.d < road.w * 0.5 + 8;
            })
          )
            continue;
          if (rawHeight(p, fx, fz) - r.y > 24) continue;
          const rand = (k) => hashInts(seed, [i, side, dir, k]) / 4294967296;
          const rise = surfaceHeight(p, fx, fz) - r.y;
          const top = r.y + 1.07,
            floor = top + Math.max(0, Math.min(8, rise - 0.6));
          const size = 9 + rand(3) * 4,
            wide = 7 + rand(4) * 4;
          const h = 3.5 * (1 + Math.floor(rand(5) * 3));
          const [X, Z] = point(side * (edge + 3.1), v);
          const dock = { x: X, z: Z, s, c, length: 7.54, beam: 3.1, top, low: r.y - 1.4, dock: true };
          const [bx, bz] = point(side * (edge + 5.6 + wide / 2), v);
          const house = { x: bx, z: bz, s, c, length: size / 2, beam: wide / 2, top: floor + h, low: top - 3 };
          boxes.push(dock, house);
          lots.push({
            side,
            v,
            edge,
            top,
            wide,
            size,
            floor,
            h,
            style: Math.floor(rand(6) * 6),
            key: rand(7),
            dock,
          });
        }
      }
    if (lots.length) port = { id: town.key, town, x, z, y: w.y, yaw, s, c, point, boxes, lots };
  }
  wharves.set(town, port);
  return port;
}

export function onDeck(boxes, x, z, y, reach = 0.3) {
  for (const d of boxes)
    if (d.dock && Math.abs(y - d.top) < 4.1) {
      const dx = x - d.x,
        dz = z - d.z;
      if (Math.abs(dx * d.s + dz * d.c) < d.length - reach && Math.abs(dx * d.c - dz * d.s) < d.beam - reach)
        return d.top;
    }
  return null;
}

// Coastal lighters run on surveyed shipping lanes. Endpoints are real water
// towns. Only exchange freight where an uninterrupted deep route exists.
const lanes = new WeakMap();
export function tradeRoute(p, a, b) {
  if (!a?.onWater || !b?.onWater || a === b) return null;
  if (a.key > b.key) [a, b] = [b, a];
  let cache = lanes.get(p);
  if (!cache) lanes.set(p, (cache = new Map()));
  const id = a.key + '|' + b.key;
  if (cache.has(id)) return cache.get(id);
  if (cache.size > 500) cache.clear();
  cache.set(id, null);
  const d = Math.hypot(b.cx - a.cx, b.cz - a.cz),
    s = (b.cx - a.cx) / d,
    c = (b.cz - a.cz) / d;
  const start = a.R + 118,
    len = d - b.R - 118 - start;
  if (len < 360 || d > 5700) return null;
  const point = (t, off = 0) => [a.cx + s * (start + t * len) + c * off, a.cz + c * (start + t * len) - s * off];
  for (let k = -30; k <= len + 34; k += 10)
    for (const off of [-10, 0, 10]) {
      const [x, z] = point(k / len, off);
      if (rawHeight(p, x, z) > p.seaLevel - 4) return null;
      if (off === 0) {
        const t = settlementNear(p, x, z);
        if (t && t.key !== a.key && t.key !== b.key && Math.hypot(x - t.cx, z - t.cz) < t.R + 130) return null;
      }
    }
  const speed = 7 + (hashInts(p.seed[1], [a.rx, a.rz, b.rx, b.rz]) % 5);
  const transit = len / speed,
    dock = 64,
    period = 2 * (transit + dock);
  const lane = {
    a,
    b,
    id,
    point,
    len,
    period,
    transit,
    dock,
    yaw: Math.atan2(s, c),
    offset: (period * hashInts(p.seed[0], [b.rx, a.rx, b.rz, a.rz])) / 4294967296,
  };
  cache.set(id, lane);
  return lane;
}

export function freightAt(lane, t) {
  const { period, dock, transit, offset, point, len } = lane;
  const q = (((t + offset) % period) + period) % period;
  const back = q >= period / 2,
    u = q % (period / 2);
  // Short throttle ramps at either berth with constant offshore cruising speed.
  const r = 0.09,
    f = Math.min(1, u / transit);
  const fraction =
    (f < r ? (f * f) / (2 * r) : f > 1 - r ? 1 - r - (1 - f) ** 2 / (2 * r) : f - r * 0.5) / (1 - r);
  const speed = (Math.min(1, f / r, (1 - f) / r) * len) / (transit * (1 - r));
  const swivel = Math.max(0, Math.min(1, (u - transit - dock * 0.31) / (dock * 0.38)));
  const yaw = lane.yaw + Math.PI * ((back ? 1 : 0) + swivel * swivel * (3 - 2 * swivel));
  const [x, z] = point(back ? 1 - fraction : fraction);
  // Reach over the hold only while alongside. Retract to the quay before the turn.
  const alongside = Math.min(1, Math.max(0, Math.min(u - transit, period / 2 - u) / (dock * 0.31)));
  const outreach = Math.sin(Math.PI * alongside) ** 2;
  return {
    x,
    z,
    yaw,
    speed,
    outreach,
    docked: u >= transit,
    from: back ? lane.b : lane.a,
    to: back ? lane.a : lane.b,
  };
}

export function routesNear(p, x, z) {
  const [i, j] = regionOf(x, z),
    out = [];
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) {
      const t = getSettlement(p, a, b);
      if (!t?.onWater) continue;
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ]) {
        const lane = tradeRoute(p, t, getSettlement(p, a + dx, b + dz));
        if (lane) out.push(lane);
      }
    }
  return out;
}

// A fixed patch of feeding water per ocean cell. A full sweep of the swim
// path has to clear both the seabed and the raised platforms of sea towns.
export function feedingGround(p, i, j, towns) {
  const seed = hashInts(p.seed[0], [i, j, 714]);
  const x = (i + 0.22 + (seed % 556) / 1000) * 214,
    z = (j + 0.22 + ((seed >>> 12) % 556) / 1000) * 214;
  if (towns.some((t) => t.onWater && Math.hypot(t.cx - x, t.cz - z) < t.R + 157)) return null;
  if (rawHeight(p, x, z) > p.seaLevel - 9) return null;
  for (let a = 0; a < 16; a++) {
    const angle = (a * Math.PI) / 8;
    if (rawHeight(p, x + Math.cos(angle) * 45, z + Math.sin(angle) * 33) > p.seaLevel - 8) return null;
  }
  return { seed, x, z, ray: seed % 3 === 0, count: 3 + (seed % 3) };
}

export function swimPath(pod, k, t) {
  const { seed, x, z, ray } = pod;
  const r = 36 + k * 3,
    w = (ray ? 4.4 : 7.4) / r;
  const a = (t + (seed % 181)) * w - k * 0.146;
  const cycle = ray ? 6.7 : 4.4;
  const u = ((t + (seed % 149) - k * 0.417) % cycle) / cycle;
  const rise = Math.cos(2 * Math.PI * u),
    high = ray ? 0.95 : 1.76;
  const height = high - 3.4 * (1 - rise),
    dy = ((-3.4 * 2 * Math.PI) / cycle) * Math.sin(2 * Math.PI * u);
  const dx = -Math.sin(a) * w * r,
    dz = Math.cos(a) * w * r * 0.72;
  return {
    x: x + Math.cos(a) * r,
    z: z + Math.sin(a) * r * 0.72,
    height,
    heading: Math.atan2(dx, dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    u,
  };
}
