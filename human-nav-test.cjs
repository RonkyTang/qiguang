// node work/live/human-nav-test.cjs — no WebGL, DOM, or generated HTML required.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { gunzipSync } = require('node:zlib');
const read = name => readFileSync(join(__dirname, name));
const source = read('orbit.js').toString();
const unpack = new Function(source.slice(source.indexOf('async function unpack('),
  source.indexOf('const packed =')) + '\nreturn unpack')();
const createHumanNav = new Function(read('human-nav.js') + '\nreturn createHumanNav')();
const catClearance = new Function(read('cat.js') + '\nreturn catClearance')();
const groups = new Function(read('engine.js') + '\nreturn zoneIds')();
const compressed = read('model.gz'), raw = gunzipSync(compressed);
const { min, max, hypot, sin, cos, PI } = Math;
const xy = p => [p.x, p.y];
const lerp = (a, b, t) => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });

// Use dimensions in the original bake, NOT the planner's triangle grouping.
// Bound every fitted surface in unpack's final world coordinates, including
// swung doors, overhead clothes and glass. Draw 16 is the cut plane.
assert.equal(raw.readUInt32LE(0), 0x51334733);
assert.equal(raw.readUInt32LE(8), 17);
const end = raw.readUInt32LE(16 + 15 * 4);
function patches(model, visit) {
  const data = new Uint16Array(model.vertices.buffer, model.vertices.byteOffset, model.vertices.byteLength / 2);
  let v = 0;
  for (let id = 0; id < end; id++) {
    const pos = 16 + 4 * (17 + id);
    const next = v + raw.readUInt16LE(pos) * raw.readUInt16LE(pos + 2);
    visit(id, data, v * 20, next * 20);
    v = next;
  }
  assert.equal(v, model.indices[model.draws[16][0] / 4]);
}
function geometry(model) {
  const faces = [];
  patches(model, (id, data, start, stop) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = start; i < stop; i += 20) for (let k = 0; k < 3; k++) {
      const m = (data[i + k] - 5000) / 5000;
      lo[k] = min(lo[k], m); hi[k] = max(hi[k], m);
    }
    if (hi[2] > 0) faces.push({ lo, hi, id });
  });
  return faces;
}
const sills = [[3.885, 5.0225, 4.755, 5.1775], [3.5625, 5.212, 3.7175, 6.12],
  [4.08, 6.1725, 4.89, 6.3275]];
const obstacles = faces => faces.filter(({ lo, hi }) => lo[2] <= 1.93 && !(hi[2] <= .024 &&
  sills.some(([l, t, r, b]) => lo[0] >= l - .001 && lo[1] >= t - .001 && hi[0] <= r + .001 && hi[1] <= b + .001)))
  .concat([
    { lo: [5.09, .10], hi: [8.03, .27], id: 'living drapes' },
    { lo: [1.98, 1.16], hi: [4.86, 1.37], id: 'main drapes' },
    { lo: [.24, 4.46], hi: [1.69, 4.64], id: 'small drapes' },
  ]);

