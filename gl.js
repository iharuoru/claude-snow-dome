'use strict';
// Small WebGL2 renderer: the film's flat paint + ink outline look, drawn live.
// Passes: shadow map -> paint + ids -> ambient occlusion -> ink, floor, glass.
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const mix3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
// 3x4 row-major matrices
const Mat = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
  mul(a, b) {
    const o = new Array(12);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++)
      o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
    return o;
  },
  T: (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z],
  S: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0],
  Rz(a) { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; },
};
const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm(a) { const l = Math.hypot(...a) || 1; return a.map(x => x / l); },
};

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`;
const SHADOW_FN = `
uniform mat4 uLVP; uniform sampler2DShadow uSh;
const vec2 PO[8]=vec2[8](vec2(-.7,.1),vec2(.3,-.8),vec2(.6,.45),vec2(-.25,.75),vec2(-.45,-.55),vec2(.85,-.2),vec2(.05,.2),vec2(-.95,-.15));
float lit(vec3 P,float r){vec3 c=(uLVP*vec4(P,1.)).xyz*.5+.5;if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.))))return 1.;
 c.z-=.0012;ivec2 g=ivec2(gl_FragCoord.xy)&3;float a=float(g.x+g.y*4)*.3927;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));float s=0.;
 for(int i=0;i<8;i++)s+=texture(uSh,vec3(c.xy+R*PO[i]*r,c.z));return s*.125;}
