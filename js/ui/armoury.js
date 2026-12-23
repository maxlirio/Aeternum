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
import { weaponShow, moveOf } from './weapon-show.js';
import { Sound } from '../render/sound.js';

const deckAudio = new Sound();

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slotArt = {
  primary:'M2 11h6l2-3h8v3h10m-26 0v6l7-3h3l-2 6h3l2-6h6v-3m-5 3 2 5h3l-2-5',
  sidearm:'M6 8h18v5h-8l-1 4h-4l-1 5H6l2-9H6zm5 9 1-4h4',
  melee:'M6 23 11 18M7 15l8 8m-5-6L21 6l5-1-1 5-12 11',
  armour:'M6 7 12 5l3 3 3-3 6 2-2 6 2 2-3 9-6 2-6-2-3-9 2-2zM9 14l6 3 6-3m-6 3v6',
  carry:'M8 24h14V10l-4-4h-6l-4 4zM8 16h14M8 12h14M5 14v8m20-8v8',
  outfit:'M11 5 5 8l-3 7 5 2 2-4v12h12V13l2 4 5-2-3-7-6-3c-1 5-7 5-8 0',
};
const slotIcon = key => `<svg viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="${slotArt[key]}"/></svg>`;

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
      const S = new THREE.Scene(); S.add(new THREE.HemisphereLight(0xe8f0f8, 0x8fa7ba, 3.6)); const k = new THREE.DirectionalLight(0xffffff, 4.6); k.position.set(-3, 4, 1.5); S.add(k); const f = new THREE.DirectionalLight(0xa6dffe, 3.1); f.position.set(-2, -1, -3); S.add(f);
      studio = { R, S, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30) }; }
    const { R, S, cam } = studio, lo = W.lo, hi = W.hi, cz = (lo[2] + hi[2]) / 2, cy = (lo[1] + hi[1]) / 2, half = Math.max((hi[2] - lo[2]) / 2 * 1.06, (hi[1] - lo[1]) / 2 * 1.06 * 400 / 170);
    cam.left = -half; cam.right = half; cam.top = half * 170 / 400; cam.bottom = -half * 170 / 400; cam.updateProjectionMatrix(); cam.position.set(-6, cy + 0.6, cz - 1.1); cam.lookAt(0, cy, cz);
    S.add(scene); R.render(S, cam); S.remove(scene); return R.domElement.toDataURL('image/webp', 0.9);
  }).catch(e => { pics.delete(adv); console.warn('picture', adv, e); return null; });
  pics.set(adv, p); return p;
}

