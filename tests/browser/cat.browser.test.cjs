// Optional, read-only test of the finished HTML. Requires Playwright + Chromium/WebGL 2.
// node cat-browser-test.cjs [path/to/栖光-实景住宅.html]  (CHROME_PATH overrides Chromium)
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const { DIST_HTML } = require('../paths.cjs');
const file = pathToFileURL(process.argv[2] || DIST_HTML).href;
const errors = [],
  external = [];
const frames = (p) =>
  p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const view = (p) => p.evaluate(() => ({ site: camera.site, pose: camera.pose }));
const cat = (p) => p.evaluate(() => camera.cat);

async function load(p) {
  await p.goto(file);
  await p.evaluate(() => orbitReady);
  assert(await p.evaluate(() => !!camera?.cat), 'Cat or WebGL 2 unavailable (static fallback)');
  assert(await p.evaluate(() => location.protocol === 'file:' && !navigator.onLine));
  assert.equal(await p.locator('aside,#greeting,#restore').count(), 0);
  assert(await p.isVisible('#rackToggle'));
  await p.locator('#rack[hidden]').waitFor({state: 'attached'});
  await p.waitForFunction(() => {
    const img = document.querySelector('#catFind img');
    return (
      img.complete &&
      img.naturalWidth > 0 &&
      !document.querySelector('#scene').getAnimations().length &&
      camera.cat.visible &&
      camera.cat.point &&
      !camera.cat.air
    );
  });
  await mode(p, false);
}

async function mode(p, playing) {
  await p.waitForFunction((playing) => camera.cat.playing === playing, playing);
  assert.equal(await p.locator('#catFind').getAttribute('aria-expanded'), String(playing));
  for (const id of ['#catBar', '#catLeave']) assert.equal(await p.isVisible(id), playing, id);
  assert.equal(await p.isVisible('dialog[open]'), false, 'Unexpected dialog');
  const gl = await p.evaluate(() => {
    const ctx = document.querySelector('#orbitView').getContext('webgl2');
    return ctx && !ctx.isContextLost() ? ctx.getError() : 'lost';
  });
  assert.equal(gl, 0, `WebGL: ${gl}`);
}

// Hit the actual mesh projection, not the paw marker, a room pin, or the avatar.
// Observe the trusted pointerdown too: a touch browser may retarget a nearby button.
async function bodyGesture(p, touch, drag) {
  const { x, y, dx, target } = await p.evaluate(() => {
    const b = document.querySelector('#scene').getBoundingClientRect();
    const q = camera.cat.point;
    const x = Math.round(b.left + q.x),
      y = Math.round(b.top + q.y);
    window.catTestPress = null;
    window.addEventListener(
      'pointerdown',
      (e) => {
        const { point, visible } = camera.cat;
        const rect = document.querySelector('#scene').getBoundingClientRect();
        window.catTestPress = {
          trusted: e.isTrusted,
          type: e.pointerType,
          id: e.target.id,
          onCat:
            visible &&
            !!point &&
            Math.hypot(e.clientX - rect.left - point.x, e.clientY - rect.top - point.y) <= point.r,
        };
      },
      { capture: true, once: true, passive: true },
    );
    const dx = (q.x > b.width / 2 ? -1 : 1) * Math.min(145, b.width * 0.23);
    return { x, y, dx, target: document.elementFromPoint(x, y)?.id };
  });
  assert.equal(target, 'orbitView', `Projected point (${x},${y}) covered by #${target}`);
  if (drag) await rotate(p, touch, x, y, dx);
  else if (touch) await p.touchscreen.tap(x, y);
  else await p.mouse.click(x, y);
  assert.deepEqual(await p.evaluate(() => window.catTestPress), {
    trusted: true,
    type: touch ? 'touch' : 'mouse',
    id: 'orbitView',
    onCat: true,
  });
}

const touchSessions = new WeakMap();
async function rotate(p, touch, x, y, dx) {
  if (touch) {
    // Playwright's tap cannot produce a swipe. Send Chromium a real touch sequence.
    const session = touchSessions.get(p);
    const send = (type, touchPoints) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x, y }]);
    for (let i = 1; i <= 7; i++) await send('touchMove', [{ x: x + (dx * i) / 7, y }]);
    await send('touchEnd', []);
  } else {
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx, y, { steps: 7 });
    await p.mouse.up();
  }
}

async function mobileLayout(p, widths) {
  for (const width of widths) {
    await p.setViewportSize({ width, height: 844 });
    await frames(p);
    const issues = await p.evaluate((width) => {
      const problems = [];
      if (innerWidth > width + 1 || document.documentElement.scrollWidth > width + 1)
        problems.push(`page: ${innerWidth}/${document.documentElement.scrollWidth}`);
      const scene = document.querySelector('#scene').getBoundingClientRect();
      const required = ['#catFind'];
      if (camera.cat.playing)
        required.push(
          '#catLeave',
          '#catBar',
          ...['pet', 'paw', 'toy'].map((key) => `#catBar button[data-play="${key}"]`),
        );
      for (const selector of required) {
        const el = document.querySelector(selector);
        if (!el?.getClientRects().length) {
          problems.push(`${selector} missing or hidden`);
          continue;
        }
        const b = el.getBoundingClientRect(),
          name = el.id || el.dataset.play;
        if (
          b.left < Math.max(0, scene.left) - 1 ||
          b.right > Math.min(width, scene.right) + 1 ||
          b.top < Math.max(0, scene.top) - 1 ||
          b.bottom > Math.min(innerHeight, scene.bottom) + 1
        )
          problems.push(`${name} outside scene: ${JSON.stringify(b)}`);
        if (
          el.matches('button') &&
          !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
        )
          problems.push(`${name} covered`);
      }
      return problems;
    }, width);
    assert.deepEqual(issues, [], `Mobile ${width}px: ${issues.join('; ')}`);
  }
}

