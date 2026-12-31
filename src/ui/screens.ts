import type { Aids } from '../physics/car.ts';
import {
  nextCost,
  specFor,
  UPGRADE_KEYS,
  UPGRADE_STEPS,
  UPGRADES,
  type UpgradeKey,
} from '../physics/upgrades.ts';
import { PRIZE, PRIZE_SCALE, type Career, type Reward, type Standing } from '../race/career.ts';
import {
  COMPANIES,
  DAMAGES,
  DIFFICULTIES,
  LAPS,
  LIGHTS,
  WEATHERS,
  type Company,
  type Damage,
  type Difficulty,
  type Light,
  type Weather,
} from '../race/options.ts';
import { PAINTS, paintOpen } from '../race/paints.ts';
import { CALENDAR, UNQUALIFIED_SLOT } from '../race/season.ts';
import { formatTime, type QualifyingTime, type Result } from '../race/session.ts';
import { venueById, VENUES } from '../track/venues.ts';
import { figures } from '../physics/figures.ts';
import {
  circuitFacts,
  courseMap,
  damageArt,
  esc,
  gridArt,
  outline,
  speedKey,
  speedTrace,
  telemetry,
} from './art.ts';
import { badge, chevron, icon, keycap, mark, padcap, type IconName } from './icons.ts';
import { PAD_ACTIONS, type PadBindings, type Settings } from './settings.ts';

/** Everything the menus can show. The game fills one of these in; the screens only turn it into a page. */
export type Purpose = 'race' | 'trial' | 'look';
export type Tab = 'driving' | 'controls' | 'picture' | 'sound';
export type RunState = {
  kind: Purpose | 'qualify';
  season: boolean;
  venue: string;
  laps: number;
  lap: number;
  position: number;
  order: { team: number; name: string; colour: string; isPlayer: boolean; gap: string }[];
  wings: ArrayLike<number>;
  engine: number;
  faults: string[];
  clock: string;
};
export type MenuModel = {
  settings: Settings;
  career: Career;
  standings: Standing[];
  purpose: Purpose;
  pick: string;
  tab: Tab;
  part: UpgradeKey | 'paint';
  bests: Record<string, string | null>;
  backend: string;
  device: 'keys' | 'pad' | 'touch';
  capturing: keyof PadBindings | null;
  colours: (team: number) => [string, string, string];
  paint: string;
  run: RunState | null;
  results: Result[];
  reward: Reward | null;
  sheet: QualifyingTime[] | null;
  shot: { index: number; name: string; note: string; total: number };
  confirm: string | null;
};
export type Page = {
  wall: string;
  view?: string;
  /** Picture behind everything; none leaves the 3D world showing. */ photo?: string;
  label: string;
  first?: string;
  wide?: boolean;
};

export const money = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const LIGHT_NAMES: Record<Light, string> = {
  Cycle: 'Sunset into night',
  Day: 'Clear day',
  Sunset: 'Dusk',
  Night: 'Night',
};
const LIGHT_ICON: Record<Light, IconName> = { Cycle: 'cycle', Day: 'day', Sunset: 'dusk', Night: 'night' };
const LIGHT_ABOUT: Record<Light, string> = {
  Cycle: 'The sun goes down as you race. The last lap is under the lamps.',
  Day: 'High sun and a clear blue sky all race.',
  Sunset: 'Pink sky, first lamps coming on.',
  Night: 'Floodlights, lit windows and dark water.',
};
export const WEATHER_NAMES: Record<Weather, string> = {
  Dry: 'Dry',
  Changeable: 'Rain on the way',
  Wet: 'Wet',
};
const WEATHER_ICON: Record<Weather, IconName> = { Dry: 'dry', Changeable: 'changeable', Wet: 'wet' };
const WEATHER_ABOUT: Record<Weather, string> = {
  Dry: 'Full grip everywhere.',
  Changeable: 'Starts dry. The road is soaked by two thirds distance.',
  Wet: 'A fifth less grip, and painted kerbs are worse. Brake early.',
};
const RIVAL_ABOUT: Record<Difficulty, string> = {
  Club: 'Friendly pace. A tidy lap keeps you with them. Prize money is 30% lower.',
  Pro: 'Quick and clean. You need good laps to win.',
  Elite: 'They give nothing away. Prize money is 40% higher.',
};
const DAMAGE_ABOUT: Record<Damage, string> = {
  Full: 'Wings, bodywork and engine can all break.',
  Light: 'Knocks count for less than half.',
  Off: 'Nothing on your car or theirs can break.',
};
const COMPANY_ABOUT: Record<Company, string> = {
  Ghost: 'Your best lap drives round with you. You need one lap on the board first.',
  'Practice car': 'A quick car to follow, tow behind and learn from.',
  Nobody: 'The circuit to yourself.',
};
const VENUE_ABOUT: Record<string, string> = {
  'port-maren':
    'Along the quay, through the tunnel, round the lighthouse and up into the old town. The walls are close all the way.',
  'estadio-sol': 'A short, busy lap around the national stadium. The pack never gets far apart.',
  'pinar-airfield': 'Wide runways, then a cliff road. The fastest circuit of the three.',
};
const PICTURE = (id: string) => `circuits/${id}.webp`;

// ---- controls. data-k is what the control does, data-about is the sentence shown while it is selected.
type ItemOptions = {
  icon?: IconName;
  /** A drawing in place of an icon. */ art?: string;
  detail?: string;
  /** Small icon in front of the detail. */ sign?: IconName;
  about?: string;
  go?: boolean;
  off?: boolean;
  sure?: boolean;
  small?: boolean;
  label?: string;
  extra?: string;
};
const attrs = (k: string, about = '', label = '') =>
  `data-k="${k}"${about ? ` data-about="${esc(about)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}`;
