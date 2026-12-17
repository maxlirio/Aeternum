import { smoothstep } from '../core/noise.js';
import { roadRect } from './settlement.js';

// A compact distance field around the actual occupied ground. The extra cell
// protects the corners of foundations and the approaches to doors on coarse tiles.
const fields = new WeakMap(), cell = 4, reach = 80;
function gradeField(s) {
  const n = Math.ceil((s.R + reach + 40) / cell), stride = 2*n + 1;
  const data = new Float32Array(stride * stride).fill(reach);
  const mark = ([x0,z0,x1,z1], apron) => {
    const r = reach + apron;
    for (let j = Math.max(-n, Math.floor((z0-r)/cell)); j <= Math.min(n,(z1+r)/cell); j++) {
      const dz = Math.max(0,z0-j*cell,j*cell-z1);
      for (let i = Math.max(-n, Math.floor((x0-r)/cell)); i <= Math.min(n,(x1+r)/cell); i++) {
        const dx = Math.max(0,x0-i*cell,i*cell-x1), k = (j+n)*stride+i+n;
        data[k] = Math.min(data[k], Math.sqrt(dx*dx + dz*dz) - apron);
      }
    }
  };
  for (const r of s.roads) mark(roadRect(r), 5);
  for (const b of s.buildings) mark(b.rect, 3);
  for (const p of s.pads) mark(p.rect, 7);
  return { n, stride, data };
}
export function clearance(s,u,v) {
  if (Math.max(Math.abs(u), Math.abs(v)) > s.R + reach + 30) return reach;
  let field = fields.get(s);
  if (!field) fields.set(s, field = gradeField(s));
  const {n,stride,data} = field, x=u/cell+n, z=v/cell+n, i=Math.floor(x), j=Math.floor(z);
  const a=x-i, b=z-j, k=j*stride+i;
  return (1-b)*((1-a)*data[k]+a*data[k+1]) + b*((1-a)*data[k+stride]+a*data[k+stride+1]);
}
export function plateauWeight(s,u,v) {
  if (!s.contours) return 1 - smoothstep(s.R+15, s.R+200, Math.hypot(u,v));
  return 1 - smoothstep(3, 72, clearance(s,u,v));
}
