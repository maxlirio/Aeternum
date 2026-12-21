import * as T from 'three';
import { MeshBuilder } from './meshbuilder.js';
import { deckHalfWidth as w, deckHalfLength as l } from '../sim/airbase.js';

// Both sides use the same two batches. Port side control island, launch
// rails, inset hangar mouths, engine nacelles and approach beacons.
function tender(side){
  const mb=new MeshBuilder(),group=new T.Group();
  group.name='Flight deck '+side;
  const steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:.58});
  const glow=new T.MeshBasicMaterial({vertexColors:true});
  const dark=[.045,.062,.081],hull=[.15,.18,.2],line=[.69,.7,.63];
  const team=side==='ours'?[.08,.62,1]:[1,.21,.055];
  function box(x,y,z,dx,dy,dz,tint,lit=false){
    mb.box(lit?glow:steel,x-dx/2,y-dy/2,z-dz/2,x+dx/2,y+dy/2,z+dz/2,tint);
  }
  box(0,-4,0,2*w,8,2*l,hull);
  box(0,-17,-6,142,18,263,dark);
  box(0,-29,-12,94,8,201,hull);
  for(const side of [-1,1]){
    for(let i=-4;i<=4;i++){
      box(side*75,-12,i*29,18,12,17,hull);
      box(side*81,.18,i*30,1.6,.5,5,team,true);
    }
    for(const z of [-95,0,95]){
      box(side*69,-21,z,27,16,52,hull);
      box(side*69,-30,z,23,4,46,dark);
      box(side*69,-32,z,18,1,40,[.09,.56,1],true);
    }
    for(const z of [-103,-48,7,62,117]){
      box(side*71.2,-16,z,1,10,28,[.014,.024,.036]);
      box(side*72,-10,z,1,1,28,team,true);
    }
  }
  for(const x of [-45,0,45]){
    box(x,.04,0,25,.08,281,dark);
    for(const s of [-1,1])box(x+s*12,.10,0,.38,.08,277,line);
    for(let j=-6;j<=6;j++)box(x,.12,j*21,.55,.06,9,line);
    for(let j=0;j<5;j++)box(x,.14,128+j*3,17,.06,1,team,true);
  }
  box(-71,8,-55,19,16,59,hull);
  box(-71,20,-52,15,8,38,dark);
  box(-71,26,-48,21,4,27,[.08,.28,.37],true);
  box(-71,29,-48,23,2,30,hull);
  box(-71,40,-48,1,21,1,hull);
  box(-71,51,-48,2,1,2,team,true);
  group.add(...mb.build({castShadow:false}));
  return group;
}
export class FlightDecks {
  constructor(root){ this.root=root; this.pool=[]; }
  update(bases){
    let n=0;
    for(const base of bases){
      let obj=this.pool[n];
      if(obj?.userData.base!==base){
        if(obj?.userData.side!==base.side){
          if(obj){
            this.root.remove(obj);
            obj.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
          }
          obj=this.pool[n]=tender(base.side);
          this.root.add(obj);
          obj.userData.side=base.side;
        }
        obj.position.set(base.x,base.y,base.z);
        obj.rotation.y=base.facing;
        obj.userData.base=base;
      }
      obj.visible=true;
      n++;
    }
    for(;n<this.pool.length;n++)this.pool[n].visible=false;
  }
}
