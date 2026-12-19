import { newCharacter } from '../gen/character.js';
import { fitted, kitOf } from './service.js';
import { giveItem } from '../sim/processes/use.js';

// The LIFE slot owns the armoury. Each deployment gets a new person and
// issued copies of the fitted equipment, with no keys or items from LIFE.
export function deploySoldier(store, seed, planet, town, pop, now) {
  const life = store.savedPlayer;
  const issue = store.deployment?.kit ?? kitOf(store.meta, life.inventory);
  const meta = store.meta;
  let recruit;
  // Reserve a separate serial range so deployments do not advance the LIFE generator.
  do {
    meta.deployments = (meta.deployments || 0) + 1;
    recruit = newCharacter(seed, planet, town, pop, 1000000000 + meta.deployments, now);
  } while (recruit.name === life.name || recruit.name === meta.lastSoldier);
  meta.lastSoldier = recruit.name;
  const kit = structuredClone(issue);
  const gear = fitted(kit);
  Object.assign(recruit, {
    id: 'war:' + meta.deployments,
    startSkills: { ...recruit.skills }, inventory: [], weapon: gear.hand,
    hp: 100, wounds: 0, hunger: .25, credits: 0, pos: life.pos.slice(),
    facing: life.facing, deployment: meta.deployments
  });
  for (const id of gear.weapons) giveItem(recruit, id);
  store.beginDeployment(recruit, kit);
  return recruit;
}

// Only the reward for the mission goes into the persistent account.
export function payService(store, amount) {
  const owner = store.savedPlayer;
  owner.credits = (owner.credits ?? 0) + amount;
  store.touchPlayer();
}
