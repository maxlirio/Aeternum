import { loadingHints } from './loading-hints.js';
import { chart, relief } from './relief.js';

const esc = text => String(text ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const icon = (path, box = 24) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true"><path d="${path}"/></svg>`;
const mark = icon('M0 25 14 0 28 25 15 16 9 20 14 11 20 16 14 5 3 25Z',28);
const arrow = icon('M3 12h17m-7-7 7 7-7 7');
const back = icon('M21 12H4m7 7-7-7 7-7');
const badges = {
  foot: icon('M3 12v-2a9 9 0 0 1 18 0v2M2 13l7-1 5-2 8 3v2l-4 1-2 6-4-2-3-5-4 3v-4M12 2v5m-5-3 1 4m9-4-1 4'),
  air: icon('M12 1L9 8 2 16v3l8-3-1 5 3-1 3 1-1-5 8 3v-3l-7-8zM12 8v5'),
};
const number = i => String(i+1).padStart(2,'0');
const brand = `<div class="op-brand">${mark} AETERNUM</div>`;
const readout = (name, value) => `<div><small>${esc(name)}</small><b>${esc(value)}</b></div>`;
const strength = (name, side) => `<div><small>${esc(name)}</small><b><span class="us">${esc(side.ours)}</span> / <span class="them">${esc(side.theirs)}</span></b></div>`;
const disposition = (z, type) => z.kind === 'front' ? type === 'air' ? 'Air support' : 'Capture the line'
  : z.kind === 'home' ? 'Defend the skies' : 'Dreadnought intercept';
// Leave the last decision visible while the next scene is prepared. Inert
// controls prevent a second withdrawal or a second reward during the handoff.
let outgoing;
export function reveal() {
  outgoing?.remove();
  outgoing = null;
}
export function holdPanel(root, action) {
  reveal();
  root.inert = true;
  root.setAttribute('aria-busy','true');
  root.classList.add('op-held');
  const button = root.querySelector(`[data-a="${action}"]`);
  if (button) button.textContent = button.textContent.trim() + '…';
  outgoing = root;
  document.body.append(root);
}

function enter(cls) {
  reveal();
  const root = document.createElement('section');
  root.className = 'ops ' + cls;
  root.setAttribute('role','dialog');
  root.setAttribute('aria-modal','true');
  root.setAttribute('aria-labelledby','op-title');
  document.body.append(root);
  return root;
}

// A single surface remains on screen from selection until the first rendered
// frame at the destination. A new survey may finish while the pilot is browsing.
export function deployment({ planet, home, nation, initial, update, previous, kit, backLabel, last }) {
  const root = enter('wartable');
  const get = s => root.querySelector(s);
  const previousText = window.render_game_to_text;
  window.render_game_to_text = () => JSON.stringify({ mode:committed?'deploying':'deployment',
    areas:zones.map(z=>({ name:z.name, roles:z.kinds.filter(k=>k.ok).map(k=>k.key) })),
    selected:selected?.name, role, scanning });
  let zones = initial, scanning = !!update, selected, role, zoom = false, committed = false;
  const fallback = document.activeElement;
  const origin = {x:home.cx,z:home.cz};
  const range = z => Math.hypot(z.x-origin.x,z.z-origin.z);
  const distances = z => z.kind === 'home' ? 'Home' : (range(z)/1000).toFixed(1)+' km';
  root.innerHTML = `<header>${brand}<b>Operations</b><button data-a="no">${back}${esc(backLabel)} <kbd>Esc</kbd></button></header>
    <div class="op-layout"><section class="op-chart" aria-label="Area map">
      <canvas aria-hidden="true"></canvas><div class="op-graticule"></div>
      <div class="op-routes"></div><div class="op-pins"></div>
      <div class="op-heading"><small>${esc(nation)} &nbsp; / &nbsp; Theatre of operations</small><h1 id="op-title">${esc(planet.name)}</h1></div>
      <div class="op-compass">N${icon('M12 1 3 21l9-5 9 5zM12 1v15')}</div>
      <div class="op-legend"><span></span><button data-zoom>${icon('M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 12h8m-4-4v8')}<em>Focus</em></button></div>
    </section>
    <section class="op-side"><div class="op-scroll">
      <div class="op-title"><h2>Deployment</h2><small></small></div>
      <div class="op-list" aria-label="Deployment areas"></div>
      <div class="op-brief" aria-live="polite"></div>
      ${last ? `<details><summary>Last report</summary>${esc(last.replace(/<[^>]+>/g,''))}</details>` : ''}
    </div><div class="op-launch">
      <div class="op-roles" aria-label="Deployment role"></div>
      <div class="op-equipment"></div>
      <button class="op-primary" data-a="go"><span>Deploy</span><kbd>Enter</kbd>${arrow}</button>
      <div class="op-progress" hidden role="status"><span></span><b></b><i></i></div>
      <div class="op-fine">Each deployment issues your loadout to a new soldier.</div>
    </div></section></div>`;
  const map = get('.op-chart');
  const roleOf = key => selected.kinds.find(k => k.ok && k.key === key);
  const choose = (zone, key) => {
    selected = zone;
    role = (roleOf(key) || roleOf('foot') || selected.kinds.find(k => k.ok))?.key;
  };
  const first = () => zones.find(z => z.id === previous?.id) || zones.find(z => z.hot) ||
    zones.find(z => z.kinds.some(k => k.key === 'foot' && k.ok)) || zones[0];
  choose(first(),previous?.kind);

  function drawMap() {
    const { clientWidth:w,clientHeight:h } = map;
    if (!w || !h) return;
    const plot = chart(zones,origin,zoom && selected || null,w/h);
    relief(get('canvas'),planet,plot);
    const [ox,oy] = plot.origin;
    const line = (x,y,u,v,cls='') => `<line x1="${x}%" y1="${y}%" x2="${u}%" y2="${v}%" class="${cls}"/>`;
    get('.op-routes').innerHTML = `<svg width="100%" height="100%">${plot.marks.map(({zone,x,y,u,v}) =>
      (zone.kind === 'home' ? '' : line(ox,oy,u,v,zone===selected?'active':'')) + line(x,y,u,v,'leader')).join('')}</svg>`;
    get('.op-pins').innerHTML = plot.marks.map(({zone:z,x,y,visible},i) => !visible ? '' :
      `<button data-z="${esc(z.id)}" class="op-pin ${z.hot?'hot':''} ${x>66?'west':''}" style="left:${x}%;top:${y}%" aria-pressed="${z===selected}" aria-label="${esc(z.name)}">
        <i>${number(i)}</i><span>${esc(z.name)}</span></button>`).join('');
    const scale = get('.op-legend span');
    scale.textContent = plot.km+' km';
    scale.style.width = (w * plot.km*1000/plot.width)+'px';
    get('[data-zoom] em').textContent = zoom ? 'All areas' : 'Focus';
    get('[data-zoom]').setAttribute('aria-pressed', String(zoom));
  }
  function draw() {
    const z = selected, air = role === 'air', desc = roleOf(role);
    get('.op-title small').textContent = scanning ? 'Scanning fronts…' : zones.length + (zones.length===1?' area':' areas');
    get('.op-list').innerHTML = zones.map((q,i) => `<button class="op-zone ${q.hot?'hot':''}" data-z="${esc(q.id)}" aria-pressed="${q===z}">
      <i>${number(i)}</i><span><b>${esc(q.name)}</b><small>${esc(q.sub)} · ${distances(q)}</small></span>
      ${q.hot?'<strong>Priority</strong>':q.hold!=null?`<strong>${Math.round(q.hold)}% held</strong>`:badges.air}</button>`).join('');
    get('.op-brief').innerHTML = `<small>Mission ${z.F?'&nbsp; / &nbsp; '+esc(z.F.b.name):''}</small><h3>${disposition(z,role)}</h3>
      <p>${esc(z.kind === 'front' ? desc?.say : z.say)}</p>${z.battle ? `<div class="op-battle">
      ${strength('Reserves',z.battle.g)}
      ${strength('Aircraft',z.battle.air)}
      <div><small>Objectives</small><div class="op-flags">${z.battle.obj.map((v,i)=>`<b class="${v>0?'us':v<0?'them':''}">${'WCE'[i]}</b>`).join('')}</div></div></div>
      <div class="op-key"><span>Allies</span><span>Enemy</span><span>Neutral</span></div>`:''}`;
    get('.op-roles').innerHTML = ['foot','air'].map(key => z.kinds.find(k => k.key === key)).filter(Boolean)
      .map(k => `<button data-k="${k.key}" class="kind" aria-pressed="${k.key===role}" ${k.ok?'':'disabled'}>
        ${badges[k.key]}<span><b>${esc(k.name)}</b><small>${esc(k.ok ? k.key==='foot'?'Dropship · Fast rope':'Bastion · Hangar' : k.why)}</small></span></button>`).join('');
    get('.op-equipment').innerHTML = `<small>${air?'Issued craft':'Loadout'}</small><b>${esc(air?kit.fighter:kit.gear)}</b>`;
    get('[data-a="go"]').disabled = !desc;
    get('[data-a="go"] span').textContent = air ? 'Deploy fighter' : 'Deploy infantry';
    drawMap();
  }
  const resize = new ResizeObserver(drawMap);
  resize.observe(map);
  draw();
  get('[data-a="go"]').focus({preventScroll:true});
  if (update) update.then(list => {
    if (committed || !root.isConnected) return;
    const active = document.activeElement?.dataset;
    scanning = false; zones = list;
    choose(zones.find(z => z.id === selected.id) || first(), role);
    draw();
    if (active?.z || active?.k) get(active.z ? '.op-list [aria-pressed=true]' : '.op-roles [aria-pressed=true]')?.focus();
  });
  return new Promise(resolve => {
    const controller = new AbortController();
    function finish(go) {
      if (committed || (go && !roleOf(role))) return;
      if (!go) window.render_game_to_text = previousText;
      committed = true;
      controller.abort();
      resize.disconnect();
      if (!go) { root.remove(); fallback?.focus(); resolve(null); return; }
      root.classList.add('launching');
      const bar = get('.op-progress');
      bar.hidden = false;
      root.querySelectorAll('button').forEach(button=>button.disabled=true);
      const stopHints=loadingHints(get('.op-launch'),role);
      let fraction = 0;
      function progress(label, f) {
        fraction = Math.max(fraction, Math.min(1,f));
        bar.querySelector('span').textContent = label;
        bar.querySelector('b').textContent = Math.round(100*fraction)+'%';
        bar.querySelector('i').style.setProperty('--fill', (fraction*100)+'%');
      }
      progress('Preparing deployment',0);
      resolve({ zone:selected, kind:role, progress, close:()=>{ stopHints(); root.remove(); window.render_game_to_text = previousText; } });
    }
    function select(zone, key, focus) {
      choose(zone, key);
      draw();
      const row = get('.op-list [aria-pressed=true]');
      if (focus !== '.op-roles') row?.scrollIntoView({block:'nearest'});
      if (focus) get(focus+' [aria-pressed=true]')?.focus({preventScroll:true});
    }
    root.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.a) finish(b.dataset.a === 'go');
      else if (b.dataset.z) select(zones.find(z=>z.id === b.dataset.z),role,b.closest('.op-pins')?'.op-pins':'.op-list');
      else if (b.dataset.k) select(selected,b.dataset.k,'.op-roles');
      else if (b.hasAttribute('data-zoom')) { zoom=!zoom; drawMap(); }
    },{signal:controller.signal});
    window.addEventListener('keydown',e=>{
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const idx = zones.indexOf(selected);
      if (e.key==='Escape') finish(false);
      else if (e.key==='Enter' && !e.repeat) {
        if (e.target.closest?.('[data-a="no"],[data-zoom],summary,button[aria-pressed=false]')) return;
        finish(true);
      } else if (e.key==='ArrowDown' || e.key==='ArrowUp') select(zones[(idx+(e.key==='ArrowDown'?1:-1)+zones.length)%zones.length],role,'.op-list');
      else if (e.key==='ArrowRight' || e.key==='ArrowLeft') select(selected,role==='air'?'foot':'air','.op-roles');
      else if (/^[1-9]$/.test(e.key) && zones[+e.key-1]) select(zones[+e.key-1],role,'.op-list');
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    },{capture:true,signal:controller.signal});
  });
}

