import * as THREE from 'three/webgpu';
import { lerp } from '../core/maths.ts';
import type { Circuit } from '../track/circuit.ts';

export type Post = {
  pos: THREE.Vector3;
  /** metres round the lap this camera covers, from first sight to last */ from: number;
  span: number;
};
const REACH = 185,
  AFTER = 46,
  STEP = 6,
  HEIGHTS = [2.1, 5.2, 1.3, 3.6];

/**
 * Places the TV cameras. In a street circuit every corner hides the next, so each spot beside the road is first asked
 * how much of the lap it can see; then the fewest spots that hand the car over without losing it are chosen.
 */
export function placeCameras(c: Circuit): Post[] {
  const n = c.n,
    L = c.length,
    all: Post[] = [],
    at = (s: number) => ((Math.round(s / c.step) % n) + n) % n;
  /** Is the straight line from the camera to the car over the road all the way, and above it? */
  const sees = (x: number, y: number, h: number, post: number, s: number) => {
    const i = at(s),
      a = Math.min(post, s),
      b = Math.max(post, s),
      mark = Math.max(2, Math.ceil((b - a) / 7));
    for (let q = 1; q < mark; q++) {
      const t = q / mark,
        px = lerp(c.x[i], x, t),
        py = lerp(c.y[i], y, t),
        ph = lerp(c.h[i] + 0.7, h, t);
      let best = 1e9,
        near = i;
      for (let m = a - 12; m <= b + 12; m += c.step) {
        const j = at(m),
          d = (c.x[j] - px) ** 2 + (c.y[j] - py) ** 2;
        if (d < best) {
          best = d;
          near = j;
        }
      }
      if (best > (c.wall - 0.15) ** 2 || ph < c.h[near] + 0.25) return false;
    }
    return true;
  };
  for (let s = 0, k = 0; s < L; s += 14, k++)
    for (const side of [1, -1]) {
      const low = !!c.tunnel[at(s)],
        p = c.point(s, side * 8.6),
        h = p.h + (low ? 3.2 : HEIGHTS[(k + (side > 0 ? 0 : 2)) % HEIGHTS.length]);
      let back = 0,
        on = 0;
      while (back < REACH && sees(p.x, p.y, h, s, s - back - STEP)) back += STEP;
      while (on < AFTER && sees(p.x, p.y, h, s, s + on + STEP)) on += STEP;
      all.push({ pos: new THREE.Vector3(p.x, h, -p.y), from: s - back, span: back + on });
    }
  const out: Post[] = [];
  let s = 0; // greedy cover: always hand over to whoever can hold the car the longest from here
  for (let guard = 0; s < L && guard < 200; guard++) {
    let pick = all[0],
      best = -1;
    for (const p of all) {
      let into = s - p.from;
      into -= Math.floor(into / L) * L;
      const left = p.span - into;
      if (left > best) {
        best = left;
        pick = p;
      }
    }
    out.push(pick);
    s += Math.max(STEP, best - 4);
  }
  return out;
}
/** How many more metres this camera can hold a car at `s`; negative when it cannot see it. */
export const holds = (p: Post, s: number, L: number) => {
  let into = s - p.from;
  into -= Math.floor(into / L) * L;
  return p.span - into;
};
