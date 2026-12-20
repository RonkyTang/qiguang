// Weather is independent of the local device state, snapshots and command history.
// The only calls are city lookup and public weather data. Never send the scene.
(() => {
  const meteo = 'https://api.open-meteo.com/v1/forecast',
    cities = 'https://geocoding-api.open-meteo.com/v1/search',
    locate = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
  const labels = {
    0: '晴',
    1: '少云',
    2: '多云',
    3: '阴',
    45: '有雾',
    48: '雾凇',
    51: '细雨',
    53: '毛毛雨',
    55: '濛濛细雨',
    56: '冻毛雨',
    57: '冻毛雨',
    61: '小雨',
    63: '中雨',
    65: '大雨',
    66: '冻雨',
    67: '强冻雨',
    71: '小雪',
    73: '中雪',
    75: '大雪',
    77: '雪粒',
    80: '阵雨',
    81: '强阵雨',
    82: '暴雨',
    85: '阵雪',
    86: '强阵雪',
    95: '雷雨',
    96: '雷雨冰雹',
    99: '强雷暴',
  };
  const sources = { ip: '网络估算', device: '设备定位', manual: '手动选择' };
  const hub = $('#weather');
  const seconds = () => Math.floor(Date.now() / 1000);
  const text = (selector, value) => {
    $(selector).textContent = value;
  };
  const valid = (lat, lon) =>
    Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180;
  const coords = (lat, lon) => ({
    latitude: Math.round(lat * 100) / 100,
    longitude: Math.round(lon * 100) / 100,
  });
  let place = null,
    reading = null,
    issue = '',
    loading = false,
    sequence = 0,
    retryAt = 0,
    searchId = 0;
  const usingPanel = () => modal.open && !!$('#wxDetails');
  async function request(endpoint, params) {
    if (!navigator.onLine) throw Error('offline');
    const ctrl = new AbortController(),
      timeout = setTimeout(() => ctrl.abort(), 9500);
    try {
      const r = await fetch(endpoint + '?' + new URLSearchParams(params), {
        referrerPolicy: 'no-referrer',
        credentials: 'omit',
        cache: 'no-store',
        signal: ctrl.signal,
      });
      if (!r.ok) throw Error('unavailable');
      return await r.json();
    } finally {
      clearTimeout(timeout);
    }
  }
  async function currentPlace(device) {
    let point;
    if (device) {
      if (!navigator.geolocation) throw Error('position');
      const { coords: c } = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, () => reject(Error('position')), {
          maximumAge: 300000,
          timeout: 10000,
          enableHighAccuracy: false,
        }),
      );
      point = coords(c.latitude, c.longitude);
    }
    const city = await request(locate, { ...point, localityLanguage: 'zh' }).catch(() => null);
    if (!point && !valid(city?.latitude, city?.longitude)) throw Error('city');
    return {
      name: city?.city || city?.locality || city?.principalSubdivision || '当前位置',
      region: city?.principalSubdivision || '',
      source: device ? 'device' : 'ip',
      ...(point || coords(city.latitude, city.longitude)),
    };
  }
  // Querying an existing permission never prompts. First-time visitors get
  // the approximate network city until they explicitly request device location.
  async function automatic() {
    let granted = false;
    try {
      granted = (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
    } catch {}
    if (granted) {
      try {
        return await currentPlace(true);
      } catch {}
    }
    return currentPlace(false);
  }
  async function forecast(p) {
    const data = await request(meteo, {
      ...coords(p.latitude, p.longitude),
      current: 'temperature_2m,weather_code,is_day,relative_humidity_2m,cloud_cover',
      daily: 'sunrise,sunset,temperature_2m_max,temperature_2m_min',
      forecast_days: 2,
      timezone: 'auto',
      timeformat: 'unixtime',
    });
    const c = data.current;
    if (
      !Number.isFinite(c?.temperature_2m) ||
      !Number.isFinite(c.time) ||
      !Object.hasOwn(labels, c.weather_code) ||
      ![0, 1].includes(c.is_day) ||
      !data.timezone
    )
      throw Error('data');
    if (Math.abs(seconds() - c.time) > 2700) throw Error('old');
    const clock = new Intl.DateTimeFormat('zh-CN', {
      timeZone: data.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const date = new Intl.DateTimeFormat('en-CA', {
      timeZone: data.timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return {
      c,
      solar: data.daily,
      clock: (t) => clock.format(t * 1000),
      date: (t) => date.format(t * 1000),
    };
  }
  // Match solar events by the city's civil date, not by the computer's time zone.
  function skyAt(now) {
    if (!reading) return null;
    const { c, solar, date, clock } = reading;
    const index = Array.isArray(solar?.sunrise)
      ? solar.sunrise.findIndex((t) => Number.isFinite(t) && date(t) === date(now))
      : -1;
    const rise = solar?.sunrise?.[index],
      set = solar?.sunset?.[index],
      tempMax = solar?.temperature_2m_max?.[index],
      tempMin = solar?.temperature_2m_min?.[index];
    const events = rise > 0 && Number.isFinite(set) && set > rise && date(set) === date(now);
    const day = events ? now >= rise && now < set : !!c.is_day;
    const stale = Math.abs(now - c.time) > 2700;
    if (stale && !events) return null;
    const code = c.weather_code,
      cloud =
        stale || !Number.isFinite(c.cloud_cover) ? 0 : Math.min(1, Math.max(0, c.cloud_cover / 100));
    const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
    const precipitation = stale || code < 51 ? 0 : snow ? -1 : code < 61 ? 0.5 : 1;
    const sun = events ? Math.max(0, Math.min(1, Math.min(now - rise, set - now) / 4200)) : 1;
    const light = day ? 0.54 + (0.46 - 0.22 * cloud) * sun : 0.105;
    return {
      rise,
      set,
      events,
      day,
      light,
      cloud,
      precipitation,
      stale,
      phase: day ? '白天' : '夜晚',
      temp: Math.round(c.temperature_2m) + '°C',
      tempMax: Number.isFinite(tempMax) ? Math.round(tempMax) + '°C' : '',
      tempMin: Number.isFinite(tempMin) ? Math.round(tempMin) + '°C' : '',
      humidity: Number.isFinite(c.relative_humidity_2m) ? Math.round(c.relative_humidity_2m) + '%' : '',
      code,
      sky: labels[code],
      time: clock(now),
    };
  }
  function symbol(s) {
    if (!s || s.stale)
      return icon(loading ? 'RefreshCw' : navigator.onLine ? 'LocateFixed' : 'WifiOff');
    if (s.code <= 1) return icon(s.day ? 'Sun' : 'MoonStar');
    if (s.precipitation < 0) return icon('Snowflake');
    const under =
      s.code >= 95
        ? 'M13 13l-3 5h4l-3 5'
        : s.precipitation
          ? 'M7 18l-1 3m7-3-1 3m7-3-1 3'
          : s.code >= 45
            ? 'M5 18h14M8 21h8'
            : '';
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 15a5 5 0 1 1 1-9.9A6 6 0 0 1 19 8a3.6 3.6 0 0 1-.3 7H${s.code >= 95 ? 16 : 7} ${under}"/></svg>`;
  }
  function paint() {
    const s = skyAt(seconds()),
      fresh = Boolean(s && !s.stale);
    window.qiguangWeather = {
      available: fresh,
      loading,
      city: place?.name || '',
      region: place?.region || '',
      source: place ? sources[place.source] : '',
      temp: fresh ? s.temp : '',
      tempMin: fresh ? s.tempMin : '',
      tempMax: fresh ? s.tempMax : '',
      humidity: fresh ? s.humidity : '',
      sky: fresh ? s.sky : '',
      phase: s ? s.phase : '',
      cityTime: s ? s.time : '',
      sunrise: s?.events ? reading.clock(s.rise) : '',
      sunset: s?.events ? reading.clock(s.set) : '',
    };
    camera?.setOutside(s ? { light: s.light, cloud: s.cloud, precipitation: s.precipitation, time: s.time } : null);
    hub.dataset.tone = !fresh
      ? 'muted'
      : s.precipitation || s.code >= 45
        ? 'rain'
        : s.day
          ? 'sun'
          : 'moon';
    hub.setAttribute('aria-busy', String(loading));
    $('#wxIcon').innerHTML = symbol(s);
    text('#wxCity', place?.name || '室外天气');
    text('#wxTemp', fresh ? s.temp : '');
    text(
      '#wxSky',
      fresh
        ? s.sky
        : loading
          ? '更新中…'
          : !navigator.onLine
            ? '已离线'
            : reading
              ? '数据已过期'
              : '选择城市',
    );
    text('#wxPhase', s ? s.phase : '');
    text('#wxClock', s ? s.time : '');
    const flag = !navigator.onLine ? '离线' : issue || s?.stale ? '未更新' : '';
    if (flag && fresh) text('#wxSky', flag + ' · ' + s.sky);
    hub.dataset.note = flag;
    hub.title = [
      place?.name,
      place && sources[place.source],
      fresh && s.temp,
      fresh && s.sky,
      s?.phase,
      s?.time,
      flag,
      '查看天气与切换城市',
    ]
      .filter(Boolean)
      .join(' · ');
    hub.setAttribute('aria-label', hub.title);
    if (!usingPanel()) return;
    const location = place
      ? [place.name, place.region !== place.name && place.region].filter(Boolean).join(' · ')
      : '所在城市';
    text('#wxLocation', location);
    text('#wxSource', place ? sources[place.source] : '');
    const details = $('#wxDetails');
    details.dataset.tone = hub.dataset.tone;
    $('#wxReading').innerHTML = s
      ? `<div class="wxNow">${symbol(s)}<b>${fresh ? s.temp : '—'}</b><div>${fresh ? s.sky : '暂无天气'}<small>${s.phase} · 当地 ${s.time}</small></div></div>
      <div class="wxFacts"><span>日出 <b>${s.events ? reading.clock(s.rise) : '—'}</b></span><span>日落 <b>${s.events ? reading.clock(s.set) : '—'}</b></span><span>湿度 <b>${fresh && Number.isFinite(reading.c.relative_humidity_2m) ? reading.c.relative_humidity_2m + '%' : '—'}</b></span></div>`
      : '';
    text(
      '#wxInfo',
      loading
        ? '正在获取室外天气…'
        : !navigator.onLine
          ? '当前离线，联网后自动更新。'
          : issue ||
            (fresh
              ? `天气时间 ${reading.clock(reading.c.time)} · 每 15 分钟更新`
              : '暂时没有最新天气，请重试或选择城市。'),
    );
    $('#wxRefresh').disabled = loading;
    const sync = $('#wxSync');
    sync.hidden = !camera;
    if (camera) {
      sync.disabled = !s || !camera.daylight.manual;
      sync.innerHTML =
        icon(camera.daylight.manual ? 'RotateCcw' : 'Check') +
        (camera.daylight.manual ? '跟随室外' : s ? '已跟随室外' : '等待室外数据');
    }
  }
  async function update(target) {
    const id = ++sequence;
    loading = true;
    issue = '';
    paint();
    let chosen;
    try {
      if (!navigator.onLine) throw Error('offline');
      chosen =
        target === 'auto'
          ? await automatic()
          : typeof target === 'string'
            ? await currentPlace(target === 'device')
            : target;
      if (id !== sequence) return;
      const next = await forecast(chosen);
      if (id !== sequence) return;
      place = chosen;
      reading = next;
      retryAt = seconds() + 900;
    } catch (err) {
      if (id !== sequence) return;
      issue =
        err.message === 'position'
          ? '未获得设备位置，可使用网络定位或搜索城市。'
          : err.message === 'city'
            ? '无法识别城市，请手动搜索或使用设备定位。'
            : err.message === 'old'
              ? '天气数据已过期，请稍后重试。'
              : '天气暂时无法更新，请检查网络后重试。';
      if (!reading && chosen) place = chosen;
      retryAt = seconds() + 180;
    } finally {
      if (id === sequence) {
        loading = false;
        paint();
      }
    }
  }
  function refresh() {
    return update(
      !place || place.source === 'device' ? 'auto' : place.source === 'ip' ? 'ip' : place,
    );
  }
  function tick() {
    if (document.hidden) return;
    if (navigator.onLine && !loading && seconds() >= retryAt) refresh();
    else paint();
  }
  async function search(e) {
    e.preventDefault();
    const name = $('#wxQuery').value.trim(),
      id = ++searchId,
      results = $('#wxResults');
    if (!name) return;
    results.textContent = '正在搜索…';
    try {
      if (!navigator.onLine) throw Error();
      const data = await request(cities, { name, count: 8, language: 'zh' });
      if (id !== searchId || !results.isConnected) return;
      const found = (data.results || []).filter((r) => r.name && valid(r.latitude, r.longitude));
      results.textContent = found.length ? '' : '没有找到，请试试城市名或拼音。';
      for (const row of found) {
        const region = [
          ...new Set([row.admin2, row.admin1, row.country].filter((a) => a && a !== row.name)),
        ].join(' · ');
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = `<b>${escapeHTML(row.name)}</b><small>${escapeHTML(region)}</small>${icon('ChevronRight')}`;
        b.onclick = () => {
          results.replaceChildren();
          $('#wxQuery').value = '';
          update({
            name: row.name,
            region,
            source: 'manual',
            ...coords(row.latitude, row.longitude),
          });
        };
        results.appendChild(b);
      }
    } catch {
      if (id === searchId) results.textContent = '城市搜索需要联网，请稍后重试。';
    }
  }
  hub.onclick = () => {
    dialog(
      '室外天气',
      `<div id="wxDetails">
      <div class="wxCard"><div class="wxHeading"><b id="wxLocation"></b><small id="wxSource"></small></div><div id="wxReading"></div>
      <div id="wxInfo" role="status"></div></div>
      <div class="wxRow"><button id="wxSync"></button><button id="wxRefresh">${icon('RefreshCw')}刷新天气</button></div>
      <h3>所在城市</h3>
      <div class="wxRow"><button id="wxNet">${icon('Compass')}网络定位</button><button id="wxGPS">${icon('LocateFixed')}设备定位</button></div>
      <form id="wxSearch"><input id="wxQuery" autocomplete="off" maxlength="75" aria-label="搜索城市" placeholder="输入城市名或拼音" required><button>搜索</button></form>
      <div id="wxResults" aria-live="polite"></div>
      <p class="wxHelp">已授权时优先使用设备定位，否则按网络地址估算。设备坐标只保留两位小数，再用于查询城市和天气。手动选择在本页有效。</p>
      <p class="wxHelp">天气与城市搜索 · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> / GeoNames　定位 · <a href="https://www.bigdatacloud.com/" target="_blank" rel="noreferrer">BigDataCloud</a></p></div>`,
    );
    $('#wxNet').onclick = () => update('ip');
    $('#wxGPS').onclick = () => update('device');
    $('#wxRefresh').onclick = refresh;
    $('#wxSync').onclick = () => {
      camera?.followOutside();
      paint();
    };
    $('#wxSearch').onsubmit = search;
    $('#wxQuery').oninput = () => {
      searchId++;
      $('#wxResults').replaceChildren();
    };
    paint();
  };
  setInterval(tick, 15000);
  window.addEventListener('online', () => {
    retryAt = 0;
    tick();
  });
  window.addEventListener('offline', paint);
  document.addEventListener('visibilitychange', tick);
  orbitReady.then(paint);
  tick();
})();
