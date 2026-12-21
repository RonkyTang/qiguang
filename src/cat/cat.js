// Clearance in plan metres. Rasterise whole low triangles, not just their corners:
// the middle of a broad wall, a table top or a cupboard door is also solid.
function catClearance(model) {
  const W = 412,
    H = 526,
    cells = new Float32Array(W * H).fill(100),
    data = new Uint16Array(
      model.vertices.buffer,
      model.vertices.byteOffset,
      model.vertices.byteLength / 2,
    ),
    idx = model.indices;
  function mark(x0, y0, x1, y1) {
    const l = Math.max(0, Math.floor(x0)),
      r = Math.min(W - 1, Math.floor(x1));
    const end = Math.min(H - 1, Math.floor(y1));
    if (l > r) return;
    for (let y = Math.max(0, Math.floor(y0)); y <= end; y++) cells.fill(0, y * W + l, y * W + r + 1);
  }
  // Group 16 holds cross-section caps. Ignore the floor and 24 mm sills.
  const stop = model.draws[16][0] / 4;
  for (let i = 0; i < stop; i += 3) {
    const a = idx[i] * 20,
      b = idx[i + 1] * 20,
      c = idx[i + 2] * 20;
    if (
      Math.max(data[a + 2], data[b + 2], data[c + 2]) <= 5120 ||
      Math.min(data[a + 2], data[b + 2], data[c + 2]) > 10400
    )
      continue;
    mark(
      (Math.min(data[a], data[b], data[c]) - 5000) / 100,
      (Math.min(data[a + 1], data[b + 1], data[c + 1]) - 5000) / 100,
      (Math.max(data[a], data[b], data[c]) - 5000) / 100,
      (Math.max(data[a + 1], data[b + 1], data[c + 1]) - 5000) / 100,
    );
  }
  // Reserve the two off-limits rooms and the swept depth of the moving fabric.
  for (const [l, t, r, b] of [
    [2.69, 6.25, 5, 8.1],
    [4.3, 8.1, 6.5, 10.4],
    [5.1, 0.1, 8.02, 0.26],
    [2, 1.16, 4.84, 1.37],
    [0.25, 4.46, 1.68, 4.63],
  ])
    mark(l * 50, t * 50, r * 50, b * 50);
  for (let i = 0; i < W; i++) cells[i] = cells[cells.length - 1 - i] = 0;
  for (let i = 0; i < cells.length; i += W) cells[i] = cells[i + W - 1] = 0;
  // Chamfer distance, two linear passes. Units are 20 mm. Bias inward to
  // cover the diagonal approximation and centre-to-edge error of a cell.
  for (const step of [1, -1]) {
    for (let i = step === 1 ? W : cells.length - W - 1; i >= W && i < cells.length - W; i += step) {
      if (!cells[i]) continue;
      const prev = i - W * step;
      cells[i] = Math.min(
        cells[i],
        1 + Math.min(cells[i - step], cells[prev]),
        Math.SQRT2 + Math.min(cells[prev - 1], cells[prev + 1]),
      );
    }
  }
  return (x, y) => {
    const u = x * 50 - 0.5,
      v = y * 50 - 0.5,
      ix = Math.floor(u),
      iy = Math.floor(v);
    if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= H - 1) return 0;
    const i = iy * W + ix,
      fx = u - ix,
      fy = v - iy;
    const d =
      (1 - fy) * ((1 - fx) * cells[i] + fx * cells[i + 1]) +
      fy * ((1 - fx) * cells[i + W] + fx * cells[i + W + 1]);
    return Math.max(0, d * 0.0184 - 0.015);
  };
}

