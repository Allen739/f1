import { circuit } from './circuit-data';
/** Mock race display, drawn as one SVG. Numbers are placeholders; the map is the real circuit. */
export function hud(style: number, el: HTMLElement) {
  const S = circuit.samples, sc = 0.2, X = (x: number) => (x + 790) * sc, Y = (y: number) => (260 - y) * sc;
  const path = 'M' + S.filter((_, i) => i % 4 === 0).map((p) => `${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('L') + 'Z';
  const dot = (x: number, r: number, c: string, s = 'none', w = 0) => `<circle cx="${X(x)}" cy="${Y(0)}" r="${r}" fill="${c}" stroke="${s}" stroke-width="${w}"/>`;
  const T = (x: number, y: number, s: number, t: string, f: string, extra = '') => `<text x="${x}" y="${y}" font-size="${s}" fill="${f}" ${extra}>${t}</text>`;
  let g = '';
  if (style === 1) {
    const paper = '#FFF3D2', ink = '#231A52', red = '#EA3B2C', yel = '#FFC02E';
    g = `<g font-family="URW Gothic" font-weight="700">
      <circle cx="132" cy="132" r="76" fill="${red}"/>${T(132, 172, 112, '3', paper, 'text-anchor="middle"')}${T(228, 122, 44, 'Lap 1', ink)}${T(228, 166, 30, 'of 3', ink, 'font-weight="400"')}
      ${T(1832, 118, 56, '0:41.208', ink, 'text-anchor="end"')}${T(1832, 158, 27, 'Halcyon +0.4', ink, 'text-anchor="end"')}
      <g transform="translate(76 890)"><path d="${path}" fill="none" stroke="${ink}" stroke-width="15" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="${paper}" stroke-width="7" stroke-linejoin="round"/>${dot(233, 7, yel, ink, 3)}${dot(247 + 20, 11, red, ink, 3)}</g>
      ${Array.from({ length: 14 }, (_, i) => `<circle cx="${1476 + i * 27.4}" cy="1008" r="${4 + i * 0.52}" fill="${i > 11 ? 'none' : i > 9 ? red : paper}" ${i > 11 ? `stroke="${paper}" stroke-width="2.5"` : ''}/>`).join('')}
      ${T(1700, 966, 150, '287', paper, 'text-anchor="end" letter-spacing="-5"')}${T(1712, 966, 30, 'km/h', paper)}<circle cx="1788" cy="886" r="44" fill="${yel}"/>${T(1788, 907, 60, '7', ink, 'text-anchor="middle"')}</g>`;
  } else if (style === 2) {
    const ink = '#2B1B52', wh = '#FFFDF2', yel = '#FFC61F', red = '#F4472F', box = (x: number, y: number, w: number, h: number, f: string) => `<rect x="${x + 7}" y="${y + 7}" width="${w}" height="${h}" fill="${ink}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" stroke="${ink}" stroke-width="4"/>`;
    g = `<g font-family="Liberation Sans Narrow" font-weight="700" font-style="italic">
      ${box(64, 60, 132, 132, yel)}${T(126, 164, 118, '3', ink, 'text-anchor="middle"')}${box(196, 60, 170, 62, wh)}${T(216, 105, 42, 'LAP 1/3', ink)}
      ${box(1556, 60, 300, 78, wh)}${T(1706, 117, 56, '0:41.208', ink, 'text-anchor="middle"')}${box(1616, 138, 240, 46, '#63D3CC')}${T(1736, 171, 30, 'HALCYON +0.4', ink, 'text-anchor="middle"')}
      ${box(64, 868, 322, 152, wh)}<g transform="translate(80 906)"><path d="${path}" fill="none" stroke="${ink}" stroke-width="9" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="#FFD48E" stroke-width="4" stroke-linejoin="round"/>${dot(233, 7, '#2BA6E3', ink, 3)}${dot(267, 10, red, ink, 3)}</g>
      ${box(1500, 880, 356, 124, wh)}${box(1500, 1004, 356, 30, ink)}<rect x="1504" y="1008" width="272" height="22" fill="${red}"/>${T(1700, 984, 118, '287', ink, 'text-anchor="end" letter-spacing="-2"')}${T(1706, 984, 30, 'km/h', ink)}<circle cx="1808" cy="932" r="36" fill="${yel}" stroke="${ink}" stroke-width="4"/>${T(1805, 950, 52, '7', ink, 'text-anchor="middle"')}</g>`;
  } else {
    const w = '#FFFFFF', red = '#FF3B28', lab = 'font-size="20" font-weight="400"';
    g = `<g font-family="Nimbus Sans" font-weight="400" style="filter:drop-shadow(0 1px 10px rgba(30,24,60,.45))">
      ${T(72, 168, 132, '3', w, 'font-weight="700" letter-spacing="-6"')}${T(152, 108, 26, 'of 8', w)}${T(152, 166, 26, 'Lap 1 of 3', w)}<rect x="72" y="194" width="236" height="3" fill="${w}" opacity=".45"/><rect x="72" y="194" width="58" height="3" fill="${red}"/>
      ${T(1848, 124, 60, '0:41.208', w, 'text-anchor="end" letter-spacing="-1"')}${T(1848, 164, 26, 'Halcyon +0.4', w, 'text-anchor="end"')}
      <g transform="translate(72 896)"><path d="${path}" fill="none" stroke="${w}" stroke-width="3.5" stroke-linejoin="round"/>${dot(233, 6, w)}${dot(267, 9, red, w, 3)}</g>
      ${T(1752, 990, 128, '287', w, 'text-anchor="end" letter-spacing="-5" font-weight="700"')}${T(1764, 990, 26, 'km/h', w)}${T(1764, 938, 60, '7', red, 'font-weight="700"')}
      <rect x="1536" y="1014" width="312" height="4" fill="${w}" opacity=".45"/><rect x="1536" y="1012" width="258" height="8" fill="${w}"/><rect x="1770" y="1012" width="24" height="8" fill="${red}"/></g>`; void lab;
  }
  el.innerHTML = `<svg viewBox="0 0 1920 1080" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${g}</svg>`;
}
