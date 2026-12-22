// Small, independently drawn fixtures. Use the house's actual world projection and
// depth buffer, including the floor and bathroom mirror virtual-camera passes.
function createResidentProps(gl, stations) {
  const program = gl.createProgram();
  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, '#version 300 es\nprecision highp float;\n' + src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program, sh);
    gl.deleteShader(sh);
  }
  compile(
    gl.VERTEX_SHADER,
    `layout(location=0) in vec3 p;layout(location=1) in vec3 color;
    uniform vec3 origin,eyeV,rightV,upV;uniform vec2 shift;uniform float mirror;uniform bool indoors;out vec3 c;
    void main(){ c=color;vec3 q=p;if(mirror==-1.)q.z=-q.z; if(mirror==-2.)q.y=15.8644-q.y;if(mirror==-3.)q.x=15.72374-q.x;
    q-=origin;float d=-dot(q,eyeV);gl_Position=indoors?vec4(dot(q,rightV),dot(q,upV),1.005*d-.086,d):vec4(dot(q,rightV)+shift.x,dot(q,upV)+shift.y,2.*(4.-p.z)/5.-1.,1.);}`,
  );
  compile(gl.FRAGMENT_SHADER, `in vec3 c;out vec4 outColor;void main(){outColor=vec4(c,1.);}`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  const u = Object.fromEntries(
    ['origin', 'eyeV', 'rightV', 'upV', 'shift', 'indoors', 'mirror'].map((k) => [
      k,
      gl.getUniformLocation(program, k),
    ]),
  );
  const vao = gl.createVertexArray(),
    vb = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
  }
  gl.bindVertexArray(null);
  let bytes = new Float32Array(56000),
    n = 0;
  const { sin, cos } = Math,
    add = (a, b, f = 1) => a.map((v, i) => v + b[i] * f);
  function quad(a, b, c, d, color, k = 1) {
    for (const p of [a, b, c, a, c, d]) {
      bytes[n++] = p[0];
      bytes[n++] = p[1];
      bytes[n++] = p[2];
      bytes[n++] = color[0] * k;
      bytes[n++] = color[1] * k;
      bytes[n++] = color[2] * k;
    }
  }
  const plates = [];
  for (const i of lightIds) {
    const p = stations['light' + i];
    if (!p.target) continue;
    let tile = plates.find((b) => Math.hypot(...add(b.p, p.target, -1)) < 0.083);
    if (!tile) {
      tile = { p: p.target, a: p.wallAngle ?? p.angle, ids: [], room: p.room };
      plates.push(tile);
    }
    tile.ids.push(i);
  }
  function pose(s, lamps, day) {
    n = 0;
    for (const { p, a, ids, room } of plates) {
      const N = [-cos(a), -sin(a), 0],
        V = [-sin(a), cos(a), 0];
      const point = (t, z, d) => [p[0] + N[0] * d + V[0] * t, p[1] + N[1] * d + V[1] * t, p[2] + z];
      function panel(x, z, w, h, d, thick, rgb, l) {
        const ring = (o, b) => [
          point(x - w + b, z - h + b, o),
          point(x + w - b, z - h + b, o),
          point(x + w - b, z + h - b, o),
          point(x - w + b, z + h - b, o),
        ];
        const back = ring(d, 0),
          front = ring(d + thick, Math.min(0.004, thick * 0.28));
        quad(...front, rgb, l);
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          quad(back[i], back[j], front[j], front[i], rgb, l * [0.52, 0.74, 1.04, 0.76][i]);
        }
      }
      const dim = Math.min(
        1,
        0.36 + 0.45 * day + (0.28 * Math.max(...ids.map((i) => lamps[i] || 0))) / 100,
      );
      const m = ids.length;
      panel(0, 0, 0.039 * m + 0.014, 0.063, -0.021, 0.027, [0.68, 0.64, 0.57], dim);
      panel(0, 0, 0.039 * m + 0.012, 0.06, 0.006, 0.007, [0.95, 0.93, 0.89], dim);
      ids.forEach((id, j) => {
        const center = (j - (m - 1) * 0.5) * 0.078;
        panel(center, 0, 0.037, 0.046, 0.013, 0.003, [0.45, 0.4, 0.36], dim);
        const pressed =
          s.action === 'press' &&
          s.switchIds?.includes(id) &&
          s.target &&
          Math.hypot(...add(s.target, p, -1)) < 0.1 &&
          Math.abs(s.u - 0.62) < 0.075;
        panel(center, 0, 0.0355, 0.044, 0.015, pressed ? 0.004 : 0.008, [0.98, 0.96, 0.925], dim);
        panel(
          center,
          0.021,
          0.011,
          0.0026,
          pressed ? 0.019 : 0.023,
          0.001,
          lamps[id] ? [1, 0.68, 0.23] : [0.37, 0.47, 0.52],
          1,
        );
      });
    }
    if (s.rod) {
      const [a, b] = s.rod,
        v = add(b, a, -1),
        d = Math.hypot(...v) || 1,
        l = Math.hypot(v[0], v[1]) || 1;
      const t = [v[1] / l, -v[0] / l, 0],
        k = [(v[0] * v[2]) / l / d, (v[1] * v[2]) / l / d, -l / d];
      for (let j = 0; j < 8; j++) {
        const face = (p, i) =>
          add(add(p, t, 0.009 * cos((i * Math.PI) / 4)), k, 0.009 * sin((i * Math.PI) / 4));
        quad(
          face(a, j),
          face(a, j + 1),
          face(b, j + 1),
          face(b, j),
          [0.91, 0.79, 0.55],
          0.78 + 0.18 * sin((j * Math.PI) / 4),
        );
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, bytes.subarray(0, n), gl.DYNAMIC_DRAW);
  }
  function draw(o, mode, house) {
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.disable(gl.CULL_FACE);
    gl.depthRange(0, 1);
    for (const k of ['eye', 'right', 'up']) gl.uniform3fv(u[k + 'V'], o[k]);
    gl.uniform3fv(u.origin, o.origin);
    gl.uniform2fv(u.shift, o.shift);
    gl.uniform1i(u.indoors, o.inside);
    gl.uniform1f(u.mirror, mode);
    gl.drawArrays(gl.TRIANGLES, 0, n / 6);
    gl.bindVertexArray(null);
    gl.enable(gl.CULL_FACE);
    gl.useProgram(house);
  }
  return { pose, draw };
}
