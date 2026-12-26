import * as THREE from 'three';
import { ROLE as R, ROLES } from './geo';
export type Time = 'golden' | 'dusk' | 'night';
export type StyleId = 1 | 2 | 3;
type Pair = [string, string];
type Mood = {
  pal: Record<string, string | Pair>; sky: string[]; sea: string[]; fog: [string, string]; fogD: number; ink: string; shade: string; shadeMix: number;
  sun: [number, number, number]; disc: [number, number]; sunCol?: string; sunPow?: number; skyAmb?: string; gndAmb?: string; lamp: number; win: string; sky2?: number;
};
export const CARS: [string, string, string][] = [
  ['#F0342A', '#FFF3DC', '#1D1B4E'], ['#0B6E5A', '#F7BA2C', '#FFF3DC'], ['#FFB400', '#23204F', '#FFF3DC'], ['#2BA6E3', '#FFFFFF', '#1D2A6B'],
  ['#27308C', '#FF5F8D', '#FFF3DC'], ['#F6F0E2', '#0FA39B', '#23204F'], ['#1C1B2C', '#C9EA3C', '#F6F0E2'], ['#FF7DA5', '#7A1238', '#FFF3DC'],
];
const deg = (a: number) => (a * Math.PI) / 180;
/** az is degrees left of the quay straight (which runs due west), el is height. */
export const dir = (az: number, el: number) => new THREE.Vector3(-Math.cos(deg(az)) * Math.cos(deg(el)), Math.sin(deg(el)), Math.sin(deg(az)) * Math.cos(deg(el)));