async function exercise(browser, touch) {
  const label = touch ? 'Mobile' : 'Desktop';
  const context = await browser.newContext({
    offline: true,
    serviceWorkers: 'block',
    locale: 'zh-CN',
    isMobile: touch,
    hasTouch: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 920 },
    deviceScaleFactor: touch ? 2 : 1,
    reducedMotion: touch ? 'reduce' : 'no-preference',
  });
  const p = await context.newPage();
  if (touch) {
    // Attaching an input session may reset the renderer's online flag. Set up
    // touch before navigation and re-apply offline emulation for the whole test.
    touchSessions.set(p, await context.newCDPSession(p));
    await touchSessions.get(p).send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
  }
  p.setDefaultTimeout(12000);
  const press = (selector) => (touch ? p.tap(selector) : p.click(selector));
  const error = (message) => errors.push(`${label}: ${String(message).slice(0, 600)}`);
  p.on('pageerror', error);
  p.on('crash', () => error('page crashed'));
  p.on('console', (m) => {
    if (m.type() === 'error') error(m.text());
  });
  context.on('request', (r) => {
    if (r.url() !== file && !/^(data|blob):/.test(r.url())) external.push(r.url().slice(0, 300));
  });
  p.on('websocket', (socket) => external.push(socket.url()));
  try {
    await load(p);
    const home = await view(p);
    assert.equal(home.site, 0);
    await bodyGesture(p, touch, false);
    await mode(p, true);
    const paused = await cat(p);
    // Tap the body at 390 px, then exercise every action and exit at the narrowest width.
    if (touch) await mobileLayout(p, [390, 430, 375, 320]);
    for (const key of ['pet', 'paw', 'toy']) {
      const selector = `#catBar button[data-play="${key}"]`;
      await press(selector);
      await p.waitForFunction((key) => camera.cat.playing && camera.cat.action === key, key);
      await frames(p);
      const active = await p
        .locator('#catBar button.responding')
        .evaluateAll((btns) => btns.map((b) => b.dataset.play));
      assert.deepEqual(active, [key]);
      const current = await cat(p);
      assert.deepEqual(
        [current.x, current.y, current.z],
        [paused.x, paused.y, paused.z],
        'Walk not paused',
      );
      assert.deepEqual(await view(p), home, `Main camera changed during ${key}`);
    }
    if (touch) await mobileLayout(p, [320]); // allow for the longer response beside the avatar
    const scene = await p.locator('#scene').boundingBox();
    await rotate(p, touch, scene.x + scene.width / 2, scene.y + scene.height / 2, scene.width * 0.16);
    await frames(p);
    await mode(p, true);
    assert.notEqual((await cat(p)).action, 'pet', 'Visit drag triggered a pet');
    assert.deepEqual(await view(p), home, 'Visit drag rotated the main view');
    await press('#catLeave');
    await mode(p, false);
    await p.waitForFunction(({ x, y }) => {
      const c = camera.cat;
      return !c.playing && c.speed > 0 && Math.hypot(c.x - x, c.y - y) > 0.2;
    }, paused);
    assert.deepEqual(await view(p), home, 'Main camera changed on exit');
    if (touch) await mobileLayout(p, [320, 375, 430, 390]);

    // Reopen the real file to get a stationary, unobscured target for the drag.
    await load(p);
    await bodyGesture(p, touch, true);
    // A mouse release can coast. Compare against the user's settled view, not
    // an intermediate frame of the orbit animation.
    await p.waitForFunction((angle) => {
      const a = camera.pose.a;
      if (window.catTestYaw !== a) {
        window.catTestYaw = a;
        window.catTestSince = performance.now();
      }
      return Math.abs(a - angle) > 0.1 && performance.now() - window.catTestSince > 200;
    }, home.pose.a);
    await mode(p, false);
    const rotated = await view(p);
    assert.equal(rotated.site, home.site);
    await press('#catFind img');
    await mode(p, true);
    await frames(p);
    assert.deepEqual(await view(p), rotated, 'Avatar reset the rotated camera');
    if (touch) await press('#catFind img');
    else await p.keyboard.press('Escape');
    await mode(p, false);
    await frames(p);
    assert.deepEqual(await view(p), rotated, 'Rotated camera not restored');
    console.log(
      `${label} OK: body, avatar, pet/paw/toy, pause/resume, drag vs click, exit, camera, WebGL`,
    );
    if (touch)
      console.log('Mobile: actions and exit tapped at 320 px; layout OK at 320, 375, 390, 430 px');
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--disable-background-networking', '--disable-sync', '--no-first-run'],
  });
  try {
    await exercise(browser, false);
    await exercise(browser, true);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('PASS: local file offline, no external requests or console/page errors');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err, { errors, external });
  process.exitCode = 1;
});
