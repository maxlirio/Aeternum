// Keep nearby interactions intact and spend the remaining slots on the
// people actually under the sight, including bodies on the ground.
export function fieldDetail(men, eye, slots, scopeScore, issued) {
  const selected = new Map(), targets = [], nearby = [];
  const sin = Math.sin(eye.yaw), cos = Math.cos(eye.yaw);
  for (const m of men) {
    if (!m.weapon && !issued?.[m.side]) continue;
    const x = m.pos[0]-eye.pos[0], y = m.pos[1]-eye.pos[1], z = m.pos[2]-eye.pos[2];
    const distance = Math.hypot(x,y,z);
    const along = x*sin+z*cos;
    const slot = slots.get(m.id);
    if (distance < 7 || (slot && distance < 12 && (m.pending || (!m.hp && m.dead < 2)))) {
      selected.set(m.id, distance);
      continue;
    }
    if (eye.scoped) {
      // Camera-less previews supply only a heading.
      const offset = scopeScore ? scopeScore(m, !!slot)
        : along > 0 ? Math.abs(x*cos-z*sin) / (.12*along+1) : Infinity;
      if (offset <= 1) {
        targets.push({ id:m.id, score:offset - (slot ? .06 : 0), distance });
        continue;
      }
    }
    if (distance > (slot ? 36 : 29) || (along < -5 && distance > 11)) continue;
    const score = distance - (slot ? 4 : 0) + (!m.hp && m.dead>2 ? 5 : 0);
    nearby.push({ id:m.id, score, distance });
  }
  // Load the reticle first. Even a crowd of nearby allies must leave
  // space for the target. Allow three extra models inside a busy sight.
  // Full pose cadence is reserved for the three nearest the crosshair.
  const wanted = new Map();
  targets.sort((a,b)=>a.score-b.score || a.distance-b.distance);
  const capacity = Math.max(3, 10-selected.size);
  for (const t of targets) {
    if (wanted.size >= capacity) break;
    wanted.set(t.id, wanted.size < 3 ? 0 : Math.min(t.distance, 15));
  }
  for (const [id, distance] of selected) wanted.set(id, distance);
  nearby.sort((a,b)=>a.score-b.score);
  for (const c of nearby) {
    if (wanted.size >= 7) break;
    wanted.set(c.id,c.distance);
  }
  return wanted;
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
