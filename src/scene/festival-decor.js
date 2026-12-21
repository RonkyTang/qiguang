// Procedural WebGL 2 3D festival decorations rendered in exact house world coordinates
// (overview, indoor cameras, floor reflections, and mirrors).
function createFestivalDecor(gl) {
  let program, vao, vb, u;
  const { sin, cos, PI } = Math;
  const tau = PI * 2;
  let activeTheme = '';
  let vertCount = 0;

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
      uniform float mirror,time;
      uniform bool indoors;
      out vec3 c;
      out float glow;
      void main(){
        c=color;
        glow=emissive;
        vec3 wp=p;
        if(emissive>1.5){
          float sway=sin(time*1.8+p.x*3.1+p.y*2.3)*.012;
          wp.x+=sway;
        }
        vec3 q=wp;
        if(mirror==-1.)q.z=-q.z;
        if(mirror==-2.)q.y=15.8644-q.y;
        if(mirror==-3.)q.x=15.72374-q.x;
        q-=origin;
        float d=-dot(q,eyeV);
        gl_Position=indoors
          ? vec4(dot(q,rightV),dot(q,upV),1.005*d-.086,d)
          : vec4(dot(q,rightV)+shift.x,dot(q,upV)+shift.y,2.*(4.-wp.z)/5.-1.,1.);
      }`,
    );
    compile(
      gl.FRAGMENT_SHADER,
      `in vec3 c;
      in float glow;
      uniform float time,lightLevel;
      out vec4 outColor;
      void main(){
        float pulse=glow>.5 ? (.86+.18*sin(time*3.6+c.r*11.+c.g*7.)) : 1.;
        float shade=glow>.5 ? 1.12*pulse : mix(.54,1.02,lightLevel);
        outColor=vec4(min(vec3(1.15),c*shade),1.);
      }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    u = Object.fromEntries(
      ['origin', 'eyeV', 'rightV', 'upV', 'shift', 'indoors', 'mirror', 'time', 'lightLevel'].map((k) => [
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

  function buildGeometry(theme) {
    const out = [];
    const pushV = (p, col, em = 0, shade = 1) => {
      out.push(p[0], p[1], p[2], col[0] * shade, col[1] * shade, col[2] * shade, em);
    };
    const tri = (a, b, c, col, em = 0, shade = 1) => {
      pushV(a, col, em, shade);
      pushV(b, col, em, shade);
      pushV(c, col, em, shade);
    };
    const quad = (a, b, c, d, col, em = 0, shade = 1) => {
      tri(a, b, c, col, em, shade);
      tri(a, c, d, col, em, shade);
    };
    const box = (cx, cy, cz, sx, sy, sz, col, em = 0) => {
      const x0 = cx - sx, x1 = cx + sx, y0 = cy - sy, y1 = cy + sy, z0 = cz - sz, z1 = cz + sz;
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, em, 1.06);
      quad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], col, em, 0.65);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col, em, 0.86);
      quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], col, em, 0.8);
      quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], col, em, 0.74);
      quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], col, em, 0.94);
    };
    const sphere = (cx, cy, cz, rx, ry, rz, col, em = 0, segs = 12, rings = 8) => {
      for (let j = 0; j < rings; j++) {
        const b0 = -PI / 2 + (PI * j) / rings;
        const b1 = -PI / 2 + (PI * (j + 1)) / rings;
        const sh = 0.72 + 0.34 * (0.5 + 0.5 * sin((b0 + b1) * 0.5));
        for (let i = 0; i < segs; i++) {
          const a0 = (tau * i) / segs;
          const a1 = (tau * (i + 1)) / segs;
          const pt = (a, b) => [cx + rx * cos(b) * cos(a), cy + ry * cos(b) * sin(a), cz + rz * sin(b)];
          quad(pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1), col, em, sh);
        }
      }
    };
    const cone = (cx, cy, z0, r0, z1, r1, col, em = 0, segs = 14) => {
      for (let i = 0; i < segs; i++) {
        const a0 = (tau * i) / segs, a1 = (tau * (i + 1)) / segs;
        const sh = 0.76 + 0.28 * cos(a0 + 0.6);
        const p0 = [cx + r0 * cos(a0), cy + r0 * sin(a0), z0];
        const p1 = [cx + r0 * cos(a1), cy + r0 * sin(a1), z0];
        const p2 = [cx + r1 * cos(a1), cy + r1 * sin(a1), z1];
        const p3 = [cx + r1 * cos(a0), cy + r1 * sin(a0), z1];
        quad(p0, p1, p2, p3, col, em, sh);
      }
    };
    const lantern = (x, y, z, bodyCol, capCol = [0.95, 0.78, 0.28], scale = 1) => {
      // Cord from ceiling
      cone(x, y, z + 0.16 * scale, 0.008, 2.68, 0.008, capCol, 0, 6);
      // Top & bottom gold rims
      cone(x, y, z + 0.11 * scale, 0.075 * scale, z + 0.15 * scale, 0.06 * scale, capCol, 0.3, 10);
      cone(x, y, z - 0.14 * scale, 0.06 * scale, z - 0.1 * scale, 0.075 * scale, capCol, 0.3, 10);
      // Glowing ribbed globe
      sphere(x, y, z, 0.145 * scale, 0.145 * scale, 0.125 * scale, bodyCol, 2, 14, 9);
      // Hanging tassel
      cone(x, y, z - 0.34 * scale, 0.028 * scale, z - 0.14 * scale, 0.012 * scale, capCol, 2, 8);
    };
    const garland = (p0, p1, sag, colors, flags = false) => {
      const steps = 12;
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps, t1 = (i + 1) / steps, tm = (t0 + t1) * 0.5;
        const at = (t) => [
          p0[0] + (p1[0] - p0[0]) * t,
          p0[1] + (p1[1] - p0[1]) * t,
          p0[2] + (p1[2] - p0[2]) * t - sag * 4 * t * (1 - t),
        ];
        const a = at(t0), b = at(t1), m = at(tm);
        // Thin wire
        quad(a, b, [b[0], b[1], b[2] + 0.01], [a[0], a[1], a[2] + 0.01], [0.35, 0.32, 0.28], 0, 1);
        const col = colors[i % colors.length];
        if (flags) {
          tri(a, b, [m[0], m[1], m[2] - 0.14], col, 0.2, 1);
        } else {
          sphere(m[0], m[1], m[2] - 0.032, 0.026, 0.026, 0.032, col, 2, 8, 6);
        }
      }
    };

    if (theme === 'springFestival') {
      // Red lanterns at balcony arch, living room, and entryway
      lantern(5.85, 1.78, 2.26, [0.95, 0.16, 0.12], [0.98, 0.8, 0.26], 1.05);
      lantern(7.15, 1.78, 2.26, [0.95, 0.16, 0.12], [0.98, 0.8, 0.26], 1.05);
      lantern(6.48, 4.95, 2.34, [0.96, 0.2, 0.14], [0.98, 0.82, 0.3], 0.92);
      lantern(7.10, 8.75, 2.34, [0.95, 0.16, 0.12], [0.98, 0.8, 0.26], 0.88);
      // Warm golden string lights across arch
      garland([5.35, 1.78, 2.52], [7.55, 1.78, 2.52], 0.18, [[1, 0.84, 0.32], [1, 0.3, 0.22]]);
      // Red diamond Fu plaque on east wall near living/dining
      const wx = 7.98, wy = 5.45, wz = 1.65, r = 0.22;
      quad([wx, wy, wz + r], [wx, wy - r, wz], [wx, wy, wz - r], [wx, wy + r, wz], [0.88, 0.12, 0.1], 0.2, 1);
      quad([wx - 0.006, wy, wz + r * 0.55], [wx - 0.006, wy - r * 0.55, wz], [wx - 0.006, wy, wz - r * 0.55], [wx - 0.006, wy + r * 0.55, wz], [0.98, 0.82, 0.28], 1, 1);
      // Tangerine & New Year candy platter on dining table (5.92, 7.22, 0.76)
      cone(5.92, 7.22, 0.76, 0.17, 0.79, 0.2, [0.85, 0.14, 0.12], 0, 14);
      for (let i = 0; i < 5; i++) {
        const a = (tau * i) / 5;
        sphere(5.92 + 0.075 * cos(a), 7.22 + 0.075 * sin(a), 0.83, 0.044, 0.044, 0.038, [1.0, 0.54, 0.1], 0.1, 10, 7);
      }
      sphere(5.92, 7.22, 0.87, 0.045, 0.045, 0.04, [1.0, 0.6, 0.12], 0.1, 10, 7);
    } else if (theme === 'christmas') {
      // Full 3D Christmas tree in open living-room corner (7.60, 5.42, 0)
      const tx = 7.6, ty = 5.42;
      // Tree trunk & pot
      cone(tx, ty, 0.01, 0.14, 0.22, 0.17, [0.68, 0.18, 0.16], 0, 12);
      cone(tx, ty, 0.2, 0.055, 0.42, 0.045, [0.36, 0.22, 0.13], 0, 10);
      // 4 tiered evergreen pine cones
      cone(tx, ty, 0.34, 0.44, 0.82, 0.16, [0.11, 0.38, 0.2], 0, 14);
      cone(tx, ty, 0.68, 0.37, 1.12, 0.12, [0.13, 0.44, 0.23], 0, 14);
      cone(tx, ty, 0.98, 0.28, 1.38, 0.08, [0.16, 0.5, 0.26], 0, 14);
      cone(tx, ty, 1.24, 0.19, 1.62, 0.01, [0.19, 0.55, 0.29], 0, 14);
      // Glowing golden star topper
      sphere(tx, ty, 1.66, 0.075, 0.075, 0.075, [1.0, 0.88, 0.34], 2, 10, 8);
      // Twinkling colored ornaments spiralling around the tree
      const ornCols = [[0.96, 0.2, 0.22], [1.0, 0.84, 0.28], [0.36, 0.78, 1.0], [1.0, 0.55, 0.72]];
      for (let i = 0; i < 18; i++) {
        const f = i / 17;
        const z = 0.44 + f * 1.06;
        const r = (1 - f) * 0.36 + 0.08;
        const a = i * 1.55;
        sphere(tx + r * cos(a), ty + r * sin(a), z, 0.032, 0.032, 0.032, ornCols[i % ornCols.length], 2, 8, 6);
      }
      // Wrapped gift boxes beneath the tree
      box(tx - 0.28, ty - 0.18, 0.1, 0.11, 0.1, 0.095, [0.88, 0.2, 0.22], 0);
      box(tx - 0.28, ty - 0.18, 0.105, 0.114, 0.022, 0.098, [0.98, 0.84, 0.3], 0.2);
      box(tx - 0.22, ty + 0.22, 0.085, 0.095, 0.095, 0.08, [0.22, 0.52, 0.84], 0);
      box(tx - 0.22, ty + 0.22, 0.09, 0.02, 0.098, 0.084, [1.0, 0.92, 0.7], 0.2);
      // Warm fairy light garlands along balcony arch and living room
      garland([5.3, 1.78, 2.52], [7.55, 1.78, 2.52], 0.2, [[1.0, 0.86, 0.42], [0.95, 0.28, 0.26], [0.34, 0.9, 0.52]]);
      garland([5.25, 4.9, 2.54], [7.55, 4.9, 2.54], 0.22, [[1.0, 0.88, 0.48], [0.45, 0.82, 1.0]]);
    } else if (theme === 'midAutumn') {
      // Glowing warm amber palace lanterns
      lantern(6.0, 1.78, 2.26, [1.0, 0.76, 0.28], [0.85, 0.36, 0.14], 0.95);
      lantern(7.05, 1.78, 2.26, [1.0, 0.76, 0.28], [0.85, 0.36, 0.14], 0.95);
      lantern(6.48, 4.95, 2.34, [1.0, 0.84, 0.44], [0.9, 0.48, 0.16], 0.86);
      // Mooncake & tea tray on dining table
      cone(5.92, 7.22, 0.76, 0.19, 0.78, 0.21, [0.42, 0.25, 0.15], 0, 16);
      for (const [dx, dy] of [[-0.07, -0.05], [0.07, -0.05], [-0.07, 0.06], [0.07, 0.06]]) {
        cone(5.92 + dx, 7.22 + dy, 0.78, 0.045, 0.82, 0.042, [0.86, 0.56, 0.22], 0.1, 10);
      }
      // Small glowing jade moon lantern on table
      sphere(5.92, 6.88, 0.86, 0.075, 0.075, 0.075, [1.0, 0.88, 0.52], 2, 12, 8);
    } else if (theme === 'winterSolstice') {
      // Cozy warm amber fairy lights across balcony arch & living room
      garland([5.32, 1.78, 2.52], [7.55, 1.78, 2.52], 0.18, [[1.0, 0.82, 0.44], [1.0, 0.68, 0.34]]);
      garland([5.25, 4.9, 2.54], [7.5, 4.9, 2.54], 0.18, [[1.0, 0.86, 0.52], [1.0, 0.72, 0.38]]);
      // Warm ceramic tangyuan / dumpling bowl on dining table (5.92, 7.22, 0.76)
      cone(5.92, 7.22, 0.76, 0.11, 0.84, 0.17, [0.92, 0.88, 0.8], 0, 16);
      cone(5.92, 7.22, 0.825, 0.155, 0.835, 0.155, [0.98, 0.9, 0.72], 0.15, 14);
      // Plump glowing white & sesame tangyuan inside the warm bowl
      for (const [dx, dy, c] of [
        [-0.05, -0.03, [1, 0.98, 0.94]],
        [0.05, -0.02, [1, 0.94, 0.8]],
        [0, 0.05, [0.98, 0.86, 0.86]],
        [0.01, -0.06, [1, 0.98, 0.94]],
        [-0.04, 0.04, [0.94, 0.98, 0.88]],
      ]) {
        sphere(5.92 + dx, 7.22 + dy, 0.845, 0.03, 0.03, 0.024, c, 0.2, 8, 6);
      }
      // Cozy table candle lantern beside bowl
      cone(5.92, 6.86, 0.76, 0.048, 0.86, 0.048, [0.98, 0.92, 0.78], 0.1, 10);
      sphere(5.92, 6.86, 0.89, 0.024, 0.024, 0.038, [1.0, 0.74, 0.24], 2, 8, 6);
    } else if (theme === 'halloween') {
      // Glowing Jack-o'-Lantern pumpkins on dining table & TV cabinet
      const pumpkin = (x, y, z, r) => {
        sphere(x, y, z + r * 0.82, r, r, r * 0.82, [0.96, 0.44, 0.08], 0.65, 14, 10);
        cone(x, y, z + r * 1.55, r * 0.16, z + r * 1.95, r * 0.08, [0.22, 0.42, 0.16], 0, 8);
        // Glowing inner eyes / candle shine
        sphere(x + r * 0.75, y - r * 0.28, z + r * 0.95, r * 0.16, r * 0.14, r * 0.14, [1.0, 0.88, 0.3], 2, 6, 5);
        sphere(x + r * 0.75, y + r * 0.28, z + r * 0.95, r * 0.16, r * 0.14, r * 0.14, [1.0, 0.88, 0.3], 2, 6, 5);
      };
      pumpkin(5.92, 7.22, 0.76, 0.15);
      pumpkin(7.72, 2.38, 0.46, 0.14);
      pumpkin(7.64, 5.42, 0.0, 0.22);
      garland([5.3, 1.78, 2.52], [7.55, 1.78, 2.52], 0.2, [[1.0, 0.54, 0.12], [0.68, 0.32, 0.98]]);
    } else if (theme === 'easter') {
      // Pastel bunting flags across balcony arch & living room
      garland([5.3, 1.78, 2.52], [7.55, 1.78, 2.52], 0.2, [[1.0, 0.76, 0.84], [0.7, 0.94, 0.82], [0.76, 0.84, 1.0], [1.0, 0.92, 0.62]], true);
      // Woven Easter egg basket on dining table
      cone(5.92, 7.22, 0.76, 0.14, 0.86, 0.18, [0.76, 0.58, 0.34], 0, 14);
      const eggCols = [[1.0, 0.74, 0.82], [0.66, 0.92, 0.78], [0.72, 0.82, 1.0], [1.0, 0.9, 0.56], [0.88, 0.74, 1.0]];
      for (let i = 0; i < 5; i++) {
        const a = (tau * i) / 5;
        sphere(5.92 + 0.07 * cos(a), 7.22 + 0.07 * sin(a), 0.88, 0.036, 0.036, 0.052, eggCols[i], 0.2, 8, 6);
      }
    } else if (theme === 'thanksgiving') {
      // Autumn harvest centerpiece (pumpkins + warm candles + golden bunting)
      garland([5.3, 1.78, 2.52], [7.55, 1.78, 2.52], 0.18, [[0.96, 0.62, 0.22], [0.86, 0.32, 0.16], [0.98, 0.82, 0.32]], true);
      sphere(5.92, 7.22, 0.86, 0.13, 0.13, 0.1, [0.92, 0.48, 0.14], 0.1, 12, 8);
      sphere(5.76, 7.08, 0.83, 0.085, 0.085, 0.07, [0.98, 0.74, 0.24], 0.1, 10, 7);
      cone(6.08, 7.08, 0.76, 0.038, 0.92, 0.038, [0.98, 0.92, 0.8], 0.1, 10);
      sphere(6.08, 7.08, 0.95, 0.022, 0.022, 0.036, [1.0, 0.76, 0.24], 2, 8, 6);
    } else if (theme === 'dragonBoat') {
      // Emerald zongzi platter on dining table & festive green/gold garland
      garland([5.3, 1.78, 2.52], [7.55, 1.78, 2.52], 0.18, [[0.28, 0.78, 0.46], [0.98, 0.8, 0.28], [0.92, 0.28, 0.24]], true);
      cone(5.92, 7.22, 0.76, 0.18, 0.785, 0.2, [0.88, 0.82, 0.68], 0, 14);
      for (const [dx, dy] of [[-0.06, -0.04], [0.06, -0.04], [0, 0.06]]) {
        cone(5.92 + dx, 7.22 + dy, 0.785, 0.065, 0.875, 0.008, [0.18, 0.56, 0.28], 0.05, 4);
      }
    } else if (theme === 'valentine') {
      // Rose bouquet vase on dining table + warm rose-gold string lights
      garland([5.3, 1.78, 2.52], [7.55, 1.78, 2.52], 0.2, [[1.0, 0.52, 0.72], [1.0, 0.84, 0.88]]);
      cone(5.92, 7.22, 0.76, 0.065, 0.98, 0.045, [0.94, 0.9, 0.96], 0, 12);
      for (let i = 0; i < 7; i++) {
        const a = (tau * i) / 7;
        const r = i === 0 ? 0 : 0.065;
        sphere(5.92 + r * cos(a), 7.22 + r * sin(a), 1.03 + (i % 2) * 0.035, 0.042, 0.042, 0.038, i % 2 ? [0.96, 0.22, 0.36] : [1.0, 0.52, 0.68], 0.35, 8, 6);
      }
    } else if (theme === 'sakura') {
      // Cherry blossom branch vase on dining table + pastel pink fairy garland
      garland([5.3, 1.78, 2.52], [7.55, 1.78, 2.52], 0.2, [[1.0, 0.76, 0.86], [1.0, 0.92, 0.96]]);
      cone(5.92, 7.22, 0.76, 0.07, 1.0, 0.042, [0.88, 0.86, 0.94], 0, 12);
      cone(5.92, 7.22, 0.98, 0.014, 1.28, 0.008, [0.38, 0.24, 0.18], 0, 6);
      for (let i = 0; i < 9; i++) {
        const a = i * 1.3;
        const r = 0.05 + (i % 3) * 0.045;
        sphere(5.92 + r * cos(a), 7.22 + r * sin(a), 1.05 + i * 0.032, 0.036, 0.036, 0.03, [1.0, 0.78, 0.88], 0.35, 8, 6);
      }
    } else if (theme === 'celebration') {
      // Colorful celebration bunting & sparkling fairy lights
      garland([5.3, 1.78, 2.52], [7.55, 1.78, 2.52], 0.2, [[0.98, 0.42, 0.44], [1.0, 0.82, 0.32], [0.42, 0.84, 0.98], [0.78, 0.62, 1.0]], true);
      garland([5.25, 4.9, 2.54], [7.55, 4.9, 2.54], 0.22, [[1.0, 0.88, 0.48], [0.82, 0.66, 1.0], [0.46, 0.9, 0.76]]);
      // Celebration floral centerpiece on table
      cone(5.92, 7.22, 0.76, 0.08, 0.92, 0.06, [0.95, 0.88, 0.72], 0, 12);
      for (let i = 0; i < 6; i++) {
        const a = (tau * i) / 6;
        sphere(5.92 + 0.06 * cos(a), 7.22 + 0.06 * sin(a), 0.97, 0.042, 0.042, 0.04, [[1, 0.82, 0.3], [0.78, 0.62, 1], [0.44, 0.88, 0.74]][i % 3], 0.4, 8, 6);
      }
    }

    return new Float32Array(out);
  }

  function setTheme(theme) {
    const next = theme || '';
    if (next === activeTheme) return;
    activeTheme = next;
    if (!next) {
      vertCount = 0;
      return;
    }
    const data = buildGeometry(next);
    vertCount = data.length / 7;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  function context() {
    initGl();
    const prev = activeTheme;
    activeTheme = '';
    setTheme(prev);
  }

  function draw(optics, mode, houseProgram, timeSec = 0, lightLevel = 1) {
    if (!vertCount) return;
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
    gl.uniform1f(u.time, timeSec);
    gl.uniform1f(u.lightLevel, lightLevel);
    gl.drawArrays(gl.TRIANGLES, 0, vertCount);
    gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    gl.useProgram(houseProgram);
  }

  return { setTheme, draw, context, get theme() { return activeTheme; } };
}
