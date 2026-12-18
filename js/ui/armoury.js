// The armoury: the front door as a place. You stand in it, in what you wear, holding what you're fitted out with; what you own hangs on the
// rack behind you; what there is to own is laid out as cards with a picture of each thing. Look at a card and you take that thing up to see it
// in your hands; buy it, fit it, and it's what you go in with. Then: deploy, or a life. Everything here is the game's own: the body and the way
// it holds things are player/adventurer.js, the weapons are their own models (render/weapons.js), the looks are player/outfit.js.
// A: what ui.frontDoor takes ({ hasSave, record, tier, member, areas, slots, itemsOf, kit, credits, buy, fit, dye, body }). → the same answer.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadAdventurer } from '../player/adventurer.js';
import { wear } from '../player/outfit.js';
import { worn, lookOf } from '../game/outfits.js';
import { ARMS, ARMS_BY_MODEL } from '../gen/weapons.js';
import { Wardrobe } from './wardrobe.js';
import { sparring } from '../render/sparring.js';
import { Sound } from '../render/sound.js';

const deckAudio = new Sound();

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
.arm { position: fixed; inset: 0; z-index: 40; color: var(--ink); font: inherit; background: #0b0e11; overflow: hidden; user-select: none; }
.arm canvas.room { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
.arm .shade { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(90deg, rgba(8,10,13,0.82) 0, rgba(8,10,13,0.25) 24%, rgba(8,10,13,0) 42%, rgba(8,10,13,0) 52%, rgba(8,10,13,0.72) 70%, rgba(8,10,13,0.9) 100%), linear-gradient(0deg, rgba(8,10,13,0.75) 0, rgba(8,10,13,0) 22%); }
.arm .who { position: absolute; left: 34px; top: 26px; width: 300px; } .arm .who p.fine { margin: 0 0 2px; letter-spacing: 0.22em; text-transform: uppercase; font-size: 11px; color: var(--dim); }
.arm .who h1 { margin: 0 0 8px; font-size: 30px; letter-spacing: 0.06em; font-weight: 600; } .arm .who .purse { margin-top: 10px; font-size: 22px; color: var(--accent); letter-spacing: 0.04em; } .arm .who .purse small { font-size: 11px; color: var(--dim); letter-spacing: 0.14em; text-transform: uppercase; margin-left: 6px; }
.arm .rail { position: absolute; left: 34px; top: 190px; width: 250px; display: flex; flex-direction: column; gap: 6px; }
.arm .rail button { margin: 0; text-align: left; padding: 9px 12px 9px 14px; background: rgba(16,20,25,0.72); border: 1px solid var(--line); border-left: 3px solid transparent; border-radius: 4px; backdrop-filter: blur(6px); }
.arm .rail button small { display: block; font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--dim); } .arm .rail button b { display: block; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arm .rail button.sel { border-left-color: var(--accent); background: rgba(30,36,43,0.9); } .arm .rail button:hover { background: rgba(30,36,43,0.9); }
.arm .go { position: absolute; left: 34px; bottom: 28px; width: 250px; } .arm .go button { margin: 6px 0 0; text-align: left; padding: 11px 14px; border-radius: 4px; } .arm .go button b { display: block; font-size: 15px; letter-spacing: 0.08em; text-transform: uppercase; } .arm .go button small { display: block; font-size: 11px; opacity: 0.8; }
.arm .go button.primary small { color: #2a3036; } .arm .go .foot { display: flex; gap: 6px; } .arm .go .foot button { font-size: 11px; padding: 6px 8px; opacity: 0.75; }
.arm .stock { position: absolute; right: 30px; top: 26px; bottom: 28px; width: min(470px, 40vw); display: flex; flex-direction: column; background: rgba(13,17,21,0.78); border: 1px solid var(--line); border-radius: 6px; backdrop-filter: blur(8px); }
.arm .stock h3 { margin: 0; padding: 14px 16px 10px; font-size: 12px; letter-spacing: 0.2em; text-transform: uppercase; color: var(--dim); display: flex; justify-content: space-between; border-bottom: 1px solid var(--line); } .arm .stock h3 span { color: var(--ink); }
.arm .cards { flex: 1; overflow-y: auto; padding: 10px; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: max-content; gap: 8px; align-content: start; }
.arm .kit { position: relative; margin: 0; padding: 0; text-align: left; background: linear-gradient(180deg, rgba(40,47,55,0.55), rgba(22,27,32,0.8)); border: 1px solid var(--line); border-radius: 4px; overflow: hidden; display: block; }
.arm .kit .pic { height: 84px; display: flex; align-items: center; justify-content: center; background: radial-gradient(90% 120% at 50% 40%, rgba(120,140,160,0.22), rgba(0,0,0,0) 70%); } .arm .kit img { max-width: 94%; max-height: 78px; display: block; filter: drop-shadow(0 6px 6px rgba(0,0,0,0.5)); }
.arm .kit .pic i { font-style: normal; font-size: 26px; letter-spacing: 0.1em; color: rgba(255,255,255,0.28); font-weight: 700; }
.arm .kit .nm { padding: 6px 9px 8px; border-top: 1px solid var(--line); } .arm .kit .nm b { display: block; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .arm .kit .nm small { display: block; font-size: 10.5px; color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arm .kit .ability {position:absolute;top:61px;left:7px;background:#071c25e0;color:#92e4d5;border-left:2px solid #78d4c4;padding:3px 6px;font:600 10px system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase}
.arm .kit .kt { position: absolute; right: 6px; top: 6px; font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; padding: 2px 6px; border-radius: 3px; background: rgba(0,0,0,0.55); color: var(--dim); }
.arm .kit.own .kt { color: var(--ink); } .arm .kit.on { border-color: var(--accent); } .arm .kit.on .kt { background: var(--accent); color: #14181c; } .arm .kit.see { outline: 2px solid rgba(255,255,255,0.75); outline-offset: -2px; } .arm .kit.far { opacity: 0.55; }
.arm .kd { border-top: 1px solid var(--line); padding: 12px 16px 14px; min-height: 96px; } .arm .kd b { font-size: 17px; } .arm .kd p { margin: 4px 0 10px; font-size: 12.5px; color: var(--dim); min-height: 30px; }
.arm .kd .bars { display: grid; grid-template-columns: 62px 1fr 62px 1fr; gap: 4px 8px; align-items: center; margin: 0 0 10px; font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--dim); } .arm .kd .bars i { display: block; height: 4px; background: rgba(255,255,255,0.1); border-radius: 2px; overflow: hidden; } .arm .kd .bars i u { display: block; height: 100%; background: var(--ink); }
.arm .kd .act { display: flex; gap: 8px; align-items: center; } .arm .kd .act button { margin: 0; width: auto; padding: 9px 18px; } .arm .kd .act small { color: var(--dim); font-size: 12px; }
.arm .stock .wardrobe { padding: 10px 14px; grid-template-columns: 1fr; overflow-y: auto; } .arm .stock .wardrobe .wview { display: none; } .arm .stock .wardrobe ul.stock { position: static; width: auto; max-height: 38vh; background: none; border: 0; display: block; backdrop-filter: none; }
.arm .standing { margin: 0; } .arm .wait { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); color: var(--dim); letter-spacing: 0.2em; text-transform: uppercase; font-size: 12px; }
.arm .rail { bottom: 222px; overflow-y: auto; }
.arm .drills { position: absolute; top: 26px; left: 42%; transform: translateX(-50%); display: flex; gap: 8px; }
.arm .drills button { width: auto; white-space: nowrap; font-size: 12px; padding: 9px 16px; margin: 0; background: #101921df; border: 1px solid #8c999f80; }
.arm .drills button[aria-pressed=true] { color: var(--accent); border-color: currentColor; }
.arm.spar > :not(.room,.drills) { display: none; }
.arm.spar .drills { top: auto; left: 50%; bottom: 18px; width: max-content; max-width: 95%; flex-wrap: wrap; justify-content: center; }
.arm.spar canvas.room { cursor: default; }
@media (max-height: 790px) { .arm .rail { top: 145px; gap: 3px; } .arm .rail button { padding-block: 5px; } }
@media (max-width: 1050px) { .arm:not(.spar) .drills { left: 14px; top: 115px; transform: none; } .arm .rail { top: 165px; } }
@media (max-width: 900px) { .arm .stock { width: 46vw; right: 10px; } .arm .who, .arm .rail, .arm .go { left: 12px; width: 200px; } .arm .cards { grid-template-columns: 1fr; } }`;

// ---- the weapons' own models, loaded once each: for the cards' pictures and the rack
const models = new Map();
const modelOf = adv => { let p = models.get(adv); if (!p) models.set(adv, p = new GLTFLoader().loadAsync(new URL(`../../assets/weapons/${adv}.glb`, import.meta.url).href).then(g => g.scene)); return p; };
// a picture of a thing from the side, the muzzle or the point to the right: drawn once by a little renderer of its own and kept
const pics = new Map(); let studio = null, queue = Promise.resolve();
function picOf(adv) {
  let p = pics.get(adv); if (p) return p;
  p = queue = queue.then(async () => {
    const W = ARMS_BY_MODEL[adv], scene = (await modelOf(adv)).clone(true);
    if (!studio) { const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(400, 170, false); R.setPixelRatio(1); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.25;
      const S = new THREE.Scene(); S.add(new THREE.HemisphereLight(0xe8f0f8, 0x3a3630, 2.2)); const k = new THREE.DirectionalLight(0xffffff, 3.2); k.position.set(-3, 4, 1.5); S.add(k); const f = new THREE.DirectionalLight(0x9fc0ff, 1.4); f.position.set(-2, -1, -3); S.add(f);
      studio = { R, S, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30) }; }
    const { R, S, cam } = studio, lo = W.lo, hi = W.hi, cz = (lo[2] + hi[2]) / 2, cy = (lo[1] + hi[1]) / 2, half = Math.max((hi[2] - lo[2]) / 2 * 1.06, (hi[1] - lo[1]) / 2 * 1.06 * 400 / 170);
    cam.left = -half; cam.right = half; cam.top = half * 170 / 400; cam.bottom = -half * 170 / 400; cam.updateProjectionMatrix(); cam.position.set(-6, cy + 0.6, cz - 1.1); cam.lookAt(0, cy, cz);
    S.add(scene); R.render(S, cam); S.remove(scene); return R.domElement.toDataURL('image/webp', 0.9);
  }).catch(e => { console.warn('picture', adv, e); return null; });
  pics.set(adv, p); return p;
}

// ---- the room: a floor of plates, a back wall of panels with a rack on it, lockers, a kit crate, lights. Every part its own mesh.
function buildRoom(S) {
  const M = (c, r = 0.7, m = 0.2, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e ? c : 0, emissiveIntensity: e });
  const steel = M(0x39424b, 0.55, 0.6), dark = M(0x1c2126, 0.8, 0.3), plate = M(0x2b3239, 0.75, 0.4), trim = M(0x566470, 0.4, 0.7), warm = M(0xffd9a0, 0.4, 0, 2.4), cold = M(0xbfe0ff, 0.4, 0, 2.2), amber = M(0xe0a24a, 0.5, 0.2, 0.9), rubber = M(0x121518, 0.95, 0);
  const g = new THREE.Group(), box = (m, w, h, d, x, y, z, sh = true) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; g.add(o); return o; };
  // floor: plates with seams between them, a ring where you stand
  for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) box((i + j) % 2 ? plate : dark, 1.18, 0.06, 1.18, i * 1.2, -0.03, j * 1.2, false);
  { const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.84, 64), amber); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.003; g.add(ring); const pad = new THREE.Mesh(new THREE.CircleGeometry(0.78, 64), rubber); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.002; pad.receiveShadow = true; g.add(pad); }
  // back wall: panels between ribs, a kick rail, a header with a light strip in it
  const WZ = -2.3; box(dark, 11, 3.6, 0.2, 0, 1.8, WZ - 0.12, false);
  for (let i = -4; i <= 4; i++) { box(steel, 0.12, 3.4, 0.14, i * 1.2 - 0.6, 1.7, WZ); box(plate, 1.06, 1.5, 0.05, i * 1.2, 2.6, WZ + 0.02, false); }
  box(trim, 11, 0.12, 0.2, 0, 0.14, WZ + 0.05); box(steel, 11, 0.26, 0.34, 0, 3.42, WZ + 0.1); box(cold, 9.5, 0.035, 0.05, 0, 3.27, WZ + 0.2, false);
  // the rack: two rails on stand-offs, pegs in pairs for each thing hung on it
  const rack = { slots: [], z: WZ + 0.2 };
  for (const y of [1.95, 1.3]) { box(trim, 5.6, 0.05, 0.05, 0, y, WZ + 0.13); for (const x of [-2.7, -0.9, 0.9, 2.7]) box(steel, 0.05, 0.05, 0.14, x, y, WZ + 0.07); }
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { const x = -2.1 + c * 1.4, y = r ? 1.3 : 1.95; for (const dx of [-0.22, 0.22]) { box(trim, 0.03, 0.03, 0.2, x + dx, y - 0.04, WZ + 0.22); box(rubber, 0.04, 0.05, 0.03, x + dx, y - 0.02, WZ + 0.32); } rack.slots.push([x, y + 0.02, WZ + 0.26]); }
  // lockers either side, each a carcass, a door with a handle and a vent, a number plate
  for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) { const x = sx * (3.9 + k * 0.82); box(steel, 0.78, 2.2, 0.6, x, 1.1, WZ + 0.36); box(plate, 0.7, 2.06, 0.03, x, 1.12, WZ + 0.675); box(trim, 0.03, 0.22, 0.04, x + 0.26, 1.15, WZ + 0.7); for (let v = 0; v < 4; v++) box(dark, 0.4, 0.018, 0.02, x, 1.86 + v * 0.045, WZ + 0.695, false); box(amber, 0.12, 0.05, 0.01, x - 0.2, 2.08, WZ + 0.695, false); }
  // a bench under the rack with a vice plate and two ammunition tins on it
  box(steel, 3.2, 0.06, 0.62, 0, 0.9, WZ + 0.5); for (const x of [-1.5, 1.5]) for (const z of [0.24, 0.74]) box(trim, 0.06, 0.9, 0.06, x, 0.45, WZ + z); box(plate, 3.0, 0.04, 0.5, 0, 0.3, WZ + 0.5);
  box(M(0x4b5a3c, 0.8, 0.2), 0.34, 0.2, 0.18, -1.05, 1.03, WZ + 0.5); box(M(0x4b5a3c, 0.8, 0.2), 0.34, 0.2, 0.18, -0.66, 1.03, WZ + 0.52); box(trim, 0.2, 0.012, 0.03, -1.05, 1.14, WZ + 0.5); box(trim, 0.2, 0.012, 0.03, -0.66, 1.14, WZ + 0.52);
  // the kit crate at your feet, lid back against its stay: what's handed to you comes out of it
  const crate = new THREE.Group(); crate.position.set(1.05, 0, -0.25); crate.rotation.y = -0.5; crate.scale.setScalar(0.82); g.add(crate);
  { const C = (m, w, h, d, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; crate.add(o); return o; }, ol = M(0x3d4a37, 0.85, 0.2);
    C(ol, 1.0, 0.05, 0.42, 0, 0.025, 0); C(ol, 1.0, 0.3, 0.04, 0, 0.17, 0.19); C(ol, 1.0, 0.3, 0.04, 0, 0.17, -0.19); C(ol, 0.04, 0.3, 0.42, 0.48, 0.17, 0); C(ol, 0.04, 0.3, 0.42, -0.48, 0.17, 0);
    const lid = C(ol, 1.0, 0.04, 0.42, 0, 0.5, -0.33); lid.rotation.x = -1.25; C(trim, 0.06, 0.05, 0.02, 0.3, 0.26, 0.215); C(trim, 0.06, 0.05, 0.02, -0.3, 0.26, 0.215); C(rubber, 0.9, 0.03, 0.34, 0, 0.065, 0); }
  // overhead: two strip lights on drops
  for (const x of [-1.6, 1.6]) { box(steel, 1.4, 0.06, 0.16, x, 3.2, 0.2, false); box(warm, 1.3, 0.02, 0.1, x, 3.165, 0.2, false); for (const dx of [-0.6, 0.6]) box(trim, 0.02, 0.4, 0.02, x + dx, 3.42, 0.2, false); }
  S.add(g);
  S.add(new THREE.HemisphereLight(0xaec0d2, 0x2a2622, 0.9));
  const key = new THREE.SpotLight(0xffe6c4, 80, 12, 0.62, 0.55, 1.3); key.position.set(1.7, 3.6, 2.6); key.target.position.set(0, 1, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; S.add(key, key.target);
  const rim = new THREE.SpotLight(0x8fb8ff, 30, 10, 0.7, 0.6, 1.4); rim.position.set(-2.6, 2.6, -1.6); rim.target.position.set(0, 1.2, 0); S.add(rim, rim.target);
  const wall = new THREE.PointLight(0xbfe0ff, 5, 7, 1.6); wall.position.set(0, 2.9, WZ + 0.7); S.add(wall);
  return { rack, crate };
}

export function armoury(A) {
  if (!document.getElementById('armoury-css')) { const s = document.createElement('style'); s.id = 'armoury-css'; s.textContent = CSS; document.head.append(s); }
  const e = esc, root = document.createElement('div'); root.className = 'arm';
  root.innerHTML = `<canvas class="room"></canvas><div class="shade"></div><div class="who"></div><div class="rail"></div><div class="go"></div><div class="stock"></div><div class="wait">Opening the armoury</div>`;
  document.body.append(root);
  const $ = q => root.querySelector(q), canvas = $('canvas.room');
  const controls = document.createElement('div');
  controls.className = 'drills';
  const entry = '<button data-drill="open">Sparring deck</button><button data-drill="assault">Assault range</button>';
  controls.innerHTML = entry;
  root.append(controls);
  const R = new THREE.WebGLRenderer({ canvas, antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.35; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const S = new THREE.Scene(); S.background = new THREE.Color(0x0b0e11); S.fog = new THREE.Fog(0x0b0e11, 7, 15);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 40), room = buildRoom(S);
  // where the camera stands for each thing you're choosing, and where it's looking (the body is at the origin, left of the middle of the picture)
  const VIEWS = { primary: [[1.55, 1.45, 4.3], [0.75, 1.08, 0]], sidearm: [[1.3, 1.35, 3.5], [0.62, 1.1, 0]], melee: [[1.55, 1.4, 4.3], [0.75, 1.02, 0]], armour: [[1.2, 1.5, 3.3], [0.58, 1.28, 0]], carry: [[1.2, 1.2, 3.3], [0.58, 1.0, 0]], outfit: [[1.75, 1.3, 5.0], [0.85, 0.98, 0]] };
  const at = new THREE.Vector3(...VIEWS.primary[0]), look = new THREE.Vector3(...VIEWS.primary[1]); cam.position.copy(at);
  const fitSize = () => { const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; fitSize(); addEventListener('resize', fitSize);
  let tab = A.slots[0][0], see = null, note = '', avatar = null, yaw = 0.35, yawTo = 0.35, drag = null, raf = 0, last = performance.now(), dead = false, inHand = undefined, handing = null, racked = [];
  const wardrobe = new Wardrobe(A), stand = { canvas: document.createElement('span'), fit() {}, dispose() {}, show: L => dress(L) }; wardrobe.view = stand;
  const rehearse = new URLSearchParams(location.search).has('rehearse');
  let deck, watching = false, selection = 0;
  const leave = () => {
    watching = false;
    root.classList.remove('spar');
    controls.innerHTML = entry;
    last = performance.now();
  };
  const escape = event => { if (watching && event.key === 'Escape') leave(); };
  addEventListener('keydown', escape);
  const renderBout = dt => {
    deck.draw(R, cam.aspect, dt);
    const state = deck.state(), toggle = $('[data-drill="toggle"]');
    const label = state.ended ? 'Replay' : state.paused ? 'Resume' : 'Pause';
    if (toggle.textContent !== label) toggle.textContent = label;
  };
  controls.addEventListener('click', async event => {
    event.stopPropagation();
    const button = event.target.closest('button');
    if (!button) return;
    const action = button.dataset.drill;
    if (action === 'assault') { window.open('./assault.html','_blank','noopener'); return; }
    if (action === 'leave') return leave();
    if (action === 'toggle') { deck.toggle(); renderBout(0); return; }
    if (action === 'open') {
      deckAudio.wake();
      button.disabled = true;
      button.textContent = 'Opening deck…';
      try { deck ??= await sparring(A.body, (strength, fall) => deckAudio.contact(null, strength, fall)); }
      catch (error) { console.warn('sparring', error); button.disabled = false; button.textContent = 'Retry sparring'; return; }
      if (dead) return;
      watching = true;
      drag = null;
      root.classList.add('spar');
      controls.innerHTML = deck.titles.map((title, index) => `<button data-drill="${index}">${title}</button>`).join('') +
        '<button data-drill="toggle">Pause</button><button data-drill="leave">Back to armoury</button>';
    } else selection = Number(action);
    deck.start(selection);
    deck.titles.forEach((title, index) => $(`[data-drill="${index}"]`).setAttribute('aria-pressed', String(selection === index)));
    renderBout(0);
  });
  if (rehearse) {
    window.render_game_to_text = () => JSON.stringify(watching ? deck.state() : { mode: 'armoury', tab, inHand, weights: avatar?.weights() });
    window.advanceTime = ms => { if (watching) renderBout(ms / 1000); };
  }
  const isWeapon = slot => slot === 'primary' || slot === 'sidearm' || slot === 'melee';
  // what's on: the look, put on the body as the world puts it on
  let dressing = Promise.resolve(null);
  const dress = L => dressing = dressing.then(() => avatar ? wear(avatar.object, L).catch(err => { console.warn('armoury look', err); return null; }) : null);
  // what's in the hands. Taking a thing up: down to the crate for it, and up with it (the pack's own pick-up); a long gun then comes to the shoulder, a blade is tried once
  const take = id => {
    if (!avatar || inHand === id) return; inHand = id; const tk = handing = {};
    avatar.aimGun(0, 0);
    if (!id) { avatar.setHeld(null); return; }
    const A0 = ARMS[id], t0 = avatar.take?.('pick_up', { rate: 1.5, still: true });
    setTimeout(() => { if (handing !== tk || dead) return; avatar.setHeld(id);
      setTimeout(() => { if (handing !== tk || dead) return; if (A0?.ranged) { avatar.aimGun(1, 0); setTimeout(() => { if (handing === tk && !dead) avatar.aimGun(0, 0); }, 2200); } else avatar.melee(id); }, t0 ? 1300 : 500); }, t0 ? 620 : 0);
  };
  // the rack: what you own of the kind you're looking at hangs there (but not what's in your hands)
  const hang = async () => { const K = A.kit(), slot = isWeapon(tab) ? tab : 'primary', mine = A.itemsOf(slot).filter(it => K.owned[it.id] && ARMS[it.id]?.adv && it.id !== inHand).slice(0, room.rack.slots.length), tk = hang.n = (hang.n || 0) + 1;
    const next = []; for (let i = 0; i < mine.length; i++) { const adv = ARMS[mine[i].id].adv, W = ARMS_BY_MODEL[adv]; let m; try { m = (await modelOf(adv)).clone(true); } catch { continue; } if (hang.n !== tk || dead) return;
      const [x, y, z] = room.rack.slots[i], g = new THREE.Group(), L = W.hi[2] - W.lo[2], sc = Math.min(1, 1.25 / L); m.position.set(0, -W.hi[1], -(W.lo[2] + W.hi[2]) / 2); g.add(m); g.rotation.y = Math.PI / 2; g.scale.setScalar(sc); g.position.set(x, y, z); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); next.push(g); }
    for (const g of racked) S.remove(g); racked = next; for (const g of racked) S.add(g); };
  const statBars = it => { const W = ARMS[it.id]; if (!W) return ''; const bar = (l, v) => `<span>${l}</span><i><u style="width:${Math.round(Math.max(0.04, Math.min(1, v)) * 100)}%"></u></i>`;
    return `<div class="bars">${bar('Damage', W.dmg / 170)}${bar('Rate', W.ranged ? 0.07 / W.every * 1.0 : 0.5 / W.every)}${bar(W.ranged ? 'Range' : 'Reach', W.ranged ? W.reach / 420 : W.reach / 3)}${bar('Handling', 1 - W.kg / 10)}</div>`; };
  const draw = () => {
    const K = A.kit(), cr = A.credits(), { record, tier, hasSave, member, areas } = A;
    $('.who').innerHTML = `<p class="fine">Aeternum · Armoury</p><h1>${hasSave ? e(record.name) : 'Someone new'}</h1>${tier ? `<div class="standing"><b>${e(tier.name)}</b> <span>${record.renown} standing${tier.next ? ` · ${tier.toNext} to ${e(tier.next.name)}` : ''}</span><i><b style="width:${Math.round(tier.frac * 100)}%"></b></i></div>` : `<p class="fine" style="letter-spacing:0.02em;text-transform:none">Issue kit, and what's in your pocket. What you earn out there is yours for good.</p>`}${hasSave ? `<div class="purse">${cr}<small>credits</small></div>` : ''}`;
    $('.rail').innerHTML = A.slots.map(([k, label]) => { const it = K.loadout[k] ? A.itemsOf(k).find(q => q.id === K.loadout[k]) : null; return `<button data-tab="${k}" class="${k === tab ? 'sel' : ''}"><small>${e(label)}</small><b>${it ? e(it.name) : '—'}</b></button>`; }).join('');
    $('.go').innerHTML = areas.filter(a => a.ready).map(a => `<button data-a="area" data-k="${a.key}" class="${a.key === 'war' ? 'primary' : ''}"><b>${e(a.name)}</b><small>${e(a.key === 'war' ? 'Onto the war, with what you\'re fitted out with.' : 'No orders: the world as it is.')}</small></button>`).join('') + `<div class="foot">${hasSave ? `<button data-a="new" class="ghost">Start over</button>` : ''}<button data-a="restore" class="ghost">Restore…</button></div>`;
    const label = A.slots.find(s => s[0] === tab)[1];
    if (tab === 'outfit') { $('.stock').innerHTML = `<h3>${e(label)} <span></span></h3>${wardrobe.html()}`; wardrobe.mount(root); return; }
    const items = A.itemsOf(tab), on = K.loadout[tab], cur = items.find(q => q.id === (see || on)) || items[0];
    const cards = items.map(it => { const own = !!K.owned[it.id], adv = ARMS[it.id]?.adv, W = ARMS[it.id];
      return `<button class="kit${own ? ' own' : ''}${it.id === on ? ' on' : ''}${it.id === cur?.id ? ' see' : ''}${!own && cr < it.value ? ' far' : ''}" data-see="${it.id}"><span class="kt">${it.id === on ? 'Fitted' : own ? 'Owned' : it.value + ' cr'}</span><div class="pic">${adv ? `<img data-pic="${adv}" alt="">` : `<i>${e(it.name.split(' ').map(w => w[0]).join('').slice(0, 3).toUpperCase())}</i>`}</div>${W?.effect ? `<span class="ability">${e(W.effect.label)}</span>` : ''}<div class="nm"><b>${e(it.name)}</b><small>${W ? `${W.dmg} dmg · ${W.ranged ? Math.round(60 / W.every) + '/min · ' + W.reach + ' m' : W.reach + ' m reach'}` : e(it.say || '')}</small></div></button>`; }).join('');
    const own = cur && !!K.owned[cur.id], fixed = tab === 'armour' || tab === 'carry';
    const act = !cur ? '' : cur.id === on ? `<small>Fitted.</small>${fixed ? '' : `<button data-fit="" class="ghost">Leave it behind</button>`}` : own ? `<button data-fit="${cur.id}" class="primary">Fit</button>` : `<button data-buy="${cur.id}" class="primary" ${hasSave && cr >= cur.value ? '' : 'disabled'}>Buy · ${cur.value} cr</button><small>${!hasSave ? 'Buying opens once you\'ve begun.' : cr < cur.value ? `${cur.value - cr} cr short` : ''}</small>`;
    const scroll = $('.cards')?.scrollTop || 0;
    $('.stock').innerHTML = `<h3>${e(label)} <span>${items.filter(q => K.owned[q.id]).length} of ${items.length} owned</span></h3><div class="cards">${cards}</div><div class="kd">${cur ? `<b>${e(cur.name)}</b><p>${e(note || cur.say || '')}</p>${statBars(cur)}<div class="act">${act}</div>` : ''}</div>`;
    $('.cards').scrollTop = scroll;
    for (const img of root.querySelectorAll('img[data-pic]')) { const adv = img.dataset.pic; picOf(adv).then(u => { if (u && img.isConnected) img.src = u; }); }
  };
  const showTab = () => { const V = VIEWS[tab] || VIEWS.primary; at.set(...V[0]); look.set(...V[1]); const K = A.kit(); see = null; note = '';
    if (tab === 'outfit') take(K.loadout.primary || K.loadout.sidearm || K.loadout.melee || null); else if (isWeapon(tab)) take(K.loadout[tab] || null); hang(); draw(); };
  return new Promise(res => {
    const done = r => { dead = true; cancelAnimationFrame(raf); removeEventListener('resize', fitSize); wardrobe.view = null; try { studio?.R.dispose(); studio?.R.forceContextLoss?.(); } catch { } studio = null; pics.clear(); queue = Promise.resolve();
      removeEventListener('keydown', escape);
      if (rehearse) { delete window.render_game_to_text; delete window.advanceTime; }
      try { R.dispose(); R.forceContextLoss?.(); } catch { } root.remove(); res(r); };
    root.addEventListener('click', async ev => {
      if (tab === 'outfit' && ev.target.closest('.wardrobe')) { if (!ev.target.closest('button')?.disabled && await wardrobe.click(ev)) { draw(); } return; }
      const b = ev.target.closest('button'); if (!b || b.disabled) return; note = '';
      if (b.dataset.tab) { if (b.dataset.tab !== tab) { tab = b.dataset.tab; showTab(); } return; }
      if (b.dataset.see) { see = b.dataset.see; if (isWeapon(tab)) { take(see); hang(); } return draw(); }
      if (b.dataset.buy) { const r = await A.buy(b.dataset.buy); if (!r.ok) note = `Can't buy that: ${r.why}.`; else { await A.fit(tab, b.dataset.buy); see = null; if (isWeapon(tab)) { take(b.dataset.buy); hang(); } } return draw(); }
      if (b.dataset.fit !== undefined) { await A.fit(tab, b.dataset.fit || null); see = null; if (isWeapon(tab)) { take(A.kit().loadout[tab] || null); hang(); } return draw(); }
      const a = b.dataset.a; if (!a) return;
      if (a === 'new' && A.hasSave && !confirm('Erase this character, their universe, everything they own and everything that happened?')) return;
      done(a === 'area' ? { a, area: b.dataset.k } : { a });
    });
    canvas.addEventListener('pointerdown', ev => { drag = ev.clientX; canvas.setPointerCapture(ev.pointerId); }); canvas.addEventListener('pointerup', () => { drag = null; }); canvas.addEventListener('pointercancel', () => { drag = null; });
    canvas.addEventListener('pointermove', ev => { if (drag != null) { yawTo += (ev.clientX - drag) * 0.01; drag = ev.clientX; } });
    const frame = () => { if (dead) return; raf = requestAnimationFrame(frame); const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (watching) { if (!rehearse) renderBout(dt); return; }
      cam.position.lerp(at, 1 - Math.exp(-dt * 3.2)); cam.lookAt(look);
      if (avatar) { yaw += (yawTo - yaw) * (1 - Math.exp(-dt * 8)); avatar.object.rotation.y = yaw; try { avatar.update(dt, 0, true); } catch (err) { if (!frame.said) { frame.said = true; console.warn('armoury body', err); } } }
      R.render(S, cam); };
    draw(); frame();
    const K0 = A.kit(), W0 = worn(K0);
    loadAdventurer(A.body, { file: W0.file, hair: W0.hair, dyes: W0.dyes }).then(a => { if (dead) return; avatar = a; a.planet = { universeSeed: [0, 0], seed: 0 }; a.object.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); S.add(a.object); $('.wait')?.remove(); showTab(); })
      .catch(err => { console.warn('armoury', err); $('.wait').textContent = 'The armoury is shut: the plain list instead'; done({ a: 'fallback' }); });
  });
}
