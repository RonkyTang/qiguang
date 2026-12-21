// Centralized roster store for dynamic 3D residents (0..4) and 3D pets (0..4, cats & dogs).
// Persists to SQLite via qiguangConfig (scope: 'roster') with localStorage fallback.
const ROSTER_LIMITS = { residents: 4, pets: 4 };

const RESIDENT_BEDROOMS = {
  master: { label: '主卧', station: 'sleep' },
  guest: { label: '次卧', station: 'sleepGuest' },
  auto: { label: '不限（自动）', station: 'auto' },
};

const RESIDENT_GENDERS = {
  male: { label: '男', shoulder: 1.03, jaw: 0.91, fem: 0 },
  female: { label: '女', shoulder: 0.92, jaw: 0.86, fem: 1 },
  neutral: { label: '中性', shoulder: 0.97, jaw: 0.885, fem: 0.45 },
};

const RESIDENT_BUILDS = {
  slim: { label: '偏瘦', width: 0.86 },
  normal: { label: '标准', width: 1.0 },
  athletic: { label: '健硕', width: 1.09 },
  chubby: { label: '微胖', width: 1.2 },
};

const RESIDENT_HAIR_STYLES = {
  parted: { label: '偏分短发' },
  short: { label: '清爽短发' },
  bob: { label: '齐肩短发' },
  long: { label: '披肩长发' },
  ponytail: { label: '高马尾' },
  bun: { label: '丸子头' },
  buzz: { label: '利落寸头' },
};

const RESIDENT_SKINS = {
  fair: { label: '白皙', rgb: [1.06, 0.88, 0.79], swatch: '#f7d5c2' },
  warm: { label: '自然暖肤', rgb: [1.015, 0.799, 0.685], swatch: '#edc0a3' },
  wheat: { label: '健康小麦', rgb: [0.87, 0.65, 0.50], swatch: '#cf9b76' },
  tan: { label: '阳光古铜', rgb: [0.71, 0.50, 0.37], swatch: '#a87556' },
};

const RESIDENT_OUTFITS = {
  cream: { label: '暖米睡衣', cloth: [1.0, 0.957, 0.863], trim: [0.522, 0.157, 0.259], swatch: '#f5e6c8' },
  navy: { label: '藏青家居', cloth: [0.22, 0.31, 0.47], trim: [0.88, 0.77, 0.56], swatch: '#384f78' },
  sage: { label: '抹茶森绿', cloth: [0.49, 0.64, 0.54], trim: [0.96, 0.94, 0.87], swatch: '#7da38a' },
  rose: { label: '樱花粉绒', cloth: [0.93, 0.72, 0.75], trim: [0.64, 0.29, 0.38], swatch: '#edb8bf' },
  slate: { label: '云灰卫衣', cloth: [0.64, 0.68, 0.74], trim: [0.22, 0.25, 0.33], swatch: '#a3adbd' },
  wine: { label: '酒红针织', cloth: [0.58, 0.22, 0.29], trim: [0.96, 0.89, 0.78], swatch: '#94384a' },
};

const RESIDENT_HAIRS = {
  black: { label: '乌黑', dark: [0.041, 0.036, 0.044], light: [0.133, 0.114, 0.117], swatch: '#1e1c22' },
  chestnut: { label: '栗棕', dark: [0.21, 0.12, 0.08], light: [0.43, 0.27, 0.18], swatch: '#5e3824' },
  honey: { label: '亚麻金', dark: [0.48, 0.36, 0.20], light: [0.76, 0.62, 0.39], swatch: '#b8945a' },
  auburn: { label: '暗酒红', dark: [0.28, 0.09, 0.10], light: [0.52, 0.20, 0.21], swatch: '#75292d' },
  silver: { label: '雾银灰', dark: [0.44, 0.46, 0.52], light: [0.75, 0.77, 0.82], swatch: '#9fa5b3' },
  white: { label: '花白', dark: [0.66, 0.67, 0.71], light: [0.90, 0.90, 0.93], swatch: '#d8dae3' },
};

