// Local +X faces forward, +Y is the resident's left. Sculpt in millimetres;
// the head-to-world transform and all house camera coordinates are in metres.
function createResidentHead(gl) {
  const { sin, cos, PI, abs, max, min, sqrt, exp, pow, hypot, asin } = Math;
  const tau = 2 * PI;
  const clamp = (x) => min(1, max(0, x));
  const mix = (a, b, t) => a + (b - a) * t;
  function smooth(a, b, x) {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }
  const bell = (u, v = 0) => exp(-u * u - v * v);
  const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
  const sub = (a, b) => add(a, b, -1);
  const unit = (a) => {
    const d = hypot(...a) || 1;
    return [a[0] / d, a[1] / d, a[2] / d];
  };
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const skin = 0,
    ear = 1,
    crop = 2,
    lock = 3,
    wire = 4,
    acetate = 5,
    lens = 6;

  function sculpt() {
    const vertices = [],
      indices = [],
      far = [];
    // Each patch supplies a position and two local material coordinates. Take
    // smooth normals across wrapped seams, using the adjacent ring at a pole.
    function patch(kind, nu, nv, sample, flip = false) {
      const start = vertices.length / 9,
        row = nu + 1,
        points = [];
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) points.push(sample(i / nu, j / nv));
      // At room scale, reuse the same vertices, omitting intermediate rings.
      // Keep all the eyewire curves and the hairline's first two rows.
      const dx = kind === skin || kind === crop ? 4 : kind <= lock || nu === 8 ? 2 : 1;
      const dy = kind === skin || kind === crop ? 4 : kind === ear || kind === lock ? 3 : 1;
      for (let j = 0; j < nv; j += kind === crop && j < 2 ? 1 : dy) {
        const step = kind === crop && j < 2 ? 1 : min(dy, nv - j);
        for (let i = 0; i < nu; i += dx) {
          const a = start + j * row + i,
            b = a + step * row;
          far.push(a, a + dx, b, b, b + dx, a + dx);
        }
      }
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const k = j * row + i,
            p = points[k];
          const l = i ? -1 : nu - 1,
            r = i < nu ? 1 : 1 - nu;
          const along = (m) => sub(points[m + r], points[m + l]);
          let du = along(k);
          if (hypot(...du) < 0.0001) du = along(j ? k - row : k + row);
          const dv = sub(points[j < nv ? k + row : k], points[j ? k - row : k]);
          const n = unit(flip ? cross(dv, du) : cross(du, dv));
          vertices.push(p[0], p[1], p[2], ...n, kind, p[3] || 0, p[4] || 0);
          if (i < nu && j < nv) {
            const a = start + k,
              b = a + row;
            indices.push(a, a + 1, b, b, b + 1, a + 1);
          }
        }
    }
    // A lean, tapered jaw with high cheekbones and a defined chin. Retain a
    // common scalp datum for both the clipped sides and the longer top hair.
    function skull(a, b, face) {
      const s = sin(b),
        z = -9 + 159 * s,
        c = cos(a);
      const w = pow(max(0, 1 - pow(abs(s), 2.38)), 0.465);
      // Cheek to chin: a straighter, receding line rather than a round arc.
      const jaw = smooth(-18, -158, z),
        taper = 1 - 0.23 * jaw - 0.095 * smooth(-111, -166, z);
      const y = (134 - 2.8 * bell((z + 77) / 27)) * w * taper * sin(a);

      const x0 = -5 + 32 * smooth(-48, -171, z);
      const power = c > 0 ? 2.42 : 2.13;
      let x = x0 + (c > 0 ? 134 : -132) * w * pow(max(0, 1 - pow(abs(sin(a)), power)), 1 / power);
      if (face && c > 0.24) {
        const side = abs(y);
        // The nose is part of the face, not an attached ball. The broad base
        // blends into the cheeks while the smaller, lifted tip catches light.
        const nose = 14.1 * bell(y / 13.8, (z + 44) / 10.7) + 8.2 * bell(y / 12, (z + 28) / 27);
        const cheeks =
          1.2 * bell((side - 76) / 32, (z + 37) / 22) - 3.6 * bell((side - 82) / 32, (z + 86) / 28);
        const lids =
          3.1 * bell((side - 54) / 26, (z + 12) / 20) - 1.9 * bell((side - 54) / 34, (z + 6) / 34);
        const muzzle = 4.5 * bell(y / 39, (z + 83) / 19) + 1.8 * bell(y / 31, (z + 126) / 21);
        x += smooth(0.24, 0.55, c) * (nose + cheeks + lids + muzzle);
      }
      return [x, y, z];
    }
    // Extra samples at the front and around the nose, fewer on the occiput.
    patch(skin, 112, 68, (u, v) => {
      const a = tau * (u - 0.5),
        b = PI * (v - 0.5);
      return skull(a - 0.59 * sin(a), b - 0.19 * sin(2 * b) - 0.11 * cos(b) ** 2, true);
    });
    for (const d of [-1, 1]) {
      // Rolled helix with an inset, peach-tinted bowl and a plump earlobe.
      patch(
        ear,
        32,
        24,
        (u, v) => {
          const a = u * tau,
            b = PI * (v - 0.5),
            h = sin(b),
            t = cos(b) * sin(a),
            f = cos(b) * cos(a);
          const bowl = bell((t - 0.13) / 0.54, (h - 0.06) / 0.6) * smooth(0, 0.7, f);
          const x = 19 * f - 11 * bowl,
            y = 28 * t * (1 + 0.11 * h) + 3 * h;
          return [
            14 + 0.81 * x - 0.586 * y - 5 * h,
            d * (130 + 0.586 * x + 0.81 * y),
            -29 + 39 * h,
            bowl,
            t,
          ];
        },
        d < 0,
      );
    }

    // A continuous two-block cut. The soft part is a groove running back
    // from the forehead; the temples, nape and crown share one silhouette.
    const partY = (x) => -21 - 0.12 * x;
    const line = (a) => {
      const q = abs(a);
      return (
        76 +
        25 * bell((a + 0.273) / 0.28) -
        8 * bell((a - 0.34) / 0.39) -
        82 * smooth(0.67, 1.25, q) +
        15 * smooth(1.27, 1.53, q) -
        94 * smooth(1.51, 2.9, q)
      );
    };
    function hair(a, t) {
      const z = line(a),
        b = mix(asin((z + 9) / 159), PI / 2, t);
      const [x, y, h] = skull(a, b, false),
        w = cos(b);
      const k = smooth(0, 0.14, t),
        long = smooth(-11, 92, h),
        top = smooth(30, 145, h);
      const side = smooth(0.24, 0.94, abs(sin(a))),
        front = smooth(0, 0.95, cos(a));
      const groove = bell((y - partY(x)) / 14) * smooth(-68, 50, x);
      const vol = 4 + long * (12 + 8 * side + 7 * front) + 5 * side * bell((h - 60) / 38);
      const r = mix(-4, vol, k) * w;
      return [
        x + r * cos(a),
        y + r * sin(a),
        h + sin(b) * mix(-6, 4 + 10 * top + 4 * front * w + 2.8 * (y / 110) - 7 * groove, k),
      ];
    }
    patch(crop, 144, 48, (u, v) => {
      const a = (u - 0.5) * tau,
        p = hair(a, v);
      return [...p, p[2] - line(a), cos(a)];
    });
    // Place a flattened section perpendicular to a swept centreline. The
    // surface normal follows the skull, so a curled end doesn't twist at
    // its lowest point. Width and depth are authored separately per knot.
    function sweep(nodes, seed) {
      const last = nodes.length - 1;
      function sample(t) {
        const q = clamp(t) * last,
          i = min(last - 1, Math.floor(q)),
          f = q - i;
        const a = nodes[max(0, i - 1)],
          b = nodes[i],
          c = nodes[i + 1],
          d = nodes[min(last, i + 2)];
        return b.map(
          (v, j) =>
            v +
            0.5 *
              f *
              (c[j] -
                a[j] +
                f * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + f * (3 * (v - c[j]) + d[j] - a[j]))),
        );
      }
      const rows = last * 6;
      const frames = Array.from({ length: rows + 1 }, (_, i) => {
        const v = i / rows,
          p = sample(v),
          t = unit(sub(sample(v + 0.001), sample(v - 0.001)));
        const n = unit([p[0] + 5, p[1] * 1.03, (p[2] + 9) * 0.81]);
        const side = unit(cross(n, t)),
          out = cross(t, side);
        return { p, t, side, out };
      });
      patch(lock, 12, rows, (u, v) => {
        const { p, side, out } = frames[Math.round(v * rows)],
          a = u * tau;
        const edge = cos(a),
          scale = sin(a),
          thickness = max(0.06, p[4]);
        const pos = add(add(p.slice(0, 3), side, max(0.06, p[3]) * edge), out, thickness * scale);
        return [...pos, edge, v + seed * 0.019];
      });
    }
    // Left: the longer bank folds away from the part then curls back at
    // the brow. Right: a shorter sweep leaves the other brow exposed.
    const banks = [
      [
        [29, -23, 144, 2, 1],
        [68, 7, 151, 25, 10],
        [90, 68, 128, 27, 12],
        [79, 115, 88, 24, 11],
        [61, 135, 45, 9, 5],
        [53, 132, 23, 0.2, 0.2],
      ],
      [
        [46, -27, 134, 1, 1],
        [92, 7, 145, 25, 11],
        [120, 62, 116, 26, 13],
        [122, 88, 80, 19, 10],
        [104, 106, 51, 10, 5],
        [94, 111, 35, 0.3, 0.2],
      ],
      [
        [54, -28, 130, 1, 1],
        [105, 6, 139, 24, 12],
        [134, 51, 106, 27, 12],
        [137, 68, 76, 19, 10],
        [128, 81, 53, 9, 5],
        [116, 94, 46, 0.3, 0.3],
      ],
      [
        [63, -27, 127, 1, 1],
        [107, -2, 136, 22, 13],
        [143, 35, 106, 22, 12],
        [149, 42, 80, 19, 9],
        [144, 36, 55, 10, 6],
        [136, 15, 42, 0.3, 0.2],
      ],
      [
        [80, -26, 125, 1, 1],
        [120, -12, 125, 18, 9],
        [146, -1, 98, 18, 10],
        [151, 3, 78, 12, 7],
        [147, -4, 62, 7, 4],
        [137, -17, 52, 0.2, 0.2],
      ],
      [
        [70, -22, 129, 1, 1],
        [112, 20, 130, 13, 7],
        [144, 51, 91, 13, 7],
        [145, 54, 65, 7, 4],
        [137, 46, 46, 0.3, 0.3],
      ],
      [
        [31, -25, 137, 1, 1],
        [67, -64, 139, 23, 11],
        [75, -105, 114, 24, 12],
        [65, -135, 76, 22, 11],
        [55, -138, 42, 10, 6],
        [49, -132, 19, 0.3, 0.3],
      ],
      [
        [45, -28, 134, 1, 1],
        [86, -55, 138, 23, 10],
        [107, -92, 109, 24, 12],
        [105, -114, 75, 19, 9],
        [91, -122, 49, 11, 6],
        [75, -125, 28, 0.4, 0.3],
      ],
      [
        [61, -25, 126, 1, 1],
        [101, -58, 131, 21, 11],
        [126, -80, 102, 20, 11],
        [129, -91, 76, 18, 9],
        [122, -97, 56, 8, 5],
        [114, -102, 40, 0.3, 0.3],
      ],
      [
        [74, -25, 123, 1, 1],
        [113, -51, 123, 18, 11],
        [137, -65, 97, 20, 11],
        [139, -72, 80, 15, 7],
        [135, -73, 63, 8, 4],
        [128, -67, 48, 0.3, 0.2],
      ],
      [
        [84, -24, 119, 1, 1],
        [120, -44, 117, 13, 7],
        [143, -56, 94, 17, 9],
        [144, -59, 77, 12, 6],
        [137, -58, 64, 6, 4],
        [128, -48, 56, 0.2, 0.2],
      ],
    ];
    for (const [i, bank] of banks.entries()) {
      // Offset the part, soften the two unequal curls and tuck the fringe
      // towards the forehead as it reaches the brow.
      sweep(
        bank.map(([x, y, z, w, h], j) => {
          const f = j / (bank.length - 1),
            k = smooth(68, 148, x);
          x -= k * (7 + 4 * smooth(0.6, 1, f));
          y -= k * (8 + 5 * sin(PI * f)) * (1 - smooth(50, 122, abs(y)));
          z += k * (4 + 3 * sin(i * 2.3)) * smooth(0.6, 1, f);
          return [x, y, z, w, h];
        }),
        i,
      );
    }
    // Small bevels trace the outside of the fringe. The tips follow a
    // curve into the cut instead of sticking straight out from the face.
    const folds = [
      [
        [60, -26, 139, 1, 1],
        [101, -13, 140, 10, 5],
        [132, 6, 117, 12, 6],
        [147, 21, 86, 11, 5],
        [139, 19, 60, 6, 3],
        [133, 6, 46, 0.25, 0.2],
      ],
      [
        [51, -17, 144, 1, 1],
        [90, 18, 151, 10, 5],
        [124, 60, 115, 13, 5],
        [134, 71, 82, 9, 5],
        [126, 71, 62, 5, 3],
        [119, 68, 50, 0.2, 0.2],
      ],
      [
        [58, -34, 133, 1, 1],
        [93, -67, 135, 11, 5],
        [119, -95, 101, 12, 6],
        [122, -101, 78, 8, 4],
        [109, -106, 52, 0.2, 0.2],
      ],
      [
        [55, -32, 134, 2, 1],
        [103, -52, 134, 10, 5],
        [128, -68, 109, 9, 4],
        [139, -72, 85, 7, 3],
        [131, -65, 64, 0.2, 0.2],
      ],
    ];
    folds.forEach(sweep);
    // Carry the part across the crown in two fans. Loft is low at the
    // centre and at the ear, fullest just above the temples.
    for (const d of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const x = 54 - 17 * i,
          f = i / 7,
          y = partY(x),
          dz = 2.6 * cos(i * 1.72) + d * 1.8;
        sweep(
          [
            [x, y, 151 - 0.0026 * x * x, 2, 2],
            [x + 12, y + 29 * d, 162 - 0.0034 * x * x + dz, 20, 8],
            [x + 19 - 20 * f, d * 82, 142 - 0.003 * x * x + dz, 25, 11],
            [x + 13 - 22 * f, d * (126 - 11 * f ** 5), 102 - 0.0036 * x * x + dz, 24, 10],
            [x + 1 - 16 * f, d * (143 - 20 * f ** 5), 66 - 0.004 * x * x + dz, 17, 8],
            [
              x - 16 - 17 * f,
              d * (124 - 30 * f ** 5),
              34 - 0.003 * x * x + dz + 6 * sin(i * 2.4),
              0.25,
              0.25,
            ],
          ],
          i + d,
        );
      }
    }
    // A few finer curves follow the main sweep and bridge the part into
    // the back. They catch light without floating off the main silhouette.
    for (const d of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = 54 - 26 * i,
          y = partY(x),
          z = 5 * cos(2 * i + d);
        sweep(
          [
            [x - 13, y, 147, 1, 1],
            [x - 9, y + d * 15, 157 - 0.002 * x * x, 11, 5],
            [x + 7, y + 43 * d, 164 - 0.0031 * x * x + 0.6 * z, 13, 6],
            [x + 20, y + 68 * d, 148 - 0.0035 * x * x, 11, 4],
            [x + 27, y + 89 * d, 109 - 0.004 * x * x, 0.2, 0.2],
          ],
          i + 10,
        );
      }
    }
    // A cowlick at the rear of the part blends the two banks into the nape.
    for (let i = -3; i <= 3; i++) {
      const y = i * 13;
      sweep(
        [
          [-13, y - 12, 141, 1, 1],
          [-37, y - 15, 156 - 0.003 * y * y, 15, 7],
          [-64, y - 12, 151 - 0.004 * y * y, 19, 7],
          [-95, y + 7, 130 - 0.004 * y * y, 17, 6],
          [-108, y + 21, 94 - 0.005 * y * y, 0.3, 0.25],
        ],
        i + 8,
      );
    }
    // Short overlapping graduation on the back, rooted in the same shell.
    for (let i = -9; i <= 9; i++) {
      const j = i / 9,
        a = PI + j * 1.29,
        end = 0.24 + 0.03 * abs(j) + 0.035 * cos(i * 3.4);
      const row = (t, turn, w, h, r) => {
        const p = hair(a + turn, t),
          n = unit([p[0], p[1], 0.83 * (p[2] + 9)]);
        return [...add(p, n, r), w, h];
      };
      sweep(
        [
          row(0.99, -0.24, 0.5, 0.4, -3),
          row(0.82, -0.21, 15, 6, 3),
          row(0.61, -0.088, 20, 7, 3),
          row((end + 0.56) * 0.5, -0.023, 17, 6, 1),
          row(end, 0.02, 0.25, 0.25, -3),
        ],
        i,
      );
    }
    const bare = indices.length,
      farBare = far.length;

    // Thin swept wire, with a fixed binormal reference across each hinge.
    function tube(kind, count, point, radius, axis = [1, 0, 0]) {
      patch(kind, 8, count, (u, v) => {
        const t = unit(sub(point(v + 0.0001), point(v - 0.0001)));
        const by = unit(cross(t, axis)),
          bx = cross(by, t),
          a = tau * u;
        const r = typeof radius === 'number' ? radius : radius(v);
        return add(add(point(v), bx, r * cos(a)), by, r * sin(a));
      });
    }
    function bead(kind, center, r) {
      patch(kind, 12, 8, (u, v) => {
        const a = tau * u,
          b = PI * (v - 0.5);
        return [
          center[0] + r[0] * cos(a) * cos(b),
          center[1] + r[1] * sin(a) * cos(b),
          center[2] + r[2] * sin(b),
        ];
      });
    }
    // Each lens and its eyewire use precisely the same curved superellipse.
    function rim(d, t, f = 1) {
      const a = tau * t,
        c = cos(a),
        s = sin(a),
        k = f / pow(abs(c) ** 2.65 + abs(s) ** 2.65, 1 / 2.65);
      const y = 62 + 48.5 * k * c * (1 + 0.054 * k * s),
        z = -19 + 37.9 * k * s + 1.7 * k * c;
      return [
        142.8 - 0.00227 * y * y + 0.065 * (z + 19) + 1.7 * (1 - f * f),
        d * y,
        z,
        k * c,
        k * s,
      ];
    }
    for (const d of [-1, 1]) {
      tube(wire, 64, (t) => rim(d, t), 1.62);
      tube(
        wire,
        10,
        (t) => [
          142.9 + 3.5 * (1 - (1 - t) ** 2),
          d * (15.3 * (1 - t)),
          -7.8 + 1.21 * (1 - (1 - t) ** 2),
        ],
        1.62,
      );
      tube(wire, 8, (t) => [142 - 12 * t, d * (14 - 1.9 * sin(t * PI)), -14 - 5 * t], 1.06);
      bead(wire, [132, d * 13.6, -20], [2.4, 2.03, 4.6]);
      const h = rim(d, 0.052);
      tube(wire, 8, (t) => [h[0] - 8 * t, d * (d * h[1] + 12 * t), h[2]], 2.4);
      const hinge = [h[0] - 8, d * (d * h[1] + 12), h[2]];
      bead(wire, hinge, [4.9, 3.1, 4.3]);
      bead(acetate, add(hinge, [0, d * 2.85, 0]), [1.7, 0.6, 1.7]);
      const arm = (t) => [
        mix(hinge[0], -2, t),
        d * mix(d * hinge[1], 142, 1 - (1 - t) ** 2),
        mix(h[2], 9, t),
      ];
      tube(acetate, 18, arm, (t) => 2.64 + 1.41 * (1 - smooth(0.1, 0.63, t)), [0, 0, 1]);
      tube(
        acetate,
        14,
        (t) => [10 - 53 * t, d * (141 - 18 * t * t), 9 - 37 * t * t],
        (t) => 3 + 1.4 * sin(PI * t),
        [0, 1, 0],
      );
      bead(acetate, [-43, d * 123, -28], [3, 3, 3]);
    }
    const solid = indices.length,
      farSolid = far.length;
    for (const d of [-1, 1]) patch(lens, 64, 5, (u, v) => rim(d, u, v), d > 0);
    if (vertices.length / 9 > 65535) throw Error('Resident head index range');
    const firstFar = indices.length;
    return {
      vertices: new Float32Array(vertices),
      indices: new Uint16Array(indices.concat(far)),
      bare,
      solid,
      firstFar,
      farBare,
      farSolid,
    };
  }

  const vertexSource = `
    layout(location=0) in vec3 pos;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 detail;
    uniform mat4 head;
    uniform vec3 rightV,upV,eyeV,origin;
    uniform bool indoors;
    uniform float mirror;
    uniform vec2 shift;
    out vec3 P,N,R;
    out vec2 uv;
    flat out int kind;
    void main(){
      R=pos; N=mat3(head)*normal; kind=int(detail.x+.5); uv=detail.yz;
      // Fit the complete head, including rims, in one common local frame.
      vec3 shaped=pos;
      shaped.y*=.91;
      shaped.z+=6.*smoothstep(28.,143.,pos.z)-4.*(1.-smoothstep(-150.,-74.,pos.z));
      P=(head*vec4(.001*shaped,1.)).xyz;
      vec3 q=P;
      if(mirror==-1.) q.z=-q.z;
      if(mirror==-2.) q.y=15.8644-q.y;
      if(mirror==-3.) q.x=15.72374-q.x;
      q-=origin;
      if(indoors){
        float z=-dot(q,eyeV);
        gl_Position=vec4(dot(q,rightV),dot(q,upV),1.005*z-.086,z);
      }else gl_Position=vec4(dot(q,rightV)+shift.x,dot(q,upV)+shift.y,2.*(4.-P.z)/5.-1.,1.);
    }`;
  const fragmentSource = `
    in vec3 P,N,R;
    in vec2 uv;
    flat in int kind;
    uniform vec3 eyeV,origin;
    uniform bool indoors,glasses;
    uniform float mirror,lightLevel,blink,smile,time;
    out vec4 col;
    float bell(vec2 v){return exp(-dot(v,v));}
    float fill(float dist,float aa){return 1.-smoothstep(-aa,aa,dist);}
    float spot(vec2 p,float r,float aa){return fill(length(p)-r,aa);}

    // The opening moves over a round iris. The iris itself never flattens,
    // and the same stroke becomes a smiling or sleeping lid at full closure.
    vec3 eyePaint(vec3 base,vec2 xy,float side,float aa,float light){
      vec2 q=xy-vec2(55.,-10.2);
      float x=q.x/28.;
      float arch=pow(max(.0,1.-x*x),.76);
      float closed=mix(-4.,3.6,smile)*(1.-x*x);
      float mid=2.45*x+blink*closed;
      float top=mid+(1.-blink)*11.9*arch*(1.-.08*x);
      float low=mid-(1.-blink)*(10.4-2.4*smile)*arch*(1.+.14*x);
      float along=abs(q.x)-28.;
      float lid=max(along,max(q.y-top,low-q.y));
      float inside=fill(lid,aa)*(1.-smoothstep(.88,.99,blink));
      // Outer corners are warm; the upper lid casts a soft shadow.
      vec3 white=mix(vec3(.76,.62,.57),vec3(1.,.965,.875),smoothstep(0.,9.,top-q.y));
      vec2 gaze=vec2(.94*sin(time*1.19)+.56*sin(time*2.02),.52*sin(time*1.36));
      vec2 p=vec2((q.x+1.35)*side,q.y-.7)-gaze;
      float r=length(p*vec2(1.33,1.33));
      vec3 iris=mix(vec3(.115,.069,.079),vec3(.564,.281,.124),smoothstep(-3.,13.,-p.y));
      float fiber=sin(atan(p.y,p.x)*33.+r*.26);
      iris+=vec3(.045,.028,.009)*fiber*smoothstep(7.,16.,r)*(1.-smoothstep(1.,3.,aa));
      iris=mix(iris,vec3(.129,.071,.066),smoothstep(15.7,19.1,r));
      iris=mix(iris,vec3(.066,.041,.055),fill(r-12.6,aa+.8));
      iris+=vec3(.098,.1,.13)*smoothstep(1.,14.,p.y);
      iris+=vec3(.33,.198,.065)*bell((p-vec2(-3.,-11.5))/vec2(6.5,2.2));
      iris*=.76+.24*smoothstep(.0,9.,top-q.y);
      float glint=spot(p-vec2(4.24,4.35),2.8,aa)+spot(p-vec2(-7.4,-3.7),1.17,aa);
      iris=mix(iris,vec3(1.13,1.095,1.036),min(1.,glint));
      iris+=vec3(.24,.32,.39)*bell((p-vec2(-5.8,9.))/vec2(5.3,2.1));
      vec3 eye=mix(white,iris,fill(r-19.8,aa));
      base=mix(base,eye*light,inside);
      float lip=abs(q.y-top)/sqrt(1.+pow(.68*abs(x)/max(.56,pow(arch,.32))*(1.-blink),2.));
      float edge=length(vec2(max(0.,along),lip))-mix(.51+1.73*arch,2.32,blink);
      float line=fill(edge,aa);
      float lower=fill(length(vec2(max(0.,along),q.y-low))-.93*arch,aa);
      base=mix(base,vec3(.36,.156,.102)*light,.48*lower*(1.-blink));
      return mix(base,vec3(.118,.066,.063)*light,line);
    }
    vec3 face(vec3 rgb,float light){
      vec2 xy=vec2(abs(R.y),R.z);
      float x=xy.x, z=xy.y;
      float aa=clamp(.56*max(fwidth(R.y),fwidth(z)),.26,7.);
      float blush=bell((xy-vec2(81.,-50.+smile*4.))/vec2(29.,16.));
      rgb=mix(rgb,vec3(1.05,.42,.367)*light,(.08+.12*smile)*blush);
      rgb+=vec3(.026,.028,.024)*bell((xy-vec2(78.,-45.))/vec2(15.,6.));
      float shadow=bell((xy-vec2(54.,3.))/vec2(34.,24.));
      rgb*=1.-vec3(.053,.097,.113)*shadow;
      float fringe=53.+.013*R.y+38.*bell(vec2((R.y+35.)/21.,0.))+3.1*cos(R.y*.116);
      rgb*=1.-vec3(.15,.234,.264)*smoothstep(fringe-19.,fringe+19.,z);
      // Short nose with a warm underside, soft contact shade and a satin tip.
      rgb*=1.-vec3(.144,.19,.17)*bell((xy-vec2(.0,-53.))/vec2(11.,3.4));
      rgb=mix(rgb,vec3(1.07,.597,.483)*(.82+.18*light),.19*bell((xy-vec2(0.,-46.))/vec2(14.,11.)));
      rgb+=vec3(.172,.148,.098)*bell((vec2(R.y,z)-vec2(3.1,-40.))/vec2(5.7,3.2));
      if(glasses){
        vec2 q=abs((xy-vec2(62.,-25.))/vec2(47.,37.));
        float d=pow(pow(q.x,2.65)+pow(q.y,2.65),1./2.65)-1.;
        rgb*=1.-vec3(.082,.109,.118)*exp(-d*d*42.);
      }
      if(x<100. && z>-49. && z<20.) rgb=eyePaint(rgb,xy,sign(R.y),aa,light);
      // Softly bevelled, naturally arched brows, tapered at the temples.
      float b=clamp((x-23.)/69.,0.,1.);
      float brow=30.4+5.6*sin(b*2.44)+1.24*b-3.1*smoothstep(.64,1.,b)+smile*(3.-2.*b)-blink*1.9-.92*sign(R.y);
      float width=2.97+2.01*sin(3.15*b)-2.68*smoothstep(.63,1.,b);
      float dist=length(vec2(x-clamp(x,23.,92.),z-brow))-width;
      dist+=(.135*sin(.8*x-.87*z)+.106*sin(1.3*x-.4*z))*(1.-smoothstep(.4,1.45,aa));
      rgb*=1.-vec3(.103,.15,.14)*fill(dist+z-brow,5.)*fill(dist-2.,4.);
      rgb=mix(rgb,mix(vec3(.11,.074,.069),vec3(.234,.181,.162),smoothstep(-2.,7.,z-brow))*light,fill(dist,aa));
      // Closed smile and small lip roll. The corners lift more than the centre.
      float len=27.5+8.6*smile, u=min(1.,x/len);
      float mouth=-82.4+(1.68+6.95*smile)*u*u+1.24*R.y/len+.41*cos(u*4.8);
      float cupid=abs(z-mouth-1.7-1.15*sin(4.5*u));
      float satin=bell(vec2(x/21.,(z-mouth+3.7)/3.15));
      rgb=mix(rgb,vec3(.802,.394,.342)*light,.46*bell(vec2(x/20.,cupid/3.15))+.52*satin);
      float line=length(vec2(max(0.,x-len),z-mouth));
      rgb*=1.-vec3(.046,.112,.094)*bell(vec2(line/5.7,u*.43));
      rgb+=vec3(.086,.065,.053)*bell(vec2(x/17.,(z-mouth+6.)/3.3));
      return mix(rgb,vec3(.344,.128,.117)*light,fill(line-(1.22-.5*u+.22*smile),aa));
    }
    void main(){
      if((mirror==-2.&&P.y>7.927)||(mirror==-3.&&P.x>7.857)||(mirror==-1.&&P.z<.006))discard;
      vec3 viewer=origin;
      if(mirror==-1.)viewer.z=-viewer.z;
      if(mirror==-2.)viewer.y=15.8644-viewer.y;
      if(mirror==-3.)viewer.x=15.72374-viewer.x;
      vec3 V=indoors?normalize(viewer-P):eyeV, n=normalize(N);
      vec3 L=normalize(vec3(-.46,-.43,.92)+.88*V);
      float diff=.5+.5*dot(n,L);
      float facing=clamp(abs(dot(n,V)),0.,1.);
      float rim=pow(1.-facing,2.75);
      float spec=max(0.,dot(n,normalize(L+V)));
      vec3 exposure=mix(vec3(.396,.43,.536),vec3(1.026,1.012,1.),lightLevel);
      vec3 rgb;
      if(kind<=1){
        float wrap=.68+.342*diff+.066*n.z;
        rgb=vec3(1.015,.799,.685)*wrap+vec3(.064,.018,.012)*(1.-diff);
        rgb+=vec3(.125,.114,.111)*rim+vec3(.054,.054,.044)*pow(spec,14.);
        if(kind==1){
          rgb=mix(rgb,vec3(.85,.344,.256)*wrap,.72*uv.x+.16);
          rgb*=.8+.2*smoothstep(119.,145.,abs(R.y));
        }else{
          rgb*=.92+.08*smoothstep(-168.,-123.,R.z);
          rgb*=1.-.145*bell((vec2(R.x,R.z)-vec2(9.,-27.))/vec2(37.,47.));
          if(R.x>33.) rgb=mix(rgb,face(rgb,wrap),smoothstep(33.,79.,R.x));
        }
      }else if(kind<=3){
        float highlight=pow(spec,13.);
        rgb=mix(vec3(.041,.036,.044),vec3(.133,.114,.117),diff);
        if(kind==2){
          float fade=(1.-smoothstep(0.,52.,uv.x))*(1.-smoothstep(.45,.8,uv.y));
          rgb=mix(rgb,vec3(.42,.322,.298)*(.7+.3*diff),fade*.61);
          rgb*=.93;
          rgb+=.013*fade*(1.-smoothstep(.4,1.65,fwidth(R.z)))*sin(2.66*R.x+R.z*.61)*sin(2.31*R.z+R.y*.92);
        }else{
          float strand=uv.x+.064*sin(uv.y*5.1);
          float fine=sin(27.*strand)+.53*sin(47.*strand+.71);
          rgb*=.81+.24*(1.-uv.x*uv.x)+.092*fine*(1.-smoothstep(.04,.18,fwidth(strand)));
          rgb+=vec3(.013,.012,.011)*sin(uv.y*3.14159);
        }
        rgb+=vec3(.148,.145,.147)*highlight+vec3(.088,.081,.078)*rim;
      }else if(kind==4){
        vec3 ref=reflect(-V,n);
        float sky=smoothstep(-.08,.39,ref.z);
        float stripe=exp(-pow(abs(ref.z+.36)*5.,2.));
        rgb=mix(vec3(.46,.324,.208),vec3(1.,.889,.716),sky);
        rgb+=vec3(.32,.299,.254)*stripe+.79*pow(spec,31.);
        rgb*=.64+.41*smoothstep(.04,.7,facing);
      }else if(kind==5){
        rgb=vec3(.159,.099,.082)*(.63+.46*diff)+.23*pow(spec,24.);
      }else{
        // Fine window glints, kept mostly above the wearer's pupils.
        float stripe=uv.y-.42*uv.x-.52+.32*n.z;
        float glare=exp(-stripe*stripe*62.)+.46*exp(-pow(32.*abs(stripe-.24),2.));
        float alpha=.024+.128*glare+.17*rim;
        col=vec4(vec3(.64,.742,1.08)*exposure*alpha,alpha);return;
      }
      col=vec4(rgb*exposure,1.);
    }`;

  const mesh = sculpt();
  let program, vao, vbo, ibo, u;
  function context() {
    if (program && gl.isProgram(program)) {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      gl.deleteProgram(program);
    }
    program = gl.createProgram();
    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    compile(gl.VERTEX_SHADER, vertexSource);
    compile(gl.FRAGMENT_SHADER, fragmentSource);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    u = Object.fromEntries(
      'head rightV upV eyeV origin shift indoors mirror lightLevel blink smile time glasses'
        .split(' ')
        .map((key) => [key, gl.getUniformLocation(program, key)]),
    );
    const oldVAO = gl.getParameter(gl.VERTEX_ARRAY_BINDING),
      oldBuffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
    }
    gl.bindVertexArray(oldVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, oldBuffer);
  }
  context();
  function draw(optics, mode, matrix, info = {}) {
    const depth = gl.isEnabled(gl.DEPTH_TEST),
      cull = gl.isEnabled(gl.CULL_FACE),
      blend = gl.isEnabled(gl.BLEND);
    const mask = gl.getParameter(gl.DEPTH_WRITEMASK),
      range = gl.getParameter(gl.DEPTH_RANGE);
    const glasses = info.glasses !== false;
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.enable(gl.DEPTH_TEST);
    gl.depthRange(0, 1);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.uniformMatrix4fv(u.head, false, matrix);
    gl.uniform3fv(u.rightV, optics.right);
    gl.uniform3fv(u.upV, optics.up);
    gl.uniform3fv(u.eyeV, optics.eye);
    gl.uniform3fv(u.origin, optics.origin);
    gl.uniform2fv(u.shift, optics.shift);
    gl.uniform1i(u.indoors, optics.inside);
    gl.uniform1f(u.mirror, mode);
    gl.uniform1f(u.lightLevel, clamp(info.light ?? 1));
    gl.uniform1f(u.blink, clamp(info.blink || 0));
    gl.uniform1f(u.smile, clamp(info.smile || 0));
    gl.uniform1f(u.time, info.t || 0);
    gl.uniform1i(u.glasses, glasses);
    const { origin, eye, right } = optics;
    const depthToHead = optics.inside
      ? (origin[0] - matrix[12]) * eye[0] +
        (origin[1] - matrix[13]) * eye[1] +
        (origin[2] - matrix[14]) * eye[2]
      : 1;
    const distant = mode === 1 && 0.16 * hypot(...right) * optics.w < 66 * depthToHead;
    const count = distant
      ? glasses
        ? mesh.farSolid
        : mesh.farBare
      : glasses
        ? mesh.solid
        : mesh.bare;
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, distant ? mesh.firstFar * 2 : 0);
    if (glasses && !distant) {
      const sr = gl.getParameter(gl.BLEND_SRC_RGB),
        dr = gl.getParameter(gl.BLEND_DST_RGB);
      const sa = gl.getParameter(gl.BLEND_SRC_ALPHA),
        da = gl.getParameter(gl.BLEND_DST_ALPHA);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawElements(gl.TRIANGLES, mesh.firstFar - mesh.solid, gl.UNSIGNED_SHORT, mesh.solid * 2);
      gl.blendFuncSeparate(sr, dr, sa, da);
    }
    gl.depthMask(mask);
    gl.depthRange(range[0], range[1]);
    if (!depth) gl.disable(gl.DEPTH_TEST);
    if (cull) gl.enable(gl.CULL_FACE);
    if (blend) gl.enable(gl.BLEND);
    else gl.disable(gl.BLEND);
    // The body pass owns the next VAO and program, including on reflection FBOs.
  }
  return { draw, context };
}
