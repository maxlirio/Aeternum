// Long-lived plant communities use climate normals. A second, time-dependent
// pass models short-lived resources without moving saved trees or animal IDs.
import { clamp, smoothstep as ramp } from '../core/noise.js';
import { regionAt, treeLine } from './geography.js';
import { geoAt } from './globe.js';
import { moisture } from './terrain.js';
import { mainLand } from './land.js';
import { surfaceAt } from './surface.js';
import { weatherAt } from './weather.js';
import { solarHour, EPOCH } from '../sim/clock.js';

export const ECOLOGY_VERSION = 8;
export const hasEcology = p => p.frontier >= ECOLOGY_VERSION && p.genome && !p.genome.noGround;
const unit = x => clamp(x,0,1);
export const habitats = {
  lagoon: ['Tidal woodland', 'Brackish shallows shelter tangled prop roots.'],
  strand: ['Salt strand', 'Salt spray keeps the woody plants back.'],
  fen: ['Reed fen', 'Water gathers on gentle ground among the sedges.'],
  gallery: ['River woodland', 'Fresh water carries a ribbon of trees through drier country.'],
  gap: ['Storm clearing', 'A break in the canopy lets low plants flower in the light.'],
  jungle: ['Lowland rainforest', 'Climbers reach the light through several layers of leaves.'],
  cloud: ['Mist forest', 'Cool, damp branches support hanging moss and ferns.'],
  grove: ['Mixed woodland', 'Gaps in the canopy feed patches of soft undergrowth.'],
  pine: ['Boreal woodland', 'Conifers shelter the ground from the wind.'],
  prairie: ['Flower grassland', 'Open ground provides forage and few hiding places.'],
  savanna: ['Dry savanna', 'Grass competes with scattered shade trees for water.'],
  steppe: ['Rain shadow scrub', 'Plants store brief pulses of moisture between rains.'],
  dunes: ['Dune hollows', 'The lee of each dune shelters tough, low plants.'],
  salt: ['Salt basin', 'Evaporation leaves a mineral crust and little forage.'],
  talus: ['Cliff refuges', 'Small animals can shelter in cracks above the valley.'],
  tundra: ['Alpine heath', 'The short thaw favours cushion plants over trees.'],
  ice: ['Ice and moraine', 'Exposed stone and permanent ice leave little to graze.'],
  pioneer: ['Lava succession', 'Lichens settle on cooling rock before ferns and shrubs.'],
  fungal: ['Spore woodland', 'Moist litter sustains fruiting shelves and drifting spores.'],
  ocean: ['Open water', 'Marine habitat'],
  settled: ['Developed land', 'Roads and foundations interrupt the local habitat.'],
};

