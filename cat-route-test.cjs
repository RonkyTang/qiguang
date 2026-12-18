// node work/live/cat-route-test.cjs — free departures, not the timed tour.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { gunzipSync } = require('node:zlib');
const read = (name) => readFileSync(join(__dirname, name));
const createCatWalk = new Function(read('cat-walk.js') + '\nreturn createCatWalk;')();
const rng = (seed) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
const free = (random) => createCatWalk(random, { free: true });
const dt = 1 / 120;
// Enclose the whole rotating body, 35 mm margin, mesh rounding and travel to
// the nearest frame, even at the fastest possible point between two samples.
const body = Math.hypot(0.25, 0.12);
const radius = body + 0.035 + 0.0002 + (3.8 * dt) / 2;

// Like cat-walk-test, bound every fitted low surface patch, not just vertices
// or the waypoint rectangles. Exclude only the floor, cut caps and two sills.
const bins = Array.from({ length: 120 }, () => []);
const reach = 0.5;
function block(l, t, r, b, id) {
  for (let y = Math.max(0, Math.floor(t - reach)); y <= b + reach; y++)
    for (let x = Math.max(0, Math.floor(l - reach)); x <= r + reach; x++)
      bins[y * 10 + x].push({ l, t, r, b, id });
}
function loadMesh() {
  const raw = gunzipSync(read('model.gz'));
  const [magic, count, groups, patches] = new Uint32Array(raw.buffer, raw.byteOffset, 4);
  assert.equal(magic, 0x51334733);
  assert.equal(groups, 17);
  const end = raw.readUInt32LE(16 + 15 * 4);
  const dims = new Uint16Array(raw.buffer, raw.byteOffset + 16 + groups * 4, patches * 2);
  const data = raw.subarray(16 + (groups + patches) * 4);
  assert.equal(data.length, count * 40);
  const bytes = new Uint8Array(6);
  let v = 0;
  for (let j = 0; j < end; j++) {
    const stop = v + dims[j * 2] * dims[j * 2 + 1];
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (; v < stop; v++) {
      for (let k = 0; k < 6; k++) bytes[k] += data[k * count + v];
      for (let k = 0; k < 3; k++) {
        const m = (bytes[k * 2] + 256 * bytes[k * 2 + 1] - 5000) / 5000;
        lo[k] = Math.min(lo[k], m);
        hi[k] = Math.max(hi[k], m);
      }
    }
    if (hi[2] <= 0 || lo[2] > 0.72) continue;
    const [l, t] = lo,
      [r, b] = hi;
    if (
      hi[2] <= 0.024 &&
      ((l >= 3.884 && r <= 4.756 && t >= 5.0215 && b <= 5.1785) ||
        (l >= 3.5615 && r <= 3.7185 && t >= 5.211 && b <= 6.121))
    )
      continue;
    block(l, t, r, b, `patch ${j}`);
  }
}
loadMesh();
block(2.69, 6.25, 5, 8.1, '卫生间');
block(4.3, 8.1, 6.5, 10.4, '厨房');
let closest2 = reach ** 2;
function checkSpace(x, y) {
  assert(x > 0 && x < 8.1 && y > 0 && y < 10.4);
  for (const { l, t, r, b, id } of bins[Math.floor(y) * 10 + Math.floor(x)]) {
    const d2 = Math.max(l - x, 0, x - r) ** 2 + Math.max(t - y, 0, y - b) ** 2;
    if (d2 < radius ** 2) assert.fail(`${x},${y} too close to ${id}: ${Math.sqrt(d2)} m`);
    closest2 = Math.min(closest2, d2);
  }
}
assert.throws(() => checkSpace(5.6, 3), /patch/);
assert.throws(() => checkSpace(7.7, 3), /patch/);

// Identify stops by their public coordinates. No access to the route planner.
function station({ x, y }) {
  if (x < 5) return x < 3.64 ? 'small' : y < 5.1 ? 'main' : 'fork';
  if (x < 6) return 'west';
  if (y < 1.7) return 'balcony';
  if (y < 4) return 'lounge';
  if (y < 5.1) return 'sofa';
  if (y < 6) return 'junction';
  if (y < 8.1) return 'table';
  return y < 9 ? 'entry' : 'foyer';
}
function hold(w) {
  const before = { ...w.pose };
  assert.equal(w.stopped, true);
  assert.equal(before.speed, 0);
  assert.equal(before.z, 0);
  assert.equal(before.air, 0);
  w.step(100);
  assert.deepEqual(w.pose, before);
  w.resume();
  assert.equal(w.step(1e6), w.pose);
  assert.deepEqual(w.pose, before);
  assert.equal(w.stopped, true);
}
{
  const w = free(() => 0),
    p = w.pose;
  const start = { ...createCatWalk().pose };
  hold(w);
  assert.equal(w.depart('invalid'), false);
  assert.equal(w.depart('walk'), true);
  assert.equal(w.stopped, false);
  assert.equal(w.depart('zoom'), false);
  w.step(0.05);
  assert.notEqual(p.angle, start.angle);
  assert.deepEqual({ ...p, angle: start.angle }, start);
  w.step(1);
  assert(p.speed > 0);
  w.reset();
  assert.equal(w.pose, p);
  assert.deepEqual(p, start);
  hold(w);
  w.depart('walk');
  w.step(1e6);
  assert.equal(station(p), 'balcony');
  hold(w);
}

