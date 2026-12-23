const { randomBytes } = require('node:crypto');
const { Readable } = require('node:stream');
const { isIP } = require('node:net');

const VALID_QUALITIES = new Set(['best', '320', '128', 'm4a']);
const VALID_CHANNELS = new Set(['qqmusic', 'wechat', 'qq']);
const ALLOWED_MEDIA_SUFFIXES = ['.qq.com', '.gtimg.cn', '.gtimg.com', '.qpic.cn'];

function isAllowedMediaUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  let url;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  if (isIP(host)) return false;
  return ALLOWED_MEDIA_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
}

function normalizeEndpoint(rawUrl, inContainer = false) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) throw new Error('请填写 QQ 音乐 API 服务地址。');
  let url;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new Error('QQ 音乐 API 地址格式无效。');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('QQ 音乐 API 仅支持 HTTP 或 HTTPS 协议。');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('API 地址请勿包含账号、密码、查询参数或片段。');
  }
  if (inContainer && ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(url.hostname.toLowerCase())) {
    url.hostname = 'host.docker.internal';
  }
  url.pathname = url.pathname.replace(/\/+$/, '');
  return url.toString().replace(/\/+$/, '');
}

function extractSessionToken(cookieText = '', setCookieHeader = '') {
  const sources = [String(cookieText || ''), String(setCookieHeader || '')];
  for (const src of sources) {
    const match = src.match(/(?:^|[;\s,])qqmusic_session=([^;\s,]+)/i);
    if (match && match[1]) return match[1].trim();
  }
  if (typeof cookieText === 'string' && cookieText.trim() && !cookieText.includes('=') && cookieText.trim().length >= 16) {
    return cookieText.trim();
  }
  return '';
}

function mapQrFailureHint(body = {}) {
  const hint = String(body?.failureHint || body?.upstreamErrorKey || '').toLowerCase();
  const upstreamCode = Number(body?.upstreamCode);
  if (upstreamCode === 20279 || hint.includes('device-limit')) {
    return '当前账号登录设备数量已达上限（20279）。请在 QQ 音乐 App「设置 → 设备管理」中移除不常用设备后重新扫码。';
  }
  if (hint.includes('rate-limited')) {
    return '扫码操作过于频繁，请等待约 30 秒后再重新获取二维码。';
  }
  if (hint.includes('wrong-scan-app')) {
    return '扫码使用的 App 与当前通道不匹配，请切换对应通道或使用对应 App 扫码。';
  }
  if (hint.includes('account-restricted')) {
    return '当前账号暂时受限，请先在官方 QQ 音乐 App 中确认账号状态。';
  }
  if (hint.includes('rejected')) {
    return '您已在手机端取消或拒绝本次登录授权。';
  }
  if (String(body?.message || '').toLowerCase().includes('expired')) {
    return '二维码已过期，请点击重新获取二维码。';
  }
  return body?.message ? `扫码未完成：${body.message}` : '二维码已失效或登录失败，请重新获取二维码。';
}

function normalizeTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw.track && typeof raw.track === 'object' ? raw.track : raw.song && typeof raw.song === 'object' ? raw.song : raw;
  const mid = String(item.mid || item.songmid || item.songMid || '').trim();
  const idNum = Number(item.id ?? item.songid ?? item.songId);
  const id = Number.isFinite(idNum) && idNum > 0 ? idNum : null;
  const name = String(item.name || item.title || item.songname || item.songName || '').trim();
  if (!mid || !name) return null;
  let singers = [];
  if (Array.isArray(item.singer)) singers = item.singer.map((s) => (typeof s === 'string' ? s : s?.name || s?.title || '')).filter(Boolean);
  else if (Array.isArray(item.singers)) singers = item.singers.map((s) => (typeof s === 'string' ? s : s?.name || s?.title || '')).filter(Boolean);
  else if (typeof item.singer === 'string' && item.singer.trim()) singers = [item.singer.trim()];
  else if (typeof item.singerName === 'string' && item.singerName.trim()) singers = [item.singerName.trim()];
  const albumObj = item.album && typeof item.album === 'object' ? item.album : null;
  const album = String(albumObj?.name || albumObj?.title || item.albumname || item.albumName || (typeof item.album === 'string' ? item.album : '') || '').trim();
  const albumMid = String(albumObj?.mid || item.albummid || item.albumMid || '').trim();
  const duration = Number(item.interval ?? item.duration ?? 0);
  const subtitle = String(item.subtitle || item.subTitle || '').trim();
  const isVip = Boolean(item.pay?.pay_play || item.pay?.payplay || item.pay?.payPlay || item.vip);
  return {
    id,
    mid,
    name,
    subtitle,
    singers,
    singerText: singers.join(' / ') || '未知歌手',
    album,
    albumMid,
    coverUrl: /^[A-Za-z0-9]{4,32}$/.test(albumMid) ? `/api/music/cover?mid=${encodeURIComponent(albumMid)}` : '',
    duration: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 0,
    isVip,
  };
}

