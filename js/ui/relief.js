import { baseHeight } from '../gen/terrain.js';

// A shaded relief chart of the actual planet. Sample the underlying land
// once, then interpolate the contour lines in screen space. No terrain
// meshes, extra WebGL contexts or settlement generation for the chart.
const cache = new WeakMap();
const mix = (a, b, t) => a + (b - a) * t;
export function relief(canvas, planet, bounds) {
  const { x, z, width, height } = bounds;
  const key = [x,z,width,height].map(Math.round).join('/');
  if (canvas.dataset.bounds === key) return;
  const w = 960, h = 800;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  canvas.dataset.bounds = key;
  const prior = cache.get(planet);
  if (prior?.key === key) { ctx.putImageData(prior.image, 0, 0); return; }
  const n = 216, m = 180, stride = n + 2;
  const levels = new Float32Array(stride * (m + 2));
  let min = Infinity, max = -Infinity;
  for (let j = 0; j <= m+1; j++) for (let i = 0; i <= n+1; i++) {
    const v = baseHeight(planet, x + (i/n-.5)*width, z + (.5-j/m)*height) - planet.seaLevel;
    levels[i+j*stride] = v;
    min = Math.min(min, v); max = Math.max(max, v);
  }
  const step = Math.max(10, Math.round((max-min) / 360) * 10);
  const image = ctx.createImageData(w,h), rgb = image.data;
  for (let j=0; j<h; j++) for (let i=0; i<w; i++) {
    const u = i*n/w, v = j*m/h, k = (u|0) + (v|0)*stride;
    const a = levels[k], b = levels[k+1], c = levels[k+stride], d = levels[k+stride+1];
    const du = u%1, dv = v%1;
    const y = mix(mix(a,b,du), mix(c,d,du),dv);
    const dx = mix(b-a,d-c,dv), dy = mix(c-a,d-b,du);
    const grade = Math.hypot(dx,dy);
    const lighting = (dx+dy) / (step*.6 + grade);
    const shade = Math.min(1, Math.max(0, (y-min)/(max-min || 1) + .36*lighting));
    const contour = Math.max(0, 1 - Math.abs(y - Math.round(y/step)*step) / (grade*.17 + .01));
    const shore = Math.max(0, 1 - Math.abs(y)/(grade*.38 + .01));
    const noise = (((Math.imul(i+301*j,1664525)^Math.imul(j+407*i,24593))>>>5)&15)*.48;
    const ink = (y < 0 ? 9 : 23)*contour + noise + 70*shore;
    const p = (j*w+i)*4;
    if (y < 0) {
      rgb[p] = 4+ink; rgb[p+1] = 23+17*shade+ink; rgb[p+2] = 35+23*shade+ink;
    } else {
      rgb[p] = 14+80*shade+ink; rgb[p+1] = 34+81*shade+ink; rgb[p+2] = 40+73*shade+ink;
    }
    rgb[p+3]=255;
  }
  ctx.putImageData(image,0,0);
  cache.set(planet,{ key, image });
}

export function chart(zones, home, focus, aspect) {
  const xs = zones.map(p => p.x), zs = zones.map(p => p.z);
  const range = a => Math.max(...a) - Math.min(...a);
  const mid = a => (Math.max(...a) + Math.min(...a)) / 2;
  const x = focus?.x ?? mid(xs), z = focus?.z ?? mid(zs);
  const width = focus ? 6500 : Math.max(12000, range(xs)*1.62, range(zs)*aspect*1.83);
  const height = width / aspect;
  const at = p => [50 + 100*(p.x-x)/width, 50 - 100*(p.z-z)/height];
  const marks = zones.map(zone => {
    const [u,v] = at(zone);
    return { zone, u, v, x:u, y:v, visible:u>=3 && u<=97 && v>=4 && v<=96 };
  });
  // Keep close targets independently clickable. A hairline goes to the
  // original coordinate if a symbol had to move away from another.
  for (let step=0; step<12; step++) for (const [i,a] of marks.entries()) {
    if (!a.visible) continue;
    for (const b of marks.slice(0,i)) {
      if (!b.visible) continue;
      const dx = (a.x - b.x)*aspect, dy = a.y - b.y;
      if (Math.abs(dx) >= 23 || Math.abs(dy) >= 16) continue;
      const shift = (16 - Math.abs(dy))*.5*(dy>=0 ? 1 : -1);
      a.y = Math.max(11, Math.min(86,a.y+shift));
      b.y = Math.max(11, Math.min(86,b.y-shift));
    }
  }
  const km = [1,2,5,10,20,50,100,200,500].filter(n => n <= width*.21/1000).at(-1) || 1;
  return { x,z,width,height,marks,origin:at(home),km };
}
