import { clamp, smooth } from '../core/maths.ts';
import type { Controls } from './car.ts';
export type Keys = { left: boolean; right: boolean; gas: boolean; brake: boolean };
const slew = (v: number, to: number, up: number, down: number) =>
  to > v ? Math.min(to, v + up) : Math.max(to, v - down);

/**
 * A key is all or nothing, so it winds the wheel on over a moment: slower at speed, quicker off than on.
 * At speed a tap lands in a gentle range that is easy to correct; leaning on the key past that range still asks
 * for full lock, a little slower, so a hairpin or a big slide can always be caught. `sens` sharpens or softens it.
 */
export function rampKeys(c: Controls, k: Keys, kmh: number, dt: number, sens = 1) {
  const want = (k.left ? 1 : 0) - (k.right ? 1 : 0),
    speed = smooth(20, 240, kmh),
    gain = clamp(sens, 0.5, 1.8);
  const fine = Math.min(1, (0.92 - 0.42 * speed) * clamp(0.75 + 0.25 * gain, 0.85, 1.2)),
    on = (6.4 - 2.0 * speed) * gain,
    creep = (3.4 - 1.2 * speed) * gain,
    back = (8.8 - 1.4 * speed) * (0.75 + 0.25 * gain);
  if (want !== 0 && want * c.steer >= 0) {
    if (Math.abs(c.steer) < fine) {
      const d = want * fine - c.steer;
      c.steer += Math.sign(d) * Math.min(Math.abs(d), on * dt);
    } else {
      c.steer += want * Math.min(1 - Math.abs(c.steer), creep * dt);
    }
  } else {
    const d = want * fine - c.steer,
      rate = want === 0 ? back : (8.2 - 1.2 * speed) * gain;
    if (Math.abs(d) > 1e-6) c.steer += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  }
  c.throttle = slew(c.throttle, k.gas ? 1 : 0, 5 * dt, 12 * dt);
  c.brake = slew(c.brake, k.brake ? 1 : 0, 6 * dt, 12 * dt);
}
