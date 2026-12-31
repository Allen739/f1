// Bakes the cloud panorama the sky and the car reflections use: sunlight through a real volume of cumulus, marched once here so
// the game only has to look it up. Everything is generated; nothing is downloaded. Run: node tools/make/sky.mjs
// The picture holds four grey bands, top to bottom: lit by a low sun, lit by a high sun, how much cloud covers the sky, and light from the open sky.
import { writeFileSync } from 'node:fs';
import { open } from '../lib/browser.mjs';
const W = 2048,
  H = 512,
  TILE = 64;
const { browser, page } = await open('gl', '640x360');
await page.goto('about:blank');
const FRAG = `#version 300 es
precision highp float; precision highp int; out vec4 o; uniform vec2 at; const float PI = 3.14159265;
uint h3(uvec3 p){ p = p*1664525u+1013904223u; p.x+=p.y*p.z; p.y+=p.z*p.x; p.z+=p.x*p.y; p^=p>>16u; p.x+=p.y*p.z; return p.x; }
float h1(vec3 p){ return float(h3(uvec3(ivec3(p)+ivec3(32768)))>>8)/16777215.; }
vec3 hv(vec3 p){ uvec3 q=uvec3(ivec3(p)+ivec3(32768)); uint a=h3(q); uint b=h3(q+uvec3(7u,31u,113u)); return vec3(a&1023u,(a>>10)&1023u,b&1023u)/1023.; }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float wo(vec3 p){ vec3 i=floor(p),f=fract(p); float d=9.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z),r=g+hv(i+g)-f; d=min(d,dot(r,r)); } return 1.-min(1.,sqrt(d)); }
float fb(vec3 p){ return vn(p)*.5+vn(p*2.03+7.1)*.25+vn(p*4.1+3.7)*.125+vn(p*8.3+1.3)*.0625+.03; }
const float BASE=1150., TOP=3300.;
float density(vec3 p, bool fine){
  float h=(p.y-BASE)/(TOP-BASE); if(h<0.||h>1.) return 0.;
  float cover=fb(vec3(p.xz*.00023+vec2(4.3,19.7),3.)), towers=vn(vec3(p.xz*.0005+31.7,9.)); // where clouds gather, and how high they grow
  float gather=smoothstep(.49,.68,cover), top=mix(.26,1.,min(1.,gather*(.25+towers))), shape=smoothstep(0.,.05,h)*(1.-smoothstep(top*.55,top,h));
  float body=wo(p*vec3(.00115,.0014,.00115)+2.)*.62+wo(p*.0029+5.)*.26+vn(p*.0061)*.12;
  float d=body*shape-mix(.66,.22,gather); if(d<=0.||!fine) return max(d,0.)*2.6;
  float puff=wo(p*.0071+1.7)*.55+wo(p*.0165+4.1)*.3+wo(p*.036)*.15; return max(0.,d-(1.-puff)*.235*(1.-.35*h))*4.6;
}
float through(vec3 p, vec3 s){ float t=0.,dt=55.,sum=0.; for(int i=0;i<9;i++){ t+=dt; sum+=density(p+s*t,i<4)*dt; dt*=1.42; } return sum*.021; }
float hg(float c,float g){ return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.25; }
float beer(float d,float c){ return max(exp(-d),exp(-d*.22)*.5)*mix(1.,1.-exp(-d*2.4-.12),.42)*(hg(c,.62)*.55+hg(c,-.12)*.9+.24); }
vec3 dir(float az,float el){ az*=PI/180.; el*=PI/180.; return vec3(-cos(az)*cos(el),sin(el),sin(az)*cos(el)); }
void main(){
  vec2 uv=(gl_FragCoord.xy+at)/vec2(${W}.,${H}.); float az=uv.x*2.*PI, y=pow(uv.y,1./.65), c=sqrt(max(0.,1.-y*y)); vec3 D=vec3(cos(az)*c,y,sin(az)*c);
  float R=2.2e6; float a=sqrt(R*R*y*y+2.*R*BASE)-R*y, b=sqrt(R*R*y*y+2.*R*TOP)-R*y; b=min(b,a+26000.);
  vec3 lowS=dir(22.,7.), highS=dir(50.,44.); float cl=dot(D,lowS), ch=dot(D,highS), T=1.,lo=0.,hi=0.,am=0.,far=0.;
  int N=150; float dt=(b-a)/float(N), t=a+dt*h1(vec3(gl_FragCoord.xy+at,1.));
  for(int i=0;i<N;i++){ vec3 p=D*t; p.y=t*y+t*t*(1.-y*y)/(2.*R); float d=density(p,true);
    if(d>.001){ float h=(p.y-BASE)/(TOP-BASE), e=1.-exp(-d*dt*.021); lo+=T*e*beer(through(p,lowS),cl); hi+=T*e*beer(through(p,highS),ch); am+=T*e*mix(.34,1.,smoothstep(0.,.75,h))*(1.-.4*min(1.,d)); far+=T*e*t; T*=1.-e; if(T<.01) break; }
    t+=dt; }
  float A=1.-T, k=1./max(A,1e-3); far*=k; A*=exp(-max(0.,far-7000.)/26000.)*smoothstep(0.,.05,uv.y)*(1.-smoothstep(.9,.985,uv.y));
  o=vec4(lo*k,hi*k,A,am*k);
}`;
const data = await page.evaluate(
  async ([FRAG, W, H, TILE]) => {
    const c = new OffscreenCanvas(TILE, TILE),
      gl = c.getContext('webgl2'),
      sh = (t, s) => {
        const x = gl.createShader(t);
        gl.shaderSource(x, s);
        gl.compileShader(x);
        if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x));
        return x;
      },
      p = gl.createProgram();
    gl.attachShader(
      p,
      sh(
        gl.VERTEX_SHADER,
        '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}',
      ),
    );
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    gl.useProgram(p);
    gl.getExtension('EXT_color_buffer_float');
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, TILE, TILE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, TILE, TILE);
    const all = new Float32Array(W * H * 4),
      px = new Float32Array(TILE * TILE * 4),
      at = gl.getUniformLocation(p, 'at');
    for (let y = 0; y < H; y += TILE)
      for (let x = 0; x < W; x += TILE) {
        gl.uniform2f(at, x, y);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, TILE, TILE, gl.RGBA, gl.FLOAT, px);
        for (let j = 0; j < TILE; j++)
          all.set(px.subarray(j * TILE * 4, (j + 1) * TILE * 4), ((y + j) * W + x) * 4);
        await new Promise((r) => setTimeout(r));
      }
    const state = {
      err: gl.getError(),
      fb: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE,
      nan: all.some(Number.isNaN),
      cover: all.filter((_, i) => i % 4 === 2).reduce((a, b) => a + b, 0) / (W * H),
      one: Array.from(all.slice((200 * W + 500) * 4, (200 * W + 500) * 4 + 4)),
    };
    if (!(state.cover > 0.05)) throw new Error('empty sky ' + JSON.stringify(state));
    // spread each cloud's light into the clear sky round it, coarser and coarser, so soft edges never pick up black
    let level = { w: W, h: H, d: new Float32Array(W * H * 4) };
    for (let i = 0; i < W * H; i++) {
      const a = Math.min(1, all[i * 4 + 2] * 3);
      for (const [k, q] of [
        [0, 0],
        [1, 1],
        [3, 2],
      ])
        level.d[i * 4 + q] = all[i * 4 + k] * a;
      level.d[i * 4 + 3] = a;
    }
    const pyramid = [level];
    while (level.h > 2) {
      const w = level.w / 2,
        h = level.h / 2,
        d = new Float32Array(w * h * 4);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          for (let k = 0; k < 4; k++) {
            const at = (X, Y) => level.d[(Y * level.w + X) * 4 + k];
            d[(y * w + x) * 4 + k] =
              (at(2 * x, 2 * y) + at(2 * x + 1, 2 * y) + at(2 * x, 2 * y + 1) + at(2 * x + 1, 2 * y + 1)) / 4;
          }
      level = { w, h, d };
      pyramid.push(level);
    }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        let need = 1 - Math.min(1, all[i + 2] * 3);
        if (need < 0.01) continue;
        const sum = [0, 0, 0];
        let got = 0;
        for (let l = 1; l < pyramid.length && got < 0.999; l++) {
          const p = pyramid[l],
            j = ((y >> l) * p.w + (x >> l)) * 4,
            a = Math.min(1, p.d[j + 3]);
          if (a <= 0) continue;
          const take = (1 - got) * Math.min(1, a * 1.5);
          for (let k = 0; k < 3; k++) sum[k] += (p.d[j + k] / p.d[j + 3]) * take;
          got += take;
        }
        if (got > 0)
          [0, 1, 3].forEach((k, q) => {
            all[i + k] = all[i + k] * (1 - need) + (sum[q] / got) * need;
          });
      }
    // stretch each band to use the full range
    const top = [0, 1, 3].map((k) => {
        const v = [];
        for (let i = 0; i < W * H; i += 7) if (all[i * 4 + 2] > 0.3) v.push(all[i * 4 + k]);
        v.sort((a, b) => a - b);
        return v[Math.floor(v.length * 0.995)] || 1;
      }),
      out = new OffscreenCanvas(W, H * 4),
      cx = out.getContext('2d'),
      im = cx.createImageData(W, H * 4);
    [0, 1, 2, 3].forEach((k, band) => {
      const s = k === 2 ? 1 : top[k === 3 ? 2 : k];
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4,
            o = ((band * H + (H - 1 - y)) * W + x) * 4,
            v = Math.sqrt(Math.max(0, Math.min(1, all[i + k] / s))) * 255;
          im.data[o] = im.data[o + 1] = im.data[o + 2] = v;
          im.data[o + 3] = 255;
        }
    });
    cx.putImageData(im, 0, 0);
    const b = await out.convertToBlob({ type: 'image/webp', quality: 0.86 }),
      buf = new Uint8Array(await b.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
    return btoa(s);
  },
  [FRAG, W, H, TILE],
);
await browser.close();
const out = Buffer.from(data, 'base64');
writeFileSync(new URL('../../public/textures/clouds.webp', import.meta.url), out);
console.log(`clouds.webp ${(out.length / 1024).toFixed(0)} kB`);
