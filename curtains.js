// Two leaves per exterior window, in camera API order. Distances in metres.
// Match curtainTrack in scene.h. Hem datums clear the stone lips at
// .1295 / .4915 / .5865, including the ripples along the bottom edge.
function createCurtains(gl, wake) {
  const tracks = [
    // centre, rail Y, hem Z, half span, gathered width, pleats per leaf
    [6.558, 0.184, 0.157, 1.456, 0.408, 7],
    [3.418, 1.244, 0.519, 1.414, 0.417, 7],
    [0.966, 4.549, 0.614, 0.703, 0.194, 4],
  ];
  const targets = tracks.map(() => false),
    amounts = tracks.map(() => 0),
    velocity = tracks.map(() => 0),
    motion = matchMedia('(prefers-reduced-motion: reduce)');
  function settle() {
    for (let i = 0; i < tracks.length; i++) {
      amounts[i] = Number(targets[i]);
      velocity[i] = 0;
    }
    wake();
  }
  motion.addEventListener('change', () => {
    if (motion.matches) settle();
  });
  function restore() {
    targets.fill(false);
    settle();
  }
  function set(i, closed) {
    if (!Number.isInteger(i) || !tracks[i] || typeof closed !== 'boolean') return;
    if (targets[i] === closed) return;
    targets[i] = closed;
    if (motion.matches) settle();
    else wake();
  }
  // Exact critically damped step: retarget the rail without resetting its
  // position or velocity. One scalar drives geometry, daylight and the cat.
  function advance(dt) {
    const k = 7.6,
      falloff = Math.exp(-k * dt);
    let moving = false;
    for (let i = 0; i < tracks.length; i++) {
      const goal = Number(targets[i]),
        d = amounts[i] - goal;
      if (!d && !velocity[i]) continue;
      const s = (velocity[i] + k * d) * dt;
      velocity[i] = (velocity[i] - k * s) * falloff;
      amounts[i] = goal + (d + s) * falloff;
      if (Math.abs(amounts[i] - goal) < 0.00045 && Math.abs(velocity[i]) < 0.004) {
        amounts[i] = goal;
        velocity[i] = 0;
      } else moving = true;
    }
    return moving;
  }

  // Static material-space grid. The same six deformations are evaluated by
  // the house vertex shader in the main, floor and wall reflection passes.
  const cols = 112,
    rows = 28;
  const uv = [],
    indices = [],
    leaves = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const a = j * (cols + 1) + i,
        b = a + cols + 1;
      uv.push(i / cols, j / rows);
      if (i < cols && j < rows) indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  tracks.forEach(([x, y, z, half, gather, folds], i) => {
    for (const side of [-1, 1]) leaves.push(x, y, z, i, half, gather, folds, side);
  });
  let vao;
  function context() {
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    function buffer(type, data) {
      gl.bindBuffer(type, gl.createBuffer());
      gl.bufferData(type, data, gl.STATIC_DRAW);
    }
    buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices));
    buffer(gl.ARRAY_BUFFER, new Float32Array(uv));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    buffer(gl.ARRAY_BUFFER, new Float32Array(leaves));
    for (let i = 14; i <= 15; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 14) * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
  }
  context();
  function draw(loc) {
    gl.uniform1i(loc.cloth, true);
    gl.uniform3fv(loc.railSpeed, velocity);
    gl.bindVertexArray(vao);
    gl.disable(gl.CULL_FACE);
    gl.drawElementsInstanced(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0, leaves.length / 8);
    gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    gl.uniform1i(loc.cloth, false);
  }
  // While held, the leading edge follows the hand instead of a second timer.
  function guide(i, progress) {
    if(motion.matches) return;
    velocity[i]=0;
    amounts[i]=Math.min(1,Math.max(0,progress));
  }
  return { targets, amounts, tracks, guide, set, restore, advance, context, draw };
}

