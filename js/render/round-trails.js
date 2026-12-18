import * as T from 'three';

// Reuse one pool of flashes across the entire fight. Endpoints stay in
// world space while the game's floating render origin follows the player.
export class RoundTrails {
  constructor(scene, toRender) {
    this.scene = scene;
    this.local = toRender;
    this.slots = [];
    this.index = 0;
    this.rod = new T.CylinderGeometry(1, 1, 1, 6, 1, true);
    this.ring = new T.TorusGeometry(1, 0.024, 6, 40);
    this.up = new T.Vector3(0, 1, 0);
    this.delta = new T.Vector3();
  }
  take(geo, color, duration) {
    let m = this.slots[this.index];
    if (!m) {
      m = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          toneMapped: false,
        }),
      );
      this.slots.push(m);
      this.scene.add(m);
    }
    this.index = (this.index + 1) % 96;
    m.geometry = geo;
    m.material.color.setHex(color);
    m.visible = true;
    const f = m.userData;
    f.life = f.length = duration;
    return m;
  }
  segment(a, b, color, width, life) {
    const d = this.delta.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (d.lengthSq() < 1e-6) return;
    const m = this.take(this.rod, color, life);
    m.scale.set(width, d.length(), width);
    m.quaternion.setFromUnitVectors(this.up, d.normalize());
    m.userData.p = a.map((v, j) => (v + b[j]) * 0.5);
    m.position.set(...this.local(...m.userData.p));
    m.material.opacity = 1;
  }
  show(type, a, b, boost = false, link = false, radius = 0) {
    const color =
      type === 'arc'
        ? 0x51cdff
        : type === 'plasma'
          ? 0xff7131
          : type === 'rail'
            ? 0x95ffe2
            : boost
              ? 0xeeb9ff
              : 0x7bc1e8;
    const life = link ? 0.22 : 0.135;
    const radius0 = boost ? 0.038 : type === 'rail' ? 0.027 : 0.016;
    this.segment(a, b, color, radius0, life);
    this.segment(a, b, 0xfff6eb, radius0 * 0.38, life * 0.81);
    if (type === 'arc') {
      let prev = a;
      const n = link ? 8 : 12;
      for (let i = 1; i <= n; i++) {
        const next = i === n ? b : a.map((v, j) => v + ((b[j] - v) * i) / n + (Math.random() - 0.5) * 0.28);
        this.segment(prev, next, 0x78caff, 0.012, life);
        prev = next;
      }
    }
    if ((type === 'plasma' && !link && radius) || boost) {
      const m = this.take(this.ring, color, 0.32);
      m.userData.p = b.slice();
      m.userData.radius = radius || 0.48;
      m.material.opacity = 0.94;
      m.scale.setScalar(0.06);
      m.position.set(...this.local(...b));
      m.quaternion.setFromUnitVectors(
        new T.Vector3(0, 0, 1),
        this.delta.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize(),
      );
    }
  }
  update(dt) {
    for (const m of this.slots) {
      if (!m.visible) continue;
      const f = m.userData;
      if ((f.life -= dt) <= 0) {
        m.visible = false;
        continue;
      }
      m.position.set(...this.local(...f.p));
      const u = f.life / f.length;
      m.material.opacity = u;
      if (m.geometry === this.ring) m.scale.setScalar(f.radius * (1 - u * u));
    }
  }
}
