import * as THREE from 'three';
import { buildCar } from './car';
import { buildWorld } from './city';
import { Geo, KIND, makeAtlas, rng, ROLE as R } from './geo';
import { dir, MOODS, paletteArray, type StyleId, type Time } from './palettes';
import { postFrag, postVert, seaFrag, seaVert, skyFrag, skyVert, surfaceFrag, surfaceVert } from './shaders';
import { hud } from './hud';

const q = new URLSearchParams(location.search), style = Number(q.get('style') ?? 1) as StyleId, time = (q.get('time') ?? 'golden') as Time, shot = q.get('shot') ?? 'chase';
const W = Number(q.get('w') ?? 1920), H = Number(q.get('h') ?? 1080), smap = Number(q.get('shadow') ?? 2048), samples = Number(q.get('msaa') ?? 4);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.autoClear = false; renderer.info.autoReset = false;
const { m, pal } = paletteArray(style, time), v3 = (h: string) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const lin = (h: string) => { const v = v3(h); return v.set(v.x ** 2.2, v.y ** 2.2, v.z ** 2.2); };
const font = { 1: '700 SIZE "URW Gothic"', 2: '700 SIZE "Liberation Sans Narrow"', 3: '700 SIZE "Nimbus Sans"' }[style];
await document.fonts.load(font.replace('SIZE', '20px')).catch(() => 0);

const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(52, W / H, 0.15, 9000);
const sun = dir(m.sun[0], m.sun[1]);
const shadowRT = new THREE.WebGLRenderTarget(smap, smap); shadowRT.depthTexture = new THREE.DepthTexture(smap, smap, THREE.UnsignedIntType); shadowRT.depthTexture.compareFunction = THREE.LessEqualCompare; shadowRT.depthTexture.minFilter = shadowRT.depthTexture.magFilter = THREE.LinearFilter;
const U = {
  uCam: { value: cam.position }, uSun: { value: sun }, uDisc: { value: dir(m.disc[0], m.disc[1]) }, uInk: { value: v3(m.ink) }, uFog0: { value: v3(m.fog[0]) }, uFog1: { value: v3(m.fog[1]) }, uWin: { value: v3(m.win) },
  uSunCol: { value: lin(m.sunCol ?? '#ffffff').multiplyScalar(m.sunPow ?? 1) }, uSkyAmb: { value: lin(m.skyAmb ?? '#ffffff') }, uGndAmb: { value: lin(m.gndAmb ?? '#ffffff') }, uSky: { value: m.sky.map(v3) }, uSea: { value: m.sea.map(v3) },
  uFogD: { value: m.fogD }, uLamp: { value: m.lamp }, uSunOn: { value: m.sun[2] }, uTime: { value: 0 }, uPx: { value: H / 1080 }, uPal: { value: pal }, uShadowM: { value: new THREE.Matrix4() }, uShadow: { value: shadowRT.depthTexture }, uShadowTexel: { value: 1 / smap }, uAtlas: { value: makeAtlas(font) },
};
const mat = (v: string, f: string, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: v, fragmentShader: f, uniforms: U, side: THREE.DoubleSide, ...extra });
const surf = mat(surfaceVert, surfaceFrag(style));
const world = new THREE.Mesh(buildWorld(), surf); world.frustumCulled = false; scene.add(world);
const sea = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000, 40, 40).rotateX(-Math.PI / 2), mat(seaVert, seaFrag(style))); sea.frustumCulled = false; scene.add(sea);
const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat(skyVert, skyFrag(style), { depthWrite: false, depthFunc: THREE.LessEqualDepth })); sky.frustumCulled = false; sky.renderOrder = 10; scene.add(sky);

