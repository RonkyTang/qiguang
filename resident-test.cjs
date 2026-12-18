const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const read = (k) => fs.readFileSync(path.join(__dirname, k));
const { machine, Names, createResidentQueue, createResidentLife, createHumanNav } = new Function(
  ['engine.js', 'resident-queue.js', 'resident-life.js', 'human-nav.js'].map(read).join('\n') +
    '\nreturn {machine,Names,createResidentQueue,createResidentLife,createHumanNav}',
)();
const m = machine(),
  q = createResidentQueue(m, () => {}),
  run = (t) => m.submit(t, q),
  all = () => m.s.dev.slice(0, 10);
const visitor = machine();
visitor.role(1);
assert.equal(
  visitor.submit(
    '打开所有灯',
    createResidentQueue(visitor, () => {}),
  ).code,
  'denied',
);
const e = run('打开次卧灯');
assert.equal(e.code, 'queued');
assert.equal(m.s.dev[2], 0);
assert.equal(q.jobs.length, 1);
run('关闭次卧灯');
assert.equal(e.code, 'cancelled');
assert.equal(q.jobs.length, 0);
run('打开厨房筒灯');
assert.equal(q.jobs.length, 0);
run('关闭厨房筒灯');
run('关闭主卧灯');
assert.equal(q.jobs.length, 2);
run('打开所有灯');
assert.equal(q.jobs.length, 1);
assert.equal(q.jobs[0].action, 'spin');
q.flush();
assert(all().every(Boolean));
run('主卧顶灯调到16%');
assert.equal(m.s.dev[7], 16);
assert.equal(q.jobs.length, 0);
run('主卧顶灯调到0%');
assert.equal(m.s.dev[7], 16);
assert.equal(q.planned(7), 0);
q.flush();
assert.equal(m.s.dev[7], 0);
run('关闭卧室窗帘');
assert.equal(q.jobs.length, 2);
run('打开次卧窗帘');
assert.equal(q.jobs.length, 1);
q.flush();
assert.deepEqual(m.s.curtains, [false, true, false]);
run('关闭所有灯');
run('打开主卧窗帘');
assert.equal(q.jobs.length, 2);
assert.equal(run('关闭窗帘').code, 'ask');
assert.equal(run('取消').code, 'cancelled');
assert.equal(q.jobs.length, 2); // Cancelling a question does not cancel unrelated work.
run('取消');
assert.equal(q.jobs.length, 0);
assert.equal(m.s.curtains[1], true);
const v = run('打开主卧顶灯');
assert.equal(v.code, 'queued');
const orphan = q.jobs[0];
q.cancel('已切换');
assert.equal(q.apply(orphan), false);
assert.equal(m.s.dev[7], 0);
m.s.fault = true;
assert.equal(run('打开所有灯').code, 'failed');
assert.equal(q.jobs.length, 0);
const unit = machine(),
  registry = createResidentQueue(unit, () => {});
