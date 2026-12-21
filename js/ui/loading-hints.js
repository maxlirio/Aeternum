// Short enough to read during a warm deployment. The loader never waits
// for a card or its timer. Brackets indicate the game's default bindings.
const foot = [
  ['Insertion','Clear the landing zone','The crew handles your descent. Move away from the ropes when you land so the next pair can get clear.'],
  ['High ground','Take the roof','Aim at the roofline and press [4] to grapple. Release with [Space] as you clear the lip.'],
  ['Concealment','Leave a false trail','Throw smoke with [5] and move sideways. A shooter above the cloud can still see over it.'],
  ['Demolition','Make your own doorway','Face the wall and press [6] to set a charge. You have 2.4 seconds to get around the corner.'],
  ['Movement','Beat the crossfire','Sprint toward a low wall. Tap [Z] at full speed to slide into a crouch behind it.'],
  ['Marksmanship','Wait for the exhale','Hold [Shift] while scoped to steady your aim. Save your breath until the target slows down.'],
  ['Cover','Get below the sights','Press [X] to go prone behind a low ridge. Move along it before you peek over again.'],
  ['Ordnance','Clear a corner','On the line, [G] throws a grenade. Use it when a wall cuts off your shot.'],
  ['Equipment','Keep a second option','Switch weapons with [1], [2] or [3]. Check your close-range slot before heading indoors.']
];
const air = [
  ['Bastion','Launch from the hangar','Walk to the centre fighter. Press [E] to board and [Space] to launch. Steering unlocks beyond the hangar.'],
  ['Interception','Get on their six','Follow the target through the turn. Hold it in your sights for a lock, then press [F] to fire.'],
  ['Countermeasures','Break the chase','When a missile closes in, drop flares with [G] and turn away from the decoys.'],
  ['Flight control','Hold a hover','Toggle flight assist with [X] to level the wings and hold altitude in a hover.'],
  ['Visibility','Check your blind side','Tap [V] to switch views. Look for a second fighter before you commit to a chase.']
];
const explore = [
  ['Waterways','Follow the river','At the water’s edge, press [B] to launch a Tern. Try [Shift] + [B] for the larger Cormorant.'],
  ['Transit','Catch the express','Once aboard the metro, press [Space] to skip ahead to the crossing.'],
  ['After dark','Bring a light','Use [L] to light the way inside an unlit building. Check the stairwell before moving up.'],
  ['Service','One kit, many lives','WAR sends a new soldier with your loadout each time. Choose LIFE to return to your own character.']
];
const last = new Map();
export function loadingHints(host,mode='life') {
  const deck=mode==='air'?air:mode==='foot'?foot:explore;
  let index=last.get(mode) ?? Math.floor(Math.random()*deck.length);
  const el=document.createElement('section');
  el.className='loading-hint';
  el.setAttribute('aria-label','Field guide');
  el.innerHTML='<div><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16 12 5l9 11-9-4zM6 20l6-3 6 3"/></svg><span></span><button type="button" aria-label="Next hint" title="Next hint"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg></button></div><strong></strong><p></p>';
  host.prepend(el);
  let timer;
  function next(){
    clearTimeout(timer);
    if(!el.isConnected)return;
    index=(index+1)%deck.length;
    last.set(mode,index);
    const [topic,title,text]=deck[index];
    el.querySelector('span').textContent='FIELD GUIDE  /  '+topic;
    el.querySelector('strong').textContent=title;
    const p=el.querySelector('p');
    p.replaceChildren();
    for(const [i,part] of text.split(/\[([^\]]+)\]/).entries()){
      if(i%2){
        const key=document.createElement('kbd');
        key.textContent=part;
        p.append(key);
      }else p.append(part);
    }
    timer=setTimeout(next,7200);
  }
  el.querySelector('button').addEventListener('click',next);
  next();
  return ()=>{clearTimeout(timer);el.remove();};
}
