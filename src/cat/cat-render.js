// Lay out a constant-length chain. Pre-curl near walls; the individual joints
// still test their actual swept path when Cancan pivots faster than that curl.
function poseCatTail(s, lift, play, hop, bone) {
  const { t, run, stride, heading, p, clearance } = s,
    { sin, cos, PI } = Math;
  const held = s.coopHeld || 0;
  const ca = cos(heading),
    sa = sin(heading),
    step = 0.037;
  const smooth = (x) => {
    const u = Math.max(0, Math.min(1, x));
    return u * u * (3 - 2 * u);
  };
  const m = s.mood,
    lying = m && (m.kind === 'roll' || m.kind === 'sleep') ? m.weight : 0;
  const drift = m ? -m.side * (1 + 0.018 * sin(t * 1.3 + m.seed)) : 0;
  const isDog = s.species === 'dog';
  const dogWag = isDog ? (0.48 + 0.35 * run + 0.3 * play) * sin(7.4 * t) : 0;
  const segStep = isDog ? 0.021 : step;
  let tx = isDog ? -0.195 : -0.167,
    ty = 0,
    tz = (0.208 + lift) * (1 - lying) + lying * 0.108;
  for (let j = 0; j <= 14; j++) {
    const f = j / 14;
    let az =
      PI +
      (isDog
        ? dogWag * (0.3 + 0.85 * f)
        : 0.26 * sin(2.3 * t - f * 2.2) +
          (0.73 + 0.25 * play) * f * sin(2.96 * t - f * 1.8) +
          0.18 * run * sin(stride - f * 3));
    // When carried, keep the plume clear of the supporting hand/body instead
    // of letting the free-walk curl point back through the holder.
    az += held * (PI + 0.32 + 0.68 * f + 0.1 * sin(t * 2.1 + f) - az);
    // Rest the plume in a hook alongside the haunches, with a lazy tip flick.
    az += lying * (PI + drift * (0.81 + 2.3 * smooth(f * 1.57)) + 0.085 * f * f * sin(t * 2.7) - az);
    const relaxed = isDog
      ? 0.72 + 1.35 * f - 0.15 * p.air
      : 0.32 +
        (0.72 - 0.57 * run) * sin(PI * f) +
        0.28 * cos(t * 2.5 - 4 * f) -
        0.87 * f ** 4 -
        0.38 * p.air -
        0.22 * hop;
    const raised = relaxed + s.curl * (1.21 + 0.48 * sin(PI * f) - 0.96 * f ** 4 - relaxed);
    const hang = -0.39 - 0.95 * sin(PI * f) + 0.52 * f ** 4 + 0.07 * sin(2 * t + f);
    const bend = raised + held * (hang - raised) +
      lying * (-0.39 * Math.exp(-7 * f) + 0.038 * sin(6 * f + t) - raised);
    const gap = clearance(p.x + tx * ca - ty * sa, p.y + tx * sa + ty * ca);
    const fold = smooth((0.202 - gap) / 0.12);
    const el = Math.max(
      bend + (PI / 2 - bend) * fold,
      Math.asin(Math.max(-1, Math.min(1, (0.09 - 0.027 * lying - tz) / (0.09 - 0.03 * lying)))),
    );
    bone(11 + j, 0, tx, ty, tz, az, el);
    tx += segStep * cos(az) * cos(el);
    ty += segStep * sin(az) * cos(el);
    tz += segStep * sin(el);
  }
}

