// The same people and interests run the ports, buy cargo and recruit on the ground.
// Their identities are generated. Only decisions and deliveries live in the save.
import { derive, hash01, hashStr } from '../core/hash.js';
import { Rng } from '../core/prng.js';
import { givenName, surname, placeName } from './names.js';
import { townSociety } from './society.js';
import { GOODS } from './trade.js';
import { genderOf } from './resident-style.js';

const titles = { house:'Sovereign', temple:'Primate', junta:'Marshal', charter:'Director',
  council:'Chancellor', commune:'First delegate', guild:'Guildmaster', syndicate:'First patron' };
const colours = rgb => rgb.reduce((n, v) => (n << 8) + Math.round(255*v), 0);
const factions = new WeakMap();
export function interests(planet, nation) {
  if (factions.has(nation)) return factions.get(nation);
  const rng = new Rng(derive(planet.seed, 'port-house', [nation.id]));
  const court = ({house:'House '+nation.name, temple:nation.name+' Synod', junta:nation.name+' High Command',
    charter:nation.name+' Directorate', commune:nation.name+' Commune', syndicate:nation.name+' Syndicate'})[nation.gov] || nation.name+' Assembly';
  const cartel = rng.pick(['Vesper','Red Salt','Kestrel','Ivory','Sable','Blue Coil','Nine Suns'])+' Cartel';
  const council = {
    nation, title: titles[nation.gov] || 'Governor', court, cartel,
    guild: placeName(rng)+' Dock Union', party: nation.name+' Free Ports',
    colour: colours(nation.colour), ink: rng.pick([0xae2756,0x782d95,0xa22537,0x006864]),
  };
  factions.set(nation, council);
  return council;
}

// Wardrobe codes are shared with the distant models. Pattern numbers are
// stitched in bind space so trim follows the animation, including falling.
export function insignia(c, role, crew=null, boss=false) {
  const dark = 0x1a2230, gold = 0xffc364, salt = 0xf5eada;
  const style=(side,group,title,m,w,suit,accent,pattern,pad=dark)=>
    ({side,group,title,m,w,suit,accent,pattern,pad});
  switch(role) {
    case 'ruler': return style('state',c.court,c.title,'envoy','officer',salt,gold,1,c.colour);
    case 'delegate': return style('state',c.court,'Legate','envoy','officer',c.colour,gold,1);
    case 'marshal': return style('state',c.nation.name+' Guard','Watch officer','cadet','crew',0x213854,gold,2);
    case 'organiser': return style('union',c.party,'Port organiser','medic','track',0x167b83,salt,3);
    case 'broker': return style('union',c.guild,'Factor','mechanic','gilet',0xd16727,0xffe090,4);
    case 'cartel': return style('cartel',c.cartel,boss?'Underboss':'Fixer','bomber','bomber',0x241b2c,c.ink,5);
    case 'crew': return style('cartel',crew.name,boss?'Crew boss':'Runner','bomber','track',colours(crew.colour),boss?gold:salt,6);
  }
}

export function streetInterest(c, pop, p) {
  if (!p || p.age < 18) return null;
  const j = pop.jobById.get(p.job), gang = pop.gangOf?.(p.id);
  if (j?.security) return insignia(c, j.title==='Security chief'?'delegate':'marshal');
  if (gang) return insignia(c,'crew',gang,gang.boss===p.id);
  const k = hashStr(737,p.id)%10;
  if (j?.bType==='office') return insignia(c, k<5?'delegate':'organiser');
  if (j?.bType==='hangar' || j?.bType==='workshop') return k<7 ? insignia(c,'broker') : null;
  if (j?.bType==='store' && k<4 || !j && k<2) return insignia(c,'cartel');
  if (k===8) return insignia(c,'organiser');
  return null;
}
export const cutFor = (p, badge) => genderOf(p)==='woman'?badge.w:badge.m;

export function orbitalNetwork(planet, town, datum) {
  const society = townSociety(planet,town);
  if (!society) return null;
  const c = interests(planet,society.nation), seed = derive(planet.seed,'orbital-quays');
  const rng = new Rng(seed);
  const goods = [...new Set([society.industry,planet.genome.society.primary,
    planet.genome.society.secondary,'water','grain','solar'].filter(g=>GOODS[g]))];
  const port=(id,name,type,side,dx,h,dz,stock,needs,colour,sign) => ({
    id,name,type,side,colour,sign,stock,needs,seed:derive(seed,id),
    pos:[town.cx+dx*1000,datum+h*1000,town.cz+dz*1000],
  });
  const ports=[
    port('arc',placeName(rng)+' Exchange','Trade ring','union',32,86,-24,goods[0],'medicine',0x51e1db,'EXCHANGE'),
    port('ward',c.nation.name+' Bastion','Naval base','state',-42,112,-67,'medicine','rare',0xffbb63,'COMMAND'),
    port('veil',rng.pick(['Low Lantern','Cutwater','The Slip','Hush Harbour']),'Free dock','cartel',76,73,39,'rare',goods[0],0xf64f74,'NIGHT MARKET')
  ];
  // Keep each leg of the trade circuit distinct, even on a medicine or mining world.
  if (['medicine','rare'].includes(goods[0])) ports[0].stock=ports[2].needs=goods.find(g=>!['medicine','rare'].includes(g));
  const people = {};
  for (const role of ['ruler','delegate','marshal','organiser','broker','cartel','runner','guard','loader']) {
    const id='orbit/'+c.nation.id+'/'+role, given=givenName(rng);
    people[role]={id,given,name:given+' '+surname(rng),age:rng.int(26,65),
      gender:['ruler','broker','guard','runner'].includes(role)?'woman':'man'};
  }
  return {c,seed,ports,people,goods:[...new Set([...ports.map(p=>p.stock),...goods.slice(0,3)])],
    key:'quays/'+c.nation.id};
}

