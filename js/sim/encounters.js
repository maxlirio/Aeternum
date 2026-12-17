import { performanceAt } from './performance.js';

const mix = (start, end, amount) => start + (end - start) * amount;
const smooth = value => {
  const unit = Math.max(0, Math.min(1, value));
  return unit * unit * (3 - 2 * unit);
};
const turn = (from, to, weight) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * weight;
const distance = (first, second) => Math.hypot(first[0] - second[0], first[2] - second[2]);

function open(world, spot, radius) {
  const [east, height, north] = spot;
  const floor = world.groundAt(east, north, height + 0.45).h;
  if (Math.abs(floor - height) > 0.14 || world.solidAt(east, height + 1, north, radius)) return false;
  const [px, pz] = world.resolve(east, north, floor, radius, 1.85);
  return Math.hypot(px - east, pz - north) < 0.025;
}

function place(mid, angle, across, forward) {
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  return [mid[0] + cosine * across + sine * forward, mid[1], mid[2] - sine * across + cosine * forward];
}

export function chooseDuel(free, world, player, gangOf, motion, now) {
  const pairs = [];
  for (let index = 0; index < free.length; index++) {
    const first = free[index];
    for (const second of free.slice(index + 1)) {
      const gap = distance(first.pos, second.pos);
      if (gap < 0.65 || gap > 8 || Math.abs(first.pos[1] - second.pos[1]) > 0.22) continue;
      const gang = gangOf(first);
      if (gang && gang === gangOf(second)) continue;
      const mid = first.pos.map((value, axis) => (value + second.pos[axis]) / 2);
      if (player && (distance(mid, player) < 3 || Math.abs(mid[1] - player[1]) > 2)) continue;
      pairs.push({ first, second, mid, gap, score: (player ? distance(mid, player) : 0) + Math.abs(gap - 2.2) });
    }
  }
  for (const { first, second, mid, gap } of pairs.sort((left, right) => left.score - right.score).slice(0, 10)) {
    const angle = Math.atan2(second.pos[0] - first.pos[0], second.pos[2] - first.pos[2]);
    mid[1] = world.groundAt(mid[0], mid[2], mid[1] + 0.5).h;
    const span = Math.max(1.65, gap / 2);
    let clear = true;
    const steps = Math.ceil(span / 0.8);
    for (let row = -steps; row <= steps && clear; row++) {
      for (const lane of [-0.68, 0, 0.68]) {
        if (!open(world, place(mid, angle, lane, row * span / steps), 0.46)) { clear = false; break; }
      }
    }
    if (!clear) continue;
    const lead = 0.52 + Math.max(0, gap - 0.8) / 2.35;
    const roles = [first, second].map(agent => ({ id: agent.id, start: agent.pos.slice(), yaw: agent.facing }));
    return { a: first.id, b: second.id, mid, f: angle, roles, lead, t0: now, last: now,
      motion, time: 0, dur: lead + motion.duration + 0.48, check: 0 };
  }
  return null;
}

export function spectatorSpot(event, world) {
  for (const side of [-1, 1]) {
    const angle = event.f + side * Math.PI / 2;
    const pos = place(event.mid, angle, 0, 3.5);
    if (!open(world, pos, 0.45)) continue;
    let clear = true;
    for (let step = 0.5; step <= 5.5; step += 0.5) {
      const [x, y, z] = place(event.mid, angle, 0, step);
      if (world.solidAt(x, y + 1.45, z, 0.3, false)) { clear = false; break; }
    }
    if (clear) return { pos, yaw: angle + Math.PI + 0.32 };
  }
  return null;
}

