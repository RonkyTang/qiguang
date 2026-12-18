// Browser adapter for the SQLite-backed configuration API.
function createConfigStore() {
  const cache = new Map();
  const pending = new Map();
  const hasApi = () => location.protocol === 'http:' || location.protocol === 'https:';
  function legacy(scope, fallback) {
    try {
      return JSON.parse(localStorage.getItem(`qiguang.${scope}.v1`) || JSON.stringify(fallback));
    } catch {
      return fallback;
    }
  }
  async function load(scope, fallback = {}) {
    if (cache.has(scope)) return cache.get(scope);
    if (!hasApi()) {
      const value = legacy(scope, fallback);
      cache.set(scope, value);
      return value;
    }
    if (!pending.has(scope)) {
      pending.set(
        scope,
        fetch(`/api/config?scope=${encodeURIComponent(scope)}`, { cache: 'no-store' })
          .then((response) => {
            if (!response.ok) throw new Error('配置服务不可用。');
            return response.json();
          })
          .then((value) => {
            const result = value && typeof value === 'object' ? value : fallback;
            cache.set(scope, result);
            return result;
          })
          .catch(() => {
            const value = legacy(scope, fallback);
            cache.set(scope, value);
            return value;
          })
          .finally(() => pending.delete(scope)),
      );
    }
    return pending.get(scope);
  }
  async function save(scope, value) {
    if (!hasApi()) {
      cache.set(scope, value);
      localStorage.setItem(`qiguang.${scope}.v1`, JSON.stringify(value));
      return value;
    }
    const response = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope, value }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || '配置无法写入 SQLite。');
    const saved = data.value && typeof data.value === 'object' ? data.value : value;
    cache.set(scope, saved);
    return saved;
  }
  return { load, save, cache };
}
const qiguangConfig = createConfigStore();
