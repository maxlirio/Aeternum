// Settlement generation: site → plateau → street grid → lots → building records.
// Pure: (planet, region cell) → settlement. Buildings here are records (type, frame,
// size, access); their floor plans are generated lazily by gen/building.js.
//
// Geometry is laid out in a settlement-local frame (u, v) in metres, rotated by the
// settlement's grid angle; roads and buildings are axis-aligned in that frame, which
// keeps every overlap test an exact AABB test.
import { getPolity } from './polity.js';
import { streetFrame, lotCorners, overlapsRoad } from './street-frame.js';
import { Rng } from '../core/prng.js';
import { hash01, derive } from '../core/hash.js';
import { REGION } from '../core/units.js';
import { geoAt, globeOf, wellInside } from './globe.js';
import { rawHeight } from './terrain.js';
import { RELIEF_VERSION } from './relief.js';
import { bindSky, townAltitude } from './skyisles.js';
import { CIVIC_VERSION, siteFit } from './society.js';
import { mainLand } from './land.js';
import { getCity } from './city.js';
import { placeName, personName, companyName, streetWord, streetSuffix } from './names.js';

export const TYPES = {
  office:   { label: 'Administration', w: [16, 24], d: [14, 18], floors: [3, 5], storeyH: 3.4, access: 'hours', hours: [8, 18], roomArea: 30 },
  hab:      { label: 'Habitation block', w: [14, 22], d: [10, 14], floors: [2, 4], storeyH: 3.2, access: 'residents', roomArea: 26 },
  store:    { label: 'Store', w: [10, 16], d: [10, 14], floors: [1, 2], storeyH: 3.6, access: 'hours', hours: [7, 21], roomArea: 60 },
  house:    { label: 'Dwelling', w: [8, 11], d: [9, 11], floors: [1, 2], storeyH: 3.0, access: 'residents', roomArea: 18 },
  workshop: { label: 'Workshop', w: [14, 22], d: [12, 18], floors: [1, 1], storeyH: 5.0, access: 'hours', hours: [6, 16], roomArea: 90 },
  hangar:   { label: 'Hangar', w: [24, 30], d: [20, 26], floors: [1, 1], storeyH: 9.0, access: 'staff', roomArea: 400 },
};
const ROAD_W = { arterial: 12, street: 8 };
const PAD = 22;

function zoneWeights(z) {
  if (z < 0.35) return [['office', 3], ['hab', 3], ['store', 3]];
  if (z < 0.7) return [['hab', 4], ['store', 2], ['house', 2], ['workshop', 1]];
  return [['house', 3], ['workshop', 3], ['hangar', 1.5]];
}

// Does region cell (rx, rz) contain a settlement? Region (0,0) always does (spawn).
// Does this world build out over the sea? Its people's way is stilts, or it's a world of water.
export const waterTowns = planet => !!planet.genome && (['ocean', 'archipelago'].includes(planet.genome.arch) || planet.genome.culture.ways.includes('stilt')) && !planet.genome.noGround;
function regionHasSettlement(planet, rx, rz) {
  if (rx === 0 && rz === 0) return true;
  if (hash01(planet.seed, [rx, rz, 77]) >= 0.35) return false;
  const G = globeOf(planet), x = rx * REGION, z = rz * REGION;     // not astride a seam of the unfolded globe
  return wellInside(G, x, z) && wellInside(G, x + REGION, z) && wellInside(G, x, z + REGION) && wellInside(G, x + REGION, z + REGION);
}

// Streaming a planet queries thousands of regions, including empty ones, in
// every terrain worker. Retain only nearby results. A town still in use by the
// simulation or a building must keep its identity on a later lookup.
const caches = new WeakMap();
function regionCache() {
  const live = new Map();
  const expired = new FinalizationRegistry(({ key, ref }) => {
    if (live.get(key) === ref) live.delete(key);
  });
  return { recent: new Map(), live, expired };
}

