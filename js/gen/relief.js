// The structure between continental plates and individual outcrops.
// All distances are in metres. The same function is used by survey maps,
// road and river planning, collision and terrain workers. No tile state.
import { mix32 } from '../core/hash.js';
import { clamp, lerp, smoothstep as ramp } from '../core/noise.js';

export const RELIEF_VERSION = 7;
const profiles = new WeakMap();
function profile(p) {
  let g = profiles.get(p);
  if (g) return g;
  const { arch, terrain } = p.genome;
  const seed = mix32(p.seed[0] ^ mix32(p.seed[1]));
  const rand = i => mix32(seed + i) / 4294967296;
  const a = rand(0) * 2 - 1, b = rand(1) * 2 - 1;
  const length = Math.sqrt(a*a + b*b) || 1;
  const islands = arch === 'ocean' || arch === 'archipelago';
  g = {
    seed, dx: a / length, dz: b / length,
    spacing: 5100 + 4200 * rand(2), branch: 1480 + 1520 * rand(3),
    phase: rand(4) - .5, dip: .26 + .57 * rand(5),
    age: terrain.mount === 'domed' ? .83 : .14 + .53 * rand(6),
    sandstone: arch === 'canyonland' ? 1 : arch === 'arid' ? .78 : terrain.mount === 'mesa' ? .51 : .06,
    glacial: arch === 'frozen' ? 1 : arch === 'highland' ? .42 : 0,
    limestone: arch === 'spireforest' ? .91 : arch === 'jungle' ? .72 : .08,
    vents: arch === 'volcanic' ? .86 : islands ? .38 : .065,
    islands, impact: arch === 'cratered',
  };
  profiles.set(p, g);
  return g;
}

// Distance to a family of warped lines. The join halfway between lines
// is always outside the incision, where the profiles are already flat.
const gap = (d, period) => Math.abs(d - period * Math.floor(d / period + .5));
const unit = t => clamp(t, 0, 1);

// Broken ring fault. The inner basin can flood, a younger dome rises off
// centre and a notch drains through one side. Outer apron dies away within
// the cell even at maximum radius, so no neighbouring search is needed.
function caldera(g, N, x, z, bed, h, activity, survey) {
  const stride = 16800;
  const i = Math.floor(x / stride + .5), j = Math.floor(z / stride + .5);
  const k = mix32(g.seed ^ Math.imul(i, 73856093) ^ Math.imul(j, 19349663));
  if (k / 4294967296 >= g.vents) return h;
  const bits = mix32(k), scale = 990 + (bits & 1023) * .96;
  let cx = i * stride + (((bits >>> 10) & 1023) - 511) * 6;
  let cz = j * stride + ((bits >>> 20) - 2048) * 1.5;
  // Keep the first settlement out of the collapsed part of the volcano.
  if (i === 0 && j === 0 && Math.hypot(cx - 1536, cz - 1536) < 1.28 * scale + 720) {
    cx = -Math.abs(cx) - 120;
    cz = -Math.abs(cz) - 120;
  }
  const u = (x - cx) / scale, v = (z - cz) / scale;
  const r = Math.sqrt(u*u + v*v * (.76 + .6 * (k & 255) / 255));
  if (r >= 2.29) return h;
  const rim = r + .135 * N.warp.n(u * 1.13, v * 1.13) + .044 * N.hill.n(u*3, v*3);
  const breach = ramp(.03, .36, Math.abs(u * g.dx + v * g.dz + .22 * v * v)) +
    ramp(-.25, .22, u * g.dz - v * g.dx);
  const apron = 1 - ramp(1, 2.22, rim);
  const crest = ramp(.64, .97, rim) * apron * apron;
  const phase = mix32(bits);
  const ux = u - ((phase & 255) / 255 - .5) * .87;
  const vz = v - (((phase >>> 8) & 255) / 255 - .5) * .71;
  const throat = Math.sqrt(ux*ux + 1.7*vz*vz) + .11 * N.hill.n(u*3, v*4);
  const dome = (1 - ramp(0, .41, throat)) * ramp(.26, .84, (phase >>> 16) / 65536);
  const scoria = N.mount.fbm(u * 1.3, v * 1.3, 3);
  const flank = N.detail.n(u*5, v*5);
  const rise = scale * (.205 + .117 * scoria + .028 * flank) * crest * (.15 + .85 * unit(breach));
  const floor = bed * .43 - scale * .048 + 7 * N.hill.n(u*5,v*5);
  const cone = lerp(floor, bed, ramp(.56, 1.31, rim)) + rise + dome * scale * (.14 + .065 * flank);
  if (survey && r < 1.28 && activity > .6) {
    survey.rock = 'basalt';
    survey.feature = rim < .68 ? (cone < 0 ? 'Flooded caldera' : 'Caldera floor') : 'Caldera rim';
  }
  return lerp(h, cone, activity * (1 - ramp(1.19, 2.29, r)));
}

