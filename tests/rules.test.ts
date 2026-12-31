import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIDS_OFF, AIDS_ON, Car, STEP } from '../src/physics/car.ts';
import { Circuit } from '../src/track/circuit.ts';
import { collide, collideField } from '../src/race/contact.ts';
import { formatTime, RECOVER_PENALTY, Session } from '../src/race/session.ts';
import {
  BEST_PREFIX,
  bestKey,
  loadBest,
  parseBest,
  saveBest,
  serialiseBest,
  type SavedBest,
} from '../src/race/best.ts';
import {
  awardRace,
  CAREER_KEY,
  defaultCareer,
  FAST_LAP_CREDITS,
  FAST_LAP_POINTS,
  LEGACY_CAREER_KEY,
  parseCareer,
  POINTS,
  PRIZE,
  serialiseCareer,
  standings,
} from '../src/race/career.ts';
import type { Result } from '../src/race/session.ts';
import { TEAMS } from '../src/rivals/teams.ts';
import {
  DEFAULT_PAD,
  defaultSettings,
  LEGACY_SETTINGS_KEY,
  loadSettings,
  normaliseSettings,
  PAD_ACTIONS,
  SETTINGS_KEY,
} from '../src/ui/settings.ts';
import { DEFAULT_VENUE_ID, isVenueId, venueById, VENUES } from '../src/track/venues.ts';
import { defaultPace, Driver } from '../src/rivals/driver.ts';
import { racingLine } from '../src/track/line.ts';

const track = new Circuit(2),
  L = track.length;

test('settings: defaults are complete and valid', () => {
  const d = defaultSettings();
  assert.equal(d.quality, 'high');
  assert.equal(d.view, 'chase');
  assert.deepEqual(d.aids, AIDS_ON);
  assert.equal(d.company, 'Ghost');
  assert.equal(d.meter, false);
  assert.equal(d.sound, true);
  assert.equal(d.sensitivity, 1);
  assert.equal(d.fov, 60);
  assert.equal(d.deadzone, 0.07);
  assert.equal(d.venue, DEFAULT_VENUE_ID);
  assert.equal(d.pad.boost, 10);
  assert.equal(normaliseSettings({ pad: { boost: 4 } }).pad.boost, 4);
  assert.deepEqual(normaliseSettings(d), d);
  assert.equal(normaliseSettings({ venue: 'estadio-sol' }).venue, 'estadio-sol');
  assert.equal(normaliseSettings({ venue: 'pinar-airfield' }).venue, 'pinar-airfield');
  for (const bad of ['monaco', '', 'PORT-MAREN', 1, null, ['port-maren']])
    assert.equal(normaliseSettings({ venue: bad }).venue, DEFAULT_VENUE_ID);
});

test('settings: legacy boolean aids and old fields migrate', () => {
  const legacy = normaliseSettings({ quality: 'low', aids: false, view: 'cockpit', meter: true });
  assert.equal(legacy.quality, 'low');
  assert.equal(legacy.view, 'cockpit');
  assert.equal(legacy.meter, true);
  assert.deepEqual(legacy.aids, { steering: false, traction: false, abs: false, autoGears: false });
  assert.equal(legacy.sound, true, 'newer fields fall back to defaults');
  assert.deepEqual(legacy.pad, DEFAULT_PAD);
  assert.deepEqual(normaliseSettings({ aids: true }).aids, AIDS_ON);
  assert.deepEqual(normaliseSettings({ aids: { steering: false, abs: true } }).aids, {
    steering: false,
    traction: true,
    abs: true,
    autoGears: true,
  });
});

test('settings: corrupt data is rejected and numeric ranges are clamped', () => {
  for (const bad of [null, undefined, 12, 'nope', [], true])
    assert.deepEqual(normaliseSettings(bad), defaultSettings());
  const messy = normaliseSettings({
    quality: 'ultra',
    view: 'bird',
    aids: 'yes',
    company: 'no',
    laps: 7,
    slot: 40,
    weather: 'Snow',
    damage: 3,
    volume: 9,
    meter: 1,
    sound: 0,
    sensitivity: Infinity,
    deadzone: -3,
    fov: 500,
    pad: { lookBack: 99, camera: 4.5, recover: 'x', aids: -1, restart: null },
  });
  const d = defaultSettings();
  assert.equal(messy.quality, d.quality);
  assert.equal(messy.view, d.view);
  assert.deepEqual(messy.aids, d.aids);
  assert.equal(messy.company, d.company);
  assert.equal(messy.laps, d.laps);
  assert.equal(messy.slot, 8);
  assert.equal(messy.weather, 'Dry');
  assert.equal(messy.damage, 'Full');
  assert.equal(messy.volume, 1);
  assert.equal(messy.meter, d.meter);
  assert.equal(messy.sound, d.sound);
  assert.equal(messy.sensitivity, d.sensitivity);
  assert.equal(messy.deadzone, 0.02);
  assert.equal(messy.fov, 74);
  assert.deepEqual(messy.pad, DEFAULT_PAD);
  const okPad = normaliseSettings({ pad: { lookBack: 4, camera: 16 } }).pad;
  assert.equal(okPad.lookBack, 4);
  assert.equal(okPad.camera, 16);
  for (const { key } of PAD_ACTIONS)
    assert.ok(Number.isInteger(okPad[key]) && okPad[key] >= 0 && okPad[key] <= 16);
});

