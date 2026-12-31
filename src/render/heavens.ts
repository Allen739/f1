import * as THREE from 'three/webgpu';
import { enc, farness, hash2, look, T, type Light } from './shade.ts';
type N = any;
const {
  abs,
  asin,
  atan,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cameraWorldMatrix,
  clamp,
  dot,
  exp,
  float,
  floor,
  Fn,
  fract,
  If,
  int,
  length,
  log2,
  max,
  mix,
  normalize,
  pow,
  screenCoordinate,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} = T;
const backdrop = (name: string) => {
  const m = new THREE.NodeMaterial();
  m.name = name;
  m.side = THREE.DoubleSide;
  m.depthWrite = false;
  return m;
};
/** Keeps the brightest cloud edges from burning out while leaving ordinary sky colours as they were chosen. */
const calm = (c: N) => c.div(c.mul(0.24).add(0.86));

/** The sky, drawn last so only the pixels nothing else covered are paid for. */
export function makeSky({ maps, skyAt, fogTint }: Light) {
  const sky = backdrop('sky'),
    xy = attribute('position', 'vec3').xy,
    ray = varying(
      cameraWorldMatrix.mul(
        vec4(
          xy.x.div(cameraProjectionMatrix.element(int(0)).x),
          xy.y.div(cameraProjectionMatrix.element(int(1)).y),
          -1,
          0,
        ),
      ).xyz,
    );
  sky.vertexNode = vec4(xy, 1, 1);
  sky.fragmentNode = Fn(() => {
    const D = normalize(ray),
      s = normalize(look.disc),
      el = asin(clamp(D.y, -1, 1)).mul(57.3),
      a = sqrt(max(float(1).sub(dot(D, s)), 0).mul(2)).mul(57.3),
      night = smoothstep(0.5, 0.85, look.lamp),
      S = (i: number) => look.sky.element(int(i));
    const c = skyAt(D, 0, true).toVar(),
      radius = mix(float(1.5), float(1.25), night);
    // the sun burns through thin cloud; the moon has seas on it
    const face = float(1).sub(smoothstep(radius.sub(0.12), radius.add(0.1), a)),
      moon = texture(maps.grit, D.xy.mul(9)).level(1).w;
    c.assign(mix(c, mix(S(0).mul(3.2), S(0).mul(moon.mul(0.5).add(0.66)), night), face));
    c.addAssign(
      S(0)
        .mul(exp(a.negate().div(1.5)))
        .mul(mix(float(0.7), float(0.16), night)),
    );
    If(look.lamp.greaterThan(0.5), () => {
      // stars, fewer near the glow of the city
      const g = vec2(atan(D.z, D.x).mul(57.3).mul(0.9), el.mul(1.1)),
        gi = floor(g),
        h = hash2(gi.add(3)),
        gf = fract(g).sub(vec2(h.mul(0.6).add(0.2), fract(h.mul(77)).mul(0.6).add(0.2))),
        size = fract(h.mul(31)).mul(0.05).add(0.03);
      c.addAssign(
        vec3(0.8, 0.88, 1).mul(
          step(0.8, h)
            .mul(smoothstep(size, size.mul(0.2), length(gf)))
            .mul(smoothstep(5, 24, el))
            .mul(night)
            .mul(fract(h.mul(13)).mul(0.9).add(0.15))
            .mul(
              sin(look.time.mul(2).add(h.mul(400)))
                .mul(0.2)
                .add(0.85),
            ),
        ),
      );
    });
    const out = calm(c).toVar();
    out.assign(mix(out, fogTint(D), exp(max(el, 0).negate().div(2.4)).mul(0.86)));
    return vec4(enc(out).add(hash2(screenCoordinate.xy.mul(0.013)).sub(0.5).div(190)), 1);
  })();
  return sky;
}

