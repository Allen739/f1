import { Circuit } from '../track/circuit.ts';
import { TEAMS } from '../rivals/teams.ts';

/** Drawings for the menus, made from the same data the game races on. Every function returns SVG or HTML text. */
export const esc = (s: string) => s.replace(/[<&"]/g, (c) => (c === '<' ? '&lt;' : c === '&' ? '&amp;' : '&quot;'));

export type CircuitFacts = { path: string; box: string; start: [number, number, number]; km: string; corners: number; climb: number; names: { name: string; x: number; y: number }[] };
const facts = new Map<string, CircuitFacts>();
/** A circuit's outline and headline figures. Worked out once per circuit and kept. */
export function circuitFacts(id: string): CircuitFacts {
  const seen = facts.get(id); if (seen) return seen;
  const c = new Circuit(4, id), x0 = Math.min(...c.x), y1 = Math.max(...c.y), k = 1000 / Math.max(Math.max(...c.x) - x0, 1.35 * (y1 - Math.min(...c.y)));
  const X = (x: number) => (x - x0) * k, Y = (y: number) => (y1 - y) * k; let path = ''; for (let i = 0; i < c.n; i += 2) path += `${i ? 'L' : 'M'}${X(c.x[i]).toFixed(1)} ${Y(c.y[i]).toFixed(1)}`; path += 'Z';
  const w = X(Math.max(...c.x)), h = Y(Math.min(...c.y)), P = 34;
  const out = {
    path, box: `${-P} ${-P} ${(w + P * 2).toFixed(0)} ${(h + P * 2).toFixed(0)}`, start: [X(c.x[0]), Y(c.y[0]), (Math.atan2(-c.ty[0], c.tx[0]) * 180) / Math.PI] as [number, number, number],
    km: (c.length / 1000).toFixed(2), corners: c.venue.corners.length, climb: Math.round(Math.max(...c.h) - Math.min(...c.h)),
    names: c.names.map((n) => { const p = c.point(n.s, 0); return { name: n.name, x: X(p.x), y: Y(p.y) }; }),
  };
  facts.set(id, out); return out;
}
/** The circuit as a painted line. `trace` fills it by a share, for loading; `lap` sends a car round it. */
export function courseMap(id: string, name: string, { lap = false, trace }: { lap?: boolean; trace?: number } = {}) {
  const f = circuitFacts(id), [sx, sy, a] = f.start;
  return `<svg class="map" viewBox="${f.box}" role="img" aria-label="Map of ${esc(name)}"><path class="under" d="${f.path}"/><path class="line" d="${f.path}"${trace === undefined ? '' : ` pathLength="1" stroke-dasharray="${Math.max(0.0001, trace)} 1"`}/>
    <path class="start" d="M0 -26V26" transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${a.toFixed(1)})"/>${lap ? `<circle class="runner" r="17"><animateMotion dur="14s" repeatCount="indefinite" path="${f.path}"/></circle>` : ''}</svg>`;
}

/** A formula car from above, nose to the right, in a 200 by 80 box. Parts carry classes so damage can tint them. */
export function carTop(a: string, b: string, c: string, extra = '') {
  const wheel = (x: number, y: number, w: number, h: number, k: string) => `<rect class="wheel ${k}" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`;
  return `<g class="car-top" ${extra}><g class="arms"><path d="M150 40L158 13M150 40L158 67M146 32L158 13M146 48L158 67M34 40L30 13M34 40L30 67"/></g>
    ${wheel(145, 3, 26, 14, 'fl')}${wheel(145, 63, 26, 14, 'fr')}${wheel(16, 1, 30, 18, 'rl')}${wheel(16, 61, 30, 18, 'rr')}
    <path class="floor" d="M44 22L112 17L124 30V50L112 63L44 58Z"/>
    <path class="p-body" fill="${a}" d="M22 35L52 30L64 20L104 19L116 31L150 33.5L183 37V43L150 46.5L116 49L104 61L64 60L52 50L22 45Z"/>
    <path class="p-cover" fill="${b}" d="M20 37.5L58 34L92 35.5V44.5L58 46L20 42.5Z"/><path fill="${c}" d="M66 21L88 20.5L84 27L68 29ZM66 59L88 59.5L84 53L68 51Z"/>
    <path class="p-nose" fill="${b}" d="M156 36L188 37.5V42.5L156 44Z"/><ellipse class="seat" cx="102" cy="40" rx="13" ry="7"/><circle fill="${c}" cx="100" cy="40" r="4.6"/><path class="halo" d="M90 32.5C108 31 116 36 119 40C116 44 108 49 90 47.5"/>
    <path class="p-wingl" fill="${a}" d="M176 8L190 10L193 39H180L174 24Z"/><path class="p-wingr" fill="${a}" d="M176 72L190 70L193 41H180L174 56Z"/><path class="p-wingl tip" fill="${b}" d="M170 6H192V9.5H170Z"/><path class="p-wingr tip" fill="${b}" d="M170 70.5H192V74H170Z"/>
    <path class="p-rear" fill="${a}" d="M4 20H16V60H4Z"/><path class="p-rear tip" fill="${b}" d="M2 17H22V21H2ZM2 59H22V63H2Z"/></g>`;
}

export const LIVERY = (paint: [string, string, string], liveries: [string, string, string][]) => (team: number) => (team === 0 ? paint : liveries[team]);
/** The starting grid from above, front row on the right, with your car in the slot you picked. */
export function gridArt(slot: number, order: number[], colours: (team: number) => [string, string, string]) {
  const W = 1120, H = 330, cell = (i: number) => ({ x: W - 256 - i * 104, y: i % 2 ? 196 : 54 });
  const others = order.filter((t) => t !== 0); let next = 0;
  const cars = Array.from({ length: 8 }, (_, i) => {
    const { x, y } = cell(i), mine = i === slot - 1, team = mine ? 0 : others[next++], [a, b, c] = colours(team);
    return `<g class="box${mine ? ' mine' : ''}" data-k="slotpick" data-v="${i + 1}" transform="translate(${x} ${y})"><rect class="hit" x="-5" y="-13" width="206" height="128"/>
      <path class="painted" d="M150 -6H198V86H150"/><g transform="translate(2 0)">${carTop(a, b, c)}</g><text class="n" x="0" y="106">${i + 1}</text><text x="26" y="106">${mine ? 'You' : esc(TEAMS[team].name)}</text></g>`;
  }).join('');
  const checks = Array.from({ length: 22 }, (_, i) => `<rect x="${W - 32 + (i % 2) * 15}" y="${i * 15}" width="15" height="15"/>`).join('');
  return `<svg class="grid-art" viewBox="0 0 ${W} ${H}" role="img" aria-label="Starting grid. You start ${slot} of 8."><g class="checks">${checks}</g>${cars}</svg>`;
}
/** Condition of the car, corner by corner, for the pause screen. */
export function damageArt(colours: [string, string, string], wings: ArrayLike<number>, engine: number) {
  const level = (v: number) => (v > 0.7 ? 'gone' : v > 0.12 ? 'hurt' : 'fine');
  return `<svg class="damage-art" viewBox="0 -4 200 88" role="img" aria-label="Front damage ${Math.round(Math.max(wings[0], wings[1]) * 100)} percent, rear damage ${Math.round(Math.max(wings[2], wings[3]) * 100)} percent">${carTop(...colours, `data-wl="${level(wings[0])}" data-wr="${level(wings[1])}" data-rear="${level(Math.max(wings[2], wings[3]))}" data-engine="${level(engine)}"`)}</svg>`;
}
