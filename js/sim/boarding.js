// The fight inside a great ship you've boarded (the Harrow: tools/gen-harrow.mjs lays out its decks, its guard's posts and the ways they walk).
// Its marines stand their posts whether you come or not; the first of them to see you, or to hear a shot, raises the ship: the men at the
// posts fight from behind what's there, the watch below in the mess turns out and comes for you along the ship's own ways, and the hands
// at work take up their arms. Rounds are stopped by what stands between (the same walls, plant and shields that stop you). A charge set on
// the lance's coolant junction goes off when its fuse runs out.
// Pure: all of it in the deck plan's own frame; `frame` puts that in the world ({ c: [x, y, z] under the middle of the plan, facing }).
export const FUSE = 100, GUARD_HP = 100, SEE = 60, HEAR = 75, TOKENS = 2;
// (they fight by the same rules as the men on the line, sim/infantry.js, where the sources are listed: a moment to find you, only two at a
// time whose rounds find you, cells to change, hits that show, giving ground when it goes against them, one sent round another way)
const BARK = { contact: ['Boarder!', 'Intruder!', 'There, by the door!'], reload: ['Changing cell!', 'Reloading!'], wounded: ["I'm hit, pulling back!", 'Hit bad!'], leg: ['My leg!', 'Agh, my leg!'],
  fallback: ['Fall back!', 'Back to the next frame!', 'Give ground!'], flank: ['Going round!', "I'll take the other way!"], mandown: ['Man down!', "He's down!"] };

const seg = (a, b, B) => {      // does the line a → b pass through the box B [x0, y0, z0, x1, y1, z1]?
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) { const d = b[k] - a[k]; if (Math.abs(d) < 1e-9) { if (a[k] < B[k] || a[k] > B[k + 3]) return false; continue; }
    let u = (B[k] - a[k]) / d, v = (B[k + 3] - a[k]) / d; if (u > v) [u, v] = [v, u]; if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) return false; }
  return true;
};
// what's solid in a deck plan, as boxes: its things, its walls (open at their doors), its decks; a rail is seen and shot through
export function solidsOf(L) {
  const out = [];
  for (const p of L.props) out.push([p.x0, p.y ?? L.deck, p.z0, p.x1, (p.y ?? L.deck) + p.h, p.z1]);
  for (const w of L.walls) {
    const along = w.z0 === w.z1, a0 = along ? w.x0 : w.z0, a1 = along ? w.x1 : w.z1, c = along ? w.z0 : w.x0, T = 0.12;
    const box = (u0, u1, y0, y1) => { if (u1 - u0 > 0.01 && y1 > y0) out.push(along ? [u0, y0, c - T, u1, y1, c + T] : [c - T, y0, u0, c + T, y1, u1]); };
    if (w.rail) { if (w.y1 - w.y0 > 2) box(a0, a1, w.y0, w.y1 - 1.05); continue; }
    let u = a0; const ds = (w.doors || []).map(id => L.doors[id]).sort((p, q) => (along ? p.x - q.x : p.z - q.z));
    for (const d of ds) { const m = along ? d.x : d.z; box(u, m - d.width / 2, w.y0, w.y1); box(m - d.width / 2, m + d.width / 2, L.deck + d.height, w.y1); u = m + d.width / 2; }
    box(u, a1, w.y0, w.y1);
  }
  for (const s of L.slabs) for (const r of s.rects) out.push([r[0], s.y - 0.3, r[1], r[2], s.y - 0.02, r[3]]);
  return out;
}

