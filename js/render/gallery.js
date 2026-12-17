import * as THREE from 'three';
import { ridge, stoneAt } from '../gen/gallery.js';

// One instance buffer for the mine's steelwork. The service line hangs
// from the rock, so it needs no posts in the pedestrian lane.
const steel = new THREE.MeshStandardMaterial({ roughness:.54, metalness:.42 });
const warm = new THREE.MeshStandardMaterial({ emissive:0xffac57, emissiveIntensity:3.5 });
const box = new THREE.BoxGeometry(1,1,1);
function services(group,site) {
  const beams=[], lamps=[], rot=new THREE.Quaternion(), axis=new THREE.Vector3(0,1,0);
  const grey=0x42484c, rust=0x995634, yellow=0xe8a332;
  function beam(a,b,w,col,depth=w) {
    const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b);
    const diff=end.clone().sub(start), scale=new THREE.Vector3(w,diff.length(),depth);
    rot.setFromUnitVectors(axis,diff.normalize());
    const matrix=new THREE.Matrix4().compose(start.lerp(end,.5),rot,scale);
    (col ? beams : lamps).push([matrix,col]);
  }
  for (const side of [-1,1]) {
    const track=side*1.48;
    for (const off of [-.54,.54]) beam([-90,.112,track+off],[90,.112,track+off],.085,grey,.086);
    for(let u=-90;u<90;u+=1.6) beam([u,.07,track-.74],[u,.07,track+.74],.21,0x584132,.055);
  }
  const roof = ridge(site);
  for(let u=-80;u<=80;u+=16) {
    const y=8.2+.35*Math.cos(site.axis+u*.24);
    if (u%48===0) {
      const light=new THREE.PointLight(0xffb766,165,31,2);
      light.position.set(u,y-.55,0);
      group.add(light);
    }
    for(const side of [-1,1]) {
      const v=side*3;
      const ceiling=stoneAt(site,site.x+u*roof.c-v*roof.s,site.z+u*roof.s+v*roof.c).ceiling-site.y;
      beam([u,y,v],[u,ceiling+.12,v],.125,grey);
      beam([u,y,v*.31],[u,y+2,v],.18,yellow);
      beam([u,y-.26,v*.9],[u,y-.26,v*.4],.23,grey,.38);
      beam([u,y-.41,v*.88],[u,y-.41,v*.42],.14,null,.18);
      if(u===80) continue;
      for(let k=0;k<8;k++) {
        const cable=t=>[u+t*2,8.64-.83*Math.sin(t*Math.PI/8)+.35*Math.cos(site.axis+(u+t*2)*.24),v];
        beam(cable(k),cable(k+1),side===1?.19:.088,side===1?rust:grey);
      }
    }
    beam([u,y,-3.34],[u,y,3.34],.3,grey,.38);
    for(const v of [-3,3]) beam([u,y-.46,v],[u,y+.6,v],.37,yellow);
  }
  for (const [rows,mat] of [[beams,steel],[lamps,warm]]) {
    const im = new THREE.InstancedMesh(box,mat,rows.length);
    rows.forEach(([m,col],i)=>{ im.setMatrixAt(i,m); if(col) im.setColorAt(i,new THREE.Color(col)); });
    im.castShadow=im.receiveShadow=mat===steel;
    group.add(im);
  }
}

export function gallery(site, stone) {
  const { at, n } = ridge(site), xyz=[], uv=[], colors=[];
  const group=new THREE.Group();
  group.name='Mine galleries';
  group.position.set(site.x,site.y,site.z);
  group.rotation.y=-site.axis;
  const v=(p,k)=>[p.u,p[k],p.v];
  function tri(a,b,c,shade) {
    const A=new THREE.Vector3(...a), B=new THREE.Vector3(...b), C=new THREE.Vector3(...c);
    const normal=B.sub(A).cross(C.sub(A)).normalize();
    const vertical=Math.abs(normal.y)>.67;
    const axis=Math.abs(normal.x)>Math.abs(normal.z)?2:0;
    for (const p of [a,b,c]) {
      xyz.push(...p);
      uv.push(p[vertical?0:axis],vertical?p[2]:p[1]);
      const band=.84+.14*Math.sin(p[1]*1.12+.05*p[0]+.1*p[2]);
      const tone=band*shade;
      colors.push(tone,tone*.91,tone*.83);
    }
  }
  for (let i=0;i<n;i++) for (let j=0;j<n;j++) {
    const pts=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)];
    for (const k of ['low','high']) {
      const [a,b,c,d]=pts.map(p=>v(p,k)), light=k==='low'?.51:1;
      if (k==='low') { tri(a,b,c,light); tri(a,c,d,light); }
      else { tri(a,c,b,light); tri(a,d,c,light); }
    }
    for (const [end,p,q] of [[i===0,3,0],[i===n-1,1,2],[j===0,0,1],[j===n-1,2,3]]) {
      if (!end) continue;
      const a=pts[p], b=pts[q];
      tri(v(a,'low'),v(b,'high'),v(b,'low'),.85);
      tri(v(a,'low'),v(a,'high'),v(b,'high'),.85);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  const shell=new THREE.Mesh(g,stone);
  shell.name='ridge'; shell.castShadow=shell.receiveShadow=true;
  group.add(shell);
  services(group,site);

  return group;
}
