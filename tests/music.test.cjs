const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createConfigDb } = require('../server/config-db.cjs');
const musicProxyMod = require('../server/music-proxy.cjs');

function makeMockRes() {
  const res = new EventEmitter();
  res.statusCode = 0;
  res.headers = {};
  res.chunks = [];
  res.headersSent = false;
  res.destroyed = false;
  res.writeHead = (status, headers = {}) => {
    res.statusCode = status;
    res.headers = headers;
    res.headersSent = true;
    return res;
  };
  res.write = (chunk) => {
    res.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return true;
  };
  res.end = (chunk) => {
    if (chunk) res.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    res.doneResolve?.();
  };
  res.done = new Promise((r) => {
    res.doneResolve = r;
  });
  res.json = () => JSON.parse(Buffer.concat(res.chunks).toString('utf8') || '{}');
  return res;
}

function makeMockReq(method, urlPath, { body = null, origin = 'http://127.0.0.1:8756', secFetchSite = 'same-origin', range = '' } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = urlPath;
  req.headers = {
    host: '127.0.0.1:8756',
    ...(origin ? { origin } : {}),
    ...(secFetchSite ? { 'sec-fetch-site': secFetchSite } : {}),
    ...(range ? { range } : {}),
  };
  queueMicrotask(() => {
    if (body !== null) req.emit('data', Buffer.from(JSON.stringify(body), 'utf8'));
    req.emit('end');
  });
  return req;
}