function extractTrackList(payload) {
  const candidates = [
    payload?.items,
    payload?.songs,
    payload?.songlist,
    payload?.list,
    payload?.data?.items,
    payload?.data?.songs,
    payload?.data?.songlist,
    payload?.data?.list,
    payload?.data?.song?.list,
  ];
  for (const arr of candidates) {
    if (Array.isArray(arr)) {
      const seen = new Set();
      const out = [];
      for (const entry of arr) {
        const track = normalizeTrack(entry);
        if (!track || seen.has(track.mid)) continue;
        seen.add(track.mid);
        out.push(track);
      }
      return out;
    }
  }
  return [];
}

function extractProfile(statusData, detailData, vipData) {
  const p =
    statusData?.data?.profile ||
    statusData?.profile ||
    detailData?.data?.creator ||
    detailData?.data?.profile ||
    detailData?.profile ||
    null;
  if (!p || typeof p !== 'object') return null;
  const nick = String(
    p.nick ||
      p.nickname ||
      p.name ||
      p.userName ||
      detailData?.data?.creator?.nick ||
      detailData?.data?.nick ||
      'QQ 音乐用户',
  ).trim();
  const rawAvatar = String(
    p.headpic ||
      p.headurl ||
      p.avatar ||
      p.avatarUrl ||
      p.logo ||
      detailData?.data?.creator?.headpic ||
      '',
  ).trim();
  const avatarUrl = isAllowedMediaUrl(rawAvatar) ? rawAvatar : '';
  const vipRaw = String(vipData?.vipLevel || vipData?.data?.vipLevel || p.vipLevel || 'unknown').toLowerCase();
  const vipLevel = ['super', 'green', 'free', 'unknown'].includes(vipRaw) ? vipRaw : 'unknown';
  return {
    nick: nick || 'QQ 音乐用户',
    avatarUrl,
    hasAvatar: Boolean(avatarUrl),
    vipLevel,
  };
}

function createStreamStore({ ttlMs = 15 * 60 * 1000, maxSize = 128 } = {}) {
  const map = new Map();
  function prune(now = Date.now()) {
    for (const [k, v] of map) {
      if (now - v.createdAt > ttlMs) map.delete(k);
    }
    while (map.size > maxSize) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }
  return {
    put(url, meta = {}) {
      if (!isAllowedMediaUrl(url)) throw new Error('上游音频地址不在允许的白名单域名内。');
      const now = Date.now();
      prune(now);
      const id = randomBytes(16).toString('hex');
      map.set(id, { url, meta, createdAt: now });
      return id;
    },
    get(id) {
      if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) return null;
      const entry = map.get(id);
      if (!entry) return null;
      if (Date.now() - entry.createdAt > ttlMs) {
        map.delete(id);
        return null;
      }
      return entry;
    },
    size() {
      prune();
      return map.size;
    },
  };
}

function pickPlayEntry(payload, mid) {
  const playUrl = payload?.data?.playUrl || payload?.playUrl || payload?.data || null;
  if (!playUrl || typeof playUrl !== 'object') return null;
  if (mid && playUrl[mid] && typeof playUrl[mid] === 'object') return playUrl[mid];
  if (typeof playUrl.url === 'string') return playUrl;
  const first = Object.values(playUrl).find((v) => v && typeof v === 'object' && ('url' in v || 'restriction' in v));
  return first || null;
}

