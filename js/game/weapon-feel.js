import { ARMS, ARMS_BY_MODEL } from '../gen/weapons.js';
import { hashStr } from '../core/hash.js';

// Rise in radians, spring return time, chest tone, action delay and acoustic tail.
const profiles={
  pistol:[.122,.056,215,.056,.38], revolver:[.205,.073,138,.1,.65],
  smg:[.038,.034,248,.038,.28], carbine:[.048,.043,191,.052,.43],
  rifle:[.069,.05,153,.074,.58], shotgun:[.145,.086,96,.31,.77],
  marksman:[.137,.093,107,.44,1.14], heavy:[.058,.041,123,.043,.62],
  energy:[.041,.047,356,.064,.46], launcher:[.162,.11,83,.19,1.12]
};
const cache=new Map();
export function weaponFeel(id) {
  if (cache.has(id)) return cache.get(id);
  const arm=ARMS[id], model=arm?.adv||id, family=ARMS_BY_MODEL[model]?.family || id;
  const [rise,returnTime,body,action,tail]=profiles[family]||profiles.rifle;
  const pitch=.88+hashStr(129,String(model))/4294967296*.24;
  const result={family, rise:rise/pitch, returnTime,body:body*pitch,action,tail,
    energy:!!arm?.energy||family==='energy',quiet:/quiet|hush|shadow/.test(model),
    metallic:['blade','axe','pole','tool','blunt'].includes(family)};
  cache.set(id,result);
  return result;
}