// Continuous segment vs. box, also used to check hand/rod sightlines in 3D.
function intersects(a, b, { lo, hi }, padding = 0) {
  let enter = 0, leave = 1;
  for (let i = 0; i < a.length; i++) {
    const d = b[i] - a[i], left = lo[i] - padding - a[i], right = hi[i] + padding - a[i];
    if (!d) {
      if (left > 0 || right < 0) return false;
    } else {
      enter = max(enter, (d > 0 ? left : right) / d);
      leave = min(leave, (d > 0 ? right : left) / d);
      if (leave < enter) return false;
    }
  }
  return true;
}
function pointGap(p, { lo, hi }) {
  return hypot(...p.map((x, i) => max(lo[i] - x, 0, x - hi[i])));
}
// For disjoint segments and rectangles, a closest pair includes either a
// segment endpoint or a rectangle corner. No frame/sample-rate assumption.
function gap(a, b, box) {
  const { lo, hi } = box;
  if (intersects(xy(a), xy(b), box)) return 0;
  let distance = min(pointGap(xy(a), box), pointGap(xy(b), box));
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
  if (len2) for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) {
    const t = ((x - a.x) * dx + (y - a.y) * dy) / len2;
    if (t > 0 && t < 1) distance = min(distance, hypot(x - a.x - t * dx, y - a.y - t * dy));
  }
  return distance;
}
function routes(nav, faces) {
  const { stations: S, route, room, floor } = nav, solids = obstacles(faces);
  const keys = Object.keys(S), segments = new Map();
  let closest = 1, trips = 0;
  function segment(a, b) {
    const key = [xy(a).join(','), xy(b).join(',')].sort().join(':');
    if (segments.has(key)) return;
    segments.set(key, [a, b]);
    const l = min(a.x, b.x) - .5, r = max(a.x, b.x) + .5;
    const t = min(a.y, b.y) - .5, bottom = max(a.y, b.y) + .5;
    for (const box of solids) {
      if (box.lo[0] > r || box.hi[0] < l || box.lo[1] > bottom || box.hi[1] < t) continue;
      const d = gap(a, b, box);
      if (d < .25) assert.fail(`${key}: ${d} m from patch ${box.id} [${box.lo}]..[${box.hi}]`);
      closest = min(closest, d);
    }
  }
  const inMom = p => room(p.x, p.y) === '次卧';
  function check(a, key) {
    trips++;
    const goal = S[key], points = route(a.x, a.y, key);
    assert(Array.isArray(points), `no route from ${xy(a)} to ${key}`);
    assert.deepEqual(xy(points.at(-1) || a), xy(goal));
    const initial = inMom(a), entering = !initial && inMom(goal);
    let knocked = false, inside = inMom(a), crossings = 0;
    for (const b of points) {
      assert(Number.isFinite(b.x) && Number.isFinite(b.y) && b.x > 0 && b.y > 0 && b.x < 8.1 && b.y < 10.4);
      assert.notDeepEqual(xy(a), xy(b), `zero step to ${key}`);
      segment(a, b);
      // Split at every room boundary to catch even a brief unauthorised entry.
      const cuts = [0, 1, ...[1.85, 2.69, 3.64, 5].map(x => (x - a.x) / (b.x - a.x)),
        ...[5.1, 6.25, 8.1].map(y => (y - a.y) / (b.y - a.y))]
        .filter(t => t >= 0 && t <= 1).sort((u, v) => u - v);
      for (let i = 1; i <= cuts.length; i++) {
        const p = i === cuts.length ? b : lerp(a, b, (cuts[i - 1] + cuts[i]) / 2);
        if (inMom(p) !== inside) {
          inside = !inside;
          crossings++;
          if (inside) assert(entering && knocked, `premature entry en route to ${key}`);
        }
      }
      if (b.knock) {
        assert.equal(b.knock, true);
        assert(entering && !knocked && !inside);
        assert.deepEqual(xy(b), xy(S.knock));
        knocked = true;
      }
      a = b;
    }
    assert.equal(knocked, entering);
    assert.equal(crossings, Number(inMom(goal) !== initial));
  }
  for (const p of Object.values(S)) {
    assert.equal(floor(p.x, p.y), 0);
    assert.equal(room(p.x, p.y), p.room);
    assert(Number.isFinite(p.angle));
    segment(p, p);
    for (const key of keys) check(p, key);
  }
  // Interrupt in both directions at each distinct link, including the sill
  // before/after permission, and issue every possible replacement command.
  for (const [a, b] of [...segments.values()]) {
    if (a.x === b.x && a.y === b.y) continue;
    for (const t of [.001, .19, .5, .81, .999]) for (const key of keys) check(lerp(a, b, t), key);
  }
  for (const x of [3.6399, 3.64, 3.6401]) for (const key of keys) check({ x, y: 5.62 }, key);
  for (const [x, y] of [[5.6, 3], [7.7, 3], [5.9, 7.2], [4.29, 3], [-2, 0], [NaN, 1]])
    assert.equal(route(x, y, 'home'), null, `invalid start ${x},${y}`);
  assert.equal(route(S.home.x, S.home.y, 'unknown'), null);
  console.log(`${keys.length} stations, ${trips} routes, ${segments.size} unique segments: min centre clearance ${closest.toFixed(4)} m`);
}

