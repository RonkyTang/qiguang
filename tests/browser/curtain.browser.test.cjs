const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const { DIST_HTML } = require('../paths.cjs');
const file = require('url').pathToFileURL(process.argv[2] || DIST_HTML).href;
(async () => {
  const errors = [];
  const b = await chromium.launch({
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
    const page = async (mobile = false, fallback = false) => {
      const p = await b.newPage({
        locale: 'zh-CN',
        offline: true,
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        isMobile: mobile,
        hasTouch: mobile,
        reducedMotion: mobile ? 'reduce' : 'no-preference',
      });
      p.setDefaultTimeout(8500);
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.error(e.message);
      });
      p.on('request', (r) => {
        if (/^https?:/.test(r.url())) errors.push(r.url());
      });
      if (fallback)
        await p.addInitScript(() => {
          const get = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (t, ...args) {
            return t === 'webgl2' ? null : get.call(this, t, ...args);
          };
        });
      await p.goto(file);
      await p.evaluate(() => orbitReady);
      // Regression suite for the explicitly selectable instant mode.
      await p.evaluate(() => { residentUI.prefs.mode = 'instant'; residentUI.prefs.auto=false; });
      assert.equal(await p.evaluate(() => !!camera), !fallback);
      return p;
    };
    const controls = (p, touch = false) => {
      const click = (s) => (touch ? p.tap(s) : p.click(s));
      const rack = async (open = true) => {
        if ((await p.isVisible('.rack')) !== open) await click('#rackToggle');
        await p.locator('.rack').waitFor({ state: open ? 'visible' : 'hidden' });
      };
      // The drawer can close independently of the selected device tab.
      const curtains = async (selector) => {
        await rack();
        if (!(await p.isVisible('#curtainPanel'))) await click('#curtainToggle');
        await p.locator('#curtainPanel').waitFor();
        if (selector) await click(selector);
      };
      const more = async (selector) => {
        if (!(await p.isVisible('#morePanel'))) await click('#moreToggle');
        await p.locator('.rack').waitFor({ state: 'hidden' });
        await click(`#morePanel ${selector}`);
      };
      return { click, rack, curtains, more };
    };
    const p = await page();
    const { click, rack, curtains, more } = controls(p);
    const shot = (name) => (process.env.SNAPSHOTS ? p.screenshot({ path: name + '.png' }) : undefined);
    const btn = (i, a) => `[data-curtain="${i}"][data-action="${a}"]`,
      close = (i) => curtains(btn(i, 'close')),
      open = (i) => curtains(btn(i, 'open'));
    const state = () => p.evaluate(() => camera.curtains.map(Number).join(''));
    const code = () => p.evaluate(() => lab.log.at(-1).code);
    const keyboard = async () => {
      if (!(await p.isVisible('#form'))) await click('#keyboardToggle');
      await p.locator('#form').waitFor();
      await p.locator('.rack').waitFor({ state: 'hidden' });
    };
    const send = async (t) => {
      await keyboard();
      await p.fill('#input', t);
      await click('#send');
      await p.locator('#form').waitFor({ state: 'hidden' });
    };
    const fixture = () =>
      p.evaluate(() => ({
        site: camera.site,
        pose: camera.pose,
        lights: camera.levels,
        dev: lab.s.dev,
      }));
    const initial = await fixture();
    assert.equal(initial.dev.length, 12);
    await p.waitForTimeout(580);
    await shot('entry');
    const sceneBefore = await p.locator('#scene').boundingBox();
    assert(!(await p.isVisible('.rack')));
    await rack();
    await click('#curtainToggle');
    assert(await p.isVisible('#curtainPanel'));
    assert(!(await p.isVisible('#devices')));
    assert.deepEqual(await p.locator('#scene').boundingBox(), sceneBefore);
    assert.equal(await state(), '000');
    await close(1);
    assert.equal(await state(), '010');
    await p.waitForFunction(() => camera.curtainAmounts[1] > 0 && camera.curtainAmounts[1] < 1);
    await p.waitForFunction(() => camera.curtainAmounts[1] === 1);
    await shot('open');
    await open(1);
    await close(0);
    await close(2);
    assert.equal(await state(), '101');
    await close('all');
    assert.equal(await state(), '111');
    await open('all');
    assert.equal(await state(), '000');
    assert.deepEqual(await fixture(), initial);
    await send('关闭主卧窗帘');
    assert.equal(await code(), 'done');
    assert.equal(await state(), '010');
    const historyId = await p.evaluate(() => lab.log.at(-1).id);
    await send('打开所有窗帘');
    assert.equal(await state(), '000');
    await keyboard();
    await click('#form [data-tab="log"]');
    await p.locator('#historyDialog[open]').waitFor();
    await p.locator('#history').waitFor();
    await click('#closeHistory');
    await p.locator('#history').waitFor({ state: 'hidden' });
    await keyboard();
    await click('#form [data-tab="log"]');
    await click(`#history [data-review="${historyId}"]`);
    await p.locator('#history').waitFor({ state: 'hidden' });
    assert.equal(await state(), '010');
    await curtains();
    assert.equal(await p.locator('#curtainPanel button:enabled').count(), 0);
    await rack(false);
    assert(await p.isVisible('#live'));
    await click('#live');
    assert.equal(await state(), '000');
    await send('关闭所有窗帘');
    assert.equal(await state(), '111');
    await send('打开所有窗帘');
    await more('#who');
    await click('[data-role="1"]');
    assert.equal(await state(), '000');
    await curtains();
    assert.equal(await p.locator('#curtainPanel [data-curtain]:enabled').count(), 2);
    await send('关闭主卧窗帘');
    assert.equal(await code(), 'denied');
    await send('关闭所有窗帘');
    assert.equal(await code(), 'denied');
    assert.equal(await state(), '000');
    await close(0);
    assert.equal(await state(), '100');
    await send('打开所有窗帘');
    assert.equal(await code(), 'denied');
    assert.equal(await state(), '100');
    await curtains();
    await shot('guest');
    await send('请把客厅的窗帘拉开');
    assert.equal(await state(), '000');
    await more('#who');
    await click('[data-role="0"]');
    await keyboard();
    await click('#fault');
    await close(2);
    assert(!(await p.isVisible('#form')));
    assert.equal(await code(), 'failed');
    assert.equal(await state(), '000');
    await close(2);
    assert.equal(await state(), '001');
    await more('#demo');
    await click('#pauseDemo');
    assert.equal(await state(), '001');
    await curtains();
    assert.equal(await p.locator('#curtainPanel button:enabled').count(), 0);
    await rack(false);
    await click('#exitDemo');
    assert.equal(await state(), '001');
    await click('#catFind');
    await p.waitForSelector('#catBar');
    await close(0);
    assert.equal(await state(), '101');
    await rack(false);
    assert(await p.isVisible('#catBar'));
    assert.deepEqual(await fixture(), initial);
    await click('#catLeave');
    await curtains();
    await click('#curtainToggle');
    assert(await p.isVisible('#devices'));
    await click('[data-panel="2"]');
    await click('#curtainToggle');
    await click('#curtainToggle');
    assert(await p.isVisible('#devices [data-device="11"]'));
    await click('#curtainToggle');
    await click('[data-panel="0"]');
    assert(await p.isVisible('#devices [data-device="0"]'));
    await rack(false);
    await click('#expand');
    await p.waitForFunction(() => !!document.fullscreenElement);
    await open('all');
    assert.equal(await state(), '000');
    await close('all');
    assert.equal(await state(), '111');
    await rack(false);
    await click('#expand');
    await p.waitForFunction(() => !document.fullscreenElement);
    await more('#reset');
    await click('#clear');
    assert.equal(await state(), '000');
    await rack();
    assert(await p.isVisible('#devices'));
    assert(!(await p.isVisible('#curtainPanel')));
    assert.deepEqual(await fixture(), initial);
    await p.evaluate(() => {
      camera.setCurtain(1, true);
      camera.selectSite(4);
    });
    assert.equal(await state(), '010');
    await curtains();
    assert.equal(await p.getAttribute(btn(1, 'close'), 'aria-pressed'), 'true');
    await open(1);
    assert.equal(await state(), '000');
    assert.equal(await p.evaluate(() => camera.site), 4);
    for (const [id, site] of [
      [0, 3],
      [1, 8],
      [2, 7],
    ]) {
      await curtains(`[data-window="${id}"]`);
      assert.equal(await p.evaluate(() => camera.site), site);
      assert.equal(await state(), '000');
      await close(id);
      await p.waitForFunction(
        (i) => camera.curtainAmounts[i] > 0.09 && camera.curtainAmounts[i] < 1,
        id,
      );
      await open(id);
      await p.waitForFunction((i) => camera.curtainAmounts[i] === 0, id);
      assert.equal(await p.evaluate(() => camera.site), site);
    }
    await p.close();
    console.log('Desktop OK');
    const m = await page(true);
    const mobile = controls(m, true);
    await mobile.curtains(btn('all', 'close'));
    await mobile.curtains(btn(1, 'open'));
    assert.deepEqual(await m.evaluate(() => camera.curtainAmounts), [1, 0, 1]);
    for (const width of [
      390, 320, 360, 375, 430, 610, 611, 660, 768, 920, 921, 980, 1100, 1151, 1280,
    ]) {
      await m.setViewportSize({ width, height: 844 });
      await m.waitForTimeout(100);
      await mobile.curtains();
      const issues = await m.evaluate(() => {
        const out = [],
          rect = (t) => document.querySelector(t).getBoundingClientRect();
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push('overflow');
        // The rack overlays the scene; its controls must fit and remain dismissible.
        const drawer = rect('.rack'), nav = rect('#deviceNav'), tab = rect('#curtainToggle');
        if (drawer.left < -1 || drawer.right > innerWidth + 1 ||
            drawer.top < -1 || drawer.bottom > innerHeight + 1) out.push('rack outside viewport');
        if (Math.min(tab.right, nav.right) - Math.max(tab.left, nav.left) > 1 &&
            Math.min(tab.bottom, nav.bottom) - Math.max(tab.top, nav.top) > 1)
          out.push('curtain toggle overlaps device navigation');
        const toggle = document.querySelector('#rackToggle'), b = toggle.getBoundingClientRect();
        if (!toggle.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))
          out.push('rack toggle hidden or covered');
        for (const el of document.querySelectorAll(
          '#curtainPanel, .curtainCard, .curtainRoom, #curtainPanel button, .rackHead, #curtainToggle',
        ))
          if (el.scrollWidth > el.clientWidth + 1)
            out.push([el.className || el.innerText, el.scrollWidth, el.clientWidth]);
        return out;
      });
      if (process.env.SNAPSHOTS && [390, 320, 921].includes(width))
        await m.screenshot({ path: `m${width}.png` });
      console.log('layout', width, issues);
      if (issues.length) errors.push({ width, issues });
    }
    await m.setViewportSize({ width: 320, height: 720 });
    await mobile.more('#who');
    await m.tap('[data-role="1"]');
    await mobile.curtains();
    if (process.env.SNAPSHOTS) await m.screenshot({ path: 'mguest.png' });
    await mobile.curtains(btn(0, 'open'));
    assert.deepEqual(await m.evaluate(() => camera.curtainAmounts), [0, 0, 1]);
    await m.close();
    const f = await page(false, true);
    await controls(f).curtains(btn('all', 'close'));
    assert.deepEqual(await f.evaluate(() => lab.s.curtains), [true, true, true]);
    await f.close();
    assert.deepEqual(errors, []);
    console.log('Mobile, offline, fallback OK');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
