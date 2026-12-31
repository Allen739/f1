// Drives the car round without a screen and prints what a race engineer would ask for.
import { Car, STEP, AIDS_ON, AIDS_OFF } from '../../src/physics/car.ts';
import { Circuit } from '../../src/track/circuit.ts';
import { lineTime, racingLine } from '../../src/track/line.ts';
import { defaultPace, Driver } from '../../src/rivals/driver.ts';
const c = new Circuit(2),
  t0 = performance.now(),
  line = racingLine(c, defaultPace);
console.log(
  `track ${c.length.toFixed(0)} m; line in ${(performance.now() - t0).toFixed(0)} ms, ideal ${lineTime(c, line).toFixed(1)} s`,
);
for (const [name, aids, pace] of [
  ['aids on', AIDS_ON, 1],
  ['aids on, 94%', AIDS_ON, 0.94],
  ['aids off, 94%', { ...AIDS_OFF, autoGears: true }, 0.94],
] as const) {
  const car = new Car(c),
    d = new Driver(c, line);
  d.pace = pace;
  car.place(0, 0);
  let lap = 0,
    start = 0,
    prev = 0,
    walls = 0,
    top = 0,
    maxLat = 0,
    maxBrake = 0,
    off = 0,
    slip = 0;
  const laps: number[] = [],
    mins: string[] = [];
  let falling = true,
    last = 0;
  for (let i = 0; i < 120 * 300 && lap < 3; i++) {
    car.step(d.drive(car, STEP), aids);
    const s = car.centre.s;
    if (car.hit.wall > 0.5) walls++;
    if (Math.abs(car.centre.lat) > 7.4) off++;
    top = Math.max(top, car.kmh);
    maxLat = Math.max(maxLat, Math.abs(car.accel.y));
    maxBrake = Math.min(maxBrake, car.accel.x);
    slip = Math.max(slip, Math.abs(Math.atan2(car.vy, Math.max(car.vx, 5))));
    if (lap === 1) {
      if (falling && car.vx > last + 0.02) {
        mins.push(`${s.toFixed(0)}m:${(last * 3.6).toFixed(0)}`);
        falling = false;
      } else if (car.vx < last - 0.02) falling = true;
      last = car.vx;
    }
    if (prev > c.length * 0.9 && s < c.length * 0.1) {
      const t = i * STEP;
      laps.push(t - start);
      start = t;
      lap++;
    }
    prev = s;
    if (!Number.isFinite(car.pose.x)) {
      console.log('NaN at', i);
      break;
    }
  }
  console.log(
    `${name}: laps ${laps.map((x) => x.toFixed(2)).join(', ')} | top ${top.toFixed(0)} km/h | ${(maxLat / 9.81).toFixed(1)}g side, ${(-maxBrake / 9.81).toFixed(1)}g brake | wall hits ${walls} | off ${off} | max slide ${(slip * 57.3).toFixed(0)} deg | tyres ${[...car.temp].map((x) => x.toFixed(2))}\n   slow points ${mins.join('  ')}`,
  );
}
