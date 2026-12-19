// Kilometre-scale structures, made in local metres. Batch the thousands of
// individually lit cabin windows, radiator cells and struts by primitive.
import * as T from 'three';
import { Rng } from '../core/prng.js';
import { insignia } from '../gen/orbit.js';

const iron=0x253442, slate=0x495866, bone=0xc4c4b8, black=0x0c1723, brass=0xc48b4b;
const warm=0xffdeab, cool=0xaeeaff, red=0xff3d30;
const clamp=T.MathUtils.clamp;
const tau=2*Math.PI;

function yard(parent) {
  const batches=new Map(), tmp=new T.Object3D();
  function part(shape,c,x,y,z,w,h,d,a=0,b=0,r=0) {
    if(!batches.has(shape)) batches.set(shape,[]);
    tmp.position.set(x,y,z); tmp.rotation.set(a,b,r,'YXZ'); tmp.scale.set(w,h,d); tmp.updateMatrix();
    batches.get(shape).push([tmp.matrix.clone(),new T.Color(c)]);
  }
  return {
    box:(...a)=>part('box',...a), lit:(...a)=>part('lamp',...a),
    pipe:(c,x,y,z,r,h,a=0,b=0,f=0)=>part('tube',c,x,y,z,r,h,r,a,b,f),
    rock:(...a)=>part('rock',...a),
    finish(){
      for(const [kind,records] of batches) {
        const geo=kind==='tube'?new T.CylinderGeometry(1,1,1,16):kind==='rock'?new T.IcosahedronGeometry(1,1):new T.BoxGeometry();
        const material=kind==='lamp'?new T.MeshBasicMaterial({color:new T.Color(1.9,1.9,1.9)}):
          new T.MeshStandardMaterial({roughness:kind==='rock'?.98:.49,metalness:kind==='rock'?0:.33,
            flatShading:kind==='rock',emissive:0x0a101b});
        if(kind==='box'){
          // Panel lines, surface wear and fasteners in local metres.
          material.onBeforeCompile=shader=>{
            shader.vertexShader='varying vec3 panel; varying vec3 flatN;\n'+shader.vertexShader.replace(
              '#include <begin_vertex>', '#include <begin_vertex>\n panel=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));flatN=abs(normal);');
            shader.fragmentShader='varying vec3 panel; varying vec3 flatN;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
              #include <color_fragment>
              vec2 plane=(panel.zy*flatN.x+panel.xz*flatN.y+panel.xy*flatN.z);
              vec2 scaled=plane*vec2(.218,.38);
              float wear=fract(52.982*fract(dot(floor(scaled),vec2(.06711,.00584))));
              vec2 cell=abs(fract(scaled)-.5);
              float rim=max(cell.x,cell.y);
              float pix=max(.001,length(fwidth(scaled)));
              float grout=(1.-smoothstep(.09,.61,pix))*smoothstep(.486-pix,.486+pix,rim);
              float grain=fract(52.982*fract(dot(floor(plane*295.),vec2(.06711,.00584))));
              diffuseColor.rgb*=.86+.18*wear-.46*grout+.094*grain*(1.-smoothstep(.003,.019,pix));`);
          };
        }
        const mesh=new T.InstancedMesh(geo,material,records.length);
        records.forEach(([mat,c],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,c);});
        mesh.computeBoundingSphere();
        parent.add(mesh);
      }
    }
  };
}

function label(parent,title,sub,c,x,y,z,w,h,angle=0) {
  const canvas=document.createElement('canvas');
  canvas.width=1024; canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#091521';ctx.fillRect(0,0,1024,256);
  ctx.fillStyle='#'+c.toString(16).padStart(6,'0');
  ctx.fillRect(0,0,12,256);ctx.fillRect(0,0,1024,7);
  for(let i=0;i<6;i++)ctx.fillRect(922+i*14,183,7,36);
  ctx.font='bold 44px monospace';ctx.fillText(sub.toUpperCase(),42,213,844);
  ctx.font='bold 96px sans-serif';ctx.fillStyle='#f7f8f4';
  ctx.fillText(title.toUpperCase(),36,128,946);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
  const sign=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
  sign.position.set(x,y,z);sign.rotation.y=angle;
  parent.add(sign);
}

function station(p) {
  const rng=new Rng(p.seed), obj=new T.Group(), rotor=new T.Group(), core=new T.Group();
  obj.add(core);core.add(rotor);
  core.rotation.set(-.16,.24,0);
  const {box,lit,pipe,rock,finish}=yard(core), k=p.colour;
  function block(x,y,z,w,h,d,paint=slate){
    box(iron,x,y,z,w,h,d);
    box(paint,x,y+2,z+1,w*.965,h*.94,d+4);
    for(let s of [-1,1]) {
      box(black,x,y+s*h*.26,z+d/2+4,w*.96,6,2);
      for(let i=0;i<w-5;i+=6)if(rng.next()>.22)
        lit(rng.next()<.3?warm:cool,x-w/2+i+4,y+s*h*.26,z+d/2+5.2,3.5,1.8,.7);
      box(iron,x+s*w*.41,y,z,w*.035,h+6,d+11);
    }
    for(let i=0;i<12;i++)box(i%2?iron:bone,x+rng.range(-w*.4,w*.4),y+h*.5,z+rng.range(-d*.4,d*.4),rng.range(2,14),rng.range(4,15),rng.range(3,15));
  }
  function aerial(x,y,z,h){
    pipe(iron,x,y+h/2,z,1.9,h);
    for(let j=1;j<5;j++)pipe(j%2?bone:brass,x,y+h*j*.16,z,3.3,6);
    lit(red,x,y+h,z,3,4,3);
  }
  function sail(x,y,z,n) {
    box(slate,x,y,z,7,n*34+18,7);
    for(let i=0;i<n;i++) for(let s of [-1,1]){
      const u=x+s*25,v=y+(i-(n-1)/2)*34;
      box(bone,u,v,z,43,32,2);
      box(0x183361,u,v,z+1.1,42,31,1);
      for(let j=-2;j<=2;j++)box(0x667da5,u+j*7,v,z+1.7,.44,31,.5);
    }
  }
  if(p.id==='arc'){
    const ring=yard(rotor);
    for(const [radius,depth,count] of [[284,86,84],[224,33,72]]) {
      for(let i=0;i<count;i++){
        const a=tau*i/count, x=Math.cos(a), y=Math.sin(a), seg=tau*radius/count;
        const panel=(rad,z,w,h,d,c,lit=false)=>ring[lit?'lit':'box'](c,rad*x,rad*y,z,w,h,d,0,0,a);
        panel(radius,0,32,seg*1.02,depth,iron);
        panel(radius,2,28,seg*.955,depth+4,i%7===0?brass:bone);
        panel(radius,depth/2+4,12,seg,3,black);
        for(let j=-1;j<=1;j++)panel(radius+j*3.7,depth/2+6,1.45,rng.range(7,seg),1,rng.next()<.7?warm:cool,true);
        panel(radius-15,depth/2+3,2,seg*.97,3,k,true);
        if(i%3===0)panel(radius+18,0,9,5,depth+11,slate);
        if(i%7===0)panel(radius+28,0,19,13,depth*.49,iron);
      }
    }
    for(let i=0;i<6;i++){
      const a=tau*i/6,x=Math.cos(a),y=Math.sin(a);
      ring.box(slate,x*142,y*142,0,272,22,22,0,0,a);
      for(let j of [-1,1])ring.box(bone,x*141-y*j*13,y*141+x*j*13,9,260,4,12,0,0,a);
      ring.lit(k,x*143,y*143,12,221,2,2,0,0,a);
      ring.box(iron,x*250,y*250,0,106,32,60,0,0,a);
    }
    ring.finish();
    for(let i=0;i<8;i++)pipe(i%2?bone:slate,0,0,-120+i*30,i%2?65:71,30,Math.PI/2);
    box(iron,0,0,-155,850,22,29);
    for(const s of [-1,1])for(let j=0;j<2;j++)sail(s*(347+j*96),0,-143,9-j*3);
    block(0,0,114,138,83,57);
    for(let x=-2;x<=2;x++)aerial(x*13,42,114,rng.range(26,82));
  } else if(p.id==='ward'){
    block(0,0,0,362,98,189);
    for(let i=0;i<5;i++)block(0,65+i*32,-22,169-i*23,35,103-i*11,i%2?iron:slate);
    block(0,228,-22,134,48,68,bone);
    for(let i=-4;i<=4;i++)aerial(i*12,253,-22,rng.range(33,108));
    for(const s of [-1,1]){
      for(let j=0;j<3;j++){
        const x=s*(184+j*84);
        block(x,-15,-52,81,79,264-j*70,j%2?slate:bone);
        block(x,-107,36,50,157,60,iron);
        box(brass,x,-191,15,53,14,100);
        for(let dir of [-1,1])box(iron,x+dir*20,-112,187,13,12,279);
        for(let i=0;i<6;i++)lit(k,x,-105,95+i*34,46,2,2);
        aerial(x,26,-66,38);
      }
      sail(316*s,84,-118,4);
      box(iron,s*96,-107,0,130,26,72,0,0,-s*.86);
    }
    block(0,-155,0,104,88,125);
    block(0,0,124,193,70,77);
    for(let i=0;i<15;i++)lit(k,(i-7)*11,-34,166,6,3,2);
  } else {
    for(let i=0;i<115;i++){
      const r=rng.range(34,138), x=rng.range(-287,287);
      rock(rng.pick([0x4e423d,0x60504b,0x3d3537,0x54433b]),x,rng.range(-126,63)+x*.19,
        rng.range(-124,-38),r,r*rng.range(.5,1.25),r,rng.next(),rng.next(),rng.next());
    }
    for(let i=0;i<15;i++){
      const x=(i-7)*38,h=rng.range(71,202),y=x*.19+18;
      block(x,y+h/2,7,36,h,63,i%3===0?brass:iron);
      aerial(x,y+h,11,rng.range(22,66));
      lit(k,x+6,y+h/2,46,3,h*.9,3);
      const z=100+rng.range(-14,35);
      for(let j=0;j<5;j++)pipe(j===2?k:slate,x,-54+x*.19-j*19,z,16,19);
      box(slate,x,-46+x*.19,z-35,8,16,94);
      lit(k,x,-150+x*.19,z,18,4,19);
    }
    for(let i=0;i<4;i++)block(-185+i*122,2,116,119,70,94,i%2?iron:slate);
    for(const s of [-1,1])sail(s*228,25,137,4);
  }
  const face=p.id==='arc'?145:p.id==='ward'?165:167;
  label(core,p.name,p.sign+'   //   0'+(p.id==='arc'?1:p.id==='ward'?2:3),k,0,4,face+6,111,28);
  box(black,0,-48,face,77,38,24);
  for(let i of [-1,1]){
    lit(k,i*36,-48,face+13,2,32,2);
    lit(k,0,-48+i*16,face+13,73,2,2);
    box(slate,42*i,-73,face+42,9,10,142);
    for(let j=0;j<7;j++)lit(cool,42*i,-67,face+j*17,5,2,6);
  }
  finish();
  return {obj,rotor};
}

const desks=[-3.25,3.25];
export const cabin = [0,35,690];
function hall(port,net) {
  const parent=new T.Group(),{box,lit,pipe,finish}=yard(parent);
  const c=port.colour, wall=port.id==='arc'?0xb1b9b7:port.id==='veil'?0x744337:slate;
  const long=port.id==='ward', den=port.id==='veil', market=port.id==='arc';
  const lamps=den?0xff764f:long?0xb5dbff:0xfcf4de;
  box(black,0,-.14,0,16,.24,14);
  box(black,0,4.47,0,16,.26,14);
  for(let i=-6;i<=6;i++)for(let j=-5;j<=5;j++)
    box(den?((i+j)%3?0x28222b:0x342c31):long?(Math.abs(i)<=1?0x212f44:0x384652):((i+j)%3?0x616865:0x58635f),i*1.2,-.05,j*1.26,1.187,.1,1.248);
  for(let i=-4;i<=4;i++){
    box(slate,i*1.8,4.32,0,1.75,.14,14);
    box(iron,i*1.8,4.2,0,.72,.16,14);
    for(let j=-2;j<=2;j++)lit(i%2?lamps:den?c:cool,i*1.8,4.10,j*2.65,den?.055:.22,.04,2.3);
  }
  box(wall,0,2.15,6.8,16,4.3,.36);
  box(black,0,1.62,6.54,3.7,3.24,.33);
  label(parent,'Airlock','O   /   Departures',c,0,3.56,6.56,2.37,.58,Math.PI);
  for(const s of [-1,1]){
    const x=s*7.43;
    if(den) {
      // A refitted dry dock. Reused pipework, drop lamps, chained shutters.
      for(let i=0;i<5;i++)pipe(i%2?brass:iron,s*(.35+i*.24),3.85,0,.105,13.3,Math.PI/2);
      for(let i=0;i<=5;i++) {
        const a=s*(1.77+i*.71);
        pipe(iron,a,3.72,1.1,.029,1.1);
        pipe(black,a,3.17,1.1,.245,.18);
        lit(i%3?0xff8656:c,a,3.058,1.1,.36,.063,.36);
        box(black,s*6.8,.44,i*1.7-4.8,.48,.88,1.4);
      }
      for(let i=0;i<12;i++)box(brass,s*(.47+i*.23),.015,2.13,.119,.018,.249,0,s*.6);
    } else if(market) {
      // The exchange keeps citrus and tall fronds under the grow lights.
      for(let j of [-1,1]){
        const px=s*6.61,pz=j*4.23;
        pipe(iron,px,.39,pz,.52,.78);
        pipe(brass,px,.8,pz,.54,.08);
        for(let i=0;i<17;i++) {
          const a=i*2.4, h=1.1+.082*i;
          box(i%2?0x508848:0x295e40,px+.23*Math.sin(a),.78+h/2,pz+.23*Math.cos(a),.17,h,.044,.25,a,.18);
        }
      }
      for(let j=-2;j<=2;j++){
        box(brass,s*(3.25+j*.49),.018,3,.47,.018,.074);
        box(iron,s*(3.25+j*.49),.018,3.1,.47,.018,.064);
      }
    }else{
      for(let j=0;j<6;j++){
        box(brass,s*1.06,.015,3-j*1.4,.065,.017,.56,0,-s*.82);
        box(brass,s*1.06,.015,3.58-j*1.4,.065,.017,.56,0,s*.82);
      }
      for(let j=0;j<4;j++){
        box(black,s*6.78,1.98,-3+j*2,.24,3.35,.68);
        lit(c,s*6.63,2.5,-3+j*2,.043,1.6,.059);
      }
    }
    box(wall,x,2,0,.34,4.5,14);
    box(slate,s*.78,1.43,6.28,1.54,2.86,.21);
    lit(c,s*1.59,1.43,6.14,.045,2.86,.045);
    lit(c,s*1.38,.008,0,.045,.014,13);
    for(let i=-3;i<=3;i++){
      const z=i*2;
      box(iron,x*.94,2.18,z,.36,4.34,.34);
      box(slate,x*.86,3.69,z,.32,1.94,.32,0,0,s*.84);
      box(black,x*.98,1.63,z+.97,.26,.94,1.76);
      for(let j=0;j<9;j++)lit(j===1?c:cool,x*.956,1.33+j*.075,z+.59,.03,.015,.67+.24*Math.sin(j*92));
      pipe(brass,x*.91,.22,z,.09,2,Math.PI/2);
    }
    for(let i=0;i<2;i++){
      box(iron,s*(5.6+i*.78),.54,5, .75,1.08,1);
      box(wall,s*(5.6+i*.78),.54,4.47,.62,.84,.074);
      lit(c,s*(5.6+i*.78),.81,4.42,.24,.045,.05);
    }
  }
  for(let i=-2;i<=2;i++){
    const x=i*3.25;
    box(iron,x,2.15,-6.76,.15,4.4,.28);
    for(const s of [-1,1])box(slate,x+s*.22,3.85,-6.76,.18,1.2,.32,0,0,s*.65);
  }
  box(wall,0,.19,-6.77,15,.46,.4);
  for(let j=0;j<2;j++)pipe(slate,0,.72+j*.24,-6.4,.036,14,0,0,Math.PI/2);
  if(market){
    for(let i=0;i<40;i++){
      const a=i*tau/40;
      box(brass,3.5*Math.cos(a),3.79,3.5*Math.sin(a),.33,.17,.6,0,-a);
      lit(c,3.5*Math.cos(a),3.68,3.5*Math.sin(a),.19,.05,.44,0,-a);
    }
  }
  if(long)label(parent,net.c.nation.name,'Naval district  /  02',c,0,3.53,-3.87,2.42,.62);
  const names=port.id==='veil'?['Contraband',net.c.cartel]:long?['Quartermaster',net.c.court]:['Freight',net.c.party];
  desks.forEach((x,i)=>{
    box(black,x,.48,-.72,2.82,.96,.8);
    box(wall,x,.98,-.72,2.96,.095,.94);
    box(iron,x,.48,-.29,2.6,.69,.07);
    lit(c,x,.81,-.242,2.58,.045,.016);
    for(let j=-1;j<=1;j++)box(slate,x+j*.83,.42,-.244,.81,.58,.025);
    label(parent,names[i],i===0?'01    /    Cargo':'02    /    Delegation',c,x,2.97,-1.26,3.3,.83);
    for(let s of [-1,1])pipe(iron,x+s*1.2,3.78,-1.29,.04,1.18);
    for(let q=0;q<3;q++){
      const px=x+.88+q*.075;
      box(iron,px,1.07+q*.07,-.6,.31,.062,.26,0,q*.14);
      lit(c,px,1.07+q*.07,-.46,.14,.014,.024);
    }
    for(let j=0;j<3;j++)for(let k=0;k<7;k++)
      box(k%3?slate:iron,x-.21+k*.061,1.04,-1.04+j*.06,.05,.03,.05);
    const monitor=x-.94;
    box(black,monitor,1.22,-.62,.69,.43,.061,-.28);
    for(let j=0;j<6;j++)lit(j===1?warm:c,monitor-.05,1.09+j*.049,-.58-(j-3)*.014,.34+.16*Math.cos(j),.018,.01,-.28);
    if(den)for(let h=0;h<3;h++)for(let j=0;j<=2-h;j++){
      box(h===1?brass:slate,x-1+j*.81,.37+h*.76,-5,.79,.74,1.2);
      box(iron,x-1+j*.81,.37+h*.76,-4.38,.64,.55,.06);
    }
    if(long)for(let s of [-1,1]){
      box(iron,x+s*.96,1.87,-5.8,.67,3.74,.21);
      box(c,x+s*.96,1.87,-5.68,.11,3.52,.02);
      box(brass,x+s*.96,2.16,-5.66,.39,.39,.04,0,0,.785);
    }
  });
  finish();return parent;
}

function staff(net,p) {
  const roster=p.id==='arc'?['broker','organiser','loader','guard']:p.id==='ward'?['marshal','ruler','guard','delegate']:['runner','cartel','guard','loader'];
  return roster.map((key,i)=>{
    const person=net.people[key];
    const role=i<2?(key==='runner'?'cartel':key):p.id==='veil'?'cartel':p.id==='arc'?'broker':'marshal';
    return {person,id:person.id+'@'+p.id,age:person.age,badge:insignia(net.c,role,null,key==='cartel'),
      facing:0,pose:'stand',moving:false,task:i===0?'ledger':i===1?'caucus':'passenger'};
  });
}

export class Quays {
  constructor(net,scene) {
    this.net=net; this.scene=scene; this.models=new Map(); this.time=0;
    this.halls=new Map();
  }
  board(p) {
    if(!this.halls.has(p))this.halls.set(p,hall(p,this.net));
    const room=this.halls.get(p);
    this.scene.add(room);
    this.deck={p,room,actors:staff(this.net,p),x:0,z:4.62,yaw:0,pitch:0,bob:0};
  }
  leave() {
    this.deck?.room.removeFromParent();this.deck=null;
  }
  look(dx,dy) {
    if(!this.deck)return;
    this.deck.yaw-=dx*.0023;
    this.deck.pitch=clamp(this.deck.pitch-dy*.0023,-1.26,1.26);
  }
  walk(dt,keys) {
    const d=this.deck, ax=Number(keys.has('KeyD'))-Number(keys.has('KeyA')),
      az=Number(keys.has('KeyS'))-Number(keys.has('KeyW'));
    d.yaw+=dt*1.6*(Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight')));
    const stride=(keys.has('ShiftLeft')?4.1:2.55)*dt/Math.max(1,Math.hypot(ax,az));
    const co=Math.cos(d.yaw),si=Math.sin(d.yaw);
    const clear=(x,z)=>Math.abs(x)<6.37 && z>-3.26 && z<5.68 && Math.hypot(x-5.62,z+2.97)>.68 &&
      !desks.some(u=>Math.abs(x-u)<1.76 && z<.1 && z>-2.24) &&
      !(Math.abs(x)>5 && z>4.11) && !(d.p.id==='arc' && Math.abs(x)>5.86 && z>3.45);
    const x=d.x+(ax*co+az*si)*stride,z=d.z+(az*co-ax*si)*stride;
    const x0=d.x,z0=d.z;
    if(clear(x,d.z))d.x=x;
    if(clear(d.x,z))d.z=z;
    const prev=d.bob;
    d.bob+=Math.hypot(d.x-x0,d.z-z0)*4.3;
    return Math.floor(prev/Math.PI)!==Math.floor(d.bob/Math.PI);
  }
  clerk() {
    const d=this.deck;
    return d?.actors.slice(0,2).find((a,i)=>Math.hypot(desks[i]-d.x,d.z+.76)<2.48 && d.z>=0);
  }
  camera(camera,toRender) {
    const d=this.deck;
    const pos=d.p.pos.map((v,i)=>v+cabin[i]);
    d.room.position.set(...toRender(...pos));
    const v=d.room.position;
    camera.position.set(v.x+d.x,v.y+1.64+.024*Math.sin(d.bob),v.z+d.z);
    camera.rotation.set(d.pitch,d.yaw,0,'YXZ');
    camera.updateMatrixWorld();
    return d.actors.map((a,i)=>{
      const u=(this.time+i*9)%20, t=Math.min(1,Math.max(0,(u%10-1)/8));
      const x=i<2?desks[i]:i===2?(u<10?1:-1)*(t-.5)*10:5.62;
      const z=i<2?-1.53:i===2?-3.97:-2.97;
      a.pos=[v.x+x,v.y,v.z+z]; a.elapsed=this.time;
      a.moving=i===2 && t>0 && t<1;
      a.facing=i===0?0:i===1?clamp(Math.atan2(d.x-x,d.z-z),-.46,.46):i===2?(a.moving?(u<10?1:-1)*1.57:0):-1.12;
      if(i===1)a.exchange={gesture:.36+.33*Math.sin(this.time*1.7),beat:this.time,nod:.25*Math.sin(this.time*2)};
      return a;
    });
  }
  update(dt,pos,toRender) {
    this.time+=dt;
    for(const p of this.net.ports){
      const near=pos && Math.hypot(...pos.map((v,i)=>v-p.pos[i]))<24000;
      if(!near){this.models.get(p)?.obj.removeFromParent();continue;}
      if(!this.models.has(p)) this.models.set(p,station(p));
      const {obj,rotor}=this.models.get(p);
      if(!obj.parent)this.scene.add(obj);
      obj.position.set(...toRender(...p.pos));
      rotor.rotation.z=this.time*.045;
    }
  }
  traffic(pos,toRender) {
    const list=[];
    for(const [p,m] of this.models){
      if(!m.obj.parent)continue;
      for(let i=0;i<7;i++){
        const u=(this.time/34+i*.147)%1, sign=i%2?1:-1;
        const x=(u-.5)*2380*sign,y=-91+i*41,z=320+35*i+129*Math.sin(6.28*u);
        list.push({id:p.id+'-tug'+i,model:i%3?'courier':'freighter',colour:i,c:toRender(p.pos[0]+x,p.pos[1]+y,p.pos[2]+z),
          facing:sign*1.57-sign*.33*Math.cos(tau*u),thrust:.62,ground:90000,vac:1,gear:0});
      }
    }
    return list;
  }
}
