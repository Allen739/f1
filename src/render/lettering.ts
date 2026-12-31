import { TEAMS } from '../rivals/teams.ts';
import * as THREE from 'three/webgpu';
import { SIGNS } from './roles.ts';
export const NUMBERS = TEAMS.map((team) => team.number);
/** Board faces for the heavy braking zones, drawn in the left quarter of their row so they stay square-ish on a sign. */
export const BOARDS = ['100', '50'];
/** Rows of 128 px in the lettering texture: 0-7 signs, 8-15 car numbers, 16-17 braking boards. */
export const LETTER_ROWS = 18;
/** Boards, sponsors and race numbers, drawn into one mask texture in the game's own typeface. */
export function makeLetters(venueName = SIGNS[0]) {
  const row = 128,
    c = document.createElement('canvas');
  c.width = 1024;
  c.height = row * LETTER_ROWS;
  const g = c.getContext('2d')!,
    font = "italic 900 100px Aftergrid, 'Arial Narrow', sans-serif";
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.font = font;
  const signs = [venueName.toUpperCase(), ...SIGNS.slice(1)];
  signs.forEach((s, i) => {
    g.save();
    const w = g.measureText(s).width;
    g.translate(512, i * row + 69);
    g.scale(Math.min(1.5, 960 / w), 1);
    g.fillText(s, 0, 0);
    g.restore();
  });
  NUMBERS.forEach((n, i) => {
    g.save();
    g.font = font.replace('100px', '124px');
    g.translate(512, (i + 8) * row + 70);
    g.scale(Math.min(1.7, 236 / g.measureText(String(n)).width), 1);
    g.fillText(String(n), 0, 0);
    g.restore();
  });
  BOARDS.forEach((s, i) => {
    g.save();
    g.font = font.replace('100px', '108px');
    g.translate(128, (i + 16) * row + 69);
    g.scale(Math.min(1.05, 216 / g.measureText(s).width), 1);
    g.fillText(s, 0, 0);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.format = THREE.RGBAFormat;
  return t;
}
