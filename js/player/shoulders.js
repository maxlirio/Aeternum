import { MathUtils } from 'three';
import { fitBindShape } from './bind-shape.js';

// Work in the common bind frame. The exports pack armour, trim and cloth
// separately, sometimes in the same mesh as the boots. One continuous
// deformation keeps coincident seams and the padding underneath together.
const standard = new WeakMap();
const slim = new WeakMap();
const smooth = MathUtils.smoothstep;
function standardFit(p, out) {
  const x = Math.abs(p.x),
    y = p.y,
    z = p.z;
  // In the rest pose the upper arm slopes down at 45 degrees from
  // (±.19, .47, 0). Fade out before the cuff, chest, pack and helmet.
  const arm = (x - 0.19 + 0.47 - y) * Math.SQRT1_2;
  const cap =
    smooth(x, 0.117, 0.214) *
    smooth(y, 0.26, 0.388) *
    (1 - smooth(arm, 0.086, 0.211)) *
    (1 - smooth(y, 0.5, 0.575)) *
    (1 - smooth(Math.abs(z), 0.119, 0.178));
  return out.set(
    p.x - Math.sign(p.x) * 0.016 * cap * smooth(x, 0.19, 0.27),
    y - 0.008 * cap * smooth(y, 0.446, 0.51),
    z * (1 - 0.26 * cap),
  );
}

// The slimmer resident rig already scales the whole body across the chest.
// Taper cloth around the sloping upper arm instead of pulling the outer
// seam towards the torso. Both sides of the sleeve stay centred on the bone.
function slimFit(p, out) {
  const x = Math.abs(p.x);
  const along = (x - 0.19 + 0.47 - p.y) * Math.SQRT1_2;
  const across = (x - 0.19 + p.y - 0.47) * Math.SQRT1_2;
  const taper =
    smooth(x, 0.117, 0.194) *
    smooth(across, -0.116, -0.054) *
    (1 - smooth(p.y, 0.52, 0.575)) *
    (1 - smooth(Math.abs(p.z), 0.115, 0.178)) *
    (1 - smooth(along, 0.37, 0.54)) *
    (0.145 + 0.04 * smooth(along, 0.03, 0.2));
  const inset = across * taper * Math.SQRT1_2;
  // The low armhole folds back through the side seam as the arm drops.
  // Raise the join in the bind pose and take in the side panel with it.
  // Use the same falloff on both layers, clear of the shoulder cap.
  const underarm =
    smooth(x, 0.113, 0.265) *
    (1 - smooth(x, 0.24, 0.355)) *
    smooth(p.y, 0.13, 0.268) *
    (1 - smooth(across, -0.077, 0.026)) *
    (1 - smooth(Math.abs(p.z), 0.019, 0.115));
  const sideInset = 0.056 * underarm;
  const lift = 0.101 * underarm;
  return out.set(p.x - Math.sign(p.x) * (inset + sideInset), p.y - inset + lift, p.z * (1 - taper));
}

export function fitShoulders(mesh, slimSleeves = false) {
  if (!mesh.isSkinnedMesh) return;
  const fitted = slimSleeves ? slim : standard;
  const reshape = slimSleeves ? slimFit : standardFit;
  const minHeight = slimSleeves ? 0 : 0.26; // Slim fit blends out at the cuff.
  const src = mesh.geometry;
  if (fitted.has(src)) {
    mesh.geometry = fitted.get(src);
    return;
  }
  const sk = mesh.skeleton;
  const pelvis = sk.bones.findIndex((b) => b.name === 'pelvis');
  if (pelvis < 0) return;
  const space = sk.boneInverses[pelvis].clone().multiply(mesh.bindMatrix);
  fitBindShape(mesh, fitted, space, (p, q) => {
    if (p.y < minHeight || p.y > 0.575 || Math.abs(p.x) < 0.117 || Math.abs(p.z) > 0.178) {
      q.copy(p);
      return false;
    }
    return !reshape(p, q).equals(p) || Math.abs(p.z) <= 0.00001;
  });
}
