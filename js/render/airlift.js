import * as T from 'three';

// Cylinders use world coordinates under the floating origin. A single
// reusable batch carries both ships' ropes, outriggers and yellow cuffs.
export class Ropes {
  constructor(root){
    const m=this.mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,9),
      new T.MeshStandardMaterial({roughness:.84}),96);
    m.name='Fast ropes';
    m.count=0;
    m.frustumCulled=false;
    root.add(m);
    this.matrix=new T.Matrix4();
    this.colour=new T.Color();
  }
  draw(list,airlift,toRender){
    const m=this.mesh;
    m.count=0;
    const part=(p,dx,dy,dz,r,c)=>{
      if(m.count===m.instanceMatrix.count)return;
      const h=Math.hypot(dx,dy,dz);
      if(h<.001)return;
      const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx/h,dy/h,dz/h));
      this.matrix.compose(new T.Vector3(p[0]+dx*.5,p[1]+dy*.5,p[2]+dz*.5),q,new T.Vector3(r,h,r));
      m.setMatrixAt(m.count,this.matrix);
      m.setColorAt(m.count++,this.colour.setHex(c));
    };
    for(const [i,s] of airlift.flights.entries()){
      const {ux,uz,facing}=s.site;
      list.push({id:'assault-lift-'+i,model:s.model,colour:s.side==='ours'?4:0,c:toRender(...s.c),
        facing,thrust:s.thrust,hover:.96,ramp:s.ramp,rampDown:s.ramp>.5,gear:0});
      for(const {top,end,length} of s.ropes){
        if(length<.001)continue;
        const h=end[1]-top[1];
        part(top,ux*2,0,uz*2,.062,0x4f585b);
        part(top,0,h,0,.026,0x392916);
        part(top,0,-.19,0,.055,0xf89f29);
        if(h<-.5)part(end,0,.28,0,.035,0xc8a44d);
      }
    }
    m.visible=m.count>0;
    if(m.visible){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;}
  }
}