const item = (k: string, name: string, o: ItemOptions = {}) =>
  `<button class="item${o.go ? ' go' : ''}${o.small ? ' small' : ''}${o.sure ? ' sure' : ''}" ${attrs(k, o.about, o.label)}${o.off ? ' aria-disabled="true"' : ''}>${o.art ?? icon(o.icon ?? 'check')}<b>${esc(name)}</b>${o.extra ?? ''}${o.detail ? `<span>${o.sign ? icon(o.sign) : ''}${esc(o.detail)}</span>` : ''}</button>`;
type PickOptions = {
  about?: string;
  /** Position among the choices, drawn as a row of marks. */ at?: number;
  of?: number;
  /** A bar instead of marks, 0 to 1. */ level?: number;
  value?: string;
  sign?: IconName;
};
/** A setting with a value that left and right change. The arrows never move, however long the value is. */
const pick = (k: string, sign: IconName, name: string, value: string, o: PickOptions = {}) => {
  const lo = o.level !== undefined && o.level < 0.001,
    hi = o.level !== undefined && o.level > 0.999;
  const inside =
    o.level !== undefined
      ? `<u style="--v:${(o.level * 100).toFixed(1)}%"><i></i></u><em>${esc(value)}</em>`
      : `${o.value ?? `<em>${o.sign ? icon(o.sign) : ''}${esc(value)}</em>`}${o.of ? `<s class="marks" aria-hidden="true">${Array.from({ length: o.of }, (_, i) => `<i${i === o.at ? ' class="on"' : ''}></i>`).join('')}</s>` : ''}`;
  return `<button class="pick" ${attrs(k, o.about, `${name}: ${value}. Left and right change it.`)} data-lr>${icon(sign)}<b>${esc(name)}</b><span class="val${o.level !== undefined ? ' level' : ''}"><i data-d="-1"${lo ? ' class="end"' : ''} aria-hidden="true">${chevron(-1)}</i><span class="now">${inside}</span><i data-d="1"${hi ? ' class="end"' : ''} aria-hidden="true">${chevron(1)}</i></span></button>`;
};
const choice = <V extends string | number>(
  k: string,
  sign: IconName,
  name: string,
  all: readonly V[],
  now: V,
  text: (v: V) => string,
  about: string,
) => pick(k, sign, name, text(now), { about, at: all.indexOf(now), of: all.length });
/** A setting that is only on or off. */
const toggle = (k: string, sign: IconName, name: string, on: boolean, about: string) =>
  `<button class="pick" ${attrs(k, about, `${name}: ${on ? 'on' : 'off'}. Left and right change it.`)} data-lr>${icon(sign)}<b>${esc(name)}</b><span class="val flip"><em>${on ? 'On' : 'Off'}</em><s class="switch${on ? ' on' : ''}" aria-hidden="true"><i></i></s></span></button>`;
const list = (...items: string[]) =>
  `<div class="list"><div class="cursor" aria-hidden="true"><i></i></div>${items.join('')}</div>`;
const title = (t: string, sub = '', extra = '') =>
  `<div class="head"><h1 id="menu-title">${esc(t)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${extra}</div>`;
/** Short facts in a row, each behind its icon. */
const facts = (list: [IconName, string][]) =>
  `<ul class="facts">${list.map(([i, t]) => `<li>${icon(i)}${esc(t)}</li>`).join('')}</ul>`;
const conditions = (r: { laps: number; light: Light; weather: Weather }) =>
  facts([
    ['laps', plural(r.laps, 'lap')],
    [LIGHT_ICON[r.light], LIGHT_NAMES[r.light]],
    [WEATHER_ICON[r.weather], WEATHER_NAMES[r.weather]],
  ]);
/** One measured figure in the strip along the bottom. */
const cell = (sign: IconName, name: string, big: string, unit = '', extra = '') =>
  `<section class="cell"><h2>${icon(sign)}${esc(name)}</h2><p class="big">${esc(big)}${unit ? `<small>${esc(unit)}</small>` : ''}</p>${extra}</section>`;
const block = (sign: IconName, name: string, body: string, cls = '') =>
  `<section class="cell${cls ? ` ${cls}` : ''}"><h2>${icon(sign)}${esc(name)}</h2>${body}</section>`;
const deck = (...cells: string[]) => `<div class="deck">${cells.join('')}</div>`;
type RowLine = { lead?: string; name: string; value: string; faint?: boolean; me?: boolean };
const rows = (list: RowLine[]) =>
  `<dl class="rows">${list.map((r) => `<div class="${r.faint ? 'faint' : ''}${r.me ? ' me' : ''}"><dt>${r.lead ?? ''}${esc(r.name)}</dt><dd>${esc(r.value)}</dd></div>`).join('')}</dl>`;
const minutes = (s: number) => (s < 90 ? `${Math.round(s / 5) * 5} s` : `${Math.round(s / 60)} min`);
const team = (m: MenuModel, t: number) => badge(t, m.colours(t));
const credits = (m: MenuModel) => ({ detail: money(m.career.credits), sign: 'coin' as const });

