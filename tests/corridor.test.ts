import assert from 'node:assert/strict';
import test from 'node:test';
import { rng } from '../src/core/maths.ts';
import { AIDS_ON, Car, STEP } from '../src/physics/car.ts';
import { CAR } from '../src/physics/params.ts';
import { buildCity } from '../src/render/city.ts';
import { Circuit } from '../src/track/circuit.ts';
import { VENUES } from '../src/track/venues.ts';

/** Kerbs and paint are part of the road; anything taller than this inside the walls is something a car would drive through. */
const FLOOR = 0.25,
  ROOF = 3,
  REACH = 24;

for (const venue of VENUES) {
  const c = new Circuit(2, venue);
  test(`${venue.id}: nothing solid stands inside the walls`, () => {
    // squares of the map that a stretch of road passes through, so most of the scenery is dismissed with one look
    const near = new Map<number, number[]>(),
      key = (x: number, y: number) => (Math.floor(x / REACH) + 500) * 1000 + Math.floor(y / REACH) + 500,
      hits = new Map<string, number>();
    for (let i = 0; i < c.n; i++)
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const k = key(c.x[i] + a * REACH, c.y[i] + b * REACH);
          (near.get(k) ?? near.set(k, []).get(k)!).push(i);
        }
    for (const { layer, geometry } of buildCity(c).near) {
      if (['road', 'flag', 'leaf'].includes(layer)) continue;
      const p = geometry.getAttribute('position').array,
        ix = geometry.index!.array;
      for (let q = 0; q < ix.length; q += 3) {
        const a = ix[q] * 3,
          b = ix[q + 1] * 3,
          d = ix[q + 2] * 3,
          size = Math.max(
            Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]),
            Math.hypot(p[b] - p[d], p[b + 1] - p[d + 1], p[b + 2] - p[d + 2]),
            Math.hypot(p[a] - p[d], p[a + 1] - p[d + 1], p[a + 2] - p[d + 2]),
          );
        const m = Math.min(30, Math.ceil(size / 1.5));
        if (size < REACH && !near.has(key((p[a] + p[b] + p[d]) / 3, -(p[a + 2] + p[b + 2] + p[d + 2]) / 3)))
          continue;
        for (let u = 0; u <= m; u++)
          for (let v = 0; v <= m - u; v++) {
            const s = u / m,
              t = v / m,
              w = 1 - s - t,
              x = p[a] * w + p[b] * s + p[d] * t,
              h = p[a + 1] * w + p[b + 1] * s + p[d + 1] * t,
              y = -(p[a + 2] * w + p[b + 2] * s + p[d + 2] * t);
            for (const i of near.get(key(x, y)) ?? []) {
              const dx = x - c.x[i],
                dy = y - c.y[i],
                up = h - c.h[i];
              if (
                up < FLOOR ||
                up > ROOF ||
                Math.abs(dx * c.tx[i] + dy * c.ty[i]) > c.step * 0.55 ||
                Math.abs(dy * c.tx[i] - dx * c.ty[i]) > c.wall - 0.3
              )
                continue;
              const at = `${layer} at ${Math.round((i * c.step) / 20) * 20} m, ${Math.abs(dy * c.tx[i] - dx * c.ty[i]).toFixed(1)} m from the middle, ${up.toFixed(1)} m up`;
              hits.set(at.split(',')[0], (hits.get(at.split(',')[0]) ?? 0) + 1);
              if (hits.size === 1 && hits.get(at.split(',')[0]) === 1) hits.set(at, 1);
            }
          }
      }
    }
    assert.equal(
      hits.size,
      0,
      `${venue.id} has scenery on the road:\n${[...hits.keys()].slice(0, 12).join('\n')}`,
    );
  });

  test(`${venue.id}: a car thrown at the walls stays inside them`, () => {
    const r = rng(9);
    let worst = 0,
      where = '';
    for (let run = 0; run < 70; run++) {
      const car = new Car(c, { ...CAR, fragile: 0 });
      car.place(r() * c.length, (r() - 0.5) * 8, 15 + r() * 65);
      car.pose.heading += (r() - 0.5) * 1.8;
      let steer = 0,
        hold = 0;
      for (let t = 0; t < 4 / STEP; t++) {
        if (--hold < 0) {
          hold = 20 + r() * 90;
          steer = Math.max(-1, Math.min(1, (r() - 0.5) * 2.8));
        }
        car.step(
          { steer, throttle: 1, brake: 0, boost: 0, gearUp: false, gearDown: false } as never,
          AIDS_ON,
        );
        if (t % 5) continue;
        const P = car.pose,
          ch = Math.cos(P.heading),
          sh = Math.sin(P.heading);
        for (let j = -5; j <= 5; j++)
          for (const side of [c.wall, -c.wall])
            for (let k = 0; k < 4; k++) {
              // points along the wall as drawn, seen from the car
              const i = (car.centre.index + j + c.n) % c.n,
                q = (i + 1) % c.n,
                f = k / 4,
                x = (c.x[i] - c.ty[i] * side) * (1 - f) + (c.x[q] - c.ty[q] * side) * f - P.x,
                y = (c.y[i] + c.tx[i] * side) * (1 - f) + (c.y[q] + c.tx[q] * side) * f - P.y;
              const a = x * ch + y * sh,
                b = Math.abs(y * ch - x * sh),
                deep = Math.min(CAR.nose - a, a + CAR.tail, CAR.halfWidth - b);
              if (deep > worst) {
                worst = deep;
                where = `${(i * c.step).toFixed(0)} m`;
              }
            }
      }
    }
    assert.ok(worst < 0.3, `${venue.id}: ${worst.toFixed(2)} m into the wall at ${where}`);
  });
}
