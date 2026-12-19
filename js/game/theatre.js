// One set of geography and eligibility rules for the armoury and the live front.
// This only needs a generated planet, never a scene, meshes or an enlisted player.
import { hashStr } from '../core/hash.js';
import { getSettlement, regionOf } from '../gen/settlement.js';
import { isCloudWorld } from '../gen/skyisles.js';
import { nationsOf, relationOf, townSociety } from '../gen/society.js';
import { surfaceHeight } from '../gen/surface.js';
import { cacheFront, frontsOf, setFrontFit, setFrontTown } from '../sim/front.js';
import { enemyOf } from '../sim/planetwar.js';
import { battleNow, battleSay, frontOf, holdSay, KINDS } from './campaign.js';

export function theatre(planet, home, params) {
  const cloud = isCloudWorld(planet);
  const ground = (x, z) => Math.max(surfaceHeight(planet, x, z), planet.seaLevel);
  const townsNear = (x, z, r) => {
    const [rx, rz] = regionOf(x, z), k = Math.ceil(r / 3072), out = [];
    for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
      const q = getSettlement(planet, rx + a, rz + b);
      if (q && Math.hypot(q.cx - x, q.cz - z) < r) out.push(q);
    }
    return out;
  };
  const hooks = {
    townsNear, ground, isHome: q => q.key === home.key,
    nationOf: q => townSociety(planet, q)?.nation || null,
    enemyOf: nat => enemyOf(nationsOf(planet), (a, b) => relationOf(planet, a, b), nat),
  };
  // The survey worker uses the same graded surface as the battle, including
  // roads, riverbeds and town pads. Cache by front, never by world name.
  const dry = new Map();
  const onLand = F => {
    const key = F.x + ',' + F.z + ',' + F.dir;
    if (!dry.has(key)) dry.set(key, !cloud && ground(F.x, F.z) > planet.seaLevel + 1 &&
      [150, 72].every(d => ground(F.x - Math.sin(F.dir) * d, F.z - Math.cos(F.dir) * d) > planet.seaLevel + .5));
    return dry.get(key);
  };
  setFrontFit((P, F) => {
    if (P !== planet || cloud || ground(F.x - Math.sin(F.dir) * 150, F.z - Math.cos(F.dir) * 150) <= planet.seaLevel + .5 ||
        ground(F.x, F.z) <= planet.seaLevel + 1) return false;
    const ux = Math.sin(F.dir), uz = Math.cos(F.dir);
    let lo = Infinity, hi = -Infinity;
    for (let s = -200; s <= 200; s += 50) {
      let prev;
      for (let a = -125; a <= 125; a += 25) {
        const y = ground(F.x + ux * a - uz * s, F.z + uz * a + ux * s);
        if (y <= planet.seaLevel + .3 || (prev != null && Math.abs(y - prev) >= 7.5)) return false;
        lo = Math.min(lo, y); hi = Math.max(hi, y); prev = y;
        if (hi - lo >= 34) return false;
      }
    }
    return true;
  });
  setFrontTown((P, F) => {
    if (P !== planet || cloud || params.has('fieldwar')) return null;
    let best = null, distance = 9000;
    if (params.get('fronttown') === 'home') best = home;
    else for (const q of townsNear(F.x, F.z, distance)) {
      const d = Math.hypot(q.cx - F.x, q.cz - F.z);
      if (d < distance && q.buildings?.length > 6 && ground(q.cx, q.cz) > planet.seaLevel + 1) {
        best = q; distance = d;
      }
    }
    return best && { x: best.cx, z: best.cz, key: best.key, name: best.name };
  });

  function incoming(now, razed) {
    const nat = hooks.nationOf(home), enemy = nat && hooks.enemyOf(nat);
    const period = Math.floor(now / 1200), key = 'threat:' + planet.seed;
    if (!enemy || hashStr(period, key) / 4294967296 > .7) return null;
    const distance = q => Math.hypot(q.cx - home.cx, q.cz - home.cz);
    const towns = townsNear(home.cx, home.cz, 12000)
      .filter(q => !hooks.isHome(q) && !razed(q) && hooks.nationOf(q) === nat)
      .sort((a, b) => distance(a) - distance(b));
    const town = towns[Math.floor(hashStr(period + 9, key) / 4294967296 * Math.min(3, towns.length))];
    return town ? { town, enemy, live: false } : null;
  }

  function areas(campaign, now, threat, liveEnemy, report, surveying = false) {
    const nat = hooks.nationOf(home), zones = [], caps = [];
    if (!nat) return { zones, caps, nat };
    const air = { key: 'air', ...KINDS.air, ok: true };
    const foot = { key: 'foot', ...KINDS.foot, ok: true };
    if (threat) {
      const T = threat;
      zones.push({ id: 'dread', kind: 'dread', T, hot: true, name: T.town.name,
        sub: T.live ? 'Under attack' : 'Dreadnought inbound', x: T.town.cx, z: T.town.cz,
        say: 'Destroy the four heat vents along the dreadnought’s flanks before it burns the town.',
        kinds: [air, { ...foot, ok: false, why: 'Aerial interception' }] });
    }
    for (const F of surveying ? [] : frontsOf(planet, nat)) {
      const state = frontOf(campaign, F.b.id, now);
      if (liveEnemy !== F.b || !state.battle) {
        for (const result of battleNow(state, now).results) report(F.b, result);
      }
      const cap = { x: F.b.cx, z: F.b.cz, name: F.b.name };
      caps.push(cap);
      zones.push({ id: 'front:' + F.b.id, kind: 'front', F, cap, x: F.x, z: F.z,
        name: F.townName || F.b.name + ' front', sub: F.state === 'war' ? 'Front line' : 'Border war',
        hold: state.hold, holdSay: holdSay(state.hold), level: state.level, battle: state.battle,
        say: battleSay(state.battle, now),
        kinds: [{ ...air, say: 'Intercept enemy fighters and stop gunships from reaching your squad.' },
          { ...foot, ok: onLand(F), why: 'No dry landing', say: 'Join your squad behind the sandbags. Take and hold all three objectives.' }] });
    }
    zones.push({ id: 'home', kind: 'home', name: home.name, sub: 'Home defence', x: home.cx, z: home.cz,
      say: 'Fly with two wingmen. Intercept the raiders before their gunships reach the town.',
      kinds: [air, { ...foot, ok: false, why: 'Air raid' }] });
    return { zones, caps, nat };
  }
  function adopt(survey) {
    const nat = hooks.nationOf(home);
    for (const { id, land, ...point } of survey.fronts) {
      const enemy = nationsOf(planet).find(n => n.id === id);
      if (!nat || !enemy) continue;
      cacheFront(planet, nat, enemy, point);
      dry.set(point.x + ',' + point.z + ',' + point.dir, land);
    }
  }
  return { planet, home, hooks, onLand, incoming, areas, adopt };
}
