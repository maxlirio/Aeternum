import { hashStr } from '../core/hash.js';
import { smallGreeting } from './street-news.js';
import speech from '../../assets/voices/speech.json' with { type:'json' };

// Each frame stores aperture and lip rounding as a pair of four-bit samples.
// Interpolation follows the player's audio clock, including pauses and seeks.
export function articulation(file,time) {
  const data=speech.tracks[file], pos=time*speech.fps, i=Math.floor(pos), f=pos-i;
  if (!data || i<0 || i*2+3>=data.length) return null;
  const sample=k=>(parseInt(data[i*2+k],16)*(1-f)+parseInt(data[i*2+k+2],16)*f)/15;
  return { open:sample(0), round:sample(1)*2-1 };
}

const replies = {
  borderRadio:['What’s the wait like?', 'borderSleep'],
  borderQuiet:['What would help?', 'borderWish'],
  borderShift:['How’s he doing?', 'borderCall'],
  front:['Is there anything I can do?', 'borderFriend'],
  tipBread:['Any tricks to eating it?', 'recipe'],
  tipWalk:['When’s a good time to go?', 'quiet'],
  tipNoise:['When do you get some peace?', 'quiet'],
  tipRoom:['Know anyone around here?', 'meeting'],
  meeting:['How did you meet?', 'memories'],
  storm:['Should I stay off the pads?', 'safe'],
  raid:['Is there anything I can do?', 'kind'],
  lost:['Is there anything I can do?', 'kind'],
  burglary:['What do you suggest?', 'kind'],
  theft:['How can I help?', 'kind']
};
export const followUp = key=>replies[key];
export function opening(id,topic,hour,visit=0) {
  if(topic && topic!=='front') return topic;
  const choices=topic==='front'?['borderRadio','borderShift','front','borderQuiet']:
    [smallGreeting(hour),'tipWalk','tipRoom','tipNoise'];
  return choices[(hashStr(358,id)+visit)%choices.length];
}
export const localTip=(id,n)=>['tipWalk','tipBread','tipRoom','tipNoise'][(hashStr(275,id)+n)%4];
export function overheard(id,topic,visit) {
  if (!topic) return [['rolls','rollsReply'],['usual','usualReply'],['hello','reply']][(hashStr(384,id)+visit)%3];
  const response={front:'frontReply',lost:'sadNews',birth:'goodNews',departures:'sadNews',arrivals:'goodNews',inbound:'warningReply'};
  return [topic,response[topic]||'careful'];
}
