// The wardrobe, in the armoury at the front door: you on a stand, turning; the looks there are (try any on, buy it, wear it); and for the one
// you're looking at, each part that takes a dye and the dyes there are. What you own and wear is the kit on the save (game/service.js,
// game/outfits.js); the body on the stand is the game's own, dressed by the same code that dresses you in the world (player/outfit.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wear, reserveBack } from '../player/outfit.js';
import { OUTFITS, DYES, BASE, dyeKey, hasLook, lookOf, zonesOf, worn } from '../game/outfits.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LINES = ['Armour', 'Flight', 'Service', 'Civil'];
const CSS = `
.wardrobe { display: grid; grid-template-columns: 190px 1fr; gap: 10px 12px; align-items: start; } .wardrobe .dyes { grid-column: 1 / -1; }
.wardrobe .wview { position: relative; height: 260px; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; background: radial-gradient(120% 90% at 50% 20%, #3a4450, #151a20 75%); cursor: grab; touch-action: none; }
.wardrobe .wview canvas { display: block; width: 100%; height: 100%; } .wardrobe .wview small { position: absolute; left: 8px; bottom: 6px; opacity: 0.7; font-size: 11px; pointer-events: none; }
.wardrobe ul.stock { max-height: 260px; } .wardrobe ul.stock li { cursor: pointer; } .wardrobe ul.stock li.see { background: rgba(255,255,255,0.05); } .wardrobe ul.stock li.head { cursor: default; padding: 8px 0 2px; border-top: 0; font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; opacity: 0.6; }
.wardrobe .dyes { margin-top: 0; } .wardrobe .dyes h4 { margin: 0 0 4px; font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.75; }
.wardrobe .zone { display: grid; grid-template-columns: 62px 1fr; gap: 6px; align-items: center; padding: 3px 0; } .wardrobe .zone > small { font-size: 11px; opacity: 0.8; }
.wardrobe .sw { display: flex; flex-wrap: wrap; gap: 3px; }
.wardrobe button.dye { width: 15px; height: 15px; min-width: 0; padding: 0; margin: 0; border-radius: 50%; border: 1px solid rgba(255,255,255,0.28); box-shadow: none; }
.wardrobe button.dye.on { outline: 2px solid var(--accent); outline-offset: 1px; } .wardrobe button.dye.lock { opacity: 0.45; border-style: dashed; } .wardrobe button.dye.try { outline: 2px dashed #fff; outline-offset: 1px; opacity: 1; }
.wardrobe .wbuy { display: flex; gap: 8px; align-items: center; margin-top: 8px; min-height: 30px; } .wardrobe .wbuy small { flex: 1; opacity: 0.8; }
@media (max-width: 680px) { .wardrobe { grid-template-columns: 1fr; } .wardrobe .wview { height: 300px; } }`;

