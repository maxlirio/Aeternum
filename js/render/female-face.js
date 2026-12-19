import * as T from 'three';
import {hashStr} from '../core/hash.js';
import mesh from '../../assets/outfits/face-f.json' with {type:'json'};

// Head and neck from Blender Studio Human Base Meshes 1.4.1,
// GEO-body_female_realistic. Coordinates relative to the head joint in metres.
const ease=T.MathUtils.smoothstep;
const bell=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
const indices=mesh.faces.flat();
// A pore field shared across the cast, with a few individually placed freckles.
// Frontal projection leaves the mouth free to deform with the face.
const complexions=new Map();
function complexion(seed){
  if(complexions.has(seed))return complexions.get(seed);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d'),data=ctx.createImageData(512,512);
  let state=seed+973;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  for(let i=0;i<data.data.length;i+=4){
    const v=242+Math.round((rand()+rand()-1)*16);
    data.data.set([v,v,v,255],i);
  }
  ctx.putImageData(data,0,0);
  for(let i=0;i<160+140*(seed%4);i++){
    const x=(rand()+rand()-1)*145,y=(rand()+rand()-1)*44;
    ctx.fillStyle='rgba(104,52,38,'+(.025+rand()*.29)+')';
    ctx.beginPath();ctx.arc(256+x,260+y,rand()*1.75+.38,0,2*Math.PI);ctx.fill();
  }
  const tex=new T.CanvasTexture(canvas);tex.anisotropy=4;
  complexions.set(seed,tex);return tex;
}
const sphere=new T.SphereGeometry(1,24,16);
export function femaleFace(actor,body){
  const head=actor.getObjectByName('head');
  for(const name of ['eye_l','eye_r','Cards_Lashes','Cards_Brows','Caruncle_gameL+Caruncle_gameR']){
    const node=actor.getObjectByName(name);
    if(node)node.visible=false;
  }
  // Keep the animated neck and the hands. Tailoring has already made this geometry private.
  const gilet = actor.getObjectByName('Gilet+Gilet_collar');
  const geo=body.geometry,p=geo.attributes.position,keep=[];
  const index=geo.index?.array||Array.from({length:p.count},(_,i)=>i);
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    const y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
    if(y>=.719)continue;
    // The gilet's long-sleeved undershirt covers these leftover skin panels.
    if(gilet && y>.2 && y<.60) {
      const side=Math.abs(p.getX(a)+p.getX(b)+p.getX(c))/3;
      if(side>.105 && side<.34)continue;
    }
    keep.push(a,b,c);
  }
  geo.setIndex(keep);
  const skin=new T.BufferGeometry();
  const vertices=new T.Float32BufferAttribute(mesh.points.flat(),3);
  const rgb=new T.Float32BufferAttribute(new Float32Array(vertices.count*3),3);
  skin.setIndex(indices);skin.setAttribute('position',vertices);skin.setAttribute('color',rgb);
  skin.setAttribute('uv',new T.Float32BufferAttribute(mesh.points.flatMap(([x,y])=>[.5+x/.208,.5+(y-.082)/.29]),2));
  const face=new T.Mesh(skin,new T.MeshStandardMaterial({vertexColors:true,roughness:.57,bumpScale:.00032}));
  face.castShadow=true;face.receiveShadow=true;face.name='ResidentFace';head.add(face);
  const iris=new T.MeshStandardMaterial(),dark=new T.MeshStandardMaterial({color:0x170f10});
  const whites=new T.MeshStandardMaterial({color:0xbeb3a5});
  const glint=new T.MeshBasicMaterial({color:0xffffff});
  function oval(mat,x,y,z,a,b,c){
    const node=new T.Mesh(sphere,mat);node.position.set(x,y,z);node.scale.set(a,b,c);head.add(node);return node;
  }
  const lashes=[],pupils=[],brows=[];
  // Blend the moving top of the neck into the collar.
  const neck=oval(new T.MeshStandardMaterial({roughness:.83}),0,-.025,-.022,.044,.052,.044);
  const teeth=oval(new T.MeshStandardMaterial({color:0xd2ba9e}),0,.037,.090,.014,.0022,.002);
  const mouth=oval(new T.MeshStandardMaterial({color:0x431a20}),0,.038,.088,.018,.001,.004);
  for(const s of [-1,1]){
    const x=s*.0328;
    oval(whites,x,.107,.06,.0134,.0134,.0134);
    const edgeIris=oval(dark,x,.107,.0717,.0065,.0065,.0017);
    const ring=oval(iris,x,.107,.0722,.0059,.0059,.0017);
    const pupil=oval(dark,x,.107,.0734,.0031,.0031,.001);
    const shine=oval(glint,x+.0018,.109,.0741,.00069,.00069,.00055);
    for(const node of [edgeIris,ring,pupil,shine])pupils.push({node,x:node.position.x,y:node.position.y});
    const edge=[ [.018,.106,.070],[.024,.109,.0716],[.031,.1107,.0737],[.038,.1108,.0728],[.045,.109,.069],[.052,.111,.066] ];
    const lidLine=new T.CatmullRomCurve3(edge.map(([x,y,z])=>new T.Vector3(s*x,y,z)));
    const lash=new T.Mesh(new T.TubeGeometry(lidLine,16,.00097,6,false),dark);
    head.add(lash);lashes.push(lash);
    const brow=[[.014,.125,.080],[.024,.128,.0785],[.037,.13,.074],[.046,.13,.070],[.055,.125,.063]];
    const path=new T.CatmullRomCurve3(brow.map(([x,y,z])=>new T.Vector3(x*s,y,z)));
    const shape=new T.TubeGeometry(path,18,.0028,7,false);
    const pos=shape.attributes.position;
    for(let i=0;i<pos.count;i++){
      const t=Math.floor(i/8)/18,c=path.getPointAt(t);
      const u=.88+.14*Math.sin(t*Math.PI)-.72*t**4;
      pos.setXYZ(i,c.x+(pos.getX(i)-c.x)*u,c.y+(pos.getY(i)-c.y)*u,c.z+(pos.getZ(i)-c.z)*u);
    }
    const browMesh=new T.Mesh(shape,new T.MeshStandardMaterial({color:0x392822}));
    head.add(browMesh);brows.push(browMesh);
  }
  const jaw=[],lids=[];
  let blinkTime=0,expression=0,asymmetry=0,gaze=0;
  function identify(agent){
    const pick=(salt,n)=>hashStr(salt,String(agent.id))%n;
    const base=new T.Color([0xb17354,0x955a41,0xd99a79,0x85503b,0xe1a987,0xc38a70][pick(431,6)]);
    const age=ease(agent.age||35,25,74);
    const nose=(pick(214,100)-50)/50,chin=(pick(991,100)-50)/50;
    const breadth=(pick(32,100)-50)/50;
    asymmetry=(pick(44,100)-50)/50;
    face.material.map=face.material.bumpMap=complexion(pick(123,12));
    const lip=new T.Color(0x9d3844).multiplyScalar(.63+base.r*.66);
    const flush=new T.Color(0xc55652).multiplyScalar(.48+base.r);
    const width=pick(633,101)*.002-.10,cheek=pick(432,100)*.00006-.0028;
    body.material.map=null;body.material.normalMap=null;body.material.aoMap=null;
    body.material.color.copy(base).multiplyScalar(.86);neck.material.color.copy(body.material.color);
    iris.color.setHex([0x284846,0x553622,0x34211c,0x3a5a67,0x484923][pick(4,5)]);
    jaw.length=lids.length=0;
    blinkTime=pick(733,340)/100;
    mesh.points.forEach(([x,y,z],i)=>{
      const a=Math.abs(x),mask=ease(z,.022,.074),lower=bell(y,.026,.045);
      const bridge=bell(a,0,.013)*bell(y,.077,.034)*mask;
      z+=.0042*nose*bridge+.003*chin*bell(y,.012,.019)*mask;
      x*=1+(width-.07)*lower+.14*breadth*bridge+.047*breadth*bell(y,.072,.019);
      y+=.004*chin*bell(y,.004,.024)*mask+.0016*asymmetry*Math.sign(x)*bell(y,.042,.018)*mask;
      const smileLine=bell(a,.017+.4*(.063-y),.0037)*bell(y,.044,.025);
      z-=.0023*age*mask*smileLine;
      const lid=bell(a,.033,.015)*bell(y,.107,.012)*ease(z,.047,.068);
      y+=(.107-y)*lid*.43;
      if(y<.005){const neck=1-ease(y,-.032,.005);y-=neck*.015;x*=1-neck*.21;z-=neck*.009;}
      z+=cheek*bell(a,.044,.022)*bell(y,.082,.019)*mask;
      const color=base.clone().multiplyScalar(.70+.30*ease(y,-.046,.025));
      color.lerp(flush,.28*bell(a,.047,.024)*bell(y,.077,.017)*mask);
      color.multiplyScalar(1-.42*bell(a,.033,.019)*bell(y,.114,.007)*mask);
      color.multiplyScalar(1-mask*(.21*age*smileLine+(.12+.22*age)*bell(a,.033,.022)*bell(y,.096,.005)));
      color.multiplyScalar(1-mask*(.55*bell(a,.008,.004)*bell(y,.063,.003)+.19*bell(a,.012,.008)*bell(y,.070,.01)));
      const lipArea=(1-ease(a,.017,.026))*ease(z,.076,.089);
      const seam=.038+.002*(a/.022)**2;
      color.lerp(lip,lipArea*(1-ease(Math.abs(y-seam),.004,.010)));
      color.multiplyScalar(1-.65*lipArea*bell(y,seam,.0015));
      color.multiplyScalar(1-.18*bell(a,.034,.03)*bell(y,.126,.009)*mask);
      rgb.setXYZ(i,color.r,color.g,color.b);
      vertices.setXYZ(i,x,y,z);
      if(lid>.008)lids.push({i,x,y,z,lid});
      if(y<.058&&z>.012)jaw.push({i,x,y,z,lipArea,w:ease(z,.012,.084)*(1-ease(y,.038,.041))});
    });
    skin.computeVertexNormals();vertices.needsUpdate=rgb.needsUpdate=true;
  }
  function speak(m,dt=0){
    blinkTime+=dt;
    const blink=bell(blinkTime%3.77,2.95,.062);
    const look=Math.sin(blinkTime*1.37+asymmetry)>.82?.00145:Math.sin(blinkTime*2.4)<-.8?-.001:0;
    gaze+=(look-gaze)*Math.min(1,dt*19);
    for(const {node,x,y} of pupils){
      node.position.x=x+gaze;node.position.y=y+.00036*Math.sin(blinkTime*2);
      node.visible=blink<.73;
    }
    expression+=((m?.open||0)-expression)*Math.min(1,dt*6.1);
    for(const [i,brow] of brows.entries()){
      brow.position.y=.0028*expression+.0009*asymmetry*(i?1:-1)+.0005*Math.sin(blinkTime*2.35);
    }
    for(const {i,x,y,z,lid} of lids)vertices.setXYZ(i,x,y+(.106-y)*Math.min(1,lid*2.7)*blink,z+.0039*lid*blink);
    for(const lash of lashes)lash.position.y=-.005*blink;
    const open=(m?.open||0)*.80,round=(m?.round||0)*Math.min(1,open*4);
    for(const {i,x,y,z,w,lipArea} of jaw)vertices.setXYZ(i,x*(1-.18*round*lipArea),y-.0105*open*w+.0016*expression*bell(Math.abs(x),.021,.009)*lipArea,z+.004*lipArea*round-.002*w*open);
    teeth.visible=open>.32;
    teeth.position.z=.090+.003*round;
    teeth.position.y=.038-.002*open;
    teeth.scale.x=.013-.004*round;
    mouth.position.y=.038-.005*open;mouth.position.z=.088+.003*round;
    mouth.scale.y=.001+.006*open;mouth.scale.x=.016-.004*round;
    vertices.needsUpdate=true;
  }
  return Object.assign(identify,{speak});
}
