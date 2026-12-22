// Orbital sampling of the geographic fields. One texel covers several km.
// Average vegetation and exposed rock, retaining the actual coastline and
// permanent ice. Texture alpha distinguishes ocean from land humidity.
import { smoothstep, lerp, clamp } from '../core/noise.js';
import { toSphere, fromSphere } from './globe.js';
import { geography, regionOnSphere, treeLine } from './geography.js';
import { baseHeight } from './terrain.js';

// The pole is in the home meridian's yz-plane. Use identical coordinates
// for each chart texel and the ship's movable survey cursor.
function direction(g, lat, lon) {
  const [, cos, sin] = g.axis;
  const weight = Math.cos(lat),
    north = Math.sin(lat),
    home = weight * Math.cos(lon);
  return [weight * Math.sin(lon), north * cos - home * sin, north * sin + home * cos];
}

export function surveyPoint(p, lat, lon) {
  const g = geography(p);
  if (!g) return null;
  const v = direction(g, lat, lon),
    [x, z] = fromSphere(g.G, v);
  const r = regionOnSphere(p, g, ...v);
  const survey = {};
  const height = baseHeight(p, x, z, r, true, survey);
  const heat = r.heat - Math.max(0, height) / 2600;
  const ice = height < 0 ? r.pack > 0.5 : r.ice > 0.5 || height > treeLine(p, r) + 375;
  const result = { height, heat, rain: r.rain, ice };
  const submerged = survey.feature === 'Drowned glacial trough' || survey.feature === 'Flooded caldera';
  if (survey.feature && submerged === (height < 0) && !(ice && height < 0)) result.feature = survey.feature;
  return result;
}

// A ship's chart is north-up, with longitude zero in the middle. Count
// surface area by latitude so the polar rows aren't over-represented.
export function bakeSurface(p, g, face, n, stats = null) {
  const cols = face ? n : n * 2;
  let total = 0,
    water = 0,
    ice = 0;
  const point = (i, j) => {
    if (face) {
      const x = face.x + (i + 0.5 - n / 2) * step,
        z = face.z + (j + 0.5 - n / 2) * step;
      return [toSphere(g.G, x, z), x, z, 1];
    }
    const lat = (0.5 - (j + 0.5) / n) * Math.PI,
      lon = ((i + 0.5) / n - 1) * Math.PI;
    const weight = Math.cos(lat),
      v = direction(g, lat, lon);
    return [v, ...fromSphere(g.G, v), weight];
  };
  const data = new Uint8ClampedArray(n * cols * 4);
  const heights = new Float32Array(n * cols);
  const step = g.G.L / n,
    C = p.climate;
  const woods = (C.canopy || C.grass).map((v, i) => lerp(v, C.grass[i], 0.4) * 0.62);
  const ocean = C.sea.deep.map((v, i) => Math.sqrt(v) * [0.59, 0.7, 0.96][i]);
  const shoal = C.sea.shallow.map((v) => Math.sqrt(v) * 1.08);
  const snow = [0.85, 0.91, 0.96],
    pack = [0.71, 0.86, 0.95];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < cols; i++) {
      const [v, x, z, weight] = point(i, j);
      const r = regionOnSphere(p, g, ...v);
      const h = baseHeight(p, x, z, r, true);
      const k = j * cols + i;
      const fine = g.G.noise.n(v[0] * 124, v[1] * 124, v[2] * 124);
      const iceSea = r.pack > 0.5 && h < 0;
      total += weight;
      if (h < 0) {
        water += weight;
        if (iceSea) ice += weight;
        const depth = 0.53 * smoothstep(0, 220, -h) + 0.47 * smoothstep(60, g.depth, -h);
        const frost = smoothstep(0.21, 0.76, r.pack + 0.14 * fine);
        for (let q = 0; q < 3; q++) {
          const water = lerp(shoal[q], ocean[q], depth) * (0.96 + 0.038 * fine);
          data[k * 4 + q] = 255 * lerp(water, pack[q] * (0.95 + 0.065 * fine), frost);
        }
        data[k * 4 + 3] = frost > 0.48 ? 44 : 255;
        continue;
      }
      heights[k] = h;
      const heat = r.heat - h / 2600;
      const damp = r.rain + 0.055 * fine;
      const forest = smoothstep(0.45, 0.73, damp) * smoothstep(0.125, 0.35, heat);
      const grass = smoothstep(0.18, 0.58, damp);
      const dune = g.G.noise2.n(v[0] * 16.4, v[1] * 16.4, v[2] * 16.4);
      const desert = (1 - smoothstep(0.095, 0.39, damp)) * (0.83 + 0.17 * dune);
      const line = treeLine(p, r);
      const rock = clamp(
        0.12 * r.belt +
          desert * (0.25 + 0.21 * dune) +
          0.33 * r.convergence +
          0.66 * smoothstep(line * 0.66, line + 275, h) +
          0.11 * fine,
        0,
        0.87,
      );
      const frost = Math.max(r.ice, smoothstep(line + 250, line + 500, h));
      if (frost > 0.5) ice += weight;
      for (let q = 0; q < 3; q++) {
        const soil = lerp(lerp(C.dry[q], C.grass[q], grass), woods[q], forest);
        const low = lerp(soil, C.sand[q], Math.max(desert * 0.83, 0.57 * (1 - smoothstep(0, 37, h))));
        const stone = C.rock[q] * (0.95 + 0.17 * dune);
        const colour = Math.pow(Math.max(0, lerp(low, stone, rock)), 0.68);
        data[k * 4 + q] =
          255 * lerp(colour * (0.94 + 0.09 * fine), snow[q] * (0.95 + 0.055 * fine - 0.065 * r.belt), frost);
      }
      data[k * 4 + 3] = clamp(100 * damp, 0, 100);
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (heights[k] <= 0) continue;
      const dx = heights[k + (i < cols - 1 ? 1 : 0)] - heights[k - (i > 0 ? 1 : 0)];
      const dz = heights[k + (j < n - 1 ? cols : 0)] - heights[k - (j > 0 ? cols : 0)];
      const relief = clamp(1 + (dx + 0.61 * dz) / Math.max(2600, step * 0.24), 0.61, 1.32);
      for (let q = 0; q < 3; q++) data[4 * k + q] *= relief;
    }
  if (stats) {
    stats.water = water / total;
    stats.ice = ice / total;
    stats.radius = Math.round(g.G.R / 1000);
    for (let i = 3; i < data.length; i += 4) data[i] = 255;
  }
  return data;
}
