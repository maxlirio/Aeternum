import * as THREE from 'three';
import { solveLimb } from './limbik.js';

// Cache the bind-space support vertices. Positions and contact adjustments
// are still measured separately from each moving boot every frame.
const bootSamples = new WeakMap();
function supportVertices(mesh) {
  const {position,skinIndex}=mesh.geometry.attributes;
  const bones=mesh.skeleton.bones;
  const cached=bootSamples.get(position);
  if(cached && cached.skin===skinIndex && cached.names.length===bones.length &&
    cached.names.every((name,i)=>name===bones[i].name)) return cached.indices;
  const groups=new Map();
  for(let i=0;i<position.count;i++){
    const name=bones[skinIndex.getX(i)].name;
    if(!/^(foot|ball|calf)_/.test(name))continue;
    let group=groups.get(name);
    if(!group){
      group={scores:new Float64Array(27).fill(-Infinity),ids:new Uint32Array(27)};
      groups.set(name,group);
    }
    const a=position.getX(i),b=position.getY(i),c=position.getZ(i);
    let k=0;
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++,k++){
      const score=x*a+y*b+z*c;
      if(score>group.scores[k]){group.scores[k]=score;group.ids[k]=i;}
    }
  }
  const indices=[[],[]];
  for(const [name,g] of groups)indices[name.endsWith('_l')?0:1].push(...new Set(g.ids));
  bootSamples.set(position,{skin:skinIndex,names:bones.map(b=>b.name),indices});
  return indices;
}

