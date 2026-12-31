import * as THREE from 'three/webgpu';
import { FAR, hash2, look, T } from './shade.ts';
type N = any;
const {
  abs,
  clamp,
  cos,
  dot,
  float,
  floor,
  Fn,
  fract,
  If,
  length,
  log,
  max,
  min,
  mix,
  normalize,
  pow,
  screenCoordinate,
  screenUV,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} = T;

export type Ink = {
  render(r: THREE.WebGPURenderer): void;
  resize(w: number, h: number, outW: number, outH: number): void;
  dispose(): void;
  /** Extra stretch at speed, 0 to 1. */ speed: { value: number };
  /** Flash and jolt of an impact. */ shake: { value: number };
  /** Rain on the lens, 0 to 1. */ drops: { value: number };
  /** Metres at which the background starts to go soft; 0 leaves everything sharp. Used behind the menus. */ depth: {
    value: number;
  };
  /** How long the shutter stays open, in sixtieths of a second. 0 turns motion blur off. */ shutter: {
    value: number;
  };
  /** Tell the pass where the camera is this frame, so it knows how everything still has moved across the picture. */ aim(
    c: THREE.PerspectiveCamera,
  ): void;
};

/** Fastest the camera can really move or turn. Anything quicker is a cut, and a cut must not smear. */
const CUT_SPEED = 170,
  CUT_TURN = 9;

/**
 * The finishing pass. The scene arrives lit and encoded, with each pixel's distance in alpha. From that and the camera's
 * path this works out how far each still thing has moved, and drags it the way a real shutter would, while cars stay
 * sharp because they carry distance 0. Bloom, soft backgrounds for the menus, colour and grain follow.
 */
