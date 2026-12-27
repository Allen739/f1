import { clamp, ease, smooth } from '../core/maths.ts';
import { AIDS_ON, Car, STEP, type Aids, type Controls } from '../physics/car.ts';
import { defaultPace, Driver } from '../rivals/driver.ts';
import { RIVAL_STYLE, TEAMS } from '../rivals/teams.ts';
import { laneHelp } from '../physics/help.ts';
import type { Circuit } from '../track/circuit.ts';
import { racingLine, type RacingLine } from '../track/line.ts';
import { collideField } from './contact.ts';
import { wakeOf } from './wake.ts';
import type { SavedBest } from './best.ts';

export type Lap = { time: number; sectors: number[] };
export type News = { kind: 'go' | 'lap' | 'sector' | 'info'; text: string; good?: boolean };
export type Racer = {
  car: Car; driver: Driver; team: number; name: string; colour: string;
  basePace: number; baseOffset: number; nerve: number; lineOffset: number;
  prevS: number; dist: number; lastLap: number; laps: number[]; best: number | null; finished: boolean; finishTime: number;
};
export type Result = { place: number; name: string; team: number; colour: string; isPlayer: boolean; time: number | null; best: number | null; laps: number };
const SECTORS = 3;
/** Added to the lap clock when the player asks to be put back on the road. */
export const RECOVER_PENALTY = 3;

/**
 * A race meeting: the player's car, seven rivals when racing (or one sparring car in free practice), the clock and
 * the rulebook. No drawing and no browser in here, so whole races run headless in tests.
 */
export class Session {
  readonly circuit: Circuit; readonly player: Car; readonly spar: Car; private readonly robot: Driver; readonly pilot: Driver; private readonly line: RacingLine;
  phase: 'grid' | 'drive' | 'done' = 'grid'; lights = 0; wait = 0; time = 0; lapTime = 0; lap = 0; laps: Lap[] = []; best: Lap | null = null; sectors: number[] = [];
  /** Gap to the best lap at this point of the track, in seconds, and to the sparring car, in metres. */
  delta: number | null = null; gap = 0; aids: Aids = { ...AIDS_ON }; sparOn = true; top = 0; news: News[] = []; revs = 4000;
  /** Best lap before this visit, if one was saved. Shown as BEST and used for the very first ghost delta. */
  allTime: Lap | null = null; allTimeTrace: Float32Array | null = null; onRecord?: (lap: Lap, trace: Float32Array) => void;
  /** Three-lap race with seven rivals. Free practice leaves it off and uses the single sparring car. */
  raceOn = false; readonly raceLaps = 3; position = 1; /** Metres to the car directly ahead in a race; null when leading or not racing. */ interval: number | null = null;
  field: Car[] = []; rivals: Car[] = []; rivalColours: string[] = []; readonly racers: Racer[] = [];
  private prev = 0; private travelled = 0; private lineOffset = 10; private trace: Float32Array; private bestTrace: Float32Array | null = null; private lastCell = 0; private idle: Controls = { steer: 0, throttle: 0, brake: 1 };

