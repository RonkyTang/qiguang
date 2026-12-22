// A single simulation clock owns footsteps, prop pickup, knock/answer, hand contact
// and the cat hand-off. Only contact() can commit a pending physical command.
function createResidentLife(nav, kitty, drapes, ui, getQueue, random = Math.random, opts = {}) {
  const { PI, cos, sin, hypot, atan2, min, max } = Math,
    P = ui.prefs,
    S = nav.stations;
  let memberId = opts.id || 'res-default';
  let memberName = opts.name || '我';
  let isPrimary = opts.primary !== false;
  let bedroom = opts.bedroom || 'master';
  const occupancy = opts.occupancy || null;
  const spawnKey = opts.spawnKey || 'home';
  const getPetName = typeof opts.getPetName === 'function' ? opts.getPetName : () => '灿灿';
  const hasPet = typeof opts.hasPet === 'function' ? opts.hasPet : () => !!kitty;
  const reportUI = opts.reportUI !== false;
  let claimedStation = null;
  function releaseClaim() {
    if (occupancy && claimedStation && occupancy.get(claimedStation) === memberId) {
      occupancy.delete(claimedStation);
    }
    claimedStation = null;
  }
  function claimStation(key) {
    releaseClaim();
    if (occupancy && key) {
      occupancy.set(key, memberId);
      claimedStation = key;
    }
  }
  const sat = (v) => max(0, min(1, v)),
    smooth = (v) => {
      v = sat(v);
      return v * v * (3 - 2 * v);
    },
    ramp = (a, b, v) => smooth((v - a) / (b - a));
  const at = (p, a, r) => [p.x + r * cos(a), p.y + r * sin(a)];
  const delta = (a, b) => atan2(sin(b - a), cos(b - a));
  const labels = {
    idle: '歇一会儿',
    drink: '喝水',
    sleep: '在床上睡觉',
    sofa: '在沙发打盹',
    tv: '看电视',
    clean: '打扫卫生',
    play: '陪灿灿玩',
    computer: '用电脑',
    eat: '吃饭',
    laundry: '洗衣服',
    groom: '对镜整理',
    knock: '敲门',
    call: '叫灿灿过来',
    spin: '和灿灿转一圈',
    conductOpen: '一起拉开窗帘',
    conductClose: '一起合上窗帘',
    pullOpen: '拉开窗帘',
    pullClose: '合上窗帘',
    press: '按开关',
  };
  const durations = {
    press: 1.02,
    knock: 1.55,
    pullOpen: 2.1,
    pullClose: 2.1,
    spin: 4.85,
    conductOpen: 4.15,
    conductClose: 4.15,
  };
  function sleepStationKey() {
    if (bedroom === 'guest' && S.sleepGuest) return 'sleepGuest';
    if (bedroom === 'auto' && S.sleepGuest) {
      const mOwner = occupancy?.get('sleep');
      const gOwner = occupancy?.get('sleepGuest');
      if (mOwner && mOwner !== memberId && (!gOwner || gOwner === memberId)) return 'sleepGuest';
    }
    return 'sleep';
  }
  const sleep = (k) => k === 'sleep' || k === 'sleepGuest' || k === 'sofa';
  const sitting = (k) => sleep(k) || ['eat', 'computer', 'tv'].includes(k);
  const s = {};
  let phase,
    elapsed,
    job,
    daily,
    station,
    path,
    rest,
    waiting,
    clock = 0,
    blinkTime,
    blinkSpan,
    stepped,
    effect = '',
    fxTime = 0,
    energy,
    hunger,
    recent = [],
    nextDaily,
    stayIdleUntil = 0,
    summoning = false,
    interrupted,
    called = false,
    committed = false,
    permission = false;
  function action(a) {
    s.action = a;
    s.u = 0;
    s.age = 0;
    s.weight = 0;
    s.target = null;
    s.seat = null;
    s.edgeStand = null;
    s.edgeSeat = null;
    s.edgeYaw = null;
    s.cat = null;
    s.rod = null;
    s.side = 1;
    s.switchIds = null;
  }
  function enter(k, a = 'idle') {
    phase = k;
    elapsed = 0;
    s.speed = 0;
    s.bubble = '';
    s.status = labels[a] || '';
    action(a);
  }
  function reset() {
    releaseClaim();
    const startStation = S[spawnKey] || S.home;
    Object.assign(s, { ...startStation, z: 0, t: 0, stride: 0, light: 1, blink: 0 });
    path = [];
    clock = 0;
    job = daily = rest = null;
    permission = summoning = committed = called = false;
    energy = 0.46 + 0.46 * random();
    hunger = 0.23 + 0.52 * random();
    recent = [];
    stepped = 0;
    blinkTime = 1.6;
    blinkSpan = 0.18;
    nextDaily = 2.6 + random() * 3.2;
    fxTime = 0;
    enter('idle');
  }
  reset();
  function nextActivity(hour) {
    const night = hour >= 23 || hour < 6,
      meal = [7, 8, 12, 13, 18, 19].includes(hour),
      morn = hour >= 6 && hour < 10;
    const weights = {
      drink: 1.4,
      clean: night ? 0.12 : 0.87,
      play: isPrimary && hasPet() ? 1.46 : 0,
      tv: hour >= 18 ? 1.8 : 0.87,
      computer: !night && hour < 19 ? 1.7 : 0.65,
      eat: (meal ? 2.95 : 0.63) * (0.35 + 1.65 * hunger),
      groom: morn ? 2.5 : 1,
      laundry: night ? 0.14 : 0.91,
      sofa: night ? 0.6 : 0.72 + (1 - energy) * 0.85,
      sleep: night ? 4.25 : 0.19 + (1 - energy) * 0.67,
    };
    if (occupancy) {
      for (const k in weights) {
        if (k === 'sleep') {
          const bedKey = sleepStationKey();
          const owner = occupancy.get(bedKey);
          if (owner && owner !== memberId) weights.sleep = 0;
          continue;
        }
        const owner = occupancy.get(k);
        if (owner && owner !== memberId) weights[k] = 0;
      }
      if (occupancy.get('sofa') && occupancy.get('sofa') !== memberId) weights.tv = 0;
      if (occupancy.get('tv') && occupancy.get('tv') !== memberId) weights.sofa = 0;
    }
    let sum = 0;
    for (const k in weights) {
      const n = recent.indexOf(k);
      if (n >= 0) weights[k] *= [0.035, 0.22, 0.58][n];
      sum += weights[k];
    }
    if (sum <= 0) return 'drink';
    let r = random() * sum;
    for (const key in weights) if ((r -= weights[key]) < 0) return key;
    return 'drink';
  }
  function resumeWait() {
    nextDaily = max(stayIdleUntil, clock + 1.5 + random() * 3.8);
    enter('idle');
  }
  function releaseCat() {
    if (summoning) kitty?.release?.();
    summoning = called = false;
  }
  function finish() {
    releaseClaim();
    if (nav.room(s.x, s.y) !== '次卧') permission = false;
    releaseCat();
    job = daily = null;
    committed = false;
    path = [];
    station = null;
    resumeWait();
  }
  function error(reason) {
    if (job) getQueue().fail(job, reason);
    finish();
  }
  function go(key) {
    station = S[key];
    const points = nav.route(s.x, s.y, key);
    if (!station || !points) {
      error('通道暂时不可用，已在安全位置停下。');
      return;
    }
    path = points.map((point) => ({ ...point }));
    waiting = 0;
    enter('walking', 'walk');
  }
  const roomStations = {
    客厅: 'home',
    客餐厅: 'home',
    阳台: 'laundry',
    主卧: 'sleep',
    次卧: 'curtain2',
    厨房: 'drink',
    卫生间: 'groom',
    玄关: 'light8',
    餐区: 'eat',
    餐厅: 'eat',
  };
  function beginDaily(key, span, { roomOverride = '' } = {}) {
    if (key === 'play' && !hasPet()) return;
    if (key === 'goto') {
      const targetStation = roomStations[roomOverride] || 'home';
      daily = { key: 'goto', stationKey: targetStation, span: 0.4 };
      if (S[targetStation]?.room === '次卧') permission = true;
      go(targetStation);
      return;
    }
    let targetStation = key === 'sleep' ? sleepStationKey() : key === 'play' ? 'home' : key;
    if (key === 'sleep' && roomOverride === '主卧') targetStation = 'sleep';
    else if (key === 'sleep' && roomOverride === '次卧' && S.sleepGuest) targetStation = 'sleepGuest';
    if (occupancy && key !== 'play' && key !== 'clean') {
      const owner = occupancy.get(targetStation);
      if (owner && owner !== memberId) return;
      claimStation(targetStation);
    }
    daily = {
      key,
      stationKey: targetStation,
      span: span || (20 + random() * 70) * ({ slow: 1.6, normal: 1, fast: 0.5 }[P.pace] || 1),
    };
    if (!span) {
      recent.unshift(key);
      recent.length = min(3, recent.length);
    }
    if (targetStation === 'sleepGuest' && (bedroom === 'guest' || roomOverride === '次卧')) permission = true;
    go(targetStation);
  }
  function startJob(next) {
    job = next;
    committed = false;
    getQueue().start(job);
    go(job.key);
  }
  function askForCat() {
    if (!hasPet()) {
      if (job) {
        job.magic = false;
        return perform();
      }
      return finish();
    }
    enter('call', 'call');
    summoning = true;
    called = false;
    ui.sound('call');
  }
  function arrive() {
    if (job?.magic || daily?.key === 'play') return askForCat();
    if (job) return perform();
    if (daily) return settle();
    finish();
  }
  function settle() {
    if (daily?.key === 'goto') {
      stayIdleUntil = clock + 16;
      finish();
      return;
    }
    enter('daily', daily.key);
    s.target = station.target;
    s.seat = station.seat;
    s.edgeStand = station.edgeStand || null;
    s.edgeSeat = station.edgeSeat || null;
    s.edgeYaw = Number.isFinite(station.edgeYaw) ? station.edgeYaw : null;
    s.side = station.side ?? 1;
    s.status = daily.key === 'sleep' ? `在${station.room}床上睡觉` : labels[daily.key];
  }
  function getUp() {
    if (phase === 'leave') return;
    interrupted = s.weight;
    if (sleep(s.action) && getQueue().jobs.length && daily.span - elapsed > 1)
      rest = { key: daily.key, span: daily.span - elapsed };
    phase = 'leave';
    elapsed = 0;
    s.status = sleep(s.action) ? '醒来，准备起身' : sitting(s.action) ? '起身' : '收拾手边的东西';
  }
  function perform() {
    enter('gesture', job.action);
    s.target = station.target;
    s.side = station.side ?? 1;
    if (job.action === 'press') {
      s.status = (job.on ? '打开' : '关闭') + job.title;
      s.switchIds = [...job.targets.keys()];
    }
    if (job.curtains) job.starts = drapes.amounts.slice();
  }
  function contact() {
    if (committed || !getQueue().has(job)) return;
    committed = getQueue().apply(
      job,
      job.magic ? '我和灿灿的默契' : job.curtains ? '拉动窗帘' : '按下墙上开关',
    );
    if (!committed) return;
    if (job.magic) {
      effect = job.curtains ? (job.on ? 'open' : 'close') : job.on ? 'on' : 'off';
      fxTime = 0.92;
    }
    ui.sound(job.magic ? 'magic' : job.curtains ? 'pull' : 'press');
  }
  // The play rig aims its 47 cm wand at s.cat and swings another 42 cm of
  // cord and feathers below the tip. Give it a separate mark from the lift.
  // Start at the approach mark, then ease back another 8 cm as the wand rises.
  const playDistance = 1.02;
  function catPose(lift, paw = 0, angle = s.angle, dist = 0.47) {
    const [x, y] = at(s, angle, dist - 0.146 * lift),
      z = lift * 0.88;
    s.cat = [x, y, z];
    kitty.cooperate({ x, y, z, angle: angle + PI - lift * PI * 0.5, paw });
  }
  function gesture(dt) {
    const u = (s.u = sat(elapsed / durations[s.action]));
    s.weight = ramp(0, 0.15, u) * ramp(1, 0.9, u);

    if (s.action === 'spin') {
      const lift = ramp(0.15, 0.3, u) * ramp(0.92, 0.78, u);
      s.angle = station.angle + 2 * PI * ramp(0.3, 0.73, u);
      catPose(lift, ramp(0.62, 0.704, u) * ramp(0.85, 0.75, u));
      if (u >= 0.73) contact();
    } else if (job.curtains) {
      const start = job.magic ? 0.55 : 0.27,
        end = job.magic ? 0.91 : 0.81,
        q = ramp(start, end, u);
      if (job.magic) {
        catPose(0, ramp(0.1, 0.23, u) * ramp(0.38, 0.285, u));
        if (u >= 0.24 && !called) {
          ui.sound('paw');
          called = true;
        }
      }
      if (u >= start) contact();
      for (const [id, v] of job.targets) {
        const i = id - Names.length;
        if (committed && drapes.targets[i] === v && P.mode === 'actor')
          drapes.guide(i, job.starts[i] + (+v - job.starts[i]) * q);
        if (!job.magic) {
          const [cx, cy, , half, gather] = drapes.tracks[i];
          const sign = s.x < cx ? -1 : 1;
          const endX = cx + sign * (half - gather) * (1 - drapes.amounts[i]);
          const reach = sat((endX - s.x + 0.22) / 0.44) * 0.44 - 0.22;
          const hand = at(s, s.angle, 0.356);
          s.target = [hand[0] + reach, hand[1], 1.14 + 0.105 * Math.sin(PI * q)];
          if (u > 0.21 && u < 0.9) s.rod = [s.target, [endX, cy + 0.057, 1.6]];
        }
      }
    } else if (u >= 0.62) contact();
    if (u >= 1) finish();
  }
  function turn(a, dt) {
    const d = delta(s.angle, a);
    s.angle += Math.sign(d) * min(Math.abs(d), dt * 5.4);
    return Math.abs(d) < 0.05;
  }
  function walk(dt) {
    const point = path[0];
    s.status = job?.magic
      ? '前往客厅找灿灿'
      : daily
        ? `去${station.room}${labels[daily.key]}`
        : job
          ? `前往${station.room} · ${job.on ? '开' : '关'}${job.curtains ? '窗帘' : '灯'}`
          : '离开妈妈的房间';
    if (!point) {
      if (turn(station.angle, dt)) arrive();
      return;
    }
    const dx = point.x - s.x,
      dy = point.y - s.y,
      len = hypot(dx, dy),
      dir = atan2(dy, dx);
    const dist =
      point.knock || path.length === 1
        ? len
        : len + Math.min(0.65, hypot(point.x - path[1].x, point.y - path[1].y));
    if (len > 0.003) {
      turn(dir, dt);
      const speed =
        1.32 *
        P.speed *
        min(1, Math.sqrt(dist / 0.34)) *
        ramp(1.48, 0.22, Math.abs(delta(s.angle, dir)));
      s.speed = min(speed, s.speed + dt * 5.6 * P.speed);
      const step = min(len, dt * s.speed),
        x = s.x + (dx / len) * step,
        y = s.y + (dy / len) * step;
      const petPositions = typeof kitty.positions === 'function'
        ? kitty.positions()
        : kitty.position && !kitty.busy
          ? [kitty.position]
          : [];
      const blockingPet = petPositions.find(
        (c) =>
          c &&
          hypot(c.x - x, c.y - y) < (waiting > 1.5 ? 0.34 : 0.425) &&
          hypot(c.x - s.x, c.y - s.y) > hypot(c.x - x, c.y - y),
      );
      if (blockingPet) {
        waiting += dt;
        const blockName = blockingPet.name || getPetName();
        s.status = `等${blockName}先过去`;
        s.speed = 0;
        if (waiting > 12) error(`${blockName}挡住了通道，已停下，请稍后再试。`);
        return;
      }
      waiting = 0;
      if (nav.room(x, y) === '次卧' && !permission && nav.room(s.x, s.y) !== '次卧') {
        return error('没有收到妈妈的回应，停在门外。');
      }
      if (nav.room(s.x, s.y) === '次卧' && nav.room(x, y) !== '次卧') permission = false;
      s.x = x;
      s.y = y;
      s.z = nav.floor(x, y);
      s.stride += step * 6.55;
      if (Math.floor(s.stride / PI) !== stepped) {
        stepped = Math.floor(s.stride / PI);
        ui.sound('step');
      }
      if (step < len) return;
    }
    path.shift();
    if (point.knock && !permission) {
      enter('faceDoor');
    }
  }
  function sync() {
    const queue = isPrimary ? getQueue() : { jobs: [], has: () => false };
    const first = queue.jobs[0];
    if (job && !committed && !queue.has(job)) {
      // During a lift we must finish lowering the real, single pet even if the
      // command has been superseded. Its old contact can no longer write.
      if (phase === 'gesture' && job.magic && s.u > 0.1) return;
      finish();
    }
    if (job) {
      if (s.action === 'press' && !committed) {
        s.switchIds = [...job.targets.keys()];
        s.status = (job.on ? '打开' : '关闭') + job.title;
      }
      return;
    }
    if ((daily && !P.auto) || first) {
      if (phase === 'daily' || phase === 'leave') return getUp();
      if (daily) finish();
      if (first) startJob(first);
    }
  }
  function advance(dt, day, lamps, fold, hour) {
    clock += dt;
    s.t = clock;
    elapsed += dt;
    s.age += dt;
    fxTime -= dt;
    if (clock > blinkTime + blinkSpan) {
      blinkTime = clock + 1.8 + random() * 3.3;
      blinkSpan = 0.14 + random() * 0.07;
    }
    s.blink = clock >= blinkTime ? Math.sin(PI * sat((clock - blinkTime) / blinkSpan)) : 0;
    sync();

    if (phase === 'idle') {
      if (nav.room(s.x, s.y) === '次卧' && bedroom !== 'guest') go('exit');
      else if (P.auto && rest) {
        const r = rest;
        rest = null;
        beginDaily(r.key, r.span, { roomOverride: r.roomOverride || '' });
      } else if (rest && rest.force) {
        const r = rest;
        rest = null;
        beginDaily(r.key, r.span, { roomOverride: r.roomOverride || '' });
      } else if (P.auto && !kitty.focus && clock >= nextDaily) beginDaily(nextActivity(hour));
    } else if (phase === 'walking') walk(dt);
    else if (phase === 'faceDoor') {
      s.status = '在门外停下';
      if (turn(S.knock.angle, dt)) {
        enter('knock', 'knock');
        s.target = S.knock.target;
      }
    } else if (phase === 'knock') {
      const old = s.u;
      s.u = sat(elapsed / durations.knock);
      s.weight = 1;
      if ([0.28, 0.55].some((a) => old < a && s.u >= a)) ui.sound('knock');
      s.bubble = s.u > 0.15 ? '妈妈，我能进来吗？' : '';
      if (s.u >= 1) enter('answer');
    } else if (phase === 'answer') {
      s.status = '等妈妈回应';
      if (elapsed >= 0.42) {
        s.bubble = '妈妈：进来吧';
        s.status = '妈妈说可以进来';
      }
      if (elapsed >= 1.62) {
        permission = true;
        enter('walking', 'walk');
      }
    } else if (phase === 'call') {
      const petName = getPetName();
      s.status = `等${petName}跑过来`;
      s.bubble = `${petName}，来呀！`;
      s.u = sat(elapsed / 0.8);
      s.weight = ramp(0, 0.4, elapsed);
      if (!hasPet()) {
        if (job) {
          job.magic = false;
          perform();
        } else finish();
      } else {
        if ((!called || !kitty.busy) && elapsed > 0.24 && (!called || elapsed > 0.75)) {
          const [x, y] = at(s, station.angle, daily?.key === 'play' ? playDistance : 0.47);
          called = kitty.summon(x, y, station.angle + PI) !== false;
        }
        if (called && kitty.ready && elapsed > 1.16) {
          called = false;
          if (job) perform();
          else settle();
        } else if (elapsed > 32) error(`${petName}还没走到安全的位置，请再试一次。`);
      }
    } else if (phase === 'gesture') gesture(dt);
    else if (phase === 'daily' || phase === 'leave') {
      const key = daily.key,
        nap = sleep(key),
        time = nap ? 2.85 : sitting(key) ? 1.95 : 0.86;
      if (phase === 'daily') {
        s.u = sat(elapsed / daily.span);
        s.weight = smooth(elapsed / time);
        if (elapsed >= daily.span) getUp();
      } else {
        s.weight = interrupted * (1 - smooth(elapsed / time));
        if (!s.weight) finish();
      }
      if (daily && key === 'play') {
        const paw = s.weight * (0.5 - 0.5 * cos(s.age * 3.35)) ** 4;
        if (s.weight > 0.78 && Math.floor(s.age / 1.85) !== Math.floor((s.age - dt) / 1.85)) {
          ui.sound('bell');
        }
        catPose(0, paw, s.angle, playDistance + 0.08 * ramp(0, 0.78, s.weight));
      }
    }
    s.room = nav.room(s.x, s.y);
    const circuits = {
      主卧: [1, 7, 12],
      次卧: [2, 13, 14],
      阳台: [5],
      过道: [17, 0],
      厨房: [3],
      卫生间: [4, 9],
      玄关: [8, 15],
      餐区: [0, 16],
    }[s.room] || [0, 6, 18];
    const sun = day * (1 - 0.76 * fold[s.room === '主卧' ? 1 : s.room === '次卧' ? 2 : 0]);
    const power = 0.205 + 0.58 * sun + (0.49 * Math.max(...circuits.map((i) => lamps[i] || 0))) / 100;
    s.light += (min(1, power) - s.light) * (1 - Math.exp(-dt * 10));
    energy = sat(energy + dt * (sleep(s.action) ? 0.008 : -0.0016));
    hunger = sat(hunger + dt * (s.action === 'eat' ? -0.012 : 0.0017));
    const count = isPrimary ? getQueue().jobs.length : 0;
    s.effect = fxTime > 0 ? effect : '';
    if (reportUI) {
      ui.update({
        room: s.room,
        status: s.status,
        queue: count,
        bubble: s.bubble,
        effect: s.effect,
        busy: !!job || !!count,
      });
    }
    if (kitty && !kitty.busy) kitty.avoid(s.x, s.y, path[0]);
  }
  return {
    s,
    advance,
    sync,
    setProfile({ name, primary, bedroom: nextBed } = {}) {
      if (typeof name === 'string' && name.trim()) memberName = name.trim();
      if (typeof primary === 'boolean') isPrimary = primary;
      if (typeof nextBed === 'string' && nextBed) bedroom = nextBed;
    },
    dispose() {
      releaseClaim();
      releaseCat();
    },
    get id() { return memberId; },
    get name() { return memberName; },
    get primary() { return isPrimary; },
    reset,
    get phase() {
      return phase;
    },
    get magic() {
      return !!job?.magic;
    },
    get busy() {
      return !!job || getQueue().jobs.length > 0;
    },
    get info() {
      return {
        ...s,
        phase,
        magic: !!job?.magic,
        stage: station?.room,
        permission,
        committed,
        queue: getQueue().jobs.length,
        activity: daily?.key,
      };
    },
    cancel() {
      permission = s.room === '次卧';
      sync();
    },
    // An optional, explicit selection uses the very same paths and poses as autonomous life.
    activity(key, { force = false, room = '' } = {}) {
      if ((!P.auto && !force) || !labels[key] || !S[key] || job || (isPrimary && getQueue().jobs.length))
        return false;
      if (phase === 'leave') {
        rest = { key, span: 35, force, roomOverride: room };
        return true;
      }
      if (phase === 'daily') {
        getUp();
        rest = { key, span: 35, force, roomOverride: room };
      } else {
        finish();
        beginDaily(key, 35, { roomOverride: room });
      }
      return true;
    },
    standUp() {
      rest = null;
      if (job) return false;
      stayIdleUntil = clock + 16;
      if (phase === 'daily') {
        getUp();
        return true;
      }
      if (phase === 'leave') {
        return true;
      }
      if (phase !== 'idle') {
        finish();
      }
      nextDaily = max(nextDaily, stayIdleUntil);
      return true;
    },
    goToRoom(roomName) {
      if (job || !roomStations[roomName]) return false;
      if (phase === 'daily' || phase === 'leave') {
        if (phase === 'daily') getUp();
        rest = { key: 'goto', span: 0.4, force: true, roomOverride: roomName };
        return true;
      }
      finish();
      beginDaily('goto', 0.4, { roomOverride: roomName });
      return true;
    },
  };
}
