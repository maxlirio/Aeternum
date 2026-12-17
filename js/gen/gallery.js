// The rock is the space between two triangulated surfaces. Both the renderer
// and physical queries use the same vertices and diagonal in every cell.
import { hash01 } from '../core/hash.js';

const step = 5, N = 36, R = N*step/2;
const grids = new WeakMap();
export function ridge(site) {
  let grid = grids.get(site);
  if (grid) return grid;
  const c = Math.cos(site.axis), s = Math.sin(site.axis);
  const seed = [Math.round(site.x*83),Math.round(site.z*17)];
  const points = [];
  for (let i=0; i<=N; i++) for (let j=0; j<=N; j++) {
    const u = i*step-R, v = j*step-R;
    const noise = k => hash01(seed,[i,j,k])-.5;
    const edge = Math.max(0,(Math.abs(u)-75)/15);
    const span = 59 + 3*Math.sin(u*.13+site.axis) - 40*edge*edge;
    const cross = Math.abs(v+2*Math.sin(u*.08)) / span;
    const low = Math.max(-5, 37 - 30*cross*cross - 18*edge + noise(1)*5 + Math.sin(u*.26)*1.6);
    const summit = 63 + noise(2)*9 + Math.sin(.11*u+v*.03)*6 + Math.sin(.22*v)*3;
    const side = (90-Math.abs(v))*1.4-3 + noise(3)*4;
    const rim = 27 + 4*Math.sin(v*.29) + 6*noise(4);
    const high = Math.max(low+3,Math.min(side,summit*(1-edge)+rim*edge));
    points.push({ u,v, low,high });
  }
  grid = { points, c, s, n:N, at:(i,j)=>points[i*(N+1)+j] };
  grids.set(site,grid);
  return grid;
}

export function stoneAt(site,x,z) {
  const { c,s,at } = ridge(site);
  const u = (x-site.x)*c+(z-site.z)*s, v = (z-site.z)*c-(x-site.x)*s;
  if (Math.max(Math.abs(u), Math.abs(v)) > R) return null;
  const a=(u+R)/step, b=(v+R)/step;
  const i=Math.min(N-1,Math.floor(a)), j=Math.min(N-1,Math.floor(b));
  const p=at(i,j), q=at(i+1,j+1), f=a-i, g=b-j;
  const m=f>g ? at(i+1,j) : at(i,j+1);
  const h=k=>site.y+(1-Math.max(f,g))*p[k]+Math.abs(f-g)*m[k]+Math.min(f,g)*q[k];
  return { floor:h('high'), ceiling:h('low'), u,v };
}

// Choose the nearest clear direction. Handles the portal faces and steep
// slopes as well as the two long walls, even for wide vehicle colliders.
export function clearRock(site,x,z,y,height,r) {
  const hit = (x,z) => {
    const q=stoneAt(site,x,z);
    return q && q.floor > y+.28 && q.ceiling < y+height;
  };
  const {c,s}=ridge(site);
  let changed=false;
  for (const [dx,dz] of [[c,s],[-c,-s],[-s,c],[s,-c]]) {
    if (!hit(x+r*dx,z+r*dz)) continue;
    let push=0;
    while (push<r*2+1 && hit(x+(r-push)*dx,z+(r-push)*dz)) push+=.07;
    if (push>=r*2+1) continue;
    x-=push*dx; z-=push*dz; changed=true;
  }
  return changed ? [x,z] : null;
}