  constructor(circuit: Circuit, record: SavedBest | null = null) {
    this.circuit = circuit; const line = racingLine(circuit, defaultPace); this.line = line;
    this.player = new Car(circuit); this.spar = new Car(circuit); this.robot = new Driver(circuit, line); this.pilot = new Driver(circuit, line); this.pilot.pace = 0.95;
    this.trace = new Float32Array(Math.ceil(circuit.length / 5) + 2);
    if (record) { this.allTime = record.lap; this.allTimeTrace = record.trace; }
    this.grid();
  }
  /** Prepare the grid and start a three-lap race against all seven rivals. */
  startRace() {
    if (!this.racers.length) {
      for (let i = 0; i < RIVAL_STYLE.length; i++) {
        const st = RIVAL_STYLE[i], team = TEAMS[i + 1], car = new Car(this.circuit), driver = new Driver(this.circuit, this.line);
        driver.offset = st.offset; this.rivals.push(car); this.rivalColours.push(team.colour);
        this.racers.push({ car, driver, team: i + 1, name: st.name, colour: team.colour, basePace: st.pace, baseOffset: st.offset, nerve: st.nerve, lineOffset: 0, prevS: 0, dist: 0, lastLap: 0, laps: [], best: null, finished: false, finishTime: 0 });
      }
      this.field = [this.player, ...this.rivals];
    }
    this.raceOn = true; this.sparOn = false; this.grid();
  }
  /** Leave the race behind and go back to free practice with the sparring car, waiting on the grid. */
  practice(spar = true) { this.raceOn = false; this.sparOn = spar; this.grid(); }
  /** Back to the grid, waiting for the lights. Clears every record from the previous run; all-time bests stay. */
  grid() {
    this.phase = 'grid'; this.lights = 0; this.wait = 0;
    this.lapTime = this.time = this.travelled = this.lap = 0; this.laps = []; this.sectors = []; this.delta = null; this.top = 0; this.revs = 4000; this.gap = 0; this.interval = null;
    if (this.raceOn && this.racers.length) {
      const slots = [0, 1, 2, 3, 4, 6, 7], put = (car: Car, slot: number) => car.place(-12 - slot * 9, slot % 2 === 0 ? 3 : -3);
      put(this.player, 5); this.spar.place(4, 3);
      this.racers.forEach((r, i) => {
        put(r.car, slots[i]); r.lineOffset = this.behind(r.car.centre.s); r.prevS = r.car.centre.s; r.dist = 0; r.lastLap = 0; r.laps = []; r.best = null; r.finished = false; r.finishTime = 0;
        r.driver.offset = r.baseOffset; r.driver.pace = r.basePace;
      });
      this.position = 6;
    } else {
      this.player.place(-10, -3); this.spar.place(4, 3); this.position = 1;
      this.racers.forEach((r) => { r.driver.offset = r.baseOffset; r.driver.pace = r.basePace; });
    }
    this.lineOffset = this.behind(this.player.centre.s);
    this.best = this.allTime; this.bestTrace = this.allTimeTrace; this.trace.fill(0); this.lastCell = 0; this.prev = this.player.centre.s; this.news = [];
    this.robot.offset = 0; this.pilot.offset = 0;
  }
  /** Metres from the car back to the start line; only cars on the grid (just behind it) start with any offset. */
  private behind(s: number) { const L = this.circuit.length, d = ((L - (s % L)) % L); return d < 140 ? d : 0; }
  /** Put the car back in the middle of the road where it is, with a time penalty on the lap. */
  recover() {
    if (this.phase !== 'drive') return; const s = this.player.centre.s; this.player.place(s, 0, 8);
    this.lapTime += RECOVER_PENALTY; this.news.push({ kind: 'info', text: `Recovered  +${RECOVER_PENALTY} s` });
  }

  step(input: Controls) {
    const p = this.player;
    if (this.phase === 'grid') {
      this.wait += STEP; this.lights = Math.min(5, Math.floor(this.wait / 0.55)); this.revs += (4000 + clamp(input.throttle) * 7000 - this.revs) * 0.06;
      p.step(this.idle, this.aids); this.spar.step(this.idle, AIDS_ON);
      if (this.raceOn) for (const r of this.racers) r.car.step(this.idle, AIDS_ON);
      if (this.wait > 5 * 0.55 + 0.9) {
        this.phase = 'drive'; this.lights = 0; this.news.push({ kind: 'go', text: 'GO!' });
        for (const r of this.racers) { r.prevS = r.car.centre.s; r.dist = 0; r.lastLap = 0; r.laps = []; r.best = null; r.finished = false; r.finishTime = 0; }
        this.news.push({ kind: 'info', text: '3 laps · 8 cars' });
      }
      return;
    }
    if (this.phase !== 'drive') return;
    this.time += STEP; this.lapTime += STEP;
    if (this.raceOn) this.stepRace(input); else this.stepPractice(input);
    this.clock();
    if (this.raceOn && this.phase === 'drive' && this.laps.length >= this.raceLaps) {
      this.phase = 'done';
      const place = this.results().find((r) => r.isPlayer)?.place ?? this.position;
      this.news.push({ kind: 'info', text: `Finished  P${place}` });
    }
  }

