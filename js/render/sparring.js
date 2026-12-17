import * as THREE from 'three';
import { boxing } from './boxing.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { solveLimb } from '../player/limbik.js';
import { bootContact } from '../player/grounding.js';
import { performanceAt } from '../sim/performance.js';

const bouts = [
  { clip: 'td_fight', title: 'Exchange', turns: [-0.39, 0.44], center: 0.33, distance: 4.32 },
  { clip: 'td_osoto', title: 'Reversal', turns: [-0.59, 0.17], center: 0.73, distance: 4.6 }
];

function deck(scene) {
  const surface = (id, repeat, color, metalness) => {
    const texture = suffix => {
      const map = new THREE.TextureLoader().load(new URL(`../../assets/materials/${id}_${suffix}.webp`, import.meta.url).href);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(...repeat);
      map.anisotropy = 4;
      return map;
    };
    const map = texture('c');
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, color, metalness, normalMap: texture('n'), roughnessMap: texture('orm') });
  };
  const frame = new THREE.MeshStandardMaterial({ color: 0x36414c, metalness: 0.45, roughness: 0.5 });
  const panel = surface('hull', [1, 2], 0xa0b2c5, 0.42);
  const rubber = surface('rubber', [5, 5], 0xb7c2ce, 0.1);
  const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.3, 0.42) });
  const white = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.6, 4) });
  const box = new THREE.BoxGeometry();
  function beam(material, width, height, depth, lateral, level, distance) {
    const part = new THREE.Mesh(box, material);
    part.position.set(lateral, level, distance);
    part.scale.set(width, height, depth);
    part.receiveShadow = true;
    scene.add(part);
    return part;
  }
  beam(rubber, 14, 0.1, 14, 0, -0.05, 0);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1536;
  const ink = canvas.getContext('2d');
  ink.translate(768, 768);
  ink.strokeStyle = '#edb665';
  for (const radius of [540, 565]) {
    ink.lineWidth = radius === 540 ? 9 : 2;
    ink.beginPath();
    ink.arc(0, 0, radius, 0, Math.PI * 2);
    ink.stroke();
  }
  for (let tick = 0; tick < 120; tick++) {
    ink.fillStyle = tick % 10 ? '#d9e1e7' : '#ffb143';
    ink.fillRect(-2, 571, 4, tick % 10 ? 9 : 35);
    ink.rotate(Math.PI / 60);
  }
  ink.textAlign = 'center';
  ink.font = 'bold 44px sans-serif';
  ink.fillStyle = '#dfd9ca';
  ink.fillText('B A Y    /    0 7', 0, 678);
  for (let mark = 1; mark < 8500; mark++) {
    ink.fillStyle = 'rgba(12,19,26,0.26)';
    ink.fillRect(Math.sin(mark * 12.1) * 760, Math.cos(mark * 3.57) * 760, 3 + mark % 42, 0.6 + mark % 3);
  }
  const paint = new THREE.CanvasTexture(canvas);
  paint.colorSpace = THREE.SRGBColorSpace;
  paint.anisotropy = 8;
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ map: paint, transparent: true, depthWrite: false, opacity: 0.68 }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = 0.002;
  mat.receiveShadow = true;
  scene.add(mat);
  for (let bay = -6; bay <= 6; bay++) {
    const pos = bay * 1.48;
    beam(panel, 1.46, 5, 0.18, pos, 2.5, -4.4);
    beam(frame, 0.13, 5, 0.33, pos - 0.74, 2.5, -4.2);
    beam(frame, 0.32, 0.07, 0.34, pos - 0.74, 1.2, -4.12);
    beam(hot, 0.06, 0.24, 0.02, pos - 0.74, 1.48, -4.02);
    beam(white, 1.25, 0.04, 0.06, pos, 2.72, -4.02);
    for (const level of [0.24, 0.92, 1.21]) beam(frame, 1.48, 0.05, 0.1, pos, level, -3.75);
    beam(frame, 0.08, 1.22, 0.08, pos, 0.61, -3.75);
  }
  const key = new THREE.SpotLight(0xffe3be, 105, 11, 0.69, 0.75, 1.65);
  key.position.set(-2.4, 4.5, 2.1);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.0002;
  const back = new THREE.PointLight(0x9ccfff, 28, 8);
  back.position.set(1.7, 2.8, -2);
  const amber = new THREE.PointLight(0xff813c, 12, 5);
  amber.position.set(-2.2, 1.2, -3);
  scene.add(key, key.target, back, amber, new THREE.HemisphereLight(0xd9e8ff, 0x625453, 1.05));
}

export { bootContact } from '../player/grounding.js';

const bodyCache = new WeakMap();
export function recoil(spine, head, strength) {
  if (!strength) return;
  spine.rotateX(-0.115 * strength);
  spine.rotateZ(0.062 * strength);
  head.rotateX(-0.125 * strength);
  head.rotateY(-0.16 * strength);
}

