// Everything that belongs to the circuit itself and not to its town: road, paint, kerbs, walls, wire and floodlights. All three venues use it.
import type { Circuit } from '../track/circuit.ts';
import { clamp } from '../core/maths.ts';
import { raceLine } from '../rivals/driver.ts';
import { KERB_WIDTH } from '../track/surface.ts';
import type { Builder, V3 } from './builder.ts';
import { LETTER_ROWS } from './lettering.ts';
import { FLAG, ROLE as R } from './roles.ts';

/** A lamp in the drawn world: where it hangs, its colour in linear light, how strong it is, how far its pool reaches, and how high it stands over the ground it lights. */
export type Lamp = {
  x: number;
  y: number;
  z: number;
  colour: readonly [number, number, number];
  power: number;
  reach: number;
  height: number;
};
export const FLOOD = [1, 0.95, 0.86] as const,
  SODIUM = [1, 0.62, 0.26] as const,
  SHOP = [1, 0.78, 0.5] as const;
export const signUV = (i: number, rows = LETTER_ROWS): [number, number][] => {
  const a = 1 - (i + 1) / rows,
    b = 1 - i / rows;
  return [
    [0, a],
    [1, a],
    [1, b],
    [0, b],
  ];
};

export type Dress = {
  /** Run-off paint: its colour, the pattern's colour, and the pattern on straights and outside corners (0 plain, 1 slashes, 2 bands, 3 chevrons). */
  apron: {
    role: number;
    ink: number;
    straight: number;
    corner: number;
    cornerRole: number;
    cornerInk: number;
  };
  /** Colour band along the top of the wall, and the padded blocks outside corners. */
  band: number;
  pads: readonly [number, number];
  /** Where wire stands above the wall. */ wire: (i: number, side: number) => boolean;
  /** Where boards hang on the wall. */ boards: (i: number, side: number) => boolean;
  /** Which signs, and in what colours. */ signs: readonly (readonly [
    sign: number,
    role: number,
    ink: number,
  ])[];
  /** Metres between floodlight masts, and whether one may stand here. */ masts: number;
  mast: (i: number, side: number) => boolean;
};