// Normal points out of the ground. The aspect term separates two faces of
// the same ridge, even if the region and elevation are identical.
export function niche(p,x,z,s,ny,nx,nz,land,region=regionAt(p,x,z),damp=moisture(p,x,z)) {
  const h = s.h - p.seaLevel, line = treeLine(p, region) - p.seaLevel;
  const wind = .9 * nx - .43 * nz, open = unit((1-ny)*2.7);
  const lee = unit(.48 - wind*.88 + .28*p.noise.warp.n(x/230,z/230));
  const fresh = s.bank || 0, coast = 1-ramp(1,12,h);
  const heat = region.heat - Math.max(h,0)/2450 - .11*wind;
  const drainage = unit(.53*damp + .47*region.rain + .17*(lee-.5) - .31*open
    + .16*p.noise.moist.n(x/149,z/149) + .46*fresh);
  const wet = Math.max(drainage, .86*fresh);
  const frozen = Math.max(region.ice, ramp(.11,-.045,heat),ramp(line+130,line+380,h));
  const cold = Math.max(frozen, ramp(.35,.1,heat),ramp(line-155,line+55,h));
  const flat = ramp(.72,.96,ny), bank = fresh * flat;
  const lava = land.kind === 'lava';
  const age = lava ? unit(.43+.42*p.noise.hill.n(x/468,z/468)+.24*p.noise.detail.n(x/95,z/95)) : 1;
  const soil = (1 - frozen) * ramp(.57,.94,ny) * ramp(.03,.34,age);
  const marsh = flat * Math.max(bank,coast*wet,land.kind==='marsh' ? .84 : 0,
    ramp(.72,.94,wet) * ramp(.945,.998,ny) * ramp(.14,.4,lee));
  const green = ramp(.14,.62,wet);
  let wood = unit(.62*land.T.trees + .7*ramp(.43,.8,wet) + .76*bank + .2*(lee-.5));
  let kind;
  if (s.town>.04 || s.road>.04 || s.deck || s.pad>.05) kind='settled';
  else if (h<0 || s.wet>.55) kind='ocean';
  else if (frozen>.63) kind='ice';
  else if (ny<.73) kind='talus';
  else if (cold>.72) kind='tundra';
  else if (coast>.26 && !bank) kind=heat>.55 && wet>.46 && flat>.37 ? 'lagoon' : 'strand';
  else if (bank>.21) kind=marsh>.71 && ny>.97 ? 'fen' : 'gallery';
  else if (lava && age<.84) kind='pioneer';
  else if (land.kind==='saltpan' && wet<.31) kind='salt';
  else if ((land.kind==='fungal' && wet>.34) || (wet>.78 && lee>.62 && ny>.955 && heat<.62)) kind='fungal';
  else if (marsh>.58 && (land.kind==='marsh' || wood<.7)) kind='fen';
  else if (wet<.24 && land.kind==='dunes') kind='dunes';
  else if (wet<.26) kind='steppe';
  else if (wet>.62 && heat>.62 && wood>.48) {
    const broken = p.noise.hill.n(x/124,z/124) + .34*wind + .23*p.noise.detail.n(x/37,z/37);
    wood *= 1 - .93*ramp(.37,.69,broken);
    kind = broken>.59 ? 'gap' : h>line*.52 ? 'cloud' : 'jungle';
  }
  else if (wet>.66 && wood>.49 && (h>line*.39 || heat<.5)) kind='cloud';
  else if (wood>.38 && heat<.39) kind='pine';
  else if (wood>.38) kind='grove';
  else kind=heat>.51 && wet<.49 ? 'savanna' : 'prairie';

  const wild = kind!=='settled' && kind!=='ocean';
  if (!wild || kind==='salt' || kind==='ice') wood=0;
  if (kind==='fungal') wood=Math.max(.66,wood);
  if (kind==='lagoon') wood=.86;
  if (kind==='fen' || kind==='strand') wood*=.08;
  if (kind==='savanna') wood=.13+.22*lee;
  const canopy = wood * soil * (1-cold) * (.18+.82*green);
  const forage = wild && kind!=='salt' && kind!=='ice' ? unit(soil*(1-.74*canopy)*(.09+.91*green+.3*marsh)*(1-.52*cold)) : 0;
  const shelter = unit(.78*canopy + .47*lee + .45*open + .21*marsh);
  return {kind,heat,wet,fresh,coast,flat,open,lee,cold,frozen,canopy,forage,shelter,marsh,age,h,ny,wild};
}

export function habitatAt(p,x,z,s=surfaceAt(p,x,z)) {
  const e=1.5, dx=s.h-surfaceAt(p,x+e,z).h, dz=s.h-surfaceAt(p,x,z+e).h;
  const n=Math.hypot(dx,e,dz);
  return niche(p,x,z,s,e/n,dx/n,dz/n,mainLand(p,x,z));
}

// Wet soil retains the last few showers. Seasons follow the local hemisphere
// and the planet's own year. No accumulated ticks or offline replay needed.
export function cycleAt(p,x,z,h,t) {
  const pos=[x,h,z], hour=solarHour(p,t), daylight=ramp(5,8,hour)*ramp(20,17,hour);
  const years=(t-EPOCH)/p.yearLength;
  const solar=Math.sin(t/p.yearLength*2*Math.PI) * Math.sin(geoAt(p,x,z).lat);
  const warmth=unit(.53 + solar*(.64+1.8*p.axialTilt));
  const rain=weatherAt(p,t,pos).rain;
  const spring=weatherAt(p,t-p.dayLength*.25,pos).rain;
  const last=weatherAt(p,t-p.dayLength*.61,pos).rain;
  return {years,hour,daylight,warmth,rain,soak:unit(.52*rain+.82*spring+.48*last)};
}

