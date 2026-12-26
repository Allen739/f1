import { ROLES } from './geo';
const COMMON = /* glsl */ `
precision highp float;
uniform vec3 uCam, uSun, uDisc, uInk, uFog0, uFog1, uWin, uSunCol, uSkyAmb, uGndAmb; uniform vec3 uSky[6]; uniform vec3 uSea[4];
uniform float uFogD, uLamp, uSunOn, uTime, uPx;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float dotScreen(){ vec2 q=mat2(.7071,.7071,-.7071,.7071)*gl_FragCoord.xy/(5.6*uPx); vec2 f=fract(q)-.5; return clamp(1.-length(f)*1.45,0.,1.); }
float band(float x,float e){ float w=fwidth(x)*.75; return smoothstep(e-w,e+w,x); }
// quay floodlights: a 40 m rhythm along the straight
float lampAt(vec3 w){ if(w.z<-60.||w.z>40.) return 0.; float x=mod(w.x-20.+20.,40.)-20.; vec2 d=vec2(x*.82,(w.z+3.5)*.95); float edge=smoothstep(-200.,-150.,w.x); return exp(-dot(d,d)/150.)*edge*smoothstep(17.,14.,w.y); }
float upLight(vec3 w){ float c=smoothstep(48.,30.,distance(w.xz,vec2(-170.,-300.))); float l=smoothstep(30.,12.,distance(w.xz,vec2(-828.,62.))); return max(c,l); }
vec3 enc(vec3 c){ return pow(clamp(c,0.,1.),vec3(1./2.2)); }
vec3 film(vec3 x){ x=max(vec3(0.),x); return (x*(2.2*x+.12))/(x*(2.05*x+.72)+.14); }
`;
const OUT = (style: number) => style === 2 ? 'layout(location=0) out vec4 oCol; layout(location=1) out vec4 oId;' : 'layout(location=0) out vec4 oCol;';

