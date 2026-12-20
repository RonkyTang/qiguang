const { createServer } = require('node:http');
const { execFile, execFileSync } = require('node:child_process');
const { readFileSync, unlinkSync } = require('node:fs');
const { join } = require('node:path');
const { promisify } = require('node:util');
const ort = require('onnxruntime-node');
const { OfflineTts } = require('sherpa-onnx-node');

const execFileAsync = promisify(execFile);
const modelsDir = join(__dirname, 'models');
const OPENJTALK_DIC = '/var/lib/mecab/dic/open-jtalk/naist-jdic';
const OPENJTALK_VOICE = join(modelsDir, 'ja', 'mei_normal.htsvoice');

function loadVocab(file) {
  const set = new Set();
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line) continue;
    const idx = line.lastIndexOf(' ');
    if (idx <= 0) continue;
    const sym = line.slice(0, idx);
    if ([...sym].length === 1) set.add(sym.codePointAt(0));
  }
  return set;
}

const vocabs = {
  en: loadVocab(join(modelsDir, 'en', 'tokens.txt')),
  ko: loadVocab(join(modelsDir, 'ko', 'tokens.txt')),
  fr: loadVocab(join(modelsDir, 'fr', 'tokens.txt')),
};

// Natural 22.05 kHz neural TTS engines:
// - zh: Matcha-TTS (Data-Baker broadcast Mandarin female) + Vocos 22.05 kHz (~150 ms)
// - ja: Piper-Plus Miko v2 (MIT, mb-istft 22.05 kHz + OpenJTalk pitch-accent prosody, ~180 ms)
// - en: Piper en_US-amy-medium (~170 ms)
// - ko: Mimic3 ko_KO-kss_low (~120 ms)
// - fr: Piper fr_FR-siwis-medium (~150 ms)
const sherpaEngines = {
  zh: new OfflineTts({
    model: {
      matcha: {
        acousticModel: join(modelsDir, 'zh', 'model-steps-3.onnx'),
        vocoder: join(modelsDir, 'zh', 'vocos-22khz-univ.onnx'),
        lexicon: join(modelsDir, 'zh', 'lexicon.txt'),
        tokens: join(modelsDir, 'zh', 'tokens.txt'),
      },
      numThreads: 4,
      provider: 'cpu',
      debug: 0,
    },
    ruleFsts: ['phone.fst', 'date.fst', 'number.fst']
      .map((f) => join(modelsDir, 'zh', f))
      .join(','),
    maxNumSentences: 1,
    silenceScale: 0.2,
  }),
  en: new OfflineTts({
    model: {
      vits: {
        model: join(modelsDir, 'en', 'model.onnx'),
        tokens: join(modelsDir, 'en', 'tokens.txt'),
      },
      numThreads: 1,
      provider: 'cpu',
      debug: 0,
    },
    maxNumSentences: 1,
    silenceScale: 0.2,
  }),
  ko: new OfflineTts({
    model: {
      vits: {
        model: join(modelsDir, 'ko', 'model.onnx'),
        tokens: join(modelsDir, 'ko', 'tokens.txt'),
      },
      numThreads: 2,
      provider: 'cpu',
      debug: 0,
    },
    maxNumSentences: 1,
    silenceScale: 0.2,
  }),
  fr: new OfflineTts({
    model: {
      vits: {
        model: join(modelsDir, 'fr', 'model.onnx'),
        tokens: join(modelsDir, 'fr', 'tokens.txt'),
      },
      numThreads: 1,
      provider: 'cpu',
      debug: 0,
    },
    maxNumSentences: 1,
    silenceScale: 0.2,
  }),
};

const FRENCH_HINT =
  /[àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆ]|\b(bonjour|bonsoir|merci|salut|oui|non|voilà|d'accord|lumière|lumières|rideau|rideaux|salon|chambre|cuisine|fermer|ouvrir|allumer|éteindre|allumé|éteint|ouvert|fermé|climatisation|musique|très|bien|avec|pour|dans|vous|nous|c'est|j'ai)\b/i;

function detectLang(text, hint) {
  if (['zh', 'en', 'ja', 'ko', 'fr'].includes(hint)) return hint;
  if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(text)) return 'ko';
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'ja';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  if (FRENCH_HINT.test(text)) return 'fr';
  return 'en';
}

const ESPEAK_LANG = { en: 'en-us', fr: 'fr-fr', ko: 'ko' };

