// What an upgrade is worth, how much slower a wet lap is, and how qualifying times compare with race pace: node tools/measure/balance.ts venue
import { Circuit } from '../../src/track/circuit.ts';
import { lineTime, racingLine } from '../../src/track/line.ts';
import { Car, STEP, AIDS_ON } from '../../src/physics/car.ts';
import { defaultPace, Driver, wetPace } from '../../src/rivals/driver.ts';
import { Session } from '../../src/race/session.ts';
import { noUpgrades, specFor, UPGRADE_KEYS } from '../../src/physics/upgrades.ts';
const c = new Circuit(2, process.argv[2]),
  line = racingLine(c, defaultPace),
  wetLine = racingLine(c, wetPace());
/** Second lap of a driver who asks the car for everything it has, at the pace its grip allows. */
const lap = (spec: ReturnType<typeof specFor>, wet = 0) => {
  const boosted = wet
    ? wetLine
    : racingLine(c, {
        ...defaultPace,
        grip: defaultPace.grip * (spec.tyreF.mu / specFor(noUpgrades()).tyreF.mu),
        aero: defaultPace.aero * (spec.downforce / specFor(noUpgrades()).downforce),
        accel: (v: number) => Math.min(12.5, (900 * spec.power) / 760e3 / Math.max(v, 1)) - 0.00117 * v * v,
      });
  const car = new Car(c, spec),
    d = new Driver(c, boosted);
  car.wet = wet;
  d.pace = 0.97;
  car.place(0, 0);
  let prev = 0,
    start = 0,
    n = 0,
    walls = 0;
  for (let i = 0; i < 120 * 260; i++) {
    car.step(d.drive(car, STEP), AIDS_ON);
    if (car.hit.wall > 0.4) walls++;
    const s = car.centre.s;
    if (prev > c.length * 0.9 && s < c.length * 0.1) {
      if (++n === 2) return `${(i * STEP - start).toFixed(2)}${walls ? ` (${walls} wall)` : ''}`;
      start = i * STEP;
    }
    prev = s;
  }
  return 'no lap';
};
const none = noUpgrades();
console.log(
  c.venue.name,
  'ideal',
  lineTime(c, line).toFixed(2),
  '| standard',
  lap(specFor(none)),
  '| wet',
  lap(specFor(none), 1),
);
for (const k of UPGRADE_KEYS.slice(0, 4)) console.log('  full', k, lap(specFor({ ...none, [k]: 3 })));
console.log('  everything', lap(specFor({ power: 3, aero: 3, grip: 3, battery: 3, armour: 3 })));
for (const weather of ['Dry', 'Wet'] as const) {
  const s = new Session(c);
  s.startRace({ weather, laps: 3 });
  s.pilot.pace = 0.96;
  let hits = 0,
    recov = 0;
  for (let i = 0; i < 400 / STEP && s.phase !== 'done'; i++) {
    s.step(s.pilot.drive(s.player, STEP));
    for (const r of s.racers) if (r.car.hit.wall > 3) hits++;
  }
  recov = s.racers.reduce((a, r) => a + r.penalty, 0) / 3;
  const best = s.racers.map((r) => r.best ?? 0),
    sheet = s
      .qualifyingSheet(3)
      .filter((q) => !q.isPlayer)
      .sort((a, b) => a.team - b.team);
  console.log(
    `  ${weather}: you P${s.position}; best race laps`,
    best.map((x) => x.toFixed(1)).join(' '),
    '| qualifying',
    sheet.map((q) => q.time.toFixed(1)).join(' '),
    '| ratio',
    (best.reduce((a, b) => a + b, 0) / sheet.reduce((a, b) => a + b.time, 0)).toFixed(4),
    '| rival wall hits',
    hits,
    'recoveries',
    recov,
  );
}
{
  const s = new Session(c);
  s.qualify();
  s.pilot.pace = 0.99;
  let i = 0;
  for (; i < 120 / STEP && s.phase !== 'done'; i++) s.step(s.pilot.drive(s.player, STEP));
  console.log(
    '  qualifying run',
    s.phase,
    s.laps[0]?.time.toFixed(2),
    'after',
    (i * STEP).toFixed(1),
    's; slot',
    s.qualifyingSheet(3).find((q) => q.isPlayer)!.slot,
  );
}
