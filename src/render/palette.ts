import * as THREE from 'three/webgpu';
import { clamp, lerp } from '../core/maths.ts';
import { ROLE as R, ROLES } from './roles.ts';

/**
 * One time of day. Colours are authored as sRGB for readability and linearised when they reach the shaders. Light is
 * the sun's colour and strength, a sky and ground pair for shade, what the clouds catch, haze, and how far the lamps are on.
 */
export type Mood = {
  /** Where sunlight comes from: degrees left of due west, height, and whether it shines. After dark the same direction is the floodlights'. */
  sun: [az: number, el: number, on: number];
  /** Where the sun or moon is drawn. */ disc: [az: number, el: number];
  sunCol: string;
  sunPow: number;
  skyAmb: string;
  gndAmb: string;
  ambPow: number;
  cloud: [sunlit: string, shade: string];
  cloudPow: number;
  high: number;
  fog: [string, string];
  fogD: number;
  sky: string[];
  sea: string[];
  win: string;
  lamp: number;
  pal: Record<string, string>;
};
export type Time = 'day' | 'golden' | 'dusk' | 'night';
/** main, accent, third colour. Kept in step with the privateer teams in rivals/teams.ts. */
export const LIVERIES: [string, string, string][] = [
  ['#F0342A', '#FFF3DC', '#1D1B4E'],
  ['#0B7E64', '#F7BA2C', '#FFF3DC'],
  ['#FFB81A', '#23204F', '#FFF3DC'],
  ['#2FB0EC', '#FFFFFF', '#1D2A6B'],
  ['#3A45B0', '#FF6A95', '#FFF3DC'],
  ['#FBF5E6', '#0FA39B', '#23204F'],
  ['#3C3866', '#CDEB45', '#FBF5E6'],
  ['#FF86AC', '#7A1238', '#FFF3DC'],
];

/** The printed pattern on each livery: kind (0 none, 1 chequer, 2 hexagons, 3 slashes, 4 dots), cell size, and where it starts and ends in metres from the nose. */
export type Pattern = [kind: number, size: number, from: number, to: number];
export const PATTERNS: Pattern[] = [
  [2, 0.1, 2.5, 5.0],
  [1, 0.12, 1.4, 4.4],
  [3, 0.24, 1.0, 4.6],
  [4, 0.09, 1.7, 4.6],
  [2, 0.13, 1.0, 4.0],
  [3, 0.16, 2.2, 5.2],
  [1, 0.09, 2.4, 5.2],
  [4, 0.12, 0.8, 4.0],
];

/** What things are made of, in the colour they would be under plain white light. Whitewash stays white; everything round it is a real material. */
const MATERIALS: Record<string, string> = {
  ROAD: '#494A4E',
  PAINT: '#EDEBE6',
  KERB_A: '#C8201A',
  KERB_B: '#EFECE6',
  CONCRETE: '#9A9791',
  QUAY: '#817D77',
  GRASS: '#4B5A31',
  FAR1: '#4C5A3E',
  FAR2: '#5F6A56',
  WALL1: '#DED6C8',
  WALL2: '#E3DDD0',
  WALL3: '#D8BE94',
  WALL4: '#CF9C80',
  ROOF: '#B4613F',
  ROOF2: '#8F8A84',
  GLASS: '#2B3440',
  TREE: '#31462A',
  TREE2: '#526538',
  TRUNK: '#5C4C3E',
  METAL: '#4C4E55',
  LIGHTMETAL: '#B9BBBF',
  ACC1: '#D8281D',
  ACC2: '#F2A81D',
  ACC3: '#127C88',
  TYRE: '#1B1B1D',
  CARBON: '#1D1E22',
  SKIN: '#C99A78',
  HULL: '#F2F0EB',
  LAMP: '#FFF4DC',
  RAIN: '#FF2A1C',
  STONE: '#9C9284',
  SHUTTER: '#4E7F86',
};
const pal = (over: Record<string, string> = {}) => ({ ...MATERIALS, ...over });

