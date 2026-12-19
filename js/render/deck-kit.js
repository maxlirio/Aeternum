import * as T from 'three';

// Ship-local lighting stays put during turns, re-basing and jumps. The old
// corner irradiance is retained for occlusion. Smaller fixtures pick up the
// overhead strips and reflected light from the deck, even at planetary night.
export function cabinLight(base, model, baked = false) {
  const m = base.clone();
  const warm = ['halcyon', 'meridian', 'tiller'].includes(model),
    dark = ['sable', 'anvil'].includes(model);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vDeck;
      varying vec3 vE;
      ${baked ? 'attribute vec3 color;' : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vDeck=(instanceMatrix*vec4(position,1.)).xyz;
        #else
          vDeck=position;
        #endif
        vE=${baked ? 'color*color*4.0' : 'vec3(0.87)'};`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vDeck;
      varying vec3 vE;`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
      {
        vec3 N=inverseTransformDirection(normal,viewMatrix);
        vec3 R=reflect(-normalize(vViewPosition),normal);
        float deck=max(0.,vDeck.y-(vDeck.y>6.98 ? 7. : 1.));
        float up=max(0.,N.y);
        float pool=.5-.5*cos(vDeck.z*1.7952);
        float beam=pow(.5+.5*cos(vDeck.x*1.02),4.);
        float occlusion=mix(.46,1.,smoothstep(.0,.5,deck)+up*(1.-smoothstep(.0,.5,deck)));
        vec3 warm=vec3(${warm ? '1.15,1.0,.82' : '.82,.95,1.14'});
        vec3 wash=vec3(.66,.8,1.)*(.3+.19*up)+warm*(.24+.32*pool+.38*beam);
        vec3 E=clamp(vE,.115,1.26)*.42+wash*.64;
        float fres=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
        float strip=smoothstep(.92,.995,cos(vDeck.z*1.795+R.z*4.))*(.28+.72*beam);
        float sheen=(.035+.46*fres)*(.05+.52*up+.48*strip)*clamp(1.25-roughnessFactor,.24,1.);
        float grain=fract(52.982*fract(dot(floor(vDeck.xz*260.)+floor(vDeck.y*254.),vec2(.0671,.00584))));
        reflectedLight.directDiffuse=vec3(0.);
        reflectedLight.directSpecular=vec3(0.);
        reflectedLight.indirectDiffuse=diffuseColor.rgb*E*occlusion*(.95+.09*grain)*${dark ? '.78' : '1.0'};
        reflectedLight.indirectSpecular=reflectedLight.indirectSpecular*.085+warm*(sheen+(.016+.11*strip)*metalnessFactor);
      }`,
      );
  };
  m.customProgramCacheKey = () => 'cabin-' + warm + '-' + dark + '-' + baked;
  return m;
}

const V = (...args) => new T.Vector3(...args),
  tau = Math.PI * 2;
const cache = new Map();
function primitive(type) {
  if (!cache.has(type))
    cache.set(
      type,
      {
        box: () => new T.BoxGeometry(),
        drum: () => new T.CylinderGeometry(1, 1, 1, 20),
        leaf: () => new T.SphereGeometry(1, 7, 5),
        rim: () => new T.TorusGeometry(1, 0.036, 9, 72),
        band: () => new T.TorusGeometry(1, 0.009, 6, 100),
        shade: () => new T.PlaneGeometry().rotateX(-Math.PI / 2),
      }[type](),
    );
  return cache.get(type);
}

function texture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  paint?.(ctx);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export const ink = (hex) => '#' + hex.toString(16).padStart(6, '0');
let shadow;
export function kit(parent, model) {
  // Instance repeated hardware by primitive, independent of its paint.
  const batches = new Map(),
    obj = new T.Object3D(),
    color = new T.Color();
  const skins = {
    paint: cabinLight(new T.MeshStandardMaterial({ roughness: 0.46, metalness: 0.16 }), model),
    glow: new T.MeshBasicMaterial({ color: new T.Color(1.65, 1.65, 1.65) }),
    glass: new T.MeshPhysicalMaterial({
      roughness: 0.18,
      metalness: 0.18,
      opacity: 0.19,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  };
  const part = (type, x, y, z, w, h, d, col, rx = 0, ry = 0, rz = 0, mat = 'paint') => {
    const key = type + mat;
    if (!batches.has(key)) batches.set(key, { type, mat, parts: [] });
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.rotation.set(rx, ry, rz, 'YXZ');
    obj.updateMatrix();
    batches.get(key).parts.push([obj.matrix.clone(), col]);
  };
  const box = (...a) => part('box', ...a);
  const lit = (x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0) => box(x, y, z, w, h, d, c, rx, ry, rz, 'glow');
  const drum = (x, y, z, r, h, c, rx = 0, rz = 0, mat = 'paint') =>
    part('drum', x, y, z, r, h, r, c, rx, 0, rz, mat);
  const rim = (x, y, z, r, c, rx = 0, ry = 0, glow = false) =>
    part(glow ? 'band' : 'rim', x, y, z, r, r, r, c, rx, ry, 0, glow ? 'glow' : 'paint');
  const ao = (x, y, z, w, d) => {
    if (!skins.shade) {
      shadow ??= texture(96, 96, (ctx) => {
        const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
        g.addColorStop(0, '#050812cc');
        g.addColorStop(0.52, '#05081578');
        g.addColorStop(1, '#03050800');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 96, 96);
      });
      skins.shade = new T.MeshBasicMaterial({
        map: shadow,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      });
    }
    part('shade', x, y + 0.024, z, w, 1, d, 0xffffff, 0, 0, 0, 'shade');
  };
  const finish = () => {
    for (const { type, mat, parts } of batches.values()) {
      const m = new T.InstancedMesh(primitive(type), skins[mat], parts.length);
      parts.forEach(([tr, col], i) => {
        m.setMatrixAt(i, tr);
        m.setColorAt(i, color.setHex(col));
      });
      m.computeBoundingSphere();
      parent.add(m);
    }
    batches.clear();
  };
  return { part, box, lit, drum, rim, ao, finish };
}

// Shared sign and screen textures. The same live manifest is read from
// the dispatch terminal, the bridge and the receiving point.
export function signage(root, ship, spec) {
  const accent = ink(spec.tint),
    signs = new Map(),
    plane = new T.PlaneGeometry(1, 1);
  const mount = (map, x, y, z, w, h, yaw = 0, pitch = 0) => {
    if (!map.display) map.display = new T.MeshBasicMaterial({ map });
    const face = new T.Mesh(plane, map.display);
    face.scale.set(w, h, 1);
    face.position.set(x, y, z);
    face.rotation.set(pitch, yaw, 0, 'YXZ');
    root.add(face);
  };
  const sign = (text, sub, x, y, z, w, yaw = 0, tint = accent) => {
    const id = [text, sub, tint].join('/');
    if (!signs.has(id))
      signs.set(
        id,
        texture(1024, 224, (c) => {
          c.fillStyle = '#101b24';
          c.fillRect(0, 0, 1024, 224);
          c.fillStyle = tint;
          c.fillRect(0, 0, 18, 224);
          c.font = 'bold 38px monospace';
          c.fillText(sub.toUpperCase(), 56, 65, 926);
          c.fillStyle = '#f0f4ef';
          c.font = '600 96px Helvetica Neue, sans-serif';
          c.fillText(text, 51, 173, 916);
        }),
      );
    mount(signs.get(id), x, y, z, w, (w * 224) / 1024, yaw);
  };
  const display = texture(768, 448),
    ctx = display.image.getContext('2d');
  display.generateMipmaps = false;
  display.minFilter = T.LinearFilter;
  let last = '';
  const update = (state, port) => {
    const { line, stock, item } = state;
    const tick = Math.floor(line.t * 4),
      stamp = [tick, line.completed, port, stock].join('/');
    if (last === stamp) return;
    last = stamp;
    const c = ctx,
      write = (s, x, y, size, color = '#e9f6ff', width = 685) => {
        c.fillStyle = color;
        c.font = 'bold ' + size + 'px monospace';
        c.fillText(String(s).toUpperCase(), x, y, width);
      };
    c.fillStyle = '#071625';
    c.fillRect(0, 0, 768, 448);
    write(ship.name + '   /   ' + spec.title, 28, 46, 30, accent);
    c.fillStyle = '#324756';
    c.fillRect(28, 64, 706, 2);
    write(port, 28, 112, 26);
    write(line.phase, 28, 185, 54, accent, 416);
    write(item.name, 28, 241, 29);
    write('DISPATCH   0' + stock + ' / 03', 28, 304, 27);
    for (let k = 1; k < 5; k++) {
      c.strokeStyle = '#417281';
      c.beginPath();
      c.arc(598, 219, k * 28, 0, tau);
      c.stroke();
    }
    for (let k = 0; k < 10; k++) {
      const a = k * 0.628 + line.t * 0.36;
      c.fillStyle = k % 3 ? accent : '#99ccdd';
      c.fillRect(598 + Math.cos(a) * (31 + k * 9), 219 + Math.sin(a) * (31 + k * 9), 8, 8);
    }
    for (let i = 0; i < 52; i++) {
      c.fillStyle = i < line.t * 2 ? accent : '#263950';
      c.fillRect(28 + i * 13.6, 350, 10, 18);
    }
    write('LOT ' + (line.completed + 1) + '     /     ' + spec.job, 28, 416, 23, '#add4df');
    display.needsUpdate = true;
  };
  return { sign, screen: (...q) => mount(display, ...q), update };
}

// Screen planes and their canvases belong to the fitted deck. The hardware
// primitives and the soft shadow atlas are shared by all ships.
export function releaseFittings(root) {
  const materials = new Set(),
    planes = new Set();
  root.traverse((mesh) => {
    if (mesh.isInstancedMesh) mesh.dispose();
    else if (mesh.isMesh) planes.add(mesh.geometry);
    if (mesh.material) materials.add(mesh.material);
  });
  for (const g of planes) g.dispose();
  for (const m of materials) {
    if (m.map && m.map !== shadow) m.map.dispose();
    m.dispose();
  }
}
