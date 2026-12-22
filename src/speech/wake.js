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

const BARGE_STOP_ZH_RE =
  /(?:先)?(停一下|停下|暂停|别说了|不要说了|不用说了|别讲了|闭嘴|打断一下|等一下|等会|等等|好了好了)(?:[\s,，。！？!?、:：·\-]+([\s\S]*)|$)/u;

const BARGE_STOP_ZH_HEAD_RE =
  /^(?:停|可以了|行了)(?:[\s,，。！？!?、:：·\-]+([\s\S]*)|$)/u;

const BARGE_STOP_EN_RE =
  /(?:^|[\s,，。.!?！？])(stop|wait|hold\s+on|hang\s+on|pause|quiet|shut\s+up|never\s+mind|enough|cancel)(?:[\s,，。.!?！？:\-]+([\s\S]*)|$)/i;

const BARGE_STOP_JA_RE =
  /(止めて|やめて|ストップ|ちょっと待って|待って|静かに)(?:[\s,，。、！？!?]+([\s\S]*)|$)/u;

const BARGE_STOP_KO_RE =
  /(멈춰|그만|잠깐|잠깐만|스톱|조용히)(?:[\s,，。.!?！？]+([\s\S]*)|$)/u;

const BARGE_STOP_FR_RE =
  /(?:^|[\s,，。.!?！？])(arrête|arrete|attends|tais-toi|taisez-vous|assez)(?:[\s,，。.!?！？:\-]+([\s\S]*)|$)/i;

const MID_ZH_WAKE_RE = new RegExp(
  `(?:你好|您好|嗨|嘿|海|哈|hi|hey)[\\s,，。！？!?、·\\-]*${XIAOQI_SYLLABLES}[\\s,，。！？!?、:：·\\-]*([\\s\\S]*)$`,
  'iu',
);