export const surfaceVert = /* glsl */ `
precision highp float;
uniform vec3 uSun; in vec4 meta; in float role2; uniform vec3 uPal[${ROLES * 2}]; uniform mat4 uShadowM;
out vec3 vW, vN; out vec2 vUv; out float vAo; flat out vec3 cL, cS, dL, dS; flat out vec3 vId; out vec3 vSh;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; vUv=uv; vAo=meta.w;
  int r=int(meta.x+.5), q=int(role2+.5); cL=uPal[r]; cS=uPal[r+${ROLES}]; dL=uPal[q]; dS=uPal[q+${ROLES}]; vId=vec3(meta.x,meta.y,meta.z);
  vec3 sn=normalize(vN); sn*=sign(dot(sn,uSun)+1e-5); vec4 s=uShadowM*vec4(w.xyz+sn*.11,1.); vSh=s.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

export const surfaceFrag = (style: number) => /* glsl */ `
#define STYLE ${style}
precision highp sampler2DShadow;
${COMMON}
${OUT(style)}
in vec3 vW, vN; in vec2 vUv; in float vAo; flat in vec3 cL, cS, dL, dS; flat in vec3 vId; in vec3 vSh;
uniform sampler2DShadow uShadow; uniform sampler2D uAtlas; uniform float uShadowTexel;
float shadow(){ vec3 s=vSh*.5+.5; vec2 e=abs(s.xy-.5); float inb=step(max(e.x,e.y),.495); if(inb<.5) return 1.;
#if STYLE==3
  float a=0.; for(int i=0;i<5;i++){ vec2 o=vec2(float((i*2)%5)-2.,float(i)-2.)*uShadowTexel*1.15; a+=texture(uShadow,vec3(s.xy+o,s.z-.0006)); } return a*.2;
#else
  float a=0.; for(int i=0;i<4;i++){ vec2 o=(vec2(float(i&1),float(i>>1))-.5)*uShadowTexel*1.7; a+=texture(uShadow,vec3(s.xy+o,s.z-.0006)); } return smoothstep(.38,.62,a*.25);
#endif
}
float boxm(vec2 f,vec2 a,vec2 b,vec2 w){ vec2 q=smoothstep(a-w,a+w,f)*(1.-smoothstep(b-w,b+w,f)); return q.x*q.y; }
void main(){
  vec3 N=normalize(vN), V=uCam-vW; float dist=length(V); V/=dist; if(!gl_FrontFacing) N=-N; if(dot(N,V)<0.&&abs(vId.y-5.)<.5) N=-N;
  float kind=vId.y, seed=vId.z; vec3 L=cL, S=cS; float glow=0.; float pat=0.;
  if(kind>.5&&kind<1.5){ // windows
    vec2 c=vec2(vUv.x,-vUv.y/2.9), id=floor(c), f=fract(c), w=fwidth(c)*.7+.0001; float far=smoothstep(.35,.9,max(w.x,w.y));
    float win=boxm(f,vec2(.33,.2),vec2(.67,.72),w), sh=boxm(f,vec2(.16,.2),vec2(.31,.72),w)+boxm(f,vec2(.69,.2),vec2(.84,.72),w); win=mix(win,.16,far); sh=mix(sh,.12,far);
    float on=step(hash(id+seed*91.),uLamp>.6?.52:.24);
    #if STYLE==3
      sh=0.;
    #endif
    L=mix(L,dL,0.); vec3 shL=mix(L*.72,uSea[0],.55), shS=mix(S*.8,uSea[1],.5); L=mix(L,shL,sh*step(.3,fract(seed*17.))); S=mix(S,shS,sh*step(.3,fract(seed*17.)));
    vec3 gl=mix(uInk,cS,.35); float lit=on*step(.1,uLamp);
    #if STYLE==3
      gl=pow(vec3(.2,.22,.3),vec3(1.))*.8;
    #endif
    L=mix(L,gl,win); S=mix(S,gl,win); glow=win*lit; pat=win>.5?.41:sh>.5?.23:0.;
  } else if(kind>1.5&&kind<2.5||kind>5.5&&kind<6.5){ float t=texture(uAtlas,vUv).r; float w=fwidth(t)*.6+.02; t=smoothstep(.5-w,.5+w,t); L=mix(L,dL,t); S=mix(S,dS,t); pat=t>.5?.31:0.; }
  else if(kind>2.5&&kind<3.5) glow=1.;
  else if(kind>3.5&&kind<4.5){ // racing line and tyre marks
    float u=vUv.x, n=hash(floor(vec2(u*1.6+3.*sin(vUv.y*.006),vUv.y*.035))); float groove=exp(-pow((u-1.1*sin(vUv.y*.012))/2.6,2.));
    #if STYLE==1
      float g=step(dotScreen()*.9+.12,groove*.62); L=mix(L,S,.42*g);
    #elif STYLE==2
      float g=smoothstep(.62,.66,groove); L*=1.-.07*g; S*=1.-.05*g;
    #else
      L*=1.-.28*groove-.05*n; 
    #endif
  }
  float ndl=dot(N,uSun), sh=shadow(); vec3 col; float far=1.-exp(-dist/uFogD); float az=dot(normalize(-V.xz),normalize(uDisc.xz)); vec3 fogc=mix(uFog1,uFog0,smoothstep(-.2,.95,az));
  float lamp=lampAt(vW)*uLamp, up=upLight(vW)*uLamp; float down=.5+.5*N.y; bool car=kind>4.5&&kind<6.5;
#if STYLE==1
  float tone=min(smoothstep(-.02,.42,ndl),sh)*uSunOn; tone=max(tone,lamp*(1.35*down+.35)); tone=max(tone,up*.9); tone*=mix(.72,1.,vAo);
  float d=dotScreen(); float w=.16; float t=smoothstep(d-w,d+w,mix(-.18,1.2,tone)); col=mix(S,L,t);
  if(car){ vec3 H=normalize(uSun*max(uSunOn,.0)+vec3(0.,.8,0.)*uLamp+V); float sp=smoothstep(.955,.965,dot(N,H))*max(sh*uSunOn,min(1.,lamp*2.)); col=mix(col,uSky[0],sp*.9); }
  col=mix(col,uWin,glow*(kind>2.5?0.:1.)); if(kind>2.5&&kind<3.5) col=L;
  float q=far*5.; float st=(floor(q)+step(dotScreen()*.8+.1,fract(q)))/5.; if(abs(vId.x-7.)>.5&&abs(vId.x-28.)>.5) col=mix(col,fogc,clamp(st,0.,1.)*.92);
#elif STYLE==2
  float t=min(smoothstep(.10,.16,ndl),sh)*uSunOn; t=max(t,smoothstep(.24,.30,lamp*(1.1*down+.3))); t=max(t,smoothstep(.3,.4,up)); if(vAo<.6) t=0.; col=mix(S,L,t);
  float near=smoothstep(170.,60.,dist); float hl=fract((gl_FragCoord.x+gl_FragCoord.y)/(8.5*uPx)); hl=smoothstep(.18,.08,abs(hl-.5))*(1.-t)*near; if(!car) col=mix(col,uInk,hl*.2);
  if(car){ vec3 H=normalize(uSun*uSunOn+vec3(0.,.9,0.)*uLamp+V); col=mix(col,vec3(1.),smoothstep(.965,.97,dot(N,H))*max(sh*uSunOn,min(1.,lamp*2.))*.85); }
  col=mix(col,uWin,glow*(kind>2.5?0.:1.)); if(kind>2.5&&kind<3.5) col=L;
  if(abs(vId.x-7.)>.5&&abs(vId.x-28.)>.5) col=mix(col,fogc,floor(far*8.+.5)/8.*.9);
  if(kind>1.5&&kind<2.5||kind>5.5) pat=0.; float idh=fract(vId.x*.3819+seed*.618+pat); oId=vec4(idh,fract(vId.x*.7548+seed*.271+pat*.5),dot(N,vec3(.42,.71,.56))*.5+.5,clamp(log2(dist)/12.,0.,1.));
  if(kind>2.5&&kind<3.5&&seed>8.) oId.z=0.; // sparks carry no ink line
  if(dist>95.&&pat>0.) oId.xy=vec2(fract(vId.x*.3819+seed*.618),fract(vId.x*.7548+seed*.271));
#else
  vec3 amb=mix(uGndAmb,uSkyAmb,down)*mix(.45,1.,vAo); vec3 lc=uSunCol*max(ndl,0.)*sh*uSunOn+amb*.62;
  lc+=vec3(1.,.93,.8)*lamp*(1.5*down+.45)*1.7; lc+=mix(vec3(1.4,.55,.75),vec3(.35,.9,1.35),smoothstep(-20.,20.,vW.x+170.))*up*1.2*(1.-.35*N.y)*exp(-max(0.,vW.y-48.)*.012);
  if(uLamp>.5&&vW.z<-60.&&vW.y<100.){ float hh=hash(floor(vec2(vW.x/46.,vW.z/40.))); vec3 wash=hh<.33?vec3(1.3,.5,.2):hh<.66?vec3(.9,.25,.8):vec3(.15,.75,.95); lc+=wash*.20*(1.-down*.6); }
  col=L*lc; if(car){ float fr=pow(1.-max(dot(N,V),0.),4.); vec3 rf=reflect(-V,N); vec3 env=mix(uFog1,uSky[4],smoothstep(-.05,.6,rf.y)); env=pow(env,vec3(2.2)); col*=1.12; col+=env*(.015+.34*fr); vec3 H=normalize(uSun+V); col+=uSunCol*pow(max(dot(N,H),0.),90.)*sh*uSunOn*1.4; float lb=smoothstep(.93,.99,rf.y)*lamp*2.; col+=lb*.7; }
  if(car||kind>1.5&&kind<2.5){ float lm=dot(col,vec3(.3,.6,.1)); col=max(vec3(0.),mix(vec3(lm),col,1.22)); } col=film(col*1.2); vec3 fc=pow(fogc,vec3(2.2)); col=mix(col,fc,far*mix(1.,.6,smoothstep(0.,120.,vW.y))); col=mix(col,pow(uWin,vec3(2.2))*1.05,glow*(kind>2.5?0.:.95)); if(kind>2.5&&kind<3.5) col=L*1.3; col=enc(col);
#endif
  oCol=vec4(col,1.);
}`;

export const skyVert = /* glsl */ `precision highp float; out vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
export const skyFrag = (style: number) => /* glsl */ `
#define STYLE ${style}
${COMMON}
${OUT(style)}
in vec3 vD;
float puff(vec2 p,float s){ float d=1e3; float w=0.; for(int i=0;i<7;i++){ float f=float(i); vec2 c=vec2((f-3.)*.052+.012*sin(f*2.3+s),.0+.030*sin(f*1.05+.3)*(.6+.4*sin(s+f*1.7))); float r=.030+.022*sin((f+.5)/7.*3.14159)*(.75+.35*sin(s*3.+f*2.1)); d=min(d,length(p-c)-r); } return max(d,-p.y-.004); }
void main(){ vec3 D=normalize(vD), s=normalize(uDisc); float a=degrees(acos(clamp(dot(D,s),-1.,1.))); float el=degrees(asin(D.y)); vec3 c; float idv=0.;
  float daz=atan(D.x*s.z-D.z*s.x,dot(D.xz,s.xz));
#if STYLE==1
  float R=uLamp>.6?2.1:4.6; float op=180.-a; c=mix(uSky[5],uSky[4],.0); c=mix(mix(uSky[5],uSky[4],.38),c,band(op,62.)); c=mix(mix(uSky[5],uSky[4],.72),c,band(op,42.)); c=mix(mix(uSky[4],uSky[3],.25),c,band(op,26.)); c=mix(uSky[4],c,band(a,58.)); c=mix(uSky[3],c,band(a,38.)); c=mix(uSky[2],c,band(a,23.)); c=mix(uSky[1],c,band(a,uLamp>.6?6.:11.5)); 
  for(int i=0;i<6;i++){ float f=float(i); vec2 p=vec2(daz*57.3-(-46.+f*21.+6.*sin(f*3.1)),el-(9.+3.2*sin(f*2.2)+f*.9)); float w=9.+4.*sin(f*1.7), h=.55; float q=length(vec2(max(abs(p.x)-w,0.),p.y))-h; float q2=length(vec2(max(abs(p.x-w*.45)-w*.5,0.),p.y-1.1))-h; float cl=1.-band(min(q,q2),0.); c=mix(c,uLamp>.6?uSky[1]:mix(uSky[0],uSky[1],.35),cl*(uLamp>.6?.8:.92)); }
  c=mix(uSky[0],c,band(a,R));
  if(uLamp>.6){ vec2 g=vec2(daz*57.3,el)*1.1; vec2 id=floor(g); vec2 f=fract(g)-.5-.35*(vec2(hash(id),hash(id+7.))-.5); float st=step(.86,hash(id+3.))*(1.-smoothstep(.035,.07,length(f))); c=mix(c,uSky[0],st*step(4.,el)*band(a,R)); }
#elif STYLE==2
  float wv=.6*sin(daz*7.)+.35*sin(daz*17.+1.); float e=el+wv; c=uSky[5]; c=mix(uSky[4],c,band(e,27.)); c=mix(uSky[3],c,band(e,17.)); c=mix(uSky[2],c,band(e,10.)); c=mix(uSky[1],c,band(e,5.)); float R=uLamp>.6?2.2:3.6; float disc=band(a,R); c=mix(uSky[0],c,disc); if(disc<.5) idv=.3;
  for(int i=0;i<7;i++){ float f=float(i); vec2 p=vec2(daz-(-1.25+f*.47+.09*sin(f*5.)),radians(el)-(.115+.05*sin(f*2.6)+.012*f)); float sc=.75+.45*fract(f*.618+.2); float d=puff(p/sc,f*1.9)*sc; float m=1.-band(d,0.); vec3 cc=uLamp>.6?mix(uSky[1],uSky[0],.12):mix(uSky[0],vec3(1.),.35); float sd=puff((p+vec2(.010,-.014))/sc,f*1.9)*sc; cc=mix(cc,mix(cc,uSky[4],.42),band(sd,0.)*m); c=mix(c,cc,m); if(m>.5) idv=.45+.06*f; }
  if(uLamp>.6){ vec2 g=vec2(daz*57.3,el)*1.1; vec2 id=floor(g); vec2 f=fract(g)-.5; float st=step(.87,hash(id+3.))*(1.-smoothstep(.04,.08,length(f))); if(idv<.01) c=mix(c,uSky[0],st*step(5.,el)); }
  oId=vec4(idv,idv,.5,1.);
#else
  float t=clamp(el/62.,0.,1.); vec3 S1=pow(uSky[1],vec3(2.2)),S2=pow(uSky[2],vec3(2.2)),S3=pow(uSky[3],vec3(2.2)),S4=pow(uSky[4],vec3(2.2)),S5=pow(uSky[5],vec3(2.2));
  c=mix(S2,S3,smoothstep(0.,.2,t)); c=mix(c,S4,smoothstep(.12,.42,t)); c=mix(c,S5,smoothstep(.35,.9,t)); c=mix(c,S1,exp(-a/16.)*(uLamp>.6?.35:.95)); c+=pow(uSky[0],vec3(2.2))*exp(-a/3.6)*(uLamp>.6?.15:.55); c=mix(pow(uSky[0],vec3(2.2))*1.05,c,smoothstep(uLamp>.6?1.35:2.0,uLamp>.6?1.5:2.25,a));
  float hz=exp(-max(el,0.)/2.2); c=mix(c,pow(mix(uFog1,uFog0,smoothstep(-.2,.95,cos(daz))),vec3(2.2)),hz*.8);
  if(uLamp>.6){ vec2 g=vec2(daz*57.3,el)*1.4; vec2 id=floor(g); vec2 f=fract(g)-.5; c+=step(.88,hash(id+3.))*(1.-smoothstep(.02,.07,length(f)))*step(6.,el)*.6; }
  c=enc(c)+(hash(gl_FragCoord.xy*.013)-.5)/255.;
#endif
  oCol=vec4(c,1.); }`;

