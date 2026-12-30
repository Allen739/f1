import type { Light, Weather } from './options.ts';

/** A season is six rounds: every circuit twice, in different light, with the weather turning later in the year. */
export type Round = { venue: string; laps: number; light: Light; weather: Weather };
export const CALENDAR: Round[] = [
  { venue: 'port-maren', laps: 3, light: 'Cycle', weather: 'Dry' },
  { venue: 'estadio-sol', laps: 4, light: 'Night', weather: 'Dry' },
  { venue: 'pinar-airfield', laps: 3, light: 'Day', weather: 'Dry' },
  { venue: 'port-maren', laps: 3, light: 'Night', weather: 'Wet' },
  { venue: 'estadio-sol', laps: 5, light: 'Sunset', weather: 'Dry' },
  { venue: 'pinar-airfield', laps: 4, light: 'Cycle', weather: 'Changeable' },
];
/** Rivals bring faster cars each season, up to a limit, so an upgraded car still has a fight on its hands. */
export const rivalEdge = (season: number) => Math.min(0.018, 0.006 * (Math.max(1, season) - 1));
/** Without a qualifying lap you start from the back. */
export const UNQUALIFIED_SLOT = 8;
