// Track geometry generated from a venue's corner list. Map axes: x = east, y = north, h = height above the sea, in metres.
// Pure data and maths: no Three.js here.
import { DEFAULT_VENUE_ID, PORT_MAREN, venueById, type Venue } from './venues.ts';
export type { Corner, Venue } from './venues.ts';

export const START_X = PORT_MAREN.start.x;

export class Circuit {
  readonly venue: Venue;
  readonly n: number;
  readonly step: number;
  readonly length: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly h: Float64Array;
  /** Unit tangent, signed curvature (left positive) and slope (rise per metre). */
  readonly tx: Float64Array;
  readonly ty: Float64Array;
  readonly k: Float64Array;
  readonly slope: Float64Array;
  /** Where kerbs are: +1 left edge, -1 right edge, as strengths from 0 to 1. */
  readonly kerbL: Float32Array;
  readonly kerbR: Float32Array;
  readonly tunnel: Uint8Array;
  readonly half: number;
  readonly wall: number;
  readonly names: { s: number; name: string }[] = [];

  constructor(step = 2, venue: Venue | string = DEFAULT_VENUE_ID) {
    const V = typeof venue === 'string' ? venueById(venue) : venue;
    this.venue = V;
    this.half = V.half;
    this.wall = V.wall;
    const corners = V.corners,
      N = corners.length,
      rx: number[] = [],
      ry: number[] = [],
      rh: number[] = [];
    const add = (x: number, y: number, h: number) => {
      rx.push(x);
      ry.push(y);
      rh.push(h);
    };
    const cut = corners.map((c, i) => {
      const a = corners[(i - 1 + N) % N],
        b = corners[(i + 1) % N],
        l1 = Math.hypot(c.x - a.x, c.y - a.y),
        l2 = Math.hypot(b.x - c.x, b.y - c.y);
      const ux = (c.x - a.x) / l1,
        uy = (c.y - a.y) / l1,
        wx = (b.x - c.x) / l2,
        wy = (b.y - c.y) / l2,
        turn = Math.atan2(ux * wy - uy * wx, ux * wx + uy * wy);
      return { ux, uy, wx, wy, turn, d: Math.abs(Math.tan(turn / 2)) * c.r, l2 };
    });
    for (let i = 0; i < N; i++) {
      const c = corners[i],
        k = cut[i],
        b = corners[(i + 1) % N],
        kb = cut[(i + 1) % N],
        side = Math.sign(k.turn);
      if (k.d + kb.d > k.l2) throw new Error(`Corners ${i} and ${(i + 1) % N} overlap`);
      const sx = c.x - k.ux * k.d,
        sy = c.y - k.uy * k.d,
        cx = sx - k.uy * side * c.r,
        cy = sy + k.ux * side * c.r,
        steps = Math.max(2, Math.ceil(Math.abs(k.turn) * c.r));
      for (let j = 0; j <= steps; j++) {
        const a = (k.turn * j) / steps,
          dx = sx - cx,
          dy = sy - cy;
        add(cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a), c.h);
      }
      const m = k.l2 - k.d - kb.d,
        parts = Math.max(1, Math.round(m / 4));
      for (let j = 1; j < parts; j++) {
        const t = j / parts;
        add(c.x + k.wx * (k.d + m * t), c.y + k.wy * (k.d + m * t), c.h + (b.h - c.h) * t);
      }
    }
    const M = rx.length,
      cum = [0];
    for (let i = 1; i <= M; i++)
      cum.push(cum[i - 1] + Math.hypot(rx[i % M] - rx[i - 1], ry[i % M] - ry[i - 1]));
    const n = (this.n = Math.round(cum[M] / step)),
      len = cum[M];
    let X = new Float64Array(n),
      Y = new Float64Array(n),
      H = new Float64Array(n);
    for (let i = 0, j = 0; i < n; i++) {
      const s = (i / n) * len;
      while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / (cum[j + 1] - cum[j]),
        q = (j + 1) % M;
      X[i] = rx[j] + (rx[q] - rx[j]) * t;
      Y[i] = ry[j] + (ry[q] - ry[j]) * t;
      H[i] = rh[j] + (rh[q] - rh[j]) * t;
    }
    // easing: a little on the plan so corners have a turn-in, a lot on the height so crests are smooth at speed
    const blur = (a: Float64Array, passes: number) => {
      for (let p = 0; p < passes; p++) {
        const c = a.slice();
        for (let i = 0; i < n; i++) a[i] = (c[(i - 1 + n) % n] + 2 * c[i] + c[(i + 1) % n]) / 4;
      }
      return a;
    };
    this.x = blur(X, 14);
    this.y = blur(Y, 14);
    this.h = blur(H, 160);
    this.length = 0;
    for (let i = 0; i < n; i++)
      this.length += Math.hypot(this.x[(i + 1) % n] - this.x[i], this.y[(i + 1) % n] - this.y[i]);
    this.step = this.length / n;
    this.tx = new Float64Array(n);
    this.ty = new Float64Array(n);
    this.k = new Float64Array(n);
    this.slope = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n,
        b = (i + 1) % n,
        dx = this.x[b] - this.x[a],
        dy = this.y[b] - this.y[a],
        l = Math.hypot(dx, dy);
      this.tx[i] = dx / l;
      this.ty[i] = dy / l;
      this.slope[i] = (this.h[b] - this.h[a]) / l;
    }
    for (let i = 0; i < n; i++) {
      const a = (i - 2 + n) % n,
        b = (i + 2) % n;
      this.k[i] =
        Math.asin(Math.max(-1, Math.min(1, this.tx[a] * this.ty[b] - this.ty[a] * this.tx[b]))) /
        (4 * this.step);
    }
    // kerbs: inside of each corner, and outside where cars run wide on the way out
    this.kerbL = new Float32Array(n);
    this.kerbR = new Float32Array(n);
    for (let i = 0; i < n; i++)
      if (Math.abs(this.k[i]) > 1 / 150) {
        const left = this.k[i] > 0,
          inside = left ? this.kerbL : this.kerbR,
          outside = left ? this.kerbR : this.kerbL;
        for (let j = -4; j <= 4; j++) inside[(i + j + n) % n] = 1;
        for (let j = 6; j <= 16; j++) outside[(i + j) % n] = Math.max(outside[(i + j) % n], 0.99);
      }
    for (const a of [this.kerbL, this.kerbR])
      for (let p = 0; p < 2; p++) {
        const c = a.slice();
        for (let i = 0; i < n; i++) a[i] = Math.min(1, (c[(i - 1 + n) % n] + 2 * c[i] + c[(i + 1) % n]) / 4);
      }
    const tun = V.tunnel;
    this.tunnel = new Uint8Array(n);
    if (tun)
      for (let i = 0; i < n; i++)
        this.tunnel[i] =
          this.h[i] < tun.hMax &&
          this.x[i] > tun.x0 &&
          this.x[i] < tun.x1 &&
          this.y[i] > tun.y0 &&
          this.y[i] < tun.y1
            ? 1
            : 0;
    // distance 0 is the start line, the sample closest to the venue's start point
    let at = 0,
      best = 1e18;
    for (let i = 0; i < n; i++) {
      const d = (this.x[i] - V.start.x) ** 2 + (this.y[i] - V.start.y) ** 2;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    const roll = (a: Float64Array | Float32Array | Uint8Array) => {
      const c = a.slice();
      for (let i = 0; i < n; i++) a[i] = c[(i + at) % n];
    };
    [
      this.x,
      this.y,
      this.h,
      this.tx,
      this.ty,
      this.k,
      this.slope,
      this.kerbL,
      this.kerbR,
      this.tunnel,
    ].forEach(roll);
    for (const c of corners)
      if (c.name) {
        let b = 0,
          bd = 1e9;
        for (let i = 0; i < n; i++) {
          const d = Math.hypot(this.x[i] - c.x, this.y[i] - c.y) + Math.abs(this.h[i] - c.h);
          if (d < bd) {
            bd = d;
            b = i;
          }
        }
        this.names.push({ s: (b * this.step) % this.length, name: c.name });
      }
    this.names.sort((a, b) => a.s - b.s);
  }

  /** An endless flat pad, for measuring the car on its own. */
  static pad() {
    const n = 6000,
      c = Object.create(Circuit.prototype) as { -readonly [K in keyof Circuit]: Circuit[K] },
      z = () => new Float64Array(n);
    c.venue = PORT_MAREN;
    c.n = n;
    c.step = 2;
    c.length = 2 * n;
    c.x = z().map((_, i) => i * 2);
    c.y = z();
    c.h = z();
    c.tx = z().fill(1);
    c.ty = z();
    c.k = z();
    c.slope = z();
    c.kerbL = new Float32Array(n);
    c.kerbR = new Float32Array(n);
    c.tunnel = new Uint8Array(n);
    c.half = 1e5;
    c.wall = 1e6;
    c.names = [];
    return c as Circuit;
  }

  wrap(s: number) {
    return ((s % this.length) + this.length) % this.length;
  }
  /** Value of any per-sample array at distance s. */
  at(a: Float64Array | Float32Array, s: number) {
    const f = this.wrap(s) / this.step,
      i = Math.floor(f) % this.n,
      t = f - Math.floor(f);
    return a[i] + (a[(i + 1) % this.n] - a[i]) * t;
  }
  /** Map position at distance s and lateral offset (left positive). */
  point(s: number, off = 0) {
    const tx = this.at(this.tx, s),
      ty = this.at(this.ty, s),
      l = Math.hypot(tx, ty);
    return {
      x: this.at(this.x, s) - (ty / l) * off,
      y: this.at(this.y, s) + (tx / l) * off,
      h: this.at(this.h, s),
      heading: Math.atan2(ty, tx),
    };
  }
  /** Nearest sample; with a hint it only looks nearby, which also keeps the tunnel and the road above it apart. */
  nearest(x: number, y: number, hint = -1) {
    let best = 1e18,
      at = 0;
    const n = this.n,
      from = hint < 0 ? 0 : hint - 12,
      to = hint < 0 ? n : hint + 13;
    for (let j = from; j < to; j++) {
      const i = ((j % n) + n) % n,
        d = (this.x[i] - x) ** 2 + (this.y[i] - y) ** 2;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    return at;
  }
}