// Shared depth buffer and the same projection as the house, including its mirrors.
const catAtlas = new Image();
catAtlas.src = 'data:image/webp;base64,__COAT__';
const petGlCache = new WeakMap();
function resetPetGlCache(gl) {
  petGlCache.delete(gl);
}
function createCatRenderer(gl) {
  let shared = petGlCache.get(gl);
  const stale = shared && typeof gl.isProgram === 'function' && gl.isProgram(shared.program) === false;
  if (!shared || stale) {
    const catMeshData = cancanMesh();
    const dogMeshData = typeof dogMesh === 'function' ? dogMesh() : null;
    const program = gl.createProgram();
    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src);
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
  layout(location=4) in vec3 detail;
  uniform mat4 bones[27];uniform vec3 rightV, upV, eyeV, origin, petOrigin;
  uniform float blink, petScale;uniform bool indoors, toy; uniform vec2 shift; uniform float mirror;
  out vec3 C, N, P, rest, dir; flat out int bodyPart;out vec2 uv;flat out int kind;
  void main(){
    int j=int(joint);bodyPart=j;rest=pos;dir=normal;kind=int(detail.x+.5);uv=detail.yz;
    if((j==26&&!toy)||(j==6&&bones[6][3].w==0.)){gl_Position=vec4(2.,2.,2.,1.);return;}
    mat4 bone=bones[j];float f=fract(joint);
    if(f>0.)bone=(1.-f)*bone+f*bones[min(j+1,26)];
    P=(bone*vec4(pos,1.)).xyz;
    // Weighted paws compress at floor contact. The pads spring back on lift.
    if(kind==7)P.z+=.0044*(1.-smoothstep(.0,.021,P.z-bones[0][3].z));
    if((j>=1&&j<=4)||(j>=7&&j<=10))P.z=max(P.z,bones[0][3].z-.0018);
    if(petScale!=1.){
      if(kind==4) P.xy=petOrigin.xy+(P.xy-petOrigin.xy)*petScale;
      else P=petOrigin+(P-petOrigin)*petScale;
    }
    N=mat3(bone)*normal;C=dye;
    vec3 q=P;
    if(mirror==-1.)q.z=-q.z;
    if(mirror==-2.)q.y=15.8644-q.y;
    if(mirror==-3.)q.x=15.72374-q.x;
    q-=origin;
    if(indoors){float z=-dot(q,eyeV);gl_Position=vec4(dot(q,rightV),dot(q,upV),1.005*z-.086,z);}
    else gl_Position=vec4(dot(q,rightV)+shift.x,dot(q,upV)+shift.y,2.*(4.-P.z)/5.-1.,1.);
  }`,
    );
    shader(
      gl.FRAGMENT_SHADER,
      `
   flat in int bodyPart;in vec3 C,N,P,rest,dir;uniform sampler2D coat;uniform float blink; in vec2 uv;flat in int kind;out vec4 col;
  uniform vec3 headPos,soles[4];uniform vec4 ball;uniform float resting;uniform vec3 plumeShadow[5];uniform vec2 gaze;uniform float mirror,lightLevel,air,footZ;uniform vec3 eyeV,origin;uniform bool indoors;
  uniform vec3 coatA,coatB,coatC,eyeTint;uniform int pattern,species;
  void main(){
    if((mirror==-2.&&P.y>7.927)||(mirror==-3.&&P.x>7.857))discard;
    if(kind==4){
      float d=dot(uv,uv);float a=(.42*exp(-d*6.2)+.4*exp(-d*19.))*(1.-air*.62)*(1.-smoothstep(.63,1.,d));
      for(int i=0;i<4;i++){
        vec2 offset=P.xy-soles[i].xy;
        float height=max(0.,soles[i].z-P.z),d2=dot(offset,offset);
        float contact=(.63*exp(-d2/.00168)+.26*exp(-d2/.0048))*exp(-height*37.);
        a+=contact*(1.-a);
      }
      vec2 B=P.xy-ball.xy,H=P.xy-headPos.xy;
      a+=(1.-a)*(.7*ball.w*exp(-dot(B,B)/.00165)*exp(-max(0.,ball.z-P.z-.04)*22.)+.53*resting*exp(-dot(H,H)/.014));
      if(resting>0.){
        float tailShade=0.;
        for(int j=0;j<5;j++) {
          vec2 T=P.xy-plumeShadow[j].xy;
          tailShade+=exp(-dot(T,T)/.006)*exp(-max(0.,plumeShadow[j].z-P.z-.063)*19.);
        }
        a+=(1.-a)*min(.59,tailShade*.39)*resting*(1.-smoothstep(.80,1.,abs(uv.y)));
      }
      col=vec4(vec3(.086,.061,.059)*a,a);return;
    }
    vec3 n=normalize(N);vec3 eye=indoors?normalize(origin-P):eyeV;
    vec3 key=normalize(vec3(-.5,-.38,.87)+.44*eye);
    float dif=.5+.5*dot(key,n),rim=pow(max(0.,1.-abs(dot(n,eye))),3.);
    float light=.606+.346*dif+.066*n.z+.098*rim;
    vec3 baseC=C;
    if((kind==0||kind==6)&&(species==1||pattern>0)){
      float lum=dot(C,vec3(.299,.587,.114));
      float isLight=clamp((lum-.54)/.41,0.,1.);
      if(species==1){
        baseC=mix(coatA,coatB,isLight);
        if(pattern==1&&bodyPart==1&&rest.z>.02&&abs(rest.x)<.15){
          float saddle=smoothstep(.01,.07,rest.z-.08*abs(rest.x));
          baseC=mix(baseC,coatC,saddle*.88);
        }
      }else if(pattern==1){
        float stripe=.5+.5*sin(rest.x*58.+rest.y*16.+rest.z*24.);
        vec3 orange=mix(coatA,coatC,smoothstep(.55,.92,stripe)*.55);
        baseC=mix(orange,coatB,isLight*.72);
      }else if(pattern==2){
        float p1=sin(rest.x*19.+rest.y*15.+1.1)*cos(rest.z*17.-rest.y*11.);
        float p2=cos(rest.x*14.-rest.z*16.+2.3)*sin(rest.y*18.+rest.x*9.);
        baseC=coatB;
        if(p1>.18) baseC=coatA;
        if(p2>.24) baseC=coatC;
      }else if(pattern==3){
        float pt=(bodyPart>=3&&bodyPart<=4)||(bodyPart>=11&&bodyPart<=25)?1.:0.;
        if(bodyPart>=7&&bodyPart<=10) pt=smoothstep(-.02,-.10,rest.z)*.85;
        baseC=mix(coatB,coatA,pt);
      }else if(pattern==4){
        baseC=mix(coatA,coatB,isLight);
      }else if(pattern==5){
        baseC=mix(coatC,coatB,.65+.35*isLight);
      }else if(pattern==6){
        baseC=mix(coatC,coatA,.55+.45*isLight);
      }
      if(kind==6){
        float pinkEar=clamp((C.r-C.b-.16)*2.8,0.,1.);
        baseC=mix(baseC,C,pinkEar);
      }
    }
    vec3 rgb=baseC*light+vec3(.035,.03,.022)*rim;
    rgb*=.83+.17*smoothstep(.0,.16,P.z-footZ);
    if(kind==5&&species==1){
      // Sculpted canine face: urajiro cheeks/muzzle, eyebrow pips, glossy dark nose, smile & eyes.
      vec2 f=rest.yz*1000.;
      float x=abs(f.x),y=f.y,front=smoothstep(.03,.085,rest.x);
      float muzzleWhite=1.-smoothstep(-16.,38.,y-0.25*x);
      float cheekWhite=exp(-dot((vec2(x,y)-vec2(62.,-30.))/vec2(52.,36.),(vec2(x,y)-vec2(62.,-30.))/vec2(52.,36.)));
      float pip=exp(-dot((vec2(x,y)-vec2(40.,36.))/vec2(14.,10.),(vec2(x,y)-vec2(40.,36.))/vec2(14.,10.)));
      float blaze=pattern==3?(1.-smoothstep(8.,22.,x))*(1.-smoothstep(55.,95.,y)):0.;
      float white=clamp(max(max(muzzleWhite,cheekWhite*.85),max(pip*.85,blaze)),0.,1.)*front;
      vec3 fur=mix(coatA,coatB,white);
      if(pattern==4) fur=mix(coatA,coatB,white*.4);
      rgb=fur*light+vec3(.035,.03,.024)*rim;
      if(rest.x>.04){
        float aa=clamp(fwidth(y)*.56,.52,2.7);
        // Glossy wet dark canine nose at snout tip
        float nz=(y+22.)/14.;
        float nose=length(vec2(x/(17.5+clamp(nz,-1.,1.)*4.5),nz));
        vec3 noseCol=vec3(.085,.072,.078)*(.75+.25*light)+vec3(.32,.3,.34)*exp(-dot((f-vec2(4.,-17.))/vec2(6.,3.5),(f-vec2(4.,-17.))/vec2(6.,3.5)));
        rgb=mix(rgb,noseCol,front*(1.-smoothstep(.92-aa*.08,1.04+aa*.08,nose)));
        // Happy smile & small pink tongue
        float lip=length(vec2(x-16.,(y+46.)*1.25));
        float mouth=abs(lip-15.);
        float stroke=(1.-smoothstep(1.4-aa,1.9+aa,mouth))*(1.-smoothstep(-48.,-42.,y));
        stroke=max(stroke,1.-smoothstep(1.3-aa,1.9+aa,length(vec2(x,y-clamp(y,-48.,-30.)))));
        rgb=mix(rgb,vec3(.18,.12,.12),stroke*front);
        float tongue=length(vec2(x/10.5,(y+56.)/9.5));
        rgb=mix(rgb,vec3(.96,.48,.52)*light,front*(1.-smoothstep(.88,1.04,tongue)));
        // Warm canine eyes
        vec2 q=vec2((x-48.)/19.5,(y-10.)/19.5);
        float openness=1.-blink;
        float h=.09+.91*openness;
        vec2 eyeUV=vec2(q.x,q.y/h);
        float d=length(eyeUV);
        float edge=clamp(fwidth(d)*.6,.024,.35);
        float border=1.-smoothstep(1.-edge,1.+edge,d);
        vec2 g=vec2(sign(f.x)*q.x,q.y)-gaze;
        vec3 irisCol=mix(eyeTint,vec3(.08,.06,.06),smoothstep(-.4,.5,length(g)));
        float spot=length((g-vec2(.28,.34))/.22);
        irisCol=mix(irisCol,vec3(1.,.99,.96),1.-smoothstep(.75,1.08,spot));
        rgb=mix(rgb,irisCol,border*front*smoothstep(.15,.65,openness));
      }
    } else if(kind==5){
      vec2 f=rest.yz*1000.;
      float x=abs(f.x),y=f.y,front=smoothstep(.036,.084,rest.x);
      float blaze=10.+27.*(1.-smoothstep(-26.,64.,y))+6.*sin(y*.045+.38);
      float bridge=(1.-smoothstep(blaze-3.,blaze+3.,abs(f.x-3.*sin(y*.06))))*(1.-smoothstep(70.,98.,y));
      float line=-23.-11.*exp(-pow(abs(x-61.)/31.,2.))+13.*smoothstep(78.,144.,x)+2.1*sin(f.x*.062);
      float white=max(1.-smoothstep(line-3.2,line+3.2,y),front*bridge);
      vec3 cap=mix(coatA,coatC,smoothstep(-65.,130.,y));
      if(pattern==1){
        float st=.5+.5*sin(x*.14+y*.06);
        cap=mix(coatA,coatC,smoothstep(.5,.9,st)*.6);
      }else if(pattern==2){
        cap=f.x>6.?coatA:coatC;
      }else if(pattern==3){
        float mask=exp(-dot((vec2(x,y)-vec2(0.,-12.))/vec2(78.,52.),(vec2(x,y)-vec2(0.,-12.))/vec2(78.,52.)));
        cap=mix(coatB,coatA,mask);
        white=0.;
      }else if(pattern==5||pattern==6){
        white=0.;
      }
      float stripe=(1.-smoothstep(2.,12.,abs(x-46.-.21*y)))*smoothstep(47.,92.,y);
      cap*=1.-.071*stripe;
      vec3 cream=coatB;
      rgb=mix(cap,cream,white)*light+vec3(.04,.033,.03)*rim;
      if(rest.x>.038){
        vec2 cheek=(vec2(x,y)-vec2(85.,-43.))/vec2(24.,12.5);
        rgb=mix(rgb,vec3(1.,.658,.636),.56*exp(-dot(cheek,cheek))*front);
        float lip=length(vec2(x-12.,(y+41.)*1.25));
        float mouth=abs(lip-12.);
        float whisk=min(length(vec2(x-40.,y+39.)),min(length(vec2(x-51.,y+43.)),length(vec2(x-43.,y+50.))));
        float aa=clamp(fwidth(y)*.56,.52,2.7);
        float stroke=(1.-smoothstep(1.3-aa,1.65+aa,mouth))*(1.-smoothstep(-43.,-40.,y));
        stroke=max(stroke,1.-smoothstep(1.25-aa,1.65+aa,length(vec2(x,y-clamp(y,-43.,-32.)))));
        rgb=mix(rgb,vec3(.294,.197,.194),stroke*front);
        rgb=mix(rgb,vec3(.628,.517,.476),front*.7*(1.-smoothstep(1.25-aa,1.73+aa,whisk)));
        float nz=(y+27.8)/8.4;
        float nose=length(vec2(x/(10.9+clamp(nz,-1.,1.)*4.8),nz));
        vec3 rose=mix(vec3(.706,.318,.337),vec3(1.,.663,.616),smoothstep(-.93,.76,nz));
        rose+=.22*exp(-dot((f-vec2(3.,-24.))/vec2(4.4,2.4),(f-vec2(3.,-24.))/vec2(4.4,2.4)));
        rgb=mix(rgb,rose*mix(.87,1.,light),front*(1.-smoothstep(.96-aa*.094,1.02+aa*.094,nose)));
        vec2 q=vec2((x-57.)/23.6,(y-.45)/23.8);
        float openness=1.-blink;
        float bend=blink*(.16-.42*q.x*q.x);
        float h=.073+.927*openness;
        vec2 eyeUV=vec2(q.x,(q.y-bend)/h);
        float d=length(eyeUV);
        float edge=clamp(fwidth(d)*.61,.024,.36);
        float border=1.-smoothstep(1.-edge,1.+edge,d);
        vec3 ink=vec3(.175,.134,.152);
        vec2 g=vec2(sign(f.x)*q.x,q.y)-gaze;
        g.x+=sign(f.x)*.046;
        float pupil=length(g/vec2(.666,.727))/(1.+.153*(1.-lightLevel));
        vec3 glass=mix(eyeTint,eyeTint*.38,smoothstep(-.89,.31,q.y));
        float center=1.-smoothstep(.955-edge,1.+edge,pupil);
        glass=mix(glass,mix(vec3(.196,.139,.144),vec3(.093,.082,.116),smoothstep(-.67,.15,q.y)),center);
        glass+=vec3(.096,.108,.151)*smoothstep(.03,.79,q.y);
        float spot=length((g-vec2(.268,.356))/vec2(.192,.202));
        float spark=length((g-vec2(-.324,-.31))/.079);
        glass=mix(glass,vec3(1.,.997,.958),1.-smoothstep(.83,1.12,spot));
        glass=mix(glass,vec3(1.,.968,.875),1.-smoothstep(.68,1.26,spark));
        float iris=(1.-smoothstep(.85-edge,.88+edge,d))*smoothstep(.19,.72,openness);
        rgb=mix(rgb,mix(ink,glass,iris),border*front);
      }
    }
    if(kind==0||kind==5||kind==6){
      vec2 root=vec2(rest.y*5.+rest.x*4.6,rest.z*4.-rest.x*2.);
      float velvet=texture(coat,root).r-.5;
      rgb*=1.+.064*velvet;
    }
    if(bodyPart==1){
      float collar=1.-smoothstep(.109,.202,distance(P,headPos));
      rgb*=1.-.174*collar;
      if(species==0&&pattern==0){
        vec2 tummy=vec2((rest.x+.023)/.13,rest.y/.075);
        float fluff=exp(-dot(tummy,tummy))*(1.-smoothstep(-.095,-.042,rest.z));
        rgb=mix(rgb,vec3(1.045,.877,.804)*light,fluff*.89);
      }
    }
    if(kind==9){
      vec3 b=normalize(rest);
      float winding=sin(10.*b.z+2.*b.y+1.4*b.x);
      vec3 yarn=species==1
        ? mix(vec3(.68,.88,.18),vec3(.96,.98,.92),smoothstep(.76,.88,abs(sin(4.*b.x+4.*b.y))))
        : mix(vec3(.845,.27,.202),vec3(1.,.746,.36),smoothstep(-.17,.1,winding));
      rgb=yarn*(light+.055*sin(88.*b.z+17.*b.y+12.*b.x))*(.65+.35*smoothstep(.0,.036,P.z-footZ));
    }
    if(bodyPart>=7&&bodyPart<=10&&kind==0)rgb*=1.-.074*smoothstep(-.086,.018,rest.z);
    if(kind==7){
      float gloss=pow(max(0.,dot(n,normalize(key+eye))),21.);
      float rimTint=1.-smoothstep(.18,.94,-dir.z);
      rgb=mix(C,vec3(.662,.328,.299),rimTint*.68)*(.49+.54*dif)+vec3(.167,.132,.122)*gloss;
    }
    if(kind==8){
      rgb=C*(.65+.49*dif)+vec3(.55)*pow(max(0.,dot(n,normalize(key+eye))),27.);
      rgb*=.73+.27*smoothstep(.0,.0017,abs(rest.z-.035));
    }
    if(kind==3)rgb=mix(C,rgb,.52);
    col=vec4(rgb*mix(vec3(.396,.43,.536),vec3(1.026,1.012,1.),lightLevel),1.);
  }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    const u = Object.fromEntries(
      'bones rightV upV eyeV origin petOrigin petScale indoors toy shift mirror lightLevel air footZ coat blink soles gaze headPos ball resting plumeShadow coatA coatB coatC eyeTint pattern species'
        .split(' ')
        .map((k) => [k, gl.getUniformLocation(program, k)]),
    );
    const atlas = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, catAtlas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.activeTexture(gl.TEXTURE0);
    function uploadMesh(m) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, m.vertices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW);
      [0, 3, 6, 9, 10].forEach((start, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, i === 3 ? 1 : 3, gl.FLOAT, false, 52, start * 4);
      });
      gl.bindVertexArray(null);
      return { vao, mesh: m };
    }
    shared = {
      program,
      u,
      cat: uploadMesh(catMeshData),
      dog: dogMeshData ? uploadMesh(dogMeshData) : null,
    };
    petGlCache.set(gl, shared);
  }
  const { program, u } = shared;
  const { cos, sin } = Math;
  const transforms = new Float32Array(27 * 16),
    soles = new Float32Array(12),
    plumeShadow = new Float32Array(15);
  const point = (j, x = 0, y = 0, z = 0) => {
    let i = j * 16,
      m = transforms;
    return [0, 1, 2].map((k) => m[i + 12 + k] + m[i + k] * x + m[i + 4 + k] * y + m[i + 8 + k] * z);
  };
  function bone(i, parent, x, y, z, a = 0, b = 0, r = 0, sx = 1, sy = 1, sz = 1) {
    const ca = cos(a),
      sa = sin(a),
      cb = cos(b),
      sb = sin(b),
      cr = cos(r),
      sr = sin(r);
    const local = [
      ca * cb,
      sa * cb,
      sb,
      -sa * cr - ca * sb * sr,
      ca * cr - sa * sb * sr,
      cb * sr,
      sa * sr - ca * sb * cr,
      -ca * sr - sa * sb * cr,
      cb * cr,
    ];
    const v = transforms,
      base = parent * 16,
      idx = i * 16,
      sc = [sx, sy, sz];
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) {
        let t = 3 * j;
        v[idx + 4 * j + k] =
          sc[j] *
          (parent < 0
            ? local[t + k]
            : v[base + k] * local[t] +
              v[base + 4 + k] * local[t + 1] +
              v[base + 8 + k] * local[t + 2]);
      }
    v.set(parent < 0 ? [x, y, z] : point(parent, x, y, z), idx + 12);
    v[idx + 15] = 1;
  }
  const clamp = (x) => Math.min(1, Math.max(0, x));
  let query = null,
    visible = false,
    projected = [],
    detail = false,
    distant = false;
  function pose(s, camera) {
    const { x, y, z, ground, air } = s.p,
      { t, stride, action, elapsed, heading, focus } = s;
    const held = s.coopHeld || 0,
      run = s.run,
      coopPaw = s.coopPaw || 0,
      reach = coopPaw * (1 - held);
    const ease = (x) => x * x * (3 - 2 * x);
    const pulse = (d) => ease(clamp(elapsed * 4.4)) * ease(clamp((d - elapsed) * 3.55));
    const m = s.mood,
      weight = (k) => (m.kind === k ? m.weight : 0);
    const sleep = weight('sleep'),
      roll = weight('roll'),
      ball = weight('play'),
      rest = sleep + roll;
    const phaseLife = m.seed + m.rate * m.age;
    const supine = ease(clamp((roll - 0.19) / 0.81));
    const still = 1 - sleep,
      slumber = sin(phaseLife * 1.76),
      rollSide = m.side;
    const kick = Math.pow(Math.max(0, sin(2.42 * phaseLife)), 2);
    const tumble = rollSide * supine * (2.87 + 0.166 * sin(phaseLife * 2.91) + 0.16 * kick);
    const dash = ease(clamp((s.p.speed - 1.48) / 1.52)) * run;
    const wind = sin(stride),
      gallop = sin(stride + 0.7);
    const hunch = ball * (0.55 + 0.45 * cos(phaseLife * 4.3)),
      bat = ball * Math.abs(m.bat);
    const pet = action === 'pet' ? pulse(1.96) : 0,
      wave = Math.max(action === 'paw' ? pulse(1.68) : 0, coopPaw),
      play = action === 'toy' ? pulse(4.65) : 0;
    const phase = 5.15 * elapsed - 1;
    const hop = play * Math.pow(Math.max(0, sin(phase)), 1.18);
    const gather = play * Math.pow(Math.max(0, cos(phase + 0.52)), 5);
    const breath = 0.003 * sin(3 * t) * still + 0.0036 * sleep * slumber,
      bounce = 0.011 * run * sin(stride * 2 - 0.4) + 0.006 * run;
    const foot = z - ground + 0.145 * hop;
    bone(0, -1, x, y, ground + 0.0024, heading);
    const lift = foot + bounce + breath - 0.019 * gather + dash * (0.009 + 0.012 * gallop);
    // Bone 5 is a moving spine pivot; feet and pads roll around it, while the
    // head lags behind the shoulders and the shadow stays on the floor.
    const trunk =
      0.169 +
      lift -
      0.061 * sleep -
      0.056 * roll +
      0.021 * supine -
      0.025 * hunch +
      0.022 * m.stretch;
    bone(5, 0, 0, 0, trunk, 0, 0, tumble);
    const size = ball > 0.001 ? ease(clamp(ball * 1.7)) : 0;
    bone(6, 0, m.ballX, m.ballY, m.ballZ * size, 0, 0, -m.spin, size, size, size);
    transforms[6 * 16 + 15] = size > 0 ? 1 : 0;
    s.resting = rest;
    s.ballSize = size;

    bone(
      1,
      5,
      0.012 * bat - 0.044 * reach,
      ball * 0.011 * sin(phaseLife * 13),
      0.054 * reach,
      ball * 0.077 * sin(phaseLife * 12),
      0.54 * reach + 0.049 * run * cos(stride * 2) +
        0.154 * hop -
        0.095 * hunch +
        dash * 0.077 * wind -
        0.154 * m.stretch,
      0,
      1 + 0.032 * run * sin(stride * 2) - 0.038 * gather + 0.056 * dash * wind - 0.061 * sleep,
      1 + 0.031 * gather + 0.068 * sleep + 0.016 * sleep * slumber,
      1 +
        0.012 * sin(3 * t) * still -
        0.043 * gather -
        0.094 * sleep +
        0.022 * sleep * slumber -
        0.048 * roll,
    );
    const toyY = 0.171 * sin(3.1 * elapsed) * play + s.aimX * 0.186 * play;
    const toyZ = 0.382 + 0.072 * sin(5.15 * elapsed - 0.72) + s.aimY * 0.14 + 0.44 * (1 - play);
    bone(
      26,
      0,
      0.396 + 0.043 * sin(elapsed * 3),
      toyY,
      toyZ,
      0,
      0.18 * sin(elapsed * 3),
      0.18 * cos(elapsed * 4),
    );
    let yaw = 0.17 * sin(t * 1.81) * (1 - run) + 0.046 * sin(stride) * run,
      pitch = 0.026 * sin(t * 2.7) + 0.035 * (1 - run);
    yaw += (1 - run) * m.look * 0.76;
    pitch += (1 - run) * m.tilt * 0.72;
    const attention = s.attention;
    yaw += (0.805 + s.watch + 0.188 * s.aimX + 0.035 * sin(t * 2.05) - yaw) * attention;
    pitch += (0.264 + 0.098 * s.aimY + 0.026 * sin(2 * t) + s.lookup - pitch) * attention;
    yaw =
      yaw * (1 - play) + play * Math.atan2(toyY, 0.225) + pet * 0.17 * sin(6 * elapsed) - wave * 0.1;
    pitch =
      pitch * (1 - play) +
      play * Math.atan2(toyZ - 0.26 - 0.1 * hop, 0.23) +
      pet * 0.16 +
      wave * 0.08;
    const shake = 0.044 * sin(phaseLife * 3.2);
    yaw =
      yaw * (1 - rest - ball) +
      sleep * (m.side * 0.35 + shake * 0.4) +
      roll * (m.side * 0.14 + shake) +
      ball * Math.atan2(m.ballY, 0.166);
    pitch =
      pitch * (1 - rest - ball) +
      sleep * (-0.071 + 0.022 * slumber) +
      roll * (1.19 * supine + 0.05 * sin(phaseLife * 2.26)) +
      ball * (-0.435 + 0.152 * m.drive);
    bone(
      2,
      0,
      0.153 - 0.145 * reach + 0.017 * sleep + 0.039 * roll + 0.013 * bat,
      (0.006 * sin(t * 1.8) - wave * 0.027) * (1 - rest) +
        0.024 * m.side * sleep - 0.038 * reach +
        0.025 * sin(tumble) +
        0.146 * ball * m.ballY,
      0.268 +
        0.088 * reach +
        lift +
        0.007 * run * cos(stride * 2) +
        0.011 * pet +
        0.023 * hop -
        0.111 * sleep -
        0.018 * m.stretch -
        0.103 * roll +
        0.026 * sin(tumble) ** 2 -
        0.04 * ball -
        0.02 * hunch -
        0.027 * dash,
      yaw,
      pitch,
      (0.069 * sin(t * 2.2) + pet * 0.211 * sin(elapsed * 5.9) + wave * 0.18) * (1 - rest) +
        sleep * m.side * 0.25 +
        rollSide * supine * (2.58 + 0.12 * sin(phaseLife * 2.37)),
    );
    s.blink = Math.max(
      m.blink,
      pet,
      ease(clamp(sleep * 1.47)),
      m.dozy ? ease(clamp(roll * 1.32)) : 0,
    );
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1;
      bone(
        3 + j,
        2,
        0,
        0,
        0,
        0,
        -0.06 * pet,
        side *
          (-0.11 * pet -
            0.095 * sleep +
            0.12 * dash +
            0.105 * Math.pow(Math.max(0, sin((2.92 - 1.35 * sleep) * t + j + m.seed)), 26)),
      );
    }
    for (let j = 0; j < 4; j++) {
      const side = j % 2 === 0 ? -1 : 1,
        front = j < 2,
        f = stride + (j === 1 || j === 2 ? Math.PI : 0);
      const paw = front ? (j === 1 ? wave : 0) + hop * (side * toyY > 0 ? 1 : 0.43) : 0;
      // At full extension the left pad meets the palm 17 cm forward and
      // 32 cm above the paw base. Keep the click-to-wave gesture independent.
      const five = j === 1 ? reach : 0;
      const swing =
        held * (front ? 0.13 : -0.22) * (1 - paw) +
        run * 0.53 * sin(f) * (1 - air) +
        air * (front ? 0.54 : -0.62) -
        (front ? 0 : hop * (0.48 + 0.24 * cos(phase) + 0.083 * side)) +
        paw * 1.84 + five * 0.23 + (paw - (j === 1 ? coopPaw : 0)) * 0.095 * sin(elapsed * 10);
      // Tuck the front legs before turning over, then show the soles and
      // alternately stretch the hind legs. A gallop pairs the front feet.
      const kickWave = sin(phaseLife * 8.15 + j * 2.22) * kick;
      const stretch = front ? 0.15 + 0.15 * kickWave : -0.39 + 0.34 * kickWave;
      const slap = front && side * m.swat * (m.bat >= 0 ? 1 : -1) > 0 ? bat : 0;
      const footSwing =
        swing * (1 - dash) + dash * (front ? 1 : -1) * 0.79 * sin(stride + 0.38 * side);
      const crouch = rest - supine;
      bone(
        7 + j,
        5,
        (front ? 0.122 : -0.145) - 0.041 * five +
          0.023 * run * sin(f) +
          0.008 * slap +
          (front ? 0.029 : -0.014) * m.stretch +
          (front ? -0.023 : 0.032) * crouch +
          (front ? -0.042 : 0.024) * supine,
        side *
          (0.067 + 0.037 * (paw - five) + 0.013 * slap + 0.018 * crouch + (front ? -0.006 : 0.014) * supine),
        0.1235 +
          foot +
          run * 0.031 * Math.max(0, cos(f)) +
          0.034 * paw + 0.086 * five -
          trunk -
          0.036 * crouch -
          0.032 * supine -
          0.012 * slap,
        paw * side * 0.694 - 1.26 * five + side * supine * (front ? 0.25 : 0.35),
        footSwing * (1 - rest) +
          crouch * (front ? 1.07 : 0.84) +
          supine * stretch +
          slap * 1.03 +
          (front ? 0.456 : -0.32) * m.stretch,
        (paw - five) * side * 0.24 +
          supine * side * ((front ? 0.19 : 0.43) + 0.133 * kickWave) +
          slap * side * 0.27,
      );
      soles.set(point(7 + j, 0.014, 0, -0.126), 3 * j);
    }
    poseCatTail(s, lift, play, hop, bone);
    if (rest) for (let i = 0; i < 5; i++) plumeShadow.set(point(13 + i * 3), i * 3);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const { right, up, eye, origin, shift, w, h, inside } = camera;
    projected = [2, 1, 11, 14, 17, 20, 23, 25].map((j, i) => {
      const q = point(j).map((v, k) => v - origin[k]);
      const d = inside ? -dot(q, eye) : 1;
      if (d <= 0.045) return null;
      const r = Math.max(
        inside ? 8 : 12,
        ((i === 0 ? 0.146 : i === 1 ? 0.166 : 0.072) * Math.hypot(...right) * w) / (2 * d),
      );
      return {
        x: (1 + dot(q, right) / d + (inside ? 0 : shift[0])) * w * 0.5,
        y: (1 - dot(q, up) / d - (inside ? 0 : shift[1])) * h * 0.5,
        r,
      };
    });
    detail = focus || projected[0]?.r > 26;
    distant = !focus && projected[0]?.r < 16;
    return projected;
  }
  function draw(s, camera, mode, houseProgram) {
    const { origin, right, up, eye, inside, shift, w, h } = camera;
    if (mode === 1 && query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      visible = !!gl.getQueryParameter(query, gl.QUERY_RESULT);
      gl.deleteQuery(query);
      query = null;
    }
    if (
      mode === 1 &&
      !projected.some(
        (p) => p && p.x >= -p.r * 2 && p.x < w + p.r * 2 && p.y >= -p.r * 2 && p.y < h + p.r * 2,
      )
    ) {
      visible = false;
      return;
    }
    const bundle = s.species === 'dog' && shared.dog ? shared.dog : shared.cat;
    const { vao, mesh } = bundle;
    const ap = s.appearance || {
      speciesId: s.species === 'dog' ? 1 : 0,
      pattern: 0,
      coatA: [0.488, 0.474, 0.53],
      coatB: [1.0, 0.975, 0.929],
      coatC: [0.658, 0.64, 0.68],
      eye: [0.72, 0.786, 0.484],
      scale: 1,
    };
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.disable(gl.CULL_FACE);
    gl.depthRange(0, 1);
    gl.uniform3fv(u.petOrigin, [s.p.x, s.p.y, s.p.z]);
    gl.uniform1f(u.petScale, ap.scale || 1);
    gl.uniform3fv(u.coatA, ap.coatA);
    gl.uniform3fv(u.coatB, ap.coatB);
    gl.uniform3fv(u.coatC, ap.coatC);
    gl.uniform3fv(u.eyeTint, ap.eye);
    gl.uniform1i(u.pattern, ap.pattern || 0);
    gl.uniform1i(u.species, ap.speciesId || 0);
    gl.uniform3fv(u.headPos, transforms, 44, 3);
    gl.uniform3fv(u.soles, soles);
    gl.uniform4f(u.ball, transforms[108], transforms[109], transforms[110], s.ballSize);
    gl.uniform1f(u.resting, s.resting);
    if (s.resting) gl.uniform3fv(u.plumeShadow, plumeShadow);
    gl.uniform2f(
      u.gaze,
      (s.focus ? s.aimX : 0) * 0.136 + 0.014 * sin(1.78 * s.t),
      (s.focus ? s.aimY : 0) * 0.118,
    );
    gl.uniform1i(u.coat, 2);
    gl.uniform1f(u.blink, s.blink);
    gl.uniformMatrix4fv(u.bones, false, transforms);
    gl.uniform3fv(u.origin, origin);
    gl.uniform3fv(u.eyeV, eye);
    gl.uniform3fv(u.rightV, right);
    gl.uniform3fv(u.upV, up);
    gl.uniform2fv(u.shift, shift);
    gl.uniform1i(u.indoors, inside);
    gl.uniform1i(u.toy, s.action === 'toy' && s.elapsed >= 0 && s.elapsed < 4.65);
    gl.uniform1f(u.mirror, mode);
    gl.uniform1f(u.lightLevel, s.light);
    gl.uniform1f(u.footZ, s.p.z);
    gl.uniform1f(
      u.air,
      clamp((Math.min(soles[2], soles[5], soles[8], soles[11]) - s.p.ground) * 5.8),
    );
    if (mode === 1) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.drawElements(gl.TRIANGLES, mesh.shadow, gl.UNSIGNED_INT, 0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    const ask = mode === 1 && !query;
    if (ask) {
      query = gl.createQuery();
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, query);
    }
    if (distant) gl.drawElements(gl.TRIANGLES, mesh.far, gl.UNSIGNED_INT, mesh.farOffset * 4);
    else
      gl.drawElements(
        gl.TRIANGLES,
        detail && mode === 1 ? mesh.full : mesh.body,
        gl.UNSIGNED_INT,
        mesh.shadow * 4,
      );
    if (ask) gl.endQuery(gl.ANY_SAMPLES_PASSED);
    gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    gl.useProgram(houseProgram);
  }
  return {
    pose,
    draw,
    get visible() {
      return visible;
    },
  };
}
