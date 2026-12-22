/* All inferred lighting zones use the same transaction engine as the panel. */

const Names = [
  '客餐厅灯带',
  '主卧灯带',
  '次卧主灯',
  '厨房筒灯',
  '卫生间射灯',
  '阳台顶灯',
  '客厅主灯',
  '主卧主灯',
  '玄关射灯',
  '镜底灯带',
  '客厅空调',
  '客厅音响',
  '主卧射灯',
  '次卧门灯',
  '次卧灯带',
  '入户柜灯带',
  '餐厅射灯',
  '廊厅射灯',
  '电视光追灯带',
  '次卧空调',
];
const Icons = [
  'PanelTop',
  'BedDouble',
  'LampCeiling',
  'CookingPot',
  'Bath',
  'WashingMachine',
  'LampCeiling',
  'CircleDot',
  'DoorOpen',
  'LampWallDown',
  'AirVent',
  'Speaker',
  'Lamp',
  'Lamp',
  'LampWallUp',
  'LampWallDown',
  'LampCeiling',
  'CircleDot',
  'Monitor',
  'AirVent',
];
const Roles = ['屋主', '访客'],
  defaults = [85, 87, 0, 85, 94, 0, 0, 92, 40, 78, 0, 0, 0, 0, 0, 55, 75, 45, 0, 0],
  manual = [85, 87, 80, 85, 94, 75, 85, 92, 70, 78, 24, 1, 80, 75, 80, 80, 85, 75, 85, 25];
const lightIds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18];
const acIds = [10, 19];
const speakerId = 11;
const fanLightIds = [2, 6];
const isLight = (i) => lightIds.includes(i);
const isAc = (i) => acIds.includes(i);
const isFanLight = (i) => fanLightIds.includes(i);
const fanLabels = ['关闭', '1档柔风', '2档清风', '3档强风'];
function cctLabel(k) {
  const v = Math.round(Number(k) || 4000);
  return v <= 3300 ? `${v}K 暖光` : v >= 5300 ? `${v}K 冷白` : `${v}K 自然光`;
}
// Keep the original twelve device channels intact. New circuits append at 12..19; curtains follow Names.length.
const curtainRooms = ['客厅', '主卧', '次卧'];
const curtainIds = curtainRooms.map((_, i) => Names.length + i);
const controlNames = Names.concat(curtainRooms.map((name) => name + '窗帘'));
function valueText(i, n) {
  if (i >= Names.length) return n ? '已关闭' : '已打开';
  if (!n) return i === speakerId ? '未播放' : '已关闭';
  if (isLight(i)) return n + '%';
  if (isAc(i)) return n + '°C';
  return '播放中';
}
function deviceDetailText(i, s) {
  const base = valueText(i, s.dev[i]);
  if (!isFanLight(i)) return base;
  const parts = [base];
  if (s.dev[i]) parts.push(cctLabel(s.cct?.[i] ?? 4000));
  const f = s.fan?.[i] || 0;
  if (f > 0) parts.push(`风扇${fanLabels[f]}`);
  return parts.join(' · ');
}
const allowed = (role, i) => role === 0 || [0, 6, 10, 11, 16, 18, curtainIds[0]].includes(i);
const zoneNames = ['客餐厅', '主卧', '次卧', '厨房', '卫生间', '阳台', '玄关', '廊厅'];
const zoneIds = [
  [0, 6, 16, 18],
  [1, 7, 12],
  [2, 13, 14],
  [3],
  [4, 9],
  [5],
  [8, 15],
  [17],
];
const alias = {
  客厅主灯: [6],
  客厅风扇灯: [6],
  客厅风扇主灯: [6],
  客厅风扇: [6],
  客厅吊灯: [6],
  客厅顶灯: [6],
  主卧主灯: [7],
  主卧顶灯: [7],
  主卧吸顶灯: [7],
  主卧中间主灯: [7],
  主卧顶部灯带: [1],
  床头灯带: [1],
  主卧射灯: [12],
  主卧顶部射灯: [12],
  床头射灯: [12],
  床尾射灯: [12],
  次卧主灯: [2],
  次卧顶灯: [2],
  次卧风扇灯: [2],
  次卧风扇主灯: [2],
  次卧风扇: [2],
  次卧门灯: [13],
  次卧入门灯: [13],
  次卧入门射灯: [13],
  次卧射灯: [13],
  次卧灯带: [14],
  次卧衣柜灯带: [14],
  衣柜灯带: [14],
  阳台主灯: [5],
  阳台顶灯: [5],
  灯条: [0, 1, 9, 14, 15, 18],
  镜灯: [9],
  镜前灯: [9],
  镜底灯带: [9],
  镜子灯带: [9],
  卫生间镜前灯: [9],
  卫生间镜灯: [9],
  卫生间灯带: [9],
  卫生间筒灯: [4],
  卫生间射灯: [4],
  玄关灯: [8, 15],
  玄关筒灯: [8],
  玄关射灯: [8],
  入户门灯: [8],
  入户门射灯: [8],
  入户射灯: [8],
  入户柜灯带: [15],
  玄关柜灯带: [15],
  鞋柜灯带: [15],
  入户灯带: [15],
  廊厅灯: [17],
  廊厅射灯: [17],
  过道灯: [17],
  过道射灯: [17],
  走廊灯: [17],
  走廊射灯: [17],
  餐厅灯: [16],
  餐厅射灯: [16],
  餐桌灯: [16],
  餐桌射灯: [16],
  电视光追灯带: [18],
  电视灯带: [18],
  光追灯带: [18],
  电视氛围灯: [18],
  电视氛围灯带: [18],
  电视背光: [18],
  电视背光灯带: [18],
  主灯: [6, 7, 2],
  风扇灯: [6, 2],
  风扇: [6],
  客厅: [0, 6, 16, 18],
  餐厅: [16],
  客餐厅: [0, 6, 16, 18],
  主卧: [1, 7, 12],
  次卧: [2, 13, 14],
  厨房: [3],
  卫生间: [4, 9],
  阳台: [5],
  玄关: [8, 15],
  入户门: [8, 15],
  廊厅: [17],
  过道: [17],
  走廊: [17],
  镜前: [9],
  主卧灯带: [1],
  主卧灯槽: [1],
  客厅灯带: [0],
  餐厅灯带: [0],
  客餐厅灯带: [0],
  客厅灯槽: [0],
  吊灯: [6],
  顶灯: [2, 5, 6, 7],
  筒灯: [3, 4, 8],
  射灯: [4, 8, 12, 13, 16, 17],
  灯带: [0, 1, 9, 14, 15, 18],
  卧室: [1, 2, 7, 12, 13, 14],
  全屋: lightIds,
  全部: lightIds,
  所有: lightIds,
  全: lightIds,
  空调: [10],
  客厅空调: [10],
  次卧空调: [19],
  次卧中央空调: [19],
  所有空调: acIds,
  全部空调: acIds,
  全屋空调: acIds,
  音乐: [11],
  音响: [11],
  客厅音响: [11],
  homepod: [11],
  homepodmini: [11],
  客厅homepod: [11],
  客餐厅窗帘: [curtainIds[0]],
  卧室窗帘: curtainIds.slice(1),
  窗帘: curtainIds,
  全屋窗帘: curtainIds,
  全部窗帘: curtainIds,
  所有窗帘: curtainIds,
};
controlNames.forEach((name, i) => (alias[name] = [i]));

