/* The house is a real orthographic mesh. No frame atlas or network assets.
   The file stores patch dimensions, then delta-coded positions and radiance. */
const orbitReady = (async function () {
  const scene = $('#scene'),
    cv = $('#orbitView'),
    homePanel = $('.home');
  const gl = cv.getContext('webgl2', {
    alpha: true,
    antialias: true,
    depth: true,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  });
  if (!gl || !window.DecompressionStream) return useStill();
  const glDebugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const glRendererName = String(
    glDebugInfo ? gl.getParameter(glDebugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
  );
  const isEmbeddedGpu = /Mali-|PowerVR|VideoCore|Vivante|SwiftShader|llvmpipe/i.test(glRendererName);
  if (isEmbeddedGpu) document.documentElement.classList.add('qiguang-lite-gpu');
  async function unpack(text) {
    const raw = atob(text),
      bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const buffer = await new Response(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer();
    const head = new Uint32Array(buffer, 0, 4),
      [magic, n, groups, num] = head;
    if (
      magic !== 0x51334733 ||
      groups !== 17 ||
      buffer.byteLength !== (4 + groups + num) * 4 + n * 40
    )
      throw Error('损坏的三维数据');
    const limit = new Uint32Array(buffer, 16, groups),
      dims = new Uint16Array(buffer, 16 + groups * 4, num * 2),
      planes = new Uint8Array(buffer, 16 + (groups + num) * 4);
    const vertices = new Uint8Array(n * 40), movable=new Uint8Array(n);
    // Each range describes a complete prop (all six faces). Bake-specific IDs
    // are used only for this revision, and guarded against another mesh.
    const ranges=[
      [2118,2129,1], [2522,2527,2], [2282,2293,3], [2305,2316,3], [2535,2552,4],
      [834,839,5], [1136,1141,5], [1164,1169,5], [1307,1330,5], [1331,1342,6],
      [1853,1858,7], [1901,1906,7]
    ];
    for (let k = 0; k < 40; k++) {
      let b = 0;
      for (let i = 0; i < n; i++) vertices[i * 40 + k] = b += planes[k * n + i];
    }
    let from = 0,
      idx = 0,
      v = 0;
    const indices = new Uint32Array(n * 6),
      draws = [];
    for (let j = 0; j < num; j++) {
      const w = dims[j * 2],
        h = dims[j * 2 + 1];
      for (let y = 0; y < h - 1; y++)
        for (let x = 0; x < w - 1; x++) {
          const a = v + y * w + x;
          indices[idx++] = a;
          indices[idx++] = a + 1;
          indices[idx++] = a + w;
          indices[idx++] = a + w;
          indices[idx++] = a + 1;
          indices[idx++] = a + 1 + w;
        }
      if(num===7431){
        const piece=ranges.find(([a,b])=>j>=a&&j<=b);
        if(piece)movable.fill(piece[2],v,v+w*h);
      }
      v += w * h;
      if (j + 1 === limit[draws.length]) {
        draws.push([from * 4, idx - from]);
        from = idx;
      }
    }
    if (v !== n || draws.length !== groups) throw Error('不完整的网格');
    return { vertices, movable, indices: indices.subarray(0, idx), draws };
  }
  const packed = '__MODEL__';
  const [model] = await Promise.all([unpack(packed), catAtlas.decode()]);
  function setup() {
    const program = gl.createProgram();
    function attach(kind, source) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(
      gl.VERTEX_SHADER,
      `#version 300 es
    precision highp float;
    layout(location=0) in vec3 pos;
    layout(location=1) in vec3 ambient;
    ${Array.from({ length: 10 }, (_, i) => `layout(location=${i + 2}) in vec3 light${i};`).join('\n')}
    layout(location=12) in float tex;
    layout(location=13) in vec4 section;
    uniform vec3 rightV,upV,eyeV,origin;
    uniform vec2 shift; uniform vec4 furniture;
    uniform float power[11],sectionZ[7],heightLimit,mirror;
    uniform vec3 fanTint[2];
    uniform bool indoors,hideFanBase;
    out vec3 c,p; flat out int mat;
    ${curtainVertex}
    vec3 linearize(vec3 v){return pow(v,vec3(1./.425));}
    void main(){
      if(cloth){
        mat=-1;
        drape(pos.xy,p,c);
      }else{
        p=pos*.0002-vec3(1.);mat=int(tex+.5);
        // Move the soft props with the occupant in every pass, including reflections.
        int part=int(rail.x+.5);
        if(part>0){
          float lounge=furniture.x,bed=furniture.y;
          if(part==1)p.xy-=vec2(.23,.19)*lounge;
          if(part==2)p.xy+=vec2(-.215,.1)*lounge;
          if(part==3)p.z=mix(p.z,.556+(p.z-.55)*.085,lounge);
          if(part==4)p.y+=.13*lounge;
          if(part==5)p.z=mix(p.z,.683+(p.z-.63)*.16,bed);
          if(part==6){p.y-=.15*bed;p.z-=.181*bed;}
          if(part==7)p.y-=.334*furniture.z;
        }
      }
      // Only the dedicated cross-section mesh can move to the cut plane.
      // Keep the original trim, frame and wall vertices at their real heights.
      if(mat>=13){
        float z=sectionZ[mat-12];
        vec4 profile=section*.0002-vec4(1.);
        if(z<=p.z || z>=profile.x){gl_Position=vec4(2.,2.,2.,1.);return;}
        float r=profile.y;
        if(r>0.){
          float d=max(0.,r-min(z-p.z,profile.x-z))/r;
          p.xy=mix(profile.zw,p.xy,sqrt(max(0.,1.-d*d)));
        }
        p.z=z;
      }
      if(hideFanBase && p.z>2.30 && (length(p.xy-vec2(6.452,3.176))<.255 || length(p.xy-vec2(1.318,6.52))<.245)){
        gl_Position=vec4(2.,2.,2.,1.);return;
      }
      vec3 q=p;
      if(mirror==-1.)q.z=-q.z;
      if(mirror==-2.)q.y=15.8644-q.y;
      if(mirror==-3.)q.x=15.72374-q.x;
      q-=origin;
      if(indoors){
        float depth=-dot(q,eyeV);
        gl_Position=vec4(dot(q,rightV),dot(q,upV),1.005*depth-.086,depth);
      }else{
        // Every overhead ray points downwards. World Z therefore orders all
        // samples on that ray. Use the near plane for exact, antialiased cuts.
        float depth=2.*(heightLimit-p.z)/(heightLimit+1.)-1.;
        gl_Position=vec4(dot(q,rightV)+shift.x,dot(q,upV)+shift.y,depth,1.);
      }
      if(cloth)return;
      if(mat>=13){c=vec3(0.);return;}
      c=linearize(ambient)*power[0]*daylight(p);
      ${Array.from({ length: 10 }, (_, i) => `c+=linearize(light${i})*power[${i + 1}]${i === 2 ? '*fanTint[0]' : i === 6 ? '*fanTint[1]' : ''};`).join('\n')}
      c*=6.25;
    }`,
    );
    attach(
      gl.FRAGMENT_SHADER,
      `#version 300 es
    precision highp float;
    in vec3 c,p;flat in int mat;uniform vec3 origin,eyeV;
    uniform vec4 activity;uniform float alpha,mirror,power[11],extraPower[7];uniform bool indoors;uniform vec3 atmosphere,tvEdge[4];
    uniform sampler2D reflected,wallReflection;uniform float wallMode;uniform vec2 frameSize;
    out vec4 outColor;
    float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
    float noise(vec2 p){vec2 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(b),hash(b+vec2(1,0)),f.x),mix(hash(b+vec2(0,1)),hash(b+vec2(1,1)),f.x),f.y);}
    ${curtainFragment}
    vec3 city(vec2 uv){
      float sun=power[0];vec3 sky=mix(vec3(.57,.67,.81),vec3(.29,.51,.86),smoothstep(.6,3.,uv.y));
      for(int k=0;k<3;k++){
        float i=float(k);vec2 q=vec2(uv.x*(1.61-i*.237)+i*5.21,uv.y);
        float id=floor(q.x),h=hash(vec2(id,i+.78)),roof=1.74+1.92*h-i*.46;
        float u=fract(q.x);
        if(u>.176&&u<.913&&q.y<roof){
          vec2 pane=fract(q*vec2(12.,15.));
          float glass=step(.19,pane.x)*step(.274,pane.y);
          float shade=hash(floor(q*vec2(12.,15.)));
          float side=step(.705,u);
          float slat=step(.76,fract(u*4.));
          float light=step(.871,hash(floor(q*vec2(12.,15.))+i*18.));
          float col=.53-.089*i-(.142+.08*shade)*glass-.096*side-.121*slat+.064*step(.922,pane.y);
          sky=vec3(.68,.811,1.1)*col*(.92+.055*cos(q.x*137.));
          sky+=light*glass*vec3(1.,.62,.18)*max(.0,.75-sun);
        }
      }
      // Only outdoor windows use this colour and precipitation pass; it also
      // participates in the floor reflections and is occluded by the drapes.
      sky=mix(sky,vec3(dot(sky,vec3(.26,.59,.15)))*vec3(.93,.97,1.05),atmosphere.x*.82);
      vec3 exterior=sky*sun*.962+vec3(.006,.01,.023);
      if(abs(atmosphere.y)>.01){
        bool snow=atmosphere.y<0.;
        vec2 q=uv*vec2(snow?14.:30.,snow?14.:4.);
        q.x+=snow?.32*sin(atmosphere.z*1.4+uv.y*3.):uv.y*3.;
        q.y+=atmosphere.z*(snow?2.:6.)+13.*hash(vec2(floor(q.x),2.));
        float seed=hash(floor(q));
        vec2 d=fract(q)-vec2(.25+.5*seed,.5);
        float drop=1.-smoothstep(.02,.095,length(d*vec2(1.,snow?1.:.31)));
        exterior+=vec3(.65,.8,1.)*drop*step(.68,seed)*abs(atmosphere.y)*(snow?.57:.22)*(.38+.62*sun);
      }
      return exterior;
    }
    void main(){
      if(mat>=13){
        // A continuous section finish, independent of which adjoining solid wins
        // the depth test. Never reuse the occluded top surfaces' baked shadows.
        float sky=power[0]*(1.-.26*smoothstep(1.,9.,p.y));
        float lights=dot(vec4(power[1],power[2],power[3],power[5]),vec4(.30,.27,.22,.21));
        vec3 rgb=vec3(.31,.307,.33)+sky*vec3(.43,.412,.374)+lights*vec3(.14,.124,.10);
        outColor=vec4(rgb,1.);return;
      }
      if(mirror==-1.&&p.z<.01)discard;
      if(mirror==-2.&&(p.y>7.927||mat==12))discard;
      if(mirror==-3.&&(p.x>7.857||mat==8))discard;
      vec3 N=normalize(cross(dFdx(p),dFdy(p)));vec3 V=indoors?normalize(origin-p):eyeV;
      vec2 uv=abs(N.z)>.62?p.xy:(abs(N.x)>.62?p.yz:p.xz);
      vec3 col=c;float gloss=0.;
      if(mat==-1)col=linen(c);
      if(indoors && p.z>2.796 && abs(N.z)>.94 && p.x>5.&&p.y>1.7&&p.y<8.10){
       float rim=min(min(p.x-5.,8.1-p.x),min(p.y-1.7,8.1-p.y));
       col=col*.365+vec3(1.,.91,.755)*power[1]*3.64*exp(-abs(rim-.4)*6.4);
      }
      // Dynamic real-time illumination for added circuits (room-masked to prevent light bleed through walls).
      if(extraPower[0]>.001 && p.x>1.84&&p.x<5.01&&p.y>1.09&&p.y<5.11){
        float s0=0.;
        vec2 m0=vec2(2.35,2.55),m1=vec2(2.35,3.70),m2=vec2(4.15,2.55),m3=vec2(4.15,3.70);
        float dz=max(.15,2.74-p.z);
        s0+=exp(-dot(p.xy-m0,p.xy-m0)*1.35)/(1.+.35*dz*dz);
        s0+=exp(-dot(p.xy-m1,p.xy-m1)*1.35)/(1.+.35*dz*dz);
        s0+=exp(-dot(p.xy-m2,p.xy-m2)*1.35)/(1.+.35*dz*dz);
        s0+=exp(-dot(p.xy-m3,p.xy-m3)*1.35)/(1.+.35*dz*dz);
        col+=vec3(1.,.86,.64)*extraPower[0]*s0*(.34+.26*max(0.,N.z));
      }
      if(extraPower[1]>.001 && p.x<3.66&&p.y>4.34&&p.y<8.11){
        float dz=max(.15,2.74-p.z);
        float d2=dot(p.xy-vec2(3.16,5.66),p.xy-vec2(3.16,5.66));
        col+=vec3(1.,.88,.68)*extraPower[1]*exp(-d2*1.4)/(1.+.32*dz*dz)*(.46+.30*max(0.,N.z));
      }
      if(extraPower[2]>.001 && p.x<2.70&&p.y>5.80&&p.y<8.11){
        vec3 near=vec3(2.04,clamp(p.y,6.38,7.88),2.45);
        float d2=dot(p-near,p-near);
        col+=vec3(1.,.87,.64)*extraPower[2]*exp(-d2*1.65)*.58;
      }
      if(extraPower[3]>.001 && p.x>6.46&&p.y>8.02){
        vec3 near=vec3(7.66,clamp(p.y,8.24,10.16),1.495);
        float d2=dot(p-near,p-near);
        col+=vec3(1.,.85,.58)*extraPower[3]*exp(-d2*2.2)*.72;
      }
      if(extraPower[4]>.001 && p.x>4.98&&p.y>4.70&&p.y<8.12){
        float dz=max(.15,2.74-p.z);
        float d2=dot(p.xy-vec2(5.92,7.22),p.xy-vec2(5.92,7.22));
        col+=vec3(1.,.87,.64)*extraPower[4]*exp(-d2*1.15)/(1.+.30*dz*dz)*(.50+.34*max(0.,N.z));
      }
      if(extraPower[5]>.001 && p.x>3.52&&p.x<5.14&&p.y>4.92&&p.y<6.38){
        float dz=max(.15,2.74-p.z);
        float d2=dot(p.xy-vec2(4.32,5.675),p.xy-vec2(4.32,5.675));
        col+=vec3(1.,.90,.72)*extraPower[5]*exp(-d2*1.35)/(1.+.28*dz*dz)*(.56+.32*max(0.,N.z));
      }
      if(extraPower[6]>.001 && p.x>5.40&&p.y>1.72&&p.y<5.12){
        vec2 rel=p.yz-vec2(3.47,1.345);
        vec2 q=abs(rel)-vec2(.98,.61);
        float edgeD=length(max(q,0.));
        float wy=clamp(rel.x/1.05*.5+.5,0.,1.);
        float wz=clamp(rel.y/.68*.5+.5,0.,1.);
        vec3 ambCol=mix(mix(tvEdge[2],tvEdge[3],wy),mix(tvEdge[1],tvEdge[0],wz),.5);
        float wallHalo=exp(-edgeD*2.8)*smoothstep(7.52,7.96,p.x)*step(7.72,p.x);
        float roomBounce=exp(-dot(p-vec3(7.62,3.47,1.25),p-vec3(7.62,3.47,1.25))*.42)*.24;
        col+=ambCol*extraPower[6]*(wallHalo*1.55+roomBounce);
      }
      if(mat==1){float w=uv.y*98.+noise(uv*vec2(2.,41.))*2.+.85*sin(8.*uv.x);col*=.948+.048*sin(w)+.045*noise(uv*vec2(4.,120.));}
      if(mat==2||mat>=7){col*=.976+.048*hash(floor(uv*350.));}
      if(mat==3)col=city(indoors?vec2(.96,1.748)+2.097*(p.xz-origin.xz)/max(.28,abs(p.y-origin.y))+.076*p.xz:p.xz);
      if(mat==5){float n=noise(uv*4.)*.55+noise(uv*11.)*.26+noise(uv*33.)*.12+noise(uv*81.)*.07;
       float vein=noise(uv*vec2(3.,2.2)+n*1.1+noise(uv*13.)*.068);
       col*=.826+.21*n+.094*exp(-abs(vein-.44)*109.)+.064*noise(uv*135.)+.051*exp(-abs(n-.474)*87.);gloss=.19;}
      if(mat==4||mat==6){gloss=mat==4?.11:.43;}
      if(mat==7){vec2 b=uv*21.;vec2 v=mod(floor(b),2.);col*=mix(.16,1.,step(1.,v.x+v.y+.38*sin(b.x*4.+b.y*4.)));}
      if(mat==8){col+=vec3(.021,.028,.045)*power[0]*(.53+.46*sin(uv.x*7.+uv.y));gloss=.31;}
      if(mat==9)col*=.922+.078*smoothstep(.28,.32,fract(uv.x*65.+.3*sin(uv.y*11.)));
      if(mat==10){vec2 q=uv*13.;float r=length(fract(q)-.5+.14*sin(q*2.));col*=mix(.23,1.,smoothstep(.04,.072,abs(r-.302)));}
      if(mat==11)col*=.074+.925*smoothstep(-.1,.12,sin(uv.x*103.+sin(uv.y*33.)*2.7));
      if(gloss>0.)col+=gloss*(.05+.086*power[0])*pow(max(.0,1.-abs(dot(N,V))),3.);
      vec3 x=col*1.31;vec3 rgb=sqrt(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.));
      if(indoors && mirror>0. && mat==5 && p.z<.008 && abs(N.z)>.9){vec2 uv2=gl_FragCoord.xy/frameSize;
        vec3 ref=textureLod(reflected,uv2,.99).rgb;float f=.153+.378*pow(1.-abs(V.z),2.);rgb=mix(rgb,ref,f);}
      if(indoors && mirror>0. && ((wallMode==-2.&&mat==12)||(wallMode==-3.&&mat==8))){
        vec3 img=textureLod(wallReflection,gl_FragCoord.xy/frameSize,mat==8?1.6:.1).rgb;
        if(mat==12)rgb=mix(rgb,img*vec3(.96,.985,1.),.958);else rgb=mix(rgb,img,.146+.11*pow(1.-abs(V.x),3.));
      }
      // Screens and the drum are attached to the existing furniture surfaces.
      float tvOn=max(activity.x,extraPower[6]);
      if(tvOn>.0 && mat==8 && p.x>7.85 && p.y>2.48 && p.y<4.46){
        vec2 a=(p.yz-vec2(3.47,1.345))/vec2(.975,.603);float t=activity.w;
        float ux=clamp(a.x*.5+.5,0.,1.), uy=clamp(a.y*.5+.5,0.,1.);
        vec3 baseGrad=mix(mix(tvEdge[2],tvEdge[3],ux),mix(tvEdge[1],tvEdge[0],uy),.55);
        vec3 scene=mix(tvEdge[1],tvEdge[0],smoothstep(-.45,.85,a.y));
        scene=mix(scene,baseGrad,.42);
        vec2 orbPos=vec2(.32*cos(t*.28),.26+.14*sin(t*.37));
        scene=mix(scene,mix(tvEdge[3],vec3(1.,.96,.85),.55),1.-smoothstep(.16,.38,length((a-orbPos)*vec2(1.55,1.))));
        for(int i=0;i<3;i++){ float k=float(i);float y=sin(3.8*a.x+t*.45+k*3.2)*.11+sin(7.5*a.x-t*.32+k*5.)*.05-.14-k*.23;
          vec3 waveCol=mix(tvEdge[2],tvEdge[1],k*.45)*.55;
          scene=mix(scene,waveCol,1.-smoothstep(y,y+.025,a.y)); }
        if(a.y<-.58)scene=mix(scene,mix(tvEdge[1],tvEdge[3],.6),.48*exp(-abs(a.x-orbPos.x+sin(55.*a.y+t*1.6)*.04)*5.5));
        rgb=mix(rgb,scene,clamp(tvOn,0.,1.)*.94);
      }
      if(activity.y>0.&&p.x>5.321&&p.x<5.375&&abs(p.y-.903)<.316&&abs(p.z-1.242)<.179 && abs(N.x)>.8){
        vec2 a=(p.yz-vec2(.903,1.242))/vec2(.318,.179);float line=floor((a.y+.85)*7.);
        vec3 c=a.x<-.55?vec3(.18,.22,.34):vec3(.105,.146,.245);
        if(a.y>.85)c=vec3(.36,.4,.62);
        else if(a.x>-.41&&a.x<-.37+1.12*hash(vec2(line,floor(activity.w*.35)))&&fract(a.y*7.)<.33)c=mix(vec3(.55,.86,.9),vec3(.98,.68,.5),hash(vec2(line,1.)));
        rgb=mix(rgb,c,activity.y);
      }
      if(activity.z>0.&&p.x>7.345&&p.x<7.41&&length(p.yz-vec2(.877,.447))<.168){
        vec2 a=p.yz-vec2(.877,.447);float f=cos(4.*atan(a.y,a.x)+activity.w*4.+length(a)*19.);
        rgb=mix(rgb,vec3(.21,.31,.435)+.135*f,activity.z*.74);
      }
      outColor=vec4(rgb*alpha,alpha);
    }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const loc = Object.fromEntries(
      [
        'rightV',
        'upV',
        'eyeV',
        'power',
        'extraPower',
        'fanTint',
        'tvEdge',
        'atmosphere',
        'activity',
        'furniture',
        'alpha',
        'shift',
        'heightLimit',
        'closed',
        'railSpeed',
        'cloth',
        'sectionZ',
        'mirror',
        'indoors',
        'hideFanBase',
        'origin',
        'frameSize',
        'reflected',
        'wallReflection',
        'wallMode',
      ].map((k) => [k, gl.getUniformLocation(program, k)]),
    );
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.STATIC_DRAW);
    for (let i = 0; i < 12; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(
        i,
        3,
        i ? gl.UNSIGNED_BYTE : gl.UNSIGNED_SHORT,
        !!i,
        40,
        i ? 3 + i * 3 : 0,
      );
    }
    gl.enableVertexAttribArray(12);
    gl.vertexAttribPointer(12, 1, gl.UNSIGNED_BYTE, false, 40, 39);
    // Section vertices store profile data in the otherwise unused radiance bytes.
    gl.enableVertexAttribArray(13);
    gl.vertexAttribPointer(13, 4, gl.UNSIGNED_SHORT, false, 40, 6);
    // Attribute 14 belongs to the curtain rail on the cloth VAO only.
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,model.movable,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(14);
    gl.vertexAttribPointer(14,1,gl.UNSIGNED_BYTE,false,1,0);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.frontFace(gl.CW);
    gl.clearColor(0, 0, 0, 0);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(loc.wallReflection, 1);
    gl.uniform1i(loc.reflected, 0);
    return { ...loc, program };
  }
  let loc = setup();
  const sin = Math.sin,
    cos = Math.cos,
    pi = Math.PI,
    clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
    mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t),
    smooth = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1));
  const wrap = (a) => Math.atan2(sin(a), cos(a));
  const home = { a: -0.722, e: 0.873, z: 1, x: 0, y: 0 };
  let lo = 0.33,
    hi = 1.48,
    minZ = 0.8,
    maxZ = 3.35;
  let cam = { ...home },
    goal = { ...home },
    w,
    h,
    dpr,
    pxPerUnit;
  let raf = 0,
    last = 0,
    spin = false,
    speed = 0,
    va = 0,
    ve = 0,
    flight = null;
  let lamp = values.slice(),
    lampCct = { 2: 4000, 6: 4000 },
    lampFan = { 2: 0, 6: 0 },
    lost = false;
  const pins = $$('#pins button'),
    glows = $$('#glows i'),
    notes = $('#notes'),
    notes2 = $('#notes2'),
    air = $('#air'),
    airGuest = $('#airGuest'),
    nav = $('#navReadout'),
    needle = $('.compass b'),
    angle = $('#angle'),
    zoom = $('#scale'),
    button = $('#orbit');
  const pointers = new Map();
  let gesture = null,
    blocked = false,
    lastTap = null,
    quietTimer,
    hasMoved = false;
  const wake = () => {
    if (!raf && !lost) raf = requestAnimationFrame(tick);
  };
  const drapes = createCurtains(gl, wake);
  const sharedCatClearance = catClearance(model);
  const places = createHumanNav(model);
  const stationOccupancy = new Map();
  const perchOccupancy = new Map();
  let residentPool = [];
  let petPool = [];
  let selectedResidentId = null;
  let selectedPetId = null;

  const primaryResident = () => residentPool.find((r) => r.profile.primary) || residentPool[0] || null;
  const activeResident = () => residentPool.find((r) => r.id === selectedResidentId) || primaryResident();
  const focusedPetEntry = () => petPool.find((p) => p.pet.focus) || null;
  const activePetEntry = () => focusedPetEntry() || petPool.find((p) => p.id === selectedPetId) || petPool[0] || null;

  const kittyHub = {
    get focus() {
      return !!focusedPetEntry();
    },
    get moving() {
      return petPool.some((p) => p.pet.moving);
    },
    get busy() {
      return !!petPool[0]?.pet.busy;
    },
    get ready() {
      return !!petPool[0]?.pet.ready;
    },
    get position() {
      return petPool[0]?.pet.position || null;
    },
    positions() {
      return petPool
        .filter((p) => !p.pet.busy)
        .map((p) => {
          const pos = p.pet.position;
          return pos ? { ...pos, name: p.profile.name } : null;
        })
        .filter(Boolean);
    },
    get info() {
      const p = activePetEntry();
      return p ? p.pet.info : null;
    },
    lens(w2, h2) {
      const f = focusedPetEntry();
      return f ? f.pet.lens(w2, h2) : null;
    },
    leave() {
      for (const p of petPool) p.pet.leave();
    },
    visit(id) {
      const target = (id && petPool.find((p) => p.id === id)) || activePetEntry();
      if (!target) return;
      for (const p of petPool) if (p !== target && p.pet.focus) p.pet.leave();
      selectedPetId = target.id;
      target.pet.visit();
      syncHudCards();
    },
    drag(dx, dy, scale) {
      focusedPetEntry()?.pet.drag(dx, dy, scale);
    },
    hitEntry(x, y, pad = 0) {
      return petPool.find((p) => p.pet.hit(x, y, pad)) || null;
    },
    summon(...args) {
      const p = petPool[0]?.pet;
      return p ? p.summon(...args) : false;
    },
    cooperate(...args) {
      const p = petPool[0]?.pet;
      return p ? p.cooperate(...args) : false;
    },
    release() {
      for (const p of petPool) p.pet.release();
    },
    avoid(x, y, next) {
      for (const p of petPool) if (!p.pet.busy) p.pet.avoid(x, y, next);
    },
    restore() {
      for (const p of petPool) p.pet.restore();
    },
    context() {
      for (const p of petPool) p.pet.context();
    },
  };
  const taskKitty = new Proxy(kittyHub, {
    get(target, key) {
      if (target.focus) {
        if (key === 'leave' || key === 'release') return () => {};
        if (key === 'summon') return () => true;
        if (key === 'cooperate') return () => true;
        if (key === 'busy' || key === 'ready') return true;
      }
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const residentSpawns = ['home', 'eat', 'sleep', 'computer', 'drink'];
  const petSpawns = [
    { x: 6.86, y: 3.5, angle: Math.PI / 2 },
    { x: 6.78, y: 5.75, angle: -Math.PI / 2 },
    { x: 4.3, y: 4.5, angle: 0 },
    { x: 2.38, y: 5.72, angle: 0 },
  ];
  function pickResidentSpawn(existing) {
    const free = residentSpawns.filter((k) => !stationOccupancy.has(k));
    const pool = free.length ? free : residentSpawns;
    if (!existing.length) return pool[0];
    let best = pool[0],
      bestDist = -1;
    for (const k of pool) {
      const st = places.stations[k] || places.stations.home;
      const d = Math.min(...existing.map((r) => Math.hypot(r.life.s.x - st.x, r.life.s.y - st.y)));
      if (d > bestDist) {
        bestDist = d;
        best = k;
      }
    }
    return best;
  }
  function pickPetSpawn(existing) {
    if (!existing.length) return null;
    let best = petSpawns[0],
      bestDist = -1;
    for (const pt of petSpawns) {
      const d = Math.min(...existing.map((p) => Math.hypot(p.pet.position.x - pt.x, p.pet.position.y - pt.y)));
      if (d > bestDist) {
        bestDist = d;
        best = pt;
      }
    }
    return best;
  }

  const sharedPetMark = $('#catMark');
  if (sharedPetMark && !sharedPetMark.innerHTML) {
    sharedPetMark.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.4 15.5c-2 3 .25 5.3 3 4.6 2.8-.8 4.2-.8 7.2 0 3 .75 5-1.72 3-4.6l-3.4-4.2c-1.7-2-4.7-2-6.4 0z"/><ellipse cx="4" cy="9" rx="1.8" ry="2.4"/><ellipse cx="9.3" cy="5.3" rx="1.8" ry="2.5"/><ellipse cx="15.1" cy="5.3" rx="1.8" ry="2.5"/><ellipse cx="20.2" cy="9.2" rx="1.8" ry="2.4"/></svg>';
  }
  let sharedPetDream = $('#dream');
  if (!sharedPetDream && $('#catUI')) {
    sharedPetDream = document.createElement('span');
    sharedPetDream.id = 'dream';
    sharedPetDream.hidden = true;
    sharedPetDream.setAttribute('aria-hidden', 'true');
    sharedPetDream.innerHTML = '<i>z</i><i>z</i><i>Z</i>';
    $('#catUI').appendChild(sharedPetDream);
  }
  const petOverlay = { mark: sharedPetMark, dream: sharedPetDream };

  const tracking = createResidentView(scene, model, null, kittyHub, residentUI, wake);
  let human = createHumanRenderer(gl),
    props = createResidentProps(gl, places.stations),
    smartFixtures = typeof createSmartFixtures === 'function' ? createSmartFixtures(gl) : null,
    festivalDecor = typeof createFestivalDecor === 'function' ? createFestivalDecor(gl) : null;

  const hudEsc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function renderPetAvatarHtml(profile) {
    if (profile.species === 'cat' && profile.coat === 'bluewhite' && typeof CAT_PHOTO !== 'undefined') {
      return `<img alt="" src="${CAT_PHOTO}">`;
    }
    const coats = profile.species === 'dog' ? DOG_COATS : CAT_COATS;
    const swatch = coats?.[profile.coat]?.swatch || '#d98f45';
    const svg =
      profile.species === 'dog'
        ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 4l3 4h8l3-4 1.5 5.5c.8 1.5 1.5 3.3 1.5 5 0 4-3.8 6.5-10 6.5S2 18.5 2 14.5c0-1.7.7-3.5 1.5-5L5 4zm4.5 9a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm5 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm-2.5 2.5c-1.1 0-2 .6-2 1.3 0 .8.9 1.5 2 1.5s2-.7 2-1.5c0-.7-.9-1.3-2-1.3z"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 3l3.5 4.5h7L19 3l1 7c1 1.4 1.5 3 1.5 4.8C21.5 18.6 17.5 21 12 21S2.5 18.6 2.5 14.8c0-1.8.5-3.4 1.5-4.8L5 3zm4.2 10a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm5.6 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z"/></svg>';
    return `<span class="catAvatarBadge" aria-hidden="true" style="background:${swatch}">${svg}</span>`;
  }

  function renderResidentAvatarHtml(profile) {
    const outfitSwatch =
      typeof RESIDENT_OUTFITS !== 'undefined' ? RESIDENT_OUTFITS[profile.outfit]?.swatch || '#f5e6c8' : '#f5e6c8';
    const isClassicDefault =
      profile.id === 'res-default' &&
      profile.outfit === 'cream' &&
      profile.hair === 'black' &&
      profile.hairStyle === 'parted' &&
      profile.gender === 'male' &&
      typeof RESIDENT_PHOTO !== 'undefined';
    if (isClassicDefault) {
      return `<img class="residentPortrait" width="34" height="34" alt="" src="${RESIDENT_PHOTO}" style="border-color:${outfitSwatch}">`;
    }
    const hairSwatch =
      typeof RESIDENT_HAIRS !== 'undefined' ? RESIDENT_HAIRS[profile.hair]?.swatch || '#1e1c22' : '#1e1c22';
    const skinSwatch =
      typeof RESIDENT_SKINS !== 'undefined' ? RESIDENT_SKINS[profile.skin]?.swatch || '#edc0a3' : '#edc0a3';
    const isLong = profile.hairStyle === 'long' || profile.hairStyle === 'bob';
    const hasBun = profile.hairStyle === 'bun';
    const hasTail = profile.hairStyle === 'ponytail';
    return `<span class="residentPortrait residentSvgAvatar" aria-hidden="true" style="border-color:${outfitSwatch};background:linear-gradient(155deg,${outfitSwatch}44,#242038)">
      <svg viewBox="0 0 36 36">
        ${isLong ? `<path d="M9 17c0-7 4-11 9-11s9 4 9 11v12H9z" fill="${hairSwatch}"/>` : ''}
        ${hasBun ? `<circle cx="18" cy="6.2" r="4.2" fill="${hairSwatch}"/>` : ''}
        ${hasTail ? `<path d="M25 12c3.5 1 5 5.5 3.5 11.5-2-1.5-3.5-4-4-7.5z" fill="${hairSwatch}"/>` : ''}
        <path d="M7 36c1-6.5 5-9.5 11-9.5s10 3 11 9.5z" fill="${outfitSwatch}"/>
        <circle cx="18" cy="17.5" r="7.5" fill="${skinSwatch}"/>
        <path d="M10.2 16.2c.4-5.4 3.6-8.4 7.8-8.4s7.4 3 7.8 8.4c-1.8-2.6-4.5-3.4-7.8-3.2-3.3-.2-6 .6-7.8 3.2z" fill="${hairSwatch}"/>
        ${profile.glasses ? '<g fill="none" stroke="#3c3348" stroke-width="1.2"><circle cx="14.7" cy="18" r="2.2"/><circle cx="21.3" cy="18" r="2.2"/><path d="M16.9 18h2.2"/></g>' : ''}
      </svg>
    </span>`;
  }

  function syncHudCards() {
    const petListEl = $('#petHudList');
    const resListEl = $('#residentHudList');
    const rosterHud = $('#rosterHud');
    const catUi = $('#catUI');
    if (catUi) catUi.hidden = !petPool.length;
    if (!petPool.length) {
      if (sharedPetMark) sharedPetMark.hidden = true;
      if (sharedPetDream) sharedPetDream.hidden = true;
    }
    if (petListEl) {
      petListEl.innerHTML = petPool
        .map((p, idx) => {
          const speciesText = p.profile.species === 'dog' ? '犬' : '猫';
          const focused = !!p.pet.focus;
          return `<button type="button" ${idx === 0 ? 'id="catFind"' : ''} class="petPill" data-pet-id="${hudEsc(p.id)}" aria-expanded="${focused}" aria-label="找${hudEsc(p.profile.name)}，和它玩" title="找${hudEsc(p.profile.name)}">${renderPetAvatarHtml(p.profile)}<span><span class="catHead"><b ${idx === 0 ? 'id="catName"' : ''}>${hudEsc(p.profile.name)}</b><em class="catSpeciesBadge" ${idx === 0 ? 'id="catSpeciesBadge"' : ''}>${speciesText}</em></span><small class="petStatus" ${idx === 0 ? 'id="catStatus"' : ''}>${hudEsc(p.pet.statusText || '客厅')}</small></span></button>`;
        })
        .join('');
      petListEl.querySelectorAll('.petPill').forEach((btn) => {
        const entry = petPool.find((p) => p.id === btn.dataset.petId);
        if (!entry) return;
        entry.hudBtn = btn;
        entry.hudStatus = btn.querySelector('.petStatus');
        btn.onclick = () => {
          if (entry.pet.focus) entry.pet.leave();
          else kittyHub.visit(entry.id);
        };
      });
    }
    if (resListEl) {
      const tracked = tracking.active;
      const curAct = activeResident();
      resListEl.innerHTML = residentPool
        .map((r, idx) => {
          const isTracked = tracked && curAct?.id === r.id;
          const locateText = isTracked ? '返回' : r.profile.name === '我' ? '找我' : '跟拍';
          const s = r.life.s;
          return `<button type="button" ${idx === 0 ? 'id="residentFind"' : ''} class="residentPill" data-res-id="${hudEsc(r.id)}" aria-pressed="${isTracked}" title="${isTracked ? '退出跟拍' : `找${hudEsc(r.profile.name)}`}" aria-label="${isTracked ? '退出跟拍' : `找${hudEsc(r.profile.name)}`}">${renderResidentAvatarHtml(r.profile)}<span class="residentInfo"><span><b ${idx === 0 ? 'id="residentName"' : ''}>${hudEsc(r.profile.name)}</b><small class="resRoom" ${idx === 0 ? 'id="residentRoom"' : ''}>${hudEsc(s.room || '')}</small><em class="resQueue" ${idx === 0 ? 'id="residentQueue"' : ''} hidden></em></span><small class="resStatus" ${idx === 0 ? 'id="residentStatus"' : ''} aria-live="polite">${hudEsc(s.status || '')}</small></span><span class="residentLocate">${icon('LocateFixed')}<span>${locateText}</span></span></button>`;
        })
        .join('');
      resListEl.querySelectorAll('.residentPill').forEach((btn) => {
        const entry = residentPool.find((r) => r.id === btn.dataset.resId);
        if (!entry) return;
        entry.hudBtn = btn;
        entry.hudRoom = btn.querySelector('.resRoom');
        entry.hudStatus = btn.querySelector('.resStatus');
        entry.hudQueue = btn.querySelector('.resQueue');
        entry.hudLocate = btn.querySelector('.residentLocate span');
        btn.onclick = () => {
          if (tracking.active && activeResident()?.id === entry.id) {
            tracking.dismiss();
          } else {
            selectedResidentId = entry.id;
            tracking.focusOn(entry.life);
          }
          syncHudLiveState();
        };
      });
    }
    if (rosterHud) rosterHud.hidden = !petPool.length && !residentPool.length;
    const res = activeResident();
    const pet = activePetEntry();
    residentUI.setRosterHud?.({
      residentCount: residentPool.length,
      petCount: petPool.length,
      activeResidentName: res?.profile.name || '',
      activePetName: pet?.profile.name || '',
    });
    syncHudLiveState();
  }

  function syncHudLiveState() {
    for (const p of petPool) {
      const txt = p.pet.statusText || '';
      if (p.hudStatus && p.hudStatus.textContent !== txt) p.hudStatus.textContent = txt;
      if (p.hudBtn) {
        const exp = String(!!p.pet.focus);
        if (p.hudBtn.getAttribute('aria-expanded') !== exp) p.hudBtn.setAttribute('aria-expanded', exp);
      }
    }
    const curAct = activeResident();
    const isTracking = tracking.active || scene.classList.contains('withResident');
    for (const r of residentPool) {
      const s = r.life.s;
      const count = r.profile.primary && typeof residentQueue !== 'undefined' ? residentQueue.jobs.length : 0;
      const busy = r.life.busy || !!count;
      const on = isTracking && curAct?.id === r.id;
      if (r.hudRoom && r.hudRoom.textContent !== s.room) r.hudRoom.textContent = s.room;
      if (r.hudStatus && r.hudStatus.textContent !== s.status) r.hudStatus.textContent = s.status;
      if (r.hudQueue) {
        const qText = count ? `队列 ${count}` : '';
        if (r.hudQueue.hidden !== !count) r.hudQueue.hidden = !count;
        if (r.hudQueue.textContent !== qText) r.hudQueue.textContent = qText;
      }
      if (r.hudBtn) {
        r.hudBtn.classList.toggle('residentBusy', busy);
        const pressed = String(on);
        if (r.hudBtn.getAttribute('aria-pressed') !== pressed) {
          r.hudBtn.setAttribute('aria-pressed', pressed);
          const lbl = on ? '退出跟拍' : `找${r.profile.name}`;
          r.hudBtn.title = lbl;
          r.hudBtn.setAttribute('aria-label', lbl);
        }
      }
      if (r.hudLocate) {
        const locTxt = on ? '返回' : r.profile.name === '我' ? '找我' : '跟拍';
        if (r.hudLocate.textContent !== locTxt) r.hudLocate.textContent = locTxt;
      }
    }
  }

  function syncRoster(data) {
    const nextResidents = Array.isArray(data?.residents) ? data.residents : [];
    const nextPets = Array.isArray(data?.pets) ? data.pets : [];

    // Reconcile pets
    const existingPets = new Map(petPool.map((p) => [p.id, p]));
    const nextPetIds = new Set(nextPets.map((p) => p.id));
    for (const [id, entry] of existingPets) {
      if (!nextPetIds.has(id)) entry.pet.dispose();
    }
    const nextPetList = [];
    for (let idx = 0; idx < nextPets.length; idx++) {
      const profile = nextPets[idx];
      const found = existingPets.get(profile.id);
      if (found) {
        found.profile = { ...profile };
        found.pet.setProfile(profile);
        nextPetList.push(found);
        continue;
      }
      const pet = createCancan(gl, model, wake, interrupt, {
        id: profile.id,
        name: profile.name,
        species: profile.species,
        coat: profile.coat,
        size: profile.size,
        clearance: sharedCatClearance,
        perchOccupancy,
        spawn: idx === 0 && !existingPets.size && !nextPetList.length ? null : pickPetSpawn(nextPetList),
        uiBound: false,
      });
      nextPetList.push({ id: profile.id, profile: { ...profile }, pet });
    }
    petPool = nextPetList;
    if (!petPool.length) {
      for (const r of residentPool) {
        if (r.life.phase === 'call' || r.life.s.action === 'play') r.life.cancel();
      }
    }
    if (!petPool.some((p) => p.id === selectedPetId)) selectedPetId = petPool[0]?.id || null;

    // Reconcile residents
    const existingRes = new Map(residentPool.map((r) => [r.id, r]));
    const nextResIds = new Set(nextResidents.map((r) => r.id));
    for (const [id, entry] of existingRes) {
      if (!nextResIds.has(id)) {
        if (selectedResidentId === id) tracking.dismiss();
        entry.life.dispose();
      }
    }
    const nextResList = [];
    for (let idx = 0; idx < nextResidents.length; idx++) {
      const profile = nextResidents[idx];
      const found = existingRes.get(profile.id);
      const appearance = typeof residentAppearance === 'function' ? residentAppearance(profile) : null;
      if (found) {
        found.profile = { ...profile };
        found.appearance = appearance;
        found.life.setProfile({ name: profile.name, primary: !!profile.primary, bedroom: profile.bedroom });
        nextResList.push(found);
        continue;
      }
      const lifeInst = createResidentLife(
        places,
        taskKitty,
        drapes,
        residentUI,
        () => residentQueue,
        Math.random,
        {
          id: profile.id,
          name: profile.name,
          primary: !!profile.primary,
          bedroom: profile.bedroom || (idx === 0 ? 'master' : 'guest'),
          occupancy: stationOccupancy,
          spawnKey: pickResidentSpawn(nextResList),
          getPetName: () => petPool[0]?.profile.name || '灿灿',
          hasPet: () => petPool.length > 0,
          reportUI: false,
        },
      );
      nextResList.push({ id: profile.id, profile: { ...profile }, life: lifeInst, appearance, snap: null });
    }
    residentPool = nextResList;
    if (!residentPool.some((r) => r.id === selectedResidentId)) {
      selectedResidentId = primaryResident()?.id || null;
    }
    tracking.setTarget(activeResident()?.life || null);
    syncHudCards();
    if (typeof renderRoom === 'function') renderRoom();
    wake();
  }

  const initRoster = typeof rosterStore !== 'undefined' ? rosterStore.state : {
    residents: [{ id: 'res-default', name: '我', outfit: 'cream', hair: 'black', glasses: true, scale: 'normal', primary: true }],
    pets: [{ id: 'pet-cancan', name: '灿灿', species: 'cat', coat: 'bluewhite', size: 'normal' }],
  };
  syncRoster(initRoster);
  if (typeof rosterStore !== 'undefined') rosterStore.subscribe(syncRoster);
  gl.bindVertexArray(null);
  gl.useProgram(loc.program);
  let catLast = 0,
    catTimer = 0;
  const viewMotion = () => {
    hasMoved = true;
    nav.classList.add('moving');
    nav.classList.remove('quiet');
    clearTimeout(quietTimer);
    if (!spin)
      quietTimer = setTimeout(() => {
        if (!pointers.size && !spin) nav.classList.add('quiet');
      }, 1450);
  };
  function resize() {
    const box = getComputedStyle(scene);
    w = parseFloat(box.width);
    h = parseFloat(box.height);
    if (!w || !h) return;
    dpr = isEmbeddedGpu
      ? Math.min(1, devicePixelRatio, 1440 / w, 900 / h)
      : Math.min(2.25, Math.max(1.55, devicePixelRatio), 2480 / w, 1960 / h);
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (cv.width !== width || cv.height !== height) {
      cv.width = width;
      cv.height = height;
    }
    gl.viewport(0, 0, width, height);
    wake();
  }
  // Interior viewpoints follow the order and headings of the walk-through.
  const views = [
    ['全屋', null, 0, 0],
    ['玄关', [7.236, 10.082, 1.532], 0.139, 0.057],
    ['厨房', [6.615, 9.218, 1.544], 1.458, 0.125],
    ['客餐厅', [6.976, 7.626, 1.49], 0.128, 0.059],
    ['阳台', [6.416, 2.451, 1.476], -0.047, 0.072],
    ['餐区', [7.326, 4.872, 1.519], 2.662, 0.161],
    ['卫生间', [4.444, 6.082, 1.509], 2.801, 0.152],
    // Stand clear of the bay return so a right turn reveals both leaves.
    ['次卧', [1.65, 5.725, 1.467], 2.064, 0.219],
    ['主卧', [4.448, 4.337, 1.452], 0.694, 0.122],
    ['廊厅', [4.82, 5.675, 1.48], 1.57, 0.14],
  ];
  const spots = [
    [6.57, 5.522, 1.875],
    [3.547, 3.028, 2.32],
    [1.318, 6.52, 2.55],
    [5.529, 9.186, 2.7],
    [3.847, 7.082, 2.57],
    [6.56, 0.848, 2.61],
    [6.452, 3.176, 2.56],
    [3.547, 3.028, 2.717],
    [7.164, 9.353, 2.715],
    [4.393, 7.888, 1.19],
    [6.524, 7.782, 2.688],
    [6.00, 4.81, 0.78],
    [3.25, 3.12, 2.72],
    [3.16, 5.66, 2.72],
    [2.04, 7.13, 2.45],
    [7.65, 9.20, 1.50],
    [5.92, 7.22, 2.72],
    [4.32, 5.675, 2.72],
    [7.92, 3.47, 1.35],
    [2.04, 7.12, 2.63],
  ];
  const areas = [0, 1, 2, 3, 4, 5, 8, 17];
  let view = 0,
    day = 1,
    dayGoal = 1,
    outside = null,
    manualDay = false,
    cloud = 0,
    precipitation = 0,
    ceilings = true,
    sideBuffer = null;
  let dummyTex = null;
  function initDummyTex() {
    dummyTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, dummyTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, dummyTex);
    gl.activeTexture(gl.TEXTURE0);
  }
  initDummyTex();
  let vertical = gl.createTexture();
  let shadowTex = gl.createTexture(),
    frame = gl.createFramebuffer(),
    depthTex = gl.createRenderbuffer();
  function setReflection() {
    const x = Math.ceil(cv.width * 0.5),
      y = Math.ceil(cv.height * 0.5);
    if (sideBuffer && sideBuffer[0] === x && sideBuffer[1] === y) return;
    sideBuffer = [x, y];
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, x, y, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowTex, 0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthTex);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, x, y);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthTex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // Targets are the actual underside centres, in the same plan coordinates as the fixtures.
  const targets = [
    null,
    [8, 7.164, 8.61, 2.75],
    [3, 5.12, 9.186, 2.75],
    [6, 6.452, 3.176, 2.424],
    [5, 6.56, 0.848, 2.624],
    [0, 6.48, 7.67, 2.604],
    [4, 3.29, 7.573, 2.75],
    [2, 1.318, 6.52, 2.405],
    [7, 3.547, 3.028, 2.606],
    [17, 4.32, 5.675, 2.72],
  ];
  let prior = null;
  const label = $('#lookLabel');
  function fixtureButton() {
    const key = $('#ceiling');
    key.innerHTML = icon(view ? 'LampCeiling' : 'Layers');
    key.title = view
      ? prior
        ? '返回原视角'
        : '抬头看灯'
      : ceilings
        ? '隐藏顶灯与灯槽'
        : '显示顶灯与灯槽';
    key.setAttribute('aria-pressed', String(view ? !!prior : ceilings));
    key.setAttribute('aria-label', key.title);
    label.hidden = !prior;
    if (prior) {
      const id = targets[view][0];
      label.dataset.device = id;
      label.innerHTML =
        icon('LampCeiling') +
        Names[id] +
        '<span>' +
        valueText(id, values[id]) +
        '</span>' +
        icon('SlidersHorizontal');
    }
  }
  function lookAtFixture() {
    tracking.dismiss();
    kittyHub.leave();
    if (!view) {
      ceilings = !ceilings;
      fixtureButton();
      wake();
      return;
    }
    const saved = prior;
    interrupt();
    if (saved) goal = { ...saved };
    else {
      prior = { ...cam };
      const [, x, y, z] = targets[view],
        [X, Y, Z] = views[view][1];
      const a = Math.atan2(X - x, Y - y),
        e = Math.atan2(Z - z, Math.hypot(X - x, Y - y));
      goal = { x: 0, y: 0, z: view === 3 ? 1.64 : 1.08, a: cam.a + wrap(a - cam.a), e };
    }
    fixtureButton();
    if (reduced) cam = { ...goal };
    else flight = { from: { ...cam }, to: { ...goal }, start: performance.now(), ms: 850 };
    viewMotion();
    wake();
  }
  const header = $('#siteView');
  function selectSite(i) {
    tracking.dismiss();
    if (!Number.isInteger(i) || !views[i]) return;
    kittyHub.leave();
    interrupt();
    view = i;
    const [name, pos, a, e] = views[i];
    lo = i ? -1.48 : 0.33;
    hi = i ? 1.32 : 1.48;
    minZ = i ? 0.68 : 0.8;
    maxZ = i ? 2.15 : 3.35;
    cam = i ? { a, e, z: 1, x: 0, y: 0 } : { ...home };
    goal = { ...cam };
    if (i) {
      pageOfDevices = [0, 2, 2, 0, 2, 0, 2, 1, 1, 2][i] ?? 0;
      renderRoom();
    }
    document.body.classList.toggle('inside', !!i);
    header.value = String(i);
    $('#sceneName').textContent = i ? name : '我的家';
    fixtureButton();
    $('#tags').hidden = !!i;
    $('#recenter').title = i ? '恢复此处视角' : '视角归位';
    if (!reduced)
      cv.animate(
        [
          { opacity: 0.48, transform: 'scale(.99)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 375, easing: 'ease-out' },
      );
    viewMotion();
    wake();
  }
  // Only a tap on the room title reframes the camera. Operating the switches
  // must not interrupt an orbit, a cat visit or an interior view.
  function lookAtCurtain(i) {
    tracking.dismiss();
    const shot = [
      [3, 0.065, 0.008, 1.58],
      [8, 0.424, 0.012, 0.82],
      [7, 0.6, -0.021, 0.79],
    ][i];
    if (!shot) return;
    const [site, a, e, z] = shot;
    const same = site === view && !kittyHub.focus;
    if (!same) selectSite(site);
    else interrupt();
    goal = { x: 0, y: 0, z, a: cam.a + wrap(a - cam.a), e };
    if (reduced || !same) cam = { ...goal };
    else flight = { from: { ...cam }, to: { ...goal }, start: performance.now(), ms: 580 };
    viewMotion();
    wake();
  }
  header.innerHTML = views
    .map(([name], i) => `<option value="${i}">${i ? name + ' · 室内' : '全屋俯瞰'}</option>`)
    .join('');
  header.onchange = () => selectSite(+header.value);
  $('#nextRoom').onclick = () => selectSite((view + 1) % views.length);
  $('#previousRoom').onclick = () => selectSite((view + views.length - 1) % views.length);
  function setDaylight(value) {
    dayGoal = value;
    $('#day').innerHTML = icon(dayGoal > 0.5 ? 'Sun' : 'Moon');
    $('#day').title = dayGoal > 0.5 ? '切换至夜晚' : '切换至白天';
    $('#day').setAttribute('aria-label', $('#day').title);
    wake();
  }
  function followOutside() {
    manualDay = false;
    $('#day').classList.remove('manual');
    setDaylight(outside?.light ?? 1);
  }
  $('#day').onclick = () => {
    manualDay = true;
    $('#day').classList.add('manual');
    setDaylight(dayGoal > 0.5 ? 0.105 : 1);
    if (outside) toast(`正在预览${dayGoal > 0.5 ? '白天' : '夜晚'} · 点顶部天气可恢复同步`);
  };
  $('#ceiling').onclick = lookAtFixture;
  function render(now) {
    if (!w || !h) return;
    const prim = primaryResident();
    const actRes = activeResident();
    for (const r of residentPool) {
      human.pose(r.life.s);
      r.snap = human.capture(r.appearance);
    }
    const propRes = residentPool.find((r) => r.life.s.action) || prim;
    if (propRes) props.pose(propRes.life.s, lamp, day);
    const follow = tracking.lens(w, h, actRes?.snap?.head || null);
    const overview = !!follow?.overview,
      siteId = overview ? 0 : view;
    const lens = overview ? null : kittyHub.lens(w, h) || follow,
      indoors = !!(siteId || lens);
    const { z, x, y } = overview?home:cam,
      a = lens?.a ?? (overview?home.a:cam.a),
      e = lens?.e ?? (overview?home.e:cam.e),
      sa = sin(a),
      ca = cos(a),
      se = sin(e),
      ce = cos(e);
    const ox = 4.05,
      oy = 5.2,
      oz = 1.245;
    const center = lens?.origin ?? (siteId ? views[siteId][1] : [ox, oy, oz]);
    const bounds = [
      [0, 4.9],
      [0.18, 4.35],
      [0, 8.1],
      [3.35, 10.4],
      [8.1, 10.4],
      [8.1, 0],
      [5, 0],
      [1.85, 1.1],
    ];
    let smin = 0,
      smax = 0,
      tmin = 0,
      tmax = 0;
    for (const [u, v] of bounds) {
      let q = (u - ox) * ca - (v - oy) * sa,
        t = ((u - ox) * sa + (v - oy) * ca) * se;
      smin = Math.min(smin, q);
      smax = Math.max(smax, q);
      tmin = Math.min(tmin, t - 1.605 * ce);
      tmax = Math.max(tmax, t + 1.555 * ce);
    }
    // The overview fits between floating controls. Interior lenses still fill the viewport.
    const inset = Math.min(h * 0.18, 130);
    pxPerUnit = Math.min((w - 12) / (smax - smin + 0.49), (h - inset) / (tmax - tmin + 0.38)) * z;
    const tx = x * w - (smin + smax) * 0.5 * pxPerUnit,
      ty = y * h - (tmin + tmax) * 0.5 * pxPerUnit;
    homePanel.classList.toggle('closeup', z > 1.06 || !!siteId);
    const sx = lens
        ? (lens.sy * h) / w
        : siteId
          ? (siteId === 7 ? 0.916 : 1.063) * z
          : (2 * pxPerUnit) / w,
      sy = lens ? lens.sy : siteId ? ((siteId === 7 ? 0.916 : 1.063) * z * w) / h : (2 * pxPerUnit) / h;
    const west = smooth(-0.17, 0.1, sa),
      north = smooth(-0.17, 0.1, ca),
      east = smooth(-0.17, 0.1, -sa),
      south = smooth(-0.17, 0.1, -ca);
    const alpha = indoors
      ? [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.23, 0.34, 1, 0]
      : [
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          0,
          ceilings ? west : 0,
          ceilings ? north * 0.22 : 0,
          ceilings ? east : 0,
          ceilings ? south : 0,
          ceilings ? 1 : 0,
          0.23,
          0.23,
          0,
          1, // Solid sections, before the glass pass
        ];
    const partition = 1.07 + 0.34 * se;
    const cap = indoors
      ? []
      : [
          4,
          0.18 + 2.73 * west,
          0.18 + 2.73 * north,
          0.18 + 2.73 * east,
          0.18 + 2.73 * south,
          partition,
          partition,
        ];
    const optics = {
      right: [ca * sx, -sa * sx, 0],
      up: [-sa * se * sy, -ca * se * sy, ce * sy],
      eye: [sa * ce, ca * ce, se],
      shift: [(tx * 2) / w, (-ty * 2) / h],
      inside: indoors,
      origin: center,
      w,
      h,
    };
    for (const p of petPool) p.pet.pose(optics);
    gl.useProgram(loc.program);
    const furnVal = (key) => {
      let best = 0;
      for (const r of residentPool) {
        if (key === 'sleep' && r.life.s.room !== '主卧') continue;
        if (r.life.s.action === key) best = Math.max(best, Math.min(1, r.life.s.weight * 2.55));
      }
      return best;
    };
    const actVal = (key) => {
      let best = 0;
      for (const r of residentPool) {
        if (r.life.s.action === key) best = Math.max(best, r.life.s.weight);
      }
      return best;
    };
    const tvTimeSec = now * 0.001;
    const tvActiveVal = actVal('tv');
    const tvCols = typeof tvAmbienceColors === 'function' ? tvAmbienceColors(tvTimeSec) : {
      top: [0.3, 0.5, 0.9], bottom: [1.0, 0.65, 0.35], left: [0.95, 0.45, 0.35], right: [1.0, 0.8, 0.4],
    };
    const cctShaderTint = (kelvin) => {
      const k = clamp(Number(kelvin) || 4000, 2700, 6500);
      if (k <= 4200) {
        const t = (k - 2700) / 1500;
        return [1.14 - 0.14 * t, 0.88 + 0.12 * t, 0.62 + 0.38 * t];
      }
      const t = (k - 4200) / 2300;
      return [1.0 - 0.15 * t, 1.0 - 0.03 * t, 1.0 + 0.18 * t];
    };
    gl.uniform4f(loc.furniture, ...['sofa', 'sleep', 'laundry', 'tv'].map(furnVal));
    gl.uniform4f(loc.activity, tvActiveVal, actVal('computer'), actVal('laundry'), tvTimeSec);
    if (!indoors) gl.uniform1fv(loc.sectionZ, cap);
    gl.uniform3fv(loc.rightV, optics.right);
    gl.uniform3fv(loc.upV, optics.up);
    gl.uniform3fv(loc.eyeV, optics.eye);
    gl.uniform2fv(loc.shift, optics.shift);
    gl.uniform3fv(loc.origin, center);
    gl.uniform1i(loc.indoors, indoors);
    gl.uniform3fv(loc.closed, drapes.amounts);
    gl.uniform1fv(loc.power, [day, ...lamp.slice(0, 10).map((n) => (n || 0) / 100)]);
    gl.uniform1fv(loc.extraPower, [12, 13, 14, 15, 16, 17, 18].map((id) => (lamp[id] || 0) / 100));
    gl.uniform3fv(loc.fanTint, [...cctShaderTint(lampCct[2]), ...cctShaderTint(lampCct[6])]);
    gl.uniform3fv(loc.tvEdge, [...tvCols.top, ...tvCols.bottom, ...tvCols.left, ...tvCols.right]);
    gl.uniform3f(loc.atmosphere, cloud, precipitation, reduced ? 0 : now / 1000);
    gl.uniform2f(loc.frameSize, cv.width, cv.height);
    function draw(i) {
      const [offset, count] = model.draws[i];
      const cut = cap[i] ?? 4;
      gl.uniform1f(loc.alpha, alpha[i]);
      gl.uniform1f(loc.heightLimit, cut);
      gl.uniform1i(loc.hideFanBase, i === 12 ? 1 : 0);
      // Restore one shared depth (4 - worldZ) / 5 for every cut height.
      // Uncut groups, all indoor views and reflections use the full [0, 1].
      gl.depthRange((4 - cut) / 5, 1);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, offset);
      if (i === 12) gl.uniform1i(loc.hideFanBase, 0);
      // Inherit the North facade's exact cut plane, depth range and mirror.
      if (i === 2) drapes.draw(loc);
    }
    function pass(mode) {
      const reflect = mode < 0;
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(loc.mirror, mode);
      gl.frontFace(reflect ? gl.CCW : gl.CW);
      for (let i = 0; i < alpha.length; i++) if (alpha[i] === 1) draw(i);
      if (propRes) props.draw(optics, mode, loc.program);
      if (smartFixtures) {
        smartFixtures.draw(optics, mode, loc.program, {
          dev: lamp,
          cct: lampCct,
          fan: lampFan,
          ceilings,
          tvActive: tvActiveVal,
          timeSec: tvTimeSec,
          lightLevel: day,
        });
      }
      if (festivalDecor) festivalDecor.draw(optics, mode, loc.program, now * 0.001, day);
      for (const r of residentPool) if (r.snap) human.draw(optics, mode, loc.program, r.snap);
      for (const p of petPool) p.pet.draw(optics, mode, loc.program);
      if (!reflect) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        for (let i = 0; i < alpha.length; i++) if (alpha[i] > 0 && alpha[i] < 1) draw(i);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }
    const wallMode = follow && actRes?.life.s.room === '卫生间' ? -2 : lens ? 0 : view === 6 ? -2 : [1, 3, 4, 5].includes(view) ? -3 : 0;
    gl.uniform1f(loc.wallMode, wallMode);
    if (indoors) {
      setReflection();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, dummyTex);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dummyTex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, ...sideBuffer);
      if (wallMode) {
        pass(wallMode);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, vertical);
        gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, ...sideBuffer, 0);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.activeTexture(gl.TEXTURE0);
      }
      pass(-1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.viewport(0, 0, cv.width, cv.height);
    } else {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, dummyTex);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dummyTex);
    }
    pass(1);
    const actPet = activePetEntry();
    if (actPet) {
      actPet.pet.display(optics, petOverlay);
    }
    syncHudLiveState();
    if (actRes) {
      const s = actRes.life.s;
      const count = actRes.profile.primary && typeof residentQueue !== 'undefined' ? residentQueue.jobs.length : 0;
      residentUI.update({
        room: s.room,
        status: s.status,
        queue: count,
        bubble: s.bubble,
        effect: s.effect || '',
        busy: actRes.life.busy || !!count,
      });
    } else {
      residentUI.update({ room: '', status: '', queue: 0, bubble: '', effect: '', busy: false });
    }
    tracking.project(optics, actRes?.snap?.head || null);
    if (lens||overview) return;
    function project([X, Y, Z]) {
      X -= ox;
      Y -= oy;
      Z -= oz;
      return [
        w * 0.5 + tx + pxPerUnit * (ca * X - sa * Y),
        h * 0.5 + ty + pxPerUnit * ((sa * X + ca * Y) * se - Z * ce),
      ];
    }
    const place = (el, X, Y) => {
      el.style.left = X + 'px';
      el.style.top = Y + 'px';
    };
    const inside = (X, Y, pad = 0) => X >= pad && X <= w - pad && Y >= pad && Y <= h - pad;
    const small = w < 510,
      pw = small ? 50 : 64,
      ph = small ? 22 : 29;
    const labels = areas.map((index, i) => {
      const pt = spots[index].slice();
      if (!ceilings) pt[2] = 1.13;
      const [X, Y] = project(pt);
      const stem = clamp(pxPerUnit * 0.48, small ? 9 : 13, small ? 19 : 34);
      return { X, Y, i, top: Y - stem, visible: !view && inside(X, Y, 5) };
    });
    if (!view) {
      for (let i = 0; i < glows.length; i++) {
        let pos = spots[i];
        if (i === 0) pos = [6.54, 7.759, 2.62];
        if (i === 1) pos = [2.23, 3.084, 2.62];
        if (i === 7) pos = [3.547, 3.028, 2.717];
        const [X, Y] = project(pos);
        place(glows[i], X, Y);
        glows[i].style.width = (i === 0 || i === 1 ? 2.7 : 1.43) * pxPerUnit + 'px';
        glows[i].style.opacity = ceilings && inside(X, Y) ? (lamp[i] / 100) * 0.64 : 0;
      }
    }
    // Fit the nameplates in screen space, keeping the tether tip fixed to the lamp.
    const placed = [];
    for (const item of labels.sort((a, b) => b.top - a.top)) {
      let { X, Y, i, top, visible } = item;
      const el = pins[i];
      top = Math.max(ph + 2, top);
      for (const q of placed) {
        // Lead into a collision instead of jumping by a full label height.
        const k = 1 - smooth(pw + 4, pw + 32, Math.abs(X - q.X));
        top -= Math.max(0, top - (q.top - ph - 5)) * k;
      }
      if (top < ph || top > Y - 5 || X < pw * 0.45 || X > w - pw * 0.45) visible = false;
      if (!small && innerWidth > 920 && top < 58 && (X < 153 || X > w - 205)) visible = false;
      if (visible) placed.push({ X, top });
      el.classList.toggle('out', !visible);
      el.disabled = !visible;
      place(el, X, top);
      el.style.setProperty('--stem', Math.max(1, Y - top) + 'px');
    }
    const [ax, ay] = project([6.524, 7.782, 2.688]);
    place(air, ax, ay);
    air.style.opacity = inside(ax, ay) && ceilings && !view ? south : 0;
    if (airGuest) {
      const [gx, gy] = project([2.04, 7.12, 2.58]);
      place(airGuest, gx, gy);
      airGuest.style.opacity = inside(gx, gy) && ceilings && !view ? 1 : 0;
    }
    // Dual White HomePod Mini speakers on both sides of the living room sofa emit music notes
    const [nx1, ny1] = project([5.96, 1.72, 0.82]);
    place(notes, nx1, ny1);
    notes.style.opacity = inside(nx1, ny1) && !view ? 1 : 0;
    if (notes2) {
      const [nx2, ny2] = project([6.00, 4.81, 0.82]);
      place(notes2, nx2, ny2);
      notes2.style.opacity = inside(nx2, ny2) && !view ? 1 : 0;
    }
    if (hasMoved) {
      needle.style.transform = `rotate(${a - home.a}rad)`;
      angle.textContent = (((Math.round(((a - home.a) * 180) / pi) % 360) + 360) % 360) + '°';
      zoom.textContent = Math.round(z * 100) + '%';
    }
  }
  function tick(now) {
    raf = 0;
    clearTimeout(catTimer);
    if (lost || document.hidden) return;
    const dt = last ? clamp((now - last) * 0.001, 0.001, 0.06) : 0.016;
    last = now;
    let active = false;
    if (flight) {
      const p = clamp((now - flight.start) / flight.ms, 0, 1),
        t = p * p * p * (10 + p * (6 * p - 15));
      for (const k in cam) cam[k] = mix(flight.from[k], flight.to[k], t);
      if (p === 1) {
        cam = { ...flight.to };
        goal = { ...cam };
        flight = null;
      } else active = true;
    } else {
      if (spin || speed) {
        speed = mix(speed, spin ? 0.182 : 0, reduced ? 1 : 1 - Math.exp(-dt / 0.38));
        if (!spin && speed < 0.001) speed = 0;
        goal.a += speed * dt;
        active = true;
      }
      if (!pointers.size && (va || ve)) {
        const drag = Math.exp(-dt / 0.178);
        goal.a += va * 0.178 * (1 - drag);
        goal.e = clamp(goal.e + ve * 0.178 * (1 - drag), lo, hi);
        va *= drag;
        ve *= drag;
        if (Math.abs(va) + Math.abs(ve) < 0.008) va = ve = 0;
        active = true;
      }
      for (const k in cam) {
        const t = reduced
          ? 1
          : 1 -
            Math.exp(
              -dt / (pointers.size ? 0.032 : k === 'z' || k === 'x' || k === 'y' ? 0.09 : 0.052),
            );
        cam[k] = mix(cam[k], goal[k], t);
        if (Math.abs(cam[k] - goal[k]) < 0.00008) cam[k] = goal[k];
        else active = true;
      }
    }
    if (day !== dayGoal) {
      day = mix(day, dayGoal, reduced ? 1 : 1 - Math.exp(-dt / 0.2));
      if (Math.abs(day - dayGoal) < 0.001) day = dayGoal;
      else active = true;
    }
    const opacity = reduced ? 1 : 1 - Math.exp(-dt / 0.55);
    cloud = mix(cloud, outside?.cloud ?? 0, opacity);
    precipitation = mix(precipitation, outside?.precipitation ?? 0, opacity);
    if (drapes.advance(dt)) active = true;
    const simDt = catLast ? clamp((now-catLast)/1000,0,.14) : 0;
    const hour=Number.parseInt(outside?.time,10);
    const parts=Math.max(1,Math.ceil(simDt/.032));
    for (let i = 0; i < parts; i++) {
      const subDt = simDt / parts;
      const hr = Number.isFinite(hour) ? hour : new Date().getHours();
      if (!review && !tour) {
        for (const r of residentPool) r.life.advance(subDt, day, lamp, drapes.amounts, hr);
        for (const p of petPool) p.pet.advance(subDt, day, lamp, drapes.amounts);
      }
    }
    if (
      residentPool.some((r) => r.life.busy || r.life.phase === 'walking') ||
      tracking.active ||
      lampFan[2] > 0 ||
      lampFan[6] > 0 ||
      lamp[18] > 0 ||
      lamp[11] > 0
    ) {
      active = true;
    }
    catLast = now;
    render(now);
    if (active) wake();
    else {
      last = 0;
      const anyActive = kittyHub.moving || residentPool.some((r) => r.life.phase !== 'idle');
      catTimer = setTimeout(wake, anyActive ? (reduced ? 32 : 14) : 52);
    }
  }
  function lighting(dev, extras = null) {
    if (prior) fixtureButton();
    air.style.display = dev[10] ? 'block' : 'none';
    if (airGuest) airGuest.style.display = dev[19] ? 'block' : 'none';
    notes.style.display = dev[11] ? 'block' : 'none';
    if (notes2) notes2.style.display = dev[11] ? 'block' : 'none';
    lamp = dev.slice();
    if (extras?.cct) lampCct = { ...lampCct, ...extras.cct };
    if (extras?.fan) lampFan = { ...lampFan, ...extras.fan };
    wake();
  }
  function setSpin(on) {
    spin = on;
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? '停止环绕' : '自动环绕';
    button.setAttribute('aria-label', button.title);
    button.innerHTML = icon(on ? 'Pause' : 'Orbit');
    if (on && goal.z > 1.05) {
      goal.z = 1;
      goal.x = goal.y = 0;
    }
    viewMotion();
    wake();
  }
  function interrupt() {
    if(tracking.active && !tracking.manual)tracking.dismiss();
    if (prior) {
      prior = null;
      fixtureButton();
    }
    if (flight || spin || speed) goal = { ...cam };
    flight = null;
    va = ve = speed = 0;
    if (spin) setSpin(false);
  }
  function reset() {
    tracking.dismiss();
    kittyHub.leave();
    interrupt();
    viewMotion();
    const original = view ? { a: views[view][2], e: views[view][3], z: 1, x: 0, y: 0 } : home;
    goal = { ...original, a: cam.a + wrap(original.a - cam.a) };
    if (reduced) {
      cam = { ...goal };
    } else
      flight = {
        from: { ...cam },
        to: { ...goal },
        start: performance.now(),
        ms: 620 + Math.abs(goal.a - cam.a) * 160,
      };
    wake();
  }
  button.onclick = () => {
    tracking.dismiss();
    kittyHub.leave();
    const next = !spin;
    if (next) interrupt();
    setSpin(next);
  };
  $('#recenter').onclick = reset;
  function fence() {
    const lim = view ? 0 : Math.max(0, goal.z - 1) * 0.5;
    goal.x = clamp(goal.x, -lim, lim);
    goal.y = clamp(goal.y, -lim, lim);
  }
  function scaleAt(scale, px, py) {
    const z = clamp(scale, minZ, maxZ),
      f = z / goal.z;
    goal.x = px - (px - goal.x) * f;
    goal.y = py - (py - goal.y) * f;
    goal.z = z;
    fence();
  }
  const pt = (e) => ({ x: e.clientX, y: e.clientY });
  function currentGesture() {
    const [a, b] = [...pointers.values()];
    if (!b) return { ...a, dist: 0 };
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }
  function startGesture(e) {
    const p = currentGesture();
    gesture = {
      ...p,
      startX: p.x,
      startY: p.y,
      t: e.timeStamp,
      vx: 0,
      vy: 0,
      pan: e.shiftKey || e.button === 2,
      drag: pointers.size > 1,
    };
    if (gesture.drag) blocked = true;
  }
  scene.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#catUI button') || e.target.closest('button')?.closest('#scene') && !e.target.closest('#pins')) {
      blocked = false;
      return;
    }
    if ((e.button !== 0 && e.button !== 2) || pointers.size >= 2) return;
    if (!pointers.size) {
      blocked = false;
      interrupt();
      goal = { ...cam };
      scene.getAnimations().forEach((a) => a.finish());
    }
    pointers.set(e.pointerId, pt(e));
    startGesture(e);
    const b = scene.getBoundingClientRect();
    const hitPet =
      e.button === 0 && !e.target.closest('button')
        ? e.target.closest('#catMark')
          ? activePetEntry()
          : kittyHub.hitEntry(e.clientX - b.left, e.clientY - b.top, e.pointerType === 'touch' ? 9 : 5)
        : null;
    gesture.cat = hitPet;
    (e.target.closest('button') || scene).setPointerCapture(e.pointerId);
  });
  scene.addEventListener('pointermove', (e) => {
    if (!pointers.size) {
      const b = scene.getBoundingClientRect();
      scene.classList.toggle('overCat', !!kittyHub.hitEntry(e.clientX - b.left, e.clientY - b.top, 4));
    }
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, pt(e));
    const p = currentGesture(),
      g = gesture;
    if (!g.drag && Math.hypot(p.x - g.startX, p.y - g.startY) < 4) return;
    g.drag = true;
    blocked = true;
    lastTap = null;
    const dx = p.x - g.x,
      dy = p.y - g.y,
      dt = clamp(e.timeStamp - g.t, 5, 85) * 0.001;
    if (tracking.manual && !kittyHub.focus) {
      tracking.drag(dx * 4.1 / w, dy * 1.65 / h, pointers.size === 2 ? p.dist / Math.max(g.dist, 1) : 1);
      scene.classList.add('dragging');
    } else if (kittyHub.focus) {
      kittyHub.drag(
        (dx * 4.1) / w,
        (dy * 1.65) / h,
        pointers.size === 2 ? p.dist / Math.max(g.dist, 1) : 1,
      );
      scene.classList.add('dragging');
    } else if (pointers.size === 2 || g.pan) {
      if (pointers.size === 2) {
        const r = scene.getBoundingClientRect();
        scaleAt((goal.z * p.dist) / g.dist, (g.x - r.left) / w - 0.5, (g.y - r.top) / h - 0.5);
      }
      goal.x += dx / w;
      goal.y += dy / h;
      fence();
      scene.classList.add('panning');
    } else {
      const rx = (dx * (view ? 2.48 : -4.45)) / Math.max(340, Math.min(w, 1070));
      let ry = (dy * (view ? -1.47 : 1.68)) / Math.max(310, Math.min(h, 740));
      if ((goal.e < lo && ry < 0) || (goal.e > hi && ry > 0)) ry *= 0.22;
      goal.a += rx;
      goal.e = clamp(goal.e + ry, lo - 0.05, hi + 0.05);
      const f = 1 - Math.exp(-dt / 0.045);
      g.vx = mix(g.vx, clamp(rx / dt, -5, 5), f);
      g.vy = mix(g.vy, clamp(ry / dt, -1.6, 1.6), f);
      scene.classList.add('dragging');
    }
    Object.assign(g, p, { t: e.timeStamp });
    viewMotion();
    wake();
  });
  function up(e) {
    if (!pointers.delete(e.pointerId)) return;
    const g = gesture;
    scene.classList.remove('dragging', 'panning');
    if (pointers.size) {
      startGesture(e);
      return;
    }
    if (e.type === 'pointerup' && g.cat && !g.drag && !blocked) {
      gesture = null;
      lastTap = null;
      blocked = true;
      kittyHub.visit(g.cat.id);
      return;
    }
    if (e.type === 'pointerup' && !kittyHub.focus && !tracking.manual && !reduced && g.drag && !g.pan) {
      const f = clamp(1 - (e.timeStamp - g.t) / 95, 0, 1);
      va = g.vx * f * 0.79;
      ve = g.vy * f * 0.63;
    }
    if (
      !g.drag &&
      !blocked &&
      e.pointerType === 'touch' &&
      e.type === 'pointerup' &&
      !e.target.closest('button')
    ) {
      if (
        lastTap &&
        e.timeStamp - lastTap.t < 320 &&
        Math.hypot(g.x - lastTap.x, g.y - lastTap.y) < 24
      ) {
        reset();
        lastTap = null;
      } else lastTap = { ...g, t: e.timeStamp };
    }
    if (blocked) viewMotion();
    gesture = null;
    goal.e = clamp(goal.e, lo, hi);
    wake();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    scene.addEventListener(type, up);
  scene.addEventListener(
    'click',
    (e) => {
      if (blocked && e.detail) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  scene.addEventListener('dblclick', (e) => {
    if (!blocked && !e.target.closest('button')) {
      e.preventDefault();
      reset();
    }
  });
  scene.addEventListener('contextmenu', (e) => e.preventDefault());
  // A system gesture or focus change must not leave a stuck grab cursor.
  window.addEventListener('blur', () => {
    if (!pointers.size) return;
    pointers.clear();
    gesture = null;
    va = ve = 0;
    blocked = true;
    goal.e = clamp(goal.e, lo, hi);
    scene.classList.remove('dragging', 'panning');
    wake();
  });
  scene.addEventListener(
    'wheel',
    (e) => {
      if (e.metaKey || (e.ctrlKey && Math.abs(e.deltaY) > 60)) return;
      e.preventDefault();
      interrupt();
      const r = scene.getBoundingClientRect();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h : 1);
      if (tracking.manual) { tracking.drag(0, 0, Math.exp(-clamp(delta * 0.0016, -0.28, 0.28))); return; }
      if (kittyHub.focus) {
        kittyHub.drag(0, 0, Math.exp(-clamp(delta * 0.0016, -0.28, 0.28)));
        wake();
        return;
      }
      scaleAt(
        goal.z * Math.exp(-clamp(delta * (e.ctrlKey ? 0.009 : 0.00138), -0.29, 0.29)),
        (e.clientX - r.left) / w - 0.5,
        (e.clientY - r.top) / h - 0.5,
      );
      viewMotion();
      wake();
    },
    { passive: false },
  );
  cv.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (
      !['Home', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '=', '+', '-', '0', ' '].includes(
        e.key,
      )
    )
      return;
    e.preventDefault();
    if (kittyHub.focus && e.key === ' ') return kittyHub.visit();
    if (kittyHub.focus && e.key.startsWith('Arrow')) {
      kittyHub.drag(
        e.key === 'ArrowLeft' ? -0.22 : e.key === 'ArrowRight' ? 0.22 : 0,
        e.key === 'ArrowUp' ? 0.11 : e.key === 'ArrowDown' ? -0.11 : 0,
        1,
      );
      wake();
      return;
    }
    if (kittyHub.focus && ['=', '+', '-'].includes(e.key)) {
      kittyHub.drag(0, 0, e.key === '-' ? 0.9 : 1.11);
      wake();
      return;
    }
    if (e.key === ' ') return button.click();
    interrupt();
    if (e.key === 'Home' || e.key === '0') return reset();
    if (e.key.startsWith('Arrow')) {
      if (e.key === 'ArrowLeft') goal.a += pi / 12;
      if (e.key === 'ArrowRight') goal.a -= pi / 12;
      if (e.key === 'ArrowUp') goal.e = clamp(goal.e + (view ? -0.12 : 0.12), lo, hi);
      if (e.key === 'ArrowDown') goal.e = clamp(goal.e - (view ? -0.12 : 0.12), lo, hi);
    } else scaleAt(goal.z * (e.key === '-' ? 1 / 1.14 : 1.14), 0, 0);
    viewMotion();
    wake();
  });
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    clearTimeout(catTimer);
    cancelAnimationFrame(raf);
    raf = 0;
  });
  cv.addEventListener('webglcontextrestored', () => {
    loc = setup();
    drapes.context();
    if (typeof resetPetGlCache === 'function') resetPetGlCache(gl);
    kittyHub.context();
    human = createHumanRenderer(gl);
    props = createResidentProps(gl, places.stations);
    if (smartFixtures) smartFixtures.context();
    if (festivalDecor) festivalDecor.context();
    gl.bindVertexArray(null);gl.useProgram(loc.program);
    initDummyTex();
    vertical = gl.createTexture();
    shadowTex = gl.createTexture();
    frame = gl.createFramebuffer();
    depthTex = gl.createRenderbuffer();
    sideBuffer = null;
    lost = false;
    resize();
  });
  document.addEventListener('visibilitychange', () => {
    last = catLast = 0;
    clearTimeout(catTimer);
    if (!document.hidden) wake();
  });
  function adjustLayout(before) {
    scene.getAnimations().forEach((a) => a.finish());
    resize();
    render(performance.now());
    if (reduced || !before.width || !w) return;
    const next = scene.getBoundingClientRect(),
      dx = before.left + before.width / 2 - next.left - next.width / 2,
      dy = before.top + before.height / 2 - next.top - next.height / 2,
      scale = Math.min(before.width / 12.96, before.height / 8.96) / Math.min(w / 12.96, h / 8.96);
    scene.animate(
      [{ transform: `translate(${dx}px,${dy}px) scale(${scale})` }, { transform: 'none' }],
      { duration: 520, easing: 'cubic-bezier(.22,.82,.25,1)' },
    );
  }
  camera = {
    reset,
    adjustLayout,
    followOutside,
    setOutside(next) {
      outside = next;
      if (!manualDay && next && next.light !== dayGoal) setDaylight(next.light);
    },
    get daylight() {
      return { manual: manualDay, value: day, target: dayGoal };
    },
    restore() {
      drapes.restore();
      kittyHub.restore();
      for (const r of residentPool) r.life.reset();
      tracking.dismiss();
      selectSite(0);
      followOutside();
      if (!ceilings) $('#ceiling').click();
      if (!showPins) $('#tags').click();
    },
    lighting,
    selectSite,
    lookAtCurtain,
    setCurtain: drapes.set,
    get curtains() {
      return drapes.targets.slice();
    },
    get curtainAmounts() {
      return drapes.amounts.slice();
    },
    get site() {
      return view;
    },
    get levels() {
      return lamp.slice();
    },
    get pose() {
      return { ...cam };
    },
    resident: {
      sync() {
        for (const r of residentPool) r.life.sync();
        wake();
      },
      preferences() {
        for (const r of residentPool) r.life.sync();
        wake();
      },
      cancel() {
        for (const r of residentPool) r.life.cancel();
        tracking.dismiss();
        wake();
      },
      activity(key) {
        const prim = primaryResident();
        const ok = !!prim && !review && !tour && prim.life.activity(key);
        wake();
        return ok;
      },
      focus: tracking.toggle,
      watch() {
        if (!tracking.active) tracking.toggle();
      },
      get info() {
        const r = activeResident();
        if (!r) return null;
        return {
          ...r.life.info,
          id: r.id,
          name: r.profile.name,
          head: r.snap?.head ? Array.from(r.snap.head) : Array.from(human.head),
          tracking: tracking.active,
        };
      },
    },
    get residents() {
      return residentPool.map((r) => {
        const bday = typeof residentBirthdayInfo === 'function' ? residentBirthdayInfo(r.profile.birthDate) : null;
        return {
          id: r.id,
          name: r.profile.name,
          primary: !!r.profile.primary,
          gender: typeof RESIDENT_GENDERS !== 'undefined' ? RESIDENT_GENDERS[r.profile.gender]?.label || '男' : '男',
          birthDate: bday?.birthDate || r.profile.birthDate || '1998-05-16',
          birthday: bday?.label || '',
          isBirthdayToday: !!bday?.isToday,
          age: bday?.age ?? r.profile.age ?? 28,
          ageGroup: bday?.ageGroup || (typeof residentAgeGroup === 'function' ? residentAgeGroup(r.profile.age) : '青年'),
          heightCm: r.profile.height ?? 174,
          build: typeof RESIDENT_BUILDS !== 'undefined' ? RESIDENT_BUILDS[r.profile.build]?.label || '标准' : '标准',
          hairStyle: typeof RESIDENT_HAIR_STYLES !== 'undefined' ? RESIDENT_HAIR_STYLES[r.profile.hairStyle]?.label || '偏分短发' : '偏分短发',
          hairColor: typeof RESIDENT_HAIRS !== 'undefined' ? RESIDENT_HAIRS[r.profile.hair]?.label || '乌黑' : '乌黑',
          skin: typeof RESIDENT_SKINS !== 'undefined' ? RESIDENT_SKINS[r.profile.skin]?.label || '自然暖肤' : '自然暖肤',
          outfit: typeof RESIDENT_OUTFITS !== 'undefined' ? RESIDENT_OUTFITS[r.profile.outfit]?.label || '暖米睡衣' : '暖米睡衣',
          glasses: !!r.profile.glasses,
          bedroom: typeof RESIDENT_BEDROOMS !== 'undefined' ? RESIDENT_BEDROOMS[r.profile.bedroom]?.label || '主卧' : '主卧',
          room: r.life.s.room,
          status: r.life.s.status,
          sleeping: r.life.s.action === 'sleep' || r.life.s.action === 'sofa',
        };
      });
    },
    get pets() {
      return petPool.map((p) => {
        const info = p.pet.info;
        const coats = p.profile.species === 'dog'
          ? (typeof DOG_COATS !== 'undefined' ? DOG_COATS : {})
          : (typeof CAT_COATS !== 'undefined' ? CAT_COATS : {});
        return {
          id: p.id,
          name: p.profile.name,
          species: p.profile.species,
          speciesLabel: p.profile.species === 'dog' ? '小狗' : '猫咪',
          coat: p.profile.coat,
          coatLabel: coats[p.profile.coat]?.label || p.profile.coat,
          size: typeof PET_SIZES !== 'undefined' ? PET_SIZES[p.profile.size]?.label || '标准' : '标准',
          room: info.room,
          perch: info.perch || '',
          behavior: info.behavior,
          sleeping: info.behavior === 'sleep',
          status: p.pet.statusText,
          playing: info.playing,
        };
      });
    },
    focusResident(id) {
      const target = residentPool.find((r) => r.id === id) || primaryResident();
      if (!target) return false;
      selectedResidentId = target.id;
      syncHudCards();
      tracking.focusOn(target.life);
      return true;
    },
    cycleResident() {
      if (residentPool.length < 2) return;
      const idx = residentPool.findIndex((r) => r.id === selectedResidentId);
      const next = residentPool[(idx + 1) % residentPool.length];
      selectedResidentId = next.id;
      tracking.setTarget(next.life);
      syncHudCards();
      wake();
    },
    commandResident(targetName, op, { room = '' } = {}) {
      if (!residentPool.length) return false;
      const isAll = targetName && /^(all|全部|所有人|大家)$/i.test(String(targetName).trim());
      const matched = isAll
        ? residentPool
        : targetName
          ? residentPool.filter(
              (r) =>
                r.profile.name === targetName ||
                r.profile.name.includes(targetName) ||
                String(targetName).includes(r.profile.name),
            )
          : [primaryResident()].filter(Boolean);
      const list = matched.length ? matched : [primaryResident()].filter(Boolean);
      let anyOk = false;
      for (const r of list) {
        if (op === 'stand' || op === 'getup' || op === 'stop') {
          if (r.life.standUp?.()) anyOk = true;
        } else if (op === 'focus') {
          selectedResidentId = r.id;
          syncHudCards();
          tracking.focusOn(r.life);
          anyOk = true;
        } else if (op === 'goto') {
          if (r.life.goToRoom?.(room || '客厅')) anyOk = true;
        } else {
          if (r.life.activity(op, { force: true, room })) anyOk = true;
        }
      }
      wake();
      return anyOk;
    },
    commandPet(targetName, op, { room = '', place = '' } = {}) {
      if (!petPool.length) return false;
      const isAll = targetName && /^(all|全部|所有宠物)$/i.test(String(targetName).trim());
      const matched = isAll
        ? petPool
        : targetName
          ? petPool.filter(
              (p) =>
                p.profile.name === targetName ||
                p.profile.name.includes(targetName) ||
                String(targetName).includes(p.profile.name),
            )
          : [petPool[0]];
      const list = matched.length ? matched : [petPool[0]];
      let anyOk = false;
      for (const p of list) {
        if (['play', 'pet', 'paw', 'toy'].includes(op)) {
          selectedPetId = p.id;
          if (!p.pet.focus) kittyHub.visit(p.id);
          p.pet.perform(op === 'play' ? 'toy' : op);
          anyOk = true;
          break; // Interactive close-up focuses one pet cleanly
        }
        if (p.pet.command?.(op, { room, place })) anyOk = true;
      }
      syncHudCards();
      wake();
      return anyOk;
    },
    focusPet(id, action) {
      const target = petPool.find((p) => p.id === id) || activePetEntry();
      if (!target) return false;
      selectedPetId = target.id;
      if (!target.pet.focus) kittyHub.visit(target.id);
      if (action && ['pet', 'paw', 'toy'].includes(action)) target.pet.perform(action);
      syncHudCards();
      return true;
    },
    cyclePet() {
      if (petPool.length < 2) return;
      const idx = petPool.findIndex((p) => p.id === selectedPetId);
      const next = petPool[(idx + 1) % petPool.length];
      selectedPetId = next.id;
      syncHudCards();
      wake();
    },
    setFestival(theme) {
      if (!festivalDecor) return;
      festivalDecor.setTheme(theme || '');
      wake();
    },
    captureFrame() {
      if (lost) return null;
      render(performance.now());
      return cv;
    },
    get cat() {
      return kittyHub.info;
    },
  };
  document.body.classList.add('three');
  resize();
  lighting(values);
  render(performance.now());
  new ResizeObserver(resize).observe(scene);
  if (!reduced)
    scene.animate(
      [
        { opacity: 0, transform: 'translateY(6px) scale(.985)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 460, easing: 'cubic-bezier(.16,.72,.28,1)' },
    );
  return true;
})().catch((error) => {
  console.warn('已切换至固定视角', error);
  document.body.classList.remove('three');
  camera = null;
  return useStill();
});
