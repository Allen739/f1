import { clamp } from '../core/maths.ts';
import type { Controls } from './car.ts';
export type Keys = { left: boolean; right: boolean; gas: boolean; brake: boolean };
const slew = (v: number, to: number, up: number, down: number) => (to > v ? Math.min(to, v + up) : Math.max(to, v - down));
/** A key is all or nothing, so it winds the wheel on over a moment: slower at speed, quicker off than on, quickest when reversing. */
export function rampKeys(c: Controls, k: Keys, kmh: number, dt: number) {
  const want = (k.left ? 1 : 0) - (k.right ? 1 : 0), on = 4.4 - 2.3 * clamp(kmh / 260), rate = want === 0 ? 6.5 : want * c.steer < 0 ? 9 : on, d = want - c.steer; c.steer += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  c.throttle = slew(c.throttle, k.gas ? 1 : 0, 5 * dt, 12 * dt); c.brake = slew(c.brake, k.brake ? 1 : 0, 6 * dt, 12 * dt);
}