/** Clear day, golden hour, sunset and floodlit night. */
export const MOODS: Record<Time, Mood> = {
  day: {
    lamp: 0,
    win: '#FFD08A',
    sun: [52, 41, 1],
    disc: [52, 41],
    sunCol: '#FFEBD0',
    sunPow: 2.75,
    skyAmb: '#9ABBEA',
    gndAmb: '#9A9186',
    ambPow: 0.88,
    cloud: ['#FFF8EC', '#8FA9CC'],
    cloudPow: 1.55,
    high: 1,
    fog: ['#CBDCEC', '#A6C2DF'],
    fogD: 3300,
    sky: ['#FFFFFF', '#EAF4FF', '#B9D7F2', '#8DBEEE', '#4F93DC', '#1F5FB4'],
    sea: ['#1F7FA6', '#0B4A72', '#FFFFFF', '#BFE4EE'],
    pal: pal(),
  },
  golden: {
    lamp: 0,
    win: '#FFD08A',
    sun: [50, 17, 1],
    disc: [20, 6.5],
    sunCol: '#FFC184',
    sunPow: 5.4,
    skyAmb: '#8FA9DE',
    gndAmb: '#B98A68',
    ambPow: 0.92,
    cloud: ['#FFC48C', '#7F88B4'],
    cloudPow: 1.7,
    high: 0,
    fog: ['#FFD0A0', '#C9BFD8'],
    fogD: 3400,
    sky: ['#FFF3D6', '#FFC274', '#FFD0A4', '#E3C4CC', '#8FB2E2', '#4C7FCC'],
    sea: ['#1F7E9E', '#0C4766', '#FFC98C', '#A9D3DC'],
    pal: pal(),
  },
  dusk: {
    lamp: 0.34,
    win: '#FFC46C',
    sun: [56, 9, 1],
    disc: [24, 0.6],
    sunCol: '#FF8A5E',
    sunPow: 3.3,
    skyAmb: '#6F7DB2',
    gndAmb: '#7C6260',
    ambPow: 1.05,
    cloud: ['#FF9468', '#4A5278'],
    cloudPow: 1.5,
    high: 0,
    fog: ['#F4A07A', '#8482A2'],
    fogD: 2200,
    sky: ['#FFE6B4', '#FF9A56', '#F0906A', '#A57C90', '#4F5F96', '#1F2F66'],
    sea: ['#2F4C7E', '#152650', '#FFA672', '#8E8CB0'],
    pal: pal(),
  },
  night: {
    lamp: 1,
    win: '#FFBE66',
    sun: [38, 58, 0],
    disc: [26, 15],
    sunCol: '#8FA8FF',
    sunPow: 0.1,
    skyAmb: '#3A4872',
    gndAmb: '#30303E',
    ambPow: 0.78,
    cloud: ['#5C6FA8', '#1D2547'],
    cloudPow: 0.5,
    high: 1,
    fog: ['#26305E', '#151D40'],
    fogD: 2600,
    sky: ['#EEF1FF', '#34467E', '#3A3F6E', '#1A2450', '#0B1230', '#050817'],
    sea: ['#12204A', '#070D26', '#FFCB7A', '#3E5796'],
    pal: pal(),
  },
};