export function getSettlement(planet, rx, rz) {
  let cache = caches.get(planet);
  if (!cache) caches.set(planet, cache = regionCache());
  const { recent, live, expired } = cache, ck = rx + ',' + rz;
  if (recent.has(ck)) return recent.get(ck);
  let s = live.get(ck)?.deref();
  if (!s) {
    // Generation can query the same region recursively through ground sampling.
    recent.set(ck, null);
    s = regionHasSettlement(planet, rx, rz) ? generate(planet, rx, rz) : null;
    if (s) {
      const ref = new WeakRef(s);
      live.set(ck, ref);
      expired.register(s, { key: ck, ref });
      recent.set(ck, s);
      getPolity(planet, s);
    }
  }
  recent.set(ck, s);
  if (recent.size > 160) recent.delete(recent.keys().next().value);
  return s;
}

// The town a building, person, vehicle or ship belongs to: every key carries its settlement's address.
export function townOfKey(planet, key) { const m = /settlement:(-?\d+),(-?\d+)/.exec(key || ''); return m ? getSettlement(planet, +m[1], +m[2]) : null; }

export function regionOf(x, z) { return [Math.floor(x / REGION), Math.floor(z / REGION)]; }

// The settlement whose graded land could affect (x, z). Sites keep a margin from the
// region edge larger than their influence radius, so only the own region matters.
export function settlementNear(planet, x, z) {
  const [rx, rz] = regionOf(x, z);
  return getSettlement(planet, rx, rz);
}

function flatness(planet, x, z, r) {
  let sum = 0, sum2 = 0, n = 0, centre = 0;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const h = rawHeight(planet, x + i * r / 2, z + j * r / 2); sum += h; sum2 += h * h; n++;
    if (!i && !j) centre = h;
  }
  const mean = sum / n;
  return { mean, centre, sd: Math.sqrt(Math.max(0, sum2 / n - mean * mean)) };
}

function generate(planet, rx, rz) {
  const address = planet.address.child('settlement', rx, rz);
  const seed = address.seed(planet.universeSeed);
  const rng = new Rng(seed);
  const R = rx === 0 && rz === 0 ? 260 : rng.range(150, 300);
  const margin = 700;
  // Site: flattest dry candidate in the cell. (On a world with no ground a town is its own floating deck: anywhere in the cell, at its own height.)
  let best = null;
  if (planet.genome?.noGround) best = { x: rx * REGION + REGION / 2 + rng.range(-300, 300), z: rz * REGION + REGION / 2 + rng.range(-300, 300), h: townAltitude(planet, rx, rz), score: 0 };
  for (let k = 0; k < 28 && !planet.genome?.noGround; k++) {
    const x = rx * REGION + margin + rng.next() * (REGION - 2 * margin);
    const z = rz * REGION + margin + rng.next() * (REGION - 2 * margin);
    const f = flatness(planet, x, z, R);
    if (f.mean < planet.seaLevel + 10) continue;
    // towns grow up where their world's work is: a crystal world's round its crystal fields, a fishing world's on the coast (gen/society.js)
    const fit = planet.genome ? siteFit(planet, mainLand(planet, x, z).kind, rawHeight(planet, x + 900, z) < planet.seaLevel || rawHeight(planet, x - 900, z) < planet.seaLevel || rawHeight(planet, x, z + 900) < planet.seaLevel || rawHeight(planet, x, z - 900) < planet.seaLevel) : 0;
    const grading = planet.frontier >= RELIEF_VERSION ? Math.abs(f.centre - f.mean) * .77 : 0;
    const score = f.sd + grading + Math.max(0, f.mean - 450) * 0.05 - fit * 9;
    if (!best || score < best.score) best = { x, z, h: f.mean, score };
  }
  // all water: on a sea-going world (its people build on stilts) the town goes out over the water on piles, its deck a few metres above the swell
  if (!best && waterTowns(planet)) best = { x: rx * REGION + REGION / 2 + rng.range(-400, 400), z: rz * REGION + REGION / 2 + rng.range(-400, 400), h: planet.seaLevel + 3.6, score: 0, water: true };
  if (!best) return null;                       // all water: no town in this cell
  { const c = getCity(planet); if (Math.hypot(best.x - c.cx, best.z - c.cz) < c.R + 1200 + R) return null; }   // the megacity has swallowed this ground
  let angle = rng.range(0, Math.PI / 2);
  // Preserve addresses and plots in earlier saves. New land settlements put
  // the through street along the contour with the least cut and fill.
  const contours = !!planet.frontier && !best.water && !planet.genome?.noGround;
  if (contours && planet.frontier >= 2) {
    let low = Infinity;
    const initial = angle;
    for (let i=0; i<12; i++) {
      const a = initial + i*Math.PI/12, c = Math.cos(a), d = Math.sin(a);
      let cost = 0;
      for (const u of [-.9,-.6,-.3,.3,.6,.9]) for (const v of [-.25,0,.25]) {
        const h = rawHeight(planet,best.x+R*(u*c-v*d),best.z+R*(u*d+v*c));
        cost += (v ? 1 : 3)*Math.abs(h-best.h) + Math.max(0,planet.seaLevel+2-h)*10;
      }
      if (cost < low) { low=cost; angle=a; }
    }
  }
  const s = {
    address, seed, key: address.key, rx, rz, R,
    name: placeName(rng),
    cx: best.x, cz: best.z, h: Math.round(best.h * 10) / 10, onWater: !!best.water,
    contours, angle, cos: Math.cos(angle), sin: Math.sin(angle),
    roads: [], nodes: [], buildings: [], pads: [], outRoads: [],
  };
  // Longitude belongs to this settlement, independent of the player's position.
  // The home patch uses the clock at the map origin.
  if (planet.frontier >= CIVIC_VERSION && Math.hypot(s.cx, s.cz) > 20000) {
    s.dayOffset = geoAt(planet, s.cx, s.cz).lon / (2 * Math.PI) * planet.dayLength;
  }
  s.toWorld = (u, v) => [s.cx + u * s.cos - v * s.sin, s.cz + u * s.sin + v * s.cos];
  s.toLocal = (x, z) => { const dx = x - s.cx, dz = z - s.cz; return [dx * s.cos + dz * s.sin, -dx * s.sin + dz * s.cos]; };
  if (planet.frontier) {
    const kind = mainLand(planet, s.cx, s.cz).kind;
    const plans = s.onWater ? ['quays'] : ['terraces','yards','garden','quays','market'];
    s.plan = plans[Math.floor(hash01(s.seed, [29,83]) * plans.length)];
    const mineral = /crag|rock|canyon|badland|lava|karst/.test(kind);
    if (mineral && !s.onWater && hash01(s.seed, [39,13]) < .5) s.plan = 'yards';
    s.tint = { terraces:[.76,.84,.91], yards:[.75,.63,.51], garden:[.78,.88,.69],
      quays:[.64,.83,.86], market:[.99,.77,.58] }[s.plan];
  }
  layoutRoads(s, rng, contours && planet.frontier >= 2 ? planet : null);
  placeLots(s, rng);
  return s;
}

