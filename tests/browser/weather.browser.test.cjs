// Deterministic local weather responses. Never send browser coordinates to a service.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { DIST_HTML } = require('../paths.cjs');
const file = pathToFileURL(path.resolve(process.argv[2] || DIST_HTML)).href;
const epoch = (s) => Date.parse(`2026-12-16T${s}:00Z`) / 1000;
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--disable-background-networking', '--no-first-run'],
  });
  try {
    const p = await b.newPage({
      locale: 'zh-CN',
      timezoneId: 'America/New_York',
      reducedMotion: 'reduce',
      viewport: { width: 1280, height: 840 },
    });
    p.setDefaultTimeout(7000);
    let now = epoch('09:59'),
      bad = false,
      calls = 0,
      geo = 0,
      errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(() => {
      window.allowLocation = false;
      navigator.permissions.query = async () => ({
        state: window.allowLocation ? 'granted' : 'prompt',
      });
      navigator.geolocation.getCurrentPosition = (ok, fail) =>
        window.allowLocation
          ? ok({ coords: { latitude: 22.54345, longitude: 114.0591 } })
          : fail({ code: 1 });
    });
    await p.route(/^https?:/, async (route) => {
      const u = new URL(route.request().url()),
        q = u.searchParams;
      const send = (json) => route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
      if (u.hostname === 'api.bigdatacloud.net') {
        if (q.has('latitude')) {
          geo++;
          assert.equal(q.get('latitude'), '22.54');
          assert.equal(q.get('longitude'), '114.06');
          return send({ city: '深圳' });
        }
        return send({ city: '北京', latitude: 39.9, longitude: 116.4 });
      }
      if (u.hostname === 'geocoding-api.open-meteo.com') {
        assert.equal(q.get('name'), '伦敦');
        return send({
          results: [{ name: '伦敦', country: '英国', latitude: 51.5, longitude: -0.12 }],
        });
      }
      if (u.hostname !== 'api.open-meteo.com') {
        errors.push(u.hostname);
        return route.abort();
      }
      calls++;
      assert.equal(q.get('timeformat'), 'unixtime');
      assert.equal(q.get('timezone'), 'auto');
      const london = q.get('latitude') === '51.5';
      return send({
        timezone: london ? 'Europe/London' : 'Asia/Shanghai',
        current: {
          time: now,
          temperature_2m: bad ? null : london ? -3.5 : 17.8,
          is_day: 1,
          relative_humidity_2m: 59,
          weather_code: london ? 73 : 61,
          cloud_cover: 75,
        },
        daily: {
          sunrise: [epoch(london ? '08:00' : '00:36')],
          sunset: [epoch(london ? '16:00' : '10:00')],
        },
      });
    });
    const advance = async (t) => {
      now = epoch(t);
      await p.clock.setFixedTime(new Date(now * 1000));
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    };
    const ready = () => p.waitForSelector('#weather[aria-busy="false"]');
    const header = () =>
      p.evaluate(() =>
        ['wxCity', 'wxTemp', 'wxSky', 'wxPhase', 'wxClock'].map(
          (id) => document.getElementById(id).textContent,
        ),
      );
    const state = () => p.evaluate(() => [lab.s.dev, camera.curtains, camera.site]);
    const light = () => p.evaluate(() => camera.daylight);
    await p.clock.setFixedTime(new Date(now * 1000));
    await p.goto(file);
    await p.evaluate(() => orbitReady);
    assert.equal(await p.locator('aside,#greeting,#restore').count(), 0);
    assert(await p.isVisible('#rackToggle'));
    await p.locator('#rack[hidden]').waitFor({state: 'attached'});
    await ready();
    assert.deepEqual(await header(), ['北京', '18°C', '小雨', '白天', '17:59']);
    assert.equal(geo, 0);
    assert((await light()).target > 0.5);
    const original = await state();
    await advance('10:00');
    assert.equal((await header())[3], '夜晚');
    assert.equal((await light()).target, 0.105);
    await p.click('#day');
    assert.equal((await light()).manual, true);
    assert.equal((await light()).target, 1);
    await advance('10:16');
    await ready();
    assert.equal(calls, 2);
    assert.equal((await light()).target, 1);
    await p.click('#weather');
    await p.click('#wxSync');
    assert.equal((await light()).target, 0.105);
    assert.equal((await light()).manual, false);
    await p.click('#wxGPS');
    await ready();
    assert.match(await p.innerText('#wxInfo'), /未获得/);
    await p.evaluate(() => (window.allowLocation = true));
    await p.click('#wxGPS');
    await ready();
    assert.equal(geo, 1);
    assert.equal((await header())[0], '深圳');
    await p.fill('#wxQuery', '伦敦');
    await p.press('#wxQuery', 'Enter');
    await p.click('#wxResults button');
    await ready();
    assert.deepEqual(await header(), ['伦敦', '-3°C', '中雪', '白天', '10:16']);
    assert((await light()).target > 0.5);
    bad = true;
    await p.click('#wxRefresh');
    await ready();
    assert.match(await p.innerText('#wxInfo'), /无法更新/);
    await p.context().setOffline(true);
    await p.waitForFunction(() => !navigator.onLine);
    await advance('11:05');
    assert.equal((await header())[1], '');
    assert.equal((await header())[3], '白天');
    bad = false;
    await p.context().setOffline(false);
    await p.waitForFunction(() => document.querySelector('#wxTemp').textContent === '-3°C');
    await ready();
    assert.deepEqual(await state(), original);
    assert.deepEqual(errors, []);
    for (const width of [320, 375, 390, 430, 610, 611, 775, 921, 1101, 1280]) {
      await p.setViewportSize({ width, height: 800 });
      assert(
        await p.evaluate(() => {
          const details = document.querySelector('#wxDetails');
          const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
          const weather = rect('#weather'), settings = rect('#residentSettings');
          const fits = (b) => b.width > 0 && b.height > 0 && b.left >= -1 &&
            b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1;
          // Compact layouts can stack the controls or hide the phase label.
          const separate = (a, b) => a.right <= b.left || b.right <= a.left ||
            a.bottom <= b.top || b.bottom <= a.top;
          return (
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            details.scrollWidth <= details.clientWidth + 1 &&
            fits(weather) && fits(settings) &&
            separate(weather, settings) && separate(rect('#wxPhase'), settings)
          );
        }),
        String(width),
      );
    }
    await p.click('#close');
    await p.evaluate(() => camera.selectSite(4));
    await p.waitForTimeout(150);
    assert.equal(
      await p.evaluate(() => document.getElementById('orbitView').getContext('webgl2').getError()),
      0,
    );
    console.log(
      'PASS: time zone, sunset, manual override, refresh, location, search, stale data, reconnect, device isolation, responsive panel',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
