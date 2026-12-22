// A fall is chosen once, in game space. Keep it on the casualty, separate
// from any particular mesh or camera. No simulation RNG or render history.
import { hashStr, mix32 } from '../core/hash.js';

const rates = { dying: 1.4, death_blast: 1.1, death_front: 1, death_back: 1 };
export function landing(id, clip, side = 0, moving = false) {
  const seed = hashStr(0x73dac1, String(id));
  const unit = i => mix32(seed + i) / 4294967296;
  const signed = i => unit(i) * 2 - 1;
  const blast = clip === 'death_blast', stagger = clip === 'dying';
  const curled = blast || clip === 'death_front';
  // The long stagger has over two metres of forward hip travel. Shorten
  // it from a standstill and keep more of it if caught mid-stride.
  const travel = (stagger ? (moving ? .83 : .59) : .97) + signed(1) * .14;
  const mirror = signed(2) < side * .59;
  const turn = (blast ? .61 : .65) * signed(3) + side * (blast ? -.16 : .52);
  return {
    clip, mirror, turn, travel,
    rate: (rates[clip] ?? 1) * (.95 + .21 * unit(4)),
    roll: curled ? (unit(15) < .46 ? -1.48 : -.58) + .15 * signed(16) : .14 * signed(16),
    twist: signed(5) * .21, look: signed(6) * .35,
    // The left side is underneath in the original side-lying takes.
    // Keep that shoulder close. The free arm may reach or fold inward.
    left: {
      arm: curled ? -.84 * unit(7) : stagger ? -.93 * unit(7) : .18 - 1.31 * unit(7),
      splay: .15 + .52 * unit(17), reach: .41 + 1.81 * unit(18),
      elbow: -.55 * unit(8), hip: .44 * signed(9), knee: curled ? -.47 + .87 * signed(10) : .49 * signed(10),
    },
    right: {
      arm: curled ? 1.26 * unit(11) : stagger ? .52 * signed(11) : 1.29 * unit(11) - .14,
      splay: .09 + .42 * unit(19), reach: .31 + 1.29 * unit(20),
      elbow: -.83 * unit(12), hip: .50 * signed(13), knee: curled ? -.52 + .85 * signed(14) : .55 * signed(14),
    },
  };
}

// Reserve a small footprint on the deck at the instant of the hit.
// The hips, shoulders and boots follow different arcs in a curled fall.
// Other casualties can choose a clearer path without moving this body.
function clearance(m, pose, others) {
  const standing = [[0,0]];
  const nearby = others.filter(n => n !== m && (n.hp > 0 || n.landing?.footprint) &&
    Math.abs(n.pos[1] - m.pos[1]) < .65 && Math.abs(n.pos[0] - m.pos[0]) < 5 && Math.abs(n.pos[2] - m.pos[2]) < 5);
  const blast = pose.clip === 'death_blast', side = pose.mirror ? -1 : 1;
  const along = blast ? -1 : 1;
  const hip = (blast ? -1.36 : pose.clip === 'dying' ? 2.19 : 1) * pose.travel;
  const x = pose.clip === 'death_front' ? .26 * side : -.05 * side;
  const tuck = pose.roll < -.3 && pose.roll > -1;
  const offset = tuck ? -.45 * side * along : 0;
  const headX = x + .5 * along * pose.twist + (blast ? -.21 * side : 0);
  const points = [[x, hip], [headX, hip + .54 * along]];
  if (tuck) points.push([x + offset, hip - .42 * along]);
  else {
    const toes = hip - .72 * along;
    points.push([2*x - headX - .36, toes], [2*x - headX + .36, toes]);
  }
  const spread = .32;
  let best = -Infinity, deflect = 0;
  for (const turn of [0, -spread, spread, -1.6 * spread, 1.6 * spread]) {
    const yaw = pose.turn + turn;
    if (Math.abs(yaw) > 1.15) continue;
    const dx = Math.sin(m.facing + yaw), dz = Math.cos(m.facing + yaw);
    const footprint = points.map(([u,v]) => [u * dz + v * dx, v * dz - u * dx]);
    let space = 1.04 ** 2;
    for (const n of nearby) {
      for (const a of footprint) for (const b of n.hp > 0 ? standing : n.landing.footprint) {
        const u = m.pos[0] + a[0] - n.pos[0] - b[0];
        const v = m.pos[2] + a[1] - n.pos[2] - b[1];
        space = Math.min(space, u*u + v*v);
      }
    }
    const score = space - .5 * turn * turn - .8 * yaw * yaw;
    if (score > best) {
      best = score;
      pose.footprint = footprint;
      deflect = turn;
    }
    if (!turn && space >= 1.04 ** 2) break;
  }
  pose.turn += deflect;
}

export function soldierLanding(m, others) {
  const angle = (m.fall ?? m.facing) - m.facing;
  const choice = hashStr(0x153aa9, String(m.id)) / 4294967296;
  const moving = m.moving || m.speed > 1;
  const clip = m.diedBy === 'blast' ? 'death_blast'
    : choice < (moving ? .32 : .16) ? 'dying'
    : choice < (Math.cos(angle) > 0 ? .49 : .79) ? 'death_front' : 'death_back';
  const plan = landing(m.id, clip, Math.sin(angle), moving);
  if (others) clearance(m, plan, others);
  return plan;
}