const curtainVertex = `
    layout(location=14) in vec4 rail;
    layout(location=15) in vec4 leaf;
    uniform bool cloth;
    uniform vec3 closed,railSpeed;
    out vec4 clothUV;

    // Only the baked sky field changes. Room boundaries follow the two
    // offset bays and the return at the secondary bedroom's doorway.
    float daylight(vec3 point){
      float east=smoothstep(4.93,5.07,point.x);
      float pastDoor=smoothstep(5.03,5.17,point.y);
      float bath=smoothstep(6.18,6.32,point.y);
      float west=1.-smoothstep(1.78,1.92,point.x);
      float smallEdge=mix(3.64,2.69,bath);
      float living=east*(1.-smoothstep(7.35,8.1,point.y));
      float mainRoom=(1.-east)*(1.-west)*(1.-pastDoor);
      float smallRoom=mix(west,1.-smoothstep(-.07,.07,point.x-smallEdge),pastDoor)
                      *(1.-smoothstep(7.98,8.12,point.y));
      float alongHall=mix(.81,.54,smoothstep(2.,7.65,point.y));
      return 1.-dot(closed,vec3(living*alongHall,mainRoom*.79,smallRoom*.78));
    }

    void drape(vec2 uv, out vec3 point, out vec3 radiance){
      int room=int(rail.w);
      float t=closed[room], u=uv.x, v=uv.y, side=leaf.w;
      float seed=rail.w*2.43+side*1.72;
      // Outer selvages stay anchored; the floating hem trails the carriers
      // in either direction. Both leading edges share a seam when closed.
      float sweep=t*(1.-t)*4.*railSpeed[room]*.36;
      float width=mix(leaf.y*(1.+v*(.19*v-.07)),leaf.x,t);
      width-=sweep*.057*v*v;
      float bend=4.*u*(1.-u);
      float offset=(.012+.023*t)*bend*v*sin(7.2*u+seed+v*2.6);
      offset+=.013*u*v*(1.-t)*sin(6.*v+seed);
      float x=rail.x+side*(leaf.x-u*width-offset);
      float hem=rail.z+(.009*sin(u*13.+seed)+.006*cos(u*leaf.z*6.283+seed))
                         *(1.-smoothstep(.94,1.,u));
      float z=mix(2.734,hem,v);
      float phase=u*leaf.z*6.283185;
      float flutter=sin(12.*u+seed+1.9*v);
      phase+=bend*(.55*sin(16.*u+seed)+v*1.04*flutter+.19*sin(phase+seed));
      float ridge=-cos(phase), slope=sin(phase);
      float fold=ridge+.11*bend*sin(2.*phase+seed+1.7*v);
      float loose=smoothstep(.0,.27,v);
      float depth=mix(.022,.055,loose)*(1.-.15*t);
      // The main bedroom's left cove comes within 44 mm of the track.
      // Stay behind its lip above 2.47 m and clear the mullion below.
      float release=room==1 ? 1.-smoothstep(2.23,2.46,z) : loose;
      if(room==1)depth=mix(.026,depth,release);
      float y=rail.y+depth*fold+(room==1?.032*release:0.);
      y+=bend*release*(.008*sin(9.*u+3.*v+seed)+.005*sweep*sin(6.*v+seed));
      point=vec3(x,y,z);

      // Diffuse transmission through linen and soft self-shadowing between
      // pleats. No face-normal flips or baked black creases on tight folds.
      float valley=max(0.,-ridge);
      float relief=.83+(.26-.052*t)*fold+.115*slope*side-.095*valley*valley;
      relief+=bend*(.053*flutter+.041*sin(phase*2.+seed+v*2.8));
      relief*=.72+.28*smoothstep(.0,.13,v);
      relief*=1.-.13*smoothstep(.79,1.,v);
      float bulb=room==0 ? power[6]*.35+power[1]*.084+power[7]*.065 :
                 room==1 ? power[2]*(.221-.07*side*(1.-u))+power[8]*.18 : power[3]*.34;
      float sky=(.31+.113*sin(v*3.141593))*(.85+.15*t);
      vec3 tint=room==0 ? vec3(1.,.858,.691) : room==1 ? vec3(1.,.823,.64) : vec3(1.,.874,.745);
      radiance=tint*relief*(sky*power[0]*vec3(.96,.979,1.02)+bulb*vec3(1.,.91,.79));
      float lengthM=leaf.x*1.57;
      clothUV=vec4(u*lengthM,v*(2.734-hem),(1.-u)*lengthM,z-hem);
    }`;

const curtainFragment = `
    in vec4 clothUV;
    vec3 linen(vec3 light){
      // Warp and weft stay attached to the cloth, not the room. Filter the
      // weave and doubled hems at distance and in half-size reflections.
      vec2 uv=clothUV.xy;
      vec2 cycles=uv*vec2(228.,314.);
      vec2 visible=1.-smoothstep(vec2(.25),vec2(.65),fwidth(cycles));
      float yarn=dot(visible,sin(6.283185*cycles))*.057;
      float slub=noise(uv*vec2(127.,15.))*.101+noise(uv*vec2(26.,167.))*.065-.083;
      float edge=min(clothUV.x,clothUV.z);
      float seam=min(min(edge-.022,clothUV.w-.066),clothUV.y-.085);
      float aa=max(.001,fwidth(seam));
      float hem=1.-smoothstep(-aa,aa,seam);
      float stitch=1.-smoothstep(.0,.002+aa,abs(seam));
      return light*(1.+yarn+slub-.105*hem-.094*stitch*min(1.,.004/aa));
    }`;