// ---- the room: a floor of plates, a back wall of panels with a rack on it, lockers, turntable, lights. Every part its own mesh.
function buildRoom(S) {
  const M = (c, r = 0.7, m = 0.2, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e ? c : 0, emissiveIntensity: e });
  const steel = M(0x263b47, 0.55, 0.6), dark = M(0x1c2126, 0.8, 0.3), plate = M(0x18232e, 0.75, 0.4), trim = M(0x566470, 0.4, 0.7), warm = M(0xffd9a0, 0.4, 0, 2.4), cold = M(0xbfe0ff, 0.4, 0, 2.2), amber = M(0x82eadc, 0.5, 0.2, 1.72), rubber = M(0x121518, 0.95, 0);
  const g = new THREE.Group(), box = (m, w, h, d, x, y, z, sh = true) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; g.add(o); return o; };
  // floor: plates with seams between them, a ring where you stand
  for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) box((i + j) % 2 ? plate : dark, 1.18, 0.06, 1.18, i * 1.2, -0.03, j * 1.2, false);
  { const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.798, 96), amber); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.003; g.add(ring); const pad = new THREE.Mesh(new THREE.CircleGeometry(0.78, 64), rubber); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.002; pad.receiveShadow = true; g.add(pad); }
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
  // Ribbed infill and recessed tool panels flank the lit stand.
  for (const sign of [-1,1]) {
    for (let i=0;i<12;i++) {
      const x = sign * (2.18 + .103*i);
      box(i%2 ? steel : dark,.058,2.68,.08,x,1.71,WZ+.075,false);
    }
    box(dark,.45,.84,.14,sign*2.65,1.04,WZ+.14,false);
    for (let j=0;j<5;j++) box(j===1?amber:trim,.24,.019,.02,sign*2.65,.84+j*.084,WZ+.22,false);
    for (let j=0;j<7;j++) box(steel,.051,.32,.063,sign*(1.22+j*.09),.44,WZ+.095,false);
  }
  // Index marks on the turntable. Keep the centre clear for long melee arcs.
  const brass = M(0xfebb6b,.35,.46,1.4), slate = M(0x293c49,.48,.61);
  const disc = new THREE.Mesh(new THREE.RingGeometry(.805,1.04,96),slate);
  disc.rotation.x = -Math.PI/2; disc.position.y=.001; disc.receiveShadow=true; g.add(disc);
  for (let i=0;i<64;i++) {
    const a=i*Math.PI/32;
    box(i%8?trim:brass,.012,.003,i%8?.05:.15,.92*Math.sin(a),.005,.92*Math.cos(a),false).rotation.y=a;
  }
  // Recessed iris on the back wall. Split the arcs around the retaining lugs.
  const iris = new THREE.Group();
  iris.position.set(.36,1.33,WZ+.075);
  g.add(iris);
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    for (const [r,width,mat] of [[1.34,.095,dark],[1.32,.014,trim],[1.29,.018,amber],[1.17,.035,slate],[1.105,.007,steel]]) {
      const arc = new THREE.Mesh(new THREE.RingGeometry(r,r+width,24,1,a+.034,Math.PI/4-.068),mat);
      iris.add(arc);
    }
    box(trim,.07,.22,.07,iris.position.x+1.28*Math.sin(a),1.33+1.28*Math.cos(a),WZ+.11,false).rotation.z=-a;
  }
  for (const sign of [-1,1]) {
    const x=sign*1.84;
    box(dark,.26,3.18,.1,x,1.65,-2.16);
    box(cold,.036,2.59,.026,x,1.87,-2.094,false);
    for(let i=0;i<8;i++)box(i===6?brass:slate,.155,.054,.08,x,.22+.099*i,-2.06,false);
    for(let i=0;i<4;i++)box(i===2?amber:steel,.061,.042,.02,x+.26*sign,2.53+i*.076,-2.18,false);
  }
  const kicker=new THREE.PointLight(0x39ddf1,5,4.8);
  kicker.position.set(-.32,1.62,-1.39);S.add(kicker);
  const fill=new THREE.DirectionalLight(0xc5deff,1.4);fill.position.set(-3,2,4);S.add(fill);
  const strip=new THREE.DirectionalLight(0x3ed9fd,2.3);strip.position.set(1,1,-3);S.add(strip);
  const glint=new THREE.PointLight(0xffb366,0,2);
  S.add(glint);
  // overhead: two strip lights on drops
  for (const x of [-1.6, 1.6]) { box(steel, 1.4, 0.06, 0.16, x, 3.2, 0.2, false); box(warm, 1.3, 0.02, 0.1, x, 3.165, 0.2, false); for (const dx of [-0.6, 0.6]) box(trim, 0.02, 0.4, 0.02, x + dx, 3.42, 0.2, false); }
  S.add(g);
  S.add(new THREE.HemisphereLight(0xaec0d2, 0x2a2622, 0.9));
  const key = new THREE.SpotLight(0xffe6c4, 52, 12, 0.62, 0.55, 1.3); key.position.set(1.7, 3.6, 2.6); key.target.position.set(0, 1, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; S.add(key, key.target);
  const rim = new THREE.SpotLight(0x8fb8ff, 41, 10, 0.7, 0.6, 1.4); rim.position.set(-2.6, 2.6, -1.6); rim.target.position.set(0, 1.2, 0); S.add(rim, rim.target);
  const wall = new THREE.PointLight(0x60829e, 2, 7, 1.6); wall.position.set(0, 2.9, WZ + 0.7); S.add(wall);
  return { rack, glint };
}

