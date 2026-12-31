import { clamp, smooth, wrapAngle } from '../core/maths.ts';
import type { Car } from './car.ts';
/**
 * Lane help: looks where the car will be in a moment and leans on the wheel if that is into a wall. It never steers
 * for you down the middle of the road, and it fades out if you are clearly turning away already.
 */
export function laneHelp(car: Car, steer: number) {
  const c = car.centre,
    v = car.vx;
  if (v < 6) return steer;
  const circuit = car.circuit;
  const T = 0.62,
    rel = wrapAngle(car.pose.heading + Math.atan2(car.vy, v) - Math.atan2(c.ty, c.tx)),
    bend = circuit.at(circuit.k, c.s + v * T * 0.5),
    turn = car.yawRate / v;
  const next = c.lat + v * T * Math.sin(rel) + 0.5 * (turn - bend) * (v * T) ** 2,
    side = Math.sign(next),
    room = Math.abs(next) - 5.7;
  if (room <= 0) return steer;
  const push = smooth(0, 3.4, room) * 0.95 * smooth(6, 14, v);
  return clamp(steer - side * push, -1, 1);
}
