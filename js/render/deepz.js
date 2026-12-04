// The depth buffer has to hold a hand in front of the lens and a city sixty kilometres off. Three's way is a logarithmic depth written by
// every pixel's shader, and a card can't then test depth before it shades: every wall behind a wall, and all the ground behind the town, was
// shaded in full and thrown away. That was most of each frame (the card busy 18 ms of 23 standing in the home town; under 1 ms without it).
//
// So depth here is the plain kind the card can test first, kept precise the other way: reversed (1 at the lens, falling to 0 at any
// distance: near / w) in a 32-bit float buffer, where the float's own fineness near zero matches the squeeze of far things toward zero.
// That needs: clip space 0..1 (EXT_clip_control), the depth test turned round, and a float depth buffer, which the page's own canvas can't
// have, so the picture is drawn into a buffer of ours and copied to the canvas at the end of the frame. Three isn't told any of it; its
// depth shader pieces are swapped for ours, and the calls it makes about depth are turned round on their way to the card. The shadow maps
// are drawn the ordinary way round (their shaders are left alone), so the turn is undone while they're drawn.
import * as THREE from 'three';

export const deep = { on: false, plain: fn => fn() };
// (asked before the renderer is made: with this on the canvas itself wants no smoothing, since ours is smoothed and copied to it)
export function deepSupported() {
  try { const c = document.createElement('canvas'), gl = c.getContext('webgl2'), ok = !!gl?.getExtension('EXT_clip_control'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return ok; } catch { return false; }
}
export function deepZ(renderer, smooth = true, direct = false) {
  const gl = renderer.getContext(), clip = gl.getExtension?.('EXT_clip_control');
  if (!clip || !renderer.capabilities.logarithmicDepthBuffer || (gl.getContextAttributes().antialias && !direct)) return false;
  // ---- the shaders: depth = near / w for a lens, the ordinary depth turned over for a flat projection; nothing written per pixel
  const C = THREE.ShaderChunk, L = THREE.ShaderLib;
  C.logdepthbuf_pars_vertex = ''; C.logdepthbuf_pars_fragment = ''; C.logdepthbuf_fragment = '';
  C.logdepthbuf_vertex = `#if defined( USE_LOGDEPTHBUF ) && ! defined( NO_DEEPZ )
	if ( isPerspectiveMatrix( projectionMatrix ) ) gl_Position.z = projectionMatrix[ 3 ][ 2 ] / ( projectionMatrix[ 2 ][ 2 ] - 1.0 );
	else gl_Position.z = 0.5 * ( gl_Position.w - gl_Position.z );
#endif`;
  for (const k of ['depth', 'distanceRGBA']) L[k].vertexShader = '#define NO_DEEPZ\n' + L[k].vertexShader;      // (what the shadow maps are drawn with)
  // ---- the card's depth state, turned round while `rev`
  const real = { depthFunc: gl.depthFunc.bind(gl), clearDepth: gl.clearDepth.bind(gl), polygonOffset: gl.polygonOffset.bind(gl) };
  const FL = { [gl.LESS]: gl.GREATER, [gl.LEQUAL]: gl.GEQUAL, [gl.GREATER]: gl.LESS, [gl.GEQUAL]: gl.LEQUAL };
  let rev = true, func = gl.LEQUAL, clr = 1, pf = 0, pu = 0;
  const apply = () => { clip.clipControlEXT(clip.LOWER_LEFT_EXT, rev ? clip.ZERO_TO_ONE_EXT : clip.NEGATIVE_ONE_TO_ONE_EXT); real.depthFunc(rev ? FL[func] ?? func : func); real.clearDepth(rev ? 1 - clr : clr); real.polygonOffset(rev ? -pf : pf, rev ? -pu : pu); };
  gl.depthFunc = f => { func = f; real.depthFunc(rev ? FL[f] ?? f : f); };
  gl.clearDepth = v => { clr = v; real.clearDepth(rev ? 1 - v : v); };
  gl.polygonOffset = (f, u) => { pf = f; pu = u; real.polygonOffset(rev ? -f : f, rev ? -u : u); };
  apply();
  // (the way round it was, for as long as fn takes: the shadow maps, and three's own flat passes, whose panels lie exactly on the 0 end of 0..1 and are cut off there)
  const plain = fn => { if (!rev) return fn(); rev = false; apply(); try { return fn(); } finally { rev = true; apply(); } };
  const sm = renderer.shadowMap, smRender = sm.render;
  sm.render = function (lights, scene, camera) { return plain(() => smRender.call(this, lights, scene, camera)); };
  if (direct) { deep.on = true; deep.plain = plain; return true; }      // (?zscreen, for measuring: straight to the canvas, whose depth is too coarse for far things)
  // ---- the buffer the picture is drawn into: colour as the canvas has it, depth in 32-bit float, smoothed; and a plain one it's resolved to
  const samples = smooth ? Math.min(4, gl.getParameter(gl.MAX_SAMPLES)) : 0;
  const fb = gl.createFramebuffer(), col = gl.createRenderbuffer(), dep = gl.createRenderbuffer(), fb2 = gl.createFramebuffer(), col2 = gl.createRenderbuffer();
  const rt = new THREE.WebGLRenderTarget(1, 1); rt.isXRRenderTarget = true; rt.texture.colorSpace = renderer.outputColorSpace;      // (three tone-maps and encodes into it as it does to the canvas)
  let W = 0, H = 0;
  const size = () => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; if (w === W && h === H) return; W = w; H = h;
    const was = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const store = (rb, fmt, n) => { gl.bindRenderbuffer(gl.RENDERBUFFER, rb); if (n) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h); };
    store(col, gl.RGBA8, samples); store(dep, gl.DEPTH_COMPONENT32F, samples); store(col2, gl.RGBA8, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, col); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dep);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb2); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, col2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, was);
    rt.width = w; rt.height = h; rt.viewport.set(0, 0, w, h); rt.scissor.set(0, 0, w, h);      // (not setSize: that would have three throw our buffer away)
    renderer.setRenderTargetFramebuffer(rt, fb);
  };
  // ---- "the canvas", to three and to the game, is that buffer
  const setRT = renderer.setRenderTarget.bind(renderer), getRT = renderer.getRenderTarget.bind(renderer);
  renderer.setRenderTarget = (t, a, b) => setRT(t || rt, a, b);
  renderer.getRenderTarget = () => { const t = getRT(); return t === rt ? null : t; };
  for (const k of ['setSize', 'setPixelRatio', 'setDrawingBufferSize']) { const f = renderer[k].bind(renderer); renderer[k] = (...a) => { f(...a); size(); renderer.setRenderTarget(getRT() === rt ? null : getRT()); }; }
  // copied to the canvas once whatever drew this frame is done
  const present = () => {
    const cur = getRT(); setRT(rt);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb2); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb2); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); if (cur !== rt) setRT(cur);
  };
  let due = false; const render = renderer.render.bind(renderer);
  renderer.render = (scene, camera) => { render(scene, camera); if (getRT() === rt && !due) { due = true; queueMicrotask(() => { due = false; present(); }); } };
  size(); renderer.setRenderTarget(null);
  deep.on = true; deep.present = present; deep.plain = plain;
  return true;
}
