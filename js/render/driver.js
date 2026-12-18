import * as T from 'three';
import { bikeFit, hoverGap } from '../gen/hover.js';

// Eye camera only. Ground vehicles use the gameplay HUD. The ship cockpit has its own renderer.
const V = (...p) => new T.Vector3(...p);
const clamp = T.MathUtils.clamp;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class DriverView {
  constructor() {
    this.vehicle = null;
    this.enabled = false;
  }
  active(v) {
    return !!v && this.enabled && this.vehicle === v;
  }
  toggle(v, orbit) {
    if (this.active(v)) {
      this.leave(orbit);
      return;
    }
    this.vehicle = v;
    this.enabled = true;
    this.pitch = orbit.pitch;
    this.last = v.facing;
    orbit.pitch = 0;
    orbit.yaw = v.facing;
    this.sway = this.bob = this.lean = 0;
  }
  leave(orbit) {
    if (this.enabled) orbit.pitch = this.pitch;
    this.vehicle = null;
    this.enabled = false;
  }
  update(dt, v, orbit, cam, toRender) {
    const armor = v.kind === 'tank' || v.kind === 'apc';
    const bike = v.T.kind === 'bike' && bikeFit(v.T);
    const marine = v.T.kind === 'boat';
    const heavy = v.T.kind === 'truck' || v.T.kind === 'van';
    // Preserve the driver's direction relative to the chassis through turns.
    let yaw = clamp(wrap(orbit.yaw - this.last), -0.94, 0.94);
    this.last = v.facing;
    if (!armor && Math.abs(v.speed) > 1) yaw *= Math.exp(-dt * 1.48);
    orbit.yaw = v.facing + yaw;
    orbit.pitch = clamp(orbit.pitch, -0.27, 0.37);
    const z = marine ? v.T.helm : armor ? v.T.L * 0.295 : bike ? bike.seat + Math.sin(bike.lean) * 0.67 : v.T.seat[0];
    const x = marine || armor || bike ? 0 : v.T.W * 0.204;
    const height = marine ? v.T.eye : armor
      ? 1.53
      : hoverGap + (bike ? bike.top + 0.182 + Math.cos(bike.lean) * 0.65 : v.T.H * (heavy ? 0.754 : 0.802));
    const damp = (a, t, k) => T.MathUtils.damp(a, t, k, dt);
    this.sway = damp(this.sway, clamp(-(v.yawRate || 0) * v.speed * 0.0023, -0.034, 0.034), 7);
    this.bob = damp(this.bob, clamp((v.vy || 0) * -0.006, -0.024, 0.024), 10);
    this.lean = damp(this.lean, clamp((v.transfer || 0) * 0.002, -0.024, 0.024), 8);
    const tremor = armor ? 0.0032 * Math.sin((v.dist || 0) * 6) * Math.min(1, Math.abs(v.speed) / 3) : 0;
    const pose = new T.Quaternion().setFromEuler(new T.Euler(-v.pitch, v.facing, v.roll, 'YXZ'));
    const eye = V(x, height, z).applyQuaternion(pose);
    cam.position.set(...toRender(...v.pos)).add(eye);
    pose.multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI));
    cam.position.add(V(this.sway, this.bob + tremor, this.lean).applyQuaternion(pose));
    const look = new T.Euler(-orbit.pitch - (armor ? 0.003 : bike ? 0.102 : 0.085), yaw, 0, 'YXZ');
    cam.quaternion.copy(pose).multiply(new T.Quaternion().setFromEuler(look));
    cam.updateMatrixWorld();
  }
}