function homeDeck(m: MenuModel) {
  const c = m.career,
    round = CALENDAR[c.round],
    at = m.standings.findIndex((r) => r.isPlayer),
    from = Math.max(0, Math.min(at - 1, m.standings.length - 4)),
    near = m.standings.slice(from, from + 4);
  return deck(
    round
      ? block(
          'race',
          'Next round',
          `<p class="big">${esc(venueById(round.venue).name)}</p>${conditions(round)}${outline(round.venue)}`,
          'next-round',
        )
      : cell('season', 'Season over', `Season ${c.season}`),
    block(
      'podium',
      'Championship',
      rows(
        near.map((r) => ({
          lead: `<s class="n">${r.place}</s>${team(m, r.team)}`,
          name: r.name,
          value: plural(r.points, 'point'),
          me: r.isPlayer,
        })),
      ),
    ),
    block(
      'trial',
      'Your best laps',
      rows(
        VENUES.map((v) => ({
          lead: outline(v.id),
          name: v.name,
          value: m.bests[v.id] ?? 'No time',
          faint: !m.bests[v.id],
        })),
      ),
      'bests',
    ),
  );
}
function home(m: MenuModel): Page {
  const c = m.career,
    round = CALENDAR[c.round],
    best = m.bests[m.pick];
  return {
    label: 'Aftergrid main menu',
    first: 'go:season',
    view: homeDeck(m),
    wall: `${title('Aftergrid')}${list(
      item('go:season', 'Season', {
        icon: 'season',
        detail: round ? `Round ${c.round + 1} of ${CALENDAR.length}` : 'Final table',
        about: 'Six rounds against seven rivals. Qualify, race, and spend the winnings on your car.',
      }),
      item('go:race', 'Single race', {
        icon: 'race',
        detail: venueById(m.pick).name,
        about: 'Any circuit, any weather, any grid slot. Pays prize money, but no season points.',
      }),
      item('go:trial', 'Time trial', {
        icon: 'trial',
        detail: best ?? 'No time yet',
        about: 'You against the clock, with the ghost of your best lap for company.',
      }),
      item('go:garage', 'Garage', {
        icon: 'garage',
        ...credits(m),
        about: 'Develop the car with prize money, and choose its paint.',
      }),
      item('go:look', 'Look around', {
        icon: 'look',
        detail: plural(VENUES.length, 'circuit'),
        about: 'See every circuit before you race on it, in any light and weather.',
      }),
      item('go:options', 'Options', { icon: 'options', about: 'Driving help, controls, picture and sound.' }),
    )}`,
  };
}