export const MOODS: Record<StyleId, Record<Time, Mood>> = {
  1: {
    golden: { ink: '#231A52', shade: '#3A1F66', shadeMix: 0.5, lamp: 0, win: '#2A1C57', sun: [52, 24, 1], disc: [19, 7.2], fog: ['#FFB23F', '#F4795A'], fogD: 1500,
      sky: ['#FFF3D2', '#FFE08A', '#FFCB4F', '#FFB03E', '#FB8E43', '#F2694B'], sea: ['#0F8189', '#0A5F78', '#FFD25E', '#FFF3D2'],
      pal: { ROAD: ['#6A4585', '#2E1E5C'], PAINT: ['#FFF0D0', '#A98BB8'], KERB_A: ['#EA3B2C', '#8E1F4C'], KERB_B: ['#FFF0D0', '#A98BB8'], CONCRETE: ['#FFE0AE', '#7F5494'], QUAY: ['#F9BC74', '#6A4287'], GRASS: ['#1B8C80', '#17466F'], FAR1: ['#D9566A', '#D9566A'], FAR2: ['#F58652', '#F58652'],
        WALL1: ['#FFF0D0', '#8E5A99'], WALL2: ['#FFD484', '#98528C'], WALL3: ['#FA9560', '#7E3480'], WALL4: ['#FFC2A0', '#8A4A8E'], ROOF: ['#E8402D', '#741F5C'], ROOF2: ['#F56A3C', '#7E2A62'], GLASS: ['#31236B', '#231A52'], TREE: ['#128079', '#153B69'], TREE2: ['#23A08C', '#164C74'], TRUNK: ['#8E4560', '#35205E'], METAL: ['#33246A', '#231A52'], LIGHTMETAL: ['#FFF0D0', '#9C78B0'],
        ACC1: ['#EA3B2C', '#8E1F4C'], ACC2: ['#FFC02E', '#B8623E'], ACC3: ['#0F8189', '#164C74'], TYRE: ['#2F2263', '#170F3C'], CARBON: ['#2A1E5C', '#170F3C'], SKIN: ['#F7A071', '#8E4068'], HULL: ['#FFF3DA', '#9A83BC'], LAMP: ['#FFF3D2', '#FFF3D2'], RAIN: ['#FF4A36', '#FF4A36'], STONE: ['#E18A62', '#6A3C7C'], SHUTTER: ['#0F8189', '#164C74'] } },
    dusk: { ink: '#1C1650', shade: '#2A1B6B', shadeMix: 0.55, lamp: 0.25, win: '#FFD65A', sun: [58, 16, 1], disc: [24, 0.6], fog: ['#F2576B', '#8E3594'], fogD: 1250,
      sky: ['#FFE07A', '#FF9A52', '#F9606A', '#D3428A', '#8E3594', '#552C8F'], sea: ['#43308F', '#2C2478', '#FF8A5C', '#FFE07A'],
      pal: { ROAD: ['#7A4A9E', '#2C2170'], PAINT: ['#FFE3D0', '#A78FD0'], KERB_A: ['#FF4C4C', '#96206C'], KERB_B: ['#FFE3D0', '#A78FD0'], CONCRETE: ['#FFB6A0', '#6A4AA6'], QUAY: ['#E8809A', '#4F3796'], GRASS: ['#1F6F92', '#1F2F78'], FAR1: ['#7A2F8E', '#7A2F8E'], FAR2: ['#B53C8E', '#B53C8E'],
        WALL1: ['#FFC9B0', '#6A4CAE'], WALL2: ['#FFA48E', '#6C3E9E'], WALL3: ['#FF7A76', '#5E2C8C'], WALL4: ['#F893A8', '#5F429F'], ROOF: ['#EE3F5E', '#571F78'], ROOF2: ['#F2647A', '#61297F'], GLASS: ['#2A2170', '#1C1650'], TREE: ['#1C7090', '#1A2C72'], TREE2: ['#2F8CA0', '#20397E'], TRUNK: ['#7A3A7C', '#2A1F66'], METAL: ['#2C226E', '#1C1650'], LIGHTMETAL: ['#FFDCCB', '#8470C4'],
        ACC1: ['#FF4C4C', '#96206C'], ACC2: ['#FFC23E', '#B65A5E'], ACC3: ['#1FA0A6', '#23508E'], TYRE: ['#2C226A', '#130D3C'], CARBON: ['#281E62', '#130D3C'], SKIN: ['#F28A7E', '#7A3A84'], HULL: ['#FFE6D8', '#8C7ACC'], LAMP: ['#FFF0B0', '#FFF0B0'], RAIN: ['#FF4A46', '#FF4A46'], STONE: ['#B8568E', '#432C86'], SHUTTER: ['#1FA0A6', '#23508E'] } },
    night: { ink: '#0A0C33', shade: '#0E1146', shadeMix: 0.66, lamp: 1, win: '#FFD257', sun: [40, 40, 0.0], disc: [26, 13], fog: ['#1D2472', '#1A1F66'], fogD: 1700,
      sky: ['#FFF3D2', '#262E86', '#20277A', '#1A206C', '#15195C', '#10134C'], sea: ['#121A5C', '#0E144C', '#3B49B0', '#FFD257'],
      pal: { ROAD: ['#5D66B8', '#1B1F5C'], PAINT: ['#FFF6DE', '#6A73C0'], KERB_A: ['#FF4438', '#7A1C5C'], KERB_B: ['#FFF6DE', '#6A73C0'], CONCRETE: ['#C9CDF2', '#363D92'], QUAY: ['#7C86D8', '#252B78'], GRASS: ['#1C7C8C', '#141B58'], FAR1: ['#161B5E', '#161B5E'], FAR2: ['#1B2170', '#1B2170'],
        WALL1: ['#FFD98A', '#2C3386'], WALL2: ['#FFC963', '#2A2E7E'], WALL3: ['#F98C5B', '#2B2772'], WALL4: ['#F7A98A', '#30368C'], ROOF: ['#D93A4A', '#241B62'], ROOF2: ['#D9565A', '#2B216A'], GLASS: ['#141852', '#0D1042'], TREE: ['#1A9088', '#12245E'], TREE2: ['#2BB09C', '#163070'], TRUNK: ['#6A4C9C', '#1A1A58'], METAL: ['#4A52A8', '#141750'], LIGHTMETAL: ['#EEEAFB', '#4A52A8'],
        ACC1: ['#FF4438', '#7A1C5C'], ACC2: ['#FFC63A', '#8A5560'], ACC3: ['#18A7A2', '#174A80'], TYRE: ['#23286E', '#0A0C33'], CARBON: ['#1E2264', '#0A0C33'], SKIN: ['#F59E7C', '#5A3678'], HULL: ['#FFF6DE', '#5A64B8'], LAMP: ['#FFF8DC', '#FFF8DC'], RAIN: ['#FF5044', '#FF5044'], STONE: ['#6A5AB0', '#20246C'], SHUTTER: ['#18A7A2', '#174A80'] } },
  },
  2: {
    golden: { ink: '#2B1B52', shade: '#7A63C8', shadeMix: 0.62, lamp: 0, win: '#7FA9B8', sun: [48, 30, 1], disc: [21, 9], fog: ['#FFE39A', '#BFEBDD'], fogD: 2300,
      sky: ['#FFF7D0', '#FFDF8A', '#FFE9B4', '#BDEBDC', '#7FD8DB', '#4FC3D3'], sea: ['#17B3B8', '#0B9BAA', '#FFF0B0', '#63D3CC'],
      pal: { ROAD: '#F1C9B4', PAINT: '#FFFDF2', KERB_A: '#F4472F', KERB_B: '#FFFDF2', CONCRETE: '#FFF0D8', QUAY: '#FFD48E', GRASS: '#7CCB7A', FAR1: '#7CCFAE', FAR2: '#9FC9DE', WALL1: '#FFC98E', WALL2: '#FFF3CE', WALL3: '#FF9583', WALL4: '#FFC043', ROOF: '#EF5636', ROOF2: '#E0764C', GLASS: '#3FA3B4', TREE: '#2FA36F', TREE2: '#66C37A', TRUNK: '#B8703F', METAL: '#5B4C92', LIGHTMETAL: '#FFF8E6', ACC1: '#F4472F', ACC2: '#FFC61F', ACC3: '#0E9AA2', TYRE: '#43346F', CARBON: '#4F3F80', SKIN: '#F5AE80', HULL: '#FFFDF2', LAMP: '#FFFDF2', RAIN: '#FF4A36', STONE: '#EDB07C', SHUTTER: '#2FA0A0' } },
    dusk: { ink: '#2B1C4E', shade: '#5F4FA8', shadeMix: 0.6, lamp: 0.25, win: '#FFE27A', sun: [56, 20, 1], disc: [24, 1.0], fog: ['#FFB79A', '#B493CC'], fogD: 1500,
      sky: ['#FFF0B8', '#FFC58E', '#FBA08C', '#E48AA4', '#B484BE', '#8C7AC2'], sea: ['#8C78BE', '#7466B2', '#FFD29A', '#B49AD2'],
      pal: { ROAD: '#A890B8', PAINT: '#FFF1E4', KERB_A: '#F0506A', KERB_B: '#FFF1E4', CONCRETE: '#F1C4C2', QUAY: '#DFA2AE', GRASS: '#7C9AA8', FAR1: '#9A7EBC', FAR2: '#C392B8', WALL1: '#F8BDAE', WALL2: '#FFD9BE', WALL3: '#EE8896', WALL4: '#F6A878', ROOF: '#D4567A', ROOF2: '#B8688E', GLASS: '#7A74B4', TREE: '#5C86A0', TREE2: '#7E9CAE', TRUNK: '#8E6490', METAL: '#584C8A', LIGHTMETAL: '#FFE6DC', ACC1: '#F0506A', ACC2: '#FFC45A', ACC3: '#3E8FB4', TYRE: '#3E3264', CARBON: '#483A70', SKIN: '#E89A8C', HULL: '#FFF1E8', LAMP: '#FFF4C0', RAIN: '#FF4A46', STONE: '#B886A4', SHUTTER: '#5C8EB4' } },
    night: { ink: '#0B1536', shade: '#16305E', shadeMix: 0.74, lamp: 1, win: '#FFE57A', sun: [40, 40, 0], disc: [24, 13], fog: ['#2A5C78', '#1F4A6C'], fogD: 1800,
      sky: ['#FFF8DC', '#2F6A86', '#275C7C', '#205070', '#1A4364', '#153758'], sea: ['#1C4E70', '#174262', '#FFE57A', '#3A7E98'],
      pal: { ROAD: '#A4B4C0', PAINT: '#FFFDF0', KERB_A: '#F4584C', KERB_B: '#FFFDF0', CONCRETE: '#D9E2DC', QUAY: '#B0C4BE', GRASS: '#6AA08C', FAR1: '#4A86A0', FAR2: '#5C98AE', WALL1: '#F6D3A8', WALL2: '#FFE9BC', WALL3: '#EE9A88', WALL4: '#F2BC74', ROOF: '#C8626A', ROOF2: '#A87482', GLASS: '#3E6C90', TREE: '#58A08E', TREE2: '#7CB890', TRUNK: '#8A7A84', METAL: '#54688C', LIGHTMETAL: '#F2F4EA', ACC1: '#F4584C', ACC2: '#FFCB48', ACC3: '#2FA0A6', TYRE: '#38406A', CARBON: '#404A74', SKIN: '#F0AE8C', HULL: '#FFFDF4', LAMP: '#FFFCE0', RAIN: '#FF4A40', STONE: '#8CA0A8', SHUTTER: '#4C9AA8' } },
  },
  3: {
    golden: { ink: '#2B2A40', shade: '#6A6E9E', shadeMix: 0.5, lamp: 0, win: '#54607E', sun: [50, 15, 1], disc: [20, 6.5], sunCol: '#FFC183', sunPow: 2.15, skyAmb: '#A2B6E4', gndAmb: '#CDA890', fog: ['#FFD3A2', '#DCD2E0'], fogD: 2600,
      sky: ['#FFF6E2', '#FFCB88', '#FFCBA2', '#E9C6D2', '#A3BEEA', '#6B9DE2'], sea: ['#1C93B4', '#0F6C96', '#FFC98C', '#8FCBD6'],
      pal: { ROAD: '#8C8890', PAINT: '#FBF7F0', KERB_A: '#E8402E', KERB_B: '#FBF7F0', CONCRETE: '#EAE4DB', QUAY: '#E2DAD0', GRASS: '#D5D2BE', FAR1: '#D9CFCB', FAR2: '#DDD3D2', WALL1: '#F6F1E9', WALL2: '#FAF6EF', WALL3: '#EFE8DE', WALL4: '#F3ECE4', ROOF: '#E9DFD4', ROOF2: '#E2D9CF', GLASS: '#7C8296', TREE: '#C3CBB0', TREE2: '#D0D4BC', TRUNK: '#C9B49E', METAL: '#6E6C78', LIGHTMETAL: '#F6F2EC', ACC1: '#E8402E', ACC2: '#F7B32B', ACC3: '#1C8E9A', TYRE: '#2A2933', CARBON: '#33323E', SKIN: '#E3C2A8', HULL: '#FBF8F2', LAMP: '#FFF6E0', RAIN: '#FF3426', STONE: '#D6CCC2', SHUTTER: '#D8D2C8' } },
    dusk: { ink: '#2B2A40', shade: '#6A6E9E', shadeMix: 0.5, lamp: 0.35, win: '#FFC873', sun: [56, 9, 1], disc: [24, 0.4], sunCol: '#FF6F6A', sunPow: 1.05, skyAmb: '#6E6CC0', gndAmb: '#7A4F86', fog: ['#FF9E86', '#A084BC'], fogD: 1300,
      sky: ['#FFE6B8', '#FF9F72', '#F07C86', '#B26CA8', '#6E5CAE', '#3F4596'], sea: ['#4A4C96', '#34387E', '#FF9F72', '#8A72B4'], pal: {} },
    night: { ink: '#2B2A40', shade: '#6A6E9E', shadeMix: 0.5, lamp: 1, win: '#FFCB7A', sun: [40, 40, 0.0], disc: [26, 13], sunCol: '#8FA8FF', sunPow: 0.1, skyAmb: '#2A3A86', gndAmb: '#1C2050', fog: ['#22306E', '#1A2558'], fogD: 1500,
      sky: ['#F4F2FF', '#2C3C80', '#222F6C', '#19245A', '#121A48', '#0C1238'], sea: ['#12205A', '#0D1746', '#FFCB7A', '#2E4490'], pal: {} },
  },
};
MOODS[3].dusk.pal = MOODS[3].golden.pal; MOODS[3].night.pal = MOODS[3].golden.pal;

