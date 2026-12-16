// Strips from the climbing booth: node tools/climbbooth.mjs <outdir> "name|do=up&n=10" ...   Run from the repo root with tools/serve.py up. Writes <name>.jpg and <name>.json (every joint, every step).
import { spawn } from 'node:child_process';
import { preflight, guardBrowser } from './guard.mjs';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';
const [OUT, ...jobs] = process.argv.slice(2), PORT = process.env.PORT || 8517, CDP = 9349, WW = +(process.env.W || 1980), HH = +(process.env.H || 560);
mkdirSync(OUT, { recursive: true }); preflight();
const sleep = ms => new Promise(r => setTimeout(r, ms)), profile = (process.env.TMPDIR || '/tmp/') + 'orbis-shots-climb' + process.pid;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, `--window-size=${WW},${HH}`, '--use-angle=metal', '--no-first-run', 'about:blank'], { stdio: 'ignore', detached: true });
guardBrowser(chrome, profile, { maxSeconds: 1200 });
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${CDP}/json/version`); break; } catch { await sleep(200); } }
  const target = await (await fetch(`http://127.0.0.1:${CDP}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map(); ws.onmessage = m => { const x = JSON.parse(m.data); if (x.id) pend.get(x.id)?.(x); else if (x.method === 'Runtime.exceptionThrown') console.log('  page:', JSON.stringify(x.params).slice(0, 400)); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: WW, height: HH, deviceScaleFactor: 1, mobile: false });
  for (const j of jobs) { const [name, query] = j.split('|');
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/tools/climbbooth.html?${query}` });
    let title = ''; for (let i = 0; i < 160; i++) { await sleep(250); title = (await send('Runtime.evaluate', { expression: 'document.title', returnByValue: true })).result.result?.value || ''; if (title === 'READY' || title.startsWith('ERROR')) break; }
    if (title !== 'READY') { console.log(name, title || 'TIMEOUT'); continue; }
    if (/(^|&)film=/.test(query)) { const fps = +/film=(\d+)/.exec(query)[1], n = (await send('Runtime.evaluate', { expression: 'window.BOOTH.frames', returnByValue: true })).result.result.value, ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '23', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${OUT}/${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise(r => ff.on('close', r));
      for (let i = 0; i < n; i++) { const r = (await send('Runtime.evaluate', { expression: `window.FRAME(${i})`, returnByValue: true })).result, u = r.result?.value; if (!u) { console.log(name, 'frame', i, JSON.stringify(r).slice(0, 300)); break; } if (!ff.stdin.write(Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'))) await new Promise(r2 => ff.stdin.once('drain', r2)); }
      ff.stdin.end(); await done; console.log(name, 'film', n, 'frames', (await send('Runtime.evaluate', { expression: 'window.BOOTH.log.join(" | ")', returnByValue: true })).result.result.value); continue; }
    const B = JSON.parse((await send('Runtime.evaluate', { expression: 'JSON.stringify(window.BOOTH)', returnByValue: true })).result.result.value), [cw, ch] = JSON.parse((await send('Runtime.evaluate', { expression: '(() => { const c = document.querySelector("canvas"); return JSON.stringify([c.width, c.height]); })()', returnByValue: true })).result.result.value);
    await send('Emulation.setDeviceMetricsOverride', { width: cw, height: ch, deviceScaleFactor: 1, mobile: false }); await sleep(150);
    const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 }); writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(r.result.data, 'base64')); writeFileSync(`${OUT}/${name}.json`, JSON.stringify(B));
    console.log(name, B.log.join(' | ').slice(0, 2500), JSON.stringify(B.holds)); if (process.env.LIST) console.log(B.corners, B.list.join('  ')); }
  ws.close();
} finally { try { process.kill(-chrome.pid, 'SIGKILL'); } catch { chrome.kill(); } await sleep(300); try { rmSync(profile, { recursive: true, force: true }); } catch { } }