test('settings: stored values load, query overrides valid fields, corrupt storage falls back', () => {
  const store = new Map<string, string>();
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  });
  try {
    const saved = JSON.stringify({
      quality: 'medium',
      aids: false,
      sensitivity: 1.4,
      deadzone: 0.12,
      fov: 66,
      pad: { camera: 5 },
    });
    assert.equal(SETTINGS_KEY, 'aftergrid');
    assert.equal(LEGACY_SETTINGS_KEY, 'saltline');
    store.set(SETTINGS_KEY, saved);
    const s = loadSettings(new URLSearchParams('quality=low&view=tv&deadzone=0.9'));
    assert.equal(s.quality, 'low');
    assert.equal(s.view, 'tv');
    assert.equal(s.sensitivity, 1.4);
    assert.equal(s.fov, 66);
    assert.equal(s.deadzone, 0.12, 'a query parameter does not touch the dead zone');
    assert.equal(s.pad.camera, 5);
    assert.deepEqual(s.aids, { steering: false, traction: false, abs: false, autoGears: false });
    assert.equal(s.venue, DEFAULT_VENUE_ID);
    store.set(SETTINGS_KEY, JSON.stringify({ venue: 'estadio-sol' }));
    assert.equal(loadSettings(new URLSearchParams()).venue, 'estadio-sol');
    assert.equal(loadSettings(new URLSearchParams('venue=pinar-airfield')).venue, 'pinar-airfield');
    assert.equal(
      loadSettings(new URLSearchParams('venue=nowhere')).venue,
      'estadio-sol',
      'an invalid query venue is ignored',
    );
    store.set(SETTINGS_KEY, saved);
    store.clear();
    store.set(LEGACY_SETTINGS_KEY, saved);
    const old = loadSettings(new URLSearchParams());
    assert.equal(old.quality, 'medium');
    assert.equal(old.sensitivity, 1.4);
    assert.equal(old.pad.camera, 5);
    store.set(SETTINGS_KEY, JSON.stringify({ quality: 'low' }));
    store.set(LEGACY_SETTINGS_KEY, saved);
    assert.equal(loadSettings(new URLSearchParams()).quality, 'low', 'the current key wins when both exist');
    store.delete(SETTINGS_KEY);
    store.set(LEGACY_SETTINGS_KEY, '{not json');
    store.set(SETTINGS_KEY, '{not json');
    assert.deepEqual(loadSettings(new URLSearchParams('quality=potato&view=side')), defaultSettings());
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete (globalThis as any).localStorage;
  }
});

test('best: a saved lap and ghost trace round-trip', () => {
  const cells = Math.ceil(L / 5) + 2,
    lap = { time: 71.512, sectors: [24.1, 23.4, 24.012] },
    trace = Float32Array.from({ length: cells }, (_, i) => i * 0.02);
  const raw = serialiseBest(lap, trace),
    back = parseBest(raw, L)!;
  assert.ok(back);
  assert.ok(Math.abs(back.lap.time - lap.time) < 0.001);
  back.lap.sectors.forEach((v, i) => assert.ok(Math.abs(v - lap.sectors[i]) < 0.001));
  assert.equal(back.trace.length, cells);
  assert.ok(Math.abs(back.trace[cells - 1] - trace[cells - 1]) < 0.001);
  assert.ok(Math.abs(back.lap.sectors.reduce((a, b) => a + b, 0) - back.lap.time) < 0.01);
});

test('best: corrupt, mismatched or impossible records are rejected', () => {
  const cells = Math.ceil(L / 5) + 2,
    good = { time: 71.5, sectors: [23.5, 24, 24], trace: Array(cells).fill(1) };
  assert.equal(parseBest(null, L), null);
  assert.equal(parseBest('nope', L), null);
  assert.equal(parseBest('[]', L), null);
  assert.equal(parseBest('null', L), null);
  assert.ok(parseBest(JSON.stringify(good), L));
  assert.equal(parseBest(JSON.stringify({ ...good, sectors: [10, 10, 10] }), L), null, 'sectors must add up');
  assert.equal(parseBest(JSON.stringify({ ...good, sectors: [23, -1, 49.5] }), L), null, 'negative sector');
  assert.equal(
    parseBest(JSON.stringify({ ...good, trace: good.trace.slice(1) }), L),
    null,
    'wrong trace length',
  );
  assert.equal(
    parseBest(JSON.stringify({ ...good, trace: good.trace.map((_, i) => (i === 3 ? -5 : 1)) }), L),
    null,
    'negative trace time',
  );
  assert.equal(
    parseBest(JSON.stringify({ ...good, trace: good.trace.map(() => 'x') }), L),
    null,
    'non-numeric trace',
  );
  assert.equal(
    parseBest(JSON.stringify({ ...good, time: 5, sectors: [1, 2, 2] }), L),
    null,
    'impossibly quick lap',
  );
  assert.equal(
    parseBest(JSON.stringify({ ...good, time: 5000, sectors: [2000, 1500, 1500] }), L),
    null,
    'impossibly slow lap',
  );
});

test('best: each venue keeps its own record and legacy keys migrate to Port Maren', () => {
  const make = (venueId: string) => {
    const c = new Circuit(2, venueId),
      cells = Math.ceil(c.length / 5) + 2;
    return {
      length: c.length,
      lap: { time: 71.25, sectors: [23.5, 24, 23.75] },
      trace: Float32Array.from({ length: cells }, (_, i) => i * 0.01),
    };
  };
  const stores = new Map<string, string>();
  const store = {
    getItem: (k: string) => stores.get(k) ?? null,
    setItem: (k: string, v: string) => void stores.set(k, v),
  };
  assert.equal(BEST_PREFIX, 'aftergrid.best.');
  assert.equal(bestKey('pinar-airfield'), 'aftergrid.best.pinar-airfield');
  const sol = make('estadio-sol'),
    pinar = make('pinar-airfield'),
    maren = make(DEFAULT_VENUE_ID);
  saveBest(store, 'estadio-sol', sol.lap, sol.trace);
  assert.ok(loadBest(store, 'estadio-sol', sol.length));
  assert.equal(loadBest(store, 'port-maren', maren.length), null, 'another venue does not see the record');
  assert.equal(loadBest(store, 'pinar-airfield', pinar.length), null);
  assert.equal(loadBest(store, 'estadio-sol', pinar.length), null, 'a record must match its venue length');
  saveBest(store, 'nowhere', pinar.lap, pinar.trace);
  assert.equal(loadBest(store, 'nowhere', pinar.length), null);

  // Old unsuffixed keys belong to Port Maren and are copied to its own key on first read.
  stores.clear();
  stores.set('aftergrid.best', serialiseBest(maren.lap, maren.trace));
  assert.equal(loadBest(store, 'estadio-sol', sol.length), null, 'legacy keys are only read for Port Maren');
  const migrated = loadBest(store, DEFAULT_VENUE_ID, maren.length);
  assert.ok(migrated);
  assert.ok(Math.abs(migrated.lap.time - maren.lap.time) < 0.001);
  assert.ok(stores.has(bestKey(DEFAULT_VENUE_ID)), 'legacy record copied to the per-venue key');

  stores.clear();
  stores.set('saltline.best', serialiseBest(maren.lap, maren.trace));
  assert.ok(loadBest(store, DEFAULT_VENUE_ID, maren.length), 'oldest saltline key still migrates');
  assert.ok(stores.has(bestKey(DEFAULT_VENUE_ID)));
});

