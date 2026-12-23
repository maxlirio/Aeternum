// Small, non-solid growth follows the same climate as the real trees.
// One instanced draw per visible form. No objects per leaf or per vine.
import * as T from 'three';
import { hashInts } from '../core/hash.js';
import { habitatAt, growthAt, cycleAt } from '../gen/ecology.js';
import { surfaceAt, cleared } from '../gen/surface.js';
import { workedGround, workedNear } from '../gen/outposts.js';

const TAU=2*Math.PI;
const turn=(a,r,h)=>[Math.sin(a)*r,h,Math.cos(a)*r];
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const green=0x6e982e, fern=0x338354, bark=0x745039, ochre=0xcf812d;

// Tapered stems, midribs with a folded blade on each side and fluted caps.
// A whole rosette, flowering stalk or vine is built once in local space.
function form(kind) {
  const points=[], colors=[], indices=[];
  const point=(p,c,t=1)=>{
    points.push(...p);
    colors.push(...new T.Color(c).multiplyScalar(t).toArray());
    return points.length/3-1;
  };
  function grid(rows,cols,vertex) {
    const base=points.length/3;
    for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++) {
      const k=vertex(i/rows,j/cols);
      if(i && j) indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
    }
    return base;
  }
  function stem(path,r,c,steps=6) {
    grid(steps,5,(t,v)=>point(add(path(t),turn(v*TAU,r*(1-.69*t),0)),c,.65+t*.48));
  }
  function leaf(start,a,l,w,lift,c,droop=.28) {
    grid(4,2,(t,v)=>{
      const side=2*v-1, edge=Math.sin(t*Math.PI)**.72;
      const p=turn(a,l*t,l*(lift*t-droop*t*t)+w*.23*edge*Math.abs(side));
      return point(add(start,add(p,turn(a+Math.PI/2,w*edge*side,0))),c,.55+.58*t+.2*(1-Math.abs(side)));
    });
  }
  function cap(pos,r,c) {
    grid(4,12,(t,v)=>{
      const a=v*TAU, rim=1+.055*Math.sin(5*a);
      return point(add(pos,turn(a,r*t*rim,r*(.48-.5*t*t+.07*Math.cos(a*4)*t))),c,t>.96?1.86:.68+.28*v);
    });
  }
  const O=[0,0,0];
  if(kind==='vine' || kind==='moss') {
    const moss=kind==='moss';
    for(let j=0;j<(moss?5:2);j++){
      const path=t=>turn(4*t+j*2.4,(.08+j*.048)*Math.sin(t*3.4),-t*(1-.13*j));
      stem(path,moss? .013:.021,moss?0x749451:0x536027,12);
      for(let i=0;i<13;i++){
        const t=(i+.7)/14;
        leaf(path(t),i*2.412+j,moss? .068:.168,.053,-.061, i%3?0x507c35:fern,.057);
      }
    }
  } else if(kind==='root') {
    for(let i=0;i<7;i++){
      const a=i*2.4;
      stem(t=>turn(a,(.64+.42*(i%3))*Math.sin(t*1.37),1.8*(1-t*t)-.73*t),.134,bark,9);
    }
  } else if(kind==='shelf' || kind==='caps') {
    for(let i=0;i<6;i++){
      const a=i*2.4, r=.09+.065*(i%3), shelf=kind==='shelf';
      const root=turn(a,shelf? .03:i*.099,shelf? .22*i:0);
      const path=t=>add(root,turn(a,.125*t,(shelf? .07:r*1.62)*t));
      stem(path,r*.3,0xeeddb4);
      cap(path(1),r,shelf?0xd77925:i%2?0xc24127:0xda8924);
    }
  } else if(kind==='cane') {
    for(let i=0;i<7;i++){
      const a=i*2.4,path=t=>turn(a,.32*t*t, t*(1.14+.17*(i%4)));
      stem(path,.018,0x8f9e48);
      for(let j=0;j<4;j++) leaf(path(.1+.12*j),a+.67*j,.38,.03,1.8,green,1.31);
      stem(t=>add(path(1),[0,t*.25,0]),.048,0x773c24,3);
    }
  } else if(kind==='lichen' || kind==='heath') {
    for(let i=0;i<16;i++){
      const a=i*2.4;
      cap(turn(a,.09*Math.sqrt(i),-.055),.13,kind==='heath'?0x72823c:0xc4ba65);
    }
  } else {
    const dry=kind==='aloe', wide=kind==='fan', flower=kind==='flower';
    for(let i=0;i<(flower?8:14);i++){
      const a=i*2.4, r=1-.035*i;
      leaf(O,a,(wide? .84:flower? .14:.48)*r,wide? .165:flower? .032:.09,
        (dry? .66:1.15)+i*.114,dry?0x639787:wide?(i%2?fern:0x5ea341):green,wide?1.38:dry? .38:1.12);
    }
    if(dry || flower) {
      const path=t=>[.08*t*t,t*(dry?1.14:.65),0];
      stem(path,.015,green);
      for(let j=0;j<3;j++) for(let i=0;i<6;i++)
        leaf(path(.81+j*.09),i*1.047+j*2.4,.108-j*.018,.038,.44+j*.36,dry?0xfa6724:0xffce63,.23);
      cap(path(1),.043,ochre);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const UP=new T.Vector3(0,1,0);
const wings=[-.029,.029].map(x=>new T.Matrix4().makeTranslation(x,0,0));
class Plants {
  constructor(parent) {
    this.parent=parent;
    this.batches=new Map();
    this.mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.81});
    this.tmp=new T.Object3D();
  }
  reset(){ for(const m of this.batches.values()) m.count=0; }
  add(kind,x,y,z,yaw,w,h=w,tint=1) {
    if(w<.04 || h<.04) return;
    let m=this.batches.get(kind);
    if(!m){
      m=new T.InstancedMesh(form(kind),this.mat,320); m.count=0;
      m.receiveShadow=true; m.name=kind;
      this.parent.add(m);this.batches.set(kind,m);
    }
    if(m.count>=m.instanceMatrix.count) return;
    const o=this.tmp;
    o.position.set(x,y,z);o.quaternion.setFromAxisAngle(UP,yaw);
    o.scale.set(w,h,w);o.updateMatrix();
    m.setMatrixAt(m.count,o.matrix);
    m.setColorAt(m.count++,new T.Color().setScalar(tint));
  }
  flush(){
    for(const m of this.batches.values()) {
      m.visible=m.count>0;
      if(!m.visible)continue;
      m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
      m.computeBoundingSphere();
    }
  }
}