export function armoury(A) {
  if (!document.getElementById('armoury-css')) { const link = document.createElement('link');
    link.id = 'armoury-css'; link.rel = 'stylesheet';
    link.href = new URL('./armoury.css', import.meta.url).href; document.head.append(link); }
  const e = esc, root = document.createElement('div'); root.className = 'arm';
  root.innerHTML = `<canvas class="room"></canvas><div class="shade"></div><div class="who"></div><div class="rail"></div><div class="go"></div><div class="stock"></div><div class="stand-tools"></div>
    <div class="presentation" hidden><div role="status"><small></small><strong></strong><i></i></div><button data-skip>Skip</button></div>
    <div class="wait">Opening the armoury</div>`;
  document.body.append(root);
  const $ = q => root.querySelector(q), canvas = $('canvas.room');
  const controls = document.createElement('div');
  controls.className = 'drills';
  const entry = '<button data-drill="open">Sparring deck</button><button data-drill="assault">Assault range</button>';
  controls.innerHTML = entry;
  root.append(controls);
  const R = new THREE.WebGLRenderer({ canvas, antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const S = new THREE.Scene(); S.background = new THREE.Color(0x0b0e11); S.fog = new THREE.Fog(0x0b0e11, 7, 15);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 40), room = buildRoom(S);
  const show = weaponShow(room.glint, deckAudio, root, $('.presentation'));
  const at = new THREE.Vector3(), look = new THREE.Vector3();
  const shotAt = at.clone(), shotLook = at.clone();
  // Centre the stand in the open space between the two menu columns.
  const view = () => {
    const zoom=innerWidth<=680 ? 7.8 : tab==='sidearm'?3.73:tab==='armour'||tab==='carry'?3.65:4.49;
    at.set(-.33,1.41,zoom);look.set(.09,zoom<4?1.15:.94,.05);
    if (tab==='outfit' && innerWidth>680) at.z=4.56;
  };
  const fitSize = () => { const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); view(); };
  // The stylesheet loads asynchronously. Track its final layout too, or the
  // first sparring match uses the canvas's pre-layout aspect ratio.
  const sizeObserver = new ResizeObserver(fitSize);
  sizeObserver.observe(root);
  let tab = A.slots[0][0], see = null, note = '', avatar = null, yaw = .98, yawTo = .98, drag = null, raf = 0, last = performance.now(), dead = false, inHand = undefined, pending = false, racked = [];
  const wardrobe = new Wardrobe(A), stand = { canvas: document.createElement('span'), fit() {}, dispose() {}, show: L => dress(L) }; wardrobe.view = stand;
  const rehearse = new URLSearchParams(location.search).has('rehearse');
  let deck, watching = false, selection = 0;
  const leave = () => {
    watching = false;
    root.classList.remove('spar');
    controls.innerHTML = entry;
    last = performance.now();
  };
  const escape = event => {
    if (event.key !== 'Escape') return;
    if (watching) leave(); else if (show.active) { show.stop(); $('[data-show]')?.focus(); }
  };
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
      show.stop();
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
  let standFrame;
  if (rehearse) {
    window.render_game_to_text = () => JSON.stringify(watching ? deck.state() : { mode: 'armoury', tab, inHand, selection: see, loadout: A.kit().loadout, presentation: show.state(), ready: !!avatar && (inHand ? !!avatar.heldObject()?.userData.ready : avatar.weaponReady(null)), weights: avatar?.weights() });
    window.advanceTime = ms => { if (watching) renderBout(ms / 1000);
      else for (let t=ms/1000;t>1e-6;t-=1/60) standFrame(Math.min(t,1/60)); };
  }
  const isWeapon = slot => slot === 'primary' || slot === 'sidearm' || slot === 'melee';
  // what's on: the look, put on the body as the world puts it on
  let dressing = Promise.resolve(null);
  const dress = L => dressing = dressing.then(() => avatar ? wear(avatar.object, L).catch(err => { console.warn('armoury look', err); return null; }) : null);
  // Preview swaps are immediate. Equipping a previewed weapon still
  // gets a performance, once the persistence callback has succeeded.
  let showingJet = false;
  const take = id => {
    show.stop();
    if (!avatar) return;
    // A preview occupies the selected mount without changing the saved kit.
    const preview = { ...A.kit().loadout };
    if (isWeapon(tab)) {
      const other = tab === 'sidearm' ? 'melee' : tab === 'melee' ? 'sidearm' : null;
      if (other && id && preview[other] === id) preview[other] = preview[tab];
      preview[tab] = id;
    }
    avatar.setLoadout(preview);
    const pack = tab === 'primary' && id === 'jetpack';
    if (pack !== showingJet) {
      showingJet = pack;
      const angle = pack ? Math.PI + .42 : .98;
      yawTo = yaw + Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw));
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) yaw = yawTo;
    }
    if (id === 'jetpack') id = null;
    if (inHand===id) return;
    inHand=id;
    avatar.aimGun(0,0);
    avatar.setHeld(id,true);
  };
  const perform = (id,equipped) => {
    if (!avatar || !moveOf(id)) return;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) yawTo=yaw + Math.atan2(Math.sin(.98-yaw),Math.cos(.98-yaw));
    show.start(avatar,id,equipped);
  };
  // the rack: what you own of the kind you're looking at hangs there (but not what's in your hands)
  const hang = async () => { const K = A.kit(), slot = isWeapon(tab) ? tab : 'primary', mine = A.itemsOf(slot).filter(it => K.owned[it.id] && ARMS[it.id]?.adv && it.id !== inHand).slice(0, room.rack.slots.length), tk = hang.n = (hang.n || 0) + 1;
    const next = []; for (let i = 0; i < mine.length; i++) { const adv = ARMS[mine[i].id].adv, W = ARMS_BY_MODEL[adv]; let m; try { m = (await modelOf(adv)).clone(true); } catch { continue; } if (hang.n !== tk || dead) return;
      const [x, y, z] = room.rack.slots[i], g = new THREE.Group(), L = W.hi[2] - W.lo[2], sc = Math.min(1, 1.25 / L); m.position.set(0, -W.hi[1], -(W.lo[2] + W.hi[2]) / 2); g.add(m); g.rotation.y = Math.PI / 2; g.scale.setScalar(sc); g.position.set(x, y, z); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); next.push(g); }
    if (dead || hang.n!==tk) return;
    for (const g of racked) S.remove(g); racked = next; for (const g of racked) S.add(g); };
  const jetIcon = `<svg viewBox="0 0 96 58" height="54" aria-hidden="true">
    <g stroke="#8ba4ae" stroke-width="1.5" fill="#293d49">
      <rect x="33" y="9" width="30" height="35" rx="6"/><path d="M40 16h16m-16 5h16m-16 5h16"/>
      <rect x="20" y="6" width="14" height="34" rx="6"/><rect x="62" y="6" width="14" height="34" rx="6"/>
      <path d="M20 16h14m-14 16h14m28-16h14M62 32h14M22 40l-3 6h16l-3-6m32 0-3 6h16l-3-6"/>
    </g><path stroke="#7be3ef" stroke-width="3" d="M22 49h10m32 0h10m-30-14h8"/>
    </svg>`;
  const statBars = it => { const W = ARMS[it.id]; if (!W) return ''; const bar = (l, v) => `<span>${l}</span><i><u style="width:${Math.round(Math.max(0.04, Math.min(1, v)) * 100)}%"></u></i>`;
    return `<div class="bars">${bar('Damage', W.dmg / 170)}${bar('Rate', W.ranged ? 0.07 / W.every * 1.0 : 0.5 / W.every)}${bar(W.ranged ? 'Range' : 'Reach', W.ranged ? W.reach / 420 : W.reach / 3)}${bar('Handling', 1 - W.kg / 10)}</div>`; };
  const draw = () => {
    const K = A.kit(), cr = A.credits(), { record, tier, hasSave, areas } = A;
    $('.who').innerHTML = `<div class="brand"><svg viewBox="0 0 28 26" aria-hidden="true"><path fill="currentColor" d="M0 25 14 0 28 25 15 16 9 20 14 11 20 16 14 5 3 25Z"/></svg>AETERNUM</div>
      <h1>Armoury</h1><div class="callsign" title="${tier?.next ? e(tier.toNext+' standing to '+tier.next.name):''}"><b>${hasSave ? e(record.name) : 'New recruit'}</b>${tier ? e(tier.name)+' · '+record.renown : 'Issue kit'}</div>
      ${hasSave ? `<div class="purse">${cr.toLocaleString()} CR</div>` : ''}`;
    $('.rail').innerHTML = A.slots.map(([k, label]) => { const it = K.loadout[k] ? A.itemsOf(k).find(q => q.id === K.loadout[k]) : null; return `<button data-tab="${k}" aria-pressed="${k===tab}" class="${k === tab ? 'sel' : ''}">${slotIcon(k)}<span><small>${e(label)}</small><b>${it ? e(it.name) : 'Empty'}</b></span></button>`; }).join('');
    $('.go').innerHTML = areas.filter(a => a.ready).map(a => `<button data-a="area" ${avatar ? '' : 'disabled'} data-k="${a.key}" class="${a.key === 'war' ? 'primary' : ''}"><span><b>${e(a.key === 'war' ? 'Deploy' : a.name)}</b><small>${e(a.key === 'war' ? 'WAR · Choose area and role' : hasSave ? 'Resume ' + A.member.name : 'Begin your life')}</small></span>↗</button>`).join('') + `<div class="foot">${hasSave ? `<button data-a="new" class="ghost">Start over</button>` : ''}<button data-a="restore" class="ghost">Restore…</button></div>`;
    const label = A.slots.find(s => s[0] === tab)[1];
    $('.stand-tools').innerHTML = (isWeapon(tab) && moveOf(inHand)
      ? '<button data-show><svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4 2l11 7-11 7z"/></svg>Show off</button>' : '')+
      '<span>Drag to rotate</span>';
    if (tab === 'outfit') { $('.stock').innerHTML = `<h3>${e(label)} <span></span></h3>${wardrobe.html()}`; wardrobe.mount(root); return; }
    const items = A.itemsOf(tab), on = K.loadout[tab], cur = items.find(q => q.id === (see || on)) || items[0];
    const cards = items.map(it => { const own = !!K.owned[it.id], adv = ARMS[it.id]?.adv, W = ARMS[it.id];
      return `<button class="kit${own ? ' own' : ''}${it.id === on ? ' on' : ''}${it.id === cur?.id ? ' see' : ''}${!own && cr < it.value ? ' far' : ''}" data-see="${it.id}"><span class="kt">${it.id === on ? 'Equipped' : own ? 'Owned' : it.value + ' cr'}</span><div class="pic">${it.id === 'jetpack' ? jetIcon : adv ? `<img data-pic="${adv}" alt="">` : `<i>${e(it.name.split(' ').map(w => w[0]).join('').slice(0, 3).toUpperCase())}</i>`}</div>${W?.effect ? `<span class="ability">${e(W.effect.label)}</span>` : ''}<div class="nm"><b>${e(it.name)}</b><small>${W ? `${W.dmg} dmg · ${W.ranged ? Math.round(60 / W.every) + '/min · ' + W.reach + ' m' : W.reach + ' m reach'}` : e(it.say || '')}</small></div></button>`; }).join('');
    const own = cur && !!K.owned[cur.id], fixed = tab === 'armour' || tab === 'carry';
    const act = !cur ? '' : cur.id === on ? `<small class="equipped">✓ Equipped</small>${fixed ? '' : `<button data-fit="" class="ghost">Unequip</button>`}` : own ? `<button data-fit="${cur.id}" class="primary">${(tab === 'sidearm' && K.loadout.melee === cur.id) || (tab === 'melee' && K.loadout.sidearm === cur.id) ? 'Swap sides' : 'Equip'}</button>` : `<button data-buy="${cur.id}" class="primary" ${hasSave && cr >= cur.value ? '' : 'disabled'}>Buy &amp; equip · ${cur.value} cr</button><small>${!hasSave ? 'Buying opens once you\'ve begun.' : cr < cur.value ? `${cur.value - cr} cr short` : ''}</small>`;
    const scroll = $('.cards')?.scrollTop || 0;
    $('.stock').innerHTML = `<h3>${e(label)} <span>${items.filter(q => K.owned[q.id]).length} of ${items.length} owned</span></h3><div class="cards">${cards}</div><div class="kd">${cur ? `<span class="eyebrow">${cur.id===on?'In your loadout':own?'Owned':'Preview'} · ${e(label)}</span><b>${e(cur.name)}</b><p>${e(note || cur.say || '')}</p>${statBars(cur)}<div class="act">${act}</div>` : ''}</div>`;
    $('.cards').scrollTop = scroll;
    for (const img of root.querySelectorAll('img[data-pic]')) { const adv = img.dataset.pic; picOf(adv).then(u => { if (u && img.isConnected) img.src = u; }); }
  };
  const showTab = () => { show.stop(); view(); const K = A.kit(); see = null; note = ''; if ($('.cards')) $('.cards').scrollTop=0;
    take(isWeapon(tab) ? K.loadout[tab] || null : K.loadout.primary || K.loadout.sidearm || K.loadout.melee || null);
    hang();
    draw();
  };
  return new Promise(res => {
    const done = r => {
      show.stop(); dead = true; cancelAnimationFrame(raf); sizeObserver.disconnect(); wardrobe.view = null;
      // Keep the small WebP thumbnails for the next visit, but release the
      // offscreen GPU context once the last requested card has been drawn.
      queue.then(() => {
        try { studio?.R.dispose(); studio?.R.forceContextLoss?.(); } catch { }
        studio = null;
      });
      removeEventListener('keydown', escape);
      if (rehearse) { delete window.render_game_to_text; delete window.advanceTime; }
      try { R.dispose(); R.forceContextLoss?.(); } catch { } root.remove(); res(r); };
    root.addEventListener('click', async ev => {
      if (ev.target.closest('[data-skip]')) { show.stop(); $('[data-show]')?.focus(); return; }
      if (pending || !avatar) return;
      if (ev.target.closest('[data-show]')) { deckAudio.wake(); return perform(inHand,false); }
      if (tab === 'outfit' && ev.target.closest('.wardrobe')) { if (!ev.target.closest('button')?.disabled && await wardrobe.click(ev)) { draw(); } return; }
      const b = ev.target.closest('button'); if (!b || b.disabled) return; note = '';
      if (b.dataset.tab) { if (b.dataset.tab !== tab) { tab = b.dataset.tab; showTab(); } return; }
      if (b.dataset.see) { see = b.dataset.see; if (isWeapon(tab)) { take(see); hang(); } return draw(); }
      if (b.dataset.buy || b.dataset.fit !== undefined) {
        const slot = tab, id = b.dataset.buy || b.dataset.fit || null;
        if (isWeapon(slot) && id) deckAudio.wake();
        pending = true;
        b.disabled = true;
        try {
          if (b.dataset.buy) {
            const result=await A.buy(id,slot);
            if (!result.ok) { note=result.why; return; }
          }
          await A.fit(slot,id);
          const fitted=A.kit().loadout[slot] || null;
          if (fitted!==id) { note='Unable to equip this item.'; return; }
          see=null;
          if (isWeapon(slot)) { take(id); hang(); if (id) perform(id,true); }
        } catch (err) {
          note='Could not save your loadout.';
          console.warn('armoury loadout',err);
        } finally { pending=false; if(!dead) draw(); }
        return;
      }
      const a = b.dataset.a; if (!a) return;
      if (a === 'new' && A.hasSave && !confirm('Erase this character, their universe, everything they own and everything that happened?')) return;
      if (a === 'area' && b.dataset.k === 'war' && A.plan) {
        show.stop();
        root.inert = pending = true;
        try {
          const pick = await A.plan();
          if (pick) return done({ a, area:'war', pick });
        } catch (err) {
          console.error('Deployment map',err);
          note = 'Unable to open the deployment map.';
          draw();
        } finally { root.inert = pending = false; }
        b.focus();
        return;
      }
      done(a === 'area' ? { a, area: b.dataset.k } : { a });
    });
    canvas.addEventListener('pointerdown', ev => { show.stop(); drag = ev.clientX; canvas.setPointerCapture(ev.pointerId); }); canvas.addEventListener('pointerup', () => { drag = null; }); canvas.addEventListener('pointercancel', () => { drag = null; });
    canvas.addEventListener('pointermove', ev => { if (drag != null) { yawTo += (ev.clientX - drag) * 0.01; drag = ev.clientX; } });
    standFrame = dt => {
      show.update(dt);
      if (avatar) {
        yaw += (yawTo-yaw)*(1-Math.exp(-dt*9));
        avatar.object.rotation.y = yaw;
        avatar.update(dt,0,true);
      }
      shotAt.copy(at);shotLook.copy(look);
      const blend=show.frame(shotAt,shotLook,cam.aspect);
      cam.position.copy(shotAt);
      cam.lookAt(shotLook);
      const width=canvas.clientWidth, height=canvas.clientHeight;
      const centre=width<=680 ? .5 : ($('.rail').offsetLeft+$('.rail').offsetWidth+$('.stock').offsetLeft)/(2*width);
      const offsetY=width<=680 ? height*.22 : 0;
      cam.setViewOffset(width,height,width*(.5-centre)*(1-blend),offsetY*(1-blend),width,height);
      R.render(S,cam);
    }
    const frame = () => {
      if (dead) return;
      raf=requestAnimationFrame(frame);
      const now=performance.now(),dt=Math.min(.05,(now-last)/1000); last=now;
      if (root.inert) return;
      if (watching) { if (!rehearse) renderBout(dt); return; }
      if (!rehearse) standFrame(dt);
    };
    fitSize();draw();frame();
    const K0 = A.kit(), W0 = worn(K0);
    loadAdventurer(A.body, W0).then(a => { if (dead) return; avatar = a; a.planet = { universeSeed: [0, 0], seed: 0 }; a.object.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); S.add(a.object); $('.wait')?.remove(); showTab(); standFrame(1/60); A.onReady?.(); })
      .catch(err => { console.warn('armoury', err); $('.wait').textContent = 'The armoury is shut: the plain list instead'; done({ a: 'fallback' }); });
  });
}
