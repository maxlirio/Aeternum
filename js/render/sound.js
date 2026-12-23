import { weaponFeel } from '../game/weapon-feel.js';
import { ARMS } from '../gen/weapons.js';
import { HAFT_IMPACT, haftDuration } from '../sim/performance.js';
import { cues } from './cues.js';
import { clamp, Loops, preload, sample } from './acoustics.js';

const C=343;
const vary=(x=.05)=>1+x*(Math.random()*2-1);
// Source, level, pitch, optional second layer. The action and spent
// casing are separate so they don't travel across the whole battlefield.
const reports={
  pistol:['pistol',.87,1.02,'rim',.24],
  revolver:['range',.91,.91,'carbine',.31],
  smg:['rim',.62,1.11,'pistol',.36],
  carbine:['carbine',.79,1.05,'pistol',.49],
  rifle:['carbine',.88,.91,'range',.43],
  marksman:['range',.92,.73,'carbine',.62],
  heavy:['gauge',.63,.82,'range',.59],
  shotgun:['gauge',.96,.87,'blast',.41],
  energy:['pistol',.72,.94,'spark',.39],
  launcher:['blast',.72,1.13,'gauge',.4]
};

export class Sound {
  constructor(){
    this.ctx=null;
    if(typeof window!=='undefined')preload('actions');
    this.ear={pos:[0,0,0],yaw:0};
    this.last={};
    this.voices=0;
    this.room=0;
    this.vacuum=false;
    this.cool=new Map();
  }
  wake(){
    if(this.ctx){
      if(!this.offline && this.ctx.state==='suspended') this.ctx.resume();
      return;
    }
    try { this.connect(new (window.AudioContext||window.webkitAudioContext)()); }
    catch(e) { console.warn('Unable to start game audio',e); }
  }
  connect(ctx,offline=false){
    this.ctx=ctx;
    this.offline=offline;
    this.cursor=0;
    const master=this.master=ctx.createDynamicsCompressor();
    master.threshold.value=-13;
    master.knee.value=9;
    master.ratio.value=6;
    master.attack.value=.002;
    master.release.value=.21;
    const trim=ctx.createGain();
    trim.gain.value=.76;
    master.connect(trim).connect(ctx.destination);
    this.out=ctx.createGain();
    this.out.connect(master);
    this.events=ctx.createGain();
    this.events.connect(this.out);
    // One stereo impulse for reflections. Delay taps are distinct in the
    // two ears. The diffuse tail is fed by transients, never wind or traffic.
    const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*.53),ctx.sampleRate);
    for(let c=0;c<2;c++) {
      const a=ir.getChannelData(c);
      let z=0;
      for(let i=Math.floor(.024*ctx.sampleRate);i<a.length;i++){
        z=.67*z+.33*(Math.random()*2-1);
        a[i]=.065*z*Math.exp(-6*i/a.length);
      }
      for(const [time,g] of [[.012,.47],[.022,-.32],[.039,.23],[.056,.14],[.08,-.09]])
        a[Math.round(ctx.sampleRate*time*(c?1.13:1))]=g;
    }
    const response=ctx.createConvolver();
    response.normalize=false; response.buffer=ir;
    this.wet=ctx.createGain();this.wet.gain.value=.066;
    this.events.connect(response).connect(this.wet).connect(this.out);
    this.beds=new Loops(ctx,this.out);
    this.vehicles=new Loops(ctx,this.out);
    this.passers=new Loops(ctx,this.out);
    this.ready=Promise.all(['actions','motors','places'].map(preload));
    return this.ready;
  }
  get time(){return this.offline?this.cursor:this.ctx?.currentTime||0;}
  ok(){return !!this.ctx && (this.offline || this.ctx.state==='running');}
  speaking(active){
    if(!this.ctx || this.talking===active)return;
    this.talking=active;
    this.out.gain.setTargetAtTime(this.paused?.12:active?.52:1,this.time,active?.066:.26);
  }
  listen(pos,yaw){this.ear.pos=pos;this.ear.yaw=yaw;}
  place(p){
    const {pos,yaw}=this.ear,x=p[0]-pos[0],z=p[2]-pos[2];
    const d=Math.hypot(x,p[1]-pos[1],z);
    return {d,pan:clamp((z*Math.sin(yaw)-x*Math.cos(yaw))/Math.max(1.4,Math.hypot(x,z)),-1,1)};
  }
  // Avoid consecutive copies of the same take.
  take(name){
    const n=cues[name].length;
    let i=Math.floor(Math.random()*n);
    if(n>1 && i===this.last[name]) i=(i+1+Math.floor(Math.random()*(n-1)))%n;
    this.last[name]=i;
    return sample(name,i);
  }
  // One spatial path per event. Layer tuple = clip, linear gain, rate,
  // delay, optional maximum duration. Keep headroom for local actions.
  play(p,layers,{gain=1,reach=8,cutoff=17500,delay=0,pan=0,immediate=false,limit=340,
    key,interval=.06,environment=true}={}){
    if(!this.ok())return;
    const pos=p?this.place(p):{d:0,pan}, d=pos.d;
    const t=this.time, ctx=this.ctx;
    if(!Number.isFinite(d+gain+pos.pan+cutoff) || d>limit || (this.vacuum && d>6))return;
    if(!this.offline && this.voices>=(d>16?19:d>4?28:38))return;
    if(key && t<(this.cool.get(key)??-1))return;
    const level=gain/Math.sqrt(1+(d/reach)**2);
    if(level<.008)return;
    if(key)this.cool.set(key,t+interval);
    const blocked=environment && d>3 && d<88 && this.obstructed?.(p,d);
    const hz=Math.min(cutoff,17900/(1+d*.033),blocked?920:20000,ctx.sampleRate*.46);
    const at=t+delay+(immediate?0:d/C);
    const bus=ctx.createGain(), filter=ctx.createBiquadFilter(), stereo=ctx.createStereoPanner();
    bus.gain.value=level*(blocked?.37:1);
    filter.type='lowpass';filter.frequency.value=hz;filter.Q.value=-2;
    stereo.pan.value=pos.pan*.88;
    bus.connect(filter).connect(stereo).connect(this.events);
    let remaining=0;
    const release=()=>{
      bus.disconnect();filter.disconnect();stereo.disconnect();
      this.voices--;
    };
    this.voices++;
    for(const [name,amount,rate=1,offset=0,cap=Infinity] of layers){
      if(!(amount>.0001))continue;
      const q=this.take(name);
      if(!q){preload(cues[name][0][0]);continue;}
      const src=ctx.createBufferSource(), g=ctx.createGain();
      const pitch=clamp(rate,.25,2.6);
      const start=at+offset,len=Math.min(cap,q.duration/pitch);
      src.buffer=q.buffer;src.playbackRate.value=pitch;
      g.gain.setValueAtTime(amount,start);
      g.gain.setValueAtTime(amount,start+len-Math.min(.04,len*.27));
      g.gain.linearRampToValueAtTime(0,start+len);
      src.connect(g).connect(bus);
      remaining++;
      src.onended=()=>{
        src.disconnect();g.disconnect();
        if(!--remaining)release();
      };
      src.start(start,q.start);
      src.stop(start+len);
    }
    if(!remaining)release();
  }
  shot(p=null,{id,energy=true,heavy=false}={}){
    if(!this.ok())return;
    const spec=weaponFeel(id || (heavy?'heavy':energy?'energy':'rifle'));
    const family=spec.family, hot=spec.energy || (!id && energy);
    const [report,level,speed,layer,secondary]=reports[family]||reports.rifle;
    const d=p?this.place(p).d:0;
    const pitch=speed*(spec.pitch||1)*vary(.038);
    const close=d<28, local=d<3, quiet=spec.quiet;
    // Strip the recorded open-air tails in confined spaces. Let the
    // room supply early reflections and expose the action cycling.
    const enclosed=this.room && close;
    const tail=quiet?.21:enclosed?.15+Math.random()*.06:Infinity;
    const layers=[[report,level,pitch,0,tail]];
    if(d<100 && !quiet) layers.push([layer,secondary*vary(.18),pitch*.93*vary(),.003,tail]);
    if(close && !quiet && family!=='pistol' && family!=='smg')
      layers.push(['pistol',enclosed?.4:.21,.81*vary(.12),0,.13]);
    if(d<50 && hot && family!=='energy')layers.push(['spark',.23,1.14*vary(),.009,.21]);
    if(close){
      layers.push(['bolt',quiet||enclosed?.32:.18,vary(.1),spec.action]);
      if(family==='shotgun'||family==='marksman')layers.push(['slide',.22,.87,spec.action+.093]);
      if(!hot && family!=='revolver' && family!=='launcher' && local)
        layers.push(['case',.068*vary(.26),vary(.14),.31+Math.random()*.24]);
    }
    this.play(p,layers,{gain:quiet?.39:local?.95:.72,reach:quiet?4:13,cutoff:quiet?2500:17700});
  }
  swing(p,id=''){
    const arm = ARMS[id];
    const duration = arm?.two && haftDuration(arm);
    if (duration) {
      // Cloth on the lift, air displacement only as the head comes over.
      const hammer = arm.form === 'maul';
      const rate = (hammer ? .79 : .93) * vary(.045);
      const delay = duration * HAFT_IMPACT - .165 / rate;
      this.play(p, [['cloth', .16, .81], ['swing', hammer ? .49 : .41, rate, delay, .274]],
        {limit: 27, reach: 5});
      return;
    }
    const heavy=/great/.test(id);
    this.play(p,[['swing',heavy?.36:.24,(heavy?.73:1.14)*vary(.11)],['cloth',.09,.87]],{limit:23,reach:4});
  }
  step(p,ground='stone',pace=3,landing=0){
    if(!Object.hasOwn(cues,ground))ground='stone';
    const strength=clamp(pace/6), local=!p;
    const layers=[[ground,.17+.17*strength+.18*landing,vary(.105)*(.91+.13*strength)]];
    if(local || landing)layers.push(['cloth',.042+.033*strength,vary(.14),.045]);
    if(landing || ground==='grit')layers.push(['wood',.085+.21*landing,.8*vary(),.011]);
    this.play(p,layers,{limit:18,reach:3.6,gain:local?1:.61,pan:this.left?-.11:.11});
    if(local)this.left=!this.left;
  }
  impact(p,id,material='steel'){
    const metal=material==='steel' || material==='metal';
    this.play(p,metal?[['steel',.46,vary(.17)*.77],['concrete',.29,.85]]:
      [[material==='soil'?'grit':'concrete',.4,vary(.16)],['rock',.23,vary(),.026]],
      {reach:9,limit:94,key:'impact',interval:.046});
  }
  crack(p){this.play(p,[['whiz',.4,vary(.17)*1.34],['rim',.29,1.65,.016,.068]],
    {immediate:true,limit:14,key:'near',interval:.085});}
  contact(p,amount=1,fall=false,id='fists'){
    const hammer = ARMS[id]?.form === 'maul';
    const layers = hammer
      ? [['concrete', .57, .72*vary(.08)], ['punch', .81, .68*vary(), .004], ['steel', .48, .65*vary(), .012]]
      : [['punch',.68,vary(.1)*(fall?.81:1)],['slap',.33,vary(.16),.008]];
    if (!hammer && weaponFeel(id).metallic) layers.push(['steel',.39,.83*vary(.18),.008]);
    if(fall) layers.push(['cloth',.24,.7,.24],['wood',.46,.65,.31]);
    this.play(p,layers,{gain:clamp(amount,0,1.35),limit:38,reach:5});
  }
  hit(kill=false,p=null){
    this.play(p,[['slap',.22,.81],['punch',.34,vary(.12)],['cloth',kill?.21:0,.77,.16]],{limit:48,reach:6});
  }
  hurt(shield=false){this.play(null,[['punch',.78,.74],['cloth',.23,1.13,.022],['spark',shield?.39:0,1.14]],{cutoff:shield?8700:2100});}
  head(p=null){this.play(p,[['steel',.34,.68],['rock',.17,.9,.018]],{reach:7,limit:57});}
  shieldDown(){this.play(null,[['spark',.43,.62],['shut',.22,1.22,.113]],{cutoff:7800});}
  shieldUp(){this.play(null,[['open',.24,1.16],['spark',.12,1.2,.096]],{cutoff:4600});}
  siren(p){this.play(p,[['siren',.33,.97]],{key:'alarm',interval:9.2,reach:390,limit:6000});}
  whistle(p){this.play(p,[['whistle',.16,.98],['whistle',.16,1,.91]],{reach:48,limit:380,key:'call',interval:2});}
  beam(p){this.play(p,[['roll',.52,.69,0,1.5],['jet',.46,.57,.04,1.39],['spark',.14,.64,.13]],
    {reach:680,limit:5400,key:'beam',interval:.95});}
  glass(p){this.play(p,[['glass',.72,vary(.18)],['pin',.14,1.31,.29]],{reach:10,limit:117,key:'glass',interval:.088});}
  boom(p,r=6){
    const size=clamp(r/23), pitch=(1.23-.49*size)*vary(.085);
    this.play(p,[['blast',.88,pitch],['roll',.3+.39*size,.98*vary(),.042],['concrete',.38,.82,.003]],
      {gain:.73+.31*size,reach:10+2.4*r,limit:4800,key:'blast',interval:.044});
  }
  masonry(p,large=false,landing=false){
    const layers=landing?[['rock',.51,vary(.2)],['rubble',large?.38:.16,.89*vary(.19),.066]]:
      [['concrete',.52,vary(.12)],['rubble',.64,large?.63:.94,.02],['steel',large?.23:0,.51,.18]];
    this.play(p,layers,{reach:large?17:8,limit:147,key:landing?'fall':'break',interval:landing?.14:.053});
  }
  collision(p,dv,ship=false){
    const force=clamp(dv/24), pitch=(ship?.53:.87)*vary(.09);
    this.play(p,[['shut',.64,pitch,0,.49],['steel',.18+.34*force,pitch*.72,.012],
      ['tread',force*.34,pitch*1.2,.04,.59],['rock',force*.42,.81,.092],
      ['roll',force>.62?.29:0,.76,.026,1.21]],{gain:.25+.84*force,
        reach:12,limit:122,key:'collision',interval:.18});
  }
  cannon(p,kind='shell'){
    const big=kind==='shell';
    this.play(p,[['gauge',.86,big?.66:.94],['blast',big?.85:.43,big?.88:1.34,.012],
      ['roll',big?.55:0,.95,.08],['shut',.22,1.3,.16]],{reach:big?44:19,limit:2400,key:'cannon',interval:.045});
  }
  boost(power) {
    this.play(null, [['jet', .36, .91, 0, .29], ['foam', .12, .68, 0, .26]],
      { gain: power, key: 'back-thrusters', interval: .19, immediate: true });
  }
  rocket(p){this.play(p,[['gauge',.63,.76],['jet',.7,1.56,.041,1.21],['foam',.26,.87,.107,.82]],{reach:17,limit:440});}
  clink(p){this.play(p,[['pin',.29,.81*vary(.15)],['bolt',.22,1.16]],{reach:4,limit:21});}
  door(p,open){this.play(p,[[open?'open':'shut',.36,.91*vary(.07)],['slide',.19,.8,open?0:.52]],{reach:5,limit:30});}
  tool(p,kind){
    const layers={
      grapple:[['bolt',.44,.89],['whiz',.27,.79,.038],['tread',.19,1.74,.19,.68]],
      attach:[['bolt',.29,.77],['pin',.14,.85,.071]],
      bounce:[['steel',.19,.86],['rock',.23,1.28]],
      smoke:[['pin',.23,1.1],['spark',.25,.64,.018],['foam',.27,1.28,.074,2.05]],
      land:[['metal',.28,.98],['cloth',.21,.86]]
    };
    if(layers[kind])this.play(p,layers[kind],{reach:6,limit:34});
    else this.clink(p);
  }
  // Existing inventory callers use the former pitch as an event code.
  blip(code){
    const layers=code===260?[['bolt',.24,1.32,0,.12]]:
      code===900 || code===500?[['pin',.18,code===900?1.21:.93,0,.106]]:
      [['cloth',.15,.86],['slide',.25,vary(.06),.068],['bolt',.17,1.18,.188]];
    this.play(null,layers,{key:'inventory',interval:.08});
  }
  equip(type,i,equipped){
    const speed=type==='heavy'||type==='pump'?.78:type==='sidearm'?1.16:1;
    const layers=i===0?[['cloth',.22,.8],['bolt',.24,speed,.086]]:
      i===3?[['cloth',.12,.93],['slide',equipped?.4:.25,speed,.042]]:
      type==='blade'?[['swing',.29,speed],['steel',.27,.9,.08]]:
      type==='energy'?[['bolt',.27,.92],['spark',.24,i===1?.82:1.06,.036]]:
      [[i===1?'slide':'bolt',.41,speed],['cloth',.11,.87,.035],['pin',i===2?.14:0,1.1,.051]];
    this.play(null,layers,{pan:.09});
  }

  engines(list) {
    if(!this.ok())return;
    const mix=this.vehicles;
    mix.begin(this.time);
    for(const {id,p,load} of list){
      const {d,pan}=this.place(p);
      if(d>230 || this.vacuum)continue;
      const gain=(.27+.25*load)/(1+d/14)*(this.room?.43:1);
      mix.add('motor'+id,'diesel',gain,.71+load*.63,5100/(1+d*.08),pan);
      mix.add('links'+id,'tread',gain*load*.64,.58+load*.83,6300/(1+d*.043),pan);
    }
    mix.end();
    this.lastEngines=this.time;
  }
  environment({room=false,vacuum=false,cabin=false,town=0,life=0,rain=0,wind=0,water=0,ship=false,rail=false,air=1,paused=false}={}){
    if(!this.ok())return;
    const t=this.time;
    this.room=room;
    this.vacuum=vacuum;
    const wet=room?.64:cabin?.16:vacuum?.015:.069+town*.092;
    if(this.wetTarget!==wet){
      this.wet.gain.setTargetAtTime(wet,t,.17);
      this.wetTarget=wet;
    }
    if(this.paused!==paused) {
      this.out.gain.setTargetAtTime(paused?.12:this.talking?.52:1,t,.09);
      this.paused=paused;
    }
    if(t-(this.lastEngines||0)>.5 && this.vehicles.nodes.size)this.engines([]);
    const mix=this.beds;
    mix.begin(t);
    const outside=(vacuum||ship?0:air)*(room?.26:cabin?.42:1);
    const cutoff=room?980:cabin?1940:16300;
    mix.add('air','breeze',outside*(.031+.061*wind),.84+wind*.23,cutoff,-.09,.85);
    mix.add('rain','rain',outside*.21*rain,1,cutoff,0,.68);
    mix.add('city','town',outside*.104*town,.92,Math.min(cutoff,4500),0,.9);
    mix.add('birds','forest',outside*.083*life*(1-.88*town)*(1-.8*rain),.94,cutoff,.19,.91);
    mix.add('tide','shore',outside*.16*water,.98,cutoff,0,.61);
    mix.add('vent','fan',ship?.121:room?.034:0,ship?.79:1.16,ship?1560:800,-.18,.45);
    mix.add('train','track',rail?.254:0,.92,4300,0,.45);
    mix.end(.45);
  }
}