function contacts(actor) {
  if (!bodyCache.has(actor)) {
    const centers = [['head', 0.204], ['spine_03', 0.235], ['spine_01', 0.215], ['pelvis', 0.215],
      ['upperarm_l', 0.157], ['upperarm_r', 0.157], ['neck_01', 0.17]];
    bodyCache.set(actor, {
      legs: ['l', 'r'].map(side => ['thigh_', 'calf_', 'foot_', 'ball_'].map(name => actor.getObjectByName(name + side))),
      pads: centers.map(([name, radius]) => ({ bone: actor.getObjectByName(name), center: new THREE.Vector3(), radius })),
      arms: ['l', 'r'].map(side => ['upperarm_', 'lowerarm_', 'hand_'].map(name => actor.getObjectByName(name + side)))
    });
  }
  const body = bodyCache.get(actor);
  for (const pad of body.pads) pad.bone.getWorldPosition(pad.center);
  return body;
}

export function separatePair(first, second, axis, feetOnly = false) {
  const left = contacts(first), right = contacts(second);
  const delta = new THREE.Vector3(), point = new THREE.Vector3(), pole = new THREE.Vector3();
  const rotation = new THREE.Quaternion(), parent = new THREE.Quaternion();
  let push = 0;
  for (const [index, spacing] of [0.34, 0.43, 0.41, 0.4].entries()) {
    delta.subVectors(right.pads[index].center, left.pads[index].center);
    const along = delta.dot(axis);
    if (along <= 0 || delta.lengthSq() >= spacing * spacing) continue;
    push = Math.max(push, Math.sqrt(spacing * spacing - delta.lengthSq() + along * along) - along);
  }
  const half = feetOnly ? 0 : Math.min(push * 0.5, 0.065);
  for (const [actor, body, offset] of [[first, left, -half], [second, right, half]]) {
    actor.position.addScaledVector(axis, offset);
    for (const pad of body.pads) pad.center.addScaledVector(axis, offset);
    actor.updateMatrixWorld(true);
  }
  for (const [person, partner] of [[left, right], [right, left]]) {
    for (const [hip, knee, ankle, toe] of person.legs) {
      ankle.getWorldPosition(point);
      knee.getWorldPosition(pole);
      const offset = new THREE.Vector3(), bend = new THREE.Vector3();
      const sole = toe.getWorldPosition(new THREE.Vector3()).lerp(point, 0.42);
      const clear = (center, joint, radius, shift) => {
        delta.subVectors(center, joint.getWorldPosition(new THREE.Vector3()));
        const d = delta.length();
        if (d >= radius || d < 0.001) return;
        delta.y = 0;
        shift.add(delta.setLength((radius - d) * 0.7));
      };
      for (const [, otherKnee, heel, tip] of partner.legs) {
        clear(sole, tip, 0.184, offset);
        clear(sole, heel, 0.194, offset);
        clear(point, heel, 0.157, offset);
        clear(pole, otherKnee, 0.218, bend);
      }
      if (offset.lengthSq() + bend.lengthSq() < 1e-7) continue;
      ankle.getWorldQuaternion(rotation);
      point.add(offset.clampLength(0, 0.095));
      pole.add(bend.clampLength(0, 0.085));
      solveLimb(hip, knee, ankle, point, pole);
      ankle.quaternion.copy(knee.getWorldQuaternion(parent).invert()).multiply(rotation);
      ankle.updateMatrixWorld(true);
    }
    if (feetOnly) continue;
    for (const [upper, lower, hand] of person.arms) {
      hand.getWorldPosition(point);
      lower.getWorldPosition(pole);
      let overlap = false;
      for (let pass = 0; pass < 2; pass++) for (const { center, radius } of partner.pads) {
        delta.subVectors(pole, center);
        if (delta.lengthSq() < radius * radius) {
          pole.copy(center).add(delta.setLength(radius));
          overlap = true;
        }
        delta.subVectors(point, center);
        if (delta.lengthSq() >= radius * radius) continue;
        point.copy(center).add(delta.setLength(radius));
        overlap = true;
      }
      if (!overlap) continue;
      hand.getWorldQuaternion(rotation);
      solveLimb(upper, lower, hand, point, pole);
      hand.quaternion.copy(lower.getWorldQuaternion(parent).invert()).multiply(rotation);
      hand.updateMatrixWorld(true);
    }
  }
}

