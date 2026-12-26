import * as THREE from 'three/webgpu';
import { ROLE as R, ROLES } from './roles.ts';

export type Mood = { ink: string; shade: string; shadeMix: number; sun: [az: number, el: number, on: number]; disc: [az: number, el: number]; fog: [string, string]; fogD: number; sky: string[]; sea: string[]; win: string; pal: Record<string, string> };
/** main, accent, third colour */
export const LIVERIES: [string, string, string][] = [
  ['#F0342A', '#FFF6E2', '#22205A'], ['#0B7E64', '#FFC22E', '#FFF6E2'], ['#FFB81A', '#2B2560', '#FFF6E2'], ['#2FB0EC', '#FFFFFF', '#22307A'],
  ['#3A45B0', '#FF6A95', '#FFF6E2'], ['#FBF5E6', '#10AFA6', '#2B2560'], ['#3A3560', '#CDEB45', '#FBF5E6'], ['#FF86AC', '#8A1748', '#FFF6E2'],
];
export const MOODS: Record<'golden', Mood> = {
  golden: {
    ink: '#2B1B52', shade: '#7A63C8', shadeMix: 0.62, sun: [48, 30, 1], disc: [21, 9], fog: ['#FFE39A', '#BFEBDD'], fogD: 2300, win: '#7FA9B8',
    sky: ['#FFF7D0', '#FFDF8A', '#FFE9B4', '#BDEBDC', '#7FD8DB', '#4FC3D3'], sea: ['#17B3B8', '#0B9BAA', '#FFF0B0', '#63D3CC'],
    pal: { ROAD: '#F1C9B4', PAINT: '#FFFDF2', KERB_A: '#F4472F', KERB_B: '#FFFDF2', CONCRETE: '#FFF0D8', QUAY: '#FFD48E', GRASS: '#7CCB7A', FAR1: '#7CCFAE', FAR2: '#9FC9DE', WALL1: '#FFC98E', WALL2: '#FFF3CE', WALL3: '#FF9583', WALL4: '#FFC043', ROOF: '#EF5636', ROOF2: '#E0764C', GLASS: '#3FA3B4', TREE: '#2FA36F', TREE2: '#66C37A', TRUNK: '#B8703F', METAL: '#5B4C92', LIGHTMETAL: '#FFF8E6', ACC1: '#F4472F', ACC2: '#FFC61F', ACC3: '#0E9AA2', TYRE: '#43346F', CARBON: '#4F3F80', SKIN: '#F5AE80', HULL: '#FFFDF2', LAMP: '#FFFDF2', RAIN: '#FF4A36', STONE: '#EDB07C', SHUTTER: '#2FA0A0' },
  },
};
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
