// Hands lead the point. The hips follow before the front boot takes weight.
// The same clock drives hit sampling and recovery on the player and the field rig.
import { MathUtils, Vector3 } from 'three';
import { shiftWeight } from './knife-pose.js';

const { smoothstep: ease, clamp } = MathUtils;
export function startStroke(move, weapon, root, notify, terrain) {
  const chest = notify?.model?.()?.getObjectByName('spine_03');
  // Commit to the opening line, so a sidestep can evade it.
  const aim = chest && root.worldToLocal(chest.getWorldPosition(new Vector3()));
  const sword = weapon.form === 'blade';
  const range = sword ? (weapon.two ? 1.29 : 1.06) : move.finish ? 1.62 : 1.39;
  const distance = clamp(aim?.z ?? range, .82, range + .22);
  const stride = move.finish ? .215 : move.cut ? .124 : move.sweep ? .074 : sword ? .135 : .061;
  let step = stride * (.26 + .74 * ease(distance, range - .43, range));
  if (terrain?.solid) {
    const toe = root.localToWorld(new Vector3(sword ? -.19 : .25, .2, .49 + step));
    if (terrain.solid(toe.x, toe.y, toe.z)) step = 0;
  }
  return {
    ...move, sword, step, pointWork: true,
    pierce: !move.sweep && !move.cut && weapon.adv !== 'q_staff',
    t: 0, from: 0, rate: 1, upper: true, k: 0, w: 0,
    aim: new Vector3(clamp(aim?.x ?? 0, -.25, .25), clamp(aim?.y ?? 1.23, .91, 1.48), distance),
  };
}

function phase(take) {
  const { t, impact, sweep, cut, finish, end, struckAt } = take;
  const swing = sweep || cut;
  const release = impact - (finish ? .23 : swing ? .195 : .164);
  const out = ease(t, release, impact);
  // The weapon checks first, the body settles a little later. A miss
  // continues round the arc. A hit yields briefly, then bounces clear.
  const since = t - (struckAt ?? impact);
  const recover = ease(t, impact + .09, end - .018);
  const load = ease(t, 0, release);
  take.ready = load * (1 - recover);
  take.load = load * (1 - out);
  take.drive = out * (1 - ease(since, .037, finish ? .30 : .215));
  take.turn = ease(t, release - .052, impact + .028) * (1 - ease(t, impact + .073, end - .045));
  if (swing) {
    const endArc = impact + .108;
    const arc = ease(struckAt ?? t, release, endArc);
    take.arc = struckAt == null ? arc : arc + .026 * ease(since, 0, .043) - .113 * ease(since, .043, .174);
  }
}

// The sword idle has square feet. Settle onto a staggered base before
// stepping. The spear clip already has the opposite foot in front.
export function driveStroke(root, by, takes, posture, speed, sword, stance) {
  const planted = (1 - ease(speed, .06, .85)) * stance;
  const base = sword ? planted : 0;
  let reach = 0, dip = .064 * base, lateral = 0, forward = 0, lift = 0, across = 0;
  let yaw = .16 * base, pitch = .046 * base;
  for (const take of takes) {
    if (!take.pointWork || take.sword !== sword || !take.k) continue;
    phase(take);
    const { t, impact, sweep, cut, finish, step, end, k, turn, load } = take;
    const swing = sweep || cut;
    const plant = ease(t, impact - (finish ? .205 : .135), impact + .028);
    const collect = ease(t, impact + .145, end - .026);
    const stride = plant - collect;
    const weight = ease(t, impact - (finish ? .214 : .139), impact + .036) *
      (1 - ease(t, impact + .068, end - .086));
    const transfer = finish ? .115 + .47 * step : swing ? .044 : sword ? .072 : .042;
    reach += k * (transfer * weight - (swing ? .038 : .017) * load);
    dip += k * ((finish ? .131 : sword ? .049 : .024) * weight + .021 * load);
    lateral += k * ((sword ? -.035 : .033) * weight + (swing || 0) * .025 * (load - turn));
    forward += k * step * stride;
    across += k * (swing || 0) * .055 * stride;
    lift += k * Math.min(.072, step * .54) * Math.sin(Math.PI * stride);
    yaw += k * (swing ? swing * (.247 * load - (sweep > 0 ? .477 : .281) * turn) : (finish ? .38 : sword ? .21 : .24) * turn - .085 * load);
    pitch += k * ((finish ? .168 : .071) * turn - .022 * load);
  }
  if (planted && (base || dip || forward)) {
    const local = (x, y, z) => new Vector3(x, y, z).multiplyScalar(planted).applyQuaternion(root.quaternion);
    const shift = local(lateral, -dip, reach);
    const lead = local(across, lift, forward + (sword ? .235 : 0));
    const rear = sword ? local(0, 0, -.133) : null;
    shiftWeight(by, shift, sword ? rear : lead, sword ? lead : rear);
  }
  if (!yaw && !pitch) return;
  posture(by.spine_01, .47 * pitch, .42 * yaw, 0);
  posture(by.spine_02, .32 * pitch, .34 * yaw, -.07 * yaw);
  posture(by.spine_03, .21 * pitch, .24 * yaw, 0);
  posture(by.neck_01, -.78 * pitch, -.76 * yaw, 0);
}
