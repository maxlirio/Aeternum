import { Address } from '../core/address.js';
import { makePlanet } from '../gen/planet.js';
import { getSettlement } from '../gen/settlement.js';
import { frontsOf } from '../sim/front.js';
import { theatre } from './theatre.js';

self.onmessage = ({ data: { seed, parts, frontier, field, town } }) => {
  const planet = makePlanet(seed, new Address(parts));
  planet.frontier = frontier;
  const params = new URLSearchParams();
  if (field) params.set('fieldwar', '');
  if (town) params.set('fronttown', town);
  const home = getSettlement(planet, 0, 0), board = theatre(planet, home, params);
  const fronts = frontsOf(planet, board.hooks.nationOf(home)).map(F => ({
    id: F.b.id, x: F.x, z: F.z, dir: F.dir, town: F.town, townName: F.townName, land: board.onLand(F),
  }));
  self.postMessage({ fronts });
};
