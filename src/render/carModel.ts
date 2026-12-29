import { Builder, type V3 } from './builder.ts';
import { ROLE } from './roles.ts';

/** Which moving part a vertex belongs to. The graphics card turns and lifts the parts, so a whole car is one draw. */
export const PART = {
  BODY: 0, FL: 1, FR: 2, RL: 3, RR: 4, WHEEL: 5, LIGHT: 6, SPONSOR: 7, NUMBER: 8, DRIVER: 9,
  WING_L: 10, WING_R: 11, REAR_WING: 12, NOSE: 13, COVER: 14, MIRROR_L: 15, MIRROR_R: 16, BARGE: 17,
  NUM_NOSE: 18, NUM_FIN: 19, NUM_WING: 20, DECAL: 21,
} as const;
export const HUBS: V3[] = [[-0.8, 0.36, -1.9], [0.8, 0.36, -1.9], [-0.77, 0.365, 1.6], [0.77, 0.365, 1.6]];

/** A square that shows this car's number from the lettering texture. */
function number(g: Builder, o: V3, right: V3, up: V3, role: number, w: number, h: number, flag: number = PART.NUMBER) {
  const P = (x: number, y: number): V3 => [o[0] + right[0] * x + up[0] * y, o[1] + right[1] * x + up[1] * y, o[2] + right[2] * x + up[2] * y];
  g.quad(P(-w, -h), P(w, -h), P(w, h), P(-w, h), role, { role2: role, flag, seed: 0.3, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
}

/**
 * Open-wheel car. Forward is -Z, wheels touch y = 0, about 5.4 m long. `design` changes how the paint is split.
 * Livery colours use the first car's palette slots; each instance shifts them to its own team.
 */
export function buildCar(design = 0) {
  const g = new Builder();
  const A = ROLE.CAR0, B = A + 1, C = A + 2, K = ROLE.CARBON; let o: { seed: number; flag: number } = { seed: 0.1, flag: PART.BODY };
  const Z = (s: number) => s - 1.9;
  type Sec = [s: number, halfW: number, bottom: number, top: number, round?: number, cx?: number];
  const N = 20;
  const ring = ([s, w, b, t, e = 3, cx = 0]: Sec): V3[] => Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
    return [cx + Math.sign(c) * Math.abs(c) ** (2 / e) * w, (t + b) / 2 + Math.sign(d) * Math.abs(d) ** (2 / e) * (t - b) / 2, Z(s)];
  });
  const body = (secs: Sec[], paint: (s: number, up: number, side: number) => number, caps?: [number | null, number | null]) => {
    // resample for smooth curves
    const fine: Sec[] = [];
    for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < 3; j++) { const t = j / 3, q = t * t * (3 - 2 * t) * 0.4 + t * 0.6; fine.push([0, 1, 2, 3, 4, 5].map((k) => { const d = k === 4 ? 3 : 0; const u = (secs[i][k] as number) ?? d, v = (secs[i + 1][k] as number) ?? d; return u + (v - u) * (k === 0 ? t : q); }) as unknown as Sec); }
    fine.push(secs[secs.length - 1].length < 6 ? [...secs[secs.length - 1], ...(secs[secs.length - 1].length < 5 ? [3, 0] : [0])] as Sec : secs[secs.length - 1]);
    g.loft(fine.map(ring), (i, j) => { const a = ((j + 0.5) / N) * Math.PI * 2; return paint(fine[i][0], Math.sin(a), Math.cos(a)); }, o, true, caps);
  };

  // nose cone and monocoque are separate shells so the nose can be torn off
  o = { seed: 0.1, flag: PART.NOSE };
  body([[-1.12, 0.09, 0.2, 0.27, 2.6], [-0.95, 0.13, 0.17, 0.33, 2.8], [-0.72, 0.146, 0.17, 0.37, 2.88]], () => B, [B, null]);
  o = { seed: 0.1, flag: PART.BODY };
  body([[-0.72, 0.146, 0.17, 0.37, 2.88], [-0.4, 0.17, 0.17, 0.43, 3], [0.2, 0.215, 0.15, 0.53, 3.2], [0.8, 0.27, 0.1, 0.61, 3.4], [1.3, 0.33, 0.07, 0.655, 3.6], [2.2, 0.36, 0.06, 0.66, 3.4]],
    (s, up) => up > 0.93 && design !== 2 ? B : up < -0.5 ? K : design === 1 && s > 0.5 ? B : A, [B, A]);
  // cockpit opening with a padded rim, dipped tub and headrest
  const lip: V3[] = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [Math.cos(a) * 0.235, 0.672, Z(1.78) + Math.sin(a) * 0.47]; });
  lip.forEach((p, i) => g.tri([0, 0.64, Z(1.78)], lip[(i + 1) % 14], p, K, o));
  g.tube([...lip, lip[0]], 0.024, C, 6, o);
  body([[2.02, 0.2, 0.62, 0.8, 4], [2.3, 0.2, 0.6, 0.86, 4]], () => C, [C, C]);
  // helmet with team stripes, a wraparound visor and dark brow; shoulders, arms and gloves on the wheel
  o = { seed: 0.7, flag: PART.DRIVER }; g.at(0, 0.8, Z(1.86));
  g.lathe(Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + (i / 8) * Math.PI; return [Math.max(0.001, Math.cos(a) * 0.142), Math.sin(a) * 0.155] as [number, number]; }),
    (i, seg) => (seg === 4 || seg === 12 ? C : i >= 4 && (seg === 3 || seg === 5 || seg === 11 || seg === 13) ? A : B), 16, o);
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 - 1.08 + i * 0.27, b = a + 0.27, r = 0.148;
    g.quad([Math.cos(a) * r, -0.02, Math.sin(a) * r], [Math.cos(b) * r, -0.02, Math.sin(b) * r], [Math.cos(b) * r * 0.97, 0.052, Math.sin(b) * r * 0.97], [Math.cos(a) * r * 0.97, 0.052, Math.sin(a) * r * 0.97], ROLE.GLASS, o);
    g.quad([Math.cos(a) * r * 0.97, 0.052, Math.sin(a) * r * 0.97], [Math.cos(b) * r * 0.97, 0.052, Math.sin(b) * r * 0.97], [Math.cos(b) * r * 0.9, 0.072, Math.sin(b) * r * 0.9], [Math.cos(a) * r * 0.9, 0.072, Math.sin(a) * r * 0.9], K, o);
  }
  g.box(0, 0.15, 0.0, 0.05, 0.018, 0.075, K, o); // helmet crown vent
  g.box(0.144, 0.0, -0.02, 0.008, 0.032, 0.024, ROLE.ACC1, o); // tear-off tab
  g.pop();
  for (const x of [1, -1]) {
    g.blob(x * 0.165, 0.725, Z(1.78), 0.095, 0.07, 0.135, A, 8, 4, o);
    g.tube([[x * 0.17, 0.73, Z(1.73)], [x * 0.205, 0.675, Z(1.58)], [x * 0.115, 0.638, Z(1.46)]], 0.04, A, 6, o);
    g.box(x * 0.2, 0.69, Z(1.63), 0.075, 0.018, 0.12, C, o);
    g.blob(x * 0.105, 0.628, Z(1.44), 0.052, 0.042, 0.055, K, 7, 4, o);
  }
  g.box(0, 0.705, Z(2.02), 0.18, 0.075, 0.06, K, o); // HANS collar behind the neck
  // steering wheel
  o = { seed: 0.6, flag: PART.WHEEL }; g.box(0, 0.612, Z(1.42), 0.2, 0.075, 0.03, K, o); g.box(0, 0.628, Z(1.438), 0.1, 0.05, 0.008, ROLE.CARBON, o); for (const x of [1, -1]) { g.box(x * 0.118, 0.585, Z(1.42), 0.036, 0.115, 0.042, ROLE.TYRE, o); g.box(x * 0.07, 0.62, Z(1.438), 0.016, 0.016, 0.01, x > 0 ? ROLE.ACC1 : ROLE.ACC2, o); g.box(x * 0.07, 0.65, Z(1.438), 0.016, 0.016, 0.01, x > 0 ? ROLE.ACC3 : ROLE.ACC1, o); g.blob(x * 0.124, 0.594, Z(1.43), 0.044, 0.062, 0.055, B, 8, 4, o); }
  o = { seed: 0.1, flag: PART.BODY };
  // halo
  const halo: V3[] = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; halo.push([Math.cos(a) * 0.31, 0.9 - 0.07 * Math.max(0, 1 - Math.sin(a) * 1.4), Z(1.98) - Math.sin(a) * 0.72]); }
  g.tube([[0.27, 0.72, Z(2.25)], ...halo, [-0.27, 0.72, Z(2.25)]], 0.029, K, 8, o);
  g.tube([[0, 0.9, Z(1.27)], [0, 0.78, Z(1.18)], [0, 0.6, Z(1.1)]], 0.02, K, 6, o);
  g.box(0, 0.9, Z(1.28), 0.075, 0.05, 0.2, K, o);
  // airbox and engine cover (detachable)
  o = { seed: 0.1, flag: PART.COVER };
  body([[2.18, 0.135, 0.66, 0.985, 2.6], [2.35, 0.165, 0.5, 1.0, 2.6], [2.75, 0.19, 0.3, 0.93, 2.5], [3.2, 0.175, 0.2, 0.78, 2.4], [3.7, 0.12, 0.18, 0.58, 2.3], [4.12, 0.075, 0.22, 0.42, 2.2]],
    (s, up) => (s > 3.4 ? B : design === 1 ? (up > 0.2 ? A : B) : up > 0.9 ? B : A), [K, K]);
  // Airbox mouth lip, roll-hoop T-cam, antenna and cooling louvres on the engine cover.
  g.box(0, 0.925, Z(2.145), 0.195, 0.04, 0.075, C, o);
  g.box(0, 0.7, Z(2.145), 0.185, 0.04, 0.075, C, o);
  for (const x of [-0.097, 0.097]) g.box(x, 0.74, Z(2.145), 0.026, 0.185, 0.075, C, o);
  g.box(0, 0.74, Z(2.17), 0.17, 0.17, 0.025, K, o);
  g.box(0, 0.96, Z(2.48), 0.03, 0.1, 0.055, K, o); g.box(0, 1.055, Z(2.48), 0.185, 0.055, 0.092, K, o); g.box(0, 1.11, Z(2.48), 0.12, 0.012, 0.065, C, o);
  for (const x of [-0.06, 0.06]) g.box(x, 1.068, Z(2.435), 0.04, 0.032, 0.014, ROLE.GLASS, o);
  g.tube([[0, 0.93, Z(2.95)], [0, 1.14, Z(3.04)]], 0.01, K, 5, o);
  for (let k = 0; k < 5; k++) { const s = 3.3 + k * 0.08, yy = 0.78 - (s - 3.2) * 0.44 + 0.004, ww = s > 3.5 ? 0.13 : 0.2; g.box(0, yy, Z(s), ww, 0.018, 0.036, K, o); }
  // shark fin with number on both sides
  const f = (x: number): V3[] => [[x, 0.82, Z(2.75)], [x, 0.4, Z(3.95)], [x, 0.76, Z(3.95)], [x, 0.93, Z(2.95)]];
  g.quad(...(f(0.012) as [V3, V3, V3, V3]), B, o); g.quad(...(f(-0.012) as [V3, V3, V3, V3]), B, o);
  number(g, [0.03, 0.70, Z(3.5)], [0, 0, -1], [0, 1, 0], A, 0.27, 0.115, PART.NUM_FIN); number(g, [-0.03, 0.70, Z(3.5)], [0, 0, 1], [0, 1, 0], A, 0.27, 0.115, PART.NUM_FIN);
  o = { seed: 0.1, flag: PART.BODY };
  // engine block, intake stacks, gearbox and exhausts sit under the cover and show when it is ripped off
  g.box(0, 0.35, Z(2.65), 0.26, 0.27, 0.52, ROLE.METAL, o);
  for (const x of [-0.07, 0.07]) { g.box(x, 0.62, Z(2.48), 0.09, 0.09, 0.2, ROLE.ACC1, o); g.tube([[x * 1.45, 0.53, Z(2.9)], [x * 1.5, 0.48, Z(3.3)], [x * 1.4, 0.4, Z(3.75)]], 0.03, ROLE.LIGHTMETAL, 6, o); }
  g.box(0, 0.3, Z(3.0), 0.18, 0.18, 0.3, ROLE.METAL, o);
  // twin exhaust tailpipes emerging under the rear wing
  for (const x of [-0.058, 0.058]) { g.tube([[x, 0.4, Z(3.72)], [x, 0.46, Z(3.98)], [x, 0.465, Z(4.25)]], 0.038, ROLE.METAL, 8, o); g.tube([[x, 0.465, Z(4.21)], [x, 0.465, Z(4.262)]], 0.027, K, 8, o); }
  // sidepods
  for (const x of [1, -1]) {
    body([[1.42, 0.2, 0.2, 0.55, 4, x * 0.52], [1.6, 0.255, 0.13, 0.585, 4, x * 0.54], [2.1, 0.27, 0.09, 0.57, 3.6, x * 0.53], [2.7, 0.24, 0.08, 0.47, 3.2, x * 0.46], [3.2, 0.17, 0.08, 0.34, 3, x * 0.34], [3.7, 0.08, 0.1, 0.22, 2.6, x * 0.2]],
      (s, up, side) => (up < -0.45 ? K : design === 0 ? (s > 1.95 && s < 2.25 ? B : s >= 2.25 ? C : A) : design === 1 ? (up > 0.35 ? A : C) : s > 2.4 ? B : A), [K, K]);
    // sculpted radiator inlet: team-colour lip over a dark mouth with a splitter vane
    const ix = x * 0.52, iz = Z(1.385);
    g.box(ix, 0.475, iz, 0.31, 0.03, 0.07, B, o); g.box(ix, 0.26, iz, 0.31, 0.03, 0.07, K, o);
    for (const q of [-0.14, 0.14]) g.box(ix + q, 0.29, iz, 0.03, 0.185, 0.07, B, o);
    g.box(ix, 0.293, Z(1.405), 0.248, 0.18, 0.015, K, o);
    g.box(ix, 0.374, Z(1.39), 0.245, 0.016, 0.035, C, o);
    // cooling louvres raked across the rear deck
    for (let k = 0; k < 5; k++) {
      const s = 2.36 + k * 0.075, yy = 0.57 - (s - 2.1) * 0.1667 - 0.006, ww = 0.21 - k * 0.012, xx = x * (0.53 - (s - 2.1) * 0.1167);
      g.box(xx, yy, Z(s), ww, 0.018, 0.036, K, o);
    }
    // sponsor wordmark printed along the rear flank (flips reading direction with the side)
    const flank = (s: number) => (s < 2.7 ? 0.8 - (s - 2.1) * (0.1 / 0.6) : 0.7 - (s - 2.7) * (0.19 / 0.5));
    const px = (s: number) => x * (flank(s) + 0.012), sA = 2.28, sB = 2.57, sC = 2.86, span = sC - sA, yb = 0.24, yt = 0.4;
    const us = (s: number) => (x > 0 ? 1 - (s - sA) / span : (s - sA) / span);
    for (const [sF, sR] of [[sA, sB], [sB, sC]]) g.quad([px(sR), yb, Z(sR)], [px(sF), yb, Z(sF)], [px(sF), yt, Z(sF)], [px(sR), yt, Z(sR)], A,
      { role2: B, flag: PART.DECAL, seed: 0.1, uv: [[us(sR), 0], [us(sF), 0], [us(sF), 1], [us(sR), 1]] });
    // rounded mirror housings with a flat glass face and twin stalks; bargeboards below
    const mopt = { seed: 0.1, flag: x < 0 ? PART.MIRROR_L : PART.MIRROR_R };
    g.blob(x * 0.5, 0.686, Z(1.32), 0.096, 0.05, 0.062, B, 10, 4, mopt);
    g.quad([x * 0.415, 0.662, Z(1.352)], [x * 0.585, 0.662, Z(1.352)], [x * 0.578, 0.706, Z(1.352)], [x * 0.422, 0.706, Z(1.352)], ROLE.GLASS, mopt);
    g.box(x * 0.5, 0.646, Z(1.32), 0.14, 0.012, 0.05, C, mopt);
    g.tube([[x * 0.33, 0.62, Z(1.36)], [x * 0.45, 0.672, Z(1.33)]], 0.011, K, 4, mopt);
    g.tube([[x * 0.34, 0.655, Z(1.38)], [x * 0.46, 0.684, Z(1.34)]], 0.008, K, 4, mopt);
    const bopt = { seed: 0.1, flag: PART.BARGE };
    g.box(x * 0.64, 0.07, Z(1.0), 0.02, 0.3, 0.55, K, bopt);
    g.box(x * 0.66, 0.05, Z(1.12), 0.015, 0.2, 0.34, K, bopt);
  }
  // floor and diffuser
  const plate = (pts: V3[], th: number, role: number) => { const d = pts.map(([a, b, c]) => [a, b - th, c] as V3), n = pts.length; for (let i = 1; i < n - 1; i++) { g.tri(pts[0], pts[i + 1], pts[i], role, o); } for (let i = 0; i < n; i++) g.quad(d[i], d[(i + 1) % n], pts[(i + 1) % n], pts[i], role, o); };
  plate([[-0.45, 0.085, Z(0.75)], [0.45, 0.085, Z(0.75)], [0.8, 0.085, Z(1.4)], [0.8, 0.085, Z(2.9)], [0.52, 0.085, Z(3.55)], [-0.52, 0.085, Z(3.55)], [-0.8, 0.085, Z(2.9)], [-0.8, 0.085, Z(1.4)]], 0.045, K);
  g.quad([-0.52, 0.07, Z(3.5)], [0.52, 0.07, Z(3.5)], [0.52, 0.29, Z(4.2)], [-0.52, 0.29, Z(4.2)], K, o);
  g.quad([-0.52, 0.29, Z(4.2)], [0.52, 0.29, Z(4.2)], [0.4, 0.36, Z(3.95)], [-0.4, 0.36, Z(3.95)], K, o);
  for (const x of [-0.52, -0.3, -0.13, 0.13, 0.3, 0.52]) g.quad([x, 0.1, Z(3.62)], [x, 0.215, Z(4.2)], [x, 0.29, Z(4.2)], [x, 0.1, Z(3.6)], K, o);
  // floor-edge fences and stays
  for (const x of [1, -1]) {
    for (let k = 0; k < 3; k++) { const z = Z(1.5 + k * 0.22); g.quad([x * 0.805, 0.075, z], [x * 0.805, 0.075, z + 0.26], [x * 0.805, 0.17, z + 0.26], [x * 0.805, 0.19, z], K, o); }
    g.tube([[x * 0.77, 0.09, Z(1.72)], [x * 0.58, 0.18, Z(1.82)]], 0.012, K, 4, o);
  }
  // rain light on a longer crash structure
  g.box(0, 0.3, Z(4.26), 0.1, 0.14, 0.05, ROLE.RAIN, { flag: PART.LIGHT, seed: 0.5 });
  g.box(0, 0.22, Z(4.14), 0.18, 0.18, 0.28, K, o);
  // headlights either side of the nose; they come up with the street lamps at night
  for (const x of [1, -1]) g.box(x * 0.055, 0.235, Z(-1.14), 0.04, 0.05, 0.024, ROLE.LAMP, { seed: 0.2, flag: PART.NOSE });
  // wings: slats are thin curved boxes; each half of the front wing is a separate detachable piece
  const slat = (flag: number, x0: number, x1: number, z0: number, y0: number, z1: number, y1: number, half: number, role: number, arch = 0, th = 0.02) => {
    const S = 6, opt = { seed: 0.1, flag };
    for (let i = 0; i < S; i++) { const a = x0 + ((x1 - x0) * i) / S, b = x0 + ((x1 - x0) * (i + 1)) / S, y = (x: number) => arch * (1 - (x / half) ** 2);
      g.quad([a, y0 + y(a), Z(z0)], [b, y0 + y(b), Z(z0)], [b, y1 + y(b), Z(z1)], [a, y1 + y(a), Z(z1)], role, opt);
      g.quad([a, y0 + y(a) - th, Z(z0)], [b, y0 + y(b) - th, Z(z0)], [b, y1 + y(b) - th, Z(z1)], [a, y1 + y(a) - th, Z(z1)], K, opt);
      g.quad([a, y1 + y(a) - th, Z(z1)], [b, y1 + y(b) - th, Z(z1)], [b, y1 + y(b), Z(z1)], [a, y1 + y(a), Z(z1)], role, opt);
      g.quad([a, y0 + y(a) - th, Z(z0)], [b, y0 + y(b) - th, Z(z0)], [b, y0 + y(b), Z(z0)], [a, y0 + y(a), Z(z0)], role, opt); } };
  // flat plate in the YZ plane at x, from side-view [s, y] points
  const wingPlate = (flag: number, x: number, pts: [number, number][], role: number) => {
    const P = pts.map(([s, y]) => [x, y, Z(s)] as V3), opt = { seed: 0.1, flag };
    for (let i = 1; i < P.length - 1; i++) g.tri(P[0], P[i], P[i + 1], role, opt);
  };
  for (const [sx, flag] of [[-1, PART.WING_L], [1, PART.WING_R]] as const) {
    const x0 = sx < 0 ? -0.96 : 0, x1 = sx < 0 ? 0 : 0.96;
    // five stepped elements: carbon mainplane, then alternating team colours
    slat(flag, x0, x1, -1.22, 0.075, -1.0, 0.09, 0.96, K, 0.045);
    slat(flag, x0, x1, -1.16, 0.14, -0.92, 0.165, 0.955, A, 0.042);
    slat(flag, x0, x1, -1.07, 0.205, -0.82, 0.235, 0.95, B, 0.036);
    slat(flag, x0, x1, -0.97, 0.27, -0.7, 0.305, 0.94, C, 0.03);
    slat(flag, x0, x1, -0.85, 0.345, -0.58, 0.385, 0.93, A, 0.022);
    // sculpted endplate: white outer face, dark inner face, accent panel and canard
    const ep: [number, number][] = [[-1.245, 0.055], [-0.98, 0.045], [-0.52, 0.055], [-0.45, 0.14], [-0.49, 0.34], [-0.61, 0.45], [-0.88, 0.45], [-1.13, 0.33], [-1.23, 0.18]];
    wingPlate(flag, sx * 0.965, ep, B); wingPlate(flag, sx * 0.93, ep, K);
    const outP = ep.map(([s, y]) => [sx * 0.965, y, Z(s)] as V3), inP = ep.map(([s, y]) => [sx * 0.93, y, Z(s)] as V3), opt = { seed: 0.1, flag };
    for (let i = 0; i < ep.length; i++) { const j = (i + 1) % ep.length; g.quad(inP[i], outP[i], outP[j], inP[j], i === 0 || i === 1 ? K : B, opt); }
    wingPlate(flag, sx * 0.968, [[-0.73, 0.21], [-0.5, 0.22], [-0.5, 0.34], [-0.62, 0.42], [-0.73, 0.39]], C);
    g.quad([sx * 0.965, 0.405, Z(-0.86)], [sx * 1.055, 0.38, Z(-0.78)], [sx * 1.04, 0.395, Z(-0.7)], [sx * 0.965, 0.42, Z(-0.78)], K, opt);
    g.box(sx * 0.965, 0.04, Z(-0.85), 0.03, 0.028, 0.78, B, opt);
  }
  // nose pillars holding the front wing
  for (const x of [-0.085, 0.085]) g.tube([[x, 0.24, Z(-0.78)], [x, 0.2, Z(-0.95)], [x, 0.155, Z(-1.08)], [x, 0.125, Z(-1.13)]], 0.018, K, 5, { seed: 0.1, flag: PART.NOSE });
  // rear wing (detachable)
  const rw = { seed: 0.1, flag: PART.REAR_WING };
  slat(PART.REAR_WING, -0.49, 0.49, 3.93, 0.83, 4.2, 0.87, 0.49, K, 0, 0.025); slat(PART.REAR_WING, -0.49, 0.49, 4.16, 0.88, 4.36, 1.01, 0.49, A, 0, 0.024);
  slat(PART.REAR_WING, -0.42, 0.42, 4.02, 0.5, 4.22, 0.56, 0.42, K, 0, 0.02);
  g.quad([-0.48, 1.01, Z(4.36)], [0.48, 1.01, Z(4.36)], [0.48, 1.05, Z(4.378)], [-0.48, 1.05, Z(4.378)], K, rw);
  g.quad([-0.47, 0.89, Z(4.37)], [0.47, 0.89, Z(4.37)], [0.47, 1.01, Z(4.37)], [-0.47, 1.01, Z(4.37)], A, { flag: PART.SPONSOR, uv: [[0, 0], [1, 0], [1, 1], [0, 1]], role2: B, seed: 0.1 });
  // DRS actuator pod and linkage on the upper flap
  g.box(0, 0.99, Z(4.25), 0.14, 0.055, 0.17, K, rw); g.box(0, 1.045, Z(4.25), 0.1, 0.012, 0.1, C, rw);
  g.tube([[0, 1.0, Z(4.33)], [0, 0.985, Z(4.362)]], 0.013, ROLE.LIGHTMETAL, 5, rw);
  for (const x of [1, -1]) {
    const epR: [number, number][] = [[3.93, 0.44], [4.35, 0.47], [4.43, 0.64], [4.41, 1.02], [4.32, 1.07], [3.99, 1.045], [3.87, 0.87], [3.84, 0.63]];
    wingPlate(PART.REAR_WING, x * 0.515, epR, B); wingPlate(PART.REAR_WING, x * 0.485, epR, B);
    const oP = epR.map(([s, y]) => [x * 0.515, y, Z(s)] as V3), iP = epR.map(([s, y]) => [x * 0.485, y, Z(s)] as V3);
    for (let i = 0; i < epR.length; i++) { const j = (i + 1) % epR.length; g.quad(iP[i], oP[i], oP[j], iP[j], K, rw); }
    wingPlate(PART.REAR_WING, x * 0.518, [[4.07, 0.5], [4.36, 0.52], [4.4, 0.6], [4.1, 0.59]], C);
    for (let k = 0; k < 3; k++) { const y = 0.94 + k * 0.024; g.quad([x * 0.521, y, Z(4.09)], [x * 0.521, y, Z(4.32)], [x * 0.521, y + 0.009, Z(4.32)], [x * 0.521, y + 0.009, Z(4.09)], K, rw); }
    number(g, [x * 0.523, 0.83, Z(4.16)], [0, 0, -x], [0, 1, 0], A, 0.14, 0.09, PART.NUM_WING);
    g.quad([x * 0.482, 0.5, Z(4.14)], [x * 0.482, 0.5, Z(4.3)], [x * 0.482, 0.66, Z(4.3)], [x * 0.482, 0.66, Z(4.14)], C, rw);
    g.quad([x * 0.5, 0.43, Z(3.94)], [x * 0.5, 0.43, Z(4.34)], [x * 0.41, 0.43, Z(4.34)], [x * 0.41, 0.43, Z(3.94)], K, rw);
    g.tube([[x * 0.09, 0.4, Z(3.95)], [x * 0.1, 0.8, Z(3.98)]], 0.018, K, 6, o);
  }
  // number on the nose
  number(g, [0, 0.48, Z(-0.2)], [1, 0, 0], [0, 0.166, -1], design === 2 ? B : A, 0.145, 0.16, PART.NUM_NOSE);
  // wheels and suspension
  const wheel = (part: number, x: number, s: number, w: number, r: number) => {
    const o = { seed: 0.85, flag: part }; g.at(x, r, Z(s)); const T = 24, P: [number, number, number][] = [[-w / 2, r * 0.6, ROLE.TYRE], [-w / 2, r * 0.9, ROLE.TYRE], [-w / 2 + 0.035, r * 0.985, ROLE.TYRE], [0, r, ROLE.TYRE], [w / 2 - 0.035, r * 0.985, ROLE.TYRE], [w / 2, r * 0.9, ROLE.TYRE], [w / 2, r * 0.6, ROLE.TYRE]];
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; const na: V3 = [i === 0 || i === 5 ? Math.sign(a[0] || 1) : 0, 0, 0], flat = i === 0 || i === 5;
      for (let k = 0; k < T; k++) { const t0 = (k / T) * Math.PI * 2, t1 = ((k + 1) / T) * Math.PI * 2, c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        const e = i === 1 ? -0.7 : i === 4 ? 0.7 : 0, l = Math.hypot(1, e);
        const n0: V3 = flat ? na : [e / l, c0 / l, s0 / l], n1: V3 = flat ? na : [e / l, c1 / l, s1 / l];
        g.quad([a[0], c0 * a[1], s0 * a[1]], [a[0], c1 * a[1], s1 * a[1]], [b[0], c1 * b[1], s1 * b[1]], [b[0], c0 * b[1], s0 * b[1]], a[2], o, [n0, n1, n1, n0]); } }
    // side faces: branded sidewall band, alloy rim lip, dark barrel, ten spokes, brake disc, caliper and centre lock
    for (const side of [1, -1]) {
      const p = (t: number, rr: number, xx: number): V3 => [xx, Math.cos(t) * rr, Math.sin(t) * rr];
      const X = side * (w / 2 + 0.002), xl = side * (w / 2 - 0.01), xd = side * (w / 2 - 0.055), xb = side * (w / 2 - 0.085), xs = side * (w / 2 - 0.032), xh = side * (w / 2 - 0.016), xn = side * (w / 2 + 0.004);
      for (let k = 0; k < T; k++) {
        const t0 = (k / T) * Math.PI * 2, t1 = ((k + 1) / T) * Math.PI * 2;
        g.quad(p(t0, r * 0.79, X), p(t1, r * 0.79, X), p(t1, r * 0.845, X), p(t0, r * 0.845, X), k % 12 < 8 ? ROLE.ACC2 : ROLE.TYRE, o);
        g.quad(p(t0, r * 0.545, xl), p(t1, r * 0.545, xl), p(t1, r * 0.6, xl), p(t0, r * 0.6, xl), ROLE.LIGHTMETAL, o);
        g.tri(p(0, 0, xd), p(t0, r * 0.545, xd), p(t1, r * 0.545, xd), K, o);
        g.quad(p(t0, r * 0.2, xb), p(t1, r * 0.2, xb), p(t1, r * 0.44, xb), p(t0, r * 0.44, xb), k % 3 === 0 ? ROLE.LIGHTMETAL : ROLE.METAL, o);
      }
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + 0.31, r0 = r * 0.14, r1 = r * 0.548, w0 = 0.013 / r0, w1 = 0.019 / r1;
        g.quad(p(a - w0, r0, xs), p(a + w0, r0, xs), p(a + w1, r1, xs), p(a - w1, r1, xs), k % 2 ? ROLE.METAL : ROLE.LIGHTMETAL, o);
      }
      for (let k = 0; k < 8; k++) { const t0 = (k / 8) * Math.PI * 2, t1 = ((k + 1) / 8) * Math.PI * 2; g.tri(p(0, 0, xh), p(t0, r * 0.14, xh), p(t1, r * 0.14, xh), k % 2 ? ROLE.METAL : ROLE.CARBON, o); }
      for (let k = 0; k < 6; k++) { const t0 = (k / 6) * Math.PI * 2, t1 = ((k + 1) / 6) * Math.PI * 2; g.tri(p(0, 0, xn), p(t1, r * 0.05, xh), p(t0, r * 0.05, xh), k % 2 ? ROLE.METAL : ROLE.LIGHTMETAL, o); }
      g.tri(p(0.3, r * 0.022, xn), p(2.4, r * 0.022, xn), p(4.5, r * 0.022, xn), ROLE.ACC1, o);
      const xc = side * (w / 2 - 0.062);
      for (let k = 0; k < 3; k++) { const t0 = 0.38 + (k / 3) * 0.76, t1 = 0.38 + ((k + 1) / 3) * 0.76; g.quad(p(t0, r * 0.27, xc), p(t1, r * 0.27, xc), p(t1, r * 0.46, xc), p(t0, r * 0.46, xc), ROLE.ACC1, o); }
    }
    g.pop();
  };
  wheel(PART.FR, 0.8, 0, 0.31, 0.36); wheel(PART.FL, -0.8, 0, 0.31, 0.36); wheel(PART.RR, 0.77, 3.5, 0.42, 0.365); wheel(PART.RL, -0.77, 3.5, 0.42, 0.365);
  for (const x of [1, -1]) {
    // uprights, brake ducts and rear cooling inlets
    g.box(x * 0.655, 0.2, Z(0), 0.07, 0.33, 0.2, K, o);
    g.box(x * 0.615, 0.25, Z(-0.12), 0.09, 0.17, 0.26, K, o);
    g.box(x * 0.615, 0.3, Z(-0.26), 0.065, 0.1, 0.03, ROLE.METAL, o);
    g.box(x * 0.61, 0.2, Z(3.5), 0.07, 0.34, 0.22, K, o);
    g.box(x * 0.585, 0.27, Z(3.24), 0.08, 0.14, 0.22, K, o);
    const arm = (a: V3, b: V3) => g.tube([a, b], 0.016, K, 4, o);
    arm([x * 0.16, 0.44, Z(-0.2)], [x * 0.7, 0.46, Z(0)]); arm([x * 0.2, 0.46, Z(0.38)], [x * 0.7, 0.46, Z(0)]); arm([x * 0.15, 0.22, Z(-0.2)], [x * 0.7, 0.24, Z(0)]); arm([x * 0.2, 0.2, Z(0.42)], [x * 0.7, 0.24, Z(0)]); arm([x * 0.2, 0.5, Z(0.12)], [x * 0.68, 0.27, Z(0)]);
    arm([x * 0.15, 0.45, Z(3.1)], [x * 0.62, 0.48, Z(3.5)]); arm([x * 0.1, 0.42, Z(3.85)], [x * 0.62, 0.48, Z(3.5)]); arm([x * 0.15, 0.2, Z(3.1)], [x * 0.62, 0.22, Z(3.5)]); arm([x * 0.1, 0.22, Z(3.85)], [x * 0.62, 0.22, Z(3.5)]);
  }
  return g.build()[0].geometry;
}
