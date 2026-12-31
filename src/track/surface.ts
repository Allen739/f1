import { clamp } from '../core/maths.ts';
import type { Circuit } from './circuit.ts';

export const Ground = { Road: 0, Kerb: 1, Apron: 2 } as const;
export type Ground = (typeof Ground)[keyof typeof Ground];
export type Contact = {
  s: number;
  lat: number;
  index: number;
  h: number;
  tx: number;
  ty: number;
  slope: number;
  grip: number;
  kind: Ground;
  rough: number;
};
export const makeContact = (): Contact => ({
  s: 0,
  lat: 0,
  index: -1,
  h: 0,
  tx: 1,
  ty: 0,
  slope: 0,
  grip: 1,
  kind: Ground.Road,
  rough: 0,
});

/** Kerb cross-section: a ramp with ridges you can feel. The drawn kerb is a smooth ramp over the same width; only the physics needs the ridges. */
export const KERB_WIDTH = 1.45;
export function kerbHeight(over: number, s: number, strength: number) {
  if (over <= 0 || strength <= 0) return 0;
  const ramp = clamp(over / KERB_WIDTH),
    ridge = 0.5 - 0.5 * Math.cos((s * Math.PI * 2) / 1.0);
  return strength * (0.055 * ramp + 0.022 * ridge * clamp(over / 0.25));
}

/** What is under the point (x, y): distance round the lap, offset from the middle, height and grip. */
export function probe(c: Circuit, x: number, y: number, out: Contact): Contact {
  const i = c.nearest(x, y, out.index),
    n = c.n;
  // project on to the segment either side of the nearest sample
  const dx = x - c.x[i],
    dy = y - c.y[i],
    along = dx * c.tx[i] + dy * c.ty[i],
    j = along >= 0 ? i : (i - 1 + n) % n,
    q = (j + 1) % n;
  const ex = c.x[q] - c.x[j],
    ey = c.y[q] - c.y[j],
    l2 = ex * ex + ey * ey,
    t = clamp(((x - c.x[j]) * ex + (y - c.y[j]) * ey) / l2);
  let tx = c.tx[j] + (c.tx[q] - c.tx[j]) * t,
    ty = c.ty[j] + (c.ty[q] - c.ty[j]) * t;
  const l = Math.hypot(tx, ty);
  tx /= l;
  ty /= l;
  const px = c.x[j] + ex * t,
    py = c.y[j] + ey * t,
    lat = (x - px) * -ty + (y - py) * tx,
    s = (j + t) * c.step;
  out.index = i;
  out.s = s;
  out.lat = lat;
  out.tx = tx;
  out.ty = ty;
  out.slope = c.slope[j] + (c.slope[q] - c.slope[j]) * t;
  out.h = c.h[j] + (c.h[q] - c.h[j]) * t;
  out.rough = 0;
  out.grip = 1;
  out.kind = Ground.Road;
  const over = Math.abs(lat) - c.half;
  if (over > 0) {
    const a = lat > 0 ? c.kerbL : c.kerbR,
      k = a[j] + (a[q] - a[j]) * t;
    if (k > 0.2 && over < KERB_WIDTH) {
      out.kind = Ground.Kerb;
      out.h += kerbHeight(over, s, k);
      out.grip = 0.93;
      out.rough = k;
    } else {
      out.kind = Ground.Apron;
      out.grip = 0.84;
      out.rough = 0.25;
    }
  }
  return out;
}
