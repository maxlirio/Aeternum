import { ARMS } from './gen/weapons.js';
import { isKnife } from './sim/performance.js';
import { Airlift, dropSite } from './sim/airlift.js';
import { Ropes } from './render/airlift.js';
import { fastRopePose } from './player/moves.js';
import { airbase, launchCraft, launchPosition, catapult } from './sim/airbase.js';
import { FlightDecks, boardRange, deckWalk } from './render/airbase.js';
import { roadDeck } from './world/road-deck.js';
import { pavementAt } from './gen/pavement.js';
import { solidIn } from './gen/formshape.js';
import { FieldTools, obscured, TOOLS } from './sim/field-tools.js';
import { ToolView } from './render/field-tools.js';
import { grapplePose } from './player/moves.js';
import { enclosedDeck, renderInside } from './render/deck-visibility.js';
import { lineCrew } from './gen/work-decks.js';
import { deskAction, manifest, transact } from './sim/deck-shift.js';
import { fitInterior } from './render/ship-interiors.js';
import { opticLimits } from './gen/weapon-options.js';
import { FireControl, links } from './sim/special-rounds.js';
import { RoundTrails } from './render/round-trails.js';
import { avoidSteps, metroFor, metroTrip } from './gen/metro.js';
import { TownLife } from './render/town-life.js';
import { streetLighting } from './render/street-lighting.js';
// ORBIS — boot and game loop. Wires the modules together; owns no game rules itself.
//   core/  seeds, noise, addresses       gen/   pure world generation
//   world/ persistent changes            sim/   time, scheduler, processes
//   render/ three.js views of gen data   player/ motion, camera, collision
import * as THREE from 'three';
import {surfaceImpact,attachDamage,clearDamage,leaveWound} from './render/impact-wear.js';
import {shopFloor} from './render/shop-floor.js';
import {wearArmour} from './game/service.js';
import { worldOptics } from './render/optics.js';
import { deepZ, deepSupported } from './render/deepz.js';
import { rocksNear, ledgesNear } from './gen/rocks.js';
import { seedHex, seedFromHex, makeSeed, hashStr } from './core/hash.js';
import { HOMEWORLD, Address } from './core/address.js';
import { setTownCulture } from './render/materials.js';
import { SkyIslesView } from './render/skyisles.js';
import { HarbourView } from './render/harbour.js';
import { FleetWar } from './sim/fleetwar.js';
import { marketOf, priceAt, holdSize, goodName, manifest as freightManifest } from './gen/trade.js';
import { orbitalNetwork, interests, streetInterest } from './gen/orbit.js';
import { Quays } from './render/quays.js';
import { portServices, distanceTo, routeTo, berth } from './game/port-call.js';
import { townSociety, nationsOf } from './gen/society.js';
import { piles, pileBoxes, pileTris } from './render/ruin.js';
import { impactAt, fractureOf, alreadyOpen, throughCut, looseSpan, oldScars } from './gen/fracture.js';
import { structureOf as partsOf, cellOf as partCell } from './gen/structure.js';
import { TownNav } from './sim/townnav.js';
import { PlanetWar, beamAt, burnAt, shipAt, shipPoint, ruinFloor, ruinKeep, FIRE as PW_FIRE, DONE as PW_DONE, GONE as PW_GONE, ARRIVE as PW_ARRIVE, AWAY as PW_AWAY, MODEL as PW_MODEL, LANCE as PW_LANCE, BEAM_R, HANG, VENTS, VENT_HP, VENT_R, GUNS as PW_GUNS } from './sim/planetwar.js';
import { Boarding, FUSE } from './sim/boarding.js';
import { BoardingView } from './render/boarding.js';
import { hulkPush, hulkDecks, restPose, bedsOf } from './gen/hulk.js';
import { gangsOf } from './gen/gangs.js';
import { FrontBattle, frontsOf, RANKS } from './sim/front.js';
import { landing } from './sim/landing.js';
import { Infantry } from './sim/infantry.js';
import { warmFieldKits } from './render/field-section.js';
import { FieldMotion } from './render/field-detail.js';
import { CombatClock, stepGround } from './sim/combat-clock.js';
import { BattlePlan } from './sim/battleplan.js';
import { InfantryView } from './render/infantry.js';
import { Armor } from './sim/armor.js';
import { ArmorView } from './render/armor.js';
import { FleetWarView } from './render/fleetwar.js';
import { noteExplored } from './world/gencache.js';
import { isCloudWorld, cloudOf } from './gen/skyisles.js';
import { cultureOf } from './gen/culture.js';
import { riverPort, routesNear } from './gen/ports.js';
import { CIVIC_VERSION } from './gen/society.js';
import { ECOLOGY_VERSION, hasEcology } from './gen/ecology.js';
import { riverAt } from './gen/rivers.js';
import { makePlanet } from './gen/planet.js';
import { getSettlement, settlementNear, townOfKey, address, regionOf } from './gen/settlement.js';
import { DUTY, berthAt, inPort, shipAt as greatShipAt, tendersAt, patrolsAt } from './gen/voyages.js';
import { TenderLoads } from './render/tenders.js';
import { openHoloMap } from './ui/holomap.js';
import { FtlTunnel, ftlFlash } from './render/ftl.js';
import { starChart, jumpOf, addressOf } from './gen/stars.js';
import { buildingPlan } from './gen/building.js';
import { newCharacter } from './gen/character.js';
import { MemorialView } from './render/memorials.js';
import { theatre } from './game/theatre.js';
import { deployment, report, holdPanel, reveal } from './ui/deployment.js';
import { wear } from './player/outfit.js';
import { deploySoldier, payService } from './game/deployment.js';
import { recordOf, tierOf, addDeed, AREAS, skyRenown, groundRenown, payOf, kitOf, buy as buyKit, fit as fitKit, fitted, itemsOf, SLOTS, CATALOGUE } from './game/service.js';
import { SkySortie, WAVES as SKY_WAVES } from './game/sky.js';
import { campaignOf, frontOf, pressure, gainOf, apply as warApply, wavesFor, strikeEvery, battleSay, battleNow, decide as battleDecide } from './game/campaign.js';
import { loadMixamo, infoOf as clipInfo } from './player/mixamo.js';
import { fate, hpCap, warStage, pressOf } from './sim/lineage.js';
import { occupation } from './gen/population.js';
import { livePopulation, refreshLife, townContext } from './world/town.js';
import { RiverFeed } from './world/riverfeed.js';
import { TownStreamer } from './render/towns.js';
import { RoadView } from './render/roads.js';
import { GlobeView } from './render/globe.js';
import { curveTheGround } from './render/curve.js';
import { globeOf, canon, geoAt, surfaceDistance } from './gen/globe.js';
import { registerLifeJobs, scheduleLife, LIFE_EVENTS } from './sim/processes/life.js';
import { Jostle } from './sim/jostle.js';
import {genderOf} from './gen/resident-style.js';
import { Residents } from './sim/residents.js';
import { CrowdView } from './render/crowd.js';
import { chooseDuel, playDuel, noticeDuel, returnToRoute, spectatorSpot } from './sim/encounters.js';
import { doorstep, nearestRoadPoint, buildingToWorld } from './gen/place.js';
import { WorldStore, GEN_VERSION } from './world/store.js';
import { IDBBackend } from './world/store-idb.js';
import { MemoryBackend } from './world/store-mem.js';
import { canOpen, doorState } from './world/doors.js';
import { GameClock, EPOCH, solarHour, within, dayNumber, formatHour } from './sim/clock.js';
import { Scheduler, TIER } from './sim/scheduler.js';
import { registerDoorJobs, openDoor, closeDoor, forceDoor } from './sim/processes/doors.js';
import { registerLawJobs, lodgeIncident, arrest, payFines, finesOwed, PAY_DAYS } from './sim/processes/law.js';
import { Pursuit } from './sim/pursuit.js';
import { holdingCell } from './gen/custody.js';
import { doorKey } from './world/doors.js';
import { registerWorkJobs, applyFor, leaveJob, attend, onShiftNow } from './sim/processes/work.js';
import { vacancies, openings, titleOf } from './gen/careers.js';
import { startingSkills } from './gen/character.js';
import { getPolity } from './gen/polity.js';
import { advanceBody, moveSpeedFactor } from './sim/processes/character.js';
import { catchUp } from './sim/offline.js';
import { whereAt, dayIndex, dayPlan } from './gen/schedule.js';
import { CapitalView } from './render/capital.js';
import { ThrustView } from './render/thrust.js';
import { fleetOf, fleetContact, bayShelter, HULLS, seatDecks, bayOf } from './gen/capital.js';
import { RINGS, ringFolk, folkAt, W as RING_W } from './gen/rings.js';
import { ringStructure, spinOf, wrapRing } from './world/rings.js';
import { ringPlots, plotReal, plotPeople, personAt, plotToRing, plotFrame } from './world/ringreal.js';
import { homeFolk, folkAt as homeAt } from './world/homefolk.js';
import { RingHouses } from './render/ringreal.js';
import { vesperStructure } from './world/vesper.js';
import { VesperStreets } from './render/vesperreal.js';
import { vesperCity } from './gen/vesper.js';
import { RingView, bendAt, plantGroup } from './render/rings.js';
import { plantSet } from './gen/flora.js';
import { TerrainStreamer, terrainTime, terrainWind, terrainFar } from './render/terrain.js';
import { SkySystem } from './render/sky.js';
import { buildSettlementMesh, poolMaterial } from './render/settlement-mesh.js';
import { DoorView } from './render/doors.js';
import { loadPropLibrary, PropView } from './render/props.js';
import { materials, occupancy, WINDOW_TYPES, loadSurfaces, loadGround } from './render/materials.js';
import { CollisionWorld } from './player/collision.js';
import { Controller } from './player/controller.js';
import { slidePose } from './player/moves.js';
import { FollowCamera } from './player/camera.js';
import { createPlaceholderAvatar } from './player/avatar.js';
import { loadAdventurer } from './player/adventurer.js';
import { worn, setDye, lookOf, hasLook } from './game/outfits.js';
import { ClimbContact } from './render/climb-contact.js';
import { SurfaceProbe } from './render/probe.js';
import { LedgeView } from './render/ledges.js';
import { ShipDamage } from './render/damage.js';
import { FlightHud } from './ui/flighthud.js';
import { CombatHud } from './ui/combathud.js';
import { Sound } from './render/sound.js';
import { WorldAudio } from './render/world-audio.js';
import { Voices } from './render/voices.js';
import { Motor, motorState } from './render/motor.js';
import { tremor } from './sim/tremor.js';
import { lines as streetLines, localNews, conversations } from './game/street-news.js';
import { opening, localTip, followUp } from './game/conversation.js';
import { poseContact } from './player/pose-contact.js';
import { laddersIn, ladderOf } from './gen/climb.js';
import { interiorPoints } from './gen/paths.js';
import { SPEEDER, typeOf } from './gen/vehicles.js';
import { vehiclesIn, park, buyVehicle, stealVehicle, isYours } from './world/vehicles.js';
import { BOATS } from './player/boat.js';
import { Moorings } from './world/boats.js';
import { WorkingWater } from './render/working-water.js';
import { BoatView } from './render/boats.js';
import { Ride } from './player/ride.js';
import { rideBike } from './player/bike.js';
import { steering } from './gen/hover.js';
import { DriverView } from './render/driver.js';
import { RoadReflections } from './render/road-reflections.js';
import { VehicleView } from './render/vehicles.js';
import { SHIP_PRICE, PRICES, tripOf, LAYOUTS } from './gen/ships.js';
import { shipsIn, onRun, holdRun, shipIsYours, rampDown, rampLocked, setRamp, structureOf, centreOf, frameOf, buyShip, stealShip, launch, land, forceRamp, shipKey } from './world/ships.js';
import { Flight, fromEuler } from './player/flight.js';
import { AirWar, raidAt, raidIndex, steerToward } from './sim/aircombat.js';
import { CombatView } from './render/combat.js';
import { heightCache } from './world/heightcache.js';
import { LightPool } from './render/lightpool.js';
import { ShipView, cockpitReadout, LIVERY } from './render/ships.js';
import { FieldSurvey } from './ui/field-survey.js';
import { HabitatView } from './render/habitat.js';
import { FloraView } from './render/flora.js';
import { RockView } from './render/rocks.js';
import { GroundMarks } from './render/prints.js';
import { vehicleContact } from './sim/vehicle-contact.js';
import { Crashes, SCUFF, toLocal, dirLocal } from './sim/crash.js';
import { felledOf, fellKey, floraNear } from './gen/flora.js';
import { FX } from './render/fx.js';
import { bridgeGroup } from './render/bridges.js';
import { WreckView } from './render/wrecks.js';
import { PAINTS_VEHICLE } from './render/props.js';
import { FaunaSim } from './sim/fauna.js';
import { FaunaView } from './render/fauna.js';
import { CityView } from './render/city.js';
import { rawHeight } from './gen/terrain.js';
import { surfaceHeight } from './gen/surface.js';
import { CityTrafficView } from './render/citytraffic.js';
import { CityInteriors } from './render/cityreal.js';
import { PipeView } from './render/pipes.js';
import { OutpostView } from './render/outposts.js';
import { buildingParts, setWindowGlow } from './render/housegen.js';
import { smallParts } from './render/smallgen.js';
import { SiteInteriors } from './render/sitereal.js';
import { RiverView } from './render/rivers.js';
import { sitesNear } from './gen/outposts.js';
import { stoneAt } from './gen/gallery.js';
import { localTones } from './gen/culture.js';
import { Goods } from './render/goods.js';
import { Mayhem } from './sim/mayhem.js';
import { cityWalkers } from './gen/citytraffic.js';
import { siteWalkers, villagerSays } from './gen/villagers.js';
import { signalAt, driverOf, purposeOf } from './gen/cityfleet.js';
import { townSignals, townLight, townRedAhead } from './gen/roadrules.js';
import { RoadRules } from './sim/roadrules.js';
import { getCity, cityPlace, blocksNear, liftsOf, CURB as CITY_CURB } from './gen/city.js';
import { GrassField } from './render/grass.js';
import { WeatherView } from './render/weather.js';
import { makeSea } from './render/water.js';
import { MilitaryRoads } from './sim/military-roads.js';
import { trafficNear, airTraffic, struckBy } from './gen/traffic.js';
import { WEAPONS, strike, isDown, healthOf } from './sim/processes/combat.js';
import { known, introduce, talked, workLine, homeLine, familyLine, smallTalk, directionsFrom } from './sim/processes/talk.js';
import { weatherAt } from './gen/weather.js';
import { UI, describeEvent } from './ui/ui.js';
import './ui/use-ui.js';
import { ITEMS, buyPrice, sellPrice } from './gen/items.js';
import { usablesOf, ownership, contents, take, put, buy, sell, consume, startWork, useState, RECIPES, water, thirst, WATER_DAYS,
  lightOn, toggleLight, reportTheft, registerUseJobs, carryLimit, shopOpen, inventoryOf, giveItem } from './sim/processes/use.js';

const params = new URLSearchParams(location.search);
const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ui = new UI();
// Existing disposable tours start at specific ports and rail platforms.
// Keep those links on the terrain that originally located their towns.
const visit = params.get('store') === 'mem' && params.get('auto') === 'new' && params.get('visit');
const newFrontier = ['metro', 'marina', 'river', 'shipping'].includes(visit) ? CIVIC_VERSION : ECOLOGY_VERSION;
// ?planet=N (and ?system=M): load another world of this universe instead of home: the developer's switch until there's a way to fly there.
// Each world keeps its own save slot, so nothing done on one is laid over another.
if (params.get('auto') === 'line' && !params.has('planet') && !params.has('seed')) params.set('planet', 7);      // (?auto=line: the first world of the default seed whose nation is at war on land)
const WORLD = params.has('planet') ? new Address([['galaxy', 0], ['sector', 0, 0, 0], ['system', +params.get('system') || 0], ['body', +params.get('planet') || 0]]) : HOMEWORLD;
const backend = params.get('store') === 'mem' ? new MemoryBackend() : new IDBBackend(params.get('slot') || (params.get('auto') === 'line' ? 'line' : WORLD === HOMEWORLD ? 'main' : `world-${params.get('system') || 0}-${params.get('planet')}`));
const store = new WorldStore(backend);
window.ORBIS = { store, ready: false };
let AREA = null;      // (where you're going: game/service.js AREAS; null, a life, as it's always been)
window.__started = true;      // (the code all loaded and linked: from here on, failures have their own handling)

boot().catch(e => { ui.insertion?.close(); console.error(e); ui.panel(`<h2>Something broke</h2><pre>${String(e.stack || e)}</pre><p>Your save is safe. <button onclick="location.reload()">Reload</button></p>`); document.title = 'ERROR ' + e.message; });

let initialDeployment = null;
let recent = null;
const fighterOf = tier => ['interceptor', 'interceptor', 'striker', 'striker', 'warden', 'warden'][tier.i];
function loadout(meta, inventory) {
  const tier = tierOf(meta.record?.renown || 0);
  const equipped = fitted(kitOf(meta, inventory));
  const gear = equipped.weapons.map(id => CATALOGUE[id]?.name || id);
  if (equipped.jetpack) gear.unshift(CATALOGUE.jetpack.name);
  return { gear: gear.join(' · ') || 'Unarmed', fighter: fighterOf(tier) };
}

async function openArmoury(plan) {
  const P = store.savedPlayer, hasSave = !!P, rec = hasSave ? recordOf(store.meta, P.name) : null, K = () => kitOf(hasSave ? store.meta : (boot.blank ??= {}), P?.inventory);
  const saveKit = async () => { if (!hasSave) return; store.dirty.meta = true; store.touchPlayer(); try { await store.flush(); } catch (e) { console.warn('saving the armoury', e); } };
  const door = ({ plan, onReady:reveal, hasSave, record: rec, tier: rec ? tierOf(rec.renown) : null, areas: AREAS, slots: SLOTS, itemsOf, kit: K, credits: () => P?.credits ?? 0,
    member: P ? { name: P.name, age: P.age, where: `${P.birthplaceName || ''}${P.planetName ? ', ' + P.planetName : ''}` } : null,
    buy: async (id,slot) => { const q = buyKit(K(), P, id,slot); if (q.ok) await saveKit(); return q; }, fit: async (slot, id) => { if (fitKit(K(), slot, id)) await saveKit(); },
    dye: async (look, zone, id) => { if (setDye(K(), look, zone, id)) await saveKit(); }, body: './assets/soldier.glb' });
  // the armoury (ui/armoury.js): the room you stand in, what you own on its rack, what there is as cards with a picture of each; the plain list if it can't be opened (?door=list asks for that)
  let r = null; if (params.get('door') !== 'list') try { r = await (await import('./ui/armoury.js')).armoury(door); } catch (e) { console.warn('armoury', e); document.querySelector('.arm')?.remove(); }
  if (!r || r.a === 'fallback') { reveal(); r = await ui.frontDoor(door); }
  ui.closePanel();
  return r;
}

function universeHex() {
  const fixed = params.get('seed') || (params.get('auto') === 'line' ? '00c0ffee00b0a7e5' : null);
  if (fixed) return seedHex(seedFromHex(fixed.padStart(16,'0').slice(0,16)));
  const words = crypto.getRandomValues(new Uint32Array(2));
  return seedHex(makeSeed(words[0], words[1]));
}

// Survey while browsing equipment. Choosing LIFE or backing out never enlists
// a soldier or writes a provisional campaign to the save.
function prepareBoard() {
  const hex = store.player ? store.meta.universe : universeHex();
  const seed = seedFromHex(hex), frontier = store.player ? store.meta.frontier || false : newFrontier;
  let worker, surveyed = false, board, result, pending;
  const stop = () => { worker?.terminate(); worker = null; };
  const ready = new Promise(resolve => {
    const finish = data => {
      stop(); result = data; surveyed = true;
      if (result && board) board.adopt(result);
      resolve();
    };
    try {
      worker = new Worker(new URL('./game/survey-worker.js',import.meta.url),{type:'module'});
      worker.onmessage = e => finish(e.data);
      worker.onerror = e => { console.warn('Using local survey', e.message); finish(null); };
      worker.postMessage({ seed, frontier, parts:WORLD.parts, field:params.has('fieldwar'), town:params.get('fronttown') });
    } catch { finish(null); }
  });
  async function plan() {
    if (!board) {
      const planet = makePlanet(seed,WORLD);
      planet.frontier = frontier;
      setTownCulture(cultureOf(planet).key);
      board = theatre(planet, getSettlement(planet,0,0), params);
      if (result) board.adopt(result);
      const now = store.player ? store.meta.gameTime + Math.max(0, Date.now()-store.meta.realTime)/1000 : EPOCH;
      const campaign = structuredClone(store.meta?.campaign?.[String(planet.seed)] || { fronts:{} });
      const events = [];
      const incoming = [...store.deltas.keys()].filter(key=>key.startsWith('hulk/')).length >= 6
        ? null : board.incoming(now,q=>store.getDelta('razed/'+q.key));
      const list = surveying => board.areas(campaign, now, incoming, null, (enemy,r)=>events.push([enemy,r]),surveying);
      const initial = list(!surveyed);
      const complete = surveyed ? Promise.resolve(initial) : ready.then(()=>list(false));
      pending = { initial, complete, events, campaign, incoming };
      complete.then(value=>{ pending.initial=value; });
    }
    if (!pending.initial.nat) { alert('No active deployments on this world.'); return null; }
    return deployment({ planet:board.planet, home:board.home, nation:pending.initial.nat.name,
      initial:pending.initial.zones, update:surveyed ? null : pending.complete.then(q=>q.zones),
      kit:loadout(store.meta || boot.blank, store.player?.inventory), backLabel:'Armoury' });
  }
  return { hex, plan, stop, get board(){return board;}, get pending(){return pending;} };
}

async function boot() {
  const has = await store.open();
  let choice = params.get('auto') || null;
  if (params.has('restartLife')) {
    choice = 'new';
    params.delete('restartLife');
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
  }
  if (params.has('resumeLife')) {
    choice = 'continue';
    params.delete('resumeLife');
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
  }
  if (!choice) {      // the front door (game/service.js): who you are, your armoury and what you're fitted out with, where you go next
    const index = prepareBoard();
    const r = await openArmoury(index.plan);
    if (r.pick) {
      initialDeployment = { board:index.board, pending:index.pending, hex:index.hex, pick:r.pick };
      ui.insertion = r.pick;
    } else index.stop();
    if (r.a === 'area') { AREA = r.area; choice = store.player ? 'continue' : 'new'; } else choice = r.a;
  }
  if (choice === 'restore') return restoreFlow();
  if (choice !== 'new' && has && !store.player && store.meta?.heir) return start({ fresh: true });      // (a save from when a death was the end, left at one: someone new, in the same universe)
  if (choice === 'arrive') { const H = ftlHandoff(); if (H && (!has || !store.player)) { store.create(H.universe, EPOCH, Date.now()); store.meta.frontier = H.frontier || false; store.meta.nextCharacter = 1; return start({ fresh: true }); } return start(null); }     // (out of FTL: a world you've been to, or a new one in the same universe)
  if (choice === 'line') return start(newUniverse());      // (?auto=line: a new soldier, straight onto the line on foot, in a slot of its own)
  if (choice === 'new' || !has || !store.player) return start(newUniverse());
  return start(null);
}

// what an FTL jump carries across (ui/holomap.js, main.js ftlJump): who you are, what you have, the ship you're flying
// the FTL handoff from the world you left: in this tab's session storage, else local storage, else (both full: the origin's local storage is
// shared with every other site on it) carried in the URL itself
function ftlStash(H) { const j = JSON.stringify(H); for (const S of ['sessionStorage', 'localStorage']) { try { window[S].setItem('orbis-ftl', j); return ''; } catch { } } return '#ftl=' + encodeURIComponent(j); }
function ftlHandoff() {
  const ok = H => H && Date.now() - H.at < 20 * 60000 ? H : null, m = location.hash.match(/^#ftl=(.*)$/);
  if (m) { try { return ok(JSON.parse(decodeURIComponent(m[1]))); } catch { } }
  for (const S of ['sessionStorage', 'localStorage']) { try { const H = ok(JSON.parse(window[S].getItem('orbis-ftl') || 'null')); if (H) return H; } catch { } }
  return null;
}
function ftlClear() { for (const S of ['sessionStorage', 'localStorage']) { try { window[S].removeItem('orbis-ftl'); } catch { } } if (location.hash.startsWith('#ftl=')) history.replaceState(null, '', location.pathname + location.search); }
function newUniverse() {
  const hex = initialDeployment?.hex || universeHex();
  store.create(hex, EPOCH, Date.now());
  if (boot.blank?.kit) store.meta.kit = structuredClone(boot.blank.kit);
  store.meta.frontier = newFrontier;
  store.meta.nextCharacter = 1;
  return { fresh: true };
}

async function start(fresh) {
  // out of FTL: the tunnel goes on round your ship while this world is built, and it's left only when the ground under you is there
  const arriving = params.get('auto') === 'arrive' && !!ftlHandoff(); let ftl = null, ftlOut = null, ftlPumpOff = false; if (arriving) ui.hush = true;
  ui.loading('Generating the world…', 0);
  // ---- renderer (first: coming out of FTL, the tunnel's drawn with it from the start), and the built models, loading while the world's worked out
  const deepOK = !params.has('slowz') && !params.has('nologz') && deepSupported();
  const renderer = new THREE.WebGLRenderer({ antialias: !params.has('noaa') && (!deepOK || params.has('zscreen')), logarithmicDepthBuffer: !params.has('nologz'), powerPreference: 'high-performance' });
  // The lens pass already draws the scene into its own floating-point depth
  // target. Multisampling its final full-screen rectangle only duplicates memory.
  const lens = !params.has('nofinish') && renderer.extensions.has('EXT_color_buffer_float');
  if (deepOK) deepZ(renderer, !lens && !params.has('noaa'), lens || params.has('zscreen'));
  // Bound framebuffer allocations even before adaptive resolution gets a frame
  // sample, and resize the canvas and render targets in one step on Retina screens.
  const pixelLimit = () => Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / Math.max(1, innerWidth * innerHeight)));
  let resolution = Math.min(pixelLimit(), devicePixelRatio > 1.4 && !params.has('auto') ? 1.5 : 2);
  const fitScreen = () => {
    resolution = Math.min(resolution, pixelLimit());
    renderer.setDrawingBufferSize(innerWidth, innerHeight, resolution);
    renderer.domElement.style.width = innerWidth + 'px';
    renderer.domElement.style.height = innerHeight + 'px';
  };
  fitScreen();
  renderer.lazyPrograms = params.has('lazyshaders');      // (vendor/three: leaves a thing out while the driver's still building its shader, not stopping for it. Off: it left things unlit once they did appear)
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.prepend(renderer.domElement);
  const libP = params.has('boxprops') ? Promise.resolve(null) : loadPropLibrary(undefined, renderer.capabilities.getMaxAnisotropy()).catch(e => { console.warn('prop library', e); return null; });
  // coming out of FTL: the tunnel from the first frame, your ship in it as soon as its model's loaded
  let ftlPic = null;      // (your ship as it was a moment ago, a picture of it over the tunnel until its model's loaded: render/ftl.js snapshot)
  const ftlShipIn = (view, H) => { if (!H?.ship) return; ftl.ship(view, H.ship.model, H.ship.colour); if (ftl.shipG.children.length) { ftlPic?.remove(); ftlPic = null; } };
  if (arriving) { const H = ftlHandoff(); ftl = new FtlTunnel(renderer); ftl.speed = 1; ftl.render(0.016);
    try { const P = JSON.parse(sessionStorage.getItem('orbis-ftl-pic') || 'null'); sessionStorage.removeItem('orbis-ftl-pic'); if (P?.ship && P.rect) { ftlPic = document.createElement('img'); ftlPic.src = P.ship; ftlPic.style.cssText = `position:fixed;left:${P.rect[0] * 100}%;top:${P.rect[1] * 100}%;width:${P.rect[2] * 100}%;height:${P.rect[3] * 100}%;z-index:3;pointer-events:none`; document.body.append(ftlPic); } } catch { }
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('ftl-still')?.remove()));
    libP.then(lib => { if (ftl && lib && !ftl.shipG.children.length) ftlShipIn(new ShipView(lib), H); });
    let lp = performance.now(); const pump = now => { if (ftlPumpOff || !ftl) return; ftl.render(Math.min(0.05, (now - lp) / 1000)); lp = now; requestAnimationFrame(pump); }; requestAnimationFrame(pump); }     // (while the world's being built: the frame loop takes over when it starts)
  const U = seedFromHex(store.meta.universe);
  const planet = initialDeployment?.board.planet || makePlanet(U, WORLD);
  planet.frontier = store.meta.frontier || false;
  setTownCulture(cultureOf(planet).key);      // (this world's people face their towns their own way)
  // s, pop, polity, ctx and the like below are the town you're in. homeS and homeCtx stay where you started.
  let s = initialDeployment?.board.home || getSettlement(planet, 0, 0); const homeS = s;
  const board = initialDeployment?.board || theatre(planet, homeS, params);
  const { onLand } = board;
  const sched = new Scheduler(store); registerDoorJobs(sched); registerLawJobs(sched); registerWorkJobs(sched); registerLifeJobs(sched); registerUseJobs(sched);
  ui.loading('Counting the townsfolk…', 0.01); await tick();
  // the town as it stands now: generated residents with their lives since laid over them
  let pop = livePopulation(planet, s, store, store.meta.gameTime), polity = getPolity(planet, s);
  const homeCtx = { store, sched, planet, s, pop, polity }; let ctx = homeCtx;
  sched.ctxFor = (town, c) => townContext(homeCtx, town) === homeCtx ? c : { ...townContext(homeCtx, town), offline: c.offline };
  ctx.doorstepOf = bKey => { const q = townOfKey(planet, bKey) || homeS, b = q.buildings.find(x => x.key === bKey); return doorstep(q, b, buildingPlan(planet, q, b)).pos; };
  { const pl = store.player; // saves from before careers / fines existed
    if (pl) { pl.inventory ??= []; pl.wounds = 0; recordOf(store.meta, pl.name); kitOf(store.meta, pl.inventory);      // (no wound is carried any more; what you carry that's a weapon is yours: game/service.js)
      pl.hunger ??= 0.25; pl.skills ??= startingSkills(U, pl.serial || 1, pl.age); pl.applications ??= []; pl.career ??= []; pl.job ??= null; pl.fines ??= []; pl.warrant ??= null; pl.custody ??= null; } }

  if (store.player) scheduleLife(store, planet, s, store.meta.gameTime);   // saves from before residents' lives moved on
  if (fresh) {
    const serial = store.meta.nextCharacter++, t0 = store.meta.heir ? store.meta.gameTime : EPOCH;
    ui.loading('Finding where you begin…', 0.02); await tick();
    const p = newCharacter(U, planet, s, pop, serial, t0, {});
    p.startSkills = { ...p.skills };
    const home = s.buildings.find(b => b.key === p.home);
    const ds = doorstep(s, home, buildingPlan(planet, s, home));
    p.pos = ds.pos; p.facing = ds.facing;
    p.inventory = p.inventory?.length ? p.inventory : []; p.hunger = 0.25; giveItem(p, 'ration', 2); giveItem(p, 'water', 1);
    store.setPlayer(p); store.meta.heir = null; store.dirty.meta = true; recordOf(store.meta, p.name); kitOf(store.meta);
    refreshLife(pop, store, t0); scheduleLife(store, planet, s, t0);
    store.log({ t: t0, type: 'life_began', name: p.name, place: s.name, character: p.id });
    await store.flush();
  } else {
    // offline catch-up: compute everything that happened since the last save
    const tFrom = store.meta.gameTime, tTo = tFrom + Math.max(0, (Date.now() - store.meta.realTime) / 1000);
    const home = s.buildings.find(b => b.key === store.player.home);
    ctx.homeDoorstep = doorstep(s, home, buildingPlan(planet, s, home)).pos;
    ctx.nearestRoadPoint = (x, z) => nearestRoadPoint(s, x, z);
    catchUp(ctx, tFrom, tTo, store.player.activity || 'idle');
    store.meta.gameTime = tTo; store.meta.realTime = Date.now();
    await store.flush();
  }
  const clock = new GameClock(store.meta.gameTime, Date.now());
  const startInWar = ['war', 'sky', 'ground'].includes(AREA) || params.get('auto') === 'line';
  function enlist() {
    const soldier = deploySoldier(store, U, planet, homeS, homeCtx.pop, clock.now());
    const house = homeS.buildings.find(b => b.key === soldier.home);
    const start = doorstep(homeS, house, buildingPlan(planet, homeS, house));
    soldier.pos = start.pos.slice();
    soldier.facing = start.facing;
    return soldier;
  }
  if (startInWar) enlist();
  if (params.has('hour')) { // screenshot/dev hook: jump to a local hour (counted as real elapsed time)
    const want = Number(params.get('hour')), cur = solarHour(planet, clock.now());
    clock.advance(((want - cur + 24) % 24) / 24 * planet.dayLength);
  }

  // ---- renderer & scene
  const scene = new THREE.Scene();
  // Keep all one-shot environment captures synchronous. During play the
  // driver can finish new surface shaders between frames.
  if(!params.has('syncshaders') && renderer.extensions.has('KHR_parallel_shader_compile'))
    renderer.streamingScene=scene;
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 60000);
  addEventListener('resize', () => { fitScreen(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  const root = new THREE.Group(); scene.add(root);   // world content; offset = floating origin
  const origin = [0, 0, 0];
  const toRender = (x, y, z) => [x - origin[0], y - origin[1], z - origin[2]];
  curveTheGround(globeOf(planet).R);
  await loadSurfaces(renderer.capabilities.getMaxAnisotropy()); await loadGround().catch(e => console.warn("ground pictures unavailable: the plain ground stands in", e));
  materials();
  ui.loading('Weathering the surface…', 0.05);
  await tick();

  const sky = new SkySystem(renderer, scene, planet);
  const lightStreet = streetLighting(scene);
  const finish = worldOptics(renderer, lens);
  const weatherView = new WeatherView(scene, planet);
  const terrain = new TerrainStreamer(planet, root);
  // furniture from the built asset library; the box furniture remains the fallback if it can't load
  const propLib = await libP;
  let propView = propLib ? new PropView(propLib) : null;
  const driver = new DriverView();
  const roadReflections=new RoadReflections(), probePos=new THREE.Vector3();
  const vehView = new VehicleView(propLib); scene.add(vehView.group); vehView.cam = camera;
  const shipView = new ShipView(propLib); scene.add(shipView.group);
  const shipDamage = new ShipDamage(shipView); shipView.damage = shipDamage; const hud = new FlightHud(), chud = new CombatHud(), sound = new Sound();
  const voices = new Voices(sound);
  let motor;
  function streetTopic(t) {
    const nation = townSociety(planet,s)?.nation;
    return localNews(store,s,t,planet.dayLength,raid,nation && frontsOf(planet,nation).length,weatherAt(planet,t,ctrl.pos).wind);
  }
  if (arriving && ftl && !ftl.shipG.children.length) { const H = ftlHandoff(); if (H) ftlShipIn(shipView, H); }      // (your ship in the tunnel, if it isn't yet)
  const tenderLoads = new TenderLoads(root);
  const capitalView = new CapitalView(scene, propLib); setTimeout(() => capitalView.load(), 2500);
  const flora = new FloraView(propLib, planet, renderer); root.add(flora.group);      // (world coordinates, under the floating origin)
  const ringView = new RingView(scene, propLib, planet, flora);
  const habitat = hasEcology(planet) ? new HabitatView(planet,flora,terrain) : null;
  if (habitat) root.add(habitat.group);
  const survey = habitat && new FieldSurvey(ui.hud,planet);
  const grass = new GrassField(planet); root.add(grass.group);
  // New saves record impact centres and extents. Retain the readers for
  // numbered sections (g/gf) and older flattened shells (d).
  const hpOf = b => 130 + b.w * b.d * 0.8, fallen = st => st === 'down' || st === 'flat', bPanes = b => store.getDelta('hit/' + b.key)?.w || null;
  const bState = b => { const D = store.getDelta('hit/' + b.key); if (!D) return null; if (D.flat) return 'flat'; if (D.scars?.length) return 'shot'; if (D.gf >= 0.55) return 'down'; if (D.g?.length) return 'shot';
    return !(D.d > 0) ? null : D.d >= hpOf(b) ? 'flat' : 'shot'; };      // (the last: a save from before buildings had parts)
  const planOf = b => { let q; try { q = world.townOf(b); } catch { q = s; } return buildingPlan(planet,q,b); }, goneMemo = new Map();
  const bGone = b => { const g = store.getDelta('hit/' + b.key)?.g; if (!g?.length) return null; let M = goneMemo.get(b.key); if (!M || M.g !== g) goneMemo.set(b.key, M = { g, set: new Set(g) }); return M.set; };
  const emptyParts = new Set(), settling = new Map();
  const bHoles = b => {
    const st = bState(b);
    if (!st) return null;
    const D = store.getDelta('hit/'+b.key), flat = st==='flat';
    if (!flat && D.scars?.length) {
      const plan = planOf(b);
      return {S:plan, gone:[], set:emptyParts, flat:false, fracture:fractureOf(plan,D.scars,!!settling.get(b.key)?.early)};
    }
    if (!flat && !D.g?.length) return null;
    return {S:partsOf(b,planOf(b)), gone:D.g||[], set:bGone(b)||emptyParts, flat};
  };
  let town = await buildSettlementMesh(planet, s, f => ui.loading(`Building ${s.name}…`, 0.1 + 0.6 * f), propView, { ruin: bState, panes: bPanes, holes: bHoles });
  root.add(town.group);
  const cityView = new CityView(planet, propLib); root.add(cityView.group);   // the megacity on the horizon (gen/city.js)
  const cityTraffic = new CityTrafficView(planet, cityView.city, propLib); scene.add(cityTraffic.group); root.add(cityTraffic.points); cityTraffic.vehicles.cam = camera;
  propLib?.setLocal(localTones(planet));
  let trespassAt = null;
  const rivers = new RiverView(planet); root.add(rivers.group); ringView.waterBase = rivers.mat; capitalView.waterBase = rivers.mat;
  const rocks = new RockView(planet); root.add(rocks.group);
  const prints = new GroundMarks(planet); root.add(prints.group);
  const faunaView = new FaunaView(planet); root.add(faunaView.group);
  let fauna = null;      // (made once the clock and the store exist)
  let siteRooms = null;        // and walk-in country buildings
  let cityRooms = null;        // walk-in city buildings (made once the collision world exists)
  const pipes = new PipeView(); root.add(pipes.group);
  root.add(bridgeGroup(planet, s));
  const harbour = isCloudWorld(planet) ? null : new HarbourView(planet, k => cityView.kit(k), propLib); if (harbour) root.add(harbour.group);      // (towns out over the water, their piles and jetties; fishing boats working from every harbour)
  const outposts = new OutpostView(planet, propLib, k => k.startsWith('gb_') ? (propLib ? buildingParts(planet, k, propLib.wornSurface) : null) : k.startsWith('sm_') ? (propLib ? smallParts(planet, k, propLib.wornSurface) : null) : cityView.kit(k)); root.add(outposts.group);
  let goods = null;
  let roadRules = null, roadLimit = null;
  let mayhem = null;           // what you can do to the city, and what it does back (made with the collision world)
  let doorView = new DoorView(s, town.doors);
  town.group.add(doorView.mesh);
  let doorIndex = new Map(town.doors.map((d, i) => [d.b.key + '#' + d.door.id, i]));
  const towns = new TownStreamer(planet, root, propLib, homeS), riverFeed = new RiverFeed(planet, { onExplore: (ci, cj) => { if (noteExplored(store.player, ci, cj)) store.touchPlayer(); } }),      // (where you've been goes in the save; what was worked out there in world/gencache.js)
    roadView = new RoadView(planet, root), globeView = new GlobeView(planet, scene); globeView.fromCache(riverFeed?.cache); terrain.useCache(riverFeed?.cache);
  // what a climber's hands feel for (render/probe.js): the walls of the towns, sites and rooms near you
  // what a body's limbs stop against when a take throws it about (player/contact.js): the ground under it (floors, decks, roofs), and what's built
  const bodyContact = { floor: (x, y, z) => { const W = fromRender(x, y, z); return world.groundAt(W[0], W[2], W[1]).h - origin[1]; }, solid: (x, y, z) => { const W = fromRender(x, y, z); return world.solidAt(W[0], W[1], W[2], 0.02, false); } };
  const probe = new SurfaceProbe(() => [shipView.group,capitalView.group,cityView.group,town.group, ...[...towns.full.values()].map(T => T.town?.group), outposts.group, siteRooms?.group, cityRooms?.group, ledgeView?.group, vesperStreets?.group]);
  // The lift pools belong to the road, independent of the chassis roll.
  vehView.wash.surface=cityTraffic.vehicles.wash.surface=(x,y,z)=>{
    const deck=roadDeck(planet,x+origin[0],z+origin[2],y+origin[1],.8,.8);
    if(deck)deck.h-=origin[1];
    return deck;
  };
  const fromRender = (x, y, z) => [x + origin[0], y + origin[1], z + origin[2]];
  const ledgeView = new LedgeView(); root.add(ledgeView.group);
  // you: the ADVENTURER body once it has loaded (the placeholder until then, or for good with ?body=placeholder)
  // what you have on (game/outfits.js): the look you've fitted and its dyes; ?look=<id>&dyes=zone:hex,… puts one on for a test
  let LOOK = (() => { const q = params.get('look'); if (q && hasLook(q)) return { ...worn({ owned: { ['outfit_' + q]: 1 }, loadout: { outfit: 'outfit_' + q } }), dyes: Object.fromEntries((params.get('dyes') || '').split(',').filter(Boolean).map(s => { const [k, v] = s.split(':'); return [k, '#' + v]; })) };
    try { return worn(kitOf(store.meta, store.player?.inventory)); } catch (e) { console.warn('outfit', e); return worn(null); } })();
  const bodyReady = params.get('body') === 'placeholder' ? null : loadAdventurer(params.get('body') === 'bare' ? './assets/adventurer.glb' : './assets/soldier.glb', params.get('body') === 'bare' ? null : LOOK).then(A => { const old = avatar; A.planet = planet; A.lib = propLib; A.setWorld(probe, fromRender); A.setContact?.({ ...bodyContact, walker: true, floor(x,y,z) {
    const W = fromRender(x,y,z);
    return world.walkGround(W[0],W[2],W[1]).h - origin[1];
  }}); A.object.position.copy(old.object.position); A.object.quaternion.copy(old.object.quaternion); A.object.visible = old.object.visible; scene.remove(old.object); scene.add(A.object); avatar = A; const K=kitOf(store.meta);for(const mark of K.condition?.[K.loadout.armour]?.marks||[])if(mark.outfit===K.loadout.outfit)attachDamage(A.object,mark); window.__body = 'adventurer'; }).catch(e => console.warn('body', e));
  let inSpace = false, geoAtX = 0, geoAtZ = 0;
  const world = new CollisionWorld(planet, s, (b, id) => { const q = world.townOf(b), T = q === homeS ? homeTown : towns.full.get(q.key); return !!T?.doorView && T.doorView.isPassable(T.doorIndex.get(b.key + '#' + id)); });   // (a town not built yet keeps its doors shut)
  world.terrainFloor = (x,z) => terrain.floorAt(x,z);
  const b2w = (b, ...at) => buildingToWorld(world.townOf(b), b, ...at);
  const sea = makeSea(planet); scene.add(sea);
  // a world with no ground (gen/skyisles.js): no land to stream, no sea; its decks and the cloud sea below instead
  const cloudW = isCloudWorld(planet), altRef = cloudW ? cloudOf(planet).deck : planet.seaLevel;
  const arrivalAt = () => { const a = 1.1; return [homeS.cx + Math.sin(a) * 70000, altRef + 95000, homeS.cz + Math.cos(a) * 70000]; };     // (out of FTL: in space, 95 km up and 70 km out from the first town, the world ahead and below)
  const skyIsles = cloudW ? new SkyIslesView(planet, propLib) : null; if (skyIsles) root.add(skyIsles.group);
  if (cloudW) sea.visible = false;
  // where someone told you to go: a tall pale beam you can see over the rooftops
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 120, 12, 1, true).translate(0, 60, 0), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.visible = false; scene.add(beam);          // (not 'water': that's the plant-watering action)

  let player = store.player;
  player.credits ??= 500; player.record ??= [];        // saves from before money existed
  world.climbContact=new ClimbContact(probe,toRender,fromRender);
  // Load the actual overlook from the first frame. Moving the player after
  // streaming would leave only the distant landscape beneath their feet.
  let overlookPitch;
  if (visit && store.meta.universe === '00c0ffee00b0a7e5') {
    const overlooks = [
      ['caldera', 'Tholalv Minor', -2828, 838, 2.410, .29],
      ['mesa', 'Kaegadrorv', 280, -1646, -2.613, .26],
      ['fjord', 'Keensyar', -2466, 7620, -2.768, .25],
      ['gap', 'Torjals II', -4004, -3419, 1.178, .16],
      ['dry', 'Sheiobriark Prime', -4388, 4290, 1.767, .16],
      ['fen', 'Sheiobriark Prime', 3846, 787, 1.178, .14],
      ['grass', 'Tholalv Minor', -3982, 1552, 1.571, .14],
      ['ice', 'Keensyar', -4374, -2127, 1.571, .16],
      ['pioneer', 'Jujipael', 4593, 3273, 0, .16],
      ['fungi', 'Krariaenn III', 437, 134, 5.89, .16],
    ];
    const point = overlooks.find(([id, name]) => visit === id && name === planet.name);
    if (point) {
      const [, , x, z, yaw, pitch] = point;
      player.pos = [x, surfaceHeight(planet, x, z) + .08, z];
      player.facing = yaw;
      overlookPitch = pitch;
    }
  }
  const ctrl = new Controller(world, player.pos);
  ctrl.facing = player.facing || 0;
  let avatar = createPlaceholderAvatar();
  avatar.lib = propLib; scene.add(avatar.object);
  const cam = new FollowCamera(camera, world, renderer.domElement);
  cam.yaw = ctrl.facing;
  if (overlookPitch != null) cam.pitch = overlookPitch;
  const roomLight = new THREE.PointLight(0xffe2c0, 0, 14, 1.6); scene.add(roomLight);
  const headLamp = new THREE.PointLight(0xfff0d8, 0, 9, 1.4); scene.add(headLamp);
  // The lamp on your helmet: it comes on by itself as the light goes, and shines where you look. A real lamp on the brow (housing, lens, its
  // mount), put on the head joint of whatever body you have; the light itself is a spot from it.
  const helm = { light: new THREE.SpotLight(0xeaf2ff, 0, 60, 1.02, 1, 1.25), k: 0, body: null, lamp: null, lens: null, head: null };
  helm.light.castShadow = false; scene.add(helm.light, helm.light.target);
  function helmLamp(dt, dark) {
    if (helm.body !== avatar.object) {      // (a new body: its head, and the lamp on it)
      helm.body = avatar.object; helm.head = null; helm.lamp?.removeFromParent(); helm.lamp = null;
      avatar.object.traverse(o => { if (!helm.head && o.isBone && /^head$/i.test(o.name)) helm.head = o; });
      if (helm.head) { avatar.object.updateWorldMatrix(true, true);
        const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.6, roughness: 0.45 }), lensM = new THREE.MeshStandardMaterial({ color: 0xdfe8f2, emissive: 0xeaf2ff, emissiveIntensity: 0, roughness: 0.2 });
        const house = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.025, 0.036, 14).rotateX(Math.PI / 2), dark), lens = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.004, 14).rotateX(Math.PI / 2), lensM), mount = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.03), dark), cell = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.02, 0.016), dark);
        lens.position.z = 0.019; mount.position.set(0, -0.022, -0.008); cell.position.set(0, 0.004, -0.026); g.add(house, lens, mount, cell); for (const m of g.children) m.castShadow = true;
        const bq = avatar.object.getWorldQuaternion(new THREE.Quaternion()), hq = helm.head.getWorldQuaternion(new THREE.Quaternion()), hp = helm.head.getWorldPosition(new THREE.Vector3());
        const at = hp.clone().add(new THREE.Vector3(0, 0.218, 0.112).applyQuaternion(bq)); g.position.copy(helm.head.worldToLocal(at)); g.quaternion.copy(hq.invert().multiply(bq)); g.scale.setScalar(1 / (helm.head.getWorldScale(new THREE.Vector3()).x || 1));
        helm.head.add(g); helm.lamp = g; helm.lens = lensM; g.visible = LOOK.lamp !== false; }      // (the lamp's housing sits on a sealed helm; on any other head there's only its light)
    }
    const on = dark > 0.5 && avatar.object.visible && !(flight && cockpitView) && ctrl.mode !== 'pilot';
    helm.k += ((on ? 1 : 0) - helm.k) * Math.min(1, dt * 5); const k = helm.k < 0.01 ? 0 : helm.k;
    helm.light.intensity = 42 * k * THREE.MathUtils.smoothstep(dark, 0.5, 0.85); if (helm.lens) helm.lens.emissiveIntensity = 6 * k; if (!k) return;
    const P = helm.lamp ? helm.lamp.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(...toRender(ctrl.pos[0], ctrl.pos[1] + 1.7, ctrl.pos[2])), cd = camera.getWorldDirection(new THREE.Vector3()), bf = new THREE.Vector3(0, 0, 1).applyQuaternion(avatar.object.getWorldQuaternion(new THREE.Quaternion()));
    // (the way your head's turned: the way you look when that's ahead of you, the way you face when the view's swung round to look back at you)
    const d = cd.dot(bf) > 0.15 ? cd : bf.setY(Math.max(-0.5, Math.min(0.3, cd.y))).normalize();
    helm.light.position.copy(P).addScaledVector(d, 0.06); helm.light.target.position.copy(P).addScaledVector(d, 30).setY(P.y + d.y * 30 - 4);      // (dipped a little: the ground in front of you is what you need to see) helm.light.target.updateMatrixWorld();
  }
  const lightPool = new LightPool(scene, 3); let lightTick = 0;      // (render/lightpool.js: three real point lights, shared out each frame among everything that asks for one)
  // ---- residents
  ui.loading('Waking the town…', 0.68); await tick();
  let residents = new Residents(pop); const jostle = new Jostle();
  residents.refresh(clock.now(), ctrl.pos, null);
  avatar.planet = planet;
  const crowd = new CrowdView(scene);
  if (initialDeployment?.pick.kind === 'foot' || params.get('auto') === 'line') {
    // Start these during the existing terrain stream instead of blocking
    // the first movement key or waiting until the player sees a citizen.
    if (navigator.userActivation?.hasBeenActive) sound.wake();
    warmFieldKits(renderer);
    bodyReady?.then(() => crowd.cast.prepare(avatar.streetClips));
  }
  crowd.cast.terrain = bodyContact;
  const relation = id => player.family.parents.includes(id) ? 'your parent' : player.family.siblings.includes(id) ? 'your sibling' : null;
  let agents = [];
  // ---- arrest in person: a warrant served while you're here sends an officer for you
  let pursuit = null;
  const isOfficer = p => !!(p?.job && pop.jobById.get(p.job).security);
  const startPursuit = (officer, why) => {
    if (pursuit || player.custody || !officer || isDown(store, officer.id, clock.now()) || bodies.some(b => b.id === officer.id) || officer.gone) return;   // (not someone you've just put on the ground)
    pursuit = new Pursuit(pop, officer, clock.now(), why);
    ui.toast(`<b>${officer.name}</b> of ${polity.securityName} is coming to arrest you — ${why}. `, 'bad', 10000);
  };
  const nearestOfficerOnDuty = t => {
    let best = null, bd = Infinity;
    for (const p of pop.people) {
      if (!isOfficer(p) || isDown(store, p.id, t)) continue;
      const w = whereAt(pop, p, t);
      if (!['on duty', 'on patrol'].includes(w.activity)) continue;
      const d = Math.hypot(w.pos[0] - ctrl.pos[0], w.pos[2] - ctrl.pos[2]);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  };
  homeCtx.onServe = function (t) { if (this.s === s) startPursuit(nearestOfficerOnDuty(t), player.warrant?.reason || 'a warrant'); };     // (the law where the warrant was issued: it can only send someone if you're there)

  // WAR streams at the insertion point below, never at a spare recruit's house.
  const direct = !!initialDeployment || params.get('auto') === 'line';
  if (!direct) for (let i = 0; terrain.pending || i === 0; i++) {
    if (!cloudW) { if (arriving) { const A = arrivalAt(); terrain.update(A[0], A[2], 40, A[1] - altRef); } else terrain.update(player.pos[0], player.pos[2], 40); }
    ui.loading('Streaming terrain…', 0.7 + 0.3 * Math.min(1, i / 40));
    await tick();
    if (i > 400) break;
  }
  if (!direct && !params.has('syncterrain')) terrain.useWorkers();     // (from here the ground is built off the frame: flying fast, it keeps up without stalling)

  // ---- processes
  const near = () => { // NEAR tier, 1 Hz
    const t = clock.now();
    doorView.refresh(store, planet, t);
    const day = sky.state.day ?? 1, h = solarHour(planet, t), dark = 1 - day;
    const occ = { hab: h >= 17 || h < 0.5 ? 0.6 : h < 6 ? 0.08 : 0.25, house: h >= 17 || h < 0.5 ? 0.55 : h < 6 ? 0.06 : 0.2,
      office: within([8, 18], h) ? 0.85 : 0.06, store: within([7, 21], h) ? 0.95 : 0.1, workshop: within([6, 16], h) ? 0.7 : 0.05, hangar: 0.3 };
    WINDOW_TYPES.forEach((k, i) => { occupancy.value[i] = occ[k] * Math.min(1, dark * 1.15); });
    materials().lamp.emissiveIntensity = dark * 6;
    poolMaterial().opacity = Math.min(1, dark * 1.3) * 0.076;
  };
  sched.add(TIER.NEAR, { update: near });
  // tell the player when the world does something to them
  let seenEvents = store.events.length;
  sched.add(TIER.NEAR, { update: () => {
    for (const e of store.events.slice(seenEvents)) {
      if (e.type === 'fined' && e.who === player.id) ui.toast(`${e.authority || polity.securityName} fined you <b>${e.amount} ${e.currency}</b> — ${e.offence.toLowerCase()}. Pay at their office within ${PAY_DAYS} days.`, 'bad', 9000);
      if (e.type === 'case_opened') ui.toast(`${e.reporter} reported a break-in to ${e.authority}.`, 'warn', 6000);
      if (e.type === 'case_cold') ui.toast(`${e.authority} closed a break-in case unsolved.`, '', 6000);
      if (LIFE_EVENTS.includes(e.type) && e.rel) ui.toast(describeEvent(e, planet).replace(/<span class="when">.*?<\/span>\s*/, ''), e.type === 'died' ? 'bad' : '', 10000);
      if (e.who !== player.id) continue;
      if (e.type === 'hired') ui.toast(`<b>${e.employer}</b> hired you as ${e.title.toLowerCase()}. ${player.shift ? `First shift: day ${dayNumber(planet, player.shift.t0)}, ${formatHour(solarHour(planet, player.shift.t0))}.` : ''} <small>J — details</small>`, '', 10000);
      if (e.type === 'application_rejected') ui.toast(`${e.employer} turned you down — ${e.why}.`, 'warn', 9000);
      if (e.type === 'shift_worked') ui.toast(`Shift over at ${e.employer}: paid <b>${e.pay} cr</b>.`, '', 6000);
      if (e.type === 'shift_missed') ui.toast(`You missed your shift at ${e.employer}${e.missed > 1 ? ` — ${e.missed} in a row` : ''}.${e.pay ? ` Paid ${e.pay} cr for the time you were there.` : ''}`, 'warn', 8000);
      if (e.type === 'promoted') ui.toast(`Promoted: <b>${e.title}</b> — ${e.wage} cr/h.`, '', 9000);
      if (e.type === 'dismissed') ui.toast(`${e.employer} let you go — ${e.why}.`, 'bad', 10000);
      if (e.type === 'warrant' && !pursuit) ui.toast(`${e.authority} has issued a warrant for you — ${e.reason}.`, 'bad', 9000);
      if (e.type === 'released') ui.toast(`You're free to go. The cell door is open.`, '', 8000);
    }
    seenEvents = store.events.length;
  } });
  if (propView) sched.add(TIER.NEAR, { update: () => propView.update(ctrl.pos[0] - s.cx, ctrl.pos[1], ctrl.pos[2] - s.cz) });
  sched.add(TIER.NEAR, { update: () => residents.refresh(clock.now(), ctrl.pos, world.locate(...ctrl.pos)?.b?.key) });
  sched.add(TIER.NEAR, { update: () => { // a patrolling or on-duty officer who sees a wanted person acts on it
    if (!player.warrant || pursuit || player.custody) return;
    const here = world.locate(...ctrl.pos), space = here?.b ? here.b.key + ':' + here.k : 'out';
    for (const a of agents) {
      if (!isOfficer(a.person) || !['on duty', 'on patrol'].includes(a.activity)) continue;
      const d = Math.hypot(a.pos[0] - ctrl.pos[0], a.pos[2] - ctrl.pos[2]);
      if (d < 20 && (a.bKey ? a.bKey + ':' + a.k : 'out') === space) { startPursuit(a.person, 'you are wanted'); break; }
    }
  } });
  let atWork = false, shiftNoticed = null;
  sched.add(TIER.NEAR, { update: dt => { // shift attendance: being inside the workplace while the shift runs
    const t = clock.now();
    atWork = attend(ctx, t, dt, world.locate(...ctrl.pos)?.b?.key || null);
    if (onShiftNow(player, t) && !atWork && shiftNoticed !== player.shift.t0) { shiftNoticed = player.shift.t0; ui.toast(`Your shift at <b>${player.job.employer}</b> has started (${(q => address(q, q.buildings.find(x => x.key === player.job.b)))(townOfKey(planet, player.job.b))}).`, 'warn', 8000); }
    if (atWork) shiftNoticed = player.shift.t0;
  } });
  sched.add(TIER.NEAR, { update: dt => { player.hp = Math.min(hpCap(player), (player.hp ?? 100) + 80 * dt / planet.dayLength); } });
  sched.add(TIER.NEAR, { update: dt => { advanceBody(player, ctrl.mode === 'seat' ? (ctrl.seat.pose === 'lie' ? 'rest' : 'sit') : 'idle', dt, planet); store.touchPlayer(); } });
  sched.add(TIER.ACTIVE, { update: dt => doorView.update(dt) });
  sched.add(TIER.ACTIVE, { update: dt => { homeTown.town?.tick?.(dt); for (const T of towns.full.values()) T.town?.tick?.(dt); } });
  // The inside of a building is made only for one you're in, one a soldier's in, or one with a door open (and kept for one with its glass shot out): render/settlement-mesh.js insides.
  { let slowT = 0; const inB = (S, x, z, W) => { const dx = x - S.cx, dz = z - S.cz; if (dx * dx + dz * dz > (S.R + 80) * (S.R + 80)) return; const u = dx * S.cos + dz * S.sin, v = -dx * S.sin + dz * S.cos; for (const b of S.buildings) { const r = b.rect; if (u > r[0] - 0.4 && u < r[2] + 0.4 && v > r[1] - 0.4 && v < r[3] + 0.4) { W.add(b.key); return; } } };
    sched.add(TIER.ACTIVE, { update: dt => { slowT -= dt; const slow = slowT <= 0; if (slow) slowT = 0.25; const now = performance.now() / 1000;
      for (const T of [homeTown, ...towns.full.values()]) { if (!T.town?.insides || T.ready === false) continue; const W = T.wantIn ||= new Set(), S = T.s;
        if (slow) { W.clear(); for (const m of infantry?.men || []) if (m.hp > 0) inB(S, m.pos[0], m.pos[2], W); }
        if (!ride) inB(S, ctrl.pos[0], ctrl.pos[2], W);
        const dv = T.doorView; if (dv) for (let i = 0; i < dv.anim.length; i++) if (dv.anim[i] > 0 || dv.target[i] > 0) W.add(dv.doors[i].b.key);
        T.insidesN = T.town.insides(W, now); } } }); }      // (buildings coming down: render/settlement-mesh.js)

  const shop=shopFloor({root,world,planet,store,b2w,ui,lib:propLib,lost:(b,pr)=>goods?.gone(b)||goods?.lost(b,pr),replaced:()=>{
    clearDamage(avatar.object);shield=SHIELD=fitted(kitOf(store.meta)).shield;
  }});
  // ---- input
  const keys = new Set();
  let railTrip=null,railStep=null;
  function metroEntrance(){
    if(railTrip||flight||ride||tankV||dying||ctrl.mode!=='walk'||ctrl.swimming)return null;
    const line=metroFor(planet,s);
    if(!line)return null;
    const [x,y,z]=ctrl.pos;
    const from=line.stops.findIndex(a=>Math.abs(y-a.pos[1])<1.2&&Math.hypot(x-a.pos[0],z-a.pos[2])<2.7);
    return from<0?null:{line,from};
  }
  function boardMetro({line,from}){
    railTrip=metroTrip(line,from,clock.now(),ctrl.pos.slice());
    railStep=railTrip.sample(clock.now());
    ctrl.mode='metro';ctrl.where=null;ctrl.vel=[0,0,0];ctrl.grounded=true;
    aimHeld=aimBtn=trigger=false;bootHold=null;
  }
  let bootHold = null;      // (set once the world's up: below)
  let dying = false;      // (dead: sim/lineage.js, dieFlow; nothing more is saved over the death)
  let browsing = false, exiting = false, routeAfterRun = null;
  // Only successful draws can hand control to the next soldier. A slow
  // shader compile, a hidden tab or a stalled stream cannot expire this.
  let deploying = !!ui.insertion || startInWar, insertion = null, lastFrontPosition = null;
  const protectedPlayer = () => deploying || browsing || exiting || dying;
  let paused = false, jumping = false, forceHold = 0, jumpQueued = false, slideQueued = false, lastSave = performance.now();
  addEventListener('keydown', e => {
    if (paused || deploying) return;
    if(e.code==='Backspace'&&!e.repeat&&shop.undo()){e.preventDefault();return;}
    sound.wake(); keys.add(e.code);
    if(airlift.player && e.code!=='Escape')return;
    if(pilot && pilot.phase!=='flying' && e.code!=='Escape'){
      if(pilot.phase==='walk' && e.code==='KeyE' && !e.repeat)boardFighter();
      if(pilot.phase==='seated' && e.code==='Space' && !e.repeat)pilot.phase='launch';
      if(e.code!=='KeyV' || pilot.phase==='walk')return;
    }
    if(e.code==='KeyO'&&!e.metaKey&&!e.ctrlKey){if(!e.repeat)orbitalBoard();return;}
    if(orbitalBusy() && e.code!=='Escape'){
      if(quays.deck && e.code==='KeyE' && !e.repeat)portTalk();
      return;
    }
    if(e.code==='KeyE' && nearbyPort() && !e.repeat && !store.deployment && !flight.issued && !airBattle()){
      travelTo(nearbyPort());return;
    }
    if(railTrip && e.code!=='Escape'){
      if(!e.repeat && e.code==='Space' && railStep.state==='Waiting'){
        clock.advance(Math.max(0,railTrip.crossing-clock.now()-.15));
      }
      return;
    }
    if (TOOLS[e.code] && !e.repeat && !e.metaKey && !e.ctrlKey && canUseTools()) {
      fieldTools.use(TOOLS[e.code], ctrl, fromRender(...camera.position.toArray()), camera.getWorldDirection(new THREE.Vector3()).toArray());
      if (fieldTools.rope) { crouched = proned = aimHeld = aimStick = false; wantShot = false; }
      return;
    }
    if (fieldTools.rope) {
      if (e.code === 'Space') fieldTools.detach(ctrl);
      if (e.code !== 'Escape') return;
    }
    if (e.code === 'Space' && !flight && !tankV) { jumpQueued = true; crouched = false; }
    if ((e.code === 'KeyZ' || e.code === 'ControlLeft') && !e.repeat && !flight && !ride && !tankV && ctrl.mode === 'walk') {      // (down at a full run: a slide, then crouched where it stops)
      if (!crouched && ctrl.grounded && ctrl.speed > 5.2 && !proned) { crouched = true; slideQueued = true; } else crouched = !crouched; proned = false; }
    if (e.code === 'KeyX' && !flight && !ride && !tankV && ctrl.mode === 'walk') { proned = !proned; if (proned) crouched = false; }      // (prone: flat behind your rifle; get up with it again, or by moving off)      // (crouch: down behind cover, or moving low)
    if(e.code==='KeyB'&&!e.repeat&&coastAccess()){launch(e.shiftKey?'cormorant':'tern');return;}
    if (e.code === 'KeyE' && !e.repeat && !gunToggle() && !tankToggle() && !plantCharge()) interact();
    if (e.code === 'KeyQ' && onLine() && !tankV && ctrl.mode === 'walk') fireLauncher();
    if (e.code === 'KeyN' && !e.repeat && !e.metaKey && !e.ctrlKey && !flight) survey?.toggle();
    if (e.code === 'KeyY' && !e.repeat && !e.metaKey && !e.ctrlKey && !flight) survey?.project();
    if (e.code === 'KeyI') showInventory();
    if (e.code === 'KeyL') switchLight();
    if (e.code === 'KeyR') attack();
    if (/^Digit[1-3]$/.test(e.code) && !e.repeat && !flight && !ride && !tankV && !gunPost) {
      const id = fitted(kitOf(store.meta, player.inventory)).mounts[Number(e.code.at(-1)) - 1];
      if (id && inventoryOf(player).some(q => q.id === id)) selectWeapon(id);
    }
    if (e.code === 'KeyF' && myCraft) { if (myCraft.lockT < 1.2 || !war.fireMissile(myCraft)) ui.toast(myCraft.missiles ? (myCraft.lock && myCraft.lockT > 1.2 ? 'Reloading.' : 'No lock: keep a target ahead of you, from behind, for a second.') : 'No missiles left.', 'warn', 2000); else if (myCraft.lockT < 1.2) {} }
    if (e.code === 'KeyG' && myCraft) war.dropFlares(myCraft); else if (e.code === 'KeyG' && onLine()) throwGrenade();
    if (e.code === 'KeyX' && flight) { flight.assist = !flight.assist; ui.toast(flight.assist ? 'Flight assist on: wings level themselves, the hover holds height.' : 'Flight assist <b>off</b>. Nothing will catch you.', flight.assist ? '' : 'warn', 4000); }
    if (e.code==='KeyV' && !e.repeat && !flight && (ride || tankV)) {
      driver.toggle(ride || tankV,cam);
      return;
    }
    if (e.code === 'KeyV' && flight) { cockpitView = !cockpitView; avatar.object.visible = false; }
    if (e.code === 'Escape') openMenu();
    if (e.code === 'F3') { ui.toggleDebug(); e.preventDefault(); }
    if (e.code === 'KeyC') showCharacter();
    if (e.code === 'KeyJ') showWork();
    if (e.code === 'KeyT' && e.shiftKey) { clock.advance(planet.dayLength / 24); ui.toast('Skipped one hour <small>(developer time-skip — scheduled events still run in order)</small>'); }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  renderer.domElement.addEventListener('click', () => { sound.wake(); if (paused) return; if (document.pointerLockElement === renderer.domElement) { if (!heldRanged() && !tankV) attack(); } else renderer.domElement.requestPointerLock?.(); });
  // a gun: held down, it keeps firing; the other button puts your eye to its sight (in a tank, the gunner's)
  // Aiming: hold the right button, as ever. For a trackpad, where you can't hold one click and make another: a quick right click (a two-finger tap)
  // puts the gun up and leaves it up till the next one, V does the same from the keys, Alt held aims while it's down; and R held is the trigger.
  let aimBtn = false, aimStick = false, aimT0 = 0, aimWasStuck = false;
  const aimSync = () => { aimHeld = aimBtn || aimStick || keys.has('AltLeft') || keys.has('AltRight'); };
  renderer.domElement.addEventListener('mousedown', e => { if (paused || deploying || document.pointerLockElement !== renderer.domElement || flight || ride) return; if (e.button === 0 && (heldRanged() || tankV)) { trigger = true; if (!tankV) attack(); } if (e.button === 2) { aimBtn = true; aimT0 = performance.now(); aimWasStuck = aimStick; aimStick = false; aimSync(); } });
  addEventListener('mouseup', e => { if (e.button === 0) trigger = false; if (e.button === 2) { aimBtn = false; if (!aimWasStuck && performance.now() - aimT0 < 230) aimStick = true; aimSync(); } });
  addEventListener('keydown', e => { if (e.repeat || paused || deploying || flight || ride) return; if (e.code === 'KeyV' && !tankV) { aimStick = !aimStick; aimSync(); } if (e.code === 'AltLeft' || e.code === 'AltRight') { e.preventDefault(); aimHeld = true; } if (e.code === 'KeyR' && (heldRanged() || tankV)) trigger = true; });
  addEventListener('keyup', e => { if (e.code === 'KeyR') trigger = false; if (e.code === 'AltLeft' || e.code === 'AltRight') { keys.delete(e.code); aimSync(); } });
  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => { trigger = false; wantShot = false; aimHeld = aimBtn = aimStick = false; });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !paused && window.ORBIS.ready && !params.has('cam')) openMenu(); });

  const save = async () => {
    if (browsing) return store.flush();
    if (dying) return;
    if (store.deployment) {
      // Do not park an issued craft or write a front-line spawn over LIFE.
      fleetClock.keep();
      store.meta.gameTime = clock.now();
      store.meta.realTime = Date.now();
      store.dirty.meta = true;
      await store.flush();
      return;
    }
    player.helming=atHelm()?ride.v.id:null;
    if(shuttle){player.pos=shuttle.pos.slice();player.piloting=null;}
    else if(atHelm()){moorings.keep(ride.mooring());player.pos=ride.pos.slice();}
    else if (ride) { park(store, ride.v, ride.pos, ride.facing); player.pos = ride.dismountSpot(); }
    else if (flight) { store.patchDelta(shipKey(flight.ship.id), { flying: true, at: { c: flight.pos.slice(), facing: flight.facing } }); player.piloting = flight.ship.id; player.pos = flight.pos.slice(); }
    else if(railTrip) {
      // A save made aboard a running train resumes at the appropriate
      // street entrance so the player can never load in midair.
      const i=clock.now()<railTrip.go?railTrip.from:1-railTrip.from;
      player.pos=railTrip.line.stops[i].pos.slice();
    }
    else player.pos = ctrl.pos.slice();
    if (!flight) player.piloting = null;
    { const L = !flight && !ride ? world.locate(...ctrl.pos) : null; player.aboard = L?.b?.type === 'ship' ? L.b.key : null; }
    if (jumping) return;
    try { const A = !flight && !ride ? aboardOf() : null; player.berthed = A ? { model: A.model, l: shipLocal(A, ctrl.pos), f: ctrl.facing - A.yaw } : null; fleetClock.keep(); } catch { }      // (so it's there to stand in when you come back: below, at boot)
    player.facing = shuttle?.facing ?? ctrl.facing;
    store.meta.gameTime = clock.now(); store.meta.realTime = Date.now();
    store.touchPlayer(); store.dirty.meta = true;
    await store.flush();
  };
  addEventListener('pagehide', () => { save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  // nearest door in reach on the player's level
  let doorDist = Infinity;
  const nearestDoor = () => {
    let best = -1, bd = 2.2; doorDist = Infinity;
    const [px, py, pz] = ctrl.pos;
    for (let i = 0; i < town.doors.length; i++) {
      const c = doorView.centre(i), wx = c[0] + s.cx, wz = c[2] + s.cz;
      if (Math.abs(wx - px) > 4 || Math.abs(wz - pz) > 4) continue;
      if (Math.abs(c[1] - town.doors[i].door.height / 2 - py) > 1.2) continue;
      const d = Math.hypot(wx - px, wz - pz) - town.doors[i].door.width / 2 + 0.5;
      if (d < bd) { bd = d; best = i; }
    }
    doorDist = bd;
    return best;
  };
  const insideBuilding = b => { const loc = world.locate(...ctrl.pos); return loc?.b === b; };
  // ladders: at the foot, or on the roof by the top
  let ladders = laddersIn(planet, s);
  const nearLadder = () => {
    if (ctrl.mode !== 'walk') return null;
    const [x, y, z] = ctrl.pos;
    return ladders.find(l => (Math.hypot(l.foot[0] - x, l.foot[2] - z) < 1.1 && Math.abs(y - l.foot[1]) < 1.2)
      || (Math.hypot(l.roof[0] - x, l.roof[2] - z) < 1.3 && Math.abs(y - l.roof[1]) < 0.6)) || null;
  };
  // ---- city lifts: every tall building's lift stops at its street door, its pads, skybridges and roof
  function liftNear() {
    if (ctrl.mode !== 'walk' || ride || flight) return null;
    { const V = vesperLift(); if (V) return V; }
    { const ML = meridianLift(), here = ringHere(); let st = null, d = 9;
      const gateOf = b => ML && (ML.gates.find(g => ringStructs[g.ring] === b) || ML.gates[0]), gHere = gateOf(here) || ML;
      const stops = [ML && { label: 'Ring terminal — the Meridian\'s decks', at: [gHere.at[0], gHere.at[1] + 0.05, gHere.at[2]], deck: true, face: gHere.face }, ...ringStructs.map(b => ({ label: `${b.label[0].toUpperCase() + b.label.slice(1)} — ${b.plan.rooms[0].label}`, at: ringStop(b), ring: b, face: ringFace(b) }))].filter(Boolean);
      if (ML) for (const g of ML.gates) { const q = Math.hypot(g.at[0] - ctrl.pos[0], g.at[2] - ctrl.pos[2]); if (q < 3.4 && q < d && Math.abs(g.at[1] - ctrl.pos[1]) < 1.6) { st = stops[0]; d = q; ML.near = g; } }
      if (here) for (let k = 0; k < 6; k++) { const p = ringStop(here, k), q = Math.hypot(p[0] - ctrl.pos[0], p[2] - ctrl.pos[2]); if (q < 2.6 && q < d) { d = q; st = { ...stops.find(x => x.ring === here), label: `${here.label[0].toUpperCase() + here.label.slice(1)} — ${here.plan.rooms[k].label}` }; } }
      if (st) return { L: { b: { label: 'the spoke lift' }, stops: stops.map(x => x.ring && st.ring === x.ring ? st : x) }, st, d, spoke: true };
    }
    const c = cityView.city; if (Math.hypot(ctrl.pos[0] - c.cx, ctrl.pos[2] - c.cz) > c.R + 200) return null;
    const [u, v] = c.toLocal(ctrl.pos[0], ctrl.pos[2]), y = ctrl.pos[1] - c.h - CITY_CURB;
    let best = null, bd = 2.6;
    blocksNear(c, u, v, 6, B => { for (const L of liftsOf(c, B)) for (const st of L.stops) { const d = Math.hypot(st.u - u, st.v - v); if (d < bd && Math.abs(st.y - y) < 1.6) { bd = d; best = { L, st, d }; } } });
    return best;
  }
  // what E means here: the door you're at beats a car that merely happens to be parked by it; whichever is nearer. The prompt and the key use this same answer.
  const carToTake = t => { const c = mayhem?.takeable(ctrl, t); if (!c || c.on) return c || null; const lf = liftNear(); return lf && lf.d <= c.d ? null : c; };
  async function liftFlow({ L, st }) {
    let pick = null;
    await modal(async () => { pick = await ui.choose({ title: `${L.b.label[0].toUpperCase() + L.b.label.slice(1)} — lift`, sub: `${L.stops.length} stops. You're at: ${st.label.toLowerCase()}.`,
      options: L.stops.map((q, i) => ({ a: 'go', v: String(i), label: q.label, disabled: q === st })) }); });
    if (!pick || pick.a !== 'go') return;
    const q = L.stops[+pick.v];
    if (q.at) {         // up a spoke to the hub, where you weigh nothing, along it, and down another
      const rise = q.at[1] - ctrl.pos[1]; clock.advance(q.ring || q.deck ? 70 : Math.max(10, Math.abs(rise) / 8)); ctrl.pos = q.at.slice(); ctrl.vel = [0, 0, 0]; ctrl.grounded = false;
      if (q.face !== undefined) { ctrl.facing = q.face; cam.yaw = q.face; }      // (out of the doors with the lift behind you)
      if (!q.ring && !q.deck) { ui.toast(`The lift ${rise > 0 ? 'climbs' : 'drops'} ${Math.round(Math.abs(rise))} m. <small>${esc(q.label)}</small>`, '', 4000); return; }
      ui.toast(q.deck ? 'Up the spoke, along the axle where you weigh nothing, and out into the Meridian\'s promenade.' : `The cab climbs the spoke and you get lighter, float a moment at the hub, then grow heavy again going down into <b>${esc(q.ring.label)}</b>.`, '', 6000);
      return;
    }
    const c = cityView.city, [x, z] = c.toWorld(q.u, q.v);
    const secs = Math.max(8, Math.abs(q.y - st.y) / 9); clock.advance(secs);
    ctrl.pos = [x, c.h + CITY_CURB + q.y + 0.05, z]; ctrl.vel = [0, 0, 0];
    ui.toast(`The lift ${q.y > st.y ? 'climbs' : 'drops'} ${Math.round(Math.abs(q.y - st.y))} m. <small>${q.label}</small>`, '', 3500);
  }
  function deckDesk() {
    if (flight || ride || ctrl.mode !== 'walk' || jumping) return null;
    const b = ctrl.where?.b, D = b?.plan?.work;
    if (!D || Math.abs(ctrl.pos[1] - b.base - D.y) > .68) return null;
    const C = fleet.find(q => q.ship.id === b.key);
    if (!C || C.off || C.wreck) return null;
    const [x,z] = world.toB(b,ctrl.pos[0],ctrl.pos[2]), state = manifest(D,fleetClock.now(),player,C);
    const action = deskAction(D,state,x,z);
    return action && { action, D, state };
  }
  function interact() {
    if(railTrip)return;
    const desk = deckDesk();
    if (desk) {
      ui.toast(esc(transact(desk.D,desk.state,player,desk.action.type)),'',5600);
      store.touchPlayer(); return;
    }
    const stop=metroEntrance();
    if(stop){boardMetro(stop);return;}
    if(atHelm()){leaveBoat();return;}
    const berth=alongside();
    if(berth){helmBoat(berth);return;}
    if(!ride&&!flight&&ctrl.mode==='walk'&&shop.use(world.locate(...ctrl.pos),clock.now()))return;
    const tk = carToTake(clock.now()); if (tk && !(nearVehicle() && isYours(nearVehicle(), player))) { takeCar(tk); return; }
    const lf = liftNear();
    if (lf) { liftFlow(lf); return; }
    if (ctrl.mode === 'walk' && ctrl.grounded && ctrl.where?.roof !== false && ctrl.climbDown()) return;
    const lad = nearLadder();
    if (lad) { ctrl.grabLadder(lad); return; }
    if (ride) { getOff(); return; }
    if (flight && docking) return;
    if (flight && !flight.onGround) { const dt_ = dockTarget(); if (dt_) { startDock(dt_.C); return; } }
    if (flight && !flight.onGround && flight.pos[1] - altRef > 5000 && flight.altitude() > 1500) { holoFlow(); return; }        // (5 km up and in the air, clear of anything under you: the navigation screen, and the stars. Set down on a deck — a great ship's bay five kilometres up — E shuts down and steps out)
    if (flight) { setDown(); return; }
    const rp = nearRamp();
    if (rp) { rampFlow(rp); return; }
    if (ctrl.mode === 'seat') { if (ctrl.seat.pose === 'lie') sleepFlow(); else ctrl.standUp(); return; }
    const bike = nearVehicle();
    if (bike) { bikeFlow(bike); return; }
    const vl = villagerAhead(clock.now()); if (vl) { const n = villagerChats.get(vl.id) || 0; villagerChats.set(vl.id, n + 1); ui.toast(`<b>${esc(n ? vl.villager.name : 'A stranger')}:</b> ${esc(villagerSays(vl, n))}`, '', 5000); return; }
    const who = personAhead(), di0 = nearestDoor(), ua0 = usableAhead();
    const wd = who ? Math.hypot(who.pos[0] - ctrl.pos[0], who.pos[2] - ctrl.pos[2]) - 0.6 : Infinity;     // the nearest thing wins: the person, a door, or furniture
    if (who && (di0 < 0 || wd < doorDist) && (!ua0 || wd < ua0.d + 0.8)) { talkFlow(who); return; }   // someone sitting on a chair beats the chair
    const i = nearestDoor(), u = usableAhead(), sd = siteRooms?.doorNear(ctrl.pos);
    if (sd && (i < 0 || sd.d < doorDist) && (!u || sd.d < u.d)) {       // a door out in the country works as any other
      const t = clock.now(), st = doorState(store, planet, sd.b, sd.door, t);
      if (st.open) { sound.door(sd.pos,false); closeDoor(store, sd.b.key, sd.door); return; }
      const res = canOpen(store, planet, player, sd.b, sd.door, t);
      if (res.ok || insideBuilding(sd.b)) { sound.door(sd.pos,true); openDoor(store, sched, sd.b.key, sd.door, t); if (res.key) ui.toast('Unlocked with your key.'); } else ui.toast(`${res.why}. `, 'warn');
      return;
    }
    if (u && (i < 0 || u.d < doorDist)) { useThing(u); return; }
    if (i < 0) return;
    const { b, door } = town.doors[i], t = clock.now();
    const st = doorState(store, planet, b, door, t);
    const c=doorView.centre(i), at=[c[0]+s.cx,c[1],c[2]+s.cz];
    if (st.open) { sound.door(at,false); closeDoor(store, b.key, door); doorView.refresh(store, planet, t); return; }
    const res = canOpen(store, planet, player, b, door, t);
    const egress = door.kind !== 'interior' && insideBuilding(b);
    if (res.ok || egress) {
      openDoor(store, sched, b.key, door, t);
      sound.door(at,true);
      if (res.key) ui.toast('Unlocked with your key.');
      doorView.refresh(store, planet, t);
    } else ui.toast(`${res.why}. `, 'warn');
  }

  // ---- using things (sim/processes/use.js): furniture in reach, ahead of you on your floor
  const KIND_LABEL = { bed: 'Bed', sofa: 'Sofa', chair: 'Chair', table: 'Table', desk: 'Desk', planter: 'Planter', fridge: 'Fridge', console: 'Flight console', armchair: 'Armchair', shower: 'Shower', basin: 'Washbasin', toilet: 'Toilet', tvstand: 'Television', bookshelf: 'Bookshelf' };
  const VERB = { sleep: 'Lie down', sit: 'Sit down', open: 'Look inside', cook: 'Cook', buy: 'Browse the shelves', sell: 'Sell things at the till', terminal: 'Use the terminal',
    fabricate: 'Run the fabricator', assemble: 'Build something', wash: 'Run a wash', water: 'Water the plant', fly: 'Take the helm', shower: 'Take a shower', freshen: 'Wash your face', toilet: 'Use the toilet', tv: 'Watch the news', read: 'Read a book' };
  const labelOf = u => u.box && !['bench', 'counter', 'machine'].includes(u.pr.kind) ? u.box.label : KIND_LABEL[u.pr.kind]
    || (u.pr.kind === 'machine' ? (u.verbs.includes('wash') ? 'Washing machine' : 'Fabricator') : u.pr.kind === 'bench' ? (u.verbs.includes('assemble') ? 'Workbench' : 'Bench')
      : u.verbs.includes('cook') ? 'Kitchen counter' : u.verbs.includes('sell') ? 'Shop counter' : 'Counter');
  let cityLift = null, cityTake = null;
  // everyone out of doors near a spot who isn't a town agent: the city's walkers and the country's villagers
  const peopleNear = (t, x, z, r, max) => scatter(t, cityWalkers(cityView.city, t, x, z, r, max).concat(siteWalkers(planet, t, x, z, r, max)).sort((a, b) => a.d - b.d).slice(0, max));
  // People who've just seen something run from it, then calm down and go back to what they were at. Nothing is stored: it's worked out
  // from where they'd otherwise be, and how long ago it happened.
  const SCATTER = 22, SCATTER_R = 34, SHOUTS = ['Help! Somebody help!', 'Get away from me!', 'Call the watch!', 'Run!', "What are you doing?!", 'Stop them!'];
  function scatter(t, list) {
    const A = mayhem?.alarm; if (!A) return list; const dt = t - A.t; if (dt < 0 || dt > SCATTER) { if (dt > SCATTER) mayhem.alarm = null; return list; }
    for (const w of list) { if (w.indoors || w.uniform) continue; const dx = w.pos[0] - A.at[0], dz = w.pos[2] - A.at[1], d = Math.hypot(dx, dz) || 1; if (d > SCATTER_R) continue;
      const out = dt < SCATTER * 0.6 ? Math.min(22, dt * 4.6) : Math.max(0, 22 * (1 - (dt - SCATTER * 0.6) / (SCATTER * 0.4))), ux = dx / d, uz = dz / d, [rx, rz] = world.resolve(w.pos[0] + ux * out, w.pos[2] + uz * out, w.pos[1] + 0.3);
      w.pos = [rx, world.groundAt(rx, rz, w.pos[1] + 2).h, rz]; w.moving = dt < SCATTER * 0.95; w.pose = 'walk'; w.facing = dt < SCATTER * 0.6 ? Math.atan2(ux, uz) : Math.atan2(-ux, -uz); w.doing = 'running'; w.scared = true; }
    return list;
  }
  const villagerAhead = t => { let best = null, bd = 2.6; if (ctrl.mode !== 'walk') return null; for (const w of siteWalkers(planet, t, ctrl.pos[0], ctrl.pos[2], 5, 8)) { if (mayhem?.out.has(w.id)) continue; const dx = w.pos[0] - ctrl.pos[0], dz = w.pos[2] - ctrl.pos[2], d = Math.hypot(dx, dz); if (d < bd && Math.abs(w.pos[1] - ctrl.pos[1]) < 1.5 && (dx * Math.sin(ctrl.facing) + dz * Math.cos(ctrl.facing)) / (d || 1) > 0.2) { bd = d; best = w; } } return best; };
  const villagerChats = new Map();
  // the traffic lights near you show what their junction's doing
  function showCityLights() {
    const c = cityView.city, out = [];
    if (town.group.visible) { const t = clock.now(), RED = [1, 0.1, 0.06], AMB = [1, 0.6, 0.1], GRN = [0.1, 1, 0.3], base = s.h + 0.05;
      for (const S of townSignals(s)) { if (Math.hypot(S.x - ctrl.pos[0], S.z - ctrl.pos[2]) > 190) continue; const st = townLight(S, t);
        // over each lane coming in, on its right: the head on its arm
        for (const [on, lu, lv, axis] of [[S.arms.vm, S.u + S.hu + 0.7 - 3.5, S.v - S.hv - 1.2 - 0.33, 0], [S.arms.vp, S.u - S.hu - 0.7 + 3.5, S.v + S.hv + 1.2 + 0.33, 0], [S.arms.um, S.u - S.hu - 1.2 - 0.33, S.v - S.hv - 0.7 + 3.5, 1], [S.arms.up, S.u + S.hu + 1.2 + 0.33, S.v + S.hv + 0.7 - 3.5, 1]]) { if (!on) continue; const y = st === axis ? 4.5 : st === -1 ? 4.83 : 5.16, [wx, wz] = s.toWorld(lu, lv); out.push({ pos: toRender(wx, base + y, wz), col: st === axis ? GRN : st === -1 ? AMB : RED }); } } }
    if (Math.hypot(ctrl.pos[0] - c.cx, ctrl.pos[2] - c.cz) > c.R + 300) { cityTraffic.showLights(out); return; }
    const [u, v] = c.toLocal(ctrl.pos[0], ctrl.pos[2]), t = clock.now(), base = c.h + CITY_CURB, RED = [1, 0.1, 0.06], AMB = [1, 0.6, 0.1], GRN = [0.1, 1, 0.3];
    blocksNear(c, u, v, 150, B => { for (const p of B.props) { if (p.k !== 'trafficlight' || Math.hypot(p.u - u, p.v - v) > 170) continue;
      const lu = p.u - 3.56 * Math.sin(p.rot), lv = p.v - 3.56 * Math.cos(p.rot), i = p.u < (B.rect[0] + B.rect[2]) / 2 ? B.i : B.i + 1, j = p.v < (B.rect[1] + B.rect[3]) / 2 ? B.j : B.j + 1, st = signalAt(c, i, j, t);
      const axis = p.u < (B.rect[0] + B.rect[2]) / 2 ? 0 : 1, y = st === axis ? 4.19 : st === -1 ? 4.52 : 4.85, [wx, wz] = c.toWorld(lu, lv);
      out.push({ pos: toRender(wx, base + y, wz), col: st === axis ? GRN : st === -1 ? AMB : RED });
    } });
    cityTraffic.showLights(out);
  }
  const usableAhead = () => {
    if (ctrl.mode !== 'walk') return null;
    const loc = world.locate(...ctrl.pos); if (!loc?.plan) return null;
    const [ax, az] = world.toB(loc.b, ctrl.pos[0] + Math.sin(ctrl.facing), ctrl.pos[2] + Math.cos(ctrl.facing));
    const fx = ax - loc.lx, fz = az - loc.lz;           // your facing, in the building's frame
    let best = null, bs = Infinity;
    for (const u of usablesOf(planet, world.townOf(loc.b), loc.b)) {
      const pr = u.pr; if (pr.k !== loc.k) continue;
      const nx = Math.max(pr.x0, Math.min(loc.lx, pr.x1)), nz = Math.max(pr.z0, Math.min(loc.lz, pr.z1));
      const d = Math.hypot(nx - loc.lx, nz - loc.lz); if (d > 1.0) continue;
      const cx = (pr.x0 + pr.x1) / 2 - loc.lx, cz = (pr.z0 + pr.z1) / 2 - loc.lz, dot = (cx * fx + cz * fz) / (Math.hypot(cx, cz) || 1);
      if (dot < -0.1 && d > 0.3) continue;
      const score = d - 0.5 * dot;
      if (score < bs) { bs = score; best = { b: loc.b, u, d, loc }; }
    }
    return best;
  };
  const toWorldDir = (b, a) => { const p0 = b2w(b, 0, 0, 0), p1 = b2w(b, Math.sin(a), 0, Math.cos(a)); return Math.atan2(p1[0] - p0[0], p1[2] - p0[2]); };
  const witnessesHere = () => { const here = world.locate(...ctrl.pos); return residents.witnesses(clock.now(), ctrl.pos, here?.b?.key || null, here?.k ?? null); };
  async function modal(fn) {
    if (paused) return; paused = true; keys.clear(); document.exitPointerLock?.();
    try { await fn(); } finally { ui.closePanel(); paused = false; }
  }
  const mins = sec => sec < 90 ? `${Math.max(1, Math.round(sec))} s` : `${Math.round(sec / 60)} min`;
  function statusOf(b, u, t) {
    const run = useState(store, b, u, t);
    if (run) return run.verb === 'wash' ? `washing — ${mins(run.until - t)} left` : `${ITEMS[run.out].name.toLowerCase()} ready in ${mins(run.until - t)}`;
    if (u.verbs.includes('water')) { const d = thirst(store, planet, b, u, t); return d > WATER_DAYS ? 'wilting — it needs water' : ''; }
    if (u.verbs.includes('buy') || u.verbs.includes('sell')) return shopOpen(planet, b, t) ? '' : 'closed';
    return '';
  }
  async function useThing({ b, u }) {
    let verb = u.verbs[0];
    if (u.verbs.length > 1) {
      let pick = null;
      await modal(async () => { pick = await ui.choose({ title: labelOf(u), sub: statusOf(b, u, clock.now()), options: u.verbs.map(v => ({ a: v, label: VERB[v] })) }); });
      if (!pick || pick.a === 'close') return;
      verb = pick.a;
    }
    const t = clock.now();
    if (verb === 'sit' || verb === 'sleep') {
      const away = q => { const w = b2w(b, q.x, q.y, q.z); return Math.hypot(w[0] - ctrl.pos[0], w[2] - ctrl.pos[2]); };
      const a = u.seats.slice().sort((p, q) => away(p) - away(q))[0]; if (!a) return;
      ctrl.seatAt(b2w(b, a.x, a.y, a.z), toWorldDir(b, a.facing), a.pose, ctrl.pos);
      if (verb === 'sleep') sleepFlow();
      return;
    }
    if (verb === 'water') { water(store, b, u, t); ui.toast('You water the plant.'); return; }
    if (verb === 'shower') { clock.advance(600); player.fatigue = Math.max(0, player.fatigue - 0.1); store.touchPlayer(); ui.toast('Ten minutes under hot water. You feel awake again.'); return; }
    if (verb === 'freshen') { player.fatigue = Math.max(0, player.fatigue - 0.03); store.touchPlayer(); ui.toast('Cold water on your face.'); return; }
    if (verb === 'toilet') { clock.advance(180); ui.toast('A few quiet minutes.'); return; }
    if (verb === 'read') { const H = planet.dayLength / 24; clock.advance(H); advanceBody(player, 'sit', H, planet); store.touchPlayer(); ui.toast(`You read for an hour. ${['A history of the colony', 'A thriller set on a freighter', 'A field guide to the planet\'s plants', 'Poems', 'A manual for fabricators'][Math.floor(Math.random() * 5)]}.`); return; }
    if (verb === 'tv') return terminalFlow(b, true);
    if (verb === 'wash') { const r = startWork(ctx, b, u, 'wash', null, t); ui.toast(r.ok ? `The wash will take ${mins(r.until - t)}.` : r.why, r.ok ? '' : 'warn'); return; }
    if (verb === 'cook' || verb === 'fabricate' || verb === 'assemble') return workFlow(b, u, verb);
    if (verb === 'terminal') return terminalFlow(b);
    if (verb === 'fly') return flyFlow(b);
    if (verb === 'open') return stashFlow(b, u, 'take');
    if (verb === 'buy') return stashFlow(b, u, shopOpen(planet, b, t) ? 'buy' : 'take');
    if (verb === 'sell') return sellFlow(b);
  }
  async function workFlow(b, u, verb) {
    const t = clock.now(), run = useState(store, b, u, t);
    if (run) { ui.toast(`It's busy: ${statusOf(b, u, t)}.`, 'warn'); return; }
    const has = (need) => Object.entries(need).every(([id, n]) => inventoryOf(player).filter(x => x.id === id).reduce((a, x) => a + x.n, 0) >= n);
    let pick = null;
    await modal(async () => {
      pick = await ui.choose({ title: { cook: 'Cook', fabricate: 'Fabricator', assemble: 'Workbench' }[verb], sub: 'Uses what you carry. What you make is left here for you to collect, even if you walk away.',
        options: RECIPES[verb].map((r, i) => ({ a: 'make', v: String(i), label: `${ITEMS[r.out].name} — ${r.min} min`, disabled: !has(r.in) || (r.tool && !has({ [r.tool]: 1 })),
          note: Object.entries(r.in).map(([id, n]) => `${n} × ${ITEMS[id].name.toLowerCase()}`).join(', ') + (r.tool ? ` · needs a ${ITEMS[r.tool].name.toLowerCase()}` : '') })) });
    });
    if (!pick || pick.a !== 'make') return;
    const r = startWork(ctx, b, u, verb, RECIPES[verb][+pick.v], clock.now());
    ui.toast(r.ok ? `${ITEMS[RECIPES[verb][+pick.v].out].name} will be ready in ${mins(r.until - clock.now())}.` : r.why, r.ok ? '' : 'warn', 6000);
  }
  async function stashFlow(b, u, mode) {
    const own = ownership(b, u.room, player), stolen = [];
    let value = 0, warn = '';
    await modal(async () => {
      for (;;) {
        const t = clock.now(), items = contents(store, planet, b, u, t);
        const whose = own.yours ? 'Yours.' : own.communal ? 'Shared by the residents — help yourself.' : mode === 'buy' ? `${b.owner} · open until ${formatHour(b.hours[1])}` : `This belongs to ${own.owner}. <b>Taking anything is theft.</b>`;
        const r = await ui.stash({ title: u.box.label, note: whose, warn,
          box: { title: u.box.label, items, act: mode, label: mode === 'buy' ? 'Buy' : 'Take', price: mode === 'buy' ? id => buyPrice(id) : null },
          you: { items: inventoryOf(player), act: mode === 'buy' ? null : 'put', label: 'Put', limit: carryLimit(player) } });
        warn = '';
        if (r.a === 'close') break;
        const all = r.a === 'takeall' ? items.map((it, i) => [items.length - 1 - i, items[items.length - 1 - i].n]) : [[r.idx, r.n]];
        for (const [idx, n] of all) {
          const res = r.a === 'put' ? put(ctx, b, u, idx, n, t) : r.a === 'buy' ? buy(ctx, b, u, idx, n, t) : take(ctx, b, u, idx, n, t);
          if (!res.ok) { warn = res.why || ''; break; }
          if (res.stolen) { value += res.stolen; stolen.push({ id: res.id, n: res.n }); }
        }
      }
    });
    if (value && b.city) ui.toast(`You took ${value} cr worth of ${esc(own.owner || b.owner)}'s things. In the city crowd nobody stops you — <small>the city's own law isn't watching yet</small>.`, 'warn', 7000);
    else if (value && b.country) { const seen = mayhem.crime(clock.now(), 'theft', Math.min(2, value / 200), ctrl.pos); ui.toast(`You took ${value} cr worth of ${esc(own.owner || b.owner)}'s things. ${seen ? `<b>${seen} ${seen === 1 ? 'person' : 'people'} saw you.</b>` : 'Nobody saw you.'}`, 'bad', 7000); }
    else if (value) {
      const t = clock.now(), seen = witnessesHere();
      const inc = reportTheft(ctx, b, u.room, value, stolen, t, seen);
      lodgeIncident(ctx, inc);
      const cop = seen.find(w => isOfficer(pop.byId.get(w.id)));
      if (cop) startPursuit(pop.byId.get(cop.id), 'you were seen stealing');
      ui.toast(`You took ${value} cr worth of ${own.owner}'s things. ${seen.length ? `<b>${seen.length} ${seen.length === 1 ? 'person' : 'people'} saw you</b> (${seen.slice(0, 3).map(w => w.name).join(', ')}).` : 'Nobody saw you.'}`, 'bad', 8000);
    }
  }
  async function sellFlow(b) {
    let warn = '';
    await modal(async () => {
      for (;;) {
        const r = await ui.stash({ title: `Sell to ${b.owner}`, note: shopOpen(planet, b, clock.now()) ? 'The till pays half what things are worth.' : 'The shop is closed.', warn,
          box: null, you: { items: inventoryOf(player), act: 'sell', label: 'Sell', price: id => sellPrice(id), limit: carryLimit(player) } });
        if (r.a === 'close') break;
        const res = sell(ctx, b, r.idx, r.n, clock.now());
        warn = res.ok ? `Sold ${res.n} × ${ITEMS[res.id].name.toLowerCase()} for ${res.pay} cr.` : res.why || '';
      }
    });
  }
  async function terminalFlow(b, tvOnly = false) {
    const t = clock.now(), mine = store.events.filter(e => e.who === player.id).slice(-8).reverse();
    const NEWS = ['died', 'born', 'household_arrived', 'household_left', 'case_opened', 'case_cold', 'fined', 'theft_discovered', 'break_in_discovered', 'resident_hired', 'door_repaired'];
    const news = store.events.filter(e => NEWS.includes(e.type)).slice(-10).reverse();
    const owed = (player.fines || []).reduce((n, f) => n + f.amount, 0);
    const list = es => `<ul class="events">${es.map(e => `<li>${describeEvent(e, planet)}</li>`).join('') || '<li class="none">Nothing yet.</li>'}</ul>`;
    await modal(() => ui.terminal({ title: tvOnly ? `${s.name} news` : `${b.owner} — terminal`, sections: tvOnly ? [{ h: 'Today', html: list(news) }, { h: 'Weather', html: `<p>${weatherAt(planet, t, ctrl.pos).label}</p>` }] : [
      { h: 'Your account', html: `<p>${player.credits ?? 0} cr${owed ? ` · <b class="late">${owed} cr in fines</b>` : ''}${player.job ? ` · ${esc(player.job.employer)}, ${player.job.wage} cr/h` : ''}</p>` },
      { h: 'Messages', html: list(mine) }, { h: `${s.name} news`, html: list(news) },
      { h: 'Time', html: `<p>Day ${dayNumber(planet, t)}, ${formatHour(solarHour(planet, t))} · ${planet.name}, a ${(planet.dayLength / 3600).toFixed(1)}-hour day</p>` }] }));
  }
  async function sleepFlow() {
    const t = clock.now(), h = solarHour(planet, t), toMorning = ((7 - h + 24) % 24 || 24) / 24 * planet.dayLength;
    let pick = null;
    await modal(async () => { pick = await ui.choose({ title: 'Sleep', sub: `Fatigue ${Math.round(player.fatigue * 100)}%. Time passes; everything else carries on.`,
      options: [{ a: 'z', v: String(planet.dayLength / 24), label: 'One hour' }, { a: 'z', v: String(planet.dayLength / 6), label: 'Four hours' }, { a: 'z', v: String(toMorning), label: `Until morning (07:00) — ${(toMorning / planet.dayLength * 24).toFixed(1)} h` }, { a: 'stay', label: 'Just lie here' }] }); });
    if (pick?.a !== 'z') return;
    const sec = +pick.v;
    clock.advance(sec); advanceBody(player, 'rest', sec, planet); store.touchPlayer();
    ui.toast(`You slept ${(sec / planet.dayLength * 24).toFixed(1)} hours. Fatigue ${Math.round(player.fatigue * 100)}%, hunger ${Math.round(player.hunger * 100)}%.`, '', 7000);
  }
  function selectWeapon(id) {
    trigger = wantShot = false;
    player.weapon = player.weapon === id ? null : id;
    store.touchPlayer();
    ui.toast(player.weapon ? `Drawing ${ITEMS[id].name}.` : `Stowing ${ITEMS[id].name}.`);
  }
  async function showInventory() {
    await modal(async () => {
      for (;;) {
        const r = await ui.inventory({ player, limit: carryLimit(player) });
        if (r.a === 'equip') {
          const {id} = inventoryOf(player)[r.idx], K = kitOf(store.meta, player.inventory);
          if (!fitted(K).weapons.includes(id)) {
            const slot = CATALOGUE[id]?.slot;
            const spare = slot === 'sidearm' ? 'melee' : 'sidearm';
            if (!slot || !fitKit(K, slot !== 'primary' && K.loadout[slot] && !K.loadout[spare] ? spare : slot, id)) continue;
            store.dirty.meta = true;
          }
          selectWeapon(id);
          continue;
        }
        if (r.a !== 'eat') break;
        const it = inventoryOf(player)[r.idx], res = consume(player, r.idx); store.touchPlayer();
        if (res.ok) ui.toast(`${ITEMS[it.id].cat === 'drink' ? 'Drank' : ITEMS[it.id].cat === 'medicine' ? 'Took' : 'Ate'} the ${ITEMS[it.id].name.toLowerCase()}. Hunger ${Math.round(player.hunger * 100)}%.`);
      }
    });
  }
  function switchLight() {
    const loc = world.locate(...ctrl.pos); if (!loc?.room) return;
    ui.toast(toggleLight(store, loc.b.key, loc.k, loc.room.i) ? 'Light on.' : 'Light off.');
  }

  // ---- speeder bikes (gen/vehicles.js, world/vehicles.js, player/ride.js)
  // Whatever's been moved or bought stays where you left it, wherever it came from: so every town anything has come from is looked at, as well as this one.
  const fleetTowns = new Set([homeS]); for (const k of store.deltas.keys()) if (/^(veh|ship)\//.test(k)) { const q = townOfKey(planet, k); if (q) fleetTowns.add(q); }
  let vehicles = [], ride = null, camDist = cam.dist, hotwire = 0;
  const moorings=cloudW?null:new Moorings(planet,store), boatView=moorings&&new BoatView();
  const townLife = new TownLife(root);
  const workingWater=moorings&&new WorkingWater();
  if(boatView)root.add(boatView.group,workingWater.group);
  const atHelm=()=>ride?.T.kind==='boat';
  const coastAccess=()=>moorings&&!flight&&!ride&&!tankV&&!dying&&ctrl.mode==='walk'&&moorings.canReach(ctrl.pos);
  const alongside=()=>coastAccess()&&moorings.alongside(ctrl.pos);
  function helmBoat(b) {
    const vessel=moorings.board(b);
    if(!vessel){ui.toast('The hull needs deeper water.','warn',2100);return;}
    ride=vessel;camDist=cam.dist;cam.dist=cam.cur=ride.T.L*1.63;
    cam.yaw=ctrl.facing=ride.facing;cam.pitch=.265;
    ctrl.mode='ride';ctrl.swimming=false;ctrl.speed=0;ctrl.vel=[0,0,0];ctrl.pos=ride.pos.slice();
    player.helming=b.id;world.carBoxes=null;bootHold=null;
    aimHeld=aimBtn=aimStick=false;aimSync();
  }
  function launch(type) {
    if(!coastAccess()){ui.toast('Launch a boat at the water’s edge or while swimming.','',2300);return;}
    const b=moorings.dispatch(type,ctrl.pos,cam.yaw);
    if(!b){ui.toast('No clear water. Try a deeper stretch of water.','warn',3200);return;}
    helmBoat(b);
  }
  function leaveBoat(){
    if(Math.abs(ride.speed)>1.35){ride.exitWarning=performance.now()+2400;ui.toast('Slow down with Space before leaving the boat.','warn',2200);return;}
    const safe=moorings.landing(ride)||ride.exitSpot((x,y,z)=>!world.solidAt(x,y+1.35,z,.3));
    if(!safe){ui.toast('No clear exit. Back away from the obstruction.','warn',2200);return;}
    moorings.keep(ride.mooring());driver.leave(cam);
    ctrl.facing=ride.facing;ctrl.pos=safe;ctrl.vel=[0,0,0];ctrl.speed=0;
    ctrl.mode='walk';ctrl.grounded=false;ctrl.swimming=safe[1]<moorings.water(safe[0],safe[2]).y-1.15;
    cam.dist=cam.cur=camDist;player.helming=null;ride=null;
    moorings.update(ctrl.pos,harbour.near);
  }
  function marinePrompt(){
    const kts=(Math.abs(ride.speed)*1.94384).toFixed(1);
    const north=Math.PI-geoAt(planet,ride.pos[0],ride.pos[2]).turn;
    const course=String(((Math.round((north-ride.facing)*180/Math.PI)%360)+360)%360).padStart(3,'0');
    const current=ride.water.river?'　Current '+ride.water.flow.toFixed(1)+' m/s':'';
    const warning=performance.now()<ride.exitWarning?'Slow down to leave':ride.bump?'Obstruction · steer clear':ride.clearance<ride.T.draft+1?'Shallow water':'';
    return '<b class="road-speed">'+ride.T.name+' · '+kts+' kn</b>　'+course+'°　Depth '+ride.depth.toFixed(1)+' m'+current
      +(warning?'　<span style="color:#ffc682">'+warning+'</span>':'')
      +'　<small><kbd>WASD</kbd> steer · <kbd>Shift</kbd> power · <kbd>Space</kbd> stop · <kbd>V</kbd> view · <kbd>E</kbd> leave</small>';
  }
  const allVehicles = () => [...fleetTowns].flatMap(q => vehiclesIn(store, planet, q)).concat((player.cityCars || []).map(i => { const id = 'cf:' + i, d = store.getDelta('veh/' + id); return d && { id, city: true, ...d, ownerName: 'you' }; }).filter(Boolean));
  vehicles = allVehicles();
  sched.add(TIER.NEAR, { update: () => { vehicles = allVehicles(); } });
  const nearVehicle = () => {
    if (ride || ctrl.mode !== 'walk') return null;
    let best = null, bd = 9;
    for (const v of vehicles) { const d = Math.hypot(v.pos[0] - ctrl.pos[0], v.pos[2] - ctrl.pos[2]) - typeOf(v).L / 2 + 1.0; if (d < Math.min(bd, 2.2) && Math.abs(v.pos[1] - ctrl.pos[1]) < 1.6) { bd = d; best = v; } }
    return best;
  };
  function takeCar(tk) {
    const t = clock.now(), r = mayhem.take(tk, t);
    vehicles = allVehicles(); mount(vehicles.find(v => v.id === r.v.id) || r.v);
    ui.toast(r.moving ? `You drag <b>${esc(r.name)}</b> out and take the wheel.${r.seen ? ` <b>${r.seen} saw it.</b>` : ''}${r.v.fly ? ' <small><kbd>Space</kbd>/<kbd>Q</kbd> up and down</small>' : ''}` : `You hotwire ${esc(r.name)}'s ${typeOf(r.v).name.toLowerCase()}.${r.seen ? ` <b>${r.seen} saw it.</b>` : ''}${r.v.fly ? ' <small><kbd>Space</kbd>/<kbd>Q</kbd> up and down</small>' : ''}`, 'bad', 7000);
  }
  // ---- crashes (sim/crash.js: what happens; render/wrecks.js and fx.js: what it looks like)
  const fx = new FX(); root.add(fx.group); fx.eye=()=>ctrl.pos;
  const thrustView = new ThrustView(scene, shipView, fx);
  const closures=new MilitaryRoads();
  cityTraffic.life.closures=closures;
  const roadTraffic=(t,x,z,r)=>trafficNear(planet,s,t,x,z,r,cityTraffic.life.delayOf,closures);
  const trafficGone = new Set(), outSince = new Map(); let goneAtBoot = null;
  const wrecks = new Crashes({ ground: (x, z, y) => Math.max(world.groundAt(x, z, y, false, false).h, planet.seaLevel), load: id => store.getDelta('wreck/' + id) || null, save: (id, d) => store.patchDelta('wreck/' + id, d) });
  const wreckView = new WreckView(D => {
    if (D.kind === 'ship') { const M = shipView.models?.[D.model]; if (!M) return null; const { W, D: dp } = M.L; return { prims: M.hullPrims, fit: new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(-W / 2, 0, -dp / 2)) }; }
    const K = vehView.types[D.type]; if (!K) return null; return K;
  }, D => { const T = D.type && typeOf({ type: D.type }); return T?.paint || PAINTS_VEHICLE[((D.colour % PAINTS_VEHICLE.length) + PAINTS_VEHICLE.length) % PAINTS_VEHICLE.length]; });
  root.add(wreckView.group);
  shipView.hidden = sh => { const D = wrecks.get('ship:' + sh.id); return !!D && (D.hits.length > 0 || D.burnt > 0); };
  { const fel = store.getDelta('felled'); if (fel?.list) for (const [k, a] of fel.list) felledOf(planet).set(k, a); }
  for (const [k, v] of store.deltas) if (k.startsWith('wreck/') && (v.type || v.kind === 'ship') && v.pos) { const id = k.slice(6), D = wrecks.of(id, v); if (id.startsWith('tr:') || id.startsWith('city:')) trafficGone.add(id); }      // what's still lying where you left it
  goneAtBoot = new Set(trafficGone);      // (those were crashed long ago: their drivers are long gone)
  const kindOf = T => T.kind === 'bike' ? 'bike' : 'car';
  const crashRec = (id, v, T = typeOf(v)) => wrecks.of(id, { kind: kindOf(T), L: T.L, W: T.W, H: T.H, type: v.type || T.id, colour: v.colour ?? 0, pos: v.pos, facing: v.facing, pitch: v.pitch, roll: v.roll });
  // On foot, a vehicle's in your way like anything else, and you can get up onto one: its box stops at its roof.
  function carsSolid() {     // (out to 70 m: as far as people are walking about near you, sim/jostle.js)
    const me = ctrl.pos, out = [], add = (x, y, z, facing, T, roof = false, speed = 0) => { if (Math.abs(x - me[0]) > 70 || Math.abs(z - me[2]) > 70 || Math.abs(y - me[1]) > 12) return; const fx = Math.sin(facing), fz = Math.cos(facing); out.push({ x, y, z, fx, fz, hl: T.L * (speed ? 0.47 : 0.5), hw: T.W * (speed ? 0.47 : 0.5), h: T.H * 0.92, reach: Math.hypot(T.L, T.W) * 0.5, roof, vx: fx * (speed || 0), vz: fz * (speed || 0) }); };
    for (const v of vehicles) { const D = wrecks.get(v.id); add(D ? D.pos[0] : v.pos[0], D ? D.pos[1] : v.pos[1], D ? D.pos[2] : v.pos[2], D ? D.facing : v.facing, typeOf(v), true); }
    for (const D of wrecks.list.values()) if (D.kind !== 'ship' && !vehicles.some(v => v.id === D.id)) add(D.pos[0], D.pos[1], D.pos[2], D.facing, D, true);
    for (const v of lastTraffic) if (!trafficGone.has(v.id)) add(v.pos[0], v.pos[1], v.pos[2], v.facing, typeOf(v), true, (v.speed || 0) * cityTraffic.life.rateOf(v.id));
    for (const v of cityTraffic.nearby) if (!v.ship && v.type && !trafficGone.has('city:' + v.car?.i) && v.car !== mayhem?.rider?.car && !cityTraffic.taken.has(v.car?.i)) add(v.pos[0], v.pos[1], v.pos[2], v.facing, typeOf(v), !mayhem?.rider && (v.parked || (v.speed || 0) < 1), v.moving === false ? 0 : (v.speed || 0));     // (the car you're riding isn't in your way; a moving roof is the rider code's to catch, or you'd stand on where it was a frame ago)
    if(moorings)for(const b of moorings.near)add(b.x,b.sea-.7,b.z,b.facing,BOATS[b.type]);
    if(moorings)for(const b of moorings.boxes){
      if(Math.abs(b.x-me[0])>40||Math.abs(b.z-me[2])>40)continue;
      out.push({x:b.x,y:b.low,z:b.z,fx:b.s,fz:b.c,hl:b.length,hw:b.beam,h:b.top-b.low,reach:Math.hypot(b.length,b.beam),roof:true,vx:0,vz:0});
    }
    world.carBoxes = out;
  }
  let rideCamY = null;
  let lastTraffic = [], waterTick = 0, shadowTick = 0, rezT = 0, rezN = 0, rezUp = 0, rezCap = 9, rezCapT = 0;
  // Things you can hit that aren't walls: parked vehicles, the road's and the city's traffic
  function rideBumps(t) {
    if (!ride) return; const me = ride.pos, T = ride.T;
    const hitOne = (id, pos, facing, speed, O, make) => {
      if (id===ride.v.id) return;
      const contact=vehicleContact(me,ride.facing,T,pos,facing,O);
      if(!contact)return;
      const {nx,nz,depth,lever,lat}=contact;
      const ov=O.vel ? [O.vel[0],O.vel[2]] : [Math.sin(facing)*speed,Math.cos(facing)*speed];
      const mine=T.L*T.W, theirs=O.L*O.W, share=theirs/(mine+theirs);
      const dv=ride.collide(nx,nz,.15,share*1.15+.15,ov,lever,lat);
      ride.pos[0]+=nx*depth*.6;
      ride.pos[2]+=nz*depth*.6;
      const big=(dv/Math.max(.2,share))*(1-share);
      // A glancing impact with a heavier vehicle can knock the rider
      // without doing enough damage to replace the other vehicle.
      if(big<SCUFF)return;
      const D=make();
      const lx = toLocal(D, me[0], pos[1] + O.H * 0.5, me[2]), L = Math.hypot(lx[0], lx[2]) || 1, at = [lx[0] / L * Math.min(O.L * 0.5, Math.abs(lx[0])), O.H * 0.5, lx[2] / L * Math.min(O.W * 0.5, Math.abs(lx[2]))], w = dirLocal(D, -nx, 0, -nz);
      wrecks.hit(D, big, at, w); wrecks.shove(D, -nx * big * 0.75 + ov[0] * 0.8, big * 0.08, -nz * big * 0.75 + ov[1] * 0.8); fx.sparks([(me[0] + pos[0]) / 2, pos[1] + O.H * 0.5, (me[2] + pos[2]) / 2], Math.min(40, Math.round(dv * 2.5)), Math.min(14, 3 + dv * 0.4));
      if (mayhem && dv > 3) mayhem.crime(t, 'a smash', Math.min(0.8, dv * 0.03), pos);
    };
    // A displaced wreck can be a long way from its original parking spot.
    for (const D of wrecks.list.values()) {
      if (D.ride || D.kind==='ship' || Math.abs(D.pos[0]-me[0])>15 || Math.abs(D.pos[2]-me[2])>15) continue;
      hitOne(D.id,D.pos,D.facing,0,D,()=>D);
    }
    for (const v of vehicles) {
      if (v.id === ride.v.id || wrecks.has(v.id)) continue;
      if (Math.abs(v.pos[0]-me[0])>15 || Math.abs(v.pos[2]-me[2])>15) continue;
      const O=typeOf(v);
      hitOne(v.id,v.pos,v.facing,0,O,()=>crashRec(v.id,v,O));
    }
    // a tree in the way goes over, if you're moving and it isn't too big
    if (Math.abs(ride.speed) > 9) floraNear(planet, me[0] + Math.sin(ride.facing) * T.L * 0.5, me[2] + Math.cos(ride.facing) * T.L * 0.5, T.W * 0.5 + 1.2, p => { if (!p.solid || p.felled || Math.abs(p.y - me[1]) > 3 || p.size > 8 + Math.abs(ride.speed) * 0.7) return; const a = Math.atan2(Math.sin(ride.facing), Math.cos(ride.facing)); felledOf(planet).set(fellKey(p), +ride.facing.toFixed(2)); p.felled = { a: ride.facing }; store.patchDelta('felled', { list: [...felledOf(planet).entries()] }); flora.at = null; fx.dust([p.x, p.y + 0.2, p.z], 16, [0.32, 0.28, 0.2]); wreckView.throwBits({ facing: 0, pos: [p.x, p.y, p.z] }, [0, 1, 0], [0, 0, 0], 16, 4, [0.26, 0.17, 0.09]); ride.speed *= 0.72; const dv = Math.abs(ride.speed) * 0.3; if (!ride.crash || dv > ride.crash.dv) ride.crash = { dv, at: [T.L * 0.48, T.H * 0.4, 0], dir: [-1, 0, 0], nx: 0, nz: 0 }; });
    const near = roadTraffic(clock.now(),me[0],me[2],18);
    for (const v of near) { if (v.parked || trafficGone.has(v.id)) continue; const O = typeOf(v); hitOne(v.id, v.pos, v.facing, v.speed * cityTraffic.life.rateOf(v.id), O, () => { trafficGone.add(v.id); return crashRec(v.id, v, O); }); }
    for (const v of cityTraffic.nearby) { if (v.ship || v.parked || v.car === mayhem?.rider?.car || cityTraffic.taken.has(v.car?.i) || Math.abs(v.pos[0] - me[0]) > 15 || Math.abs(v.pos[2] - me[2]) > 15) continue; const O = typeOf(v), id = 'city:' + v.car?.i; if (trafficGone.has(id)) continue; hitOne(id, v.pos, v.facing, v.speed || 0, O, () => { trafficGone.add(id); if (v.car) cityTraffic.taken.add(v.car.i); return crashRec(id, { ...v, type: v.type }, O); }); }
  }
  // A crash of the vehicle you're in: what it did to the machine, and what it did to you.
  function afterRide(dt) {
    if (!ride) return;
    const T = ride.T, D = crashRec(ride.v.id, { ...ride.v, pos: ride.pos, facing: ride.facing }, T);
    D.steering = steering(ride); D.ride = true; D.pos = ride.pos.slice(); D.facing = ride.facing; D.pitch = ride.pitch; D.roll = ride.roll; ride.dead = D.dead;
    const C = ride.crash; ride.crash = null;
    if (C) {
      const dir = C.ground ? [0, 1, 0] : C.dir, at = C.ground ? [0, 0.05, 0] : C.at, r = wrecks.hit(D, C.dv, at, dir); ride.dead = D.dead;
      if (!r.none) {
        const p = [ride.pos[0] + Math.sin(ride.facing) * at[0] - Math.cos(ride.facing) * at[2], ride.pos[1] + T.H * 0.5, ride.pos[2] + Math.cos(ride.facing) * at[0] + Math.sin(ride.facing) * at[2]];
        sound.collision(p,C.dv);
        fx.sparks(p, Math.min(60, Math.round(C.dv * 3)), Math.min(13, 3 + C.dv * 0.4), [C.nx || 0, 0, C.nz || 0]); if (C.dv > 8) fx.dust(p, Math.min(24, Math.round(C.dv)));
        fx.shake = Math.max(fx.shake, Math.min(0.9, C.dv * 0.03));
        const hurt = C.dv > 7 ? (C.dv - 7) ** 1.5 * (T.kind === 'bike' ? 1.8 : 0.72) : 0; if (hurt) hurtPlayer(Math.min(150, hurt), `a crash at ${Math.round(C.dv * 3.6)} km/h`);
        scare(ride.pos, clock.now()); fauna?.scare(ride.pos[0], ride.pos[2], 50);
        // on a bike you keep going when it doesn't. In a car, only if it's bad.
        if (ride && ((T.kind === 'bike' && C.dv > 11) || C.dv > 33)) throwClear(C);
      }
    }
    if (ride && ride.dead) { D.smoke = Math.max(D.smoke, 0.3); }
    if (ride && D.fire > 0.55) { burnTick += dt; if (burnTick > 1) { burnTick = 0; hurtPlayer(7, 'the fire'); } }
  }
  let burnTick = 0;
  function throwClear(C) {
    const v = ride.v, sp = Math.abs(ride.speed) + C.dv * 0.8, f = ride.facing; park(store, v, ride.pos, f); const D=wrecks.get(v.id);
    if(D){
      D.ride=false; D.falling=true; D.settled=false;
      wrecks.shove(D,Math.sin(f)*ride.speed+ride.slide[0],ride.vy||0,Math.cos(f)*ride.speed+ride.slide[1]);
    }
    ctrl.pos = [ride.pos[0] + Math.sin(f) * (ride.T.L * 0.5 + 0.6), ride.pos[1] + 1.1, ride.pos[2] + Math.cos(f) * (ride.T.L * 0.5 + 0.6)];
    ctrl.mode = 'walk'; const nx = -(C.nx || 0) * -0.6, nz = -(C.nz || 0) * -0.6; ride = null; cam.dist = camDist; vehicles = allVehicles();
    ctrl.knock((Math.sin(f) * 0.7 + nx) * Math.min(14, sp), Math.min(7, 2 + C.dv * 0.2), (Math.cos(f) * 0.7 + nz) * Math.min(14, sp), 1.6);
  }
  function stepCrashes(dt, t, _, traffic) {
    wrecks.step(dt);
    for (const e of wrecks.drain()) {
      if (e.type === 'blast') {
        sound.boom(e.pos,e.R);
        fx.blast(e.pos, e.R); wreckView.throwBits(e.D, [0, e.D.H * 0.6, 0], [0, -0.3, 0], 40, 15, wreckView.items.get(e.D.id)?.paint || [0.2, 0.2, 0.2]);
        // what's on the road when it goes up goes with it
        for (const v of roadTraffic(t,e.pos[0],e.pos[2],e.R*1.4)) { if (v.parked || trafficGone.has(v.id) || Math.hypot(v.pos[0] - e.pos[0], v.pos[1]-e.pos[1], v.pos[2] - e.pos[2]) > e.R * 1.2) continue; trafficGone.add(v.id); crashRec(v.id, v, typeOf(v)); }
        for (const v of cityTraffic.nearby) { if (v.ship || !v.car || v.car === mayhem?.rider?.car || Math.hypot(v.pos[0] - e.pos[0], v.pos[1]-e.pos[1], v.pos[2] - e.pos[2]) > e.R * 1.2) continue; const id = 'city:' + v.car.i; if (trafficGone.has(id)) continue; trafficGone.add(id); cityTraffic.taken.add(v.car.i); crashRec(id, v, typeOf(v)); }
        for (const v of vehicles) { if (ride?.v.id !== v.id && Math.hypot(v.pos[0] - e.pos[0], v.pos[2] - e.pos[2]) < e.R * 1.2) crashRec(v.id, v); }
        wrecks.blastAt(e.pos, e.R * 1.5, e.D);
        // you
        const me = ride ? ride.pos : flight ? flight.pos : ctrl.pos, d = Math.hypot(me[0] - e.pos[0], me[1] - e.pos[1], me[2] - e.pos[2]);
        if (ride && e.D.id === ride.v.id) { hurtPlayer(95, 'the explosion'); if (ride) throwClear({ dv: 26, nx: 0, nz: 0 }); }
        else if (d < e.R * 1.6) { const f = Math.max(0, 1 - d / (e.R * 1.6)); hurtPlayer(130 * f * f, 'an explosion'); if (!ride && !flight) ctrl.knock((me[0] - e.pos[0]) / (d || 1) * 13 * f, 5 * f + 1, (me[2] - e.pos[2]) / (d || 1) * 13 * f, 1.2 * f + 0.2); }
        fx.shake = Math.max(fx.shake, Math.max(0, 1 - d / (e.R * 8)));
        // anyone in it, and everyone who heard it
        for (const a of agents) { if (String(a.id).startsWith('tr:') || !a.person || bodies.some(b => b.id === a.id)) continue; const q = Math.hypot(a.pos[0] - e.pos[0], a.pos[2] - e.pos[2]); if (q < e.R) { const res = strike(ctx, a.person, q < e.R * 0.55 ? 'marksman' : 'pistol', t, []); if (!downAt.has(a.person.id)) downAt.set(a.person.id, { pos: a.pos.slice(), facing: a.facing }); if (res.killed) bodies.push({ id: a.person.id, person: a.person, pos: a.pos.slice(), facing: a.facing, until: t + planet.dayLength / 24 }); } }
        scare(e.pos, t); fauna?.scare(e.pos[0], e.pos[2], 180); for (const A of fauna?.animals || []) { const q = Math.hypot(A.x - e.pos[0], A.z - e.pos[2]); if (q < e.R) fauna.hurt(A, 200 * (1 - q / e.R)); }
        if (mayhem) mayhem.crime(t, 'an explosion', 1.4, e.pos);
      }
    }
    // a wreck still moving carries on into whatever's next
    for (const D of wrecks.list.values()) {
      if (D.ride || D.kind==='ship' || Math.hypot(D.vel[0],D.vel[2])<4) continue;
      const hitAny=(other,shape,make)=>{
        const hit=vehicleContact(other.pos,other.facing,shape,D.pos,D.facing,D);
        if(!hit)return;
        const {nx,nz}=hit;
        const vn=D.vel[0]*nx+D.vel[2]*nz;
        if(vn<SCUFF)return;
        const M=make();
        wrecks.hit(M,vn,[0,M.H*.5,0],dirLocal(M,nx,0,nz));
        wrecks.shove(M,nx*vn*.6,vn*.05,nz*vn*.6);
        wrecks.hit(D,vn*.7,[D.L*.45,D.H*.5,0],dirLocal(D,-nx,0,-nz));
        D.vel[0]-=nx*vn*.7; D.vel[2]-=nz*vn*.7;
        fx.sparks([(M.pos[0]+D.pos[0])/2,D.pos[1]+.7,(M.pos[2]+D.pos[2])/2],22,8);
      };
      for(const O of wrecks.list.values())if(O!==D&&!O.ride&&O.kind!=='ship')hitAny(O,O,()=>O);
      for(const v of vehicles)if(!wrecks.get(v.id)&&ride?.v.id!==v.id)hitAny(v,typeOf(v),()=>crashRec(v.id,v));
      for(const v of traffic)if(!v.parked&&!trafficGone.has(v.id))hitAny(v,typeOf(v),()=>{
        trafficGone.add(v.id);
        return crashRec(v.id,v);
      });
    }
    const wx = weatherAt(planet, t, ctrl.pos).wind;
    wreckView.update(dt, wrecks, (x, z, y) => Math.max(world.groundAt(x, z, y).h, planet.seaLevel), fx, wx, ctrl.pos[0], ctrl.pos[2]);
    fx.update(dt, renderer);
    // forget the far old ones that aren't yours (saved all the same)
    for (const D of wrecks.list.values()) if (!D.ride && !D.hits.length && !D.burnt && !D.fire && Math.hypot(D.pos[0] - ctrl.pos[0], D.pos[2] - ctrl.pos[2]) > 800) wrecks.forget(D.id);
  }
  // A ship that hits something: the same rules at its scale.
  function afterFlight(dt, t) {
    if (!flight) return;
    const sh = flight.ship, id = 'ship:' + sh.id, L = flight.L, D = wrecks.of(id, { kind: 'ship', model: sh.model, L: L.D, W: L.W, H: L.H ?? (L.ceiling + 1), type: null, colour: sh.colour || 0, pos: [flight.pos[0], flight.pos[1], flight.pos[2]], facing: flight.facing, pitch: flight.pitch, roll: flight.roll });
    if (flight.felled) { store.patchDelta('felled', { list: [...felledOf(planet).entries()] }); flora.at = null; fx.dust([flight.pos[0], flight.pos[1], flight.pos[2]], 18, [0.3, 0.27, 0.2]); }      // (trees it went through stay down: player/flight.js)
    D.ride = true; D.pos = [flight.pos[0], flight.pos[1] - (L.gear ?? 0), flight.pos[2]]; D.facing = flight.facing; D.pitch = flight.pitch; D.roll = flight.roll; flight.dead = D.dead;
    if (flight.impact > 3) {
      const v = flight.vel, sp = Math.hypot(...v) || 1, r = flight.belly ? wrecks.hit(D, flight.impact, [(Math.random() - 0.5) * L.D * 0.5, 0.2, (Math.random() - 0.5) * L.W * 0.3], [0, 1, 0]) : wrecks.hit(D, flight.impact, [L.D * 0.42, (L.H ?? 3) * 0.4, 0], [-1, 0, 0]);
      if (!r.none) { sound.collision(flight.pos,flight.impact,true); fx.sparks(flight.pos, Math.min(90, Math.round(flight.impact * 3)), 14); fx.shake = Math.max(fx.shake, Math.min(1, flight.impact * 0.03)); if (flight.impact > 15) hurtPlayer(Math.min(120, (flight.impact - 15) ** 1.4 * 0.6), `a crash at ${Math.round(flight.impact * 3.6)} km/h`); }
    }
    // down and dead on the ground, or blown apart: you're out of it
    if (D.exploded || (D.dead && flight.onGround && Math.hypot(...flight.vel) < 3)) {
      D.ride = false; player.piloting = null; sh.wrecked = true; const p = flight.pos.slice(), f = flight.facing;
      window.__flightEnd = D.exploded ? 'exploded' : 'wrecked'; leaveWar(); flight = null; cam.dist = camDist; ctrl.mode = 'walk'; ctrl.pos = [p[0] + Math.cos(f) * (L.W * 0.5 + 2), world.groundAt(p[0], p[2], p[1] + 2).h + 0.2, p[2] - Math.sin(f) * (L.W * 0.5 + 2)]; ctrl.vel = [0, 0, 0];
      if (D.exploded) ctrl.knock(Math.cos(f) * 7, 4, -Math.sin(f) * 7, 1.6);
      syncShips();
    }
  }
  // A shot that finds a vehicle
  function shotVehicles(wo, dir, best, W, list) {
    let hit = null, bd = best;
    for (const q of list) { const T = q.T, cx = q.pos[0], cy = q.pos[1] + T.H * 0.5, cz = q.pos[2], dx = cx - wo[0], dy = cy - wo[1], dz = cz - wo[2], along = dx * dir[0] + dy * dir[1] + dz * dir[2]; if (along < 1 || along > bd) continue; if (Math.hypot(dx - dir[0] * along, dy - dir[1] * along, dz - dir[2] * along) < Math.max(T.W * 0.55, T.H * 0.5) + (W.wide ? 0.4 : 0)) { bd = along; hit = { ...q, along }; } }
    return hit;
  }
  function mount(v) {
    if (wrecks.get(v.id)?.dead) { ui.toast("It's a wreck. It won't start.", 'warn', 2500); return; }
    ride = new Ride(world, planet, v); ctrl.mode = 'ride'; camDist = cam.dist; cam.dist = Math.max(cam.dist, 6.5);
  }
  function getOff() {
    if (Math.abs(ride.speed) > 4 && !ride.v.fly) { ui.toast('Slow down first.', 'warn', 2000); return; }
    park(store, ride.v, ride.pos, ride.facing); const released=wrecks.get(ride.v.id);
    if(released) { released.ride=false; released.falling=true; released.settled=false; }
    if (ride.v.fly && ride.pos[1] - world.groundAt(ride.pos[0], ride.pos[2], ride.pos[1]).h > 3) {       // out of a sky car, in the sky
      ctrl.pos = [ride.pos[0] - Math.cos(ride.facing) * 1.6, ride.pos[1], ride.pos[2] + Math.sin(ride.facing) * 1.6]; ctrl.vel = [Math.sin(ride.facing) * ride.speed * 0.8, 0, Math.cos(ride.facing) * ride.speed * 0.8]; ctrl.grounded = false; ctrl.mode = 'walk'; ctrl.facing = ride.facing; ride = null; cam.dist = camDist; vehicles = allVehicles(); return;
    }
    ctrl.pos = ride.dismountSpot(); ctrl.vel = [0, 0, 0]; ctrl.mode = 'walk'; ctrl.facing = ride.facing;
    ride = null; cam.dist = camDist; vehicles = allVehicles();
  }
  const garageNear = () => { const [x, z] = ctrl.pos; for (const b of s.buildings) { if (b.type !== 'workshop') continue; const [wx, wz] = s.toWorld(b.O[0], b.O[1]); if (Math.hypot(wx - x, wz - z) < 200) return b.owner || 'the workshop'; } let hit = null; sitesNear(planet, x, z, 200, S => { for (const it of S.items) if (/^gb_(garage|smithy)/.test(it.k) && Math.hypot(it.x - x, it.z - z) < 200) hit = 'the garage'; }); return hit; };
  async function repairFlow(v, D) {
    const T = typeOf(v), g = garageNear();
    if (D.exploded || D.burnt > 0.5) { ui.toast('Burnt out. Nothing left to fix.', 'warn', 3000); return; }
    if (!g) { ui.toast(D.dead ? "It's a wreck, and there's no garage near enough to tow it to." : 'It needs a garage.', 'warn', 3500); return; }
    const cost = Math.max(40, Math.round((100 - D.hp) / 100 * T.price * 0.45)); let pick = null;
    await modal(async () => { pick = await ui.choose({ title: 'Repair it', sub: `${esc(g)} can have it right. It's ${Math.round(D.hp)}% what it was.`, options: [{ a: 'fix', label: `Fix it — ${cost} cr`, note: `You have ${player.credits ?? 0} cr`, disabled: (player.credits ?? 0) < cost }] }); });
    if (pick?.a !== 'fix') return; player.credits -= cost; store.touchPlayer(); const key = 'wreck/' + v.id, keep = store.getDelta(key); if (keep) { const clear = {}; for (const q of Object.keys(keep)) clear[q] = undefined; store.patchDelta(key, clear); } wrecks.forget(v.id); ui.toast('Good as new.', '', 2500);
  }
  async function bikeFlow(v) {
    { const D = wrecks.get(v.id); if (isYours(v, player) && D && (D.hits.length || D.burnt > 0)) { await repairFlow(v, D); if (wrecks.get(v.id)) { if (D.dead) return; } } }
    if (isYours(v, player)) return mount(v);
    if (v.forSale) {
      let pick = null;
      const T = typeOf(v); await modal(async () => { pick = await ui.choose({ title: T.name, sub: `For sale at ${esc(v.ownerName)}. About ${Math.round(T.top * 3.6)} km/h, ${Math.round(T.top * 3.6 * 1.4)} boosted. Hovers over ground and water.`,
        options: [{ a: 'buy', label: `Buy it — ${T.price} cr`, note: `You have ${player.credits ?? 0} cr`, disabled: (player.credits ?? 0) < T.price }] }); });
      if (pick?.a !== 'buy') return;
      const r = buyVehicle(store, v, clock.now());
      ui.toast(r.ok ? 'It\'s yours.' : r.why, r.ok ? '' : 'warn'); vehicles = allVehicles();
      return;
    }
    ui.toast(`This belongs to ${esc(v.ownerName)}. Hold <kbd>F</kbd> to hotwire it.`, 'warn');
  }
  function hotwired(v) {
    const t = clock.now(), seen = witnessesHere();
    const inc = stealVehicle(store, s, v, t, seen); lodgeIncident(ctx, inc);
    const cop = seen.find(w => isOfficer(pop.byId.get(w.id)));
    if (cop) startPursuit(pop.byId.get(cop.id), 'you were seen stealing a bike');
    ui.toast(`You hotwired ${esc(v.ownerName)}'s bike. ${seen.length ? `<b>${seen} ${seen === 1 ? 'person' : 'people'} saw you.</b>` : 'Nobody saw you.'}`, 'bad', 8000);
    vehicles = allVehicles(); mount(vehicles.find(x => x.id === v.id));
  }
  // ---- ships (gen/ships.js, world/ships.js, player/flight.js). A landed ship is a
  // structure in the collision world, like a building; a flying one is a Flight.
  let flyAs = null;      // (?fly=<model>: whichever ship you take is that model)
  const fleet = fleetOf(planet, homeS);
  // each of them is one ship in the universe: over this world or another, or between (gen/voyages.js). The fleet keeps its own time, the same on
  // every world (each world's own clock starts when you first come to it), carried from page to page
  const HERE = { system: WORLD.parts[2][1], body: WORLD.parts[3][1] }, STILL = params.has('still');       // (?still: all of them on station and staying, for the e2e runs)
  const fleetClock = (() => { const key = 'orbis-fleet:' + store.meta.universe; let shift = 0;
    try { const r = JSON.parse(localStorage.getItem(key) || 'null'); if (r && params.get('store') !== 'mem') shift = r.ut + (Date.now() - r.real) / 1000 - clock.now(); } catch { }
    try { const r = JSON.parse(sessionStorage.getItem(key) || 'null'); if (r) shift = r.ut + (Date.now() - r.real) / 1000 - clock.now(); } catch { }
    if (params.has('fleet')) shift = +params.get('fleet') - clock.now();
    return { now: () => clock.now() + shift, skew: d => { shift += d; }, keep: () => { const j = JSON.stringify({ ut: clock.now() + shift, real: Date.now() }); for (const S of ['localStorage', 'sessionStorage']) try { window[S].setItem(key, j); } catch { } } }; })();
  const townR = q => { let r = 260; for (const b of q.buildings || []) r = Math.max(r, Math.hypot((b.rect[0] + b.rect[2]) / 2, (b.rect[1] + b.rect[3]) / 2) + 90); return Math.min(1500, r); };
  const voyDests = (() => { const out = [], [ri, rj] = regionOf(homeS.cx, homeS.cz);
    if (!cloudW) for (let i = ri - 6; i <= ri + 6; i++) for (let j = rj - 6; j <= rj + 6; j++) { const q = getSettlement(planet, i, j); if (q && q.key !== homeS.key) { const d = Math.hypot(q.cx - homeS.cx, q.cz - homeS.cz); if (d > 5000 && d < 22000) out.push({ x: q.cx, z: q.cz, name: q.name, d, r: townR(q) }); } }
    return out.sort((a, b) => a.d - b.d).slice(0, 6); })();
  const voyH = new Map(), voyGround = (x, z) => { if (cloudW) return altRef; const k = Math.round(x) + ',' + Math.round(z); let h = voyH.get(k); if (h === undefined) voyH.set(k, h = Math.max(surfaceHeight(planet, x, z), planet.seaLevel)); return h; };
  for (const C of fleet) { C.home = { x: C.x, y: C.y, z: C.z, yaw: C.yaw }; if (STILL) continue;
    const B = berthAt(U, C.model, fleetClock.now()); C.off = C.away = !inPort(B, HERE); if (!C.off) { const v = greatShipAt(C, C.home, voyDests, voyGround, B); C.x = v.x; C.y = v.y; C.z = v.z; C.yaw = v.yaw; C.away = v.away; seatDecks(C); } }
  const visitorShip = () => { const V = store.getDelta('visitor/ship'); return V ? { ...V, ...(store.getDelta(shipKey(V.id)) || {}) } : null; };      // (a ship you flew in from another world: its record lives in this world's save)
  let strikeView = null;      // (the dreadnought over a town just now, if there's one: strikeTick, further on)
  let issuedShip = null;      // (the fighter you were issued, while it's standing somewhere: it's a ship like any other until it's handed back)
  // ---- the craft that stand in a great ship's hangar (tools/gen-capital.mjs berths): ships like any other, standing where its deck is now. They're
  // there to walk round and climb into while you're near the bay; one you've taken is a ship of yours to keep or lose like any other.
  let berthEye = null; const berthOn = new Set();
  function berthCraft(C) {
    const L = LAYOUTS[C.ship.model]; if (!L?.berths?.length || !C.ship.at) return [];
    const at = C.ship.at, e = berthEye, near = !C.off && ((!!e && Math.hypot(e[0] - at.c[0], e[1] - at.c[1], e[2] - at.c[2]) < (berthOn.has(C.model) ? 1900 : 1500)) || (!e && String(player?.aboard || '').startsWith(C.ship.id + ':b'))); if (near) berthOn.add(C.model); else berthOn.delete(C.model);
    const out = []; let F = null;
    L.berths.forEach((q, k) => { const id = `${C.ship.id}:b${k}`, d = store.getDelta(shipKey(id)); if (d?.destroyed) return; const own = !!d && !!(d.at || d.flying);
      if (!own && !near) return; if (own && d.gone) return;
      const sh = { id, model: q.model, field: true, berth: C.model, name: `${C.name} ${k + 1}`, colour: q.colour, owner: 'fleet', ownerName: 'the Fleet' };
      if (!own) { if (!F) { const fr = frameOf(homeS, C.ship); F = { O: fr.O, ex: fr.ex, ez: fr.ez, base: fr.base }; } const c = buildingToWorld(homeS, F, q.x, L.deck + 0.02, q.z), n = buildingToWorld(homeS, F, q.x + Math.sin(q.f), L.deck + 0.02, q.z + Math.cos(q.f)); sh.at = { c, facing: Math.atan2(n[0] - c[0], n[2] - c[2]) }; }
      out.push(d ? { ...sh, ...d } : sh); });
    return out;
  }
  const berthed = sh => !!sh.berth && !store.getDelta(shipKey(sh.id))?.at;      // (standing in its own berth still: it goes where the deck goes, with no record of its own)
  // the people who work a great ship's decks (its layout's crew): where each is now, in the layout's frame. A post is a place; a round is walked
  // from point to point with a stop at each, the same at any moment from wherever it's seen.
  const JERSEY = { director: [0.92, 0.76, 0.1], fitter: [0.2, 0.55, 0.25], fueller: [0.5, 0.25, 0.62], armourer: [0.78, 0.15, 0.12], handler: [0.15, 0.36, 0.72], pilot: [0.85, 0.45, 0.1], steward: [0.82, 0.82, 0.78], keeper: [0.2, 0.55, 0.55], crew: [0.4, 0.42, 0.46] }, BRASS = new Set(['officer', 'captain', 'controller']);
  function crewAt(m, i, t) {
    if (!m.pts) return { x: m.x, y: m.y, z: m.z, f: m.f, pose: m.pose, moving: false };
    let P = m._p; if (!P) { const n = m.pts.length, legs = []; let T = 0; for (let k = 0; k < n; k++) { const a = m.pts[k], b = m.pts[(k + 1) % n], len = Math.hypot(b[0] - a[0], b[2] - a[2]), tw = len / 1.25; legs.push({ a, b, t0: T, tw, f: Math.atan2(b[0] - a[0], b[2] - a[2]) }); T += tw + m.wait; } Object.defineProperty(m, '_p', { value: P = { legs, T }, enumerable: false }); }
    const w = ((t + i * 37.3) % P.T + P.T) % P.T; let g = P.legs[0]; for (const q of P.legs) if (w >= q.t0) g = q;
    const u = Math.min(1, (w - g.t0) / Math.max(1e-6, g.tw)); return { x: g.a[0] + (g.b[0] - g.a[0]) * u, y: g.a[1] + (g.b[1] - g.a[1]) * u, z: g.a[2] + (g.b[2] - g.a[2]) * u, f: g.f, pose: 'stand', moving: u < 1 };
  }
  const allShips = t => { const L = [...fleetTowns].flatMap(q => shipsIn(store, planet, q, t)).concat(fleet.filter(C => !C.off).map(C => C.ship), fleet.flatMap(C => berthCraft(C)), visitorShip() ? [visitorShip()] : [], strikeView?.deck ? [strikeView.C.ship] : [], issuedShip && store.getDelta(shipKey(issuedShip.id))?.at ? [{ ...issuedShip, ...store.getDelta(shipKey(issuedShip.id)) }] : []); /* (a great ship away on a run has no decks here to walk: gen/voyages.js) */ if (flyAs) for (const x of L) if (x.id === flyAs.id) { x.model = flyAs.model; if (flyAs.paint !== null) x.colour = flyAs.paint; } return L; }, shipTown = sh => townOfKey(planet, sh.id) || homeS;
  let ships = allShips(clock.now()), flight = null, rampHold = 0, cockpitView = false;
  const stick = [0, 0];
  // In a ship the mouse aims: it swings a direction round the sky and the view follows it; your instructor flies the nose there, the guns with it
  // (render the aim circle: ui/flighthud.js). The arrow keys are the stick itself and take over while they're held.
  let aimDir = null, aimSt = {};     // (aimSt: the instructor's memory — its eased bank, the way round it chose)
  cam.onMouse = (dx, dy) => { if (!flight) return false;
    if(quays?.deck){quays.look(dx,dy);return true;}
    if (docking||passage) return true;
    if (!aimDir) aimDir = flight.fwd.slice();
    let yaw = Math.atan2(aimDir[0], aimDir[2]), pit = Math.asin(Math.max(-1, Math.min(1, aimDir[1]))); yaw -= dx * 0.0021; pit = Math.max(-1.45, Math.min(1.45, pit - dy * 0.0021));
    aimDir = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)]; return true; };
  const placed = new Map();          // ship id → structure in the collision world
  const shipById = id => ships.find(x => x.id === id);
  function syncShips() {
    ships = allShips(clock.now());
    for (const sh of ships) {
      // a cargo run due while you're aboard waits: today's run is off
      if (onRun(sh) && placed.has(sh.id) && world.locate(...ctrl.pos)?.b?.key === sh.id) { holdRun(store, sh); ships = allShips(clock.now()); return syncShips(); }
      const want = !sh.flying && !onRun(sh) && !(flight && flight.ship.id === sh.id) && !wrecks.get('ship:' + sh.id)?.exploded, have = placed.get(sh.id);     // (blown apart: there's no inside left)
      const sig = JSON.stringify([sh.at, sh.O]);
      if (have && (!want || have.sig !== sig)) { world.removeStructure(have); placed.delete(sh.id); }
      if (want && !placed.has(sh.id)) {
        const b = structureOf(shipTown(sh), sh, id => sh.fleet || id !== 0 || (rampDown(shipById(sh.id) || sh, planet, clock.now(), player) && shipView.rampOpen(sh.id)), planet);
        b.sig = sig; world.addStructure(b, shipTown(sh)); placed.set(sh.id, b);
      }
    }
  }
  // loading aboard a ship: it's there to stand in. Its town's fleet is counted, and a cargo run due while you were away waits (as it would with you aboard)
  { const A = player.aboard; if (A && !player.piloting) { const q = townOfKey(planet, A); if (q) fleetTowns.add(q); const sh = allShips(clock.now()).find(x => x.id === A); if (sh && onRun(sh) && sh.trip) holdRun(store, sh); } }
  syncShips();
  sched.add(TIER.NEAR, { update: syncShips });
  // ---- the Meridian's spin rings (gen/rings.js). Each is walked as a flat strip laid out over the ship, its ends the same place; it's only
  // drawn bent and turning (render/rings.js). In there, spin holds you to the floor (player/controller.js).
  const meridian = fleet.find(C => C.model === 'meridian');
  const ringStructs = meridian ? RINGS.map((g, i) => { const f = meridian.yaw, b = ringStructure(homeS, g, [meridian.x + Math.cos(f) * (i - 1) * 140, meridian.y + 700, meridian.z - Math.sin(f) * (i - 1) * 140], f); world.addStructure(b, homeS); return b; }) : [];     // (side by side over the ship, so none is over another)
  // the houses of a ring's town, each a building of its own in there (world/ringreal.js): put in a few a frame from when the ship's near
  const ringHouses = new RingHouses(planet, homeS, world, propLib, ringView, ringStructs); let plotQ = null;
  const ringRecs = []; const ringPlotsIn = () => { if (meridian.off) return; plotQ ??= ringStructs.flatMap(b => ringPlots(b.plan.ring).map(P => [b, P])); for (let n = 0; n < 6 && plotQ.length; n++) { const [b, P] = plotQ.pop(), rec = plotReal(planet, homeS, b, b.plan.ring, P); if (rec) { ringRecs.push(rec); world.addStructure(rec, homeS); } } };
  const ringHere = (p = ctrl.pos) => { if (meridian?.off) return null; for (const b of ringStructs) { if (p[1] < b.base - 3 || p[1] > b.base + 40) continue; const [lx, lz] = world.toB(b, p[0], p[2]); if (lx > -1 && lx < b.w + 1 && lz > -2 && lz < b.d + 2) return b; } return null; };
  const ringStop = (b, k = 0) => { const g = b.plan.ring, sk = (k + 0.5) * g.C / 6; return b2w(b, RING_W / 2, 0.05, sk - 4.4); };
  const yawOf = ([dx, dz]) => Math.atan2(dx, dz), ringFace = b => yawOf(world.fromBVec(b, 0, -1));
  const ringBend = new THREE.Matrix4(), _rm = new THREE.Matrix4(), _rp = new THREE.Vector3(), _rq = new THREE.Quaternion(), _rs = new THREE.Vector3();
  function meridianLift() {     // the spoke lift's door in the Meridian's promenade, if its decks are standing
    const b = meridian && placed.get(meridian.ship.id), G = b?.plan.layout.gates; if (!G?.length) return null;
    const gates = G.map(g => ({ at: b2w(b, g.x, g.y, g.z), face: yawOf(world.fromBVec(b, 0, -1)), ring: g.ring })), mid = gates[1] || gates[0]; return { b, gates, at: mid.at, face: mid.face };
  }
  // ---- the Vesper's city deck (gen/vesper.js): streets you can walk, roofs you can land on, lifts up the towers, and one down to the docks
  const vesper = fleet.find(C => C.model === 'vesper'), vesperB = vesper ? vesperStructure(homeS, vesper) : null;
  // the Vesper's trees are the planet's own: down the boulevard and in the parks under the domes
  const vesperStreets = vesper ? new VesperStreets(planet, homeS, world, propLib, cityView, vesper, vesperCity()) : null; if (vesperStreets) root.add(vesperStreets.group);
  capitalView.onMesh = C => { if (C.model !== 'vesper') return; if (vesperStreets) C.mesh.add(vesperStreets.farGroup()); const V = vesperCity(), set = plantSet(planet).filter(sp => flora.kinds?.[sp]); if (!set.length) return;
    const spots = V.trees.map(([x, z], i) => ({ sp: set[i % set.length], x, y: V.DY + 0.2, s: z, h: 9, k: i * 7919 })).concat(V.parkTrees.map(([x, z, h, k]) => ({ sp: set[k % set.length], x, y: V.DY + 1.5, s: z, h, k })));
    const g = plantGroup(flora, spots, (it, q) => { q.identity(); return new THREE.Vector3(it.x, it.y, it.s); }); if (g) { C.grove = g; C.mesh.add(g); } };
  if (vesperB) { world.owner.set(vesperB, homeS); world.loose.push({ b: vesperB, x: vesper.x, z: vesper.z, r: 2800 }); }
  const VC = vesper ? vesperCity() : null;
  function vesperLift() {
    if (!vesperB || vesper.off) return null; const p = ctrl.pos, near = (q, r = 2.4) => Math.hypot(q[0] - p[0], q[2] - p[2]) < r && Math.abs(q[1] - p[1]) < 1.8;
    const db = placed.get(vesper.ship.id), dock = db && b2w(db, 3.3, db.plan.layout.deck, 48.25), plaza = vesperB.toWorld(VC.plaza[0], VC.DY, VC.plaza[1] - 2.6);
    const dir = (x, z) => { const a = vesperB.toWorld(0, 0, 0), b = vesperB.toWorld(x, 0, z); return yawOf([b[0] - a[0], b[2] - a[2]]); };
    const down = [dock && { label: 'The docks — promenade', at: [dock[0], dock[1] + 0.05, dock[2]], face: yawOf(world.fromBVec(db, 1, 0)) }, { label: 'The city deck — the spire plaza', at: [plaza[0], plaza[1] + 0.05, plaza[2]], face: dir(0, -1) }].filter(Boolean);
    if (dock && near(dock, 2.2)) return { L: { b: { label: 'the city lift' }, stops: down }, st: down[0], d: 1 };
    if (near(plaza)) return { L: { b: { label: 'the city lift' }, stops: down }, st: down[down.length - 1], d: 1 };
    for (const Lf of VC.lifts) {
      const T = VC.towers[Lf.tower], st = vesperB.toWorld(...Lf.street), rf = vesperB.toWorld(...Lf.roof);
      const stops = [{ label: 'The street', at: [st[0], st[1] + 0.05, st[2]], face: dir(0, -1) }, { label: `The roof — ${Math.round(T.top - VC.DY)} m up`, at: [rf[0], rf[1] + 0.05, rf[2]], face: dir(0, 1) }];
      if (near(st)) return { L: { b: { label: `tower ${T.id + 1}` }, stops }, st: stops[0], d: 1 };
      if (near(rf)) return { L: { b: { label: `tower ${T.id + 1}` }, stops }, st: stops[1], d: 1 };
    }
    return null;
  }
  const nearRamp = () => {
    if (ctrl.mode !== 'walk') return null;
    for (const [id, b] of placed) {
      const L = b.plan.layout, mx = (L.ramp.x0 + L.ramp.x1) / 2;
      const foot = b2w(b, mx, 0, L.ramp.z0 - 0.4), top = b2w(b, mx, L.deck, L.ramp.z1 + 0.6);
      for (const q of [foot, top]) if (Math.hypot(q[0] - ctrl.pos[0], q[2] - ctrl.pos[2]) < 1.6 && Math.abs(q[1] - ctrl.pos[1]) < 1.2) {
        const sh = shipById(id); return { sh, b, down: rampDown(sh, planet, clock.now(), player), locked: rampLocked(sh, player), inside: q === top };
      }
    }
    return null;
  };
  function rampFlow(rp) {
    if (shipIsYours(rp.sh, player)) { setRamp(store, rp.sh, !rp.down); syncShips(); ui.toast(rp.down ? 'Ramp up.' : 'Ramp down.'); return; }
    ui.toast(rp.down ? `The ${esc(rp.sh.name)} — ${esc(rp.sh.ownerName)}${rp.sh.forSale ? `, for sale: ${SHIP_PRICE} cr. Have a look inside.` : '.'}` : 'The ramp is up and locked.', rp.down ? '' : 'warn');
  }
  async function flyFlow(b) {
    const sh = shipById(b.ship.id), t = clock.now(), opts = [];
    if (shipIsYours(sh, player)) { opts.push({ a: 'launch', label: 'Take off', note: 'Space climb · Q descend · W/S thrust · A/D turn · Shift boost · E lands when you\'re down and slow' });
      const here = sh.at ? settlementNear(planet, sh.at.c[0], sh.at.c[2]) : s; if (here && marketOf(planet, here, dayIndex(planet, t)).length) opts.push({ a: 'trade', label: `Trade cargo at ${here.name}`, note: `${holdOf(sh).n} of ${holdSize(LAYOUTS[sh.model])} crates in the hold` }); }
    else {
      if (sh.forSale) opts.push({ a: 'buy', label: `Buy the ${sh.name} — ${PRICES[sh.model]} cr`, note: `You have ${player.credits ?? 0} cr`, disabled: (player.credits ?? 0) < PRICES[sh.model] });
      opts.push({ a: 'steal', label: 'Override the lockout and take off', note: `It belongs to ${esc(sh.ownerName)}. <b>That's stealing a ship.</b>` });
    }
    let pick = null;
    await modal(async () => { pick = await ui.choose({ title: `${sh.name} — helm`, sub: `${shipIsYours(sh, player) ? 'Your ship.' : esc(sh.ownerName) + '\'s ship.'} ${({ freighter: 'A cargo freighter: a high hold, a crew deck with two bunks, a two-seat flight deck.', courier: 'A small fast courier: a cabin and a two-seat cockpit.', patrol: 'Civic Security\'s patrol ship.', yacht: 'A private yacht: a lounge, a galley, a stateroom and a bridge.' })[sh.model] || 'A short-range shuttle: a cargo hold, a bunk and a galley.'}`, options: opts }); });
    if (!pick || pick.a === 'close') return;
    if (pick.a === 'trade') { await tradeFlow(sh, sh.at ? settlementNear(planet, sh.at.c[0], sh.at.c[2]) : s); return; }
    if (pick.a === 'buy') { const r = buyShip(store, sh, t); ui.toast(r.ok ? `The ${esc(sh.name)} is yours. Sit at the helm again to take off.` : r.why, r.ok ? '' : 'warn'); syncShips(); return; }
    if (pick.a === 'steal') {
      const seen = witnessesHere(), inc = stealShip(store, s, sh, t, seen); lodgeIncident(ctx, inc);
      ui.toast(`You overrode the ${esc(sh.name)}'s lockout. ${seen.length ? `<b>${seen} ${seen === 1 ? 'person' : 'people'} saw you.</b>` : 'Nobody saw you.'}`, 'bad', 8000);
    }
    takeOff(allShips(clock.now()).find(x => x.id === sh.id));
  }
  // ---- trade (gen/trade.js): crates in your ship's hold, bought where they're made, sold where they're wanted
  // ---- gangs on their corners (gen/gangs.js)
  let turfT = 0, turfWarned = null, turfTick = 0, scorchTick = 0;
  function gangTick(dt) {
    if ((turfTick -= dt) > 0 || flight || ride || !pop.gangOf) return; turfTick = 0.5;
    const t = clock.now(), hr = (t % planet.dayLength) / planet.dayLength * 24, night = hr > 20 || hr < 3.5;
    // a member's cut, once a day
    if (player.gang && player.gangTown === s.key || player.gang?.startsWith(s.key)) { const d = Math.floor(t / planet.dayLength); if (player.gangDay !== d) { if (player.gangDay != null) { const cut = 30 + (d % 5) * 12; player.credits = (player.credits ?? 0) + cut; ui.toast(`Your cut from ${esc(player.gangName)}'s business: <b>${cut} cr</b>.`, '', 5000); } player.gangDay = d; store.touchPlayer(); } }
    const G = night ? gangsOf(planet, s, pop).find(q => Math.hypot(ctrl.pos[0] - q.turf.x, ctrl.pos[2] - q.turf.z) < q.turf.r) : null;
    // Syndicate couriers can cross friendly turf after making two runs.
    const backed=G && network?.c.nation.id===townSociety(planet,s)?.nation.id &&
      (store.getDelta(network.key)?.standing?.cartel || 0)>=2;
    if (!G || player.gang === G.id || backed) { turfT = 0; return; }
    const out = G.members.filter(id => { const w = whereAt(pop, pop.byId.get(id), t); return w.activity === 'with the gang'; }); if (out.length < 2) return;
    turfT += 0.5;
    if (turfWarned !== G.id) { turfWarned = G.id; ui.toast(`<b>${esc(G.name)}</b> are out on their corner. Someone calls out: "Wrong street, friend."`, 'warn', 6000); return; }
    if (turfT > 8) { turfT = -40; const take = Math.min(player.credits ?? 0, 40 + Math.floor(Math.random() * 60)); player.credits = (player.credits ?? 0) - take; store.touchPlayer();
      store.log({ t, type: 'mugged', who: player.id, by: G.name, amount: take, town: s.name, at: [Math.round(ctrl.pos[0]), Math.round(ctrl.pos[2])] });
      ui.toast(take ? `${esc(G.name)} close round you and go through your pockets: <b>${take} cr</b> gone.` : `${esc(G.name)} close round you, find nothing worth taking, and shove you on your way.`, 'bad', 8000); hurtPlayer(take ? 6 : 12, G.name); }
  }
  // ---- soldiering (sim/front.js): enlisted with your town's nation, flown to the front in an issued fighter
  // ?auto=line: enlisted and on the line at once; a world whose nation has no war on land hands on to the next world
  function lineStart() {
    const nat = townSociety(planet, s)?.nation, F = nat && frontsOf(planet, nat).find(onLand);
    if (!F) { const n = +(params.get('planet') || 0) + 1; if (n < 24) { params.set('planet', n); ui.loading(`No war on land here: on to world ${n}…`, 0); location.replace('?' + params); } else ui.toast('No world nearby has a war on land.', 'warn'); return; }
    if (player.soldier?.nation !== nat.id) player.soldier = { nation: nat.id, rank: 0, kills: 0, since: clock.now() }; store.touchPlayer(); deployFlow(true, params.get('assault')==='mixed'?10:72);      // (the next of a line keeps the rank the regiment gave them back)      // (set down just behind your own sandbags, the fight in front of you)
  }
  async function deployFlow(foot = false, back = 150, pick = null) {
    const S = player.soldier, nat = pick?.a || townSociety(planet, s)?.nation; if (!S || !nat) return;
    const Fs = frontsOf(planet, nat); if (!Fs.length) { ui.toast('Nowhere to send you: there\'s no fighting on our borders today.', 'warn'); return; }
    if (foot) {      // a transport sets you down at your side's rally point, behind the sandbags, with your fitted gear
      const F = pick || Fs.find(onLand) || Fs[0], ux = Math.sin(F.dir), uz = Math.cos(F.dir), x = F.x - ux * back, z = F.z - uz * back;
      if (cloudW || landY(x, z) <= planet.seaLevel + 0.5) { ui.toast('The line here is over water: there\'s no fighting on foot. You could fly.', 'warn'); return; }
      arm(); player.footDuty = { x: F.x, z: F.z, rx: F.x - ux * 150, rz: F.z - uz * 150 }; store.touchPlayer();      // (rx, rz: the rally point, where the medics bring you and you're resupplied)
      { let px = x, pz = z; const q = F.town && townOfKey(planet, F.town), inB = (ax, az) => { if (!q?.buildings) return false; const [u, v] = q.toLocal(ax, az); return q.buildings.some(b => { const du = u - b.O[0], dv = v - b.O[1], lx = du * b.ex[0] + dv * b.ex[1], lz = du * b.ez[0] + dv * b.ez[1]; return lx > -2 && lz > -2 && lx < b.w + 2 && lz < b.d + 2; }); };
        for (let R = 0, k = 0; R <= 60 && inB(px, pz); k++) { if (k % 10 === 0) R += 3; px = x + Math.cos(k * 0.628 + R) * R; pz = z + Math.sin(k * 0.628 + R) * R; }      // (in a town: set down in the street, not in somebody's kitchen)
        ctrl.mode = 'walk'; ctrl.pos = [px, landY(px, pz) + 0.1, pz]; ctrl.vel = [0, 0, 0]; ctrl.facing = F.dir; cam.yaw = F.dir; }
      if(params.get('assault')==='mixed' && params.get('auto')==='line')return;
      if(store.deployment){
        const town=F.town && townOfKey(planet,F.town);
        const seat=airlift.embark(ctrl.pos,F.dir,town);
        if(seat){
          ctrl.pos=seat.pos.slice();ctrl.facing=seat.facing;
          cam.yaw=airlift.player.site.facing;cam.pitch=.17;cam.dist=cam.cur=14;
          return;
        }
      }
      ui.toast(`<b>On the line.</b> A transport drops you ${back < 120 ? 'just behind the sandbags of the' : 'at the'} ${esc(nat.name)} ${back < 120 ? 'line' : 'rally point'} with your squad and your fitted gear. Three objectives stand on the border with ${esc(F.b.name)}: hold ours, take theirs.`, '', 11000); return;
    }
    const F = Fs[0], sh = { id: 'issued:' + Math.floor(clock.now()), model: ['interceptor', 'striker', 'warden'][S.rank % 3], name: `${nat.name} ${RANKS[S.rank]} ${player.name.split(' ').pop()}`, colour: 4 };
    const x = F.x - Math.sin(F.dir) * 6000, z = F.z - Math.cos(F.dir) * 6000, y = Math.max(world.groundAt(x, z, 1e5).h, planet.seaLevel) + 900;
    flight = new Flight(world, planet, sh, [x, y, z], F.dir); flight.onGround = false; flight.vel = [Math.sin(F.dir) * 150, 0, Math.cos(F.dir) * 150]; flight.throttle = 0.7; flight.issued = { x: F.x, z: F.z };
    ctrl.mode = 'pilot'; camDist = cam.dist; cam.dist = Math.max(22, flight.L.D * 1.6); cam.pitch = 0.25; joinWar();
    ui.toast(`<b>Deployed.</b> A transport drops you at the staging field and you're in the air in a ${esc(sh.model)}, 6 km short of the ${esc(F.b.name)} line. Bring down what comes at you.`, '', 10000);
  }
  // ---- the great ships at work (gen/voyages.js): each is over this world or isn't; over it, it stands on station with its lighters going up and down,
  // or it's under way to another town or out on patrol, its decks and whoever's on them going with it; and when its stay's over it jumps, with
  // you if you're aboard
  const shipLocal = (C, p) => { const dx = p[0] - C.x, dz = p[2] - C.z, c = Math.cos(C.yaw), sn = Math.sin(C.yaw); return [dx * c - dz * sn, p[1] - C.y, dx * sn + dz * c]; };
  const shipWorld = (C, l) => { const c = Math.cos(C.yaw), sn = Math.sin(C.yaw); return [C.x + l[0] * c + l[2] * sn, C.y + l[1], C.z - l[0] * sn + l[2] * c]; };
  const inBayOf = (C, p) => { const [lx, ly, lz] = shipLocal(C, p), [mx, my, mz] = HULLS[C.model].dock; return lx > mx - C.deckD - 6 && lx < mx + 3 && ly > my - 3 && ly < my + bayOf(C.model).H + 2 && Math.abs(lz - mz) < C.deckW / 2 + 3; };
  const onHullOf = (C, p) => { const [lx, ly, lz] = shipLocal(C, p), F = HULLS[C.model]; if (C.model === 'vesper' && Math.abs(lx) < 780 && lz > -2750 && lz < 1710 && ly > 100 && ly < 900) return true;
    for (const b of F.solid) if (lx > b[0] - 1 && lx < b[3] + 1 && lz > b[2] - 1 && lz < b[5] + 1 && ly > b[1] - 1 && ly < b[4] + 2.6) return true; return false; };
  // the great ship you're aboard just now (in its decks or its bay, on its hull, in its rings or its streets), if any
  function aboardOf() {
    if (ride || dying) return null; const p = flight ? flight.pos : ctrl.pos, L = flight ? null : world.locate(...p);
    for (const C of fleet) { if (C.off || C.wreck) continue; if (Math.hypot(p[0] - C.x, p[1] - C.y, p[2] - C.z) > Math.max(C.span || 0, C.length) + 900) continue; if (L?.b?.key === C.ship.id || inBayOf(C, p) || (!flight && onHullOf(C, p))) return C; }
    if (!flight && meridian && !meridian.off && ringHere(p)) return meridian;
    return null;
  }
  const moveStruct = (b, sh) => { const town = shipTown(sh); world.removeStructure(b); const fr = frameOf(town, sh), { W, D } = b.plan.layout, cs = [[0, 0], [W, 0], [0, D], [W, D]].map(([x, z]) => [fr.O[0] + fr.ex[0] * x + fr.ez[0] * z, fr.O[1] + fr.ex[1] * x + fr.ez[1] * z]);
    b.O = fr.O; b.ex = fr.ex; b.ez = fr.ez; b.base = fr.base; b.rect = [Math.min(...cs.map(c => c[0])), Math.min(...cs.map(c => c[1])), Math.max(...cs.map(c => c[0])), Math.max(...cs.map(c => c[1]))]; b.sig = JSON.stringify([sh.at, sh.O]); world.addStructure(b, town); };
  // the ship goes to where it is now (v), and everything aboard goes with it: its decks, the ships standing in its bay, you
  function carryWith(C, v) {
    const who = aboardOf(), old = { x: C.x, y: C.y, z: C.z, yaw: C.yaw }, dyaw = v.yaw - C.yaw, move = p => shipWorld(v, shipLocal(old, p)); let any = false;
    for (const sh of ships) { if (sh.fleet || berthed(sh) || !sh.at || sh.flying || flight?.ship.id === sh.id || !inBayOf(C, sh.at.c)) continue; store.patchDelta(shipKey(sh.id), { at: { c: move(sh.at.c), facing: sh.at.facing + dyaw } }); any = true; }
    if (who === C) { if (flight) flight.pos = move(flight.pos); else { ctrl.pos = move(ctrl.pos); ctrl.facing += dyaw; cam.yaw += dyaw; } }
    C.x = v.x; C.y = v.y; C.z = v.z; C.yaw = v.yaw; seatDecks(C);
    const b = placed.get(C.ship.id); if (b) moveStruct(b, C.ship);
    // (and the craft standing in its berths: each is where its stand is now)
    for (const q of berthCraft(C)) { if (!berthed(q)) continue; const sh = ships.find(x => x.id === q.id); if (!sh) continue; sh.at = q.at; const bb = placed.get(q.id); if (bb) moveStruct(bb, sh); }
    if (any) syncShips();
  }
  // the two that people live on: their rings and their streets are there to walk only while the ship is
  function habitatOn(C, on) {
    if (C === meridian) for (const b of ringStructs.concat(ringRecs)) { world.removeStructure(b); if (on) world.addStructure(b, homeS); }
    if (C === vesper && vesperB) { const i = world.loose.findIndex(q => q.b === vesperB); if (i >= 0) world.loose.splice(i, 1); if (on) world.loose.push({ b: vesperB, x: vesper.x, z: vesper.z, r: 2800 }); else vesperStreets.update([1e9, 0, 1e9], 0, 12); vesperStreets.group.visible = on; }
  }
  const bayKey = C => 'fleet/bay:' + C.model, heard = (C, k) => { const d = Math.hypot(ctrl.pos[0] - C.x, ctrl.pos[1] - C.y, ctrl.pos[2] - C.z); if (d < 40000) { fx.shake = Math.max(fx.shake, Math.min(.18,k) * Math.max(0,1-d/2200)**2); try { sound.boom([C.x, C.y, C.z], C.length * 0.6); } catch { } } };
  // out of FTL over this world: there, all at once
  function fleetCame(C, v) {
    C.off = false; C.x = v.x; C.y = v.y; C.z = v.z; C.yaw = v.yaw; C.away = v.away; seatDecks(C); habitatOn(C, true);
    const L = store.getDelta(bayKey(C))?.list; if (L?.length) { for (const q of L) store.patchDelta(shipKey(q.id), { flying: undefined, gone: undefined, at: { c: shipWorld(C, q.l), facing: q.f + C.yaw } }); store.patchDelta(bayKey(C), { list: undefined }); }
    syncShips(); heard(C, 0.6);
  }
  // it jumps: gone from this sky. What stood in its bay went with it (it's back when the ship is); so do you, if you're aboard
  function fleetLeft(C, B) {
    const who = aboardOf(), bay = []; for (const sh of ships) { if (sh.fleet || berthed(sh) || !sh.at || sh.flying || flight?.ship.id === sh.id || !inBayOf(C, sh.at.c)) continue; bay.push({ id: sh.id, l: shipLocal(C, sh.at.c), f: sh.at.facing - C.yaw }); }
    if (who === C && !dying && !jumping) return shipJump(C, B, bay);
    C.off = C.away = true; C.jump = 0; habitatOn(C, false);
    if (bay.length) { for (const q of bay) store.patchDelta(shipKey(q.id), { flying: true, gone: C.model }); store.patchDelta(bayKey(C), { list: bay }); }
    syncShips(); heard(C, 0.35);
  }
  let tenders = [];
  function voyageTick() {
    tenders = []; if (STILL || jumping) return;
    const tau = fleetClock.now();
    for (const C of fleet) {
      if (C.wreck || docking?.C === C || fleetWar.away(C.model)) continue;
      const B = berthAt(U, C.model, tau);
      if (!inPort(B, HERE)) { if (!C.off) fleetLeft(C, B); continue; }
      const v = greatShipAt(C, C.home, voyDests, voyGround, B);
      if (C.off) fleetCame(C, v);
      else if (v.x !== C.x || v.y !== C.y || v.z !== C.z || v.yaw !== C.yaw) carryWith(C, v);
      C.away = v.away || v.jump > 0; C.jump = v.jump; C.drop = v.drop; C.phase = v.phase; C.mode = v.mode;
      if (Math.hypot(ctrl.pos[0] - C.x, ctrl.pos[2] - C.z) > 30000) continue;
      if (!v.away && !cloudW && !v.jump) { const T = v.phase === 'there' ? v.dest : { x: homeS.cx, z: homeS.cz, r: homeR }, d = Math.hypot(v.x - T.x, v.z - T.z) || 1, px = T.x + (v.x - T.x) / d * (T.r || 400), pz = T.z + (v.z - T.z) / d * (T.r || 400);
        for (const q of tendersAt(C.model, v, [px, voyGround(px, pz), pz], v.since, v.len, v.mode)) tenders.push(q); }
      if (!v.jump && !v.drop) for (const q of patrolsAt(C.model, v, tau)) tenders.push(q);
    }
  }
  const homeR = townR(homeS);
  const worldUrl = (to, hand) => { const q = new URLSearchParams(); for (const k of ['seed', 'hour', 'store']) if (params.has(k)) q.set(k, params.get(k)); if (!(to.system === 0 && to.body === 3)) { q.set('planet', to.body); q.set('system', to.system); } q.set('auto', 'arrive'); return location.pathname + '?' + q.toString() + hand; };
  const carryOf = P => ({ name: P.name, given: P.given, family: P.family, age: P.age, credits: P.credits, inventory: P.inventory, deckOrders: P.deckOrders || {}, weapon: P.weapon, skills: P.skills, hp: P.hp, fatigue: P.fatigue, hunger: P.hunger, soldier: P.soldier ? { ...P.soldier, world: P.soldier.world || WORLD.key } : null, worlds: [...new Set([...(P.worlds || []), WORLD.key])] });
  const ashore = () => { const hq = pop.buildingByKey.get(polity.security), at = hq ? b2w(hq, hq.w / 2, 0, -2) : [s.cx, s.h, s.cz]; return [at[0], s.h + 0.1, at[2]]; };      // (where you'd be on this world if you came back to it some other way)
  // the ship you're aboard goes into FTL, and you with it: the tunnel, and out of it over the world it's bound for, standing where you stood
  async function shipJump(C, B, bay) {
    jumping = true;
    const to = { system: B.port.system, body: B.port.body }, p = flight ? flight.pos : ctrl.pos, recOf = travellingShip;
    const mineQ = flight ? null : bay.find(q => { const sh = shipById(q.id); return sh && (shipIsYours(sh, player) || sh.id === visitorShip()?.id); }), own = flight ? flight.ship : mineQ ? shipById(mineQ.id) : null;
    const aboard = { model: C.model, l: shipLocal(C, p), f: (flight ? flight.facing : ctrl.facing) - C.yaw, flying: !!flight, mine: own ? { ...recOf(own), l: mineQ?.l || null, f: mineQ?.f || 0 } : null };
    let hand = ''; try { hand = ftlStash({ at: Date.now(), universe: store.meta.universe, frontier: planet.frontier, from: WORLD.key, fromName: planet.name, to, player: carryOf(player), ship: null, aboard }); } catch (e) { console.error('FTL', e); }
    paused = true; keys.clear(); ui.hush = true; window.__shipJump = { model: C.model, to };
    ftlFlash(450, 0.85); ftl = new FtlTunnel(renderer); if (C.mesh) ftl.shipBig(C.mesh, Math.max(C.length, C.span || 0)); ftl.speed = 0;
    const effect = new Promise(r => setTimeout(r, 2600)), saving = (async () => {
      try {
        const rest = bay.filter(q => q !== mineQ); if (rest.length) { for (const q of rest) store.patchDelta(shipKey(q.id), { flying: true, gone: C.model }); store.patchDelta(bayKey(C), { list: rest }); }
        if (own) { dropDelta('hold/'+own.id); if (own.id === visitorShip()?.id) { dropDelta('visitor/ship'); dropDelta(shipKey(own.id)); } else store.patchDelta(shipKey(own.id), { flying: undefined, away: true }); }
        player.piloting = null; player.aboard = null; player.berthed = null; player.pos = ashore();
        fleetClock.keep(); store.meta.gameTime = clock.now(); store.meta.realTime = Date.now(); store.touchPlayer(); store.dirty.meta = true; await store.flush();
      } catch (e) { console.warn('saving before the jump', e); }
    })();
    await Promise.race([Promise.all([effect, saving]), new Promise(r => setTimeout(r, 9000))]);
    try { sessionStorage.removeItem('orbis-ftl-pic'); sessionStorage.setItem('orbis-ftl-pic', JSON.stringify(ftl.snapshot())); } catch (e) { console.warn('ftl picture', e); }
    location.href = worldUrl(to, hand);
  }
  // out of FTL aboard: the ship's over this world now (or will be in a moment: the jump takes what it takes), and you're where you were in it
  async function arriveAboard(H) {
    const A = H.aboard, C = fleet.find(c => c.model === A.model), here = d => inPort(berthAt(U, C.model, fleetClock.now() + d), HERE);
    for (let n = 0; n < 280 && !here(0); n++) await new Promise(r => setTimeout(r, 250));
    if (!here(0)) { let d = 0; while (d < 60000 && !here(d)) d += 15; fleetClock.skew(d); }      // (the fleet's time didn't come across with you: it's taken from the ship you're in)
    voyageTick(); if (C.off) fleetCame(C, greatShipAt(C, C.home, voyDests, voyGround, berthAt(U, C.model, fleetClock.now())));
    const at = shipWorld(C, A.l), face = A.f + C.yaw; let sh = null;
    if (A.mine) { sh = shipById(A.mine.registry || A.mine.id); const park = A.flying ? { flying: true } : { flying: undefined, at: { c: shipWorld(C, A.mine.l), facing: A.mine.f + C.yaw } };
      if (!sh) { const V = { id: 'ship:visitor:' + A.mine.id.replace(/[^\w]/g, '').slice(-12), registry:A.mine.registry, model: A.mine.model, name: A.mine.name, colour: A.mine.colour, owner: 'you:' + player.id, ownerName: 'you', from: H.from };
        if (visitorShip() && visitorShip().id !== V.id) dropDelta(shipKey(visitorShip().id));
        store.patchDelta('visitor/ship', V); store.patchDelta(shipKey(V.id), park); ships = allShips(clock.now()); sh = shipById(V.id); }
      else store.patchDelta(shipKey(sh.id), { ...park, away: undefined, gone: undefined }); }
    if(sh)landManifest(sh,A.mine);
    syncShips();
    if (A.flying && sh) { const b = placed.get(sh.id); if (b) { world.removeStructure(b); placed.delete(sh.id); }
      flight = new Flight(world, planet, sh, at, face); flight.onGround = false; flight.vel = [0, 0, 0]; flight.throttle = 0; ctrl.mode = 'pilot'; camDist = cam.dist; cam.dist = Math.max(22, flight.L.D * 1.6); cam.pitch = 0.25; ctrl.pos = at.slice(); player.piloting = sh.id; }
    else { ctrl.mode = 'walk'; ctrl.pos = [at[0], at[1] + 0.05, at[2]]; ctrl.vel = [0, 0, 0]; ctrl.facing = face; cam.yaw = face; player.piloting = null; }
    player.berthed = { model: C.model, l: A.l, f: A.f }; store.touchPlayer(); window.__aboardAt = { model: C.model, at, here: HERE };
    if (ftl) { paused = true; keys.clear(); ftlOut = { t: 0, say: '' }; }
  }
  // loading where you last stood aboard one of them: it's moved on since, and you with it — to wherever over this world it is now, or to the world it's gone to
  { const Bd = player.berthed, C = Bd && !arriving && !STILL && !player.piloting ? fleet.find(c => c.model === Bd.model) : null;
    if (C) { const B = berthAt(U, C.model, fleetClock.now());
      if (inPort(B, HERE)) { const at = shipWorld(C, Bd.l); ctrl.pos = [at[0], at[1] + 0.05, at[2]]; ctrl.vel = [0, 0, 0]; ctrl.facing = Bd.f + C.yaw; cam.yaw = ctrl.facing; }
      else { const to = { system: B.port.system, body: B.port.body }; let hand = ''; try { hand = ftlStash({ at: Date.now(), universe: store.meta.universe, frontier: planet.frontier, from: WORLD.key, fromName: planet.name, to, player: carryOf(player), ship: null, aboard: { model: C.model, l: Bd.l, f: Bd.f, flying: false, mine: null } }); } catch { }
        jumping = true; player.berthed = null; player.aboard = null; player.pos = ashore(); store.touchPlayer(); fleetClock.keep(); store.flush().catch(() => { }).finally(() => { location.href = worldUrl(to, hand); }); } } }
  for (const C of fleet) if (C.off) habitatOn(C, false);
  // ---- interstellar travel: the holo map (ui/holomap.js), the jump, and coming out of it over another world
  const dropDelta = k => { const d = store.getDelta(k); if (d) store.patchDelta(k, Object.fromEntries(Object.keys(d).map(x => [x, undefined]))); };
  // Local orbital lanes. Public passengers keep a small bonded hold on this
  // world. Saving on the shuttle returns them to the same street, like the metro.
  const roomLightColour=roomLight.color.clone();
  const network=orbitalNetwork(planet,homeS,altRef);
  const quays=network && new Quays(network,scene);
  const portDesk=()=>portServices(network,planet,store,player,clock,ui,esc,sound);
  const streetBadge=p=>{
    const nation=townSociety(planet,s)?.nation;
    return nation && streetInterest(interests(planet,nation),pop,p);
  };
  let shuttle=null, passage=null;
  const orbitalBusy=()=>!!(passage||quays?.deck);
  function nearbyPort(){
    if(!flight||flight.onGround||docking||!network||flight.pos[1]-altRef<45000)return null;
    return network.ports.find(p=>distanceTo(p,flight.pos)<3200);
  }
  function boardPort(p){
    passage=null;
    flight.pos=berth(p);flight.vel=[0,0,0];flight.w=[0,0,0];
    flight.throttle=flight.delivered=0;flight.hover=0;
    flight.q=fromEuler(Math.PI,0,0);flight.syncEuler();aimDir=null;
    keys.clear();quays.board(p);sound.blip?.(360);
  }
  function leavePort(){
    quays.leave();keys.clear();
    aimDir=null;aimSt={};cam.pitch=.12;
    if(!shuttle){
      flight.q=fromEuler(0,0,0);flight.syncEuler();flight.assist=true;
      flight.vel=[0,0,12];cam.yaw=0;
      return;
    }
    flight=null;ctrl.mode='walk';ctrl.pos=shuttle.pos;ctrl.vel=[0,0,0];
    ctrl.facing=shuttle.facing;cam.dist=camDist;cam.yaw=shuttle.yaw;cam.pitch=shuttle.pitch;
    inSpace=false;shuttle=null;cockpitView=false;
    bootHold={x:ctrl.pos[0],y:ctrl.pos[1],z:ctrl.pos[2],until:performance.now()+12000};
  }
  function travelTo(p){
    if(!flight){
      shuttle={pos:ctrl.pos.slice(),facing:ctrl.facing,yaw:cam.yaw,pitch:cam.pitch};
      const ship={id:'orbital-ferry/'+player.id,model:'courier',name:'Public shuttle',colour:4};
      const start=[p.pos[0]+2800,p.pos[1]+1500,p.pos[2]+11600];
      flight=new Flight(world,planet,ship,start,Math.PI+.22);
      ctrl.mode='pilot';camDist=cam.dist;cam.dist=Math.max(23,flight.L.D*1.75);
      ctrl.pos=start.slice();cam.yaw=flight.facing;cam.pitch=.19;
      ctrl.where=null;bootHold=null;inSpace=true;cockpitView=false;
      trigger=aimBtn=aimStick=aimHeld=wantShot=false;
    }
    quays.leave();keys.clear();aimDir=null;aimSt={};
    passage=routeTo(flight.pos.slice(),p);
    flight.onGround=false;flight.w=[0,0,0];flight.hover=flight.impact=0;
    sound.blip?.(480);
  }
  function advancePassage(dt){
    const r=passage,f=flight;
    r.elapsed+=dt;
    if(r.elapsed>=r.seconds){boardPort(r.port);return;}
    const p=r.at(r.elapsed), q=r.at(r.elapsed+.06);
    f.vel=q.map((v,i)=>(v-p[i])/.06);f.pos=p;
    f.throttle=f.delivered=Math.min(.91,f.airspeed/240);
    const d=r.port.pos.map((v,i)=>v-p[i]);
    const yaw=Math.atan2(d[0],d[2]),pitch=Math.atan2(d[1],Math.hypot(d[0],d[2]));
    const err=Math.atan2(Math.sin(yaw-f.facing),Math.cos(yaw-f.facing));
    const a=1-Math.exp(-dt*3.7);
    f.q=fromEuler(f.facing+a*err,f.pitch+a*(pitch-f.pitch),f.roll-a*(f.roll+Math.max(-.32,Math.min(.32,err))));
    f.syncEuler();
  }
  async function orbitalBoard(){
    if(!network||store.deployment||sortie||dying||jumping||docking||player.custody||flight?.issued||passage)return;
    if(!flight && (ctrl.mode!=='walk'||ctrl.swimming||fieldTools.rope||gunPost||ride||tankV||railTrip||scrap||pursuit||ctrl.stun>0||
      world.locate(...ctrl.pos)?.b?.type==='ship'||aboardOf()||!ctrl.grounded||Math.hypot(ctrl.pos[0]-s.cx,ctrl.pos[2]-s.cz)>s.R+500)){
      ui.toast('Catch a public shuttle on foot in town.');return;
    }
    if(flight && !quays.deck && (flight.onGround||flight.pos[1]-altRef<5000||flight.altitude()<1500||airBattle())){
      ui.toast('Climb above 5 km and clear the fighting before engaging orbital cruise.');return;
    }
    const current=quays.deck?.p,desk=portDesk(),state=desk.state(),ferry=!!shuttle||!flight;
    const options=network.ports.filter(p=>p!==current).map(p=>({
      a:'dock',v:p.id,label:p.name+' · '+p.type,
      note:esc((flight?Math.round(distanceTo(p,flight.pos)/1000)+' km · ':'')+desk.names[p.side]+' · Exports '+goodName(p.stock)+' · Needs '+goodName(p.needs))
    }));
    if(current)options.push({a:'return',label:ferry?'Return to '+s.name:'Undock into free flight',
      note:ferry?'Your crates stay in the shuttle hold.':'E for the star chart once clear of the pier.'});
    else if(flight)options.push({a:'ftl',label:'Star chart',note:'Jump to another world'});
    let choice;
    await modal(async()=>{choice=await ui.choose({title:current?current.name+' / Departures':planet.name+' / Local orbit',
      sub:esc((ferry?'Public shuttle · Free passage · Four crates':'Flight computer · Assisted approach')+' · '+desk.issue(state))+
      '<br>'+esc(desk.assignment(state)||'Dock, then walk to a counter. Cargo on the left, local contacts on the right.'),options});});
    if(choice?.a==='return')leavePort();
    if(choice?.a==='ftl')holoFlow();
    if(choice?.a==='dock')travelTo(network.ports.find(p=>p.id===choice.v));
  }
  function portTalk(){
    const clerk=quays.clerk(),d=quays.deck;
    if(!clerk){ui.toast('Walk to the front of a counter.');return;}
    const desk=portDesk();
    modal(()=>clerk===d.actors[0]?desk.market(d.p,flight.ship,shuttle?4:holdSize(flight.L)):desk.sponsor(clerk.badge.side,clerk.person.name));
  }
  function orbitalPrompt(){
    if(passage)return '<b>'+esc(passage.port.name)+'</b>　Approach · '+(distanceTo(passage.port,flight.pos)/1000).toFixed(1)+' km · '+Math.ceil(passage.seconds-passage.elapsed)+' s';
    const d=quays.deck, clerk=quays.clerk();
    return (clerk?'<kbd>E</kbd>　'+esc(clerk.person.name+' · '+clerk.badge.title+' / '+clerk.badge.group):
      '<b>'+esc(d.p.name)+'</b>　Cargo · Delegation')+'　<kbd>O</kbd> Departures';
  }
  async function holoFlow() {
    let pick = null; await modal(async () => { pick = await openHoloMap(U, HERE, planet.frontier); });
    if (pick) await ftlJump(pick);
  }
  async function ftlJump(to) {
    if (store.deployment) { ui.toast('Return to LIFE to travel between worlds.', 'warn'); return; }
    const chart = starChart(U), J = jumpOf(chart, HERE, to), dest = chart[to.system], sh = flight.ship;
    try {
      const P = player, carry = { name: P.name, given: P.given, family: P.family, age: P.age, credits: P.credits, inventory: P.inventory, deckOrders: P.deckOrders || {}, weapon: P.weapon, skills: P.skills, hp: P.hp, fatigue: P.fatigue, hunger: P.hunger, soldier: P.soldier ? { ...P.soldier, world: WORLD.key } : null, worlds: [...new Set([...(P.worlds || []), WORLD.key])] };
      var hand = ftlStash({ at: Date.now(), universe: store.meta.universe, frontier: planet.frontier, from: WORLD.key, fromName: planet.name, to, player: carry, ship: travellingShip(sh) });
    } catch (e) { console.error('FTL', e); ui.toast(`The FTL drive won't spool: ${esc(e.message || e)}.`, 'bad', 6000); return; }
    // the jump starts the moment you engage it; what's left behind is saved while the stars stretch (and can't hold you here if the save is slow or fails)
    paused = true; keys.clear(); jumping = true; fleetClock.keep();
    ui.toast(`<b>FTL.</b> ${to.system === HERE.system ? 'In-system jump' : J.ly.toFixed(1) + ' light years'} to ${esc(dest.name)}.`, '', 4000);
    ftlFlash(450, 0.85); ftl = new FtlTunnel(renderer); ftl.ship(shipView, sh.model, sh.colour); ftl.speed = 0;
    const effect = new Promise(r => setTimeout(r, 2600)), saving = (async () => {      // (long enough to see it take hold; the rest of the way is while the next world is built)
      try {
        dropDelta('hold/'+sh.id);
        if (sh.id === visitorShip()?.id) { dropDelta('visitor/ship'); dropDelta(shipKey(sh.id)); player.piloting = null; player.pos = ctrl.pos.slice(); }     // (you take it with you: it's not parked here any more)
        else { store.patchDelta(shipKey(sh.id), { flying: undefined, away: true }); player.piloting = null; player.pos = flight.pos.slice(); }
        store.meta.gameTime = clock.now(); store.meta.realTime = Date.now(); store.touchPlayer(); store.dirty.meta = true; await store.flush();
      } catch (e) { console.warn('saving before the jump', e); }
    })();
    await Promise.race([Promise.all([effect, saving]), new Promise(r => setTimeout(r, J.secs * 1000 + 5000))]);
    const q = new URLSearchParams(); for (const k of ['seed', 'hour', 'store']) if (params.has(k)) q.set(k, params.get(k));
    if (!(to.system === 0 && to.body === 3)) { q.set('planet', to.body); q.set('system', to.system); }
    try { sessionStorage.removeItem('orbis-ftl-pic'); sessionStorage.setItem('orbis-ftl-pic', JSON.stringify(ftl.snapshot())); } catch (e) { console.warn('ftl picture', e); }      // (your ship stays on screen while the next page loads)
    q.set('auto', 'arrive'); location.href = location.pathname + '?' + q.toString() + hand;
  }
  // out of FTL: high over this world's first town, in the ship you came in
  async function arrival() {
    const H = ftlHandoff(); if (!H || H.to.system !== HERE.system || H.to.body !== HERE.body) { if (ftl) ftlOut = { t: 0, say: '' }; return; } ftlClear();
    const C = H.player; for (const k of ['name', 'given', 'family', 'age', 'credits', 'inventory', 'deckOrders', 'weapon', 'skills', 'hp', 'fatigue', 'hunger', 'worlds']) if (C[k] !== undefined) player[k] = C[k];
    if (H.aboard) { player.soldier = C.soldier && C.soldier.world === WORLD.key ? C.soldier : player.soldier?.world === WORLD.key ? player.soldier : null; return arriveAboard(H); }
    player.soldier = C.soldier && C.soldier.world === WORLD.key ? C.soldier : player.soldier?.world === WORLD.key ? player.soldier : (C.soldier ? null : player.soldier);     // (enlistment is with a nation of the world you enlisted on)
    let sh = shipById(H.ship.registry || H.ship.id);
    if (!sh) { const V = { id: 'ship:visitor:' + H.ship.id.replace(/[^\w]/g, '').slice(-12), registry:H.ship.registry, model: H.ship.model, name: H.ship.name, colour: H.ship.colour, owner: 'you:' + player.id, ownerName: 'you', from: H.from, flying: true };
      if (visitorShip() && visitorShip().id !== V.id) { const old = visitorShip(); dropDelta(shipKey(old.id)); }
      store.patchDelta('visitor/ship', V); store.patchDelta(shipKey(V.id), { flying: true }); ships = allShips(clock.now()); sh = shipById(V.id); }
    else store.patchDelta(shipKey(sh.id), { flying: true, away: undefined });
    const b = placed.get(sh.id); if (b) { world.removeStructure(b); placed.delete(sh.id); }
    landManifest(sh,H.ship);
    const [x, y, z] = arrivalAt(), f = Math.atan2(homeS.cx - x, homeS.cz - z);     // (30 km up, 26 km out, nose down at the town: the world fills the screen ahead)
    flight = new Flight(world, planet, sh, [x, y, z], f); flight.onGround = false; flight.q = fromEuler(f, -0.5, 0); flight.syncEuler(); flight.vel = [Math.sin(f) * 530, -290, Math.cos(f) * 530]; flight.throttle = 0.4;
    if (!globeView.baking) { globeView.baking = true; globeView.bake(); }      // (the world seen whole, which is what you come out looking at)
    ctrl.mode = 'pilot'; camDist = cam.dist; cam.dist = Math.max(22, flight.L.D * 1.6); cam.pitch = 0.25; ctrl.pos = [x, y, z]; joinWar(); player.piloting = sh.id; store.touchPlayer();
    const say = `<b>Out of FTL</b> over <b>${esc(planet.name)}</b>${H.to.system !== 0 || H.fromName ? `, from ${esc(H.fromName)}` : ''}. ${esc(townSociety(planet, homeS)?.nation?.name || 'Its people')} have a town below.`;
    if (ftl) { paused = true; keys.clear(); ftlOut = { t: 0, say }; } else ui.toast(say, '', 10000);
  }
  function soldierKill() { const S = player.soldier; S.kills = (S.kills || 0) + 1; const pay = 120 + 40 * S.rank; payService(store, pay); if (S.kills % 5 === 0 && S.rank < RANKS.length - 1) { S.rank++; ui.toast(`Promoted: <b>${RANKS[S.rank]}</b>.`, '', 7000); } store.touchPlayer(); if (onLine()) chud.log(`+${pay} cr`, 'you'); else ui.toast(`Kill confirmed. <b>${pay} cr</b>.`, '', 3000); }
  function endDeployment() {
    leaveWar(); flight = null; cam.dist = camDist; ctrl.mode = 'walk';
    const hq = pop.buildingByKey.get(polity.security), at = hq ? b2w(hq, hq.w / 2, 0, -2) : [s.cx, s.h, s.cz]; ctrl.pos = [at[0], s.h + 0.1, at[2]]; ctrl.vel = [0, 0, 0];
    ui.toast(`Deployment over: you hand the fighter back and a transport brings you home. <small>${RANKS[player.soldier.rank]} · ${player.soldier.kills || 0} kills</small>`, '', 8000);
  }
  function travellingShip(sh) {
    return {id:sh.id,registry:sh.registry || sh.id,model:sh.model,name:sh.name,colour:sh.colour,
      cargo:freightManifest(store.getDelta('hold/'+sh.id)?.goods,holdSize(LAYOUTS[sh.model]))};
  }
  function landManifest(sh,record){
    if(record.cargo)store.patchDelta('hold/'+sh.id,{goods:freightManifest(record.cargo,holdSize(LAYOUTS[sh.model]))});
  }
  function holdOf(sh) { const H = store.getDelta('hold/' + sh.id) || { goods: {} }; H.n = Object.values(H.goods).reduce((a, b) => a + b, 0); return H; }
  async function tradeFlow(sh, town) {
    let note = '';
    await modal(async () => {
      for (;;) {
        const day = dayIndex(planet, clock.now()), H = holdOf(sh), cap = holdSize(LAYOUTS[sh.model]), soc = townSociety(planet, town), opts = [];
        const policy=network && network.c.nation.id===soc?.nation.id ? portDesk().state().policy : null;
        const M=marketOf(planet,town,day,policy);
        for (const g of M) { opts.push({ a: 'buy', v: g.good, label: `Buy a crate of ${g.name.toLowerCase()} — ${g.buy} cr`, note: g.made ? `made here: cheap` : 'shipped in', disabled: (player.credits ?? 0) < g.buy || H.n >= cap }); if (H.goods[g.good]) opts.push({ a: 'sell', v: g.good, label: `Sell a crate of ${g.name.toLowerCase()} — ${g.sell} cr`, note: `${H.goods[g.good]} in the hold` }); }
        for (const [g, n] of Object.entries(H.goods)) if (n && !M.some(q => q.good === g)) { const [, sp] = priceAt(planet, town, g, day, policy); opts.push({ a: 'sell', v: g, label: `Sell a crate of ${goodName(g).toLowerCase()} — ${sp} cr`, note: `${n} in the hold · nobody makes it here` }); }
        const r = await ui.choose({ title: `${town.name} — freight market`, sub: `${esc(soc?.industryLabel ? town.name + ' lives by ' + soc.industryLabel : '')}. You have ${player.credits ?? 0} cr. Hold: ${H.n} of ${cap} crates.${policy==='union'?' Open berths · 10% off local exports.':policy==='state'?' Fleet levy · 10% duty on imports.':''}${note ? ' ' + note : ''}`, options: opts });
        if (!r || r.a === 'close') break;
        const [bp, sp] = priceAt(planet, town, r.v, day, policy);
        if (r.a === 'buy') { player.credits -= bp; H.goods[r.v] = (H.goods[r.v] || 0) + 1; note = `Bought a crate of ${goodName(r.v).toLowerCase()}.`; }
        else { player.credits = (player.credits ?? 0) + sp; H.goods[r.v]--; if (!H.goods[r.v]) delete H.goods[r.v]; note = `Sold a crate of ${goodName(r.v).toLowerCase()} for ${sp} cr.`; }
        store.patchDelta('hold/' + sh.id, { goods: { ...H.goods } }); store.touchPlayer();
        if (r.a === 'sell') store.log({ t: clock.now(), type: 'trade', who: player.id, good: r.v, price: sp, town: town.name });
      }
    });
  }
  function takeOff(sh) {
    const b = placed.get(sh.id); if (b) { world.removeStructure(b); placed.delete(sh.id); }
    const { c, facing } = centreOf(shipTown(sh), sh);
    launch(store, sh); setRamp(store, sh, false);
    ships = allShips(clock.now());
    flight = new Flight(world, planet, shipById(sh.id), c, facing);
    // in a great ship's bay: nose to its doors (a ship set down facing the back wall, as they used to be, can't get out)
    const bay = (strikeView?.deck ? [strikeView.C] : []).concat(fleet).find(C => !C.away && Math.hypot(c[0] - C.x, c[1] - C.y, c[2] - C.z) < Math.max(C.span || 0, C.length) * 0.6);
    if (bay) { const out = bay.ship.at.facing + Math.PI; flight.q = fromEuler(out, 0, 0); flight.syncEuler(); }
    ctrl.mode = 'pilot'; camDist = cam.dist; cam.dist = Math.max(22, flight.L.D * 1.6); cam.pitch = 0.25;
    joinWar();

  }
  // ---- docking with one of the great ships: E near one and the ship flies itself in — out to the line of the bay, along it, in through the
  // mouth, and down onto the hangar deck. It's flown, not jumped, and once started it can't be broken off.
  let docking = null;
  const DOCK_CRUISE = 85, DOCK_BRAKE = 9;      // m/s it flies the approach at; m/s² it sheds speed at
  // in a fight in the air (a sortie on, a dreadnought overhead, or enemy craft within 6 km): the great ships don't open their bays to anyone
  function airBattle() { if (sortie || strikeView) return true; const p = flight?.pos; if (!p) return false; for (const c of war.craft) if (c.alive && !c.fixed && c.side === 'raider' && Math.hypot(c.f.pos[0] - p[0], c.f.pos[1] - p[1], c.f.pos[2] - p[2]) < 6000) return true; return false; }
  function dockTarget() {
    if (!flight || docking) return null; let best = null, bd = 1500;
    // (in a fight in the air the fleet's bays are shut; the dreadnought's own stands open for its fighters the whole time it hangs there)
    for (const C of (airBattle() ? [] : fleet.filter(C => !fleetWar.away(C.model) && !C.away)).concat(strikeView?.deck ? [strikeView.C] : [])) { const at = C.ship.at, fx = Math.sin(at.facing), fz = Math.cos(at.facing), m = [at.c[0] - fx * C.deckD / 2, at.c[1], at.c[2] - fz * C.deckD / 2], d = Math.hypot(flight.pos[0] - m[0], flight.pos[1] - m[1], flight.pos[2] - m[2]), near = Math.max(0, Math.hypot(flight.pos[0] - C.x, flight.pos[1] - C.y, flight.pos[2] - C.z) - (C.span || C.length) * 0.55), q = Math.min(d, near * 2.5 + 200); if (q < bd) { bd = q; best = { C, d }; } }     // (near the hull anywhere counts, not just near the bay's mouth: on a ship five kilometres long you can be beside it and a long way from its door)
    return best;
  }
  function startDock(C) {
    const L = flight.L, H = L.H ?? L.ceiling + 1, at = C.ship.at, lay = LAYOUTS[C.ship.model], mouth = lay.doors[0], hole = mouth.height ?? 6.6;
    if (L.W > mouth.width - 2 || L.D > 40 || H > hole - 0.2) { ui.toast(`The ${esc(flight.ship.name)} won't fit through the ${esc(C.name)}'s bay doors.`, 'warn', 4000); return; }
    const fx = Math.sin(at.facing), fz = Math.cos(at.facing), D = C.deckD, R0 = lay.rooms[0], zl = Math.max(R0.rect[1] + L.D / 2 + 8, (R0.rect[1] + R0.rect[3]) / 2 - 2);
    const deckY = at.c[1] + lay.deck, yIn = deckY + Math.min(0.45, (hole - H) / 2);      // (through the middle of the doors, not the ceiling over them)
    const P = (z, y = yIn) => [at.c[0] + fx * (z - D / 2), y, at.c[2] + fz * (z - D / 2)];
    // the way: from where you are, on round onto the bay's line a long way out, down it, in through the doors, to the spot to set down
    const here = flight.pos.slice(), sp = Math.max(8, flight.airspeed), dir = sp > 9 ? flight.vel.map(v => v / flight.airspeed) : flight.fwd;
    // coming in fast it flies on ahead first, braking, and only turns for the bay once it's down to a speed it can turn and stop from (never straight at the bay at full speed)
    const run = Math.max(Math.min(260, sp * 3), sp > DOCK_CRUISE ? (sp * sp - DOCK_CRUISE * DOCK_CRUISE) / (2 * DOCK_BRAKE) + 120 : 0), long = run > 260, dy = long ? Math.max(0, dir[1]) : dir[1];      // (a long run-on is flown level or climbing, not on down a dive)
    const lead = [here[0] + dir[0] * run, here[1] + dy * run, here[2] + dir[2] * run];
    if (long) for (const k of [0.25, 0.5, 0.75, 1]) lead[1] = Math.max(lead[1], Math.max(world.groundAt(here[0] + dir[0] * run * k, here[2] + dir[2] * run * k, 1e5).h, planet.seaLevel) + 150);
    const far = P(-420, yIn + 40), mid = P(-150, yIn + 6), near = P(-30), inside = P(zl);
    const clear = pts => { for (let i = 0; i < pts.length; i += 3) { const q = pts[i]; if (fleetContact(strikeView ? fleet.concat(strikeView.C) : fleet, q[0], q[1], q[2], Math.max(4, L.W * 0.6))) return false; } return true; };
    let route = null;
    for (const h of [0, 150, 400, 800, 1300, 1800]) {
      const ld = [lead[0], lead[1] + h * 0.5, lead[2]], ctl = h ? [here, ld, [ld[0], Math.max(ld[1], C.y + h), ld[2]], [far[0], C.y + h, far[2]], far] : [here, lead, far];
      const curve = spline(ctl.concat([mid, near, inside]));
      const outside = curve.filter(q => q.s < curve.find(c => c.u >= ctl.length + 1 - 1e-6)?.s);     // (in the dock's own approach the hull's shape doesn't apply: the doorway is the gap in it)
      if (clear(outside) || h === 1800) { route = curve; break; }
    }
    const sIn = route.find(q => Math.hypot(q.p[0] - near[0], q.p[2] - near[2]) < 3)?.s ?? route[route.length - 1].s * 0.95, sMid = route.find(q => Math.hypot(q.p[0] - mid[0], q.p[2] - mid[2]) < 6)?.s ?? sIn * 0.8;
    docking = { C, route, s: 0, v: sp, sIn, sMid, end: route[route.length - 1].s, f: at.facing, settle: false, deckY, roll: flight.roll, pitch: flight.pitch, facing: flight.facing };
    flight.throttle = 0.3;
    ui.toast(`Docking with the ${esc(C.name)}. The ship's flying itself in.`, '', 4000);
  }
  // a smooth way through points (centripetal Catmull-Rom), as points every ~2 m with the distance along it: [{ p, s, u }]
  function spline(pts) {
    const out = [], ext = [pts[0].map((v, i) => 2 * v - pts[1][i]), ...pts, pts[pts.length - 1].map((v, i) => 2 * v - pts[pts.length - 2][i])];
    let s = 0, prev = null;
    for (let k = 1; k < ext.length - 2; k++) {
      const [p0, p1, p2, p3] = [ext[k - 1], ext[k], ext[k + 1], ext[k + 2]], d = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
      const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), n = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]) / 2));
      for (let j = 0; j <= n; j++) {
        if (j === 0 && k > 1) continue;
        const t = t1 + (t2 - t1) * j / n, L = (a, b, ta, tb) => a.map((v, i) => v * (tb - t) / (tb - ta) + b[i] * (t - ta) / (tb - ta));
        const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3), B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3), p = L(B1, B2, t1, t2);
        if (prev) s += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]); out.push({ p, s, u: k - 1 + j / n }); prev = p;
      }
    }
    return out;
  }
  function stepDock(dt) {
    const d = docking, R = d.route, p = flight.pos;
    if (!d.settle) {
      // speed: up to a cruise, easing down so it reaches the line slow, creeps in through the doors, stops on the spot
      const left = d.end - d.s, cap = d.s > d.sIn ? 4 : d.s > d.sMid ? 16 : DOCK_CRUISE, want = Math.min(cap, Math.sqrt(0.36 + 2 * 2.2 * Math.max(0, left)), d.s < d.sMid ? Math.sqrt(16 * 16 + 2 * 3 * Math.max(0, d.sMid - d.s)) : 99);
      // the brakes: hard (air brakes and reverse thrust), and harder still if that's what it takes to be down to speed where the way says so — it never arrives still moving fast
      const need = (v1, dist) => d.v > v1 ? (d.v * d.v - v1 * v1) / (2 * Math.max(0.5, dist)) : 0, brake = Math.max(DOCK_BRAKE, need(0.6, left), d.s < d.sMid ? need(16, d.sMid - d.s) : 0, d.s < d.sIn ? need(4, d.sIn - d.s) : 0);
      d.v += Math.max(-brake * dt, Math.min(3 * dt, want - d.v)); d.s = Math.min(d.end, d.s + Math.max(0.3, d.v) * dt);
      let i = R.findIndex(q => q.s >= d.s); if (i < 1) i = 1; const a = R[i - 1], b = R[i], k = (d.s - a.s) / Math.max(1e-6, b.s - a.s);
      const q = a.p.map((v, j) => v + (b.p[j] - v) * k), T = b.p.map((v, j) => v - a.p[j]), tl = Math.hypot(...T) || 1;
      flight.vel = T.map(v => v / tl * d.v); p[0] = q[0]; p[1] = q[1]; p[2] = q[2];
      // the attitude a pilot would fly it with: nose along the way, banked into the turn, nose up or down with the climb; level and square to the bay at the end
      const hd = d.s > d.sMid ? d.f : Math.atan2(T[0], T[2]), turn = Math.atan2(Math.sin(hd - d.facing), Math.cos(hd - d.facing)), rate = Math.max(-0.5, Math.min(0.5, turn * 1.5));
      d.facing += rate * dt; const bank = d.s > d.sMid ? 0 : Math.max(-0.55, Math.min(0.55, Math.atan(-d.v * rate / 9.81))), climb = d.s > d.sIn ? 0 : Math.max(-0.3, Math.min(0.3, Math.asin(T[1] / tl) * 0.8));
      d.roll += (bank - d.roll) * Math.min(1, dt * 1.8); d.pitch += (climb - d.pitch) * Math.min(1, dt * 1.5);
      flight.hover = d.s > d.sMid ? 0.6 : 0; flight.throttle = d.s > d.sMid ? 0 : 0.35;
      if (d.s >= d.end - 0.01 && d.v < 0.8) d.settle = true;
    } else {           // over the spot: let it down onto the gear, slowing as it nears the deck
      const fx = Math.sin(d.f), fz = Math.cos(d.f), a = flight.L.D * 0.32, b = flight.L.W * 0.3, g = Math.max(...[[a, b], [a, -b], [-a, b], [-a, -b]].map(([u, v]) => world.groundAt(p[0] + fx * u - fz * v, p[2] + fz * u + fx * v, p[1] - 0.3).h));     // (the deck under it, not the deck over it)
      const vy = Math.min(1.0, 0.12 + (p[1] - g) * 0.9); p[1] = Math.max(g, p[1] - vy * dt); flight.vel = [0, -vy, 0]; flight.hover = 0.4;
      // turned round on the spot first, nose to the doors, so that it leaves the way it came in (a ship set down facing the back wall can't get out)
      const fOut = d.f + Math.PI, err = Math.atan2(Math.sin(fOut - d.facing), Math.cos(fOut - d.facing)); d.facing += Math.sign(err) * Math.min(Math.abs(err), dt * 0.6); d.roll *= 1 - Math.min(1, dt * 3); d.pitch *= 1 - Math.min(1, dt * 3);
      if (Math.abs(err) > 0.03) p[1] = Math.max(p[1], g + 0.6);      // (held clear of the deck while it turns)
      if (p[1] <= g + 0.002 && Math.abs(err) <= 0.03) { flight.vel = [0, 0, 0]; flight.onGround = true; flight.hover = 0; flight.throttle = 0; docking = null; ui.toast(`Down in the ${esc(d.C.name)}'s bay. <kbd>E</kbd> to shut down and step out.`, '', 5000); }
    }
    flight.q = fromEuler(d.facing, d.pitch, d.roll); flight.w = [0, 0, 0]; flight.syncEuler(); flight.onGround = !docking;
  }
  function setDown() {
    const why = flight.landingProblem();
    if (why) { ui.toast(`Can't land: ${why}.`, 'warn', 2500); return; }
    const sh = flight.ship;
    land(store, sh, flight.pos, flight.facing); setRamp(store, sh, false);
    leaveWar(); flight = null; cam.dist = camDist; syncShips();
    const b = placed.get(sh.id), a = b.plan.anchors.find(x => x.kind === 'pilot');
    ctrl.mode = 'walk'; ctrl.seatAt(b2w(b, a.x, a.y, a.z), toWorldDir(b, a.facing), 'sit', b2w(b, a.x, b.plan.layout.deck, a.z - 0.8));
   
  }
  let bootJoin = false;
  if (player.piloting) { // you were flying when you left: you're still at the helm
    const sh = shipById(player.piloting);
    if (sh?.flying && sh.at) { const b = placed.get(sh.id); if (b) { world.removeStructure(b); placed.delete(sh.id); } flight = new Flight(world, planet, sh, sh.at.c, sh.at.facing); flight.onGround = false; ctrl.mode = 'pilot'; cam.dist = 30; bootJoin = true; }     // (into the air war once it's there: it's set up further on)
  }

  // ---- people: the one in front of you, and talking to them (sim/processes/talk.js)
  const personAhead = () => {
    let best = null, bd = 2.6;
    for (const a of agents) {
      if (String(a.id).startsWith('tr:')) continue;
      const dx = a.pos[0] - ctrl.pos[0], dz = a.pos[2] - ctrl.pos[2], d = Math.hypot(dx, dz);
      if (d < bd && Math.abs(a.pos[1] - ctrl.pos[1]) < 1.5 && (dx * Math.sin(ctrl.facing) + dz * Math.cos(ctrl.facing)) / (d || 1) > 0.2) { bd = d; best = a; }
    }
    return best;
  };
  const nameFor = p => known(store, p.id) || relation(p.id) ? p.name : p.age < 16 ? 'a child' : p.age > 64 ? 'an older ' + genderOf(p) : 'a stranger';
  let dialogue=null;
  function frameSpeaker() {
    const actor=crowd.cast.assigned.get(dialogue.id)?.actor;
    if (!actor?.visible) return;
    const head=actor.getObjectByName('head');
    const focus=head.getWorldPosition(new THREE.Vector3());
    const facing=actor.rotation.y, sn=Math.sin(facing), cs=Math.cos(facing);
    const portrait=innerWidth<=700;
    const span=portrait ? .59 : .53;
    dialogue.focus ??= focus.clone();
    dialogue.focus.lerp(focus,1-Math.exp(-dialogue.dt*4));
    focus.copy(dialogue.focus);
    camera.position.set(focus.x+sn*span+cs*.063,focus.y+.103,focus.z+cs*span-sn*.063);
    focus.y+=portrait ? -.104 : .004;
    camera.lookAt(focus);
    if (!portrait) camera.rotateY(-Math.atan(camera.aspect*.219));
    camera.updateMatrixWorld();
    avatar.object.visible=false;
  }
  async function talkFlow(a) {
    if (a.duel || a.clip?.box || a.activity==='in a scuffle') {
      ui.toast('They’re in a fight. Try again once it’s over.');
      return;
    }
    const p = a.person;
    if (a.pose === 'lie') { ui.toast(`${esc(nameFor(p))} is asleep.`); return; }
    const badge=streetBadge(p);
    const local=network && network.c.nation.id===townSociety(planet,s)?.nation.id;
    const said = []; let n = 0, deployAfter = false;
    voices.stop();
    dialogue={id:a.id,pos:a.pos.slice(),dt:0,elapsed:0};
    let question=null, tips=0;
    const answer=key=>{
      question=followUp(key);
      say(p.given,streetLines[key]);
    };
    const say = (who, line) => { if (who !== 'You') voices.say(p,line); said.push(`<p><b>${esc(who)}:</b> ${esc(line)}</p>`); };
    try { await modal(async () => {
      for (;;) {
        const t = clock.now(), met = known(store, p.id) || !!relation(p.id);
        const opts = [];
        if(badge)opts.push({a:'influence',label:'Ask about '+badge.group,note:esc(badge.title)});
        if (question) opts.push({a:'follow',label:question[0]});
        opts.push({a:'news',label:'What’s happening in town?'},{a:'tips',label:'Any local tips?'});
        if(a.seg?.place?.friend) opts.push({a:'break',label:'Waiting for someone?'});
        if (!met) opts.push({ a: 'intro', label: 'Introduce yourself' });
        if(met) opts.push({a:'work',label:'What do you do?'},{a:'home',label:'Do you live nearby?'},{a:'family',label:'How’s the family?'});
        opts.push({a:'chat',label:'How’s your day going?'},{a:'way',label:'Can you point me somewhere?'});
        const crew = pop.gangOf?.(p.id);      // a gang's boss can let you in (gen/gangs.js)
        if (crew && crew.boss === p.id && player.gang !== crew.id) opts.push({ a: 'join', label: `Ask to run with ${crew.name}`, note: player.gang ? 'You\'d be leaving your own crew.' : 'Their turf is yours to walk; there\'s a cut in it. The law won\'t like it.' });
        if (crew && player.gang === crew.id) opts.push({ a: 'leave', label: `Walk away from ${crew.name}` });
        const pj = p.job && pop.jobById.get(p.job), natHere = townSociety(planet, s)?.nation, atWar = natHere && frontsOf(planet, natHere).length;
        if (pj?.title === 'Security chief' && atWar && !player.soldier) opts.push({ a: 'enlist', label: `Enlist with ${natHere.name}`, note: `At war with ${frontsOf(planet, natHere).map(F => F.b.name).join(' and ')}. Paid for every kill.` });
        if (pj?.title === 'Security chief' && player.soldier && !store.deployment) {
          opts.push({ a: 'deploy', label: 'WAR · Fly a fighter', note: 'Deploy as a new pilot with your loadout.' });
          opts.push({ a: 'deployfoot', label: 'WAR · Join an infantry squad', note: 'Deploy as a new soldier with your loadout.' });
        }
        const r = await ui.choose({ conversation:true, title: met ? p.name : nameFor(p)[0].toUpperCase() + nameFor(p).slice(1), sub: `${p.age} · ${esc(a.activity)}${relation(p.id) ? ' · ' + relation(p.id) : ''}${said.length ? '<div class="talk">' + said.slice(-1).join('') + '</div>' : ''}`, options: opts });
        if (r.a === 'close') break;
        if(r.a==='influence'){
          if(local){
            const desk=portDesk();
            say(p.given, desk.brief(badge.side));
            await desk.sponsor(badge.side,p.name);
          }else say(p.given,'I work with '+badge.group+'. This town answers to '+townSociety(planet,s).nation.name+'.');
          continue;
        }
        if (r.a==='follow' && question) { answer(question[1]); continue; }
        question=null;
        if (r.a==='break') { answer('meeting'); continue; }
        if (r.a==='tips') { answer(localTip(p.id,tips++)); continue; }
        if (r.a==='news') {
          const visits=voices.visits.get(p.id)||0;
          answer(opening(p.id,streetTopic(t),solarHour(planet,t),visits));
          voices.visits.set(p.id,visits+1);
          continue;
        }
        const reticent = !met && r.a !== 'intro' && r.a !== 'chat' && r.a !== 'way';
        if (r.a === 'enlist') { player.soldier = { nation: natHere.id, rank: 0, kills: 0, since: t }; store.touchPlayer(); store.log({ t, type: 'enlisted', who: player.id, nation: natHere.name }); say(p.given, `Welcome to the ${natHere.name} forces, ${RANKS[0].toLowerCase()}. Report to me when you're ready to go to the front.`); continue; }
        if (r.a === 'deploy') { deployAfter = 'air'; break; }
        if (r.a === 'deployfoot') { deployAfter = 'foot'; break; }
        if (r.a === 'join') { if (!met || (player.credits ?? 0) < 50) { say(p.given || 'They', !met ? 'Who are you? Get lost.' : 'Come back with something to show. Fifty, say.'); continue; } player.credits -= 50; player.gang = crew.id; player.gangName = crew.name; player.gangDay = null; store.touchPlayer(); store.log({ t, type: 'joined_gang', who: player.id, gang: crew.name, town: s.name }); say(p.given, `Fifty. Fine. You're with ${crew.name} now. Our corner's your corner.`); continue; }
        if (r.a === 'leave') { player.gang = null; store.touchPlayer(); say(p.given, 'Your choice. Don\'t come round the corner after dark.'); continue; }
        if (r.a === 'intro') { introduce(store, p, t); say('You', `I'm ${player.given || player.name.split(' ')[0]}.`); say(p.given, `${p.given}. ${p.given === player.given ? 'Same as you!' : 'Nice to meet you.'}`); continue; }
        if (reticent) { say(p.given || 'They', "Sorry — do I know you?"); continue; }
        talked(store, p);
        if (r.a === 'work') say(p.given, workLine(pop, p));
        if (r.a === 'home') say(p.given, homeLine(pop, p));
        if (r.a === 'family') say(p.given, familyLine(pop, p));
        if (r.a === 'chat') say(met ? p.given : 'They', smallTalk(pop, store, p, t, weatherAt(planet, t, ctrl.pos), a.activity, n++));
        if (r.a === 'way') {
          const dests = directionsFrom(pop, polity, player, p);
          const w = await ui.choose({ title: 'Directions', sub: 'Where to?', options: dests.map((d, i) => ({ a: 'go', v: String(i), label: d.label[0].toUpperCase() + d.label.slice(1), note: `${Math.round(Math.hypot(d.pos[0] - ctrl.pos[0], d.pos[2] - ctrl.pos[2]))} m` })) });
          if (w.a === 'go') { const d = dests[+w.v]; player.waypoint = { x: d.pos[0], y: d.pos[1], z: d.pos[2], label: d.label }; store.touchPlayer(); say(met ? p.given : 'They', 'That way — I\'ve pointed it out.'); }
        }
      }
    }); } finally {
      dialogue=null;
      voices.stop();
      voices.quietUntil=clock.now()+8;
    }
    if (deployAfter) {
      const zone = warZones().zones.find(z => z.kind === 'front' && z.kinds.some(k => k.key === deployAfter && k.ok));
      if (!zone) return ui.toast('No front is available for this assignment.', 'warn');
      await insert({ zone, kind: deployAfter });
    }
  }


  // ---- you can be hurt too: health heals over a day or so; at nothing you go down
  player.hp ??= 100;
  let lastShotAt = -1e9, hitUntil = -1e9; const landSafeAt = performance.now() + 4000;   // (not for falling into the world on loading)
  const fleeing = new Map();     // id → { pos, until }: bystanders running from gunfire
  function clearShot(a, b) { const n = 10; for (let i = 1; i < n; i++) { const f = i / n; if (world.solidAt(a[0] + (b[0] - a[0]) * f, a[1] + 1.3 + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, 0.05)) return false; } return true; }
  function showShot(from, to) {
    const g = tracer.geometry.attributes.position; g.setXYZ(0, ...toRender(...from)); g.setXYZ(1, ...toRender(...to)); g.needsUpdate = true; tracer.material.opacity = 0.9;
    flash.position.set(...toRender(...from)); flash.intensity = 25;
  }
  function scare(at, t) { const witness=agents.find(a=>a.person && !a.bKey && a.pose!=='lie' && !fleeing.has(a.id) && Math.hypot(a.pos[0]-ctrl.pos[0],a.pos[2]-ctrl.pos[2])<14 && Math.hypot(a.pos[0]-at[0],a.pos[2]-at[2])<40);
    if (witness && t>=voices.nextWarning) { voices.play(witness.person,'get_down',.7,witness.pos); voices.nextWarning=t+8; }
    for (const a of agents) { if (String(a.id).startsWith('tr:') || a.pose === 'lie') continue; if (Math.hypot(a.pos[0] - at[0], a.pos[2] - at[2]) < 40 && !fleeing.has(a.id)) fleeing.set(a.id, { pos: a.pos.slice(), until: t + 25 + Math.random() * 15 }); } }
  function hurtPlayer(dmg, by, from = null) {
    if (protectedPlayer()) return;
    if (tankV) { armor.damage(tankV, dmg * 2.5, by, from ? [tankV.pos[0] - from[0], 0, tankV.pos[2] - from[2]] : null); return; }      // (in your tank, it takes it)
    const line = fighting(); hurtT = performance.now() / 1000; let shielded = false;
    if (line && shield > 0) { const take = Math.min(shield, dmg); shield -= take; dmg -= take; shielded = dmg <= 0; if (shield <= 0) sound.shieldDown(); }
    if (from) { let a = cam.yaw - Math.atan2(from[0] - ctrl.pos[0], from[2] - ctrl.pos[2]); a = Math.atan2(Math.sin(a), Math.cos(a)); chud.hurt(a, shielded); }
    sound.hurt(shielded); fx.shake = Math.max(fx.shake, shielded ? 0.15 : 0.35); if (!shielded) avatar.flinch?.(/punch|fist|beat|gang|crew|thug/i.test(by || '') ? 'punch' : null);
    if (dmg <= 0 || dying) return;
    const hp0 = player.hp; player.hp = Math.max(0, player.hp - dmg); store.touchPlayer();
    if (!line) ui.toast(`You're hit${by ? ` — ${esc(by)}` : ''}. <small>${Math.round(player.hp)}% health</small>`, 'bad', 2500);
    if (player.hp > 0) return;
    const t = clock.now();
    // whether it's the end (sim/lineage.js): overkill, left on the field, or worn out by old wounds
    { const near = (side, r) => infantry.F ? infantry.men.filter(M => M.hp > 0 && M.side === side && Math.hypot(M.pos[0] - ctrl.pos[0], M.pos[2] - ctrl.pos[2]) < r).length : 0;
      const F = fate(player, hp0, dmg, { line, arrested: !!(pursuit && pursuit.state !== 'return'), foesNear: near('theirs', 25), friendsNear: near('ours', 15) });
      if (F.dead && window.ORBIS.mortal !== false) { dieFlow(by, F.why, from); return; } }
    if (pursuit && pursuit.state !== 'return') {          // shot down by the law: you wake in their cell
      const cell = arrest(ctx, t, { resisted: true, by: pursuit.person.name });
      player.inventory = inventoryOf(player).filter(x => ITEMS[x.id].cat !== 'weapon'); player.weapon = null;
      ctrl.pos = cell.pos.slice(); ctrl.vel = [0, 0, 0]; pursuit.end('caught', t); doorView.refresh(store, planet, t);
      ui.toast(`You go down. You wake up in the ${esc(polity.securityName)} cell, patched up, your weapons gone.`, 'bad', 12000);
    } else if (player.footDuty && infantry.F) {           // down on the line: the medics carry you back behind it
      const R = player.footDuty; ctrl.pos = [R.rx, landY(R.rx, R.rz) + 0.1, R.rz]; ctrl.vel = [0, 0, 0]; clock.advance(planet.dayLength / 48);
      ui.toast('You go down. Medics drag you back to the rally point and patch you up.', 'bad', 9000); kit();
    } else {                                              // anything else: you come round where you fell, an hour later
      clock.advance(planet.dayLength / 24); ui.toast('You go down. You come round an hour later, hurting.', 'bad', 9000);
    }
    player.hp = 35; player.fatigue = Math.min(1, player.fatigue + 0.4); store.touchPlayer(); proned = false; crouched = false; ctrl.stun = Math.max(ctrl.stun || 0, 3.2);      // (you come round on the ground, and get up off it)
  }
  // ---- going down for good (sim/lineage.js fate): it ends the deployment, not you. You're carried out; what you did is told and paid for; you
  // come round at home with everything you own (game/service.js), and the front door is where you go from there.
  async function dieFlow(by, why, from = null) {
    if (protectedPlayer()) return; dying = true; paused = true; keys.clear(); document.exitPointerLock?.();
    // how you go down (the recorded takes): shot from in front, from behind, or anything else (a blast, a crash)
    { let kind = 'dying'; if (from && !/blast|explosion|grenade|shell|crash|fall|landing|fire/i.test(by || '')) { const a = Math.atan2(from[0] - ctrl.pos[0], from[2] - ctrl.pos[2]) - ctrl.facing; kind = Math.cos(a) > 0 ? 'death_front' : 'death_back'; }
      proned = false; crouched = false; avatar.die?.(kind, undefined, 0, landing(player.id + '/' + clock.now(), kind)); }
    const t = clock.now(), P = player, here = currentTown?.s || s, rec = recordOf(store.meta, store.savedPlayer.name); rec.falls = (rec.falls || 0) + 1;
    store.log({ t, type: 'player_fell', name: P.name, character: P.id, cause: by || 'wounds', settlementName: here.name });
    sound.hurt?.(false); fx.shake = 1; avatar.object.visible = true;
    // what you were in the middle of is told, and paid, all the same
    let last = null, deployed = false;
    if (sortie) { const st = sortie.stats('died'); last = skyRenown(st); deployed = true; sortie.end(); sortieHud.classList.add('hidden'); addDeed(store.meta, { t, who: P.name, area: 'sky', what: `went down over ${run?.town || here.name}${st.kills ? `, ${st.kills} shot down first` : ''}`, renown: last.total }); sortie = null; run = null; }
    else if (groundRun) { const st = { kills: (P.soldier?.kills || 0) - groundRun.kills0, taken: groundRun.taken }; last = groundRenown(st); deployed = true; addDeed(store.meta, { t, who: P.name, area: 'ground', what: `went down on the line against ${groundRun.front}${st.kills ? `, ${st.kills} of theirs put down first` : ''}`, renown: last.total }); groundRun = null; }
    const pay = deployed ? payOf(last) : 0; payService(store, pay);
    await new Promise(r => setTimeout(r, store.deployment ? 1100 : 3200));
    const tier = tierOf(rec.renown);
    if (store.deployment) {
      ui.showHud(false);
      store.meta.gameTime = t; store.meta.realTime = Date.now();
      store.dirty.meta = true;
      await store.flush();
      exiting = true;
      const action = await report({ title:'Soldier lost', fallen:true, sub:P.name + ' · ' + (by || 'wounds'),
        record:rec, after:tier, pay, parts:last?.parts, total:last?.total, repeat:recent && recent.id!=='dread' });
      dying = false;
      sortie = groundRun = run = null;
      return afterAction(action);
    }
    await ui.fallen({ name: P.name, cause: by || 'wounds', place: here.name, planet: planet.name, parts: last?.parts || [], total: last?.total || 0, pay, deployed, falls: rec.falls, standing: `${tier.name}, ${rec.renown} standing.` });
    // home, mended, some hours on; nothing you own is lost
    try { const hb = homeS.buildings.find(b => b.key === P.home), ds = hb ? doorstep(homeS, hb, buildingPlan(planet, homeS, hb)) : null; if (ds) { P.pos = ds.pos.slice(); P.facing = ds.facing; } } catch (e) { console.warn('home', e); }
    P.hp = 100; P.wounds = 0; P.fatigue = 0.2; P.footDuty = null; P.custody = null;
    clock.advance(planet.dayLength / 4);
    store.meta.gameTime = clock.now(); store.meta.realTime = Date.now(); store.meta.fell = { at: Date.now(), pos: P.pos };
    P.piloting = P.berthed = P.aboard = P.helming = null;
    store.dirty.player = true; store.dirty.meta = true;
    exiting = true;
    try { await store.flush(); } catch (e) { console.warn('saving the fall', e); }
    // Deep space and moving interiors still need to restore the surface scene.
    if (inSpace || quays.deck || passage || docking || ftl) { running = false; location.reload(); return; }
    clearDuty();
    ctrl.pos = P.pos.slice(); ctrl.facing = cam.yaw = P.facing || 0;
    dying = false;
    return returnArmoury();
  }
  // ---- violence (sim/processes/combat.js): what's in your hand, and what happens when you use it
  let lastAttack = -1e9, bladeRecovery = -1e9;
  // a fight on foot: the trigger held, sighting down the gun (aimK eases in), how far the shots wander now (bloom), your issued shield, your grenades
  let recoilDebt = 0, lastBackSaid = -1e9;      // (how far the kick has put the muzzle up: most of it settles back once you stop firing, as a held gun does)
  let trigger = false, wantShot = false, aimHeld = false, aimK = 0, gunK = 0, bloom = 0, lastFired = -1e9, hurtT = -1e9, shield = 0, nades = 0, shotsHeard = 0, lastHeard = 0;
  // the sight: how far in it's zoomed (the wheel changes it), your breath (held, the sight steadies, for a few seconds), the way it wanders
  let proned = false, proneK = 0, lastStun = 0;      // prone (X on foot): down on your front behind the rifle
  let crouched = false, crouchK = 0, rockets = 0, tankV = null, zoomBy = {}, breath = 1, gasp = 0, holding = false, swayT = 0, sway = [0, 0];
  let SHIELD = 60; const baseFov = camera.fov;      // (SHIELD: what your armour's cell holds, game/service.js; set when you kit up)
  const scoped = () => aimK > 0.5 && (!!tankV || heldRanged() && !flight && !ride && ctrl.mode === 'walk' && avatar.weaponReady?.(player.weapon) !== false);
  const fireControl = new FireControl(), trails = new RoundTrails(scene,toRender);
  const zoomRange = () => tankV ? [2, 8, 3.5] : opticLimits(WEAPONS[player.weapon]);
  const zoomNow = () => { const k = tankV ? 'tank' : player.weapon, [, , d] = zoomRange(); return zoomBy[k] ?? d; };
  cam.onWheel = dy => { if (!scoped()) return false; const k = tankV ? 'tank' : player.weapon, [lo, hi] = zoomRange(); zoomBy[k] = Math.max(lo, Math.min(hi, zoomNow() * (dy > 0 ? 1 / 1.25 : 1.25))); return true; };
  const heldRanged = () => { const id = player.weapon && inventoryOf(player).some(x => x.id === player.weapon) ? player.weapon : null; return !!(id && WEAPONS[id]?.ranged); };
  const onLine = () => !!(player.footDuty && infantry.F && ctrl.mode === 'walk' && !flight && !ride);
  const aboardDread = () => !!strikeView?.board && !flight && !ride && strikeView.board.inside(ctrl.pos), fighting = () => onLine() || aboardDread();      // (in a fight on foot: the line, or the decks of a dreadnought you've boarded)
  // kitted from what you're fitted out with (game/service.js): your armour's shield, what's on your belt; arm(): its weapons in your hands
  const kit = () => { const F = fitted(kitOf(store.meta, player.inventory)); SHIELD = F.shield; shield = SHIELD; nades = F.nades; rockets = F.rockets; };
  const arm = () => { const F = fitted(kitOf(store.meta, player.inventory)); for (const id of F.weapons) if (!inventoryOf(player).some(q => q.id === id)) giveItem(player, id); player.weapon = F.hand; store.touchPlayer(); kit(); return F; };
  // the carbine's underslung launcher: an anti-armour round where you're looking
  function fireLauncher(what = 'rocket', weapon = null) {      // (what: sim/armor.js LAUNCH — a shoulder launcher's own round, or the underslung one's rocket)
    if (rockets <= 0) { sound.blip(260); return; }
    const o = camera.position.clone(), dir = new THREE.Vector3(); camera.getWorldDirection(dir); const wo = [o.x + origin[0], o.y + origin[1], o.z + origin[2]];
    const from = [ctrl.pos[0] + Math.sin(cam.yaw) * 0.7, ctrl.pos[1] + 1.42, ctrl.pos[2] + Math.cos(cam.yaw) * 0.7], to = [wo[0] + dir.x * 400, wo[1] + dir.y * 400, wo[2] + dir.z * 400];
    rockets--;
    for (const lateral of weapon?.effect?.type === 'salvo' ? [-1,0,1] : [0]) {
      const goal = [to[0]+lateral*8*dir.z,to[1]+Math.abs(lateral)*1.6,to[2]-lateral*8*dir.x];
      armor.launch(what,from,goal,'ours','player',scoped()?.0015:.008,weapon?.round);
    }
    sound.rocket(from); lastFired = performance.now() / 1000;
    cam.pitch = Math.max(-0.9, cam.pitch - 0.035); fx.shake = Math.max(fx.shake, 0.25); for (let i = 0; i < 6; i++) fx.smoke([ctrl.pos[0] - Math.sin(cam.yaw) * (0.8 + i * 0.3), ctrl.pos[1] + 1.3, ctrl.pos[2] - Math.cos(cam.yaw) * (0.8 + i * 0.3)], 0.6, [0, 0], 0.5, 0.35);
  }
  // a tank of your own side: climb in (E beside it), and out again
  // the heavy gun on an objective your side holds (sim/infantry.js): the use key puts you behind it, and again (or walking off) takes you off it
  const EMPLACED = { name: 'Heavy gun', dmg: 58, reach: 240, every: 0.085, ranged: true, spread: 0.014, energy: true, emplaced: true };
  let gunPost = null;
  function gunToggle() {
    if (gunPost) { gunPost.gun.you = false; gunPost = null; return true; }
    if (!infantry.F || flight || ride || tankV || ctrl.mode !== 'walk' || dying) return false;
    const side = player.soldier && nationsOf(planet)[player.soldier.nation] === infantry.F.a ? 'ours' : null; if (!side) return false;
    const O = infantry.mountGun({ pos: ctrl.pos, side }); if (!O) return false; gunPost = O; crouched = false; proned = false; ui.toast('You\'re on the gun.', '', 2500); return true;
  }
  function gunTick() {
    const O = gunPost; if (!O) return; const G = O.gun;
    if (!infantry.F || !G.you || G.out > 0 || O.owner !== 'ours' || dying || keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD')) { G.you = false; gunPost = null; return; }
    const seat = infantry.at(O.a - 0.9, O.s + 2.4); ctrl.pos = [seat[0], seat[1] + 0.02, seat[2]]; ctrl.vel = [0, 0, 0]; G.yaw = cam.yaw; G.firedT = performance.now() / 1000 - lastAttack < 0.06 ? infantry.t : G.firedT;
  }
  function tankToggle() {
    if (tankV) { leaveTank(); return true; }
    if (!onLine()) return false;
    const V = armor.list.filter(V => !V.dead && V.side === 'ours' && V.crew === 'ai' && armor.inHull(V, ctrl.pos[0], ctrl.pos[2], 2.2)).sort((a, b) => Math.hypot(a.pos[0] - ctrl.pos[0], a.pos[2] - ctrl.pos[2]) - Math.hypot(b.pos[0] - ctrl.pos[0], b.pos[2] - ctrl.pos[2]))[0]; if (!V) return false;
    armor.board(V); tankV = V; aimHeld = aimBtn = aimStick = false; trigger = false; aimK = 0; chud.log(`You climb into the ${V.T.name}`, 'you'); sound.clink(V.pos); cam.yaw = V.turret; return true;
  }
  function leaveTank() {
    const V = tankV; if (!V) return; armor.leave(V); tankV = null; aimHeld = aimBtn = aimStick = false; trigger = false; aimK = 0;
    const rx = Math.cos(V.facing), rz = -Math.sin(V.facing), x = V.pos[0] + rx * (V.T.W / 2 + 1.0), z = V.pos[2] + rz * (V.T.W / 2 + 1.0); ctrl.pos = [x, landY(x, z) + 0.05, z]; ctrl.vel = [0, 0, 0]; ctrl.mode = 'walk';
  }
  // where you're looking from the tank, out to 600 m: the ground, a hull, else far off
  function tankAim() {
    const o = camera.position.clone(), dir = new THREE.Vector3(); camera.getWorldDirection(dir); const wo = [o.x + origin[0], o.y + origin[1], o.z + origin[2]], d3 = [dir.x, dir.y, dir.z];
    let best = 600; const h = armor.onRay(wo, d3, best, tankV); if (h) best = h.along;
    for (let d = 4; d < best; d += d < 60 ? 1 : 3) if (landY(wo[0] + d3[0] * d, wo[2] + d3[2] * d) > wo[1] + d3[1] * d) { best = d; break; }
    return [wo[0] + d3[0] * best, wo[1] + d3[1] * best, wo[2] + d3[2] * best];
  }
  const canUseTools = () => !airlift.player && (!pilot || pilot.phase==='flying') && !dying && !flight && !ride && !railTrip && !tankV && !gunPost && !bootHold && !tiltIn &&
    ctrl.mode === 'walk' && !ctrl.swimming && !(ctrl.stun > 0);
  const toolView = new ToolView(scene, toRender);
  const fieldTools = new FieldTools(world, {
    tell: text => ui.toast(text, '', 2100),
    click: (p,kind) => sound.tool(p,kind),
    throw: () => avatar.throwIt?.() || 0,
    puff: p => { fx.smoke(p, .8); sound.tool(p,'smoke'); },
    blast: ({ b, p }) => {
      const q = world.townOf(b);
      if (!q?.buildings?.includes(b) || !strikeBuilding(q, b, p, 2.4, true)) return;
      sound.boom(p, 18);
      fx.sparks(p, 24, 6);
      fx.shake = Math.max(fx.shake, tremor(ctrl.pos,p,.13,45));
      const d = Math.hypot(...p.map((x,i) => x-ctrl.pos[i]));
      if (d < 3.5) hurtPlayer(45*(1-d/3.5), 'a breaching charge');
    }
  });
  function throwGrenade() {
    if (nades <= 0) { sound.blip(260); return; }
    const o = camera.position.clone(), dir = new THREE.Vector3(); camera.getWorldDirection(dir); const wo = [o.x + origin[0], o.y + origin[1], o.z + origin[2]], h = Math.hypot(dir.x, dir.z) || 1;
    // where it comes down: where you're looking, if that's the ground within a throw, else as far as the angle you're looking up throws it
    let reach = Math.max(8, Math.min(32, 18 + dir.y * 45)); for (let d = 2; d < 40; d += 0.5) { const x = wo[0] + dir.x * d, y = wo[1] + dir.y * d, z = wo[2] + dir.z * d; if (y <= landY(x, z) + 0.2) { reach = Math.min(32, Math.hypot(x - ctrl.pos[0], z - ctrl.pos[2])); break; } }
    nades--; const to = [ctrl.pos[0] + dir.x / h * reach, 0, ctrl.pos[2] + dir.z / h * reach];
    // the throw first (the wind-up), the grenade away when the hand lets it go
    const rel = avatar.throwIt?.() || 0; lastFired = performance.now() / 1000;
    setTimeout(() => { infantry.throwYours([ctrl.pos[0] + Math.sin(ctrl.facing) * 0.4, ctrl.pos[1] + (crouched ? 1.3 : 1.8), ctrl.pos[2] + Math.cos(ctrl.facing) * 0.4], to); sound.clink(ctrl.pos); }, rel * 1000);
  }
  const bodies = [];                 // the dead, where they fell: { id, person, pos, facing, until }
  const downAt = new Map();          // someone knocked down stays where they fell: id → { pos, facing }
  const tracer = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0 }));
  tracer.frustumCulled = false; scene.add(tracer);
  const flash = new THREE.PointLight(0xffd090, 0, 9, 2); scene.add(flash);
  // ---- laying hands on the city (sim/mayhem.js)
  const knownName = p => p ? (known(store, p.id) ? p.name : nameFor(p)) : 'them';
  // the plan window at this point in a town or walk-in building's wall: bodies go through those
  function planWindowAt(x, y, z) {
    for (const b of world.near(x, z)) {
      if (b.type === 'ship') continue;
      const [lx, lz] = world.toB(b, x, z), { plan } = world.colliders(b), ly = y - world.baseOf(b);
      if (!world.inside(b, lx, lz, 0.6)) continue;
      for (const wl of plan.walls) {
        if (!wl.exterior) continue;
        const alongX = wl.z0 === wl.z1, c = alongX ? lz - wl.z0 : lx - wl.x0, a = alongX ? lx : lz;
        if (Math.abs(c) > 0.6) continue;
        for (const o of wl.openings) if (o.kind === 'window' && a >= o.a && a <= o.b && ly - wl.k * plan.H >= o.y0 - 0.3 && ly - wl.k * plan.H <= o.y1 + 0.3) return { b, k: wl.k, o };
      }
    }
    return null;
  }
  const mayhemHooks = {
    windowAt: (x, y, z) => planWindowAt(x, y, z),
    onGlass: (win, b2, t) => { ui.toast(`Glass goes everywhere — ${esc(b2.name || 'someone')} goes through the window.`, 'bad', 4000); mayhem.crime(t, 'threw someone through a window', 1.2, b2.pos); },
    onHit: (b2, v, t) => hurtBody(b2, v, t),
    onLand: (b2, v, t, sp) => hurtBody(b2, Math.max(v, sp * 0.7), t),
  };
  function hurtBody(b2, v, t) {
    if (v < 5) return;
    if (b2.person) {          // one of the town's people: this goes through the town's law
      const p = b2.person, W = v > 17 ? 'carbine' : v > 8 ? 'pistol' : 'fists', here = world.locate(...b2.pos), seen = residents.witnesses(t, b2.pos, here?.b?.key || null, here?.k ?? null).filter(w => w.id !== p.id);
      const res = strike(ctx, p, W, t, seen); if (res.incident) lodgeIncident(ctx, res.incident);
      ui.toast(res.killed ? `<b>${esc(p.name)}</b> is dead.` : `${esc(knownName(p))} hits hard. <small>${Math.round(res.hp)}% health</small>`, 'bad', 4000);
      if (res.killed) { bodies.push({ id: p.id, person: p, pos: b2.pos.slice(), facing: b2.facing, until: t + planet.dayLength / 24 }); b2.until = 0; }
    } else if (v > 16 && !b2.dead) { b2.dead = true; mayhem.crime(t, 'killed someone', 4, b2.pos); ui.toast(`${esc(b2.name || 'They')} didn't survive that.`, 'bad', 5000); }
  }
  function stepMayhem(dt) {
    const t = clock.now(); mayhem.stepBodies(dt, t, mayhemHooks);
    mayhem.stepOfficers(dt, t, ctrl, {
      armed: () => (player.weapon && inventoryOf(player).some(x => x.id === player.weapon)) || t - lastShotAt < 30,
      watchHere: () => { let w = null; sitesNear(planet, ctrl.pos[0], ctrl.pos[2], 200, S => { if (!w && (S.guarded || S.items.some(i => /^gb_(cottage|tenement|inn)_/.test(i.k))) && Math.hypot(S.x - ctrl.pos[0], S.z - ctrl.pos[2]) < S.clear + 60) w = S; }); return w; },
      onCop: (n, local) => { if (n === 1) ui.toast(local ? `<b>The watch from ${esc(local.label)}</b> is coming for you.` : `<b>${esc(cityView.city.name)} Security</b> is coming for you.`, 'bad', 7000); },
      shoot: (o, d) => { if (obscured(fieldTools.clouds,o.pos,ctrl.pos,1.4,1.2)) return; const hit = Math.random() < Math.max(0.12, Math.min(0.8, 1 - d / 40)) * (ctrl.speed > 3 ? 0.6 : 1); showShot([o.pos[0], o.pos[1] + 1.4, o.pos[2]], [ctrl.pos[0] + (hit ? 0 : (Math.random() - 0.5) * 3), ctrl.pos[1] + 1.2, ctrl.pos[2] + (hit ? 0 : (Math.random() - 0.5) * 3)]); if (hit) { hurtPlayer(14 + Math.random() * 8, 'a Security officer'); if (player.hp <= 36 && mayhem.officers.length) cityArrest(); } },
      caught: (o, local) => local ? watchArrest(local) : cityArrest(),
    });
  }
  // Caught by a village's watch: no cells out here. They take your weapons and what you owe, and let you know you're not welcome.
  function watchArrest(S) {
    const t = clock.now(), h = mayhem.heat(t), fine = Math.round(40 + h * 60); mayhem.officers = []; player.heat = null; player.credits = (player.credits ?? 0) - fine;
    player.inventory = inventoryOf(player).filter(x => ITEMS[x.id].cat !== 'weapon'); player.weapon = null; store.touchPlayer();
    store.log({ t, type: 'watch_arrest', fine, by: player.id, byName: player.name, site: S.label });
    ui.toast(`<b>The watch</b> has you. They take your weapons and <b>${fine} cr</b> for the damage, and tell you to clear out of ${esc(S.label)}.`, 'bad', 11000);
  }
  // Caught by the city's law: a night in their cells, the fines out of your account, your weapons gone.
  function cityArrest() {
    const t = clock.now(), h = mayhem.heat(t), fine = Math.round(150 + h * 180); mayhem.officers = []; player.heat = null; player.credits = (player.credits ?? 0) - fine;
    player.inventory = inventoryOf(player).filter(x => ITEMS[x.id].cat !== 'weapon'); player.weapon = null; player.hp = Math.max(player.hp, 40); store.touchPlayer();
    store.log({ t, type: 'city_arrest', fine, by: player.id, byName: player.name, city: cityView.city.name });
    clock.advance(planet.dayLength / 6); ctrl.vel = [0, 0, 0];
    ui.toast(`<b>${esc(cityView.city.name)} Security</b> has you. Four hours in their cells, <b>${fine} cr</b> in fines, your weapons gone.`, 'bad', 12000);
  }
  let cameraImpulse = 0;
  const worldAudio=new WorldAudio(sound,world);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function impactFeedback(pos, strength, fall = false, weapon='fists') {
    sound.contact(pos, strength, fall, weapon);
    const distance = Math.hypot(pos[0] - ctrl.pos[0], pos[1] - ctrl.pos[1], pos[2] - ctrl.pos[2]);
    if (!reducedMotion.matches && distance < 8) cameraImpulse = Math.max(cameraImpulse, strength * (1 - distance / 8));
  }
  function specialHits(w,id,damage,first,point,axis,remaining,board){
    if(!w.effect?.count || (!board&&!infantry.F))return;
    const clear=board?(a,b)=>!board.blocked(board.toLocal(a),board.toLocal(b)):
      (a,b)=>infantry.blockAt(a,b)==null;
    for(const hit of links(w,first,point,axis,remaining,board?.men||infantry.men,clear)){
      const {from,to,m,scale}=hit;
      const dmg=Math.round(damage*scale);
      const impulse=[to[0]-from[0],to[2]-from[2]];
      const length=Math.hypot(...impulse)||1;
      const direction=impulse.map(v=>v/length);
      if(!board)infantry.hooks.impact(m,{from,to},id,dmg);
      const killed=board?board.hurt(m,dmg,direction,'body'):infantry.hurt(m,dmg,'player',direction,null,'body');
      trails.show(w.effect.type,from,to,false,true);
      fx.sparks(to,5,2);
      if(killed)chud.hit(true);
    }
  }

  // Poll at instrument rate. An intervening wall wins over a distant target.
  let scanAt=-Infinity,reading=null,measuredWith=null;
  function measure(w){
    const now=performance.now();
    if(w===measuredWith && now<scanAt)return reading;
    measuredWith=w;
    scanAt=now+115;
    const o=fromRender(...camera.position.toArray()),axis=camera.getWorldDirection(new THREE.Vector3()).toArray();
    let d=world.rayHard(o,axis,w.reach,.22,1.2)??w.reach;
    if(infantry.F){
      d=infantry.coverOnRay(o,axis,d)?.along??d;
      d=armor.onRay(o,axis,d)?.along??d;
      d=infantry.onRay(o,axis,d)?.along??d;
    }
    d=strikeView?.board?.onRay(o,axis,d)?.along??d;
    reading=d>=w.reach?'> '+w.reach+' m':Math.round(d)+' m';
    return reading;
  }

  function attack() {
    if (fieldTools.rope || ctrl.swimming || airlift.player) return;
    if (paused || ctrl.mode !== 'walk' || ride || flight) return;
    const id = player.weapon && inventoryOf(player).some(x => x.id === player.weapon) ? player.weapon : 'fists', W = gunPost ? EMPLACED : WEAPONS[id];
    if (!tankV && !gunPost && avatar.weaponReady?.(id === 'fists' ? null : id) === false) {
      wantShot = !!W.ranged;
      return;
    }
    // a long gun at your side comes up to the shoulder first; the round goes when it's there (a click while it's coming up still fires, then)
    if (W.ranged && !tankV && !gunPost && gunK < (W.two ? 0.8 : 0.84)) { wantShot = true; return; } wantShot = false;
    const now = performance.now() / 1000; if (now - lastAttack < W.every) return; lastAttack = now;
    const t = clock.now(); if (W.ranged) { lastShotAt = t; scare(ctrl.pos, t); fauna?.scare(ctrl.pos[0], ctrl.pos[2], W.reach); }
    if (W.launcher && !gunPost) { fireLauncher(W.launcher,W); avatar.fired?.(); return; }      // (a shoulder launcher: its round flies and bursts, sim/armor.js; nothing is hit by pulling the trigger)
    let target = null, hitPoint = null, round = null;
    // a long gun with an enemy close enough to touch, and you not sighting: the bayonet, not a shot (the recorded take)
    if (W.ranged && W.two && !aimHeld && infantry.F) { const fx = Math.sin(ctrl.facing), fz = Math.cos(ctrl.facing);
      const M = infantry.men.find(M => M.hp > 0 && M.side === 'theirs' && Math.hypot(M.pos[0] - ctrl.pos[0], M.pos[2] - ctrl.pos[2]) < 2.2 && ((M.pos[0] - ctrl.pos[0]) * fx + (M.pos[2] - ctrl.pos[2]) * fz) > 0.4);
      if (M) { avatar.melee?.(player.weapon); setTimeout(() => { if (M.hp > 0 && Math.hypot(M.pos[0] - ctrl.pos[0], M.pos[2] - ctrl.pos[2]) < 2.6) { const k = infantry.hurt(M, 95, 'player', [fx, fz]); chud.hit(k); sound.hit(k); chud.log(k ? 'Bayonet' : 'Bayonet: he\'s still up', 'you'); } }, 380); return; } }
    if (!W.ranged) {
      if (W.form === 'blade') bladeRecovery = t + 1.1;
      let bd = W.reach + 0.4;
      for (const a of agents) {
        if (String(a.id).startsWith('tr:') || bodies.some(b => b.id === a.id)) continue;
        const dx = a.pos[0] - ctrl.pos[0], dz = a.pos[2] - ctrl.pos[2], d = Math.hypot(dx, dz);
        if (d < bd && Math.abs(a.pos[1] - ctrl.pos[1]) < 1.4 && (dx * Math.sin(ctrl.facing) + dz * Math.cos(ctrl.facing)) / (d || 1) > 0.5) { bd = d; target = a; }
      }
      const victim=infantry.F&&infantry.men.filter(m=>m.hp>0&&m.side==='theirs')
        .map(m=>({m,d:Math.hypot(...m.pos.map((v,i)=>v-ctrl.pos[i]))}))
        .filter(({m,d})=>d<bd&&((m.pos[0]-ctrl.pos[0])*Math.sin(ctrl.facing)+(m.pos[2]-ctrl.pos[2])*Math.cos(ctrl.facing))>.3)
        .sort((a,b)=>a.d-b.d)[0]?.m;
      if(victim){
        const touch=strike=>{
          if(!victim.hp||dying||paused||!clearShot(ctrl.pos,victim.pos)||infantry.near(ctrl.pos,victim.pos)>W.reach+.35)return false;
          if(strike)infantry.hooks.impact(victim,strike,id,W.dmg);
          if(W.effect?.type==='arc')specialHits(W,id,W.dmg,victim,[victim.pos[0],victim.pos[1]+1,victim.pos[2]],null,0,null);
          const kill=infantry.hurt(victim,W.dmg,'player',[Math.sin(ctrl.facing),Math.cos(ctrl.facing)],W.form==='maul'?'hammer':null);
          chud.hit(kill);sound.contact(victim.pos,1,kill,id);return true;
        };
        if (infantryView.field?.slots.has(victim.id)) touch.model=()=>infantryView.field?.slots.get(victim.id)?.actor;
        sound.swing(null,id);avatar.melee?.(id,touch);return;
      }
      const contact = target && (strike => {
        const current = agents.find(agent => agent.id === target.id);
        if (!current || ctrl.mode !== 'walk' || flight || ride || dying || ctrl.stun > 0 || paused ||
          bodies.some(b => b.id === current.id) || Math.hypot(...current.pos.map((v, i) => v - ctrl.pos[i])) > W.reach + 0.4 ||
          !clearShot(ctrl.pos, current.pos)) return false;
        if (strike?.wound) {
          leaveWound(crowd.cast.assigned.get(current.id)?.actor, current.person, strike.wound);
          fx.splatter(fromRender(...strike.wound.p), strike.wound.d);
        }
        strikeResident(current, id, clock.now());
        impactFeedback(current.pos, 0.98,false,id);
        return true;
      });
      if (contact && crowd.cast.assigned.has(target.id)) contact.model = () => crowd.cast.assigned.get(target.id)?.actor;
      sound.swing(null,id);
      const queued = avatar.melee?.(id, contact);
      if (!avatar.melee) avatar.punch?.();
      if (target) {
        if (!queued) contact();
        return;
      }
      const beast = !target && fauna?.inReach(ctrl.pos[0], ctrl.pos[1], ctrl.pos[2], ctrl.facing, W.reach);
      if (beast) { fauna.hurt(beast, W.dmg); return; }
    } else {
      // a shot along the line of sight (camera centre), with a little spread; walls stop it
      const o = camera.position.clone(), dir = new THREE.Vector3(); camera.getWorldDirection(dir);
      round=fireControl.fire(W,now);
      const spr = round.focus ? 0 : (scoped() ? W.spread * 0.08 * (ctrl.speed > 0.6 ? 4 : 1) + bloom * 0.45 : W.spread * (1 - 0.65 * aimK) * (ctrl.speed > 2.5 ? 1.6 : 1) + bloom) * (crouched && ctrl.speed < 0.6 ? 0.7 : 1); dir.x += (Math.random() - 0.5) * spr * 2; dir.y += (Math.random() - 0.5) * spr * 2; dir.normalize();
      const wo = [o.x + origin[0], o.y + origin[1], o.z + origin[2]];
      // what's in the way stops it: the land, walls, cars, stones, trees, rocks (CollisionWorld.hardAt)
      let wall = world.rayHard(wo, [dir.x, dir.y, dir.z], W.reach, 0.15, 1.2) ?? W.reach;
      if (tiltIn) wall = Math.min(wall, world.rayHard(tiltIn.dk.toLevel(wo), tiltIn.dk.vecTo([dir.x, dir.y, dir.z]), W.reach, 0.15, 1.2) ?? W.reach);      // (aboard a wreck: its bulkheads stop a round)
      try { shotGlass(wo, [wo[0] + dir.x * wall, wo[1] + dir.y * wall, wo[2] + dir.z * wall]); } catch (e) { console.warn(e); }
      let best = wall;
      for (const a of agents) {
        if (String(a.id).startsWith('tr:') || bodies.some(b => b.id === a.id)) continue;
        const lying = a.pose === 'lie' || isDown(store, a.id, t);
        for (const hy of lying ? [0.2] : [0.5, 1.0, 1.45]) {          // body points: legs, chest, head
          const px = a.pos[0] - wo[0], py = a.pos[1] + hy - wo[1], pz = a.pos[2] - wo[2], along = px * dir.x + py * dir.y + pz * dir.z;
          if (along < 0.5 || along > best) continue;
          const off = Math.hypot(px - dir.x * along, py - dir.y * along, pz - dir.z * along);
          if (off < (lying ? 0.45 : 0.3) * (W.wide || 1)) { best = along; target = a; }
        }
      }
      // Resolve occlusion before applying damage. Cover, a parked vehicle
      // and a nearer combatant can each intercept the same line of fire.
      const axis=dir.toArray(), board=strikeView?.board;
      const list=[];
      for (const v of vehicles) {
        if (ride?.v.id===v.id)continue;
        const D=wrecks.get(v.id);
        list.push({id:v.id,v,T:typeOf(v),pos:D?D.pos:v.pos});
      }
      for (const D of wrecks.list.values()) if (!D.ride && D.kind!=='ship' && !vehicles.some(v=>v.id===D.id))
        list.push({id:D.id,D,T:D,pos:D.pos});
      const vehicle=shotVehicles(wo,axis,best,W,list);
      if(vehicle)best=vehicle.along;
      const hull=infantry.F && armor.onRay(wo,axis,best);
      if(hull)best=hull.along;
      const sandbags=infantry.F && infantry.coverOnRay(wo,axis,best);
      if(sandbags)best=sandbags.along;
      const limit=best;
      const assist=W.emplaced?0:(W.zoom>=8?.001:W.every<.3?.0035:.0025)*(scoped()?.5:1);
      const man=infantry.F && infantry.onRay(wo,axis,best,assist,W.reach*.8);
      if(man)best=man.along;
      const marine=board && board.onRay(wo,axis,best,assist,W.reach*.8);
      if(marine)best=marine.along;
      const beast=fauna?.onRay(wo,axis,best);
      if(beast)best=beast.along;
      hitPoint=wo.map((v,i)=>v+axis[i]*best);
      if(infantry.F)infantry.heard(wo,axis,best);
      if(board)board.heard(wo);
      const hit=marine||man;
      if(beast){
        target=null;
        fauna.hurt(beast.A,round.damage);
        sound.hit(false,hitPoint);
      }else if(hit){
        target=null;
        const {M,head,part}=hit;
        if(M.hp>0){
          if(!marine)infantry.hooks.impact(M,{from:wo,to:hitPoint},id,round.damage);
          const dmg=round.damage*(head?1.8:1);
          const kill=marine?board.hurt(M,dmg,[dir.x,dir.z],part):infantry.hurt(M,dmg,'player',[dir.x,dir.z],null,part);
          chud.hit(kill,head);sound.hit(kill,hitPoint);if(head)sound.head(hitPoint);
          specialHits(W,id,round.damage,M,hitPoint,axis,limit-best,marine?board:null);
        }
      }else if(sandbags){
        target=null;fx.dust(hitPoint,6,[.62,.56,.44]);
      }else if(hull){
        target=null;
        armor.damage(hull.V,round.damage*(hull.V.kind==='tank'?.02:.08),'player',axis);
        fx.sparks(hitPoint,7,4);
      }else if(vehicle){
        target=null;
        const D=vehicle.D||crashRec(vehicle.id,vehicle.v,vehicle.T);
        wrecks.shot(D,round.damage,toLocal(D,...hitPoint),dirLocal(D,...axis));
        fx.sparks(hitPoint,8,4);
      }
      const solid=best<W.reach;
      if(solid && !target && !beast && !hit) sound.impact(hitPoint,id,
        hull||vehicle?'steel':sandbags?'soil':'concrete');
      if(W.effect?.type==='plasma' && solid && !hit && !target && !beast){
        // Burst on the near face so the obstacle itself still blocks splash.
        specialHits(W,id,round.damage,null,hitPoint.map((v,i)=>v-axis[i]*.24),axis,0,board);
      }
      const g=tracer.geometry.attributes.position,hp=toRender(...hitPoint);
      const muzzle=!gunPost && avatar.muzzle?.();
      const hand=muzzle?muzzle.toArray():toRender(ctrl.pos[0]+Math.sin(ctrl.facing)*.5,ctrl.pos[1]+1.35,ctrl.pos[2]+Math.cos(ctrl.facing)*.5);
      if(W.effect||W.energy){
        trails.show(W.effect?.type,fromRender(...hand),hitPoint,round.boost,false,solid?W.effect?.radius:0);
        if(solid&&W.effect?.type==='plasma')fx.sparks(hitPoint,14,3);
      }else{
        g.setXYZ(0,...hand);g.setXYZ(1,...hp);g.needsUpdate=true;tracer.material.opacity=.9;
      }
      flash.position.set(...hand); flash.intensity = 25;
      // the kick: the muzzle climbs (less with it to your eye), and the next shots wander further until you let it settle
      { const kick = (0.008 + Math.random() * 0.006) * (1 - 0.35 * aimK) * (crouched || proned ? 0.75 : 1); cam.pitch = Math.max(-0.9, cam.pitch - kick); recoilDebt += kick; } cam.yaw += (Math.random() - 0.5) * 0.005; bloom = Math.min(W.spread * 2.5, bloom + W.spread * 0.4);
      sound.shot(null, { id: gunPost ? 'heavy' : id, energy: !!W.energy }); fx.shake = Math.max(fx.shake, 0.1); lastFired = performance.now() / 1000; avatar.fired?.();
    }
    if (!target) {       // no one there: a passer-by in the city, a window, whatever's in the way
      const fx = Math.sin(ctrl.facing), fz = Math.cos(ctrl.facing), at = hitPoint || [ctrl.pos[0] + fx * (W.reach + 0.3), ctrl.pos[1] + 1.2, ctrl.pos[2] + fz * (W.reach + 0.3)];
      if (mayhem) {
        const near = peopleNear(t, at[0], at[2], 3, 12).filter(w => !mayhem.out.has(w.id) && Math.hypot(w.pos[0] - at[0], w.pos[2] - at[2]) < (W.ranged ? 0.6 : 1.1) && Math.abs(w.pos[1] + 1 - at[1]) < 1.4)[0];
        if (near) { mayhem.out.add(near.id); mayhem.thrown({ id: near.id, name: 'A passer-by', pos: near.pos.slice(), vel: [fx * (W.dmg > 30 ? 2 : 3), 1.5, fz * (W.dmg > 30 ? 2 : 3)], age: near.age, facing: near.facing, dead: W.dmg > 30 }); const n = mayhem.crime(t, W.dmg > 30 ? 'shot someone' : 'assault', W.dmg > 30 ? 3.5 : 0.8, at); ui.toast(`You hit a passer-by${W.dmg > 30 ? ' — they drop' : ''}.${n ? ` <b>${n} saw.</b>` : ''}`, 'bad', 3500); return; }
        if (mayhem.breakGlass(at, fx, fz, t)) { ui.toast('The window shatters.', 'bad', 2500); return; }
        const k = mayhem.smash(at, t); if (k) { cityView.propAt = null; ui.toast(`You smash it to pieces.`, 'warn', 2500); return; }
      }
      return;
    }
    strikeResident(target, id, t, round?.boost ? round.damage : null);
  }
  function strikeResident(target, id, t, damage = null) {
    const p = target.person, here = world.locate(...ctrl.pos);
    const seen = residents.witnesses(t, ctrl.pos, here?.b?.key || null, here?.k ?? null).filter(w => w.id !== p.id && !bodies.some(b => b.id === w.id));
    if (!downAt.has(p.id)) downAt.set(p.id, { pos: target.pos.slice(), facing: target.facing });
    const res = strike(ctx, p, id, t, seen, damage);
    if (res.incident) lodgeIncident(ctx, res.incident);
    const cop = seen.find(w => isOfficer(pop.byId.get(w.id)));
    if (cop && !pursuit) startPursuit(pop.byId.get(cop.id), res.killed ? `you killed ${p.name}` : `you attacked ${p.name}`);
    if (res.killed) { bodies.push({ id: p.id, person: p, pos: downAt.get(p.id).pos, facing: downAt.get(p.id).facing, until: t + planet.dayLength / 24 }); downAt.delete(p.id);
      ui.toast(`<b>${esc(p.name)}</b> is dead.${seen.length ? ` <b>${seen.length} saw it.</b>` : ''}`, 'bad', 8000); }
    else { ui.toast(`You hit ${esc(known(store, p.id) ? p.name : nameFor(p))}${res.down ? ' — they go down' : ''}. <small>${Math.round(res.hp)}% health</small>`, 'bad', 2500);
      if (!res.down) { acting.set(p.id, { id: 'punched', from: 0.9, rate: 1.4, t0: t, until: t + 1.6 / 1.4, pos: target.pos.slice(), facing: Math.atan2(ctrl.pos[0] - target.pos[0], ctrl.pos[2] - target.pos[2]) });
        // hit with fists or a blade, some hit back: the guard up, coming at you with hooks, until one of you is down or you're away
        const W2 = WEAPONS[id]; if ((!W2 || !W2.ranged) && !isOfficer(p) && !scrap && Math.random() < 0.6) { scrap = { id: p.id, name: p.given || p.name, pos: target.pos.slice(), until: t + 25, next: t + 1.6 }; ui.toast(`<b>${esc(known(store, p.id) ? p.name : nameFor(p))}</b> puts their fists up.`, 'warn', 3000); } } }
  }

  // ---- people in the recorded takes (player/mixamo.js poseCrowd, render/crowd.js): getting up, a blow taken, dead, fist fights
  const DEATHS = ['death_front', 'death_back', 'dying'], acting = new Map();      // acting: id → { id: take, from, rate, t0, until, pos, facing }
  let scrap = null, brawl = null, nextBrawl = 0, boutIndex = 0;
  const watching = new Map(), rejoining = new Map();
  // A disposable exploration shortcut. Visit the actual generated tile with normal controls.
  if(visit==='metro'){
    const line=metroFor(planet,homeS);
    if(line){
      ctrl.pos = line.stops[0].pos.slice();
      ctrl.vel = [0, 0, 0];
      ctrl.facing = cam.yaw = line.yaw + Math.PI;
      if (!params.has('hour')) {
        // Start the temporary preview near a real scheduled departure.
        const now = clock.now(), start = dayIndex(planet, now, homeS.dayOffset);
        let depart = Infinity;
        for (const day of [start, start + 1]) {
          for (const person of pop.people) {
            if (!person.job) continue;
            for (const {pass} of dayPlan(pop, person, day).segs) {
              if (pass?.from === 0 && pass.depart > now + 62) depart = Math.min(depart, pass.depart);
            }
          }
          if (Number.isFinite(depart)) break;
        }
        if (Number.isFinite(depart)) clock.advance(depart - 62 - now);
      }
      cam.pitch=.12;residents.refresh(clock.now(),ctrl.pos,null);
    }
  }
  if (visit==='marina'&&moorings&&planet.name==='Tholalv Minor'){
    const x=-6240,z=-1487;
    ctrl.pos=[x,Math.max(planet.seaLevel-1.1,surfaceHeight(planet,x,z))+.1,z];
    ctrl.vel=[0,0,0];ctrl.facing=cam.yaw=Math.PI;cam.pitch=.18;
    residents.refresh(clock.now(),ctrl.pos,null);
  }
  if (visit && /^-?\d{1,3},-?\d{1,3}$/.test(visit)) {
    const [i,j] = visit.split(',').map(Number);
    sitesNear(planet, (i+.5)*900, (j+.5)*900, 0, site => {
      if (site.kind !== 'gallery' && site.kind !== 'homestead') return;
      const mine = site.kind === 'gallery';
      const yaw = mine ? Math.PI/2-site.axis : site.axis;
      const base = mine ? site : site.items.find(item => /^gb_(cottage|hut)_/.test(item.k));
      const distance = mine ? 57 : base.box[1]+12;
      const x = base.x-distance*Math.sin(yaw), z = base.z-distance*Math.cos(yaw);

      ctrl.pos = [x,surfaceHeight(planet,x,z)+.08,z];
      ctrl.vel = [0,0,0]; ctrl.mode = 'walk';
      ctrl.facing = cam.yaw = yaw;
      cam.pitch = mine ? -.04 : .1;
      residents.refresh(clock.now(),ctrl.pos,null);
    });
  }
  // Disposable starts on actual generated water. After loading the normal
  // controls, world streaming, river physics and collision tests run.
  if (visit === 'river' && moorings) {
    const port = riverPort(planet, homeS);
    const r = port && riverAt(planet, port.x, port.z);
    if (r) {
      const i = Math.round(r.i + r.f) + 4, a = r.R.pts[i], b = r.R.pts[i - 1];
      if (a && b) helmBoat({ type:'tern', id:'call-tern', x:a.x, z:a.z, sea:a.y, facing:Math.atan2(b.x - a.x, b.z - a.z) });
    }
  }
  if (visit === 'shipping' && moorings) {
    const lane = routesNear(planet, 9000, 1800)[0];
    if (lane) {
      // Open during the unloading window. A moving ship can otherwise be
      // hundreds of metres past its initial position by the first frame.
      const cycle = (clock.now() + lane.offset) % lane.period;
      clock.advance((2 * lane.period - lane.dock - cycle) % lane.period);
      const [x, z] = lane.point(0, -63);
      helmBoat({ type:'tern', id:'call-tern', x, z, sea:planet.seaLevel, facing:lane.yaw + Math.PI / 2 });
    }
  }
  const preview = params.get('store') === 'mem' && params.get('auto') === 'new' && params.get('encounter');
  let previewStep = preview === 'exchange' ? 0 : -1;
  function findPreview() {
    const when = clock.now() + previewStep++ * 139;
    const outdoor = pop.people.filter(person => person.age >= 18 && !isOfficer(person))
      .map(person => ({ id: person.id, ...whereAt(pop, person, when) }))
      .filter(agent => !agent.bKey && agent.pose !== 'lie' && agent.pose !== 'sit');
    const event = chooseDuel(outdoor, world, null, agent => pop.gangOf?.(agent.id)?.id, crowd.cast.duels[0], when);
    const spot = event && spectatorSpot(event, world);
    if (!spot) {
      if (previewStep >= 64) {
        previewStep = -1;
        ui.toast('No street encounter nearby. Continue exploring town.');
      }
      return;
    }
    previewStep = -1;
    nextBrawl = 0;
    clock.advance(when - clock.now());
    ctrl.pos = spot.pos;
    ctrl.vel = [0, 0, 0];
    ctrl.grounded = true;
    ctrl.facing = cam.yaw = spot.yaw;
    cam.pitch = 0.17;
    cam.dist = cam.cur = 1.65;
    residents.refresh(when, ctrl.pos, null);
  }
  loadMixamo().catch(() => {});
  function actPeople(t, dt) {
    for (const [k, A] of acting) if (t > A.until) { if (A.then === 'up') acting.set(k, { id: 'get_up', from: 1.6, rate: 1.3, t0: t, until: t + 5 / 1.3, pos: A.pos, facing: A.facing }); else {
        if (A.pos && ['punched', 'get_up', 'hook', 'strafe_l'].includes(A.id) && scrap?.id !== k)
          rejoining.set(k, { last: A.pos.slice(), facing: A.facing ?? 0, until: t + 6 });
        acting.delete(k);
      }
    }
    // squaring up to you: the boxer's guard, closing in, a hook every second or two
    if (scrap) { const a = agents.find(x => x.id === scrap.id), d = a ? Math.hypot(scrap.pos[0] - ctrl.pos[0], scrap.pos[2] - ctrl.pos[2]) : 99;
      if (!a || a.pose === 'lie' || isDown(store, scrap.id, t) || bodies.some(b => b.id === scrap.id) || d > 9 || t > scrap.until || flight || ride) { if (a && d > 9) ui.toast(`${esc(scrap.name)} lets you go.`, '', 2500); scrap = null; }
      else if (!paused && acting.get(scrap.id)?.id !== 'punched') {
        const facing = Math.atan2(ctrl.pos[0] - scrap.pos[0], ctrl.pos[2] - scrap.pos[2]);
        const old = scrap.facing ?? facing;
        scrap.facing = old + Math.atan2(Math.sin(facing - old), Math.cos(facing - old)) * (1 - Math.exp(-dt * 9));
        const elapsed = t - (scrap.swing ?? -9);
        const closing = d > 1.02 && elapsed >= 1;
        if (closing) {
          const step = Math.min(d - 0.97, dt * 1.6);
          const [east, north] = world.resolve(scrap.pos[0] + Math.sin(facing) * step, scrap.pos[2] + Math.cos(facing) * step, scrap.pos[1]);
          const floor = world.groundAt(east, north, scrap.pos[1] + 0.35).h;
          if (Math.abs(floor - scrap.pos[1]) < 0.35) scrap.pos = [east, floor, north];
        }
        if (t >= scrap.next && d < 1.17 && clearShot(scrap.pos, ctrl.pos)) {
          scrap.next = t + 1.4 + Math.random() * 1.2;
          scrap.swing = t;
          scrap.pending = true;
          const actor = crowd.cast.assigned.get(scrap.id)?.actor;
          scrap.box = actor && crowd.cast.clips.has('box_jab') ? (scrap.box === 'box_jab' ? 'box_cross' : 'box_jab') : null;
          const hands = scrap.box ? [scrap.box === 'box_jab' ? 'hand_l' : 'hand_r'] : ['hand_r','hand_l'];
          scrap.touch = actor && avatar.rig ? poseContact(null, hands.map(name => actor.getObjectByName(name))) : null;
        }
        const phase = t - (scrap.swing ?? -9);
        if (phase > (scrap.box ? .5 : .75)) scrap.pending = false;
        const action = phase < 1 ? { id: 'hook', from: 0.6, rate: 1.7, t0: scrap.swing,
          weight: THREE.MathUtils.smoothstep(phase, 0, 0.14) * (1 - THREE.MathUtils.smoothstep(phase, 0.72, 1)) }
          : { id: 'strafe_l', from: 0.3, rate: 0, t0: t, weight: closing ? 0.35 : 0.76 };
        if (crowd.cast.assigned.has(scrap.id) && crowd.cast.clips?.has('box_jab')) {
          action.box = phase < .76 ? scrap.box : 'box_jab';
          action.boxTime = phase < .76 ? phase : 0;
          action.weight = closing ? .36 : 1;
        }
        acting.set(scrap.id, { ...action, until: t + 0.12, pos: scrap.pos, facing: scrap.facing, moving: closing });
      } else if (acting.get(scrap.id)?.id === 'punched') {
        scrap.pending = false;
        scrap.next = Math.max(scrap.next, t + 0.38);
      }
    }
    const busy = agent => !agent.person || agent.pose === 'lie' || agent.pose === 'sit' || acting.has(agent.id) ||
      fleeing.has(agent.id) || scrap?.id === agent.id || bodies.some(body => body.id === agent.id) ||
      mayhem?.holds(agent.id) || burntAt(agent.pos[0], agent.pos[2]) || lostAt(agent.pos);
    for (const [id, route] of rejoining) {
      const agent = agents.find(person => person.id === id);
      if (!agent || busy(agent) || t > route.until || !returnToRoute(agent, route, paused ? 0 : dt, world)) rejoining.delete(id);
    }
    if (!brawl && previewStep < 0 && !paused && !ride && !flight && !dying && t >= nextBrawl && crowd.cast.duels && agents.length > 1) {
      nextBrawl = t + 4;
      const free = agents.filter(agent => !agent.bKey && agent.task!=='caucus' && agent.age >= 18 && !busy(agent) && !rejoining.has(agent.id) &&
        !String(agent.id).startsWith('tr:') && !isOfficer(agent.person) && Math.hypot(agent.pos[0] - ctrl.pos[0], agent.pos[2] - ctrl.pos[2]) < 32);
      const motion = crowd.cast.duels[boutIndex % crowd.cast.duels.length];
      brawl = chooseDuel(free, world, ctrl.pos, agent => pop.gangOf?.(agent.id)?.id, motion, t);
      if (brawl) {
        boutIndex++;
        const names = brawl.roles.map(role => esc(free.find(agent => agent.id === role.id).person.given));
        const dx = brawl.mid[0] - ctrl.pos[0], dz = brawl.mid[2] - ctrl.pos[2];
        const forward = camera.getWorldDirection(new THREE.Vector3());
        const angle = Math.atan2(forward.x * dz - forward.z * dx, forward.x * dx + forward.z * dz);
        const direction = Math.abs(angle) < 0.68 ? 'ahead' : Math.abs(angle) > 2.45 ? 'behind you' : angle > 0 ? 'to your right' : 'to your left';
        ui.toast(`<b>${names[0]}</b> and <b>${names[1]}</b> are squaring up, ${Math.round(Math.hypot(dx, dz))} m ${direction}.`, 'warn', 3500);
      }
    }
    if (brawl) {
      const delta = paused ? 0 : dt;
      if (flight || ride || dying || !playDuel(brawl, agents, world, ctrl.pos, t, delta, busy, impactFeedback)) {
        for (const role of brawl.roles) if (role.last) watching.set(role.id, role);
        for (const [id, route] of watching) {
          const agent = agents.find(person => person.id === id);
          if (!agent || busy(agent)) continue;
          rejoining.set(id, { ...route, until: t + 6 });
          agent.pos = route.last.slice();
          agent.facing = route.facing;
          agent.moving = false;
        }
        watching.clear();
        brawl = null;
        nextBrawl = t + 90 + Math.random() * 150;
      } else {
        for (const agent of agents) {
          if (agent.bKey || Math.hypot(agent.pos[0] - brawl.mid[0], agent.pos[2] - brawl.mid[2]) > 11) continue;
          if (!busy(agent) && !rejoining.has(agent.id) && !isOfficer(agent.person)) noticeDuel(agent, brawl, delta, world, watching);
        }
      }
    }
    // and what they're acting out, laid over where the day had them
    for (const a of agents) { const A = acting.get(a.id); if (!A || a.activity === 'dead') continue;
      if (A.pos) { a.pos = A.pos.slice(); a.moving = false; } if (A.facing != null) a.facing = A.facing; const I = clipInfo(A.id); if (!I) continue;
      const weight = A.id === 'punched' ? THREE.MathUtils.smoothstep(t - A.t0, 0, 0.09) * THREE.MathUtils.smoothstep(A.until - t, 0, 0.26) : A.weight;
      if (A.moving) a.moving = true;
      a.clip = { id: A.id, box: A.box, boxTime: A.boxTime, t: A.loop ? (t * A.rate) % I.dur : A.from + (t - A.t0) * A.rate, w: weight ?? 1 };
      if (A.id === 'dazed' || A.id === 'get_up') a.pose = 'lie';
    }
  }
  // ---- running people down: whatever you're driving (a car, a bike, a tank) hits whoever's in front of it as hard as it's going and as heavy as it is
  const hitBy = new Map();      // id → when: each person's hit once per pass, not every frame they're under it
  function runOver(t) {
    const V = tankV ? { pos: tankV.pos, facing: tankV.facing, speed: tankV.speed, L: tankV.T.L, W: tankV.T.W, kg: 3, name: `your ${tankV.T.name}` } : ride && !ride.dead ? { pos: ride.pos, facing: ride.facing, speed: ride.speed, L: ride.T.L, W: ride.T.W, kg: ride.T.L > 5.5 ? 1.6 : ride.T.kind === 'bike' ? 0.6 : 1, name: `your ${ride.T.name.toLowerCase()}` } : null;
    if (!V || Math.abs(V.speed) < 2.5) return;
    const fx = Math.sin(V.facing), fz = Math.cos(V.facing), sp = Math.abs(V.speed), sg = Math.sign(V.speed), now = performance.now();
    for (const [k, w] of hitBy) if (now - w > 2500) hitBy.delete(k);
    const under = p => { const dx = p[0] - V.pos[0], dz = p[2] - V.pos[2], u = dx * fx + dz * fz, v = dx * fz - dz * fx; return Math.abs(u) < V.L / 2 + 0.35 && Math.abs(v) < V.W / 2 + 0.3 && Math.abs(p[1] - V.pos[1]) < 2.5 && u * sg > -V.L / 4; };
    const dmg = Math.min(250, sp * sp * 0.5 * V.kg), fling = (p, dead) => [fx * sg * sp * 0.6 + (Math.random() - 0.5), 1.5 + sp * 0.12, fz * sg * sp * 0.6 + (Math.random() - 0.5)];
    let hit = 0;
    // the townsfolk about: a real resident, hurt or killed, with whoever saw it
    for (const a of agents) { if (a.pose === 'lie' || a.bKey || String(a.id).startsWith('tr:') || !a.person || hitBy.has(a.id) || bodies.some(b => b.id === a.id) || !under(a.pos)) continue;
      hitBy.set(a.id, now); hit++; const p = a.person, here = world.locate(...ctrl.pos), seen = residents.witnesses(t, ctrl.pos, here?.b?.key || null, here?.k ?? null).filter(w => w.id !== p.id && !bodies.some(b => b.id === w.id));
      const fall = [a.pos[0] + fx * sg * Math.min(6, sp * 0.4), a.pos[1], a.pos[2] + fz * sg * Math.min(6, sp * 0.4)]; downAt.set(p.id, { pos: fall, facing: V.facing });
      const res = strike(ctx, p, 'vehicle', t, seen, dmg); if (res.incident) lodgeIncident(ctx, res.incident);
      if (!res.killed && !res.down && sp > 5.5) { store.patchDelta('hurt/' + p.id, { downUntil: t + 60 + sp * 12 }); res.down = true; }      // (struck by a car you're knocked off your feet, however much of you is left)
      const cop = seen.find(w => isOfficer(pop.byId.get(w.id))); if (cop && !pursuit) startPursuit(pop.byId.get(cop.id), res.killed ? `you ran down and killed ${p.name}` : `you ran down ${p.name}`);
      if (res.killed) { bodies.push({ id: p.id, person: p, pos: fall, facing: V.facing, until: t + planet.dayLength / 24 }); downAt.delete(p.id); ui.toast(`You ran down <b>${esc(p.name)}</b>. They're dead.${seen.length ? ` <b>${seen.length} saw it.</b>` : ''}`, 'bad', 8000); }
      else ui.toast(`You ran into ${esc(known(store, p.id) ? p.name : nameFor(p))}${res.down ? ' — they go down' : ''}. <small>${Math.round(res.hp)}% health</small>`, 'bad', 3000); }
    // passers-by in the city: thrown
    if (mayhem) for (const w of peopleNear(t, V.pos[0], V.pos[2], V.L, 12).concat(mayhem.crowd ? mayhem.crowd().filter(c => !c.flying && c.pose !== 'lie') : [])) { if (!w?.pos || mayhem.out.has(w.id) || hitBy.has(w.id) || !under(w.pos)) continue;
      hitBy.set(w.id, now); hit++; const dead = dmg > 60; mayhem.out.add(w.id); mayhem.thrown({ id: w.id, name: w.name || 'A passer-by', pos: w.pos.slice(), vel: fling(w.pos, dead), age: w.age, facing: w.facing, dead });
      const n = mayhem.crime(t, dead ? 'ran someone down' : 'hit someone with a vehicle', dead ? 3.5 : 1.2, w.pos); ui.toast(`You hit a passer-by${dead ? ' — they don\'t get up' : ''}.${n ? ` <b>${n} saw.</b>` : ''}`, 'bad', 3500); }
    // soldiers on the line
    if (infantry.F) for (const M of infantry.men) { if (M.hp <= 0 || hitBy.has(M.id) || !under(M.pos)) continue; hitBy.set(M.id, now); hit++; const k = infantry.hurt(M, dmg, 'player', [fx * sg, fz * sg]); if (onLine() || tankV) chud.log(k ? `Ran down a ${M.side === 'theirs' ? infantry.F.b.name : 'friendly'} soldier` : 'Hit a soldier', M.side === 'theirs' ? 'you' : 'bad'); }
    if (hit) { sound.hit?.(true); fx.shake = Math.max(fx.shake, Math.min(0.5, 0.1 + sp * 0.015) / V.kg); if (ride) ride.speed *= Math.max(0.55, 1 - 0.18 / V.kg); }
  }
  // ---- air combat (sim/aircombat.js): your ship in the fight, raids, and Civic Security's fighters
  const war = new AirWar(world, planet), combatView = new CombatView(scene); war.lookY = (x, z) => farY(x, z);
  // the great ships in the fight (sim/fleetwar.js): Anvil's lasers and missiles, Bastion's fighters, Sable's bombing runs. What lands, wrecks.
  planet.craters = [...store.deltas].filter(([k]) => k.startsWith('crater/')).map(([, v]) => v);
  for (const c of planet.craters) terrain.refresh(c.x, c.z, c.r * 1.7);
  const groundY = (x, z) => Math.max(world.groundAt(x, z, 1e5).h, cloudW ? -1e9 : planet.seaLevel);
  // What the fog has swallowed whole isn't drawn: FogExp2 at density d leaves exp(-(d·r)²) of a thing at r, under a quarter of a
  // percent past 2.45/d, so it would come out the fog's own colour anyway. Only for the big far groups (the great ships, the city,
  // towns, outposts, rocks, trees), only for what the fog colours (lit windows and nav lights carry on through it), and through
  // layers, so nothing else that hides or shows these is crossed. (The home fleet and town were 5 M triangles a frame from the line.)
  const FOG_GROUPS = /^(fleet|city|towns|outposts|rocks|flora|settlement:|town-far:)/, _fs = new THREE.Sphere(); let fogT = 0;
  function fogCull() {
    const f = scene.fog; if (!f?.density || (fogT = (fogT + 1) % 8)) return; const D = 2.45 / f.density, cp = camera.position;
    const visit = g => g.traverseVisible(o => { if (!o.isMesh || o.isSkinnedMesh) return; const m = o.material; if (Array.isArray(m) ? !m.every(v => v.fog === true) : m.fog !== true) { o.layers.mask = 1; return; }
      let S; if (o.isInstancedMesh) { if (!o.count) return; if (!o.boundingSphere || o.userData.fogV !== o.instanceMatrix.version || o.userData.fogN !== o.count) { o.computeBoundingSphere(); o.userData.fogV = o.instanceMatrix.version; o.userData.fogN = o.count; } S = o.boundingSphere; }      // (instances: the sphere round all of them)
      else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); S = o.geometry.boundingSphere; }
      _fs.copy(S).applyMatrix4(o.matrixWorld); o.layers.mask = _fs.center.distanceTo(cp) - _fs.radius > D ? 0 : 1; });
    for (const c of scene.children) { if (FOG_GROUPS.test(c.name)) visit(c); else if (!c.name && c.isGroup) for (const k of c.children) if (FOG_GROUPS.test(k.name) || !k.name && k.isGroup) visit(k); }
  }
  // The great ships, what's on them, and the docked ships were drawn whether or not they were in view (frustumCulled off): 5-6 M
  // triangles a frame in the home town. Their shaders don't move vertices, so culling them by their bounds is safe; an instanced
  // mesh's bound (round all its instances) is remade whenever its instances move or change in number.
  function cullFix() {
    for (const c of scene.children) { if (c.name !== 'fleet' && c.name !== 'ships') continue;
      c.traverse(o => { if (!o.isMesh || o.isSkinnedMesh) return; if (o.userData.noCull) return; if (window.__noCullFix) { o.frustumCulled = false; return; }      // (the switch: to compare against the old way)
        if (o.isInstancedMesh) { if (o.userData.cv !== o.instanceMatrix.version || o.userData.cn !== o.count) { if (o.count) o.computeBoundingSphere(); o.userData.cv = o.instanceMatrix.version; o.userData.cn = o.count; } if (!o.count) return; }
        o.frustumCulled = true; }); }
  }
  // what the armour does that you see and hear: its guns, the blasts, hits on it, it brewing up; engines and tracks; wrecks burning
  // a burst among people who aren't soldiers (a launcher fired in a town, away from any line): whoever's in it is hit as by a round, near its middle as by a heavy one
  function blastFolk(p, R) { const t = clock.now();
    for (const a of agents) { if (String(a.id).startsWith('tr:') || !a.person || bodies.some(b => b.id === a.id)) continue; const q = Math.hypot(a.pos[0] - p[0], a.pos[2] - p[2]); if (q >= R * 1.4 || Math.abs(a.pos[1] - p[1]) > R + 2) continue;
      const res = strike(ctx, a.person, q < R * 0.7 ? 'marksman' : 'pistol', t, []); if (!downAt.has(a.person.id)) downAt.set(a.person.id, { pos: a.pos.slice(), facing: a.facing }); if (res.killed) bodies.push({ id: a.person.id, person: a.person, pos: a.pos.slice(), facing: a.facing, until: t + planet.dayLength / 24 }); }
    scare(p, t); fauna?.scare(p[0], p[2], 180); if (mayhem) mayhem.crime(t, 'an explosion', 1.4, p); }
  function armorFx(dt) {
    const me = ctrl.pos, dist = p => Math.hypot(p[0] - me[0], p[2] - me[2]);
    for (const e of armor.drain()) {
      if (e.type === 'fire') { sound.cannon(e.p, e.kind); const g = armor.gunDir(e.V); for (let i = 0; i < (e.kind === 'shell' ? 5 : 1); i++) fx.smoke([e.p[0] + g[0] * i * 0.6, e.p[1], e.p[2] + g[2] * i * 0.6], e.kind === 'shell' ? 0.9 : 0.4, [g[0] * 4, g[2] * 4], 0.6, 0.22); if (e.kind === 'shell') { fx.sparks(e.p, 10, 6, g); fx.burnLight(e.p, 6); }
        const d = dist(e.p); fx.shake = Math.max(fx.shake, e.V === tankV ? 0.5 : Math.max(0, (e.kind === 'shell' ? 0.45 : 0.15) - d / 300)); }
      if (e.type === 'launch') { sound.rocket(e.p); fx.smoke(e.p, 0.8, [0, 0], 0.5, 0.4); }
      if (e.type === 'blast') { if (!infantry.F) { try { wrecks.blastAt(e.p, e.R * 1.5); blastFolk(e.p, e.R); } catch (err) { console.warn('blast', err); } } if (!e.onHull) damageBuildings(e.p, e.kind === 'ac' ? e.R * 0.4 : e.R * 1.6); fx.blast(e.p, e.R * 0.45); fx.dustRing(e.p, e.R * (e.kind === 'ac' ? 0.4 : 0.9)); if (e.onHull) fx.sparks(e.p, 18, 6); sound.boom(e.p, e.kind === 'ac' ? 2 : e.R); const d = dist(e.p); fx.shake = Math.max(fx.shake, Math.max(0, (e.kind === 'ac' ? 0.2 : 0.8) - d / 60)); if (d < 8 && !tankV) infantry.felt(0.3); }
      if (e.type === 'hitV' && e.V === tankV) { chud.hurt(0, !e.pen); sound.hurt(!e.pen); fx.shake = Math.max(fx.shake, e.pen ? 0.6 : 0.3); }
      if (e.type === 'yourHitV') { chud.hit(e.kill); sound.hit(e.kill); if (!e.pen && !e.kill) chud.log(`It bounced: hit the ${e.V.T.name} in the side or the back`, ''); }
      if (e.type === 'yourHit') { chud.hit(e.kill); sound.hit(e.kill); }
      if (e.type === 'vdown') { const V = e.V; fx.blast([V.pos[0], V.pos[1] + 1.5, V.pos[2]], 4); fx.sparks([V.pos[0], V.pos[1] + 2, V.pos[2]], 40, 10); sound.boom(V.pos, 9); const d = dist(V.pos); fx.shake = Math.max(fx.shake, Math.max(0, 1 - d / 120));
        if (e.by === 'player' && V.side === 'theirs') { chud.log(`You knocked out a ${infantry.F.b.name} ${V.T.name}`, 'you'); payService(store, V.kind === 'tank' ? 600 : 300); soldierKill(); }
        else if (e.by === 'player' && V.side === 'ours' && V !== tankV) ui.toast('That was one of ours.', 'bad', 4000);
        else if (d < 400) chud.log(`${V.side === 'ours' ? infantry.F.a.name : infantry.F.b.name} ${V.T.name} knocked out`, V.side === 'ours' ? 'bad' : ''); }
    }
    // the rounds in flight: a rocket's smoke trail
    for (const R of armor.rounds) if (R.kind === 'rocket' && Math.random() < dt * 40) fx.smoke(R.p, 0.35, [0, 0], 0.6, 0.35);
    // engines (the three nearest), track dust and exhaust, the wrecks burning
    const eng = [];
    for (const V of armor.list) { const d = dist(V.pos); if (d > 700) continue;
      if (V.dead) { const top = [V.pos[0], V.pos[1] + 1.6, V.pos[2]]; if (V.deadT < 120 && Math.random() < dt * 10) fx.flame(top, 1.3); if (Math.random() < dt * (V.deadT < 120 ? 4 : 1.2)) fx.smoke(top, 2.2, [0.5, 0.3], 0.05, 0.5); if (V.deadT < 120 && d < 300) fx.burnLight(top, 3); continue; }
      if (d < 260 && V!==tankV) eng.push({ id: V.id, p: V.pos, load: Math.min(1, Math.abs(V.speed) / V.T.top * 0.8 + Math.abs(V.yawRate) * 0.4 + 0.1), d });
      if (d < 200 && Math.abs(V.speed) > 1.2 && Math.random() < dt * Math.abs(V.speed) * 1.2) { const fx2 = Math.sin(V.facing), fz2 = Math.cos(V.facing), side = Math.random() < 0.5 ? -1 : 1, x = V.pos[0] - fx2 * V.T.L * 0.45 + fz2 * side * V.T.W * 0.4, z = V.pos[2] - fz2 * V.T.L * 0.45 - fx2 * side * V.T.W * 0.4; fx.dust([x, landY(x, z), z], 3, [0.5, 0.45, 0.38]); }
      if (d < 200 && Math.random() < dt * (1.5 + Math.abs(V.speed) * 0.5)) { const fx2 = Math.sin(V.facing), fz2 = Math.cos(V.facing); fx.smoke([V.pos[0] - fx2 * V.T.L * 0.5, V.pos[1] + 1.3, V.pos[2] - fz2 * V.T.L * 0.5], 0.5, [-fx2 * 2, -fz2 * 2], 0.12, 0.25); } }
    sound.engines(eng.sort((a, b) => a.d - b.d).slice(0, 3));
  }
  function groundBlast({ p, R, by }) {
    damageBuildings(p, R);
    fx.blast(p, R * 0.5); fx.dustRing(p, R); wrecks.blastAt(p, R * 1.5);
    const d = Math.hypot(ctrl.pos[0] - p[0], ctrl.pos[1] - p[1], ctrl.pos[2] - p[2]); if (d < R * 2.5 && !flight) hurtPlayer(Math.round(80 * (1 - d / (R * 2.5))), `a blast from the ${by === 'sable' ? 'Sable' : 'Anvil'}`);
    if (!cloudW && p[1] > planet.seaLevel + 0.5) {        // a crater, kept: the ground stays broken (gen/surface.js craterAt)
      const C = { x: Math.round(p[0] * 10) / 10, z: Math.round(p[2] * 10) / 10, r: R * 0.55, d: R * 0.16 }, id = 'crater/' + Math.round(p[0]) + ',' + Math.round(p[2]);
      if (!store.getDelta(id) && planet.craters.length < 600) { planet.craters.push(C); store.patchDelta(id, C); terrain.refresh(p[0], p[2], C.r * 1.7); battleY.drop(p[0], p[2], C.r * 1.7); farY.drop(p[0], p[2], C.r * 1.7); }
    }
    for (const b of nearBuildingsOf(p, R * 1.6)) if (!store.getDelta('scorch/' + b.key)) store.patchDelta('scorch/' + b.key, { t: clock.now() });     // (what was hit is marked: render keeps it scorched)
  }
  function nearBuildingsOf(p, r) { const out = []; for (const b of s.buildings || []) { const [x, z] = s.toWorld(b.O[0] + b.ex[0] * b.w / 2 + b.ez[0] * b.d / 2, b.O[1] + b.ex[1] * b.w / 2 + b.ez[1] * b.d / 2); if (Math.hypot(x - p[0], z - p[2]) < r + Math.max(b.w, b.d) / 2) out.push(b); } return out; }
  const landY = (x, z) => Math.max(surfaceHeight(planet, x, z), planet.seaLevel);      // (the land itself, loaded or not: the line can be a long way off)
  let aloft = false;      // (flying more than 300 m up: set each frame)
  const roughY = (x, z) => Math.max(rawHeight(planet, x, z), planet.seaLevel);      // (how high you are, flying: the land's own shape, which costs nothing; landY asks for the towns, rivers and roads round it)
  const battleY = heightCache(landY, 0.5), farY = heightCache(roughY, 12, 400);      // (world/heightcache.js: what the battle stands on, and what its aircraft look ahead at)
  // Distant NPC sight lines use the same crater-aware terrain samples as
  // their feet. Player and nearby combat always test the exact surface.
  const battleRay = (o, d, far, step, from) =>
    world.rayHard(o, d, far, step, from, battleSeen || battleNear(o, 2600) ? null : battleY);
  const infantry = new Infantry({ ground: battleY, resolve: (x, z, y) => world.resolve(x, z, y + 0.05, 0.3, 1.7, true), hooks: { hitPlayer: (d, by, from) => hurtPlayer(d, by, from), hard: (o, d, far) => battleRay(o, d, far, 0.2, 0.5),
    sight: (o,d,far) => world.rayHard(o,d,far,0.2,0.5,battleY) } }), infantryView = new InfantryView(scene, root, planet, toRender);      // (sim/infantry.js: the war on foot along the same line)
  const ropes=new Ropes(root);
  function dropFloor(x,z){
    const h=landY(x,z);
    return h<=planet.seaLevel+.3?NaN:world.groundAt(x,z,h+.32,false,false).h;
  }
  const airlift=new Airlift((at,heading,town)=>dropSite(at,heading,dropFloor,(x,y,z,h)=>{
    if(landY(x,z)>y+.5)return false;
    if(town && h===2){
      const [u,v]=town.toLocal(x,z);
      if(town.buildings.some(b=>{
        const dx=u-b.O[0],dz=v-b.O[1];
        const a=dx*b.ex[0]+dz*b.ex[1],d=dx*b.ez[0]+dz*b.ez[1];
        return a>-.75 && d>-.75 && a<b.w+.75 && d<b.d+.75;
      }))return false;
    }
    for(let i=.65;i<h;i+=1.65)if(world.solidAt(x,y+i,z,.37,false))return false;
    return true;
  },town ? (x,z)=>pavementAt(town,...town.toLocal(x,z))!=null : null));
  infantry.hooks.arrival=group=>{
    if(battleSeen && !groundWarmLeft && !deploying)airlift.dispatch(infantry,group);
  };
  function insertSquad(){
    const lift=airlift.player;
    if(!lift || lift.unit || !infantry.F)return;
    // The initial insertion is drawn from the mustered force. In an
    // ongoing fight never teleport active combatants back into the bay.
    const ready=lift.fresh?infantry.men.filter(m=>m.side==='ours'&&m.hp&&(!m.weapon||ARMS[m.weapon]?.ranged)).slice(0,3):[];
    if(!lift.fresh && infantry.plan && !infantry.plan.over){
      const count=Math.min(3,infantry.plan.res.ours,Math.max(0,16-infantry.plan.alive('ours')));
      for(let i=0;i<count;i++)ready.push(infantry.spawn('ours'));
    }
    airlift.aboard(infantry,lift,ready);
    if(lift.fresh){
      const enemies=infantry.men.filter(m=>m.side==='theirs' && m.hp && (!m.weapon || ARMS[m.weapon]?.ranged)).slice(0,4);
      airlift.dispatch(infantry,enemies);
    }
  }
  // Simulate distant flights without loading towns, woods or caves along
  // their route. Keep the detailed battlefield height for ground attacks.
  // Keep the full world around the player, in the city and on cloud planets.
  const remoteHeight = (x, z) => {
    const F = infantry.F;
    return F && Math.abs(x-F.x) < 350 && Math.abs(z-F.z) < 350 ? battleY(x,z) : farY(x,z);
  };
  const distantAir = {
    groundAt(x, z) { return { h: remoteHeight(x,z), where: null }; },
    solidAt(x, y, z) { return y < remoteHeight(x,z) + 0.15; },
    resolve(x, z) { return [x, z]; },
  };
  war.airspace = (x, z) => {
    const eye = flight?.pos || ctrl.pos, city = cityView.city;
    if (cloudW || (x-eye[0])**2 + (z-eye[2])**2 < 3200**2 ||
        (Math.abs(x-city.cx) < city.R+400 && Math.abs(z-city.cz) < city.R+400)) return world;
    return distantAir;
  };
  infantry.hooks.actor=()=>avatar.object;
  infantry.hooks.impact=(target,trace,id,dmg)=>{
    if (target.player && protectedPlayer()) return;
    const actor=target.player?avatar.object:infantryView.field?.slots.get(target.id)?.actor;
    if(!actor||Math.hypot(ctrl.pos[0]-target.pos[0],ctrl.pos[2]-target.pos[2])>64)return;
    const a=trace.a||toRender(...trace.from),b=trace.b||toRender(...trace.to);
    const hit=trace.wound || surfaceImpact(actor,a,b,id);
    if(!hit)return;
    const p=fromRender(...hit.p);
    if(trace.wound)leaveWound(actor,target,hit);
    if(hit.mark && (!trace.wound || hit.armour)){
      fx.sparks(p,5,2.6);
      if(target.player){
        const K=kitOf(store.meta),previous=SHIELD;
        const state=wearArmour(K,{...hit.mark,outfit:K.loadout.outfit});
        store.dirty.meta=true;SHIELD=fitted(K).shield;shield=Math.min(shield,SHIELD);
        if(previous&& !state.hp){
          fx.fracture(p,hit.d,target.pos[1]);
          ui.toast('Armour broken · buy a replacement from a town store','bad');
        }
        else if(state.hp)chud.log('Armour '+state.hp+'%','you');
      }
    }
    if((!target.player||shield<Math.round(dmg*.57))&&hit.mark?.kind!=='graze')fx.splatter(p,hit.d);
  };

  // what a hull drives on besides the land: the rocks lying about, and the rock standing out of a steep hillside
  const armorRocks = (x, z, R, fn) => { const f = q => fn({ x: q.x, z: q.z, r: q.r, g: q.g, top: q.top, flat: q.shape === 'slab' || q.deep !== undefined }); rocksNear(planet, x, z, R, f); ledgesNear(planet, x, z, R, f); };
  // everything else solid a hull meets: buildings, outposts, trees, cars and wrecks (the world's own collision, less the line's works and the hulls, which sim/armor.js does itself)
  const armorSolid = (x, z, y, r, h) => { const F = world.field; world.field = null; try { return world.resolve(x, z, y, r, h); } finally { world.field = F; } };
  // a tree in the way of a hull going at it goes down (as one in a car's way does)
  const armorFell = (x, z, R, facing, y) => { let n = 0; floraNear(planet, x, z, R, p => { if (!p.solid || p.felled || Math.abs(p.y - y) > 3 || p.size > 16) return; felledOf(planet).set(fellKey(p), +facing.toFixed(2)); p.felled = { a: facing }; n++; fx.dust([p.x, p.y + 0.2, p.z], 16, [0.32, 0.28, 0.2]); }); if (n) { store.patchDelta('felled', { list: [...felledOf(planet).entries()] }); flora.at = null; } return n; };
  { const blast0 = infantry.blast.bind(infantry); infantry.blast = (p, R, ...rest) => { try { damageBuildings(p, R ?? 6); } catch (e) { console.warn(e); } return blast0(p, R, ...rest); }; }      // (a grenade, a shell, a rocket: whatever bursts in a street)
  infantry.hooks.built = (x, z, pad = 0.5, hull = false) => { const q = battleTown(); if (!q?.buildings) return false; const [u, v] = q.toLocal(x, z); for (const b of q.buildings) { if (bState(b) === 'flat') continue;      // (what's been flattened is gone over, on tracks or on foot)
    const du = u - b.O[0], dv = v - b.O[1], lx = du * b.ex[0] + dv * b.ex[1], lz = du * b.ez[0] + dv * b.ez[1]; if (lx > -pad && lz > -pad && lx < b.w + pad && lz < b.d + pad) {
      if (!bHoles(b)) return true;
      const c = world.colliders(b);
      if (c.walls.some(w => w[4] < (hull ? 2.7 : 1.75) && w[5] > .45 && lx > w[0]-pad && lx < w[2]+pad && lz > w[1]-pad && lz < w[3]+pad && !throughCut(w,lx,lz,.4,pad,hull?2.7:1.7))) return true;
    } } return false; };
  const armor = new Armor(infantry, { hard: (o, d, far) => battleRay(o, d, far, 0.25, 0), hitPlayer: (d, by, from) => hurtPlayer(d, by, from), knock: (vx, vz) => ctrl.knock(vx, vz, 2.5, 0.9), rocks: armorRocks, solid: armorSolid, fell: armorFell, ram: (...q) => armorRam(...q) }), armorView = new ArmorView(scene, toRender);      // (sim/armor.js: tanks and carriers on the same line)
  // the dead of your line, each under a stone where they fell (render/memorials.js; solid, player/collision.js stones)
  const memorials = new MemorialView(); root.add(memorials.group);
  const syncStones = () => { const F = [...store.deltas].filter(([k]) => k.startsWith('fallen/')).map(([k, v]) => ({ key: k, ...v })).filter(f => Array.isArray(f.pos));
    world.stones = memorials.sync(F, (x, z, y) => { try { return world.groundAt(x, z, y + 1).h; } catch { return landY(x, z); } }, t => `Day ${dayNumber(planet, t)}`); };
  syncStones();
  const boardingView = new BoardingView(scene, planet, toRender);      // (render/boarding.js: the marines aboard a dreadnought you've boarded)
  infantry.armor = armor; world.field = infantry;      // (the works and the hulls are solid: player/collision.js)
  // ---- the war over the whole planet (sim/planetwar.js): dreadnoughts burning towns, whether you're there or not
  const planetWar = new PlanetWar({
    ...board.hooks,
    farTown: p => { for (let k = 0; k < 6; k++) { const a = Math.random() * 6.283, d = 15000 + Math.random() * 45000, [rx, rz] = regionOf(p[0] + Math.sin(a) * d, p[2] + Math.cos(a) * d), q = getSettlement(planet, rx, rz); if (q) return q; } return null; },
    getDelta: k => store.getDelta(k), patchDelta: (k, v) => store.patchDelta(k, v), clearDelta: k => { const D = store.getDelta(k); if (D) store.patchDelta(k, Object.fromEntries(Object.keys(D).map(q => [q, undefined]))); },
  }, params.has('strike') ? { firstIn: +params.get('strike') || 5 } : params.has('slot') ? { firstIn: 1e12, newsIn: 1e12 } : {});      // (?strike=s: one in s seconds; the test runs, ?slot=, have none)
  const townBurnt = q => planetWar.ruined(q, clock.now());
  towns.ruinOf = q => { const burnt = townBurnt(q); return b => burnt ? true : bState(b); }; towns.panesOf = bPanes; towns.holesOf = bHoles;
  world.pile = b => pileBoxes(b.key);
  world.pileTris = b => pileTris(b.key);      // (what's lying there as it's drawn: stood on and gone round, player/collision.js pileAt)
  world.holes = b => { const h = bHoles(b); return h && { S: h.S, fracture:h.fracture, gone: piles.get(b.key)?.released ?? h.set, flat: h.flat, down: fallen(bState(b)) }; };
  world.ruined = (b, H) => { const q = world.townOf(b); return q && q !== homeS && townBurnt(q) ? ruinFloor(b.key, H) : b.type === 'ship' ? null : null; };
  // Shellfire on a town. Every blast takes something off what stands near it; the first leaves a building's windows out, enough of them bring it
  // down to its broken walls (what's inside is under them). 
  // A shell can lower the terrain under a street without removing its paving.
  // Match the graded road rectangles, including angled roads and their sidewalks.
  infantry.hooks.pavement=(x,z,y)=>{
    const q=battleTown();
    return q?.roads ? pavementAt(q,...q.toLocal(x,z)) ?? y : y;
  };
  const battleTown = () => { const k = infantry.F?.town; return k ? townOfKey(planet, k) : null; };
  const centreOfB = (q, b) => q.toWorld(b.O[0] + b.ex[0] * b.w / 2 + b.ez[0] * b.d / 2, b.O[1] + b.ex[1] * b.w / 2 + b.ez[1] * b.d / 2);
  // A round through a window takes that pane out (the building's own glass in the town's mesh, render/settlement-mesh.js breakGlass), kept in the save
  const shotGlass = (from, to) => { let n = 0; for (const h of world.windowsOn(from, to)) { const b = h.b, st0 = bState(b); if (fallen(st0) || st0 && !bHoles(b)) continue; const box = h.w.slice(0, 6).map(v => +v.toFixed(2)), D = store.getDelta('hit/' + b.key), W = D?.w || []; if (W.some(q => q[0] === box[0] && q[1] === box[1] && q[4] === box[4])) continue;
      const q = world.townOf(b), T = q === homeS ? homeTown : towns.full.get(q.key); let was = false; try { was = !!T?.town?.breakGlass?.(b, [box]); } catch (e) { console.warn('glass', e); } if (!was) continue;
      store.patchDelta('hit/' + b.key, { w: [...W, box].slice(-240), t: clock.now() }); fx.glass(h.p, 16); sound.glass?.(h.p); n++; } return n; };
  // Where a man can fight from inside what's built there (sim/infantry.js posts): behind each window that has a room to stand in, reached from
  // the door by the rooms and the stairs (gen/paths.js, the way the people who live there go); along the edge of each flat roof a fire ladder goes up to
  // a way through a building (gen/paths.js: door to door, up the stairs), taken round what stands in each room it crosses: where a leg of it
  // would go through a table or a counter, the way round is found over that room's floor (sim/townnav.js)
  const roundThings = (plan, pts, navs) => { const H = plan.H, out = [pts[0]];
    const hits = (k, x, z, pad) => plan.props.some(pr => !pr.soft && pr.h > 0.3 && pr.y > k * H - 0.5 && pr.y < k * H + 1.6 && x > pr.x0 - pad && x < pr.x1 + pad && z > pr.z0 - pad && z < pr.z1 + pad);
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], c = pts[i + 1]; let way = null;
      if (Math.abs(a[1] - c[1]) < 0.05) { const k = Math.round(a[1] / H), L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.ceil(L / 0.25); let hit = false; for (let j = 1; j < n && !hit; j++) hit = hits(k, a[0] + (c[0] - a[0]) * j / n, a[2] + (c[2] - a[2]) * j / n, 0.22);
        const inR = (r, p, m) => p[0] > r.rect[0] - m && p[0] < r.rect[2] + m && p[2] > r.rect[1] - m && p[2] < r.rect[3] + m, room = hit && plan.rooms.find(r => r.k === k && inR(r, a, 0.5) && inR(r, c, 0.5));
        if (room) { const cx = (room.rect[0] + room.rect[2]) / 2, cz = (room.rect[1] + room.rect[3]) / 2, key = k + ':' + room.i; let nav = navs.get(key);
          if (!nav) navs.set(key, nav = new TownNav((u, v) => !inR(room, [u + cx, 0, v + cz], 0.4) || hits(k, u + cx, v + cz, 0.28), (room.rect[2] - room.rect[0]) / 2 + 1, (room.rect[3] - room.rect[1]) / 2 + 1, 0.28, 0.3));
          const P = nav.path(a[0] - cx, a[2] - cz, c[0] - cx, c[2] - cz, 5000); if (P && P.length > 1) way = P.slice(0, -1).map(([u, v]) => [u + cx, a[1], v + cz]); } }
      if (way) out.push(...way); out.push(c); }
    return out; };
  infantry.hooks.posts = F => { const q = battleTown(), out = []; if (!q?.buildings) return out; const ux = Math.sin(F.dir), uz = Math.cos(F.dir);
    for (const b of q.buildings) { if (b.type === 'ship' || fallen(bState(b))) continue; const [cx, cz] = centreOfB(q, b); if (Math.abs((cx - F.x) * ux + (cz - F.z) * uz) > 150 || Math.abs((cx - F.x) * -uz + (cz - F.z) * ux) > 250) continue;
      let plan; try { plan = buildingPlan(planet, q, b); } catch { continue; } const navs = new Map(), W = (lx, ly, lz) => buildingToWorld(q, b, lx, ly, lz), grounded = p => { p[1] = landY(p[0], p[2]); return p; }; let n = 0;
      for (const wl of plan.walls) { if (!wl.exterior || !wl.openings.length) continue; const alongX = wl.z0 === wl.z1, inw = wl.side === 'front' ? [0, 1] : wl.side === 'back' ? [0, -1] : wl.side === 'left' ? [1, 0] : [-1, 0], nw = world.fromBVec(b, -inw[0], -inw[1]);
        for (const o of wl.openings) { if (o.kind !== 'window' || o.y0 > 1.25 || o.y1 < 1.7 || n >= 14) continue; const c = (o.a + o.b) / 2, cc = alongX ? wl.z0 : wl.x0, x = (alongX ? c : cc) + inw[0] * 0.6, z = (alongX ? cc : c) + inw[1] * 0.6, fy = wl.k * plan.H;
          const room = plan.rooms.find(r => r.k === wl.k && x > r.rect[0] + 0.2 && x < r.rect[2] - 0.2 && z > r.rect[1] + 0.2 && z < r.rect[3] - 0.2); if (!room) continue;
          if (plan.props.some(pr => !pr.soft && x > pr.x0 - 0.35 && x < pr.x1 + 0.35 && z > pr.z0 - 0.35 && z < pr.z1 + 0.35 && pr.y > fy - 0.5 && pr.y < fy + 2)) continue;      // (something stands at that window)
          let pts = null; try { pts = interiorPoints(plan, b.key, 'outside', { k: wl.k, room: room.i, x, z }); } catch { } if (!pts || pts.length < 2) continue;
          pts = roundThings(plan, pts, navs);
          const path = pts.map(pt => { const w = W(pt[0], pt[1], pt[2]); if (pt.door) w.door = pt.door; return w; }); grounded(path[0]);
          out.push({ pos: W(x, fy, z), face: Math.atan2(nw[0], nw[1]), n: nw, k: wl.k, roof: false, b: b.key, path }); n++; } }
      const lad = !plan.roofSlopes && ladderOf(planet, q, b);
      if (lad) { const top = plan.F * plan.H, add = (x, z, nl) => { const nw = world.fromBVec(b, nl[0], nl[1]), path = [grounded(lad.behind.slice()), grounded(lad.foot.slice()), lad.head.slice(), lad.roof.slice()];
          // Stay on the perimeter walkway around central roof structures.
          if(nl[1]!==1){
            const side=nl[0] || (lad.lx+x<b.w?-1:1), edge=side<0?.85:b.w-.85;
            path.push(W(edge,top,b.d-.9));
            if(!nl[0])path.push(W(edge,top,z));
          }
          path.push(W(x,top,z));
          path.lad = 2; path.ladFace = lad.facing; path.ladder=lad; out.push({ pos: W(x, top, z), face: Math.atan2(nw[0], nw[1]), n: nw, k: plan.F, roof: true, b: b.key, path }); };
        for (let x = 1.6; x < b.w - 1.2; x += 6) { add(x, 0.85, [0, -1]); add(x, b.d - 0.85, [0, 1]); } for (let z = 3; z < b.d - 2.6; z += 6) { add(0.85, z, [-1, 0]); add(b.w - 0.85, z, [1, 0]); } } }
    return out; };
  // Can a man at a see a man at b past what's built (eye to chest)? Each building the line crosses: over its top, or (when one of them's inside it) out through a window
  infantry.hooks.obscured = (a,b,eye,target) => obscured(fieldTools.clouds,a,b,eye,target);
  infantry.hooks.cityLos = (a, b) => world.citySight(a, b);
  { let lk = null, list = [];
    infantry.hooks.los = (a, b) => { const q = battleTown(); if (!q?.buildings) return true; if (lk !== q.key) { lk = q.key; list = q.buildings.filter(B => B.type !== 'ship').map(B => { const [x, z] = centreOfB(q, B); return { B, x, z, r: Math.hypot(B.w, B.d) / 2 + 0.2 }; }); }
      const ex = b[0] - a[0], ez = b[2] - a[2], L2 = ex * ex + ez * ez || 1e-9;
      for (const it of list) { const t = Math.max(0, Math.min(1, ((it.x - a[0]) * ex + (it.z - a[2]) * ez) / L2)), px = a[0] + ex * t - it.x, pz = a[2] + ez * t - it.z; if (px * px + pz * pz > it.r * it.r) continue;
        const B = it.B, bs = bState(B); if (bs === 'flat') continue; const c = world.colliders(B), base = world.baseOf(B), [ax, az] = world.toB(B, a[0], a[2]), [bx, bz] = world.toB(B, b[0], b[2]), ay = a[1] - base, by = b[1] - base, dx = bx - ax, dz = bz - az; c.top ??= c.walls.reduce((m, w) => Math.max(m, w[5]), 0);
        let t0 = 0, t1 = 1, out = false; for (const [p0, d, hi] of [[ax, dx, B.w], [az, dz, B.d]]) { if (Math.abs(d) < 1e-9) { if (p0 < 0 || p0 > hi) out = true; continue; } let u0 = -p0 / d, u1 = (hi - p0) / d; if (u0 > u1) [u0, u1] = [u1, u0]; t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); }
        if (out || t0 >= t1) continue;
        if (bs && bHoles(B)) {
          // A blasted opening may expose a real firing lane through the block.
          const length = Math.hypot(ex, b[1]-a[1], ez);
          for (let f = Math.max(t0, .15/length); f <= t1; f += .12/length)
            if (world.solidAt(a[0]+ex*f, a[1]+(b[1]-a[1])*f, a[2]+ez*f, .02, false)) return false;
          continue;
        }
        const inA = t0 <= 0, inB = t1 >= 1; if (inA && inB) { if (Math.abs(ay - by) > 1.2) return false; continue; }
        const through = tt => { const y = ay + (by - ay) * tt; if (y > c.top + 0.05) return 2; const lx = ax + dx * tt, lz = az + dz * tt; return c.wins.some(w => y > w[4] + 0.05 && y < w[5] - 0.05 && lx > w[0] - 0.12 && lx < w[2] + 0.12 && lz > w[1] - 0.12 && lz < w[3] + 0.12) ? 1 : 0; };
        if (!inA && !inB) { if (through(t0) !== 2 || through(t1) !== 2) return false; continue; }
        const y = inA ? ay : by; if (y >= c.plan.F * c.plan.H - 0.3 && !c.plan.roofSlopes ? through(inA ? t1 : t0) !== 2 : !through(inA ? t1 : t0)) return false; }
      return true; }; }
  // (a door a man of the line goes through is held open for him: render/doors.js transient)
  const warDoors = new Map(); infantry.hooks.door = key => warDoors.set(key, clock.now() + 1.5);
  // (a man who takes a window to fire from knocks its glass out first: sim/infantry.js)
  infantry.hooks.glass = P => { try { shotGlass([P.pos[0], P.pos[1] + 1.45, P.pos[2]], [P.pos[0] + P.n[0] * 2.2, P.pos[1] + 1.45, P.pos[2] + P.n[1] * 2.2]); } catch { } };
  let lastHitKey = '';
  // Unsupported strips release separately. Never rebuild a mesh from
  // within the loop that is still animating its fragments.
  function strikeBuilding(q,b,p,r,directed=false,slip=null) {
    const was=bState(b);
    if (was==='flat' || b.type==='ship') return 0;
    const key='hit/'+b.key, D=store.getDelta(key), S=planOf(b);
    const [lx,lz]=world.toB(b,p[0],p[2]), ly=p[1]-world.baseOf(b);
    const scar=slip || impactAt(S,[lx,ly,lz],r,directed);
    const prev=D?.scars || (D?.g?.length ? oldScars(partsOf(b,S),D.g) : []);
    if (scar && alreadyOpen(S,prev,scar)) return 0;
    // the glass near it goes, whatever else does (the rest of the building's windows are still in)
    const T = q === homeS ? homeTown : towns.full.get(q.key), W0 = D?.w || [], shards = []; if (!slip) for (const w of world.colliders(b).wins) { const cx = (w[0] + w[2]) / 2, cz = (w[1] + w[3]) / 2, cy = (w[4] + w[5]) / 2; if (Math.hypot(cx - lx, cy - ly, cz - lz) > r * 1.32 + .6) continue; const box = w.slice(0, 6).map(v => +v.toFixed(2)); if (!W0.some(o => o[0] === box[0] && o[1] === box[1] && o[4] === box[4])) shards.push(box); }
    if (shards.length) { store.patchDelta(key, { w: [...W0, ...shards].slice(-240), t: clock.now() }); sound.glass?.(p); fx.glass?.([p[0], p[1] + 0.5, p[2]], 20); }
    if (!scar) { if (shards.length) { T?.town?.breakGlass?.(b,shards); probe.invalidate(); } return 0; }
    const scars=prev.concat([scar]);
    store.patchDelta(key,{scars,t:clock.now()});
    const [x,z]=centreOfB(q,b), half=Math.max(b.w,b.d)/2;
    settling.delete(b.key);
    // First blow out the storey that was hit. The adjacent floor plates
    // and upper facade give way later, after losing their local support.
    const early=!!T && !directed && r>2.25 && S.slabs.some(sl=>sl.k && Math.abs(sl.y-ly)<r*.76);
    const work={q,b,p,scars,early,wait:.32+Math.min(.33,.03*r)};
    if (early) settling.set(b.key,work);
    const big=r>=4 && !directed, count=Math.min(26,Math.round(r*5));
    let lastThud = -1, struck = false;
    const onChange = (landed, done, t) => {
      // Pile contacts have their own version. Rebuild walls only when a cut changes.
      infantry.losMemo?.clear();
      if (done) infantry.navV?.forget();
      // Allow a player on a surviving floor to stay in the fight. Check
      // the slab under their boots at release and actual debris on landing.
      if (!struck && !flight && !ride && !tankV && !dying && Math.hypot(ctrl.pos[0]-x, ctrl.pos[2]-z) < half*1.5+5) {
        const [u,v] = world.toB(b, ctrl.pos[0], ctrl.pos[2]);
        const y = ctrl.pos[1] - world.baseOf(b);
        const lostFloor = ctrl.grounded && ctrl.where?.b === b && !ctrl.where.rubble &&
          Math.abs(y - Math.round(y/S.H)*S.H) < .18 && floorGone(b,u,ctrl.pos[1],v);
        const heap = landed && y < 8 && world.pileAt(b,u,v);
        if (lostFloor || heap && (solidIn(heap,u,y+.52,v,.1) || solidIn(heap,u,y+1.23,v,.1))) {
          struck = true;
          hurtPlayer(lostFloor ? 30 : big ? 75 : 35, lostFloor ? 'the floor going out from under you' : 'falling masonry');
        }
      }
      if (landed && t - lastThud > .42 && Math.hypot(ctrl.pos[0]-x, ctrl.pos[2]-z) < 105) {
        lastThud = t;
        const at = [p[0], world.baseOf(b) + .35, p[2]];
        fx.dust(at, Math.min(10, count), [.48,.45,.42]);
        if (big) fx.smoke(at, 1.85, [0,0], .36, .55);
        sound.masonry(at,big,true);
      }
    };
    work.apply = prior=>{
      const h=bHoles(b);
      world.cols.delete(b.key);
      probe.invalidate();
      T?.town?.setState?.(b,'shot',h,{id:scars.length-1,prior},null,onChange);
      T?.doorView?.breach?.(b.key,dr=>h.fracture.brokenDoors.has(dr.id));
      infantry.holed?.(b.key,p,r+1.5);
      onChange(false,false,0);
      return h.fracture;
    };
    work.first=work.apply(null);
    sound.masonry(p,big);
    fx.masonry(p,r,!slip);
    fx.dust(p,count,[.55,.5,.45]);
    if (big) {
      fx.dustRing(p,Math.min(12,r));
      fx.smoke(p,2.2,[0,0],.5,.65);
      // The originating shell or charge supplies the detonation.
      fx.shake=Math.max(fx.shake,tremor(ctrl.pos,p,.105,112));
    }
    downT=-1e9;
    return 1;
  }
  function settleDamage(dt) {
    for (const [key,F] of settling) {
      if ((F.wait-=dt)>0) continue;
      settling.delete(key);
      const {q,b}=F;
      if (q!==homeS && !towns.full.has(q.key)) { world.cols.delete(key); continue; }
      if (F.early) {
        const full=F.apply(F.first);
        const hit=F.scars[F.scars.length-1];
        const drop=F.p.slice(), storey=planOf(b).H;
        drop[1]=world.baseOf(b)+Math.max(1,Math.round(hit[1]/storey))*storey;
        sound.masonry(drop,true);
        fx.masonry(drop,hit[3]*.7,false);
        const snag=looseSpan(planOf(b),full,F.scars.length-1);
        if (snag) settling.set(key,{q,b,snag,wait:.31+.045*snag[1]});
        break;
      }
      const {snag}=F;
      const [u,y,v,r]=snag, [x,z]=q.toWorld(b.O[0]+u*b.ex[0]+v*b.ez[0],b.O[1]+u*b.ex[1]+v*b.ez[1]);
      strikeBuilding(q,b,[x,world.baseOf(b)+y,z],r,true,snag);
      break;
    }
  }
  function damageBuildings(p, R) {
    const key = Math.round(p[0] * 4) + ',' + Math.round(p[2] * 4) + ',' + Math.round(clock.now() * 4); if (key === lastHitKey) return; lastHitKey = key;
    const r = Math.max(0.9, Math.min(5, R * 0.3));      // (what a blast breaks out of a wall is a good deal less than how far it's felt)
    for (const q of new Set([s, battleTown()])) { if (!q?.buildings || Math.hypot(q.cx - p[0], q.cz - p[2]) > (q.R || 300) + R + 80) continue; const [u, v] = q.toLocal(p[0], p[2]);
      for (const b of q.buildings) { if (b.type === 'ship') continue; const du = u - b.O[0], dv = v - b.O[1], lx = du * b.ex[0] + dv * b.ex[1], lz = du * b.ez[0] + dv * b.ez[1], m = r + R * 0.5; if (lx < -m || lz < -m || lx > b.w + m || lz > b.d + m) continue;
        strikeBuilding(q, b, [p[0], Math.max(p[1], landY(p[0], p[2]) + 0.8), p[2]], r); } } }
  // a hull pushing at something built (sim/armor.js ram: the point of its nose): a tank breaks in what's in front of it and goes on breaking it, further in the
  // longer it pushes; a carrier only raises its dust
  const ramT = new Map();
  const armorRam = (x, z, V, dt) => { const q = battleTown() || s; if (!q?.buildings) return; const [u, v] = q.toLocal(x, z);
    for (const b of q.buildings) { if (b.type === 'ship') continue; const du = u - b.O[0], dv = v - b.O[1], lx = du * b.ex[0] + dv * b.ex[1], lz = du * b.ez[0] + dv * b.ez[1]; if (lx < -1.5 || lz < -1.5 || lx > b.w + 1.5 || lz > b.d + 1.5) continue;
      if (Math.random() < dt * 6) fx.dust([x, landY(x, z) + 1 + Math.random() * 1.5, z], 6, [0.55, 0.5, 0.45]); if (V.kind !== 'tank') return;
      const M = ramT.get(b.key) || { t: 0, next: 0 }; ramT.set(b.key, M); M.t += dt; if (M.t < M.next) return; M.next = M.t + 0.3;
      strikeBuilding(q, b, [x, landY(x, z) + 1.2, z], 2.5 + Math.min(8, M.t * 3));
      return; } };
  let ruinsNear = [], ruinsT = 0, beamSnd = 0, sirenT = 0, smokeK = 0;
  // the great ships brought down, lying where they fell (gen/hulk.js; hulk/… in the save): drawn (render/capital.js wreckOf) and solid to everything
  // a great ship down (gen/hulk.js). Its decks are still in it, at the angle it lies: a level copy of them stands in the collision world far overhead,
  // and you walk that while you're inside (tiltStep, below); render/capital.js draws them where they really are, dark
  const hulkOf = v0 => { let v = v0; if (!v.dug) v = { ...v, ...restPose(v.model, v.x, v.z, v.yaw, landY, ((Math.abs(v.x * 7 + v.z * 13) % 100) / 100)) };      // (one brought down before wrecks were laid with their dock at the ground)
    { const L0 = LAYOUTS[v.model + '_decks']; for (const B of bedsOf(v, L0?.D, L0?.W)) if (!(planet.beds ||= []).some(q => q.x === B.x && q.z === B.z)) { planet.beds.push(B); const r = B.r + B.e + (B.x2 !== undefined ? Math.hypot(B.x2 - B.x, B.z2 - B.z) : 0); battleY.drop(B.x, B.z, r); farY.drop(B.x, B.z, r); try { terrain?.refresh(B.x, B.z, r); } catch { } } }
    const H = { ...v, wreck: true, livery: 4, colour: 0, length: 3500, name: 'wreck', ship: { model: 'none', at: { c: [1e9, 0, 1e9], facing: 0 } } }, L = LAYOUTS[v.model + '_decks'], Dk = L && hulkDecks(H, L);
    if (Dk) { H.dk = Dk; H.deckModel = v.model + '_decks'; try { H.deckB = structureOf(homeS, { id: `ship:hulk:${Math.round(v.x)},${Math.round(v.z)}`, model: H.deckModel, at: Dk.at, field: true, fleet: true }, () => true, null); H.deckB.plan = { ...H.deckB.plan, slabs: [...H.deckB.plan.slabs, { k: 0, y: L.deck, rects: [[L.ramp.x0, -1.6, L.ramp.x1, L.ramp.z1 + 0.3]] }] }; world.addStructure(H.deckB, homeS); } catch (e) { console.warn('wreck decks', e); H.dk = null; } }
    return H; };
  let tiltIn = null;      // the wreck whose decks you're on
  const tiltEnter = () => { if (tiltIn || flight || ride) return; for (const H of hulks) { if (!H.dk || Math.abs(ctrl.pos[0] - H.x) > 4000 || Math.abs(ctrl.pos[2] - H.z) > 4000) continue; if (H.dk.inShip(H.dk.ship(ctrl.pos), -0.3)) { tiltIn = H; return; } } };
  const hulks = [...store.deltas].filter(([k]) => k.startsWith('hulk/')).map(([, v]) => hulkOf(v)).filter(H => H.t <= clock.now());      // (one still falling when the game was saved has landed by now, or lands when its time comes: below)
  const hulksPending = [...store.deltas].filter(([k]) => k.startsWith('hulk/')).map(([, v]) => v).filter(v => v.t > clock.now());
  world.hulks = hulks;
  const bigShips = () => { let L = fleet.concat(decks.active); if (strikeView) L = L.concat(strikeView.C); return hulks.length ? L.concat(hulks) : L; };
  // the burnt towns round you (for their smoke, and for who's not walking about in them any more), and the one burning now
  // (and whoever was in a building that's come down is under it: nobody's shown standing where its floors were)
  let downB = [], holedB = [], downT = -1e9; const fellAt = (x, z) => { const now = performance.now(); if (now - downT > 4000) { downT = now; downB = []; holedB = []; for (const q of new Set([s, battleTown()])) for (const b of q?.buildings || []) { if (b.type === 'ship' || !store.getDelta('hit/' + b.key)) continue; if (fallen(bState(b))) downB.push([q, b]); else if (bHoles(b)) holedB.push([q, b]); } }
    for (const [q, b] of downB) { const [u, v] = q.toLocal(x, z), du = u - b.O[0], dv = v - b.O[1], lx = du * b.ex[0] + dv * b.ex[1], lz = du * b.ez[0] + dv * b.ez[1]; if (lx > 0 && lz > 0 && lx < b.w && lz < b.d) return true; } return false; };
  // (and nobody's shown standing on a floor that's gone out from under them, in a building that otherwise stands)
  const floorGone = (b, lx, y, lz) => { const h = world.holes(b); if (!h) return false; const lvl = Math.round((y - world.baseOf(b)) / h.S.H); if (h.fracture) return h.fracture.floorOpen(lvl,lx,lz); return lvl >= 1 && h.gone.has(h.S.index.get('f' + partCell(h.S.gx, lx) + ':' + partCell(h.S.gz, lz) + ':' + lvl)); };
  const lostAt = p => { for (const [q, b] of holedB) { const [u, v] = q.toLocal(p[0], p[2]), du = u - b.O[0], dv = v - b.O[1], lx = du * b.ex[0] + dv * b.ex[1], lz = du * b.ez[0] + dv * b.ez[1]; if (lx > 0 && lz > 0 && lx < b.w && lz < b.d && floorGone(b, lx, p[1], lz)) return true; } return false; };
  const burntAt = (x, z) => { if (fellAt(x, z)) return true; for (const R of ruinsNear) if (Math.hypot(x - R.cx, z - R.cz) < R.R) return true; const S = planetWar.cur; return !!S && Math.hypot(x - S.cx, z - S.cz) < S.R && clock.now() - S.t0 >= burnAt(S, x, z); };
  // the town's built again, as ruins, once the beam's done with it (and everything in it that stood is gone)
  async function rebuildBurnt(S) {
    const q = townOfKey(planet, S.key); if (!q || q === homeS) return; world.forget(q);
    if (!towns.full.has(q.key)) towns.dropShell(q.key);
    const T = towns.full.get(q.key); if (!T?.ready) return; const here = currentTown === T;
    towns.drop(T); towns.dropShell(q.key);
    const N = await towns.build(q); if (here) enterTown(N);
  }
  // the dreadnought's decks go (it's leaving, or breaking up): what stood in its bay goes with it, and so does anyone still aboard
  function strikeDecksOff(why) {
    const V = strikeView; if (!V?.deck) return; const B = V.board, aboard = !flight && !ride && B.inside(ctrl.pos), id = V.C.ship.id;
    for (const sh of ships) { if (sh.id === id || !sh.at || sh.fleet || !B.inside(sh.at.c) || flight?.ship.id === sh.id) continue; const b = placed.get(sh.id); if (b) { world.removeStructure(b); placed.delete(sh.id); } if (issuedShip?.id === sh.id) { dropDelta(shipKey(sh.id)); issuedShip = null; } else store.patchDelta(shipKey(sh.id), { destroyed: true }); }
    V.C.ship = { model: 'none', at: { c: [1e9, 0, 1e9], facing: 0 } }; V.deck = false; V.board = null; boardingView.update(null);
    capitalView.detachDeck(V.C);
    { const b = placed.get(id); if (b) { world.removeStructure(b); placed.delete(id); } } syncShips();
    if (aboard && !dying) dieFlow(why === 'broke up' ? 'still aboard the dreadnought when it broke up' : 'carried off aboard the dreadnought', 'overkill');
  }
  // the fight aboard it (sim/boarding.js): its marines whether you come or not; you, if you're on its decks; the charge on its lance
  function boardTick(dt, now, V) {
    const B = V.board, aboard = aboardDread() && !dying, c = toRender(...V.C.ship.at.c), near = Math.hypot(camera.position.x - c[0], camera.position.y - c[1], camera.position.z - c[2]) < 1100;
    if (aboard || B.fuse != null) planetWar.hold(dt, now);
    if (aboard && !V.armed) { V.armed = true; arm(); if (run?.area === 'dread') run.boarded = true;
      ui.toast(`<b>You're aboard it.</b> Its lance stands in the drum between the hulls: across this hull, out along an arm. A charge on the lance's coolant junction brings the ship down.`, '', 12000); }
    B.step(dt, aboard ? { pos: ctrl.pos, alive: player.hp > 0, low: Math.max(crouchK, proneK * 1.6), moving: ctrl.speed > 2.5, speed: ctrl.speed, yaw: cam.yaw } : null);
    boardingView.update(near ? B : null, dt, now);
    for (const S of B.shots) { if (S.n <= V.heardN) continue; V.heardN = S.n; if (!aboard) continue; sound.shot(S.from,{id:S.mg?'heavy':'rifle'}); if (!S.hit) { fx.sparks(S.to, 4, 3); if (Math.hypot(S.to[0] - ctrl.pos[0], S.to[2] - ctrl.pos[2]) < 3) { sound.crack(S.to); fx.shake = Math.max(fx.shake, 0.08); } } }
    for (const e of B.drain()) {
      if (e.type === 'alarm') { if (aboard) { ui.toast('<b>They know you\'re aboard.</b> The watch below is turning out.', 'bad', 7000); sound.siren(ctrl.pos); } }
      else if (e.type === 'hit') { if (aboard) hurtPlayer(e.dmg, 'a marine aboard the dreadnought', e.from); }
      else if (e.type === 'flank') { if (aboard) chud.log('One of them is coming round another way', 'bad'); }
      else if (e.type === 'fallback') { if (aboard) chud.log('The marines are giving ground', 'you'); }
      else if (e.type === 'down') { chud.log('Marine down', 'you'); if (run?.area === 'dread') run.marines = (run.marines || 0) + 1; }
      else if (e.type === 'planted') { ui.toast(`<b>The charge is on the lance's coolant junction.</b> ${FUSE} seconds. Get back to the bay and out.`, 'bad', 10000); sound.blip(300); if (run?.area === 'dread') run.charge = true; }
      else if (e.type === 'fuse') { ui.toast(`<b>${e.left} seconds</b> on the charge.`, 'bad', 3500); sound.blip(e.left > 10 ? 500 : 900); }
      else if (e.type === 'blow') { const p = B.toWorld(...B.L.charge); fx.blast(p, 30); sound.boom(p, 80); V.mine++; V.charged = true; planetWar.cripple(now); }
    }
  }
  function plantCharge() { const B = strikeView?.board; if (!B || !aboardDread()) return false; return B.plant({ pos: ctrl.pos }); }
  function strikeTick(dt) {
    const now = clock.now(), me = flight ? flight.pos : ctrl.pos;
    planetWar.step(dt, now, me, !inSpace && !dying && !paused);
    if ((ruinsT -= dt) <= 0) { ruinsT = 5; ruinsNear = planetWar.h.townsNear(me[0], me[2], 4000).filter(q => q !== homeS && townBurnt(q)).map(q => ({ cx: q.cx, cz: q.cz, R: q.R, g: landY(q.cx, q.cz), key: q.key, t0: planetWar.razed(q).t0 })); }
    for (const e of planetWar.drain()) {
      const S = e.S, C0 = strikeView?.C || { x: S.cx, y: S.g, z: S.cz }, d = Math.round(Math.hypot(S.cx - me[0], S.cz - me[2])), where = d < S.R ? 'right over you' : `${d < 1000 ? d + ' m' : (d / 1000).toFixed(1) + ' km'} ${compass(Math.atan2(S.cx - me[0], S.cz - me[2]))}`;
      if (e.type === 'warn') ui.toast(`<b>A ${esc(S.by)} dreadnought</b> is coming down through the clouds over <b>${esc(S.name)}</b>, ${where}. The sirens are going.${d < S.R + 200 ? ' <b>Get out of the town.</b>' : ''} It can be killed: four heat vents glow along its flanks, and with all four shot out it comes down.`, 'bad', 14000);
      else if (e.type === 'fire') ui.toast(`It's burning <b>${esc(S.name)}</b>.`, 'bad', 6000);
      else if (e.type === 'down') { ui.toast(`<b>The dreadnought is coming down.</b>${S.saved ? ` ${esc(S.name)} is saved.` : ''}`, '', 12000); sound.boom([C0.x, C0.y, C0.z], 90);
        warMove(S.byId, 'dread', { down: true, saved: S.saved });
        if (run?.area === 'dread' && run.key === S.key) { run.down = true; run.saved = S.saved; run.mine = !!strikeView?.mine; }      // (told at the debrief)
        else if (strikeView?.mine) { addDeed(store.meta, { t: now, who: player.name, area: 'sky', what: `brought down a ${S.by} dreadnought over ${S.name}${S.saved ? ', and saved the town' : ''}`, renown: S.saved ? 500 : 300 }); store.dirty.meta = true; } }
      else if (e.type === 'crash') { const H = S.rest, hk = hulkOf({ ...H, t: now }); hulks.push(hk); { const i = hulksPending.findIndex(q => q.x === H.x && q.z === H.z); if (i >= 0) hulksPending.splice(i, 1); }
        const fx0 = Math.sin(H.yaw), fz0 = Math.cos(H.yaw); for (let k = -5; k <= 5; k++) { const x = H.x + fx0 * k * 300, z = H.z + fz0 * k * 300, p = [x, landY(x, z), z]; if (k % 2 === 0) groundBlast({ p, R: 46, by: 'the dreadnought' }); else { fx.blast(p, 40); fx.dustRing(p, 80); } }
        sound.boom([H.x, H.y, H.z], 160); fx.shake = Math.max(fx.shake, tremor(me,[H.x,H.y,H.z],.24,1350));
        if (!flight && hulkPush(hk, [ctrl.pos[0], ctrl.pos[1] + 1, ctrl.pos[2]], 3)) hurtPlayer(9999, 'a dreadnought coming down on you');
        if (run?.area === 'dread' && run.key === S.key) run.endAt = now + 7;
        ui.toast(`<b>It's down.</b> The wreck lies ${Math.hypot(H.x - me[0], H.z - me[2]) < 1000 ? 'right by you' : `${(Math.hypot(H.x - me[0], H.z - me[2]) / 1000).toFixed(1)} km ${compass(Math.atan2(H.x - me[0], H.z - me[2]))}`}.`, '', 10000); }
      else if (e.type === 'gone') { if (run?.area === 'dread' && run.key === S.key) run.endAt = now + 2; }
      else if (e.type === 'burnt') { warMove(S.byId, 'dread', { burnt: true }); if (run?.area === 'dread' && run.key === S.key) run.burnt = true; ui.toast(S.down != null ? `<b>${esc(S.name)}</b> is gone.` : `<b>${esc(S.name)}</b> is gone. The dreadnought hangs over what's left of it.`, 'bad', 9000); ruinsT = 0; rebuildBurnt(S).catch(err => console.error('ruins', err)); }
      else if (e.type === 'news') { warMove(S.byId, 'news', null, -2); ui.toast(`<b>News:</b> a ${esc(S.by)} dreadnought burned <b>${esc(S.name)}</b> to the ground, ${Math.round(e.d / 1000)} km ${compass(e.dir)}.`, 'warn', 9000); }
    }
    dreadTick(now); airTick(now); awayBattles(dt);
    // the burnt towns smoke for days (and burn for the first hours)
    if ((smokeK -= dt) <= 0) { smokeK = 0.2; const w = weatherAt(planet, now, ctrl.pos).wind;
      for (const R of ruinsNear) { const age = now - R.t0; if (age > planet.dayLength * 3) continue; for (let k = 0; k < 4; k++) { const a = hashStr(k * 31 + 7, R.key) / 4294967296 * 6.283, r = R.R * (0.2 + 0.6 * (hashStr(k * 17 + 3, R.key) / 4294967296)), x = R.cx + Math.cos(a) * r, z = R.cz + Math.sin(a) * r, y = landY(x, z);
        if (age < planet.dayLength / 6) { fx.flame([x, y + 2, z], 6, w); fx.burnLight?.([x, y + 2, z], 3, 1); } fx.smoke([x, y + 6, z], 14, w, 0.05, 0.5); } } }
    // the one going on: its ship, its sirens, its beam and what the beam does
    const S = planetWar.cur;
    for (let i = hulksPending.length - 1; i >= 0; i--) if (hulksPending[i].t <= now) hulks.push(hulkOf(hulksPending.splice(i, 1)[0]));
    if (!S) { if (strikeView) { strikeDecksOff('left'); const V = strikeView, gone = new Set([...V.vents, ...V.escort]); war.craft = war.craft.filter(c => !gone.has(c)); for (const m of V.ventMesh) scene.remove(m);
      capitalView.group.remove(V.C.mesh); V.C.mesh = null; scene.remove(V.beam); scene.remove(V.hit); strikeView = null; } return; }
    const tt = now - S.t0, P = shipAt(S, tt);
    if (!strikeView || strikeView.key !== S.key) {
      const C = { model: PW_MODEL, name: 'dreadnought', x: P.x, y: P.y, z: P.z, yaw: P.yaw, colour: 0, livery: 3, length: HULLS[PW_MODEL].length, span: HULLS[PW_MODEL].span, enemy: true, deckW: HULLS[PW_MODEL].decks[0], deckD: HULLS[PW_MODEL].decks[1], ship: { model: 'none', at: { c: [1e9, 0, 1e9], facing: 0 } } };
      const beam = new THREE.Group(), add = (r, col, op) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, 1, 20, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.frustumCulled = false; beam.add(m); return m; };
      add(8, 0xfff6e6, 0.95); add(20, 0xff9a48, 0.32); add(46, 0xff5010, 0.1);
      const core = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); core.frustumCulled = false; beam.add(core);
      // where it meets the ground: a white-hot boil of fire, and the glare off it
      const hit = new THREE.Group(); for (const [r, col, op] of [[18, 0xfff2d8, 0.95], [42, 0xffa040, 0.45], [90, 0xff5a10, 0.16]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, 6.2832, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.frustumCulled = false; hit.add(m); }
      hit.visible = false; scene.add(hit);
      beam.visible = false; scene.add(beam); strikeView = { key: S.key, C, beam, core, hit, bi: 0, list: null, vents: [], ventMesh: [], escort: [], hull: { side: 'raider', alive: true, f: { pos: [P.x, P.y, P.z], vel: [0, 0, 0] }, name: 'dreadnought' }, gunT: 0, boomT: 0, mine: 0, left: VENTS.length, deck: false, board: null, heardN: 0 };
      // its heat vents: what can be shot out of it (sim/aircombat.js spawnFixed). Each a port in the flank: a steel throat with the reactor's heat glowing down it
      for (const v of VENTS) { strikeView.vents.push(war.spawnFixed('heat vent', 'raider', shipPoint(P, v), VENT_R, VENT_HP));
        const g = new THREE.Group(), sg = Math.sign(v[0]); const throat = new THREE.Mesh(new THREE.CylinderGeometry(22, 26, 18, 20, 1, true).rotateZ(Math.PI / 2).translate(sg * 5, 0, 0), new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.5, metalness: 0.9, side: THREE.DoubleSide }));
        const heat = new THREE.Mesh(new THREE.CircleGeometry(21, 24).rotateY(sg * Math.PI / 2).translate(sg * 2, 0, 0), new THREE.MeshBasicMaterial({ color: 0xff7a22, side: THREE.DoubleSide, fog: false }));
        const glare = new THREE.Mesh(new THREE.SphereGeometry(40, 16, 10), new THREE.MeshBasicMaterial({ color: 0xff6a18, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        for (const m of [throat, heat, glare]) { m.frustumCulled = false; g.add(m); } g.userData = { heat, glare }; scene.add(g); strikeView.ventMesh.push(g); }
      // its escort; and the town's own fighters go up to meet it
      for (let k = 0; k < 3; k++) strikeView.escort.push(war.spawn(['needle', 'shade', 'needle'][k], 'raider', [P.x + (k - 1) * 300, P.y - 300, P.z + 200 * k], P.yaw, 150));
      strikeView.base=airbase({x:S.cx,z:S.cz,dir:S.bearing+Math.PI/2},'ours',farY);
      for(let k=0;k<2;k++)strikeView.escort.push(launchCraft(war,strikeView.base,['interceptor','striker'][k],k?45:-45,140));
      const q = townOfKey(planet, S.key);      // each building, and when the beam gets to it
      strikeView.list = q ? q.buildings.map(b => { const [x, z] = q.toWorld(b.O[0] + b.ex[0] * b.w / 2 + b.ez[0] * b.d / 2, b.O[1] + b.ex[1] * b.w / 2 + b.ez[1] * b.d / 2); return { x, z, y: (q.h ?? landY(x, z)) + (b.floors || 2) * 3.2, tb: burnAt(S, x, z) }; }).sort((a, b) => a.tb - b.tb) : [];
      while (strikeView.bi < strikeView.list.length && strikeView.list[strikeView.bi].tb < tt - 2) strikeView.bi++;      // (picked up halfway: what's burnt is burnt)
    }
    const V = strikeView, C = V.C; Object.assign(C, { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch || 0, roll: P.roll || 0 });
    const isDown = S.down != null; V.hull.f.pos = [P.x, P.y, P.z];
    // its decks (tools/gen-harrow.mjs): a place to stand for as long as it hangs still; gone when it gets under way or breaks up
    { const want = !isDown && tt >= PW_ARRIVE + 1 && tt < PW_AWAY;
      if (want && !V.deck) { const c = Math.cos(P.yaw), s = Math.sin(P.yaw), [mx, my, mz] = HULLS[PW_MODEL].dock, DD = C.deckD, f = Math.atan2(-c, s), wx = P.x + mx * c + mz * s, wz = P.z - mx * s + mz * c;
        C.ship = { id: `ship:${homeS.key}:dread`, model: PW_MODEL + '_decks', name: `${S.by} dreadnought`, at: { c: [wx + Math.sin(f) * DD / 2, P.y + my, wz + Math.cos(f) * DD / 2], facing: f }, field: true, fleet: true, colour: 4, owner: 'enemy', ownerName: S.by };
        V.deck = true; V.board = new Boarding(LAYOUTS[C.ship.model], C.ship.at); syncShips(); }
      else if (!want && V.deck) strikeDecksOff(isDown ? 'broke up' : 'left'); }
    if (V.board) boardTick(dt, now, V);
    // the vents ride with it; one shot out burns; the last one gone, down it comes
    { let left = 0; V.vents.forEach((c, i) => { const p = shipPoint(P, VENTS[i]), g = V.ventMesh[i]; c.f.vel = [(p[0] - c.f.pos[0]) / Math.max(dt, 1e-3), (p[1] - c.f.pos[1]) / Math.max(dt, 1e-3), (p[2] - c.f.pos[2]) / Math.max(dt, 1e-3)]; c.f.pos = p;
        g.position.set(...toRender(...p)); g.rotation.set(P.pitch || 0, P.yaw, P.roll || 0, 'YXZ'); g.userData.heat.visible = g.userData.glare.visible = c.alive && !isDown; if (c.alive) { left++; g.userData.glare.scale.setScalar(0.9 + Math.sin(tt * 5 + i) * 0.12 + (1 - c.hp / c.maxHp) * 0.5); }
        else if (Math.random() < dt * 14) { fx.flame(p, 10); fx.smoke([p[0], p[1] + 6, p[2]], 20, [0, 0], 0.04, 0.6); } });
      if (left < V.left && !isDown) { V.left = left; const p = V.vents.find(c => !c.alive && !c.said); if (p) { p.said = true; const sh = fx.shake; fx.blast(p.f.pos, 40); fx.shake = sh; sound.boom(p.f.pos, 30); }
        if (left) ui.toast(`A heat vent's gone. <b>${left} left.</b>`, '', 5000); else planetWar.cripple(now); } }
    // its guns: at whatever of yours or the town's is in the air near it
    if (!isDown && (V.gunT -= dt) <= 0) { V.gunT = 0.16; let tg = null, bd = 2400;
      for (const c of war.craft) { if (!c.alive || c.fixed || c.side === 'raider') continue; if (c === myCraft && docking?.C === C && docking.s > docking.sMid) continue;      // (down the line of its own bay, close in: none of its guns bear there)
        const d = Math.hypot(c.f.pos[0] - P.x, c.f.pos[1] - P.y, c.f.pos[2] - P.z) - 900; if (d < bd) { bd = d; tg = c; } }
      if (tg) { let gun = null, gd = Infinity; for (const q of PW_GUNS) { const p = shipPoint(P, q), d = Math.hypot(p[0] - tg.f.pos[0], p[1] - tg.f.pos[1], p[2] - tg.f.pos[2]); if (d < gd) { gd = d; gun = p; } }
        if (gd < 2000) { const tof = gd / 950, a = [tg.f.pos[0] + tg.f.vel[0] * tof - gun[0] + (Math.random() - 0.5) * gd * 0.07, tg.f.pos[1] + tg.f.vel[1] * tof - gun[1] + (Math.random() - 0.5) * gd * 0.07, tg.f.pos[2] + tg.f.vel[2] * tof - gun[2] + (Math.random() - 0.5) * gd * 0.07], l = Math.hypot(...a) || 1;
          war.rounds.push({ p: gun, v: a.map(q => q / l * 950), life: 2.2, from: V.hull }); if (Math.random() < 0.2) sound.shot?.(gun, { energy: true, heavy: true }); } } }
    // coming down: it breaks up as it falls
    if (isDown && !S.crashed && (V.boomT -= dt) <= 0) { V.boomT = 0.22; const p = shipPoint(P, [(Math.random() - 0.5) * 800, (Math.random() - 0.5) * 300, -1700 + Math.random() * 3300]), sh = fx.shake; fx.blast(p, 34); fx.smoke(p, 40, [0, 0], 0.04, 0.7);
      fx.shake = Math.max(sh, tremor(me,p,.14,760)); if (Math.random() < 0.4) sound.boom(p, 40); }
    const dMe = Math.hypot(S.cx - me[0], S.cz - me[2]);
    if (tt < PW_FIRE && (sirenT -= dt) <= 0) { sirenT = 4; sound.siren([S.cx, S.g + 20, S.cz]); }
    // the keel lights as it charges, and burns while it fires
    const keel = shipPoint(P, PW_LANCE), charging = !isDown && tt > PW_FIRE - 9 && tt < PW_DONE, B = beamAt(S, tt);
    V.beam.visible = charging; if (charging) { const k = B ? 1 : (tt - (PW_FIRE - 9)) / 9, r = toRender(...keel); V.beam.position.set(...r); V.core.scale.setScalar(20 + 50 * k);
      fx.burnLight?.(keel, 4 * k, 0);
      for (const m of V.beam.children) if (m !== V.core) { if (!B) { m.scale.set(0.001, 0.001, 0.001); continue; } const gy = landY(B[0], B[1]), L = keel[1] - gy, dx = B[0] - keel[0], dz = B[1] - keel[2];
        m.scale.set(1 + Math.sin(tt * 37 + m.id) * 0.08, Math.hypot(L, dx, dz), 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(dx, -L, dz).normalize()); } }
    V.hit.visible = !!B; if (B) { const gy = landY(B[0], B[1]); V.hit.position.set(...toRender(B[0], gy, B[1])); V.hit.scale.setScalar(0.85 + Math.sin(tt * 23) * 0.12 + Math.random() * 0.1); }
    if (B) { const gy = landY(B[0], B[1]), p = [B[0], gy, B[1]], w = weatherAt(planet, now, ctrl.pos).wind;
      fx.flame([p[0], gy + 3, p[2]], 12, w); fx.flame([p[0], gy + 3, p[2]], 9, w); fx.smoke([p[0], gy + 8, p[2]], 22, w, 0.04, 0.6); fx.burnLight?.(p, 6, 1);
      if ((beamSnd -= dt) <= 0) { beamSnd = 1.1; sound.beam(p); }
      // you, under it: there's nothing left of anyone under it, and near it the heat takes the skin off you
      if (!flight) { const d = Math.hypot(ctrl.pos[0] - p[0], ctrl.pos[2] - p[2]); if (d < BEAM_R + 4) hurtPlayer(9999, "a dreadnought's beam", p); else if (d < 70) hurtPlayer(Math.ceil(dt * 90 * (1 - d / 70)), "the heat of a dreadnought's beam", p); }
      fx.shake = Math.max(fx.shake, tremor(me,p,.11,340)); }
    // each building as the beam reaches it: it goes up
    let n = 0; while (V.bi < V.list.length && V.list[V.bi].tb <= (isDown ? Math.min(tt, S.down) : tt)) { const b = V.list[V.bi++]; if (n++ > 3) continue; const p = [b.x, b.y, b.z], sh = fx.shake; fx.blast(p, 26); fx.shake = Math.max(sh, tremor(me,p,.17,310));
      if (Math.random() < 0.5) sound.boom(p, 12); wrecks.blastAt(p, 24); }
  }
  let pilot=null;
  const decks=new FlightDecks(capitalView,C=>{
    const b=structureOf(homeS,C.ship,()=>true,planet);
    world.addStructure(b,homeS);
    placed.set(C.ship.id,b);
  },C=>{
    const b=placed.get(C.ship.id);
    if(b)world.removeStructure(b);
    placed.delete(C.ship.id);
  });
  world.flightDecks=[];
  function updateDecks(){
    const active=world.flightDecks;
    active.length=0;
    if(pilot)active.push(pilot.base,pilot.enemy);
    else if(sortie?.base)active.push(sortie.base,sortie.enemyBase);
    else if(raid?.base)active.push(raid.base,raid.enemyBase);
    else if(front.bases)active.push(front.bases.ours,front.bases.theirs);
    else if(strikeView?.base)active.push(strikeView.base);
    decks.update(active);
  }
  function stagePilot(zone){
    const q=zone.T?.town, b=q?(planetWar.cur?.key===q.key?planetWar.cur:planetWar.begin(q,clock.now(),zone.T.enemy)).bearing+Math.PI/2:Math.random()*Math.PI*2;
    const axis=zone.F || {x:(q||homeS).cx,z:(q||homeS).cz,dir:b};
    const model=fighterOf(tierOf(recordOf(store.meta,store.savedPlayer.name).renown));
    const base=airbase(axis,'ours',farY);
    pilot={zone,model,base,enemy:airbase(axis,'theirs',farY),phase:'walk',t:0};
    updateDecks();
    ctrl.mode='walk';
    ctrl.pos=launchPosition(base,14,-40,.04);
    ctrl.vel=[0,0,0];
    ctrl.facing=cam.yaw=base.facing-Math.atan2(14,19);
    cam.pitch=.13;
    cockpitView=false;
  }
  function boardFighter(){
    if(pilot.phase!=='walk' || boardRange(pilot,ctrl.pos)>3.2)return;
    const z=pilot.zone;
    pilot.phase='seated';
    keys.clear();
    jumpQueued=trigger=wantShot=firing=false;
    if(z.kind==='home')skyBegin();
    else if(z.kind==='dread')dreadBegin(z.T);
    else airJoin(z.F);
    catapult(flight,pilot.base,0);
    cam.dist=cam.cur=flight.L.D*1.24;
    cam.pitch=.17;
  }
  function launchStep(dt){
    if(pilot.phase!=='launch')return;
    pilot.t+=dt;
    if(!catapult(flight,pilot.base,pilot.t))return;
    pilot.phase='flying';
    aimDir=flight.fwd.slice();
    joinWar();
    if(sortie)sortie.begin(myCraft);
    ui.toast('Clear of the Bastion · Flight controls released','',2400);
  }
  async function prepareCarrier(progress){
    if(!pilot)return;
    if(!await decks.prepare(progress)){
      // Missing art must never strand the player on an invisible flight deck.
      ctrl.pos=launchPosition(pilot.base,0,-30);
      boardFighter();
      pilot.phase='launch';
      ui.toast('Hangar unavailable · Launching on the rail','warn');
    }
  }
  const front = new FrontBattle({ planet, war, ground: landY, hooks: { blast: e => { infantry.blast(e.p, e.R); if (battleNear(e.p, 9000)) { groundBlast(e); sound.boom(e.p, e.R); } } } });      // (sim/front.js: where your nation is at war, the war is on near its border)
  const fleetWar = new FleetWar({ war, fleet, ground: groundY, hooks: { blast: e => { groundBlast(e); sound.boom(e.p,e.R); } } }), fleetWarView = new FleetWarView(scene, shipView, fx, renderer);
  let myCraft = null, raid = null, firing = false;
  // ---- the areas (game/service.js): a run in one of them, told as a deed on your record and paid when it ends
  // sky battles (game/sky.js): a sortie over the home town in an issued fighter, two wingmen with you, the raiders in waves
  let sortie = null, run = null, groundRun = null; const sortieHud = document.createElement('div'); sortieHud.className = 'sortie hidden'; document.getElementById('ui').append(sortieHud);
  const compass = b => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round((((-b + Math.PI * 2.5) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / (Math.PI / 4)) % 8];
  function skyBegin(Z = null) {      // Z: a zone of the war ({ T, name, enemyId, level }); none: over home
    if (flight) { leaveWar(); flight = null; }
    if (raid) { for (const c of raid.raiders.concat(raid.defenders)) war.craft = war.craft.filter(x => x !== c); raid = null; }
    const T = Z?.T || [homeS.cx, homeS.h, homeS.cz], over = Z?.name || homeS.name, b = pilot?.base.facing ?? Z?.bearing ?? Math.random() * Math.PI * 2, tier = tierOf(recordOf(store.meta, store.savedPlayer.name).renown);
    const model = fighterOf(tier);      // (a better name gets a better fighter)
    const base=pilot?.base || airbase({x:T[0],z:T[2],dir:b},'ours',farY);
    const [x,y,z]=launchPosition(base);
    const sh = { id: 'issued:sky:' + Math.floor(clock.now()), model, name: `${player.given}'s ${model}`, colour: 4 };
    flight = new Flight(world, planet, sh, [x, y, z], b); flight.onGround = false; flight.vtol = false; flight.vel = [Math.sin(b) * 150, 12, Math.cos(b) * 150]; flight.throttle = 0.75; flight.issued = { x: T[0], z: T[2], sky: true };
    ctrl.mode = 'pilot'; ctrl.pos = [x, y + 2.4, z]; ctrl.vel = [0, 0, 0]; camDist = cam.dist; cam.dist = cam.cur = Math.max(22, flight.L.D * 1.6); cam.pitch = 0.25; cam.yaw = b; aimDir = null; aimSt = {}; if(!pilot)joinWar();
    sortie = new SkySortie(war, { town: T, bearing: b, waves: wavesFor(Z?.level || 0, SKY_WAVES) }); sortie.base=base;
    sortie.enemyBase=pilot?.enemy || airbase({x:T[0],z:T[2],dir:b},'theirs',farY);
    if(!pilot)sortie.begin(myCraft);
    run = { area: 'sky', t0: clock.now(), town: over, enemyId: Z?.enemyId ?? null, line: !!Z?.T };
    ui.toast(Z?.T ? `<b>Over ${esc(over)}.</b> Their fighters are coming in from the ${compass(b)}, and gunships for our positions. You and two wingmen: keep them off the line.` : `<b>Sky battle over ${esc(over)}.</b> Raiders are coming in from the ${compass(b)}. You and two wingmen are all that's up: keep them off the town.`, 'bad', 10000);
  }
  let sortieSaid = '';
  function skyTick(dt) {
    const S = sortie; if (!S) return;
    S.step(dt);
    for (const e of S.drain()) {
      if (e.type === 'wave') ui.toast(`<b>Wave ${e.k + 1} of ${e.of}</b>: ${e.n} raiders from the ${compass(e.from)}${e.gunships ? `, ${e.gunships === 1 ? 'a gunship' : e.gunships + ' gunships'} making for the town` : ''}.`, 'bad', 7000);
      else if (e.type === 'clear' && e.of > e.k) ui.toast(`<b>Wave cleared.</b> Missiles back, the hull patched. ${e.of - e.k} more to come.`, '', 6000);
      else if (e.type === 'strike') { fx.blast(e.at, 9); fx.dustRing(e.at, 14); sound.boom(e.at, 8); fx.shake = Math.max(fx.shake,tremor(ctrl.pos,e.at,.15,180));
        for (const b of nearBuildingsOf(e.at, 30)) if (!store.getDelta('scorch/' + b.key)) store.patchDelta('scorch/' + b.key, { t: clock.now() });      // (what they hit stays hit)
        if (!S.saidStrike || S.t - S.saidStrike > 25) { S.saidStrike = S.t; ui.toast(`A gunship is hitting <b>${esc(run?.town || homeS.name)}</b>.`, 'bad', 4000); } }
      else if (e.type === 'winglost') ui.toast('A wingman is down.', 'bad', 4000);
      else if (e.type === 'done' && e.won) S.endAt = S.t + 3;
    }
    if (S.endAt && S.t >= S.endAt) { sortieEnd('home'); return; }
    if (!flight && !dying) { sortieEnd(S.won ? 'home' : 'crashed'); return; }      // (flew it into something, or it came apart round you: player/flight.js, afterFlight)
    // the plate at the top: where the fight's got to
    const guns = S.cur.filter(c => c.alive && !c.gone && c.bomber).length;
    const head = S.phase === 'lull' ? `Next wave in ${Math.max(0, Math.ceil(S.next - S.t))} s` : S.phase === 'fight' ? `Wave ${S.k + 1} of ${S.waves.length} · ${S.left} left${guns ? ` · <span class="hot">${guns === 1 ? 'a gunship' : guns + ' gunships'} on the town</span>` : ''}` : S.won ? 'The town is safe' : '';
    sortieHud.classList.remove('low');
    const html = `<b>${head.replace('The town is safe', run?.line ? 'The sky is ours' : 'The town is safe').replace('on the town', run?.line ? 'on the line' : 'on the town')}</b><small>${S.kills} shot down${S.strikes ? ` · ${run?.line ? 'the line' : 'the town'} hit ${S.strikes} time${S.strikes === 1 ? '' : 's'}` : ''}</small>`;
    if (html !== sortieSaid) { sortieHud.innerHTML = html; sortieSaid = html; } sortieHud.classList.remove('hidden');
  }
  // Every exit, including direct withdrawal, settles the mission once.
  async function runDone({ area, what, R, pay = 0, title, sub }) {
    if (exiting || dying) return;
    exiting = true;
    pauseDuty();
    const route = routeAfterRun;
    routeAfterRun = null;
    const t = clock.now(), fam = recordOf(store.meta, store.savedPlayer.name), D = addDeed(store.meta, { t, who: player.name, area, what, renown: R.total }); store.dirty.meta = true; pay += payOf(R);      // (game/service.js: paid by what was done)
    if (pay) payService(store, pay);
    store.log({ t, type: 'deed', who: player.id, whoName: player.name, area, what, renown: R.total }); await save();
    if (dying) return;
    await threatPasses();
    const told = warSaid.join(' '); if (told) { warLast = told; warSaid = []; awayTally = {}; }
    const action = route || await report({ pay, record:fam, title, sub, parts:R.parts, total:R.total,
      before:D.before, after:D.after, repeat:recent && recent.id!=='dread' });
    await afterAction(action);
  }
  function sortieEnd(end) {
    const S = sortie; if (!S || S.ending) return; S.ending = true;
    const st = S.stats(end), R = skyRenown(st); S.end(); sortieHud.classList.add('hidden'); sortie = null; const r = run; run = null;
    if (r.enemyId != null) warMove(r.enemyId, 'sky', st);
    if (r.line) for (const q of R.parts) if (q[0] === 'the town kept safe') q[0] = 'the line kept from their gunships';
    const flying = flight?.issued?.sky; if (flying) { leaveWar(); flight = null; cam.dist = camDist; ctrl.mode = 'walk'; }      // (handed back)
    const of = st.waves, what = st.won ? `saw off all ${of} waves ${r.line ? '' : 'of raiders '}over ${r.town}${st.kills ? `, ${st.kills} shot down` : ''}` : `held off ${st.cleared} of ${of} waves over ${r.town}${st.kills ? `, ${st.kills} shot down` : ''}${end === 'ejected' ? ', then was shot down and bailed out' : end === 'crashed' ? ', then crashed' : ''}`;
    runDone({ area: 'sky', what, R, pay: st.kills * 150 + st.cleared * 100, title: st.won ? (r.line ? 'The sky is ours' : 'The town is safe') : end === 'ejected' ? 'Shot down' : end === 'crashed' ? 'Down in the wreck' : 'Sortie over', sub: `${player.name} · sky battle over ${r.town}` });
  }
  // ground battles: onto the line of your nation's war on land (sim/infantry.js, sim/front.js); over when you leave it
  function groundBegin(F0 = null) {
    const nat = myNation(), F = F0 || nat && frontsOf(planet, nat).find(onLand);
    if (!F) { ui.toast(`<b>${esc(planet.name)}</b> has no war on land just now: nowhere to fight on foot. You're sent up instead.`, 'warn', 9000); skyBegin(); return; }
    if (player.soldier?.nation !== nat.id) player.soldier = { nation: nat.id, rank: 0, kills: 0, since: clock.now() }; store.touchPlayer(); deployFlow(true, 72, F);
    groundRun = { kills0: player.soldier.kills || 0, taken: 0, front: F.b.name, enemyId: F.b.id };
  }
  function groundEnd() {
    const G = groundRun; if (!G) return; groundRun = null; const st = { kills: (player.soldier?.kills || 0) - G.kills0, taken: G.taken, won: !!G.won, lost: !!G.lost }, R = groundRenown(st);
    if (st.won) { R.parts.push(['all three objectives ours', 120]); R.total += 120; }
    warMove(G.enemyId, 'ground', st); player.footDuty = null; store.touchPlayer();
    runDone({ area: 'ground', what: `${st.won ? 'took the whole line from' : st.lost ? 'was on the line when it broke, against' : 'fought on the line against'} ${G.front}${st.kills ? `: ${st.kills} of theirs put down` : ''}${st.taken ? `, ${st.taken} objective${st.taken === 1 ? '' : 's'} taken` : ''}`, R, title: st.won ? 'The line is ours' : st.lost ? 'The line is lost' : 'Off the line', sub: `${player.name} · the line against ${G.front}` });
  }
  // ---- the battle on the line as a battle (sim/battleplan.js): each side's turn to attack, its guns first; your side's orders said as they're given
  let battle = null, battleSaid = '', battleN = 0, battleSyncT = 0;
  // the battle on front F as the save has it (game/campaign.js): null where it's not your nation's war. fresh: fought on by the clock up to now first
  function battleRec(F, fresh = false) {
    const nat = myNation(); if (!nat || F.a !== nat) return null; const now = clock.now(), R = frontOf(camp(), F.b.id, now);
    if (fresh || !R.battle) { const { results } = battleNow(R, now); for (const q of results) warTold(F.b, q, true); if (R.battle.t > now) R.battle.t = now; store.dirty.meta = true; }      // (you come up on it as it begins, if there was a lull)
    return R;
  }
  // you've come up on it: the men and the works stand as the battle has them, with what each side has left and the objectives whose they are
  function battleStart(F, unseen = false) {
    groundWarmLeft = airWarmLeft = 0;
    stopGround();
    if(airlift.player)airlift.player.fresh=true;
    infantryView.contact=bodyContact;
    infantry.press = pressOf(warStage({ length: recordOf(store.meta, store.savedPlayer.name).falls || 0 }, (clock.now() - EPOCH) / planet.dayLength)); infantry.setup(F); battleSaid = '';
    if(params.get('assault')==='mixed' && params.get('auto')==='line'){
      battle=null;
      const {O}=infantry.muster();
      const drop=infantry.at(...infantry.clear(O.a-9,O.s+6,.7));
      drop[1]+=.1;
      ctrl.pos=drop;
      ctrl.facing=cam.yaw=Math.atan2(O.pos[0]-drop[0],O.pos[2]-drop[2]);
      return;
    }
    const R = battleRec(F), B = R?.battle; if (B && B.t > clock.now()) { battle = null; return; }      // (a lull: the lines are manned, nobody's attacking)
    if (B) infantry.obj.forEach((O, i) => { O.prog = B.obj[i]; O.owner = B.obj[i] > 0 ? 'ours' : B.obj[i] < 0 ? 'theirs' : null; });
    battle = new BattlePlan(infantry, { blast: shellBlast, reserve: B ? B.g : null, first: B?.turn || null }); battleN = B?.n || 0;
    // Urban fronts use the same turn, objective, reserves and battle clock as the wider war.
    if(infantry.town && battle.O && !battle.over)infantry.muster(battle);
    if (B) { front.air = B.air; front.sky = B.sky; }
    // Give a distant front some history before the player arrives. Never run
    // a minute of AI, movement and collisions synchronously on the first frame.
    if (unseen) {
      groundWarmLeft = Math.ceil((40 + Math.random() * 70) * 10);
      airWarmLeft = 30 + Math.random() * 60;
    }
  }
  let groundWarmLeft = 0, airWarmLeft = 0, battleSeen = false;
  const combatClock = new CombatClock(), fieldMotion = new FieldMotion();
  let combatTimer = null;
  function stopGround() {
    clearTimeout(combatTimer);
    combatTimer = null;
    combatClock.reset();
  }
  function groundSide() {
    return infantry.F && battleSeen && !flight && !ride && player.soldier &&
      nationsOf(planet)[player.soldier.nation] === infantry.F.a ? 'ours' : null;
  }
  function groundStep(dt) {
    const side = groundSide();
    const you = battleSeen ? {pos:ctrl.pos, side, weapon:player.weapon, alive:player.hp>0 && !airlift.player && !protectedPlayer(), tank:tankV,
      low:Math.max(crouchK,proneK*1.6), speed:ctrl.speed, yaw:cam.yaw} : null;
    if (battleSeen) fieldMotion.capture(infantry.men);
    stepGround(dt, infantry, armor, battle ? delta => battleTick(delta,side,battleSeen) : null, you);
  }
  function pumpGround() {
    if (!running || protectedPlayer() || paused || document.hidden || (!infantry.F && !armor.rounds.length)) {
      stopGround();
      return;
    }
    const start = performance.now();
    const delay = combatClock.advance(start, battleSeen || tankV, groundStep);
    // A draw may have already consumed the tick before the timer fires.
    if (combatTimer === null) combatTimer = setTimeout(() => {
      combatTimer = null;
      pumpGround();
    }, Math.max(1, Math.ceil(delay - (performance.now() - start))));
  }
  document.addEventListener('visibilitychange', stopGround);
  let warmPending = false;
  function advanceDistantFront(near) {
    if (near || flight || sortie || raid || !front.F || infantry.F !== front.F) {
      groundWarmLeft = airWarmLeft = 0;
      return;
    }
    if (!groundWarmLeft && !airWarmLeft) return;
    if (warmPending) return;
    // Only the extra history runs between frames. Real-time combat keeps its
    // normal clock even if the browser never offers any idle time.
    if (typeof requestIdleCallback === 'function') {
      const current = battle;
      warmPending = true;
      requestIdleCallback(deadline => {
        warmPending = false;
        if (!running || paused || battle !== current || battleSeen || flight || sortie || raid ||
            !front.F || infantry.F !== front.F || deadline.timeRemaining() < 2) return;
        warmFront(performance.now() + Math.min(2, deadline.timeRemaining() - 1));
      });
    } else warmFront(performance.now() + 0.8);
  }
  function warmFront(stop) {
    if (!battle || battle.over) groundWarmLeft = 0;
    if (groundWarmLeft) {
      for (let k = 0; k < 8 && groundWarmLeft && !battle.over; k++) {
        battle.step(0.1);
        infantry.step(0.1, null);
        armor.step(0.1, null);
        groundWarmLeft--;
        if (performance.now() >= stop) break;
      }
      // Let battleTick commit a victory to the campaign if the line broke
      // during catch-up. Suppress only the historical sounds and effects.
      if (!battle.over) battle.drain();
      infantry.drain();
      armor.events.length = 0;
    }
    if (airWarmLeft && performance.now() < stop) {
      const nat = myNation();
      for (let k = 0; k < 8 && airWarmLeft; k++) {
        front.step(1 / 30, nat, ctrl.pos);
        war.step(1 / 30, false);
        airWarmLeft = Math.max(0, airWarmLeft - 1 / 30);
        if (performance.now() >= stop) break;
      }
    }
  }
  const UI_QUIET = new Proxy({}, { get: () => () => {} }), uiReal = ui, chudReal = chud, soundReal = sound, sortieHudOff = () => { if (!sortie) sortieHud.classList.add('hidden'); };
  const liveWar = !params.has('slot') || params.has('livewar');
  // what the fight's done to it goes into the save as it goes (the reserves are the battle's own: sim/battleplan.js counts them down there)
  function battleSync(leaving = false) {
    const F = infantry.F, R = F && battleRec(F), B = R?.battle; if (!B || !battle || B.n !== battleN) return;
    B.obj = infantry.obj.map(O => O.owner === 'ours' ? 1 : O.owner === 'theirs' ? -1 : 0); B.turn = battle.A; B.t = clock.now(); store.dirty.meta = true;
  }
  // how far you are from it: what's fought where you can't see or hear it is still fought, only not drawn, sounded or told
  const battleNear = (p, r) => Math.hypot((flight ? flight.pos[0] : ctrl.pos[0]) - p[0], (flight ? flight.pos[2] : ctrl.pos[2]) - p[2]) < r;
  function shellBlast({ p, R, by }) {
    if (!battleNear(p, 6000)) { infantry.blast(p, R); return; }
    fx.blast(p, R * 0.6); fx.dustRing(p, R * 1.2); sound.boom(p, R); infantry.blast(p, R);
    const d = Math.hypot(ctrl.pos[0] - p[0], ctrl.pos[1] - p[1], ctrl.pos[2] - p[2]); if (!flight && !tankV) { if (d < R * 1.6) hurtPlayer(Math.round(70 * (1 - d / (R * 1.6))), by === 'our guns' ? 'our own guns, falling short' : 'a shell'); if (d < R * 5) { infantry.felt(0.3); fx.shake = Math.max(fx.shake, 0.5 * (1 - d / (R * 5))); } }
    if (Math.random() < 0.2) groundBlast({ p, R: R * 0.9, by });      // (one in five leaves its hole in the ground for good)
  }
  function battleTick(dt, side, near = true) {
    const B = battle; B.step(dt); const ui = near ? uiReal : UI_QUIET, chud = near ? chudReal : UI_QUIET, sound = near ? soundReal : UI_QUIET; const them = infantry.F.b.name, mm = v => `${Math.floor(Math.max(0, v) / 60)}:${String(Math.floor(Math.max(0, v) % 60)).padStart(2, '0')}`;
    for (const e of B.drain()) {
      const us = e.A === 'ours', O = e.O?.name;
      if (e.type === 'prep') ui.toast(us ? `<b>Stand to.</b> Our guns are on <b>${O}</b>. Form up short of it: we go in when they lift.` : `<b>Incoming!</b> Their guns are on <b>${O}</b>. Get off it and get down: they'll come in behind the shells.`, us ? '' : 'bad', 9000);
      else if (e.type === 'assault') { sound.whistle(us ? ctrl.pos : e.O.pos); ui.toast(us ? `<b>Go! Go! Take ${O}.</b> Follow the armour in.` : `<b>Here they come.</b> Back onto <b>${O}</b> and hold it.`, 'bad', 8000); }
      else if (e.type === 'taken') ui.toast(us ? `<b>${O} is ours.</b> Dig in on it: they'll come back for it.` : `<b>${O} is lost.</b> Fall back to the wall. We take it back when our guns have had it.`, us ? '' : 'bad', 8000);
      else if (e.type === 'failed') ui.toast(us ? `<b>Fall back!</b> The attack on ${O} has failed. Back to the wall.` : `<b>They're falling back.</b> ${O} held.`, us ? 'bad' : '', 8000);
      else if (e.type === 'party' && e.side === 'ours' && side) chud.log(e.left > 0 ? `${e.n} more of ours come up: ${e.left} left in reserve` : `The last ${e.n} of our reserve come up`, e.left > 0 ? '' : 'bad');
      else if (e.type === 'party' && e.left <= 0) chud.log(`${them} is down to its last men`, 'you');
      else if (e.type === 'broken') { const won = e.winner === 'ours';
        ui.toast(won ? `<b>${esc(them)} has broken.</b> They're running. The line is ours.` : `<b>Our line has broken.</b> Everyone's running. Get out.`, won ? '' : 'bad', 12000);
        const R = battleRec(infantry.F); if (R) { battleSync(); warTold(infantry.F.b, battleDecide(R, e.winner, clock.now())); store.dirty.meta = true; }      // (the line moves; after a lull the next begins)
        if (groundRun && !groundRun.endAt) { groundRun[won ? 'won' : 'lost'] = true; groundRun.endAt = clock.now() + 9; }
        if (run?.area === 'air' && !run.endAt) { run.ground = e.winner; run.endAt = clock.now() + 9; } }
    }
    if ((battleSyncT -= dt) <= 0) { battleSyncT = 3; if (!B.over) battleSync(); }
    if (!near || !side && !flight) { sortieHudOff(); return; }
    const S = B.state, us = S.A === 'ours', O = S.O?.name || '';
    const head = S.over ? (S.over === 'ours' ? 'They\'ve broken' : 'Our line has broken') : S.phase === 'prep' ? (us ? `Our guns on ${O} · in ${mm(S.left)}` : `Their guns on ${O} · ${mm(S.left)}`) : S.phase === 'assault' ? (us ? `Take ${O} · ${mm(S.left)}` : `Hold ${O} · ${mm(S.left)}`) : S.phase === 'dig' ? (us ? `Dig in on ${O}` : `${O} lost`) : (us ? 'Fall back' : `${O} held`);
    const air = front.air ? `<small>In the air: ours ${front.up('ours') + (flight ? 1 : 0)} up, ${front.air.ours} in reserve · theirs ${front.up('theirs')} up, ${front.air.theirs} in reserve${front.sky ? ` · the sky is ${front.sky}` : ''}</small>` : '';
    const html = `<b>${us || S.over === 'ours' ? head : `<span class="hot">${head}</span>`}</b><small>${flight ? 'On the ground: ours' : 'Ours'} ${S.ours} on the line, ${S.res.ours} in reserve · ${esc(them)} ${S.theirs}, ${S.res.theirs} in reserve</small>${air}`;
    if (html !== battleSaid) { sortieHud.innerHTML = html; battleSaid = html; } sortieHud.classList.remove('hidden'); sortieHud.classList.add('low');
  }
  // ---- the war as a campaign (game/campaign.js): its zones, how you go into one, and what a fight there does to the front
  const warFrom = {}, awayToastT = {}; let awayTally = {}; let warSaid = [], warLast = '', threat = null, threatHold = 0;      // (threatHold: none offered before then — they don't come one on another's heels)
  const an = n => (/^[AEIOU]/i.test(n) ? 'An ' : 'A ') + n;
  const myNation = () => townSociety(planet, homeS)?.nation || null, camp = () => campaignOf(store.meta, String(planet.seed));
  const natById = id => nationsOf(planet).find(n => n.id === id) || null;
  const strikesFixed = params.has('strike') || params.has('slot');
  // the battles on the fronts you're not at go on by the clock (looked at twice a minute)
  let awayT = 20; function awayBattles(dt) { if ((awayT -= dt) > 0 || dying) return; awayT = 30; const nat = myNation(); if (!nat) return; const now = clock.now();
    for (const F of frontsOf(planet, nat)) { if (front.F && front.F.b === F.b) continue; const R = frontOf(camp(), F.b.id, now), { results } = battleNow(R, now); for (const q of results) warTold(F.b, q, true); if (results.length) store.dirty.meta = true; } }
  function warTune() { const nat = myNation(), Fs = nat ? frontsOf(planet, nat) : []; if (!Fs.length || strikesFixed) return; planetWar.every = strikeEvery(Math.min(...Fs.map(F => frontOf(camp(), F.b.id, clock.now()).hold))); }
  // what happened on the front against enemy `id`: the hold moves, and it's said (at the debrief, and on the table)
  function warMove(id, kind, st, flat = null) {
    const nat = myNation(), E = id != null && natById(id); if (!nat || !E || E === nat || !frontsOf(planet, nat).some(F => F.b === E)) return null;
    const now = clock.now(), F = frontOf(camp(), id, now), g = flat != null ? { total: flat, parts: [] } : gainOf(kind, st); if (!g.total) return null;
    const r = warApply(F, g.total, now); store.dirty.meta = true; return warTold(E, r);
  }
  // the line against E has moved (r: game/campaign.js apply's or decide's result): said, and what follows from it
  function warTold(E, r, away = false) {
    const id = E.id, now = clock.now(); warTune();
    if (r.winner && !away) warSaid.push(`The battle on the ${E.name} line is ${r.winner === 'ours' ? 'won' : 'lost'}.`);
    else if (r.winner) {      // decided while you were elsewhere: counted, and told as one line for the front however many there were
      const T = awayTally[id] ||= { won: 0, lost: 0 }; T[r.winner === 'ours' ? 'won' : 'lost']++; const n = T.won + T.lost, head = `While you were elsewhere, on the ${E.name} line:`;
      warSaid = warSaid.filter(q => !q.startsWith(head)); warSaid.push(`${head} ${n === 1 ? `the battle was ${T.won ? 'won' : 'lost'}` : `${n} battles decided, ${T.won} won and ${T.lost} lost`}.`);
      if (now - (awayToastT[id] || -1e9) > 120) { awayToastT[id] = now; ui.toast(`<b>News from the ${esc(E.name)} line:</b> the battle there is ${r.winner === 'ours' ? 'won' : 'lost'}.`, r.winner === 'ours' ? '' : 'warn', 9000); } }
    const pc = v => Math.round(v) + '%'; if (!warSaid.some(q => q.startsWith(`The line against ${E.name}:`))) warFrom[id] = r.before; warSaid = warSaid.filter(q => !q.startsWith(`The line against ${E.name}:`));
    warSaid.push(`The line against ${E.name}: ${pc(warFrom[id])} → ${pc(r.after)} ours.` + (r.turn === 'won' ? ` <b>${E.name} is thrown back over the border.</b> They'll come again, harder.` : r.turn === 'lost' ? ` <b>The line has broken.</b> Their dreadnoughts are coming through.` : ''));
    if (r.turn === 'won') { addDeed(store.meta, { t: now, who: player.name, area: 'war', what: `was on the line when ${E.name} was thrown back over the border`, renown: 400 }); ui.toast(`<b>${esc(E.name)} is thrown back over the border.</b> The whole line against them is ours. They'll come again, harder.`, '', 12000); }
    else if (r.turn === 'lost') { planetWar.next = Math.min(planetWar.next, 40); ui.toast(`<b>The line against ${esc(E.name)} has broken.</b> Their dreadnoughts are coming through.`, 'bad', 12000); }
    return r;
  }
  // a town of ours a dreadnought's making for (offered on the table; if you go elsewhere it may burn while you're gone)
  function threatNow() {
    const nat = myNation(); if (!nat) return null;
    const C = planetWar.cur; if (C && C.down == null && !C.far && natById(C.byId)) { const q = planetWar.h.townsNear(C.cx, C.cz, 200).find(t => t.key === C.key); if (q) return { town: q, enemy: natById(C.byId), live: true }; }
    if (hulks.length + hulksPending.length >= 6 || clock.now() < threatHold) return null;      // (the country round here is a graveyard of them already: they've stopped sending them this way)
    if (threat && !planetWar.razed(threat.town)) return threat;
    return threat = board.incoming(clock.now(), q=>planetWar.razed(q));
  }
  // one you were told of and left: as often as not it's burnt by the time you're back
  async function threatPasses() {
    const T = threat; if (!T) return; threat = null; threatHold = clock.now() + 600; if (T.live || T.taken || Math.random() < 0.5 || planetWar.razed(T.town) || planetWar.cur) return;
    const q = T.town, S = { key: q.key, name: q.name, cx: q.cx, cz: q.cz, R: Math.max(120, (q.R || 300) * 1.05), g: q.h ?? landY(q.cx, q.cz), bearing: 0, a0: 0, t0: clock.now() - PW_GONE, by: T.enemy.name, byId: T.enemy.id, far: true };
    store.patchDelta('razed/' + q.key, S); warMove(T.enemy.id, 'dread', { burnt: true }); warSaid.push(`${an(T.enemy.name)} dreadnought burned <b>${q.name}</b>.`); ruinsT = 0; rebuildBurnt(S).catch(err => console.error('ruins', err));
  }
  function warZones() {
    const list = board.areas(camp(), clock.now(), threatNow(), front.F?.b, (enemy,r) => warTold(enemy,r,true));
    store.dirty.meta = true;
    return list;
  }
  function clearDuty(keepFront = false) {
    pilot=null;
    ctrl.hullSupport=false;
    ctrl.climbSafe=null;
    airlift.reset();
    if (tankV) leaveTank();
    if (flight) { leaveWar(); flight = null; }
    if (infantry.F) {
      battleSync(true);
      if (!keepFront) infantry.end();
      else {
        if (!browsing || store.deployment) lastFrontPosition = ctrl.pos.slice();
        // The next recruit is a new target, even on the same battlefield.
        if (infantry.assault?.player) {
          infantry.assault.player.hp = 0;
          infantry.assault.player = null;
        }
        for (const m of infantry.men) if (m.pending?.other?.player) m.pending = null;
      }
    }
    if (!keepFront) battle = null;
    battleSaid = sortieSaid = '';
    sortieHud.classList.add('hidden');
    sortie = groundRun = run = null;
    ride = railTrip = railStep = gunPost = bootHold = null;
    fieldTools.detach(ctrl);
    fieldTools.charge = fieldTools.can = null;
    ctrl.thrust = ctrl.brake = 0;
    ctrl.fuel = 1;
    keys.clear();
    trigger = wantShot = aimHeld = aimBtn = aimStick = proned = crouched = false;
    jumpQueued = slideQueued = false;
    aimK = gunK = bloom = forceHold = crouchK = proneK = 0;
    lastAttack = bladeRecovery = lastFired = hurtT = -1e9;
    recoilDebt = fx.shake = 0;
    ctrl.mode = 'walk'; ctrl.vel = [0,0,0]; ctrl.stun = ctrl.speed = 0;
    ctrl.slide = ctrl.wall = ctrl.seat = null;
    ctrl.grounded = ctrl.swimming = ctrl.climbing = false;
    cam.dist = cam.cur = 4.2; cam.pitch = .22;
    avatar.revive?.();
    avatar.setHeld?.(null,true);
    clearDamage(avatar.object);
    ui.toasts.replaceChildren();
    document.querySelector('.op-entry')?.remove();
  }
  function standDown(keepFront = false) {
    clearDuty(keepFront);
    if (store.deployment) store.endDeployment();
    player = store.player;
    ctrl.pos = player.pos.slice(); ctrl.facing = cam.yaw = player.facing || 0;
    kit();
  }
  function pauseDuty() {
    stopGround();
    paused = true;
    keys.clear(); document.exitPointerLock?.();
    ui.closePanel(); ui.showHud(false);
    trigger = wantShot = false;
  }
  function playDuty() {
    ui.closePanel(); ui.showHud(true);
    paused = browsing = exiting = false;
    if (!deploying) requestAnimationFrame(reveal);
    last = performance.now();
  }
  // Only a change of location needs new ground. Keep the old frame under
  // the chart while the destination is built and the terrain workers catch up.
  async function readyAtDestination(progress) {
    const [x,y,z] = flight?.pos || ctrl.pos;
    const q = settlementNear(planet,x,z);
    if (q && q !== s && Math.hypot(q.cx-x,q.cz-z) < q.R+500) {
      progress?.('Entering ' + q.name,.34);
      enterTown(q === homeS ? homeTown : await towns.ensure(q));
    }
    if (!cloudW) {
      const stop = performance.now()+4500;
      let peak = 1;
      do {
        terrain.update(x,z,18,flight ? Math.max(0,y-altRef) : 0);
        if (!terrain.pendingWithin(flight ? 2200 : 620)) break;
        peak = Math.max(peak,terrain.pending);
        progress?.('Streaming terrain',.48+.46*(1-terrain.pending/peak));
        await new Promise(requestAnimationFrame);
      } while (performance.now()<stop);
    }
    residents.refresh(clock.now(),ctrl.pos,null);
  }
  async function resumeLife() {
    const returning = !!store.deployment;
    if (returning) standDown();
    // Ships and berths need the startup path that restores moving interiors.
    // A walking character can return in the current renderer.
    if (params.get('store') !== 'mem' && !flight && !ride && (player.piloting || player.berthed || player.aboard || player.helming)) {
      await store.flush();
      running = false;
      const dest = new URL(location.href);
      dest.searchParams.delete('auto');
      dest.searchParams.set('resumeLife','1');
      location.replace(dest.href);
      return;
    }
    for (const id of fitted(kitOf(store.meta,player.inventory)).weapons) {
      if (!inventoryOf(player).some(q=>q.id===id)) giveItem(player,id);
    }
    store.touchPlayer();
    if (returning || (!flight && !ride)) await readyAtDestination();
    playDuty();
  }
  async function mapChoice(backLabel) {
    const { zones,nat } = warZones();
    if (!nat) { ui.toast('No war is available here.', 'warn'); return null; }
    return deployment({ planet,home:homeS,nation:nat.name,initial:zones,previous:recent,
      kit:loadout(store.savedMeta,store.savedPlayer.inventory),backLabel,last:warLast });
  }
  async function insert(pick) {
    pauseDuty();
    deploying = true;
    if (navigator.userActivation?.hasBeenActive) sound.wake();
    if (pick.kind === 'foot') warmFieldKits(renderer);
    const F = pick.zone.F;
    const sameFront = pick.kind === 'foot' && F && infantry.F === front.F &&
      infantry.F?.a === F.a && infantry.F.b === F.b && !battle?.over;
    if (!exiting && !browsing) await save();
    clearDuty(sameFront);
    browsing = true;
    player = enlist();
    pick.progress?.('Issuing equipment',.15);
    startMission(pick);
    const [x,,z] = ctrl.pos;
    // Background tiles may still be in flight. A return to the same patch
    // needs neither a fresh population nor a drain of the streaming queue.
    const resident = sameFront && lastFrontPosition &&
      Math.hypot(x-lastFrontPosition[0],z-lastFrontPosition[2]) < 300;
    lastFrontPosition = null;
    if (!resident) await Promise.all([readyAtDestination(pick.progress),prepareCarrier()]);
    playDuty();
    showInsertion(pick, resident);
  }
  async function returnArmoury() {
    pauseDuty();
    if (!exiting && !browsing) await save();
    browsing = true;
    if (store.deployment) standDown(true);
    const answer = await openArmoury(()=>mapChoice('Armoury'));
    if (answer.a === 'restore') {
      if (!await restoreFlow(true)) return returnArmoury();
      return;
    }
    if (answer.a === 'new') {
      const dest = new URL(location.href);
      dest.searchParams.delete('auto');
      dest.searchParams.set('restartLife','1');
      running = false;
      location.replace(dest.href);
      return;
    }
    await bodyReady;
    if (avatar.rig && !params.has('look') && params.get('body') !== 'bare') {
      const next = worn(kitOf(store.meta));
      if (JSON.stringify(next) !== JSON.stringify(LOOK)) {
        await wear(avatar.object,next);
        LOOK = next;
        helm.body = null;
      }
    }
    if (answer.pick) return insert(answer.pick);
    kit();
    return resumeLife();
  }
  async function afterAction(action) {
    if (action==='repeat' && recent) {
      const zone = warZones().zones.find(z=>z.id===recent.id);
      if (zone?.kinds.some(k=>k.ok && k.key===recent.kind)) return insert({zone,kind:recent.kind});
      action='again';
    }
    if (action==='again') return warTable();
    if (action==='family') return returnArmoury();
    return resumeLife();
  }
  async function warTable() {
    if (sortie || groundRun || run || dying) return;
    const duty = !!store.deployment;
    pauseDuty();
    browsing = true;
    const pick = await mapChoice(duty?'Armoury':'Back to LIFE');
    if (pick) {
      if (!duty) browsing = false;
      return insert(pick);
    }
    if (duty) return returnArmoury();
    playDuty();
  }
  function showInsertion(pick, resident = false) {
    ui.insertion = null;
    pick?.progress?.('Entering ' + pick.zone.name, 1);
    insertion = { pick, frames: resident ? 1 : 3 };
  }
  function insertionDrawn() {
    if (!insertion || document.hidden) return;
    // Build the first physical contacts while the map still covers the
    // scene. A resident front already has them and must not step on repeat.
    if (insertion.frames === 2 && battleSeen && infantry.F && player.footDuty) groundStep(1/30);
    if (--insertion.frames > 0) return;
    const { pick } = insertion;
    insertion = null;
    pick?.close?.();
    reveal();
    deploying = false;
    last = performance.now();
    if (!pick || !store.deployment || browsing || exiting) return;
    const entry = document.createElement('div');
    entry.className = 'op-entry';
    entry.innerHTML = `<small>${esc(player.name)} · ${pick.kind==='foot'?'Infantry':'Fighter'}</small><b>${esc(pick.zone.name)}</b>`;
    document.body.append(entry);
    setTimeout(()=>entry.remove(),4000);
  }
  function startMission(pick) {
    recent = { id:pick.zone.id, name:pick.zone.name, kind:pick.kind };
    bootHold = null;
    arm();
    store.dirty.meta = true;
    if (!pick.close) ui.toast('Deployed as <b>' + esc(player.name) + '</b>', '', 5000);
    const Z = pick.zone; if (threat && Z.kind === 'dread') threat.taken = true;
    if (pick.kind === 'foot') { if (player.footDuty) { player.footDuty = null; infantry.end(); } groundBegin(Z.F); }
    else stagePilot(Z);
  }
  // a fighter issued for one job, in the air at (x, y, z) heading b
  function issueFighter(x, y, z, b, to) {
    if (flight) { leaveWar(); flight = null; }
    const tier = tierOf(recordOf(store.meta, store.savedPlayer.name).renown), model = fighterOf(tier);
    if (issuedShip) { const b0 = placed.get(issuedShip.id); if (b0) { world.removeStructure(b0); placed.delete(issuedShip.id); } dropDelta(shipKey(issuedShip.id)); }
    const sh = issuedShip = { id: 'issued:sky:' + Math.floor(clock.now()), model, name: `${player.given}'s ${model}`, colour: 4, owner: 'you:' + player.id, ownerName: 'you', field: true };
    flight = new Flight(world, planet, sh, [x, y, z], b); flight.onGround = false; flight.vtol = false; flight.vel = [Math.sin(b) * 150, 12, Math.cos(b) * 150]; flight.throttle = 0.75; flight.issued = { x: to[0], z: to[1], sky: true };
    ctrl.mode = 'pilot'; ctrl.pos = [x, y + 2.4, z]; ctrl.vel = [0, 0, 0]; camDist = cam.dist; cam.dist = cam.cur = Math.max(22, flight.L.D * 1.6); cam.pitch = 0.25; cam.yaw = b; aimDir = null; aimSt = {}; if(!pilot)joinWar();
  }
  // into the air battle over a front (sim/front.js): no waves laid on for you — what's up there is what the two sides have up, and you're one more of ours
  function airJoin(F) {
    const nat = myNation(); if (player.soldier?.nation !== nat.id) player.soldier = { nation: nat.id, rank: 0, kills: 0, since: clock.now() }; store.touchPlayer();
    const base=pilot?.base || airbase(F,'ours',farY);
    issueFighter(...launchPosition(base),base.facing,[F.x,F.z]);
    run = { area: 'air', t0: clock.now(), front: F.b.name, enemyId: F.b.id, x: F.x, z: F.z, kills: 0, guns: 0, strafed: 0, e: war.events.length };
    ui.toast(`<b>Over the ${esc(F.b.name)} line.</b> The battle's below you and the air battle's ahead. Their fighters, and their gunships going in on our men: every one you bring down is one they haven't got. Their men and armour on the ground are yours to strafe.`, 'bad', 12000);
  }
  function airTick(now) {
    const r = run; if (!r || r.area !== 'air' || r.ending) return;
    const E = war.events; for (let i = Math.min(r.e, E.length); i < E.length; i++) if (E[i].type === 'killed' && E[i].by === myCraft && E[i].craft.side === 'raider' && !E[i].craft.fixed) { r.kills++; if (E[i].craft.bomber) r.guns++; } r.e = E.length;
    if (r.endAt && now >= r.endAt) airEnd(flight ? 'home' : 'down'); else if (!flight && !dying) airEnd('crashed');
    else if (flight && Math.hypot(flight.pos[0] - r.x, flight.pos[2] - r.z) > 16000) airEnd('home');      // (flown clean away from it)
  }
  function airEnd(end) {
    const r = run; if (!r || r.area !== 'air' || r.ending) return; r.ending = true; run = null;
    const flying = flight?.issued?.sky; if (flying) { leaveWar(); flight = null; cam.dist = camDist; ctrl.mode = 'walk'; }
    const parts = []; if (r.kills - r.guns) parts.push([`${r.kills - r.guns} fighter${r.kills - r.guns === 1 ? '' : 's'} shot down`, (r.kills - r.guns) * 12]); if (r.guns) parts.push([`${r.guns} gunship${r.guns === 1 ? '' : 's'} brought down off our men`, r.guns * 30]); if (r.strafed) parts.push([`${r.strafed} of theirs hit on the ground`, r.strafed * 6]);
    if (r.sky === 'ours') parts.push(['the sky over the line won', 80]); if (r.ground === 'ours') parts.push(['the battle below won', 60]); if (r.kills >= 5) parts.push(['an ace in one sortie', 60]); if (end === 'home' && flying) parts.push(['brought the fighter home', 25]);
    const R = { parts, total: parts.reduce((n, p) => n + p[1], 0) }; warMove(r.enemyId, 'air', { kills: r.kills, strafed: r.strafed });
    if (flying) { const hq = homeTown.pop.buildingByKey.get(homeTown.polity.security), at = hq ? b2w(hq, hq.w / 2, 0, -2) : [homeS.cx, homeS.h, homeS.cz]; ctrl.pos = [at[0], homeS.h + 0.1, at[2]]; ctrl.vel = [0, 0, 0]; }
    runDone({ area: 'sky', what: `flew in the battle over the ${r.front} line${r.kills ? `: ${r.kills} shot down` : ''}${r.sky === 'ours' ? ', and the sky won' : r.sky === 'theirs' ? ', and the sky lost' : ''}${end === 'crashed' ? ', then went down' : ''}`, R, pay: r.kills * 150 + r.guns * 150 + r.strafed * 20,
      title: r.sky === 'ours' ? 'The sky is ours' : r.sky === 'theirs' ? 'The sky is lost' : r.ground === 'ours' ? 'The battle is won' : r.ground === 'theirs' ? 'The battle is lost' : end === 'crashed' ? 'Shot down' : 'Back from the line', sub: `${player.name} · the air over the ${r.front} line` });
  }
  // against a dreadnought: up in a fighter a few kilometres off the town as it comes in
  function dreadBegin(T) {
    const q = T.town, S = planetWar.cur?.key === q.key ? planetWar.cur : planetWar.begin(q, clock.now(), T.enemy), b = S.bearing + Math.PI / 2;
    const base=pilot?.base || airbase({x:q.cx,z:q.cz,dir:b},'ours',farY);
    issueFighter(...launchPosition(base),b,[q.cx,q.cz]);
    run = { area: 'dread', t0: clock.now(), town: q.name, key: q.key, enemy: T.enemy.name, kills: 0, e: war.events.length };
  }
  function dreadTick(now) {
    const r = run; if (!r || r.area !== 'dread' || r.ending) return;
    const E = war.events; for (let i = r.e; i < E.length; i++) if (E[i].type === 'killed' && E[i].by === myCraft && E[i].craft.side === 'raider' && !E[i].craft.fixed) r.kills++; r.e = E.length;
    if (r.endAt && now >= r.endAt) dreadEnd(flight ? 'home' : 'down'); else if (!flight && !dying && !r.boarded) { if (aboardDread() || issuedShip && store.getDelta(shipKey(issuedShip.id))?.at) r.boarded = true; else dreadEnd('crashed'); }
  }
  function dreadEnd(end) {
    const r = run; if (!r || r.area !== 'dread' || r.ending) return; r.ending = true; run = null;
    const flying = flight?.issued?.sky; if (flying) { leaveWar(); flight = null; cam.dist = camDist; ctrl.mode = 'walk'; }
    if (issuedShip) { const b0 = placed.get(issuedShip.id); if (b0) { world.removeStructure(b0); placed.delete(issuedShip.id); } dropDelta(shipKey(issuedShip.id)); issuedShip = null; syncShips(); }
    const parts = []; if (r.down && r.mine) parts.push([r.charge ? 'a dreadnought brought down from inside, with a charge on its lance' : 'a dreadnought brought down', r.charge ? 450 : 300]); if (r.marines) parts.push([`${r.marines} of its marines put down`, r.marines * 15]); if (r.down && r.mine && r.saved) parts.push([`${r.town} saved`, 200]); if (r.kills) parts.push([`${r.kills} of its escort shot down`, r.kills * 12]); if (end === 'home' && flying) parts.push(['brought the fighter home', 25]);
    const R = { parts, total: parts.reduce((n, p) => n + p[1], 0) };
    const what = r.down ? `${r.mine ? 'brought down' : 'was up when the town\'s fighters brought down'} a ${r.enemy} dreadnought over ${r.town}${r.saved ? ', and saved the town' : ''}` : `went up against a ${r.enemy} dreadnought over ${r.town}${r.burnt ? ', and saw the town burn' : ''}${end === 'crashed' ? ', and was shot down' : ''}`;
    if (flying) { const hq = homeTown.pop.buildingByKey.get(homeTown.polity.security), at = hq ? b2w(hq, hq.w / 2, 0, -2) : [homeS.cx, homeS.h, homeS.cz]; ctrl.pos = [at[0], homeS.h + 0.1, at[2]]; ctrl.vel = [0, 0, 0]; }
    runDone({ area: 'sky', what, R, pay: (r.down && r.mine ? 1500 : 0) + r.kills * 150, title: r.down ? (r.saved ? `${r.town} is saved` : 'The dreadnought is down') : r.burnt ? `${r.town} is gone` : end === 'crashed' ? 'Shot down' : 'It got away', sub: `${player.name} · the dreadnought over ${r.town}` });
  }
  function joinWar() { leaveWar(); myCraft = war.spawn(flight.ship.model, 'player', flight.pos, flight.facing, 0, 'player', flight); }
  function leaveWar() { if (myCraft) war.craft = war.craft.filter(c => c !== myCraft); myCraft = null; }
  if (bootJoin && flight) joinWar();
  renderer.domElement.addEventListener('mousedown', e => { if (e.button === 0 && flight && document.pointerLockElement) firing = true; });
  addEventListener('mouseup', () => { firing = false; });
  // Somewhere open to come down near (x, z) from height y: the ground (or a roof, a deck) with
  // nothing solid where you'd stand — searching outward in rings.
  function clearLanding(x, y, z) {
    for (const r of [0, 15, 30, 50, 80, 120]) for (let k = 0; k < (r ? 10 : 1); k++) {
      const a = k / 10 * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, h = Math.max(world.groundAt(px, pz, y).h, planet.seaLevel);
      if (!world.solidAt(px, h + 0.9, pz, 0.4) && !world.solidAt(px, h + 1.6, pz, 0.4)) return [px, h, pz];
    }
    return [x, Math.max(surfaceHeight(planet, x, z), planet.seaLevel), z];
  }
  function eject() {     // your ship is gone: out you go, down on a parachute
    const sh = flight.ship, at = flight.pos.slice();
    store.patchDelta(shipKey(sh.id), { destroyed: true, flying: undefined, at: { c: at, facing: flight.facing } });
    store.log({ t: clock.now(), type: 'ship_lost', who: player.id, whoName: player.name, ship: sh.name });
    window.__flightEnd = 'ejected'; leaveWar(); flight = null; cam.dist = camDist; ctrl.mode = 'walk';
    ctrl.pos = clearLanding(at[0] + 20, at[1], at[2] + 20); ctrl.vel = [0, 0, 0];
    player.fatigue = Math.min(1, player.fatigue + 0.35); store.touchPlayer(); syncShips();
    ui.toast(`The ${esc(sh.name)} is going down — you <b>eject</b> and come down on a parachute.`, 'bad', 9000);
  }
  // raids: every few hours raiders come in over the hills; security scrambles
  function raidTick(t, force = false) {
    if (sortie) return;      // (a sortie is its own raid: game/sky.js)
    const k = raidIndex(planet, t), R = raidAt(planet, s, k);
    if (!raid && (force || (t >= R.t && t < R.t + 200)) && !store.getDelta('raid/' + k)) {
      const C = cityView.city;
      // where you are decides what they hit: the megacity (its sky lanes and tower tops), or the town
      const inCity = Math.hypot(ctrl.pos[0] - C.cx, ctrl.pos[2] - C.cz) < C.R + 2500;
      const tgt = inCity ? [ctrl.pos[0] * 0.6 + C.cx * 0.4, C.h + 260, ctrl.pos[2] * 0.6 + C.cz * 0.4] : [s.cx, s.h, s.cz], n = inCity ? R.n + 2 : R.n, nd = inCity ? R.defenders + 2 : R.defenders;
      raid = { k, t0: t, raiders: [], defenders: [], city: inCity, bearing: R.bearing, target: tgt };
      const axis={x:tgt[0],z:tgt[2],dir:R.bearing};
      const height=(x,z)=>Math.max(farY(x,z),tgt[1]);
      raid.base=airbase(axis,'ours',height);
      raid.enemyBase=airbase(axis,'theirs',height);
      const launch=(base,model,i)=>launchCraft(war,base,model,(i%5-2)*23,160,-10-24*Math.floor(i/5),3);
      for(let i=0;i<n;i++){
        const enemy=launch(raid.enemyBase,R.models[i%R.models.length],i);
        enemy.groundTarget=tgt;
        raid.raiders.push(enemy);
      }
      for(let i=0;i<nd;i++)raid.defenders.push(launch(raid.base,R.defModels[i%R.defModels.length],i));
      const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((-R.bearing + Math.PI * 2.5) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
      ui.toast(`<b>Raiders inbound</b> — ${n} fighters from the ${dir}${inCity ? `, making for ${esc(C.name)}` : ''}. ${inCity ? `${esc(C.name)} Defence` : esc(polity.securityName)} is scrambling ${nd}.`, 'bad', 10000);
    }
    if (raid && (raid.raiders.every(c => !c.alive) || t - raid.t0 > 300)) {
      const downed = raid.raiders.filter(c => !c.alive).length, lost = raid.defenders.filter(c => !c.alive).length;
      store.patchDelta('raid/' + raid.k, { done: true, downed, lost });
      store.log({ t, type: 'raid', downed, n: raid.raiders.length, lost, authority: polity.securityName, settlementName: s.name });
      ui.toast(downed === raid.raiders.length ? `The raid is over: all ${downed} raiders shot down${lost ? `, ${lost} of ours lost` : ''}.` : `The raiders pull back — ${downed} of ${raid.raiders.length} shot down${lost ? `, ${lost} of ours lost` : ''}.`, '', 8000);
      for (const c of raid.raiders.concat(raid.defenders)) if (c.alive) war.craft = war.craft.filter(x => x !== c);
      raid = null;
    }
  }
  sched.add(TIER.NEAR, { update: () => raidTick(clock.now()) });
  // markers over every combatant you can see: who, how far, locked
  const markers = document.createElement('div'); markers.className = 'markers'; document.getElementById('ui').append(markers);
  function drawMarkers() {
    markers.innerHTML = '';
    if (!war.craft.some(c => c.alive && c.side !== 'player')) return;
    const v = new THREE.Vector3(), placedMk = [];
    for (const c of war.craft) {
      if (!c.alive || c === myCraft) continue;
      const d = Math.hypot(c.f.pos[0] - ctrl.pos[0], c.f.pos[1] - ctrl.pos[1], c.f.pos[2] - ctrl.pos[2]); if (d > 9000) continue;
      v.set(...toRender(...c.f.pos)).project(camera); if (v.z > 1) continue;
      const el = document.createElement('div'), foe = c.side === 'raider', locked = myCraft?.lock === c;
      el.className = 'mk ' + (foe ? 'foe' : 'friend') + (locked ? (myCraft.lockT > 1.2 ? ' locked' : ' locking') : '');
      const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight; el.style.left = sx + 'px'; el.style.top = sy + 'px';
      const near = placedMk.filter(q => Math.abs(q[0] - sx) < 140 && Math.abs(q[1] - sy) < 16).length; placedMk.push([sx, sy]); if (near) el.style.marginTop = (near * 15) + 'px';      // (two in close formation: their labels one under the other, not on top of each other)
      el.innerHTML = `<i></i><span>${c.fixed ? '' : (foe ? 'raider' : 'security') + ' · '}${c.name} · ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'}${locked && myCraft.lockT > 1.2 ? ' · LOCK' : ''}</span>`;
      markers.append(el);
    }
  }
  async function showCharacter() {
    if (paused) return;
    paused = true; keys.clear(); document.exitPointerLock?.();
    await ui.character(player, homeTown.pop, planet, homeS, homeTown.polity);
    ui.closePanel(); paused = false;
  }
  async function showWork() {
    if (paused) return;
    paused = true; keys.clear(); document.exitPointerLock?.();
    for (;;) {
      const t = clock.now(), here = world.locate(...ctrl.pos)?.b || null;
      let listing = null;
      if (here?.key === polity.security) listing = { title: `Job board — ${polity.name}`, note: 'Every opening posted in town this week. Postings change weekly.', jobs: vacancies(pop, store, t) };
      else if (here && pop.jobs.some(j => j.b === here.key)) listing = { title: `Openings at ${here.owner}`, note: 'What this workplace is hiring for this week.', jobs: openings(pop, store, here.key, t) };
      const sec = pop.buildingByKey.get(polity.security);
      const r = await ui.work({ player, pop, planet, s, polity, t, listing, civic: here?.key === polity.security, register: store.events.filter(e => LIFE_EVENTS.includes(e.type) && (e.town ? e.town[0] === s.rx && e.town[1] === s.rz : s === homeS)), boardAt: sec ? `the ${polity.securityName} office, ${address(s, sec)}` : 'the civic office' });
      if (r.a === 'ok') break;
      if (r.a === 'resign') leaveJob(ctx, t, 'resigned', 'resigned');
      if (r.a === 'pay') { const res = payFines(ctx, t); ui.toast(res.ok ? `Paid ${res.total} cr.${res.cleared ? ' The warrant is withdrawn.' : ''}` : res.why, res.ok ? '' : 'warn', 7000); }
      if (r.a === 'apply') {
        const res = applyFor(ctx, pop.jobById.get(r.job), t);
        ui.toast(res.ok ? `Application in. ${res.reviewer} will look at it — you'll hear by ${formatHour(solarHour(planet, res.at))}${res.at - t > planet.dayLength / 2 ? ' tomorrow' : ''}.` : res.why, res.ok ? '' : 'warn', 7000);
      }
    }
    ui.closePanel(); paused = false;
  }
  async function openMenu() {
    if (paused) return;
    paused = true; keys.clear(); document.exitPointerLock?.();
    ui.showHud(false);
    for (;;) {
      const orbit=network && !dying && !passage && !docking && !store.deployment && !flight?.issued && !ride && !tankV && !railTrip
        ? quays.deck?'Station departures':flight?'Local orbit · Flight computer':'Local orbit · Public shuttle' : null;
      const duty = (sortie || groundRun || run || pilot) && {
        place: recent?.name || run?.town || groundRun?.front || s.name, name:player.name,
        role:groundRun?'Infantry':'Fighter pilot',
        unit:flight?.ship.model || CATALOGUE[player.weapon]?.name || 'Unarmed'
      };
      const available = !dying && !orbitalBusy() && !docking && !passage && !jumping;
      const a = await ui.menu({ orbit, duty, armoury: available,
        war: available ? duty ? 'Change area' : 'Deployment map' : null });
      if (a === 'resume') break;
      if (a === 'orbit'){ui.closePanel();ui.showHud(true);paused=false;return orbitalBoard();}
      if (a === 'war' || a === 'armoury' || a === 'report') {
        holdPanel(ui.current,a);
        ui.current = null;
        if (!duty) return a==='armoury' ? returnArmoury() : warTable();
        routeAfterRun = a==='armoury' ? 'family' : a==='war' ? 'again' : null;
        if(pilot?.phase==='walk')return runDone({area:'sky',what:'stood down on the flight deck',R:{parts:[],total:0},title:'Stood down',sub:'Fighter returned to the crew.'});
        if (sortie) sortieEnd('home');
        else if (groundRun) groundEnd();
        else if (run?.area === 'dread') dreadEnd(flight ? 'home' : 'down');
        else if (run?.area === 'air') airEnd(flight ? 'home' : 'down');
        return;
      }
      if (a === 'backup') { await save(); download(`orbis-${store.meta.universe}-${new Date().toISOString().slice(0, 10)}.json`, store.exportJSON()); continue; }
      if (a === 'restore') { const ok = await restoreFlow(true); if (ok) return; continue; }
      if (a === 'log') { await ui.log(store.events, planet); continue; }
      if (a === 'leave') {
        const act = await ui.leave(player);
        if (act === 'cancel') continue;
        player.activity = act; await save();
        running = false; ui.left(player, act); return;
      }
    }
    ui.closePanel(); ui.showHud(true); paused = false;
  }

  // ---- screenshot / test hooks (?cam=...)
  const shot = params.get('cam');
  // Over one of the unfolded globe's cuts: you're on the next face now, whose map runs another way round. Where you are and how you're heading stay what they were.
  const crossCut = (x, z, [c, s_]) => {
    const spin = (a, b) => [c * a - s_ * b, s_ * a + c * b], delta = Math.atan2(s_, c);     // (a turn of the map, as a change in a heading measured the other way)
    if (flight) { flight.pos[0] = x; flight.pos[2] = z; const v = spin(flight.vel[0], flight.vel[2]); flight.vel[0] = v[0]; flight.vel[2] = v[1]; const q = [0, Math.sin(-delta / 2), 0, Math.cos(-delta / 2)], a = flight.q; flight.q = [q[3] * a[0] + q[1] * a[2], q[3] * a[1] + q[1] * a[3], q[3] * a[2] - q[1] * a[0], q[3] * a[3] - q[1] * a[1]]; flight.syncEuler(); ctrl.pos = [x, flight.pos[1] + 2.4, z]; }
    else if (ride) { ride.pos[0] = x; ride.pos[2] = z; ride.facing -= delta; ctrl.pos = [x, ctrl.pos[1], z]; }
    else { ctrl.pos = [x, ctrl.pos[1], z]; const v = spin(ctrl.vel[0], ctrl.vel[2]); ctrl.vel = [v[0], ctrl.vel[1], v[1]]; ctrl.facing -= delta; }
    cam.yaw -= delta;
  };
  // ---- the other towns: built as you come to them, and when you walk into one, it's the one that's here
  const enterTown = T => {
    brawl = scrap = null;
    nextBrawl = 0;
    watching.clear();
    rejoining.clear();
    T.pop ??= livePopulation(planet, T.s, store, clock.now()); T.polity ??= getPolity(planet, T.s); T.ctx ??= T === homeTown ? homeCtx : townContext(homeCtx, [T.s.rx, T.s.rz]);
    T.residents ??= new Residents(T.pop); T.ladders ??= laddersIn(planet, T.s);
    currentTown = T; ({ s, pop, polity, ctx, residents, town: town, doorView, doorIndex, propView, ladders } = T);
    world.gridAt(s.cx, s.cz);
    store.jobTown = T === homeTown ? null : [s.rx, s.rz];
    if (T !== homeTown) scheduleLife(store, planet, s, clock.now());     // (its people get on with their lives from now on, with you here or not)
    fleetTowns.add(s); vehicles = allVehicles(); syncShips();
    if (goods) { goods.s = s; goods.group.position.set(s.cx, 0, s.cz); goods.key = null; }
    agents = []; residents.refresh(clock.now(), ctrl.pos, null); doorView.refresh(store, planet, clock.now());
  };
  const homeTown = { s: homeS, ready: true, town, doorView, doorIndex, propView, pop, polity, ctx: homeCtx, residents, ladders };
  let currentTown = homeTown;
  sched.add(TIER.NEAR, { update: () => {
    const [x, , z] = ride ? ride.pos : ctrl.pos;
    { const moved = Math.hypot(x - geoAtX, z - geoAtZ); if (moved > 20000) { geoAtX = x; geoAtZ = z; const g = geoAt(planet, x, z); planet.hourShift = g.lon / (Math.PI * 2); planet.latHere = g.lat; planet.turnHere = g.turn; } }     // (it's the time of day it is where you are)
    if (inSpace) return;
    riverFeed.update(x, z); towns.update(x, z, currentTown); roadView.update(x, z);
    const q = settlementNear(planet, x, z);
    if (!q || q === s || pursuit || player.custody || Math.hypot(q.cx - x, q.cz - z) > q.R + 500) return;
    const T = q === homeS ? homeTown : towns.full.get(q.key);
    if (T?.ready) { enterTown(T); ui.toast(`<b>${esc(s.name)}</b> · ${pop.people.length} people`, '', 5000); }
  } });
  // Resolve the selected front before generating any terrain tiles. The
  // survey and world construction run concurrently for an early air launch.
  if (initialDeployment) {
    const { pick, pending } = initialDeployment;
    pick.progress('Locating the front',.65);
    await pending.complete;
    store.meta.campaign ??= {};
    store.meta.campaign[String(planet.seed)] = pending.campaign;
    for (const [enemy,result] of pending.events) warTold(enemy,result,true);
    threat = pending.incoming;
    startMission(pick);
    await prepareCarrier(pick.progress);
    initialDeployment = null;
  } else if (params.get('auto') === 'line') lineStart();
  if (direct) {
    if (!cloudW) {
      const [x,y,z] = flight?.pos || ctrl.pos;
      for (let i=0; i<400; i++) {
        terrain.update(x,z,40,flight ? Math.max(0,y-altRef) : 0);
        // The visible battlefield comes first. Workers fill distant tiles as play starts.
        if (ui.insertion ? !terrain.pendingWithin(flight ? 3800 : 1150) : !terrain.pending) break;
        ui.loading('Streaming deployment area…', .70+.27*Math.min(1,i/40));
        await tick();
      }
    }
    if (!params.has('syncterrain')) terrain.useWorkers();
  }
  { const [x, , z] = ctrl.pos, q = settlementNear(planet, x, z);     // a game saved in another town starts there
    if (q && q !== homeS && Math.hypot(q.cx - x, q.cz - z) < q.R + 500) { ui.loading(`Building ${q.name}…`, 0.97); enterTown(await towns.ensure(q)); } }
  // ?fly (or ?fly=<model>): straight into the air at the helm of one of the town's ships, for the fun of it
  if (params.has('fly')) { const want = params.get('fly'), sh = ships.find(x => want && x.model === want) || ships.find(x => !x.patrol && !x.field && !x.flying) || ships[0];
    if (sh) { store.patchDelta(shipKey(sh.id), { owner: 'you:' + player.id, ownerName: 'you', forSale: false }); ships = allShips(clock.now()); { if (want && LAYOUTS[want]) { flyAs = { id: sh.id, model: want, paint: params.has('paint') ? +params.get('paint') : null }; ships = allShips(clock.now()); } takeOff(shipById(sh.id)); } flight.pos[1] = world.groundAt(flight.pos[0], flight.pos[2], 1e4).h + 1000; const sp = 90; flight.vel = [Math.sin(flight.facing) * sp, 0, Math.cos(flight.facing) * sp]; flight.throttle = 0.6; } }
  if (shot) applyShot(shot, { s, planet, ctrl, cam, town, doorView, store, sched, clock, world, pop });

  // ---- loop
  ui.closePanel(); ui.showHud(true);
  if(!fresh && !flight && !ride && player.helming && moorings){
    const parked=moorings.moved.get(player.helming);
    if(parked)helmBoat(parked);
  }
  if (!store.deployment && !fresh && !flight && !ride && ctrl.mode === 'walk') bootHold = { x: ctrl.pos[0], y: ctrl.pos[1], z: ctrl.pos[2], until: performance.now() + 12000 };
  if (!fresh && store.meta.gen !== GEN_VERSION) ui.toast(`This save was made with world generator v${store.meta.gen}; this build is v${GEN_VERSION}. Changes you made may not line up with the regenerated world.`, 'warn', 12000);
  if (fresh?.heir) { const A = player.after || {}; ui.toast(`<b>${esc(A.name || 'They')}</b> was buried two days ago${A.place ? ` — they fell at ${esc(A.place)}` : ''}. ${player.heirOf ? `You are <b>${esc(player.name)}</b>, ${player.age}, of the same family. What they left is yours${player.weapon ? `, ${esc(ITEMS[player.weapon]?.name || 'their gun')} with it` : ''}.` : `You are <b>${esc(player.name)}</b>, ${player.age}, of ${esc(s.name)}: you knew of them. Nothing is yours but your own.`}`, '', 14000); }
  else if (fresh) {
    // A water preview may already have streamed into a different town.
    const par = player.family.parents.map(id => homeCtx.pop.byId.get(id)).filter(Boolean);
    if(visit==='metro' && metroFor(planet,homeS))ui.toast('Use E at the foot of the stairs to take the next train.', '', 5900);
    else if (atHelm() && (visit === 'river' || visit === 'shipping')) {
      ui.toast(visit === 'river' ? 'Follow the bend upstream to the town quay.' : 'Watch for freighters crossing the channel.', '', 4400);
    } else if (params.get('auto') !== 'arrive' && params.get('auto') !== 'line' && (!AREA || AREA === 'life')) ui.toast(`You are <b>${player.name}</b>, ${player.age}, born in ${homeS.name} on ${planet.name}. ${player.withParents ? 'You still live with' : 'You live alone; your'} ${par.length ? (player.withParents ? '' : 'parent' + (par.length > 1 ? 's' : '') + ' ') + par.map(x => x.given).join(' and ') : 'family'}${player.withParents ? '' : ' live across town'}. Your home is behind you.`, '', 11000);
  }
  let running = true, last = performance.now(), frames = 0, fpsT = last, fps = 0;
  near();
  // A lost GL context also invalidates the reverse-depth buffers and the
  // terrain arrays whose CPU copies were released after upload. A new renderer
  // needs a clean boot. Stop streaming first and never start a fresh save.
  renderer.domElement.addEventListener('webglcontextlost', async event => {
    event.preventDefault();
    if (!running || jumping || dying) return;
    running = false;
    paused = true;
    keys.clear();
    document.exitPointerLock?.();
    terrain.dropWorkers();
    riverFeed?.worker?.terminate();
    ui.showHud(false);
    const transient = params.get('store') === 'mem';
    const panel = ui.panel(`<h2>Graphics interrupted</h2><p>The game has paused because the graphics connection was lost.</p>
      <p data-status>Saving progress…</p><button disabled>Reload game</button>`);
    const status = panel.querySelector('[data-status]'), reload = panel.querySelector('button');
    const target = new URL(location.href);
    if (transient) {
      status.textContent = 'This temporary session will restart from the beginning.';
    } else {
      target.search = params.toString();
      if (params.get('auto') === 'line' && !params.get('slot')) target.searchParams.set('slot', 'line');
      target.searchParams.set('auto', 'continue');
      try {
        await save();
        status.textContent = 'Progress saved. Reload to continue.';
      } catch (error) {
        console.error('Saving after graphics interruption', error);
        status.textContent = 'Saving failed. Reloading may lose progress since the last save.';
      }
    }
    reload.disabled = false;
    reload.onclick = () => location.replace(target.href);
  }, { once: true });
  // A frame that throws must not freeze the game on a blank picture: say what happened, and keep trying.
  let frameFails = 0; function safeFrame(now) { try { frame(now); frameFails = 0; } catch (e) { console.error(e); if (++frameFails === 5) ui.panel(`<h2>Something broke</h2><pre>${String(e.stack || e).slice(0, 700)}</pre><p>Your save is safe.</p><button onclick="location.reload()">Reload</button>`); if (frameFails < 300 && running) requestAnimationFrame(safeFrame); } }
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(safeFrame);
    if (browsing || exiting || ui.current?.classList.contains('menu')) { last = now; return; }
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    if (previewStep >= 0 && !paused && crowd.cast.duels) findPreview();
    const t = clock.now();
    if (!paused && !shot) {
      const input = {
        fwd: (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0),
        right: (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
        run: keys.has('ShiftLeft') || keys.has('ShiftRight'), jump: jumpQueued, jumpHeld: keys.has('Space'), slide: slideQueued, yaw: cam.yaw, tired: player.fatigue > 0.92, exhausted: player.fatigue > 0.985, drop: keys.has('KeyQ'),
      };
      jumpQueued = false; slideQueued = false;
      const transport=airlift.player;
      if(airlift.flights.length){
        const age=transport?.t;
        airlift.step(dt);
        if(transport && age<.36 && transport.t>=.36)sound.door(transport.c,true);
      }
      if(transport || ctrl.swimming || pilot?.phase==='walk')trigger=wantShot=aimHeld=aimStick=false;
      if (settling.size) settleDamage(dt);
      fieldTools.step(dt, ctrl, canUseTools());
      ctrl.thrust = 0;
      input.jetpack = store.meta.kit?.loadout.primary === 'jetpack' && canUseTools() && !fieldTools.rope && !proned;
      { const now = performance.now() / 1000, armed = heldRanged() && !flight && !ride && ctrl.mode === 'walk' && !tankV;
        fireControl.update(armed ? WEAPONS[player.weapon] : null,dt,aimHeld && scoped() && ctrl.speed < .35,now);
        if (armed && (trigger || wantShot)) attack();
        // the sight: right button held, the gun comes up and your eye goes to it (the view closes in over the shoulder, then you're
        // looking through it); the mouse moves you less the more it's zoomed; it wanders with your breathing, more moving or tired,
        // and holding your breath (Shift) steadies it for a few seconds, then you have to breathe
        aimK += (((armed || tankV) && aimHeld ? 1 : 0) - aimK) * Math.min(1, dt * 10); cam.aimK = tankV ? 0 : Math.min(1, aimK * 2);
        const sc = scoped(), Z = zoomNow(), fov = (sc ? baseFov / Z : baseFov * (1 - 0.15 * Math.min(1, aimK * 2))) / (window.ORBIS.lens || 1); if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
        cam.sens = sc ? Math.pow(1 / Z, 0.9) : 1;
        holding = sc && !tankV && input.run && breath > 0 && gasp <= 0; if (holding) { breath -= dt / 4.5; if (breath <= 0) { breath = 0; gasp = 2.2; } } else { breath = Math.min(1, breath + dt / 3.5); gasp = Math.max(0, gasp - dt); }
        if (sc) input.run = false;
        swayT += dt; { const A = sc && !tankV ? (WEAPONS[player.weapon]?.stability ?? 1) * (0.0011 + (ctrl.speed > 0.6 ? 0.0045 : 0) + (player.fatigue || 0) * 0.002 + (now - hurtT < 1 ? 0.004 : 0)) * (holding ? 0.12 : gasp > 0 ? 2.4 : 1) : tankV && sc ? 0.0003 + Math.abs(tankV.speed) * 0.0006 : 0;
          sway = [(Math.sin(swayT * 1.3) + 0.6 * Math.sin(swayT * 0.37 + 1)) * A, (0.5 * Math.sin(swayT * 2.6) + 0.4 * Math.sin(swayT * 0.53)) * A + (holding ? 0 : Math.sin(swayT * 1.9) * A * 0.4)]; }
        // crouched: down behind whatever's in front of you; to fire, you come up just far enough to see over it
        if (ctrl.mode !== 'walk' || flight || ride || tankV) { crouched = false; proned = false; }
        if (proned && (input.fwd || input.right || input.jump)) { proned = false; crouched = true; }      // (moving off: up into a crouch)
        proneK += ((proned ? 1 : 0) - proneK) * Math.min(1, dt * 4); if (proneK > 0.05) { input.fwd = 0; input.right = 0; input.run = false; }
        { const fx = Math.sin(ctrl.facing), fz = Math.cos(ctrl.facing), wall = crouched && (aimHeld || trigger) && (world.solidAt(ctrl.pos[0] + fx * 0.9, ctrl.pos[1] + 0.7, ctrl.pos[2] + fz * 0.9, 0.1) || !!infantry.F && !!infantry.push(ctrl.pos[0] + fx * 0.9, ctrl.pos[2] + fz * 0.9, ctrl.pos[1], 0.9, 0.05));
          crouchK += ((crouched ? (wall ? 0.45 : 1) : 0) - crouchK) * Math.min(1, dt * 8); avatar.crouch?.(crouchK); input.crouch = crouched; if (crouched) input.run = false; }
        const W = WEAPONS[player.weapon]; bloom *= Math.exp(-dt * 3.5);
        if (recoilDebt > 0 && now - lastFired > Math.max(0.09, (W?.every || 0.1) * 1.2)) { const back = recoilDebt * Math.min(1, dt * 8); cam.pitch += back * 0.8; recoilDebt -= back; if (recoilDebt < 1e-4) recoilDebt = 0; }
        if (!armed) wantShot = false;
        input.aim = armed && aimHeld; input.face = armed && (aimHeld || trigger || wantShot || now - lastFired < (W?.two ? 1.5 : .32)) ? (window.__faceYaw ?? cam.yaw) : undefined;      // (kept up a moment after the last shot, then back down to your side)
        // Backpedal through a blade recovery instead of turning your back mid-cut.
        if (W?.form === 'blade' && clock.now() < bladeRecovery && !input.run && input.fwd <= 0 && (input.fwd || input.right)) input.face = cam.yaw;
        if (scrap && !armed && input.face == null) input.face = Math.atan2(scrap.pos[0] - ctrl.pos[0], scrap.pos[2] - ctrl.pos[2]);      // (squared up to someone: you face them, and step round them)
        avatar.guard?.(!!scrap && !armed);      // (__faceYaw: photographs from the side)
        { const want = input.face != null ? 1 : crouched && armed && W?.two ? 0.6 : 0; gunK += (want - gunK) * Math.min(1, dt * (want > gunK ? 9 : 4.5)); }      // (up to the shoulder in about a third of a second; down again slower)
        avatar.aimGun?.(aimHeld && isKnife(W) ? 1 : gunK, input.face != null ? cam.pitch : 0.15);      // (crouched, the gun's held up ready, level, as riflemen hold it waiting)
        // the shield: down to nothing, it waits for a few quiet seconds, then comes back up
        if (fighting()) { if (now - hurtT > 4 && shield < SHIELD) { if (shield <= 0) sound.shieldUp(); shield = Math.min(SHIELD, shield + dt * 30); } } }
      if (flight) {
        // the stick: mouse moves it, it springs back to centre; arrow keys too (Up = nose down, like a stick)
        stick[0] *= Math.exp(-dt * 2.5); stick[1] *= Math.exp(-dt * 2.5);
        world.carBoxes = null;
        const kp = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0), kr = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
        const rudder = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
        const manual = kp || kr || rudder;
        if(pilot && pilot.phase!=='flying')launchStep(dt);
        else if(passage)advancePassage(dt);
        else if(quays?.deck){
          if(quays.walk(dt,keys) && sound.ctx)sound.step(null,'metal',2.55,0);
        }
        else if (docking) { stepDock(dt); ctrl.pos = [flight.pos[0], flight.pos[1] + 2.4, flight.pos[2]]; ctrl.facing = flight.facing; } else {
        // the instructor: flying (not hovering, not on the ground), the stick is put to bring the nose round onto where you're aiming
        let ip = 0, ir = 0, iy = 0; if (!aimDir || flight.onGround) aimDir = flight.fwd.slice();
        if (!flight.onGround && flight.airspeed > 35 && !manual) { const S = steerToward(flight, aimDir, true, aimSt, dt); ip = S.pitch; ir = S.roll; iy = S.yaw; }
        else if (!flight.onGround && !manual) { const want = Math.atan2(aimDir[0], aimDir[2]), e = Math.atan2(Math.sin(want - flight.facing), Math.cos(want - flight.facing)); iy = Math.max(-1, Math.min(1, -e * 2)); }     // Positive rudder decreases the heading angle.
        // A keyboard turn hands its final heading back to the instructor.
        if (manual || flight.onGround || flight.airspeed <= 35) aimSt = {};     // (the instructor picks up from however the ship is flying when it's next in charge)
        flight.step(dt, { throttle: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), pitch: Math.max(-1, Math.min(1, stick[1] + kp + ip)), roll: Math.max(-1, Math.min(1, stick[0] + kr + ir)),
          yaw: Math.max(-1, Math.min(1, rudder + iy)), up: keys.has('Space'), down: keys.has('KeyQ'), boost: input.run, brake: keys.has('KeyB'), wind: (w => { const k = 1 - bayShelter(fleet, ...flight.pos); return k >= 1 ? w : w && (Array.isArray(w) ? w.map(v => v * k) : typeof w === 'object' ? Object.fromEntries(Object.entries(w).map(([a, v]) => [a, typeof v === 'number' && a !== 'dir' && a !== 'heading' ? v * k : v])) : w * k); })(weatherAt(planet, t, ctrl.pos).wind) });
        if (manual) aimDir=flight.fwd.slice(); }
        ctrl.pos = [flight.pos[0], flight.pos[1] + 2.4, flight.pos[2]]; ctrl.facing = flight.facing; ctrl.speed = 0;
        if (!orbitalBusy()) {
          const port=nearbyPort();
          if(port && distanceTo(port,flight.pos)<566){
            const k=568/(distanceTo(port,flight.pos)||1);
            flight.pos=flight.pos.map((v,i)=>port.pos[i]+(v-port.pos[i])*k);
            flight.vel=[0,0,0]; flight.throttle=flight.delivered=0;
            ui.toast('Station perimeter · E to request docking');
          }
          afterFlight(dt, t);
        }
        if (flight && !orbitalBusy() && myCraft && firing) war.fireGuns(myCraft, dt);
        // chase camera: behind and a little above, following the heading and part of the pitch
        if (passage) {
          cam.yaw+=Math.atan2(Math.sin(flight.facing-cam.yaw),Math.cos(flight.facing-cam.yaw))*Math.min(1,dt*6);
          cam.pitch+=(-flight.pitch+.052-cam.pitch)*Math.min(1,dt*6);
        }
        else if (flight && aimDir && !flight.onGround && flight.pos[1] - altRef < 30000) { const ay = Math.atan2(aimDir[0], aimDir[2]), ap = Math.asin(Math.max(-1, Math.min(1, aimDir[1]))); cam.yaw += Math.atan2(Math.sin(ay - cam.yaw), Math.cos(ay - cam.yaw)) * Math.min(1, dt * 10); cam.pitch += (0.1 - ap - cam.pitch) * Math.min(1, dt * 10); }     // (the view looks where you aim)
        else if (flight) { cam.yaw += Math.atan2(Math.sin(flight.facing - cam.yaw), Math.cos(flight.facing - cam.yaw)) * Math.min(1, dt * 6);
          cam.pitch += (0.18 + (0.4 * THREE.MathUtils.smoothstep(flight.pos[1], 30000, 900000) + 0.85 * THREE.MathUtils.smoothstep(flight.pos[1], 500000, 12000000)) - flight.pitch * 0.6 - cam.pitch) * Math.min(1, dt * 3); }     // (from orbit you want to be looking at the planet)
      } else if (ride) {
        world.carBoxes = null;
        if(atHelm()){
          ride.advance(dt,{...input,boost:input.run,brake:input.jumpHeld});
          ride.floatOn(sea.wave,dt);
        } else {
          rideBumps(t);
          for (let sub = 0, n = Math.ceil(dt / (1 / 120)); sub < n; sub++) ride.step(dt / n, { fwd: input.fwd, right: input.right, boost: input.run, up: keys.has('Space'), down: keys.has('KeyQ') });
        }
        ctrl.pos = ride.pos.slice(); ctrl.facing = ride.facing; ctrl.speed = Math.abs(ride.speed);
        if(!atHelm())afterRide(dt);
        if (ride && !driver.active(ride)) cam.yaw += Math.atan2(Math.sin(ride.facing - cam.yaw), Math.cos(ride.facing - cam.yaw)) * Math.min(1, dt * (ride.speed > 2 ? 2.5 : 0));   // the camera swings in behind
      } else if (tankV) {
        // in your tank: you drive it, the turret follows where you look, the gun fires with the left button, the machine gun with Space
        world.carBoxes = null;
        armor.control(tankV, { fwd: input.fwd, right: input.right, aim: tankAim(), fire: trigger, mg: keys.has('Space') });
        ctrl.pos = [tankV.pos[0], tankV.pos[1] + 0.6, tankV.pos[2]]; ctrl.vel = [0, 0, 0]; ctrl.facing = tankV.facing; ctrl.speed = 0;
      } else if(railTrip){
        const stage=railTrip.sample(t);
        if(stage.state!==railStep.state){
          sound.clink(stage.pos);
          if(stage.state==='Aboard'){cam.yaw=stage.yaw-.57;cam.pitch=.04;}
        }
        railStep=stage;
        ctrl.pos=stage.pos;ctrl.facing=stage.yaw;ctrl.speed=stage.speed;
        ctrl.vel=[stage.speed*Math.sin(stage.yaw),0,stage.speed*Math.cos(stage.yaw)];
        ctrl.grounded=true;ctrl.landed=0;
        if(t>=railTrip.finish || dying){
          ctrl.mode='walk';ctrl.speed=0;ctrl.vel=[0,0,0];ctrl.grounded=false;
          // Look back towards the headhouse so the chase camera is clear of the stairs.
          cam.yaw=stage.yaw+Math.PI;cam.pitch=.16;
          railTrip=railStep=null;
        }
      } else if(transport){
        const seat=transport.seats[0];
        ctrl.pos=seat.pos.slice();ctrl.facing=seat.facing;
        ctrl.vel=[0,0,0];ctrl.speed=seat.speed;
        ctrl.grounded=!seat.rope;ctrl.landed=0;ctrl.where=null;
        const approach=Math.max(0,1-transport.t/4.8);
        cam.dist=4.2+9.8*approach;
        cam.pitch=.19+.11*Math.sin(Math.PI*approach);
        if(seat.landed){
          cam.dist=4.2;
          ctrl.grounded=true;
          sound.step(null,'metal',2,0);
        }
      } else {
        carsSolid();
        { const V = ctrl.where?.V; if (V && ctrl.grounded && (V.vx || V.vz)) { const [nx, nz] = world.walkMove(ctrl.pos[0], ctrl.pos[2], ctrl.pos[1], ctrl.pos[0] + V.vx * dt, ctrl.pos[2] + V.vz * dt); ctrl.pos = [nx, ctrl.pos[1], nz]; } }     // standing on something moving
        { const rb = ringHere(); ctrl.spin = rb ? spinOf(world, rb) : null; }
        if (bootHold) {      // just loaded: if the floor you were saved on isn't there yet (a deck, a ship, a town still building), you wait where you were for it
          const gap = bootHold.y - world.groundAt(bootHold.x, bootHold.z, bootHold.y + 0.3).h;
          if (gap > 1.5 && performance.now() < bootHold.until) { ctrl.pos = [bootHold.x, bootHold.y, bootHold.z]; ctrl.vel = [0, 0, 0]; }
          else { if (gap > 30) { const hb = homeS.buildings.find(b => b.key === player.home); if (hb) { ctrl.pos = doorstep(homeS, hb, buildingPlan(planet, homeS, hb)).pos.slice(); ctrl.vel = [0, 0, 0]; ui.toast("Where you were isn't there any more. You find your way home.", 'warn', 7000); } } bootHold = null; }
        }
        // aboard a wreck: the step's taken on the level copy of its decks and put back through the way the hull lies (gen/hulk.js hulkDecks); the slope pulls at you a little
        tiltEnter(); const TZ = tiltIn && ctrl.mode === 'walk' ? tiltIn.dk : null;
        if (TZ) { ctrl.pos = TZ.toLevel(ctrl.pos); ctrl.vel = TZ.vecTo(ctrl.vel); const dn = TZ.vecTo([0, -1, 0]); if (ctrl.grounded && ctrl.speed > 0.4) { ctrl.vel[0] += dn[0] * 2.2 * dt; ctrl.vel[2] += dn[2] * 2.2 * dt; } }
        if (!bootHold && !fieldTools.pull(ctrl,dt)) for (let sub = 0, n = Math.ceil(dt / (1 / 120)); sub < n; sub++) ctrl.step(dt / n, input, moveSpeedFactor(player));
        if(pilot?.phase==='walk')deckWalk(pilot,ctrl);
        if (TZ) { const out = !TZ.inside(ctrl.pos, 0.2); ctrl.pos = TZ.fromLevel(ctrl.pos); ctrl.vel = TZ.vecFrom(ctrl.vel); if (out) tiltIn = null; } else if (tiltIn) tiltIn = null;
        { const rb = ringHere(); if (rb) ctrl.pos = wrapRing(world, rb, ctrl.pos); }     // round the ring and back where you started
        if (ctrl.mode === 'walk' && !TZ) avoidSteps(metroFor(planet, s), ctrl.pos);
        const hard = mayhem?.afterStep(t, dt, ctrl);
        if (hard > 9) hurtPlayer(Math.min(120, (hard - 8.5) ** 2 * 0.9), 'a hard landing');
      }
      // force a locked ramp by holding F at it
      const rq = keys.has('KeyF') && !flight && !ride ? nearRamp() : null;
      if (rq && rq.locked && !rq.down) {
        rampHold += dt; ui.showPrompt(`Forcing the ramp lock… <i class="meter"><b style="width:${Math.min(100, rampHold / 4 * 100)}%"></b></i>`);
        if (rampHold > 4) {
          rampHold = 0; forceRamp(store, rq.sh); syncShips();
          const seen = witnessesHere(), t2 = clock.now();
          const inc = store.log({ t: t2, type: 'forced_entry', where: shipKey(rq.sh.id), building: rq.sh.firmB || rq.sh.id, buildingType: 'hangar', owner: rq.sh.ownerName, settlement: s.key, settlementName: s.name,
            by: player.id, byName: player.name, access: 'staff', doorKind: 'exterior', witnesses: seen, status: 'unresolved' });
          lodgeIncident(ctx, inc);
          const cop = seen.find(w => isOfficer(pop.byId.get(w.id))); if (cop) startPursuit(pop.byId.get(cop.id), 'you were seen breaking into a ship');
          ui.toast(`You forced the ${esc(rq.sh.name)}'s ramp. ${seen.length ? `<b>${seen.length} saw you.</b>` : 'Nobody saw you.'}`, 'bad', 8000);
        }
      } else rampHold = 0;
      // hotwire someone's bike by holding F next to it
      const nv = keys.has('KeyF') && !ride && !flight ? nearVehicle() : null;
      if (nv && !isYours(nv, player) && !nv.forSale) {
        hotwire += dt; ui.showPrompt(`Hotwiring… <i class="meter"><b style="width:${Math.min(100, hotwire / 3 * 100)}%"></b></i>`);
        if (hotwire > 3) { hotwire = 0; hotwired(nv); }
      } else hotwire = 0;
      if (ctrl.climbing) advanceBody(player, 'train', dt * 8, planet);     // climbing is hard work (and trains you)
      // force a locked door by holding F
      const di = keys.has('KeyF') ? nearestDoor() : -1;
      if (di >= 0) {
        const { b, door } = town.doors[di], st = doorState(store, planet, b, door, t);
        if (st.held) ui.showPrompt('A reinforced cell door — it won\'t give.');
        else if (st.locked && !st.broken) {
          forceHold += dt;
          ui.showPrompt(`Forcing the lock… <i class="meter"><b style="width:${Math.min(100, forceHold / 1.8 * 100)}%"></b></i>`);
          if (forceHold > 1.8) {
            forceHold = 0;
            const here = world.locate(...ctrl.pos);
            const seen = residents.witnesses(t, ctrl.pos, here?.b?.key || null, here?.k ?? null);
            const inc = forceDoor(store, sched, planet, s, b, door, t, player, seen);
            lodgeIncident(ctx, inc);
            const cop = seen.find(w => { const q = pop.byId.get(w.id); return q?.job && pop.jobById.get(q.job).security; });
            if (cop) startPursuit(pop.byId.get(cop.id), 'you were seen breaking in');
            doorView.refresh(store, planet, t);
            ui.toast(`You broke the lock. ${seen.length ? `<b>${seen.length} ${seen.length === 1 ? 'person' : 'people'} saw you</b> (${seen.slice(0, 3).map(w => w.name).join(', ')}${seen.length > 3 ? '…' : ''}).` : 'Nobody saw you.'}`, 'bad', 8000);
          }
        }
      } else if (keys.has('KeyF') && siteRooms?.doorNear(ctrl.pos)) {       // the lock on a country door: there's nobody to stop you but whoever's watching
        const { b, door } = siteRooms.doorNear(ctrl.pos), st = doorState(store, planet, b, door, t);
        if (st.locked && !st.broken) {
          forceHold += dt;
          ui.showPrompt(`Forcing the lock… <i class="meter"><b style="width:${Math.min(100, forceHold / 1.8 * 100)}%"></b></i>`);
          if (forceHold > 1.8) { forceHold = 0; forceDoor(store, sched, planet, s, b, door, t, player, []); const seen = mayhem.crime(t, 'breaking in', 0.5, ctrl.pos); ui.toast(`You broke the lock. ${seen ? `<b>${seen} ${seen === 1 ? 'person' : 'people'} saw you.</b>` : 'Nobody saw you.'}`, 'bad', 7000); }
        }
      } else forceHold = 0;
    }
    // floating origin (high up, the height too: a graphics card can't hold a ship's shape 30,000 km from its zero)
    { const want = ctrl.pos[1] > 25000 ? Math.round(ctrl.pos[1]) : 0; if (want !== origin[1]) { origin[1] = want; root.position.y = -want; } }
    { const G = globeOf(planet), me = flight ? flight.pos : ride ? ride.pos : ctrl.pos, [cx, cz, turn] = canon(G, me[0], me[2]);
      if (turn) crossCut(cx, cz, turn); }
    if (Math.abs(ctrl.pos[0] - origin[0]) > 3000 || Math.abs(ctrl.pos[2] - origin[2]) > 3000) {
      origin[0] = Math.round(ctrl.pos[0]); origin[2] = Math.round(ctrl.pos[2]);
      root.position.set(-origin[0], -origin[1], -origin[2]);
    }
    if(driver.enabled && !driver.active(ride || tankV))driver.leave(cam);
    const inside = !shot && driver.active(ride || tankV) && !scoped();
    document.body.classList.toggle('driving',inside);
    const rp = toRender(...ctrl.pos);
    avatar.object.position.set(rp[0], rp[1], rp[2]);
    avatar.object.rotation.set(0, ctrl.facing, 0);
    if (ctrl.mode === 'seat') { // same placement as the crowd's sitters and sleepers (render/crowd.js)
      const fx = Math.sin(ctrl.facing), fz = Math.cos(ctrl.facing);
      if (ctrl.seat.pose === 'lie') avatar.object.position.set(rp[0] + fx * 0.87, rp[1] + 0.14, rp[2] + fz * 0.87);
      else avatar.object.position.set(rp[0] - fx * 0.12, rp[1], rp[2] - fz * 0.12);
    }
    const climbPose = ctrl.mode === 'ladder' ? { moving: ctrl.climbing, lean: 0 } : ctrl.mode === 'mantle' || ctrl.mode === 'vault' || ctrl.slide && !avatar.slide ? { moving: true, lean: 0.5 } : null;      // (over something: the body's put by the move, player/moves.js; up a steep slope you walk, slowly)
    const stow = !!(airlift.player || fieldTools.rope || ride || flight || climbPose || ctrl.mode === 'wall' || ctrl.mode === 'seat' || ctrl.swimming);
    avatar.setLoadout?.(store.meta.kit?.loadout, inventoryOf(player));
    avatar.setHeld?.(!stow && player.weapon && inventoryOf(player).some(x => x.id === player.weapon) ? player.weapon : null, stow);
    { const v = ctrl.vel || [0, 0, 0], a = Math.atan2(v[0], v[2]) - ctrl.facing; avatar.moveDir?.(Math.atan2(Math.sin(a), Math.cos(a))); }
    if ((ctrl.stun || 0) > 0.3 && !(lastStun > 0) && avatar.knockedDown) avatar.knockedDown(ctrl.stun + 0.6); lastStun = ctrl.stun || 0;
    avatar.setProne?.(proneK > 0.5);
    const jet = store.meta.kit?.loadout.primary === 'jetpack' && !stow && canUseTools();
    const flyingOnPack = jet && !ctrl.grounded && (ctrl.thrust > 0 || ctrl.brake > 0);
    avatar.thrust?.(flyingOnPack ? ctrl.thrust : 0, paused ? 0 : dt, flyingOnPack ? ctrl.vel[1] : null);
    avatar.update(paused ? 0 : dt, ride ? 0 : ctrl.speed, ctrl.grounded, ride || dying ? null : climbPose, ride ? 'sit' : ctrl.mode === 'seat' ? ctrl.seat.pose : ctrl.swimming ? 'swim' : ctrl.stun > 0 && ctrl.grounded && !avatar.knockedDown ? 'lie' : null);
    if (ride?.T.kind === 'bike') rideBike(avatar.rig, ride.T, ride, toRender(...ride.pos));
    avatar.object.visible = !flight && !(ride && ride.T.kind !== 'bike');     // (inside a ship, car, van or truck you're out of sight; on a bike you sit on top of it)
    const reel = fieldTools.rope;
    const cablePose = reel && grapplePose(ctrl.pos, ctrl.facing, reel.p, (reel.age-reel.launch)/reel.duration);
    toolView.update(fieldTools, cablePose?.limbs.rh.p);
    if (flyingOnPack && ctrl.thrust && !paused) sound.boost(ctrl.thrust);
    ui.fieldKit(fieldTools, canUseTools() && !paused && !scoped(), jet ? ctrl : null);
    const passenger=airlift.player?.seats[0];
    if(passenger?.rope)avatar.climb?.(fastRopePose(passenger.pos,passenger.facing,passenger.rope),toRender);
    else if (cablePose) avatar.climb?.(cablePose, toRender);
    else if (ctrl.mode === 'wall') avatar.climb(ctrl.wall.pose(), toRender);
    else if (ctrl.movePose && avatar.climb && !ride && !dying) avatar.climb(ctrl.movePose, toRender);
    else if (ctrl.slide && avatar.climb && !avatar.slide && !ride && !dying) avatar.climb(slidePose(ctrl.pos, ctrl.facing, ctrl.slide.t), toRender, { sling: false });
    avatar.slide?.(!!ctrl.slide && !ride && !dying && !flight);      // (the recorded slide, on the body that has the takes)
    if (!aloft) { pipes.update(world, ctrl.pos[0], ctrl.pos[1], ctrl.pos[2]); if (!params.has('noledges')) ledgeView.update(world, ctrl.pos[0], ctrl.pos[1], ctrl.pos[2]); }     // (from a ship well up, the things only seen from close by wait)
    // a hard landing: you feel it from about 4 m, and a long fall can put you down
    if (ctrl.jumped && !flight && !ride) avatar.jump?.(Math.hypot(ctrl.vel[0], ctrl.vel[2]));      // (the recorded jump: down, off, the legs drawn up)
    if (ctrl.landed > 2.5 && !flight && !ride && performance.now() > landSafeAt) avatar.land?.(ctrl.landed);      // (and down again: the recorded landing, harder the further you fell)
    if (ctrl.landed > 9 && performance.now() > landSafeAt) { const v = ctrl.landed; hurtPlayer(Math.min(120, (v - 8.5) ** 2 * 0.9), v > 22 ? 'a long fall' : 'a hard landing'); ctrl.stun = Math.max(ctrl.stun || 0, Math.min(2.2, (v - 8) * 0.12)); ctrl.landed = 0; }
    const footImpact = !ride && !flight && performance.now() > landSafeAt ? ctrl.landed : 0;
    ctrl.frame();      // (what the steps since the last frame did, read: cleared for the next's)
    if (ctrl.slipped) { ctrl.slipped = false; ui.toast('Your grip goes.', 'bad', 3000); }
    voyageTick();
    capitalView.day.value = sky.state.day ?? 1; capitalView.update(bigShips(), toRender, camera.position, t);
    if (vesper?.grove) vesper.grove.visible = vesper.mesh.position.distanceTo(camera.position) < 5500;
    if (meridian?.off) ringView.group.visible = false; else ringView.update(meridian, t, toRender, camera.position, sky.state.day ?? 1, !flight && ringHere()?.plan.ring.key || null);
    if (ringView.built && !meridian?.off) { if (!plotQ || plotQ.length) ringPlotsIn(); ringHouses.update(!flight ? ringHere() : null, ctrl.pos, dt, solarHour(planet, t)); }
    if (flight && !docking && (!pilot || pilot.phase==='flying')) { let P = fleetContact(bigShips(), flight.pos[0], flight.pos[1], flight.pos[2], Math.max(2, flight.L.W * 0.35)); if (!P) for (const H of hulks) { P = hulkPush(H, flight.pos, Math.max(2, flight.L.W * 0.35)); if (P) break; } if (P) { flight.pos[0] += P[0]; flight.pos[1] += P[1]; flight.pos[2] += P[2]; const sp = flight.airspeed; if (sp > 6) { flight.impact = Math.max(flight.impact || 0, sp); flight.vel[0] *= 0.2; flight.vel[1] *= 0.2; flight.vel[2] *= 0.2; } } }
    shipView.viewer = toRender(...ctrl.pos);
    const vacOf = y => Math.min(1, Math.max(0, (y - 12000) / 28000)), heatOf = c => c ? Math.min(1, Math.max(0, (0.6 - c.hp / c.maxHp) / 0.45)) : 0;
    // the ship you're flying, wherever it came from (your own, or one issued for a sortie or a drop that isn't parked anywhere)
    const flown = sh => { const agl = flight.altitude(), dk = docking && (docking.settle || docking.s > docking.sIn - 40);
        return { id: sh.id, model: sh.model, c: toRender(...flight.pos), facing: flight.facing, pitch: flight.pitch, roll: flight.roll, colour: sh.colour, rampDown: false, msl: myCraft && myCraft.model === sh.model ? myCraft.missiles : null,
          gear: flight.onGround || dk || (agl < 45 && flight.airspeed < 40) || (flight.vtol && flight.hover > 0.25 && agl < 90) ? 1 : 0, thrust: Math.max(0,flight.delivered) * (keys.has('ShiftLeft') && flight.throttle > 0.95 ? 1.7 : 1), hover: flight.hover, heat: heatOf(myCraft), vac: vacOf(flight.pos[1]), ground: agl, landed: flight.onGround }; };
    const shipList = ships.filter(sh => !sh.fleet).map(sh => {
      if (flight && flight.ship.id === sh.id) return flown(sh);
      if (sh.flying) return null;
      if (sh.at?.c && Math.hypot(sh.at.c[0] - ctrl.pos[0], sh.at.c[2] - ctrl.pos[2]) > 2200 && !onRun(sh)) return null;     // parked, and too far to see
      if (onRun(sh)) {   // on a cargo run: drawn along its path, recomputed every frame so it moves smoothly
        const tr = tripOf(planet, sh, t, centreOf(shipTown(sh), sh), sh.skip);
        return tr.c ? { id: sh.id, model: sh.model, c: toRender(...tr.c), facing: tr.facing, pitch: tr.pitch, colour: sh.colour, rampDown: false, gear: tr.phase === 'away' ? 0 : 1, thrust: tr.phase === 'away' ? 0.8 : 0.2, hover: tr.phase === 'away' ? 0 : 0.7, ground: tr.phase === 'away' ? 99 : Math.max(0, tr.c[1] - surfaceHeight(planet, tr.c[0], tr.c[2])) } : null;
      }
      const { c, facing } = centreOf(shipTown(sh), sh);
      return Math.abs(c[0] - ctrl.pos[0]) < 3000 && Math.abs(c[2] - ctrl.pos[2]) < 3000 ? { id: sh.id, model: sh.model, c: toRender(...c), facing, colour: sh.colour, rampDown: rampDown(sh, planet, t, player) } : null;
    }).filter(Boolean).concat(flight && !ships.some(sh => sh.id === flight.ship.id && !sh.fleet) ? [flown(flight.ship)] : []).concat(airTraffic(planet, s, t, ctrl.pos[0], ctrl.pos[2]).map(a => ({ ...a, c: toRender(...a.c), gear: 0, thrust: 0.7, hover: 0 })))
      .concat(tenders.filter(a => Math.hypot(a.c[0] - ctrl.pos[0], a.c[1] - ctrl.pos[1], a.c[2] - ctrl.pos[2]) < 12000).map(a => ({ ...a, c: toRender(...a.c), gear: a.ground ? 1 : 0, thrust: a.moving ? 0.7 : 0.12, hover: a.moving ? 0.1 : 0.8, ground: a.ground ? 0 : 99, landed: a.ground }))) /* (the great ships' lighters and the carrier's wing: gen/voyages.js) */
      .concat(war.craft.filter(c => c !== myCraft && !c.fixed).map(c => ({ id: 'war' + c.id, model: c.model, c: toRender(c.f.pos[0], c.f.pos[1], c.f.pos[2]), facing: c.f.facing, pitch: c.f.pitch, roll: c.f.roll, colour: c.side === 'raider' ? 0 : 4, rampDown: false, msl: c.missiles, gear: 0, thrust: c.alive ? c.f.throttle : 0, hover: c.f.hover, heat: c.alive ? heatOf(c) : 1, vac: vacOf(c.f.pos[1]) })));
    if(quays && (flight || quays.models.size)){
      quays.update(paused?0:dt,flight?.pos,toRender);
      if(flight && inSpace)shipList.push(...quays.traffic(flight.pos,toRender));
    }
    decks.append(shipList,ctrl.pos,toRender,pilot);
    ropes.draw(shipList,airlift,toRender);
    shipView.update(shipList, dt); thrustView.update(shipList, dt, origin); tenderLoads.update(tenders, toRender);
    // (a lighter's a solid thing: fly into one and you've hit it)
    if (flight && !docking) for (const a of tenders) { const dx = flight.pos[0] - a.c[0], dy = flight.pos[1] - (a.c[1] + 1.5 - (a.load ? 1.6 : 0)), dz = flight.pos[2] - a.c[2], R = a.r + (a.load ? 1.5 : 0) + Math.max(2, flight.L.W * 0.4), d = Math.hypot(dx, dy, dz); if (d < R && d > 0.01) { const k = (R - d) / d; flight.pos[0] += dx * k; flight.pos[1] += dy * k; flight.pos[2] += dz * k; const sp = flight.airspeed; if (sp > 6) { flight.impact = Math.max(flight.impact || 0, sp); flight.vel[0] *= 0.3; flight.vel[1] *= 0.3; flight.vel[2] *= 0.3; } } }
    else if (!flight && !ride) for (const a of tenders) { const dx = ctrl.pos[0] - a.c[0], dz = ctrl.pos[2] - a.c[2], top = a.c[1] + 4, low = a.c[1] - (a.load ? 4.4 : 0.2), R = a.load ? 3 : 4.5, d = Math.hypot(dx, dz); if (d < R && d > 0.01 && ctrl.pos[1] < top && ctrl.pos[1] + 1.8 > low) { ctrl.pos[0] += dx / d * (R - d); ctrl.pos[2] += dz / d * (R - d); } }
    cityTraffic.life.now = t;      // (sim/roadlife.js: every car's wait is read as of this frame's clock)
    if(!inSpace && !cloudW)closures.update(planet,ctrl.pos,front.F || infantry.F,airlift.flights);
    const traffic = roadTraffic(t,ctrl.pos[0],ctrl.pos[2],1400);
    stepCrashes(dt, t, wx0 => wx0, traffic); lastTraffic = traffic;
    const visibleVehicles = traffic.filter(v => !trafficGone.has(v.id)).map(v => ({ ...v, pos: toRender(...v.pos) }));
    for (const v of vehicles) {
      if (ride?.v.id === v.id || Math.abs(v.pos[0] - ctrl.pos[0]) >= 400 || Math.abs(v.pos[2] - ctrl.pos[2]) >= 400) continue;
      const damage = wrecks.get(v.id);
      if (!damage?.hits?.length && !(damage?.burnt > 0)) visibleVehicles.push({ ...v, pos: toRender(...v.pos) });
    }
    if (ride && !atHelm() && !inside) {
      const damage = wrecks.get(ride.v.id);
      visibleVehicles.push({
        type: ride.v.type, colour: ride.v.colour, pos: toRender(...ride.pos),
        facing: ride.facing, pitch: ride.pitch, roll: ride.roll,
        speed: ride.speed, steer: ride.steer, air: ride.air || ride.v.fly,
        damaged: !!damage?.hits?.length || damage?.burnt > 0, dead: ride.dead,
      });
    }
    vehView.update(visibleVehicles, paused ? 0 : dt);

    // aboard a wreck, in from its mouth: the sun's off you, and the lamp you carry lights you and what's close
    { const D = tiltIn?.dk, depth = D ? Math.max(0, Math.min(1, (D.ship(ctrl.pos)[0] * -1 + (D.place[0] - 6)) / 26)) : 0; avatar.setShade?.(1 - 0.93 * depth);
      headLamp.intensity = 7 * depth; if (depth > 0) headLamp.position.set(...toRender(ctrl.pos[0] - Math.sin(cam.yaw) * 1.4, ctrl.pos[1] + 2.1, ctrl.pos[2] - Math.cos(cam.yaw) * 1.4)); }
    // residents (ACTIVE tier): positions are a pure function of time
    if (brawl) {
      const elapsed = Math.min(3, Math.max(0, t - brawl.last));
      for (const id of [brawl.a, brawl.b, ...watching.keys()]) {
        residents.lag.set(id, Math.min(30, (residents.lag.get(id) || 0) + elapsed + dt * 0.3));
      }
    }
    for (const id of rejoining.keys()) residents.lag.set(id, Math.min(30, (residents.lag.get(id) || 0) + dt * 1.3));
    for (const [id, action] of acting) if (action.pos && !rejoining.has(id))
      residents.lag.set(id, Math.min(30, (residents.lag.get(id) || 0) + dt * 1.3));
    agents = residents.agents(t, dt, ctrl.pos, world);
    townLife.update(pop,t,ctrl.pos);
    propView?.furniture.animate(agents);
    if ((agents.length || previewStep >= 0) && !flight && !crowd.cast.loading) crowd.cast.prepare(avatar.streetClips);
    for (const a of agents) {           // knocked down: on the ground, dazed, where they fell until they get up (and then they get up off it)
      const dn = isDown(store, a.id, t) && downAt.get(a.id);
      if (dn) { a.pos = dn.pos.slice(); a.facing = dn.facing; a.pose = 'lie'; a.moving = false; a.activity = 'hurt, on the ground'; a.clip = { id: 'dazed', t: t - (dn.t0 ??= t) }; }
      else if (downAt.has(a.id) && !isDown(store, a.id, t)) { const d = downAt.get(a.id); if (d.t0 != null) acting.set(a.id, { id: 'get_up', from: 1.6, rate: 1.3, t0: t, until: t + 5 / 1.3, pos: d.pos.slice(), facing: d.facing }); downAt.delete(a.id); }
    }
    actPeople(t, dt);
    const chatting=conversations(agents,t,fleeing);
    if (!flight && !paused && !dying) voices.nearby(chatting,agents,ctrl.pos,t,ride,()=>streetTopic(t),
      (speaker,text)=>ui.toast('<b>'+esc(speaker.person.given)+'</b> &nbsp; '+esc(text),'',3900));
    if (!ride && !flight && !dying) for (const agent of agents) {
      if (agent.bKey || agent.duel || agent.clip || agent.watching || agent.glance != null || agent.pose === 'lie' || agent.pose === 'sit') continue;
      const dx = ctrl.pos[0] - agent.pos[0], dz = ctrl.pos[2] - agent.pos[2], range = Math.hypot(dx, dz);
      if (range > 3.6 || Math.abs(agent.pos[1] - ctrl.pos[1]) > 1 || range < 0.35) continue;
      const relative = Math.atan2(dx, dz) - agent.facing;
      const turn = Math.atan2(Math.sin(relative), Math.cos(relative));
      if (Math.abs(turn) > 1.45 || !clearShot(agent.pos, ctrl.pos)) continue;
      const beat = Math.sin(t * 1.68 + crowd.look(agent.id).phase);
      const attention = THREE.MathUtils.smoothstep(beat, -0.28, 0.66) * (1 - THREE.MathUtils.smoothstep(range, 2.1, 3.6));
      agent.glance = THREE.MathUtils.clamp(turn, -0.78, 0.78) * attention;
    }
    for (const a of agents) {          // bystanders running from gunfire: away from you, then back to their day
      const fl = fleeing.get(a.id); if (!fl) continue;
      if (fl.until < t || a.pose === 'lie') { fleeing.delete(a.id); continue; }
      const dx = fl.pos[0] - ctrl.pos[0], dz = fl.pos[2] - ctrl.pos[2], d = Math.hypot(dx, dz) || 1;
      const [nx, nz] = world.resolve(fl.pos[0] + dx / d * 4.2 * dt, fl.pos[2] + dz / d * 4.2 * dt, fl.pos[1]);
      fl.pos = [nx, world.groundAt(nx, nz, fl.pos[1] + 0.5).h, nz];
      Object.assign(a, { pos: fl.pos.slice(), facing: Math.atan2(dx, dz), moving: true, pose: 'walk', activity: 'running from gunfire' });
    }
    if (!flight && !paused) for (const r of war.rounds) {      // a raider's strafing run can find you on foot
      if (r.from.side !== 'raider' || Math.abs(r.p[0] - ctrl.pos[0]) > 3 || Math.abs(r.p[2] - ctrl.pos[2]) > 3 || Math.abs(r.p[1] - ctrl.pos[1] - 1) > 2.5) continue;
      r.life = 0; hurtPlayer(10, 'raider fire'); scare(ctrl.pos, t); break;
    }
    for (let i = bodies.length - 1; i >= 0; i--) if (bodies[i].until < t) bodies.splice(i, 1);
    agents = agents.filter(a => !bodies.some(b => b.id === a.id) && !mayhem?.holds(a.id)).concat(bodies.map(b => {
      const plan = b.landing ??= landing(b.id, DEATHS[hashStr(1, String(b.id)) % DEATHS.length]);
      return { id: b.id, person: b.person, age: b.person.age, pos: b.pos.slice(), facing: b.facing,
        pose: 'lie', moving: false, activity: 'dead',
        clip: { id: plan.clip, t: (t - (b.fellAt ??= t)) * plan.rate, landing: plan } };
    }));
    trails.update(dt);
    tracer.material.opacity = Math.max(0, tracer.material.opacity - dt * 9); flash.intensity = Math.max(0, flash.intensity - dt * 400);
    if (pursuit) {
      const ev = paused ? null : pursuit.update(t, dt, { pos: ctrl.pos, speed: ctrl.speed }, world, s);
      if (ev === 'chase') ui.toast(`You ran. <b>${pursuit.person.name}</b> is chasing you.`, 'bad', 6000);
      // armed and dangerous: the officer draws and shoots (not you running unarmed)
      const armedPlayer = (player.weapon && inventoryOf(player).some(x => x.id === player.weapon)) || t - lastShotAt < 30;
      if (pursuit.state !== 'return' && armedPlayer && !paused) {
        if (isDown(store, pursuit.person.id, t) || bodies.some(b => b.id === pursuit.person.id)) { pursuit.end('lost', t); ui.toast(`<b>${pursuit.person.name}</b> is down.`, 'bad', 4000); }
        else {
          if (!pursuit.drawn) { pursuit.drawn = true; ui.toast(`<b>${pursuit.person.name}</b> draws a pistol.`, 'bad', 4000); }
          pursuit.shotIn = (pursuit.shotIn ?? 1.2) - dt;
          const d = Math.hypot(ctrl.pos[0] - pursuit.pos[0], ctrl.pos[2] - pursuit.pos[2]);
          if (pursuit.shotIn <= 0 && d < 40 && !obscured(fieldTools.clouds,pursuit.pos,ctrl.pos,1.4,1.2) && clearShot(pursuit.pos, ctrl.pos)) {
            pursuit.shotIn = 0.8 + Math.random() * 0.6;
            const hit = Math.random() < Math.max(0.12, Math.min(0.85, 1 - d / 45)) * (ctrl.speed > 3 ? 0.6 : 1);
            showShot([pursuit.pos[0], pursuit.pos[1] + 1.4, pursuit.pos[2]], [ctrl.pos[0] + (hit ? 0 : (Math.random() - 0.5) * 3), ctrl.pos[1] + 1.2, ctrl.pos[2] + (hit ? 0 : (Math.random() - 0.5) * 3)]);
            if (hit) hurtPlayer(14 + Math.random() * 8, pursuit.person.name);
          }
        }
      }
      if (ev === 'caught') {
        const cell = arrest(ctx, t, { resisted: pursuit.resisted, by: pursuit.person.name });
        const taken = inventoryOf(player).filter(x => ITEMS[x.id].cat === 'weapon');      // weapons are taken off you
        if (taken.length) { player.inventory = inventoryOf(player).filter(x => ITEMS[x.id].cat !== 'weapon'); player.weapon = null; store.touchPlayer(); ui.toast(`They took your ${taken.map(x => ITEMS[x.id].name.toLowerCase()).join(', ')}.`, 'bad', 6000); }
        ctrl.pos = cell.pos.slice(); ctrl.vel = [0, 0, 0];
        const e = store.events.at(-1);
        ui.toast(`<b>${pursuit.person.name}</b> arrested you.${e.paid ? ` ${e.paid} cr in fines taken from your account.` : ''} You're held in the cell for ${e.hours} planet-hour${e.hours === 1 ? '' : 's'}${pursuit.resisted ? ' — longer, for running' : ''}.`, 'bad', 12000);
        doorView.refresh(store, planet, t);
      }
      if (ev === 'lost') ui.toast(`You lost <b>${pursuit.person.name}</b>. The warrant stands.`, 'warn', 8000);
      if (ev === 'done') pursuit = null;
      if (pursuit) agents = agents.filter(a => a.id !== pursuit.person.id).concat(pursuit.agent());
    }
    // world.bodies already includes these agents. A second push here used
    // to bypass both the walls and the final ground sample.
    if (!paused && !flight && t > hitUntil && !ride && ctrl.mode === 'walk') {       // traffic doesn't stop for you
      const me = ctrl.pos, near = traffic.filter(v => !trafficGone.has(v.id) && Math.abs(v.pos[0] - me[0]) < 12 && Math.abs(v.pos[2] - me[2]) < 12);
      for (const v of cityTraffic.nearby) if (!v.parked && !v.ship && !trafficGone.has('city:'+v.car?.i) && v.car !== mayhem?.rider?.car && Math.abs(v.pos[0] - me[0]) < 12 && Math.abs(v.pos[2] - me[2]) < 12) near.push(v);
      const v = near.find(q => struckBy(q, me[0], me[1], me[2], 0.32) && (q.id.startsWith('tr:') ? q.speed * cityTraffic.life.rateOf(q.id) : q.speed) > 1.5);
      if (v) {
        hitUntil = t + 2;
        const vs = v.id.startsWith('tr:') ? v.speed * cityTraffic.life.rateOf(v.id) : v.speed;      // (what it's still doing after braking)
        const T = typeOf(v), fx = Math.sin(v.facing), fz = Math.cos(v.facing), dx = me[0] - v.pos[0], dz = me[2] - v.pos[2], side = dx * fz - dz * fx >= 0 ? 1 : -1;
        const hit = vs;
        ctrl.knock(fx * hit * 0.75 + fz * side * 2, fz * hit * 0.75 - fx * side * 2, 2.5 + hit * 0.18, 1.2 + hit * 0.06);
        hurtPlayer(Math.min(95, hit * hit * 0.22 * (T.L > 5.5 ? 1.5 : 1) + 6), `a ${T.name.toLowerCase()} hit you`);
        scare(me, t);
      }
    }
    // (from the very list the vehicles were drawn from this frame: asked again here, after a car held at a light has had its wait added to, they'd sit a frame's worth off it and shake)
    // Only open bikes expose their rider. Sample the same pose used for traffic this frame.
    const riders = traffic.filter(v => typeOf(v).kind === 'bike' && !v.parked && !trafficGone.has(v.id) &&
      (v.pos[0] - ctrl.pos[0]) ** 2 + (v.pos[2] - ctrl.pos[2]) ** 2 < 160 * 160).map(v => ({
      id: v.id, age: 30, pose: 'sit', moving: false, facing: v.facing,
      bike: typeOf(v), motion: v, pos: toRender(...v.pos)
    }));
    // and its driver got out: standing by what's left of it (unless there's nothing left of it, or them)
    for (const id of trafficGone) { if (!id.startsWith('tr:') || goneAtBoot.has(id)) continue; const seen = outSince.get(id) ?? outSince.set(id, t).get(id); if (t - seen > 300) continue; const D = wrecks.get(id);      // (a few minutes by it, then they've gone off to sort it out)
      if (!D?.pos || D.exploded || D.falling || Math.hypot(...D.vel)>1 || Math.abs(D.pos[0] - ctrl.pos[0]) > 160 || Math.abs(D.pos[2] - ctrl.pos[2]) > 160) continue;
      const f = D.facing ?? 0, W = (D.W || 1.8) / 2 + 0.9, x = D.pos[0] + Math.cos(f) * W, z = D.pos[2] - Math.sin(f) * W, y = world.groundAt(x, z, D.pos[1] + 1).h;
      const person={id:id+':driver',age:30};
      riders.push({id:person.id, person, driver:true, age:30, pose: 'stand', moving: false, facing: Math.atan2(D.pos[0] - x, D.pos[2] - z), pos: toRender(x, y, z) }); }
    if (riders.some(r=>r.driver) && !crowd.cast.loading) crowd.cast.prepare(avatar.streetClips);
    window.__riders = riders;
    // the people of the ring you're in, each standing up off its own bit of the curved floor
    const ringPeople = []; { const rb = !flight ? ringHere() : null;
      if (rb) { const g = rb.plan.ring, [, ps] = world.toB(rb, ctrl.pos[0], ctrl.pos[2]), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3();
        for (const f of ringFolk(g)) {
          const a = folkAt(g, f, t); let ds = (a.s - ps) % g.C; if (ds > g.C / 2) ds -= g.C; if (ds < -g.C / 2) ds += g.C; if (Math.abs(ds) > 170) continue;
          const w = b2w(rb, a.x, a.sit ? 0.45 : 0, ps + ds), r0 = toRender(...w), fa = a.sit ? toWorldDir(rb, Math.atan2(-[0, 1, 0, -1][a.face], -[-1, 0, 1, 0][a.face])) : toWorldDir(rb, a.dir > 0 ? 0 : Math.PI);
          bendAt(world, rb, meridian, t, w[0], w[1], w[2], toRender, M); V.set(...r0).applyMatrix4(M); M.decompose(S, Q, S); Q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, fa));
          ringPeople.push({ id: f.id, pos: [V.x, V.y, V.z], facing: fa, q: Q.clone(), pose: a.sit ? 'sit' : 'stand', moving: a.moving, age: f.age });
          if (ringPeople.length >= 70) break;
        }
        // and those who live in its houses, wherever each is at this hour: in bed, about the house, out on the street
        if (g.kind === 'town') { const hr = solarHour(planet, t), near = [];
          for (const P of ringPlots(g)) { let dp = ((P.a0 + P.a1) / 2 - ps) % g.C; if (dp > g.C / 2) dp -= g.C; if (dp < -g.C / 2) dp += g.C; if (Math.abs(dp) > 320 || !P.real) continue; if (P.shop) for (const m of homeFolk(P.real)) { const k = homeAt(m, hr); if (!k) continue; const [kx, ks] = plotToRing(P, k.p[0], k.p[2]), F = plotFrame(P); let ds = (ks - ps) % g.C; if (ds > g.C / 2) ds -= g.C; if (ds < -g.C / 2) ds += g.C; if (Math.abs(ds) < 120) near.push([Math.abs(ds), m, { x: kx, y: k.p[1], s: ks, facing: [F.bx[0] * k.face[0] + F.bz[0] * k.face[1], F.bx[1] * k.face[0] + F.bz[1] * k.face[1]], pose: k.pose, moving: false }, ds]); }      // (and whoever keeps its shop)
            for (const m of plotPeople(planet, homeS, rb, g, P)) { const a = personAt(g, P, m, hr, g.C); let ds = (a.s - ps) % g.C; if (ds > g.C / 2) ds -= g.C; if (ds < -g.C / 2) ds += g.C; if (Math.abs(ds) < 120) near.push([Math.abs(ds), m, a, ds]); } }
          near.sort((p, q) => p[0] - q[0]);
          for (const [, m, a, ds] of near) { if (ringPeople.length >= 90) break; const w = b2w(rb, a.x, a.y, ps + ds), r0 = toRender(...w), fa = toWorldDir(rb, Math.atan2(a.facing[0], a.facing[1]));
            bendAt(world, rb, meridian, t, w[0], w[1], w[2], toRender, M); V.set(...r0).applyMatrix4(M); M.decompose(S, Q, S); Q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, fa));
            ringPeople.push({ id: m.id, pos: [V.x, V.y, V.z], facing: fa, q: Q.clone(), pose: a.pose, moving: a.moving, age: m.age }); } } } }
    window.__ringPeople = ringPeople;
    const walkers = (aloft ? [] : peopleNear(t, ctrl.pos[0], ctrl.pos[2], 90, Math.max(0, 90 - agents.length - riders.length))).filter(w => !mayhem?.out.has(w.id) && !burntAt(w.pos[0], w.pos[2]));
    window.__walkers = walkers; if (!aloft && !paused && !params.has('nojostle')) jostle.step(agents.filter(a => a.pose !== 'lie' && !fleeing.has(a.id)).concat(walkers.filter(w => !w.scared)), dt, world, flight || ride ? null : ctrl.pos);     // (everyone on foot has a body: sim/jostle.js)
    { const B = []; if (!flight && !ride) { const me = ctrl.pos, add = p => { if (Math.abs(p[0] - me[0]) < 4 && Math.abs(p[2] - me[2]) < 4) B.push(p); };     // (the people round you, for your own collision: player/collision.js)
      for (const a of agents) if (a.pose !== 'lie') add(a.pos); for (const w of walkers) add(w.pos); for (const w of mayhem ? mayhem.crowd() : []) if (w.pose !== 'lie') add(w.pos); for (const M of infantry.men || []) if (M.hp > 0) add(M.pos); }
      world.bodies = B; }
    // the people of the Vesper's street buildings (world/homefolk.js): at home, in their shops, out on the pavement in front
    const shipFolk = []; if (vesperStreets?.live.size && !flight) { const hr = solarHour(planet, t);
      for (const L of vesperStreets.live.values()) { const rec = L.rec, c = b2w(rec, rec.w / 2, 0, rec.d / 2); if (Math.hypot(c[0] - ctrl.pos[0], c[2] - ctrl.pos[2]) > 130 || Math.abs(c[1] - ctrl.pos[1]) > 60) continue;
        for (const m of homeFolk(rec)) { const a = homeAt(m, hr); if (!a || shipFolk.length >= 60) continue; const w = b2w(rec, a.p[0], a.p[1], a.p[2]); shipFolk.push({ id: m.id, pos: toRender(...w), facing: toWorldDir(rec, Math.atan2(a.face[0], a.face[1])), pose: a.pose, moving: a.moving, age: m.age }); } } }
    window.__shipFolk = shipFolk;
    // the crews of the great ships (their layouts' crew): in the hangar, at their stations, on their rounds
    const deckCrew = []; { const e = flight ? flight.pos : ctrl.pos, near = []; berthEye = e;
      for (const C of fleet.concat(decks.active)) { if (C.off) continue; const b = placed.get(C.ship.id), L = b?.plan.layout; if (!L?.crew) continue; const [lx, lz] = world.toB(b, e[0], e[2]), ly = e[1] - b.base; if (lx < -120 || lx > L.W + 120 || lz < -260 || lz > L.D + 40 || ly < -40 || ly > L.H + 60) continue;
        const D = b.plan.work, tau = fleetClock.now();
        const enqueue = (m,i,a) => {
          const d = Math.hypot(a.x-lx,a.z-lz)+Math.abs(a.y-ly)*3;
          if(d<120)near.push([d,C,b,m,i,a]);
        };
        if (D) {
          const state = manifest(D,tau,player,C);
          if (C.decks) {
            C.interior ??= fitInterior(C,L,D);
            C.interior(state,t,(C.away?'In transit':(C.mode==='unload'?'Unloading':'On station'))+' / '+planet.name);
          }
          lineCrew(D,state.line).forEach((a,i)=>enqueue(a,'shift'+i,a));
        }
        L.crew.forEach((m,i)=>{
          const a=crewAt(m,i,t);
          a.task=D?.slots[i];
          if(a.pose==='sit')a.y-=.45; // the rig already lowers the pelvis onto the seat
          enqueue(m,i,a);
        });
      }
      near.sort((p,q)=>p[0]-q[0]);
      for(const [,C,b,m,i,a] of near.slice(0,46)){
        const w=b2w(b,a.x,a.y,a.z), id='crew:'+C.model+':'+i, person={id};
        const female=genderOf(person)==='woman', officer=BRASS.has(m.role);
        const workwear=officer?(female?'officer':'cadet'):m.role==='fitter'?(female?'field':'mechanic'):
          m.role==='keeper'?(female?'gilet':'medic'):m.role==='guest'?null:'crew';
        deckCrew.push({id,w,pos:toRender(...w),facing:toWorldDir(b,a.f),pose:a.pose,moving:a.moving,
          person,deckRole:m.role,workwear,age:24+((String(i).length*5+(parseInt(i)||0)*13)%31),
          uniform:officer,crew:JERSEY[m.role]||null,task:a.task,grip:a.grip,elapsed:t,remaining:10});
      }
      if (!flight && !ride) for (const a of deckCrew) if (a.pose === 'stand' && Math.abs(a.w[0] - ctrl.pos[0]) < 4 && Math.abs(a.w[2] - ctrl.pos[2]) < 4 && Math.abs(a.w[1] - ctrl.pos[1]) < 2.5) world.bodies.push(a.w); }
    window.__deckCrew = deckCrew;
    for(const a of agents) {
      a.speech=voices.motion(a.id);
      const meeting=a.seg?.place;
      if(a.task==='caucus' && !a.moving && !a.clip && !a.duel){
        const beat=t*.91+meeting.seat*2.4;
        a.exchange={beat,gesture:Math.max(0,Math.cos(beat))**4,nod:Math.sin(beat*2)*.35};
      }
      if(dialogue?.id!==a.id || a.clip || a.duel || a.bKey || a.pose==='sit' || a.pose==='lie') continue;
      dialogue.dt=dt;
      dialogue.elapsed+=dt;
      a.dialogue=dialogue;
      a.moving=false;
      a.pos=dialogue.pos.slice();
      a.facing=Math.atan2(ctrl.pos[0]-a.pos[0],ctrl.pos[2]-a.pos[2]);
      a.glance=.055;
      a.exchange=null;
    }
    if(quays?.deck){
      if(!crowd.cast.loading)crowd.cast.prepare(avatar.streetClips);
      crowd.update(quays.camera(camera,toRender),paused?0:dt,camera.position,scoped() ? camera : null);
    } else crowd.update(ringPeople.concat(shipFolk, deckCrew, agents.filter(a => !burntAt(a.pos[0], a.pos[2]) && !lostAt(a.pos)).map(a => ({ ...a, pos: toRender(...a.pos), badge:streetBadge(a.person), uniform: !!(a.person.job && pop.jobById.get(a.person.job)?.security), crew: pop.gangOf?.(a.person.id)?.colour || null })).concat(riders, walkers.map(w => ({ ...w, person:w.person || (w.age>=18 ? {id:w.id,age:w.age} : null), pos: toRender(...w.pos) })), (mayhem ? mayhem.crowd() : []).map(w => ({ ...w, pos: toRender(...w.pos) })))), paused ? 0 : dt, camera.position, scoped() ? camera : null);
    if (!flight && !ride && !paused && ctrl.mode === 'walk' && avatar.rig) crowd.cast.avoidPlayer(avatar);
    if (!paused && !dying && !flight && !ride && scrap?.pending && t - scrap.swing >= 0.17 && t - scrap.swing <= 0.75) {
      const landed = scrap.touch ? scrap.touch(avatar.object) : t - scrap.swing >= 0.42;
      if (landed && Math.hypot(...ctrl.pos.map((v, i) => v - scrap.pos[i])) < 1.32 && clearShot(scrap.pos, ctrl.pos)) {
        scrap.pending = false;
        impactFeedback(scrap.pos, 0.83);
        hurtPlayer(5 + Math.random() * 7, `a punch from ${scrap.name}`, scrap.pos);
      }
    }
    const inUse = [...residents.doorsInUse(agents)].filter(k => { const [bk, id] = k.split('#'); return !store.getDelta(doorKey(bk, id))?.held; });
    if (warDoors.size) { const now = clock.now(); for (const [k, till] of warDoors) if (till < now) warDoors.delete(k); else inUse.push(k); }
    doorView.transient = new Set(inUse.map(k => doorIndex.get(k)).filter(i => i !== undefined));
    { const bq = battleTown(), T = bq && bq !== s ? (bq === homeS ? homeTown : towns.full.get(bq.key)) : null; if (T?.doorView && T.doorView !== doorView) { T.doorView.transient = new Set([...warDoors.keys()].map(k => T.doorIndex.get(k)).filter(i => i !== undefined)); T.doorView.update(dt); } }      // (and the doors of a town fought in that you're not in)
    if(quays?.deck){
      shipView.cock=null;
    } else if (inside) {
      shipView.cock=null;
      driver.update(paused ? 0 : dt,ride || tankV,cam,camera,toRender);
    } else if (!shot && flight && cockpitView) { // the pilot's eye, looking out of the windscreen
      // the eye is fixed in the ship, turned with it: bank and the world tilts, the cockpit stays put round you
      const L = flight.L, a = flight.L.seats.find(x => x.kind === 'pilot'), Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-flight.pitch, flight.facing, flight.roll, 'YXZ'));
      const eye = new THREE.Vector3(a.x - L.W / 2, L.deck + 1.7, a.z - L.D / 2 - 0.45).applyQuaternion(Q), p0 = toRender(flight.pos[0] + eye.x, flight.pos[1] + eye.y, flight.pos[2] + eye.z);
      shipView.cock = { id: flight.ship.id, eye: [a.x, L.deck + 1.7, a.z - 0.45] };
      cockpitReadout(flight);
      camera.position.set(...p0); camera.quaternion.copy(Q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.08)); camera.updateMatrixWorld();
    } else if (!shot) {
      shipView.cock = null;
      // driving, the camera rides on its own softer springs: you see the car move over a bump, not the whole world
      if (ride) {
        const gap=ctrl.pos[1]-(rideCamY ?? ctrl.pos[1]);
        rideCamY=Math.abs(gap)>4 ? ctrl.pos[1] : (rideCamY ?? ctrl.pos[1])+gap*(1-Math.exp(-dt*7));
        const saved=cam.dist, speed=THREE.MathUtils.smoothstep(Math.abs(ride.speed),1,32);
        cam.dist=Math.max(saved,ride.T.L*1.38)+speed*1.85;
        const lead=ride.yawRate*speed*1.5;
        cam.update(dt,[ctrl.pos[0]+lead*Math.cos(ride.facing),rideCamY+.14*speed,ctrl.pos[2]-lead*Math.sin(ride.facing)],toRender);
        cam.dist=saved;
      }
      else { rideCamY = null;
        if (tankV) { const d0 = cam.dist; cam.dist = 11; cam.update(dt, [tankV.pos[0], tankV.pos[1] + 1.3, tankV.pos[2]], toRender); cam.dist = d0; }
        else cam.map = tiltIn ? tiltIn.dk.toLevel : null, cam.update(dt, crouchK > 0.01 || proneK > 0.01 ? [ctrl.pos[0], ctrl.pos[1] - 0.5 * crouchK - 1.15 * proneK, ctrl.pos[2]] : ctrl.pos, toRender);
        // through the sight: the eye at it, looking where you aim (and where its wander takes it)
        if (scoped()) { const y = cam.yaw + sway[0], pt = cam.pitch + sway[1], d = [Math.sin(y) * Math.cos(pt), -Math.sin(pt), Math.cos(y) * Math.cos(pt)];
          let e; if (tankV) { const V = tankV, b = armor.pivot(V), fx = Math.sin(V.turret), fz = Math.cos(V.turret); e = [b[0] + fx * 2.2, b[1] + 0.5, b[2] + fz * 2.2]; }
          else e = [ctrl.pos[0] + Math.sin(y) * 0.12, ctrl.pos[1] + 1.6 - 0.52 * crouchK - 1.3 * proneK, ctrl.pos[2] + Math.cos(y) * 0.12];
          const a = toRender(...e), b2 = toRender(e[0] + d[0], e[1] + d[1], e[2] + d[2]); camera.position.set(...a); camera.lookAt(...b2); camera.updateMatrixWorld(); }
      }
    }
    if(railTrip){
      // At eye level on the stairs and inside the carriage. The ordinary
      // chase camera would pass through the roof or the glass side panels.
      avatar.object.visible=false;
      if(railStep.state!=='Aboard'){
        cam.yaw+=Math.atan2(Math.sin(ctrl.facing-cam.yaw),Math.cos(ctrl.facing-cam.yaw))*Math.min(1,dt*5);
        cam.pitch+=(.04-cam.pitch)*Math.min(1,dt*5);
      }
      const [x,y,z]=toRender(...ctrl.pos);
      camera.position.set(x,y+1.58,z);
      camera.lookAt(x+Math.sin(cam.yaw),y+1.58-Math.tan(cam.pitch),z+Math.cos(cam.yaw));
      camera.updateMatrixWorld();
    }
    { const rb = !flight && !ride ? ringHere() : null;      // in a ring: you, and the eye on you, are where that bit of floor really is, turning with it
      if (rb) {
        bendAt(world, rb, meridian, t, ctrl.pos[0], ctrl.pos[1], ctrl.pos[2], toRender, ringBend);
        camera.updateMatrixWorld(); _rm.multiplyMatrices(ringBend, camera.matrixWorld).decompose(camera.position, camera.quaternion, _rs); camera.updateMatrixWorld();
        avatar.object.updateMatrix(); _rm.multiplyMatrices(ringBend, avatar.object.matrix).decompose(avatar.object.position, avatar.object.quaternion, avatar.object.scale);
      } }
    // Keep the clothing opaque. Hide the entire rig together once the camera enters it.
    if (inside || tankV || scoped() || (!flight && !ride && cam.cur <= .62)) avatar.object.visible=false;
    if(dialogue && paused) frameSpeaker();
    war.step(dt, !!myCraft); combatView.update(war, toRender); drawMarkers();
    strikeTick(dt);
    { const nat = townSociety(planet, s)?.nation; front.step(dt, player.soldier ? nationsOf(planet)[player.soldier.nation] || nat : nat, flight ? flight.pos : ctrl.pos);
      updateDecks();
      for (const e of front.drain()) {
        if (e.type === 'front') { const R = battleRec(e.F, true); if (R) { front.air = R.battle.air; front.sky = R.battle.sky; } if (liveWar) front.pin = e.F;
          if (battleNear([e.F.x, 0, e.F.z], 9500)) ui.toast(`<b>The front.</b> ${esc(e.F.a.name)} and ${esc(e.F.b.name)} are at ${e.F.state === 'war' ? 'war' : 'it along the border'} here.${R ? ' ' + esc(battleSay(R.battle, clock.now())) + '.' : ''}`, 'bad', 9000); }
        else if (e.type === 'sky') { const R = front.F && battleRec(front.F), won = e.winner === 'ours'; if (R) { R.battle.sky = e.winner; warMove(front.F.b.id, 'sky', null, won ? 3 : -3); }
          if (battleNear([front.F.x, 0, front.F.z], 9500)) ui.toast(won ? `<b>The sky over the line is ours.</b> ${esc(front.F.b.name)} has nothing left to put up: our gunships have their men to themselves.` : `<b>We've lost the sky.</b> Nothing of ours is left to go up: their gunships are coming for our men.`, won ? '' : 'bad', 10000);
          if (run?.area === 'air' && !run.endAt) { run.sky = e.winner; run.endAt = clock.now() + 7; } }
        else if (e.type === 'gunship' && (infantry.F || run?.area === 'air')) chud.log(e.side === 'ours' ? 'One of our gunships is going in on their line' : 'Enemy gunship coming in on our line', e.side === 'ours' ? '' : 'bad');
      }
      // rounds from the air into the ground where the men are (sim/aircombat.js ground): the battle below takes them
      if (war.ground.length) { for (const g of war.ground) if (infantry.F && Math.hypot(g.p[0] - infantry.F.x, g.p[2] - infantry.F.z) < 600) { const mine = g.by === myCraft, n = infantry.strafe(g.p, 4.5, g.by.side === 'raider' ? 'theirs' : 'ours', mine); fx.dust?.(g.p, 6, [0.4, 0.36, 0.3]); if (mine && n && run?.area === 'air') run.strafed += n; } war.ground.length = 0; }
      const fresh = war.events.slice(war._k || 0); war._k = war.events.length; if (war.events.length > 1500) { war.events.splice(0, 1000); war._k -= 1000; }      // (the air war's event list was never emptied: read it from where we left off, and keep it short)
      // hits are done to the metal where they struck (render/damage.js); yours show at the sight, theirs on the edge of your view
      for (const e of fresh) {
        if (e.type === 'killed' && e.by === myCraft) { hud.hitMark(true); if (e.craft.fixed && strikeView) strikeView.mine++; }
        if (e.type !== 'hit') continue;
        const mine = e.craft === myCraft, id = mine ? flight?.ship.id : 'war' + e.craft.id, col = LIVERY[mine ? ((flight?.ship.colour | 0) % LIVERY.length + LIVERY.length) % LIVERY.length : e.craft.side === 'raider' ? 0 : 4];
        if (id && !e.craft.fixed) shipDamage.hit(id, e.craft.model, new THREE.Color(col[0], col[1], col[2]), toRender(...e.at), e.dir, e.dmg);
        if (e.by === myCraft) hud.hitMark();
        if (mine) { const v = new THREE.Vector3(...toRender(...e.at)).project(camera); hud.hurt(Math.atan2(-v.y * (v.z > 1 ? -1 : 1), v.x * (v.z > 1 ? -1 : 1))); fx.shake = Math.max(fx.shake, Math.min(0.6, e.dmg / 60)); }
      }
      // smoke from what's been hurt: a damaged craft trails it, worse the worse it is; torn-off pieces smoke as they fall
      for (const c of war.craft) { if (!c.alive || c.hp > c.maxHp * 0.6) continue; if (Math.random() < dt * (c.hp < c.maxHp * 0.3 ? 9 : 4)) war.booms.push({ p: c.f.pos.slice(), t: 0, smoke: true, s: c.hp < c.maxHp * 0.3 ? 0.45 : 0.28 }); }
      shipDamage.update(dt, p => war.booms.push({ p: fromRender(...p), t: 0, smoke: true, s: 0.3 }), (x, z) => { const q = fromRender(x, 0, z); return world.groundAt(q[0], q[2], 1e5).h - origin[1]; });
      if (flight?.issued && !flight.issued.sky) { for (const e of fresh) if (e.type === 'killed' && e.by === myCraft && e.craft.side === 'raider') soldierKill();
        if (flight.onGround || !front.F && Math.hypot(flight.pos[0] - flight.issued.x, flight.pos[2] - flight.issued.z) > 20000) endDeployment(); } }
    { const F = front.F, d = F ? Math.hypot(ctrl.pos[0] - F.x, ctrl.pos[2] - F.z) : 1e9, reach = flight ? 5200 : 2600;      // (from the air the battle below is going on too, and seen from further off)
      // the battle for this front goes on wherever you are (liveWar): begun when the front's first there, never stopped for your being away;
      // what you're near enough to see is drawn, sounded and told, the rest is only fought. (Without liveWar, as it was: only while you're by it.)
      const near = !!F && d < reach + (infantry.F === F && battleSeen ? 900 : 0); battleSeen = near;
      if (F && !cloudW && (liveWar || near && !ride) && landY(F.x, F.z) > planet.seaLevel + 1) { if (infantry.F !== F) { battleSync(true); battleStart(F, !near); } }
      else if (infantry.F && (!F || !liveWar && (!near || ride))) { battleSync(true); infantry.end(); battle = null; sortieHud.classList.add('hidden'); }
      if(near && airlift.player)insertSquad();
      if (!near) sortieHudOff();
      advanceDistantFront(near);
      if (player.footDuty && (!F || d > 4500)) { player.footDuty = null; store.touchPlayer(); if (groundRun) groundEnd(); else ui.toast('You\'re off the line. Report to the security chief to go back.', '', 6000); }
      const side = groundSide();
      gunTick();
      if (!infantry.F) battle = null;
      if ((!infantry.assault || infantry.assault.campaign) && infantry.F && (!battle || battle.over) && !groundRun?.endAt) { const R = battleRec(infantry.F); if (R && clock.now() >= R.battle.t && R.battle.n !== battleN) { battleStart(infantry.F); if (near) ui.toast(`<b>They're coming again.</b> A new battle for the ${esc(infantry.F.b.name)} line.`, 'bad', 8000); } }      // (the lull's over: the next battle for the same ground begins)
      pumpGround();
      if (infantryView.group.visible !== near) { infantryView.group.visible = near; if (infantryView.line) infantryView.line.visible = near; if (armorView.group) armorView.group.visible = near; }
      if (near) { if (infantryView.line) infantryView.line.visible = true; infantryView.update(infantry, dt, t, {pos:ctrl.pos, yaw:cam.yaw, scoped:scoped(), camera, tank:!!tankV, motion:fieldMotion, alpha:combatClock.alpha}); armorView.hide = tankV && (inside || scoped()) ? tankV.id : null; armorView.update(armor, dt, ctrl.pos); }
      if (tankV && (tankV.dead || !infantry.F)) { const V = tankV; leaveTank(); if (V.dead) { hurtPlayer(35, 'your tank brewing up'); chud.log(`Your ${V.T.name} is knocked out: you bail out`, 'bad'); } }
      if (infantry.F && near || armor.rounds.length || armor.events.length) armorFx(dt);
      if (infantry.F && Math.random() < dt * 14) for (const P of infantry.props) if (P.kind === 'fire' && Math.hypot(P.pos[0] - ctrl.pos[0], P.pos[2] - ctrl.pos[2]) < 900) { fx.flame(P.pos, P.size); if (Math.random() < 0.5) fx.smoke([P.pos[0], P.pos[1] + P.size, P.pos[2]], P.size * 3, [2, 1], 0.05, 0.45); }
      if (groundRun?.endAt && clock.now() >= groundRun.endAt) { groundEnd(); battle = null; sortieHud.classList.add('hidden'); }
      for (const e of infantry.drain()) { if (!near) continue;
        if(e.type==='swing') sound.swing(e.p,e.weapon);
        if(e.type==='contact') sound.contact(e.p,.78,e.down,e.weapon);
        if (e.type === 'line' && infantry.assault && !infantry.assault.campaign) ui.toast('<b>Street assault</b> · Blue advances against red at the central barricades.','',4500);
        if (e.type === 'line' && !groundRun && !infantry.assault) ui.toast(`<b>The line.</b> Sandbags and wire where ${esc(e.F.a.name)} meets ${esc(e.F.b.name)}: soldiers of both sides, three objectives on the border.`, 'bad', 9000);
        if (e.type === 'taken') { ui.toast(`<b>${e.O.name} objective taken.</b>${e.you && side ? ' You were on it.' : ''}`, '', 5000); if (groundRun && side && infantry.obj.every(O => O.owner === 'ours')) { groundRun.won = true; groundRun.endAt = clock.now() + 5; ui.toast('<b>All three objectives are ours.</b> The line here is taken.', '', 8000); }
          if (e.you && side) { if (groundRun) groundRun.taken++; const pay = 200 + 50 * player.soldier.rank; payService(store, pay); ui.toast(`A bonus for the objective: <b>${pay} cr</b>.`, '', 4000); } }
        if (e.type === 'lost') ui.toast(`<b>${e.O.name} objective lost</b> to ${esc(infantry.F.b.name)}.`, 'bad', 5000);
        if (e.type === 'down' && e.by === 'player') { if (e.M.side === 'theirs' && player.soldier) { chud.log(`You put down a ${infantry.F.b.name} rifleman`, 'you'); soldierKill(); } else if (e.M.side === 'ours') ui.toast('That was one of ours.', 'bad', 4000); }
        else if (e.type === 'down' && Math.hypot(e.M.pos[0] - ctrl.pos[0], e.M.pos[2] - ctrl.pos[2]) < 70) chud.log(e.M.side === 'ours' ? `${infantry.F.a.name} soldier down` : `${infantry.F.b.name} soldier down`, e.M.side === 'ours' ? 'bad' : '');
        if (e.type === 'flank' && e.you && side) chud.log(`They're working round your ${e.left ? 'left' : 'right'}`, 'bad');
        if (e.type === 'fallback' && side && e.M.side === 'theirs' && Math.hypot(e.M.pos[0] - ctrl.pos[0], e.M.pos[2] - ctrl.pos[2]) < 90 && infantry.t - lastBackSaid > 8) { lastBackSaid = infantry.t; chud.log(`${infantry.F.b.name} men are falling back`, 'you'); }
        if (e.type === 'gunout') { const ours = e.O.owner === 'ours'; ui.toast(ours ? `<b>Our gun on ${e.O.name} is knocked out.</b>` : `<b>Their gun on ${e.O.name} is knocked out.</b> Get onto it before they put another up.`, ours ? 'bad' : '', 6000); if (e.by === 'player' && !ours && groundRun) groundRun.guns = (groundRun.guns || 0) + 1; }
        if (e.type === 'nade') { damageBuildings(e.p, e.R * 0.8); fx.blast(e.p, 2.2); fx.dustRing(e.p, e.R * 0.8); sound.boom(e.p, 3.5); const d = Math.hypot(e.p[0] - ctrl.pos[0], e.p[2] - ctrl.pos[2]); fx.shake = Math.max(fx.shake, Math.max(0, 0.7 - d / 40)); }
      }
      if (infantry.F) {
        // what you hear of it: every shot from where it was fired (the nearest few each moment), the snap of the ones that come close
        for (const S of infantry.shots) { if (S.n <= lastHeard) continue; lastHeard = Math.max(lastHeard, S.n); if (infantry.town) try { shotGlass(S.from, S.to); } catch (e) { console.warn(e); }
          const d = Math.hypot(S.from[0] - ctrl.pos[0], S.from[2] - ctrl.pos[2]); if (d < 260 && (shotsHeard += 1) < 14) sound.shot(S.from,{id:S.weapon||(S.mg?'heavy':'rifle')});
          const ax = S.to[0] - S.from[0], az = S.to[2] - S.from[2], L = Math.hypot(ax, az) || 1, f = Math.max(0, Math.min(1.15, ((ctrl.pos[0] - S.from[0]) * ax + (ctrl.pos[2] - S.from[2]) * az) / (L * L))), off = Math.hypot(S.from[0] + ax * f - ctrl.pos[0], S.from[2] + az * f - ctrl.pos[2]);
          if (S.stop && Math.hypot(S.to[0] - ctrl.pos[0], S.to[2] - ctrl.pos[2]) < 120) {
            fx.dust(S.to, 3, [0.6, 0.55, 0.45]);
            sound.impact(S.to,S.weapon,infantry.town?'concrete':'soil');
          }      // (the round into what was in its way: a puff off it)
          if (!S.hit && off < 3 && d > 4) { sound.crack([S.from[0] + ax * f, S.from[1]+(S.to[1]-S.from[1])*f, S.from[2] + az * f]); infantry.felt(0.05); fx.shake = Math.max(fx.shake, 0.08); } }
        shotsHeard = Math.max(0, shotsHeard - dt * 14);
        // what they dropped, if you walk over it
        for (const k of infantry.take(ctrl.pos)) { if (k === 'cell') { shield = SHIELD; player.hp = Math.min(hpCap(player), player.hp + 20); chud.log('Cell: shield and health up', 'you'); sound.blip(700); } else { nades = Math.min(5, nades + 1); chud.log('Grenade', 'you'); sound.blip(520); } store.touchPlayer(); }
        // back at the rally point you're issued what you've used
        const R = player.footDuty; if (R && Math.hypot(ctrl.pos[0] - R.rx, ctrl.pos[2] - R.rz) < 12 && (nades < 3 || rockets < 3)) { nades = 3; rockets = 3; chud.log('Resupplied', 'you'); }
      } }
    fleetWar.step(dt, raid); { const fe = fleetWar.drain(); fleetWarView.update(dt, fleetWar, toRender, groundY, fe, camera);
      for (const e of fe) { const C = fleet.find(c => c.model === e.C); if (!C) continue;
        if (e.type === 'launch') ui.toast(`The <b>${esc(C.name)}</b> is launching ${e.n} fighters.`, '', 5000);
        else if (e.type === 'salvo' && !raid?.saidSalvo) { raid && (raid.saidSalvo = true); ui.toast(`The <b>${esc(C.name)}</b> opens its missile cells.`, 'bad', 5000); }
        else if (e.type === 'sortie') ui.toast(`The <b>${esc(C.name)}</b> leaves station on a bombing run.`, '', 6000);
        else if (e.type === 'home') ui.toast(`The <b>${esc(C.name)}</b> is back on station.`, '', 4000); } }
    if (myCraft && !myCraft.alive && flight) { const low = sortie && flight.altitude() < 120; if (low) dieFlow('shot down too low to get out', 'overkill'); else { eject(); if (sortie) sortieEnd('ejected'); } }
    if (sortie?.me) skyTick(dt);
    sched.tick(dt, t, homeCtx);
    if (!inSpace && !cloudW) { const v = flight ? flight.vel : ride?.vel || [0, 0, 0]; terrain.update(ctrl.pos[0], ctrl.pos[2], 5, flight ? ctrl.pos[1] - roughY(ctrl.pos[0], ctrl.pos[2]) : 0, v[0] || 0, v[2] || 0); }
    if (!inSpace) cityView.update(ctrl.pos, 1 - (sky.state.day ?? 1));
    homeTown.town.group.visible = Math.hypot(ctrl.pos[0] - homeS.cx, ctrl.pos[2] - homeS.cz) < 7000;   // (the town is a speck from the city)
    {
      const me=flight?null:ride?ride.pos:ctrl.pos, blocks=me?[me]:[];
      for(const D of wrecks.list.values())if(!D.ride && (D.hits.length || D.burnt) &&
        Math.abs(D.pos[0]-ctrl.pos[0])<300 && Math.abs(D.pos[2]-ctrl.pos[2])<300)blocks.push(D.pos);
      const drivers=[];
      for(const v of traffic){
        if(v.parked || trafficGone.has(v.id))continue;
        const [x,,z]=v.pos;
        const close=(x-ctrl.pos[0])**2+(z-ctrl.pos[2])**2<=320**2;
        if(!close && !closures.near(x,z,180))continue;
        const r=close && town.group.visible && townRedAhead(s,x,z,Math.sin(v.facing),Math.cos(v.facing),t);
        drivers.push(r?{...v,stop:Math.max(0,r.d)}:v);
      }
      cityTraffic.update(t,dt,ctrl.pos,1-(sky.state.day??1),toRender,blocks,drivers);
    }
    showCityLights();
    roadLimit = ride && !atHelm() ? (roadRules ||= new RoadRules({ planet, store, signalAt, say: h => ui.toast(h, 'bad', 5000) })).step(dt, clock.now(), ride, town.group.visible ? s : null, cityView.city, mayhem) : null;
    if (!cityRooms) { cityRooms = new CityInteriors(planet, homeS, cityView.city, world, cityView, propLib); root.add(cityRooms.group);
      mayhem = new Mayhem({ world, store, planet, city: cityView.city, view: cityTraffic }); mayhem.onAlarm = (A, n) => { if (n && A.kind !== 'trespassing') ui.toast(`<i>“${SHOUTS[Math.floor(A.t * 7) % SHOUTS.length]}”</i>`, 'bad', 2600); }; mayhem.peopleNear = (t, x, z, r, max) => { const here = world.locate(...ctrl.pos)?.b?.item; return peopleNear(t, x, z, r, max).filter(w => !w.indoors || w.indoors === here); };   // (whoever's indoors sees only what happens indoors, with them)
      cityView.isBroken = (B, idx) => mayhem.brokenProp(B, idx); }
    if (!paused) stepMayhem(dt);
    // walking onto a guarded place: nobody asked you in
    if (!paused && mayhem && !flight) { let g = null; sitesNear(planet, ctrl.pos[0], ctrl.pos[2], 100, S => { if (S.guarded && Math.hypot(S.x - ctrl.pos[0], S.z - ctrl.pos[2]) < 58) g = S; }); if (g && clock.now() > (trespassAt ?? 0)) { const first = trespassAt === null; trespassAt = clock.now() + 25; const seen = mayhem.crime(clock.now(), 'trespassing', 0.9, ctrl.pos); if (first || seen) ui.toast(`You're inside <b>${esc(g.label)}</b> with no business being here${seen ? ', and they\'ve seen you' : ''}.`, 'bad', 6000); } }
    if (!goods && propLib) { goods = new Goods(propLib, planet, s, store, world); goods.gone = b => fallen(bState(b)); goods.lost = (b, pr) => { const h = bHoles(b); return !!h && (h.flat || h.fracture?.lostProp(pr) || h.gone.some(i => { const N = h.S.nodes[i]; return N.solid && pr.x1 > N.box[0] - 0.7 && pr.x0 < N.box[3] + 0.7 && pr.z1 > N.box[2] - 0.7 && pr.z0 < N.box[5] + 0.7; })); }; root.add(goods.group); } goods?.update(clock.now(), ctrl.pos);
    if (!inSpace) cityRooms.update(ctrl.pos);
    vesperStreets?.update(flight ? flight.pos : ctrl.pos, dt, solarHour(planet, clock.now()));
    if (!siteRooms && propLib) { siteRooms = new SiteInteriors(planet, homeS, world, outposts, propLib, store, k => cityView.kit(k)); root.add(siteRooms.group); } if (!inSpace) siteRooms?.update(ctrl.pos, clock.now()); setWindowGlow(1 - (sky.state.day ?? 1));
    { const agl = flight || ctrl.where?.b?.plan?.work ? ctrl.pos[1] - roughY(ctrl.pos[0], ctrl.pos[2]) : 0, v = flight ? flight.vel : ride?.vel, spd = v ? Math.hypot(v[0] || 0, v[2] || 0) : 0;
      aloft = agl > 300; sea.rough = agl > 1500;
      towns.speed = spd;
      if (!inSpace) flora.update(ctrl.pos[0], ctrl.pos[2], agl, spd);
      habitat?.update(ctrl.pos[0],ctrl.pos[2],dt,t,!inSpace && agl<95 && spd<58,survey.ahead);
      const season=terrain.material.userData.season;
      if(season && habitat?.cycle) {
        const {warmth,soak,years}=habitat.cycle;
        season.set(.001+warmth,soak,Math.max(0,Math.min(1,years/25)));
      }
      if (!inSpace) rocks.update(ctrl.pos[0], ctrl.pos[2], agl, spd); }
    if (!fauna) fauna = window.__fauna = new FaunaSim(planet, { resolve: (x, z, y, r) => world.resolve(x, z, y + 0.1, r, 1.4, true), isDead: id => { const v = store.getDelta('fauna:' + id); return v && v.until > clock.now(); }, markDead: (id, secs) => store.patchDelta('fauna:' + id, { until: clock.now() + secs }), onStruck: A => { hurtPlayer?.(14 + A.sp.size * 6); ctrl.knock(Math.sin(A.facing) * 7, Math.cos(A.facing) * 7, 3.5, 0.7); } });
    if (ride && !atHelm() && ride.speed > 5) fauna.struck(ride.pos[0], ride.pos[2], ride.speed);
    runOver(t);
    if (!inSpace) { fauna.update(dt, ctrl.pos[0], ctrl.pos[2], ctrl.pos[1], t); faunaView.update(dt, fauna, ctrl.pos[0], ctrl.pos[2]); }
    if (!inSpace) { { const v = flight ? flight.vel : ride?.vel; outposts.update(ctrl.pos[0], ctrl.pos[2], flight ? ctrl.pos[1] - roughY(ctrl.pos[0], ctrl.pos[2]) : 0, v ? Math.hypot(v[0] || 0, v[2] || 0) : 0); } rivers.update(ctrl.pos[0], ctrl.pos[2], dt); harbour?.update(ctrl.pos[0], ctrl.pos[2], clock.now(), dt); }
    if (!flight || flight.altitude() < 60) grass.update(ctrl.pos[0], ctrl.pos[2], dt, weatherAt(planet, t, ctrl.pos).wind, cam.yaw + (cam.cur != null && cam.cur < 1 ? 0 : 0)); grass.group.visible = (!flight || flight.altitude() < 60) && !params.has('nograss');
    const camW = [camera.position.x + origin[0], camera.position.y + origin[1], camera.position.z + origin[2]];
    const wx = params.has('weather') ? { ...weatherAt(planet, t, ctrl.pos), ...JSON.parse(params.get('weather')) } : weatherAt(planet, t, ctrl.pos);
    const skyState = sky.update(t, new THREE.Vector3(rp[0], rp[1], rp[2]), camera.position, inSpace?null:wx, ctrl.pos[1] - altRef);
    if(inSpace){
      sky.ambient.intensity=quays?.deck?.82:.61;
      if(quays?.deck)sky.sun.intensity*=.28;
    }
    try { helmLamp(dt, 1 - skyState.day); } catch (e) { console.warn('helmet lamp', e); }
    if (cloudW && !flight && ctrl.pos[1] < cloudOf(planet).deck + 40) {      // fell off a deck, down into the clouds: you come round back on your town's deck, hurt
      const n = homeS.nodes[0], [fx, fz] = homeS.toWorld(n.u + 3, n.v + 3); ctrl.pos = [fx, homeS.h + 0.3, fz]; ctrl.vel = [0, 0, 0]; ride = null; ctrl.mode = 'walk';
      player.hp = Math.max(10, (player.hp ?? 100) - 45); store.touchPlayer(); ui.toast('You fell into the clouds. Someone fished you out with a skimmer: you wake back in town, bruised.', 'bad', 9000);
    }
    gangTick(dt);
    // what the fleet's or the front's blasts hit burns for a while, then smoulders (scorch/… deltas, main.js groundBlast)
    if ((scorchTick -= dt) <= 0) { scorchTick = 0.25; const t = clock.now();
      for (const b of s.buildings || []) { const D = store.getDelta('scorch/' + b.key); if (!D) continue; const age = t - D.t; if (age > planet.dayLength) continue;
        const [x, z] = s.toWorld(b.O[0] + b.ex[0] * b.w / 2 + b.ez[0] * b.d / 2, b.O[1] + b.ex[1] * b.w / 2 + b.ez[1] * b.d / 2), top = s.h + (b.floors || 2) * 3.2, hot = age < planet.dayLength / 12;
        if (Math.hypot(x - ctrl.pos[0], z - ctrl.pos[2]) > 1500) continue;
        if (hot) { fx.flame([x, top, z], 3); fx.burnLight?.([x, top, z], 2.5, 1); } fx.smoke([x, top + 1, z], hot ? 6 : 3, weatherAt(planet, t, ctrl.pos).wind, hot ? 0.05 : 0.14, hot ? 0.55 : 0.3); } }
    if (skyIsles) skyIsles.update(ctrl.pos[0], ctrl.pos[1], ctrl.pos[2], dt, skyState.dir, origin, THREE.MathUtils.smoothstep(skyState.dir.y, -0.12, 0.08));
    { const alt = ctrl.pos[1] - altRef; terrainFar.value.set(8000, 15700, alt > 2500 ? alt : 0); { const fadeOn = alt > 2500, tm = terrain.material; if (tm.transparent !== fadeOn) { tm.transparent = fadeOn; tm.needsUpdate = true; root.traverse(o => { if (o.userData.land) o.renderOrder = fadeOn ? -1 : 6; }); } } inSpace = alt > 45000; root.visible = !inSpace; sea.visible = alt < 7000 && !cloudW;
      globeView.update(dt, ctrl.pos[0], ctrl.pos[2], rp[0], rp[2], alt, skyState.dir, camera, origin[1]);
      const far = alt > 2500 ? Math.max(60000, globeOf(planet).R * 2.4 + alt * 3) : 60000; if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); } sky.stars.scale.setScalar(far > 60000 ? far * 0.92 / 40000 : 1); }
    let underRock = false;
    if (planet.frontier && !inSpace && !cloudW && ctrl.pos[1]-altRef<600) {
      const [x,y,z] = ctrl.pos;
      sitesNear(planet,x,z,0,site=>{
        if (site.kind !== 'gallery') return;
        const rock = stoneAt(site,x,z);
        if (rock && y<rock.ceiling) {
          underRock = true;
          const depth = THREE.MathUtils.smoothstep(90-Math.abs(rock.u),0,31);
          sky.ambient.intensity *= 1-.5*depth;
        }
      });
    }
    const sheltered=underRock || !!world.locate(...ctrl.pos)?.room && !(flight && !cockpitView);
    weatherView.update(dt, wx, skyState, camera, origin, sheltered || inSpace);
    if (ctrl.pos[1]-altRef>=22000) weatherView.clouds.visible=false;   // under a roof: no rain
    if(moorings){
      moorings.update(ctrl.pos,harbour.near);
      moorings.moveFreight(t,ctrl.pos);
      workingWater.update(moorings,ctrl.pos,t,sea.wave);
      boatView.update(moorings,atHelm()?ride:null,inside,sea,paused?0:dt,ctrl.pos);
    }
    sea.update(dt, camera, origin, wx.wind); terrainTime.value += dt; terrainWind.value.set(wx.wind[0], wx.wind[1]);
    prints.update(dt, ctrl, wx.wind, !ride && !flight && !dying && proneK < 0.5 ? avatar : null, footImpact);
    if (player.waypoint) {
      const wp = player.waypoint, d = Math.hypot(wp.x - ctrl.pos[0], wp.z - ctrl.pos[2]);
      if (d < 6) { ui.toast(`You've arrived: ${esc(wp.label)}.`); player.waypoint = null; store.touchPlayer(); beam.visible = false; }
      else { const r = toRender(wp.x, wp.y, wp.z); beam.position.set(r[0], r[1], r[2]); beam.visible = true; }
    } else beam.visible = false;
    // interior lighting follows the room you are in
    const loc = world.locate(...ctrl.pos);
    roomLight.color.copy(roomLightColour);
    if(quays?.deck) {
      roomLight.position.copy(camera.position);roomLight.position.y+=1.32;
      roomLight.intensity=quays.deck.p.id==='veil'?14:21;
      roomLight.color.set(quays.deck.p.id==='veil'?0xff9675:quays.deck.p.id==='ward'?0xcce3ff:0xffefd5);
    } else if (loc?.room) {
      const r = loc.room.rect, c = b2w(loc.b, (r[0] + r[2]) / 2, (loc.k + 1) * loc.plan.H - 0.5, (r[1] + r[3]) / 2);
      const lp = toRender(...c); roomLight.position.set(lp[0], lp[1], lp[2]);
      roomLight.intensity = lightOn(store, loc.b.key, loc.k, loc.room.i) ? 6 + 10 * (1 - (sky.state.day ?? 1)) : 0;
    } else roomLight.intensity = 0;
    if (!flight && !ride && ringHere()) { const up = _rp.set(0, 1, 0).transformDirection(ringBend); roomLight.position.copy(avatar.object.position).addScaledVector(up, 3.2); roomLight.intensity = 3 + 16 * (1 - (sky.state.day ?? 1)); }     // (in a ring, the street lamps and the windows light you)
    if (!paused) {
      const di = nearestDoor(), lad = nearLadder();
      const ua = forceHold === 0 && ctrl.mode === 'walk' && !lad ? usableAhead() : null;
      const desk = deckDesk();
      const shopPrompt=shop.update(!ride&&!flight&&ctrl.mode==='walk'?world.locate(...ctrl.pos):null,clock.now(),cam,ctrl.pos,ua);
      if(goods)goods.group.visible=!shop.displaying;
      const nv = !ride && !ua && hotwire === 0 ? nearVehicle() : null;
      const rpn = !ride && !flight && !ua ? nearRamp() : null;
      const berth=alongside();
      const stop=metroEntrance();
      if(airlift.player){
        const f=airlift.player;
        ui.showPrompt(f.seats[0].rope?'Fast rope · '+Math.ceil(ctrl.pos[1]-f.site.floors[0])+' m':f.ramp>.92?'Ramp open · Follow the squad':'Dropship · Approaching landing zone');
      }else if(pilot?.phase==='walk'){
        const d=boardRange(pilot,ctrl.pos);
        ui.showPrompt(d<=3.2?'<kbd>E</kbd> Board '+esc(pilot.model):'<b>Bastion</b> · Centre bay · '+esc(pilot.model)+' · '+Math.ceil(d)+' m　<kbd>W</kbd> Walk');
      }else if(pilot?.phase==='seated')ui.showPrompt('<kbd>Space</kbd> Launch fighter　<kbd>V</kbd> Change view');
      else if(pilot?.phase==='launch')ui.showPrompt('Catapult engaged · Hold course');
      else if(railTrip){
        const {line,from,go,arrive}=railTrip;
        const wait=railStep.state==='Waiting';
        const info=wait?' · '+Math.ceil(go-t)+' s　<kbd>Space</kbd> Skip wait':railStep.state==='Aboard'?' · '+Math.max(0,Math.ceil(arrive-t))+' s':'';
        ui.showPrompt('<b>'+line.code+'　'+esc(line.stops[1-from].name)+'</b>　'+railStep.state+info);
      }else if(stop)ui.showPrompt('<kbd>E</kbd> Take metro '+stop.line.code+' to '+esc(stop.line.stops[1-stop.from].name));
      else if(atHelm())ui.showPrompt(marinePrompt());
      else if(berth)ui.showPrompt('<kbd>E</kbd> Board '+BOATS[berth.type].name);
      else if(desk)ui.showPrompt('<kbd>E</kbd> '+esc(desk.action.label));
      else if(shopPrompt)ui.showPrompt(shopPrompt);
      else if(coastAccess()&&(ctrl.swimming||ctrl.pos[1]<moorings.water(ctrl.pos[0],ctrl.pos[2]).y+.6)&&!nv&&!ua&&!rpn)
        ui.showPrompt('<kbd>B</kbd> Launch Tern 8　<kbd>Shift + B</kbd> Launch Cormorant 12');
      else if (orbitalBusy())ui.showPrompt(orbitalPrompt());
      else if (flight) {
        const why = flight.onGround ? flight.landingProblem() : null, f = flight;
        ui.showPrompt(`<span class="fltape${cockpitView?' cockpit':''}"><b>${Math.round(f.airspeed * 3.6)}</b> km/h · <b>${f.altitude() > 20000 ? `${Math.round(f.altitude() / 1000).toLocaleString()}</b> km` : `${Math.round(f.altitude())}</b> m`} · ${f.vel[1] >= 0 ? '↑' : '↓'}${Math.abs(f.vel[1]).toFixed(1)} m/s · thr <b>${f.throttle < -0.01 ? 'REV ' + Math.round(-f.throttle * 100) : Math.round(f.throttle * 100)}%</b>${f.hover > 0.05 ? ` · lift ${Math.round(f.hover * 100)}%` : ''} · α ${(f.aoa * 57.3).toFixed(0)}° · ${f.gload.toFixed(1)} g${f.assist ? '' : ' · <b class="late">ASSIST OFF</b>'}${myCraft ? ` · hull <b class="${myCraft.hp / myCraft.maxHp < 0.35 ? 'late' : ''}">${Math.max(0, Math.round(myCraft.hp / myCraft.maxHp * 100))}%</b>${myCraft.guns ? ` · msl ${myCraft.missiles} · flares ${myCraft.flares}` : ''}` : ''}${war.missiles.some(m => m.target === myCraft) ? ' · <b class="late">MISSILE</b>' : ''}${f.stalled ? ' · <b class="late">STALL</b>' : Math.abs(f.aoa) > 0.22 && !f.onGround && f.airspeed > f.vs * 0.45 ? ' · <b class="warnc">stall warning</b>' : ''}</span>
          ${!store.deployment && !flight.issued && network ? nearbyPort()?' · <kbd>E</kbd> Dock '+esc(nearbyPort().name):' · <kbd>O</kbd> Local orbit':''}<small>${f.onGround && why ? `can't land: ${why}` : ''}${docking ? ` · docking with the ${esc(docking.C.name)}` : (() => { const q = !f.onGround && dockTarget(); return q ? ` · <kbd>E</kbd> dock with the ${esc(q.C.name)}` : ''; })()}</small>`);
      }
      else if (rampHold > 0) {}
      else if (rpn) ui.showPrompt(shipIsYours(rpn.sh, player) ? `<kbd>E</kbd> ${rpn.down ? 'Raise' : 'Lower'} the ramp — the ${esc(rpn.sh.name)}` : rpn.down ? `The ${esc(rpn.sh.name)} · ${esc(rpn.sh.ownerName)}${rpn.sh.forSale ? ` · for sale, ${PRICES[rpn.sh.model]} cr` : ''}` : `The ${esc(rpn.sh.name)} · ramp locked · hold <kbd>F</kbd> force`);
      else if (ride) { const k = Math.round(Math.abs(ride.speed) * 3.6), L = roadLimit; ui.showPrompt(`<b class="road-speed"${L && k > L + 8 ? ' style="color:#ff7a66"' : ''}>${k} km/h</b>${L ? ` <span style="display:inline-block;margin-left:8px;min-width:22px;padding:1px 5px;border:2px solid #e0453a;border-radius:12px;background:#fff;color:#111;font-weight:700;text-align:center">${L}</span>` : ''}`); }
      else if (hotwire > 0) {}
      else if (onLine() && !tankV && armor.list.some(V => !V.dead && V.side === 'ours' && V.crew === 'ai' && armor.inHull(V, ctrl.pos[0], ctrl.pos[2], 2.2))) { const V = armor.list.find(V => !V.dead && V.side === 'ours' && V.crew === 'ai' && armor.inHull(V, ctrl.pos[0], ctrl.pos[2], 2.2)); ui.showPrompt(`The ${V.T.name} · climb in`); }
      else if (tankV) ui.showPrompt(null);
      else if (nv && (di < 0 || Math.hypot(nv.pos[0] - ctrl.pos[0], nv.pos[2] - ctrl.pos[2]) < doorDist)) ui.showPrompt(isYours(nv, player) ? `<kbd>E</kbd> ${typeOf(nv).kind === 'bike' ? 'Ride' : 'Drive'} your ${typeOf(nv).name.toLowerCase()}` : nv.forSale ? `<kbd>E</kbd> ${typeOf(nv).name} for sale — ${typeOf(nv).price} cr` : `${esc(nv.ownerName)}'s ${typeOf(nv).name.toLowerCase()} · hold <kbd>F</kbd> hotwire`);
      else if (ctrl.mode === 'seat') ui.showPrompt(null);
      else if (ua && (di < 0 || ua.d < doorDist) && !(() => { const w = personAhead(); return w && Math.hypot(w.pos[0] - ctrl.pos[0], w.pos[2] - ctrl.pos[2]) - 0.6 < ua.d + 0.8; })()) {
        const st = statusOf(ua.b, ua.u, t), own = ownership(ua.b, ua.u.room, player);
        ui.showPrompt(`<kbd>E</kbd> ${labelOf(ua.u)} <small>— ${ua.u.verbs.map(v => VERB[v].toLowerCase()).join(' · ')}${st ? ` · <b>${st}</b>` : ''}${ua.u.box && !own.yours && !own.communal && !ua.u.box.shop ? ` · ${esc(own.owner)}'s` : ''}</small>`);
      }
      else if (ctrl.mode === 'wall') { const w = ctrl.wall; ui.showPrompt(player.fatigue > 0.92 ? 'Your grip is going' : w.blocked ? `<small>${w.blocked}</small>` : null); }
      else if (ctrl.mode === 'ladder') ui.showPrompt(player.fatigue > 0.92 ? 'You\'re exhausted' : null);
      else if (lad && forceHold === 0) ui.showPrompt(`<kbd>E</kbd> ${ctrl.pos[1] > lad.foot[1] + 1.5 ? 'Climb down the ladder' : 'Climb the fire ladder'}`);
      else if (di >= 0 && forceHold === 0) {
        const { b, door } = town.doors[di], st = doorState(store, planet, b, door, t);
        const res = canOpen(store, planet, player, b, door, t);
        const what = door.kind === 'interior' ? 'door' : door.kind === 'core' ? (door.access === 'unit' ? `apartment ${door.unit}` : 'door') : `${b.owner} · ${address(s, b)}`;
        ui.showPrompt(st.held ? `Holding cell — locked until your release${player.custody ? ' at ' + formatHour(solarHour(planet, player.custody.until)) : ''}` : st.open ? `<kbd>E</kbd> Close ${what}` : st.broken ? `<kbd>E</kbd> Open ${what} <small>(lock broken)</small>`
          : res.ok || (door.kind !== 'interior' && insideBuilding(b)) ? `<kbd>E</kbd> Open ${what}${res.key ? ' <small>(your key)</small>' : ''}` : `${res.why} · <kbd>E</kbd> try · hold <kbd>F</kbd> force`);
      } else if (forceHold === 0 && mayhem && (cityTake = carToTake(t))) { const c = cityTake, d = driverOf(cityTraffic.fleet, c.car), T = typeOf(c.car); ui.showPrompt(c.on ? `On <b>${esc(d.name)}</b>'s ${T.name.toLowerCase()} <small>· ${esc(purposeOf(cityTraffic.fleet, c.car, t))}</small> · <kbd>E</kbd> force your way in · <kbd>Space</kbd> jump` : c.parked ? `<kbd>E</kbd> Steal ${esc(d.name)}'s ${T.name.toLowerCase()}` : `<kbd>E</kbd> Drag <b>${esc(d.name)}</b> out of the ${T.name.toLowerCase()} <small>· ${esc(purposeOf(cityTraffic.fleet, c.car, t))}</small>`); }
      else if (forceHold === 0 && (cityLift = liftNear())) ui.showPrompt(`<kbd>E</kbd> Lift — ${esc(cityLift.L.b.label)} <small>· ${cityLift.L.stops.filter(q => q !== cityLift.st).map(q => q.label.split(' —')[0].toLowerCase()).filter((q, i, a) => a.indexOf(q) === i).join(' · ')}</small>`);
      else if (forceHold === 0) {
        // the person in front of you
        let best = null, bd = 2.6;
        for (const a of agents) {
          const dx = a.pos[0] - ctrl.pos[0], dz = a.pos[2] - ctrl.pos[2], d = Math.hypot(dx, dz);
          if (d < bd && Math.abs(a.pos[1] - ctrl.pos[1]) < 1.5 && (dx * Math.sin(ctrl.facing) + dz * Math.cos(ctrl.facing)) / (d || 1) > 0.2) { bd = d; best = a; }
        }
        if (best) {
          const rel = relation(best.id), p = best.person, met = known(store, p.id) || rel, badge=streetBadge(p);
          ui.showPrompt(`<kbd>E</kbd> Talk · <b>${esc(met ? p.name : nameFor(p))}</b>${rel ? ` — ${rel}` : ''} · ${p.age}${met ? ' · ' + occupation(pop, p) : ''} <small>· ${badge?esc(badge.group)+' · ':''}${best.activity}</small>`);
        } else { const w = villagerAhead(t); ui.showPrompt(w ? `<kbd>E</kbd> Talk · <b>${villagerChats.has(w.id) ? esc(w.villager.name) : 'a stranger'}</b> · ${w.villager.age} <small>· ${esc(w.doing)}</small>` : null); }
      }
    }
    ui.quiet = !flight && (t - lastShotAt < 12 || performance.now() / 1000 - lastAttack < 8 || !!mayhem?.officers.length || !!(pursuit && pursuit.state !== 'return'));
    const cp = cityPlace(cityView.city, ctrl.pos[0], ctrl.pos[2]);
    ui.updateHud({ planet, handling: !stow && avatar.handling?.(), flying:flight?.ship.model, mission:store.deployment && flight ? recent?.name : null, s: (d => d > s.R + 3000 ? { ...s, name: `${Math.round(d / 1000).toLocaleString()} km from ${s.name}` } : s)(surfaceDistance(globeOf(planet), s.cx, s.cz, ctrl.pos[0], ctrl.pos[2])), player, t, located: loc, atWork, cell: holdingCell(planet, s, polity), weather: wx, pos: ctrl.pos, cityAt: cp && { label: cp.label, city: cityView.city.name } });
    survey?.update(ctrl.pos,t,fauna,!inSpace && !flight && !orbitalBusy());
    if(orbitalBusy()){
      ui.hud.querySelector('.place').textContent=(quays.deck?.p||passage.port).name;
      ui.hud.querySelector('.where .sub').textContent=planet.name+' · '+(passage?'In transit':quays.deck.p.type);
    }
    frames++;
    if (now - fpsT > 1000) {
      fps = frames; frames = 0; fpsT = now;
      const info = renderer.info.render;
      ui.debug(`${fps} fps · ${info.calls} calls · ${(info.triangles / 1e3).toFixed(0)}k tris · tiles ${terrain.count} (+${terrain.pending}) · pos ${camW.map(v => v.toFixed(0)).join(',')} · ${s.name} · seed ${seedHex(planet.universeSeed)} · yaw ${(cam.yaw*180/Math.PI).toFixed(1)}° · pitch ${(cam.pitch*180/Math.PI).toFixed(1)}°`);
    }
    if (performance.now() - lastSave > 10000) { lastSave = performance.now(); save(); }
    waterTick -= dt; if (waterTick <= 0) { waterTick = 1.5; const [wx0, , wz0] = ctrl.pos; let nearW = ctrl.pos[1] < planet.seaLevel + 90; for (const r of [150, 450, 900]) for (let k = 0; k < 8 && !nearW; k++) { const a = k * 0.785; if ((flight ? rawHeight : surfaceHeight)(planet, wx0 + Math.cos(a) * r, wz0 + Math.sin(a) * r) < planet.seaLevel + 1) nearW = true; } sea.waterNear = nearW; }
    // a fight on foot, as you see and hear it (ui/combathud.js, render/sound.js)
    { const line = fighting(), armed = heldRanged() && !flight && !ride && ctrl.mode === 'walk'; sound.listen(ctrl.pos, cam.yaw);
      if (sound.ctx) worldAudio.update(dt,{
        ctrl,wx,day:skyState.day,town:s,room:sheltered,cabin:inside || !!flight && cockpitView,
        deck:!!quays?.deck || !flight && (!!ringHere() || ctrl.where?.b?.type==='ship'),space:inSpace,
        rail:railStep?.state==='Aboard' && !!railTrip,aboard:ride||flight||tankV||railTrip,
        paused:paused||!!docking||!!ftl,walking:!flight&&!ride&&!dying&&!tankV&&!railTrip,
        impact:footImpact,agents,crowd,watercraft:ride?.T.kind==='boat',
        feet:avatar.object.visible?avatar.rig?.toe:null,origin,ships:shipList,
        traffic:{road:traffic,city:cityTraffic,gone:trafficGone,ownShip:flight?.ship?.id}
      });
      if (sound.ctx && !motor && (ride || flight || tankV || airlift.player)) motor=new Motor(sound.ctx,sound.out);
      if(motor){
        const drop=airlift.player;
        const state=drop?{ship:true,inside:drop.ramp<.6,size:.85,scrub:0,
          speed:drop.thrust,wind:.2+.25*drop.ramp,load:.36+drop.thrust*.54}:motorState(ride,flight,flight ? cockpitView : inside,tankV);
        motor.update(paused || docking || ftl || quays?.deck ? null : state,sound.time);
      }
      const barks = [], aboardB = line && aboardDread() ? strikeView.board.barks : null; if (line && (infantry.F || aboardB)) for (const b of aboardB || infantry.barks) { const M = b.M; if (Math.hypot(M.pos[0] - ctrl.pos[0], M.pos[2] - ctrl.pos[2]) > 70) continue; const v = new THREE.Vector3(...toRender(M.pos[0], M.pos[1] + 2.1, M.pos[2])).project(camera); if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue; barks.push({ x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, text: b.text, side: M.side, life: 2.2 - b.t }); }
      const W = WEAPONS[player.weapon];
      const sc = scoped(); let pip = null;
      if (tankV) { const b = armor.pivot(tankV), g = armor.gunDir(tankV), ap = tankV.aimPt, dd = ap ? Math.max(20, Math.hypot(ap[0] - b[0], ap[1] - b[1], ap[2] - b[2])) : 300, v = new THREE.Vector3(...toRender(b[0] + g[0] * dd, b[1] + g[1] * dd, b[2] + g[2] * dd)).project(camera); if (v.z < 1) pip = { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
      chud.draw({ on: !paused && (line || armed || !!tankV), armed: (armed || !!tankV) && (document.pointerLockElement === renderer.domElement || params.has('auto')), spread: sc ? (W?.spread || 0.02) * 0.08 + bloom * 0.45 : (W?.spread || 0.02) * (1 - 0.65 * aimK) * (ctrl.speed > 2.5 ? 1.6 : 1) + bloom, fov: camera.fov * Math.PI / 180, aiming: aimK > 0.5, hp: player.hp, shield: line ? shield : 0, shieldMax: line ? SHIELD : 0, nades: line && !tankV ? nades : 0, rockets: line && !tankV ? rockets : 0, obj: line ? infantry.obj : null, barks,
        scope: aimK > 0.25 && (armed || tankV) ? { k: Math.max(0, Math.min(1, (aimK - 0.25) / 0.6)), tank: !!tankV, zoom: zoomNow(), breath, holding, gasp: gasp > 0,
          distance: sc && !tankV && W?.rangefinder ? measure(W) : null,
          effect: tankV ? null : W?.effect, charge: fireControl.charge, burst: fireControl.count } : null,
        tank: tankV ? { hp: tankV.hp, maxHp: tankV.maxHp, reload: Math.max(0, Math.min(1, 1 - tankV.reload / tankV.T.reload)), pip, speed: tankV.speed, name: tankV.T.name } : null }, dt); }
    if (cameraImpulse > 0.001 && !paused && !shot) {
      camera.translateZ(0.071 * cameraImpulse);
      camera.translateY(0.026 * cameraImpulse);
      cameraImpulse *= Math.exp(-dt * 18);
    }
    if (fx.shake > 0.01) { const k = fx.shake * fx.shake * 0.28, T = performance.now() * 0.05; camera.position.x += Math.sin(T * 1.13) * k; camera.position.y += Math.sin(T * 1.71 + 1) * k; camera.position.z += Math.sin(T * 0.93 + 2) * k; }
    const deck = !flight && ctrl.where?.b?.plan?.work && fleet.find(q=>!q.off && q.ship.id===ctrl.where.b.key);
    const enclosed = deck && enclosedDeck(camera,deck.decks,ctrl.where.b.plan.layout);
    if (!enclosed && !params.has('norefl') && !cloudW) sea.renderReflection(renderer, scene, camera, [ringView.group, fx.group, grass.group, weatherView.rain, crowd.group, infantryView.group, vehView.group, rocks.group, faunaView.group, prints.group, flora.group].filter(Boolean));
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = shadowTick++ % (battleSeen && resolution<1 ? 3 : 2) === 0 || !!ride || !!flight || ctrl.speed > 4.5 || !!ringHere();     // (in a ring everything's turning: a map a frame stale shakes everyone in it)     // (every other frame only while nothing near you is moving fast: at speed a stale map shakes the car's own shadows)
    // If this machine can't keep up, draw fewer pixels rather than drop frames; go back up when it can
    { const nowR = performance.now(); rezN++; if (!rezT) rezT = nowR; if (nowR - rezT > 1200) { const fps = rezN * 1000 / (nowR - rezT); rezT = nowR; rezN = 0; const top = pixelLimit(), floor = Math.min(top, params.has('auto') ? 1 : Math.max(0.75, top * 0.5));
      // (a quick step down when it's slow, a slow one back up when there's room; a level that proved too much isn't tried again for a minute, so it doesn't hunt)
      if ((document.hasFocus?.() !== false || params.has('auto')) && !paused) { let want = resolution; if (fps > 58) { if (++rezUp >= 4) { rezUp = 0; if (resolution + 0.1 < rezCap || nowR > rezCapT) want = resolution + 0.1; } } else rezUp = 0;
        if (fps < 30) want = resolution * 0.8; else if (fps < 47) want = resolution - 0.1;
        else if (fps < 54 && resolution > 1) want = Math.max(1, resolution - 0.1);
        if (want < resolution) { rezCap = resolution; rezCapT = nowR + 60000; }
        want = Math.max(floor, Math.min(top, want)); if (Math.abs(want - resolution) > 0.01) { resolution = want; renderer.setPixelRatio(resolution); } } } }
    if (ftl && !ftl.over) {      // in FTL: the tunnel, not the world; coming out, the world goes on being built behind it until it's there to be seen
      if (paused && !cloudW && !inSpace) terrain.update(ctrl.pos[0], ctrl.pos[2], 8, flight ? ctrl.pos[1] - roughY(ctrl.pos[0], ctrl.pos[2]) : 0, 0, 0);
      ftl.render(dt);
      if (ftlOut && ((ftlOut.t += dt) > 1.2 && terrain.pending < 3 && (globeView.finished || globeView.sharp.filter(Boolean).length >= 6 || ftlOut.t > 12) || ftlOut.t > 30)) {
        renderer.compile(scene, camera); ftlPic?.remove(); ftlPic = null; ftl.leave(); ftlOut.out = 0; window.__ftlOut = performance.now(); globeView.rush = -1; paused = false; ui.hush = false; }
    } else { fogCull(); cullFix(); if ((lightTick++ & 255) === 0) lightPool.adopt(); lightPool.update(camera);
      const exterior = inSpace || ringHere() ? 0 : 1;
      lightStreet(town,camera,sky.state.day ?? 1,exterior);
      if(!params.has('noprobe')){
        let place=null;
        if(!inside && !flight && !tankV && !inSpace){
          if(ride)place=probePos.set(...toRender(...ride.pos)).addScaledVector(camera.up,ride.T.H*.72);
          else if(vehView.close || cityTraffic.vehicles.close)place=camera.position;
        }
        roadReflections.update(renderer,scene,place,[boatView?.group,vehView.group,cityTraffic.group,avatar.object,weatherView.rain,fx.group,grass.group],dt);
      }
      const ownWreck=inside && ride && wreckView.items.get(ride.v.id)?.obj;
      if(ownWreck)ownWreck.visible=false;
      if (enclosed) {
        renderInside(()=>finish.render(scene,camera,sky.state.day ?? 1,0),root,
          [cityView.group,cityTraffic.group,cityTraffic.points,ringView.group,ringHouses.group,vesperStreets?.group,
           ...fleet.map(q=>q.mesh),town.group,rocks.group,flora.group,grass.group,sea,vehView.group,faunaView.group,
           outposts.group,tenderLoads.group,rivers.group],sky);
      } else finish.render(scene,camera,sky.state.day ?? 1,exterior);
      if(ownWreck)ownWreck.visible=true;
      if (deploying) insertionDrawn();
      // out of it: the streaks slow and shorten to points among the stars, and then the world's there in front of you, all at once
      if (ftl) { const O = ftlOut; O.out += dt; ftl.render(dt);
        if (O.out > 0.75 && !O.thud) { O.thud = true; fx.shake = Math.max(fx.shake, 0.9); try { sound.boom(ctrl.pos, 400); } catch { } }
        globeView.rush = O.thud ? Math.min(1, (O.out - 0.75) / 0.22) : -1;
        if (O.out > 1.7) { ftl.dispose(); window.__ftlDone = performance.now(); ftl = null; globeView.rush = null; if (O.say) ui.toast(O.say, '', 10000); ftlOut = null; } }
      if (flight && !orbitalBusy() && !docking && !paused && !ftl) hud.draw(flight, myCraft, war, camera, toRender, aimDir, dt); else hud.hide(); }
  }
  ftlPumpOff = true; requestAnimationFrame(safeFrame);
  window.ORBIS = { get roadTraffic(){return lastTraffic;}, airlift, get pilot(){return pilot;},decks,quays, get passage(){return passage;}, sound, fieldTools, get metroTrip(){return railTrip;},townLife,workingWater,moorings,boatView,get driverView(){return driver.active(ride||tankV) && !scoped()}, finish, infantryView, get shipsNow() { return ships; }, fleet, fleetClock, aboardOf, voyDests, placed, lighters: () => tenders, berthOf: (m, d = 0) => berthAt(U, m, fleetClock.now() + d), toRender, fromRender, probe, damageBuildings, strikeBuilding, bState, bHoles, ringStructs, ringHouses, vesperStreets, b2w, rebuilding: false, rebuildN: 0, wreckAt: (model, x, z, yaw = 0.4) => { const hk = hulkOf({ ...restPose(model, x, z, yaw, landY, 0.5), t: clock.now() }); hulks.push(hk); return hk; }, get tiltIn() { return tiltIn; }, hulks, shipDamage, shipView, shipDamageState: id => shipDamage.state(id), takeOffForTest: id => takeOff(allShips(clock.now()).find(x => x.id === id)), habitat, survey, get terrain() { return terrain; }, vesperStreets, thrustView, crowd, dockTarget, startDock, getDocking: () => docking, capitalView, ringView, vesperB, vesperLift, ringStructs, ringHere, ringStop, meridianLift, get fleet() { return fleet; }, globeView, crossCut, roadView, towns, homeTown, get currentTown() { return currentTown; }, homeS, homeCtx, enterTown, riverFeed, camera, Flight, setFlightForTest: f => { flight = f; }, setRideForTest: r => { ride = r; ctrl.mode = 'ride'; }, vehView, shipView, rocks, prints, flora, wrecks, wreckView, fx, trafficGone, crashRec, get fauna() { return { clear: () => fauna.clear(), spawnTest: (...a) => fauna.spawnTest(...a), sim: fauna, view: faunaView }; }, peopleNearTest: (...a) => peopleNear(...a), get avatar() { return avatar; }, sites: () => siteRooms, get ladders() { return ladders; }, store, planet, get s() { return s; }, ctrl, cam, clock, world, get town() { return town; }, get doorView() { return doorView; }, scene, renderer, ready: false, save, get pop() { return pop; }, get residents() { return residents; }, crowd, getAgents: () => agents, get ctx() { return ctx; }, get polity() { return polity; }, showWork, getPursuit: () => pursuit, startPursuit, cell: holdingCell(planet, s, polity), ui, get propView() { return propView; }, use: { usableAhead, useThing, statusOf, labelOf }, showInventory, getRide: () => ride, getVehicles: () => vehicles, getFlight: () => flight, war, getRaid: () => raid, raidTick, startRaid: () => raidTick(clock.now(), true), fleetWar, front, deploy: () => deployFlow(), deployFoot: () => deployFlow(true), infantry, combat: { aim: v => { aimHeld = v; }, fire: v => { trigger = v; }, throwGrenade: () => throwGrenade(), launcher: () => fireLauncher(), board: () => tankToggle(), get tank() { return tankV; }, get scoped() { return scoped(); }, crouch: v => { crouched = v; }, get state() { return { crouchK, shield, nades, rockets, aimK, bloom, hp: player.hp, zoom: zoomNow(), breath }; } }, armor, holo: () => holoFlow(), ftlJump: to => ftlJump(to), get inSpace() { return inSpace; }, endDeployment: () => endDeployment(), gangs: () => gangsOf(planet, s, pop), townSociety: () => townSociety(planet, s), weatherView, attack, getBodies: () => bodies, cityView, cityTraffic, liftNear, outposts, getMayhem: () => mayhem, takeCar, getRide2: () => ride,  getCityRooms: () => cityRooms, city: getCity(planet), cityPlace, hurtPlayer, setCockpitView: v => { cockpitView = v; }, getShips: () => ships, syncShips, memorials, syncStones, people: { acting, get brawl() { return brawl; }, get scrap() { return scrap; }, brawlNow() { nextBrawl = 0; } }, get proned() { return proned; }, setProne: v => { proned = v; }, bodyContact, planetWar, hulks, get strikeView() { return strikeView; }, get sortie() { return sortie; }, warTable, warZones, warMove, dreadBegin, dreadEnd, camp, get run() { return run; }, skyBegin, sortieEnd, get groundRun() { return groundRun; }, get battle() { return battle; }, groundBegin, groundEnd, get myCraft() { return myCraft; } };
  // let a few frames settle (shadows, env map) before declaring ready for screenshots
  if (params.get('auto') === 'arrive') arrival();
  warTune();
  if (liveWar) { const nat = myNation(), Fs = nat ? frontsOf(planet, nat) : []; front.pin = Fs.find(onLand) || Fs[0] || null; }      // (the war's going on from the first: the battle on a front of ours is fought wherever you are)
  setTimeout(() => { window.ORBIS.ready = true; document.title = 'READY'; }, 1500);
  // whatever you're doing, what you're fitted out with is on you (game/service.js): in a life it's in your pack, not in your hands
  { const F = fitted(kitOf(store.meta, player.inventory)); if (player.weapon && !F.weapons.includes(player.weapon)) player.weapon = null; let got = false; for (const id of F.weapons) if (!inventoryOf(player).some(q => q.id === id)) { giveItem(player, id); got = true; } if (got) store.touchPlayer(); }
  if (deploying) showInsertion(ui.insertion);
  if (AREA === 'sky') skyBegin(); else if (AREA === 'ground') groundBegin();
}

function applyShot(kind, g) {
  const { s, planet, ctrl, cam, town, store, clock } = g;
  const camera = cam.camera;
  const W = (u, v) => s.toWorld(u, v);
  if (kind === 'aerial') {
    const [x, z] = W(-s.R * 0.9, -s.R * 0.9);
    camera.position.set(x, s.h + 170, z); camera.lookAt(s.cx, s.h, s.cz);
  } else if (kind === 'far') {
    camera.position.set(s.cx, s.h + 40, s.cz); camera.lookAt(s.cx + 3000, s.h + 80, s.cz + 1500);
  } else if (kind === 'people' || kind === 'work' || kind === 'sleep' || kind === 'patrol') {
    // find someone doing the thing, and stand nearby looking at them
    const t = clock.now();
    const want = kind === 'patrol' ? (w => w.activity === 'on patrol' && !w.moving) : kind === 'people' ? (w => w.moving && !w.bKey && w.pos[1] < s.h + 1) : kind === 'work' ? (w => w.activity === 'working' && w.pose === 'sit') : (w => w.activity === 'sleeping');
    let pick = null;
    for (const p of g.pop.people) { const w = whereAt(g.pop, p, t); if (want(w)) { pick = w; break; } }
    if (pick) {
      const { world } = g, fx = Math.sin(pick.facing), fz = Math.cos(pick.facing);
      if (kind === 'people' || kind === 'patrol') ctrl.pos = [pick.pos[0] + fx * (kind === 'patrol' ? 4 : 7) + fz * 1.5, s.h, pick.pos[2] + fz * 7 - fx * 1.5];
      else {
        const floor = world.groundAt(pick.pos[0], pick.pos[2], pick.pos[1] - (pick.pose === 'lie' ? 0.4 : 0)).h;
        const [x, z] = world.resolve(pick.pos[0] + fx * 1.7 + fz * 0.6, pick.pos[2] + fz * 1.7 - fx * 0.6, floor);
        ctrl.pos = [x, floor, z];
      }
      ctrl.facing = Math.atan2(pick.pos[0] - ctrl.pos[0], pick.pos[2] - ctrl.pos[2]);
      cam.yaw = ctrl.facing - 0.35; cam.pitch = kind === 'sleep' ? 0.5 : 0.15; cam.dist = kind === 'people' ? 4 : 2.4;
      const toR = (x, y, z) => [x, y, z];
      const keep = () => { cam.update(0.05, ctrl.pos, toR); requestAnimationFrame(keep); }; requestAnimationFrame(keep);
    } else console.warn('no one found for shot', kind);
  } else if (kind === 'street' || kind === 'door' || kind === 'interior' || kind === 'stairs') {
    const pick = kind === 'interior' ? town.doors.find(d => d.b.type === 'office' && d.door.kind === 'exterior')
      : kind === 'stairs' ? town.doors.find(d => d.door.kind === 'core' && d.door.k === 0 && d.b.type === 'hab')
        : town.doors.find(d => d.b.type === 'store' && d.door.kind === 'exterior');
    const { b, plan } = pick;
    if (kind === 'street') {
      const ds = doorstep(s, b, plan);
      const back = [ds.pos[0] - Math.sin(ds.facing) * 14, ds.pos[1], ds.pos[2] - Math.cos(ds.facing) * 14];
      const [rx, , rz] = nearestRoadPoint(s, back[0], back[2]);
      ctrl.pos = [rx, s.h, rz]; ctrl.facing = Math.atan2(ds.pos[0] - rx, ds.pos[2] - rz) + 0.5;
      cam.yaw = ctrl.facing; cam.pitch = 0.12; cam.dist = 5;
    } else if (kind === 'door') {
      const ds = doorstep(s, b, plan);
      ctrl.pos = ds.pos; ctrl.facing = ds.facing; cam.yaw = ds.facing + 0.35; cam.pitch = 0.1; cam.dist = 4;
    } else if (kind === 'stairs') {
      const dr = pick.door;
      const p = buildingToWorld(s, b, dr.x + 0.9, 0, dr.z - 0.2);
      ctrl.pos = p; ctrl.facing = Math.atan2(b.ez[0] * s.cos - b.ez[1] * s.sin, b.ez[0] * s.sin + b.ez[1] * s.cos);
      cam.yaw = ctrl.facing; cam.pitch = 0.05; cam.dist = 2.5;
    } else {
      const room = plan.rooms.find(r => r.k === pick.door.k && r.i === pick.door.rooms[0]);
      const r = room.rect;
      const p = buildingToWorld(s, b, (r[0] + r[2]) / 2, room.k * plan.H, r[1] + 1.2);
      ctrl.pos = p; ctrl.facing = Math.atan2(b.ez[0] * s.cos - b.ez[1] * s.sin, b.ez[0] * s.sin + b.ez[1] * s.cos);
      cam.yaw = ctrl.facing + (kind === 'stairs' ? 1.2 : 0); cam.pitch = 0.18; cam.dist = 3.2;
    }
    ctrl.step(0.016, { fwd: 0, right: 0, run: false, jump: false, yaw: cam.yaw });
    // camera follows normally in these shots
    const toR = (x, y, z) => [x, y, z];
    setTimeout(() => { for (let i = 0; i < 90; i++) cam.update(0.05, ctrl.pos, toR); }, 0);
    const keep = () => { cam.update(0.05, ctrl.pos, toR); requestAnimationFrame(keep); }; requestAnimationFrame(keep);
  }
}

function tick() { return new Promise(r => setTimeout(r, 0)); }

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function restoreFlow(inGame) {
  return new Promise(res => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    if (inGame) inp.oncancel = () => res(false);
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return res(false);
      try { await store.importJSON(await f.text()); location.reload(); res(true); }
      catch (e) { alert('Could not restore: ' + e.message); res(false); if (!inGame) location.reload(); }
    };
    inp.click();
  });
}