function interactions(nav, faces, model) {
  const { stations: S, floor, room } = nav;
  const expected = {
    客厅: 'home play sofa tv clean light0 light6', 过道: 'exit knock',
    卫生间: 'groom light4 light9', 次卧: 'light2 curtain2', 主卧: 'sleep light1 light7 curtain1',
    厨房: 'drink light3', 玄关: 'light8', 餐区: 'eat', 阳台: 'light5 computer curtain0 laundry',
  };
  for (const [name, keys] of Object.entries(expected)) for (const key of keys.split(' ')) {
    assert.equal(S[key]?.room, name, key);
    for (const p of [S[key].seat, S[key].target]) if (p) assert(p.length === 3 && p.every(Number.isFinite));
  }
  assert.deepEqual(xy(S.home), [6.8, 2.95]);
  assert.deepEqual(S.home, S.play);
  assert.equal(S.home.angle, PI / 2);
  const cat = catClearance(model);
  assert(cat(6.80, 3.42) >= .28);
  for (let i = 0; i < 360; i++) {
    const a = PI * i / 180;
    assert(cat(6.80 + .324 * cos(a), 2.95 + .324 * sin(a)) >= .25, `spin at ${i}°`);
  }
  assert.equal(room(3.63, 5.67), '次卧');
  assert.equal(room(3.65, 5.67), '过道');
  assert.equal(room(1.15, 4.7), '次卧');
  for (const [x, y, dx, dy] of [[3.64, 5.67, 1, 0], [4.32, 5.10, 0, 1], [4.48, 6.25, 0, 1]]) {
    for (const sign of [-1, 1]) {
      const height = t => floor(x + sign * t * dx, y + sign * t * dy);
      assert.equal(height(0), .024);
      assert.equal(height(.077), .024);
      assert(height(.13) > 0 && height(.13) < .024);
      assert.equal(height(.21), 0);
    }
  }
  assert.equal(floor(6.8, 5.1), 0);
  assert.equal(floor(3.64, 3.8), 0);
  const supported = (point, tolerance) => faces.some(p => pointGap(point, p) <= tolerance);
  const visible = (from, to, radius, label) => {
    const hit = faces.find(p => intersects(from, to, p, radius));
    assert(!hit, `${label}: blocked by patch ${hit?.id} [${hit?.lo}]..[${hit?.hi}]`);
  };
  const plates = new Set();
  for (const ids of groups) {
    const p = S['light' + ids[0]], [x, y, z] = p.target, a = p.wallAngle;
    for (const id of ids) assert.deepEqual(S['light' + id], p);
    plates.add(p.target.join(','));
    const reach = hypot(x - p.x, y - p.y);
    assert(reach > .35 && reach < .59);
    assert(((x - p.x) * cos(p.angle) + (y - p.y) * sin(p.angle)) / reach > .94);
    // The entire plate must be backed by a wall, not by empty doorway.
    for (const offset of [-1, 1]) for (const dz of [-.06, .06]) {
      const t = offset * (.039 * ids.length + .014);
      assert(supported([x - t * sin(a) + .013 * cos(a), y + t * cos(a) + .013 * sin(a), z + dz], .002),
        `floating switch ${ids}`);
    }
    visible([p.x, p.y, 1.46], p.target, .006, `switch ${ids}`);
  }
  assert.equal(plates.size, 7);
  const k = S.knock;
  assert(k.x > 3.724 && k.x < 4.3 && k.y > 5.25 && k.y < 6.08);
  assert(supported(k.target, .001));
  assert(hypot(k.target[0] - k.x, k.target[1] - k.y) < .55);
  visible([k.x, k.y, 1.32], k.target, 0, 'knock');
  for (const key of ['computer', 'groom', 'laundry']) assert(supported(S[key].target, .002), key);
  for (const key of ['computer', 'eat', 'tv', 'sleep', 'sofa']) {
    const p = S[key];
    assert(supported(p.seat, key === 'sleep' ? .04 : .002), key);
    assert(hypot(p.x - p.seat[0], p.y - p.seat[1]) > .4, `standing inside ${key}`);
  }
  assert.equal(S.sleep.angle, 0);
  assert.equal(S.sofa.angle, PI / 2);
  for (const key of ['sofa', 'sleep']) {
    const { angle, seat: [x, y, z] } = S[key];
    for (const d of [-.75, 0, .75]) assert(supported([x + d * cos(angle), y + d * sin(angle), z], .04));
  }
  const tracks = [[6.558, .184, 1.456, .408], [3.418, 1.244, 1.414, .417], [.966, 4.549, .703, .194]];
  for (const [i, [cx, cy, half, gather]] of tracks.entries()) {
    const p = S['curtain' + i];
    assert(supported(p.target, .002), `rail ${i}`);
    assert.equal(p.target[1], cy);
    assert(Math.abs(p.target[0] - cx) <= half);
    // Sweep the actual resident-life.js hand and tip, not a ray up to the ceiling.
    for (let step = 0; step <= 40; step++) {
      const q = step / 40, x = cx + Math.sign(p.x - cx) * (half - gather) * q;
      const hand = [p.x + .356 * cos(p.angle) + max(-.22, min(.22, x - p.x)),
        p.y + .356 * sin(p.angle), 1.14 + .105 * sin(PI * q)];
      visible(hand, [x, cy + .057, 1.6], .009, `rod ${i} at ${step}`);
    }
  }
  console.log('Room assignments, panel backing, jamb, sills, curtain sweep, seats and cat hand-off OK');
}

(async () => {
  const model = await unpack(compressed.toString('base64'));
  const nav = createHumanNav(model), faces = geometry(model);
  routes(nav, faces);
  interactions(nav, faces, model);
})().catch(e => { console.error(e); process.exitCode = 1; });
