import * as THREE from 'three';

const samples = new WeakMap();
function volumes(actor) {
  if (!samples.has(actor)) {
    const nodes = [
      ['pelvis', 0.198], ['spine_01', 0.188], ['spine_03', 0.202], ['head', 0.149],
      ['upperarm_l', 0.118], ['upperarm_r', 0.118], ['lowerarm_l', 0.099], ['lowerarm_r', 0.099],
      ['hand_l', 0.082], ['hand_r', 0.082], ['thigh_l', 0.132], ['thigh_r', 0.132]
    ];
    samples.set(actor, nodes.map(([name, radius]) => ({ bone: actor.getObjectByName(name), radius })).filter(v => v.bone));
  }
  return samples.get(actor);
}

export function poseContact(prop, hands) {
  const line = new THREE.Line3(), center = new THREE.Vector3(), nearest = new THREE.Vector3();
  const tip = prop?.userData.meta?.tip;
  const points = Array.from({ length: tip ? 8 : hands.length }, () => new THREE.Vector3());
  const before = points.map(p => p.clone());
  let initialized = false;
  return actor => {
    if (!actor?.visible) return false;
    if (tip) {
      hands[0].getWorldPosition(line.start);
      prop.localToWorld(line.end.fromArray(tip));
      points.forEach((point, i) => line.at(i / (points.length - 1), point));
    } else hands.forEach((hand, i) => hand.getWorldPosition(points[i]));
    let distance = Infinity, contact;
    for (const { bone, radius } of volumes(actor)) {
      bone.getWorldPosition(center);
      for (let i = 0; i < points.length; i++) {
        const p = points[i], q = before[i];
        const travel = q.distanceToSquared(p);
        if (!initialized || travel < 1e-8 || travel > 1.44) nearest.copy(p);
        else line.set(q, p).closestPointToPoint(center, true, nearest);
        const gap=nearest.distanceTo(center)-radius;
        if(gap<distance){
          distance=gap;
          const dir=center.clone().sub(nearest).normalize();
          contact={a:nearest.clone().addScaledVector(dir,-.18).toArray(),b:center.toArray()};
        }
      }
    }
    for (let i = 0; i < points.length; i++) before[i].copy(points[i]);
    initialized = true;
    return distance < (tip ? 0.06 : 0.092) ? contact : false;
  };
}