function gridLines(rng, R, bounds = [46,74]) {
  const out = [0];
  for (let u = 0; ;) { u += rng.range(...bounds); if (u > R) break; out.push(u); }
  for (let u = 0; ;) { u -= rng.range(...bounds); if (u < -R) break; out.unshift(u); }
  return out;
}

function layoutRoads(s, rng, land) {
  // Keep the through road and right-angle lots. Change the street hierarchy,
  // block aspect and developable envelope, including which side fills first.
  const [along, across, prune = .22] = ({
    terraces: [[74,98],[42,51],.42], yards: [[76,96],[68,84],.13],
    garden: [[54,78],[60,83],.54], quays: [[44,55],[70,82],.32],
    market: [[43,54],[46,61],.17]
  })[s.plan] || [];
  const us = gridLines(rng, s.R, along), vs = gridLines(rng, s.R, across);

  const rim = a => s.R * (0.82 + 0.18 * hash01(s.seed, [Math.floor(a * 3), 91]));
  const id = new Map();
  const nodes = [];
  for (let i = 0; i < us.length; i++) for (let j = 0; j < vs.length; j++) {
    const u = us[i], v = vs[j];
    if (Math.hypot(u, v) > rim(Math.atan2(v, u) + Math.PI)) continue;
    if (s.plan === 'terraces' && Math.abs(v) > s.R * .53) continue;
    if (s.plan === 'quays' && v < -Math.max(84,s.R*.37)) continue;
    if (s.plan === 'garden' && u > 0 && v > 0 && u + v > s.R*.74) continue;
    if (s.plan === 'market' && Math.abs(u)+Math.abs(v) > s.R*1.08) continue;
    // Leave steep spurs and hollows wild. Each surviving side street must
    // still have a neighbour one block closer to a main artery.
    if (land && u && v && Math.hypot(u,v) > .48*s.R) {
      const h = rawHeight(land, ...s.toWorld(u,v));
      if (h < land.seaLevel + 3 || Math.abs(h-s.h) > 6 + .028*(s.R-Math.hypot(u,v))) continue;
    }
    id.set(i + ',' + j, nodes.length); nodes.push({ u, v, i, j });
  }
  const i0 = us.indexOf(0), j0 = vs.indexOf(0);
  if (land) {
    const linked = new Set();
    for (const p of [...nodes].sort((a,b) => Math.abs(a.u)+Math.abs(a.v)-Math.abs(b.u)-Math.abs(b.v))) {
      if (!p.u || !p.v || linked.has((p.i-Math.sign(p.u))+','+p.j) || linked.has(p.i+','+(p.j-Math.sign(p.v)))) linked.add(p.i+','+p.j);
    }
    const keep = nodes.filter(p => linked.has(p.i+','+p.j));
    nodes.splice(0,nodes.length,...keep);
    id.clear(); nodes.forEach((p,i) => id.set(p.i+','+p.j,i));
  }
  let edges = [];
  for (const n of nodes) {
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      const m = id.get((n.i + di) + ',' + (n.j + dj));
      if (m === undefined) continue;
      const arterial = (dj === 0 && n.j === j0) || (di === 0 && n.i === i0);
      edges.push({ a: id.get(n.i + ',' + n.j), b: m, arterial, through: dj === 0 && n.j === j0 });      // (through: the main road, which runs on out of town both ways)
    }
  }
  // Thin the grid so blocks vary, without ever disconnecting it.
  const connected = es => {
    const adj = nodes.map(() => []);
    for (const e of es) { adj[e.a].push(e.b); adj[e.b].push(e.a); }
    const used = new Set(); for (const e of es) { used.add(e.a); used.add(e.b); }
    if (!used.size) return true;
    const start = used.values().next().value, seen = new Set([start]), st = [start];
    while (st.length) for (const k of adj[st.pop()]) if (!seen.has(k)) { seen.add(k); st.push(k); }
    for (const k of used) if (!seen.has(k)) return false;
    // also: every node that had an edge originally must keep one
    return true;
  };
  for (const e of rng.shuffle(edges.slice())) {
    if (e.arterial || !rng.chance(prune)) continue;
    const trial = edges.filter(x => x !== e);
    const deg = n => trial.filter(x => x.a === n || x.b === n).length;
    if (deg(e.a) < 2 || deg(e.b) < 2) continue;      // (never leaves a street that goes nowhere)
    if (connected(trial)) edges = trial;
  }
  // The rim cuts the grid off unevenly: a side street left with one way in and none out is dropped, back to the street it came off, so every street goes through
  for (let cut = true; cut;) { cut = false; const deg = new Map(); for (const e of edges) for (const k of [e.a, e.b]) deg.set(k, (deg.get(k) || 0) + 1);
    const keep = edges.filter(e => e.through || (deg.get(e.a) > 1 && deg.get(e.b) > 1)); if (keep.length < edges.length) { edges = keep; cut = true; } }
  // The trunk keeps the two highway connections. Side lanes follow local
  // grade, varying the lengths and angles of blocks between junctions.
  if (land?.frontier >= 3) {
    const spacing=Math.min(along[0],across[0]);
    for (const p of nodes) {
      if (!p.v || !p.u) continue;
      const sample = (u,v)=>Math.abs(rawHeight(land,...s.toWorld(u,v))-s.h);
      const radius=spacing*(s.plan==='garden'?.31:.255);
      let cost=Infinity, best;
      for (let k=0;k<5;k++) {
        const angle=hash01(s.seed,[p.i,p.j,k,57])*Math.PI*2;
        const step=radius*(.48+.52*hash01(s.seed,[k,39,p.j,p.i]));
        const u=p.u+step*Math.cos(angle),v=p.v+step*Math.sin(angle);
        const score=sample(u,v)+Math.max(0,Math.hypot(u,v)-s.R+10)*2;
        if(score<cost) {cost=score; best={u,v};}
      }
      Object.assign(p,best);
    }
    s.lanes=true;
  }
  s.nodes = nodes;
  for (const e of edges) {
    const A = nodes[e.a], B = nodes[e.b];
    s.roads.push({ a: [A.u, A.v], b: [B.u, B.v], w: e.arterial ? ROAD_W.arterial : ROAD_W.street, arterial: e.arterial, na: e.a, nb: e.b });
    if (s.lanes) {
      const r=s.roads.at(-1);
      r.line=A.j===B.j?'u'+A.j:'v'+A.i;
      r.skew=A.u!==B.u && A.v!==B.v;
    }
  }
  // The arterial runs out of town both ways, onto ungraded land.
  const art = nodes.filter(n => n.j === j0);
  if (art.length) {
    const lo = art.reduce((p, n) => n.u < p.u ? n : p), hi = art.reduce((p, n) => n.u > p.u ? n : p);
    s.outRoads.push({ a: [hi.u, 0], b: [hi.u + 420, 0], w: ROAD_W.arterial, node: id.get(hi.i + ',' + hi.j) });
    s.outRoads.push({ a: [lo.u, 0], b: [lo.u - 420, 0], w: ROAD_W.arterial, node: id.get(lo.i + ',' + lo.j) });
  }
}

