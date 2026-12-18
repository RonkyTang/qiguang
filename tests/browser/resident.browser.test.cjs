// Run in the same directory as the generated HTML. No modified test build or simulated pet.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const { DIST_HTML } = require('../paths.cjs');
const url = require('node:url').pathToFileURL(process.env.RESIDENT_HTML || DIST_HTML).href;
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    headless: true,
    args: [
      '--disable-background-networking',
      '--disable-sync',
      '--no-first-run',
      '--enable-unsafe-swiftshader',
    ],
  });
  try {
    const errors = [];
    const p = await browser.newPage({
      locale: 'zh-CN',
      offline: true,
      viewport: { width: 1216, height: 806 },
    });
    p.on('pageerror', (e) => {
      console.error(e);
      errors.push(e.message);
    });
    p.on('console', (m) => {
      if (m.text().includes('已切换至固定视角')) console.warn(m.text());
    });
    p.setDefaultTimeout(60000);
    const click = (selector) => p.click(selector),
      shot = (name) =>
        process.env.SNAPSHOTS
          ? p.screenshot({ path: path.join(process.env.SNAPSHOTS, 'resident-' + name + '.png') })
          : null;
    const device = async (selector) => {
      if (!(await p.isVisible('.rack'))) await click('#rackToggle');
      await p.locator('.rack').waitFor();
      if (selector.startsWith('[data-curtain=') && !(await p.isVisible('#curtainPanel')))
        await click('#curtainToggle');
      else if (!selector.startsWith('[data-curtain=') && (await p.isVisible('#curtainPanel')))
        await click('#curtainToggle');
      await click(selector);
    };
    const list = () => p.evaluate(() => [...lab.s.dev.slice(0, 10)]);
    const wait = (fn) => p.waitForFunction(fn, null, { polling: 80 });
    const open = async () => {
      await p.goto(url);
      await p.evaluate(() => orbitReady);
      assert(await p.evaluate(() => !!camera?.resident));
    };
    await open();
    assert(await p.isVisible('#rackToggle'));
    await p.locator('#rack[hidden]').waitFor({state: 'attached'});
    assert.equal(await p.evaluate(() => residentUI.prefs.mode), 'actor');
    assert.equal(await p.evaluate(() => residentUI.prefs.follow), 'manual');
    assert.equal(await p.locator('[data-pref="follow"]').count(), 0);
    await shot('start');
    await click('#residentSettings');
    await shot('settings');
    await p.locator('input[data-pref="speed"]').press('End');
    await p.locator('input[data-pref="auto"]').uncheck();
    await p.keyboard.press('Escape');
    await p.reload();
    await p.evaluate(() => orbitReady);
    assert.deepEqual(await p.evaluate(() => [residentUI.prefs.speed, residentUI.prefs.auto]), [
      3,
      false,
    ]);
    await click('#residentFind');
    await wait(() => camera.resident.info.tracking);
    await shot('portrait');
    await click('#residentFind');
    const initialPose = await p.evaluate(() => camera.pose);
    const initial = await list();
    await device('[data-power="2"]');
    assert.deepEqual(await list(), initial);
    await device('[data-power="2"]');
    assert.deepEqual(await list(), initial);
    assert.equal(await p.evaluate(() => residentQueue.jobs.length), 0);
    await device('[data-power="2"]');
    await wait(() => camera.resident.info.phase === 'knock');
    await shot('knock');
    assert.deepEqual(await list(), initial);
    await wait(
      () =>
        camera.resident.info.phase === 'answer' && camera.resident.info.bubble.includes('进来吧'),
    );
    await shot('answer');
    assert.notEqual(await p.evaluate(() => camera.resident.info.room), '次卧');
    await wait(() => lab.s.dev[2] !== 0);
    assert.equal(await p.evaluate(() => camera.resident.info.room), '次卧');
    await device('#allLightsOff');
    const before = await list();
    await wait(() => camera.resident.info.action === 'spin' && camera.resident.info.u > 0.315);
    assert.deepEqual(await list(), before);
    assert(await p.evaluate(() => camera.cat.busy));
    await shot('spin');
    await wait(() => camera.levels.every((v) => !v));
    assert((await list()).every((v) => v === 0));
    await device('#allLightsOn');
    await wait(() => camera.levels.every(Boolean));
    await device('[data-curtain="all"][data-action="close"]');
    await wait(
      () => camera.resident.info.action === 'conductClose' && camera.resident.info.u > 0.18,
    );
    await shot('paw');
    await wait(() => camera.curtainAmounts.every((v) => v === 1));
    await device('[data-curtain="1"][data-action="open"]');
    assert(await p.evaluate(() => camera.curtains[1]));
    await wait(() => camera.resident.info.action === 'pullOpen' && camera.resident.info.u > 0.28);
    await shot('curtain');
    await wait(() => camera.curtainAmounts[1] === 0);
    assert.deepEqual(await p.evaluate(() => camera.curtains), [true, false, true]);
    await wait(() => !camera.resident.info.tracking);
    assert.deepEqual(await p.evaluate(() => camera.pose), initialPose);
    assert.equal(await p.locator('.withResident').count(), 0);
    await click('#residentSettings');
    await p.locator('.rack').waitFor({ state: 'hidden' });
    await p.locator('label:has(input[value="instant"])').click();
    await p.locator('input[data-pref="auto"]').check();
    await click('#residentDaily summary');
    await click('[data-activity="drink"]');
    await wait(() => camera.resident.info.action === 'drink');
    await shot('drink');
    await device('#allLightsOff');
    assert((await list()).every((v) => v === 0));
    await p.setViewportSize({ width: 390, height: 844 });
    await shot('phone');
    await click('#residentSettings');
    await p.locator('.rack').waitFor({ state: 'hidden' });
    await shot('phone-settings');
    await p.setViewportSize({ width: 320, height: 700 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(
      'Actual WebGL build: settings, recall, manual follow, cancellation, knock/answer, 2 spins, paw, pull, daily scene, immediate mode, narrow layout OK',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