const driver = (m: MenuModel, r: { team: number; name: string }) => `${team(m, r.team)}${esc(r.name)}`;
function table(
  m: MenuModel,
  name: string,
  sign: IconName,
  heads: string[],
  body: { team: number; name: string; isPlayer: boolean; place: number; cells: string[] }[],
  cls = '',
  quiet = false,
) {
  return `<section class="sheet ${cls}"><h2>${icon(sign)}${esc(name)}</h2><table aria-label="${esc(name)}"><thead${quiet ? ' class="sr"' : ''}><tr>${heads.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}" data-key="${r.team}"><td data-place="${r.place}">${r.place}</td><td>${driver(m, r)}</td>${r.cells.join('')}</tr>`).join('')}</tbody></table></section>`;
}
const td = (text: string, cls = '') => `<td${cls ? ` class="${cls}"` : ''}>${text}</td>`;
function standingsTable(m: MenuModel) {
  const top = Math.max(...m.standings.map((r) => r.points));
  return table(
    m,
    'Season standings',
    'podium',
    ['Place', 'Driver', 'Gap', 'Points'],
    m.standings.map((r) => ({
      ...r,
      cells: [
        td(top && r.points < top ? `−${top - r.points}` : '', 'soft'),
        td(
          `${r.points}<i class="share" style="--v:${top ? ((r.points / top) * 100).toFixed(1) : 0}%"></i>`,
          'points',
        ),
      ],
    })),
    'standings',
  );
}
const roundStrip = (m: MenuModel) => {
  const c = m.career;
  return `<ol class="rounds">${CALENDAR.map((r, i) => `<li class="${i < c.round ? 'done' : i === c.round ? 'next' : ''}">${outline(r.venue)}<b>${esc(venueById(r.venue).name)}</b>${i < c.round ? `<span>${icon('check')}${ordinal(c.finishes[i])}</span>` : `<span title="${esc(`${LIGHT_NAMES[r.light]}, ${WEATHER_NAMES[r.weather].toLowerCase()}`)}">${plural(r.laps, 'lap')}${icon(LIGHT_ICON[r.light])}${r.weather === 'Dry' ? '' : icon(WEATHER_ICON[r.weather])}</span>`}</li>`).join('')}</ol>`;
};
function season(m: MenuModel): Page {
  const c = m.career,
    round = CALENDAR[c.round],
    me = m.standings.find((r) => r.isPlayer)!,
    view = `<div class="stack">${standingsTable(m)}${roundStrip(m)}</div>`;
  if (!round)
    return {
      label: 'Season over',
      first: 'season:next',
      photo: PICTURE(CALENDAR.at(-1)!.venue),
      view,
      wall: `${verdict(me.place === 1 ? 'You are' : 'You finished', me.place === 1 ? 'champion' : ordinal(me.place), `Season ${c.season} is over. You scored ${plural(me.points, 'point')}.`)}${list(item('season:next', `Start season ${c.season + 1}`, { icon: 'season', go: true, about: 'A clean table and the same car. Your rivals arrive a little faster.' }), item('go:garage', 'Garage', { icon: 'garage', ...credits(m), about: 'Spend the winnings before the next season.' }), item('back', 'Main menu', { icon: 'home' }))}`,
    };
  const slot = c.slot || UNQUALIFIED_SLOT;
  return {
    label: `Season ${c.season}, round ${c.round + 1}`,
    first: c.slot ? 'season:race' : 'season:qualify',
    photo: PICTURE(round.venue),
    view,
    wall: `${title(venueById(round.venue).name, `Round ${c.round + 1} of ${CALENDAR.length}, season ${c.season}`, conditions(round))}${list(
      item('season:qualify', c.slot ? 'Qualify again' : 'Qualify', {
        icon: 'trial',
        detail: c.slot ? `${ordinal(c.slot)} on the grid` : 'One flying lap',
        about: c.slot
          ? 'Try for a better slot. You keep the best one.'
          : 'One lap, already at speed when you cross the line. It decides where you start.',
      }),
      item('season:race', 'Race', {
        icon: 'race',
        detail: `Start ${ordinal(slot)}`,
        go: true,
        about: c.slot
          ? `Lights out from ${ordinal(slot)}. Points down to eighth place.`
          : 'Without a qualifying lap you start last.',
      }),
      choice(
        'difficulty',
        'rivals',
        'Rivals',
        DIFFICULTIES,
        m.settings.difficulty,
        (v) => v,
        RIVAL_ABOUT[m.settings.difficulty],
      ),
      choice(
        'damage',
        'damage',
        'Damage',
        DAMAGES,
        m.settings.damage,
        (v) => v,
        DAMAGE_ABOUT[m.settings.damage],
      ),
      item('go:garage', 'Garage', {
        icon: 'garage',
        ...credits(m),
        about: 'Develop the car before the race.',
      }),
    )}`,
  };
}

function circuitView(m: MenuModel) {
  const f = circuitFacts(m.pick),
    v = venueById(m.pick),
    t = telemetry(m.pick),
    line = (sign: IconName, name: string, value: string, faint = false): RowLine => ({
      lead: icon(sign),
      name,
      value,
      faint,
    });
  return `<div class="course" data-key="${m.pick}">${courseMap(m.pick, v.name, { lap: true })}</div><div class="deck" data-key="${m.pick}"><section class="cell wide"><h2>${icon('meter')}Speed around the lap${speedKey(m.pick)}</h2>${speedTrace(m.pick)}</section><section class="cell figures">${rows([line('route', 'Lap', `${f.km} km`), line('corner', 'Corners', String(f.corners)), line('climb', 'Climb', `${f.climb} m`), line('meter', 'Fastest', `${Math.max(...t.speed)} km/h`), line('hairpin', 'Slowest', `${Math.min(...t.speed)} km/h`), line('trial', 'Your best', m.bests[m.pick] ?? 'No time', !m.bests[m.pick])])}</section></div>`;
}
function circuit(m: MenuModel): Page {
  const t = m.purpose === 'race' ? 'Pick a circuit' : m.purpose === 'trial' ? 'Time trial' : 'Look around';
  return {
    label: t,
    first: `pick:${m.pick}`,
    photo: PICTURE(m.pick),
    view: circuitView(m),
    wall: `${title(t, m.purpose === 'look' ? 'Choose what to see.' : m.purpose === 'trial' ? 'Choose where to set a time.' : 'Choose where to race.')}${list(...VENUES.map((v) => item(`pick:${v.id}`, v.name, { art: outline(v.id), about: VENUE_ABOUT[v.id] ?? v.tagline, detail: `${circuitFacts(v.id).km} km` })))}`,
  };
}

function setup(m: MenuModel): Page {
  const s = m.settings,
    v = venueById(m.pick),
    race = m.purpose === 'race';
  const shared = [
    choice(
      'light',
      LIGHT_ICON[s.light],
      'Light',
      LIGHTS,
      s.light,
      (x) => LIGHT_NAMES[x],
      LIGHT_ABOUT[s.light],
    ),
    choice(
      'weather',
      WEATHER_ICON[s.weather],
      'Weather',
      WEATHERS,
      s.weather,
      (x) => WEATHER_NAMES[x],
      WEATHER_ABOUT[s.weather],
    ),
    choice('damage', 'damage', 'Damage', DAMAGES, s.damage, (x) => x, DAMAGE_ABOUT[s.damage]),
  ];
  const lines = race
    ? [
        item('start', 'Start the race', {
          icon: 'race',
          go: true,
          about: `${plural(s.laps, 'lap')} of ${v.name} from ${ordinal(s.slot)}.`,
        }),
        choice(
          'laps',
          'laps',
          'Laps',
          LAPS,
          s.laps,
          String,
          'Longer races give you time to come through the field.',
        ),
        choice(
          'slot',
          'slot',
          'Grid slot',
          [1, 2, 3, 4, 5, 6, 7, 8],
          s.slot,
          ordinal,
          'Where you start. You can also click a slot on the grid.',
        ),
        choice(
          'difficulty',
          'rivals',
          'Rivals',
          DIFFICULTIES,
          s.difficulty,
          (x) => x,
          RIVAL_ABOUT[s.difficulty],
        ),
        ...shared,
      ]
    : [
        item('start', 'Go to the track', {
          icon: 'trial',
          go: true,
          about: m.bests[m.pick] ? `The time to beat is ${m.bests[m.pick]}.` : 'Set your first time here.',
        }),
        choice(
          'company',
          s.company === 'Ghost' ? 'ghost' : s.company === 'Nobody' ? 'route' : 'rivals',
          'With you',
          COMPANIES,
          s.company,
          (x) => x,
          COMPANY_ABOUT[s.company],
        ),
        ...shared,
      ];
  return {
    label: `${v.name} setup`,
    first: 'start',
    photo: PICTURE(m.pick),
    wall: `${title(v.name, race ? 'Set up the race.' : 'Set up the run.')}${list(...lines)}`,
    view: race
      ? `<div class="grid-panel">${gridArt(s.slot, [1, 2, 3, 4, 5, 6, 7], m.paint)}</div>${deck(
          cell(
            'route',
            'Race distance',
            (Number(circuitFacts(m.pick).km) * s.laps).toFixed(1),
            'km',
            `<p class="note">About ${minutes(telemetry(m.pick).time * 1.17 * s.laps)}</p>`,
          ),
          cell(
            'traction',
            'Grip',
            s.weather === 'Wet' ? '80' : '100',
            '%',
            `<p class="note">${s.weather === 'Changeable' ? 'Falls to 80% as the rain arrives' : s.weather === 'Wet' ? 'Standing water off the line' : 'Dry all race'}</p>`,
          ),
          cell(
            'grid',
            'Places to make up',
            String(s.slot - 1),
            '',
            `<p class="note">${s.slot === 1 ? 'Clean air into the first corner' : `${plural(s.slot - 1, 'car')} ahead of you`}</p>`,
          ),
          cell(
            'coin',
            'A win pays',
            money(PRIZE[0] * PRIZE_SCALE[s.difficulty]),
            'credits',
            `<p class="note">Last place pays ${money(PRIZE[PRIZE.length - 1] * PRIZE_SCALE[s.difficulty])}</p>`,
          ),
        )}`
      : circuitView(m),
  };
}

/** What the parts add up to, with the gain the selected step would bring in green. With the paint selected, the colours to choose from sit above it. */
function garageDeck(m: MenuModel) {
  const u = m.career.upgrades,
    now = figures(specFor(u)),
    key = m.part,
    next = key !== 'paint' && u[key] < UPGRADE_STEPS ? figures(specFor({ ...u, [key]: u[key] + 1 })) : now;
  const one = (
    sign: IconName,
    name: string,
    a: number,
    b: number,
    digits: number,
    unit: string,
    lo: number,
    hi: number,
  ) => {
    const d = b - a,
      share = (v: number) => `${Math.round(Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 100)}%`,
      changed = Math.abs(d) > 0.5 * 10 ** -digits;
    return cell(
      sign,
      name,
      a.toFixed(digits),
      unit,
      `<div class="rail" style="--v:${share(a)};--w:${share(Math.max(b, a))}"><i></i><i></i></div><p class="note${changed ? ' up' : ''}">${changed ? `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(digits)} ${unit} next step` : 'No change'}</p>`,
    );
  };
  const paints =
    key === 'paint'
      ? `<div class="paints" data-key="paints">${PAINTS.map((p) => `<button class="${p.id === m.paint ? 'on' : ''}" data-k="wear:${p.id}" tabindex="-1" aria-label="${esc(p.name)}${paintOpen(p, m.career.wins, m.career.titles) ? '' : ', locked'}"><i style="background:linear-gradient(101deg,${p.colours[0]} 0 56%,${p.colours[1]} 56% 80%,${p.colours[2]} 80%)"></i>${paintOpen(p, m.career.wins, m.career.titles) ? '' : icon('lock')}</button>`).join('')}</div>`
      : '';
  // figures where less is better fill their bar from the other end
  return `${paints}${deck(one('meter', 'Top speed', now.top, next.top, 0, 'km/h', 330, 372), one('trial', '0 to 200 km/h', now.launch, next.launch, 2, 's', 5.2, 4.2), one('corner', 'Cornering', now.corner, next.corner, 2, 'g', 4.4, 5.4), one('brake', 'Stop from 300', now.stop, next.stop, 0, 'm', 112, 93), one('battery', 'Boost', now.boost, next.boost, 1, 's', 1.5, 5.2))}`;
}
function garage(m: MenuModel): Page {
  const c = m.career,
    bar = (n: number, next: boolean) =>
      `<s class="pips" aria-hidden="true">${Array.from({ length: UPGRADE_STEPS }, (_, i) => `<i class="${i < n ? 'on' : i === n && next ? 'next' : ''}"></i>`).join('')}</s>`;
  const paint = PAINTS.find((p) => p.id === m.paint)!,
    open = paintOpen(paint, c.wins, c.titles);
  return {
    label: 'Garage',
    first: `buy:${m.part === 'paint' ? 'power' : m.part}`,
    view: garageDeck(m),
    wall: `${title('Garage', '', `<p class="purse">${icon('coin')}<b>${money(c.credits)}</b> credits to spend</p>`)}${list(
      ...UPGRADE_KEYS.map((k) => {
        const u = UPGRADES[k],
          n = c.upgrades[k],
          cost = nextCost(c.upgrades, k),
          short = cost !== null && cost > c.credits;
        return item(`buy:${k}`, u.name, {
          icon: k,
          small: true,
          detail: cost === null ? 'Complete' : money(cost),
          sign: cost === null ? 'check' : 'coin',
          off: cost === null || short,
          extra: bar(n, m.part === k && cost !== null),
          label: `${u.name}, step ${n} of ${UPGRADE_STEPS}. ${cost === null ? 'Complete.' : `Next step costs ${money(cost)} credits: ${u.steps[n]}.`}`,
          about: `${u.what} ${cost === null ? `Fitted: ${u.steps[UPGRADE_STEPS - 1]}.` : `Next step: ${u.steps[n]}.`}${short ? ` You need ${money(cost - c.credits)} more credits.` : ''}`,
        });
      }),
      pick('paint', 'paint', 'Paint', paint.name, {
        sign: open ? undefined : 'lock',
        at: PAINTS.indexOf(paint),
        of: PAINTS.length,
        about: open
          ? 'Your colours, on every screen and every lap.'
          : paint.needs === 'win'
            ? 'Win any race to use this paint.'
            : 'Win a season to use this paint.',
      }),
    )}`,
  };
}

const KEYBOARD: [string, string][] = [
  ['↑ W', 'Accelerate'],
  ['↓ S Space', 'Brake'],
  ['← → A D', 'Steer'],
  ['X', 'Battery boost'],
  ['B', 'Look behind'],
  ['C', 'Change camera'],
  ['R', 'Repair, 3 seconds'],
  ['Q E', 'Gears, by hand'],
  ['H', 'All driving help'],
  ['P Esc', 'Pause'],
  ['F', 'Frame meter'],
  ['G', 'Picture quality'],
  ['Backspace', 'Hold to restart'],
];
const TABS: [Tab, IconName, string][] = [
  ['driving', 'steering', 'Driving'],
  ['controls', 'pad', 'Controls'],
  ['picture', 'screen', 'Picture'],
  ['sound', 'volume', 'Sound'],
];
const PAD_ICONS: Record<keyof PadBindings, IconName> = {
  lookBack: 'look',
  camera: 'camera',
  recover: 'repair',
  aids: 'steering',
  restart: 'restart',
  boost: 'battery',
};
/** The control sheet for whatever is in your hands. */
function controlSheet(m: MenuModel) {
  const pad = m.settings.pad,
    line = (keys: string, what: string) => `<div><dt>${keys}</dt><dd>${what}</dd></div>`;
  return m.device === 'pad'
    ? `<div class="stack"><section class="sheet keyboard"><h2>${icon('pad')}Gamepad</h2><dl>${[line(padcap(7), 'Accelerate'), line(padcap(6), 'Brake'), line('<kbd class="stick">L</kbd>', 'Steer'), line(padcap(5) + padcap(4), 'Gears, by hand'), ...PAD_ACTIONS.map(({ key, name }) => line(padcap(pad[key]), name)), line(padcap(9), 'Pause')].join('')}</dl></section></div>`
    : `<div class="stack"><section class="sheet keyboard"><h2>${icon('steering')}Keyboard</h2><dl>${KEYBOARD.map(([k, t]) => line(k.split(' ').map(keycap).join(''), t)).join('')}</dl></section></div>`;
}
function options(m: MenuModel): Page {
  const s = m.settings,
    a: Aids = s.aids,
    pct = (v: number) => `${Math.round(v * 100)}%`,
    level = (k: string, sign: IconName, name: string, value: number, text: string, about: string) =>
      pick(k, sign, name, text, { level: Math.max(0, Math.min(1, value)), about });
  const lines: Record<Tab, () => string[]> = {
    driving: () => [
      toggle(
        'aidsSteering',
        'steering',
        'Steering help',
        a.steering,
        'Keeps the front tyres at their best angle and nudges you off the walls.',
      ),
      toggle(
        'aidsTraction',
        'traction',
        'Traction help',
        a.traction,
        'Stops the rear wheels spinning when you accelerate out of a corner.',
      ),
      toggle(
        'aidsAbs',
        'brake',
        'Brake help',
        a.abs,
        'Stops the wheels locking, so you can brake and steer at once.',
      ),
      toggle(
        'aidsAuto',
        'gears',
        'Automatic gears',
        a.autoGears,
        m.device === 'touch'
          ? 'Off means you change gear yourself, with two more buttons on the left.'
          : 'Off means you change gear yourself with Q and E or the bumpers.',
      ),
      level(
        'sensitivity',
        'response',
        'Steering response',
        (s.sensitivity - 0.5) / 1.3,
        `${s.sensitivity.toFixed(1)}×`,
        'How sharply the car answers the wheel. 1.0 is the tuned setting.',
      ),
      choice(
        'view',
        'camera',
        'Camera',
        ['chase', 'cockpit', 'tv'],
        s.view,
        (v) => (v === 'tv' ? 'TV' : v === 'chase' ? 'Chase' : 'Cockpit'),
        'You can also change it while driving with C.',
      ),
    ],
    controls: () => [
      level(
        'deadzone',
        'stick',
        'Stick dead zone',
        (s.deadzone - 0.02) / 0.18,
        pct(s.deadzone),
        'How far the stick moves before the car reacts. Raise it if the car drifts on its own.',
      ),
      ...PAD_ACTIONS.map(({ key, name }) =>
        item(`bind:${key}`, name, {
          icon: PAD_ICONS[key],
          small: true,
          extra:
            m.capturing === key
              ? '<span class="press">Press a button</span>'
              : `<span>${padcap(s.pad[key])}</span>`,
          about: 'Select, then press the gamepad button you want. A and Start stay with the menus.',
        }),
      ),
    ],
    picture: () => [
      choice(
        'quality',
        'screen',
        'Quality',
        ['low', 'medium', 'high'],
        s.quality,
        (v) => v[0].toUpperCase() + v.slice(1),
        'Sharpness, shadows and crowd size. The game softens the picture by itself if frames run late.',
      ),
      level(
        'fov',
        'view',
        'Field of view',
        (s.fov - 50) / 24,
        `${s.fov}°`,
        'Wider feels faster and shows more road beside you.',
      ),
      toggle(
        'meter',
        'meter',
        'Frame meter',
        s.meter,
        `Shows frames per second while you drive. Running on ${m.backend}.`,
      ),
    ],
    sound: () => [
      toggle('sound', s.sound ? 'volume' : 'mute', 'Sound', s.sound, 'Turns everything off at once.'),
      level('volume', 'volume', 'Everything', s.volume, pct(s.volume), 'Overall volume.'),
      level(
        'engineVolume',
        'power',
        'Engine',
        s.engineVolume,
        pct(s.engineVolume),
        'Your engine and the rivals around you.',
      ),
      level(
        'effectsVolume',
        'effects',
        'Effects',
        s.effectsVolume,
        pct(s.effectsVolume),
        'Tyres, knocks, wind and menu sounds.',
      ),
    ],
  };
  const at = TABS.findIndex(([t]) => t === m.tab);
  return {
    label: 'Options',
    first:
      m.tab === 'driving'
        ? 'aidsSteering'
        : m.tab === 'controls'
          ? 'deadzone'
          : m.tab === 'picture'
            ? 'quality'
            : 'sound',
    view: m.tab === 'controls' ? controlSheet(m) : '',
    wall: `${title('Options')}<div class="tabs" role="tablist" style="--at:${at}"><i class="here" aria-hidden="true"></i>${TABS.map(([t, sign, n]) => `<button role="tab" data-k="tab:${t}" aria-selected="${t === m.tab}" tabindex="-1">${icon(sign)}${n}</button>`).join('')}</div>${list(...lines[m.tab]())}`,
  };
}

const orderTable = (m: MenuModel, run: RunState) =>
  table(
    m,
    `Lap ${run.lap} of ${run.laps}`,
    'race',
    ['Place', 'Driver', 'Gap'],
    run.order.map((r, i) => ({ ...r, place: i + 1, cells: [td(esc(r.gap), i ? '' : 'soft')] })),
    'order',
    true,
  );
function pause(m: MenuModel): Page {
  const r = m.run!,
    v = venueById(r.venue).name,
    hurt = Math.max(...Array.from(r.wings)) > 0.05 || r.engine > 0.1 || r.faults.length > 0,
    sure = m.confirm;
  const sub =
    r.kind === 'race'
      ? `${v}, lap ${r.lap} of ${r.laps}. You are ${ordinal(r.position)}.`
      : r.kind === 'qualify'
        ? `${v}, qualifying lap.`
        : `${v}, time trial.`;
  const note = hurt
    ? `${r.faults.length ? `${esc(r.faults.map((f) => f[0] + f.slice(1).toLowerCase()).join(', '))}. ` : ''}${m.device === 'pad' ? padcap(m.settings.pad.recover) : keycap('R')} repairs it on track and costs 3 seconds.`
    : 'Nothing to repair.';
  return {
    label: 'Paused',
    first: 'resume',
    wall: `${title('Paused', sub)}${list(
      item('resume', 'Resume', {
        icon: 'resume',
        go: true,
        about: 'Back to the car, exactly where you left it.',
      }),
      item(
        'restart',
        sure === 'restart'
          ? 'Press again to restart'
          : r.kind === 'race'
            ? 'Restart the race'
            : 'Start again',
        {
          icon: 'restart',
          sure: sure === 'restart',
          about:
            r.kind === 'race'
              ? 'Back to the grid. Everything from this race is lost.'
              : 'Back to the start of the run.',
        },
      ),
      item('go:options', 'Options', { icon: 'options', about: 'Driving help, controls, picture and sound.' }),
      item(
        'leave',
        sure === 'leave' ? 'Press again to leave' : r.kind === 'race' ? 'Leave the race' : 'Leave the track',
        {
          icon: 'leave',
          sure: sure === 'leave',
          about:
            r.season && r.kind === 'race'
              ? 'The round is not counted. You can run it again from the season screen.'
              : 'Back to the menu.',
        },
      ),
    )}`,
    view: `<div class="stack">${r.kind === 'race' ? orderTable(m, r) : ''}<section class="sheet condition"><h2>${icon(hurt ? 'repair' : 'check')}${hurt ? 'Your car is damaged' : 'Your car is in good shape'}</h2>${damageArt(m.paint, r.wings, r.engine)}<p>${note}</p></section></div>`,
  };
}

/** The headline of a result: a short lead-in and the thing you want to know, large. */
const verdict = (lead: string, big: string, sub: string, extra = '') =>
  `<div class="head verdict"><h1 id="menu-title">${lead ? `<small>${esc(lead)}</small> ` : ''}${esc(big)}</h1><p class="sub">${esc(sub)}</p>${extra}</div>`;
function classification(m: MenuModel) {
  const lead = m.results[0]?.time ?? null,
    quick = Math.min(...m.results.map((r) => r.best ?? Infinity));
  return table(
    m,
    'Race result',
    'race',
    ['Place', 'Driver', 'Time', 'Best lap'],
    m.results.map((r) => ({
      ...r,
      cells: [
        td(
          r.time === null
            ? 'Not finished'
            : r.place === 1 || lead === null
              ? formatTime(r.time)
              : `+${(r.time - lead).toFixed(3)}`,
          r.time === null ? 'soft' : '',
        ),
        td(
          r.best === null ? '' : `${r.best === quick ? icon('trial') : ''}${formatTime(r.best)}`,
          r.best === quick ? 'quick' : '',
        ),
      ],
    })),
    'classification',
  );
}
function results(m: MenuModel): Page {
  const r = m.run!,
    v = venueById(r.venue).name;
  if (r.kind === 'qualify' && m.sheet) {
    const me = m.sheet.find((q) => q.isPlayer)!,
      pole = m.sheet[0].time;
    return {
      label: 'Qualifying result',
      first: 'season:race',
      wall: `${verdict(me.slot === 1 ? 'You are on' : 'You start', me.slot === 1 ? 'pole' : ordinal(me.slot), `${v}. Your lap was ${formatTime(me.time)}.`)}${list(item('season:race', 'Race', { icon: 'race', go: true, detail: `Start ${ordinal(m.career.slot || me.slot)}`, about: 'Straight to the grid.' }), item('season:qualify', 'Qualify again', { icon: 'trial', about: 'You keep your best grid slot.' }), item('go:garage', 'Garage', { icon: 'garage', ...credits(m), about: 'Develop the car before the race.' }), item('go:season', 'Season', { icon: 'season', about: 'The table, the calendar and the next round.' }))}`,
      view: `<div class="stack">${table(
        m,
        'Qualifying',
        'trial',
        ['Slot', 'Driver', 'Lap', 'Gap'],
        m.sheet.map((q) => ({
          ...q,
          place: q.slot,
          cells: [
            td(formatTime(q.time), q.slot === 1 ? 'quick' : ''),
            td(q.slot === 1 ? '' : `+${(q.time - pole).toFixed(3)}`),
          ],
        })),
        'classification',
      )}</div>`,
    };
  }
  const w = m.reward,
    place = w?.place ?? r.position,
    me = m.standings.find((q) => q.isPlayer);
  const earned = w
    ? `<ul class="earned">${w.round !== null ? `<li>${icon('podium')}<b>${w.points}</b> ${w.points === 1 ? 'point' : 'points'}</li>` : ''}<li>${icon('coin')}<b>${money(w.credits)}</b> credits</li>${w.fastestLap ? `<li class="quick">${icon('trial')}Fastest lap of the race, bonus included</li>` : ''}</ul>`
    : '';
  return {
    label: 'Race result',
    first: r.season ? 'go:season' : 'restart',
    wall: `${verdict(place === 1 ? '' : 'You finished', place === 1 ? 'You won' : ordinal(place), `${v}, ${plural(r.laps, 'lap')}.`, earned)}${list(
      ...(r.season
        ? [
            item('go:season', w?.seasonOver ? 'See the final table' : 'Next round', {
              icon: 'season',
              go: true,
              detail: me ? `You are ${ordinal(me.place)}` : '',
              about: w?.seasonOver ? 'The season is over.' : 'On to the next circuit.',
            }),
            item('go:garage', 'Garage', {
              icon: 'garage',
              ...credits(m),
              about: 'Spend the winnings on the car.',
            }),
            item('home', 'Main menu', { icon: 'home' }),
          ]
        : [
            item('restart', 'Race again', {
              icon: 'restart',
              go: true,
              about: 'Same circuit, same settings.',
            }),
            item('go:race', 'Change the race', {
              icon: 'race',
              about: 'Another circuit, or different settings.',
            }),
            item('go:garage', 'Garage', {
              icon: 'garage',
              ...credits(m),
              about: 'Spend the winnings on the car.',
            }),
            item('home', 'Main menu', { icon: 'home' }),
          ]),
    )}`,
    view: `<div class="stack two">${classification(m)}${r.season ? standingsTable(m) : ''}</div>`,
  };
}

function look(m: MenuModel): Page {
  const s = m.settings,
    v = venueById(m.pick),
    q = m.shot;
  return {
    label: `${v.name}, ${q.name}`,
    first: 'shot',
    wall: `${title(q.name, q.note)}${list(
      pick('shot', 'camera', 'View', `${q.index + 1} of ${q.total}`, { at: q.index, of: q.total }),
      choice('light', LIGHT_ICON[s.light], 'Light', LIGHTS, s.light, (x) => LIGHT_NAMES[x], ''),
      choice('weather', WEATHER_ICON[s.weather], 'Weather', WEATHERS, s.weather, (x) => WEATHER_NAMES[x], ''),
      item('race-here', `Race at ${v.name}`, { icon: 'race', small: true }),
      item('back', 'Another circuit', { icon: 'route', small: true }),
    )}`,
  };
}

const PAGES = { home, season, circuit, setup, garage, options, pause, results, look };
export type ScreenName = keyof typeof PAGES;
export const page = (name: ScreenName, m: MenuModel): Page => PAGES[name](m);
/** The right-hand side alone, for screens where it follows the selection. */
export const aside = (name: ScreenName, m: MenuModel) => (name === 'garage' ? garageDeck(m) : circuitView(m));
/** Where you stand, along the top of every screen. */
export function statusBar(m: MenuModel, back = false) {
  const c = m.career,
    me = m.standings.find((r) => r.isPlayer)!,
    over = c.round >= CALENDAR.length;
  const one = (sign: IconName, name: string, value: string) =>
    `<div>${icon(sign)}<dt>${name}</dt><dd>${value}</dd></div>`;
  return `<span class="logo">${mark()}Aftergrid${back ? `<button class="return" type="button" data-k="back" aria-label="Back">${chevron(-1)}<span>Back</span></button>` : ''}</span><dl>${one('season', `Season ${c.season}`, over ? 'Complete' : `Round ${c.round + 1} of ${CALENDAR.length}`)}${one('podium', 'Championship', c.round ? `${ordinal(me.place)}, ${plural(me.points, 'point')}` : 'Not started')}${one('coin', 'Credits', money(c.credits))}</dl>`;
}
export const pictureOf = PICTURE;
/** Loading: the circuit draws itself while the five start lamps come on, one for each fifth of the work. */
export const lamps = (share: number) =>
  Array.from({ length: 5 }, (_, i) => `<i class="${share * 5 > i + 0.05 ? 'on' : ''}"></i>`).join('');
export const loadingPage = (id: string, label: string, share: number, picture: boolean) => {
  const f = circuitFacts(id);
  return `<div class="photo on"${picture ? ` style="background-image:url(${PICTURE(id)})"` : ''}></div><div class="loading">${courseMap(id, venueById(id).name, { trace: share })}<div class="who"><h1>${esc(venueById(id).name)}</h1>${facts(
    [
      ['route', `${f.km} km`],
      ['corner', plural(f.corners, 'corner')],
      ['climb', `${f.climb} m climb`],
    ],
  )}</div><div class="count"><div class="lamps" aria-hidden="true">${lamps(share)}</div><p role="status">${esc(label)}</p><b class="share" aria-hidden="true">${Math.round(share * 100)}%</b></div></div>`;
};
export const keyHints = (device: MenuModel['device'], back: boolean, tabs: boolean) =>
  (device === 'touch'
    ? []
    : device === 'pad'
      ? [
          [padcap(0), 'Select'],
          ...(back ? [[padcap(1), 'Back']] : []),
          ...(tabs ? [[padcap(4) + padcap(5), 'Tabs']] : []),
        ]
      : [
          [keycap('Enter'), 'Select'],
          ...(back ? [[keycap('Esc'), 'Back']] : []),
          ...(tabs ? [[keycap('Q') + keycap('E'), 'Tabs']] : []),
        ]
  )
    .map(([k, t]) => `<span>${k}${t}</span>`)
    .join('');