// World-space pet, picking and the low, close-up visit camera.
function createCancan(gl, model, wake, interrupt, opts = {}) {
  const clearance = opts.clearance || catClearance(model),
    petId = opts.id || 'pet-cancan',
    uiBound = opts.uiBound !== false,
    walk = createCatWalk(Math.random, {
      free: true,
      clearance,
      perches: true,
      species: opts.species || 'cat',
      perchOccupancy: opts.perchOccupancy || null,
      id: petId,
      spawn: opts.spawn || null,
    }),
    voice = createCatAudio();
  const { sin, cos, atan2, PI } = Math;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
    turn = (a) => atan2(sin(a), cos(a));
  let petName = opts.name || '灿灿';
  let petSpecies = opts.species === 'dog' ? 'dog' : 'cat';
  let petCoat = opts.coat || (petSpecies === 'dog' ? 'shiba' : 'bluewhite');
  let petSize = opts.size || 'normal';
  const computeAppearance = () =>
    typeof petAppearance === 'function'
      ? petAppearance({ species: petSpecies, coat: petCoat, size: petSize })
      : {
          species: petSpecies,
          speciesId: petSpecies === 'dog' ? 1 : 0,
          pattern: 0,
          coatA: [0.488, 0.474, 0.53],
          coatB: [1.0, 0.975, 0.929],
          coatC: [0.658, 0.64, 0.68],
          eye: [0.72, 0.786, 0.484],
          scale: 1,
        };
  const state = {
    p: walk.pose,
    clearance,
    species: petSpecies,
    appearance: computeAppearance(),
    coopPaw: 0,
    coopHeld: 0,
    run: 0,
    stride: 0,
    t: 0,
    heading: walk.pose.angle,
    light: 1,
    focus: false,
    action: '',
    elapsed: 0,
    aimX: 0,
    aimY: 0,
    attention: 0,
    watch: 0,
    lookup: 0,
    curl: 0,
  };
  const life = createCatLife(walk, state.clearance),
    m = life.m;
  state.mood = m;
  const labels = {
    walk: '散步',
    trot: '小跑',
    zoom: '疯跑',
    sleep: '睡着了',
    roll: '露肚皮',
    play: '玩球',
    idle: '发呆',
  };
  let renderer = createCatRenderer(gl),
    projection = [],
    yaw = 0,
    el = 0.33,
    zoom = 1,
    linger = 0,
    face = 0,
    mouseX = 0,
    mouseY = 0,
    entered = 0;
  const panel = $('#catUI'),
    mark = uiBound ? $('#catMark') : null,
    find = uiBound ? $('#catFind') : null,
    status = uiBound ? $('#catStatus') : null,
    scene = $('#scene');
  const art = {
    paw: '<path d="M5.4 15.5c-2 3 .25 5.3 3 4.6 2.8-.8 4.2-.8 7.2 0 3 .75 5-1.72 3-4.6l-3.4-4.2c-1.7-2-4.7-2-6.4 0z"/><ellipse cx="4" cy="9" rx="1.8" ry="2.4"/><ellipse cx="9.3" cy="5.3" rx="1.8" ry="2.5"/><ellipse cx="15.1" cy="5.3" rx="1.8" ry="2.5"/><ellipse cx="20.2" cy="9.2" rx="1.8" ry="2.4"/>',
    pet: '<path d="M12 21S2 14.9 2 8.35A5.43 5.43 0 0 1 12 5.5a5.43 5.43 0 0 1 10 2.85C22 14.9 12 21 12 21Z"/>',
    toy: '<path d="m3 21 8-13c4-7 10-7 9 1l-1 5M14 5l-3-3M8 6H5"/><circle cx="18.5" cy="17.5" r="3"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${art[k]}</svg>`;
  if (mark) mark.innerHTML = svg('paw');
  let dream = null;
  if (uiBound) {
    dream = document.createElement('span');
    dream.id = 'dream';
    dream.hidden = true;
    dream.setAttribute('aria-hidden', 'true');
    dream.innerHTML = '<i>z</i><i>z</i><i>Z</i>';
    panel.appendChild(dream);
  }
  const catActions = {
    pet: ['摸摸头', '呼噜噜…', 'purr'],
    paw: ['击个掌', '击掌！', 'meow'],
    toy: ['逗猫棒', '看我抓住它！', 'play'],
  };
  const dogActions = {
    pet: ['摸摸头', '开心地摇尾巴…', 'pant'],
    paw: ['握握手', '汪！握手！', 'bark'],
    toy: ['丢小球', '汪汪，接住啦！', 'dogPlay'],
  };
  const activeActions = () => (petSpecies === 'dog' ? dogActions : catActions);
  function syncActionButtons() {
    const acts = activeActions();
    for (const b of $$('#catBar button')) {
      const k = b.dataset.play;
      if (!acts[k]) continue;
      b.innerHTML = svg(k) + acts[k][0];
      b.onclick = () => perform(k);
    }
  }
  function perform(key) {
    if (!state.focus || meeting) return;
    const acts = activeActions();
    if (!acts[key]) return;
    state.action = key;
    life.wakeUp();
    state.elapsed = -Math.min(0.64, Math.max(0, m.span - m.age));
    linger = 24;
    voice.play(acts[key][2]);
    for (const b of $$('#catBar button')) b.classList.toggle('responding', b.dataset.play === key);
    if (!reduced && panel)
      for (let i = 0; i < 4; i++) {
        const a = document.createElement('i');
        a.className = 'catJoy';
        a.innerHTML = svg(key === 'pet' ? 'pet' : 'paw');
        panel.appendChild(a);
        const side = i % 2 ? -1 : 1,
          dx = side * (39 + 17 * i);
        const fx = a.animate(
          [
            { opacity: 0, transform: 'translate(0,0) scale(.44)' },
            { opacity: 0.98, offset: 0.27 },
            {
              opacity: 0,
              transform: `translate(${dx}px,${-58 - i * 12}px) scale(${0.91 + i * 0.1}) rotate(${side * 19}deg)`,
            },
          ],
          { duration: 1150, delay: i * 144, easing: 'ease-out' },
        );
        fx.onfinish = () => a.remove();
      }
    wake();
  }
  if (uiBound) syncActionButtons();
  // Cast a thick ray against the same distance field used by the tail.
  function roomFor(a) {
    const { x, y, ground } = state.p,
      c = cos(a),
      s = sin(a);
    if (ground > 0.2) return 1.15;
    let d = 0.16;
    while (d < 1.56) {
      const free = state.clearance(x + c * d, y + s * d) - 0.085;
      if (free < 0.004) return Math.max(0.12, d + free);
      d += Math.max(0.005, free * 0.9);
    }
    return 1.56;
  }
  function choose() {
    let best = -Infinity;
    for (let i = 0; i < 36; i++) {
      const a = (i * PI) / 18,
        len = roomFor(a),
        score =
          Math.min(1.29, len) +
          0.21 * Math.min(roomFor(a - 0.32), roomFor(a + 0.32)) +
          (m.span ? 1.88 : 0.18) *
            cos(
              a -
                (m.span ? m.angle : state.p.angle) -
                (m.kind === 'roll'
                  ? m.side * 0.96
                  : m.kind === 'play'
                    ? 0.85
                    : m.kind === 'sleep'
                      ? m.side * 1.15
                      : 0.85),
            );
      if (score > best) {
        best = score;
        yaw = a;
      }
    }
    face = yaw - 0.86;
    el = m.kind === 'roll' ? 1.04 : m.kind === 'play' ? 0.33 : 0.32;
    zoom = 1;
  }
  function visit() {
    if (meeting || lowering) return;
    if (state.focus) return perform('pet');
    interrupt();
    choose();
    entered = state.t;
    state.focus = true;
    state.action = m.span ? '' : 'hi';
    state.elapsed = 0;
    linger = 24;
    mouseX = mouseY = 0;
    if (!m.span) voice.play(petSpecies === 'dog' ? 'bark' : 'meow');
    scene.classList.add('withCat');
    document.body.classList.add('playingCat');
    syncActionButtons();
    $('#catLeave').onclick = leave;
    const pill = $(`[data-pet-id="${petId}"]`) || $('#catFind');
    if (pill) pill.setAttribute('aria-expanded', 'true');
    if (mark) mark.hidden = true;
    $('#catBar').hidden = $('#catLeave').hidden = false;
    if (!reduced)
      $('#orbitView').animate(
        [
          { opacity: 0.45, transform: 'scale(.98)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 330, easing: 'ease-out' },
      );
    wake();
  }
  function leave() {
    if (!state.focus) return;
    const pill = $(`[data-pet-id="${petId}"]`) || $('#catFind');
    if (panel?.contains(document.activeElement)) pill?.focus({ preventScroll: true });
    state.focus = false;
    state.action = '';
    voice.stop();
    life.release();
    scene.classList.remove('withCat');
    document.body.classList.remove('playingCat');
    $('#catBar').hidden = $('#catLeave').hidden = true;
    if (pill) pill.setAttribute('aria-expanded', 'false');
    for (const b of $$('#catBar button')) b.classList.remove('responding');
    panel?.querySelectorAll('.catJoy').forEach((el) => el.remove());
    wake();
  }
  if (uiBound) {
    find.onclick = () => (state.focus ? leave() : visit());
    $('#catLeave').onclick = leave;
  }
  const onKeyDown = (e) => {
    if (e.key === 'Escape' && state.focus && !$('#modal').open) {
      e.stopImmediatePropagation();
      leave();
    }
  };
  document.addEventListener('keydown', onKeyDown, true);
  function hit(x, y, pad = 0) {
    return renderer.visible && projection.some((p) => p && Math.hypot(x - p.x, y - p.y) < p.r + pad);
  }
  const onPointerMove = (e) => {
    const b = scene.getBoundingClientRect(),
      x = e.clientX - b.left,
      y = e.clientY - b.top;
    if (state.focus) {
      mouseX = clamp(1 - (2 * x) / b.width, -1, 1);
      mouseY = clamp(1 - (2 * y) / b.height, -1, 1);
      if (e.buttons || state.action === 'toy') linger = 24;
    }
    if (uiBound) scene.classList.toggle('overCat', hit(x, y, 4));
  };
  const onPointerLeave = () => {
    mouseX = mouseY = 0;
    if (uiBound) scene.classList.remove('overCat');
  };
  scene.addEventListener('pointermove', onPointerMove);
  scene.addEventListener('pointerleave', onPointerLeave);
  // One reservation owns the existing walk pose. The resident supplies only
  // the contact frames; waking, landing, routing and turning use advance().
  let meeting = null, lowering = null, human = null, yielding = false;
  function summon(x, y, angle) {
    if (![x, y, angle].every(Number.isFinite) || walk.room(x, y) !== '客厅' ||
        clearance(x, y) < 0.28) return false;
    if (meeting) return x === meeting.x && y === meeting.y && Math.abs(turn(angle - meeting.angle)) < 1e-6;
    leave();
    yielding = false;
    if (!state.p.air) life.reserve();
    meeting = { x, y, angle, ready: false, routed: false,
      person: { x: x + 0.47 * cos(angle), y: y + 0.47 * sin(angle) } };
    if (mark) mark.hidden = true;
    if (dream) dream.hidden = true;
    wake();
    return true;
  }
  function cooperate({ x, y, z, angle, paw = 0 }) {
    if (!meeting?.ready || ![x, y, z, angle, paw].every(Number.isFinite) ||
        z < 0 || walk.room(x, y) !== '客厅' || clearance(x, y) < 0.25) return false;
    // Do not low-pass a hand attachment: this is already an animated world pose.
    const p = state.p;
    Object.assign(p, { x, y, z, angle, room: walk.room(x, y), ground: 0, speed: 0, air: 0 });
    state.heading = angle;
    state.coopPaw = clamp(paw, 0, 1);
    state.coopHeld = clamp(z / 0.31, 0, 1);
    return true;
  }
  function release() {
    if (!meeting) return;
    if (meeting.ready && (state.p.z > 0 || state.coopPaw)) {
      lowering = { height: state.p.z, paw: state.coopPaw, t: 0,
        duration: Math.max(0.21, state.p.z * 0.77) };
    }
    meeting = null;
    if (!state.p.air) walk.stop();
    life.release();
    wake();
  }
  function assist(dt) {
    const p = state.p;
    if (lowering) {
      const u = Math.min(1, (lowering.t += dt) / lowering.duration);
      const left = 1 - u * u * (3 - 2 * u);
      p.z = lowering.height * left;
      state.coopPaw = lowering.paw * left;
      state.coopHeld = clamp(p.z / 0.31, 0, 1);
      if (!left) lowering = null;
      return;
    }
    if (m.span || meeting.ready) return;
    if (p.air) {
      walk.step(dt);
      if (!p.air) life.reserve();
      return;
    }
    if (!meeting.routed) {
      if (!walk.approach(meeting, meeting.person)) {
        release();
        return;
      }
      meeting.routed = true;
    }
    walk.step(dt);
    if (walk.stopped) {
      const delta = turn(meeting.angle - p.angle);
      p.angle += clamp(delta, -5 * dt, 5 * dt);
      if (Math.abs(turn(meeting.angle - state.heading)) < 0.002 &&
          Math.abs(delta) < 0.002 && state.run < 0.015) {
        state.heading = p.angle = meeting.angle;
        state.run = 0;
        meeting.ready = true;
      }
    }
  }
  function advance(dt, day, lamp, curtains = [0, 0, 0]) {
    const s = state,
      p = s.p;
    // Finish a hop before pausing, so a click cannot leave paws suspended.
    if (walk.stopped && s.focus && !m.span) p.angle = s.heading;
    const reserved = !!(meeting || lowering);
    if (!reserved && !s.focus) {
      const next = walk.avoid(human, dt, !m.span);
      if (next && !yielding) life.reserve();
      if (!next && yielding) life.release();
      yielding = next;
    }
    human = null;
    life.step(dt, day, s.focus, !!s.action, reserved || yielding);
    if (reserved) assist(dt);
    const observing = m.span > 0;

    s.elapsed += dt;
    s.t += dt;
    if (s.focus && (linger -= dt) <= 0) leave();
    if (s.action && s.elapsed > { paw: 1.68, toy: 4.65, pet: 1.96, hi: 1.6 }[s.action]) {
      s.action = '';
      for (const b of $$('#catBar button')) b.classList.remove('responding');
    }
    const f = 1 - Math.exp(-dt * 12);
    s.attention += ((s.focus && !observing ? 1 : 0) - s.attention) * f;
    s.aimX += (mouseX - s.aimX) * f;
    s.aimY += (mouseY - s.aimY) * f;
    s.run += ((s.focus ? 0 : Math.min(1, p.speed * 1.02)) - s.run) * f;
    if (!s.focus) s.stride += dt * Math.min(30, p.speed * 12.7);
    const goal = observing ? m.angle : s.focus ? face : p.angle;
    s.heading += turn(goal - s.heading) * (1 - Math.exp(-dt * (observing ? 7 : 13)));
    const behind = s.heading + PI;
    // Curl the plume upward near a wall or a piece of furniture.
    const clear = Math.min(roomFor(behind), roomFor(behind + 0.32), roomFor(behind - 0.32));
    s.curl += (clamp((0.688 - clear) / 0.34, 0, 1) - s.curl) * f;
    const angle = turn(yaw - face - 0.86);
    s.watch +=
      ((s.focus ? clamp(angle * 0.72, -1.5, 0.36) * clamp((PI - Math.abs(angle)) / 0.8, 0, 1) : 0) -
        s.watch) *
      f;
    s.lookup += ((s.focus ? clamp((el - 0.32) * 0.72, -0.1, 0.47) : 0) - s.lookup) * f;
    const ids = { 主卧: [1, 7], 次卧: [2], 玄关: [8], 阳台: [5], 过道: [8, 0] }[p.room] || [0, 6];
    const lum = Math.max(...ids.map((i) => lamp[i])) * 0.01;
    const closed =
      p.room === '主卧'
        ? curtains[1]
        : p.room === '次卧'
          ? curtains[2]
          : p.room === '过道' || p.room === '玄关'
            ? 0
            : curtains[0];
    const power = clamp(0.085 + 0.645 * day * (1 - 0.71 * closed) + 0.44 * lum, 0.14, 1);
    s.light += (power - s.light) * f;
    const place = p.perch ? `${p.room} · ${p.perch}` : p.room;
    const acts = activeActions();
    const hiText = petSpecies === 'dog' ? '汪～' : '喵～';
    const text = s.focus
      ? acts[s.action]?.[1] || (s.action === 'hi' ? hiText : observing ? labels[m.kind] : place)
      : place + ' · ' + (meeting || lowering ? (s.coopHeld ? '被抱着' : s.coopPaw ? (petSpecies === 'dog' ? '握手！' : '击掌！') :
        meeting?.ready ? '陪我玩' : '来找我') : yielding ? '让路' : labels[m.kind]);
    state.statusText = text;
    if (status && status.textContent !== text) status.textContent = text;
  }
  function lens(w, h) {
    if (!state.focus) return null;
    const p = state.p,
      intro = reduced ? 0 : Math.exp(-6.7 * (state.t - entered));
    const available = roomFor(yaw),
      desired = 1.105 / zoom + 0.24 * intro;
    // Pull the camera up over close obstructions and widen its field of view
    // gradually so the cat stays in frame as the viewer drags past a wall.
    const distance = Math.min(desired, Math.max(0.79, available + 0.11));
    // Ease the orbit up over the plume instead of putting the lens in it.
    const rear = clamp((-cos(yaw - state.heading) - 0.47) / 0.53, 0, 1);
    const lift = rear * rear * (3 - 2 * rear);
    const comfy = m.kind === 'roll' ? Math.max(el, el + (0.94 - el) * m.weight) : el;
    const pitch = Math.max(
      comfy + Math.max(0, 1.03 - comfy) * lift,
      Math.acos(clamp(available / distance, 0, 1)),
    );
    const r = distance * cos(pitch),
      targetZ =
        p.ground +
        0.222 -
        (m.kind === 'sleep' ? 0.089 : m.kind === 'roll' ? 0.028 : m.kind === 'play' ? 0.04 : 0) *
          m.weight;
    const origin = [p.x + cos(yaw) * r, p.y + sin(yaw) * r, targetZ + distance * sin(pitch)];
    const sy =
      Math.min(2.39, (2.11 * w) / h) * Math.min(1, distance / (1.08 / zoom)) * (1 - 0.21 * lift);
    return { a: PI / 2 - yaw, e: pitch, origin, sy };
  }
  function display(frame, ext = null) {
    const mEl = ext?.mark || mark;
    const dEl = ext?.dream || dream;
    if (!mEl || !dEl) return;
    const a = projection[0],
      b = projection[1];
    dEl.hidden = !(
      renderer.visible &&
      !meeting && m.kind === 'sleep' &&
      m.weight > 0.89 &&
      a &&
      a.x > 0 &&
      a.x < frame.w &&
      a.y > 0 &&
      a.y < frame.h
    );
    if (!dEl.hidden)
      dEl.style.transform = `translate3d(${a.x + a.r * 0.56}px,${a.y - a.r * 0.9 - 10}px,0)`;
    const shown = renderer.visible && a && b && !meeting && !state.focus && !frame.inside && showPins && a.r < 27;
    const x = shown ? (a.x + b.x) / 2 : 0,
      y = shown ? Math.min(a.y, b.y) - Math.max(13, a.r) - 5 : 0;
    mEl.hidden = !dEl.hidden || !(shown && x > 15 && x < frame.w - 15 && y > 21 && y < frame.h);
    if (!mEl.hidden) mEl.style.transform = `translate3d(${x}px,${y}px,0)`;
  }
  function setProfile({ name, species, coat, size } = {}) {
    if (typeof name === 'string' && name.trim()) petName = name.trim();
    if (species === 'cat' || species === 'dog') {
      petSpecies = species;
      state.species = petSpecies;
      walk.setSpecies?.(petSpecies);
    }
    if (typeof coat === 'string' && coat) petCoat = coat;
    if (typeof size === 'string' && size) petSize = size;
    state.appearance = computeAppearance();
    if (state.focus) syncActionButtons();
    wake();
  }
  function dispose() {
    document.removeEventListener('keydown', onKeyDown, true);
    scene.removeEventListener('pointermove', onPointerMove);
    scene.removeEventListener('pointerleave', onPointerLeave);
    leave();
    release();
    walk.releasePerchClaim?.();
    voice.stop();
  }
  function command(op, { room = '', place = '' } = {}) {
    if (meeting) return false;
    if (op === 'leave') {
      leave();
      return true;
    }
    if (['play', 'pet', 'paw', 'toy'].includes(op)) {
      if (!state.focus) visit();
      perform(op === 'play' ? 'toy' : op);
      return true;
    }
    if (state.focus) leave();
    if (op === 'sleep') {
      life.goToSleep?.();
      wake();
      return true;
    }
    if (op === 'wake' || op === 'walk') {
      life.roam?.();
      wake();
      return true;
    }
    if (op === 'down') {
      const ok = life.commandMove?.(() => walk.hopDown?.()) || false;
      if (!ok) life.roam?.();
      wake();
      return true;
    }
    if (op === 'perch') {
      const targetPlace =
        place || (room === '主卧' ? 'masterBed' : room === '次卧' ? 'guestBed' : room === '客厅' ? 'sofa' : undefined);
      const ok = life.commandMove?.(() => walk.hopToPerch?.(targetPlace, 'trot', true), 18) || false;
      wake();
      return ok;
    }
    if (op === 'goto' && room) {
      const ok = life.commandMove?.(() => walk.goToRoom?.(room), 14) || false;
      wake();
      return ok;
    }
    return false;
  }

  return {
    id: petId,
    get name() { return petName; },
    get species() { return petSpecies; },
    get statusText() { return state.statusText || ''; },
    setProfile,
    perform,
    command,
    dispose,
    advance,
    summon,
    cooperate,
    release,
    avoid(x, y, next) {
      if (Number.isFinite(x) && Number.isFinite(y)) human = { x, y, next };
    },
    get busy() { return !!meeting; },
    get ready() { return !!meeting?.ready; },
    get position() {
      const { x, y, z, room } = state.p;
      return { x, y, z, angle: state.heading, room };
    },
    lens,
    display,
    visit,
    leave,
    get focus() {
      return state.focus;
    },
    get moving() {
      return !!meeting || !!lowering || yielding || state.focus || life.travelling || (m.span && !(m.kind === 'sleep' && m.weight === 1));
    },
    get info() {
      return {
        ...state.p,
        id: petId,
        name: petName,
        species: petSpecies,
        status: state.statusText || '',
        angle: state.heading,
        busy: !!meeting,
        ready: !!meeting?.ready,
        yielding,
        paw: state.coopPaw,
        playing: state.focus,
        behavior: m.span ? m.kind : lowering ? 'lower' : meeting ? (meeting.ready ? 'cooperate' : 'summon') : yielding ? 'yield' : m.kind,
        behaviorTime: m.age,
        intensity: m.weight,
        action: state.action,
        visible: renderer.visible,
        point: projection[0] && { ...projection[0] },
      };
    },
    drag(dx, dy, scale) {
      yaw += dx;
      el = clamp(el + dy, 0.17, 1.21);
      zoom = clamp(zoom * scale, 0.73, 1.36);
      linger = 24;
    },
    hit,
    pose(frame) {
      projection = renderer.pose(state, frame);
    },
    draw(frame, mode, program) {
      renderer.draw(state, frame, mode, program);
    },
    restore() {
      leave();
      meeting = lowering = human = null;
      yielding = false;
      state.coopHeld = state.coopPaw = 0;
      walk.reset();
      life.reset();
      state.heading = walk.pose.angle;
      state.run = state.stride = state.curl = state.watch = state.lookup = state.attention = 0;
    },
    context() {
      renderer = createCatRenderer(gl);
    },
  };
}
