import {hashStr} from '../core/hash.js';

// Stable across visits, new household arrivals and old saves. This keeps the
// same identity bit previously used for older residents' descriptions.
export const genderOf=p=>p.gender || ((hashStr(2,String(p.id))&1)?'man':'woman');
export const women=['field','gilet','bomber','officer','crew','track'];
export const men=['crew','mechanic','cadet','bomber','envoy','medic'];
export const readings={man:[1,3,4,5,6,7,8,9],woman:[0,2,10,11,12,13]};
export function voiceOf(p) {
  const bank=readings[genderOf(p)];
  return bank[hashStr(719,String(p.id))%bank.length];
}
export function wardrobe(p) {
  const group=genderOf(p)==='woman'?women:men;
  return group[hashStr(37,String(p.id))%group.length];
}