const MID_EN_WAKE_RE =
  /(?:^|[\s,，。.!?！？\u4E00-\u9FFF])(?:hi|hie|hai|hey|high)[\s,，。.!?！？\-']*(?:miya|mia|meeya|meya|maya|miia|meia|mier|miar|mila|mira|mi\s+ya|me\s+ya)(?:[\s,，。.!?！？:\-]+([\s\S]*)|$)/i;

const MID_EN_TRANSLIT_RE =
  /(?:嗨|嘿|海|哈|hi|hey)[\s,，。！？!?、·\-]*(?:miya|mia|米娅|米亚|米雅|米呀|咪娅|咪呀)(?:[\s,，。！？!?、:：·\-]+([\s\S]*)|$)/iu;

const MID_JA_WAKE_RE =
  /(?:ハイ|はい|ヘイ|へい)[\s,，。、・！？!?]*(?:[ミみメめマま][ヤやアあゃャラら]|miya|mia)[\s,，。、！？!?]*([\s\S]*)$/iu;

const MID_KO_WAKE_RE =
  /(?:하이|헤이)[\s,，。.!?！？]*(?:미야|미아|메야|miya|mia)(?:[\s,，。.!?！？]+([\s\S]*)|$)/iu;

const MID_FR_WAKE_RE =
  /(?:bonjour|salut)[\s,，。.!?！？\-']*(?:miya|mia|meya)(?:[\s,，。.!?！？:\-]+([\s\S]*)|$)/i;

const BARGE_SHORT_ZH_RE = new RegExp(
  `^(?:那个|喂|诶|哎|嗯)?[\\s,，。！？!?、·\\-]*${XIAOQI_SYLLABLES}(?:[\\s,，。！？!?、:：·\\-]*${XIAOQI_SYLLABLES})*(?:[\\s,，。！？!?、:：·\\-]+([\\s\\S]*)|$)`,
  'u',
);

const BARGE_SHORT_MIYA_RE =
  /^(?:hey|yo|uh|um)?[\s,，。.!?！？\-']*(?:miya|mia)(?:[\s,，。.!?！？:\-]+([\s\S]*)|$)/i;

const FRENCH_DIALOG_HINT =
  /[àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆ]|\b(bonjour|bonsoir|merci|salut|oui|non|rien|voilà|d'accord|lumière|lumières|rideau|rideaux|salon|chambre|cuisine|fermer|ouvrir|allumer|éteindre|climatisation|musique|c'est|j'ai)\b/i;

function normalizeForEcho(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s,，。.!?！？、:：;；·\-~"'“”‘’()（）【】「」『』]/g, '');
}

function isLikelyEcho(candidate, spokenText) {
  const cand = normalizeForEcho(candidate);
  const spoken = normalizeForEcho(spokenText);
  if (!cand || !spoken) return false;
  if (cand.length >= 2 && spoken.includes(cand)) return true;
  if (cand.length >= 4) {
    let hits = 0;
    const total = cand.length - 1;
    for (let i = 0; i < total; i++) {
      if (spoken.includes(cand.slice(i, i + 2))) hits++;
    }
    if (hits / total >= 0.72) return true;
  }
  return false;
}

function isPureStopPhrase(cmd) {
  const s = String(cmd || '').trim();
  if (!s) return false;
  const check = (rx) => {
    const m = s.match(rx);
    return !!m && !String(m[2] ?? m[1] ?? '').trim();
  };
  return (
    (BARGE_STOP_ZH_HEAD_RE.test(s) && !s.replace(BARGE_STOP_ZH_HEAD_RE, '$1').trim()) ||
    (/^(?:先)?(?:停一下|停下|暂停|别说了|不要说了|不用说了|别讲了|闭嘴|打断一下|等一下|等会|等等|好了好了)[。！？!?\s]*$/u.test(s)) ||
    (/^(?:stop|wait|hold\s+on|hang\s+on|pause|quiet|shut\s+up|never\s+mind|enough|cancel)[.!?,\s]*$/i.test(s)) ||
    (/^(?:止めて|やめて|ストップ|ちょっと待って|待って|静かに)[。！？!?\s]*$/u.test(s)) ||
    (/^(?:멈춰|그만|잠깐|잠깐만|스톱|조용히)[.!?。\s]*$/u.test(s)) ||
    (/^(?:arrête|arrete|attends|tais-toi|taisez-vous|assez)[.!?,\s]*$/i.test(s)) ||
    check(/^$/)
  );
}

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

function matchWakeWord(rawText, { bargeIn = false, spokenText = '' } = {}) {
  const text = String(rawText || '')
    .trim()
    .replace(/^[\s,，。！？!?、·\-~"'“”‘’]+/, '');
  if (!text) return null;

  const cleanCmd = (rest) =>
    String(rest || '')
      .replace(/^[\s,，。！？!?、:：·\-~]+/, '')
      .trim();

  const spokenNorm = normalizeForEcho(spokenText);
  const phraseEchoed = (phrase) => {
    const p = normalizeForEcho(phrase);
    return !!p && !!spokenNorm && spokenNorm.includes(p);
  };

  const finalize = (hit) => {
    if (!bargeIn) return hit;
    // Strip trailing command if it is purely echoed from what TTS is currently saying.
    const cmd = hit.command && isLikelyEcho(hit.command, spokenText) ? '' : hit.command;
    const stopOnly = isPureStopPhrase(cmd);
    return {
      ...hit,
      command: stopOnly ? '' : cmd,
      bargeIn: true,
      ...(stopOnly ? { interruptOnly: true } : {}),
    };
  };

  // Explicit wake words are checked BEFORE full-string echo filtering so residual speaker audio
  // in the same rolling window can NEVER discard a real "你好小栖" / "Hi Miya" barge-in!
  let m = text.match(ZH_NIHAO_RE);
  if (m && (!bargeIn || !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0))))) {
    return finalize({ lang: 'zh', wakeText: '你好，小栖', command: cleanCmd(m[1]) });
  }

  m = text.match(ZH_HI_RE);
  if (m && (!bargeIn || !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0))))) {
    return finalize({ lang: 'zh', wakeText: '嗨，小栖', command: cleanCmd(m[1]) });
  }

  m = text.match(JA_WAKE_RE);
  if (m && (!bargeIn || !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0))))) {
    return finalize({ lang: 'ja', wakeText: 'Hi Miya', command: cleanCmd(m[1]) });
  }

  m = text.match(KO_WAKE_RE);
  if (m && (!bargeIn || !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0))))) {
    return finalize({ lang: 'ko', wakeText: 'Hi Miya', command: cleanCmd(m[1]) });
  }

  m = text.match(FR_WAKE_RE);
  if (m && (!bargeIn || !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0))))) {
    const greet = /^salut/i.test(text) ? 'Salut Miya' : 'Bonjour Miya';
    return finalize({ lang: 'fr', wakeText: greet, command: cleanCmd(m[1]) });
  }

  m = text.match(EN_WAKE_RE);
  if (m && (!bargeIn || !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0))))) {
    const greet = /^he/i.test(text) ? 'Hey Miya' : 'Hi Miya';
    return finalize({ lang: 'en', wakeText: greet, command: cleanCmd(m[1]) });
  }

  m = text.match(EN_TRANSLIT_WAKE_RE);
  if (m && (!bargeIn || !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0))))) {
    const greet = /^嘿/.test(text) ? 'Hey Miya' : 'Hi Miya';
    return finalize({ lang: 'en', wakeText: greet, command: cleanCmd(m[1]) });
  }

  if (!bargeIn) return null;

  // Full-duplex barge-in matchers (while assistant is actively speaking):
  // 1. Mid-utterance wake word (handles residual speaker echo words prepended before the user's wake phrase)
  m = text.match(MID_ZH_WAKE_RE);
  if (m && !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0)))) {
    const matched = m[0];
    const greet = /^(?:你好|您好)/.test(matched) ? '你好，小栖' : '嗨，小栖';
    return finalize({ lang: 'zh', wakeText: greet, command: cleanCmd(m[1]) });
  }
  m = text.match(MID_JA_WAKE_RE);
  if (m && !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0)))) {
    return finalize({ lang: 'ja', wakeText: 'Hi Miya', command: cleanCmd(m[1]) });
  }
  m = text.match(MID_KO_WAKE_RE);
  if (m && !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0)))) {
    return finalize({ lang: 'ko', wakeText: 'Hi Miya', command: cleanCmd(m[1]) });
  }
  m = text.match(MID_FR_WAKE_RE);
  if (m && !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0)))) {
    const greet = /^salut/i.test(m[0]) ? 'Salut Miya' : 'Bonjour Miya';
    return finalize({ lang: 'fr', wakeText: greet, command: cleanCmd(m[1]) });
  }
  m = text.match(MID_EN_WAKE_RE);
  if (m && !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0)))) {
    const greet = /hey/i.test(m[0]) ? 'Hey Miya' : 'Hi Miya';
    return finalize({ lang: 'en', wakeText: greet, command: cleanCmd(m[1]) });
  }
  m = text.match(MID_EN_TRANSLIT_RE);
  if (m && !phraseEchoed(m[0].slice(0, m[0].length - (m[1]?.length || 0)))) {
    return finalize({ lang: 'en', wakeText: 'Hi Miya', command: cleanCmd(m[1]) });
  }

  // 2. Direct stop / interrupt phrases during TTS playback (checked mid-utterance too, guarded against TTS echo)
  const headZh = text.match(BARGE_STOP_ZH_HEAD_RE);
  if (headZh && !isLikelyEcho(text, spokenText)) {
    const cmd = cleanCmd(headZh[1]);
    const stopWord = text.slice(0, text.length - (headZh[1]?.length || 0)).replace(/[\s,，。.!?！？、:：·\-]+$/g, '').trim() || '停';
    return {
      lang: cmd ? detectDialogLang(cmd, 'zh') : 'zh',
      wakeText: stopWord,
      command: cmd,
      bargeIn: true,
      interruptOnly: !cmd,
    };
  }
  const stopPatterns = [
    [BARGE_STOP_ZH_RE, 'zh'],
    [BARGE_STOP_JA_RE, 'ja'],
    [BARGE_STOP_KO_RE, 'ko'],
    [BARGE_STOP_FR_RE, 'fr'],
    [BARGE_STOP_EN_RE, 'en'],
  ];
  for (const [rx, stopLang] of stopPatterns) {
    m = text.match(rx);
    if (m && !phraseEchoed(m[1])) {
      const cmdRaw = cleanCmd(m[2]);
      const cmd = cmdRaw && isLikelyEcho(cmdRaw, spokenText) ? '' : cmdRaw;
      return {
        lang: cmd ? detectDialogLang(cmd, stopLang) : stopLang,
        wakeText: String(m[1]).trim(),
        command: cmd,
        bargeIn: true,
        interruptOnly: !cmd,
      };
    }
  }

  // 3. Direct short name address while speaking (only if the utterance isn't just assistant's own echo)
  if (isLikelyEcho(text, spokenText)) return null;
  if (!/(?:我是|我叫|名字是|叫做|叫)\s*小栖/.test(text)) {
    m = text.match(BARGE_SHORT_ZH_RE);
    if (m) return finalize({ lang: 'zh', wakeText: '小栖', command: cleanCmd(m[1]) });
  }
  if (!/(?:i'?m|am|name\s+is|je\s+suis|です|예요)\s*miya/i.test(text)) {
    m = text.match(BARGE_SHORT_MIYA_RE);
    if (m) {
      const cmd = cleanCmd(m[1]);
      return finalize({ lang: detectDialogLang(cmd, 'en'), wakeText: 'Miya', command: cmd });
    }
  }

  return null;
}

