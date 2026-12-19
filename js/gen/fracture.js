// World damage is stored in building coordinates. All cuts are in metres.
// A wall and the two faces of its lining share a single fracture contour.
import { hashStr } from '../core/hash.js';

const sq = x => x*x;
const gap = (a,x,b) => Math.max(0,a-x,x-b);
const cache = new WeakMap();
const reinforced = w => w.side === 'core' || w.side === 'divider';
const axisOf = w => w.z0 === w.z1 ? 0 : 2;
const transverse = w => axisOf(w) ? w.x0 : w.z0;
const limits = w => axisOf(w) ? [w.z0,w.z1] : [w.x0,w.x1];

// A directional charge acts on the face it sticks to, not the floor
// behind it or a parallel wall in another room.
export function impactAt(plan, p, radius, directed = false) {
  if (!(radius > 0) || !p.every(Number.isFinite)) return null;
  let nearest = Infinity, face = -1;
  for (let i=0;i<plan.walls.length;i++) {
    const w = plan.walls[i];
    if (reinforced(w) || directed && !w.exterior) continue;
    const [a,b] = limits(w), axis = axisOf(w);
    const d = Math.hypot(gap(a,p[axis],b),gap(w.y0,p[1],w.y1),
      Math.max(0, Math.abs(transverse(w)-p[2-axis])-w.t/2));
    if (d < nearest) { nearest = d; face = i; }
  }
  if (directed && nearest > .26) return null;
  if (!directed && nearest >= radius && !plan.slabs.some(s => s.k &&
    Math.hypot(gap(0,p[0],plan.w),gap(0,p[2],plan.d),s.y-p[1]) < radius*.76)) return null;
  return [...p.map(x=>Math.round(x*100)/100), Math.round(Math.min(radius,24)*100)/100, directed ? face : -1];
}

// Re-hitting the empty centre of an existing opening cannot detach
// more material. Compare conservative bounds including the rough edges.
export function alreadyOpen(plan,scars,hit) {
  const [x,y,z,r,face]=hit;
  if (scars.some(a=>a[4]===face && Math.hypot(a[0]-x,a[1]-y,a[2]-z)+r<=a[3]+.025)) return true;
  if (face<0 || !scars.length) return false;
  const wall=plan.walls[face], u=hit[axisOf(wall)];
  return fractureOf(plan,scars).walls.get(wall)?.some(c=>{
    const centre=Math.hypot(u-c.u,(y-c.v)/c.aspect);
    const extent=r*.735+Math.min(.62,r*.735*.235);
    return centre+extent*Math.max(1,1.07/c.aspect)<c.r-c.rough;
  }) ?? false;
}

// This field is also sampled by collision, the grapple and line of sight.
// The angular frequencies give broad fractures and finer edge damage.
// Their phase is anchored to the original hit, including after a reload.
export function edge(c, u, v) {
  const x = u-c.u, y = (v-c.v)/c.aspect, r = Math.hypot(x,y);
  if (Math.abs(r-c.r)>c.rough) return r-c.r;
  const t = Math.atan2(y,x), s = c.phase;
  return r-c.r + c.rough*(.38*Math.sin(5*t+s)+.26*Math.sin(9*t-2*s)
    +.21*Math.sin(17*t+3*s)+.15*Math.sin(37*t-s));
}
export function distance(cuts,u,v) {
  let d = Infinity;
  for (const c of cuts) d = Math.min(d,edge(c,u,v));
  return d;
}
export function overlaps(cuts,a,b,y0,y1) {
  return cuts?.some(c => Math.hypot(gap(a,c.u,b),gap(y0,c.v,y1)/c.aspect) < c.r+c.rough*.65);
}

