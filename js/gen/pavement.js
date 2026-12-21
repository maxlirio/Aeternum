// The same local, rotated rectangles used by buildStreets. A shell can dig
// out the soil underneath an intact road, but the road still supports traffic.
import { streetFrame } from './street-frame.js';

export const SIDEWALK = 2.5, PAVER_HEIGHT = .05;
export const asphaltHeight = r => r.arterial ? .034 : .03;
const grids = new WeakMap(), CELL = 24;
const key = (i,j) => i*65536+j;

function indexTown(s) {
  const grid = new Map(), junctions = new Map();
  function add(x,z,u,v,lo,hi,w,h,inside=0) {
    const r = {x,z,u,v,lo,hi,w,h,inside};
    const a=x+lo*u, b=x+hi*u, c=z+lo*v, d=z+hi*v;
    for (let i=Math.floor((Math.min(a,b)-w)/CELL); i<=Math.floor((Math.max(a,b)+w)/CELL); i++)
      for (let j=Math.floor((Math.min(c,d)-w)/CELL); j<=Math.floor((Math.max(c,d)+w)/CELL); j++) {
        const k=key(i,j);
        if (!grid.has(k)) grid.set(k,[]);
        grid.get(k).push(r);
      }
  }
  for (const r of s.roads) for (const n of [r.na,r.nb]) {
    if (!junctions.has(n)) junctions.set(n,[]);
    junctions.get(n).push(r);
  }
  for (const r of s.roads) {
    const {u,v,length}=streetFrame(r), w=r.w/2;
    const stop=n=>Math.max(0,...junctions.get(n).filter(o=>s.lanes ? o.line!==r.line :
      (o.a[1]===o.b[1])!==(r.skew || r.a[1]===r.b[1])).map(o=>o.w/2));
    add(...r.a,u,v,-w,length+w,w,asphaltHeight(r));
    add(...r.a,u,v,stop(r.na),length-stop(r.nb),w+SIDEWALK,PAVER_HEIGHT,w);
  }
  for (const [n,rs] of junctions) {
    if (rs.some(r=>r.skew)) continue;
    const x=Math.max(0,...rs.filter(r=>r.a[1]!==r.b[1]).map(r=>r.w/2));
    const z=Math.max(0,...rs.filter(r=>r.a[1]===r.b[1]).map(r=>r.w/2));
    if (x && z) for (const sign of [-1,1])
      add(s.nodes[n].u,s.nodes[n].v,sign,0,x,x+SIDEWALK,z+SIDEWALK,PAVER_HEIGHT,z);
  }
  return grid;
}

export function pavementAt(s,u,v) {
  if (!s?.roads?.length || Math.max(Math.abs(u),Math.abs(v))>s.R+30) return null;
  let grid=grids.get(s);
  if (!grid) grids.set(s,grid=indexTown(s));
  const list=grid.get(key(Math.floor(u/CELL),Math.floor(v/CELL)));
  if (!list) return null;
  let top=0;
  for (const r of list) {
    const x=u-r.x,z=v-r.z,t=Math.abs(z*r.u-x*r.v);
    if (t>r.w || t<r.inside) continue;
    const d=x*r.u+z*r.v;
    if (d>=r.lo && d<=r.hi) top=Math.max(top,r.h);
  }
  return top ? s.h+top : null;
}
