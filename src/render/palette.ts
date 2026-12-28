import * as THREE from 'three/webgpu';
import { clamp, lerp } from '../core/maths.ts';
import { ROLE as R, ROLES } from './roles.ts';

/**
 * One hour of a Port Maren evening. Colours are authored as sRGB for readability and linearised when they reach the
 * shaders. Lighting is described with the sun colour and strength, a sky/ground ambient pair, haze, and how far the
 * street lamps and windows have come on.
 */
export type Mood = {
  ink: string; shade: string; shadeMix: number;
  sun: [az: number, el: number, on: number]; disc: [az: number, el: number];
  sunCol: string; sunPow: number; skyAmb: string; gndAmb: string;
  fog: [string, string]; fogD: number; sky: string[]; sea: string[]; win: string; lamp: number; pal: Record<string, string>;
};
export type Time = 'golden' | 'dusk' | 'night';
/** main, accent, third colour. Kept in step with the privateer teams in rivals/teams.ts. */
export const LIVERIES: [string, string, string][] = [
  ['#F0342A', '#FFF3DC', '#1D1B4E'], ['#0B7E64', '#F7BA2C', '#FFF3DC'], ['#FFB81A', '#23204F', '#FFF3DC'], ['#2FB0EC', '#FFFFFF', '#1D2A6B'],
  ['#3A45B0', '#FF6A95', '#FFF3DC'], ['#FBF5E6', '#0FA39B', '#23204F'], ['#3C3866', '#CDEB45', '#FBF5E6'], ['#FF86AC', '#7A1238', '#FFF3DC'],
];

/** White City: sun-bleached Mediterranean plaster, pastel shutters, a warm peach-to-periwinkle sky and sea haze. */
const WHITE_CITY: Record<string, string> = {
  ROAD: '#8C8890', PAINT: '#FBF7F0', KERB_A: '#E8402E', KERB_B: '#FBF7F0', CONCRETE: '#EAE4DB', QUAY: '#E2DAD0',
  GRASS: '#D5D2BE', FAR1: '#D9CFCB', FAR2: '#DDD3D2', WALL1: '#F6F1E9', WALL2: '#FAF6EF', WALL3: '#EFE8DE', WALL4: '#F3ECE4',
  ROOF: '#E9DFD4', ROOF2: '#E2D9CF', GLASS: '#7C8296', TREE: '#C3CBB0', TREE2: '#D0D4BC', TRUNK: '#C9B49E',
  METAL: '#6E6C78', LIGHTMETAL: '#F6F2EC', ACC1: '#E8402E', ACC2: '#F7B32B', ACC3: '#1C8E9A', TYRE: '#2A2933', CARBON: '#33323E',
  SKIN: '#E3C2A8', HULL: '#FBF8F2', LAMP: '#FFF6E0', RAIN: '#FF3426', STONE: '#D6CCC2', SHUTTER: '#D8D2C8',
};
const pal = () => ({ ...WHITE_CITY });

