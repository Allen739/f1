// Scenery for the stadium and airfield venues. Port Maren keeps its own hand-built harbour town in city.ts.
import { clamp, lerp, rng, smooth } from '../core/maths.ts';
import type { Circuit } from '../track/circuit.ts';
import { Builder, type V3 } from './builder.ts';
import type { City, Fan } from './city.ts';
import { cypressTree, hedge, hills, palmTree, planting, stonePine, tree, tuft } from './flora.ts';
import { frontage } from './grandstand.ts';
import { LETTER_ROWS } from './lettering.ts';
import { airship, parkedCar, weekend } from './paddock.ts';
import { FLAG, ROLE as R } from './roles.ts';
import { FLOOD, layTrack, signUV, SODIUM, type Dress, type Lamp } from './trackside.ts';

const boardUV = (i: number): [number, number][] => {
  const a = 1 - (i + 1) / LETTER_ROWS,
    b = 1 - i / LETTER_ROWS;
  return [
    [0, a],
    [0.25, a],
    [0.25, b],
    [0, b],
  ];
};

type Sample = { s: number; x: number; y: number; h: number; tx: number; ty: number; k: number };

/** Shared circuit dressing: road, kerbs, barriers, sponsor boards, braking boards, start gantry and grid. */
function trackKit(circuit: Circuit, g: Builder, r: () => number, fans: Fan[], lights: Lamp[], dress: Dress) {
  const NS = circuit.n,
    HALF = circuit.half,
    WALL = circuit.wall,
    D = circuit.step,
    glow = { flag: FLAG.GLOW };
  const S: Sample[] = Array.from({ length: NS }, (_, i) => ({
    s: i * D,
    x: circuit.x[i],
    y: circuit.y[i],
    h: circuit.h[i],
    tx: circuit.tx[i],
    ty: circuit.ty[i],
    k: circuit.k[i],
  }));
  const COARSE = Array.from({ length: Math.ceil(NS / 10) }, (_, i) => i * 10);
  function nearest(x: number, y: number) {
    let best = 1e18,
      at = S[0];
    const d2 = (i: number) => (S[i].x - x) ** 2 + (S[i].y - y) ** 2;
    let c = 1e18;
    for (const i of COARSE) c = Math.min(c, d2(i));
    const lim = (Math.sqrt(c) + 11) ** 2;
    for (const i of COARSE) {
      if (d2(i) > lim) continue;
      for (let o = -5; o <= 5; o++) {
        const j = (i + o + NS) % NS,
          d = d2(j);
        if (d < best) {
          best = d;
          at = S[j];
        }
      }
    }
    return { d: Math.sqrt(best), p: at, i: Math.round(at.s / D) % NS };
  }
  const P = (i: number, off: number, up = 0): V3 => {
    const p = S[((i % NS) + NS) % NS];
    return [p.x - p.ty * off, p.h + up, -(p.y + p.tx * off)];
  };
  const addFan = (
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    near = false,
    spread = 0.45,
    dress?: number,
  ) => {
    const shirt =
        dress ??
        [R.WALL1, R.WALL2, R.WALL3, R.HULL, R.ACC1, R.ACC2, R.ACC3, R.CARBON, R.HULL][Math.floor(r() * 9)],
      skin = [R.SKIN, R.TRUNK, R.SKIN, R.STONE][Math.floor(r() * 4)];
    fans.push({
      x,
      y,
      z,
      shirt,
      skin,
      tall: 0.94 + r() * 0.16,
      turn: Math.atan2(dx, dz) + (r() - 0.5) * spread,
      wave: r() < (near ? 0.22 : 0.12),
    });
  };
  function flagAt(
    x: number,
    y: number,
    z: number,
    h: number,
    role: number,
    ph = 0,
    ry = 0,
    w = 2.4,
    tall = 1.5,
  ) {
    g.at(x, y, z, ry);
    g.box(0, 0, 0, 0.09, h, 0.09, R.LIGHTMETAL);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const t0 = i / n,
        t1 = (i + 1) / n;
      g.quad([t0 * w, h - tall, 0], [t1 * w, h - tall, 0], [t1 * w, h, 0], [t0 * w, h, 0], role, {
        layer: 'flag',
        seed: ph / 6.3,
        uv: [
          [t0, 0],
          [t1, 0],
          [t1, 1],
          [t0, 1],
        ],
      });
    }
    g.pop();
  }
  layTrack(circuit, g, lights, dress);
  // ---- braking boards from the sharpest corners: 100 m and 50 m before each selected stop
  {
    const peaks: { i: number; k: number }[] = [];
    for (let i = 0; i < NS; i++) {
      const k = Math.abs(circuit.k[i]);
      if (k < 1 / 75) continue;
      let max = true;
      for (let j = 1; j <= 12; j++)
        if (Math.abs(circuit.k[(i + j) % NS]) > k || Math.abs(circuit.k[(i - j + NS) % NS]) > k) {
          max = false;
          break;
        }
      if (max) peaks.push({ i, k: circuit.k[i] });
    }
    peaks.sort((a, b) => Math.abs(b.k) - Math.abs(a.k));
    const chosen: typeof peaks = [];
    const minGap = 170 / D;
    for (const p of peaks) {
      if (chosen.length >= 6) break;
      if (chosen.every((q) => Math.abs(q.i - p.i) > minGap && NS - Math.abs(q.i - p.i) > minGap))
        chosen.push(p);
    }
    for (const p of chosen) {
      const side = p.k > 0 ? -1 : 1,
        off = side * (WALL + 1.9),
        W = 1.2,
        low = 1.14,
        high = 2.36;
      for (const [back, row] of [
        [50, 17],
        [100, 16],
      ] as const) {
        const i = ((Math.round((p.i * D - back) / D) % NS) + NS) % NS;
        g.quad(P(i, off + W, low), P(i, off - W, low), P(i, off - W, high), P(i, off + W, high), R.ACC2, {
          layer: 'sign',
          role2: R.CARBON,
          uv: boardUV(row),
        });
        for (const q of [-0.82, 0.82]) {
          const b = P(i, off + q, 0.4);
          g.box(b[0], b[1], b[2], 0.09, 1.5, 0.09, R.METAL);
        }
      }
    }
  }
  // ---- start gantry, chequer, grid boxes, positioned from the circuit's own start sample
  {
    const p0 = S[0],
      ox = p0.x,
      oy = p0.h,
      oz = -p0.y,
      ry = Math.atan2(p0.ty, p0.tx),
      span = HALF + 3.6;
    g.at(ox, oy, oz, ry);
    for (let a = -1; a <= 1; a++)
      for (let b = 0; b < 2 * HALF; b++) {
        const z = -HALF + b;
        g.quad(
          [a, 0.025, z],
          [a + 1, 0.025, z],
          [a + 1, 0.025, z + 1],
          [a, 0.025, z + 1],
          (a + b + 100) % 2 ? R.PAINT : R.CARBON,
        );
      }
    for (let k = 0; k < 8; k++) {
      const x = -(12 + k * 9),
        z = k % 2 ? 3 : -3;
      g.box(x, 0.01, z, 0.16, 0.012, 3.2, R.PAINT);
      for (const q of [-1.6, 1.6]) g.box(x - 0.7, 0.01, z + q, 1.4, 0.012, 0.16, R.PAINT);
    }
    for (const z of [-span, span]) for (const x of [-0.8, 0.8]) g.box(x, -0.3, z, 0.35, 8.6, 0.35, R.METAL);
    g.box(0, 6.6, 0, 1.9, 1.9, span * 2 + 0.4, R.ACC1);
    g.box(0, 8.5, 0, 2.1, 0.22, span * 2 + 0.6, R.HULL);
    g.quad(
      [0.98, 6.7, span - 3.5],
      [0.98, 6.7, -(span - 3.5)],
      [0.98, 8.45, -(span - 3.5)],
      [0.98, 8.45, span - 3.5],
      R.ACC1,
      { layer: 'sign', role2: R.HULL, uv: signUV(5) },
    );
    g.quad(
      [-1.01, 6.7, -(span - 3.5)],
      [-1.01, 6.7, span - 3.5],
      [-1.01, 8.45, span - 3.5],
      [-1.01, 8.45, -(span - 3.5)],
      R.ACC1,
      { layer: 'sign', role2: R.HULL, uv: signUV(0) },
    );
    for (let k = -2; k <= 2; k++) {
      g.box(0.9, 5.5, k * 1.15, 0.35, 1.1, 0.85, R.CARBON);
      for (const v of [0.28, 0.76]) g.box(1.1, 5.5 + v - 0.16, k * 1.15, 0.05, 0.32, 0.36, R.ACC1, glow);
    }
    for (const [z, role, ph] of [
      [-span + 1.2, R.ACC2, 0.3],
      [span - 1.2, R.HULL, 1.3],
      [-span + 5.8, R.ACC3, 2],
      [span - 5.8, R.ACC2, 2.6],
    ] as const)
      flagAt(0, 8.7, z, 4.2, role, ph);
    g.pop();
  }
  /** The closest place to (x, y) where something `radius` metres across stands clear of the walls. */
  function clearOfRoad(x: number, y: number, radius: number): [number, number] {
    for (let k = 0; k < 6; k++) {
      const { d, p } = nearest(x, y),
        need = WALL + 1.2 + radius;
      if (d >= need) break;
      const side = (y - p.y) * p.tx - (x - p.x) * p.ty >= 0 ? 1 : -1;
      x += -p.ty * side * (need - d + 0.1);
      y += p.tx * side * (need - d + 0.1);
    }
    return [x, y];
  }
  return { NS, HALF, WALL, D, S, P, nearest, clearOfRoad, addFan, flagAt, glow };
}

