// World metres (Z up), yaw CCW from +X. All approaches are standing positions.
function createHumanNav(model) {
  const { PI, atan2, hypot, min, max } = Math;
  const north = -PI / 2, south = PI / 2, west = PI, east = 0;
  function room(x, y) {
    if (y >= 8.1) return x < 6.5 ? '厨房' : '玄关';
    if (x >= 5) return y < 1.7 ? '阳台' : y < 5.11 ? '客厅' : '餐区';
    if (y >= 6.25) return x < 2.69 ? '次卧' : '卫生间';
    if (y >= 5.1) return x < 3.64 ? '次卧' : '过道';
    return x < 1.85 ? '次卧' : '主卧';
  }
  function floor(x, y) {
    // Three 155 mm stone thresholds. Ease the feet onto the 24 mm lip.
    let d = Infinity;
    if (x >= 3.885 && x <= 4.755) d = Math.abs(y - 5.1);
    if (x >= 4.08 && x <= 4.89) d = min(d, Math.abs(y - 6.25));
    if (y >= 5.212 && y <= 6.12) d = min(d, Math.abs(x - 3.64));
    const t = min(1, max(0, (.2 - d) / .1225));
    return .024 * t * t * (3 - 2 * t);
  }

  // Use the same fitted surfaces as the renderer, including any furniture
  // adjusted at unpack time. A patch owns a contiguous, disjoint vertex range;
  // its first triangle starts beyond all indices seen in the previous patch.
  // Project whole faces (including the tops of tables), not just vertices.
  function walkable() {
    const { vertices, indices, draws } = model;
    const data = new Uint16Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 2);
    const solids = [ // moving curtain envelopes, absent from the static bake
      [5.10, .10, 8.02, .27], [2, 1.16, 4.84, 1.37], [.25, 4.46, 1.68, 4.63],
    ];
    // Draw 16 contains only animated cutaway caps. World position is packed
    // in 0.2 mm units, offset by one metre, in each 40-byte vertex.
    const end = draws[16][0] / 4;
    for (let i = 0; i < end;) {
      const first = indices[i];
      let last = first;
      while (i < end && indices[i] <= last) {
        last = max(last, indices[i + 1], indices[i + 2]);
        i += 3;
      }
      let l = Infinity, t = Infinity, low = Infinity, r = 0, b = 0, high = 0;
      for (let j = first * 20; j <= last * 20; j += 20) {
        l = min(l, data[j]); r = max(r, data[j]);
        t = min(t, data[j + 1]); b = max(b, data[j + 1]);
        low = min(low, data[j + 2]); high = max(high, data[j + 2]);
      }
      if (high <= 5000 || low > 14650) continue;
      l = (l - 5000) / 5000; r = (r - 5000) / 5000;
      t = (t - 5000) / 5000; b = (b - 5000) / 5000;
      if (high <= 5120 && floor((l + r) / 2, (t + b) / 2) >= .02399) continue;
      solids.push([l, t, r, b]);
    }
    // Samples at most 20 mm apart: 240 mm body + 10 mm between samples
    // + 5 mm for packing and the walker's arrival tolerance. Cull distant faces.
    return (a, b) => {
      const R = .255, dx = b.x - a.x, dy = b.y - a.y;
      const l = min(a.x, b.x) - R, r = max(a.x, b.x) + R;
      const t = min(a.y, b.y) - R, bottom = max(a.y, b.y) + R;
      if (l < 0 || r > 8.1 || t < 0 || bottom > 10.4) return false;
      const n = max(1, Math.ceil(hypot(dx, dy) / .02));
      for (const box of solids) {
        if (box[0] > r || box[2] < l || box[1] > bottom || box[3] < t) continue;
        for (let i = 0; i <= n; i++) {
          const x = a.x + dx * i / n, y = a.y + dy * i / n;
          if (max(box[0] - x, 0, x - box[2]) ** 2 + max(box[1] - y, 0, y - box[3]) ** 2 < R * R)
            return false;
        }
      }
      return true;
    };
  }
  const clear = walkable();

  // The usable aisles form a tree. Keep the nodes private: the actor copies
  // station fields directly and should never inherit a path or a parent pointer.
  const stations = {}, goals = {}, edges = [];
  function gate(parent, x, y) {
    const node = { x, y, parent };
    node.open = !parent || clear(parent, node);
    if (parent) edges.push(node);
    return node;
  }
  function stop(key, node, angle, extra) {
    goals[key] = node;
    const { x, y } = node;
    stations[key] = { x, y, angle, room: room(x, y), ...extra };
  }
  const junction = gate(null, 6.78, 5.68);
  const sweep = gate(junction, 6.77, 4.78);
  const lounge = gate(sweep, 6.80, 2.95);
  const arch = gate(lounge, 6.80, 2.16);
  const balcony = gate(arch, 6.76, 1.45);
  const aisle = gate(junction, 7.12, 6.28);
  const foyer = gate(aisle, 7.12, 9.28);
  // Thread the open half of the kitchen slider, then turn between sink and fridge.
  const kitchen = gate(gate(foyer, 6.14, 9.28), 5.26, 9.21);
  const hall = gate(junction, 4.48, 5.72);
  const fork = gate(hall, 4.32, 5.66);
  const main = gate(fork, 4.32, 4.51);
  const bath = gate(hall, 4.48, 6.81);
  const knock = gate(fork, 4.10, 5.50);
  const mom = gate(knock, 3.31, 5.70);

  // Shared with the cat: (6.80, 3.42), .47 m ahead at rest.
  stop('home', lounge, south);
  stop('play', lounge, south);
  // The leaf is open against the inner wall. Knock on the outside face of
  // the north jamb; exit is the hall landing after leaving Mom's room.
  stop('knock', knock, atan2(5.212 - knock.y, 3.724 - knock.x), { target: [3.724, 5.212, 1.20] });
  stop('exit', fork, east);

  // engine.js zoneIds: a paired circuit uses one physical double rocker.
  function panel(ids, node, angle, x, y, wallAngle = angle) {
    const side = (y - node.y) * Math.cos(angle) - (x - node.x) * Math.sin(angle) < 0 ? -1 : 1;
    for (const id of ids) stop('light' + id, node, angle, { target: [x, y, 1.17], side, wallAngle });
  }
  // Opposite faces of the return at the balcony arch; the actor faces
  // obliquely so the pressing hand clears the TV stand / hanging clothes.
  panel([0, 6, 16, 18], gate(arch, 7.11, 2.10), -.606, 7.58, 1.774, north);
  panel([5], gate(balcony, 6.98, 1.35), .75, 7.47, 1.626, south);
  panel([1, 7, 12], gate(main, 3.84, 4.55), south, 3.69, 5.026);
  panel([2, 13, 14], mom, south, 3.18, 6.176);
  panel([3], gate(kitchen, 5.21, 9.86), south, 5.10, 10.326);
  panel([4, 9], gate(bath, 3.78, 6.82), north, 3.90, 6.324);
  panel([8, 15], gate(foyer, 7.04, 9.91), west, 6.574, 10.01);
  panel([17], gate(hall, 3.86, 5.72), south, 3.86, 6.176);

  // Curtain targets are static track references; the moving rod tip is driven
  // by the curtain fraction. Reach over the beds, never walk through them.
  stop('curtain0', gate(balcony, 6.76, .63), north, { target: [6.76, .184, 2.734] });
  // The original dresser and bin leave only 346 / 387 mm at the foot of
  // the bed. Use the window approach only if the entire aisle is clear;
  // otherwise stop before the pinch and use the long rod from the landing.
  const turn = { x: 4.37, y: 4.27 }, windowPoint = { x: 4.37, y: 1.95 };
  const nearWindow = clear(main, turn) && clear(turn, windowPoint);
  const pull = nearWindow ? gate(gate(main, turn.x, turn.y), windowPoint.x, windowPoint.y)
    : gate(main, 4.29, 4.19);
  stop('curtain1', pull, north, { target: [pull.x, 1.244, 2.734], side: -1 });
  stop('curtain2', gate(mom, 1.28, 5.46), north, { target: [1.28, 4.549, 2.734], side: -1 });

  const couch = gate(lounge, 6.41, 3.217);
  stop('sofa', couch, south, {
    seat: [5.84, 3.217, .558],
    edgeStand: [6.26, 3.217, 0],
    edgeSeat: [5.92, 3.217, .558],
    edgeYaw: east,
  });
  stop('tv', couch, east, { seat: [5.84, 3.217, .558] });
  stop('sleep', gate(main, 3.92, 4.43), east, {
    seat: [3.14, 3.53, .72],
    edgeStand: [3.55, 4.24, 0],
    edgeSeat: [3.55, 3.96, .68],
    edgeYaw: south,
  });
  stop('sleepGuest', gate(mom, 1.50, 5.48), north, {
    seat: [1.02, 6.78, .73],
    edgeStand: [1.24, 5.66, 0],
    edgeSeat: [1.24, 5.94, .68],
    edgeYaw: north,
  });
  stop('clean', sweep, north);
  stop('computer', gate(balcony, 6.24, 1.50), west, {
    seat: [6.185, .899, .682], target: [5.65, .90, .851],
  });
  stop('eat', gate(junction, 6.48, 6.28), west, { seat: [6.457, 6.919, .513] });
  stop('laundry', gate(balcony, 6.94, 1.33), atan2(-.45, .43), { target: [7.37, .88, .52] });
  stop('groom', gate(bath, 4.40, 7.09), south, { target: [4.393, 7.932, 1.52] });
  stop('drink', kitchen, west, { target: [4.83, 9.25, 1.18] });

  function route(x, y, key) {
    if (!Object.hasOwn(goals, key) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const goal = goals[key];
    const ancestors = new Set();
    for (let g = goal; g; g = g.parent) ancestors.add(g);
    // An interrupted walk can be anywhere along either direction of any edge.
    // Project onto the edge, then take the endpoint on the destination's side.
    let closest = Infinity, start;
    for (const b of edges) {
      const a = b.parent, dx = b.x - a.x, dy = b.y - a.y;
      const t = min(1, max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
      const distance = hypot(x - a.x - t * dx, y - a.y - t * dy);
      if (distance < closest) {
        closest = distance;
        start = ancestors.has(b) ? b : a;
      }
    }
    const enter = room(x, y) !== '次卧' && stations[key].room === '次卧';
    if (enter && start === mom) start = knock;
    // On re-issue at the exact jamb, take one step back to re-approach;
    // the controller triggers knock only on arrival, never via a zero step.
    if (enter && hypot(x - knock.x, y - knock.y) < .003) start = fork;
    const path = [];
    while (!ancestors.has(start)) {
      path.push(start);
      start = start.parent;
    }
    const tail = [];
    for (let g = goal; g !== start; g = g.parent) tail.push(g);
    if (path.some(g => !g.open) || tail.some(g => !g.open) || !clear({ x, y }, path[0] || start))
      return null;
    const points = [];
    for (const g of [...path, start, ...tail.reverse()]) {
      const atDoor = enter && g === knock;
      if (!atDoor && !points.length && hypot(g.x - x, g.y - y) < 1e-8) continue;
      const p = { x: g.x, y: g.y };
      if (atDoor) p.knock = true;
      points.push(p);
    }
    return points;
  }
  return { stations, route, room, floor };
}
