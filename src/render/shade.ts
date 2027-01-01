import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { direction, linear, paletteOf, PATTERNS, type Mood } from './palette.ts';
import { ROLE, ROLES } from './roles.ts';
import { FULL } from './textures.ts';

// The shader language's types are far stricter than its behaviour, so shader code is left untyped.
export const T = TSL as any;
type N = any;
const {
  abs,
  atan,
  cameraPosition,
  clamp,
  dot,
  exp,
  float,
  Fn,
  fract,
  If,
  int,
  max,
  min,
  mix,
  normalize,
  pow,
  select,
  smoothstep,
  sqrt,
  texture,
  uniform,
  uniformArray,
  varying,
  vec2,
  vec3,
  vec4,
} = T;

/** Everything the shaders share. Colours are linear; the time of day is changed by writing here. */
export const look = {
  pal: uniformArray(
    Array.from({ length: ROLES * 2 }, () => new THREE.Vector3()),
    'vec3',
  ) as N,
  /** sun disc, sun glow, then the sky from horizon to overhead */
  sky: uniformArray(
    Array.from({ length: 6 }, () => new THREE.Vector3()),
    'vec3',
  ) as N,
  sea: uniformArray(
    Array.from({ length: 4 }, () => new THREE.Vector3()),
    'vec3',
  ) as N,
  fog0: uniform(new THREE.Vector3()) as N,
  fog1: uniform(new THREE.Vector3()) as N,
  win: uniform(new THREE.Vector3()) as N,
  sunCol: uniform(new THREE.Vector3()) as N,
  skyAmb: uniform(new THREE.Vector3()) as N,
  gndAmb: uniform(new THREE.Vector3()) as N,
  cloudSun: uniform(new THREE.Vector3()) as N,
  cloudAmb: uniform(new THREE.Vector3()) as N,
  /** 0 when the sun is low, 1 when it is high: which way the clouds are lit. */ high: uniform(0) as N,
  sun: uniform(new THREE.Vector3(0, 1, 0)) as N,
  disc: uniform(new THREE.Vector3(1, 0, 0)) as N,
  sunOn: uniform(1) as N,
  fogD: uniform(2600) as N,
  lamp: uniform(0) as N,
  time: uniform(0) as N,
  tint: uniform(new THREE.Vector3(1, 1, 1)) as N,
  /** World to shadow-map space, for the still scenery and for the moving cars. */
  shadowM: uniform(new THREE.Matrix4()) as N,
  carFit: uniform(new THREE.Vector4(1, 0, 0, 0)) as N,
  carFitZ: uniform(new THREE.Vector2(1, 0)) as N,
  texel: uniform(1 / 2048) as N,
  carTexel: uniform(1 / 1024) as N,
  /** Where the night light map lies: world corner, and one over its width. */ mapO: uniform(
    new THREE.Vector2(),
  ) as N,
  mapS: uniform(1) as N,
  /** Size of one screen pixel in render lines, and how many metres one pixel covers at one metre away. */
  px: uniform(1) as N,
  sharp: uniform(0.0011) as N,
  inside: uniform(0) as N,
  hype: uniform(0.35) as N,
  /** How wet the world is: 0 dry, 1 soaked with rain falling. */ wet: uniform(0) as N,
  /** Metres a second: wheels blur their lettering above walking pace. */ rush: uniform(0) as N,
  /** Livery pattern of each car: kind, size, where it starts and where it has faded out, in metres from the nose. */
  pattern: uniformArray(
    Array.from({ length: 8 }, () => new THREE.Vector4()),
    'vec4',
  ) as N,
};