// Replace uniform ridged noise with relief measured from trunk valleys,
// their tributaries and the rock remaining between them. The regional
// climate and rock change the cross-section, not just its amplitude.
export function reliefHeight(p, R, x, z, wx, wz, bed, mount, hills, regional, survey) {
  const N = p.noise, T = p.genome.terrain, g = profile(p);
  const land = lerp(1, ramp(-.21, .12, R.coast), regional);
  if (land <= 0 || bed < -550) return bed;
  const activity = land * ramp(-550, -80, bed) * (1 - R.pack);
  if (activity <= 0) return bed;
  const province = N.cont.n(wx / 17300 + 18, wz / 17300 - 7);
  const fabric = N.mount.n(wx / 6200 - 7, wz / 6200 + 15);
  const ice = unit(g.glacial + ramp(.33, .09, R.heat + .08 * province) * .95 +
    .57 * ramp(.38, .92, R.belt + .28 * fabric) * ramp(.72, .3, R.heat));
  const dry = unit(g.sandstone + .76 * ramp(.39, .12, R.rain) *
    ramp(-.44, .37, province) * ramp(.22, .52, R.heat)) * (1 - ice);
  const karst = unit(g.limestone + .63 * ramp(.57, .8, R.rain) * ramp(-.25, .45, province))
    * ramp(.18, .58, R.heat) * ramp(-.62, .24, fabric + .47 * province) * (1 - dry);
  const scale = T.mountScale / 3200;
  // Fold axes and valleys share the same long bends. Smaller meanders
  // only cut the valleys, so exposed beds continue across a gorge.
  const u = wx * g.dx + wz * g.dz, v = wz * g.dx - wx * g.dz;
  const sway = N.warp.n(u / 2300, v / 3100 + 11);
  const wall = N.hill.n(x / 480 + 4, z / 480 - 31);
  const rib = N.detail.n(x / 177, z / 177);
  const warp = 175 * sway + 39 * wall + 12 * rib;
  const d = gap(v + g.phase * g.spacing + warp + 1150 * province, g.spacing);
  const off = u + g.dip * d + 530 * fabric + 240 * N.hill.n(v / 1750, u / 2100) + 43 * wall;
  const branch = gap(off, g.branch);
  const fork = gap(d + .64 * branch + 83 * N.warp.n(x / 830, z / 830), .37 * g.branch);
  const width = scale * (1 + .28 * fabric + .17 * sway);
  const trunk = d / width, arm = branch / width, head = ramp(270, 2950, d);
  // Hanging tributaries and short side gullies terminate uphill. A broad
  // ice trough has a low level floor and steep shoulders. On bare rock
  // the same drainage occupies a much narrower V.
  const shoulder = lerp(ramp(8, 1460, trunk), ramp(122, 827, trunk), ice);
  const side = lerp(ramp(12, 730, arm), ramp(37, 480, arm), ice);
  const tributary = lerp(.065 + .29 * head + .27 * ice, 1, side);
  const gully = lerp(.52 + .28 * head, 1, ramp(5, 312, fork));
  const divide = Math.min(shoulder, tributary, gully);
  const grain = N.mount.ridged(u / (scale * 2700), (v + warp) / (scale * 1620), 3);
  const fold = N.mount.n(u / 5230, (v + 122 * sway) / 1380);
  const scarp = ramp(-.17, .3, fold + .18 * wall) * (1 - .65 * ramp(.3, .94, fold));
  const uplift = unit(.10 + .69 * mount + .32 * R.belt + .27 * fabric + .21 * ice);
  const talus = .39 + .42 * grain + .18 * fold;
  const crag = .18 + .68 * grain + .22 * scarp;
  const spine = lerp(crag, talus, g.age);
  // In old, open country the valley widens into rolling foothills.
  const range = ramp(-.64, .48, fabric + .37 * province + .5 * R.belt);
  const ridge = T.mountAmp * uplift * (spine * divide + .15 * scarp * shoulder) * (.37 + .63 * range);
  const low = T.hillAmp * hills * (.59 * N.hill.n(x / T.hillScale, z / T.hillScale) + .12 * wall + .045 * rib);
  const incision = (32 + ice * (92 + 111 * uplift)) * (1 - shoulder);
  let height = bed + ridge + low * (.15 + .65 * divide) - incision;
  if (survey && activity > .5) {
    if (dry > .62) survey.rock = 'sandstone';
    else if (karst > .55) survey.rock = 'pale';
    if (ice > .62 && shoulder < .58) survey.feature = height < 0 ? 'Drowned glacial trough' : 'Glacial valley';
    else if (ice > .62 && side < .25 && shoulder > .8) survey.feature = 'Hanging valley';
    else if (ridge > 175 && scarp > .53) survey.feature = 'Folded ridge';
    else if (uplift > .25 && shoulder < .18 && height > 0) survey.feature = 'Valley floor';
  }
  if (dry > 0) {
    // Differential erosion. Talus fans widen below the cliffs. Two hard
    // layers survive as benches and flat-topped remnants along the divide.
    const erosion = N.cont.n(x / 4900 + 17, z / 4900 - 3);
    const tributaries = .24 + arm / 686 + .18 * head + .27 * erosion;
    const cut = Math.min(trunk / 763, tributaries, .69 + fork / 357 + .2 * head + .32 * fabric);
    const remnant = .53 + .52 * fold + .63 * erosion + .54 * fabric;
    const rock = Math.min(cut, remnant + .3) + .15 * wall + .048 * rib + .1 * grain;
    const layers = .28 * ramp(.08, .63, rock) + .24 * ramp(.43, .56, rock)
      + .12 * ramp(.52, 1, rock) + .36 * ramp(.86, .99, rock);
    const rim = (172 + 172 * uplift + 58 * fabric) * layers;
    height = lerp(height, bed + rim - 72 + low * .21 + .05 * ridge, dry);
    if (survey && dry > .62 && height > 0 && activity > .55)
      survey.feature = layers > .91 ? 'Mesa country' : layers > .4 ? 'Sandstone benches' :
        cut < .32 && remnant > .5 ? 'Canyon floor' : 'Eroded basin';
  }
  if (karst > 0) {
    // Jointed limestone dissolves down to one valley floor. Connected
    // walls give way to isolated towers where less stone survives.
    const seam = N.hill.n(u / 695, (v + 46 * wall) / 376);
    const stone = .33 * wall + .32 * seam + .074 * rib + .23 * fold + .17 * fabric;
    const foot = ramp(-.14, .15, stone), tower = ramp(.14, .36, stone);
    const remnant = (43 * foot + (119 + 115 * grain) * tower) * ramp(52, 386, trunk);
    height = lerp(height, bed + .12 * ridge + remnant + .24 * low - 34, karst);
    if (survey && karst > .55 && height > 0 && activity > .55)
      survey.feature = tower > .4 ? 'Limestone towers' : 'Karst basin';
  }
  if (g.impact) {
    height = lerp(height, bed + low * .55 + .14 * ridge, .88);
    if (survey && height > 0) survey.feature = 'Impact plains';
  }
  // The continental shelf is flooded first. Leave drowned valleys, headlands
  // and remnants of the cliffs just offshore, with beaches in sheltered bays.
  const coast = ramp(148, 26, Math.abs(bed)) * ramp(-.32, .46, fabric + (g.islands ? .35 : 0));
  if (coast > 0) {
    const ledge = bed + 33 * wall + 16 * rib + 57 * fold;
    height += coast * (67 * ramp(-13, 16, ledge) - 30) * shoulder;
  }
  if (survey && coast > .65 && height > 0 && shoulder > .7) survey.feature = 'Coastal escarpment';
  const formed = caldera(g, N, x, z, bed, height, ramp(-.21, -.024, R.coast), survey);
  const surface = lerp(bed, formed, activity);
  // Even a drowned world needs a gently rolling dry shoulder for the
  // arrival district. Ease up from below, preserving higher terrain.
  if (surface < 65 && x > -1800 && x < 4900 && z > -1800 && z < 4900) {
    const radius = Math.hypot(x - 1536, z - 1536);
    const sill = 35 + 12 * fabric + .3 * low;
    const rise = 1 - ramp(1080, 2850 + 310 * sway, radius);
    const delta = surface - sill;
    return surface + rise * .5 * (Math.sqrt(delta * delta + 81) - delta) * ramp(65, 53, surface);
  }
  return surface;
}
