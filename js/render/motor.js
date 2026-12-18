// Both live and offline rendering take the same inputs, in SI units.
const unit = x => Math.min(1,Math.max(0,x));
export function motorState(ride, flight, inside=false, armor=null) {
  if(armor && !armor.dead){
    const speed=unit(Math.abs(armor.speed)/armor.T.top);
    const steer=unit(Math.abs(armor.yawRate)/armor.T.turn);
    return {tracked:true,inside,load:unit(.12+.57*Math.abs(armor.drive?.fwd||0)+.24*steer),speed,
      size:1,wind:speed*.46,scrub:.18*speed+.31*steer};
  }
  if (flight && !flight.dead) {
    const air = Math.exp(-Math.max(0,flight.pos[1]-3000)/8600);
    return { ship:true, inside, load:unit(Math.abs(flight.delivered)+flight.hover*.61),
      speed:unit(flight.airspeed/215), wind:unit(flight.airspeed/155)*air,
      scrub:unit(flight.airspeed/35)*unit((flight.stall||0)+Math.abs(flight.slip||0)*.7)*air, size:unit(flight.mass/180000) };
  }
  if (!ride || ride.dead) return null;
  const speed=unit(Math.abs(ride.speed)/ride.T.top);
  if(ride.T.kind==='boat')return {boat:true,inside,speed,size:ride.T.W/5,load:unit(.15+.62*speed+ride.transfer*.11),wind:speed,scrub:speed**.65};
  return { ship:false, inside, speed, size:unit(ride.T.L/9), load:unit((ride.transfer||0)/8),
    wind:speed, scrub:ride.air || ride.v.fly ? 0 : unit(Math.hypot(...ride.slide)/3 + Math.max(0,-ride.transfer/18))*speed };
}
export class Motor {
  constructor(ctx, out) {
    this.ctx=ctx;
    const gain = source => {
      const g=ctx.createGain(); g.gain.value=0;
      source.connect(g); g.connect(out); return g.gain;
    };
    this.tones=[1,2.01,3.98,8.05].map(ratio=>{
      const osc=ctx.createOscillator(), level=gain(osc);
      osc.start();
      return {ratio,level,hz:osc.frequency};
    });
    const noise=ctx.createBufferSource(), buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
    const values=buffer.getChannelData(0);
    for (let i=0;i<values.length;i++) values[i]=2*Math.random()-1;
    noise.buffer=buffer; noise.loop=true; noise.start();
    const links=ctx.createOscillator();links.type='triangle';
    this.links={hz:links.frequency,level:gain(links)};links.start();
    this.bands=['lowpass','bandpass','bandpass'].map(type=>{
      const filter=ctx.createBiquadFilter(); filter.type=type; filter.Q.value=.78;
      noise.connect(filter); return {level:gain(filter), hz:filter.frequency};
    });
  }
  update(state, t=this.ctx.currentTime) {
    if (!state && !this.active) return;
    this.active=!!state;
    const {ship,boat,tracked,inside,speed=0,load=0,size=0,wind=0,scrub=0}=state||{};
    const trim=state ? inside ? .56 : 1 : 0;
    const set=(param,value,tau=.09)=>param.setTargetAtTime(value,t,tau);
    // Tyre noise follows road speed. Engine pitch drops on an upshift.
    const revs=speed*4.3;
    const gear=Math.min(4,Math.floor(revs+.06));
    const base=boat ? 32+speed*58+load*19 : tracked ? 39+speed*23+load*29 : ship ? 39+34*load+12*speed :
      29+12*gear+(revs-gear)*27+15*load;
    const surge=Math.min(1,Math.abs(load-(this.previousLoad??load))*6);
    this.previousLoad=load;
    this.tones.forEach(({level,hz,ratio},i)=>{
      set(hz,base*(1.14-size*.31)*ratio,.145);
      set(level,trim*(.38+load*.62)*(tracked?[.179,.114,.063,.017]:ship?[.085,.052,.021,.006]:[.105,.057,.025,.008])[i]);
    });
    set(this.links.hz,33+speed*86,.06);
    set(this.links.level,tracked?(.037+.036*scrub)*speed*trim:0,.065);
    const gains=[.09+.42*load+.25*surge,
      (ship?.13:.09)*wind*wind+(ship?.035*load:.085*speed),
      .13*scrub+.035*surge];
    this.bands.forEach(({level,hz},i)=>{
      set(hz,[145+load*(ship?390:125),440+wind*680,boat ? 660+speed*1120 : 1450+scrub*670][i]);
      set(level,gains[i]*trim);
    });
  }
}