/** Golden hour, sunset and deep blue night. Direct sun direction shifts only a little so shadows stay coherent. */
export const MOODS: Record<Time, Mood> = {
  golden: {
    ink: '#2B2A40', shade: '#6A6E9E', shadeMix: 0.5, lamp: 0, win: '#FFD08A', sun: [50, 15, 1], disc: [20, 6.5],
    sunCol: '#FFD09A', sunPow: 2.0, skyAmb: '#A9BCE8', gndAmb: '#D3AE98',
    fog: ['#FFD3A2', '#DED3E2'], fogD: 2600,
    sky: ['#FFF6E2', '#FFCB88', '#FFCBA2', '#E9C6D2', '#A3BEEA', '#6B9DE2'],
    sea: ['#1C93B4', '#0F6C96', '#FFC98C', '#8FCBD6'], pal: pal(),
  },
  dusk: {
    ink: '#2B2A40', shade: '#6A6E9E', shadeMix: 0.5, lamp: 0.38, win: '#FFC46C', sun: [56, 9, 1], disc: [24, 0.4],
    sunCol: '#FF7C6E', sunPow: 1.15, skyAmb: '#7772C6', gndAmb: '#86588E',
    fog: ['#FF9E86', '#A58AC0'], fogD: 1350,
    sky: ['#FFE6B8', '#FF9F72', '#F07C86', '#B26CA8', '#6E5CAE', '#3F4596'],
    sea: ['#4A4C96', '#34387E', '#FF9F72', '#8A72B4'], pal: pal(),
  },
  night: {
    ink: '#0B1230', shade: '#31407A', shadeMix: 0.5, lamp: 1, win: '#FFC46C', sun: [40, 40, 0], disc: [26, 13],
    sunCol: '#8FA8FF', sunPow: 0.1, skyAmb: '#33449A', gndAmb: '#232758',
    fog: ['#22306E', '#1B275E'], fogD: 1550,
    sky: ['#F4F2FF', '#2C3C80', '#222F6C', '#19245A', '#121A48', '#0C1238'],
    sea: ['#162766', '#0F1A52', '#FFCB7A', '#344E9E'], pal: pal(),
  },
};

const parse = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (c: number[]) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mixHex = (a: string, b: string, t: number) => { const A = parse(a), B = parse(b); return hex([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]); };

/** Two times of day in one, in the same shape the shaders take. */
export function blendMood(a: Mood, b: Mood, t: number): Mood {
  if (t <= 0) return a; if (t >= 1) return b;
  const out: Record<string, string> = {}; for (const k of Object.keys(a.pal)) out[k] = mixHex(a.pal[k], b.pal[k], t);
  const list = (x: string[], y: string[]) => x.map((h, i) => mixHex(h, y[i], t)), n = (x: number, y: number) => lerp(x, y, t);
  return {
    ink: mixHex(a.ink, b.ink, t), shade: mixHex(a.shade, b.shade, t), shadeMix: n(a.shadeMix, b.shadeMix),
    sun: [n(a.sun[0], b.sun[0]), n(a.sun[1], b.sun[1]), n(a.sun[2], b.sun[2])], disc: [n(a.disc[0], b.disc[0]), n(a.disc[1], b.disc[1])],
    sunCol: mixHex(a.sunCol, b.sunCol, t), sunPow: n(a.sunPow, b.sunPow), skyAmb: mixHex(a.skyAmb, b.skyAmb, t), gndAmb: mixHex(a.gndAmb, b.gndAmb, t),
    fog: [mixHex(a.fog[0], b.fog[0], t), mixHex(a.fog[1], b.fog[1], t)], fogD: n(a.fogD, b.fogD),
    sky: list(a.sky, b.sky), sea: list(a.sea, b.sea), win: mixHex(a.win, b.win, t), lamp: n(a.lamp, b.lamp), pal: out,
  };
}

/** sRGB hex to the vector the shader lights. Kept as readable sRGB for everything outside the materials. */
export const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
/** The same colour in linear working space, where the white-city lighting is mixed. */
export const linear = (h: string) => { const v = rgb(h); return v.set(v.x ** 2.2, v.y ** 2.2, v.z ** 2.2); };

const rad = Math.PI / 180;
/** Direction in the drawn world. az is degrees left of due west, the way the quay straight runs. */
export const direction = (az: number, el: number) => new THREE.Vector3(-Math.cos(az * rad) * Math.cos(el * rad), Math.sin(el * rad), Math.sin(az * rad) * Math.cos(el * rad));

/** Linear palette slots, laid out for the shaders. The second half mirrors the first for older callers. */
export function paletteOf(m: Mood) {
  const out = Array.from({ length: ROLES * 2 }, () => new THREE.Vector3(1, 0, 1));
  const set = (i: number, hex: string) => { const c = linear(hex); out[i].copy(c); out[i + ROLES].copy(c); };
  for (const [k, v] of Object.entries(m.pal)) set((R as Record<string, number>)[k], v);
  LIVERIES.forEach((c, t) => c.forEach((h, k) => set(R.CAR0 + t * 3 + k, h)));
  return out;
}
