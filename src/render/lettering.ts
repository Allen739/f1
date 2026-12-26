import * as THREE from 'three/webgpu';
import { SIGNS } from './roles.ts';
export const NUMBERS = [27, 8, 14, 31, 5, 62, 11, 44];
/** Boards, sponsors and race numbers, drawn into one mask texture. No font files are shipped. Rows 0-7 are signs, 8-15 numbers. */
export function makeLetters() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 2048; const g = c.getContext('2d')!, font = "italic 700 104px 'Liberation Sans Narrow', 'Arial Narrow', 'Roboto Condensed', sans-serif";
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 2048); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = font;
  SIGNS.forEach((s, i) => { g.save(); const w = g.measureText(s).width; g.translate(512, i * 128 + 69); g.scale(Math.min(1.5, 960 / w), 1); g.fillText(s, 0, 0); g.restore(); });
  NUMBERS.forEach((n, i) => { g.save(); g.font = font.replace('104px', '128px'); g.translate(512, (i + 8) * 128 + 70); g.scale(Math.min(1.7, 236 / g.measureText(String(n)).width), 1); g.fillText(String(n), 0, 0); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.format = THREE.RGBAFormat; return t;
}