export function report({ title, sub, parts=[], total=0, pay=0, record, before, after, repeat, fallen }) {
  const root = enter('op-report ' + (fallen?'death':'debrief'));
  root.innerHTML = `<article>${brand}<small>${fallen?'Soldier lost':'After action'} &nbsp; / &nbsp; Reputation · ${esc(after?.name)}</small>
    <h1 id="op-title">${esc(title)}</h1><p>${esc(sub)}</p>
    <div class="op-earned">${readout('Pay', '+'+pay+' CR')}${readout('Standing','+'+total)}${readout('Career',record.renown)}</div>
    ${parts.length?`<ul>${parts.map(([name,value])=>`<li>${esc(name)}<b>+${value}</b></li>`).join('')}</ul>`:''}
    ${after?.next ? `<div class="op-rank"><i style="width:${Math.round(after.frac*100)}%"></i></div>${after.toNext} to ${esc(after.next.name)}`:''}
    ${before && after?.i>before.i?`<p>Promoted to ${esc(after.name)}</p>`:''}
    <footer>${repeat ? `<button class="op-primary" data-a="repeat">Redeploy ${arrow}</button>`:''}
      <button data-a="again" class="${repeat?'':'op-primary'}">Change area</button>
      <button data-a="family">Armoury</button><button data-a="stay">Return to LIFE</button></footer>
    <div class="op-fine">Your next deployment starts with a new soldier.</div></article>`;
  root.querySelector('button').focus();
  return new Promise(resolve => {
    const finish = result => { window.removeEventListener('keydown',key,true); holdPanel(root,result); resolve(result); };
    const key = e => { if (e.key==='Escape') { e.stopImmediatePropagation(); finish('family'); } };
    window.addEventListener('keydown',key,true);
    root.onclick = e => { const a = e.target.closest('button')?.dataset.a; if (a) finish(a); };
  });
}
