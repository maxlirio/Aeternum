import * as THREE from 'three';

const metal = new THREE.MeshStandardMaterial({color:0x485565,roughness:.32,metalness:.7});
const rubber = new THREE.MeshStandardMaterial({color:0x121921,roughness:.8});
const warm = new THREE.MeshBasicMaterial({color:0xffac53});
const cool = new THREE.MeshBasicMaterial({color:0xa4ffeb});
const panels = [];
function display(k) {
  if (panels[k]) return panels[k].material;
  const c=document.createElement('canvas'); c.width=512; c.height=256;
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=4;
  const material=new THREE.MeshBasicMaterial({map,toneMapped:false});
  panels[k]={g:c.getContext('2d'),material};
  return material;
}

// Frames, glareshields and recessed displays sit in ship space. The side
// instruments wrap around the eye so they remain readable at a bank.
export function consoleParts(E) {
  const out=[], origin=new THREE.Vector3(...E);
  function box(parent,material,x,y,z,w,h,d) {
    const part=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  }
  for (let k=0;k<3;k++) {
    const a=(1-k)*.493, r=.772;
    const pod=new THREE.Group();
    pod.position.copy(origin).add(new THREE.Vector3(r*Math.sin(a),k===1?-.339:-.311,r*Math.cos(a)));
    pod.rotation.set(-.47,a+Math.PI,0,'YXZ');
    box(pod,rubber,0,0,-.06,.382,.253,.115);
    box(pod,metal,0,0,0,.375,.209,.01);
    box(pod,rubber,0,0,.007,.364,.199,.012);
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(.322,.161),display(k));
    panel.position.z=.014; pod.add(panel);
    box(pod,rubber,0,.117,.012,.394,.024,.098);
    box(pod,metal,0,.112,.061,.389,.009,.004);
    for (const sign of [-1,1]) {
      for (let i=0;i<5;i++) box(pod,i===0 ? (sign===1?cool:warm) : metal,sign*.173,.06-i*.029,.016,.011,.017,.012);
      const dial=new THREE.Mesh(new THREE.CylinderGeometry(.014,.016,.019,16),metal);
      dial.rotation.x=Math.PI/2; dial.position.set(sign*.169,-.091,.024); pod.add(dial);
      box(pod,warm,sign*.169,-.085,.035,.002,.009,.002);
    }
    out.push(pod);
  }
  for (const side of [-1,1]) {
    const frame=new THREE.Group(); frame.position.copy(origin); out.push(frame);
    const brace=(a,b,w,d,mat)=>{
      const delta=b.clone().sub(a);
      const m=box(frame,mat,0,0,0,w,delta.length(),d);
      m.position.lerpVectors(a,b,.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
    };
    const foot=new THREE.Vector3(side*.555,-.31,.54), knee=new THREE.Vector3(side*.694,.17,.747);
    const corner=new THREE.Vector3(side*.394,.395,.835), top=new THREE.Vector3(0,.424,.86);
    for (const [a,b] of [[foot,knee],[knee,corner],[corner,top]]) {
      brace(a,b,.059,.056,rubber);
      const offset=new THREE.Vector3(0,0,-.031);
      brace(a.clone().add(offset),b.clone().add(offset),.028,.009,metal);
      brace(a.clone().lerp(b,.15).addScaledVector(offset,1.24),a.clone().lerp(b,.32).addScaledVector(offset,1.24),.005,.005,cool);
    }
    box(frame,rubber,side*.651,-.463,.727,.263,.39,.17);
    box(frame,metal,side*.65,-.263,.728,.262,.012,.166);
    box(frame,rubber,side*.595,-.225,.61,.14,.15,.18);
    for (let i=0;i<4;i++) box(frame,i===0?warm:metal,side*.549,-.173-i*.023,.517,.038,.01,.009);
  }
  for (const p of out) p.traverse(m=>{m.frustumCulled=false; m.userData.own=true;});
  return out;
}
const aqua='#75f5df',white='#e6f7ff',orange='#ffb35c';
export function cockpitReadout(f) {
  const heading=(f.facing*180/Math.PI+360)%360, lift=Math.round(f.hover*100);
  for (const [k,{g,material}] of panels.entries()) {
    const label=(text,x,y,s=22,col=white)=>{
      g.fillStyle=col;g.font='bold '+s+'px Menlo, monospace';g.fillText(text,x,y);
    };
    const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
    rect(0,0,512,256,'#06141e');
    for (let x=0;x<512;x+=32) rect(x,0,1,256,'#15303b');
    for (let y=0;y<256;y+=32) rect(0,y,512,1,'#15303b');
    if (k===1) {
      g.save(); g.translate(256,131);g.beginPath();g.arc(0,0,117,0,2*Math.PI);g.clip();
      g.rotate(-f.roll);g.translate(0,f.pitch*182);
      rect(-130,-450,260,450,'#185175');rect(-130,0,260,450,'#734433');rect(-130,-2,260,4,white);
      for(let i=-5;i<=5;i++) if(i) rect(i%2?-24:-40,i*30,i%2?48:80,3,white);
      g.restore();
      rect(180,128,54,6,orange);rect(278,128,54,6,orange);rect(250,125,12,12,orange);
      label('KM/H',13,52,23,aqua); label(Math.round(f.airspeed*3.6),12,107,42);
      label('ALT M',385,52,23,aqua); const alt=f.altitude(); label(alt>99999 ? Math.round(alt/1000)+'K' : Math.round(alt),384,107,alt>9999?27:34);
      label('HDG',14,181,21,aqua);label(Math.round(heading)%360,14,224,35);
      label('G',392,181,21,aqua); label((f.gload||0).toFixed(1),392,224,32);
    } else if (k===0) {
      label('01   PROPULSION',18,36,25,aqua);
      const bars=[['POWER',Math.round(f.delivered*100)],['LIFT',lift],['CMD',Math.round(f.throttle*100)]];
      bars.forEach(([name,v],i)=>{
        const y=94+i*57;
        label(name,18,y,26); label(v+'%',389,y,30);
        for(let j=0;j<20;j++) rect(126+12*j,y-24,9,26,j*5<Math.abs(v)?v<0||j>16?orange:aqua:'#1b3943');
      });
    } else {
      label('03   '+String(f.ship.model || 'VESSEL').toUpperCase(),18,36,25,aqua);
      label(f.onGround?'ON GROUND':f.stall>.4?'STALL':f.vtol?'HOVER':'IN FLIGHT',18,96,43,f.stall>.4?orange:white);
      label('CLIMB',18,154,23,aqua); label(Math.round(f.vel[1])+' M/S',162,154,32);
      label('ASSIST',18,213,23,aqua);label(f.assist?'ENGAGED':'MANUAL',162,213,32,f.assist?white:orange);
      for(let i=-6;i<=6;i++) rect(422,132-i*14,i===0?71:46,9,Math.abs(f.vel[1]/5-i)<.6?orange:'#376076');
    }
    material.map.needsUpdate=true;
  }
}
