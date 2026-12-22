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
  const face = prop?.userData.meta?.strikeFace;
  const heavy = face && prop.userData.meta.two;
  const thickness = face?.radius ?? (face ? .032 : .06);
  const delta = new THREE.Vector3(), offset = new THREE.Vector3();
  // A closed fist leads with the knuckles. Sweep both ends of each
  // proximal phalanx so a fast jab can make contact between frames.
  const contacts = [];
  if (!tip) for (const hand of hands) {
    if (!hand) continue;
    const start = contacts.length;
    if (!prop) for (const finger of ['index', 'middle', 'ring', 'pinky']) {
      const joint = hand.getObjectByName(finger + '_01_' + hand.name.slice(-1));
      if (joint) contacts.push({ joint, radius: .026 });
      if (joint?.children[0]) contacts.push({ joint: joint.children[0], radius: .022 });
    }
    if (contacts.length === start) contacts.push({ joint: hand, radius: .092 });
  }
  const points = Array.from({ length: tip ? 8 : contacts.length }, () => new THREE.Vector3());
  const before = points.map(p => p.clone());
  let initialized = false;
  return actor => {
    if (!actor?.visible) return false;
    if (face) {
      // Sweep the head between frames so neither a trailing handle nor
      // the hand sliding down it can stop the blow prematurely.
      prop.localToWorld(line.start.set(face.x,face.y,face.z-face.span));
      prop.localToWorld(line.end.set(face.x,face.y,face.z+face.span));
      points.forEach((point,i)=>line.at(i/(points.length-1),point));
    } else if (tip) {
      hands[0].getWorldPosition(line.start);
      prop.localToWorld(line.end.fromArray(tip));
      points.forEach((point, i) => line.at(i / (points.length - 1), point));
    } else contacts.forEach(({ joint }, i) => joint.getWorldPosition(points[i]));
    let distance = Infinity, contact;
    for (const { bone, radius } of volumes(actor)) {
      bone.getWorldPosition(center);
      for (let i = 0; i < points.length; i++) {
        const p = points[i], q = before[i];
        const travel = q.distanceToSquared(p);
        // A fast head may travel most of a metre per frame. Find the first
        // entry into the target, so the displayed swing can stop there.
        if (heavy && initialized && travel > 1e-8 && travel < 4) {
          delta.subVectors(p, q);
          offset.subVectors(q, center);
          const b = offset.dot(delta), c = offset.lengthSq() - (radius + thickness) ** 2;
          const discriminant = b*b - travel*c;
          if (discriminant < 0 || (c > 0 && b >= 0)) continue;
          const fraction = Math.max(0, (-b - Math.sqrt(discriminant)) / travel);
          if (fraction > 1 || fraction >= (contact?.fraction ?? Infinity)) continue;
          nearest.copy(q).addScaledVector(delta, fraction);
          const dir = center.clone().sub(nearest).normalize();
          contact = { a: nearest.clone().addScaledVector(dir, -.18).toArray(), b: center.toArray(), fraction };
          distance = -1;
          continue;
        }
        if (!initialized || travel < 1e-8 || travel > 1.44) nearest.copy(p);
        else line.set(q, p).closestPointToPoint(center, true, nearest);
        const gap = nearest.distanceTo(center) - radius - (tip ? thickness : contacts[i].radius);
        if(gap<distance){
          distance=gap;
          const dir=center.clone().sub(nearest).normalize();
          contact={a:nearest.clone().addScaledVector(dir,-.18).toArray(),b:center.toArray()};
        }
      }
    }
    for (let i = 0; i < points.length; i++) before[i].copy(points[i]);
    initialized = true;
    return distance < 0 ? contact : false;
  };
}
