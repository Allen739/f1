import { clamp, wrapAngle } from '../core/maths.ts';
import type { Car, Controls } from '../physics/car.ts';
import type { Circuit } from '../track/circuit.ts';
import type { RacingLine } from '../track/line.ts';

/** Follows the racing line through the same controls a player has. */
export class Driver {
  speedCap = Infinity; pace = 1; offset = 0; private i = 0; readonly out: Controls = { steer: 0, throttle: 0, brake: 0 };
  readonly circuit: Circuit; readonly line: RacingLine;
  constructor(circuit: Circuit, line: RacingLine) { this.circuit = circuit; this.line = line; }
  reset() { this.i = 0; this.speedCap = Infinity; }
  drive(car: Car, dt: number): Controls {
    const c = this.circuit, l = this.line, s = car.centre.s, v = Math.max(car.vx, 0.1);
    const ahead = 5 + v * 0.23, aim = c.point(s + ahead, clamp(c.at(l.off, s + ahead) + this.offset, -6.2, 6.2)), P = car.pose;
    const dx = aim.x - P.x, dy = aim.y - P.y, bearing = wrapAngle(Math.atan2(dy, dx) - P.heading), dist = Math.max(0.1, Math.hypot(dx, dy));
    // the curvature needed to pass through the aim point, turned into a share of available front grip
    const need = (2 * Math.sin(bearing)) / dist, yawWant = need * v, limit = car.lateralLimit(v);
    const use = (need * v * v) / limit, err = (yawWant - car.yawRate) * 0.22; this.out.steer = clamp(Math.sign(use) * (1 - Math.sqrt(Math.max(0, 1 - Math.min(0.98, Math.abs(use))))) * 0.9 + use * 0.25 + err, -1, 1);
    let target = 1e9; for (let q = 0; q <= 5; q++) target = Math.min(target, c.at(l.speed, s + 1 + v * 0.055 * q)); target = Math.min(this.speedCap, target * this.pace); const gap = target - v; this.i = clamp(this.i + gap * dt * 0.1, -0.1, 0.1);
    this.out.throttle = clamp(gap * 0.55 + 0.35 + this.i) * (gap < -0.6 ? 0 : 1); this.out.brake = gap < -0.5 ? clamp((-gap - 0.5) * 0.42) : 0;
    // ease off if the driven wheels are spinning or the car is sliding
    this.out.throttle *= clamp(1.6 - ((car.rho[2] * car.load[2] + car.rho[3] * car.load[3]) / (car.load[2] + car.load[3] + 1)) * 0.75, 0.12, 1);
    return this.out;
  }
}
export const defaultPace = { grip: 16.0, aero: 0.0068, brake: 0.8, top: 99, accel: (v: number) => Math.min(12.5, 900 / Math.max(v, 1)) - 0.00117 * v * v };
