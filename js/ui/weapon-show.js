import { Color, Matrix4, MathUtils, Vector3 } from 'three';
import { ARMS, ARMS_BY_MODEL } from '../gen/weapons.js';

const smooth = (t, a, b) => MathUtils.smoothstep(t, a, b);
const profiles = {
  sidearm: { label: 'Quickdraw', seconds: 2.4, beats: [0.22, 0.88, 1.16, 1.55] },
  rifle: { label: 'Chamber check', seconds: 2.85, beats: [0.22, 1.03, 1.31, 1.86] },
  pump: { label: 'Rack & ready', seconds: 2.95, beats: [0.27, 1.04, 1.41, 1.94] },
  heavy: { label: 'Heavy lift', seconds: 3.14, beats: [0.34, 1.28, 1.67, 2.08] },
  energy: { label: 'Power surge', seconds: 3, beats: [0.24, 0.87, 1.47, 1.94] },
  blade: { label: 'First cut', seconds: 3.25, beats: [0.29, 0.88, 1.32, 2.22] },
};
export function moveOf(id) {
  const w = ARMS[id],
    model = ARMS_BY_MODEL[w?.adv];
  if (!model) return null;
  if (!w.ranged) return 'blade';
  if (w.energy || model.family === 'energy') return 'energy';
  if (!w.two) return 'sidearm';
  if (/^sg_(morrow_pump|morrow_breacher|halden_riot)$/.test(model.id)) return 'pump';
  if (w.launcher || model.family === 'heavy') return 'heavy';
  return 'rifle';
}

// Sound events follow the same clock as the action. No queued timers survive
// a change of weapon. Use the game's existing mixer and spatial effects.
function cue(sound, type, i, equipped) {
  if (!sound.ok()) return;
  const { t, g } = sound.chain(0, 0.08, 1, 1.15);
  const ping = (d, len, f0, f1, vol) => sound.tone(t + d, { len, f0, f1, vol }, g);
  const click = (d, len, f0, f1, vol) => sound.noise(t + d, { len, f0, f1, vol }, g);
  const weight = type === 'heavy' || type === 'pump';
  if (!i) {
    click(0, 0.34, 240, 1400, 0.35);
    ping(0.03, 0.37, weight ? 115 : 165, 48, 0.23);
  } else if (i === 3) {
    click(0.01, 0.16, 880, 140, 0.22);
    ping(0, 0.56, 125, 46, 0.29);
    if (equipped) for (const [j, h] of [392, 587.33, 784].entries()) ping(0.048 * j, 0.75, h * 1.012, h, 0.08);
  } else if (type === 'energy') {
    click(0, 0.41, 3100, 420, 0.21);
    for (const n of [1, 1.49, 2.003]) ping(0, 0.63, 110 * n, i === 1 ? 747 * n : 68 * n, 0.112);
  } else if (type === 'blade') {
    click(0, 0.31, 2200, 91, 0.43);
    for (const n of [730, 1300, 1940]) ping(0.07, 0.48, n, n * 0.925, 0.051);
  } else {
    const pull = i === 1,
      h = weight ? 385 : type === 'sidearm' ? 990 : 670;
    click(0, 0.085, 3700, 760, 0.38);
    click(0.024, pull ? 0.23 : 0.09, pull ? 456 : 3600, pull ? 3160 : 323, 0.29);
    ping(0.021, 0.132, h * 1.4, h, 0.113);
    ping(0.034, 0.19, h * 0.53, h * 0.24, 0.14);
    if (!pull) click(0.046, 0.074, 1520, 193, 0.33);
  }
}

