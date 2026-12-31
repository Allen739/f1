import { clamp, wrapAngle } from '../core/maths.ts';
import { wetGrip, type Car, type Controls } from '../physics/car.ts';
import type { Circuit } from '../track/circuit.ts';
import { racingLine, type RacingLine } from '../track/line.ts';

/** Follows the racing line through the same controls a player has. */
export class Driver {
  speedCap = Infinity;
  pace = 1;
  offset = 0;
  private i = 0;
  readonly out: Controls = { steer: 0, throttle: 0, brake: 0, boost: false };
  readonly circuit: Circuit;
  readonly line: RacingLine;
  /** Optional traffic awareness for the automatic player (rivals already get this from the race rules). */
  traffic?: () => Car[];
  /** How wet the road is, and the speeds that go with a soaked one. Drivers blend between the two. */
  wet = 0;
  wetLine: RacingLine | null = null;
  constructor(circuit: Circuit, line: RacingLine) {
    this.circuit = circuit;
    this.line = line;
  }
  reset() {
    this.i = 0;
    this.speedCap = Infinity;
  }
  drive(car: Car, dt: number): Controls {
    const c = this.circuit,
      l = this.line,
      s = car.centre.s,
      v = Math.max(car.vx, 0.1);
    const ahead = 5 + v * 0.23,
      aim = c.point(s + ahead, clamp(c.at(l.off, s + ahead) + this.offset, -6.2, 6.2)),
      P = car.pose;
    const dx = aim.x - P.x,
      dy = aim.y - P.y,
      bearing = wrapAngle(Math.atan2(dy, dx) - P.heading),
      dist = Math.max(0.1, Math.hypot(dx, dy));
    // the curvature needed to pass through the aim point, turned into a share of available front grip
    const need = (2 * Math.sin(bearing)) / dist,
      yawWant = need * v,
      limit = car.lateralLimit(v);
    const use = (need * v * v) / limit,
      err = (yawWant - car.yawRate) * 0.22;
    this.out.steer = clamp(
      Math.sign(use) * (1 - Math.sqrt(Math.max(0, 1 - Math.min(0.98, Math.abs(use))))) * 0.9 +
        use * 0.25 +
        err,
      -1,
      1,
    );
    let target = 1e9;
    for (let q = 0; q <= 5; q++) {
      const at = s + 1 + v * 0.055 * q,
        dry = c.at(l.speed, at);
      target = Math.min(
        target,
        this.wet > 0 && this.wetLine ? dry + (c.at(this.wetLine.speed, at) - dry) * this.wet : dry,
      );
    }
    target = Math.min(this.speedCap, target * this.pace);
    const gap = target - v;
    this.i = clamp(this.i + gap * dt * 0.1, -0.1, 0.1);
    this.out.throttle = clamp(gap * 0.55 + 0.35 + this.i) * (gap < -0.6 ? 0 : 1);
    this.out.brake = gap < -0.5 ? clamp((-gap - 0.5) * 0.42) : 0;
    // ease off if the driven wheels are spinning or the car is sliding
    this.out.throttle *= clamp(
      1.6 - ((car.rho[2] * car.load[2] + car.rho[3] * car.load[3]) / (car.load[2] + car.load[3] + 1)) * 0.75,
      0.12,
      1,
    );
    // ERS: deploy on the straights while the battery has charge, then harvest it back under braking.
    // Never boost into the back of a car that is directly ahead in the same lane.
    const bend = Math.max(Math.abs(c.at(l.k, s + 10 + v * 0.3)), Math.abs(c.at(l.k, s + 28 + v * 0.7)));
    let clear = true,
      L = c.length;
    for (const other of this.traffic?.() ?? []) {
      if (other === car) continue;
      let d = other.centre.s - s;
      d -= Math.round(d / L) * L;
      if (
        d > 0 &&
        d < 16 + Math.max(0, car.vx - other.vx) * 0.8 &&
        Math.abs(other.centre.lat - car.centre.lat) < 3.4
      ) {
        clear = false;
        break;
      }
    }
    this.out.boost =
      clear && car.ers > 0.08 && v > 14 && this.out.throttle > 0.65 && bend < 0.0055 && this.speedCap > v + 1;
    return this.out;
  }
}
/** The same car on a soaked road: corner speeds and braking follow the grip that is left. */
export const wetPace = () => ({
  ...defaultPace,
  grip: defaultPace.grip * wetGrip(1),
  aero: defaultPace.aero * wetGrip(1),
});
/** The dry racing line, worked out once for each circuit: rivals drive it and the road wears along it. */
const lines = new WeakMap<Circuit, RacingLine>();
export const raceLine = (c: Circuit) => {
  let l = lines.get(c);
  if (!l) lines.set(c, (l = racingLine(c, defaultPace)));
  return l;
};
export const defaultPace = {
  grip: 16.0,
  aero: 0.0068,
  brake: 0.8,
  top: 99,
  accel: (v: number) => Math.min(12.5, 900 / Math.max(v, 1)) - 0.00117 * v * v,
};