export const seaVert = /* glsl */ `precision highp float; out vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const seaFrag = (style: number) => /* glsl */ `
#define STYLE ${style}
${COMMON}
${OUT(style)}
in vec3 vW;
void main(){ vec3 V=vW-uCam; float d=length(V.xz), dist=length(V); vec2 dir=V.xz/d, s=normalize(uDisc.xz); float daz=atan(dir.x*s.y-dir.y*s.x,dot(dir,s)); float lg=log2(d);
  float rows=lg*15.; float row=floor(rows), fy=fract(rows); float cells=daz*(26.)+hash(vec2(row,3.))*9.; float id=floor(cells), fx=fract(cells); float h=hash(vec2(id,row)), h2=hash(vec2(id+31.,row+7.));
  float path=exp(-pow(daz/(uLamp>.6?.05:.13),2.)); float open=smoothstep(5.5,8.2,lg);
  float len=mix(.25,.95,h2); float dash=(1.-smoothstep(len*.5-.02,len*.5+.02,abs(fx-.5)))*(1.-smoothstep(.16,.24,abs(fy-.5)));
  float far=1.-exp(-dist/uFogD); vec3 fogc=mix(uFog1,uFog0,smoothstep(-.2,.95,dot(dir,s))); vec3 c;
  float n=hash(floor(vec2(vW.x*.2,vW.z*.9)));
#if STYLE==1
  c=mix(uSea[1],uSea[0],step(.5,fract(lg*1.1)+.28*sin(daz*5.+lg*4.))); float g=dash*step(h,.05+.9*path*(.35+.65*open)); vec3 gc=path>.55?uSea[3]:uSea[2]; if(uLamp>.6) gc=path>.3?uSky[0]:uSea[2]; c=mix(c,gc,g); if(g<.5) c=mix(c,fogc,floor(far*5.)/5.*.45);
#elif STYLE==2
  c=mix(uSea[0],uSea[1],step(.5,fract(lg*.9+.1*sin(daz*9.)))); float g=dash*step(h,.10+.75*path*(.3+.7*open)); c=mix(c,path>.35?uSea[2]:uSea[3],g); c=mix(c,fogc,floor(far*6.)/6.*.6); oId=vec4(.97,.97,.9,clamp(lg/12.,0.,1.));
#else
  vec3 a=pow(uSea[1],vec3(2.2)), b=pow(uSea[0],vec3(2.2)); float gr=pow(1.-clamp(-V.y/dist,0.,1.),5.); c=mix(a,b,gr*.7); vec3 sk=pow(uSky[2],vec3(2.2)); c=mix(c,sk,gr*.42); float g=dash*step(h,.02+.95*path*(.3+.7*open)); c+=pow(uSky[1],vec3(2.2))*path*.35*open; c=mix(c,pow(uSky[0],vec3(2.2)),g*.85*path); c=mix(c,pow(uSea[3],vec3(2.2)),dash*step(h,.12)*.25); c=mix(c,pow(fogc,vec3(2.2)),far*.75); 
  if(uLamp>.5){ float col=hash(vec2(floor(vW.x/9.),1.)); c+=pow(uWin,vec3(2.2))*.0*col; } c=enc(c);
#endif
  oCol=vec4(c,1.); }`;

export const postVert = /* glsl */ `precision highp float; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
/** Screen print: paper grain and slight ink starvation. Clear line: draws the ink lines. White city: vignette and glow. */
export const postFrag = (style: number) => /* glsl */ `
#define STYLE ${style}
${COMMON}
layout(location=0) out vec4 oCol; in vec2 vUv; uniform sampler2D uCol, uId; uniform vec2 uTexel;
float grain(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){ vec3 c=texture(uCol,vUv).rgb;
#if STYLE==1
  vec2 p=gl_FragCoord.xy/uPx; float g=grain(p*.9)*.6+grain(p*.31)*.4; float lum=dot(c,vec3(.3,.6,.1)); c+=(g-.5)*.035; c=mix(c,vec3(1.,.94,.82),smoothstep(.80,.93,grain(p*.62+40.))*.10*(1.-lum));
#elif STYLE==2
  vec4 m=texture(uId,vUv); float d=exp2(m.a*12.); float th=(d<14.?1.35:d<60.?1.05:.8)*uPx; vec2 t=uTexel*th; vec4 a=texture(uId,vUv+vec2(t.x,0.)), b=texture(uId,vUv-vec2(t.x,0.)), e=texture(uId,vUv+vec2(0.,t.y)), f=texture(uId,vUv-vec2(0.,t.y));
  float i=max(max(length(a.xy-b.xy),length(e.xy-f.xy)),0.); float n=max(abs(a.z-b.z),abs(e.z-f.z)); float near=min(min(a.a,b.a),min(min(e.a,f.a),m.a)); float dn=exp2(near*12.);
  float line=max(smoothstep(.05,.16,i),smoothstep(.085,.2,n)*smoothstep(75.,18.,dn)); float fade=mix(1.,.34,smoothstep(16.,75.,dn))*mix(1.,.55,smoothstep(75.,600.,dn)); if(dn>4000.) fade=.65; if(min(min(min(a.z,b.z),min(e.z,f.z)),m.z)<.03) line=0.; vec3 ink=mix(uInk,uFog1*.62,smoothstep(120.,1200.,dn)*.6); c=mix(c,ink,line*fade);
  c+=(grain(gl_FragCoord.xy*.7/uPx)-.5)*.016;
#else
  vec2 q=vUv-.5; c*=1.-dot(q,q)*.38; c+=(hash(gl_FragCoord.xy*.017+.3)-.5)*.012;
#endif
  oCol=vec4(c,1.); }`;
