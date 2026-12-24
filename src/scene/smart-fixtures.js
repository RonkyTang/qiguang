// Procedural WebGL 2 3D smart-home fixtures:
// - Dual identical 3D Retractable Transparent-Blade Fan Ceiling Lights (Living Room + Guest Bedroom)
//   with ceiling canopy, slim downrod, tapered white motor bell, wide flat circular LED drum (2700K-6500K CCT),
//   and 3 curved crystal-acrylic retractable fan blades that unfold & spin at 3 gears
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
  const fanAngles = { 2: 0.45, 6: 0.95 };
  const fanDeploy = { 2: 0, 6: 0 };
  const fanVel = { 2: 0, 6: 0 };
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
      layout(location=3) in float alpha;
      uniform vec3 origin,eyeV,rightV,upV;
      uniform vec2 shift;
      uniform float mirror;
      uniform bool indoors;
      out vec3 c;
      out float glow,a;
      void main(){
        c=color;
        glow=emissive;
        a=alpha;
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
      in float glow,a;
      uniform float lightLevel;
      out vec4 outColor;
      void main(){
        float shade=glow>.05 ? mix(mix(.44,1.,lightLevel),1.24,clamp(glow,0.,1.)) : mix(.54,1.03,lightLevel);
        vec3 rgb=min(vec3(1.22),c*shade);
        outColor=vec4(rgb*a,a);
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
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
  }
  initGl();

  // Two dynamic vertex streams: opaque geometry first, translucent acrylic blades second.
  const STRIDE = 8;
  let opCap = 32000 * STRIDE;
  let opBuf = new Float32Array(opCap);
  let opPtr = 0;
  let trCap = 12000 * STRIDE;
  let trBuf = new Float32Array(trCap);
  let trPtr = 0;

  function ensureOp(extra) {
    if (opPtr + extra <= opCap) return;
    while (opPtr + extra > opCap) opCap *= 2;
    const next = new Float32Array(opCap);
    next.set(opBuf.subarray(0, opPtr));
    opBuf = next;
  }
  function ensureTr(extra) {
    if (trPtr + extra <= trCap) return;
    while (trPtr + extra > trCap) trCap *= 2;
    const next = new Float32Array(trCap);
    next.set(trBuf.subarray(0, trPtr));
    trBuf = next;
  }

  function pushV(p, col, em = 0, shade = 1, alpha = 1) {
    if (alpha < 0.995) {
      trBuf[trPtr++] = p[0];
      trBuf[trPtr++] = p[1];
      trBuf[trPtr++] = p[2];
      trBuf[trPtr++] = col[0] * shade;
      trBuf[trPtr++] = col[1] * shade;
      trBuf[trPtr++] = col[2] * shade;
      trBuf[trPtr++] = em;
      trBuf[trPtr++] = alpha;
    } else {
      opBuf[opPtr++] = p[0];
      opBuf[opPtr++] = p[1];
      opBuf[opPtr++] = p[2];
      opBuf[opPtr++] = col[0] * shade;
      opBuf[opPtr++] = col[1] * shade;
      opBuf[opPtr++] = col[2] * shade;
      opBuf[opPtr++] = em;
      opBuf[opPtr++] = 1;
    }
  }
  function tri(a, b, c, col, em = 0, shade = 1, alpha = 1) {
    if (alpha < 0.995) ensureTr(24);
    else ensureOp(24);
    pushV(a, col, em, shade, alpha);
    pushV(b, col, em, shade, alpha);
    pushV(c, col, em, shade, alpha);
  }
  function quad(a, b, c, d, col, em = 0, shade = 1, alpha = 1) {
    tri(a, b, c, col, em, shade, alpha);
    tri(a, c, d, col, em, shade, alpha);
  }
  function box(cx, cy, cz, sx, sy, sz, col, em = 0, alpha = 1) {
    const x0 = cx - sx,
      x1 = cx + sx,
      y0 = cy - sy,
      y1 = cy + sy,
      z0 = cz - sz,
      z1 = cz + sz;
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, em, 1.06, alpha);
    quad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], col, em, 0.72, alpha);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col, em, 0.88, alpha);
    quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], col, em, 0.82, alpha);
    quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], col, em, 0.78, alpha);
    quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], col, em, 0.94, alpha);
  }
  function cyl(cx, cy, z0, r0, z1, r1, col, em = 0, segs = 16, capBottom = false, capTop = false, alpha = 1) {
    for (let i = 0; i < segs; i++) {
      const a0 = (tau * i) / segs,
        a1 = (tau * (i + 1)) / segs;
      const sh = 0.80 + 0.22 * cos(a0 + 0.5);
      const p0 = [cx + r0 * cos(a0), cy + r0 * sin(a0), z0];
      const p1 = [cx + r0 * cos(a1), cy + r0 * sin(a1), z0];
      const p2 = [cx + r1 * cos(a1), cy + r1 * sin(a1), z1];
      const p3 = [cx + r1 * cos(a0), cy + r1 * sin(a0), z1];
      quad(p0, p1, p2, p3, col, em, sh, alpha);
      if (capBottom) tri([cx, cy, z0], p1, p0, col, em, 0.90, alpha);
      if (capTop) tri([cx, cy, z1], p3, p2, col, em, 1.04, alpha);
    }
  }
  function annulus(cx, cy, z, rIn, rOut, col, em = 0, segs = 24, shade = 1, alpha = 1) {
    for (let i = 0; i < segs; i++) {
      const a0 = (tau * i) / segs,
        a1 = (tau * (i + 1)) / segs;
      const p0 = [cx + rIn * cos(a0), cy + rIn * sin(a0), z];
      const p1 = [cx + rIn * cos(a1), cy + rIn * sin(a1), z];
      const p2 = [cx + rOut * cos(a1), cy + rOut * sin(a1), z];
      const p3 = [cx + rOut * cos(a0), cy + rOut * sin(a0), z];
      quad(p0, p1, p2, p3, col, em, shade, alpha);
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
        quad(pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1), col, em, sh, 1);
      }
    }
  }

  function spotlight(x, y, z, level, tint = [1.0, 0.90, 0.72]) {
    const p = Math.max(0, Math.min(1, level / 100));
    cyl(x, y, z - 0.018, 0.056, z + 0.008, 0.056, [0.22, 0.22, 0.25], 0, 12, false, false);
    const lensCol = p > 0 ? [tint[0] * (0.35 + 0.65 * p), tint[1] * (0.35 + 0.65 * p), tint[2] * (0.35 + 0.65 * p)] : [0.46, 0.45, 0.43];
    cyl(x, y, z - 0.02, 0.04, z - 0.014, 0.04, lensCol, p > 0 ? 0.3 + 0.7 * p : 0, 12, true, false);
  }

  // Retractable Invisible Transparent 3-Blade Ceiling Fan Light (matches real Yeelight/Mijia style photo):
  // - White tapered ceiling canopy + slim downrod + white tapered motor bell
  // - Wide flat circular matte-white LED drum with full-surface luminous circular bottom diffuser
  // - 3 curved transparent crystal-acrylic blades with refractive dark-silver edge rims & clear hinge posts
  //   that neatly fold above the lamp drum when off and smoothly swing outward while spinning when on.
  function fanCeilingLight(cx, cy, ceilingZ, level, cct, fanGear, spinAngle, deploy) {
    const p = Math.max(0, Math.min(1, level / 100));
    const tint = cctToRgb(cct);
    const matteWhite = [0.97, 0.97, 0.98];
    const softWhite = [0.92, 0.93, 0.95];
    const bezelShadow = [0.76, 0.78, 0.82];
    const litCol = p > 0
      ? [tint[0] * (0.48 + 0.52 * p), tint[1] * (0.48 + 0.52 * p), tint[2] * (0.48 + 0.52 * p)]
      : [0.93, 0.94, 0.96];
    const em = p > 0 ? 0.44 + 0.56 * p : 0.02;

    // 1. Top white ceiling canopy (flush to ceilingZ = 2.75)
    cyl(cx, cy, ceilingZ - 0.052, 0.072, ceilingZ + 0.004, 0.088, matteWhite, 0, 20, true, true);
    cyl(cx, cy, ceilingZ - 0.058, 0.054, ceilingZ - 0.052, 0.072, softWhite, 0, 18, true, false);

    // 2. Slim white downrod + lower collar
    cyl(cx, cy, ceilingZ - 0.145, 0.013, ceilingZ - 0.055, 0.013, matteWhite, 0, 12, false, false);
    cyl(cx, cy, ceilingZ - 0.148, 0.026, ceilingZ - 0.136, 0.020, softWhite, 0, 14, false, true);

    // 3. White tapered motor bell housing + dark shadow rotor slit underneath
    cyl(cx, cy, ceilingZ - 0.155, 0.068, ceilingZ - 0.144, 0.054, matteWhite, 0, 20, false, true);
    cyl(cx, cy, ceilingZ - 0.222, 0.094, ceilingZ - 0.155, 0.068, matteWhite, 0, 22, false, false);
    // Recessed dark mechanical shadow ring right between motor bell and lamp drum
    cyl(cx, cy, ceilingZ - 0.232, 0.086, ceilingZ - 0.220, 0.088, [0.22, 0.23, 0.26], 0, 20, false, false);

    // 4. Wide flat circular white LED light drum (r = 0.255, height = 0.068)
    const drumTop = ceilingZ - 0.232;
    const drumBot = ceilingZ - 0.300;
    const rDrum = 0.255;
    const rDiff = 0.239;
    // Slight top bevel & top deck
    cyl(cx, cy, drumTop - 0.006, rDrum, drumTop, rDrum - 0.005, matteWhite, 0, 32, false, true);
    // Clean cylindrical outer matte-white wall
    cyl(cx, cy, drumBot + 0.006, rDrum, drumTop - 0.006, rDrum, matteWhite, 0, 32, false, false);
    // Slight bottom bevel lip + crisp bezel transition
    cyl(cx, cy, drumBot, rDrum - 0.005, drumBot + 0.006, rDrum, softWhite, 0, 32, false, false);
    annulus(cx, cy, drumBot, rDiff, rDrum - 0.005, bezelShadow, 0, 32, 0.92);
    // Full circular luminous bottom LED diffuser (gently recessed 2mm for crisp rim look)
    cyl(cx, cy, drumBot + 0.002, rDiff, drumBot + 0.005, rDiff, litCol, em, 32, true, false);

    // 5. Three retractable curved transparent crystal-acrylic fan blades mounted above the LED drum
    // Smoothly deploy from folded curl (deploy = 0) to wide centrifugal sweep (deploy = 1)
    const d = Math.max(0, Math.min(1, deploy));
    const pivotR = 0.146;
    const bladeBaseZ = drumTop + 0.012;
    // Folded: swept tightly along the circular top edge of the white drum; Deployed: sweeps outward to ~0.55m radius
    const swingAngle = -1.48 * (1 - d) + 0.10 * d;
    const bladeLen = 0.255 + 0.175 * d;
    const steps = 9;

    const glassCol = [0.88, 0.92, 0.97];
    const glassHi = [0.98, 0.99, 1.0];
    const edgeDark = [0.16, 0.19, 0.24];
    const hingeCol = [0.84, 0.87, 0.92];

    for (let k = 0; k < 3; k++) {
      const mountA = spinAngle + (k * tau) / 3;
      const px = cx + pivotR * cos(mountA);
      const py = cy + pivotR * sin(mountA);

      // Clear-chrome cylindrical pivot hinge mount on top of LED drum (visible in reference photo)
      cyl(px, py, drumTop, 0.023, drumTop + 0.036, 0.021, hingeCol, 0, 12, false, true, 0.56);
      cyl(px, py, drumTop + 0.002, 0.013, drumTop + 0.030, 0.013, [0.46, 0.49, 0.54], 0, 10, false, true, 0.72);

      // Local blade frame rotated by (mountA + swingAngle)
      const dirA = mountA + swingAngle;
      const ux = cos(dirA),
        uy = sin(dirA);
      const vx = -uy,
        vy = ux;

      const leadPts = [];
      const trailPts = [];
      const leadTopPts = [];
      const trailTopPts = [];
      const thickness = 0.0065;

      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        // Forward radial reach + graceful crescent sweep curve (matches the curved transparent acrylic paddle)
        const along = 0.018 + bladeLen * t;
        const sweep = -(0.048 * t * t + 0.022 * sin(t * PI)) * (1.28 - 0.35 * d);
        // Width tapers smoothly from rounded root neck to wide curved paddle tip
        const halfW = 0.024 + 0.056 * sin(Math.pow(t, 0.72) * PI * 0.86) + 0.014 * t * (1 - t * 0.45);
        // Aerodynamic upward arch near root then gentle downward tip droop (clearly visible in photo side silhouette)
        const zCenter = bladeBaseZ + 0.026 * sin(t * PI * 0.82) - 0.024 * t * t;
        // Blade aerodynamic pitch twist (leading edge slightly higher than trailing edge)
        const pitchDz = 0.014 * (0.4 + 0.6 * t);

        const bx = px + ux * along + vx * sweep;
        const by = py + uy * along + vy * sweep;

        const lx = bx + vx * halfW;
        const ly = by + vy * halfW;
        const lz = zCenter + pitchDz;

        const tx = bx - vx * halfW;
        const ty = by - vy * halfW;
        const tz = zCenter - pitchDz;

        leadPts.push([lx, ly, lz - thickness * 0.5]);
        trailPts.push([tx, ty, tz - thickness * 0.5]);
        leadTopPts.push([lx, ly, lz + thickness * 0.5]);
        trailTopPts.push([tx, ty, tz + thickness * 0.5]);
      }

      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        // Clear crystal-acrylic blade top & bottom surfaces (subtle specular gradient)
        const bodyAlpha = 0.22 + 0.08 * sin(t * PI);
        const shimmer = 0.94 + 0.14 * cos(mountA + t * 2.1);
        quad(leadTopPts[s], leadTopPts[s + 1], trailTopPts[s + 1], trailTopPts[s], glassCol, 0.06, shimmer, bodyAlpha);
        quad(leadPts[s], trailPts[s], trailPts[s + 1], leadPts[s + 1], glassHi, 0.04, 0.92, bodyAlpha * 0.82);

        // Refracted smoky-dark acrylic thickness edge along leading & trailing rims (iconic look in photo!)
        quad(leadPts[s], leadPts[s + 1], leadTopPts[s + 1], leadTopPts[s], edgeDark, 0, 1.0, 0.76);
        quad(trailPts[s], trailTopPts[s], trailTopPts[s + 1], trailPts[s + 1], edgeDark, 0, 0.92, 0.58);

        // Subtle crisp white specular highlight strip hugging the leading rim
        const inset = 0.14;
        const hi0 = [
          leadTopPts[s][0] + (trailTopPts[s][0] - leadTopPts[s][0]) * inset,
          leadTopPts[s][1] + (trailTopPts[s][1] - leadTopPts[s][1]) * inset,
          leadTopPts[s][2] + 0.0008,
        ];
        const hi1 = [
          leadTopPts[s + 1][0] + (trailTopPts[s + 1][0] - leadTopPts[s + 1][0]) * inset,
          leadTopPts[s + 1][1] + (trailTopPts[s + 1][1] - leadTopPts[s + 1][1]) * inset,
          leadTopPts[s + 1][2] + 0.0008,
        ];
        quad(leadTopPts[s], leadTopPts[s + 1], hi1, hi0, glassHi, 0.18, 1.08, 0.44);
      }

      // Tip refractive edge cap
      quad(leadPts[steps], trailPts[steps], trailTopPts[steps], leadTopPts[steps], edgeDark, 0, 1.0, 0.72);
    }
  }

  function homePodMini(x, y, z, playing, timeSec, phaseOffset = 0) {
    cyl(x, y, z, 0.044, z + 0.010, 0.046, [0.46, 0.47, 0.50], 0, 16, true, false);
    sphere(x, y, z + 0.056, 0.064, 0.064, 0.052, [0.97, 0.97, 0.99], 0.08, 18, 12);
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
    opPtr = 0;
    trPtr = 0;
    const dt = lastTime ? Math.min(0.08, Math.max(0, timeSec - lastTime)) : 0.016;
    lastTime = timeSec;
    const gearSpeeds = [0, 4.2, 7.8, 12.2];
    for (const id of [2, 6]) {
      const g = fan?.[id] || 0;
      const targetVel = gearSpeeds[g] || 0;
      const targetDeploy = g > 0 ? 1 : 0;
      // Smooth spin-up / coast-down and graceful centrifugal blade unfold/retract
      fanVel[id] += (targetVel - fanVel[id]) * Math.min(1, dt * (g > 0 ? 3.5 : 2.2));
      if (Math.abs(fanVel[id]) < 0.02 && g === 0) fanVel[id] = 0;
      fanAngles[id] = (fanAngles[id] + dt * fanVel[id]) % tau;
      fanDeploy[id] += (targetDeploy - fanDeploy[id]) * Math.min(1, dt * (g > 0 ? 4.2 : 3.0));
      if (Math.abs(fanDeploy[id] - targetDeploy) < 0.002) fanDeploy[id] = targetDeploy;
    }

    // 1. Ceiling fixtures
    // Dual identical 3D Retractable Transparent-Blade Fan Ceiling Lights (Living Room + Guest Bedroom)
    if (showCeilings) {
      fanCeilingLight(6.452, 3.176, 2.75, dev[6] || 0, cct?.[6] ?? 4000, fan?.[6] || 0, fanAngles[6], fanDeploy[6]);
      fanCeilingLight(1.318, 6.52, 2.75, dev[2] || 0, cct?.[2] ?? 4000, fan?.[2] || 0, fanAngles[2], fanDeploy[2]);
    }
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
    for (let i = 0; i < segsH; i++) {
      const t = (i + 0.5) / segsH;
      const cy = yMin + (yMax - yMin) * t;
      const hy = (yMax - yMin) / (segsH * 2) - 0.004;
      const topC = ambOn > 0 ? mix3(mix3(tvCols.left, tvCols.top, 0.6), mix3(tvCols.top, tvCols.right, 0.4), t) : [0.22, 0.22, 0.25];
      const botC = ambOn > 0 ? mix3(mix3(tvCols.left, tvCols.bottom, 0.6), mix3(tvCols.bottom, tvCols.right, 0.4), t) : [0.22, 0.22, 0.25];
      box(tvX, cy, zMax + 0.016, 0.016, hy, 0.015, topC, ambOn > 0 ? 0.45 + 0.55 * ambOn : 0);
      box(tvX, cy, zMin - 0.016, 0.016, hy, 0.015, botC, ambOn > 0 ? 0.45 + 0.55 * ambOn : 0);
    }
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
    cyl(5.96, 1.72, 0.005, 0.115, 0.025, 0.115, [0.84, 0.74, 0.58], 0, 14, true, true);
    cyl(5.96, 1.72, 0.025, 0.022, 0.616, 0.022, [0.82, 0.72, 0.56], 0, 10, false, false);
    cyl(5.96, 1.72, 0.616, 0.132, 0.646, 0.132, [0.95, 0.94, 0.91], 0, 16, true, true);
    homePodMini(5.96, 1.72, 0.646, musicOn, timeSec, 0);
    homePodMini(6.00, 4.81, 0.646, musicOn, timeSec, 1.6);
  }

  function draw(optics, mode, houseProgram, state) {
    const showCeilings = optics.inside || state.ceilings;
    buildFrame(state.dev, state.cct, state.fan, showCeilings, optics.inside, state.tvActive, state.timeSec);
    if (!opPtr && !trPtr) return;
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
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

    if (opPtr) {
      gl.bufferData(gl.ARRAY_BUFFER, opBuf.subarray(0, opPtr), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, opPtr / STRIDE);
    }
    if (trPtr) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.bufferData(gl.ARRAY_BUFFER, trBuf.subarray(0, trPtr), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, trPtr / STRIDE);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    gl.useProgram(houseProgram);
  }

  function context() {
    initGl();
  }

  return { draw, context };
}
