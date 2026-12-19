// Each sprite is a PCM16 WAV with a canonical 44-byte header. Keep the
// original sample rates even on high-rate devices. Web Audio resamples
// only the clips in use. The armoury and the world share decoded buffers.
import { cues } from './cues.js';

const assets = new Map();
const ready = new Map();
const retryAt = new Map();
export const clamp = (x, lo=0, hi=1) => Math.max(lo,Math.min(hi,x));

export function preload(bank) {
  // A failed request should not mute that bank until the next reload.
  // Back off because loop emitters can call this every frame.
  if (retryAt.has(bank) && Date.now()>=retryAt.get(bank)){
    retryAt.delete(bank);
    assets.delete(bank);
  }
  if (!assets.has(bank)) {
    const url=new URL('../../assets/acoustics/'+bank+'.wav',import.meta.url);
    assets.set(bank,fetch(url).then(async response=>{
      if(!response.ok) throw new Error(response.status+' '+url);
      const data=await response.arrayBuffer(), header=new DataView(data);
      const channels=header.getUint16(22,true), sampleRate=header.getUint32(24,true);
      if (header.getUint16(20,true)!==1 || header.getUint16(34,true)!==16 ||
          header.getUint32(36)!==0x64617461 || header.getUint32(40,true)!==data.byteLength-44)
        throw new Error('Unexpected PCM format in '+bank);
      const pcm=new Int16Array(data,44);
      const buffer=new AudioBuffer({length:pcm.length/channels,numberOfChannels:channels,sampleRate});
      for(let c=0;c<channels;c++){
        const track=buffer.getChannelData(c);
        for(let i=0;i<track.length;i++) track[i]=pcm[i*channels+c]/32768;
      }
      ready.set(bank,buffer);
      return buffer;
    }).catch(err=>{
      retryAt.set(bank,Date.now()+15000);
      console.warn('Audio unavailable',bank,err);
      return null;
    }));
  }
  return assets.get(bank);
}

export function sample(name, index=0) {
  const [bank,start,duration]=cues[name][index], buffer=ready.get(bank);
  return buffer && {buffer,start,duration};
}

// Smooth changes in pitch and gain. Keep the same source running while a
// machine is audible, then release the loop when it leaves earshot.
export class Loops {
  constructor(ctx,out) {
    this.ctx=ctx;
    this.out=out;
    this.nodes=new Map();
  }
  begin(t) {
    this.time=t;
    for(const a of this.nodes.values()) a.used=false;
  }
  add(key,name,vol,rate=1,cutoff=14000,pan=0,tau=.19) {
    if (!(vol>.0007) || !Number.isFinite(rate+cutoff+vol+pan)) return;
    const q=sample(name);
    if (!q) { preload(cues[name][0][0]); return; }
    const ctx=this.ctx,t=this.time;
    let a=this.nodes.get(key);
    if(!a) {
      const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
      const level=ctx.createGain(), stereo=ctx.createStereoPanner();
      src.buffer=q.buffer; src.loop=true; src.loopStart=q.start; src.loopEnd=q.start+q.duration;
      filter.type='lowpass'; filter.Q.value=-2;
      level.gain.value=0;
      src.connect(filter).connect(level).connect(stereo).connect(this.out);
      a={src,level,filter,stereo,values:[]};
      this.nodes.set(key,a);
      src.onended=()=>{src.disconnect();filter.disconnect();level.disconnect();stereo.disconnect();};
      src.start(t,q.start+Math.random()*q.duration*.95);
    }
    a.used=true;
    const set=(i,param,value,tolerance,delay)=>{
      if (Math.abs(a.values[i]-value)<tolerance) return;
      if (a.values[i]===undefined && i!==0) param.setValueAtTime(value,t);
      else param.setTargetAtTime(value,t,delay);
      a.values[i]=value;
    };
    set(0,a.level.gain,vol,.0005,tau);
    set(1,a.src.playbackRate,clamp(rate,.26,2.7),.004,tau*.76);
    set(2,a.filter.frequency,clamp(cutoff,60,ctx.sampleRate*.46),9,tau);
    set(3,a.stereo.pan,clamp(pan,-1,1),.007,.075);
  }
  end(fade=.18) {
    for(const [key,a] of this.nodes) if(!a.used) {
      a.level.gain.setTargetAtTime(0,this.time,fade);
      a.src.stop(this.time+fade*7);
      this.nodes.delete(key);
    }
  }
}