`;
const OCT = `
vec2 enc(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);vec2 p=n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.);return p*.5+.5;}
vec3 dec(vec2 e){e=e*2.-1.;vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.);return normalize(n);}
`;
const VS_MESH = HEAD + `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;
uniform vec4 uM[3];uniform mat4 uVP;uniform float uFem;uniform sampler2D uDisp;
out vec3 vP,vN,vB;out vec2 vU;
vec2 at(ivec2 i){return texelFetch(uDisp,i,0).rg;}
void main(){vec3 p=aP;
 if(uFem>0.&&aU.x>=0.&&aU.x<=1.){vec2 s=vec2(textureSize(uDisp,0)-1),q=clamp(aU,0.,1.)*s;ivec2 i=min(ivec2(q),ivec2(s)-1);vec2 f=q-vec2(i);
  vec2 d=mix(mix(at(i),at(i+ivec2(1,0)),f.x),mix(at(i+ivec2(0,1)),at(i+ivec2(1,1)),f.x),f.y);p.xz+=d*uFem;}
 vec4 q=vec4(p,1.);vP=vec3(dot(uM[0],q),dot(uM[1],q),dot(uM[2],q));
 vec3 a=uM[0].xyz,b=uM[1].xyz,c=uM[2].xyz;vN=vec3(dot(cross(b,c),aN),dot(cross(c,a),aN),dot(cross(a,b),aN));
 int k=gl_VertexID%3;vB=vec3(k==0,k==1,k==2);vU=aU;gl_Position=uVP*vec4(vP,1.);}`;
const FS_SHADOW = HEAD + `void main(){}`;
const FS_MESH = HEAD + SHADOW_FN + OCT + `
in vec3 vP,vN,vB;in vec2 vU;layout(location=0) out vec4 oC;layout(location=1) out vec4 oN;
uniform vec3 uEye,uSun,uSunC,uSky,uGnd,uCol,uEmi;uniform float uSpec,uSnow,uSoft,uSel,uHeat;uniform int uFlags,uId,uMode,uHasTex,uNpl;uniform vec4 uPl[6];uniform vec3 uPlC[6];
uniform sampler2D uTex,uStress;
vec3 heat(float v){v=clamp(v,0.,1.)*3.;vec3 a=vec3(.87,.79,.65),b=vec3(.93,.60,.13),c=vec3(.86,.17,.04),d=vec3(.50,.012,.026);return v<1.?mix(a,b,v):v<2.?mix(b,c,v-1.):mix(c,d,v-2.);}
void main(){vec3 V=normalize(vP-uEye),n=normalize(vN);if(dot(n,V)>0.)n=-n;vec3 al=uCol;
 if(uHasTex==1&&vU.x>=0.)al=pow(texture(uTex,vU).rgb,vec3(2.2));
 if(uHeat>0.&&vU.x>=0.)al=mix(al,heat(texture(uStress,vU).r),uHeat);
 if((uFlags&1)!=0&&uSnow>0.){float z=.5+.5*sin(vP.x*19.+2.*sin(vP.y*13.))*sin(vP.y*17.+2.*sin(vP.x*11.+vP.z*9.));float th=1.06-.72*uSnow+.16*(z-.3)*(1.-.6*uSnow);al=mix(al,vec3(.86,.90,.95),smoothstep(th,th+.04,n.z));}
 float nl=max(dot(n,uSun),0.);float s=nl>0.?lit(vP+n*.012,uSoft):0.;float df=nl*s;
 vec3 c;
 if(uMode==0){vec3 L=mix(uGnd,uSky,n.z*.5+.5)+uSunC*df;
  for(int i=0;i<uNpl;i++){vec3 e=uPl[i].xyz-vP;float r2=dot(e,e),k=uPl[i].w*uPl[i].w,at=k/(k+r2);L+=uPlC[i]*at*at*max(0.,dot(e,n)/sqrt(r2+1e-6)*.7+.3);}
  float h=pow(max(dot(n,normalize(uSun-V)),0.),48.)*s*uSpec,f=max(0.,1.+dot(n,V));f=f*f*f*uSpec*.35;
  c=al*L+h*uSunC*(.5+.5*al)+f*uSky*(.4+.6*al)+uEmi;}
 else{vec3 w=fwidth(vB),b=smoothstep(vec3(0.),w*1.15,vB);float e=1.-min(b.x,min(b.y,b.z));float sh=.70+.30*(n.z*.5+.5)-.16*(1.-s)*step(0.,dot(n,uSun));
  if(uMode==1)c=mix(mix(al,vec3(1.),.55)*sh,al*.16+vec3(.0,.004,.012),e*.85);else c=mix(vec3(.83,.89,.98),vec3(.98),clamp(sh*1.6-.72,0.,1.));}
 c=mix(c,vec3(1.,.62,.06),uSel*.55);
 oC=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);oN=vec4(enc(n),float(uId)/255.,(uFlags&8)!=0?0.:1.);}`;
const VS_PT = HEAD + `
layout(location=0) in vec4 aS;layout(location=1) in vec4 aC;uniform mat4 uVP;uniform float uPx;uniform vec3 uOff;out vec4 vC;
void main(){gl_Position=uVP*vec4(aS.xyz+uOff,1.);gl_PointSize=aS.w*uPx/gl_Position.w;vC=aC;}`;
const FS_PT = HEAD + `in vec4 vC;uniform int uGlow;layout(location=0) out vec4 o;
void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;if(uGlow==1){float k=(1.-r);o=vec4(vC.rgb*k*k*k,0.);}else o=vec4(vC.rgb,0.);}`;
const VS_FULL = HEAD + `void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const RAY = `
uniform vec3 uEye,uF,uR,uU;uniform sampler2D tD,tN;uniform float uFloor;const float NEAR=.4,FAR=70.;
vec3 ray(vec2 uv){vec2 q=uv*2.-1.;return uF+uR*q.x+uU*q.y;}
float lz(float d){return NEAR*FAR/(FAR-d*(FAR-NEAR));}
float zAt(ivec2 t,vec2 uv){float d=texelFetch(tD,t,0).r;if(d<1.)return lz(d);float v=ray(uv).z;return v<-1e-4?min((uFloor-uEye.z)/v,1e4):1e4;}
`;
const FS_AO = HEAD + OCT + RAY + `uniform mat4 uVP;out vec4 o;
const vec3 D[12]=vec3[12](vec3(.5,.1,.3),vec3(-.4,.35,.5),vec3(.1,-.6,.35),vec3(-.7,-.2,.2),vec3(.25,.75,.25),vec3(.05,.05,.8),vec3(.8,-.4,.3),vec3(-.3,-.85,.3),vec3(-.15,.3,.2),vec3(.35,-.2,.6),vec3(-.9,.4,.25),vec3(.6,.6,.5));
void main(){ivec2 S=textureSize(tD,0),t=ivec2(gl_FragCoord.xy)*2;vec2 uv=(vec2(t)+.5)/vec2(S);float z=zAt(t,uv);if(z>60.){o=vec4(1.);return;}
 vec4 nd=texelFetch(tN,t,0);vec3 n=texelFetch(tD,t,0).r<1.?dec(nd.rg):vec3(0.,0.,1.);vec3 P=uEye+ray(uv)*z,tx=normalize(n.zxy-n*dot(n.zxy,n)),bt=cross(n,tx);
 ivec2 g=ivec2(gl_FragCoord.xy)&3;int h=(g.x*5+g.y*3)&15;float a=float(h)*.3927,ca=cos(a),sa=sin(a),R=.17*(.6+.05*float(h)),oc=0.;
 for(int i=0;i<12;i++){vec3 q=P+((D[i].x*ca-D[i].y*sa)*tx+(D[i].x*sa+D[i].y*ca)*bt+D[i].z*n)*R+n*.004;vec4 c=uVP*vec4(q,1.);vec2 u=c.xy/c.w*.5+.5;if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))continue;
  float dz=c.w-zAt(ivec2(u*vec2(S)),u);if(dz>.008)oc+=dz<R*1.6?1.:R*.56/dz;}
 o=vec4(vec3(max(.15,1.-oc/12.)),1.);}`;
