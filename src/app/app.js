const modelCommand = createModelCommand();
const tts = createTtsPlayer(() => residentUI.prefs);
const qiguangMusic = createMusicPlayer();
window.qiguangMusic = qiguangMusic;
let activeModalDevice = -1;
let musicHudRenderedKey = '';
let lab = machine(),
  showPins = true,
  toastTimer,
  tour = null,
  review = null,
  currentFestivalState = null,
  festivalPreviewLabel = '',
  suppressFestivalLabelReset = false;
let residentQueue = createResidentQueue(lab, () => { if(!tour && !review) render(); });
const actorMode = () =>
  !!camera &&
  !tour &&
  !review &&
  residentUI.prefs.mode === 'actor' &&
  (camera.residents?.length ?? 1) > 0;
if (typeof rosterStore !== 'undefined') {
  rosterStore.subscribe((data) => {
    if (!data.residents.length && !tour && !review && residentQueue.jobs.length) {
      residentQueue.flush();
    }
  });
}
function discardTasks(reason) {
  residentQueue.cancel(reason);
  camera?.resident.cancel();
}
let wakePendingGesture = false;
function syncWakeWord(fromGesture = false) {
  if (typeof assistant === 'undefined') return;
  if (!residentUI.prefs.wakeWord) {
    wakePendingGesture = false;
    assistant.setWakeWord(false);
    return;
  }
  if (fromGesture) {
    wakePendingGesture = false;
    assistant.setWakeWord(true);
    return;
  }
  if (navigator.permissions?.query) {
    navigator.permissions
      .query({ name: 'microphone' })
      .then((status) => {
        if (!residentUI.prefs.wakeWord) return;
        if (status.state === 'granted') assistant.setWakeWord(true);
        else wakePendingGesture = true;
      })
      .catch(() => {
        wakePendingGesture = true;
      });
  } else {
    wakePendingGesture = true;
  }
}
document.addEventListener(
  'pointerdown',
  () => {
    if (residentUI.prefs.wakeWord) {
      if (wakePendingGesture) syncWakeWord(true);
      else if (typeof assistant !== 'undefined') assistant.resumeWake?.();
    }
  },
  true,
);
document.addEventListener(
  'keydown',
  () => {
    if (residentUI.prefs.wakeWord) {
      if (wakePendingGesture) syncWakeWord(true);
      else if (typeof assistant !== 'undefined') assistant.resumeWake?.();
    }
  },
  true,
);
residentUI.onChange = (key) => {
  if (residentUI.prefs.mode === 'instant' && !tour && !review && residentQueue.jobs.length) residentQueue.flush();
  if (key === 'tts' && !residentUI.prefs.tts) tts.stop();
  if (key === 'ttsVolume' || key === 'tts') tts.syncVolume();
  if (key === 'wakeWord') syncWakeWord(true);
  else if (!key) syncWakeWord(false);
  if (!key || key === 'country' || key === 'festivalDecor' || key === 'festivalPreview') {
    if (key === 'festivalPreview' && !suppressFestivalLabelReset) festivalPreviewLabel = '';
    syncFestival();
  }
  camera?.resident.preferences();
  renderRoom();
};
residentUI.onPreviewVoice = (lang, speed) => {
  unlock();
  const samples = {
    zh: '你好，我是小栖。很高兴为你控制家里的灯光和窗帘。',
    en: 'Hi, I am Miya. I am happy to help with your home lights and curtains.',
    ja: 'こんにちは、Miyaです。お部屋の照明やカーテンをお手伝いします。',
    ko: '안녕하세요, Miya예요. 집 안의 조명과 커튼을 도와드릴게요.',
    fr: 'Bonjour, je suis Miya. Je suis ravie de vous aider avec les lumières et les rideaux.',
  };
  const chosen = Object.hasOwn(samples, lang) ? lang : 'zh';
  tts.speak(samples[chosen], { lang: chosen, speed, force: true, forceLang: true });
};
const modal = $('#modal'),
  labels = {
    resolved: ['已补充目标', 'Check', 'good'],
    expired: ['追问已结束', 'CircleStop', 'warn'],
    queued: ['已排队', 'History', 'purple'],
    running: ['正在执行', 'CirclePlay', 'purple'],
    done: ['已执行', 'CircleCheck', 'good'],
    same: ['无需操作', 'Check', 'good'],
    ask: ['等待补充', 'MessageSquare', 'purple'],
    query: ['只读查询', 'Eye', 'purple'],
    cancelled: ['已取消', 'CircleStop', 'warn'],
    denied: ['权限不足', 'ShieldAlert', 'warn'],
    failed: ['执行失败', 'CircleX', 'bad'],
    invalid: ['未执行', 'Info', 'warn'],
    role: ['身份切换', 'UserRound', 'purple'],
  },
  labelsI18n = {
    en: {
      resolved: 'Clarified',
      expired: 'Ended',
      queued: 'Queued',
      running: 'Running',
      done: 'Done',
      same: 'No change',
      ask: 'Waiting for reply',
      query: 'Status check',
      cancelled: 'Cancelled',
      denied: 'Not allowed',
      failed: 'Failed',
      invalid: 'Not executed',
      role: 'Role switched',
      detail: 'Details',
    },
    ja: {
      resolved: '補足済み',
      expired: '確認終了',
      queued: '待機中',
      running: '実行中',
      done: '実行済み',
      same: '変更なし',
      ask: '確認待ち',
      query: '状態確認',
      cancelled: 'キャンセル',
      denied: '権限なし',
      failed: '実行失敗',
      invalid: '未実行',
      role: '権限切替',
      detail: '判定詳細',
    },
    ko: {
      resolved: '대상 지정됨',
      expired: '확인 종료',
      queued: '대기 중',
      running: '실행 중',
      done: '실행 완료',
      same: '변경 없음',
      ask: '추가 입력 대기',
      query: '상태 조회',
      cancelled: '취소됨',
      denied: '권한 없음',
      failed: '실행 실패',
      invalid: '미실행',
      role: '역할 전환',
      detail: '판정 과정',
    },
    fr: {
      resolved: 'Précisé',
      expired: 'Terminé',
      queued: 'En file',
      running: 'En cours',
      done: 'Effectué',
      same: 'Aucun changement',
      ask: 'En attente',
      query: 'État consulté',
      cancelled: 'Annulé',
      denied: 'Accès refusé',
      failed: 'Échec',
      invalid: 'Non exécuté',
      role: 'Rôle changé',
      detail: 'Détails',
    },
  };
