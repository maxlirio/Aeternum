import { hashStr } from '../core/hash.js';

// Keep the wording of recorded lines with their trigger, for subtitles and dialogue.
export const lines = {
  inbound: "Get away from the windows. Those are raiders up there.",
  lost: "We lost pilots in that raid. I know one of the families.",
  clear: "All the raiders went down. I watched the last one trail smoke over the roofs.",
  raid: "Since the raid, I keep looking up every time a ship goes over.",
  theft: "Another theft. You might want to check your locks tonight.",
  burglary: "Someone broke in around here. I've started leaving a light on.",
  birth: "Did you hear about the new baby? Half the street's been taking them food.",
  arrivals: "New neighbors moved in. I should go over and say hello.",
  departures: "Another family moved away. It's quiet down their end of the street.",
  front: "The fighting at the border's got everyone on edge.",
  storm: "Hear that wind? I wouldn't take a light ship up in this.",
  lunch: "Got a minute? I'm just grabbing something to eat.",
  evening: "It's good to be out. Been indoors all day.",
  morning: "Morning. You heading into town?",
  late: "You're out late too, huh?",
  hello: "Hey, how's it going?",
  reply: "Oh, you know. Keeping busy.",
  frontReply: "I hope they all make it home.",
  careful: "Thanks. I'll keep an eye out.",
  borderRadio: "I keep turning the radio down. Then I turn it right back up, in case there's news from the border.",
  borderQuiet: "It's funny. The streets go quiet every time a ship comes over. We never used to look up.",
  borderShift: "My brother's out on the line. He's supposed to call tonight.",
  borderCall: "Yesterday he called just to ask how to fix a kettle. I could've listened to him all night.",
  borderSleep: "I sleep fine. It's the waiting around in the morning that gets me.",
  borderWish: "Honestly? I'd settle for a day where nobody mentions the war.",
  borderFriend: "If you see anyone coming back from the front, tell them there's a meal here.",
  tipBread: "See, everyone buys the sweet rolls. Try the flatbread while it's still warm.",
  tipWalk: "Take the long way home. I always find something I've walked right past a hundred times.",
  tipNoise: "Give the landing pads a miss if you're after a quiet lunch. Learned that one the hard way.",
  tipRoom: "I like it here. Give it a week and somebody'll start saving you a seat.",
  recipe: "Tear it in half first. Otherwise the oil runs straight down your sleeve.",
  quiet: "Early morning. Just before the shops open, when you've got the street to yourself.",
  meeting: "I'm meeting a friend. Well, I say meeting. We both end up here most days.",
  memories: "We met right here, actually. Both hiding from the rain under the same bit of roof.",
  warningReply: "Come on, let's get inside.",
  goodNews: "Really? Oh, that's lovely. I'll stop by later.",
  sadNews: "Oh, I'm sorry. I hadn't heard.",
  rolls: "You getting anything? I can grab you one while I'm there.",
  rollsReply: "Yeah, go on then. Just the one.",
  usual: "You know, we say we're going to try somewhere new every single time.",
  usualReply: "And yet here we are. Same spot.",
  safe: "Keep away from the pads till we know it's clear.",
  kind: "Just check in on the people next door. That's what I'm doing.",
  thanks: "Thanks for asking. It's nice to talk about something else for a change."
};
const events = { theft_discovered:'theft', break_in_discovered:'burglary', born:'birth', household_arrived:'arrivals', household_left:'departures' };
export {voiceOf} from '../gen/resident-style.js';
export function localNews(store, s, t, day, raid, atWar, wind) {
  if (raid?.raiders.some(c => c.alive)) return 'inbound';
  for (let i = store.events.length - 1; i >= Math.max(0, store.events.length - 160); i--) {
    const e = store.events[i];
    if (!(e.t <= t && t - e.t < day) || (e.settlementName && e.settlementName !== s.name)) continue;
    if (e.type === 'raid' && e.settlementName === s.name) return e.lost ? 'lost' : e.downed === e.n ? 'clear' : 'raid';
    if (events[e.type] && (e.settlementName === s.name || [e.who,e.b,e.to,e.from,e.home,e.settlement].some(v => typeof v === 'string' && (v === s.key || v.startsWith(s.key+'/'))))) return events[e.type];
  }
  return atWar ? 'front' : Math.hypot(...wind) > 12 ? 'storm' : null;
}

// Only react to a partner who's actually here. A fight or a departure ends the exchange.
export function conversations(agents, t, fleeing) {
  const pairs = [];
  for (const a of agents) {
    const spot = a.seg?.place;
    if (!spot?.friend || spot.side !== -1) continue;
    const b = agents.find(o => o.id === spot.friend && o.seg?.place?.friend === a.id);
    if (!b || [a,b].some(o => o.moving || o.clip || o.duel || o.watching || fleeing.has(o.id) || o.pose !== 'stand')) continue;
    if (Math.hypot(a.pos[0]-b.pos[0],a.pos[2]-b.pos[2]) > 2.4) continue;
    const phase = (t + hashStr(87,a.id)%211) % 8;
    for (const [person,start] of [[a,0],[b,4]]) {
      const beat = (phase+8-start)%8;
      person.exchange = {beat,gesture:beat<3.4 ? Math.sin(Math.PI*beat/3.4)**2 : 0,
        nod:beat>5 && beat<7 ? Math.sin((beat-5)*Math.PI*2)**2 : 0};
      person.glance = .13*Math.cos(beat*1.6);
      person.activity = 'talking with '+(person===a ? b : a).person.given;
    }
    pairs.push([a,b]);
  }
  return pairs;
}
export function smallGreeting(hour) {
  return hour < 5 || hour >= 22 ? 'late' : hour < 11 ? 'morning' : hour < 14 ? 'lunch' : hour < 18 ? 'hello' : 'evening';
}