/** Estadio Sol: a football ground inside a fast park circuit, ringed by plazas, parking and city blocks. */
export function buildStadium(circuit: Circuit): City {
  const g = new Builder(130),
    farG = new Builder(),
    r = rng(29),
    fans: Fan[] = [],
    lights: Lamp[] = [],
    calm = (i: number) => Math.abs(circuit.k[i]) < 0.009;
  const kit = trackKit(circuit, g, r, fans, lights, {
    apron: { role: R.ACC3, ink: R.HULL, straight: 0, corner: 1, cornerRole: R.ACC1, cornerInk: R.HULL },
    band: R.ACC1,
    pads: [R.ACC1, R.HULL],
    wire: () => true,
    boards: (i) => calm(i) && i % 24 < 16 && i > 8,
    masts: 40,
    mast: () => true,
    signs: [
      [0, R.ACC1, R.HULL],
      [5, R.CARBON, R.HULL],
      [1, R.HULL, R.ACC3],
      [6, R.ACC2, R.CARBON],
      [2, R.ACC3, R.HULL],
      [7, R.HULL, R.CARBON],
      [3, R.CARBON, R.ACC2],
      [4, R.HULL, R.ACC1],
    ],
  });
  const { NS, WALL, D, P, nearest, addFan, flagAt, glow } = kit;
  const BASE = 5.2,
    cx = -20,
    cy = -55;
  const wob = (x: number, y: number) =>
    Math.sin(x * 0.021 + y * 0.019) * 0.5 + Math.sin(x * 0.011 - y * 0.033 + 1.7) * 0.5;
  function inStadium(x: number, y: number) {
    return Math.abs(x - cx) < 150 && Math.abs(y - cy) < 112;
  }
  function groundH(x: number, y: number) {
    const n = nearest(x, y),
      t = smooth(32, 84, n.d);
    const base = inStadium(x, y)
      ? BASE
      : BASE + wob(x, y) * 1.2 + smooth(220, 700, Math.hypot(x + 20, y + 55)) * 10;
    return lerp(n.p.h - 0.3, base, t) - 0.05;
  }
  // ---- ground
  {
    const step = 20,
      x0 = -760,
      z0 = -760,
      n = 76;
    const hh = (i: number, j: number) => groundH(x0 + i * step, z0 + j * step);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const X = x0 + i * step,
          Y = z0 + j * step,
          a = hh(i, j),
          b = hh(i + 1, j),
          c = hh(i + 1, j + 1),
          d = hh(i, j + 1);
        const dx = (b + c - a - d) * 0.5,
          dz = (d + c - a - b) * 0.5,
          l = Math.hypot(dx, step, dz);
        const nr: V3 = [-dx / l, step / l, -dz / l];
        const role = Math.abs(X + 10 - cx) < 142 && Math.abs(Y + 10 - cy) < 106 ? R.QUAY : R.GRASS;
        g.quad([X, a, -Y], [X + step, b, -Y], [X + step, c, -Y - step], [X, d, -Y - step], role, {}, [
          nr,
          nr,
          nr,
          nr,
        ]);
      }
    // outer parkland skirt to meet the horizon
    for (const [x, z, w, d] of [
      [0, -3600, 8000, 2840],
      [0, 3600, 8000, 2840],
      [-3800, 0, 2840, 1520],
      [3800, 0, 2840, 1520],
    ])
      farG.quad(
        [x - w / 2, 1.5, z - d / 2],
        [x + w / 2, 1.5, z - d / 2],
        [x + w / 2, 1.5, z + d / 2],
        [x - w / 2, 1.5, z + d / 2],
        R.GRASS,
        { flag: FLAG.FAR },
      );
  }
  // floodlight masts around the circuit and stadium
  for (const [x, y, h] of [
    [-330, -140, 27],
    [330, -140, 27],
    [-320, 160, 27],
    [300, 170, 27],
    [cx - 128, cy + 90, 24],
    [cx + 128, cy + 90, 24],
  ].map(([a, b, tall]) => [...kit.clearOfRoad(a, b, 5), tall])) {
    const b = groundH(x, y);
    g.at(x, b, -y);
    g.box(0, 0, 0, 5.2, 1.2, 5.2, R.CONCRETE);
    g.tube(
      [
        [0, 1.2, 0],
        [0, h * 0.55, 0],
        [0, h, 0],
      ],
      0.42,
      R.METAL,
      6,
    );
    g.box(0, h, 0, 8.4, 4.4, 1.0, R.CARBON);
    g.box(0, h - 0.25, 0.54, 7.8, 3.8, 0.16, R.LAMP, glow);
    for (let q = -3; q <= 3; q++) g.box(q * 1.05, h - 0.3, 0.66, 0.16, 3.5, 0.12, R.METAL);
    flagAt(0, h + 4.4, 0, 3.4, R.ACC1, x, 0.4, 2.6, 1.6);
    g.pop();
  }

  // ---- the stadium bowl at the centre of the park
  {
    const bx = cx,
      by = cy,
      byWorld = BASE;
    const halfW = 122,
      halfD = 88; // outer footprint
    // plinth and steps
    g.box(bx, byWorld - 0.5, -by, halfW * 2 + 16, 0.8, halfD * 2 + 14, R.STONE, { aoBase: 0.82 });
    g.box(bx, byWorld + 0.25, -by, halfW * 2 + 6, 0.32, halfD * 2 + 4, R.CONCRETE);
    g.at(bx, byWorld + 0.45, -by);
    // pitch, mown stripes, markings and goals
    for (let s = 0; s < 12; s++)
      g.quad(
        [-53 + s * (106 / 12), 0.12, -34],
        [-53 + (s + 1) * (106 / 12), 0.12, -34],
        [-53 + (s + 1) * (106 / 12), 0.12, 34],
        [-53 + s * (106 / 12), 0.12, 34],
        s % 2 ? R.TREE : R.TREE2,
        { ao: 0.98 },
      );
    const line = (x: number, z: number, w: number, d: number) => g.box(x, 0.16, z, w, 0.025, d, R.PAINT);
    for (const [x, z, w, d] of [
      [0, -33.5, 106, 0.22],
      [0, 33.5, 106, 0.22],
      [-52.8, 0, 0.22, 68],
      [52.8, 0, 0.22, 68],
      [0, 0, 0.22, 68],
    ] as const)
      line(x, z, w, d);
    for (const s of [-1, 1]) {
      line(s * 41, 0, 0.22, 40.4);
      line(s * 41, -20.2, 24, 0.22);
      line(s * 41, 20.2, 24, 0.22);
      line(s * 19, 0, 0.22, 18.4);
      line(s * 19, -9.2, 5, 0.22);
      line(s * 19, 9.2, 5, 0.22);
      // goal frame and net suggestion
      for (const z of [-3.7, 3.7]) g.box(s * 54.5, 0.03, z, 0.22, 2.8, 0.22, R.HULL);
      g.box(s * 54.5, 2.72, 0, 0.22, 0.22, 7.6, R.HULL);
      for (let q = -6; q <= 6; q++) g.box(s * 55.6, 0.03, q * 0.55, 0.035, 2.35, 0.035, R.LIGHTMETAL);
      for (let q = 1; q <= 5; q++) g.box(s * 55.6, q * 0.42, 0, 0.035, 0.035, 7.4, R.LIGHTMETAL);
    }
    // centre circle and penalty arcs as short straight segments
    for (let q = 0; q < 24; q++) {
      const a0 = (q / 24) * Math.PI * 2,
        a1 = ((q + 1) / 24) * Math.PI * 2;
      g.quad(
        [Math.cos(a0) * 9.15 - 0.12, 0.185, Math.sin(a0) * 9.15],
        [Math.cos(a0) * 9.15 + 0.12, 0.185, Math.sin(a0) * 9.15],
        [Math.cos(a1) * 9.15 + 0.12, 0.185, Math.sin(a1) * 9.15],
        [Math.cos(a1) * 9.15 - 0.12, 0.185, Math.sin(a1) * 9.15],
        R.PAINT,
      );
    }
    // corner flags
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        flagAt(
          sx * 53,
          0.15,
          sz * 34.4,
          2.6,
          sx * sz > 0 ? R.ACC2 : R.ACC1,
          sx + sz,
          sx > 0 ? -Math.PI / 2 : Math.PI / 2,
          1.1,
          0.65,
        );
    // four tiered stands, built in local frames whose +Z points away from the pitch
    const stand = (ox: number, oz: number, ry: number, len: number, rows: number, seedRole: number) => {
      g.at(ox, 0.45, oz, ry);
      const inner = 0.4,
        depth = 0.95,
        rise = 0.72;
      g.box(0, -0.4, inner + 0.25, len + 2, 1.1, 0.5, R.HULL);
      for (let k = 0; k < rows; k++) {
        const zz = inner + 0.5 + k * depth,
          yy = 0.55 + k * rise;
        const seat = k < 5 ? R.ACC1 : k < 11 ? R.HULL : R.ACC3;
        g.box(0, yy - rise, zz, len, rise, depth, k % 2 ? R.CONCRETE : R.LIGHTMETAL, { aoBase: 0.78 });
        g.box(0, yy, zz - 0.08, len - 0.5, 0.09, 0.42, seat, { ao: 0.96 });
        const step = 0.66,
          n = Math.floor((len - 1) / step);
        for (let q = 0; q < n; q++)
          if (r() < 0.84) {
            const lx = -len / 2 + 0.55 + q * step + r() * 0.16,
              lz = zz + 0.08;
            const wx = ox + lx * Math.cos(ry) + lz * Math.sin(ry),
              wz = oz - lx * Math.sin(ry) + lz * Math.cos(ry);
            addFan(wx, 0.45 + yy + 0.04, wz, -Math.sin(ry), -Math.cos(ry), false, 0.32);
          }
      }
      const zBack = inner + 0.5 + rows * depth,
        top = 0.55 + rows * rise;
      // steep upper tier and cantilever roof
      for (let k = 0; k < 8; k++) {
        const zz = zBack + k * 0.75,
          yy = top + 0.2 + k * 0.62;
        g.box(0, yy - 0.62, zz, len, 0.62, 0.75, R.CONCRETE, { aoBase: 0.8 });
        g.box(0, yy, zz - 0.02, len - 0.5, 0.09, 0.42, seedRole, { ao: 0.96 });
      }
      const roofY = top + 8.4,
        back = zBack + 6.6;
      // the shell: a glass concourse, coloured panels above it, and steel fins that lean out to carry the roof
      g.box(0, -0.5, back + 0.45, len + 3.5, roofY + 0.5, 0.6, R.CONCRETE, { aoBase: 0.7 });
      g.box(0, 4.2, back + 0.8, len + 2, 5.2, 0.2, R.GLASS);
      for (const yy of [4.1, 6.8, 9.4]) g.box(0, yy, back + 0.95, len + 2.4, 0.22, 0.5, R.LIGHTMETAL);
      const bays = Math.round(len / 5.6),
        bw = len / bays;
      for (let k = 0; k < bays; k++) {
        const lx = -len / 2 + (k + 0.5) * bw,
          tint = [seedRole, R.HULL, R.LIGHTMETAL, R.HULL][(k * 7 + (k >> 2)) % 4];
        g.quad(
          [lx - bw * 0.46, 9.8, back + 0.9],
          [lx + bw * 0.46, 9.8, back + 0.9],
          [lx + bw * 0.46, roofY - 0.6, back + 2.1],
          [lx - bw * 0.46, roofY - 0.6, back + 2.1],
          tint,
          { ao: [0.75, 0.75, 1, 1] },
        );
      }
      for (let k = 0; k <= bays; k++) {
        const lx = -len / 2 + k * bw;
        for (const e of [-0.12, 0.12])
          g.quad(
            [lx + e, -0.4, back + 0.8],
            [lx + e, -0.4, back + 1.9],
            [lx + e, roofY + 1.6, back + 4.2],
            [lx + e, roofY + 1.2, back + 0.8],
            R.HULL,
          );
        g.quad(
          [lx - 0.12, -0.4, back + 1.9],
          [lx + 0.12, -0.4, back + 1.9],
          [lx + 0.12, roofY + 1.6, back + 4.2],
          [lx - 0.12, roofY + 1.6, back + 4.2],
          R.HULL,
        );
        g.quad(
          [lx - 0.05, 0.6, back + 1.96 + 0.1],
          [lx + 0.05, 0.6, back + 2.06],
          [lx + 0.05, roofY + 1.4, back + 4.24],
          [lx - 0.05, roofY + 1.4, back + 4.24],
          R.LAMP,
          glow,
        );
      }
      g.quad(
        [-len / 2 - 2, roofY + 0.55, back + 0.1],
        [len / 2 + 2, roofY + 0.55, back + 0.1],
        [len / 2 + 2, roofY + 1.1, -0.5],
        [-len / 2 - 2, roofY + 1.1, -0.5],
        R.HULL,
      );
      g.quad(
        [-len / 2 - 2, roofY + 0.1, back + 0.1],
        [len / 2 + 2, roofY + 0.1, back + 0.1],
        [len / 2 + 2, roofY + 0.85, -0.5],
        [-len / 2 - 2, roofY + 0.85, -0.5],
        R.ACC1,
      );
      g.quad(
        [-len / 2 - 2, roofY + 0.85, -0.5],
        [len / 2 + 2, roofY + 0.85, -0.5],
        [len / 2 + 2, roofY + 1.25, -0.5],
        [-len / 2 - 2, roofY + 1.25, -0.5],
        R.ACC2,
      );
      for (let lx = -len / 2 + 1; lx <= len / 2 - 1; lx += len / 8) {
        g.box(lx, 0, back - 0.4, 0.38, roofY, 0.38, R.METAL);
        g.box(lx, 0, -0.2, 0.26, roofY + 0.8, 0.26, R.METAL);
      }
      // floodlight strip under the roof edge
      g.box(0, roofY - 0.02, -0.1, len - 3, 0.18, 0.5, R.LAMP, glow);
      // exterior stair towers and turnstiles
      for (const lx of [-len / 2 - 1.2, len / 2 + 1.2]) {
        g.box(lx, -0.4, back - 5, 2.3, roofY + 1, 4.2, R.WALL3, {
          layer: 'facade',
          seed: 0.52,
          aoBase: 0.78,
        });
        g.box(lx, roofY + 0.6, back - 5, 2.8, 0.35, 4.8, R.ROOF2);
      }
      for (let lx = -len / 2 + 3; lx < len / 2 - 2; lx += 8.5) {
        g.box(lx, 0, back + 0.85, 3.2, 2.6, 0.3, R.CARBON);
        g.box(lx, 2.65, back + 0.95, 3.5, 0.18, 0.5, R.ACC2);
        g.box(lx, 2.83, back + 0.9, 4.2, 0.55, 0.12, R.ACC1);
      }
      g.pop();
    };
    // north and south stands, east and west stands (local +Z points out of the bowl)
    stand(0, -40, Math.PI, 112, 16, R.ACC1);
    stand(0, 40, 0, 112, 16, R.ACC1);
    stand(60, 0, Math.PI / 2, 76, 16, R.ACC3);
    stand(-60, 0, -Math.PI / 2, 76, 16, R.ACC3);
    // big scoreboard above the north stand, readable from the south side of the ground
    g.at(0, 0.45, 41.5);
    g.box(0, 27.5, 0.2, 42, 9.2, 1.1, R.CARBON);
    g.box(0, 27.3, 0.82, 39.5, 7.4, 0.12, R.ACC1);
    g.quad([-15, 28.5, 0.9], [15, 28.5, 0.9], [15, 33.2, 0.9], [-15, 33.2, 0.9], R.ACC1, {
      layer: 'sign',
      role2: R.HULL,
      uv: signUV(5),
    });
    for (const xx of [-18, 18]) g.box(xx, 0, 0.8, 0.7, 36, 0.7, R.METAL);
    g.pop();
    g.pop();
    // perimeter plaza, club shop and ticket pavilions
    const plaza = (x: number, y: number, w: number, d: number, role = R.STONE) =>
      g.quad(
        [x - w / 2, BASE + 0.2, -y - d / 2],
        [x + w / 2, BASE + 0.2, -y - d / 2],
        [x + w / 2, BASE + 0.2, -y + d / 2],
        [x - w / 2, BASE + 0.2, -y + d / 2],
        role,
      );
    plaza(cx, cy + 118, 160, 20);
    plaza(cx, cy - 118, 160, 20);
    plaza(cx - 140, cy, 24, 150);
    plaza(cx + 140, cy, 24, 150);
    // club megastore facing the south plaza
    g.at(cx + 92, BASE, -(cy - 122), Math.PI);
    g.box(0, 0, 0, 28, 8.2, 12, R.WALL3, { layer: 'facade', seed: 0.48, aoBase: 0.78 });
    g.box(0, 8.2, 0, 29, 0.6, 13, R.ROOF2);
    g.fine(() => frontage(g, 20, 8.2, 0.48));
    g.pop();
    for (const [x, y, rot] of [
      [cx - 100, cy - 120, 0],
      [cx - 74, cy - 120, 0],
      [cx + 60, cy - 120, 0],
      [cx - 142, cy + 40, Math.PI / 2],
      [cx + 142, cy - 30, -Math.PI / 2],
    ] as const) {
      g.at(x, BASE, -y, rot);
      g.box(0, 0, 0, 5.2, 3.1, 4, R.WALL1, { layer: 'facade', seed: (x * 0.01 + y * 0.02) % 1, aoBase: 0.8 });
      g.quad([-3, 3.1, 2.3], [3, 3.1, 2.3], [3, 3.85, 0], [-3, 3.85, 0], R.ACC1);
      g.quad([3, 3.1, -2.3], [-3, 3.1, -2.3], [-3, 3.85, 0], [3, 3.85, 0], R.ACC1);
      g.box(0, 1.2, 2.02, 3.4, 1.25, 0.08, R.GLASS);
      g.box(0, 2.45, 2.08, 3.9, 0.36, 0.12, R.ACC2, glow);
      g.pop();
    }
  }

  // ---- parking lots, team trucks and plaza trees
  {
    const lots: [number, number, number, number][] = [
      [112, 106, 150, 58],
      [-170, 70, 70, 128],
      [165, -182, 160, 54],
    ];
    for (const [x, y, w, d] of lots) {
      const nd = nearest(x, y).d;
      if (nd < Math.max(w, d) * 0.55) continue;
      const deck =
        Math.max(...[-0.5, 0, 0.5].flatMap((a) => [-0.5, 0, 0.5].map((b) => groundH(x + a * w, y + b * d)))) +
        0.2;
      g.box(x, deck - 4, -y, w, 4, d, R.CONCRETE, { top: R.CARBON, ao: 0.96 });
      for (let q = -w / 2 + 4; q < w / 2 - 4; q += 4.2) g.box(x + q, deck, -y, 0.09, 0.015, d - 5, R.PAINT);
      for (let q = 0; q < Math.floor(w / 14); q++)
        for (let row = 0; row < 2; row++)
          if (r() < 0.74) {
            const px = x - w / 2 + 8 + q * 12 + r() * 1.2,
              py = y - d * 0.27 + row * d * 0.5;
            const role = [R.ACC1, R.ACC2, R.ACC3, R.HULL, R.CARBON, R.WALL4][Math.floor(r() * 6)],
              gy = deck;
            parkedCar(g, px, gy, -py, row ? 0 : Math.PI, role);
          }
    }
    // team transporters lined up behind the paddock
    for (let k = 0; k < 7; k++) {
      const x = -150 + k * 24,
        y = -238;
      g.at(x, BASE, -y, 0.08 * ((k % 3) - 1));
      g.box(0, 0.6, 0, 2.8, 3.6, 13, k % 2 ? R.HULL : R.WALL2, { aoBase: 0.8 });
      g.box(0, 4.2, 0, 2.9, 0.35, 13.2, [R.ACC1, R.ACC2, R.ACC3][k % 3]);
      g.box(0, 4.55, -2, 2.2, 0.35, 5, R.METAL);
      g.quad([1.42, 1.3, 4.8], [1.42, 1.3, -4.8], [1.42, 3.9, -4.8], [1.42, 3.9, 4.8], R.HULL, {
        layer: 'sign',
        role2: R.CARBON,
        uv: signUV(5),
      });
      g.quad([-1.42, 1.3, -4.8], [-1.42, 1.3, 4.8], [-1.42, 3.9, 4.8], [-1.42, 3.9, -4.8], R.HULL, {
        layer: 'sign',
        role2: R.CARBON,
        uv: signUV(6),
      });
      for (const z of [-4.2, 4.1]) for (const q of [-1.35, 1.35]) g.box(q, 0, z, 0.45, 0.95, 0.95, R.TYRE);
      g.pop();
    }
    // a park all round it
    const pk = rng(59);
    for (let k = 0; k < 230; k++) {
      const a = pk() * Math.PI * 2,
        d = 1.12 + pk() * 0.75,
        x = cx + Math.cos(a) * 158 * d,
        y = cy + Math.sin(a) * 124 * d;
      if (nearest(x, y).d < WALL + 26 || inStadium(x, y)) continue;
      const h = groundH(x, y),
        q = pk();
      if (q < 0.62) tree(g, pk, x, h, -y, 6 + pk() * 5);
      else if (q < 0.72) cypressTree(g, pk, x, h, -y, 8 + pk() * 3);
      else {
        const ang = pk() * 3.14,
          ex = Math.cos(ang) * 2.6,
          ey = Math.sin(ang) * 2.6;
        hedge(g, pk, [x - ex, h, -y + ey], [x + ex, h, -y - ey], 1.2);
      }
    }
    // palms around the plazas
    const tp = rng(43);
    for (let k = 0; k < 42; k++) {
      const a = (k / 42) * Math.PI * 2,
        rx = 148 + tp() * 4,
        rz = 116 + tp() * 4;
      const x = cx + Math.cos(a) * rx,
        y = cy + Math.sin(a) * rz;
      if (nearest(x, y).d < WALL + 3) continue;
      palmTree(g, tp, x, groundH(x, y), -y, 7 + tp() * 2.2);
    }
  }

  // ---- the race weekend: pit building, grandstands, bridges, screens and marshals
  const event = weekend({
    circuit,
    g,
    r: rng(17),
    crowd: addFan,
    lamps: lights,
    flag: flagAt,
    nearest,
    ground: groundH,
    stands: 11,
    name: 5,
    bridges: 3,
    bays: 12,
    seats: [
      [R.ACC1, R.HULL],
      [R.ACC2, R.CARBON],
      [R.ACC3, R.HULL],
    ],
  });
  // the ground lit for the evening: the pitch from the roofs, warm lamps round the outside
  for (const x of [-40, 0, 40])
    for (const y of [-22, 22])
      lights.push({
        x: cx + x,
        y: BASE + 22,
        z: -(cy + y),
        colour: FLOOD,
        power: 2.1,
        reach: 24,
        height: 22,
      });
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2,
      x = cx + clamp(Math.cos(a) * 1.5, -1, 1) * 132,
      y = cy + clamp(Math.sin(a) * 1.5, -1, 1) * 98;
    lights.push({ x, y: BASE + 6, z: -y, colour: k % 2 ? SODIUM : FLOOD, power: 1.5, reach: 10, height: 6 });
  }
  airship(g, 40, 96, 120, -0.4, R.ACC3);
  const lots: [number, number, number][] = [];

  // ---- surrounding city blocks and tree-lined avenues
  {
    const walls = [R.WALL1, R.WALL2, R.WALL3, R.WALL4];
    function block(x: number, y: number, w: number, d: number, h: number, seed: number, rot = 0) {
      const gy =
        Math.min(
          groundH(x - w / 2, y - d / 2),
          groundH(x + w / 2, y - d / 2),
          groundH(x - w / 2, y + d / 2),
          groundH(x + w / 2, y + d / 2),
        ) - 0.4;
      const wall = walls[Math.floor(seed * 97) % 4],
        roof = (seed * 31) % 1 < 0.7 ? R.ROOF : R.ROOF2;
      g.at(x, gy, -y, rot);
      g.box(0, 0, 0, w + 0.25, 0.6, d + 0.25, R.CONCRETE, { aoBase: 0.82 });
      g.box(0, 0.5, 0, w, h, d, wall, { layer: 'facade', seed, aoBase: 0.74, noTop: true });
      g.box(0, h + 0.4, 0, w + 0.5, 0.38, d + 0.5, R.LIGHTMETAL, { top: roof, seed, ao: 0.96 });
      g.box(0, h + 0.75, 0, w * 0.62, 1.9, d * 0.56, wall, { ao: 0.9, top: R.LIGHTMETAL });
      const nd = nearest(x, y);
      if (nd.d < 52) {
        const dx = nd.p.x - x,
          dz = y - nd.p.y,
          side = Math.abs(dx) > Math.abs(dz),
          face = side ? (Math.sign(dx) * Math.PI) / 2 : dz > 0 ? 0 : Math.PI;
        g.at(0, 0.5, 0, face);
        g.at(0, 0, (side ? w : d) / 2);
        g.fine(() => frontage(g, side ? d : w, h, seed));
        g.pop();
        g.pop();
      }
      if (seed > 0.55) {
        for (const [sx, sz] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ])
          g.box(sx * w * 0.3, h + 2.6, sz * d * 0.22, 0.11, 4.2, 0.11, R.METAL);
      }
      g.pop();
    }
    const seedR = rng(61);
    for (let gy = -500; gy <= 470; gy += 62)
      for (let gx = -600; gx <= 580; gx += 68) {
        if (Math.hypot(gx - cx, gy - cy) < 210) continue;
        const w = 24 + seedR() * 20,
          d = 16 + seedR() * 12,
          h = 10 + Math.floor(seedR() * 5) * 3.4,
          seed = seedR(),
          jx = gx + (seedR() - 0.5) * 14,
          jy = gy + (seedR() - 0.5) * 12;
        if (nearest(jx, jy).d < Math.max(w, d) * 0.72 + WALL + 8) continue;
        if (Math.hypot(jx - cx, jy - cy) < 200 || event.taken(jx, jy, Math.max(w, d) * 0.6 + 2)) continue;
        lots.push([jx, jy, Math.max(w, d) / 2 + 2]);
        for (const e of [-1, 1]) {
          const lx = jx + e * (w / 2 + 5),
            ly = jy - d / 2 - 5,
            b = groundH(lx, ly);
          if (nearest(lx, ly).d < WALL + 6) continue;
          g.tube(
            [
              [lx, b, -ly],
              [lx, b + 6.6, -ly],
              [lx - e * 1.4, b + 7, -ly],
            ],
            0.08,
            R.METAL,
            5,
          );
          g.box(lx - e * 1.6, b + 6.86, -ly, 0.8, 0.12, 0.3, R.LAMP, glow);
          lights.push({ x: lx - e * 1.6, y: b + 7, z: -ly, colour: SODIUM, power: 1, reach: 11, height: 7 });
        }
        block(jx, jy, w, d, h, seed, (seedR() - 0.5) * 0.12);
      }
    // hills with pale city roofs on the horizon
    hills(farG, -0.4, 3.7, 760, 1650, 300, 5, R.FAR1);
    hills(farG, -0.6, 3.9, 1700, 2500, 520, 13, R.FAR2);
    hills(farG, 3.9, 5.7, 1500, 2400, 260, 21, R.FAR2);
    const ft = rng(67);
    for (let k = 0; k < 180; k++) {
      const x = -700 + ft() * 1400,
        y = 390 + ft() * 380,
        sc = 0.9 + ft() * 0.9;
      farG.box(
        x,
        groundH(x, y) - 1,
        -y,
        8 * sc,
        (7 + ft() * 8) * sc,
        8 * sc,
        ft() < 0.5 ? R.WALL2 : R.WALL3,
        { flag: FLAG.FAR },
      );
      farG.box(
        x,
        groundH(x, y) - 1 + (7 + ft() * 8) * sc,
        -y,
        6.4 * sc,
        1.6 * sc,
        6.4 * sc,
        ft() < 0.6 ? R.ROOF : R.ROOF2,
        { flag: FLAG.FAR },
      );
    }
  }
  // ---- park trees, clipped hedges and long grass round the lap
  {
    const v = rng(47),
      home = (x: number, y: number, m: number) =>
        lots.some(([a, b, q]) => Math.abs(a - x) < q + m && Math.abs(b - y) < q + m),
      built = g.footprint(3, groundH, ['road', 'apron', 'fence', 'flag', 'leaf']);
    planting({
      n: NS,
      step: D,
      at: (i, off) => {
        const p = P(i, off);
        return [p[0], -p[2]] as const;
      },
      nearest,
      wall: WALL,
      r: v,
      every: 6,
      from: 2.6,
      to: 40,
      rows: 4,
      open: (x, y, m) => !event.taken(x, y, m) && !home(x, y, m) && !built(x, y) && !inStadium(x, y),
      kind: (x, y, i, out) => {
        const h = groundH(x, y),
          pick = v();
        if (out < 5) {
          if (pick < 0.45) {
            tuft(g, v, x, h, -y, 0.6 + v() * 0.4);
            tuft(g, v, x + 1.1, h, -y + 0.5, 0.6);
          } else if (pick < 0.7) {
            const tx = circuit.tx[i] * 1.5,
              ty = circuit.ty[i] * 1.5;
            hedge(g, v, [x - tx, h, -y + ty], [x + tx, h, -y - ty], 1);
          }
        } else if (pick < 0.44) tree(g, v, x, h, -y, 6.5 + v() * 5.5);
        else if (pick < 0.54) palmTree(g, v, x, h, -y, 7 + v() * 2);
        else if (pick < 0.66) cypressTree(g, v, x, h, -y, 8 + v() * 4);
        else if (pick < 0.8) tuft(g, v, x, h, -y, 0.9);
      },
    });
  }
  return { near: g.build(), far: farG.build(), fans, lights };
}

