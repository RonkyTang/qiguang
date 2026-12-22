// Pipelined gapless Web Audio TTS player for local 5-language neural synthesis.
// Supports incremental clause splitting during SSE streaming, instant barge-in,
// background music ducking, and live orb energy visualization.
function splitTtsClauses(buffer, final = false) {
  const clauses = [];
  let rest = String(buffer || '');

  const isCjk = (s) => /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(s);

  while (rest.length) {
    const hard = rest.search(/[。！？!?\n]|\.(?=\s|$)/);
    const soft = rest.search(/[，,、；;：:]/);

    // 1. Prefer an earlier soft break only once the clause is long enough to sound natural.
    if (soft >= 0 && (hard < 0 || soft < hard)) {
      const candidate = rest.slice(0, soft + 1).trim();
      const minLen = isCjk(candidate) ? 8 : 20;
      if (candidate.length >= minLen) {
        clauses.push(candidate);
        rest = rest.slice(soft + 1);
        continue;
      }
    }

    // 2. Always split on strong sentence terminators (including ASCII '.' before space/end).
    if (hard >= 0) {
      const piece = rest.slice(0, hard + 1).trim();
      rest = rest.slice(hard + 1);
      if (piece) clauses.push(piece);
      continue;
    }

    // 3. Guard against very long clauses without punctuation so first audio starts quickly.
    const limit = isCjk(rest) ? 42 : 95;
    if (rest.length >= limit) {
      let cut = limit;
      if (!isCjk(rest)) {
        const space = rest.lastIndexOf(' ', limit);
        if (space > 24) cut = space + 1;
      }
      const piece = rest.slice(0, cut).trim();
      rest = rest.slice(cut);
      if (piece) clauses.push(piece);
      continue;
    }

    break;
  }

  if (final) {
    const tail = rest.trim();
    if (tail) clauses.push(tail);
    rest = '';
  }

  return { clauses, rest };
}

const TTS_FRENCH_RE =
  /[àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆ]|\b(?:bonjour|bonsoir|merci|salut|allume|allumer|éteins|éteindre|ouvre|ouvrir|ferme|fermer|lumière|lumières|rideau|rideaux|salon|chambre|cuisine|du|des|les|le|la|de\s+la|est|avec|pour|dans|vous|je|suis|oui|non|rien)\b/i;

function detectTtsSegmentLang(seg, fallback = 'zh', contextHint = '') {
  const s = String(seg || '').trim();
  if (!s) return fallback || 'zh';
  if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(s)) return 'ko';
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(s)) return 'ja';
  if (/[\u4E00-\u9FFF]/.test(s)) return fallback === 'ja' ? 'ja' : 'zh';
  if (/[A-Za-zÀ-ÖØ-öø-ÿ]/.test(s)) {
    if (TTS_FRENCH_RE.test(s)) return 'fr';
    if (/(?:法语|法文|french|français)/i.test(contextHint) && !/(?:英语|英文|english)/i.test(contextHint)) {
      return 'fr';
    }
    return 'en';
  }
  return fallback || 'zh';
}

