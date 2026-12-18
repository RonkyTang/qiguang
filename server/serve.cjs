// Docker publishes the same port on host loopback only. Keep the Host check in both modes.
const inContainer = process.argv.includes('--container');
const { createServer } = require('node:http');
const { readFileSync, statSync, createReadStream, existsSync } = require('node:fs');
const { join, resolve } = require('node:path');

const root = resolve(__dirname, '..');
const endpoint = 'http://asr:8080/decode';

if (inContainer && process.argv.includes('--healthcheck')) {
  const options = { signal: AbortSignal.timeout(3000), redirect: 'error' };
  Promise.all([
    fetch('http://127.0.0.1:8756/', { ...options, method: 'HEAD' }),
    fetch(new URL('health', endpoint), options),
  ])
    .then(async ([web, voice]) => {
      if (!web.ok || !voice.ok || (await voice.json()).status !== 'ok') process.exitCode = 1;
    })
    .catch(() => {
      process.exitCode = 1;
    });
  return;
}

const asr = inContainer ? require(join(root, 'voice', 'asr-route.cjs')).createAsrRoute(endpoint) : null;
const html = readFileSync(join(root, 'dist', '栖光-实景住宅.html'));
const page = asr
  ? Buffer.from(html.toString().replace('<head>', '<head><meta name="qiguang-asr" content="sensevoice-int8">'))
  : html;
const modelPath = join(root, 'voice', 'model-cn.tar.gz');
const canServeBrowserModel = !inContainer && existsSync(modelPath);

const server = createServer((req, res) => {
  const port = server.address().port;
  const host = req.headers.host;
  const allowedHost = host === '127.0.0.1:' + port || host === 'localhost:' + port;
  if (
    asr &&
    allowedHost &&
    req.method === 'POST' &&
    ['/voice/transcribe', '/voice/transcribe?partial=1'].includes(req.url)
  ) {
    void asr(req, res, host);
    return;
  }
  if (
    !allowedHost ||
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
