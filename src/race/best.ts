import type { Lap } from './session.ts';
import { DEFAULT_VENUE_ID, isVenueId } from '../track/venues.ts';

/** All-time best lap and the ghost trace that goes with it, kept in local storage between visits. */
export type SavedBest = {
  lap: Lap;
  trace: Float32Array;
  /** Metres left of the middle at each cell, so the ghost can be drawn. Older saves have none. */ lane?: Float32Array | null;
};
type BestStore = { getItem(key: string): string | null; setItem?(key: string, value: string): void };
const cellsFor = (length: number) => Math.ceil(length / 5) + 2;

/** Every circuit keeps its own record; Port Maren's older unsuffixed keys are still read and migrated. */
export const BEST_PREFIX = 'aftergrid.best.';
export const LEGACY_BEST_KEYS = ['aftergrid.best', 'saltline.best'] as const;
export const bestKey = (venueId: string) => `${BEST_PREFIX}${venueId}`;

/** SHA-style tiny checksum is overkill here; a length and range check already turns corruption into "no record". */
export function parseBest(raw: string | null | undefined, length: number): SavedBest | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const r = data as Record<string, unknown>,
    time = r.time,
    sectors = r.sectors,
    trace = r.trace,
    cells = cellsFor(length);
  if (typeof time !== 'number' || !Number.isFinite(time) || time < 20 || time > 3600) return null;
  if (
    !Array.isArray(sectors) ||
    sectors.length !== 3 ||
    sectors.some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < 0)
  )
    return null;
  const sum = (sectors as number[]).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - time) > 0.01) return null;
  if (
    !Array.isArray(trace) ||
    trace.length !== cells ||
    trace.some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < -1 || v > 3600)
  )
    return null;
  const lane =
    Array.isArray(r.lane) &&
    r.lane.length === cells &&
    r.lane.every((v) => typeof v === 'number' && Math.abs(v) < 20)
      ? Float32Array.from(r.lane as number[])
      : null;
  return {
    lap: { time, sectors: [...(sectors as number[])] },
    trace: Float32Array.from(trace as number[], (v) => Math.max(0, v)),
    lane,
  };
}
/** Trace times are rounded to the millisecond so the JSON stays small and exact enough for the delta display. */
export function serialiseBest(lap: Lap, trace: Float32Array, lane?: Float32Array | null): string {
  const cells = trace.length;
  return JSON.stringify({
    ...(lane ? { lane: Array.from(lane, (v) => +v.toFixed(2)) } : {}),
    time: +lap.time.toFixed(4),
    sectors: lap.sectors.map((v) => +v.toFixed(4)),
    trace: Array.from({ length: cells }, (_, i) => +(trace[i] ?? 0).toFixed(3)),
  });
}
/** Read one circuit's record, migrating the old single-record keys to Port Maren on first load. */
export function loadBest(
  store: BestStore | null | undefined,
  venueId: string,
  length: number,
): SavedBest | null {
  if (!store || !isVenueId(venueId)) return null;
  let raw: string | null = null,
    legacy: string | null = null;
  try {
    raw = store.getItem(bestKey(venueId));
    if (!raw && venueId === DEFAULT_VENUE_ID)
      for (const key of LEGACY_BEST_KEYS) {
        const old = store.getItem(key);
        if (old) {
          raw = old;
          legacy = key;
          break;
        }
      }
  } catch {
    return null;
  }
  const best = parseBest(raw, length);
  if (best && legacy)
    try {
      store.setItem?.(bestKey(venueId), serialiseBest(best.lap, best.trace, best.lane));
    } catch {
      /* keep the record readable for this visit */
    }
  return best;
}
/** Save an improved lap under its own circuit key. */
export function saveBest(
  store: Pick<BestStore, 'setItem'> | null | undefined,
  venueId: string,
  lap: Lap,
  trace: Float32Array,
  lane?: Float32Array | null,
) {
  if (!isVenueId(venueId)) return;
  try {
    store?.setItem?.(bestKey(venueId), serialiseBest(lap, trace, lane));
  } catch {
    /* private window: the record lasts for this visit */
  }
}