function ipaToCodepoints(ipa, vocab) {
  const s = String(ipa || '')
    .normalize('NFD')
    .replace(/\u200d|\u200c|\ufeff|\u0361/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/g/g, 'ɡ')
    .trim();
  const codes = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (vocab.has(cp)) codes.push(cp);
  }
  return codes;
}

const espeakEnv = { ...process.env, HOME: '/tmp', PULSE_SERVER: '' };

function normalizeForLang(text, lang) {
  if (lang === 'zh') {
    return text
      .replace(/°C|℃/gi, '摄氏度')
      .replace(/\s*\bMiya\b\s*/gi, '米娅')
      .replace(/[「」『』“”"【】]/g, '')
      .replace(/(?<=[\u4E00-\u9FFF，。！？、；：])\s+(?=[\u4E00-\u9FFF，。！？、；：])/g, '')
      .trim();
  }
  if (lang === 'ja') {
    return text
      .replace(/°C|℃/gi, '度')
      .replace(/\bMiya\b/gi, 'ミヤ')
      .replace(/[「」『』“”"【】]/g, '')
      .trim();
  }
  if (lang === 'en' || lang === 'fr') {
    return text.replace(/\bMiya\b/gi, 'Mia');
  }
  if (lang === 'ko') {
    return text.replace(/\bMiya\b/gi, '미야');
  }
  return text;
}

async function phonemize(text, lang) {
  const { stdout } = await execFileAsync('espeak-ng', ['--ipa', '-q', '-v', ESPEAK_LANG[lang], text], {
    timeout: 3000,
    maxBuffer: 128 * 1024,
    env: espeakEnv,
  });
  return ipaToCodepoints(stdout, vocabs[lang]);
}

function phonemizeSync(text, lang) {
  const stdout = execFileSync('espeak-ng', ['--ipa', '-q', '-v', ESPEAK_LANG[lang], text], {
    timeout: 3000,
    encoding: 'utf8',
    env: espeakEnv,
  });
  return ipaToCodepoints(stdout, vocabs[lang]);
}

// Extract only the single [Output label] section from open_jtalk -ot trace output
// so phonemes are never duplicated across [Text analysis result] and [Output label].
function extractOutputLabelSection(traceText) {
  const marker = '[Output label]';
  const idx = traceText.indexOf(marker);
  const body = idx >= 0 ? traceText.slice(idx + marker.length) : traceText;
  const lines = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      if (lines.length) break;
      continue;
    }
    if (line.startsWith('[')) {
      if (lines.length) break;
      continue;
    }
    if (line.includes('/A:')) lines.push(line);
  }
  return lines.join('\n');
}

function trimSilence(samples, sampleRate) {
  const threshold = 0.004;
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) < threshold) start++;
  while (end > start && Math.abs(samples[end - 1]) < threshold) end--;
  if (start >= end) return samples.subarray(0, Math.min(samples.length, Math.round(sampleRate * 0.04)));
  const pad = Math.round(sampleRate * 0.02);
  return samples.subarray(Math.max(0, start - pad), Math.min(samples.length, end + pad));
}

function normalizeGain(samples, targetPeak = 0.82) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  if (peak < 0.01 || peak >= targetPeak * 0.85) return samples;
  const gain = Math.min(2.4, targetPeak / peak);
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] * gain;
  return out;
}