export function setMood(m: Mood) {
  paletteOf(m).forEach((c, i) => look.pal.array[i].copy(c));
  m.sky.forEach((h, i) => look.sky.array[i].copy(linear(h)));
  m.sea.forEach((h, i) => look.sea.array[i].copy(linear(h)));
  PATTERNS.forEach((p, i) => look.pattern.array[i].set(...p));
  look.fog0.value.copy(linear(m.fog[0]));
  look.fog1.value.copy(linear(m.fog[1]));
  look.win.value.copy(linear(m.win));
  look.sunCol.value.copy(linear(m.sunCol)).multiplyScalar(m.sunPow);
  look.skyAmb.value.copy(linear(m.skyAmb)).multiplyScalar(m.ambPow);
  look.gndAmb.value.copy(linear(m.gndAmb)).multiplyScalar(m.ambPow);
  look.cloudSun.value.copy(linear(m.cloud[0])).multiplyScalar(m.cloudPow);
  look.cloudAmb.value.copy(linear(m.cloud[1]));
  look.high.value = m.high;
  look.fogD.value = m.fogD;
  look.lamp.value = m.lamp;
  look.sunOn.value = m.sun[2];
  look.sun.value.copy(direction(m.sun[0], m.sun[1]));
  look.disc.value.copy(direction(m.disc[0], m.disc[1]));
  look.tint.value.copy(look.skyAmb.value).multiplyScalar(0.8);
}

export const FLAT = (n: N) =>
  varying(n).setInterpolation(THREE.InterpolationSamplingType.FLAT, THREE.InterpolationSamplingMode.EITHER);
export const byte = (n: N) => n.mul(255).add(0.5).toInt();
export const hash2 = Fn(([p]: N[]) => {
  const q = fract(p.mul(vec2(123.34, 456.21))).toVar();
  q.addAssign(dot(q, q.add(45.32)));
  return fract(q.x.mul(q.y));
});

/** Light the scene in linear space, roll the highlights off, then encode to the screen. */
export const enc = (c: N) => pow(clamp(c, 0, 1), vec3(1 / 2.2));
export const film = (x: N) => {
  const m = max(x, vec3(0, 0, 0));
  return m.mul(m.mul(2.51).add(0.03)).div(m.mul(m.mul(2.43).add(0.59)).add(0.14));
};
/** How far away a pixel is, as the picture's alpha channel carries it to the finishing pass: 0 rides with the camera and never blurs, 1 is the sky. */
export const FAR = 90;
export const farness = (dist: N) => float(1).sub(exp(dist.negate().div(FAR)));

/** Kept for the particle shaders: they return their colour directly. */
export const two = (body: () => [N, N]) => Fn(() => body()[0])();

/** Things drawn over the scene that must not disturb the distance it stored: smoke, marks, leaves, wire. */
export function keepDistance(m: THREE.Material, additive = false, cut = false) {
  m.blending = THREE.CustomBlending;
  m.blendSrc = cut ? THREE.OneFactor : THREE.SrcAlphaFactor;
  m.blendDst = cut ? THREE.ZeroFactor : additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}

export type Maps = {
  shadow: THREE.DepthTexture;
  car: THREE.DepthTexture;
  letters: THREE.Texture;
  grit: THREE.Texture;
  wear: THREE.Texture;
  waves: THREE.Texture;
  leaves: THREE.Texture;
  mesh: THREE.Texture;
  clouds: THREE.Texture;
  pools: THREE.Texture;
  heads: THREE.Texture;
};
export type Light = ReturnType<typeof makeLight>;

