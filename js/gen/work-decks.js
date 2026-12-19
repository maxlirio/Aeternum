// A fitted line inside the main passage, and a receiving counter inside a
// department off it. Everything here is in the same frame as the baked decks.
export const DEPARTMENTS = {
  tiller: {
    title: 'Alloy foundry',
    product: 'plate',
    room: 3,
    tint: 0xf48a36,
    plant: 'forge',
    job: 'Cast and cool alloy plates',
    process: 'Annealing',
    role: 'fitter',
  },
  longshore: {
    title: 'Fluid recovery',
    product: 'filter',
    room: 2,
    tint: 0x31c8de,
    plant: 'pump',
    job: 'Flush the intake filters',
    process: 'Backwash',
    role: 'fueller',
  },
  meridian: {
    title: 'Ring gardens',
    product: 'fruit',
    room: 6,
    tint: 0x94ce58,
    plant: 'garden',
    job: 'Grade the ring harvest',
    process: 'Grading',
    role: 'keeper',
  },
  vesper: {
    title: 'Medical freight',
    product: 'medkit',
    room: 5,
    tint: 0x47dcb8,
    plant: 'aid',
    job: 'Pack sterile field kits',
    process: 'Sterilising',
    role: 'steward',
  },
  halcyon: {
    title: 'Cabin service',
    product: 'ration',
    room: 4,
    tint: 0xfad080,
    plant: 'galley',
    job: 'Seal passenger meals',
    process: 'Sealing',
    role: 'steward',
  },
  anvil: {
    title: 'Drone systems',
    product: 'servo',
    room: 4,
    tint: 0xf67054,
    plant: 'drone',
    job: 'Rebuild drone actuators',
    process: 'Balancing',
    role: 'fitter',
  },
  bastion: {
    title: 'Flight maintenance',
    product: 'wiring',
    room: 4,
    tint: 0x6da9ff,
    plant: 'coil',
    job: 'Wind fighter harnesses',
    process: 'Winding',
    role: 'fitter',
  },
  sable: {
    title: 'Signal intelligence',
    product: 'datachip',
    room: 2,
    tint: 0xc493ff,
    plant: 'signal',
    job: 'Encode patrol telemetry',
    process: 'Encoding',
    role: 'controller',
  },
};
export const PERIOD = 26;

export function workDeck(model, L) {
  const spec = DEPARTMENTS[model];
  if (!spec) return null;
  const way = L.rooms[1],
    room = L.rooms[spec.room],
    door = L.doors.find((d) => d.rooms.includes(room.i) && d.rooms.includes(1));
  const x = way.rect[0] + (model === 'meridian' ? 15 : 0),
    z = way.rect[1],
    y = way.y0;
  const dir = door.x === room.rect[0] ? 1 : -1;
  // Mirror the receiving desk on ships with the hatch to port.
  const desk = { x: door.x + dir * 2.28, z: door.z + 1.75, dir };
  const box = (r, x0, z0, x1, z1, h) => ({ kind: 'workstation', k: 0, face: 0, room: r, x0, z0, x1, z1, y, h });
  const fixtures = [
    box(1, x + 0.19, z + 0.76, x + 1.67, z + 9.34, 3.2),
    box(room.i, desk.x - 1.03, desk.z - 0.36, desk.x + 1.03, desk.z + 0.36, 1.02),
  ];
  if (model === 'meridian')
    for (const side of [-1, 1])
      for (const Z of [93, 101, 109]) {
        const X = 62 + side * 11.9;
        fixtures.push(box(1, X - 1, Z - 1, X + 1, Z + 1, 1.92));
      }
  const slots = L.crew.map((m) => {
    if (m.pts) return 'round';
    if (L.rooms[m.room].label === 'propagation nursery') return 'tend';
    if (m.pose === 'sit') {
      const console = L.props.some(
        (p) =>
          p.room === m.room &&
          p.kind === 'console' &&
          Math.hypot((p.x0 + p.x1) / 2 - m.x - Math.sin(m.f), (p.z0 + p.z1) / 2 - m.z - Math.cos(m.f)) < 0.32,
      );
      return console ? 'typing' : 'seated';
    }
    if (m.room === 0) return m.role === 'director' ? 'marshal' : 'inspect';
    if (m.role === 'fitter' || m.role === 'handler') return 'maintain';
    if (m.role === 'steward' || m.role === 'armourer') return 'inspect';
    return 'watch';
  });
  return { model, spec, room, door, desk, x, y, z, fixtures, slots };
}

// During each cycle the case rides down the line, is picked up at the
// outfeed, then moves in the handler's grip to the dispatch shelf. Sample
// from fleet time so walking away never freezes a job or its stock.
const clamp = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
export function runLine(deck, time) {
  const absolute = time + Object.keys(DEPARTMENTS).indexOf(deck.model) * 3.41;
  const batch = Math.floor(absolute / PERIOD),
    t = absolute - batch * PERIOD;
  const stage = (a, b) => ease((t - a) / (b - a));
  const pickup = stage(12, 13.2),
    drop = stage(17.6, 18.8);
  const lift = pickup - drop;
  const walk = (start, end) => {
    const p = clamp((t - start) / (end - start));
    // Constant walking speed except for the first and last 15 percent.
    return (p < 0.15 ? (p * p) / 0.3 : p > 0.85 ? 0.85 - (1 - p) ** 2 / 0.3 : p - 0.075) / 0.85;
  };
  const z = 6.47 + 2.1 * (walk(14, 16.8) - walk(21, 23.5));
  const yaw =
    -Math.PI / 2 + (Math.PI / 2) * (stage(13.2, 14.3) - stage(16.4, 17.6) - stage(20, 21.2) + stage(23.4, 24.6));
  const reach = 0.57 - 0.173 * lift,
    high = 1.063 + 0.13 * lift;
  const handler = {
    x: 2.06,
    z,
    f: yaw,
    moving: (t > 14 && t < 16.8) || (t > 21 && t < 23.5),
    reach,
    high,
    grip: stage(11.1, 12) - stage(18.8, 19.7),
  };
  const parcel =
    t < 12
      ? { x: 1.49, y: 1.063, z: 2.96 + 1.36 * stage(0, 3.4) + 2.15 * stage(8.5, 11.9) }
      : t < 18.8
        ? { x: 2.06 + Math.sin(yaw) * reach, y: high, z: z + Math.cos(yaw) * reach }
        : { x: 1.49, y: 1.063 - 0.55 * stage(20, 21.5), z: 8.57 };
  const phase =
    t < 3.4
      ? 'Intake'
      : t < 8.5
        ? deck.spec.process
        : t < 12
          ? 'Inspection'
          : t < 18.8
            ? 'Transfer'
            : t < 21.5
              ? 'Dispatch'
              : 'Reset';
  return {
    t,
    phase,
    handler,
    parcel,
    press: stage(3.5, 4.6) - stage(7.2, 8.42),
    completed: batch - Number(t < 21.5),
  };
}

export function lineCrew(D, line) {
  const { x, y, z, desk, spec } = D,
    h = line.handler;
  const at = (role, task, X, Z, f = -Math.PI / 2) => ({
    role,
    task,
    x: X,
    y,
    z: Z,
    f,
    pose: 'stand',
    moving: false,
  });
  return [
    at('controller', 'panel', x + 2.06, z + 1.94),
    at(spec.role, 'bench', x + 2.06, z + 4.33),
    { ...at('handler', 'transfer', x + h.x, z + h.z, h.f), moving: h.moving, grip: h },
    at('keeper', 'receive', desk.x, desk.z + 0.78, Math.PI),
  ];
}
