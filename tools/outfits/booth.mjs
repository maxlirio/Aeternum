// Photographs looks in the booth (tools/outfits/booth.html), in the game's own three: node tools/outfits/booth.mjs <outdir> look[:dyes] ... [--shots yaw:focus[:clip[:t]],…]
// Run from the repo root, with tools/serve.py up (PORT, default 8517). One browser, under the guard.
import { spawn } from 'node:child_process';
import { preflight, guardBrowser } from '../guard.mjs';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';
const argv = process.argv.slice(2), si = argv.indexOf('--shots'), SHOTS = (si >= 0 ? argv.splice(si, 2)[1] : '25:full,205:full').split(','), [OUT, ...looks] = argv, PORT = process.env.PORT || 8517, CDP = 9347;
mkdirSync(OUT, { recursive: true }); preflight();
const sleep = ms => new Promise(r => setTimeout(r, ms)), profile = (process.env.TMPDIR || '/tmp/') + 'orbis-shots-booth' + process.pid;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, '--window-size=700,1000', '--use-angle=metal', '--no-first-run', 'about:blank'], { stdio: 'ignore', detached: true });
guardBrowser(chrome, profile, { maxSeconds: 900 });
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${CDP}/json/version`); break; } catch { await sleep(200); } }
  const target = await (await fetch(`http://127.0.0.1:${CDP}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map(); ws.onmessage = m => { const x = JSON.parse(m.data); if (x.id) pend.get(x.id)?.(x); else if (x.method === 'Runtime.exceptionThrown' || (x.method === 'Runtime.consoleAPICalled' && x.params.type === 'error')) console.log('  page:', JSON.stringify(x.params).slice(0, 300)); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 700, height: 1000, deviceScaleFactor: 1, mobile: false });
  for (const L of looks) { const [look, dyes = ''] = L.split(':', 1).concat(L.includes(':') ? [L.slice(L.indexOf(':') + 1)] : []);
    for (const s of SHOTS) { const [yaw, focus = 'full', clip = 'idle', t = 0] = s.split(':');
      await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/tools/outfits/booth.html?look=${look}&dyes=${dyes}&yaw=${yaw}&focus=${focus}&clip=${clip}&t=${t}` });
      let title = ''; for (let i = 0; i < 120; i++) { await sleep(250); title = (await send('Runtime.evaluate', { expression: 'document.title', returnByValue: true })).result.result?.value || ''; if (title === 'READY' || title.startsWith('ERROR')) break; }
      const name = `${look}${dyes ? '-' + dyes.replace(/[^a-z0-9]+/gi, '_') : ''}-${yaw}-${focus}${clip !== 'idle' ? '-' + clip : ''}.jpg`;
      if (title !== 'READY') { console.log(look, s, title || 'TIMEOUT'); continue; }
      const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 }); writeFileSync(`${OUT}/${name}`, Buffer.from(r.result.data, 'base64')); console.log(name); } }
  ws.close();
} finally { try { process.kill(-chrome.pid, 'SIGKILL'); } catch { chrome.kill(); } await sleep(300); try { rmSync(profile, { recursive: true, force: true }); } catch { } }
