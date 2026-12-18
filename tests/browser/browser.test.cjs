// Optional UI regression test. Run `node build.cjs` first, then supply Playwright/Chrome.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { DIST_HTML } = require('../paths.cjs');
const file = pathToFileURL(path.resolve(process.argv[2] || DIST_HTML)).href;
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--disable-background-networking', '--disable-sync', '--no-first-run'],
  });
  try {
    const errors = [],
      external = [];
    async function open({ mockVoice = false, ...opts } = {}, fallback = false) {
      const p = await b.newPage({
        viewport: { width: 1440, height: 920 },
        locale: 'zh-CN',
        offline: true,
        ...opts,
      });
      p.setDefaultTimeout(6500);
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.error(e);
      });
      p.on('request', (r) => {
        if (/^https?:/.test(r.url())) external.push(r.url());
      });
      if (mockVoice)
        await p.addInitScript(() => {
          // Exercise panel switching without asking for a microphone or contacting a service.
          window.SpeechRecognition = window.webkitSpeechRecognition = class {
            start() { this.onstart?.(); }
            abort() { this.onend?.(); }
          };
        });
      if (fallback)
        await p.addInitScript(() => {
          const ctx = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (t, ...args) {
            return t === 'webgl2' ? null : ctx.call(this, t, ...args);
          };
        });
      await p.goto(file);
      await p.evaluate(() => orbitReady);
      // Regression suite for the explicitly selectable instant mode.
      await p.evaluate(() => { residentUI.prefs.mode = 'instant'; residentUI.prefs.auto=false; });
      assert.equal(await p.evaluate(() => !!camera), !fallback);
      return p;
    }
    const p = await open({ mockVoice: true });
    const click = (s) => p.click(s),
      site = () => p.evaluate(() => camera.site),
      dev = () => p.evaluate(() => lab.s.dev),
      pose = () => p.evaluate(() => camera.pose),
      start = await dev(),
      home = await pose();
    const panels = ['.rack', '#form', '#morePanel', '#listening'];
    const showPanel = async (toggle, panel) => {
      if (await p.locator(panel).isHidden()) await click(toggle);
      await p.locator(panel).waitFor({ state: 'visible' });
      for (const other of panels)
        if (other !== panel) await p.locator(other).waitFor({ state: 'hidden' });
    };
    const ensureRack = () => showPanel('#rackToggle', '.rack');
    const device = async (selector) => {
      await ensureRack();
      if (!selector.startsWith('[data-curtain') && (await p.isVisible('#curtainPanel')))
        await click('#curtainToggle');
      await click(selector);
    };
    const more = async (selector) => {
      await showPanel('#moreToggle', '#morePanel');
      for (const id of ['#test', '#demo', '#who', '#reset', '#guide'])
        assert.equal(await p.locator(`#morePanel ${id}`).count(), 1, `${id} missing from more panel`);
      await click(`#morePanel ${selector}`);
      await p.locator('#morePanel').waitFor({ state: 'hidden' });
    };
    const keyboard = () => showPanel('#keyboardToggle', '#form');
    const send = async (t) => {
      await keyboard();
      await p.fill('#input', t);
      await click('#send');
      await p.locator('#form').waitFor({ state: 'hidden' });
    };
    const openHistory = async () => {
      await keyboard();
      await click('#form [data-tab="log"]');
      await p.locator('#historyDialog[open]').waitFor();
      await p.locator('#history').waitFor();
      await p.locator('#form').waitFor({ state: 'hidden' });
    };
    await p.waitForTimeout(520);
    assert.equal(await p.locator('aside,#greeting,#restore').count(), 0);
    assert(await p.isVisible('#rackToggle'));
    assert.equal(await p.locator('.rack[hidden]').count(), 1);
    for (const panel of [...panels, '#history'])
      assert.equal(await p.isVisible(panel), false, panel);
    assert.equal(await p.locator('#siteView option').count(), 9);
    assert.equal(await p.locator('#pins button').count(), 7);
    assert.equal(start.length, 12);
    const r = await p.locator('#scene').boundingBox();
    await showPanel('#voiceToggle', '#listening');
    await keyboard();
    assert.equal(await p.getAttribute('#voiceToggle', 'aria-pressed'), 'false');
    assert(await p.isVisible('#fault') && await p.isVisible('#examples'));
    await showPanel('#moreToggle', '#morePanel');
    assert(await p.isVisible('#morePanel #guide'));
    await ensureRack();
    await p.mouse.click(r.x + 180, r.y + 280);
    await p.locator('.rack').waitFor({ state: 'hidden' });
    assert.equal(await p.evaluate(() => lab.log.length), 0);
    await p.mouse.move(r.x + 230, r.y + 280);
    await p.mouse.down();
    await p.mouse.move(r.x + 480, r.y + 245, { steps: 7 });
    await p.mouse.up();
    await p.waitForTimeout(260);
    assert.ok(Math.abs(home.a - (await pose()).a) > 0.4);
    await p.mouse.wheel(0, -378);
    await p.waitForFunction(() => camera.pose.z > 1.12);
    await click('#recenter');
    await p.waitForFunction(() => camera.pose.z === 1 && Math.abs(camera.pose.e - 0.873) < 0.001);
    await click('#orbit');
    await p.waitForTimeout(430);
    assert.notEqual((await pose()).a, home.a);
    await click('#orbit');
    await click('#ceiling');
    assert.deepEqual(await dev(), start);
    await click('#ceiling');
    await click('#map');
    await click('button[data-enter="3"]');
    assert.equal(await site(), 3);
    await click('#ceiling');
    await p.waitForTimeout(970);
    assert.ok((await pose()).e < -0.14);
    await click('#lookLabel');
    assert.equal(await p.textContent('#dtitle'), '客厅吊灯');
    await p.locator('#slider').fill('69');
    assert.deepEqual(await dev(), start);
    assert.equal(await p.evaluate(() => camera.levels[6]), 69);
    await click('#close');
    await p.waitForFunction(() => camera.levels[6] === 0);
    await click('#lookLabel');
    await p.locator('#slider').fill('61');
    await click('#apply');
    assert.equal((await dev())[6], 61);
    await p.waitForFunction(() => camera.levels[6] === 61);
    await click('#ceiling');
    await p.waitForTimeout(925);
    assert.equal((await pose()).z, 1);
    await click('#day');
    await p.waitForTimeout(90);
    assert.equal(await p.getAttribute('#day', 'title'), '切换至白天');
    await click('#day');
    await device('[data-power="6"]');
    assert.equal((await dev())[6], 0);
    await device('[data-power="6"]');
    assert.equal((await dev())[6], 85);
    await device('[data-panel="2"]');
    await device('[data-power="10"]');
    assert(await p.isEnabled('#allLightsOn') && await p.isEnabled('#allLightsOff'));
    const mixed = await dev();
    await device('#allLightsOn');
    const full = await dev();
    assert(full.slice(0, 10).every((v, i) => v && (!mixed[i] || mixed[i] === v)));
    assert.deepEqual(full.slice(10), mixed.slice(10));
    assert.deepEqual(await p.evaluate(() => camera.levels), full.slice(0, 10));
    assert(await p.isDisabled('#allLightsOn') && await p.isEnabled('#allLightsOff'));
    await device('#allLightsOff');
    assert.deepEqual(await dev(), [...Array(10).fill(0), 24, 0]);
    assert.deepEqual(await p.evaluate(() => camera.levels), Array(10).fill(0));
    assert.equal(await p.isDisabled('#allLightsOff'), true);
    await device('#allLightsOn');
    assert(await p.isDisabled('#allLightsOn'));
    assert((await dev()).slice(0, 10).every(Boolean));
    await send('关闭所有灯');
    assert((await dev()).slice(0, 10).every((n) => !n));
    assert.equal(await p.locator('#cancel,#commit,.waitbar').count(), 0);
    await send('把灯打开');
    await click('#stream [data-say="次卧"]');
    assert.equal((await dev())[2], 80);
    await openHistory();
    await click('#closeHistory');
    await p.locator('#history').waitFor({ state: 'hidden' });
    await openHistory();
    await click('#history [data-review="1"]');
    await p.locator('#history').waitFor({ state: 'hidden' });
    assert.equal(await p.evaluate(() => review.id), 1);
    assert(await p.isVisible('#live'));
    await click('#live');
    await p.locator('#live').waitFor({ state: 'hidden' });
    assert.equal((await dev())[2], 80);
    await more('#who');
    await click('[data-role="1"]');
    await ensureRack();
    assert(await p.isDisabled('#allLightsOff') && await p.isDisabled('#allLightsOn'));
    await send('关闭主卧灯');
    assert.equal(await p.evaluate(() => lab.log.at(-1).code), 'denied');
    await more('#who');
    await click('[data-role="0"]');
    const saved = await dev();
    await more('#demo');
    await click('#pauseDemo');
    for (let i = 0; i < 9; i++) await click('#skipDemo');
    assert.equal(await p.evaluate(() => tour.i), 9);
    assert.equal((await dev())[0], 20);
    assert.equal((await dev())[6], 0);
    await click('#exitDemo');
    assert.deepEqual(await dev(), saved);
    await more('#test');
    assert.ok((await p.textContent('.metric.good')).includes('全部用例通过'));
    await click('#doneCheck');
    await more('#reset');
    await click('#clear');
    assert.deepEqual(await dev(), start);
    assert.equal(await site(), 0);
    console.log(
      'Desktop: rotation, zoom, orbit, plan, lighting preview, execution, roles, review and demo OK',
    );
    await p.close();
    // Sample physical points across three wall tops, not a fixed screen crop.
    // Flat section faces should stay continuous across the full turn, even
    // when the outside walls pass through their rising/lowering transition.
    const sweep = await open({ reducedMotion: 'reduce' });
    const spans = await sweep.evaluate(async () => {
      const canvas = document.querySelector('#orbitView');
      const gl = canvas.getContext('webgl2');
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      const uniform = (name) => gl.getUniform(program, gl.getUniformLocation(program, name));
      const key = (key) => canvas.dispatchEvent(new KeyboardEvent('keydown', { key }));
      for (let i = 0; i < 6; i++) key('ArrowUp');
      const bands = [];
      for (let i = 0; i < 24; i++) {
        key('ArrowLeft');
        await new Promise(requestAnimationFrame);
        camera.adjustLayout({ width: 0 });
        const { width, height } = canvas;
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const [ox, oy, oz] = uniform('origin'),
          [sx, sy] = uniform('shift');
        const right = uniform('rightV'),
          up = uniform('upV');
        const z = 1.07 + 0.34 * Math.sin(camera.pose.e);
        function sample(x, y) {
          const dot = (v) => v[0] * (x - ox) + v[1] * (y - oy) + v[2] * (z - oz);
          const u = Math.floor(((1 + sx + dot(right)) * width) / 2);
          const v = Math.floor(((1 + sy + dot(up)) * height) / 2);
          return pixels[4 * (v * width + u)];
        }
        const reds = [];
        for (let j = 0; j <= 50; j++) {
          const t = j / 50;
          reds.push(sample(5, 2.3 + 2.4 * t), sample(2.1 + 1.63 * t, 5.1), sample(2.9 + t, 6.25));
        }
        bands.push([Math.min(...reds), Math.max(...reds), gl.getError()]);
      }
      return bands;
    });
    for (const [lo, hi, err] of spans) {
      assert.equal(err, 0);
      assert.ok(lo > 140 && hi - lo < 30, `Discontinuous cutaway: ${JSON.stringify(spans)}`);
    }
    console.log('Cutaway: 3 partitions, 24 directions, 3672 surface samples OK');
    await sweep.close();
    const m = await open({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    const glError = () =>
      m.evaluate(() => document.querySelector('#orbitView').getContext('webgl2').getError());
    for (let i = 1; i <= 8; i++) {
      await m.tap('#map');
      await m.tap(`button[data-enter="${i}"]`);
      assert.equal(await m.evaluate(() => camera.site), i);
      await m.tap('#ceiling');
      assert.ok((await m.evaluate(() => camera.pose.e)) < 0);
      await m.waitForTimeout(80);
      assert.equal(await glError(), 0);
      await m.tap('#ceiling');
    }
    await m.tap('#nextRoom');
    assert.equal(await m.evaluate(() => camera.site), 0);
    await m.tap('#previousRoom');
    assert.equal(await m.evaluate(() => camera.site), 8);
    for (let width of [320, 375, 390, 430, 768, 1024, 1280]) {
      await m.setViewportSize({ width, height: 812 });
      await m.waitForTimeout(105);
      const dims = await m.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
      assert.ok(dims[1] <= dims[0] + 1, JSON.stringify(dims));
      assert(await m.isVisible('#rackToggle'), `Device toggle at ${width}px`);
    }
    await m.close();
    console.log('Mobile: eight entries, fixture views, reduced motion, seven viewport widths OK');
    const f = await open({}, true);
    await f.waitForSelector('#homePic.loaded');
    assert.equal(await f.locator('#map').isVisible(), false);
    assert.ok(await f.evaluate(() => document.querySelector('#homePic').width > 1000));
    await f.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('Fallback picture, offline operation and console checks OK');
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
