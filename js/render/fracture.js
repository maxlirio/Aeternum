// Fracture geometry is built directly in the architect's wall or slab
// coordinates. Triangles describe the surviving material, never the hit box.
import { distance, overlaps } from '../gen/fracture.js';
import { SLAB_T } from '../gen/building.js';
import { piles } from './ruin.js';

const clamp = (x,a,b) => Math.min(b, Math.max(a,x));
const mix = (a,b,f) => a.map((v,i)=>v+(b[i]-v)*f);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const unit = a => { const n=Math.hypot(...a)||1; return a.map(v=>v/n); };
const soot = [.066,.051,.047];
const grain = (u,v) => { const t=Math.sin(u*126.7+v*781.1)*43758.5453; return t-Math.floor(t); };

function triangle(mb,mat,a,b,c,col,uv,shade) {
  const normal = unit(cross(sub(b,a),sub(c,a)));
  const g=mb.g(mat), start=g.p.length/3, n=mb.tn(...normal);
  for (const [i,p] of [a,b,c].entries()) {
    const k=shade?.[i] ?? 1;
    g.p.push(...mb.tp(...p)); g.n.push(...n);
    g.c.push(col[0]*k,col[1]*k,col[2]*k); g.lit.push(0);
    g.uv.push(...(uv ? uv[i] : [p[0]+p[2],p[1]]));
  }
  g.idx.push(start,start+1,start+2);
}

function rod(mb,mat,a,b,r,col) {
  const d=unit(sub(b,a)), x=unit(cross(d,Math.abs(d[1])<.9?[0,1,0]:[1,0,0])), z=cross(d,x);
  const offset=(p,t)=>p.map((v,i)=>v+r*(Math.cos(t)*x[i]+Math.sin(t)*z[i]));
  for(let i=0;i<5;i++) {
    const s=i*2*Math.PI/5,t=(i+1)*2*Math.PI/5;
    const q=offset(a,s),h=offset(b,t);
    triangle(mb,mat,q,offset(a,t),h,col);
    triangle(mb,mat,q,h,offset(b,s),col);
  }
}

// Subdivide close to the fracture only. The shared signed distance gives
// matching intersections for the inner face, outer face and ripped reveal.
function sheet(mb,M,bounds,point,signed,front,back,col,flip,tex,expose) {
  const [x0,y0,x1,y1]=bounds;
  const sample=(x,y)=>[x,y,signed(x,y)];
  const meet=(a,b)=>mix(a,b,a[2]/(a[2]-b[2]));
  const face=(a,b,c,sign,mat) => {
    const q = (sign<0)!==flip ? [a,c,b] : [a,b,c];
    triangle(mb,mat,...q.map(p=>point(p,sign)),col,q.map(p=>tex(p,sign)),
      q.map(p=>.24+.76*clamp(p[2]/.35,0,1)));
  };
  const rim=(a,b,broken)=>{
    const A=point(a,1),B=point(b,1),C=point(b,-1),D=point(a,-1);
    const k=.35+.4*grain(a[0],a[1]), color=broken?[k,k*.93,k*.86]:col;
    const ring=flip?[A,B,C,D]:[D,C,B,A];
    const mid=mix(mix(A,C,.5),B,.16*grain(b[0],b[1]));
    if (broken) mid[1]+=(k-.5)*.17;
    for (let i=0;i<4;i++) triangle(mb,M.concrete,ring[i],ring[(i+1)%4],mid,color);
    if (broken && expose && grain(a[1]+2,a[0])>.938 && Math.hypot(...sub(A,B))>.055) {
      // Short, bent ends of reinforcement visible inside the fracture.
      const dx=b[1]-a[1], dy=a[0]-b[0], s=.19/(Math.hypot(dx,dy)||1);
      const tail=point([a[0]+dx*s,a[1]+dy*s],.14);
      rod(mb,M.metal,mid,tail,.014,[.32,.19,.12]);
      rod(mb,M.metal,tail,point([a[0]+dx*s*1.53,a[1]+dy*s*1.53-.07],-.25),.012,[.23,.12,.08]);
    }
  };
  function clip(a,b,c) {
    const t=[a,b,c], poly=[];
    for (let i=0;i<3;i++) {
      const l=t[i],r=t[(i+1)%3];
      if (l[2]>=0) poly.push(l);
      if ((l[2]>=0)!==(r[2]>=0)) { const p=meet(l,r); p[2]=0; poly.push(p); }
    }
    if (poly.length<3) return;
    for(let i=2;i<poly.length;i++) {
      face(poly[0],poly[i-1],poly[i],1,front);
      face(poly[0],poly[i-1],poly[i],-1,back);
    }
    for(let i=0;i<poly.length;i++) {
      const l=poly[i],r=poly[(i+1)%poly.length];
      if (!l[2] && !r[2]) rim(l,r,true);
      else if (l[0]===r[0] && (l[0]===x0 || l[0]===x1) ||
               l[1]===r[1] && (l[1]===y0 || l[1]===y1)) rim(l,r,false);
    }
  }
  function cell(x,y,u,v,depth) {
    const h=(x+u)/2,k=(y+v)/2, d=signed(h,k), span=Math.hypot(u-x,v-y);
    if (d < -span-.45) return;
    if (depth<13 && span>.185 && Math.abs(d)<span*.69+.32) {
      if (u-x>v-y) { cell(x,y,h,v,depth+1);cell(h,y,u,v,depth+1); }
      else { cell(x,y,u,k,depth+1);cell(x,k,u,v,depth+1); }
      return;
    }
    const a=sample(x,y), b=sample(u,y), c=sample(u,v), e=sample(x,v);
    if (grain(x,v)<.5) { clip(a,b,c);clip(c,e,a); }
    else { clip(a,b,e);clip(e,b,c); }
  }
  cell(x0,y0,x1,y1,0);
}

