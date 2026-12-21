// With Playwright and Chrome installed, run against a local tools/serve.py.
// Use a fresh browser context and a dedicated slot, never a personal save.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL('/?seed=00c0ffee00b0a7e5&still&slot=deployUI', process.argv[2] || 'http://127.0.0.1:8517');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 810 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.setDefaultTimeout(120000);
  const click = s => page.locator(s).first().click();
  const press = key => page.keyboard.press(key);
  const war = '.arm [data-k=war]:enabled', foot = '.op-roles [data-k=foot]';
  const front = '.op-list [data-z^="front:"]', home = '.op-list [data-z=home]';
  const launch = '.ops [data-a=go]';
  const active = () => page.waitForFunction(() => window.ORBIS?.ready && ORBIS.store.deployment &&
    !document.querySelector('.ops,.arm,.menu') && document.querySelector('.hud.on-duty:not(.hidden)'));
  const withdraw = async action => {
    await press('Escape');
    await click('.menu [data-a=' + action + ']');
  };
  const identity = () => page.evaluate(() => {
    const { savedPlayer, player, deployment, meta } = ORBIS.store;
    return { id: player.id, weapon: player.weapon, active: !!deployment, owner: savedPlayer.id,
      position: savedPlayer.pos.slice(), runs: meta.record?.runs };
  });

  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  const stamp = await page.evaluate(() => performance.timeOrigin);
  await click(war);
  await click('.op-pins [data-z^="front:"]');
  assert.equal(await page.locator(front).first().getAttribute('aria-pressed'), 'true');
  await click('[data-zoom]');
  assert.equal(await page.locator('[data-zoom]').getAttribute('aria-pressed'), 'true');
  await press('Escape');
  await page.waitForSelector('.arm:not([inert])');
  assert.equal(await page.evaluate(() => !!ORBIS.store.player), false);

  await click(war);
  await click(front);
  await click(foot);
  await click(launch);
  const guide=page.locator('.launching .loading-hint');
  await guide.waitFor();
  const title=await guide.locator('strong').textContent();
  await guide.getByRole('button',{name:'Next hint'}).click();
  assert.notEqual(await guide.locator('strong').textContent(),title);
  assert(await page.locator('.op-progress').isVisible());
  if(process.env.HINT_CAPTURE)await page.screenshot({path:process.env.HINT_CAPTURE});
  await active();
  assert.equal(await guide.count(),0);
  const first = await identity();
  assert.notEqual(first.owner, first.id);
  assert.notEqual(first.weapon, 'knife');
  await withdraw('armoury');
  await page.waitForSelector(war);
  const owner = await identity();
  assert.equal(owner.id, first.owner);
  assert.equal(owner.active, false);
  assert.equal(owner.runs, 1);

  await click('.arm [data-fit=""]');
  await click(war);
  await page.waitForSelector(front + '[aria-pressed=true]');
  assert.doesNotMatch(await page.locator('.op-equipment').textContent(), /rifle/i);
  await click(foot);
  await press('Enter');
  await active();
  const second = await identity();
  assert.equal(second.weapon, 'knife');
  assert.notEqual(first.id, second.id);
  await withdraw('report');
  await click('.op-report [data-a=repeat]');
  await active();
  assert.notEqual((await identity()).id, second.id);

  await withdraw('war');
  await click(home);
  const town = await page.locator(home + ' b').textContent();
  assert.ok(await page.locator(foot).isDisabled());
  await press('Enter');
  await active();
  await page.waitForFunction(name => ORBIS.ctrl.mode === 'pilot' &&
    document.querySelector('.hud .place').textContent === name &&
    document.querySelector('.hud .way').textContent.startsWith('Flying '), town);
  assert(await page.evaluate(()=>ORBIS.world.flightDecks.some(b=>b.side==='ours' && b.distance>4000)));
  await withdraw('report');
  await click('.op-report [data-a=stay]');
  await page.waitForFunction(() => !ORBIS.store.deployment && !document.querySelector('.ops,.arm,.hud.hidden'));
  const life = await identity();
  assert.equal(life.id, first.owner);
  assert.deepEqual(life.position, first.position);
  assert.equal(life.runs, 4);
  assert.equal(await page.evaluate(() => performance.timeOrigin), stamp);
  assert.deepEqual(errors, []);
  console.log('Deployment passed: cancel, refit, redeploy, fly and return to LIFE in one page.');
} finally {
  await browser.close();
}
