import { Builder, type V3 } from './builder.ts';
import { ROLE } from './roles.ts';

/** Which moving part a vertex belongs to. The graphics card turns and lifts the parts, so a whole car is one draw. */
export const PART = {
  BODY: 0,
  FL: 1,
  FR: 2,
  RL: 3,
  RR: 4,
  WHEEL: 5,
  LIGHT: 6,
  SPONSOR: 7,
  NUMBER: 8,
  DRIVER: 9,
  WING_L: 10,
  WING_R: 11,
  REAR_WING: 12,
  NOSE: 13,
  COVER: 14,
  MIRROR_L: 15,
  MIRROR_R: 16,
  BARGE: 17,
  NUM_NOSE: 18,
  NUM_FIN: 19,
  NUM_WING: 20,
  DECAL: 21,
  HERO: 22,
} as const;
export const HUBS: V3[] = [
  [-0.8, 0.36, -1.9],
  [0.8, 0.36, -1.9],
  [-0.77, 0.365, 1.6],
  [0.77, 0.365, 1.6],
];

/** A square that shows this car's number from the lettering texture. */
function number(
  g: Builder,
  o: V3,
  right: V3,
  up: V3,
  role: number,
  w: number,
  h: number,
  flag: number = PART.NUMBER,
) {
  const P = (x: number, y: number): V3 => [
    o[0] + right[0] * x + up[0] * y,
    o[1] + right[1] * x + up[1] * y,
    o[2] + right[2] * x + up[2] * y,
  ];
  g.quad(P(-w, -h), P(w, -h), P(w, h), P(-w, h), role, {
    role2: role,
    flag,
    seed: 0.3,
    uv: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  });
}

/**
 * Open-wheel car. Forward is -Z, wheels touch y = 0, about 5.4 m long. `design` changes how the paint is split.
 * Livery colours use the first car's palette slots; each instance shifts them to its own team.
 */
