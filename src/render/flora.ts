// Trees, hedges, grass and hills. Foliage is drawn on cards cut out by the leaf texture, round a dark solid heart, and lit as one soft volume.
import { clamp, lerp } from '../core/maths.ts';
import type { Builder, V3 } from './builder.ts';
import { FLAG, ROLE as R } from './roles.ts';

type Rand = () => number;
/** Corners of the leaf sheet: broad leaves, needles, a palm frond, grass. */
const SHEET = { broad: [0, 0], needle: [0.5, 0], frond: [0, 0.5], grass: [0.5, 0.5] } as const;
const card = (kind: keyof typeof SHEET, flip = false): [number, number][] => {
  const [u, v] = SHEET[kind],
    e = 0.004,
    a = u + e,
    b = u + 0.5 - e;
  return flip
    ? [
        [b, v + 0.5 - e],
        [a, v + 0.5 - e],
        [a, v + e],
        [b, v + e],
      ]
    : [
        [a, v + 0.5 - e],
        [b, v + 0.5 - e],
        [b, v + e],
        [a, v + e],
      ];
};
const unit = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** A cloud of leaf cards filling an ellipsoid, all shaded as if they were its surface. */
function canopy(
  g: Builder,
  r: Rand,
  kind: 'broad' | 'needle',
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  n: number,
  size: number,
  roles: [number, number] = [R.TREE, R.TREE2],
) {
  g.blob(x, y, z, rx * 0.66, ry * 0.68, rx * 0.66, R.TREE, 7, 4, { ao: 0.45 });
  for (let k = 0; k < n; k++) {
    const up = 1 - (2 * (k + 0.5)) / n,
      a = k * 2.39996 + r() * 0.7,
      s = Math.sqrt(1 - up * up),
      d: V3 = [Math.cos(a) * s, up, Math.sin(a) * s],
      p: V3 = [x + d[0] * rx * 0.76, y + d[1] * ry * 0.76, z + d[2] * rx * 0.76],
      h = size * (0.8 + r() * 0.45);
    // face mostly outwards, with some turn and tilt so no card is seen edge-on from everywhere
    const out = unit([d[0] + (r() - 0.5) * 0.9, d[1] * 0.7 + (r() - 0.5) * 0.7, d[2] + (r() - 0.5) * 0.9]),
      side = unit([out[2], 0, -out[0]]),
      top: V3 = [
        out[1] * side[2] - out[2] * side[1],
        out[2] * side[0] - out[0] * side[2],
        out[0] * side[1] - out[1] * side[0],
      ];
    const at = (u: number, v: number): V3 => [
        p[0] + (side[0] * u + top[0] * v) * h,
        p[1] + (side[1] * u + top[1] * v) * h,
        p[2] + (side[2] * u + top[2] * v) * h,
      ],
      c = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)] as const,
      light = c.map((q) => unit([(q[0] - x) / rx, (q[1] - y) / ry + 0.35, (q[2] - z) / rx])),
      shade = c.map((q) => clamp(0.62 + ((q[1] - y) / ry) * 0.42, 0.3, 1));
    g.quad(
      ...c,
      roles[k % 3 ? 0 : 1],
      { layer: 'leaf', role2: roles[1], seed: r(), ao: shade, uv: card(kind, r() < 0.5) },
      light,
    );
  }
}

