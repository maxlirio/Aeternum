import { Vector3 } from 'three';
import { feeler } from '../player/handhold.js';
import { findLedge } from './probe.js';

const up=new Vector3(0,1,0),down=new Vector3(0,-1,0);
const closest=new Vector3(),point=new Vector3();
const vec=a=>new Vector3(...a);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

// Geometry stays in render space. No references to a town's triangles
// survive on the controller as it crosses a world-origin boundary.
export class ClimbContact {
  constructor(probe,toRender,fromRender){
    this.probe=probe;
    this.toRender=toRender;
    this.fromRender=fromRender;
    this.feel=feeler(probe,toRender,fromRender);
  }
  at(p){return vec(this.toRender(...p));}
  // A plan can propose an edge. Both hands need the same real lip.
  edge(E,n,required=true){
    const o=this.at(E),N=new Vector3(n[0],0,n[2]).normalize();
    const r=new Vector3(N.z,0,-N.x);
    const list=this.probe.meshesNear(o,1.9);
    if(!list.length)return required?null:E;
    const lip=findLedge(this.probe,o.toArray(),[N.x,N.z],0,true);
    if(!lip)return required?null:E;
    const here=vec(lip.E);
    for(const side of [-.22,0,.22]){
      const p=here.clone().addScaledVector(r,side).addScaledVector(N,-.048);
      p.y+=.12;
      const top=this.probe.ray(p,down,.22,list);
      if(!top || top.n.y<.76 || Math.abs(top.t-.12)>.065)return null;
      p.addScaledVector(N,.19);
      p.y-=.19;
      const face=this.probe.ray(p,N.clone().negate(),.24,list);
      if(!face || face.n.dot(N)<.55)return null;
    }
    return this.fromRender(...lip.E);
  }
  // A parked wing can extend well beyond the cabin footprint. Trace
  // down to actual skin, then trace back to its outside edge. Reject a
  // thin fin or a space too small to stand upright.
  hullAhead(w,pos,facing,reach){
    const n=[-Math.sin(facing),0,-Math.cos(facing)];
    const origin=this.at(pos);
    const list=this.probe.meshesNear(origin,reach+1);
    if(!list.some(tri=>tri.ship))return null;
    for(const d of [.42,.65,.9,1.12]){
      const from=origin.clone().addScaledVector(vec(n),-d);
      from.y+=reach+.01;
      const top=this.probe.ray(from,down,reach-.54,list);
      if(!top?.ship || top.n.y<.83)continue;
      const on=this.fromRender(...top.point.toArray());
      const edge=this.edge(on,n);
      if(!edge || dist(edge,pos)>reach+.25)continue;
      const x=edge[0]-.48*n[0],z=edge[2]-.48*n[2];
      const y=this.hullFloor([x,on[1],z]);
      if(y==null || Math.abs(y-on[1])>.16 || !this.stand([x,y,z]))continue;
      const q=w.resolve(x,z,y+.02);
      if(Math.hypot(x-q[0],z-q[1])<.08)return {x,z,top:y,E:edge,hull:true};
    }
    return null;
  }
  hullFloor(p){
    const q=this.at(p).addScaledVector(up,.265);
    const h=this.probe.ray(q,down,.65);
    return h?.ship && h.n.y>.73?this.fromRender(...h.point.toArray())[1]:null;
  }
  stand(p){
    const q=this.at(p);
    const list=this.probe.meshesNear(q,2);
    q.y+=.24;
    const floor=this.probe.ray(q,down,.47,list);
    if(!floor || floor.n.y<.74 || Math.abs(floor.t-.24)>.2)return false;
    return !this.probe.ray(floor.point.clone().addScaledVector(up,.07),up,1.71,list) &&
      this.clear(p,p);
  }
  // Keep hands and knees free to fold over the rim. Trace the pelvis,
  // rib cage, shoulders and head along the animated path in short steps.
  body(pos,facing,pose){
    const pelvis=pose?.pelvis?this.at(pose.pelvis):this.at(pos).addScaledVector(up,.92);
    const axis=pose?.up?vec(pose.up):up;
    const side=pose?.right?vec(pose.right):new Vector3(Math.cos(facing),0,-Math.sin(facing));
    const shoulder=pelvis.clone().addScaledVector(axis,.48);
    return [pelvis,pelvis.clone().addScaledVector(axis,.28),shoulder,
      shoulder.clone().addScaledVector(side,.178),shoulder.clone().addScaledVector(side,-.178),
      pelvis.clone().addScaledVector(axis,.705)];
  }
  sweep(a,b){
    const mid=a[0].clone().lerp(b[0],.5);
    const list=this.probe.meshesNear(mid,a[0].distanceTo(mid)+1.1);
    const radii=[.145,.15,.137,.095,.095,.117];
    for(let i=0;i<a.length;i++){
      const n=Math.max(1,Math.ceil(a[i].distanceTo(b[i])/.07)),rr=radii[i]**2;
      for(let k=1;k<=n;k++){
        point.copy(a[i]).lerp(b[i],k/n);
        for(const tri of list){
          if(tri.closestPointToPoint(point,closest).distanceToSquared(point)<rr)return false;
        }
      }
    }
    return true;
  }
  clear(a,b,facing=0){return this.sweep(this.body(a,facing),this.body(b,facing));}
  // Refine the analytic result for a turret, buttress or ship. An empty
  // hole in a rendered wall never exposes the original solid backing box.
  refine(o,d,far,guess){
    const h=this.probe.ray(this.at(o),vec(d),far);
    if(!h || dist(guess.p,this.fromRender(...h.point.toArray()))>.55)return null;
    return {...guess,t:h.t,p:this.fromRender(...h.point.toArray()),n:h.n.toArray()};
  }
}
