import { Address } from '../core/address.js';
import { makePlanet } from './planet.js';
import { REGION, forgetRiverCells } from './rivers.js';
import { getSettlement } from './settlement.js';
import { linksOfTown } from './network.js';
import { outRoutes } from './highways.js';
import { roadProfile } from './road-profile.js';

let planet;
self.onmessage = ({data}) => {
  const {universe,address,frontier,craters,beds,road} = data;
  planet ??= makePlanet(universe,Address.parse(address));
  Object.assign(planet, {frontier, craters, beds});
  if (data.town) {
    const {rx,rz,key} = data.town;
    const s = getSettlement(planet,rx,rz);
    if (!s || s.key !== key) { self.postMessage(null); return; }
    forgetRiverCells(planet,Math.floor(s.cx/REGION),Math.floor(s.cz/REGION),3);
    linksOfTown(planet,s);
    const routes = outRoutes(planet,s).map(r=>({
      pts:r.pts,h:r.h,w:r.w,bridges:r.bridges,joined:r.joined,profile:roadProfile(planet,r)
    }));
    self.postMessage(routes,routes.map(r=>r.profile.buffer));
    return;
  }
  const [x,z] = road.pts[0];
  forgetRiverCells(planet,Math.floor(x/REGION),Math.floor(z/REGION),3);
  const result = roadProfile(planet,road);
  self.postMessage(result,[result.buffer]);
};
