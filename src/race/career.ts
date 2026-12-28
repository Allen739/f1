import type { Result } from './session.ts';
import { TEAMS } from '../rivals/teams.ts';

/** Points and prize money for each finishing place, from first down to eighth. */
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4] as const;
export const PRIZE = [1200, 900, 750, 600, 500, 400, 300, 200] as const;
/** A point and a little extra for the fastest lap of the race. */
export const FAST_LAP_POINTS = 1;
export const FAST_LAP_CREDITS = 150;
export const CAREER_KEY = 'aftergrid.career';
/** Working-title key kept so an existing championship is carried over. */
export const LEGACY_CAREER_KEY = 'saltline.career';

/** What the player has earned across visits. `points` is aligned with TEAMS (0 is you, 1..7 the rivals). */
export type Career = {
  races: number; wins: number; podiums: number; credits: number;
  /** Best finishing place so far; 0 before the first race. */
  bestPlace: number;
  points: number[];
};
export type Reward = {
  place: number; win: boolean; podium: boolean; fastestLap: boolean;
  basePoints: number; bonusPoints: number; points: number;
  prize: number; bonusCredits: number; credits: number;
};
export type Standing = { place: number; name: string; colour: string; points: number; isPlayer: boolean; team: number };

export const defaultCareer = (): Career => ({ races: 0, wins: 0, podiums: 0, credits: 0, bestPlace: 0, points: TEAMS.map(() => 0) });

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** Strict enough that a half-written or corrupted save starts a fresh championship instead of poisoning the totals. */
export function parseCareer(raw: string | null | undefined): Career {
  if (!raw) return defaultCareer(); let data: unknown; try { data = JSON.parse(raw); } catch { return defaultCareer(); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return defaultCareer();
  const r = data as Record<string, unknown>, n = TEAMS.length;
  if (!isInt(r.races, 0, 1e6) || !isInt(r.wins, 0, 1e6) || !isInt(r.podiums, 0, 1e6) || !isInt(r.credits, 0, 1e12) || !isInt(r.bestPlace, 0, n)) return defaultCareer();
  if (r.wins > r.races || r.podiums > r.races || (r.races > 0 && r.bestPlace === 0) || (r.races === 0 && (r.wins > 0 || r.podiums > 0 || r.credits > 0 || r.bestPlace !== 0))) return defaultCareer();
  if (!Array.isArray(r.points) || r.points.length !== n || r.points.some((v) => !isInt(v, 0, 1e9))) return defaultCareer();
  return { races: r.races, wins: r.wins, podiums: r.podiums, credits: r.credits, bestPlace: r.bestPlace, points: [...r.points] as number[] };
}

export function serialiseCareer(c: Career): string {
  return JSON.stringify({
    races: c.races, wins: c.wins, podiums: c.podiums, credits: c.credits, bestPlace: c.bestPlace,
    points: c.points.map((v) => Math.max(0, Math.round(v))),
  });
}

/** Add one race's classification to the championship. Pure: returns a new career and the player's earnings. */
export function awardRace(career: Career, results: Result[]): { career: Career; reward: Reward } {
  const n = TEAMS.length, player = results.find((r) => r.isPlayer), place = player?.place ?? n;
  const safePlace = Number.isInteger(place) && place >= 1 && place <= n ? place : n;
  const basePoints = POINTS[safePlace - 1] ?? 0, prize = PRIZE[safePlace - 1] ?? 0;
  // Fastest lap of the race: the player must have a time and nobody may have gone quicker.
  const bests = results.map((r) => r.best).filter((v): v is number => v !== null && Number.isFinite(v));
  const fastest = player?.best !== null && player?.best !== undefined && Number.isFinite(player.best) && bests.length > 0 && Math.abs(player.best - Math.min(...bests)) < 1e-6;
  const bonusPoints = fastest ? FAST_LAP_POINTS : 0, bonusCredits = fastest ? FAST_LAP_CREDITS : 0;
  const points = career.points.slice(0, n); while (points.length < n) points.push(0);
  for (const r of results) {
    if (!Number.isInteger(r.team) || r.team < 0 || r.team >= n) continue;
    const p = POINTS[r.place - 1]; if (p) points[r.team] += p;
    if (r.isPlayer && bonusPoints) points[r.team] += bonusPoints;
  }
  const next: Career = {
    races: career.races + 1,
    wins: career.wins + (safePlace === 1 ? 1 : 0),
    podiums: career.podiums + (safePlace <= 3 ? 1 : 0),
    credits: career.credits + prize + bonusCredits,
    bestPlace: career.bestPlace === 0 ? safePlace : Math.min(career.bestPlace, safePlace),
    points,
  };
  const reward: Reward = {
    place: safePlace, win: safePlace === 1, podium: safePlace <= 3, fastestLap: fastest,
    basePoints, bonusPoints, points: basePoints + bonusPoints,
    prize, bonusCredits, credits: prize + bonusCredits,
  };
  return { career: next, reward };
}

/** Championship table after the latest race. Ties keep team order (you first). */
export function standings(c: Career): Standing[] {
  return TEAMS.map((t, team) => ({ team, name: t.name, colour: t.colour, points: c.points[team] ?? 0, isPlayer: team === 0 }))
    .map((row, i) => ({ row, i }))
    .sort((a, b) => b.row.points - a.row.points || a.i - b.i)
    .map(({ row }, i) => ({ ...row, place: i + 1 }));
}