export function layTrack(circuit: Circuit, g: Builder, lamps: Lamp[], dress: Dress) {
  const NS = circuit.n,
    HALF = circuit.half,
    WALL = circuit.wall,
    D = circuit.step,
    glow = { flag: FLAG.GLOW },
    line = raceLine(circuit);
  const w = (i: number) => ((i % NS) + NS) % NS,
    P = (i: number, off: number, up = 0): V3 => {
      const j = w(i);
      return [circuit.x[j] - circuit.ty[j] * off, circuit.h[j] + up, -(circuit.y[j] + circuit.tx[j] * off)];
    };
  /** A point part of the way between two samples. */
  const Q = (i: number, t: number, off: number, up = 0): V3 => {
    const a = P(i, off, up),
      b = P(i + 1, off, up);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  // how hard the tyres work here: braking and cornering lay down rubber
  const work = Float64Array.from({ length: NS }, (_, i) => {
    const slow = (line.speed[w(i - 4)] - line.speed[w(i + 4)]) / (8 * D),
      bend = Math.abs(line.k[i]) * line.speed[i] ** 2;
    return clamp(slow * 1.5 + bend / 42 + 0.16);
  });
  const mark = (i: number): [number, number] => [
    clamp(line.off[w(i)] / 16 + 0.5),
    circuit.tunnel[w(i)] ? 0.99 : clamp((work[w(i - 3)] + work[w(i)] + work[w(i + 3)]) / 3) * 0.8,
  ];
  /** Outside of a bend, where a car that gets it wrong ends up: +1 left, -1 right, 0 on a straight. */
  const outside = (i: number) => {
    let k = 0;
    for (let j = -14; j <= 5; j++) {
      const q = circuit.k[w(i + j)];
      if (Math.abs(q) > Math.abs(k)) k = q;
    }
    return Math.abs(k) < 0.0065 ? 0 : k > 0 ? -1 : 1;
  };

  for (let i = 0; i < NS; i++) {
    const s0 = i * D,
      s1 = s0 + D,
      tunnel = !!circuit.tunnel[i],
      out = outside(i),
      a = mark(i),
      b = mark(i + 1);
    g.quad(P(i, -HALF), P(i, HALF), P(i + 1, HALF), P(i + 1, -HALF), R.ROAD, {
      layer: 'road',
      uv: [
        [-HALF, s0],
        [HALF, s0],
        [HALF, s1],
        [-HALF, s1],
      ],
      marks: [a, a, b, b],
    });
    for (const side of [1, -1]) {
      const strip = (o0: number, o1: number, up: number, role: number, o = {}) =>
        g.quad(
          P(i, side * o0, up),
          P(i, side * o1, up),
          P(i + 1, side * o1, up),
          P(i + 1, side * o0, up),
          role,
          o,
        );
      strip(HALF - 0.42, HALF - 0.22, 0.012, R.PAINT);
      const corner = out === side,
        A = dress.apron,
        X = WALL + 0.5 - HALF;
      if (!tunnel)
        strip(HALF, WALL + 0.5, -0.02, corner ? A.cornerRole : A.role, {
          layer: 'apron',
          role2: corner ? A.cornerInk : A.ink,
          seed: (corner ? A.corner : A.straight) / 4 + 0.01,
          uv: [
            [0, s0],
            [X, s0],
            [X, s1],
            [0, s1],
          ],
        });
      else strip(HALF, WALL + 0.5, -0.02, R.QUAY);
      const kerb = side > 0 ? circuit.kerbL : circuit.kerbR,
        e = kerb[i],
        f = kerb[w(i + 1)];
      if (Math.max(e, f) >= 0.1)
        for (let k = 0; k < 2; k++) {
          // metre-long blocks, ramped up from the road and dropping off behind
          const t0 = k / 2,
            t1 = (k + 1) / 2,
            h0 = 0.072 * (e + (f - e) * t0),
            h1 = 0.072 * (e + (f - e) * t1),
            role = (i * 2 + k) % 2 ? R.KERB_A : R.KERB_B,
            o = side * (HALF + KERB_WIDTH),
            m = side * (HALF + 0.4),
            n = side * (HALF - 0.12);
          g.quad(
            Q(i, t0, n, 0.012),
            Q(i, t0, m, h0 * 0.55 + 0.012),
            Q(i, t1, m, h1 * 0.55 + 0.012),
            Q(i, t1, n, 0.012),
            role,
          );
          g.quad(
            Q(i, t0, m, h0 * 0.55 + 0.012),
            Q(i, t0, o, h0 + 0.012),
            Q(i, t1, o, h1 + 0.012),
            Q(i, t1, m, h1 * 0.55 + 0.012),
            role,
          );
          g.quad(
            Q(i, t0, o, h0 + 0.012),
            Q(i, t0, o + side * 0.03, -0.03),
            Q(i, t1, o + side * 0.03, -0.03),
            Q(i, t1, o, h1 + 0.012),
            role,
            { ao: 0.55 },
          );
        }
      if (tunnel) continue;
      // wall: a padded barrier outside corners, concrete with a painted cap elsewhere
      const o = side * WALL,
        q = side * (WALL + 0.45),
        wall = (y0: number, y1: number, role: number, ao: number | number[], at = o) =>
          g.quad(P(i, at, y0), P(i + 1, at, y0), P(i + 1, at, y1), P(i, at, y1), role, { ao });
      if (corner) {
        const pad = dress.pads[Math.floor(i / 2) % 2];
        for (let k = 0; k < 3; k++) {
          wall(0.02 + k * 0.33, 0.31 + k * 0.33, pad, [0.62, 0.62, 1, 1]);
          wall(0.31 + k * 0.33, 0.35 + k * 0.33, R.CARBON, 0.4, side * (WALL + 0.02));
        }
      } else {
        wall(-0.1, 0.12, R.CONCRETE, [0.45, 0.45, 0.7, 0.7]);
        wall(0.12, 0.86, R.CONCRETE, [0.72, 0.72, 1, 1]);
        wall(0.86, 1.02, dress.band, 1);
        if (i % 2 === 0) {
          const c = P(i, o - side * 0.006, 0.05),
            d = Q(i, 0.03, o - side * 0.006, 0.05);
          g.quad(c, d, [d[0], d[1] + 0.8, d[2]], [c[0], c[1] + 0.8, c[2]], R.CARBON, { ao: 0.5 });
        }
      }
      g.quad(
        P(i, o, 1.02),
        P(i + 1, o, 1.02),
        P(i + 1, q, 1.02),
        P(i, q, 1.02),
        corner ? dress.pads[Math.floor(i / 2) % 2] : R.CONCRETE,
      );
      wall(-0.1, 1.02, R.CONCRETE, 0.7, q);
      if (dress.boards(i, side) && !corner) {
        // one piece per wall panel, so a board bends with the wall
        const n = Math.floor(i / 4),
          [id, role, ink] = dress.signs[(n + (side > 0 ? 3 : 0)) % dress.signs.length],
          [[, v0], , [, v1]] = signUV(id),
          face = o - side * 0.05,
          k = i % 4,
          u = (z: number) => (side > 0 ? z / 4 : 1 - z / 4);
        g.quad(P(i, face, 0.1), P(i + 1, face, 0.1), P(i + 1, face, 0.98), P(i, face, 0.98), role, {
          layer: 'sign',
          role2: ink,
          uv: [
            [u(k), v0],
            [u(k + 1), v0],
            [u(k + 1), v1],
            [u(k), v1],
          ],
        });
      }
      if (dress.wire(i, side)) {
        const top = 3.75,
          x = q - side * 0.1;
        g.quad(P(i, x, 1), P(i + 1, x, 1), P(i + 1, x, top), P(i, x, top), R.LIGHTMETAL, {
          layer: 'fence',
          uv: [
            [s0 / 0.62, 0],
            [s1 / 0.62, 0],
            [s1 / 0.62, 2.75 / 0.62],
            [s0 / 0.62, 2.75 / 0.62],
          ],
        });
        if (i % 2 === 0) {
          const p = P(i, q, 0.9),
            t = P(i, q, top + 0.1);
          g.tube([p, t], 0.05, R.METAL, 5);
        }
        for (const y of [1.55, 2.5, 3.7]) {
          const c = P(i, x, y),
            d = P(i + 1, x, y);
          g.quad(c, d, [d[0], d[1] + 0.035, d[2]], [c[0], c[1] + 0.035, c[2]], R.LIGHTMETAL);
        }
      }
    }
    if (tunnel && i % 4 === 0) {
      const p = P(i, 0, 5.2);
      lamps.push({ x: p[0], y: p[1], z: p[2], colour: FLOOD, power: 0.75, reach: 7, height: 5.2 });
    }
  }

  // ---- floodlights: tall masts by the wall, on alternate sides, each with a rack of lamps tipped at the road
  const gap = Math.round(dress.masts / D);
  for (let i = Math.round(gap / 2), n = 0; i < NS - gap / 3; i += gap, n++) {
    let side = n % 2 ? 1 : -1;
    if (circuit.tunnel[w(i)] || circuit.tunnel[w(i + 3)] || circuit.tunnel[w(i - 3)]) continue;
    if (!dress.mast(i, side)) {
      side = -side;
      if (!dress.mast(i, side)) continue;
    }
    const off = side * (WALL + 1.25),
      H = 13,
      foot = P(i, off, -0.3),
      head = P(i, off, H),
      arm = P(i, off - side * 1.5, H + 0.35),
      ry = Math.atan2(circuit.ty[i], circuit.tx[i]);
    g.tube([foot, P(i, off, H * 0.5), head], 0.15, R.METAL, 7);
    g.box(foot[0], foot[1], foot[2], 0.75, 0.9, 0.75, R.CONCRETE);
    g.tube([P(i, off, H - 1.4), arm], 0.06, R.METAL, 5);
    g.tube([head, arm], 0.07, R.METAL, 5);
    g.at(arm[0], arm[1], arm[2], ry);
    for (let k = -1; k <= 1; k++) {
      g.box(k * 1.15, -0.06, 0, 0.98, 0.2, 0.7, R.CARBON);
      g.quad(
        [k * 1.15 - 0.42, -0.07, 0.28],
        [k * 1.15 + 0.42, -0.07, 0.28],
        [k * 1.15 + 0.42, -0.07, -0.28],
        [k * 1.15 - 0.42, -0.07, -0.28],
        R.LAMP,
        glow,
      );
    }
    g.box(0, 0.12, 0, 3.5, 0.08, 0.1, R.METAL);
    g.pop();
    const p = P(i, off - side * 3.5, H);
    lamps.push({ x: p[0], y: p[1], z: p[2], colour: FLOOD, power: 2.5, reach: 20, height: H });
  }
  return { P, outside };
}
