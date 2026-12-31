// Draws the Aftergrid typeface from strokes and writes it as font files: node tools/make/typeface.mjs
// Every letter is an original drawing: a path of straight strokes with squared, rounded corners. One set of
// drawings makes all three weights, because positions are shares of the letter's box rather than fixed numbers.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const CAP = 700,
  XH = 520,
  ASC = 745,
  DESC = -185;
const MASTERS = [
  {
    file: 'aftergrid-text',
    style: 'Medium',
    weight: 500,
    V: 98,
    H: 83,
    W: 474,
    R: 170,
    Ri: 84,
    side: 50,
    shear: 0,
  },
  {
    file: 'aftergrid-bold',
    style: 'Bold',
    weight: 700,
    V: 134,
    H: 110,
    W: 504,
    R: 178,
    Ri: 62,
    side: 45,
    shear: 0,
  },
  {
    file: 'aftergrid-display',
    style: 'Black Italic',
    weight: 900,
    V: 178,
    H: 138,
    W: 610,
    R: 190,
    Ri: 46,
    side: 40,
    shear: Math.tan((11 * Math.PI) / 180),
  },
];

// ---- the drawings. x and y run 0 to 1 between stroke centres; an end placed exactly at 0 or 1 reaches the edge.
// A third value rounds that corner (1 = full). "o" closes the path. T and D are the ascender and descender lines.
const T = 9,
  D = -9;
const s = (...p) => ({ p }),
  o = (...p) => ({ p, closed: true });