// ---- cars for each shot: [team, number, x, z, yaw, design, sponsor]
type C = [number, string, number, number, number?, number?, number?, number?];
const road = 3, shots: Record<string, { cars: C[]; cam: [number, number, number]; look: [number, number, number]; fov: number; sh: [number, number, number, number] }> = {
  chase: { cars: [[0, '27', 247, 2.4, 0.015, 0, 4], [3, '14', 233, -2.6, -0.01, 2, 2], [1, '8', 214, 1.6, 0, 1, 7], [2, '61', 194, -1.8, 0, 0, 6], [4, '33', 176, 2.4, 0, 2, 1], [6, '5', 160, -2, 0, 1, 3]], cam: [253.6, 5.15, 2.75], look: [205, 3.7, 1.1], fov: 54, sh: [212, 3, 0, 58] },
  tv: { cars: [[0, '27', -136, 1.6, -0.05, 0, 4], [2, '61', -133.4, -1.7, -0.02, 0, 6], [5, '40', -121, 2.2, -0.03, 2, 1], [7, '19', -109, -2.2, 0, 1, 2], [3, '14', -95, 1.2, 0, 2, 3]], cam: [-146.4, 3.78, 5.5], look: [-130.5, 5.75, -1.9], fov: 40, sh: [-118, 3, -8, 55] },
  night: { cars: [[0, '27', 172, 2.2, 0.03, 0, 4], [4, '33', 163.5, -2.2, 0, 2, 1], [6, '5', 187, -2.6, 0, 1, 3], [1, '8', 150, 2.6, 0, 1, 7], [7, '19', 137, -2, 0, 1, 2], [3, '14', 206, 2, 0, 2, 3]], cam: [184.5, 8.4, 8.2], look: [150, 5.2, -5], fov: 50, sh: [165, 3, 0, 70] },
};
const sh = shots[shot], cars = new Geo(), rr = rng(5);
for (const [t, n, x, z, yaw = 0, design = 0, sp = 4] of sh.cars) { cars.at(x, road + 0.02, z, Math.PI / 2 + yaw); buildCar(cars, t, n, design, shot === 'tv' && x < -120 ? -0.16 : 0, sp); cars.pop(); }
const puff = (x: number, y: number, z: number, s: number) => cars.blob(x, y, z, s * 1.15, s * 0.8, s, R.HULL, 12, 8, { seed: 0.5 });
if (shot === 'tv') for (let i = 0; i < 34; i++) { const t = (i / 34) ** 1.25; puff(-137.6 + t * 12 + rr() * 0.5, road + 0.16 + t * 0.95 + (rr() - 0.3) * 0.5 * t, 2.55 + t * 1.1 + (rr() - 0.5) * (0.12 + t * 1.5), 0.13 + t * 0.62 * (0.7 + rr() * 0.6)); }
const sparks = (x: number, z: number, n: number) => { for (let i = 0; i < n; i++) { const t = rr() ** 1.5, a = x + 2.3 + t * 9, y = road + 0.06 + rr() * (0.15 + t * 1.5) * (1 - t * 0.55), zz = z + (rr() - 0.5) * (0.5 + t * 3.2), L = 0.18 + rr() * 0.55, w = 0.011 + rr() * 0.014; cars.quad([a, y, zz], [a + L, y + (rr() - 0.4) * 0.14, zz + (rr() - 0.5) * 0.12], [a + L, y + w + 0.02, zz + w], [a, y + w * 1.8, zz], i % 3 ? R.ACC2 : R.LAMP, { kind: KIND.GLOW, seed: 9 }); } };
if (shot === 'night') { sparks(172, 2.2, 150); sparks(150, 2.6, 60); }
const carMesh = new THREE.Mesh(cars.build(), surf); carMesh.frustumCulled = false; scene.add(carMesh);
const cp = (q.get('cam') ?? '').split(',').map(Number), lk = (q.get('look') ?? '').split(',').map(Number);
cam.position.set(...(cp.length === 3 ? cp : sh.cam) as [number, number, number]); cam.fov = Number(q.get('fov') ?? sh.fov); cam.updateProjectionMatrix(); cam.lookAt(...(lk.length === 3 ? lk : sh.look) as [number, number, number]); cam.updateMatrixWorld();

// ---- shadow camera
const sc = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 700), [sx, sy, sz, sr] = sh.sh; sc.left = sc.bottom = -sr; sc.right = sc.top = sr; sc.updateProjectionMatrix(); sc.position.set(sx, sy, sz).addScaledVector(sun, 320); sc.lookAt(sx, sy, sz); sc.updateMatrixWorld();
U.uShadowM.value.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse);
const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });

const rt = new THREE.WebGLRenderTarget(W, H, { samples, count: style === 2 ? 2 : 1 }); rt.textures.forEach((t) => { t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; });
const post = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: postVert, fragmentShader: postFrag(style), depthTest: false, uniforms: { ...U, uCol: { value: rt.textures[0] }, uId: { value: rt.textures[1] ?? null }, uTexel: { value: new THREE.Vector2(1 / W, 1 / H) } } })); post.frustumCulled = false;
const ps = new THREE.Scene(); ps.add(post);
let shadowReady = false;
function frame() {
  renderer.info.reset();
  if (m.sun[2] > 0) { scene.overrideMaterial = depthMat; sea.visible = sky.visible = false; renderer.setRenderTarget(shadowRT); renderer.clear(); renderer.render(scene, sc); scene.overrideMaterial = null; sea.visible = sky.visible = true; }
  else if (!shadowReady) { renderer.setRenderTarget(shadowRT); renderer.clear(); shadowReady = true; }
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(ps, cam);
}
frame();
if (q.get('hud') !== '0' && shot === 'chase') hud(style, document.getElementById('hud')!);
const gl = renderer.getContext() as WebGL2RenderingContext, dbg = gl.getExtension('WEBGL_debug_renderer_info');
(window as any).study = {
  gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), tris: renderer.info.render.triangles, calls: renderer.info.render.calls, error: gl.getError(),
  carTris: cars.pos.length / 9 / sh.cars.length,
  bench(n = 70) { const px = new Uint8Array(4), t: number[] = []; for (let i = 0; i < n; i++) { const a = performance.now(); frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } t.splice(0, 10); t.sort((a, b) => a - b); return { median: +t[t.length >> 1].toFixed(2), p95: +t[Math.floor(t.length * 0.95)].toFixed(2) }; },
};
document.title = 'ready'; void MOODS;