// Choose actual branch vertices on the full tree model. The same instance
// matrix as the trunk supplies height, rotation, species and planet scale.
const anchors = new WeakMap();
function branches(K) {
  if (anchors.has(K)) return anchors.get(K);
  const [w,d,h]=K.dims, sites=[];
  for(const P of K.prims) {
    if(P.leafy)continue;
    const v=P.pr.geometry.attributes.position;
    for(let i=0;i<v.count;i+=Math.max(1,Math.floor(v.count/1400))){
      const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
      if(y>h*.28 && y<h*.79 && Math.hypot(x-w/2,z-d/2)>h*.044) sites.push(new T.Vector3(x,y,z));
    }
  }
  anchors.set(K,sites);
  return sites;
}

export class HabitatView {
  constructor(p,flora,terrain) {
    this.planet=p; this.flora=flora; this.terrain=terrain;
    this.group=new T.Group();this.group.name='understory';
    this.boughs=new Plants(this.group); this.floor=new Plants(this.group);
    this.cells=new Map();this.work=[];this.pollinators=[];
    this.wings=new T.InstancedMesh(new T.PlaneGeometry(.058,.037),
      new T.MeshBasicMaterial({color:0xffce66,side:T.DoubleSide}),96);
    this.wings.count=0; this.wings.frustumCulled=false; this.group.add(this.wings);
    this.spores = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({
      color:0xfdedb3,size:.023,transparent:true,opacity:.65,depthWrite:false}));
    this.spores.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(144*3),3));
    this.spores.frustumCulled=false;
    this.group.add(this.spores);
    this.clock=0;
  }
  canopy() {
    const m=new T.Matrix4(), b=this.boughs;
    b.reset();
    for(const K of Object.values(this.flora.kinds)) {
      if(K.far || !K.list.length || !K.prims[0]?.im) continue;
      K.list.forEach((p,i)=>{
        if(!p.solid || p.felled) return;
        if(p.habitat==='lagoon') b.add('root',p.x,p.y,p.z,p.rot,p.size*.128);
        if(!['jungle','cloud','fungal','gallery','grove'].includes(p.habitat))return;
        if(p.habitat==='fungal' || p.tint<.22) b.add('shelf',p.x,p.y+.18,p.z,p.rot,.85+p.tint);
        if(p.habitat==='grove')return;
        K.prims[0].im.getMatrixAt(i,m);
        const sites=branches(K);
        if(!sites.length)return;
        for(let j=0;j<4;j++){
          const a=sites[Math.floor(((p.tint+.271*j)%1)*sites.length)].clone().applyMatrix4(m);
          const y=this.terrain.floorAt(a.x,a.z);
          if(y==null)continue;
          const length=Math.min(a.y-y-.25, (a.y-p.y)*(.36+.53*((p.tint+j*.38)%1)));
          b.add(p.habitat==='cloud'?'moss':'vine',a.x,a.y,a.z,p.rot+j,.76+p.tint,length);
          if(j===0)b.add('fan',a.x,a.y,a.z,p.rot,.52);
        }
      });
    }
    b.flush();
  }
  sample(i,j){
    const p=this.planet, r=k=>hashInts(p.seed[1],[i,j,k])/4294967296;
    const x=(i+r(0))*3.4, z=(j+r(1))*3.4, s=surfaceAt(p,x,z);
    if(s.town>.005 || s.road>.005 || s.wet>.05 || s.deck || s.h<p.seaLevel+.22 || cleared(p,x,z))return null;
    const N=habitatAt(p,x,z,s);
    if (N.ny<.83 || N.kind==='ice' || N.kind==='salt') return null;
    return {x,z,N,size:.52+.84*r(2),ang:r(3)*TAU,q:r(4)};
  }
  grow(C) {
    const b=this.floor;
    b.reset();this.pollinators.length=0;
    this.sources=[]; this.waiting=false;
    const work=workedNear(this.planet,this.x,this.z,65);
    for(const site of this.cells.values()){
      if(!site)continue;
      const {N,x,z,ang,q,size}=site, y=this.terrain.floorAt(x,z);
      if(y==null){this.waiting=true;continue;}
      if(work.length && workedGround(work,x,z))continue;
      const A=growthAt(N,C);
      let kind, scale=1;
      switch(N.kind){
        case 'jungle': case 'cloud': kind=q<.83?'fan':'caps';break;
        case 'grove': case 'pine': if(q<N.wet*.71)kind=q<.18?'caps':'fan';scale=.61;break;
        case 'lagoon': case 'fen': case 'gallery': kind=q<.82?'cane':'fan';break;
        case 'steppe': case 'dunes': case 'savanna': case 'strand':
          if(q<.14+.28*N.lee) kind='aloe'; scale=.45+.65*N.lee;break;
        case 'pioneer':
          if(q<A.cover*.56)kind='fan';
          else if(q<A.cover+.12)kind='lichen';
          scale=.32+.74*A.cover;break;
        case 'tundra': if(q<.77-A.frost*.62)kind=q<.57?'heath':'flower';scale=.69;break;
        case 'fungal':
          kind='caps';scale=.76+q*.65+.61*C.soak;
          if(q<.38 && this.sources.length<48) this.sources.push([x,y+size*scale*.37,z,ang]);
          break;
        default: if(q<A.bloom)kind='flower';
      }
      if(!kind)continue;
      const w=size*scale;
      b.add(kind,x,y-.045,z,ang,w,w,.76+.53*q);
      if (kind==='flower' || kind==='aloe' || kind==='fan') {
        if(q<A.insects && this.pollinators.length<48) this.pollinators.push([x,y+.73*w,z,ang]);
      }
    }
    b.flush();
  }
  update(x,z,dt,t,active=true,ahead=0){
    this.group.visible=active;
    if(!active)return;
    this.clock+=dt;
    const changed=(this.planet.craters?.length||0)+(this.planet.beds?.length||0);
    if(changed!==this.edits) {
      this.edits=changed; this.x=null; this.cells.clear();
    }
    if(this.lastBuild!==this.flora.lastBuild){
      this.lastBuild=this.flora.lastBuild; this.canopy();
    }
    const a=Math.floor(x/3.4), b=Math.floor(z/3.4);
    if(this.x==null || Math.hypot(x-this.x,z-this.z)>6){
      this.x=x; this.z=z; this.work.length=0;
      const keep=new Set();
      for(let i=a-10;i<=a+10;i++) for(let j=b-10;j<=b+10;j++){
        const r=(i-a)**2+(j-b)**2;
        if(r>100) continue;
        const id=i+','+j; keep.add(id);
        if(!this.cells.has(id)) this.work.push({id,i,j,r});
      }
      for(const k of this.cells.keys()) if(!keep.has(k))this.cells.delete(k);
      this.work.sort((u,v)=>v.r-u.r); this.dirty=true;
    }
    const start=performance.now();
    while(this.work.length && performance.now()-start<1.1) {
      const {id,i,j}=this.work.pop();
      this.cells.set(id,this.sample(i,j));
    }
    const period=Math.floor(t/Math.max(1,this.planet.dayLength/96));
    const retry=this.waiting && this.clock>=this.next+.6;
    if(period!==this.period || ahead!==this.ahead || retry || (this.dirty && (!this.work.length || this.clock>=this.next))){
      this.ahead=ahead;
      this.period=period; this.dirty=!!this.work.length; this.next=this.clock+.22;
      this.cycle=cycleAt(this.planet,x,z,this.terrain.floorAt(x,z)??0,t);
      this.cycle.years+=ahead;
      this.grow(this.cycle);
    }
    const dust=this.spores.geometry.attributes.position;
    let n=0;
    for(const [x,y,z,a] of this.sources) for(let i=0;i<3;i++){
      const age=(this.clock*.16+a+i/3)%1;
      dust.setXYZ(n++,x+.37*Math.sin(a+age*7),y+2.13*age,z+.38*Math.cos(a+age*4));
    }
    this.spores.geometry.setDrawRange(0,n);
    if(n)dust.needsUpdate=true;
    const o=this.floor.tmp, m=this.wings;
    m.count=0;
    for(const [x,y,z,a] of this.pollinators) {
      const s=this.clock+a*11, theta=s*1.1+a;
      o.position.set(x+.44*Math.sin(theta),y+.26+.17*Math.cos(3*s),z+.35*Math.sin(1.6*s));
      for(const sign of [-1,1]){
        o.rotation.set(.2,theta,sign*(.76+.61*Math.sin(42*s)),'YXZ');
        o.scale.setScalar(1);o.updateMatrix();
        o.matrix.multiply(wings[sign>0?1:0]);
        m.setMatrixAt(m.count++,o.matrix);
      }
    }
    if(m.count)m.instanceMatrix.needsUpdate=true;
  }
}
