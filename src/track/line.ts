import type { Circuit } from './circuit.ts';
import { clamp } from '../core/maths.ts';

export type RacingLine = { off: Float64Array; k: Float64Array; speed: Float64Array; heading: Float64Array };
export type Pace = { grip: number; aero: number; brake: number; top: number; accel: (v: number) => number };

/**
 * The quick way round: slides each point sideways until the path bends as gently as it can inside the track limits,
 * then works out the fastest speed at every point from grip, power and brakes.
 */
export function racingLine(c: Circuit, pace: Pace, margin = 1.15, shortness = 0.0007): RacingLine {
  const n = c.n,
    lim = c.half - margin,
    off = new Float64Array(n),
    px = (i: number, o: number) => c.x[i] - c.ty[i] * o,
    py = (i: number, o: number) => c.y[i] + c.tx[i] * o;
  const PX = new Float64Array(n),
    PY = new Float64Array(n),
    put = (i: number) => {
      PX[i] = px(i, off[i]);
      PY[i] = py(i, off[i]);
    };
  for (let i = 0; i < n; i++) put(i);
  // cost of a stretch: true bending of the path (not of its parameter), plus a little for distance
  const g = 3,
    cost = (from: number, to: number) => {
      let J = 0;
      for (let j = from; j <= to; j++) {
        const a = (j - g + n) % n,
          m = ((j % n) + n) % n,
          b = (j + g) % n;
        const ax = PX[m] - PX[a],
          ay = PY[m] - PY[a],
          bx = PX[b] - PX[m],
          by = PY[b] - PY[m],
          la = Math.sqrt(ax * ax + ay * ay),
          lb = Math.sqrt(bx * bx + by * by),
          k = ((2 * (ax * by - ay * bx)) / (la * lb * (la + lb))) * 1;
        J += (k * k + shortness) * (la + lb);
      }
      return J;
    };
  // slide smooth bumps of shrinking width from side to side, keeping any move that helps
  for (const [w, size, passes] of [
    [30, 1.6, 10],
    [18, 1, 12],
    [11, 0.6, 12],
    [7, 0.3, 10],
    [5, 0.12, 8],
  ] as const) {
    const bump = Array.from(
        { length: 2 * w + 1 },
        (_, j) => 0.5 + 0.5 * Math.cos(((j - w) / (w + 1)) * Math.PI),
      ),
      save = new Float64Array(2 * w + 1);
    for (let pass = 0; pass < passes; pass++)
      for (let i = 0; i < n; i += Math.max(1, w >> 2)) {
        const from = i - w - g + n,
          to = i + w + g + n,
          before = cost(from, to);
        let kept = false;
        for (let j = -w; j <= w; j++) save[j + w] = off[(i + j + n) % n];
        for (const d of [size, -size]) {
          for (let j = -w; j <= w; j++) {
            const m = (i + j + n) % n;
            off[m] = clamp(save[j + w] + d * bump[j + w], -lim, lim);
            put(m);
          }
          if (cost(from, to) < before - 1e-9) {
            kept = true;
            break;
          }
        }
        if (!kept)
          for (let j = -w; j <= w; j++) {
            const m = (i + j + n) % n;
            off[m] = save[j + w];
            put(m);
          }
      }
  }
  const k = new Float64Array(n),
    heading = new Float64Array(n),
    ds = new Float64Array(n),
    X = new Float64Array(n),
    Y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    X[i] = px(i, off[i]);
    Y[i] = py(i, off[i]);
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n,
      b = (i + 1) % n;
    heading[i] = Math.atan2(Y[b] - Y[a], X[b] - X[a]);
    ds[i] = Math.hypot(X[b] - X[i], Y[b] - Y[i]);
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 3 + n) % n,
      b = (i + 3) % n;
    let d = heading[b] - heading[a];
    d = Math.atan2(Math.sin(d), Math.cos(d));
    let l = 0;
    for (let j = -3; j < 3; j++) l += ds[(i + j + n) % n];
    k[i] = d / l;
  }
  const v = new Float64Array(n),
    lat = (s: number) => pace.grip + pace.aero * s * s;
  for (let i = 0; i < n; i++) {
    const d = Math.abs(k[i]) - pace.aero;
    v[i] = d <= pace.grip / (pace.top * pace.top) ? pace.top : Math.sqrt(pace.grip / d);
  }
  for (let lap = 0; lap < 2; lap++)
    for (let i = 0; i < n; i++) {
      const q = (i + 1) % n,
        used = clamp((v[i] * v[i] * Math.abs(k[i])) / lat(v[i])),
        a = pace.accel(v[i]) * Math.sqrt(1 - used * used * 0.9) - 9.81 * c.slope[i];
      v[q] = Math.min(v[q], Math.sqrt(Math.max(1, v[i] * v[i] + 2 * a * ds[i])));
    }
  for (let lap = 0; lap < 2; lap++)
    for (let i = n - 1; i >= 0; i--) {
      const q = (i + 1) % n,
        used = clamp((v[q] * v[q] * Math.abs(k[q])) / lat(v[q])),
        a = lat(v[q]) * pace.brake * Math.sqrt(1 - used * used * 0.92) + 9.81 * c.slope[i];
      v[i] = Math.min(v[i], Math.sqrt(v[q] * v[q] + 2 * a * ds[i]));
    }
  return { off, k, speed: v, heading };
}
export const lineTime = (c: Circuit, l: RacingLine) => {
  let t = 0;
  for (let i = 0; i < c.n; i++) t += (c.step * (1 - l.off[i] * c.k[i])) / l.speed[i];
  return t;
};
