import { surfaceHeight } from './surface.js';

// Six coordinates per cross section followed by both junction heights.
export function roadProfile(planet, road) {
  const {pts, w, bridges, h} = road;
  const result = new Float64Array(pts.length*6 + 2);
  const [ox, oz] = pts[0];
  let index = 0;
  for (let i=0; i<pts.length; i++) {
    const a = pts[Math.max(0,i-1)], b = pts[Math.min(pts.length-1,i+1)];
    const dx = b[0]-a[0], dz = b[1]-a[1], length = Math.hypot(dx,dz) || 1;
    const bridge = bridges.some(B=>i>=B.i0-1 && i<=B.i1+1);
    for (const side of [-1,1]) {
      const x = pts[i][0] - dz/length*side*(w/2), z = pts[i][1] + dx/length*side*(w/2);
      result[index++] = x-ox;
      result[index++] = bridge ? h[i]+.03 : surfaceHeight(planet,x,z)+.12;
      result[index++] = z-oz;
    }
  }
  for (const i of [0,pts.length-1]) result[index++] = surfaceHeight(planet,pts[i][0],pts[i][1])+.11;
  return result;
}