export function bootContact(actor, field = false) {
  const back = [], hips = actor.getObjectByName('pelvis');
  const legs = ['l', 'r'].map(side => ({
    thigh: actor.getObjectByName('thigh_' + side), calf: actor.getObjectByName('calf_' + side),
    foot: actor.getObjectByName('foot_' + side), samples: []
  }));
  const arms = ['l', 'r'].map(side => ['upperarm_', 'lowerarm_', 'hand_'].map(name => actor.getObjectByName(name + side)));
  const point = new THREE.Vector3(), rotation = new THREE.Quaternion(), parent = new THREE.Quaternion(), pole = new THREE.Vector3();
  const direction = new THREE.Vector3(), bend = new THREE.Vector3(), forward = new THREE.Vector3();
  const up=new THREE.Vector3(0,1,0),normal=new THREE.Vector3(),tilt=new THREE.Quaternion();
  actor.traverse(mesh => {
    if (!field && mesh.isSkinnedMesh && (mesh.userData.kit || /^(Pack|Lifepack|Jetpack)/.test(mesh.name))) {
      const position = mesh.geometry.attributes.position;
      const cells = new Set();
      for (let index = 0; index < position.count; index++) {
        const cell = point.fromBufferAttribute(position, index).multiplyScalar(35).round().toArray().join(',');
        if (cells.has(cell)) continue;
        cells.add(cell);
        back.push({ mesh, index });
      }
    }
    if (!mesh.isSkinnedMesh || !/(^|[+])(Boot|Sneaker)/.test(mesh.name)) return;
    if(field){
      supportVertices(mesh).forEach((indices,i)=>{
        for(const index of indices)legs[i].samples.push({mesh,index});
      });
      return;
    }
    const { position, skinIndex } = mesh.geometry.attributes;
    const cells = new Set();
    for (let index = 0; index < position.count; index++) {
      const bone = mesh.skeleton.bones[skinIndex.getX(index)];
      if (!/^(foot|ball)_/.test(bone.name)) continue;
      const cell = point.fromBufferAttribute(position, index).multiplyScalar(45).round().toArray().join(',');
      if (cells.has(cell)) continue;
      cells.add(cell);
      legs[bone.name.endsWith('_l') ? 0 : 1].samples.push({ mesh, index });
    }
  });
  return (rest, level = 0, drop = 0.096, lower = 0, terrain = null, running = 0) => {
    if (!terrain) actor.position.y = level - drop * rest - lower;
    actor.updateMatrixWorld(true);
    if (!terrain && back.length && hips.getWorldPosition(point).y - level < 0.65) {
      let depth = 0;
      for (const { mesh, index } of back) {
        mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld);
        depth = Math.max(depth, level + 0.002 - point.y);
      }
      if (depth > 0) {
        actor.position.y += depth;
        rest = Math.max(rest, THREE.MathUtils.smoothstep(depth, 0.008, 0.16));
        actor.updateMatrixWorld(true);
      }
    }
    if (rest > 0) for (const [upper, lower, hand] of arms) {
      hand.getWorldPosition(point);
      point.y += (level + 0.09 - point.y) * rest;
      solveLimb(upper, lower, hand, point, lower.getWorldPosition(pole));
    }
    let lift=0;
    for (const { thigh, calf, foot, samples } of legs) {
      let surface=level,x=0,z=0,gx=0,gz=0;
      if (terrain) {
        foot.getWorldPosition(point);
        x=point.x;z=point.z;
        const height=(dx,dz)=>{
          const h=terrain.floor(x+dx,level+.22,z+dz);
          // Stairs, upper floors and paved roads may sit above the terrain mesh.
          return Number.isFinite(h)&&Math.abs(h-level)<.27?h:level;
        };
        const ground=height(0,0);
        if(field){
          const west=height(-.13,0),east=height(.13,0),north=height(0,-.13),south=height(0,.13);
          gx=THREE.MathUtils.clamp((east-west)/.26,-.55,.55);
          gz=THREE.MathUtils.clamp((south-north)/.26,-.55,.55);
          surface=Math.max(ground,west+.13*gx,east-.13*gx,north+.13*gz,south-.13*gz)+.043;
          if(Math.abs(gx)+Math.abs(gz)>.008 && point.y-ground<.21){
            // Bank the ankle with the support plane. Retain the animation's toe roll.
            tilt.setFromUnitVectors(up,normal.set(-gx,1,-gz).normalize());
            foot.getWorldQuaternion(rotation).premultiply(tilt);
            foot.quaternion.copy(calf.getWorldQuaternion(parent).invert()).multiply(rotation);
            foot.updateMatrixWorld(true);
          }
        }else surface=ground+.042;
      }
      const support=p=>surface+gx*(p.x-x)+gz*(p.z-z);
      let floor = Infinity;
      for (const { mesh, index } of samples) {
        mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld);
        floor = Math.min(floor, point.y - support(point));
      }
      if (!samples.length || (floor >= 0.055 && !rest)) continue;
      foot.getWorldQuaternion(rotation);
      foot.getWorldPosition(point);
      // A passing boot must clear the surface, but pulling a swinging
      // ankle down onto it can lock the knee for a frame before contact.
      if (floor > 0 && running) floor *= 1 - running;
      point.y -= floor * (1 - (1 - rest) * THREE.MathUtils.smoothstep(floor, 0.012, 0.055));
      calf.getWorldPosition(pole);
      if (field) {
        // A nearly straight recorded leg gives no stable knee plane.
        // Project the character's forward direction onto the thigh/ankle
        // plane before lifting the foot. Keep the authored bend otherwise.
        thigh.getWorldPosition(direction);
        foot.getWorldPosition(bend).sub(direction).normalize();
        normal.copy(pole).sub(direction).projectOnPlane(bend);
        const guide = 1 - THREE.MathUtils.smoothstep(normal.length(), .035, .125);
        if (guide > 0) {
          forward.set(0, 0, 1).transformDirection(actor.matrixWorld).projectOnPlane(bend);
          pole.lerp(direction.addScaledVector(forward, .17), guide);
        }
      }
      solveLimb(thigh, calf, foot, point, pole);
      foot.quaternion.copy(calf.getWorldQuaternion(parent).invert()).multiply(rotation);
      foot.updateMatrixWorld(true);
      // A fully straight knee cannot absorb a further correction. Move the
      // root only by the residual left after solving each leg independently.
      if(field)for(const {mesh,index} of samples){
        mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld);
        lift=Math.max(lift,support(point)-point.y);
      }
    }
    if(lift>0){actor.position.y+=lift;actor.updateMatrixWorld(true);}
  };
}
