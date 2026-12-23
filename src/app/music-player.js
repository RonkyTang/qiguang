// Unified QQ Music + HomePod Mini audio controller (HTMLAudioElement for WebRTC AEC & smooth voice ducking).
function createMusicPlayer() {
  const audio = typeof Audio !== 'undefined' ? new Audio() : null;
  if (audio) {
    audio.preload = 'auto';
  }
  const volKey = 'qiguang.music.vol.v2';
  let volume = 0.72;
  try {
    const rawVol = localStorage.getItem(volKey);
    if (rawVol !== null && rawVol !== '') {
      const savedVol = Number(rawVol);
      if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) volume = savedVol;
    }
  } catch {}

  let ducked = false;
  let rampTimer = 0;
  let playSeq = 0;
  let status = {
    serviceAvailable: null,
    loggedIn: false,
    profile: null,
    channels: [],
    settings: { quality: 'best', useCustomEndpoint: false, customEndpoint: '' },
  };
  let queue = [];
  let index = -1;
  let current = null;
  let playing = false;
  let loading = false;
  let loopMode = 'list';
  let lastError = '';
  let collapsed = false;
  const listeners = new Set();

  function targetVolume() {
    const v = Math.max(0, Math.min(1, volume));
    return ducked ? Math.min(v, Math.max(0.06, v * 0.22)) : v;
  }

  function applyAudioVolume(immediate = false) {
    if (!audio) return;
    const target = targetVolume();
    if (rampTimer) {
      clearInterval(rampTimer);
      rampTimer = 0;
    }
    if (immediate || Math.abs(audio.volume - target) < 0.015) {
      audio.volume = target;
      return;
    }
    const start = audio.volume;
    const steps = ducked ? 5 : 10;
    let step = 0;
    rampTimer = setInterval(() => {
      step++;
      const t = step / steps;
      audio.volume = Math.max(0, Math.min(1, start + (target - start) * t));
      if (step >= steps) {
        clearInterval(rampTimer);
        rampTimer = 0;
      }
    }, 18);
  }

  function notify() {
    const snap = getState();
    for (const fn of listeners) {
      try {
        fn(snap);
      } catch {}
    }
  }

  function formatSec(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  if (audio) {
    audio.volume = targetVolume();
    audio.addEventListener('play', () => {
      playing = true;
      loading = false;
      notify();
    });
    audio.addEventListener('pause', () => {
      playing = false;
      notify();
    });
    audio.addEventListener('waiting', () => {
      if (current) {
        loading = true;
        notify();
      }
    });
    audio.addEventListener('playing', () => {
      playing = true;
      loading = false;
      notify();
    });
    audio.addEventListener('timeupdate', () => {
      notify();
    });
    audio.addEventListener('loadedmetadata', () => {
      notify();
    });
    audio.addEventListener('ended', () => {
      playing = false;
      if (!current) return;
      if (loopMode === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {
          void playTrackAt(index, { allowSkip: false });
        });
        return;
      }
      if (queue.length > 1) {
        void next({ auto: true });
      } else {
        notify();
      }
    });
    audio.addEventListener('error', () => {
      playing = false;
      loading = false;
      if (current) {
        lastError = '音频流播放中断，请尝试切换下一首或重新点歌。';
      }
      notify();
    });
  }

  function applyStatus(data) {
    if (!data || typeof data !== 'object') return;
    status = {
      serviceAvailable: Boolean(data.serviceAvailable),
      loggedIn: Boolean(data.loggedIn),
      profile: data.profile || null,
      channels: Array.isArray(data.channels) ? data.channels : status.channels,
      settings: data.settings ? { ...status.settings, ...data.settings } : status.settings,
    };
    notify();
  }

  async function refreshStatus() {
    if (typeof location === 'undefined' || !location.protocol.startsWith('http')) {
      status.serviceAvailable = false;
      notify();
      return status;
    }
    try {
      const resp = await fetch('/api/music/status', { cache: 'no-store' });
      const data = await resp.json().catch(() => ({}));
      applyStatus(data);
    } catch {
      status.serviceAvailable = false;
      notify();
    }
    return status;
  }

  function rankTracks(items, song = '', artist = '') {
    if (!Array.isArray(items) || !items.length) return [];
    const sNorm = String(song || '').trim().toLowerCase();
    const aNorm = String(artist || '').trim().toLowerCase();
    if (!sNorm && !aNorm) return items.slice();
    return items
      .map((item, idx) => {
        let score = 0;
        const name = String(item.name || '').toLowerCase();
        const singers = String(item.singerText || '').toLowerCase();
        if (sNorm) {
          if (name === sNorm) score += 60;
          else if (name.includes(sNorm)) score += 30;
        }
        if (aNorm) {
          if (singers === aNorm) score += 50;
          else if (singers.includes(aNorm)) score += 35;
        }
        // Mildly prefer non-live studio versions unless user asked for live.
        if (sNorm && !/live|现场|伴奏|dj/i.test(sNorm) && /\(live\)|现场|伴奏|dj版/i.test(name)) {
          score -= 12;
        }
        return { item, score, idx };
      })
      .sort((a, b) => b.score - a.score || a.idx - b.idx)
      .map((x) => x.item);
  }

  async function resolveTrack(track) {
    const resp = await fetch('/api/music/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mid: track.mid,
        id: track.id,
        quality: status.settings?.quality || 'best',
        allowFallback: true,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || `解析音源失败（HTTP ${resp.status}）`);
    return data;
  }

  async function playTrackAt(startIdx, { allowSkip = true, maxAttempts = 5 } = {}) {
    if (!queue.length) return { ok: false, error: '当前播放队列为空。' };
    const seq = ++playSeq;
    loading = true;
    lastError = '';
    notify();

    const total = queue.length;
    const tries = allowSkip ? Math.min(total, maxAttempts) : 1;
    let lastNeedLogin = false;
    let lastErrMsg = '暂时无法获取可播放音源。';

    for (let offset = 0; offset < tries; offset++) {
      if (seq !== playSeq) return { ok: false, cancelled: true };
      const idx = ((startIdx + offset) % total + total) % total;
      const candidate = queue[idx];
      try {
        const res = await resolveTrack(candidate);
        if (seq !== playSeq) return { ok: false, cancelled: true };
        if (res.ok && res.streamUrl) {
          const effectiveTrack = res.replaced && res.replacedTrack ? res.replacedTrack : candidate;
          if (res.replaced && res.replacedTrack) queue[idx] = effectiveTrack;
          index = idx;
          current = {
            ...effectiveTrack,
            streamUrl: res.streamUrl,
            isPreview: Boolean(res.isPreview),
            replaced: Boolean(res.replaced),
            quality: res.quality || status.settings?.quality || '128',
            codec: res.codec || '',
            sourceKind: res.sourceKind || (res.isPreview ? 'preview' : 'full'),
          };
          if (audio) {
            audio.pause();
            audio.muted = false;
            audio.src = res.streamUrl;
            applyAudioVolume(true);
            try {
              await audio.play();
            } catch (playErr) {
              // Autoplay policy or interrupted play
              if (seq !== playSeq) return { ok: false, cancelled: true };
              lastErrMsg = playErr?.name === 'NotAllowedError'
                ? '浏览器拦截了自动播放，请点击界面播放按钮开始收听。'
                : '音频播放启动失败，请重试。';
              loading = false;
              playing = false;
              lastError = lastErrMsg;
              notify();
              return { ok: false, track: current, autoplayBlocked: playErr?.name === 'NotAllowedError', error: lastErrMsg };
            }
          }
          playing = true;
          loading = false;
          lastError = '';
          notify();
          return {
            ok: true,
            track: current,
            isPreview: current.isPreview,
            replaced: current.replaced,
            skippedCount: offset,
            needLogin: Boolean(res.needLogin),
          };
        }
        lastNeedLogin = lastNeedLogin || Boolean(res.needLogin);
        if (res.error) lastErrMsg = res.error;
      } catch (err) {
        lastErrMsg = err?.message || lastErrMsg;
      }
    }

    loading = false;
    playing = false;
    lastError = lastErrMsg;
    notify();
    return { ok: false, needLogin: lastNeedLogin, error: lastErrMsg };
  }

  async function playQuery(query, { song = '', artist = '' } = {}) {
    const cleanSong = String(song || '').trim();
    const cleanArtist = String(artist || '').trim();
    const primaryQuery = String(query || [cleanSong, cleanArtist].filter(Boolean).join(' ')).trim();
    if (!primaryQuery) return { ok: false, error: '请告诉我你想听的歌名或歌手。' };

    const doSearch = async (kw) => {
      const resp = await fetch(`/api/music/search?q=${encodeURIComponent(kw)}&limit=10`, { cache: 'no-store' });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `搜歌失败（HTTP ${resp.status}）`);
      return Array.isArray(data.items) ? data.items : [];
    };

    try {
      let items = await doSearch(primaryQuery);
      if (!items.length && cleanSong && cleanSong !== primaryQuery) {
        items = await doSearch(cleanSong);
      }
      if (!items.length && cleanArtist && cleanArtist !== primaryQuery) {
        items = await doSearch(cleanArtist);
      }
      if (!items.length) {
        lastError = `在 QQ 音乐没有搜到「${primaryQuery}」。`;
        notify();
        return { ok: false, notFound: true, error: lastError };
      }
      queue = rankTracks(items, cleanSong, cleanArtist);
      index = 0;
      return await playTrackAt(0, { allowSkip: true });
    } catch (err) {
      lastError = err?.message || '连接 QQ 音乐搜索失败。';
      notify();
      return { ok: false, error: lastError };
    }
  }

  async function playRecommend(kind = 'toplist') {
    const safeKind = ['daily', 'liked', 'guess', 'fm', 'toplist'].includes(kind) ? kind : 'toplist';
    try {
      const resp = await fetch(`/api/music/recommend?kind=${encodeURIComponent(safeKind)}`, { cache: 'no-store' });
      const data = await resp.json().catch(() => ({}));
      if (resp.status === 401 || data.needLogin) {
        lastError = data.error || '请先在「设置 → 第三方授权」中扫码登录 QQ 音乐。';
        notify();
        return { ok: false, needLogin: true, error: lastError };
      }
      if (!resp.ok) throw new Error(data.error || `获取推荐失败（HTTP ${resp.status}）`);
      const items = Array.isArray(data.items) ? data.items : [];
      if (!items.length) {
        lastError = `当前「${data.label || '推荐歌单'}」没有可播放的曲目。`;
        notify();
        return { ok: false, notFound: true, error: lastError };
      }
      queue = items;
      index = 0;
      const result = await playTrackAt(0, { allowSkip: true });
      return { ...result, recommendLabel: data.label || '' };
    } catch (err) {
      lastError = err?.message || '获取推荐歌单失败。';
      notify();
      return { ok: false, error: lastError };
    }
  }

  function pause() {
    playSeq++;
    loading = false;
    if (audio && !audio.paused) audio.pause();
    playing = false;
    notify();
  }

  async function resume() {
    if (!current || !audio) return { ok: false, error: '当前没有暂停中的 QQ 音乐曲目。' };
    try {
      audio.muted = false;
      applyAudioVolume(true);
      await audio.play();
      playing = true;
      notify();
      return { ok: true, track: current };
    } catch {
      return await playTrackAt(index >= 0 ? index : 0, { allowSkip: false });
    }
  }

  function stop() {
    playSeq++;
    loading = false;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      try {
        audio.load();
      } catch {}
    }
    playing = false;
    current = null;
    index = -1;
    notify();
  }

  async function next({ auto = false } = {}) {
    if (!queue.length) return { ok: false, error: '当前队列里没有更多歌曲。' };
    const nextIdx = (index + 1) % queue.length;
    return await playTrackAt(nextIdx, { allowSkip: true, maxAttempts: auto ? 6 : 4 });
  }

  async function prev() {
    if (!queue.length) return { ok: false, error: '当前队列里没有上一首歌曲。' };
    const prevIdx = (index - 1 + queue.length) % queue.length;
    return await playTrackAt(prevIdx, { allowSkip: true });
  }

  function seek(ratio) {
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration, audio.duration * Math.max(0, Math.min(1, ratio))));
    notify();
  }

  function setVolume(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return;
    volume = Math.max(0, Math.min(1, n));
    try {
      localStorage.setItem(volKey, String(volume));
    } catch {}
    applyAudioVolume(true);
    notify();
  }

  function setLoopMode(mode) {
    loopMode = mode === 'one' ? 'one' : 'list';
    notify();
  }

  function setCollapsed(v) {
    collapsed = !!v;
    notify();
  }

  function duck(on) {
    const nextDucked = !!on;
    if (ducked === nextDucked) return;
    ducked = nextDucked;
    applyAudioVolume(false);
  }

  function isExternalActive() {
    return Boolean(current && (playing || loading));
  }

  function hasExternalTrack() {
    return Boolean(current);
  }

  function getState() {
    const dur = audio && Number.isFinite(audio.duration) ? audio.duration : current?.duration || 0;
    const cur = audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    return {
      status,
      queue,
      index,
      current,
      playing,
      loading,
      volume,
      ducked,
      loopMode,
      collapsed,
      currentTime: cur,
      duration: dur,
      currentTimeText: formatSec(cur),
      durationText: formatSec(dur),
      progress: dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0,
      lastError,
    };
  }

  function getContext(builtinPlaying = false) {
    return {
      serviceAvailable: status.serviceAvailable,
      loggedIn: Boolean(status.loggedIn),
      userName: status.profile?.nick || '',
      vipLevel: status.profile?.vipLevel || 'none',
      source: current ? 'qqmusic' : builtinPlaying ? 'builtin' : 'none',
      playing: current ? playing : Boolean(builtinPlaying),
      loading,
      track: current
        ? {
            name: current.name,
            singers: current.singerText,
            album: current.album || '',
            isPreview: Boolean(current.isPreview),
            quality: current.quality || '',
          }
        : builtinPlaying
          ? { name: '窗边夜色', singers: '栖光内置轻音乐', album: '', isPreview: false }
          : null,
      volumePercent: Math.round(volume * 100),
      loopMode,
      queueLength: queue.length,
    };
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  // Silently check QQ Music backend status shortly after startup.
  if (typeof setTimeout === 'function' && typeof location !== 'undefined' && location.protocol.startsWith('http')) {
    setTimeout(() => {
      void refreshStatus();
    }, 600);
  }

  return {
    refreshStatus,
    applyStatus,
    playQuery,
    playRecommend,
    playTrackAt,
    pause,
    resume,
    stop,
    next,
    prev,
    seek,
    setVolume,
    setLoopMode,
    setCollapsed,
    duck,
    isExternalActive,
    hasExternalTrack,
    getState,
    getContext,
    subscribe,
  };
}
