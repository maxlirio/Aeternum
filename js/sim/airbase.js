// A standing forward flight deck behind each side of the line. Plane
// positions, visual markings and landing checks share these coordinates.
export const deckHalfWidth=84, deckHalfLength=148;
export function airbase(F,side,height){
  const facing=F.dir+(side==='ours'?0:Math.PI);
  const ux=Math.sin(facing),uz=Math.cos(facing);
  const distance=side==='ours'?4400:4800;
  const x=F.x-ux*distance,z=F.z-uz*distance;
  let ridge=-Infinity;
  for(let i=0;i<=12;i++){
    const s=distance*i/12;
    ridge=Math.max(ridge,height(x+ux*s,z+uz*s));
  }
  return {side,x,z,y:ridge+620,facing,ux,uz,distance};
}
export function launchPosition(base,lane=0,along=-53,up=13){
  const {x,y,z,ux,uz}=base;
  return [x+ux*along+uz*lane,y+up,z+uz*along-ux*lane];
}
export function overDeck(base,x,z){
  const a=x-base.x,b=z-base.z;
  return Math.abs(a*base.ux+b*base.uz)<=deckHalfLength &&
    Math.abs(a*base.uz-b*base.ux)<=deckHalfWidth;
}
export function launchCraft(war,base,model,lane,speed,along,up) {
  const craft=war.spawn(model,base.side==='ours'?'security':'raider',
    launchPosition(base,lane,along,up),base.facing,speed);
  craft.base=base;
  craft.f.vel[1]=12;
  craft.departing=2.4;
  return craft;
}
