// The same twin pressure housings as the flight suit, on a rigid hardpoint.
// All units share the hardware. Exhaust transforms belong to each wearer.
import {
  AdditiveBlending, CylinderGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, RingGeometry, DoubleSide,
} from 'three';
import { workshop } from './kit-shapes.js';
import { drawPack } from './field-gear.js';

let template;
function hardware() {
  const unit = new Group(), shop = workshop();
  unit.name = 'Kestrel jetpack';
  // The workshop is in pelvis space. Move the rail to the upper spine.
  drawPack(shop, 'jet', 149);
  for (const { geometry, color, name } of shop.finish('#496475')) {
    const alloy = name === 'Hardware';
    const part = new Mesh(geometry, new MeshStandardMaterial({
      color, vertexColors: true, metalness: alloy ? .76 : .18, roughness: alloy ? .34 : .57,
    }));
    part.position.set(0, -.33, -.015);
    part.castShadow = part.receiveShadow = true;
    unit.add(part);
  }
  const ring = new RingGeometry(.023, .035, 32);
  const hot = new MeshBasicMaterial({ color: 0x9af5ff, side: DoubleSide });
  for (const side of [-1, 1]) {
    const nozzle = new Group();
    nozzle.name = 'nozzle';
    nozzle.position.set(side * .103, -.242, -.259);
    nozzle.rotation.x = .16;
    const rim = new Mesh(ring, hot);
    rim.rotation.x = Math.PI / 2;
    nozzle.add(rim);
    const plume = new Group();
    plume.name = 'exhaust';
    for (const [radius, length, color, opacity] of [
      [.034, .39, 0x298aff, .36], [.024, .235, 0x58e7ff, .76], [.014, .13, 0xe1ffff, .94],
    ]) {
      const flame = new Mesh(new CylinderGeometry(radius, .001, length, 20, 1, true),
        new MeshBasicMaterial({ color, opacity, transparent: true, blending: AdditiveBlending, depthWrite: false }));
      flame.position.y = -length / 2;
      plume.add(flame);
    }
    plume.visible = false;
    nozzle.add(plume);
    unit.add(nozzle);
  }
  return unit;
}

export function makeJetpack() {
  template ??= hardware();
  const unit = template.clone();
  const jets = unit.children.filter(p => p.name === 'nozzle').map(p => p.getObjectByName('exhaust'));
  let age = 0;
  return {
    unit,
    thrust(power, dt) {
      age += dt;
      jets.forEach((plume, i) => {
        plume.visible = power > 0;
        plume.scale.y = power * (1 + .055 * Math.sin(age * 49 + i * 2) + .038 * Math.sin(age * 81));
      });
    },
  };
}
