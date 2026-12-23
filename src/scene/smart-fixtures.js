// Procedural WebGL 2 3D smart-home fixtures:
// - Dual identical 3D Fan Ceiling Lights (Living Room + Guest Bedroom) with live 2700K-6500K CCT & 3-speed spinning blades
// - Recessed ceiling spotlights (Master bedhead/foot, Bathroom 3-point, Guest entry, Entryway, Dining, Hallway)
// - Architectural LED strips (Living-Dining perimeter, Master headboard, Guest wardrobe under-AC, Entryway white cabinet, Bathroom under-mirror)
// - Guest Bedroom central AC linear grille above wardrobe strip
// - 4-sided TV Content-Synced Ambilight LED strip
// - Dual White HomePod Mini speakers flanking both sides of the living room sofa

function cctToRgb(kelvin) {
  const k = Math.max(2700, Math.min(6500, Number(kelvin) || 4000));
  if (k <= 4200) {
    const t = (k - 2700) / 1500;
    return [1.0, 0.75 + 0.21 * t, 0.45 + 0.42 * t];
  }
  const t = (k - 4200) / 2300;
  return [1.0 - 0.16 * t, 0.96 - 0.02 * t, 0.87 + 0.13 * t];
}

// Shared multi-scene color palette for dynamic TV content & 4-edge Ambilight ray-sync.
function tvAmbienceColors(timeSec) {
  const scenes = [
    // 0: Golden Sunset Ocean
    {
      top: [0.24, 0.44, 0.90],
      bottom: [1.0, 0.64, 0.30],
      left: [0.98, 0.46, 0.28],
      right: [1.0, 0.80, 0.38],
    },
    // 1: Northern Aurora
    {
      top: [0.16, 0.94, 0.66],
      bottom: [0.18, 0.44, 0.98],
      left: [0.20, 0.90, 0.84],
      right: [0.60, 0.34, 0.98],
    },
    // 2: Cyberpunk Neon
    {
      top: [0.98, 0.24, 0.72],
      bottom: [0.14, 0.86, 0.98],
      left: [1.0, 0.32, 0.60],
      right: [0.54, 0.30, 1.0],
    },
    // 3: Warm Autumn Forest
    {
      top: [1.0, 0.76, 0.24],
      bottom: [0.94, 0.34, 0.16],
      left: [0.96, 0.42, 0.18],
      right: [1.0, 0.84, 0.36],
    },
    // 4: Deep Coral Reef
    {
      top: [0.14, 0.78, 0.96],
      bottom: [0.18, 0.34, 0.94],
      left: [0.22, 0.88, 0.78],
      right: [0.98, 0.44, 0.56],
    },
  ];
  const cycle = (Math.max(0, timeSec) * 0.115) % scenes.length;
  const i0 = Math.floor(cycle);
  const i1 = (i0 + 1) % scenes.length;
  const raw = cycle - i0;
  // Hold each theme clearly, then smoothly morph over the last 35% of each interval.
  const f = raw < 0.65 ? 0 : (raw - 0.65) / 0.35;
  const s = f * f * (3 - 2 * f);
  const blend = (a, b, w) => [
    Math.min(1, Math.max(0.05, a[0] + (b[0] - a[0]) * s + w[0])),
    Math.min(1, Math.max(0.05, a[1] + (b[1] - a[1]) * s + w[1])),
    Math.min(1, Math.max(0.05, a[2] + (b[2] - a[2]) * s + w[2])),
  ];
  const p = Math.sin(timeSec * 1.7) * 0.05;
  const q = Math.cos(timeSec * 1.3) * 0.05;
  const A = scenes[i0],
    B = scenes[i1];
  return {
    top: blend(A.top, B.top, [p, -q * 0.5, q]),
    bottom: blend(A.bottom, B.bottom, [-p * 0.5, q, -p]),
    left: blend(A.left, B.left, [q, p * 0.6, -q]),
    right: blend(A.right, B.right, [-q, -p * 0.5, p]),
  };
}

