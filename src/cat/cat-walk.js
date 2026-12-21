// Plan metres, as in scene.h. No timers: both locomotion and rests use step(seconds).
// With { free: true }, wait at every stop (including reset) for depart('walk'|'trot'|'zoom').
function createCatWalk(
  random = Math.random,
  { free = false, clearance, perches: enablePerches = false, species = 'cat', perchOccupancy = null, id = 'pet-cancan', spawn = null } = {},
) {
  const pose = {};
  const between = (a, b) => a + (b - a) * random();
  const mix = (a, b, f) => a + (b - a) * f;
  const ease = (t) => t * t * (3 - 2 * t);
  const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const nearest = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));

  // The free passages form a tree. Each gate is a *range of centres*, not a room
  // bounding box. Allow for turning the entire .50 x .24 body (radius .278).
  // Furniture below is in world XY: (x + sx*(u-X), y + sy*(v-Y)) from ray.cpp fit.
  const gate = (parent, x0, y0, x1, y1) => ({ parent, x0, y0, x1, y1 });
  const junction = gate(null, 6.76, 5.65, 6.94, 5.85);
  // Sofa, end table and throw end at X=6.19; pet tray in front of TV starts at 7.258.
  const sofa = gate(junction, 6.58, 4.64, 6.89, 4.98);
  const lounge = gate(sofa, 6.55, 2.65, 6.91, 3.69);
  const arch = gate(lounge, 6.59, 1.75, 6.91, 2.09);
  // Turn on the balcony just before the pinch between chair (6.446) and bin (7.047).
  const balcony = gate(arch, 6.74, 1.25, 6.8, 1.39);
  // East of the dining chairs/bag (6.721), west of the cart and pantry (7.537).
  const aisle = gate(junction, 7.06, 6.05, 7.19, 6.21);
  const table = gate(aisle, 7.08, 6.98, 7.17, 7.68);
  const entry = gate(table, 7.05, 8.29, 7.21, 8.52);
  const foyer = gate(entry, 7.01, 9.04, 7.17, 9.79);
  // Stay north of the bathroom, round the end table (Y=5.059) before heading west.
  const west = gate(junction, 5.36, 5.56, 5.94, 5.79);
  const fork = gate(west, 4.27, 5.64, 4.37, 5.75);
  const mainDoor = gate(fork, 4.28, 5.07, 4.36, 5.13);
  const main = gate(mainDoor, 4.21, 4.44, 4.38, 4.58);
  const smallDoor = gate(fork, 3.27, 5.58, 3.5, 5.74);
  const small = gate(smallDoor, 2.24, 5.63, 2.52, 5.81);

  // Only stop in existing turning areas, never on a sill or in the narrow aisle.
  const spine = [balcony, lounge, sofa, junction, table, entry, foyer];
  const stations = [...spine, west, fork, main, small];

  function room(x, y) {
    if (x < 5) return y < 5.1 ? '主卧' : x < 3.64 ? '次卧' : '过道';
    return y < 1.7 ? '阳台' : y < 5.11 ? '客厅' : y < 8.1 ? '餐区' : '玄关';
  }

  // Both bedroom sills are 155 mm deep and 24 mm high. Ease onto their lips.
  function sill(x, y) {
    if (x > 4.76 || y < 4.85 || y > 6.12) return 0;
    const d = x < 3.92 ? Math.abs(x - 3.64) : Math.abs(y - 5.1);
    return 0.024 * ease(Math.min(1, Math.max(0, (0.2 - d) / 0.1225)));
  }

  // Elevated furniture perches: sofa, TV cabinet (cats only), master bed, guest bed (dining table excluded).
  let currentSpecies = species === 'dog' ? 'dog' : 'cat';
  const PERCHES = [
    { id: 'sofa', label: '沙发上', room: '客厅', x: 5.88, y: 3.22, z: 0.56, angle: 0, launch: { x: 6.56, y: 3.22 }, dogOk: true },
    { id: 'tv', label: '电视柜上', room: '客厅', x: 7.66, y: 3.82, z: 0.46, angle: Math.PI, launch: { x: 6.88, y: 3.82 }, dogOk: false },
    { id: 'masterBed', label: '主卧床上', room: '主卧', x: 3.65, y: 3.8, z: 0.93, angle: 0.65, launch: { x: 4.28, y: 4.46 }, dogOk: true },
    { id: 'guestBed', label: '次卧床上', room: '次卧', x: 1.45, y: 6.15, z: 0.665, angle: -0.45, launch: { x: 2.26, y: 5.75 }, dogOk: true },
  ];
  function releasePerchClaim() {
    if (!perchOccupancy) return;
    for (const [k, v] of perchOccupancy) if (v === id) perchOccupancy.delete(k);
  }
  function claimPerch(p) {
    releasePerchClaim();
    if (perchOccupancy && p) perchOccupancy.set(p.id, id);
  }

  let here, choices, wait, first, path, index, time, turn, startAngle, hopDue, hops;
  let detached, yielding, lastHuman, escape, hold;
  let leap, currentPerch, pendingPerch;
  function reset() {
    releasePerchClaim();
    const sx = Number.isFinite(spawn?.x) ? spawn.x : 6.86;
    const sy = Number.isFinite(spawn?.y) ? spawn.y : 3.5;
    const sa = Number.isFinite(spawn?.angle) ? spawn.angle : Math.PI / 2;
    Object.assign(pose, {
      x: sx,
      y: sy,
      z: 0,
      ground: 0,
      angle: sa,
      speed: 0,
      air: 0,
      room: room(sx, sy),
      ...(enablePerches ? { perch: '' } : {}),
    });
    here = lounge;
    detached = Boolean(spawn);
    yielding = false;
    lastHuman = escape = null;
    leap = currentPerch = pendingPerch = null;
    hold = 0;
    choices = [];
    wait = free ? 0 : 3;
    first = true;
    path = null;
    hopDue = 0;
  }

  // Default tour only: draw without replacement so even a constant test RNG
  // eventually visits all six rooms.
  function tourGoal() {
    if (!choices.length) {
      choices = [main, small, foyer, random() < 0.5 ? west : table, balcony];
      if (!first) choices.push(random() < 0.5 ? lounge : sofa);
    }
    const available = choices.filter((g) => g !== here && !(first && g === balcony));
    const goal = available[Math.floor(random() * available.length)];
    choices.splice(choices.indexOf(goal), 1);
    return goal;
  }

  function freeGoal(zoom) {
    // Most sprints get a long stretch along the balcony–foyer corridor. From
    // the bedroom wing that stretch starts only after rounding the junction.
    // Otherwise draw afresh from *all* other stops, including the last one.
    const origin = spine.includes(here) ? pose.y : (junction.y0 + junction.y1) / 2;
    const available =
      zoom && random() < 0.6
        ? spine.filter((g) => Math.abs((g.y0 + g.y1) / 2 - origin) >= 3)
        : stations.filter((g) => g !== here);
    return available[Math.floor(random() * available.length)];
  }

  function route(zoom) {
    const goal = free ? freeGoal(zoom) : tourGoal();
    const ancestors = (g) => {
      const list = [];
      for (; g; g = g.parent) list.push(g);
      return list;
    };
    const from = ancestors(here),
      to = ancestors(goal);
    let common;
    while (from.length && to.length && from.at(-1) === to.at(-1)) {
      common = from.pop();
      to.pop();
    }
    const gates = from.concat(common, to.reverse()).slice(1);
    here = goal;
    const points = gates.map((g) => {
      // Less sideways drift on a sprint, still strictly inside each safe gate.
      const inset = zoom ? (g.x1 - g.x0) * 0.32 : 0;
      return { x: between(g.x0 + inset, g.x1 - inset), y: between(g.y0, g.y1) };
    });
    if (!free && first) points[0].x = pose.x; // first tour stride faces +Y
    return [{ x: pose.x, y: pose.y }, ...points];
  }

  // An interrupted trip has no station: `here` already names the OLD goal.
  // Connect the actual paws and the requested stop to the visible gate centres.
  // The extra bends skirt the resident on the sofa side of the lounge.
  const guides = [...stations, arch, aisle, mainDoor, smallDoor].map((g) => ({
    x: (g.x0 + g.x1) / 2,
    y: (g.y0 + g.y1) / 2,
  }));
  guides.push(
    { x: 6.38, y: 2.56 },
    { x: 6.38, y: 3.22 },
    { x: 6.47, y: 3.4 },
    // Exit on the TV side if a spin is cancelled partway around.
    { x: 7.13, y: 2.89 },
    { x: 7.105, y: 3.09 },
    { x: 7.09, y: 3.35 },
  );
  function connect(goal, person) {
    return (
      floorRoute(goal, person, false) ||
      floorRoute(goal, person, true) ||
      (person ? floorRoute(goal, person, true, 0.26) : null)
    );
  }
  function floorRoute(goal, person, narrow, maxGap = narrow ? 0.34 : 0.412) {
    const start = { x: pose.x, y: pose.y };
    if (distance(start, goal) < 1e-7) return null;
    const gap = person
      ? Math.max(0, Math.min(maxGap, distance(start, person) - 0.007, distance(goal, person)))
      : 0;
    const tight = clearance && clearance(start.x, start.y) < 0.278;
    function safe(p) {
      // In the straight passing lane the cat is side-on to the sofa.
      const r = p.x < 6.46 && p.x > 6.3 && p.y > 2.25 && p.y < 3.56 ? 0.25 : 0.278;
      // A short sidestep can end inside a wall pocket. Leave it side-on,
      // then restore normal turning clearance away from the start.
      const radius = narrow
        ? 0.234
        : tight
          ? Math.min(r, 0.235 + Math.max(0, distance(start, p) - 0.2) * 0.15)
          : r;
      return (
        (!clearance || clearance(p.x, p.y) >= radius) && (!gap || distance(p, person) >= gap - 1e-6)
      );
    }
    function visible(a, b) {
      const n = Math.ceil(distance(a, b) / 0.015);
      for (let i = 1; i <= n; i++)
        if (!safe({ x: mix(a.x, b.x, i / n), y: mix(a.y, b.y, i / n) })) return false;
      return true;
    }
    const nodes = [start, goal, ...guides];
    if (narrow)
      nodes.push(
        { x: 6.747, y: 0.61 },
        { x: 6.746, y: 1.33 },
        { x: 6.74, y: 1.62 },
        { x: 6.64, y: 1.82 },
        { x: 6.23, y: 1.64 },
        { x: 6.456, y: 1.592 },
        { x: 6.52, y: 2.15 },
        { x: 6.38, y: 2.28 },
        { x: 6.382, y: 2.865 },
        { x: 6.38, y: 3.5 },
        { x: 6.56, y: 3.61 },
        { x: 7.04, y: 2.18 },
        { x: 7.12, y: 2.55 },
        { x: 7.12, y: 3.62 },
      );
    if (tight || narrow) {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const p = { x: start.x + 0.16 * Math.cos(a), y: start.y + 0.16 * Math.sin(a) };
        if (safe(p)) nodes.push(p);
      }
    }
    const cost = nodes.map(() => Infinity),
      prev = [],
      done = [];
    cost[0] = 0;
    for (;;) {
      let i = -1;
      for (let j = 0; j < nodes.length; j++)
        if (!done[j] && cost[j] < (i < 0 ? Infinity : cost[i])) i = j;
      if (i < 0) return null;
      if (i === 1) break;
      done[i] = true;
      for (let j = 1; j < nodes.length; j++) {
        const d = cost[i] + distance(nodes[i], nodes[j]);
        if (!done[j] && d < cost[j] && visible(nodes[i], nodes[j])) {
          cost[j] = d;
          prev[j] = i;
        }
      }
    }
    const points = [];
    for (let i = 1; i !== undefined; i = prev[i]) points.unshift(nodes[i]);
    // Check curved corners too. Pull their control points closer if a broad
    // turn would clip a door jamb or the inside of the passing lane.
    for (const radius of [0.38, 0.12, 0.025, 0.002]) {
      const controls = [start];
      for (let i = 1; i < points.length - 1; i++) {
        const b = points[i];
        const toward = (a) => {
          const f = Math.min(0.4, radius / distance(a, b));
          return { x: mix(b.x, a.x, f), y: mix(b.y, a.y, f) };
        };
        controls.push(toward(points[i - 1]), b, toward(points[i + 1]));
      }
      const samples = curve([...controls, goal]);
      if (samples.every(safe)) return samples;
    }
    return null;
  }

  // Round only between adjacent midpoints. Each quadratic stays in the triangle
  // spanned by those midpoints and its gate; no overshoot beyond a door jamb.
  // Tabulate arc length and unwrapped tangent once per trip, not per display frame.
  function curve(points) {
    const samples = [];
    let a = points[0],
      angle = pose.angle;
    for (let i = 0; i < points.length; i++) {
      const last = i === points.length - 1;
      const c = last ? points[i] : mid(points[i], points[i + 1]);
      const b = i === 0 || last ? mid(a, c) : points[i];
      const n = Math.max(1, Math.ceil((distance(a, b) + distance(b, c)) / 0.03));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const t = k / n;
        const x0 = mix(a.x, b.x, t),
          x1 = mix(b.x, c.x, t);
        const y0 = mix(a.y, b.y, t),
          y1 = mix(b.y, c.y, t);
        angle = nearest(angle, Math.atan2(y1 - y0, x1 - x0));
        samples.push({ x: mix(x0, x1, t), y: mix(y0, y1, t), angle });
      }
      a = c;
    }
    return samples;
  }

  function plan(gait, samples) {
    const zoom = gait === 'zoom';
    path = samples || curve(route(zoom));
    startAngle = pose.angle;
    turn = Math.abs(path[0].angle - startAngle) * 0.205;
    time = index = 0;
    const run = free ? gait !== 'walk' : first || random() < 0.49;
    const cruise = zoom ? between(3.35, 3.8) : run ? between(1.38, 2.02) : between(0.68, 1.02);
    const accel = zoom ? 5.4 : 2.6,
      brake = zoom ? 6 : 3;
    const end = path.length - 1;
    path[0].v = path[0].t = 0;
    // Bound lateral acceleration on bends. Forward/backward passes reserve room
    // to accelerate and brake BEFORE the turn, threshold or destination.
    for (let i = 1; i <= end; i++) {
      const p = path[i],
        prev = path[i - 1];
      p.ds = distance(prev, p);
      const bend = Math.abs(p.angle - prev.angle) / p.ds;
      const slow = p.x < 4.85 || p.y < 1.55 || (free && (prev.x < 4.85 || prev.y < 1.55));
      const limit = Math.min(cruise, slow ? 0.96 : Infinity, Math.sqrt(2.6 / bend));
      // In free mode cap both ends of the chord, including the start of a bend.
      if (free) prev.v = Math.min(prev.v, limit);
      p.v = Math.min(limit, Math.sqrt(prev.v ** 2 + 2 * accel * p.ds));
    }
    path[end].v = 0;
    for (let i = end; i > 0; i--) {
      const p = path[i],
        prev = path[i - 1];
      prev.v = Math.min(prev.v, Math.sqrt(p.v ** 2 + 2 * brake * p.ds));
    }
    for (let i = 1; i <= end; i++) {
      const p = path[i],
        prev = path[i - 1];
      p.t = prev.t + (2 * p.ds) / (p.v + prev.v);
    }

    // Ballistic hops on a steady stride, away from sills, pivots and braking.
    // Carry the random interval across trips rather than jumping at every gate.
    hops = [];
    if (samples) return; // keep all four paws down on a directed approach
    if (first) hopDue = between(0.72, 0.97);
    for (let i = 0; i <= end; i++) {
      const p = path[i];
      if (p.t < Math.max(0.48, hopDue) || p.t > path[end].t - 0.51) continue;
      if (p.x < 5.2 || p.y < 1.78 || p.v < 0.66) continue;
      // The longest flight is 0.384 s. Reject any window spanning a sharp turn.
      let l = i,
        r = i;
      while (path[l].t > p.t - 0.192) l--;
      while (path[r].t < p.t + 0.192) r++;
      let yaw = 0,
        change = 0;
      for (let j = l; j < r; j++) {
        yaw += Math.abs(path[j + 1].angle - path[j].angle);
        change += Math.abs(path[j + 1].v - path[j].v);
      }
      if (yaw > 0.23 || change > 0.54) continue;
      const height = between(0.075, run ? 0.18 : 0.126);
      hops.push({ apex: p.t, half: Math.sqrt((2 * height) / 9.81), height });
      hopDue = p.t + between(3.6, 7.8);
    }
    hopDue -= path[end].t;
    first = false;
  }

  function move(t) {
    while (index < path.length - 2 && path[index + 1].t < t) index++;
    const a = path[index],
      b = path[index + 1];
    const u = (t - a.t) / (b.t - a.t);
    pose.speed = mix(a.v, b.v, u);
    const f = (u * (a.v + pose.speed)) / (a.v + b.v);
    pose.x = mix(a.x, b.x, f);
    pose.y = mix(a.y, b.y, f);
    pose.angle = mix(a.angle, b.angle, f);
    pose.room = room(pose.x, pose.y);
    pose.ground = sill(pose.x, pose.y);
    pose.z = pose.ground;
    pose.air = 0;
    for (const h of hops) {
      const u = (t - h.apex) / h.half;
      if (Math.abs(u) < 1) {
        pose.air = 1 - u * u;
        pose.z += h.height * pose.air;
        break;
      }
    }
  }

  function startLeap(to, targetPerch, after = null) {
    const d = distance(pose, to);
    const jumpAngle = d > 1e-4 ? Math.atan2(to.y - pose.y, to.x - pose.x) : to.angle;
    leap = {
      from: { x: pose.x, y: pose.y, z: pose.z, angle: pose.angle },
      to: { x: to.x, y: to.y, z: to.z ?? 0, angle: to.angle ?? jumpAngle },
      jumpAngle: nearest(pose.angle, jumpAngle),
      t: 0,
      duration: Math.max(0.42, Math.min(0.62, 0.34 + d * 0.28)),
      peak: Math.max(pose.z, to.z ?? 0) + 0.22,
      perch: targetPerch || null,
      after,
    };
    path = null;
    pose.perch = '';
    currentPerch = null;
  }

  function stepLeap(dt) {
    const used = Math.min(dt, leap.duration - leap.t);
    leap.t += used;
    const u = Math.min(1, leap.t / leap.duration);
    const s = ease(u);
    pose.x = mix(leap.from.x, leap.to.x, s);
    pose.y = mix(leap.from.y, leap.to.y, s);
    const baseZ = mix(leap.from.z, leap.to.z, u);
    const lift = Math.max(0.08, leap.peak - (leap.from.z + leap.to.z) / 2);
    pose.air = 4 * u * (1 - u);
    pose.ground = u > 0.85 ? leap.to.z : leap.from.z;
    pose.z = baseZ + lift * pose.air;
    const landAngle = nearest(leap.jumpAngle, leap.to.angle);
    pose.angle = u < 0.72 ? mix(leap.from.angle, leap.jumpAngle, ease(u / 0.72)) : mix(leap.jumpAngle, landAngle, ease((u - 0.72) / 0.28));
    pose.speed = distance(leap.from, leap.to) / leap.duration;
    pose.room = leap.perch && u > 0.5 ? leap.perch.room : room(pose.x, pose.y);
    if (u >= 1) {
      pose.x = leap.to.x;
      pose.y = leap.to.y;
      pose.z = pose.ground = leap.to.z;
      pose.angle = leap.to.angle;
      pose.air = 0;
      pose.speed = 0;
      currentPerch = leap.perch;
      if (currentPerch) claimPerch(currentPerch);
      else releasePerchClaim();
      pose.perch = currentPerch ? currentPerch.label : '';
      pose.room = currentPerch ? currentPerch.room : room(pose.x, pose.y);
      detached = !currentPerch;
      const after = leap.after;
      leap = null;
      if (after) after();
    }
    return used;
  }

  function step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return pose;
    while (dt > 0) {
      if (leap) {
        dt -= stepLeap(dt);
        if (free && !leap && !path) break;
        continue;
      }
      if (wait > 0) {
        const rest = Math.min(wait, dt);
        wait -= rest;
        dt -= rest;
        if (!dt) break;
      }
      if (!path) {
        if (free) break;
        plan();
      }
      const duration = path.at(-1).t;
      const used = Math.min(dt, turn + duration - time);
      time += used;
      dt -= used;
      if (time < turn) {
        pose.angle = mix(startAngle, path[0].angle, ease(time / turn));
      } else if (time < turn + duration) {
        move(time - turn);
      } else {
        move(duration);
        path = null;
        if (pendingPerch) {
          const target = pendingPerch;
          pendingPerch = null;
          if (!lastHuman || distance(lastHuman, target) >= 0.85) {
            startLeap(target, target, null);
            continue;
          }
        }
        if (free) break; // discard leftover time; only depart() can start another trip
        wait = random() < 0.26 ? between(0.32, 0.8) : between(1.1, 3.2);
      }
    }
    return pose;
  }

  function resume() {
    wait = 0; // an interaction in mid-stride or mid-hop leaves its phase untouched
  }

  function pickPerch() {
    const candidates = PERCHES.filter(
      (p) =>
        (currentSpecies !== 'dog' || p.dogOk) &&
        (!perchOccupancy || !perchOccupancy.get(p.id) || perchOccupancy.get(p.id) === id) &&
        (!lastHuman || distance(lastHuman, p) >= 0.95) &&
        (!currentPerch || p.id !== currentPerch.id),
    );
    if (!candidates.length) return null;
    const sameRoom = candidates.filter((p) => p.room === pose.room);
    const pool = sameRoom.length && random() < 0.65 ? sameRoom : candidates;
    return pool[Math.floor(random() * pool.length)];
  }

  function hopToPerch(targetOrId, gait = 'trot', force = false) {
    if (leap) return false;
    if (path) {
      if (!force) return false;
      stop();
    }
    const target =
      typeof targetOrId === 'string'
        ? PERCHES.find((p) => p.id === targetOrId && (currentSpecies !== 'dog' || p.dogOk))
        : targetOrId || pickPerch();
    if (!target) return false;
    if (perchOccupancy && perchOccupancy.get(target.id) && perchOccupancy.get(target.id) !== id) return false;
    if (currentPerch) {
      const fromPerch = currentPerch;
      startLeap({ ...fromPerch.launch, z: 0 }, null, () => {
        hopToPerch(target, gait);
      });
      return true;
    }
    claimPerch(target);
    if (distance(pose, target.launch) < 0.16) {
      startLeap(target, target, null);
      return true;
    }
    const samples = (lastHuman && connect(target.launch, lastHuman)) || connect(target.launch);
    if (!samples) {
      releasePerchClaim();
      return false;
    }
    pendingPerch = target;
    detached = true;
    plan(gait, samples);
    return true;
  }

  function depart(gait = 'walk') {
    if (path || leap || !['walk', 'trot', 'zoom'].includes(gait)) return false;
    if (currentPerch) {
      const fromPerch = currentPerch;
      startLeap({ ...fromPerch.launch, z: 0 }, null, () => {
        detached = true;
        depart(gait);
      });
      return true;
    }
    if (enablePerches && gait !== 'zoom' && random() < 0.28) {
      if (hopToPerch(null, gait)) return true;
    }
    if (detached) {
      // Rejoin the normal station tree from a sidestep or an early set-down,
      // routing around the resident if they are standing in the passage.
      const goal = freeGoal(false);
      const target = { x: (goal.x0 + goal.x1) / 2, y: (goal.y0 + goal.y1) / 2 };
      const samples = (lastHuman && connect(target, lastHuman)) || connect(target);
      if (!samples) return false;
      here = goal;
      detached = false;
      plan(gait, samples);
    } else plan(gait);
    return true;
  }

  function stop() {
    path = null;
    pendingPerch = null;
    pose.speed = 0;
    detached = true;
    yielding = false;
    escape = lastHuman = null;
  }
  function approach(goal, person) {
    if (leap) return false;
    if (currentPerch) {
      const fromPerch = currentPerch;
      startLeap({ ...fromPerch.launch, z: 0 }, null, () => {
        approach(goal, person);
      });
      return true;
    }
    const samples = connect(goal, person);
    if (!samples && distance(pose, goal) >= 1e-7) return false;
    stop();
    if (samples) plan('trot', samples);
    return true;
  }

  // Give way in the direction with most usable floor. Prefer a lateral step
  // across the person's line of travel; retreat if the aisle is too narrow.
  // Keep a chosen side until the step ends, even if the person briefly stops.
  function sidestep(h, dx, dy, tight = false) {
    // Only squeeze sideways if there's no room for a normal 16 cm step.
    // Check the whole segment, including the short way out of a wall pocket.
    const radius = tight ? 0.235 : 0.285;
    let best = null,
      score = -Infinity;
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12,
        c = Math.cos(a),
        s = Math.sin(a);
      if ((!tight || !h.next) && c * (pose.x - h.x) + s * (pose.y - h.y) < -0.001) continue;
      for (let n = 1; n <= 30; n++) {
        const x = pose.x + c * n * 0.02,
          y = pose.y + s * n * 0.02;
        if (clearance && clearance(x, y) < radius) break;
        if (Math.hypot(x - h.x, y - h.y) < Math.min(0.321, distance(pose, h) - 0.006)) break;
        if (!tight && n < 8) continue;
        const side = Math.abs((x - h.x) * dy - (y - h.y) * dx);
        // Prefer crossing the person's line over backing straight away. This
        // is what opens a shoulder-sized passing lane in a bedroom doorway.
        const value =
          Math.min(0.52, side) * 3 +
          Math.min(0.94, Math.hypot(x - h.x, y - h.y)) * 0.42 +
          (h.next ? 1.8 * Math.min(0.68, Math.hypot(x - h.next.x, y - h.next.y)) : 0);
        if (value > score) {
          score = value;
          best = { x, y };
        }
      }
    }
    return best;
  }
  function avoid(h, dt, awake) {
    const prev = lastHuman;
    lastHuman = h;
    if (leap) return false;
    if (currentPerch) {
      if (h && awake && distance(pose, h) < 0.85) {
        const fromPerch = currentPerch;
        startLeap({ ...fromPerch.launch, z: 0 }, null, null);
      }
      return false;
    }
    const d = h ? distance(pose, h) : Infinity;
    // A sprint can cover over a metre in one hop. Do not start one on a
    // collision course; a hop already in progress always finishes its arc.
    if (path && h && d < 2.6 && !pose.air && hops.length) {
      const t = time - turn;
      hops = hops.filter((hop) => hop.apex - hop.half > t + dt);
    }
    if (pose.air || !h || d > 1.15) {
      if (yielding) stop();
      escape = null;
      yielding = false;
      return false;
    }
    const move = prev && distance(h, prev) > 1e-5;
    const dx = h.next ? h.next.x - h.x : move ? h.x - prev.x : pose.x - h.x;
    const dy = h.next ? h.next.y - h.y : move ? h.y - prev.y : pose.y - h.y;
    const len = Math.hypot(dx, dy) || 1;
    const approaching = move && distance(pose, prev) > d + 1e-5;
    const closing =
      path && (h.x - pose.x) * Math.cos(pose.angle) + (h.y - pose.y) * Math.sin(pose.angle) > 0;
    if (
      (approaching && d < 0.92) ||
      d < 0.56 ||
      (closing && d < 0.53 + pose.speed * Math.max(0.14, dt))
    ) {
      if (!yielding) {
        stop();
        lastHuman = h;
      }
      yielding = true;
      hold = 0.48;
      if (!escape)
        escape = sidestep(h, dx / len, dy / len) || sidestep(h, dx / len, dy / len, true);
    }
    if (!yielding) return false;
    if (!awake) return true;
    if (escape) {
      const dist = distance(pose, escape),
        step = Math.min(dist, dt * 1.53);
      const a = Math.atan2(escape.y - pose.y, escape.x - pose.x);
      pose.angle = nearest(pose.angle, a);
      pose.x += step * Math.cos(a);
      pose.y += step * Math.sin(a);
      pose.room = room(pose.x, pose.y);
      pose.ground = pose.z = sill(pose.x, pose.y);
      pose.speed = dt ? step / dt : 0;
      if (step >= dist) escape = null;
    } else {
      pose.speed = 0;
      if ((hold -= dt) <= 0) yielding = false;
    }
    return yielding;
  }

  function hopDown() {
    if (!currentPerch) return false;
    const from = currentPerch;
    pendingPerch = null;
    startLeap({ ...from.launch, z: 0 }, null, null);
    return true;
  }

  function goToRoom(roomName) {
    const map = {
      客厅: lounge,
      客餐厅: lounge,
      阳台: balcony,
      餐区: table,
      餐厅: table,
      玄关: foyer,
      主卧: main,
      次卧: small,
      过道: fork,
    };
    const goal = map[roomName];
    if (!goal || leap) return false;
    const target = { x: (goal.x0 + goal.x1) * 0.5, y: (goal.y0 + goal.y1) * 0.5 };
    return approach(target);
  }

  reset();
  const walk = { pose, step, resume, reset };
  if (!free) return walk;
  return {
    ...walk,
    depart,
    hopToPerch,
    hopDown,
    goToRoom,
    setSpecies(next) {
      currentSpecies = next === 'dog' ? 'dog' : 'cat';
      if (currentSpecies === 'dog' && currentPerch && !currentPerch.dogOk) {
        const fromPerch = currentPerch;
        startLeap({ ...fromPerch.launch, z: 0 }, null, null);
      }
    },
    releasePerchClaim,
    get perches() {
      return PERCHES.filter((p) => currentSpecies !== 'dog' || p.dogOk).map(({ id: pid, label, room: r, x, y, z }) => ({
        id: pid,
        label,
        room: r,
        x,
        y,
        z,
      }));
    },
    approach,
    avoid,
    stop,
    room,
    get stopped() {
      return path === null && leap === null; // a pivot or leap is already part of the next trip
    },
  };
}
