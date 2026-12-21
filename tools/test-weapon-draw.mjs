// Run against tools/serve.py with Playwright and Chrome. The new context
// has its own local storage. No existing LIFE or WAR save is touched.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(90000);
  const url = new URL(
    '/?auto=line&assault=mixed&seed=00c0ffee00b0a7e5&hour=10&slot=weaponDraw',
    process.argv[2] || 'http://127.0.0.1:8517'
  );
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => window.ORBIS?.ready && window.ORBIS.avatar?.weaponReady?.('rifle') && !ORBIS.airlift.player
  );
  await page.evaluate(async () => {
    const { kitOf, fit } = await import('/js/game/service.js');
    const { giveItem } = await import('/js/sim/processes/use.js');
    const { store } = ORBIS;
    giveItem(store.player, 'pistol');
    const kit = kitOf(store.meta, store.player.inventory);
    if (!fit(kit, 'sidearm', 'pistol')) throw Error('Test pistol missing');
  });
  // Fitting changes the inventory immediately. Wait for the next game
  // update to attach the new model before inspecting the unchanged rifle.
  await page.waitForFunction(() => ORBIS.avatar.object.getObjectByName('carried_pistol')?.userData.ready);
  const wait = async (id) => {
    await page.waitForFunction(
      (id) => {
        const { avatar, store } = ORBIS;
        return store.player.weapon === id && avatar.weaponReady(id);
      },
      id,
      { timeout: 18000 }
    );
    const result = await page.evaluate(() => {
      const { avatar, ctrl, world } = ORBIS;
      const root = avatar.object;
      const [x, y, z] = ctrl.pos;
      return {
        mounted: [0, 1, 2].map((i) => root.getObjectByName('mount_' + i)?.children[1]?.visible),
        held: !!avatar.heldObject()?.parent.visible,
        gap: y - world.walkGround(x, z, y).h,
        grounded: ctrl.grounded,
      };
    });
    assert.deepEqual(
      result.mounted,
      ['rifle', 'pistol', 'knife'].map((q) => q !== id)
    );
    assert.equal(result.held, !!id);
    if (result.grounded) assert.ok(result.gap >= -0.01, JSON.stringify(result));
    console.log(id ?? 'stowed', result);
  };
  await wait('rifle');
  await page.keyboard.press('1');
  await wait(null);
  await page.keyboard.press('2');
  await wait('pistol');
  const gap = async () =>
    page.evaluate(() => {
      const root = ORBIS.avatar.object;
      const p = (s) => root.getObjectByName('hand_' + s).getWorldPosition(root.position.clone());
      return p('r').distanceTo(p('l'));
    });
  assert.ok((await gap()) > 0.27, 'pistol needs a free hand');
  await page.keyboard.down('Alt');
  await page.waitForFunction(
    () => {
      const root = ORBIS.avatar.object;
      const p = (s) => root.getObjectByName('hand_' + s).getWorldPosition(root.position.clone());
      return p('r').distanceTo(p('l')) < 0.18;
    },
    null,
    { timeout: 5000 }
  );
  await page.keyboard.up('Alt');
  await page.keyboard.press('3');
  await wait('knife');
  await page.keyboard.press('1');
  await page.waitForFunction(() => ORBIS.avatar.handling());
  await page.keyboard.press('2');
  await wait('pistol');
  await page.keyboard.press('2');
  await wait(null);
  // A tap before the pistol clears its holster should queue just one shot.
  await page.evaluate(() => {
    const a = ORBIS.avatar,
      fire = a.fired.bind(a);
    window.shots = [];
    a.fired = () => {
      window.shots.push(a.weaponReady('pistol'));
      fire();
    };
  });
  await page.keyboard.press('2');
  await page.keyboard.press('r');
  await page.waitForFunction(() => window.shots.length, null, { timeout: 10000 });
  assert.deepEqual(await page.evaluate(() => window.shots), [true]);
  assert.deepEqual(errors, []);
  console.log('Draw, stow, two-hand aim and interrupted swaps passed.');
} finally {
  await browser.close();
}
