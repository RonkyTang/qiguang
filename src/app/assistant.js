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
  function reply(e, pinned = false) {
    const options = pinned ? [...(lab.s.ask.device === 'curtain' ? ['主卧','次卧','客厅'] : zoneNames), '全部', '取消'] :
      e.code === 'failed' && parse(e.text,null,null).kind === 'set' ? [e.text] : [];
    const buttons = options.length ? `<div class="choices">${options.map(t => `<button data-say="${escapeHTML(t)}">${pinned ? escapeHTML(t) : '重新尝试'}</button>`).join('')}</div>` : '';
    return post(`<div class="reply">${escapeHTML(e.msg)}${buttons}${result(e)}</div>`, 'answer', pinned);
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
      if (e.code !== 'role') post(escapeHTML(e.text), 'bubble');
      if (e.code === 'ask') continue;
      if (e.code === 'queued' || e.code === 'running') pending.set(e,reply(e));
      else finished(e);
    }
    if (!question && s.ask && latest?.code === 'ask') question = {event:latest,row:reply(latest,true)};
    if (history.open) renderHistory();
  }

  const speech = createSpeechController({
    onState(state) {
      const active = state !== 'idle';
      voice.dataset.state = state;
      voice.setAttribute('aria-pressed', String(active));
      voice.title = active ? '再点结束 · Esc 取消' : '点击说话 · 说完自动发送';
      voice.setAttribute('aria-label', active ? '结束语音输入' : '小栖，点击说话');
      $('#listening').hidden = !active;
      $('#speechState').textContent = {idle:'', starting:'正在准备本机语音…', listening:'正在听，讲完自动发送', processing:'正在识别…'}[state];
      if (!active) $('#draft').textContent = '';
    },
    onInterim(text) { $('#draft').textContent = text; },
    onFinal(text) {
      if (!document.hidden && !review && !tour && !$('dialog[open]')) say(text);
    },
    onError(message) {
      if (document.hidden || review || tour) return;
      post(`<div class="reply">${escapeHTML(message)}<div class="choices"><button data-type-in>${icon('MessageSquare')}改用打字</button></div></div>`);
      if (!speech.supported) show(keyboard);
    }
  });
  stream.onclick = e => { if (e.target.closest('[data-type-in]')) show(keyboard); };
  voice.onclick = () => {
    if (review || tour) return;
    show();
    if (speech.state === 'idle') unlock();
    speech.toggle();
  };
  $('#abortSpeech').onclick = () => speech.abort();
  window.addEventListener('pagehide', () => speech.abort());
  document.addEventListener('visibilitychange', () => { if (document.hidden) speech.abort(); });
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.isComposing) return;
    if (history.open) history.close();
    else if ($('dialog[open]')) return;
    else if (speech.state !== 'idle') speech.abort();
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
    announce(text, kind = 'answer') {
      const html = kind === 'answer' ? `<div class="reply">${escapeHTML(text)}</div>` : escapeHTML(text);
      return post(html, kind);
    },
  };
}
