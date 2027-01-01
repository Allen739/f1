import * as THREE from 'three/webgpu';
import type { Circuit } from '../track/circuit.ts';
import { buildDriver, type Pose } from './people.ts';
import { buildCar } from './carModel.ts';
import { buildCity } from './city.ts';
import { Crowd } from './crowd.ts';
import { makeInk, type Ink } from './ink.ts';
import { makeLetters } from './lettering.ts';
import { MOODS } from './palette.ts';

import { Sectors } from './sectors.ts';
import { look, makeSurfaces, setMood } from './surfaces.ts';
import { bakeLamps, loadClouds, makeGrit, makeLeaves, makeMesh, makeWaves, makeWear } from './textures.ts';

/** What the renderer needs to know about one car, already blended between physics steps. World axes: x east, y up, z south. */
export type CarView = {
  wings: ArrayLike<number>;
  lost: ArrayLike<number>;
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  roll: number;
  steer: number;
  spin: ArrayLike<number>;
  lift: ArrayLike<number>;
  team: number;
  light: number;
  /** 0 solid, 1 fully broken up into dots */ ghost: number;
};
export type Quality = { name: string; scale: number; shadow: number; crowd: number };
export const QUALITY: Record<string, Quality> = {
  low: { name: 'Low', scale: 0.7, shadow: 1024, crowd: 0.4 },
  medium: { name: 'Medium', scale: 0.85, shadow: 2048, crowd: 0.7 },
  high: { name: 'High', scale: 1, shadow: 3072, crowd: 1 },
};
/** Metres at which shutters, railings, hedges and other small things stop being drawn. */
const FINE = 170;
/** Frames over which a new scenery shadow map is drawn, so it never costs one frame dearly. */
const SHARES = 6;
const MAX_CARS = 8,
  REGION = 190,
  CAR_REGION = 44;

