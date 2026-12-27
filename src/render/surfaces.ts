import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { direction, paletteOf, rgb, type Mood } from './palette.ts';
import { FLAG, ROLE, ROLES } from './roles.ts';
import { HUBS, PART } from './carModel.ts';
import { LETTER_ROWS } from './lettering.ts';

// The shader language's types are far stricter than its behaviour, so shader code is left untyped.
export const T = TSL as any; type N = any;
const { attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, Fn, float, int, vec2, vec3, vec4, mat3, uniform, uniformArray, varying, mix, smoothstep, step, clamp, fract, floor, abs, max, min, sin, cos, dot, length, normalize, exp, pow, log2, atan, asin, acos, select, texture, outputStruct, faceDirection, fwidth, modelWorldMatrix, positionLocal, If } = T;

/** Everything the shaders share. One mood of palette and light; blending between moods is just writing here. */
export const look = {
  pal: uniformArray(Array.from({ length: ROLES * 2 }, () => new THREE.Vector3()), 'vec3') as N,
  sky: uniformArray(Array.from({ length: 6 }, () => new THREE.Vector3()), 'vec3') as N, sea: uniformArray(Array.from({ length: 4 }, () => new THREE.Vector3()), 'vec3') as N,
  ink: uniform(new THREE.Vector3()) as N, fog0: uniform(new THREE.Vector3()) as N, fog1: uniform(new THREE.Vector3()) as N, win: uniform(new THREE.Vector3()) as N,
  sun: uniform(new THREE.Vector3(0, 1, 0)) as N, disc: uniform(new THREE.Vector3(1, 0, 0)) as N, sunOn: uniform(1) as N, fogD: uniform(2300) as N, time: uniform(0) as N,
  /** World to shadow-map space, for the still scenery and for the moving cars. */
  shadowM: uniform(new THREE.Matrix4()) as N, carFit: uniform(new THREE.Vector4(1, 0, 0, 0)) as N, carFitZ: uniform(new THREE.Vector2(1, 0)) as N, tint: uniform(new THREE.Vector3(1, 1, 1)) as N, texel: uniform(1 / 2048) as N, carTexel: uniform(1 / 1024) as N,
  /** Size of one ink unit in render pixels, so hatching keeps its look at any resolution. */
  px: uniform(1) as N, inside: uniform(0) as N, hype: uniform(0.35) as N, lamp: uniform(0) as N,
};
export function setMood(m: Mood) {
  paletteOf(m).forEach((c, i) => look.pal.array[i].copy(c)); m.sky.forEach((h, i) => look.sky.array[i].copy(rgb(h))); m.sea.forEach((h, i) => look.sea.array[i].copy(rgb(h)));
  look.ink.value.copy(rgb(m.ink)); look.fog0.value.copy(rgb(m.fog[0])); look.fog1.value.copy(rgb(m.fog[1])); look.win.value.copy(rgb(m.win)); look.fogD.value = m.fogD; look.lamp.value = m.lamp;
  look.tint.value.set(1, 1, 1).lerp(rgb(m.shade), m.shadeMix).multiplyScalar(1.02); look.sun.value.copy(direction(m.sun[0], m.sun[1])); look.disc.value.copy(direction(m.disc[0], m.disc[1])); look.sunOn.value = m.sun[2];
}

const FLAT = (n: N) => varying(n).setInterpolation(THREE.InterpolationSamplingType.FLAT, THREE.InterpolationSamplingMode.EITHER);
const hash2 = Fn(([p]: N[]) => { const q = fract(p.mul(vec2(123.34, 456.21))).toVar(); q.addAssign(dot(q, q.add(45.32))); return fract(q.x.mul(q.y)); });
const INK_DIR = vec3(0.42, 0.71, 0.56);
/**
 * What the ink pass needs: two channels of "which object", surface direction, and distance on a log scale. b = 0 means
 * never inked, distance 4096 means "backdrop": no haze. The colour's alpha carries how lit the pixel is, for hatching.
 */
const inkOut = (a: N, b: N, dir: N, dist: N) => vec4(a, b, dir, log2(max(dist, 1)).div(12));
const BACKDROP = 4096;

/** A fragment shader with two results: the colour, and the notes for the ink pass. */
export const two = (body: () => [N, N]) => { const note = T.property('vec4', 'inkNote'), colour = Fn(() => { const [c, i] = body(); note.assign(i); return c; })(); return outputStruct(colour, note); };