const formatState = (dev, ids) =>
  ids.map((i) => controlNames[i] + ' ' + valueText(i, dev[i])).join('、');
function cnNumber(a) {
  const nums = '零一二三四五六七八九';
  a = a.replace(/两/g, '二');
  if (a === '一百' || a === '百') return '100';
  if (a.includes('百')) return a;
  if (/^[一二三四五六七八九]?十[一二三四五六七八九]?$/.test(a)) {
    const [l, r] = a.split('十');
    return String((l ? nums.indexOf(l) : 1) * 10 + (r ? nums.indexOf(r) : 0));
  }
  return [...a].map((c) => nums.indexOf(c)).join('');
}
function parse(raw, ask, last) {
  const bad = (msg = '请一次说一个动作，例如“打开客厅主灯”。') => ({ kind: 'invalid', msg });
  const curtainAsk = ask?.device === 'curtain';
  const lightAsk = ask && !curtainAsk;
  let s = String(raw)
    .normalize('NFKC')
    // The spoken wake name “小栖” may be written as “小七”. Only accept it as a separated greeting.
    .replace(/^\s*(?:你好[\s,、:]*)?小七[\s,、:]+/, '')
    .replace(/[\s，,。！!？?、～~]/g, '')
    .replace(
      /^(?:小栖|你好|麻烦你|麻烦|请你|请问|请|帮我|给我|能不能|可以帮我|我想要|我想|能否)+/,
      '',
    )
    .replace(/(?:一下子|一下|吧|呀|啦|谢谢|好吗|可以吗|啊|呢)+$/, '')
    .replace(/一下/g, '')
    .replace(/百分之([零一二两三四五六七八九十百\d]+)/g, '$1%')
    .replace(/[零一二两三四五六七八九十百]+/g, cnNumber)
    .replace(/摄氏度|°C|℃|°c/g, '度')
    .replace(/的/g, '')
    .replace(/起居室|大厅/g, '客厅')
    .replace(/主卧室/g, '主卧')
    .replace(/次卧室|小卧室|客卧|儿童房/g, '次卧')
    .replace(/洗手间|浴室|厕所/g, '卫生间')
    .replace(/阳台办公区|办公区/g, '阳台')
    .replace(/走廊/g, '廊厅')
    .replace(/吸顶灯/g, '顶灯')
    .replace(/灯槽/g, '灯带')
    .replace(/电灯|照明灯|灯光/g, '灯')
    .replace(/音箱|扬声器/g, '音响')
    .replace(/冷气/g, '空调')
    .replace(/HomePod\s*Mini/gi, 'homepodmini')
    .replace(/HomePod/gi, 'homepod');
  if (
    /^(?:取消|取消执行|取消操作|撤销指令|算了|停下|先等等|等1下|等等|撤销|不用了|别执行|别开了|别关了|不要执行|停止执行|中止|打住|停|等)$/.test(
      s,
    )
  )
    return { kind: 'cancel' };
  if (/不|别|勿|禁止|如果|除非/.test(s.replace(/亮不亮$/, '')))
    return bad('听到了否定或条件，没有操作。');
  function idsFor(t) {
    t = t.replace(/^(?:家里|家中|所有房间|所有的|全屋所有|全屋全部)/, '全屋');
    // Light classifiers must not turn e.g. “那盏窗帘” into all curtains.
    if (t.includes('窗帘')) return Object.hasOwn(alias, t) ? alias[t] : null;
    t = t
      .replace(/全部灯带|所有灯带|全屋灯带/g, '灯带')
      .replace(/全部射灯|所有射灯|全屋射灯/g, '射灯')
      .replace('两盏', '')
      .replace('那盏', '')
      .replace('所有灯具', '所有灯');
    if (t === '它' || t === '这个灯')
      return last != null && (t === '它' || isLight(last)) ? [last] : null;
    const low = t.toLowerCase();
    if (Object.hasOwn(alias, t)) return alias[t];
    if (Object.hasOwn(alias, low)) return alias[low];
    if (t.endsWith('灯') && Object.hasOwn(alias, t.slice(0, -1)) && !/空调|音响|音乐/.test(t))
      return alias[t.slice(0, -1)];
    return null;
  }
  if (
    /^(?:查看|看看|查询|现在|目前|家里|全屋|告诉我|请问)*(?:所有|全部)?(?:哪些灯亮着|哪些灯开着|哪盏灯亮着|有几盏灯亮着|灯状态|灯|设备|设备状态|家里状态|状态|有哪些灯亮着)$/.test(
      s,
    ) &&
    s !== '灯' &&
    !(lightAsk && idsFor(s))
  )
    return { kind: 'query', ids: s.includes('灯') ? lightIds : controlNames.map((_, i) => i) };
  s = s
    .replace(/窗帘(?:关闭|关上|关掉|拉上|合上)了吗$/, '窗帘关了吗')
    .replace(/窗帘(?:拉开|开启)了吗$/, '窗帘打开了吗');
  const q = s.match(
    /^(?:看看|查看|查询|现在|目前|请问)*(.*?)(?:现在)?(?:状态|亮度多少|几度|多少度|多少|温度|色温|几档|风速|打开了吗|关了吗|亮着吗|开着吗|开了吗|亮了吗|开没开|亮不亮|怎么样|是否开启)$/,
  );
  if (q && idsFor(q[1])) return { kind: 'query', ids: idsFor(q[1]) };
  if (/^(查看|查询|看看)/.test(s)) {
    const t = s.replace(/^(查看|查询|看看)/, '');
    if (idsFor(t)) return { kind: 'query', ids: idsFor(t) };
  }
  const questionMark = /[？?]/.test(raw);
  if (
    (questionMark && !/^(请|能否|帮忙|帮我|能不能)/.test(raw.trim())) ||
    ((curtainAsk || s.includes('窗帘')) && /请问/.test(raw))
  )
    return bad('尚不确定是询问还是指令，没有操作。');
  s = s.replace(/(?:所有房间|全部房间|每个房间)/g, '所有');
  if (curtainAsk && !questionMark) {
    // Only a bare answer inherits the action. A new sentence gets its own verb and device.
    const room = s
      .replace(/^(就|选|是|要)/, '')
      .replace(/窗帘$/, '')
      .replace(/^(全|全都|都)$/, '全部');
    const ids = room && idsFor(room + '窗帘');
    if (ids) return { kind: 'set', op: ask.op, ids, resumed: true };
  }
  s = s
    .replace(/^(把|将|在)/, '')
    .replace(/^(打开|关掉|关闭|开启)(?:家里|家中)/, '$1')
    .replace(/^(家里|家中)/, '');
  if (s.includes('窗帘') || (last >= Names.length && s.includes('它'))) {
    // Match the whole sentence; never fall through to a light command or a pending light question.
    const verbs = '(打开|开启|拉开|开|关闭|关上|关掉|拉上|合上|关)';
    s = s
      .replace(/^窗帘(?:全都|全部|全|都)/, '全部窗帘')
      .replace(new RegExp('^(?:全屋|所有|全都|全部|全|都)' + verbs + '窗帘$'), '$1全部窗帘')
      .replace(/窗帘(?:全都|全部|都|全)/, '窗帘');
    const prefix = s.match(new RegExp('^' + verbs + '(.+)$'));
    const suffix = s.match(new RegExp('^(.+?)' + verbs + '$'));
    const target = prefix?.[2] ?? suffix?.[1];
    const ids = target && idsFor(target);
    if (!ids || ids[0] < Names.length)
      return bad('请指定房间或全屋，例如“关闭主卧窗帘”或“打开所有窗帘”。');
    const op = /开/.test(prefix?.[1] ?? suffix[2]) ? 'on' : 'off';
    if (target === '窗帘') return { kind: 'ask', device: 'curtain', op };
    return { kind: 'set', ids, op };
  }
  if (lightAsk) {
    let t = s.replace(/^(就|选|是|要)/, '');
    if (t === '都') t = '全部';
    const ids = idsFor(t);
    if (ids && ids.every((i) => isLight(i)))
      return { kind: 'set', op: ask.op, amount: ask.amount, ids, resumed: true };
  }
  if (/^(?:客厅|用homepod(?:mini)?)?(?:播放|放|打开|来|继续播放)(?:1首|点|些)?(?:轻|钢琴|背景)?音乐$/.test(s))
    return { kind: 'set', ids: [speakerId], op: 'on' };
  if (/^(?:暂停|停止|暂停播放|停止播放)(?:客厅|homepod(?:mini)?)?(?:音乐|音响)?$/.test(s))
    return { kind: 'set', ids: [speakerId], op: 'off' };

  // Fan ceiling light controls (客厅主灯 id=6, 次卧主灯 id=2): 0=off, 1/2/3 gears
  if (/风扇/.test(s)) {
    const fanIds = s.includes('次卧') ? [2] : s.includes('客厅') ? [6] : last != null && isFanLight(last) ? [last] : [6];
    if (/^(?:关闭|关掉|关上|关了|关|停止)/.test(s) || /(?:关闭|关掉|关了|关)$/.test(s)) {
      return { kind: 'set', ids: fanIds, op: 'fan', amount: 0 };
    }
    const gearNum = s.match(/([0-3])(?:档|级)/);
    if (gearNum) return { kind: 'set', ids: fanIds, op: 'fan', amount: Number(gearNum[1]) };
    if (/低档|1档|柔风|微风|小风/.test(s)) return { kind: 'set', ids: fanIds, op: 'fan', amount: 1 };
    if (/中档|2档|清风|中风/.test(s)) return { kind: 'set', ids: fanIds, op: 'fan', amount: 2 };
    if (/高档|3档|强风|大风|最大/.test(s)) return { kind: 'set', ids: fanIds, op: 'fan', amount: 3 };
    if (/^(?:打开|开启|开)/.test(s) || /(?:打开|开启|开)$/.test(s)) {
      return { kind: 'set', ids: fanIds, op: 'fan', amount: 1 };
    }
    const badGear = s.match(/(\d+)(?:档|级)/);
    if (badGear) return bad('风扇档位仅支持 0 到 3 档（关闭 / 1 / 2 / 3 档）。');
  }

  // Color temperature (CCT) controls on fan ceiling lights (客厅主灯 id=6, 次卧主灯 id=2)
  if (/色温|暖光|冷光|暖白|冷白|自然光|中性光|\d{4}\s*[kK]/.test(s)) {
    const cctIds = s.includes('次卧') ? [2] : s.includes('客厅') ? [6] : last != null && isFanLight(last) ? [last] : [6];
    const kelvin = s.match(/(\d{3,5})\s*[kK]?/);
    if (kelvin && Number(kelvin[1]) >= 1000) {
      return { kind: 'set', ids: cctIds, op: 'cct', amount: Number(kelvin[1]) };
    }
    if (/暖光|暖白|暖色|黄光/.test(s)) return { kind: 'set', ids: cctIds, op: 'cct', amount: 3000 };
    if (/自然光|中性光|柔和/.test(s)) return { kind: 'set', ids: cctIds, op: 'cct', amount: 4500 };
    if (/冷光|冷白|白光|冷色/.test(s)) return { kind: 'set', ids: cctIds, op: 'cct', amount: 6000 };
  }

  // Do not reinterpret a failed curtain answer like “都关闭” as a whole-home light command.
  if (curtainAsk && !/灯|空调|音乐|音响|homepod/i.test(s)) return bad('没有识别到窗帘目标，未执行。');
  s = s
    .replace(/^(?:全屋开灯|全部开灯|全开灯|1键开灯|1键打开所有灯|所有灯全开)$/, '打开所有灯')
    .replace(/^(?:全屋关灯|全部关灯|全关灯|1键关灯|1键关闭所有灯|所有灯全关)$/, '关闭所有灯')
    .replace(/^灯(?:全都|全部|都|全)/, '全部灯')
    .replace(/^(?:全都|都)(打开|关闭|开|关)$/, '全屋灯$1')
    .replace(/都(?=关闭|打开|开$|关$|调到)/, '')
    .replace(/^(?:打开|开启)((?:客厅|次卧)?空调)(?=调到|设为|\d)/, '$1');
  let m,
    op,
    target,
    amount,
    unit = '';
  const action = '(打开|开启|开下|开|点亮|关闭|关掉|关上|关了|关|熄灭|调亮|调暗|调高|调低|升高|降低)';
  const trans = (a) =>
    /^(打开|开启|开下|开|点亮)$/.test(a)
      ? 'on'
      : /^(调亮|调高|升高)$/.test(a)
        ? 'up'
        : /^(调暗|调低|降低)$/.test(a)
          ? 'down'
          : 'off';
  if (
    (m = s.match(
      /^(.+?)(?:亮度|温度)?(?:调整到|设置为|调至|调到|设为|设成|改成|开到|调成|到|为)?(\d+)(%|度)?$/,
    ))
  ) {
    target = m[1];
    amount = Number(m[2]);
    op = 'level';
    unit = m[3] || '';
  } else if (
    (m = s.match(/^(?:再)?(亮|暗|调亮|调暗|热|冷|高|低|暖|凉)(?:1点|点|些)$/)) &&
    last != null
  ) {
    target = '它';
    op = /亮|高|暖|热/.test(m[1]) ? 'up' : 'down';
    if (isAc(last) === /亮|暗/.test(m[1])) return bad();
  } else if ((m = s.match(new RegExp('^' + action + '(.+?)(?:1点|些)?$')))) {
    target = m[2];
    op = trans(m[1]);
  } else if ((m = s.match(new RegExp('^(.+?)' + action + '(?:1点|些)?$')))) {
    target = m[1];
    op = trans(m[2]);
  } else return bad();
  if (target === '灯' && unit !== '度' && !s.includes('温度')) return { kind: 'ask', op, amount };
  const ids = idsFor(target);
  if (
    !ids ||
    (!lightAsk && /^(全屋|全|全部|所有|客厅|餐厅|厨房|卫生间|主卧|次卧|阳台|卧室|玄关|廊厅|过道)$/.test(target))
  )
    return bad();
  if (ids[0] >= Names.length) return bad('窗帘只支持打开或关闭。');
  if (ids[0] === speakerId && op !== 'on' && op !== 'off') return bad('音响只支持播放或暂停。');
  if (isAc(ids[0]) ? unit === '%' || /亮度|调暗|调亮/.test(s) : unit === '度' || /温度/.test(s))
    return bad('单位或属性不匹配，没有操作。');
  return { kind: 'set', ids, op, amount };
}
const describe = (p) =>
  ({
    on: '打开',
    off: '关闭',
    up: '调高',
    down: '调低',
    level: `设为 ${p.amount}${isAc(p.ids?.[0]) ? '°C' : '%'}`,
    cct: `色温设为 ${cctLabel(p.amount)}`,
    fan: p.amount ? `风扇设为 ${fanLabels[p.amount]}` : '关闭风扇',
  })[p.op];