export function paletteArray(style: StyleId, time: Time) {
  const m = MOODS[style][time], out = Array.from({ length: ROLES * 2 }, () => new THREE.Vector3(1, 0, 1));
  const C = (h: string) => { const n = parseInt(h.slice(1), 16); const v = new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); return style === 3 ? v.set(v.x ** 2.2, v.y ** 2.2, v.z ** 2.2) : v; };
  const sh = C(m.shade), shade = (c: THREE.Vector3) => (style === 1 ? c.clone().multiplyScalar(0.62).lerp(sh, m.shadeMix) : c.clone().multiply(new THREE.Vector3(1, 1, 1).lerp(sh, m.shadeMix).multiplyScalar(1.02)));
  const set = (i: number, v: string | Pair) => { const a = Array.isArray(v) ? C(v[0]) : C(v); out[i].copy(a); out[i + ROLES].copy(Array.isArray(v) ? C(v[1]) : shade(a)); };
  for (const [k, v] of Object.entries(m.pal)) set((R as Record<string, number>)[k], v);
  CARS.forEach((c, t) => c.forEach((h, k) => { const i = R.CAR0 + t * 3 + k; set(i, h); if (style === 1) out[i + ROLES].copy(C(h)).multiply(new THREE.Vector3(0.7, 0.5, 0.82)).lerp(sh, 0.16 + 0.22 * m.lamp); }));
  return { m, pal: out, C };
}