const FS_BLUR = HEAD + `uniform sampler2D tA;out vec4 o;void main(){ivec2 S=textureSize(tA,0),t=ivec2(gl_FragCoord.xy);float s=0.;for(int j=-2;j<2;j++)for(int i=-2;i<2;i++)s+=texelFetch(tA,clamp(t+ivec2(i,j),ivec2(0),S-1),0).r;o=vec4(s/16.);}`;
const FS_OUT = HEAD + SHADOW_FN + OCT + RAY + `
uniform sampler2D tC,tA;uniform int uSS,uMode,uDome,uNpl;uniform vec4 uPl[6];uniform vec3 uPlC[6];uniform vec3 uBgT,uBgB,uInk,uDomeC,uDomeCol;uniform float uInkA,uShStr,uSoft,uExt,uDomeR,uDomeZ,uRefl,uAoS;uniform vec2 uShC;out vec4 o;
struct G{int id;float line;vec3 n;float z;};
G get(ivec2 t,ivec2 S){t=clamp(t,ivec2(0),S-1);vec4 a=texelFetch(tN,t,0);float d=texelFetch(tD,t,0).r;G g;g.id=d<1.?int(a.b*255.+.5):0;g.line=a.a;g.n=dec(a.rg);g.z=d<1.?lz(d):1e4;return g;}
bool edge(G a,G b){if(a.id!=b.id){if(a.id>0&&b.id>0&&a.line<.5&&b.line<.5)return false;if(a.id>0&&a.line<.5&&(b.id==0||a.z<b.z))return false;if(b.id>0&&b.line<.5&&(a.id==0||b.z<a.z))return false;return true;}
 if(a.id==0||a.line<.5)return false;return dot(a.n,b.n)<.62||abs(a.z-b.z)>.05+.004*a.z;}
void main(){ivec2 S=textureSize(tC,0);vec3 sum=vec3(0.);
 for(int j=0;j<2;j++)for(int i=0;i<2;i++){if(i>=uSS||j>=uSS)continue;ivec2 t=ivec2(gl_FragCoord.xy)*uSS+ivec2(i,j);vec2 uv=(vec2(t)+.5)/vec2(S);vec3 V=ray(uv);
  G g=get(t,S);vec4 c0=texelFetch(tC,t,0);float A=mix(1.,texture(tA,uv).r,uAoS);vec3 c;
  if(g.id==0){vec3 bg=mix(uBgB,uBgT,uv.y);c=bg;
   if(uMode==2){vec2 q=abs(fract(gl_FragCoord.xy/44.)-.5);float k=smoothstep(.475,.49,max(q.x,q.y));c=mix(bg,bg*vec3(.80,.90,.98),k*.7);}
   else if(V.z<-1e-4){float tt=(uFloor-uEye.z)/V.z;if(tt>0.&&tt<60.){vec3 P=uEye+tt*V;float s=(1.-lit(P,uSoft*1.6))*(1.-smoothstep(uExt*.75,uExt*.98,length(P.xy-uShC)))*uShStr,ad=1.-(1.-A)*.55;c*=(1.-s+s*vec3(.5,.55,.68))*ad;
    for(int l=0;l<uNpl;l++){vec3 e=uPl[l].xyz-P;float r2=dot(e,e),k=uPl[l].w*uPl[l].w,at=k/(k+r2);c+=bg*uPlC[l]*at*at*max(0.,e.z/sqrt(r2))*2.;}}}
   if(c0.a<.5)c=mix(c,pow(c0.rgb,vec3(2.2)),.95);}
  else{c=pow(c0.rgb,vec3(2.2));if(c0.a>.5)c*=A;}
  if(uInkA>0.&&c0.a>.5||g.id==0){bool e=edge(g,get(t+ivec2(1,0),S))||edge(g,get(t-ivec2(1,0),S))||edge(g,get(t+ivec2(0,1),S))||edge(g,get(t-ivec2(0,1),S));if(e)c=mix(c,uInk,uInkA);}
  if(uDome==1){vec3 dc=uDomeC-uEye;float a=dot(V,V),b=dot(V,dc),q=dot(dc,dc)-uDomeR*uDomeR,D=b*b-a*q;if(D>0.){D=sqrt(D);float vl=1./sqrt(a);
   for(int k=1;k>=0;k--){float tt=(b+(k==1?D:-D))/a;if(tt<.05)continue;vec3 P=uEye+tt*V;if(P.z<uDomeZ||tt>g.z)continue;vec3 n=(P-uDomeC)/uDomeR;float f=1.-abs(dot(n,V)*vl),rim=f*f*f*(k==1?.30:.62);c=mix(c,uDomeCol,rim+(k==1?0.:.025));
    if(k==0){vec3 R=reflect(V*vl,n),r=normalize(uR),u=normalize(uU);float cc=-dot(R,uF);if(cc>.05){float x=dot(R,r)/cc,y=dot(R,u)/cc,h=smoothstep(-.1,-.05,y)*(1.-smoothstep(1.25,1.3,y));
      float m=smoothstep(-1.22,-1.17,x)*(1.-smoothstep(-.98,-.93,x))*h+.8*smoothstep(-.86,-.81,x)*(1.-smoothstep(-.80,-.75,x))*h;c=mix(c,vec3(1.),m*uRefl);
      m=smoothstep(.75,.8,x)*(1.-smoothstep(1.,1.05,x))*smoothstep(-1.,-.95,y)*(1.-smoothstep(.1,.15,y));c=mix(c,vec3(1.),m*uRefl*.35);}
     c=mix(c,uInk,smoothstep(.90,.94,f)*uInkA*.8);}}}}
  sum+=clamp(c,0.,1.);}
 sum/=float(uSS*uSS);vec3 e=pow(sum,vec3(1./2.2));float d=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;o=vec4(e+d/255.,1.);}`;

