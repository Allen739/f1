import type { Aids } from '../physics/car.ts';
import type { View } from '../render/cameras.ts';
import {
  LAPS,
  type Company,
  type Damage,
  type Difficulty,
  type Light,
  type Weather,
} from '../race/options.ts';
import { DEFAULT_VENUE_ID, isVenueId } from '../track/venues.ts';

/** Gamepad buttons the player may want to change. Menu buttons and pedals stay fixed so there is always a way back. */
export type PadBindings = {
  lookBack: number;
  camera: number;
  recover: number;
  aids: number;
  restart: number;
  boost: number;
};
export type Settings = {
  light: Light;
  difficulty: Difficulty;
  quality: string;
  view: View;
  aids: Aids;
  meter: boolean;
  /** Who shares the track in a time trial: the ghost of your best lap, a practice car, or nobody. */
  company: Company;
  /** Single race: number of laps, grid slot, weather and how much knocks hurt. */
  laps: number;
  slot: number;
  weather: Weather;
  damage: Damage;
  /** Sound levels, 0 to 1. */
  volume: number;
  engineVolume: number;
  effectsVolume: number;
  /** Steering response multiplier, 0.5 gentle to 1.8 sharp. 1 is the tuned default. */
  sensitivity: number; /** Left stick dead zone, 0.02 to 0.20. */
  deadzone: number; /** Base vertical field of view in degrees, 50 to 74. */
  fov: number;
  sound: boolean;
  pad: PadBindings;
  venue: string;
};
export const SETTINGS_KEY = 'aftergrid';
/** Older builds saved under the working title; read it once, then save under the new key. */
export const LEGACY_SETTINGS_KEY = 'saltline';
export const DEFAULT_PAD: PadBindings = {
  lookBack: 11,
  camera: 3,
  recover: 1,
  aids: 2,
  restart: 8,
  boost: 10,
};
export const PAD_ACTIONS: { key: keyof PadBindings; name: string }[] = [
  { key: 'lookBack', name: 'Look behind' },
  { key: 'camera', name: 'Camera' },
  { key: 'recover', name: 'Repair' },
  { key: 'aids', name: 'Driving help' },
  { key: 'restart', name: 'Restart, hold' },
  { key: 'boost', name: 'Battery boost' },
];

export const defaultSettings = (): Settings => ({
  light: 'Cycle',
  difficulty: 'Club',
  quality: 'high',
  view: 'chase',
  aids: { steering: true, traction: true, abs: true, autoGears: true },
  meter: false,
  company: 'Ghost',
  laps: 3,
  slot: 6,
  weather: 'Dry',
  damage: 'Full',
  volume: 0.8,
  engineVolume: 0.8,
  effectsVolume: 0.9,
  sensitivity: 1,
  deadzone: 0.07,
  fov: 60,
  sound: true,
  pad: { ...DEFAULT_PAD },
  venue: DEFAULT_VENUE_ID,
});
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const num = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
const QUALITIES = ['low', 'medium', 'high'],
  VIEWS: View[] = ['chase', 'cockpit', 'tv'];
const button = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 16 ? v : fallback;

/** Accept old saved settings (help was one on/off switch then) and reject anything malformed without throwing. */
export function normaliseSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  const r = raw as Record<string, unknown>,
    out = d;
  if (r.light === 'Sunset' || r.light === 'Night' || r.light === 'Day') out.light = r.light;
  if (r.difficulty === 'Pro' || r.difficulty === 'Elite') out.difficulty = r.difficulty;
  if (typeof r.quality === 'string' && QUALITIES.includes(r.quality)) out.quality = r.quality;
  if (typeof r.view === 'string' && VIEWS.includes(r.view as View)) out.view = r.view as View;
  if (isVenueId(r.venue)) out.venue = r.venue;
  if (typeof r.aids === 'boolean') {
    const on = r.aids;
    out.aids = { steering: on, traction: on, abs: on, autoGears: on };
  } else if (r.aids && typeof r.aids === 'object' && !Array.isArray(r.aids)) {
    const a = r.aids as Record<string, unknown>;
    out.aids = {
      steering: bool(a.steering, true),
      traction: bool(a.traction, true),
      abs: bool(a.abs, true),
      autoGears: bool(a.autoGears, true),
    };
  }
  if (r.company === 'Practice car' || r.company === 'Nobody') out.company = r.company;
  if (r.weather === 'Wet' || r.weather === 'Changeable') out.weather = r.weather;
  if (r.damage === 'Light' || r.damage === 'Off') out.damage = r.damage;
  if (LAPS.includes(r.laps as number)) out.laps = r.laps as number;
  out.slot = Math.round(num(r.slot, 1, 8, out.slot));
  out.volume = num(r.volume, 0, 1, out.volume);
  out.engineVolume = num(r.engineVolume, 0, 1, out.engineVolume);
  out.effectsVolume = num(r.effectsVolume, 0, 1, out.effectsVolume);
  out.meter = bool(r.meter, out.meter);
  out.sound = bool(r.sound, out.sound);
  out.sensitivity = num(r.sensitivity, 0.5, 1.8, out.sensitivity);
  out.deadzone = num(r.deadzone, 0.02, 0.2, out.deadzone);
  out.fov = num(r.fov, 50, 74, out.fov);
  if (r.pad && typeof r.pad === 'object' && !Array.isArray(r.pad)) {
    const p = r.pad as Record<string, unknown>;
    for (const { key } of PAD_ACTIONS) out.pad[key] = button(p[key], DEFAULT_PAD[key]);
  }
  return out;
}

/** Reads and validates saved settings; a corrupt or unavailable store simply gives the defaults. */
export function loadSettings(query?: URLSearchParams): Settings {
  let raw: unknown = null;
  try {
    const store = globalThis.localStorage,
      text = store?.getItem(SETTINGS_KEY) ?? store?.getItem(LEGACY_SETTINGS_KEY);
    if (text) raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  const s = normaliseSettings(raw);
  if (query) {
    const q = query.get('quality')?.toLowerCase(),
      v = query.get('view')?.toLowerCase(),
      venue = query.get('venue')?.toLowerCase();
    if (q && QUALITIES.includes(q)) s.quality = q;
    if (v && VIEWS.includes(v as View)) s.view = v as View;
    if (isVenueId(venue)) s.venue = venue;
  }
  return s;
}
export function saveSettings(s: Settings) {
  try {
    globalThis.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* private window: settings last for this visit */
  }
}
