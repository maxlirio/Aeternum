import * as THREE from 'three';

// Reuse a bounded set of lights across every street. The next closest
// fixture sets the fade distance, so a lamp going out of range gives way
// to its neighbour at zero intensity instead of jumping across the street.
export function streetLighting(scene) {
  const lights = Array.from({ length: 6 }, () => {
    const light = new THREE.PointLight(0xffd599, 0, 14, 2);
    light.visible = false;
    scene.add(light);
    return light;
  });
  const matrix = new THREE.Matrix4(),
    local = new THREE.Matrix4(),
    point = new THREE.Vector3();
  const candidates = [];
  return function update(town, camera, daylight, exterior) {
    const night = exterior * (1 - THREE.MathUtils.smoothstep(daylight, 0.12, 1));
    const posts = town?.lampPosts;
    if (!night || !posts) {
      for (const light of lights) light.visible = false;
      return;
    }
    posts.updateWorldMatrix(true, false);
    matrix.copy(posts.matrixWorld);
    let n = 0;
    for (let i = 0; i < posts.count; i++) {
      posts.getMatrixAt(i, local);
      point.set(0, 5.67, 1.3).applyMatrix4(local).applyMatrix4(matrix);
      const d = point.distanceToSquared(camera.position);
      if (d > 65 * 65) continue;
      const slot = (candidates[n++] ??= { p: new THREE.Vector3() });
      slot.p.copy(point);
      slot.d = d;
    }
    candidates.length = n;
    candidates.sort((a, b) => a.d - b.d);
    const limit = candidates[lights.length]?.d ?? 65 * 65;
    for (const [i, light] of lights.entries()) {
      light.visible = true;
      const slot = candidates[i];
      if (!slot) {
        light.intensity = 0;
        continue;
      }
      light.position.copy(slot.p);
      light.intensity = night * 175 * (1 - THREE.MathUtils.smoothstep(slot.d, limit * 0.55, limit));
    }
  };
}
