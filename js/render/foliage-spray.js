import * as THREE from 'three';
import { Rng } from '../core/prng.js';

// Build an open spray of leaves for the small branches on the town birches.
// Keep gaps clear through the colour pass and the sun's alpha-tested shadow.
let spray;
export function birchSpray() {
  if (spray) return spray;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = new Rng([9835, 303981]);
  function leaf(x, y, angle, light) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const r = rng.range(7, 18);
    ctx.scale(r * rng.range(0.29, 0.68), r);
    ctx.beginPath();
    ctx.moveTo(0, -1.45);
    ctx.bezierCurveTo(0.9, -0.53, 0.94, 0.45, 0, 1);
    ctx.bezierCurveTo(-0.87, 0.3, -0.8, -0.55, 0, -1.45);
    const k = light * rng.range(0.68, 1.14);
    const tint = ctx.createLinearGradient(-1, -1, 1, 1);
    tint.addColorStop(0, `rgb(${165 * k},${190 * k},${97 * k})`);
    tint.addColorStop(0.58, `rgb(${123 * k},${159 * k},${74 * k})`);
    tint.addColorStop(1, `rgb(${68 * k},${96 * k},${46 * k})`);
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 28; i++) {
    const a = i * 2.4,
      dx = Math.sin(a),
      dy = -Math.cos(a),
      reach = rng.range(123, 230);
    ctx.strokeStyle = '#4b4330';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 + dx * reach, 256 + dy * reach);
    ctx.stroke();
    for (let n = 0; n < 19; n++) {
      const d = reach * (0.17 + (0.83 * n) / 19),
        offset = rng.range(9, 41) * (n % 2 ? 1 : -1);
      leaf(
        256 + dx * d - dy * offset,
        256 + dy * d + dx * offset,
        a + Math.sign(offset) * rng.range(0.3, 1.4),
        0.74 + (0.37 * n) / 19,
      );
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  spray = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: 0.29, roughness: 0.91 });
  // Thin leaves pass some light even with the sun behind them.
  spray.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.052;',
    );
  };
  return spray;
}
