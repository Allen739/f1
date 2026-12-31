/**
 * The icon set. Every icon is drawn on a 24 grid with one line weight, flat ends and rounded corners, the same rules as
 * the letters. `.t` marks the part that carries a tint, `.f` a solid part. They take their colour from the text around them.
 */
const sun = (x: number, y: number, r: number, rays: number[]) =>
  `<circle class="t" cx="${x}" cy="${y}" r="${r}"/>${rays
    .map((a) => {
      const c = Math.cos((a * Math.PI) / 180),
        s = Math.sin((a * Math.PI) / 180),
        p = (k: number) => `${(x + c * k).toFixed(2)} ${(y + s * k).toFixed(2)}`;
      return `<path d="M${p(r + 2)}L${p(r + 4)}"/>`;
    })
    .join('')}`;
const cloud =
  '<path class="t" d="M7.4 14.5a3.9 3.9 0 0 1-.4-7.78A5.2 5.2 0 0 1 16.9 6.2a4.2 4.2 0 0 1-.3 8.3z"/>';
const rain = (xs: number[]) => xs.map((x) => `<path d="M${x} 17.2l-1.1 3.6"/>`).join('');
const horizon = '<path d="M2.5 18.5h19"/>';

const DRAWN = {
  // ---- places to go
  season:
    '<path class="t" d="M7 3.75h10v6.5a5 5 0 0 1-10 0z"/><path d="M7 5.5H3.75v1.75A3.5 3.5 0 0 0 7.2 10.75M17 5.5h3.25v1.75a3.5 3.5 0 0 1-3.45 3.5M12 15.25V18M7.75 20.25v-.5A1.75 1.75 0 0 1 9.5 18h5a1.75 1.75 0 0 1 1.75 1.75v.5z"/>',
  race: '<path d="M6.9 3L3.6 21.5M6.7 4.25h13.9l-1.75 9.9H4.95"/><path class="f" d="M6.7 4.25h4.63l-.58 3.3H6.12zM15.97 4.25h4.63l-.58 3.3h-4.63zM10.75 7.55h4.64l-.59 3.3h-4.63zM5.54 10.85h4.63l-.58 3.3H4.95zM14.8 10.85h4.64l-.59 3.3h-4.63z"/>',
  trial:
    '<circle cx="12" cy="13.75" r="7.5"/><path class="f t2" d="M12 13.75V8.5a5.25 5.25 0 0 1 5.25 5.25z"/><path d="M9.75 2.75h4.5M12 2.75v3.5M17.6 6.6l1.4 1.4"/>',
  garage:
    '<path d="M3.5 20.25V9.5L12 4l8.5 5.5v10.75"/><path class="t" d="M7 20.25V12h10v8.25"/><path d="M7 14.75h10M7 17.5h10"/>',
  look: '<path d="M2.75 12C5 7.9 8.2 5.75 12 5.75S19 7.9 21.25 12C19 16.1 15.8 18.25 12 18.25S5 16.1 2.75 12z"/><circle class="t" cx="12" cy="12" r="3.25"/>',
  options:
    '<path d="M3.5 7.25h8M17.5 7.25h3M3.5 16.75h3M12.5 16.75h8"/><circle class="t" cx="14.5" cy="7.25" r="2.75"/><circle class="t" cx="9.5" cy="16.75" r="2.75"/>',
  home: '<path class="t" d="M4 10.75L12 4l8 6.75v7.75a1.75 1.75 0 0 1-1.75 1.75H5.75A1.75 1.75 0 0 1 4 18.5z"/><path d="M9.5 20.25v-5.5h5v5.5"/>',
  leave:
    '<path d="M10.25 3.75H6A1.75 1.75 0 0 0 4.25 5.5v13A1.75 1.75 0 0 0 6 20.25h4.25M9.5 12h11M16.25 7.5l4.5 4.5-4.5 4.5"/>',
  resume: '<path class="t" d="M6.75 4.5L19.25 12 6.75 19.5z"/>',
  pause: '<path class="t" d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/>',
  restart: '<path d="M18.6 8.25A7.75 7.75 0 1 0 19.75 12.5"/><path d="M19.25 3.75v4.75H14.5"/>',
  // ---- parts of the car
  power:
    '<path class="t" d="M7.25 3.5h9.5v7.25h-9.5z"/><path d="M7.25 6.25h9.5M10.75 10.75L9.6 16.25M13.25 10.75l1.15 5.5"/><circle cx="12" cy="18" r="2.75"/><circle class="f" cx="12" cy="7.9" r=".9"/>',
  aero: '<path class="t" d="M3.25 13.2c.9-3.2 4.6-5.3 8.9-4.9 3.5.3 6.4 2.2 8.6 5.2-4.8-.3-9.8 1.9-13.9 1.9-2.4 0-3.9-.8-3.6-2.2z"/><path d="M3.5 6.4c4.7-2.3 10.7-2.2 15.4.6M5.5 19.25c4.6.6 9.3-.1 13.9-1.9"/>',
  grip: '<path d="M7.5 3.75h9M7.5 20.25h9M12 3.75v1.9M12 18.35v1.9"/><path d="M12 5.65l4 1.5-8 2.45 8 2.4-8 2.4 8 2.45-4 1.5"/>',
  battery:
    '<rect class="t" x="2.75" y="7" width="15.75" height="10" rx="2"/><path d="M21.25 10.25v3.5"/><path class="f" d="M11.9 8.6l-4 4.1h2.7l-1.2 2.8 4-4.1h-2.7z"/>',
  armour:
    '<path d="M12 3.25l7.5 2.5v6.1c0 4.4-3.1 7.3-7.5 8.9-4.4-1.6-7.5-4.5-7.5-8.9v-6.1z"/><path class="f t2" d="M12 5.6l5.3 1.75v4.5c0 3-2 5.1-5.3 6.5z"/>',
  paint:
    '<path d="M12 3.25c3.4 3.7 6.25 7.2 6.25 10.5a6.25 6.25 0 0 1-12.5 0c0-3.3 2.85-6.8 6.25-10.5z"/><path class="f t2" d="M7.9 13.6h8.2a4.1 4.1 0 0 1-8.2 0z"/>',
  // ---- setting up a race
  laps: '<path d="M8 5.75h8a5.25 5.25 0 0 1 0 12.5H8a5.25 5.25 0 0 1-3.9-8.75"/><path d="M8.6 2.75L5.5 5.75l3.1 3"/>',
  slot: '<path d="M3.75 12.25v-8h6.5v8M13.75 19.75v-8h6.5v8"/><path class="f t2" d="M5.75 6.25h2.5v6h-2.5zM15.75 13.75h2.5v6h-2.5z"/>',
  rivals:
    '<path d="M20.25 15.25v2.5A1.75 1.75 0 0 1 18.5 19.5h-5.6a2 2 0 0 1-1.75-1l-1.25-2.25H5A1.75 1.75 0 0 1 3.25 14.5 9.25 9.25 0 0 1 12.5 4.5a8 8 0 0 1 7.5 6"/><path class="t" d="M21 10.5h-8.25a2.375 2.375 0 0 0 0 4.75H21z"/>',
  damage:
    '<path class="t" d="M12 3l1.9 5.1L18.7 5.6l-1.9 4.9L21.5 12.9l-5 1.3 1.3 5.3-4.4-3L10.5 21l-1.2-4.9-5 1.2 2.6-4.3L3 9.7l5.1-.3L7.7 4.5l3 3.2z"/>',
  ghost:
    '<path class="t" d="M5 20.25V11a7 7 0 0 1 14 0v9.25l-2.35-1.9-2.3 1.9L12 18.35l-2.35 1.9-2.3-1.9z"/><circle class="f" cx="9.6" cy="11" r="1.15"/><circle class="f" cx="14.4" cy="11" r="1.15"/>',
  day: `${sun(12, 9.75, 3, [0, 45, 90, 135, 180, 225, 270, 315])}<path d="M2.5 20.25h19"/>`,
  cycle: `<path class="t" d="M7.5 18.5a4.5 4.5 0 0 1 9 0z"/>${horizon}<path d="M12 3.25v6M9.25 6.75L12 9.5l2.75-2.75M4 12.5l1.5 1.1M20 12.5l-1.5 1.1"/>`,
  dusk: `<path class="t" d="M6.5 14.5a5.5 5.5 0 0 1 11 0z"/><path d="M2.5 14.5h19M5.5 17.5h13M8.5 20.5h7M12 3.5v2.75M4.2 7.2l1.9 1.9M19.8 7.2l-1.9 1.9"/>`,
  night:
    '<path class="t" d="M19.75 14.25A8.25 8.25 0 0 1 9.75 4.25a8.25 8.25 0 1 0 10 10z"/><path d="M16.5 3.5v3.5M14.75 5.25h3.5"/>',
  dry: sun(12, 12, 3.75, [0, 45, 90, 135, 180, 225, 270, 315]),
  changeable: `<path d="M13.5 3.25v1.25M20.1 6l-.9.9M21.75 12.25h-1.25M10.2 7.2a3.75 3.75 0 1 1 7.1 2.3"/><path class="t" d="M6.2 18.5a3.1 3.1 0 0 1-.3-6.18 4.2 4.2 0 0 1 8-.4 3.3 3.3 0 0 1-.2 6.58z"/><path d="M8 20.75l-.4 1.25M12 20.75l-.4 1.25"/>`,
  wet: cloud + rain([8.6, 12.6, 16.6]),
  // ---- driving
  steering:
    '<path d="M8 5h8a4 4 0 0 1 4 4v4.5a5 5 0 0 1-5 5h-1.25l-1-2.75h-1.5l-1 2.75H9a5 5 0 0 1-5-5V9a4 4 0 0 1 4-4z"/><path class="t" d="M9 8.25h6v3.5H9z"/>',
  traction:
    '<rect class="t" x="6" y="3.25" width="12" height="17.5" rx="3"/><path d="M9 7l3 1.75L15 7M9 11.25L12 13l3-1.75M9 15.5l3 1.75 3-1.75"/>',
  brake:
    '<circle cx="11.5" cy="12" r="7.75"/><circle cx="11.5" cy="12" r="2.25"/><path class="f" d="M17.4 5.3a9.9 9.9 0 0 1 0 13.4l-2.6-2.4a6.3 6.3 0 0 0 0-8.6z"/>',
  gears:
    '<path d="M5.5 6.75v10.5M12 6.75v10.5M18.5 6.75V12M5.5 12h13"/><circle class="t" cx="5.5" cy="5" r="1.75"/><circle class="t" cx="12" cy="5" r="1.75"/><circle class="t" cx="18.5" cy="5" r="1.75"/><circle class="t" cx="5.5" cy="19" r="1.75"/><circle class="t" cx="12" cy="19" r="1.75"/>',
  response:
    '<path d="M4.25 16.75a7.9 7.9 0 0 1 15.5 0"/><path d="M1.9 13.5l2.25 3.5 3.4-2.3M22.1 13.5L19.85 17l-3.4-2.3"/><path d="M12 13.5v5.25"/>',
  camera:
    '<rect class="t" x="2.75" y="6.5" width="12.5" height="11" rx="2"/><path d="M15.25 10.75l6-3.25v9l-6-3.25"/>',
  stick:
    '<circle cx="12" cy="12" r="8.75" stroke-dasharray="3.44 2.06"/><circle class="t" cx="12" cy="12" r="3.5"/>',
  pad: '<path class="t" d="M7.25 6.25h9.5c3 0 4.75 4 4.75 8.5 0 2.2-.9 3.5-2.3 3.5-2.1 0-2.3-3-4.2-3H9c-1.9 0-2.1 3-4.2 3-1.4 0-2.3-1.3-2.3-3.5 0-4.5 1.75-8.5 4.75-8.5z"/><path d="M8.25 8.75v3.5M6.5 10.5H10"/><circle class="f" cx="15" cy="11.5" r=".95"/><circle class="f" cx="17.1" cy="9.5" r=".95"/>',
  // ---- picture and sound
  screen:
    '<rect class="t" x="2.75" y="4.5" width="18.5" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
  view: '<path class="f t2" d="M12 19.25L5.6 9.2a13.5 13.5 0 0 1 12.8 0z"/><path d="M12 20L2.75 5.5M12 20l9.25-14.5M5.6 9.2a13.5 13.5 0 0 1 12.8 0"/>',
  meter:
    '<path d="M5 18.5a8.75 8.75 0 1 1 14 0"/><path d="M12 13.25l3.75-4.5"/><circle class="t" cx="12" cy="13.25" r="1.75"/><path d="M5.5 13.25h1.25M12 6.75v1.25M17.25 13.25h1.25"/>',
  volume:
    '<path class="t" d="M3.25 9h3.5l5-4.25v14.5l-5-4.25h-3.5z"/><path d="M15 9.25a4 4 0 0 1 0 5.5M17.75 6.5a7.8 7.8 0 0 1 0 11"/>',
  mute: '<path class="t" d="M3.25 9h3.5l5-4.25v14.5l-5-4.25h-3.5z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
  effects: '<path d="M3.75 10.25v3.5M7.85 7.25v9.5M11.95 9.5v5M16.05 4.25v15.5M20.25 9v6"/>',
  // ---- facts
  route:
    '<path d="M6 17.5V8.75a3.25 3.25 0 0 1 6.5 0v6.5a2.875 2.875 0 0 0 5.75 0V8"/><circle class="t" cx="6" cy="19.25" r="1.75"/><circle class="t" cx="18.25" cy="6" r="1.75"/>',
  corner: '<path d="M6 20.5V12a5 5 0 0 1 5-5h8.25"/><path d="M15.75 3.25L19.5 7l-3.75 3.75"/>',
  hairpin: '<path d="M7 20.5V9a5 5 0 0 1 10 0v7.5"/><path d="M13.5 13.25L17 16.75l3.5-3.5"/>',
  climb:
    '<path class="t" d="M2.75 19.5L9.25 7l4 7 2.25-3.25 5.75 8.75z"/><path d="M15 3.75h4.25V8M19 4l-4.25 4.25"/>',
  podium:
    '<path class="t" d="M8.75 7h6.5v13.25h-6.5z"/><path d="M8.75 11.5h-6v8.75h18.5v-6h-6M11.25 10.25L12 9.7v3.55"/>',
  grid: '<path d="M3.75 8.5V4.25h6.5V8.5M13.75 14V9.75h6.5V14M3.75 19.75V15.5h6.5v4.25"/>',
  coin: '<circle class="t" cx="12" cy="12" r="8.75"/><path d="M11 8l-1.7 8M14.7 8L13 16"/>',
  repair:
    '<path class="t" d="M20.3 7.1a5.1 5.1 0 0 1-6.7 5.8l-6.9 6.9a2 2 0 0 1-2.85-2.85l6.9-6.9a5.1 5.1 0 0 1 5.9-6.65L13.5 6.55l.6 3.3 3.3.6z"/>',
  lock: '<rect class="t" x="5" y="10.75" width="14" height="9.5" rx="2"/><path d="M8 10.75V7.75a4 4 0 0 1 8 0v3M12 14.25v2.5"/>',
  tow: '<path d="M2.75 8.25h11a2.5 2.5 0 1 0-2.4-3.2M2.75 12h15.75a2.75 2.75 0 1 1-2.65 3.5M2.75 15.75h7.5a2.25 2.25 0 1 1-2.15 2.9"/>',
  check: '<path d="M4.5 12.75l5 5L19.75 7"/>',
};
export type IconName = keyof typeof DRAWN;
export const ICONS = Object.keys(DRAWN) as IconName[];
export const icon = (name: IconName, cls = '') =>
  `<svg class="icon${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${DRAWN[name]}</svg>`;

