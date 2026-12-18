const assert = require('node:assert/strict');
const { readText } = require('./paths.cjs');
const { machine, defaults } = new Function(
  readText('engine.js') + '\nreturn {machine, defaults};',
)();
const state = (m) => m.s.curtains.map(Number).join('');
let count = 0;
for (const role of [0, 1])
  for (let mask = 0; mask < 8; mask++) {
    for (const [name, bits] of Object.entries({
      客厅: 1,
      客餐厅: 1,
      主卧: 2,
      次卧: 4,
      客卧: 4,
      卧室: 6,
      所有: 7,
      全部: 7,
      全屋: 7,
    })) {
      for (const verb of [
        '开',
        '打开',
        '拉开',
        '开启',
        '关',
        '关掉',
        '拉上',
        '合上',
        '关闭',
        '关上',
      ]) {
        for (const [request, reply] of [
          [`请${verb}${name}的窗帘。`],
          [`帮我把${name}窗帘${verb}`],
          [`${verb}窗帘`, name],
          [`把窗帘${verb}`, `${name}窗帘`],
        ]) {
          const m = machine();
          m.role(role);
          m.s.curtains = [1, 2, 4].map((b) => !!(b & mask));
          const start = [...m.s.curtains];
          const denied = role && bits !== 1,
            closed = !verb.includes('开');
          const end = start.map((v, i) => (!denied && bits & (1 << i) ? closed : v));
          const want = denied ? 'denied' : start.every((v, i) => v === end[i]) ? 'same' : 'done';
          const question = reply && m.submit(request);
          if (question) {
            assert.equal(question.code, 'ask', request);
            assert.equal(m.s.ask.device, 'curtain');
            assert.equal(m.s.ask.op, closed ? 'off' : 'on');
            assert.match(question.msg, /窗帘/);
            assert.deepEqual(question.beforeCurtains, start);
            assert.deepEqual(question.afterCurtains, start);
            assert.deepEqual(m.s.curtains, start);
            assert.deepEqual(m.s.dev, defaults);
          }
          const e = m.submit(reply ?? request);
          assert.equal(e.code, want, [request, reply].join(' → '));
          assert.equal(m.s.ask, null);
          if (question) {
            assert.equal(question.code, 'resolved');
            assert.match(question.steps[1][1], /窗帘/);
            assert.match(e.steps[0][1], /^补充目标：/);
          }
          assert.deepEqual(e.beforeCurtains, start);
          assert.deepEqual(e.afterCurtains, end);
          assert.deepEqual(m.s.curtains, end);
          assert.deepEqual(m.s.dev, defaults);
          count++;
        }
      }
    }
  }