test('venues: catalogue and geometry are valid, distinct closed circuits', () => {
  assert.equal(new Set(VENUES.map((v) => v.id)).size, VENUES.length);
  assert.equal(DEFAULT_VENUE_ID, 'port-maren');
  for (const bad of ['', 'port', 'nowhere', null, undefined, 3]) assert.equal(isVenueId(bad), false);
  for (const venue of VENUES) assert.equal(venueById(venue.id), venue);
  assert.equal(venueById('missing'), VENUES[0]);
  for (const venue of VENUES) {
    const c = new Circuit(2, venue.id);
    assert.equal(c.venue, venue);
    assert.equal(c.half, venue.half);
    assert.equal(c.wall, venue.wall);
    assert.ok(c.length > 1800 && c.length < 5000, `${venue.id} length ${c.length}`);
    for (const arr of [c.x, c.y, c.h, c.tx, c.ty, c.k, c.slope])
      assert.ok([...arr].every(Number.isFinite), `${venue.id} finite`);
    let maxGap = 0;
    for (let i = 0; i < c.n; i++) {
      const j = (i + 1) % c.n;
      assert.ok(Math.abs(Math.hypot(c.tx[i], c.ty[i]) - 1) < 1e-6, `${venue.id} tangent at ${i}`);
      maxGap = Math.max(maxGap, Math.hypot(c.x[j] - c.x[i], c.y[j] - c.y[i]));
    }
    assert.ok(maxGap < 6, `${venue.id} sample gap ${maxGap}`);
    let minSep = Infinity;
    for (let i = 0; i < c.n; i += 2)
      for (let j = i + 40; j < c.n; j += 2) {
        if (c.n - (j - i) < 40) continue;
        minSep = Math.min(minSep, Math.hypot(c.x[i] - c.x[j], c.y[i] - c.y[j]));
      }
    assert.ok(minSep > c.wall * 2 + 4, `${venue.id} tracks overlap: ${minSep}`);
    assert.equal(c.names.length, venue.corners.filter((x) => x.name).length);
    assert.ok(c.names.every((t) => t.s >= 0 && t.s < c.length));
    for (let i = 1; i < c.names.length; i++) assert.ok(c.names[i - 1].s <= c.names[i].s);
    const s = new Session(c);
    s.startRace();
    assert.equal(s.field.length, 8);
    assert.equal(s.position, 6);
    assert.equal(
      new Set(s.field.map((car) => `${car.pose.x.toFixed(2)},${car.pose.y.toFixed(2)}`)).size,
      8,
      `${venue.id} grid distinct`,
    );
    assert.ok(
      s.field.every((car) => Number.isFinite(car.centre.s) && Math.abs(car.centre.lat) < c.half),
      `${venue.id} grid on road`,
    );
  }
});

test('venues: the racing line carries a clean three-lap run on every circuit', () => {
  for (const venue of VENUES) {
    const c = new Circuit(2, venue.id),
      s = new Session(c);
    s.practice(false);
    let walls = 0,
      steps = 0;
    while (s.laps.length < 3 && steps++ < 120 * 260) {
      s.step(s.pilot.drive(s.player, STEP));
      if (s.player.hit.wall > 0.3) walls++;
    }
    assert.equal(s.laps.length, 3, `${venue.id} laps`);
    assert.equal(walls, 0, `${venue.id} wall hits ${walls}`);
    assert.equal(s.player.damage, 0, `${venue.id} damage`);
    for (const lap of s.laps)
      assert.ok(
        lap.time > 25 &&
          lap.time < 100 &&
          Math.abs(lap.sectors.reduce((a, b) => a + b, 0) - lap.time) < 0.001,
        `${venue.id} lap ${lap.time}`,
      );
  }
});

test('formatTime reads minutes, seconds and milliseconds', () => {
  assert.equal(formatTime(0), '0:00.000');
  assert.equal(formatTime(71.5123), '1:11.512');
  assert.equal(formatTime(59.9996), '1:00.000');
  assert.equal(formatTime(600.04), '10:00.040');
});

test('contact: an overlapping pair exchanges momentum without losing it', () => {
  const a = new Car(track),
    b = new Car(track);
  a.place(0, 0);
  b.place(0, 0);
  a.pose.heading = b.pose.heading = 0;
  a.pose.x = 0;
  a.pose.y = 0;
  b.pose.x = 5.3;
  b.pose.y = 0.4;
  a.vx = 30;
  a.vy = 0;
  b.vx = 10;
  b.vy = 0;
  a.yawRate = b.yawRate = 0;
  const mass = a.spec.mass,
    px = (a.vx + b.vx) * mass,
    py = (a.vy + b.vy) * mass;
  const closing = collide(a, b);
  assert.ok(closing > 15 && closing < 22, `closing ${closing}`);
  assert.ok(Math.abs((a.vx + b.vx) * mass - px) < 1e-6, 'x momentum conserved');
  assert.ok(Math.abs((a.vy + b.vy) * mass - py) < 1e-6, 'y momentum conserved');
  assert.ok(a.vx < 30 && b.vx > 10, `a ${a.vx} b ${b.vx}`);
  assert.ok(Number.isFinite(a.vy + b.vy + a.yawRate + b.yawRate));
  assert.ok(Math.abs(a.yawRate) + Math.abs(b.yawRate) > 0.01, 'offset contact spins the cars');
  assert.ok(Math.abs(a.hit.bump - closing) < 1e-9 && Math.abs(b.hit.bump - closing) < 1e-9);
  // the pair must be no longer interpenetrating after separation
  collide(a, b);
  assert.equal(collide(a, b), 0, 'already separated');
});

