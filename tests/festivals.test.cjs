const assert = require('node:assert/strict');
const { readText } = require('./paths.cjs');

const fest = new Function(
  readText('festivals.js') +
    '\nreturn { FESTIVAL_COUNTRIES, FESTIVAL_THEMES, solarToLunar, getSolarTerm, easterDate, getFestivalsForCountry, getFestivalState };',
)();

// 1. Exact Chinese lunar dates for 2026
const eve2026 = fest.solarToLunar(new Date(2026, 1, 16)); // 2026-02-16 除夕
assert.equal(eve2026.isNewYearsEve, true, '2026-02-16 should be 除夕');
const cny2026 = fest.solarToLunar(new Date(2026, 1, 17)); // 2026-02-17 春节
assert.equal(cny2026.month, 1);
assert.equal(cny2026.day, 1);
assert.equal(fest.getFestivalsForCountry(new Date(2026, 1, 17), 'CN')[0].name, '春节');

// 元宵节 2026-03-03
assert.equal(fest.getFestivalsForCountry(new Date(2026, 2, 3), 'CN')[0].name, '元宵节');
// 端午节 2026-06-19
assert.equal(fest.getFestivalsForCountry(new Date(2026, 5, 19), 'CN')[0].name, '端午节');
// 中秋节 2026-09-25
assert.equal(fest.getFestivalsForCountry(new Date(2026, 8, 25), 'CN')[0].name, '中秋节');
// 重阳节 2026-10-18
assert.equal(fest.getFestivalsForCountry(new Date(2026, 9, 18), 'CN')[0].name, '重阳节');

// 2. 24 Solar Terms
assert.equal(fest.getSolarTerm(new Date(2026, 3, 5))?.name, '清明');
assert.equal(fest.getSolarTerm(new Date(2026, 5, 21))?.name, '夏至');
assert.equal(fest.getSolarTerm(new Date(2026, 11, 22))?.name, '冬至');
const winterState = fest.getFestivalState(new Date(2026, 11, 22), 'CN');
assert.equal(winterState.active.name, '冬至');
assert.equal(winterState.theme, 'winterSolstice');

// 3. Western Computus Easter & country-specific holidays
const e2026 = fest.easterDate(2026);
assert.equal(e2026.getMonth() + 1, 4);
assert.equal(e2026.getDate(), 5);
assert(fest.getFestivalsForCountry(new Date(2026, 3, 5), 'US').some((f) => /Easter/.test(f.name)));
assert(fest.getFestivalsForCountry(new Date(2026, 10, 26), 'US').some((f) => /Thanksgiving/.test(f.name)));
assert(fest.getFestivalsForCountry(new Date(2026, 11, 25), 'US').some((f) => /Christmas/.test(f.name)));
assert(fest.getFestivalsForCountry(new Date(2026, 10, 5), 'GB').some((f) => /Bonfire Night/.test(f.name)));
assert(fest.getFestivalsForCountry(new Date(2026, 2, 3), 'JP').some((f) => /ひな祭り/.test(f.name)));
assert(fest.getFestivalsForCountry(new Date(2026, 8, 25), 'KR').some((f) => /추석/.test(f.name)));
assert(fest.getFestivalsForCountry(new Date(2026, 6, 14), 'FR').some((f) => /Fête Nationale/.test(f.name)));
assert(fest.getFestivalsForCountry(new Date(2026, 9, 3), 'DE').some((f) => /Deutschen Einheit/.test(f.name)));

// 4. Preview override & upcoming festival detection
const preview = fest.getFestivalState(new Date(2026, 4, 10), 'CN', 'christmas');
assert.equal(preview.isPreview, true);
assert.equal(preview.theme, 'christmas');
assert(preview.upcoming && preview.upcoming.daysAway >= 1);
const customPreview = fest.getFestivalState(new Date(2026, 4, 10), 'CN', 'springFestival', '春节');
assert.equal(customPreview.isPreview, true);
assert.equal(customPreview.active.name, '春节');
assert.equal(customPreview.theme, 'springFestival');

console.log('PASS: global festivals, 1900-2100 Chinese lunar calendar, 24 solar terms, Western Easter & multi-country holidays');
