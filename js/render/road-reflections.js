import * as T from 'three';

// One local probe shared by the entire fleet. The shader still uses the
// physical sky for its broad highlights and the probe for nearby detail.
export const streetProbe = { value: null };
export const localWeight = { value: 0 };

export function renderAuxiliary(renderer, scene, camera, rt, hide, face = 0) {
  const previous = renderer.getRenderTarget(),
    shadows = renderer.shadowMap;
  const tick = shadows.needsUpdate,
    auto = shadows.autoUpdate;
  const hidden = hide.filter((o) => o?.visible);
  try {
    for (const o of hidden) o.visible = false;
    shadows.autoUpdate = false;
    shadows.needsUpdate = false;
    renderer.setRenderTarget(rt, face);
    renderer.render(scene, camera);
  } finally {
    renderer.setRenderTarget(previous);
    for (const o of hidden) o.visible = true;
    shadows.needsUpdate = tick;
    shadows.autoUpdate = auto;
  }
}

export class RoadReflections {
  constructor() {
    this.faces = 0;
    this.wait = 0;
    this.last = new T.Vector3();
    this.age = 10;
  }
  update(renderer, scene, at, hide, dt) {
    this.age += dt;
    if (!at) {
      localWeight.value = 0;
      return;
    }
    if (!this.cam) {
      this.target = new T.WebGLCubeRenderTarget(128, { generateMipmaps: false, minFilter: T.LinearFilter });
      // This probe adds nearby detail to the existing sky reflection. At
      // 128 pixels per face even a car is only a pixel wide at this range.
      this.cam = new T.CubeCamera(0.48, 240, this.target);
      this.cam.coordinateSystem = renderer.coordinateSystem;
      this.cam.updateCoordinateSystem();
      streetProbe.value = this.target.texture;
    }
    const d = this.last.distanceTo(at);
    if (d > 60) {
      this.faces = 0;
      localWeight.value = 0;
      this.wait = 0;
    }
    if (this.faces >= 6 && (d > 2.4 || this.age > 2.7)) this.faces = 0;
    if (this.faces < 6 && this.wait <= 0) {
      if (!this.faces) {
        this.cam.position.copy(at);
        this.last.copy(at);
        this.cam.updateMatrixWorld(true);
        this.age = 0;
      }
      const f = [0, 1, 4, 5, 2, 3][this.faces++];
      renderAuxiliary(renderer, scene, this.cam.children[f], this.target, hide, f);
      this.wait = localWeight.value > 0.95 ? 0.052 : 0;
    }
    this.wait -= dt;
    if (this.faces === 6) localWeight.value = Math.min(1, localWeight.value + dt * 4);
  }
}
