import * as T from 'three';

const clip = new T.Matrix4(),
  frustum = new T.Frustum(),
  sill = new T.Box3(),
  eye = new T.Vector3();

// The only opening to space on a live great ship is its hangar mouth.
// Test that whole rectangle in the *camera's* frustum, in deck coordinates.
// A third-person camera backing out of the hangar must still see the world.
export function enclosedDeck(camera, decks, L) {
  if (!decks?.visible || !L?.hangar) return false;
  camera.updateWorldMatrix(true, false);
  decks.updateWorldMatrix(true, false);
  eye.copy(camera.position).applyMatrix4(clip.copy(decks.matrixWorld).invert());
  if (eye.z <= 1 || eye.z >= L.D - 1 || eye.x <= 2 || eye.x >= L.W - 2 || eye.y < L.deck || eye.y > L.ceiling)
    return false;
  const door = L.doors[0];
  sill.min.set(door.x - door.width / 2 - 0.5, L.deck - 0.5, 0);
  sill.max.set(door.x + door.width / 2 + 0.5, L.deck + door.height + 0.5, 1.5);
  clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(decks.matrixWorld);
  return !frustum.setFromProjectionMatrix(clip).intersectsBox(sill);
}

// Only omit occluded geometry for this render. Gameplay, collision,
// lighting, crew, hangar craft and FX still run in their usual frames.
export function renderInside(draw, root, hidden, sky) {
  const restore = [];
  const hide = (o) => {
    if (o?.visible) {
      o.visible = false;
      restore.push(o);
    }
  };
  for (const o of root.children) if (o.isMesh) hide(o);
  for (const o of hidden) hide(o);
  // Reuse the scene's hemisphere light for crew under the ceiling panels.
  // The external sun and dark sky otherwise silhouette people against the deck.
  const { ambient, sun } = sky;
  const upper = ambient.color.clone(),
    lower = ambient.groundColor.clone();
  const fill = ambient.intensity,
    beam = sun.intensity;
  ambient.color.setHex(0xf2f8ff);
  ambient.groundColor.setHex(0xb7ab9d);
  ambient.intensity = 2.05;
  sun.intensity = Math.min(beam, 0.6);
  try {
    return draw();
  } finally {
    ambient.color.copy(upper);
    ambient.groundColor.copy(lower);
    ambient.intensity = fill;
    sun.intensity = beam;
    for (const o of restore) o.visible = true;
  }
}
