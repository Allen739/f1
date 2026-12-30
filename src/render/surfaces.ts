import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { direction, linear, paletteOf, rgb, type Mood } from './palette.ts';
import { FLAG, ROLE, ROLES } from './roles.ts';
import { HUBS, PART } from './carModel.ts';
import { LETTER_ROWS } from './lettering.ts';

// The shader language's types are far stricter than its behaviour, so shader code is left untyped.
export const T = TSL as any; type N = any;
const {
  attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, Fn, float, int, vec2, vec3, vec4, mat3,
  uniform, uniformArray, varying, mix, smoothstep, step, clamp, fract, floor, abs, max, min, sin, cos, dot, length, normalize, exp,
  pow, log2, atan, asin, acos, select, texture, outputStruct, faceDirection, fwidth, modelWorldMatrix, positionLocal, If,
  screenCoordinate, Discard,
} = T;

/** Everything the shaders share. Colours are linear; one mood of palette and light is blended by writing here. */
export const look = {
  pal: uniformArray(Array.from({ length: ROLES * 2 }, () => new THREE.Vector3()), 'vec3') as N,
  sky: uniformArray(Array.from({ length: 6 }, () => new THREE.Vector3()), 'vec3') as N,
  sea: uniformArray(Array.from({ length: 4 }, () => new THREE.Vector3()), 'vec3') as N,
  ink: uniform(new THREE.Vector3()) as N, fog0: uniform(new THREE.Vector3()) as N, fog1: uniform(new THREE.Vector3()) as N,
  win: uniform(new THREE.Vector3()) as N, sunCol: uniform(new THREE.Vector3()) as N, skyAmb: uniform(new THREE.Vector3()) as N, gndAmb: uniform(new THREE.Vector3()) as N,
  sun: uniform(new THREE.Vector3(0, 1, 0)) as N, disc: uniform(new THREE.Vector3(1, 0, 0)) as N, sunOn: uniform(1) as N, sunPow: uniform(2) as N,
  fogD: uniform(2600) as N, lamp: uniform(0) as N, time: uniform(0) as N, tint: uniform(new THREE.Vector3(1, 1, 1)) as N,
  /** World to shadow-map space, for the still scenery and for the moving cars. */
  shadowM: uniform(new THREE.Matrix4()) as N, carFit: uniform(new THREE.Vector4(1, 0, 0, 0)) as N, carFitZ: uniform(new THREE.Vector2(1, 0)) as N,
  texel: uniform(1 / 2048) as N, carTexel: uniform(1 / 1024) as N,
  /** Size of one screen pixel in render lines, used by the ghost dissolve and grain. */
  px: uniform(1) as N, inside: uniform(0) as N, hype: uniform(0.35) as N,
  /** How wet the world is: 0 dry, 1 soaked with rain falling. */ wet: uniform(0) as N,
};

export function setMood(m: Mood) {
  paletteOf(m).forEach((c, i) => look.pal.array[i].copy(c));
  m.sky.forEach((h, i) => look.sky.array[i].copy(linear(h)));
  m.sea.forEach((h, i) => look.sea.array[i].copy(linear(h)));
  look.ink.value.copy(linear(m.ink)); look.fog0.value.copy(linear(m.fog[0])); look.fog1.value.copy(linear(m.fog[1])); look.win.value.copy(linear(m.win));
  look.sunCol.value.copy(linear(m.sunCol)); look.skyAmb.value.copy(linear(m.skyAmb)); look.gndAmb.value.copy(linear(m.gndAmb));
  look.fogD.value = m.fogD; look.lamp.value = m.lamp; look.sunOn.value = m.sun[2]; look.sunPow.value = m.sunPow;
  look.sun.value.copy(direction(m.sun[0], m.sun[1])); look.disc.value.copy(direction(m.disc[0], m.disc[1]));
  look.tint.value.set(1, 1, 1).lerp(rgb(m.shade), m.shadeMix).multiplyScalar(1.02);
}