test('contact: separated cars do not touch and field collision finds the strongest hit', () => {
  const far = [new Car(track), new Car(track)];
  far[0].place(100, -3);
  far[1].place(130, 3);
  assert.equal(collideField(far), 0);
  assert.equal(collide(far[0], far[1]), 0);
  const cars = [new Car(track), new Car(track), new Car(track)];
  cars.forEach((c) => {
    c.place(0, 0);
    c.pose.heading = 0;
    c.pose.y = 0;
    c.vx = 0;
    c.vy = 0;
  });
  cars[0].pose.x = 0;
  cars[1].pose.x = 5.3;
  cars[2].pose.x = 10.6;
  cars[1].vx = 8;
  cars[2].vx = 0;
  const hit = collideField(cars);
  assert.ok(hit > 0);
  assert.ok(Number.isFinite(cars[0].vx + cars[2].vx));
});

test('race: grid holds eight distinct cars, lights start the race once', () => {
  const s = new Session(track);
  s.startRace();
  assert.equal(s.phase, 'grid');
  assert.equal(s.racers.length, 7);
  assert.equal(s.field.length, 8);
  assert.equal(s.field[0], s.player);
  const xs = s.field.map((c) => c.pose.x);
  assert.equal(new Set(xs).size, 8, 'all grid slots distinct');
  assert.equal(s.position, 6);
  assert.ok(s.player.centre.s > L - 100, 'player starts behind the line');
  let goes = 0,
    steps = 0,
    crossed = false;
  while (s.phase === 'grid' && steps++ < 1200) {
    s.step({ steer: 0, throttle: 1, brake: 0 });
    if (s.news.some((n) => n.kind === 'go')) goes++;
  }
  assert.equal(s.phase, 'drive');
  assert.equal(goes, 1);
  assert.equal(s.lapTime, 0);
  assert.equal(
    s.racers.every((r) => r.laps.length === 0),
    true,
  );
  s.step(s.pilot.drive(s.player, STEP));
  assert.ok(Math.abs(s.lapTime - STEP) < 1e-12);
  // crossing the line just after the start is not yet a completed lap: the clock starts as the car leaves the grid
  let prevS = s.player.centre.s;
  while (s.laps.length === 0 && steps++ < 120 * 20) {
    s.step(s.pilot.drive(s.player, STEP));
    const cur = s.player.centre.s;
    if (prevS > L * 0.9 && cur < L * 0.1) {
      assert.equal(s.laps.length, 0, 'no lap counted at the first line crossing');
      crossed = true;
    }
    prevS = cur;
    if (crossed) break;
  }
  assert.equal(crossed, true);
});

