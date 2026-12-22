// Short attacks keep the current stance or stride. The hips and shoulders
// start moving before the hands, then absorb the load on the way back.
import { MathUtils, Vector3 } from 'three';
import { shiftWeight } from './knife-pose.js';

const ease = MathUtils.smoothstep;
export function startStroke(move, weapon, root, notify) {
  const target = notify?.model?.();
  const chest = target?.getObjectByName('spine_03');
  // Commit to one line. A sidestep after the wind-up must still work.
  const aim = chest && root.worldToLocal(chest.getWorldPosition(new Vector3()));
  const sword = move.id === 'sword_point';
  const range = sword ? 1.15 : 1.43;
  return {
    ...move, pointWork: true, pierce: !move.sweep && weapon.adv !== 'q_staff',
    t: 0, from: 0, rate: 1, upper: true, k: 0, w: 0,
    aim: new Vector3(
      MathUtils.clamp(aim?.x ?? 0, -.25, .25),
      MathUtils.clamp(aim?.y ?? 1.23, .91, 1.48),
      MathUtils.clamp(aim?.z ?? range, .82, move.finish ? 1.93 : range + .2)
    ),
  };
}

export function driveStroke(root, by, take, posture, speed) {
  const { t, impact, sweep, finish, end } = take;
  const sword = take.id === 'sword_point';
  const fade = take.k;
  const release = impact - (finish ? .23 : .17);
  const load = ease(t, 0, release) * (1 - ease(t, release, impact));
  const recover = ease(t, impact + (sweep ? .06 : .23), end - .03);
  const turn = ease(t, release - .067, impact) * (1 - recover);
  const drive = ease(t, release, impact) * (1 - ease(t, impact + .052, impact + .222));
  const gather = ease(t, 0, release) * (1 - drive) * (1 - recover);
  const reach = (finish ? .235 : sword ? .106 : .068) * drive - (sword ? .158 : .099) * gather;
  const dip = (finish ? .14 : .06) * drive + .067 * gather;
  const planted = 1 - ease(speed, .08, .78);
  if (planted) {
    const offset = new Vector3(-.035 * load, -dip, reach).multiplyScalar(fade * planted);
    shiftWeight(by, offset.applyQuaternion(root.quaternion));
  }
  const yaw = (sweep ? sweep * (.29 * load - .49 * turn) : (sword ? -.076 : -.24) * load + (sword ? .08 : .39) * turn) * fade;
  const pitch = ((finish ? .25 : .11) * turn - .045 * load) * fade;
  posture(by.spine_01, .47 * pitch, .42 * yaw, 0);
  posture(by.spine_02, .32 * pitch, .34 * yaw, -.07 * yaw);
  posture(by.spine_03, .21 * pitch, .24 * yaw, 0);
  posture(by.neck_01, -.75 * pitch, -.72 * yaw, 0);

  take.gather = gather;
  take.load = load;
  take.drive = drive;
  take.ready = ease(t, 0, release) * (1 - recover);
  if (sweep) {
    // On contact the hands check the swing, then rebound a little.
    const stop = take.struckAt;
    const arc = ease(stop ?? t, release, impact + .115);
    take.arc = stop == null ? arc : arc - .075 * ease(t - stop, .015, .15);
  }
}
