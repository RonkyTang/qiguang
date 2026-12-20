// Called after optics. The one shared instance is wired up by orbit and app.
function createResidentUI() {
  const storageKey = 'qiguang.resident.v1';
  const values = {
    mode: 'actor',
    speed: 1,
    auto: true,
    pace: 'normal',
    magic: true,
    follow: 'manual',
    hints: true,
    sound: true,
    volume: 0.28,
    wakeWord: true,
    tts: true,
    ttsVoice: 'zh',
    ttsSpeed: 1,
    ttsVolume: 0.85,
  };
  const choices = {
    mode: { actor: '人物执行', instant: '立即执行' },
    pace: { slow: '慢悠悠', normal: '正常', fast: '快节奏' },
    follow: { manual: '手动' },
    ttsVoice: {
      zh: '中文 · 小栖 (Matcha)',
      en: 'English · Miya (Amy)',
      ja: '日本語 · Miya (Miko)',
      ko: '한국어 · Miya (KSS)',
      fr: 'Français · Miya (Siwis)',
    },
  };
  const activities = {
    drink: '喝水',
    sleep: '主卧睡觉',
    sofa: '沙发打盹',
    tv: '看电视',
    clean: '打扫',
    play: '陪灿灿玩',
    computer: '用电脑',
    eat: '吃饭',
    laundry: '洗衣服',
    groom: '整理仪容',
  };
  function valid(key, value) {
    if (!Object.hasOwn(values, key) || typeof value !== typeof values[key]) return false;
    if (key === 'speed') return value >= 0.5 && value <= 3;
    if (key === 'volume' || key === 'ttsVolume') return value >= 0 && value <= 1;
    if (key === 'ttsSpeed') return value >= 0.7 && value <= 1.4;
    return !choices[key] || Object.hasOwn(choices[key], value);
  }
  const legacyLoad = () => { try { return JSON.parse(localStorage.getItem(storageKey)); } catch { return null; } };
  let ready = false;
  const applySaved = (saved) => {
    let changed = false;
    for (const key in values) {
      if (valid(key, saved?.[key]) && values[key] !== saved[key]) {
        values[key] = saved[key];
        changed = true;
      }
    }
    if (saved && saved.follow !== values.follow && typeof qiguangConfig === 'undefined') {
      try { localStorage.setItem(storageKey, JSON.stringify({ ...saved, follow: values.follow })); } catch {}
    }
    if (ready && changed) {
      syncSettings();
      syncEffects();
      syncVolume();
      ui.onChange?.();
    }
  };
  if (typeof qiguangConfig !== 'undefined') qiguangConfig.load('resident', {}).then(applySaved);
  else applySaved(legacyLoad());

  const prefs = new Proxy(values, {
    set(target, key, value) {
      const oldValue = target[key];
      if (oldValue === value || !valid(key, value)) return true;
      target[key] = value;
      if (typeof qiguangConfig !== 'undefined') qiguangConfig.save('resident', { ...values }).catch(() => {});
      else { try { localStorage.setItem(storageKey, JSON.stringify(values)); } catch {} }
      syncSettings(key);
      ui.onChange?.(key, oldValue);
      return true;
    },
  });
  const ui = { prefs, update, project, sound, setFocused, onChange: null, onFocus: null, onPreviewVoice: null };
  const gear = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true">
    <path d="M9.9 2h4.2l.65 2.6 1.85 1.07 2.6-.75 2.1 3.65-1.9 1.92v3.02l1.9 1.92-2.1 3.65-2.6-.75-1.85 1.07-.65 2.6H9.9l-.65-2.6-1.85-1.07-2.6.75-2.1-3.65 1.9-1.92v-3.02L2.7 8.57l2.1-3.65 2.6.75L9.25 4.6Z"/><circle cx="12" cy="12" r="3.45"/></svg>`;
  $('.top .actions').insertAdjacentHTML(
    'beforeend',
    `<button type="button" class="iconbtn" id="residentSettings" title="设置" aria-label="设置" aria-haspopup="dialog" aria-controls="residentDialog">${gear}</button>`,
  );

  const avatar = `<img class="residentPortrait" width="36" height="36" alt="" src="data:image/webp;base64,__RESIDENT__">`;
  const scene = $('#scene');
  scene.insertAdjacentHTML(
    'beforeend',
    `
    <button id="residentFind" type="button" class="threeOnly" aria-pressed="false" aria-describedby="residentRoom residentStatus residentQueue">
      ${avatar}<span class="residentInfo"><span>我<small id="residentRoom"></small><em id="residentQueue" hidden></em></span>
      <small id="residentStatus" aria-live="polite"></small></span>
      <span class="residentLocate">${icon('LocateFixed')}<span>找我</span></span>
    </button>
    <div id="residentProjection" class="threeOnly" hidden aria-hidden="true">
      <span id="residentBubble" hidden></span><span id="residentGold" hidden></span>
    </div>`,
  );
  const find = $('#residentFind'),
    roomLabel = $('#residentRoom'),
    statusLabel = $('#residentStatus'),
    queueLabel = $('#residentQueue'),
    projection = $('#residentProjection'),
    thought = $('#residentBubble'),
    gold = $('#residentGold');
  find.onclick = () => ui.onFocus?.();
  let manual = false,
    tracking;
  function setFocused(on) {
    manual = !!on;
    find.setAttribute('aria-pressed', String(manual));
    showTracking(manual);
  }
  function showTracking(on) {
    if (tracking === on) return;
    tracking = on;
    find.title = on ? '退出跟拍' : '找我';
    find.setAttribute('aria-label', find.title);
    find.querySelector('.residentLocate span').textContent = on ? '返回' : '找我';
  }
  setFocused(false);

  const capitalize = (key) => key[0].toUpperCase() + key.slice(1);
  const id = (key) => 'resident' + capitalize(key);
  const segment = (key, title) =>
    `<div class="residentOptions" role="radiogroup" aria-label="${title}">${Object.entries(
      choices[key],
    )
      .map(
        ([v, text]) =>
          `<label><input type="radio" id="${id(v)}" name="${id(key)}" data-pref="${key}" value="${v}"><span>${text}</span></label>`,
      )
      .join('')}</div>`;
  const toggle = (key, text, detail = '') =>
    `<label class="residentRow"><span>${text}${detail ? `<small>${detail}</small>` : ''}</span><input type="checkbox" role="switch" id="${id(key)}" data-pref="${key}"></label>`;
  const slider = (key, text, min, max, step) =>
    `<label class="residentRow residentRange">${text}<input type="range" aria-label="${text}" id="${id(key)}" data-pref="${key}" min="${min}" max="${max}" step="${step}"><span id="${id(key)}Value"></span></label>`;
  document.body.insertAdjacentHTML(
    'beforeend',
    `
    <dialog id="residentDialog" aria-labelledby="residentTitle">
      <div class="dtop"><h2 id="residentTitle">住宅设置</h2><button type="button" class="iconbtn" id="residentClose" aria-label="关闭设置" autofocus>${icon('X')}</button></div>
      <nav class="residentTabs" aria-label="设置分类" role="tablist">
        <button type="button" role="tab" id="residentGeneralTab" aria-selected="true" aria-controls="residentGeneralPage">常规设置</button>
        <button type="button" role="tab" id="residentModelTab" aria-selected="false" aria-controls="residentModelPage">大模型配置</button>
      </nav>
      <div class="dbody">
        <div id="residentGeneralPage" role="tabpanel" aria-labelledby="residentGeneralTab">
        <p class="residentFallback">当前为静态预览，指令会立即执行。启用 3D 后可设置人物和跟拍。</p>
        <div class="residentControls">
          <section><h3>${icon('MousePointerClick')}执行方式</h3>${segment('mode', '执行方式')}
            <p id="residentModeNote"></p>
            ${toggle('magic', '全屋彩蛋', '开关全屋灯光或窗帘时，我和灿灿一起完成。')}
          </section>
          <section><h3>${icon('House')}我的日常</h3>
            ${slider('speed', '行走速度', 0.5, 3, 0.1)}
            ${toggle('auto', '自主生活')}
            <div class="residentRow">生活节奏${segment('pace', '生活节奏')}</div>
          </section>
          <section><h3>${icon('Focus')}镜头与提示</h3>
            <p class="residentCameraNote">设备任务和全屋彩蛋不会改变当前镜头。点“找我”可手动跟拍；需要窗帘近景时请用镜头按钮切换。</p>
            ${toggle('hints', '对话气泡', '显示敲门、回应和呼唤灿灿时的对话。')}
          </section>
          <section><h3>${icon('Volume2')}小栖 / Miya 语音交互</h3>
            ${toggle('wakeWord', '语音唤醒', '免手势唤醒：中文说“你好 小栖”或“嗨 小栖”，其他语言说“Hi Miya”（纯本机离线监听）。')}
            ${toggle('tts', '回复语音播报', '本地五语高速神经语音（中 / 英 / 日 / 韩 / 法），按回复语种自动切换并流式播报。')}
            <div class="residentRow residentVoiceRow"><span>试听语种</span><div class="ttsVoicePick"><select id="residentTtsVoice" data-pref="ttsVoice" aria-label="试听语种">${Object.entries(choices.ttsVoice).map(([v, label]) => `<option value="${v}">${label}</option>`).join('')}</select><button type="button" id="ttsPreview">${icon('Play')}试听</button></div></div>
            ${slider('ttsSpeed', '播报语速', 0.8, 1.3, 0.05)}
            ${slider('ttsVolume', '播报音量', 0, 1, 0.01)}
          </section>
          <section>${toggle('sound', '动作音效')}${slider('volume', '音量', 0, 1, 0.01)}</section>
          <details id="residentDaily"><summary>${icon('Sparkles')}看看我的日常${icon('ChevronDown')}</summary>
            <div>${Object.entries(activities)
              .map(
                ([key, label]) => `<button type="button" data-activity="${key}">${label}</button>`,
              )
              .join('')}</div>
            <p id="residentNotice" role="status"></p>
          </details>
        </div>
        </div>
        <section id="residentModelPage" role="tabpanel" aria-labelledby="residentModelTab" hidden>
          <h3>${icon('Sparkles')}OpenAI 兼容 / DeepSeek 模型</h3>
          <p>支持 DeepSeek 与 OpenAI Chat Completions 兼容接口，默认自动关闭思考模式。配置保存在本机 SQLite 数据库中，由本地服务代发请求（无需配置浏览器 CORS）。</p>
          <label class="modelField">Base URL<input id="modelBaseURL" type="url" autocomplete="url" placeholder="https://api.deepseek.com 或 http://localhost:11434/v1" spellcheck="false"></label>
          <label class="modelField">API Key<input id="modelApiKey" type="password" autocomplete="new-password" placeholder="本地服务无需密钥时可留空"></label>
          <label class="modelField">模型名称<input id="modelName" autocomplete="off" placeholder="例如 deepseek-chat / deepseek-flash / gpt-4.1-mini"></label>
          <div class="modelActions"><button type="button" id="modelSave">保存配置</button><button type="button" id="modelTest">测试连接</button><button type="button" id="modelClearKey" hidden>清空密钥</button></div>
          <p id="modelNotice" role="status" aria-live="polite"></p>
        </section>
      </div>
    </dialog>`,
  );
  const dialog = $('#residentDialog'),
    settings = $('#residentSettings'),
    daily = $('#residentDaily'),
    notice = $('#residentNotice'),
    controls = dialog.querySelectorAll('[data-pref]');
  const generalPage = $('#residentGeneralPage'), modelPage = $('#residentModelPage');
  const generalTab = $('#residentGeneralTab'), modelTab = $('#residentModelTab');
  const clearKeyBtn = $('#modelClearKey');
  let keyCleared = false;
  function paintModelForm(saved) {
    $('#modelBaseURL').value = saved.baseURL || '';
    $('#modelApiKey').value = '';
    $('#modelApiKey').placeholder = saved.hasApiKey ? '已保存密钥（留空保持不变）' : '本地服务无需密钥时可留空';
    $('#modelName').value = saved.model || '';
    clearKeyBtn.hidden = !saved.hasApiKey;
    keyCleared = false;
  }
  async function showSettingsPage(model = false) {
    generalPage.hidden = model;
    modelPage.hidden = !model;
    generalTab.setAttribute('aria-selected', String(!model));
    modelTab.setAttribute('aria-selected', String(model));
    if (model) {
      await modelCommand.ready();
      paintModelForm(modelCommand.settings());
    }
  }
  generalTab.onclick = () => showSettingsPage(false);
  modelTab.onclick = () => showSettingsPage(true);
  $('#modelApiKey').oninput = () => {
    if ($('#modelApiKey').value) keyCleared = false;
  };
  clearKeyBtn.onclick = () => {
    $('#modelApiKey').value = '';
    $('#modelApiKey').placeholder = '将在保存后清空密钥';
    clearKeyBtn.hidden = true;
    keyCleared = true;
  };
  function readModelForm() {
    const saved = modelCommand.settings();
    const typedKey = $('#modelApiKey').value.trim();
    return {
      baseURL: $('#modelBaseURL').value.trim(),
      model: $('#modelName').value.trim(),
      apiKey: typedKey,
      keepApiKey: !typedKey && !keyCleared && !!saved.hasApiKey,
      clearApiKey: keyCleared && !typedKey,
    };
  }
  $('#modelSave').onclick = async () => {
    const config = readModelForm();
    if (!config.baseURL || !config.model) { $('#modelNotice').textContent = '请填写 Base URL 和模型名称。'; return; }
    try {
      modelCommand.endpointFor(config.baseURL);
      const saved = await modelCommand.save(config);
      paintModelForm(saved);
      $('#modelNotice').textContent = '配置已保存到 SQLite。';
    } catch (error) {
      $('#modelNotice').textContent = error.message || '配置无法保存。';
    }
  };
  $('#modelTest').onclick = async () => {
    const config = readModelForm();
    if (!config.baseURL || !config.model) { $('#modelNotice').textContent = '请填写 Base URL 和模型名称。'; return; }
    const label = $('#modelTest'); label.disabled = true; $('#modelNotice').textContent = '正在测试连接…';
    try {
      modelCommand.endpointFor(config.baseURL);
      const result = await modelCommand.test(config);
      $('#modelNotice').textContent = `连接成功 · ${result.slice(0, 80)}`;
    } catch (error) {
      $('#modelNotice').textContent = error.message;
    } finally {
      label.disabled = false;
    }
  };
  $('#ttsPreview').onclick = () => ui.onPreviewVoice?.(prefs.ttsVoice, prefs.ttsSpeed);
  settings.onclick = () => {
    showSettingsPage(false);
    $('#modelNotice').textContent = '';
    notice.textContent = '';
    daily.open = false;
    dialog.classList.remove('residentClosing');
    closing = false;
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  let closing = false;
  function closeDrawer() {
    if (!dialog.open || closing) return;
    closing = true;
    dialog.classList.add('residentClosing');
    const finish = () => { if (!dialog.open) return; dialog.close(); dialog.classList.remove('residentClosing'); closing = false; };
    const timer = setTimeout(finish, 340);
    dialog.addEventListener('transitionend', (event) => { if (event.target === dialog && event.propertyName === 'transform') { clearTimeout(timer); finish(); } }, { once: true });
  }
  $('#residentClose').onclick = closeDrawer;
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeDrawer(); });
  // Keep Escape local even when the house or cat has a capture-phase handler.
  window.addEventListener(
    'keydown',
    (event) => {
      if (dialog.open && event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        closeDrawer();
      }
    },
    true,
  );
  dialog.onclick = (e) => {
    if (e.target === dialog) {
      const b = dialog.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
        closeDrawer();
      return;
    }
    const button = e.target.closest('[data-activity]');
    if (!button) return;
    if (camera?.resident?.activity(button.dataset.activity)) {
      dialog.close();
      camera.resident.watch();
    } else {
      notice.textContent = prefs.auto
        ? '正在处理任务，请稍后再试。'
        : '请先开启「自主生活」，再选择日常。';
      notice.scrollIntoView({ block: 'nearest' });
    }
  };
  daily.ontoggle = () => {
    if (daily.open) daily.scrollIntoView({ block: 'nearest' });
    else notice.textContent = '';
  };
  dialog.oninput = ({ target }) => {
    const key = target.dataset.pref;
    if (!key) return;
    prefs[key] =
      target.type === 'checkbox'
        ? target.checked
        : target.type === 'range'
          ? target.valueAsNumber
          : target.value;
  };
  function syncSettings(changed) {
    for (const input of controls) {
      const key = input.dataset.pref;
      const disabled =
        (key === 'volume' && !prefs.sound) ||
        ((key === 'ttsVoice' || key === 'ttsSpeed' || key === 'ttsVolume') && !prefs.tts) ||
        (key === 'pace' && !prefs.auto) ||
        (key === 'magic' && prefs.mode === 'instant');
      if (input.disabled !== disabled) input.disabled = disabled;
      if (changed && changed !== key) continue;
      const value = prefs[key];
      if (input.type === 'checkbox') input.checked = value;
      else if (input.type === 'radio') input.checked = input.value === value;
      else if (input.tagName === 'SELECT') input.value = value;
      else {
        input.value = value;
        const label = key === 'speed' || key === 'ttsSpeed' ? `${value}×` : `${Math.round(value * 100)}%`;
        input.nextElementSibling.textContent = label;
        input.setAttribute('aria-valuetext', label);
      }
    }
    if (!changed || changed === 'mode') {
      $('#residentModeNote').textContent =
        prefs.mode === 'actor'
          ? '我会走到开关或窗边，亲手操作灯光和窗帘。'
          : '灯光和窗帘立即响应，不用等我走过去。';
    }
    notice.textContent = '';
    if (changed === 'hints' || changed === 'magic') syncEffects();
    if (changed === 'sound' || changed === 'volume') syncVolume();
  }

  // Only projection moves every frame. Keep the text nodes and particles stable.
  let lastRoom,
    lastStatus,
    lastQueue,
    lastBusy,
    bubble = '',
    effect = '',
    px,
    py,
    shown = false;
  function update({ room, status, queue = 0, busy = false, bubble: text = '', effect: fx = '' }) {
    if (lastRoom !== room) roomLabel.textContent = lastRoom = room;
    if (lastStatus !== status) statusLabel.textContent = lastStatus = status;
    if (lastQueue !== queue) {
      lastQueue = queue;
      queueLabel.hidden = !queue;
      queueLabel.textContent = queue ? `队列 ${queue}` : '';
    }
    if (lastBusy !== busy) {
      lastBusy = busy;
      find.classList.toggle('residentBusy', busy);
    }
    if (bubble === text && effect === fx) return;
    bubble = text;
    effect = fx;
    syncEffects();
  }
  function syncEffects() {
    thought.hidden = !prefs.hints || !bubble;
    thought.textContent = bubble;
    thought.classList.toggle('residentReply', /^妈妈[：:]/.test(bubble));
    gold.hidden = !prefs.magic || !effect;
    gold.dataset.effect = effect;
    project(px, py, shown);
  }
  for (let i = 0; i < 14; i++) {
    const spark = document.createElement('i');
    const a = (2 * Math.PI * i) / 14,
      r = 38 + ((i * 17) % 41);
    spark.style.cssText = `--dx:${Math.round(r * Math.cos(a))}px;--dy:${Math.round(r * Math.sin(a))}px;animation-delay:${(i % 4) * 36}ms`;
    gold.append(spark);
  }
  function project(x, y, visible) {
    // Tracking is entered explicitly through the resident controls.
    showTracking(manual || scene.classList.contains('withResident'));
    shown = visible && Number.isFinite(x) && Number.isFinite(y);
    const hide = !shown || (thought.hidden && gold.hidden);
    if (projection.hidden === hide && px === x && py === y) return;
    px = x;
    py = y;
    if (projection.hidden !== hide) projection.hidden = hide;
    if (hide) return;
    projection.classList.toggle('residentNearTop', y < 150);
    projection.style.setProperty('--rx', `${x}px`);
    projection.style.setProperty('--ry', `${y}px`);
  }

  // Use the unlocked context from optics, but never its music gain or clock.
  let output, noise;
  function syncVolume() {
    if (output)
      output.gain.setTargetAtTime(
        prefs.sound && !document.hidden ? prefs.volume : 0,
        ac.currentTime,
        0.008,
      );
  }
  document.addEventListener('visibilitychange', syncVolume);
  function enableAudio() {
    if (
      prefs.sound &&
      prefs.volume &&
      document.body.classList.contains('three') &&
      (!ac || ac.state === 'suspended')
    )
      unlock();
  }
  document.addEventListener('click', enableAudio, true);
  document.addEventListener('keydown', enableAudio, true);
  dialog.addEventListener('input', enableAudio);
  function sound(name) {
    if (!prefs.sound || !prefs.volume || document.hidden || !ac || ac.state !== 'running') return;
    if (!output) {
      output = ac.createGain();
      output.gain.value = prefs.volume;
      output.connect(ac.destination);
    }
    const now = ac.currentTime;
    function tone(start, end, length, level, delay = 0) {
      const t = now + delay,
        source = ac.createOscillator(),
        gain = ac.createGain();
      source.frequency.setValueAtTime(start, t);
      source.frequency.exponentialRampToValueAtTime(end, t + length);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      source.connect(gain).connect(output);
      source.start(t);
      source.stop(t + length);
    }
    switch (name) {
      case 'knock':
        tone(255, 151, 0.17, 0.55);
        tone(540, 405, 0.094, 0.24);
        break;
      case 'press':
        tone(1050, 540, 0.036, 0.22);
        tone(650, 370, 0.05, 0.16, 0.033);
        break;
      case 'step':
        tone(145, 59, 0.14, 0.13);
        break;
      case 'paw':
        tone(510, 910, 0.12, 0.17);
        break;
      case 'call':
        tone(480, 710, 0.32, 0.21);
        tone(730, 650, 0.32, 0.2, 0.135);
        break;
      case 'wake':
        tone(587, 622, 0.16, 0.19);
        tone(880, 932, 0.24, 0.21, 0.095);
        break;
      case 'magic':
        [660, 880, 1109, 1320].forEach((n, i) => tone(n, n, 0.59, 0.18, i * 0.076));
        break;
      case 'pull': {
        if (!noise) {
          noise = ac.createBuffer(1, Math.round(ac.sampleRate * 0.48), ac.sampleRate);
          const data = noise.getChannelData(0);
          let v = 0;
          for (let i = 0; i < data.length; i++) {
            v = 0.87 * v + 0.13 * (Math.random() * 2 - 1);
            data[i] = v * 0.32 * Math.sin((Math.PI * i) / data.length);
          }
        }
        const source = ac.createBufferSource();
        source.buffer = noise;
        source.connect(output);
        source.start();
        break;
      }
    }
  }
  ready = true;
  syncSettings();
  return ui;
}