/** The Aftergrid mark: an A at the lettering's lean, its right leg broken into the boxes of a starting grid. */
const A = 'M0 22L11 0H20.5L21.6 6.2H15.3L7.2 22zM12.6 8.7H22.05L23 14.1H9.8zM16.7 16.6H23.45L24.4 22H17.35z';
export const mark = () => `<svg class="mark" viewBox="0 0 24.4 22" aria-hidden="true"><path d="${A}"/></svg>`;
/** The arrow either side of a value that can be changed. */
export const chevron = (dir: -1 | 1) =>
  `<svg class="chev" data-d="${dir}" viewBox="0 0 24 24" aria-hidden="true"><path d="${dir < 0 ? 'M14.5 6L8.5 12l6 6' : 'M9.5 6l6 6-6 6'}"/></svg>`;

/** One emblem per team, in team order: yours, then a star, a ring, a fin, a feather, a fold, a castle and a moon. */
const EMBLEMS = [
  A,
  'M12 1.5l2.8 7.7L22.5 12l-7.7 2.8L12 22.5l-2.8-7.7L1.5 12l7.7-2.8z',
  'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm0 5.2a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6z',
  'M2 20C5 10.5 11.5 4 21.5 3c-3.2 4.5-3.8 10-1 17z',
  'M21.5 2.5C11.5 2.5 5 8 4.6 15.5L2 21.5h3l1.8-3.9 7.8-8.2-6 9C16.5 17.5 21.5 12 21.5 2.5z',
  'M4.5 3h15.5l-4.5 6.5H4.5zM19.5 21H4l4.5-6.5h11zM8 10.5h8v3H8z',
  'M4.5 2.5H8.5v3h2v-3h3v3h2v-3h4V9L17 11v6.5l2.5 1.5v2.5h-15V19L7 17.5V11L4.5 9z',
  'M15.5 2.5a10 10 0 1 0 6.7 12.7A8 8 0 0 1 15.5 2.5zM18.8 5.5l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1z',
];
/** A team's plate: its emblem in its second colour on its first, leaning like the lettering. */
export const badge = (team: number, c: readonly [string, string, string]) =>
  `<svg class="badge" viewBox="0 0 40 28" aria-hidden="true"><path style="fill:${c[0]}" d="M5.8 .5H39.4L34.2 27.5H.6z"/><path class="rim" d="M5.8 .5H39.4L34.2 27.5H.6z"/><path style="fill:${c[1]}" fill-rule="evenodd" transform="translate(10.2 4.2) scale(.82)" d="${EMBLEMS[team]}"/></svg>`;

