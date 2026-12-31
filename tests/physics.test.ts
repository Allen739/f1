import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIDS_OFF, AIDS_ON, Car, STEP, type Aids, type Controls } from '../src/physics/car.ts';
import { gripCurve } from '../src/physics/tyre.ts';
import { Circuit } from '../src/track/circuit.ts';
import { kerbHeight, makeContact, probe } from '../src/track/surface.ts';
import { racingLine } from '../src/track/line.ts';
import { defaultPace, Driver } from '../src/rivals/driver.ts';
import { FixedClock } from '../src/core/loop.ts';
import { rng } from '../src/core/maths.ts';
import { drivePerson } from './support/person.ts';
import { Session } from '../src/race/session.ts';
import { laneHelp } from '../src/physics/help.ts';
const pad = Circuit.pad(),
  track = new Circuit(2),
  line = racingLine(track, defaultPace),
  hardAuto: Aids = { ...AIDS_OFF, autoGears: true };
const run = (
  kmh: number,
  secs: number,
  aids: Aids,
  f: (t: number, c: Car) => Controls,
  each?: (t: number, c: Car) => boolean | void,
  wake = 0,
) => {
  const c = new Car(pad);
  c.place(3000, 0, kmh / 3.6);
  for (let i = 0; i < secs * 120; i++) {
    c.wake = wake;
    c.step(f(i * STEP, c), aids);
    if (each?.(i * STEP, c)) break;
  }
  return c;
};
const slip = (c: Car) => Math.abs(Math.atan2(c.vy, Math.max(Math.abs(c.vx), 1))) * 57.3,
  go = { steer: 0, throttle: 1, brake: 0 };

test('tyre grip peaks at the limit and falls away beyond it', () => {
  assert.ok(gripCurve(0.5, 0.76) < 0.75);
  assert.ok(Math.abs(gripCurve(1, 0.76) - 1) < 1e-9);
  assert.ok(gripCurve(2, 0.76) < 0.97);
  assert.ok(gripCurve(6, 0.76) < 0.82);
});
test('acceleration and braking are in the right range', () => {
  let t200 = 0;
  run(
    0,
    12,
    AIDS_ON,
    () => go,
    (t, c) => {
      t200 = t;
      return c.kmh > 200;
    },
  );
  assert.ok(t200 > 4.3 && t200 < 6.3, `0-200 ${t200}`);
  let x0 = 0;
  const c = run(
    300,
    6,
    AIDS_ON,
    () => ({ steer: 0, throttle: 0, brake: 1 }),
    (t, k) => {
      if (!t) x0 = k.pose.x;
      return k.kmh < 80;
    },
  );
  assert.ok(c.pose.x - x0 > 70 && c.pose.x - x0 < 105, `300-80 in ${c.pose.x - x0}`);
});
test('locking the brakes without help costs distance', () => {
  const d = [AIDS_ON, hardAuto].map((a) => {
    let x0 = 0;
    const c = run(
      250,
      8,
      a,
      () => ({ steer: 0, throttle: 0, brake: 1 }),
      (t, k) => {
        if (!t) x0 = k.pose.x;
        return k.kmh < 40;
      },
    );
    return c.pose.x - x0;
  });
  assert.ok(d[1] > d[0] * 1.08, `${d}`);
});
test('cornering grip grows with speed', () => {
  const g = [80, 160, 240].map((kmh) => {
    const c = run(kmh, 3, AIDS_ON, (t, k) => ({
      steer: Math.min(1, t * 3),
      throttle: Math.max(0, Math.min(1, 0.3 + (kmh / 3.6 - k.vx) * 0.4)),
      brake: 0,
    }));
    return Math.abs(c.vx * c.yawRate) / 9.81;
  });
  assert.ok(g[0] > 1.4 && g[1] > g[0] + 0.4 && g[2] > g[1] + 0.6, `${g}`);
});
test('driving help keeps full throttle and full steering tidy; without it the car power-slides but can be held', () => {
  let a = 0,
    b = 0;
  run(
    90,
    4,
    AIDS_ON,
    () => ({ steer: 1, throttle: 1, brake: 0 }),
    (_, c) => {
      a = Math.max(a, slip(c));
    },
  );
  run(
    90,
    4,
    hardAuto,
    () => ({ steer: 1, throttle: 1, brake: 0 }),
    (_, c) => {
      b = Math.max(b, slip(c));
    },
  );
  assert.ok(a < 9, `aids on ${a}`);
  assert.ok(b > 18 && b < 60, `aids off ${b}`);
});
test('slipstream adds top speed and takes cornering grip', () => {
  const v = [0, 1].map((w) => run(280, 30, AIDS_ON, () => go, undefined, w).kmh);
  assert.ok(v[1] - v[0] > 20, `${v}`);
  const g = [0, 1].map((w) => {
    const c = run(
      220,
      2,
      AIDS_ON,
      (t, k) => ({
        steer: Math.min(1, t * 3),
        throttle: Math.max(0, Math.min(1, 0.4 + (61 - k.vx) * 0.4)),
        brake: 0,
      }),
      undefined,
      w,
    );
    return Math.abs(c.vx * c.yawRate) / 9.81;
  });
  assert.ok(g[1] < g[0] - 0.2, `${g}`);
});
test('kerbs rise, and shake the wheel loads', () => {
  assert.equal(kerbHeight(0, 5, 1), 0);
  assert.ok(kerbHeight(1.2, 0.5, 1) > 0.05);
  const at = track.kerbL.findIndex((k) => k > 0.95),
    k = makeContact(),
    p = track.point(at * track.step, 7.8);
  probe(track, p.x, p.y, k);
  assert.equal(k.kind, 1);
});
test('the probe finds its own position again all round the lap', () => {
  for (let s = 0; s < track.length; s += 7.3)
    for (const o of [-8, 0, 6]) {
      const p = track.point(s, o),
        k = makeContact();
      k.index = Math.round(s / track.step) % track.n;
      probe(track, p.x, p.y, k);
      assert.ok(Math.abs(k.lat - o) < 0.12, `lat ${k.lat} vs ${o} at ${s}`);
    }
});
test('robot driver laps cleanly, near 75 seconds', () => {
  const car = new Car(track),
    d = new Driver(track, line);
  d.pace = 0.95;
  car.place(0, 0);
  let prev = 0,
    start = 0,
    walls = 0;
  const laps: number[] = [];
  for (let i = 0; i < 120 * 260 && laps.length < 3; i++) {
    car.step(d.drive(car, STEP), AIDS_ON);
    if (car.hit.wall > 0.3) walls++;
    const s = car.centre.s;
    if (prev > track.length * 0.9 && s < track.length * 0.1) {
      laps.push(i * STEP - start);
      start = i * STEP;
    }
    prev = s;
  }
  assert.equal(laps.length, 3);
  assert.equal(walls, 0);
  assert.ok(laps[1] > 68 && laps[1] < 80, `${laps}`);
  console.log('  robot laps', laps.map((x) => x.toFixed(2)).join(' '));
});
test('same race whatever the frame rate', () => {
  const end = [[1 / 30], [1 / 60], [1 / 144], [1 / 37, 1 / 90, 1 / 55]].map((frames) => {
    const car = new Car(track),
      d = new Driver(track, line),
      clock = new FixedClock(STEP);
    car.place(0, 0);
    let i = 0;
    while (clock.steps < 120 * 20)
      clock.advance(frames[i++ % frames.length], () => {
        if (clock.steps < 120 * 20) car.step(d.drive(car, STEP), AIDS_ON);
      });
    return [car.pose.x, car.pose.y, car.vx];
  });
  for (const e of end) assert.deepEqual(e, end[0]);
});
test('ten cars, wild inputs, five minutes: never breaks and never leaves the circuit', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const r = rng(seed),
      car = new Car(track);
    car.place(r() * track.length, (r() - 0.5) * 8, r() * 70);
    let c: Controls = { steer: 0, throttle: 0, brake: 0 };
    for (let i = 0; i < 120 * 30; i++) {
      if (i % 25 === 0) c = { steer: r() * 2 - 1, throttle: r() < 0.7 ? 1 : 0, brake: r() < 0.25 ? 1 : 0 };
      car.step(c, seed % 2 ? AIDS_ON : hardAuto);
      assert.ok(Number.isFinite(car.pose.x + car.pose.h + car.vx + car.rpm), `broke at ${i}, seed ${seed}`);
      assert.ok(Math.abs(car.centre.lat) < 11, `escaped: ${car.centre.lat}`);
      assert.ok(
        Math.abs(car.pose.roll) < 0.3 && Math.abs(car.pose.h - car.centre.h) < 0.5,
        `flew: ${car.pose.h - car.centre.h}`,
      );
      assert.ok(car.speed < 110);
    }
  }
});