function createSmartFixtures(gl) {
  let program, vao, vb, u;
  const { sin, cos, PI } = Math;
  const tau = PI * 2;
  const fanAngles = { 2: 0.4, 6: 0.9 };
  let lastTime = 0;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, '#version 300 es\nprecision highp float;\n' + src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program, sh);
    gl.deleteShader(sh);
  }

  function initGl() {
    program = gl.createProgram();
    compile(
      gl.VERTEX_SHADER,
      `layout(location=0) in vec3 p;
      layout(location=1) in vec3 color;
      layout(location=2) in float emissive;
      uniform vec3 origin,eyeV,rightV,upV;
      uniform vec2 shift;
      uniform float mirror;
      uniform bool indoors;
      out vec3 c;
      out float glow;
      void main(){
        c=color;
        glow=emissive;
        vec3 q=p;
        if(mirror==-1.)q.z=-q.z;
        if(mirror==-2.)q.y=15.8644-q.y;
        if(mirror==-3.)q.x=15.72374-q.x;
        q-=origin;
        float d=-dot(q,eyeV);
        gl_Position=indoors
          ? vec4(dot(q,rightV),dot(q,upV),1.005*d-.086,d)
          : vec4(dot(q,rightV)+shift.x,dot(q,upV)+shift.y,2.*(4.-p.z)/5.-1.,1.);
      }`,
    );
    compile(
      gl.FRAGMENT_SHADER,
      `in vec3 c;
      in float glow;
      uniform float lightLevel;
      out vec4 outColor;
      void main(){
        float shade=glow>.05 ? mix(mix(.42,1.,lightLevel),1.24,clamp(glow,0.,1.)) : mix(.48,1.02,lightLevel);
        outColor=vec4(min(vec3(1.22),c*shade),1.);
      }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    u = Object.fromEntries(
      ['origin', 'eyeV', 'rightV', 'upV', 'shift', 'indoors', 'mirror', 'lightLevel'].map((k) => [
        k,
        gl.getUniformLocation(program, k),
      ]),
    );
    vao = gl.createVertexArray();
    vb = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
    gl.bindVertexArray(null);
  }
  initGl();

  // Reusable dynamic vertex array (resized if needed)
  let cap = 28000 * 7;
  let buf = new Float32Array(cap);
  let ptr = 0;

  function ensure(extraFloats) {
    if (ptr + extraFloats <= cap) return;
    while (ptr + extraFloats > cap) cap *= 2;
    const next = new Float32Array(cap);
    next.set(buf.subarray(0, ptr));
    buf = next;
  }

  function pushV(p, col, em = 0, shade = 1) {
    buf[ptr++] = p[0];
    buf[ptr++] = p[1];
    buf[ptr++] = p[2];
    buf[ptr++] = col[0] * shade;
    buf[ptr++] = col[1] * shade;
    buf[ptr++] = col[2] * shade;
    buf[ptr++] = em;
  }
  function tri(a, b, c, col, em = 0, shade = 1) {
    ensure(21);
    pushV(a, col, em, shade);
    pushV(b, col, em, shade);
    pushV(c, col, em, shade);
  }
  function quad(a, b, c, d, col, em = 0, shade = 1) {
    tri(a, b, c, col, em, shade);
    tri(a, c, d, col, em, shade);
  }
  function box(cx, cy, cz, sx, sy, sz, col, em = 0) {
    const x0 = cx - sx,
      x1 = cx + sx,
      y0 = cy - sy,
      y1 = cy + sy,
      z0 = cz - sz,
      z1 = cz + sz;
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, em, 1.06);
    quad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], col, em, 0.72);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col, em, 0.88);
    quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], col, em, 0.82);
    quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], col, em, 0.78);
    quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], col, em, 0.94);
  }
  function cyl(cx, cy, z0, r0, z1, r1, col, em = 0, segs = 16, capBottom = false, capTop = false) {
    for (let i = 0; i < segs; i++) {
      const a0 = (tau * i) / segs,
        a1 = (tau * (i + 1)) / segs;
      const sh = 0.78 + 0.24 * cos(a0 + 0.5);
      const p0 = [cx + r0 * cos(a0), cy + r0 * sin(a0), z0];
      const p1 = [cx + r0 * cos(a1), cy + r0 * sin(a1), z0];
      const p2 = [cx + r1 * cos(a1), cy + r1 * sin(a1), z1];
      const p3 = [cx + r1 * cos(a0), cy + r1 * sin(a0), z1];
      quad(p0, p1, p2, p3, col, em, sh);
      if (capBottom) tri([cx, cy, z0], p1, p0, col, em, 0.86);
      if (capTop) tri([cx, cy, z1], p3, p2, col, em, 1.04);
    }
  }
  function sphere(cx, cy, cz, rx, ry, rz, col, em = 0, segs = 16, rings = 10) {
    for (let j = 0; j < rings; j++) {
      const b0 = -PI / 2 + (PI * j) / rings;
      const b1 = -PI / 2 + (PI * (j + 1)) / rings;
      const sh = 0.74 + 0.30 * (0.5 + 0.5 * sin((b0 + b1) * 0.5));
      for (let i = 0; i < segs; i++) {
        const a0 = (tau * i) / segs,
          a1 = (tau * (i + 1)) / segs;
        const pt = (a, b) => [cx + rx * cos(b) * cos(a), cy + ry * cos(b) * sin(a), cz + rz * sin(b)];
        quad(pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1), col, em, sh);
      }
    }
  }

  function spotlight(x, y, z, level, tint = [1.0, 0.90, 0.72]) {
    const p = Math.max(0, Math.min(1, level / 100));
    // Dark recessed trim ring
    cyl(x, y, z - 0.018, 0.056, z + 0.008, 0.056, [0.22, 0.22, 0.25], 0, 12, false, false);
    // Optical inner diffuser lens
    const lensCol = p > 0 ? [tint[0] * (0.35 + 0.65 * p), tint[1] * (0.35 + 0.65 * p), tint[2] * (0.35 + 0.65 * p)] : [0.46, 0.45, 0.43];
    cyl(x, y, z - 0.02, 0.04, z - 0.014, 0.04, lensCol, p > 0 ? 0.3 + 0.7 * p : 0, 12, true, false);
  }

  function fanCeilingLight(cx, cy, z, level, cct, fanGear, spinAngle) {
    const p = Math.max(0, Math.min(1, level / 100));
    const tint = cctToRgb(cct);
    const frameCol = [0.95, 0.94, 0.92];
    const litCol = p > 0 ? [tint[0] * (0.45 + 0.55 * p), tint[1] * (0.45 + 0.55 * p), tint[2] * (0.45 + 0.55 * p)] : [0.84, 0.83, 0.81];
    const em = p > 0 ? 0.40 + 0.60 * p : 0;
    // Open glowing LED halo ring (hollow center so the 4 spinning fan blades are clearly visible from BOTH overview and indoors!)
    const segs = 24,
      rOuter = 0.305,
      rInner = 0.245,
      zBot = z + 0.012,
      zTop = z + 0.068;
    for (let i = 0; i < segs; i++) {
      const a0 = (tau * i) / segs,
        a1 = (tau * (i + 1)) / segs;
      const c0 = cos(a0), s0 = sin(a0), c1 = cos(a1), s1 = sin(a1);
      const o0b = [cx + rOuter * c0, cy + rOuter * s0, zBot];
      const o1b = [cx + rOuter * c1, cy + rOuter * s1, zBot];
      const o0t = [cx + rOuter * c0, cy + rOuter * s0, zTop];
      const o1t = [cx + rOuter * c1, cy + rOuter * s1, zTop];
      const i0b = [cx + rInner * c0, cy + rInner * s0, zBot];
      const i1b = [cx + rInner * c1, cy + rInner * s1, zBot];
      const i0t = [cx + rInner * c0, cy + rInner * s0, zTop];
      const i1t = [cx + rInner * c1, cy + rInner * s1, zTop];
      // Outer white ring wall + glowing top/bottom/inner diffuser faces
      quad(o0b, o1b, o1t, o0t, frameCol, 0, 0.92 + 0.1 * c0);
      quad(i0b, i1b, o1b, o0b, litCol, em, 1.0);
      quad(o0t, o1t, i1t, i0t, litCol, em * 0.85, 1.04);
      quad(i0t, i1t, i1b, i0b, litCol, em * 0.9, 0.96);
    }
    // Central sleek white motor hub
    cyl(cx, cy, z + 0.008, 0.072, z + 0.062, 0.078, [0.94, 0.94, 0.93], 0, 16, true, true);
    // Fan gear status LED ring on hub when spinning
    if (fanGear > 0) {
      const fanDot = fanGear === 3 ? [0.38, 0.88, 1.0] : fanGear === 2 ? [0.52, 0.95, 0.82] : [0.76, 0.96, 0.86];
      cyl(cx, cy, z + 0.002, 0.028, z + 0.066, 0.028, fanDot, 0.95, 12, true, true);
    }
    // 4 sleek curved fan blades visible right inside the open luminous ring
    const bladeCol = fanGear > 0 ? [0.84, 0.90, 0.98] : [0.82, 0.81, 0.79];
    const bz = z + 0.036;
    for (let k = 0; k < 4; k++) {
      const a = spinAngle + (k * PI) / 2;
      const ca = cos(a),
        sa = sin(a);
      const tx = -sa,
        ty = ca;
      const rIn = 0.070,
        rOut = 0.236;
      const wIn = 0.026,
        wOut = 0.052;
      const p0 = [cx + ca * rIn - tx * wIn, cy + sa * rIn - ty * wIn, bz - 0.005];
      const p1 = [cx + ca * rIn + tx * wIn, cy + sa * rIn + ty * wIn, bz + 0.005];
      const p2 = [cx + ca * rOut + tx * wOut, cy + sa * rOut + ty * wOut, bz + 0.007];
      const p3 = [cx + ca * rOut - tx * wOut, cy + sa * rOut - ty * wOut, bz - 0.007];
      quad(p0, p1, p2, p3, bladeCol, fanGear > 0 ? 0.22 : 0, 1.0);
    }
  }

  function homePodMini(x, y, z, playing, timeSec, phaseOffset = 0) {
    // Subtle dark-grey base foot ring for crisp contact shadow on light tabletop
    cyl(x, y, z, 0.044, z + 0.010, 0.046, [0.46, 0.47, 0.50], 0, 16, true, false);
    // Iconic white woven-mesh oblate sphere (clearly distinct silhouette)
    sphere(x, y, z + 0.056, 0.064, 0.064, 0.052, [0.97, 0.97, 0.99], 0.08, 18, 12);
    // Thin chamfered top bezel ring + backlit glass touch surface
    cyl(x, y, z + 0.100, 0.040, z + 0.106, 0.038, [0.76, 0.77, 0.81], 0, 16, false, true);
    const pulse = 0.5 + 0.5 * sin(timeSec * 3.4 + phaseOffset);
    const topCol = playing
      ? [0.70 + 0.28 * pulse, 0.62 + 0.28 * cos(timeSec * 2.5 + phaseOffset), 1.0]
      : [0.94, 0.95, 0.98];
    cyl(x, y, z + 0.105, 0.033, z + 0.110, 0.032, topCol, playing ? 1.0 : 0.12, 16, false, true);
    if (playing) {
      cyl(x, y, z + 0.109, 0.043, z + 0.112, 0.041, [0.88, 0.76, 1.0], 0.92, 16, false, true);
    }
  }

  function buildFrame(dev, cct, fan, showCeilings, indoors, tvActive, timeSec) {
    ptr = 0;
    const dt = lastTime ? Math.min(0.08, Math.max(0, timeSec - lastTime)) : 0.016;
    lastTime = timeSec;
    const gearSpeeds = [0, 3.8, 7.4, 11.8];
    for (const id of [2, 6]) {
      const g = fan?.[id] || 0;
      if (g > 0) fanAngles[id] = (fanAngles[id] + dt * gearSpeeds[g]) % tau;
    }

    // 1. Ceiling fixtures
    // Dual identical 3D Fan Ceiling Lights are shown in both indoors and overview (when ceilings toggle is on).
    if (showCeilings) {
      fanCeilingLight(6.452, 3.176, 2.52, dev[6] || 0, cct?.[6] ?? 4000, fan?.[6] || 0, fanAngles[6]);
      fanCeilingLight(1.318, 6.52, 2.52, dev[2] || 0, cct?.[2] ?? 4000, fan?.[2] || 0, fanAngles[2]);
    }
    // Recessed ceiling spotlights & ceiling perimeter coves sit in the real ceiling slab:
    // render their 3D housings in indoor views so they never float in midair above cutaway overview walls
    // (their real-time room illumination in the main fragment shader still lights every room in overview!).
    if (indoors) {
      // Master Bedroom: bedhead top LED strip + 4 bedhead/bedfoot recessed spotlights
      const mStrip = (dev[1] || 0) / 100;
      box(2.10, 3.12, 2.64, 0.025, 1.48, 0.016, mStrip > 0 ? [1.0, 0.89, 0.72] : [0.58, 0.56, 0.52], mStrip > 0 ? 0.35 + 0.65 * mStrip : 0);
      const mSpot = dev[12] || 0;
      spotlight(2.35, 2.55, 2.75, mSpot);
      spotlight(2.35, 3.70, 2.75, mSpot);
      spotlight(4.15, 2.55, 2.75, mSpot);
      spotlight(4.15, 3.70, 2.75, mSpot);

      // Bathroom: 3-point ceiling recessed spotlights (shower, toilet, vanity)
      const bSpot = dev[4] || 0;
      spotlight(3.18, 7.52, 2.75, bSpot, [0.96, 0.96, 1.0]);
      spotlight(3.18, 6.68, 2.75, bSpot, [0.96, 0.96, 1.0]);
      spotlight(4.38, 7.45, 2.75, bSpot, [0.96, 0.96, 1.0]);

      // Guest Bedroom: entry door spotlight
      spotlight(3.16, 5.66, 2.75, dev[13] || 0);

      // Entryway: top spotlight
      spotlight(7.164, 9.353, 2.75, dev[8] || 0);

      // Living & Dining: perimeter wrap-around ceiling LED strip + dedicated dining spotlight
      const ldStrip = (dev[0] || 0) / 100;
      const ldCol = ldStrip > 0 ? [1.0, 0.91, 0.74] : [0.56, 0.55, 0.52];
      const ldEm = ldStrip > 0 ? 0.35 + 0.65 * ldStrip : 0;
      box(5.12, 4.90, 2.71, 0.018, 3.06, 0.014, ldCol, ldEm);
      box(7.98, 4.90, 2.71, 0.018, 3.06, 0.014, ldCol, ldEm);
      box(6.55, 1.84, 2.71, 1.44, 0.018, 0.014, ldCol, ldEm);
      box(6.55, 7.96, 2.71, 1.44, 0.018, 0.014, ldCol, ldEm);
      spotlight(5.92, 7.22, 2.75, dev[16] || 0);

      // Hallway (between Master, Guest & Bathroom): center ceiling spotlight
      spotlight(4.32, 5.675, 2.75, dev[17] || 0);
    }

    // 2. Wall / Cabinet / Furniture fixtures (solidly mounted — visible in BOTH overview & indoors!)
    // Guest Bedroom wardrobe-top LED strip + central AC linear vent directly above it (flush on wardrobe bulkhead x=2.05)
    const gStrip = (dev[14] || 0) / 100;
    box(2.045, 7.13, 2.38, 0.018, 0.75, 0.016, gStrip > 0 ? [1.0, 0.89, 0.70] : [0.56, 0.54, 0.50], gStrip > 0 ? 0.35 + 0.65 * gStrip : 0);
    box(2.05, 7.12, 2.55, 0.026, 0.60, 0.064, [0.16, 0.17, 0.20], 0);
    box(2.034, 7.12, 2.55, 0.008, 0.54, 0.034, [0.08, 0.09, 0.11], 0);
    if (dev[19] > 0) {
      box(2.026, 7.12, 2.585, 0.006, 0.40, 0.008, [0.46, 0.86, 1.0], 0.92);
    }
    // Bathroom under-mirror LED strip (镜底灯带)
    const mirrorStrip = (dev[9] || 0) / 100;
    box(
      4.39,
      7.905,
      1.11,
      0.45,
      0.016,
      0.014,
      mirrorStrip > 0 ? [0.98, 0.95, 0.88] : [0.58, 0.58, 0.56],
      mirrorStrip > 0 ? 0.38 + 0.62 * mirrorStrip : 0,
    );

    // Entryway white cabinet horizontal LED strip (入户柜灯带)
    const cabStrip = (dev[15] || 0) / 100;
    box(
      7.65,
      9.20,
      1.495,
      0.02,
      0.95,
      0.014,
      cabStrip > 0 ? [1.0, 0.87, 0.64] : [0.60, 0.59, 0.56],
      cabStrip > 0 ? 0.35 + 0.65 * cabStrip : 0,
    );

    // TV Content-Synced Ambilight 4-sided LED strip (电视光追灯带)
    const tvStrip = (dev[18] || 0) / 100;
    const tvCols = tvAmbienceColors(timeSec);
    const ambOn = tvStrip > 0 ? tvStrip : tvActive > 0.05 ? 0 : 0;
    const segsH = 6,
      segsV = 4;
    const yMin = 2.47,
      yMax = 4.47,
      zMin = 0.71,
      zMax = 1.98,
      tvX = 7.965;
    const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    // Top & Bottom horizontal LED strips
    for (let i = 0; i < segsH; i++) {
      const t = (i + 0.5) / segsH;
      const cy = yMin + (yMax - yMin) * t;
      const hy = (yMax - yMin) / (segsH * 2) - 0.004;
      const topC = ambOn > 0 ? mix3(mix3(tvCols.left, tvCols.top, 0.6), mix3(tvCols.top, tvCols.right, 0.4), t) : [0.22, 0.22, 0.25];
      const botC = ambOn > 0 ? mix3(mix3(tvCols.left, tvCols.bottom, 0.6), mix3(tvCols.bottom, tvCols.right, 0.4), t) : [0.22, 0.22, 0.25];
      box(tvX, cy, zMax + 0.016, 0.016, hy, 0.015, topC, ambOn > 0 ? 0.45 + 0.55 * ambOn : 0);
      box(tvX, cy, zMin - 0.016, 0.016, hy, 0.015, botC, ambOn > 0 ? 0.45 + 0.55 * ambOn : 0);
    }
    // Left (north, yMin) & Right (south, yMax) vertical LED strips
    for (let i = 0; i < segsV; i++) {
      const t = (i + 0.5) / segsV;
      const cz = zMin + (zMax - zMin) * t;
      const hz = (zMax - zMin) / (segsV * 2) - 0.004;
      const leftC = ambOn > 0 ? mix3(tvCols.bottom, tvCols.top, t * 0.5 + 0.25).map((v, k) => v * 0.5 + tvCols.left[k] * 0.5) : [0.22, 0.22, 0.25];
      const rightC = ambOn > 0 ? mix3(tvCols.bottom, tvCols.top, t * 0.5 + 0.25).map((v, k) => v * 0.5 + tvCols.right[k] * 0.5) : [0.22, 0.22, 0.25];
      box(tvX, yMin - 0.016, cz, 0.016, 0.015, hz, leftC, ambOn > 0 ? 0.45 + 0.55 * ambOn : 0);
      box(tvX, yMax + 0.016, cz, 0.016, 0.015, hz, rightC, ambOn > 0 ? 0.45 + 0.55 * ambOn : 0);
    }

    // Dual White HomePod Mini speakers flanking both sides of the living room sofa (exact tabletop height z = 0.646)
    const musicOn = !!(dev[11] || 0);
    // North-side minimalist matching pedestal table (z = 0..0.646, aligned with south side table)
    cyl(5.96, 1.72, 0.005, 0.115, 0.025, 0.115, [0.84, 0.74, 0.58], 0, 14, true, true);
    cyl(5.96, 1.72, 0.025, 0.022, 0.616, 0.022, [0.82, 0.72, 0.56], 0, 10, false, false);
    cyl(5.96, 1.72, 0.616, 0.132, 0.646, 0.132, [0.95, 0.94, 0.91], 0, 16, true, true);
    // HomePod Mini #1 (North side of sofa) & HomePod Mini #2 (South side table clear east corner, beside tissue box)
    homePodMini(5.96, 1.72, 0.646, musicOn, timeSec, 0);
    homePodMini(6.00, 4.81, 0.646, musicOn, timeSec, 1.6);

    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, ptr), gl.DYNAMIC_DRAW);
  }

  function draw(optics, mode, houseProgram, state) {
    const showCeilings = optics.inside || state.ceilings;
    buildFrame(state.dev, state.cct, state.fan, showCeilings, optics.inside, state.tvActive, state.timeSec);
    if (!ptr) return;
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.disable(gl.CULL_FACE);
    gl.depthRange(0, 1);
    gl.uniform3fv(u.origin, optics.origin);
    gl.uniform3fv(u.eyeV, optics.eye);
    gl.uniform3fv(u.rightV, optics.right);
    gl.uniform3fv(u.upV, optics.up);
    gl.uniform2fv(u.shift, optics.shift);
    gl.uniform1i(u.indoors, optics.inside);
    gl.uniform1f(u.mirror, mode);
    gl.uniform1f(u.lightLevel, state.lightLevel);
    gl.drawArrays(gl.TRIANGLES, 0, ptr / 7);
    gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    gl.useProgram(houseProgram);
  }

  function context() {
    initGl();
  }

  return { draw, context };
}