/** The sea: three sizes of wind wave over one texture, reflecting the real sky, with the sun broken up on it. */
export function makeSea({ maps, lod, skyAt, fogTint, lampsAt }: Light) {
  const sea = backdrop('sea');
  sea.depthWrite = true;
  const p = attribute('position', 'vec3').add(vec3(cameraPosition.x, 0, cameraPosition.z)),
    W = varying(p);
  sea.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p, 1));
  sea.fragmentNode = Fn(() => {
    const view = cameraPosition.sub(W),
      dist = length(view).toVar(),
      V = view.div(dist),
      t = look.time,
      S = (i: number) => look.sea.element(int(i)),
      night = smoothstep(0.5, 0.85, look.lamp);
    // seen from low down a pixel covers a long strip of water, so the waves are blurred along with it instead of breaking into speckle
    const graze = clamp(log2(max(V.y, 0.002)).negate().sub(1.6).mul(0.62), 0, 4).toVar();
    const wave = (scale: number, dx: number, dz: number, turn = 0) => {
      const c = Math.cos(turn),
        s = Math.sin(turn),
        q = vec2(W.x.mul(c).sub(W.z.mul(s)), W.x.mul(s).add(W.z.mul(c)));
      return texture(maps.waves, q.mul(scale).add(vec2(t.mul(dx), t.mul(dz)))).level(
        max(lod(dist, scale, 256).sub(0.6).add(graze), 0),
      );
    };
    const big = wave(0.0115, 0.0042, 0.0061, 0.4).toVar(),
      mid = wave(0.047, -0.011, 0.019, 1.3).toVar(),
      small = wave(0.21, 0.05, -0.041, 2.2).toVar(),
      calmFar = smoothstep(1500, 60, dist);
    const slope = big.xy
        .sub(0.5)
        .mul(0.3)
        .add(mid.xy.sub(0.5).mul(0.42))
        .add(small.xy.sub(0.5).mul(0.36))
        .mul(calmFar.mul(0.7).add(0.3)),
      n = normalize(vec3(slope.x, 1, slope.y)),
      nv = max(dot(n, V), 0.02).add(graze.mul(0.045)),
      F = pow(float(1).sub(nv), 5).mul(0.9).add(0.03);
    const R0 = n.mul(nv.mul(2)).sub(V),
      R = normalize(vec3(R0.x, abs(R0.y).add(0.02), R0.z)),
      height = big.z.mul(0.5).add(mid.z.mul(0.35)).add(small.z.mul(0.15));
    // deep water below, light coming through the tops of the waves
    const sunny = look.sunCol.mul(look.sunOn).mul(max(look.sun.y, 0)).add(look.skyAmb),
      c = mix(S(1), S(0), clamp(height.sub(0.36).mul(1.9).add(pow(nv, 3).mul(0.1)), 0, 1))
        .mul(sunny.mul(0.42).add(0.1))
        .toVar();
    c.assign(mix(c, skyAt(R, 2.4), F));
    // the sun's road: every facet that happens to face it flashes
    const disc = normalize(look.disc),
      rough = mix(float(900), float(210), smoothstep(30, 900, dist)),
      hit = max(dot(R, disc), 0);
    c.addAssign(
      S(2).mul(
        pow(hit, rough)
          .mul(mix(float(9), float(1.6), night))
          .add(pow(hit, 26).mul(mix(float(0.26), float(0.07), night))),
      ),
    );
    c.addAssign(lampsAt(vec3(W.x, 3, W.z)).mul(F.mul(0.5).add(0.03)));
    // foam: broken crests out at sea, surf along the quay and the breakwater
    const lace = small.w.mul(0.6).add(mid.w.mul(0.8)),
      caps = smoothstep(0.34, 0.8, mid.w.mul(big.z).mul(1.5)).mul(small.z).mul(calmFar);
    const qz = W.z.sub(16),
      along = smoothstep(-242, -226, W.x).mul(float(1).sub(smoothstep(900, 920, W.x))),
      shore = along.mul(step(0, qz)).mul(float(1).sub(smoothstep(0, 20, qz))),
      lap = sin(qz.mul(0.8).sub(t.mul(1.4)).add(mid.z.mul(9)))
        .mul(0.5)
        .add(0.5),
      lip = along.mul(step(0, qz)).mul(float(1).sub(smoothstep(0.2, 2.4, qz)));
    const bz = W.z.sub(214.5),
      wall = smoothstep(-22, -6, W.x)
        .mul(float(1).sub(smoothstep(620, 638, W.x)))
        .mul(step(0, bz))
        .mul(float(1).sub(smoothstep(0, 14, bz))),
      surf = smoothstep(0.45, 0.95, lap)
        .mul(shore)
        .mul(0.55)
        .add(lip.mul(0.8))
        .add(
          wall.mul(
            smoothstep(
              0.4,
              0.9,
              sin(bz.mul(1.1).sub(t.mul(1.5)).add(big.z.mul(12)))
                .mul(0.5)
                .add(0.5),
            ),
          ),
        );
    const foam = clamp(caps.mul(0.8).add(surf.mul(small.z.mul(1.5).add(lace))), 0, 1);
    c.assign(mix(c, S(3).mul(sunny.mul(0.5)), foam.mul(0.85)));
    const far = float(1).sub(exp(dist.negate().div(look.fogD)));
    return vec4(enc(mix(calm(c), fogTint(view.negate()), far.mul(0.92))), farness(dist));
  })();
  return sea;
}
