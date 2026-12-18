// node work/live/cat-walk-test.cjs [seed count] [seconds per seed]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { runInNewContext } = require('node:vm');
const read = (file) => fs.readFileSync(path.join(__dirname, file));
const source = read('cat-walk.js').toString();
const api = {};
runInNewContext(source, api);
assert.equal(typeof api.createCatWalk, 'function', 'classic script global');
const createCatWalk = new Function(source + '\nreturn createCatWalk;')();
const seeds = Number(process.argv[2] || 256),
  seconds = Number(process.argv[3] || 120);
assert(Number.isInteger(seeds) && seeds > 0 && Number.isInteger(seconds) && seconds >= 90);
const hz = 90,
  dt = 1 / hz,
  maxSpeed = 2.03;
// Circumcircle of the whole body + 35 mm spare + half a frame of travel + mesh rounding.
const radius = Math.hypot(0.25, 0.12) + 0.035 + (maxSpeed * dt) / 2 + 0.0002;

// Independent oracle: unpack the actual fitted geometry like orbit.js, *not* the
// route's waypoints. Every triangle lies within its surface patch's bounding box.
function mesh() {
  const raw = gunzipSync(read('model.gz'));
  const [magic, count, groups, patches] = new Uint32Array(raw.buffer, raw.byteOffset, 4);
  assert.equal(magic, 0x51334733);
  assert.equal(groups, 17);
  const limits = new Uint32Array(raw.buffer, raw.byteOffset + 16, groups);
  const dims = new Uint16Array(raw.buffer, raw.byteOffset + 16 + 4 * groups, 2 * patches);
  const planes = raw.subarray(16 + 4 * (groups + patches));
  assert.equal(planes.length, count * 40);
  const bytes = new Uint8Array(6),
    boxes = [];
  let v = 0,
    group = 0;
  // Group 16 is the moving cut plane, not physical geometry.
  for (let j = 0; j < limits[15]; j++) {
    while (limits[group] <= j) group++;
    const end = v + dims[2 * j] * dims[2 * j + 1];
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (; v < end; v++) {
      for (let k = 0; k < 6; k++) bytes[k] += planes[k * count + v];
      for (let k = 0; k < 3; k++) {
        const x = (bytes[2 * k] + 256 * bytes[2 * k + 1] - 5000) / 5000;
        lo[k] = Math.min(lo[k], x);
        hi[k] = Math.max(hi[k], x);
      }
    }
    if (hi[2] > 0) boxes.push({ lo, hi, group, id: `model patch ${j}` });
  }
  return boxes;
}

const boxes = mesh();
function visibleAtHome(x, y) {
  // Trace an orthographic ray up from the starting paws through the home cutaway.
  const a = -0.722,
    e = 0.873;
  const dx = Math.sin(a) / Math.tan(e),
    dy = Math.cos(a) / Math.tan(e);
  const cut = 1.07 + 0.34 * Math.sin(e);
  const caps = [4, 0.18, 2.91, 2.91, 0.18, cut, cut, 0, 0, 4, 4, 0, 4, 4, 4, 0];
  for (const { lo, hi, group, id } of boxes) {
    if (!caps[group]) continue;
    const near = Math.max(lo[2], (hi[0] - x + 0.12) / dx, (lo[1] - y - 0.25) / dy);
    const far = Math.min(hi[2], caps[group], (lo[0] - x - 0.12) / dx, (hi[1] - y + 0.25) / dy);
    assert(near > far, `start obscured at ${x},${y} by ${id}`);
  }
}

