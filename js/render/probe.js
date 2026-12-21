// Only collect triangles around the climber. Large merged town meshes are
// indexed in contiguous runs, so a district or a kilometre-long hull never
// needs a cell for every square metre. Geometry is shared by all instances.
import * as THREE from 'three';
const chunks=new WeakMap();
const point=new THREE.Vector3(), bounds=new THREE.Box3(), inv=new THREE.Matrix4();
const instance=new THREE.Matrix4(), transform=new THREE.Matrix4();
const box=new THREE.Box3(), ray=new THREE.Ray(), normal=new THREE.Vector3();
function runs(g){
  const p=g.attributes.position,i=g.index;
  const prior=chunks.get(g);
  if(prior && prior.p===p && prior.i===i && prior.v===p.version && prior.iv===i?.version)return prior.blocks;
  const count=i?.count??p.count,blocks=[];
  for(let start=0;start<count;start+=384){
    const end=Math.min(start+384,count),b=new THREE.Box3();
    for(let j=start;j<end;j++)b.expandByPoint(point.fromBufferAttribute(p,i?i.getX(j):j));
    blocks.push({start,end,b});
  }
  chunks.set(g,{p,i,v:p.version,iv:i?.version,blocks});
  return blocks;
}

function collect(m,matrix,out){
  const g=m.geometry,p=g.attributes.position,i=g.index;
  inv.copy(matrix).invert();
  const local=box.copy(bounds).applyMatrix4(inv);
  if(!g.boundingBox)g.computeBoundingBox();
  if(!g.boundingBox.intersectsBox(local))return;
  const read=(a,k)=>a.fromBufferAttribute(p,i?i.getX(k):k);
  let tri=new THREE.Triangle();
  for(const {start,end,b} of runs(g)){
    if(!local.intersectsBox(b))continue;
    const first=Math.max(start,g.drawRange.start),last=Math.min(end,g.drawRange.start+g.drawRange.count);
    for(let j=first;j+2<last;j+=3){
      read(tri.a,j);read(tri.b,j+1);read(tri.c,j+2);
      if(!local.intersectsTriangle(tri))continue;
      tri.a.applyMatrix4(matrix);tri.b.applyMatrix4(matrix);tri.c.applyMatrix4(matrix);
      tri.ship=!!m.userData.climbable;
      out.push(tri);
      tri=new THREE.Triangle();
    }
  }
}

export class SurfaceProbe {
  constructor(roots){ this.roots=roots; }
  invalidate(){this.patch=null;}
  meshesNear(o,far){
    const old=this.patch,now=performance.now();
    if(old && now-old.at<115 && o.distanceTo(old.c)+far<old.r)return old.list;
    const r=far+.95,list=[];
    bounds.min.copy(o).addScalar(-r);
    bounds.max.copy(o).addScalar(r);
    const seen=new Set();
    for(const root of this.roots()){
      if(!root)continue;
      root.updateWorldMatrix(true,false);
      root.traverseVisible(m=>{
        if(!m.isMesh || m.isSkinnedMesh || !m.geometry?.attributes?.position || m.material?.visible===false ||
          m.material?.opacity===0 || m.userData.noClimb || seen.has(m))return;
        seen.add(m);
        m.updateWorldMatrix(true,false);
        if(!m.isInstancedMesh){collect(m,m.matrixWorld,list);return;}
        for(let j=0;j<m.count;j++){
          if(m.userData.climbable && !m.userData.climbable[j])continue;
          m.getMatrixAt(j,instance);
          transform.multiplyMatrices(m.matrixWorld,instance);
          if(transform.determinant()!==0)collect(m,transform,list);
        }
      });
    }
    this.patch={at:now,c:o.clone(),r,list};
    return list;
  }
  ray(o,d,far,list=null){
    let best=null;
    ray.set(o,d);
    for(const tri of list||this.meshesNear(o,far)){
      if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,point))continue;
      const t=point.distanceTo(o);
      if(t>far || (best && t>=best.t))continue;
      tri.getNormal(normal);
      if(normal.dot(d)>0)normal.negate();
      best={t,n:normal.clone(),point:point.clone(),ship:tri.ship};
    }
    return best;
  }
}

// A ledge near `p` (render space) on a wall whose outward normal is `n` (horizontal, unit), the hold's own guess at
// where it is. Looks from y−0.3 to y+0.35. → { E: the lip's edge [x,y,z], d: how far its top runs back to the wall (or
// further), th: the height of its front face, top: true when nothing rises behind it (a roof's edge) } or null.
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DOWN = V(0, -1, 0);
export function findLedge(probe0, p, n, wallAt = 0, inset = false) {
  const N = V(n[0], 0, n[1]).normalize(), P0 = V(...p), list = probe0.meshesNear(P0, 1.5), probe = { ray: (o, d, f) => probe0.ray(o, d, f, list) };
  // the wall's plane: what a level ray toward it meets a hand's height above the guess and a little below it
  const at = (o, y) => P0.clone().addScaledVector(N, o).setY(y);
  // tops: straight down onto whatever stands out from the wall, a few distances out
  const outs = [0.015, 0.035, 0.06, 0.09, 0.12, 0.16, 0.22,.31,.42,.56], tops = [];
  if(inset)outs.unshift(-.54,-.4,-.28,-.18,-.09,-.04,-.01);
  for (const o of outs) { const h = probe.ray(at(wallAt + o, p[1] + 0.35), DOWN, 0.7); tops.push(h && h.n.y > 0.7 ? p[1] + 0.35 - h.t : null); }
  // the ledge: the highest top near the guess, standing proud of the wall below it
  let best = null; for (let i = 0; i < outs.length; i++) { const y = tops[i]; if (y == null || y < p[1] - 0.3) continue; if (!best || y > best.y + 0.01) best = { y, i }; }
  if (!best) return null;
  const y = best.y; let iOut = best.i; while (iOut + 1 < outs.length && tops[iOut + 1] != null && Math.abs(tops[iOut + 1] - y) < 0.012) iOut++;
  if(iOut===outs.length-1)return null; // Continuous flats have no exposed lip.
  // the lip's edge, to a few millimetres: between the last distance on the top and the next one off it
  let lo = outs[iOut], hi = outs[iOut + 1] ?? outs[iOut] + 0.08;
  for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2, h = probe.ray(at(wallAt + m, y + 0.1), DOWN, 0.12); if (h && Math.abs(y + 0.1 - h.t - y) < 0.012) lo = m; else hi = m; }
  const lipO = wallAt + lo;
  // what's behind: a level ray toward the wall just above the top (nothing → a roof's edge, or a parapet's)
  const back = probe.ray(at(lipO + 0.3, y + 0.06), N.clone().negate(), 1.2), d = back ? Math.max(0.02, back.t - 0.3) : 10;
  // the front face: level rays at falling heights until they pass under the lip (where the wall below is further in)
  let th = 0.4; for (const dy of [0.02, 0.05, 0.09, 0.14, 0.2, 0.28, 0.38]) { const h = probe.ray(at(lipO + 0.25, y - dy), N.clone().negate(), 0.6); if (!h || h.t > 0.25 + 0.025) { th = dy; break; } }
  const E = at(lipO, y);
  return { E: E.toArray(), d, th, top: !back || d > 0.5, lipO };
}