function createMusicProxy({
  configDb,
  defaultEndpoint = process.env.QQ_MUSIC_ENDPOINT || 'http://127.0.0.1:3200',
  inContainer = false,
  isSameOriginPost,
  readJson,
  sendJson,
  fetchImpl = globalThis.fetch,
}) {
  const streams = createStreamStore();

  function loadStored() {
    const raw = configDb.get('music');
    if (!raw || typeof raw !== 'object') {
      return {
        sessionToken: '',
        quality: 'best',
        useCustomEndpoint: false,
        customEndpoint: '',
        profile: null,
      };
    }
    return {
      sessionToken: typeof raw.sessionToken === 'string' ? raw.sessionToken : '',
      quality: VALID_QUALITIES.has(raw.quality) ? raw.quality : 'best',
      useCustomEndpoint: Boolean(raw.useCustomEndpoint),
      customEndpoint: typeof raw.customEndpoint === 'string' ? raw.customEndpoint : '',
      profile: raw.profile && typeof raw.profile === 'object' ? raw.profile : null,
    };
  }

  function saveStored(patch) {
    const next = { ...loadStored(), ...patch, updatedAt: Date.now() };
    configDb.set('music', next);
    return next;
  }

  function publicSettings(stored) {
    return {
      quality: stored.quality,
      useCustomEndpoint: stored.useCustomEndpoint,
      customEndpoint: stored.customEndpoint,
    };
  }

  function publicProfile(profile) {
    if (!profile) return null;
    return {
      nick: profile.nick || 'QQ 音乐用户',
      hasAvatar: Boolean(profile.avatarUrl || profile.hasAvatar),
      avatarUrl: profile.avatarUrl || profile.hasAvatar ? '/api/music/avatar' : '',
      vipLevel: profile.vipLevel || 'unknown',
    };
  }

  function activeBaseUrl(stored = loadStored()) {
    if (stored.useCustomEndpoint && stored.customEndpoint) {
      return normalizeEndpoint(stored.customEndpoint, inContainer);
    }
    return normalizeEndpoint(defaultEndpoint, false);
  }

  async function upstreamJson(pathAndQuery, { method = 'GET', token = '', body = null, timeoutMs = 10000, baseUrl } = {}) {
    const base = baseUrl || activeBaseUrl();
    const url = `${base}${pathAndQuery.startsWith('/') ? pathAndQuery : '/' + pathAndQuery}`;
    const headers = { Accept: 'application/json' };
    if (token) headers['X-QQ-Session'] = token;
    if (body !== null) headers['Content-Type'] = 'application/json';
    const response = await fetchImpl(url, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { raw: text.slice(0, 200) };
    }
    return { response, json };
  }

  async function refreshLoggedInProfile(token, baseUrl) {
    const statusRes = await upstreamJson('/login/status', { token, timeoutMs: 8000, baseUrl });
    const rawProfile = statusRes.json?.data?.profile || statusRes.json?.profile || null;
    if (statusRes.response.status === 401 || (statusRes.response.ok && !rawProfile)) {
      return { loggedIn: false, profile: null };
    }
    const [detailRes, vipRes] = await Promise.all([
      upstreamJson('/user/detail', { token, timeoutMs: 6000, baseUrl }).catch(() => ({ json: {} })),
      upstreamJson('/user/vip', { token, timeoutMs: 6000, baseUrl }).catch(() => ({ json: {} })),
    ]);
    const profile = extractProfile(statusRes.json, detailRes.json, vipRes.json);
    return { loggedIn: Boolean(profile), profile };
  }

  async function handleStatus(res) {
    const stored = loadStored();
    let baseUrl;
    try {
      baseUrl = activeBaseUrl(stored);
    } catch (error) {
      sendJson(res, 200, {
        serviceAvailable: false,
        error: error.message,
        channels: [],
        loggedIn: false,
        profile: null,
        settings: publicSettings(stored),
      });
      return;
    }

    let channels = [];
    let sessionMode = 'stored';
    try {
      const ch = await upstreamJson('/login/channels', { timeoutMs: 4500, baseUrl });
      if (!ch.response.ok) throw new Error(`HTTP ${ch.response.status}`);
      const rawChannels = ch.json?.data?.channels || ch.json?.channels || [];
      channels = Array.isArray(rawChannels)
        ? rawChannels
            .map((c) => (typeof c === 'string' ? c : c?.id || c?.channel || ''))
            .filter((c) => VALID_CHANNELS.has(c))
        : [];
      if (!channels.length) channels = ['qqmusic', 'wechat', 'qq'];
      sessionMode = String(ch.json?.data?.sessionMode || 'stored');
    } catch {
      sendJson(res, 200, {
        serviceAvailable: false,
        error: 'QQ 音乐服务暂未就绪，请稍候或检查容器状态。',
        channels: [],
        loggedIn: false,
        profile: null,
        settings: publicSettings(stored),
      });
      return;
    }

    if (!stored.sessionToken) {
      sendJson(res, 200, {
        serviceAvailable: true,
        channels,
        sessionMode,
        loggedIn: false,
        profile: null,
        settings: publicSettings(stored),
      });
      return;
    }

    try {
      const checked = await refreshLoggedInProfile(stored.sessionToken, baseUrl);
      if (checked.loggedIn && checked.profile) {
        saveStored({ profile: checked.profile });
        sendJson(res, 200, {
          serviceAvailable: true,
          channels,
          sessionMode,
          loggedIn: true,
          profile: publicProfile(checked.profile),
          settings: publicSettings(stored),
        });
      } else {
        saveStored({ sessionToken: '', profile: null });
        sendJson(res, 200, {
          serviceAvailable: true,
          channels,
          sessionMode,
          loggedIn: false,
          profile: null,
          settings: publicSettings(stored),
        });
      }
    } catch {
      // Transient upstream hiccup: keep stored token and show cached profile if available.
      sendJson(res, 200, {
        serviceAvailable: true,
        channels,
        sessionMode,
        loggedIn: Boolean(stored.profile),
        profile: publicProfile(stored.profile),
        settings: publicSettings(stored),
      });
    }
  }

  async function handleQrStart(req, res) {
    const body = await readJson(req);
    const channel = VALID_CHANNELS.has(body?.channel) ? body.channel : 'qqmusic';
    const keyRes = await upstreamJson(`/login/qr/key?channel=${encodeURIComponent(channel)}`, { timeoutMs: 12000 });
    const unikey = String(keyRes.json?.data?.unikey || keyRes.json?.data?.key || keyRes.json?.unikey || '').trim();
    if (!keyRes.response.ok || !unikey) {
      sendJson(res, 502, { error: keyRes.json?.message || '获取二维码标识失败，请稍后重试。' });
      return;
    }
    const createRes = await upstreamJson(`/login/qr/create?key=${encodeURIComponent(unikey)}`, { timeoutMs: 12000 });
    const qrimg = String(createRes.json?.data?.qrimg || createRes.json?.qrimg || '').trim();
    if (!createRes.response.ok || !qrimg.startsWith('data:image/')) {
      sendJson(res, 502, { error: createRes.json?.message || '生成二维码图片失败，请稍后重试。' });
      return;
    }
    sendJson(res, 200, { ok: true, key: unikey, qrimg, channel });
  }

  async function handleQrCheck(requestUrl, res) {
    const key = String(requestUrl.searchParams.get('key') || '').trim();
    if (!key || key.length > 256) {
      sendJson(res, 400, { error: '缺少有效的二维码标识。' });
      return;
    }
    // WeChat QR check can long-poll up to ~15s in qq-music-api.
    const checkRes = await upstreamJson(`/login/qr/check?key=${encodeURIComponent(key)}`, { timeoutMs: 24000 });
    const data = checkRes.json || {};
    const code = Number(data.code);
    if (code === 803) {
      const token = extractSessionToken(data.cookie, checkRes.response.headers.get('set-cookie'));
      if (!token) {
        sendJson(res, 502, { code: 800, error: '已扫码确认，但未能获取有效登录会话，请重试。' });
        return;
      }
      const stored = saveStored({ sessionToken: token });
      let profile = null;
      try {
        const refreshed = await refreshLoggedInProfile(token, activeBaseUrl(stored));
        profile = refreshed.profile;
        if (profile) saveStored({ profile });
      } catch {}
      sendJson(res, 200, {
        code: 803,
        loggedIn: true,
        profile: publicProfile(profile || { nick: 'QQ 音乐用户', vipLevel: 'unknown' }),
        message: '授权登录成功！',
      });
      return;
    }
    if (code === 801) {
      sendJson(res, 200, { code: 801, message: '等待扫码…' });
      return;
    }
    if (code === 802) {
      sendJson(res, 200, { code: 802, message: '已扫码，请在手机端确认登录…' });
      return;
    }
    sendJson(res, 200, {
      code: 800,
      message: mapQrFailureHint(data),
      retryAfterMs: Number(data.retryAfterMs) || 0,
      upstreamCode: Number.isFinite(Number(data.upstreamCode)) ? Number(data.upstreamCode) : null,
    });
  }

  async function handleQrCancel(req, res) {
    const body = await readJson(req);
    const key = String(body?.key || '').trim();
    if (key && key.length <= 256) {
      await upstreamJson(`/login/qr/cancel?key=${encodeURIComponent(key)}`, { timeoutMs: 5000 }).catch(() => {});
    }
    sendJson(res, 200, { ok: true });
  }

  async function handleLogout(res) {
    const stored = loadStored();
    if (stored.sessionToken) {
      await upstreamJson('/logout', { token: stored.sessionToken, timeoutMs: 6000 }).catch(() => {});
    }
    saveStored({ sessionToken: '', profile: null });
    sendJson(res, 200, { ok: true });
  }

  async function handleSettings(req, res) {
    const body = await readJson(req);
    const prev = loadStored();
    const quality = VALID_QUALITIES.has(body?.quality) ? body.quality : prev.quality;
    const useCustomEndpoint = typeof body?.useCustomEndpoint === 'boolean' ? body.useCustomEndpoint : prev.useCustomEndpoint;
    let customEndpoint = typeof body?.customEndpoint === 'string' ? body.customEndpoint.trim() : prev.customEndpoint;
    if (useCustomEndpoint) {
      if (!customEndpoint) {
        sendJson(res, 400, { error: '启用自定义服务地址时，请填写合法的 HTTP/HTTPS URL。' });
        return;
      }
      normalizeEndpoint(customEndpoint, inContainer);
    } else if (customEndpoint) {
      try {
        normalizeEndpoint(customEndpoint, inContainer);
      } catch {
        customEndpoint = '';
      }
    }
    const next = saveStored({ quality, useCustomEndpoint, customEndpoint });
    sendJson(res, 200, { ok: true, settings: publicSettings(next) });
  }

  async function handleSearch(requestUrl, res) {
    const q = String(requestUrl.searchParams.get('q') || '').trim().slice(0, 60);
    const limit = Math.max(1, Math.min(20, Number(requestUrl.searchParams.get('limit')) || 10));
    if (!q) {
      sendJson(res, 400, { error: '请输入要搜索的歌曲或歌手名称。' });
      return;
    }
    const stored = loadStored();
    const { response, json } = await upstreamJson(
      `/search?keyword=${encodeURIComponent(q)}&type=song&page=1&limit=${limit}`,
      { token: stored.sessionToken, timeoutMs: 12000 },
    );
    if (!response.ok) {
      sendJson(res, 502, { error: json?.message || `QQ 音乐搜索返回 HTTP ${response.status}` });
      return;
    }
    sendJson(res, 200, { ok: true, query: q, items: extractTrackList(json) });
  }

  async function handleRecommend(requestUrl, res) {
    const kind = String(requestUrl.searchParams.get('kind') || 'toplist').trim().toLowerCase();
    const routes = {
      daily: { path: '/user/daily-songs', auth: true, label: '每日 30 首' },
      liked: { path: '/user/liked-songs', auth: true, label: '我喜欢的音乐' },
      guess: { path: '/user/guess-you-like', auth: true, label: '猜你喜欢' },
      fm: { path: '/user/personal-fm?page=1', auth: true, label: '私人 FM' },
      toplist: { path: '/recommend/toplist?id=26', auth: false, label: 'QQ 音乐热歌榜' },
    };
    const route = routes[kind];
    if (!route) {
      sendJson(res, 400, { error: '不支持的推荐歌单类型。' });
      return;
    }
    const stored = loadStored();
    if (route.auth && !stored.sessionToken) {
      sendJson(res, 401, {
        ok: false,
        needLogin: true,
        error: `播放「${route.label}」需要先在「设置 → 第三方授权」中扫码登录 QQ 音乐。`,
      });
      return;
    }
    const { response, json } = await upstreamJson(route.path, {
      token: stored.sessionToken,
      timeoutMs: 12000,
    });
    if (response.status === 401) {
      saveStored({ sessionToken: '', profile: null });
      sendJson(res, 401, {
        ok: false,
        needLogin: true,
        error: 'QQ 音乐登录状态已过期，请在「设置 → 第三方授权」中重新扫码登录。',
      });
      return;
    }
    if (!response.ok) {
      sendJson(res, 502, { error: json?.message || `获取${route.label}失败（HTTP ${response.status}）。` });
      return;
    }
    sendJson(res, 200, { ok: true, kind, label: route.label, items: extractTrackList(json) });
  }

  async function tryResolveSingle(mid, quality, token, { preview = false } = {}) {
    const qs = preview ? 'preview=1' : `quality=${encodeURIComponent(quality)}`;
    const { response, json } = await upstreamJson(`/getMusicPlay/${encodeURIComponent(mid)}?${qs}`, {
      token,
      timeoutMs: 14000,
    });
    if (!response.ok) return { url: '', entry: null, status: response.status };
    const entry = pickPlayEntry(json, mid);
    const url = typeof entry?.url === 'string' ? entry.url.trim() : '';
    return { url, entry, status: response.status };
  }

  async function handleResolve(req, res) {
    const body = await readJson(req);
    const mid = String(body?.mid || '').trim();
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(mid)) {
      sendJson(res, 400, { error: '歌曲标识（mid）无效。' });
      return;
    }
    const stored = loadStored();
    const quality = VALID_QUALITIES.has(body?.quality) ? body.quality : stored.quality;
    const allowFallback = body?.allowFallback !== false;

    const primary = await tryResolveSingle(mid, quality, stored.sessionToken, { preview: false });
    if (primary.url && isAllowedMediaUrl(primary.url)) {
      const sid = streams.put(primary.url, { mid });
      const isPreview = Boolean(primary.entry?.preview || primary.entry?.source?.kind === 'preview');
      sendJson(res, 200, {
        ok: true,
        mid,
        streamUrl: `/api/music/stream?sid=${sid}`,
        isPreview,
        sourceKind: primary.entry?.source?.kind || (isPreview ? 'preview' : 'full'),
        quality: primary.entry?.source?.quality || quality,
        codec: primary.entry?.source?.codec || '',
        durationMs: primary.entry?.source?.trial?.durationMs || null,
      });
      return;
    }

    const hintKey = primary.entry?.restriction?.hint?.key || primary.entry?.restriction?.key || 'url_unavailable';

    if (allowFallback) {
      // 1. If logged in, ask upstream for a playable replacement version of the same song.
      if (stored.sessionToken) {
        try {
          const rep = await upstreamJson(`/song/replacement?mid=${encodeURIComponent(mid)}`, {
            token: stored.sessionToken,
            timeoutMs: 10000,
          });
          const altTrack = rep.response.ok ? normalizeTrack(rep.json?.song) : null;
          if (altTrack && altTrack.mid !== mid) {
            const altPlay = await tryResolveSingle(altTrack.mid, quality, stored.sessionToken, { preview: false });
            if (altPlay.url && isAllowedMediaUrl(altPlay.url)) {
              const sid = streams.put(altPlay.url, { mid: altTrack.mid });
              const isPreview = Boolean(altPlay.entry?.preview || altPlay.entry?.source?.kind === 'preview');
              sendJson(res, 200, {
                ok: true,
                mid: altTrack.mid,
                replaced: true,
                replacedTrack: altTrack,
                streamUrl: `/api/music/stream?sid=${sid}`,
                isPreview,
                sourceKind: altPlay.entry?.source?.kind || (isPreview ? 'preview' : 'full'),
                quality: altPlay.entry?.source?.quality || quality,
                codec: altPlay.entry?.source?.codec || '',
              });
              return;
            }
          }
        } catch {}
      }

      // 2. Fallback to official preview snippet if available.
      try {
        const trial = await tryResolveSingle(mid, '128', stored.sessionToken, { preview: true });
        if (trial.url && isAllowedMediaUrl(trial.url)) {
          const sid = streams.put(trial.url, { mid, preview: true });
          sendJson(res, 200, {
            ok: true,
            mid,
            streamUrl: `/api/music/stream?sid=${sid}`,
            isPreview: true,
            sourceKind: 'preview',
            quality: trial.entry?.source?.quality || 'preview',
            codec: trial.entry?.source?.codec || '',
            durationMs: trial.entry?.source?.trial?.durationMs || null,
            hintKey,
            needLogin: !stored.sessionToken,
          });
          return;
        }
      } catch {}
    }

    sendJson(res, 200, {
      ok: false,
      playable: false,
      mid,
      hintKey,
      needLogin: !stored.sessionToken,
      error: !stored.sessionToken
        ? '该歌曲暂不可直接播放，请在「设置 → 第三方授权」中扫码登录 QQ 音乐后再试。'
        : '暂时无法获取该歌曲的可用播放链接。',
    });
  }

  async function handleStream(req, res, requestUrl) {
    const sid = String(requestUrl.searchParams.get('sid') || '').trim();
    const entry = streams.get(sid);
    if (!entry || !isAllowedMediaUrl(entry.url)) {
      res.writeHead(404).end();
      return;
    }
    const headers = {
      Referer: 'https://y.qq.com/',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    };
    if (typeof req.headers.range === 'string' && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/.test(req.headers.range.trim())) {
      headers.Range = req.headers.range.trim();
    }
    const abort = new AbortController();
    const onClose = () => abort.abort();
    res.once('close', onClose);
    try {
      const upstream = await fetchImpl(entry.url, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
        redirect: 'manual',
        signal: abort.signal,
      });
      if (upstream.status >= 300 && upstream.status < 400) {
        const loc = upstream.headers.get('location') || '';
        if (!isAllowedMediaUrl(loc)) {
          res.writeHead(502).end();
          return;
        }
        const redirected = await fetchImpl(loc, {
          method: req.method === 'HEAD' ? 'HEAD' : 'GET',
          headers,
          redirect: 'error',
          signal: abort.signal,
        });
        await pipeMediaResponse(req, res, redirected);
        return;
      }
      await pipeMediaResponse(req, res, upstream);
    } catch {
      if (!res.headersSent) res.writeHead(502).end();
      else if (!res.destroyed) res.end();
    } finally {
      res.off('close', onClose);
    }
  }

  async function pipeMediaResponse(req, res, upstream) {
    if (!upstream.ok && upstream.status !== 206) {
      res.writeHead(upstream.status === 403 || upstream.status === 404 ? 404 : 502).end();
      return;
    }
    const outHeaders = {
      'Content-Type': upstream.headers.get('content-type') || 'audio/mpeg',
      'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    const len = upstream.headers.get('content-length');
    if (len) outHeaders['Content-Length'] = len;
    const range = upstream.headers.get('content-range');
    if (range) outHeaders['Content-Range'] = range;
    res.writeHead(upstream.status, outHeaders);
    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }
    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.destroyed) res.destroy();
    });
    nodeStream.pipe(res);
  }

  async function handleImageProxy(res, targetUrl, cacheControl) {
    if (!isAllowedMediaUrl(targetUrl)) {
      res.writeHead(404).end();
      return;
    }
    try {
      const upstream = await fetchImpl(targetUrl, {
        headers: { Referer: 'https://y.qq.com/' },
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        res.writeHead(404).end();
        return;
      }
      const type = upstream.headers.get('content-type') || 'image/jpeg';
      if (!type.startsWith('image/')) {
        res.writeHead(404).end();
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length > 2 * 1024 * 1024) {
        res.writeHead(502).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': type,
        'Content-Length': buf.length,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(buf);
    } catch {
      if (!res.headersSent) res.writeHead(404).end();
    }
  }

  return function handleMusicRoute(req, res, requestUrl, host) {
    const pathname = requestUrl.pathname;
    if (!pathname.startsWith('/api/music/')) return false;

    const fail = (err) => {
      if (res.headersSent) {
        if (!res.destroyed) res.end();
        return;
      }
      const msg = err?.name === 'TimeoutError' ? 'QQ 音乐服务响应超时，请稍后重试。' : err?.message || 'QQ 音乐请求失败。';
      sendJson(res, 502, { error: msg });
    };

    if (pathname === '/api/music/status' && req.method === 'GET') {
      void handleStatus(res).catch(fail);
      return true;
    }
    if (pathname === '/api/music/qr/start' && req.method === 'POST') {
      if (!isSameOriginPost(req, host)) {
        sendJson(res, 403, { error: '禁止跨源请求 QQ 音乐登录。' });
        return true;
      }
      void handleQrStart(req, res).catch(fail);
      return true;
    }
    if (pathname === '/api/music/qr/check' && req.method === 'GET') {
      void handleQrCheck(requestUrl, res).catch(fail);
      return true;
    }
    if (pathname === '/api/music/qr/cancel' && req.method === 'POST') {
      if (!isSameOriginPost(req, host)) {
        sendJson(res, 403, { error: '禁止跨源取消扫码。' });
        return true;
      }
      void handleQrCancel(req, res).catch(fail);
      return true;
    }
    if (pathname === '/api/music/logout' && req.method === 'POST') {
      if (!isSameOriginPost(req, host)) {
        sendJson(res, 403, { error: '禁止跨源退出登录。' });
        return true;
      }
      void handleLogout(res).catch(fail);
      return true;
    }
    if (pathname === '/api/music/settings' && req.method === 'POST') {
      if (!isSameOriginPost(req, host)) {
        sendJson(res, 403, { error: '禁止跨源修改音乐设置。' });
        return true;
      }
      void handleSettings(req, res).catch((err) => sendJson(res, 400, { error: err?.message || '参数无效。' }));
      return true;
    }
    if (pathname === '/api/music/search' && req.method === 'GET') {
      void handleSearch(requestUrl, res).catch(fail);
      return true;
    }
    if (pathname === '/api/music/recommend' && req.method === 'GET') {
      void handleRecommend(requestUrl, res).catch(fail);
      return true;
    }
    if (pathname === '/api/music/resolve' && req.method === 'POST') {
      if (!isSameOriginPost(req, host)) {
        sendJson(res, 403, { error: '禁止跨源解析音源。' });
        return true;
      }
      void handleResolve(req, res).catch(fail);
      return true;
    }
    if (pathname === '/api/music/stream' && ['GET', 'HEAD'].includes(req.method)) {
      void handleStream(req, res, requestUrl).catch(fail);
      return true;
    }
    if (pathname === '/api/music/cover' && ['GET', 'HEAD'].includes(req.method)) {
      const mid = String(requestUrl.searchParams.get('mid') || '').trim();
      if (!/^[A-Za-z0-9]{4,32}$/.test(mid)) {
        res.writeHead(404).end();
        return true;
      }
      void handleImageProxy(res, `https://y.gtimg.cn/music/photo_new/T002R300x300M000${mid}.jpg`, 'public, max-age=86400');
      return true;
    }
    if (pathname === '/api/music/avatar' && ['GET', 'HEAD'].includes(req.method)) {
      const stored = loadStored();
      const avatarUrl = stored?.profile?.avatarUrl || '';
      if (!avatarUrl) {
        res.writeHead(404).end();
        return true;
      }
      void handleImageProxy(res, avatarUrl, 'private, max-age=300');
      return true;
    }

    sendJson(res, 404, { error: '未知的音乐接口路径。' });
    return true;
  };
}

module.exports = {
  createMusicProxy,
  createStreamStore,
  extractSessionToken,
  extractTrackList,
  isAllowedMediaUrl,
  mapQrFailureHint,
  normalizeEndpoint,
  normalizeTrack,
};
