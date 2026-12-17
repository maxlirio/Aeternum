import * as THREE from 'three';
import { deep } from './deepz.js';

// Render the world once. Preserve the terrain projection (including reverse
// depth), and leave the game's menus and aiming overlays at native contrast.
const vertexShader = `
varying vec2 tex;
void main(){tex=uv; gl_Position=vec4(position.xy,.5,1.);}
`;
const common = `
varying vec2 tex;
uniform sampler2D sceneColorTex;
uniform vec2 pixel;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 lightAt(vec2 uv){return max(texture2D(sceneColorTex,uv).rgb,vec3(0.));}
`;
const prefilter =
  common +
  `
void main(){
  vec3 bright=vec3(0.);
  for(int i=0;i<4;i++){
    vec2 offset=vec2(float(i%2),float(i/2))*2.-1.;
    vec3 c=lightAt(tex+offset*pixel*1.25);
    float y=luma(c);
    bright+=c*(smoothstep(.95,3.2,y)*min(1.,8./max(y,.001)));
  }
  gl_FragColor=vec4(bright*.25,1.);
}`;

const composite =
  common +
  `
#include <common>
#include <dithering_pars_fragment>
uniform sampler2D zBuffer;
uniform sampler2D highlights;
uniform vec2 lens,clipRange;
uniform float daylight,haze;
float depthAt(vec2 uv){
  float d=texture2D(zBuffer,uv).x;
  #ifdef REVERSE_Z
    return min(clipRange.y,clipRange.x/max(d,1.e-9));
  #elif defined(LOG_Z)
    return exp2(d*log2(clipRange.y+1.))-1.;
  #else
    return clipRange.x/mix(1.,clipRange.x/clipRange.y,d);
  #endif
}
vec3 at(vec2 uv){return vec3((uv*2.-1.)*lens,-1.)*depthAt(uv);}
// Choose the derivative on the same surface at silhouettes.
vec3 adjacent(vec3 c,vec2 e){
  vec3 a=at(tex+e)-c, b=c-at(tex-e);
  return abs(a.z)<abs(b.z)?a:b;
}
float contact(vec3 c){
  float z=-c.z;
  if(z>62. || z<.065)return 1.;
  vec3 n=cross(adjacent(c,vec2(pixel.x,0.)),adjacent(c,vec2(0.,pixel.y)));
  n/=max(1.e-11,length(n));
  float radius=clamp(.32+z*.06,.32,1.55);
  float px=min(67.,radius/(2.*z*lens.y*pixel.y));
  float sum=0.;
  float angle=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec2 dir=vec2(cos(angle),sin(angle));
  for(int i=0;i<14;i++){
    float t=(float(i)+.65)/14.;
    vec3 v=at(tex+pixel*dir*(1.5+px*t*t))-c;
    float len=max(length(v),.001);
    float shade=max(0.,(dot(n,v)-(.002+.0008*z))/len-.065);
    sum+=shade*(1.-smoothstep(radius*.14,radius,len));
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  return 1.-min(.68,sum*.202)*(1.-smoothstep(35.,62.,z));
}
vec3 glow(){
  vec3 c=texture2D(highlights,tex).rgb*.2;
  for(int i=0;i<8;i++){
    float a=float(i)*.785398;
    vec2 v=vec2(cos(a),sin(a))*pixel;
    c+=texture2D(highlights,tex+v*5.).rgb*.066;
    c+=texture2D(highlights,tex+v*13.).rgb*.034;
  }
  return c;
}
vec3 resolveEdge(){
  vec3 m=lightAt(tex);
  vec4 v=vec4(luma(lightAt(tex-pixel*.65)),luma(lightAt(tex+pixel*vec2(.65,-.65))),
    luma(lightAt(tex+pixel*vec2(-.65,.65))),luma(lightAt(tex+pixel*.65)));
  float hi=max(max(v.x,v.y),max(v.z,v.w)),lo=min(min(v.x,v.y),min(v.z,v.w));
  if(hi-lo<.08*hi+.014)return m;
  vec2 dir=vec2(v.z+v.w-v.x-v.y,v.x+v.z-v.y-v.w);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.12*hi+.001),vec2(-4.),vec2(4.))*pixel;
  return mix(m,.5*(lightAt(tex+dir*.27)+lightAt(tex-dir*.27)),.52);
}
void main(){
  vec3 c=resolveEdge();
  vec3 pos=at(tex);
  c*=mix(contact(pos),1.,.56*smoothstep(.6,2.,luma(c)));
  float scatter=(1.-exp(-max(0.,-pos.z-9.)*.0042))*haze*daylight;
  c=mix(c,vec3(.52,.665,.87),scatter*.31*(1.-smoothstep(350.,2200.,-pos.z)));
  // Open up the dark end of the exposure curve after sundown.
  c*=1.+1.08*(1.-daylight)*haze*(1.-smoothstep(.018,.32,luma(c)));
  c+=glow()*.135;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  vec3 rgb=gl_FragColor.rgb;
  vec3 split=mix(vec3(.89,.986,1.047),vec3(1.048,1.016,.956),smoothstep(.005,.61,luma(rgb)));
  rgb*=mix(vec3(1.),split,daylight);
  rgb=mix(vec3(luma(rgb)),rgb,.956);
  vec2 d=tex-.5;
  gl_FragColor=vec4(max(vec3(0.),rgb*(1.-.27*dot(d,d))),1.);
  #include <colorspace_fragment>
  #include <dithering_fragment>
}`;

