/** The choices that shape a race, shared by the rules, the season calendar, saved settings and the menus. */
export type Light = 'Cycle' | 'Sunset' | 'Night' | 'Day';
export type Difficulty = 'Club' | 'Pro' | 'Elite';
export type Weather = 'Dry' | 'Wet' | 'Changeable';
export type Damage = 'Full' | 'Light' | 'Off';
export type Company = 'Ghost' | 'Practice car' | 'Nobody';
export const LIGHTS: Light[] = ['Cycle', 'Day', 'Sunset', 'Night'];
export const DIFFICULTIES: Difficulty[] = ['Club', 'Pro', 'Elite'];
export const WEATHERS: Weather[] = ['Dry', 'Changeable', 'Wet'];
export const DAMAGES: Damage[] = ['Full', 'Light', 'Off'];
export const COMPANIES: Company[] = ['Ghost', 'Practice car', 'Nobody'];
/** Race lengths on offer, in laps. */
export const LAPS = [1, 3, 5, 8, 12];
export const DAMAGE_SCALE: Record<Damage, number> = { Full: 1, Light: 0.4, Off: 0 };

export type RaceSetup = {
  laps: number;
  /** Grid slot, 1 at the front to 8 at the back. */ slot: number;
  difficulty: Difficulty;
  weather: Weather;
  damage: Damage;
  /** Extra pace the rivals have found, as a share. Grows from season to season. */ edge: number;
};
export const defaultSetup = (): RaceSetup => ({
  laps: 3,
  slot: 6,
  difficulty: 'Pro',
  weather: 'Dry',
  damage: 'Full',
  edge: 0,
});
