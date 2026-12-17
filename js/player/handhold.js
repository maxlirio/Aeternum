// What a climber's hand is actually on. The climber (player/climber.js) chooses holds from what a wall is made of; here a
// hold becomes a grip (player/grasp.js) on the real thing: a ledge is felt for in the meshes that are drawn there
// (render/probe.js findLedge: where its top really is, how far out its lip comes, how deep it is, what's behind it),
// a corner is the wall's own arris, a drainpipe is the pipe. Worked out once per hold and kept, in world space.
import * as THREE from 'three';
import { findLedge } from '../render/probe.js';

const cache = new Map();
// h: { p, n, kind, a, face: { key, t, w } }; side 'l'|'r'; toRender / fromRender map world ⇄ render space
export function gripOfHold(h, side, probe, toRender, fromRender) {
  const key = `${h.face.key}|${h.a}|${h.p[1].toFixed(2)}|${h.kind}|${h.press ? 1 : 0}|${side}`; let G = cache.get(key);
  if (!G) {
    const n = h.n, O = [n[0], 0, n[1]], t = h.face.t;
    if (h.felt?.ledge) G = { kind: h.felt.d > 1 ? 'top' : 'ledge', E: h.felt.E.slice(), O, Y: [0, 1, 0], d: Math.min(h.felt.d, 2), th: h.felt.th, felt: true };
    else if (h.kind === 'corner') { const atEnd = h.a > h.face.w / 2, s = atEnd ? 1 : -1, back = (atEnd ? h.face.w - h.a : h.a) + (h.felt && h.felt.proud > 0.02 ? h.felt.proud : 0); G = { kind: 'corner', E: [h.p[0] + t[0] * s * back, h.p[1], h.p[2] + t[1] * s * back], O, Y: [t[0] * s, 0, t[1] * s] }; }
    else if (h.kind === 'rung') G = { kind: 'pipe', E: h.p.slice(), O, Y: [0, 1, 0], r: 0.018, C: [0, 0], standoff: 0.02 };      // (round a ladder's rung, the palm down on it)
    else if (h.kind === 'pipe') { const R = [n[1], 0, -n[0]], k = side === 'r' ? 1 : -1; G = { kind: 'pipe', E: h.p.slice(), O, Y: [R[0] * k, 0, R[2] * k], r: h.r || 0.048, C: [0, 0], standoff: h.r ? 0.4 : 0.09 }; }
    else {
      const L = probe ? findLedge(probe, toRender(...h.p), n) : null;
      if (L) G = { kind: L.top ? 'top' : 'ledge', E: fromRender(...L.E), O, Y: [0, 1, 0], d: Math.min(L.d, 2), th: L.th, felt: true };
      else G = { kind: h.kind === 'top' ? 'top' : 'ledge', E: [h.p[0] + n[0] * 0.09, h.p[1], h.p[2] + n[1] * 0.09], O, Y: [0, 1, 0], d: 0.09, th: 0.1, felt: false };
    }
    if (h.press && (G.kind === 'top' || G.kind === 'ledge')) G = { ...G, kind: 'press' };
    if (cache.size > 400) cache.clear(); cache.set(key, G);
  }
  const E = toRender(...G.E); return { ...G, E };
}

// What's really at a hold on a wall (world space), for the climber to plan on (Climber.feel): how far the surface stands out there (a pilaster, a
// plate), and whether there's a lip near enough to be what you'd really use: a storey's band, a cornice, a sill. A hold takes the lip if its
// top is from 33 cm under it to 12 cm over it (a foot: 25 and 20) (holds come every 45 cm: so each lip is one hold's, and none is left with a hand or a toe in its middle).
const felt = new Map(); let feltFor = null;
export function feeler(probe, toRender, fromRender) {
  return (h, hand = true) => {
    if (feltFor !== probe) { felt.clear(); feltFor = probe; } const key = `${h.face.key}|${h.a.toFixed(2)}|${h.y.toFixed(2)}|${hand ? 'h' : 'f'}`; let q = felt.get(key); if (q !== undefined) return q;
    const s = h.a > h.face.w / 2 ? -1 : 1, t = h.face.t, n = h.n, k = h.kind === 'corner' ? 0.04 : 0, at = [h.p[0] + t[0] * s * k, h.p[1], h.p[2] + t[1] * s * k], P = toRender(...at), N = new THREE.Vector3(n[0], 0, n[1]), o = new THREE.Vector3(...P).addScaledVector(N, 0.5), list = probe.meshesNear(o, 1.5);
    const hit = probe.ray(o, N.clone().negate(), 0.9, list), proud = hit ? Math.max(-0.1, Math.min(0.3, 0.5 - hit.t)) : 0, L = findLedge(probe, [P[0], P[1] + 0.04, P[2]], n);
    const dy = L ? fromRender(...L.E)[1] - h.p[1] : 0; q = { proud, ledge: false };
    if (L && dy > (hand ? -0.33 : -0.25) && dy <= (hand ? 0.12 : 0.2) && L.d >= 0.03) q = { proud, ledge: true, dy, lip: L.lipO, d: L.d, th: L.th, E: fromRender(...L.E) };
    if (felt.size > 3000) felt.clear(); felt.set(key, q); return q; };
}