  private stepPractice(input: Controls) {
    const p = this.player; this.gap = this.toSpar();
    p.wake = this.sparOn ? wakeOf(p, this.spar) : 0; p.step(this.aids.steering ? { ...input, steer: laneHelp(p, input.steer) } : input, this.aids); this.revs = p.rpm; this.top = Math.max(this.top, p.kmh);
    if (this.sparOn) { // stays in sight: waits when far ahead, pushes when behind
      const g = this.gap; this.robot.pace = g > 0 ? 0.945 - 0.2 * smooth(70, 220, g) : 0.96; this.spar.wake = wakeOf(this.spar, p) * 0.5; this.spar.step(this.robot.drive(this.spar, STEP), AIDS_ON);
    }
  }

  private stepRace(input: Controls) {
    const p = this.player, L = this.circuit.length;
    // Two-way slipstream: every car looks for the nearest car ahead of it.
    for (const car of this.field) {
      let w = 0; for (const other of this.field) if (other !== car) w = Math.max(w, wakeOf(car, other)); car.wake = w;
    }
    p.step(this.aids.steering ? { ...input, steer: laneHelp(p, input.steer) } : input, this.aids);
    for (const r of this.racers) { this.thinkRacer(r); r.car.step(r.driver.drive(r.car, STEP), AIDS_ON); }
    collideField(this.field);
    for (const r of this.racers) {
      const s = r.car.centre.s; let ds = s - r.prevS; ds -= Math.round(ds / L) * L; r.prevS = s; r.dist += ds;
      const prog = r.dist - r.lineOffset;
      while (prog >= (r.laps.length + 1) * L && r.laps.length < this.raceLaps) {
        const over = prog - (r.laps.length + 1) * L, cross = this.time - over / Math.max(r.car.speed, 6), lt = Math.max(0, cross - r.lastLap);
        r.laps.push(lt); r.lastLap = cross; if (r.best === null || lt < r.best) r.best = lt;
        if (r.laps.length >= this.raceLaps) { r.finished = true; r.finishTime = cross; }
      }
    }
    this.revs = p.rpm; this.top = Math.max(this.top, p.kmh);
    const mine = this.travelled - this.lineOffset; let ahead = 0, near = Infinity;
    for (const r of this.racers) { const d = r.dist - r.lineOffset - mine; if (d > 0) { ahead++; near = Math.min(near, d); } }
    this.position = 1 + ahead; this.interval = ahead ? near : null;
  }

  /** Pick a line: pass the nearest car ahead, cover the one behind if brave enough. */
  private thinkRacer(r: Racer) {
    const car = r.car, drv = r.driver, L = this.circuit.length, myS = car.centre.s, myLat = car.centre.lat;
    let target = r.baseOffset, block = 0, nearGap = 1e9, nearLat = 0;
    for (const other of this.field) {
      if (other === car) continue;
      const g = (((other.centre.s - myS) % L) + L) % L, lat = other.centre.lat - myLat;
      if (g > 0.5 && g < 26 && g < nearGap) { nearGap = g; nearLat = lat; }
    }
    if (nearGap < 26) {
      const otherLat = myLat + nearLat, roomL = 6.0 - otherLat, roomR = otherLat + 6.0;
      if (Math.abs(nearLat) < 2.7) target = roomL >= roomR ? otherLat + 2.7 : otherLat - 2.7;
      else target = otherLat + Math.sign(nearLat) * 1.3;
      if (nearGap < 9 && Math.abs(nearLat) < 1.6) block = 1;
    }
    // A brave driver covers the inside when someone is right behind.
    if (r.nerve > 0.6) for (const other of this.field) {
      if (other === car) continue;
      const g = (((myS - other.centre.s) % L) + L) % L, lat = other.centre.lat - myLat;
      if (g > 0.5 && g < 9 && Math.abs(lat) < 1.4) { target = clamp(target + Math.sign(lat || r.baseOffset) * 0.9, -5.8, 5.8); break; }
    }
    drv.offset = ease(drv.offset, clamp(target, -5.9, 5.9), 2.8, STEP);
    const rhythm = 1 + 0.012 * Math.sin(this.time * 0.23 + r.team * 1.7);
    drv.pace = clamp(r.basePace * rhythm * (block ? 0.94 : 1) * (r.finished ? 0.72 : 1), 0.4, 1);
  }

