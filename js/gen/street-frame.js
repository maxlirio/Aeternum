// One coordinate frame for foundations, kerbs, pedestrians and traffic.
// s is distance from the first junction, t is distance to the right.
export function streetFrame(r) {
  const x=r.b[0]-r.a[0], z=r.b[1]-r.a[1], length=Math.hypot(x,z)||1;
  const u=x/length, v=z/length;
  return {
    u,v,length,
    at:(s,t=0)=>[r.a[0]+u*s-v*t,r.a[1]+v*s+u*t],
    local:([a,b])=>[(a-r.a[0])*u+(b-r.a[1])*v,(b-r.a[1])*u-(a-r.a[0])*v]
  };
}
export function pavement(r,node,off) {
  const {u,v}=streetFrame(r);
  return [node.u-v*off,node.v+u*off];
}
export function lotCorners(b) {
  return [[0,0],[b.w,0],[b.w,b.d],[0,b.d]].map(([x,z])=>b.O.map((a,i)=>a+x*b.ex[i]+z*b.ez[i]));
}
// The rectangular bounds are a quick reject only. A diagonal street shouldn't
// reserve the entire triangle of ground behind a building.
export function overlapsRoad(r,corners,margin=1) {
  const {length,local}=streetFrame(r), pad=r.w/2+margin;
  const p=corners.map(local);
  return !(p.every(([x])=>x < -pad) || p.every(([x])=>x > length+pad) ||
    p.every(([,z])=>z < -pad) || p.every(([,z])=>z > pad));
}
