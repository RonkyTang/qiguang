// Global cultural festival & 24 solar-term engine (zero dependencies, 1900-2100 lunar + solar + Computus).
const FESTIVAL_COUNTRIES = {
  CN: { label: '中国（含农历与二十四节气）', short: '中国' },
  US: { label: '美国 (United States)', short: '美国' },
  GB: { label: '英国 (United Kingdom)', short: '英国' },
  JP: { label: '日本 (Japan)', short: '日本' },
  KR: { label: '韩国 (South Korea)', short: '韩国' },
  FR: { label: '法国 (France)', short: '法国' },
  DE: { label: '德国 (Germany)', short: '德国' },
  IN: { label: '印度 (India)', short: '印度' },
  INTL: { label: '全球中西兼顾 (Global)', short: '全球' },
};

const FESTIVAL_THEMES = {
  springFestival: {
    label: '新春红韵（春节 / 元宵 / 除夕）',
    accent: '#ff6b57',
    glow: 'rgba(255, 92, 64, 0.24)',
    tint: [1.08, 0.94, 0.88],
    particle: 'lantern',
    icon: '🏮',
  },
  christmas: {
    label: '圣诞雪夜（圣诞节 / 平安夜）',
    accent: '#6be5a0',
    glow: 'rgba(72, 209, 138, 0.22)',
    tint: [0.96, 1.04, 1.08],
    particle: 'snow',
    icon: '🎄',
  },
  midAutumn: {
    label: '花好月圆（中秋 / 十五夜 / 秋夕）',
    accent: '#ffd36b',
    glow: 'rgba(255, 206, 92, 0.22)',
    tint: [1.06, 1.02, 0.90],
    particle: 'star',
    icon: '🥮',
  },
  halloween: {
    label: '奇幻南瓜夜（万圣节）',
    accent: '#ff9642',
    glow: 'rgba(255, 132, 48, 0.24)',
    tint: [1.08, 0.91, 1.06],
    particle: 'spark',
    icon: '🎃',
  },
  easter: {
    label: '春日彩蛋（复活节 / 踏青）',
    accent: '#9cf0c8',
    glow: 'rgba(148, 236, 196, 0.20)',
    tint: [1.02, 1.05, 1.02],
    particle: 'petal',
    icon: '🥚',
  },
  thanksgiving: {
    label: '金秋丰收（感恩节 / 重阳 / 秋分）',
    accent: '#f5b056',
    glow: 'rgba(245, 170, 76, 0.22)',
    tint: [1.08, 0.98, 0.88],
    particle: 'leaf',
    icon: '🍁',
  },
  dragonBoat: {
    label: '青粽艾香（端午节）',
    accent: '#63d997',
    glow: 'rgba(92, 214, 146, 0.20)',
    tint: [0.96, 1.05, 0.98],
    particle: 'leaf',
    icon: '🎋',
  },
  winterSolstice: {
    label: '冬日暖灯（冬至 / 腊八 / 寒冬节气）',
    accent: '#ffbe76',
    glow: 'rgba(255, 186, 108, 0.24)',
    tint: [1.06, 0.98, 0.92],
    particle: 'snow',
    icon: '🥟',
  },
  valentine: {
    label: '浪漫星语（情人节 / 七夕）',
    accent: '#ff8fb8',
    glow: 'rgba(255, 132, 180, 0.22)',
    tint: [1.07, 0.95, 1.04],
    particle: 'petal',
    icon: '💐',
  },
  sakura: {
    label: '花见春风（樱花季 / 节气春日）',
    accent: '#ffb3cc',
    glow: 'rgba(255, 174, 204, 0.22)',
    tint: [1.05, 0.99, 1.04],
    particle: 'petal',
    icon: '🌸',
  },
  celebration: {
    label: '欢庆彩旗（元旦 / 国庆 / 独立日等）',
    accent: '#c7b0ff',
    glow: 'rgba(186, 152, 255, 0.22)',
    tint: [1.03, 1.01, 1.06],
    particle: 'spark',
    icon: '🎉',
  },
};

const FESTIVAL_PREVIEW_OPTIONS = {
  auto: '自动感应今天',
  springFestival: '预览 · 春节灯笼氛围',
  christmas: '预览 · 圣诞树与雪夜',
  midAutumn: '预览 · 中秋花灯月饼',
  winterSolstice: '预览 · 冬至暖灯汤圆',
  halloween: '预览 · 万圣节南瓜灯',
  easter: '预览 · 复活节彩蛋花篮',
  thanksgiving: '预览 · 感恩节金秋丰收',
  dragonBoat: '预览 · 端午青粽艾香',
  valentine: '预览 · 情人节/七夕花束',
  sakura: '预览 · 春日樱花季',
  celebration: '预览 · 庆典彩旗灯光',
};