export function worldOptics(renderer, enabled = true) {
  const fallback = { render: (s, c) => renderer.render(s, c) };
  if (!enabled || !renderer.extensions.has('EXT_color_buffer_float')) return fallback;
  const size = new THREE.Vector2();
  const depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
  const world = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture });
  const glow = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const uniforms = {
    sceneColorTex: { value: world.texture },
    highlights: { value: glow.texture },
    zBuffer: { value: depthTexture },
    pixel: { value: new THREE.Vector2() },
    lens: { value: new THREE.Vector2() },
    clipRange: { value: new THREE.Vector2() },
    daylight: { value: 1 },
    haze: { value: 1 },
  };
  const pass = { uniforms, vertexShader, depthTest: false, depthWrite: false };
  const first = new THREE.ShaderMaterial({ ...pass, fragmentShader: prefilter, toneMapped: false });
  const defines = deep.on ? { REVERSE_Z: 1 } : renderer.capabilities.logarithmicDepthBuffer ? { LOG_Z: 1 } : {};
  const final = new THREE.ShaderMaterial({ ...pass, defines, fragmentShader: composite, dithering: true });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), first);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  let valid;
  function render(scene, camera, day = 1, exterior = 1) {
    renderer.getDrawingBufferSize(size);
    if (!size.x || !size.y) return;
    if (world.width !== size.x || world.height !== size.y) {
      world.setSize(size.x, size.y);
      glow.setSize(Math.max(1, Math.ceil(size.x / 4)), Math.max(1, Math.ceil(size.y / 4)));
      uniforms.pixel.value.set(1 / size.x, 1 / size.y);
      valid = undefined;
    }
    if (valid === false) return fallback.render(scene, camera);
    const p = camera.projectionMatrix.elements;
    uniforms.lens.value.set(1 / p[0], 1 / p[5]);
    uniforms.clipRange.value.set(camera.near, camera.far);
    uniforms.daylight.value = day;
    uniforms.haze.value = exterior;
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(world);
      if (valid === undefined) {
        const gl = renderer.getContext();
        valid = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        if (!valid) {
          renderer.setRenderTarget(previous);
          return fallback.render(scene, camera);
        }
      }
      renderer.render(scene, camera);
      quad.material = first;
      renderer.setRenderTarget(glow);
      renderer.render(quad, flat);
      quad.material = final;
      renderer.setRenderTarget(previous);
      renderer.render(quad, flat);
    } finally {
      renderer.setRenderTarget(previous);
    }
  }
  return { render };
}
