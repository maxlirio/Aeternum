import * as T from 'three';

// A camera-facing quad aligned to the projected bore. Viewed end-on the
// plume foreshortens to its hot core. No transparent polygons on the gun.
const plane = new T.PlaneGeometry(1, 1);
const materials = [false, true].map(
  (energy) =>
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
      uniforms: { tint: { value: new T.Color(energy ? 0x69cfff : 0xff9d37) } },
      vertexShader: `
    varying vec2 p;
    varying float heat;
    void main(){
      vec4 origin=modelViewMatrix[3];
      vec3 bore=normalize(modelViewMatrix[2].xyz);
      float size=length(modelViewMatrix[0].xyz);
      float radius=length(modelViewMatrix[1].xyz);
      vec2 x=bore.xy;
      float axial=length(x);
      x=axial<.0001?vec2(1.,0.):x/axial;
      heat=radius/.12;
      p=position.xy*vec2(2.8,2.)+vec2(.52,0.);
      origin.xy+=x*p.x*mix(radius,size,axial)+vec2(-x.y,x.x)*p.y*radius;
      gl_Position=projectionMatrix*origin;
    }`,
      fragmentShader: `
    uniform vec3 tint;
    varying vec2 p;
    varying float heat;
    void main() {
      float y=abs(p.y),x=p.x;
      float core=exp(-9.*dot(p*vec2(1.9,1.),p*vec2(1.9,1.)));
      float jet=exp(-y*(9.+17.*abs(x)))*smoothstep(-.085,.08,x)*(1.-smoothstep(.18,1.35,x));
      float fan=exp(-40.*abs(y-.46*x))*(1.-smoothstep(.02,.68,x));
      float halo=exp(-4.6*length(p*vec2(1.35,1.)));
      vec3 rgb=tint*(.67*halo+2.1*jet+.72*fan)+vec3(1.,.92,.78)*(core*2.+.45*jet);
      gl_FragColor=vec4(rgb,heat*(1.-smoothstep(.79,1.,y)));
    }`,
    }),
);
export function muzzlePlume(energy) {
  const mesh = new T.Mesh(plane, materials[energy ? 1 : 0]);
  mesh.visible = false;
  mesh.frustumCulled = false;
  return mesh;
}
export function flashAt(mesh, gun, age, weapon, variation) {
  mesh.visible = age < 0.065 && gun.visible && !!gun.userData.meta?.tip;
  if (!mesh.visible) return;
  const fade = 1 - T.MathUtils.smoothstep(age, 0.022, 0.065);
  const length = weapon.two ? 0.186 : 0.116;
  mesh.position.fromArray(gun.userData.meta.tip).applyQuaternion(gun.quaternion).add(gun.position);
  mesh.quaternion.copy(gun.quaternion);
  mesh.scale.set(length * variation * (0.52 + 0.48 * fade), 0.12 * fade * (weapon.two ? 1 : 0.8), 1);
}
