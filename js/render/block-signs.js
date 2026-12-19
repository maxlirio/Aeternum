import * as THREE from 'three';

// Keep letter sizes and UVs in design coordinates. Large settlements used
// to allocate canvases taller than the device limit before uploading them.
export function printSheet(width, height) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 4096 / Math.max(width, height), Math.sqrt(5242880 / (width * height)));
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / width, canvas.height / height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.userData.townPrint = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { ctx, texture };
}

// A shared printed sheet for the projecting address boards. The number is
// the actual entrance address. Both sides are legible from the pavement.
export function blockSigns(town, M) {
  const w = 160, h = 384;
  const columns = Math.max(1, Math.ceil(Math.sqrt(town.buildings.length * h / w)));
  const width = w * columns, height = Math.max(1, Math.ceil(town.buildings.length / columns)) * h;
  const { ctx, texture: tex } = printSheet(width, height);
  const film = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: 0.64,
    roughness: 0.52,
  });
  const legend = { office: 'CIVIC', hab: 'HAB', workshop: 'SERVICE', hangar: 'DOCK', house: 'HOME' };

  function print(b, i, tint) {
    const x = (i % columns) * w,
      y = Math.floor(i / columns) * h;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#14242b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = tint;
    ctx.fillRect(6, 6, 148, 111);
    ctx.fillRect(6, 348, 148, 27);
    ctx.fillStyle = '#101d20';
    for (let n = 0; n < 3; n++) {
      ctx.beginPath();
      ctx.moveTo(24 + 32 * n, 85);
      ctx.lineTo(47 + 32 * n, 32);
      ctx.lineTo(68 + 32 * n, 32);
      ctx.lineTo(45 + 32 * n, 85);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff4dc';
    ctx.font = 'bold 26px Helvetica';
    ctx.fillText(legend[b.type] || 'UNIT', 80, 163, 135);
    ctx.font = 'bold 108px Helvetica';
    ctx.fillText(String(b.n + 1).padStart(2, '0'), 80, 270, 143);
    ctx.fillRect(15, 292, 130, 2);
    ctx.font = 'bold 16px Helvetica';
    ctx.fillText(town.name.toUpperCase(), 80, 323, 132);
    ctx.restore();
    tex.needsUpdate = true;
    return [
      (x + 2) / width,
      (x + w - 2) / width,
      1 - (y + h - 2) / height,
      1 - (y + 2) / height,
    ];
  }
  return (mb, b, i, door, tint, paint, plan) => {
    if (b.type === 'store' || b.type === 'house' || b.w < 6) return;
    const edge = door.x > b.w * 0.5 ? 0.84 : b.w - 0.84;
    const y = Math.min(3.16, door.height + 0.47);
    const x0 = Math.max(0.2, door.x - door.width / 2 - 0.52),
      x1 = Math.min(b.w - 0.2, door.x + door.width / 2 + 0.52);
    if (b.type !== 'hab' && b.type !== 'hangar') {
      // Layered steel weather hood with an illuminated lip and recessed
      // soffit. Never narrow the existing doorway or occupy headroom.
      mb.box(M.darkTrim, x0, y - 0.07, -1.24, x1, y + 0.06, 0);
      mb.box(M.metal, x0 - 0.03, y + 0.06, -1.27, x1 + 0.03, y + 0.104, 0);
      mb.box(M.plaster, x0, y + 0.104, -1.26, x1, y + 0.19, -1.14, paint);
      mb.box(M.lightPanel, x0 + 0.15, y - 0.074, -1.251, x1 - 0.15, y - 0.027, -1.24);
      for (const u of [x0 + 0.09, x1 - 0.2]) mb.box(M.darkTrim, u, y - 0.17, -1.1, u + 0.11, y, -0.05);
    }
    if (plan.F < 2 || i % 4 === 2) return;
    const base = 2.72 + 0.17 * (i % 3),
      cap = base + 2.48;
    const back = -0.85,
      front = -1.89;
    for (const level of [base + 0.16, cap - 0.13])
      mb.box(M.darkTrim, edge - 0.045, level, front - 0.09, edge + 0.045, level + 0.085, 0);
    mb.box(M.darkTrim, edge - 0.096, base - 0.06, front - 0.04, edge + 0.096, cap + 0.06, back + 0.04);
    mb.box(M.lightPanel, edge - 0.046, base + 0.04, front - 0.051, edge + 0.046, cap - 0.04, front - 0.041);
    const [u0, u1, v0, v1] = print(b, i, tint);
    for (const side of [-1, 1]) {
      const x = edge + side * 0.098;
      const a = side === 1 ? back : front,
        c = side === 1 ? front : back;
      mb.quad(
        film,
        [
          [x, base, a],
          [x, base, c],
          [x, cap, c],
          [x, cap, a],
        ],
        [side, 0, 0],
        [
          [u0, v0],
          [u1, v0],
          [u1, v1],
          [u0, v1],
        ],
      );
    }
  };
}
