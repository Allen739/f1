import * as THREE from 'three/webgpu';
import { lerp, rng, smooth } from '../core/maths.ts';
import type { Circuit } from '../track/circuit.ts';
import { START_X } from '../track/circuit.ts';
import { cypressTree, hedge, hills, palmTree, planting, stonePine, tree, tuft } from './flora.ts';
import { frontage } from './grandstand.ts';
import { Builder, type Part, type V3 } from './builder.ts';
import { LETTER_ROWS } from './lettering.ts';
import { FLAG, ROLE as R } from './roles.ts';
import { airship, weekend } from './paddock.ts';
import { buildAirfield, buildStadium } from './scenery.ts';
import { layTrack, signUV, type Lamp } from './trackside.ts';

/** One spectator. They are drawn as instances and animated on the graphics card. */
export type Fan = {
  x: number;
  y: number;
  z: number;
  turn: number;
  shirt: number;
  skin: number;
  tall: number;
  wave: boolean;
};
export type City = {
  near: Part[];
  far: Part[];
  fans: Fan[];
  /** Everything that shines after dark. */ lights: Lamp[];
};
/** Braking boards use the left quarter of their row so the digits keep their natural proportions on a 2:1 panel. */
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

/**
 * Port Maren. The road, kerbs and walls come straight from
 * the circuit the physics uses, so what you see is what you hit.
 */
export function buildCity(circuit: Circuit): City {
  switch (circuit.venue.theme) {
    case 'stadium':
      return buildStadium(circuit);
    case 'airfield':
      return buildAirfield(circuit);
    default:
      return buildHarbour(circuit);
  }
}

