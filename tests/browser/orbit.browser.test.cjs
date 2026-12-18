const { chromium } = require('playwright'),
  path = require('path'),
  { pathToFileURL } = require('url'),
  assert = require('assert').strict;
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--disable-background-networking', '--disable-sync', '--no-first-run'],
  });
  const { DIST_HTML } = require('../paths.cjs');
  const url = pathToFileURL(path.resolve(process.argv[2] || DIST_HTML)).href,
    errors = [],
    requests = [];
  async function open(options = {}, still = false) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 920 },
      locale: 'zh-CN',
      ...options,
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) requests.push(r.url());
    });
    if (still)
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === 'webgl2' ? null : get.call(this, type, ...args);
        };
      });
    await page.goto(url);
    await page.evaluate(() => orbitReady);
    page.setDefaultTimeout(4500);
    await page.waitForTimeout(550);
    return page;
  }
  try {
    const p = await open(),
      pose = () => p.evaluate(() => camera.pose),
      wait = (ms) => p.waitForTimeout(ms);
    const start = await pose(),
      model = await p.locator('#scene').boundingBox();
    assert.equal(start.a, 0.483);
    const near = (a, b, t = 0.004) => assert(Math.abs(a - b) < t, `${a} is not within ${t} of ${b}`);
    const drag = async (x, y, dx, dy, hold = 140) => {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + dx, y + dy, { steps: 9 });
      if (hold) await wait(hold);
      await p.mouse.up();
    };
    const cx = model.x + model.width / 2,
      cy = model.y + model.height / 2;
    await drag(cx, cy, 182, 85, 0);
    let atRelease = await pose();
    await wait(400);
    let glide = await pose();
    assert(glide.a < atRelease.a - 0.025 && glide.e > start.e + 0.12);
    await wait(1000);
    const settled = await pose();
    await wait(200);
    near((await pose()).a, settled.a, 0.002);
    await p.mouse.dblclick(cx, cy);
    await wait(1280);
    near((await pose()).a, start.a);
    console.log('PASS mouse orbit, pitch, glide, damping, double click');
    for (let j = 0; j < 4; j++) {
      const dx = (model.width * Math.PI) / 2 / 4.45;
      await drag(cx + dx / 2, cy, -dx, 0);
      await wait(500);
      const curr = await pose();
      near(curr.a, start.a + (Math.PI / 2) * (j + 1), 0.011);
      assert(
        await p.evaluate(() => {
          const gl = document.querySelector('#orbitView').getContext('webgl2');
          return gl.getError() === gl.NO_ERROR;
        }),
      );
    }
    await p.click('#recenter');
    await wait(800);
    console.log('PASS 90°, 180°, 270°, 360°');
    const pin = p.locator('.pin').first(),
      r = await pin.boundingBox();
    await drag(r.x + 12, r.y + 10, 110, 20);
    await wait(530);
    assert(!(await p.locator('dialog').isVisible()));
    assert.equal(await p.evaluate(() => lab.log.length), 0);
    await pin.click();
    await p.locator('#slider').waitFor();
    await p.click('#close');
    await p.click('#recenter');
    await wait(900);
    await p.click('.cat');
    assert(await p.locator('#meow').isVisible());
    assert((await p.textContent('#meow')).includes('呼噜'));
    console.log('PASS label drag vs. click, cat hotspot');
    await p.mouse.move(cx - 150, cy - 70);
    await p.mouse.wheel(0, -260);
    await wait(720);
    let z = await pose();
    assert(z.z > 1.25 && z.x > 0.03 && z.y > 0.01);
    await p.keyboard.down('Shift');
    await drag(cx, cy, -110, -60);
    await p.keyboard.up('Shift');
    await wait(600);
    assert((await pose()).x < z.x - 0.07);
    await p.click('#orbit');
    await wait(850);
    let spinning = await pose();
    assert(spinning.a > start.a + 0.05);
    near(spinning.z, 1);
    await drag(cx, cy, 63, 0);
    assert.equal(await p.getAttribute('#orbit', 'aria-pressed'), 'false');
    await p.click('#recenter');
    await wait(950);
    assert.deepEqual(await pose(), start);
    console.log('PASS pointer zoom, pan, orbit handoff, reset');
    await p.fill('#input', '打开卧室灯');
    await p.press('#input', 'Enter');
    await wait(600);
    const before = await p.evaluate(() => JSON.stringify([lab.s, lab.log]));
    await p.click('#expand');
    await wait(650);
    await drag(cx, cy, 230, 70);
    await wait(420);
    await p.click('#recenter');
    await wait(1200);
    await p.click('#expand');
    await wait(680);
    assert.equal(await p.evaluate(() => JSON.stringify([lab.s, lab.log])), before);
    await p.locator('#orbitView').focus();
    await p.keyboard.press('ArrowLeft');
    await wait(630);
    near((await pose()).a, start.a + Math.PI / 12);
    await p.keyboard.press('Home');
    await wait(900);
    assert.deepEqual(await pose(), start);
    console.log('PASS expanded view, state isolation, keyboard');
    await p.close();
    const mobile = await open({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    });
    const cdp = await mobile.context().newCDPSession(mobile);
    const touch = (type, points) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      });
    await touch('touchStart', [[106, 220]]);
    await touch('touchMove', [[203, 250]]);
    await touch('touchEnd', []);
    await mobile.waitForTimeout(120);
    const m1 = await mobile.evaluate(() => camera.pose);
    assert(m1.a < -0.3);
    await mobile.waitForTimeout(280);
    assert.deepEqual(await mobile.evaluate(() => camera.pose), m1);
    await touch('touchStart', [
      [155, 220],
      [250, 220],
    ]);
    await touch('touchMove', [
      [97, 219],
      [310, 222],
    ]);
    await touch('touchEnd', []);
    await mobile.waitForTimeout(160);
    assert((await mobile.evaluate(() => camera.pose)).z > 1.8);
    await mobile.tap('#recenter');
    await mobile.waitForTimeout(40);
    assert.deepEqual(await mobile.evaluate(() => camera.pose), start);
    assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobile.close();
    console.log('PASS touch orbit, pinch, reduced motion');
    const still = await open({}, true);
    assert(await still.locator('#homePic.loaded').isVisible());
    assert(!(await still.locator('#orbit').isVisible()));
    await still.locator('.pin').first().click();
    await still.locator('#slider').waitFor();
    await still.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    console.log('PASS fallback, no external requests or page errors');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