// Supplement the live two-hand pose. All angles act on the rigid firearm
// before clearance and IK. The pump travels with the supporting hand.
function action(type, t, beats) {
  const [, a, b, c] = beats;
  const sweep = (x, y, z, w) => smooth(t, x, y) * (1 - smooth(t, z, w));
  const lift = sweep(0.05, a - 0.12, c + 0.14, c + 0.81);
  const inspect = sweep(0.23, a - 0.09, b, b + 0.35);
  const snap = sweep(b - 0.08, b, b, b + 0.125);
  const level = sweep(b, b + 0.34, c + 0.14, c + 0.75);
  const charge = sweep(a - 0.18, b, b + 0.04, b + 0.63);
  const travel = sweep(a - 0.12, a + 0.07, b - 0.18, b + 0.02);
  const pose = { aim: lift * 0.75 + level * 0.25, pitch: 0.09 * lift, bank: 0, turn: 0, cycle: 0, light: 0 };
  switch (type) {
    case 'sidearm':
      pose.aim = 0.57 * lift + 0.43 * level;
      pose.pitch = -0.19 * inspect + 0.055 * level;
      pose.bank = -0.48 * inspect + 0.08 * snap;
      pose.turn = 0.13 * inspect;
      pose.lookDown = 0.26 * inspect;
      pose.cycle = travel;
      break;
    case 'pump':
      pose.bank = 0.26 * inspect;
      pose.pitch = 0.18 * inspect - 0.095 * travel + 0.062 * snap;
      pose.cycle = travel;
      break;
    case 'energy':
      pose.bank = -0.26 * inspect + 0.19 * charge;
      pose.pitch = -0.12 * inspect + 0.096 * charge;
      pose.light = charge;
      pose.turn = -0.085 * charge;
      break;
    case 'heavy':
      pose.aim = 0.48 * lift + 0.52 * level;
      pose.bank = 0.18 * inspect;
      pose.pitch = 0.17 * lift - 0.24 * level + 0.065 * snap;
      pose.cycle = travel;
      break;
    case 'rifle':
      pose.bank = -0.31 * inspect;
      pose.pitch = 0.06 * lift - 0.15 * inspect + 0.05 * snap;
      pose.cycle = travel;
      break;
  }
  return pose;
}

