// Decisions happen at a stop, not once per animation frame. Keep a small memory
// of recent choices, not a playlist: every behaviour can recur or be skipped.
function createCatLife(walk, clearance, random = Math.random) {
  const m = {},
    p = walk.pose;
  const range = (a, b) => a + (b - a) * random();
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => {
    const v = clamp(x);
    return v * v * (3 - 2 * v);
  };
  const moving = (k) => ['walk', 'trot', 'zoom'].includes(k);
  let energy, time, memory, delay, streak, blinkAt, blinkWidth, nextLook, gaze, pitch, release;
  function reset() {
    energy = range(0.44, 0.95);
    time = 0;
    memory = {};
    delay = range(2.5, 4.2);
    streak = 0;
    release = false;
    blinkAt = range(1.45, 4.2);
    blinkWidth = 0.12;
    nextLook = range(0.35, 1.6);
    gaze = pitch = 0;
    Object.assign(m, {
      kind: 'idle',
      age: 0,
      span: 0,
      weight: 0,
      side: 1,
      rate: 1,
      seed: 0,
      angle: p.angle,
      stretch: 0,
      blink: 0,
      look: 0,
      tilt: 0,
      bat: 0,
      ballY: 0,
      ballX: 0,
      ballZ: 0,
      spin: 0,
      drive: 0,
      swat: 1,
      dozy: false,
    });
  }
  function idle(pause) {
    m.kind = 'idle';
    m.stretch = m.weight = m.age = m.span = m.bat = m.drive = 0;
    m.angle = p.angle;
    delay = pause;
  }
  // Check the full swept width of the little ball, not just its landing point.
  function clearLane(a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    for (let j = -3; j <= 3; j++)
      for (const x of [0.234, 0.296, 0.345]) {
        const y = j * 0.048;
        if (clearance(p.x + x * c - y * s, p.y + x * s + y * c) < 0.082) return false;
      }
    return true;
  }
  function choose(day, close) {
    const perched = !!p.perch;
    const cozy = perched || ['次卧', '主卧', '客厅'].includes(p.room);
    const open = (p.ground === 0 || perched) && !['过道'].includes(p.room);
    const canRoll = open && p.perch !== '电视柜上';
    const w = {
      walk: close ? 0 : perched ? 0.65 : 1.03,
      trot: close ? 0 : perched ? 0.35 : 0.43 + energy * 0.58,
      zoom: close || perched ? 0 : 0.44 + energy * 1.3,
      sleep: open ? (0.55 + 1.6 * (1 - energy) + 0.68 * (1 - day)) * (perched ? 1.85 : cozy ? 1.2 : 0.57) : 0,
      roll: canRoll ? (cozy ? 1.36 : 0.84) : 0,
      play: open && !perched ? 1.04 + energy * 0.7 : 0,
      idle: perched ? 0.48 : 0.27,
    };
    // Familiar actions grow less likely for a while, without enforcing an order.
    let sum = 0;
    for (const k in w) {
      const age = time - (memory[k] ?? -100);
      const fresh = k === 'sleep' ? 28 : k === 'zoom' ? 16 : 12;
      w[k] *= (0.04 + 0.96 * ease(age / fresh)) * range(0.75, 1.32);
      sum += w[k];
    }
    if (!close && streak && streak < 3 && random() < 0.47 * energy + 0.17) return 'zoom';
    let n = random() * sum;
    for (const k in w) if ((n -= w[k]) < 0) return k;
    return 'idle';
  }
  function bat() {
    // Pause to watch the ball, then bop it back across the front paws. Each
    // impulse has its own arc, travel time, reach and small vertical bounce.
    m.swat = m.ballY > 0 ? 1 : -1;
    m.from = m.ballY;
    m.to = -m.swat * range(0.084, 0.134);
    m.travel = range(0.34, 0.61);
    m.hold = range(0.12, random() < 0.24 ? 1.05 : 0.43);
    m.arc = range(0.033, 0.085);
    m.bounce = range(0.009, 0.039);
    m.beat = 0;
  }
  function begin(kind, close) {
    let a = p.angle;
    if (kind === 'play') {
      const side = random() < 0.5 ? 1 : -1;
      const candidates = [0, 0.39, -0.48, 0.82, -0.93, 1.32, -1.48, 2, -2.1, 2.62, -2.55, Math.PI];
      const offset = candidates.find((delta) => clearLane(a + side * delta));
      if (offset == null) kind = close ? 'roll' : 'trot';
      else a += side * offset;
    }
    if (kind === 'idle') {
      memory.idle = time;
      idle(range(0.65, 3.6));
      return;
    }
    m.kind = kind;
    m.age = 0;
    m.weight = 0;
    m.angle = a;
    m.stretch = 0;
    m.side = random() < 0.5 ? -1 : 1;
    m.seed = range(0, Math.PI * 2);
    m.rate = range(0.78, 1.22);
    m.dozy = random() < 0.53;
    streak = kind === 'zoom' ? streak + 1 : 0;
    if (moving(kind)) {
      m.span = 0;
      walk.depart(kind);
    } else {
      m.span =
        kind === 'sleep'
          ? range(8.4, random() < 0.22 ? 31 : 16.7)
          : kind === 'roll'
            ? range(4.6, 10.2)
            : range(4.1, 9.4);
      m.enter = kind === 'sleep' ? range(1.36, 2.1) : kind === 'roll' ? range(0.93, 1.38) : 0.62;
      m.exit = kind === 'sleep' ? range(1.1, 1.8) : kind === 'roll' ? range(0.97, 1.39) : 0.56;
      if (kind === 'play') {
        m.ballY = m.side * range(0.085, 0.13);
        m.spin = 0;
        bat();
      }
    }
  }
  function wakeUp() {
    if (m.span && m.span - m.age > 0.64) {
      m.exit = 0.64;
      m.span = m.age + m.exit;
      // Reverse from the current amount, including mid-flop or mid-yawn.
      m.ceiling = m.weight;
    }
    delay = range(2, 5);
  }
  function step(dt, day, focus, interacting, reserved = false) {
    if (focus) release = false;
    time += dt;
    if (time > blinkAt + blinkWidth) {
      blinkAt = time + range(1.55, 6.4);
      blinkWidth = range(0.091, 0.16);
    }
    m.blink = ease(1 - Math.abs(time - blinkAt) / blinkWidth);
    if (time > nextLook) {
      nextLook = time + range(0.5, 3.4);
      gaze = range(-0.68, 0.68);
      pitch = range(-0.18, 0.24);
    }
    const f = 1 - Math.exp(-dt * 6.5);
    m.look += (gaze - m.look) * f;
    m.tilt += (pitch - m.tilt) * f;
    // Keep blinking, looking around and unwinding a sleep/roll/play pose.
    // The caller advances the same walk itself while approaching or yielding.
    if (reserved && !m.span) return;
    if (moving(m.kind)) {
      if (focus && !p.air) return;
      walk.step(dt);
      m.age += dt;
      m.angle = p.angle;
      energy = clamp(energy - dt * (m.kind === 'zoom' ? 0.064 : 0.009));
      if (walk.stopped) {
        memory[m.kind] = time;
        const hold = commandHold;
        commandHold = 0;
        idle(hold || (m.kind === 'zoom' ? range(0.18, 1.14) : range(0.38, 2.44)));
      }
      return;
    }
    if (m.kind === 'idle') {
      energy = clamp(energy + dt * 0.013);
      if (interacting) return;
      if (release || (delay -= dt) <= 0) {
        const next = release
          ? random() < 0.32
            ? 'zoom'
            : random() < 0.52
              ? 'trot'
              : 'walk'
          : choose(day, focus);
        release = false;
        m.ceiling = 1;
        begin(next, focus);
      }
      return;
    }
    m.age += dt;
    const left = m.span - m.age;
    if (left <= 0) {
      memory[m.kind] = time;
      idle(range(0.36, 2.86));
      return;
    }
    m.weight = Math.min(m.ceiling, ease(m.age / m.enter)) * ease(left / m.exit);
    m.stretch =
      m.kind === 'sleep' ? (m.ceiling ?? 1) * Math.sin(Math.PI * clamp(1 - left / m.exit)) : 0;
    energy = clamp(energy + dt * (m.kind === 'sleep' ? 0.047 : m.kind === 'roll' ? 0.012 : -0.02));
    if (m.kind === 'play') {
      m.beat += dt;
      if (m.beat > m.travel + m.hold) bat();
      const u = clamp(m.beat / m.travel),
        progress = 1 - (1 - u) ** 2;
      const before = m.travel + m.hold - m.beat;
      m.bat = ease(1 - m.beat / 0.24) - ease(1 - before / 0.23);
      m.drive = Math.sin(Math.PI * progress);
      const y = m.from + (m.to - m.from) * progress;
      m.spin += (y - m.ballY) / 0.04;
      m.ballY = y;
      m.ballX = 0.252 + m.arc * m.drive;
      m.ballZ = 0.041 + m.bounce * Math.abs(Math.sin(2 * Math.PI * u)) * (1 - u);
    }
  }
  let commandHold = 0;
  reset();
  return {
    m,
    step,
    reset,
    wakeUp,
    goToSleep() {
      release = false;
      commandHold = 0;
      walk.stop();
      m.ceiling = 1;
      begin('sleep', false);
    },
    roam() {
      release = false;
      commandHold = 0;
      if (m.span) wakeUp();
      m.ceiling = 1;
      begin('trot', false);
    },
    commandMove(fn, holdSec = 16) {
      release = false;
      const ok = fn();
      if (ok) {
        commandHold = holdSec;
        m.kind = 'trot';
        m.age = 0;
        m.span = 0;
        m.weight = 0;
        m.stretch = 0;
      }
      return ok;
    },
    reserve() {
      release = false;
      if (m.span) wakeUp();
      else idle(0);
    },
    release() {
      if (m.kind === 'idle') release = true;
    },
    get travelling() {
      return moving(m.kind);
    },
  };
}
