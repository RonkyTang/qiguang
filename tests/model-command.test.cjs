const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readText } = require('./paths.cjs');
const proxy = require('../server/model-proxy.cjs');
const { createConfigDb } = require('../server/config-db.cjs');

(async () => {
  const api = new Function(readText('model-command.js') + '\nreturn createModelCommand();')();

  // 1. DeepSeek & OpenAI endpoint normalization
  assert.equal(proxy.endpointFor('https://api.deepseek.com').href, 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(proxy.endpointFor('https://api.deepseek.com/v1/').href, 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(proxy.endpointFor('https://api.deepseek.com/v1/chat/completions').href, 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(api.endpointFor('https://api.deepseek.com').href, 'https://api.deepseek.com/v1/chat/completions');
  assert.throws(() => proxy.endpointFor('ftp://example.com'), /HTTP 或 HTTPS/);
  assert.throws(() => proxy.endpointFor('https://user:pass@api.deepseek.com'), /账号、密码/);

  // 2. DeepSeek thinking-disabled payload vs OpenAI reasoning_effort payload
  assert.equal(proxy.isDeepSeek('https://api.deepseek.com', 'deepseek-chat'), true);
  assert.equal(proxy.isDeepSeek('https://api.deepseek.com', 'deepseek-flash'), true);
  assert.equal(proxy.isDeepSeek('https://proxy.example.com/v1', 'deepseek-v4-pro'), true);
  assert.equal(proxy.isDeepSeek('https://api.openai.com/v1', 'gpt-4.1-mini'), false);

  const dsBody = proxy.buildChatPayload({
    baseURL: 'https://api.deepseek.com',
    model: 'deepseek-flash',
    messages: [{ role: 'user', content: '打开客厅吊灯' }],
  });
  assert.deepEqual(dsBody.thinking, { type: 'disabled' });
  assert.equal('reasoning_effort' in dsBody, false);

  const oaiBody = proxy.buildChatPayload({
    baseURL: 'https://api.openai.com/v1',
    model: 'gpt-4.1-mini',
    messages: [{ role: 'user', content: '打开客厅吊灯' }],
  });
  assert.equal(oaiBody.reasoning_effort, 'none');
  assert.equal('thinking' in oaiBody, false);

  // Client-side payload builder matches server-side proxy
  assert.deepEqual(api.buildChatPayload({ baseURL: 'https://api.deepseek.com', model: 'deepseek-chat', messages: [] }), {
    model: 'deepseek-chat',
    messages: [],
    temperature: 0,
    stream: false,
    thinking: { type: 'disabled' },
  });

  // 3. Proxy requestChat sends thinking.type=disabled for DeepSeek and retries cleanly on HTTP 400 unsupported param
  const seen = [];
  const reply1 = await proxy.requestChat({
    config: { baseURL: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: 'sk-test' },
    messages: [{ role: 'user', content: 'OK' }],
    fetcher: async (url, init) => {
      seen.push({ url: url.href, auth: init.headers.Authorization, body: JSON.parse(init.body) });
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'OK' } }] }) };
    },
  });
  assert.equal(reply1, 'OK');
  assert.equal(seen[0].url, 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(seen[0].auth, 'Bearer sk-test');
  assert.deepEqual(seen[0].body.thinking, { type: 'disabled' });
  assert.equal('reasoning_effort' in seen[0].body, false);

  let retryCount = 0;
  const reply2 = await proxy.requestChat({
    config: { baseURL: 'https://api.openai.com/v1', model: 'legacy-model', apiKey: '' },
    messages: [{ role: 'user', content: 'OK' }],
    fetcher: async (_url, init) => {
      retryCount++;
      const parsed = JSON.parse(init.body);
      if (retryCount === 1) {
        assert.equal(parsed.reasoning_effort, 'none');
        return { ok: false, status: 400, text: async () => 'Unrecognized request argument: reasoning_effort' };
      }
      assert.equal('reasoning_effort' in parsed, false);
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'OK' } }] }) };
    },
  });
  assert.equal(reply2, 'OK');
  assert.equal(retryCount, 2);

  // 3b. SSE streaming proxy forwards deltas and disables DeepSeek thinking
  const deltas = [];
  const streamed = await proxy.requestChatStream({
    config: { baseURL: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: 'sk-test' },
    messages: [{ role: 'user', content: '打开灯' }],
    onDelta: (d) => deltas.push(d),
    fetcher: async (_url, init) => {
      const parsed = JSON.parse(init.body);
      assert.equal(parsed.stream, true);
      assert.deepEqual(parsed.thinking, { type: 'disabled' });
      const sse = [
        'data: {"choices":[{"delta":{"content":"{\\"reply\\":\\"好的，"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"灯已打开。\\",\\"actions\\":[]}"}}]}\n\n',
        'data: [DONE]\n\n',
      ];
      return {
        ok: true,
        headers: new Headers({ 'content-type': 'text/event-stream' }),
        body: (async function* () {
          for (const part of sse) yield Buffer.from(part, 'utf8');
        })(),
      };
    },
  });
  assert.deepEqual(deltas, ['{"reply":"好的，', '灯已打开。","actions":[]}']);
  assert.equal(streamed, '{"reply":"好的，灯已打开。","actions":[]}');

  // 4. Action JSON parsing, markdown fence stripping, device name alignment, and strict validation
  const valid = api.parseResponse('```json\n{"actions":[{"kind":"set","targets":["客厅吊灯"],"op":"on"}],"reply":"好的"}\n```');
  assert.equal(valid.actions[0].targets[0], '客厅主灯');

  const fanAction = api.parseResponse('{"reply":"好的，次卧主灯风扇开到2档。","actions":[{"kind":"set","targets":["次卧主灯"],"op":"fan","amount":2}]}');
  assert.deepEqual(fanAction.actions[0], { kind: 'set', targets: ['次卧主灯'], op: 'fan', amount: 2 });

  const cctAction = api.parseResponse('{"reply":"客厅主灯已调暖。","actions":[{"kind":"set","targets":["客厅主灯"],"op":"cct","amount":"warm"}]}');
  assert.deepEqual(cctAction.actions[0], { kind: 'set', targets: ['客厅主灯'], op: 'cct', amount: 3000 });

  const guestAcAction = api.parseResponse('{"reply":"次卧空调设为25度。","actions":[{"kind":"set","targets":["次卧空调"],"op":"level","amount":25}]}');
  assert.equal(guestAcAction.actions[0].targets[0], '次卧空调');

  const tvAmbilight = api.parseResponse('{"reply":"已开启电视光追灯带。","actions":[{"kind":"set","targets":["电视光追灯带"],"op":"on"}]}');
  assert.equal(tvAmbilight.actions[0].targets[0], '电视光追灯带');

  assert.throws(() => api.parseResponse('{"actions":[{"kind":"set","targets":["次卧主灯"],"op":"fan","amount":4}],"reply":""}'), /0 到 3/);
  assert.throws(() => api.parseResponse('{"actions":[{"kind":"set","targets":["厨房筒灯"],"op":"cct","amount":3500}],"reply":""}'), /色温/);
  assert.throws(() => api.parseResponse('{"actions":[{"kind":"set","targets":["次卧空调"],"op":"level","amount":35}],"reply":""}'), /16 到 30/);

  const coveExact = api.parseResponse('{"actions":[{"kind":"set","targets":["客餐厅灯带"],"op":"level","amount":40}],"reply":"好的"}');
  assert.equal(coveExact.actions[0].targets[0], '客餐厅灯带');

  const coveAlias = api.parseResponse('{"actions":[{"kind":"set","targets":["客厅灯带"],"op":"off"}],"reply":"好的"}');
  assert.equal(coveAlias.actions[0].targets[0], '客餐厅灯带');

  // 4b. Resident & expanded pet control actions
  const standRes = api.parseResponse('{"reply":"好的，这就让你下床。","actions":[{"kind":"resident","op":"stand"}]}');
  assert.equal(standRes.actions[0].kind, 'resident');
  assert.equal(standRes.actions[0].op, 'stand');

  const sleepGuest = api.parseResponse('{"reply":"好的，让小美去次卧休息。","actions":[{"kind":"resident","target":"小美","op":"sleep","room":"次卧"}]}');
  assert.equal(sleepGuest.actions[0].target, '小美');
  assert.equal(sleepGuest.actions[0].room, '次卧');

  const petPerch = api.parseResponse('{"reply":"让灿灿跳上沙发啦。","actions":[{"kind":"cat","target":"灿灿","op":"perch","place":"沙发"}]}');
  assert.equal(petPerch.actions[0].op, 'perch');
  assert.equal(petPerch.actions[0].place, 'sofa');

  const petDown = api.parseResponse('{"reply":"让灿灿跳下来了。","actions":[{"kind":"cat","target":"灿灿","op":"down"}]}');
  assert.equal(petDown.actions[0].op, 'down');

  const petGoto = api.parseResponse('{"reply":"让旺财去阳台玩。","actions":[{"kind":"cat","target":"旺财","op":"goto","room":"阳台"}]}');
  assert.equal(petGoto.actions[0].op, 'goto');
  assert.equal(petGoto.actions[0].room, '阳台');

  // 4c. Festival preview / reset / off actions with multilingual alias normalization
  const festSpring = api.parseResponse('{"reply":"好呀，已经为你换上春节氛围！","actions":[{"kind":"festival","op":"preview","theme":"springFestival","label":"春节"}]}');
  assert.deepEqual(festSpring.actions[0], { kind: 'festival', op: 'preview', theme: 'springFestival', label: '春节' });

  const festZhAlias = api.parseResponse('{"reply":"好的，看看元宵节氛围。","actions":[{"kind":"festival","op":"preview","theme":"元宵节","label":"元宵节"}]}');
  assert.equal(festZhAlias.actions[0].theme, 'springFestival');
  assert.equal(festZhAlias.actions[0].label, '元宵节');

  const festEnAlias = api.parseResponse('{"reply":"Here is the Christmas atmosphere!","actions":[{"kind":"festival","op":"show","theme":"Christmas","label":"Christmas"}]}');
  assert.equal(festEnAlias.actions[0].op, 'preview');
  assert.equal(festEnAlias.actions[0].theme, 'christmas');

  const festJaAlias = api.parseResponse('{"reply":"ハロウィンの雰囲気にしました！","actions":[{"kind":"festival","op":"preview","theme":"ハロウィン"}]}');
  assert.equal(festJaAlias.actions[0].theme, 'halloween');

  const festReset = api.parseResponse('{"reply":"好的，已恢复正常节日感应。","actions":[{"kind":"festival","op":"reset"}]}');
  assert.deepEqual(festReset.actions[0], { kind: 'festival', op: 'reset', theme: 'auto', label: '' });

  const festCancelOp = api.parseResponse('{"reply":"已取消预览。","actions":[{"kind":"festival","op":"cancel"}]}');
  assert.deepEqual(festCancelOp.actions[0], { kind: 'festival', op: 'reset', theme: 'auto', label: '' });

  const festAuto = api.parseResponse('{"reply":"恢复默认。","actions":[{"kind":"festival","op":"preview","theme":"auto"}]}');
  assert.equal(festAuto.actions[0].op, 'reset');

  const festOff = api.parseResponse('{"reply":"已关闭节日装饰。","actions":[{"kind":"festival","op":"off"}]}');
  assert.equal(festOff.actions[0].op, 'off');

  assert.throws(() => api.parseResponse('{"reply":"","actions":[{"kind":"festival","op":"preview","theme":"unknown_xyz"}]}'), /节日主题/);
  assert.throws(() => api.parseResponse('{"reply":"","actions":[{"kind":"festival","op":"explode","theme":"christmas"}]}'), /节日操作/);

  const noActions = api.parseResponse('{"reply":"我的英文名字叫 Miya。"}');
  assert.deepEqual(noActions, { reply: '我的英文名字叫 Miya。', actions: [] });

  const noReply = api.parseResponse('{"actions":[{"kind":"set","targets":["客厅吊灯"],"op":"on"}]}');
  assert.deepEqual(noReply, { reply: '', actions: [{ kind: 'set', targets: ['客厅主灯'], op: 'on' }] });

  const singleActionObj = api.parseResponse('{"reply":"好的","actions":{"kind":"set","targets":["客厅主灯"],"op":"on"}}');
  assert.deepEqual(singleActionObj, { reply: '好的', actions: [{ kind: 'set', targets: ['客厅主灯'], op: 'on' }] });

  const embeddedJson = api.parseResponse('好的：\n{"reply":"灿灿现在在客厅打盹。","actions":[]}');
  assert.deepEqual(embeddedJson, { reply: '灿灿现在在客厅打盹。', actions: [] });

  const catPlay = api.parseResponse('{"reply":"好呀，我这就去逗逗灿灿！","actions":[{"kind":"cat","op":"play"}]}');
  assert.deepEqual(catPlay.actions, [{ kind: 'cat', op: 'play' }]);
  assert.throws(() => api.parseResponse('{"reply":"","actions":[{"kind":"cat","op":"fly"}]}'), /互动动作/);

  // 4d. QQ Music AI actions
  const musicPlay = api.parseResponse('{"reply":"好的，这就为你播放周杰伦的晴天。","actions":[{"kind":"music","op":"play","query":"周杰伦 晴天","song":"晴天","artist":"周杰伦"}]}');
  assert.deepEqual(musicPlay.actions[0], { kind: 'music', op: 'play', query: '周杰伦 晴天', song: '晴天', artist: '周杰伦' });

  const musicRec = api.parseResponse('{"reply":"好的，为你播放每日推荐。","actions":[{"kind":"music","op":"recommend","recommend":"每日30首"}]}');
  assert.equal(musicRec.actions[0].recommend, 'daily');

  const musicNext = api.parseResponse('{"reply":"已切换下一首。","actions":[{"kind":"music","op":"skip"}]}');
  assert.equal(musicNext.actions[0].op, 'next');

  const musicVol = api.parseResponse('{"reply":"已调到60%。","actions":[{"kind":"music","op":"volume","amount":60}]}');
  assert.equal(musicVol.actions[0].amount, 60);

  const musicVolDown = api.parseResponse('{"reply":"声音小一点。","actions":[{"kind":"music","op":"volume","direction":"down"}]}');
  assert.equal(musicVolDown.actions[0].direction, 'down');

  const musicLoop = api.parseResponse('{"reply":"单曲循环。","actions":[{"kind":"music","op":"loop","mode":"单曲循环"}]}');
  assert.deepEqual(musicLoop.actions[0], { kind: 'music', op: 'mode', mode: 'one' });

  assert.throws(() => api.parseResponse('{"reply":"","actions":[{"kind":"music","op":"play"}]}'), /歌名或歌手/);
  assert.throws(() => api.parseResponse('{"reply":"","actions":[{"kind":"music","op":"volume","amount":180}]}'), /0 到 100/);
  assert.throws(() => api.parseResponse('{"reply":"","actions":[{"kind":"music","op":"hack"}]}'), /音乐操作/);

  assert.throws(() => api.parseResponse('not json'), /格式不正确/);
  assert.throws(() => api.parseResponse('{"actions":[{"kind":"set","targets":["不存在的设备"],"op":"on"}],"reply":""}'), /未知设备/);
  assert.throws(() => api.parseResponse('{"actions":[{"kind":"set","targets":["客厅窗帘"],"op":"level","amount":50}],"reply":""}'), /窗帘/);
  assert.throws(() => api.parseResponse('{"actions":[{"kind":"set","targets":["客厅音响"],"op":"level","amount":50}],"reply":""}'), /音响/);
  assert.throws(() => api.parseResponse('{"actions":[{"kind":"set","targets":["客厅吊灯","客厅窗帘"],"op":"on"}],"reply":""}'), /混用/);
  assert.throws(() => api.parseResponse('{"actions":[{"kind":"set","targets":["客厅空调"],"op":"level","amount":12}],"reply":""}'), /16 到 30/);

  // 5. Engine submitAction validation & device alignment
  const engine = new Function(readText('engine.js') + '\nreturn machine();')();
  const before = engine.s.dev.slice();
  engine.submitAction('打开客厅吊灯', { kind: 'set', targets: ['客厅吊灯'], op: 'on' });
  assert(engine.s.dev[6] > 0);
  engine.submitAction('关闭客厅灯带', { kind: 'set', targets: ['客厅灯带'], op: 'off' });
  assert.equal(engine.s.dev[0], 0);
  const changed = engine.s.dev.slice();
  engine.submitAction('bad result', { kind: 'set', targets: ['shell command'], op: 'on' });
  assert.deepEqual(engine.s.dev, changed);
  engine.submitAction('bad speaker op', { kind: 'set', targets: ['客厅音响'], op: 'level', amount: 50 });
  assert.deepEqual(engine.s.dev, changed);
  engine.submitAction('mixed targets', { kind: 'set', targets: ['客厅吊灯', '客厅窗帘'], op: 'off' });
  assert.deepEqual(engine.s.dev, changed);
  assert.deepEqual(engine.s.curtains, [false, false, false]);
  assert.notDeepEqual(engine.s.dev, before);

  // 5b. Continuous follow-up ask -> set (resolved) and ask -> cancel
  const askEvt = engine.submitAction('把灯关了', { kind: 'ask', device: 'light', op: 'off' });
  assert.equal(askEvt.code, 'ask');
  assert.deepEqual(engine.s.ask, { op: 'off', amount: undefined });
  const cancelEvt = engine.submitAction('取消', { kind: 'cancel' });
  assert.equal(cancelEvt.code, 'cancelled');
  assert.equal(engine.s.ask, null);
  assert.equal(askEvt.code, 'expired');

  const askEvt2 = engine.submitAction('把灯关了', { kind: 'ask', device: 'light', op: 'off' });
  assert.equal(askEvt2.code, 'ask');
  const setEvt = engine.submitAction('主卧', { kind: 'set', targets: ['主卧顶灯'], op: 'off' });
  assert.equal(setEvt.code, 'done');
  assert.equal(askEvt2.code, 'resolved');
  assert.equal(engine.s.ask, null);
  assert.deepEqual(api.parseResponse('{"reply":"好的，已取消。","actions":[{"kind":"cancel"}]}').actions, [{ kind: 'cancel' }]);

  // 6. SQLite config persistence
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qiguang-db-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');
  try {
    const db1 = createConfigDb(dbPath);
    assert.equal(db1.get('model'), null);
    db1.set('model', { baseURL: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: 'secret' });
    db1.set('resident', { mode: 'instant', speed: 2 });
    db1.close();

    const db2 = createConfigDb(dbPath);
    assert.deepEqual(db2.get('model'), { baseURL: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: 'secret' });
    assert.deepEqual(db2.get('resident'), { mode: 'instant', speed: 2 });
    db2.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('PASS model command, DeepSeek thinking-off proxy, engine submitAction, and SQLite config');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
