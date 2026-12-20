// One gesture, one recognition instance. Only a confirmed result may become a command.
function createSpeechController({
  onState = () => {},
  onInterim = () => {},
  onFinal = () => {},
  onError = () => {},
} = {}) {
  const browser = typeof window === 'undefined' ? globalThis : window;
  const asrMode = !!browser.document?.querySelector?.('meta[name="qiguang-asr"]');
  const Local = asrMode ? createAsrRecognition(browser) :
    typeof createLocalRecognition === 'function' ? createLocalRecognition(browser) : null;
  // Never fall back to an online browser service on the private Docker version.
  const Recognition = asrMode ? Local : Local || browser.SpeechRecognition || browser.webkitSpeechRecognition;
  const supported = typeof Recognition === 'function';
  const lang = 'zh-CN';
  const silence = '没有听到说话声，请靠近麦克风再试一次。';
  const retry = '没能确认识别结果，请再说一次。';
  const permission = '未获得麦克风权限，请在浏览器设置中允许使用麦克风后重试。';
  const microphone = '无法使用麦克风，请检查设备连接或是否被其他应用占用。';
  const network = '浏览器在线语音服务无法连接。这与麦克风授权无关，请打开带本机中文识别的新版文件。';
  const language = '当前语音服务不支持普通话，请重试或改用文字输入。';
  const errors = {
    'no-speech': silence,
    'not-allowed': permission,
    NotAllowedError: permission,
    SecurityError: permission,
    'service-not-allowed': '浏览器未允许使用语音识别服务，请检查权限或改用文字输入。',
    'audio-capture': microphone,
    NotFoundError: microphone,
    NotReadableError: microphone,
    'voice-model': '本机中文语音模型加载失败，请点击右上角“…”后重新启动住宅页面。',
    'voice-engine': '本机语音识别未能完成，请再试一次或使用键盘。',
    'voice-busy': '本机语音识别正忙，请稍后再试。',
    network,
    NetworkError: network,
    'language-not-supported': language,
    'language-unavailable': language,
    NotSupportedError: language,
    InvalidStateError: '语音识别暂时忙，请稍后重试。',
    aborted: '语音识别已中断，请重试。',
  };
  let state = 'idle', active = null, localReady = false;

  // Never await this on a click, install a pack, or start/restart from the probe.
  async function probeLocal() {
    try {
      if (supported && typeof Recognition.available === 'function') {
        const status = await Recognition.available({ langs: [lang], processLocally: true });
        localReady = status === 'available';
      }
    } catch {
      // A blocked or experimental probe need not prevent browser-managed recognition.
    }
  }
  probeLocal();

  function change(next) {
    if (state === next) return;
    state = next;
    onState(next);
  }

  function finish(s, { ended = false, text, error } = {}) {
    if (active !== s) return;
    // Invalidate before abort(): a browser can dispatch error/end synchronously.
    active = null;
    clearTimeout(s.timer);
    clearTimeout(s.limit);
    if (!ended) {
      try {
        s.recognition.abort();
      } catch {
        // Already disconnected or start() failed.
      }
    }
    try {
      if (text) onFinal(text);
      else if (error) onError(error);
    } finally {
      change('idle');
    }
  }

  function complete(s, ended = false) {
    if (s.confirmed) finish(s, { ended, text: s.confirmed });
    else finish(s, { ended, error: s.heard ? retry : silence });
  }

  function watch(s, ms, expired) {
    clearTimeout(s.timer);
    s.timer = setTimeout(() => {
      if (active === s) expired();
    }, ms);
  }

  function processing(s) {
    if (state === 'processing') return;
    clearTimeout(s.limit);
    // Repeated speechend, results or clicks must not extend this deadline.
    watch(s, Recognition.finalTimeout || 3000, () => complete(s));
    change('processing');
  }

  function stop(s) {
    if (state === 'processing') return;
    processing(s);
    if (active !== s) return;
    try {
      s.recognition.stop();
    } catch {
      finish(s, { error: retry });
    }
  }

  function result(s, results) {
    // results is a snapshot, not a delta. Never append a replayed final twice.
    let confirmed = '', draft = '';
    for (let i = 0; i < results.length; i++) {
      const item = results[i];
      const text = item?.[0]?.transcript || '';
      if (item?.isFinal === true) confirmed += text;
      else draft += text;
    }
    confirmed = confirmed.trim();
    draft = draft.trim();
    if (confirmed) {
      s.confirmed = confirmed;
      processing(s);
    } else if (draft !== s.draft && !s.confirmed) {
      s.draft = draft;
      if (draft) {
        s.heard = true;
        if (state !== 'processing') {
          watch(s, 6000, () => finish(s, { error: retry }));
          change('listening');
        }
      }
      if (active === s) onInterim(draft);
    }
  }

  function start() {
    if (!supported) {
      onError('当前浏览器不支持语音识别，请改用文字输入。');
      return;
    }
    const s = { confirmed: '', draft: '', heard: false };
    active = s;
    // A new instance and identity check also isolate callbacks already queued by the browser.
    const current = (fn) => (event) => {
      if (active === s) fn(event);
    };
    function fail(code) {
      if (s.local && ['language-not-supported', 'language-unavailable', 'service-not-allowed', 'NotSupportedError'].includes(code)) {
        localReady = false; // Stale local capability: allow browser fallback on the next gesture.
      }
      finish(s, { error: errors[code] || '语音识别暂时不可用，请重试或改用文字输入。' });
    }
    try {
      const r = (s.recognition = new Recognition());
      r.lang = lang;
      r.continuous = false;
      r.interimResults = true;
      r.maxAlternatives = 1;
      if (localReady && 'processLocally' in r) {
        try {
          r.processLocally = true;
          s.local = true;
        } catch {
          localReady = false;
        }
      }
      r.onstart = current(() => {
        if (state !== 'starting') return;
        if (Local) s.limit = setTimeout(current(() => stop(s)), 30000);
        watch(s, 8000, () => finish(s, { error: silence }));
        change('listening');
      });
      r.onspeechstart = current(() => {
        if (state === 'processing' || s.heard) return;
        s.heard = true;
        if (asrMode) clearTimeout(s.timer); // A separate recording limit and end-of-speech detector are active.
        else if (!Local) watch(s, 8000, () => finish(s, { error: retry }));
        change('listening');
      });
      r.onresult = current((event) => result(s, event.results));
      r.onspeechend = r.onaudioend = current(() => processing(s));
      r.onnomatch = current(() => finish(s, { error: retry }));
      r.onerror = current((event) => fail(event.error));
      r.onend = current(() => complete(s, true));

      watch(s, Local ? 120000 : 15000, () => finish(s, { error: Local ? '本机语音准备超时，请重新打开页面再试。' : '语音识别启动超时，请检查麦克风权限后重试。' }));
      // Even continuously changing interim hypotheses cannot keep the mic open forever.
      if (!Local) s.limit = setTimeout(current(() => stop(s)), 30000);
      change('starting');
      if (active === s && state === 'starting') r.start();
    } catch (error) {
      if (active === s) fail(error?.name);
    }
  }

  return {
    start() {
      if (state === 'idle') start();
    },
    toggle() {
      if (active) stop(active);
      else if (state === 'idle') start();
    },
    abort() {
      if (active) finish(active);
    },
    get state() {
      return state;
    },
    get supported() {
      return supported;
    },
  };
}
