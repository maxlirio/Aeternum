// A vehicle's pose is the centre of its footprint at road height.
// Project both rectangles on each chassis axis, retaining the shortest
// separating direction pointing from the second vehicle into the first.
export function vehicleContact(a, heading, A, b, other, B) {
  const x=a[0]-b[0], z=a[2]-b[2];
  if (a[1]>=b[1]+B.H || b[1]>=a[1]+A.H ||
      Math.max(Math.abs(x),Math.abs(z))>(A.L+A.W+B.L+B.W)/2) return null;
  const ax=Math.sin(heading),az=Math.cos(heading),bx=Math.sin(other),bz=Math.cos(other);
  const c=Math.abs(ax*bx+az*bz),s=Math.abs(ax*bz-az*bx);
  let depth=Infinity,nx,nz;
  function overlap(u,v,extent) {
    const d=x*u+z*v, penetration=extent*.5-Math.abs(d);
    if(penetration<=1e-5)return false;
    if(penetration<depth){
      depth=penetration;
      nx=d<0?-u:u;
      nz=d<0?-v:v;
    }
    return true;
  }
  if(!overlap(ax,az,A.L+c*B.L+s*B.W) || !overlap(-az,ax,A.W+s*B.L+c*B.W) ||
     !overlap(bx,bz,B.L+c*A.L+s*A.W) || !overlap(-bz,bx,B.W+s*A.L+c*A.W))return null;
  const clamp=n=>Math.max(-1,Math.min(1,n));
  return {nx,nz,depth,lever:clamp(-2*(x*ax+z*az)/A.L),lat:clamp(2*(x*az-z*ax)/A.W)};
}
