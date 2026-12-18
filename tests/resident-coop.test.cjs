// Exercise the same life, walk and render code as the resident, with no WebGL context.
const assert = require('node:assert/strict');
const read = (file) => require('node:fs').readFileSync(require('node:path').join(__dirname, file));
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
  const { createHumanNav, createResidentLife, createResidentQueue, machine } = new Function(
    ['human-nav.js', 'engine.js', 'resident-life.js', 'resident-queue.js'].map(read).join('\n') +
      ';return {createHumanNav,createResidentLife,createResidentQueue,machine}',
  )();
  const nav = createHumanNav(model),
    ui = {
      prefs: { auto: true, speed: 2, pace: 'normal', mode: 'actor' },
      update: noop,
      sound: noop,
    };
  const m = machine(),
    drapes = {
      amounts: [0, 0, 0],
      targets: [false, false, false],
      guide: noop,
      tracks: [
        [6.558, 0.184, 0.157, 1.456, 0.408],
        [3.418, 1.244, 0.519, 1.414, 0.417],
        [0.966, 4.549, 0.614, 0.703, 0.194],
      ],
    };
  const q = createResidentQueue(m, () => (drapes.targets = m.s.curtains.slice())),
    life = createResidentLife(nav, kitty, drapes, ui, () => q, random);
  const s = life.s;
  let frames = 0,
    closest = 10;
  const tick = () => {
    life.advance(0.03, 1, lamps, drapes.amounts, 14);
    kitty.advance(0.03, 1, lamps);
    frames++;
    if (!kitty.busy) closest = Math.min(closest, dist(s, kitty.position));
  };
  function run(done, k) {
    let n = 0;
    while (!done() && n++ < 1600) tick();
    if (!done())
      throw Error(
        JSON.stringify({
          k,
          frame: frames,
          life: life.info,
          cat: kitty.info,
          position: kitty.position,
        }),
      );
  }
  for (let i = 0; i < 12; i++) {
    ui.prefs.speed = [0.5, 1, 2, 3][i % 4];
    for (const k of [
      'tv',
      'sofa',
      'drink',
      'eat',
      'computer',
      'laundry',
      'sleep',
      'clean',
      'groom',
      'play',
    ]) {
      assert(life.activity(k), k);
      run(() => s.action === k && s.weight > 0.999, k);
      for (let j = 0; j < 72; j++) tick();
    }
    for (const text of ['关闭所有灯', '打开次卧灯', '关闭次卧窗帘', '打开所有灯', '打开所有窗帘']) {
      const e = m.submit(text, q);
      life.sync();
      run(() => !life.busy, text);
      assert.equal(e.code, 'done', text + ' ' + e.msg + JSON.stringify(kitty.position));
    }
  }
  console.log(
    'Joint resident and cat:',
    frames,
    'frames, 120 activities, 60 tasks; nearest walking distance',
    closest.toFixed(3),
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
