// Cuts reuse a fitted wardrobe foundation. Their outer layers and equipment
// are built on that foundation's joints, independently of the saved dyes.
export const CUTS = {
  nightwatch: {
    base: 'lancer',
    name: 'Night watch',
    line: 'Armour',
    value: 4100,
    say: 'A graphite recon vest with a signal relay, twin aerials and a field radio.',
    colours: { suit: '#243342', plates: '#49676b', legs: '#38494c' },
  },
  lifeguard: {
    base: 'pilot',
    name: 'Coastal rescue',
    line: 'Flight',
    value: 2450,
    say: 'A high-visibility flotation collar and recovery harness over a sealed flight suit.',
    colours: { helm: '#ed672d', suit: '#174258', feet: '#354859' },
  },
  icefield: {
    base: 'expedition',
    name: 'Ice survey',
    line: 'Civil',
    value: 2150,
    say: 'An insulated survey coat, storm collar, rolled shelter and exterior sample tubes.',
    colours: { jacket: '#c8d3cf', legs: '#284757', top: '#43535a', feet: '#393f43' },
  },
  switchback: {
    base: 'hood',
    name: 'Switchback courier',
    line: 'Civil',
    value: 1550,
    say: 'A hooded shell with a diagonal sling, quick-release chest clasp and weatherproof dispatch bag.',
    colours: { jacket: '#9e452b', legs: '#403f44', top: '#24313a', feet: '#343b40' },
  },
  dockmaster: {
    base: 'officer',
    name: 'Harbour command',
    line: 'Service',
    value: 2850,
    say: 'Deep navy formal wear with a ceremonial sash, brass clasps and a service ribbon bar.',
    colours: { jacket: '#213450', legs: '#222d3e', top: '#272c33', feet: '#262833' },
  },
  salvage: {
    base: 'mechanic',
    name: 'Hull salvage',
    line: 'Flight',
    value: 1950,
    say: 'A work harness, reinforced apron and tool case with an external reel and spanner rack.',
    colours: { suit: '#a6602c', helm: '#263641', feet: '#363634' },
  },
};

// Depth of the back panel measured at the lower ribs, in millimetres.
// Rigid plates take a direct mount. Soft jackets use a fabric harness.
export const PACKS = {
  lancer: ['recon', 146, '#4d6063'],
  scout: ['scout', 146, '#787550'],
  ranger: ['scout', 146, '#4f6449'],
  nightwatch: ['relay', 146, '#326369'],
  field: ['trail', 133, '#786348'],
  drifter: ['trail', 141, '#535769'],
  mechanic: ['tools', 123, '#696758'],
  medic: ['medic', 143, '#c0cbc2'],
  courier: ['parcel', 143, '#bb6a2e'],
  expedition: ['trek', 145, '#495a60'],
  lifeguard: ['rescue', 123, '#ed642c'],
  icefield: ['ice', 145, '#34617c'],
  switchback: ['sling', 151, '#435456'],
  salvage: ['salvage', 123, '#d59a3b'],
  trooper: ['oxygen', 149, '#59636c'],
  sentinel: ['oxygen', 149, '#65716f'],
  rocketeer: ['jet', 130, '#677782'],
  jumper: ['jet', 148, '#596770'],
};