// Keep a load path through the stairwell. Choose continuous perimeter
// posts where the original architect left solid piers between openings.
function framing(plan, byWall, floors) {
  const boxes = [];
  const sides = new Set();
  for (const [w] of byWall) if (w.exterior) sides.add(w.side);
  if (floors.size) for (const w of plan.walls) if (w.exterior) sides.add(w.side);
  for (const side of sides) {
    const rows = plan.walls.filter(w=>w.side===side);
    const w = rows[0], z = transverse(w), along = axisOf(w)===0, [a,b] = limits(w);
    const box = (l,r,y,h,t,kind) => boxes.push(along ? [l,z-t,r,z+t,y,h,-1,kind] : [z-t,l,z+t,r,y,h,-1,kind]);
    const n = Math.max(1,Math.ceil((b-a)/5.7));
    const piers = [a+.16,b-.16];
    for (let j=1;j<n;j++) {
      const mid = a+(b-a)*(j-.16)/n;
      for (let k=0;k<26;k++) {
        const u = mid+(k%2 ? 1:-1)*Math.ceil(k/2)*.12;
        if (u<a+.6 || u>b-.6 || rows.some(w=>w.openings.some(o=>u>o.a-.17 && u<o.b+.17))) continue;
        piers.push(u);
        break;
      }
    }
    for (const u of piers) box(u-.127,u+.127,0,plan.F*plan.H,.104,'post');
    for (const w of rows) if (byWall.has(w) || floors.has(w.k+1))
      box(a,b,w.y1-.29,w.y1-.018,.122,'lintel');
  }
  // The slab can tear between spans. The primary beams remain attached
  // to the wall frame and the stair core, even under a large direct hit.
  for (const [k] of floors) {
    const y = k*plan.H, end = plan.core?.xc ?? plan.w-.16;
    for (let j=1,n=Math.ceil(plan.d/4.8);j<n;j++) {
      const z = plan.d*j/n;
      boxes.push([.14,z-.12,end,z+.12,y-.33,y,-1,'beam']);
    }
    if (plan.core) boxes.push([end-.13,.15,end+.13,plan.d-.15,y-.32,y,-1,'beam']);
  }
  return boxes;
}

export function fractureOf(plan, scars, early=false) {
  const old = cache.get(plan);
  if (old?.scars===scars && old.early===early) return old;
  const walls = new Map(), floors = new Map(), faces = [], brokenDoors = new Set();
  for (let id=0;id<scars.length;id++) {
    const hit = scars[id], [x,y,z,r,face] = hit;
    const opening = early && id===scars.length-1;
    const phase = hashStr(1751,plan.key+'|'+hit.join('/'))/4294967296*6.283;
    const make = (u,v,radius,aspect) => ({u,v,r:radius,aspect,phase,id,rough:Math.min(.62,radius*.235)});
    for (let i=0;i<plan.walls.length;i++) {
      const w = plan.walls[i];
      if (opening && w.k!==Math.min(plan.F-1,Math.max(0,Math.floor(y/plan.H)))) continue;
      if (reinforced(w) || face>=0 && face!==i) continue;
      const axis = axisOf(w), u = hit[axis], v = hit[2-axis], d = Math.max(0,Math.abs(v-transverse(w))-w.t/2);
      const [a,b] = limits(w);
      if (d>=r) continue;
      const radius = face>=0 ? r*.735 : Math.sqrt(r*r-d*d)*(w.exterior ? .95 : 1.08);
      const cut = make(u,y,radius,face>=0 ? 1.07 : .91);
      if (!overlaps([cut],a,b,w.y0,w.y1)) continue;
      if (!walls.has(w)) walls.set(w,[]);
      walls.get(w).push(cut);
      faces.push({w,cut,axis,cc:transverse(w),a,b});
      for (const o of w.openings) if (o.kind==='door' && overlaps([cut],o.a,o.b,w.y0+o.y0,w.y0+o.y1)) brokenDoors.add(o.door);
    }
    if (face>=0 || opening) continue;
    for (const sl of plan.slabs) {
      if (!sl.k) continue;
      const d = Math.abs(y-sl.y);
      if (d>=r*.76) continue;
      const cut = make(x,z,Math.sqrt(sq(r*.76)-sq(d))*.84,1);
      if (cut.r<.12 || !overlaps([cut],0,plan.core?.xc??plan.w,0,plan.d)) continue;
      if (!floors.has(sl.k)) floors.set(sl.k,[]);
      floors.get(sl.k).push(cut);
    }
  }
  const frame = framing(plan,walls,floors);
  const floorEdge = (k,x,z) => {
    const cuts = floors.get(k);
    if (!cuts) return Infinity;
    let value = distance(cuts,x,z);
    if (plan.core) value = Math.max(value,x-plan.core.xc);
    return value;
  };
  const floorOpen = (k,x,z) => floorEdge(k,x,z)<0 && !frame.some(b=>b[7]==='beam' &&
    Math.abs(b[5]-k*plan.H)<.01 && x>=b[0] && z>=b[1] && x<=b[2] && z<=b[3]);
  const lostProp = p => {
    const x=(p.x0+p.x1)/2, z=(p.z0+p.z1)/2;
    if (floorOpen(Math.round(p.y/plan.H),x,z)) return true;
    return faces.some(({axis,cut,cc})=>Math.abs((axis ? x:z)-cc)<.96 &&
      overlaps([cut],axis?p.z0:p.x0,axis?p.z1:p.x1,p.y,p.y+p.h));
  };
  const result = {scars,early,walls,floors,faces,frame,floorOpen,floorEdge,brokenDoors,lostProp,roof:floors.has(plan.F)};
  cache.set(plan,result);
  return result;
}