function encodeWav(samples, sampleRate) {
  const n = samples.length;
  const buf = Buffer.allocUnsafe(44 + n * 2);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(v < 0 ? Math.round(v * 32768) : Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}

function cleanText(raw) {
  return String(raw || '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[*_~`#<>[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

let ojtSeq = 0;

async function main() {
  const g2p = await import('@piper-plus/g2p');
  const jaCfg = JSON.parse(readFileSync(join(modelsDir, 'ja', 'model.onnx.json'), 'utf8'));
  const jaEncoder = new g2p.Encoder(jaCfg.phoneme_id_map);
  const jaSession = await ort.InferenceSession.create(join(modelsDir, 'ja', 'model.onnx'), {
    intraOpNumThreads: 2,
  });
  const jaSampleRate = jaCfg.audio?.sample_rate || 22050;
  const jaNoiseScale = jaCfg.inference?.noise_scale ?? 0.667;
  const jaNoiseW = jaCfg.inference?.noise_w ?? 0.8;
  const jaLengthBase = 1.07;
  const jaLangId = BigInt(jaCfg.language_id_map?.ja ?? 0);

  async function synthJa(text, speed) {
    const tmpFile = `/tmp/ojt-${process.pid}-${++ojtSeq}.txt`;
    let trace;
    try {
      await new Promise((resolve, reject) => {
        const child = execFile(
          'open_jtalk',
          ['-x', OPENJTALK_DIC, '-m', OPENJTALK_VOICE, '-ot', tmpFile],
          { timeout: 3000, env: espeakEnv },
          (err) => (err ? reject(err) : resolve()),
        );
        child.stdin.end(text + '\n');
      });
      trace = readFileSync(tmpFile, 'utf8');
    } finally {
      try { unlinkSync(tmpFile); } catch {}
    }
    const labels = extractOutputLabelSection(trace);
    if (!labels) return null;
    const { tokens, prosody } = g2p.extractPhonemesFromLabels(labels);
    let t = tokens;
    let p = prosody;
    // Strip BOS/EOS added by extractPhonemesFromLabels because Encoder adds them.
    if (t.length && t[0] === '^') {
      t = t.slice(1);
      p = p.slice(1);
    }
    if (t.length && t[t.length - 1] === '$') {
      t = t.slice(0, -1);
      p = p.slice(0, -1);
    }
    if (!t.length) return null;
    const { phonemeIds, prosodyFlat } = jaEncoder.encodeWithProsody(t, p);
    const len = phonemeIds.length;
    const out = await jaSession.run({
      input: new ort.Tensor('int64', BigInt64Array.from(phonemeIds, BigInt), [1, len]),
      input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(len)]), [1]),
      scales: new ort.Tensor('float32', Float32Array.from([jaNoiseScale, jaLengthBase / speed, jaNoiseW]), [3]),
      lid: new ort.Tensor('int64', BigInt64Array.from([jaLangId]), [1]),
      prosody_features: new ort.Tensor('int64', BigInt64Array.from(prosodyFlat, BigInt), [1, len, 3]),
    });
    const pcm = out.output?.data;
    if (!pcm?.length) return null;
    return { samples: normalizeGain(pcm), sampleRate: jaSampleRate };
  }

  // Warm up all 5 language engines at startup for instant sub-200ms synthesis.
  sherpaEngines.zh.generate({ text: '你好。', sid: 0, speed: 1.0 });
  await synthJa('はい。', 1.0);
  for (const [lang, sample] of [
    ['en', 'Hello.'],
    ['fr', 'Bonjour.'],
    ['ko', '안녕하세요.'],
  ]) {
    const codes = phonemizeSync(sample, lang);
    if (codes.length) {
      sherpaEngines[lang].generate({ text: '', generationConfig: { sid: 0, speed: 1.0, phonemeCodepoints: [codes] } });
    }
  }

  createServer({ requestTimeout: 15000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && req.url === '/health') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ status: 'ok', languages: ['zh', 'en', 'ja', 'ko', 'fr'] }));
    }
    if (req.method !== 'POST' || req.url !== '/synthesize') {
      return res.writeHead(404).end();
    }
    const len = Number(req.headers['content-length']);
    if (!Number.isInteger(len) || len <= 0 || len > 8192) {
      return res.writeHead(400).end();
    }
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
      const body = JSON.parse(Buffer.concat(chunks, total).toString('utf8'));
      const text = cleanText(body.text);
      if (!text) return res.writeHead(400).end();

      const lang = detectLang(text, body.lang);
      const normalized = normalizeForLang(text, lang);
      const speed = Number.isFinite(body.speed) ? Math.min(1.4, Math.max(0.7, body.speed)) : 1.0;

      let audio;
      if (lang === 'zh') {
        audio = await sherpaEngines.zh.generateAsync({ text: normalized, sid: 0, speed });
      } else if (lang === 'ja') {
        audio = await synthJa(normalized, speed);
      } else {
        const codes = await phonemize(normalized, lang);
        if (!codes.length) return res.writeHead(400).end();
        audio = await sherpaEngines[lang].generateAsync({
          text: '',
          generationConfig: { sid: 0, speed, phonemeCodepoints: [codes] },
        });
      }

      if (res.destroyed) return;
      if (!audio?.samples?.length) return res.writeHead(500).end();
      const rate = audio.sampleRate || 22050;
      const trimmed = trimSilence(audio.samples, rate);
      const wav = encodeWav(trimmed, rate);
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': wav.length,
        'X-TTS-Lang': lang,
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(wav);
    } catch (err) {
      console.error('TTS error:', err?.message || err);
      if (!res.destroyed) res.writeHead(500).end();
    }
  }).listen(8081, '0.0.0.0');
}

main().catch((err) => {
  console.error('TTS startup error:', err);
  process.exit(1);
});