const parse = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hex = (c: number[]) =>
  '#' +
  c
    .map((v) =>
      Math.round(clamp(v, 0, 255))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const mixHex = (a: string, b: string, t: number) => {
  const A = parse(a),
    B = parse(b);
  return hex([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]);
};

/** Two times of day in one, in the same shape the shaders take. */
export function blendMood(a: Mood, b: Mood, t: number): Mood {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const out: Record<string, string> = {};
  for (const k of Object.keys(a.pal)) out[k] = mixHex(a.pal[k], b.pal[k], t);
  const list = (x: string[], y: string[]) => x.map((h, i) => mixHex(h, y[i], t)),
    n = (x: number, y: number) => lerp(x, y, t);
  return {
    sun: [n(a.sun[0], b.sun[0]), n(a.sun[1], b.sun[1]), n(a.sun[2], b.sun[2])],
    disc: [n(a.disc[0], b.disc[0]), n(a.disc[1], b.disc[1])],
    sunCol: mixHex(a.sunCol, b.sunCol, t),
    sunPow: n(a.sunPow, b.sunPow),
    skyAmb: mixHex(a.skyAmb, b.skyAmb, t),
    gndAmb: mixHex(a.gndAmb, b.gndAmb, t),
    ambPow: n(a.ambPow, b.ambPow),
    cloud: [mixHex(a.cloud[0], b.cloud[0], t), mixHex(a.cloud[1], b.cloud[1], t)],
    cloudPow: n(a.cloudPow, b.cloudPow),
    high: n(a.high, b.high),
    fog: [mixHex(a.fog[0], b.fog[0], t), mixHex(a.fog[1], b.fog[1], t)],
    fogD: n(a.fogD, b.fogD),
    sky: list(a.sky, b.sky),
    sea: list(a.sea, b.sea),
    win: mixHex(a.win, b.win, t),
    lamp: n(a.lamp, b.lamp),
    pal: out,
  };
}

/** The same hour under rain cloud: the sun gone behind it, light from everywhere, colour drained out of the sky, the distance closing in. */
export function overcast(m: Mood): Mood {
  const lum = (h: string) => {
      const v = rgb(h);
      return v.x * 0.3 + v.y * 0.59 + v.z * 0.11;
    },
    grey = (h: string, keep: number, dim: number) => {
      const l = Math.min(1, lum(h) * dim),
        c = [l * 0.95, l * 0.99, l * 1.06]
          .map((v) =>
            Math.round(Math.min(1, v) * 255)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('');
      return mixHex('#' + c, h, keep);
    };
  return {
    ...m,
    sunCol: grey(m.sunCol, 0.35, 1),
    sunPow: m.sunPow * 0.2,
    skyAmb: grey(m.skyAmb, 0.25, 1),
    gndAmb: grey(m.gndAmb, 0.3, 0.86),
    ambPow: m.ambPow * (1.12 - 0.12 * m.lamp),
    cloud: [grey(m.cloud[0], 0.2, 0.62), grey(m.cloud[1], 0.2, 0.66)],
    cloudPow: m.cloudPow * 0.72,
    fog: [grey(m.fog[0], 0.2, 0.78), grey(m.fog[1], 0.2, 0.78)],
    fogD: Math.min(m.fogD, 950),
    sky: m.sky.map((h, i) => grey(h, 0.12, i < 2 ? 0.5 : 0.8)),
    sea: m.sea.map((h) => grey(h, 0.35, 0.8)),
    lamp: Math.max(m.lamp, 0.34),
  };
}

/** sRGB hex to the vector the shader lights. Kept as readable sRGB for everything outside the materials. */
export const rgb = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
/** The same colour in linear working space, where the white-city lighting is mixed. */
export const linear = (h: string) => {
  const v = rgb(h);
  return v.set(v.x ** 2.2, v.y ** 2.2, v.z ** 2.2);
};

const rad = Math.PI / 180;
/** Direction in the drawn world. az is degrees left of due west, the way the quay straight runs. */
export const direction = (az: number, el: number) =>
  new THREE.Vector3(
    -Math.cos(az * rad) * Math.cos(el * rad),
    Math.sin(el * rad),
    Math.sin(az * rad) * Math.cos(el * rad),
  );

/** Linear palette slots, laid out for the shaders. The second half mirrors the first for older callers. */
export function paletteOf(m: Mood) {
  const out = Array.from({ length: ROLES * 2 }, () => new THREE.Vector3(1, 0, 1));
  const set = (i: number, hex: string) => {
    const c = linear(hex);
    out[i].copy(c);
    out[i + ROLES].copy(c);
  };
  for (const [k, v] of Object.entries(m.pal)) set((R as Record<string, number>)[k], v);
  LIVERIES.forEach((c, t) => c.forEach((h, k) => set(R.CAR0 + t * 3 + k, h)));
  return out;
}
