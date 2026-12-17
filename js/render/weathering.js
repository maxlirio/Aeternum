import * as THREE from 'three';

// Tileable wear at two scales. A single mipmapped texture across all town
// surfaces keeps the speckle fixed to the geometry and quiet in the distance.
let grain;
export function wearMap() {
  if (grain) return grain;
  const size = 512,
    data = new Uint8Array(size * size * 4);
  let state = 4961;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const field = new Float32Array(size * size);
  const ease = (x) => x * x * (3 - 2 * x);
  for (let n = 4; n <= size; n *= 2) {
    const noise = Float32Array.from({ length: n * n }, random);
    const amp = Math.pow(4 / n, 0.38);
    for (let j = 0; j < size; j++) {
      const y = (j * n) / size,
        b = Math.floor(y),
        next = (b + 1) % n,
        v = ease(y - b);
      for (let i = 0; i < size; i++) {
        const x = (i * n) / size,
          a = Math.floor(x),
          c = (a + 1) % n,
          u = ease(x - a);
        field[j * size + i] +=
          amp *
          ((1 - v) * (noise[b * n + a] * (1 - u) + noise[b * n + c] * u) +
            v * (noise[next * n + a] * (1 - u) + noise[next * n + c] * u) -
            0.5);
      }
    }
  }
  for (let i = 0; i < field.length; i++) {
    data[4 * i] = THREE.MathUtils.clamp(128 + field[i] * 107, 0, 255);
    data[4 * i + 1] = random() * 255;
    data[4 * i + 2] = random() * 255;
    data[4 * i + 3] = 255;
  }
  grain = new THREE.DataTexture(data, size, size);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipMapLinearFilter;
  grain.generateMipmaps = grain.needsUpdate = true;
  return grain;
}

const surface = {
  asphalt: `
    float rut=0.;
    if (vWidth>0.){
      float lateral=abs(vMetres.y);
      float wheel=abs(abs(lateral-vWidth*.49)-.81+.12*(stain-.5));
      rut=(1.-smoothstep(.045,.51,wheel))*(.25+.75*texture2D(wear,vMetres*vec2(.064,.28)).r);
      float grit=smoothstep(vWidth-.98,vWidth,lateral+.25*(fine-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.072,.052),grit*.41);
    }
    diffuseColor.rgb*=vec3(1.17,1.11,1.06)*(.66+.6*stain+.16*(fine-.5)-.31*rut);
  `,
  pavers: `
    diffuseColor.rgb*=mix(vec3(.53,.5,.43),vec3(1.16,1.12,1.07),stain)*(.88+.2*fine);
  `,
  marking: `
    float chips=smoothstep(.22,.42,.35*stain+.4*fine+.25*texture2D(wear,vMetres/5.).g);
    diffuseColor.rgb*=mix(.095,.93,chips)*(.66+.44*stain);
  `,
  wall: `
    float runs=texture2D(wear,vMetres*vec2(1.45,.052)).r;
    float patina=.35*stain+.4*runs+.25*fine;
    diffuseColor.rgb*=mix(vec3(.64,.61,.56),vec3(1.1),smoothstep(.12,.79,patina));
  `,
};

export function weathered(material, kind = 'wall') {
  const road = kind === 'asphalt';
  material.onBeforeCompile = (sh) => {
    sh.uniforms.wear = { value: wearMap() };
    const dims = 'varying vec2 vMetres;' + (road ? 'varying float vWidth;' : '');
    sh.vertexShader =
      dims +
      (road ? 'attribute float aLit;' : '') +
      '\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvMetres=uv;' + (road ? 'vWidth=aLit;' : ''),
      );
    sh.fragmentShader =
      dims +
      'uniform sampler2D wear;' +
      '\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float stain=texture2D(wear,vMetres/11.31).r;
        float fine=texture2D(wear,vMetres/1.71).r;
        ${surface[kind]}`,
      );
    if (road)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor*(.74+.31*stain)-.17*rut,.34,.99);`,
      );
  };
  material.customProgramCacheKey = () => 'weathered_' + kind;
  return material;
}
