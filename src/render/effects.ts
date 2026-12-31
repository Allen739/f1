import * as THREE from 'three/webgpu';
import { Fragments } from './fragments.ts';
import { clamp, rng } from '../core/maths.ts';
import type { Stage } from './stage.ts';
import { enc, film, hash2, keepDistance, look, T, two } from './shade.ts';
type N = any;
const {
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cameraWorldMatrix,
  Discard,
  dot,
  exp,
  float,
  floor,
  fract,
  int,
  length,
  log2,
  max,
  mix,
  select,
  sin,
  cos,
  smoothstep,
  sqrt,
  step,
  varying,
  vec2,
  vec3,
  vec4,
  atan,
  normalize,
  abs,
  clamp: saturate,
} = T;

const PUFFS = 1600,
  SKIDS = 1400,
  STRIDE = 16;
const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
/** Soft value noise for the billows, evaluated in the sprite's own rotating frame. */
const vnoise = (p: N) => {
  const i = floor(p),
    f = fract(p),
    u = f.mul(f).mul(f.mul(-2).add(3));
  const a = hash2(i),
    b = hash2(i.add(vec2(1, 0))),
    c = hash2(i.add(vec2(0, 1))),
    d = hash2(i.add(vec2(1, 1)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
};

/**
 * Tyre smoke, steam, sparks, impact dust, tyre marks and broken carbon. Each puff is written to the card once, at
 * birth; its whole life is then worked out in the vertex shader from the clock, so hundreds of puffs cost the
 * processor nothing. Smoke sprites turn and billow with noise, shade like sunlit puffs and fade softly at the edges;
 * sparks are velocity-aligned streaks drawn in an additive pass over the same buffer.
 *
 * Kinds: 0 tyre smoke, 1 spark, 2 dust, 3 steam, 4 engine/oil smoke, 5 impact dust, 6 flame.
 */
export class Effects {
  private puffs = new THREE.InstancedInterleavedBuffer(new Float32Array(PUFFS * STRIDE).fill(-99), STRIDE);
  private skids = new THREE.InstancedInterleavedBuffer(new Float32Array(SKIDS * 8), 8);
  private nextPuff = 0;
  private nextSkid = 0;
  private skidCount = 0;
  private r = rng(11);
  private skidGeo = quad();
  private owned: THREE.Mesh[] = [];
  readonly fragments: Fragments;
  constructor(stage: Stage) {
    this.fragments = new Fragments(stage);
    const clip = (p: N) => cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p, 1)),
      P = attribute('position', 'vec3');
    {
      // puffs: pa = place + birth, pb = push + life, pc = size, kind, seed, unused, pd = spin, opacity, buoyancy, spin rate
      const g = quad();
      this.puffs.setUsage(THREE.DynamicDrawUsage);
      ['pa', 'pb', 'pc', 'pd'].forEach((k, i) =>
        g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.puffs, 4, i * 4)),
      );
      g.instanceCount = PUFFS;
      const a = attribute('pa', 'vec4'),
        b = attribute('pb', 'vec4'),
        c = attribute('pc', 'vec4'),
        d = attribute('pd', 'vec4');
      const age = look.time.sub(a.w),
        t = age.div(b.w),
        alive = step(0, age).mul(step(t, 1));
      const kind = c.y,
        spark = kind.greaterThan(0.5).and(kind.lessThan(1.5)),
        flat = kind.greaterThan(1.5).and(kind.lessThan(2.5)),
        flame = kind.greaterThan(5.5);
      // Shared motion: velocity with exponential drag, buoyancy or gravity, and a slow turbulent curl that grows with age.
      const drag = select(spark, float(1.0), select(kind.greaterThan(2.5), float(3.0), float(2.1)));
      const place = (s: N) =>
        a.xyz
          .add(
            b.xyz.mul(
              float(1)
                .sub(exp(s.mul(drag).negate()))
                .div(drag),
            ),
          )
          .add(vec3(0, select(spark, s.mul(s).mul(-4.9), s.mul(d.z).add(s.mul(s).mul(0.2))), 0))
          .add(
            vec3(
              sin(s.mul(1.6).add(c.z.mul(31.0))),
              sin(s.mul(1.25).add(c.z.mul(17.0))).mul(0.35),
              cos(s.mul(1.85).add(c.z.mul(23.0))),
            ).mul(s.mul(s).mul(select(spark, float(0), float(0.16)))),
          );
      const grow = smoothstep(0, 0.1, t).mul(0.46).add(t.pow(0.62).mul(1.5));
      const size = select(
        spark,
        float(0.032).mul(float(1).sub(t.mul(0.55))),
        c.x.mul(grow).mul(smoothstep(2.0, 7.0, length(cameraPosition.sub(place(age))))),
      ).mul(alive);
      const now = place(age),
        was = place(max(age.sub(0.035), 0));
      const right = cameraWorldMatrix.element(int(0)).xyz,
        up = cameraWorldMatrix.element(int(1)).xyz;
      const spin = d.x.add(age.mul(d.w)),
        cs = cos(spin),
        sn = sin(spin),
        qx = P.x.mul(cs).sub(P.y.mul(sn)),
        qy = P.x.mul(sn).add(P.y.mul(cs));
      const aspect = select(flat, float(0.55), float(1.0));
      const along = now.sub(was).add(vec3(0.0001, 0, 0)),
        across = normalize(along.cross(cameraPosition.sub(now)));
      const bill = now
        .add(right.mul(qx.mul(size)))
        .add(up.mul(qy.mul(size).mul(aspect)))
        .add(up.mul(size.mul(select(spark, float(0.0), select(flat, float(0.3), float(0.52))))));
      const streak = mix(was, now, P.y.mul(0.5).add(0.5)).add(across.mul(P.x.mul(size)));
      const w = select(spark, streak, bill),
        q = clip(w).toVar();
      const xy = varying(P.xy),
        info = varying(vec4(kind, c.z, age, t)),
        vop = varying(d.y),
        vw = varying(q.w),
        lamps = varying(T.Fn(() => stage.light.lampsAt(now))());
      // ---- smoke, dust, steam and flame: soft lit billboards
      const smokeM = new THREE.NodeMaterial();
      smokeM.side = THREE.DoubleSide;
      smokeM.name = 'smoke';
      smokeM.transparent = true;
      smokeM.depthWrite = false;
      keepDistance(smokeM);
      smokeM.vertexNode = q;
      smokeM.fragmentNode = two(() => {
        const K = info.x,
          seed = info.y,
          age = info.z,
          tt = info.w,
          r = length(xy),
          isSpark = K.greaterThan(0.5).and(K.lessThan(1.5)),
          isFlame = K.greaterThan(5.5);
        Discard(isSpark.or(r.greaterThan(1.02)));
        // Two octaves of noise drifting with the puff erode the silhouette into soft, uneven wisps.
        const drift = vec2(age.mul(0.2).add(seed.mul(5.0)), age.mul(-0.14).add(seed.mul(2.3)));
        const n1 = vnoise(
          xy
            .mul(1.65)
            .add(vec2(seed.mul(37.1), seed.mul(17.3)))
            .add(drift),
        );
        const n2 = vnoise(
          xy
            .mul(3.5)
            .add(vec2(seed.mul(11.3), seed.mul(29.7)))
            .sub(drift.mul(0.8)),
        );
        const n = n1.mul(0.64).add(n2.mul(0.36));
        const den = smoothstep(1.0, 0.1, r.add(n.sub(0.5).mul(0.46)));
        // A pseudo-sphere normal lit by the sun's direction on screen: sunlit billows, cooler shaded undersides.
        const camR = cameraWorldMatrix.element(int(0)).xyz,
          camU = cameraWorldMatrix.element(int(1)).xyz;
        const Ls = normalize(vec3(dot(look.sun, camR), dot(look.sun, camU), 0.6).add(vec3(0.0001, 0, 0)));
        const nz = sqrt(max(0, float(1).sub(r.mul(r)))),
          N = normalize(vec3(xy.x, xy.y, nz.add(0.18)));
        const shade = saturate(dot(N, Ls).mul(0.55).add(0.5), 0, 1);
        const sun = look.sunCol.mul(look.sunOn).add(lamps.mul(1.3)).mul(shade.mul(shade)).mul(0.46);
        const amb = mix(look.gndAmb, look.skyAmb, xy.y.mul(0.25).add(0.62)).mul(0.8).add(lamps.mul(0.2)); // lit through and through, so its shaded side is never black
        const lit = sun.add(amb).mul(n.mul(0.5).add(0.62));
        const albedo = select(
          isFlame,
          vec3(1.0, 0.42, 0.08),
          select(
            K.greaterThan(4.5),
            vec3(0.58, 0.54, 0.48),
            select(
              K.greaterThan(3.5),
              vec3(0.19, 0.18, 0.19),
              select(
                K.greaterThan(2.5),
                vec3(0.86, 0.89, 0.94),
                select(K.greaterThan(1.5), vec3(0.7, 0.56, 0.4), vec3(0.8, 0.82, 0.86)),
              ),
            ),
          ),
        );
        const col = select(
          isFlame,
          mix(vec3(1, 0.9, 0.55), vec3(1, 0.25, 0.04), saturate(tt.mul(1.2), 0, 1)),
          enc(film(albedo.mul(lit).mul(0.8))),
        );
        const near = smoothstep(0.9, 2.6, vw);
        const fade = smoothstep(0, 0.04, tt).mul(float(1).sub(smoothstep(0.32, 0.96, tt)));
        const alpha = den
          .mul(n.mul(0.36).add(0.64))
          .mul(vop)
          .mul(fade)
          .mul(near)
          .mul(select(isFlame, float(1.15), float(1.1)));
        return [vec4(col, saturate(alpha, 0, 0.9)), vec4(0)];
      });
      const smokeMesh = new THREE.Mesh(g, smokeM);
      stage.add(smokeMesh, 6);
      this.owned.push(smokeMesh);
      // ---- sparks and flames: additive streaks over the same buffer
      const sparkM = new THREE.NodeMaterial();
      sparkM.side = THREE.DoubleSide;
      sparkM.name = 'sparks';
      sparkM.transparent = true;
      sparkM.depthWrite = false;
      keepDistance(sparkM, true);
      sparkM.vertexNode = q;
      sparkM.fragmentNode = two(() => {
        const K = info.x,
          tt = info.w;
        Discard(K.lessThan(0.5).or(K.greaterThan(1.5)));
        const core = smoothstep(1.0, 0.1, abs(xy.x)).mul(smoothstep(1.0, 0.4, abs(xy.y)));
        const hot = mix(vec3(1, 0.7, 0.28), vec3(1, 0.16, 0.02), saturate(tt, 0, 1));
        return [vec4(hot.mul(core.mul(1.05)), saturate(core, 0, 1)), vec4(0)];
      });
      const sparkMesh = new THREE.Mesh(g, sparkM);
      stage.add(sparkMesh, 7);
      this.owned.push(sparkMesh);
      void flame;
      void clip;
      void atan;
      void log2;
    }
    {
      // tyre marks: from, width; to, strength. Laid over the road as a thin dark film
      const g = this.skidGeo;
      this.skids.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('sa', new THREE.InterleavedBufferAttribute(this.skids, 4, 0));
      g.setAttribute('sb', new THREE.InterleavedBufferAttribute(this.skids, 4, 4));
      g.instanceCount = 0;
      const a = attribute('sa', 'vec4'),
        b = attribute('sb', 'vec4'),
        d = b.xyz.sub(a.xyz),
        n = normalize(vec3(d.z, 0, d.x.negate())),
        w = mix(a.xyz, b.xyz, P.y.mul(0.52).add(0.5))
          .add(n.mul(P.x.mul(a.w)))
          .add(vec3(0, 0.016, 0)),
        q = clip(w).toVar(),
        v = varying(vec4(P.x, dot(w.xz, vec2(1, 1)), q.w, b.w));
      const m = new THREE.NodeMaterial();
      m.side = THREE.DoubleSide;
      m.name = 'skids';
      m.polygonOffset = true;
      m.polygonOffsetFactor = -2;
      m.polygonOffsetUnits = -4;
      m.vertexNode = q;
      m.transparent = true;
      m.depthWrite = false;
      keepDistance(m);
      m.fragmentNode = two(() => {
        const grain = fract(
            sin(
              floor(v.y.mul(5))
                .mul(12.99)
                .add(floor(v.x.mul(4)).mul(78.2)),
            ).mul(4375.5),
          ),
          edge = abs(v.x).add(grain.mul(0.35));
        Discard(edge.greaterThan(v.w.mul(0.9).add(0.35)));
        const ribs = abs(fract(v.x.mul(2.5)).sub(0.5))
            .mul(0.5)
            .add(0.75),
          soft = smoothstep(1, 0.72, abs(v.x));
        return [
          vec4(
            enc(look.skyAmb.mul(0.012).add(0.004)),
            saturate(v.w.mul(0.5).add(0.22).mul(ribs).mul(soft), 0, 0.86),
          ),
          vec4(0),
        ];
      });
      const skidMesh = new THREE.Mesh(g, m);
      stage.add(skidMesh, 1);
      this.owned.push(skidMesh);
    }
  }
  /** Release every mesh, geometry and shader this effect instance put on the stage. */
  dispose() {
    this.fragments.dispose();
    const dropped = new Set<THREE.BufferGeometry>(),
      mats = new Set<THREE.Material>();
    for (const mesh of this.owned) {
      mesh.removeFromParent();
      dropped.add(mesh.geometry);
      mats.add(mesh.material as THREE.Material);
    }
    dropped.add(this.skidGeo);
    for (const g of dropped) g?.dispose();
    for (const m of mats) m.dispose();
    this.owned.length = 0;
  }
  private emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    kind: number,
    t: number,
    opacity: number,
    buoy: number,
    spin: number,
  ) {
    const o = this.nextPuff * STRIDE,
      a = this.puffs.array;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    a[o + 3] = t;
    a[o + 4] = vx;
    a[o + 5] = vy;
    a[o + 6] = vz;
    a[o + 7] = life;
    a[o + 8] = size;
    a[o + 9] = kind;
    a[o + 10] = this.r();
    a[o + 11] = 0;
    a[o + 12] = this.r() * 6.283;
    a[o + 13] = opacity;
    a[o + 14] = buoy;
    a[o + 15] = spin;
    this.nextPuff = (this.nextPuff + 1) % PUFFS;
    this.puffs.needsUpdate = true;
  }
  /** Dense, billowing rubber smoke from a sliding tyre. Call a few times per step for a continuous plume. */
  smoke(x: number, y: number, z: number, vx: number, vz: number, amount: number, t: number) {
    const r = this.r;
    this.emit(
      x + (r() - 0.5) * 0.42,
      y + 0.05,
      z + (r() - 0.5) * 0.42,
      vx * 0.34 + (r() - 0.5) * 1.8,
      0.3 + r() * 0.8 + amount * 0.5,
      vz * 0.34 + (r() - 0.5) * 1.8,
      1.25 + r() * 1.15 + amount * 0.55,
      0.4 + amount * 0.32 + r() * 0.16,
      0,
      t,
      0.4 + amount * 0.28 + r() * 0.1,
      0.45 + amount * 0.55 + r() * 0.25,
      (r() - 0.5) * 1.5,
    );
  }
  /** Dry sandy dust kicked up on the apron. */
  dust(x: number, y: number, z: number, vx: number, vz: number, t: number) {
    const r = this.r;
    this.emit(
      x + (r() - 0.5) * 0.5,
      y + 0.04,
      z + (r() - 0.5) * 0.5,
      vx * 0.24 + (r() - 0.5) * 1.6,
      0.25 + r() * 0.6,
      vz * 0.24 + (r() - 0.5) * 1.6,
      1.1 + r() * 1.0,
      0.34 + r() * 0.25,
      2,
      t,
      0.3 + r() * 0.1,
      0.12 + r() * 0.18,
      (r() - 0.5) * 0.7,
    );
  }
  /** Water thrown up behind the rear tyres: a fine white wall that hangs in the slipstream. */
  spray(x: number, y: number, z: number, vx: number, vz: number, amount: number, own: boolean, t: number) {
    const r = this.r;
    this.emit(
      x + (r() - 0.5) * 0.5,
      y + 0.1,
      z + (r() - 0.5) * 0.5,
      vx * 0.62 + (r() - 0.5) * 2.4,
      1.1 + r() * 1.6 + amount * 1.7,
      vz * 0.62 + (r() - 0.5) * 2.4,
      0.6 + r() * 0.45 + amount * 0.5,
      0.5 + amount * 0.75 + r() * 0.3,
      3,
      t,
      (own ? 0.1 : 0.17) + amount * 0.09,
      0.5 + r() * 0.3,
      (r() - 0.5) * 1.2,
    );
  }
  /** Coolant steam: thin, white and quick to rise. */
  steam(x: number, y: number, z: number, vx: number, vz: number, amount: number, t: number) {
    const r = this.r;
    this.emit(
      x + (r() - 0.5) * 0.25,
      y,
      z + (r() - 0.5) * 0.25,
      vx * 0.5 + (r() - 0.5) * 1.2,
      0.8 + r() * 1.0 + amount * 0.6,
      vz * 0.5 + (r() - 0.5) * 1.2,
      0.75 + r() * 0.8 + amount * 0.4,
      0.16 + amount * 0.16 + r() * 0.08,
      3,
      t,
      0.18 + amount * 0.14 + r() * 0.06,
      1.5 + amount * 0.8 + r() * 0.4,
      (r() - 0.5) * 1.8,
    );
  }
  /** Oil and engine smoke: dark, slow and hanging over the car; `fire` mixes in a few orange flame licks. */
  oil(x: number, y: number, z: number, vx: number, vz: number, amount: number, t: number, fire = false) {
    const r = this.r;
    const flame = fire && r() < 0.4;
    this.emit(
      x + (r() - 0.5) * 0.3,
      y,
      z + (r() - 0.5) * 0.3,
      vx * 0.5 + (r() - 0.5) * 1.4,
      0.4 + r() * 0.9 + amount * 0.6,
      vz * 0.5 + (r() - 0.5) * 1.4,
      1.1 + r() * 1.1 + amount * 0.6,
      (flame ? 0.14 : 0.3) + amount * 0.26 + r() * 0.14,
      flame ? 6 : 4,
      t,
      0.34 + amount * 0.26 + r() * 0.08,
      0.9 + amount * 0.7 + r() * 0.3,
      (r() - 0.5) * 1.2,
    );
  }
  /** Pale dust and debris smoke from a heavy impact. */
  impactSmoke(x: number, y: number, z: number, vx: number, vz: number, amount: number, t: number) {
    const r = this.r;
    for (let i = 0; i < 2; i++)
      this.emit(
        x + (r() - 0.5) * 0.5,
        y + r() * 0.2,
        z + (r() - 0.5) * 0.5,
        vx * (0.25 + r() * 0.2) + (r() - 0.5) * 3.2,
        0.4 + r() * 1.2,
        vz * (0.25 + r() * 0.2) + (r() - 0.5) * 3.2,
        0.95 + r() * 0.95 + amount * 0.25,
        0.38 + amount * 0.24 + r() * 0.2,
        5,
        t,
        0.3 + amount * 0.16 + r() * 0.08,
        0.35 + r() * 0.4,
        (r() - 0.5) * 1.6,
      );
  }
  sparks(x: number, y: number, z: number, vx: number, vz: number, n: number, t: number) {
    const r = this.r;
    for (let i = 0; i < n; i++)
      this.emit(
        x + (r() - 0.5) * 0.55,
        y + 0.03 + r() * 0.14,
        z + (r() - 0.5) * 0.55,
        vx * (0.5 + r() * 0.45) + (r() - 0.5) * 7.5,
        1.2 + r() * 4.6,
        vz * (0.5 + r() * 0.45) + (r() - 0.5) * 7.5,
        0.26 + r() * 0.46,
        0,
        1,
        t,
        1,
        0,
        0,
      );
  }
  skid(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    width: number,
    strength: number,
  ) {
    const o = this.nextSkid * 8,
      a = this.skids.array;
    a[o] = x0;
    a[o + 1] = y0;
    a[o + 2] = z0;
    a[o + 3] = width;
    a[o + 4] = x1;
    a[o + 5] = y1;
    a[o + 6] = z1;
    a[o + 7] = clamp(strength);
    this.nextSkid = (this.nextSkid + 1) % SKIDS;
    this.skidCount = Math.min(SKIDS, this.skidCount + 1);
    this.skidGeo.instanceCount = this.skidCount;
    this.skids.needsUpdate = true;
  }
  clear() {
    this.skidCount = this.nextSkid = 0;
    this.skidGeo.instanceCount = 0;
    this.puffs.array.fill(-99);
    this.puffs.needsUpdate = true;
    this.fragments.clear();
  }
}