export function fracturedWall(mb,M,w,mat,col,cuts,x0,x1,y0,y1) {
  const along=w.z0===w.z1, c=along?w.z0:w.x0;
  const point=([u,v],side)=>along?[u,v,c+side*w.t/2]:[c+side*w.t/2,v,u];
  const surface=key=>mat.isMaterial?mat:mat[key]||mat.default;
  const signed=(u,v)=>distance(cuts,u,v);
  sheet(mb,M,[x0,y0,x1,y1],point,signed,surface(along?'pz':'px'),surface(along?'nz':'nx'),
    col,!along,([u,v],s)=>[u*s*(along?1:-1),v],w.exterior);
  // Fine surface cracks terminate at the next opening. Leave the actual
  // void clear even when several hits overlap.
  for (const cut of cuts) for (let j=0;j<20;j++) {
    const theta=j*2.4+cut.phase, dx=Math.cos(theta), dy=Math.sin(theta);
    const size=.29+.68*grain(theta,j);
    let prev;
    for(let t=-cut.rough;t<size;t+=.065) {
      const wiggle=.039*(grain(theta,t)-.5)*2, u=cut.u+dx*(cut.r+t)+dy*wiggle,
        v=cut.v+dy*(cut.r+t)*cut.aspect-dx*wiggle;
      if (u<x0 || u>x1 || v<y0 || v>y1 || signed(u,v)<.01) { prev=null; continue; }
      if (prev) {
        const width=.019*(1-t/size);
        for(const side of [-1.024,1.024]) {
          const a=point(prev,side),b=point([u,v],side),c=point([u-dy*width,v+dx*width],side);
          if ((side>0)===along) triangle(mb,M.concrete,a,b,c,soot);
          else triangle(mb,M.concrete,a,c,b,soot);
        }
      }
      prev=[u,v];
    }
  }
}

export function fracturedSlab(mb,M,sl,r,F) {
  const [x0,z0,x1,z1]=r;
  if (!overlaps(F.floors.get(sl.k),x0,x1,z0,z1)) return false;
  const point=([x,z],side)=>[x,sl.y+(side-1)*SLAB_T/2,z];
  sheet(mb,M,r,point,(x,z)=>F.floorEdge(sl.k,x,z),sl.roof?M.concrete:M.tiles,M.plaster,
    [.82,.8,.76],true,([x,z])=>[x,-z],true);
  return true;
}

export function skeleton(mb,M,F) {
  const iron=[.235,.19,.16], concrete=[.52,.48,.425];
  for(const [x,z,u,v,y,h,,kind] of F.frame) {
    const post=kind==='post', dx=u-x, dz=v-z;
    // Wrapped concrete piers and steel I-sections, inset behind the skin.
    if (post) {
      mb.box(M.concrete,x,y,z,u,h,v,concrete);
      for (const [a,b] of [[x,z],[u-.033,v-.033]]) mb.box(M.metal,a-.006,y,b-.006,a+.039,h,b+.039,iron);
      for(let f=y+.4;f<h;f+=1.15) mb.box(M.metal,x-.008,f,z-.008,u+.008,f+.042,v+.008,iron);
    } else {
      const tx=dx<dz?dx*.36:0,tz=tx?0:dz*.36;
      mb.box(M.metal,x+tx,y,z+tz,u-tx,h,v-tz,iron);
      for(const f of [y,h-.048]) mb.box(M.metal,x,f,z,u,f+.048,v,iron);
    }
  }
}