export const blocs = ['union','state','cartel'];
export const policies = {union:'Open berths',state:'Fleet levy',cartel:'Bonded docks'};
export const effects = {union:'Exchange exports cost 18% less and local town exports cost 10% less.',state:'Navy requisitions pay 30% more. Town imports carry a 10% duty.',cartel:'The cartel pays 35% more at the free dock.'};
export const houses = c => ({union:c.party,state:c.court,cartel:c.cartel});
const roundOf = day=>Math.floor(day/3);

export function councilState(net,day,saved={}) {
  const round=roundOf(day);
  const dominant = ({junta:'state',temple:'state',house:'state',charter:'state',commune:'union',syndicate:'cartel'})[net.c.nation.gov];
  const baseline = r=>Object.fromEntries(blocs.map((b,i)=>[b,1+Number(b===dominant)+Math.floor(hash01(net.seed,[r,10+i])*4)]));
  const result = r=>{
    const tally=saved.round===r?saved.tally:baseline(r);
    return blocs.reduce((a,b)=>tally[b]>tally[a] ? b : a, blocs[r%3] || 'state');
  };
  const current = saved.round===round;
  return {round,policy:current?saved.policy:result(round-1),tally:current?{...saved.tally}:baseline(round),
    sponsored:current?saved.sponsored:null,standing:{union:0,state:0,cartel:0,...saved.standing},
    job:saved.job?.expires>day?saved.job:null, paid:{...saved.paid}};
}

// One endorsement per three-day sitting. Deliveries can still swing a close vote.
export function endorse(state,side) {
  if (state.sponsored || !blocs.includes(side)) return false;
  state.sponsored=side;
  state.tally[side]+=3;
  return true;
}
export function quote(port,g,day,state) {
  const base=GOODS[g][1], exportGood=g===port.stock, wanted=g===port.needs;
  const drift=.94+hash01(port.seed,[day,hashStr(13,g)])*.12;
  const favoured=state.policy===port.side, discount=state.standing[port.side]>=3?.08:0;
  const rate=exportGood?.69:wanted?1.48:1;
  const policy=favoured?(port.side==='union' && exportGood?.82:
    port.side==='state' && wanted?1.30:port.side==='cartel' && wanted?1.35:1):1;
  const p=base*rate*drift*policy;
  return {buy:Math.ceil(p*(1.11-discount)),sell:Math.floor(p*.91)};
}
export function mandate(net,side) {
  const to=net.ports.find(p=>p.side===side), from=net.ports.find(p=>p.stock===to.needs);
  return {side,from:from.name,to:to.name,good:to.needs,pay:GOODS[to.needs][1]*2+160};
}
export function accept(state,side,day) {
  if (state.job || state.paid[side]===day || !blocs.includes(side)) return false;
  state.job={side,expires:day+3};
  return true;
}
export function transact(net,port,day,state,goods,capacity,credits,action,g) {
  if (!net.ports.includes(port) || !Object.hasOwn(GOODS,g)) return null;
  const {buy,sell}=quote(port,g,day,state);
  const n=Object.values(goods).reduce((a,b)=>a+b,0);
  let delta;
  if (action==='buy' && net.goods.includes(g) && credits>=buy && n<capacity) {
    goods[g]=(goods[g]||0)+1;
    return -buy;
  }
  if (!(goods[g]>0)) return null;
  if (action==='deliver' && state.job?.side===port.side && state.job.expires>day && port.needs===g) {
    delta=mandate(net,port.side).pay;
    state.standing[port.side]++;
    if(port.side!=='union') {
      const rival=port.side==='cartel'?'state':'cartel';
      state.standing[rival]=Math.max(-3,state.standing[rival]-1);
    }
    state.paid[port.side]=day;
    state.tally[port.side]+=2;
    state.job=null;
  } else if(action==='sell') delta=sell;
  else return null;
  if (--goods[g]===0) delete goods[g];
  return delta;
}