function createWakeWordController({
  browser = typeof window === 'undefined' ? globalThis : window,
  isPaused = () => false,
  isSpeaking = () => false,
  getSpokenText = () => '',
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
  let wasSpeaking = false;
  let echoFloor = 0.004;
  let cooldownUntil = 0;
  let abortCtrl = null;

  const debugInfo = {
    active: false,
    speaking: false,
    paused: false,
    rms: 0,
    thresh: 0.0035,
    clipsSent: 0,
    bargeClipsSent: 0,
    lastText: '',
    lastHit: null,
  };
  try { browser.qiguangWakeDebug = debugInfo; } catch {}

  function encodeWav16k(srcChunks, totalSamples, inputRate, boostQuiet = false) {
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const c of srcChunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    let gain = 1;
    if (boostQuiet && totalSamples > 0) {
      let peak = 0;
      let sq = 0;
      for (let i = 0; i < totalSamples; i += 4) {
        const v = merged[i];
        const a = Math.abs(v);
        if (a > peak) peak = a;
        sq += v * v;
      }
      const rms = Math.sqrt(sq / Math.max(1, Math.ceil(totalSamples / 4)));
      // Compensate for browser WebRTC AEC double-talk attenuation so SenseVoice decodes barge-in speech cleanly.
      if (rms > 0.0014 && peak > 0.004 && peak < 0.32) {
        gain = Math.min(5, 0.32 / peak);
      }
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
      data.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, (sum / step) * gain)) * 32767), true);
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

  function retainTail(keepSamples) {
    while (chunks.length > 1 && count - chunks[0].length >= keepSamples) {
      count -= chunks.shift().length;
    }
    voice = Math.min(voice, count);
    lastVoice = count;
    quiet = 0;
  }

  async function submitClip(clipChunks, clipCount, clipRate, { bargeIn = false } = {}) {
    if (inFlight || !enabled || isPaused()) return;
    inFlight = true;
    debugInfo.clipsSent++;
    if (bargeIn) debugInfo.bargeClipsSent++;
    const controller = (abortCtrl = new browser.AbortController());
    const timer = browser.setTimeout(() => controller.abort(), bargeIn ? 3500 : 5000);
    const spokenSnapshot = bargeIn ? getSpokenText() : '';
    try {
      const res = await browser.fetch(`/voice/transcribe?wake=1${bargeIn ? '&barge=1' : ''}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'audio/wav' },
        body: encodeWav16k(clipChunks, clipCount, clipRate, bargeIn),
        signal: controller.signal,
      });
      if (!res.ok) return;
      const { text } = await res.json();
      if (text) debugInfo.lastText = text;
      if (!enabled || isPaused() || !text) return;
      const nowSpeaking = isSpeaking();
      const spokenContext = `${spokenSnapshot} ${getSpokenText()}`.trim();
      const hit = matchWakeWord(text, { bargeIn: bargeIn || nowSpeaking, spokenText: spokenContext });
      if (hit) {
        debugInfo.lastHit = hit;
        cooldownUntil = Date.now() + (hit.bargeIn ? 650 : 900);
        resetBuffer();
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
    debugInfo.active = !!(enabled && active);
    if (!enabled || !active) return;
    const paused = isPaused();
    debugInfo.paused = paused;
    if (paused) {
      wasPaused = true;
      if (count) resetBuffer();
      return;
    }
    if (wasPaused) {
      wasPaused = false;
      cooldownUntil = Math.max(cooldownUntil, Date.now() + 300);
      if (count) resetBuffer();
      return;
    }
    if (Date.now() < cooldownUntil) {
      if (count) resetBuffer();
      return;
    }

    const speaking = isSpeaking();
    debugInfo.speaking = speaking;
    if (speaking !== wasSpeaking) {
      wasSpeaking = speaking;
      if (speaking) {
        echoFloor = 0.003;
        if (count && !heard) resetBuffer();
      }
    }

    let sq = 0;
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      sq += v * v;
      sum += v;
    }
    const rms = Math.sqrt(Math.max(0, sq / data.length - (sum / data.length) ** 2));
    // With HTMLAudioElement TTS, browser AEC removes speaker audio; keep threshold sensitive for double-talk.
    const thresh = speaking ? Math.min(0.015, Math.max(0.0042, echoFloor * 1.55)) : 0.0035;
    debugInfo.rms = rms;
    debugInfo.thresh = thresh;
    const voiced = rms > thresh;
    if (speaking && !voiced) {
      echoFloor = Math.min(0.01, Math.max(0.002, echoFloor * 0.94 + rms * 0.06));
    }

    chunks.push(new Float32Array(data));
    count += data.length;

    if (voiced) {
      voice += data.length;
      lastVoice = count;
      quiet = 0;
      if (!heard && voice > rate * (speaking ? 0.07 : 0.09)) heard = true;
    } else if (heard) {
      quiet += data.length;
    }

    if (!heard) {
      if (!voiced && voice && count - lastVoice > rate * 0.28) voice = 0;
      while (count > rate * 0.4 && !voice) count -= chunks.shift().length;
      return;
    }

    const pauseLimit = speaking ? rate * 0.26 : rate * 0.38;
    const windowLimit = speaking ? rate * 1.45 : rate * 4.5;
    const hitPause = quiet >= pauseLimit;
    const hitCap = count >= windowLimit;

    if (hitPause || hitCap) {
      if (inFlight) {
        // Never discard fresh user speech while a prior clip is decoding; keep rolling tail for immediate next probe.
        if (count > rate * 1.6) retainTail(rate * 1.4);
        return;
      }
      const clipChunks = chunks.slice();
      const clipCount = count;
      const minSamples = rate * 0.25;
      if (speaking && hitCap && !hitPause) {
        // Sliding overlap window while TTS is playing so wake words straddling 1.45s are never split.
        retainTail(rate * 0.55);
      } else {
        resetBuffer();
      }
      if (clipCount >= minSamples) {
        void submitClip(clipChunks, clipCount, rate, { bargeIn: speaking });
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

  function abortPending() {
    abortCtrl?.abort();
    abortCtrl = null;
    resetBuffer();
  }

  return {
    enable,
    disable,
    resumeContext,
    abortPending,
    get supported() { return supported; },
    get active() { return active; },
    get enabled() { return enabled; },
  };
}
