import { Builder, type V3 } from './builder.ts';
import { ROLE } from './roles.ts';

/** Which moving part a vertex belongs to. The graphics card turns and lifts the parts, so a whole car is one draw. */
export const PART = {
  BODY: 0, FL: 1, FR: 2, RL: 3, RR: 4, WHEEL: 5, LIGHT: 6, SPONSOR: 7, NUMBER: 8, DRIVER: 9,
  WING_L: 10, WING_R: 11, REAR_WING: 12, NOSE: 13, COVER: 14, MIRROR_L: 15, MIRROR_R: 16, BARGE: 17,
  NUM_NOSE: 18, NUM_FIN: 19, NUM_WING: 20,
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
  // cockpit opening
  const lip: V3[] = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [Math.cos(a) * 0.235, 0.672, Z(1.78) + Math.sin(a) * 0.47]; });
  lip.forEach((p, i) => g.tri([0, 0.672, Z(1.78)], lip[(i + 1) % 14], p, K, o));
  // headrest, helmet, visor
  body([[2.02, 0.2, 0.62, 0.8, 4], [2.3, 0.2, 0.6, 0.86, 4]], () => C, [C, C]);
  o = { seed: 0.7, flag: PART.DRIVER }; g.at(0, 0.8, Z(1.86));
  g.lathe(Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + (i / 8) * Math.PI; return [Math.max(0.001, Math.cos(a) * 0.142), Math.sin(a) * 0.155] as [number, number]; }), (i) => (i === 5 || i === 7 ? C : B), 16, o);
  for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i - 4) * 0.27, b = a + 0.27, r = 0.147; g.quad([Math.cos(a) * r, -0.02, Math.sin(a) * r], [Math.cos(b) * r, -0.02, Math.sin(b) * r], [Math.cos(b) * r * 0.97, 0.055, Math.sin(b) * r * 0.97], [Math.cos(a) * r * 0.97, 0.055, Math.sin(a) * r * 0.97], ROLE.GLASS, o); }
  g.pop();
  // steering wheel
  o = { seed: 0.6, flag: PART.WHEEL }; g.box(0, 0.612, Z(1.42), 0.2, 0.075, 0.03, K, o); g.box(0, 0.628, Z(1.438), 0.1, 0.05, 0.008, ROLE.GLASS, o); for (const x of [1, -1]) { g.box(x * 0.118, 0.585, Z(1.42), 0.036, 0.115, 0.042, ROLE.TYRE, o); g.box(x * 0.07, 0.62, Z(1.438), 0.016, 0.016, 0.01, x > 0 ? ROLE.ACC1 : ROLE.ACC2, o); g.box(x * 0.07, 0.65, Z(1.438), 0.016, 0.016, 0.01, x > 0 ? ROLE.ACC3 : ROLE.ACC1, o); for (let k = 0; k < 3; k++) g.box(x * (0.112 + k * 0.004), 0.592 + k * 0.032, Z(1.45), 0.052, 0.026, 0.05, B, o); }
  o = { seed: 0.1, flag: PART.BODY };
  // halo
  const halo: V3[] = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; halo.push([Math.cos(a) * 0.31, 0.9 - 0.07 * Math.max(0, 1 - Math.sin(a) * 1.4), Z(1.98) - Math.sin(a) * 0.72]); }
  g.tube([[0.27, 0.72, Z(2.25)], ...halo, [-0.27, 0.72, Z(2.25)]], 0.033, K, 8, o);
  g.tube([[0, 0.9, Z(1.27)], [0, 0.78, Z(1.18)], [0, 0.6, Z(1.1)]], 0.022, K, 6, o);
  // airbox and engine cover (detachable)
  o = { seed: 0.1, flag: PART.COVER };
  body([[2.18, 0.135, 0.66, 0.985, 2.6], [2.35, 0.165, 0.5, 1.0, 2.6], [2.75, 0.19, 0.3, 0.93, 2.5], [3.2, 0.175, 0.2, 0.78, 2.4], [3.7, 0.12, 0.18, 0.58, 2.3], [4.12, 0.075, 0.22, 0.42, 2.2]],
    (s, up) => (s > 3.4 ? B : design === 1 ? (up > 0.2 ? A : B) : up > 0.9 ? B : A), [K, K]);
  g.box(0, 1.0, Z(2.42), 0.2, 0.06, 0.1, C, o);
  // shark fin with number on both sides
  const f = (x: number): V3[] => [[x, 0.82, Z(2.75)], [x, 0.4, Z(3.95)], [x, 0.76, Z(3.95)], [x, 0.93, Z(2.95)]];
  g.quad(...(f(0.012) as [V3, V3, V3, V3]), B, o); g.quad(...(f(-0.012) as [V3, V3, V3, V3]), B, o);
  number(g, [0.03, 0.70, Z(3.5)], [0, 0, -1], [0, 1, 0], A, 0.27, 0.115, PART.NUM_FIN); number(g, [-0.03, 0.70, Z(3.5)], [0, 0, 1], [0, 1, 0], A, 0.27, 0.115, PART.NUM_FIN);
  o = { seed: 0.1, flag: PART.BODY };
  // engine block, intake stacks, gearbox and exhausts sit under the cover and show when it is ripped off
  g.box(0, 0.35, Z(2.65), 0.26, 0.27, 0.52, ROLE.METAL, o);
  for (const x of [-0.07, 0.07]) { g.box(x, 0.62, Z(2.48), 0.09, 0.09, 0.2, ROLE.ACC1, o); g.tube([[x * 1.45, 0.53, Z(2.9)], [x * 1.5, 0.48, Z(3.3)], [x * 1.4, 0.4, Z(3.75)]], 0.03, ROLE.LIGHTMETAL, 6, o); }
  g.box(0, 0.3, Z(3.0), 0.18, 0.18, 0.3, ROLE.METAL, o);
  // sidepods
  for (const x of [1, -1]) {
    body([[1.42, 0.2, 0.2, 0.55, 4, x * 0.52], [1.6, 0.255, 0.13, 0.585, 4, x * 0.54], [2.1, 0.27, 0.09, 0.57, 3.6, x * 0.53], [2.7, 0.24, 0.08, 0.47, 3.2, x * 0.46], [3.2, 0.17, 0.08, 0.34, 3, x * 0.34], [3.7, 0.08, 0.1, 0.22, 2.6, x * 0.2]],
      (s, up, side) => (up < -0.45 ? K : design === 0 ? (s > 1.95 && s < 2.25 ? B : s >= 2.25 ? C : A) : design === 1 ? (up > 0.35 ? A : C) : s > 2.4 ? B : A), [K, K]);
    g.box(x * 0.52, 0.27, Z(1.415), 0.3, 0.21, 0.02, K, o);
    // mirrors and bargeboards
    const mopt = { seed: 0.1, flag: x < 0 ? PART.MIRROR_L : PART.MIRROR_R };
    g.box(x * 0.5, 0.66, Z(1.32), 0.18, 0.062, 0.06, B, mopt); g.box(x * 0.5, 0.667, Z(1.352), 0.16, 0.048, 0.006, ROLE.GLASS, mopt); g.tube([[x * 0.33, 0.62, Z(1.36)], [x * 0.46, 0.68, Z(1.33)]], 0.012, K, 4, mopt);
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
  // rain light
  g.box(0, 0.3, Z(4.26), 0.1, 0.14, 0.05, ROLE.RAIN, { flag: PART.LIGHT, seed: 0.5 });
  g.box(0, 0.24, Z(4.2), 0.2, 0.2, 0.12, K, o);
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
  for (const [sx, flag] of [[-1, PART.WING_L], [1, PART.WING_R]] as const) {
    const x0 = sx < 0 ? -0.95 : 0, x1 = sx < 0 ? 0 : 0.95, opt = { seed: 0.1, flag };
    slat(flag, x0, x1, -1.22, 0.1, -0.92, 0.115, 0.95, K, 0.05);
    slat(flag, x0, x1, -0.96, 0.14, -0.76, 0.19, 0.94, A, 0.04);
    slat(flag, x0, x1, -0.8, 0.215, -0.62, 0.29, 0.93, A, 0.03);
    slat(flag, x0, x1, -0.65, 0.31, -0.5, 0.4, 0.92, B, 0.02);
    g.quad([sx * 0.96, 0.07, Z(-1.25)], [sx * 0.96, 0.07, Z(-0.45)], [sx * 0.96, 0.42, Z(-0.45)], [sx * 0.96, 0.26, Z(-1.2)], B, opt); g.box(sx * 0.96, 0.05, Z(-0.85), 0.05, 0.03, 0.8, B, opt);
  }
  // rear wing (detachable)
  const rw = { seed: 0.1, flag: PART.REAR_WING };
  slat(PART.REAR_WING, -0.49, 0.49, 3.93, 0.83, 4.2, 0.87, 0.49, K, 0, 0.025); slat(PART.REAR_WING, -0.49, 0.49, 4.18, 0.89, 4.36, 1.02, 0.49, A, 0, 0.022);
  slat(PART.REAR_WING, -0.42, 0.42, 4.02, 0.5, 4.22, 0.56, 0.42, K, 0, 0.02);
  g.quad([-0.47, 0.885, Z(4.372)], [0.47, 0.885, Z(4.372)], [0.47, 1.015, Z(4.372)], [-0.47, 1.015, Z(4.372)], A, { flag: PART.SPONSOR, uv: [[0, 0], [1, 0], [1, 1], [0, 1]], role2: B, seed: 0.1 });
  for (const x of [1, -1]) {
    const e = (q: number): [V3, V3, V3, V3] => [[q, 0.42, Z(3.98)], [q, 0.42, Z(4.32)], [q, 1.04, Z(4.42)], [q, 1.04, Z(3.86)]];
    g.quad(...e(x * 0.5), B, rw); g.quad(...e(x * 0.515), B, rw); g.quad([x * 0.5, 0.42, Z(4.32)], [x * 0.515, 0.42, Z(4.32)], [x * 0.515, 1.04, Z(4.42)], [x * 0.5, 1.04, Z(4.42)], C, rw);
    number(g, [x * 0.53, 0.82, Z(4.15)], [0, 0, -x], [0, 1, 0], A, 0.2, 0.13, PART.NUM_WING);
    g.tube([[x * 0.09, 0.4, Z(3.95)], [x * 0.1, 0.8, Z(3.98)]], 0.018, K, 6, o);
  }
  // number on the nose
  number(g, [0, 0.482, Z(-0.2)], [1, 0, 0], [0, 0.178, -1], design === 2 ? B : A, 0.15, 0.17, PART.NUM_NOSE);
  // wheels and suspension
  const wheel = (part: number, x: number, s: number, w: number, r: number) => {
    const o = { seed: 0.85, flag: part }; g.at(x, r, Z(s)); const T = 22, P: [number, number, number][] = [[-w / 2, r * 0.6, ROLE.TYRE], [-w / 2, r * 0.9, ROLE.TYRE], [-w / 2 + 0.035, r * 0.985, ROLE.TYRE], [0, r, ROLE.TYRE], [w / 2 - 0.035, r * 0.985, ROLE.TYRE], [w / 2, r * 0.9, ROLE.TYRE], [w / 2, r * 0.6, ROLE.TYRE]];
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; const na: V3 = [i === 0 || i === 5 ? Math.sign(a[0] || 1) : 0, 0, 0], flat = i === 0 || i === 5;
      for (let k = 0; k < T; k++) { const t0 = (k / T) * Math.PI * 2, t1 = ((k + 1) / T) * Math.PI * 2, c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        const e = i === 1 ? -0.7 : i === 4 ? 0.7 : 0, l = Math.hypot(1, e);
        const n0: V3 = flat ? na : [e / l, c0 / l, s0 / l], n1: V3 = flat ? na : [e / l, c1 / l, s1 / l];
        g.quad([a[0], c0 * a[1], s0 * a[1]], [a[0], c1 * a[1], s1 * a[1]], [b[0], c1 * b[1], s1 * b[1]], [b[0], c0 * b[1], s0 * b[1]], a[2], o, [n0, n1, n1, n0]); } }
    for (const side of [1, -1]) for (let k = 0; k < T; k++) { const t0 = (k / T) * Math.PI * 2, t1 = ((k + 1) / T) * Math.PI * 2, X = side * (w / 2 + 0.002);
      const p = (t: number, rr: number, xx = X): V3 => [xx, Math.cos(t) * rr, Math.sin(t) * rr];
      g.quad(p(t0, r * 0.76), p(t1, r * 0.76), p(t1, r * 0.83), p(t0, r * 0.83), (k % 11) < 8 ? ROLE.ACC2 : ROLE.TYRE, o);
      g.tri(p(0, 0, X - side * 0.05), p(t0, r * 0.6), p(t1, r * 0.6), k % 11 === 0 ? B : K, o); }
    g.pop();
  };
  wheel(PART.FR, 0.8, 0, 0.31, 0.36); wheel(PART.FL, -0.8, 0, 0.31, 0.36); wheel(PART.RR, 0.77, 3.5, 0.42, 0.365); wheel(PART.RL, -0.77, 3.5, 0.42, 0.365);
  for (const x of [1, -1]) {
    const arm = (a: V3, b: V3) => g.tube([a, b], 0.016, K, 4, o);
    arm([x * 0.16, 0.44, Z(-0.2)], [x * 0.7, 0.46, Z(0)]); arm([x * 0.2, 0.46, Z(0.38)], [x * 0.7, 0.46, Z(0)]); arm([x * 0.15, 0.22, Z(-0.2)], [x * 0.7, 0.24, Z(0)]); arm([x * 0.2, 0.2, Z(0.42)], [x * 0.7, 0.24, Z(0)]); arm([x * 0.2, 0.5, Z(0.12)], [x * 0.68, 0.27, Z(0)]);
    arm([x * 0.15, 0.45, Z(3.1)], [x * 0.62, 0.48, Z(3.5)]); arm([x * 0.1, 0.42, Z(3.85)], [x * 0.62, 0.48, Z(3.5)]); arm([x * 0.15, 0.2, Z(3.1)], [x * 0.62, 0.22, Z(3.5)]); arm([x * 0.1, 0.22, Z(3.85)], [x * 0.62, 0.22, Z(3.5)]);
  }
  return g.build()[0].geometry;
}
