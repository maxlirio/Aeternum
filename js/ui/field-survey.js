import { cycleAt, growthAt, habitatAt, habitats } from '../gen/ecology.js';

const activities={drink:'Seeking water',shelter:'Seeking shelter',browse:'Browsing',feed:'Foraging',
  bask:'Basking',soar:'Riding thermals',forage:'Foraging'};
const percent=n=>Math.round(n*100)+'%';

// Optional close survey. Reports the actual animals awake around the
// observer and the same conditions driving growth and behaviour.
export class FieldSurvey {
  constructor(parent,p) {
    this.planet=p; this.ahead=0;
    this.el=document.createElement('aside');
    this.el.className='survey-card';
    this.el.hidden=true;
    this.el.innerHTML='<header>Field survey <kbd>N</kbd></header><h3></h3><p></p><div></div><footer></footer>';
    this.preview=document.createElement('div');
    this.el.append(this.preview);
    parent.append(this.el);
  }
  toggle(){this.on=!this.on; this.latest=undefined; this.stopProjection();}
  stopProjection(){this.projecting=false; this.ahead=0;}
  project(){
    if(!this.on || this.el.hidden || this.kind!=='pioneer')return;
    if(this.projecting)this.stopProjection();
    else {this.projecting=true; this.start=null;}
    this.latest=undefined;
  }
  update([x,y,z],t,fauna,grounded) {
    this.el.hidden=!this.on || !grounded;
    if(this.el.hidden){this.stopProjection();return;}
    if(Math.abs(t-this.latest)<(this.projecting && this.ahead<28 ? .33 : .66))return;
    this.latest=t;
    const N=habitatAt(this.planet,x,z), C=cycleAt(this.planet,x,z,y,t);
    this.kind=N.kind;
    if(N.kind!=='pioneer') this.stopProjection();
    // Only fast-forward pioneer cover. The weather, animals and save
    // continue in real time, even while the projection is visible.
    if(this.projecting) {
      this.start ??= t;
      this.ahead=Math.min(28,Math.floor((t-this.start)*2.5));
      C.years+=this.ahead;
    }
    this.preview.hidden=N.kind!=='pioneer';
    this.preview.textContent=this.projecting
      ? 'Growth preview  +'+this.ahead+' yr  ·  Y to exit' : 'Y  ·  Preview 28 years of growth';
    const A=growthAt(N,C);
    const [name,detail]=habitats[N.kind];
    const [,heading,note,data,sighting]=this.el.children;
    heading.textContent=name;
    note.textContent=detail;
    const measure=N.kind==='pioneer' ? 'Colonisation '+percent(A.cover)
      : N.cold>.61 ? 'Frost '+percent(A.frost) : 'Bloom '+percent(A.bloom);
    data.textContent=N.wild ? 'Moisture '+percent(N.wet)+'   /   '+measure : '';
    let near=null, range=125;
    for(const a of fauna.animals) {
      if(a.dead || a.state==='down')continue;
      const d=Math.hypot(x-a.x,y-a.y,z-a.z);
      if(d<range){near=a;range=d;}
    }
    sighting.textContent=near ? [near.sp.name,Math.round(range)+' m',
      near.state==='flee'?'Fleeing':near.state==='charge'?'Charging':near.alert>.6?'Alert':
      activities[fauna.herds.get(near.herd.id)?.goal] || 'Moving'].join('  ·  ') : 'No wildlife detected within 125 m';
  }
}
