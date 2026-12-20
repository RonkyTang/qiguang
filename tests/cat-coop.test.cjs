// Exercise the same life, walk and render code as the resident, with no WebGL context.
const assert = require('node:assert/strict');
const { readBuffer: read } = require('./paths.cjs');
const orbit = read('orbit.js').toString();
const unpack = new Function(
  orbit.slice(orbit.indexOf('async function unpack('), orbit.indexOf('const packed =')) +
    'return unpack',
)();
let seed = 73;
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
const noop = () => {};
const el = () => ({
  addEventListener: noop,
  setAttribute: noop,
  appendChild: noop,
  contains: () => false,
  classList: { add: noop, remove: noop, toggle: noop },
  querySelectorAll: () => [],
});
let meshes = 0,
  bones,
  soles;
const env = {
  Math: Object.assign(Object.create(Math), { random }),
  $: el,
  $$: () => [],
  reduced: true,
  Image: class {},
  document: { body: el(), addEventListener: noop, createElement: el },
  createCatAudio: () => ({ play: noop, stop: noop }),
  cancanMesh: () => {
    meshes++;
    return {};
  },
};
const gl = new Proxy(
  {
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getUniformLocation: (_, k) => k,
    uniformMatrix4fv: (_, f, m) => {
      bones = m;
    },
    uniform3fv: (k, v) => {
      if (k === 'soles') soles = v;
    },
  },
  { get: (obj, k) => obj[k] ?? noop },
);
const runtime = new Function(
  ...Object.keys(env),
  ['cat-walk.js', 'cat-life.js', 'cat-render.js', 'cat.js'].map(read).join('\n') +
    '\nreturn {createCancan, createCatWalk, catClearance}',
)(...Object.values(env));
const home = { x: 6.8, y: 2.95 },
  target = { x: 6.8, y: 3.42, z: 0, angle: -Math.PI / 2 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a, b) => assert(Math.abs(a - b) < 1e-5, `${a} != ${b}`);
const dt = 1 / 60,
  lamps = Array(10).fill(80);