/** Pinar Airfield: a coastal ex-military airbase wrapped around two runways, hangars, a control tower and fuel farm. */
export function buildAirfield(circuit: Circuit): City {
  const g = new Builder(130),
    farG = new Builder(),
    r = rng(53),
    fans: Fan[] = [],
    lights: Lamp[] = [],
    calm = (i: number) => Math.abs(circuit.k[i]) < 0.009;
  const kit = trackKit(circuit, g, r, fans, lights, {
    apron: { role: R.ROAD, ink: R.ACC2, straight: 0, corner: 3, cornerRole: R.ACC3, cornerInk: R.ACC2 },
    band: R.ACC2,
    pads: [R.ACC3, R.ACC2],
    wire: (i, side) => (Math.floor(i / 60) + (side > 0 ? 1 : 0)) % 2 === 0,
    boards: (i) => calm(i) && i % 32 < 16 && i > 8,
    masts: 44,
    mast: () => true,
    signs: [
      [0, R.ACC1, R.HULL],
      [5, R.CARBON, R.HULL],
      [1, R.HULL, R.ACC3],
      [6, R.ACC2, R.CARBON],
      [2, R.ACC3, R.HULL],
      [7, R.HULL, R.CARBON],
      [3, R.CARBON, R.ACC2],
      [4, R.HULL, R.ACC1],
    ],
  });
  const { NS, WALL, D, S, P, nearest, addFan, flagAt, glow } = kit;
  const BASE = 4.1;
  const wob = (x: number, y: number) =>
    Math.sin(x * 0.024 + y * 0.016) * 0.5 + Math.sin(x * 0.014 - y * 0.037 + 1.3) * 0.5;
  // Land is a broad coastal shelf; the sea lies south and west beyond the dunes.
  function land(x: number, y: number) {
    const west = x + 700 - wob(x, y) * 22 - Math.sin(y * 0.012) * 30;
    const east = 890 + wob(x * 0.7, y) * 18 - x;
    const south = y + 455 + wob(x, y * 1.4) * 18 + Math.sin(x * 0.01) * 24;
    const north = 490 + wob(x * 1.2, y * 0.8) * 22 - y;
    return Math.min(west, east, south, north);
  }
  function groundH(x: number, y: number) {
    const l = land(x, y);
    if (l < -12) return -7;
    const n = nearest(x, y),
      t = smooth(14, 54, n.d);
    const dune = smooth(170, 0, l) * (5.5 + 3.5 * wob(x * 1.7, y * 1.3));
    const base = BASE + wob(x, y) * 0.9 + dune + smooth(230, 380, y) * smooth(300, 600, x) * 4;
    return lerp(n.p.h - 0.3, base, t) - 0.05;
  }
  // ---- ground and coastline
  {
    const step = 20,
      x0 = -880,
      z0 = -840,
      nx = 90,
      nz = 86,
      cnt = nx + 1,
      H = new Float32Array(cnt * (nz + 1));
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) H[j * cnt + i] = groundH(x0 + i * step, z0 + j * step);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const X = x0 + i * step,
          Y = z0 + j * step,
          a = H[j * cnt + i],
          b = H[j * cnt + i + 1],
          c = H[(j + 1) * cnt + i + 1],
          d = H[(j + 1) * cnt + i];
        if (Math.max(a, b, c, d) < -6) continue;
        const dx = (b + c - a - d) * 0.5,
          dz = (d + c - a - b) * 0.5,
          l = Math.hypot(dx, step, dz),
          nr: V3 = [-dx / l, step / l, -dz / l];
        const cx = X + step / 2,
          cy = Y + step / 2,
          ld = land(cx, cy),
          role =
            ld < 95 || (nearest(cx, cy).d < 62 && Math.abs(cy + 190) > 60)
              ? R.GRASS
              : Math.abs(cx) < 450 && Math.abs(cy) < 250
                ? R.QUAY
                : wob(cx * 1.3, cy * 1.1) > 0.1
                  ? R.GRASS
                  : R.QUAY;
        g.quad([X, a, -Y], [X + step, b, -Y], [X + step, c, -Y - step], [X, d, -Y - step], role, {}, [
          nr,
          nr,
          nr,
          nr,
        ]);
      }
  }

  // ---- runways, taxiways, markings and edge lights
  const runway = (cx: number, cy: number, len: number, wid: number, ry: number) => {
    const gy = groundH(cx, cy) + 0.1;
    g.at(cx, gy, -cy, ry);
    g.box(0, -0.12, 0, wid + 4.5, 0.16, len + 8, R.STONE);
    g.box(0, -0.02, 0, wid, 0.12, len, R.CARBON, { layer: 'plain', seed: 0.65 });
    // edge lines and dashed centre line
    for (const s of [-1, 1]) g.box(s * (wid / 2 - 0.7), 0.1, 0, 0.32, 0.025, len - 2, R.PAINT);
    for (let z = -len / 2 + 12; z < len / 2 - 8; z += 22) g.box(0, 0.1, z, 0.55, 0.025, 11, R.PAINT);
    // threshold piano keys and touchdown markers at both ends
    for (const e of [-1, 1]) {
      for (let q = -3; q <= 3; q++) g.box(q * 2.6, 0.1, e * (len / 2 - 5), 1.45, 0.025, 9, R.PAINT);
      for (let q = -1; q <= 1; q += 2)
        for (const z of [e * (len / 2 - 38), e * (len / 2 - 48)])
          g.box(q * 3.6, 0.1, z, 1.5, 0.025, 5.5, R.PAINT);
      // runway designator blocks (two chunky digits)
      const zz = e * (len / 2 - 21);
      for (const dx of [-4.4, -1.2, 2.2, 5.4]) g.box(dx, 0.1, zz, 1.5, 0.025, 7.2, R.PAINT);
      g.box(-6.5, 0.1, e * (len / 2 - 22), 2.0, 0.025, 0.9, R.PAINT);
      g.box(0, 0.1, e * (len / 2 - 22), 0.9, 0.025, 8.4, R.PAINT);
      for (const s of [-1, 1])
        for (const d of [4, 12, 20, 28]) {
          const lx = s * (wid / 2 + 1.0),
            lz = e * (len / 2 - d);
          g.blob(lx, 0.12, lz, 0.18, 0.12, 0.18, d < 10 ? R.ACC3 : R.LAMP, 6, 4, glow);
        }
      // approach lighting in the grass
      for (let d = 0; d < 5; d++)
        for (const s of [-1, 1])
          g.blob(
            s * 3.5 * (d + 1) * 0.5,
            0.2,
            e * (len / 2 + 7 + d * 6),
            0.16,
            0.12,
            0.16,
            R.LAMP,
            6,
            4,
            glow,
          );
    }
    for (let z = -len / 2 + 10; z < len / 2; z += 18)
      for (const s of [-1, 1]) g.blob(s * (wid / 2 + 0.9), 0.14, z, 0.17, 0.1, 0.17, R.LAMP, 6, 4, glow);
    g.pop();
  };
  // main east-west runway and the shorter cross-field strip
  runway(90, -105, 840, 46, Math.PI / 2);
  runway(50, 110, 470, 26, Math.PI / 2);
  // taxiways joining them to the apron and hangars
  const taxi = (pts: [number, number][]) => {
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k],
        [x1, y1] = pts[k + 1],
        len = Math.hypot(x1 - x0, y1 - y0),
        a = Math.atan2(x1 - x0, y1 - y0),
        mx = (x0 + x1) / 2,
        my = (y0 + y1) / 2;
      const gy = groundH(mx, my);
      g.at(mx, gy + 0.07, -my, a);
      g.box(0, -0.08, 0, 17, 0.12, len + 4, R.CARBON, { seed: 0.32 });
      g.box(0, 0.07, 0, 0.28, 0.025, len + 2, R.ACC2);
      g.box(-6.5, 0.07, 0, 0.22, 0.025, len + 2, R.ACC2);
      g.box(6.5, 0.07, 0, 0.22, 0.025, len + 2, R.ACC2);
      g.pop();
    }
  };
  taxi([
    [-260, -105],
    [-260, -190],
  ]);
  taxi([
    [0, -105],
    [0, -205],
  ]);
  taxi([
    [200, -105],
    [200, -205],
  ]);
  taxi([
    [450, -105],
    [450, -50],
    [450, 110],
  ]);
  taxi([
    [-120, -105],
    [-260, -20],
    [-260, 110],
  ]);
  taxi([
    [-120, 110],
    [-100, -105],
  ]);
  // apron slabs in front of hangars and the terminal
  for (const [x, y, w, d] of [
    [120, -170, 500, 68],
    [120, -22, 190, 52],
    [20, 22, 116, 32],
  ] as const) {
    const gy = groundH(x, y) + 0.08;
    g.box(x, gy, -y, w, 0.14, d, R.QUAY, { ao: 0.97 });
    for (let q = -w / 2 + 10; q < w / 2; q += 26) g.box(x + q, gy + 0.13, -y, 0.25, 0.02, d - 8, R.ACC2);
  }

  // ---- hangars
  const hangar = (
    x: number,
    y: number,
    len: number,
    wid: number,
    h: number,
    seed: number,
    accent: number,
    numberRow: number,
  ) => {
    const gy = groundH(x, y) - 0.05,
      ry = Math.PI; // doors face north toward the runway
    g.at(x, gy, -y, ry);
    const arch = 9,
      pts: [number, number][] = [
        [-wid / 2, 0],
        [-wid / 2, h * 0.52],
      ];
    for (let q = 1; q < arch; q++) {
      const a = Math.PI - (q / arch) * Math.PI;
      pts.push([(Math.cos(a) * wid) / 2, h * 0.52 + Math.sin(a) * wid * 0.24]);
    }
    pts.push([wid / 2, h * 0.52], [wid / 2, 0]);
    const ring = (z: number): V3[] => pts.map(([px, py]) => [px, py, z]);
    g.loft(
      [ring(-len / 2), ring(-len / 4), ring(0), ring(len / 4), ring(len / 2)],
      (_q, seg) =>
        seg === 0 || seg === pts.length - 2 || seg === pts.length - 1
          ? R.WALL3
          : (seg + Math.floor(seed * 10)) % 4 === 0
            ? R.LIGHTMETAL
            : R.WALL4,
      {},
      true,
      [R.WALL3, R.CARBON],
    );
    // roof ribs and skylight strip
    for (let q = -len / 2 + 6; q <= len / 2 - 6; q += 8) {
      const rib: V3[] = pts.slice(1, -1).map(([px, py]) => [px, py + 0.12, q]);
      for (let k = 0; k < rib.length - 1; k++) g.tube([rib[k], rib[k + 1]], 0.09, R.METAL, 4);
    }
    g.box(0, h * 0.52 + wid * 0.245, 0, 1.4, 0.15, len - 10, R.GLASS);
    g.box(0, h * 0.52 + wid * 0.255, 0, 0.85, 0.13, len - 12, R.LAMP, glow);
    // giant sliding doors on the front (+Z local)
    const fz = len / 2 + 0.06,
      doorW = wid * 0.7,
      doorH = h * 0.92;
    g.box(0, 0, fz, doorW + 2.2, doorH + 2.2, 0.34, R.METAL);
    g.box(0, 0.2, fz + 0.22, doorW, doorH, 0.2, R.CARBON, { seed: 0.3 });
    for (let q = 1; q <= 7; q++) g.box(0, (q / 8) * doorH, fz + 0.34, doorW, 0.1, 0.08, R.ROOF2);
    g.box(0, 0, fz + 0.36, 0.24, doorH, 0.12, R.LIGHTMETAL);
    for (const q of [-1, 1]) {
      g.box(q * doorW * 0.37, 1.5, fz + 0.4, doorW * 0.16, 2.3, 0.08, R.GLASS);
      g.box(q * doorW * 0.37, 2.65, fz + 0.46, doorW * 0.19, 0.26, 0.1, R.LAMP, glow);
    }
    g.box(0, doorH + 2.45, fz + 0.34, 15, 2.9, 0.25, accent);
    g.quad(
      [-6.8, doorH + 2.7, fz + 0.5],
      [6.8, doorH + 2.7, fz + 0.5],
      [6.8, doorH + 5.0, fz + 0.5],
      [-6.8, doorH + 5.0, fz + 0.5],
      accent,
      { layer: 'sign', role2: R.HULL, uv: signUV(numberRow) },
    );
    for (const q of [-wid * 0.36, wid * 0.36]) flagAt(q, doorH + 3.2, fz - 0.2, 3.7, accent, q, 0, 2.2, 1.4);
    // side lean-to workshop
    g.box(-wid / 2 - 4.2, 0, -len * 0.12, 8, h * 0.42, len * 0.5, R.WALL2, {
      layer: 'facade',
      seed,
      aoBase: 0.8,
    });
    g.box(-wid / 2 - 4.2, h * 0.42, -len * 0.12, 8.6, 0.45, len * 0.5 + 0.5, R.ROOF2);
    g.pop();
  };
  hangar(-45, -207, 56, 42, 17, 0.21, R.ACC1, 5);
  hangar(135, -207, 64, 48, 20, 0.44, R.ACC3, 1);
  hangar(335, -205, 52, 40, 16, 0.63, R.ACC2, 6);

  // ---- control tower and terminal
  {
    const tx = 86,
      ty = -22,
      gy = groundH(tx, ty);
    g.at(tx, gy, -ty, Math.PI);
    g.box(0, 0, 0, 16, 9, 14, R.WALL2, { layer: 'facade', seed: 0.56, aoBase: 0.8 });
    g.box(0, 9, 0, 17.2, 0.6, 15.2, R.LIGHTMETAL);
    // shaft: octagonal prism with a taper
    g.lathe(
      [
        [0.01, 0],
        [4.4, 0],
        [4.3, 1.6],
        [3.5, 3.2],
        [2.8, 23.5],
        [3.9, 24.4],
        [4.5, 24.8],
      ],
      (i) => (i < 2 ? R.CONCRETE : i === 5 ? R.ACC1 : R.WALL3),
      8,
    );
    g.box(0, 12.5, 0, 6.6, 0.38, 6.6, R.ACC1);
    // glazed cab wrapping the top, with mullions, roof and beacon
    g.lathe(
      [
        [4.8, 25],
        [5.15, 25],
        [5.15, 28.2],
        [4.9, 28.4],
      ],
      (i) => (i === 1 ? R.GLASS : R.METAL),
      12,
    );
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      g.box(Math.cos(a) * 5.12, 25.1, Math.sin(a) * 5.12, 0.16, 3.1, 0.16, R.LIGHTMETAL);
    }
    g.lathe(
      [
        [0.01, 29.8],
        [5.9, 29.8],
        [6.1, 29.1],
        [5.4, 28.5],
      ],
      (i) => (i === 0 ? R.ACC1 : R.HULL),
      12,
    );
    g.box(0, 29.8, 0, 2.6, 1.85, 2.6, R.GLASS);
    g.box(0, 31.65, 0, 3.3, 0.28, 3.3, R.HULL);
    g.tube(
      [
        [0, 31.9, 0],
        [0, 37.2, 0],
      ],
      0.11,
      R.METAL,
      5,
    );
    g.blob(0, 37.25, 0, 0.24, 0.26, 0.24, R.RAIN, 8, 5, glow);
    g.tube(
      [
        [1.0, 35.2, 0],
        [4.8, 35.2, 0],
      ],
      0.07,
      R.METAL,
      4,
    );
    g.blob(4.9, 35.2, 0, 0.35, 0.35, 0.35, R.LAMP, 8, 4, glow);
    // rotating radar scanner parked on the cab roof
    g.at(0, 32.1, 0, 0.5);
    g.box(0, 0, 0, 0.35, 1.5, 0.35, R.METAL);
    g.box(0, 1.5, 0, 3.6, 0.26, 0.42, R.LIGHTMETAL);
    g.box(0, 1.78, 0, 1.3, 0.36, 0.5, R.ACC1);
    g.pop();
    g.pop();
    // nearby terminal: long low hall with glazed front and canopy
    const gx = 8,
      gyy = -6,
      gy2 = groundH(gx, gyy);
    g.at(gx, gy2, -gyy, 0);
    g.box(0, 0, 0, 86, 8.4, 22, R.WALL2, { layer: 'facade', seed: 0.35, aoBase: 0.78 });
    g.box(0, 8.4, 0, 88, 0.65, 24, R.ROOF2);
    g.box(0, 8.9, 0, 34, 2.3, 9, R.WALL3);
    g.box(0, 11.2, 0, 35, 0.35, 10, R.ACC1);
    g.quad([-21, 9.35, 4.56], [21, 9.35, 4.56], [21, 11.1, 4.56], [-21, 11.1, 4.56], R.ACC1, {
      layer: 'sign',
      role2: R.HULL,
      uv: signUV(5),
    });
    g.quad([21, 9.35, -4.56], [-21, 9.35, -4.56], [-21, 11.1, -4.56], [21, 11.1, -4.56], R.ACC1, {
      layer: 'sign',
      role2: R.HULL,
      uv: signUV(0),
    });
    g.fine(() => frontage(g, 38, 8.4, 0.35));
    for (let q = -32; q <= 32; q += 16) {
      g.box(q, 0, 13.4, 0.34, 5.4, 0.34, R.METAL);
      flagAt(
        q + 4,
        5.3,
        13.3,
        3.1,
        [R.ACC1, R.ACC3, R.ACC2][Math.abs(Math.round(q / 16)) % 3],
        q,
        0,
        2.2,
        1.4,
      );
    }
    g.box(0, 5.25, 13.4, 72, 0.28, 5.6, R.HULL);
    for (let q = -32; q <= 32; q += 8) g.box(q, 5.05, 12.0, 0.12, 0.12, 2.0, R.METAL);
    g.pop();
  }

  // ---- fuel farm with bunded tanks, pipe runs and warning boards
  {
    const fx = -150,
      fy = -22,
      gy = groundH(fx, fy),
      cols = [R.ACC1, R.HULL, R.ACC3, R.ACC2];
    g.at(fx, gy, -fy);
    g.box(0, -0.2, 0, 66, 0.75, 38, R.CONCRETE, { aoBase: 0.84 });
    for (const s of [-1, 1]) {
      g.box(0, 0.55, s * 17.6, 58, 1.25, 0.45, R.CONCRETE);
      g.box(s * 31.8, 0.55, 0, 0.45, 1.25, 36, R.CONCRETE);
    }
    for (let k = 0; k < 4; k++) {
      const x = -22.5 + k * 15;
      g.at(x, 0, 0);
      g.lathe(
        [
          [0.01, 0.55],
          [6.7, 0.55],
          [7.0, 1.1],
          [7.0, 8.4],
          [6.7, 8.9],
          [0.01, 9.4],
        ],
        (i) =>
          i === 0 || i === 5 ? R.LIGHTMETAL : i === 2 || i === 3 ? (k % 2 ? cols[k] : R.WALL3) : R.HULL,
        18,
        { ao: 0.97 },
      );
      g.lathe(
        [
          [0.01, 9.4],
          [1.8, 9.5],
          [1.9, 9.9],
          [1.5, 10.1],
        ],
        () => R.METAL,
        10,
      );
      g.pop();
      g.box(x, 0.75, 0, 1.2, 7.9, 0.12, cols[k]);
      g.box(x, 4.5, 7.05, 1.8, 2.6, 0.18, cols[k]);
      g.tube(
        [
          [x, 10.0, 0],
          [x, 10.4, 10],
          [x, 2.5, 11.6],
        ],
        0.22,
        R.METAL,
        6,
      );
      g.tube(
        [
          [x, 2.5, 11.6],
          [x + 6.5, 2.5, 11.6],
        ],
        0.24,
        cols[k],
        6,
      );
      for (let q = -5; q <= 5; q += 2.5) {
        g.box(x + q, 0.55, 7.25, 0.12, 6.2, 0.12, R.METAL);
      }
    }
    g.tube(
      [
        [-24, 1.5, 12],
        [24, 1.5, 12],
      ],
      0.34,
      R.ACC1,
      8,
    );
    g.tube(
      [
        [24, 1.5, 12],
        [24, 1.5, 17.5],
      ],
      0.34,
      R.ACC1,
      8,
    );
    g.box(0, 0.55, -19.5, 26, 3.1, 0.3, R.ACC2);
    g.quad([-12, 1.1, -19.7], [12, 1.1, -19.7], [12, 3.2, -19.7], [-12, 3.2, -19.7], R.ACC2, {
      layer: 'sign',
      role2: R.CARBON,
      uv: signUV(7),
    });
    g.box(-28, 0.55, -19, 1.3, 1.9, 1.3, R.CARBON);
    g.pop();
    // windsock and fuel bowser
    const wsx = -46,
      wsy = -14,
      wgy = groundH(wsx, wsy);
    g.at(wsx, wgy, -wsy);
    g.tube(
      [
        [0, 0, 0],
        [0, 10.5, 0],
      ],
      0.13,
      R.LIGHTMETAL,
      6,
    );
    for (let k = 0; k < 4; k++) {
      const w = 1.2 - k * 0.18;
      g.quad(
        [0, 9.8 - k * 0.55, 0],
        [0, 9.8 - (k + 1) * 0.55, 0],
        [w * 2.4, 9.25 - (k + 1) * 0.55, -w],
        [w * 2.4, 9.25 - k * 0.55, -w],
        k % 2 ? R.HULL : R.ACC1,
        {
          layer: 'flag',
          seed: 0.39,
          uv: [
            [0, k / 4],
            [0, (k + 1) / 4],
            [1, (k + 1) / 4],
            [1, k / 4],
          ],
        },
      );
    }
    g.pop();
    g.at(-92, wgy + 0.05, 24, 0.3);
    g.box(0, 0.55, 0, 2.8, 2.8, 8.2, R.ACC2);
    g.box(0, 3.35, 0, 2.6, 0.25, 5.4, R.LIGHTMETAL);
    g.box(0, 1.0, 4.15, 2.5, 1.9, 0.15, R.GLASS);
    for (const z of [-2.6, 2.5]) for (const s of [-1.3, 1.3]) g.box(s, 0.15, z, 0.5, 0.95, 0.95, R.TYRE);
    g.pop();
  }

  // ---- aircraft: two transports on the apron and one lined up on the main runway
  const plane = (x: number, y: number, ry: number, scale: number, accent: number, hull: number = R.HULL) => {
    const gy = groundH(x, y) + 0.1;
    g.at(x, gy, -y, ry, scale);
    // fuselage lofted along the local Z axis, nose at +Z
    const prof: [number, number, number][] = [
      [-13, 0.16, 1.3],
      [-11, 1.15, 2.35],
      [-7, 1.85, 2.45],
      [-1, 1.95, 2.5],
      [5, 1.9, 2.45],
      [9, 1.6, 2.0],
      [11.5, 0.95, 1.45],
      [12.6, 0.12, 1.2],
    ];
    const rings = prof.map(([z, rx, ry]) =>
      Array.from({ length: 10 }, (_, k) => {
        const a = (k / 10) * Math.PI * 2;
        return [Math.cos(a) * rx, 3.25 + Math.sin(a) * ry, z] as V3;
      }).reverse(),
    );
    g.loft(
      rings,
      (q) => (q === 0 || q === 1 ? R.CARBON : q === 3 ? accent : q === 6 ? accent : hull),
      {},
      true,
      [R.CARBON, R.METAL],
    );
    g.box(0, 5.5, 8.0, 2.0, 0.55, 3.6, R.GLASS);
    g.box(0, 5.45, 4.8, 2.25, 0.62, 2.8, R.CARBON);
    for (let q = 0; q < 6; q++) g.box(0, 4.4, -2 - q * 1.35, 0.25, 0.32, 0.55, R.CARBON);
    // high wings with sweep, dihedral and winglets
    const wing = (side: number) => {
      const span = (lx: number) => side * lx;
      const section = (lx: number, y0: number, sweep: number, chord: number) => {
        const z0 = 1.8 - sweep;
        return [
          [span(lx), y0 + 0.26, z0],
          [span(lx), y0 + 0.02, z0 + chord],
          [span(lx), y0 - 0.16, z0 + chord],
          [span(lx), y0 - 0.16, z0],
        ] as V3[];
      };
      const A = section(1.5, 4.75, 0, 5.8),
        B = section(9.5, 5.25, 1.2, 4.0),
        C = section(16.2, 5.8, 2.6, 2.2);
      g.loft([A, B, C], (_q, seg) => (seg === 0 ? accent : seg === 2 ? R.LIGHTMETAL : hull), {}, true, [
        hull,
        hull,
      ]);
      g.box(span(16.4), 5.75, -0.55, 0.28, 1.55, 2.2, accent);
      for (const ex of [5.4, 10.6]) {
        const ey = 5.05 + (ex - 1.5) * 0.055 - 1.25,
          ez = -0.4 - (ex - 1.5) * 0.15 + 2.0;
        g.tube(
          [
            [span(ex), ey, ez],
            [span(ex), ey, ez + 4.6],
          ],
          0.78,
          R.METAL,
          8,
        );
        g.tube(
          [
            [span(ex), ey, ez + 4.62],
            [span(ex), ey, ez + 5.0],
          ],
          0.86,
          accent,
          8,
        );
        g.tube(
          [
            [span(ex), ey, ez + 4.9],
            [span(ex), ey, ez + 4.3],
          ],
          0.72,
          R.CARBON,
          8,
        );
        g.tube(
          [
            [span(ex) + side * 1.3, ey, ez + 1.2],
            [span(ex) + side * 1.3, ey - 2.5, ez + 0.4],
          ],
          0.32,
          R.CARBON,
          6,
        );
      }
    };
    wing(1);
    wing(-1);
    // tailplane and fin
    for (const side of [-1, 1]) {
      const r0 = [
        [side * 0.5, 4.1, -11.8],
        [side * 0.5, 4.0, -14.2],
        [side * 6.2, 4.5, -13.3],
        [side * 6.2, 4.7, -12.1],
      ] as V3[];
      g.quad(r0[0], r0[3], r0[2], r0[1], hull);
      g.quad(r0[0], r0[1], r0[2], r0[3], hull);
      g.quad(
        [side * 6.1, 4.55, -13.3],
        [side * 6.1, 4.75, -12.1],
        [side * 6.3, 6.1, -12.4],
        [side * 6.3, 6.1, -13.2],
        accent,
      );
    }
    const fin: V3[] = [
      [0, 4.8, -8.8],
      [0, 4.9, -12.8],
      [0, 11.6, -13.7],
      [0, 11.6, -12.5],
    ];
    g.quad(fin[0], fin[1], fin[2], fin[3], accent);
    g.quad(fin[0], fin[3], fin[2], fin[1], accent);
    g.box(0, 11.15, -13.1, 0.36, 0.65, 1.1, hull);
    // landing gear
    g.tube(
      [
        [0, 1.5, 7.5],
        [0, 0.5, 7.5],
      ],
      0.18,
      R.METAL,
      6,
    );
    for (const s of [-0.42, 0.42]) g.box(s, 0, 7.5, 0.32, 1.05, 1.2, R.TYRE);
    for (const sx of [-2.6, 2.6]) {
      g.tube(
        [
          [sx, 1.9, -0.6],
          [sx, 0.5, -0.6],
        ],
        0.22,
        R.METAL,
        6,
      );
      for (const s of [-0.48, 0.48]) g.box(sx + s, 0, -0.6, 0.36, 1.1, 1.35, R.TYRE);
    }
    g.pop();
  };
  plane(112, -158, Math.PI / 2, 1.0, R.ACC1);
  plane(282, -160, -Math.PI / 2, 0.94, R.ACC3, R.WALL2);
  plane(430, -105, Math.PI / 2, 1.04, R.ACC2);
  plane(-78, 170, -0.4, 0.58, R.ACC1, R.WALL2);

  // ---- paddock garages, timing tower and teams along the start straight
  {
    const side = 1; // infield side of the start straight
    for (let k = 0; k < 4; k++) {
      const i = 12 + k * 17,
        p = S[i % NS],
        n = Math.hypot(p.tx, p.ty),
        tx = p.tx / n,
        ty = p.ty / n,
        outX = -ty,
        outZ = -tx;
      const ox = p.x + outX * side * (WALL + 5.5),
        oz = -(p.y + outZ * side * (WALL + 5.5)),
        oy = p.h,
        ry = Math.atan2(ty, tx);
      g.at(ox, oy, oz, ry);
      // local +X is travel, +Z is right, so the road is on local -Z for an infield building on the left
      g.box(0, 0, 0, 24, 5.2, 9, k % 2 ? R.WALL2 : R.HULL, {
        layer: 'facade',
        seed: 0.2 + k * 0.17,
        aoBase: 0.8,
      });
      g.box(0, 5.2, 0, 25, 0.48, 10, R.ROOF2);
      g.box(0, 5.68, -1.2, 18, 0.7, 5, k % 2 ? R.ACC1 : R.ACC3);
      g.box(0, 5.9, -4.9, 22, 0.4, 3.4, R.HULL);
      g.box(0, 4.9, -4.6, 22, 0.18, 0.45, R.LAMP, glow);
      for (let q = -2; q <= 2; q++) {
        g.box(q * 4.2, 0.15, -4.58, 3.3, 3.7, 0.14, R.CARBON);
        g.box(q * 4.2, 3.92, -4.66, 3.6, 0.28, 0.18, k % 2 ? R.ACC1 : R.ACC3);
      }
      g.quad([-11, 4.0, -4.68], [11, 4.0, -4.68], [11, 5.1, -4.68], [-11, 5.1, -4.68], R.ACC1, {
        layer: 'sign',
        role2: R.HULL,
        uv: signUV(5),
      });
      for (const q of [-10, 10]) flagAt(q, 6.2, -4.5, 3.5, R.ACC2, q + k, 0, 2.1, 1.3);
      g.pop();
    }
    // race control / timing tower at the start
    const p = S[84 % NS],
      n = Math.hypot(p.tx, p.ty),
      tx = p.tx / n,
      ty = p.ty / n;
    const ox = p.x - ty * (WALL + 10),
      oz = -(p.y + tx * (WALL + 10)),
      oy = p.h,
      ry = Math.atan2(ty, tx);
    g.at(ox, oy, oz, ry);
    g.box(0, 0, 0, 7, 11, 7, R.WALL2, { layer: 'facade', seed: 0.73, aoBase: 0.8 });
    g.box(0, 11, 0, 9.4, 3.2, 9.4, R.GLASS);
    g.box(0, 14.2, 0, 10.2, 0.55, 10.2, R.ACC1);
    for (const a of [-1, 1]) {
      g.box(a * 3.9, 11.05, 0, 1.8, 2.4, 0.3, R.GLASS);
      g.box(0, 11.05, a * 3.9, 1.8, 2.4, 0.3, R.GLASS);
    }
    g.tube(
      [
        [0, 14.75, 0],
        [0, 19, 0],
      ],
      0.1,
      R.METAL,
      5,
    );
    g.blob(0, 19.1, 0, 0.22, 0.25, 0.22, R.ACC1, 7, 4, glow);
    g.pop();
  }

  // ---- cliff lighthouse at Lighthouse Turn, coast radar and dune planting
  {
    const lx = -666,
      ly = -286,
      floor = Math.max(4, groundH(lx, ly)) - 1;
    g.at(lx, floor, -ly, 0, 1.45);
    g.lathe(
      [
        [8, 0],
        [7.4, 2.4],
        [5, 2.4],
        [4.9, 8.8],
        [4.4, 15],
        [4.0, 21],
        [3.6, 27.5],
        [3.3, 31.8],
      ],
      (i) => (i === 3 || i === 5 ? R.ACC1 : R.HULL),
      14,
    );
    g.lathe(
      [
        [5.0, 32.2],
        [5.0, 33.2],
        [2.7, 33.2],
        [2.7, 37],
      ],
      (i) => (i < 2 ? R.METAL : R.LAMP),
      12,
      glow,
    );
    g.lathe(
      [
        [3.4, 37],
        [3.0, 38.4],
        [0.4, 40.4],
        [0.02, 42],
      ],
      () => R.ACC1,
      12,
    );
    g.box(0, 0, 3.9, 1.4, 2.7, 0.5, R.CARBON);
    g.pop();
    // remote radar head on a small rise by the north coast
    const rx = 520,
      ry2 = 320,
      rgy = groundH(rx, ry2);
    g.at(rx, rgy, -ry2, 0.4);
    g.box(0, 0, 0, 8, 2, 8, R.CONCRETE);
    g.tube(
      [
        [0, 2, 0],
        [0, 14, 0],
      ],
      0.36,
      R.METAL,
      6,
    );
    g.box(0, 14, 0, 5.5, 1.3, 4.2, R.CARBON);
    g.at(0, 15.1, 0, 0.4);
    g.blob(0, 3.0, 0.2, 4.8, 1.4, 0.6, R.LIGHTMETAL, 12, 6);
    g.tube(
      [
        [0, 0, 0],
        [0, 4.2, 0],
      ],
      0.22,
      R.METAL,
      6,
    );
    g.pop();
    g.pop();
    // coastal dunes: low sandy mounds and pale boulders outside the barriers
    const dr = rng(59);
    for (let k = 0; k < 230; k++) {
      const x = -760 + dr() * 1740,
        y = -520 + dr() * 1080,
        ld = land(x, y);
      if (ld < 4 || ld > 130 || nearest(x, y).d < WALL + 12) continue;
      const gy = groundH(x, y);
      if (dr() < 0.28) {
        g.blob(
          x,
          gy + 0.4,
          -y,
          2.2 + dr() * 2.8,
          1.2 + dr() * 1.3,
          1.9 + dr() * 2.4,
          dr() < 0.5 ? R.STONE : R.GRASS,
          8,
          5,
        );
      } else if (dr() < 0.52) {
        g.blob(x, gy + 1.0, -y, 1.0 + dr() * 1.6, 0.8 + dr() * 0.9, 1.0 + dr() * 1.3, R.STONE, 7, 4);
      } else {
        const h = 1.2 + dr() * 1.3;
        for (let q = 0; q < 5; q++) {
          const a = dr() * 6.28,
            dx = Math.cos(a),
            dz = Math.sin(a);
          g.quad(
            [x, gy, -y],
            [x + dx * 1.4, gy + h, -y + dz * 1.4],
            [x + dx * 0.4, gy + h * 0.72, -y + dz * 0.4],
            [x + dx * 0.4, gy + h * 0.72, -y + dz * 0.4],
            q % 2 ? R.TREE : R.TREE2,
            {},
          );
        }
      }
    }
  }

  // ---- the race weekend: pit building, grandstands, bridges, screens and marshals
  const event = weekend({
    circuit,
    g,
    r: rng(17),
    crowd: addFan,
    lamps: lights,
    flag: flagAt,
    nearest,
    ground: groundH,
    stands: 9,
    name: 5,
    bridges: 3,
    bays: 12,
    seats: [
      [R.ACC3, R.HULL],
      [R.ACC2, R.CARBON],
      [R.ACC1, R.HULL],
    ],
    free: (x, y) => land(x, y) > 14,
  });
  airship(g, 60, 104, 170, 0.3, R.ACC2);

  // ---- scattered village, trees and far coastal ridge
  {
    const walls = [R.WALL1, R.WALL2, R.WALL3, R.WALL4],
      vr = rng(71);
    function cottage(x: number, y: number, w: number, d: number, h: number, seed: number, rot: number) {
      const gy =
        Math.min(
          groundH(x - w / 2, y - d / 2),
          groundH(x + w / 2, y - d / 2),
          groundH(x - w / 2, y + d / 2),
          groundH(x + w / 2, y + d / 2),
        ) - 0.5;
      const wall = walls[Math.floor(seed * 97) % 4],
        roof = (seed * 31) % 1 < 0.7 ? R.ROOF : R.ROOF2;
      g.at(x, gy, -y, rot);
      g.box(0, 0, 0, w, h, d, wall, { layer: 'facade', seed, aoBase: 0.76, noTop: true });
      g.box(0, h, 0, w + 0.4, 0.28, d + 0.4, R.LIGHTMETAL, { top: roof, seed, ao: 0.95 });
      const k = Math.min(w, d) * 0.28,
        X = w / 2 + 0.32,
        Z = d / 2 + 0.32;
      g.quad([-X, h, Z], [X, h, Z], [X, h + k, 0], [-X, h + k, 0], roof, { ao: 0.9 });
      g.quad([X, h, -Z], [-X, h, -Z], [-X, h + k, 0], [X, h + k, 0], roof, { ao: 0.9 });
      for (const s of [1, -1])
        g.tri([(s * w) / 2, h, d / 2], [(s * w) / 2, h, -d / 2], [(s * w) / 2, h + k - 0.05, 0], wall);
      const nd = nearest(x, y);
      if (nd.d < 56) {
        const dx = nd.p.x - x,
          dz = y - nd.p.y,
          side = Math.abs(dx) > Math.abs(dz),
          face = side ? (Math.sign(dx) * Math.PI) / 2 : dz > 0 ? 0 : Math.PI;
        g.at(0, 0, 0, face);
        g.at(0, 0, (side ? w : d) / 2);
        g.fine(() => frontage(g, side ? d : w, h, seed));
        g.pop();
        g.pop();
      }
      g.pop();
    }
    for (let gy = 240; gy <= 450; gy += 54)
      for (let gx = -660; gx <= 840; gx += 62) {
        const seed = vr(),
          w = 9 + vr() * 7,
          d = 8 + vr() * 5,
          h = 5.2 + Math.floor(vr() * 4) * 2.7;
        const x = gx + (vr() - 0.5) * 12,
          y = gy + (vr() - 0.5) * 12;
        if (
          land(x, y) < 90 ||
          nearest(x, y).d < Math.max(w, d) / 2 + WALL + 14 ||
          Math.hypot(x - 520, y - 320) < 26 ||
          vr() < 0.45 ||
          event.taken(x, y, Math.max(w, d) * 0.6 + 2)
        )
          continue;
        cottage(x, y, w, d, h, seed, (vr() - 0.5) * 0.2);
      }
    const tr = rng(79);
    for (let k = 0; k < 190; k++) {
      const x = -680 + tr() * 1560,
        y = -440 + tr() * 900;
      if (land(x, y) < 35 || nearest(x, y).d < WALL + 10) continue;
      const gy = groundH(x, y) - 0.2;
      if (event.taken(x, y, 4)) continue;
      const q = tr();
      if (q < 0.5) stonePine(g, tr, x, gy, -y, 6 + tr() * 4);
      else if (q < 0.75) cypressTree(g, tr, x, gy, -y, 7 + tr() * 5);
      else tree(g, tr, x, gy, -y, 6 + tr() * 4);
    }
    hills(farG, 0.15, 3.0, 900, 1650, 210, 7, R.FAR1);
    hills(farG, -0.1, 3.3, 1650, 2500, 420, 17, R.FAR2);
  }
  // ---- pines and dune grass round the lap
  {
    const v = rng(47),
      built = g.footprint(3, groundH, ['road', 'apron', 'fence', 'flag', 'leaf']),
      strip = (x: number, y: number) =>
        (Math.abs(y + 105) < 36 && x > -350 && x < 530) || (Math.abs(y - 110) < 24 && x > -200 && x < 300);
    planting({
      n: NS,
      step: D,
      at: (i, off) => {
        const p = P(i, off);
        return [p[0], -p[2]] as const;
      },
      nearest,
      wall: WALL,
      r: v,
      every: 7,
      from: 2.6,
      to: 34,
      rows: 4,
      open: (x, y, m) => land(x, y) > 6 && !event.taken(x, y, m) && !built(x, y) && !strip(x, y),
      kind: (x, y, i, out) => {
        const h = groundH(x, y),
          pick = v();
        if (out < 6 || pick < 0.42) {
          for (let k = 0; k < 3; k++)
            tuft(g, v, x + (v() - 0.5) * 2.4, h, -y + (v() - 0.5) * 2.4, 0.6 + v() * 0.6);
        } else if (pick < 0.66) stonePine(g, v, x, h, -y, 7 + v() * 4);
        else if (pick < 0.72) tree(g, v, x, h, -y, 5 + v() * 3);
        else if (pick < 0.78) {
          const tx = circuit.tx[i] * 1.5,
            ty = circuit.ty[i] * 1.5;
          hedge(g, v, [x - tx, h, -y + ty], [x + tx, h, -y - ty], 1.2);
        }
      },
    });
  }
  return { near: g.build(), far: farG.build(), fans, lights };
}