const box = (l = 1, r = 1, b = 0, t = 1) => o([0, b, l], [1, b, r], [1, t, r], [0, t, l]);
const upper = {
  A: [1.04, [s([0, 0], [0.4, 1, 0.35], [1, 1, 1], [1, 0]), s([0.2, 0.32], [1, 0.32])]],
  B: [
    1,
    [o([0, 0], [1, 0, 1], [1, 0.52, 1], [0, 0.52]), o([0, 0.52], [0.94, 0.52, 1], [0.94, 1, 1], [0, 1])],
  ],
  C: [1, [s([1, 0.7], [1, 1, 1], [0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 0.3])]],
  D: [1.04, [o([0, 0], [1, 0, 1], [1, 1, 1], [0, 1])]],
  E: [0.9, [s([1, 1], [0, 1], [0, 0], [1, 0]), s([0, 0.51], [0.92, 0.51])]],
  F: [0.88, [s([1, 1], [0, 1], [0, 0]), s([0, 0.48], [0.9, 0.48])]],
  G: [1.03, [s([1, 0.74], [1, 1, 1], [0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 0.49], [0.5, 0.49])]],
  H: [1.03, [s([0, 0], [0, 1]), s([1, 0], [1, 1]), s([0, 0.51], [1, 0.51])]],
  I: [0, [s([0, 0], [0, 1])]],
  J: [0.9, [s([1, 1], [1, 0, 1], [0, 0, 1], [0, 0.32])]],
  K: [1.03, [s([0, 0], [0, 1]), s([0.08, 0.36], [0.94, 1]), s([0.36, 0.56], [0.98, 0])]],
  L: [0.86, [s([0, 1], [0, 0], [1, 0])]],
  M: [1.42, [s([0, 0], [0, 1]), s([1, 0], [1, 1]), s([0.04, 1], [0.47, 0.24]), s([0.96, 1], [0.53, 0.24])]],
  N: [1.06, [s([0, 0], [0, 1]), s([1, 0], [1, 1]), s([0.04, 1], [0.96, 0])]],
  O: [1.05, [box()]],
  P: [0.98, [s([0, 0], [0, 1], [1, 1, 1], [1, 0.38, 1], [0, 0.38])]],
  Q: [1.05, [box(), s([0.7, 0.34], [0.7, -0.3])]],
  R: [1.01, [s([0, 0], [0, 1], [1, 1, 1], [1, 0.4, 1], [0, 0.4]), s([0.42, 0.44], [0.96, 0])]],
  S: [
    0.98,
    [s([1, 0.75], [1, 1, 1], [0, 1, 1], [0, 0.515, 0.9], [1, 0.515, 0.9], [1, 0, 1], [0, 0, 1], [0, 0.25])],
  ],
  T: [0.94, [s([0, 1], [1, 1]), s([0.5, 0], [0.5, 1])]],
  U: [1.03, [s([0, 1], [0, 0, 1], [1, 0, 1], [1, 1])]],
  V: [1.06, [s([0, 1], [0.44, 0]), s([1, 1], [0.56, 0])]],
  W: [1.56, [s([0, 1], [0.25, 0]), s([0.5, 1], [0.29, 0]), s([0.5, 1], [0.71, 0]), s([1, 1], [0.75, 0])]],
  X: [1.05, [s([0, 1], [1, 0]), s([1, 1], [0, 0])]],
  Y: [1.03, [s([0, 1], [0.5, 0.36]), s([1, 1], [0.5, 0.36]), s([0.5, 0], [0.5, 0.46])]],
  Z: [0.95, [s([0, 1], [1, 1]), s([0, 0], [1, 0]), s([0.94, 1], [0.06, 0])]],
  0: [0.96, [box()]],
  1: [0.96, [s([0.06, 1], [0.54, 1], [0.54, 0]), s([0, 0], [1, 0])]],
  2: [0.96, [s([0, 0.74], [0, 1, 1], [1, 1, 1], [1, 0.52, 0.9], [0, 0.52, 0.9], [0, 0], [1, 0])]],
  3: [
    0.96,
    [s([0, 0.76], [0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1], [0, 0.24]), s([0.28, 0.52], [1, 0.52])],
  ],
  4: [0.96, [s([0.56, 1], [0, 0.27], [1, 0.27]), s([0.76, 0.62], [0.76, 0])]],
  5: [0.96, [s([1, 1], [0, 1], [0, 0.55], [1, 0.55, 1], [1, 0, 1], [0, 0, 1], [0, 0.22])]],
  6: [0.96, [s([1, 0.77], [1, 1, 1], [0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 0.56, 1], [0, 0.56])]],
  7: [0.96, [s([0, 1], [1, 1]), s([0.98, 1], [0.34, 0])]],
  8: [0.96, [box(1, 1, 0, 0.52), o([0.04, 0.52, 1], [0.96, 0.52, 1], [0.96, 1, 1], [0.04, 1, 1])]],
  9: [0.96, [s([0, 0.23], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0.44, 1], [1, 0.44])]],
};
const lower = {
  a: [0.94, [s([0.06, 1], [1, 1, 1], [1, 0]), o([1, 0], [1, 0.56], [0, 0.56, 1], [0, 0, 1])]],
  b: [0.97, [s([0, 0], [0, T]), o([0, 0], [1, 0, 1], [1, 1, 1], [0, 1])]],
  c: [0.88, [s([1, 1], [0, 1, 1], [0, 0, 1], [1, 0])]],
  d: [0.97, [s([1, 0], [1, T]), o([0, 0, 1], [1, 0], [1, 1], [0, 1, 1])]],
  e: [0.95, [s([0.96, 0], [0, 0, 1], [0, 1, 1], [1, 1, 1], [1, 0.46], [0, 0.46])]],
  f: [0.62, [s([1, T], [0.34, T, 1], [0.34, 0]), s([0, 1], [1, 1])]],
  g: [0.97, [o([0, 0, 1], [1, 0], [1, 1], [0, 1, 1]), s([1, 1], [1, D, 1], [0.06, D])]],
  h: [0.95, [s([0, 0], [0, T]), s([0, 1], [1, 1, 1], [1, 0])]],
  i: [0, [s([0, 0], [0, 1]), { dot: [0, 'up'] }]],
  j: [0.36, [s([1, 1], [1, D, 1], [-0.2, D]), { dot: [1, 'up'] }]],
  k: [0.93, [s([0, 0], [0, T]), s([0.08, 0.36], [0.92, 1]), s([0.36, 0.56], [0.96, 0])]],
  l: [0.4, [s([0, T], [0, 0, 0.8], [1, 0])]],
  m: [1.46, [s([0, 0], [0, 1]), s([0, 1], [0.5, 1, 0.8], [0.5, 0]), s([0.5, 1], [1, 1, 1], [1, 0])]],
  n: [0.95, [s([0, 0], [0, 1]), s([0, 1], [1, 1, 1], [1, 0])]],
  o: [0.97, [box()]],
  p: [0.97, [s([0, D], [0, 1]), o([0, 0], [1, 0, 1], [1, 1, 1], [0, 1])]],
  q: [0.97, [s([1, D], [1, 1]), o([0, 0, 1], [1, 0], [1, 1], [0, 1, 1])]],
  r: [0.62, [s([0, 0], [0, 1], [1, 1])]],
  s: [0.88, [s([0.98, 1], [0, 1, 0.9], [0, 0.5, 0.8], [1, 0.5, 0.8], [1, 0, 0.9], [0.02, 0])]],
  t: [0.64, [s([0.34, 1.42], [0.34, 0, 1], [1, 0]), s([0, 1], [1, 1])]],
  u: [0.95, [s([0, 1], [0, 0, 1], [1, 0]), s([1, 0], [1, 1])]],
  v: [0.98, [s([0, 1], [0.44, 0]), s([1, 1], [0.56, 0])]],
  w: [1.44, [s([0, 1], [0.25, 0]), s([0.5, 1], [0.29, 0]), s([0.5, 1], [0.71, 0]), s([1, 1], [0.75, 0])]],
  x: [0.97, [s([0, 1], [1, 0]), s([1, 1], [0, 0])]],
  y: [0.95, [s([0, 1], [0, 0, 1], [1, 0]), s([1, 1], [1, D, 1], [0.06, D])]],
  z: [0.88, [s([0, 1], [1, 1]), s([0, 0], [1, 0]), s([0.94, 1], [0.06, 0])]],
};
/** Marks are plain polygons or strokes in font units, written as functions of the weight. */
const marks = (m) => {
  const { V, H } = m,
    dot = Math.max(V, H) * 1.06,
    r = (x, y, w, h) => ({
      poly: [
        [x, y],
        [x, y + h],
        [x + w, y + h],
        [x + w, y],
      ],
    }),
    mid = 262;
  const line = (x0, y0, x1, y1, w = H) => {
    const dx = x1 - x0,
      dy = y1 - y0,
      l = Math.hypot(dx, dy),
      nx = ((-dy / l) * w) / 2,
      ny = ((dx / l) * w) / 2;
    return {
      poly: [
        [x0 + nx, y0 + ny],
        [x1 + nx, y1 + ny],
        [x1 - nx, y1 - ny],
        [x0 - nx, y0 - ny],
      ],
    };
  };
  const tri = (...p) => ({ poly: p }),
    tail = (x) => ({
      poly: [
        [x, dot],
        [x + dot, dot],
        [x + dot * 0.72, -H * 1.05],
        [x + dot * 0.1, -H * 1.05],
      ],
    });
  const chev = (x, dir, n = 250) => {
    const a = dir > 0 ? x : x + n * 0.62,
      b = dir > 0 ? x + n * 0.62 : x;
    return [line(a, mid + n * 0.6, b, mid - H * 0.12), line(a, mid - n * 0.6, b, mid + H * 0.12)];
  };
  return {
    ' ': [142 + V * 0.2, []],
    '\u00a0': [142 + V * 0.2, []],
    '.': [dot, [r(0, 0, dot, dot)]],
    ',': [dot, [tail(0)]],
    ':': [dot, [r(0, 0, dot, dot), r(0, XH - dot - 40, dot, dot)]],
    ';': [dot, [tail(0), r(0, XH - dot - 40, dot, dot)]],
    '·': [dot, [r(0, mid - dot / 2, dot, dot)]],
    '…': [dot * 3 + 160, [r(0, 0, dot, dot), r(dot + 80, 0, dot, dot), r(2 * dot + 160, 0, dot, dot)]],
    '!': [
      dot,
      [r(0, 0, dot, dot), tri([0, CAP], [dot, CAP], [dot * 0.84, dot * 1.5], [dot * 0.16, dot * 1.5])],
    ],
    "'": [dot * 0.9, [tri([0, CAP], [dot * 0.9, CAP], [dot * 0.72, CAP - 230], [dot * 0.18, CAP - 230])]],
    '’': [dot * 0.9, [tri([0, CAP], [dot * 0.9, CAP], [dot * 0.56, CAP - 240], [dot * 0.02, CAP - 240])]],
    '"': [
      dot * 2.1,
      [0, 1.2].map((k) =>
        tri(
          [k * dot, CAP],
          [(k + 0.9) * dot, CAP],
          [(k + 0.72) * dot, CAP - 230],
          [(k + 0.18) * dot, CAP - 230],
        ),
      ),
    ],
    '-': [270, [r(0, mid - H / 2, 270, H)]],
    '–': [430, [r(0, mid - H / 2, 430, H)]],
    '—': [680, [r(0, mid - H / 2, 680, H)]],
    _: [470, [r(0, -120, 470, H * 0.8)]],
    '−': [420, [r(0, 350 - H / 2, 420, H)]],
    '+': [420, [r(0, 350 - H / 2, 420, H), r(210 - V * 0.42, 140, V * 0.84, 420)]],
    '=': [420, [r(0, 415 - H * 0.35, 420, H * 0.82), r(0, 215 - H * 0.35, 420, H * 0.82)]],
    '×': [360, [line(20, 180, 340, 500), line(20, 500, 340, 180)]],
    '/': [330, [line(20, -40, 310, CAP + 40, V * 0.86)]],
    '|': [V * 0.8, [r(0, -120, V * 0.8, 900)]],
    '(': [
      210 + V * 0.4,
      [
        {
          stroke: s([1, 1], [0, 0.82, 0.6], [0, 0.18, 0.6], [1, 0]),
          frame: [0, -90, 210 + V * 0.4, CAP + 60],
        },
      ],
    ],
    ')': [
      210 + V * 0.4,
      [
        {
          stroke: s([0, 1], [1, 0.82, 0.6], [1, 0.18, 0.6], [0, 0]),
          frame: [0, -90, 210 + V * 0.4, CAP + 60],
        },
      ],
    ],
    '%': [
      790,
      [
        { stroke: box(0.6, 0.6), frame: [0, 330, 320, CAP], thin: 0.78 },
        { stroke: box(0.6, 0.6), frame: [470, 0, 790, 370], thin: 0.78 },
        line(210, -10, 580, CAP + 10, V * 0.7),
      ],
    ],
    '°': [270, [{ stroke: box(0.7, 0.7), frame: [0, 430, 270, CAP], thin: 0.7 }]],
    '?': [
      430 + V * 0.5,
      [
        {
          stroke: s([0, 0.6], [0, 1, 1], [1, 1, 1], [1, 0.3, 0.9], [0.4, 0.3], [0.4, 0]),
          frame: [0, dot * 1.25, 430 + V * 0.5, CAP],
          thin: 0.86,
        },
        r((430 + V * 0.5) * 0.4 - dot * 0.1, 0, dot, dot),
      ],
    ],
    '&': [
      600,
      [
        {
          stroke: s(
            [1, 0],
            [0.1, 0.74, 0.5],
            [0.1, 1, 0.8],
            [0.68, 1, 0.8],
            [0.68, 0.62, 0.8],
            [0, 0.4, 0.6],
            [0, 0, 0.9],
            [0.72, 0, 0.7],
            [0.96, 0.44],
          ),
          frame: [0, 0, 600, CAP],
          thin: 0.9,
        },
      ],
    ],
    '#': [
      520,
      [
        line(150, 0, 210, CAP, V * 0.7),
        line(330, 0, 390, CAP, V * 0.7),
        r(20, 430, 490, H * 0.8),
        r(0, 200, 490, H * 0.8),
      ],
    ],
    '‹': [155 + H * 0.7, chev(H * 0.35, -1)],
    '›': [155 + H * 0.7, chev(H * 0.35, 1)],
    '<': [155 + H * 0.7, chev(H * 0.35, -1)],
    '>': [155 + H * 0.7, chev(H * 0.35, 1)],
    '→': [
      520,
      [
        r(0, mid - H / 2, 440, H),
        line(320, mid + 190, 505, mid - H * 0.18),
        line(320, mid - 190, 505, mid + H * 0.18),
      ],
    ],
    '←': [
      520,
      [
        r(80, mid - H / 2, 440, H),
        line(200, mid + 190, 15, mid - H * 0.18),
        line(200, mid - 190, 15, mid + H * 0.18),
      ],
    ],
    '↑': [460, [r(230 - V / 2, 0, V, 540), line(35, 350, 240, 560), line(425, 350, 220, 560)]],
    '↓': [460, [r(230 - V / 2, 20, V, 540), line(35, 210, 240, 0), line(425, 210, 220, 0)]],
    '▲': [380, [tri([0, 130], [190, 470], [380, 130])]],
    '▼': [380, [tri([0, 470], [380, 470], [190, 130])]],
    '◀': [330, [tri([330, 100], [0, 290], [330, 480])]],
    '▶': [330, [tri([0, 100], [0, 480], [330, 290])]],
  };
};
const accents = {
  á: ['a', 1],
  é: ['e', 1],
  í: ['i', 1],
  ó: ['o', 1],
  ú: ['u', 1],
  ñ: ['n', 2],
  É: ['E', 1],
  Á: ['A', 1],
  Ó: ['O', 1],
  Ñ: ['N', 2],
};