/** A street or park tree, 6 to 12 m tall. */
export function tree(g: Builder, r: Rand, x: number, y: number, z: number, h = 8) {
  g.at(x, y, z, r() * 6.28);
  const w = h * 0.34,
    t = h * 0.42;
  g.tube(
    [
      [0, -0.4, 0],
      [0.06 * h * 0.3, t * 0.55, 0],
      [0, t, 0.02 * h],
    ],
    h * 0.026,
    R.TRUNK,
    6,
  );
  for (const a of [0.4, 2.5, 4.6])
    g.tube(
      [
        [0, t * 0.86, 0],
        [Math.cos(a) * w * 0.4, t + h * 0.14, Math.sin(a) * w * 0.4],
      ],
      h * 0.013,
      R.TRUNK,
      4,
    );
  canopy(g, r, 'broad', 0, h * 0.68, 0, w, h * 0.3, 15, h * 0.155);
  canopy(
    g,
    r,
    'broad',
    w * 0.5 * (r() - 0.5),
    h * 0.86,
    w * 0.5 * (r() - 0.5),
    w * 0.62,
    h * 0.18,
    8,
    h * 0.13,
  );
  g.pop();
}
/** Umbrella pine: a bare leaning trunk under a flat dark crown. */
export function stonePine(g: Builder, r: Rand, x: number, y: number, z: number, h = 9) {
  g.at(x, y, z, r() * 6.28);
  g.tube(
    [
      [0, -0.4, 0],
      [h * 0.05, h * 0.4, 0],
      [h * 0.03, h * 0.78, 0],
    ],
    h * 0.027,
    R.TRUNK,
    6,
  );
  for (const a of [0.2, 2.3, 4.4])
    g.tube(
      [
        [h * 0.035, h * 0.6, 0],
        [Math.cos(a) * h * 0.24, h * 0.8, Math.sin(a) * h * 0.24],
      ],
      h * 0.012,
      R.TRUNK,
      4,
    );
  canopy(g, r, 'needle', h * 0.03, h * 0.86, 0, h * 0.42, h * 0.13, 15, h * 0.15);
  g.pop();
}
export function cypressTree(g: Builder, r: Rand, x: number, y: number, z: number, h = 9) {
  const wide = (t: number) =>
      h *
      0.082 *
      Math.min(1, 0.55 + t * 2.2) *
      Math.sqrt(Math.max(0, 1 - ((Math.max(t, 0.25) - 0.25) / 0.76) ** 2)),
    N = 64;
  g.at(x, y, z, r() * 6.28);
  g.tube(
    [
      [0, -0.2, 0],
      [0, h * 0.08, 0],
    ],
    h * 0.02,
    R.TRUNK,
    6,
  );
  g.lathe(
    [0.02, 0.1, 0.3, 0.55, 0.8, 0.95].map((t) => [wide(t) * 0.6 + 0.01, h * t] as [number, number]),
    () => R.TREE,
    6,
    { ao: 0.3 },
  );
  // sprays pressed upright against the tree, overlapping like shingles so the core never shows
  for (let k = 0; k < N; k++) {
    const t = (k + 0.5) / N,
      a = k * 2.39996 + r() * 0.5,
      w = wide(t),
      s = h * (0.062 - t * 0.022) * (0.85 + r() * 0.3),
      c = Math.cos(a),
      e = Math.sin(a),
      y0 = 0.05 * h + t * h * 0.9,
      n = unit([c, 0.3, e]),
      d = 0.72 + r() * 0.22,
      at = (u: number, v: number): V3 => [
        c * w * (d - v * 0.14) - e * u * s,
        y0 + v * s * 1.6,
        e * w * (d - v * 0.14) + c * u * s,
      ];
    g.quad(
      at(-1, -1),
      at(1, -1),
      at(1, 1),
      at(-1, 1),
      R.TREE,
      {
        layer: 'leaf',
        role2: R.TREE,
        seed: r(),
        ao: [0.62, 0.62, 0.95, 0.95],
        uv: card('needle', k % 2 > 0),
      },
      [n, n, n, n],
    );
  }
  g.pop();
}
/** Date palm: a ringed trunk and arching fronds, the old ones hanging brown underneath. */
export function palmTree(g: Builder, r: Rand, x: number, y: number, z: number, h = 8) {
  const lx = (r() - 0.5) * h * 0.18,
    lz = (r() - 0.5) * h * 0.16,
    path: V3[] = Array.from({ length: 6 }, (_, i) => {
      const t = i / 5;
      return [x + lx * t * t, y - 0.3 + (h + 0.3) * t, z + lz * t * t];
    });
  path.slice(0, -1).forEach((p, i) => g.tube([p, path[i + 1]], 0.25 - i * 0.02, R.TRUNK, 8));
  const [cx, cy, cz] = path[5],
    n = 17,
    turn = r() * 6;
  g.blob(cx, cy, cz, 0.36, 0.42, 0.36, R.TRUNK, 7, 4, { ao: 0.7 });
  for (let k = 0; k < n; k++) {
    const old = k >= n - 4,
      a = turn + k * 2.39996,
      rise = old ? -0.5 : 1.25 - (k / n) * 1.35,
      L = old ? 1.7 : 2.7 + r() * 0.7,
      c = Math.cos(a),
      s = Math.sin(a),
      W = 0.62,
      uv = card('frond');
    const at = (t: number, u: number): V3 => {
      const out = L * (t - t * t * 0.18),
        drop = rise * L * t * 0.55 - t * t * L * 0.62;
      return [cx + c * out - s * u * W, cy + 0.15 + drop - Math.abs(u) * 0.2 * t, cz + s * out + c * u * W];
    };
    for (let i = 0; i < 4; i++)
      for (const e of [-1, 1]) {
        const t0 = i / 4,
          t1 = (i + 1) / 4,
          v = (t: number) => uv[0][1] + (uv[2][1] - uv[0][1]) * t,
          m = (uv[0][0] + uv[1][0]) / 2,
          edge = e < 0 ? uv[0][0] : uv[1][0],
          nn = unit([c * t0 * 0.8 - s * e * 0.3, 1, s * t0 * 0.8 + c * e * 0.3]);
        g.quad(
          at(t0, 0),
          at(t1, 0),
          at(t1, e),
          at(t0, e),
          old ? R.TRUNK : R.TREE,
          {
            layer: 'leaf',
            role2: old ? R.TRUNK : R.TREE2,
            seed: r(),
            ao: old ? 0.6 : 0.75 + t0 * 0.25,
            uv: [
              [m, v(t0)],
              [m, v(t1)],
              [edge, v(t1)],
              [edge, v(t0)],
            ],
          },
          [nn, nn, nn, nn],
        );
      }
  }
}
/** A clipped hedge from one point to another. */
export function hedge(g: Builder, r: Rand, a: V3, b: V3, h = 1.3) {
  const was = g.small;
  g.small = true;
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]),
    n = Math.max(1, Math.round(L / 1.5)),
    ry = Math.atan2(-(b[2] - a[2]), b[0] - a[0]),
    mid = (t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  for (let k = 0; k < n; k++) {
    const p = mid((k + 0.5) / n);
    g.at(p[0], p[1], p[2], ry);
    g.box(0, 0, 0, L / n + 0.02, h * 0.86, 0.7, R.TREE, { ao: 0.55, aoBase: 0.35 });
    for (const s of [-1, 1]) {
      const nn = unit([0, 0.5, s]);
      g.quad(
        [-0.85, 0.02, s * 0.38],
        [0.85, 0.02, s * 0.38],
        [0.85, h, s * 0.42],
        [-0.85, h, s * 0.42],
        R.TREE,
        { layer: 'leaf', role2: R.TREE2, seed: r(), ao: [0.5, 0.5, 1, 1], uv: card('broad', r() < 0.5) },
        [nn, nn, nn, nn],
      );
    }
    g.quad(
      [-0.85, h * 0.9, 0.42],
      [0.85, h * 0.9, 0.42],
      [0.85, h * 0.92, -0.42],
      [-0.85, h * 0.92, -0.42],
      R.TREE2,
      { layer: 'leaf', role2: R.TREE2, seed: r(), uv: card('broad') },
    );
    g.pop();
  }
  g.small = was;
}
/** Long grass, for the foot of fences and the edges of dunes. */
export function tuft(g: Builder, r: Rand, x: number, y: number, z: number, h = 0.7) {
  const was = g.small;
  g.small = true;
  for (let k = 0; k < 2; k++) {
    const a = r() * 3.14 + k * 1.5,
      c = Math.cos(a) * h * 0.9,
      s = Math.sin(a) * h * 0.9,
      up: V3 = [0, 1, 0];
    g.quad(
      [x - c, y - 0.05, z - s],
      [x + c, y - 0.05, z + s],
      [x + c, y + h, z + s],
      [x - c, y + h, z - s],
      R.GRASS,
      { layer: 'leaf', role2: R.TREE2, seed: r(), ao: [0.55, 0.55, 1, 1], uv: card('grass', k > 0) },
      [up, up, up, up],
    );
  }
  g.small = was;
}

