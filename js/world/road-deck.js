// Index the rendered triangles as they stream in. Keep coordinates local
// to their town or link so precision survives crossing a planet.
const grids=new WeakMap(), cell=16;
const key=(x,z)=>x*16777216+z;
export function registerRoad(planet,geometry,ox,oz) {
  let grid=grids.get(planet);
  if (!grid) grids.set(planet,grid=new Map());
  const pos=geometry.attributes.position.array, index=geometry.index.array;
  const tiles=new Map();
  for(let i=0;i<index.length;i+=3){
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
    const x0=Math.floor((ox+Math.min(pos[a],pos[b],pos[c]))/cell);
    const x1=Math.floor((ox+Math.max(pos[a],pos[b],pos[c]))/cell);
    const z0=Math.floor((oz+Math.min(pos[a+2],pos[b+2],pos[c+2]))/cell);
    const z1=Math.floor((oz+Math.max(pos[a+2],pos[b+2],pos[c+2]))/cell);
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const k=key(x,z);
      let tile=tiles.get(k);
      if(!tile){
        tile={ox,oz,pos,indices:[]};
        tiles.set(k,tile);
        if(!grid.has(k))grid.set(k,new Set());
        grid.get(k).add(tile);
      }
      tile.indices.push(a,b,c);
    }
  }
  function release(){
    for(const [k,tile] of tiles){
      const bucket=grid.get(k);
      bucket.delete(tile);
      if(!bucket.size)grid.delete(k);
    }
    geometry.removeEventListener('dispose',release);
  }
  geometry.addEventListener('dispose',release);
}

// The height window selects the current level on bridges and underpasses.
export function roadDeck(planet,x,z,near,above=.55,below=.6){
  const tiles=grids.get(planet)?.get(key(Math.floor(x/cell),Math.floor(z/cell)));
  if(!tiles)return null;
  let best=null;
  for(const {ox,oz,pos:p,indices:t} of tiles){
    for(let i=0;i<t.length;i+=3){
      const a=t[i],b=t[i+1],c=t[i+2];
      const u=x-ox-p[a],v=z-oz-p[a+2];
      const bx=p[b]-p[a],bz=p[b+2]-p[a+2],cx=p[c]-p[a],cz=p[c+2]-p[a+2];
      const det=bx*cz-bz*cx;
      if(Math.abs(det)<1e-8)continue;
      const f=(u*cz-v*cx)/det,g=(v*bx-u*bz)/det;
      if(f<-.00001||g<-.00001||f+g>1.00001)continue;
      const by=p[b+1]-p[a+1],cy=p[c+1]-p[a+1];
      const h=p[a+1]+by*f+cy*g;
      if(h<near-below || h>near+above || (best && h<=best.h))continue;
      best={h,dx:(by*cz-cy*bz)/det,dz:(cy*bx-by*cx)/det};
    }
  }
  return best;
}
