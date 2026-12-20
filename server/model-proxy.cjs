// Server-side OpenAI-compatible / DeepSeek Chat Completions proxy (sync & SSE streaming).
// Disables thinking mode across both DeepSeek (thinking.type = disabled)
// and OpenAI-compatible providers (reasoning_effort = none), avoids browser
// CORS limits, and keeps the saved API key inside SQLite.

function endpointFor(baseURL) {
  if (typeof baseURL !== 'string' || !baseURL.trim()) {
    throw new Error('请填写 Base URL。');
  }
  let url;
  try {
    url = new URL(baseURL.trim());
  } catch {
    throw new Error('Base URL 无效。');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Base URL 仅支持 HTTP 或 HTTPS。');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Base URL 请勿包含账号、密码、查询参数或片段。');
  }
  const clean = url.pathname.replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) {
    url.pathname = clean;
  } else if (clean.endsWith('/v1')) {
    url.pathname = clean + '/chat/completions';
  } else {
    url.pathname = clean + '/v1/chat/completions';
  }
  return url;
}

function isDeepSeek(baseURL, model) {
  let host = '';
  try {
    host = new URL(String(baseURL || '').trim()).hostname.toLowerCase();
  } catch {}
  return host === 'deepseek.com' || host.endsWith('.deepseek.com') || /deepseek/i.test(String(model || ''));
}

function buildChatPayload({ baseURL, model, messages, stream = false }, mode = 'auto') {
  const payload = {
    model: String(model || '').trim(),
    messages,
    temperature: 0,
    stream: Boolean(stream),
  };
  if (mode === 'plain') return payload;
  if (mode === 'deepseek' || (mode === 'auto' && isDeepSeek(baseURL, model))) {
    // DeepSeek OpenAI format: thinking mode defaults to enabled; disable via thinking.type.
    payload.thinking = { type: 'disabled' };
  } else {
    payload.reasoning_effort = 'none';
  }
  return payload;
}

function shouldRetryWithoutParam(status, detail) {
  if (status !== 400 && status !== 422) return false;
  return /\b(thinking|reasoning_effort)\b/i.test(String(detail || ''));
}

function hostFallbackUrl(url, inContainer) {
  if (!inContainer) return null;
  if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(url.hostname)) return null;
  const alt = new URL(url.href);
  alt.hostname = 'host.docker.internal';
  return alt;
}

async function callUpstream(url, headers, payload, { fetcher = fetch, inContainer = false, signal } = {}) {
  const send = (target) =>
    fetcher(target, {
      method: 'POST',
      headers,
      signal,
      redirect: 'error',
      body: JSON.stringify(payload),
    });
  try {
    return await send(url);
  } catch (err) {
    const fallback = hostFallbackUrl(url, inContainer);
    if (fallback && err?.name !== 'AbortError') {
      return await send(fallback);
    }
    throw err;
  }
}

async function sendWithRetry({ config, messages, stream = false, fetcher = fetch, inContainer = false, signal }) {
  if (
    !config ||
    typeof config.baseURL !== 'string' ||
    !config.baseURL.trim() ||
    typeof config.model !== 'string' ||
    !config.model.trim()
  ) {
    throw new Error('请先在设置中完成大模型配置。');
  }
  const url = endpointFor(config.baseURL);
  const headers = { 'Content-Type': 'application/json' };
  if (stream) headers.Accept = 'text/event-stream';
  if (typeof config.apiKey === 'string' && config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }

  const deepseek = isDeepSeek(config.baseURL, config.model);
  const modes = deepseek ? ['deepseek', 'plain'] : ['openai', 'plain'];
  let response;

  for (let i = 0; i < modes.length; i++) {
    const payload = buildChatPayload(
      { baseURL: config.baseURL, model: config.model, messages, stream },
      modes[i],
    );
    try {
      response = await callUpstream(url, headers, payload, { fetcher, inContainer, signal });
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error('模型请求超时，请稍后重试。');
      throw new Error('无法连接模型服务，请检查 Base URL 与网络连通性。');
    }
    if (response.ok) return response;
    const detail = (await response.text().catch(() => '')).slice(0, 240);
    if (i === modes.length - 1 || !shouldRetryWithoutParam(response.status, detail)) {
      throw new Error(`模型服务返回 HTTP ${response.status}${detail ? `：${detail}` : ''}`);
    }
  }
  return response;
}

async function requestChat({ config, messages, fetcher = fetch, inContainer = false, signal }) {
  const response = await sendWithRetry({ config, messages, stream: false, fetcher, inContainer, signal });
  const data = await response.json().catch(() => null);
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('模型没有返回可读取的内容。');
  }
  return content;
}

async function requestChatStream({
  config,
  messages,
  onDelta = () => {},
  fetcher = fetch,
  inContainer = false,
  signal,
}) {
  const response = await sendWithRetry({ config, messages, stream: true, fetcher, inContainer, signal });
  const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
  // Graceful fallback if an OpenAI-compatible provider ignores stream=true and returns JSON.
  if (!response.body || contentType.includes('application/json')) {
    const data = await response.json().catch(() => null);
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('模型没有返回可读取的内容。');
    }
    onDelta(content);
    return content;
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  const processLine = (rawLine) => {
    const line = rawLine.trim();
    if (!line || !line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    let chunk;
    try {
      chunk = JSON.parse(payload);
    } catch {
      return;
    }
    const delta = chunk?.choices?.[0]?.delta?.content;
    if (typeof delta === 'string' && delta.length > 0) {
      full += delta;
      onDelta(delta);
    }
  };

  for await (const raw of response.body) {
    buffer += typeof raw === 'string' ? raw : decoder.decode(raw, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      processLine(buffer.slice(0, idx));
      buffer = buffer.slice(idx + 1);
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) processLine(buffer);

  if (!full.trim()) {
    throw new Error('模型没有返回可读取的内容。');
  }
  return full;
}

module.exports = { endpointFor, isDeepSeek, buildChatPayload, requestChat, requestChatStream };
