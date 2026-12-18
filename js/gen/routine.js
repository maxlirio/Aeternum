import { buildingPlan } from './building.js';
import { hashStr } from '../core/hash.js';

const faces = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
// Find the clear strip in front of an existing kitchen appliance. Keep these
// derived spots outside the saved building anchor list so old indices survive.
export function fridgePlace(pop, p) {
  const { b, plan, id } = pop.unitByKey.get(p.home);
  for (const prop of plan.props) {
    if (prop.kind !== 'fridge') continue;
    const room = plan.rooms[prop.room];
    if (room.unit !== id) continue;
    const [u, v] = faces[prop.face],
      r = room.rect;
    const x = (prop.x0 + prop.x1) / 2 + u * ((prop.x1 - prop.x0) / 2 + 0.47);
    const z = (prop.z0 + prop.z1) / 2 + v * ((prop.z1 - prop.z0) / 2 + 0.47);
    if (x < r[0] + 0.21 || x > r[2] - 0.21 || z < r[1] + 0.21 || z > r[3] - 0.21) continue;
    if (
      plan.props.some(
        (q) =>
          q !== prop &&
          q.k === prop.k &&
          !q.soft &&
          x > q.x0 - 0.23 &&
          x < q.x1 + 0.23 &&
          z > q.z0 - 0.23 &&
          z < q.z1 + 0.23,
      )
    )
      continue;
    return {
      b,
      plan,
      spot: { k: prop.k, room: prop.room, x, z },
      prop,
      y: prop.y,
      facing: Math.atan2(-u, -v),
      pose: 'stand',
      task: 'fridge',
    };
  }
  return null;
}

// Pick an open edge of the actual bed. Beds against the wall can only
// be approached from one side. A free-standing double has two exits.
export function bedside(place, slot) {
  const { anchor: a, plan } = place,
    prop = plan.props[a.prop];
  const edge = Math.min(prop.x1 - prop.x0, prop.z1 - prop.z0) * 0.5;
  const [x0, z0, x1, z1] = plan.rooms[a.room].rect;
  const point = (side, offset) => ({
    x: a.x + Math.cos(a.facing) * side * (edge + 0.28) + Math.sin(a.facing) * offset,
    z: a.z - Math.sin(a.facing) * side * (edge + 0.28) + Math.cos(a.facing) * offset,
  });
  for (const offset of [0, 0.42, -0.42, 0.68, -0.68])
    for (const side of slot ? [1, -1] : [-1, 1]) {
      const { x, z } = point(side, offset);
      if (x < x0 + 0.21 || x > x1 - 0.21 || z < z0 + 0.21 || z > z1 - 0.21) continue;
      if (
        plan.props.some(
          (q) =>
            q !== prop &&
            !q.soft &&
            q.k === a.k &&
            x > q.x0 - 0.22 &&
            x < q.x1 + 0.22 &&
            z > q.z0 - 0.22 &&
            z < q.z1 + 0.22,
        )
      )
        continue;
      return { x, z, side, edge, offset };
    }
  return null;
}

const kiosks = new WeakMap();
export function coffeeStand(p, s, b) {
  if (kiosks.has(b)) return kiosks.get(b);
  if (!['office', 'workshop', 'store', 'hangar'].includes(b.type) || b.w < 6.5 || !s.roads[b.road]) return null;
  const plan = buildingPlan(p, s, b),
    door = plan.doors[plan.entrance];
  const right = door.x < b.w * 0.5;
  const x = right ? b.w - 1.03 : 1.03;
  const at = (u, v) => {
    const street = b.O.map((a, i) => a + b.ex[i] * u - b.ez[i] * v);
    const [X, Z] = s.toWorld(...street);
    return { pos: [X, s.h + 0.05, Z], street, road: b.road, pose: 'stand' };
  };
  const face = (a, b) => Math.atan2(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]);
  const cabinet = at(x, 0.33),
    counter = at(x, 1.15);
  counter.facing = face(counter, cabinet);
  counter.task = 'pour';
  const left = at(right ? 1.12 : b.w - 2.64, 1.68),
    other = at(right ? 2.64 : b.w - 1.12, 1.68);
  left.facing = face(left, other);
  other.facing = face(other, left);
  const stand = { cabinet, counter, seats: [left, other] };
  kiosks.set(b, stand);
  return stand;
}

// Coworkers on the same shift have one appointment. Stagger the trips to
// the dispenser but have both employees turn back to work together.
const rosters = new WeakMap();
export function breakFor(pop, p, D) {
  let r = rosters.get(pop);
  if (!r || r.day !== D) {
    const groups = new Map(),
      roster = new Map();
    for (const a of pop.people) {
      const j = pop.jobById.get(a.job);
      if (!j || j.security || a.offDays.includes(D % 7)) continue;
      const key = j.b + '/' + j.hours.join('-');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(a);
    }
    for (const group of groups.values()) {
      const j = pop.jobById.get(group[0].job),
        b = pop.buildingByKey.get(j.b);
      const stand = coffeeStand(pop.planet, pop.s, b);
      if (!stand) continue;
      const start = j.hours[0] + 1.75 + (hashStr(D, b.key) % 49) / 60;
      group.sort((a, b) => hashStr(D, a.id) - hashStr(D, b.id));
      for (let k = 0; k < group.length; k++) {
        const i = k % 2,
          hour = start + Math.floor(k / 2) * 0.29;
        if (hour > j.hours[1] - 0.45) break;
        const friend = group[k + 1 - i * 2]?.id;
        roster.set(group[k].id, {
          counter: stand.counter,
          hour,
          delay: i * 31,
          talk: { ...stand.seats[i], friend, side: i ? 1 : -1, task: 'coffee' },
        });
      }
    }
    r = { day: D, roster };
    rosters.set(pop, r);
  }
  return r.roster.get(p.id);
}
