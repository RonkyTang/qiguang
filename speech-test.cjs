// node work/live/speech-test.cjs — no browser, network, microphone or real timers.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const load = new Function(
  'window', 'setTimeout', 'clearTimeout',
  readFileSync(join(__dirname, 'speech.js'), 'utf8') + '\nreturn createSpeechController;',
);

function clock() {
  let now = 0, id = 0;
  const tasks = new Map();
  return {
    schedule(fn, ms) {
      tasks.set(++id, { at: now + ms, fn });
      return id;
    },
    clear: (key) => tasks.delete(key),
    tick(ms) {
      const until = now + ms;
      for (;;) {
        const next = [...tasks].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > until) break;
        tasks.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = until;
    },
    tasks,
  };
}

const part = (transcript, isFinal = false) => Object.assign([{ transcript }], { isFinal });
const final = (text) => part(text, true);
function mock({ available, webkit, unsupported, hooks = {}, callbacks = {} } = {}) {
  const time = clock(), instances = [], probes = [], installs = [];
  const states = [], drafts = [], finals = [], errors = [];
  class Recognition {
    processLocally = false;
    starts = 0;
    stops = 0;
    aborts = 0;
    constructor() {
      hooks.construct?.(this);
      instances.push(this);
    }
    start() {
      this.starts++;
      this.localAtStart = this.processLocally;
      hooks.start?.(this);
    }
    stop() {
      this.stops++;
      hooks.stop?.(this);
    }
    abort() {
      this.aborts++;
      // Some implementations signal disconnection before abort() returns.
      this.onerror?.({ error: 'aborted' });
      this.onend?.();
      hooks.abort?.(this);
    }
    result(...results) {
      this.onresult({ results, resultIndex: results.length - 1 });
    }
  }
  if (available) Recognition.available = (options) => {
    probes.push(options);
    return available();
  };
  Recognition.install = (options) => installs.push(options);
  const api = {};
  if (!unsupported) {
    api.webkitSpeechRecognition = webkit ? Recognition : class UnexpectedPrefix {};
    if (!webkit) api.SpeechRecognition = Recognition;
  }
  const c = load(api, time.schedule, time.clear)({
    onState: (state) => states.push(state),
    onInterim: (text) => drafts.push(text),
    onFinal: (text) => finals.push(text),
    onError: (message) => errors.push(message),
    ...callbacks,
  });
  function begin() {
    c.toggle();
    const r = instances.at(-1);
    assert.equal(r.starts, 1, 'start must happen synchronously during toggle');
    assert.equal(c.state, 'starting');
    r.onstart();
    assert.equal(c.state, 'listening');
    return r;
  }
  function check(expectedFinals = [], error) {
    assert.equal(c.state, 'idle');
    assert.equal(time.tasks.size, 0, 'timer leaked');
    assert.deepEqual(installs, []);
    assert.deepEqual(finals, expectedFinals);
    assert.equal(errors.length, error ? 1 : 0);
    if (error) assert.match(errors[0], error);
  }
  return { c, ...time, begin, check, instances, probes, states, drafts, errors, finals };
}

test('不支持时保持空闲，给出中文提示', () => {
  const m = mock({ unsupported: true });
  assert.equal(m.c.supported, false);
  m.c.toggle();
  m.check([], /不支持/);
});

for (const webkit of [false, true]) {
  test(`${webkit ? 'webkit' : '标准'}接口：预探测到本机普通话后，单次识别并只提交一次`, async () => {
    const m = mock({ webkit, available: async () => 'available' });
    assert.equal(m.c.supported, true);
    assert.equal(m.c.state, 'idle');
    assert.deepEqual(m.probes, [{ langs: ['zh-CN'], processLocally: true }]);
    await Promise.resolve();
    assert.equal(m.instances.length, 0);
    const r = m.begin();
    assert.equal(r.localAtStart, true);
    assert.equal(r.lang, 'zh-CN');
    assert.equal(r.continuous, false);
    assert.equal(r.interimResults, true);
    assert.equal(r.maxAlternatives, 1);
    r.result(part('开'));
    r.result(part('打开灯'));
    r.result(final(' 打开客厅灯 '));
    r.result(final(' 打开客厅灯 '));
    assert.equal(m.c.state, 'processing');
    r.onend();
    r.onend();
    m.tick(60000);
    assert.deepEqual(m.drafts, ['开', '打开灯']);
    assert.deepEqual(m.states, ['starting', 'listening', 'processing', 'idle']);
    assert.equal(m.instances.length, 1);
    m.check(['打开客厅灯']);
  });
}

