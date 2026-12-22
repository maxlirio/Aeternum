import { Vector3 } from 'three';

const point = new Vector3();

// Distance from the reticle in units of the sight radius. Project the body's
// extent so a head above cover counts even with the feet off screen.
// Give existing actors extra room at the edge while panning.
export function scopeOffset(camera, position, retained, low, duck = 0, tank = false) {
  const p = point.fromArray(position);
  p.y += low ? .25 : 1 - .3 * duck;
  p.applyMatrix4(camera.matrixWorldInverse);
  const depth = -p.z;
  if (depth < camera.near || depth > camera.far) return Infinity;
  const scale = camera.projectionMatrix.elements;
  const x = Math.max(0, Math.abs(p.x) - (low ? 1 : .4)) * scale[0] / depth;
  const y = Math.max(0, Math.abs(p.y) - (low ? .4 : 1)) * scale[5] / depth;
  // CombatHud.sight uses 46% of the shorter screen dimension for
  // the radius. The tank sight has a wider rectangular aperture.
  const radius = .92 * Math.min(1, camera.aspect);
  const offset = tank
    ? Math.max(x / Math.min(.86, 1.3 * radius / camera.aspect), y / (.75 * radius))
    : Math.hypot(x * camera.aspect, y) / radius;
  return offset / (retained ? 1.15 : 1.03);
}