// A narrow reflection follows the real contours of the item, from its butt
// to its muzzle. The uniforms are in gun space, including animated parts.
// Only the current preview gets a private material, never a shared rack GLB.
function sweepOn(gun, type, equipped) {
  const inverse = { value: new Matrix4() },
    position = { value: -10 };
  const tint = { value: new Color(type === 'energy' ? 0x53e9ff : equipped ? 0xffbd70 : 0x85efe0) };
  const originals = new Map(),
    copies = new Map();
  gun.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material?.isMeshStandardMaterial) return;
    const source = mesh.material;
    originals.set(mesh, source);
    if (!copies.has(source)) {
      const material = source.clone();
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { gunInverse: inverse, sweepPosition: position, polish: tint });
        shader.vertexShader =
          'uniform mat4 gunInverse; varying float along;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            '#include <project_vertex>\n along = (gunInverse * modelMatrix * vec4(transformed,1.)).z;',
          );
        shader.fragmentShader =
          'varying float along; uniform float sweepPosition; uniform vec3 polish;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
          float gap=abs(along-sweepPosition);
          float shine=exp(-gap*25.)*.32 + exp(-gap*148.)*1.6;
          totalEmissiveRadiance += polish * shine * (.28 + .72 * (1.-abs(normal.z))); `,
          );
      };
      copies.set(source, material);
    }
    mesh.material = copies.get(source);
  });
  return {
    move(f, model) {
      inverse.value.copy(gun.matrixWorld).invert();
      position.value = MathUtils.lerp(model.lo[2] - 0.19, model.hi[2] + 0.19, f);
    },
    dispose() {
      for (const [mesh, source] of originals) mesh.material = source;
      for (const material of copies.values()) material.dispose();
    },
  };
}

export function weaponShow(light, sound, root, ui) {
  const focus = new Vector3();
  let run;
  function stop() {
    if (!run) return;
    run.shine?.dispose();
    run.actor.presentWeapon(null);
    run.actor.aimGun(0, 0);
    run = null;
    root.classList.remove('displaying');
    ui.hidden = true;
    light.intensity = 0;
  }
  function start(actor, id, equipped) {
    stop();
    const type = moveOf(id);
    if (!actor || !type) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { label, seconds, beats } = profiles[type];
    run = { actor, id, type, equipped, reduced, t: 0, index: 0, seconds: reduced ? 1.1 : seconds, beats };
    ui.querySelector('small').textContent = (equipped ? 'Equipped' : 'Preview') + '   /   ' + label;
    ui.querySelector('strong').textContent = ARMS[id].name;
    ui.hidden = false;
    root.classList.toggle('displaying', !reduced);
    ui.style.setProperty('--progress', '0%');
  }
  function update(dt) {
    if (!run) return;
    const { actor, id, type, seconds, beats, reduced, equipped } = run;
    const gun = actor.heldObject();
    if (!gun?.userData.ready) {
      run.wait = (run.wait || 0) + dt;
      if (run.wait > 2.5) stop();
      return;
    }
    run.t += dt;
    const t = run.t;
    if (t >= seconds) return stop();
    ui.style.setProperty('--progress', (t / seconds) * 100 + '%');
    if (reduced) {
      if (!run.index) {
        cue(sound, type, 3, equipped);
        run.index = 1;
      }
      return;
    }
    while (run.index < beats.length && t >= beats[run.index]) {
      if (type === 'blade' && run.index === 0) actor.melee(id);
      cue(sound, type, run.index++, equipped);
    }
    run.shine ??= sweepOn(gun, type, equipped);
    run.pose = action(type, t, beats);
    actor.presentWeapon(run.pose);
    actor.aimGun(run.pose.aim, run.pose.pitch);
    run.blend = smooth(t, 0, 0.58) * (1 - smooth(t, seconds - 0.71, seconds));
    run.flash = Math.exp(-(((t - beats[3]) / 0.155) ** 2));
  }
  function frame(at, look, aspect) {
    if (!run?.blend) return 0;
    const { id, type, t, seconds, blend, actor, pose, flash } = run;
    const gun = actor.heldObject(),
      m = ARMS_BY_MODEL[ARMS[id].adv];
    const blade = type === 'blade',
      frac = t / seconds;
    gun.updateWorldMatrix(true, false);
    const scan = smooth(t, run.beats[0], run.beats[2] + 0.38);
    run.shine.move(type === 'sidearm' ? 1 - scan : scan, m);
    const mid = focus.set(0, (m.lo[1] + m.hi[1]) * 0.5, (m.lo[2] + m.hi[2]) * 0.5).applyMatrix4(gun.matrixWorld);
    light.position.copy(mid);
    light.position.y += 0.23;
    light.position.z += 0.18;
    light.color.setHex(pose.light ? 0x38e5ff : 0xffba70);
    light.intensity = blend * (0.035 + 0.21 * flash + 0.56 * pose.light);
    const point = blade ? new Vector3(0.18, 0.98, 0.13) : mid.clone();
    const hero = smooth(t, run.beats[2], run.beats[3]);
    if (!blade) point.lerp(new Vector3(0.04, 1.33, 0.07), 0.13 + 0.21 * hero);
    const wide = Math.max(1, 1.51 / aspect);
    const detail = type === 'sidearm' ? 1.04 : type === 'heavy' ? 2.22 : type === 'pump' ? 1.63 : 1.77;
    const dist = wide * (blade ? 4.79 + 0.63 * hero : Math.max(detail, (m.hi[2] - m.lo[2]) * 1.66) + hero * 0.49);
    const ang = {
      blade: -0.71 + frac * 1.13,
      sidearm: 0.18 - frac * 0.68,
      energy: -0.57 + frac * 1.12,
      pump: -0.21 + 0.32 * hero,
      heavy: -0.62 + frac * 0.52,
      rifle: -0.49 + frac * 0.87,
    }[type];
    const elevation =
      type === 'heavy'
        ? -0.34 + 0.36 * frac
        : type === 'pump'
          ? -0.21 + 0.46 * frac
          : blade
            ? 0.31
            : type === 'energy'
              ? 0.29 - 0.72 * frac
              : 0.33 - 0.58 * frac;
    const target = new Vector3(Math.sin(ang) * dist, elevation, Math.cos(ang) * dist).add(point);
    look.lerp(point, blend);
    at.lerp(target, blend);
    return blend;
  }
  return {
    stop,
    start,
    update,
    frame,
    get active() {
      return !!run;
    },
    state: () => (run ? { id: run.id, move: run.type, equipped: run.equipped, time: run.t } : null),
  };
}
