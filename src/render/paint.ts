import * as THREE from 'three/webgpu';
import { HUBS, PART } from './carModel.ts';
import { LETTER_ROWS } from './lettering.ts';
import { ROLE } from './roles.ts';
import { FLAT, hash2, byte, look, T, type Light } from './shade.ts';
type N = any;
const {
  abs,
  atan,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  Discard,
  dot,
  exp,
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
  pow,
  screenCoordinate,
  select,
  smoothstep,
  step,
  texture,
  vec2,
  vec3,
  vec4,
} = T;

/** Shut lines round the body, in model space: nose tip, nose joint, cockpit front, cover joint, gearbox. */
const JOINTS = [-2.62, -1.02, 0.28, 1.12];
type Parts = { light: Light; carVertex: () => { W: N; Nw: N; P0: N }; row: (i: number) => N; tag: N; uv: N };

/**
 * The cars' skin: lacquered paint over a printed livery, carbon weave, tyres with moulded lettering, glass and hot metal.
 * One material for the whole field, because every car is drawn in one call.
 */
export function carPaint({ light, carVertex, row, tag, uv }: Parts) {
  const { maps, sunlight, lightAt, lampsAt, air, mirrorAt, grit } = light,
    car = new THREE.NodeMaterial();
  car.name = 'car';
  car.side = THREE.DoubleSide;
  car.depthWrite = false; // its shape is already laid down, so hidden paint can be skipped before it is worked out
  const vNormal = T.varyingProperty('vec3', 'vCarN'),
    W = T.varyingProperty('vec3', 'vCarW'),
    vsh = T.varyingProperty('vec3', 'vCarSh'),
    vLocal = T.varyingProperty('vec3', 'vCarL'),
    vFace = T.varyingProperty('vec3', 'vCarF');
  const both = Fn(() => {
    const { W: w, Nw, P0 } = carVertex();
    vLocal.assign(P0);
    vFace.assign(T.attribute('nrm', 'vec4').xyz);
    vNormal.assign(Nw);
    return w;
  });
  const C = row(5),
    team = C.y,
    r0 = byte(tag.x),
    r1 = byte(tag.y),
    shift = (r: N) => select(r.greaterThanEqual(int(ROLE.CAR0)), r.add(team.mul(3).add(0.5).toInt()), r),
    a = shift(r0),
    b = shift(r1),
    part = tag.w.mul(255);
  const slot = (k: number) =>
    FLAT(
      look.pal.element(
        team
          .mul(3)
          .add(ROLE.CAR0 + k + 0.5)
          .toInt(),
      ),
    );
  const L = FLAT(look.pal.element(a)),
    L2 = FLAT(look.pal.element(b)),
    second = slot(1),
    third = slot(2),
    pattern = FLAT(look.pattern.element(team.add(0.5).toInt()));
  const info = FLAT(vec4(part, tag.z, team, C.z.mod(2))),
    ghost = FLAT(floor(C.z.mul(0.5)).div(8)),
    role = FLAT(a.toFloat()),
    own = FLAT(r0.toFloat());
  const worn = FLAT(clamp(max(max(row(6).x, row(6).y), max(row(6).z, row(6).w)), 0, 1));
  car.vertexNode = Fn(() => {
    const w = both().toVar();
    W.assign(w);
    const n = normalize(vNormal),
      s = n.mul(select(dot(n, look.sun).greaterThan(0), float(0.045), float(-0.045)));
    vsh.assign(look.shadowM.mul(vec4(w.add(s), 1)).xyz);
    return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1));
  })();

  car.fragmentNode = Fn(() => {
    Discard(
      ghost
        .greaterThan(0.02)
        .and(hash2(floor(screenCoordinate.xy.div(look.px.mul(2.4)))).lessThan(ghost.mul(0.98))),
    );
    const view = cameraPosition.sub(W),
      dist = length(view).toVar(),
      V = view.div(dist),
      n = normalize(vNormal).toVar();
    n.assign(n.mul(select(dot(n, V).lessThan(0), float(-1), float(1))));
    const P = vLocal,
      F = normalize(vFace),
      l = L.toVar(),
      is = (r: number) => step(abs(role.sub(r)), 0.5),
      part = info.x,
      isPart = (k: number) => step(abs(part.sub(k)), 0.5),
      q = uv.toVarying();
    const paint = step(31.5, role),
      carbon = is(ROLE.CARBON),
      tyre = is(ROLE.TYRE),
      glass = is(ROLE.GLASS),
      metal = max(is(ROLE.METAL), is(ROLE.LIGHTMETAL)),
      hero = isPart(PART.HERO),
      suit = isPart(PART.DRIVER).add(hero).mul(paint);
    const body = paint.mul(step(9.5, part).add(step(part, 0.5)).sub(suit).clamp(0, 1)),
      wheel = step(0.5, part).mul(step(part, 4.5)),
      close = smoothstep(26, 5, dist).toVar(),
      closer = smoothstep(9, 2.4, dist);

    // ---- livery: a printed pattern that breaks up along the car, from solid to bare
    const kind = pattern.x,
      size = pattern.y,
      side = step(0.6, abs(F.x)),
      flat = vec2(P.z.add(3.1), mix(P.x.add(20), P.y.add(20), side)),
      gone = clamp(flat.x.sub(pattern.z).div(pattern.w.sub(pattern.z)), 0, 1);
    const c = flat.div(size),
      brick = vec2(c.x, c.y.div(0.866)),
      hexRow = floor(brick.y),
      hexX = fract(brick.x.add(hexRow.mod(2).mul(0.5))).sub(0.5),
      hexY = fract(brick.y).sub(0.5).mul(0.866),
      hexD = max(abs(hexX), abs(hexX).mul(0.5).add(abs(hexY).mul(0.866)));
    const sq = floor(c),
      sf = abs(fract(c).sub(0.5)),
      square = max(sf.x, sf.y),
      odd = sq.x.add(sq.y).mod(2),
      slash = abs(fract(c.x.add(c.y.mul(0.8))).sub(0.5)),
      dot2 = length(fract(c).sub(0.5));
    const shape = select(
        kind.lessThan(1.5),
        square.add(odd.mul(0.6)),
        select(kind.lessThan(2.5), hexD.mul(1.06), select(kind.lessThan(3.5), slash, dot2.mul(0.92))),
      ),
      reach = float(1).sub(gone).mul(0.56);
    const soft = clamp(fwidth(c.x).add(fwidth(c.y)), 0.01, 0.5),
      print = clamp(reach.sub(shape).div(soft).add(0.5), 0, 1).mul(step(0.5, kind)).mul(step(gone, 0.995));
    const main = step(abs(own.sub(ROLE.CAR0)), 0.5);
    l.assign(mix(l, second, print.mul(body).mul(main)));

    // ---- numbers and sponsors
    const isNum = isPart(PART.NUMBER).add(step(17.5, part).mul(step(part, 20.5))),
      isSp = isPart(PART.SPONSOR).add(isPart(PART.DECAL));
    const glyph = select(
      isNum.greaterThan(0.5),
      float(8).add(info.z),
      T.array([4, 7, 6, 1, 2, 3, 0, 5].map((x) => float(x))).element(info.z.add(0.5).toInt()),
    );
    // tyre walls carry their maker's name twice round, moulded in and painted
    const rear = step(2.5, part),
      front = float(1).sub(rear),
      hub = vec2(mix(HUBS[0][1], HUBS[2][1], rear), mix(HUBS[0][2], HUBS[2][2], rear)),
      rim = P.yz.sub(hub),
      rr = length(rim),
      turn = atan(rim.y, rim.x)
        .div(Math.PI * 2)
        .add(0.5)
        .toVar(),
      wall = tyre.mul(step(0.7, abs(F.x))),
      letterU = fract(turn.mul(2)).mul(1.7).sub(0.35),
      letterV = rr.sub(0.247).div(0.062);
    const inBand = step(0, letterV)
        .mul(step(letterV, 1))
        .mul(step(0, letterU))
        .mul(step(letterU, 1))
        .mul(wall),
      flip = select(F.x.greaterThan(0), float(1).sub(letterU), letterU);
    const decalU = select(isNum.greaterThan(0.5), q.x.mul(0.25).add(0.375), q.x),
      at = select(
        wall.greaterThan(0.5),
        vec2(flip, float(1).sub(float(7).sub(letterV).div(LETTER_ROWS))),
        vec2(decalU, float(1).sub(glyph.add(1).sub(q.y).div(LETTER_ROWS))),
      );
    const t0 = texture(maps.letters, at).grad(
        vec2(fwidth(q.x).mul(0.6).add(fwidth(rr).mul(1.4)), 0),
        vec2(0, fwidth(q.y).add(fwidth(rr).mul(15)).div(LETTER_ROWS)),
      ).r,
      tw = fwidth(t0).mul(0.6).add(0.03).min(0.4),
      mask = smoothstep(float(0.5).sub(tw), tw.add(0.5), t0);
    Discard(isNum.greaterThan(0.5).and(mask.lessThan(0.5)));
    l.assign(mix(l, L2, mask.mul(isSp)));

    // Rubber, suit and bodywork each use two samples of the same texture. Choose coordinates first.
    // Only flat material tags make the choice, so neighbouring fragments still agree on the mip level.
    const rubberUV = vec4(turn.mul(9), P.x.mul(2.4), turn.mul(1.2), P.x.mul(5)),
      suitUV = vec4(P.xy.add(P.z).mul(vec2(3.1, 2.2)), P.x.add(P.z).mul(0.9), P.y.mul(1.7)),
      paintUV = vec4(P.xz.mul(5.3).add(P.y.mul(3.1)), P.xz.mul(vec2(0.9, 0.55)).add(P.y)),
      detail = select(
        tyre.greaterThan(0.5),
        rubberUV,
        select(suit.greaterThan(0.5), suitUV, paintUV),
      ).toVar(),
      fine = grit(detail.xy).toVar(),
      coarse = grit(detail.zw).toVar();
    // ---- what each material is like up close
    const blur = smoothstep(3, 16, look.rush),
      tread = tyre.mul(float(1).sub(wall));
    const scuffs = coarse.w;
    l.assign(l.mul(mix(float(1), fine.z.mul(0.7).add(0.62).mul(scuffs.mul(0.5).add(0.72)), tread))); // rolled-up rubber on the tread
    const ring = smoothstep(0.004, 0.001, abs(rr.sub(0.318)).sub(0.006)).mul(wall); // compound colour round the shoulder
    l.assign(mix(l, vec3(0.82, 0.62, 0.05), max(ring, inBand.mul(mix(mask, float(0.24), blur))).mul(0.92)));
    // carbon: a two-by-two twill whose threads catch the light one way and then the other
    const lay = mix(vec2(P.x, P.z), vec2(P.y, P.z), step(0.6, abs(F.x))),
      th = vec2(lay.x.add(lay.y), lay.x.sub(lay.y)).mul(74),
      cell = floor(th),
      over = step(cell.x.add(cell.y).mod(4), 1.5),
      crown = select(over.greaterThan(0.5), abs(fract(th.x).sub(0.5)), abs(fract(th.y).sub(0.5))),
      weaveOn = carbon.mul(float(1).sub(smoothstep(0.35, 1.1, fwidth(th.x).add(fwidth(th.y)))));
    l.assign(
      l.mul(mix(float(1), mix(float(0.5), float(1.7), over).mul(float(1.15).sub(crown.mul(0.9))), weaveOn)),
    );
    // bodywork joints with their fasteners
    let joint: N = float(9);
    for (const z of JOINTS) joint = min(joint, abs(P.z.sub(z)));
    const jw = fwidth(P.z).add(0.0012),
      line = float(1).sub(smoothstep(0.0014, jw.add(0.0014), joint)),
      round = P.x.abs().add(P.y).mul(11),
      stud = float(1).sub(
        smoothstep(0.004, 0.0055, length(vec2(joint.sub(0.022), fract(round).sub(0.5).div(11)))),
      ),
      shell = body.mul(step(part, 0.5).add(isPart(PART.COVER)).add(isPart(PART.NOSE)).clamp(0, 1));
    l.assign(mix(l, vec3(0.012, 0.012, 0.014), line.mul(shell).mul(close).mul(0.85)));
    l.assign(mix(l, vec3(0.32, 0.33, 0.35), stud.mul(shell).mul(closer)));
    // race suit: folds and stitching rather than lacquer
    const fabric = suit.mul(select(hero.greaterThan(0.5), step(P.y, 1.56), step(P.y, 0.76))),
      cloth = fine,
      crease = coarse;
    l.assign(l.mul(mix(float(1), cloth.w.mul(0.34).add(0.72), fabric)));
    n.assign(
      normalize(
        n.add(
          vec3(crease.x.sub(0.5), crease.y.sub(0.5).mul(0.8), crease.x.sub(crease.y))
            .mul(1.5)
            .add(vec3(cloth.x.sub(0.5), cloth.y.sub(0.5), 0).mul(0.5))
            .mul(fabric),
        ),
      ),
    );
    const dirt = coarse.w,
      low = smoothstep(0.42, 0.06, P.y).mul(body);
    l.assign(mix(l, vec3(0.085, 0.078, 0.07), low.mul(smoothstep(0.35, 0.8, dirt)).mul(0.4)));

    // ---- light
    const sh = sunlight(vsh),
      hollow = mix(
        mix(float(1), smoothstep(-0.06, 0.5, P.y).mul(0.62).add(0.38), step(n.y, 0.75)).mul(
          mix(float(1), smoothstep(0.1, 0.26, rr), wheel.mul(float(1).sub(tyre))),
        ),
        float(1),
        hero,
      ).toVar(),
      deep = smoothstep(0.32, 0.2, length(P.xz.sub(vec2(0, -0.12)).div(vec2(0.8, 1.75))))
        .mul(step(P.y, 0.7))
        .mul(float(1).sub(isPart(PART.DRIVER)).sub(hero));
    hollow.mulAssign(float(1).sub(deep.mul(0.55)));
    const nv = max(dot(n, V), 0.001),
      R = n.mul(nv.mul(2)).sub(V),
      fres = pow(float(1).sub(nv), 5),
      H = normalize(look.sun.add(V)),
      nh = max(dot(n, H), 0);
    const hard = clamp(body.add(glass).add(metal.mul(0.8)).add(carbon.mul(0.55)).add(suit.sub(fabric)), 0, 1),
      coat = hard.mul(fres.mul(0.9).add(0.045).add(glass.mul(0.16))),
      lamps = lampsAt(W);
    const col = l
        .mul(lightAt(W, n, sh, hollow, lamps))
        .mul(mix(float(1), float(0.35), metal))
        .toVar(),
      key = look.sunCol.mul(look.sunOn).mul(sh).add(lamps.mul(sh).mul(0.6)).toVar();
    // from the driver's seat a low sun behind would turn every flat face into a lamp, so what is right in front of your eyes catches less of it
    const squint = float(1).sub(look.inside.mul(smoothstep(3, 1.8, dist)).mul(0.93));
    key.mulAssign(squint);
    // flakes under the lacquer give paint its wide warm sheen; the lacquer on top gives a small hard sun
    const flake = fine.z,
      sheen = pow(nh, 14)
        .mul(body)
        .mul(0.34)
        .add(pow(nh, 9).mul(tyre).mul(0.05))
        .add(
          pow(nh, 20)
            .mul(carbon)
            .mul(mix(float(0.22), over.mul(0.4), weaveOn)),
        );
    col.addAssign(
      key
        .mul(sheen)
        .mul(mix(vec3(1, 1, 1), l.mul(2).add(0.2), body))
        .mul(mix(float(1), flake.mul(1.5).add(0.3), closer.mul(body))),
    );
    col.addAssign(key.mul(pow(nh, 420)).mul(hard).mul(7));
    // Matte surfaces have neither a clear coat nor a metal reflection.
    If(hard.greaterThan(0), () => {
      const world = mirrorAt(R, W, 1.2, lamps).toVar();
      col.addAssign(world.mul(coat).mul(hollow.mul(0.6).add(0.4)));
      col.addAssign(world.mul(l).mul(metal).mul(1.15).mul(hollow));
    });
    col.mulAssign(mix(vec3(1, 1, 1), vec3(0.66, 0.62, 0.58), worn.mul(0.5).mul(body)));
    void third;
    void front;

    // ---- things that glow: discs under braking, exhaust tips, tail lamp, headlamps
    const hot = smoothstep(0.3, 0.86, info.w),
      disc = wheel.mul(is(ROLE.LIGHTMETAL)).mul(smoothstep(0.19, 0.14, rr));
    col.addAssign(vec3(3.4, 0.62, 0.07).mul(disc.mul(hot)));
    const pipe = smoothstep(1.84, 2.24, P.z)
      .mul(step(abs(P.x), 0.13))
      .mul(step(0.3, P.y))
      .mul(step(P.y, 0.52))
      .mul(is(ROLE.METAL));
    col.mulAssign(
      mix(
        vec3(1, 1, 1),
        mix(vec3(1.5, 1.0, 0.5), vec3(0.62, 0.7, 1.5), smoothstep(2.02, 2.3, P.z)),
        pipe.mul(0.8),
      ),
    );
    const lampOn = isPart(PART.LIGHT),
      pulse = max(
        smoothstep(0.3, 0.75, info.w),
        max(look.lamp.mul(0.75), look.wet.mul(step(0.5, fract(look.time.mul(2))))),
      );
    col.addAssign(vec3(4.2, 0.22, 0.12).mul(lampOn).mul(pulse));
    col.addAssign(vec3(3.4, 3.1, 2.4).mul(is(ROLE.LAMP)).mul(look.lamp));
    return air(col, W, dist, true);
  })();
  return car;
}
void exp;