// ---- strokes to outlines
const line2 = (p, d, q, e) => {
  const k = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(k) < 1e-6) return null;
  const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / k;
  return [p[0] + d[0] * t, p[1] + d[1] * t];
};
/** Returns contours of { x, y, on } points. frame is the letter's box: left, bottom, right, top. */
function outline(stroke, m, frame, lowerCase, thin = 1) {
  const V = m.V * thin,
    H = m.H * thin,
    [x0, y0, x1, y1] = frame,
    flat = x1 - x0 <= V + 0.5;
  const X = (v) => (flat ? x0 + V / 2 : x0 + V / 2 + v * (x1 - x0 - V)),
    Y = (v) => (v === T ? ASC - H / 2 : v === D ? DESC + H / 2 : y0 + H / 2 + v * (y1 - y0 - H));
  const P = stroke.p.map(([x, y, r = 0]) => ({ x: X(x), y: Y(y), r, u: x, v: y })),
    n = P.length,
    closed = !!stroke.closed,
    segs = closed ? n : n - 1;
  const dir = [],
    half = [];
  for (let i = 0; i < segs; i++) {
    const a = P[i],
      b = P[(i + 1) % n],
      dx = b.x - a.x,
      dy = b.y - a.y,
      l = Math.hypot(dx, dy);
    dir.push([dx / l, dy / l]);
    half.push(Math.hypot((V / 2) * (dy / l), (H / 2) * (dx / l)));
  }
  const off = (i, side) => {
    const d = dir[i],
      h = half[i] * side;
    return [P[i].x - d[1] * h, P[i].y + d[0] * h];
  };
  // Ends are cut level with the line they stand on, so diagonals sit flat and stems reach the very edge.
  const end = (i, seg, side) => {
    const q = P[i],
      d = dir[seg],
      start = off(seg, side),
      upright = Math.abs(d[1]) > 0.5;
    if (upright) {
      const at = q.v === T ? ASC : q.v === D ? DESC : q.v === 0 ? y0 : q.v === 1 ? y1 : q.y;
      return line2(start, d, [0, at], [1, 0]);
    }
    const at = q.u === 0 ? x0 : q.u === 1 ? x1 : q.x;
    return line2(start, d, [at, 0], [0, 1]);
  };
  const sideOf = (side) => {
    const out = [],
      corner = (i, before, after) => {
        const a = off(before, side),
          b = off(after, side),
          c = line2(a, dir[before], b, dir[after]) ?? b,
          turn = dir[before][0] * dir[after][1] - dir[before][1] * dir[after][0],
          outer = turn * side < 0;
        const long = (k) => {
            const q = P[k],
              w = P[(k + 1) % n];
            return Math.hypot(w.x - q.x, w.y - q.y);
          },
          room = Math.min(long(before), long(after)) * 0.5 + (outer ? half[before] : -half[before]);
        const r = Math.max(0, Math.min(P[i].r * (outer ? m.R : m.Ri) * (lowerCase ? 0.92 : 1), room));
        if (r < 4) {
          out.push({ x: c[0], y: c[1], on: 1 });
          return;
        }
        // two curves per corner, a little squarer than a circle
        const A = [c[0] - dir[before][0] * r, c[1] - dir[before][1] * r],
          B = [c[0] + dir[after][0] * r, c[1] + dir[after][1] * r],
          k = 0.6;
        const ca = [A[0] + (c[0] - A[0]) * k, A[1] + (c[1] - A[1]) * k],
          cb = [B[0] + (c[0] - B[0]) * k, B[1] + (c[1] - B[1]) * k];
        out.push(
          { x: A[0], y: A[1], on: 1 },
          { x: ca[0], y: ca[1], on: 0 },
          { x: (ca[0] + cb[0]) / 2, y: (ca[1] + cb[1]) / 2, on: 1 },
          { x: cb[0], y: cb[1], on: 0 },
          { x: B[0], y: B[1], on: 1 },
        );
      };
    if (!closed) {
      const e = end(0, 0, side);
      out.push({ x: e[0], y: e[1], on: 1 });
    }
    for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) corner(i, (i - 1 + segs) % segs, i % segs);
    if (!closed) {
      const e = end(n - 1, segs - 1, side);
      out.push({ x: e[0], y: e[1], on: 1 });
    }
    return out;
  };
  const L = sideOf(1),
    R = sideOf(-1);
  if (!closed) return [wind(L.concat(R.reverse()), true)];
  const big = Math.abs(area(L)) > Math.abs(area(R)) ? L : R,
    small = big === L ? R : L;
  return [wind(big, true), wind(small, false)];
}
const area = (c) =>
  c.reduce((a, p, i) => {
    const q = c[(i + 1) % c.length];
    return a + p.x * q.y - q.x * p.y;
  }, 0) / 2;