// Split a single clause into same-language segments so mixed-language replies
// (e.g. "日语可以说：リビングの照明をつけて。" or "法语是：Allume la lumière du salon.")
// route each language to its own local neural TTS voice.
function splitTtsSegments(raw, fallbackLang = 'zh', contextHint = '') {
  const text = String(raw || '').trim();
  if (!text) return [];
  const ctx = `${contextHint} ${text}`;

  // 1. First separate quoted / bracketed phrases and colon boundaries.
  const quoteRe = /(「[^」]+」|『[^』]+』|“[^”]+”|"[^"]+"|【[^】]+】)/g;
  const rough = [];
  for (const part of text.split(quoteRe)) {
    if (!part || !part.trim()) continue;
    if (/^[「『“"【]/.test(part)) {
      rough.push({ text: part, quoted: true });
    } else {
      const colonIdx = part.search(/[：:]/);
      if (colonIdx >= 0 && colonIdx < part.length - 1) {
        const left = part.slice(0, colonIdx + 1).trim();
        const right = part.slice(colonIdx + 1).trim();
        if (left) rough.push({ text: left, quoted: false });
        if (right) rough.push({ text: right, quoted: false });
      } else {
        rough.push({ text: part, quoted: false });
      }
    }
  }

  // 2. Within each piece, split script transitions (Han vs Hangul / Kana / multi-word Latin).
  const pieces = [];
  for (const item of rough) {
    const seg = item.text.trim();
    if (!seg) continue;
    const hasHan = /[\u4E00-\u9FFF]/.test(seg);
    const hasKana = /[\u3040-\u309F\u30A0-\u30FF]/.test(seg);
    const hasHangul = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(seg);
    const hasLatin = /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(seg);

    // Japanese phrase (contains kana, optionally mixed with kanji):
    // Keep kanji inside Japanese, only peel off an obvious Chinese intro prefix if unquoted.
    if (hasKana) {
      if (!item.quoted && hasHan) {
        const m = seg.match(/^([\u4E00-\u9FFF，,、\s]{1,18}?(?:说|是|叫|为|读作|写作|表达为|翻译为|念作|可以说|就是))([\s\S]+)$/);
        if (m && /[\u3040-\u309F\u30A0-\u30FF]/.test(m[2])) {
          pieces.push({ text: m[1].trim(), lang: 'zh' });
          pieces.push({ text: m[2].trim(), lang: 'ja' });
          continue;
        }
      }
      pieces.push({ text: seg, lang: 'ja' });
      continue;
    }

    // Mixed Hangul + Han/Latin: split around Hangul runs.
    if (hasHangul && (hasHan || hasLatin)) {
      for (const p of seg.split(/([\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F\s,!?~]+)/)) {
        if (p && p.trim()) pieces.push({ text: p.trim(), lang: detectTtsSegmentLang(p, fallbackLang, ctx) });
      }
      continue;
    }

    // Mixed Han + Latin: keep short inline brand/name tokens like "Miya" in Chinese,
    // but split out foreign phrases (2+ words, or quoted Latin phrase other than "Miya").
    if (hasHan && hasLatin) {
      const latinRe = /([A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9'’\-]*(?:[\s,!?.'’\-]+[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9'’\-]*)+)/g;
      if (latinRe.test(seg)) {
        for (const p of seg.split(latinRe)) {
          if (p && p.trim()) pieces.push({ text: p.trim(), lang: detectTtsSegmentLang(p, fallbackLang, ctx) });
        }
        continue;
      }
    }

    // Keep single inline "Miya" inside Chinese context if not a multi-word foreign phrase.
    const cleanWord = seg.replace(/^[「『“"【\s]+|[」』”"】\s。！？!?.,]+$/g, '');
    if (fallbackLang === 'zh' && /^miya$/i.test(cleanWord) && !item.quoted) {
      pieces.push({ text: seg, lang: 'zh' });
      continue;
    }

    pieces.push({ text: seg, lang: detectTtsSegmentLang(seg, fallbackLang, ctx) });
  }

  // 3. Merge adjacent segments with the same language and skip punctuation-only fragments.
  const merged = [];
  for (const p of pieces) {
    const hasWord = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF A-Za-zÀ-ÖØ-öø-ÿ0-9]/.test(p.text.replace(/\s+/g, ''));
    if (!hasWord) {
      if (merged.length) merged[merged.length - 1].text += p.text;
      continue;
    }
    if (merged.length && merged[merged.length - 1].lang === p.lang) {
      const sep = p.lang === 'en' || p.lang === 'fr' ? ' ' : '';
      merged[merged.length - 1].text += sep + p.text;
    } else {
      merged.push({ text: p.text, lang: p.lang });
    }
  }
  return merged;
}

function createTtsPlayer(getPrefs = () => ({ tts: true, ttsVoice: 'auto', ttsSpeed: 1, ttsVolume: 0.85 })) {
  const supported =
    typeof document !== 'undefined' && !!document.querySelector?.('meta[name="qiguang-tts"]');
  let gen = 0;
  let buffer = '';
  let streamContext = '';
  let recentSpoken = '';
  let spokenAt = 0;
  let active = false;
  let pendingQueue = [];
  let drainingGen = 0;
  let nextStart = 0;
  let activeSources = new Set();
  let currentAudio = null;
  let currentAudioUrl = '';
  let currentEnvelope = null;
  let cancelCurrentAudio = null;
  let idleCallbacks = [];
  let gainNode = null;
  let analyser = null;
  let meterData = null;
  let meterRaf = 0;

  function buildWavEnvelope(buf) {
    try {
      if (!buf || buf.byteLength <= 44) return null;
      const dv = new DataView(buf);
      const sr = dv.getUint32(24, true) || 22050;
      const hop = Math.max(1, Math.round(sr / 25));
      const totalSamples = Math.floor((buf.byteLength - 44) / 2);
      const frames = Math.ceil(totalSamples / hop);
      const env = new Float32Array(frames);
      for (let f = 0; f < frames; f++) {
        const start = f * hop;
        const end = Math.min(totalSamples, start + hop);
        let sum = 0;
        const step = Math.max(1, Math.floor((end - start) / 48));
        let n = 0;
        for (let i = start; i < end; i += step) {
          const s = dv.getInt16(44 + i * 2, true) / 32768;
          sum += s * s;
          n++;
        }
        env[f] = Math.min(1, Math.sqrt(sum / Math.max(1, n)) * 3.8);
      }
      return { env, fps: 25 };
    } catch {
      return null;
    }
  }

  function releaseAudioEl() {
    const cancel = cancelCurrentAudio;
    cancelCurrentAudio = null;
    if (currentAudio) {
      try {
        currentAudio.onended = null;
        currentAudio.onerror = null;
        currentAudio.volume = 0;
        currentAudio.pause();
        currentAudio.removeAttribute('src');
        currentAudio.load();
      } catch {}
      currentAudio = null;
    }
    if (currentAudioUrl) {
      try { URL.revokeObjectURL(currentAudioUrl); } catch {}
      currentAudioUrl = '';
    }
    currentEnvelope = null;
    if (cancel) cancel();
  }

  const setOrbState = (on) => {
    const btn = typeof document !== 'undefined' ? document.querySelector('#voiceToggle') : null;
    if (btn) {
      if (on) btn.dataset.speaking = 'true';
      else delete btn.dataset.speaking;
    }
  };

  function updateMeter() {
    meterRaf = 0;
    if (!active) {
      window.qiguangVoiceLevel = 0;
      return;
    }
    if (currentAudio && currentEnvelope) {
      const idx = Math.floor((currentAudio.currentTime || 0) * currentEnvelope.fps);
      window.qiguangVoiceLevel = currentEnvelope.env[Math.max(0, Math.min(currentEnvelope.env.length - 1, idx))] || 0;
      meterRaf = requestAnimationFrame(updateMeter);
      return;
    }
    if (!analyser || !meterData) {
      window.qiguangVoiceLevel = 0;
      return;
    }
    analyser.getByteTimeDomainData(meterData);
    let sum = 0;
    for (let i = 0; i < meterData.length; i++) {
      const v = (meterData[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / meterData.length);
    window.qiguangVoiceLevel = Math.min(1, rms * 3.8);
    meterRaf = requestAnimationFrame(updateMeter);
  }

  function ensureAudio() {
    if (typeof unlock === 'function') unlock();
    if (typeof ac === 'undefined' || !ac) return false;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    if (!gainNode) {
      gainNode = ac.createGain();
      analyser = ac.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      meterData = new Uint8Array(analyser.fftSize);
      gainNode.connect(analyser);
      analyser.connect(ac.destination);
    }
    const prefs = getPrefs();
    const vol = Number.isFinite(prefs.ttsVolume) ? Math.min(1, Math.max(0, prefs.ttsVolume)) : 0.85;
    gainNode.gain.cancelScheduledValues(ac.currentTime);
    gainNode.gain.setValueAtTime(vol, ac.currentTime);
    return true;
  }

  function setActive(on) {
    if (active === on) return;
    active = on;
    setOrbState(on);
    if (typeof musicDuck === 'function') musicDuck(on);
    if (on) {
      if (!meterRaf && typeof requestAnimationFrame === 'function') meterRaf = requestAnimationFrame(updateMeter);
    } else {
      if (meterRaf) {
        cancelAnimationFrame(meterRaf);
        meterRaf = 0;
      }
      window.qiguangVoiceLevel = 0;
    }
  }

  function checkIdle(myGen) {
    if (myGen !== gen) return;
    if (!pendingQueue.length && !activeSources.size && !currentAudio && drainingGen !== myGen) {
      setActive(false);
      if (idleCallbacks.length) {
        const cbs = idleCallbacks.splice(0);
        for (const fn of cbs) {
          try { fn(); } catch {}
        }
      }
    }
  }

  function enqueueSegment(clean, lang, opts = {}) {
    const prefs = getPrefs();
    const myGen = gen;
    recentSpoken = (recentSpoken + ' ' + clean).slice(-260);
    spokenAt = Date.now();
    const controller = new AbortController();
    const payload = {
      text: clean,
      speed: Number.isFinite(opts.speed) ? opts.speed : prefs.ttsSpeed ?? 1,
      ...(lang ? { lang } : {}),
    };
    // Prefetch synthesis immediately so sentence N+1 is ready while sentence N plays.
    const audioPromise = fetch('/voice/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error('TTS unavailable');
        return res.arrayBuffer();
      })
      .catch(() => null);

    pendingQueue.push({ myGen, controller, audioPromise });
    if (drainingGen !== myGen) void drain(myGen);
  }

  function enqueueClause(text, opts = {}) {
    const prefs = getPrefs();
    if (!supported || (!opts.force && !prefs.tts) || (typeof document !== 'undefined' && document.hidden)) return;
    const clean = String(text || '').trim();
    if (!clean) return;
    streamContext = (streamContext + ' ' + clean).slice(-160);
    if (opts.forceLang) {
      enqueueSegment(clean, opts.lang, opts);
      return;
    }
    // prefs.ttsVoice is only the Settings audition/preview selector ("试听语种");
    // actual dialogue TTS must always follow the reply/dialogue language.
    const baseLang = ['zh', 'en', 'ja', 'ko', 'fr'].includes(opts.lang) ? opts.lang : 'zh';
    const segments = splitTtsSegments(clean, baseLang, streamContext);
    for (const seg of segments) {
      enqueueSegment(seg.text, seg.lang, opts);
    }
  }

  function playViaHtmlAudio(wav, myGen) {
    if (typeof Audio === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      if (myGen !== gen) return resolve(true);
      const prefs = getPrefs();
      const vol = Number.isFinite(prefs.ttsVolume) ? Math.min(1, Math.max(0, prefs.ttsVolume)) : 0.85;
      const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
      const el = new Audio();
      el.preload = 'auto';
      el.playsInline = true;
      el.volume = prefs.tts === false ? 0 : vol;
      el.src = url;
      currentAudio = el;
      currentAudioUrl = url;
      currentEnvelope = buildWavEnvelope(wav);
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        if (cancelCurrentAudio === cancel) cancelCurrentAudio = null;
        if (currentAudio === el) releaseAudioEl();
        else {
          try { URL.revokeObjectURL(url); } catch {}
        }
        resolve(ok);
      };
      const cancel = () => done(true);
      cancelCurrentAudio = cancel;
      el.onended = () => done(true);
      el.onerror = () => done(false);
      setActive(true);
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.catch(() => done(false));
      }
    });
  }

  async function drain(myGen) {
    drainingGen = myGen;
    try {
      while (pendingQueue.length && myGen === gen) {
        const item = pendingQueue.shift();
        if (item.myGen !== gen) continue;
        const wav = await item.audioPromise;
        if (!wav || myGen !== gen) continue;
        // Prefer HTMLAudioElement so browser/OS WebRTC AEC cancels TTS output from the mic (full-duplex barge-in).
        const playedHtml = await playViaHtmlAudio(wav, myGen);
        if (playedHtml || myGen !== gen) continue;
        if (!ensureAudio()) continue;
        let decoded;
        try {
          decoded = await ac.decodeAudioData(wav.slice(0));
        } catch {
          continue;
        }
        if (myGen !== gen || !decoded) continue;
        const src = ac.createBufferSource();
        src.buffer = decoded;
        src.connect(gainNode);
        const now = ac.currentTime;
        const startAt = Math.max(now + 0.012, nextStart);
        nextStart = startAt + decoded.duration;
        activeSources.add(src);
        setActive(true);
        src.onended = () => {
          src.disconnect();
          activeSources.delete(src);
          checkIdle(myGen);
        };
        try {
          src.start(startAt);
        } catch {
          activeSources.delete(src);
        }
      }
    } finally {
      if (drainingGen === myGen) drainingGen = 0;
      checkIdle(myGen);
    }
  }

  function stop() {
    gen++;
    drainingGen = 0;
    buffer = '';
    streamContext = '';
    if (recentSpoken) spokenAt = Date.now();
    idleCallbacks = [];
    for (const item of pendingQueue) item.controller.abort();
    pendingQueue = [];
    nextStart = 0;
    releaseAudioEl();
    const sources = [...activeSources];
    activeSources.clear();
    if (sources.length && gainNode && typeof ac !== 'undefined' && ac && ac.state === 'running') {
      const now = ac.currentTime;
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(gainNode.gain.value, now);
      gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.035);
      for (const src of sources) {
        try {
          src.stop(now + 0.04);
        } catch {}
      }
    } else {
      for (const src of sources) {
        try {
          src.stop();
        } catch {}
      }
    }
    setActive(false);
  }

  function push(delta, opts = {}) {
    if (!delta) return;
    buffer += delta;
    const { clauses, rest } = splitTtsClauses(buffer, false);
    buffer = rest;
    for (const clause of clauses) enqueueClause(clause, opts);
  }

  function flush(opts = {}) {
    if (!buffer.trim()) {
      buffer = '';
      return;
    }
    const { clauses } = splitTtsClauses(buffer, true);
    buffer = '';
    for (const clause of clauses) enqueueClause(clause, opts);
  }

  function speak(text, opts = {}) {
    stop();
    const done = typeof opts.onDone === 'function' ? opts.onDone : null;
    const prefs = getPrefs();
    if (!text || !supported || (!opts.force && !prefs.tts) || (typeof document !== 'undefined' && document.hidden)) {
      if (done) setTimeout(done, 0);
      return;
    }
    const { clauses } = splitTtsClauses(String(text), true);
    if (!clauses.length) {
      if (done) setTimeout(done, 0);
      return;
    }
    if (done) idleCallbacks.push(done);
    for (const clause of clauses) enqueueClause(clause, opts);
  }

  function syncVolume() {
    const prefs = getPrefs();
    const vol = Number.isFinite(prefs.ttsVolume) ? Math.min(1, Math.max(0, prefs.ttsVolume)) : 0.85;
    if (currentAudio) {
      currentAudio.volume = prefs.tts ? vol : 0;
    }
    if (!gainNode || typeof ac === 'undefined' || !ac || !active) return;
    gainNode.gain.setTargetAtTime(prefs.tts ? vol : 0, ac.currentTime, 0.02);
  }

  function whenIdle(fn) {
    if (typeof fn !== 'function') return;
    if (!active && !pendingQueue.length && !activeSources.size && !currentAudio && !drainingGen) {
      setTimeout(fn, 0);
      return;
    }
    idleCallbacks.push(fn);
  }

  return {
    supported,
    push,
    flush,
    speak,
    stop,
    whenIdle,
    syncVolume,
    get speaking() {
      return active || !!currentAudio || pendingQueue.length > 0;
    },
    get recentText() {
      return recentSpoken && Date.now() - spokenAt < 4500 ? recentSpoken : '';
    },
  };
}