export function playDuel(event, agents, world, player, now, dt, unavailable, impact) {
  const pair = event.roles.map(role => agents.find(agent => agent.id === role.id));
  if (pair.some(agent => !agent || unavailable(agent)) || distance(event.mid, player) > 55 ||
      Math.abs(event.mid[1] - player[1]) > 5 || now - event.last > 3) return false;
  event.last = now;
  event.time += dt;
  const elapsed = event.time - event.lead;
  const approach = smooth(event.time / event.lead);
  const remaining = event.dur - event.time;
  const beat = performanceAt(event.motion.name, elapsed);
  const frames = event.motion.sample(Math.max(0, Math.min(event.motion.duration, beat.time)));
  const points = frames.map((frame, index) => place(event.mid, event.f, frame.across, frame.forward)
    .map((value, axis) => mix(event.roles[index].start[axis], value, approach)));
  if (event.time >= event.check) {
    event.check = event.time + 0.16;
    if (points.some(point => !open(world, point, 0.32) || distance(point, player) < 0.65)) return false;
  }
  for (const [index, agent] of pair.entries()) {
    const role = event.roles[index], frame = frames[index], pos = points[index];
    const facing = event.f + index * Math.PI;
    const weight = smooth((elapsed + 0.36) / 0.36) * smooth(remaining / 0.48);
    agent.backing = frame.release > 0.1 && frame.release < 1;
    agent.moving = agent.backing || (approach < 1 && distance(pos, role.start) > 0.04 && elapsed < -0.26);
    agent.activity = frame.recovering ? 'catching their breath' : 'in a scuffle';
    agent.pose = 'stand';
    agent.pos = pos;
    agent.facing = turn(role.yaw, facing, smooth(event.time / 0.46));
    agent.duel = { ...frame, weight, response: beat.response[index] };
    role.last = pos;
    role.facing = agent.facing;
  }
  if (impact && dt > 0) performanceAt(event.motion.name, elapsed, elapsed - dt,
    (amount, fall, index) => impact(points[index], amount, fall));
  return remaining > 0;
}

export function returnToRoute(agent, last, dt, world) {
  const gap = distance(last.last, agent.pos);
  if (gap > 8 || Math.abs(last.last[1] - agent.pos[1]) > 0.8) return false;
  const amount = Math.min(1, dt * 1.8 / Math.max(0.001, gap));
  const toward = gap > 0.28 ? Math.atan2(agent.pos[0] - last.last[0], agent.pos[2] - last.last[2]) : agent.facing;
  last.facing = turn(last.facing, toward, 1 - Math.exp(-dt * 7));
  const [px, pz] = world.resolve(mix(last.last[0], agent.pos[0], amount), mix(last.last[2], agent.pos[2], amount), last.last[1]);
  last.last = [px, world.groundAt(px, pz, last.last[1] + 0.45).h, pz];
  agent.pos = last.last.slice();
  agent.moving = gap > 0.08;
  agent.facing = last.facing;
  return gap > 0.05 || Math.abs(Math.sin((toward - last.facing) / 2)) > 0.05;
}

export function noticeDuel(agent, event, dt, world, attention) {
  const origin = attention.get(agent.id)?.last || agent.pos;
  const gap = distance(origin, event.mid);
  if (gap > 11 || Math.abs(origin[1] - event.mid[1]) > 1.1 || agent.duel || agent.clip || agent.bKey ||
      agent.pose === 'lie' || agent.pose === 'sit' || agent.scared) return;
  const delay = 0.12 + gap * 0.055 + (String(agent.id).charCodeAt(String(agent.id).length - 1) % 6) * 0.07;
  if (event.time < delay) return;
  if (!attention.has(agent.id)) {
    for (let along = 0.45; along < gap; along += 0.55) {
      if (world.solidAt(agent.pos[0] + (event.mid[0] - agent.pos[0]) * along / gap, agent.pos[1] + 1.35,
        agent.pos[2] + (event.mid[2] - agent.pos[2]) * along / gap, 0.08, false)) return;
    }
  }
  const target = Math.atan2(event.mid[0] - origin[0], event.mid[2] - origin[2]);
  const weight = smooth((event.time - delay) / 0.45) * smooth((event.dur - event.time) / 0.6);
  if (gap > 7.5) {
    agent.glance = Math.max(-0.9, Math.min(0.9, turn(agent.facing, target, 1) - agent.facing)) * weight;
    return;
  }
  let observer = attention.get(agent.id);
  if (!observer) {
    observer = { last: agent.pos.slice(), facing: agent.facing };
    attention.set(agent.id, observer);
  }
  const pushing = distance(observer.last, event.mid) < 2.32;
  if (pushing) {
    const [px, pz] = world.resolve(observer.last[0] - Math.sin(target) * dt * 1.65,
      observer.last[2] - Math.cos(target) * dt * 1.65, observer.last[1]);
    const height = world.groundAt(px, pz, observer.last[1] + 0.45).h;
    if (Math.abs(height - observer.last[1]) < 0.2) observer.last = [px, height, pz];
  }
  observer.facing = turn(observer.facing, target, 1 - Math.exp(-dt * 6));
  agent.facing = observer.facing;
  agent.pos = observer.last.slice();
  agent.moving = pushing;
  agent.backing = pushing;
  agent.activity = pushing ? 'stepping back' : 'watching the scuffle';
  agent.watching = weight;
}
