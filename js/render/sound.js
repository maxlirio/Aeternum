// Sound, made on the spot with Web Audio (no recordings to license): the pulse carbine's crack and whine, other men's shots
// out across the field (quieter, duller and later the further off: sound comes at 343 m/s), the snap of a round going past
// your head, the tick that tells you a hit landed, a blow taken, and blasts that roll in after their flash.
// Each sound is placed: panned to where it came from against the way the camera faces.
import { weaponFeel } from '../game/weapon-feel.js';
const C = 343;
export class Sound {
  constructor() { this.ctx = null; this.master = null; this.noiseBuf = null; this.voices = 0; this.ear = { pos: [0, 0, 0], yaw: 0 }; }
  // browsers only let sound start from a click or key: called from the first one
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    this.connect(this.ctx);
  }
  connect(context, offline=false) {
    this.ctx=context;
    this.offline=offline;
    this.cursor=0;
    const X = this.ctx; this.master = X.createDynamicsCompressor(); this.master.threshold.value = -16; this.master.ratio.value = 5; this.master.connect(X.destination);
    this.out = X.createGain(); this.out.gain.value = 0.8; this.out.connect(this.master);
    // Early reflections and a diffuse, damped tail shared by all effects.
    const impulse=X.createBuffer(2,Math.floor(X.sampleRate*.72),X.sampleRate);
    for(let c=0;c<2;c++){
      const a=impulse.getChannelData(c);
      let last=0;
      for(let i=Math.floor(.027*X.sampleRate);i<a.length;i++){
        last=.74*last+.26*(Math.random()*2-1);
        a[i]=last*Math.exp(-6*i/a.length);
      }
    }
    const room=X.createConvolver(), wet=X.createGain();
    room.buffer=impulse; wet.gain.value=.23;
    this.out.connect(room); room.connect(wet); wet.connect(this.master);
    const n = X.sampleRate * 1.5, b = X.createBuffer(1, n, X.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = b;
  }
  listen(pos, yaw) { this.ear.pos = pos; this.ear.yaw = yaw; }
  // where p is from the ear: distance, and pan (-1 left .. 1 right)
  place(p) { const E = this.ear, dx = p[0] - E.pos[0], dz = p[2] - E.pos[2], d = Math.hypot(dx, p[1] - E.pos[1], dz) || 0.01;
    const fx = Math.sin(E.yaw), fz = Math.cos(E.yaw), rx = -fz, rz = fx; return { d, pan: Math.max(-1, Math.min(1, (dx * rx + dz * rz) / Math.max(1, Math.hypot(dx, dz)))) }; }
  ok() { return this.offline || this.ctx && this.ctx.state === 'running' && this.voices < 40; }
  // one voice: source → filter → gain envelope → pan → out, started `delay` s from now, freed when done
  chain(delay, pan, vol, len) {
    const X = this.ctx, t = (this.offline ? this.cursor : X.currentTime) + delay, g = X.createGain(), p = X.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.out);
    g.gain.value = 1; if(this.offline) return {t,g,vol}; this.voices++; setTimeout(() => { this.voices--; try { p.disconnect(); } catch { } }, (delay + len + 0.1) * 1000);
    return { t, g, vol };
  }
  noise(at, { len, f0, f1 = f0, q = 0.8, type = 'bandpass', vol, attack = 0.002 }, dest) {
    const X = this.ctx, s = X.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = X.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len);
    const g = X.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    s.connect(f); f.connect(g); g.connect(dest); s.start(at, Math.random()); s.stop(at + len + 0.05);
  }
  tone(at, { len, f0, f1 = f0, type = 'sine', vol, attack = 0.002 }, dest) {
    const X = this.ctx, o = X.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len);
    const g = X.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g); g.connect(dest); o.start(at); o.stop(at + len + 0.05);
  }
  shot(p=null, {id,energy=true,heavy=false}={}) {
    if(!this.ok()) return;
    const spec=weaponFeel(id || (heavy?'heavy':energy?'energy':'rifle'));
    const {family,tail,action,quiet}=spec;
    const {d,pan}=p?this.place(p):{d:1,pan:0};
    const gain=Math.min(1,9/(d+7))*(quiet?.29:.72);
    if(gain<.012) return;
    const {t,g}=this.chain(p?d/C:0,pan,gain,tail+action+.4);
    const pitch=.955+Math.random()*.09, body=spec.body*pitch;
    const air=Math.max(.12,1-d/360), hot=spec.energy || (!id && energy);
    const snap=quiet?2200:family==='shotgun'?5500:10800;
    this.noise(t,{len:.04+tail*.076,f0:snap*air,f1:520,type:'lowpass',vol:gain*1.25,attack:.001},g);
    this.tone(t+.003,{len:tail*.33,f0:body,f1:body*.32,vol:gain*.52},g);
    this.noise(t+.008,{len:tail,f0:body*3.2,f1:62,type:'lowpass',vol:gain*1.9,attack:.009},g);
    this.noise(t+.058,{len:tail*.92,f0:1200*air,f1:160,vol:gain*.31,attack:.021},g);
    if(hot) {
      this.tone(t,{len:.175,f0:body*6,f1:170*pitch,type:'triangle',vol:gain*.32},g);
      this.tone(t+.04,{len:.29,f0:body*.7,f1:body*2.9,vol:gain*.09},g);
    } else if(d<32) {
      for(const [offset,hz] of [[action,2450],[action+.034,970]]) {
        this.noise(t+offset,{len:.049,f0:hz*pitch,f1:hz*.5,q:1.5,vol:gain*.34},g);
        this.tone(t+offset,{len:.035,f0:hz*.56,f1:hz*.39,vol:gain*.073},g);
      }
      if(family==='shotgun'||family==='marksman')
        this.noise(t+action-.08,{len:.126,f0:850,f1:4300,vol:gain*.32,attack:.048},g);
    }
  }
  swing(p,id) {
    if(!this.ok()) return;
    const {d,pan}=p?this.place(p):{d:1,pan:0};
    if(d>22) return;
    const heavy=/hammer|sledge|battle|great|maul/.test(id);
    const {t,g}=this.chain(d/C,pan,.3,.46);
    const gain=.28*Math.min(1,5/(d+2));
    this.noise(t,{len:heavy?.44:.32,f0:heavy?410:1200,f1:220,vol:gain,attack:.17},g);
    if(/arc|plasma|electro|energy|shock/.test(id))
      this.tone(t,{len:.32,f0:460,f1:115,vol:gain*.32,attack:.11},g);
  }
  step(p,ground='stone',pace=3) {
    if(!this.ok()) return;
    const {d,pan}=p?this.place(p):{d:1,pan:0};
    if(d>22) return;
    const {t,g}=this.chain(d/C,pan,.2,.38);
    const gain=Math.min(.29,.072+.027*pace)*Math.min(1,4/(d+2));
    const hz=ground==='metal'?189:ground==='soil'?87:120;
    this.tone(t,{len:.103,f0:hz*(.93+Math.random()*.15),f1:49,vol:gain*.72},g);
    this.noise(t,{len:.157,f0:ground==='soil'?760:1870,f1:127,vol:gain*1.2,type:'lowpass'},g);
    this.noise(t+.041,{len:.17,f0:ground==='soil'?4100:2070,f1:620,vol:gain*.47},g);
    if(ground==='metal')this.tone(t+.013,{len:.22,f0:630,f1:605,vol:gain*.17},g);
  }
  impact(p,id) {
    if(!this.ok()) return;
    const {d,pan}=this.place(p);
    if(d>65) return;
    const {t,g}=this.chain(d/C,pan,1,.59);
    const gain=.34*Math.min(1,7/(d+2)), hz=weaponFeel(id).metallic?730:1520;
    this.noise(t,{len:.14,f0:6200,f1:460,vol:gain},g);
    for(const ratio of [1,1.49,2.13])
      this.tone(t,{len:.42/ratio,f0:hz*ratio,f1:hz*ratio*.94,vol:gain*.26/ratio},g);
  }
  // a round passing close: a sharp snap, with no thump (that comes later, from the gun)
  crack(p) {
    if (!this.ok()) return; const P = this.place(p), v = this.chain(0, P.pan, 0.5, 0.2);
    this.noise(v.t, { len: 0.05, f0: 5000, f1: 2500, type: 'highpass', q: 0.6, vol: 0.45 }, v.g);
    this.tone(v.t, { len: 0.12, f0: 1700, f1: 700, type: 'triangle', vol: 0.08 }, v.g);
  }
  // your round landed: a short bright tick; put him down: a lower double knock
  contact(p, amount = 1, fall = false, id = 'fists') {
    if (!this.ok()) return;
    const { d, pan } = p ? this.place(p) : { d: 1, pan: 0 };
    if (d > 38) return;
    if (weaponFeel(id).metallic) this.impact(p||this.ear.pos,id);
    const gain = amount * Math.min(1, 5 / (d + 2)) * (1 - d / 40);
    const { t, g } = this.chain(d / C, pan, gain, 0.53);
    const pitch = (0.92 + Math.random() * 0.16) * (fall ? 0.72 : 1);
    this.noise(t, { len: 0.059, f0: 3100 * pitch, f1: 540, vol: gain * 0.71, attack: 0.001 }, g);
    this.tone(t + 0.004, { len: fall ? 0.32 : 0.19, f0: 155 * pitch, f1: 43, vol: gain * 0.59 }, g);
    this.noise(t + 0.01, { len: fall ? 0.45 : 0.23, f0: 610, f1: 95, vol: gain * 1.1, type: 'lowpass' }, g);
    this.noise(t + 0.064, { len: 0.24, f0: 1450, f1: 320, vol: gain * (fall ? 0.36 : 0.12), attack: 0.012 }, g);
  }
  hit(kill = false) {
    if (!this.ok()) return; const v = this.chain(0, 0, 0.5, 0.3);
    this.tone(v.t + 0.02, { len: 0.05, f0: kill ? 900 : 1480, f1: kill ? 700 : 870, type: 'triangle', vol: 0.082 }, v.g);
    this.noise(v.t,{len:.09,f0:2900,f1:520,vol:.23},v.g);
    if (kill) { this.tone(v.t + 0.1, { len: 0.09, f0: 620, f1: 420, type: 'triangle', vol: 0.082 }, v.g); this.noise(v.t + 0.02, { len: 0.12, f0: 300, f1: 120, type: 'lowpass', vol: 0.2 }, v.g); }
  }
  // you're hit: a thump through the body; the shield going: a fizz
  hurt(shield = false) {
    if (!this.ok()) return; const v = this.chain(0, (Math.random() - 0.5) * 0.4, 0.6, 0.5);
    if (shield) { this.noise(v.t, { len: 0.22, f0: 3800, f1: 900, type: 'bandpass', q: 3, vol: 0.25 }, v.g); this.tone(v.t, { len: 0.2, f0: 520, f1: 260, type: 'sine', vol: 0.12 }, v.g); return; }
    this.tone(v.t, { len: 0.22, f0: 110, f1: 45, type: 'sine', vol: 0.55 }, v.g); this.noise(v.t, { len: 0.12, f0: 900, f1: 200, type: 'lowpass', vol: 0.35 }, v.g);
  }
  // a round on a helmet: a short bright ring
  head() { if (!this.ok()) return; const v = this.chain(0, 0, 0.5, 0.35); this.tone(v.t, { len: 0.16, f0: 2900, f1: 2300, type: 'triangle', vol: 0.11 }, v.g); this.tone(v.t, { len: 0.09, f0: 4300, f1: 3900, type: 'sine', vol: 0.05 }, v.g); }
  shieldDown() { if (!this.ok()) return; const v = this.chain(0, 0, 0.5, 0.6); this.tone(v.t, { len: 0.5, f0: 900, f1: 120, type: 'sawtooth', vol: 0.09 }, v.g); this.noise(v.t, { len: 0.4, f0: 2000, f1: 200, type: 'bandpass', q: 2, vol: 0.2 }, v.g); }
  shieldUp() { if (!this.ok()) return; const v = this.chain(0, 0, 0.3, 0.5); this.tone(v.t, { len: 0.4, f0: 300, f1: 1100, type: 'sine', vol: 0.06 }, v.g); }
  // a blast: the flash first, then the bang when the sound's crossed the distance; far off it's all rumble
  // a town's air-raid siren at p: one rise and fall of it (a long wail that carries kilometres)
  siren(p) {
    if (!this.ok()) return; const P = this.place(p), vol = Math.min(0.32, 220 / (P.d + 200)); if (vol < 0.01) return;
    const v = this.chain(P.d / C, P.pan, vol, 4.2);
    this.tone(v.t, { len: 2.1, f0: 380, f1: 820, type: 'sawtooth', vol: vol * 0.5, attack: 0.6 }, v.g); this.tone(v.t + 2.0, { len: 2.1, f0: 820, f1: 360, type: 'sawtooth', vol: vol * 0.5, attack: 0.05 }, v.g);
    this.tone(v.t, { len: 2.1, f0: 190, f1: 410, type: 'triangle', vol: vol * 0.4, attack: 0.6 }, v.g); this.tone(v.t + 2.0, { len: 2.1, f0: 410, f1: 180, type: 'triangle', vol: vol * 0.4, attack: 0.05 }, v.g);
  }
  // an officer's whistle at p: three long blasts (the word to go)
  whistle(p) {
    if (!this.ok()) return; const P = this.place(p), vol = Math.min(0.3, 60 / (P.d + 60)); if (vol < 0.01) return;
    const v = this.chain(P.d / C, P.pan, vol, 2.6);
    this.noise(v.t,{len:.45,attack:.045,f0:2900,f1:1610,vol:vol*.14},v.g);
    for (let k = 0; k < 3; k++) { this.tone(v.t + k * 0.8, { len: 0.6, f0: 2850, f1: 2950, type: 'sine', vol: vol * 0.6, attack: 0.03 }, v.g); this.tone(v.t + k * 0.8, { len: 0.6, f0: 3100, f1: 3020, type: 'triangle', vol: vol * 0.35, attack: 0.03 }, v.g); this.noise(v.t + k * 0.8, { len: 0.6, f0: 3000, f1: 3000, type: 'bandpass', q: 9, vol: vol * 0.5, attack: 0.03 }, v.g); }
  }
  // the great ship's beam: a deep roar under a hiss, for as long as it burns (call it again each second or so)
  beam(p) {
    if (!this.ok()) return; const P = this.place(p), vol = Math.min(0.7, 900 / (P.d + 300)); if (vol < 0.01) return;
    const v = this.chain(P.d / C, P.pan, vol, 1.4);
    this.noise(v.t, { len: 1.3, f0: 90, f1: 60, type: 'lowpass', q: 1.2, vol, attack: 0.15 }, v.g); this.noise(v.t, { len: 1.3, f0: 2600, f1: 2200, q: 2, vol: vol * 0.25, attack: 0.15 }, v.g);
    this.tone(v.t, { len: 1.3, f0: 46, f1: 44, type: 'sawtooth', vol: vol * 0.3, attack: 0.15 }, v.g);
  }
  // a pane going: the crack of it, then the bits ringing as they land
  glass(p) {
    if (!this.ok()) return; const P = this.place(p), vol = Math.min(0.8, 14 / (P.d + 8)); if (vol < 0.015) return;
    const v = this.chain(P.d / C, P.pan, vol, 0.9);
    this.noise(v.t, { len: 0.12, f0: 7500, f1: 3200, type: 'highpass', q: 0.6, vol }, v.g);
    this.noise(v.t+.11,{len:.59,f0:2050,f1:470,vol:vol*.31,attack:.061},v.g);
    for (let k = 0; k < 5; k++) this.tone(v.t + 0.05 + Math.random() * 0.35, { len: 0.09 + Math.random() * 0.1, f0: 3200 + Math.random() * 4200, type: 'triangle', vol: vol * 0.12 }, v.g);
  }
  boom(p, R = 6) {
    if (!this.ok()) return; const P = this.place(p), vol = Math.min(1, R * 6 / (P.d + 10)), far = Math.min(1, P.d / 1500); if (vol < 0.01) return;
    const v = this.chain(P.d / C, P.pan, vol, 2.6);
    for (let i=0;i<5;i++) this.noise(v.t+.14+Math.random()*.83,{len:.14+Math.random()*.35,
      f0:(480+Math.random()*3600)*(1-far*.82),f1:165,vol:vol*.25},v.g);
    this.tone(v.t+.05,{len:1.1,f0:54,f1:29,vol:vol*.33,attack:.041},v.g);
    this.noise(v.t, { len: 0.25 + far * 0.4, f0: 4000 * (1 - far * 0.9), f1: 200, type: 'lowpass', q: 0.5, vol }, v.g);
    this.noise(v.t, { len: 1.6 + far, f0: 160, f1: 30, type: 'lowpass', q: 0.9, vol: vol * 0.9, attack: 0.01 }, v.g);
    this.tone(v.t, { len: 0.7, f0: 70, f1: 28, type: 'sine', vol: vol * 0.7 }, v.g);
  }
  // a tank's gun: a hard crack that thumps you in the chest, then the field throwing it back; the light cannon a sharper bark
  cannon(p, kind = 'shell') {
    if (!this.ok()) return; const P = this.place(p), big = kind === 'shell', vol = Math.min(1, (big ? 30 : 12) / (P.d + 12)), far = Math.min(1, P.d / 1200); if (vol < 0.01) return;
    const v = this.chain(P.d / C, P.pan, vol, big ? 2.8 : 1);
    this.noise(v.t+.075,{len:big?1.65:.46,f0:680,f1:70,attack:.058,vol:vol*.56},v.g);
    this.tone(v.t+.04,{len:big?.77:.21,f0:big?130:230,f1:46,vol:vol*.29},v.g);
    this.noise(v.t, { len: big ? 0.18 : 0.08, f0: 7000 * (1 - far * 0.85), f1: 300, type: 'lowpass', q: 0.4, vol }, v.g);
    this.tone(v.t, { len: big ? 0.5 : 0.18, f0: big ? 90 : 160, f1: 30, type: 'sine', vol: vol * (big ? 0.9 : 0.5) }, v.g);
    this.noise(v.t + 0.02, { len: big ? 2.2 : 0.6, f0: 300, f1: 40, type: 'lowpass', q: 0.8, vol: vol * 0.55, attack: 0.03 }, v.g);
  }
  // a launcher: the pop of the charge, then the motor's hiss going away
  rocket(p) {
    if (!this.ok()) return; const P = this.place(p), vol = Math.min(0.8, 9 / (P.d + 8)); if (vol < 0.01) return; const v = this.chain(P.d / C, P.pan, vol, 1.4);
    this.tone(v.t,{len:.26,f0:168,f1:40,vol:vol*.54},v.g);
    this.noise(v.t+.08,{len:.99,f0:620,f1:120,attack:.12,vol:vol*.91,type:'lowpass'},v.g);
    this.noise(v.t, { len: 0.1, f0: 3000, f1: 300, type: 'lowpass', vol }, v.g); this.noise(v.t + 0.05, { len: 1.1, f0: 2600, f1: 900, type: 'bandpass', q: 0.7, vol: vol * 0.5, attack: 0.05 }, v.g);
  }
  // engines: the few nearest, each a low rough drone that rises with how hard it's working. list: [{ id, p, load (0..1) }]
  engines(list) {
    if (!this.ok() && !this.eng) return; this.eng ||= new Map(); const X = this.ctx; if (!X) return; const now = X.currentTime, seen = new Set();
    for (const e of list) { seen.add(e.id); let E = this.eng.get(e.id);
      if (!E) { const o = X.createOscillator(), o2 = X.createOscillator(), n = X.createBufferSource(), f = X.createBiquadFilter(), g = X.createGain(), p = X.createStereoPanner(), ng = X.createGain();
        o.type = 'sawtooth'; o2.type = 'sine'; n.buffer = this.noiseBuf; n.loop = true; f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 1.15; g.gain.value = 0; ng.gain.value = 0.53;
        o.connect(f); o2.connect(f); n.connect(ng); ng.connect(f); f.connect(g); g.connect(p); p.connect(this.out); o.start(); o2.start(); n.start(); E = { o, o2, n, f, g, p }; this.eng.set(e.id, E); }
      const P = this.place(e.p), vol = Math.min(0.32, 5 / (P.d + 10)) * (0.55 + 0.45 * e.load), hz = 30 + 26 * e.load;
      E.o.frequency.setTargetAtTime(hz, now, 0.3); E.o2.frequency.setTargetAtTime(hz * 0.5 + 3, now, 0.3); E.f.frequency.setTargetAtTime(160 + 380 * e.load * (1 - Math.min(1, P.d / 400)), now, 0.3); E.g.gain.setTargetAtTime(vol, now, 0.2); E.p.pan.setTargetAtTime(P.pan, now, 0.1); }
    for (const [id, E] of this.eng) if (!seen.has(id)) { E.g.gain.setTargetAtTime(0, now, 0.15); setTimeout(() => { try { E.o.stop(); E.o2.stop(); E.n.stop(); E.p.disconnect(); } catch { } }, 800); this.eng.delete(id); }
  }
  // small things: picking something up, a pin pulled
  blip(f = 880) { if (!this.ok()) return; const v = this.chain(0, 0, 0.3, 0.3); this.tone(v.t, { len: 0.08, f0: f, f1: f * 1.5, type: 'triangle', vol: 0.12 }, v.g); this.tone(v.t + 0.08, { len: 0.1, f0: f * 1.5, f1: f * 2, type: 'triangle', vol: 0.1 }, v.g); }
  clink(p) { if (!this.ok()) return; const P = this.place(p), vol = Math.min(0.4, 4 / (P.d + 4)); if (vol < 0.02) return; const v = this.chain(0, P.pan, vol, 0.3); this.tone(v.t, { len: 0.12, f0: 3200, f1: 3000, type: 'triangle', vol: vol * 0.4 }, v.g); this.noise(v.t, { len: 0.06, f0: 4000, type: 'highpass', vol: vol * 0.3 }, v.g); }
}