const RESIDENT_SCALES = {
  petite: { label: '娇小', value: 0.91, height: 158 },
  normal: { label: '标准', value: 1.0, height: 172 },
  tall: { label: '高挑', value: 1.06, height: 185 },
};

function formatDateYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function defaultBirthDateForAge(age = 28, now = new Date()) {
  const safeAge = Math.max(0, Math.min(100, Math.round(Number(age) || 28)));
  return `${now.getFullYear() - safeAge}-05-16`;
}

function sanitizeBirthDate(raw, legacyAge = 28, now = new Date()) {
  const str = typeof raw === 'string' ? raw.trim() : '';
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const y = Number(match[1]),
      m = Number(match[2]),
      d = Number(match[3]);
    const dt = new Date(y, m - 1, d);
    const valid = dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
    if (valid && y >= 1910 && dt.getTime() <= now.getTime() + 86400000) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return defaultBirthDateForAge(legacyAge, now);
}

function residentAge(birthDate, now = new Date()) {
  const match = typeof birthDate === 'string' && birthDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return 28;
  const y = Number(match[1]),
    m = Number(match[2]),
    d = Number(match[3]);
  let age = now.getFullYear() - y;
  const cm = now.getMonth() + 1,
    cd = now.getDate();
  if (cm < m || (cm === m && cd < d)) age -= 1;
  return Math.max(0, Math.min(120, age));
}

function residentBirthdayInfo(birthDate, now = new Date()) {
  const clean = sanitizeBirthDate(birthDate, 28, now);
  const [, , mStr, dStr] = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const month = Number(mStr),
    day = Number(dStr);
  const age = residentAge(clean, now);
  const isToday = now.getMonth() + 1 === month && now.getDate() === day;
  return {
    birthDate: clean,
    age,
    ageGroup: residentAgeGroup(age),
    month,
    day,
    label: `${month}月${day}日`,
    isToday,
  };
}

function residentAgeGroup(age) {
  const n = Math.round(Number(age) || 28);
  if (n <= 12) return '儿童';
  if (n <= 17) return '少年';
  if (n <= 35) return '青年';
  if (n <= 59) return '中年';
  return '长者';
}

const CAT_COATS = {
  bluewhite: {
    label: '蓝白长毛',
    pattern: 0,
    coatA: [0.488, 0.474, 0.53],
    coatB: [1.0, 0.975, 0.929],
    coatC: [0.658, 0.64, 0.68],
    eye: [0.72, 0.786, 0.484],
    swatch: 'linear-gradient(135deg,#7d7987 50%,#faf3e8 50%)',
  },
  orange: {
    label: '大橘虎斑',
    pattern: 1,
    coatA: [0.89, 0.54, 0.24],
    coatB: [0.99, 0.93, 0.82],
    coatC: [0.70, 0.34, 0.12],
    eye: [0.85, 0.69, 0.25],
    swatch: 'linear-gradient(135deg,#e38a3d 55%,#fcecd1 55%)',
  },
  calico: {
    label: '三花团子',
    pattern: 2,
    coatA: [0.90, 0.52, 0.23],
    coatB: [0.99, 0.97, 0.94],
    coatC: [0.21, 0.19, 0.22],
    eye: [0.74, 0.76, 0.34],
    swatch: 'linear-gradient(135deg,#e5853b 34%,#fcf7f0 34% 68%,#353038 68%)',
  },
  ragdoll: {
    label: '布偶重点',
    pattern: 3,
    coatA: [0.42, 0.34, 0.29],
    coatB: [0.98, 0.95, 0.90],
    coatC: [0.68, 0.60, 0.54],
    eye: [0.35, 0.68, 0.96],
    swatch: 'linear-gradient(135deg,#6b574a 45%,#faf2e6 45%)',
  },
  tuxedo: {
    label: '奶牛黑白',
    pattern: 4,
    coatA: [0.16, 0.16, 0.20],
    coatB: [0.98, 0.98, 0.97],
    coatC: [0.28, 0.28, 0.33],
    eye: [0.74, 0.80, 0.38],
    swatch: 'linear-gradient(135deg,#292933 52%,#fafafa 52%)',
  },
  white: {
    label: '纯白仙女',
    pattern: 5,
    coatA: [0.98, 0.97, 0.95],
    coatB: [1.0, 0.99, 0.97],
    coatC: [0.93, 0.91, 0.88],
    eye: [0.45, 0.76, 0.95],
    swatch: '#f7f5f0',
  },
  black: {
    label: '小黑煤球',
    pattern: 6,
    coatA: [0.15, 0.14, 0.18],
    coatB: [0.21, 0.20, 0.25],
    coatC: [0.10, 0.09, 0.13],
    eye: [0.92, 0.76, 0.24],
    swatch: '#26242e',
  },
};

