// Port Maren street circuit, first draft. Pure data and maths, no Three.js.
// Metres. x = east, y = north, h = height above the sea.
export type P = { x: number; y: number; h: number };
/** A street corner: two straights meeting at (x, y), rounded to radius r. */
export type Corner = P & { r: number; name?: string };

export const CORNERS: Corner[] = [
  { x: -190, y: 0, h: 3, r: 17, name: 'Crane Chicane' }, { x: -222, y: 40, h: 3, r: 17 },
  { x: -420, y: 40, h: 3, r: 260, name: 'Headland Tunnel' }, { x: -640, y: -18, h: 5, r: 260 },
  { x: -770, y: -44, h: 6.5, r: 13, name: 'Lighthouse Hairpin' }, { x: -776, y: -16, h: 8, r: 13 },
  { x: -644, y: 14, h: 14, r: 20, name: 'Rope Street' }, { x: -640, y: 92, h: 20, r: 15 },
  { x: -486, y: 104, h: 29, r: 16 }, { x: -470, y: 186, h: 35, r: 17 },
  { x: -330, y: 196, h: 42, r: 40 }, { x: -262, y: 250, h: 45, r: 34, name: 'Bell Square' },
  { x: -96, y: 252, h: 46, r: 17 }, { x: -84, y: 176, h: 43, r: 17 },
  { x: 60, y: 172, h: 37, r: 95, name: 'The Terraces' }, { x: 190, y: 226, h: 29, r: 80 }, { x: 330, y: 168, h: 20, r: 80 },
  { x: 540, y: 196, h: 8, r: 16, name: 'Fishmarket' }, { x: 548, y: 104, h: 4, r: 17 },
  { x: 634, y: 92, h: 3, r: 17, name: 'Basin' }, { x: 640, y: 0, h: 3, r: 18, name: 'Harbour Gate' },
];

export type Sample = P & { s: number; tx: number; ty: number; k: number };

/** Closed centre line resampled to an even step. k is signed curvature (positive = left). */
export function buildCircuit(step = 2): { samples: Sample[]; length: number } {
  const n = CORNERS.length, raw: P[] = [];
  const cut = CORNERS.map((c, i) => {
    const a = CORNERS[(i - 1 + n) % n], b = CORNERS[(i + 1) % n];
    const l1 = Math.hypot(c.x - a.x, c.y - a.y), l2 = Math.hypot(b.x - c.x, b.y - c.y);
    const u = { x: (c.x - a.x) / l1, y: (c.y - a.y) / l1 }, w = { x: (b.x - c.x) / l2, y: (b.y - c.y) / l2 };
    const turn = Math.atan2(u.x * w.y - u.y * w.x, u.x * w.x + u.y * w.y);
    return { u, w, turn, d: Math.abs(Math.tan(turn / 2)) * c.r, l2 };
  });
  for (let i = 0; i < n; i++) {
    const c = CORNERS[i], k = cut[i], b = CORNERS[(i + 1) % n], kb = cut[(i + 1) % n], side = Math.sign(k.turn);
    if (k.d + kb.d > k.l2) throw new Error(`corners ${i} and ${(i + 1) % n} overlap by ${(k.d + kb.d - k.l2).toFixed(1)} m`);
    const sx = c.x - k.u.x * k.d, sy = c.y - k.u.y * k.d, cx = sx - k.u.y * side * c.r, cy = sy + k.u.x * side * c.r;
    const steps = Math.max(2, Math.ceil(Math.abs(k.turn) * c.r));
    for (let j = 0; j <= steps; j++) {
      const a = (k.turn * j) / steps, dx = sx - cx, dy = sy - cy;
      raw.push({ x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a), h: c.h });
    }
    const m = k.l2 - k.d - kb.d, parts = Math.max(1, Math.round(m / 4));
    for (let j = 1; j < parts; j++) {
      const t = j / parts;
      raw.push({ x: c.x + k.w.x * (k.d + m * t), y: c.y + k.w.y * (k.d + m * t), h: c.h + (b.h - c.h) * t });
    }
  }
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const p = raw[i - 1], q = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(q.x - p.x, q.y - p.y, q.h - p.h));
  }
  const length = cum[raw.length], count = Math.round(length / step), out: Sample[] = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = (i / count) * length;
    while (cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j]), p = raw[j], q = raw[(j + 1) % raw.length];
    out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, h: p.h + (q.h - p.h) * t, s, tx: 0, ty: 0, k: 0 });
  }
  // light smoothing removes spline ripple
  for (let pass = 0; pass < 12; pass++) {
    const c = out.map((o) => ({ ...o }));
    out.forEach((o, i) => {
      const a = c[(i - 1 + count) % count], b = c[(i + 1) % count];
      o.x = (a.x + 2 * c[i].x + b.x) / 4; o.y = (a.y + 2 * c[i].y + b.y) / 4; o.h = (a.h + 2 * c[i].h + b.h) / 4;
    });
  }
  out.forEach((o, i) => {
    const a = out[(i - 1 + count) % count], b = out[(i + 1) % count], l = Math.hypot(b.x - a.x, b.y - a.y);
    o.tx = (b.x - a.x) / l; o.ty = (b.y - a.y) / l;
  });
  out.forEach((o, i) => {
    const a = out[(i - 2 + count) % count], b = out[(i + 2) % count];
    o.k = Math.asin(Math.max(-1, Math.min(1, a.tx * b.ty - a.ty * b.tx))) / (4 * length / count);
  });
  return { samples: out, length };
}

/** Point-mass lap estimate. The racing line opens each corner, so curvature is eased. */
export function estimateLap(samples: Sample[], length: number, ease = 0.72) {
  const n = samples.length, ds = length / n, top = 86;
  const grip = (v: number) => 17 + 0.0032 * v * v;
  const v = samples.map((p) => {
    const k = Math.abs(p.k) * ease;
    const d = k - 0.0032;
    return d <= 0 ? top : Math.min(top, Math.sqrt(17 / d));
  });
  for (let lap = 0; lap < 2; lap++) for (let i = 0; i < n; i++) {
    const a = v[i], drive = Math.min(12, 900 / Math.max(a, 1)) - 0.00125 * a * a;
    v[(i + 1) % n] = Math.min(v[(i + 1) % n], Math.sqrt(a * a + 2 * drive * ds));
  }
  for (let lap = 0; lap < 2; lap++) for (let i = n - 1; i >= 0; i--) {
    const b = v[(i + 1) % n];
    v[i] = Math.min(v[i], Math.sqrt(b * b + 2 * (grip(b) * 0.85) * ds));
  }
  return { time: v.reduce((t, x) => t + ds / x, 0), v };
}
