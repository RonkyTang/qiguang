// 灿灿 | Metric, articulated longhair. X points to the nose; Z is up.
// Rounded sculpted silhouette and a short velvet pile. No photograph mapped to the face.
function cancanMesh() {
  const v = [],
    base = [],
    tuft = [],
    fine = [],
    shadow = [],
    far = [];
  let seed = 27317;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const { sin, cos, PI, abs, sqrt } = Math;
  const add = (a, b) => a.map((x, i) => x + b[i]),
    mul = (a, s) => a.map((x) => x * s),
    mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t),
    unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1)),
    cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ],
    sat = (x) => Math.max(0, Math.min(1, x)),
    ramp = (a, b, x) => {
      const t = sat((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
  const milk = [1, 0.968, 0.912],
    ash = [0.531, 0.516, 0.555],
    pink = [0.944, 0.633, 0.625];
  const vertex = (p, n, color, bone, kind = 0, u = 0, w = 0) => {
    const index = v.length / 13;
    v.push(...p, ...n, ...color, bone, kind, u, w);
    return index;
  };
  function grid(nx, ny, sample, indices = base) {
    const start = v.length / 13;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        sample(i / nx, j / ny);
        if (i && j) {
          let d = start + j * (nx + 1) + i,
            c = d - 1,
            b = d - nx - 1,
            a = b - 1;
          indices.push(a, b, c, c, b, d);
        }
      }
    // Reuse every third or fourth vertex at room scale. Keep the exact same
    // poles, seams, joint coordinates and UVs, without a second vertex buffer.
    if (indices !== base || nx < 10) return;
    const step = nx > 40 ? 4 : 3;
    for (let y = 0; y < ny; y += step)
      for (let x = 0; x < nx; x += step) {
        const a = start + y * (nx + 1) + x,
          b = a + Math.min(step, nx - x),
          c = a + Math.min(step, ny - y) * (nx + 1),
          d = c + b - a;
        far.push(a, b, c, c, b, d);
      }
  }
  // A tapered tuft with a recessed root, softly lit tip and an irregular parting.
  function hair(p, n, c, bone, flow, len, width, thin, kind = 0) {
    const tip = add(
      p,
      mul(
        unit(
          add(flow.slice(0, 3), [rnd() * 0.45 - 0.225, rnd() * 0.45 - 0.225, rnd() * 0.34 - 0.17]),
        ),
        len * (0.68 + 0.55 * rnd()),
      ),
    );
    let side = unit(cross(flow, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]));
    side = mul(side, width * (0.4 + 0.63 * rnd()));
    const root = add(p, mul(n, -0.0008));
    const color = mul(c, 0.973 + 0.042 * rnd()),
      d = vertex(add(root, side), n, mul(color, 0.988), bone, kind);
    vertex(add(root, mul(side, -1)), n, color, bone, kind);
    vertex(tip, n, mul(color, 1.02), bone, kind);
    (thin ? fine : tuft).push(d, d + 1, d + 2);
  }
  function oval(
    bone,
    o,
    s,
    color,
    count = 0,
    length = 0.019,
    comb = null,
    kind = 0,
    nx = 18,
    ny = 13,
  ) {
    const sample = (u, h, fur) => {
      let r = sqrt(Math.max(0, 1 - h * h)),
        m = [cos(u) * r, sin(u) * r, h];
      const p = o.map((x, i) => x + s[i] * m[i]),
        n = unit(m.map((x, i) => x / s[i]));
      const c = typeof color === 'function' ? color(p, m, fur) : color;
      if (!fur) return vertex(p, n, c, bone, kind, m[1], m[2]);
      const flow = comb ? comb(n, m, p) : add(mul(n, 0.51), [-0.18, m[1] * 0.35, -1]);
      if (!flow) return;
      const thin = rnd() > 0.26;
      hair(p, n, c, bone, flow, length * (flow[3] ?? 1), thin ? 0.00056 : 0.00124, thin);
    };
    grid(nx, ny, (u, t) => sample(2 * PI * u, -cos(PI * t), false));
    for (let i = 0; i < count; i++) sample(2 * PI * rnd(), rnd() * 2 - 1, true);
  }
  function line(bone, fn, rad, color, count = 10, sides = 5) {
    grid(sides, count, (u, t) => {
      const p = fn(t),
        dir = unit(add(fn(t + 0.001), mul(fn(t - 0.001), -1)));
      const b = unit(cross(dir, abs(dir[2]) > 0.85 ? [1, 0, 0] : [0, 0, 1])),
        a = cross(b, dir);
      const n = add(mul(a, cos(u * PI * 2)), mul(b, sin(u * PI * 2)));
      vertex(add(p, mul(n, rad * (1 - t * 0.76))), n, color, bone, 3);
    });
  }
  // Animated contact shadow, including a denser core beneath the belly.
  grid(
    1,
    1,
    (u, t) =>
      vertex([(u - 0.5) * 0.94, (t - 0.5) * 0.59, 0], [0, 0, 1], milk, 0, 4, u * 2 - 1, t * 2 - 1),
    shadow,
  );
  const back = (p, m) => {
    const patch =
      ramp(-0.042, -0.012, -p[0] - 0.096 + 0.014 * sin(p[1] * 35) + 0.008 * cos(p[2] * 36)) *
      ramp(-0.046, 0.011, p[2] + 0.026 * sin(p[0] * 20));
    return mix(milk, mix(ash, [0.61, 0.6, 0.608], 0.54 + 0.25 * m[2]), patch);
  };
  // A single loft over the haunches, waist, shoulders and ruff. The cross
  // sections encode the centre and radii; share the spline with each short leg.
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  function section(keys, t) {
    const k = sat(t) * (keys.length - 1),
      i = Math.min(keys.length - 2, Math.floor(k)),
      u = k - i;
    const a = keys[Math.max(0, i - 1)],
      b = keys[i],
      c = keys[i + 1],
      d = keys[Math.min(keys.length - 1, i + 2)];
    return b.map(
      (v, j) =>
        v +
        0.5 *
          u *
          (c[j] -
            a[j] +
            u * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + u * (3 * (v - c[j]) + d[j] - a[j]))),
    );
  }
  function loft(surface, bone, dye, brush, around, across, count) {
    function sample(a, t, fur) {
      const p = surface(a, t),
        da = sub(surface(a + 0.001, t), surface(a - 0.001, t));
      const dt = sub(surface(a, t + 0.001), surface(a, t - 0.001));
      const n = unit(cross(da, dt)),
        c = dye(p, n);
      if (fur) brush(p, n, c, a, t);
      else vertex(p, n, c, bone);
    }
    grid(around, across, (u, t) => sample(u * 2 * PI, 0.00001 + t * 0.99998, false));
    for (let i = 0; i < count; i++) sample(rnd() * 2 * PI, rnd(), true);
  }
  const spine = [
    [-0.216, 0.008, 0, 0],
    [-0.2, 0.007, 0.07, 0.066],
    [-0.171, 0.002, 0.108, 0.109],
    [-0.117, 0.004, 0.13, 0.12],
    [-0.052, -0.001, 0.126, 0.113],
    [0.021, -0.005, 0.124, 0.112],
    [0.078, 0.002, 0.129, 0.116],
    [0.124, 0.009, 0.126, 0.117],
    [0.163, 0.009, 0.112, 0.11],
    [0.201, 0.012, 0.082, 0.082],
    [0.231, 0.022, 0, 0],
  ];
  loft(
    (a, t) => {
      const [x, z, w, h] = section(spine, t),
        lobe = 1 + 0.012 * sin(7 * a + 5 * t) + 0.006 * sin(12 * a - 7 * t);
      return [x, w * cos(a) * lobe, z + h * sin(a) * lobe];
    },
    1,
    back,
    (p, n, c, a, t) => {
      const ruff = ramp(0.025, 0.16, p[0]),
        wave = sin(15 * a + 21 * t);
      const curl = sin(118 * p[2] + 29 * p[0] + 0.86 * sin(9 * a));
      const flow = [
        -0.76 + 0.92 * ruff + 0.59 * n[0] + 0.21 * curl,
        0.87 * n[1] + 0.17 * wave,
        0.64 * n[2] - 0.39 - 0.56 * ruff + 0.17 * curl,
      ];
      const thin = rnd() > 0.22;
      hair(
        p,
        n,
        mul(c, 0.99 + 0.01 * curl),
        1,
        flow,
        0.006 + 0.0025 * ruff + 0.001 * wave + 0.0015 * curl,
        thin ? 0.00066 : 0.00155,
        thin,
      );
    },
    60,
    58,
    6500,
  );
  // One continuous face, with gently domed eyes and a short muzzle carved
  // directly into the same surface. All markings share its local coordinates.
  const bell = (x, y) => Math.exp(-0.5 * (x * x + y * y));
  function skull(a, t) {
    const h = sin(t),
      r = cos(t),
      u = r * cos(a),
      z = 0.127 * h - 0.002;
    const cheeks = bell((h + 0.26) / 0.31, 0);
    const y = 0.151 * r * sin(a) * (1 - 0.044 * h + 0.063 * cheeks);
    const Y = abs(y),
      front = ramp(0.07, 0.65, u);
    const cheek = 0.01 * bell((Y - 0.074) / 0.042, (z + 0.045) / 0.029);
    const muzzle = 0.022 * bell((Y - 0.018) / 0.025, (z + 0.045) / 0.023);
    const chin = 0.013 * bell(y / 0.049, (z + 0.079) / 0.023);
    const nose = 0.011 * bell(y / 0.011, (z + 0.028) / 0.009);
    const eyes = 0.007 * bell((Y - 0.058) / 0.023, (z - 0.0005) / 0.023);
    return [0.12 * u + front * (cheek + muzzle + chin + nose + eyes), y, z];
  }
  grid(136, 90, (u, v) => {
    const a = 2 * PI * u,
      t = PI * (v - 0.5) * 0.99999,
      p = skull(a, t);
    const n = unit(
      cross(
        sub(skull(a + 0.001, t), skull(a - 0.001, t)),
        sub(skull(a, t + 0.001), skull(a, t - 0.001)),
      ),
    );
    vertex(p, n, milk, 2, 5);
  });
  for (const side of [-1, 1]) {
    // Rounded tips, warm recessed ear bowls and a pearly fabric edge. The
    // root of each ear is buried in the grey cap, even during an ear flick.
    const ear = side < 0 ? 3 : 4;
    function pinna(a, t) {
      const f = Math.sqrt(Math.max(0, 1 - t)) * (1 - 0.38 * t),
        u = sin(a),
        v = cos(a);
      const base = 1 - ramp(0, 0.32, t);
      const y = side * (0.082 + 0.031 * t + 0.063 * f * u - 0.012 * base * (1 + 0.67 * u));
      const bowl = ramp(0.14, 0.87, v) * ramp(0.04, 0.42, t) * ramp(1, 0.76, t);
      const x = 0.019 - 0.036 * t + 0.017 * u * f + 0.039 * f * v - 0.016 * bowl - 0.011 * base;
      return [x, y, 0.044 + 0.119 * t - 0.021 * u * f - 0.012 * base];
    }
    grid(52, 34, (u, v) => {
      const a = u * PI * 2,
        t = 0.99999 * v,
        p = pinna(a, t);
      const n = unit(
        mul(
          cross(
            sub(pinna(a + 0.001, t), pinna(a - 0.001, t)),
            sub(pinna(a, Math.min(t + 0.001, 1)), pinna(a, t - 0.001)),
          ),
          side,
        ),
      );
      const inside = cos(a),
        rim = ramp(0.58, 0.77, inside) * ramp(0.92, 0.81, t) * ramp(0.095, 0.23, t);
      const pinkness = ramp(0.74, 0.82, inside) * ramp(0.846, 0.785, t) * ramp(0.18, 0.29, t);
      const c = mix(
        mix(ash, [0.995, 0.88, 0.798], rim),
        mix([0.907, 0.526, 0.528], [1, 0.756, 0.69], t),
        pinkness,
      );
      vertex(p, n, c, ear, 6);
    });
    // The three short tapered whiskers emerge from the raised muzzle, not
    // from a floating face plane. Keep their tips well clear of the paws.
    for (let k = 0; k < 3; k++) {
      const slope = 0.031 - k * 0.027,
        l = 0.106 - 0.009 * k;
      line(
        2,
        (t) => [
          0.097 + 0.022 * t - 0.038 * t * t,
          side * (0.068 + l * t),
          -0.04 - 0.008 * k + slope * t - 0.011 * t * t,
        ],
        0.00138,
        [0.995, 0.946, 0.866],
        16,
        6,
      );
    }
  }
  // One surface per leg. The front of the paw fans out into four subtly
  // lobed toes. Keep the sole clipped short so it never obscures the pads.
  for (let j = 0; j < 4; j++) {
    const leg = j + 7,
      hind = j >= 2;
    const joints = [
      [-0.125, 0.012, 0, 0],
      [-0.124, 0.015, 0.033, 0.028],
      [-0.119, 0.017, 0.043, 0.036],
      [-0.105, 0.016, 0.049, 0.04],
      [-0.091, 0.009, 0.045, 0.039],
      [-0.078, 0, 0.037, 0.036],
      [-0.061, hind ? -0.006 : -0.003, hind ? 0.044 : 0.037, 0.038],
      [-0.037, hind ? -0.005 : -0.004, hind ? 0.05 : 0.043, hind ? 0.046 : 0.042],
      [0.004, 0, hind ? 0.058 : 0.052, hind ? 0.055 : 0.05],
      [0.044, 0, hind ? 0.061 : 0.048, hind ? 0.055 : 0.048],
      [0.081, 0, 0, 0],
    ];
    function groove(x, y, z) {
      return ramp(0.035, 0.058, x) * ramp(-0.082, -0.105, z) * Math.pow(0.5 + 0.5 * cos(y * 342), 5);
    }
    loft(
      (a, t) => {
        const [z, c, w, h] = section(joints, t),
          y = h * sin(a),
          x = c + w * cos(a),
          d = groove(x, y, z);
        return [x - 0.0025 * d, y, z - 0.0019 * d];
      },
      leg,
      ([x, y, z]) => {
        const tint = hind ? ramp(-0.063, 0.044, z - 0.21 * x) : 0;
        return mul(mix(milk, [0.72, 0.695, 0.674], tint), 0.994 - 0.087 * groove(x, y, z));
      },
      (p, n, c, a, t) => {
        if (n[2] < -0.44 || p[2] < -0.113) return;
        const toe = ramp(-0.069, -0.102, p[2]),
          thin = rnd() > 0.19;
        hair(
          p,
          n,
          c,
          leg,
          [n[0] * 0.68 + toe * 0.9, n[1] * 0.58, -0.92 + 0.68 * toe],
          (0.005 - 0.002 * toe) * (hind ? 1.2 : 1),
          thin ? 0.00059 : 0.00124,
          thin,
        );
      },
      52,
      36,
      850,
    );
    // A rounded three-lobed metacarpal cushion and four separate toe beans.
    grid(40, 16, (u, t) => {
      const a = 2 * PI * u,
        h = -cos(PI * t),
        r = sin(PI * t) * (1 + 0.155 * cos(3 * a) - 0.047 * cos(6 * a));
      const n = unit([r * cos(a), r * sin(a) * 0.85, h * 2]);
      vertex([0.007 + 0.016 * r * cos(a), 0.019 * r * sin(a), -0.1228 + 0.0062 * h], n, pink, leg, 7);
    });
    for (const i of [-1.5, -0.5, 0.5, 1.5]) {
      const outer = abs(i) > 1;
      oval(
        leg,
        [outer ? 0.029 : 0.042, 0.015 * i, outer ? -0.1199 : -0.1211],
        [0.0092, 0.0067, 0.0065],
        pink,
        0,
        0,
        null,
        7,
        16,
        12,
      );
    }
  }
  // One continuous plume, skinned to a 15-joint curve, with a tapered grey tip.
  function plume(a, t, fur) {
    const tip = Math.max(0, (t - 0.84) / 0.16);
    const r =
      (0.032 + 0.026 * sin(PI * (0.86 * t + 0.034))) *
      (1 + 0.015 * cos(6 * a + 7 * t)) *
      sqrt(Math.max(0, 1 - tip * tip));
    const p = [0, r * cos(a), r * sin(a)],
      n = unit([tip, cos(a) * (1 - tip), sin(a) * (1 - tip)]);
    const band = ramp(0.36, 0.76, cos(22 * t + 0.35 * sin(2 * a))) * ramp(0.22, 0.62, t);
    const c = mix(
      [0.489, 0.478, 0.521],
      [0.677, 0.657, 0.692],
      0.17 + 0.21 * t + 0.26 * band + 0.39 * ramp(0.82, 0.95, t),
    );
    const joint = 11 + t * 14;
    if (fur)
      hair(
        p,
        n,
        c,
        joint,
        [0.74, 0.96 * cos(a), 0.96 * sin(a) - 0.08],
        0.007 + 0.002 * sin(7 * a + t * 13),
        0.001,
        rnd() > 0.18,
      );
    else vertex(p, n, c, joint);
  }
  grid(36, 70, (a, t) => plume(PI * 2 * a, t, false));
  for (let i = 0; i < 5600; i++) plume(PI * 2 * rnd(), rnd(), true);
  // A knitted ball is distinct from the user's hanging teaser. Joint 6 spins
  // as it rolls and is hidden when Cancan is doing something else.
  oval(6, [0, 0, 0], [0.04, 0.04, 0.04], [0.94, 0.43, 0.29], 0, 0, null, 9, 32, 22);
  // A hanging felt pom-pom and feathers for the teaser game.
  oval(26, [0, 0, 0], [0.029, 0.029, 0.029], [0.932, 0.351, 0.282], 1150, 0.008, (n) => n, 0, 30, 19);
  oval(26, [0, 0, 0.036], [0.011, 0.011, 0.012], [1, 0.794, 0.31], 0, 0, null, 8);
  line(26, (t) => [0.04 * sin(t * 2.3), 0, 0.041 + t * 1.16], 0.00135, [0.4, 0.29, 0.27]);
  for (let j = -1; j <= 1; j++) {
    const axis = (t) => [
      0.018 * t * t + 0.012 * j * t,
      j * (0.048 * t + 0.009 * sin(PI * t)),
      -0.021 - (j === 0 ? 0.089 : 0.062) * t,
    ];
    const color =
      j < 0 ? [0.39, 0.751, 0.702] : j === 0 ? [0.97, 0.725, 0.358] : [0.96, 0.527, 0.362];
    line(26, axis, 0.0011, mix(color, milk, 0.43), 10, 4);
    for (const side of [-1, 1])
      for (let k = 0; k < 44; k++) {
        const t = 0.01 + k * 0.021,
          span = 0.0125 * Math.pow(sin(PI * t), 0.67) * (0.77 + 0.25 * rnd());
        const start = axis(t),
          end = axis(t + 0.073);
        const n = unit([0.81, -0.44, 0.15]),
          feather = mul(color, 0.87 + 0.2 * rnd());
        const root = vertex(start, n, feather, 26, 3);
        vertex(axis(t + 0.036), n, feather, 26, 3);
        vertex(
          add(end, [-side * span * 0.55, side * span, side * span * 0.58 * j]),
          n,
          mix(feather, milk, 0.4),
          26,
          3,
        );
        base.push(root, root + 1, root + 2);
      }
  }
  const idx = [...shadow, ...base, ...tuft, ...fine];
  const farOffset = idx.length;
  idx.push(...far);
  for (let k = 0; k < tuft.length; k += 12) idx.push(tuft[k], tuft[k + 1], tuft[k + 2]);
  return {
    vertices: new Float32Array(v),
    indices: new Uint32Array(idx),
    shadow: shadow.length,
    body: base.length + tuft.length,
    full: farOffset - shadow.length,
    farOffset,
    far: idx.length - farOffset,
  };
}
