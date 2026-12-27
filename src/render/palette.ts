import * as THREE from 'three/webgpu';
import { clamp, lerp } from '../core/maths.ts';
import { ROLE as R, ROLES } from './roles.ts';

export type Mood = { ink: string; shade: string; shadeMix: number; sun: [az: number, el: number, on: number]; disc: [az: number, el: number]; fog: [string, string]; fogD: number; sky: string[]; sea: string[]; win: string; lamp: number; pal: Record<string, string> };
export type Time = 'golden' | 'dusk' | 'night';
/** main, accent, third colour */
export const LIVERIES: [string, string, string][] = [
  ['#F0342A', '#FFF6E2', '#22205A'], ['#0B7E64', '#FFC22E', '#FFF6E2'], ['#FFB81A', '#2B2560', '#FFF6E2'], ['#2FB0EC', '#FFFFFF', '#22307A'],
  ['#3A45B0', '#FF6A95', '#FFF6E2'], ['#FBF5E6', '#10AFA6', '#2B2560'], ['#3A3560', '#CDEB45', '#FBF5E6'], ['#FF86AC', '#8A1748', '#FFF6E2'],
];
/** Three hours of a Port Maren evening. Direct light direction stays put; colour, shadow tint and strength, sun disc, haze and lamps move. */
export const MOODS: Record<Time, Mood> = {
  golden: {
    ink: '#2B1B52', shade: '#7A63C8', shadeMix: 0.62, sun: [48, 30, 1], disc: [21, 9], fog: ['#FFE39A', '#BFEBDD'], fogD: 2300, win: '#7FA9B8', lamp: 0,
    sky: ['#FFF7D0', '#FFDF8A', '#FFE9B4', '#BDEBDC', '#7FD8DB', '#4FC3D3'], sea: ['#17B3B8', '#0B9BAA', '#FFF0B0', '#63D3CC'],
    pal: { ROAD: '#F1C9B4', PAINT: '#FFFDF2', KERB_A: '#F4472F', KERB_B: '#FFFDF2', CONCRETE: '#FFF0D8', QUAY: '#FFD48E', GRASS: '#7CCB7A', FAR1: '#7CCFAE', FAR2: '#9FC9DE', WALL1: '#FFC98E', WALL2: '#FFF3CE', WALL3: '#FF9583', WALL4: '#FFC043', ROOF: '#EF5636', ROOF2: '#E0764C', GLASS: '#3FA3B4', TREE: '#2FA36F', TREE2: '#66C37A', TRUNK: '#B8703F', METAL: '#5B4C92', LIGHTMETAL: '#FFF8E6', ACC1: '#F4472F', ACC2: '#FFC61F', ACC3: '#0E9AA2', TYRE: '#43346F', CARBON: '#4F3F80', SKIN: '#F5AE80', HULL: '#FFFDF2', LAMP: '#FFFDF2', RAIN: '#FF4A36', STONE: '#EDB07C', SHUTTER: '#2FA0A0' },
  },
  dusk: {
    ink: '#2B1C4E', shade: '#5F4FA8', shadeMix: 0.6, sun: [48, 30, 0.72], disc: [24, 1.2], fog: ['#FFB79A', '#B493CC'], fogD: 1500, win: '#FFE27A', lamp: 0.32,
    sky: ['#FFF0B8', '#FFC58E', '#FBA08C', '#E48AA4', '#B484BE', '#8C7AC2'], sea: ['#8C78BE', '#7466B2', '#FFD29A', '#B49AD2'],
    pal: { ROAD: '#A890B8', PAINT: '#FFF1E4', KERB_A: '#F0506A', KERB_B: '#FFF1E4', CONCRETE: '#F1C4C2', QUAY: '#DFA2AE', GRASS: '#7C9AA8', FAR1: '#9A7EBC', FAR2: '#C392B8', WALL1: '#F8BDAE', WALL2: '#FFD9BE', WALL3: '#EE8896', WALL4: '#F6A878', ROOF: '#D4567A', ROOF2: '#B8688E', GLASS: '#7A74B4', TREE: '#5C86A0', TREE2: '#7E9CAE', TRUNK: '#8E6490', METAL: '#584C8A', LIGHTMETAL: '#FFE6DC', ACC1: '#F0506A', ACC2: '#FFC45A', ACC3: '#3E8FB4', TYRE: '#3E3264', CARBON: '#483A70', SKIN: '#E89A8C', HULL: '#FFF1E8', LAMP: '#FFF4C0', RAIN: '#FF4A46', STONE: '#B886A4', SHUTTER: '#5C8EB4' },
  },
  night: {
    ink: '#0B1536', shade: '#16305E', shadeMix: 0.74, sun: [48, 30, 0], disc: [24, 13], fog: ['#2A5C78', '#1F4A6C'], fogD: 1800, win: '#FFE57A', lamp: 1,
    sky: ['#FFF8DC', '#2F6A86', '#275C7C', '#205070', '#1A4364', '#153758'], sea: ['#1C4E70', '#174262', '#FFE57A', '#3A7E98'],
    pal: { ROAD: '#A4B4C0', PAINT: '#FFFDF0', KERB_A: '#F4584C', KERB_B: '#FFFDF0', CONCRETE: '#D9E2DC', QUAY: '#B0C4BE', GRASS: '#6AA08C', FAR1: '#4A86A0', FAR2: '#5C98AE', WALL1: '#F6D3A8', WALL2: '#FFE9BC', WALL3: '#EE9A88', WALL4: '#F2BC74', ROOF: '#C8626A', ROOF2: '#A87482', GLASS: '#3E6C90', TREE: '#58A08E', TREE2: '#7CB890', TRUNK: '#8A7A84', METAL: '#54688C', LIGHTMETAL: '#F2F4EA', ACC1: '#F4584C', ACC2: '#FFCB48', ACC3: '#2FA0A6', TYRE: '#38406A', CARBON: '#404A74', SKIN: '#F0AE8C', HULL: '#FFFDF4', LAMP: '#FFFCE0', RAIN: '#FF4A40', STONE: '#8CA0A8', SHUTTER: '#4C9AA8' },
  },
};
const parse = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (c: number[]) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mixHex = (a: string, b: string, t: number) => { const A = parse(a), B = parse(b); return hex([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]); };
/** Two times of day in one, in the same shape the shaders already take. */
export function blendMood(a: Mood, b: Mood, t: number): Mood {
  if (t <= 0) return a; if (t >= 1) return b;
  const pal: Record<string, string> = {}; for (const k of Object.keys(a.pal)) pal[k] = mixHex(a.pal[k], b.pal[k], t);
  const list = (x: string[], y: string[]) => x.map((h, i) => mixHex(h, y[i], t)), n = (x: number, y: number) => lerp(x, y, t);
  return {
    ink: mixHex(a.ink, b.ink, t), shade: mixHex(a.shade, b.shade, t), shadeMix: n(a.shadeMix, b.shadeMix),
    sun: [n(a.sun[0], b.sun[0]), n(a.sun[1], b.sun[1]), n(a.sun[2], b.sun[2])], disc: [n(a.disc[0], b.disc[0]), n(a.disc[1], b.disc[1])],
    fog: [mixHex(a.fog[0], b.fog[0], t), mixHex(a.fog[1], b.fog[1], t)], fogD: n(a.fogD, b.fogD),
    sky: list(a.sky, b.sky), sea: list(a.sea, b.sea), win: mixHex(a.win, b.win, t), lamp: n(a.lamp, b.lamp), pal,
  };
}
export const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const rad = Math.PI / 180;
/** Direction in the drawn world. az is degrees left of due west, the way the quay straight runs. */
export const direction = (az: number, el: number) => new THREE.Vector3(-Math.cos(az * rad) * Math.cos(el * rad), Math.sin(el * rad), Math.sin(az * rad) * Math.cos(el * rad));

/** Lit colours, then the same slots in shadow. */
export function paletteOf(m: Mood) {
  const out = Array.from({ length: ROLES * 2 }, () => new THREE.Vector3(1, 0, 1)), tint = new THREE.Vector3(1, 1, 1).lerp(rgb(m.shade), m.shadeMix).multiplyScalar(1.02);
  const set = (i: number, hex: string) => { out[i].copy(rgb(hex)); out[i + ROLES].copy(out[i]).multiply(tint); };
  for (const [k, v] of Object.entries(m.pal)) set((R as Record<string, number>)[k], v);
  LIVERIES.forEach((c, t) => c.forEach((h, k) => set(R.CAR0 + t * 3 + k, h)));
  return out;
}