// Road footprint rectangle in local frame (segment ± half-width, ends capped).
export function roadRect(r) {
  const hw = r.w / 2;
  return [Math.min(r.a[0], r.b[0]) - hw, Math.min(r.a[1], r.b[1]) - hw, Math.max(r.a[0], r.b[0]) + hw, Math.max(r.a[1], r.b[1]) + hw];
}
export const rectsOverlap = (A, B, m = 0) => A[0] < B[2] + m && A[2] > B[0] - m && A[1] < B[3] + m && A[3] > B[1] - m;

// Building frame: local x along the frontage (ex), local z inward from the road (ez).
export function lotRect(b) {
  const corners=lotCorners(b),xs=corners.map(c=>c[0]),zs=corners.map(c=>c[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

function placeLots(s, rng) {
  const roadRects = s.roads.map(roadRect);
  const taken = [];          // rects of buildings + pads
  const fits = (rect, margin, rec) => {
    for (const p of [[rect[0], rect[1]], [rect[2], rect[1]], [rect[0], rect[3]], [rect[2], rect[3]]])
      if (Math.hypot(p[0], p[1]) > s.R - 6) return false;
    for (let i=0;i<roadRects.length;i++) {
      if (!rectsOverlap(rect,roadRects[i],1)) continue;
      if (!s.lanes || overlapsRoad(s.roads[i],lotCorners(rec))) return false;
    }
    for (const t of taken) if (rectsOverlap(rect, t, margin)) return false;
    return true;
  };
  let nBuilding = 0, padsWanted = 2 + rng.int(0, 2);
  const roadOrder = rng.shuffle(s.roads.map((_, k) => k));
  for (const ri of roadOrder) {
    const r = s.roads[ri];
    const skew=r.skew && streetFrame(r);
    const alongU = r.a[1] === r.b[1];
    const t0 = skew ? 0 : Math.min(alongU ? r.a[0] : r.a[1], alongU ? r.b[0] : r.b[1]);
    const t1 = skew ? skew.length : Math.max(alongU ? r.a[0] : r.a[1], alongU ? r.b[0] : r.b[1]);
    const c = alongU ? r.a[1] : r.a[0];
    for (const side of [-1, 1]) {
      // ez points away from the road; ex = (ez.v, -ez.u) keeps the frame right-handed.
      const ez = skew ? [-skew.v*side,skew.u*side] : alongU ? [0, side] : [side, 0];
      const ex = [ez[1], -ez[0]];
      let t = t0 + 7;
      while (t < t1 - 7) {
        const [mu, mv] = skew ? skew.at(t) : alongU ? [t, c] : [c, t];
        const zone = Math.hypot(mu, mv) / s.R;
        let type = rng.weighted(zoneWeights(zone));
        if (s.plan === 'garden' && !r.arterial && rng.chance(.64)) type = 'house';
        if (s.plan === 'yards' && zone > .42 && rng.chance(.52)) type = rng.pick(['hangar','workshop','workshop']);
        if (s.plan === 'market' && zone < .6 && r.arterial && rng.chance(.53)) type = 'store';
        if (s.plan === 'terraces' && alongU && rng.chance(.46)) type = 'hab';
        if (s.plan === 'quays' && mv > s.R*.38 && rng.chance(.53)) type = 'workshop';
        const isPad = padsWanted > 0 && zone > 0.55 && rng.chance(0.25);
        const T = TYPES[type];
        const w = isPad ? PAD : Math.round(rng.range(T.w[0], T.w[1]));
        const d = isPad ? PAD : Math.round(rng.range(T.d[0], T.d[1]));
        if (t + w > t1 - 6) { t += 3; continue; }
        const setback = s.plan === 'garden' ? rng.range(5,10) : s.plan === 'market' ? rng.range(1.6,3) : rng.range(2.5,5);
        const front = c + side * (r.w / 2 + setback);
        // lot spans [t, t+w] along the road; origin is the corner where local x = 0
        const oAlong = (alongU ? ex[0] : ex[1]) > 0 ? t : t + w;
        const O = skew ? skew.at(side>0?t:t+w,front-c) : alongU ? [oAlong, front] : [front, oAlong];
        const rec = { O, ex, ez, w, d, road: ri };
        const rect = lotRect(rec);
        if (!fits(rect, 3, rec)) { t += 3; continue; }
        taken.push(rect);
        if (isPad) {
          padsWanted--;
          s.pads.push({ ...rec, n: s.pads.length, rect });
        } else {
          const n = nBuilding++;
          const floors = rng.int(T.floors[0], T.floors[1]);
          const corp = rng.chance(type === 'house' || type === 'hab' ? 0.15 : 0.8);
          s.buildings.push({
            ...rec, tint: s.lanes ? streetColour(s,r,n,type) : s.tint, n, type, rect, floors, storeyH: T.storeyH,
            key: s.address.child('building', n).key,
            access: T.access, hours: T.hours || null,
            owner: corp ? companyName(rng) : personName(rng),
          });
        }
        t += w + rng.range(2.5, 7);
      }
    }
  }
}

// Pick a local finish for each street, with occasional repainted buildings.
function streetColour(s,road,n,type) {
  const finishes=[s.tint,[.95,.91,.83],[.47,.61,.64],[.97,.62,.39],[.65,.39,.31],[.42,.48,.56]];
  const tone=hash01(s.seed,[road.na,road.nb,28]);
  const individual=hash01(s.seed,[n,146]);
  if (type==='office') return finishes[5];
  if (individual<.28) return s.tint;
  return finishes[Math.floor((individual>.63 ? tone : hash01(s.seed,[n,165]))*finishes.length)];
}

// Street names and house numbers. Every road segment on the same grid line shares a
// name; numbers run along the line, odd on one side, even on the other. Uses its own
// derived seed so adding it changed nothing else in the town.
export function address(s, b) {
  if (!s.streetNames) {
    s.streetNames = new Map();
    for (const r of s.roads) {
      const alongU = r.a[1] === r.b[1], line = r.line || (alongU ? 'u' : 'v') + (alongU ? r.a[1] : r.a[0]).toFixed(1);
      if (!s.streetNames.has(line)) {
        const rng = new Rng(derive(s.seed, 'street', [s.streetNames.size]));
        s.streetNames.set(line, r.arterial ? `${streetWord(rng)} ${rng.pick(['Boulevard', 'Concourse', 'Parade'])}` : `${streetWord(rng)} ${streetSuffix(rng)}`);
      }
    }
  }
  const r = s.roads[b.road], alongU = r.line ? r.line[0]==='u' : r.a[1] === r.b[1];
  const line = r.line || (alongU ? 'u' : 'v') + (alongU ? r.a[1] : r.a[0]).toFixed(1);
  const along = alongU ? (b.rect[0] + b.rect[2]) / 2 : (b.rect[1] + b.rect[3]) / 2;
  const side = (alongU ? b.O[1] - r.a[1] : b.O[0] - r.a[0]) > 0 ? 1 : 0;
  const n = 2 * Math.max(0, Math.round((along + s.R + 20) / 9)) + side + 1;
  return `${n} ${s.streetNames.get(line)}`;
}
import { getCity as _gc } from './city.js';
bindSky(getSettlement, regionOf, p => _gc(p));
import { bindWaterTowns } from './terrain.js';
bindWaterTowns((p, x, z) => settlementNear(p, x, z));