// 1900-2100 compact lunar calendar table (bit 16: leap month 30d; bits 4-15: M1..M12 30d; bits 0-3: leap month #).
const LUNAR_INFO = [
  0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,
  0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,
  0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,
  0x06566,0x0d4a0,0x0ea50,0x06e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,
  0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,
  0x06ca0,0x0b550,0x15355,0x04da0,0x0a5b0,0x14573,0x052b0,0x0a9a8,0x0e950,0x06aa0,
  0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,
  0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b6a0,0x195a6,
  0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,
  0x04af5,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x055c0,0x0ab60,0x096d5,0x092e0,
  0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,
  0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,
  0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,
  0x05aa0,0x076a3,0x096d0,0x04afb,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,
  0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0,
  0x14b63,0x09370,0x049f8,0x04970,0x064b0,0x168a6,0x0ea50,0x06b20,0x1a6c4,0x0aae0,
  0x0a2e0,0x0d2e3,0x0c960,0x0d557,0x0d4a0,0x0da50,0x05d55,0x056a0,0x0a6d0,0x055d4,
  0x052d0,0x0a9b8,0x0a950,0x0b4a0,0x0b6a6,0x0ad50,0x055a0,0x0aba4,0x0a5b0,0x052b0,
  0x0b273,0x06930,0x07337,0x06aa0,0x0ad50,0x14b55,0x04b60,0x0a570,0x054e4,0x0d160,
  0x0e968,0x0d520,0x0daa0,0x16aa6,0x056d0,0x04ae0,0x0a9d4,0x0a2d0,0x0d150,0x0f252,
  0x0d520,
];

function lunarYearDays(y) {
  let sum = 348;
  const info = LUNAR_INFO[y - 1900];
  for (let m = 0x8000; m > 0x8; m >>= 1) sum += info & m ? 1 : 0;
  return sum + lunarLeapDays(y);
}
function lunarLeapMonth(y) {
  return LUNAR_INFO[y - 1900] & 0xf;
}
function lunarLeapDays(y) {
  return lunarLeapMonth(y) ? (LUNAR_INFO[y - 1900] & 0x10000 ? 30 : 29) : 0;
}
function lunarMonthDays(y, m) {
  return LUNAR_INFO[y - 1900] & (0x10000 >> m) ? 30 : 29;
}

function solarToLunar(date) {
  const y = date.getFullYear(),
    m = date.getMonth(),
    d = date.getDate();
  const base = Date.UTC(1900, 0, 31);
  const cur = Date.UTC(y, m, d);
  let offset = Math.round((cur - base) / 86400000);
  if (offset < 0 || y < 1900 || y > 2099) return null;
  let ly = 1900,
    daysInYear = 0;
  while (ly < 2100 && offset >= (daysInYear = lunarYearDays(ly))) {
    offset -= daysInYear;
    ly++;
  }
  const leap = lunarLeapMonth(ly);
  let isLeap = false,
    leapDone = false,
    lm = 1,
    daysInMonth = 0;
  while (lm <= 12) {
    if (leap > 0 && lm === leap + 1 && !leapDone) {
      --lm;
      isLeap = true;
      leapDone = true;
      daysInMonth = lunarLeapDays(ly);
    } else {
      daysInMonth = lunarMonthDays(ly, lm);
    }
    if (offset < daysInMonth) break;
    offset -= daysInMonth;
    if (isLeap && lm === leap) isLeap = false;
    lm++;
  }
  const ld = offset + 1;
  const isNewYearsEve = !isLeap && lm === 12 && ld === lunarMonthDays(ly, 12);
  return { year: ly, month: lm, day: ld, isLeap, isNewYearsEve };
}