export class Wardrobe {
  // A: { kit(), credits(), hasSave, buy(id) → { ok, why }, fit(slot, id), dye(look, zone, dyeId | null), body: url of the body's file }
  constructor(A) { this.A = A; this.see = null; this.trial = {}; this.note = ''; this.view = null; this.zones = null; }
  look() { return this.see || worn(this.A.kit()).look; }
  // the colours on the stand: what's saved for this look, with what's being tried over it
  dyesOf(look) { const K = this.A.kit(), d = {}; for (const [z, id] of Object.entries(K.dyes?.[look] || {})) if (DYES[id] && K.owned[dyeKey(id)]) d[z] = id; return { ...d, ...this.trial }; }
  html() {
    const A = this.A, K = A.kit(), cr = A.credits(), on = worn(K).look, look = this.look(), dyes = this.dyesOf(look), saved = K.dyes?.[look] || {};
    let line = null; const rows = Object.entries(OUTFITS).filter(([id]) => hasLook(id)).sort((a, b) => LINES.indexOf(a[1].line) - LINES.indexOf(b[1].line) || a[1].value - b[1].value).map(([id, O]) => {
      const key = 'outfit_' + id, own = !!K.owned[key], head = O.line !== line ? `<li class="head">${esc(line = O.line)}</li>` : '';
      return `${head}<li data-see="${id}" class="${id === on ? 'on' : ''}${id === look ? ' see' : ''}"><div><b>${esc(O.name)}</b><small>${esc(O.say)}</small></div>${own ? (id === on ? '<span class="tag">Worn</span>' : `<button data-wear="${id}">Wear</button>`) : `<button data-buy="${key}" ${A.hasSave && cr >= O.value ? '' : 'disabled'} class="buy">${O.value} cr</button>`}</li>`; }).join('');
    const Z = zonesOf(look, this.zones).filter(z => z.key !== 'pack'), ownLook = !!K.owned['outfit_' + look];
    const zones = Z.map(z => `<div class="zone"><small>${esc(z.name)}</small><div class="sw"><button class="dye${!dyes[z.key] ? ' on' : ''}" data-zone="${z.key}" data-dye="" title="As made" style="background:${z.colour}"></button>${Object.entries(DYES).map(([id, D]) => { const own = !!K.owned[dyeKey(id)], cur = dyes[z.key] === id;
      return `<button class="dye${cur ? (own && saved[z.key] === id ? ' on' : ' try') : ''}${own ? '' : ' lock'}" data-zone="${z.key}" data-dye="${id}" title="${esc(D.name)}${own ? '' : ` · ${D.value} cr`}" style="background:${D.hex}"></button>`; }).join('')}</div></div>`).join('');
    // what trying things on would cost: dyes on the stand you don't own
    const need = [...new Set(Object.values(this.trial).filter(id => id && !K.owned[dyeKey(id)]))], cost = need.reduce((n, id) => n + DYES[id].value, 0);
    const buy = need.length ? `<small>${need.map(id => esc(DYES[id].name)).join(', ')}: ${cost} cr</small><button data-buydyes="1" class="buy" ${A.hasSave && cr >= cost ? '' : 'disabled'}>Buy ${need.length > 1 ? 'the dyes' : 'the dye'}</button>` : `<small>${esc(this.note || (ownLook ? 'A dye you own colours any part of any look.' : 'Trying it on. Dyes stay on a look once it\'s yours.'))}</small>`;
    return `<div class="wardrobe"><div class="wview"><small>Drag to turn</small></div><div><ul class="stock">${rows}</ul></div><div class="dyes"><h4>${esc(OUTFITS[look]?.name || '')}: colours</h4>${zones || '<small>Nothing on this takes a dye.</small>'}<div class="wbuy">${buy}</div></div></div>`;
  }
  // after the panel's been drawn: the stand goes back in it, wearing what's being looked at
  mount(panel) {
    if (!document.getElementById('wardrobe-css')) { const s = document.createElement('style'); s.id = 'wardrobe-css'; s.textContent = CSS; document.head.append(s); }
    const host = panel.querySelector('.wview'); if (!host) return;
    this.view ||= new Stand(this.A.body); host.prepend(this.view.canvas); this.view.fit(host); const list = panel.querySelector('.wardrobe ul.stock'); if (list) { list.scrollTop = this.scroll || 0; list.addEventListener('scroll', () => { this.scroll = list.scrollTop; }, { passive: true }); }
    const look = this.look(), ids = this.dyesOf(look), dyes = Object.fromEntries(Object.entries(ids).filter(([, id]) => id).map(([z, id]) => [z, DYES[id].hex]));
    this.view.show({ ...lookOf(look), dyes }).then(r => { if (look === BASE && r && !this.zones) { this.zones = r.zones; this.redraw?.(); } });
  }
  // a click in the panel: → true when it was the wardrobe's (and the panel should be drawn again)
  async click(ev) {
    const A = this.A, K = A.kit(), b = ev.target.closest('button'), row = ev.target.closest('li[data-see]'); this.note = '';
    if (b?.dataset.wear) { await A.fit('outfit', 'outfit_' + b.dataset.wear); this.see = null; this.trial = {}; return true; }
    if (b?.dataset.buy?.startsWith('outfit_')) { const r = await A.buy(b.dataset.buy); if (r.ok) { await A.fit('outfit', b.dataset.buy); this.see = null; await this.keep(); } else this.note = `Can't buy that: ${r.why}.`; return true; }
    if (b?.dataset.buydyes) { for (const id of new Set(Object.values(this.trial))) if (id && !K.owned[dyeKey(id)]) { const r = await A.buy(dyeKey(id)); if (!r.ok) { this.note = `Can't buy that: ${r.why}.`; return true; } } await this.keep(); return true; }
    if (b?.dataset.zone) { const z = b.dataset.zone, id = b.dataset.dye || null, look = this.look();
      if ((!id || K.owned[dyeKey(id)]) && K.owned['outfit_' + look]) { delete this.trial[z]; await A.dye(look, z, id); } else this.trial[z] = id;      // (yours, on a look that's yours: it's done; otherwise it's tried on)
      return true; }
    if (row && !b) { const id = row.dataset.see; if (id !== this.look()) { this.see = id; this.trial = {}; } return true; }
    return false;
  }
  // what was being tried, now that it's owned, becomes what the look is
  async keep() { const K = this.A.kit(), look = this.look(); if (!K.owned['outfit_' + look]) return; for (const [z, id] of Object.entries(this.trial)) if (!id || K.owned[dyeKey(id)]) { await this.A.dye(look, z, id); delete this.trial[z]; } }
  dispose() { this.view?.dispose(); this.view = null; }
}

