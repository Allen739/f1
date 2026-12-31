// A rough stand-in for a person on a keyboard: keys are on or off, everything is seen late, and they guess ahead to make up for it.
import { AIDS_OFF, AIDS_ON, STEP, type Aids, type Controls } from '../../src/physics/car.ts';
import { rampKeys, type Keys } from '../../src/physics/keys.ts';
import { Session } from '../../src/race/session.ts';
import { Circuit } from '../../src/track/circuit.ts';
import { rng } from '../../src/core/maths.ts';
export type Person = { delay: number; pace: number; guess: number; slop: number; pad?: boolean };
export function drivePerson(circuit: Circuit, who: Person, aids: Aids, laps = 3, seed = 1) {
  const s = new Session(circuit),
    r = rng(seed),
    hands: Controls = { steer: 0, throttle: 0, brake: 0 },
    keys: Keys = { left: false, right: false, gas: false, brake: false },
    seen: Controls[] = [];
  s.aids = { ...aids };
  s.sparOn = false;
  s.pilot.pace = who.pace;
  let hits = 0,
    hard = 0,
    last = -99,
    slip = 0,
    spun = 0,
    slow = 0,
    bias = 0;
  const where: string[] = [];
  for (let i = 0; i < 120 * 130 * laps && s.laps.length < laps; i++) {
    if (i % 4 === 0) {
      // thirty looks a second
      const p = s.player,
        P = p.pose,
        d = who.delay * who.guess,
        keep = [P.x, P.y, P.heading, p.centre.s] as const;
      if (i % 60 === 0) bias = (r() - 0.5) * who.slop; // where the car will be by the time the fingers move
      const h = P.heading + p.yawRate * d * 0.5;
      P.x += (Math.cos(h) * p.vx - Math.sin(h) * p.vy) * d;
      P.y += (Math.sin(h) * p.vx + Math.cos(h) * p.vy) * d;
      P.heading += p.yawRate * d;
      p.centre.s = circuit.wrap(p.centre.s + p.vx * d);
      s.pilot.offset = bias * 1.6;
      const o = s.pilot.drive(p, STEP * 4);
      [P.x, P.y, P.heading, p.centre.s] = keep;
      seen.push({ steer: o.steer + bias * 0.3, throttle: o.throttle, brake: o.brake });
      const w = seen.length > who.delay * 30 ? seen.shift()! : null;
      if (w) {
        if (who.pad) {
          hands.steer = w.steer;
          hands.throttle = w.throttle;
          hands.brake = w.brake;
        }
        const gap = w.steer - hands.steer;
        keys.left = w.steer > 0.1 && gap > -0.12;
        keys.right = w.steer < -0.1 && gap < 0.12;
        keys.gas = w.throttle > 0.35;
        keys.brake = w.brake > 0.25;
      }
    }
    if (!who.pad) rampKeys(hands, keys, s.player.kmh, STEP);
    s.step(hands);
    const p = s.player;
    if (
      process.env.TRACE &&
      p.centre.s > +process.env.TRACE &&
      p.centre.s < +process.env.TRACE + 75 &&
      i % 10 === 0
    )
      console.log(
        p.centre.s.toFixed(0),
        'v',
        p.kmh.toFixed(0),
        'lat',
        p.centre.lat.toFixed(1),
        'want',
        circuit.at(s.pilot.line.off, p.centre.s).toFixed(1),
        'R',
        (1 / circuit.at(circuit.k, p.centre.s)).toFixed(0),
        'st',
        hands.steer.toFixed(2),
        'th',
        hands.throttle.toFixed(2),
        'br',
        hands.brake.toFixed(2),
        'yaw',
        p.yawRate.toFixed(2),
        'need',
        (p.vx * circuit.at(s.pilot.line.k, p.centre.s)).toFixed(2),
        'slip',
        (Math.atan2(p.vy, p.vx) * 57).toFixed(1),
        'rho',
        [...p.rho].map((x) => x.toFixed(2)).join(' '),
      );
    if (s.phase !== 'drive') continue;
    if (p.hit.wall > 0.6 && i - last > 70) {
      hits++;
      last = i;
      if (p.hit.wall > 4.5) hard++;
      where.push(`${Math.round(p.centre.s)}`);
    }
    const b = Math.abs(Math.atan2(p.vy, Math.abs(p.vx))) * 57.3;
    if (p.speed > 8) slip = Math.max(slip, b);
    if (p.vx < -1) spun++;
    if (p.speed < 3 && s.time > 4) {
      slow++;
      if (slow > 240) {
        s.recover();
        slow = 0;
      }
    }
  }
  return {
    laps: s.laps.map((l) => +l.time.toFixed(1)),
    hits,
    hard,
    slip: Math.round(slip),
    spun: Math.round(spun / 120),
    top: Math.round(s.top),
    where,
  };
}
if (process.argv[1]?.endsWith('person.ts')) {
  const c = new Circuit(2),
    hard: Aids = { ...AIDS_OFF, autoGears: true },
    show = (n: string, w: Person, a: Aids) => {
      const all = [1, 2, 3].map((k) => drivePerson(c, w, a, 2, k * 7));
      console.log(
        n.padEnd(34),
        'laps',
        all
          .map((x) => x.laps.join('/'))
          .join('  ')
          .padEnd(36),
        'hits',
        all.map((x) => x.hits).join(','),
        'hard',
        all.map((x) => x.hard).join(','),
        'slip',
        Math.max(...all.map((x) => x.slip)),
        'spun',
        all.map((x) => x.spun).join(','),
        'at',
        all[0].where.slice(0, 7).join(' '),
      );
    };
  show('keys, beginner, help on', { delay: 0.25, pace: 0.8, guess: 0.7, slop: 1 }, AIDS_ON);
  show('keys, average, help on', { delay: 0.2, pace: 0.88, guess: 0.85, slop: 0.7 }, AIDS_ON);
  show('keys, good, help on', { delay: 0.15, pace: 0.94, guess: 1, slop: 0.4 }, AIDS_ON);
  show('pad, average, help on', { delay: 0.2, pace: 0.9, guess: 0.85, slop: 0.7, pad: true }, AIDS_ON);
  show('pad, good, help off', { delay: 0.15, pace: 0.92, guess: 1, slop: 0.4, pad: true }, hard);
  show('keys, good, help off', { delay: 0.15, pace: 0.9, guess: 1, slop: 0.4 }, hard);
}