export class Boarding {
  constructor(L, frame, { rnd = Math.random } = {}) {
    this.L = L; this.rnd = rnd; this.solids = solidsOf(L); this.t = 0; this.alarm = false; this.shots = []; this.events = []; this.n = 0; this.fuse = null; this.blown = false; this.barks = []; this.lastBark = -9; this.coT = 0; this.flankCd = 0; this.anchor = null; this.youL = null;
    const f = frame.facing, ez = [Math.sin(f), Math.cos(f)], ex = [ez[1], -ez[0]]; this.f = f; this.ex = ex; this.ez = ez;
    this.O = [frame.c[0] - ex[0] * L.W / 2 - ez[0] * L.D / 2, frame.c[1], frame.c[2] - ex[1] * L.W / 2 - ez[1] * L.D / 2];
    // the ways: who's linked to whom
    this.nodes = L.nav.nodes; this.adj = this.nodes.map(() => []); for (const [a, b] of L.nav.links) { this.adj[a].push(b); this.adj[b].push(a); }
    this.men = L.posts.map((P, i) => ({ id: 'hx' + i + 'm'.repeat(i % 7), side: 'theirs', kind: P.kind, l: P.p.slice(), post: P.p.slice(), face: P.face, pos: this.toWorld(...P.p), facing: P.face + f, hp: GUARD_HP, dead: 0, fall: null, aim: 0, duck: 0, flinch: 0,
      moving: false, firedT: null, cool: 0.5 + rnd() * 1.5, burst: 0, up: 1 + rnd() * 2, awake: P.kind === 'crew' ? -1 : 0, path: null, replan: 0, seen: 0,
      acq: 0, tok: 0, tokCd: 0, mag: 3 + Math.floor(rnd() * 5), rel: 0, shock: 0, back: 0, lastYou: null, barkCd: rnd() * 3, wounded: false, lame: false, prone: false, proneT: 0, flank: null, bpath: null, strayed: false }));
  }
  toWorld(x, y, z) { return [this.O[0] + this.ex[0] * x + this.ez[0] * z, this.O[1] + y, this.O[2] + this.ex[1] * x + this.ez[1] * z]; }
  toLocal(p) { const dx = p[0] - this.O[0], dz = p[2] - this.O[2]; return [dx * this.ex[0] + dz * this.ex[1], p[1] - this.O[1], dx * this.ez[0] + dz * this.ez[1]]; }
  inside(p) { const l = this.toLocal(p); return l[0] > 0 && l[0] < this.L.W && l[2] > 0.5 && l[2] < this.L.D && l[1] > -12 && l[1] < 50; }
  blocked(a, b) { for (const B of this.solids) if (seg(a, b, B)) return true; return false; }
  // how far along a ray (plan frame) the first solid thing is, up to `best`
  wallAlong(o, d, best) { const b = [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best]; let lo = 0, hi = 1; if (!this.blocked(o, b)) return best;
    for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (this.blocked(o, [o[0] + d[0] * best * m, o[1] + d[1] * best * m, o[2] + d[2] * best * m])) hi = m; else lo = m; } return best * hi; }
  nearest(l) { let bi = 0, bd = Infinity; this.nodes.forEach((n, i) => { const d = Math.hypot(n[0] - l[0], n[2] - l[2]) + Math.abs(n[1] - l[1]) * 3; if (d < bd) { bd = d; bi = i; } }); return bi; }
  route(a, b, ban = null) { const prev = new Map([[a, -1]]), q = [a]; while (q.length) { const n = q.shift(); if (n === b) break; for (const m of this.adj[n]) if (!prev.has(m) && !ban?.has(m)) { prev.set(m, n); q.push(m); } } if (!prev.has(b)) return []; const out = []; for (let n = b; n !== -1; n = prev.get(n)) out.unshift(n); return out; }
  raise(why) { if (this.alarm) return; this.alarm = true; this.events.push({ type: 'alarm', why }); for (const M of this.men) if (M.awake < 0) M.awake = this.t + 2 + this.rnd() * 3; }
  // a shot was fired at o (the world): they hear it
  heard(o) { const l = this.toLocal(o); for (const M of this.men) if (M.hp > 0 && Math.hypot(M.l[0] - l[0], M.l[2] - l[2]) < HEAR) { this.raise('shot'); return; } }
  bark(M, kind, force = false) { if (!M || M.hp <= 0 || (!force && (M.barkCd > 0 || this.t - this.lastBark < 1.1))) return; this.lastBark = this.t; M.barkCd = 5 + this.rnd() * 4; const B = BARK[kind]; this.barks.push({ M, text: B[Math.floor(this.rnd() * B.length) % B.length], t: 0, kind }); }
  floor(x, z, y) { for (const s of this.L.slabs) if (Math.abs(s.y - y) < 0.6) for (const r of s.rects) if (x > r[0] + 0.3 && x < r[2] - 0.3 && z > r[1] + 0.3 && z < r[3] - 0.3) return true; return false; }
  // part: 'head' | 'body' | 'leg', where your round took him. It shows on him: stopped and knocked back a step, longer for a heavier round;
  // a leg puts him on the deck, where he goes on fighting; badly hurt he pulls back the way he came; the men near one who goes down are shaken
  hurt(M, dmg, dir = null, part = null) {
    if (M.hp <= 0) return false; M.hp -= dmg; M.flinch = Math.min(0.7, 0.22 + dmg / 180); M.duck = Math.max(M.duck, 0.6); M.up = 0.5 + this.rnd(); this.raise('hit');
    if (dir) { const lx = dir[0] * this.ex[0] + dir[1] * this.ex[1], lz = dir[0] * this.ez[0] + dir[1] * this.ez[1], n = Math.hypot(lx, lz) || 1, k = Math.min(0.45, 0.1 + dmg / 200), nx = M.l[0] + lx / n * k, nz = M.l[2] + lz / n * k;
      if (this.floor(nx, nz, M.l[1]) && !this.blocked([M.l[0], M.l[1] + 0.5, M.l[2]], [nx + lx / n * 0.3, M.l[1] + 0.5, nz + lz / n * 0.3])) { M.l[0] = nx; M.l[2] = nz; M.pos = this.toWorld(...M.l); M.strayed = true; } }
    if (M.hp <= 0) { M.dead = 0; M.fall = dir ? Math.atan2(-dir[0], -dir[1]) : M.facing + Math.PI; M.moving = false; M.tok = 0; M.flank = null; this.events.push({ type: 'down', M });
      let said = false; for (const N of this.men) if (N !== M && N.hp > 0 && Math.abs(N.l[1] - M.l[1]) < 4 && Math.hypot(N.l[0] - M.l[0], N.l[2] - M.l[2]) < 22) { N.shock += 1.5; if (!said) { said = true; this.bark(N, 'mandown'); } }
      return true; }
    if (part === 'leg' && !M.lame) { M.lame = true; M.prone = true; M.proneT = 5 + this.rnd() * 3; M.flank = null; this.bark(M, 'leg', true); }
    if (M.hp < 45 && !M.wounded) { M.wounded = true; if (part !== 'leg') this.bark(M, 'wounded', true); if (!M.prone) this.fallBack(M, 25 + this.rnd() * 15); }
    return false;
  }
  // back along the ship's ways, away from where you were last seen, as far as the next turning or two; he holds there T seconds before he'll come on again
  fallBack(M, T) {
    const from = this.youL; if (!from) return false; let n = this.nearest(M.l), run = 0; const path = [], dist = k => Math.hypot(this.nodes[k][0] - from[0], this.nodes[k][2] - from[2]);
    for (let hop = 0; hop < 4 && run < 22; hop++) { let best = -1, bd = dist(n) + 2; for (const m of this.adj[n]) if (!path.includes(m) && dist(m) > bd) { bd = dist(m); best = m; } if (best < 0) break; run += Math.hypot(this.nodes[best][0] - this.nodes[n][0], this.nodes[best][2] - this.nodes[n][2]); path.push(best); n = best; }
    if (!path.length) return false; M.bpath = path; M.back = T; M.flank = null; M.path = null; M.prone = false; M.strayed = true; return true;
  }
  // only so many of them have their rounds find you at once (the rest fire wide); one you're looking at takes the turn from one you aren't
  token(M, you) {
    if (M.tok > 0) return true; if (M.tokCd > 0) return false; const held = this.men.filter(N => N.hp > 0 && N.tok > 0);
    const seen = N => you.yaw == null || ((N.pos[0] - you.pos[0]) * Math.sin(you.yaw) + (N.pos[2] - you.pos[2]) * Math.cos(you.yaw)) / (Math.hypot(N.pos[0] - you.pos[0], N.pos[2] - you.pos[2]) || 1) > 0.6;
    if (held.length >= TOKENS) { if (!seen(M)) return false; const off = held.find(N => !seen(N)); if (!off) return false; off.tok = 0; off.tokCd = 1.5 + this.rnd() * 1.5; }
    M.tok = 2.2 + this.rnd() * 1.4; return true; }
  // the player's round along o + dir·t (the world): → { M, along, head, part } for the first of them it finds within `best`.
  // mag: a round that goes a little wide still finds him (that much a metre of range, to 0.32 m; a third of it for a head), out to `far`
  onRay(o, dir, best, mag = 0, far = Infinity) {
    let hit = null, near = null; const lo = this.toLocal(o);
    for (const M of this.men) { if (M.hp <= 0) continue; const low = M.duck > 0.5;
      for (const [hy, r, part] of M.prone ? [[0.3, 0.38, 'body']] : low ? [[0.35, 0.3, 'leg'], [0.75, 0.28, 'body'], [1.02, 0.17, 'head']] : [[0.5, 0.3, 'leg'], [1.05, 0.3, 'body'], [1.55, 0.17, 'head']]) {
        const px = M.pos[0] - o[0], py = M.pos[1] + hy - o[1], pz = M.pos[2] - o[2], along = px * dir[0] + py * dir[1] + pz * dir[2]; if (along < 0.4 || along > best) continue;
        const off = Math.hypot(px - dir[0] * along, py - dir[1] * along, pz - dir[2] * along), wide = off >= r;
        if (wide && !(mag && along < far && off < r + Math.min(0.32, along * mag) * (part === 'head' ? 0.33 : 1) && (!near || along < near.along))) continue;
        if (this.blocked(lo, [M.l[0], M.l[1] + hy, M.l[2]])) continue;
        if (wide) near = { M, along, head: part === 'head', part, mag: true }; else { best = along; hit = { M, along, head: part === 'head', part }; } } }
    return hit || (near && near.along <= best ? near : null);
  }
  plant(you) { if (this.fuse != null || this.blown) return false; const l = this.toLocal(you.pos), c = this.L.charge; if (Math.hypot(l[0] - c[0], l[2] - c[2]) > 3.2 || Math.abs(l[1] - c[1]) > 2) return false; this.fuse = FUSE; this.raise('charge'); this.events.push({ type: 'planted' }); return true; }
  canPlant(you) { if (this.fuse != null || this.blown) return false; const l = this.toLocal(you.pos), c = this.L.charge; return Math.hypot(l[0] - c[0], l[2] - c[2]) <= 3.2 && Math.abs(l[1] - c[1]) <= 2; }
  run(path) { let len = 0; for (let i = 1; i < path.length; i++) len += Math.hypot(this.nodes[path[i]][0] - this.nodes[path[i - 1]][0], this.nodes[path[i]][2] - this.nodes[path[i - 1]][2]); return len; }      // (metres along a way)
  // (already on his way along the first leg of it: he doesn't go back to where it starts)
  trim(M, path) { if (path.length < 2) return; const a = this.nodes[path[0]], b = this.nodes[path[1]], da = Math.hypot(a[0] - M.l[0], a[2] - M.l[2]); if (da < 2 || (Math.hypot(b[0] - M.l[0], b[2] - M.l[2]) < Math.hypot(b[0] - a[0], b[2] - a[2]) && !this.blocked([M.l[0], M.l[1] + 0.9, M.l[2]], [b[0], b[1] + 0.9, b[2]]))) path.shift(); }
  // one of the watch is sent round another way when you've held one spot a while and they have you under fire (one at a time)
  coordinate(dt, yl, yn) {
    if ((this.coT -= dt) > 0) return; this.coT = 2;
    if (!this.alarm || this.flankCd > this.t || !this.anchor || this.t - this.anchor.t < 6 || this.men.some(M => M.hp > 0 && M.flank) || !this.men.some(M => M.hp > 0 && M.acq > 0)) return;
    let best = null, bp = null;
    for (const M of this.men) { if (M.hp <= 0 || M.kind !== 'react' || this.t < M.awake || M.wounded || M.lame || M.prone || M.back > 0) continue; const a = this.nearest(M.l); if (a === yn) continue;
      const direct = this.route(a, yn); if (direct.length < 3) continue; const alt = this.route(a, yn, new Set(direct.slice(1, -1))); if (alt.length < 2 || this.run(alt) > this.run(direct) * 2.5 + 30) continue;
      if (!bp || this.run(alt) < this.run(bp)) { best = M; bp = alt; } }
    if (!best) return; best.flank = bp.slice(1); best.flankT = this.t + 20 + this.run(bp) / 4.6 * 1.3; best.path = null; this.bark(best, 'flank', true); this.events.push({ type: 'flank', M: best });
  }
  // you: { pos, alive, low, moving, speed, yaw }
  step(dt, you) {
    this.t += dt; const t = this.t; this.shots = this.shots.filter(S => t - S.t < 0.3); for (const b of this.barks) b.t += dt; this.barks = this.barks.filter(b => b.t < 2.2 && b.M.hp > 0);
    if (this.fuse != null && !this.blown) { const was = this.fuse; this.fuse -= dt; for (const m of [60, 30, 10]) if (was > m && this.fuse <= m) this.events.push({ type: 'fuse', left: m }); if (this.fuse <= 0) { this.blown = true; this.events.push({ type: 'blow' }); } }
    const yl = you?.alive ? this.toLocal(you.pos) : null, here = yl && yl[0] > 0 && yl[0] < this.L.W && yl[2] > 0.5 && yl[2] < this.L.D, eye = yl && [yl[0], yl[1] + (you.low > 0.5 ? 0.9 : 1.5), yl[2]], yn = here ? this.nearest(yl) : -1;
    const v = you?.speed ?? (you?.moving ? 4 : 0);
    if (here) { this.youL = yl; if (!this.anchor || Math.hypot(yl[0] - this.anchor.p[0], yl[2] - this.anchor.p[2]) > 6) this.anchor = { p: yl.slice(), t }; this.coordinate(dt, yl, yn); } else this.anchor = null;
    for (const M of this.men) {
      if (M.hp <= 0) { M.dead += dt; M.moving = false; continue; }
      M.flinch = Math.max(0, M.flinch - dt); M.cool -= dt; M.moving = false; M.tok -= dt; M.tokCd -= dt; M.rel -= dt; M.back -= dt; M.barkCd -= dt; M.shock = Math.max(0, M.shock - dt * 0.2);
      if (M.prone && (M.proneT -= dt) <= 0) M.prone = false;
      const d = here ? Math.hypot(yl[0] - M.l[0], yl[1] - M.l[1], yl[2] - M.l[2]) : Infinity;
      const head = [M.l[0], M.l[1] + (M.prone ? 0.45 : 1.5), M.l[2]], sees = here && d < (this.alarm ? SEE * 1.5 : SEE) && !this.blocked(head, eye);
      if (sees) { M.seen += dt; if (M.seen > (this.alarm ? 0 : M.awake < 0 ? 1.6 : 0.6)) this.raise('seen'); } else M.seen = Math.max(0, M.seen - dt);      // (a hand at work takes longer to believe it, but he shouts all the same)
      const fit = this.alarm && M.awake >= 0 && t >= M.awake;      // (a hand at work has to get to his arms first)
      if (!fit) { M.aim = Math.max(0, M.aim - dt); M.duck = Math.max(0, M.duck - dt * 2); M.facing = M.face + this.f; continue; }
      // finding you takes him a moment, and again if you come up somewhere else; lost, he goes on firing at where you were
      if (sees) { if (!M.lastYou) this.bark(M, 'contact'); if (M.lastYou && t - M.lastYou.t > 0.4 && Math.hypot(M.lastYou.l[0] - yl[0], M.lastYou.l[2] - yl[2]) > 5) M.acq = 0; M.acq += dt; M.lastYou = { l: yl.slice(), t }; }
      else if (M.lastYou && t - M.lastYou.t > 2.5) { M.acq = 0; M.lastYou = null; }
      const ghost = !sees && here && M.lastYou && t - M.lastYou.t > 0.15 ? M.lastYou : null, tg0 = sees ? yl : ghost ? ghost.l : null;
      // enough of his own gone down round him, and few left beside him: he gives ground
      if (M.shock >= 2.8 && M.back <= 0) { let mates = 0; for (const N of this.men) if (N !== M && N.hp > 0 && this.t >= N.awake && N.awake >= 0 && Math.abs(N.l[1] - M.l[1]) < 4 && Math.hypot(N.l[0] - M.l[0], N.l[2] - M.l[2]) < 25) mates++;
        if (mates < 2 && this.fallBack(M, 14 + this.rnd() * 8)) { this.bark(M, 'fallback', true); this.events.push({ type: 'fallback', M }); M.shock = 0; } else M.shock = 1.5; }
      const running = M.back > 0 && M.bpath?.length > 0;
      if (M.flank && (!M.flank.length || t > M.flankT || (sees && d < 16))) { M.flank = null; this.flankCd = t + 25; }
      if (tg0 && !running) {
        // he fights: up from behind what he's got to fire a burst, down again between (and down to change his cell); faces you
        const a = Math.atan2(tg0[0] - M.l[0], tg0[2] - M.l[2]); M.facing = a + this.f; M.up -= dt;
        if (M.up <= 0) { M.low = !M.low; M.up = M.low ? 0.7 + this.rnd() * 1.1 : 1.6 + this.rnd() * 1.4; }
        M.duck += (((M.low && M.kind !== 'react') || M.rel > 0 ? 1 : 0) - M.duck) * Math.min(1, dt * 6); M.aim = Math.min(1, M.aim + dt * (M.duck > 0.5 && !M.prone ? -3 : 1.8));
        if ((M.duck < 0.3 || M.prone) && M.aim > 0.8 && M.cool <= 0 && M.rel <= 0) {
          const last = M.burst <= 0; M.cool = last ? 0.9 + this.rnd() * 0.9 : 0.13; M.burst = last ? 2 + Math.floor(this.rnd() * 3) : M.burst - 1; M.firedT = t;
          if (last && --M.mag <= 0) { M.mag = 5 + Math.floor(this.rnd() * 3); M.rel = 2.3 + this.rnd() * 0.7; M.cool = Math.max(M.cool, M.rel); this.bark(M, 'reload'); }
          let p = 0; if (sees) { p = Math.max(0.05, Math.min(0.3, 0.36 - d / 170)) * (you.low > 0.5 ? 0.6 : 1) * (v > 6 ? 0.55 : v > 3 ? 0.78 : 1); if (M.acq < 0.5 + d / SEE * 0.6 || !this.token(M, you)) p = 0; else p *= 1.5; }
          const hit = this.rnd() < p, hy = M.prone ? 0.4 : 1.45;
          const to = hit ? [yl[0], yl[1] + 1.1, yl[2]] : [tg0[0] + (this.rnd() - 0.5) * 2.4, tg0[1] + 0.4 + this.rnd() * 1.8, tg0[2] + (this.rnd() - 0.5) * 2.4], from = [M.l[0] + Math.sin(a) * 0.6, M.l[1] + hy, M.l[2] + Math.cos(a) * 0.6];
          const dir = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], len = Math.hypot(...dir) || 1, far = hit ? len : this.wallAlong(from, dir.map(q => q / len), len + 30);
          this.shots.push({ from: this.toWorld(...from), to: this.toWorld(from[0] + dir[0] / len * far, from[1] + dir[1] / len * far, from[2] + dir[2] / len * far), t, side: 'theirs', n: ++this.n, hit, ghost: !sees });
          if (hit) this.events.push({ type: 'hit', dmg: 6 + Math.floor(this.rnd() * 4), from: M.pos.slice() });
        }
        if (!M.flank && (M.kind !== 'react' || !sees || d < 16)) { if (M.kind === 'react' && !sees) M.replan -= dt; continue; }      // (the watch below keeps coming until it's close)
      } else { M.aim = Math.max(0.3, M.aim - dt); M.duck = Math.max(0, M.duck - dt * 2); }
      if (M.prone) continue;
      // on his feet: falling back; or the watch below, along the ship's ways to where you are (or round the other way); or back to his post when it's over
      let path = null, sp = 3.8, end = null;
      if (M.back > 0) { path = M.bpath; sp = 4.6; if (!path?.length) continue; }
      else if (M.kind === 'react' && here) {
        if (M.flank) { path = M.flank; sp = 4.6; }
        else { if ((M.replan -= dt) <= 0 || !M.path) { M.replan = 2; const from = this.nearest(M.l); M.path = this.route(from, yn); this.trim(M, M.path); } path = M.path; }
        end = yl;
      } else if (M.kind !== 'react' && M.strayed && !sees) {
        if (!M.hpath) M.hpath = Math.hypot(M.post[0] - M.l[0], M.post[2] - M.l[2]) < 4 ? [] : this.route(this.nearest(M.l), this.nearest(M.post)); path = M.hpath; end = M.post;
        if (!path.length && Math.hypot(M.post[0] - M.l[0], M.post[2] - M.l[2]) < 0.4) { M.strayed = false; M.hpath = null; continue; }
      } else continue;
      const tg = path.length ? this.nodes[path[0]] : end, dx = tg[0] - M.l[0], dz = tg[2] - M.l[2], D = Math.hypot(dx, dz);
      if (D < 1.2 && path.length) { path.shift(); continue; }
      if (!path.length && end === yl && D < 10) continue;
      if (D < 1e-3) continue;
      const st = Math.min(D, sp * (M.flinch > 0 ? 0.4 : 1) * (M.lame ? 0.5 : M.wounded ? 0.72 : 1) * dt);
      M.l[0] += dx / D * st; M.l[2] += dz / D * st; M.l[1] += (tg[1] - M.l[1]) * Math.min(1, dt * 3); M.moving = true; if (!sees || M.back > 0) M.facing = Math.atan2(dx, dz) + this.f;
    }
    // keep them out of each other
    for (let i = 0; i < this.men.length; i++) { const A = this.men[i]; if (A.hp <= 0) continue; for (let j = i + 1; j < this.men.length; j++) { const B = this.men[j]; if (B.hp <= 0) continue; const dx = B.l[0] - A.l[0], dz = B.l[2] - A.l[2], d = Math.hypot(dx, dz); if (d < 0.8 && d > 1e-3) { const k = (0.8 - d) / 2 / d; A.l[0] -= dx * k; A.l[2] -= dz * k; B.l[0] += dx * k; B.l[2] += dz * k; } } }
    for (const M of this.men) M.pos = this.toWorld(...M.l);
  }
  left() { return this.men.filter(M => M.hp > 0).length; }
  drain() { const e = this.events; this.events = []; return e; }
}
