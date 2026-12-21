import { carrierAt, deckCoords, fighterSpot, launchPosition } from '../sim/airbase.js';
import { LAYOUTS } from '../gen/ships.js';

// Reuse the same two hulls across deployments. Only the current carrier
// stations have solid interiors. No fleet AI, ownership or save deltas.
export class FlightDecks {
  constructor(view, mount, unmount) {
    this.view=view;
    this.mount=mount;
    this.unmount=unmount;
    this.pool=new Map();
    this.active=[];
  }
  update(bases){
    this.active.length=0;
    for(const side of ['ours','theirs']){
      const base=bases.find(b=>b.side===side);
      let c=this.pool.get(side);
      if(c && !c.off && c.station!==base){
        this.unmount(c);
        c.off=true;
        if(c.mesh)c.mesh.visible=false;
        if(c.decks)c.decks.visible=false;
      }
      if(!base)continue;
      if(!c || c.off){
        c=Object.assign(c||{},carrierAt(base,'ship:war-bastion-'+side),{station:base,off:false});
        this.pool.set(side,c);
        this.mount(c);
      }
      this.active.push(c);
    }
  }
  async prepare(progress){
    const c=this.active[0];
    this.view.load();
    this.view.needDeck(c,performance.now());
    const stop=performance.now()+12000;
    while(performance.now()<stop && !(this.view.models.bastion && this.view.models.bastion_decks)){
      if(this.view.deckLoads.get('bastion')?.retryAt)break;
      progress?.('Preparing the Bastion hangar',.68);
      await new Promise(requestAnimationFrame);
    }
    return !!(this.view.models.bastion && this.view.models.bastion_decks);
  }
  append(list,eye,toRender,pilot){
    for(const c of this.active){
      const base=c.station;
      if(Math.hypot(eye[0]-base.x,eye[1]-base.y,eye[2]-base.z)>950)continue;
      const ship=(id,model,lane,along,colour)=>list.push({id,model,colour,facing:base.facing,
        c:toRender(...launchPosition(base,lane,along)),gear:1,thrust:0,hover:0,landed:true,rampDown:false});
      if(pilot?.base===base && pilot.phase==='walk')
        ship('issued:standby',pilot.model,0,fighterSpot,4);
      const L=LAYOUTS.bastion_decks;
      // Keep the forward launch lanes and the centre walk clear.
      for(const [i,q] of L.berths.entries()){
        if(q.z<35 && Math.abs(q.x-L.W/2)<46)continue;
        ship(c.ship.id+':rack'+i,q.model,L.W/2-q.x,-q.z,base.side==='ours'?4:0);
      }
    }
  }
}

export function boardRange(pilot,p){
  const [x,z]=deckCoords(pilot.base,p);
  const L=LAYOUTS[pilot.model];
  return Math.hypot(Math.max(0,Math.abs(x)-L.W*.5),Math.max(0,Math.abs(z-fighterSpot)-L.D*.5),p[1]-pilot.base.y);
}

export function deckWalk(pilot,ctrl){
  const base=pilot.base;
  let [x,z]=deckCoords(base,ctrl.pos);
  // Stay behind the active catapult tracks. Collision with each parked
  // aircraft is in the ship's frame, independent of the front bearing.
  x=Math.max(-78,Math.min(78,x));
  z=Math.max(-70,Math.min(-4,z));
  function avoid(model,cx,cz){
    const L=LAYOUTS[model],dx=x-cx,dz=z-cz;
    const w=L.W*.5+.2,d=L.D*.5+.2;
    if(Math.abs(dx)>=w || Math.abs(dz)>=d)return;
    if(w-Math.abs(dx)<d-Math.abs(dz))x=cx+Math.sign(dx||1)*w;
    else z=cz+Math.sign(dz||1)*d;
  }
  avoid(pilot.model,0,fighterSpot);
  const L=LAYOUTS.bastion_decks;
  for(const q of L.berths)if(q.z>=35 || Math.abs(q.x-L.W/2)>=46)avoid(q.model,L.W/2-q.x,-q.z);
  ctrl.pos=launchPosition(base,x,z,Math.max(0,ctrl.pos[1]-base.y));
}
