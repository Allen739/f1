import * as THREE from 'three/webgpu';
import { HUBS, PART } from './carModel.ts';
import { carPaint } from './paint.ts';
import { FLAG, ROLE } from './roles.ts';
import { makeSky, makeSea } from './heavens.ts';
import { byte, FLAT, hash2, keepDistance, look, makeLight, T, type Maps } from './shade.ts';
export * from './shade.ts';
type N = any;
const {
  abs,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  cos,
  dot,
  exp,
  faceDirection,
  float,
  floor,
  Fn,
  fract,
  fwidth,
  If,
  int,
  length,
  max,
  min,
  mix,
  normalize,
  positionLocal,
  pow,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uniformArray,
  varying,
  vec2,
  vec3,
  vec4,
} = T;

/** How each material takes detail: tiles of grit a metre, how strong the fine and the cloudy variation are, and which finish it gets. */
const PLAIN = 0,
  GRASS = 1,
  HILL = 2,
  TILE = 3,
  SMOOTH = 4,
  PAVED = 5,
  KERB = 6,
  BARK = 7;
const finishes: Record<number, [number, number, number, number]> = {};
const give = (roles: number[], f: [number, number, number, number]) =>
  roles.forEach((r) => (finishes[r] = f));
give([ROLE.CONCRETE, ROLE.STONE], [0.42, 0.34, 0.5, PLAIN]);
give([ROLE.QUAY], [0.5, 0.3, 0.42, PAVED]);
give([ROLE.WALL1, ROLE.WALL2, ROLE.WALL3, ROLE.WALL4], [0.6, 0.14, 0.26, PLAIN]);
give([ROLE.GRASS], [0.6, 0.85, 0.7, GRASS]);
give([ROLE.FAR1, ROLE.FAR2], [0.012, 1, 0.8, HILL]);
give([ROLE.ROOF, ROLE.ROOF2], [0.5, 0.3, 0.5, TILE]);
give([ROLE.TREE, ROLE.TREE2], [0.55, 1.1, 0.8, GRASS]);
give([ROLE.TRUNK], [0.7, 0.7, 0.4, BARK]);
give([ROLE.KERB_A, ROLE.KERB_B, ROLE.PAINT], [0.62, 0.28, 0.5, KERB]);
const FINISH = Array.from(
  { length: 56 },
  (_, i) => new THREE.Vector4(...(finishes[i] ?? [0.7, 0.05, 0.12, SMOOTH])),
);