const bit = (i: number, j: number, s: number) => {
  const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
const noise = (x: number, y: number, s: number) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j,
    u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b);
  return lerp(lerp(bit(i, j, s), bit(i + 1, j, s), u), lerp(bit(i, j + 1, s), bit(i + 1, j + 1, s), u), v);
};
/**
 * A range of hills standing round part of the horizon: real slopes with spurs and gullies, so the light changes across
 * them. Angles run anticlockwise from east, `top` is the height of the highest summits.
 */
export function hills(
  g: Builder,
  a0: number,
  a1: number,
  near: number,
  far: number,
  top: number,
  seed: number,
  role: number,
  cx = 0,
  cy = 0,
) {
  const A = Math.max(24, Math.round((Math.abs(a1 - a0) * (near + far)) / 2 / 48)),
    B = 12,
    turn = (i: number) => lerp(a0, a1, i / A),
    reach = (j: number) => lerp(near, far, (j / B) ** 1.25);
  const height = (a: number, d: number) => {
    const x = Math.cos(a) * d,
      y = Math.sin(a) * d,
      t = clamp((d - near) / (far - near)),
      end = Math.sin(Math.PI * clamp((a - a0) / (a1 - a0))) ** 0.45,
      long = noise(x / 520, y / 520, seed),
      ridge = 1 - Math.abs(noise(x / 260, y / 260, seed + 3) * 2 - 1),
      spur = 1 - Math.abs(noise(x / 105, y / 105, seed + 9) * 2 - 1);
    return (
      -6 +
      top *
        end *
        Math.sin(Math.PI * Math.min(0.62, t * 0.62)) ** 1.15 *
        (0.34 + long * 0.5 + ridge * 0.34 * long + spur * 0.13)
    );
  };
  const P = (i: number, j: number): V3 => {
      const a = turn(i),
        d = reach(j);
      return [cx + Math.cos(a) * d, height(a, d), -(cy + Math.sin(a) * d)];
    },
    N = (i: number, j: number): V3 => {
      const a = P(i - 0.5, j),
        b = P(i + 0.5, j),
        c = P(i, Math.max(0, j - 0.5)),
        d = P(i, j + 0.5),
        u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]],
        n = unit([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
      return n[1] < 0 ? [-n[0], -n[1], -n[2]] : n;
    };
  const p = Array.from({ length: A + 1 }, (_, i) => Array.from({ length: B + 1 }, (_, j) => P(i, j))),
    n = p.map((row, i) => row.map((_, j) => N(i, j)));
  for (let i = 0; i < A; i++)
    for (let j = 0; j < B; j++)
      g.quad(p[i][j], p[i + 1][j], p[i + 1][j + 1], p[i][j + 1], role, { flag: FLAG.FAR }, [
        n[i][j],
        n[i + 1][j],
        n[i + 1][j + 1],
        n[i][j + 1],
      ]);
}

/** Plant both sides of a lap: `kind` is asked at each spot and does the planting. Spots keep clear of the walls, of buildings and of each other. */
export function planting(o: {
  n: number;
  step: number;
  at: (i: number, off: number) => readonly [number, number];
  nearest: (x: number, y: number) => { d: number };
  wall: number;
  r: Rand;
  every: number;
  from: number;
  to: number;
  rows: number;
  open: (x: number, y: number, m: number) => boolean;
  kind: (x: number, y: number, i: number, out: number) => void;
}) {
  const { r } = o;
  for (let i = 0; i < o.n; i += o.every / o.step)
    for (const side of [-1, 1])
      for (let q = 0; q < o.rows; q++) {
        const out = o.wall + o.from + (o.to - o.from) * ((q + r()) / o.rows),
          [x, y] = o.at(Math.round(i + r() * (o.every / o.step)) % o.n, side * out);
        if (o.nearest(x, y).d < o.wall + o.from - 0.2 || !o.open(x, y, 1.6)) continue;
        o.kind(x, y, Math.round(i) % o.n, out - o.wall);
      }
}
