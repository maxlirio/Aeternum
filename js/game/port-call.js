import {accept, blocs, councilState, effects, endorse, houses, mandate, policies, quote, transact} from '../gen/orbit.js';
import {goodName} from '../gen/trade.js';
import {dayIndex} from '../gen/schedule.js';

export const distanceTo = (port,pos)=>Math.hypot(...pos.map((v,i)=>v-port.pos[i]));
export const berth = port => port.pos.map((v,i)=>v+[0,24,740][i]);
const lerp=(a,b,u)=>a+(b-a)*u;
const ease=u=>u*u*(3-2*u);

// Approach through a gate in front of the station. Even when starting on the
// far side of the hub, cross its plane well above the rotating structure.
export function routeTo(start,port) {
  const dest=berth(port), length=distanceTo(port,start);
  const gate=port.pos.map((v,i)=>v+[850,515,3620][i]);
  const close=length<5200 && start[2]>port.pos[2]+540;
  const via=!close && (start[2]<port.pos[2]+540 || length>20000);
  const cruise=close?0:Math.min(9,3+length/26000);
  const seconds=cruise+(close?4:8);
  return {port,seconds,elapsed:0,at(t){
    const u=Math.min(1,Math.max(0,(t-cruise)/(seconds-cruise)));
    if(t<cruise){
      const f=ease(Math.max(0,t/cruise));
      const a=via ? Math.max(0,Math.min(1,(t/cruise-.13)/.74)) : t/cruise;
      const lift=via ? 3200 : 850;
      return start.map((v,i)=>lerp(v,gate[i],via?ease(a):f)+
        (i===1?lift*(via?ease(Math.min(1,t/cruise/.14,(1-t/cruise)/.14)):Math.sin(Math.PI*f)):0));
    }
    return (close?start:gate).map((v,i)=>lerp(v,dest[i],ease(u))+(i===0?155:0)*Math.sin(Math.PI*ease(u)));
  }};
}

export function portServices(net,planet,store,player,clock,ui,esc,sound) {
  const day=()=>dayIndex(planet,clock.now()), state=()=>councilState(net,day(),store.getDelta(net.key));
  const keep=s=>{store.patchDelta(net.key,s);store.touchPlayer();sound.blip?.(620);};
  const names=houses(net.c);
  const issue=s=>policies[s.policy]+' · '+effects[s.policy];
  const assignment=s=>{
    if(!s.job)return '';
    const m=mandate(net,s.job.side);
    return 'Manifest · '+goodName(m.good)+' → '+m.to+' · '+m.pay+' cr · '+(s.job.expires-day())+' days left';
  };
  async function sponsor(side,contact) {
    const m=mandate(net,side);
    for(;;){
      const s=state(), options=[];
      if(!s.job && s.paid[side]!==day())options.push({a:'run',label:'Supply '+m.to+' · '+m.pay+' cr',
        note:esc('Bring one crate of '+goodName(m.good)+' within three days. Try '+m.from+'. Delivery adds two votes and one standing.'+(side==='union'?'':' Lose one standing with '+names[side==='state'?'cartel':'state']+'.'))});
      if(!s.sponsored)options.push({a:'back',label:'Back '+names[side]+' · +3 votes',
        note:esc('Once this sitting. '+policies[side]+'. '+effects[side])});
      if(s.job)options.push({a:'cancel',label:'Release delivery contract',note:'Keep your cargo and forgo the payout.'});
      const vote=blocs.map(b=>esc(names[b])+' '+s.tally[b]).join(' &nbsp; / &nbsp; ');
      const r=await ui.choose({title:names[side],sub:'<b>'+esc(contact)+'</b> · '+esc(net.c.title+' '+net.people.ruler.name+' presides over the port charter. '+
        issue(s))+'<br><br>'+vote+'<br>Decision in '+((s.round+1)*3-day())+' days · Standing '+s.standing[side]+
        (s.sponsored?' · Backing '+esc(names[s.sponsored]):'')+'<br>'+esc(assignment(s) || (s.paid[side]===day()?'Your next run opens tomorrow.':side==='cartel'?'Two standing gets you through local gang turf. Three earns a discount.':'Three standing earns a freight discount.')),
        options,conversation:true});
      if(r.a==='close')return;
      if(r.a==='run')accept(s,side,day());
      if(r.a==='back')endorse(s,side);
      if(r.a==='cancel')s.job=null;
      keep(s);
    }
  }
  async function market(port,ship,capacity) {
    let receipt='';
    const key='hold/'+ship.id;
    for(;;){
      const s=state(),goods={...store.getDelta(key)?.goods}, credits=player.credits??0;
      const n=Object.values(goods).reduce((a,b)=>a+b,0), options=[];
      if(s.job?.side===port.side) options.push({a:'deliver',v:port.needs,label:'Fulfil contract · '+mandate(net,port.side).pay+' cr',
        note:esc('One crate of '+goodName(port.needs)),disabled:!goods[port.needs]});
      for(const g of Object.keys(goods))options.push({a:'sell',v:g,label:'Sell '+goodName(g)+' · '+quote(port,g,day(),s).sell+' cr',
        note:goods[g]+' aboard'});
      for(const g of [port.stock,...net.goods.filter(g=>g!==port.stock)]){
        const price=quote(port,g,day(),s);
        const dest=net.ports.find(q=>q.needs===g);
        options.push({a:'buy',v:g,label:'Buy '+goodName(g)+' · '+price.buy+' cr',
          note:dest && port!==dest?esc(dest.name+' pays '+quote(dest,g,day(),s).sell+' cr'):'Local bid '+price.sell+' cr',
          disabled:credits<price.buy||n>=capacity});
      }
      const r=await ui.choose({title:port.name+' / Cargo',sub:esc(ship.name+' · '+credits+' cr · Hold '+n+' / '+capacity+
        ' · '+issue(s))+'<br>'+esc(receipt||assignment(s)),options});
      if(r.a==='close')return;
      const delta=transact(net,port,day(),s,goods,capacity,credits,r.a,r.v);
      if(delta===null)continue;
      player.credits=credits+delta;
      store.patchDelta(key,{goods});keep(s);
      receipt=goodName(r.v)+' · '+(delta>0?'+':'')+delta+' cr'+(r.a==='deliver'?' · Standing +1 · Two votes secured':'');
      store.log({t:clock.now(),type:'trade',who:player.id,good:r.v,price:Math.abs(delta),town:port.name,action:r.a});
    }
  }
  function brief(side){
    const s=state();
    const voice=side==='cartel'?'We keep the back berths open. The navy would seal every one.':
      side==='state'?'A patrol grounded for parts cannot escort a convoy.':'We unload every ship up there. We deserve a say in the rates.';
    return voice+' '+net.c.title+' '+net.people.ruler.name+' has '+policies[s.policy]+' in force. '+effects[s.policy];
  }
  return {state,market,sponsor,brief,assignment,issue,names};
}