export function makeInk(colour: THREE.Texture): Ink {
  const small = (name: string) => {
    const t = new THREE.RenderTarget(16, 16, {
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
    });
    t.texture.name = name;
    t.texture.colorSpace = THREE.NoColorSpace;
    return t;
  };
  const quarter = small('bloom quarter'),
    eighth = small('bloom eighth'),
    spread = small('bloom');
  const texel = uniform(new THREE.Vector2(1, 1)) as N,
    qTexel = uniform(new THREE.Vector2(1, 1)) as N,
    eTexel = uniform(new THREE.Vector2(1, 1)) as N,
    aspect = uniform(16 / 9) as N;
  const speed = uniform(0) as N,
    flash = uniform(0) as N,
    depth = uniform(0) as N,
    shutter = uniform(0.75) as N,
    moving = uniform(0) as N;
  const was = uniform(new THREE.Matrix4()) as N,
    fit = uniform(new THREE.Vector2(1, 1)) as N,
    crisp = uniform(0.08) as N,
    drops = uniform(0) as N;
  const pass = (body: () => N) => {
    const m = new THREE.NodeMaterial();
    m.depthTest = m.depthWrite = false;
    m.fragmentNode = Fn(body)();
    return m;
  };
  const at = (uv: N) => texture(colour, uv).level(0);

  // bright parts only, then a wider copy, then both together
  const bright = pass(() => {
    const s = vec3(0, 0, 0).toVar();
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const c = at(screenUV.add(vec2(x, y).mul(texel))).rgb,
        l = max(max(c.r, c.g), c.b),
        lin = c.mul(c);
      s.addAssign(lin.mul(smoothstep(0.78, 1, l).add(0.012)));
    }
    return vec4(s.mul(0.25), 1);
  });
  const wide = pass(() => {
    const s = vec3(0, 0, 0).toVar();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2,
        r = k % 2 ? 1.2 : 2.6;
      s.addAssign(
        texture(quarter.texture, screenUV.add(vec2(Math.cos(a) * r, Math.sin(a) * r).mul(qTexel))).rgb,
      );
    }
    return vec4(s.div(8), 1);
  });
  const join = pass(() => {
    const s = texture(quarter.texture, screenUV).rgb.mul(0.42).toVar();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.3,
        r = k % 2 ? 1.1 : 3.1;
      s.addAssign(
        texture(eighth.texture, screenUV.add(vec2(Math.cos(a) * r, Math.sin(a) * r).mul(eTexel))).rgb.mul(
          k % 2 ? 0.1 : 0.075,
        ),
      );
    }
    return vec4(s, 1);
  });

  const final = pass(() => {
    const uv = screenUV,
      here = at(uv).toVar(),
      c = here.rgb.toVar(),
      noise = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))))),
      blurred = float(0).toVar(),
      dist = min(
        log(max(float(1).sub(here.a), 0.0006))
          .negate()
          .mul(FAR),
        640,
      );
    If(moving.greaterThan(0.5).and(here.a.greaterThan(0.004)), () => {
      const ndc = vec2(uv.x.mul(2).sub(1), float(1).sub(uv.y.mul(2))),
        ray = normalize(vec3(ndc.mul(fit), -1)),
        before = was.mul(vec4(ray.mul(dist), 1)),
        then = before.xy.div(max(before.w, 0.05)),
        go = ndc.sub(then).mul(vec2(0.5, -0.5)).toVar();
      const long = length(go.mul(vec2(aspect, 1)));
      go.mulAssign(min(float(1), float(0.055).div(max(long, 0.00001))));
      If(long.greaterThan(0.0012), () => {
        const sum = c.toVar(),
          n = float(1).toVar();
        for (let k = 0; k < 6; k++) {
          const t = noise.add(k).div(6).sub(0.5),
            s = at(uv.add(go.mul(t))),
            w = smoothstep(0.004, 0.03, s.a);
          sum.addAssign(s.rgb.mul(w));
          n.addAssign(w);
        }
        c.assign(sum.div(n));
        blurred.assign(1);
      });
    });
    // crisp edges: lift each pixel away from its neighbours, less where that would ring or clip
    If(blurred.lessThan(0.5).and(crisp.greaterThan(0.001)), () => {
      const n = at(uv.sub(vec2(0, texel.y))).rgb,
        s = at(uv.add(vec2(0, texel.y))).rgb,
        e = at(uv.add(vec2(texel.x, 0))).rgb,
        w = at(uv.sub(vec2(texel.x, 0))).rgb,
        lo = min(min(min(n, s), min(e, w)), c),
        hi = max(max(max(n, s), max(e, w)), c);
      const k = T.sqrt(clamp(min(lo, float(1).sub(hi)).div(max(hi, 0.001)), 0, 1))
        .mul(crisp)
        .negate();
      c.assign(clamp(c.add(n.add(s).add(e).add(w).mul(k)).div(k.mul(4).add(1)), 0, 1));
    });
    If(depth.greaterThan(0.01).and(here.a.greaterThan(0.004)), () => {
      // a long lens: everything past the car melts
      const r = smoothstep(depth, depth.mul(3.6), dist).mul(0.0105).toVar();
      If(r.greaterThan(0.0004), () => {
        const sum = c.mul(c).toVar(),
          n = float(1).toVar();
        for (let k = 0; k < 32; k++) {
          const a = float(k * 2.39996).add(noise.mul(0.7)),
            q = Math.sqrt((k + 0.6) / 32),
            s = at(uv.add(vec2(cos(a).div(aspect), sin(a)).mul(r.mul(q)))),
            w = smoothstep(0.004, 0.03, s.a).mul(max(max(s.r, s.g), s.b).pow(3).mul(2.2).add(0.4));
          sum.addAssign(s.rgb.mul(s.rgb).mul(w));
          n.addAssign(w);
        }
        c.assign(pow(sum.div(n), vec3(0.5)));
      });
    });
    // raindrops on the lens: each bends the view behind it upside down, sits for a moment, then runs off
    If(drops.greaterThan(0.02), () => {
      for (const [size, share, k] of [
        [7, 0.34, 0],
        [15, 0.42, 1],
      ] as const) {
        const p = uv
            .mul(vec2(aspect, 1))
            .mul(size)
            .add(k * 7.3),
          id = floor(p),
          h = hash2(id.add(k * 31)),
          life = look.time.mul(h.mul(0.22).add(0.2)).add(h.mul(17)),
          turn = fract(life),
          g = hash2(id.add(floor(life).mul(3.7)).add(11)),
          o = vec2(g.sub(0.5), hash2(id.sub(floor(life))).sub(0.5)).mul(0.52);
        const d = fract(p)
            .sub(0.5)
            .sub(o)
            .sub(vec2(0, turn.mul(turn).mul(0.12))),
          r = length(d.mul(vec2(1, 0.86))),
          big = g
            .mul(0.11)
            .add(0.07)
            .mul(smoothstep(1, 0.7, turn)),
          on = step(g, drops.mul(share)).mul(smoothstep(big, big.mul(0.72), r));
        If(on.greaterThan(0.01), () => {
          const q = d.div(max(big, 0.01)),
            s = at(clamp(uv.sub(q.mul(vec2(0.055, 0.075))), 0.002, 0.998)).rgb;
          c.assign(
            mix(
              c,
              s
                .mul(q.y.mul(-0.22).add(0.98))
                .add(smoothstep(0.35, 0, length(q.add(vec2(0.35, 0.42)))).mul(0.16)),
              on.mul(0.9),
            ),
          );
        });
      }
    });
    // light spilling in the lens, added in linear light
    const glow = texture(spread.texture, uv).rgb,
      lin = c.mul(c).add(glow.mul(vec3(1, 0.96, 0.9)).mul(mix(float(0.5), float(0.85), look.lamp)));
    c.assign(pow(max(lin, 0), vec3(0.5)));
    // colour: a gentle film curve, cool shade and warm light
    const lum = dot(c, vec3(0.3, 0.6, 0.1));
    c.assign(mix(vec3(lum, lum, lum), c, 1.1));
    c.assign(mix(c, c.mul(c).mul(float(3).sub(c.mul(2))), 0.3));
    c.addAssign(mix(vec3(-0.012, 0.0, 0.018), vec3(0.014, 0.004, -0.014), smoothstep(0.1, 0.85, lum)));
    const q = uv.sub(0.5),
      edge = dot(q, q);
    c.mulAssign(float(1).sub(edge.mul(0.5)));
    c.addAssign(
      hash2(floor(screenCoordinate.xy).add(fract(look.time.mul(7)).mul(91)))
        .sub(0.5)
        .mul(0.013),
    );
    c.addAssign(vec3(1.0, 0.95, 0.88).sub(c).mul(flash.mul(0.7)));
    return vec4(clamp(c, 0, 1), 1);
  });
  const quad = new THREE.QuadMesh(final),
    eye = new THREE.Vector3(),
    gaze = new THREE.Quaternion(),
    P = new THREE.Vector3(),
    Q = new THREE.Quaternion(),
    one = new THREE.Vector3(1, 1, 1),
    M = new THREE.Matrix4();
  let seen = 0;
  void select;
  void step;
  void abs;
  return {
    speed,
    shake: flash,
    depth,
    shutter,
    drops,
    aim(cam) {
      const now = performance.now() / 1000,
        dt = now - seen;
      cam.matrixWorld.decompose(P, Q, one);
      fit.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]);
      const cut = dt <= 0 || dt > 1 || P.distanceTo(eye) / dt > CUT_SPEED || Q.angleTo(gaze) / dt > CUT_TURN;
      moving.value = cut || shutter.value <= 0 ? 0 : 1;
      if (!cut) {
        const s = Math.min(1, (shutter.value * (1 + speed.value * 0.6)) / 60 / dt);
        eye.lerpVectors(P, eye, s);
        gaze.slerpQuaternions(Q, gaze, s);
        M.compose(eye, gaze, one.set(1, 1, 1)).invert();
        was.value.copy(cam.projectionMatrix).multiply(M).multiply(cam.matrixWorld);
      }
      eye.copy(P);
      gaze.copy(Q);
      seen = now;
    },
    render(r) {
      for (const [m, t] of [
        [bright, quarter],
        [wide, eighth],
        [join, spread],
      ] as const) {
        quad.material = m;
        r.setRenderTarget(t);
        quad.render(r);
      }
      quad.material = final;
      r.setRenderTarget(null);
      quad.render(r);
    },
    resize(w, h, ow, oh) {
      texel.value.set(1 / w, 1 / h);
      crisp.value = 0.075 + 0.2 * Math.min(0.45, Math.max(0, 1 - h / oh)); // fewer lines than the screen: sharpen harder
      aspect.value = ow / oh;
      const a = Math.max(8, Math.round(w / 4)),
        b = Math.max(8, Math.round(h / 4));
      quarter.setSize(a, b);
      spread.setSize(a, b);
      qTexel.value.set(1 / a, 1 / b);
      const c = Math.max(4, a >> 1),
        d = Math.max(4, b >> 1);
      eighth.setSize(c, d);
      eTexel.value.set(1 / c, 1 / d);
    },
    dispose() {
      for (const m of [bright, wide, join, final]) m.dispose();
      for (const t of [quarter, eighth, spread]) t.dispose();
    },
  };
}
