import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIDS_ON, Car, STEP, wetGrip } from '../src/physics/car.ts';
import { CAR } from '../src/physics/params.ts';
import {
  nextCost,
  noUpgrades,
  specFor,
  UPGRADE_KEYS,
  UPGRADE_STEPS,
  UPGRADES,
} from '../src/physics/upgrades.ts';
import { parseBest, serialiseBest } from '../src/race/best.ts';
import {
  awardRace,
  buyUpgrade,
  defaultCareer,
  nextSeason,
  parseCareer,
  PRIZE,
  serialiseCareer,
} from '../src/race/career.ts';
import { LAPS } from '../src/race/options.ts';
import { PAINTS, paintOpen } from '../src/race/paints.ts';
import { CALENDAR, rivalEdge } from '../src/race/season.ts';
import { Session, type Result } from '../src/race/session.ts';
import { TEAMS } from '../src/rivals/teams.ts';
import { Circuit } from '../src/track/circuit.ts';
import { isVenueId } from '../src/track/venues.ts';

const short = new Circuit(2, 'estadio-sol');
const finish = (mine: number): Result[] => {
  const others = TEAMS.map((_, i) => i).filter((i) => i > 0);
  return TEAMS.map((_, i) => {
    const team = i === mine - 1 ? 0 : others.shift()!;
    return {
      place: i + 1,
      name: TEAMS[team].name,
      team,
      colour: '',
      isPlayer: team === 0,
      time: 100 + i,
      best: 40 + i,
      laps: 3,
    };
  });
};
const race = (s: Session, seconds: number, pace = 0.95) => {
  s.pilot.pace = pace;
  for (let i = 0; i < seconds / STEP && s.phase !== 'done'; i++) s.step(s.pilot.drive(s.player, STEP));
};

test('season: six rounds, then a champion, then a new year with faster rivals', () => {
  assert.equal(CALENDAR.length, 6);
  for (const r of CALENDAR) assert.ok(isVenueId(r.venue) && r.laps >= 3);
  let c = defaultCareer();
  for (let i = 0; i < CALENDAR.length; i++) {
    c = { ...c, slot: 2 };
    const out = awardRace(c, finish(1));
    c = out.career;
    assert.equal(out.reward.round, i + 1);
    assert.equal(out.reward.seasonOver, i === 5);
    assert.equal(c.slot, 0, 'a grid slot is only good for one race');
  }
  assert.equal(c.round, 6);
  assert.equal(c.titles, 1);
  assert.deepEqual(c.finishes, [1, 1, 1, 1, 1, 1]);
  const extra = awardRace(c, finish(1)).career;
  assert.equal(extra.round, 6, 'a finished season cannot run a seventh round');
  const n = nextSeason(c);
  assert.equal(n.season, 2);
  assert.equal(n.round, 0);
  assert.ok(n.points.every((p) => p === 0));
  assert.equal(n.credits, c.credits);
  assert.equal(n.titles, 1);
  assert.equal(rivalEdge(1), 0);
  assert.ok(rivalEdge(2) > 0 && rivalEdge(99) <= 0.018);
  assert.deepEqual(parseCareer(serialiseCareer(c)), c);
});

test('single race: pays money, scaled by the rivals, and leaves the season alone', () => {
  const out = awardRace({ ...defaultCareer(), round: 2, finishes: [3, 4], slot: 4 }, finish(2), {
    season: false,
    scale: 1.4,
  });
  assert.equal(out.reward.points, 0);
  assert.equal(out.reward.prize, Math.round(PRIZE[1] * 1.4));
  assert.equal(out.career.round, 2);
  assert.equal(out.career.slot, 4);
  assert.ok(out.career.points.every((p) => p === 0));
});