const DOG_COATS = {
  shiba: {
    label: '赤柴黄白',
    pattern: 0,
    coatA: [0.85, 0.56, 0.27],
    coatB: [0.99, 0.95, 0.87],
    coatC: [0.68, 0.40, 0.17],
    eye: [0.28, 0.19, 0.14],
    swatch: 'linear-gradient(135deg,#d98f45 55%,#fcf2de 55%)',
  },
  corgi: {
    label: '柯基三色',
    pattern: 1,
    coatA: [0.84, 0.53, 0.24],
    coatB: [0.99, 0.98, 0.95],
    coatC: [0.20, 0.18, 0.21],
    eye: [0.26, 0.18, 0.13],
    swatch: 'linear-gradient(135deg,#d6873d 38%,#fcfaf2 38% 70%,#332e36 70%)',
  },
  golden: {
    label: '金毛奶油',
    pattern: 2,
    coatA: [0.91, 0.75, 0.48],
    coatB: [0.98, 0.92, 0.78],
    coatC: [0.79, 0.60, 0.34],
    eye: [0.28, 0.19, 0.14],
    swatch: 'linear-gradient(135deg,#e8bf7a 55%,#faebc7 55%)',
  },
  border: {
    label: '边牧黑白',
    pattern: 3,
    coatA: [0.17, 0.17, 0.21],
    coatB: [0.98, 0.98, 0.97],
    coatC: [0.29, 0.29, 0.34],
    eye: [0.36, 0.25, 0.16],
    swatch: 'linear-gradient(135deg,#2b2b36 52%,#fafafa 52%)',
  },
  caramel: {
    label: '焦糖泰迪',
    pattern: 4,
    coatA: [0.66, 0.38, 0.21],
    coatB: [0.78, 0.51, 0.33],
    coatC: [0.49, 0.26, 0.13],
    eye: [0.22, 0.15, 0.12],
    swatch: '#a86136',
  },
};

const PET_SIZES = {
  small: { label: '娇小', value: 0.84 },
  normal: { label: '标准', value: 1.0 },
  chubby: { label: '丰满', value: 1.14 },
};

function defaultRosterData() {
  const birthDate = '1998-05-16';
  return {
    residents: [
      {
        id: 'res-default',
        name: '我',
        gender: 'male',
        birthDate,
        age: residentAge(birthDate),
        height: 174,
        build: 'normal',
        hairStyle: 'parted',
        hair: 'black',
        skin: 'warm',
        outfit: 'cream',
        glasses: true,
        bedroom: 'master',
        scale: 'normal',
        primary: true,
      },
    ],
    pets: [
      { id: 'pet-cancan', name: '灿灿', species: 'cat', coat: 'bluewhite', size: 'normal' },
    ],
  };
}