export function growthAt(N,C) {
  const thaw=1-N.frozen;
  const season=1-N.cold*(1-C.warmth);
  const bloom=unit(thaw*season*(.11+.45*N.wet+.8*C.soak)*(.35+.8*C.warmth));
  const fruit=unit(N.canopy*(.37+.53*C.warmth+.56*C.soak));
  // Different flow fronts start at different ages. Over years the front
  // of colonisation moves outward from sheltered pockets of moisture.
  const cover=ramp(.09,.83,N.age+Math.max(0,C.years)*(.008+.031*N.wet));
  const forage=N.kind==='pioneer' ? Math.max(N.forage,.55*cover*N.flat*N.wet) : N.forage;
  return {bloom,fruit,cover,food:unit(forage*(.24+.76*season+.24*C.soak)+.2*fruit),
    insects:unit((bloom+fruit)*(.2+.8*C.daylight)*(1-C.rain)*thaw),
    frost:unit(N.frozen+N.cold*(1-C.warmth))};
}

// Carrying capacity by feeding strategy. Species still come exclusively
// from the planet's roster. These are relative weights, not spawn counts.
export function capacity(plan,N) {
  if (!N.wild || N.h<.45) return 0;
  const {fresh,forage,flat,wet,open,canopy,cold,marsh,shelter,frozen}=N;
  const lush = forage*flat, dry=(1-wet)*(1-cold), warm=1-cold;
  const rough = Math.max(open, 1-flat, N.kind==='pioneer' ? .8 : 0);
  switch (plan) {
    case 'glider': return .11+.68*open+.25*N.coast;
    case 'flock': return .33*lush+.19*canopy+.34*fresh+.08;
    case 'jelly': return (.48*marsh+.32*wet*canopy)*(1-frozen);
  }
  if (N.ny<.76 || frozen>.75 || N.kind==='salt') return 0;
  switch (plan) {
    case 'browser': return flat*canopy*(1-.89*canopy)*3;
    case 'stilter': return flat*(.86*marsh+.47*fresh+.22*canopy);
    case 'rooter': return shelter*wet*(canopy+.63*forage);
    case 'grazer': case 'trundler': return lush*(1-canopy)*1.56;
    case 'strider': return flat*(.8*dry+.23*forage)*(1-canopy);
    case 'burrower': return flat*(.09+.35*dry+.45*forage)*(1-marsh)*(1-canopy);
    case 'hopper': return forage*(.4+.59*shelter);
    case 'serpent': return warm*shelter*(.4*dry+.41*marsh+.24*canopy);
    case 'crawler': return (1-frozen)*(.19+.71*rough+.38*dry);
    case 'shell': return (1-frozen)*(.14+.53*rough+.27*dry);
    default: return 0;
  }
}

// Resource selection uses current conditions, never the random stream
// that selected the herd. A frightened animal can still flee a good site.
export function attraction(plan,N,C) {
  const base=capacity(plan,N);
  if (!base) return {score:0};
  const plant=growthAt(N,C);
  const night=1-C.daylight;
  const hot=ramp(.51,.9,N.heat)*ramp(8,13,C.hour)*ramp(18,14,C.hour);
  const thirst=(.3+.7*(1-C.soak))*(.55+.45*hot);
  let goal='feed', score=plant.food;
  if (plan==='glider' || plan==='flock' || plan==='jelly') {
    goal=plan==='glider' ? 'soar' : 'forage';
    score=plan==='glider' ? N.open*C.daylight : plant.insects;
  } else {
    const choices = [
      ['browse', (plan==='browser'||plan==='rooter') ? plant.fruit*1.45 : 0],
      ['drink', N.fresh*thirst*1.5],
      ['shelter', N.shelter*Math.max(C.rain,hot,night)*1.26],
      ['bask', (plan==='serpent'||plan==='crawler'||plan==='shell') ? C.daylight*(1-C.rain)*(1-N.canopy)*.68 : 0]
    ];
    for (const [name,value] of choices) if (value>score) { goal=name; score=value; }
  }
  return {goal,score:.38*base+score};
}