// Spatially index every low surface, including low trays, chair legs and swung
// doors. Only the two verified stone sills are traversable above tile height.
const bins = Array.from({ length: 12 * 10 }, () => []);
function block({ lo, hi, id }) {
  for (let i = Math.max(0, Math.floor(lo[0] - radius)); i <= hi[0] + radius; i++) {
    for (let j = Math.max(0, Math.floor(lo[1] - radius)); j <= hi[1] + radius; j++) {
      bins[j * 10 + i].push({ lo, hi, id });
    }
  }
}
const sills = [
  [3.885, 5.0225, 4.755, 5.1775],
  [3.5625, 5.212, 3.7175, 6.12],
];
for (const { lo, hi, id } of boxes) {
  if (lo[2] > 0.72) continue;
  if (
    hi[2] <= 0.024 &&
    sills.some(
      ([l, t, r, b]) =>
        lo[0] >= l - 0.001 && lo[1] >= t - 0.001 && hi[0] <= r + 0.001 && hi[1] <= b + 0.001,
    )
  )
    continue;
  block({ lo, hi, id });
}
block({ lo: [2.69, 6.25], hi: [5, 8.1], id: '卫生间' });
block({ lo: [4.3, 8.1], hi: [6.5, 10.4], id: '厨房' });
function collision(x, y) {
  if (x < 0 || y < 0 || x > 8.1 || y > 10.4) return 'outside plan';
  for (const { lo, hi, id } of bins[Math.floor(y) * 10 + Math.floor(x)]) {
    const dx = Math.max(lo[0] - x, 0, x - hi[0]),
      dy = Math.max(lo[1] - y, 0, y - hi[1]);
    if (dx * dx + dy * dy < radius * radius) return `${id} [${lo}]..[${hi}]`;
  }
}
for (const p of [
  [5.6, 3],
  [7.7, 3],
  [6.7, 7],
  [6.14, 0.9],
  [4, 5.1],
  [4.48, 6.3],
  [6.44, 9.2],
]) {
  assert(collision(...p), `missing obstacle at ${p}`);
}

function rng(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
}
const start = {
  x: 6.86,
  y: 3.5,
  z: 0,
  ground: 0,
  angle: Math.PI / 2,
  speed: 0,
  air: 0,
  room: '客厅',
};
visibleAtHome(start.x, start.y);
{
  const walk = createCatWalk(rng(7)),
    ref = walk.pose;
  for (const t of [0, -2, NaN, Infinity, 2.9, 0.1]) {
    walk.step(t);
    assert.deepEqual(ref, start);
  }
  walk.step(0.18);
  assert(ref.speed > 0.3 && ref.y > start.y);
  walk.reset();
  assert.equal(ref, walk.pose);
  assert.deepEqual(ref, start);
  walk.resume();
  walk.step(0.18);
  assert(ref.speed > 0.3);
  for (let i = 0; ref.speed > 0 && i < hz * 15; i++) walk.step(dt);
  assert.equal(ref.speed, 0);
  const stopped = { ...ref };
  walk.resume();
  assert.deepEqual(ref, stopped);
  walk.step(0.8);
  assert(ref.speed > 0.2);
  walk.reset();
  walk.step(2.99);
  assert.deepEqual(ref, start);
}
// Different display rates, long frames, resume mid-air: same random timeline.
for (let seed = 1; seed <= 12; seed++) {
  const a = createCatWalk(rng(seed)),
    b = createCatWalk(rng(seed));
  for (let s = 0; s < 120; s++) {
    a.step(1);
    for (let k = 0; k < 60; k++) {
      b.step(1 / 60);
      if (b.pose.air) b.resume();
    }
    for (const key of Object.keys(start)) {
      if (key === 'room') assert.equal(a.pose[key], b.pose[key]);
      else assert(Math.abs(a.pose[key] - b.pose[key]) < 1e-8, `rate-dependent ${key}, seed ${seed}`);
    }
  }
}

let jumps = 0,
  stops = 0,
  frames = 0,
  latest = 0,
  fastest = 0,
  highest = 0;
