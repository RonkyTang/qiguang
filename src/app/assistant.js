// The room owns device state; this layer only presents new events from its log.
function createAssistant() {
  const stream = $('#stream'), voice = $('#voiceToggle'), history = $('#historyDialog');
  const panels = [ ['#rackToggle', '#rack'], ['#keyboardToggle', '#form'], ['#moreToggle', '#morePanel'] ]
    .map(([trigger, body]) => ({ trigger: $(trigger), body: $(body) }));
  const [rack, keyboard, more] = panels;
  let openPanel = null;
  function show(panel = null) {
    if (panel) speech.abort();
    openPanel = panel;
    for (const item of panels) {
      item.body.hidden = item !== panel;
      item.trigger.setAttribute('aria-expanded', String(item === panel));
    }
    if (panel === keyboard) $('#input').focus({ preventScroll: true });
    if (panel === rack) renderCurtains();
    size();
  }
  function dismiss() {
    speech.abort();
    if (history.open) history.close();
    show();
  }
  function size() {
    const viewport = window.visualViewport;
    const inset = viewport && openPanel === keyboard ? Math.max(0,innerHeight - viewport.height - viewport.offsetTop) : 0;
    const style = document.documentElement.style;
    style.setProperty('--ime', `${inset}px`);
    style.setProperty('--rack-height', `${rack.body.offsetHeight}px`);
  }
  window.visualViewport?.addEventListener('resize', size);
  window.visualViewport?.addEventListener('scroll', size);
  new ResizeObserver(size).observe(rack.body);
  for (const panel of panels) panel.trigger.onclick = () => show(openPanel === panel ? null : panel);
  $('#closeRack').onclick = () => { show(); rack.trigger.focus(); };
  document.addEventListener('pointerdown', event => {
    if (!openPanel || openPanel.body.contains(event.target) || openPanel.trigger.contains(event.target)) return;
    // Don't move the microphone, the bubbles or another toggle out from under a tap.
    if (event.target.closest('#assistant,#rackToggle,#moreToggle')) return;
    show();
  }, true);
  more.body.addEventListener('click', event => { if (event.target.closest('button')) show(); });
  let swipe;
  rack.body.addEventListener('touchstart', e => {
    swipe = e.touches.length === 1 && !rack.body.scrollTop ? e.touches[0].clientY : null;
  }, {passive:true});
  rack.body.addEventListener('touchend', e => {
    if (swipe !== null && e.changedTouches[0].clientY - swipe > 62) show();
    swipe = null;
  }, {passive:true});
  $('[data-tab="log"]').onclick = () => {
    dismiss();
    renderHistory();
    history.showModal();
    $('#history').scrollTop = 0;
  };
  $('#closeHistory').onclick = () => history.close();
  history.addEventListener('click', event => {
    if (event.target !== history) return;
    const {left, right, top, bottom} = history.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) history.close();
  });
  history.addEventListener('close', () => {
    if (!$('dialog[open]') && !review) keyboard.trigger.focus({preventScroll:true});
  });
  const dialogs = new MutationObserver(() => {
    if (!$('dialog[open]')) return;
    speech.abort();
    show();
  });
  $$('dialog').forEach(dialog => dialogs.observe(dialog, { attributes:true, attributeFilter:['open'] }));

  // Separate the moving stack from each bubble's entry and expiry animations.
  function rearrange(change) {
    const old = reduced ? [] : [...stream.children].map(el => [el,el.getBoundingClientRect().top]);
    change();
    for (const [el,top] of old) {
      if (!el.isConnected) continue;
      const dy = top - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) el.animate([{translate:`0 ${dy}px`},{translate:'0 0'}],{duration:280,easing:'cubic-bezier(.22,.8,.3,1)'});
    }
  }
  function post(html, kind = 'answer', pinned = false) {
    const row = document.createElement('div');
    row.className = 'message' + (pinned ? ' question' : '');
    row.innerHTML = `<div class="${kind}">${html}</div>`;
    rearrange(() => {
      stream.append(row);
      const ordinary = stream.querySelectorAll('.message:not(.question)');
      if (ordinary.length > 3) ordinary[0].remove();
    });
    if (!pinned) row.addEventListener('animationend', e => {
      if (e.animationName === 'bubbleOut') row.remove();
    });
    return row;
  }
  const pending = new Map();
  const cursors = new WeakMap();
  let previous, question, generation = 0;
  const choiceLabels = {
    en: {
      客餐厅: 'Living & Dining',
      客厅: 'Living Room',
      主卧: 'Master Bedroom',
      次卧: 'Guest Room',
      厨房: 'Kitchen',
      卫生间: 'Bathroom',
      阳台: 'Balcony',
      玄关: 'Entryway',
      全部: 'All',
      取消: 'Cancel',
      retry: 'Retry',
    },
    ja: {
      客餐厅: 'リビング',
      客厅: 'リビング',
      主卧: '主寝室',
      次卧: '子ども部屋',
      厨房: 'キッチン',
      卫生间: 'バスルーム',
      阳台: 'ベランダ',
      玄关: '玄関',
      全部: 'すべて',
      取消: 'キャンセル',
      retry: '再試行',
    },
    ko: {
      客餐厅: '거실',
      客厅: '거실',
      主卧: '안방',
      次卧: '작은방',
      厨房: '주방',
      卫生间: '욕실',
      阳台: '발코니',
      玄关: '현관',
      全部: '전체',
      取消: '취소',
      retry: '다시 시도',
    },
    fr: {
      客餐厅: 'Salon',
      客厅: 'Salon',
      主卧: 'Chambre',
      次卧: 'Chambre 2',
      厨房: 'Cuisine',
      卫生间: 'Salle de bain',
      阳台: 'Balcon',
      玄关: 'Entrée',
      全部: 'Tout',
      取消: 'Annuler',
      retry: 'Réessayer',
    },
  };
  function reply(e, pinned = false) {
    const lang = e.lang || dialogLang || 'zh';
    const map = choiceLabels[lang];
    const options = pinned ? [...(lab.s.ask.device === 'curtain' ? ['主卧','次卧','客厅'] : zoneNames), '全部', '取消'] :
      e.code === 'failed' && parse(e.text,null,null).kind === 'set' ? [e.text] : [];
    const buttons = options.length
      ? `<div class="choices">${options.map(t => `<button data-say="${escapeHTML(t)}">${escapeHTML(pinned ? (map?.[t] || t) : (map?.retry || '重新尝试'))}</button>`).join('')}</div>`
      : '';
    return post(`<div class="reply">${escapeHTML(e.displayMsg || e.msg)}${buttons}${result(e)}</div>`, 'answer', pinned);
  }
  function finished(e) {
    const id = generation;
    // Contact starts a curtain's glide. Do not announce completion until its hem arrives.
    const changed = e.movedCurtains ?? e.afterCurtains.flatMap((v,i) => v !== e.beforeCurtains[i] ? [i] : []);
    function check() {
      if (id !== generation || review || changed.some(i => lab.s.curtains[i] !== e.afterCurtains[i])) return;
      if (camera && changed.some(i => camera.curtainAmounts[i] !== Number(e.afterCurtains[i]))) {
        requestAnimationFrame(check);
        return;
      }
      reply(e);
    }
    if (e.code === 'done' && changed.length) check();
    else reply(e);
  }
  function sync() {
    const {log,s} = lab;
    $('#count').textContent = log.length || '';
    $('#voiceControls').hidden = !!(tour || review);
    $('#quick').innerHTML = review ? `<button id="live">${icon('RotateCcw')}回看 #${review.id} · 返回当前状态</button>` : '';
    if (review) $('#live').onclick = exitReview;
    if (previous !== lab || review) {
      previous = lab;
      generation++;
      stream.replaceChildren();
      pending.clear();
      question = null;
    }
    if (review) return;
    const latest = log.at(-1);
    if (question && question.event !== latest) {
      rearrange(() => question.row.remove());
      question = null;
    }
    // A task can change in place and trigger another render before submit() returns.
    for (const [e,row] of pending) {
      if (e.code === 'running' || e.code === 'queued') continue;
      pending.delete(e);
      row.remove();
      finished(e);
    }
    const from = cursors.get(lab) ?? 0;
    cursors.set(lab, log.length);
    for (const e of log.slice(from)) {
      if (e.code !== 'role') post(escapeHTML(e.displayText || e.text), 'bubble');
      if (e.code === 'ask') continue;
      if (e.code === 'queued' || e.code === 'running') pending.set(e,reply(e));
      else finished(e);
    }
    if (!question && s.ask && latest?.code === 'ask') question = {event:latest,row:reply(latest,true)};
    if (history.open) renderHistory();
  }

  let wakeState = 'off';
  let followUpListen = false;
  let dialogLang = 'zh';
  let interruptHandler = null;
  const speechLabels = {
    zh: { idle: '', starting: '正在准备语音…', listening: '正在听…', processing: '正在识别…' },
    en: { idle: '', starting: 'Starting voice…', listening: 'Listening…', processing: 'Recognizing…' },
    ja: { idle: '', starting: '音声を準備中…', listening: '聞いています…', processing: '認識中…' },
    ko: { idle: '', starting: '음성 준비 중…', listening: '듣고 있어요…', processing: '인식 중…' },
    fr: { idle: '', starting: 'Préparation vocale…', listening: 'À l’écoute…', processing: 'Reconnaissance…' },
  };
  const uiI18n = {
    zh: {
      typeIn: '改用打字',
      orbActive: '再点结束 · Esc 取消',
      orbWake: '全双工唤醒待命中（说“你好 小栖 / Hi Miya”，播报时也可随时打断）· 点击直接说话',
      orbIdle: '点击说话',
      ariaActive: '结束语音输入',
      ariaIdle: '小栖 / Miya，点击说话',
    },
    en: {
      typeIn: 'Type instead',
      orbActive: 'Click to finish · Esc to cancel',
      orbWake: 'Wake word ready (“Hi Miya”) · Click to speak',
      orbIdle: 'Click to speak',
      ariaActive: 'Stop voice input',
      ariaIdle: 'Miya, click to speak',
    },
    ja: {
      typeIn: 'テキスト入力',
      orbActive: '再クリックで終了 · Esc でキャンセル',
      orbWake: 'ウェイクワード待機中（「Hi Miya」）· クリックして話す',
      orbIdle: 'クリックして話す',
      ariaActive: '音声入力を終了',
      ariaIdle: 'Miya、クリックして話す',
    },
    ko: {
      typeIn: '키보드로 입력',
      orbActive: '다시 클릭해 종료 · Esc 취소',
      orbWake: '음성 호출 대기 중 (“Hi Miya”) · 클릭해서 말하기',
      orbIdle: '클릭해서 말하기',
      ariaActive: '음성 입력 종료',
      ariaIdle: 'Miya, 클릭해서 말하기',
    },
    fr: {
      typeIn: 'Saisir au clavier',
      orbActive: 'Cliquer pour terminer · Échap pour annuler',
      orbWake: 'Réveil vocal prêt (« Hi Miya ») · Cliquer pour parler',
      orbIdle: 'Cliquer pour parler',
      ariaActive: 'Arrêter la saisie vocale',
      ariaIdle: 'Miya, cliquer pour parler',
    },
  };
  function localizeSpeechError(message, lang) {
    if (!lang || lang === 'zh') return message;
    const m = String(message || '');
    const map = {
      en: {
        silence: 'Didn’t hear anything. Please move closer to the mic and try again.',
        retry: 'Couldn’t recognize that clearly. Please try again.',
        permission: 'Microphone permission is required. Please allow access in your browser settings.',
        mic: 'Unable to access the microphone. Check your device or other apps.',
        busy: 'Voice recognition is busy. Please try again in a moment.',
        aborted: 'Voice recognition was interrupted. Please try again.',
        unsupported: 'Voice recognition is not supported in this browser. Please type instead.',
        timeout: 'Voice recognition timed out. Please try again.',
        fallback: 'Voice recognition is temporarily unavailable. Please try again or type.',
      },
      ja: {
        silence: '声が聞き取れませんでした。マイクに近づいてもう一度お試しください。',
        retry: 'うまく認識できませんでした。もう一度お話しください。',
        permission: 'マイクの権限が必要です。ブラウザの設定で許可してください。',
        mic: 'マイクを使用できません。接続や他のアプリを確認してください。',
        busy: '音声認識が混み合っています。少し待ってからもう一度お試しください。',
        aborted: '音声認識が中断されました。もう一度お試しください。',
        unsupported: 'このブラウザは音声認識に対応していません。テキスト入力をご利用ください。',
        timeout: '音声認識がタイムアウトしました。もう一度お試しください。',
        fallback: '音声認識を一時的に利用できません。テキスト入力をお試しください。',
      },
      ko: {
        silence: '음성이 들리지 않았어요. 마이크에 가까이 대고 다시 말씀해 주세요.',
        retry: '음성을 정확히 인식하지 못했어요. 다시 말씀해 주세요.',
        permission: '마이크 권한이 필요합니다. 브라우저 설정에서 허용해 주세요.',
        mic: '마이크를 사용할 수 없어요. 연결 상태나 다른 앱을 확인해 주세요.',
        busy: '음성 인식이 사용 중이에요. 잠시 후 다시 시도해 주세요.',
        aborted: '음성 인식이 중단되었어요. 다시 시도해 주세요.',
        unsupported: '이 브라우저는 음성 인식을 지원하지 않아요. 키보드로 입력해 주세요.',
        timeout: '음성 인식 시간이 초과되었어요. 다시 시도해 주세요.',
        fallback: '음성 인식을 일시적으로 사용할 수 없어요. 다시 시도하거나 입력해 주세요.',
      },
      fr: {
        silence: 'Aucun son détecté. Rapprochez-vous du micro et réessayez.',
        retry: 'Je n’ai pas bien compris. Veuillez répéter.',
        permission: 'L’accès au micro est requis. Autorisez-le dans votre navigateur.',
        mic: 'Impossible d’utiliser le micro. Vérifiez votre appareil.',
        busy: 'La reconnaissance vocale est occupée. Réessayez dans un instant.',
        aborted: 'La reconnaissance vocale a été interrompue. Veuillez réessayer.',
        unsupported: 'La reconnaissance vocale n’est pas prise en charge. Utilisez le clavier.',
        timeout: 'Délai dépassé pour la reconnaissance vocale. Veuillez réessayer.',
        fallback: 'Reconnaissance vocale indisponible. Réessayez ou saisissez votre message.',
      },
    }[lang];
    if (!map) return message;
    if (/没有听到/.test(m)) return map.silence;
    if (/没能确认/.test(m)) return map.retry;
    if (/麦克风权限|未允许/.test(m)) return map.permission;
    if (/无法使用麦克风/.test(m)) return map.mic;
    if (/正忙|暂时忙/.test(m)) return map.busy;
    if (/中断/.test(m)) return map.aborted;
    if (/不支持语音识别/.test(m)) return map.unsupported;
    if (/超时/.test(m)) return map.timeout;
    return map.fallback;
  }
  function paintSpeechState(state = speech.state) {
    const table = speechLabels[dialogLang] || speechLabels.zh;
    $('#speechState').textContent = table[state] || '';
  }
  function setDialogLang(lang) {
    if (!lang || !speechLabels[lang] || dialogLang === lang) return;
    dialogLang = lang;
    updateOrbTitle();
    if (speech.state !== 'idle') paintSpeechState(speech.state);
  }
  function updateOrbTitle(state = speech.state) {
    const active = state !== 'idle';
    const t = uiI18n[dialogLang] || uiI18n.zh;
    voice.title = active ? t.orbActive : wakeState === 'armed' ? t.orbWake : t.orbIdle;
    voice.setAttribute('aria-label', active ? t.ariaActive : t.ariaIdle);
  }
  const speech = createSpeechController({
    onState(state) {
      const active = state !== 'idle';
      if (!active) {
        followUpListen = false;
        if (typeof residentUI !== 'undefined' && residentUI.prefs.wakeWord && wake) {
          if (!wake.active) void wake.enable();
          else wake.resumeContext();
        }
      }
      voice.dataset.state = state;
      voice.setAttribute('aria-pressed', String(active));
      updateOrbTitle(state);
      $('#listening').hidden = !active;
      paintSpeechState(state);
      if (!active) $('#draft').textContent = '';
    },
    onInterim(text) {
      if (typeof detectDialogLang === 'function' && text) {
        setDialogLang(detectDialogLang(text, dialogLang));
      }
      $('#draft').textContent = text;
    },
    onFinal(text) {
      followUpListen = false;
      if (typeof detectDialogLang === 'function' && text) {
        setDialogLang(detectDialogLang(text, dialogLang));
      }
      if (!document.hidden && !review && !tour && !$('dialog[open]')) say(text, false, { fromVoice: true, lang: dialogLang });
    },
    onError(message) {
      const wasFollowUp = followUpListen;
      followUpListen = false;
      if (document.hidden || review || tour) return;
      if (wasFollowUp && /没有听到|中断/.test(message)) return;
      const t = uiI18n[dialogLang] || uiI18n.zh;
      const shown = localizeSpeechError(message, dialogLang);
      post(`<div class="reply">${escapeHTML(shown)}<div class="choices"><button data-type-in>${icon('MessageSquare')}${t.typeIn}</button></div></div>`);
      if (!speech.supported) show(keyboard);
    }
  });
  const wake = typeof createWakeWordController === 'function' ? createWakeWordController({
    isPaused() {
      const speaking = typeof tts !== 'undefined' && tts.speaking;
      const duplex = typeof residentUI === 'undefined' || residentUI.prefs.fullDuplex !== false;
      return document.hidden || !!review || !!tour || !!$('dialog[open]') || speech.state !== 'idle' || (speaking && !duplex);
    },
    isSpeaking() {
      return typeof tts !== 'undefined' && tts.speaking;
    },
    getSpokenText() {
      return typeof tts !== 'undefined' ? tts.recentText : '';
    },
    onState(next) {
      wakeState = next;
      if (next === 'armed') {
        voice.dataset.wake = 'armed';
        if (typeof residentUI === 'undefined' || residentUI.prefs.fullDuplex !== false) {
          voice.dataset.duplex = 'true';
        }
      } else {
        delete voice.dataset.wake;
        delete voice.dataset.duplex;
      }
      updateOrbTitle();
    },
    onWake({ lang, wakeText, command, bargeIn = false, interruptOnly = false }) {
      if (document.hidden || review || tour || $('dialog[open]')) return;
      show();
      unlock();
      // Immediately silence TTS and cancel any in-flight LLM stream (full-duplex barge-in).
      interruptHandler?.();
      if (typeof tts !== 'undefined') tts.stop();
      if (typeof residentUI !== 'undefined') residentUI.sound('wake');
      const nextLang = command && typeof detectDialogLang === 'function' ? detectDialogLang(command, lang) : lang;
      setDialogLang(nextLang);
      if (interruptOnly) {
        post(escapeHTML(wakeText), 'bubble');
        const pausedMsg = {
          zh: '好的，已暂停播报。',
          ja: 'はい、読み上げを止めました。',
          ko: '네, 음성을 멈췄어요.',
          fr: 'D’accord, j’arrête de parler.',
          en: 'Okay, paused.',
        }[nextLang] || 'Okay, paused.';
        post(`<div class="reply">${escapeHTML(pausedMsg)}</div>`);
        return;
      }
      if (command) {
        say(command, false, { fromVoice: true, lang: nextLang });
        return;
      }
      post(escapeHTML(wakeText), 'bubble');
      const beginListen = () => {
        if (!document.hidden && !review && !tour && !$('dialog[open]') && speech.state === 'idle') {
          followUpListen = true;
          speech.start();
        }
      };
      if (bargeIn) {
        // On full-duplex barge-in with a bare wake word, open the mic immediately without waiting for greeting TTS.
        const listenPrompt = {
          zh: '我在听，请说。',
          ja: 'はい、どうぞ。',
          ko: '네, 말씀하세요.',
          fr: 'Je vous écoute.',
          en: "I'm listening.",
        }[lang] || "I'm listening.";
        post(`<div class="reply">${escapeHTML(listenPrompt)}</div>`);
        beginListen();
        return;
      }
      const greet = {
        zh: '我在，请说。',
        ja: 'はい、Miyaです。どうぞ。',
        ko: '네, Miya예요. 말씀하세요.',
        fr: 'Oui, je suis Miya. Je vous écoute.',
        en: "I'm here. How can I help?",
      }[lang] || "I'm here. How can I help?";
      post(`<div class="reply">${escapeHTML(greet)}</div>`);
      if (typeof tts !== 'undefined') tts.speak(greet, { lang, forceLang: true, onDone: beginListen });
      else beginListen();
    },
    onError(message) {
      if (typeof residentUI !== 'undefined' && residentUI.prefs.wakeWord) residentUI.prefs.wakeWord = false;
      if (typeof toast === 'function') toast(message);
    },
  }) : null;
  stream.onclick = e => { if (e.target.closest('[data-type-in]')) show(keyboard); };
  voice.onclick = () => {
    if (review || tour) return;
    show();
    wake?.abortPending?.();
    interruptHandler?.();
    if (typeof tts !== 'undefined') tts.stop();
    if (speech.state === 'idle') unlock();
    speech.toggle();
  };
  $('#abortSpeech').onclick = () => speech.abort();
  window.addEventListener('pagehide', () => {
    speech.abort();
    wake?.disable();
    if (typeof tts !== 'undefined') tts.stop();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      speech.abort();
      if (typeof tts !== 'undefined') tts.stop();
    }
  });
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.isComposing) return;
    if (history.open) history.close();
    else if ($('dialog[open]')) return;
    else if (speech.state !== 'idle') speech.abort();
    else if (typeof tts !== 'undefined' && tts.speaking) tts.stop();
    else if (openPanel) {
      const saved = openPanel;
      show();
      saved.trigger.focus({preventScroll:true});
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  const expand = $('#expand'), root = document.documentElement;
  const inFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const updateFullscreen = () => {
    const full = inFullscreen();
    expand.innerHTML = icon(full ? 'Minimize2' : 'Maximize2');
    expand.title = full ? '退出全屏' : '进入全屏';
    expand.setAttribute('aria-label', expand.title);
    expand.setAttribute('aria-pressed', String(full));
  };
  expand.onclick = async () => {
    try {
      if (inFullscreen()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
    } catch { toast('当前浏览器无法切换系统全屏，住宅已铺满窗口。'); }
    updateFullscreen();
  };
  document.addEventListener('fullscreenchange',updateFullscreen);
  document.addEventListener('webkitfullscreenchange',updateFullscreen);
  updateFullscreen();
  return {
    sync,
    dismiss,
    setLang: setDialogLang,
    get lang() { return dialogLang; },
    abortSpeech() {
      followUpListen = false;
      speech.abort();
    },
    listen({ followUp = false } = {}) {
      if (document.hidden || review || tour || openPanel || $('dialog[open]') || speech.state !== 'idle') return false;
      wake?.abortPending?.();
      followUpListen = !!followUp;
      speech.start();
      return true;
    },
    set onInterrupt(fn) {
      interruptHandler = typeof fn === 'function' ? fn : null;
    },
    async setWakeWord(on) {
      if (!wake) return false;
      if (on) return wake.enable();
      wake.disable();
      return false;
    },
    resumeWake() {
      wake?.resumeContext?.();
    },
    announce(text, kind = 'answer') {
      const html = kind === 'answer' ? `<div class="reply">${escapeHTML(text)}</div>` : escapeHTML(text);
      return post(html, kind);
    },
    update(row, text) {
      const target = row?.querySelector?.('.reply');
      if (target) target.textContent = text;
    },
  };
}