const wind = (c, clockwise) => (area(c) < 0 === clockwise ? c : c.slice().reverse());

function glyphs(m) {
  const out = new Map(),
    italic = (cs) =>
      cs.map((c) => c.map((p) => ({ x: Math.round(p.x + p.y * m.shear), y: Math.round(p.y), on: p.on })));
  const add = (ch, w, contours, side = m.side) => {
    const shift = side - m.shear * 180;
    out.set(ch, {
      w: Math.round(w + side * 2),
      c: italic(contours.map((c) => c.map((p) => ({ ...p, x: p.x + side })))).map((c) =>
        c.map((p) => ({ ...p, x: Math.round(p.x + shift - side) })),
      ),
    });
  };
  const draw = (def, h, low) => {
    const W = Math.max(m.V, def[0] * m.W),
      cs = [];
    for (const q of def[1]) {
      if (q.dot) {
        const x = q.dot[0] ? W - m.V : 0,
          b = XH + (ASC - XH - m.H) * 0.62;
        cs.push(
          wind(
            [
              [x, b],
              [x + m.V, b],
              [x + m.V, b + m.H * 1.02],
              [x, b + m.H * 1.02],
            ].map(([x, y]) => ({ x, y, on: 1 })),
            true,
          ),
        );
      } else cs.push(...outline(q, m, [0, 0, W, h], low));
    }
    return [W, cs];
  };
  for (const [ch, def] of Object.entries(upper)) add(ch, ...draw(def, CAP, false));
  for (const [ch, def] of Object.entries(lower)) add(ch, ...draw(def, XH, true));
  // numbers all take the same room, so a running clock never jitters
  for (const [ch, [w, parts]] of Object.entries(marks(m)))
    add(
      ch,
      w,
      parts.flatMap((q) =>
        q.poly
          ? [
              wind(
                q.poly.map(([x, y]) => ({ x, y, on: 1 })),
                true,
              ),
            ]
          : outline(q.stroke, m, q.frame, false, q.thin ?? 1),
      ),
    );
  for (const [ch, [base, kind]] of Object.entries(accents)) {
    const [W, cs] = draw(
        base === 'i' ? [0, [lower.i[1][0]]] : (upper[base] ?? lower[base]),
        upper[base] ? CAP : XH,
        !upper[base],
      ),
      y = (upper[base] ? CAP : XH) + 48,
      c = W / 2;
    const top =
      kind === 1
        ? [
            [c - m.V * 0.35, y],
            [c + m.V * 0.45, y],
            [c + m.V * 1.15, y + 130],
            [c + m.V * 0.05, y + 130],
          ]
        : [
            [c - 150, y + 10],
            [c + 150, y + 10],
            [c + 150, y + 10 + m.H * 0.8],
            [c - 150, y + 10 + m.H * 0.8],
          ];
    add(ch, W, [
      ...cs,
      wind(
        top.map(([x, y]) => ({ x, y, on: 1 })),
        true,
      ),
    ]);
  }
  return out;
}