unit.submit('关闭所有灯');
unit.submit('打开客厅灯', registry);
unit.submit('打开主卧灯', registry);
for (const i of [2, 3, 4, 5, 8, 9]) unit.submit('打开' + Names[i], registry);
assert(registry.jobs.length > 1);
unit.submit('打开所有灯', registry);
assert.equal(registry.jobs.length, 1);
assert(registry.jobs[0].magic);
{
  const lab = machine(),
    queue = createResidentQueue(lab, () => {}),
    say = (text, magic) => lab.submit(text, queue, magic);
  const lights = [...lab.s.dev];
  assert.equal(say('把窗帘拉上').code, 'ask');
  assert.equal(queue.jobs.length, 0);
  const single = say('主卧窗帘');
  assert.equal(single.code, 'queued');
  assert.equal(queue.jobs[0].action, 'pullClose');
  assert.equal(queue.jobs[0].magic, false);
  assert.equal(say('关闭窗帘').code, 'ask');
  assert.equal(queue.jobs[0].event, single);
  const allCurtains = say('全部');
  assert.equal(single.code, 'cancelled');
  assert.equal(allCurtains.code, 'queued');
  assert.equal(queue.jobs.length, 1);
  assert.equal(queue.jobs[0].action, 'conductClose');
  assert(queue.jobs[0].magic && queue.jobs[0].curtains);
  assert.deepEqual(lab.s.curtains, [false, false, false]);
  queue.flush();
  assert.equal(allCurtains.code, 'done');
  assert.deepEqual(allCurtains.afterCurtains, [true, true, true]);
  say('关闭窗帘');
  assert.equal(say('全部').code, 'same');
  assert.equal(queue.jobs.length, 0);
  say('打开窗帘', false);
  assert.equal(say('全部', false).code, 'done');
  assert.equal(queue.jobs.length, 0);
  assert.deepEqual(lab.s.curtains, [false, false, false]);
  lab.role(1);
  say('关闭窗帘');
  assert.equal(say('全部').code, 'denied');
  assert.equal(queue.jobs.length, 0);
  assert.deepEqual(lab.s.curtains, [false, false, false]);
  assert.deepEqual(lab.s.dev, lights);
}
console.log(
  'Queue: supersession, authorization, independent devices, dimming, failure, and cancellation OK',
);
if (process.argv.includes('--queue')) process.exit(0);
(async () => {
  const src = read('orbit.js').toString();
  const unpack = new Function(
    src.slice(src.indexOf('async function unpack('), src.indexOf('const packed =')) +
      'return unpack',
  )();
  const nav = createHumanNav(await unpack(read('model.gz').toString('base64')));
  const kitten = {
    busy: false,
    ready: false,
    avoid() {},
    summon() {
      this.busy = this.ready = true;
    },
    cooperate(a) {
      assert(Number.isFinite(a.z));
    },
    release() {
      this.busy = this.ready = false;
    },
  };
  const sound = [],
    ui = {
      prefs: { auto: false, mode: 'actor', pace: 'normal', speed: 1 },
      update() {},
      sound(k) {
        sound.push(k);
      },
    };
  const tracks = [
    [6.558, 0.184, 0.157, 1.456, 0.408],
    [3.418, 1.244, 0.519, 1.414, 0.417],
    [0.966, 4.549, 0.614, 0.703, 0.194],
  ];
  const drapes = {
    tracks,
    targets: [false, false, false],
    amounts: [0, 0, 0],
    guide(i, f) {
      this.amounts[i] = f;
    },
  };
  const lab = machine(),
    queue = createResidentQueue(lab, () => {
      drapes.targets = lab.s.curtains.slice();
    });
  let seed = 73;
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const life = createResidentLife(nav, kitten, drapes, ui, () => queue, r),
    s = life.s;
  const command = (t) => {
    const e = lab.submit(t, queue);
    life.sync();
    return e;
  };
  let knocks = 0,
    doors = 0,
    frames = 0;
  const tick = (hour = 14) => {
    const prev = s.room,
      allowed = life.info.permission;
    const prevX = s.x,
      prevY = s.y;
    life.advance(1 / 45, 1, lab.s.dev, drapes.amounts, hour);
    frames++;
    assert(Number.isFinite(s.angle) && Number.isFinite(s.z));
    assert(Math.hypot(s.x - prevX, s.y - prevY) < 0.1);
    if (s.room === '次卧' && prev !== '次卧') {
      doors++;
      assert(allowed);
      assert.equal(sound.filter((k) => k === 'knock').length, doors * 2);
    }
    if (life.phase === 'knock') {
      assert.notEqual(s.room, '次卧');
      knocks++;
    }
  };
  function until(cond, seconds = 55) {
    let f = seconds * 45;
    while (f-- > 0 && !cond()) tick();
    assert(cond(), JSON.stringify(life.info));
  }
  for (const speed of [0.5, 1, 3]) {
    ui.prefs.speed = speed;
    for (const i of [2, 7, 6, 9, 8, 3, 4, 0, 1, 5]) {
      const initial = lab.s.dev[i];
      const e = command((initial ? '关闭' : '打开') + Names[i]);
      assert.equal(e.code, 'running');
      assert.equal(lab.s.dev[i], initial);
      until(() => lab.s.dev[i] !== initial);
      assert(s.action === 'press' && s.u >= 0.62);
      assert.equal(e.code, 'done');
      until(() => !life.busy);
    }
    for (const key of ['次卧', '主卧', '客厅']) {
      const i = ['客厅', '主卧', '次卧'].indexOf(key);
      const old = lab.s.curtains[i];
      const e = command((old ? '打开' : '关闭') + key + '窗帘');
      until(() => lab.s.curtains[i] !== old);
      assert(s.action.startsWith('pull') && s.u >= 0.27);
      until(() => !life.busy);
      assert.equal(e.code, 'done');
    }
  }
  assert(knocks > 0 && doors === 6);
  for (const [t, action, reply] of [
    ['关闭所有灯', 'spin'],
    ['打开所有灯', 'spin'],
    ['打开所有窗帘', 'conductOpen'],
    ['关闭所有窗帘', 'conductClose'],
    ['打开窗帘', 'conductOpen', '全部'],
    ['把窗帘拉上', 'conductClose', '全部窗帘'],
  ]) {
    if (reply) {
      assert.equal(command(t).code, 'ask');
      assert.equal(queue.jobs.length, 0);
      assert(!life.busy && !kitten.busy);
    }
    const e = command(reply ?? t);
    until(() => e.code === 'done');
    assert.equal(s.action, action);
    assert(s.u >= (action === 'spin' ? 0.73 : 0.55));
    until(() => !life.busy);
    assert(!kitten.busy);
  }
  ui.prefs.auto = true;
  for (const key of [
    'sleep',
    'sofa',
    'tv',
    'computer',
    'groom',
    'laundry',
    'clean',
    'eat',
    'drink',
    'play',
  ]) {
    assert(life.activity(key), key);
    until(() => s.action === key && s.weight > 0.995);
    assert.notEqual(s.room, '次卧');
    if (['sleep', 'sofa'].includes(key)) {
      const prev = lab.s.dev[6];
      command((prev ? '关闭' : '打开') + '客厅吊灯');
      until(() => lab.s.dev[6] !== prev);
      until(() => s.action === key && s.weight > 0.95);
    }
  }
  const counts = {};
  for (let i = 0; i < 45 * 2700; i++) {
    tick(Math.floor(i / 4500) % 24);
    if (life.phase === 'daily') counts[s.action] = (counts[s.action] || 0) + 1;
    assert.notEqual(s.room, '次卧');
  }
  assert(Object.keys(counts).length >= 8);
  console.log(
    'Actions: 30 light trips, 9 curtain trips, 6 finales, both wake/return sequences,',
    doors,
    'knock-and-answer visits and',
    frames,
    'simulated frames',
    counts,
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
