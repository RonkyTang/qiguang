// Exercise the same public interface as the simulator. Each case owns its state.
function runChecks() {
  const out = [];
  let g;
  function section(name, description) {
    g = { name, description, passed: 0, total: 0, failed: [], samples: [] };
    out.push(g);
  }
  function check(label, fn) {
    g.total++;
    try {
      if (!fn(machine())) throw Error('结果不符');
      g.passed++;
      if (g.samples.length < 3) g.samples.push(label);
    } catch (e) {
      g.failed.push(label + '：' + e.message);
    }
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const run = (m, text) => m.submit(text);
  const only = (m, ids, level) =>
    m.s.dev.every((v, i) => v === (ids.includes(i) ? level : defaults[i]));
  section('逐灯调光', '十七路照明从 0 到 100 的每档整数值，检查目标值和其他设备不变。');
  for (const v of [
    0,
    100,
    41,
    ...Array.from({ length: 99 }, (_, i) => i + 1).filter((i) => i !== 41),
  ])
    for (const i of lightIds) {
      const t = `把${Names[i]}调到${v}%`;
      check(t, (m) => ['done', 'same'].includes(run(m, t).code) && only(m, [i], v));
    }
  section('开关与分区', '检查开关、房间联动和独立回路的区别。');
  for (const [t, ids] of Object.entries({
    客厅灯: [0, 6, 16, 18],
    客餐厅灯: [0, 6, 16, 18],
    主卧灯: [1, 7, 12],
    卫生间灯: [4, 9],
    儿童房灯: [2, 13, 14],
    客厅吊灯: [6],
    客厅主灯: [6],
    卧室灯: [1, 2, 7, 12, 13, 14],
    客厅灯槽: [0],
    主卧吸顶灯: [7],
    主卧射灯: [12],
    浴室镜前灯: [9],
    镜底灯带: [9],
    洗手间筒灯: [4],
    玄关灯: [8, 15],
    入户柜灯带: [15],
    餐厅灯: [16],
    廊厅灯: [17],
    电视光追灯带: [18],
    次卧门灯: [13],
    次卧灯带: [14],
    阳台灯: [5],
    厨房灯: [3],
    灯带: [0, 1, 9, 14, 15, 18],
    全屋灯: lightIds,
    所有灯: lightIds,
    全部灯: lightIds,
  })) {
    check(t + '调到三十五%', (m) => run(m, t + '调到三十五%').code === 'done' && only(m, ids, 35));
    check('先关再开' + t, (m) => {
      run(m, '关闭' + t);
      if (!only(m, ids, 0)) return false;
      run(m, '打开' + t);
      return m.s.dev.every((v, i) => v === (ids.includes(i) ? manual[i] : defaults[i]));
    });
  }
  for (const i of lightIds)
    check('独立开关：' + Names[i], (m) => {
      run(m, '关闭' + Names[i]);
      if (!only(m, [i], 0)) return false;
      run(m, '打开' + Names[i]);
      return only(m, [i], manual[i]);
    });
  section('追问与指代', '模糊指令不执行，补齐区域后才允许下发；换人后清空上下文。');
  for (const [i, name] of zoneNames.entries())
    check(
      '灯调到 32% → ' + name,
      (m) =>
        m.submit('把灯调到32%').code === 'ask' &&
        same(m.s.dev, defaults) &&
        run(m, name).code === 'done' &&
        only(m, zoneIds[i], 32),
    );
  for (const i of lightIds)
    check(Names[i] + ' → 再暗一点 → 关掉它', (m) => {
      run(m, Names[i] + '调到75%');
      run(m, '再暗一点');
      if (!only(m, [i], 65)) return false;
      return run(m, '关掉它').code === 'done' && only(m, [i], 0);
    });
  check('取消后不再接受旧答案', (m) => {
    m.submit('开灯');
    m.submit('取消');
    return m.submit('次卧').code === 'invalid';
  });
  check('切换身份会清空追问', (m) => {
    m.submit('开灯');
    m.role(1);
    return m.submit('客厅').code === 'invalid' && !m.s.ask;
  });
  for (const [i, room] of curtainRooms.entries())
    check(
      '把窗帘拉上 → ' + room,
      (m) =>
        m.submit('把窗帘拉上').code === 'ask' &&
        m.s.ask.device === 'curtain' &&
        !m.s.curtains.some(Boolean) &&
        m.submit(room).code === 'done' &&
        same(m.s.curtains, curtainRooms.map((_, j) => i === j)) &&
        same(m.s.dev, defaults),
    );
  check(
    '从灯光追问改为关闭全部窗帘',
    (m) =>
      m.submit('关灯').code === 'ask' &&
      m.submit('关闭窗帘').code === 'ask' &&
      m.submit('全部').code === 'done' &&
      m.s.curtains.every(Boolean) &&
      same(m.s.dev, defaults),
  );
  section('只读查询和拒绝', '不执行否定、条件、错误单位、越界数值或混杂指令。');
  for (const t of [
    '查看设备状态',
    '看看哪些灯亮着',
    '请问主卧顶灯开了吗？',
    '空调几度',
    '灯带亮不亮',
    ...Names.map((n) => '查看' + n),
  ])
    check(t, (m) => m.submit(t).code === 'query' && same(m.s.dev, defaults));
  for (const t of [
    '别关客厅灯',
    '如果天黑就打开客厅吊灯',
    '不要打开次卧顶灯',
    '关闭所有灯再开厨房灯',
    '空调调到15度',
    '空调调到31度',
    '次卧灯调到30度',
    '把灯调到101%',
    '把空调调到30%',
    '开灯？',
    '把音乐调到40%',
    '关闭它',
    '打开不存在的灯',
    '客厅灯调到-1%',
    '开灯然后关灯',
    '不要打开客厅灯？',
    ...Names.slice(0, 10).map((n) => n + '调到101%'),
  ])
    check(
      '不执行：' + t,
      (m) => m.submit(t).code === 'invalid' && !m.s.ask && same(m.s.dev, defaults),
    );
  section('访客权限', '访客仅可操作客餐厅设备，混合授权的指令整体拒绝。');
  for (const i of lightIds)
    check('访客调节' + Names[i], (m) => {
      m.role(1);
      const e = run(m, Names[i] + '调到27%');
      return [0, 6, 16, 18].includes(i)
        ? e.code === 'done' && only(m, [i], 27)
        : e.code === 'denied' && same(m.s.dev, defaults);
    });
  for (const t of ['打开所有灯', '关闭所有灯', '打开灯带', '打开卧室灯', '关闭卫生间灯'])
    check('整组拒绝：' + t, (m) => {
      m.role(1);
      return run(m, t).code === 'denied' && same(m.s.dev, defaults);
    });
  section('即时执行与故障', '操作当次生效，换人和新指令不会回滚已执行的操作。');
  for (const cmd of ['打开所有灯', '一键开灯', '全屋开灯', '把灯全都打开', '打开全屋灯光'])
    check('全屋操作：' + cmd, (m) => {
      m.submit('关闭所有灯');
      m.submit('主卧顶灯调到17%');
      m.submit('打开空调');
      m.submit('播放轻音乐');
      m.submit('关闭主卧窗帘');
      const prev = [...m.s.dev], curtains = [...m.s.curtains];
      const e = m.submit(cmd);
      return (
        e.code === 'done' && same(e.before, prev) &&
        same(m.s.dev, prev.map((v, i) => (isLight(i) ? v || manual[i] : v))) &&
        same(e.after, m.s.dev) && same(m.s.curtains, curtains) && m.submit(cmd).code === 'same'
      );
    });
  for (const cmd of ['关闭所有灯', '一键关灯', '全屋关灯', '把灯全都关了', '关闭全屋灯光'])
    check('全屋操作：' + cmd, (m) => {
      m.submit('打开所有灯');
      m.submit('打开空调');
      m.submit('播放轻音乐');
      m.submit('关闭主卧窗帘');
      const prev = [...m.s.dev],
        curtains = [...m.s.curtains];
      const e = m.submit(cmd);
      return (
        e.code === 'done' &&
        same(e.before, prev) &&
        same(
          m.s.dev,
          prev.map((v, i) => (isLight(i) ? 0 : v)),
        ) &&
        same(e.after, m.s.dev) &&
        same(m.s.curtains, curtains) &&
        m.submit(cmd).code === 'same'
      );
    });
  for (const i of lightIds) {
    const t = Names[i] + '调到17%';
    for (const op of ['换人', '取消', '替换'])
      check(t + ' → ' + op, (m) => {
        const e = m.submit(t);
        if (e.code !== 'done' || !only(m, [i], 17)) return false;
        if (op === '换人') m.role(1);
        else m.submit(op === '取消' ? '取消' : '打开空调');
        return (
          m.s.dev[i] === 17 && e.after[i] === 17 && e.before[i] === defaults[i] && e.code === 'done'
        );
      });
    check('失败后重试：' + t, (m) => {
      m.s.fault = true;
      if (run(m, t).code !== 'failed' || m.s.fault || !same(m.s.dev, defaults)) return false;
      const e = run(m, t);
      return (
        e.code === 'done' &&
        only(m, [i], 17) &&
        same(e.before, defaults) &&
        same(e.after, m.s.dev) &&
        run(m, t).code === 'same'
      );
    });
  }
  section('空调、风扇主灯与双 HomePod 音乐', '模拟双空调控温、风扇主灯冷暖色温与3档风速、双 HomePod Mini 播放和暂停。');
  for (let i = 16; i <= 30; i++)
    check(
      `客厅空调 ${i}°C`,
      (m) => run(m, '客厅空调调到' + i + '度').code === 'done' && only(m, [10], i),
    );
  check('次卧中央空调 25°C → 关闭', (m) => {
    if (run(m, '次卧空调调到25度').code !== 'done' || !only(m, [19], 25)) return false;
    return run(m, '关闭次卧空调').code === 'done' && same(m.s.dev, defaults);
  });
  check('客厅主灯冷暖色温与3档风扇', (m) => {
    if (run(m, '客厅主灯调成暖光').code !== 'done' || m.s.cct[6] !== 3000 || !m.s.dev[6]) return false;
    if (run(m, '客厅主灯色温5800K').code !== 'done' || m.s.cct[6] !== 5800) return false;
    if (run(m, '客厅主灯风扇调到2档').code !== 'done' || m.s.fan[6] !== 2) return false;
    return run(m, '关闭客厅风扇').code === 'done' && m.s.fan[6] === 0;
  });
  check('次卧主灯冷暖色温与3档风扇', (m) => {
    if (run(m, '次卧主灯调成冷白光').code !== 'done' || m.s.cct[2] !== 6000 || !m.s.dev[2]) return false;
    if (run(m, '次卧主灯风扇开到3档').code !== 'done' || m.s.fan[2] !== 3) return false;
    return run(m, '关闭次卧风扇').code === 'done' && m.s.fan[2] === 0;
  });
  check('二十六度 → 凉一点', (m) => {
    run(m, '把空调调到二十六度');
    return run(m, '再凉一点').code === 'done' && only(m, [10], 25);
  });
  check(
    '播放轻音乐 → 暂停音乐',
    (m) =>
      run(m, '播放轻音乐').code === 'done' &&
      only(m, [11], 1) &&
      run(m, '暂停音乐').code === 'done' &&
      same(m.s.dev, defaults),
  );
  return out;
}
