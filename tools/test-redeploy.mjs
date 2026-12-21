// With Playwright and Chrome installed, run against a local tools/serve.py.
// Use a fresh browser context and a dedicated slot, never a personal save.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL('/?seed=00c0ffee00b0a7e5&still&slot=redeployTest', process.argv[2] || 'http://127.0.0.1:8517');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 810 } });
  const errors = [];
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.setDefaultTimeout(120000);
  const click = s => page.locator(s).first().click();

  const war = '.arm [data-k=war]:enabled', foot = '.op-roles [data-k=foot]';
  const front = '.op-list [data-z^="front:"]';
  const launch = '.ops [data-a=go]';
  const active = () => page.waitForFunction(() => window.ORBIS?.ready && ORBIS.store.deployment &&
    !document.querySelector('.ops,.arm,.menu') && document.querySelector('.hud.on-duty:not(.hidden)'));
  const identity = () => page.evaluate(() => {
    const { savedPlayer, player, deployment, meta } = ORBIS.store;
    return { id: player.id, weapon: player.weapon, active: !!deployment, owner: savedPlayer.id,
      position: savedPlayer.pos.slice(), runs: meta.record?.runs };
  });

  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  const stamp = await page.evaluate(() => performance.timeOrigin);
  await click(war);
  await click(front);
  await click(foot);
  // Force a lethal hit during initial insertion, before control is returned.
  await page.evaluate(() => {
    function hit() {
      if (!window.ORBIS?.hurtPlayer) return requestAnimationFrame(hit);
      if (!document.querySelector('.ops')) return;
      window.loadingHP = ORBIS.store.player.hp;
      ORBIS.hurtPlayer(1000,'loading test');
      window.protectedAtLoad = ORBIS.store.player.hp === window.loadingHP;
    }
    requestAnimationFrame(hit);
  });
  await click(launch);
  await active();
  const first = await identity();
  assert.notEqual(first.owner, first.id);
  assert.notEqual(first.weapon, 'knife');
  assert.equal(await page.evaluate(() => window.protectedAtLoad), true);
  await page.waitForFunction(() => ORBIS.infantry.men.length > 5 && ORBIS.infantryView.field?.ready);
  console.log('Loading protection passed.');
  await page.evaluate(() => {
    const { renderer, terrain, battle, infantry, infantryView } = ORBIS;
    window.squad = { renderer, terrain, battle, assault: infantry.assault,
      field: infantryView.field, members: [...infantry.men] };
  });
  let previous = first;
  for (let n = 1; n <= 3; n++) {
    await page.evaluate(() => ORBIS.hurtPlayer(1000, 'deployment test'));
    await page.waitForSelector('.op-report.death');
    const start = Date.now();
    await click('.op-report [data-a=repeat]');
    await page.waitForFunction(() => !document.querySelector('.op-report') && ORBIS.store.player.hp > 0);
    await active();
    const elapsed = Date.now() - start, current = await identity();
    assert.notEqual(current.id, previous.id);
    assert.equal(current.owner, first.owner);
    assert.equal(current.weapon, first.weapon);
    assert.deepEqual(current.position, first.position);
    assert.equal(await page.evaluate(() => performance.timeOrigin), stamp);
    const status = await page.evaluate(() => {
      const { renderer, terrain, battle, infantry, infantryView, store } = ORBIS;
      return { renderer: renderer === squad.renderer, terrain: terrain === squad.terrain,
        battle: !!battle && battle === squad.battle, assault: !!infantry.assault && infantry.assault === squad.assault,
        field: !!squad.field && squad.field === infantryView.field,
        squad: infantry.men.some(m => squad.members.includes(m)), hp: store.player.hp,
        falls: store.savedMeta.record.falls };
    });
    console.log('Redeploy', n, elapsed, 'ms', status);
    assert.deepEqual(status, {renderer:true,terrain:true,battle:true,assault:true,field:true,squad:true,hp:100,falls:n});
    previous = current;
  }
  await page.keyboard.press('Escape');
  await click('.menu [data-a=armoury]');
  const resume = async () => {
    await click('.arm [data-k=life]:enabled');
    await page.waitForFunction(() => !ORBIS.store.deployment &&
      !document.querySelector('.ops,.arm,.hud.hidden') && ORBIS.store.player.hp > 0);
    const life = await identity();
    assert.equal(life.id, first.owner);
    assert.equal(await page.evaluate(() => ORBIS.renderer === squad.renderer), true);
    assert.equal(await page.evaluate(() => performance.timeOrigin), stamp);
  };
  await resume();
  await page.evaluate(() => ORBIS.hurtPlayer(1000,'surface recovery test'));
  await click('.title.death [data-a=armoury]');
  await resume();
  assert.equal(await page.evaluate(() => ORBIS.store.player.hp),100);
  assert.deepEqual(errors, []);
  console.log('Surface recovery preserved the LIFE character and renderer.');
} finally {
  await browser.close();
}
