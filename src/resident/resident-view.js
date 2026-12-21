// Tracking is a temporary lens. The user's house/fixture camera never gets
// overwritten by the actor, so release returns to the exact previous pose.
function createResidentView(scene, model, life, kitty, ui, wake) {
  const { sin, cos, PI, atan2, max, min, hypot } = Math,
    clamp = (v, l, h) => max(l, min(h, v));
  const wrap = (v) => atan2(sin(v), cos(v));
  // Maximum solid height from real geometry, excluding luminaires & ceiling.
  const W = 207,
    H = 264,
    tops = new Float32Array(W * H),
    data = new Uint16Array(
      model.vertices.buffer,
      model.vertices.byteOffset,
      model.vertices.byteLength / 2,
    );
  const idx = model.indices,
    limit = model.draws[7][0] / 4;
  for (let j = 0; j < limit; j += 3) {
    const a = 20 * idx[j],
      b = 20 * idx[j + 1],
      c = 20 * idx[j + 2];
    const high = max(data[a + 2], data[b + 2], data[c + 2]) / 5000 - 1,
      low = min(data[a + 2], data[b + 2], data[c + 2]) / 5000 - 1;
    if (high < 0.6 || low > 2.08) continue;
    const l = max(0, Math.floor((min(data[a], data[b], data[c]) - 5000) / 200)),
      r = min(W - 1, Math.ceil((max(data[a], data[b], data[c]) - 5000) / 200));
    const t = max(0, Math.floor((min(data[a + 1], data[b + 1], data[c + 1]) - 5000) / 200)),
      bot = min(H - 1, Math.ceil((max(data[a + 1], data[b + 1], data[c + 1]) - 5000) / 200));
    for (let y = t; y <= bot; y++)
      for (let x = l; x <= r; x++) tops[y * W + x] = max(tops[y * W + x], high);
  }
  let manual = false,
    tracking = false,
    yaw = 0,
    pitch = 0.19,
    zoom = 1,
    prior = '',
    dt = 0.016,
    center = null,
    lastTime = 0;
  let targetLife = life;
  const isPetFocused = () => !!kitty?.focus;
  const leavePets = () => kitty?.leave?.();
  function setTarget(nextLife) {
    if (targetLife === nextLife) return;
    targetLife = nextLife || null;
    prior = '';
    center = null;
    if (!targetLife && (manual || tracking)) dismiss();
  }
  function free(p, a, e) {
    const dx = cos(a) * cos(e),
      dy = sin(a) * cos(e),
      dz = sin(e);
    for (let d = 0.19; d < 2.57; d += 0.046) {
      const x = Math.round((p[0] + dx * d) * 25),
        y = Math.round((p[1] + dy * d) * 25),
        z = p[2] + dz * d;
      if (x < 0 || y < 0 || x >= W || y >= H || z > 2.655 || tops[y * W + x] > z - 0.05)
        return max(0.18, d - 0.09);
    }
    return 2.57;
  }
  function pick(p, preferred, e) {
    let score = -1e3,
      best = preferred;
    for (let i = -14; i <= 14; i++) {
      const a = preferred + (i * PI) / 14;
      const space = min(
        2.13,
        free(p, a, e),
        0.24 + free(p, a - 0.088, e),
        0.24 + free(p, a + 0.088, e),
      );
      const rank = space - 0.3 * Math.abs(wrap(a - preferred)) - 0.09 * Math.abs(wrap(a - yaw));
      if (rank > score) {
        score = rank;
        best = a;
      }
    }
    return best;
  }
  function active(on) {
    if (on === tracking) return;
    tracking = on;
    scene.classList.toggle('withResident', on);
    document.body.classList.toggle('followingResident', on);
    if (!reduced)
      $('#orbitView').animate(
        [
          { opacity: 0.48, transform: on ? 'scale(.985)' : 'scale(1.02)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 345, easing: 'ease-out' },
      );
    prior = '';
    center = null;
    wake();
  }
  function dismiss() {
    manual = false;
    ui.setFocused(false);
    active(false);
  }
  function toggle() {
    if (!targetLife) return dismiss();
    if (manual || tracking) return dismiss();
    leavePets();
    manual = true;
    zoom = 1;
    pitch = 0.16;
    prior = '';
    ui.setFocused(true);
    wake();
  }
  function focusOn(nextLife) {
    if (!nextLife) return dismiss();
    if (targetLife === nextLife && (manual || tracking)) return dismiss();
    setTarget(nextLife);
    leavePets();
    manual = true;
    zoom = 1;
    pitch = 0.16;
    prior = '';
    ui.setFocused(true);
    wake();
  }
  ui.onFocus = toggle;
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && tracking && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        dismiss();
      }
    },
    true,
  );
  function lens(w, h, head) {
    if (!targetLife || isPetFocused() || review || tour) {
      if (tracking) dismiss();
      return null;
    }
    const s = targetLife.s;
    const magic = targetLife.magic && ['call', 'gesture'].includes(targetLife.phase);
    active(manual);
    if (!tracking) return null;
    const prone = ['sofa', 'sleep'].includes(s.action) && s.weight > 0.42,
      seated = ['tv', 'eat', 'computer'].includes(s.action),
      focus = prone || seated ? s.seat : null;
    const p = focus
      ? [
          s.x + (focus[0] - s.x) * s.weight,
          s.y + (focus[1] - s.y) * s.weight,
          0.89 + (focus[2] + (prone ? 0.16 : 0.28) - 0.89) * s.weight,
        ]
      : [s.x, s.y, s.z + 0.89];
    if (s.action === 'press' || s.action === 'knock' || s.rod) {
      p[0] += 0.1 * cos(s.angle);
      p[1] += 0.1 * sin(s.angle);
      p[2] += 0.14;
    }
    if (magic || s.action === 'play') {
      p[1] += 0.19;
      const spin = s.action === 'spin',
        low = spin
          ? 1 - clamp((s.cat?.[2] || 0) / 0.88, 0, 1)
          : s.action.startsWith('conduct')
            ? clamp((0.48 - s.u) * 8, 0, 1)
            : 0;
      p[2] = 0.795 - 0.23 * low;
    }
    // Keep the user's tracking angle through every task and action.
    const locked = manual;
    // A manual close-up keeps the chin, hair and collar in frame. Follow
    // the posed skull rather than the standing height when sitting down.
    const portrait = locked && head ? clamp((zoom - 1) / 0.93, 0, 1) : 0;
    if (portrait > 0) {
      const amount = portrait * portrait * (3 - 2 * portrait);
      for (let i = 0; i < 3; i++) p[i] += (head[i] - (i === 2 ? 0.06 : 0) - p[i]) * amount;
    }
    dt = clamp(s.t - lastTime, 0.001, 0.13);
    lastTime = s.t;
    if (!center) center = p.slice();
    const fit = reduced ? 1 : 1 - Math.exp(-dt * 16);
    for (let i = 0; i < 3; i++) center[i] += (p[i] - center[i]) * fit;
    if (!prior) {
      yaw = pick(center, s.angle + 0.15, pitch);
      prior = 'manual';
    }
    let e = pitch,
      ideal = 1.96 / zoom;
    let room = free(center, yaw, e);
    // Tilt over an obstruction instead of putting the near plane inside a wall.
    while (room < min(1.47, ideal) && e < 1.19) {
      e += 0.065;
      room = free(center, yaw, e);
    }
    const d = min(ideal + 0.41 * portrait, max(0.61, room)),
      r = d * cos(e);
    const origin = [center[0] + cos(yaw) * r, center[1] + sin(yaw) * r, center[2] + sin(e) * d];
    const sy = min(1.92, (2.53 * w) / h) * (d / 2.14) * zoom * (prone ? 0.9 : 1);
    return { a: PI / 2 - yaw, e, origin, sy, resident: true };
  }
  function project(frame, head) {
    if (!head || !targetLife) {
      ui.project(0, 0, false);
      return;
    }
    const s = targetLife.s;
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const p = [head[0], head[1], head[2] + 0.21];
    if (targetLife.phase === 'answer') {
      p[0] = 3.52;
      p[1] = 5.57;
      p[2] = 1.58;
    }
    const rel = p.map((x, i) => x - frame.origin[i]);
    const z = frame.inside ? -dot(rel, frame.eye) : 1;
    const x = (1 + dot(rel, frame.right) / z + (frame.inside ? 0 : frame.shift[0])) * frame.w * 0.5,
      y = (1 - dot(rel, frame.up) / z - (frame.inside ? 0 : frame.shift[1])) * frame.h * 0.5;
    if (tracking && s.bubble) {
      ui.project(clamp(x, 100, frame.w - 100), clamp(y, 52, frame.h * 0.65), !isPetFocused());
      return;
    }
    ui.project(x, y, z > 0.04 && x >= 0 && x <= frame.w && y > -80 && y <= frame.h && !isPetFocused());
  }
  return {
    lens,
    project,
    toggle,
    focusOn,
    setTarget,
    dismiss,
    get manual() {
      return manual;
    },
    get active() {
      return tracking;
    },
    drag(dx, dy, scale) {
      yaw += dx;
      pitch = clamp(pitch + dy, -0.08, 1.23);
      zoom = clamp(zoom * scale, 0.62, 3.28);
      wake();
    },
  };
}