const FLAT = (n: N) => varying(n).setInterpolation(THREE.InterpolationSamplingType.FLAT, THREE.InterpolationSamplingMode.EITHER);
const hash2 = Fn(([p]: N[]) => { const q = fract(p.mul(vec2(123.34, 456.21))).toVar(); q.addAssign(dot(q, q.add(45.32))); return fract(q.x.mul(q.y)); });
/** Smooth value noise and a four-octave fbm used for cloud decks, wave swells and plaster weathering. */
const vnoise = Fn(([p]: N[]) => {
  const i = floor(p), f = fract(p), u = f.mul(f).mul(vec2(3, 3).sub(f.mul(2)));
  const a = hash2(i), b = hash2(i.add(vec2(1, 0))), c = hash2(i.add(vec2(0, 1))), d = hash2(i.add(vec2(1, 1)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
});
const fbm2 = Fn(([p]: N[]) => vnoise(p).mul(0.5)
  .add(vnoise(p.mul(2.07).add(vec2(17.3, 9.1))).mul(0.25))
  .add(vnoise(p.mul(4.13).add(vec2(4.7, 23.5))).mul(0.125))
  .add(vnoise(p.mul(8.31).add(vec2(31.1, 2.3))).mul(0.0625))
  .div(0.9375));

/** Light the scene in linear space, roll the highlights off, then encode to the screen. */
export const enc = (c: N) => pow(clamp(c, 0, 1), vec3(1 / 2.2));
export const film = (x: N) => { const m = max(x, vec3(0, 0, 0)); return m.mul(m.mul(2.2).add(0.12)).div(m.mul(m.mul(2.05).add(0.72)).add(0.14)); };

/** Kept for the particle shaders: they return their colour directly now. */
export const two = (body: () => [N, N]) => Fn(() => body()[0])();

export type Maps = { shadow: THREE.DepthTexture; car: THREE.DepthTexture; letters: THREE.Texture };

export function makeSurfaces(maps: Maps) {
  const tap = (map: THREE.DepthTexture, uv: N, z: N) => texture(map, uv).compare(z);
  /** Two soft taps for the scenery's shadow and, near the action, two for the cars'. Both maps share one light, so one position serves both. */
  const sunlight = (sh: N, cars = true, z0 = 0.0009) => {
    const e = abs(sh.xy.sub(0.5)), o = look.texel, z = sh.z.sub(z0), q = vec2(o.mul(0.95), o.mul(-0.35)), q2 = vec2(o.mul(0.35), o.mul(0.95));
    const a = tap(maps.shadow, sh.xy.sub(q), z).add(tap(maps.shadow, sh.xy.add(q), z)).add(tap(maps.shadow, sh.xy.sub(q2), z)).add(tap(maps.shadow, sh.xy.add(q2), z)).mul(0.25);
    const wide = select(max(e.x, e.y).greaterThan(0.495), float(1), a);
    if (!cars) return wide;
    const c = sh.xy.mul(look.carFit.x).add(look.carFit.yz), f = abs(c.sub(0.5)), w = look.carTexel.mul(0.9), y = sh.z.mul(look.carFitZ.x).add(look.carFitZ.y).sub(0.0016), k = vec2(w, w.mul(-0.4));
    const b = tap(maps.car, c.sub(k), y).add(tap(maps.car, c.add(k), y)).mul(0.5);
    return min(wide, select(max(f.x, f.y).greaterThan(0.49), float(1), b));
  };

  /** Quay lamps: a 40 m rhythm of warm pools along the start straight. */
  const lampAt = (w: N) => {
    const x = w.x.sub(floor(w.x.div(40)).mul(40)).sub(20);
    const d = vec2(x.mul(0.82), w.z.add(3.5).mul(0.95));
    const along = smoothstep(-200, -150, w.x).mul(float(1).sub(smoothstep(30, 48, w.z)));
    const height = float(1).sub(smoothstep(14, 20, w.y));
    return exp(d.x.mul(d.x).add(d.y.mul(d.y)).negate().div(150)).mul(along).mul(height);
  };
  /** Soft coloured glow from the old town and lighthouse district after dark. */
  const upLight = (w: N) => {
    const a = w.xz.sub(vec2(-170, -300)), b = w.xz.sub(vec2(-828, 62));
    return max(float(1).sub(smoothstep(30, 48, length(a))), float(1).sub(smoothstep(12, 30, length(b))));
  };
  const fogTint = (w: N) => {
    const d = normalize(vec3(w.x.sub(cameraPosition.x), 0, w.z.sub(cameraPosition.z)).add(vec3(0.0001, 0, 0.0001)));
    const s = normalize(look.disc.xz);
    return mix(look.fog1, look.fog0, smoothstep(-0.2, 0.95, dot(d.xz, s)));
  };
  /** Sun, sky/ground ambient, lamp pools, district washes: linear light multiplied by a surface's albedo. */
  const lightAt = (w: N, N: N, sh: N, ao: N) => {
    const down = N.y.mul(0.5).add(0.5);
    const amb = mix(look.gndAmb, look.skyAmb, down).mul(mix(float(0.45), float(1), ao));
    let lc = look.sunCol.mul(max(dot(N, look.sun), 0)).mul(sh).mul(look.sunOn).add(amb.mul(0.62));
    const lp = lampAt(w).mul(look.lamp);
    lc = lc.add(vec3(1.0, 0.93, 0.8).mul(lp).mul(down.mul(1.5).add(0.45)).mul(1.45));
    const up = upLight(w).mul(look.lamp);
    const wash = mix(vec3(1.4, 0.55, 0.75), vec3(0.35, 0.9, 1.35), smoothstep(-20, 20, w.x.add(170)))
      .mul(up).mul(1.15).mul(float(1).sub(N.y.mul(0.35))).mul(exp(max(float(0), w.y.sub(48)).mul(-0.012)));
    lc = lc.add(wash);
    // After dark, distant blocks pick up coral, magenta and cyan floodlight washes.
    const night = smoothstep(0.5, 0.9, look.lamp);
    const town = float(1).sub(smoothstep(-64, -56, w.z)).mul(float(1).sub(smoothstep(90, 110, w.y)));
    const h = hash2(floor(vec2(w.x.div(46), w.z.div(40))));
    const washCol = select(h.lessThan(0.33), vec3(1.3, 0.5, 0.2), select(h.lessThan(0.66), vec3(0.9, 0.25, 0.8), vec3(0.15, 0.75, 0.95)));
    lc = lc.add(washCol.mul(night.mul(town).mul(float(1).sub(down.mul(0.6))).mul(0.22)));
    return lc;
  };
  /** Roll off, settle into haze and encode. High ground stays clearer so the hills read against the sky. */
  const atmosphere = (col: N, w: N, dist: N) => {
    const c = film(col.mul(1.2));
    const far = float(1).sub(exp(dist.negate().div(look.fogD)));
    const high = mix(float(1), float(0.5), smoothstep(0, 140, w.y));
    return enc(mix(c, fogTint(w), far.mul(high)));
  };

  const tag = attribute('tag', 'vec4'), nrm = attribute('nrm', 'vec4'), uv = attribute('uv', 'vec2'), byte = (n: N) => n.mul(255).add(0.5).toInt();

  /** The surface used by all still scenery. Variants add windows, lettering, the racing line or wind. */
  const scenery = (kind: 'plain' | 'facade' | 'sign' | 'road' | 'flag') => {
    const m = new THREE.NodeMaterial(); m.side = THREE.DoubleSide; m.name = kind;
    let pos: N = attribute('position', 'vec3');
    if (kind === 'flag') { const u = uv.x, t = look.time.mul(6.5).sub(u.mul(5.6)).add(tag.z.mul(40)); pos = pos.add(vec3(u.mul(-0.12), sin(t.mul(0.7)).mul(u).mul(0.1).sub(u.mul(u).mul(0.25)), sin(t).mul(u).mul(0.36))); }
    const role = byte(tag.x), role2 = byte(tag.y), flags = byte(tag.w), n3 = nrm.xyz, ao = clamp(nrm.w, 0, 1), is = (bit: number) => flags.div(int(bit)).mod(int(2)).equal(int(1));
    const base = FLAT(look.pal.element(role)), accent = FLAT(look.pal.element(role2)), fSeed = FLAT(tag.z);
    const facing = dot(n3, look.sun), spos = pos.add(n3.mul(select(facing.greaterThan(0), float(0.12), float(-0.12))));
    const sh = varying(look.shadowM.mul(vec4(spos, 1)).xyz), W = varying(pos), vN = varying(n3), vUv = varying(uv);
    const fGlow = FLAT(select(is(FLAG.GLOW), float(1), float(0)));
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(pos, 1)).toVar();
    m.vertexNode = clip; ownVertex(m);
    m.fragmentNode = Fn(() => {
      const N = normalize(vN).mul(faceDirection).toVar(), view = cameraPosition.sub(W), dist = length(view).toVar(), V = view.div(dist);
      const L = base.toVar(); let emission: N = vec3(0, 0, 0); let windowGlow: N = float(0);
      if (kind === 'facade') {
        const c = vec2(vUv.x, vUv.y.negate().div(2.9)), f = fract(c), id = floor(c);
        const w = fwidth(c).mul(0.7).add(0.0001), blur = smoothstep(0.35, 0.9, max(w.x, w.y)), inv = w.mul(2).reciprocal();
        const box = (a: [number, number], b: [number, number]) => { const q = clamp(min(f.sub(vec2(...a)), vec2(...b).sub(f)).mul(inv).add(0.5), 0, 1); return q.x.mul(q.y); };
        const win = mix(box([0.335, 0.2], [0.665, 0.715]), float(0.16), blur);
        const shutters = mix(max(box([0.155, 0.2], [0.31, 0.715]), box([0.69, 0.2], [0.845, 0.715])).mul(step(0.34, fract(fSeed.mul(17.0)))), float(0.12), blur);
        const mull = max(max(box([0.486, 0.2], [0.514, 0.715]), box([0.335, 0.373], [0.665, 0.398])), box([0.335, 0.2], [0.665, 0.224]));
        const sill = box([0.3, 0.152], [0.7, 0.194]);
        // Plaster picks up a little variation from building to building, then shutters, glass, pale frames.
        L.mulAssign(float(0.955).add(hash2(vec2(fSeed.mul(57.3), 3.1)).mul(0.09)));
        const shutter = mix(base.mul(0.7), look.pal.element(int(ROLE.ACC3)), 0.17);
        const slat = float(1).sub(float(0.12).mul(float(1).sub(blur)).mul(step(0.5, fract(f.y.mul(16)))));
        L.assign(mix(L, shutter.mul(slat), shutters.mul(float(1).sub(blur.mul(0.7)))));
        const skyRef = look.sky.element(int(4)).mul(0.42).add(look.fog1.mul(0.14));
        const glass = mix(vec3(0.012, 0.018, 0.046), skyRef, smoothstep(0.2, 0.72, f.y).mul(0.55).add(0.12));
        L.assign(mix(L, glass, win));
        const frameCol = mix(base, vec3(0.86, 0.84, 0.8), 0.55).mul(0.94);
        L.assign(mix(L, frameCol, max(mull.mul(win), sill).mul(float(1).sub(blur.mul(0.55)))));
        // Windows warm up one room at a time as the lamps come on.
        const blind = hash2(id.add(vec2(37, 14))).mul(0.34).add(0.26), on = step(hash2(id.add(vec2(fSeed.mul(31.7), fSeed.mul(13.1)))), mix(float(0.02), float(0.56), smoothstep(0.05, 0.8, look.lamp)));
        const roomShade = mix(float(0.55), float(1.0), smoothstep(blind, blind.add(0.03), f.y));
        windowGlow = win.mul(on).mul(smoothstep(0.04, 0.65, look.lamp)).mul(roomShade).mul(float(1).sub(blur.mul(0.5)));
      }
      if (kind === 'sign') {
        const t0 = texture(maps.letters, vUv).r, w = fwidth(t0).mul(0.6).add(0.02);
        L.assign(mix(L, accent, smoothstep(float(0.5).sub(w), w.add(0.5), t0)));
        emission = L.mul(look.lamp.mul(0.22).add(0.02));
      }
      if (kind === 'road') {
        // Sun-bleached street asphalt: aggregate, rubbered racing line, repair patches, tar seams, drains and manholes.
        const lat = vUv.x, along = vUv.y, across = abs(lat), detail = float(1).sub(smoothstep(14, 46, dist));
        const grain = hash2(floor(vUv.mul(vec2(24, 38)))).sub(0.5), mott = fbm2(vec2(lat.mul(0.22), along.mul(0.12)).add(vec2(7.1, 3.4))).sub(0.5);
        const gx = across.sub(sin(along.mul(0.012)).mul(1.1)).div(2.6), groove = exp(gx.mul(gx).negate());
        const gx2 = across.sub(sin(along.mul(0.008).add(1.4)).mul(1.8).add(1.2)).div(0.85), groove2 = exp(gx2.mul(gx2).negate());
        L.mulAssign(float(1).sub(groove.mul(0.2)).sub(groove2.mul(0.12)).add(mott.mul(0.09)).sub(grain.mul(detail).mul(0.055)));
        // Longitudinal seam and lightly polished outer lanes.
        L.mulAssign(float(1).sub(smoothstep(6.15, 7.0, across).mul(0.07).add(smoothstep(5.35, 6.0, across).mul(0.06))));
        // repaired strips: a subtly different tone bounded by dark tar lines
        const pSeg = floor(along.div(41.0)), pF = fract(along.div(41.0)).mul(41.0);
        const pC = hash2(vec2(pSeg, 7.7)).sub(0.5).mul(8.5), pW = hash2(vec2(pSeg, 3.1)).mul(2.4).add(0.9), pL = hash2(vec2(pSeg, 5.9)).mul(20).add(7);
        const pOn = step(0.42, hash2(vec2(pSeg, 17.3))).mul(step(abs(lat.sub(pC)), pW)).mul(step(pF, pL));
        const pTone = hash2(vec2(pSeg, 4.4)).sub(0.5).mul(0.17);
        const pEdge = max(float(1).sub(smoothstep(0.025, 0.085, abs(abs(lat.sub(pC)).sub(pW)))), float(1).sub(smoothstep(0.025, 0.085, abs(pF.sub(pL)))));
        L.mulAssign(float(1).add(pOn.mul(pTone))).mulAssign(float(1).sub(pOn.mul(pEdge).mul(0.42)));
        // irregular tar crack wandering down the road
        const cn = vnoise(vec2(lat.mul(1.15).add(along.mul(0.07)), along.mul(0.36)));
        const crackOn = step(0.72, hash2(vec2(floor(along.div(31.0)), 2.2))).mul(float(1).sub(smoothstep(0.003, 0.016, abs(cn.sub(0.5)))));
        L.mulAssign(float(1).sub(crackOn.mul(detail).mul(0.24)));
        // expansion joints every 12 m, fading in the distance
        const jw = fwidth(along).add(0.015), jn = abs(fract(along.div(12)).sub(0.5)).mul(12);
        L.mulAssign(float(1).sub(float(1).sub(smoothstep(0.02, jw.add(0.03), jn)).mul(detail).mul(0.16)));
        // drainage grates run beside the barriers each 28 m
        const gPos = fract(along.div(28.0)).sub(0.5).mul(28.0);
        const grate = step(abs(gPos), 0.46).mul(smoothstep(5.9, 6.02, across)).mul(float(1).sub(smoothstep(6.46, 6.58, across)));
        const bars = step(0.32, fract(along.mul(3.1)));
        L.assign(mix(L, mix(vec3(0.035, 0.04, 0.05), vec3(0.16, 0.17, 0.19), bars), grate.mul(0.88)));
        // cast-iron manhole covers, one every 73 m or so
        const mSeg = floor(along.div(73.0)), mS = fract(along.div(73.0)).mul(73.0);
        const mX = lat.sub(hash2(vec2(mSeg, 9.3)).sub(0.5).mul(9.0)), mY = mS.sub(hash2(vec2(mSeg, 5.1)).mul(48).add(12));
        const mr = length(vec2(mX, mY)), mOn = step(0.3, hash2(vec2(mSeg, 12.4)));
        const cover = float(1).sub(smoothstep(0.34, 0.385, mr)), mRing = float(1).sub(smoothstep(0.25, 0.31, mr));
        const mTone = mix(vec3(0.11, 0.12, 0.14), vec3(0.2, 0.21, 0.23), mRing.mul(0.6).add(step(0.5, fract(lat.mul(7)).add(fract(mS.mul(7)))).mul(0.25)));
        L.assign(mix(L, mTone, cover.mul(mOn).mul(0.86)));
        // oil drips and scorched rubber around the racing line
        const stain = smoothstep(0.66, 0.85, vnoise(vec2(lat.mul(0.42), along.mul(0.31)))).mul(groove).mul(detail);
        L.mulAssign(float(1).sub(stain.mul(0.22)));
        const tunnel = step(0.9, fSeed);
        L.assign(mix(L, L.mul(vec3(0.6, 0.64, 0.74)), tunnel));
        // faint sky sheen on the asphalt at grazing angles
        const viewT = normalize(cameraPosition.sub(W)), graze = pow(float(1).sub(clamp(viewT.y, 0, 1)), 4);
        emission = emission.add(mix(look.fog1, look.sky.element(int(4)), 0.5).mul(graze).mul(mix(float(0.1), float(0.05), tunnel)));
        emission = emission.add(vec3(0.05, 0.058, 0.078).mul(tunnel).mul(float(0.55).add(look.lamp.mul(1.15))));
      }
      // Sun-baked terracotta tile courses on roofs, weathered plaster streaks on walls.
      if (kind === 'plain') {
        const roof = role.equal(int(ROLE.ROOF)).or(role.equal(int(ROLE.ROOF2)));
        const rt = abs(fract(W.x.add(W.z).mul(0.62)).sub(0.5)).mul(2.0);
        const rows = abs(fract(W.y.mul(0.82).add(W.x.add(W.z).mul(0.28))).sub(0.5)).mul(2.0);
        const tile = max(smoothstep(0.86, 0.99, rt), smoothstep(0.84, 0.98, rows)).mul(roof.toFloat()).mul(float(1).sub(smoothstep(30, 120, dist)));
        L.mulAssign(float(1).sub(tile.mul(0.16)));
      }
      if (kind === 'facade') {
        const streak = vnoise(vec2(vUv.x.mul(0.65).add(fSeed.mul(17.0)), vUv.y.mul(0.12))).sub(0.5);
        L.mulAssign(float(1).add(streak.mul(0.12)).mul(float(1).sub(smoothstep(0.35, 1.0, vUv.y.negate().div(12)).mul(0.08))));
      }
      const shf = sunlight(sh, kind !== 'facade' && kind !== 'flag');
      const lc = lightAt(W, N, shf, ao);
      const lit = L.mul(lc).add(emission);
      const glowCol = L.mul(float(0.88).add(look.lamp.mul(0.55))).add(emission);
      const col = atmosphere(mix(lit, glowCol, fGlow), W, dist);
      if (kind === 'facade') col.assign(mix(col, enc(look.win.mul(1.28)), windowGlow.mul(0.94)));
      return vec4(col, 1);
    })();
    return m;
  };

  // ---- cars: every car on the track in one draw. Each instance brings its position, wheel turn, wheel lift and team.
  const row = (i: number) => attribute(`row${i}`, 'vec4');
  const carVertex = () => {
    const P0 = attribute('position', 'vec3'), part = byte(tag.w), A = row(3), B = row(4), C = row(5);
    const p = P0.toVar(), n = nrm.xyz.toVar(), rot = (v: N, s: N, c: N, axis: 'x' | 'y') => axis === 'x' ? vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c))) : vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    HUBS.forEach((h, i) => If(part.equal(int(i + 1)), () => { const hub = vec3(...h), a = [A.x, A.y, A.z, A.w][i].negate(), s = sin(a), c = cos(a), q = rot(p.sub(hub), s, c, 'x').toVar(), k = rot(n, s, c, 'x').toVar(); if (i < 2) { const e = sin(C.x), f = cos(C.x); q.assign(rot(q, e, f, 'y')); k.assign(rot(k, e, f, 'y')); } p.assign(q.add(hub).add(vec3(0, [B.x, B.y, B.z, B.w][i], 0))); n.assign(k); }));
    If(part.equal(int(PART.WHEEL)), () => { const o = vec3(0, 0.645, -0.48), s = sin(C.x.mul(3.4)), c = cos(C.x.mul(3.4)), q = p.sub(o).toVar(); p.assign(vec3(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)), q.z).add(o)); });
    If(part.equal(int(PART.DRIVER)).and(look.inside.greaterThan(0.5)).and(C.y.lessThan(0.5)), () => { p.assign(vec3(0, 0.3, 0)); });
    // Buckle the front planes and twist the rear aerofoil in both render and shadow passes.
    const wings = row(6), side = smoothstep(-0.55, 0.55, P0.x);
    const nose = smoothstep(2.38, 3.09, P0.z.negate()).mul(mix(wings.x, wings.y, side));
    const tail = smoothstep(1.94, 2.38, P0.z).mul(mix(wings.z, wings.w, side)).mul(smoothstep(0.4, 0.8, P0.y));
    const fold = abs(P0.x).mul(0.34).add(0.06);
    p.addAssign(vec3(P0.x.mul(nose.add(tail)).mul(-0.16), nose.mul(fold).sub(tail.mul(fold.add(0.15))), nose.mul(0.44).sub(tail.mul(0.21))));
    // Detachable bodywork: the physics model clears a bit per torn-off piece and the matching vertices fold into nothing.
    const bits = row(7).x.add(0.5).toInt(), has = (k: number) => bits.div(int(1 << k)).mod(int(2)).equal(int(1));
    const gone = part.equal(int(PART.WING_L)).and(has(0))
      .or(part.equal(int(PART.WING_R)).and(has(1)))
      .or(part.equal(int(PART.REAR_WING)).and(has(2))).or(part.equal(int(PART.SPONSOR)).and(has(2))).or(part.equal(int(PART.NUM_WING)).and(has(2)))
      .or(part.equal(int(PART.NOSE)).and(has(3))).or(part.equal(int(PART.NUM_NOSE)).and(has(3)))
      .or(part.equal(int(PART.COVER)).and(has(4))).or(part.equal(int(PART.NUM_FIN)).and(has(4)))
      .or(part.equal(int(PART.MIRROR_L)).and(has(5))).or(part.equal(int(PART.MIRROR_R)).and(has(6)))
      .or(part.equal(int(PART.BARGE)).and(has(7)));
    p.assign(select(gone, vec3(0, 0, 0), p));
    const h = vec4(p, 1), W = vec3(dot(row(0), h), dot(row(1), h), dot(row(2), h)), Nw = vec3(dot(row(0).xyz, n), dot(row(1).xyz, n), dot(row(2).xyz, n));
    return { W, Nw, part, C, P0 };
  };
  const carPosition = Fn(() => { const { W } = carVertex(); return W; });
  const car = new THREE.NodeMaterial(); car.name = 'car'; car.side = THREE.DoubleSide;
  {
    const vNormal = T.varyingProperty('vec3', 'vCarN'), W = T.varyingProperty('vec3', 'vCarW'), vsh = T.varyingProperty('vec3', 'vCarSh'), vLocal = T.varyingProperty('vec3', 'vCarL');
    const both = Fn(() => { const { W: w, Nw, P0 } = carVertex(); vLocal.assign(P0); vNormal.assign(Nw); return w; });
    const C = row(5), team = C.y, r0 = byte(tag.x), r1 = byte(tag.y), shift = (r: N) => select(r.greaterThanEqual(int(ROLE.CAR0)), r.add(team.mul(3).add(0.5).toInt()), r), a = shift(r0), b = shift(r1), part = tag.w.mul(255);
    const L = FLAT(look.pal.element(a)), L2 = FLAT(look.pal.element(b));
    const info = FLAT(vec4(part, tag.z, team, C.z.mod(2))), ghost = FLAT(floor(C.z.mul(0.5)).div(8)), role = FLAT(a.toFloat());
    const worn = FLAT(clamp(max(max(row(6).x, row(6).y), max(row(6).z, row(6).w)), 0, 1));
    car.vertexNode = Fn(() => { const w = both().toVar(); W.assign(w); const n = normalize(vNormal), s = n.mul(select(dot(n, look.sun).greaterThan(0), float(0.045), float(-0.045))); vsh.assign(look.shadowM.mul(vec4(w.add(s), 1)).xyz); return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1)); })();
    car.fragmentNode = Fn(() => {
      const dissolve = hash2(floor(screenCoordinate.xy.div(look.px.mul(2.4))));
      Discard(ghost.greaterThan(0.02).and(dissolve.lessThan(ghost.mul(0.98))));
      const view = cameraPosition.sub(W), dist = length(view).toVar(), V = view.div(dist), n = normalize(vNormal).toVar(); n.assign(n.mul(select(dot(n, V).lessThan(0), float(-1), float(1))));
      const P = vLocal, l = L.toVar(), isNum = abs(info.x.sub(PART.NUMBER)).lessThan(0.5).or(info.x.greaterThan(17.5).and(info.x.lessThan(20.5))), isSp = abs(info.x.sub(PART.SPONSOR)).lessThan(0.5).or(abs(info.x.sub(PART.DECAL)).lessThan(0.5)), q = uv.toVarying();
      const glyph = select(isNum, float(8).add(info.z), T.array([4, 7, 6, 1, 2, 3, 0, 5].map((x) => float(x))).element(info.z.add(0.5).toInt()));
      const t0 = texture(maps.letters, vec2(select(isNum, q.x.mul(0.25).add(0.375), q.x), float(1).sub(glyph.add(1).sub(q.y).div(LETTER_ROWS)))).r;
      const tw = fwidth(t0).mul(0.6).add(0.02), mask = smoothstep(float(0.5).sub(tw), tw.add(0.5), t0);
      Discard(isNum.and(mask.lessThan(0.5)));
      l.assign(mix(l, L2, mask.mul(select(isSp, float(1), float(0)))));
      // Close-up material detail: a 2x2 carbon twill and fine rubber grain fade out before they can alias at race distance.
      const close = smoothstep(18, 4, dist), isCarbon = step(abs(role.sub(float(ROLE.CARBON))), 0.5), isTyre = step(abs(role.sub(float(ROLE.TYRE))), 0.5);
      const weave = sin(P.x.mul(190).add(P.z.mul(130))).mul(sin(P.y.mul(190).sub(P.z.mul(105)))).mul(0.5).add(0.5);
      const rubber = vnoise(vec2(P.z.mul(16).add(P.x.mul(8)), P.y.mul(15).sub(P.z.mul(5)))).sub(0.5);
      l.assign(l.mul(mix(float(1), weave.mul(0.36).add(0.82), isCarbon.mul(close).mul(0.9))));
      l.assign(l.mul(float(1).add(rubber.mul(0.22).mul(isTyre).mul(close))));
      const sh = sunlight(vsh), lc = lightAt(W, n, sh, float(1)), paint = step(31.5, role).toVar(), glass = step(abs(role.sub(float(ROLE.GLASS))), 0.5), night = clamp(look.lamp, 0, 1);
      const nv = max(dot(n, V), 0), refl = n.mul(nv.mul(2)).sub(V);
      const env = mix(look.fog1, look.sky.element(int(4)), smoothstep(-0.05, 0.6, refl.y));
      let col = l.mul(lc).mul(1.12).toVar();
      // Clear coat catches a cool sky reflection at grazing angles, paint takes a tight sun highlight; glass mirrors and visor get a harder glint.
      col.addAssign(env.mul(nv.oneMinus().pow(4).mul(paint.mul(0.32).add(glass.mul(0.22)).add(0.03)).add(0.01)));
      const H = normalize(look.sun.add(V));
      col.addAssign(look.sunCol.mul(pow(max(dot(n, H), 0), 90)).mul(sh).mul(look.sunOn).mul(paint.mul(0.6).add(glass.mul(0.55)).add(0.35)).mul(1.55));
      const lm = dot(col, vec3(0.3, 0.6, 0.1));
      col.assign(max(vec3(0, 0, 0), mix(vec3(lm, lm, lm), col, 1.22)));
      // Brake discs glow through the spokes under hard braking; exhaust tips pick up heat tinting from straw to blue.
      const hot = smoothstep(0.3, 0.86, info.w), wyz = min(length(P.yz.sub(vec2(0.36, -1.9))), length(P.yz.sub(vec2(0.365, 1.6))));
      const disc = float(1).sub(smoothstep(0.145, 0.195, wyz)).mul(step(abs(role.sub(float(ROLE.LIGHTMETAL))), 0.5));
      col.assign(mix(col, col.add(vec3(1.75, 0.4, 0.055)), disc.mul(hot).mul(0.85)));
      const pipe = smoothstep(1.84, 2.24, P.z).mul(float(1).sub(smoothstep(0.47, 0.54, P.y))).mul(smoothstep(0.25, 0.3, P.y)).mul(float(1).sub(smoothstep(0.1, 0.16, abs(P.x)))).mul(step(abs(role.sub(float(ROLE.METAL))), 0.5));
      const heatCol = mix(vec3(1.35, 0.9, 0.46), vec3(0.62, 0.7, 1.45), smoothstep(2.02, 2.3, P.z));
      col.assign(mix(col, col.mul(heatCol).mul(1.35), pipe.mul(0.72)));
      // Scuffed, dusty paint where the bodywork has taken a beating.
      col.assign(mix(col, col.mul(vec3(0.62, 0.58, 0.55)).add(vec3(0.03, 0.026, 0.022)), worn.mul(0.4)));
      col.assign(atmosphere(col, W, dist));
      // Tail lamps brighten under braking and after dark; the lamp clusters glow warm at night.
      const isLight = step(abs(info.x.sub(PART.LIGHT)), 0.5), brake = smoothstep(0.3, 0.75, info.w), tailAmt = max(brake.mul(0.86), isLight.mul(night).mul(0.62));
      col.assign(mix(col, vec3(1.0, 0.23, 0.12), isLight.mul(tailAmt)));
      const bulb = step(abs(role.sub(float(ROLE.LAMP))), 0.5).mul(night);
      col.assign(mix(col, vec3(1.0, 0.93, 0.72), bulb));
      return vec4(col, 1);
    })();
  }
  const depth = (position: N) => { const m = new THREE.NodeMaterial(); m.side = THREE.DoubleSide; m.colorWrite = false; m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(position, 1)); m.fragmentNode = vec4(1); return m; };
  const shadow = ownVertex(depth(attribute('position', 'vec3'))), carShadow = depth(carPosition());

  // ---- crowd: one small figure, thousands of instances, all movement in the vertex shader
  const crowd = new THREE.NodeMaterial(); crowd.name = 'crowd'; crowd.side = THREE.DoubleSide;
  {
    const spot = attribute('spot', 'vec4'), who = attribute('who', 'vec4'); // xyz + turn; shirt, skin, height, seed (+1 = waving)
    const seed = fract(who.w), waving = step(1, who.w), part = byte(tag.w), beat = look.time.mul(seed.mul(3).add(7)).add(seed.mul(50)), hop = max(0, sin(beat)).mul(look.hype).mul(0.22);
    const P0 = attribute('position', 'vec3'), arm = part.equal(int(1)).or(part.equal(int(2)));
    const sign = select(part.equal(int(1)), float(-1), float(1));
    const cheer = waving.mul(select(part.equal(int(1)), step(0.34, seed), float(1)));
    const angle = sign.mul(cheer.mul(sin(beat).mul(0.29).add(2.53)).add(0.05));
    const rotate = (q: N) => vec3(q.x.mul(cos(angle)).sub(q.y.mul(sin(angle))), q.x.mul(sin(angle)).add(q.y.mul(cos(angle))), q.z);
    const shoulder = vec3(sign.mul(0.19), 1.24, 0);
    const cap = select(part.equal(int(3)), step(0.48, seed), float(1));
    const p = select(arm, rotate(P0.sub(shoulder)).add(shoulder), P0).mul(vec3(1, who.z, 1)).mul(cap);
    const s = sin(spot.w), c = cos(spot.w), turn = (v: N) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    const w = turn(p).add(spot.xyz).add(vec3(0, hop.mul(waving), 0)), n = turn(select(arm, rotate(nrm.xyz), nrm.xyz));
    const slot = byte(tag.x), rN = select(slot.equal(int(ROLE.SKIN)), who.y.add(0.5).toInt(), select(slot.equal(int(ROLE.HULL)), who.x.add(0.5).toInt(), slot));
    const base = FLAT(look.pal.element(rN)), clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1)).toVar(), W = varying(w), vN = varying(n), sh = varying(look.shadowM.mul(vec4(w, 1)).xyz);
    crowd.vertexNode = clip;
    crowd.fragmentNode = Fn(() => {
      const N = normalize(vN).mul(faceDirection), view = cameraPosition.sub(W), dist = length(view).toVar();
      const lc = lightAt(W, N, sunlight(sh, false), float(1));
      return vec4(atmosphere(base.mul(lc), W, dist), 1);
    })();
  }

  // ---- sky, drawn last so only the pixels nothing else covered are paid for
  const backdrop = (name: string) => { const m = new THREE.NodeMaterial(); m.name = name; m.side = THREE.DoubleSide; m.depthWrite = false; return m; };
  const sky = backdrop('sky');
  {
    const xy = attribute('position', 'vec3').xy, ray = varying(cameraWorldMatrix.mul(vec4(xy.x.div(cameraProjectionMatrix.element(int(0)).x), xy.y.div(cameraProjectionMatrix.element(int(1)).y), -1, 0)).xyz);
    sky.vertexNode = vec4(xy, 1, 1);
    sky.fragmentNode = Fn(() => {
      const D = normalize(ray), s = normalize(look.disc), deg = 180 / Math.PI, a = acos(clamp(dot(D, s), -1, 1)).mul(deg), el = asin(D.y).mul(deg);
      const daz = atan(D.x.mul(s.z).sub(D.z.mul(s.x)), dot(D.xz, s.xz)), S = (i: number) => look.sky.element(int(i));
      const night = smoothstep(0.5, 0.85, look.lamp), t = clamp(el.div(62), 0, 1);
      // Peach horizon to lilac middle to periwinkle zenith, then a warm halo around the low sun (or a cool moon).
      let c = mix(S(2), S(3), smoothstep(0, 0.2, t)).toVar();
      c.assign(mix(c, S(4), smoothstep(0.12, 0.42, t))); c.assign(mix(c, S(5), smoothstep(0.35, 0.9, t)));
      c.assign(mix(c, S(1), exp(a.negate().div(16)).mul(mix(float(0.95), float(0.35), night))));
      c.assign(c.add(S(0).mul(exp(a.negate().div(3.6)).mul(mix(float(0.55), float(0.15), night)))));
      const radius = mix(2.25, 1.5, night), disc = float(1).sub(smoothstep(radius.sub(0.14), radius.add(0.14), a));
      c.assign(mix(c, S(0).mul(1.05), disc));
      // Wind-drawn cloud layers: high cirrus streak plus low cumulus, lit from the sun or moon side and drifting slowly.
      const skyUp = max(D.y, float(0.06)), cuv = vec2(D.x.div(skyUp), D.z.div(skyUp)).mul(0.46);
      const wind = vec2(look.time.mul(0.004), look.time.mul(0.0022)), drift = cuv.add(wind);
      const cscale = vec2(1.35, 1.95);
      const nLow = fbm2(drift.mul(cscale)), nFine = fbm2(drift.mul(cscale.mul(3.4)).add(vec2(27.3, 8.1)).sub(wind.mul(1.4)));
      const streak = fbm2(vec2(drift.x.mul(0.55).add(drift.y.mul(0.24)), drift.y.mul(3.1)).add(vec2(13.7, 2.1)));
      const cumulus = smoothstep(0.5, 0.64, nLow.mul(0.72).add(nFine.mul(0.28)));
      const cirrus = smoothstep(0.55, 0.78, streak).mul(0.42);
      const cover = clamp(max(cumulus, cirrus), 0, 1);
      const sd = normalize(vec3(s.x, 0, s.z));
      const nToward = fbm2(vec2(cuv.x.add(sd.x.mul(0.05)).add(wind.x), cuv.y.add(sd.z.mul(0.05)).add(wind.y)).mul(cscale));
      const halo = exp(a.negate().div(22)).mul(mix(float(0.9), float(0.3), night));
      const litCloud = clamp(nToward.sub(nLow).mul(4.2).add(0.5).add(halo.mul(0.5)).add(nFine.sub(0.5).mul(0.7)), 0, 1);
      const cloudShade = mix(S(3), S(4), 0.62).mul(mix(float(0.88), float(0.44), night));
      const cloudLit = mix(S(1), S(0), 0.68).mul(mix(float(1.06), float(0.58), night));
      let cc = mix(cloudShade, cloudLit, litCloud).toVar();
      cc.assign(mix(cc, cc.mul(vec3(1.05, 0.86, 0.76)), smoothstep(0.2, 0.02, D.y).mul(mix(float(0.4), float(0.1), night))));
      const cloudFade = smoothstep(0.015, 0.08, D.y).mul(float(1).sub(smoothstep(0.55, 0.9, D.y).mul(0.25)));
      c.assign(mix(c, cc, cover.mul(cloudFade).mul(mix(float(0.82), float(0.68), night))));
      const fogc = mix(look.fog1, look.fog0, smoothstep(-0.2, 0.95, cos(daz)));
      c.assign(mix(c, fogc, exp(max(el, 0).negate().div(2.2)).mul(0.8)));
      // Stars appear high over the sea after dark.
      const g = vec2(daz.mul(57.3), el).mul(1.4), gi = floor(g), gf = fract(g).sub(0.5);
      const star = step(0.885, hash2(gi.add(3))).mul(float(1).sub(smoothstep(0.02, 0.07, length(gf)))).mul(smoothstep(6, 12, el)).mul(night);
      c.assign(c.add(vec3(0.8, 0.85, 1.0).mul(star.mul(0.75))));
      const grain = hash2(floor(screenCoordinate.xy.mul(0.013))).sub(0.5).div(255);
      return vec4(enc(c).add(grain), 1);
    })();
  }
  const sea = backdrop('sea'); sea.depthWrite = true;
  {
    const p = attribute('position', 'vec3').add(vec3(cameraPosition.x, 0, cameraPosition.z)), W = varying(p);
    sea.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p, 1));
    sea.fragmentNode = Fn(() => {
      const V = W.sub(cameraPosition), dist = length(V).toVar(), d = length(V.xz), dir = V.xz.div(max(d, 0.001)), s = normalize(look.disc.xz);
      const daz = atan(dir.x.mul(s.y).sub(dir.y.mul(s.x)), dot(dir, s)), lg = log2(max(d, 1)), S = (i: number) => look.sea.element(int(i));
      const gr = pow(float(1).sub(clamp(V.y.negate().div(dist), 0, 1)), 5), night = smoothstep(0.5, 0.85, look.lamp);
      const t = look.time;
      // Broad swells drifting across the bay, then reflected sky and sun/moon path.
      const swA = vnoise(vec2(W.x.mul(0.045), W.z.mul(0.07)).add(vec2(t.mul(0.06), t.mul(-0.035))));
      const swB = vnoise(vec2(W.x.mul(0.13), W.z.mul(0.17)).add(vec2(t.mul(-0.1), t.mul(0.085))).add(swA.mul(1.6)));
      const swell = swA.mul(0.65).add(swB.mul(0.35)).sub(0.5);
      let c = mix(S(1), S(0), gr.mul(0.7).add(0.04)).toVar();
      c.assign(mix(c, S(0).mul(0.92), smoothstep(0.04, 0.26, swell).mul(0.22)));
      c.assign(mix(c, S(1).mul(0.72), smoothstep(0.38, 0.72, swB).mul(0.24)));
      c.assign(mix(c, look.sky.element(int(2)).mul(0.85), gr.mul(0.42)));
      // Wind wave highlights and troughs across the foreground.
      const waveA = sin(W.x.mul(0.072).add(W.z.mul(0.19)).add(t.mul(1.15)).add(swA.mul(2.6)));
      const waveB = sin(W.x.mul(0.23).sub(W.z.mul(0.12)).sub(t.mul(1.9)).add(swB.mul(2.2)));
      const crest = smoothstep(0.55, 0.98, waveA.mul(0.62).add(waveB.mul(0.38))).mul(smoothstep(4.2, 7.6, lg));
      c.assign(c.add(S(3).mul(crest).mul(mix(float(0.22), float(0.1), night))));
      // Log-distance wave bands: small dark troughs and broken glints that concentrate under the sun or moon.
      const rows = lg.mul(15), r = floor(rows), fy = fract(rows), drift = t.mul(hash2(vec2(r, 9)).sub(0.5)).mul(0.35);
      const cells = daz.mul(26).add(hash2(vec2(r, 3)).mul(9)).add(drift), id = floor(cells), fx = fract(cells), h = hash2(vec2(id, r)), h2 = hash2(vec2(id.add(31), r.add(7)));
      const len = mix(0.25, 0.95, h2).mul(0.5);
      const dash = float(1).sub(smoothstep(len.sub(0.02), len.add(0.02), abs(fx.sub(0.5)))).mul(float(1).sub(smoothstep(0.16, 0.24, abs(fy.sub(0.5)))));
      const path = exp(daz.div(mix(float(0.13), float(0.055), night)).pow(2).negate()), open = smoothstep(5.5, 8.2, lg);
      c.assign(c.add(look.sky.element(int(1)).mul(path).mul(open).mul(0.38)));
      c.assign(mix(c, look.sky.element(int(0)), dash.mul(step(h, float(0.02).add(path.mul(0.95).mul(open.mul(0.7).add(0.3))))).mul(0.85).mul(path)));
      c.assign(mix(c, S(3), dash.mul(step(h, 0.12)).mul(0.25)));
      // Whitecaps gather on the larger crests under the sun path.
      c.assign(mix(c, S(3).mul(1.08), crest.mul(smoothstep(0.7, 0.95, swB)).mul(mix(float(0.2), float(0.35), path))));
      // Surf foams against the quay wall, the breakwater and the harbour lip.
      const qz = W.z.sub(16.0), along = smoothstep(-242.0, -226.0, W.x).mul(float(1).sub(smoothstep(900.0, 920.0, W.x)));
      const shore = along.mul(step(0.0, qz)).mul(float(1).sub(smoothstep(0.0, 26.0, qz)));
      const lap = sin(qz.mul(0.92).sub(t.mul(1.7)).add(swB.mul(5.2))).mul(0.5).add(0.5);
      const surf = smoothstep(0.55, 0.93, lap).mul(shore).mul(float(1).sub(smoothstep(5.0, 22.0, qz)).mul(0.72));
      const lip = float(1).sub(smoothstep(0.15, 1.9, qz)).mul(along).mul(smoothstep(0.25, 0.8, sin(W.x.mul(0.47).add(t.mul(2.1))).mul(0.5).add(0.5)));
      const bz = W.z.sub(214.5), bx = smoothstep(-22.0, -6.0, W.x).mul(float(1).sub(smoothstep(620.0, 638.0, W.x)));
      const bshore = bx.mul(step(0.0, bz)).mul(float(1).sub(smoothstep(0.0, 16.0, bz)));
      const bsurf = smoothstep(0.52, 0.92, sin(bz.mul(1.25).sub(t.mul(1.55)).add(swA.mul(5.5)))).mul(bshore).mul(float(1).sub(smoothstep(4.0, 15.0, bz)).mul(0.6));
      c.assign(mix(c, S(3).mul(1.06), clamp(surf.add(lip.mul(0.55)).add(bsurf.mul(0.85)), 0, 1).mul(mix(float(0.72), float(0.5), night))));
      c.assign(mix(c, fogTint(W), float(1).sub(exp(dist.negate().div(look.fogD))).mul(0.8)));
      return vec4(enc(c), 1);
    })();
  }
  return { materials: { plain: scenery('plain'), facade: scenery('facade'), sign: scenery('sign'), road: scenery('road'), flag: scenery('flag'), car, crowd, sky, sea, shadow, carShadow } as Record<string, THREE.NodeMaterial>, sunlight };
}
/** The city is drawn from draw lists (see Sectors) without per-object matrices, so three's own placing of batched objects is left out. */
function ownVertex(m: THREE.NodeMaterial) { m.setupPosition = (() => positionLocal) as unknown as typeof m.setupPosition; return m; }
export { hash2, FLAT };
void outputStruct; void mat3; void modelWorldMatrix; void ROLES; void atan; void cos;
