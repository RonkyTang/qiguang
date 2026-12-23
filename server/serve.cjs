// Docker publishes the same port on host loopback only. Keep the Host check in both modes.
const inContainer = process.argv.includes('--container');
const asrEndpoint = 'http://asr:8080/decode';
const ttsEndpoint = 'http://tts:8081/synthesize';

if (inContainer && process.argv.includes('--healthcheck')) {
  const options = { signal: AbortSignal.timeout(3000), redirect: 'error' };
  Promise.all([
    fetch('http://127.0.0.1:8756/', { ...options, method: 'HEAD' }),
    fetch(new URL('health', asrEndpoint), options),
    fetch(new URL('health', ttsEndpoint), options),
  ])
    .then(async ([web, asr, tts]) => {
      if (
        !web.ok ||
        !asr.ok ||
        !tts.ok ||
        (await asr.json()).status !== 'ok' ||
        (await tts.json()).status !== 'ok'
      ) {
        process.exitCode = 1;
      }
    })
    .catch(() => {
      process.exitCode = 1;
    });
  return;
}

const { createServer } = require('node:http');
const { readFileSync, statSync, createReadStream, existsSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { createConfigDb } = require('./config-db.cjs');
const { endpointFor, requestChat, requestChatStream } = require('./model-proxy.cjs');
const { createMusicProxy } = require('./music-proxy.cjs');

const root = resolve(__dirname, '..');
const configDb = createConfigDb(process.env.QIGUANG_DB_PATH || join(root, 'data', 'qiguang.sqlite'));
const jsonHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function sendJson(res, status, value) {
  if (res.destroyed) return;
  res.writeHead(status, jsonHeaders);
  res.end(JSON.stringify(value));
}

function readJson(req, max = 128 * 1024) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > max) {
        reject(new Error('请求过大。'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('JSON 格式无效。'));
      }
    });
    req.on('error', reject);
  });
}

function isSameOriginPost(req, host) {
  if (req.headers.origin !== `http://${host}`) return false;
  if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return false;
  return true;
}