test('race: a full three-lap race finishes with a complete, ordered classification', () => {
  const s = new Session(track);
  s.startRace();
  let guard = 0;
  while (s.phase === 'grid' && guard++ < 1200) s.step({ steer: 0, throttle: 0, brake: 0 });
  while (s.phase === 'drive' && guard++ < 120 * 280) s.step(s.pilot.drive(s.player, STEP));
  assert.equal(s.phase, 'done');
  assert.equal(s.laps.length, 3);
  assert.ok(s.position > 1 && s.position <= 8, 'Pro field beats the conservative pilot');
  assert.equal(s.results().length, 8);
  const results = s.results();
  assert.deepEqual(
    results.map((r) => r.place),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  const me = results.find((r) => r.isPlayer)!;
  assert.equal(me.place, s.position);
  assert.ok(me.time !== null && me.time > 150 && me.time < 280, `time ${me.time}`);
  assert.ok(Math.abs(me.time - s.laps.reduce((a, l) => a + l.time, 0)) < 1e-9);
  assert.ok(me.best !== null && Math.abs(me.best - Math.min(...s.laps.map((l) => l.time))) < 1e-9);
  const others = results.filter((r) => !r.isPlayer);
  assert.equal(
    others.every(
      (r) =>
        r.laps <= 3 &&
        (r.place < me.place ? r.time !== null && r.time <= me.time! : r.time === null || r.time >= me.time!),
    ),
    true,
    'finishers ahead of the player have faster times',
  );
  for (let i = 1; i < results.length; i++) {
    const a = results[i - 1],
      b = results[i];
    if (a.time !== null && b.time !== null) assert.ok(a.time <= b.time + 1e-9);
    else assert.ok(a.time !== null || b.time === null);
  }
  assert.ok(s.racers.some((r) => r.dist > 0 && Number.isFinite(r.dist)));
  assert.ok(s.allTime && s.allTimeTrace, 'player record captured');
});

test('race: restarting from the grid clears the run but keeps the all-time best', () => {
  const s = new Session(track);
  s.startRace();
  let guard = 0;
  while (s.phase === 'grid' && guard++ < 1200) s.step({ steer: 0, throttle: 0, brake: 0 });
  while (s.phase === 'drive' && guard++ < 120 * 280) s.step(s.pilot.drive(s.player, STEP));
  const allTime = s.allTime;
  assert.ok(allTime);
  s.grid();
  assert.equal(s.phase, 'grid');
  assert.equal(s.lap, 0);
  assert.equal(s.lapTime, 0);
  assert.equal(s.time, 0);
  assert.equal(s.laps.length, 0);
  assert.equal(s.results().filter((r) => r.time !== null).length, 0, 'classification times cleared');
  assert.equal(
    s.racers.every((r) => r.laps.length === 0 && r.dist === 0 && !r.finished),
    true,
  );
  assert.equal(s.allTime, allTime);
  assert.equal(s.best, allTime, 'best lap carries as the target for the next run');
  assert.equal(s.field.length, 8);
});

test('saved record is restored as the target and a faster lap updates it once', () => {
  const cells = Math.ceil(L / 5) + 2,
    fake: SavedBest = {
      lap: { time: 999, sectors: [333, 333, 333] },
      trace: Float32Array.from({ length: cells }, () => 999),
    };
  const s = new Session(track, fake);
  const recorded: { time: number; len: number }[] = [];
  s.onRecord = (lap, trace) => recorded.push({ time: lap.time, len: trace.length });
  assert.equal(s.allTime, fake.lap);
  assert.equal(s.best, fake.lap);
  assert.equal(s['bestTrace'], fake.trace);
  s.startRace();
  let guard = 0;
  while (s.phase === 'grid' && guard++ < 1200) s.step({ steer: 0, throttle: 0, brake: 0 });
  while (s.phase === 'drive' && s.laps.length === 0 && guard++ < 120 * 140)
    s.step(s.pilot.drive(s.player, STEP));
  assert.ok(s.laps.length >= 1);
  assert.equal(recorded.length, 1, 'first flying lap beats the old record and is saved');
  assert.ok(recorded[0].time < 999 && recorded[0].len === cells);
  assert.ok(s.allTime && s.allTime.time < 999);
  // a slower saved record is never overwritten
  const slow = new Session(track, {
      lap: { time: 10, sectors: [3, 3, 4] },
      trace: Float32Array.from({ length: cells }, () => 1),
    }),
    got: number[] = [];
  slow.onRecord = (lap) => got.push(lap.time);
  slow.startRace();
  guard = 0;
  while (slow.phase === 'grid' && guard++ < 1200) slow.step({ steer: 0, throttle: 0, brake: 0 });
  while (slow.phase === 'drive' && slow.laps.length < 2 && guard++ < 120 * 210)
    slow.step(slow.pilot.drive(slow.player, STEP));
  assert.ok(slow.laps.length >= 2);
  assert.equal(got.length, 0, 'slower laps do not replace the saved best');
  assert.equal(slow.allTime!.time, 10);
});

/** Classification with the player at `playerPlace`; rival teams fill the other places in order. */
const classification = (
  playerPlace: number,
  playerBest: number | null = 70,
  rivalBests: (number | null)[] = [],
): Result[] => {
  const others = TEAMS.slice(1).map((t, i) => ({ ...t, team: i + 1, best: rivalBests[i] ?? 71 + i }));
  const rows: Result[] = [];
  let next = 0;
  for (let place = 1; place <= TEAMS.length; place++) {
    if (place === playerPlace)
      rows.push({
        place,
        name: TEAMS[0].name,
        team: 0,
        colour: TEAMS[0].colour,
        isPlayer: true,
        time: 200 + place,
        best: playerBest,
        laps: 3,
      });
    else {
      const o = others[next++];
      rows.push({
        place,
        name: o.name,
        team: o.team,
        colour: o.colour,
        isPlayer: false,
        time: 200 + place,
        best: o.best,
        laps: 3,
      });
    }
  }
  return rows;
};

test('career: defaults round-trip and corrupt saves start fresh', () => {
  const c = defaultCareer();
  assert.equal(CAREER_KEY, 'aftergrid.career');
  assert.equal(LEGACY_CAREER_KEY, 'saltline.career');
  assert.equal(c.races, 0);
  assert.equal(c.credits, 0);
  assert.equal(c.points.length, TEAMS.length);
  assert.deepEqual(parseCareer(null), c);
  assert.deepEqual(parseCareer(undefined), c);
  assert.deepEqual(parseCareer(''), c);
  const rich = {
    races: 4,
    wins: 2,
    podiums: 3,
    credits: 4321,
    bestPlace: 1,
    points: [99, 40, 32, 20, 18, 12, 8, 4],
  };
  // A save from before seasons keeps the money and the totals, and starts season one with a clean table.
  const old = parseCareer(JSON.stringify(rich));
  assert.deepEqual(old, { ...c, races: 4, wins: 2, podiums: 3, credits: 4321, bestPlace: 1 });
  const full = {
    ...old,
    points: rich.points,
    season: 2,
    round: 3,
    titles: 1,
    finishes: [1, 4, 2],
    slot: 5,
    upgrades: { power: 2, aero: 0, grip: 1, battery: 3, armour: 0 },
    paint: 'laurel',
  };
  assert.deepEqual(parseCareer(serialiseCareer(full)), full);
  for (const bad of [
    '{nope',
    '[]',
    '12',
    'null',
    JSON.stringify({ ...rich, races: 2 }),
    JSON.stringify({ ...rich, wins: 5 }),
    JSON.stringify({ ...rich, podiums: 5 }),
    JSON.stringify({ ...rich, bestPlace: 0 }),
    JSON.stringify({ ...rich, bestPlace: 9 }),
    JSON.stringify({ ...rich, credits: -1 }),
    JSON.stringify({ ...rich, races: 1.5 }),
    JSON.stringify({ ...rich, points: [1, 2] }),
    JSON.stringify({ ...rich, points: [1, 2, 3, 4, 5, 6, 7, 'x'] }),
    JSON.stringify({ races: 0, wins: 0, podiums: 0, credits: 100, bestPlace: 0, points: rich.points }),
  ])
    assert.deepEqual(parseCareer(bad), c, bad);
});

test('career: every finishing place earns its points and prize, with podium and fastest-lap bonuses', () => {
  for (let place = 1; place <= TEAMS.length; place++) {
    const out = awardRace(defaultCareer(), classification(place, 69));
    assert.equal(out.reward.place, place);
    assert.equal(out.reward.win, place === 1);
    assert.equal(out.reward.podium, place <= 3);
    assert.equal(out.reward.fastestLap, true);
    assert.equal(out.reward.basePoints, POINTS[place - 1]);
    assert.equal(out.reward.prize, PRIZE[place - 1]);
    assert.equal(out.reward.bonusPoints, FAST_LAP_POINTS);
    assert.equal(out.reward.bonusCredits, FAST_LAP_CREDITS);
    assert.equal(out.reward.points, POINTS[place - 1] + FAST_LAP_POINTS);
    assert.equal(out.reward.credits, PRIZE[place - 1] + FAST_LAP_CREDITS);
    assert.equal(out.career.races, 1);
    assert.equal(out.career.wins, place === 1 ? 1 : 0);
    assert.equal(out.career.podiums, place <= 3 ? 1 : 0);
    assert.equal(out.career.bestPlace, place);
    assert.equal(out.career.credits, PRIZE[place - 1] + FAST_LAP_CREDITS);
    assert.equal(out.career.points[0], POINTS[place - 1] + FAST_LAP_POINTS);
  }
  const noFast = awardRace(defaultCareer(), classification(2, 72, [71, 73, 74, 75, 76, 77]));
  assert.equal(noFast.reward.fastestLap, false);
  assert.equal(noFast.reward.bonusPoints, 0);
  assert.equal(noFast.reward.bonusCredits, 0);
  assert.equal(noFast.reward.points, 18);
  assert.equal(noFast.reward.credits, 900);
  const noTime = awardRace(defaultCareer(), classification(4, null));
  assert.equal(noTime.reward.fastestLap, false);
  assert.equal(noTime.reward.points, 12);
  const tied = awardRace(defaultCareer(), classification(1, 71, [71, 72, 73, 74, 75, 76]));
  assert.equal(tied.reward.fastestLap, true, 'a shared fastest lap is not beaten by anyone');
});

test('career: championship points accrue to every team across races and standings sort stably', () => {
  const r1 = classification(1, 70, [75, 74, 73, 72, 71, 76, 77]);
  const r2 = classification(3, 71, [70, 72, 73, 74, 75, 76, 77]);
  const a = awardRace(defaultCareer(), r1),
    b = awardRace(a.career, r2);
  assert.equal(b.career.races, 2);
  assert.equal(b.career.wins, 1);
  assert.equal(b.career.podiums, 2);
  assert.equal(b.career.bestPlace, 1);
  // Fastest lap in race one only: Vega set the pace in race two.
  assert.equal(b.career.credits, PRIZE[0] + FAST_LAP_CREDITS + PRIZE[2]);
  // Race 1: player 1st, Vega 2nd, Halo 3rd... Race 2: player 3rd, Vega 1st, Halo 2nd...
  assert.equal(b.career.points[0], 25 + 1 + 15);
  assert.equal(b.career.points[1], 18 + 25);
  assert.equal(b.career.points[2], 15 + 18);
  const table = standings(b.career);
  assert.equal(table.length, TEAMS.length);
  assert.deepEqual(
    table.map((r) => r.place),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  assert.equal(table[0].name, 'Vega');
  assert.equal(table[0].points, 43);
  assert.equal(table[1].isPlayer, true);
  assert.equal(table[1].name, 'You');
  assert.equal(table[1].points, 41);
  const consistent = table.every((r, i) => i === 0 || table[i - 1].points >= r.points);
  assert.equal(consistent, true);
  // A fresh championship ties everyone on zero, and the player keeps first place on the tie-break.
  const fresh = standings(defaultCareer());
  assert.equal(
    fresh.every((r) => r.points === 0),
    true,
  );
  assert.equal(fresh[0].isPlayer, true);
  assert.deepEqual(
    fresh.map((r) => r.team),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
});

test('recover: only while driving, recentres the car and adds the time penalty', () => {
  const s = new Session(track);
  s.phase = 'drive';
  s.lapTime = 10;
  s.player.place(600, 5.5, 20);
  s.player.pose.heading += 1.2;
  s.recover();
  assert.ok(Math.abs(s.lapTime - (10 + RECOVER_PENALTY)) < 1e-9, `lap clock ${s.lapTime}`);
  assert.ok(Math.abs(s.player.centre.lat) < 0.25, `recentred lat ${s.player.centre.lat}`);
  assert.ok(s.news.some((n) => n.kind === 'info' && n.text.includes(`${RECOVER_PENALTY} seconds`)));
  const g = new Session(track);
  g.startRace();
  g.lapTime = 4;
  g.recover();
  assert.equal(g.lapTime, 4, 'no recovery before the start');
  g.phase = 'drive';
  g.player.place(120, 5);
  g.player.impact(18);
  g.rivals[0].place(110, 0, 55);
  g.recover();
  assert.equal(g.player.damage, 0);
  assert.ok(Math.abs(g.player.centre.lat) > 2.7, 'repair avoids a fast approaching car');
});

test('side rub transfers lateral momentum without breaking the wings, hard hits cost aero until recovery', () => {
  const a = new Car(track),
    b = new Car(track);
  a.place(100, 0, 40);
  b.place(100, 1.9, 40);
  a.vy = 1;
  assert.ok(collide(a, b) > 0.9);
  assert.ok(b.vy > 0 && Math.abs(a.vy + b.vy - 1) < 1e-6);
  assert.equal(a.damage + b.damage, 0);
  a.place(100, 0, 62);
  b.place(105.2, 0, 30);
  assert.ok(collide(a, b) > 30);
  assert.equal(a.damage, 1);
  assert.equal(b.damage, 1);
  assert.ok(Math.hypot(a.hit.x - b.hit.x, a.hit.y - b.hit.y) < 0.001);
  const clean = new Car(track);
  clean.place(100, 0, 62);
  a.place(100, 0, 62);
  a.impact(18);
  for (let i = 0; i < 60; i++)
    for (const car of [a, clean]) car.step({ steer: 0, throttle: 1, brake: 0 }, AIDS_ON);
  assert.ok(clean.speed > a.speed);
  a.place(100, 0);
  assert.equal(a.damage, 0);
});

test('lighting and rival settings survive a save, invalid values revert to defaults', () => {
  assert.equal(normaliseSettings({ difficulty: 'Elite' }).difficulty, 'Elite');
  assert.equal(normaliseSettings({ light: 'Night' }).light, 'Night');
  assert.deepEqual(normaliseSettings({ light: 'invalid', difficulty: 2 }), defaultSettings());
});

test('angled strikes deform the struck wing and side, recovery clears all four corners', () => {
  const a = new Car(track),
    b = new Car(track);
  a.place(90, 0, 65);
  b.place(95.3, 0.9, 25);
  assert.ok(collide(a, b) > 30);
  assert.ok(a.frontDamage > 0 && a.rearDamage === 0);
  assert.ok(b.rearDamage > 0 && b.frontDamage === 0);
  assert.ok(a.wings[0] > a.wings[1] && b.wings[3] > b.wings[2]);
  const parallelYaw = Math.abs(a.yawRate);
  assert.ok(parallelYaw > 0 && Math.abs(b.yawRate) > 0);
  a.place(90, 0, 65);
  b.place(95.3, 0.9, 25);
  a.pose.heading += 0.1;
  assert.ok(collide(a, b) > 30);
  assert.ok(
    Math.abs(a.yawRate) > parallelYaw && a.yawRate * b.yawRate < 0,
    'an angled corner strike rotates both cars',
  );
  a.place(92, 0);
  assert.ok(a.wings.every((v) => v === 0));
  b.pose.h = a.pose.h + 8;
  assert.equal(collide(a, b), 0, 'cars on different levels cannot collide');
});

test('a trailing car can win inside a recovery penalty and cannot interfere once classified', () => {
  const s = new Session(track);
  s.startRace();
  s.phase = 'drive';
  s.time = 210;
  s.laps = [70, 70, 73].map((time) => ({ time, sectors: [] }));
  const r = s.racers[0];
  r.car.place(L - 10, 0, 50);
  r.prevS = r.car.centre.s;
  r.dist = 3 * L - 10 + r.lineOffset;
  r.laps = [70, 70];
  r.lastLap = 140;
  const idle = { throttle: 0, brake: 0, steer: 0 };
  s.step(idle);
  assert.equal(s.phase, 'drive');
  for (let i = 0; i < 60; i++) s.step(idle);
  assert.ok(r.finished);
  const at = r.dist;
  for (let i = 0; i < 360; i++) s.step(idle);
  assert.equal(r.dist, at);
  assert.equal(s.phase, 'done');
  assert.equal(s.position, 2);
  assert.ok(r.finishTime < 213);
});

test('player and rivals share car specifications and pay the same cost to recover', () => {
  const s = new Session(track);
  s.startRace();
  assert.ok(s.rivals.every((car) => car.spec === s.player.spec));
  const r = s.racers[0];
  s.phase = 'drive';
  s.time = 10;
  r.car.place(350, 0);
  r.prevS = r.car.centre.s;
  r.stalled = 2.5;
  r.car.impact(20);
  s.step({ throttle: 0, brake: 0, steer: 0 });
  assert.equal(r.penalty, RECOVER_PENALTY);
  assert.equal(r.car.damage, 0);
  assert.ok(r.car.speed <= 8.01);
});

test('Pro can be won from sixth with the regular car on every circuit, and is not won at conservative pace', () => {
  for (const venue of VENUES) {
    const s = new Session(new Circuit(2, venue.id));
    const run = (pace: number) => {
      s.startRace();
      assert.equal(s.position, 6);
      s.pilot.pace = pace;
      for (let i = 0; i < 280 / STEP && s.phase !== 'done'; i++) s.step(s.pilot.drive(s.player, STEP));
      assert.equal(s.phase, 'done', `${venue.id} finished`);
      assert.ok(
        s.racers.every((r) => r.laps.length >= 2 && Number.isFinite(r.dist)),
        `${venue.id} no stranded rivals`,
      );
      return { place: s.position, time: s.time };
    };
    // places at the front are decided by a car's length, so one exact pace is a coin toss: a driver this quick has to win at least one of these
    const slow = run(0.88);
    let quick = run(1.035);
    for (const pace of [1.046, 1.04]) if (quick.place > 1) quick = run(pace);
    assert.ok(
      slow.place > quick.place && slow.time > quick.time,
      `${venue.id} slow ${JSON.stringify(slow)} quick ${JSON.stringify(quick)}`,
    );
    assert.equal(quick.place, 1, `${venue.id} quick ${JSON.stringify(quick)}`);
  }
});

test('ERS: boost adds MGU-K power, drains the battery to empty and recovers it under braking', () => {
  const pad = Circuit.pad();
  const run = (boost: boolean, secs: number, start: number) => {
    const c = new Car(pad);
    c.place(3000, 0, start / 3.6);
    for (let i = 0; i < secs * 120; i++) c.step({ steer: 0, throttle: 1, brake: 0, boost }, AIDS_ON);
    return c;
  };
  const plain = run(false, 2, 200),
    boosted = run(true, 2, 200);
  assert.ok(boosted.kmh > plain.kmh + 5, `boost ${boosted.kmh} vs plain ${plain.kmh}`);
  assert.ok(
    boosted.ers < 0.45 && boosted.boost > 0.9 && boosted.deploying,
    `ers ${boosted.ers} boost ${boosted.boost}`,
  );
  assert.equal(plain.ers, 1, 'no deployment without the boost control');
  const empty = run(true, 5, 200);
  assert.ok(
    empty.ers < 1e-9 && !empty.deploying && empty.boost < 0.01,
    `empty ers ${empty.ers} boost ${empty.boost}`,
  );
  empty.place(3000, 0, 0);
  assert.equal(empty.ers, 1);
  assert.equal(empty.boost, 0);
  assert.equal(empty.deploying, false);

  const regen = (brake: number, boost: boolean) => {
    const c = new Car(pad);
    c.place(3000, 0, 40);
    c.ers = 0;
    for (let i = 0; i < 120; i++) c.step({ steer: 0, throttle: 0, brake, boost }, AIDS_ON);
    return c;
  };
  const braking = regen(1, false),
    coasting = regen(0, false),
    idleBoost = regen(0, true);
  assert.ok(braking.ers > 0.35, `braking regen ${braking.ers}`);
  assert.ok(
    coasting.ers > 0.05 && coasting.ers < braking.ers - 0.2,
    `coast ${coasting.ers} brake ${braking.ers}`,
  );
  assert.ok(
    idleBoost.ers > 0.05 && !idleBoost.deploying && idleBoost.boost === 0,
    'boost alone without throttle does not deploy',
  );

  const dead = new Car(pad);
  dead.place(3000, 0, 40);
  dead.ers = 0.5;
  dead.engine = 1;
  dead.updateParts();
  for (let i = 0; i < 120; i++) dead.step({ steer: 0, throttle: 1, brake: 0, boost: true }, AIDS_ON);
  assert.equal(dead.ers, 0.5);
  assert.equal(dead.boost, 0);
  assert.equal(dead.deploying, false, 'an engine failure disables ERS');
});

test('ERS: the automatic driver and rivals deploy on straights, avoid traffic and stay in range', () => {
  const pad = Circuit.pad(),
    line = racingLine(pad, defaultPace),
    car = new Car(pad),
    driver = new Driver(pad, line),
    ahead = new Car(pad);
  car.place(1000, 0, 60);
  ahead.place(1012, 0, 60);
  driver.traffic = () => [car, ahead];
  for (let i = 0; i < 5; i++) {
    const out = driver.drive(car, STEP);
    assert.equal(out.boost, false, 'no boost into a car directly ahead');
    car.step(out, AIDS_ON);
  }
  ahead.place(1100, 0, 60);
  const clear = driver.drive(car, STEP);
  assert.equal(clear.boost, true, 'boost once the lane is clear');
  car.step(clear, AIDS_ON);
  assert.ok(car.ers < 1 && car.deploying);
  const s = new Session(track);
  s.startRace();
  const used = new Set<number>();
  let pilotUsed = 0;
  for (let i = 0; i < 35 / STEP && s.phase !== 'done'; i++) {
    const inp = s.pilot.drive(s.player, STEP);
    if (inp.boost) pilotUsed++;
    s.step(inp);
    s.racers.forEach((r, k) => {
      if (r.car.ers < 0.999) used.add(k);
      assert.ok(r.car.ers >= 0 && r.car.ers <= 1);
    });
  }
  assert.equal(s.phase, 'drive');
  assert.ok(pilotUsed > 0, 'pilot requests ERS');
  assert.equal(used.size, 7, 'every rival deploys ERS within the opening laps');
});

test('damage: hard hits rip off bodywork, trigger mechanical faults once and recovery restores the car', () => {
  const car = new Car(track);
  car.place(120, 0, 40);
  car.impact(18);
  assert.equal(car.damage, 1);
  assert.ok(car.parts.nose && car.parts.wingL && car.parts.wingR && car.parts.barge);
  assert.ok(car.parts.mirrorL && car.parts.mirrorR);
  assert.ok(
    car.lost[0] === 1 &&
      car.lost[1] === 1 &&
      car.lost[3] === 1 &&
      car.lost[5] === 1 &&
      car.lost[6] === 1 &&
      car.lost[7] === 1,
  );
  assert.ok(car.cooling > 0.45 && car.engine > 0 && car.gearbox > 0);
  const faults = car.faults.join(' | ');
  for (const label of ['FRONT WING GONE', 'NOSE GONE', 'COOLANT LEAK'])
    assert.ok(faults.includes(label), `${label} in ${faults}`);
  const kinds = car.events.map((e) => e.kind);
  for (const k of ['wingL', 'wingR', 'nose', 'mirrorL', 'mirrorR', 'barge', 'cooling'])
    assert.ok(kinds.includes(k as never), `${k} event`);
  const count = kinds.length;
  car.updateParts();
  assert.equal(car.events.length, count, 'already-reported failures are not announced twice');
  car.place(120, 0);
  assert.equal(car.damage, 0);
  assert.equal(car.engine + car.gearbox + car.cooling + car.pull, 0);
  assert.ok(Object.values(car.parts).every((v) => !v));
  assert.ok(car.lost.every((v) => v === 0));
  assert.equal(car.events.length, 0);
  assert.equal(car.faults.length, 0);
});

test('damage: a coolant leak cooks the engine under load and a failed engine delivers no drive', () => {
  const car = new Car(track),
    clean = new Car(track);
  car.place(120, 0, 30);
  clean.place(120, 0, 30);
  car.impact(16, car.spec.nose, 0.4);
  car.impact(16, car.spec.nose, 0.4);
  assert.ok(car.cooling > 0.45 && !car.engineFailed);
  const cold = car.engine;
  for (let i = 0; i < 120; i++) car.step({ throttle: 0, brake: 0, steer: 0 }, AIDS_ON);
  assert.equal(car.engine, cold, 'idling does not heat a leaking engine');
  for (let i = 0; i < 120 * 12 && !car.engineFailed; i++)
    car.step({ throttle: 1, brake: 0, steer: 0 }, AIDS_ON);
  assert.equal(car.engineFailed, true);
  assert.ok(car.events.some((e) => e.text.includes('Engine failure')));
  assert.ok(car.faults.includes('ENGINE FAILED'));
  car.place(120, 0, 0);
  clean.place(120, 0, 0);
  car.engine = 1;
  car.updateParts();
  for (let i = 0; i < 120; i++) {
    car.step({ throttle: 1, brake: 0, steer: 0 }, AIDS_ON);
    clean.step({ throttle: 1, brake: 0, steer: 0 }, AIDS_ON);
  }
  assert.ok(clean.speed > 7 && car.speed < 0.5, `clean ${clean.speed} failed ${car.speed}`);
  assert.ok(car.faults.includes('ENGINE FAILED') && car.parts.cover);
});

test('damage: broken gearboxes shift slowly, missing wings cost speed and asymmetric damage pulls the wheel', () => {
  const track2 = new Car(track),
    bent = new Car(track);
  track2.place(120, 0, 20);
  bent.place(120, 0, 20);
  bent.gearbox = 0.8;
  const input = { throttle: 0, brake: 0, steer: 0, gearUp: true };
  track2.step(input, AIDS_OFF);
  bent.step(input, AIDS_OFF);
  assert.ok(Math.abs(track2['shift'] - track2.spec.shiftTime) < 1e-9);
  assert.ok(Math.abs(bent['shift'] - bent.spec.shiftTime * (1 + 1.8 * 0.8)) < 1e-9);

  const clean = new Car(track),
    wreck = new Car(track);
  clean.place(120, 0, 55);
  wreck.place(120, 0, 55);
  wreck.wings[2] = 1;
  wreck.updateParts();
  assert.ok(wreck.parts.rearWing && wreck.lost[2] === 1);
  for (let i = 0; i < 120 * 2; i++) {
    clean.step({ throttle: 1, brake: 0, steer: 0 }, AIDS_ON);
    wreck.step({ throttle: 1, brake: 0, steer: 0 }, AIDS_ON);
  }
  assert.ok(clean.speed > wreck.speed + 0.5, `clean ${clean.speed} vs wrecked ${wreck.speed}`);

  const pull = new Car(track);
  pull.place(120, 0, 30);
  pull.wings[0] = 1;
  pull.wings[1] = 0.1;
  pull.updateParts();
  assert.ok(pull.parts.wingL && !pull.parts.wingR, 'only the struck side loses its wing');
  assert.ok(pull.pull > 0.005, `pull ${pull.pull}`);
  pull.step({ throttle: 0.2, brake: 0, steer: 0 }, AIDS_ON);
  assert.ok(pull.pose.steer > 0.001, `steering bias ${pull.pose.steer}`);
});

test('damage: stranded rivals with failed engines are recovered with the same penalty', () => {
  const s = new Session(track);
  s.startRace();
  s.phase = 'drive';
  s.time = 10;
  const r = s.racers[0];
  r.car.place(350, 0, 0);
  r.prevS = r.car.centre.s;
  r.car.engine = 1;
  r.car.updateParts();
  assert.equal(r.car.engineFailed, true);
  for (let i = 0; i < 120 * 3; i++) s.step({ throttle: 0, brake: 0, steer: 0 });
  assert.equal(r.penalty, RECOVER_PENALTY);
  assert.equal(r.car.engineFailed, false);
  assert.equal(r.car.faults.length, 0);
});
