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
    if (requested) {
      sendJson(res, 400, { error: '未知的配置范围。' });
      return;
    }
    sendJson(res, 200, {
      resident: configDb.get('resident') || {},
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
          !['resident', 'model'].includes(body.scope) ||
          !body.value ||
          typeof body.value !== 'object' ||
          Array.isArray(body.value)
        ) {
          sendJson(res, 400, { error: '配置范围或内容无效。' });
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