export class Stage {
  readonly scene = new THREE.Scene();
  private casters = new THREE.Scene();
  private carCasters = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.12, 9000);
  readonly renderer: THREE.WebGPURenderer;
  target!: THREE.RenderTarget;
  ink!: Ink;
  private sunCam = new THREE.OrthographicCamera(-REGION / 2, REGION / 2, REGION / 2, -REGION / 2, 0, 420);
  private carCam = new THREE.OrthographicCamera(
    -CAR_REGION / 2,
    CAR_REGION / 2,
    CAR_REGION / 2,
    -CAR_REGION / 2,
    0,
    120,
  );
  /** Two scenery shadow maps: one in use, the other being drawn a share at a time. */ private sunMaps: THREE.RenderTarget[] =
    [];
  private front = 0;
  private share = -1;
  private nextM = new THREE.Matrix4();
  private sunDir = new THREE.Vector3(0, 1, 0);
  private nextDir = new THREE.Vector3(0, 1, 0);
  private carMap!: THREE.RenderTarget;
  private carM = new THREE.Matrix4();
  private centre = new THREE.Vector3(1e9, 0, 0);
  private carData = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX_CARS * 32), 32);
  private carGeo!: THREE.InstancedBufferGeometry;
  private padGeo!: THREE.InstancedBufferGeometry;
  private crowd: Crowd | null = null;
  private seen: Sectors[] = [];
  private lit: Sectors[] = [];
  private frustum = new THREE.Frustum();
  private pv = new THREE.Matrix4();
  quality: Quality = QUALITY.high;
  scale = 1;
  width = 0;
  height = 0;
  stats = { shadowDraws: 0 };
  materials: Record<string, THREE.NodeMaterial> = {};
  sunlight!: ReturnType<typeof makeSurfaces>['sunlight'];
  light!: ReturnType<typeof makeSurfaces>['light'];
  private letters?: THREE.Texture;
  private lightMap?: ReturnType<typeof bakeLamps>;
  private started = false;
  /** Textures that are the same everywhere, made once. */ private shared?: Record<
    'grit' | 'wear' | 'waves' | 'leaves' | 'mesh',
    THREE.Texture
  >;

  constructor(canvas: HTMLCanvasElement, forceWebGL = false) {
    this.renderer = new THREE.WebGPURenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      forceWebGL,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colours are authored for the screen and written as they are
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.info.autoReset = false;
    this.scene.matrixWorldAutoUpdate =
      this.casters.matrixWorldAutoUpdate =
      this.carCasters.matrixWorldAutoUpdate =
        false;
  }
  get backend() {
    return (this.renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend
      ? 'WebGPU'
      : 'WebGL 2';
  }

  private depthTarget(size: number) {
    const t = new THREE.RenderTarget(size, size, {
        count: 0, // shadow casters only write depth
        depthBuffer: true,
      }),
      d = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    t.depthTexture = d;
    return t;
  }

  /** Remove the previous venue's meshes, buffers and shaders so another venue can be loaded into the same stage. */
  private teardown() {
    if (this.started) {
      const geometries = new Set<THREE.BufferGeometry>(),
        materials = new Set<THREE.Material>();
      const collect = (root: THREE.Object3D) => {
        for (const child of [...root.children]) {
          root.remove(child);
          child.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.geometry) geometries.add(m.geometry);
            if (m.material)
              for (const mat of Array.isArray(m.material) ? m.material : [m.material]) materials.add(mat);
          });
        }
      };
      collect(this.scene);
      collect(this.casters);
      collect(this.carCasters);
      this.crowd?.dispose();
      geometries.add(this.carGeo);
      for (const mat of Object.values(this.materials)) materials.add(mat);
      this.ink?.dispose();
      this.target?.dispose();
      this.sunMaps.forEach((m) => m.dispose());
      this.carMap?.dispose();
      this.letters?.dispose();
      this.letters = undefined;
      this.lightMap?.pools.dispose();
      this.lightMap?.heads.dispose();
      for (const g of geometries) g?.dispose();
      for (const m of materials) m.dispose();
    }
    this.seen = [];
    this.lit = [];
    this.crowd = null;
    this.materials = {};
    this.centre.set(1e9, 0, 0);
    this.everything = false;
  }
  async load(circuit: Circuit, quality: Quality, progress: (label: string, share: number) => void) {
    const breathe = () => new Promise((r) => setTimeout(r));
    this.teardown();
    this.quality = quality;
    progress('Waking the graphics card', 0.05);
    if (!this.started) {
      await this.renderer.init();
      this.started = true;
    }
    setMood(MOODS.day);
    this.sunMaps = [this.depthTarget(quality.shadow), this.depthTarget(quality.shadow)];
    this.front = 0;
    this.share = -1;
    this.carMap = this.depthTarget(1024);
    look.texel.value = 1 / quality.shadow;
    look.carTexel.value = 1 / 1024;
    const letters = makeLetters(circuit.venue.name);
    this.letters = letters;
    progress('Mixing the asphalt', 0.1);
    await breathe();
    const shared = (this.shared ??= {
        grit: makeGrit(),
        wear: makeWear(),
        waves: makeWaves(),
        leaves: makeLeaves(),
        mesh: makeMesh(),
      }),
      clouds = await loadClouds();
    progress(`Building ${circuit.venue.name}`, 0.18);
    await breathe();
    const city = buildCity(circuit),
      map = (this.lightMap = bakeLamps(city.lights));
    look.mapO.value.copy(map.origin);
    look.mapS.value = map.scale;
    const {
      materials: mats,
      sunlight,
      light,
    } = makeSurfaces({
      shadow: this.sunMaps[0].depthTexture!,
      car: this.carMap.depthTexture!,
      letters,
      clouds,
      pools: map.pools,
      heads: map.heads,
      ...shared,
    });
    this.materials = mats;
    this.sunlight = sunlight;
    this.light = light;
    this.useShadow = light.useShadow;
    const layers = new Map<string, { layer: string; fine: boolean; parts: THREE.BufferGeometry[] }>();
    for (const { layer, fine, geometry } of [...city.near, ...city.far]) {
      const key = fine ? layer + '~' : layer;
      if (!layers.has(key)) layers.set(key, { layer, fine, parts: [] });
      layers.get(key)!.parts.push(geometry);
    }
    for (const { layer, fine, parts } of layers.values()) {
      const m = new Sectors(Sectors.join(parts), mats[layer]);
      if (fine) m.reach = FINE;
      this.still(m);
      this.scene.add(m);
      this.seen.push(m);
      const solid = parts.filter((g) => g.boundingSphere!.radius < 700);
      if (!['road', 'apron', 'fence'].includes(layer) && solid.length) {
        const c = new Sectors(
          solid.length === parts.length ? m.joined : Sectors.join(solid),
          layer === 'leaf' ? mats.leafShadow : mats.shadow,
        );
        if (fine) c.reach = FINE;
        this.still(c);
        this.casters.add(c);
        this.lit.push(c);
      }
    }
    this.addCrowd(city.fans);
    this.addCars();
    this.addBackdrop();
    this.target = this.sceneTarget();
    this.ink = makeInk(this.target.texture);
  }
  private sceneTarget() {
    const target = new THREE.RenderTarget(16, 16, {
      depthBuffer: true,
      samples: 4,
      // Ink reads resolved RGBA only. Distance travels in alpha, and the scene starts fresh each frame.
      resolveDepthBuffer: false,
      storeMultisampledDepthBuffer: false,
      storeMultisampledColorBuffer: false,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
    });
    target.texture.name = 'output';
    target.texture.colorSpace = THREE.NoColorSpace;
    return target;
  }
  /** Build every shader before the lights go out, so nothing hitches mid-corner. Everything is made visible once. */
  async warm(progress: (label: string, share: number) => void) {
    const hidden: THREE.Object3D[] = [],
      culled: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
      if (o.frustumCulled) {
        culled.push(o);
        o.frustumCulled = false;
      }
    });
    progress('Painting the light', 0.6);
    this.everything = true;
    for (const m of [...this.seen, ...this.lit]) m.all();
    this.renderer.setRenderTarget(this.target);
    await this.renderer.compileAsync(this.scene, this.camera);
    progress('Warming the evening', 0.85);
    await new Promise((r) => setTimeout(r));
    this.centre.set(1e9, 0, 0);
    this.render(new THREE.Vector3(), new THREE.Vector3(1, 0, 0));
    hidden.forEach((o) => (o.visible = false));
    culled.forEach((o) => (o.frustumCulled = true));
    this.everything = false;
    this.refreshShadows();
  }
  private still(o: THREE.Object3D) {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
    o.matrixWorld.copy(o.matrix);
  }

  private addCrowd(fans: ReturnType<typeof buildCity>['fans']) {
    this.crowd = new Crowd(fans, this.materials.crowd);
    for (const m of this.crowd.meshes) {
      this.still(m);
      this.scene.add(m);
    }
  }
  private addCars() {
    const g = buildCar(0),
      q = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'nrm', 'tag', 'uv']) q.setAttribute(k, g.getAttribute(k));
    q.setIndex(g.index);
    this.carData.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 8; i++)
      q.setAttribute(`row${i}`, new THREE.InterleavedBufferAttribute(this.carData, 4, i * 4));
    q.instanceCount = 0;
    this.carGeo = q;
    const pad = new THREE.InstancedBufferGeometry();
    pad.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3),
    );
    pad.setIndex([0, 2, 1, 0, 3, 2]);
    for (let i = 0; i < 6; i++) pad.setAttribute(`row${i}`, q.getAttribute(`row${i}`));
    pad.instanceCount = 0;
    this.padGeo = pad;
    const under = new THREE.Mesh(pad, this.materials.under);
    under.frustumCulled = false;
    under.renderOrder = 3;
    this.still(under);
    this.scene.add(under);
    const m = new THREE.Mesh(q, this.materials.car);
    m.frustumCulled = false;
    m.renderOrder = -1;
    this.still(m);
    this.scene.add(m);
    const shape = new THREE.Mesh(q, this.materials.carShape);
    shape.frustumCulled = false;
    shape.renderOrder = -2;
    this.still(shape);
    this.scene.add(shape);
    const s = new THREE.Mesh(q, this.materials.carShadow);
    s.frustumCulled = false;
    this.still(s);
    this.carCasters.add(s);
    // the driver standing by the first car, in either pose, from the same instance data as the car
    this.people = {};
    for (const pose of ['stand', 'cheer'] as const) {
      const src = buildDriver(pose),
        d = new THREE.InstancedBufferGeometry();
      for (const k of ['position', 'nrm', 'tag', 'uv']) d.setAttribute(k, src.getAttribute(k));
      d.setIndex(src.index);
      for (let i = 0; i < 8; i++) d.setAttribute(`row${i}`, q.getAttribute(`row${i}`));
      d.instanceCount = 1;
      this.people[pose] = (
        [
          [this.materials.carShape, -2, this.scene],
          [this.materials.car, -1, this.scene],
          [this.materials.carShadow, 0, this.carCasters],
        ] as const
      ).map(([mat, order, into]) => {
        const p = new THREE.Mesh(d, mat);
        p.frustumCulled = false;
        p.renderOrder = order;
        p.visible = false;
        this.still(p);
        into.add(p);
        return p;
      });
    }
  }
  private addBackdrop() {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const sky = new THREE.Mesh(tri, this.materials.sky);
    sky.frustumCulled = false;
    sky.renderOrder = 20;
    this.still(sky);
    this.scene.add(sky);
    const R = 7500,
      w = new THREE.BufferGeometry();
    w.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-R, -0.4, R, R, -0.4, R, R, -0.4, -R, -R, -0.4, -R], 3),
    );
    w.setIndex([0, 1, 2, 0, 2, 3]);
    const sea = new THREE.Mesh(w, this.materials.sea);
    sea.frustumCulled = false;
    sea.renderOrder = 19;
    this.still(sea);
    this.scene.add(sea);
  }
  add(m: THREE.Mesh, order = 5) {
    m.frustumCulled = false;
    m.renderOrder = order;
    this.still(m);
    this.scene.add(m);
  }

  setQuality(q: Quality) {
    this.quality = q;
    if (this.sunMaps.length && this.sunMaps[0].width !== q.shadow) {
      // a new size means two new maps; pretend the car has jumped, so the next frame fills one
      const old = this.sunMaps;
      this.sunMaps = [this.depthTarget(q.shadow), this.depthTarget(q.shadow)];
      look.texel.value = 1 / q.shadow;
      this.front = 0;
      this.share = -1;
      this.centre.set(1e9, 0, 0);
      this.useShadow(this.sunMaps[1].depthTexture!);
      old.forEach((m) => m.dispose());
    }
    this.resize(this.width, this.height, this.scale);
  }
  resize(w: number, h: number, scale = this.scale) {
    if (!w || !h) return;
    this.width = w;
    this.height = h;
    this.scale = scale;
    this.renderer.setPixelRatio(1);
    const s = this.quality.scale * scale,
      out = Math.min(1, s / 0.8),
      ow = Math.round(w * out),
      oh = Math.round(h * out);
    this.renderer.setSize(ow, oh, false); // well below full size the post pass shrinks too, and the page stretches the result
    const rw = Math.max(64, Math.round(w * s)),
      rh = Math.max(64, Math.round(h * s));
    this.target.setSize(rw, rh);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    look.px.value = rh / 1080;
    look.sharp.value = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / rh;
    this.ink.resize(rw, rh, ow, oh);
  }

  private people: Partial<Record<Pose, THREE.Mesh[]>> = {};
  /** Stand the driver beside the first car, or send them back to it. */
  driver(pose: Pose | null) {
    for (const k of ['stand', 'cheer'] as const) for (const m of this.people[k] ?? []) m.visible = k === pose;
  }

  setCars(cars: CarView[]) {
    cars.forEach((c, i) => {
      // columns of the rotation: right, up, back; the model looks down -z
      const ch = Math.cos(c.heading),
        sh = Math.sin(c.heading),
        cp = Math.cos(c.pitch),
        sp = Math.sin(c.pitch),
        cr = Math.cos(c.roll),
        sr = Math.sin(c.roll);
      const F = [ch * cp, sp, -sh * cp],
        R0 = [sh, 0, ch],
        U0 = [-ch * sp, cp, sh * sp],
        Rt = R0.map((v, k) => v * cr - U0[k] * sr),
        U = R0.map((v, k) => v * sr + U0[k] * cr),
        P = [c.x, c.y, c.z];
      const o = i * 32,
        A = this.carData.array;
      for (let k = 0; k < 3; k++) {
        A[o + k * 4] = Rt[k];
        A[o + k * 4 + 1] = U[k];
        A[o + k * 4 + 2] = -F[k];
        A[o + k * 4 + 3] = P[k];
      }
      for (let k = 0; k < 4; k++) {
        A[o + 12 + k] = c.spin[k];
        A[o + 16 + k] = c.lift[k];
      }
      A[o + 20] = c.steer;
      A[o + 21] = c.team;
      A[o + 22] = Math.min(1.9, c.light) + 2 * Math.round(c.ghost * 8);
      A.set(c.wings, o + 24);
      let mask = 0;
      for (let k = 0; k < 8; k++) if (c.lost[k] > 0.5) mask |= 1 << k;
      A[o + 28] = mask;
    });
    this.carData.needsUpdate = true;
    this.carGeo.instanceCount = this.padGeo.instanceCount = cars.length;
  }

  /** Point a light camera at a spot, snapped to whole shadow pixels so edges do not crawl, and store the matrix shaders use. */
  private aim(
    cam: THREE.OrthographicCamera,
    size: number,
    texels: number,
    at: THREE.Vector3,
    back: number,
    out: THREE.Matrix4,
    sun: THREE.Vector3,
  ) {
    const f = sun.clone().negate(),
      r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(),
      u = new THREE.Vector3().crossVectors(r, f),
      px = size / texels,
      a = Math.round(at.dot(r) / px) * px,
      b = Math.round(at.dot(u) / px) * px,
      d = at.dot(f);
    const c = r
      .clone()
      .multiplyScalar(a)
      .addScaledVector(u, b)
      .addScaledVector(f, d - back);
    cam.position.copy(c);
    cam.up.copy(u);
    cam.lookAt(c.clone().add(f));
    cam.updateMatrixWorld(true);
    const depth = cam.far;
    out.set(
      r.x / size,
      r.y / size,
      r.z / size,
      0.5 - c.dot(r) / size,
      -u.x / size,
      -u.y / size,
      -u.z / size,
      0.5 + c.dot(u) / size,
      f.x / depth,
      f.y / depth,
      f.z / depth,
      -c.dot(f) / depth,
      0,
      0,
      0,
      1,
    );
  }

  private choose(list: Sectors[], cam: THREE.Camera, eye = cam.position) {
    this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(
      this.pv,
      cam.coordinateSystem,
      (cam as THREE.PerspectiveCamera).reversedDepth,
    );
    for (const m of list)
      if (this.everything) m.all();
      else m.aim(this.frustum, eye);
  }
  private everything = false;
  private useShadow: (map: THREE.DepthTexture) => void = () => {};

  render(focus: THREE.Vector3, ahead: THREE.Vector3) {
    const r = this.renderer;
    r.info.reset();
    this.camera.updateMatrixWorld(true);
    // still scenery only needs a new shadow map when the car has moved on; the cars get their own small one every frame
    const want = focus.clone().addScaledVector(ahead, 56);
    const gone = want.distanceTo(this.centre),
      cut = this.everything || gone > 70; // after a cut there is nothing to go on showing, so draw it all now
    if (cut || (this.share < 0 && gone > 20)) {
      this.centre.copy(want);
      this.nextDir.copy(look.sun.value);
      this.aim(this.sunCam, REGION, this.quality.shadow, want, 210, this.nextM, this.nextDir);
      this.choose(this.lit, this.sunCam, want);
      this.share = 0;
    }
    if (this.share >= 0) {
      const back = 1 - this.front;
      r.setRenderTarget(this.sunMaps[back]);
      // Three clears on render by default. Keep the depth written by earlier shares of this map.
      if (!cut) for (const m of this.lit) m.share(this.share, SHARES);
      const autoClear = r.autoClear;
      r.autoClear = this.share === 0;
      try {
        r.render(this.casters, this.sunCam);
      } finally {
        r.autoClear = autoClear;
      }
      this.share++;
      if (cut || this.share >= SHARES) {
        this.front = back;
        this.share = -1;
        look.shadowM.value.copy(this.nextM);
        this.sunDir.copy(this.nextDir);
        this.useShadow(this.sunMaps[back].depthTexture!);
        this.stats.shadowDraws++;
      }
    }
    this.aim(
      this.carCam,
      CAR_REGION,
      1024,
      focus.clone().addScaledVector(ahead, 10),
      60,
      this.carM,
      this.sunDir,
    );
    this.fitCars();
    r.setRenderTarget(this.carMap);
    r.render(this.carCasters, this.carCam);
    this.choose(this.seen, this.camera);
    if (this.everything) this.crowd?.sample();
    else this.crowd?.aim(this.frustum, this.camera.position, this.quality.crowd, this.quality.scale);
    r.setRenderTarget(this.target);
    r.render(this.scene, this.camera);
    this.ink.aim(this.camera);
    this.ink.render(r);
  }
  /** The car map sees the same light, so its coordinates are the scenery map's scaled and moved. */
  private fitCars() {
    const a = look.shadowM.value.elements,
      b = this.carM.elements,
      k = REGION / CAR_REGION,
      z = this.sunCam.far / this.carCam.far;
    look.carFit.value.set(k, b[12] - a[12] * k, b[13] - a[13] * k, 0);
    look.carFitZ.value.set(z, b[14] - a[14] * z);
  }
  refreshShadows() {
    this.centre.set(1e9, 0, 0);
  }
}