test('garage: parts cost money, stop at three steps, and change only the player’s car', () => {
  let c = { ...defaultCareer(), races: 1, bestPlace: 1, credits: UPGRADES.power.costs[0] };
  const before = JSON.stringify(CAR);
  c = buyUpgrade(c, 'power') as typeof c;
  assert.equal(c.credits, 0);
  assert.equal(c.upgrades.power, 1);
  assert.equal(buyUpgrade(c, 'power'), c, 'no money, no part');
  c = { ...c, credits: 1e6 };
  for (let i = 0; i < 5; i++) c = buyUpgrade(c, 'power') as typeof c;
  assert.equal(c.upgrades.power, UPGRADE_STEPS);
  assert.equal(nextCost(c.upgrades, 'power'), null);
  const best = specFor(Object.fromEntries(UPGRADE_KEYS.map((k) => [k, 3])) as ReturnType<typeof noUpgrades>);
  assert.ok(
    best.power > CAR.power &&
      best.downforce > CAR.downforce &&
      best.tyreF.mu > CAR.tyreF.mu &&
      best.ersDrain < CAR.ersDrain &&
      best.fragile < CAR.fragile,
  );
  assert.equal(JSON.stringify(CAR), before);
  assert.equal(specFor(noUpgrades()), CAR);
  const s = new Session(short, null, best);
  assert.equal(s.player.spec, best);
  assert.ok(s.rivals.every((r) => r.spec === CAR));
  const quick = new Car(short, best),
    stock = new Car(short);
  for (const car of [quick, stock]) {
    car.place(20, 0, 30);
    for (let i = 0; i < 240; i++) car.step({ steer: 0, throttle: 1, brake: 0 }, AIDS_ON);
  }
  assert.ok(quick.speed > stock.speed + 0.3);
});

test('paint: two schemes have to be earned, and a save cannot cheat them open', () => {
  assert.deepEqual(
    PAINTS.filter((p) => p.needs).map((p) => p.needs),
    ['win', 'title'],
  );
  for (const p of PAINTS) assert.equal(paintOpen(p, 1, 1), true);
  assert.equal(
    paintOpen(
      PAINTS.find((p) => p.needs === 'win')!,
      0,
      0,
    ),
    false,
  );
  assert.equal(parseCareer(serialiseCareer({ ...defaultCareer(), paint: 'laurel' })).paint, PAINTS[0].id);
});

test('race setup: any slot and any length, with the field filling the other places in order', () => {
  for (const slot of [1, 5, 8])
    for (const laps of LAPS) {
      const s = new Session(short);
      s.startRace({ slot, laps });
      assert.equal(s.raceLaps, laps);
      assert.equal(s.position, slot);
      const order = [s.player, ...s.rivals].sort((a, b) =>
        a.centre.s === b.centre.s ? 0 : b.centre.s - a.centre.s,
      );
      assert.equal(order.indexOf(s.player), slot - 1);
      assert.deepEqual(
        order.filter((c) => c !== s.player),
        s.rivals,
      );
    }
  const s = new Session(short);
  s.startRace({ laps: 1, slot: 8, damage: 'Off' });
  race(s, 90);
  assert.equal(s.phase, 'done');
  assert.equal(s.laps.length, 1);
  s.player.impact(20);
  assert.equal(s.player.damage, 0, 'damage off means off');
  s.settle();
  const r = s.results();
  assert.ok(
    r.every((x) => x.time !== null),
    'everyone gets a real finishing time',
  );
  for (let i = 1; i < r.length; i++) assert.ok(r[i].time! >= r[i - 1].time!);
});

