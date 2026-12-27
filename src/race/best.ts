import type { Lap } from './session.ts';

/** All-time best lap and the ghost trace that goes with it, kept in local storage between visits. */
export type SavedBest = { lap: Lap; trace: Float32Array };
const cellsFor = (length: number) => Math.ceil(length / 5) + 2;

/** SHA-style tiny checksum is overkill here; a length and range check already turns corruption into "no record". */
export function parseBest(raw: string | null | undefined, length: number): SavedBest | null {
  if (!raw) return null; let data: unknown; try { data = JSON.parse(raw); } catch { return null; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const r = data as Record<string, unknown>, time = r.time, sectors = r.sectors, trace = r.trace, cells = cellsFor(length);
  if (typeof time !== 'number' || !Number.isFinite(time) || time < 20 || time > 3600) return null;
  if (!Array.isArray(sectors) || sectors.length !== 3 || sectors.some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < 0)) return null;
  const sum = (sectors as number[]).reduce((a, b) => a + b, 0); if (Math.abs(sum - time) > 0.01) return null;
  if (!Array.isArray(trace) || trace.length !== cells || trace.some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < -1 || v > 3600)) return null;
  return { lap: { time, sectors: [...(sectors as number[])] }, trace: Float32Array.from(trace as number[], (v) => Math.max(0, v)) };
}
/** Trace times are rounded to the millisecond so the JSON stays small and exact enough for the delta display. */
export function serialiseBest(lap: Lap, trace: Float32Array): string {
  const cells = trace.length; return JSON.stringify({ time: +lap.time.toFixed(4), sectors: lap.sectors.map((v) => +v.toFixed(4)), trace: Array.from({ length: cells }, (_, i) => +(trace[i] ?? 0).toFixed(3)) });
}