// Spalls are asymmetric tapered wedges. They leave the cut face, not
// the centre of the lot. Small chips are cosmetic. Larger pieces enter
// the collision mesh once they land, including on surviving storeys.
export function spalls(mb,M,frame,b,plan,F,fresh=null,carry=null) {
  const [o,ex,ez]=frame, mat=M.concrete, v0=mb.g(mat).p.length/3;
  mb.setFrame(...frame);
  const pieces=[], node=[], loc=[], pid=[], batches=new Map([[0,[]]]);
  // Keep the physical fragments close to recent damage. Retain the
  // cut surfaces permanently, even in a prolonged fight at one address.
  let budget=270;
  const debris=(id,key,source,dest,r,delay,turn,flat,already=false)=>{
    if (budget<=0 || (id<F.scars.length-3 && (budget<=160 || r<.29)) ||
        (id<F.scars.length-1 && budget<=72)) return;
    budget--;
    const t0=carry?.get(key) ?? (id===fresh?.id && !already ? delay : null);
    const T=Math.max(.27,Math.sqrt(2*Math.max(0,source[1]-dest[1])/9.81));
    const axis=unit([grain(key,2)-.52,.1,grain(key,4)-.54]), sn=Math.sin(turn/2);
    const q=[...axis.map(v=>v*sn),Math.cos(turn/2)];
    const pi=pieces.length;
    if (t0!==null) {
      pieces.push({c:source,d:sub(dest,source),q,t0,T});
      node.push(key);
    }
    const batch=t0===null?0:Math.ceil((t0+T)*6);
    if(!batches.has(batch)) batches.set(batch,[]);
    const rock=batches.get(batch);
    const tone=.23+.58*grain(key,14), color=[tone,tone*.936,tone*.84];
    const tri=(a,b,c,tint=color)=>{
      triangle(mb,mat,a,b,c,tint, [a,b,c].map(p=>[p[0]+p[1]*.47,p[2]+p[1]*.78]));
      for (const p of [a,b,c]) {
        if(r>.145) rock.push(...p);
        if(t0!==null) {
          const v=sub(p,dest), s=cross(axis,v), h=cross(axis,s);
          loc.push(...v.map((x,i)=>source[i]+x-Math.sin(turn)*s[i]+(1-Math.cos(turn))*h[i]));
          pid.push(pi);
        } else { loc.push(0,0,0); pid.push(-1); }
      }
    };
    // Two irregular rims give thick sheared edges. Seat the lowest
    // corner on the pavement and vary the direction of the broken face.
    const lean=flat ? .05+.14*grain(key,38) : .15+.45*grain(key,39);
    const yaw=grain(key,42)*6.283, co=Math.cos(yaw), si=Math.sin(yaw);
    const thick=Math.min(.265,r*(.23+.33*grain(key,5)));
    const n=5+key%3, lower=[], upper=[], flank=color.map(x=>x*.63);
    const point=(x,y,z)=>[dest[0]+r*(co*x-si*z),dest[1]+y+r*lean*x,dest[2]+r*(co*z+si*x)];
    for(let j=0;j<n;j++) {
      const a=6.283*(j+.29*grain(key,j+10))/n, scale=.55+.5*grain(key,j+21);
      const x=scale*Math.cos(a), z=.73*scale*Math.sin(a), inset=.7+.27*grain(j,key+24);
      lower.push(point(x,0,z));
      upper.push(point(x*inset,thick*(.61+.43*grain(key,j+15)),z*inset));
    }
    const top=point(.09,thick,0),base=point(-.1,0,.06);
    const lift=dest[1]-Math.min(...lower.map(q=>q[1]))-.018;
    for(const p of [top,base,...lower,...upper]) p[1]+=lift;
    for(let j=0;j<n;j++) {
      const k=(j+1)%n;
      tri(top,upper[k],upper[j]); tri(base,lower[j],lower[k],flank);
      tri(lower[j],upper[j],upper[k],flank);tri(lower[j],upper[k],lower[k],flank);
    }
  };
  const used=new Map();
  for (const {w,cut,axis,cc,a,b:end} of F.faces) {
    if (cut.id<F.scars.length-3 && budget<=160) continue;
    const id=cut.id, count=used.get(id)||0, wi=plan.walls.indexOf(w);
    if(count>=62) continue;
    const emitted=fresh?.prior?.walls.get(w)?.some(c=>c.id===id);
    const num=Math.min(62-count,Math.ceil(12+Math.min(12,cut.r*7)));
    const low=Math.max(a,cut.u-cut.r), high=Math.min(end,cut.u+cut.r);
    for(let j=0;j<num;j++){
      const key=(id+1)*1000000+wi*100+j, rnd=k=>grain(key*.0017,k);
      const bottom=Math.max(w.y0,cut.v-cut.r*cut.aspect), top=Math.min(w.y1,cut.v+cut.r*cut.aspect);
      const u=low+(high-low)*rnd(1), y=bottom+(top-bottom)*rnd(2);
      if (distance([cut],u,y)>0 || w.openings.some(op=>u>op.a && u<op.b && y>w.y0+op.y0 && y<w.y0+op.y1)) continue;
      if (F.walls.get(w).some(prev=>prev.id<id && distance([prev],u,y)<0)) continue;
      const radius=Math.min(1,cut.r*.44)*(.105+.81*rnd(3)**2);
      const sign=cc<(axis?plan.w:plan.d)/2?-1:1;
      const dir=w.exterior && rnd(6)<.78 ? sign:-sign;
      const side=cc+dir*(.45+radius+.95*rnd(7)+.1*y), spread=u+1.4*(rnd(4)-.5);
      const from=axis?[cc,y,u]:[u,y,cc], to=axis?[side,0,spread]:[spread,0,side];
      const outside=to[0]<0||to[2]<0||to[0]>plan.w||to[2]>plan.d;
      if (outside) to[1]=-.165;
      else for(const sl of plan.slabs) if(sl.y<y && sl.y>to[1] && !F.floorOpen(sl.k,to[0],to[2]) &&
        sl.rects.some(([x,z,u,v])=>to[0]>=x&&to[0]<=u&&to[2]>=z&&to[2]<=v)) to[1]=sl.y;
      const delay=Math.min(.63,.07*Math.max(0,y-F.scars[id][1]-1.6))+.105*rnd(9);
      debris(id,key,from,to,radius,delay,(rnd(8)-.5)*5,!outside||j%3>0,emitted);
      if (radius>.3 && outside) {
        for (let h=1;h<=3;h++) {
          const chip=[to[0]+(rnd(h+13)-.5)*1.8,to[1],to[2]+(rnd(h+16)-.5)*1.8];
          debris(id,key+100000000*h,from,chip,.044+.09*rnd(h+26),delay+.025*h,3.4*h,true,emitted);
        }
      }
      used.set(id,(used.get(id)||0)+1);
    }
  }
  for(const [k,cuts] of F.floors) for(const cut of cuts) {
    if (cut.id<F.scars.length-3 && budget<=160) continue;
    for(let j=0;j<12;j++) {
      const key=(cut.id+1)*1000000+900000+k*100+j;
      const x=cut.u+cut.r*(grain(key,1)-.5)*1.7, z=cut.v+cut.r*(grain(key,2)-.5)*1.7;
      if(x<=0||x>=plan.w||z<=0||z>=plan.d||!F.floorOpen(k,x,z) ||
         cuts.some(c=>c.id<cut.id && distance([c],x,z)<0)) continue;
      let below=k-1;
      while(below>0&&F.floorOpen(below,x,z)) below--;
      const r=Math.min(.84,cut.r*.7)*(.32+.66*grain(key,3));
      debris(cut.id,key,[x,k*plan.H-.12,z],[x,below*plan.H,z],r,.01+k*.075+grain(key,4)*.15,grain(key,5)*3,false);
    }
  }
  const all=new Float32Array([...batches.values()].reduce((n,b)=>n+b.length,0)),landings=[];
  const pile={tris:null,v:1,moving:!!pieces.length,nz:0};
  let end=0;
  for(const [k,data] of [...batches].sort((a,b)=>a[0]-b[0])) {
    all.set(data,end);end+=data.length;
    if(k) landings.push({time:k/6,end});
    else pile.tris=all.subarray(0,end);
  }
  piles.set(b.key,pile);
  if (!pieces.length) return null;
  const active=[];
  for(let i=0;i<pid.length;i++) if(pid[i]>=0) active.push(i);
  return {o,ex,ez,node,pieces,t:0,T:Math.max(...pieces.map(p=>p.t0+p.T)),
    contacts:{pile,all,landings,release:[]},
    groups:[{mat,v0,pid,loc,active}]};
}