test('qualifying: a rolling start, one timed lap, and a grid place earned on time', () => {
  const s = new Session(short);
  s.qualify();
  assert.equal(s.phase, 'drive');
  assert.ok(s.player.speed > 20);
  assert.equal(s.runningUp, true);
  race(s, 90, 0.97);
  assert.equal(s.phase, 'done');
  assert.equal(s.laps.length, 1);
  assert.ok(s.laps[0].time > 30 && s.laps[0].time < 45, `lap ${s.laps[0].time}`);
  const a = s.qualifyingSheet(7),
    b = s.qualifyingSheet(7);
  assert.deepEqual(a, b, 'the same round always has the same rival times');
  assert.deepEqual(
    a.map((q) => q.slot),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  assert.equal(a.filter((q) => q.isPlayer).length, 1);
  for (let i = 1; i < 8; i++) assert.ok(a[i].time >= a[i - 1].time);
  s.setup.difficulty = 'Club';
  const club = s.qualifyingSheet(7).find((q) => q.isPlayer)!.slot;
  s.setup.difficulty = 'Elite';
  assert.ok(
    club <= s.qualifyingSheet(7).find((q) => q.isPlayer)!.slot,
    'faster rivals never give you a better slot',
  );
  const none = new Session(short);
  none.qualify();
  assert.equal(none.qualifyingSheet(1).find((q) => q.isPlayer)!.slot, 8);
});

test('wet road: less grip, longer braking, and rivals slow down for it', () => {
  assert.equal(wetGrip(0), 1);
  assert.ok(wetGrip(1) < 0.86 && wetGrip(1) > 0.7);
  assert.ok(wetGrip(1, true) < wetGrip(1, false), 'painted kerbs are worst');
  const stop = (wet: number) => {
    const c = new Car(short);
    c.wet = wet;
    c.place(30, 0, 60);
    const from = c.pose.x;
    let m = 0;
    for (let i = 0; i < 1200 && c.speed > 5; i++) {
      c.step({ steer: 0, throttle: 0, brake: 1 }, AIDS_ON);
      m += c.speed * STEP;
    }
    void from;
    return m;
  };
  assert.ok(stop(1) > stop(0) * 1.06, `${stop(1)} against ${stop(0)}`);
  const lap = (weather: 'Dry' | 'Wet') => {
    const s = new Session(short);
    s.startRace({ weather, laps: 1 });
    race(s, 100);
    s.settle();
    return s.results().find((r) => r.team === 1)!.time!;
  };
  const dry = lap('Dry'),
    wet = lap('Wet');
  assert.ok(wet > dry * 1.05 && wet < dry * 1.3, `dry ${dry}, wet ${wet}`);
  const later = new Session(short);
  later.startRace({ weather: 'Changeable', laps: 1 });
  assert.equal(later.wet, 0);
  race(later, 100);
  assert.ok(later.wet > 0.9, 'the rain arrives before the flag');
});

test('ghost: your best lap is saved with its path and drives it again', () => {
  const s = new Session(short);
  s.practice(false, true);
  let saved = '';
  s.onRecord = (l, t, lane) => {
    saved = serialiseBest(l, t, lane);
  };
  s.pilot.pace = 0.95;
  for (let i = 0; i < 60 / STEP && !s.laps.length; i++) s.step(s.pilot.drive(s.player, STEP));
  const best = parseBest(saved, short.length)!;
  assert.ok(best?.lane, 'the lane is stored');
  assert.equal(
    parseBest(saved.replace(/"lane":\[[^,]+/, '"lane":["x"'), short.length)?.lane ?? null,
    null,
    'a broken lane is dropped, the time is kept',
  );
  const g = new Session(short, best);
  g.practice(false, true);
  const pose = {
    x: 0,
    y: 0,
    h: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    steer: 0,
    wheelH: new Float64Array(4),
    spin: new Float64Array(4),
  };
  assert.equal(g.ghost(pose), false, 'no ghost on the grid');
  g.phase = 'drive';
  g.lapTime = best.trace[100];
  assert.equal(g.ghost(pose), true);
  const want = short.point(500, best.lane![100]);
  assert.ok(
    Math.hypot(pose.x - want.x, pose.y - want.y) < 1.5,
    `${pose.x} ${pose.y} against ${want.x} ${want.y}`,
  );
  g.lapTime = best.lap.time + 1;
  assert.equal(g.ghost(pose), false, 'it has finished');
  g.practice(false, false);
  g.phase = 'drive';
  g.lapTime = 5;
  assert.equal(g.ghost(pose), false, 'switched off');
});

test('live order: matches the race position and gives sensible gaps', () => {
  const s = new Session(short);
  s.startRace({ laps: 1 });
  race(s, 14);
  const o = s.order();
  assert.equal(o.length, 8);
  assert.equal(o.findIndex((r) => r.isPlayer) + 1, s.position);
  assert.equal(o[0].gap, 0);
  assert.ok(o.slice(1).every((r) => r.gap >= 0 && r.gap < 30));
});
