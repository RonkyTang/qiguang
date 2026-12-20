// Same-origin TTS gateway route. Validates request bounds and proxies WAV from internal 5-language VITS container.
const ALLOWED_VOICES = ['xiaoqi', 'qinghe', 'tianmei', 'huoli', 'yangguang', 'chenwen'];
const ALLOWED_LANGS = ['auto', 'zh', 'en', 'ja', 'ko', 'fr'];

function createTtsRoute(endpoint, fetcher = fetch) {
  const url = new URL(endpoint);
  let busy = 0;
  return async (req, res, host) => {
    const fail = (status, error) => {
      if (res.destroyed) return;
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify({ error }));
    };
    if (
      req.headers.origin !== `http://${host}` ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
    ) {
      return fail(403, '禁止跨源请求语音合成。');
    }
    const ct = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (ct !== 'application/json') return fail(415, '仅支持 JSON 请求。');
    const len = Number(req.headers['content-length']);
    if (!Number.isInteger(len) || len <= 0 || len > 8192) return fail(413, '请求大小无效。');
    if (busy >= 4) return fail(429, '语音合成队列正忙，请稍后。');
    busy++;
    const abort = new AbortController();
    const cancel = () => abort.abort();
    const timer = setTimeout(() => {
      cancel();
      if (!req.complete) req.destroy();
    }, 15000);
    res.once('close', cancel);
    try {
      const chunks = [];
      let total = 0;
      for await (const chunk of req) {
        total += chunk.length;
        if (total > len) {
          req.destroy();
          return;
        }
        chunks.push(chunk);
      }
      if (total !== len) return fail(400, '请求体长度不匹配。');
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks, total).toString('utf8'));
      } catch {
        return fail(400, 'JSON 格式无效。');
      }
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 300) : '';
      if (!text) return fail(400, '缺少待播报文本。');
      const voice = ALLOWED_VOICES.includes(body.voice) ? body.voice : 'xiaoqi';
      const lang = ALLOWED_LANGS.includes(body.lang) && body.lang !== 'auto' ? body.lang : undefined;
      const speed = Number.isFinite(body.speed) ? Math.min(1.4, Math.max(0.7, body.speed)) : 1.0;
      const upstream = await fetcher(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice, speed, ...(lang ? { lang } : {}) }),
        signal: abort.signal,
        redirect: 'error',
      });
      if (!upstream.ok) return fail(502, '本地语音合成服务返回错误。');
      const wav = Buffer.from(await upstream.arrayBuffer());
      if (res.destroyed) return;
      const outHeaders = {
        'Content-Type': 'audio/wav',
        'Content-Length': wav.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      };
      const detected = upstream.headers?.get?.('x-tts-lang');
      if (detected) outHeaders['X-TTS-Lang'] = detected;
      res.writeHead(200, outHeaders);
      res.end(wav);
    } catch {
      fail(abort.signal.aborted ? 504 : 502, '本地语音合成暂时不可用。');
    } finally {
      res.off('close', cancel);
      clearTimeout(timer);
      busy--;
    }
  };
}

module.exports = { createTtsRoute, ALLOWED_VOICES, ALLOWED_LANGS };
