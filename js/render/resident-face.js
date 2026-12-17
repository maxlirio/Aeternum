import {femaleFace} from './female-face.js';
import * as THREE from 'three';
import { seedFromString } from '../core/hash.js';
import { Rng } from '../core/prng.js';

const smooth = THREE.MathUtils.smoothstep;
const bell = (x, middle, width) => Math.exp(-(((x - middle) / width) ** 2));

export function residentFace(actor) {
  const body = actor.getObjectByName('Body');
  if (!body?.isSkinnedMesh) return () => {};
  if(actor.getObjectByName('ResidentHair'))return femaleFace(actor,body);
  const original = body.geometry.attributes.position;
  body.geometry = body.geometry.clone();
  // Rebuild in floats. Accumulating the short edges around eyes and lips
  // into normalized Int16s rounded small contributions to zero.
  body.geometry.deleteAttribute('normal');
  const position = body.geometry.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  body.geometry.setAttribute('color', colors);
  body.material.vertexColors = true;
  body.material.normalMap = null;
  body.material.aoMapIntensity = 0.48;
  const hair = [];
  actor.traverse(node => {
    if (node.isMesh && /^Cards_(Brows|Scalp)/.test(node.name)) hair.push([node.material, node.material.color.clone()]);
  });
  for(const name of ['eye_l','eye_r']) {
    const eye = actor.getObjectByName(name);
    if (!eye) continue;
    eye.position.z -= .003;
    eye.traverse(part => {
      if (part.isMesh) part.material.color.setHex(0x837970);
    });
  }
  const features = [];
  for (let i = 0; i < position.count; i++) {
    colors.setXYZ(i, 1, 1, 1);
    const x = original.getX(i), y = original.getY(i), z = original.getZ(i), side = Math.abs(x);
    if (y < 0.685 || y > 0.93 || side > 0.104) continue;
    const face = smooth(z, 0.035, 0.108);
    const chin = bell(y, 0.739, 0.03) * face;
    const jaw = bell(y, 0.762, 0.042) * smooth(z, -0.02, 0.05);
    const cheek = bell(y, 0.812, 0.024) * bell(side, 0.046, 0.027) * face;
    const nose = bell(y, 0.812, 0.028) * bell(x, 0, 0.019) * smooth(z, 0.121, 0.15);
    const mouth = bell(y, 0.772, 0.012) * bell(x, 0, 0.025) * face;
    const underEye = bell(y, 0.831, 0.008) * bell(side, 0.035, 0.017) * face;
    const beard = smooth(z, 0.022, 0.08) * smooth(y, 0.7, 0.737) *
      (1 - smooth(y, 0.751 + side * 0.74, 0.762 + side * 0.74)) * (1 - mouth);
    features.push({ i, x, y, z, chin, jaw, cheek, nose, mouth, underEye, beard });
  }
  const lips=features.filter(v=>v.mouth>.022);
  const jawIndex=body.skeleton.bones.findIndex(b=>b.name==='jaw');
  const {skinIndex,skinWeight}=body.geometry.attributes;
  for (const v of lips) {
    v.lower=false;
    for (let k=0;k<4;k++) if(skinIndex.getComponent(v.i,k)===jawIndex && skinWeight.getComponent(v.i,k)>.37) v.lower=true;
  }
  let active=false;
  function speak(motion) {
    if(!motion && !active) return;
    const open=motion?.open||0, round=(motion?.round||0)*Math.min(1,open*4);
    for(const v of lips){
      const {i,mouth}=v;
      position.setXYZ(i,v.px*(1-mouth*.25*round),v.py+mouth*open*(v.lower?-.0038:.0009),
        v.pz+.004*mouth*round);
    }
    position.needsUpdate=true;
    active=!!motion;
  }
  function identify(agent) {
    const rng = new Rng(seedFromString('face/' + agent.id));
    const age = smooth(agent.age ?? 34, 31, 78);
    const jawWidth = actor.getObjectByName('ResidentHair') ? rng.range(-.085,.03) : rng.range(-0.16, 0.18), chinLength = rng.range(-0.012, 0.012);
    const noseLength = rng.range(-0.009, 0.013), noseWidth = rng.range(-0.21, 0.36);
    const lipWidth = rng.range(-0.115, 0.17), cheekWidth = rng.range(-0.075, 0.115);
    const chinDepth = rng.range(-0.008, 0.012), tilt = rng.range(-0.0024, 0.0024);
    const hairTone = new THREE.Color(rng.pick([0x35251c, 0x190f0e, 0x97583a, 0x503524, 0xb99b72, 0x272323]));
    hairTone.lerp(new THREE.Color(0xc2bab1), age * rng.range(0.3, 0.98));
    for (const [mat, base] of hair) {
      mat.color.copy(base).multiply(hairTone).multiplyScalar(2.8);
      mat.emissive.copy(hairTone).multiplyScalar(0.052 + age * 0.33);
    }
    const stubble = actor.getObjectByName("ResidentHair") ? 0 : rng.pick([0, 0, 0.14, 0.38, 0.65]);
    const skin = new THREE.Color(rng.pick([0xffecd7, 0xbd8565, 0x986453, 0xe8b692, 0xffd1b9, 0xf0c098, 0xb67a5d]));
    body.material.color.copy(skin).multiplyScalar(rng.range(1.48, 2.1));
    body.material.emissive.copy(skin).multiplyScalar(0.037);
    for (const { i, x, y, z, chin, jaw, cheek, nose, mouth, underEye, beard } of features) {
      position.setXYZ(i, x * (1 + jawWidth * jaw + cheekWidth * cheek + noseWidth * nose + lipWidth * mouth),
        y - chinLength * chin + tilt * mouth * x * 60 - 0.004 * age * cheek,
        z + chinDepth * chin + noseLength * nose + 0.067 * cheekWidth * cheek);
      const shade = 1 - underEye * (0.085 + age * 0.24) - stubble * beard;
      colors.setXYZ(i, shade + 0.09 * cheek, shade - 0.04 * cheek, shade - 0.025 * cheek);
    }
    position.needsUpdate = colors.needsUpdate = true;
    body.geometry.computeVertexNormals();
    for(const v of lips){
      v.px=position.getX(v.i); v.py=position.getY(v.i); v.pz=position.getZ(v.i);
    }
    active=false;
  }
  return Object.assign(identify,{speak});
}
