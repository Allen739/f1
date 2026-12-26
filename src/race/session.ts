import { clamp, smooth } from '../core/maths.ts';
import { AIDS_ON, Car, STEP, type Aids, type Controls } from '../physics/car.ts';
import { defaultPace, Driver } from '../rivals/driver.ts';
import { laneHelp } from '../physics/help.ts';
import type { Circuit } from '../track/circuit.ts';
import { racingLine } from '../track/line.ts';
import { wakeOf } from './wake.ts';

export type Lap = { time: number; sectors: number[] };
export type News = { kind: 'go' | 'lap' | 'sector'; text: string; good?: boolean };
const SECTORS = 3;

/** Free practice: the player's car, one sparring car to tow behind, and the clock. No drawing and no browser in here. */
export class Session {
  readonly circuit: Circuit; readonly player: Car; readonly spar: Car; private readonly robot: Driver; readonly pilot: Driver;
  phase: 'grid' | 'drive' = 'grid'; lights = 0; wait = 0; time = 0; lapTime = 0; lap = 0; laps: Lap[] = []; best: Lap | null = null; sectors: number[] = [];
  /** Gap to the best lap at this point of the track, in seconds, and to the sparring car, in metres. */
  delta: number | null = null; gap = 0; aids: Aids = { ...AIDS_ON }; sparOn = true; top = 0; news: News[] = []; revs = 4000;
  private prev = 0; private travelled = 0; private trace: Float32Array; private bestTrace: Float32Array | null = null; private lastCell = 0; private idle: Controls = { steer: 0, throttle: 0, brake: 1 };

  constructor(circuit: Circuit) {
    this.circuit = circuit; const line = racingLine(circuit, defaultPace); this.player = new Car(circuit); this.spar = new Car(circuit); this.robot = new Driver(circuit, line); this.pilot = new Driver(circuit, line); this.pilot.pace = 0.95;
    this.trace = new Float32Array(Math.ceil(circuit.length / 5) + 2); this.grid();
  }
  /** Back to the start line, waiting for the lights. */
  grid() { this.player.place(-10, -3); this.spar.place(4, 3); this.phase = 'grid'; this.lights = 0; this.wait = 0; this.lapTime = this.time = this.travelled = this.lap = 0; this.sectors = []; this.delta = null; this.top = 0; this.prev = this.player.centre.s; this.lastCell = 0; this.news = []; }
  /** Put the car back in the middle of the road where it is. The clock keeps running. */
  recover() { if (this.phase !== 'drive') return; const s = this.player.centre.s; this.player.place(s, 0, 8); }

  step(input: Controls) {
    const p = this.player;
    if (this.phase === 'grid') {
      this.wait += STEP; this.lights = Math.min(5, Math.floor(this.wait / 0.55)); this.revs += (4000 + clamp(input.throttle) * 7000 - this.revs) * 0.06; p.step(this.idle, this.aids); this.spar.step(this.idle, AIDS_ON);
      if (this.wait > 5 * 0.55 + 0.9) { this.phase = 'drive'; this.lights = 0; this.news.push({ kind: 'go', text: 'GO!' }); } return;
    }
    this.time += STEP; this.lapTime += STEP; this.gap = this.toSpar();
    p.wake = this.sparOn ? wakeOf(p, this.spar) : 0; p.step(this.aids.steering ? { ...input, steer: laneHelp(p, input.steer) } : input, this.aids); this.revs = p.rpm; this.top = Math.max(this.top, p.kmh);
    if (this.sparOn) { // stays in sight: waits when far ahead, pushes when behind
      const g = this.gap; this.robot.pace = g > 0 ? 0.945 - 0.2 * smooth(70, 220, g) : 0.96; this.spar.step(this.robot.drive(this.spar, STEP), AIDS_ON);
    }
    this.clock();
  }
  /** Metres to the sparring car, positive when it is ahead. */
  private toSpar() { const L = this.circuit.length; let g = this.spar.centre.s - this.player.centre.s; g -= Math.round(g / L) * L; return g; }

  private clock() {
    const L = this.circuit.length, s = this.player.centre.s; let ds = s - this.prev; ds -= Math.round(ds / L) * L; this.prev = s; const before = this.travelled; this.travelled += ds; if (this.travelled < 0) return;
    // the grid is 10 m short of the line, so the first lap starts there
    const at = this.travelled - 10 - this.lap * L; const cell = Math.floor(Math.max(0, at) / 5); while (this.lastCell <= cell && this.lastCell < this.trace.length) this.trace[this.lastCell++] = this.lapTime;
    if (this.bestTrace && at > 5) this.delta = this.lapTime - this.bestTrace[Math.min(cell, this.bestTrace.length - 1)];
    const mark = this.sectors.length + 1;
    if (mark < SECTORS && at > (L * mark) / SECTORS) this.sector();
    if (at >= L) {
      const over = clamp((at - L) / Math.max(this.travelled - before, 1e-6)) * STEP, time = this.lapTime - over; this.lapTime = time; this.sector(); const lap: Lap = { time, sectors: this.sectors }; this.laps.push(lap); const good = !this.best || time < this.best.time;
      if (good) { this.best = lap; while (this.lastCell < this.trace.length) this.trace[this.lastCell++] = time; this.bestTrace = this.trace.slice(); }
      this.news.push({ kind: 'lap', text: formatTime(time), good }); this.lap++; this.lapTime = over; this.sectors = []; this.lastCell = 0; this.delta = null;
    }
  }
  private sector() { const done = this.sectors.reduce((a, b) => a + b, 0), t = this.lapTime - done, i = this.sectors.length, old = this.best?.sectors[i]; this.sectors.push(t); if (old !== undefined && i < SECTORS - 1) this.news.push({ kind: 'sector', text: `S${i + 1} ${t - old <= 0 ? '−' : '+'}${Math.abs(t - old).toFixed(3)}`, good: t <= old }); }
}
export const formatTime = (t: number) => { const ms = Math.round(t * 1000), m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`; };
