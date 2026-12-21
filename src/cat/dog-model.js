// Procedural 3D dog mesh sharing the 27-bone skeleton & vertex format of cancanMesh().
// X points forward to the nose; Z is up. Distinct snout, upright Shiba/Corgi ears,
// deep chest, sturdy legs, cute collar + tag, and fluffy wagging tail.
function dogMesh() {
  const v = [],
    base = [],
    tuft = [],
    fine = [],
    shadow = [],
    far = [];
  let seed = 41953;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const { sin, cos, PI, abs, sqrt } = Math;
  const add = (a, b) => a.map((x, i) => x + b[i]),
    sub = (a, b) => a.map((x, i) => x - b[i]),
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
    },
    bell = (x, y) => Math.exp(-0.5 * (x * x + y * y));

  // Encode primary/secondary coat mask via cream (secondary) vs slate (primary)
  // so cat-render.js coat shader cleanly remaps all dog breeds.
  const milk = [1, 0.968, 0.912],
    ash = [0.531, 0.516, 0.555],
    padDark = [0.34, 0.25, 0.24],
    collarRed = [0.82, 0.22, 0.24],
    goldTag = [0.98, 0.78, 0.28];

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
    if (indices !== base || nx < 10) return;
    const step = nx > 32 ? 3 : 2;
    for (let y = 0; y < ny; y += step)
      for (let x = 0; x < nx; x += step) {
        const a = start + y * (nx + 1) + x,
          b = a + Math.min(step, nx - x),
          c = a + Math.min(step, ny - y) * (nx + 1),
          d = c + b - a;
        far.push(a, b, c, c, b, d);
      }
  }

  function hair(p, n, c, bone, flow, len, width, thin, kind = 0) {
    const tip = add(
      p,
      mul(
        unit(add(flow.slice(0, 3), [rnd() * 0.4 - 0.2, rnd() * 0.4 - 0.2, rnd() * 0.3 - 0.15])),
        len * (0.7 + 0.5 * rnd()),
      ),
    );
    let side = unit(cross(flow, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]));
    side = mul(side, width * (0.45 + 0.58 * rnd()));
    const root = add(p, mul(n, -0.0008));
    const color = mul(c, 0.975 + 0.04 * rnd()),
      d = vertex(add(root, side), n, mul(color, 0.988), bone, kind);
    vertex(add(root, mul(side, -1)), n, color, bone, kind);
    vertex(tip, n, mul(color, 1.02), bone, kind);
    (thin ? fine : tuft).push(d, d + 1, d + 2);
  }

  function oval(bone, o, s, color, kind = 0, nx = 18, ny = 12) {
    grid(nx, ny, (u, t) => {
      const a = 2 * PI * u,
        h = -cos(PI * t),
        r = sqrt(Math.max(0, 1 - h * h));
      const m = [cos(a) * r, sin(a) * r, h];
      const p = o.map((x, i) => x + s[i] * m[i]),
        n = unit(m.map((x, i) => x / s[i]));
      vertex(p, n, typeof color === 'function' ? color(p, m) : color, bone, kind, m[1], m[2]);
    });
  }

  function section(keys, t) {
    const k = sat(t) * (keys.length - 1),
      i = Math.min(keys.length - 2, Math.floor(k)),
      u = k - i;
    const a = keys[Math.max(0, i - 1)],
      b = keys[i],
      c = keys[i + 1],
      d = keys[Math.min(keys.length - 1, i + 2)];
    return b.map(
      (val, j) =>
        val +
        0.5 *
          u *
          (c[j] -
            a[j] +
            u * (2 * a[j] - 5 * val + 4 * c[j] - d[j] + u * (3 * (val - c[j]) + d[j] - a[j]))),
    );
  }

  function loft(surface, bone, dye, brush, around, across, count) {
    function sample(a, t, fur) {
      const p = surface(a, t),
        da = sub(surface(a + 0.001, t), surface(a - 0.001, t));
      const dt = sub(surface(a, t + 0.001), surface(a, t - 0.001));
      const n = unit(cross(da, dt)),
        c = dye(p, n);
      if (fur && brush) brush(p, n, c, a, t);
      else if (!fur) vertex(p, n, c, bone);
    }
    grid(around, across, (u, t) => sample(u * 2 * PI, 0.00001 + t * 0.99998, false));
    if (brush) for (let i = 0; i < count; i++) sample(rnd() * 2 * PI, rnd(), true);
  }

  // Contact shadow quad (bone 0, kind 4)
  grid(
    1,
    1,
    (u, t) =>
      vertex([(u - 0.5) * 0.98, (t - 0.5) * 0.62, 0], [0, 0, 1], milk, 0, 4, u * 2 - 1, t * 2 - 1),
    shadow,
  );

  // Sturdy dog torso with deep chest, slight waist tuck, and urajiro cream belly/chest
  const backDye = (p, m) => {
    const saddle =
      ramp(-0.045, 0.025, p[2] + 0.025 * sin(p[0] * 16)) *
      ramp(-0.06, 0.08, 0.16 - p[0] + 0.04 * abs(p[1]));
    return mix(milk, mix(ash, [0.62, 0.6, 0.62], 0.5 + 0.25 * m[2]), saddle);
  };
  const spine = [
    [-0.24, 0.015, 0, 0],
    [-0.22, 0.014, 0.075, 0.072],
    [-0.175, 0.012, 0.116, 0.118],
    [-0.11, 0.014, 0.132, 0.122],
    [-0.04, 0.012, 0.122, 0.114],
    [0.035, 0.006, 0.132, 0.125],
    [0.105, 0.004, 0.142, 0.134],
    [0.165, 0.012, 0.132, 0.124],
    [0.215, 0.024, 0.098, 0.096],
    [0.248, 0.036, 0, 0],
  ];
  loft(
    (a, t) => {
      const [x, z, w, h] = section(spine, t);
      return [x, w * cos(a), z + h * sin(a)];
    },
    1,
    backDye,
    (p, n, c) => {
      const flow = [-0.65 + 0.55 * n[0], 0.8 * n[1], 0.55 * n[2] - 0.35];
      hair(p, n, c, 1, flow, 0.0055, 0.0011, rnd() > 0.35);
    },
    44,
    40,
    2400,
  );

  // Cute collar ring + golden pendant tag around the dog's neck (bone 1)
  grid(32, 10, (u, t) => {
    const a = 2 * PI * u,
      b = 2 * PI * t;
    const R = 0.112,
      r = 0.013;
    const x = 0.168 + r * cos(b) + 0.022 * sin(a);
    const y = (R + r * sin(b)) * cos(a);
    const z = 0.022 + (R + r * sin(b)) * sin(a) * 0.92;
    const n = unit([cos(b), sin(b) * cos(a), sin(b) * sin(a)]);
    vertex([x, y, z], n, collarRed, 1, 3);
  });
  oval(1, [0.228, 0, -0.078], [0.016, 0.018, 0.018], goldTag, 8, 16, 12);

  // Sculpted canine skull with distinct forward snout/muzzle and brow stop (bone 2, kind 5)
  function skull(a, t) {
    const h = sin(t),
      r = cos(t),
      u = r * cos(a),
      z = 0.122 * h + 0.004;
    const cheek = bell((h + 0.24) / 0.34, 0);
    const y = 0.136 * r * sin(a) * (1 - 0.05 * h + 0.075 * cheek);
    const Y = abs(y),
      front = ramp(0.05, 0.62, u);
    const snout = 0.072 * bell(Y / 0.052, (z + 0.036) / 0.038);
    const bridge = 0.032 * bell(Y / 0.034, (z + 0.005) / 0.036);
    const chin = 0.035 * bell(y / 0.044, (z + 0.072) / 0.026);
    const nose = 0.018 * bell(y / 0.016, (z + 0.022) / 0.013);
    const brow = 0.012 * bell((Y - 0.052) / 0.028, (z - 0.035) / 0.024);
    const muzzleNarrow = 1 - 0.26 * front * bell((z + 0.036) / 0.052, 0);
    return [0.118 * u + front * (snout + bridge + chin + nose + brow), y * muzzleNarrow, z];
  }
  grid(96, 68, (u, v2) => {
    const a = 2 * PI * u,
      t = PI * (v2 - 0.5) * 0.99999,
      p = skull(a, t);
    const n = unit(
      cross(
        sub(skull(a + 0.001, t), skull(a - 0.001, t)),
        sub(skull(a, t + 0.001), skull(a, t - 0.001)),
      ),
    );
    vertex(p, n, milk, 2, 5);
  });

  // Upright pointed Shiba/Corgi triangular ears (bones 3 & 4, kind 6)
  for (const side of [-1, 1]) {
    const ear = side < 0 ? 3 : 4;
    function pinna(a, t) {
      const f = sqrt(Math.max(0, 1 - t)) * (1 - 0.24 * t),
        u = sin(a),
        v2 = cos(a);
      const baseW = 1 - ramp(0, 0.28, t);
      const y = side * (0.074 + 0.056 * t + 0.068 * f * u - 0.01 * baseW);
      const bowl = ramp(0.15, 0.85, v2) * ramp(0.05, 0.45, t) * ramp(1, 0.72, t);
      const x = 0.014 + 0.022 * t + 0.018 * u * f + 0.042 * f * v2 - 0.016 * bowl;
      return [x, y, 0.056 + 0.145 * t - 0.018 * u * f];
    }
    grid(36, 26, (u, v2) => {
      const a = u * PI * 2,
        t = 0.99999 * v2,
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
      const inside = cos(a);
      const innerLight = ramp(0.55, 0.82, inside) * ramp(0.92, 0.72, t) * ramp(0.1, 0.28, t);
      const c = mix(ash, [0.99, 0.88, 0.79], innerLight);
      vertex(p, n, c, ear, 6);
    });
  }

  // Four sturdy canine legs with white socks and dark paw pads (bones 7..10)
  for (let j = 0; j < 4; j++) {
    const leg = j + 7,
      hind = j >= 2;
    const joints = [
      [-0.125, 0.014, 0, 0],
      [-0.123, 0.016, 0.036, 0.03],
      [-0.116, 0.018, 0.045, 0.038],
      [-0.102, 0.015, 0.048, 0.04],
      [-0.082, 0.004, 0.04, 0.037],
      [-0.052, hind ? -0.006 : -0.002, hind ? 0.046 : 0.041, hind ? 0.042 : 0.039],
      [-0.005, 0, hind ? 0.058 : 0.052, hind ? 0.054 : 0.05],
      [0.045, 0, hind ? 0.062 : 0.052, hind ? 0.056 : 0.05],
      [0.082, 0, 0, 0],
    ];
    loft(
      (a, t) => {
        const [z, c, w, h] = section(joints, t);
        return [c + w * cos(a), h * sin(a), z];
      },
      leg,
      ([, , z]) => mix(milk, ash, ramp(-0.072, 0.015, z)),
      null,
      32,
      24,
      0,
    );
    oval(leg, [0.012, 0, -0.121], [0.022, 0.02, 0.007], padDark, 7, 14, 10);
  }

  // Fluffy curved Shiba/Corgi tail (bones 11..25)
  grid(26, 46, (u, t) => {
    const a = PI * 2 * u;
    const tip = Math.max(0, (t - 0.82) / 0.18);
    const r =
      (0.038 + 0.028 * sin(PI * (0.82 * t + 0.06))) * sqrt(Math.max(0, 1 - tip * tip));
    const p = [0, r * cos(a), r * sin(a)];
    const n = unit([tip, cos(a) * (1 - tip), sin(a) * (1 - tip)]);
    const c = mix(ash, milk, ramp(0.68, 0.94, t));
    vertex(p, n, c, 11 + t * 14);
  });

  // Tennis ball for playing (bone 6, kind 9) & chew-toy teaser (bone 26)
  oval(6, [0, 0, 0], [0.042, 0.042, 0.042], [0.76, 0.92, 0.24], 9, 24, 16);
  oval(26, [0, 0, 0], [0.032, 0.032, 0.032], [0.76, 0.92, 0.24], 0, 20, 14);
  oval(26, [0, 0, 0.038], [0.011, 0.011, 0.012], goldTag, 8, 14, 10);

  const idx = [...shadow, ...base, ...tuft, ...fine];
  const farOffset = idx.length;
  idx.push(...far);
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