  /** Metres to the sparring car, positive when it is ahead. */
  private toSpar() { const L = this.circuit.length; let g = this.spar.centre.s - this.player.centre.s; g -= Math.round(g / L) * L; return g; }

  private clock() {
    const L = this.circuit.length, s = this.player.centre.s; let ds = s - this.prev; ds -= Math.round(ds / L) * L; this.prev = s; const before = this.travelled; this.travelled += ds; if (this.travelled < 0) return;
    // the grid is short of the line, so the first lap starts there
    const at = this.travelled - this.lineOffset - this.lap * L; const cell = Math.floor(Math.max(0, at) / 5); while (this.lastCell <= cell && this.lastCell < this.trace.length && this.travelled >= this.lineOffset) this.trace[this.lastCell++] = this.lapTime;
    if (this.bestTrace && at > 5) this.delta = this.lapTime - this.bestTrace[Math.min(cell, this.bestTrace.length - 1)];
    const mark = this.sectors.length + 1;
    if (mark < SECTORS && at > (L * mark) / SECTORS) this.sector();
    if (at >= L) {
      const over = clamp((at - L) / Math.max(this.travelled - before, 1e-6)) * STEP, time = this.lapTime - over; this.lapTime = time; this.sector(); const lap: Lap = { time, sectors: this.sectors }; this.laps.push(lap); const good = !this.best || time < this.best.time;
      if (good) {
        this.best = lap; while (this.lastCell < this.trace.length) this.trace[this.lastCell++] = time; this.bestTrace = this.trace.slice();
        if (!this.allTime || time < this.allTime.time) { this.allTime = lap; this.allTimeTrace = this.bestTrace; this.onRecord?.(lap, this.bestTrace); }
      }
      this.news.push({ kind: 'lap', text: formatTime(time), good }); this.lap++; this.lapTime = over; this.sectors = []; this.lastCell = 0; this.delta = null;
    }
  }
  private sector() { const done = this.sectors.reduce((a, b) => a + b, 0), t = this.lapTime - done, i = this.sectors.length, old = this.best?.sectors[i]; this.sectors.push(t); if (old !== undefined && i < SECTORS - 1) this.news.push({ kind: 'sector', text: `S${i + 1} ${t - old <= 0 ? '−' : '+'}${Math.abs(t - old).toFixed(3)}`, good: t <= old }); }

  /** Longest distance a rival has covered, or the player's own in practice, as a share of the three-lap race. */
  get progress() {
    const total = this.raceLaps * this.circuit.length; let lead = this.travelled - this.lineOffset;
    if (this.raceOn) for (const r of this.racers) lead = Math.max(lead, r.dist - r.lineOffset);
    return clamp(lead / total, 0, 1);
  }
  /** Final classification, also used live on the results board. */
  results(): Result[] {
    const L = this.circuit.length, mine = this.travelled - this.lineOffset;
    const pTime = this.raceOn && this.laps.length >= this.raceLaps ? this.laps.slice(0, this.raceLaps).reduce((a, l) => a + l.time, 0) : null;
    const pBest = this.laps.length ? Math.min(...this.laps.map((l) => l.time)) : null;
    const rows = [
      { name: 'You', team: 0, colour: TEAMS[0].colour, isPlayer: true, time: pTime, best: pBest, laps: this.laps.length, prog: mine },
      ...this.racers.map((r) => ({ name: r.name, team: r.team, colour: r.colour, isPlayer: false, time: r.finished ? r.laps.slice(0, this.raceLaps).reduce((a, b) => a + b, 0) : null, best: r.best, laps: r.laps.length, prog: r.dist - r.lineOffset })),
    ];
    rows.sort((a, b) => {
      if (a.time !== null && b.time !== null) return a.time - b.time;
      if (a.time !== null) return -1; if (b.time !== null) return 1;
      return b.prog - a.prog;
    });
    return rows.map((r, i) => ({ place: i + 1, name: r.name, team: r.team, colour: r.colour, isPlayer: r.isPlayer, time: r.time, best: r.best, laps: Math.min(r.laps, this.raceLaps) }));
  }
}
export const formatTime = (t: number) => { const ms = Math.round(t * 1000), m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`; };