// ---- a TrueType file by hand, wrapped as WOFF
const pairs = {
  AT: -55,
  AV: -45,
  AY: -50,
  TA: -95,
  VA: -90,
  YA: -95,
  PA: -80,
  FA: -80,
  LT: -80,
  LV: -60,
  LY: -70,
  RT: -22,
  RV: -18,
  RY: -22,
  To: -60,
  Te: -60,
  Ta: -60,
  Tr: -40,
  Tu: -40,
  Vo: -30,
  Va: -34,
  Ve: -30,
  Yo: -45,
  Ya: -45,
  'P.': -90,
  'F.': -90,
  'T.': -70,
  'V.': -70,
  'r.': -50,
  ra: -8,
  LA: 20,
  KA: 10,
  DA: -45,
  OA: -45,
  BA: -30,
  '7.': -60,
  74: -40,
};
function ttf(m) {
  const set = glyphs(m),
    chars = [...set.keys()].sort((a, b) => a.codePointAt(0) - b.codePointAt(0)),
    box0 = [
      [60, 0],
      [60, 700],
      [440, 700],
      [440, 0],
    ].map(([x, y]) => ({ x, y, on: 1 }));
  const list = [{ w: 500, c: [wind(box0, true)] }, ...chars.map((c) => set.get(c))],
    idx = new Map(chars.map((c, i) => [c, i + 1]));
  const B = () => {
    const b = [];
    return {
      b,
      u8: (v) => b.push(v & 255),
      u16: (v) => b.push((v >> 8) & 255, v & 255),
      u32: (v) => b.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255),
      tag: (t) => {
        for (const c of t) b.push(c.charCodeAt(0));
      },
      done: () => Buffer.from(b),
    };
  };
  const glyf = B(),
    loca = B(),
    hmtx = B();
  let maxP = 0,
    maxC = 0,
    X0 = 1e4,
    Y0 = 1e4,
    X1 = -1e4,
    Y1 = -1e4,
    adv = 0;
  for (const g of list) {
    loca.u32(glyf.b.length);
    const pts = g.c.flat();
    let x0 = 0;
    if (pts.length) {
      const xs = pts.map((p) => p.x),
        ys = pts.map((p) => p.y);
      x0 = Math.min(...xs);
      const y0 = Math.min(...ys),
        x1 = Math.max(...xs),
        y1 = Math.max(...ys);
      X0 = Math.min(X0, x0);
      Y0 = Math.min(Y0, y0);
      X1 = Math.max(X1, x1);
      Y1 = Math.max(Y1, y1);
      maxP = Math.max(maxP, pts.length);
      maxC = Math.max(maxC, g.c.length);
      glyf.u16(g.c.length);
      [x0, y0, x1, y1].forEach(glyf.u16);
      let e = -1;
      for (const c of g.c) {
        e += c.length;
        glyf.u16(e);
      }
      glyf.u16(0);
      pts.forEach((p, i) => glyf.u8(p.on | (i === 0 ? 0x40 : 0)));
      let px = 0;
      for (const p of pts) {
        glyf.u16(p.x - px);
        px = p.x;
      }
      let py = 0;
      for (const p of pts) {
        glyf.u16(p.y - py);
        py = p.y;
      }
      while (glyf.b.length % 4) glyf.u8(0);
    }
    hmtx.u16(g.w);
    hmtx.u16(x0);
    adv = Math.max(adv, g.w);
  }
  loca.u32(glyf.b.length);
  const n = list.length,
    created = 3880000000;
  const head = B();
  head.u32(0x10000);
  head.u32(0x10000);
  head.u32(0);
  head.u32(0x5f0f3cf5);
  head.u16(0x000b);
  head.u16(1000);
  head.u32(0);
  head.u32(created);
  head.u32(0);
  head.u32(created);
  [X0, Y0, X1, Y1].forEach(head.u16);
  head.u16((m.weight >= 700 ? 1 : 0) | (m.shear ? 2 : 0));
  head.u16(8);
  head.u16(2);
  head.u16(1);
  head.u16(0);
  const hhea = B();
  hhea.u32(0x10000);
  hhea.u16(880);
  hhea.u16(-240);
  hhea.u16(0);
  hhea.u16(adv);
  hhea.u16(0);
  hhea.u16(0);
  hhea.u16(X1);
  hhea.u16(1);
  for (let i = 0; i < 7; i++) hhea.u16(0);
  hhea.u16(n);
  const maxp = B();
  maxp.u32(0x10000);
  maxp.u16(n);
  maxp.u16(maxP);
  maxp.u16(maxC);
  [0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0].forEach(maxp.u16);
  // cmap format 4
  const codes = chars.map((c) => c.codePointAt(0)),
    runs = [];
  for (const c of codes) {
    const r = runs.at(-1),
      g = idx.get(String.fromCodePoint(c));
    if (r && c === r.end + 1) r.end = c;
    else runs.push({ start: c, end: c, g });
  }
  runs.push({ start: 0xffff, end: 0xffff, g: 0x10000 });
  const k = runs.length,
    pow = 2 ** Math.floor(Math.log2(k)),
    sub = B();
  sub.u16(4);
  sub.u16(16 + k * 8);
  sub.u16(0);
  sub.u16(k * 2);
  sub.u16(pow * 2);
  sub.u16(Math.log2(pow));
  sub.u16(k * 2 - pow * 2);
  runs.forEach((r) => sub.u16(r.end));
  sub.u16(0);
  runs.forEach((r) => sub.u16(r.start));
  runs.forEach((r) => sub.u16(r.end === 0xffff ? 1 : r.g - r.start));
  runs.forEach(() => sub.u16(0));
  const cmap = B();
  cmap.u16(0);
  cmap.u16(1);
  cmap.u16(3);
  cmap.u16(1);
  cmap.u32(12);
  cmap.b.push(...sub.b);
  const name = B(),
    full = `Aftergrid ${m.style}`,
    recs = [
      [0, 'Copyright 2026 the Aftergrid authors. MIT licence.'],
      [1, 'Aftergrid'],
      [2, m.style],
      [3, full],
      [4, full],
      [5, 'Version 1.0'],
      [6, full.replace(/ /g, '')],
    ];
  name.u16(0);
  name.u16(recs.length);
  name.u16(6 + recs.length * 12);
  let at = 0;
  for (const [id, t] of recs) {
    name.u16(3);
    name.u16(1);
    name.u16(0x409);
    name.u16(id);
    name.u16(t.length * 2);
    name.u16(at);
    at += t.length * 2;
  }
  for (const [, t] of recs) for (const c of t) name.u16(c.charCodeAt(0));
  const os2 = B();
  os2.u16(4);
  os2.u16(520);
  os2.u16(m.weight);
  os2.u16(5);
  os2.u16(0);
  [650, 600, 0, 75, 650, 600, 0, 350, 50, 300].forEach(os2.u16);
  os2.u16(0);
  for (let i = 0; i < 10; i++) os2.u8(0);
  os2.u32(0x80000003);
  os2.u32(0);
  os2.u32(0);
  os2.u32(0);
  os2.tag('AFGR');
  os2.u16(m.shear ? (m.weight >= 700 ? 0x21 : 1) : m.weight >= 700 ? 0x20 : 0x40);
  os2.u16(32);
  os2.u16(0xfb00 > 0 ? Math.min(0xffff, codes.at(-1)) : 0);
  os2.u16(800);
  os2.u16(-200);
  os2.u16(0);
  os2.u16(880);
  os2.u16(240);
  os2.u32(1);
  os2.u32(0);
  os2.u16(XH);
  os2.u16(CAP);
  os2.u16(0);
  os2.u16(32);
  os2.u16(2);
  const post = B();
  post.u32(0x30000);
  post.u32(m.shear ? 0xfff50000 : 0);
  post.u16(-100);
  post.u16(50);
  post.u32(0);
  post.u32(0);
  post.u32(0);
  post.u32(0);
  post.u32(0);
  const ks = Object.entries(pairs)
      .filter(([p]) => idx.has(p[0]) && idx.has(p[1]))
      .map(([p, v]) => [idx.get(p[0]), idx.get(p[1]), v])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    kp = 2 ** Math.floor(Math.log2(ks.length)),
    kern = B();
  kern.u16(0);
  kern.u16(1);
  kern.u16(0);
  kern.u16(14 + ks.length * 6);
  kern.u16(1);
  kern.u16(ks.length);
  kern.u16(kp * 6);
  kern.u16(Math.log2(kp));
  kern.u16((ks.length - kp) * 6);
  for (const [a, b, v] of ks) {
    kern.u16(a);
    kern.u16(b);
    kern.u16(v);
  }
  const tables = { 'OS/2': os2, cmap, glyf, head, hhea, hmtx, kern, loca, maxp, name, post },
    sum = (buf) => {
      let t = 0;
      for (let i = 0; i < buf.length; i += 4)
        t =
          (t +
            (((buf[i] << 24) | ((buf[i + 1] ?? 0) << 16) | ((buf[i + 2] ?? 0) << 8) | (buf[i + 3] ?? 0)) >>>
              0)) >>>
          0;
      return t;
    };
  const tags = Object.keys(tables).sort(),
    dirs = tags.map((t) => {
      const d = tables[t].done();
      return { t, d, c: sum(d) };
    });
  // checksum of the whole font, as it would be laid out unwrapped
  const N = tags.length,
    p2 = 2 ** Math.floor(Math.log2(N)),
    sfnt = B();
  sfnt.u32(0x10000);
  sfnt.u16(N);
  sfnt.u16(p2 * 16);
  sfnt.u16(Math.log2(p2));
  sfnt.u16(N * 16 - p2 * 16);
  let offset = 12 + N * 16;
  for (const q of dirs) {
    sfnt.tag(q.t);
    sfnt.u32(q.c);
    sfnt.u32(offset);
    sfnt.u32(q.d.length);
    q.at = offset;
    offset += (q.d.length + 3) & ~3;
  }
  const raw = Buffer.alloc(offset);
  sfnt.done().copy(raw);
  for (const q of dirs) q.d.copy(raw, q.at);
  const adj = (0xb1b0afba - sum(raw)) >>> 0;
  const h = dirs.find((q) => q.t === 'head');
  h.d.writeUInt32BE(adj, 8);
  // WOFF 1
  const packed = dirs.map((q) => {
      const z = deflateSync(q.d, { level: 9 });
      return { ...q, z: z.length < q.d.length ? z : q.d };
    }),
    w = B();
  let total = 44 + N * 20;
  for (const q of packed) {
    q.at = total;
    total += (q.z.length + 3) & ~3;
  }
  w.tag('wOFF');
  w.u32(0x10000);
  w.u32(total);
  w.u16(N);
  w.u16(0);
  w.u32(offset);
  w.u16(1);
  w.u16(0);
  for (let i = 0; i < 5; i++) w.u32(0);
  for (const q of packed) {
    w.tag(q.t);
    w.u32(q.at);
    w.u32(q.z.length);
    w.u32(q.d.length);
    w.u32(q.c);
  }
  const file = Buffer.alloc(total);
  w.done().copy(file);
  for (const q of packed) q.z.copy(file, q.at);
  return { file, n: chars.length };
}
for (const m of MASTERS) {
  const { file, n } = ttf(m),
    path = new URL(`../../src/ui/fonts/${m.file}.woff`, import.meta.url);
  writeFileSync(path, file);
  console.log(`${m.file}.woff`, n, 'characters', (file.length / 1024).toFixed(1), 'kB');
}