function check(random, seed) {
  const w = createCatWalk(random),
    p = w.pose;
  let x = p.x,
    y = p.y,
    v = 0,
    a = p.angle,
    z = 0,
    air = 0,
    visits = 0,
    doors = 0;
  let jumpAt = 0,
    takeoff = 0,
    peak = 0,
    nJumps = 0,
    nStops = 0,
    ran = false;
  for (let i = 1; i <= hz * seconds; i++) {
    w.step(dt);
    const hit = collision(p.x, p.y);
    if (hit) assert.fail(`${seed} at ${i / hz}s: ${JSON.stringify(p)} hits ${hit}`);
    const speed = Math.hypot(p.x - x, p.y - y) * hz;
    assert(speed <= maxSpeed && p.speed >= 0 && p.speed <= maxSpeed);
    assert(Math.abs(p.speed - v) <= 3.01 * dt && Math.abs(speed - p.speed) < 0.036);
    assert(Math.abs(p.angle - a) < 7.4 * dt && Math.abs(p.z - z) < 1.95 * dt);
    if (speed > 0.1) {
      const alignment = ((p.x - x) * Math.cos(p.angle) + (p.y - y) * Math.sin(p.angle)) * hz;
      assert(alignment > speed * 0.993, 'sliding sideways');
    }
    assert(p.ground >= 0 && p.ground <= 0.024 && p.z >= p.ground && p.z <= 0.181);
    assert(p.air >= 0 && p.air <= 1);
    if (p.ground) {
      assert(!p.air);
      assert(
        (Math.abs(p.x - 3.64) < 0.21 && Math.abs(p.y - 5.666) < 0.2) ||
          (Math.abs(p.y - 5.1) < 0.21 && Math.abs(p.x - 4.32) < 0.2),
      );
    }
    if (Math.abs(p.y - 5.1) < 0.077 && p.x < 5) {
      assert(p.x > 3.924 + radius && p.x < 4.716 - radius && p.ground === 0.024);
      doors |= 1;
    }
    if (Math.abs(p.x - 3.64) < 0.077) {
      assert(p.y > 5.251 + radius && p.y < 6.081 - radius && p.ground === 0.024);
      doors |= 2;
    }
    if (p.air) {
      if (!air) {
        jumpAt = i;
        takeoff = p.angle;
        peak = 0;
      }
      assert(p.speed > 0.12 && p.z > p.ground);
      assert(Math.abs(p.angle - takeoff) < 0.231, 'turned sharply while airborne');
      peak = Math.max(peak, p.z);
      highest = Math.max(highest, peak);
    } else {
      assert.equal(p.z, p.ground);
      if (air) {
        assert(peak > 0.074 && i - jumpAt >= 21 && i - jumpAt <= 35);
        nJumps++;
      }
    }
    if (v > 0 && !p.speed) nStops++;
    if (p.speed > 1.3) ran = true;
    fastest = Math.max(fastest, p.speed);
    const before = visits;
    if (p.x > 5 && p.y >= 1.7 && p.y < 5.11) {
      assert.equal(p.room, '客厅');
      visits |= 1;
    } else if (p.y < 1.7) {
      assert.equal(p.room, '阳台');
      if (p.y < 1.4) visits |= 2;
    } else if (p.x < 5 && p.y < 5.1) {
      assert.equal(p.room, '主卧');
      if (p.y < 4.6) visits |= 4;
    } else if (p.x < 3.64) {
      assert.equal(p.room, '次卧');
      if (p.x < 2.65) visits |= 8;
    } else if (p.x < 5) assert.equal(p.room, '过道');
    else if (p.y >= 8.1) {
      assert.equal(p.room, '玄关');
      if (p.y > 9) visits |= 16;
    } else {
      assert.equal(p.room, '餐区');
      if (p.y > 6.9) visits |= 32;
    }
    if (before !== 63 && visits === 63) latest = Math.max(latest, i / hz);
    x = p.x;
    y = p.y;
    a = p.angle;
    v = p.speed;
    z = p.z;
    air = p.air;
  }
  assert(
    doors === 3 && visits === 63 && ran && nStops >= 5 && nJumps >= 3,
    `seed ${seed}: ${visits}, ${doors}, ${nStops}, ${nJumps}`,
  );
  stops += nStops;
  jumps += nJumps;
  frames += hz * seconds;
}
for (const value of [0, 0.5, 1 - Number.EPSILON]) check(() => value, `constant ${value}`);
for (let seed = 1; seed <= seeds; seed++) check(rng(Math.imul(seed, 0x9e3779b9)), seed);
console.log(
  `PASS ${seeds + 3} trajectories, ${frames} frames @ ${hz} Hz, ${boxes.length} mesh patches above floor`,
);
console.log(
  `Six rooms reached by ${latest.toFixed(2)} s; ${stops} stops, ${jumps} hops; peak ${highest.toFixed(3)} m, ${fastest.toFixed(2)} m/s`,
);
