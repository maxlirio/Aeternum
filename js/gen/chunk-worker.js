// A background thread that builds the ground's tiles (gen/chunk.js) so the frame doesn't wait on them (see render/terrain.js). The planet is
// made here from the same seed and address as on the main thread, so the ground is the same ground; the one thing the save changes, the
// craters and wreck sites, comes with the request.
import { Address } from '../core/address.js';
import { makePlanet } from './planet.js';
import { REGION, forgetRiverCells } from './rivers.js';
import { CHUNK } from '../core/units.js';
import { chunkData } from './chunk.js';

let planet = null, cellX, cellZ;
self.onmessage = ({ data: { universe, frontier, address, craters, beds, l, i, j } }) => {
  planet ??= makePlanet(universe, Address.parse(address));
  planet.frontier = frontier || false;
  if (craters) planet.craters = craters;
  if (beds) planet.beds = beds;
  // Far tiles can be requested in any order. Use the near field as the
  // moving centre, keeping a margin larger than the streamed terrain radius.
  if (l <= 2) {
    const size = CHUNK * 2 ** l, x = Math.floor(i * size / REGION), z = Math.floor(j * size / REGION);
    if (x !== cellX || z !== cellZ) {
      forgetRiverCells(planet, x, z, 3);
      cellX = x; cellZ = z;
    }
  }
  const d = chunkData(planet, l, i, j);
  self.postMessage(d, [d.pos.buffer, d.nrm.buffer, d.col.buffer, d.rock.buffer, d.uv.buffer, d.idx.buffer, d.ground.buffer]);
};