(async () => {
  const model = await unpack(read('model.gz').toString('base64'));
  const clearance = runtime.catClearance(model);
  const kitty = runtime.createCancan(gl, model, noop, noop);
  const tick = () => kitty.advance(dt, 1, lamps);
  function until(done, max = 900) {
    while (!done() && max-- > 0) {
      const prev = kitty.position;
      tick();
      const p = kitty.position;
      assert(dist(p, prev) <= 3.81 * dt && Number.isFinite(p.angle + p.z));
      assert(p.z > 0.03 || clearance(p.x, p.y) >= 0.234);
    }
    assert(done(), JSON.stringify(kitty.info));
  }
  function call() {
    const before = kitty.position;
    assert(kitty.summon(target.x, target.y, target.angle));
    assert(kitty.busy && !kitty.focus);
    assert.deepEqual(kitty.position, before);
  }
  function meet() {
    call();
    until(() => kitty.ready);
    near(dist(kitty.position, target), 0);
    near(kitty.position.angle, target.angle);
    assert(kitty.summon(target.x, target.y, target.angle + Math.PI * 2) && kitty.ready);
  }
  kitty.visit();
  assert(kitty.focus);
  assert(!kitty.summon(4.4, 6.8, 0) && !kitty.summon(5.2, 9.2, 0));
  for (let i = 0; i < 90; i++) {
    meet();
    kitty.release(); // No advance between release and the next summon.
    assert(!kitty.busy && !kitty.ready);
  }
  until(() => kitty.info.speed > 0.3 && dist(kitty.position, target) > 0.65);
  call();
  until(() => kitty.info.speed > 0.3 && !kitty.ready);
  const cancelled = kitty.position;
  kitty.release();
  assert.deepEqual(kitty.position, cancelled);
  meet();
  const frame = {
    origin: [6.8, 3, 0],
    right: [0.4, 0, 0],
    up: [0, 0, 0.5],
    eye: [0, 1, 0],
    shift: [0, 0],
    w: 800,
    h: 600,
  };
  function contact(pose) {
    assert(kitty.cooperate(pose));
    tick();
    kitty.pose(frame);
    kitty.draw(frame, 1, {});
    assert(kitty.ready && kitty.busy && bones.every(Number.isFinite));
    near(kitty.position.angle, pose.angle);
    near(bones[0], Math.cos(pose.angle));
    near(bones[1], Math.sin(pose.angle));
    near(bones[12], pose.x);
    near(bones[13], pose.y);
    near(bones[14], 0.0024);
    near(kitty.info.point.y, 300 - 150 * bones[46]);
  }
  contact({ ...target, paw: 1 });
  assert(Math.hypot(soles[3] - 6.8, soles[4] - 3.25, soles[5] - 0.32) < 0.02);
  for (let i = 0; i <= 420; i++) {
    const lift = Math.min(1, i / 60),
      a = Math.PI / 2 + (Math.max(0, i - 60) * Math.PI) / 180;
    const r = 0.47 - 0.146 * lift;
    contact({
      x: home.x + r * Math.cos(a),
      y: home.y + r * Math.sin(a),
      z: 0.88 * lift,
      angle: a + Math.PI - (lift * Math.PI) / 2,
    });
  }
  assert.equal(meshes, 1);
  assert(bones[25 * 16 + 13] > bones[11 * 16 + 13]); // Tail bends away from the holder.
  const held = kitty.position;
  kitty.release();
  assert.deepEqual(kitty.position, held);
  tick();
  assert(kitty.position.z > 0.85 && kitty.position.z < held.z);
  until(() => kitty.position.z === 0);
  meet();
  kitty.release();
  kitty.avoid(home.x, home.y);
  tick();
  assert(kitty.info.yielding && dist(kitty.position, home) > 0.47);
  meet(); // Interrupt the sidestep, not the abandoned destination.
  kitty.release();
  kitty.visit();
  assert(kitty.focus);
  kitty.leave();

  const rooms = new Set();
  for (let i = 0; i < 620; i++) {
    const w = runtime.createCatWalk(random, { free: true, clearance });
    w.depart('trot');
    w.step(20);
    w.depart('zoom');
    w.step(random() * 3.7);
    while (w.pose.air) w.step(dt);
    const start = { ...w.pose };
    rooms.add(start.room);
    assert(w.approach(target, home), JSON.stringify(start));
    for (let j = 0; !w.stopped && j < 600; j++) {
      const prev = { ...w.pose },
        p = w.step(dt);
      assert(dist(p, prev) < 0.035 && clearance(p.x, p.y) > 0.249);
      if (dist(start, home) > 0.43) assert(dist(p, home) > 0.409);
    }
    assert(w.stopped);
    near(dist(w.pose, target), 0);
  }
  assert.equal(rooms.size, 7);
  // At the QA bed corner a 16 cm move with .285 m clearance won't fit.
  // Yield even when the human is already stationary, then route back out.
  const h = { x: 4.278145, y: 4.501629 };
  for (const [x, y] of [
    [3.88, 4.68],
    [3.86, 4.5],
    [3.88, 4.35],
    [3.81, 4.67],
  ]) {
    const w = runtime.createCatWalk(random, { free: true, clearance });
    Object.assign(w.pose, { x, y });
    assert(w.avoid(h, dt, true));
    for (let i = 0; i < 60; i++) {
      w.avoid(h, dt, true);
      assert(clearance(w.pose.x, w.pose.y) >= 0.234);
    }
    assert(dist(h, w.pose) > 0.5 && dist(w.pose, { x, y }) > 0.02);
    assert(w.approach(target, home));
    w.step(20);
    near(dist(w.pose, target), 0);
  }
  // Regression 1: Cat in balcony while resident stands in living room calling cat (no deadlock).
  for (const hx of [6.74, 6.8, 6.86]) {
    const w = runtime.createCatWalk(random, { free: true, clearance, perches: true });
    Object.assign(w.pose, { x: 6.76, y: 1.32, room: '阳台' });
    const residentAt = { x: hx, y: 2.95 };
    const callTarget = { x: hx, y: 3.42 };
    assert(w.approach(callTarget, residentAt), `balcony blocked at resident x=${hx}`);
    w.step(20);
    assert(w.stopped);
    near(dist(w.pose, callTarget), 0);
  }
  // Regression 2: Cat can jump onto sofa, TV cabinet, master bed, guest bed, NEVER dining table.
  {
    const w = runtime.createCatWalk(random, { free: true, clearance, perches: true });
    const ids = w.perches.map((p) => p.id).sort();
    assert.deepEqual(ids, ['guestBed', 'masterBed', 'sofa', 'tv']);
    for (const p of w.perches) {
      assert(!(p.x > 5.0 && p.y > 6.0 && p.y < 8.2), `perch must not be on dining table: ${p.id}`);
      assert(w.hopToPerch(p.id));
      w.step(20);
      assert(w.stopped && w.pose.perch === p.label && Math.abs(w.pose.z - p.z) < 1e-4);
    }
    // Hops down cleanly when summoned to living room floor.
    assert(w.approach(target, home));
    w.step(20);
    assert(w.stopped && w.pose.perch === '' && w.pose.z === 0);
    near(dist(w.pose, target), 0);
  }
  console.log(
    'PASS: 90 repeat meetings, 620 interrupted routes in 7 areas, contact, cancellation, bedside yield, balcony pass, furniture perches',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