function result(e, detail = true) {
  const [zhText, ic, color] = labels[e.code];
  const lang = e.lang || 'zh';
  const pack = labelsI18n[lang];
  const text = pack?.[e.code] || zhText;
  const detailText = pack?.detail || '判定过程';
  return `<div class="result ${color}">${icon(ic)}${text}${detail ? `<button class="more" data-step="${e.id}">${detailText}${icon('ChevronRight')}</button>` : ''}</div>`;
}
function steps(e) {
  return `<div class="steps">${e.steps.map(([a, b]) => `<div class="step">${escapeHTML(a)}<span>${escapeHTML(b)}</span></div>`).join('')}</div>`;
}
function toast(s) {
  clearTimeout(toastTimer);
  $('#toast').textContent = s;
  $('#toast').classList.add('visible');
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 2750);
}
function dialog(title, html) {
  $('#dtitle').textContent = title;
  $('#dbody').innerHTML = html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
$('#close').onclick = () => modal.close();
modal.addEventListener('click', (e) => {
  if (e.target === modal) {
    let b = modal.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      modal.close();
  }
});
const roleIcon = (r) =>
  `<span class="avatar ${r ? 'guest' : ''}">${icon(r ? 'UserRound' : 'Crown')}</span>`;
$('#tags').onclick = () => {
  showPins = !showPins;
  $('#pins').hidden = !showPins;
  $('#tags').classList.toggle('active', showPins);
  $('#tags').innerHTML = icon(showPins ? 'ScanEye' : 'EyeOff');
  $('#tags').title = showPins ? '隐藏标注' : '显示标注';
  $('#tags').setAttribute('aria-label', $('#tags').title);
};
const pinIDs = [0, 1, 2, 3, 4, 5, 8, 17];
$('#pins').innerHTML = zoneNames
  .map((r, i) => `<button data-device="${pinIDs[i]}" class="pin">${r}<i></i></button>`)
  .join('');
let pageOfDevices = 0;
const panels = [
  [0, 6, 16, 18],
  [1, 7, 12, 2, 13, 14],
  [3, 4, 9, 5, 8, 15, 17],
  [10, 19, 11],
];
function panelFor(i) {
  return panels.findIndex((a) => a.includes(i));
}
// Use the existing card slot, not a popover over the scene or the cat controls.
const curtainPanel = $('#curtainPanel'),
  curtainToggle = $('#curtainToggle');
curtainPanel.innerHTML = [...curtainRooms, '全屋']
  .map((room, i) => {
    const all = i === curtainRooms.length,
      key = all ? 'all' : i;
    const name = (all ? '所有' : room) + '窗帘';
    return `<div class="curtainCard" role="group" aria-label="${room}窗帘">
    ${all ? `<div class="curtainRoom">${icon('House')}${room}<small></small></div>` : `<button class="curtainRoom" data-window="${i}" title="转向${name}" aria-label="查看${name}近景"><span class="curtainGlyph" aria-hidden="true"></span>${room}<svg class="toWindow" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9" /></svg><small></small></button>`}
    <div class="curtainActions">
      <button data-curtain="${key}" data-action="open" aria-label="打开${name}">${all ? '全开' : '打开'}</button>
      <button data-curtain="${key}" data-action="close" aria-label="关闭${name}">${all ? '全关' : '关闭'}</button>
    </div></div>`;
  })
  .join('');
const curtainCards = $$('.curtainCard');
let displayedCurtains, curtainFrame;
function paintCurtainProgress() {
  const targets = camera?.curtains ?? displayedCurtains;
  const amounts = camera?.curtainAmounts ?? targets.map(Number);
  let moving = false;
  targets.forEach((closed, i) => {
    const card = curtainCards[i],
      status = card.querySelector('small');
    const busy = amounts[i] !== Number(closed);
    moving ||= busy;
    card.style.setProperty('--fold', `${23 + 27 * amounts[i]}%`);
    const aim = actorMode() ? residentQueue.planned(curtainIds[i]) : closed;
    const text = aim !== closed ? (aim ? '待关闭' : '待打开') : busy ? (closed ? '关闭中' : '打开中') : valueText(curtainIds[i], closed);
    if (status.textContent !== text) status.textContent = text;
  });
  if (moving) curtainFrame = requestAnimationFrame(paintCurtainProgress);
}
function renderCurtains() {
  const targets = review ? review.afterCurtains : lab.s.curtains;
  // A view change also calls renderRoom. Only push a new commit or snapshot to the tracks.
  if (displayedCurtains !== targets) {
    const current = camera?.curtains;
    if (current)
      targets.forEach((closed, i) => {
        if (closed !== current[i]) camera.setCurtain(i, closed);
      });
    displayedCurtains = targets;
  }
  cancelAnimationFrame(curtainFrame);
  if (curtainPanel.hidden) return;
  const state = camera?.curtains ?? targets;
  curtainCards.forEach((card, i) => {
    const all = i === curtainRooms.length;
    const ids = all ? curtainIds : [curtainIds[i]];
    const locked = ids.some((id) => !allowed(lab.s.role, id));
    const reason = review
      ? '正在回看只读快照'
      : tour
        ? '正在演示'
        : locked
          ? '访客仅可控制客厅窗帘'
          : '';
    card.title = reason;
    const preview = card.querySelector('[data-window]');
    if (preview) preview.disabled = !!reason || !camera;
    card.querySelectorAll('[data-curtain]').forEach((button) => {
      button.disabled = !!reason;
      const closed = button.dataset.action === 'close';
      button.setAttribute(
        'aria-pressed',
        all ? state.every((v) => v === closed) : state[i] === closed,
      );
    });
    if (all)
      card.querySelector('small').textContent = locked
        ? '仅限客厅'
        : `${state.filter(Boolean).length} / ${state.length} 已关`;
  });
  paintCurtainProgress();
}
orbitReady.then(() => {
  displayedCurtains = null;
  renderCurtains();
});
function showCurtains(open) {
  curtainToggle.setAttribute('aria-expanded', open);
  curtainPanel.hidden = !open;
  $('#devices').inert = open;
}
curtainToggle.onclick = () => {
  showCurtains(curtainPanel.hidden);
  renderRoom();
};
function submitCommand(text) {
  // Also respect targets changed directly through the scene API, never the in-flight amounts.
  const current = camera?.curtains;
  if (current) lab.s.curtains = current;
  const e = lab.submit(text, actorMode() ? residentQueue : null, residentUI.prefs.magic);
  if (actorMode()) camera.resident.sync();
  return e;
}
const globalLights = [$('#allLightsOn'), $('#allLightsOff')];
function localizedEventReply(e, lang) {
  if (!e || lang === 'zh') return '';
  const code = e.code;
  const table = {
    en: {
      ask: lab.s.ask?.device === 'curtain' ? 'Which curtain would you like to adjust?' : 'Which room would you like to control?',
      done: 'Done.',
      queued: 'Got it, on the way.',
      running: 'Working on it.',
      same: 'It is already set that way.',
      cancelled: 'Cancelled.',
      denied: 'Guest mode cannot control this device.',
      failed: 'Action failed. Please try again.',
    },
    ja: {
      ask: lab.s.ask?.device === 'curtain' ? 'どの部屋のカーテンを操作しますか？' : 'どの部屋の照明を操作しますか？',
      done: '完了しました。',
      queued: 'かしこまりました。',
      running: '操作しています。',
      same: 'すでにその状態です。',
      cancelled: 'キャンセルしました。',
      denied: 'ゲスト権限では操作できません。',
      failed: '操作に失敗しました。もう一度お試しください。',
    },
    ko: {
      ask: lab.s.ask?.device === 'curtain' ? '어느 방 커튼을 조작할까요?' : '어느 방 조명을 조작할까요?',
      done: '완료했어요.',
      queued: '알겠어요, 곧 처리할게요.',
      running: '처리 중이에요.',
      same: '이미 그 상태예요.',
      cancelled: '취소했어요.',
      denied: '게스트 권한으로는 제어할 수 없어요.',
      failed: '실행에 실패했어요. 다시 시도해 주세요.',
    },
    fr: {
      ask: lab.s.ask?.device === 'curtain' ? 'Quel rideau voulez-vous régler ?' : 'Quelle pièce voulez-vous contrôler ?',
      done: 'C’est fait.',
      queued: 'D’accord, je m’en occupe.',
      running: 'En cours.',
      same: 'C’est déjà dans cet état.',
      cancelled: 'Annulé.',
      denied: 'Le mode invité ne peut pas contrôler cet appareil.',
      failed: 'Échec de l’opération. Veuillez réessayer.',
    },
  };
  return table[lang]?.[code] || '';
}
function directSwitch(command, { displayText = '', lang = 'zh' } = {}) {
  if (review || tour) return;
  const e = submitCommand(command);
  if (e && lang && lang !== 'zh') {
    e.lang = lang;
    if (displayText) e.displayText = displayText;
    const loc = localizedEventReply(e, lang);
    if (loc) e.displayMsg = loc;
  }
  render();
}
for (const button of globalLights) button.onclick = () => directSwitch(button.getAttribute('aria-label'));
$('#devices').onclick = (e) => {
  const button = e.target.closest('[data-power]');
  if (!button || button.disabled || review || tour) return;
  const i = Number(button.dataset.power),
    on = !!(actorMode() ? residentQueue.planned(i) : lab.s.dev[i]),
    focused = document.activeElement === button;
  if (i === speakerId) {
    unlock();
    void toggleLivingSpeaker(!on);
    if (focused) $(`[data-power="${i}"]`)?.focus({ preventScroll: true });
    return;
  }
  directSwitch((on ? '关闭' : '打开') + Names[i]);
  if (focused) $(`[data-power="${i}"]`)?.focus({ preventScroll: true });
};
curtainPanel.onclick = (e) => {
  const preview = e.target.closest('[data-window]');
  if (preview && !preview.disabled && !review && !tour && !curtainPanel.hidden)
    return camera?.lookAtCurtain(+preview.dataset.window);
  const button = e.target.closest('[data-curtain]');
  if (!button || button.disabled || review || tour || curtainPanel.hidden) return;
  const { curtain, action } = button.dataset;
  const target = curtain === 'all' ? '所有' : curtainRooms[+curtain];
  directSwitch((action === 'close' ? '关闭' : '打开') + target + '窗帘');
};
$('#deviceNav').onclick = (e) => {
  const target = e.target.closest('[data-panel]');
  if (!target) return;
  showCurtains(false);
  pageOfDevices = +target.dataset.panel;
  renderRoom();
};
function renderRoom() {
  const s = lab.s,
    d = review ? review.after : s.dev,
    cctState = review ? review.afterCct || s.cct : s.cct,
    fanState = review ? review.afterFan || s.fan : s.fan;
  illuminate(d, { cct: cctState, fan: fanState });
  if ((!s.dev[speakerId] || review) && qiguangMusic.isExternalActive()) {
    qiguangMusic.pause();
  }
  // Real audio is driven exclusively by QQ Music (qiguangMusic); never silently pretend built-in synth is playing.
  music(false);
  const runningCount = d.filter((v, i) => v || (isFanLight(i) && (fanState?.[i] || 0) > 0)).length;
  $('#stats').innerHTML = review
    ? `回看 #${review.id} <b>·</b> 只读快照`
    : `${runningCount} / ${Names.length} 台设备运行中`;
  $$('#pins button').forEach((el, i) => {
    el.classList.toggle('off', !zoneIds[i].some((j) => d[j]));
    el.title = zoneIds[i].map((k) => `${Names[k]} · ${valueText(k, d[k])}`).join('，');
    el.setAttribute('aria-label', el.title);
  });
  $$('#deviceNav button').forEach((el, i) =>
    el.setAttribute('aria-pressed', String(curtainPanel.hidden && pageOfDevices === i)),
  );
  renderCurtains();
  const lit = lightIds.filter((i) => actorMode() ? residentQueue.planned(i) : d[i]).length;
  const restriction = review ? '回看中，设备只读' : tour ? '演示中，设备只读' : s.role ? '仅屋主可控制全屋照明' : '';
  for (const button of globalLights) {
    const on = button.id === 'allLightsOn';
    const count = on ? lightIds.length - lit : lit;
    const status = on ? '灯已全开' : '灯已全关';
    button.disabled = !!restriction || !count;
    button.title = restriction || (!count ? status : on ? `打开未亮的 ${count} 路灯光` : `关闭亮着的 ${count} 路灯光`);
    const pending = actorMode() && lightIds.some(i => !!residentQueue.planned(i) !== !!d[i]);
    button.querySelector('span').textContent = count || pending ? button.getAttribute('aria-label') : status;
    if (pending && !count) button.title = '已安排，等待动作到位';
  }
  const cardSub = (i) => {
    if (isFanLight(i)) {
      const f = fanState?.[i] || 0;
      if (d[i] && f) return `${d[i]}% · 风扇${f}档`;
      if (f) return `灯关 · 风扇${f}档`;
      return d[i] ? `${d[i]}% · ${cctState?.[i] ?? 4000}K` : '已关闭';
    }
    if (i === speakerId) {
      const ms = qiguangMusic.getState();
      if (ms.loading) return 'QQ 音乐 · 缓冲中…';
      if (ms.playing && ms.current) return `QQ 音乐 · ${ms.current.name.slice(0, 10)}`;
      if (ms.current) return `已暂停 · ${ms.current.name.slice(0, 10)}`;
      if (ms.status.serviceAvailable === false) return '双 HomePod · 服务离线';
      if (ms.status.loggedIn === false) return '双 HomePod · 未授权';
      return '双 HomePod · 未播放';
    }
    return `${d[i] && isLight(i) ? '亮度 ' : ''}${valueText(i, d[i])}`;
  };
  $('#devices').innerHTML = panels[pageOfDevices]
    .map(
      (i) =>
        `<div class="deviceSlot"><button class="device ${d[i] || (isFanLight(i) && (fanState?.[i] || 0) > 0) ? 'on' : ''}" data-device="${i}" aria-label="${Names[i]}，${valueText(i, d[i])}">${icon(Icons[i])}<strong>${Names[i]}</strong><small>${cardSub(i)}</small></button><button class="powerSwitch" role="switch" data-power="${i}" aria-checked="${!!d[i]}" aria-label="${Names[i]}开关" title="${d[i] ? '关闭' : '打开'}${Names[i]}" ${review || tour || !allowed(s.role, i) ? 'disabled' : ''}></button></div>`,
    )
    .join('');
  if (actorMode()) for (const i of panels[pageOfDevices]) {
    const next = residentQueue.planned(i);
    if (next === d[i]) continue;
    const toggle = $(`[data-power="${i}"]`);
    toggle.setAttribute('aria-busy','true');
    toggle.title = `已安排${next ? '打开' : '关闭'}，再点一次取消`;
    toggle.previousElementSibling.querySelector('small').textContent = next ? '待打开' : '待关闭';
  }
  $('#who').innerHTML = roleIcon(s.role) + Roles[s.role] + icon('ChevronDown');
  $('#who').setAttribute('aria-label', `当前为${Roles[s.role]}，切换身份`);
  $('#fault').classList.toggle('armed', s.fault);
  $('#fault span').textContent = s.fault ? '下次执行会失败' : '模拟失败';
  $('#fault').setAttribute('aria-pressed', String(s.fault));
  $('#fault').title = '让下一条确实需要变更设备的指令失败一次';
}
function renderHistory() {
  const { log } = lab;
  $('#history').innerHTML = !log.length
    ? `<div class="blank">${icon('History')}<h3>还没有执行记录</h3><p>发出一句指令，就能查看它是如何被判定的。</p><button class="pill" data-say="把灯打开">试试“把灯打开”</button></div>`
    : `<div class="histHead"><span>${log.length} 条记录 · 仅保存在本页</span><button id="export">${icon('FileDown')}导出</button></div>` +
      [...log]
        .reverse()
        .map(
          (e) =>
            `<article class="record"><div class="hdr"><small>#${String(e.id).padStart(2, '0')}　${Roles[e.role]}</small>${result(e, false)}</div><strong>${escapeHTML(e.displayText || e.text)}</strong><p>${escapeHTML(e.displayMsg || e.msg)}</p><div class="hdr"><details ${e === log.at(-1) ? 'open' : ''}><summary>${labelsI18n[e.lang]?.detail || '判定过程'}</summary>${steps(e)}</details></div><button data-review="${e.id}" class="more pill" style="margin-top:13px;padding:5px 9px;font-size:12px">${icon('Eye')}回看此刻</button></article>`,
        )
        .join('');
  if ($('#export'))
    $('#export').onclick = () => {
      const blob = new Blob(
        [
          JSON.stringify(
            {
              说明: '栖光本地模拟，不是真实设备记录。设备 0 为关闭；beforeCurtains 和 afterCurtains 按窗帘列表排序，true 为关闭。',
              设备: Names,
              窗帘: curtainRooms,
              身份: Roles,
              记录: log,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      );
      const src = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = src;
      a.download = '栖光-实验记录.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(src), 1000);
    };
}
function render() {
  renderRoom();
  assistant.sync();
  updateTour();
}
let saySeq = 0;
let activeController = null;
function interruptReply() {
  saySeq++;
  activeController?.abort();
  activeController = null;
  tts.stop();
}
const chatHistory = [];
function recordTurn(userText, replyText, actions = []) {
  if (userText) chatHistory.push({ role: 'user', content: String(userText).slice(0, 200) });
  if (replyText || (Array.isArray(actions) && actions.length)) {
    const compact = JSON.stringify({
      reply: String(replyText || '').slice(0, 140),
      actions: Array.isArray(actions) ? actions.slice(0, 6) : [],
    });
    chatHistory.push({ role: 'assistant', content: compact });
  }
  while (chatHistory.length > 8) chatHistory.shift();
}
function scheduleFollowUpListen(seq) {
  const start = () => {
    setTimeout(() => {
      if (seq !== saySeq || document.hidden || review || tour || $('dialog[open]')) return;
      if (tts.speaking) return;
      assistant.listen({ followUp: true });
    }, 260);
  };
  if (tts && typeof tts.whenIdle === 'function') tts.whenIdle(start);
  else start();
}
const thinkingLabels = {
  zh: '小栖正在理解…',
  en: 'Miya is thinking…',
  ja: 'Miya が考えています…',
  ko: 'Miya가 생각하고 있어요…',
  fr: 'Miya réfléchit…',
};
const fallbackMessages = {
  noConfig: {
    zh: '请先打开右上角设置，在“大模型配置”中填写并保存模型连接信息。',
    en: 'Please open Settings in the top-right corner and save your LLM configuration first.',
    ja: '右上の設定から「モデル設定」を開き、接続情報を保存してください。',
    ko: '오른쪽 위 설정에서 모델 연결 정보를 먼저 입력하고 저장해 주세요.',
    fr: 'Veuillez ouvrir les paramètres en haut à droite et enregistrer votre configuration de modèle.',
  },
  unsure: {
    zh: '我还不确定要操作什么，请换种说法。',
    en: "I'm not sure what to do. Could you say that another way?",
    ja: 'よく分かりませんでした。別の言い方で教えていただけますか？',
    ko: '무엇을 도와드릴지 잘 모르겠어요. 다시 말씀해 주시겠어요?',
    fr: 'Je ne suis pas sûre de comprendre. Pouvez-vous reformuler ?',
  },
  error: {
    zh: '模型解析失败，设备状态未改变。',
    en: 'Could not process that request. No devices were changed.',
    ja: 'リクエストを処理できませんでした。デバイスの状態は変更されていません。',
    ko: '요청을 처리하지 못했어요. 기기 상태는 변경되지 않았습니다.',
    fr: 'Impossible de traiter cette demande. Aucun appareil n’a été modifié.',
  },
  network: {
    zh: '无法连接模型服务，请检查设置与网络。',
    en: 'Unable to reach the model service. Please check your settings and network.',
    ja: 'モデルサービスに接続できません。設定とネットワークをご確認ください。',
    ko: '모델 서비스에 연결할 수 없어요. 설정과 네트워크를 확인해 주세요.',
    fr: 'Impossible de joindre le service du modèle. Vérifiez vos paramètres et votre réseau.',
  },
};
function localizeModelError(rawMessage, lang) {
  const m = String(rawMessage || '');
  if (!lang || lang === 'zh') return m || fallbackMessages.error.zh;
  if (/无法连接|代理|HTTP|网络/.test(m)) return fallbackMessages.network[lang] || fallbackMessages.network.en;
  if (/模型配置|Base URL/.test(m)) return fallbackMessages.noConfig[lang] || fallbackMessages.noConfig.en;
  return fallbackMessages.error[lang] || fallbackMessages.error.en;
}
async function say(t, auto = false, { fromVoice = false, lang: hintLang } = {}) {
  t = t.trim();
  if (!t) return;
  if (!auto && tour) {
    endTour(true);
    return;
  }
  if (review) exitReview();
  if (/音响|音乐|音箱/.test(t)) unlock();
  if (!auto) {
    assistant.dismiss();
    tts.stop();
    activeController?.abort();
    unlock();
  }
  if (auto) {
    submitCommand(t);
    render();
    return;
  }
  if (typeof matchWakeWord === 'function') {
    const wakeHit = matchWakeWord(t);
    if (wakeHit) {
      residentUI.sound('wake');
      const wakeLang = wakeHit.command && typeof detectDialogLang === 'function'
        ? detectDialogLang(wakeHit.command, wakeHit.lang)
        : wakeHit.lang;
      assistant.setLang?.(wakeLang);
      if (!wakeHit.command) {
        const seq = ++saySeq;
        assistant.announce(wakeHit.wakeText, 'bubble');
        const greet = {
          zh: '我在呢，我是小栖，请问有什么可以帮您？',
          ja: 'はい、Miyaです。何かお手伝いしましょうか？',
          ko: '네, Miya예요. 무엇을 도와드릴까요?',
          fr: 'Bonjour ! Je suis Miya, comment puis-je vous aider ?',
          en: "Hi! I'm Miya. How can I help?",
        }[wakeHit.lang] || "Hi! I'm Miya. How can I help?";
        assistant.announce(greet);
        if (fromVoice) {
          tts.speak(greet, {
            lang: wakeHit.lang,
            forceLang: true,
            onDone: () => {
              if (seq === saySeq) assistant.listen({ followUp: true });
            },
          });
        } else {
          tts.speak(greet, { lang: wakeHit.lang, forceLang: true });
        }
        return;
      }
      t = wakeHit.command;
      hintLang = wakeLang;
    }
  }
  const activeLang = typeof detectDialogLang === 'function'
    ? detectDialogLang(t, hintLang || assistant.lang || 'zh')
    : hintLang || 'zh';
  assistant.setLang?.(activeLang);
  const seq = ++saySeq;
  const controller = (activeController = new AbortController());
  await modelCommand.ready();
  if (seq !== saySeq) return;
  if (!modelCommand.validConfig(modelCommand.settings())) {
    const msg = fallbackMessages.noConfig[activeLang] || fallbackMessages.noConfig.zh;
    assistant.announce(msg);
    tts.speak(msg, { lang: activeLang });
    return;
  }
  const pending = assistant.announce(thinkingLabels[activeLang] || thinkingLabels.zh);
  let streamedText = '';
  let spokeReply = false;
  try {
    const current = camera?.curtains;
    if (current) lab.s.curtains = current;
    const catInfo = camera?.cat;
    const resInfo = camera?.resident?.info;
    const nowDate = new Date();
    const pad2 = (n) => String(n).padStart(2, '0');
    const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const wx = window.qiguangWeather;
    const wxTemp = wx?.temp || $('#wxTemp')?.textContent?.trim() || '';
    const wxAvailable = Boolean(wx ? wx.available : wxTemp);
    const liveResidents = camera?.residents || [];
    const livePets = camera?.pets || [];
    const roomNames = ['客厅', '餐区', '主卧', '次卧', '厨房', '卫生间', '阳台', '玄关', '过道'];
    const roomsSummary = Object.fromEntries(
      roomNames.map((rm) => [
        rm,
        {
          residents: liveResidents.filter((r) => r.room === rm).map((r) => ({ name: r.name, status: r.status })),
          pets: livePets.filter((p) => p.room === rm).map((p) => ({ name: p.name, species: p.speciesLabel, perch: p.perch, status: p.status })),
        },
      ]),
    );
    const context = {
      time: {
        date: `${nowDate.getFullYear()}-${pad2(nowDate.getMonth() + 1)}-${pad2(nowDate.getDate())}`,
        time: `${pad2(nowDate.getHours())}:${pad2(nowDate.getMinutes())}`,
        weekday: weekdays[nowDate.getDay()],
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
      },
      devices: Object.fromEntries(Names.map((n, i) => [n, deviceDetailText(i, lab.s)])),
      curtains: Object.fromEntries(curtainRooms.map((n, i) => [n + '窗帘', valueText(Names.length + i, lab.s.curtains[i])])),
      music: qiguangMusic.getContext(false),
      role: lab.s.role ? 'guest' : 'owner',
      pendingQuestion: lab.s.ask,
      residents: liveResidents,
      pets: livePets,
      rooms: roomsSummary,
      festival: currentFestivalState
        ? {
            country: currentFestivalState.countryLabel,
            isPreview: !!currentFestivalState.isPreview,
            previewTheme: residentUI.prefs.festivalPreview || 'auto',
            decorEnabled: residentUI.prefs.festivalDecor !== false,
            today: currentFestivalState.active
              ? {
                  name: currentFestivalState.active.name,
                  category: currentFestivalState.active.category,
                  theme: currentFestivalState.active.theme,
                  tip: currentFestivalState.active.tip,
                }
              : null,
            upcoming: currentFestivalState.upcoming,
          }
        : null,
      resident: resInfo
        ? {
            name: resInfo.name || '我',
            room: resInfo.room || $('#residentRoom')?.textContent?.trim() || '',
            status: resInfo.status || $('#residentStatus')?.textContent?.trim() || '',
          }
        : null,
      cat: catInfo
        ? {
            name: catInfo.name || '灿灿',
            species: catInfo.species || 'cat',
            room: catInfo.room || '',
            perch: catInfo.perch || '',
            behavior: catInfo.behavior || '',
            sleeping: catInfo.behavior === 'sleep',
            status: catInfo.status || $('#catStatus')?.textContent?.trim() || '',
          }
        : null,
      weather: wxAvailable
        ? {
            available: true,
            city: wx?.city || $('#wxCity')?.textContent?.trim() || '',
            source: wx?.source || '',
            temp: wxTemp,
            tempRange: wx?.tempMin && wx?.tempMax ? `${wx.tempMin}～${wx.tempMax}` : '',
            sky: wx?.sky || $('#wxSky')?.textContent?.trim() || '',
            humidity: wx?.humidity || '',
            phase: wx?.phase || $('#wxPhase')?.textContent?.trim() || '',
            cityTime: wx?.cityTime || '',
            sunrise: wx?.sunrise || '',
            sunset: wx?.sunset || '',
          }
        : {
            available: false,
            city: wx?.city || '',
            note: '当前尚未获取到实时室外天气数据，请如实告知用户可点击页面顶部天气栏选择城市或刷新，切勿猜测或编造天气。',
          },
    };
    const result = await modelCommand.resolveStream(t, context, {
      signal: controller.signal,
      history: chatHistory,
      lang: activeLang,
      onReplyDelta(delta, complete) {
        if (seq !== saySeq || review || tour) return;
        if (delta) {
          streamedText += delta;
          assistant.update(pending, streamedText);
          tts.push(delta, { lang: activeLang });
          spokeReply = true;
        }
        if (complete) tts.flush({ lang: activeLang });
      },
    });
    if (seq !== saySeq || review || tour) {
      pending?.remove();
      return;
    }
    if (!result.actions.length) {
      const replyText = result.reply || fallbackMessages.unsure[activeLang] || fallbackMessages.unsure.en;
      assistant.update(pending, replyText);
      recordTurn(t, replyText, []);
      if (!spokeReply) tts.speak(replyText, { lang: activeLang });
      else tts.flush({ lang: activeLang });
      // Continue listening seamlessly in full-duplex voice dialogue or when assistant asks a follow-up question.
      if (fromVoice && (residentUI.prefs.fullDuplex !== false || lab.s.ask || /[？?]\s*$/.test(replyText))) {
        scheduleFollowUpListen(seq);
      }
      return;
    }
    if (!streamedText) {
      if (result.reply) {
        assistant.update(pending, result.reply);
        tts.speak(result.reply, { lang: activeLang });
        spokeReply = true;
      } else {
        pending?.remove();
      }
    } else {
      tts.flush({ lang: activeLang });
    }
    let lastEvent = null;
    for (const action of result.actions) {
      if (action.kind === 'music') {
        const musicNote = await executeMusicAction(action, activeLang);
        if (musicNote) {
          if (musicNote.override || !result.reply) {
            assistant.update(pending, musicNote.text);
            if (!spokeReply || musicNote.speak) {
              tts.speak(musicNote.text, { lang: activeLang });
              spokeReply = true;
            }
          } else {
            const combined = `${result.reply}\n${musicNote.text}`;
            assistant.update(pending, combined);
            if (musicNote.speak) {
              tts.speak(musicNote.text, { lang: activeLang });
              spokeReply = true;
            }
          }
        }
        continue;
      }
      if (action.kind === 'festival') {
        if (action.op === 'preview' && action.theme) {
          festivalPreviewLabel = action.label || '';
          suppressFestivalLabelReset = true;
          try {
            if (residentUI.prefs.festivalDecor === false) residentUI.prefs.festivalDecor = true;
            residentUI.prefs.festivalPreview = action.theme;
          } finally {
            suppressFestivalLabelReset = false;
          }
          syncFestival();
        } else if (action.op === 'reset') {
          festivalPreviewLabel = '';
          residentUI.prefs.festivalPreview = 'auto';
          syncFestival();
        } else if (action.op === 'off') {
          festivalPreviewLabel = '';
          residentUI.prefs.festivalPreview = 'auto';
          residentUI.prefs.festivalDecor = false;
          syncFestival();
        }
        continue;
      }
      if (action.kind === 'resident') {
        camera?.commandResident?.(action.target || '', action.op, { room: action.room || '' });
        continue;
      }
      if (action.kind === 'cat') {
        const allPets = camera?.pets || [];
        if (!allPets.length) continue;
        if (['perch', 'down', 'goto', 'sleep', 'wake', 'walk', 'leave'].includes(action.op)) {
          camera?.commandPet?.(action.target || '', action.op, {
            room: action.room || '',
            place: action.place || '',
          });
          continue;
        }
        const matched =
          (action.target && allPets.find((p) => p.name === action.target || p.name.includes(action.target))) ||
          allPets[0];
        if (matched && (action.target || ['pet', 'paw', 'toy'].includes(action.op) || !actorMode())) {
          camera?.focusPet?.(matched.id, action.op === 'play' ? 'toy' : action.op);
        } else if (camera?.cat?.playing && ['pet', 'paw', 'toy'].includes(action.op)) {
          $(`#catBar [data-play="${action.op}"]`)?.click();
        } else {
          camera?.resident?.activity('play', { force: true });
        }
        continue;
      }
      // Ignore stray cancel actions when there is no pending question or queued resident job
      // (e.g. user said "Nothing" after a greeting), unless the user is cancelling an active festival preview.
      if (action.kind === 'cancel' && !lab.s.ask && !residentQueue.jobs.length) {
        if (currentFestivalState?.isPreview && /节日|氛围|预览|装饰|正常|恢复|取消|festival|preview|decor|normal|reset|cancel|通常|戻/i.test(t)) {
          festivalPreviewLabel = '';
          residentUI.prefs.festivalPreview = 'auto';
          syncFestival();
        }
        continue;
      }
      if (action.kind === 'set' && Array.isArray(action.targets) && action.targets.includes('客厅音响')) {
        const wantOn = action.op === 'on';
        const res = await toggleLivingSpeaker(wantOn, { lang: activeLang, announce: false });
        if (!res.ok) {
          assistant.update(pending, res.message);
          tts.speak(res.message, { lang: activeLang });
          spokeReply = true;
        } else if (res.message && !result.reply) {
          assistant.update(pending, res.message);
        }
        const rest = action.targets.filter((name) => name !== '客厅音响');
        if (!rest.length) continue;
        action.targets = rest;
      }
      const liveCurtains = camera?.curtains;
      if (liveCurtains) lab.s.curtains = liveCurtains;
      lastEvent = lab.submitAction(t, action, actorMode() ? residentQueue : null, residentUI.prefs.magic);
      if (lastEvent) {
        lastEvent.lang = activeLang;
        if (result.reply) lastEvent.displayMsg = result.reply;
        else if (activeLang !== 'zh') {
          const loc = localizedEventReply(lastEvent, activeLang);
          if (loc) lastEvent.displayMsg = loc;
        }
      }
      if (actorMode()) camera.resident.sync();
      render();
    }
    if (lastEvent?.code === 'ask') pending?.remove();
    recordTurn(t, result.reply || lastEvent?.displayMsg || lastEvent?.msg || '', result.actions);
    if (!spokeReply && (lastEvent?.displayMsg || lastEvent?.msg)) {
      tts.speak(lastEvent.displayMsg || lastEvent.msg, { lang: activeLang });
    }
    // Keep continuous voice dialogue open in full-duplex mode or when waiting for clarification (ask).
    if (fromVoice && (residentUI.prefs.fullDuplex !== false || lab.s.ask || lastEvent?.code === 'ask')) {
      scheduleFollowUpListen(seq);
    }
  } catch (error) {
    if (error?.name === 'AbortError') {
      if (!streamedText) pending?.remove();
      return;
    }
    const msg = localizeModelError(error?.message, activeLang);
    assistant.update(pending, msg);
    if (seq === saySeq && !spokeReply) tts.speak(msg, { lang: activeLang });
  } finally {
    if (activeController === controller) activeController = null;
  }
}
$('#form').onsubmit = (e) => {
  e.preventDefault();
  const input = $('#input');
  if (!input.value.trim()) {
    input.focus();
    return;
  }
  const text = input.value;
  input.value = '';
  say(text);
};
$('#fault').onclick = () => {
  if (tour) return endTour(true);
  if (review) exitReview();
  lab.s.fault = !lab.s.fault;
  renderRoom();
  toast(lab.s.fault ? '下一次实际变更会失败一次。查询和追问不会消耗它。' : '已取消故障模拟');
};
function showSteps(e) {
  const titlePrefix = { en: 'Command #', ja: 'コマンド #', ko: '명령 #', fr: 'Commande #' }[e.lang] || '指令 #';
  dialog(
    titlePrefix + e.id,
    `<p>“${escapeHTML(e.displayText || e.text)}”</p><div style="margin-top:9px">${result(e, false)}</div>${steps(e)}`,
  );
}
modal.onclose = () => {
  activeModalDevice = -1;
  modal.classList.remove('adjust', 'mapOpen');
  illuminate(review ? review.after : lab.s.dev, {
    cct: review ? review.afterCct || lab.s.cct : lab.s.cct,
    fan: review ? review.afterFan || lab.s.fan : lab.s.fan,
  });
};
function exitReview() {
  review = null;
  render();
}
function viewReview(e) {
  if (tour) return toast('请先退出演示再回看。');
  assistant.dismiss();
  tts.stop();
  discardTasks('进入只读回看，已取消未完成操作。');
  review = e;
  render();
}
function switchIdentity() {
  if (tour) return endTour(true);
  if (review) exitReview();
  dialog(
    '切换模拟身份',
    [0, 1]
      .map(
        (i) =>
          `<button data-role="${i}" class="roleChoice ${i === lab.s.role ? 'active' : ''}">${roleIcon(i)}<span>${Roles[i]}<small>${i ? '查看全屋，只能控制客厅设备' : '查看并控制所有设备'}</small></span>${i === lab.s.role ? icon('Check') : ''}</button>`,
      )
      .join('') +
      '<p class="fine">切换时取消尚未完成的操作、指代和追问，已执行的操作保持不变。对话和快照作为实验记录保留，两种身份都能查看。</p>',
  );
}
$('#who').onclick = switchIdentity;
function formatMusicFeedback(key, params = {}, lang = 'zh') {
  const { name = '', singers = '', label = '', vol = 70, err = '' } = params;
  const trackText = singers ? `${singers} 的《${name}》` : `《${name}》`;
  const trackEn = singers ? `"${name}" by ${singers}` : `"${name}"`;
  const table = {
    zh: {
      playing: `正在通过客厅双 HomePod Mini 播放 ${trackText}。`,
      preview: `正在播放 ${trackText}（当前为试听片段，在「设置 → 第三方授权」登录 QQ 音乐会员可解锁完整版）。`,
      replaced: `原版暂不可播，已为你切换可播版本：${trackText}。`,
      needLogin: err || '请先打开右上角设置，在「第三方授权」中扫码登录 QQ 音乐。',
      failed: err || '暂时无法播放该歌曲，请稍后再试或换一首。',
      paused: '已暂停音乐播放。',
      stopped: '已停止播放 QQ 音乐。',
      resumed: `继续为你播放 ${trackText}。`,
      volume: `已将音乐音量调至 ${vol}%。`,
      modeOne: '已切换为单曲循环。',
      modeList: '已切换为列表循环。',
      recommend: label ? `正在为你播放 QQ 音乐「${label}」：${trackText}。` : `正在为你播放 ${trackText}。`,
    },
    en: {
      playing: `Now playing ${trackEn} on the living room HomePod Minis.`,
      preview: `Playing a preview of ${trackEn}. Sign in to QQ Music under Settings → Third-Party Auth for full tracks.`,
      replaced: `Switched to a playable version of ${trackEn}.`,
      needLogin: 'Please sign in to QQ Music first under Settings → Third-Party Auth.',
      failed: err || 'Unable to play that track right now. Please try another song.',
      paused: 'Music paused.',
      stopped: 'Music stopped.',
      resumed: `Resuming ${trackEn}.`,
      volume: `Music volume set to ${vol}%.`,
      modeOne: 'Switched to repeat one.',
      modeList: 'Switched to list loop.',
      recommend: `Playing ${trackEn} from QQ Music.`,
    },
    ja: {
      playing: `リビングの HomePod Mini で「${name}」（${singers}）を再生しています。`,
      preview: `「${name}」の試聴版を再生中です。フル再生は設定の「第三方授权」からログインしてください。`,
      replaced: `再生可能なバージョンの「${name}」に切り替えました。`,
      needLogin: '先に設定の「第三方授权」で QQ Music にログインしてください。',
      failed: err || '現在この曲を再生できませんでした。別の曲をお試しください。',
      paused: '音楽を一時停止しました。',
      stopped: '音楽を停止しました。',
      resumed: `「${name}」の再生を再開します。`,
      volume: `音楽の音量を ${vol}% に設定しました。`,
      modeOne: '1曲リピートに切り替えました。',
      modeList: 'リストリピートに切り替えました。',
      recommend: `おすすめから「${name}」を再生します。`,
    },
    ko: {
      playing: `거실 HomePod Mini에서 ${singers}의 "${name}"을(를) 재생하고 있어요.`,
      preview: `"${name}" 미리듣기를 재생 중이에요. 전체 곡은 설정의 서드파티 인증에서 로그인해 주세요.`,
      replaced: `재생 가능한 버전의 "${name}"(으)로 전환했어요.`,
      needLogin: '먼저 설정의 서드파티 인증 탭에서 QQ 뮤직에 로그인해 주세요.',
      failed: err || '지금은 이 곡을 재생할 수 없어요. 다른 곡으로 시도해 주세요.',
      paused: '음악을 일시정지했어요.',
      stopped: '음악 재생을 중지했어요.',
      resumed: `"${name}" 재생을 이어갈게요.`,
      volume: `음악 음량을 ${vol}%로 조절했어요.`,
      modeOne: '한 곡 반복으로 전환했어요.',
      modeList: '목록 반복으로 전환했어요.',
      recommend: `추천 목록에서 "${name}"을(를) 재생할게요.`,
    },
    fr: {
      playing: `Lecture de « ${name} » de ${singers} sur les HomePod Mini du salon.`,
      preview: `Extrait de « ${name} » en cours. Connectez-vous à QQ Music dans les paramètres pour la version complète.`,
      replaced: `Lecture d’une version disponible de « ${name} ».`,
      needLogin: 'Veuillez d’abord vous connecter à QQ Music dans Paramètres → Autorisations tierces.',
      failed: err || 'Impossible de lire ce titre pour le moment.',
      paused: 'Musique mise en pause.',
      stopped: 'Musique arrêtée.',
      resumed: `Reprise de « ${name} ».`,
      volume: `Volume musical réglé sur ${vol}%.`,
      modeOne: 'Mode répétition d’un titre activé.',
      modeList: 'Mode lecture en boucle activé.',
      recommend: `Lecture de « ${name} » depuis vos recommandations.`,
    },
  };
  return (table[lang] || table.zh)[key] || table.zh[key] || '';
}

function setSpeakerPowerImmediate(on) {
  const next = on ? 1 : 0;
  if (lab.s.dev[speakerId] !== next) {
    lab.s.dev[speakerId] = next;
    renderRoom();
  }
}

async function toggleLivingSpeaker(wantOn, { lang = 'zh', announce = true, fromDialog = false } = {}) {
  const report = (msg, ok = false) => {
    if (fromDialog && $('#spkNotice')) $('#spkNotice').textContent = msg;
    if (announce && msg) {
      assistant.announce(msg);
      if (!ok) toast(msg);
    }
    return { ok, message: msg };
  };
  if (!wantOn) {
    qiguangMusic.pause();
    setSpeakerPowerImmediate(false);
    return report(formatMusicFeedback('paused', {}, lang), true);
  }
  unlock();
  let st = qiguangMusic.getState();
  if (st.status.serviceAvailable === null) {
    await qiguangMusic.refreshStatus();
    st = qiguangMusic.getState();
  }
  if (st.current) {
    const res = await qiguangMusic.resume();
    if (res?.ok) {
      setSpeakerPowerImmediate(true);
      return report(formatMusicFeedback('resumed', { name: st.current.name, singers: st.current.singerText }, lang), true);
    }
    setSpeakerPowerImmediate(false);
    return report(formatMusicFeedback('failed', { err: res?.error }, lang), false);
  }
  if (st.status.serviceAvailable === false) {
    setSpeakerPowerImmediate(false);
    const offlineMsg = lang === 'zh'
      ? 'QQ 音乐服务暂未就绪，无法播放。'
      : 'QQ Music service is currently unavailable.';
    return report(offlineMsg, false);
  }
  if (!st.status.loggedIn) {
    setSpeakerPowerImmediate(false);
    const msg = lang === 'zh'
      ? 'QQ 音乐尚未授权登录，无法直接播放。请前往右上角「设置 → 第三方授权」扫码登录，或语音点播指定歌曲。'
      : formatMusicFeedback('needLogin', {}, lang);
    return report(msg, false);
  }
  // Logged in with no active track: auto-start user's daily recommendations (fallback to toplist).
  let res = await qiguangMusic.playRecommend('daily');
  if (!res?.ok && !res?.needLogin) {
    res = await qiguangMusic.playRecommend('toplist');
  }
  if (res?.ok && res.track) {
    setSpeakerPowerImmediate(true);
    return report(
      formatMusicFeedback(res.isPreview ? 'preview' : 'recommend', {
        name: res.track.name,
        singers: res.track.singerText,
        label: res.recommendLabel,
      }, lang),
      true,
    );
  }
  setSpeakerPowerImmediate(false);
  return report(
    res?.needLogin
      ? formatMusicFeedback('needLogin', { err: res.error }, lang)
      : formatMusicFeedback('failed', { err: res?.error }, lang),
    false,
  );
}

async function executeMusicAction(action, lang = 'zh') {
  unlock();
  if (action.op === 'play') {
    const res = await qiguangMusic.playQuery(action.query, { song: action.song, artist: action.artist });
    if (res.ok && res.track) {
      setSpeakerPowerImmediate(true);
      if (res.isPreview) {
        return { text: formatMusicFeedback('preview', { name: res.track.name, singers: res.track.singerText }, lang), speak: true };
      }
      if (res.replaced) {
        return { text: formatMusicFeedback('replaced', { name: res.track.name, singers: res.track.singerText }, lang), speak: true };
      }
      return { text: formatMusicFeedback('playing', { name: res.track.name, singers: res.track.singerText }, lang), speak: false };
    }
    setSpeakerPowerImmediate(false);
    if (res.needLogin) {
      return { text: formatMusicFeedback('needLogin', { err: res.error }, lang), override: true, speak: true };
    }
    return { text: formatMusicFeedback('failed', { err: res.error }, lang), override: true, speak: true };
  }
  if (action.op === 'recommend') {
    const res = await qiguangMusic.playRecommend(action.recommend);
    if (res.ok && res.track) {
      setSpeakerPowerImmediate(true);
      const key = res.isPreview ? 'preview' : 'recommend';
      return {
        text: formatMusicFeedback(key, { name: res.track.name, singers: res.track.singerText, label: res.recommendLabel }, lang),
        speak: res.isPreview,
      };
    }
    setSpeakerPowerImmediate(false);
    if (res.needLogin) {
      return { text: formatMusicFeedback('needLogin', { err: res.error }, lang), override: true, speak: true };
    }
    return { text: formatMusicFeedback('failed', { err: res.error }, lang), override: true, speak: true };
  }
  if (action.op === 'pause') {
    qiguangMusic.pause();
    setSpeakerPowerImmediate(false);
    return null;
  }
  if (action.op === 'stop') {
    qiguangMusic.stop();
    setSpeakerPowerImmediate(false);
    return null;
  }
  if (action.op === 'resume') {
    const res = await toggleLivingSpeaker(true, { lang, announce: false });
    if (!res.ok) return { text: res.message, override: true, speak: true };
    return res.message ? { text: res.message, speak: false } : null;
  }
  if (action.op === 'next' || action.op === 'prev') {
    const res = action.op === 'next' ? await qiguangMusic.next() : await qiguangMusic.prev();
    if (res.ok && res.track) {
      setSpeakerPowerImmediate(true);
      return { text: formatMusicFeedback(res.isPreview ? 'preview' : 'playing', { name: res.track.name, singers: res.track.singerText }, lang), speak: false };
    }
    setSpeakerPowerImmediate(false);
    return { text: formatMusicFeedback('failed', { err: res.error }, lang), override: true, speak: true };
  }
  if (action.op === 'volume') {
    const cur = Math.round(qiguangMusic.getState().volume * 100);
    let nextVol = cur;
    if (action.direction === 'up') nextVol = Math.min(100, cur + 15);
    else if (action.direction === 'down') nextVol = Math.max(0, cur - 15);
    else if (Number.isFinite(action.amount)) nextVol = Math.max(0, Math.min(100, action.amount));
    qiguangMusic.setVolume(nextVol / 100);
    return { text: formatMusicFeedback('volume', { vol: nextVol }, lang), speak: false };
  }
  if (action.op === 'mode') {
    qiguangMusic.setLoopMode(action.mode);
    return { text: formatMusicFeedback(action.mode === 'one' ? 'modeOne' : 'modeList', {}, lang), speak: false };
  }
  return null;
}

function renderMusicHud(state) {
  const hud = $('#musicHud');
  if (!hud) return;
  if (!state.current || review || tour) {
    hud.hidden = true;
    musicHudRenderedKey = '';
    return;
  }
  hud.hidden = false;
  hud.classList.toggle('collapsed', !!state.collapsed);
  hud.classList.toggle('playing', !!state.playing);
  const key = [
    state.current.mid,
    state.current.name,
    state.playing ? 1 : 0,
    state.loading ? 1 : 0,
    state.current.isPreview ? 1 : 0,
    state.collapsed ? 1 : 0,
    state.queue.length,
  ].join('|');
  if (key === musicHudRenderedKey) return;
  musicHudRenderedKey = key;

  const coverHtml = state.current.coverUrl
    ? `<img src="${escapeHTML(state.current.coverUrl)}" alt="">`
    : icon('Music2');
  const tagHtml = state.current.isPreview ? '<span class="mhTag">试听</span>' : '';
  if (state.collapsed) {
    const toggleLabel = state.playing ? '暂停' : '播放';
    hud.innerHTML = `<div class="mhCoverWrap"><button type="button" class="mhCoverBtn" data-mh="expand" title="展开正在播放：${escapeHTML(state.current.name)}">${coverHtml}</button><button type="button" class="mhCoverToggle" data-mh="toggle" aria-label="${toggleLabel}" title="${toggleLabel}">${state.playing ? icon('Pause') : icon('Play')}</button></div><div class="mhBtns"><button type="button" data-mh="expand" aria-label="展开音乐条" title="展开音乐条">${icon('ChevronRight')}</button></div>`;
    return;
  }
  hud.innerHTML = `<button type="button" class="mhCoverBtn" data-mh="open" title="打开客厅音响播放器">${coverHtml}</button><button type="button" class="mhInfo" data-mh="open" title="点击管理队列与音质"><span class="mhTitle"><span class="mhName">${escapeHTML(state.current.name)}</span>${tagHtml}</span><span class="mhSub">${escapeHTML(state.loading ? '正在缓冲…' : state.current.singerText)}</span></button><div class="mhBtns"><button type="button" data-mh="toggle" aria-label="${state.playing ? '暂停' : '播放'}" title="${state.playing ? '暂停' : '播放'}">${state.playing ? icon('Pause') : icon('Play')}</button>${state.queue.length > 1 ? `<button type="button" data-mh="next" aria-label="下一首" title="下一首">${icon('SkipForward')}</button>` : ''}<button type="button" data-mh="collapse" aria-label="收起播放条" title="收起播放条">${icon('ChevronLeft')}</button></div>`;
}

$('#musicHud')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-mh]');
  if (!btn) return;
  const act = btn.dataset.mh;
  if (act === 'open') device(speakerId);
  else if (act === 'collapse') qiguangMusic.setCollapsed(true);
  else if (act === 'expand') qiguangMusic.setCollapsed(false);
  else if (act === 'toggle') {
    const st = qiguangMusic.getState();
    if (st.playing) {
      qiguangMusic.pause();
      setSpeakerPowerImmediate(false);
    } else {
      void qiguangMusic.resume().then((r) => {
        if (r?.ok) setSpeakerPowerImmediate(true);
      });
    }
  } else if (act === 'next') {
    void qiguangMusic.next().then((r) => {
      if (r?.ok) setSpeakerPowerImmediate(true);
    });
  }
});

function syncOpenSpeakerModal(state) {
  if (!modal.open || activeModalDevice !== speakerId) return;
  const prog = $('#spkProgress');
  if (prog && document.activeElement !== prog) prog.value = String(Math.round(state.progress * 1000));
  const curEl = $('#spkCurTime');
  const durEl = $('#spkDurTime');
  if (curEl) curEl.textContent = state.currentTimeText;
  if (durEl) durEl.textContent = state.durationText;
  const playBtn = $('#spkPlayBtn');
  if (playBtn) {
    playBtn.textContent = state.loading ? '缓冲中…' : state.playing ? '暂停' : '播放';
  }
  const titleEl = $('#spkTrackTitle');
  const subEl = $('#spkTrackSub');
  if (titleEl && state.current) {
    titleEl.textContent = state.current.name + (state.current.isPreview ? '（试听）' : '');
  }
  if (subEl && state.current) {
    const meta = [state.current.singerText, state.current.album, state.current.quality ? String(state.current.quality).toUpperCase() : ''].filter(Boolean).join(' · ');
    subEl.textContent = meta;
  }
  const coverBox = $('#spkCoverBox');
  if (coverBox && state.current && coverBox.dataset.mid !== state.current.mid) {
    coverBox.dataset.mid = state.current.mid;
    coverBox.innerHTML = state.current.coverUrl ? `<img src="${escapeHTML(state.current.coverUrl)}" alt="">` : icon('Music2');
  }
  $$('.spkQueueItem').forEach((el) => {
    el.classList.toggle('active', Number(el.dataset.qidx) === state.index);
  });
}

let lastSpeakerCardState = '';
qiguangMusic.subscribe((state) => {
  if (!review && !tour) {
    if (state.playing && !lab.s.dev[speakerId]) {
      lab.s.dev[speakerId] = 1;
      renderRoom();
    } else if (!state.playing && !state.loading && lab.s.dev[speakerId]) {
      lab.s.dev[speakerId] = 0;
      renderRoom();
    } else {
      const cardSig = `${state.status.serviceAvailable}|${state.status.loggedIn}|${state.loading}|${state.playing}|${state.current?.mid || ''}`;
      if (cardSig !== lastSpeakerCardState) {
        lastSpeakerCardState = cardSig;
        renderRoom();
      }
    }
  }
  renderMusicHud(state);
  syncOpenSpeakerModal(state);
});

function device(i) {
  if (review) return toast('正在回看历史快照。退出回看后才能操作。');
  if (tour) return endTour(true);
  activeModalDevice = i;
  const zone = zoneIds.findIndex((ids) => ids.includes(i));
  const siblings = zone >= 0 ? zoneIds[zone] : isAc(i) ? acIds : [];
  const dest = zone >= 0 ? [3, 8, 7, 2, 6, 4, 1, 9][zone] : i === 19 ? 7 : 3;
  const destLabel = zone >= 0 ? zoneNames[zone] : i === 19 ? '次卧' : '客餐厅';
  const enter =
    camera && dest && camera.site !== dest
      ? `<button class="enterButton" data-enter="${dest}">${icon('Scan')}进入${destLabel}${icon('ArrowRight')}</button>`
      : '';
  const tabs =
    siblings.length > 1
      ? `<div class="zonePick">${siblings.map((k) => `<button data-device="${k}" aria-pressed="${i === k}">${Names[k]}</button>`).join('')}</div>`
      : '';
  if (camera && isLight(i)) modal.classList.add('adjust');
  illuminate(lab.s.dev, { cct: lab.s.cct, fan: lab.s.fan });
  const d = lab.s.dev[i],
    name = Names[i],
    n = d || manual[i],
    acMode = isAc(i),
    spkMode = i === speakerId,
    fanLight = isFanLight(i),
    u = acMode ? '°C' : '%';
  const curCct = lab.s.cct?.[i] ?? 4000;
  const curFan = lab.s.fan?.[i] ?? 0;
  const ms = spkMode ? qiguangMusic.getState() : null;
  const spkAuthLabel = !ms
    ? ''
    : ms.status.loggedIn
      ? `QQ 音乐 · ${ms.status.profile?.nick || '已登录'}`
      : ms.status.serviceAvailable === false
        ? 'QQ 音乐服务未就绪'
        : 'QQ 音乐未登录';
  const spkPlayerHtml = spkMode
    ? `<div class="spkPlayer">
        <div class="spkHead">
          <span class="spkAuthPill ${ms.status.loggedIn ? 'ok' : ''}">${icon('Music2')}<span>${escapeHTML(spkAuthLabel)}</span></span>
          <button type="button" id="spkOpenAuth" class="spkAuthLink">${ms.status.loggedIn ? '账号管理' : '扫码登录 QQ 音乐'}</button>
        </div>
        <div class="spkNow">
          <div id="spkCoverBox" class="spkCover" data-mid="${escapeHTML(ms.current?.mid || '')}">${ms.current?.coverUrl ? `<img src="${escapeHTML(ms.current.coverUrl)}" alt="">` : icon('Music2')}</div>
          <div class="spkMeta">
            <strong id="spkTrackTitle">${escapeHTML(ms.current ? ms.current.name + (ms.current.isPreview ? '（试听）' : '') : '未播放歌曲')}</strong>
            <small id="spkTrackSub">${escapeHTML(ms.current ? [ms.current.singerText, ms.current.album, ms.current.quality ? String(ms.current.quality).toUpperCase() : ''].filter(Boolean).join(' · ') : ms.status.loggedIn ? '在下方搜歌、选快捷歌单，或直接对小栖语音点歌' : '请先点击上方「扫码登录 QQ 音乐」完成第三方授权')}</small>
          </div>
        </div>
        ${ms.current ? `<div class="spkProgressRow"><span id="spkCurTime">${ms.currentTimeText}</span><input id="spkProgress" type="range" min="0" max="1000" value="${Math.round(ms.progress * 1000)}" aria-label="播放进度"><span id="spkDurTime">${ms.durationText}</span></div>` : ''}
        <div class="spkTransport">
          <button type="button" id="spkPrevBtn" ${ms.queue.length > 1 ? '' : 'disabled'}>上一首</button>
          <button type="button" id="spkPlayBtn" class="spkMainBtn">${ms.loading ? '缓冲中…' : ms.playing ? '暂停' : '播放'}</button>
          <button type="button" id="spkNextBtn" ${ms.queue.length > 1 ? '' : 'disabled'}>下一首</button>
          <button type="button" id="spkLoopBtn" aria-pressed="${ms.loopMode === 'one'}" title="切换单曲循环/列表循环">${ms.loopMode === 'one' ? '单曲循环' : '列表循环'}</button>
          ${ms.current ? '<button type="button" id="spkStopBtn" title="停止 QQ 音乐">停止</button>' : ''}
        </div>
        <div class="slider" style="margin-top:2px"><div class="hdr"><h3>音乐音量</h3><span class="purple" id="spkVolVal">${Math.round(ms.volume * 100)}%</span></div><input id="spkVolSlider" type="range" min="0" max="100" value="${Math.round(ms.volume * 100)}" aria-label="音乐音量"></div>
        <form id="spkSearchForm" class="spkSearchRow"><input id="spkSearchInput" type="search" maxlength="60" placeholder="输入歌名或歌手，立即在客厅播放…" autocomplete="off"><button type="submit">点播</button></form>
        <div class="spkQuickPicks">
          <button type="button" data-rec="toplist">热歌榜</button>
          <button type="button" data-rec="daily">每日30首</button>
          <button type="button" data-rec="liked">我喜欢</button>
          <button type="button" data-rec="guess">猜你喜欢</button>
        </div>
        <p id="spkNotice" class="spkNotice" role="status" aria-live="polite">${escapeHTML(ms.lastError || '')}</p>
        ${ms.queue.length ? `<div class="spkQueue" aria-label="当前播放队列">${ms.queue.slice(0, 12).map((tr, idx) => `<button type="button" class="spkQueueItem ${idx === ms.index ? 'active' : ''}" data-qidx="${idx}"><span>${idx + 1}. ${escapeHTML(tr.name)}</span><small>${escapeHTML(tr.singerText)}</small></button>`).join('')}</div>` : ''}
      </div>`
    : '';
  const extraDesc =
    spkMode
      ? spkPlayerHtml
      : i === 18
        ? '<p class="fine" style="margin:6px 0 10px">环绕电视四边，开启后电视画面动态变幻，四周灯带与电视墙背光实时光追同步。</p>'
        : i === 19
          ? '<p class="fine" style="margin:6px 0 10px">次卧衣柜上方中央空调（位于次卧灯带正上方），支持 16–30°C 独立温控。</p>'
          : '';
  const cctHtml = fanLight
    ? `<div class="slider cctSlider"><div class="hdr"><h3>冷暖色温</h3><span class="purple" id="cctVal">${cctLabel(curCct)}</span></div><input id="cctSlider" type="range" min="2700" max="6500" step="100" value="${curCct}" aria-label="冷暖色温"><div class="rangeEdge"><span>2700K 暖光</span><span>4500K 自然</span><span>6500K 冷白</span></div><div class="cctPresets">${[
        [3000, '暖光'],
        [4500, '自然光'],
        [6000, '冷白光'],
      ]
        .map(([k, lbl]) => `<button type="button" data-cct="${k}" aria-pressed="${Math.abs(curCct - k) <= 400}">${lbl}</button>`)
        .join('')}</div></div>`
    : '';
  const fanHtml = fanLight
    ? `<div class="fanBox"><div class="hdr"><h3>${icon('Wind')}吊扇风速</h3><span class="purple" id="fanVal">${fanLabels[curFan]}</span></div><div class="fanGears" role="group" aria-label="风扇档位">${fanLabels
        .map((lbl, g) => `<button type="button" data-fan="${g}" aria-pressed="${curFan === g}">${g === 0 ? '关闭' : `${g}档`}</button>`)
        .join('')}</div></div>`
    : '';
  dialog(
    name,
    `${tabs}<div class="readout">${icon(Icons[i])}<span>当前状态</span><strong>${deviceDetailText(i, lab.s)}</strong></div>${extraDesc}${
      spkMode
        ? ''
        : `<div class="slider"><div class="hdr"><h3>${acMode ? '目标温度' : '目标亮度'}</h3><span class="purple" id="rangeVal">${n}${u}</span></div><input id="slider" type="range" min="${acMode ? 16 : 1}" max="${acMode ? 30 : 100}" value="${n}" aria-label="${acMode ? '温度' : '亮度'}"><div class="rangeEdge"><span>${acMode ? '16°C' : '1%'}</span><span>${acMode ? '30°C' : '100%'}</span></div></div>`
    }${cctHtml}${fanHtml}${spkMode ? '' : `<div class="dialogrow">${d ? `<button class="secondary" data-say="关闭${name}">关闭设备</button>` : ''}<button class="primary" id="apply">${d ? '应用设置' : '打开并设置'}</button></div>`}<p class="fine" style="margin-top:13px">${allowed(lab.s.role, i) ? (spkMode ? '双白色 HomePod Mini 与 QQ 音乐同步；未授权或未加载曲目时不会虚标播放状态。' : isLight(i) && camera ? actorMode() ? '亮着的灯可直接调光与调色温；开关灯要等我按下墙上的开关。' : '拖动可预览，点击应用立即生效。' : '面板和指令采用相同的执行流程。') : '访客无权控制这台设备。可提交操作，观察权限拦截。'}</p>${enter}`,
  );
  if ($('#slider'))
    $('#slider').oninput = (e) => {
      $('#rangeVal').textContent = e.target.value + u;
      if (isLight(i) && allowed(lab.s.role, i) && camera && (!actorMode() || (lab.s.dev[i] && +e.target.value))) {
        const nextDev = [...lab.s.dev];
        nextDev[i] = +e.target.value;
        camera.lighting(nextDev, { cct: lab.s.cct, fan: lab.s.fan });
      }
    };
  if ($('#cctSlider')) {
    const syncCctPreview = (k) => {
      $('#cctVal').textContent = cctLabel(k);
      $$('.cctPresets button').forEach((b) => b.setAttribute('aria-pressed', String(Math.abs(+b.dataset.cct - k) <= 400)));
      if (allowed(lab.s.role, i) && camera) {
        const nextDev = [...lab.s.dev];
        if (!nextDev[i]) nextDev[i] = manual[i];
        camera.lighting(nextDev, { cct: { ...lab.s.cct, [i]: k }, fan: lab.s.fan });
      }
    };
    $('#cctSlider').oninput = (e) => syncCctPreview(+e.target.value);
    $('#cctSlider').onchange = (e) => {
      directSwitch(`${name}色温调到${e.target.value}K`);
      const ro = $('#modal .readout strong');
      if (ro) ro.textContent = deviceDetailText(i, lab.s);
    };
    $$('.cctPresets button').forEach((btn) => {
      btn.onclick = () => {
        const k = +btn.dataset.cct;
        $('#cctSlider').value = k;
        syncCctPreview(k);
        directSwitch(`${name}色温调到${k}K`);
        const ro = $('#modal .readout strong');
        if (ro) ro.textContent = deviceDetailText(i, lab.s);
      };
    });
  }
  $$('.fanGears button').forEach((btn) => {
    btn.onclick = () => {
      const g = +btn.dataset.fan;
      directSwitch(g ? `${name}风扇调到${g}档` : `关闭${name}风扇`);
      const nowFan = lab.s.fan?.[i] ?? 0;
      $('#fanVal').textContent = fanLabels[nowFan];
      $$('.fanGears button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.fan === nowFan)));
      const ro = $('#modal .readout strong');
      if (ro) ro.textContent = deviceDetailText(i, lab.s);
    };
  });

  if (spkMode) {
    $('#spkOpenAuth').onclick = () => {
      modal.close();
      residentUI.openSettings?.('auth');
    };
    $('#spkVolSlider').oninput = (e) => {
      const pct = Number(e.target.value);
      $('#spkVolVal').textContent = `${pct}%`;
      qiguangMusic.setVolume(pct / 100);
    };
    if ($('#spkProgress')) {
      $('#spkProgress').oninput = (e) => {
        qiguangMusic.seek(Number(e.target.value) / 1000);
      };
    }
    $('#spkPlayBtn').onclick = async () => {
      unlock();
      const st = qiguangMusic.getState();
      if (st.playing) {
        await toggleLivingSpeaker(false, { announce: false, fromDialog: true });
      } else {
        const res = await toggleLivingSpeaker(true, { announce: false, fromDialog: true });
        if (res.ok) device(speakerId);
      }
    };
    $('#spkPrevBtn').onclick = async () => {
      const r = await qiguangMusic.prev();
      if (r?.ok) setSpeakerPowerImmediate(true);
      else if ($('#spkNotice')) $('#spkNotice').textContent = r?.error || '';
    };
    $('#spkNextBtn').onclick = async () => {
      const r = await qiguangMusic.next();
      if (r?.ok) setSpeakerPowerImmediate(true);
      else if ($('#spkNotice')) $('#spkNotice').textContent = r?.error || '';
    };
    $('#spkLoopBtn').onclick = () => {
      const nextMode = qiguangMusic.getState().loopMode === 'one' ? 'list' : 'one';
      qiguangMusic.setLoopMode(nextMode);
      $('#spkLoopBtn').setAttribute('aria-pressed', String(nextMode === 'one'));
      $('#spkLoopBtn').textContent = nextMode === 'one' ? '单曲循环' : '列表循环';
    };
    if ($('#spkStopBtn')) {
      $('#spkStopBtn').onclick = () => {
        qiguangMusic.stop();
        setSpeakerPowerImmediate(false);
        device(speakerId);
      };
    }
    $('#spkSearchForm').onsubmit = async (e) => {
      e.preventDefault();
      const q = $('#spkSearchInput').value.trim();
      if (!q) return;
      unlock();
      $('#spkNotice').textContent = `正在 QQ 音乐搜索「${q}」…`;
      const r = await qiguangMusic.playQuery(q);
      if (r?.ok) {
        setSpeakerPowerImmediate(true);
        device(speakerId);
      } else {
        $('#spkNotice').textContent = r?.error || '未能找到可播放曲目。';
      }
    };
    $$('.spkQuickPicks button').forEach((btn) => {
      btn.onclick = async () => {
        unlock();
        $('#spkNotice').textContent = `正在加载「${btn.textContent}」…`;
        const r = await qiguangMusic.playRecommend(btn.dataset.rec);
        if (r?.ok) {
          setSpeakerPowerImmediate(true);
          device(speakerId);
        } else {
          $('#spkNotice').textContent = r?.error || '加载失败。';
        }
      };
    });
    $$('.spkQueueItem').forEach((btn) => {
      btn.onclick = async () => {
        unlock();
        const r = await qiguangMusic.playTrackAt(Number(btn.dataset.qidx), { allowSkip: false });
        if (r?.ok) setSpeakerPowerImmediate(true);
        else $('#spkNotice').textContent = r?.error || '该曲目暂不可播。';
      };
    });
  }

  if ($('#apply')) {
    $('#apply').onclick = () => {
      const text = `${name}调到${$('#slider').value}${acMode ? '度' : '%'}`;
      modal.close();
      directSwitch(text);
    };
  }
}
function examples() {
  dialog(
    '试试这样说',
    `<p>点一句直接发送。可用“它”接着控制上一台已确认的设备。</p>` +
      [
        [
          '灯光与追问',
          ['把灯打开', '把灯调到30%', '关闭所有灯', '主卧顶灯调到50%', '再暗一点', '关掉它'],
        ],
        [
          '独立灯具与光追',
          [
            '打开客厅主灯',
            '打开主卧射灯',
            '打开次卧灯带',
            '打开入户柜灯带',
            '打开餐厅射灯',
            '打开廊厅射灯',
            '打开电视光追灯带',
          ],
        ],
        [
          '风扇主灯与色温',
          [
            '客厅主灯调成暖光',
            '客厅主灯风扇开到2档',
            '次卧主灯调成冷白光',
            '次卧主灯风扇开到3档',
            '关闭客厅风扇',
          ],
        ],
        ['窗帘', ['打开窗帘', '关闭主卧窗帘', '拉上客厅窗帘', '打开次卧窗帘', '打开所有窗帘', '查看窗帘状态']],
        ['空调与 HomePod 音乐', ['客厅空调调到26度', '打开次卧空调设成25度', '用 HomePod 播放音乐', '暂停音乐']],
        ['QQ 音乐 AI 点歌', ['放一首周杰伦的晴天', '播放我的每日推荐', '放几首热歌榜的歌', '下一首', '把音乐音量调到60%', '现在放的是什么歌']],
        ['节日氛围', ['我想看看春节是什么样子', '预览圣诞节氛围', '看看中秋节是什么样', '取消节日预览']],
        ['只查看，不执行', ['看看哪些灯亮着', '主卧顶灯开了吗', '查看设备状态']],
        ['试探边界', ['别关客厅灯', '空调调到99度', '取消']],
      ]
        .map(
          ([h, a]) =>
            `<h3>${h}</h3><div class="exampleList">${a.map((s) => `<button data-say="${s}">${s}</button>`).join('')}</div>`,
        )
        .join(''),
  );
}
$('#examples').onclick = examples;
$('#guide').onclick = () =>
  dialog(
    '关于栖光',
    `${camera ? '<h3>走进实景住宅</h3><p>画面下方切换全屋和室内视角。进入室内后拖动可环视，向下拖动可以抬头；点右上角的吊灯图标，镜头会对准灯具，再点一次即可回到刚才的位置。点顶部天气查看城市、当地时间、日出日落。太阳或月亮按钮可手动预览另一种光线，点天气里的“跟随室外”可恢复同步；全屋视角可单独隐藏灯具模型，不改变开关。</p><p>平面依据户型图的 8100 × 9300 毫米轴线和开口位置重建，阳台在主轴线以外。层高、饰面、家具和灯具尺寸按视频估计。点击“户型图”可直接进入各房间。照明分组与亮度为模拟值，室外昼夜默认跟随城市日出日落；空调和音乐沿用原有演示功能。人物为卡通化身，不含原始人物视频。</p><p>拖动房间左右旋转、上下俯仰，滚轮或双指缩放。放大后按住 Shift 拖动，或用双指平移。点环绕键可让镜头缓慢转动，随时拖动接管。双击空白处或点归位键，只恢复视角，不会清空记录。</p><p>灿灿有时会突然疯跑，有时会打盹、翻身露肚皮，或者用前爪拨毛线球。左上角头像下方显示它在哪儿、在做什么。点猫咪或头像靠近看，不会吵醒它。再点摸头、击掌或逗猫棒，它就会起身回应。拖动画面可换角度，点“让它去玩”或按 Esc 返回。</p><p>键盘选中房间后，可用方向键旋转，＋ / － 缩放，Home 归位。</p>' : '<p>当前使用固定视角。要旋转房间，请用支持 WebGL 2 且启用图形加速的浏览器打开。</p>'}<h3>关于模拟器</h3><p>住宅可离线运行。联网时通过 BigDataCloud 识别所在城市，向 Open-Meteo 获取天气。已授权时优先使用设备位置，否则按网络地址估算。模拟器不连接真实设备。指令由本地规则解析，一次说一个动作。</p><h3>和小栖说话</h3><p>点右下角光球说一句普通话，停顿后自动发送并关闭麦克风。再点可提前结束，点 × 或按 Esc 取消。优先使用可用的本机识别，浏览器也可能通过在线服务处理语音。网页不保存录音。</p><p>点光球旁的键盘可打字、打开执行记录或选择示例。气泡会向上淡出，追问会保留到你回答。试试说“打开窗帘”，再说“主卧”，或直接点房间名。</p><h3>先试一次追问</h3><p>发“把灯打开”，再回“次卧”。调光范围是 0–100%，空调支持 16–30°C。点房间标注可调节该区域的主要灯具。底部可以分别调节灯带、顶灯、筒灯和镜前灯。</p><h3>开关窗帘</h3><p>点底部“设备”里的“窗帘”，点房间名可将镜头对准窗户。选好开关后，我会去房间拉帘，也可以让三处窗帘一起开合。访客只能控制客厅窗帘。也可以说“关闭主卧窗帘”或“打开所有窗帘”。</p><h3>我和灿灿</h3><p>点“找我”看近景，拖动换角度、滚轮放大到脸部特写，再点一次或按 Esc 返回。默认我会自己在家生活，收到指令先放下手中的事。去妈妈的房间前，即便门开着也会先敲门，等她说“进来吧”。</p><p>打开或关闭全屋灯光，看看灿灿的小爪子。三处窗帘一起开合，还有另一套默契动作。右上角齿轮可调整行走速度、生活节奏、镜头、音效，也可以切换为立即执行。</p><h3>灯光控制</h3><p>点设备卡片右上角的开关直接操作，点卡片其他位置可调整设置。点“打开所有灯”或“关闭所有灯”可一次控制全屋十路照明。全开时已亮的灯保持原亮度，其他设备不受影响。面板和文字指令遵循同一规则。实际状态在按键、拉帘或彩蛋动作到位时才改变。再按一次同一开关可以改变主意，输入“取消”停止尚未完成的任务。自动演示使用独立的即时模式。勾选“模拟失败”，下一次需要改变状态的操作将被模拟设备拒绝。</p><h3>查证与回看</h3><p>点“判定过程”查看理由。点右下角键盘，在执行记录里回看快照或导出记录。回看仅展示状态，不播放历史声音。刷新后所有记录消失。身份切换仅用于实验，不是真实身份认证。</p><div class="dialogrow"><button class="primary" data-say="把灯打开">试试“把灯打开”</button></div>`,
  );
$('#reset').onclick = () => {
  if (tour) return endTour(true);
  dialog(
    '重置实验室？',
    '<p>恢复最初的房间与屋主身份，清空本页全部对话和执行记录。</p><div class="dialogrow"><button class="secondary" id="back">保留现状</button><button class="primary" id="clear">重置</button></div>',
  );
  $('#back').onclick = () => modal.close();
  $('#clear').onclick = () => {
    assistant.dismiss();
    tts.stop();
    qiguangMusic.stop();
    chatHistory.length = 0;
    discardTasks('已重置。');
    lab = machine();
    residentQueue = createResidentQueue(lab, () => { if(!tour && !review) render(); });
    pageOfDevices = 0;
    showCurtains(false);
    camera?.restore();
    review = null;
    $('#input').value = '';
    modal.close();
    render();
  };
};
function checks() {
  const groups = runChecks(),
    total = groups.reduce((n, g) => n + g.total, 0),
    pass = groups.reduce((n, g) => n + g.passed, 0),
    ok = pass === total;
  dialog(
    '本地自检',
    `<div class="metric ${ok ? 'good' : 'bad'}">${icon(ok ? 'ShieldCheck' : 'ShieldAlert')}<div><strong>${pass} / ${total}</strong><p class="fine">${ok ? '全部用例通过' : '存在失败用例'} · 独立模拟，不改变你的房间</p></div></div>${groups.map((g) => `<details class="checkgroup" ${g.failed.length ? 'open' : ''}><summary>${g.name}<span class="${g.failed.length ? 'bad' : 'good'}">${g.passed} / ${g.total}</span></summary><p>${g.description}</p><ul>${(g.failed.length ? g.failed : g.samples).map((s) => `<li>${escapeHTML(s)}</li>`).join('')}</ul></details>`).join('')}<p class="fine">每次点击都会重新运行，用例覆盖指定的规则与状态组合，不代表可以理解任意自然语言。</p><div class="dialogrow"><button class="secondary" id="rerun">${icon('RotateCcw')}重新运行</button><button class="primary" id="doneCheck">完成</button></div>`,
  );
  $('#rerun').onclick = () => {
    checks();
    $('#rerun').textContent = '已重新运行';
  };
  $('#doneCheck').onclick = () => modal.close();
}
$('#test').onclick = checks;
document.addEventListener('click', (e) => {
  const entry = e.target.closest('[data-enter]');
  if (entry && camera) {
    modal.close();
    camera.selectSite(+entry.dataset.enter);
    if (innerWidth < 921)
      $('.home').scrollIntoView({ block: 'start', behavior: reduced ? 'instant' : 'smooth' });
    return;
  }
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.say !== undefined) {
    const direct = !!b.closest('#stream, #modal .dialogrow');
    $('#historyDialog').close();
    if (modal.open) modal.close();
    if (direct) {
      saySeq++;
      assistant.abortSpeech();
      tts.stop();
      if (review) exitReview();
      if (/音响|音乐|音箱/.test(d.say)) unlock();
      const uiLang = b.closest('#stream') ? (assistant.lang || 'zh') : 'zh';
      directSwitch(d.say, {
        displayText: uiLang !== 'zh' ? b.textContent.trim() : '',
        lang: uiLang,
      });
    } else {
      say(d.say);
    }
  }
  if (d.device != null) device(+d.device);
  if (d.step) showSteps(lab.log.find((m) => m.id === +d.step));
  if (d.review) viewReview(lab.log.find((m) => m.id === +d.review));
  if (d.role != null) {
    modal.close();
    if (+d.role === lab.s.role) return;
    discardTasks('身份已改变，已取消未完成操作。');
    lab.role(+d.role);
    render();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || $('dialog[open]')) return;
  if (tour) endTour();
  else if (review) exitReview();
  else if (!curtainPanel.hidden && (curtainPanel.contains(e.target) || e.target === curtainToggle)) {
    curtainToggle.click();
    curtainToggle.focus();
  } else if (lab.s.ask) directSwitch('取消');
});
// Delays pace the narration only; every demonstrated action is synchronous.
const walk = [
  ['先问清楚', '没有指定房间时，先确认要开哪盏灯。', () => say('把灯打开', true), 2300],
  ['补全目标', '回复“次卧”，次卧顶灯立即点亮。', () => say('次卧', true), 2200],
  ['全屋关灯', '一条指令同时关闭十路照明，窗帘保持原状。', () => say('关闭所有灯', true), 2550],
  ['单独开灯', '只点亮客餐厅灯带。', () => say('打开客餐厅灯带', true), 2000],
  ['切换身份', '访客只能控制客厅设备。', () => lab.role(1), 1700],
  ['检查权限', '访客不能关闭全屋灯光，客厅灯带保持原状。', () => say('关闭所有灯', true), 2600],
  [
    '模拟失败',
    '这次调光被模拟设备拒绝，客餐厅灯带仍为 85%。',
    () => {
      lab.s.fault = true;
      say('客餐厅灯带调到20%', true);
    },
    2600,
  ],
  ['重试', '再次调光，灯带立即降至 20%。', () => say('客餐厅灯带调到20%', true), 2000],
  ['查看状态', '查询不会改变房间。', () => say('看看哪些灯亮着', true), 2000],
  ['演示完成', '点退出演示，返回你原来的房间。', () => {}, 0],
];
function updateTour() {
  const box = $('#tour');
  box.hidden = !tour;
  $('#demo').innerHTML =
    icon(tour ? 'Square' : 'CirclePlay') + `<span>${tour ? '退出演示' : '自动演示'}</span>`;
  $('#demo').title = tour ? '退出演示' : '自动演示';
  $('#demo').setAttribute('aria-label', $('#demo').title);
  $('#test').setAttribute('aria-label', '运行自检');
  $('#test').title = '运行自检';
  if (!tour) return;
  const [title, msg] = walk[tour.i];
  box.innerHTML = `<div class="hdr"><strong>${tour.i + 1}/${walk.length}　${title}</strong><div class="tourBtns">${tour.i + 1 < walk.length ? `<button id="pauseDemo" aria-label="${tour.paused ? '继续' : '暂停'}">${icon(tour.paused ? 'Play' : 'Pause')}</button><button id="skipDemo" aria-label="下一步">${icon('SkipForward')}</button>` : ''}<button id="exitDemo" aria-label="退出演示">${icon('X')}</button></div></div><p>${msg}</p>`;
  if ($('#pauseDemo'))
    $('#pauseDemo').onclick = () => {
      tour.paused = !tour.paused;
      clearTimeout(tour.timer);
      if (!tour.paused) tour.timer = setTimeout(advance, 1300);
      updateTour();
    };
  if ($('#skipDemo')) $('#skipDemo').onclick = advance;
  $('#exitDemo').onclick = () => endTour();
}
function advance() {
  if (!tour) return;
  clearTimeout(tour.timer);
  tour.i++;
  if (tour.i >= walk.length) return endTour();
  const [, , perform, delay] = walk[tour.i];
  perform();
  render();
  if (delay && !tour.paused) tour.timer = setTimeout(advance, delay);
}
function endTour(note = false) {
  if (!tour) return;
  clearTimeout(tour.timer);
  lab = tour.saved;
  tour = null;
  render();
  toast(note ? '已退出演示。请在自己的房间中重新操作。' : '已恢复演示前的房间和记录。');
}
$('#demo').onclick = () => {
  if (tour) return endTour();
  if (review) exitReview();
  assistant.dismiss();
  discardTasks('已进入独立的即时操作演示。');
  tour = { saved: lab, i: -1, paused: false };
  lab = machine();
  lab.s.curtains = [...tour.saved.s.curtains];
  advance();
};
// Global festival sensing: top-left warm banner + 3D house decorations + subtle atmospheric particles.
function syncFestival() {
  if (typeof getFestivalState !== 'function') return;
  const state = getFestivalState(
    new Date(),
    residentUI.prefs.country || 'CN',
    residentUI.prefs.festivalPreview || 'auto',
    festivalPreviewLabel,
  );
  currentFestivalState = state;
  const banner = $('#festivalBanner');
  const atmo = $('#festivalAtmosphere');
  const decorOn = residentUI.prefs.festivalDecor !== false;
  if (banner) {
    if (state.active) {
      const m = state.themeMeta || FESTIVAL_THEMES.celebration;
      banner.hidden = false;
      banner.dataset.mode = 'active';
      banner.style.setProperty('--fest-accent', m.accent);
      banner.style.setProperty('--fest-glow', m.glow);
      banner.innerHTML = `<span class="festIcon" aria-hidden="true">${m.icon}</span><span class="festCopy"><strong>${escapeHTML(state.active.name)}<em>${escapeHTML(state.active.category)}</em></strong><small>${escapeHTML(state.active.tip)}</small></span>`;
      banner.title = `${state.countryLabel} · ${state.active.name}（点击调整国家或节日设置）`;
    } else if (state.upcoming && state.upcoming.daysAway <= 7) {
      banner.hidden = false;
      banner.dataset.mode = 'upcoming';
      banner.style.setProperty('--fest-accent', '#c7b0ff');
      banner.style.setProperty('--fest-glow', 'rgba(186, 152, 255, 0.14)');
      banner.innerHTML = `<span class="festIcon" aria-hidden="true">🗓️</span><span class="festCopy"><strong>${escapeHTML(state.upcoming.name)}<em>${state.upcoming.daysAway === 1 ? '明天' : `${state.upcoming.daysAway}天后`}</em></strong><small>${escapeHTML(state.countryLabel)} · ${escapeHTML(state.upcoming.date)}即将到来</small></span>`;
      banner.title = '点击调整所在国家与节日设置';
    } else {
      banner.hidden = true;
    }
    const rosterHud = $('#rosterHud');
    if (rosterHud) {
      rosterHud.hidden = banner.hidden && !$('#petHudList')?.children.length && !$('#residentHudList')?.children.length;
    }
  }
  const activeTheme = decorOn && state.active ? state.theme : '';
  camera?.setFestival?.(activeTheme);
  if (atmo) {
    if (activeTheme) {
      const m = state.themeMeta || FESTIVAL_THEMES.celebration;
      atmo.hidden = false;
      atmo.dataset.particle = m.particle || 'spark';
      atmo.style.setProperty('--fest-accent', m.accent);
      atmo.style.setProperty('--fest-glow', m.glow);
      if (!atmo.children.length) {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < 16; i++) {
          const sp = document.createElement('i');
          sp.style.setProperty('--fx', `${((i * 19 + 7) % 94) + 3}%`);
          sp.style.setProperty('--fd', `${6 + (i % 5) * 1.9}s`);
          sp.style.setProperty('--fdelay', `${-((i * 1.37) % 9)}s`);
          sp.style.setProperty('--fs', `${0.7 + (i % 4) * 0.25}`);
          frag.appendChild(sp);
        }
        atmo.appendChild(frag);
      }
    } else {
      atmo.hidden = true;
    }
  }
}
$('#festivalBanner')?.addEventListener('click', () => {
  $('#residentSettings')?.click();
  setTimeout(() => $('#residentCountry')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
});
setInterval(syncFestival, 10 * 60 * 1000);

// Room screenshot share modal (copy image to clipboard / download PNG / native share).
let lastShareBlob = null;
let lastShareRaw = null;
function renderShareComposite(includeMeta) {
  const srcCanvas = lastShareRaw;
  if (!srcCanvas) return;
  const sw = srcCanvas.width || 1280;
  const sh = srcCanvas.height || 720;
  const footerH = includeMeta ? Math.max(76, Math.round(sh * 0.085)) : 0;
  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh + footerH;
  const ctx = out.getContext('2d');
  // Rich dark backdrop behind transparent WebGL background
  const bg = ctx.createLinearGradient(0, 0, sw, sh + footerH);
  bg.addColorStop(0, '#141322');
  bg.addColorStop(0.55, '#19172a');
  bg.addColorStop(1, '#11101c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, sw, sh + footerH);
  ctx.drawImage(srcCanvas, 0, 0, sw, sh);
  if (includeMeta) {
    ctx.fillStyle = 'rgba(18, 17, 30, 0.94)';
    ctx.fillRect(0, sh, sw, footerH);
    ctx.fillStyle = 'rgba(192, 173, 255, 0.28)';
    ctx.fillRect(0, sh, sw, 2);
    const padX = Math.round(sw * 0.028);
    const titleSize = Math.max(18, Math.round(footerH * 0.31));
    const subSize = Math.max(12, Math.round(footerH * 0.21));
    ctx.fillStyle = '#f2eeff';
    ctx.font = `600 ${titleSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
    ctx.textBaseline = 'middle';
    const festText = currentFestivalState?.active ? ` · ${currentFestivalState.themeMeta?.icon || ''} ${currentFestivalState.active.name}` : '';
    ctx.fillText(`栖光 Qiguang${festText}`, padX, sh + footerH * 0.36);

    const members = [
      ...(camera?.residents || []).map((r) => `${r.name}(${r.room})`),
      ...(camera?.pets || []).map((p) => `${p.name}(${p.room})`),
    ].join(' · ');
    ctx.fillStyle = '#b9b4cf';
    ctx.font = `400 ${subSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
    ctx.fillText(members || '实景 3D 智能住宅', padX, sh + footerH * 0.72);

    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const wxCity = $('#wxCity')?.textContent?.trim() || '';
    const wxTemp = $('#wxTemp')?.textContent?.trim() || '';
    const rightInfo = [wxCity && wxCity !== '室外天气' ? `${wxCity} ${wxTemp}`.trim() : '', dateStr].filter(Boolean).join(' · ');
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c8c3df';
    ctx.fillText(rightInfo, sw - padX, sh + footerH * 0.54);
  }
  const img = $('#sharePreviewImg');
  if (img) img.src = out.toDataURL('image/png');
  out.toBlob((blob) => {
    lastShareBlob = blob;
    const nativeBtn = $('#shareNative');
    if (nativeBtn && blob) {
      try {
        const file = new File([blob], 'qiguang-home.png', { type: 'image/png' });
        nativeBtn.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
      } catch {
        nativeBtn.hidden = true;
      }
    }
  }, 'image/png');
}

function captureAndOpenShare() {
  const source = camera?.captureFrame?.() || $('#homePic');
  if (!source) {
    toast('当前画布暂不可截图，请稍后重试。');
    return;
  }
  const copy = document.createElement('canvas');
  copy.width = source.width || 1280;
  copy.height = source.height || 720;
  copy.getContext('2d').drawImage(source, 0, 0, copy.width, copy.height);
  lastShareRaw = copy;
  $('#shareNotice').textContent = '';
  renderShareComposite($('#shareMetaToggle')?.checked !== false);
  const dlg = $('#shareDialog');
  if (dlg && !dlg.open) dlg.showModal();
}

$('#shareShot')?.addEventListener('click', captureAndOpenShare);
$('#shareRetake')?.addEventListener('click', () => {
  captureAndOpenShare();
  $('#shareNotice').textContent = '已重新截取当前 3D 房间画面。';
});
$('#shareMetaToggle')?.addEventListener('change', (e) => {
  renderShareComposite(e.target.checked);
});
$('#shareClose')?.addEventListener('click', () => $('#shareDialog')?.close());
$('#shareDialog')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) e.currentTarget.close();
});
$('#shareCopy')?.addEventListener('click', async () => {
  if (!lastShareBlob) return;
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      throw new Error('当前浏览器不支持直接复制图像，请使用「下载 PNG」。');
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': lastShareBlob })]);
    $('#shareNotice').textContent = '已复制房间截图到剪贴板，可直接粘贴分享！';
    toast('已复制房间截图到剪贴板');
  } catch (err) {
    $('#shareNotice').textContent = err?.message || '复制失败，请点击「下载 PNG」保存图像。';
  }
});
$('#shareDownload')?.addEventListener('click', () => {
  const img = $('#sharePreviewImg');
  if (!img?.src) return;
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const a = document.createElement('a');
  a.href = img.src;
  a.download = `栖光-实景住宅-${stamp}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  $('#shareNotice').textContent = '已开始下载高清 PNG 截图。';
});
$('#shareNative')?.addEventListener('click', async () => {
  if (!lastShareBlob || !navigator.share) return;
  try {
    const file = new File([lastShareBlob], 'qiguang-home.png', { type: 'image/png' });
    await navigator.share({ title: '栖光 · 实景住宅', text: '来看看我的栖光 3D 实景住宅！', files: [file] });
  } catch {}
});

const assistant = createAssistant();
assistant.onInterrupt = interruptReply;
syncWakeWord(false);
syncFestival();
render();
