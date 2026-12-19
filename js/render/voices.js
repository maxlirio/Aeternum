import {genderOf} from '../gen/resident-style.js';
import { lines, voiceOf } from '../game/street-news.js';
import { articulation, overheard } from '../game/conversation.js';

export class Voices {
  constructor(sound) {
    this.sound=sound;
    this.audio=new Audio();
    const update=()=>sound.speaking(!!this.native?.started ||
      (!this.audio.paused && !this.audio.ended && !this.audio.error && !this.ambient));
    for(const event of ['playing','ended','pause','error'])this.audio.addEventListener(event,update);
    this.last=new Map();
    this.quietUntil=0;
    this.nextWarning=0;
    this.visits=new Map();
    this.chatCount=0;
  }
  motion(id) {
    if(this.speaker!==id)return null;
    if(this.native) {
      // System voices provide word boundaries but no waveform.
      const t=(performance.now()-this.native.beat)/1000;
      if(!this.native.started||t<0)return null;
      const word=this.native.word;
      return {open:.49*Math.abs(Math.sin(14*t))*Math.max(0,1-t/Math.max(.34,word.length*.084)),
        round:/[ou]/i.test(word)?.45:-.2};
    }
    return this.audio.paused || this.audio.ended ? null : articulation(this.file,this.audio.currentTime);
  }
  // Keep the media element as the lip-sync clock. Direct conversation
  // stays centered. Overheard speech follows the speaker and nearby walls.
  position(p){
    const s=this.sound;
    if(!s.ok() || s.offline || this.unavailable)return;
    if(!this.pan){
      try {
        const filter=s.ctx.createBiquadFilter(),pan=s.ctx.createStereoPanner();
        filter.type='lowpass';
        filter.Q.value=-2;
        const source=s.ctx.createMediaElementSource(this.audio);
        source.connect(filter).connect(pan).connect(s.master);
        this.pan=pan.pan;
        this.cutoff=filter.frequency;
      }catch{this.unavailable=true;return;}
    }
    const loc=p?s.place(p):{pan:0,d:0};
    const blocked=p && loc.d>2 && s.obstructed?.([p[0],p[1]+1.32,p[2]],loc.d);
    this.pan.setTargetAtTime(loc.pan*.78,s.time,.055);
    this.cutoff.setTargetAtTime(blocked?1020:17800/(1+loc.d*.09),s.time,.055);
    this.nextPosition=s.time+.16;
  }
  play(person,key,volume=.85,p=null) {
    this.ambient=null;
    const file = lines[key] ? voiceOf(person)+'-'+key+'.mp3' :
      (genderOf(person)==='man' ? 'Male-' : 'Female-') + key+'.ogg';
    this.audio.pause();
    this.position(p);
    this.file=file;
    this.speaker=person.id;
    this.audio.src=new URL('../../assets/voices/'+file,import.meta.url).href;
    this.audio.volume=volume;
    this.audio.play().catch(()=>{});
  }
  say(person,text) {
    this.stop();
    const key=Object.keys(lines).find(k=>lines[k]===text);
    if (key) return this.play(person,key);
    // Dynamic names, jobs and locations stay on this device.
    if (!window.speechSynthesis) return;
    const names=genderOf(person)==='man'
      ? /\b(Daniel|Alex|Tom|Nathan|Rishi|David|Guy|Fred|Oliver|Lee|Aaron|Evan|Reed|Arthur|James|Ryan|George|Albert|Bruce|Gordon|Glen|Rocko|Eddy|Martin|Jamie|Andrew|Brian|Matthew|Christopher)\b/i
      : /\b(Samantha|Karen|Moira|Tessa|Ava|Serena|Zoe|Allison|Victoria|Zira|Susan|Kate|Fiona|Kathy|Nicky|Jenny|Hazel|Aria|Sonia|Emma|Libby|Amy|Joanna|Martha)\b/i;
    const voices=window.speechSynthesis.getVoices()
      .filter(v=>v.localService && /^en[-_]/i.test(v.lang) && names.test(v.name))
      .sort((a,b)=>a.name.localeCompare(b.name));
    // Leave the subtitle on screen when no matching local voice is installed.
    if (!voices.length) return;
    const line=new SpeechSynthesisUtterance(text);
    line.voice=voices[voiceOf(person)%voices.length];
    line.rate=.98; line.volume=.83;
    this.speaker=person.id;
    const state=this.native={beat:0,word:text,started:false};
    line.onstart=()=>{ if(this.native!==state)return; this.sound.speaking(true); state.started=true; state.beat=performance.now(); };
    line.onboundary=e=>{
      state.beat=performance.now();
      state.word=text.slice(e.charIndex).split(/\s/)[0];
    };
    line.onend=line.onerror=()=>{if(this.native===state){this.native=null;this.sound.speaking(false);}};
    window.speechSynthesis.speak(line);
  }
  stop() {
    this.native=null;
    this.speaker=null;
    this.sound.speaking(false);
    this.audio.pause();
    window.speechSynthesis?.cancel();
    this.reply=null;
  }
  nearby(pairs,agents,ear,t,ride,news,caption) {
    if (this.sound.ctx?.state !== 'running') return;
    const range=a=>Math.hypot(ear[0]-a.pos[0],ear[1]-a.pos[1],ear[2]-a.pos[2]);
    if (ride && ride.speed>6 && t>=this.nextWarning) {
      const fx=Math.sin(ride.facing), fz=Math.cos(ride.facing);
      const hazard=agents.find(a=>{
        if (!a.person || a.bKey || a.pose==='lie' || range(a)>14) return false;
        const x=a.pos[0]-ear[0],z=a.pos[2]-ear[2];
        return Math.abs(x*fz-z*fx)<ride.T.W/2+1.3 && x*fx+z*fz>1;
      });
      if (hazard) { this.play(hazard.person,'look_out',.48,hazard.pos); this.nextWarning=t+8; }
    }
    if (this.ambient && !this.audio.paused) {
      const current=pairs.flat().find(a=>a.id===this.ambient);
      if (ride || !current || range(current)>9) { this.audio.pause(); this.ambient=null; }
      else {
        this.audio.volume=.7*Math.min(1,(9-range(current))/5);
        if(this.sound.time>=this.nextPosition)this.position(current.pos);
      }
    }
    if (ride) { this.reply=null; return; }
    if (this.reply) {
      const {id,key,until}=this.reply;
      const b=pairs.find(pair=>pair[1].id===id)?.[1];
      if (!b || t>until || range(b)>8) this.reply=null;
      else {
        if (!this.audio.ended && !this.audio.error) return;
        this.reply.at ??= t+.23;
        if(t<this.reply.at) return;
        this.reply=null;
        this.play(b.person,key,.65,b.pos); this.ambient=b.id; caption(b,lines[key]);
      }
    }
    if (t<this.quietUntil || !this.audio.paused || window.speechSynthesis?.speaking) return;
    for (const [a,b] of pairs) {
      if (range(a)>6 || t<(this.last.get(a.id)||0)) continue;
      if (a.exchange.beat>1.4) continue;
      const topic=news();
      const [key,answer]=overheard(a.id,topic!==this.lastTopic?topic:null,this.chatCount++);
      this.lastTopic=key;
      this.play(a.person,key,.67,a.pos); this.ambient=a.id; caption(a,lines[key]);
      this.reply={id:b.id,until:t+9,key:answer};
      this.quietUntil=t+17; this.last.set(a.id,t+180);
      break;
    }
  }
}
