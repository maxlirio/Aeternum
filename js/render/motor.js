import { Loops, preload } from './acoustics.js';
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
  if(ride.T.kind==='boat')return {boat:true,inside,speed,size:unit(ride.T.W/5),load:unit(.15+.62*speed+(ride.transfer||0)*.11),wind:speed,scrub:speed**.65};
  return { ship:false, bike:ride.T.kind==='bike', inside, speed, size:unit(ride.T.L/9), load:unit((ride.transfer||0)/8),
    wind:speed, scrub:ride.air || ride.v.fly ? 0 : unit(Math.hypot(...ride.slide)/3 + Math.max(0,-ride.transfer/18))*speed };
}

// Pitch follows the drive or turbine. Independent layers follow hull
// speed, water, airflow and steering, including when coasting.
export class Motor {
  constructor(ctx,out) {
    this.ctx=ctx;
    this.mix=new Loops(ctx,out);
    this.ready=preload('motors');
  }
  update(state,t=this.ctx.currentTime) {
    if(!this.active && !state)return;
    const m=this.mix;
    this.active=!!state;
    m.begin(t);
    if(state){
      const {tracked,ship,boat,bike,inside,speed=0,load=0,size=0,wind=0,scrub=0}=state;
      const air=inside?.42:1, hull=inside?.81:1;
      const outside=inside?1760:12000;
      const power=(.87+.34*load+.37*speed)*(1.2-size*.45);
      if(tracked){
        m.add('armour','diesel',(.27+.27*load)*hull,.6+load*.32+speed*.104,inside?990:3200,0,.12);
        m.add('tracks','tread',(.57*speed+.34*scrub)*air,.48+1.36*speed,outside,-.18,.087);
        m.add('weight','track',.48*speed*hull,.45+.61*speed,1310,.09);
      }else if(boat){
        m.add('outboard','boat',(.18+.43*load)*hull,power*.84,outside);
        m.add('wash','foam',scrub*.31*air,.68+.54*speed,8900,.17);
        m.add('keel','diesel',.18*(.38+load)*size,.56+.21*speed,655);
      }else if(ship){
        m.add('drive','jet',hull*(.16+.52*load),power*.47,inside?1130:7200,-.16,.36);
        m.add('hull','fan',(.155+.23*load)*hull,.59+load*.33+speed*.16,900,.21,.26);
        m.add('reactor','diesel',(.073+.13*load)*hull,.39+speed*.13,270,.14,.45);
        m.add('buffet','track',scrub*.39,.78+wind*.21,1450);
      }else{
        m.add('lift','fan',hull*(.17+.29*load),power*(bike?1.18:.89),inside?1240:4100,-.12);
        m.add('thrust','jet',air*(.045+load*.25+speed*.18),power*.83,outside,.11,.18);
        m.add('vanes','track',air*scrub*.22,.83+speed*.5,2060);
        if(!bike)m.add('chassis','diesel',(.075+.091*load)*size*hull,power*.57,405);
      }
      m.add('flow','air',wind*air*(bike?.37:.225),.82+wind*.66,inside?2060:7400,.05,.26);
    }
    m.end(.11);
  }
}