function sanitizeName(raw, fallback) {
  const clean = String(raw ?? '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 16);
  return clean || fallback;
}

function sanitizeResident(raw, idx = 0) {
  const id = typeof raw?.id === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(raw.id)
    ? raw.id
    : `res-${Date.now().toString(36)}-${idx}`;
  const gender = Object.hasOwn(RESIDENT_GENDERS, raw?.gender) ? raw.gender : 'male';
  const legacyAge = Number.isFinite(Number(raw?.age)) ? Number(raw.age) : 28;
  const birthDate = sanitizeBirthDate(raw?.birthDate, legacyAge);
  const age = residentAge(birthDate);
  const legacyScale = Object.hasOwn(RESIDENT_SCALES, raw?.scale) ? raw.scale : 'normal';
  const rawHeight = Number(raw?.height);
  const height = Number.isFinite(rawHeight)
    ? Math.max(100, Math.min(205, Math.round(rawHeight)))
    : RESIDENT_SCALES[legacyScale].height;
  const build = Object.hasOwn(RESIDENT_BUILDS, raw?.build) ? raw.build : 'normal';
  const hairStyle = Object.hasOwn(RESIDENT_HAIR_STYLES, raw?.hairStyle) ? raw.hairStyle : 'parted';
  const outfit = Object.hasOwn(RESIDENT_OUTFITS, raw?.outfit) ? raw.outfit : 'cream';
  const hair = Object.hasOwn(RESIDENT_HAIRS, raw?.hair) ? raw.hair : 'black';
  const skin = Object.hasOwn(RESIDENT_SKINS, raw?.skin) ? raw.skin : 'warm';
  const bedroom = Object.hasOwn(RESIDENT_BEDROOMS, raw?.bedroom) ? raw.bedroom : idx === 0 ? 'master' : 'guest';
  const scale = height < 163 ? 'petite' : height > 180 ? 'tall' : 'normal';
  return {
    id,
    name: sanitizeName(raw?.name, idx === 0 ? '我' : `家人${idx + 1}`),
    gender,
    birthDate,
    age,
    height,
    build,
    hairStyle,
    hair,
    skin,
    outfit,
    glasses: typeof raw?.glasses === 'boolean' ? raw.glasses : true,
    bedroom,
    scale,
    primary: !!raw?.primary,
  };
}

function sanitizePet(raw, idx = 0) {
  const id = typeof raw?.id === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(raw.id)
    ? raw.id
    : `pet-${Date.now().toString(36)}-${idx}`;
  const species = raw?.species === 'dog' ? 'dog' : 'cat';
  const coats = species === 'dog' ? DOG_COATS : CAT_COATS;
  const fallbackCoat = species === 'dog' ? 'shiba' : 'bluewhite';
  const coat = Object.hasOwn(coats, raw?.coat) ? raw.coat : fallbackCoat;
  const size = Object.hasOwn(PET_SIZES, raw?.size) ? raw.size : 'normal';
  return {
    id,
    name: sanitizeName(raw?.name, species === 'dog' ? `小狗${idx + 1}` : idx === 0 ? '灿灿' : `小猫${idx + 1}`),
    species,
    coat,
    size,
  };
}

function sanitizeRoster(raw) {
  if (!raw || typeof raw !== 'object' || (!Array.isArray(raw.residents) && !Array.isArray(raw.pets))) {
    return defaultRosterData();
  }
  const seenRes = new Set();
  const residents = (Array.isArray(raw.residents) ? raw.residents : [])
    .slice(0, ROSTER_LIMITS.residents)
    .map((r, i) => sanitizeResident(r, i))
    .filter((r) => {
      if (seenRes.has(r.id)) return false;
      seenRes.add(r.id);
      return true;
    });
  if (residents.length) {
    let foundPrimary = false;
    for (const r of residents) {
      if (r.primary && !foundPrimary) foundPrimary = true;
      else r.primary = false;
    }
    if (!foundPrimary) residents[0].primary = true;
  }

  const seenPet = new Set();
  const pets = (Array.isArray(raw.pets) ? raw.pets : [])
    .slice(0, ROSTER_LIMITS.pets)
    .map((p, i) => sanitizePet(p, i))
    .filter((p) => {
      if (seenPet.has(p.id)) return false;
      seenPet.add(p.id);
      return true;
    });
  return { residents, pets };
}

function residentAppearance(item) {
  const outfit = RESIDENT_OUTFITS[item?.outfit] || RESIDENT_OUTFITS.cream;
  const hair = RESIDENT_HAIRS[item?.hair] || RESIDENT_HAIRS.black;
  const skin = RESIDENT_SKINS[item?.skin] || RESIDENT_SKINS.warm;
  const gender = RESIDENT_GENDERS[item?.gender] || RESIDENT_GENDERS.male;
  const build = RESIDENT_BUILDS[item?.build] || RESIDENT_BUILDS.normal;
  const hairStyle = Object.hasOwn(RESIDENT_HAIR_STYLES, item?.hairStyle) ? item.hairStyle : 'parted';
  const age = item?.birthDate
    ? residentAge(item.birthDate)
    : Number.isFinite(Number(item?.age))
      ? Math.max(0, Math.min(120, Math.round(Number(item.age))))
      : 28;
  const rawHeight = Number(item?.height);
  const heightCm = Number.isFinite(rawHeight)
    ? Math.max(100, Math.min(205, rawHeight))
    : (RESIDENT_SCALES[item?.scale] || RESIDENT_SCALES.normal).height;
  const scale = heightCm / 172;
  const childFactor = Math.max(0, Math.min(1, (14 - age) / 10));
  const elderFactor = Math.max(0, Math.min(1, (age - 50) / 35));
  const widthScale = build.width * gender.shoulder * (1 - 0.07 * childFactor);
  const headScale = 1 + 0.16 * childFactor - 0.03 * Math.max(0, (heightCm - 175) / 30);
  return {
    cloth: outfit.cloth,
    trim: outfit.trim,
    hairDark: hair.dark,
    hairLight: hair.light,
    hairStyle,
    skinTint: skin.rgb,
    glasses: item?.glasses !== false,
    scale,
    widthScale,
    headScale,
    fem: gender.fem,
    jawWidth: gender.jaw * (1 + 0.06 * childFactor),
    childFactor,
    elderFactor,
    age,
    height: heightCm,
    gender: item?.gender || 'male',
  };
}

function petAppearance(item) {
  const species = item?.species === 'dog' ? 'dog' : 'cat';
  const map = species === 'dog' ? DOG_COATS : CAT_COATS;
  const coat = map[item?.coat] || (species === 'dog' ? DOG_COATS.shiba : CAT_COATS.bluewhite);
  const scale = (PET_SIZES[item?.size] || PET_SIZES.normal).value;
  return {
    species,
    speciesId: species === 'dog' ? 1 : 0,
    pattern: coat.pattern,
    coatA: coat.coatA,
    coatB: coat.coatB,
    coatC: coat.coatC,
    eye: coat.eye,
    scale,
  };
}

function createRosterStore(configAdapter = typeof qiguangConfig !== 'undefined' ? qiguangConfig : null) {
  let state = defaultRosterData();
  const listeners = new Set();
  let seq = 0;

  const clone = () => ({
    residents: state.residents.map((r) => ({ ...r })),
    pets: state.pets.map((p) => ({ ...p })),
  });

  function notify() {
    const snap = clone();
    for (const fn of listeners) {
      try { fn(snap); } catch {}
    }
  }

  async function persist() {
    if (configAdapter?.save) {
      try {
        const saved = await configAdapter.save('roster', clone());
        if (saved && (Array.isArray(saved.residents) || Array.isArray(saved.pets))) {
          state = sanitizeRoster(saved);
        }
      } catch {}
    }
    notify();
    return clone();
  }

  const readyPromise = configAdapter?.load
    ? configAdapter
        .load('roster', null)
        .then((saved) => {
          if (saved && (Array.isArray(saved.residents) || Array.isArray(saved.pets))) {
            state = sanitizeRoster(saved);
            notify();
          }
          return clone();
        })
        .catch(() => clone())
    : Promise.resolve(clone());

  function nextId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${(++seq).toString(36)}`;
  }

  async function addResident(input = {}) {
    if (state.residents.length >= ROSTER_LIMITS.residents) {
      throw new Error(`最多支持 ${ROSTER_LIMITS.residents} 位人物。`);
    }
    const name = sanitizeName(input.name, '');
    if (!name) throw new Error('请输入人物名称。');
    const item = sanitizeResident(
      { ...input, id: nextId('res'), name, primary: state.residents.length === 0 },
      state.residents.length,
    );
    state = sanitizeRoster({ residents: [...state.residents, item], pets: state.pets });
    await persist();
    return { ...item };
  }

  async function updateResident(id, patch = {}) {
    const idx = state.residents.findIndex((r) => r.id === id);
    if (idx < 0) throw new Error('未找到该人物。');
    const current = state.residents[idx];
    const name = patch.name !== undefined ? sanitizeName(patch.name, '') : current.name;
    if (!name) throw new Error('人物名称不能为空。');
    const next = sanitizeResident({ ...current, ...patch, id: current.id, name, primary: current.primary }, idx);
    const list = state.residents.slice();
    list[idx] = next;
    state = sanitizeRoster({ residents: list, pets: state.pets });
    await persist();
    return { ...next };
  }

  async function removeResident(id) {
    const list = state.residents.filter((r) => r.id !== id);
    if (list.length === state.residents.length) return clone();
    state = sanitizeRoster({ residents: list, pets: state.pets });
    return persist();
  }

  async function addPet(input = {}) {
    if (state.pets.length >= ROSTER_LIMITS.pets) {
      throw new Error(`最多支持 ${ROSTER_LIMITS.pets} 只宠物。`);
    }
    const name = sanitizeName(input.name, '');
    if (!name) throw new Error('请输入宠物名称。');
    const item = sanitizePet({ ...input, id: nextId('pet'), name }, state.pets.length);
    state = sanitizeRoster({ residents: state.residents, pets: [...state.pets, item] });
    await persist();
    return { ...item };
  }

  async function updatePet(id, patch = {}) {
    const idx = state.pets.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error('未找到该宠物。');
    const current = state.pets[idx];
    const name = patch.name !== undefined ? sanitizeName(patch.name, '') : current.name;
    if (!name) throw new Error('宠物名称不能为空。');
    const next = sanitizePet({ ...current, ...patch, id: current.id, name }, idx);
    const list = state.pets.slice();
    list[idx] = next;
    state = sanitizeRoster({ residents: state.residents, pets: list });
    await persist();
    return { ...next };
  }

  async function removePet(id) {
    const list = state.pets.filter((p) => p.id !== id);
    if (list.length === state.pets.length) return clone();
    state = sanitizeRoster({ residents: state.residents, pets: list });
    return persist();
  }

  async function resetDefaults() {
    state = defaultRosterData();
    return persist();
  }

  async function resetResidents() {
    state = sanitizeRoster({ residents: defaultRosterData().residents, pets: state.pets });
    return persist();
  }

  async function resetPets() {
    state = sanitizeRoster({ residents: state.residents, pets: defaultRosterData().pets });
    return persist();
  }

  return {
    get state() {
      return clone();
    },
    get residents() {
      return state.residents.map((r) => ({ ...r }));
    },
    get pets() {
      return state.pets.map((p) => ({ ...p }));
    },
    ready: () => readyPromise,
    subscribe(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    },
    addResident,
    updateResident,
    removeResident,
    addPet,
    updatePet,
    removePet,
    resetDefaults,
    resetResidents,
    resetPets,
  };
}

const rosterStore = createRosterStore();
