// The simulation owns every soldier. Only the closest and most visible
// soldiers need the full skinned body and individual weapon solver.
export function fieldDetail(men, eye, slots) {
  const selected = new Map();
  const candidates = [];
  const sin = Math.sin(eye.yaw), cos = Math.cos(eye.yaw);
  for (const m of men) {
    if (!m.weapon) continue;
    const x = m.pos[0]-eye.pos[0], y = m.pos[1]-eye.pos[1], z = m.pos[2]-eye.pos[2];
    const distance = Math.hypot(x,y,z);
    const along = x*sin+z*cos;
    const zoom = eye.scoped && along > 0 && Math.abs(x*cos-z*sin) < .12*along+1 && distance < 155;
    const slot = slots.get(m.id);
    // Never evict a nearby body during a takedown or a fall.
    if (distance < 7 || (slot && distance < 12 && (m.pending || (!m.hp && m.dead < 2)))) {
      selected.set(m.id, distance);
      continue;
    }
    if (!zoom && (distance > (slot ? 36 : 29) || (along < -5 && distance > 11))) continue;
    const score = distance*(zoom ? .06 : 1) - (slot ? 4 : 0) + (!m.hp && m.dead>2 ? 5 : 0);
    candidates.push({ id:m.id, score, distance:zoom ? 0 : distance });
  }
  candidates.sort((a,b)=>a.score-b.score);
  for (const c of candidates) {
    if (selected.size >= 7) break;
    selected.set(c.id,c.distance);
  }
  return selected;
}

// Several pieces of a suit often bind to exactly the same list of bones.
// Share a single palette within that body, never between two animated people.
export function shareSkeletons(actor) {
  const palettes = [];
  actor.traverse(mesh=>{
    if (!mesh.isSkinnedMesh) return;
    const s = mesh.skeleton;
    const match = palettes.find(other=>other.bones.length === s.bones.length &&
      s.bones.every((b,i)=>b===other.bones[i] && s.boneInverses[i].equals(other.boneInverses[i])));
    if (match) mesh.skeleton = match;
    else palettes.push(s);
  });
  return palettes;
}

// Blend the last two physical poses on the render side only. Never move
// collision targets or drag a dead, climbing or newly spawned body.
export class FieldMotion {
  previous = new WeakMap();
  capture(men) {
    for (const m of men) {
      let p = this.previous.get(m);
      if (!p) {
        p = {last:[0,0,0], pos:[0,0,0]};
        this.previous.set(m,p);
      }
      for (let i=0;i<3;i++) p.last[i] = m.pos[i];
      p.angle = m.facing;
    }
  }
  sample(m,alpha) {
    const p = this.previous.get(m);
    if (!p || !m.hp || m.climb || !(alpha<1)) return m;
    for (let i=0;i<3;i++) {
      const delta = m.pos[i]-p.last[i];
      if (Math.abs(delta)>.6) return m;
      p.pos[i] = p.last[i]+delta*alpha;
    }
    const turn = m.facing-p.angle;
    p.facing = p.angle+alpha*Math.atan2(Math.sin(turn),Math.cos(turn));
    return p;
  }
}
