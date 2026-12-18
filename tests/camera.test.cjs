const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8');
const noop = () => {};
function element() {
  const classes = new Set();
  return {
    classList: {
      toggle(key, on) { if (on) classes.add(key); else classes.delete(key); },
      contains(key) { return classes.has(key); },
      add: noop,
      remove: noop,
    },
    setAttribute: noop,
    addEventListener: noop,
    insertAdjacentHTML: noop,
    querySelector: () => element(),
    querySelectorAll: () => [],
    animate: noop,
    append: noop,
    style: { setProperty: noop },
  };
}
function preferences(saved, unavailable = false) {
  let stored = saved && JSON.stringify(saved);
  let html = '';
  const elements = new Map();
  const $ = (key) => {
    if (!elements.has(key)) {
      const el = element();
      el.insertAdjacentHTML = (_, text) => { html += text; };
      elements.set(key, el);
    }
    return elements.get(key);
  };
  const document = {
    body: element(), addEventListener: noop, createElement: element,
  };
  document.body.insertAdjacentHTML = (_, text) => { html += text; };
  const localStorage = {
    getItem() { if (unavailable) throw Error('storage blocked'); return stored || null; },
    setItem(_, text) { if (unavailable) throw Error('storage blocked'); stored = text; },
  };
  const ui = new Function('$', 'document', 'window', 'localStorage', 'icon', 'ac', 'camera',
    read('resident-ui.js') + '\nreturn createResidentUI();')(
    $, document, { addEventListener: noop }, localStorage, () => '', null, null,
  );
  assert.equal(ui.prefs.follow, 'manual');
  ui.prefs.follow = 'task';
  assert.equal(ui.prefs.follow, 'manual');
  ui.prefs.follow = 'magic';
  assert.equal(ui.prefs.follow, 'manual');
  assert(!html.includes('data-pref="follow"'));
  assert(html.includes('设备任务和全屋彩蛋不会改变当前镜头'));
  if (saved && !unavailable) {
    assert.equal(JSON.parse(stored).follow, 'manual');
    for (const key of ['auto', 'speed', 'sound', 'volume'])
      if (key in saved) assert.equal(ui.prefs[key], saved[key]);
  }
}
preferences(null);
preferences({ follow: 'task', auto: false, speed: 2.3, sound: false, volume: 0.19 });
preferences({ follow: 'magic', auto: false });
preferences({ follow: 'manual' });
preferences(null, true);
console.log('PASS default/manual preferences, legacy migration, preserved settings, blocked storage');

for (const legacy of ['task', 'magic', 'manual']) {
  const scene = element();
  const life = {
    s: { t: 0, x: 4, y: 5, z: 0, angle: 0, action: 'idle', weight: 0, room: '客厅' },
    busy: false, magic: false, phase: 'idle', info: {},
  };
  let leaves = 0;
  const kitty = { focus: false, leave() { leaves++; this.focus = false; } };
  const ui = { prefs: { follow: legacy }, setFocused: noop, project: noop };
  const view = new Function('$', 'document', 'reduced', 'review', 'tour',
    read('resident-view.js') + '\nreturn createResidentView;')(
    () => element(), { body: element(), addEventListener: noop }, true, null, null,
  )(scene, { vertices: new Uint8Array(0), indices: [], draws: Array(8).fill([0]) },
    life, kitty, ui, noop);
  const lens = () => { life.s.t += 0.016; return view.lens(1216, 806, [4, 5, 1.6]); };
  for (const action of ['walk', 'knock', 'press', 'pullClose', 'pullOpen', 'spin', 'conductClose']) {
    Object.assign(life, { busy: true, magic: true, phase: 'gesture' });
    Object.assign(life.s, { action, switchIds: [1], u: 0.95 });
    assert.equal(lens(), null, `${legacy}/${action}`);
    assert.equal(view.active, false);
  }
  assert.equal(leaves, 0);
  life.magic = false;
  view.toggle();
  const first = lens();
  assert(first.resident && view.manual && view.active);
  assert.equal(leaves, 1);
  for (const action of ['press', 'pullOpen', 'pullClose', 'knock', 'spin', 'conductClose']) {
    Object.assign(life.s, { action, angle: 2.7, switchIds: [8], rod: true });
    life.magic = ['spin', 'conductClose'].includes(action);
    const shot = lens();
    assert.equal(shot.a, first.a, `tracking angle changed on ${action}`);
    assert(!shot.overview);
  }
  view.drag(0.31, 0.08, 1.2);
  const rotated = lens();
  assert(Math.abs(rotated.a - first.a + 0.31) < 1e-10);
  life.s.action = 'press';
  assert.equal(lens().a, rotated.a);
  view.dismiss();
  assert.equal(lens(), null);
  kitty.focus = true;
  assert.equal(lens(), null);
  assert.equal(leaves, 1);
}
console.log('PASS legacy-independent lenses, manual find, persistent tracking angle, no action inserts');