/** Light and air, shared by every material so the whole world sits under one sky. */
export function makeLight(maps: Maps) {
  const grit = (uv: N, lod?: N) =>
    lod === undefined ? texture(maps.grit, uv) : texture(maps.grit, uv).level(max(lod, 0));
  /** Mip level for a texture laid on the world at `scale` tiles a metre, seen from `dist`. Worked out rather than measured, so it is safe inside branches and across edges. */
  const lod = (dist: N, scale: number, size = 512) =>
    T.log2(
      dist
        .mul(look.sharp)
        .mul(size * scale)
        .add(0.0001),
    );

  const sunNode = texture(maps.shadow) as N,
    carNode = texture(maps.car) as N,
    tap = (map: N, uv: N, z: N) => map.sample(uv).compare(z);
  /** Four soft taps for the scenery's shadow and, near the action, two for the cars'. Both maps share one light, so one position serves both. */
  const sunlight = (sh: N, cars = true, z0 = 0.0009) => {
    const e = abs(sh.xy.sub(0.5)),
      o = look.texel,
      z = sh.z.sub(z0),
      q = vec2(o.mul(0.95), o.mul(-0.35)),
      q2 = vec2(o.mul(0.35), o.mul(0.95));
    const a = tap(sunNode, sh.xy.sub(q), z)
      .add(tap(sunNode, sh.xy.add(q), z))
      .add(tap(sunNode, sh.xy.sub(q2), z))
      .add(tap(sunNode, sh.xy.add(q2), z))
      .mul(0.25);
    const wide = select(max(e.x, e.y).greaterThan(0.495), float(1), a);
    if (!cars) return wide;
    const c = sh.xy.mul(look.carFit.x).add(look.carFit.yz),
      f = abs(c.sub(0.5)),
      w = look.carTexel.mul(0.9),
      y = sh.z.mul(look.carFitZ.x).add(look.carFitZ.y).sub(0.0016),
      k = vec2(w, w.mul(-0.4));
    const b = tap(carNode, c.sub(k), y)
      .add(tap(carNode, c.add(k), y))
      .mul(0.5);
    return min(wide, select(max(f.x, f.y).greaterThan(0.49), float(1), b));
  };

  /** Lamplight falling on a point after dark, before the surface's angle is counted. */
  const lampsAt = (w: N) => {
    const out = vec3(0, 0, 0).toVar();
    If(look.lamp.greaterThan(0.01), () => {
      const p = texture(maps.pools, w.xz.sub(look.mapO).mul(look.mapS)).level(0),
        up = w.y.sub(p.w.mul(100).sub(10));
      out.assign(
        p.xyz
          .mul(p.xyz)
          .mul(FULL)
          .mul(look.lamp)
          .mul(float(1).sub(smoothstep(11, 30, up))),
      );
    });
    return out;
  };
  /** Sun, open sky, light bounced off the ground, and lamps: multiplied by a surface's own colour. */
  const lightAt = (w: N, n: N, sh: N, ao: N, lamps: N = lampsAt(w)) => {
    const down = n.y.mul(0.5).add(0.5),
      direct = max(dot(n, look.sun), 0).mul(sh);
    const amb = mix(look.gndAmb, look.skyAmb, down).mul(ao);
    return look.sunCol
      .mul(direct)
      .mul(look.sunOn)
      .add(amb)
      .add(lamps.mul(direct.mul(0.72).add(down.mul(0.42).add(0.1).mul(ao))));
  };

  const fogTint = (d: N) =>
    mix(
      look.fog1,
      look.fog0,
      smoothstep(-0.2, 0.95, dot(normalize(d.xz.add(vec2(0.0001, 0))), normalize(look.disc.xz))),
    );
  /** Roll off, settle into haze and encode, with the distance for the finishing pass. High ground stays clearer so hills read against the sky. */
  const air = (col: N, w: N, dist: N, still = false) => {
    const far = float(1).sub(exp(dist.negate().div(look.fogD))),
      high = mix(float(1), float(0.45), smoothstep(0, 160, w.y));
    return vec4(
      enc(mix(film(col), fogTint(w.sub(cameraPosition)), far.mul(high))),
      still ? 0 : farness(dist),
    );
  };

  const S = (i: number) => look.sky.element(int(i));
  /** The sky in any direction: colour by height, glow round the sun, and the baked clouds lit for the time of day. `soft` picks a blurrier copy for reflections. */
  const skyAt = (D: N, soft: number, fine = false) => {
    const y = clamp(D.y, 0, 1),
      near = sqrt(max(float(1).sub(dot(D, normalize(look.disc))), 0).mul(2)).mul(57.3),
      dark = smoothstep(0.5, 0.85, look.lamp);
    const c = mix(S(2), S(3), smoothstep(0, 0.17, y)).toVar();
    c.assign(mix(c, S(4), smoothstep(0.08, 0.42, y)));
    c.assign(mix(c, S(5), smoothstep(0.32, 0.9, y)));
    c.assign(mix(c, S(1), exp(near.negate().div(15)).mul(mix(float(0.85), float(0.3), dark))));
    const glow = S(0).mul(exp(near.negate().div(4)).mul(mix(float(0.5), float(0.12), dark)));
    c.addAssign(glow);
    const u = atan(D.z, D.x)
        .div(Math.PI * 2)
        .add(look.time.mul(0.00006)),
      v = pow(y, 0.65),
      k = texture(maps.clouds, vec2(u, v)).level(soft).toVar(),
      cover = k.z.mul(k.z).toVar();
    if (fine) {
      const g = grit(vec2(u.mul(9), v.mul(2.6)), float(0)).w,
        h = grit(vec2(u.mul(31), v.mul(9)), float(0)).w,
        edge = float(1).sub(abs(cover.mul(2).sub(1)));
      cover.assign(clamp(cover.add(g.mul(0.6).add(h.mul(0.4)).sub(0.5).mul(edge).mul(0.8)), 0, 1));
      k.assign(k.mul(float(1).add(h.sub(0.5).mul(0.16))));
    }
    const lit = mix(k.x, k.y, look.high),
      shade = k.w.mul(k.w),
      rim = exp(near.negate().div(26)).mul(mix(float(0.55), float(0.1), dark));
    const cloud = look.cloudSun
      .mul(lit.mul(lit))
      .add(look.cloudAmb.mul(shade.mul(0.75).add(0.25)))
      .add(
        S(1)
          .mul(rim)
          .mul(float(1).sub(cover.mul(0.6))),
      );
    c.assign(mix(c, cloud, cover.mul(0.94)));
    return c;
  };
  /** What a polished surface sees: sky and clouds above, a dark uneven treeline, the road below, and after dark the lamps themselves. */
  const mirrorAt = (R: N, w: N, soft: number, lamps: N) => {
    const u = atan(R.z, R.x),
      line = grit(vec2(u.mul(0.62), 0.37), float(1))
        .w.mul(0.2)
        .add(0.015);
    const floorCol = look.pal
        .element(int(ROLE.ROAD))
        .mul(look.skyAmb.mul(0.9).add(look.sunCol.mul(look.sunOn).mul(max(look.sun.y, 0))))
        .toVar(),
      trees = look.pal
        .element(int(ROLE.TREE))
        .mul(look.skyAmb.mul(0.5).add(look.sunCol.mul(look.sunOn).mul(0.12)));
    const c = mix(trees, skyAt(R, soft), smoothstep(line, line.add(0.05), R.y)).toVar();
    If(look.lamp.greaterThan(0.01), () => {
      floorCol.addAssign(lamps.mul(0.09));
      const q = w.xz.add(R.xz.div(max(R.y, 0.1)).mul(11)),
        h = texture(maps.heads, q.sub(look.mapO).mul(look.mapS)).level(0).xyz;
      c.addAssign(
        h
          .mul(h)
          .mul(look.lamp)
          .mul(smoothstep(0.06, 0.25, R.y))
          .mul(9),
      );
    });
    return mix(floorCol, c, smoothstep(-0.05, 0.015, R.y));
  };
  /** Read the scenery's shadows from another map from now on. */
  const useShadow = (map: THREE.DepthTexture) => {
    sunNode.value = map;
  };
  return { maps, useShadow, grit, lod, sunlight, lampsAt, lightAt, fogTint, air, skyAt, mirrorAt };
}