// the body on a stand: its own small renderer, the idle clip, a slow turn you can take hold of
class Stand {
  constructor(url) {
    const R = this.R = new THREE.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.toneMapping = THREE.ACESFilmicToneMapping; this.canvas = R.domElement;
    const S = this.S = new THREE.Scene(); S.add(new THREE.HemisphereLight(0xdfe8f2, 0x4a4640, 1.5));
    const key = new THREE.DirectionalLight(0xfff2df, 2.6); key.position.set(2, 4, 3); S.add(key); const rim = new THREE.DirectionalLight(0xa8c4ff, 1.4); rim.position.set(-3, 2.5, -2.5); S.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.62, 48), new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; S.add(floor);
    this.cam = new THREE.PerspectiveCamera(28, 1, 0.05, 30); this.yaw = 0.5; this.held = false; this.t = performance.now(); this.want = null; this.busy = null;
    this.ready = new GLTFLoader().loadAsync(url).then(g => { this.body = g.scene; S.add(g.scene); this.mixer = new THREE.AnimationMixer(g.scene); const c = g.animations.find(a => a.name === 'idle'); if (c) this.mixer.clipAction(c).play(); });
    const C = this.canvas; let px = 0;
    C.addEventListener('pointerdown', e => { this.held = true; px = e.clientX; C.setPointerCapture(e.pointerId); }); C.addEventListener('pointerup', () => { this.held = false; }); C.addEventListener('pointercancel', () => { this.held = false; });
    C.addEventListener('pointermove', e => { if (this.held) { this.yaw += (e.clientX - px) * 0.012; px = e.clientX; } });
    const tick = () => { if (!this.R) return; this.raf = requestAnimationFrame(tick); const now = performance.now(), dt = Math.min(0.1, (now - this.t) / 1000); this.t = now; if (!this.body || !C.isConnected) return;
      if (!this.held) this.yaw += dt * 0.35; this.mixer.update(dt); this.body.rotation.y = this.yaw; R.render(S, this.cam); };
    tick();
  }
  fit(host) { const w = host.clientWidth || 250, h = host.clientHeight || 400; this.R.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); const d = 1.02 / Math.tan(this.cam.fov * Math.PI / 360) / Math.min(1, this.cam.aspect * 1.9); this.cam.position.set(0, 1.0, d); this.cam.lookAt(0, 0.93, 0); }
  // one change of clothes at a time; the last one asked for is the one that's left on
  show(look) { this.want = look; return this.busy ||= this.ready.then(async () => { let r = null; while (this.want) { const L = this.want; this.want = null; try { r = await wear(this.body, L); reserveBack(this.body); } catch (e) { console.warn('wardrobe', e); } } this.busy = null; return r; }); }
  dispose() { cancelAnimationFrame(this.raf); this.R?.dispose(); this.R?.forceContextLoss?.(); this.canvas.remove(); this.R = null; }
}
