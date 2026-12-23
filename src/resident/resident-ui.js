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
    fullDuplex: true,
    tts: true,
    ttsVoice: 'zh',
    ttsSpeed: 1,
    ttsVolume: 0.85,
    country: 'CN',
    festivalDecor: true,
    festivalPreview: 'auto',
  };
  const choices = {
    mode: { actor: '人物执行', instant: '立即执行' },
    pace: { slow: '慢悠悠', normal: '正常', fast: '快节奏' },
    follow: { manual: '手动' },
    country: typeof FESTIVAL_COUNTRIES !== 'undefined'
      ? Object.fromEntries(Object.entries(FESTIVAL_COUNTRIES).map(([k, v]) => [k, v.label]))
      : { CN: '中国' },
    festivalPreview: typeof FESTIVAL_PREVIEW_OPTIONS !== 'undefined'
      ? FESTIVAL_PREVIEW_OPTIONS
      : { auto: '自动感应今天' },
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
    sleep: '上床休息',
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
  const ui = { prefs, update, project, sound, setFocused, setRosterHud: null, openSettings: null, onChange: null, onFocus: null, onPreviewVoice: null };
  const gear = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true">
    <path d="M9.9 2h4.2l.65 2.6 1.85 1.07 2.6-.75 2.1 3.65-1.9 1.92v3.02l1.9 1.92-2.1 3.65-2.6-.75-1.85 1.07-.65 2.6H9.9l-.65-2.6-1.85-1.07-2.6.75-2.1-3.65 1.9-1.92v-3.02L2.7 8.57l2.1-3.65 2.6.75L9.25 4.6Z"/><circle cx="12" cy="12" r="3.45"/></svg>`;
  $('.top .actions').insertAdjacentHTML(
    'beforeend',
    `<button type="button" class="iconbtn" id="residentSettings" title="设置" aria-label="设置" aria-haspopup="dialog" aria-controls="residentDialog">${gear}</button>`,
  );

  const scene = $('#scene');
  scene.insertAdjacentHTML(
    'beforeend',
    `<div id="residentProjection" class="threeOnly" hidden aria-hidden="true">
      <span id="residentBubble" hidden></span><span id="residentGold" hidden></span>
    </div>`,
  );
  const projection = $('#residentProjection'),
    thought = $('#residentBubble'),
    gold = $('#residentGold');
  let manual = false;
  function setFocused(on) {
    manual = !!on;
  }
  ui.setRosterHud = ({ activePetName: nextPetName = '', petCount = 1 } = {}) => {
    const playBtn = dialog.querySelector('[data-activity="play"]');
    if (playBtn) playBtn.textContent = petCount ? `陪${nextPetName || '宠物'}玩` : '陪宠物玩';
    syncSettings('mode');
  };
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
        <button type="button" role="tab" id="residentPeopleTab" aria-selected="false" aria-controls="residentPeoplePage">人物管理</button>
        <button type="button" role="tab" id="residentPetsTab" aria-selected="false" aria-controls="residentPetsPage">宠物管理</button>
        <button type="button" role="tab" id="residentVoiceTab" aria-selected="false" aria-controls="residentVoicePage">语音设置</button>
        <button type="button" role="tab" id="residentModelTab" aria-selected="false" aria-controls="residentModelPage">大模型配置</button>
        <button type="button" role="tab" id="residentAuthTab" aria-selected="false" aria-controls="residentAuthPage">第三方授权</button>
      </nav>
      <div class="dbody">
        <div id="residentGeneralPage" role="tabpanel" aria-labelledby="residentGeneralTab">
        <p class="residentFallback">当前为静态预览，指令会立即执行。启用 3D 后可设置人物和跟拍。</p>
        <div class="residentControls">
          <section><h3>${icon('MousePointerClick')}执行方式</h3>${segment('mode', '执行方式')}
            <p id="residentModeNote"></p>
            ${toggle('magic', '全屋彩蛋', '开关全屋灯光或窗帘时，主执行人物和宠物一起完成。')}
          </section>
          <section><h3>${icon('House')}日常与节奏</h3>
            ${slider('speed', '行走速度', 0.5, 3, 0.1)}
            ${toggle('auto', '自主生活')}
            <div class="residentRow">生活节奏${segment('pace', '生活节奏')}</div>
          </section>
          <section><h3>${icon('Focus')}镜头与提示</h3>
            <p class="residentCameraNote">设备任务和全屋彩蛋不会改变当前镜头。点击左上角任意人物卡片即可手动跟拍；需要窗帘近景时请用镜头按钮切换。</p>
            ${toggle('hints', '对话气泡', '显示敲门、回应和呼唤宠物时的对话。')}
          </section>
          <section id="festivalSettingsSection"><h3>${icon('Sparkles')}国家与节日感应</h3>
            <div class="residentRow residentVoiceRow"><span>所在国家 / 地区</span><div class="ttsVoicePick"><select id="residentCountry" data-pref="country" aria-label="所在国家或地区">${Object.entries(choices.country).map(([v, label]) => `<option value="${v}">${label}</option>`).join('')}</select></div></div>
            ${toggle('festivalDecor', '节日氛围与 3D 装饰', '节日或节气当天在左上角显示温馨提示，并自动布置符合当地文化的全屋 3D 装饰与灯光氛围。')}
            <div class="residentRow residentVoiceRow"><span>氛围预览</span><div class="ttsVoicePick"><select id="residentFestivalPreview" data-pref="festivalPreview" aria-label="节日氛围预览">${Object.entries(choices.festivalPreview).map(([v, label]) => `<option value="${v}">${label}</option>`).join('')}</select></div></div>
          </section>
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
        <section id="residentPeoplePage" class="rosterTabPage" role="tabpanel" aria-labelledby="residentPeopleTab" hidden>
          <div class="rosterSection">
            <div class="rosterHead"><h3>${icon('UserRound')}房间人物 <small id="rosterResCount">1 / 4</small></h3><button type="button" id="rosterAddRes" class="rosterAddBtn">+ 新增人物</button></div>
            <div id="rosterResForm" class="rosterEditor" hidden></div>
            <div id="rosterResList" class="rosterList"></div>
          </div>
          <div class="rosterFooter"><button type="button" id="rosterResetRes" class="rosterGhostBtn">${icon('RotateCcw')}恢复默认人物</button></div>
          <p id="peopleNotice" class="rosterNotice" role="status" aria-live="polite"></p>
        </section>
        <section id="residentPetsPage" class="rosterTabPage" role="tabpanel" aria-labelledby="residentPetsTab" hidden>
          <div class="rosterSection">
            <div class="rosterHead"><h3>${icon('Heart')}房间宠物 <small id="rosterPetCount">1 / 4</small></h3><button type="button" id="rosterAddPet" class="rosterAddBtn">+ 新增宠物</button></div>
            <div id="rosterPetForm" class="rosterEditor" hidden></div>
            <div id="rosterPetList" class="rosterList"></div>
          </div>
          <div class="rosterFooter"><button type="button" id="rosterResetPet" class="rosterGhostBtn">${icon('RotateCcw')}恢复默认宠物</button></div>
          <p id="petsNotice" class="rosterNotice" role="status" aria-live="polite"></p>
        </section>
        <section id="residentVoicePage" role="tabpanel" aria-labelledby="residentVoiceTab" hidden>
          <section><h3>${icon('Volume2')}小栖 / Miya 语音交互</h3>
            ${toggle('wakeWord', '语音唤醒', '免手势唤醒：中文说“你好 小栖”或“嗨 小栖”，其他语言说“Hi Miya”（纯本机离线监听）。')}
            ${toggle('fullDuplex', '全双工语音打断', '语音播报期间可随时喊“你好 小栖 / Hi Miya”或说“停一下 / 别说了”立即打断并切换新指令。')}
            ${toggle('tts', '回复语音播报', '本地五语高速神经语音（中 / 英 / 日 / 韩 / 法），按回复语种自动切换并流式播报。')}
            <div class="residentRow residentVoiceRow"><span>试听语种</span><div class="ttsVoicePick"><select id="residentTtsVoice" data-pref="ttsVoice" aria-label="试听语种">${Object.entries(choices.ttsVoice).map(([v, label]) => `<option value="${v}">${label}</option>`).join('')}</select><button type="button" id="ttsPreview">${icon('Play')}试听</button></div></div>
            ${slider('ttsSpeed', '播报语速', 0.8, 1.3, 0.05)}
            ${slider('ttsVolume', '播报音量', 0, 1, 0.01)}
          </section>
          <section><h3>${icon('Sparkles')}环境与动作音效</h3>
            ${toggle('sound', '动作音效', '人物脚步、开关按键、敲门、窗帘拉动与宠物互动音效。')}
            ${slider('volume', '音效音量', 0, 1, 0.01)}
          </section>
        </section>
        <section id="residentModelPage" role="tabpanel" aria-labelledby="residentModelTab" hidden>
          <h3>${icon('Sparkles')}OpenAI 兼容 / DeepSeek 模型</h3>
          <p>支持 DeepSeek 与 OpenAI Chat Completions 兼容接口，默认自动关闭思考模式。配置保存在本机 SQLite 数据库中，由本地服务代发请求（无需配置浏览器 CORS）。</p>
          <label class="modelField">Base URL<input id="modelBaseURL" type="url" autocomplete="url" placeholder="https://api.deepseek.com 或 http://localhost:11434/v1" spellcheck="false"></label>
          <label class="modelField">API Key<input id="modelApiKey" type="password" autocomplete="new-password" placeholder="本地服务无需密钥时可留空"></label>
          <label class="modelField">模型名称<input id="modelName" autocomplete="off" placeholder="例如 deepseek-chat / deepseek-flash / gpt-4.1-mini"></label>
          <div class="modelActions"><button type="button" id="modelSave">保存配置</button><button type="button" id="modelTest">测试连接</button><button type="button" id="modelClearKey" hidden>清空密钥</button></div>
          <p id="modelNotice" role="status" aria-live="polite"></p>
        </section>
        <section id="residentAuthPage" role="tabpanel" aria-labelledby="residentAuthTab" hidden>
          <div class="authCard">
            <div class="authCardHead">
              <div class="authBrand">
                <span class="authLogo authLogoQQ" aria-hidden="true">${icon('Music2')}</span>
                <div>
                  <h3>QQ 音乐</h3>
                  <small>接入开源 qq-music-api，支持 AI 语音点歌与客厅双 HomePod Mini 播放</small>
                </div>
              </div>
              <span id="qqAuthBadge" class="authBadge" data-state="checking">检查中…</span>
            </div>
            <p class="authDesc">扫码登录后可解锁个人每日 30 首、我喜欢的音乐、猜你喜欢及更高音质；登录会话仅加密保存在本机，不会回传明文凭证。</p>
            <div id="qqAuthAccount" class="authAccount" hidden>
              <div class="authAvatarWrap">
                <img id="qqAuthAvatar" alt="QQ 音乐头像" hidden>
                <span id="qqAuthAvatarFallback" aria-hidden="true">${icon('Music2')}</span>
              </div>
              <div class="authAccountInfo">
                <strong id="qqAuthNick">QQ 音乐用户</strong>
                <small id="qqAuthVip">已授权登录</small>
              </div>
              <div class="authAccountBtns">
                <button type="button" id="qqAuthRefresh" class="rosterGhostBtn">刷新状态</button>
                <button type="button" id="qqAuthLogout" class="rosterGhostBtn authDangerBtn">退出登录</button>
              </div>
            </div>
            <div id="qqAuthLoginBox" class="authLoginBox">
              <div class="residentRow authChannelRow">
                <span>扫码方式</span>
                <div class="residentOptions" id="qqAuthChannels" role="radiogroup" aria-label="QQ 音乐扫码通道">
                  <label><input type="radio" name="qqAuthChannel" value="qqmusic" checked><span>QQ 音乐 App</span></label>
                  <label><input type="radio" name="qqAuthChannel" value="wechat"><span>微信</span></label>
                  <label><input type="radio" name="qqAuthChannel" value="qq"><span>手机 QQ</span></label>
                </div>
              </div>
              <div class="authActions">
                <button type="button" id="qqQrStartBtn" class="authPrimaryBtn">获取登录二维码</button>
                <button type="button" id="qqQrCancelBtn" class="rosterGhostBtn" hidden>取消扫码</button>
                <button type="button" id="qqAuthCheckBtn" class="rosterGhostBtn">刷新状态</button>
              </div>
              <div id="qqQrStage" class="authQrStage" hidden>
                <div class="authQrPaper"><img id="qqQrImg" alt="QQ 音乐登录二维码"></div>
                <div class="authQrMeta">
                  <strong id="qqQrStatus">等待扫码…</strong>
                  <small id="qqQrHint">请打开对应 App 扫描二维码并在手机上确认授权</small>
                </div>
              </div>
            </div>
            <div class="residentRow residentVoiceRow authQualityRow">
              <span>首选播放音质</span>
              <div class="ttsVoicePick">
                <select id="qqAuthQuality" aria-label="QQ 音乐播放音质">
                  <option value="best">最高可用（FLAC / 320K / 128K）</option>
                  <option value="320">320K 高品质</option>
                  <option value="128">128K 标准</option>
                  <option value="m4a">M4A 省流</option>
                </select>
              </div>
            </div>
            <details id="qqAuthAdvanced" class="authAdvanced">
              <summary>高级设置：自定义 qq-music-api 服务地址${icon('ChevronDown')}</summary>
              <div class="authAdvancedBody">
                <label class="residentRow"><span>使用外部 qq-music-api 服务<small>默认使用栖光内置的 Docker 容器服务，无需额外配置。</small></span><input type="checkbox" role="switch" id="qqUseCustomEndpoint"></label>
                <label class="modelField">外部服务地址<input id="qqCustomEndpoint" type="url" placeholder="例如 http://127.0.0.1:3200" spellcheck="false"></label>
                <div class="authActions"><button type="button" id="qqSaveEndpointBtn" class="rosterGhostBtn">保存并测试连接</button></div>
              </div>
            </details>
            <p id="qqAuthNotice" class="authNotice" role="status" aria-live="polite"></p>
          </div>
        </section>
      </div>
    </dialog>`,
  );
  const dialog = $('#residentDialog'),
    settings = $('#residentSettings'),
    daily = $('#residentDaily'),
    notice = $('#residentNotice'),
    controls = dialog.querySelectorAll('[data-pref]');
  const generalPage = $('#residentGeneralPage'),
    peoplePage = $('#residentPeoplePage'),
    petsPage = $('#residentPetsPage'),
    voicePage = $('#residentVoicePage'),
    modelPage = $('#residentModelPage'),
    authPage = $('#residentAuthPage');
  const generalTab = $('#residentGeneralTab'),
    peopleTab = $('#residentPeopleTab'),
    petsTab = $('#residentPetsTab'),
    voiceTab = $('#residentVoiceTab'),
    modelTab = $('#residentModelTab'),
    authTab = $('#residentAuthTab');
  const clearKeyBtn = $('#modelClearKey');
  let keyCleared = false;
  let editingResId = null;
  let editingPetId = null;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Single reusable WebGL 2 live turntable preview for the resident editor (desktop & mobile touch).
  let previewCtx = null;
  let previewRaf = 0;
  let previewDraft = null;
  let previewYaw = 0.28;
  let previewDrag = null;
  let previewStart = 0;

  function stopResidentPreview() {
    if (previewRaf) {
      cancelAnimationFrame(previewRaf);
      previewRaf = 0;
    }
    previewDrag = null;
  }

  function ensurePreviewCanvas() {
    if (previewCtx) return previewCtx;
    const canvas = document.createElement('canvas');
    canvas.id = 'rfPreviewCanvas';
    canvas.setAttribute('aria-label', '3D 人物实时预览，可拖动旋转');
    let pgl = null;
    try {
      pgl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
    } catch {}
    let renderer = null;
    if (pgl && typeof createHumanRenderer === 'function') {
      try {
        pgl.enable(pgl.DEPTH_TEST);
        pgl.clearColor(0, 0, 0, 0);
        pgl.blendFunc(pgl.ONE, pgl.ONE_MINUS_SRC_ALPHA);
        renderer = createHumanRenderer(pgl);
      } catch {
        renderer = null;
      }
    }
    canvas.addEventListener('pointerdown', (e) => {
      previewDrag = { id: e.pointerId, x: e.clientX, yaw: previewYaw };
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!previewDrag || previewDrag.id !== e.pointerId) return;
      previewYaw = previewDrag.yaw + (e.clientX - previewDrag.x) * 0.015;
    });
    const endDrag = () => { previewDrag = null; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    previewCtx = { canvas, gl: pgl, renderer };
    return previewCtx;
  }

  function startResidentPreview(mountEl) {
    stopResidentPreview();
    if (!mountEl) return;
    const ctx = ensurePreviewCanvas();
    mountEl.prepend(ctx.canvas);
    if (!ctx.gl || !ctx.renderer) return;
    previewStart = performance.now();
    const drawFrame = (now) => {
      if (!dialog.open || $('#rosterResForm')?.hidden || !ctx.canvas.isConnected) {
        previewRaf = 0;
        return;
      }
      const rect = ctx.canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(160, Math.round((rect.width || 240) * dpr));
      const ch = Math.max(180, Math.round((rect.height || 260) * dpr));
      if (ctx.canvas.width !== cw || ctx.canvas.height !== ch) {
        ctx.canvas.width = cw;
        ctx.canvas.height = ch;
      }
      const pgl = ctx.gl;
      pgl.viewport(0, 0, cw, ch);
      pgl.clear(pgl.COLOR_BUFFER_BIT | pgl.DEPTH_BUFFER_BIT);
      const t = (now - previewStart) * 0.001;
      if (!previewDrag && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
        previewYaw += 0.0045;
      }
      const blinkCycle = t % 3.8;
      const blink = blinkCycle > 3.62 ? Math.sin(((blinkCycle - 3.62) / 0.18) * Math.PI) : 0;
      const app = typeof residentAppearance === 'function' ? residentAppearance(previewDraft) : null;
      ctx.renderer.pose({
        x: 0,
        y: 0,
        z: 0,
        angle: previewYaw,
        t,
        stride: 0,
        speed: 0,
        action: 'idle',
        u: 0,
        weight: 0,
        age: t,
        light: 1,
        blink,
      });
      const snap = ctx.renderer.capture(app);
      const aspect = cw / ch;
      const origin = [2.65, 0, 1.08];
      const targetZ = 0.88;
      const dx = origin[0],
        dz = origin[2] - targetZ;
      const len = Math.hypot(dx, dz) || 1;
      const eye = [dx / len, 0, dz / len];
      const sy = 2.35;
      const sx = sy / aspect;
      const optics = {
        right: [0, sx, 0],
        up: [-eye[2] * sy, 0, eye[0] * sy],
        eye,
        shift: [0, 0],
        inside: true,
        origin,
        w: rect.width || 240,
        h: rect.height || 260,
      };
      ctx.renderer.draw(optics, 1, null, snap);
      previewRaf = requestAnimationFrame(drawFrame);
    };
    previewRaf = requestAnimationFrame(drawFrame);
  }

  function paintModelForm(saved) {
    $('#modelBaseURL').value = saved.baseURL || '';
    $('#modelApiKey').value = '';
    $('#modelApiKey').placeholder = saved.hasApiKey ? '已保存密钥（留空保持不变）' : '本地服务无需密钥时可留空';
    $('#modelName').value = saved.model || '';
    clearKeyBtn.hidden = !saved.hasApiKey;
    keyCleared = false;
  }

  function renderPeopleList() {
    if (typeof rosterStore === 'undefined') return;
    const { residents } = rosterStore.state;
    const liveRes = new Map((typeof camera !== 'undefined' ? camera?.residents || [] : []).map((r) => [r.id, r]));
    $('#rosterResCount').textContent = `${residents.length} / ${ROSTER_LIMITS.residents}`;
    $('#rosterAddRes').disabled = residents.length >= ROSTER_LIMITS.residents;
    $('#rosterResList').innerHTML = residents.length
      ? residents
          .map((r) => {
            const gender = RESIDENT_GENDERS[r.gender]?.label || '男';
            const bday = residentBirthdayInfo(r.birthDate);
            const bedroomLabel = RESIDENT_BEDROOMS[r.bedroom]?.label || '主卧';
            const build = RESIDENT_BUILDS[r.build]?.label || '标准';
            const hairStyle = RESIDENT_HAIR_STYLES[r.hairStyle]?.label || '偏分短发';
            const outfit = RESIDENT_OUTFITS[r.outfit] || RESIDENT_OUTFITS.cream;
            const hair = RESIDENT_HAIRS[r.hair] || RESIDENT_HAIRS.black;
            const skin = RESIDENT_SKINS[r.skin] || RESIDENT_SKINS.warm;
            const live = liveRes.get(r.id);
            const traits = [
              `${gender} · ${bday.age}岁(${bday.birthDate})`,
              `卧室:${bedroomLabel}`,
              `${r.height ?? 174}cm`,
              build,
              `${hairStyle}(${hair.label})`,
              skin.label,
              outfit.label,
              r.glasses ? '眼镜' : '无眼镜',
              `当前:${live?.room || '客厅'}`,
            ].join(' · ');
            return `<div class="rosterCard" data-res-id="${esc(r.id)}">
              <span class="rosterAvatar" style="background:linear-gradient(135deg,${skin.swatch} 48%,${outfit.swatch} 48%);border-color:${hair.swatch}"></span>
              <div class="rosterMeta"><strong>${esc(r.name)}${r.primary ? '<em>主执行</em>' : ''}</strong><small>${esc(traits)}</small></div>
              <div class="rosterBtns">
                <button type="button" data-res-focus="${esc(r.id)}" title="定位跟拍">跟拍</button>
                <button type="button" data-res-edit="${esc(r.id)}">编辑</button>
                <button type="button" class="danger" data-res-del="${esc(r.id)}">删除</button>
              </div>
            </div>`;
          })
          .join('')
      : '<p class="rosterEmpty">当前房间没有人物，灯光与窗帘将自动以「立即执行」模式生效。</p>';
  }

  function renderPetsList() {
    if (typeof rosterStore === 'undefined') return;
    const { pets } = rosterStore.state;
    const livePets = new Map((typeof camera !== 'undefined' ? camera?.pets || [] : []).map((p) => [p.id, p]));
    $('#rosterPetCount').textContent = `${pets.length} / ${ROSTER_LIMITS.pets}`;
    $('#rosterAddPet').disabled = pets.length >= ROSTER_LIMITS.pets;
    $('#rosterPetList').innerHTML = pets.length
      ? pets
          .map((p) => {
            const coats = p.species === 'dog' ? DOG_COATS : CAT_COATS;
            const coat = coats[p.coat] || Object.values(coats)[0];
            const size = PET_SIZES[p.size] || PET_SIZES.normal;
            const live = livePets.get(p.id);
            const where = live ? (live.perch ? `${live.room}·${live.perch}` : live.room) : '客厅';
            const meta = [p.species === 'dog' ? '3D 小狗' : '3D 猫咪', where, coat.label, size.label].join(' · ');
            return `<div class="rosterCard" data-pet-id="${esc(p.id)}">
              <span class="rosterAvatar" style="background:${coat.swatch}"></span>
              <div class="rosterMeta"><strong>${esc(p.name)}<em>${p.species === 'dog' ? '犬' : '猫'}</em></strong><small>${esc(meta)}</small></div>
              <div class="rosterBtns">
                <button type="button" data-pet-focus="${esc(p.id)}" title="近景互动">互动</button>
                <button type="button" data-pet-edit="${esc(p.id)}">编辑</button>
                <button type="button" class="danger" data-pet-del="${esc(p.id)}">删除</button>
              </div>
            </div>`;
          })
          .join('')
      : '<p class="rosterEmpty">当前房间没有宠物，点击右上角「+ 新增宠物」可添加 3D 猫咪或小狗。</p>';
  }

  function openResidentForm(item = null) {
    editingResId = item?.id || null;
    const cur = item
      ? { ...item, birthDate: sanitizeBirthDate(item.birthDate, item.age) }
      : {
          name: '',
          gender: 'female',
          birthDate: '2000-06-15',
          height: 165,
          build: 'normal',
          hairStyle: 'long',
          hair: 'chestnut',
          skin: 'fair',
          outfit: 'rose',
          bedroom: 'guest',
          glasses: false,
        };
    const bday = residentBirthdayInfo(cur.birthDate);
    const todayMax = formatDateYmd(new Date());
    const box = $('#rosterResForm');
    box.hidden = false;
    box.innerHTML = `
      <h4>${item ? '编辑 3D 人物特征' : '新增 3D 人物'}</h4>
      <div class="rfPreviewLayout">
        <div class="rfPreviewStage" id="rfPreviewMount">
          <div class="rfPreviewHud"><span id="rfPreviewBadge"></span><small>拖动 360° 旋转预览</small></div>
        </div>
        <div class="rfFieldsCol">
          <div class="rosterGrid2">
            <label class="modelField">姓名<input id="rfName" maxlength="16" placeholder="例如：小宇 / 妈妈 / 室友" value="${esc(cur.name)}"></label>
            <div class="rosterPickRow"><span>性别</span><div class="residentOptions">${Object.entries(RESIDENT_GENDERS)
              .map(([k, v]) => `<label><input type="radio" name="rfGender" value="${k}" ${cur.gender === k ? 'checked' : ''}><span>${v.label}</span></label>`)
              .join('')}</div></div>
          </div>
          <div class="rosterGrid2">
            <label class="modelField"><span>出生年月日 <strong id="rfAgeOut" class="rfAgeBadge">${bday.age} 岁 · ${bday.ageGroup} · 生日 ${bday.label}</strong></span><input type="date" id="rfBirthDate" min="1920-01-01" max="${todayMax}" value="${esc(cur.birthDate)}"></label>
            <div class="rosterPickRow"><span>所属卧室（上床休息去往）</span><div class="residentOptions">${Object.entries(RESIDENT_BEDROOMS)
              .map(([k, v]) => `<label><input type="radio" name="rfBedroom" value="${k}" ${(cur.bedroom || 'master') === k ? 'checked' : ''}><span>${v.label}</span></label>`)
              .join('')}</div></div>
          </div>
          <div class="rosterGrid2">
            <label class="rosterSliderField"><span>身高 <strong id="rfHeightOut">${cur.height} cm</strong></span><input type="range" id="rfHeight" min="100" max="205" step="1" value="${cur.height}"></label>
            <div class="rosterPickRow"><span>体型</span><div class="residentOptions">${Object.entries(RESIDENT_BUILDS)
              .map(([k, v]) => `<label><input type="radio" name="rfBuild" value="${k}" ${cur.build === k ? 'checked' : ''}><span>${v.label}</span></label>`)
              .join('')}</div></div>
          </div>
          <div class="rosterPickRow"><span>3D 发型</span><div class="rosterChips">${Object.entries(RESIDENT_HAIR_STYLES)
            .map(([k, v]) => `<label><input type="radio" name="rfHairStyle" value="${k}" ${cur.hairStyle === k ? 'checked' : ''}><span>${v.label}</span></label>`)
            .join('')}</div></div>
          <div class="rosterPickRow"><span>发色</span><div class="rosterSwatches">${Object.entries(RESIDENT_HAIRS)
            .map(([k, v]) => `<label title="${v.label}"><input type="radio" name="rfHair" value="${k}" ${cur.hair === k ? 'checked' : ''}><i style="background:${v.swatch}"></i><span>${v.label}</span></label>`)
            .join('')}</div></div>
          <div class="rosterPickRow"><span>肤色</span><div class="rosterSwatches rosterSwatches2">${Object.entries(RESIDENT_SKINS)
            .map(([k, v]) => `<label title="${v.label}"><input type="radio" name="rfSkin" value="${k}" ${cur.skin === k ? 'checked' : ''}><i style="background:${v.swatch}"></i><span>${v.label}</span></label>`)
            .join('')}</div></div>
          <div class="rosterPickRow"><span>居家穿搭</span><div class="rosterSwatches">${Object.entries(RESIDENT_OUTFITS)
            .map(([k, v]) => `<label title="${v.label}"><input type="radio" name="rfOutfit" value="${k}" ${cur.outfit === k ? 'checked' : ''}><i style="background:${v.swatch}"></i><span>${v.label}</span></label>`)
            .join('')}</div></div>
          <label class="residentRow"><span>佩戴眼镜</span><input type="checkbox" role="switch" id="rfGlasses" ${cur.glasses ? 'checked' : ''}></label>
          <div class="modelActions"><button type="button" id="rfSave">${item ? '保存修改' : '添加到房间'}</button><button type="button" id="rfCancel" class="rosterGhostBtn">取消</button></div>
        </div>
      </div>`;
    const birthInput = $('#rfBirthDate'),
      heightInput = $('#rfHeight');
    const readDraft = () => ({
      name: $('#rfName').value.trim(),
      gender: box.querySelector('input[name="rfGender"]:checked')?.value || 'male',
      birthDate: birthInput.value || '1998-05-16',
      bedroom: box.querySelector('input[name="rfBedroom"]:checked')?.value || 'master',
      height: Number(heightInput.value) || 172,
      build: box.querySelector('input[name="rfBuild"]:checked')?.value || 'normal',
      hairStyle: box.querySelector('input[name="rfHairStyle"]:checked')?.value || 'parted',
      hair: box.querySelector('input[name="rfHair"]:checked')?.value || 'black',
      skin: box.querySelector('input[name="rfSkin"]:checked')?.value || 'warm',
      outfit: box.querySelector('input[name="rfOutfit"]:checked')?.value || 'cream',
      glasses: $('#rfGlasses').checked,
    });
    const syncPreviewDraft = () => {
      previewDraft = readDraft();
      const info = residentBirthdayInfo(previewDraft.birthDate);
      $('#rfAgeOut').textContent = `${info.age} 岁 · ${info.ageGroup} · 生日 ${info.label}`;
      $('#rfHeightOut').textContent = `${previewDraft.height} cm`;
      const gLbl = RESIDENT_GENDERS[previewDraft.gender]?.label || '男';
      const bLbl = RESIDENT_BUILDS[previewDraft.build]?.label || '标准';
      const hLbl = RESIDENT_HAIR_STYLES[previewDraft.hairStyle]?.label || '短发';
      $('#rfPreviewBadge').textContent = `${gLbl} · ${info.age}岁 · ${previewDraft.height}cm · ${bLbl} · ${hLbl}`;
    };
    box.oninput = syncPreviewDraft;
    box.onchange = syncPreviewDraft;
    previewYaw = 0.28;
    syncPreviewDraft();
    startResidentPreview($('#rfPreviewMount'));
    $('#rfName').focus();
    $('#rfCancel').onclick = () => {
      stopResidentPreview();
      box.hidden = true;
      editingResId = null;
    };
    $('#rfSave').onclick = async () => {
      const payload = readDraft();
      try {
        if (editingResId) await rosterStore.updateResident(editingResId, payload);
        else await rosterStore.addResident(payload);
        stopResidentPreview();
        box.hidden = true;
        editingResId = null;
        $('#peopleNotice').textContent = item ? '已更新人物 3D 特征并同步至场景。' : '已新增 3D 人物。';
        renderPeopleList();
      } catch (err) {
        $('#peopleNotice').textContent = err.message || '保存失败。';
      }
    };
  }

  function openPetForm(item = null) {
    editingPetId = item?.id || null;
    const cur = item ? { ...item } : { name: '', species: 'dog', coat: 'shiba', size: 'normal' };
    const box = $('#rosterPetForm');
    box.hidden = false;
    function paintCoats(species, selectedCoat) {
      const map = species === 'dog' ? DOG_COATS : CAT_COATS;
      const chosen = Object.hasOwn(map, selectedCoat) ? selectedCoat : Object.keys(map)[0];
      $('#pfCoats').innerHTML = Object.entries(map)
        .map(([k, v]) => `<label title="${v.label}"><input type="radio" name="pfCoat" value="${k}" ${chosen === k ? 'checked' : ''}><i style="background:${v.swatch}"></i><span>${v.label}</span></label>`)
        .join('');
    }
    box.innerHTML = `
      <h4>${item ? '编辑宠物' : '新增 3D 宠物'}</h4>
      <div class="rosterGrid2">
        <label class="modelField">名字<input id="pfName" maxlength="16" placeholder="例如：大橘 / 旺财 / 团子" value="${esc(cur.name)}"></label>
        <div class="rosterPickRow"><span>宠物种类</span><div class="residentOptions">
          <label><input type="radio" name="pfSpecies" value="cat" ${cur.species === 'cat' ? 'checked' : ''}><span>3D 猫咪</span></label>
          <label><input type="radio" name="pfSpecies" value="dog" ${cur.species === 'dog' ? 'checked' : ''}><span>3D 小狗</span></label>
        </div></div>
      </div>
      <div class="rosterPickRow"><span>毛色花纹</span><div id="pfCoats" class="rosterSwatches"></div></div>
      <div class="rosterPickRow"><span>体型</span><div class="residentOptions">${Object.entries(PET_SIZES)
        .map(([k, v]) => `<label><input type="radio" name="pfSize" value="${k}" ${cur.size === k ? 'checked' : ''}><span>${v.label}</span></label>`)
        .join('')}</div></div>
      <div class="modelActions"><button type="button" id="pfSave">${item ? '保存修改' : '添加到房间'}</button><button type="button" id="pfCancel" class="rosterGhostBtn">取消</button></div>`;
    paintCoats(cur.species, cur.coat);
    box.querySelectorAll('input[name="pfSpecies"]').forEach((el) => {
      el.onchange = () => paintCoats(el.value, '');
    });
    $('#pfName').focus();
    $('#pfCancel').onclick = () => { box.hidden = true; editingPetId = null; };
    $('#pfSave').onclick = async () => {
      const species = box.querySelector('input[name="pfSpecies"]:checked')?.value || 'cat';
      const payload = {
        name: $('#pfName').value.trim(),
        species,
        coat: box.querySelector('input[name="pfCoat"]:checked')?.value || (species === 'dog' ? 'shiba' : 'bluewhite'),
        size: box.querySelector('input[name="pfSize"]:checked')?.value || 'normal',
      };
      try {
        if (editingPetId) await rosterStore.updatePet(editingPetId, payload);
        else await rosterStore.addPet(payload);
        box.hidden = true;
        editingPetId = null;
        $('#petsNotice').textContent = item ? '已更新宠物信息并同步至 3D 场景。' : '已新增 3D 宠物。';
        renderPetsList();
      } catch (err) {
        $('#petsNotice').textContent = err.message || '保存失败。';
      }
    };
  }

  $('#rosterAddRes').onclick = () => openResidentForm(null);
  $('#rosterAddPet').onclick = () => openPetForm(null);
  $('#rosterResetRes').onclick = async () => {
    if (typeof rosterStore === 'undefined') return;
    $('#rosterResForm').hidden = true;
    await rosterStore.resetResidents();
    $('#peopleNotice').textContent = '已恢复默认人物（我）。';
    renderPeopleList();
  };
  $('#rosterResetPet').onclick = async () => {
    if (typeof rosterStore === 'undefined') return;
    $('#rosterPetForm').hidden = true;
    await rosterStore.resetPets();
    $('#petsNotice').textContent = '已恢复默认宠物（灿灿）。';
    renderPetsList();
  };
  peoplePage.addEventListener('click', async (e) => {
    const resFocus = e.target.closest('[data-res-focus]');
    if (resFocus) {
      closeDrawer();
      camera?.focusResident?.(resFocus.dataset.resFocus);
      return;
    }
    const resEdit = e.target.closest('[data-res-edit]');
    if (resEdit) {
      const item = rosterStore.residents.find((r) => r.id === resEdit.dataset.resEdit);
      if (item) openResidentForm(item);
      return;
    }
    const resDel = e.target.closest('[data-res-del]');
    if (resDel) {
      await rosterStore.removeResident(resDel.dataset.resDel);
      $('#rosterResForm').hidden = true;
      $('#peopleNotice').textContent = rosterStore.residents.length ? '已移除该人物。' : '已移除所有人物，灯光与窗帘已切换为立即执行。';
      renderPeopleList();
    }
  });
  petsPage.addEventListener('click', async (e) => {
    const petFocus = e.target.closest('[data-pet-focus]');
    if (petFocus) {
      closeDrawer();
      camera?.focusPet?.(petFocus.dataset.petFocus);
      return;
    }
    const petEdit = e.target.closest('[data-pet-edit]');
    if (petEdit) {
      const item = rosterStore.pets.find((p) => p.id === petEdit.dataset.petEdit);
      if (item) openPetForm(item);
      return;
    }
    const petDel = e.target.closest('[data-pet-del]');
    if (petDel) {
      await rosterStore.removePet(petDel.dataset.petDel);
      $('#rosterPetForm').hidden = true;
      $('#petsNotice').textContent = '已移除该宠物。';
      renderPetsList();
    }
  });
  if (typeof rosterStore !== 'undefined') {
    rosterStore.subscribe(() => {
      if (!peoplePage.hidden) renderPeopleList();
      if (!petsPage.hidden) renderPetsList();
    });
  }

  // Third-party Authorization: QQ Music QR login & settings controller
  const qqVipLabel = {
    super: '超级会员 · 已授权',
    green: '绿钻会员 · 已授权',
    free: '普通账号 · 已授权',
    unknown: '已授权登录',
  };
  const qqChannelNames = { qqmusic: 'QQ 音乐 App', wechat: '微信', qq: '手机 QQ' };
  let qqQrKey = '';
  let qqQrPollGen = 0;
  let qqQrTimer = 0;
  let qqQrAbort = null;

  function stopQqQrPoll({ cancelRemote = false } = {}) {
    qqQrPollGen++;
    if (qqQrTimer) {
      clearTimeout(qqQrTimer);
      qqQrTimer = 0;
    }
    qqQrAbort?.abort();
    qqQrAbort = null;
    const keyToCancel = qqQrKey;
    qqQrKey = '';
    $('#qqQrStage').hidden = true;
    $('#qqQrCancelBtn').hidden = true;
    $('#qqQrStartBtn').disabled = false;
    $('#qqQrStartBtn').textContent = '获取登录二维码';
    if (cancelRemote && keyToCancel && location.protocol.startsWith('http')) {
      fetch('/api/music/qr/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: keyToCancel }),
      }).catch(() => {});
    }
  }

  function paintQqAuthStatus(data) {
    const badge = $('#qqAuthBadge');
    const accountBox = $('#qqAuthAccount');
    const loginBox = $('#qqAuthLoginBox');
    const noticeEl = $('#qqAuthNotice');
    if (data?.settings) {
      if (data.settings.quality) $('#qqAuthQuality').value = data.settings.quality;
      $('#qqUseCustomEndpoint').checked = !!data.settings.useCustomEndpoint;
      $('#qqCustomEndpoint').value = data.settings.customEndpoint || '';
      $('#qqCustomEndpoint').disabled = !data.settings.useCustomEndpoint;
    }
    if (!data?.serviceAvailable) {
      badge.dataset.state = 'offline';
      badge.textContent = '服务未就绪';
      accountBox.hidden = true;
      loginBox.hidden = false;
      $('#qqQrStartBtn').disabled = true;
      noticeEl.textContent = data?.error || 'QQ 音乐容器暂未就绪，请稍候点击刷新状态。';
      return;
    }
    const availableChannels = Array.isArray(data.channels) && data.channels.length ? data.channels : ['qqmusic', 'wechat', 'qq'];
    let anyChecked = false;
    for (const input of dialog.querySelectorAll('input[name="qqAuthChannel"]')) {
      const supported = availableChannels.includes(input.value);
      input.disabled = !supported;
      if (!supported && input.checked) input.checked = false;
      if (input.checked) anyChecked = true;
    }
    if (!anyChecked) {
      const first = dialog.querySelector(`input[name="qqAuthChannel"][value="${availableChannels[0]}"]`);
      if (first) first.checked = true;
    }
    if (data.loggedIn && data.profile) {
      stopQqQrPoll({ cancelRemote: false });
      badge.dataset.state = 'ok';
      badge.textContent =
        data.profile.vipLevel === 'super'
          ? '已登录 · 超级会员'
          : data.profile.vipLevel === 'green'
            ? '已登录 · 绿钻'
            : '已登录';
      $('#qqAuthNick').textContent = data.profile.nick || 'QQ 音乐用户';
      $('#qqAuthVip').textContent = qqVipLabel[data.profile.vipLevel] || '已授权登录';
      const img = $('#qqAuthAvatar');
      const fb = $('#qqAuthAvatarFallback');
      if (data.profile.hasAvatar && data.profile.avatarUrl) {
        img.src = `${data.profile.avatarUrl}?t=${Date.now()}`;
        img.hidden = false;
        fb.hidden = true;
        img.onerror = () => {
          img.hidden = true;
          fb.hidden = false;
        };
      } else {
        img.hidden = true;
        fb.hidden = false;
      }
      accountBox.hidden = false;
      loginBox.hidden = true;
    } else {
      badge.dataset.state = 'idle';
      badge.textContent = '未登录';
      accountBox.hidden = true;
      loginBox.hidden = false;
      $('#qqQrStartBtn').disabled = false;
    }
  }

  async function refreshQqAuthStatus({ silent = false } = {}) {
    if (!location.protocol.startsWith('http')) {
      paintQqAuthStatus({ serviceAvailable: false, error: '离线静态预览模式不支持 QQ 音乐授权，请使用 Docker 服务访问。' });
      return null;
    }
    if (!silent) {
      $('#qqAuthBadge').dataset.state = 'checking';
      $('#qqAuthBadge').textContent = '检查中…';
    }
    try {
      const resp = await fetch('/api/music/status', { cache: 'no-store' });
      const data = await resp.json().catch(() => ({}));
      paintQqAuthStatus(data);
      if (!silent && data.serviceAvailable && !data.loggedIn) $('#qqAuthNotice').textContent = '';
      window.qiguangMusic?.applyStatus?.(data);
      return data;
    } catch {
      paintQqAuthStatus({ serviceAvailable: false, error: '无法连接栖光后端音乐代理。' });
      return null;
    }
  }

  async function startQqQrLogin() {
    stopQqQrPoll({ cancelRemote: true });
    const selected = dialog.querySelector('input[name="qqAuthChannel"]:checked')?.value || 'qqmusic';
    const startBtn = $('#qqQrStartBtn');
    const noticeEl = $('#qqAuthNotice');
    startBtn.disabled = true;
    startBtn.textContent = '正在生成二维码…';
    noticeEl.textContent = '';
    const gen = ++qqQrPollGen;
    try {
      const resp = await fetch('/api/music/qr/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: selected }),
      });
      const data = await resp.json().catch(() => ({}));
      if (gen !== qqQrPollGen) return;
      if (!resp.ok || !data.ok || !data.qrimg || !data.key) {
        throw new Error(data.error || '获取登录二维码失败，请稍后重试。');
      }
      qqQrKey = data.key;
      $('#qqQrImg').src = data.qrimg;
      $('#qqQrStatus').textContent = '等待扫码…';
      $('#qqQrHint').textContent = `请打开「${qqChannelNames[selected] || selected}」扫描二维码并在手机上确认`;
      $('#qqQrStage').hidden = false;
      $('#qqQrCancelBtn').hidden = false;
      startBtn.disabled = false;
      startBtn.textContent = '刷新二维码';

      const poll = async () => {
        if (gen !== qqQrPollGen || !qqQrKey) return;
        const controller = (qqQrAbort = new AbortController());
        try {
          const r = await fetch(`/api/music/qr/check?key=${encodeURIComponent(qqQrKey)}`, {
            cache: 'no-store',
            signal: controller.signal,
          });
          const resData = await r.json().catch(() => ({}));
          if (gen !== qqQrPollGen) return;
          if (resData.code === 803 && resData.loggedIn) {
            stopQqQrPoll({ cancelRemote: false });
            noticeEl.textContent = 'QQ 音乐授权登录成功！现在可以直接向小栖点歌了。';
            await refreshQqAuthStatus({ silent: true });
            return;
          }
          if (resData.code === 802) {
            $('#qqQrStatus').textContent = '已扫码，请在手机端确认登录…';
            qqQrTimer = setTimeout(poll, 1200);
            return;
          }
          if (resData.code === 801) {
            $('#qqQrStatus').textContent = '等待扫码…';
            qqQrTimer = setTimeout(poll, 1800);
            return;
          }
          stopQqQrPoll({ cancelRemote: false });
          noticeEl.textContent = resData.message || resData.error || '二维码已失效，请重新获取。';
        } catch (err) {
          if (err?.name === 'AbortError' || gen !== qqQrPollGen) return;
          qqQrTimer = setTimeout(poll, 2200);
        }
      };
      qqQrTimer = setTimeout(poll, 1400);
    } catch (error) {
      if (gen !== qqQrPollGen) return;
      startBtn.disabled = false;
      startBtn.textContent = '获取登录二维码';
      noticeEl.textContent = error.message || '无法获取登录二维码。';
    }
  }

  $('#qqQrStartBtn').onclick = startQqQrLogin;
  $('#qqQrCancelBtn').onclick = () => {
    stopQqQrPoll({ cancelRemote: true });
    $('#qqAuthNotice').textContent = '已取消本次扫码。';
  };
  $('#qqAuthCheckBtn').onclick = () => refreshQqAuthStatus();
  $('#qqAuthRefresh').onclick = () => refreshQqAuthStatus();
  $('#qqAuthLogout').onclick = async () => {
    const btn = $('#qqAuthLogout');
    btn.disabled = true;
    try {
      await fetch('/api/music/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      $('#qqAuthNotice').textContent = '已退出 QQ 音乐授权登录。';
      await refreshQqAuthStatus({ silent: true });
    } catch {
      $('#qqAuthNotice').textContent = '退出登录失败，请稍后重试。';
    } finally {
      btn.disabled = false;
    }
  };
  $('#qqAuthChannels').onchange = () => {
    if (qqQrKey) startQqQrLogin();
  };
  $('#qqAuthQuality').onchange = async (e) => {
    try {
      const resp = await fetch('/api/music/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quality: e.target.value }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || '保存音质失败');
      $('#qqAuthNotice').textContent = '播放音质偏好已保存。';
      window.qiguangMusic?.refreshStatus?.();
    } catch (err) {
      $('#qqAuthNotice').textContent = err.message || '保存失败。';
    }
  };
  $('#qqUseCustomEndpoint').onchange = (e) => {
    $('#qqCustomEndpoint').disabled = !e.target.checked;
  };
  $('#qqSaveEndpointBtn').onclick = async () => {
    const btn = $('#qqSaveEndpointBtn');
    const useCustomEndpoint = $('#qqUseCustomEndpoint').checked;
    const customEndpoint = $('#qqCustomEndpoint').value.trim();
    btn.disabled = true;
    $('#qqAuthNotice').textContent = '正在保存并测试连接…';
    try {
      const resp = await fetch('/api/music/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ useCustomEndpoint, customEndpoint }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || '保存失败');
      const status = await refreshQqAuthStatus({ silent: true });
      $('#qqAuthNotice').textContent = status?.serviceAvailable
        ? '服务地址已保存并连接成功。'
        : status?.error || '已保存，但暂时无法连接到该地址。';
    } catch (err) {
      $('#qqAuthNotice').textContent = err.message || '保存失败。';
    } finally {
      btn.disabled = false;
    }
  };

  async function showSettingsPage(page = 'general') {
    const tab = page === true ? 'model' : page === false ? 'general' : page;
    const pages = {
      general: [generalPage, generalTab],
      people: [peoplePage, peopleTab],
      pets: [petsPage, petsTab],
      voice: [voicePage, voiceTab],
      model: [modelPage, modelTab],
      auth: [authPage, authTab],
    };
    for (const [key, [el, btn]] of Object.entries(pages)) {
      el.hidden = key !== tab;
      btn.setAttribute('aria-selected', String(key === tab));
    }
    if (tab !== 'people') stopResidentPreview();
    if (tab !== 'auth') stopQqQrPoll({ cancelRemote: true });
    if (tab === 'people') {
      $('#peopleNotice').textContent = '';
      $('#rosterResForm').hidden = true;
      renderPeopleList();
    } else if (tab === 'pets') {
      $('#petsNotice').textContent = '';
      $('#rosterPetForm').hidden = true;
      renderPetsList();
    } else if (tab === 'model') {
      await modelCommand.ready();
      paintModelForm(modelCommand.settings());
    } else if (tab === 'auth') {
      $('#qqAuthNotice').textContent = '';
      await refreshQqAuthStatus();
    }
  }
  generalTab.onclick = () => showSettingsPage('general');
  peopleTab.onclick = () => showSettingsPage('people');
  petsTab.onclick = () => showSettingsPage('pets');
  voiceTab.onclick = () => showSettingsPage('voice');
  modelTab.onclick = () => showSettingsPage('model');
  authTab.onclick = () => showSettingsPage('auth');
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
  function openSettings(tab = 'general') {
    showSettingsPage(tab);
    $('#modelNotice').textContent = '';
    notice.textContent = '';
    daily.open = false;
    dialog.classList.remove('residentClosing');
    closing = false;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  ui.openSettings = openSettings;
  settings.onclick = () => openSettings('general');
  let closing = false;
  function closeDrawer() {
    if (!dialog.open || closing) return;
    stopResidentPreview();
    stopQqQrPoll({ cancelRemote: true });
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
      notice.textContent =
        typeof rosterStore !== 'undefined' && !rosterStore.residents.length
          ? '当前房间没有人物，请先在「人物管理」中新增人物。'
          : button.dataset.activity === 'play' && typeof rosterStore !== 'undefined' && !rosterStore.pets.length
            ? '当前房间没有宠物，请先在「宠物管理」中新增宠物。'
            : prefs.auto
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
        (key === 'fullDuplex' && !prefs.wakeWord) ||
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
      const noResidents = typeof rosterStore !== 'undefined' && !rosterStore.residents.length;
      $('#residentModeNote').textContent = noResidents
        ? '当前房间暂无人物，灯光与窗帘会自动立即生效；新增人物后恢复人物走动执行。'
        : prefs.mode === 'actor'
          ? '主执行人物会走到开关或窗边，亲手操作灯光和窗帘。'
          : '灯光和窗帘立即响应，不用等人物走过去。';
    }
    notice.textContent = '';
    if (changed === 'hints' || changed === 'magic') syncEffects();
    if (changed === 'sound' || changed === 'volume') syncVolume();
  }

  // Only projection moves every frame. Keep the text nodes and particles stable.
  let bubble = '',
    effect = '',
    px,
    py,
    shown = false;
  function update({ bubble: text = '', effect: fx = '' }) {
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
      case 'bell': {
        // Metallic cat-wand jingle bell: bright inharmonic brass partials in two brisk shakes.
        const base = 2850 + Math.random() * 240;
        const hits = [0, 0.11, 0.24, 0.42];
        const partials = [
          [1, 0.14, 0.22],
          [1.013, 0.11, 0.2],
          [1.56, 0.09, 0.14],
          [2.14, 0.07, 0.1],
          [2.78, 0.05, 0.07],
        ];
        for (const h of hits) {
          const j = 0.98 + Math.random() * 0.04;
          for (const [ratio, lvl, dur] of partials) {
            tone(base * ratio * j, base * ratio * j * 0.996, dur, lvl, h);
          }
        }
        break;
      }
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