export type Maps = { shadow: THREE.DepthTexture; car: THREE.DepthTexture; letters: THREE.Texture };

export function makeSurfaces(maps: Maps) {
  const tap = (map: THREE.DepthTexture, uv: N, z: N) => texture(map, uv).compare(z);
  /** Two soft taps for the scenery's shadow and, near the action, two for the cars'. Both maps share one light, so one position serves both. */
  const sunlight = (sh: N, cars = true, z0 = 0.0009) => {
    const e = abs(sh.xy.sub(0.5)), o = look.texel, z = sh.z.sub(z0), q = vec2(o.mul(0.95), o.mul(-0.35)), q2 = vec2(o.mul(0.35), o.mul(0.95));
    const a = tap(maps.shadow, sh.xy.sub(q), z).add(tap(maps.shadow, sh.xy.add(q), z)).add(tap(maps.shadow, sh.xy.sub(q2), z)).add(tap(maps.shadow, sh.xy.add(q2), z)).mul(0.25), wide = select(max(e.x, e.y).greaterThan(0.495), float(1), a);
    if (!cars) return smoothstep(0.36, 0.64, wide);
    const c = sh.xy.mul(look.carFit.x).add(look.carFit.yz), f = abs(c.sub(0.5)), w = look.carTexel.mul(0.9), y = sh.z.mul(look.carFitZ.x).add(look.carFitZ.y).sub(0.0016), k = vec2(w, w.mul(-0.4));
    const b = tap(maps.car, c.sub(k), y).add(tap(maps.car, c.add(k), y)).mul(0.5); return smoothstep(0.36, 0.64, min(wide, select(max(f.x, f.y).greaterThan(0.49), float(1), b)));
  };

  const tag = attribute('tag', 'vec4'), nrm = attribute('nrm', 'vec4'), uv = attribute('uv', 'vec2'), byte = (n: N) => n.mul(255).add(0.5).toInt();

  /** The surface used by all still scenery. Variants add windows, lettering, the racing line or wind. */
  const scenery = (kind: 'plain' | 'facade' | 'sign' | 'road' | 'flag') => {
    const m = new THREE.NodeMaterial(); m.side = THREE.DoubleSide; m.name = kind;
    let pos: N = attribute('position', 'vec3');
    if (kind === 'flag') { const u = uv.x, t = look.time.mul(6.5).sub(u.mul(5.6)).add(tag.z.mul(40)); pos = pos.add(vec3(u.mul(-0.12), sin(t.mul(0.7)).mul(u).mul(0.1).sub(u.mul(u).mul(0.25)), sin(t).mul(u).mul(0.36))); }
    const role = byte(tag.x), seed = tag.z, flags = byte(tag.w), n3 = nrm.xyz, is = (bit: number) => flags.div(int(bit)).mod(int(2)).equal(int(1)), base = FLAT(look.pal.element(role));
    const flat = dot(n3, look.sun), sh = varying(look.shadowM.mul(vec4(pos.add(n3.mul(select(flat.greaterThan(0), float(0.12), float(-0.12)))), 1)).xyz), r255 = tag.x.mul(255);
    const far = is(FLAG.FAR), clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(pos, 1)).toVar(), v = varying(vec3(select(nrm.w.lessThan(0.6), float(-1), flat), dot(n3, INK_DIR).mul(0.48), select(far, float(BACKDROP), clip.w)));
    const obj = FLAT(vec4(fract(r255.mul(0.3819).add(seed.mul(9.7))), fract(r255.mul(0.7548).add(seed.mul(4.3))), select(is(FLAG.GLOW).or(far), float(1), float(0)), seed));
    m.vertexNode = clip; ownVertex(m);
    m.fragmentNode = two(() => {
      const col = base.toVar(), pat = float(0).toVar(), dist = v.z, face = faceDirection;
      if (kind === 'facade') {
        const c = vec2(uv.x, uv.y.negate().div(2.9)).toVarying(), f = fract(c), w = fwidth(c).mul(0.7).add(0.0001), blur = smoothstep(0.35, 0.9, max(w.x, w.y)), inv = w.mul(2).reciprocal();
        const box = (a: [number, number], b: [number, number]) => { const q = clamp(min(f.sub(vec2(...a)), vec2(...b).sub(f)).mul(inv).add(0.5), 0, 1); return q.x.mul(q.y); };
        const win = mix(box([0.33, 0.2], [0.67, 0.72]), float(0.16), blur), leaf = mix(max(box([0.16, 0.2], [0.31, 0.72]), box([0.69, 0.2], [0.84, 0.72])), float(0.12), blur).mul(step(0.3, fract(obj.w.mul(17))));
        const id = floor(c), glow = smoothstep(0.02, 0.55, look.lamp).mul(step(0.6, hash2(id.add(vec2(seed.mul(31.7), seed.mul(13.1)))))), glass = mix(look.ink, col.mul(look.tint), 0.35), warm = look.win.div(max(look.tint, vec3(0.2, 0.2, 0.2)));
        col.assign(mix(col, mix(col.mul(0.72), look.sea.element(int(0)), 0.55), leaf)); col.assign(mix(col, mix(glass, warm, glow), win)); pat.assign(select(win.greaterThan(0.5), float(0.41), select(leaf.greaterThan(0.5), float(0.23), float(0))).mul(step(dist, 95)));
      }
      if (kind === 'sign') { const a = FLAT(look.pal.element(byte(tag.y))), t0 = texture(maps.letters, uv.toVarying()).r, w = fwidth(t0).mul(0.6).add(0.02); col.assign(mix(col, a, smoothstep(float(0.5).sub(w), w.add(0.5), t0))); }
      if (kind === 'road') { // rubbered-in line and expansion joints
        const q = uv.toVarying(), g = step(abs(q.x.sub(sin(q.y.mul(0.012)).mul(1.1))), 1.72), s = abs(fract(q.y.div(12)).sub(0.5)).mul(12), w = fwidth(q.y).add(0.02), joint = smoothstep(w.add(0.03), 0.02, s).mul(smoothstep(60, 20, dist)); col.mulAssign(float(1).sub(g.mul(0.055)).sub(joint.mul(0.2)));
      }
      const t = max(min(smoothstep(0.1, 0.16, v.x.mul(face)), sunlight(sh, kind !== 'facade' && kind !== 'flag')).mul(look.sunOn), obj.z);
      return [vec4(col.mul(mix(look.tint, vec3(1), t)), t), inkOut(kind === 'facade' ? fract(obj.x.add(pat)) : obj.x, kind === 'facade' ? fract(obj.y.add(pat.mul(0.5))) : obj.y, v.y.mul(face).add(0.52), dist)];
    });
    return m;
  };

  // ---- cars: every car on the track in one draw. Each instance brings its position, wheel turn, wheel lift and team.
  const row = (i: number) => attribute(`row${i}`, 'vec4');
  const carVertex = () => {
    const P0 = attribute('position', 'vec3'), part = byte(tag.w), A = row(3), B = row(4), C = row(5); // A: wheel turn, B: wheel lift, C: steer, team, light, wheel hand turn
    const p = P0.toVar(), n = nrm.xyz.toVar(), rot = (v: N, s: N, c: N, axis: 'x' | 'y') => axis === 'x' ? vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c))) : vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    HUBS.forEach((h, i) => If(part.equal(int(i + 1)), () => { const hub = vec3(...h), a = [A.x, A.y, A.z, A.w][i].negate(), s = sin(a), c = cos(a), q = rot(p.sub(hub), s, c, 'x').toVar(), k = rot(n, s, c, 'x').toVar(); if (i < 2) { const e = sin(C.x), f = cos(C.x); q.assign(rot(q, e, f, 'y')); k.assign(rot(k, e, f, 'y')); } p.assign(q.add(hub).add(vec3(0, [B.x, B.y, B.z, B.w][i], 0))); n.assign(k); }));
    If(part.equal(int(PART.WHEEL)), () => { const o = vec3(0, 0.645, -0.48), s = sin(C.w), c = cos(C.w), q = p.sub(o).toVar(); p.assign(vec3(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)), q.z).add(o)); });
    If(part.equal(int(PART.DRIVER)).and(look.inside.greaterThan(0.5)).and(C.y.lessThan(0.5)), () => { p.assign(vec3(0, 0.3, 0)); });
    const h = vec4(p, 1), W = vec3(dot(row(0), h), dot(row(1), h), dot(row(2), h)), Nw = vec3(dot(row(0).xyz, n), dot(row(1).xyz, n), dot(row(2).xyz, n));
    return { W, Nw, part, C };
  };
  const carPosition = Fn(() => { const { W } = carVertex(); return W; });
  const car = new THREE.NodeMaterial(); car.name = 'car'; car.side = THREE.DoubleSide;
  {
    const both = Fn(() => { const { W, Nw } = carVertex(); vNormal.assign(Nw); return W; });
    const vNormal = T.varyingProperty('vec3', 'vCarN'), C = row(5), W = T.varyingProperty('vec3', 'vCarW');
    const team = C.y, r0 = byte(tag.x), r1 = byte(tag.y), shift = (r: N) => select(r.greaterThanEqual(int(ROLE.CAR0)), r.add(team.mul(3).add(0.5).toInt()), r), a = shift(r0), b = shift(r1), part = tag.w.mul(255);
    const L = FLAT(look.pal.element(a)), L2 = FLAT(look.pal.element(b));
    const vsh = T.varyingProperty('vec3', 'vCarSh'), info = FLAT(vec4(part, tag.z, team, C.z.mod(2))), ghost = FLAT(floor(C.z.mul(0.5)).div(8)), role = FLAT(a.toFloat());
    car.vertexNode = Fn(() => { const w = both().toVar(); W.assign(w); const n = normalize(vNormal), s = n.mul(select(dot(n, look.sun).greaterThan(0), float(0.045), float(-0.045))); vsh.assign(look.shadowM.mul(vec4(w.add(s), 1)).xyz); return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1)); })();
    car.fragmentNode = two(() => {
      const cell = fract(vec2(T.screenCoordinate.x.add(T.screenCoordinate.y), T.screenCoordinate.x.sub(T.screenCoordinate.y)).div(look.px.mul(9))).sub(0.5); T.Discard(ghost.greaterThan(0.05).and(length(cell).greaterThan(mix(float(0.72), float(0.27), ghost)))); // a car you may drive through breaks up into printer's dots
      const view = cameraPosition.sub(W), dist = length(view).toVar(), V = view.div(dist), n = normalize(vNormal).toVar(); n.assign(n.mul(select(dot(n, V).lessThan(0), float(-1), float(1))));
      const l = L.toVar(), isNum = abs(info.x.sub(PART.NUMBER)).lessThan(0.5), isSp = abs(info.x.sub(PART.SPONSOR)).lessThan(0.5), q = uv.toVarying();
      const glyph = select(isNum, float(8).add(info.z), T.array([4, 7, 6, 1, 2, 3, 0, 5].map((x) => float(x))).element(info.z.add(0.5).toInt())), t0 = texture(maps.letters, vec2(select(isNum, q.x.mul(0.25).add(0.375), q.x), float(1).sub(glyph.add(1).sub(q.y).div(LETTER_ROWS)))).r, w = fwidth(t0).mul(0.6).add(0.02), ink = smoothstep(float(0.5).sub(w), w.add(0.5), t0);
      T.Discard(isNum.and(ink.lessThan(0.5))); l.assign(mix(l, L2, ink.mul(select(isSp, float(1), float(0)))));
      const sh = sunlight(vsh), lit = min(smoothstep(0.1, 0.16, dot(n, look.sun)), sh).mul(look.sunOn), night = clamp(look.lamp, 0, 1), col = l.mul(mix(look.tint, vec3(1), max(lit, night.mul(0.5)))).toVar();
      const H = normalize(look.sun.add(V)); col.assign(mix(col, vec3(1), smoothstep(0.965, 0.97, dot(n, H)).mul(sh).mul(0.85).mul(step(31.5, role)))); // one hard highlight, on paint only
      const lamp = step(abs(info.x.sub(PART.LIGHT)), 0.5); col.assign(mix(col, mix(l.mul(look.tint), vec3(1, 0.36, 0.25), max(info.w, night.mul(0.82))), lamp));
      const bulb = step(abs(role.sub(float(ROLE.LAMP))), 0.5).mul(night); col.assign(mix(col, vec3(1, 0.95, 0.76), bulb));
      return [vec4(col, 1), inkOut(fract(role.mul(0.3819).add(info.y.mul(9.7)).add(info.z.mul(0.13))), fract(role.mul(0.7548).add(info.y.mul(4.3)).add(info.z.mul(0.37))), select(isNum.or(ghost.greaterThan(0.05)), float(0), dot(n, INK_DIR).mul(0.48).add(0.52)), dist)];
    });
  }
  const depth = (position: N) => { const m = new THREE.NodeMaterial(); m.side = THREE.DoubleSide; m.colorWrite = false; m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(position, 1)); m.fragmentNode = vec4(1); return m; };
  const shadow = ownVertex(depth(attribute('position', 'vec3'))), carShadow = depth(carPosition());

  // ---- crowd: one small figure, thousands of instances, all movement in the vertex shader
  const crowd = new THREE.NodeMaterial(); crowd.name = 'crowd'; crowd.side = THREE.DoubleSide;
  {
    const spot = attribute('spot', 'vec4'), who = attribute('who', 'vec4'); // xyz + turn; shirt, skin, height, seed (+1 = waving)
    const seed = fract(who.w), waving = step(1, who.w), part = byte(tag.w), beat = look.time.mul(seed.mul(3).add(7)).add(seed.mul(50)), hop = max(0, sin(beat)).mul(look.hype).mul(0.22);
    const P0 = attribute('position', 'vec3'), arm = part.greaterThanEqual(int(1)), up = select(arm, waving, float(1)); let p: N = P0.mul(vec3(1, who.z, 1)).mul(up);
    p = p.add(vec3(0, select(arm, waving.mul(0.75), float(0)), select(arm, sin(beat.mul(1.3)).mul(waving).mul(P0.y).mul(0.35), float(0)))); const s = sin(spot.w), c = cos(spot.w), turn = (v: N) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))), w = turn(p).add(spot.xyz).add(vec3(0, hop, 0)), n = turn(nrm.xyz);
    const role = select(byte(tag.x).equal(int(ROLE.SKIN)), who.y.add(0.5).toInt(), who.x.add(0.5).toInt()), base = FLAT(look.pal.element(role)), clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1)).toVar(), v = varying(vec3(smoothstep(0.1, 0.16, dot(n, look.sun)).mul(look.sunOn), dot(n, INK_DIR).mul(0.48).add(0.52), clip.w)), sh = varying(look.shadowM.mul(vec4(w, 1)).xyz), id = FLAT(vec2(fract(role.toFloat().mul(0.3819).add(seed.mul(9.7))), fract(role.toFloat().mul(0.7548).add(seed.mul(4.3)))));
    crowd.vertexNode = clip; crowd.fragmentNode = two(() => { const t = min(v.x, sunlight(sh, false)); return [vec4(base.mul(mix(look.tint, vec3(1), t)), 1), inkOut(id.x, id.y, v.y, v.z)]; });
  }

  // ---- sky, drawn last so only the pixels nothing else covered are paid for
  const backdrop = (name: string) => { const m = new THREE.NodeMaterial(); m.name = name; m.side = THREE.DoubleSide; m.depthWrite = false; return m; };
  const sky = backdrop('sky');
  {
    const xy = attribute('position', 'vec3').xy, ray = varying(cameraWorldMatrix.mul(vec4(xy.x.div(cameraProjectionMatrix.element(int(0)).x), xy.y.div(cameraProjectionMatrix.element(int(1)).y), -1, 0)).xyz);
    sky.vertexNode = vec4(xy, 1, 1); const deg = 180 / Math.PI, band = (x: N, e: number | N) => { const w = fwidth(x).mul(0.75); return smoothstep(float(e).sub(w), float(e).add(w), x); };
    const puff = (p: N, s: number) => { let d: N = float(1e3); for (let i = 0; i < 7; i++) { const c = vec2((i - 3) * 0.052 + 0.012 * Math.sin(i * 2.3 + s), 0.03 * Math.sin(i * 1.05 + 0.3) * (0.6 + 0.4 * Math.sin(s + i * 1.7))), r = 0.03 + 0.022 * Math.sin(((i + 0.5) / 7) * Math.PI) * (0.75 + 0.35 * Math.sin(s * 3 + i * 2.1)); d = min(d, length(p.sub(c)).sub(r)); } return max(d, p.y.negate().sub(0.004)); };
    sky.fragmentNode = two(() => {
      const D = normalize(ray), s = normalize(look.disc), a = acos(clamp(dot(D, s), -1, 1)).mul(deg), el = asin(D.y).mul(deg), daz = atan(D.x.mul(s.z).sub(D.z.mul(s.x)), dot(D.xz, s.xz)).toVar(), S = (i: number) => look.sky.element(int(i)), idv = float(0).toVar();
      const e = el.add(sin(daz.mul(7)).mul(0.6)).add(sin(daz.mul(17).add(1)).mul(0.35)), c = mix(S(4), S(5), band(e, 27)).toVar(); c.assign(mix(S(3), c, band(e, 17))); c.assign(mix(S(2), c, band(e, 10))); c.assign(mix(S(1), c, band(e, 5)));
      const disc = band(a, 3.6); c.assign(mix(S(0), c, disc)); idv.assign(select(disc.lessThan(0.5), float(0.3), float(0)));
      for (let i = 0; i < 7; i++) { const sc = 0.75 + 0.45 * ((i * 0.618 + 0.2) % 1), p = vec2(daz.sub(-1.25 + i * 0.47 + 0.09 * Math.sin(i * 5)).sub(look.time.mul(0.0006)), el.div(deg).sub(0.115 + 0.05 * Math.sin(i * 2.6) + 0.012 * i)), box = abs(p.x).lessThan(0.26 * sc).and(p.y.lessThan(0.11 * sc)).and(p.y.greaterThan(-0.02));
        If(box, () => { const d = puff(p.div(sc), i * 1.9).mul(sc), m = smoothstep(0.0008, -0.0008, d), sd = puff(p.add(vec2(0.01, -0.014)).div(sc), i * 1.9).mul(sc), cc = mix(S(0), vec3(1), 0.35); c.assign(mix(c, mix(cc, mix(cc, S(4), 0.42), smoothstep(-0.0008, 0.0008, sd)), m)); idv.assign(select(m.greaterThan(0.5), float(0.45 + 0.06 * i), idv)); }); }
      return [vec4(c, 1), vec4(idv, idv, 0.5, 1)];
    });
  }
  const sea = new THREE.NodeMaterial(); sea.name = 'sea'; sea.side = THREE.DoubleSide;
  {
    const p = attribute('position', 'vec3').add(vec3(cameraPosition.x, 0, cameraPosition.z)), W = varying(p); sea.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p, 1));
    sea.fragmentNode = two(() => {
      const V = W.sub(cameraPosition), d = length(V.xz), dir = V.xz.div(d), s = normalize(look.disc.xz), daz = atan(dir.x.mul(s.y).sub(dir.y.mul(s.x)), dot(dir, s)).toVar(), lg = log2(d), S = (i: number) => look.sea.element(int(i));
      const rows = lg.mul(15), r = floor(rows), fy = fract(rows), drift = look.time.mul(hash2(vec2(r, 9)).sub(0.5)).mul(0.35), cells = daz.mul(26).add(hash2(vec2(r, 3)).mul(9)).add(drift), id = floor(cells), fx = fract(cells), h = hash2(vec2(id, r)), h2 = hash2(vec2(id.add(31), r.add(7)));
      const path = exp(pow(daz.div(0.13), 2).negate()), open = smoothstep(5.5, 8.2, lg), len = mix(0.25, 0.95, h2).mul(0.5), dash = float(1).sub(smoothstep(len.sub(0.02), len.add(0.02), abs(fx.sub(0.5)))).mul(float(1).sub(smoothstep(0.16, 0.24, abs(fy.sub(0.5)))));
      const c = mix(S(0), S(1), step(0.5, fract(lg.mul(0.9).add(sin(daz.mul(9)).mul(0.1))))).toVar();
      c.assign(mix(c, select(path.greaterThan(0.35), S(2), S(3)), dash.mul(step(h, path.mul(0.75).mul(open.mul(0.7).add(0.3)).add(0.1))))); return [vec4(c, 1), vec4(0.97, 0.97, 0.9, clamp(lg.div(12), 0, 1))];
    });
  }
  return { materials: { plain: scenery('plain'), facade: scenery('facade'), sign: scenery('sign'), road: scenery('road'), flag: scenery('flag'), car, crowd, sky, sea, shadow, carShadow } as Record<string, THREE.NodeMaterial>, sunlight };
}
/** The city is drawn from draw lists (see Sectors) without per-object matrices, so three's own placing of batched objects is left out. */
function ownVertex(m: THREE.NodeMaterial) { m.setupPosition = (() => positionLocal) as unknown as typeof m.setupPosition; return m; }
export { hash2, inkOut, FLAT };
void FLAG; void mat3; void modelWorldMatrix;