export function copyRig(source, tint = false) {
  const copy = source.clone(true), nodes = new Map();
  function pair(original, other) {
    nodes.set(original, other);
    original.children.forEach((child, index) => pair(child, other.children[index]));
  }
  pair(source, copy);
  for (const [original, other] of nodes) if (original.isSkinnedMesh) {
    const skeleton = original.skeleton.clone();
    skeleton.bones = skeleton.bones.map(bone => nodes.get(bone));
    other.bind(skeleton, original.bindMatrix);
    if (tint && /^(Boot(?!_strap)|Helm$|Belt$)/.test(other.name)) {
      other.material = original.material.clone();
      other.material.color.multiply(new THREE.Color(0xf99455));
    }
  }
  return copy;
}

export async function sparring(url, impact) {
  const pack = await new GLTFLoader().loadAsync(url);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.05, 30);
  scene.background = new THREE.Color(0x18232e);
  scene.fog = new THREE.FogExp2(0x263441, 0.063);
  deck(scene);
  const actors = [pack.scene, copyRig(pack.scene, true)];
  const exchange = boxing(pack.scene, THREE.AnimationClip.findByName(pack.animations, 'td_fight_a'));
  const mixers = actors.map(actor => new THREE.AnimationMixer(actor));
  for (const actor of actors) {
    scene.add(actor);
    actor.rotation.y = Math.PI / 2;
    actor.traverse(node => {
      if (!node.isMesh) return;
      node.frustumCulled = false;
      node.castShadow = node.receiveShadow = true;
    });
  }
  const ground = actors.map(bootContact);
  const torsos = actors.map(actor => ['spine_03', 'head'].map(name => actor.getObjectByName(name)));
  const offsets = [];
  for (const actor of actors) actor.traverse(node => {
    if (node.isBone && /^(head$|spine_03$|upperarm_[lr]$|lowerarm_[lr]$|hand_[lr]$|thigh_[lr]$|calf_[lr]$|foot_[lr]$)/.test(node.name))
      offsets.push([node, node.quaternion.clone()]);
  });
  let bout, time, duration, paused, sampled;
  function start(index) {
    bout = bouts[index];
    time = 0;
    sampled = -1;
    paused = false;
    const clips = index === 0 ? exchange.takes : ['a', 'b'].map(side => THREE.AnimationClip.findByName(pack.animations, bout.clip + '_' + side));
    duration = Math.min(...clips.map(clip => clip.duration));
    mixers.forEach((mixer, index) => {
      mixer.stopAllAction();
      const action = mixer.clipAction(clips[index]);
      action.reset().setLoop(THREE.LoopOnce, 1).play();
      action.clampWhenFinished = true;
      actors[index].position.x = -bout.center;
      actors[index].rotation.y = bout === bouts[0] && index ? -Math.PI / 2 : Math.PI / 2;
    });
  }
  function draw(renderer, aspect, dt) {
    if (!scene.environment) {
      const target = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
      const probe = new THREE.CubeCamera(0.1, 25, target);
      probe.position.y = 1.45;
      for (const actor of actors) actor.visible = false;
      probe.update(renderer, scene);
      for (const actor of actors) actor.visible = true;
      scene.environment = target.texture;
      scene.environmentIntensity = 0.6;
    }
    if (!paused) time = Math.min(duration, time + dt);
    const phase = time / duration, sweep = THREE.MathUtils.smootherstep(phase, 0, 1);
    if (sampled !== time) {
      for (const actor of actors) actor.position.x = -bout.center;
      const beat = performanceAt(bout.clip, time, Math.max(0, sampled), impact);
      for (const [bone, rotation] of offsets) bone.quaternion.copy(rotation);
      for (const mixer of mixers) mixer.setTime(beat.time);
      for (const [bone, rotation] of offsets) rotation.copy(bone.quaternion);
      if (bout === bouts[0]) exchange.sample(beat.time).forEach((frame, i) => actors[i].position.x = frame.forward);
      else for (const [i, bones] of torsos.entries()) recoil(...bones, beat.response[i]);
      ground[0](0);
      ground[1](bout === bouts[1] ? THREE.MathUtils.smootherstep(time, 1.25, 1.89) : 0);
      separatePair(...actors, new THREE.Vector3(1, 0, 0), bout === bouts[0]);
      sampled = time;
    }
    const angle = THREE.MathUtils.lerp(...bout.turns, sweep);
    const settle = bout === bouts[1] ? THREE.MathUtils.smoothstep(time, 0.85, 1.95) : 0;
    const distance = (bout.distance + 0.46 * sweep) * Math.max(1, 1.28 / aspect);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.position.set(Math.sin(angle) * distance, 1.29 + 0.95 * settle, Math.cos(angle) * distance);
    camera.lookAt(0, 0.79 - 0.16 * settle, 0);
    renderer.render(scene, camera);
  }
  start(0);
  return { start, draw, titles: bouts.map(item => item.title), toggle() {
    if (time >= duration) start(bouts.indexOf(bout));
    else paused = !paused;
  }, state() { return { title: bout.title, time, duration, paused, ended: time >= duration }; } };
}