// The capsule has to fit the whole opening. Point and shot tests use
// the same boundary without stepping over a low sill.
export function throughCut(box,x,z,y,r=0,top=y) {
  const w = box[8];
  if (!w) return false;
  const u = w.axis ? z:x;
  const lo = Math.max(y,box[4]), hi = Math.min(top,box[5]);
  for (let i=0,n=Math.ceil(Math.max(0,hi-lo)/.16);i<=n;i++) {
    const v = n ? lo+(hi-lo)*i/n : lo;
    if (distance(w.cuts,u,v)>-.025 || r && (distance(w.cuts,u-r,v)>0 || distance(w.cuts,u+r,v)>0)) return false;
  }
  return true;
}

// An exposed leaf can hang briefly from the storey above. Find the
// widest strip of remaining masonry with no slab or wall at its foot.
// Check the actual support under each sample, including adjacent hits.
export function looseSpan(plan,F,id) {
  let best = 1.18, next = null;
  for (const [k,cuts] of F.floors) {
    if (k>=plan.F || !cuts.some(c=>c.id===id)) continue;
    for (const [i,w] of plan.walls.entries()) {
      if (w.k!==k || reinforced(w)) continue;
      const [a,b]=limits(w), axis=axisOf(w), cc=transverse(w);
      const under=plan.walls.filter(p=>p.k===k-1 && axisOf(p)===axis && Math.abs(transverse(p)-cc)<.17);
      const at=(u,y)=>axis?[cc,y,u]:[u,y,cc];
      const present=(p,u,y)=>distance(F.walls.get(p)||[],u,y)>=0 &&
        !p.openings.some(o=>u>o.a && u<o.b && y>p.y0+o.y0 && y<p.y0+o.y1);
      let run=0;
      for (let u=a+.1;u<b;u+=.2) {
        const [x,,z]=at(u,0);
        if (!F.floorOpen(k,x,z) || !cuts.some(c=>c.id===id && edge(c,x,z)<0) ||
            under.some(p=>u>=limits(p)[0] && u<=limits(p)[1] && present(p,u,w.y0-.36)) ||
            F.frame.some(p=>p[7]==='post' && x>=p[0] && x<=p[2] && z>=p[1] && z<=p[3])) { run=0; continue; }
        run+=.2;
        const mid=u-(run-.2)/2, y=w.y0+plan.H*.55;
        if (run>best && (present(w,mid,y) || present(w,mid,w.y1-.54) || present(w,mid,w.y0+.4))) {
          best=run;
          next=[...at(mid,y),Math.min(3.55,.74*run+.34),i].map(v=>+v.toFixed(2));
        }
      }
    }
  }
  return next;
}

// Upgrade old section saves once, when struck again. Use the surviving
// impact footprint and leave the reinforced spine in place.
export function oldScars(S,gone) {
  const hits=[];
  for (const i of gone) {
    const n=S.nodes[i];
    if (!n?.solid || !n.wall && n.lvl>S.F) continue;
    const [x,y,z,u,v,w]=n.box, r=Math.hypot(u-x,v-y,w-z);
    hits.push([(x+u)/2,(y+v)/2,(z+w)/2,r*(n.wall?.wl ? .74:.84),n.wall?.wi??-1]);
  }
  return hits;
}
