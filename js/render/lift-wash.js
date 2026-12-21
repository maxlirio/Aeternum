import * as T from 'three';
import { settle } from './lod.js';
import { hoverGap } from '../gen/hover.js';

// One transparent batch per traffic view. Each nozzle has two soft, crossed
// curtains of exhaust and an optional broad falloff on the road.
const capacity = 1536;
const model = new T.Matrix4(),
  frame = new T.Matrix4(),
  colour = new T.Color();
function material(time) {
  return new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: { time },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 v;
      varying vec3 params;
      void main() {
        v = uv;
        params = instanceColor;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float time;
      varying vec2 v;
      varying vec3 params;
      void main() {
        #include <logdepthbuf_fragment>
        float h = 1. - v.y;
        float x = (v.x-.5)*2.;
        float a;
        if (params.z > .5) {
          vec2 p = 2.*v-1.;
          a = .43 * pow(max(0.,1.-dot(p,p)),3.);
        } else {
          float l = x/(.66+.33*h);
          float r = .79+.21*sin(28.*l+sin(14.*h-11.*time+params.y));
          a = r*(1.-smoothstep(.45,1.,abs(l)))*pow(v.y,1.63);
        }
        gl_FragColor = vec4(mix(vec3(.06,.54,1.),vec3(.50,.96,1.),a*a), a*params.x);
      }`,
  });
}

export class LiftWash {
  constructor(parent) {
    this.time = { value: 0 };
    const m = (this.mesh = new T.InstancedMesh(new T.PlaneGeometry(), material(this.time), capacity));
    m.name = 'Lift exhaust';
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    m.count = 0;
    parent.add(m);
  }
  begin(dt) {
    this.time.value += dt;
    this.mesh.count = 0;
  }
  draw(pods, matrix, v, distance) {
    const m = this.mesh;
    const flow = T.MathUtils.clamp((v.speed || 0) * 0.017, -0.3, 0.79);
    const strength = Math.min(1, (60 - distance) / 24) * (0.69 + Math.abs(flow) * 0.38);
    const ground = !v.air && Math.abs(v.roll || 0)<.7 && Math.abs(v.pitch || 0)<.6;
    for (const { x, z, length: l, width: w, bottom } of pods) {
      if (m.count + 3 > capacity) break;
      const h = (bottom + hoverGap + 0.035) * (1 + Math.abs(flow) * 0.39);
      const shear = flow * h;
      const set = (alpha, road = 0) => {
        m.setMatrixAt(m.count, frame.multiplyMatrices(matrix, model));
        m.setColorAt(m.count++, colour.setRGB(strength * alpha, x + z, road));
      };
      // Local +Y points up the stream. Its upper edge stays in the aperture.
      model.set(l, shear, 0, x - shear * 0.5, 0, h, 0, bottom - h * 0.5, 0, 0, 1, z, 0, 0, 0, 1);
      set(1);
      model.set(0, shear, -1, x - shear * 0.5, 0, h, 0, bottom - h * 0.5, w * 1.3, 0, 0, z, 0, 0, 0, 1);
      set(0.86);
      if (ground) {
        model.set(l * 2, 0, 0, x - shear * 0.78, 0, 0, -1, 0.035 - hoverGap, 0, w * 3.6, 0, z, 0, 0, 0, 1);
        frame.multiplyMatrices(matrix, model);
        const e = frame.elements;
        const deck = this.surface?.(e[12], v.pos[1], e[14]);
        // Project the centre and both axes. While a road streams in, use
        // its forward incline and ignore the chassis lean. Keep normal
        // depth testing so the light stays behind walls and barriers.
        const slope = deck ? 0 : Math.tan(v.pitch || 0);
        const dx = deck ? deck.dx : Math.sin(v.facing) * slope;
        const dz = deck ? deck.dz : Math.cos(v.facing) * slope;
        e[13] = deck ? deck.h + .038 :
          v.pos[1] + .065 + (e[12] - v.pos[0]) * dx + (e[14] - v.pos[2]) * dz;
        e[1] = dx * e[0] + dz * e[2];
        e[5] = dx * e[4] + dz * e[6];
        m.setMatrixAt(m.count, frame);
        m.setColorAt(m.count++, colour.setRGB(strength, x + z, 1));
      }
    }
  }
  end() {
    settle(this.mesh);
    if (this.mesh.visible) this.mesh.instanceColor.needsUpdate = true;
  }
}