export function buildCar(design = 0) {
  const g = new Builder();
  const A = ROLE.CAR0,
    B = A + 1,
    C = A + 2,
    K = ROLE.CARBON;
  let o: { seed: number; flag: number } = { seed: 0.1, flag: PART.BODY };
  const Z = (s: number) => s - 1.9;
  /** `under` cuts the outer flank in towards the floor, in metres. */
  type Sec = [
    s: number,
    halfW: number,
    bottom: number,
    top: number,
    round?: number,
    cx?: number,
    under?: number,
  ];
  const N = 20;
  const ring = ([s, w, b, t, e = 3, cx = 0, under = 0]: Sec): V3[] =>
    Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2,
        c = Math.cos(a),
        d = Math.sin(a);
      const deep =
        under && c * cx > 0 && d < 0.25 ? Math.min(1, (0.25 - d) / 0.8) ** 1.1 * under * Math.sign(cx) : 0;
      return [
        cx + Math.sign(c) * Math.abs(c) ** (2 / e) * w - deep,
        (t + b) / 2 + (Math.sign(d) * Math.abs(d) ** (2 / e) * (t - b)) / 2,
        Z(s),
      ];
    });
  const body = (
    secs: Sec[],
    paint: (s: number, up: number, side: number) => number,
    caps?: [number | null, number | null],
  ) => {
    // resample for smooth curves
    const fine: Sec[] = [];
    for (let i = 0; i < secs.length - 1; i++)
      for (let j = 0; j < 3; j++) {
        const t = j / 3,
          q = t * t * (3 - 2 * t) * 0.4 + t * 0.6;
        fine.push(
          [0, 1, 2, 3, 4, 5, 6].map((k) => {
            const d = k === 4 ? 3 : 0;
            const u = (secs[i][k] as number) ?? d,
              v = (secs[i + 1][k] as number) ?? d;
            return u + (v - u) * (k === 0 ? t : q);
          }) as unknown as Sec,
        );
      }
    fine.push(secs[secs.length - 1]);
    g.loft(
      fine.map(ring),
      (i, j) => {
        const a = ((j + 0.5) / N) * Math.PI * 2;
        return paint(fine[i][0], Math.sin(a), Math.cos(a));
      },
      o,
      true,
      caps,
    );
  };

  // nose cone and monocoque are separate shells so the nose can be torn off
  o = { seed: 0.1, flag: PART.NOSE };
  body(
    [
      [-1.12, 0.09, 0.2, 0.27, 2.6],
      [-0.95, 0.13, 0.17, 0.33, 2.8],
      [-0.72, 0.146, 0.17, 0.37, 2.88],
    ],
    () => B,
    [B, null],
  );
  o = { seed: 0.1, flag: PART.BODY };
  body(
    [
      [-0.72, 0.146, 0.17, 0.37, 2.88],
      [-0.4, 0.17, 0.17, 0.43, 3],
      [0.2, 0.215, 0.15, 0.53, 3.2],
      [0.8, 0.27, 0.1, 0.61, 3.4],
      [1.3, 0.33, 0.07, 0.655, 3.6],
      [2.2, 0.36, 0.06, 0.66, 3.4],
    ],
    (s, up) =>
      up > 0.93 && s > 1.2
        ? C
        : up > 0.93 && design !== 2
          ? B
          : up < -0.5
            ? K
            : design === 1 && s > 0.5
              ? B
              : A,
    [B, A],
  );
  // cockpit opening with a padded rim, dipped tub and headrest
  const lip: V3[] = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    return [Math.cos(a) * 0.235, 0.672, Z(1.78) + Math.sin(a) * 0.47];
  });
  lip.forEach((p, i) => g.tri([0, 0.64, Z(1.78)], lip[(i + 1) % 14], p, K, o));
  g.tube([...lip, lip[0]], 0.024, C, 6, o);
  body(
    [
      [2.02, 0.2, 0.62, 0.8, 4],
      [2.3, 0.2, 0.6, 0.86, 4],
    ],
    () => C,
    [C, C],
  );
  // helmet with team stripes, a wraparound visor and dark brow; shoulders, arms and gloves on the wheel
  o = { seed: 0.7, flag: PART.DRIVER };
  g.at(0, 0.8, Z(1.86));
  g.lathe(
    Array.from({ length: 9 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 8) * Math.PI;
      return [Math.max(0.001, Math.cos(a) * 0.142), Math.sin(a) * 0.155] as [number, number];
    }),
    (i, seg) =>
      seg === 4 || seg === 12 ? C : i >= 4 && (seg === 3 || seg === 5 || seg === 11 || seg === 13) ? A : B,
    16,
    o,
  );
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 - 1.08 + i * 0.27,
      b = a + 0.27,
      r = 0.148;
    g.quad(
      [Math.cos(a) * r, -0.02, Math.sin(a) * r],
      [Math.cos(b) * r, -0.02, Math.sin(b) * r],
      [Math.cos(b) * r * 0.97, 0.052, Math.sin(b) * r * 0.97],
      [Math.cos(a) * r * 0.97, 0.052, Math.sin(a) * r * 0.97],
      ROLE.GLASS,
      o,
    );
    g.quad(
      [Math.cos(a) * r * 0.97, 0.052, Math.sin(a) * r * 0.97],
      [Math.cos(b) * r * 0.97, 0.052, Math.sin(b) * r * 0.97],
      [Math.cos(b) * r * 0.9, 0.072, Math.sin(b) * r * 0.9],
      [Math.cos(a) * r * 0.9, 0.072, Math.sin(a) * r * 0.9],
      K,
      o,
    );
  }
  g.box(0, 0.15, 0.0, 0.05, 0.018, 0.075, K, o); // helmet crown vent
  g.box(0.144, 0.0, -0.02, 0.008, 0.032, 0.024, ROLE.ACC1, o); // tear-off tab
  g.pop();
  for (const x of [1, -1]) {
    g.blob(x * 0.165, 0.725, Z(1.78), 0.095, 0.07, 0.135, A, 8, 4, o);
    g.tube(
      [
        [x * 0.17, 0.73, Z(1.73)],
        [x * 0.205, 0.675, Z(1.58)],
        [x * 0.115, 0.638, Z(1.46)],
      ],
      0.04,
      A,
      6,
      o,
    );
    g.box(x * 0.2, 0.69, Z(1.63), 0.075, 0.018, 0.12, C, o);
    g.blob(x * 0.105, 0.628, Z(1.44), 0.052, 0.042, 0.055, K, 7, 4, o);
  }
  g.box(0, 0.705, Z(2.02), 0.18, 0.075, 0.06, K, o); // HANS collar behind the neck
  // steering wheel
  o = { seed: 0.6, flag: PART.WHEEL };
  g.box(0, 0.612, Z(1.42), 0.2, 0.075, 0.03, K, o);
  g.box(0, 0.628, Z(1.438), 0.1, 0.05, 0.008, ROLE.CARBON, o);
  for (const x of [1, -1]) {
    g.box(x * 0.118, 0.585, Z(1.42), 0.036, 0.115, 0.042, ROLE.TYRE, o);
    g.box(x * 0.07, 0.62, Z(1.438), 0.016, 0.016, 0.01, x > 0 ? ROLE.ACC1 : ROLE.ACC2, o);
    g.box(x * 0.07, 0.65, Z(1.438), 0.016, 0.016, 0.01, x > 0 ? ROLE.ACC3 : ROLE.ACC1, o);
    g.blob(x * 0.124, 0.594, Z(1.43), 0.044, 0.062, 0.055, B, 8, 4, o);
  }
  o = { seed: 0.1, flag: PART.BODY };
  // halo
  const halo: V3[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI;
    halo.push([
      Math.cos(a) * 0.31,
      0.9 - 0.07 * Math.max(0, 1 - Math.sin(a) * 1.4),
      Z(1.98) - Math.sin(a) * 0.72,
    ]);
  }
  g.tube([[0.27, 0.72, Z(2.25)], ...halo, [-0.27, 0.72, Z(2.25)]], 0.034, K, 8, o);
  for (let k = 3; k < 13; k++) {
    const a = halo[k],
      b = halo[k + 1],
      out = (p: V3): V3 => [p[0] * 1.13, p[1] + 0.022, p[2] - 0.05];
    g.quad(a, b, out(b), out(a), K, o);
    g.quad(
      [a[0], a[1] + 0.034, a[2]],
      [b[0], b[1] + 0.034, b[2]],
      out(b),
      out(a),
      k > 5 && k < 10 ? B : K,
      o,
    );
  }
  g.tube(
    [
      [0, 0.9, Z(1.27)],
      [0, 0.78, Z(1.18)],
      [0, 0.6, Z(1.1)],
    ],
    0.02,
    K,
    6,
    o,
  );
  g.box(0, 0.882, Z(1.28), 0.06, 0.028, 0.16, K, o);
  // airbox and engine cover (detachable)
  o = { seed: 0.1, flag: PART.COVER };
  body(
    [
      [2.18, 0.135, 0.66, 0.985, 2.6],
      [2.35, 0.165, 0.5, 1.0, 2.6],
      [2.75, 0.19, 0.3, 0.93, 2.5],
      [3.2, 0.175, 0.2, 0.78, 2.4],
      [3.7, 0.12, 0.18, 0.58, 2.3],
      [4.12, 0.075, 0.22, 0.42, 2.2],
    ],
    (s, up) => (s > 3.4 ? B : design === 1 ? (up > 0.2 ? A : B) : up > 0.9 ? B : A),
    [K, K],
  );
  // Airbox mouth lip, roll-hoop T-cam, antenna and cooling louvres on the engine cover.
  g.box(0, 0.925, Z(2.145), 0.195, 0.04, 0.075, C, o);
  g.box(0, 0.7, Z(2.145), 0.185, 0.04, 0.075, C, o);
  for (const x of [-0.097, 0.097]) g.box(x, 0.74, Z(2.145), 0.026, 0.185, 0.075, C, o);
  g.box(0, 0.74, Z(2.17), 0.17, 0.17, 0.025, K, o);
  g.box(0, 0.96, Z(2.48), 0.03, 0.1, 0.055, K, o);
  g.box(0, 1.055, Z(2.48), 0.185, 0.055, 0.092, K, o);
  g.box(0, 1.11, Z(2.48), 0.12, 0.012, 0.065, C, o);
  for (const x of [-0.06, 0.06]) g.box(x, 1.068, Z(2.435), 0.04, 0.032, 0.014, ROLE.GLASS, o);
  g.tube(
    [
      [0, 0.93, Z(2.95)],
      [0, 1.14, Z(3.04)],
    ],
    0.01,
    K,
    5,
    o,
  );
  for (let k = 0; k < 5; k++) {
    const s = 3.3 + k * 0.08,
      yy = 0.78 - (s - 3.2) * 0.44 + 0.004,
      ww = s > 3.5 ? 0.13 : 0.2;
    g.box(0, yy, Z(s), ww, 0.018, 0.036, K, o);
  }
  // shark fin with number on both sides
  const f = (x: number): V3[] => [
    [x, 0.82, Z(2.75)],
    [x, 0.4, Z(3.95)],
    [x, 0.76, Z(3.95)],
    [x, 0.93, Z(2.95)],
  ];
  g.quad(...(f(0.012) as [V3, V3, V3, V3]), B, o);
  g.quad(...(f(-0.012) as [V3, V3, V3, V3]), B, o);
  number(g, [0.03, 0.7, Z(3.5)], [0, 0, -1], [0, 1, 0], A, 0.27, 0.115, PART.NUM_FIN);
  number(g, [-0.03, 0.7, Z(3.5)], [0, 0, 1], [0, 1, 0], A, 0.27, 0.115, PART.NUM_FIN);
  o = { seed: 0.1, flag: PART.BODY };
  // engine block, intake stacks, gearbox and exhausts sit under the cover and show when it is ripped off
  g.box(0, 0.35, Z(2.65), 0.26, 0.27, 0.52, ROLE.METAL, o);
  for (const x of [-0.07, 0.07]) {
    g.box(x, 0.62, Z(2.48), 0.09, 0.09, 0.2, ROLE.ACC1, o);
    g.tube(
      [
        [x * 1.45, 0.53, Z(2.9)],
        [x * 1.5, 0.48, Z(3.3)],
        [x * 1.4, 0.4, Z(3.75)],
      ],
      0.03,
      ROLE.LIGHTMETAL,
      6,
      o,
    );
  }
  g.box(0, 0.3, Z(3.0), 0.18, 0.18, 0.3, ROLE.METAL, o);
  // twin exhaust tailpipes emerging under the rear wing
  for (const x of [-0.058, 0.058]) {
    g.tube(
      [
        [x, 0.4, Z(3.72)],
        [x, 0.46, Z(3.98)],
        [x, 0.465, Z(4.25)],
      ],
      0.038,
      ROLE.METAL,
      8,
      o,
    );
    g.tube(
      [
        [x, 0.465, Z(4.21)],
        [x, 0.465, Z(4.262)],
      ],
      0.027,
      K,
      8,
      o,
    );
  }
  // sidepods
  for (const x of [1, -1]) {
    const pod: Sec[] = [
      [1.36, 0.2, 0.3, 0.605, 4.6, x * 0.52, 0],
      [1.52, 0.262, 0.13, 0.62, 4.2, x * 0.53, 0.14],
      [1.95, 0.278, 0.09, 0.6, 3.7, x * 0.528, 0.2],
      [2.45, 0.268, 0.085, 0.5, 3.2, x * 0.495, 0.19],
      [2.95, 0.222, 0.085, 0.37, 3, x * 0.42, 0.12],
      [3.42, 0.145, 0.085, 0.245, 2.8, x * 0.3, 0.05],
      [3.76, 0.075, 0.09, 0.17, 2.6, x * 0.19, 0],
    ];
    body(
      pod,
      (s, up, side) =>
        up < -0.62
          ? K
          : design === 0
            ? up < -0.1 && side * x > 0
              ? B
              : s >= 2.6
                ? C
                : A
            : design === 1
              ? up > 0.35
                ? A
                : C
              : s > 2.4
                ? B
                : A,
      [K, K],
    );
    // sculpted radiator inlet: team-colour lip over a dark mouth with a splitter vane
    const ix = x * 0.52,
      iz = Z(1.385);
    g.box(ix, 0.575, iz - 0.03, 0.4, 0.03, 0.09, B, o);
    g.box(ix, 0.31, iz, 0.36, 0.022, 0.07, K, o);
    for (const q of [-0.185, 0.185]) g.box(ix + q, 0.33, iz, 0.026, 0.25, 0.07, B, o);
    g.box(ix, 0.33, Z(1.352), 0.35, 0.25, 0.012, ROLE.TYRE, o);
    for (const y of [0.4, 0.485]) g.box(ix, y, Z(1.345), 0.35, 0.012, 0.045, K, o);
    g.box(ix, 0.33, Z(1.345), 0.012, 0.25, 0.045, K, o);
    // cooling louvres raked across the rear deck
    for (let k = 0; k < 7; k++) {
      const s = 2.2 + k * 0.07,
        t = (s - 1.95) / 0.5,
        yy = 0.6 - 0.1 * t * (t < 1 ? 1 : 1.12) - 0.008,
        xx = x * (0.528 - 0.033 * t);
      g.box(xx, yy, Z(s), 0.2 - k * 0.01, 0.018, 0.03, K, o);
    }
    // sponsor wordmark along the upper flank, riding just off the skin (it reads the right way on both sides)
    const lerpSec = (s: number) => {
      const i = s < 1.95 ? 1 : 2,
        a = pod[i],
        b = pod[i + 1],
        t = (s - a[0]) / (b[0] - a[0]),
        q = t * t * (3 - 2 * t) * 0.4 + t * 0.6;
      return [1, 2, 3, 4, 5].map((k) => (a[k] as number) + ((b[k] as number) - (a[k] as number)) * q);
    };
    const skin = (s: number, y: number) => {
      const [w, b, t, e, cx] = lerpSec(s),
        v = Math.min(0.98, Math.abs((y - (t + b) / 2) / ((t - b) / 2)));
      return cx + x * (w * (1 - v ** e) ** (1 / e) + 0.007);
    };
    const sA = 1.62,
      sC = 2.3,
      yb = 0.375,
      yt = 0.5,
      us = (s: number) => (x > 0 ? 1 - (s - sA) / (sC - sA) : (s - sA) / (sC - sA));
    for (let k = 0; k < 4; k++) {
      const sF = sA + ((sC - sA) * k) / 4,
        sR = sF + (sC - sA) / 4;
      g.quad(
        [skin(sR, yb), yb, Z(sR)],
        [skin(sF, yb), yb, Z(sF)],
        [skin(sF, yt), yt, Z(sF)],
        [skin(sR, yt), yt, Z(sR)],
        A,
        {
          role2: C,
          flag: PART.DECAL,
          seed: 0.1,
          uv: [
            [us(sR), 0],
            [us(sF), 0],
            [us(sF), 1],
            [us(sR), 1],
          ],
        },
      );
    }
    // rounded mirror housings with a flat glass face and twin stalks; bargeboards below
    const mopt = { seed: 0.1, flag: x < 0 ? PART.MIRROR_L : PART.MIRROR_R };
    g.blob(x * 0.5, 0.686, Z(1.32), 0.096, 0.05, 0.062, B, 10, 4, mopt);
    g.box(x * 0.5, 0.657, Z(1.374), 0.158, 0.058, 0.02, K, mopt);
    g.quad(
      [x * 0.5 - 0.074, 0.662, Z(1.3855)],
      [x * 0.5 + 0.074, 0.662, Z(1.3855)],
      [x * 0.5 + 0.074, 0.71, Z(1.3855)],
      [x * 0.5 - 0.074, 0.71, Z(1.3855)],
      ROLE.GLASS,
      mopt,
    );
    g.box(x * 0.5, 0.646, Z(1.32), 0.14, 0.012, 0.05, C, mopt);
    g.tube(
      [
        [x * 0.33, 0.62, Z(1.36)],
        [x * 0.45, 0.672, Z(1.33)],
      ],
      0.011,
      K,
      4,
      mopt,
    );
    g.tube(
      [
        [x * 0.34, 0.655, Z(1.38)],
        [x * 0.46, 0.684, Z(1.34)],
      ],
      0.008,
      K,
      4,
      mopt,
    );
    const bopt = { seed: 0.1, flag: PART.BARGE };
    g.box(x * 0.64, 0.07, Z(1.0), 0.02, 0.3, 0.55, K, bopt);
    g.box(x * 0.66, 0.05, Z(1.12), 0.015, 0.2, 0.34, K, bopt);
  }
  // floor and diffuser
  const plate = (pts: V3[], th: number, role: number) => {
    const d = pts.map(([a, b, c]) => [a, b - th, c] as V3),
      n = pts.length;
    for (let i = 1; i < n - 1; i++) {
      g.tri(pts[0], pts[i + 1], pts[i], role, o);
    }
    for (let i = 0; i < n; i++) g.quad(d[i], d[(i + 1) % n], pts[(i + 1) % n], pts[i], role, o);
  };
  plate(
    [
      [-0.45, 0.085, Z(0.75)],
      [0.45, 0.085, Z(0.75)],
      [0.8, 0.085, Z(1.4)],
      [0.8, 0.085, Z(2.9)],
      [0.52, 0.085, Z(3.55)],
      [-0.52, 0.085, Z(3.55)],
      [-0.8, 0.085, Z(2.9)],
      [-0.8, 0.085, Z(1.4)],
    ],
    0.045,
    K,
  );
  g.quad([-0.52, 0.07, Z(3.5)], [0.52, 0.07, Z(3.5)], [0.52, 0.29, Z(4.2)], [-0.52, 0.29, Z(4.2)], K, o);
  g.quad([-0.52, 0.29, Z(4.2)], [0.52, 0.29, Z(4.2)], [0.4, 0.36, Z(3.95)], [-0.4, 0.36, Z(3.95)], K, o);
  for (const x of [-0.52, -0.3, -0.13, 0.13, 0.3, 0.52])
    g.quad([x, 0.1, Z(3.62)], [x, 0.215, Z(4.2)], [x, 0.29, Z(4.2)], [x, 0.1, Z(3.6)], K, o);
  // under-floor tunnel mouths, and a small wing running along each edge of the floor
  for (const x of [1, -1]) {
    for (let k = 0; k < 4; k++)
      g.quad(
        [x * (0.4 + k * 0.1), 0.06, Z(1.02 + k * 0.08)],
        [x * (0.47 + k * 0.1), 0.06, Z(1.52 + k * 0.05)],
        [x * (0.47 + k * 0.1), 0.13, Z(1.52 + k * 0.05)],
        [x * (0.41 + k * 0.1), 0.24 - k * 0.025, Z(1.02 + k * 0.08)],
        K,
        o,
      );
    for (let k = 0; k < 6; k++) {
      const a = 2.0 + k * 0.16,
        b = a + 0.15,
        y = (s: number) => 0.115 + 0.035 * Math.sin((s - 2) * 3.2);
      g.quad(
        [x * 0.79, y(a), Z(a)],
        [x * 0.79, y(b), Z(b)],
        [x * 0.875, y(b) + 0.022, Z(b)],
        [x * 0.875, y(a) + 0.022, Z(a)],
        K,
        o,
      );
    }
  }
  // floor-edge fences and stays
  for (const x of [1, -1]) {
    for (let k = 0; k < 3; k++) {
      const z = Z(1.5 + k * 0.22);
      g.quad(
        [x * 0.805, 0.075, z],
        [x * 0.805, 0.075, z + 0.26],
        [x * 0.805, 0.17, z + 0.26],
        [x * 0.805, 0.19, z],
        K,
        o,
      );
    }
    g.tube(
      [
        [x * 0.77, 0.09, Z(1.72)],
        [x * 0.58, 0.18, Z(1.82)],
      ],
      0.012,
      K,
      4,
      o,
    );
  }
  // rain light on a longer crash structure
  g.box(0, 0.3, Z(4.26), 0.1, 0.14, 0.05, ROLE.RAIN, { flag: PART.LIGHT, seed: 0.5 });
  g.box(0, 0.22, Z(4.14), 0.18, 0.18, 0.28, K, o);
  // headlights either side of the nose; they come up with the street lamps at night
  for (const x of [1, -1])
    g.box(x * 0.055, 0.235, Z(-1.14), 0.04, 0.05, 0.024, ROLE.LAMP, { seed: 0.2, flag: PART.NOSE });
  // wings: each half of the front wing is a separate piece that can be torn off
  // flat plate in the YZ plane at x, from side-view [s, y] points
  const wingPlate = (flag: number, x: number, pts: [number, number][], role: number) => {
    const P = pts.map(([s, y]) => [x, y, Z(s)] as V3),
      opt = { seed: 0.1, flag };
    for (let i = 1; i < P.length - 1; i++) g.tri(P[0], P[i], P[i + 1], role, opt);
  };
  /** An aerofoil skinned through stations across the span: x, leading edge s and y, chord and pitch in radians. */
  type Station = [x: number, s: number, y: number, chord: number, pitch: number];
  const foil = (
    flag: number,
    at: Station[],
    role: (k: number, top: boolean) => number,
    thick = 0.1,
    tip = true,
  ) => {
    const shape: [number, number][] = [
      [1, 0],
      [0.7, 0.42],
      [0.35, 0.78],
      [0.12, 0.7],
      [0, 0.18],
      [0.03, -0.12],
      [0.3, -0.04],
      [0.7, 0.06],
    ];
    const rings = at.map(([x, s, y, c, a]) =>
      shape.map(([u, v]) => {
        const q = u * c,
          h = v * c * thick - Math.sin(Math.PI * u) * c * 0.06,
          cs = Math.cos(a),
          sn = Math.sin(a);
        return [x, y + q * sn + h * cs, Z(s + q * cs - h * sn)] as V3;
      }),
    );
    g.loft(rings, (i, j) => role(i, j < 4), { seed: 0.1, flag }, true, tip ? [K, K] : undefined);
  };
  for (const [sx, flag] of [
    [-1, PART.WING_L],
    [1, PART.WING_R],
  ] as const) {
    const spans = [0, 0.12, 0.3, 0.5, 0.7, 0.86, 0.955],
      from = (n: number) => spans.slice(n);
    /** Every element sweeps back and droops towards the tip, and the gaps between them stay even. */
    const element = (
      list: number[],
      back: number,
      up: number,
      chord: number,
      pitch: number,
      role: (k: number, top: boolean) => number,
    ) =>
      foil(
        flag,
        list.map((x) => {
          const t = x / 0.955;
          return [
            sx * x,
            -1.27 + back + 0.25 * t ** 1.5,
            0.082 + up * (1 - 0.18 * t * t) + 0.05 * Math.cos(t * Math.PI * 0.5) ** 2 - 0.012 * t,
            chord * (1 - 0.2 * t * t),
            pitch * (1 - 0.25 * t),
          ] as Station;
        }),
        role,
      );
    element(spans, 0, 0, 0.27, 0.05, () => K);
    element(spans, 0.18, 0.055, 0.21, 0.22, (_k, top) => (top ? A : K));
    element(from(1), 0.325, 0.118, 0.19, 0.36, (k, top) => (top ? (k > 3 ? C : B) : K));
    element(from(1), 0.455, 0.192, 0.17, 0.47, (k, top) => (top ? (k > 2 ? A : B) : K));
    // endplate: rolls outwards and rises towards the wheel, with a footplate and a turning vane
    const E = 9,
      plate2 = (inset: number) =>
        Array.from({ length: E }, (_, i) => {
          const t = i / (E - 1),
            s = -1.06 + t * 0.62,
            top = 0.12 + 0.3 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) - 0.06 * t * t;
          return [0, 0.34, 0.68, 1].map((v) => {
            const y = 0.045 + (top - 0.045) * v;
            return [
              sx * (0.957 + 0.05 * t * (1 - v) + 0.035 * t * t + 0.02 * v * v - inset),
              y,
              Z(s + 0.05 * (1 - v)),
            ] as V3;
          });
        });
    const outer = plate2(0),
      inner = plate2(0.014),
      opt = { seed: 0.1, flag };
    for (let i = 0; i < E - 1; i++)
      for (let j = 0; j < 3; j++) {
        g.quad(
          outer[i][j],
          outer[i + 1][j],
          outer[i + 1][j + 1],
          outer[i][j + 1],
          i > 4 && j === 1 ? C : B,
          opt,
        );
        g.quad(inner[i][j], inner[i][j + 1], inner[i + 1][j + 1], inner[i + 1][j], K, opt);
        if (j === 2) g.quad(outer[i][3], outer[i + 1][3], inner[i + 1][3], inner[i][3], K, opt);
      }
    g.quad(outer[E - 1][0], inner[E - 1][0], inner[E - 1][3], outer[E - 1][3], K, opt);
    g.quad(outer[0][0], outer[0][3], inner[0][3], inner[0][0], K, opt);
    for (let i = 1; i < E - 1; i++) {
      const a = outer[i][0],
        b = outer[i + 1][0],
        w = (k: number) => sx * 0.075 * Math.sin((k / (E - 1)) * Math.PI * 0.75);
      g.quad(a, b, [b[0] + w(i + 1), 0.05, b[2]], [a[0] + w(i), 0.05, a[2]], K, opt);
    }
    foil(
      flag,
      [
        [sx * 0.985, -0.88, 0.3, 0.2, 0.3],
        [sx * 1.03, -0.84, 0.31, 0.16, 0.34],
        [sx * 1.06, -0.8, 0.325, 0.1, 0.36],
      ],
      () => K,
    );
    for (const x of [0.3, 0.6])
      g.tube(
        [
          [sx * x, 0.16 + 0.05 * (1 - x), Z(-0.96 + x * 0.12)],
          [sx * x, 0.27 + 0.03 * (1 - x), Z(-0.78 + x * 0.12)],
        ],
        0.009,
        ROLE.LIGHTMETAL,
        5,
        opt,
      ); // slot-gap brackets
    g.box(sx * 0.2, 0.235, Z(-0.72), 0.026, 0.05, 0.12, K, opt); // flap adjuster
  }
  // nose pillars holding the front wing
  for (const x of [-0.085, 0.085])
    g.tube(
      [
        [x, 0.24, Z(-0.78)],
        [x, 0.2, Z(-0.95)],
        [x, 0.155, Z(-1.08)],
        [x, 0.125, Z(-1.13)],
      ],
      0.018,
      K,
      5,
      { seed: 0.1, flag: PART.NOSE },
    );
  // rear wing (detachable)
  const rw = { seed: 0.1, flag: PART.REAR_WING };
  {
    const X = [-0.5, -0.46, -0.36, -0.18, 0, 0.18, 0.36, 0.46, 0.5],
      dip = (x: number) => 0.055 * Math.max(0, (Math.abs(x) - 0.28) / 0.22) ** 2;
    const F = PART.REAR_WING;
    foil(
      F,
      X.map((x) => [x, 3.92, 0.845 - dip(x) + 0.018 * (1 - (x / 0.5) ** 2), 0.3, 0.12]),
      (_k, top) => (top ? K : K),
      0.12,
    );
    foil(
      F,
      X.map((x) => [x, 4.185, 0.905 - dip(x) * 0.7, 0.2, 0.56]),
      (_k, top) => (top ? A : K),
      0.11,
    );
    foil(
      F,
      [-0.4, -0.2, 0, 0.2, 0.4].map((x) => [x, 4.0, 0.505, 0.22, 0.26]),
      () => K,
      0.1,
    );
    foil(
      F,
      [-0.36, -0.18, 0, 0.18, 0.36].map((x) => [x, 4.17, 0.565, 0.13, 0.5]),
      () => K,
      0.1,
    );
  }
  g.quad(
    [-0.48, 1.01, Z(4.36)],
    [0.48, 1.01, Z(4.36)],
    [0.48, 1.05, Z(4.378)],
    [-0.48, 1.05, Z(4.378)],
    K,
    rw,
  );
  g.quad([-0.47, 0.89, Z(4.37)], [0.47, 0.89, Z(4.37)], [0.47, 1.01, Z(4.37)], [-0.47, 1.01, Z(4.37)], A, {
    flag: PART.SPONSOR,
    uv: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    role2: B,
    seed: 0.1,
  });
  // DRS actuator pod and linkage on the upper flap
  g.box(0, 0.99, Z(4.25), 0.14, 0.055, 0.17, K, rw);
  g.box(0, 1.045, Z(4.25), 0.1, 0.012, 0.1, C, rw);
  g.tube(
    [
      [0, 1.0, Z(4.33)],
      [0, 0.985, Z(4.362)],
    ],
    0.013,
    ROLE.LIGHTMETAL,
    5,
    rw,
  );
  for (const x of [1, -1]) {
    const epR: [number, number][] = [
      [3.93, 0.44],
      [4.35, 0.47],
      [4.43, 0.64],
      [4.41, 1.02],
      [4.32, 1.07],
      [3.99, 1.045],
      [3.87, 0.87],
      [3.84, 0.63],
    ];
    wingPlate(PART.REAR_WING, x * 0.515, epR, B);
    wingPlate(PART.REAR_WING, x * 0.485, epR, B);
    const oP = epR.map(([s, y]) => [x * 0.515, y, Z(s)] as V3),
      iP = epR.map(([s, y]) => [x * 0.485, y, Z(s)] as V3);
    for (let i = 0; i < epR.length; i++) {
      const j = (i + 1) % epR.length;
      g.quad(iP[i], oP[i], oP[j], iP[j], K, rw);
    }
    wingPlate(
      PART.REAR_WING,
      x * 0.518,
      [
        [4.07, 0.5],
        [4.36, 0.52],
        [4.4, 0.6],
        [4.1, 0.59],
      ],
      C,
    );
    for (let k = 0; k < 3; k++) {
      const y = 0.94 + k * 0.024;
      g.quad(
        [x * 0.521, y, Z(4.09)],
        [x * 0.521, y, Z(4.32)],
        [x * 0.521, y + 0.009, Z(4.32)],
        [x * 0.521, y + 0.009, Z(4.09)],
        K,
        rw,
      );
    }
    number(g, [x * 0.523, 0.83, Z(4.16)], [0, 0, -x], [0, 1, 0], A, 0.14, 0.09, PART.NUM_WING);
    g.quad(
      [x * 0.482, 0.5, Z(4.14)],
      [x * 0.482, 0.5, Z(4.3)],
      [x * 0.482, 0.66, Z(4.3)],
      [x * 0.482, 0.66, Z(4.14)],
      C,
      rw,
    );
    g.quad(
      [x * 0.5, 0.43, Z(3.94)],
      [x * 0.5, 0.43, Z(4.34)],
      [x * 0.41, 0.43, Z(4.34)],
      [x * 0.41, 0.43, Z(3.94)],
      K,
      rw,
    );
    g.tube(
      [
        [x * 0.09, 0.4, Z(3.95)],
        [x * 0.1, 0.8, Z(3.98)],
      ],
      0.018,
      K,
      6,
      o,
    );
  }
  // number on the nose
  number(g, [0, 0.48, Z(-0.2)], [1, 0, 0], [0, 0.166, -1], design === 2 ? B : A, 0.145, 0.16, PART.NUM_NOSE);
  // wheels and suspension
  const wheel = (part: number, x: number, s: number, w: number, r: number) => {
    const o = { seed: 0.85, flag: part };
    g.at(x, r, Z(s));
    const T = 32,
      q = w / 2,
      P: [number, number][] = [
        [-q * 0.86, r * 0.62],
        [-q, r * 0.72],
        [-q, r * 0.88],
        [-q + 0.016, r * 0.955],
        [-q + 0.05, r * 0.99],
        [0, r],
        [q - 0.05, r * 0.99],
        [q - 0.016, r * 0.955],
        [q, r * 0.88],
        [q, r * 0.72],
        [q * 0.86, r * 0.62],
      ];
    const slope = (i: number): [number, number] => {
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(P.length - 1, i + 1)],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    }; // outward, along and away from the axle
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i],
        b = P[i + 1],
        [ax, ar] = slope(i),
        [bx, br] = slope(i + 1);
      for (let k = 0; k < T; k++) {
        const t0 = (k / T) * Math.PI * 2,
          t1 = ((k + 1) / T) * Math.PI * 2,
          c0 = Math.cos(t0),
          s0 = Math.sin(t0),
          c1 = Math.cos(t1),
          s1 = Math.sin(t1);
        g.quad(
          [a[0], c0 * a[1], s0 * a[1]],
          [a[0], c1 * a[1], s1 * a[1]],
          [b[0], c1 * b[1], s1 * b[1]],
          [b[0], c0 * b[1], s0 * b[1]],
          ROLE.TYRE,
          o,
          [
            [ax, c0 * ar, s0 * ar],
            [ax, c1 * ar, s1 * ar],
            [bx, c1 * br, s1 * br],
            [bx, c0 * br, s0 * br],
          ],
        );
      }
    }
    // side faces: rim, a turbine cover with raked blades, the brake disc glowing behind it, caliper and centre lock
    for (const side of [1, -1]) {
      const p = (t: number, rr: number, xx: number): V3 => [
          side * (w / 2 + xx),
          Math.cos(t) * rr,
          Math.sin(t) * rr,
        ],
        face: V3 = [side, 0, 0],
        tau = Math.PI * 2;
      const hoop = (r0: number, x0: number, r1: number, x1: number, role: number) => {
        const l = Math.hypot(r1 - r0, x1 - x0) || 1,
          nx = (side * Math.abs(r1 - r0)) / l,
          nr = ((x1 - x0) * Math.sign(r1 - r0)) / -l;
        for (let k = 0; k < T; k++) {
          const t0 = (k / T) * tau,
            t1 = ((k + 1) / T) * tau,
            n0: V3 = [nx, Math.cos(t0) * nr, Math.sin(t0) * nr],
            n1: V3 = [nx, Math.cos(t1) * nr, Math.sin(t1) * nr];
          g.quad(p(t0, r0, x0), p(t1, r0, x0), p(t1, r1, x1), p(t0, r1, x1), role, o, [n0, n1, n1, n0]);
        }
      };
      hoop(r * 0.625, -0.02, r * 0.575, -0.008, ROLE.METAL);
      hoop(r * 0.575, -0.008, r * 0.5, -0.02, B);
      hoop(r * 0.5, -0.02, r * 0.485, -0.05, K);
      hoop(r * 0.44, -0.082, r * 0.19, -0.082, ROLE.LIGHTMETAL);
      hoop(r * 0.5, -0.1, 0.001, -0.1, K);
      hoop(r * 0.2, -0.022, r * 0.11, -0.006, K);
      hoop(r * 0.11, -0.006, 0.001, -0.004, side > 0 === x > 0 ? ROLE.ACC1 : ROLE.METAL);
      const n = 12;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * tau,
          turn = 0.3,
          wide = 0.36;
        g.quad(
          p(a, r * 0.19, -0.022),
          p(a + wide * 0.86, r * 0.19, -0.03),
          p(a + turn + wide, r * 0.495, -0.034),
          p(a + turn, r * 0.495, -0.019),
          k % 3 === 0 ? C : K,
          o,
          [face, face, face, face],
        );
      }
      for (let k = 0; k < 6; k++) {
        const t0 = (k / 6) * tau,
          t1 = ((k + 1) / 6) * tau;
        g.quad(
          p(t0, r * 0.052, 0.012),
          p(t1, r * 0.052, 0.012),
          p(t1, r * 0.06, -0.006),
          p(t0, r * 0.06, -0.006),
          ROLE.LIGHTMETAL,
          o,
        );
        g.tri(p(0, 0, 0.012), p(t0, r * 0.052, 0.012), p(t1, r * 0.052, 0.012), ROLE.METAL, o);
      }
      for (let k = 0; k < 4; k++) {
        const t0 = 0.38 + k * 0.2,
          t1 = t0 + 0.2;
        g.quad(
          p(t0, r * 0.25, -0.066),
          p(t1, r * 0.25, -0.066),
          p(t1, r * 0.46, -0.066),
          p(t0, r * 0.46, -0.066),
          ROLE.ACC1,
          o,
        );
      }
    }
    g.pop();
  };
  wheel(PART.FR, 0.8, 0, 0.31, 0.36);
  wheel(PART.FL, -0.8, 0, 0.31, 0.36);
  wheel(PART.RR, 0.77, 3.5, 0.42, 0.365);
  wheel(PART.RL, -0.77, 3.5, 0.42, 0.365);
  for (const x of [1, -1]) {
    // uprights, brake ducts and rear cooling inlets
    g.box(x * 0.655, 0.2, Z(0), 0.07, 0.33, 0.2, K, o);
    g.box(x * 0.615, 0.25, Z(-0.12), 0.09, 0.17, 0.26, K, o);
    g.box(x * 0.615, 0.3, Z(-0.26), 0.065, 0.1, 0.03, ROLE.METAL, o);
    g.box(x * 0.61, 0.2, Z(3.5), 0.07, 0.34, 0.22, K, o);
    g.box(x * 0.585, 0.27, Z(3.24), 0.08, 0.14, 0.22, K, o);
    const arm = (a: V3, b: V3) => {
      const e = 0.034,
        h = 0.009,
        at = (q: V3): V3[] => [
          [q[0], q[1], q[2] - e],
          [q[0], q[1] + h, q[2] - e * 0.2],
          [q[0], q[1], q[2] + e],
          [q[0], q[1] - h, q[2] - e * 0.2],
        ];
      g.loft([at(a), at(b)], () => K, o);
    };
    arm([x * 0.16, 0.44, Z(-0.2)], [x * 0.7, 0.46, Z(0)]);
    arm([x * 0.2, 0.46, Z(0.38)], [x * 0.7, 0.46, Z(0)]);
    arm([x * 0.15, 0.22, Z(-0.2)], [x * 0.7, 0.24, Z(0)]);
    arm([x * 0.2, 0.2, Z(0.42)], [x * 0.7, 0.24, Z(0)]);
    arm([x * 0.2, 0.5, Z(0.12)], [x * 0.68, 0.27, Z(0)]);
    arm([x * 0.15, 0.45, Z(3.1)], [x * 0.62, 0.48, Z(3.5)]);
    arm([x * 0.1, 0.42, Z(3.85)], [x * 0.62, 0.48, Z(3.5)]);
    arm([x * 0.15, 0.2, Z(3.1)], [x * 0.62, 0.22, Z(3.5)]);
    arm([x * 0.1, 0.22, Z(3.85)], [x * 0.62, 0.22, Z(3.5)]);
  }
  return g.build()[0].geometry;
}
