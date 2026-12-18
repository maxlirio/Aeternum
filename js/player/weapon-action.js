import { MathUtils } from 'three';
import { ARMS_BY_MODEL } from '../gen/weapons.js';

export const TRIGGER_TRAVEL = 0.004;
const sized = new WeakMap();
const actions = new WeakMap();

// The authored stock length assumes a different reach. Keep the receiver,
// trigger, optics and muzzle in model space. Shorten only the stock behind
// the receiver, with the pad and cheek rest following its new end.
export function fittedModel(gun) {
  const template = ARMS_BY_MODEL[gun.userData.meta?.adv];
  if (!template || !gun.userData.ready) return template;
  if (actions.has(gun)) return actions.get(gun).model;
  const parts = [];
  const slider = gun.getObjectByName('stock_slider');
  const rails = gun.getObjectByName('stock_top_bar');
  const stock = gun.getObjectByName('stock') || rails || gun.getObjectByName('buffer_tube');
  const pad = gun.getObjectByName('butt_pad');
  let model = template;
  if (
    stock &&
    pad &&
    template.stock &&
    ['shotgun', 'rifle', 'marksman', 'heavy', 'carbine', 'energy'].includes(template.family)
  ) {
    const z = template.stock[2];
    const length = template.family === 'heavy' ? 0.271 : 0.278;
    const shift = -length - z;
    if (shift > 0) {
      stock.geometry.computeBoundingBox();
      const { min, max } = stock.geometry.boundingBox;
      const scale = 1 - shift / (max.z - min.z);
      const stretch = rails
        ? ['stock_top_bar', 'stock_bottom_bar', 'cheek_rest']
        : slider
          ? ['buffer_tube']
          : ['stock', 'cheek_riser', 'monopod'];
      for (const part of stretch) {
        const mesh = gun.getObjectByName(part);
        if (!mesh) continue;
        mesh.scale.z = scale;
        mesh.position.z = max.z * (1 - scale);
      }
      for (const name of ['butt_pad', 'butt_plate', 'stock_slider', 'stock_latch']) {
        const part = gun.getObjectByName(name);
        if (part) part.position.z += shift;
      }
      gun.userData.butt = length;
      if (!sized.has(template)) {
        const slide = (v) => [v[0], v[1], v[2] + shift];
        sized.set(template, { ...template, stock: slide(template.stock), lo: slide(template.lo) });
      }
      model = sized.get(template);
    }
  }
  // These parts are authored in the same frame as the grip sockets.
  // Use the actual sight line when a model has irons or a scope.
  const sight =
    gun.getObjectByName('scope_tube') ||
    gun.getObjectByName('front_sight_dot') ||
    gun.getObjectByName('rear_sight');
  if (sight?.geometry) {
    const g = sight.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    gun.userData.sightHeight = (g.boundingBox.min.y + g.boundingBox.max.y) * 0.5;
  }
  const slide = gun.getObjectByName('slide');
  let pump = 0;
  gun.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const name = mesh.name;
    let travel = 0,
      slow = false;
    if (/^pump_|^action_bar_/.test(name)) {
      travel = 0.053;
      slow = true;
      pump = travel;
    } else if (slide && /^(slide$|slide_serrations_|ejection_port$|front_sight_|rear_sight_)/.test(name))
      travel = 0.032;
    else if (/^charging_(handle|knob)$/.test(name)) travel = 0.034;
    else if (name === 'trigger') travel = TRIGGER_TRAVEL;
    if (travel) parts.push({ mesh, origin: mesh.position.z, travel, slow });
  });
  gun.userData.pump = pump;
  actions.set(gun, { model, parts, pump });
  return model;
}

// Parts are per cloned weapon, never on the shared source geometry.
// The hand and the pump use exactly the same displacement this frame.
export function cycleAction(gun, age, period, inspect) {
  const action = actions.get(gun);
  if (!action) return 0;
  const smooth = MathUtils.smoothstep;
  const fast = Math.min(0.104, period * 0.94);
  const t = age / fast,
    p = age / Math.min(0.62, period * 0.95);
  const bolt = inspect ?? smooth(t, 0, 0.29) * (1 - smooth(t, 0.38, 1));
  const rack = inspect ?? smooth(p, 0.23, 0.53) * (1 - smooth(p, 0.58, 0.95));
  for (const part of action.parts) {
    const amount = inspect != null && part.mesh.name === 'trigger' ? 0 : part.slow ? rack : bolt;
    if (part.mesh.name === 'trigger') gun.userData.squeeze = amount;
    part.mesh.position.z = part.origin - part.travel * amount;
  }
  return rack * action.pump;
}