class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.canvas = canvas; this.quality = 2;
    this.pMesh = this.prog(VS_MESH, FS_MESH); this.pShadow = this.prog(VS_MESH, FS_SHADOW); this.pPt = this.prog(VS_PT, FS_PT);
    this.pAO = this.prog(VS_FULL, FS_AO); this.pBlur = this.prog(VS_FULL, FS_BLUR); this.pOut = this.prog(VS_FULL, FS_OUT);
    this.empty = gl.createVertexArray();
    this.SM = 2048; this.shTex = this.tex(gl.DEPTH_COMPONENT24, this.SM, this.SM, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFB); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0); gl.drawBuffers([gl.NONE]);
    this.dummy = this.tex(gl.RGBA8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST, new Uint8Array([255, 255, 255, 255]));
    this.disp = this.tex(gl.RG32F, 2, 2, gl.RG, gl.FLOAT, gl.NEAREST, new Float32Array(8)); this.stress = this.tex(gl.R8, 1, 1, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR, new Uint8Array(1));
    this.ptBuf = gl.createBuffer(); this.ptVAO = gl.createVertexArray(); gl.bindVertexArray(this.ptVAO); gl.bindBuffer(gl.ARRAY_BUFFER, this.ptBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.bindVertexArray(null);
    this.w = 0;
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  tex(int, w, h, fmt, type, filter, data = null) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, fmt, type, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  imageTex(img) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }
  setFem(nx, ny, disp, stress) {
    const gl = this.gl; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.bindTexture(gl.TEXTURE_2D, this.disp); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, nx + 1, ny + 1, 0, gl.RG, gl.FLOAT, disp);
    gl.bindTexture(gl.TEXTURE_2D, this.stress); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, nx, ny, 0, gl.RED, gl.UNSIGNED_BYTE, stress);
  }
  /** data: Float32Array of position, normal, uv per vertex (three vertices per triangle) */
  mesh(data, n = data.length / 8, dyn = false) {
    const gl = this.gl, m = { vao: gl.createVertexArray(), buf: gl.createBuffer(), data, n }; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 8), dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, s, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, o); }); gl.bindVertexArray(null); return m;
  }
  update(m, data, n) { const gl = this.gl; m.data = data; m.n = n; gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 8), gl.DYNAMIC_DRAW); }
  resize() {
    const gl = this.gl, c = this.canvas, r = c.getBoundingClientRect(); let d = Math.min(devicePixelRatio || 1, this.quality > 0 ? 2 : 1);
    const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)); const ss = this.quality > 1 && w * h * 4 < 7.5e6 ? 2 : 1;
    if (w === this.w && h === this.h && ss === this.ss) return; this.w = w; this.h = h; this.ss = ss; c.width = w; c.height = h;
    const W = this.W = w * ss, H = this.H = h * ss, aw = W >> 1, ah = H >> 1; for (const t of this.rt || []) gl.deleteTexture(t);
    this.tC = this.tex(gl.RGBA8, W, H, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST); this.tN = this.tex(gl.RGBA8, W, H, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST); this.tD = this.tex(gl.DEPTH_COMPONENT24, W, H, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    this.tA = this.tex(gl.RGBA8, aw, ah, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST); this.tB = this.tex(gl.RGBA8, aw, ah, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); this.aw = aw; this.ah = ah; this.rt = [this.tC, this.tN, this.tD, this.tA, this.tB];
    const fb = (t, k) => { this[k] = this[k] || gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this[k]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); };
    fb(this.tC, 'fbG'); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.tN, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tD, 0); fb(this.tA, 'fbA'); fb(this.tB, 'fbB');
  }
  bind(unit, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
  camera(eye, tgt, sh = [0, 0], fov = 26) {
    const f = V.norm(V.sub(tgt, eye)), r = V.norm(V.cross(f, Math.abs(f[2]) > .999 ? [0, 1, 0] : [0, 0, 1])), u = V.cross(r, f), ty = Math.tan(fov * Math.PI / 360), tx = ty * this.w / this.h, n = .4, q = 70;
    const a = (q + n) / (n - q), b = 2 * q * n / (n - q), row = (v, s) => [v[0] / s, v[1] / s, v[2] / s, -V.dot(v, eye) / s], R = row(r, tx), U = row(u, ty), Z = [-f[0], -f[1], -f[2], V.dot(f, eye)], m = new Float32Array(16);
    for (let c = 0; c < 4; c++) { m[c * 4] = R[c] - sh[0] * Z[c]; m[c * 4 + 1] = U[c] - sh[1] * Z[c]; m[c * 4 + 2] = a * Z[c] + (c === 3 ? b : 0); m[c * 4 + 3] = -Z[c]; }
    return this.cam = { eye, f, r, u, tx, ty, VP: m, sh, F: [0, 1, 2].map(i => f[i] - r[i] * tx * sh[0] - u[i] * ty * sh[1]) };
  }
  /** pixel (css) -> world ray */
  rayAt(x, y) { const c = this.cam, b = this.canvas.getBoundingClientRect(), px = (x - b.left) / b.width * 2 - 1, py = 1 - (y - b.top) / b.height * 2; return [0, 1, 2].map(i => c.F[i] + c.r[i] * c.tx * px + c.u[i] * c.ty * py); }
  /** world point -> css pixel on the page */
  project(p) { const m = this.cam.VP, b = this.canvas.getBoundingClientRect(), w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [b.left + ((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5) * b.width, b.top + (.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5) * b.height]; }
  pick(x, y) {
    const gl = this.gl, b = this.canvas.getBoundingClientRect(), px = Math.floor((x - b.left) / b.width * this.W), py = Math.floor((1 - (y - b.top) / b.height) * this.H), o = new Uint8Array(4), D = new Uint8Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbG); gl.readBuffer(gl.COLOR_ATTACHMENT1); let id = 0;
    for (const [dx, dy] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) { gl.readPixels(px + dx, py + dy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, o); if (o[2]) { id = o[2]; break; } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); return id;
  }
  draw(objs, e, mode) {
    this.resize(); const gl = this.gl, cam = this.cam, sd = V.norm(e.sun);
    let t0 = Math.abs(sd[2]) > .98 ? [1, 0, 0] : [0, 0, 1]; const sr = V.norm(V.cross(t0, sd)), su = V.cross(sd, sr), X = e.ext, L = new Float32Array(16), c = e.shC;
    [[sr, 1 / X], [su, 1 / X], [sd, -1 / (X * 1.6)]].forEach(([v, k], r) => { for (let i = 0; i < 3; i++) L[i * 4 + r] = v[i] * k; L[12 + r] = -V.dot(v, c) * k; }); L[15] = 1;
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LESS);
    const geom = (P, VP, shadow) => {
      gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, VP); this.bind(2, this.disp); gl.uniform1i(P.u.uDisp, 2);
      objs.forEach((o, i) => {
        if (shadow && o.f & 4) return; const m = o.mesh, cnt = o.n === undefined ? m.n : o.n; if (!cnt) return; gl.uniform4fv(P.u.uM, o.M); gl.uniform1f(P.u.uFem, o.fem || 0);
        if (!shadow) {
          gl.uniform3fv(P.u.uCol, o.c); gl.uniform3fv(P.u.uEmi, o.e || [0, 0, 0]); gl.uniform1f(P.u.uSpec, o.s || 0); gl.uniform1i(P.u.uFlags, o.f || 0); gl.uniform1i(P.u.uId, i + 1); gl.uniform1f(P.u.uSel, o.sel || 0); gl.uniform1f(P.u.uHeat, o.heat || 0);
          gl.uniform1i(P.u.uHasTex, o.tex ? 1 : 0); if (o.tex) this.bind(1, o.tex);
        }
        gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, o.first || 0, cnt);
      });
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFB); gl.viewport(0, 0, this.SM, this.SM); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); geom(this.pShadow, L, true); gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbG); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, this.W, this.H); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1]); gl.clearBufferfv(gl.COLOR, 1, [.5, .5, 0, 1]); gl.clear(gl.DEPTH_BUFFER_BIT);
    const light = P => {
      gl.useProgram(P.p); this.bind(0, this.shTex); gl.uniform1i(P.u.uSh, 0); gl.uniformMatrix4fv(P.u.uLVP, false, L); gl.uniform1f(P.u.uSoft, e.soft / this.SM); gl.uniform3fv(P.u.uEye, cam.eye);
      const n = Math.min(6, e.pl.length); gl.uniform1i(P.u.uNpl, n); if (n) { gl.uniform4fv(P.u.uPl, e.pl.slice(0, n).flatMap(l => [l[0], l[1], l[2], l[6]])); gl.uniform3fv(P.u.uPlC, e.pl.slice(0, n).flatMap(l => [l[3], l[4], l[5]])); }
    };
    let P = this.pMesh; light(P); this.bind(1, this.dummy); gl.uniform1i(P.u.uTex, 1); this.bind(3, this.stress); gl.uniform1i(P.u.uStress, 3);
    gl.uniform3fv(P.u.uSun, sd); gl.uniform3fv(P.u.uSunC, e.sunc); gl.uniform3fv(P.u.uSky, e.sky); gl.uniform3fv(P.u.uGnd, e.gnd); gl.uniform1f(P.u.uSnow, e.snow); gl.uniform1i(P.u.uMode, mode);
    geom(P, cam.VP, false);
    if (mode === 0 && (e.pts || e.glow)) {
      P = this.pPt; gl.useProgram(P.p); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]); gl.depthMask(false); gl.uniformMatrix4fv(P.u.uVP, false, cam.VP); gl.uniform1f(P.u.uPx, this.H / cam.ty); gl.bindVertexArray(this.ptVAO); gl.bindBuffer(gl.ARRAY_BUFFER, this.ptBuf);
      const go = (a, g, off) => { gl.uniform1i(P.u.uGlow, g); gl.uniform3fv(P.u.uOff, off); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, a.length / 8); };
      if (e.pts) go(e.pts, 0, e.ptOff || [0, 0, 0]); if (e.glow) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); go(e.glow, 1, [0, 0, 0]); gl.disable(gl.BLEND); }
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.depthMask(true);
    }
    gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST);
    const rays = P => { gl.uniform3fv(P.u.uEye, cam.eye); gl.uniform3fv(P.u.uF, cam.F); gl.uniform3fv(P.u.uR, cam.r.map(x => x * cam.tx)); gl.uniform3fv(P.u.uU, cam.u.map(x => x * cam.ty)); gl.uniform1f(P.u.uFloor, e.floor || 0); this.bind(4, this.tD); gl.uniform1i(P.u.tD, 4); this.bind(5, this.tN); gl.uniform1i(P.u.tN, 5); };
    const ao = this.quality > 0 && mode === 0;
    if (ao) {
      P = this.pAO; gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbA); gl.viewport(0, 0, this.aw, this.ah); rays(P); gl.uniformMatrix4fv(P.u.uVP, false, cam.VP); gl.drawArrays(gl.TRIANGLES, 0, 3);
      P = this.pBlur; gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbB); this.bind(6, this.tA); gl.uniform1i(P.u.tA, 6); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    P = this.pOut; light(P); rays(P); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); this.bind(7, this.tC); gl.uniform1i(P.u.tC, 7); this.bind(6, ao ? this.tB : this.dummy); gl.uniform1i(P.u.tA, 6);
    gl.uniform1i(P.u.uSS, this.ss); gl.uniform1i(P.u.uMode, mode); gl.uniform1f(P.u.uAoS, ao ? .72 : 0); const bp = mode === 2;
    gl.uniform3fv(P.u.uBgT, bp ? [.98, .985, .97] : e.bgT); gl.uniform3fv(P.u.uBgB, bp ? [.98, .985, .97] : e.bgB); gl.uniform3fv(P.u.uInk, bp ? lin('#1c4fae') : e.ink); gl.uniform1f(P.u.uInkA, mode === 1 ? 0 : .88); gl.uniform1f(P.u.uShStr, e.shStr); gl.uniform1f(P.u.uExt, X); gl.uniform2f(P.u.uShC, c[0], c[1]);
    gl.uniform1i(P.u.uDome, e.dome ? 1 : 0); if (e.dome) { gl.uniform3fv(P.u.uDomeC, e.dome.c); gl.uniform1f(P.u.uDomeR, e.dome.r); gl.uniform1f(P.u.uDomeZ, e.dome.z); gl.uniform3fv(P.u.uDomeCol, bp ? [.72, .83, .97] : e.dome.col); gl.uniform1f(P.u.uRefl, bp ? 0 : e.dome.refl); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  }
}