export function makeSurfaces(maps: Maps) {
  const light = makeLight(maps),
    { grit, lod, sunlight, lightAt, lampsAt, air, mirrorAt } = light,
    finish = uniformArray(FINISH, 'vec4');
  const tag = attribute('tag', 'vec4'),
    nrm = attribute('nrm', 'vec4'),
    uv = attribute('uv', 'vec2');
  type Kind = 'plain' | 'facade' | 'sign' | 'road' | 'apron' | 'flag' | 'leaf' | 'fence';

  /** The surface used by all still scenery. Variants add windows, lettering, the racing line, wind, leaves or wire. */
  const scenery = (kind: Kind) => {
    const m = new THREE.NodeMaterial();
    m.side = THREE.DoubleSide;
    m.name = kind;
    const cut = kind === 'leaf' || kind === 'fence';
    let pos: N = attribute('position', 'vec3');
    if (kind === 'flag') {
      const u = uv.x,
        t = look.time.mul(6.5).sub(u.mul(5.6)).add(tag.z.mul(40));
      pos = pos.add(
        vec3(u.mul(-0.12), sin(t.mul(0.7)).mul(u).mul(0.1).sub(u.mul(u).mul(0.25)), sin(t).mul(u).mul(0.36)),
      );
    }
    if (kind === 'leaf') {
      const t = look.time.mul(1.7).add(pos.x.mul(0.21)).add(pos.z.mul(0.17)).add(tag.z.mul(9));
      pos = pos.add(vec3(sin(t), sin(t.mul(1.7)).mul(0.4), sin(t.mul(0.83).add(1.3))).mul(0.055));
    }
    const role = byte(tag.x),
      role2 = byte(tag.y),
      flags = byte(tag.w),
      n3 = nrm.xyz,
      ao = clamp(nrm.w, 0, 1),
      is = (bit: number) => flags.div(int(bit)).mod(int(2)).equal(int(1));
    const base = FLAT(look.pal.element(role)),
      accent = FLAT(look.pal.element(role2)),
      fSeed = kind === 'road' ? varying(tag.z) : FLAT(tag.z),
      fTag = varying(tag.y);
    const facing = dot(n3, look.sun),
      spos = pos.add(n3.mul(select(facing.greaterThan(0), float(0.12), float(-0.12))));
    const sh = varying(look.shadowM.mul(vec4(spos, 1)).xyz),
      W = varying(pos),
      vN = varying(n3),
      vUv = varying(uv),
      vAo = varying(ao);
    const fGlow = FLAT(select(is(FLAG.GLOW), float(1), float(0))),
      fFinish = kind === 'plain' ? FLAT(finish.element(role)) : null,
      fGlass = kind === 'plain' ? FLAT(select(role.equal(int(ROLE.GLASS)), float(1), float(0))) : null;
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(pos, 1)).toVar();
    m.vertexNode = clip;
    ownVertex(m);
    if (cut) {
      m.alphaToCoverage = true;
      keepDistance(m, false, true);
    }
    m.fragmentNode = Fn(() => {
      const N = normalize(vN)
          .mul(cut ? float(1) : faceDirection)
          .toVar(),
        view = cameraPosition.sub(W),
        dist = length(view).toVar(),
        V = view.div(dist),
        a = abs(N);
      const L = base.toVar(),
        gloss = float(0).toVar(),
        rough = float(0).toVar(),
        emission = vec3(0, 0, 0).toVar(),
        glow = vec3(0, 0, 0).toVar();
      let cover: N = null;
      /** The surface laid flat: looked at from above for ground, from the side for walls. */
      const flat = select(a.y.greaterThan(0.6), W.xz, select(a.x.greaterThan(a.z), W.zy, W.xy));

      if (kind === 'plain') {
        const f = fFinish,
          k = f.x,
          g = grit(flat.mul(k), T.log2(dist.mul(look.sharp).mul(k.mul(512)).add(0.0001))).toVar(),
          wide = grit(
            flat.mul(k.mul(0.083)).add(0.37),
            T.log2(dist.mul(look.sharp).mul(k.mul(42)).add(0.0001)),
          ).toVar();
        const kindIs = (q: number) => abs(f.w.sub(q)).lessThan(0.5);
        L.mulAssign(float(1).add(g.z.sub(0.48).mul(f.y)).add(wide.w.sub(0.5).mul(f.z)));
        N.assign(
          normalize(
            N.add(
              vec3(g.x.sub(0.5), g.y.sub(0.5), g.x.sub(g.y))
                .mul(f.y.mul(0.55))
                .mul(smoothstep(60, 8, dist)),
            ),
          ),
        );
        If(kindIs(GRASS), () => {
          // tufts, dry patches and mowing lines
          const dry = smoothstep(0.5, 0.86, wide.w),
            stripe = step(0.5, fract(W.x.add(W.z.mul(0.35)).div(9)));
          L.assign(mix(L, L.mul(vec3(1.75, 1.3, 0.85)), dry.mul(0.55)));
          L.mulAssign(mix(float(1), stripe.mul(0.16).add(0.92), smoothstep(200, 40, dist)));
          L.mulAssign(g.w.mul(0.5).add(0.76));
        });
        If(kindIs(HILL), () => {
          // woodland on the slopes, scrub and bare rock where it is steep
          const h = grit(W.xz.mul(0.021), lod(dist, 0.021)),
            crown = grit(W.xz.mul(0.0061).add(vec2(W.y.mul(0.004), 0)), lod(dist, 0.0061)),
            wood = smoothstep(0.4, 0.62, crown.w),
            rock = smoothstep(0.62, 0.36, N.y.abs().add(h.w.sub(0.5).mul(0.35)));
          L.assign(mix(L.mul(1.5).mul(vec3(1.12, 1.0, 0.72)), L.mul(0.62), wood));
          L.mulAssign(mix(float(1), h.z.mul(1.5).add(0.3), wood.mul(0.8).add(0.12)));
          L.assign(mix(L, vec3(0.3, 0.26, 0.21).mul(h.w.add(0.55)), rock.mul(0.8)));
          N.assign(normalize(N.add(vec3(h.x.sub(0.5), 0, h.y.sub(0.5)).mul(wood.mul(1.2)))));
        });
        If(kindIs(TILE), () => {
          // courses of half-round clay tiles, each a slightly different firing
          const across = select(a.x.greaterThan(a.z), W.z, W.x),
            row = W.y.mul(3.1),
            col = across.mul(3.6),
            id = hash2(vec2(floor(col), floor(row).add(fSeed.mul(91)))),
            barrel = abs(fract(col).sub(0.5)).mul(2),
            lip = fract(row),
            near = smoothstep(130, 26, dist),
            slope = smoothstep(0.985, 0.9, a.y);
          const tile = float(1.06)
            .sub(barrel.mul(barrel).mul(0.42))
            .sub(smoothstep(0.78, 1, lip).mul(0.36))
            .add(id.sub(0.5).mul(0.3));
          L.mulAssign(mix(float(1), tile, near.mul(slope)));
        });
        If(kindIs(PAVED), () => {
          // stone slabs with grey joints
          const c = flat.div(vec2(1.6, 0.8)),
            r = floor(c.y),
            x = c.x.add(r.mod(2).mul(0.5)),
            j = min(
              abs(fract(x).sub(0.5)).oneMinus().sub(0.5).mul(1.6),
              abs(fract(c.y).sub(0.5)).oneMinus().sub(0.5).mul(0.8),
            ),
            w = dist.mul(look.sharp).mul(1.4).add(0.012),
            near = smoothstep(75, 16, dist);
          L.mulAssign(
            float(1)
              .sub(
                float(1)
                  .sub(smoothstep(0, w, j))
                  .mul(0.42)
                  .mul(near),
              )
              .add(
                hash2(vec2(floor(x), r))
                  .sub(0.5)
                  .mul(0.2)
                  .mul(near),
              ),
          );
        });
        If(kindIs(KERB), () => {
          // painted concrete, scrubbed by tyres
          const scrub = smoothstep(0.42, 0.75, grit(W.xz.mul(vec2(0.31, 0.27)), lod(dist, 0.3)).w);
          L.assign(mix(L, vec3(0.05, 0.05, 0.055), scrub.mul(0.42)));
          L.assign(mix(L, vec3(0.2, 0.19, 0.18), smoothstep(0.62, 0.8, g.w).mul(0.35)));
          gloss.assign(0.12);
        });
        If(kindIs(BARK), () => {
          L.mulAssign(
            abs(fract(W.y.mul(2.6).add(g.w.mul(0.6))).sub(0.5))
              .mul(0.7)
              .add(0.7),
          );
        });
        If(kindIs(SMOOTH), () => {
          gloss.assign(0.5); // rooms behind glass light up in the evening
          If(fGlass.mul(look.lamp).greaterThan(0.02), () => {
            const room = hash2(floor(flat.div(vec2(3.1, 3.4)).add(0.13)));
            glow.assign(
              look.win
                .mul(step(0.38, room))
                .mul(room.mul(0.5).add(0.16))
                .mul(smoothstep(0.05, 0.6, look.lamp)),
            );
          });
        });
      }

      if (kind === 'facade') {
        const c = vec2(vUv.x, vUv.y.negate().div(2.9)),
          f = fract(c),
          id = floor(c),
          w = fwidth(c).mul(0.7).add(0.0001),
          blur = smoothstep(0.35, 0.9, max(w.x, w.y)),
          inv = w.mul(2).reciprocal(),
          sharp = float(1).sub(blur);
        const box = (p: [number, number], q: [number, number]) => {
          const e = clamp(
            min(f.sub(vec2(...p)), vec2(...q).sub(f))
              .mul(inv)
              .add(0.5),
            0,
            1,
          );
          return e.x.mul(e.y);
        };
        const house = hash2(vec2(fSeed.mul(57.3), 3.1)),
          room = hash2(id.add(vec2(fSeed.mul(31.7), fSeed.mul(13.1)))),
          g = grit(flat.mul(0.33), lod(dist, 0.33)),
          wash = grit(vec2(flat.x.mul(0.19).add(fSeed.mul(7)), flat.y.mul(0.021)), float(1.5));
        const win = mix(box([0.335, 0.2], [0.665, 0.74]), float(0.17), blur),
          closed = step(0.8, fract(room.mul(7.3)));
        const shutters = mix(
          max(
            max(box([0.165, 0.2], [0.325, 0.74]), box([0.675, 0.2], [0.835, 0.74])),
            box([0.335, 0.2], [0.665, 0.74]).mul(closed),
          ).mul(step(0.3, fract(fSeed.mul(17)))),
          float(0.12),
          blur,
        );
        const bars = max(
            max(box([0.488, 0.2], [0.512, 0.74]), box([0.335, 0.385], [0.665, 0.405])),
            max(box([0.335, 0.2], [0.352, 0.74]), box([0.648, 0.2], [0.665, 0.74])),
          ),
          sill = box([0.3, 0.742], [0.7, 0.778]),
          under = box([0.3, 0.778], [0.7, 0.86]),
          lintel = box([0.31, 0.155], [0.69, 0.198]);
        // plaster: hand-trowelled, washed by rain, a shade different from the house next door, stained under every sill
        L.mulAssign(
          float(0.9)
            .add(house.mul(0.14))
            .add(g.w.sub(0.5).mul(0.2))
            .add(g.z.sub(0.5).mul(0.1))
            .sub(smoothstep(0.52, 0.85, wash.w).mul(0.2))
            .sub(under.mul(0.17).mul(sharp)),
        );
        const paint = mix(
            mix(
              look.pal.element(int(ROLE.SHUTTER)),
              look.pal.element(int(ROLE.ACC3)),
              step(0.5, fract(fSeed.mul(29))),
            ),
            vec3(0.2, 0.09, 0.05),
            step(0.72, fract(fSeed.mul(43))),
          ),
          slat = float(1).sub(
            float(0.42)
              .mul(sharp)
              .mul(step(0.5, fract(f.y.mul(21)))),
          );
        L.assign(mix(L, paint.mul(slat).mul(g.w.mul(0.3).add(0.85)), shutters));
        // glass: a dark room with a curtain, the sky across it, and a deep shadow under the lintel
        const R = V.negate().add(N.mul(dot(V, N).mul(2))),
          curtain = step(abs(f.x.sub(0.5)), room.mul(0.14).add(0.02))
            .oneMinus()
            .mul(step(0.35, room)),
          dim = mix(vec3(0.012, 0.016, 0.026), vec3(0.24, 0.22, 0.19), curtain.mul(0.55)),
          open = win.mul(float(1).sub(closed.mul(sharp)));
        L.assign(mix(L, dim, open));
        L.assign(mix(L, vec3(0.62, 0.6, 0.56), max(bars.mul(open), max(sill, lintel)).mul(sharp)));
        L.mulAssign(float(1).sub(box([0.335, 0.2], [0.665, 0.25]).mul(0.7).mul(sharp)));
        const pane = open.mul(float(1).sub(bars.mul(sharp))),
          fres = pow(float(1).sub(max(dot(N, V), 0)), 4)
            .mul(0.7)
            .add(0.1);
        emission.assign(
          mix(look.fog1, look.sky.element(int(4)), smoothstep(0, 0.45, R.y))
            .mul(fres)
            .mul(pane)
            .mul(mix(float(0.85), float(0.35), look.lamp)),
        );
        emission.addAssign(
          look.sunCol
            .mul(look.sunOn)
            .mul(pow(max(dot(R, look.disc), 0), 160))
            .mul(pane)
            .mul(1.4),
        );
        // rooms light up one at a time as the lamps come on, warm or cool, with the blind half down in some
        const on = step(room, mix(float(0.02), float(0.52), smoothstep(0.05, 0.8, look.lamp))),
          blind = step(fract(room.mul(5.1)).mul(0.42).add(0.2), f.y)
            .mul(0.72)
            .add(0.28),
          warm = mix(look.win, vec3(0.75, 0.85, 1), step(0.86, fract(room.mul(11.7))));
        glow.assign(
          warm.mul(
            pane
              .mul(on)
              .mul(mix(blind, float(0.7), blur))
              .mul(smoothstep(0.04, 0.65, look.lamp))
              .mul(fract(room.mul(3.7)).mul(0.9).add(0.45)),
          ),
        );
      }

      if (kind === 'sign') {
        const t0 = texture(maps.letters, vUv).r,
          w = fwidth(t0).mul(0.6).add(0.02);
        L.assign(mix(L, accent, smoothstep(float(0.5).sub(w), w.add(0.5), t0)));
        const g = grit(flat.mul(0.6), lod(dist, 0.6)),
          ground = step(0.8, a.y); // lettering painted on the road wears like the road
        L.mulAssign(
          mix(
            float(1),
            g.z
              .mul(0.55)
              .add(0.68)
              .mul(smoothstep(0.78, 0.5, g.w).mul(0.25).add(0.75)),
            ground,
          ),
        );
        emission.assign(L.mul(look.lamp.mul(0.5)).mul(ground.oneMinus()));
        gloss.assign(ground.oneMinus().mul(0.3));
      }

      if (kind === 'apron') {
        // painted run-off beside the road: bands, chevrons or plain, over the same stones as the road
        const g = texture(maps.grit, vUv.mul(0.62)),
          wide = texture(maps.grit, vUv.mul(vec2(0.05, 0.023))),
          out = vUv.x,
          along = vUv.y;
        const aa = (v: N, period: number) => {
            const q = v.div(period),
              e = fwidth(q).add(0.0001);
            return clamp(abs(fract(q).sub(0.5)).sub(0.25).div(e).add(0.5), 0, 1);
          },
          style = floor(fSeed.mul(4).add(0.5));
        const slash = aa(along.add(out.mul(1.6)), 5),
          bands = aa(out, 2.4),
          chevron = aa(along.add(abs(out.sub(3)).mul(1.4)), 6),
          mask = select(
            style.lessThan(0.5),
            float(0),
            select(style.lessThan(1.5), slash, select(style.lessThan(2.5), bands, chevron)),
          );
        const wear = texture(maps.wear, vec2(out.div(18).add(0.31), along.div(96).add(0.4)));
        L.assign(mix(L, accent, mask));
        const bare = smoothstep(0.66, 0.92, g.z.mul(0.5).add(wide.w.mul(0.62)));
        L.assign(mix(L, look.pal.element(int(ROLE.ROAD)), bare.mul(0.6)));
        L.mulAssign(g.z.mul(0.6).add(0.7));
        L.mulAssign(wide.w.mul(0.4).add(0.8));
        L.mulAssign(float(1).sub(wear.x.mul(0.62)).sub(wear.y.mul(0.3)));
        N.assign(normalize(N.add(vec3(g.x.sub(0.5), 0, g.y.sub(0.5)).mul(smoothstep(40, 6, dist).mul(0.5)))));
        rough.assign(g.z);
        gloss.assign(0.16);
      }

      if (kind === 'road') {
        const lat = vUv.x,
          along = vUv.y,
          tunnel = step(0.9, fSeed),
          g = texture(maps.grit, vUv.mul(0.62)),
          wide = texture(maps.grit, vUv.mul(vec2(0.055, 0.019))),
          streak = texture(maps.grit, vUv.mul(vec2(0.31, 0.0043))),
          wear = texture(maps.wear, vec2(lat.div(18).add(0.5), along.div(96)));
        // where the cars run: rubber laid down along the racing line, heaviest where they brake and turn
        const off = abs(lat.sub(fTag.mul(2).sub(1).mul(8))),
          work = clamp(fSeed.mul(1.25), 0, 1).mul(tunnel.oneMinus()).add(tunnel.mul(0.4)),
          wheel = off.sub(0.84).div(0.5),
          groove = exp(off.div(2.1).pow(2).negate()),
          tread = exp(wheel.mul(wheel).negate());
        const rubber = clamp(
          groove.mul(0.34).add(tread.mul(0.46)).mul(work.mul(0.75).add(0.4)).mul(streak.w.mul(0.9).add(0.5)),
          0,
          0.85,
        ).toVar();
        L.mulAssign(g.z.mul(0.86).add(0.58));
        L.mulAssign(wide.w.mul(0.5).add(0.76));
        L.mulAssign(wear.z.mul(0.62).add(0.69));
        L.mulAssign(streak.w.mul(0.22).add(0.89));
        L.assign(
          mix(
            L,
            vec3(0.0145, 0.0145, 0.016),
            clamp(rubber.add(wear.x.mul(0.62)).add(wear.y.mul(0.66)).add(wear.w.mul(0.34)), 0, 0.9),
          ),
        );
        // pale dust and marbles gather where nobody drives
        L.assign(
          mix(
            L,
            vec3(0.2, 0.185, 0.165),
            smoothstep(5.2, 7.4, abs(lat)).mul(g.w.mul(0.5).add(0.12)).mul(groove.oneMinus()),
          ),
        );
        const near = smoothstep(46, 5, dist);
        N.assign(
          normalize(N.add(vec3(g.x.sub(0.5), 0, g.y.sub(0.5)).mul(near.mul(rubber.mul(-0.4).add(0.62))))),
        );
        rough.assign(g.z);
        gloss.assign(rubber.mul(0.4).add(0.2));
        emission.assign(vec3(0.05, 0.056, 0.07).mul(tunnel).mul(L.mul(6).add(0.25)));
        L.assign(mix(L, L.mul(0.8), tunnel));
      }

      if (kind === 'flag') {
        const fold = sin(look.time.mul(6.5).sub(vUv.x.mul(5.6)).add(fSeed.mul(40)));
        L.mulAssign(fold.mul(0.17).mul(vUv.x).add(0.95));
      }
      if (kind === 'leaf') {
        const t = texture(maps.leaves, vUv),
          e = max(fwidth(t.w), 0.02);
        cover = clamp(t.w.sub(0.36).div(e).add(0.5), 0, 1);
        L.assign(mix(L, accent, t.y.mul(0.8)).mul(t.x.mul(1.5).add(0.32)));
      }
      if (kind === 'fence') {
        const t = texture(maps.mesh, vUv),
          far = smoothstep(18, 75, dist);
        cover = mix(clamp(t.w.mul(1.25), 0, 1), float(0.2), far);
        L.mulAssign(t.x.mul(0.5).add(0.5));
      }

      const shf = sunlight(sh, kind === 'road' || kind === 'apron' || kind === 'plain' || kind === 'sign');
      const lamps = lampsAt(W),
        lc = lightAt(W, N, shf, vAo, lamps); // one look at the lamp map serves the whole pixel
      if (kind === 'leaf') {
        const through = pow(max(dot(V, look.sun).negate(), 0), 3)
          .mul(shf)
          .mul(look.sunOn);
        lc.addAssign(
          look.sunCol
            .mul(vec3(0.95, 1, 0.35))
            .mul(through)
            .mul(0.75),
        );
      }
      const col = L.mul(lc).add(emission).toVar();
      // a sheen on anything smooth: the sun's own reflection, and the sky at a glancing angle
      if (kind !== 'leaf' && kind !== 'fence' && kind !== 'flag' && kind !== 'facade') {
        const H = normalize(look.sun.add(V)),
          nh = max(dot(N, H), 0),
          nv = max(dot(N, V), 0),
          f = pow(float(1).sub(nv), 5);
        col.addAssign(
          look.sunCol
            .mul(look.sunOn)
            .mul(shf)
            .add(lamps.mul(0.5))
            .mul(pow(nh, 46))
            .mul(gloss)
            .mul(rough.mul(0.8).add(0.35)),
        );
        col.addAssign(
          mix(look.fog1, look.sky.element(int(3)), 0.45)
            .mul(f.mul(gloss.mul(0.55)))
            .mul(vAo),
        );
      }
      if (kind === 'road' || kind === 'apron')
        If(look.wet.greaterThan(0.01), () => {
          // standing water: darker stones and the world upside down in it
          const w = look.wet.mul(kind === 'road' ? mix(float(1), float(0.22), step(0.9, fSeed)) : float(1)),
            still = grit(W.xz.mul(0.045), float(1)).w,
            g2 = grit(W.xz.mul(0.62), lod(dist, 0.62)).z,
            pool = smoothstep(float(0.72).sub(w.mul(0.3)), float(0.84).sub(w.mul(0.22)), still),
            r = texture(
              maps.waves,
              W.xz.mul(0.31).add(vec2(look.time.mul(0.21), look.time.mul(-0.17))),
            ).level(lod(dist, 0.31, 256)),
            n = normalize(
              vec3(r.x.sub(0.5).mul(0.05), 1, r.y.sub(0.5).mul(0.05)).add(
                N.mul(vec3(1, 0, 1)).mul(pool.oneMinus().mul(0.35)),
              ),
            ).toVar();
          If(dist.lessThan(30).and(w.greaterThan(0.3)), () => {
            // rings where drops land
            for (const k of [0, 1]) {
              const p = W.xz.mul(2.6 + k * 1.3).add(k * 5.1),
                id = floor(p),
                h = hash2(id.add(k * 13)),
                t = fract(look.time.mul(1.5).add(h)),
                o = vec2(hash2(id.add(3.3)), hash2(id.add(8.1)))
                  .sub(0.5)
                  .mul(0.4),
                d = fract(p).sub(0.5).sub(o),
                r = length(d),
                ring = sin(r.sub(t.mul(0.42)).mul(46))
                  .mul(smoothstep(0.07, 0.0, abs(r.sub(t.mul(0.42)))))
                  .mul(t.oneMinus())
                  .mul(step(h, w));
              n.addAssign(
                vec3(d.x, 0, d.y)
                  .div(max(r, 0.02))
                  .mul(ring)
                  .mul(smoothstep(30, 8, dist))
                  .mul(0.2),
              );
            }
            n.assign(normalize(n));
          });
          const R = V.negate().add(n.mul(max(dot(V, n), 0.02).mul(2))),
            F = pow(float(1).sub(max(dot(V, n), 0)), 5)
              .mul(0.92)
              .add(0.03);
          col.mulAssign(mix(float(1), mix(float(0.62), float(0.42), pool), w));
          col.addAssign(
            mirrorAt(R, W, 2.5, lamps)
              .mul(F)
              .mul(mix(float(0.55), float(1), pool))
              .mul(w),
          );
          If(look.lamp.greaterThan(0.2), () => {
            // lamps smeared down the road towards you, the way wet tarmac pulls every light into a stripe
            const s = vec3(0, 0, 0).toVar(),
              go = R.xz.div(max(length(R.xz), 0.05));
            for (const [m, k] of [
              [7, 0.5],
              [15, 1],
              [27, 0.9],
              [44, 0.6],
            ]) {
              const h = texture(maps.heads, W.xz.add(go.mul(m)).sub(look.mapO).mul(look.mapS)).level(1).xyz;
              s.addAssign(h.mul(h).mul(k));
            }
            col.addAssign(
              s
                .mul(look.lamp)
                .mul(w)
                .mul(mix(float(0.35), float(1), pool))
                .mul(g2.mul(0.7).add(0.5))
                .mul(0.5)
                .mul(smoothstep(0.75, 0.2, abs(V.y))),
            );
          });
        });
      const shine = L.mul(float(0.9).add(look.lamp.mul(1.1)));
      col.assign(mix(col, shine, fGlow));
      if (kind === 'facade') col.addAssign(glow);
      const out = air(col, W, dist);
      return cover === null ? out : vec4(out.xyz, cover);
    })();
    return m;
  };

  // ---- cars: every car on the track in one draw. Each instance brings its position, wheel turn, wheel lift and team.
  const row = (i: number) => attribute(`row${i}`, 'vec4');
  const carVertex = () => {
    const P0 = attribute('position', 'vec3'),
      part = byte(tag.w),
      A = row(3),
      B = row(4),
      C = row(5);
    const p = P0.toVar(),
      n = nrm.xyz.toVar(),
      rot = (v: N, s: N, c: N, axis: 'x' | 'y') =>
        axis === 'x'
          ? vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c)))
          : vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    HUBS.forEach((h, i) =>
      If(part.equal(int(i + 1)), () => {
        const hub = vec3(...h),
          a = [A.x, A.y, A.z, A.w][i].negate(),
          s = sin(a),
          c = cos(a),
          q = rot(p.sub(hub), s, c, 'x').toVar(),
          k = rot(n, s, c, 'x').toVar();
        if (i < 2) {
          const e = sin(C.x),
            f = cos(C.x);
          q.assign(rot(q, e, f, 'y'));
          k.assign(rot(k, e, f, 'y'));
        }
        p.assign(q.add(hub).add(vec3(0, [B.x, B.y, B.z, B.w][i], 0)));
        n.assign(k);
      }),
    );
    If(part.equal(int(PART.WHEEL)), () => {
      const o = vec3(0, 0.645, -0.48),
        s = sin(C.x.mul(3.4)),
        c = cos(C.x.mul(3.4)),
        q = p.sub(o).toVar();
      p.assign(vec3(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)), q.z).add(o));
    });
    If(part.equal(int(PART.DRIVER)).and(look.inside.greaterThan(0.5)).and(C.y.lessThan(0.5)), () => {
      p.assign(vec3(0, 0.3, 0));
    });
    // Buckle the front planes and twist the rear aerofoil in both render and shadow passes.
    const wings = row(6),
      side = smoothstep(-0.55, 0.55, P0.x);
    const nose = smoothstep(2.38, 3.09, P0.z.negate()).mul(mix(wings.x, wings.y, side));
    const tail = smoothstep(1.94, 2.38, P0.z)
      .mul(mix(wings.z, wings.w, side))
      .mul(smoothstep(0.4, 0.8, P0.y));
    const fold = abs(P0.x).mul(0.34).add(0.06);
    p.addAssign(
      vec3(
        P0.x.mul(nose.add(tail)).mul(-0.16),
        nose.mul(fold).sub(tail.mul(fold.add(0.15))),
        nose.mul(0.44).sub(tail.mul(0.21)),
      ),
    );
    // Detachable bodywork: the physics model clears a bit per torn-off piece and the matching vertices fold into nothing.
    const bits = row(7).x.add(0.5).toInt(),
      has = (k: number) =>
        bits
          .div(int(1 << k))
          .mod(int(2))
          .equal(int(1));
    const gone = part
      .equal(int(PART.WING_L))
      .and(has(0))
      .or(part.equal(int(PART.WING_R)).and(has(1)))
      .or(part.equal(int(PART.REAR_WING)).and(has(2)))
      .or(part.equal(int(PART.SPONSOR)).and(has(2)))
      .or(part.equal(int(PART.NUM_WING)).and(has(2)))
      .or(part.equal(int(PART.NOSE)).and(has(3)))
      .or(part.equal(int(PART.NUM_NOSE)).and(has(3)))
      .or(part.equal(int(PART.COVER)).and(has(4)))
      .or(part.equal(int(PART.NUM_FIN)).and(has(4)))
      .or(part.equal(int(PART.MIRROR_L)).and(has(5)))
      .or(part.equal(int(PART.MIRROR_R)).and(has(6)))
      .or(part.equal(int(PART.BARGE)).and(has(7)));
    p.assign(select(gone, vec3(0, 0, 0), p));
    const h = vec4(p, 1),
      W = vec3(dot(row(0), h), dot(row(1), h), dot(row(2), h)),
      Nw = vec3(dot(row(0).xyz, n), dot(row(1).xyz, n), dot(row(2).xyz, n));
    return { W, Nw, part, C, P0 };
  };
  const carPosition = Fn(() => {
    const { W } = carVertex();
    return W;
  });
  const car = carPaint({ light, carVertex, row, tag, uv });
  /** A soft dark patch under each car, where neither sun nor sky reaches. */
  const under = new THREE.NodeMaterial();
  under.name = 'under';
  under.side = THREE.DoubleSide;
  under.transparent = true;
  under.depthWrite = false;
  under.polygonOffset = true;
  under.polygonOffsetFactor = -3;
  under.polygonOffsetUnits = -6;
  keepDistance(under);
  {
    const p = attribute('position', 'vec3'),
      h = vec4(p.x.mul(1.5), 0.02, p.z.mul(3.3), 1),
      w = vec3(dot(row(0), h), dot(row(1), h), dot(row(2), h)),
      q = varying(p.xz),
      solid = varying(row(5).z.mul(0.5));
    under.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1));
    under.fragmentNode = Fn(() => {
      const d = vec2(abs(q.x).mul(1.5), abs(q.y).mul(3.3)).sub(vec2(0.72, 2.25)),
        e = length(max(d, 0)),
        wheels = float(1).sub(
          smoothstep(
            0,
            0.42,
            length(vec2(abs(q.x).mul(1.5).sub(0.8), abs(q.y.mul(3.3).add(0.15)).sub(1.75)).mul(vec2(1, 0.8))),
          ),
        );
      return vec4(
        0.004,
        0.004,
        0.008,
        clamp(
          max(
            float(1)
              .sub(smoothstep(0, 0.72, e))
              .mul(0.74),
            wheels.mul(0.9),
          ),
          0,
          1,
        ).mul(select(solid.greaterThan(1), float(0), float(1))),
      );
    })();
  }
  const depth = (position: N) => {
    const m = new THREE.NodeMaterial();
    m.side = THREE.DoubleSide;
    m.colorWrite = false;
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(position, 1));
    m.fragmentNode = vec4(1);
    return m;
  };
  const shadow = ownVertex(depth(attribute('position', 'vec3'))),
    carShadow = depth(carPosition());
  // The cars' shape alone goes down first, a hair behind the real thing, so their costly paint is worked out once for each pixel instead of once for every layer of bodywork.
  const carShape = depth(
    Fn(() => {
      const { W, part } = carVertex(),
        printed = part
          .equal(int(PART.NUMBER))
          .or(part.greaterThanEqual(int(PART.NUM_NOSE)).and(part.lessThanEqual(int(PART.NUM_WING))));
      return select(printed, vec3(0, 0, 0), W);
    })(),
  );
  carShape.polygonOffset = true;
  carShape.polygonOffsetFactor = 1;
  carShape.polygonOffsetUnits = 2;
  {
    const ghost = FLAT(floor(row(5).z.mul(0.5)).div(8));
    carShape.fragmentNode = Fn(() => {
      T.Discard(
        ghost
          .greaterThan(0.02)
          .and(hash2(floor(T.screenCoordinate.xy.div(look.px.mul(2.4)))).lessThan(ghost.mul(0.98))),
      );
      return vec4(1);
    })();
  }
  const leafShadow = ownVertex(depth(attribute('position', 'vec3'))),
    q = varying(uv);
  leafShadow.fragmentNode = Fn(() => {
    T.Discard(texture(maps.leaves, q).level(1).w.lessThan(0.4));
    return vec4(1);
  })();

  // ---- crowd: one small figure, thousands of instances, all movement in the vertex shader
  const crowd = new THREE.NodeMaterial();
  crowd.name = 'crowd';
  crowd.side = THREE.DoubleSide;
  {
    const spot = attribute('spot', 'vec4'),
      who = attribute('who', 'vec4'); // xyz + turn; shirt, skin, height, seed (+1 = waving)
    const seed = fract(who.w),
      waving = step(1, who.w),
      part = byte(tag.w),
      beat = look.time.mul(seed.mul(3).add(7)).add(seed.mul(50)),
      hop = max(0, sin(beat)).mul(look.hype).mul(0.22);
    const P0 = attribute('position', 'vec3'),
      arm = part
        .equal(int(1))
        .or(part.equal(int(2)))
        .or(part.equal(int(5)));
    const sign = select(part.equal(int(1)), float(-1), float(1));
    const cheer = waving.mul(select(part.equal(int(1)), step(0.34, seed), float(1)));
    const angle = sign.mul(cheer.mul(sin(beat).mul(0.29).add(2.53)).add(0.05));
    const rotate = (q: N) =>
      vec3(q.x.mul(cos(angle)).sub(q.y.mul(sin(angle))), q.x.mul(sin(angle)).add(q.y.mul(cos(angle))), q.z);
    const shoulder = vec3(sign.mul(0.205), 1.35, 0);
    const cap = select(
      part.equal(int(3)),
      step(0.56, seed),
      select(
        part.equal(int(4)),
        step(seed, 0.46),
        select(part.equal(int(5)), step(0.8, seed).mul(waving), float(1)),
      ),
    );
    const p = select(arm, rotate(P0.sub(shoulder)).add(shoulder), P0)
      .mul(vec3(1, who.z, 1))
      .mul(cap);
    const s = sin(spot.w),
      c = cos(spot.w),
      turn = (v: N) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    const w = turn(p)
        .add(spot.xyz)
        .add(vec3(0, hop.mul(waving), 0)),
      n = turn(select(arm, rotate(nrm.xyz), nrm.xyz));
    const slot = byte(tag.x),
      rN = select(
        slot.equal(int(ROLE.SKIN)),
        who.y.add(0.5).toInt(),
        select(slot.equal(int(ROLE.HULL)), who.x.add(0.5).toInt(), slot),
      );
    // trousers in denim, black, sand or grey; hair from black to fair; the flags in the race's colours
    const dress = fract(seed.mul(37.7)),
      hair = fract(seed.mul(91.3)),
      legs = select(
        dress.lessThan(0.42),
        vec3(0.045, 0.075, 0.15),
        select(
          dress.lessThan(0.7),
          vec3(0.02, 0.02, 0.024),
          select(dress.lessThan(0.86), vec3(0.32, 0.26, 0.18), vec3(0.14, 0.14, 0.15)),
        ),
      );
    const locks = select(
        hair.lessThan(0.45),
        vec3(0.012, 0.01, 0.01),
        select(
          hair.lessThan(0.75),
          vec3(0.06, 0.032, 0.018),
          select(hair.lessThan(0.9), vec3(0.3, 0.2, 0.09), vec3(0.32, 0.31, 0.3)),
        ),
      ),
      topHalf = P0.y.greaterThan(1.4);
    const cloth = select(
      slot.equal(int(ROLE.CARBON)),
      legs,
      select(
        slot.equal(int(ROLE.TYRE)).and(topHalf),
        locks,
        select(
          part.equal(int(5)).and(slot.equal(int(ROLE.HULL))),
          look.pal.element(select(dress.lessThan(0.5), int(ROLE.ACC1), int(ROLE.ACC2))),
          look.pal.element(rN),
        ),
      ),
    );
    const base = FLAT(cloth),
      clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1)).toVar(),
      W = varying(w),
      vN = varying(n),
      sh = varying(look.shadowM.mul(vec4(w, 1)).xyz);
    crowd.vertexNode = clip;
    const lift = varying(P0.y);
    crowd.fragmentNode = Fn(() => {
      const N = normalize(vN).mul(faceDirection),
        view = cameraPosition.sub(W),
        dist = length(view).toVar(),
        lc = lightAt(W, N, sunlight(sh, false), smoothstep(-0.2, 1.1, lift).mul(0.6).add(0.4));
      return air(base.mul(lc), W, dist);
    })();
  }
  const materials: Record<string, THREE.NodeMaterial> = {
    car,
    carShape,
    under,
    crowd,
    shadow,
    carShadow,
    leafShadow,
    sky: makeSky(light),
    sea: makeSea(light),
  };
  for (const k of ['plain', 'facade', 'sign', 'road', 'apron', 'flag', 'leaf', 'fence'] as const)
    materials[k] = scenery(k);
  return { materials, sunlight, light };
}
/** The city is drawn from draw lists (see Sectors) without per-object matrices, so three's own placing of batched objects is left out. */
function ownVertex(m: THREE.NodeMaterial) {
  m.setupPosition = (() => positionLocal) as unknown as typeof m.setupPosition;
  return m;
}