for (const status of ['unavailable', 'downloadable', 'downloading', 'reject', 'throw']) {
  test(`本机探测 ${status}：允许浏览器自行识别，不安装语言包`, async () => {
    const m = mock({ available() {
      if (status === 'throw') throw new Error('blocked');
      if (status === 'reject') return Promise.reject(new Error('blocked'));
      return Promise.resolve(status);
    } });
    await Promise.resolve();
    const r = m.begin();
    assert.equal(r.localAtStart, false);
    r.result(final('开灯'));
    r.onend();
    m.check(['开灯']);
  });
}

test('探测未完成时同步启动；取消后探测返回不重启，只影响下一次点击', async () => {
  let resolve;
  const m = mock({ available: () => new Promise((done) => { resolve = done; }) });
  m.c.toggle();
  const [old] = m.instances;
  assert.equal(old.localAtStart, false);
  m.c.abort();
  resolve('available');
  await Promise.resolve();
  assert.equal(m.instances.length, 1);
  assert.equal(old.processLocally, false);
  m.check();
  assert.equal(m.begin().localAtStart, true);
  m.c.abort();
  m.check();
});

test('本机语言包失效不偷偷重启；下次点击允许浏览器处理', async () => {
  const m = mock({ available: async () => 'available' });
  await Promise.resolve();
  const r = m.begin();
  r.onerror({ error: 'language-not-supported' });
  m.check([], /普通话/);
  assert.equal(m.instances.length, 1);
  assert.equal(m.begin().localAtStart, false);
  m.c.abort();
  m.check([], /普通话/);
});

test('快照中有多段 final 和未定尾句：不重复、不拼入草稿', () => {
  const m = mock(), r = m.begin();
  r.result(part('关掉卧室灯'));
  r.result(final('打开'), part('卧室灯'));
  r.result(final('打开'), final('客厅灯'), part('关闭全部灯'));
  r.onend();
  m.check(['打开客厅灯']);
});

for (const path of ['浏览器自行结束', '手动结束', '停止后丢失 end', '草稿卡住', '空白 final', '撤回草稿']) {
  test(`仅有临时稿：${path}时只提示重试，不提交`, () => {
    const m = mock(), r = m.begin();
    r.result(part('关闭所有灯'));
    if (path === '手动结束' || path === '停止后丢失 end') m.c.toggle();
    if (path === '空白 final') r.result(final('  '));
    if (path === '撤回草稿') r.result();
    if (path === '草稿卡住') {
      m.tick(5999);
      r.result(part('关闭所有灯')); // duplicates are not progress
      assert.equal(m.c.state, 'listening');
      m.tick(1);
    } else if (path === '停止后丢失 end') {
      m.tick(2999);
      r.result(part('打开主卧灯'));
      m.c.toggle();
      m.tick(1);
    } else r.onend();
    m.check([], /再说|重试/);
    r.result(final('关闭所有灯'));
    r.onend();
    m.check([], /再说|重试/);
  });
}

test('提前结束等待真正的 final；连点和迟到的 start 不会重复 stop 或重新监听', () => {
  const m = mock(), r = m.begin();
  r.result(part('开'));
  m.c.toggle();
  m.c.toggle();
  r.onstart();
  assert.equal(m.c.state, 'processing');
  assert.equal(r.stops, 1);
  assert.deepEqual(m.finals, []);
  r.result(final('打开窗帘'));
  r.onend();
  m.check(['打开窗帘']);
});

test('启动期间连点，停止只发一次；缺失 end 也能退出', () => {
  const m = mock();
  for (let i = 0; i < 8; i++) m.c.toggle();
  assert.equal(m.instances.length, 1);
  const [r] = m.instances;
  r.onstart();
  assert.equal(r.stops, 1);
  assert.equal(m.c.state, 'processing');
  m.tick(3000);
  assert.equal(r.aborts, 1);
  m.check([], /没有听到/);
});