const ARROWS: Record<string, string> = {
  '↑': 'M12 19V5.5M6 11.5l6-6 6 6',
  '↓': 'M12 5v13.5M6 12.5l6 6 6-6',
  '←': 'M19 12H5.5M11.5 6l-6 6 6 6',
  '→': 'M5 12h13.5M12.5 6l6 6-6 6',
  Enter: 'M19.5 5.5v5a3 3 0 0 1-3 3H5.5M10 9l-4.5 4.5L10 18',
};
/** A key on the keyboard. Arrows and Enter are drawn, everything else is lettered. */
export const keycap = (k: string) =>
  `<kbd${ARROWS[k] ? ` class="pic" aria-label="${k}"` : ''}>${ARROWS[k] ? `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ARROWS[k]}"/></svg>` : k}</kbd>`;
/** A gamepad button by its standard number, drawn as the thing your thumb is on. */
export function padcap(i: number) {
  const name =
    [
      'A',
      'B',
      'X',
      'Y',
      'LB',
      'RB',
      'LT',
      'RT',
      'Back',
      'Start',
      'L3',
      'R3',
      'Up',
      'Down',
      'Left',
      'Right',
      'Home',
    ][i] ?? '';
  if (i < 4) return `<kbd class="round" data-b="${name}">${name}</kbd>`;
  if (i >= 12 && i < 16) {
    const arm = ['M9 9V3h6v6z', 'M9 15v6h6v-6z', 'M9 9H3v6h6z', 'M15 9h6v6h-6z'][i - 12];
    return `<kbd class="bare" aria-label="D-pad ${name.toLowerCase()}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path class="t" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/><path class="f" d="${arm}"/></svg></kbd>`;
  }
  return `<kbd class="${i === 4 || i === 6 ? 'left' : i === 5 || i === 7 ? 'right' : i === 10 || i === 11 ? 'stick' : ''}">${name}</kbd>`;
}