// 24 Solar Terms minute offsets from 1900-01-06 02:05 UTC (accurate across 1900-2100).
const SOLAR_TERMS = [
  { name: '小寒', offset: 0, theme: 'winterSolstice', tip: '小寒料峭，记得添衣保暖，屋里灯光为你留暖。' },
  { name: '大寒', offset: 21208, theme: 'winterSolstice', tip: '大寒岁暮，寒意最浓，喝杯热茶静待春归。' },
  { name: '立春', offset: 42467, theme: 'sakura', tip: '立春启新岁，东风解冻，愿家里处处生机盎然。' },
  { name: '雨水', offset: 63836, theme: 'sakura', tip: '好雨知时节，润物细无声，愿今日心情清润舒展。' },
  { name: '惊蛰', offset: 85337, theme: 'sakura', tip: '春雷响、万物长，推开窗帘迎接明媚春光吧。' },
  { name: '春分', offset: 107014, theme: 'easter', tip: '昼夜平分，春色正好，享受温柔的春日时光。' },
  { name: '清明', offset: 128867, theme: 'easter', tip: '清明时节雨纷纷，踏青赏春，也寄托一份思念。' },
  { name: '谷雨', offset: 150921, theme: 'sakura', tip: '谷雨春光晓，山川黛色青，泡一壶新茶慢享生活。' },
  { name: '立夏', offset: 173149, theme: 'dragonBoat', tip: '立夏万物繁茂，清风拂窗，愿夏日惬意清凉。' },
  { name: '小满', offset: 195551, theme: 'dragonBoat', tip: '小得盈满，恰到好处，愿日常温暖安然。' },
  { name: '芒种', offset: 218072, theme: 'dragonBoat', tip: '芒种忙耕耘，有耕耘必有收获，记得劳逸结合。' },
  { name: '夏至', offset: 240693, theme: 'celebration', tip: '夏至白昼最长，空调微凉、灯光柔和，静享仲夏夜。' },
  { name: '小暑', offset: 263343, theme: 'celebration', tip: '小暑温风至，记得多喝水、注意防暑降温。' },
  { name: '大暑', offset: 285989, theme: 'celebration', tip: '大暑炎炎，屋里清爽宜人，吃块冰西瓜最舒心。' },
  { name: '立秋', offset: 308563, theme: 'thanksgiving', tip: '一叶落知天下秋，立秋贴秋膘，愿晚风清甜。' },
  { name: '处暑', offset: 331033, theme: 'thanksgiving', tip: '处暑出暑，暑气渐消，早晚微凉记得添件薄衫。' },
  { name: '白露', offset: 353350, theme: 'thanksgiving', tip: '白露秋分夜，一夜凉一夜，记得关好窗帘保暖。' },
  { name: '秋分', offset: 375494, theme: 'thanksgiving', tip: '秋分平分秋色，丹桂飘香，愿收获满满欢喜。' },
  { name: '寒露', offset: 397447, theme: 'thanksgiving', tip: '寒露凝霜意，暖灯照归途，泡脚驱寒最舒服。' },
  { name: '霜降', offset: 419210, theme: 'thanksgiving', tip: '霜降柿子红，深秋更添温情，注意防寒保暖。' },
  { name: '立冬', offset: 440795, theme: 'winterSolstice', tip: '立冬补冬，点亮暖色灯光，在家吃顿热腾腾的饭吧。' },
  { name: '小雪', offset: 462224, theme: 'winterSolstice', tip: '小雪初寒，围炉煮茶、陪毛孩子打盹最治愈。' },
  { name: '大雪', offset: 483532, theme: 'winterSolstice', tip: '大雪纷飞季，屋内灯火可亲，岁岁常安暖。' },
  { name: '冬至', offset: 504758, theme: 'winterSolstice', tip: '冬至大如年，人间小团圆，记得吃碗热腾腾的饺子或汤圆哦。' },
];

