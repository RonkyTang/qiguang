const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = (f) => fs.readFileSync(require('node:path').join(__dirname, f));
const get = (file, begin, end, name) => {
  const src = read(file).toString(),
    a = src.indexOf(begin),
    b = end ? src.indexOf(end, a) : src.length;
  assert(a >= 0 && b > a);
  return new Function(src.slice(a, b) + '\nreturn ' + name)();
};
const unpack = get('orbit.js', 'async function unpack(', 'const packed =', 'unpack');
const field = get('cat.js', 'function catClearance(', 'function createCancan(', 'catClearance');
const chain = get('cat-render.js', 'function poseCatTail(', 'const catAtlas', 'poseCatTail');
const walk = get('cat-walk.js', 'function createCatWalk(', null, 'createCatWalk');
// Use a seeded stream in tests only; the shipped application uses Math.random.
const lifeFactory = get('cat-life.js', 'function createCatLife(', null, 'createCatLife');
const rng = (seed) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
(async () => {
  const clearance = field(await unpack(read('model.gz').toString('base64')));
  const names = ['walk', 'trot', 'zoom', 'roll', 'sleep', 'play'];
  const first = {},
    counts = {},
    transitions = new Set(),
    lengths = {},
    sides = new Set(),
    openings = new Set();
  let minZ = Infinity,
    minWall = Infinity,
    maxSpeed = 0,
    samples = 0;
  function recordRun(seed, day) {
    const random = rng(seed),
      mover = walk(random, { free: true }),
      life = lifeFactory(mover, clearance, random),
      { m } = life,
      p = mover.pose;
    const seq = [];
    let xy;
    for (let j = 0; j < 300 * 30; j++) {
      const before = m.kind;
      life.step(1 / 30, day, false, false);
      const k = m.kind;
      if (k !== before && k !== 'idle') {
        if (!seq.length) first[k] ??= { seed, day };
        else transitions.add(seq.at(-1) + '>' + k);
        seq.push(k);
        counts[k] = (counts[k] || 0) + 1;
        if (m.span) {
          xy = [p.x, p.y];
          (lengths[k] ??= new Set()).add(m.span.toFixed(1));
          if (k === 'roll') sides.add(m.side);
        }
      }
      assert(!['卫生间', '厨房'].includes(p.room));
      assert.equal(mover.stopped, !life.travelling);
      if (k === 'zoom') maxSpeed = Math.max(maxSpeed, p.speed);
      if (!m.span) continue;
      assert(p.x === xy[0] && p.y === xy[1] && p.ground === 0 && m.weight >= 0 && m.weight <= 1);
      if (j % 4) continue;
      const c = Math.cos(m.angle),
        s = Math.sin(m.angle);
      const gap = (x, y) => clearance(p.x + c * x - s * y, p.y + s * x + c * y);
      if (k === 'play' && m.weight > 0.01) assert(gap(m.ballX, m.ballY) > 0.055);
      const state = {
        clearance,
        p,
        mood: m,
        t: j / 30,
        heading: m.angle,
        curl: 0,
        run: 0,
        stride: 0,
      };
      chain(state, -0.004, 0, 0, (id, parent, x, y, z) => {
        minZ = Math.min(minZ, z);
        minWall = Math.min(minWall, gap(x, y));
        samples++;
      });
    }
    openings.add(seq.slice(0, 5).join(','));
  }
  for (let i = 1; i <= 64; i++) recordRun(Math.imul(i, 2654435761) >>> 0, i % 2);
  console.log({
    first,
    counts,
    openings: openings.size,
    transitions: transitions.size,
    minWall,
    minZ,
    samples,
    maxSpeed,
  });
  assert.equal(Object.keys(first).length, names.length);
  assert(openings.size >= 56);
  assert(transitions.size >= 32);
  for (const k of names) assert(counts[k] > 60);
  for (const k of ['zoom', 'roll', 'sleep', 'play'])
    assert([...transitions].filter((t) => t.startsWith(k + '>')).length >= 5);
  assert(transitions.has('zoom>zoom'));
  assert(maxSpeed > 3.5 && minWall > 0.07 && minZ > 0.061);
  assert.equal(sides.size, 2);
  for (const k of ['sleep', 'play', 'roll']) {
    assert(lengths[k].size > 30);
    for (const age of [0.12, 2.4]) {
      const random = rng(first[k].seed),
        mover = walk(random, { free: true }),
        life = lifeFactory(mover, clearance, random),
        { m } = life;
      for (let i = 0; i < 600 && m.kind === 'idle'; i++)
        life.step(1 / 30, first[k].day, false, false);
      assert.equal(m.kind, k);
      for (let i = 0; i < age * 100; i++) life.step(0.01, 1, true, false);
      assert.equal(m.kind, k);
      const weight = m.weight;
      life.wakeUp();
      for (let i = 0; i < 65; i++) {
        life.step(0.01, 1, true, true);
        assert(m.weight <= weight + 1e-8);
      }
      assert.equal(m.kind, 'idle');
      life.release();
      life.step(0.01, 1, true, true);
      life.step(0.01, 1, true, false);
      assert.equal(m.kind, 'idle');
      mover.reset();
      life.reset();
      assert.equal(m.span, 0);
      assert.equal(m.weight, 0);
      assert.equal(m.kind, 'idle');
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
