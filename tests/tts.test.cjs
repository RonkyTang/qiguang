const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { readText } = require('./paths.cjs');
const { createTtsRoute } = require('../voice/tts-route.cjs');

const { splitTtsClauses, splitTtsSegments } = new Function(readText('tts.js') + '\nreturn { splitTtsClauses, splitTtsSegments };')();
const { matchWakeWord, detectDialogLang } = new Function(readText('wake.js') + '\nreturn { matchWakeWord, detectDialogLang };')();
const { extractStreamedReply } = new Function(readText('model-command.js') + '\nreturn createModelCommand();')();

(async () => {
  // 1. Incremental clause splitting across zh, en, ja, ko, fr
  const zh = splitTtsClauses('好的，已经帮你打开客厅吊灯了。顺便', false);
  assert.deepEqual(zh.clauses, ['好的，已经帮你打开客厅吊灯了。']);
  assert.equal(zh.rest, '顺便');
  const zhFinal = splitTtsClauses('顺便把窗帘也拉开', true);
  assert.deepEqual(zhFinal.clauses, ['顺便把窗帘也拉开']);

  const en = splitTtsClauses('Sure! I turned on the living room light, and closed the curtains.', false);
  assert.deepEqual(en.clauses, ['Sure!', 'I turned on the living room light,', 'and closed the curtains.']);
  assert.equal(en.rest, '');

  const ja = splitTtsClauses('はい、リビングの照明をつけました。カーテンも開けますね。', false);
  assert.deepEqual(ja.clauses, ['はい、リビングの照明をつけました。', 'カーテンも開けますね。']);

  const ko = splitTtsClauses('네, 거실 조명을 켰습니다. 커튼도 열었어요!', false);
  assert.deepEqual(ko.clauses, ['네, 거실 조명을 켰습니다.', '커튼도 열었어요!']);

  const fr = splitTtsClauses("C'est fait ! J'ai allumé la lumière du salon.", false);
  assert.deepEqual(fr.clauses, ["C'est fait !", "J'ai allumé la lumière du salon."]);

  // 1b. Mixed-language TTS segmentation (e.g. Chinese teaching JA / EN / KO / FR)
  assert.deepEqual(splitTtsSegments('日语可以说：リビングの照明をつけて。', 'zh'), [
    { text: '日语可以说：', lang: 'zh' },
    { text: 'リビングの照明をつけて。', lang: 'ja' },
  ]);
  assert.deepEqual(splitTtsSegments('日语是「リビングの電気をつけてください」，意思是打开客厅的灯。', 'zh'), [
    { text: '日语是', lang: 'zh' },
    { text: '「リビングの電気をつけてください」', lang: 'ja' },
    { text: '，意思是打开客厅的灯。', lang: 'zh' },
  ]);
  assert.deepEqual(splitTtsSegments('韩语可以说：거실 불 켜 줘。', 'zh'), [
    { text: '韩语可以说：', lang: 'zh' },
    { text: '거실 불 켜 줘。', lang: 'ko' },
  ]);
  assert.deepEqual(splitTtsSegments('英语可以说：Turn on the living room light.', 'zh'), [
    { text: '英语可以说：', lang: 'zh' },
    { text: 'Turn on the living room light.', lang: 'en' },
  ]);
  assert.deepEqual(splitTtsSegments('法语可以说：Allume la lumière du salon.', 'zh'), [
    { text: '法语可以说：', lang: 'zh' },
    { text: 'Allume la lumière du salon.', lang: 'fr' },
  ]);
  assert.deepEqual(splitTtsSegments('我的英文名字叫 Miya。', 'zh'), [
    { text: '我的英文名字叫 Miya。', lang: 'zh' },
  ]);

  // 2. Incremental reply extraction from streamed JSON chunks
  const sample = '```json\n{"reply":"好的，\\n\\"客厅吊灯\\"已打开。","actions":[{"kind":"set","targets":["客厅吊灯"],"op":"on"}]}\n```';
  let acc = '';
  let emitted = '';
  let finished = false;
  for (let i = 0; i < sample.length; i += 3) {
    acc += sample.slice(i, i + 3);
    const ex = extractStreamedReply(acc);
    if (ex.text.length > emitted.length) {
      assert(ex.text.startsWith(emitted));
      emitted = ex.text;
    }
    if (ex.complete) {
      finished = true;
      break;
    }
  }
  assert.equal(finished, true);
  assert.equal(emitted, '好的，\n"客厅吊灯"已打开。');

  // 3. TTS route security & forwarding validation
  const forwarded = [];
  const route = createTtsRoute('http://tts:8081/synthesize', async (url, init) => {
    forwarded.push({ url: url.href, body: JSON.parse(init.body) });
    return {
      ok: true,
      headers: new Headers({ 'x-tts-lang': 'ja' }),
      arrayBuffer: async () => Buffer.from('RIFFtest').buffer,
    };
  });

  function mockReqRes({ origin = 'http://127.0.0.1:8756', body = '{}' } = {}) {
    const buf = Buffer.from(body, 'utf8');
    const req = new EventEmitter();
    req.headers = {
      origin,
      'sec-fetch-site': origin === 'http://127.0.0.1:8756' ? 'same-origin' : 'cross-site',
      'content-type': 'application/json',
      'content-length': String(buf.length),
    };
    req[Symbol.asyncIterator] = async function* () {
      yield buf;
    };
    const res = new EventEmitter();
    res.destroyed = false;
    res.writeHead = (status, headers) => {
      res.status = status;
      res.headers = headers;
      return res;
    };
    res.end = (data) => {
      res.body = data;
    };
    return { req, res };
  }

  // Cross-origin rejected
  const cross = mockReqRes({ origin: 'https://evil.example', body: JSON.stringify({ text: 'hello' }) });
  await route(cross.req, cross.res, '127.0.0.1:8756');
  assert.equal(cross.res.status, 403);

  // Valid request forwarded with clamped speed and whitelisted voice
  const ok = mockReqRes({
    body: JSON.stringify({ text: 'こんにちは！', voice: 'qinghe', speed: 2.5, lang: 'ja' }),
  });
  await route(ok.req, ok.res, '127.0.0.1:8756');
  assert.equal(ok.res.status, 200);
  assert.equal(ok.res.headers['Content-Type'], 'audio/wav');
  assert.equal(ok.res.headers['X-TTS-Lang'], 'ja');
  assert.deepEqual(forwarded[0].body, { text: 'こんにちは！', voice: 'qinghe', speed: 1.4, lang: 'ja' });

  // 4. Wake-word detection for 小栖 (你好 小栖 / 嗨 小栖) and Miya (Hi Miya / Hey Miya)
  assert.deepEqual(matchWakeWord('你好 小栖'), { lang: 'zh', wakeText: '你好，小栖', command: '' });
  assert.deepEqual(matchWakeWord('你好，小栖！'), { lang: 'zh', wakeText: '你好，小栖', command: '' });
  assert.deepEqual(matchWakeWord('你好小七'), { lang: 'zh', wakeText: '你好，小栖', command: '' });
  assert.deepEqual(matchWakeWord('你好小栖，打开客厅吊灯'), { lang: 'zh', wakeText: '你好，小栖', command: '打开客厅吊灯' });
  assert.deepEqual(matchWakeWord('嗨 小栖'), { lang: 'zh', wakeText: '嗨，小栖', command: '' });
  assert.deepEqual(matchWakeWord('嗨小七，打开客厅吊灯'), { lang: 'zh', wakeText: '嗨，小栖', command: '打开客厅吊灯' });
  assert.deepEqual(matchWakeWord('Hi Miya'), { lang: 'en', wakeText: 'Hi Miya', command: '' });
  assert.deepEqual(matchWakeWord('Hey Miya!'), { lang: 'en', wakeText: 'Hey Miya', command: '' });
  assert.deepEqual(matchWakeWord('Hey Miya, turn on the living room light'), {
    lang: 'en',
    wakeText: 'Hey Miya',
    command: 'turn on the living room light',
  });
  assert.deepEqual(matchWakeWord('Hi Mia, turn on the living room light.'), {
    lang: 'en',
    wakeText: 'Hi Miya',
    command: 'turn on the living room light.',
  });
  assert.deepEqual(matchWakeWord('Hi Miya, リビングの照明をつけて'), {
    lang: 'en',
    wakeText: 'Hi Miya',
    command: 'リビングの照明をつけて',
  });
  assert.deepEqual(matchWakeWord('はい、ミヤ。'), { lang: 'ja', wakeText: 'Hi Miya', command: '' });
  assert.deepEqual(matchWakeWord('하이 미야'), { lang: 'ko', wakeText: 'Hi Miya', command: '' });
  assert.deepEqual(matchWakeWord('Bonjour Miya'), { lang: 'fr', wakeText: 'Bonjour Miya', command: '' });
  assert.deepEqual(matchWakeWord('Salut Miya, allume la lumière'), {
    lang: 'fr',
    wakeText: 'Salut Miya',
    command: 'allume la lumière',
  });
  assert.deepEqual(matchWakeWord('hi mia'), { lang: 'en', wakeText: 'Hi Miya', command: '' });
  assert.deepEqual(matchWakeWord('Hi MIer.'), { lang: 'en', wakeText: 'Hi Miya', command: '' });
  assert.deepEqual(matchWakeWord('Hi Mia。'), { lang: 'en', wakeText: 'Hi Miya', command: '' });
  assert.deepEqual(matchWakeWord('嗨米娅'), { lang: 'en', wakeText: 'Hi Miya', command: '' });
  assert.deepEqual(matchWakeWord('海米亚'), { lang: 'en', wakeText: 'Hi Miya', command: '' });
  assert.deepEqual(matchWakeWord('I Mia'), { lang: 'en', wakeText: 'Hi Miya', command: '' });
  assert.deepEqual(matchWakeWord('Hie me a turn on the living room light.'), {
    lang: 'en',
    wakeText: 'Hi Miya',
    command: 'turn on the living room light.',
  });
  assert.deepEqual(matchWakeWord('HeyMia.'), { lang: 'en', wakeText: 'Hey Miya', command: '' });
  assert.deepEqual(matchWakeWord('嗨，米娅'), { lang: 'en', wakeText: 'Hi Miya', command: '' });
  assert.equal(matchWakeWord('he came home'), null);
  assert.equal(matchWakeWord('打开客厅吊灯'), null);
  assert.equal(matchWakeWord('今天七点开灯'), null);
  assert.equal(matchWakeWord('hello world'), null);

  // 5. Dialog language detection for short replies ("Nothing", etc.)
  assert.equal(detectDialogLang('Nothing', 'zh'), 'en');
  assert.equal(detectDialogLang('how are you?', 'zh'), 'en');
  assert.equal(detectDialogLang('打开客厅灯', 'en'), 'zh');
  assert.equal(detectDialogLang('こんにちは', 'en'), 'ja');
  assert.equal(detectDialogLang('안녕하세요', 'en'), 'ko');
  assert.equal(detectDialogLang('Rien, merci !', 'en'), 'fr');
  assert.equal(detectDialogLang('...', 'en'), 'en');

  // 6. Regression: Settings preview selector (prefs.ttsVoice = 'ja') must NEVER hijack Chinese wake/reply TTS
  const spokenPayloads = [];
  const createPlayer = new Function(
    'document',
    'fetch',
    readText('tts.js') + '\nreturn createTtsPlayer;',
  )(
    {
      hidden: false,
      querySelector: (sel) => (sel === 'meta[name="qiguang-tts"]' ? {} : null),
    },
    async (_url, init) => {
      spokenPayloads.push(JSON.parse(init.body));
      return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) };
    },
  );
  const player = createPlayer(() => ({ tts: true, ttsVoice: 'ja', ttsSpeed: 1, ttsVolume: 0.85 }));
  player.speak('我在，请说。', { lang: 'zh' });
  assert.equal(spokenPayloads.length, 1);
  assert.equal(spokenPayloads[0].lang, 'zh');
  assert.equal(spokenPayloads[0].text, '我在，请说。');

  player.speak('好的，已经帮你打开客厅吊灯啦。', { lang: 'zh' });
  assert.equal(spokenPayloads.length, 2);
  assert.equal(spokenPayloads[1].lang, 'zh');

  player.speak('はい、リビングの照明をつけました。', { lang: 'ja' });
  assert.equal(spokenPayloads.length, 3);
  assert.equal(spokenPayloads[2].lang, 'ja');

  // 7. Full-duplex barge-in wake matching, stop phrases, mid-utterance wake, and echo suppression
  assert.equal(
    matchWakeWord('我是小栖，今天深圳天气晴朗。', { bargeIn: true, spokenText: '我是小栖，今天深圳天气晴朗。' }),
    null,
    'Assistant own spoken echo must not trigger barge-in',
  );
  assert.equal(
    matchWakeWord('今天深圳天气', { bargeIn: true, spokenText: '我是小栖，今天深圳天气晴朗，温度20度。' }),
    null,
    'Partial echo substring must be ignored during TTS playback',
  );
  assert.deepEqual(
    matchWakeWord('天气晴朗你好小栖，把客厅灯关了', { bargeIn: true, spokenText: '今天深圳天气晴朗' }),
    { lang: 'zh', wakeText: '你好，小栖', command: '把客厅灯关了', bargeIn: true },
  );
  // Regression: even when >72% of the clip is residual TTS echo, explicit wake word or stop phrase MUST still interrupt!
  assert.deepEqual(
    matchWakeWord('今天深圳天气非常晴朗适合出门散步你好小栖', {
      bargeIn: true,
      spokenText: '今天深圳天气非常晴朗适合出门散步温度二十度',
    }),
    { lang: 'zh', wakeText: '你好，小栖', command: '', bargeIn: true },
  );
  assert.deepEqual(
    matchWakeWord('今天深圳天气非常晴朗适合出门散步停一下', {
      bargeIn: true,
      spokenText: '今天深圳天气非常晴朗适合出门散步温度二十度',
    }),
    { lang: 'zh', wakeText: '停一下', command: '', bargeIn: true, interruptOnly: true },
  );
  assert.deepEqual(
    matchWakeWord('小栖，看看圣诞节是什么样', { bargeIn: true, spokenText: '今天深圳天气晴朗' }),
    { lang: 'zh', wakeText: '小栖', command: '看看圣诞节是什么样', bargeIn: true },
  );
  assert.deepEqual(
    matchWakeWord('小栖，停一下', { bargeIn: true, spokenText: '今天深圳天气晴朗' }),
    { lang: 'zh', wakeText: '停一下', command: '', bargeIn: true, interruptOnly: true },
  );
  assert.deepEqual(
    matchWakeWord('别说了', { bargeIn: true, spokenText: '今天深圳天气晴朗' }),
    { lang: 'zh', wakeText: '别说了', command: '', bargeIn: true, interruptOnly: true },
  );
  assert.deepEqual(
    matchWakeWord('停一下，打开客厅吊灯', { bargeIn: true, spokenText: '今天深圳天气晴朗' }),
    { lang: 'zh', wakeText: '停一下', command: '打开客厅吊灯', bargeIn: true, interruptOnly: false },
  );
  assert.deepEqual(
    matchWakeWord('Hi Miya, turn off the lights', { bargeIn: true, spokenText: 'The weather today is sunny.' }),
    { lang: 'en', wakeText: 'Hi Miya', command: 'turn off the lights', bargeIn: true },
  );
  assert.deepEqual(
    matchWakeWord('Stop', { bargeIn: true, spokenText: 'The weather today is sunny.' }),
    { lang: 'en', wakeText: 'Stop', command: '', bargeIn: true, interruptOnly: true },
  );
  assert.equal(matchWakeWord('别说了'), null, 'Stop phrase must NOT trigger when assistant is silent');
  assert.equal(matchWakeWord('小栖'), null, 'Bare short name must NOT trigger when assistant is silent');

  // 8. Full-duplex createWakeWordController: stays active while isSpeaking()===true, suppresses echo, fires barge-in
  const { createWakeWordController } = new Function(readText('wake.js') + '\nreturn { createWakeWordController };')();
  let mockProcessor = null;
  let mockSpeaking = true;
  let mockSpokenText = '今天深圳天气晴朗，非常适合出门散步。';
  const wakeHits = [];
  const fetchCalls = [];
  const nextResponses = ['今天深圳天气晴朗', '晴朗你好小栖，把客厅灯关了'];
  class MockAudioContext {
    sampleRate = 16000;
    state = 'running';
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() {
      mockProcessor = { connect() {}, disconnect() {}, onaudioprocess: null };
      return mockProcessor;
    }
    destination = {};
    async resume() {}
    async close() {}
  }
  const fakeBrowser = {
    AudioContext: MockAudioContext,
    AbortController,
    setTimeout,
    clearTimeout,
    document: { querySelector: (sel) => (sel === 'meta[name="qiguang-asr"]' ? {} : null) },
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } },
    fetch: async (url) => {
      fetchCalls.push(url);
      const text = nextResponses.shift() || '';
      return { ok: true, json: async () => ({ text }) };
    },
  };
  const wakeCtrl = createWakeWordController({
    browser: fakeBrowser,
    isPaused: () => false,
    isSpeaking: () => mockSpeaking,
    getSpokenText: () => mockSpokenText,
    onWake: (hit) => wakeHits.push(hit),
  });
  await wakeCtrl.enable();
  const feedToneAndPause = (amp) => {
    const voiced = new Float32Array(2048);
    for (let i = 0; i < voiced.length; i++) voiced[i] = amp * Math.sin(i * 0.15);
    const silence = new Float32Array(2048);
    // ~0.5s voiced + ~0.4s pause at 16kHz
    for (let k = 0; k < 4; k++) {
      mockProcessor.onaudioprocess({ inputBuffer: { getChannelData: () => voiced }, outputBuffer: { getChannelData: () => new Float32Array(2048) } });
    }
    for (let k = 0; k < 3; k++) {
      mockProcessor.onaudioprocess({ inputBuffer: { getChannelData: () => silence }, outputBuffer: { getChannelData: () => new Float32Array(2048) } });
    }
  };
  // First clip returns echo of TTS -> must be suppressed (0 wakeHits)
  feedToneAndPause(0.05);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(fetchCalls[0], '/voice/transcribe?wake=1&barge=1');
  assert.equal(wakeHits.length, 0, 'Echo during TTS must not fire onWake');

  // Second clip returns barge-in command -> must immediately trigger onWake with bargeIn:true
  feedToneAndPause(0.05);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(wakeHits.length, 1);
  assert.deepEqual(wakeHits[0], { lang: 'zh', wakeText: '你好，小栖', command: '把客厅灯关了', bargeIn: true });
  wakeCtrl.disable();

  // 9. HTMLAudioElement TTS playback + instant barge-in stop() -> immediate next speak() without deadlock
  const playedAudios = [];
  class MockHtmlAudio {
    constructor() {
      this.paused = false;
      this.volume = 1;
      playedAudios.push(this);
    }
    play() { return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute() {}
    load() {}
  }
  const fakeWav = new ArrayBuffer(44 + 640);
  const createHtmlTts = new Function(
    'document',
    'fetch',
    'Audio',
    'URL',
    'window',
    readText('tts.js') + '\nreturn createTtsPlayer;',
  )(
    { hidden: false, querySelector: (sel) => (sel === 'meta[name="qiguang-tts"]' ? {} : null) },
    async () => ({ ok: true, arrayBuffer: async () => fakeWav }),
    MockHtmlAudio,
    { createObjectURL: () => 'blob:mock-wav', revokeObjectURL() {} },
    {},
  );
  const htmlPlayer = createHtmlTts(() => ({ tts: true, ttsVoice: 'zh', ttsSpeed: 1, ttsVolume: 0.85 }));
  htmlPlayer.speak('第一段很长的语音内容。', { lang: 'zh' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(playedAudios.length, 1);
  assert.equal(htmlPlayer.speaking, true);
  // Barge-in interrupts mid-playback and immediately speaks a new reply
  htmlPlayer.stop();
  assert.equal(playedAudios[0].paused, true);
  assert.equal(htmlPlayer.speaking, false);
  htmlPlayer.speak('第二段新的回复。', { lang: 'zh' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(playedAudios.length, 2, 'Second speak() after barge-in stop() must start immediately');
  assert.equal(htmlPlayer.speaking, true);
  playedAudios[1].onended();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(htmlPlayer.speaking, false);

  console.log('PASS 5-language TTS clause splitting, streamed reply extraction, wake-word matching, full-duplex barge-in, and TTS gateway route');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
