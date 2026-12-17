import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function yard(scene){
  scene.background=new T.Color(0xb3cddc);
  scene.fog=new T.FogExp2(0xabc3ce,.027);
  const hemi=new T.HemisphereLight(0xd4edff,0xb29d94,1.85);
  const sun=new T.DirectionalLight(0xffe2be,3.5);
  sun.position.set(-8,12,7);
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.5,far:39});
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.012;sun.shadow.bias=-.00022;
  scene.add(hemi,sun);
  const rim=new T.DirectionalLight(0xb4e4ff,1.25);rim.position.set(7,3,-3);scene.add(rim);
  const boxes=[];
  function box(x,y,z,w,h,d,col,tilt=0) {
    const b=new T.BoxGeometry(w,h,d).rotateX(tilt).translate(x,y,z);
    const c=new T.Color(col), colors=new T.BufferAttribute(new Float32Array(b.attributes.position.count*3),3);
    for(let i=0;i<colors.count;i++)colors.setXYZ(i,c.r,c.g,c.b);
    b.setAttribute('color',colors);boxes.push(b);
  }
  function label(x,y,z,text,w,side=-1){
    const c=document.createElement('canvas');c.width=1024;c.height=256;
    const a=c.getContext('2d');a.fillStyle='#e5e0d4';a.font='900 205px Helvetica';a.textAlign='center';a.fillText(text,512,205,995);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const mesh=new T.Mesh(new T.PlaneGeometry(w,w/4),new T.MeshBasicMaterial({map:tex,transparent:true}));
    mesh.rotation.y=side*Math.PI/2;mesh.position.set(x,y,z);scene.add(mesh);
  }
  const steel=0x43545e, dark=0x263540, orange=0xcd5729, ochre=0xd99a38;
  for(let x=-8;x<=8;x++)for(let z=-6;z<=10;z++){
    box(x*2,-.096,z*2,1.99,.19,1.99,[0x7a878a,0x737f85,0x778388][Math.abs(z*13+x)%3]);
  }
  for(let side of [-1,1]){
    for(let k=-2;k<4;k++){
      const z=k*5;
      box(side*9,2.6,z,3,5.2,4.96,k%3?steel:0x94624a);
      box(side*7.44,2.7,z, .18,4.9,4.53,k%3?0x63767d:orange);
      box(side*7.28,2.6,z-2.31,.36,5.25,.29,dark);
      box(side*7.32,.55,z,.18,1.09,4.6,dark);
      box(side*7.29,3.96,z,.22,.14,4.7,ochre);
      box(side*7.26,4.55,z,.15,.8,4.53,dark);
      for(let j=-2;j<=2;j++)box(side*7.16,4.57,z+j*.87,.15,.67,.79,0x84a5b1);
      for(let j=0;j<5;j++)box(side*7.22,1.71+j*.12,z-1.13,.26,.069,1.35,steel);
      label(side*7.28,3.13,z,'BAY  0'+(k+3),3.72,-side);
      box(side*7.3,5.25,z,.9,.19,4.99,dark);
      box(side*7.38,5.88,z,.075,.065,5,ochre);
      for(let j=-2;j<=2;j++)box(side*7.38,5.52,z+j,.07,.8,.07,steel);
    }
    for(let z=-9;z<14;z+=6){
      box(side*5.95,.69,z,1.6,1.38,2.8,0x465b60);
      for(const u of [-1,1])box(side*5.95,.69,z+u*1.05,1.66,1.46,.13,ochre);
      box(side*5.08,.94,z,.06,.41,1.32,dark);
    }
    for(let i=-3;i<4;i++){
      box(side*5.06,.005,i*3,.09,.008,2.91,ochre);
      box(side*1.41,.004,i*3,.055,.008,2.2,0xc6c4ac);
      for(let j=-1;j<=1;j++)box(side*4.78,.008,i*3+j*.51,.38,.008,.18,ochre);
    }
  }
  for(let j=-4;j<=4;j++) {
    const h=6+Math.cos(j*43)*3;
    box(j*3,h/2,16,2.98,h,3,steel);
    for(let k=1;k<h;k++)box(j*3,k,14.49,2.6,.43,.09,dark);
    box(j*5,8,32,4,14+10*Math.cos(27*j),5,steel);
  }
  box(0,5.2,11.5,15,1.1,1.33,dark);
  box(0,5.47,10.78,14,.15,.14,orange);
  for(let j=-4;j<=4;j++)box(j*1.62,4.8,10.8,.81,.1,.1,0xf9e0ae);
  for(const side of [-1,1])box(side*6,2.4,11.5,.52,4.8,.84,steel);
  const mesh=new T.Mesh(mergeGeometries(boxes),new T.MeshStandardMaterial({vertexColors:true,roughness:.82}));
  mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
  for(const b of boxes)b.dispose();
}

export function sentry(scene) {
  const g=new T.Group(), shell=new T.Group();g.add(shell);
  function block(x,y,z,w,h,d,c) {
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:c,roughness:.5,metalness:.25}));
    m.position.set(x,y,z);m.castShadow=true;shell.add(m);return m;
  }
  block(0,0,0,.48,.6,.35,0x243342);
  block(0,.03,-.159,.4,.47,.12,0xc95428);
  block(0,.46,0,.31,.28,.32,0x3b4650);
  const eye=block(0,.48,-.17,.26,.052,.03,0xff6633);
  eye.material.emissive.setHex(0xff3300);
  for(const s of [-1,1]){
    block(.314*s,.17,0,.14,.31,.45,0xf5bb65);
    block(s*.26,-.24,0,.11,.42,.25,0x364756).rotation.z=s*.36;
    block(s*.16,-.45,0,.075,.42,.12,0x232b38);
    block(s*.16,-.65,0,.17,.11,.29,0x405161);
  }
  for (const s of [-1,1]) {
    const rotor=new T.Mesh(new T.TorusGeometry(.143,.026,6,20),new T.MeshStandardMaterial({color:0x283441}));
    rotor.position.set(s*.38,.12,0);rotor.rotation.y=Math.PI/2;shell.add(rotor);
    block(s*.165,.04,-.24,.026,.42,.025,0xf1c686);
    for(let j=-1;j<=1;j++)block(s*.325,.175+j*.069,-.234,.088,.027,.028,0x1b2833);
  }
  block(0,.46,-.164,.29,.138,.012,0x0a151f);
  for(const r of [.086,.122]) {
    const ring=new T.Mesh(new T.TorusGeometry(r,.01,6,24),new T.MeshBasicMaterial({color:0xffd7a8}));
    ring.position.set(0,.03,-.223);shell.add(ring);
  }
  shell.scale.set(.83,.9,.8);
  const trail=block(0,-.4,0,.19,.23,.19,0x4dcce9);
  trail.material.emissive.setHex(0x139fb8);
  scene.add(g);
  return {g,shell,eye};
}
