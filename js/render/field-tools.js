import * as THREE from 'three';

// A shared, softly lit noise sprite. Only allocate smoke on the first throw.
function plumeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'), pixels = ctx.createImageData(128,128);
  let seed = 421;
  const random = () => ((seed = Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  const grid = Float32Array.from({length:128*128},random);
  const mix = (a,b,f) => a+(b-a)*f*f*(3-2*f);
  function noise(x,y) {
    const i = Math.floor(x), j = Math.floor(y), k = i+128*j;
    return mix(mix(grid[k],grid[k+1],x-i),mix(grid[k+128],grid[k+129],x-i),y-j);
  }
  for (let y=0; y<128; y++) for (let x=0; x<128; x++) {
    const f = .5*noise(x/29,y/29)+.27*noise(x/12,y/12)+.15*noise(x/5,y/5)+.08*noise(x/2,y/2);
    const r = Math.hypot(x-64,y-64)/64, a = (1-r*r)*1.45+(f-.6)*1.23;
    const l = 102 + 86*f + (64-y)*.45;
    pixels.data.set([l,l+5,l+9,255*Math.max(0,Math.min(1,a))*Math.max(0,1-r**4)],4*(x+128*y));
  }
  ctx.putImageData(pixels,0,0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const up = new THREE.Vector3(0,1,0);
export class ToolView {
  constructor(scene, toRender) {
    this.toRender = toRender;
    this.group = new THREE.Group();
    scene.add(this.group);
    const steel = new THREE.MeshStandardMaterial({color:0x344049,metalness:.62,roughness:.38});
    const amber = new THREE.MeshBasicMaterial({color:0xffab36});
    const lamp = new THREE.MeshBasicMaterial({color:0xff4422});
    const part = (parent,geo,material,y=0) => {
      const mesh = new THREE.Mesh(geo,material);
      parent.add(mesh);
      mesh.position.y = y;
      return mesh;
    };
    const cylinder = (r,h) => new THREE.CylinderGeometry(r,r,h,12);
    this.line = part(this.group,cylinder(.017,1),amber);
    this.reel = part(this.group,cylinder(.065,.22),steel);
    part(this.reel,cylinder(.069,.032),amber,.065);
    this.hook = part(this.group,cylinder(.048,.18),steel);
    part(this.hook,new THREE.ConeGeometry(.085,.14,8),amber,.13);
    this.can = part(this.group,cylinder(.058,.19),steel);
    part(this.can,cylinder(.06,.04),amber,.042);
    this.charge = part(this.group,new THREE.BoxGeometry(.34,.23,.13),steel);
    this.light = part(this.charge,new THREE.BoxGeometry(.24,.025,.14),lamp,.018);
    this.smoke = [];
    this.group.visible = false;
  }
  cloud() {
    this.map ||= plumeTexture();
    return Array.from({length:15},(_,i) => {
      const m = new THREE.SpriteMaterial({map:this.map,depthWrite:false,transparent:true,rotation:i*1.9});
      const s = new THREE.Sprite(m);
      this.group.add(s);
      return s;
    });
  }
  update(tools, hand) {
    const { rope:r, charge, can, clouds } = tools;
    this.group.visible = !!(r || charge || can?.p || clouds.length);
    if (!this.group.visible) return;
    const xyz = p => this.toRender(...p);
    this.line.visible = this.hook.visible = this.reel.visible = !!(r && hand);
    if (r && hand) {
      const start = new THREE.Vector3(...xyz(hand)), d = new THREE.Vector3(...xyz(r.p)).sub(start);
      const length = d.length()*Math.min(1,r.age/r.launch);
      d.normalize();
      this.line.scale.y = length;
      this.line.quaternion.setFromUnitVectors(up,d);
      this.line.position.copy(start).addScaledVector(d,length/2);
      this.hook.position.copy(start).addScaledVector(d,length);
      this.hook.quaternion.copy(this.line.quaternion);
      this.reel.position.copy(start);
      this.reel.quaternion.copy(this.line.quaternion);
    }
    this.charge.visible = !!charge;
    if (charge) {
      this.charge.position.set(...xyz(charge.p)).addScaledVector(new THREE.Vector3(...charge.normal),.175);
      this.charge.rotation.y = Math.atan2(charge.normal[0],charge.normal[2]);
      this.light.visible = charge.fuse%.27<.17;
    }
    this.can.visible = !!can?.p;
    if (can?.p) {
      this.can.position.set(...xyz(can.p));
      this.can.rotation.set(can.age*13,0,can.age*7);
    }
    while (this.smoke.length < clouds.length) this.smoke.push(this.cloud());
    this.smoke.forEach((sprites,k) => {
      const c = clouds[k];
      sprites.forEach((s,i) => {
        s.visible = !!c;
        if (!c) return;
        const a = i*2.4+c.age*.102, d = c.radius*.65*Math.sqrt(i/15);
        const size = c.radius*(1.2+.16*Math.sin(i*3+c.age*.61));
        s.position.set(...xyz(c.p));
        s.position.x += Math.cos(a)*d;
        s.position.z += Math.sin(a)*d;
        s.position.y += c.radius*(.1+.23*Math.sin(i*15+c.age*.42));
        s.scale.set(size*1.15,size,1);
        s.material.opacity = c.density*.81;
        s.material.rotation = i*2.7+.12*c.age;
      });
    });
  }
}