function solarTermDay(year, index) {
  const ms = 31556925974.7 * (year - 1900) + SOLAR_TERMS[index].offset * 60000 + Date.UTC(1900, 0, 6, 2, 5);
  const d = new Date(ms); // Reference epoch 1900-01-06 02:05 is already UTC+8 Beijing time
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function getSolarTerm(date) {
  const y = date.getFullYear(),
    m = date.getMonth() + 1,
    d = date.getDate();
  for (let i = 0; i < 24; i++) {
    const t = solarTermDay(y, i);
    if (t.month === m && t.day === d) return SOLAR_TERMS[i];
  }
  return null;
}

// Anonymous Gregorian algorithm for Western Easter Sunday.
function easterDate(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function sameYmd(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function shiftDays(date, delta) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
}
function nthWeekday(year, month1, weekday0Sun, n) {
  if (n > 0) {
    const first = new Date(year, month1 - 1, 1).getDay();
    const diff = (weekday0Sun - first + 7) % 7;
    return new Date(year, month1 - 1, 1 + diff + (n - 1) * 7);
  }
  const last = new Date(year, month1, 0);
  const diff = (last.getDay() - weekday0Sun + 7) % 7;
  return new Date(year, month1 - 1, last.getDate() - diff);
}

function getFestivalsForCountry(date, country = 'CN') {
  const y = date.getFullYear(),
    m = date.getMonth() + 1,
    d = date.getDate();
  const list = [];
  const push = (name, category, theme, tip, priority = 50) => {
    if (!list.some((x) => x.name === name)) list.push({ name, category, theme, tip, priority });
  };
  const lunar = solarToLunar(date);
  const term = getSolarTerm(date);
  const easter = easterDate(y);
  const md = `${m}-${d}`;
  const is = (target) => sameYmd(date, target);

  const addCN = () => {
    // Lunar traditional festivals (highest cultural priority)
    if (lunar && !lunar.isLeap) {
      if (lunar.isNewYearsEve) push('除夕', '传统节日', 'springFestival', '辞旧迎新守岁夜，万家灯火共团圆，新年顺遂安康！', 100);
      if (lunar.month === 1 && lunar.day === 1) push('春节', '传统节日', 'springFestival', '新春快乐！张灯结彩迎福来，愿新岁万事胜意、阖家幸福。', 100);
      if (lunar.month === 1 && (lunar.day === 2 || lunar.day === 3)) push(`大年初${lunar.day === 2 ? '二' : '三'}`, '传统节日', 'springFestival', '新春佳节好时光，灯火暖融，祝你福气满满！', 90);
      if (lunar.month === 1 && lunar.day === 5) push('破五迎财神', '传统节日', 'springFestival', '正月初五迎财神，万事兴旺，好运常伴左右！', 72);
      if (lunar.month === 1 && lunar.day === 15) push('元宵节', '传统节日', 'springFestival', '花灯映明月，汤圆甜入心，祝你元宵节团圆美满！', 96);
      if (lunar.month === 2 && lunar.day === 2) push('龙抬头', '传统节日', 'springFestival', '二月二龙抬头，鸿运当头照，一年好兆头！', 72);
      if (lunar.month === 3 && lunar.day === 3) push('上巳节', '传统节日', 'sakura', '三月三春风拂柳，踏青赏花好时节。', 66);
      if (lunar.month === 5 && lunar.day === 5) push('端午节', '传统节日', 'dragonBoat', '粽叶飘香，艾草安康，祝你端午顺遂、百病不侵！', 96);
      if (lunar.month === 7 && lunar.day === 7) push('七夕节', '传统节日', 'valentine', '银汉迢迢暗度，愿有情人温柔相伴、岁岁欢喜。', 90);
      if (lunar.month === 7 && lunar.day === 15) push('中元节', '传统节日', 'midAutumn', '中元思亲，灯火柔和，愿故人安好、生者平安。', 70);
      if (lunar.month === 8 && lunar.day === 15) push('中秋节', '传统节日', 'midAutumn', '但愿人长久，千里共婵娟，祝你中秋团圆、月圆人安！', 98);
      if (lunar.month === 9 && lunar.day === 9) push('重阳节', '传统节日', 'thanksgiving', '九九重阳，登高赏菊，别忘了给家中长辈送去问候！', 92);
      if (lunar.month === 10 && lunar.day === 1) push('寒衣节', '传统节日', 'winterSolstice', '秋深渐寒，寄托思念，也记得给自己添衣保暖。', 65);
      if (lunar.month === 12 && lunar.day === 8) push('腊八节', '传统节日', 'winterSolstice', '过了腊八就是年，一碗热乎乎的腊八粥温暖整个冬天。', 84);
      if (lunar.month === 12 && lunar.day === 23) push('北方小年', '传统节日', 'springFestival', '小年纳福，扫尘迎新，年味越来越浓啦！', 82);
      if (lunar.month === 12 && lunar.day === 24) push('南方小年', '传统节日', 'springFestival', '小年辞灶迎祥瑞，静候除夕团圆夜！', 82);
    }
    // 24 Solar Terms
    if (term) {
      const cat = term.name === '清明' || term.name === '冬至' ? '传统节气' : '二十四节气';
      push(term.name, cat, term.theme, term.tip, term.name === '清明' || term.name === '冬至' ? 92 : 76);
    }
    // Solar / Modern CN holidays
    const fixed = {
      '1-1': ['元旦', '节日', 'celebration', '新年伊始，万象更新，祝你元旦快乐、一路向光！', 94],
      '2-14': ['情人节', '节日', 'valentine', '浪漫情人节，愿生活满怀爱意与温柔。', 80],
      '3-8': ['国际妇女节', '节日', 'sakura', '祝每一位闪闪发光的她节日快乐、自在舒展！', 74],
      '3-12': ['植树节', '节日', 'dragonBoat', '春风添新绿，愿生活如春木向阳生长。', 64],
      '5-1': ['劳动节', '节日', 'celebration', '五一劳动节快乐！好好放松，享受惬意假期。', 86],
      '5-4': ['青年节', '节日', 'celebration', '愿你永远心怀热爱，奔赴下一场山海！', 70],
      '6-1': ['儿童节', '节日', 'celebration', '六一快乐！愿你永葆童心，眼中有星光。', 80],
      '9-10': ['教师节', '节日', 'thanksgiving', '感念师恩，祝所有老师桃李满天下、节日快乐！', 76],
      '10-1': ['国庆节', '节日', 'springFestival', '山河锦绣，家国同庆，祝你国庆假期愉快！', 96],
      '12-24': ['平安夜', '节日', 'christmas', '平安夜灯火温暖，愿你岁岁平安、喜乐常在。', 78],
      '12-25': ['圣诞节', '节日', 'christmas', '圣诞快乐！点亮圣诞树与暖灯，享受浪漫冬夜。', 84],
    };
    if (fixed[md]) push(...fixed[md]);
    if (is(nthWeekday(y, 5, 0, 2))) push('母亲节', '节日', 'valentine', '母亲节快乐！别忘了给妈妈一个温暖的拥抱。', 86);
    if (is(nthWeekday(y, 6, 0, 3))) push('父亲节', '节日', 'thanksgiving', '父亲节快乐！感谢默默守护家人的那份沉稳力量。', 84);
  };

  const addWesternBase = (locale = 'US') => {
    const fixed = {
      '1-1': ['New Year’s Day · 元旦', 'Holiday', 'celebration', 'Happy New Year! Wishing your home warmth, light, and joy.', 96],
      '2-14': ['Valentine’s Day · 情人节', 'Holiday', 'valentine', 'Happy Valentine’s Day! Warm roses and soft lights fill the room.', 88],
      '3-17': ['St. Patrick’s Day · 圣帕特里克节', 'Cultural', 'dragonBoat', 'Happy St. Patrick’s Day! May good luck brighten your home.', 76],
      '4-22': ['Earth Day · 地球日', 'Observance', 'easter', 'Happy Earth Day! Let natural sunlight fill the room.', 68],
      '10-31': ['Halloween · 万圣节', 'Holiday', 'halloween', 'Happy Halloween! Pumpkin lanterns are glowing softly tonight.', 94],
      '12-24': ['Christmas Eve · 平安夜', 'Holiday', 'christmas', 'Merry Christmas Eve! Cozy lights and warm wishes fill your home.', 95],
      '12-25': ['Christmas Day · 圣诞节', 'Holiday', 'christmas', 'Merry Christmas! May the tree lights bring peace and joy.', 100],
      '12-31': ['New Year’s Eve · 跨年夜', 'Holiday', 'celebration', 'Happy New Year’s Eve! Counting down to a bright new year.', 92],
    };
    if (fixed[md]) push(...fixed[md]);
    if (is(easter)) push('Easter Sunday · 复活节', 'Holiday', 'easter', 'Happy Easter! Spring blossoms and pastel eggs brighten the room.', 96);
    if (is(shiftDays(easter, -2))) push('Good Friday · 耶稣受难日', 'Holiday', 'easter', 'Wishing you a peaceful and reflective Good Friday.', 76);
    if (term && ['春分', '夏至', '秋分', '冬至'].includes(term.name)) {
      const enMap = {
        春分: ['Spring Equinox · 春分', 'easter', 'Happy Spring Equinox! Brighter days and fresh blooms arrive.'],
        夏至: ['Summer Solstice · 夏至', 'celebration', 'Happy Summer Solstice! Enjoy the longest sunlit day of the year.'],
        秋分: ['Autumn Equinox · 秋分', 'thanksgiving', 'Happy Autumn Equinox! Golden autumn warmth settles over home.'],
        冬至: ['Winter Solstice · 冬至', 'winterSolstice', 'Happy Winter Solstice! Stay cozy under warm indoor lights tonight.'],
      };
      const [nm, th, tip] = enMap[term.name];
      push(nm, 'Season', th, tip, 78);
    }
    if (locale === 'US') {
      if (is(nthWeekday(y, 1, 1, 3))) push('MLK Day · 马丁·路德·金纪念日', 'Holiday', 'celebration', 'Honoring Martin Luther King Jr. Day.', 72);
      if (is(nthWeekday(y, 2, 1, 3))) push('Presidents’ Day · 总统日', 'Holiday', 'celebration', 'Happy Presidents’ Day weekend!', 68);
      if (is(nthWeekday(y, 5, 0, 2))) push('Mother’s Day · 母亲节', 'Holiday', 'valentine', 'Happy Mother’s Day! Warm wishes to Mom.', 88);
      if (is(nthWeekday(y, 5, 1, -1))) push('Memorial Day · 阵亡将士纪念日', 'Holiday', 'celebration', 'Remembering and honoring on Memorial Day.', 74);
      if (md === '6-19') push('Juneteenth · 六月节', 'Holiday', 'celebration', 'Happy Juneteenth!', 74);
      if (is(nthWeekday(y, 6, 0, 3))) push('Father’s Day · 父亲节', 'Holiday', 'thanksgiving', 'Happy Father’s Day!', 84);
      if (md === '7-4') push('Independence Day · 独立日', 'Holiday', 'celebration', 'Happy Fourth of July! Festive lights sparkle across the house.', 96);
      if (is(nthWeekday(y, 9, 1, 1))) push('Labor Day · 劳工节', 'Holiday', 'celebration', 'Happy Labor Day! Relax and enjoy the long weekend.', 76);
      if (md === '11-11') push('Veterans Day · 退伍军人节', 'Holiday', 'thanksgiving', 'Honoring Veterans Day.', 72);
      if (is(nthWeekday(y, 11, 4, 4))) push('Thanksgiving · 感恩节', 'Holiday', 'thanksgiving', 'Happy Thanksgiving! Grateful for home, family, and cozy feasts.', 98);
    } else if (locale === 'GB') {
      if (md === '1-25') push('Burns Night · 彭斯之夜', 'Cultural', 'winterSolstice', 'Happy Burns Night! Warm evening glow.', 72);
      if (is(shiftDays(easter, -47))) push('Pancake Day · 煎饼日', 'Cultural', 'easter', 'Happy Shrove Tuesday / Pancake Day!', 76);
      if (is(shiftDays(easter, -21))) push('Mothering Sunday · 英国母亲节', 'Holiday', 'valentine', 'Happy Mothering Sunday!', 86);
      if (is(shiftDays(easter, 1))) push('Easter Monday · 复活节星期一', 'Holiday', 'easter', 'Enjoy a relaxing Easter Monday.', 78);
      if (is(nthWeekday(y, 5, 1, 1))) push('Early May Bank Holiday · 五月银行假日', 'Holiday', 'sakura', 'Enjoy the May Bank Holiday!', 74);
      if (is(nthWeekday(y, 6, 0, 3))) push('Father’s Day · 父亲节', 'Holiday', 'thanksgiving', 'Happy Father’s Day!', 84);
      if (md === '11-5') push('Bonfire Night · 篝火之夜', 'Cultural', 'halloween', 'Remember, remember the 5th of November! Cozy glow tonight.', 86);
      if (md === '11-11') push('Remembrance Day · 阵亡将士纪念日', 'Observance', 'thanksgiving', 'Remembering with quiet warmth.', 74);
      if (md === '12-26') push('Boxing Day · 节礼日', 'Holiday', 'christmas', 'Happy Boxing Day! Unwind and enjoy the holiday glow.', 88);
    } else if (locale === 'FR') {
      if (md === '1-6') push('Épiphanie · 主显节', 'Fête', 'winterSolstice', 'Bonne Épiphanie ! Place à la galette des rois.', 78);
      if (md === '2-2') push('Chandeleur · 圣烛节', 'Fête', 'winterSolstice', 'Joyeuse Chandeleur ! C’est le soir des crêpes.', 78);
      if (is(shiftDays(easter, -47))) push('Mardi Gras · 狂欢节', 'Fête', 'celebration', 'Joyeux Mardi Gras !', 80);
      if (md === '5-1') push('Fête du Travail · 劳动节', 'Fête', 'sakura', 'Bon 1er mai ! Que le muguet vous porte bonheur.', 82);
      if (md === '5-8') push('Victoire 1945 · 胜利日', 'Fête', 'celebration', 'Commémoration du 8 mai.', 74);
      if (md === '6-21') push('Fête de la Musique · 音乐节', 'Fête', 'celebration', 'Bonne Fête de la Musique ! Allumez la musique au salon.', 86);
      if (md === '7-14') push('Fête Nationale · 法国国庆节', 'Fête', 'celebration', 'Bonne Fête Nationale du 14 juillet !', 96);
      if (md === '11-1') push('La Toussaint · 诸圣节', 'Fête', 'thanksgiving', 'Douce journée de la Toussaint.', 76);
      if (md === '11-11') push('Armistice · 停战纪念日', 'Fête', 'thanksgiving', 'Commémoration du 11 novembre.', 74);
    } else if (locale === 'DE') {
      if (md === '1-6') push('Heilige Drei Könige · 主显节', 'Feiertag', 'winterSolstice', 'Frohen Dreikönigstag!', 76);
      if (is(shiftDays(easter, -48))) push('Rosenmontag · 玫瑰星期一', 'Brauchtum', 'celebration', 'Helau & Alaaf zum Rosenmontag!', 80);
      if (md === '5-1') push('Tag der Arbeit · 劳动节', 'Feiertag', 'sakura', 'Schönen Maifeiertag!', 80);
      if (is(nthWeekday(y, 5, 0, 2))) push('Muttertag · 母亲节', 'Feiertag', 'valentine', 'Alles Liebe zum Muttertag!', 86);
      if (md === '10-3') push('Tag der Deutschen Einheit · 德国统一日', 'Feiertag', 'celebration', 'Schönen Tag der Deutschen Einheit!', 94);
      if (md === '11-11') push('St. Martin · 圣马丁灯笼节', 'Brauchtum', 'thanksgiving', 'Laterne, Laterne — warmes Licht am Martinstag!', 82);
      if (md === '12-6') push('Nikolaustag · 圣尼古拉斯节', 'Brauchtum', 'christmas', 'Frohen Nikolaustag!', 84);
      if (md === '12-26') push('Zweiter Weihnachtstag · 圣诞节次日', 'Feiertag', 'christmas', 'Frohe Weihnachten!', 88);
    }
  };

  if (country === 'CN') {
    addCN();
  } else if (country === 'US' || country === 'GB' || country === 'FR' || country === 'DE') {
    addWesternBase(country);
  } else if (country === 'JP') {
    const jpFixed = {
      '1-1': ['元日 · 日本新年', '祝日', 'springFestival', 'あけましておめでとうございます！穏やかな一年になりますように。', 100],
      '2-3': ['節分 · 节分', '行事', 'winterSolstice', '鬼は外、福は内！家中に福が訪れますように。', 84],
      '2-11': ['建国記念の日', '祝日', 'celebration', '建国記念の日、穏やかな一日を。', 72],
      '2-14': ['バレンタインデー · 情人节', '行事', 'valentine', 'ハッピーバレンタイン！甘いひとときを。', 82],
      '3-3': ['ひな祭り · 雏祭女儿节', '行事', 'sakura', '桃の節句・ひな祭り。春色の花がお部屋を彩ります。', 92],
      '3-14': ['ホワイトデー · 白色情人节', '行事', 'valentine', '素敵なホワイトデーをお過ごしください。', 74],
      '4-29': ['昭和の日', '祝日', 'sakura', 'ゴールデンウィークの始まり、ゆったり過ごしましょう。', 74],
      '5-3': ['憲法記念日', '祝日', 'celebration', '心地よい春の一日をお楽しみください。', 72],
      '5-4': ['みどりの日', '祝日', 'dragonBoat', '新緑が美しいみどりの日です。', 74],
      '5-5': ['こどもの日 · 端午儿童节', '祝日', 'dragonBoat', 'こどもの日！健やかな成長と笑顔を願って。', 90],
      '7-7': ['七夕 · 日本七夕', '行事', 'valentine', '星に願いを。素敵な七夕の夜をお過ごしください。', 90],
      '8-11': ['山の日', '祝日', 'celebration', '自然の恵みに感謝する山の日です。', 72],
      '8-13': ['お盆 · 盂兰盆节', '行事', 'midAutumn', 'ご先祖様を温かく迎えるお盆の季節です。', 82],
      '8-14': ['お盆 · 盂兰盆节', '行事', 'midAutumn', '穏やかなお盆のひとときを。', 80],
      '8-15': ['お盆 · 盂兰盆节', '行事', 'midAutumn', '優しい灯りとともに過ごすお盆です。', 82],
      '10-31': ['ハロウィン · 万圣节', '行事', 'halloween', 'ハッピーハロウィン！かぼちゃの灯りが揺れています。', 88],
      '11-3': ['文化の日', '祝日', 'thanksgiving', '秋の気配とともに楽しむ文化の日。', 74],
      '11-15': ['七五三', '行事', 'springFestival', '七五三おめでとうございます！健やかな成長をお祝いします。', 84],
      '11-23': ['勤労感謝の日', '祝日', 'thanksgiving', '日々の頑張りに感謝して、ゆっくり休みましょう。', 78],
      '12-24': ['クリスマスイブ · 平安夜', '行事', 'christmas', 'メリークリスマスイブ！温かい灯りで素敵な夜を。', 90],
      '12-25': ['クリスマス · 圣诞节', '行事', 'christmas', 'メリークリスマス！お部屋が華やかな冬色に包まれます。', 94],
      '12-31': ['大晦日 · 除夕跨年', '行事', 'winterSolstice', '良いお年をお迎えください！年越しそばで温まりましょう。', 94],
    };
    if (jpFixed[md]) push(...jpFixed[md]);
    if (is(nthWeekday(y, 1, 1, 2))) push('成人の日 · 成人节', '祝日', 'sakura', '新成人の皆さまおめでとうございます！', 80);
    if (is(nthWeekday(y, 7, 1, 3))) push('海の日 · 海洋日', '祝日', 'celebration', '夏の海の日、爽やかな一日を。', 74);
    if (is(nthWeekday(y, 9, 1, 3))) push('敬老の日 · 敬老日', '祝日', 'thanksgiving', 'いつもありがとう。穏やかな敬老の日を。', 82);
    if (term?.name === '春分') push('春分の日 · 春分', '祝日', 'sakura', '自然をたたえ春を感じる春分の日です。', 86);
    if (term?.name === '秋分') push('秋分の日 · 秋分', '祝日', 'thanksgiving', '爽やかな秋の風を感じる秋分の日です。', 86);
    if (term?.name === '冬至') push('冬至 · 冬至柚子汤', '行事', 'winterSolstice', '冬至の日。ゆず湯とかぼちゃで温かく過ごしましょう。', 88);
    if (lunar && !lunar.isLeap && lunar.month === 8 && lunar.day === 15) push('十五夜 · 中秋赏月', '行事', 'midAutumn', '美しい中秋の名月を眺めながらゆったり過ごしましょう。', 92);
  } else if (country === 'KR') {
    const krFixed = {
      '1-1': ['신정 · 元旦', '공휴일', 'celebration', '새해 복 많이 받으세요!', 94],
      '3-1': ['삼일절 · 三一节', '공휴일', 'celebration', '뜻깊은 삼일절입니다.', 80],
      '5-5': ['어린이날 · 儿童节', '공휴일', 'celebration', '행복하고 즐거운 어린이날 보내세요!', 88],
      '5-8': ['어버이날 · 父母节', '기념일', 'valentine', '부모님께 감사의 마음을 전하는 따뜻한 하루 되세요.', 86],
      '6-6': ['현충일 · 显忠日', '공휴일', 'thanksgiving', '경건하고 평온한 하루 보내세요.', 74],
      '8-15': ['광복절 · 光复节', '공휴일', 'celebration', '광복절입니다. 뜻깊은 하루 보내세요.', 86],
      '10-3': ['개천절 · 开天节', '공휴일', 'thanksgiving', '맑은 가을 하늘과 함께하는 개천절입니다.', 80],
      '10-9': ['한글날 · 韩文日', '공휴일', 'thanksgiving', '아름다운 한글을 기리는 한글날입니다.', 82],
      '11-11': ['빼빼로데이 · 巧克力棒节', '기념일', 'valentine', '달콤한 빼빼로데이 보내세요!', 74],
      '12-25': ['크리스마스 · 圣诞节', '공휴일', 'christmas', '메리 크리스마스! 따뜻한 불빛과 행복한 성탄절 되세요.', 96],
    };
    if (krFixed[md]) push(...krFixed[md]);
    if (lunar && !lunar.isLeap) {
      if (lunar.month === 1 && lunar.day === 1) push('설날 · 韩国春节', '명절', 'springFestival', '새해 복 많이 받으세요! 가족과 따뜻한 설날 보내세요.', 100);
      if (lunar.month === 1 && lunar.day === 15) push('정월대보름 · 元宵', '명절', 'midAutumn', '보름달처럼 둥글고 풍요로운 한 해 되세요.', 86);
      if (lunar.month === 4 && lunar.day === 8) push('부처님 오신 날 · 佛诞节', '공휴일', 'midAutumn', '평온하고 자비로운 연등의 하루 되세요.', 88);
      if (lunar.month === 5 && lunar.day === 5) push('단오 · 端午', '명절', 'dragonBoat', '건강하고 시원한 단오 보내세요.', 82);
      if (lunar.month === 8 && lunar.day === 15) push('추석 · 韩国秋夕', '명절', 'midAutumn', '풍요롭고 따뜻한 한가위 추석 보내세요!', 100);
    }
    if (term?.name === '冬至') push('동지 · 冬至红豆粥', '절기', 'winterSolstice', '동지 팥죽처럼 따뜻하고 평안한 겨울밤 되세요.', 86);
  } else if (country === 'IN') {
    const inFixed = {
      '1-1': ['New Year’s Day · 元旦', 'Holiday', 'celebration', 'Happy New Year! Wishing peace and light.', 92],
      '1-14': ['Makar Sankranti / Pongal · 丰收节', 'Festival', 'thanksgiving', 'Happy Makar Sankranti & Pongal! Warm harvest joy.', 90],
      '1-26': ['Republic Day · 共和国日', 'National', 'celebration', 'Happy Republic Day!', 90],
      '8-15': ['Independence Day · 独立日', 'National', 'celebration', 'Happy Independence Day!', 92],
      '10-2': ['Gandhi Jayanti · 甘地诞辰', 'National', 'thanksgiving', 'Wishing peace and harmony on Gandhi Jayanti.', 82],
      '12-25': ['Christmas · 圣诞节', 'Festival', 'christmas', 'Merry Christmas! Warm festive lights glow at home.', 92],
    };
    if (inFixed[md]) push(...inFixed[md]);
    // Approximate lunisolar dates for Holi & Diwali via lunar calendar phase
    if (lunar && !lunar.isLeap && lunar.month === 2 && lunar.day === 15) {
      push('Holi · 洒红节', 'Festival', 'sakura', 'Happy Holi! May vibrant spring colors brighten your home.', 96);
    }
    if (lunar && !lunar.isLeap && lunar.month === 10 && lunar.day === 1) {
      push('Diwali · 排灯节', 'Festival', 'springFestival', 'Happy Diwali! May rows of warm lamps illuminate your home.', 100);
    }
    if (term?.name === '冬至') push('Winter Solstice · 冬至', 'Season', 'winterSolstice', 'Cozy Winter Solstice greetings!', 76);
  } else {
    // INTL: Global fusion (China + Western highlights)
    addCN();
    addWesternBase('US');
  }

  list.sort((a, b) => b.priority - a.priority);
  return list;
}

function getFestivalState(date = new Date(), country = 'CN', previewTheme = 'auto', previewLabel = '') {
  const safeCountry = Object.hasOwn(FESTIVAL_COUNTRIES, country) ? country : 'CN';
  const todayList = getFestivalsForCountry(date, safeCountry);
  let active = todayList[0] || null;
  let isPreview = false;

  if (previewTheme && previewTheme !== 'auto' && Object.hasOwn(FESTIVAL_THEMES, previewTheme)) {
    const sampleTips = {
      springFestival: '张灯结彩迎新春，红灯笼与暖光装点全屋！',
      christmas: '圣诞树与星光灯串点亮客厅，冬夜温馨浪漫。',
      midAutumn: '花灯高挂、月饼飘香，月色温柔照进家中。',
      winterSolstice: '冬至大如年，餐桌热气腾腾的汤圆与暖灯相伴。',
      halloween: '南瓜灯与星光闪烁，奇幻又温馨的万圣之夜！',
      easter: '春日彩蛋花篮与缤纷彩旗带来满满生机。',
      thanksgiving: '金秋丰收花篮与暖橙烛光，感恩相伴时光。',
      dragonBoat: '青粽礼盘与五彩丝线点缀，端午安康。',
      valentine: '浪漫玫瑰花束与柔粉光晕，满室温柔心意。',
      sakura: '樱花枝瓶插与落樱轻舞，感受温柔春风。',
      celebration: '缤纷庆典彩旗与星光灯串点亮欢乐时光！',
    };
    const cleanLabel = String(previewLabel || '').trim().slice(0, 24);
    active = {
      name: cleanLabel || FESTIVAL_THEMES[previewTheme].label.split('（')[0],
      category: '氛围预览',
      theme: previewTheme,
      tip: sampleTips[previewTheme] || '节日快乐！',
      priority: 999,
    };
    isPreview = true;
  }

  // Find next upcoming festival within 45 days for context / tooltip
  let upcoming = null;
  for (let delta = 1; delta <= 45; delta++) {
    const nextDate = shiftDays(date, delta);
    const items = getFestivalsForCountry(nextDate, safeCountry);
    if (items.length) {
      upcoming = {
        name: items[0].name,
        category: items[0].category,
        daysAway: delta,
        date: `${nextDate.getMonth() + 1}月${nextDate.getDate()}日`,
      };
      break;
    }
  }

  const themeMeta = active ? FESTIVAL_THEMES[active.theme] || FESTIVAL_THEMES.celebration : null;
  return {
    country: safeCountry,
    countryLabel: FESTIVAL_COUNTRIES[safeCountry].short,
    active,
    allToday: todayList,
    theme: active?.theme || '',
    themeMeta,
    isPreview,
    upcoming,
  };
}