function sanitizeRosterPayload(value) {
  const bedrooms = new Set(['master', 'guest', 'auto']);
  const genders = new Set(['male', 'female', 'neutral']);
  const builds = new Set(['slim', 'normal', 'athletic', 'chubby']);
  const hairStyles = new Set(['parted', 'short', 'bob', 'long', 'ponytail', 'bun', 'buzz']);
  const skins = new Set(['fair', 'warm', 'wheat', 'tan']);
  const outfits = new Set(['cream', 'navy', 'sage', 'rose', 'slate', 'wine']);
  const hairs = new Set(['black', 'chestnut', 'honey', 'auburn', 'silver', 'white']);
  const scaleHeight = { petite: 158, normal: 172, tall: 185 };
  const catCoats = new Set(['bluewhite', 'orange', 'calico', 'ragdoll', 'tuxedo', 'white', 'black']);
  const dogCoats = new Set(['shiba', 'corgi', 'golden', 'border', 'caramel']);
  const petSizes = new Set(['small', 'normal', 'chubby']);
  const cleanName = (s, fallback) => String(s ?? '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 16) || fallback;
  const now = new Date();
  const cleanBirthDate = (raw, legacyAge) => {
    const str = typeof raw === 'string' ? raw.trim() : '';
    const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      const dt = new Date(y, mo - 1, d);
      if (dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d && y >= 1910 && dt.getTime() <= now.getTime() + 86400000) {
        return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    const safeAge = Number.isFinite(Number(legacyAge)) ? Math.max(0, Math.min(100, Math.round(Number(legacyAge)))) : 28;
    return `${now.getFullYear() - safeAge}-05-16`;
  };
  const calcAge = (bd) => {
    const [, y, mo, d] = bd.match(/^(\d{4})-(\d{2})-(\d{2})$/).map(Number);
    let a = now.getFullYear() - y;
    const cm = now.getMonth() + 1, cd = now.getDate();
    if (cm < mo || (cm === mo && cd < d)) a -= 1;
    return Math.max(0, Math.min(120, a));
  };
  const residents = (Array.isArray(value?.residents) ? value.residents : [])
    .slice(0, 4)
    .map((r, i) => {
      const birthDate = cleanBirthDate(r?.birthDate, r?.age);
      const age = calcAge(birthDate);
      const rawHeight = Number(r?.height);
      const fallbackH = scaleHeight[r?.scale] || 172;
      const height = Number.isFinite(rawHeight) ? Math.max(100, Math.min(205, Math.round(rawHeight))) : fallbackH;
      return {
        id: typeof r?.id === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(r.id) ? r.id : `res-${i + 1}`,
        name: cleanName(r?.name, i === 0 ? '我' : `家人${i + 1}`),
        gender: genders.has(r?.gender) ? r.gender : 'male',
        birthDate,
        age,
        height,
        build: builds.has(r?.build) ? r.build : 'normal',
        hairStyle: hairStyles.has(r?.hairStyle) ? r.hairStyle : 'parted',
        hair: hairs.has(r?.hair) ? r.hair : 'black',
        skin: skins.has(r?.skin) ? r.skin : 'warm',
        outfit: outfits.has(r?.outfit) ? r.outfit : 'cream',
        glasses: typeof r?.glasses === 'boolean' ? r.glasses : true,
        bedroom: bedrooms.has(r?.bedroom) ? r.bedroom : i === 0 ? 'master' : 'guest',
        scale: height < 163 ? 'petite' : height > 180 ? 'tall' : 'normal',
        primary: !!r?.primary,
      };
    });
  if (residents.length && !residents.some((r) => r.primary)) residents[0].primary = true;
  const pets = (Array.isArray(value?.pets) ? value.pets : [])
    .slice(0, 4)
    .map((p, i) => {
      const species = p?.species === 'dog' ? 'dog' : 'cat';
      const validCoats = species === 'dog' ? dogCoats : catCoats;
      return {
        id: typeof p?.id === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(p.id) ? p.id : `pet-${i + 1}`,
        name: cleanName(p?.name, species === 'dog' ? `小狗${i + 1}` : i === 0 ? '灿灿' : `小猫${i + 1}`),
        species,
        coat: validCoats.has(p?.coat) ? p.coat : species === 'dog' ? 'shiba' : 'bluewhite',
        size: petSizes.has(p?.size) ? p.size : 'normal',
      };
    });
  return { residents, pets };
}

function publicModelConfig(saved) {
  if (!saved || typeof saved !== 'object') return {};
  return {
    baseURL: typeof saved.baseURL === 'string' ? saved.baseURL : '',
    model: typeof saved.model === 'string' ? saved.model : '',
    hasApiKey: typeof saved.apiKey === 'string' && saved.apiKey.trim().length > 0,
  };
}

function resolveRequestModelConfig(bodyConfig) {
  const saved = configDb.get('model') || {};
  if (bodyConfig && typeof bodyConfig === 'object') {
    const baseURL = typeof bodyConfig.baseURL === 'string' ? bodyConfig.baseURL.trim() : '';
    const model = typeof bodyConfig.model === 'string' ? bodyConfig.model.trim() : '';
    let apiKey = typeof bodyConfig.apiKey === 'string' ? bodyConfig.apiKey.trim() : '';
    if (!apiKey && bodyConfig.keepApiKey && typeof saved.apiKey === 'string') {
      apiKey = saved.apiKey;
    }
    return { baseURL, model, apiKey };
  }
  return saved;
}

const asr = inContainer ? require(join(root, 'voice', 'asr-route.cjs')).createAsrRoute(asrEndpoint) : null;
const tts = inContainer ? require(join(root, 'voice', 'tts-route.cjs')).createTtsRoute(ttsEndpoint) : null;
const musicProxy = createMusicProxy({
  configDb,
  defaultEndpoint: process.env.QQ_MUSIC_ENDPOINT || (inContainer ? 'http://qqmusic:3200' : 'http://127.0.0.1:3200'),
  inContainer,
  isSameOriginPost,
  readJson,
  sendJson,
});
const html = readFileSync(join(root, 'dist', '栖光-实景住宅.html'));
const page = inContainer
  ? Buffer.from(
      html
        .toString()
        .replace(
          '<head>',
          '<head><meta name="qiguang-asr" content="sensevoice-int8"><meta name="qiguang-tts" content="vits-5lang">',
        ),
    )
  : html;
const modelPath = join(root, 'voice', 'model-cn.tar.gz');
const canServeBrowserModel = !inContainer && existsSync(modelPath);

const server = createServer((req, res) => {
  const port = server.address().port;
  const host = req.headers.host;
  const allowedHost = host === '127.0.0.1:' + port || host === 'localhost:' + port;
  if (!allowedHost) {
    res.writeHead(404).end();
    return;
  }

  let requestUrl;
  try {
    requestUrl = new URL(req.url, `http://${host}`);
  } catch {
    res.writeHead(400).end();
    return;
  }

  if (requestUrl.pathname === '/api/config' && req.method === 'GET') {
    const requested = requestUrl.searchParams.get('scope');
    if (requested === 'model') {
      sendJson(res, 200, publicModelConfig(configDb.get('model')));
      return;
    }
    if (requested === 'resident') {
      sendJson(res, 200, configDb.get('resident') || {});
      return;
    }
    if (requested === 'roster') {
      sendJson(res, 200, configDb.get('roster') || {});
      return;
    }
    if (requested) {
      sendJson(res, 400, { error: '未知的配置范围。' });
      return;
    }
    sendJson(res, 200, {
      resident: configDb.get('resident') || {},
      roster: configDb.get('roster') || {},
      model: publicModelConfig(configDb.get('model')),
    });
    return;
  }

  if (requestUrl.pathname === '/api/config' && req.method === 'POST') {
    if (!isSameOriginPost(req, host)) {
      sendJson(res, 403, { error: '禁止跨源写入配置。' });
      return;
    }
    void readJson(req)
      .then((body) => {
        if (
          !['resident', 'model', 'roster'].includes(body.scope) ||
          !body.value ||
          typeof body.value !== 'object' ||
          Array.isArray(body.value)
        ) {
          sendJson(res, 400, { error: '配置范围或内容无效。' });
          return;
        }
        if (body.scope === 'roster') {
          if (!Array.isArray(body.value.residents) || !Array.isArray(body.value.pets)) {
            sendJson(res, 400, { error: '成员与宠物列表格式无效。' });
            return;
          }
          const stored = sanitizeRosterPayload(body.value);
          configDb.set('roster', stored);
          sendJson(res, 200, { ok: true, value: stored });
          return;
        }
        if (body.scope === 'model') {
          const baseURL = typeof body.value.baseURL === 'string' ? body.value.baseURL.trim() : '';
          const model = typeof body.value.model === 'string' ? body.value.model.trim() : '';
          if (!baseURL || !model) {
            sendJson(res, 400, { error: '请填写 Base URL 和模型名称。' });
            return;
          }
          endpointFor(baseURL);
          const prev = configDb.get('model') || {};
          let apiKey = typeof body.value.apiKey === 'string' ? body.value.apiKey.trim() : '';
          if (body.value.clearApiKey) apiKey = '';
          else if (!apiKey && body.value.keepApiKey && typeof prev.apiKey === 'string') apiKey = prev.apiKey;
          const stored = { baseURL, model, apiKey };
          configDb.set('model', stored);
          sendJson(res, 200, { ok: true, value: publicModelConfig(stored) });
          return;
        }
        configDb.set('resident', body.value);
        sendJson(res, 200, { ok: true });
      })
      .catch((error) => sendJson(res, 400, { error: error.message || '请求无效。' }));
    return;
  }

  if (requestUrl.pathname === '/api/model/chat' && req.method === 'POST') {
    if (!isSameOriginPost(req, host)) {
      sendJson(res, 403, { error: '禁止跨源调用模型。' });
      return;
    }
    void readJson(req)
      .then(async (body) => {
        if (!Array.isArray(body.messages) || !body.messages.length || body.messages.length > 16) {
          sendJson(res, 400, { error: '无效的消息列表。' });
          return;
        }
        const config = resolveRequestModelConfig(body.config);
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), 30000);
        res.once('close', () => abort.abort());
        try {
          const content = await requestChat({
            config,
            messages: body.messages,
            inContainer,
            signal: abort.signal,
          });
          sendJson(res, 200, { content });
        } finally {
          clearTimeout(timer);
        }
      })
      .catch((error) => sendJson(res, 502, { error: error.message || '模型请求失败。' }));
    return;
  }

  if (requestUrl.pathname === '/api/model/stream' && req.method === 'POST') {
    if (!isSameOriginPost(req, host)) {
      sendJson(res, 403, { error: '禁止跨源调用模型。' });
      return;
    }
    void readJson(req)
      .then(async (body) => {
        if (!Array.isArray(body.messages) || !body.messages.length || body.messages.length > 16) {
          sendJson(res, 400, { error: '无效的消息列表。' });
          return;
        }
        const config = resolveRequestModelConfig(body.config);
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), 35000);
        res.once('close', () => abort.abort());
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
          'X-Content-Type-Options': 'nosniff',
        });
        const emit = (event, data) => {
          if (res.destroyed) return;
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        };
        try {
          const content = await requestChatStream({
            config,
            messages: body.messages,
            inContainer,
            signal: abort.signal,
            onDelta: (text) => emit('delta', { text }),
          });
          emit('done', { content });
        } catch (error) {
          emit('error', { error: error.message || '模型请求失败。' });
        } finally {
          clearTimeout(timer);
          if (!res.destroyed) res.end();
        }
      })
      .catch((error) => sendJson(res, 400, { error: error.message || '请求无效。' }));
    return;
  }

  if (
    asr &&
    req.method === 'POST' &&
    ['/voice/transcribe', '/voice/transcribe?partial=1', '/voice/transcribe?wake=1'].includes(req.url)
  ) {
    void asr(req, res, host);
    return;
  }

  if (tts && req.method === 'POST' && requestUrl.pathname === '/voice/speak') {
    void tts(req, res, host);
    return;
  }

  if (musicProxy(req, res, requestUrl, host)) {
    return;
  }

  if (
    !['GET', 'HEAD'].includes(req.method) ||
    !['/', ...(canServeBrowserModel ? ['/voice/model-cn.tar.gz'] : [])].includes(req.url)
  ) {
    res.writeHead(404).end();
    return;
  }

  const model = req.url === '/voice/model-cn.tar.gz';
  const length = model ? statSync(modelPath).size : page.length;
  res.writeHead(200, {
    'Content-Type': model ? 'application/gzip' : 'text/html; charset=utf-8',
    'Content-Length': length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  if (req.method === 'HEAD') res.end();
  else if (model) createReadStream(modelPath).pipe(res);
  else res.end(page);
});

server.on('error', (err) => {
  if (!inContainer && err.code === 'EADDRINUSE') server.listen(0, '127.0.0.1');
  else throw err;
});

server.once('listening', () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  console.log(`栖光已启动。请在本机浏览器打开 ${url}` + (inContainer ? '' : '  按 Ctrl+C 停止。'));
  if (process.argv.includes('--open') && process.platform === 'darwin') {
    require('node:child_process').execFile('/usr/bin/open', [url], (err) => {
      if (err) console.log('请复制上面的地址到浏览器。');
    });
  }
});

server.listen(8756, inContainer ? '0.0.0.0' : '127.0.0.1');
