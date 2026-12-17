import * as T from 'three';
import {hashStr} from '../core/hash.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const bell=(v,c,s)=>Math.exp(-(((v-c)/s)**2));
const ease=T.MathUtils.smoothstep;

// Apply the same shape in bind space to the body, fabric, closures and equipment.
export function tailor(actor,outfit) {
  actor.traverse(m=>{
    if(!m.isSkinnedMesh)return;
    if(m.name==='Cards_Scalp'){m.visible=false;return;}
    m.geometry=m.geometry.clone();

    const p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      let x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      const side=Math.abs(x);
      if(y<.7){
        const core=1-ease(side,.145,.278);
        const waist=bell(y,.19,.157)*core, shoulder=bell(y,.5,.137)*ease(side,.035,.19)*(1-ease(side,.28,.58));
        const hip=bell(y,-.022,.149)*core;
        x*=1-.128*waist-.094*shoulder+.062*hip;
        z*=1-.082*waist+.046*hip;
        z+=.036*bell(y,.368,.108)*core*ease(z,-.012,.094);
        y-=.021*shoulder;
      }
      p.setXYZ(i,x,y,z);
    }
    p.needsUpdate=true;
  });
  const head=actor.getObjectByName('head');
  const type=['field','gilet','bomber','officer','crew','track'].indexOf(outfit);
  const bun=type===0||type===3, braid=type===4, bob=type===1||type===2;
  const geom=[];
  function lock(points,r,width=1){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const tube=new T.TubeGeometry(curve,14,r,7,false),pos=tube.attributes.position;
    for(let i=0;i<pos.count;i++){
      const t=Math.floor(i/8)/14,c=curve.getPointAt(t),k=(1-.97*t**5)*(.35+.65*ease(t,0,.19));
      pos.setXYZ(i,c.x+(pos.getX(i)-c.x)*k,c.y+(pos.getY(i)-c.y)*k,c.z+(pos.getZ(i)-c.z)*k);
    }
    tube.computeVertexNormals();
    geom.push(tube.scale(width,1,1));
  }
  function mass(x,y,z,w,h,d){
    geom.push(new T.SphereGeometry(1,24,16).scale(w,h,d).translate(x,y,z));
  }
  mass(0,.143,-.042,.102,.107,.111);
  mass(0,.179,-.006,.098,.073,.092);
  // Parted crown, swept behind the ears. Short locks frame the temples.
  for(const sign of [-1,1]){
    for(let i=0;i<19;i++){
      const a=i/19;
      lock([[.017,.181+.058*a,.077-.085*a],
        [.055*sign,.177+.042*a,.06-.035*a],
        [sign*(.083+.013*a),.139+.041*a,.021-.04*a],
        [sign*.089,.10+.028*a,-.057],
        [sign*.057,.072+.038*a,-.118]],.013);
      if(bob){
        const b=(i-9)/9;
        lock([[sign*.082,.168,-.02],[sign*(.093+.009*Math.cos(b)),.105,b*.068-.047],
          [sign*(.106+.007*b),.044,b*.078-.047],[sign*(.086+.012*b),-.026+.01*Math.sin(i*7),b*.079-.039]],.014);
      }
    }
    lock([[sign*.078,.153,.043],[sign*.081,.108,.03],[sign*.079,.064,.028]],.006);
  }
  for(const sign of [-1,1]){
    for(let i=0;i<15;i++){
      const t=i/15;
      lock([[.02,.204+.039*t,.062-.07*t],[sign*.049,.191+.028*t,.078-.043*t],
        [sign*(.072+.018*t),.155+.009*t,.062-.013*t],[sign*.087,.104,.047-.032*t],
        [sign*(.081+.021*t),bob?.018:.079,.038-.062*t],[sign*.074,bob?-.023-.02*t:.056,.019-.066*t]],.0055);
    }
  }
  // Sweep the fringe over the hairline from a side part.
  for(let j=0;j<25;j++){
    const t=j/24;
    lock([[.034,.196+.035*t,.075-.045*t],[.012,.175+.045*t,.091-.016*t],
      [-.031,.163+.043*t,.088-.017*t],[-.066,.155+.032*t,.068-.021*t],
      [-.085,.115+.036*t,.037-.028*t],[-.084,.082,.016-.02*t]],.007);
  }
  // Individually tapered flyaways break up the solid silhouette of the fringe.
  for(let i=0;i<26;i++){
    const t=i/25,jitter=.0025*Math.sin(i*9.17);
    lock([[.032,.194+.034*t,.075-.042*t],[.008,.169+.049*t+jitter,.097-.017*t],
      [-.034,.158+.048*t+jitter,.092-.018*t],[-.069,.151+.032*t,.070-.023*t],
      [-.085,.115+.034*t,.039-.025*t],[-.078,.067+.017*t,.034-.024*t]],.00057);
  }
  for(let i=0;i<24;i++){
    const t=i/24,s=i%2?1:-1,top=.239+.006*Math.sin(i*.4);
    lock([[.023,.221,.051],[s*.042,top,.027-t*.053],[s*.076,.210,.004-t*.084],
      [s*.095,.157,.006-.09*t],[s*.098,.091,.049-.122*t],
      [s*(bob?.112:.084),bob?.01:.071,.053-.115*t],
      [s*.089,bob?-.037+.012*Math.sin(i*31):.043,.031-.09*t]],.00086);
  }
  if(bun)mass(0,type===0?.218:.105,-.132,.068,.067,.067);
  if(braid||type===5)for(let j=0;j<8;j++)
    mass(.012*Math.sin(j*3),.132-.028*j,-.141-.009*j,.044-.002*j,.038,.036);
  for(const [i,g] of geom.entries()){
    const a=g.attributes.position,color=new T.Float32BufferAttribute(new Float32Array(a.count*3),3);
    for(let j=0;j<a.count;j++){
      const k=(.92+.23*Math.cos(i*9)+.13*Math.sin(i*7+j%8))*(i>=geom.length-50?1.28:1);
      color.setXYZ(j,k,k,k);
    }
    g.setAttribute('color',color);
  }
  const hair=new T.Mesh(mergeGeometries(geom),new T.MeshStandardMaterial({roughness:.55,vertexColors:true}));
  hair.name='ResidentHair';hair.scale.set(.905,.948,.94);hair.castShadow=true;head.add(hair);
  for(const g of geom)g.dispose();
  const metal=new T.MeshStandardMaterial({color:0xe6af64,metalness:.55,roughness:.31});
  for(const side of [-1,1]){
    const hoop=new T.Mesh(new T.TorusGeometry(.011,.0018,7,16),metal);
    hoop.position.set(side*.076,.061,-.016);hoop.rotation.y=side*.64;head.add(hoop);
  }
  return id=>{
    hair.material.color.setHex([0x251e1d,0x4a2b22,0x261b16,0x783a25,0x926949,0x191719][hashStr(145,id)%6]);
    const h=.909+(hashStr(165,id)%75)*.001;
    const build=(hashStr(641,id)%101-50)*.00085;
    actor.scale.set(h*(.895+build),h,h*(.96+build));
  };
}
