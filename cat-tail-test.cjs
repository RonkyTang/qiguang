// node cat-tail-test.cjs — sweep whole rotations in narrow places as well as
// random runs. Uses the same compressed mesh, joint positions and field as WebGL.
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
(async () => {
  const model = await unpack(read('model.gz').toString('base64')),
    clearance = field(model);
  for (const [x, y] of [
    [4.4, 6.5],
    [5.12, 8.9],
    [6.51, 0.2],
    [3.4, 1.24],
    [1.1, 4.59],
    [5.6, 3],
    [7.7, 3],
  ])
    assert.equal(clearance(x, y), 0, `missing solid at ${x}, ${y}`);
  let frames = 0,
    joints = 0,
    minWall = 10,
    minZ = 10,
    closest,
    prev;
  let seed = 37128837;
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const s = { clearance };
  function record(id, root, x, y, z) {
    const c = Math.cos(s.heading),
      d = Math.sin(s.heading);
    const X = s.p.x + c * x - d * y,
      Y = s.p.y + d * x + c * y;
    const gap = clearance(X, Y);
    if (gap < minWall) {
      minWall = gap;
      closest = { X, Y, id, x: s.p.x, y: s.p.y, angle: s.heading };
    }
    minZ = Math.min(minZ, z);
    if (id > 11) assert(Math.abs(Math.hypot(x - prev.x, y - prev.y, z - prev.z) - 0.037) < 1e-7);
    prev = { x, y, z };
    joints++;
  }
  function check(p, t, heading, curl, hop = 0) {
    Object.assign(s, { p, t, heading, curl, stride: 19.72 * t, run: Math.min(p.speed, 1) });
    chain(s, p.z - p.ground + 0.145 * hop - 0.018, hop ? 1 : 0, hop, record);
    frames++;
  }
  for (let k = 0; k < 32; k++) {
    const mover = walk(rnd);
    for (let j = 0; j < 90 * 45; j++) {
      const p = mover.step(1 / 45),
        t = j / 45;
      // Deliberately test with no anticipatory curl as well as fully raised.
      check(p, t, p.angle, k % 2);
      if (j % 70 === 0)
        for (let i = 0; i < 36; i++)
          check(p, t + i * 0.18, (i * Math.PI) / 18, rnd(), i % 3 === 0 ? rnd() : 0);
    }
  }
  console.log({ frames, joints, minWall, minZ, closest });
  assert(minWall > 0.07 && minZ > 0.085, 'Plume envelope too close to a wall or the ground');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