for (const t of [
  '请把所有的窗帘都拉上',
  '关闭所有窗帘',
  '把窗帘全关',
  '全关窗帘',
  '全屋关窗帘',
  '窗帘都关上',
  '全屋窗帘全部关上',
]) {
  const m = machine();
  assert.equal(m.submit(t).code, 'done', t);
  assert.equal(state(m), '111');
  count++;
}
for (const t of [
  '不要关闭主卧窗帘',
  '如果天黑就关闭所有窗帘',
  '关闭客厅窗帘再打开灯',
  '打开窗帘？',
  '关闭那盏窗帘',
  '关闭厨房窗帘',
  '窗帘调到50%',
  '客厅窗帘调到35度',
  '打开主卧窗帘？',
  '主卧窗帘亮一点',
  '关上客厅窗帘灯',
  '开灯关窗帘',
  '关闭客厅灯再打开次卧窗帘',
]) {
  const m = machine();
  assert.equal(m.submit(t).code, 'invalid', t);
  assert.equal(state(m), '000');
  assert.deepEqual(m.s.dev, defaults);
  count++;
}
for (const t of [
  '查看主卧窗帘',
  '查询次卧窗帘状态',
  '查看窗帘状态',
  '客厅窗帘关闭了吗？',
  '主卧窗帘合上了吗？',
  '主卧窗帘拉开了吗？',
]) {
  const m = machine();
  assert.equal(m.submit(t).code, 'query', t);
  assert.equal(state(m), '000');
  count++;
}
// Only an unambiguous target can resume a question, and only on the next turn.
for (const [reply, code] of [
  ['取消', 'cancelled'],
  ['算了', 'cancelled'],
  ['查看窗帘状态', 'query'],
  ['主卧窗帘拉上了吗？', 'query'],
  ['查询次卧灯', 'query'],
  ['不要关主卧窗帘', 'invalid'],
  ['如果天黑就拉上窗帘', 'invalid'],
  ['主卧窗帘？', 'invalid'],
  ['请问主卧窗帘？', 'invalid'],
  ['请问主卧窗帘关闭？', 'invalid'],
  ['打开次卧灯再关主卧窗帘', 'invalid'],
  ['主卧和客厅', 'invalid'],
  ['厨房', 'invalid'],
  ['窗帘', 'invalid'],
  ['主卧灯', 'invalid'],
  ['关闭主卧', 'invalid'],
  ['客餐厅调到30%', 'invalid'],
  ['都关闭', 'invalid'],
  ['关闭它', 'invalid'],
  ['重置', 'invalid'],
]) {
  const m = machine();
  m.submit('打开主卧窗帘');
  m.s.fault = true;
  const question = m.submit('请把窗帘拉上吧');
  assert.equal(question.code, 'ask');
  assert.equal(m.s.last, null);
  assert.equal(m.submit(reply).code, code, reply);
  assert.equal(question.code, 'expired');
  assert.equal(m.s.ask, null);
  assert.equal(m.submit('主卧').code, 'invalid');
  assert.equal(state(m), '000');
  assert.deepEqual(m.s.dev, defaults);
  assert.equal(m.s.fault, true);
  count++;
}
{
  let m = machine();
  const q = m.submit('关闭窗帘');
  m.role(1);
  assert.equal(q.code, 'expired');
  assert.equal(m.submit('客厅').code, 'invalid');
  m.submit('关闭窗帘');
  m = machine(); // reset replaces the machine
  assert.equal(m.submit('全部').code, 'invalid');
  assert.equal(state(m), '000');
  assert.deepEqual(m.s.dev, defaults);
}
{
  const m = machine();
  m.s.fault = true;
  m.submit('关闭窗帘');
  assert.equal(m.submit('主卧').code, 'failed');
  assert.equal(m.s.fault, false);
  assert.equal(state(m), '000');
  assert.equal(m.submit('主卧').code, 'invalid');
  m.submit('关闭窗帘');
  assert.equal(m.submit('选主卧室的窗帘').code, 'done');
  assert.equal(state(m), '010');
  assert.equal(m.submit('打开它').code, 'done');
  assert.equal(state(m), '000');
}
{
  const m = machine();
  const first = m.submit('关闭窗帘');
  assert.equal(m.submit('打开主卧窗帘').code, 'same');
  assert.equal(first.code, 'expired');
  const second = m.submit('关闭窗帘');
  assert.equal(m.submit('打开次卧灯').code, 'done');
  assert.equal(second.code, 'expired');
  assert.ok(m.s.dev[2]);
  assert.equal(state(m), '000');
  assert.equal(m.submit('次卧').code, 'invalid');
  const third = m.submit('把灯调到30%');
  assert.equal(m.submit('主卧窗帘').code, 'invalid');
  assert.equal(third.code, 'expired');
  assert.equal(state(m), '000');
  const light = m.submit('打开灯');
  const curtain = m.submit('关闭窗帘');
  assert.equal(light.code, 'expired');
  assert.equal(m.submit('次卧').code, 'done');
  assert.equal(curtain.code, 'resolved');
  assert.equal(state(m), '001');
  const old = m.submit('打开窗帘');
  assert.equal(m.submit('把灯调到30%').code, 'ask');
  assert.equal(old.code, 'expired');
  assert.notEqual(m.s.ask.device, 'curtain');
  assert.equal(m.submit('次卧').code, 'done');
  assert.equal(m.s.dev[2], 30);
  assert.equal(state(m), '001');
  const pending = m.submit('开灯');
  assert.equal(m.submit('请帮我把主卧窗帘关上？').code, 'done');
  assert.equal(pending.code, 'expired');
  assert.equal(state(m), '011');
  const newQuestion = m.submit('关窗帘');
  assert.equal(m.submit('打开窗帘').code, 'ask');
  assert.equal(newQuestion.code, 'expired');
  assert.equal(m.submit('所有房间的窗帘').code, 'done');
  assert.equal(state(m), '000');
}
for (const op of ['role', 'cancel', 'replace', 'fail', 'denied']) {
  const m = machine();
  if (op === 'fail') m.s.fault = true;
  if (op === 'denied') m.role(1);
  const e = m.submit('关闭主卧窗帘');
  if (op === 'role') m.role(1);
  if (op === 'cancel') m.submit('取消');
  if (op === 'replace') m.submit('打开次卧顶灯');
  assert.equal(e.code, op === 'fail' ? 'failed' : op === 'denied' ? 'denied' : 'done');
  assert.equal(state(m), e.code === 'done' ? '010' : '000');
  assert.deepEqual(e.after, defaults);
  count++;
}
const m = machine();
m.submit('关闭主卧窗帘');
assert.equal(state(m), '010');
m.submit('打开它');
assert.equal(state(m), '000');
m.submit('拉上卧室窗帘');
m.submit('关闭所有灯');
assert.equal(state(m), '011');
m.submit('打开所有窗帘');
assert.equal(state(m), '000');
assert.ok(m.s.dev.every((n) => n === 0));
console.log('PASS', count, 'curtain cases + context, references and isolation');