const stateAtStart = () => ({
  dev: [...defaults],
  cct: { 2: 4000, 6: 4000 },
  fan: { 2: 0, 6: 0 },
  curtains: curtainRooms.map(() => false),
  role: 0,
  seq: 0,
  ask: null,
  last: null,
  fault: false,
});
function machine() {
  const s = stateAtStart(),
    log = [];
  const append = (text, code, msg, steps = [], before = [...s.dev]) => {
    const event = {
      id: ++s.seq,
      role: s.role,
      text,
      code,
      msg,
      steps,
      before,
      after: [...s.dev],
      beforeCct: { ...s.cct },
      afterCct: { ...s.cct },
      beforeFan: { ...s.fan },
      afterFan: { ...s.fan },
      beforeCurtains: [...s.curtains],
      afterCurtains: [...s.curtains],
    };
    log.push(event);
    return event;
  };
  const clear = () => {
    s.ask = null;
    s.last = null;
  };
  function closeQuestion(resumed) {
    if (!s.ask) return;
    const e = log.at(-1);
    if (e?.code !== 'ask') return;
    e.code = resumed ? 'resolved' : 'expired';
    e.steps[1] = resumed
      ? ['已补充目标', '下一条请求中指定了要操作的' + (s.ask.device === 'curtain' ? '窗帘' : '灯')]
      : ['追问已结束', '原请求不再接受补充'];
  }
  function role(to) {
    if (s.role === to) return;
    const old = s.role;
    let ask = !!s.ask;
    closeQuestion(false);
    s.role = to;
    s.fault = false;
    clear();
    return append(
      '切换为' + Roles[to],
      'role',
      (ask ? '原来的追问已失效。' : '') +
        (to ? '访客可以查看所有设备，只能控制客餐厅。' : '屋主可以控制全部设备。'),
      [
        ['身份变化', Roles[old] + ' → ' + Roles[to]],
        ['清空上下文', '旧身份的指令和指代不再有效'],
      ],
    );
  }
  function submit(text, queue = null, magic = true, resolved = null) {
    let p = resolved || parse(text, s.ask, s.last);
    const had = !!s.ask;
    closeQuestion(p.resumed);
    s.ask = null;
    const no = (code, msg, understood = '没有可执行的动作', decision = '无须检查') => {
      s.last = null;
      return append(text, code, msg, [
        ['理解指令', understood],
        ['权限检查', decision],
        ['未下发', '没有向模拟设备发送指令'],
        ['状态不变', '没有写入设备状态'],
      ]);
    };
    if (p.kind === 'cancel' && !had && queue?.jobs.length) {
      queue.cancel('已取消未生效的操作。');
      return no('cancelled', '已取消未生效的操作，已完成的部分不变。', '停止待办任务');
    }
    if (p.kind === 'cancel')
      return no(
        'cancelled',
        had ? '已取消刚才的追问。' : '没有待补充的请求，已执行的操作不会撤销。',
        '取消当前请求',
      );
    const current = s.dev.concat(s.curtains);
    if (p.kind === 'query') {
      s.last = null;
      const summary = p.ids
        .map((i) => (i < Names.length ? `${Names[i]} ${deviceDetailText(i, s)}` : `${controlNames[i]} ${valueText(i, current[i])}`))
        .join('、');
      return append(text, 'query', summary + '。', [
        ['理解指令', '查询当前状态'],
        ['只读', '所有身份都可查看'],
        ['读取快照', p.ids.length + ' 台设备'],
        ['未写入', '设备没有变化'],
      ]);
    }
    if (p.kind === 'invalid') return no('invalid', p.msg);
    if ((p.kind === 'ask' || isLight(p.ids[0])) && p.op === 'level' && (p.amount < 0 || p.amount > 100))
      return no('invalid', '灯光亮度只接受 0% 到 100%，这次没有调整。', '亮度超出范围');
    if (p.kind === 'ask') {
      s.last = null;
      const curtain = p.device === 'curtain';
      s.ask = curtain ? { device: 'curtain', op: p.op } : { op: p.op, amount: p.amount };
      const prompt = curtain
        ? `你想${describe(p)}哪里的窗帘？`
        : p.op === 'level'
          ? `你想把哪个区域调到 ${p.amount}%？`
          : `你想${p.op === 'down' ? '调暗' : p.op === 'up' ? '调亮' : describe(p)}哪个区域的灯？`;
      return append(text, 'ask', prompt, [
        ['理解指令', describe(p) + (curtain ? ' · 窗帘' : ' · 灯')],
        ['等待补充', curtain ? '尚未选定房间或全部窗帘' : '有多个照明区域，尚未选定房间'],
        ['未下发', '等待你指定目标'],
        ['状态不变', '没有写入设备状态'],
      ]);
    }
    const ids = p.ids;
    const targets = ids.map((i) => controlNames[i]).join('、');
    const action = targets + ' · ' + describe(p);
    const first = (p.resumed ? '补充目标：' : '') + action;

    // Special attributes on Fan Ceiling Lights: CCT (2700-6500K) and Fan speed (0-3)
    if (p.op === 'cct' || p.op === 'fan') {
      if (!ids.every((i) => isFanLight(i))) {
        return no('invalid', '仅客厅主灯与次卧主灯支持冷暖色温与风扇档位调节。', first);
      }
      if (p.op === 'cct' && (!Number.isFinite(p.amount) || p.amount < 2700 || p.amount > 6500)) {
        return no('invalid', '色温仅支持 2700K 到 6500K。', first);
      }
      if (p.op === 'fan' && (!Number.isInteger(p.amount) || p.amount < 0 || p.amount > 3)) {
        return no('invalid', '风扇档位仅支持 0 到 3 档（关闭 / 1 / 2 / 3 档）。', first);
      }
      if (ids.some((i) => !allowed(s.role, i))) {
        return no('denied', '访客只能控制客餐厅，' + targets + '没有变化。', first, '当前身份不允许操作');
      }
      const auth = Roles[s.role] + '可操作' + targets;
      const unchanged =
        p.op === 'cct'
          ? ids.every((i) => s.cct[i] === Math.round(p.amount) && s.dev[i] > 0)
          : ids.every((i) => s.fan[i] === p.amount);
      if (unchanged) {
        s.last = ids.length === 1 ? ids[0] : null;
        return append(text, 'same', `无需重复操作。${targets}已是当前设定。`, [
          ['理解指令', first],
          ['权限通过', auth],
          ['已是目标状态', '跳过重复操作'],
          ['状态不变', '没有写入设备状态'],
        ]);
      }
      const e = append(text, 'done', '', [
        ['理解指令', first],
        ['权限通过', auth],
        ['立即执行', '已向模拟设备发送指令'],
      ]);
      if (s.fault) {
        s.fault = false;
        e.code = 'failed';
        e.msg = '模拟设备拒绝了这次操作，原状态已保留。';
        e.steps[3] = ['执行失败', '模拟设备返回失败，未写入任何变更'];
        s.last = null;
        return e;
      }
      const diff = [];
      for (const i of ids) {
        if (p.op === 'cct') {
          const prevK = s.cct[i];
          const nextK = Math.round(p.amount);
          s.cct[i] = nextK;
          if (!s.dev[i]) s.dev[i] = manual[i];
          diff.push(`${Names[i]}色温：${prevK}K → ${nextK}K`);
        } else {
          const prevF = s.fan[i];
          s.fan[i] = p.amount;
          diff.push(`${Names[i]}风扇：${fanLabels[prevF]} → ${fanLabels[p.amount]}`);
        }
      }
      s.last = ids.length === 1 ? ids[0] : null;
      e.after = [...s.dev];
      e.afterCct = { ...s.cct };
      e.afterFan = { ...s.fan };
      e.msg =
        p.op === 'cct'
          ? `${targets}色温已设为 ${cctLabel(p.amount)}。`
          : p.amount
            ? `${targets}风扇已设为 ${fanLabels[p.amount]}。`
            : `${targets}风扇已关闭。`;
      e.steps[3] = ['已确认变更', diff.join('；')];
      return e;
    }

    if (isAc(ids[0]) && p.op === 'level' && (p.amount < 16 || p.amount > 30))
      return no('invalid', '空调可设为 16 到 30°C。请换一个温度。', '设定温度超出范围');
    if (ids.some((i) => !allowed(s.role, i)))
      return no(
        'denied',
        ids.length > 1
          ? `这组指令包含访客无权控制的${ids[0] >= Names.length ? '窗帘' : '设备'}，整组未执行。`
          : '访客只能控制客餐厅，' + targets + '没有变化。',
        first,
        '当前身份不允许操作',
      );
    const next = [...current];
    for (const i of ids) {
      if (i >= Names.length) {
        next[i] = p.op === 'off'; // true means closed, matching the 3D tracks.
        continue;
      }
      const v = queue && isLight(i) && ['up', 'down'].includes(p.op) ? queue.planned(i) : next[i],
        step = isAc(i) ? 1 : 10;
      if ((p.op === 'up' || p.op === 'down') && !v)
        return no('invalid', Names[i] + '还没有打开。请先打开，或直接指定数值。', first, '允许操作');
      next[i] =
        p.op === 'off'
          ? 0
          : p.op === 'on'
            ? v || manual[i]
            : p.op === 'level'
              ? p.amount
              : Math.min(
                  isAc(i) ? 30 : 100,
                  Math.max(isAc(i) ? 16 : 0, v + (p.op === 'up' ? step : -step)),
                );
    }
    const auth = Roles[s.role] + '可操作' + (ids.length === lightIds.length ? '全部灯光' : targets);
    const wholeHome = ids.length === lightIds.length && ids.every((i) => lightIds.includes(i));
    const globalAction =
      wholeHome && (p.op === 'on' || ids.every((i) => next[i] === 0))
        ? p.op === 'on'
          ? '打开'
          : '关闭'
        : null;
    if (queue && (isLight(ids[0]) || ids[0] >= Names.length)) {
      const deferred = queue.enqueue({ ids, next, first, auth, text, append, globalAction, magic, op: p.op });
      if (deferred) return deferred;
    }
    if (ids.every((i) => next[i] === current[i])) {
      s.last = ids.length === 1 ? ids[0] : null;
      return append(
        text,
        'same',
        globalAction ? `全屋灯光已全部${globalAction}。` : '无需重复操作。' + formatState(current, ids) + '。',
        [
          ['理解指令', first],
          ['权限通过', auth],
          ['已是目标状态', '跳过重复操作'],
          ['状态不变', '没有写入设备状态'],
        ],
      );
    }
    // Authorize the entire group first, then write the state and its snapshot
    // in the same turn. There is no delayed command to cancel or replay.
    const e = append(text, 'done', '', [
      ['理解指令', first],
      ['权限通过', auth],
      ['立即执行', '已向模拟设备发送指令'],
    ]);
    if (s.fault) {
      s.fault = false;
      e.code = 'failed';
      e.msg = '模拟设备拒绝了这次操作，原状态已保留。';
      e.steps[3] = ['执行失败', '模拟设备返回失败，未写入任何变更'];
      s.last = null;
    } else {
      const before = e.before.concat(e.beforeCurtains);
      if (ids[0] >= Names.length) s.curtains = next.slice(Names.length);
      else s.dev = next.slice(0, Names.length);
      s.last = ids.length === 1 ? ids[0] : null;
      e.after = [...s.dev];
      e.afterCurtains = [...s.curtains];
      e.msg = globalAction
        ? `已${globalAction}全屋灯光。`
        : ids.length > 1 || ids[0] >= Names.length
          ? formatState(next, ids) + '。'
          : ids[0] === speakerId
            ? next[speakerId]
              ? '客厅双 HomePod Mini 正在播放《窗边夜色》。'
              : '音乐已暂停。'
            : Names[ids[0]] +
              (!next[ids[0]]
                ? '已关闭。'
                : (isAc(ids[0]) ? '已设为 ' : '亮度已设为 ') +
                  valueText(ids[0], next[ids[0]]) +
                  '。');
      e.steps[3] = [
        '已确认变更',
        ids
          .filter((i) => next[i] !== before[i])
          .map(
            (i) => controlNames[i] + '：' + valueText(i, before[i]) + ' → ' + valueText(i, next[i]),
          )
          .join('；'),
      ];
    }
    return e;
  }
  function submitAction(text, action, queue = null, magic = true) {
    const names = controlNames;
    const legacyTargetMap = {
      客厅灯带: '客餐厅灯带',
      客厅吊灯: '客厅主灯',
      主卧顶灯: '主卧主灯',
      次卧顶灯: '次卧主灯',
      卫生间筒灯: '卫生间射灯',
      玄关筒灯: '玄关射灯',
      镜前灯: '镜底灯带',
      镜灯: '镜底灯带',
      餐厅灯: '餐厅射灯',
      廊厅灯: '廊厅射灯',
      过道灯: '廊厅射灯',
      过道射灯: '廊厅射灯',
      电视灯带: '电视光追灯带',
      HomePod: '客厅音响',
      'HomePod Mini': '客厅音响',
    };
    const normalizeTarget = (target) => legacyTargetMap[target] || target;
    const targetIds = Array.isArray(action?.targets)
      ? [...new Set(action.targets.map((target) => names.indexOf(normalizeTarget(target))))]
      : [];
    const allowedOps = ['on', 'off', 'up', 'down', 'level', 'cct', 'fan'];
    if (action?.kind === 'cancel') {
      return submit(text, queue, magic, { kind: 'cancel' });
    }
    if (action?.kind === 'query') {
      if (!targetIds.length || targetIds.some((id) => id < 0))
        return submit(text, queue, magic, { kind: 'invalid', msg: '模型返回了未知的查询目标，未执行。' });
      return submit(text, queue, magic, { kind: 'query', ids: targetIds });
    }
    if (action?.kind === 'ask' && ['light', 'curtain'].includes(action.device) && ['on', 'off', 'up', 'down', 'level'].includes(action.op)) {
      if (action.op === 'level' && (!Number.isFinite(action.amount) || action.amount < 0 || action.amount > 100))
        return submit(text, queue, magic, { kind: 'invalid', msg: '模型返回的亮度数值无效，未执行。' });
      return submit(text, queue, magic, { kind: 'ask', device: action.device, op: action.op, amount: action.amount });
    }
    if (action?.kind !== 'set' || !targetIds.length || targetIds.some((id) => id < 0) || !allowedOps.includes(action.op))
      return submit(text, queue, magic, { kind: 'invalid', msg: '模型返回的动作无效或目标不受支持，未执行。' });
    const hasCurtain = targetIds.some((id) => id >= Names.length);
    const hasDevice = targetIds.some((id) => id < Names.length);
    if (hasCurtain && hasDevice)
      return submit(text, queue, magic, { kind: 'invalid', msg: '窗帘与灯具/家电需分条执行，未执行。' });
    if (hasCurtain && !['on', 'off'].includes(action.op))
      return submit(text, queue, magic, { kind: 'invalid', msg: '窗帘仅支持打开、关闭或查询，未执行。' });
    if (targetIds.includes(speakerId) && !['on', 'off'].includes(action.op))
      return submit(text, queue, magic, { kind: 'invalid', msg: '音响只支持播放或暂停。' });
    if (action.op === 'cct') {
      if (!targetIds.every((id) => isFanLight(id)) || !Number.isFinite(action.amount) || action.amount < 2700 || action.amount > 6500)
        return submit(text, queue, magic, { kind: 'invalid', msg: '色温仅支持客厅主灯与次卧主灯（2700K–6500K）。' });
      return submit(text, queue, magic, { kind: 'set', ids: targetIds, op: 'cct', amount: Math.round(action.amount), resumed: !!s.ask });
    }
    if (action.op === 'fan') {
      if (!targetIds.every((id) => isFanLight(id)) || !Number.isInteger(action.amount) || action.amount < 0 || action.amount > 3)
        return submit(text, queue, magic, { kind: 'invalid', msg: '风扇仅支持客厅主灯与次卧主灯（0–3 档）。' });
      return submit(text, queue, magic, { kind: 'set', ids: targetIds, op: 'fan', amount: action.amount, resumed: !!s.ask });
    }
    if (action.op === 'level' && (!Number.isFinite(action.amount) || action.amount < 0 || action.amount > 100))
      return submit(text, queue, magic, { kind: 'invalid', msg: '模型返回的数值无效，未执行。' });
    if (targetIds.some((id) => isAc(id)) && action.op === 'level' && (action.amount < 16 || action.amount > 30))
      return submit(text, queue, magic, { kind: 'invalid', msg: '空调可设为 16 到 30°C。请换一个温度。' });
    return submit(text, queue, magic, { kind: 'set', ids: targetIds, op: action.op, amount: action.amount, resumed: !!s.ask });
  }
  return { s, log, submit, submitAction, role };
}
