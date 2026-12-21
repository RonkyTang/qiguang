// All lengths in metres. The pose solver works in a +X forward, +Y left frame;
// only the palette writer crosses into house coordinates. No clock in draw():
// the floor, walls and main pass all see the same gesture and expression.
function createHumanRenderer(gl) {
  const { PI, sin, cos, sqrt, abs, min, max, atan2, hypot } = Math;
  const tau = PI * 2,
    X = [1, 0, 0],
    Y = [0, 1, 0],
    Z = [0, 0, 1],
    zero = [0, 0, 0];
  const clamp = (x, lo = 0, hi = 1) => max(lo, min(hi, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  function ramp(a, b, x) {
    const f = clamp((x - a) / (b - a));
    return f * f * (3 - 2 * f);
  }
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sub = (a, b) => add(a, b, -1);
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const mix = (a, b, f) => add(a, sub(b, a), f);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const unit = (v, fallback = X) => {
    const n = hypot(...v);
    return n > 1e-7 ? mul(v, 1 / n) : fallback;
  };
  const reject = (v, axis) => add(v, axis, -dot(v, axis));
  const perpendicular = (v, axis) =>
    unit(reject(v, axis), unit(cross(axis, abs(axis[1]) < 0.9 ? Y : Z)));
  // Positive pitch bows forward. A frame is [pivot, forward, left, up].
  function frame(p, yaw = 0, pitch = 0, roll = 0) {
    const a = cos(yaw),
      b = sin(yaw),
      c = cos(pitch),
      d = sin(pitch),
      e = cos(roll),
      f = sin(roll);
    return [
      p,
      [a * c, b * c, -d],
      [a * d * f - b * e, b * d * f + a * e, c * f],
      [a * d * e + b * f, b * d * e - a * f, c * e],
    ];
  }
  function orient(p, forward, back) {
    const x = unit(forward),
      z = perpendicular(back, x);
    return [p, x, cross(z, x), z];
  }
  const vector = (m, v) => add(add(mul(m[1], v[0]), m[2], v[1]), m[3], v[2]);
  const point = (m, v) => add(m[0], vector(m, v));
  const compose = (m, n) => [point(m, n[0]), vector(m, n[1]), vector(m, n[2]), vector(m, n[3])];
  const at = (m, p) => [p, m[1], m[2], m[3]];
  const rotateAt = (p, pitch) => {
    const m = frame(p, 0, pitch);
    return at(m, sub(p, vector(m, p)));
  };

  const thigh = 0.346,
    calf = 0.339,
    upper = 0.252,
    lower = 0.223;
  const leg = (i) => 4 + 4 * i,
    arm = (i) => 12 + 6 * i;
  const prop = 24,
    floorBone = 28,
    seatBone = 29;
  const palette = new Float32Array(30 * 16),
    headMatrix = new Float32Array(16);
  const soles = new Float32Array(12),
    chest = new Float32Array(3);
  const info = { light: 1, t: 0, blink: 0, smile: 0, glasses: true };
  let pinch, root, headRenderer, activeProp, seated, floorZ;
  function put(id, local) {
    const m = compose(root, local);
    const dst = id === null ? headMatrix : palette,
      offset = id === null ? 0 : id * 16;
    for (let j = 0; j < 4; j++) {
      dst.set(m[(j + 1) % 4], offset + j * 4);
      dst[offset + j * 4 + 3] = j === 3 ? 1 : 0;
    }
  }
  function toLocal(target) {
    const d = sub(target, root[0]);
    return [dot(d, root[1]), dot(d, root[2]), d[2]];
  }

  // Closed parametric skins, cut panels, welt cords and lathed ceramics share
  // one indexed mesh. Fractional joint numbers blend adjacent palette entries.
  function tailor() {
    const vertices = [],
      indices = [],
      batches = {};
    const cream = 0xfff4dc,
      facing = 0xfff8e8,
      wine = 0x852842,
      skin = 0xffc2a0;
    const ivory = 0xfff9ec,
      brass = 0xdca364,
      jade = 0x6fb1a9,
      ink = 0x29283a;
    const cloth = 1,
      enamel = 2,
      flesh = 3,
      shadow = 4,
      cushion = 5;
    function batch(name, build) {
      const start = indices.length;
      build();
      batches[name] = [start, indices.length - start];
    }
    function grid(j, color, nu, nv, sample, { wrap = false, flip = false, mat = 0, uv, ao } = {}) {
      const base = vertices.length / 13,
        row = nu + 1,
        positions = [];
      for (let b = 0; b <= nv; b++)
        for (let a = 0; a <= nu; a++) positions.push(sample(a / nu, b / nv));
      for (let b = 0; b <= nv; b++)
        for (let a = 0; a <= nu; a++) {
          const k = b * row + a,
            p = positions[k],
            u = a / nu,
            v = b / nv;
          const du = sub(
            positions[a < nu ? k + 1 : wrap ? k - nu + 1 : k],
            positions[a ? k - 1 : wrap ? k + nu - 1 : k],
          );
          const dv = sub(positions[b < nv ? k + row : k], positions[b ? k - row : k]);
          const n = unit(flip ? cross(dv, du) : cross(du, dv));
          const shade = (ao ? ao(u, v, p) : 1) / 255;
          const bone = typeof j === 'function' ? j(u, v, p) : j;
          const tex = uv ? uv(u, v, p) : [0, 0];
          vertices.push(
            ...p,
            ...n,
            (color >> 16) * shade,
            ((color >> 8) & 255) * shade,
            (color & 255) * shade,
            bone,
            ...tex,
            mat,
          );
          if (a < nu && b < nv) {
            const i = base + k;
            indices.push(i, i + 1, i + row, i + row, i + 1, i + row + 1);
          }
        }
    }
    function oval(j, color, p, size, mat = 0, n = 12, rotation) {
      grid(
        j,
        color,
        n,
        Math.max(5, n >> 1),
        (u, v) => {
          const a = tau * u,
            b = (v - 0.5) * (PI - 0.002);
          const d = [size[0] * cos(a) * cos(b), size[1] * sin(a) * cos(b), size[2] * sin(b)];
          return add(p, rotation ? vector(rotation, d) : d);
        },
        { wrap: true, mat },
      );
    }
    function cord(j, color, path, r, mat = 0, n = 7) {
      let axis;
      const rings = path.map((p, i) => {
        const tangent = unit(sub(path[min(i + 1, path.length - 1)], path[max(i - 1, 0)]));
        axis = perpendicular(axis || (abs(tangent[2]) > 0.82 ? Y : Z), tangent);
        return [p, axis, cross(tangent, axis), typeof r === 'number' ? r : r[i]];
      });
      grid(
        j,
        color,
        n,
        path.length - 1,
        (u, v) => {
          const [p, x, y, w] = rings[Math.round(v * (rings.length - 1))];
          return add(add(p, x, w * cos(tau * u)), y, w * sin(tau * u));
        },
        { wrap: true, mat },
      );
    }
    function lathe(j, color, profile, mat = enamel, n = 24) {
      grid(
        j,
        color,
        n,
        profile.length - 1,
        (u, v) => {
          const [r, z] = profile[Math.round(v * (profile.length - 1))];
          return [r * cos(u * tau), r * sin(u * tau), z];
        },
        { wrap: true, mat },
      );
    }
    const curve = (count, fn) => Array.from({ length: count + 1 }, (_, i) => fn(i / count));
    // Rounded rectangles, including the small rolled edges of the phone.
    function pad(j, color, p, size, r, mat = 0) {
      const [a, b, h] = size;
      const edge = min(r, h * 0.84);
      const profile = [
        [-h, 0.001],
        [-h, 0.999],
        [-h + edge * 0.3, 1.5],
        [-h + edge, 2],
        [h - edge, 2],
        [h - edge * 0.3, 1.5],
        [h, 0.999],
        [h, 0.001],
      ];
      grid(
        j,
        color,
        20,
        profile.length - 1,
        (u, v) => {
          const [z, k] = profile[Math.round(v * (profile.length - 1))];
          const i = Math.round(u * 20) % 20,
            t = Math.floor(i / 5),
            angle = ((t + (i % 5) / 4) * PI) / 2;
          const f = min(1, k),
            rr = r - edge * (2 - max(1, k));
          return add(p, [
            (Math.sign(cos(((t + 0.5) * PI) / 2)) * (a - r) + rr * cos(angle)) * f,
            (Math.sign(sin(((t + 0.5) * PI) / 2)) * (b - r) + rr * sin(angle)) * f,
            z,
          ]);
        },
        { wrap: true, mat },
      );
    }
    function sheet(j, mat, rx, ry) {
      grid(j, 0, 1, 1, (u, v) => [(2 * u - 1) * rx, (2 * v - 1) * ry, 0], {
        mat,
        uv: (u, v) => [2 * u - 1, 2 * v - 1],
      });
    }
    batch('floor', () => sheet(floorBone, shadow, 1.13, 0.82));
    batch('seat', () => sheet(seatBone, cushion, 1, 1));

    // The shirt is cut around the entire trunk, not two intersecting shells.
    // Evaluate the fitted pieces on exactly that surface so they bend together.
    const pattern = [
      // height above hip, depth, half-width, centre drift
      [-0.062, 0.144, 0.205, 0.003],
      [-0.055, 0.147, 0.207, 0.003],
      [-0.039, 0.147, 0.206, 0.003],
      [0.02, 0.141, 0.195, 0.001],
      [0.085, 0.124, 0.178, 0],
      [0.14, 0.119, 0.17, 0.001],
      [0.19, 0.119, 0.171, 0.002],
      [0.245, 0.122, 0.178, 0.002],
      [0.31, 0.128, 0.188, 0],
      [0.365, 0.126, 0.194, -0.002],
      [0.406, 0.119, 0.2, -0.004],
      [0.437, 0.106, 0.202, -0.006],
      [0.46, 0.091, 0.186, -0.008],
      [0.476, 0.081, 0.143, -0.009],
      [0.488, 0.074, 0.095, -0.007],
      [0.492, 0.057, 0.06, -0.005],
      [0.49, 0.004, 0.004, -0.005],
    ];
    const shirtJoint = (u, v, p) => ramp(0.0, 0.146, p[2]) + ramp(0.14, 0.32, p[2]);
    const power = (x) => Math.sign(x) * abs(x) ** 0.88;
    function fabric(a, z, rx, ry, x) {
      const skirt = 1 - ramp(-0.055, 0.36, z);
      const tuck =
        (0.003 * cos(9 * a + z * 3) + 0.0023 * sin(14 * a - z * 5) + 0.002 * cos(5 * a + z * 8)) *
        skirt;
      const fall =
        skirt * skirt * (0.006 * sin(3 * a + 0.6) + 0.003 * cos(7 * a) - 0.007 * cos(2 * a));
      return [x + (rx + tuck) * power(cos(a)), (ry + tuck) * power(sin(a)), z + fall];
    }
    function front(y, z, h = 0.003) {
      let i = 1;
      while (i < pattern.length - 2 && pattern[i][0] < z) i++;
      const a = pattern[i - 1],
        b = pattern[i],
        t = clamp((z - a[0]) / (b[0] - a[0]));
      const m = a.map((x, k) => lerp(x, b[k], t));
      const q = Math.asin(clamp(Math.sign(y) * (abs(y) / m[2]) ** (1 / 0.88), -0.999, 0.999));
      return add(fabric(q, z, m[1], m[2], m[3]), X, h);
    }
    function shirt() {
      // The last rings are C-shaped rather than closed discs. The two
      // finished edges follow the inside of each lapel all the way to the
      // collar stand. Nothing spans the V, even when viewed from above.
      const cut = [
        [0.32, 0.0, 0.006],
        [0.341, 0.008, 0.043],
        [0.37, 0.02, 0.084],
        [0.398, 0.031, 0.109],
        [0.412, 0.037, 0.093],
        [0.414, 0.038, 0.116],
        [0.441, 0.049, 0.103],
        [0.463, 0.055, 0.091],
        [0.481, 0.059, 0.079],
      ];
      const rings = pattern.slice(0, 9).map((row) => [...row, 0]);
      for (const [z, gap] of cut) {
        const i = pattern.findIndex((p) => p[0] > z),
          a = pattern[i - 1],
          b = pattern[i];
        const row = a.map((x, j) => lerp(x, b[j], (z - a[0]) / (b[0] - a[0])));
        rings.push([...row, gap ? gap + 0.003 : 0]);
      }
      const azimuth = (u, v) => {
        const [, , ry, , y] = rings[Math.round(v * (rings.length - 1))];
        const a = Math.asin((y / ry) ** (1 / 0.88));
        return lerp(a, tau - a, u);
      };
      grid(
        shirtJoint,
        cream,
        96,
        rings.length - 1,
        (u, v) => {
          const [z, rx, ry, x] = rings[Math.round(v * (rings.length - 1))];
          return fabric(azimuth(u, v), z, rx, ry, x);
        },
        {
          mat: cloth,
          uv: (u, v, p) => [(azimuth(u, v) * 46) / tau, p[2] + 0.044],
          ao: (u, v, p) => 0.92 + 0.08 * ramp(-0.062, 0.02, p[2]) - 0.084 * ramp(0.346, 0.49, p[2]),
        },
      );
      grid(
        shirtJoint,
        0xd2bfa9,
        64,
        2,
        (u, v) => {
          const p = fabric((u - 0.5) * tau, ...pattern[0]);
          return [p[0] * (1 - 0.34 * v), p[1] * (1 - 0.32 * v), p[2] + 0.018 * v * v];
        },
        { wrap: true, flip: true },
      );
      // One continuous skin from the breastbone to the base of the skull.
      // Blend from the shoulder frame to the head frame only ABOVE the seam.
      const throat = [
        [0.295, 0.118, 0.16, 0],
        [0.33, 0.12, 0.166, -0.002],
        [0.365, 0.12, 0.17, -0.002],
        [0.403, 0.114, 0.163, -0.005],
        [0.431, 0.104, 0.152, -0.006],
        [0.45, 0.092, 0.131, -0.007],
        [0.465, 0.081, 0.101, -0.006],
        [0.478, 0.071, 0.078, -0.004],
        [0.487, 0.064, 0.065, -0.001],
        [0.498, 0.058, 0.058, 0],
        [0.515, 0.055, 0.055, 0.001],
        [0.54, 0.054, 0.054, 0],
        [0.57, 0.056, 0.056, -0.002],
        [0.606, 0.061, 0.062, -0.004],
        [0.64, 0.05, 0.05, -0.003],
      ];
      grid(
        (u, v, p) => 2 + ramp(0.503, 0.607, p[2]),
        skin,
        56,
        throat.length - 1,
        (u, v) => {
          const [z, rx, ry, x] = throat[Math.round(v * (throat.length - 1))],
            a = u * tau;
          return [x + rx * cos(a), ry * sin(a), z];
        },
        { wrap: true, mat: flesh },
      );
      const jacket = (side, u, v) => {
        const [z, a, b] = cut[Math.round(v * (cut.length - 1))];
        const y = lerp(a, b, u),
          p = front(side * y, z, 0.006 + 0.005 * sin(PI * u));
        p[0] -= 0.012 * ramp(0.441, 0.481, z);
        return p;
      };
      // The stand and the upper edges of the lapels share a curved fold,
      // not two disconnected planes. Round over the top of the collar.
      const collar = (u, v) => {
        const a = 0.84 + (tau - 1.68) * u,
          c = cos(a),
          s = sin(a),
          bend = sin(v * PI);
        const q = [
          -0.006 + (0.089 - 0.016 * v + 0.004 * bend) * c,
          (0.106 - 0.029 * v + 0.003 * bend) * s,
          0.473 + 0.04 * v - 0.012 * c * v,
        ];
        const end = jacket(u < 0.5 ? 1 : -1, 1 - v, 1);
        const [z, rx, ry, x] = rings[rings.length - 1];
        const seam = fabric(azimuth(u, 1), z, rx, ry, x);
        const fold = mix(seam, q, ramp(0, 0.5, v));
        return mix(end, fold, ramp(0, 0.078, min(u, 1 - u)));
      };
      // Close the inside of the stand around the neck so an overhead
      // camera sees the fabric lining rather than the hollow jacket.
      const lining = (u, v) => {
        const a = lerp(0.84, tau - 0.84, u);
        return mix(
          collar(u, 1),
          [0.045 * cos(a), 0.044 * sin(a), 0.475],
          v * ramp(0, 0.12, min(u, 1 - u)),
        );
      };
      grid(2, facing, 96, 12, collar, { mat: cloth, uv: (u, v) => [u * 18 + v * 0.15, 1] });
      grid(2, 0xdbc6ad, 96, 4, lining);
      cord(
        2,
        wine,
        curve(96, (t) => collar(t, 0)),
        0.0021,
      );
      cord(
        2,
        0xb55d63,
        curve(64, (t) => collar(t, 1)),
        0.0019,
      );
      for (const side of [-1, 1]) {
        const lapel = (u, v) => jacket(side, u, v);
        grid(2, facing, 7, cut.length - 1, lapel, {
          mat: cloth,
          flip: side < 0,
          uv: (u, v) => [u * 3.2 + v * 2.4, 1],
          ao: (u) => 0.94 + 0.06 * u,
        });
        cord(
          2,
          wine,
          cut.map((_, i) => lapel(1, i / (cut.length - 1))),
          0.0038,
        );
        cord(
          2,
          0xb55d63,
          cut.map((_, i) => lapel(0, i / (cut.length - 1))),
          0.002,
        );
      }
      grid(
        shirtJoint,
        facing,
        4,
        26,
        (u, v) => front(-0.016 + u * 0.032, lerp(-0.061, 0.325, v), 0.003 + 0.002 * sin(u * PI)),
        { ao: (u) => 0.94 + 0.06 * sin(PI * u) },
      );
      cord(
        shirtJoint,
        wine,
        curve(25, (t) => front(-0.016 * (1 - ramp(0.91, 1, t)), lerp(-0.061, 0.325, t), 0.005)),
        0.0032,
      );
      for (const z of [0.006, 0.079, 0.152, 0.225, 0.296]) {
        const p = front(0.001, z, 0.008);
        oval(shirtJoint, 0xa47661, p, [0.004, 0.011, 0.011], 0, 12);
        oval(shirtJoint, ivory, add(p, X, 0.002), [0.005, 0.009, 0.009], enamel, 12);
        for (const b of [-1, 1])
          oval(shirtJoint, wine, add(p, [0.007, b * 0.003, 0]), [0.0013, 0.0015, 0.0015], 0, 6);
      }
      // Left chest pocket and embroidered galloping pony (mane, muzzle, legs, tail).
      const pocket = (u, v) =>
        front(
          0.093 + (u - 0.5) * (0.083 + 0.007 * v),
          0.233 + 0.093 * v + 0.016 * abs(2 * u - 1) ** 3 * (1 - v),
          0.005 + 0.003 * sin(u * PI),
        );
      grid(2, facing, 12, 10, pocket, {
        mat: cloth,
        uv: (u, v) => [u * 4.2 + 0.1, 1],
        ao: (u, v) => 0.91 + 0.09 * sin(PI * u),
      });
      cord(
        2,
        wine,
        curve(12, (u) => pocket(u, 0.934)),
        0.0032,
      );
      const logo = (y, z) => front(0.094 + y * 0.001, 0.282 + z * 0.001, 0.01);
      const black = 0x211b22;
      oval(2, black, logo(0, 0), [0.0036, 0.012, 0.006], 0, 12, frame(zero, -0.28, 0, 0.19));
      for (const path of [
        [
          [6, 0, 5],
          [10, 10, 4],
          [15, 12, 3.6],
          [20, 8, 2.4],
        ],
        [
          [7, 3, 3],
          [6, 10, 2],
          [13, 14, 1],
          [15, 17, 0.3],
        ],
        [
          [8, 2, 2.2],
          [15, 4, 1.7],
          [20, -2, 1],
        ],
        [
          [7, 1, 2],
          [12, -5, 1.5],
          [19, -7, 0.9],
        ],
        [
          [-6, 0, 3.4],
          [-12, -7, 2.1],
          [-19, -9, 1],
        ],
        [
          [-7, -1, 2.8],
          [-7, -8, 1.7],
          [-12, -15, 1],
        ],
        [
          [-8, 1, 2],
          [-14, 5, 2.2],
          [-21, 1, 0.5],
        ],
      ])
        cord(
          2,
          black,
          path.map(([y, z]) => logo(y, z)),
          path.map((p) => p[2] * 0.001),
          0,
          6,
        );
    }
    // Longitudinal gathers run down into short cross-folds at the elbow, knee
    // and turned cuffs. Stripe phase belongs to the cloth, not to world space.
    function sleeveOrLeg(id, side, sleeve) {
      const length = sleeve ? upper + lower : thigh + calf,
        hinge = sleeve ? upper : thigh;
      const profile = sleeve
        ? [
            // distance down arm, radii, folded edge darkening
            [-0.06, 0.002, 0.002, 1],
            [-0.058, 0.022, 0.021, 1],
            [-0.052, 0.04, 0.037, 1],
            [-0.045, 0.053, 0.05, 1],
            [-0.034, 0.066, 0.063, 1],
            [-0.015, 0.082, 0.077, 1],
            [0.025, 0.086, 0.078, 1],
            [0.067, 0.08, 0.075, 0.99],
            [0.114, 0.074, 0.071, 0.99],
            [0.17, 0.069, 0.068, 0.98],
            [0.201, 0.069, 0.067, 1],
            [0.217, 0.068, 0.065, 0.97],
            [0.232, 0.07, 0.066, 1],
            [0.252, 0.068, 0.065, 0.97],
            [0.274, 0.063, 0.061, 0.96],
            [0.294, 0.065, 0.062, 1],
            [0.33, 0.063, 0.06, 1],
            [0.369, 0.061, 0.057, 0.99],
            [0.397, 0.06, 0.055, 1],
            [0.412, 0.055, 0.052, 0.92],
            [0.425, 0.059, 0.055, 1],
            [0.432, 0.048, 0.047, 0.88],
            [0.435, 0.052, 0.049, 0.99],
            [0.471, 0.051, 0.047, 0.99],
            [0.478, 0.05, 0.046, 0.95],
            [0.48, 0.043, 0.039, 0.85],
            [0.472, 0.026, 0.024, 0.66],
          ]
        : [
            [-0.077, 0.016, 0.018, 0.83],
            [-0.055, 0.09, 0.081, 0.93],
            [-0.018, 0.102, 0.085, 0.96],
            [0.028, 0.099, 0.085, 0.97],
            [0.083, 0.1, 0.088, 0.98],
            [0.147, 0.098, 0.086, 0.99],
            [0.216, 0.09, 0.082, 1],
            [0.264, 0.086, 0.079, 0.98],
            [0.299, 0.083, 0.077, 0.96],
            [0.32, 0.087, 0.08, 1],
            [0.343, 0.084, 0.08, 0.98],
            [0.362, 0.083, 0.077, 0.95],
            [0.384, 0.08, 0.075, 1],
            [0.405, 0.076, 0.073, 0.95],
            [0.43, 0.078, 0.074, 0.99],
            [0.481, 0.079, 0.074, 1],
            [0.537, 0.074, 0.069, 0.97],
            [0.571, 0.071, 0.068, 0.98],
            [0.594, 0.075, 0.07, 1],
            [0.613, 0.068, 0.064, 0.93],
            [0.623, 0.071, 0.067, 0.99],
            [0.635, 0.064, 0.06, 0.91],
            [0.64, 0.067, 0.063, 1],
            [0.678, 0.066, 0.062, 0.99],
            [0.687, 0.063, 0.06, 0.94],
            [0.689, 0.054, 0.052, 0.82],
            [0.678, 0.039, 0.036, 0.68],
          ];
      // More rings around the flexion arc, with the same continuous pinstripe UVs.
      const rows = [];
      for (const row of profile) {
        const prev = rows.at(-1);
        if (prev && abs(row[0] - hinge) < 0.16) {
          for (let k = 1; k < 3; k++) rows.push(row.map((v, j) => lerp(prev[j], v, k/3)));
        }
        rows.push(row);
      }
      grid(
        id,
        cream,
        sleeve ? 36 : 40,
        rows.length - 1,
        (u, v) => {
          const [s, rx, ry] = rows[Math.round((1 - v) * (rows.length - 1))],
            a = (u - 0.5) * tau;
          const fall = ramp(0, 0.17, s) * (1 - ramp(length - 0.09, length - 0.045, s));
          const fold = 0.0026 * sin(6 * a + side * s * 4) + 0.0016 * cos(9 * a - side * s * 8);
          const ripple = 0.004 * sin(2 * a + s * 17) + 0.003 * cos(4 * a - 21 * s);
          return [(rx + fold * fall) * cos(a), (ry + fold * fall) * sin(a), -s + ripple * fall];
        },
        {
          wrap: true,
          mat: cloth,
          uv: (u, v, p) => [u * (sleeve ? 19 : 23), p[2] + length - (sleeve ? 0.032 : 0.044)],
          ao: (u, v, p) =>
            rows[Math.round((1 - v) * (rows.length - 1))][3] *
            (1 -
              (sleeve ? 0.19 : 0.23) *
                ramp(0.12, 0.95, -side * sin(u * tau - PI)) *
                (1 - ramp(0.05, 0.46, -p[2]))),
        },
      );

    }
    function sock(j) {
      // A single shaped knit foot: rounded heel, high instep and shallow toe box.
      const rows = [
        [-0.062, 0.004, 0.004, -0.042],
        [-0.058, 0.029, 0.025, -0.04],
        [-0.044, 0.043, 0.036, -0.04],
        [-0.021, 0.047, 0.041, -0.035],
        [0.008, 0.048, 0.046, -0.03],
        [0.04, 0.048, 0.04, -0.036],
        [0.073, 0.05, 0.033, -0.043],
        [0.105, 0.055, 0.029, -0.047],
        [0.136, 0.054, 0.028, -0.048],
        [0.157, 0.045, 0.024, -0.048],
        [0.17, 0.03, 0.017, -0.048],
        [0.177, 0.002, 0.002, -0.048],
      ];
      grid(
        j,
        ivory,
        22,
        rows.length - 1,
        (u, v) => {
          const [x, ry, rz, z] = rows[Math.round(v * (rows.length - 1))];
          return [x, ry * power(cos(u * tau)), z + rz * power(sin(u * tau))];
        },
        { wrap: true, ao: (u, v, p) => 0.81 + 0.19 * ramp(-0.076, -0.04, p[2]) },
      );
      oval(j, ivory, [0, 0, 0.003], [0.049, 0.044, 0.078], 0, 18);
      cord(
        j,
        0xe3c6b1,
        curve(20, (t) => [
          0.134 + 0.01 * sin(PI * t),
          0.054 * cos(PI * t),
          -0.048 + 0.028 * sin(PI * t),
        ]),
        0.0017,
        0,
        5,
      );
    }
    function hand(j, side) {
      // Fingers extend along hand X; -Z is the palm. Index has its own hinge
      // for the switch, a pointing gesture and alternating key presses.
      oval(j, skin, [0.006, 0, 0], [0.042, 0.032, 0.028], flesh);
      oval(j, skin, [0.043, 0, 0], [0.047, 0.041, 0.024], flesh, 18);
      for (let i = 0; i < 4; i++) {
        const y = (i - 1.5) * side * 0.0176,
          l = [0.054, 0.06, 0.055, 0.043][i],
          w = 0.0102 - i * 0.00043;
        const bone = j + (i === 0 ? 2 : 1);
        const joints = [
          [0.062, y * 0.91, 0.003],
          [0.078, y, 0.004],
          [0.076 + l * 0.58, y * 1.05, 0],
          [0.076 + l, y * 1.12, -0.008],
        ];
        cord(bone, skin, joints, [w * 1.18, w, w * 0.93, w * 0.83], flesh, 9);
        oval(bone, skin, joints[3], [w * 0.88, w * 0.84, w * 0.84], flesh, 10);
        oval(
          bone,
          0xffd4bf,
          add(joints[3], [-0.003, 0, w * 0.75]),
          [0.006, 0.005, 0.0018],
          flesh,
          8,
        );
      }
      const thumb = [0.062, -side * 0.042, -0.023];
      oval(j, skin, [0.036, -side * 0.03, -0.009], [0.028, 0.017, 0.02], flesh);
      cord(
        j,
        skin,
        [[0.032, -side * 0.029, -0.006], [0.046, -side * 0.044, -0.013], thumb],
        [0.017, 0.014, 0.012],
        flesh,
        10,
      );
      oval(j, skin, thumb, [0.013, 0.012, 0.012], flesh);
    }
    batch('body', () => {
      oval(26, 0xece0c5, [0, 0, 0.001], [0.111, 0.168, 0.094], 0, 24);
      shirt();
      for (let i = 0; i < 2; i++) {
        const side = 2 * i - 1;
        sleeveOrLeg(leg(i), side, false);
        sock(leg(i) + 3);
        sleeveOrLeg(arm(i), side, true);

      }
    });

    for (let i=0;i<2;i++) {
      const side=i*2-1;
      batch('hand'+i,()=>hand(arm(i)+3,side));
      // The thumb opposes the curled fingers. The open channel between the
      // pads is defined in the same local frame as the two chopsticks.
      batch('pinch'+i,()=>{
        const j=prop+1;
        const pt=(x,y,z)=>[x,side*y,z];
        oval(j,skin,pt(-.042,-.062,.033),[.033,.033,.028],flesh,18);
        oval(j,skin,pt(-.018,-.033,.032),[.044,.039,.025],flesh,22,frame(zero,side*.74));
        const finger=(path,r)=>{
          const pts=path.map(v=>pt(...v));
          cord(j,skin,pts,r,flesh,12);
          oval(j,skin,pts.at(-1),Array(3).fill(r.at(-1)),flesh,12);
        };
        finger([[.002,-.018,.036],[.022,-.003,.032],[.032,.009,.023],[.03,.009,.012]], [.013,.011,.01,.009]);
        finger([[-.007,-.008,.033],[.002,.014,.027],[.01,.021,.013],[.012,.019,.003]], [.013,.011,.01,.009]);
        finger([[-.024,-.006,.031],[-.018,.015,.026],[-.009,.023,.009],[-.005,.02,-.005]], [.012,.011,.01,.009]);
        finger([[-.039,-.013,.028],[-.035,.009,.021],[-.029,.023,.009],[-.024,.023,-.002]], [.011,.01,.009,.008]);
        finger([[-.026,-.043,.025],[-.003,-.037,.007],[.014,-.025,-.006],[.022,-.009,-.014]], [.018,.015,.013,.011]);
      });
    }
    // Props share the body depth pass, but only the current range is submitted.
    batch('drink', () => {
      lathe(prop, jade, [
        [0.001, -0.058],
        [0.035, -0.058],
        [0.043, -0.054],
        [0.049, 0.039],
        [0.049, 0.052],
        [0.046, 0.054],
        [0.043, 0.05],
        [0.042, 0.016],
        [0.001, 0.015],
      ]);
      lathe(prop, ivory, [
        [0.049, 0.037],
        [0.0496, 0.044],
      ]);
      lathe(prop, brass, [
        [0.0492, 0.047],
        [0.0493, 0.051],
      ]);
      lathe(prop, 0x734532, [
        [0.043, 0.027],
        [0.041, 0.026],
        [0.001, 0.026],
      ]);
      cord(
        prop,
        jade,
        curve(18, (t) => [0, 0.042 + 0.039 * sin(PI * t), 0.033 * cos(PI * t)]),
        0.008,
        enamel,
        10,
      );
    });
    batch('tv', () => {
      pad(prop, ink, [0, 0, 0], [0.079, 0.024, 0.009], 0.012);
      pad(prop, 0x52526a, [0, 0, 0.009], [0.073, 0.02, 0.0015], 0.009);
      for (let i = 0; i < 4; i++)
        for (let d of [-1, 1])
          oval(
            prop,
            i === 3 && d === 1 ? 0xf47263 : ivory,
            [-0.01 + 0.022 * i, d * 0.009, 0.011],
            [0.006, 0.005, 0.0025],
          );
      oval(prop, 0xa0a2ac, [-0.042, 0, 0.012], [0.012, 0.012, 0.003]);
    });
    batch('clean', () => {
      cord(prop, 0xc1cfca, [zero, [0, 0, 1.22]], 0.012, enamel, 10);
      cord(
        prop,
        jade,
        [
          [0, 0, 1.015],
          [0, 0, 1.233],
        ],
        0.017,
        enamel,
        10,
      );
      oval(prop, jade, [0, 0, 1.232], [0.017, 0.017, 0.018]);
      pad(prop + 1, ivory, zero, [0.068, 0.157, 0.015], 0.018);
      pad(prop + 1, jade, [0, 0, 0.022], [0.06, 0.146, 0.011], 0.013, enamel);
      oval(prop + 1, 0x44676d, [0, 0, 0.034], [0.03, 0.026, 0.024]);
    });
    batch('play', () => {
      cord(
        prop,
        brass,
        [
          [-0.102, 0, 0],
          [0.47, 0, 0],
        ],
        [0.006, 0.003],
      );
      cord(
        prop,
        wine,
        [
          [-0.11, 0, 0],
          [0.045, 0, 0],
        ],
        0.011,
      );
      cord(prop + 1, ivory, [zero, [0.33, 0, 0]], 0.0025, 0, 5);
      oval(prop + 1, 0xf4b346, [0.33, 0, 0], [0.026, 0.026, 0.026], enamel);
      for (let i = -1; i <= 1; i++)
        oval(
          prop + 1,
          i ? 0x5db8b8 : 0xe46564,
          [0.374, i * 0.015, 0],
          [0.044, 0.012, 0.009],
          0,
          10,
          frame(zero, i * 0.41),
        );
    });
    batch('laundry', () => {
      for (let i = 0; i < 3; i++) {
        const z = i * 0.062,
          x = i === 1 ? 0.021 : 0;
        pad(
          prop,
          [0xb8d4d3, ivory, 0xd9a198][i],
          [x, 0, z],
          [0.123, 0.179 - i * 0.009, 0.036],
          0.037,
        );
        for (let k = 0; k < 2; k++)
          cord(
            prop,
            i === 1 ? jade : ivory,
            [
              [x + 0.122, -0.14, z + k * 0.01],
              [x + 0.122, 0.14, z + k * 0.01],
            ],
            0.0026,
          );
      }
    });
    batch('groom', () => {
      cord(
        prop,
        jade,
        [
          [-0.075, 0, 0],
          [0.073, 0, 0],
          [0.128, 0, 0],
        ],
        [0.009, 0.007, 0.005],
        enamel,
      );
      oval(prop, ivory, [0.121, 0, -0.006], [0.018, 0.007, 0.009]);
    });
    batch('eat', () => {
      lathe(prop, 0x6997ab, [
        [0.001, -0.043],
        [0.042, -0.043],
        [0.048, -0.036],
        [0.068, -0.021],
        [0.083, 0.009],
        [0.087, 0.035],
        [0.082, 0.039],
        [0.077, 0.032],
        [0.001, 0.017],
      ]);
      lathe(prop, ivory, [
        [0.086, 0.024],
        [0.087, 0.03],
      ]);
      oval(prop, ivory, [0, 0, 0.027], [0.077, 0.077, 0.023]);
      for (let i = 0; i < 8; i++)
        oval(
          prop,
          [0xe58947, 0x9ab658, 0xefc379][i % 3],
          [0.053 * sin(i * 2.4), 0.041 * cos(i * 2.4), 0.045],
          [0.014, 0.011, 0.009],
        );
      for (const d of [-1, 1])
        cord(
          prop + 1,
          0x8f4730,
          [
            [-0.086, d * 0.012, 0],
            [0.136, d * 0.003, 0],
          ],
          [0.004, 0.002],
        );
      oval(prop + 1, 0xefc379, [0.136, 0, 0], [0.012, 0.01, 0.009]);
    });
    batch('sleep', () => {
      // Folded temples, nose bridge and rounded frames on the pillow side.
      for (const d of [-1, 1]) {
        cord(
          prop,
          ink,
          curve(24, (t) => [0.037 * cos(t * tau), d * 0.065 + 0.055 * sin(t * tau), 0.008]),
          0.0036,
          enamel,
        );
        cord(
          prop,
          0x493631,
          [
            [0, d * 0.12, 0.008],
            [0.013, d * 0.11, 0],
            [0.014, -d * 0.02, 0.002],
            [0.003, -d * 0.05, 0],
          ],
          0.003,
        );
        oval(prop, brass, [0, d * 0.12, 0.01], [0.005, 0.005, 0.005], enamel);
      }
      cord(
        prop,
        ink,
        [
          [0, -0.011, 0.009],
          [-0.006, 0, 0.011],
          [0, 0.011, 0.009],
        ],
        0.003,
      );
    });
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), batches };
  }
  const mesh = tailor();
  let program, vao, loc;
  function context() {
    program = gl.createProgram();
    function shader(type, source) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
      gl.deleteShader(s);
    }
    shader(
      gl.VERTEX_SHADER,
      `
      layout(location=0) in vec3 pos; layout(location=1) in vec3 normal;
      layout(location=2) in vec3 dye; layout(location=3) in float joint;
      layout(location=4) in vec2 weave; layout(location=5) in float material;
      uniform mat4 bones[30]; uniform vec3 rightV, upV, eyeV, origin, bodyOrigin;
      uniform vec2 shift; uniform bool indoors; uniform float mirror, bodyScale, bodyWidth;
      out vec3 C, N, P; out vec2 uv; flat out int kind, part;
      void main(){
        int i=int(joint); float f=fract(joint); mat4 b=bones[i];
        if(f>0.) b=(1.-f)*b+f*bones[min(i+1,29)];
        P=(b*vec4(pos,1.)).xyz; N=mat3(b)*normal;
        // Sweep a single cloth surface along a quadratic fillet. Keep rings
        // perpendicular to the tangent instead of collapsing them at a bend.
        if(i==4||i==8||i==12||i==18) {
          float hinge=i<12?.346:.252, span=i<12?.147:.117;
          mat4 distal=bones[i+2];
          float t=clamp((hinge+span+pos.z)/(2.*span),0.,1.);
          vec3 upper=b[2].xyz, lower=distal[2].xyz;
          vec3 axis=normalize(mix(lower,upper,t));
          vec3 side=b[1].xyz;
          mat3 ring=mat3(cross(side,axis),side,axis);
          vec3 center=b[3].xyz-hinge*upper;
          center+=span*(upper*t*t-lower*(1.-t)*(1.-t));
          center+=upper*max(pos.z+hinge-span,0.)+lower*min(pos.z+hinge+span,0.);
          // Pull the sleeve cap into the yoke, following the torso when reaching.
          if(i>=12) {
            float cap=smoothstep(-.09,.06,pos.z);
            vec3 socket=bones[2][1].xyz*(i==12?1.:-1.);
            center+=cap*(.031*socket+.014*bones[2][2].xyz);
          }
          P=center+ring*vec3(pos.xy,0.);
          N=ring*normal;
        }
        C=dye; uv=weave; kind=int(material); part=i;
        if(bodyScale!=1. || bodyWidth!=1.){
          vec3 d=P-bodyOrigin;
          if(kind==4||kind==5) P.xy=bodyOrigin.xy+d.xy*(bodyScale*bodyWidth);
          else P=bodyOrigin+vec3(d.xy*(bodyScale*bodyWidth), d.z*bodyScale);
        }
        vec3 q=P;
        if(mirror==-1.) q.z=-q.z;
        if(mirror==-2.) q.y=15.8644-q.y;
        if(mirror==-3.) q.x=15.72374-q.x;
        q-=origin;
        if(indoors){
          float z=-dot(q,eyeV);
          gl_Position=vec4(dot(q,rightV),dot(q,upV),1.005*z-.086,z);
        }else gl_Position=vec4(dot(q,rightV)+shift.x,dot(q,upV)+shift.y,2.*(4.-P.z)/5.-1.,1.);
      }`,
    );
    shader(
      gl.FRAGMENT_SHADER,
      `
      in vec3 C, N, P; in vec2 uv; flat in int kind, part; out vec4 col;
      uniform vec3 eyeV, origin, soles[4], chest, face, clothTint, trimTint, skinTint;
      uniform float mirror, lightLevel, floorZ, seated; uniform bool indoors;
      float bell(vec2 q){return exp(-dot(q,q));}
      void main(){
        if((mirror==-2.&&P.y>7.927)||(mirror==-3.&&P.x>7.857)||(mirror==-1.&&P.z<.006))discard;
        if(kind==4||kind==5){
          float a=0.;
          if(kind==4){
            a=(.23*bell(uv*3.5)+.13*bell((uv-vec2(.115,.055))*2.6))*(1.-seated);
            for(int i=0;i<4;i++){
              vec3 d=soles[i]-P;
              float k=dot(d.xy,d.xy);
              a+=(1.-a)*(.61*exp(-k/.004)+.21*exp(-k/.009))*exp(-max(0.,d.z)*32.);
            }
          }else a=.5*seated*bell(uv*2.);
          a*=1.-smoothstep(.71,1.,max(abs(uv.x),abs(uv.y)));
          col=vec4(vec3(.098,.063,.061)*a,a);return;
        }
        vec3 viewer=origin;
        if(mirror==-1.) viewer.z=-viewer.z;
        if(mirror==-2.) viewer.y=15.8644-viewer.y;
        if(mirror==-3.) viewer.x=15.72374-viewer.x;
        vec3 V=indoors ? normalize(viewer-P) : eyeV;
        vec3 n=normalize(N), L=normalize(vec3(-.5,-.38,.87)+.44*V);
        float rim=pow(1.-clamp(abs(dot(n,V)),0.,1.),3.);
        float diff=.5+.5*dot(n,L);
        vec3 base=C;
        if(kind==1){
          base=(base/vec3(1.,.957,.863))*clothTint;
          // Integrate fine pinstripes over a pixel footprint; fade to the mean
          // rather than scintillating as the camera crosses the room.
          float w=max(.001,fwidth(uv.x));
          float d=abs(fract(uv.x+.5)-.5);
          float band=(1.-smoothstep(.041-w*.54,.041+w*.54,d))*min(1.,.145/w);
          base*=1.-vec3(.20,.32,.28)*mix(band,.082,smoothstep(.32,.84,w));
          float aa=max(.00035,.54*fwidth(uv.y));
          float welt=(1.-smoothstep(.0034-aa,.0034+aa,abs(uv.y)))*min(1.,.0068/aa);
          base=mix(base,trimTint,welt);
        }
        vec3 shade=mix(vec3(.584,.54,.565),vec3(.983,.969,.94),diff)+.081*n.z;
        vec3 rgb=base*shade+rim*(.086*base+vec3(.045,.04,.032));
        float spec=max(0.,dot(n,normalize(L+V)));
        if(kind==2) rgb+=vec3(.38,.34,.29)*pow(spec,35.);
        if(kind==3) {
          diff=.5+.5*dot(n,normalize(vec3(-.46,-.43,.92)+.88*V));
          float soft=.68+.342*diff+.066*n.z;
          rgb=skinTint*soft+vec3(.064,.018,.012)*(1.-diff)+.04*pow(spec,12.);
          rgb+=.086*rim;
        }
        if(kind==1) rgb+=vec3(.042,.039,.033)*pow(spec,9.);
        rgb*=.78+.22*smoothstep(0.,.145,P.z-floorZ);
        rgb*=1.-(kind==3?.12:.26)*(1.-smoothstep(.152,.32,distance(P,face)));
        if(part>=12&&part<24) rgb*=.76+.24*smoothstep(.122,.26,distance(P,chest));
        col=vec4(rgb*mix(vec3(.396,.43,.536),vec3(1.026,1.012,1.),lightLevel),1.);
      }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    loc = Object.fromEntries(
      'bones rightV upV eyeV origin bodyOrigin shift indoors mirror bodyScale bodyWidth lightLevel soles chest face floorZ seated clothTint trimTint skinTint'
        .split(' ')
        .map((k) => [k, gl.getUniformLocation(program, k)]),
    );
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    [0, 3, 6, 9, 10, 12].forEach((offset, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, [3, 3, 3, 1, 2, 1][i], gl.FLOAT, false, 52, offset * 4);
    });
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    if (headRenderer) headRenderer.context();
  }
  // Analytic two-link IK. The intermediate frame follows the bisector so a
  // sharply bent sleeve or trouser knee keeps its volume. Bind pose is -Z.
  function limb(id, a, end, pole, l1, l2, sign) {
    const delta = sub(end, a),
      axis = unit(delta, [0, 0, -1]);
    const dist = max(0.001, hypot(...delta));
    const reach = clamp(dist, abs(l1 - l2) + 0.004, l1 + l2 - 0.0003);
    const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
    const dir = perpendicular(pole, axis);
    const hinge = add(
      add(a, axis, (along * dist) / reach),
      dir,
      sqrt(max(0, l1 * l1 - along * along)),
    );
    const up = sub(a, hinge),
      down = sub(hinge, end);
    const y = mul(unit(cross(dir, axis)), sign);
    function bind(index, position, z, depth, scale) {
      const vz = mul(z, scale);
      put(index, [add(position, vz, depth), cross(y, z), y, vz]);
    }
    const z1 = unit(up),
      z2 = unit(down);
    bind(id, a, z1, 0, hypot(...up) / l1);
    bind(id + 1, hinge, unit(add(z1, z2), mul(axis, -1)), l1, 1);
    bind(id + 2, end, z2, l1 + l2, hypot(...down) / l2);
  }

  function pose(s) {
    const {
      x = 0,
      y = 0,
      z = 0,
      angle = 0,
      t = 0,
      stride = 0,
      speed = 0,
      action = 'idle',
      u = 0,
      weight = 1,
      age = 0,
      light = 1,
      blink = 0,
    } = s;
    root = frame([x, y, z], angle);
    floorZ = z;
    activeProp = null;
    pinch = -1;
    const side = s.side > 0 ? 1 : -1,
      w = clamp(weight);
    const target = s.target && toLocal(s.target);
    const sleep = action === 'sleep' || action === 'sofa',
      lounge = action === 'tv';
    const desk = action === 'computer' || action === 'eat';
    const chair = lounge || desk;
    const seat = s.seat ? toLocal(s.seat) : [0, 0, sleep ? 0.73 : lounge ? 0.52 : 0.46];
    // Multi-stage biomechanics: step on clear floor -> sit facing outward on outer edge -> pivot & lift legs over edge -> recline.
    const stepIn = chair ? ramp(0, 0.48, w) : 0;
    const sit = chair ? ramp(0.4, 0.96, w) : 0;
    const sitSettle = chair ? ramp(0.72, 1, w) : w;
    const bedStep = sleep ? ramp(0, 0.28, w) : 0;
    const bedSit = sleep ? ramp(0.24, 0.52, w) : 0;
    const bedPivot = sleep ? ramp(0.5, 0.88, w) : 0;
    const lie = sleep ? ramp(0.58, 0.98, w) : 0;
    const relEdgeYaw =
      sleep && Number.isFinite(s.edgeYaw) ? atan2(sin(s.edgeYaw - angle), cos(s.edgeYaw - angle)) : 0;
    const bodyYaw = sleep ? relEdgeYaw * bedStep * (1 - bedPivot) : 0;
    const edgeStandL = s.edgeStand ? toLocal(s.edgeStand) : [0, 0, 0];
    const edgeSeatL = s.edgeSeat ? toLocal(s.edgeSeat) : [lerp(0, seat[0], 0.45), lerp(0, seat[1], 0.45), seat[2]];
    const edgeStand = [edgeStandL[0], edgeStandL[1], 0.752];
    const edgeHip = [edgeSeatL[0], edgeSeatL[1], max(0.56, edgeSeatL[2] + 0.06)];
    const preSeat = [seat[0] + (lounge ? 0.34 : 0.16), seat[1], 0.752];
    const moveStep = chair ? stepIn : bedStep;
    const moveActive = (chair ? sin(PI * stepIn) : sin(PI * bedStep)) * (1 - max(sit, bedSit));
    const stepCycle = moveStep * PI * 2;
    const bodyFwd = [cos(bodyYaw), sin(bodyYaw)];
    const bodyLeft = [-sin(bodyYaw), cos(bodyYaw)];
    const edgeLeft = [-sin(relEdgeYaw), cos(relEdgeYaw)];
    const spin = action === 'spin',
      conduct = action === 'conductOpen' || action === 'conductClose';
    const pull = action === 'pullOpen' || action === 'pullClose',
      knock = action === 'knock';
    const press = action === 'press',
      switchTask = knock || press || pull;
    const beat = (a, b, c, d) => ramp(a, b, u) * (1 - ramp(c, d, u));
    const catchCat = spin ? beat(0, 0.15, 0.92, 1) : 0;
    const carry = spin ? beat(0.15, 0.3, 0.78, 0.92) : 0;
    const cat = s.cat ? toLocal(s.cat) : [lerp(0.47, 0.324, carry), 0, 0.88 * carry];
    const five = conduct ? beat(0.01, 0.19, 0.35, 0.53) : 0;
    const sweep = conduct ? beat(0.53, 0.66, 0.91, 1) : 0;
    const arc = ramp(0.58, 0.89, u),
      open = action === 'conductOpen' ? arc : 1 - arc;
    const touch = press
      ? beat(0.18, 0.62, 0.66, 0.95)
      : knock
        ? beat(0.02, 0.21, 0.64, 0.95)
        : pull
          ? beat(0, 0.12, 0.9, 1)
          : 0;
    const reach = target || [0.49, 0.16 * side, 1.2];
    const bow = spin ? catchCat - carry : five;
    const squat = bow + touch * clamp((0.82 - reach[2]) / 0.65) * 0.9;
    const wave = sin(age * 1.86),
      tidy = action === 'clean' ? w : 0;
    const load = action === 'laundry' ? w * (0.5 - 0.5 * cos(age * 1.95)) : 0;
    const play = action === 'play' ? w : 0;
    const sipPhase = s.age == null ? u : (age % 5.2) / 5.2;
    const drink =
      action === 'drink' ? w * ramp(0.12, 0.41, sipPhase) * (1 - ramp(0.55, 0.83, sipPhase)) : 0;
    const bite =
      action === 'eat'
        ? w * ramp(0.13, 0.43, (age % 3.45) / 3.45) * (1 - ramp(0.55, 0.84, (age % 3.45) / 3.45))
        : 0;
    const breathe = sin(t * 1.99 + 0.18 * sin(t * 0.58));
    const shuffle = carry * beat(0.29, 0.37, 0.69, 0.76);
    const gait = ramp(0.006, 0.76, abs(speed)) * (1 - max(sit, lie, bow, catchCat));
    const phase = stride,
      legs = gait * sin(phase),
      swing = gait * cos(phase);
    // One half-cycle covers PI / 6.55 metres on the navigation clock.
    const length = (gait * PI) / (2 * 6.55);
    const drop =
      0.028 * gait * sin(phase) ** 2 +
      0.012 * shuffle * (1 + cos(u * 74)) +
      0.018 * moveActive * sin(stepCycle) ** 2;
    const hipYaw = -0.111 * legs - 0.06 * moveActive * sin(stepCycle) + bodyYaw,
      sway = -0.022 * swing + 0.012 * sin(0.98 * t) * (1 - gait) - 0.016 * moveActive * cos(stepCycle);
    const pelvis = [
      -0.089 * squat - 0.038 * load,
      sway * (1 - squat),
      0.759 - drop - 0.472 * squat - 0.099 * load,
    ];
    let hip = pelvis;
    if (chair) {
      hip = mix(pelvis, [preSeat[0], preSeat[1], pelvis[2]], stepIn);
      hip = mix(hip, add(seat, [lounge ? 0.045 : 0, 0, 0.096]), sit);
    } else if (sleep) {
      hip = mix(pelvis, [edgeStand[0], edgeStand[1], pelvis[2]], bedStep);
      hip = mix(hip, edgeHip, bedSit);
      hip = mix(hip, add(seat, [0.022, 0, 0.122]), bedPivot);
    }
    // Keep the planted feet under the mass when bending over a low control.
    const twist =
      0.112 * legs +
      0.023 * sin(t * 1.26) -
      side * (touch * 0.29 + five * 0.125) +
      tidy * 0.105 * wave +
      play * 0.115 * sin(age * 3.35 - .38) - .085 * side * bite;
    let lean =
      0.013 +
      0.041 * gait +
      0.005 * breathe +
      0.171 * tidy +
      (0.143 + .026 * sin(age * 3.35 - .77)) * play + .044 * bite +
      0.53 * load +
      0.946 * squat;
    if (switchTask)
      lean += touch * clamp((reach[0] - 0.44) * 1.22 + (0.98 - reach[2]) * 0.45, -0.035, 0.42);
    lean +=
      0.3 * sin(PI * sit) +
      0.22 * sin(PI * bedSit) * (1 - bedPivot) +
      (lounge ? -0.19 : 0.123) * sit -
      0.046 * carry;
    lean = lerp(lean, -1.47 + 0.005 * breathe, lie);
    const roll = -0.033 * swing + 0.016 * sin(t * 0.94) * (1 - gait) + shuffle * 0.047;
    const trunk = frame(hip, bodyYaw + twist * (1 - lie), lean, roll);
    const waist = frame(
      hip,
      bodyYaw + lerp(-0.111 * legs, twist, 0.45) * (1 - lie),
      lean * 0.87 - 0.19 * lie,
      roll * 0.5,
    );
    const hem = frame(hip, hipYaw, lean * 0.44 - 0.91 * lie, roll * 0.31);
    // Raise just the front edge of the jacket over the thighs.
    const gather = 0.067 * max(sit, bedSit * (1 - lie)) + 0.059 * squat;
    hem[0] = add(hip, hem[3], gather);
    hem[1] = mul(hem[1], 1 + 0.075 * shuffle + 0.104 * gait + 0.07 * load);
    hem[1] = add(hem[1], hem[3], gather * 5);
    const upperFrame = at(trunk, add(hip, trunk[3], 0.003 * breathe));
    put(0, hem);
    put(1, waist);
    put(2, upperFrame);
    put(26, frame(hip, hipYaw, -1.46 * lie));
    const torso = (x, y, z) => point(upperFrame, [x, y, z]);
    chest.set(point(root, torso(0, 0, 0.306)));
    const neck = torso(0.008, 0, 0.518);

    // Look at an object with the neck, not by rotating the whole figure.
    const glance = 0.119 * sin(t * 0.78) + 0.051 * sin(t * 1.83);
    let yaw = twist * 0.41 + glance * (1 - gait * 0.79);
    let pitch = 0.056 + 0.016 * breathe - 0.019 * legs;
    let tilt = -0.022 * cos(t * 0.9) + 0.012 * legs;
    const look = (p, k) => {
      const d = sub(p, add(neck, trunk[3], 0.165));
      yaw = lerp(yaw, clamp(atan2(d[1], max(0.074, d[0])), -0.62, 0.62), k);
      pitch = lerp(pitch, clamp(atan2(-d[2], hypot(d[0], d[1])) * 0.64, -0.38, 0.84), k);
    };
    if (switchTask) look(reach, touch);
    if (spin) look(add(cat, Z, 0.22), catchCat);
    if (conduct) {
      look([0.35, 0, 0.34], five);
      yaw += sweep * side * (open - 0.3) * 0.34;
      pitch -= 0.22 * sweep;
    }
    if (action === 'call') tilt += side * 0.12 * w;
    if (action === 'computer') {
      pitch += w * (0.065 + 0.164 * ramp(0.54, 0.94, sin(age * 1.5)));
      yaw *= 0.46;
    }
    if (action === 'tv') {
      pitch = lerp(pitch, 0.006 + 0.034 * wave, w);
      yaw *= 0.4;
    }
    if (action === 'eat') pitch += 0.31 * w - 0.18 * bite;
    pitch += 0.345 * tidy + 0.31 * load + 0.36 * play - 0.235 * drink;
    yaw = lerp(yaw, 0, lie);
    pitch = lerp(pitch, -1.382, lie);
    tilt = lerp(tilt, side * 0.29, lie);
    // The head pivots near the ears, not at the shirt. Limit the relative
    // pitch during a deep bend, then skin the upper cervical rings with it.
    pitch = clamp(pitch, lean - 0.49, lean + 0.65);
    const pivot = [0.004, 0, 0.562];
    const center = point(upperFrame, pivot);
    const gaze = frame(center, bodyYaw + yaw, pitch, tilt);
    put(3, at(gaze, sub(center, vector(gaze, pivot))));
    const head = at(gaze, point(gaze, [0.013, 0, 0.124]));
    put(null, head);
    info.t = t;
    info.blink = max(clamp(blink), ramp(0.38, 0.82, lie));
    info.smile = clamp(
      0.14 +
        0.035 * breathe +
        0.74 * catchCat +
        0.59 * five +
        0.55 * sweep +
        0.52 * play +
        0.12 * sit,
    );
    info.glasses = lie < 0.5;
    info.light = clamp(light);
    const lips = point(head, [0.127, 0, -0.084]);

    // Heel strike, planted travel, toe push and a faster recovery arc. Phase
    // belongs to the scheduler, so changing the playback speed cannot slip it.
    const pelvisFrame = frame(hip, hipYaw);
    for (let i = 0; i < 2; i++) {
      const d = i * 2 - 1,
        f = phase + (i ? 0 : PI),
        h = sin(f),
        lift = max(0, cos(f));
      const pushing = ramp(0.58, 1, -h),
        landing = ramp(0.7, 1, h);
      const step = shuffle * max(0, sin(u * 71 + d * PI * 0.5));
      const anklePitch = gait * (0.335 * pushing - 0.16 * landing + 0.128 * lift) - 0.11 * step;
      const rollUp =
        0.076 * cos(anklePitch) + max(0.135 * sin(anklePitch), -0.041 * sin(anklePitch));
      const start = point(pelvisFrame, [0, d * 0.087, 0]);
      const swingX = cos(f) > 0 ? h : (2 / PI) * Math.asin(clamp(h, -1, 1));
      let ankle = [
        length * swingX + 0.017 * d * (1 - gait) - 0.032 * gait * lift + 0.02 * step,
        d * (0.112 - 0.031 * gait + 0.065 * squat + 0.021 * shuffle),
        rollUp + 0.079 * gait * lift * lift + 0.057 * step,
      ];
      const forward = lounge ? 0.426 : 0.375;
      const onFloor = add(seat, [forward + d * 0.024, d * (lounge ? 0.161 : 0.114), 0]);
      const hang = clamp((seat[2] - 0.399) / 0.194);
      onFloor[2] = max(0.076 + 0.041 * hang, seat[2] - 0.372);
      const liftStep = moveActive * max(0, sin(stepCycle + i * PI)) * 0.055;
      let legPitch = anklePitch;
      if (chair) {
        const standAtSeat = [onFloor[0], onFloor[1], 0.076];
        const steppedAnkle = mix(ankle, standAtSeat, stepIn);
        steppedAnkle[2] += liftStep;
        ankle = mix(steppedAnkle, onFloor, sit);
        legPitch = anklePitch + sit * hang * (0.285 + d * 0.029);
      } else if (sleep) {
        // Keep both feet strictly on the clear floor outside the bed/sofa while sitting on edge,
        // then lift sequentially high OVER the mattress/sofa edge while pivoting 90 deg.
        const edgeFoot = [
          edgeStandL[0] + edgeLeft[0] * d * 0.115,
          edgeStandL[1] + edgeLeft[1] * d * 0.115,
          lerp(0.076, max(0.076, edgeSeatL[2] - 0.54), bedSit),
        ];
        const steppedAnkle = mix(ankle, edgeFoot, bedStep);
        steppedAnkle[2] += liftStep;
        const legSwing = i === 0 ? ramp(0.48, 0.86, w) : ramp(0.56, 0.94, w);
        const bedAnkle = add(seat, [0.698 - d * 0.017, d * 0.133, 0.087]);
        ankle = mix(steppedAnkle, bedAnkle, legSwing);
        const clearLift = max(0, seat[2] + 0.22 - ankle[2]);
        ankle[2] += (0.14 + clearLift * 0.85) * sin(PI * legSwing);
        legPitch = lerp(anklePitch, -1.31, legSwing);
      }
      const seatBend = max(sit, bedSit * (1 - lie));
      const pFwd = 1 - 0.97 * lie;
      const pSide = d * (0.094 + 0.36 * squat + 0.071 * seatBend);
      const pole = [
        bodyFwd[0] * pFwd + bodyLeft[0] * pSide,
        bodyFwd[1] * pFwd + bodyLeft[1] * pSide,
        0.15 * seatBend + lie,
      ];
      limb(leg(i), start, ankle, pole, thigh, calf, 1);
      const foot = frame(
        ankle,
        bodyYaw + d * (0.112 + 0.14 * squat + 0.11 * seatBend),
        legPitch,
        -0.29 * d * lie,
      );
      put(leg(i) + 3, foot);
      for (let k = 0; k < 2; k++)
        soles.set(point(root, point(foot, [k ? 0.116 : -0.008, 0, -0.076])), 6 * i + 3 * k);
    }
    seated = max(sit, bedSit, lie);
    put(floorBone, frame([hip[0] + 0.12 + 0.126 * max(sit, bedSit), hip[1], 0.004]));
    put(seatBone, [
      [seat[0] + 0.07 * sit, seat[1], seat[2] + 0.005],
      mul(X, 0.47 + 0.58 * lie),
      mul(Y, 0.48),
      Z,
    ]);

    // A grip is defined at the object or fingertip, not the wrist. Back out
    // the wrist from its contact frame before solving the arm chain.
    const hands = [];
    const bodyRot = frame(zero, bodyYaw);
    for (let i = 0; i < 2; i++) {
      const d = i * 2 - 1;
      const shoulder = torso(0.001, d * 0.176, 0.413 + 0.008 * d * swing);
      const pendulum = -d * legs,
        angle = 0.119 + 0.46 * pendulum + 0.026 * sin(t * 1.21 + d);
      const wrist = add(
        shoulder,
        vector(bodyRot, [0.451 * sin(angle), d * (0.054 + 0.022 * gait), -0.463 * cos(angle)]),
      );
      const palm = orient(
        wrist,
        vector(bodyRot, [sin(angle + 0.03), -0.035 * d, -cos(angle + 0.03)]),
        vector(bodyRot, [0.18, d, 0.07]),
      );
      hands.push({
        shoulder,
        palm,
        curl: 0.33,
        index: 0.23,
        pole: vector(bodyRot, [-0.91, 0.47 * d, -0.66]),
      });
    }
    function hand(
      d,
      amount,
      atPoint,
      aim,
      back,
      curl = 0.32,
      index = curl,
      offset = [0.059, 0, -0.018],
      pole,
    ) {
      if (amount <= 0) return;
      const h = hands[d === 1 ? 1 : 0],
        goal = orient(atPoint, aim, back);
      const p = sub(atPoint, vector(goal, offset));
      h.palm = orient(
        mix(h.palm[0], p, amount),
        mix(h.palm[1], goal[1], amount),
        mix(h.palm[3], goal[3], amount),
      );
      h.curl = lerp(h.curl, curl, amount);
      h.index = lerp(h.index, index, amount);
      if (pole) h.pole = mix(h.pole, pole, amount);
    }
    const object = (m, amount = w) => {
      if (amount <= 0.001) return;
      activeProp = action;
      const f = ramp(0.79, 1, amount);
      if (!f) activeProp = null;
      put(prop, [m[0], mul(m[1], f), mul(m[2], f), mul(m[3], f)]);
    };
    const grip = [0.061, 0, -0.032];
    for (const d of [-1, 1]) {
      if (sit) {
        const palm = add(hip, [0.278, d * 0.119, 0.119 + 0.008 * sin(age * 1.67 + d)]);
        hand(d, sit, palm, [1, -d * 0.21, -0.14], Z, 0.29, 0.21, undefined, [-0.77, d * 0.31, -1]);
      }
      if (bedSit || lie) {
        // Rest/brace hands gently on mattress edge beside hips while sitting & pivoting, never behind back.
        const brace = bedSit * (1 - lie);
        if (brace > 0.01) {
          const support = point(pelvisFrame, [0.06, d * 0.22, -0.04]);
          hand(
            d,
            brace * 0.85,
            support,
            vector(bodyRot, [0.65, d * 0.18, -0.75]),
            Z,
            0.16,
            0.12,
            undefined,
            vector(bodyRot, [-0.7, d * 0.45, -0.5]),
          );
        }
        if (lie) {
          const near = d === side && action !== 'sofa';
          const palm = near
            ? add(seat, [-0.505, d * 0.217, 0.172])
            : torso(0.155, d * 0.045, 0.221 + 0.052 * d);
          hand(
            d,
            lie,
            palm,
            near ? [-1, -d * 0.16, 0.19] : [-0.1, -d, 0.03],
            Z,
            0.39,
            0.26,
            undefined,
            near ? [0, d, -0.7] : [0.85, d * 0.52, -0.59],
          );
        }
      }
      if (spin) {
        // The anchor is the paw base. In cat-render the belly bottom is
        // .169 - .112 m above it, not at the centre of the spine. As the
        // cat turns broadside, support chest and haunches separately and
        // roll the fingertips up the outside, clear of the dangling paws.
        const cradle = ramp(0.005, 0.47, cat[2]);
        const contact = add(cat, [
          lerp(-0.025, 0.066, cradle),
          d * lerp(0.082, 0.061, cradle),
          lerp(0.079, 0.059 + d * 0.002, cradle),
        ]);
        const up = lerp(0.08, 0.44 + d * 0.04, cradle);
        hand(
          d,
          catchCat,
          contact,
          [1, -d * 0.14, up],
          [up, d * 0.05, -1],
          0.42 + 0.32 * cradle,
          0.36 + 0.32 * cradle,
          [0.059, 0, -0.024],
          [-0.75, d * 0.73, -1],
        );
      }
      if (conduct) {
        if (d === side)
          hand(
            d,
            five,
            [0.3, 0, 0.32],
            [0.06, -d * 0.21, 1],
            [-1, d * 0.12, 0],
            0.12,
            0.06,
            [0.065, 0, -0.024],
            [-1, d * 0.72, -0.92],
          );
        else hand(d, five, [0.222, d * 0.228, 0.344], [1, 0, -0.5], Z);
        const g = [
          0.39 - 0.16 * open,
          d * (0.092 + 0.484 * open),
          1.28 + 0.178 * sin(arc * PI) + 0.026 * d,
        ];
        hand(d, sweep, g, [0.61, d * (open - 0.2), 0.91], [0.66, d, -0.12], 0.22, 0.08, undefined, [
          -0.16,
          d * 0.36,
          -1,
        ]);
      }
    }
    if (switchTask) {
      const impact = beat(0.18, 0.28, 0.286, 0.397) + beat(0.447, 0.55, 0.556, 0.687);
      const goal = add(reach, X, knock ? -0.108 * (1 - impact) : 0);
      const aim = [
        1,
        clamp(reach[1] - side * 0.18, -0.48, 0.48),
        clamp(reach[2] - 1.1, -0.54, 0.58),
      ];
      const offset = press ? [0.139, -side * 0.029, -0.008] : knock ? [0.086, 0, 0.004] : grip;
      hand(
        side,
        touch,
        goal,
        aim,
        press ? Z : [0, side, 0.2],
        press ? 1.48 : 1.95,
        press ? 0 : 1.86,
        offset,
        [-0.58, side * 0.52, -1],
      );
    }
    if (lie >= 0.5) {
      activeProp = 'sleep';
      const glasses = action === 'sofa' ? [-0.777, -0.125, 0.009] : [-0.318, -side * 0.397, 0.011];
      put(prop, frame(add(seat, glasses), side * 1.41));
    }
    switch (action) {
      case 'drink': {
        const m = frame(zero, side > 0 ? 0 : PI, -side * 0.75 * drink);
        const rest = mix(
          torso(0.276, 0.105 * side, 0.289 + 0.015 * wave),
          target || [0.48, side * 0.09, 1.17],
          1 - ramp(0, 1.3, age),
        );
        const p = mix(rest, sub(lips, vector(m, [-side * 0.046, 0, 0.054])), drink);
        const mug = at(m, p);
        object(mug);
        hand(
          side,
          w,
          point(mug, [0, 0.07, 0]),
          [0.82, -side * 0.32, 0.32 + drink * 0.6],
          [0, side, 0.03],
          1.74,
          1.69,
          grip,
        );
        hand(
          -side,
          w,
          add(p, [-0.016, -side * 0.035, -0.061]),
          [1, side * 0.3, 0.18],
          [0, -side * 0.32, -1],
        );
        break;
      }
      case 'tv': {
        const lift = 0.5 + 0.5 * sin(1.41 * age);
        const p = add(hip, [0.307, side * 0.131, 0.171 + 0.069 * lift]);
        object(frame(p, -side * 0.14, -0.16 * lift), sitSettle);
        hand(
          side,
          sitSettle,
          add(p, X, -0.022),
          [1, -side * 0.14, 0.11],
          [0, side, -0.56],
          1.31,
          1.08,
          grip,
        );
        break;
      }
      case 'call': {
        const beckon = 0.5 - 0.5 * cos(age * 6.4);
        // Cup one hand beside the mouth and beckon to Cancan with the other.
        const cheek = point(head, [0.131, side * 0.088, -0.077]);
        hand(
          side,
          w,
          cheek,
          [0.27, -side * 0.17, 0.91],
          [0.54, side, 0.1],
          0.48,
          0.27,
          [0.064, 0, -0.02],
        );
        hand(
          -side,
          w,
          torso(0.301, -side * 0.172, 0.144 + 0.066 * beckon),
          [1, side * 0.08, 0.27 + 0.45 * beckon],
          [0.1, -side * 0.23, -1],
          0.26 + 0.9 * beckon,
          0.32 + 0.94 * beckon,
        );
        break;
      }
      case 'computer': {
        const keys = target || add(seat, [0.387, 0, 0.303]);
        for (const d of [-1, 1]) {
          const tap = sin(14 * age + 1.74 * d),
            p = add(keys, [
              0.025 * sin(age * 3 + d),
              d * 0.105 + 0.018 * wave,
              0.039 + 0.008 * tap,
            ]);
          hand(d, sitSettle, p, [1, -d * 0.29, -0.24], Z, 0.38 - 0.16 * tap, 0.39 + 0.29 * tap, undefined, [
            -0.51,
            d * 0.27,
            -1,
          ]);
        }
        break;
      }
      case 'eat': {
        const bowl = add(hip, [0.292, -side * 0.073, 0.391 + 0.009 * wave + 0.012 * bite]);
        object(frame(bowl), sitSettle > .79 ? 1 : 0);
        hand(
          -side,
          ramp(0,.79,sitSettle),
          add(bowl, [-.005, -side * .027, -.069]),
          [.69, side * .73, -.07],
          [0, -side * .08, -1],
          .29,
          .25,
          [.056,0,0],
          [-.2,-side*.45,-1],
        );
        // Lift clear of the rim first, then roll the wrist towards the lips.
        const tip = mix(add(bowl, [0, side * 0.027, 0.056]), add(lips,[.025,0,0]), bite);
        tip[2] += .028 * sin(PI * bite);
        tip[0] += .047 * sin(PI * bite);
        const stick = orient(zero, [-.32-.2*bite, -side*.84, -.59+.56*bite], Z);
        const hold = sub(tip, mul(stick[1], .136));
        const gripFrame = at(stick,hold);
        put(prop+1,gripFrame);
        const wrist=point(gripFrame,[-.044,-side*.074,.027]);
        hand(side, ramp(0,.79,sitSettle), wrist, [1,-side*.5,.23], Z,.65,.38,zero,[-.2,side*.62,-1]);
        if(activeProp) pinch=side===1?1:0;
        break;
      }
      case 'groom': {
        const brush = orient(zero, [-0.51, -side * 0.89, 0.28], [1, -side * 0.29, 0.23]);
        const hold = sub(
          add(lips, [0.011, 0.031 * sin(age * 15), 0.011 * sin(age * 9)]),
          mul(brush[1], 0.12),
        );
        object(at(brush, hold));
        hand(side, w, hold, [0.01, -side * 0.64, 0.86], [1, side * 0.31, 0.16], 1.64, 1.49, grip);
        break;
      }
      case 'laundry': {
        const bundle = mix(torso(0.268, 0, 0.202), target || [0.608, 0, 0.616], load);
        object(frame(bundle, 0, load * 0.094));
        for (const d of [-1, 1])
          hand(
            d,
            w,
            add(bundle, [0, d * 0.14, -0.038]),
            [1, -d * 0.48, 0.09],
            [0, d * 0.39, -1],
            0.51,
            0.48,
            grip,
          );
        break;
      }
      case 'clean': {
        const mop = [0.67 + 0.228 * wave, side * (0.104 + 0.165 * sin(age * 0.97)), 0.019];
        const pivot = add(mop, Z, 0.035),
          up = unit(sub([0.222, side * 0.153, 1.1], pivot));
        const v = perpendicular(Y, up);
        object([pivot, cross(v, up), v, up]);
        put(prop + 1, frame(mop, 0.21 * wave));
        for (const d of [-1, 1])
          hand(
            d,
            w,
            add(pivot, up, d === side ? 1.097 : 0.79),
            [1, -d * 0.41, 0.23],
            [0, d, 0.16],
            1.69,
            1.67,
            grip,
          );
        break;
      }
      case 'play': {
        const gripPoint = torso(
          0.294,
          side * 0.169 + 0.129 * sin(age * 3.35),
          0.128 + 0.047 * wave,
        );
        const tease = sin(age * 3.35 - 0.42);
        const aim = add(cat, [0.039, -side * 0.07 + 0.22 * tease, 0.55 - 0.066 * wave]);
        const wand = orient(gripPoint, sub(aim, gripPoint), Z);
        object(wand, w > .79 ? 1 : 0);
        const tip = point(wand, [0.47, 0, 0]);
        put(prop + 1, orient(tip, [-0.34, 0.65 * sin(age * 3.35 - 1.15), -1], X));
        hand(side, ramp(0,.79,w), gripPoint, [0.72, -side * 0.54, -0.47], [0, side, 0.2], 1.62, 1.27, grip);
        break;
      }
    }
    for (let i = 0; i < 2; i++) {
      const { shoulder, pole, palm, curl, index } = hands[i];
      const id = arm(i),
        delta = sub(palm[0], shoulder);
      // When a hand comes to the mouth, lead the elbow forwards and
      // down. Otherwise an upward reach can flip the elbow above the ear.
      const guide = mix(pole, [0.53, (i * 2 - 1) * 0.55, -1.24], ramp(-0.06, 0.14, delta[2]));
      const slide = clamp(hypot(...delta) - upper - lower + 0.008, 0, 0.046);
      const clavicle = add(shoulder, unit(delta), slide);
      limb(id, clavicle, palm[0], guide, upper, lower, -1);
      put(id + 3, palm);
      put(id + 4, compose(palm, rotateAt([0.066, 0, 0], curl)));
      put(id + 5, compose(palm, rotateAt([0.066, 0, 0], index)));
    }
  }

  function capture(appearance = null) {
    if (!root) return null;
    const scale = Number.isFinite(appearance?.scale) ? appearance.scale : 1;
    const widthScale = Number.isFinite(appearance?.widthScale) ? appearance.widthScale : 1;
    const headScale = Number.isFinite(appearance?.headScale) ? appearance.headScale : 1;
    const hMul = scale * headScale;
    const origin = [root[0][0], root[0][1], root[0][2]];
    const hm = new Float32Array(headMatrix);
    if (hMul !== 1) {
      for (let i = 0; i < 12; i++) hm[i] *= hMul;
    }
    if (scale !== 1 || widthScale !== 1) {
      hm[12] = origin[0] + (hm[12] - origin[0]) * scale * widthScale;
      hm[13] = origin[1] + (hm[13] - origin[1]) * scale * widthScale;
      hm[14] = origin[2] + (hm[14] - origin[2]) * scale;
    }
    const ch = new Float32Array([
      origin[0] + (chest[0] - origin[0]) * scale * widthScale,
      origin[1] + (chest[1] - origin[1]) * scale * widthScale,
      origin[2] + (chest[2] - origin[2]) * scale,
    ]);
    return {
      palette: new Float32Array(palette),
      headMatrix: hm,
      soles: new Float32Array(soles),
      chest: ch,
      info: {
        ...info,
        glasses: appearance?.glasses === false ? false : info.glasses,
        hairDark: appearance?.hairDark || null,
        hairLight: appearance?.hairLight || null,
        hairStyle: appearance?.hairStyle || 'parted',
        skinTint: appearance?.skinTint || [1.015, 0.799, 0.685],
        jawWidth: appearance?.jawWidth ?? 0.91,
        fem: appearance?.fem ?? 0,
        childFactor: appearance?.childFactor ?? 0,
        elderFactor: appearance?.elderFactor ?? 0,
      },
      pinch,
      activeProp,
      seated,
      floorZ,
      bodyOrigin: origin,
      bodyScale: scale,
      bodyWidth: widthScale,
      clothTint: appearance?.cloth || [1.0, 0.957, 0.863],
      trimTint: appearance?.trim || [0.53, 0.135, 0.223],
      skinTint: appearance?.skinTint || [1.015, 0.799, 0.685],
      head: [hm[12], hm[13], hm[14]],
    };
  }

  function draw(optics, mode, houseProgram, snap = null) {
    if (!snap && !root) return;
    const cur = snap || {
      palette,
      headMatrix,
      soles,
      chest,
      info,
      pinch,
      activeProp,
      seated,
      floorZ,
      bodyOrigin: root[0],
      bodyScale: 1,
      bodyWidth: 1,
      clothTint: [1.0, 0.957, 0.863],
      trimTint: [0.53, 0.135, 0.223],
      skinTint: [1.015, 0.799, 0.685],
    };
    if (!headRenderer && typeof createResidentHead === 'function')
      headRenderer = createResidentHead(gl);
    const batch = (name) => {
      const [start, count] = mesh.batches[name];
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 2 * start);
    };
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.disable(gl.CULL_FACE);
    gl.depthRange(0, 1);
    gl.uniformMatrix4fv(loc.bones, false, cur.palette);
    gl.uniform3fv(loc.origin, optics.origin);
    gl.uniform3fv(loc.bodyOrigin, cur.bodyOrigin);
    gl.uniform1f(loc.bodyScale, cur.bodyScale);
    gl.uniform1f(loc.bodyWidth, cur.bodyWidth ?? 1);
    gl.uniform3fv(loc.clothTint, cur.clothTint);
    gl.uniform3fv(loc.trimTint, cur.trimTint);
    gl.uniform3fv(loc.skinTint, cur.skinTint || [1.015, 0.799, 0.685]);
    gl.uniform3fv(loc.rightV, optics.right);
    gl.uniform3fv(loc.upV, optics.up);
    gl.uniform3fv(loc.eyeV, optics.eye);
    gl.uniform2fv(loc.shift, optics.shift);
    gl.uniform1i(loc.indoors, optics.inside);
    gl.uniform1f(loc.mirror, mode);
    gl.uniform1f(loc.lightLevel, cur.info.light);
    gl.uniform1f(loc.floorZ, cur.floorZ);
    gl.uniform1f(loc.seated, cur.seated);
    gl.uniform3fv(loc.soles, cur.soles);
    gl.uniform3fv(loc.chest, cur.chest);
    gl.uniform3fv(loc.face, cur.headMatrix, 12, 3);
    if (mode === 1) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      batch('floor');
      if (cur.seated > 0) batch('seat');
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    batch('body');
    for(let i=0;i<2;i++) batch((i===cur.pinch?'pinch':'hand')+i);
    if (cur.activeProp) batch(cur.activeProp);
    try {
      if (headRenderer) headRenderer.draw(optics, mode, cur.headMatrix, cur.info);
    } finally {
      // orbit.pass() continues with the house's transparent groups. Leave its
      // winding, textures, mirror FBO and premultiplied blend function intact.
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.bindVertexArray(null);
      gl.useProgram(houseProgram);
    }
  }
  context();
  return {
    pose,
    capture,
    draw,
    context,
    get head() {
      return [headMatrix[12], headMatrix[13], headMatrix[14]];
    },
  };
}