(async () => {
  // 1. Media URL allowlist & SSRF protection
  assert.equal(musicProxyMod.isAllowedMediaUrl('https://ws.stream.qqmusic.qq.com/C400001.m4a?vkey=abc'), true);
  assert.equal(musicProxyMod.isAllowedMediaUrl('https://y.gtimg.cn/music/photo_new/T002R300x300M000001.jpg'), true);
  assert.equal(musicProxyMod.isAllowedMediaUrl('http://aqqmusic.tc.qq.com/test.mp3'), true);
  assert.equal(musicProxyMod.isAllowedMediaUrl('http://127.0.0.1:8756/secret'), false);
  assert.equal(musicProxyMod.isAllowedMediaUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(musicProxyMod.isAllowedMediaUrl('http://localhost:3200/login/status'), false);
  assert.equal(musicProxyMod.isAllowedMediaUrl('https://evil.example.com/fake.qq.com.mp3'), false);
  assert.equal(musicProxyMod.isAllowedMediaUrl('https://user:pass@y.gtimg.cn/a.jpg'), false);
  assert.equal(musicProxyMod.isAllowedMediaUrl('file:///etc/passwd'), false);

  // 2. Session token extraction & error hints
  assert.equal(
    musicProxyMod.extractSessionToken('qqmusic_session=tok_abc123; Path=/; HttpOnly'),
    'tok_abc123',
  );
  assert.equal(
    musicProxyMod.extractSessionToken('', 'other=1, qqmusic_session=tok_from_hdr; HttpOnly'),
    'tok_from_hdr',
  );
  assert.match(musicProxyMod.mapQrFailureHint({ upstreamCode: 20279 }), /20279|设备管理/);
  assert.match(musicProxyMod.mapQrFailureHint({ failureHint: 'login.rate-limited' }), /频繁/);

  // 3. Track normalization & deduplication
  const tracks = musicProxyMod.extractTrackList({
    items: [
      {
        id: 1001,
        mid: '0039MnYb0qxYhV',
        name: '晴天',
        singer: [{ name: '周杰伦' }],
        album: { name: '叶惠美', mid: '000MkMni19ClKG' },
        interval: 269,
        pay: { pay_play: 1 },
      },
      { id: 1001, mid: '0039MnYb0qxYhV', name: '晴天' },
    ],
  });
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].singerText, '周杰伦');
  assert.equal(tracks[0].coverUrl, '/api/music/cover?mid=000MkMni19ClKG');
  assert.equal(tracks[0].isVip, true);

  // 4. Endpoint normalization with container localhost rewriting
  assert.equal(musicProxyMod.normalizeEndpoint('http://127.0.0.1:3200/', true), 'http://host.docker.internal:3200');
  assert.throws(() => musicProxyMod.normalizeEndpoint('ftp://127.0.0.1:3200'), /HTTP 或 HTTPS/);

  // 5. Full proxy lifecycle: cross-origin block, QR 803 token capture (never leaked!), resolve -> opaque sid -> stream
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qiguang-music-'));
  const db = createConfigDb(path.join(tmpDir, 'test.sqlite'));
  try {
    const upstreamCalls = [];
    const mockFetch = async (url, init = {}) => {
      upstreamCalls.push({ url, headers: init.headers || {} });
      if (url.endsWith('/login/channels')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          text: async () => JSON.stringify({ code: 200, data: { channels: ['qqmusic', 'wechat', 'qq'], sessionMode: 'stored' } }),
        };
      }
      if (url.includes('/login/qr/check')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'set-cookie': 'qqmusic_session=secret_tok_999; HttpOnly' }),
          text: async () => JSON.stringify({ code: 803, cookie: 'qqmusic_session=secret_tok_999' }),
        };
      }
      if (url.endsWith('/login/status')) {
        assert.equal(init.headers['X-QQ-Session'], 'secret_tok_999');
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          text: async () => JSON.stringify({ code: 200, data: { profile: { nick: '栖光听众' } } }),
        };
      }
      if (url.endsWith('/user/vip')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          text: async () => JSON.stringify({ code: 200, vipLevel: 'green' }),
        };
      }
      if (url.endsWith('/user/detail')) {
        return { ok: true, status: 200, headers: new Headers(), text: async () => '{}' };
      }
      if (url.includes('/getMusicPlay/0039MnYb0qxYhV?quality=best')) {
        assert.equal(init.headers['X-QQ-Session'], 'secret_tok_999');
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          text: async () =>
            JSON.stringify({
              data: {
                playUrl: {
                  '0039MnYb0qxYhV': {
                    url: 'https://ws.stream.qqmusic.qq.com/M5000039MnYb0qxYhV.mp3?vkey=secretvkey',
                    source: { kind: 'full', quality: '320', codec: 'mp3' },
                  },
                },
              },
            }),
        };
      }
      if (url.startsWith('https://ws.stream.qqmusic.qq.com/')) {
        const chunk = Buffer.from('FAKE_MP3_BYTES');
        return {
          ok: true,
          status: 206,
          headers: new Headers({
            'content-type': 'audio/mpeg',
            'content-length': String(chunk.length),
            'content-range': `bytes 0-${chunk.length - 1}/${chunk.length}`,
            'accept-ranges': 'bytes',
          }),
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(chunk);
              controller.close();
            },
          }),
        };
      }
      return { ok: false, status: 404, headers: new Headers(), text: async () => '{}' };
    };

    const sendJson = (res, status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(value));
    };
    const readJson = (req) =>
      new Promise((resolve) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')));
      });
    const isSameOriginPost = (req, host) =>
      req.headers.origin === `http://${host}` &&
      (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin');

    const handler = musicProxyMod.createMusicProxy({
      configDb: db,
      defaultEndpoint: 'http://qqmusic:3200',
      isSameOriginPost,
      readJson,
      sendJson,
      fetchImpl: mockFetch,
    });

    // Cross-origin POST rejected with 403
    const badRes = makeMockRes();
    handler(
      makeMockReq('POST', '/api/music/qr/start', { body: { channel: 'qqmusic' }, origin: 'https://evil.example' }),
      badRes,
      new URL('http://127.0.0.1:8756/api/music/qr/start'),
      '127.0.0.1:8756',
    );
    await badRes.done;
    assert.equal(badRes.statusCode, 403);

    // QR 803 persists sessionToken in SQLite and never returns raw token to browser
    const qrRes = makeMockRes();
    handler(
      makeMockReq('GET', '/api/music/qr/check?key=demo_key'),
      qrRes,
      new URL('http://127.0.0.1:8756/api/music/qr/check?key=demo_key'),
      '127.0.0.1:8756',
    );
    await qrRes.done;
    assert.equal(qrRes.statusCode, 200);
    const qrBody = qrRes.json();
    assert.equal(qrBody.code, 803);
    assert.equal(qrBody.loggedIn, true);
    assert.equal(qrBody.profile.nick, '栖光听众');
    assert.equal(qrBody.profile.vipLevel, 'green');
    assert.equal(JSON.stringify(qrBody).includes('secret_tok_999'), false);
    assert.equal(db.get('music').sessionToken, 'secret_tok_999');

    // Resolve returns opaque /api/music/stream?sid=... without leaking vkey URL
    const resolveRes = makeMockRes();
    handler(
      makeMockReq('POST', '/api/music/resolve', { body: { mid: '0039MnYb0qxYhV' } }),
      resolveRes,
      new URL('http://127.0.0.1:8756/api/music/resolve'),
      '127.0.0.1:8756',
    );
    await resolveRes.done;
    const resolveBody = resolveRes.json();
    assert.equal(resolveBody.ok, true);
    assert.match(resolveBody.streamUrl, /^\/api\/music\/stream\?sid=[a-f0-9]{32}$/);
    assert.equal(JSON.stringify(resolveBody).includes('secretvkey'), false);

    // Stream proxies audio bytes with 206 Range support
    const streamRes = makeMockRes();
    handler(
      makeMockReq('GET', resolveBody.streamUrl, { range: 'bytes=0-13' }),
      streamRes,
      new URL(`http://127.0.0.1:8756${resolveBody.streamUrl}`),
      '127.0.0.1:8756',
    );
    await streamRes.done;
    assert.equal(streamRes.statusCode, 206);
    assert.equal(Buffer.concat(streamRes.chunks).toString('utf8'), 'FAKE_MP3_BYTES');
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('PASS QQ Music proxy SSRF guard, QR session persistence, opaque stream token, and Range streaming');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