test('已确认 final 但漏发 end：到期释放识别器，迟到回调不能二次提交', () => {
  const m = mock(), r = m.begin();
  r.result(final('打开次卧灯'));
  m.tick(2500);
  r.onspeechend();
  r.onaudioend();
  r.result(final('打开次卧灯'));
  m.tick(500);
  assert.equal(r.aborts, 1);
  m.check(['打开次卧灯']);
  r.onend();
  r.onerror({ error: 'network' });
  m.check(['打开次卧灯']);
});

for (const phase of ['starting', 'listening', 'processing']) {
  test(`${phase} 时取消：静默、可重复，已排队的回调不干扰新一轮`, () => {
    const m = mock();
    m.c.toggle();
    const [r] = m.instances;
    if (phase !== 'starting') r.onstart();
    if (phase === 'processing') r.result(final('不应提交'));
    const { onstart, onspeechstart, onresult, onerror, onspeechend, onend } = r;
    assert.equal(m.c.state, phase);
    m.c.abort();
    m.c.abort();
    assert.equal(r.aborts, 1);
    m.check();
    const next = m.begin();
    onstart();
    onspeechstart();
    onresult({ results: [part('旧稿')] });
    onresult({ results: [final('旧结果')] });
    onspeechend();
    onerror({ error: 'network' });
    onend();
    assert.equal(m.c.state, 'listening');
    assert.deepEqual(m.drafts, []);
    next.result(final('新结果'));
    next.onend();
    m.check(['新结果']);
  });
}

test('未触发 start 时有启动超时', () => {
  const m = mock();
  m.c.toggle();
  m.tick(15000);
  m.check([], /启动超时/);
});

test('无声音超时：空结果不会解除计时，可立即再次点击', () => {
  const m = mock(), r = m.begin();
  m.tick(7999);
  r.result(part('  '));
  m.tick(1);
  assert.equal(r.aborts, 1);
  m.check([], /没有听到/);
  const next = m.begin();
  next.result(final('开灯'));
  next.onend();
  m.check(['开灯'], /没有听到/);
});

test('检测到说话但无任何文字，仍会超时', () => {
  const m = mock(), r = m.begin();
  r.onspeechstart();
  m.tick(8000);
  m.check([], /再说|重试/);
});

test('持续变化的草稿也有单句总时限', () => {
  const m = mock(), r = m.begin();
  for (let i = 0; i < 6; i++) {
    r.result(part(`亮度${i}`));
    m.tick(5000);
  }
  assert.equal(r.stops, 1);
  m.tick(3000);
  m.check([], /再说|重试/);
});

test('speechend 和 audioend 不等于 end，仍可接收最终结果', () => {
  const m = mock(), r = m.begin();
  r.onspeechend();
  r.onaudioend();
  assert.equal(m.c.state, 'processing');
  r.result(final('打开主卧灯'));
  r.onend();
  m.check(['打开主卧灯']);
});

for (const [error, message] of [
  ['not-allowed', /麦克风权限/], ['service-not-allowed', /权限/], ['audio-capture', /麦克风/],
  ['network', /在线语音服务/], ['no-speech', /没有听到/], ['aborted', /中断/], ['unknown', /重试/],
]) {
  test(`识别错误 ${error} 只提示一次，后续 end 不提交`, () => {
    const m = mock(), r = m.begin();
    r.result(part('打开所有灯'));
    r.onerror({ error });
    r.onend();
    m.check([], message);
  });
}

test('没有匹配结果时提示重试', () => {
  const m = mock(), r = m.begin();
  r.onnomatch();
  r.onend();
  m.check([], /再说|重试/);
});

for (const [method, name, message] of [
  ['construct', 'SecurityError', /权限/], ['start', 'NotAllowedError', /权限/],
  ['start', 'InvalidStateError', /忙/], ['start', 'Error', /重试/], ['stop', 'Error', /再说|重试/],
]) {
  test(`${method} 抛出 ${name} 后恢复空闲`, () => {
    const m = mock({ hooks: { [method]() { throw new DOMException('internal error', name); } } });
    m.c.toggle();
    if (method === 'stop') m.c.toggle();
    m.check([], message);
  });
}

test('回调内立即取消：不能继续启动，也不能从 processing 提交', () => {
  for (const target of ['starting', 'processing']) {
    const m = mock({ callbacks: { onState(state) { if (state === target) m.c.abort(); } } });
    m.c.toggle();
    const [r] = m.instances;
    if (target === 'starting') assert.equal(r.starts, 0);
    else r.result(final('关闭所有灯'));
    m.check();
  }
});
