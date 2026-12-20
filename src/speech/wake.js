// Local wake-word matcher & hands-free standby listener:
// - Chinese: 「你好 小栖」 or 「嗨 小栖」
// - Other languages (EN / JA / KO / FR): 「Hi Miya」 (and 「Hey Miya」)
// Uses short VAD-gated clips sent to local SenseVoice ASR (/voice/transcribe?wake=1).
// Never triggers while TTS is speaking, active dictation is running, or the page is hidden.

const XIAOQI_SYLLABLES = '(?:小栖|小七|小溪|小奇|小齐|小琪|小期|小戚|小西|小希|小惜|小熙|小漆|小起)';

const ZH_NIHAO_RE = new RegExp(
  `^(?:你好|您好)[\\s,，。！？!?、·\\-]*${XIAOQI_SYLLABLES}[\\s,，。！？!?、:：·\\-]*([\\s\\S]*)$`,
  'u',
);

const ZH_HI_RE = new RegExp(
  `^(?:嗨|嘿|海|哈|hi|hey)[\\s,，。！？!?、·\\-]*${XIAOQI_SYLLABLES}[\\s,，。！？!?、:：·\\-]*([\\s\\S]*)$`,
  'iu',
);

const EN_WAKE_RE =
  /^(?:hi|hie|hai|hey|he|high|i|ai)[\s,，。.!?！？\-']*(?:miya|mia|meeya|meya|maya|miia|meia|mier|miar|mayer|mayor|mila|mira|nia|lia|leah|ria|meer|mir|amia|emia|mi\s+ya|me\s+ya|mi\s+a|me\s+a|mi\s+ah|me\s+ah)(?:[\s,，。.!?！？:\-]+([\s\S]*)|$)/i;

const EN_TRANSLIT_WAKE_RE =
  /^(?:嗨|嘿|海|哈|黑|爱|艾|阿|还|害|hi|hie|hai|hey|high)[\s,，。！？!?、·\-]*(?:miya|mia|meya|maya|米娅|米亚|米雅|米呀|咪娅|咪呀|密娅|弥亚|蜜芽|迷呀|美亚|梅亚|玛雅|尼亚|利亚|米拉)(?:[\s,，。！？!?、:：·\-]+([\s\S]*)|$)/iu;

const JA_WAKE_RE =
  /^(?:ハイ|はい|ヘイ|へい|あい)[\s,，。、・！？!?]*(?:[ミみメめマま][ヤやアあゃャラら]|miya|mia)[\s,，。、！？!?]*([\s\S]*)$/iu;

const KO_WAKE_RE =
  /^(?:하이|헤이|아이)[\s,，。.!?！？]*(?:미야|미아|미어|메야|마야|miya|mia)(?:[\s,，。.!?！？]+([\s\S]*)|$)/iu;

const FR_WAKE_RE =
  /^(?:bonjour|salut)[\s,，。.!?！？\-']*(?:miya|mia|meya)(?:[\s,，。.!?！？:\-]+([\s\S]*)|$)/i;

const FRENCH_DIALOG_HINT =
  /[àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆ]|\b(bonjour|bonsoir|merci|salut|oui|non|rien|voilà|d'accord|lumière|lumières|rideau|rideaux|salon|chambre|cuisine|fermer|ouvrir|allumer|éteindre|climatisation|musique|c'est|j'ai)\b/i;

function detectDialogLang(rawText, fallback = 'zh') {
  const text = String(rawText || '').trim();
  if (!text) return fallback;
  if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(text)) return 'ko';
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'ja';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  if (FRENCH_DIALOG_HINT.test(text)) return 'fr';
  if (/[A-Za-z]/.test(text)) return 'en';
  return fallback;
}

function matchWakeWord(rawText) {
  const text = String(rawText || '')
    .trim()
    .replace(/^[\s,，。！？!?、·\-~"'“”‘’]+/, '');
  if (!text) return null;

  const cleanCmd = (rest) =>
    String(rest || '')
      .replace(/^[\s,，。！？!?、:：·\-~]+/, '')
      .trim();

  let m = text.match(ZH_NIHAO_RE);
  if (m) return { lang: 'zh', wakeText: '你好，小栖', command: cleanCmd(m[1]) };

  m = text.match(ZH_HI_RE);
  if (m) return { lang: 'zh', wakeText: '嗨，小栖', command: cleanCmd(m[1]) };

  m = text.match(JA_WAKE_RE);
  if (m) return { lang: 'ja', wakeText: 'Hi Miya', command: cleanCmd(m[1]) };

  m = text.match(KO_WAKE_RE);
  if (m) return { lang: 'ko', wakeText: 'Hi Miya', command: cleanCmd(m[1]) };

  m = text.match(FR_WAKE_RE);
  if (m) {
    const greet = /^salut/i.test(text) ? 'Salut Miya' : 'Bonjour Miya';
    return { lang: 'fr', wakeText: greet, command: cleanCmd(m[1]) };
  }

  m = text.match(EN_WAKE_RE);
  if (m) {
    const greet = /^he/i.test(text) ? 'Hey Miya' : 'Hi Miya';
    return { lang: 'en', wakeText: greet, command: cleanCmd(m[1]) };
  }

  m = text.match(EN_TRANSLIT_WAKE_RE);
  if (m) {
    const greet = /^嘿/.test(text) ? 'Hey Miya' : 'Hi Miya';
    return { lang: 'en', wakeText: greet, command: cleanCmd(m[1]) };
  }

  return null;
}

function createWakeWordController({
  browser = typeof window === 'undefined' ? globalThis : window,
  isPaused = () => false,
  onWake = () => {},
  onState = () => {},
  onError = () => {},
} = {}) {
  const AudioCtx = browser.AudioContext || browser.webkitAudioContext;
  const supported =
    !!browser.document?.querySelector?.('meta[name="qiguang-asr"]') &&
    !!AudioCtx &&
    !!browser.navigator?.mediaDevices?.getUserMedia;

  const targetRate = 16000;
  let enabled = false;
  let active = false;
  let starting = false;
  let context = null;
  let stream = null;
  let source = null;
  let processor = null;
  let rate = 48000;

  let chunks = [];
  let count = 0;
  let voice = 0;
  let lastVoice = 0;
  let quiet = 0;
  let heard = false;
  let inFlight = false;
  let wasPaused = false;
  let cooldownUntil = 0;
  let abortCtrl = null;

  function encodeWav16k(srcChunks, totalSamples, inputRate) {
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const c of srcChunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    const step = inputRate / targetRate;
    const size = Math.floor(totalSamples / step);
    const data = new DataView(new ArrayBuffer(44 + size * 2));
    const put = (pos, str) => {
      for (let i = 0; i < str.length; i++) data.setUint8(pos + i, str.charCodeAt(i));
    };
    put(0, 'RIFF');
    data.setUint32(4, 36 + size * 2, true);
    put(8, 'WAVEfmt ');
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, 1, true);
    data.setUint32(24, targetRate, true);
    data.setUint32(28, targetRate * 2, true);
    data.setUint16(32, 2, true);
    data.setUint16(34, 16, true);
    put(36, 'data');
    data.setUint32(40, size * 2, true);
    for (let i = 0; i < size; i++) {
      const start = i * step;
      const end = (i + 1) * step;
      let sum = 0;
      for (let j = Math.floor(start); j < end && j < totalSamples; j++) {
        sum += merged[j] * (Math.min(j + 1, end) - Math.max(j, start));
      }
      data.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sum / step)) * 32767), true);
    }
    return data.buffer;
  }

  function resetBuffer() {
    chunks = [];
    count = 0;
    voice = 0;
    lastVoice = 0;
    quiet = 0;
    heard = false;
  }

  async function submitClip(clipChunks, clipCount, clipRate) {
    if (inFlight || !enabled || isPaused()) return;
    inFlight = true;
    const controller = (abortCtrl = new browser.AbortController());
    const timer = browser.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await browser.fetch('/voice/transcribe?wake=1', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'audio/wav' },
        body: encodeWav16k(clipChunks, clipCount, clipRate),
        signal: controller.signal,
      });
      if (!res.ok) return;
      const { text } = await res.json();
      if (!enabled || isPaused() || !text) return;
      const hit = matchWakeWord(text);
      if (hit) {
        cooldownUntil = Date.now() + 900;
        onWake(hit);
      }
    } catch {
      // Standby wake detection fails silently and continues listening.
    } finally {
      browser.clearTimeout(timer);
      if (abortCtrl === controller) abortCtrl = null;
      inFlight = false;
    }
  }

  function onAudio(data) {
    if (!enabled || !active) return;
    const paused = isPaused();
    if (paused) {
      wasPaused = true;
      if (count) resetBuffer();
      return;
    }
    if (wasPaused) {
      wasPaused = false;
      cooldownUntil = Math.max(cooldownUntil, Date.now() + 360);
      if (count) resetBuffer();
      return;
    }
    if (Date.now() < cooldownUntil) {
      if (count) resetBuffer();
      return;
    }

    let sq = 0;
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      sq += v * v;
      sum += v;
    }
    const rms = Math.sqrt(Math.max(0, sq / data.length - (sum / data.length) ** 2));
    const voiced = rms > 0.0035;
    chunks.push(new Float32Array(data));
    count += data.length;

    if (voiced) {
      voice += data.length;
      lastVoice = count;
      quiet = 0;
      if (!heard && voice > rate * 0.09) heard = true;
    } else if (heard) {
      quiet += data.length;
    }

    if (!heard) {
      if (!voiced && voice && count - lastVoice > rate * 0.28) voice = 0;
      while (count > rate * 0.4 && !voice) count -= chunks.shift().length;
      return;
    }

    // Flush short wake phrase after 380 ms pause or at 4.5 s cap.
    if (quiet >= rate * 0.38 || count >= rate * 4.5) {
      const clipChunks = chunks;
      const clipCount = count;
      const minSamples = rate * 0.3;
      resetBuffer();
      if (clipCount >= minSamples && !inFlight) {
        void submitClip(clipChunks, clipCount, rate);
      }
    }
  }

  function resumeContext() {
    if (context && context.state === 'suspended') {
      context.resume().then(() => {
        if (enabled && active && context?.state === 'running') onState('armed');
      }).catch(() => {});
    }
  }

  function release() {
    abortCtrl?.abort();
    abortCtrl = null;
    if (processor) {
      processor.onaudioprocess = null;
      try { processor.disconnect(); } catch {}
    }
    try { source?.disconnect(); } catch {}
    stream?.getTracks?.().forEach((t) => t.stop());
    if (context) context.close().catch(() => {});
    processor = source = stream = context = null;
    wasPaused = false;
    resetBuffer();
    if (active) {
      active = false;
      onState('off');
    }
  }

  async function enable() {
    if (!supported) {
      onState('unsupported');
      return false;
    }
    if (enabled && active) {
      resumeContext();
      return true;
    }
    if (enabled && starting) return true;
    enabled = true;
    starting = true;
    onState('starting');
    try {
      const media = await browser.navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      if (!enabled) {
        media.getTracks().forEach((t) => t.stop());
        starting = false;
        return false;
      }
      const ctx = new AudioCtx();
      context = ctx;
      stream = media;
      rate = ctx.sampleRate;
      source = ctx.createMediaStreamSource(media);
      processor = ctx.createScriptProcessor(2048, 1, 1);
      processor.onaudioprocess = (e) => {
        e.outputBuffer.getChannelData(0).fill(0);
        onAudio(e.inputBuffer.getChannelData(0));
      };
      source.connect(processor);
      processor.connect(ctx.destination);
      active = true;
      starting = false;
      // Do not block forever on autoplay-suspended AudioContext; try briefly and resume on next gesture.
      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume().catch(() => {}),
          new Promise((r) => browser.setTimeout(r, 250)),
        ]);
      }
      if (!enabled) {
        release();
        return false;
      }
      onState(ctx.state === 'running' ? 'armed' : 'waiting');
      return true;
    } catch (err) {
      enabled = false;
      starting = false;
      release();
      onState('off');
      const denied = ['NotAllowedError', 'SecurityError'].includes(err?.name);
      onError(denied ? '未获得麦克风权限，无法开启语音唤醒。' : '无法启动麦克风，语音唤醒未开启。');
      return false;
    }
  }

  function disable() {
    enabled = false;
    starting = false;
    release();
    onState('off');
  }

  return {
    enable,
    disable,
    resumeContext,
    get supported() { return supported; },
    get active() { return active; },
    get enabled() { return enabled; },
  };
}