test('with help on, the car still turns under full braking', () => {
  let turned = 0;
  run(
    200,
    1.2,
    AIDS_ON,
    () => ({ steer: 1, throttle: 0, brake: 1 }),
    (_, c) => {
      turned = Math.max(turned, c.pose.heading);
      assert.ok(Math.max(...c.rho) < 1.6, `tyre slip ${Math.max(...c.rho)}`);
    },
  );
  assert.ok(turned > 0.35, `turned ${turned}`);
});
test('a keyboard driver with slow reactions gets round without a beating, and practice pays', () => {
  const learner = drivePerson(track, { delay: 0.25, pace: 0.8, guess: 0.7, slop: 1 }, AIDS_ON, 2, 5),
    good = drivePerson(track, { delay: 0.15, pace: 0.94, guess: 1, slop: 0.4 }, AIDS_ON, 2, 5);
  assert.ok(learner.laps.length === 2 && learner.hits <= 4, `learner ${JSON.stringify(learner)}`);
  assert.ok(good.hits <= 1 && good.laps[1] < learner.laps[1] - 8, `good ${JSON.stringify(good)}`);
  console.log('  learner', learner.laps.join(' '), 'good', good.laps.join(' '));
});
test('lane help leaves the middle of the road alone and pushes away from a wall', () => {
  const c = new Car(track);
  c.place(200, 0, 50);
  assert.equal(laneHelp(c, 0.3), 0.3);
  c.place(200, 5, 50);
  c.pose.heading += 0.12;
  assert.ok(laneHelp(c, 0) < -0.3);
});
test('the clock: three laps, sectors that add up, best lap kept, restart clears it', () => {
  const s = new Session(track);
  let go = 0;
  for (let i = 0; i < 120 * 260 && s.laps.length < 3; i++) {
    s.step(s.pilot.drive(s.player, STEP));
    if (s.news.some((n) => n.kind === 'go')) go++;
    s.news.length = 0;
  }
  assert.equal(go, 1);
  assert.equal(s.laps.length, 3);
  for (const l of s.laps) {
    assert.equal(l.sectors.length, 3);
    assert.ok(Math.abs(l.sectors.reduce((a, b) => a + b, 0) - l.time) < 0.001, `${l.sectors} vs ${l.time}`);
  }
  assert.equal(s.best!.time, Math.min(...s.laps.map((l) => l.time)));
  s.grid();
  assert.equal(s.phase, 'grid');
  assert.equal(s.lapTime, 0);
});