const caps = { walk: 1.02, trot: 2.02, zoom: 3.8 };
// Changing gait, frame size or idle duration must not leak time or roll a
// second destination. Compare identical draws on both sides of each stop.
{
  const a = free(rng(7)),
    b = free(rng(7));
  for (const gait of ['zoom', 'trot', 'walk', 'zoom', 'zoom', 'walk']) {
    a.depart(gait);
    b.depart(gait);
    a.step(0.75);
    for (let i = 0; i < 90; i++) b.step(dt);
    for (const key of Object.keys(a.pose)) {
      if (key === 'room') assert.equal(a.pose.room, b.pose.room);
      else assert(Math.abs(a.pose[key] - b.pose[key]) < 1e-8, key);
    }
    a.step(100);
    b.step(20);
    hold(b);
    assert.deepEqual(a.pose, b.pose);
  }
}
let frames = 0;
for (const gait of Object.keys(caps)) {
  const pairs = new Set();
  let peak = 0,
    hops = 0,
    reversals = 0,
    long = 0,
    trips = 0,
    sills = 0;
  for (let seed = 1; seed <= 96; seed++) {
    const draw = rng(Math.imul(seed, 0x9e3779b9));
    // Include near-corner gate samples as well as ordinary continuous draws.
    const edgeDraw = () => (draw() < 0.5 ? draw() : Math.floor(draw() * 2) * (1 - Number.EPSILON));
    const w = free(seed <= 72 ? draw : edgeDraw);
    const p = w.pose;
    let previous;
    for (let trip = 0; trip < 48; trip++) {
      const from = station(p),
        startY = p.y;
      checkSpace(p.x, p.y);
      assert.equal(w.depart(gait), true);
      assert.equal(w.stopped, false);
      let elapsed = 0;
      while (!w.stopped) {
        const { x, y, angle, speed, air, z } = p;
        assert.equal(w.step(dt), p);
        frames++;
        elapsed += dt;
        assert(elapsed < 20, 'trip never ended');
        checkSpace(p.x, p.y);
        const v = Math.hypot(p.x - x, p.y - y) / dt;
        const yaw = Math.abs(p.angle - angle) / dt;
        assert(v <= caps[gait] + 1e-8 && p.speed >= 0 && p.speed <= caps[gait]);
        assert(Math.abs(v - p.speed) < 0.027 && yaw < 7.4);
        assert(Math.abs(p.speed - speed) <= (gait === 'zoom' ? 6.01 : 3.01) * dt);
        assert(v * yaw < 2.65, 'turn too fast');
        if (v > 0.1)
          assert((p.x - x) * Math.cos(p.angle) + (p.y - y) * Math.sin(p.angle) > v * dt * 0.993);
        if (p.x < 4.85 || p.y < 1.55) assert(p.speed <= 0.96 && !p.air);
        if (Math.abs(p.y - 5.1) < 0.077 && p.x < 5) {
          assert(p.x > 3.924 + radius && p.x < 4.716 - radius && p.ground === 0.024);
          sills |= 1;
        }
        if (Math.abs(p.x - 3.64) < 0.077) {
          assert(p.y > 5.251 + radius && p.y < 6.081 - radius && p.ground === 0.024);
          sills |= 2;
        }
        assert(p.z >= p.ground && p.z <= 0.18 && Math.abs(z - p.z) < 1.95 * dt);
        if (p.air && !air) {
          assert.equal(w.depart('zoom'), false);
          hops++;
        }
        peak = Math.max(peak, p.speed);
      }
      hold(w);
      const to = station(p);
      assert.notEqual(to, from);
      pairs.add(`${from}->${to}`);
      if (to === previous) reversals++;
      if (Math.abs(p.y - startY) >= 2.8) long++;
      trips++;
      previous = from;
    }
  }
  assert.equal(pairs.size, 11 * 10, `${gait}: missing ordered station pairs`);
  assert.equal(sills, 3);
  assert(peak > caps[gait] - 0.03 && hops && reversals);
  if (gait === 'zoom') assert(long > trips * 0.55);
  console.log(
    `${gait}: ${pairs.size} ordered pairs, ${trips} trips, ${reversals} returns, ${hops} hops, peak ${peak.toFixed(3)} m/s`,
  );
}
console.log(
  `PASS ${frames} frames; nearest sampled mesh clearance beyond body: ${((Math.sqrt(closest2) - body) * 1000).toFixed(1)} mm`,
);
