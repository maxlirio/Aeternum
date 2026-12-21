// The origin of every launch is the lip of a Bastion hangar. In this
// frame +along leaves the ship, +lane points across the launch lanes.
import { HULLS, seatDecks, bayOf } from '../gen/capital.js';

const bay = bayOf('bastion');
export const fighterSpot = -21;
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
export function launchPosition(base,lane=0,along=fighterSpot,up=.025){
  const {x,y,z,ux,uz}=base;
  return [x+ux*along+uz*lane,y+up,z+uz*along-ux*lane];
}
export function deckCoords(base,p){
  const x=p[0]-base.x,z=p[2]-base.z;
  return [x*base.uz-z*base.ux,x*base.ux+z*base.uz];
}
export function overDeck(base,x,z){
  const a=x-base.x,b=z-base.z,d=a*base.ux+b*base.uz;
  return d<=.001 && d>=-bay.D && Math.abs(a*base.uz-b*base.ux)<=bay.W/2;
}
export function carrierAt(base,id){
  const [mx,my,mz]=HULLS.bastion.dock;
  const [x,y,z]=launchPosition(base,mz,-mx,-my-bay.lo);
  const enemy=base.side==='theirs', name=enemy?'Bastion · Ember':'Bastion · Vanguard';
  return seatDecks({model:'bastion',name,x,y,z,yaw:base.facing-Math.PI/2,
    length:HULLS.bastion.length,colour:enemy?0:4,deckW:bay.W,deckD:bay.D,
    ship:{id,model:'bastion_decks',name,ownerName:enemy?'Opposing fleet':'Carrier wing',field:true,fleet:true,colour:enemy?0:4}});
}
export function launchCraft(war,base,model,lane,speed,along=-10,up=3) {
  const craft=war.spawn(model,base.side==='ours'?'security':'raider',
    launchPosition(base,lane,along,up),base.facing,speed);
  craft.base=base;
  craft.f.vel[1]=12;
  craft.departing=2.4;
  return craft;
}

// The rail holds attitude and carries the ship clear of the door before
// handing lift and steering back to the normal flight model.
export function catapult(flight,base,t){
  const duration=2.25,u=Math.min(1,t/duration),speed=150*u;
  const rise=Math.max(0,u-.4);
  flight.pos=launchPosition(base,0,fighterSpot+.5*speed*u*duration,.025+rise*rise*22.5);
  flight.vel=[base.ux*speed,20*rise,base.uz*speed];
  flight.delivered=flight.throttle=.33+.42*u;
  flight.onGround=u===0;
  flight.vtol=false;
  return u>=1;
}