function buildHarbour(circuit: Circuit): City {
  const NS = circuit.n,
    WALL = circuit.wall,
    D = circuit.step,
    glow = { flag: FLAG.GLOW };
  const S = Array.from({ length: NS }, (_, i) => ({
    s: i * D,
    x: circuit.x[i],
    y: circuit.y[i],
    h: circuit.h[i],
    tx: circuit.tx[i],
    ty: circuit.ty[i],
    k: circuit.k[i],
    tunnel: !!circuit.tunnel[i],
  }));
  const COARSE = Array.from({ length: Math.ceil(NS / 10) }, (_, i) => i * 10);
  /** Closest centre-line sample: every tenth sample first, then the neighbours of the good ones. */
  function nearest(x: number, y: number) {
    let best = 1e18,
      at = S[0];
    const d2 = (i: number) => (S[i].tunnel ? 1e18 : (S[i].x - x) ** 2 + (S[i].y - y) ** 2);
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
    return { d: Math.sqrt(best), p: at };
  }
  const wob = (x: number, y: number) =>
    Math.sin(x * 0.031 + y * 0.017) * 0.5 + Math.sin(x * 0.013 - y * 0.041 + 2) * 0.5;
  function land(x: number, y: number) {
    const c = Math.cos(-0.14),
      s = Math.sin(-0.14),
      dx = x + 530,
      dy = y - 12,
      u = dx * c + dy * s,
      w = -dx * s + dy * c;
    const head = (1 - Math.sqrt((u / 330) ** 2 + (w / 112) ** 2)) * 110 + wob(x, y) * 9;
    return Math.max(Math.min(y + 16, x + 240), head, Math.min(y - 40, x + 660 + wob(x, y) * 25));
  }
  function hill(x: number, y: number) {
    const e = lerp(1, 0.5, smooth(-60, 420, x)),
      town = 2.7 + Math.max(0, y - 74) * 0.235 * e + smooth(330, 620, y) * 70;
    const west = smooth(-262, -285, x) * smooth(0, 38, land(x, y)) * (16 + 5 * wob(x * 1.4, y));
    return Math.max(town, x < -250 ? 2.7 + west : 0);
  }
  function groundH(x: number, y: number) {
    const l = land(x, y);
    if (l < 0) return -7;
    const h = hill(x, y),
      n = nearest(x, y),
      t = smooth(13, 42, n.d);
    return lerp(n.p.h - 0.3, h, t) * smooth(-1, 9, x < -240 ? l : 9) - 0.05;
  }

  const g = new Builder(130),
    farG = new Builder(),
    r = rng(7),
    fans: Fan[] = [],
    lights: Lamp[] = [];
  const P = (i: number, off: number, up = 0): V3 => {
    const p = S[((i % NS) + NS) % NS];
    return [p.x - p.ty * off, p.h + up, -(p.y + p.tx * off)];
  }; // off > 0 = left of travel

  /** Lowest the ground may be here to clear the tunnel below it. */
  const tunnelRoof = (x: number, y: number) => {
    if (x > -200 || x < -720 || y > 90 || y < -90) return -1e9;
    let d = 1e9,
      at = S[0];
    for (const p of S) {
      const q = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (q < d) {
        d = q;
        at = p;
      }
    }
    d = Math.sqrt(d);
    return at.tunnel && d < 17 ? at.h + 6.4 : -1e9;
  };
  // ---- ground
  const step = 10;
  const H = new Map<string, number>(),
    hh = (i: number, j: number) => {
      const k = i + ',' + j;
      let v = H.get(k);
      if (v === undefined) {
        v = groundH(i * step, j * step - 6);
        H.set(k, v);
      }
      return v;
    };
  const nn = (i: number, j: number): V3 => {
    const dx = hh(i + 1, j) - hh(i - 1, j),
      dy = hh(i, j + 1) - hh(i, j - 1),
      l = Math.hypot(dx, dy, 2 * step);
    return [-dx / l, (2 * step) / l, dy / l];
  };
  for (let i = -92; i < 92; i++)
    for (let j = -14; j < 74; j++) {
      let a = hh(i, j),
        b = hh(i + 1, j),
        c = hh(i + 1, j + 1),
        d = hh(i, j + 1);
      if (Math.max(a, b, c, d) < -6) continue;
      const X = i * step,
        Y = j * step - 6,
        roof = tunnelRoof(X + step / 2, Y + step / 2);
      a = Math.max(a, roof);
      b = Math.max(b, roof);
      c = Math.max(c, roof);
      d = Math.max(d, roof); // the hill goes over the tunnel, not through it
      const slope = Math.max(a, b, c, d) - Math.min(a, b, c, d);
      if (i * step >= -240 && Y < -8) continue; // quay edge is built separately
      const urban = Y < 330 && X > -250,
        role = slope > 7 ? R.STONE : urban ? R.QUAY : Y > 300 || X < -260 ? R.GRASS : R.QUAY;
      g.quad([X, a, -Y], [X + step, b, -Y], [X + step, c, -Y - step], [X, d, -Y - step], role, {}, [
        nn(i, j),
        nn(i + 1, j),
        nn(i + 1, j + 1),
        nn(i, j + 1),
      ]);
    }
  // quay apron and wall
  g.quad([-240, 2.68, 16], [920, 2.68, 16], [920, 2.68, 3], [-240, 2.68, 3], R.QUAY);
  g.quad([-240, -2, 16], [920, -2, 16], [920, 2.68, 16], [-240, 2.68, 16], R.STONE, { ao: [0.6, 0.6, 1, 1] });
  g.box(340, 2.68, 15.7, 1160, 0.35, 0.6, R.LIGHTMETAL);
  // breakwater
  g.box(300, -2, 210, 640, 5.5, 9, R.STONE);
  g.at(-16, 0, 210);
  g.lathe(
    [
      [2.4, 3.5],
      [1.8, 11],
      [2.3, 11],
      [2.3, 11.6],
      [1.3, 11.6],
      [1.3, 13.6],
      [0.01, 15],
    ],
    (i) => (i === 4 ? R.LAMP : R.ACC1),
    10,
  );
  g.pop();
  // Beacon at the outer end of the breakwater, red and white bands over the harbour mouth.
  g.at(608, 0, 210);
  g.lathe(
    [
      [3.0, 0.5],
      [2.5, 2.2],
      [1.8, 9.5],
      [2.0, 10.1],
      [1.1, 10.2],
      [1.1, 12.6],
      [1.55, 12.8],
      [1.55, 13.2],
      [1.1, 13.3],
      [1.1, 14.2],
      [0.01, 15.6],
    ],
    (i) => (i === 3 || i === 6 ? R.LAMP : i === 1 || i === 4 ? R.ACC1 : R.HULL),
    12,
    { flag: FLAG.GLOW },
  );
  g.pop();
  for (let x = -10; x < 606; x += 12) {
    g.box(x, 5.0, 205.4, 0.14, 1.0, 0.14, R.METAL);
    g.box(x, 5.75, 205.4, 11.5, 0.07, 0.07, R.METAL);
  }

  // ---- road, kerbs, walls, wire and floodlights, then the shell of the tunnel
  const quayside = (i: number) => circuit.x[i] > -180 && circuit.y[i] < 3;
  layTrack(circuit, g, lights, {
    apron: { role: R.QUAY, ink: R.HULL, straight: 0, corner: 1, cornerRole: R.ACC3, cornerInk: R.HULL },
    band: R.ACC1,
    pads: [R.ACC1, R.HULL],
    masts: 38,
    mast: () => true,
    wire: (i, side) => side < 0 && (circuit.y[i] < 3 || circuit.h[i] > 8) && circuit.x[i] < 640,
    boards: (i) => (quayside(i) && i % 20 < 16) || i % 40 < 8,
    signs: [
      [1, R.ACC1, R.HULL],
      [2, R.ACC2, R.CARBON],
      [0, R.CARBON, R.HULL],
      [6, R.ACC3, R.HULL],
      [3, R.HULL, R.ACC1],
      [5, R.HULL, R.CARBON],
      [7, R.ACC2, R.CARBON],
    ],
  });
  for (let i = 0; i < NS; i++) {
    const p = S[i];
    if (!p.tunnel) continue;
    const strip = (o0: number, o1: number, up: number, role: number, o = {}) =>
      g.quad(P(i, o0, up), P(i, o1, up), P(i + 1, o1, up), P(i + 1, o0, up), role, o);
    {
      // tunnel shell
      const T = WALL,
        ribs = i % 4 === 0;
      // Recessed strip lights alternate with dark bays. Exit markers turn vermilion.
      const exit = !S[(i + 25) % NS].tunnel;
      for (const side of [-1, 1]) {
        const rail = side * (T - 0.12);
        g.quad(
          P(i, rail, 0.86),
          P(i, rail, 1.04),
          P(i + 1, rail, 1.04),
          P(i + 1, rail, 0.86),
          exit ? R.ACC1 : R.ACC3,
          glow,
        );
        strip(side * 3.8, side * 4.28, 5.63, R.CARBON);
        if (i % 6 < 4) strip(side * 3.9, side * 4.18, 5.58, exit ? R.ACC2 : R.LAMP, glow);
        if (ribs) {
          const x = rail - side * 0.07;
          g.quad(
            P(i, x, 1.65),
            P(i, x, 2.1),
            P(i + 1, x, 2.9),
            P(i + 1, x, 2.45),
            exit ? R.ACC1 : R.ACC2,
            glow,
          );
          g.quad(
            P(i, x, 3.7),
            P(i, x, 4.15),
            P(i + 1, x, 2.9),
            P(i + 1, x, 2.45),
            exit ? R.ACC1 : R.ACC2,
            glow,
          );
        }
      }
      for (const side of [1, -1]) {
        g.quad(
          P(i, side * T, 0),
          P(i + 1, side * T, 0),
          P(i + 1, side * T, 4.6),
          P(i, side * T, 4.6),
          R.CONCRETE,
          { ao: 0.5 },
        );
        if (ribs)
          g.quad(
            P(i, side * (T - 0.1), 4.1),
            P(i + 1, side * (T - 0.1), 4.1),
            P(i + 1, side * (T - 0.1), 4.4),
            P(i, side * (T - 0.1), 4.4),
            R.LAMP,
            glow,
          );
      }
      g.quad(P(i, T, 4.6), P(i + 1, T, 4.6), P(i + 1, 5, 5.7), P(i, 5, 5.7), R.CONCRETE, { ao: 0.35 });
      g.quad(P(i, 5, 5.7), P(i + 1, 5, 5.7), P(i + 1, -5, 5.7), P(i, -5, 5.7), R.CONCRETE, { ao: 0.35 });
      g.quad(P(i, -5, 5.7), P(i + 1, -5, 5.7), P(i + 1, -T, 4.6), P(i, -T, 4.6), R.CONCRETE, { ao: 0.35 });
    }
  }

  // ---- braking boards, 100 m and 50 m before the heavy stops, on the outside of the turn
  for (const entry of [327, 924, 2470, 2639]) {
    const e = Math.round(entry / D);
    let k = 0;
    for (let j = 0; j < 10; j++) {
      const q = circuit.k[(e + j) % NS];
      if (Math.abs(q) > Math.abs(k)) k = q;
    }
    const side = k > 0 ? -1 : 1,
      off = side * (WALL + 1.9),
      W = 1.2,
      low = 1.14,
      high = 2.36;
    for (const [back, row] of [
      [50, 17],
      [100, 16],
    ] as const) {
      const i = ((Math.round((entry - back) / D) % NS) + NS) % NS;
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

  // ---- start: gantry, chequer, grid boxes
  const START = START_X;
  {
    const y = 3;
    for (let a = 0; a < 2; a++)
      for (let b = 0; b < 14; b++)
        g.quad(
          [START + a, y + 0.025, -7 + b],
          [START + a + 1, y + 0.025, -7 + b],
          [START + a + 1, y + 0.025, -6 + b],
          [START + a, y + 0.025, -6 + b],
          (a + b) % 2 ? R.PAINT : R.CARBON,
        );
    for (let k = 0; k < 8; k++) {
      const x = START + 12 + k * 9,
        z = k % 2 ? 3 : -3;
      g.box(x, y + 0.01, z, 0.16, 0.012, 3.2, R.PAINT);
      for (const q of [-1.6, 1.6]) g.box(x + 0.7, y + 0.01, z + q, 1.4, 0.012, 0.16, R.PAINT);
    }
    for (const z of [-10.6, 10.6])
      for (const x of [0, 1.6]) g.box(START + x, y - 0.3, z, 0.35, 8.6, 0.35, R.METAL);
    g.box(START + 0.8, y + 6.6, 0, 1.9, 1.9, 21.6, R.ACC1);
    g.box(START + 0.8, y + 8.5, 0, 2.1, 0.22, 21.8, R.HULL);
    const uv = signUV(5);
    g.quad(
      [START + 1.79, y + 6.7, 7.2],
      [START + 1.79, y + 6.7, -7.2],
      [START + 1.79, y + 8.45, -7.2],
      [START + 1.79, y + 8.45, 7.2],
      R.ACC1,
      { layer: 'sign', role2: R.HULL, uv },
    );
    g.quad(
      [START - 0.2, y + 6.7, -7.2],
      [START - 0.2, y + 6.7, 7.2],
      [START - 0.2, y + 8.45, 7.2],
      [START - 0.2, y + 8.45, -7.2],
      R.ACC1,
      { layer: 'sign', role2: R.HULL, uv: signUV(0) },
    );
    for (let k = -2; k <= 2; k++) {
      g.box(START + 1.7, y + 5.5, k * 1.15, 0.35, 1.1, 0.85, R.CARBON);
      for (const v of [0.28, 0.76])
        g.box(START + 1.9, y + 5.5 + v - 0.16, k * 1.15, 0.05, 0.32, 0.36, R.ACC1, glow);
    }
    flag(START + 0.8, y + 8.7, -9.5, 4.2, R.ACC2, 0.3);
    flag(START + 0.8, y + 8.7, 9.5, 4.2, R.HULL, 1.3);
    flag(START + 0.8, y + 8.7, -4.7, 4.2, R.ACC3, 2);
    flag(START + 0.8, y + 8.7, 4.7, 4.2, R.ACC2, 2.6);
  }
  function flag(x: number, y: number, z: number, h: number, role: number, ph = 0, w = 2.4, tall = 1.5) {
    g.box(x, y, z, 0.09, h, 0.09, R.LIGHTMETAL);
    const n = 7; // hangs flat here; the wind is added on the graphics card
    for (let i = 0; i < n; i++) {
      const t0 = i / n,
        t1 = (i + 1) / n;
      g.quad(
        [x + t0 * w, y + h - tall, z],
        [x + t1 * w, y + h - tall, z],
        [x + t1 * w, y + h, z],
        [x + t0 * w, y + h, z],
        role,
        {
          layer: 'flag',
          seed: ph / 6.3,
          uv: [
            [t0, 0],
            [t1, 0],
            [t1, 1],
            [t0, 1],
          ],
        },
      );
    }
  }
  function person(
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    near = false,
    spread = 0.7,
    dress?: number,
  ) {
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
      wave: r() < (near ? 0.2 : 0.12),
    });
  }

  // Harbour cargo transfer. A suspended service walk hangs from two red dock cranes.
  for (const x of [468, 538]) {
    for (const side of [-1, 1]) {
      const z = side * 11.8;
      g.box(x, 2.6, z, 3.6, 2.8, 3.6, R.CONCRETE);
      g.box(x, 5.4, z, 1.8, 29, 1.8, R.ACC1);
      for (const h of [11, 21, 31]) g.box(x, h, z, 2.05, 1.3, 2.05, R.HULL);
      g.blob(x, 35, z, 0.36, 0.55, 0.36, R.RAIN, 8, 4, glow);
      for (let k = -3; k <= 3; k++) {
        if (!k) continue;
        g.tube(
          [
            [x, 32, z],
            [x + k * 10, 12, side * 10.1],
          ],
          0.095,
          R.METAL,
          5,
        );
      }
    }
    g.box(x, 27, 0, 1.7, 1.4, 24, R.ACC1);
    g.box(x, 13, 0, 3.6, 0.7, 26, R.CARBON);
    for (const u of [-1.6, 1.6]) {
      g.box(x + u, 16, 0, 0.28, 0.3, 24, R.ACC2);
      for (let k = -12; k < 12; k += 3) {
        g.tube(
          [
            [x + u, 13.6, k],
            [x + u, 16, k + 1.5],
            [x + u, 13.6, k + 3],
          ],
          0.11,
          R.ACC2,
          4,
        );
        g.box(x + u, 12.8, k + 1.5, 0.25, 0.2, 2.3, R.LAMP, glow);
      }
    }
  }
  for (const z of [-10.1, 10.1]) g.box(503, 11.4, z, 134, 0.85, 1.25, R.METAL);

  // ---- lamps along the quay, each dressed with twin race-week banners
  for (let x = 580, k = 0; x > -190; x -= 40, k++) {
    g.box(x, 2.7, -10.6, 0.28, 13.8, 0.28, R.METAL);
    g.box(x, 16.3, -8.9, 0.22, 0.22, 3.6, R.METAL);
    g.box(x, 16.0, -7.4, 1.7, 0.34, 0.9, R.METAL);
    g.quad(
      [x - 0.75, 15.97, -7.75],
      [x + 0.75, 15.97, -7.75],
      [x + 0.75, 15.97, -7.05],
      [x - 0.75, 15.97, -7.05],
      R.LAMP,
      glow,
    );
    const bi = [R.ACC1, R.ACC3, R.ACC2, R.HULL][k % 4],
      bj = [R.HULL, R.ACC1, R.HULL, R.ACC3][k % 4];
    g.box(x + 0.22, 14.7, -10.2, 0.46, 0.08, 0.08, R.METAL);
    for (let q = 0; q < 2; q++) {
      const z0 = -10.2 + q * 0.72,
        z1 = z0 + 0.62;
      g.quad([x + 0.26, 11.1, z0], [x + 0.26, 11.1, z1], [x + 0.26, 14.65, z1], [x + 0.26, 14.65, z0], bi, {
        ao: [0.86, 0.86, 1, 1],
      });
      g.quad(
        [x + 0.285, 12.45, z0 + 0.08],
        [x + 0.285, 12.45, z1 - 0.08],
        [x + 0.285, 13.25, z1 - 0.08],
        [x + 0.285, 13.25, z0 + 0.08],
        bj,
        { ao: 1 },
      );
    }
  }
  for (let x = 560; x > -190; x -= 20) {
    g.box(x, 2.7, 14.6, 0.12, 4.2, 0.12, R.METAL);
    g.blob(x, 7.1, 14.6, 0.27, 0.27, 0.27, R.LAMP, 8, 5, glow);
  }

  // ---- promenade life: benches, café tables and striped parasols under the palms
  {
    const ex = rng(23),
      cols = [R.ACC1, R.ACC3, R.ACC2];
    for (const x of [396, 330, 210, 156, 84, 12, -60, -132]) {
      const z = 11.0;
      for (const q of [-0.78, 0.78]) {
        g.box(x + q, 2.7, z, 0.11, 0.44, 0.55, R.METAL);
        g.box(x + q, 2.7, z - 0.31, 0.09, 0.96, 0.09, R.METAL);
      }
      g.box(x, 3.14, z, 2.0, 0.11, 0.6, R.TRUNK);
      g.box(x, 3.25, z - 0.3, 2.0, 0.55, 0.11, R.TRUNK);
    }
    for (const x of [372, 252, 228, 108, 36, -36, -108]) {
      const z = 13.1,
        col = cols[Math.floor(ex() * 3)];
      g.at(x, 2.7, z);
      g.lathe(
        [
          [0.04, 0],
          [0.04, 3.22],
        ],
        () => R.LIGHTMETAL,
        6,
      );
      g.lathe(
        [
          [0.02, 3.38],
          [0.52, 3.06],
          [1.38, 2.5],
          [1.56, 2.34],
        ],
        (i, j) => (j % 2 ? col : R.HULL),
        12,
      );
      g.lathe(
        [
          [0.05, 0],
          [0.05, 0.72],
          [0.58, 0.72],
          [0.62, 0.78],
        ],
        (i) => (i < 2 ? R.METAL : R.HULL),
        10,
      );
      g.pop();
      for (const a of [0.4, 2.5, 4.6]) {
        const cx = x + Math.cos(a) * 1.05,
          cz = z + Math.sin(a) * 1.05;
        g.at(cx, 2.7, cz, -a);
        g.box(0, 0, 0, 0.42, 0.45, 0.42, R.LIGHTMETAL);
        g.pop();
      }
    }
  }

  // ---- the race weekend: pit building, grandstands, bridges, screens and marshals
  const event = weekend({
    circuit,
    g,
    r: rng(17),
    crowd: person,
    lamps: lights,
    flag,
    nearest,
    ground: groundH,
    stands: 8,
    name: 5,
    bridges: 2,
    bays: 14,
    seats: [
      [R.ACC1, R.HULL],
      [R.ACC3, R.HULL],
      [R.ACC2, R.CARBON],
    ],
    keep: [[2790, 2920]],
    free: (x, y) =>
      land(x, y) > 8 &&
      !(y > 35 && y < 57 && x > -176 && x < 645) &&
      Math.hypot(x + 170, y - 300) > 40 &&
      !(x < -240 && x > -300 && Math.abs(y - 40) < 26),
  });
  for (let x = 420; x > -178; x -= 0.66)
    for (let k = 0; k < 3; k++)
      if (r() < 0.72 - k * 0.12 && !event.taken(x, 12.2, 1))
        person(x + r() * 0.3, 2.95 + k * 0.28, -11.1 - k * 0.8 - r() * 0.3, 0, 1, true);
  airship(g, 120, 92, -150, 0.35, R.ACC1);

  // ---- palms and pines
  for (let x = 408; x > -160; x -= 24) if (x !== 240) palmTree(g, r, x + r() * 3, 2.7, 12.6, 6.4 + r() * 1.8);
  for (let x = 250; x > -170; x -= 17) {
    const z = -29 - r() * 5;
    if (!event.taken(x, -z, 2)) palmTree(g, r, x + r() * 3, 2.7, z, 7.5 + r() * 2.5);
  }
  const pine = (x: number, y: number, z: number, s: number) => {
      if (!event.taken(x, -z, 3)) stonePine(g, r, x, y, z, 6.6 * s);
    },
    cypress = (x: number, y: number, z: number, h: number) => {
      if (!event.taken(x, -z, 2)) cypressTree(g, r, x, y, z, h);
    };

  // ---- town
  const walls = [R.WALL1, R.WALL2, R.WALL3, R.WALL4];
  function house(x: number, y: number, w: number, d: number, h: number, seed: number, rot = 0) {
    const base =
        Math.min(
          ...[
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([a, b]) => groundH(x + (a * w) / 2, y + (b * d) / 2)),
        ) - 0.5,
      top = Math.max(groundH(x, y), base + 0.5) + h,
      tall = top - base,
      wall = walls[Math.floor(seed * 97) % 4],
      roof = (seed * 31) % 1 < 0.78 ? R.ROOF : R.ROOF2;
    g.at(x, base, -y, rot);
    // Stone plinth and a projecting white cornice give every house a proper silhouette.
    g.box(0, 0, 0, w + 0.16, 0.54, d + 0.16, R.CONCRETE, { aoBase: 0.82, ao: 0.92 });
    g.box(0, 0, 0, w, tall, d, wall, { layer: 'facade', seed, aoBase: 0.72, ao: 1, noTop: true });
    g.box(0, tall - 0.28, 0, w + 0.4, 0.3, d + 0.4, R.LIGHTMETAL, { seed, top: roof, ao: 0.96 });
    const street = nearest(x, y);
    if (street.d < 47) {
      const dx = street.p.x - x,
        dz = y - street.p.y;
      const side = Math.abs(dx) > Math.abs(dz);
      const face = side ? (Math.sign(dx) * Math.PI) / 2 : dz > 0 ? 0 : Math.PI;
      g.at(0, 0, 0, face);
      g.at(0, 0, (side ? w : d) / 2);
      g.fine(() => frontage(g, side ? d : w, tall, seed));
      g.pop();
      g.pop();
      if (seed > 0.65) {
        g.box(-w * 0.23, tall, 0, 0.09, 5.7, 0.09, R.METAL);
        for (let j = 0; j < 3; j++)
          g.box(-w * 0.23, tall + 4.7 + j * 0.4, 0, 2 - j * 0.38, 0.065, 0.08, R.METAL);
      }
    }
    const o = 0.35,
      X = w / 2 + o,
      Z = d / 2 + o,
      T = tall;
    const pitched = (seed * 57) % 1 < 0.76,
      k = Math.min(w, d) * 0.3,
      alongX = w > d;
    if (pitched) {
      if (alongX) {
        g.quad([-X, T - 0.1, Z], [X, T - 0.1, Z], [X, T + k, 0], [-X, T + k, 0], roof, {
          ao: [0.85, 0.85, 1, 1],
        });
        g.quad([X, T - 0.1, -Z], [-X, T - 0.1, -Z], [-X, T + k, 0], [X, T + k, 0], roof, {
          ao: [0.85, 0.85, 1, 1],
        });
        for (const s of [1, -1])
          g.tri(
            [(s * w) / 2, T - 0.1, d / 2],
            [(s * w) / 2, T - 0.1, -d / 2],
            [(s * w) / 2, T + k - 0.1, 0],
            wall,
          );
      } else {
        g.quad([X, T - 0.1, Z], [X, T - 0.1, -Z], [0, T + k, -Z], [0, T + k, Z], roof, {
          ao: [0.85, 0.85, 1, 1],
        });
        g.quad([-X, T - 0.1, -Z], [-X, T - 0.1, Z], [0, T + k, Z], [0, T + k, -Z], roof, {
          ao: [0.85, 0.85, 1, 1],
        });
        for (const s of [1, -1])
          g.tri(
            [-w / 2, T - 0.1, (s * d) / 2],
            [w / 2, T - 0.1, (s * d) / 2],
            [0, T + k - 0.1, (s * d) / 2],
            wall,
          );
      }
      if ((seed * 13) % 1 < 0.6) g.box(w * 0.22, T, d * 0.16, 0.9, k + 0.9, 0.9, wall, { top: R.ROOF2 });
      g.small = false;
      // chimney stack with a dark flue cap
      if ((seed * 41) % 1 < 0.86) {
        const cx = (((seed * 71) % 1) - 0.5) * w * 0.46,
          cz = (((seed * 29) % 1) - 0.5) * d * 0.3,
          ch = k * 0.62 + 1.6,
          topY = T + k * 0.42 + ch;
        g.box(cx, T + k * 0.28, cz, 0.68, ch, 0.68, wall, { ao: 0.92 });
        g.box(cx, topY, cz, 0.94, 0.17, 0.94, R.ROOF2);
        g.box(cx, topY + 0.17, cz, 0.34, 0.32, 0.34, R.CARBON);
      }
      g.small = true;
      // dormer window rising out of the street-facing slope
      if (alongX && (seed * 19) % 1 < 0.55) {
        const dx = (((seed * 53) % 1) - 0.5) * w * 0.42,
          dz = d * 0.28,
          dy = T + k * 0.3;
        g.box(dx, dy, dz, 1.02, 1.3, 1.25, wall, { ao: 0.92 });
        g.box(dx, dy + 1.3, dz, 1.18, 0.16, 1.42, R.LIGHTMETAL);
        g.quad(
          [dx - 0.34, dy + 0.42, dz + 0.635],
          [dx + 0.34, dy + 0.42, dz + 0.635],
          [dx + 0.34, dy + 1.02, dz + 0.635],
          [dx - 0.34, dy + 1.02, dz + 0.635],
          R.GLASS,
        );
        g.box(dx, dy + 0.36, dz + 0.67, 0.86, 0.08, 0.16, R.LIGHTMETAL);
      }
    } else {
      g.box(0, T, 0, w + 0.5, 0.5, d + 0.5, R.LIGHTMETAL, { top: R.LIGHTMETAL });
      g.box(w * 0.15, T + 0.5, 0, w * 0.35, 1.9, d * 0.4, wall);
      g.small = true;
      // rooftop water tank, plant and solar water heater
      if ((seed * 67) % 1 < 0.78) {
        const tx = -w * 0.26,
          tz = -d * 0.2;
        g.at(tx, T + 0.5, tz);
        for (const [sx, sz] of [
          [-0.4, -0.4],
          [0.4, -0.4],
          [0.4, 0.4],
          [-0.4, 0.4],
        ])
          g.box(sx, 0, sz, 0.09, 0.24, 0.09, R.METAL);
        g.lathe(
          [
            [0.01, 0.2],
            [0.56, 0.2],
            [0.58, 1.42],
            [0.7, 1.42],
            [0.7, 1.6],
            [0.01, 1.64],
          ],
          (i) => (i < 2 || i > 3 ? R.METAL : R.LIGHTMETAL),
          10,
        );
        g.pop();
      }
      if ((seed * 83) % 1 < 0.6) {
        const px = w * 0.32,
          pz = d * 0.24;
        for (const q of [-1, 1]) g.box(px, T + 0.52, pz + q * 0.72, 0.09, 1.25, 0.09, R.METAL);
        g.box(px, T + 1.76, pz, 0.12, 0.1, 1.7, R.METAL);
        for (let q = 0; q < 4; q++)
          g.quad(
            [px - 0.58, T + 1.3, pz - 0.82 + q * 0.43],
            [px - 0.58, T + 1.3, pz - 0.46 + q * 0.43],
            [px + 0.58, T + 1.62, pz - 0.46 + q * 0.43],
            [px + 0.58, T + 1.62, pz - 0.82 + q * 0.43],
            q % 2 ? R.ACC3 : R.GLASS,
          );
      }
      if ((seed * 31) % 1 < 0.4) {
        g.box(-w * 0.3, T + 0.5, d * 0.26, 1.1, 0.55, 1.1, R.TREE, { top: R.TREE2 });
        g.blob(-w * 0.3, T + 1.15, d * 0.26, 0.66, 0.48, 0.66, R.TREE, 7, 4);
      }
    }
    g.small = false;
    g.pop();
  }
  const lots: [number, number, number][] = []; // where houses stand, so trees can keep off them
  // Leave the easternmost lot open where Harbour Gate runs beside the waterfront.
  // Consume the lot's seed either way so the rest of the city stays in place.
  for (let x = 640; x > 268;) {
    const w = 15 + r() * 9,
      h = 12 + Math.floor(r() * 4) * 3.2,
      seed = r();
    if (x < 636 - WALL - 1.5) house(x - w / 2, 47, w - 0.2, 14, h, seed);
    x -= w;
  }
  // market arcade below the old town, with produce crates, warm lanterns and striped canopies
  for (let k = 0; k < 26; k++) {
    const x = 236 - k * 15;
    if (x < -170) break;
    g.at(x, 2.6, -42);
    g.box(0, 0, -2, 15, 4.6, 7, R.WALL2, { seed: 0.31 });
    for (let a = -1; a <= 1; a++) {
      const cx = a * 4.8;
      g.box(cx, 0.1, 1.52, 3.4, 3.2, 0.06, R.GLASS);
      g.box(cx, 0.08, 2.62, 2.95, 0.76, 1.2, R.TRUNK);
      g.box(cx, 0.84, 2.62, 3.08, 0.13, 1.36, R.STONE);
      for (let q = 0; q < 4; q++) {
        const px = cx - 1.02 + q * 0.68,
          ci = (k + q + a + 12) % 4;
        g.box(px, 0.97, 2.62, 0.56, 0.3 + ((k + q) % 3) * 0.06, 0.92, [R.TREE, R.ACC1, R.ACC2, R.ACC3][ci], {
          ao: 0.95,
        });
      }
      g.box(cx, 3.22, 3.62, 0.05, 0.66, 0.05, R.METAL);
      g.blob(cx, 3.08, 3.62, 0.17, 0.23, 0.17, R.LAMP, 6, 4, glow);
    }
    // scalloped awning valance in two colours
    for (let q = 0; q < 10; q++) {
      const xa = -7.5 + q * 1.5,
        xb = xa + 1.5,
        role = (q + k) % 2 ? R.ACC1 : R.ACC2;
      g.quad([xa, 3.6, 4.4], [xb, 3.6, 4.4], [xb, 3.28, 4.52], [xa, 3.28, 4.52], role);
      g.quad([xa, 4.0, 4.4], [xb, 4.0, 4.4], [xb, 3.6, 4.4], [xa, 3.6, 4.4], role);
    }
    g.quad([-7.5, 4.0, 4.4], [7.5, 4.0, 4.4], [7.5, 4.4, 1.5], [-7.5, 4.4, 1.5], k % 3 ? R.ACC1 : R.ACC2);
    g.box(0, 4.6, -2, 15.2, 0.4, 7.4, R.LIGHTMETAL);
    g.pop();
  }
  for (let y = 58; y < 470; y += 13.5)
    for (let x = -650; x < 760;) {
      const w = 8 + r() * 6.5,
        d = 8.5 + r() * 2.5,
        cx = x + w / 2,
        cy = y + (r() - 0.5) * 3,
        seed = r();
      x += w + (r() < 0.2 ? 4 + r() * 5 : 0.35);
      if (cy < 100 && cx > -245 && cx < 640 && cy < 56) continue;
      if (land(cx, cy) < 14 || (cx < -255 && cy < 66)) continue;
      if (Math.hypot(cx + 170, cy - 300) < 34) continue;
      if (r() < smooth(300, 480, cy) * 0.95) {
        if (r() < 0.35)
          r() < 0.5
            ? pine(cx, groundH(cx, cy) - 0.3, -cy, 1 + r() * 0.6)
            : cypress(cx, groundH(cx, cy) - 0.3, -cy, 7 + r() * 5);
        continue;
      }
      const nd = nearest(cx, cy).d;
      if (nd < 11.5 + Math.max(w, d) / 2 || event.taken(cx, cy, Math.max(w, d) / 2 + 1)) {
        continue;
      }
      lots.push([cx, cy, Math.max(w, d) / 2 + 0.6]);
      house(cx, cy, w, d, 5.8 + Math.floor(r() * 3.4) * 2.9, seed);
      if (r() < 0.1)
        cypress(cx + w / 2 + 1, groundH(cx + w / 2, cy - d / 2 - 1) - 0.3, -(cy - d / 2 - 1), 7 + r() * 4);
    }
  // bell tower and domed church on the hill: the landmark you steer by
  {
    const X = -170,
      Y = 300,
      b = groundH(X, Y) - 1;
    g.at(X, b, -Y);
    g.box(0, 0, 0, 34, 15, 17, R.WALL2, { layer: 'facade', seed: 0.77, aoBase: 0.75 });
    g.quad([-17.5, 15, 9], [17.5, 15, 9], [17.5, 21, 0], [-17.5, 21, 0], R.ROOF);
    g.quad([-17.5, 15, -9], [17.5, 15, -9], [17.5, 21, 0], [-17.5, 21, 0], R.ROOF);
    for (const s of [17, -17]) g.tri([s, 15, 8.5], [s, 15, -8.5], [s, 21, 0], R.WALL2);
    g.at(6, 14, 0);
    g.lathe(
      [
        [7.2, 0],
        [7.2, 8],
      ],
      () => R.WALL2,
      16,
    );
    g.lathe(
      [
        [7.7, 8],
        [7.7, 8.8],
        [7.1, 8.8],
        [6.7, 11.8],
        [5.3, 14.8],
        [3, 16.8],
        [1.1, 17.5],
        [1.1, 20],
        [0.01, 22],
      ],
      (i) => (i < 2 ? R.LIGHTMETAL : i > 5 ? R.WALL2 : R.ACC3),
      16,
    );
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      g.at(Math.cos(a) * 7.05, 1.6, Math.sin(a) * 7.05, -a);
      g.box(0, 0, 0, 0.5, 4.6, 1.6, R.GLASS);
      g.pop();
    }
    g.pop();
    g.at(-21, 0, 5);
    g.box(0, 0, 0, 8.4, 34, 8.4, R.WALL2, { aoBase: 0.75 });
    g.box(0, 34, 0, 9.4, 0.8, 9.4, R.LIGHTMETAL);
    g.box(0, 34.8, 0, 7.6, 7.2, 7.6, R.WALL2);
    for (const a of [0, 1, 2, 3]) {
      g.push(new THREE.Matrix4().makeRotationY((a * Math.PI) / 2));
      g.box(0, 35.6, 3.7, 3, 5.2, 0.4, R.GLASS);
      for (const yy of [10, 20]) g.box(0, yy, 4.1, 1.4, 3.6, 0.4, R.GLASS);
      g.pop();
    }
    g.box(0, 42, 0, 9, 0.7, 9, R.LIGHTMETAL);
    g.lathe(
      [
        [5.6, 42.7],
        [0.01, 55],
      ],
      () => R.ROOF,
      4,
    );
    g.pop();
    g.pop();
  }
  // lighthouse at the tip of the headland
  {
    const X = -828,
      Y = -62;
    g.at(X, Math.max(4, groundH(X, Y)) - 1, -Y, 0, 1.7);
    g.lathe(
      [
        [15, -9],
        [12.4, -4.6],
        [11, -2.4],
        [8.6, -0.7],
        [0.01, 0.15],
      ],
      (i) => (i > 2 ? R.QUAY : R.STONE),
      9,
    );
    g.lathe(
      [
        [8.1, -1.2],
        [8.1, 0.5],
        [7, 0.55],
      ],
      () => R.HULL,
      14,
    );
    for (let k = 0; k < 9; k++)
      g.blob(
        Math.cos(k * 0.7) * 12.5,
        -4.4 + (k % 3),
        Math.sin(k * 0.7) * 12.5,
        2.6,
        2 + (k % 2),
        2.4,
        R.STONE,
        6,
        4,
      );
    g.lathe(
      [
        [7, 0],
        [6.6, 2.5],
        [4.3, 2.5],
        [4.1, 9],
        [3.7, 15.5],
        [3.35, 22],
        [3, 28.5],
      ],
      (i) => (i === 3 || i === 5 ? R.ACC1 : R.HULL),
      14,
    );
    g.lathe(
      [
        [4.3, 28.5],
        [4.3, 29.4],
        [2.2, 29.4],
        [2.2, 33],
      ],
      (i) => (i < 2 ? R.METAL : R.LAMP),
      12,
      glow,
    );
    g.lathe(
      [
        [3, 33],
        [2.7, 34.2],
        [0.3, 36.5],
        [0.01, 38.5],
      ],
      () => R.ACC1,
      12,
    );
    g.pop();
  }
  // headland pines
  for (let k = 0; k < 150; k++) {
    const x = -270 - r() * 540,
      y = -80 + r() * 170;
    if (land(x, y) < 22 || nearest(x, y).d < 16) continue;
    pine(x, groundH(x, y) - 0.4, -y, 1.1 + r() * 0.8);
  }
  // tunnel mouth
  {
    const x = -262,
      y = 40;
    g.at(x, 2.6, -y);
    const o = { ao: 0.95 };
    g.box(-2, 0, 14.6, 5, 10.5, 10, R.CONCRETE, o);
    g.box(-2, 0, -14.6, 5, 10.5, 10, R.CONCRETE, o);
    g.box(-2, 6.2, 0, 5, 5.3, 20, R.CONCRETE, o);
    g.box(0.7, 6.2, 0, 0.5, 0.7, 20, R.ACC1);
    g.box(0.4, 11.3, 0, 1, 0.6, 40, R.LIGHTMETAL);
    g.quad([0.62, 7.5, 9], [0.62, 7.5, -9], [0.62, 9.7, -9], [0.62, 9.7, 9], R.CONCRETE, {
      layer: 'sign',
      uv: signUV(0),
      role2: R.CARBON,
    });
    g.pop();
  }

  // ---- cranes
  function crane(x: number, z: number, a: number, s: number, load = 0) {
    g.at(x, 2.6, z, a, s);
    const t = (p: V3[], w: number, role: number = R.ACC2) => g.tube(p, w, role, 4);
    for (const q of [4, -4]) {
      t(
        [
          [q, 0, 2.3],
          [q * 0.8, 15, 2.1],
        ],
        0.36,
      );
      t(
        [
          [q, 0, -2.3],
          [q * 0.8, 15, -2.1],
        ],
        0.36,
      );
      t(
        [
          [q, 6, 2.2],
          [q, 6, -2.2],
        ],
        0.2,
      );
      t(
        [
          [q, 6, 2.2],
          [q * 0.8, 15, -2.1],
        ],
        0.14,
      );
    }
    g.box(0, 15, 0, 9.5, 1.1, 7.5, R.ACC2);
    g.box(-1, 16.1, 0, 7, 4.2, 5, R.HULL);
    g.box(2.9, 17.4, 0, 1.6, 2.2, 3.4, R.GLASS);
    g.box(-5.2, 16.4, 0, 2.6, 2.6, 5.4, R.CARBON);
    t(
      [
        [-0.5, 20, 0],
        [0.5, 29, 0],
      ],
      0.5,
    );
    for (const q of [1, -1]) {
      t(
        [
          [3, 18.5, q * 1.2],
          [26, 34, q * 0.4],
        ],
        0.24,
      );
      t(
        [
          [3, 20.5, q * 0.9],
          [26, 34.6, q * 0.3],
        ],
        0.2,
      );
    }
    for (let i = 0; i < 9; i++) {
      const u = i / 9,
        v = (i + 1) / 9;
      t(
        [
          [3 + 23 * u, 18.5 + 15.5 * u, 1.2 - 0.8 * u],
          [3 + 23 * v, 20.5 + 14.1 * v, -0.9 + 0.6 * v],
        ],
        0.1,
      );
      t(
        [
          [3 + 23 * u, 20.5 + 14.1 * u, 0.9 - 0.6 * u],
          [3 + 23 * v, 18.5 + 15.5 * v, -1.2 + 0.8 * v],
        ],
        0.1,
      );
    }
    t(
      [
        [0.5, 29, 0],
        [26, 34.4, 0],
      ],
      0.09,
      R.METAL,
    );
    t(
      [
        [0.5, 29, 0],
        [-6, 19, 0],
      ],
      0.09,
      R.METAL,
    );
    t(
      [
        [26, 34, 0],
        [26, 13, 0],
      ],
      0.07,
      R.METAL,
    );
    g.box(26, 11.6, 0, 1, 1.5, 0.7, R.ACC1);
    if (load) {
      for (const q of [-2.4, 2.4])
        for (const u of [-1.05, 1.05])
          t(
            [
              [26 + u * 0.6, 11.7, q * 0.45],
              [26 + u, 10.0, q],
            ],
            0.035,
            R.METAL,
          );
      g.box(26, 7.42, 0, 2.5, 2.58, 6.2, load);
      g.box(26, 10.0, 0, 2.62, 0.16, 6.32, R.METAL);
      for (let q = -2.5; q <= 2.6; q += 0.5) g.box(26.01, 7.55, q, 2.56, 2.3, 0.06, R.CARBON);
      g.blob(26, 35.2, 0, 0.16, 0.2, 0.16, R.ACC1, 6, 4, glow);
    }
    g.pop();
  }
  crane(-122, 13, -0.12, 1.0, R.ACC3);
  crane(-204, 24, -0.6, 1.25);
  crane(602, 13, 0.05, 0.96, R.ACC2); // square to the quay: turned further, a leg stands on the road
  for (let k = 0; k < 14; k++) {
    const x = -212 + (k % 5) * 6.6,
      z = 12.6,
      l = Math.floor(k / 5);
    g.box(x, 2.7 + l * 2.6, z, 6.2, 2.55, 2.5, [R.ACC1, R.ACC3, R.WALL1, R.ACC2, R.HULL][(k * 3 + l) % 5]);
  }

  // ---- boats
  function yacht(x: number, z: number, L: number, a: number, band: number) {
    g.at(x, 0, z, a);
    const B = L * 0.125,
      F = L * 0.09 + 0.7,
      n = 12; // bow towards +Z
    const ringAt = (t: number, top: number): V3 => [B * (1 - Math.max(0, (t - 0.45) / 0.55) ** 2.2), top, 0],
      rings: V3[][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        w = Math.max(0.03, ringAt(t, 0)[0]),
        sh = F * (1 + 0.35 * t * t),
        z0 = (t - 0.5) * L,
        fl = 1 - 0.35 * t;
      rings.push([
        [w * fl * 0.8, -0.4, z0 - t * L * 0.07],
        [w * fl, sh * 0.35, z0 - t * L * 0.04],
        [w, sh, z0],
        [-w, sh, z0],
        [-w * fl, sh * 0.35, z0 - t * L * 0.04],
        [-w * fl * 0.8, -0.4, z0 - t * L * 0.07],
      ]);
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 5; j++)
        g.quad(
          rings[i][j],
          rings[i][j + 1],
          rings[i + 1][j + 1],
          rings[i + 1][j],
          j === 2 ? R.TRUNK : j === 0 || j === 4 ? band : R.HULL,
        );
    g.quad(rings[0][0], rings[0][2], rings[0][3], rings[0][5], R.HULL);
    const deck = (z0: number, z1: number, w: number, y: number, h: number) => {
      const q = (zz: number, yy: number, s: number): V3 => [w * s, yy, zz],
        rk = h * 0.7;
      for (const [ya, yb, role] of [
        [y, y + h * 0.35, R.HULL],
        [y + h * 0.35, y + h * 0.78, R.GLASS],
        [y + h * 0.78, y + h, R.HULL],
      ] as [number, number, number][]) {
        const f = (v: number) => z1 - ((v - y) / h) * rk;
        for (const s of [1, -1])
          g.quad(q(z0, ya, s), q(f(ya), ya, s * 0.8), q(f(yb), yb, s * 0.8), q(z0, yb, s), role);
        g.quad(q(f(ya), ya, -0.8), q(f(ya), ya, 0.8), q(f(yb), yb, 0.8), q(f(yb), yb, -0.8), role);
        g.quad(q(z0, ya, -1), q(z0, ya, 1), q(z0, yb, 1), q(z0, yb, -1), role);
      }
      g.quad(
        q(z0 - 0.8, y + h, 1.02),
        q(z1 - rk, y + h, 0.84),
        q(z1 - rk, y + h, -0.84),
        q(z0 - 0.8, y + h, -1.02),
        R.HULL,
      );
    };
    const h = L * 0.075 + 0.6;
    deck(-L * 0.36, L * 0.22, B * 0.82, F * 1.02, h);
    deck(-L * 0.28, L * 0.1, B * 0.68, F * 1.02 + h, h * 0.9);
    if (L > 22) deck(-L * 0.18, L * 0.02, B * 0.5, F * 1.02 + h * 1.9, h * 0.7);
    g.tube(
      [
        [0, F + h * 1.9, -L * 0.12],
        [0, F + h * 3.3, -L * 0.17],
      ],
      0.07,
      R.LIGHTMETAL,
      4,
    );
    g.pop();
  }
  function sail(x: number, z: number, L: number, a: number, up: boolean, role: number) {
    g.at(x, 0, z, a);
    const B = L * 0.13,
      n = 10,
      rings: V3[][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        w = Math.max(0.03, B * Math.sin(Math.PI * (0.22 + t * 0.78)) ** 0.8),
        y = 1.05 + 0.4 * t * t,
        z0 = (t - 0.5) * L;
      rings.push([
        [w * 0.5, -0.3, z0 * 0.92],
        [w, y, z0],
        [-w, y, z0],
        [-w * 0.5, -0.3, z0 * 0.92],
      ]);
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 3; j++)
        g.quad(
          rings[i][j],
          rings[i][j + 1],
          rings[i + 1][j + 1],
          rings[i + 1][j],
          j === 1 ? R.TRUNK : up ? role : R.HULL,
        );
    g.quad(rings[0][0], rings[0][1], rings[0][2], rings[0][3], R.HULL);
    g.box(0, 1.1, -L * 0.05, B, 0.6, L * 0.3, R.HULL);
    const M = L * 1.3;
    g.tube(
      [
        [0, 1, L * 0.08],
        [0, 1 + M, L * 0.08],
      ],
      0.075,
      R.LIGHTMETAL,
      5,
    );
    g.tube(
      [
        [0, 2.4, L * 0.08],
        [0, 2.3, -L * 0.38],
      ],
      0.09,
      R.LIGHTMETAL,
      5,
    );
    for (const e of [-L * 0.5, L * 0.5])
      g.tube(
        [
          [0, 1 + M, L * 0.08],
          [0, 1.3, e],
        ],
        0.02,
        R.METAL,
        3,
      );
    if (up)
      for (let i = 0; i < 8; i++) {
        const v = i / 8,
          w = (i + 1) / 8,
          bel = (q: number) => 0.9 * Math.sin(q * Math.PI) * L * 0.05,
          f = (q: number) => (1 - q) ** 0.8;
        g.quad(
          [0, 2.6 + (M - 2) * v, L * 0.07],
          [bel(v), 2.6 + (M - 2) * v, L * 0.07 - L * 0.44 * f(v)],
          [bel(w), 2.6 + (M - 2) * w, L * 0.07 - L * 0.44 * f(w)],
          [0, 2.6 + (M - 2) * w, L * 0.07],
          i === 5 ? R.ACC1 : R.HULL,
        );
        g.quad(
          [0, 1.8 + (M - 3) * v, L * 0.09 + L * 0.4 * (1 - v)],
          [bel(v), 1.8 + (M - 3) * v, L * 0.1],
          [bel(w), 1.8 + (M - 3) * w, L * 0.1],
          [0, 1.8 + (M - 3) * w, L * 0.09 + L * 0.4 * (1 - w)],
          role,
        );
      }
    g.pop();
  }
  for (let x = 560, k = 0; x > -110; k++) {
    if (x < 236 && x > 122) {
      x = 120;
      continue;
    }
    const big = k % 4 === 1,
      L = big ? 24 + r() * 9 : 11 + r() * 6;
    if (k % 3 === 2) sail(x, 18.5 + L / 2, L, (r() - 0.5) * 0.06, false, R.HULL);
    else yacht(x, 18.5 + L / 2, L, (r() - 0.5) * 0.05, [R.HULL, R.ACC3, R.CARBON, R.HULL, R.ACC1][k % 5]);
    x -= L * 0.26 + 5 + r() * 5;
  }
  for (const [x, z, L, a, c] of [
    [-20, 120, 13, 0.6, R.ACC1],
    [-240, 170, 15, 0.9, R.ACC2],
    [-420, 330, 16, 0.4, R.HULL],
    [60, 300, 14, 0.7, R.ACC3],
    [-560, 260, 14, 1.1, R.ACC1],
    [-160, 420, 17, 0.5, R.ACC2],
    [-900, 420, 17, 0.6, R.HULL],
  ] as unknown as [number, number, number, number, number][])
    sail(x, z, L, a, true, c);
  sail(196, 58, 12, 1.25, true, R.ACC1);
  sail(150, 96, 13, 0.9, true, R.HULL);
  sail(60, 74, 11, 1.1, true, R.ACC2);
  yacht(-330, 235, 42, 1.75, R.ACC3);
  yacht(-60, 210, 20, -1.2, R.ACC1);

  // ---- harbour shipping: a container ship riding at anchor off the quay, plus channel markers
  function cargoShip(x: number, z: number, L: number, a: number, hull: number) {
    g.at(x, 0, z, a);
    const B = L * 0.112,
      F = 3.4,
      n = 14,
      rings: V3[][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        bow = Math.max(0, (t - 0.78) / 0.22),
        taper = Math.max(0.17, Math.sqrt(Math.max(0, 1 - bow * bow))),
        w = B * taper,
        z0 = (t - 0.5) * L,
        rise = 1.5 * bow * bow;
      rings.push([
        [-w * 0.72, -1.8, z0 - t * L * 0.035],
        [-w, 0.25, z0 - t * L * 0.02],
        [-w, F + rise * 0.35, z0],
        [w, F + rise * 0.35, z0],
        [w, 0.25, z0 - t * L * 0.02],
        [w * 0.72, -1.8, z0 - t * L * 0.035],
      ]);
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 5; j++)
        g.quad(
          rings[i][j],
          rings[i][j + 1],
          rings[i + 1][j + 1],
          rings[i + 1][j],
          j === 2 ? R.TRUNK : j === 1 || j === 3 ? R.HULL : hull,
        );
    g.quad(rings[0][0], rings[0][2], rings[0][3], rings[0][5], hull);
    // deck cargo: weathered boxes stacked in bright port colours
    const cW = 2.42,
      cH = 2.56,
      cL = 6.0,
      cols = 5,
      rows = 6;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const cz = -L * 0.27 + r * cL,
          cx = (c - (cols - 1) / 2) * cW,
          stack = 1 + ((r * 7 + c * 5) % 3 === 0 ? 2 : (r * 3 + c) % 2);
        for (let h = 0; h < stack; h++) {
          const col = [R.ACC1, R.ACC3, R.ACC2, R.HULL, R.WALL1, R.WALL4, R.CARBON][
            (r * 3 + c * 5 + h * 2) % 7
          ];
          g.box(cx, F + 0.15 + h * cH, cz, cW * 0.93, cH * 0.95, cL * 0.92, col, {
            ao: 0.96,
            seed: ((r * 17 + c * 7 + h * 3) % 10) / 10,
          });
        }
      }
    const sz = -L * 0.36,
      sw = B * 0.92,
      sd = L * 0.105;
    g.box(0, F, sz, sw * 1.35, 4.9, sd, R.HULL, { ao: 0.95 });
    g.box(0, F + 4.9, sz, sw * 1.05, 2.9, sd * 1.35, R.HULL, { ao: 0.96 });
    g.box(0, F + 7.8, sz, sw * 0.78, 2.5, sd * 1.05, R.HULL, { ao: 0.96 });
    g.box(0, F + 10.3, sz, sw * 0.96, 0.34, sd * 1.28, R.LIGHTMETAL);
    for (let k = -2; k <= 2; k++) {
      g.box(k * sw * 0.16, F + 8.25, sz + sd * 0.68, sw * 0.24, 1.0, 0.16, R.GLASS);
      g.box(k * sw * 0.14, F + 5.4, sz + sd * 0.86, sw * 0.22, 0.86, 0.14, R.GLASS);
    }
    const fz = sz - L * 0.035;
    g.box(0, F + 10.6, fz, 2.6, 3.8, 3.4, R.ACC1);
    g.box(0, F + 12.3, fz, 2.66, 0.85, 3.46, R.HULL);
    g.box(0, F + 14.4, fz, 2.82, 0.22, 3.62, R.CARBON);
    g.tube(
      [
        [0, F + 10.6, sz + sd * 0.3],
        [0, F + 17.6, sz + sd * 0.24],
      ],
      0.12,
      R.LIGHTMETAL,
      5,
    );
    g.box(0, F + 15.2, sz + sd * 0.26, 3.8, 0.12, 0.12, R.LIGHTMETAL);
    g.blob(0, F + 17.8, sz + sd * 0.24, 0.18, 0.22, 0.18, R.ACC1, 6, 4, glow);
    for (const s of [-1, 1]) g.blob(s * sw * 0.82, F + 5.1, sz + 1.2, 0.62, 0.52, 2.1, R.ACC2, 8, 5);
    g.pop();
  }
  cargoShip(248, 132, 82, 1.12, R.ACC1);
  cargoShip(-520, 250, 48, 0.68, R.ACC3);
  function buoy(x: number, z: number, role: number) {
    g.at(x, 0, z);
    g.lathe(
      [
        [0.02, 0.0],
        [0.72, 0.25],
        [0.84, 0.82],
        [0.52, 1.22],
        [0.16, 1.58],
        [0.16, 2.42],
        [0.34, 2.48],
        [0.34, 2.72],
        [0.02, 2.8],
      ],
      (i) => (i === 4 || i === 5 ? R.LAMP : i >= 6 ? R.METAL : role),
      8,
    );
    g.pop();
  }
  for (const [x, z, c] of [
    [72, 74, R.ACC1],
    [178, 108, R.ACC2],
    [-26, 92, R.ACC2],
    [-196, 152, R.ACC1],
    [438, 78, R.ACC1],
    [372, 268, R.ACC2],
    [-276, 322, R.ACC1],
    [116, 342, R.ACC2],
    [-622, 172, R.ACC1],
  ] as [number, number, number][])
    buoy(x, z, c);

  // ---- hills behind the town
  hills(farG, -0.1, 3.35, 1080, 1800, 460, 3, R.FAR1);
  hills(farG, -0.25, 3.6, 1800, 2600, 660, 11, R.FAR2);

  // ---- upper town: pale houses climb the western and eastern slopes, tiny blocks read as a real horizon town
  {
    const ft = rng(31);
    const farHouse = (x: number, y: number, sc: number) => {
      const z = -y,
        b = groundH(x, y) - 0.7,
        w = (5 + ft() * 7) * sc,
        d = (5 + ft() * 7) * sc,
        hh = (4.2 + ft() * 5.6) * sc,
        role = ft() < 0.5 ? R.WALL2 : R.WALL3;
      farG.box(x, b, z, w, hh, d, role, { flag: FLAG.FAR });
      farG.box(x, b + hh, z, w * 0.86, 1.25 * sc, d * 0.86, ft() < 0.55 ? R.ROOF : R.ROOF2, {
        flag: FLAG.FAR,
      });
    };
    for (let k = 0; k < 320; k++) {
      const x = -760 + ft() * 1580,
        y = 290 + ft() * 470;
      if (land(x, y) < 24 || groundH(x, y) < 12 || (x < -255 && y < 150)) continue;
      if (nearest(x, y).d < 28 || Math.hypot(x + 170, y - 300) < 34) continue;
      farHouse(x, y, 0.85 + ft() * 0.75);
    }
  }
  // Hilltop fort watching over the bay: weathered bastion walls, a square keep with a pyramidal roof and a round tower.
  {
    const fx = -480,
      fy = 500,
      fb = groundH(fx, fy) - 1.6;
    g.at(fx, fb, -fy, 0.22);
    g.box(0, 0, 0, 46, 11, 28, R.STONE, { layer: 'facade', seed: 0.83, aoBase: 0.8, ao: 0.95, noTop: true });
    g.box(0, 11, 0, 48, 0.8, 30, R.CONCRETE, { ao: 0.95 });
    for (let k = -4; k <= 4; k++) {
      g.box(k * 5.4, 11.8, -14.2, 2.3, 1.8, 0.8, R.STONE);
      g.box(k * 5.4, 11.8, 14.2, 2.3, 1.8, 0.8, R.STONE);
    }
    for (let k = -2; k <= 2; k++) {
      g.box(-22.4, 11.8, k * 5.4, 0.8, 1.8, 2.3, R.STONE);
      g.box(22.4, 11.8, k * 5.4, 0.8, 1.8, 2.3, R.STONE);
    }
    g.at(-14, 11, 0);
    g.box(0, 0, 0, 9.5, 25, 9.5, R.STONE, { layer: 'facade', seed: 0.61, aoBase: 0.84 });
    g.box(0, 25, 0, 10.8, 0.95, 10.8, R.CONCRETE);
    for (const [ax, az] of [
      [-4.4, -4.4],
      [4.4, -4.4],
      [4.4, 4.4],
      [-4.4, 4.4],
    ])
      g.box(ax, 25.95, az, 1.7, 2.3, 1.7, R.STONE);
    g.lathe(
      [
        [6.0, 25.95],
        [0.02, 32.5],
      ],
      () => R.ROOF,
      4,
    );
    g.pop();
    g.at(15, 11, 0);
    g.lathe(
      [
        [4.3, 0],
        [4.0, 9.4],
        [4.7, 9.8],
        [4.7, 11],
        [0.02, 11.2],
      ],
      (i) => (i >= 4 ? R.ROOF2 : R.WALL2),
      12,
    );
    g.pop();
    g.pop();
  }
  // ---- extra cypress and umbrella pines on the upper slopes and the headland
  {
    const tr = rng(37);
    for (let k = 0; k < 130; k++) {
      const x = -690 + tr() * 1440,
        y = 230 + tr() * 470;
      if (
        land(x, y) < 20 ||
        nearest(x, y).d < 18 ||
        Math.hypot(x + 170, y - 300) < 28 ||
        Math.hypot(x + 480, y - 500) < 34
      )
        continue;
      const h = groundH(x, y) - 0.35;
      if (tr() < 0.52) pine(x, h, -y, 0.9 + tr() * 0.7);
      else cypress(x, h, -y, 6.2 + tr() * 5.2);
    }
  }
  // ---- street trees, hedges and wild grass along the climb and the headland
  {
    const v = rng(43),
      home = (x: number, y: number, m: number) =>
        lots.some(([a, b, q]) => Math.abs(a - x) < q + m && Math.abs(b - y) < q + m);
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
      to: 22,
      rows: 3,
      open: (x, y, m) =>
        land(x, y) > 6 &&
        !(y > 34 && y < 58 && x > -178 && x < 648) &&
        y > 13 &&
        !event.taken(x, y, m) &&
        !home(x, y, m) &&
        tunnelRoof(x, y) < 0,
      kind: (x, y, i, out) => {
        const h = groundH(x, y),
          pick = v();
        if (out < 5) {
          if (pick < 0.5) {
            tuft(g, v, x, h, -y, 0.7 + v() * 0.4);
            tuft(g, v, x + 1, h, -y + 0.6, 0.6);
          } else if (pick < 0.62) tree(g, v, x, h, -y, 5 + v() * 1.5);
        } else if (pick < 0.34) tree(g, v, x, h, -y, 6 + v() * 4);
        else if (pick < 0.5) cypress(x, h, -y, 7 + v() * 4);
        else if (pick < 0.62 && x < -240) pine(x, h, -y, 1.1 + v() * 0.5);
        else if (pick < 0.8) {
          const tx = circuit.tx[i] * 2.2,
            ty = circuit.ty[i] * 2.2;
          hedge(
            g,
            v,
            [x - tx, groundH(x - tx, y - ty), -y + ty],
            [x + tx, groundH(x + tx, y + ty), -y - ty],
            1.1 + v() * 0.5,
          );
        } else tuft(g, v, x, h, -y, 0.9);
      },
    });
  }
  return { near: g.build(), far: farG.build(), fans, lights };
}
