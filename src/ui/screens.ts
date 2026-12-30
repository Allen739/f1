import type { Aids } from '../physics/car.ts';
import { nextCost, specFor, UPGRADE_KEYS, UPGRADE_STEPS, UPGRADES, type UpgradeKey } from '../physics/upgrades.ts';
import { PRIZE, PRIZE_SCALE, type Career, type Reward, type Standing } from '../race/career.ts';
import type { Company, Damage, Difficulty, Light, Weather } from '../race/options.ts';
import { PAINTS, paintOpen } from '../race/paints.ts';
import { CALENDAR, UNQUALIFIED_SLOT } from '../race/season.ts';
import { formatTime, type QualifyingTime, type Result } from '../race/session.ts';
import { venueById, VENUES } from '../track/venues.ts';
import { figures } from '../physics/figures.ts';
import { carTop, circuitFacts, courseMap, damageArt, esc, gridArt, speedTrace, telemetry } from './art.ts';
import { PAD_ACTIONS, PAD_NAMES, type PadBindings, type Settings } from './settings.ts';

/** Everything the menus can show. The game fills one of these in; the screens only turn it into a page. */
export type Purpose = 'race' | 'trial' | 'look';
export type Tab = 'driving' | 'controls' | 'picture' | 'sound';
export type RunState = { kind: Purpose | 'qualify'; season: boolean; venue: string; laps: number; lap: number; position: number; order: { team: number; name: string; colour: string; isPlayer: boolean; gap: string }[]; wings: ArrayLike<number>; engine: number; faults: string[]; clock: string };
export type MenuModel = {
  settings: Settings; career: Career; standings: Standing[]; purpose: Purpose; pick: string; tab: Tab; part: UpgradeKey | 'paint';
  bests: Record<string, string | null>; backend: string; device: 'keys' | 'pad' | 'touch'; capturing: keyof PadBindings | null;
  colours: (team: number) => [string, string, string]; paint: string;
  run: RunState | null; results: Result[]; reward: Reward | null; sheet: QualifyingTime[] | null;
  shot: { index: number; name: string; note: string; total: number }; confirm: string | null;
};
export type Page = { wall: string; view?: string; /** Picture behind everything; none leaves the 3D world showing. */ photo?: string; label: string; first?: string; wide?: boolean };

export const money = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const LIGHT_NAMES: Record<Light, string> = { Cycle: 'Sunset into night', Day: 'Golden hour', Sunset: 'Dusk', Night: 'Night' };
const LIGHT_SHORT: Record<Light, string> = { Cycle: 'Sunset', Day: 'Day', Sunset: 'Dusk', Night: 'Night' };
const LIGHT_ABOUT: Record<Light, string> = { Cycle: 'The sun goes down as you race. The last lap is under the lamps.', Day: 'Low, warm sun and long shadows all race.', Sunset: 'Pink sky, first lamps coming on.', Night: 'Floodlights, lit windows and dark water.' };
export const WEATHER_NAMES: Record<Weather, string> = { Dry: 'Dry', Changeable: 'Rain on the way', Wet: 'Wet' };
const WEATHER_ABOUT: Record<Weather, string> = { Dry: 'Full grip everywhere.', Changeable: 'Starts dry. The road is soaked by two thirds distance.', Wet: 'A fifth less grip, and painted kerbs are worse. Brake early.' };
const RIVAL_ABOUT: Record<Difficulty, string> = { Club: 'Friendly pace. A tidy lap keeps you with them. Prize money is 30% lower.', Pro: 'Quick and clean. You need good laps to win.', Elite: 'They give nothing away. Prize money is 40% higher.' };
const DAMAGE_ABOUT: Record<Damage, string> = { Full: 'Wings, bodywork and engine can all break.', Light: 'Knocks count for less than half.', Off: 'Nothing on your car or theirs can break.' };
const COMPANY_ABOUT: Record<Company, string> = { Ghost: 'Your best lap drives round with you. You need one lap on the board first.', 'Practice car': 'A quick car to follow, tow behind and learn from.', Nobody: 'The circuit to yourself.' };
const VENUE_ABOUT: Record<string, string> = {
  'port-maren': 'Along the quay, through the tunnel, round the lighthouse and up into the old town. The walls are close all the way.',
  'estadio-sol': 'A short, busy lap around the national stadium. The pack never gets far apart.',
  'pinar-airfield': 'Wide runways, then a cliff road. The fastest circuit of the three.',
};
const PICTURE = (id: string) => `circuits/${id}.webp`;

// ---- controls. data-k is what the control does, data-about is the sentence shown while it is selected.
type ItemOptions = { detail?: string; about?: string; go?: boolean; off?: boolean; small?: boolean; label?: string; extra?: string };
const item = (k: string, name: string, o: ItemOptions = {}) => `<button class="item${o.go ? ' go' : ''}${o.small ? ' small' : ''}" data-k="${k}"${o.about ? ` data-about="${esc(o.about)}"` : ''}${o.off ? ' aria-disabled="true"' : ''}${o.label ? ` aria-label="${esc(o.label)}"` : ''}><b>${esc(name)}</b>${o.detail ? `<span>${esc(o.detail)}</span>` : ''}${o.extra ?? ''}</button>`;
/** A setting with a value that left and right change. */
const pick = (k: string, name: string, value: string, about = '', extra = '') => `<button class="pick" data-k="${k}" data-lr aria-label="${esc(name)}: ${esc(value)}. Left and right change it."${about ? ` data-about="${esc(about)}"` : ''}><b>${esc(name)}</b><span class="val"><i data-d="-1" aria-hidden="true"></i><em>${esc(value)}</em>${extra}<i data-d="1" aria-hidden="true"></i></span></button>`;
const level = (k: string, name: string, value: number, text: string, about = '') => pick(k, name, text, about, `<u style="--v:${Math.round(value * 100)}%"></u>`);
const list = (...items: string[]) => `<div class="list"><div class="cursor" aria-hidden="true"></div>${items.join('')}</div>`;
const title = (t: string, sub = '') => `<div class="head"><h1 id="menu-title">${esc(t)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div>`;
/** One measured figure in the strip along the bottom. */
const cell = (name: string, big: string, unit = '', extra = '') => `<section class="cell"><h2>${esc(name)}</h2><p class="big">${esc(big)}${unit ? `<small>${esc(unit)}</small>` : ''}</p>${extra}</section>`;
const deck = (...cells: string[]) => `<div class="deck">${cells.join('')}</div>`;
const rows = (list: [string, string, boolean?][]) => `<dl class="rows">${list.map(([a, b, faint]) => `<div${faint ? ' class="faint"' : ''}><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
const outline = (id: string) => `<svg viewBox="${circuitFacts(id).box}" aria-hidden="true"><path d="${circuitFacts(id).path}"/></svg>`;
const minutes = (s: number) => (s < 90 ? `${Math.round(s / 5) * 5} s` : `${Math.round(s / 60)} min`);

function homeDeck(m: MenuModel) {
  const c = m.career, round = CALENDAR[c.round], at = m.standings.findIndex((r) => r.isPlayer), near = m.standings.slice(Math.max(0, Math.min(at - 1, m.standings.length - 4)), Math.max(0, Math.min(at - 1, m.standings.length - 4)) + 4);
  return deck(
    round ? `<section class="cell"><h2>Next round</h2><div class="next-round"><p class="big">${esc(venueById(round.venue).name)}</p><p class="note">${plural(round.laps, 'lap')}, ${WEATHER_NAMES[round.weather].toLowerCase()}</p><p class="note">${esc(LIGHT_NAMES[round.light])}</p>${outline(round.venue)}</div></section>` : cell('Season over', `Season ${c.season}`),
    `<section class="cell"><h2>Championship</h2>${rows(near.map((r) => [`${r.place}  ${r.name}`, plural(r.points, 'point'), !r.isPlayer]))}</section>`,
    `<section class="cell"><h2>Your best laps</h2>${rows(VENUES.map((v) => [v.name, m.bests[v.id] ?? 'None yet', !m.bests[v.id]]))}</section>`,
  );
}
function home(m: MenuModel): Page {
  const c = m.career, round = CALENDAR[c.round], best = m.bests[m.pick];
  return {
    label: 'Aftergrid main menu', first: 'go:season',
    view: homeDeck(m),
    wall: `${title('Aftergrid')}${list(
      item('go:season', 'Season', { detail: round ? `Round ${c.round + 1} of ${CALENDAR.length}` : 'Final table', about: 'Six rounds against seven rivals. Qualify, race, and spend the winnings on your car.' }),
      item('go:race', 'Single race', { detail: venueById(m.pick).name, about: 'Any circuit, any weather, any grid slot. Pays prize money, but no season points.' }),
      item('go:trial', 'Time trial', { detail: best ?? 'No time yet', about: 'You against the clock, with the ghost of your best lap for company.' }),
      item('go:garage', 'Garage', { detail: `${money(c.credits)} credits`, about: 'Develop the car with prize money, and choose its paint.' }),
      item('go:look', 'Look around', { detail: plural(VENUES.length, 'circuit'), about: 'See every circuit before you race on it, in any light and weather.' }),
      item('go:options', 'Options', { about: 'Driving help, controls, picture and sound.' }),
    )}`,
  };
}

const tableRows = (rows: Standing[]) => `<table class="sheet standings"><caption>Season standings</caption><thead><tr><th scope="col">Place</th><th scope="col">Driver</th><th scope="col">Points</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.place}</td><td><i style="--c:${r.colour}"></i>${esc(r.name)}</td><td>${r.points}</td></tr>`).join('')}</tbody></table>`;
function season(m: MenuModel): Page {
  const c = m.career, round = CALENDAR[c.round], me = m.standings.find((r) => r.isPlayer)!;
  const strip = `<ol class="rounds">${CALENDAR.map((r, i) => `<li class="${i < c.round ? 'done' : i === c.round ? 'next' : ''}"><svg viewBox="${circuitFacts(r.venue).box}" aria-hidden="true"><path d="${circuitFacts(r.venue).path}"/></svg><b>${esc(venueById(r.venue).name)}</b><span>${i < c.round ? `You finished ${ordinal(c.finishes[i])}` : `${plural(r.laps, 'lap')}<br>${LIGHT_SHORT[r.light]}${r.weather === 'Dry' ? '' : r.weather === 'Wet' ? ', wet' : ', rain'}`}</span></li>`).join('')}</ol>`;
  if (!round) return {
    label: 'Season over', first: 'season:next', photo: PICTURE(CALENDAR.at(-1)!.venue),
    wall: `${title(me.place === 1 ? 'Champion' : `${ordinal(me.place)} overall`, `Season ${c.season} is over. You scored ${plural(me.points, 'point')}.`)}${list(item('season:next', `Start season ${c.season + 1}`, { go: true, about: 'A clean table and the same car. Your rivals arrive a little faster.' }), item('go:garage', 'Garage', { detail: `${money(c.credits)} credits`, about: 'Spend the winnings before the next season.' }), item('back', 'Main menu'))}`,
    view: `<div class="stack">${tableRows(m.standings)}${strip}</div>`,
  };
  const slot = c.slot || UNQUALIFIED_SLOT;
  return {
    label: `Season ${c.season}, round ${c.round + 1}`, first: c.slot ? 'season:race' : 'season:qualify', photo: PICTURE(round.venue),
    wall: `${title(venueById(round.venue).name, `Season ${c.season}, round ${c.round + 1} of ${CALENDAR.length}. ${plural(round.laps, 'lap')}, ${LIGHT_NAMES[round.light].toLowerCase()}, ${WEATHER_NAMES[round.weather].toLowerCase()}.`)}${list(
      item('season:qualify', c.slot ? 'Qualify again' : 'Qualify', { detail: c.slot ? `${ordinal(c.slot)} on the grid` : 'One flying lap', about: c.slot ? 'Try for a better slot. You keep the best one.' : 'One lap, already at speed when you cross the line. It decides where you start.' }),
      item('season:race', 'Race', { detail: `Start ${ordinal(slot)}`, go: true, about: c.slot ? `Lights out from ${ordinal(slot)}. Points down to eighth place.` : 'Without a qualifying lap you start last.' }),
      pick('difficulty', 'Rivals', m.settings.difficulty, RIVAL_ABOUT[m.settings.difficulty]),
      item('go:garage', 'Garage', { detail: `${money(c.credits)} credits`, about: 'Develop the car before the race.' }),
    )}`,
    view: `<div class="stack">${tableRows(m.standings)}${strip}</div>`,
  };
}

function circuitView(m: MenuModel) {
  const f = circuitFacts(m.pick), v = venueById(m.pick);
  const t = telemetry(m.pick);
  return `<div class="panel course">${courseMap(m.pick, v.name, { lap: true })}</div><div class="deck"><section class="cell wide"><h2>Speed around the lap, km/h</h2>${speedTrace(m.pick)}</section><section class="cell facts-cell">${rows([['Lap', `${f.km} km`], ['Corners', String(f.corners)], ['Climb', `${f.climb} m`], ['Fastest point', `${Math.max(...t.speed)} km/h`], ['Slowest corner', `${Math.min(...t.speed)} km/h`], ['Your best', m.bests[m.pick] ?? 'None yet', !m.bests[m.pick]]])}</section></div>`;
}
function circuit(m: MenuModel): Page {
  const t = m.purpose === 'race' ? 'Pick a circuit' : m.purpose === 'trial' ? 'Time trial' : 'Look around';
  return {
    label: t, first: `pick:${m.pick}`, photo: PICTURE(m.pick), view: circuitView(m),
    wall: `${title(t, m.purpose === 'look' ? 'Choose what to see.' : m.purpose === 'trial' ? 'Choose where to set a time.' : 'Choose where to race.')}${list(...VENUES.map((v) => item(`pick:${v.id}`, v.name, { about: VENUE_ABOUT[v.id] ?? v.tagline, detail: `${circuitFacts(v.id).km} km` })))}`,
  };
}

function setup(m: MenuModel): Page {
  const s = m.settings, v = venueById(m.pick), race = m.purpose === 'race';
  const shared = [pick('light', 'Light', LIGHT_NAMES[s.light], LIGHT_ABOUT[s.light]), pick('weather', 'Weather', WEATHER_NAMES[s.weather], WEATHER_ABOUT[s.weather])];
  const rows = race
    ? [item('start', 'Start the race', { go: true, about: `${plural(s.laps, 'lap')} of ${v.name} from ${ordinal(s.slot)}.` }), pick('laps', 'Laps', String(s.laps), 'Longer races give you time to come through the field.'), pick('slot', 'Grid slot', ordinal(s.slot), 'Where you start. You can also click a slot on the grid.'), pick('difficulty', 'Rivals', s.difficulty, RIVAL_ABOUT[s.difficulty]), ...shared, pick('damage', 'Damage', s.damage, DAMAGE_ABOUT[s.damage])]
    : [item('start', 'Go to the track', { go: true, about: m.bests[m.pick] ? `The time to beat is ${m.bests[m.pick]}.` : 'Set your first time here.' }), pick('company', 'With you', s.company, COMPANY_ABOUT[s.company]), ...shared, pick('damage', 'Damage', s.damage, DAMAGE_ABOUT[s.damage])];
  return {
    label: `${v.name} setup`, first: 'start', photo: PICTURE(m.pick),
    wall: `${title(v.name, race ? 'Set up the race.' : 'Set up the run.')}${list(...rows)}`,
    view: race ? `<div class="grid-panel">${gridArt(s.slot, [1, 2, 3, 4, 5, 6, 7], m.colours)}</div>${deck(
      cell('Race distance', (Number(circuitFacts(m.pick).km) * s.laps).toFixed(1), 'km', `<p class="note">About ${minutes(telemetry(m.pick).time * 1.17 * s.laps)}</p>`),
      cell('Grip', s.weather === 'Wet' ? '80' : '100', '%', `<p class="note">${s.weather === 'Changeable' ? 'Falling to 80% as the rain arrives' : s.weather === 'Wet' ? 'Standing water off the line' : 'Dry all race'}</p>`),
      cell('Places to make up', String(s.slot - 1), '', `<p class="note">${s.slot === 1 ? 'Clean air into the first corner' : `${plural(s.slot - 1, 'car')} between you and the lead`}</p>`),
      cell('A win pays', money(PRIZE[0] * PRIZE_SCALE[s.difficulty]), 'credits', `<p class="note">Last place pays ${money(PRIZE[PRIZE.length - 1] * PRIZE_SCALE[s.difficulty])}</p>`),
    )}` : circuitView(m),
  };
}

/** What the parts add up to, with the gain the selected step would bring in green. */
function garageDeck(m: MenuModel) {
  const u = m.career.upgrades, now = figures(specFor(u)), key = m.part, next = key !== 'paint' && u[key] < UPGRADE_STEPS ? figures(specFor({ ...u, [key]: u[key] + 1 })) : now;
  const one = (name: string, a: number, b: number, digits: number, unit: string, lo: number, hi: number) => { const d = b - a, share = (v: number) => `${Math.round(Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 100)}%`, changed = Math.abs(d) > 0.5 * 10 ** -digits; return cell(name, a.toFixed(digits), unit, `<div class="rail" style="--v:${share(a)};--w:${share(Math.max(b, a))}"></div><p class="note${changed ? ' up' : ''}">${changed ? `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(digits)} ${unit} next step` : 'No change'}</p>`); };
  // figures where less is better fill their bar from the other end
  return deck(one('Top speed', now.top, next.top, 0, 'km/h', 330, 372), one('0 to 200 km/h', now.launch, next.launch, 2, 's', 5.2, 4.2), one('Cornering at 250', now.corner, next.corner, 2, 'g', 4.4, 5.4), one('Stopping from 300', now.stop, next.stop, 0, 'm', 112, 93), one('Boost', now.boost, next.boost, 1, 's', 1.5, 5.2));
}
function garage(m: MenuModel): Page {
  const c = m.career, bar = (n: number) => `<s class="pips" aria-hidden="true">${Array.from({ length: UPGRADE_STEPS }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</s>`;
  const paint = PAINTS.find((p) => p.id === m.paint)!, open = paintOpen(paint, c.wins, c.titles);
  return {
    label: 'Garage', first: `buy:${m.part === 'paint' ? 'power' : m.part}`, view: garageDeck(m),
    wall: `${title('Garage', `${money(c.credits)} credits to spend.`)}${list(
      ...UPGRADE_KEYS.map((k) => { const u = UPGRADES[k], n = c.upgrades[k], cost = nextCost(c.upgrades, k), short = cost !== null && cost > c.credits; return item(`buy:${k}`, u.name, { small: true, detail: cost === null ? 'Complete' : money(cost), off: cost === null || short, extra: bar(n), label: `${u.name}, step ${n} of ${UPGRADE_STEPS}. ${cost === null ? 'Complete.' : `Next step costs ${money(cost)} credits: ${u.steps[n]}.`}`, about: `${u.what} ${cost === null ? `Fitted: ${u.steps[UPGRADE_STEPS - 1]}.` : `Next step: ${u.steps[n]}.`}${short ? ` You need ${money(cost - c.credits)} more credits.` : ''}` }); }),
      pick('paint', 'Paint', paint.name, open ? 'Your colours, on every screen and every lap.' : paint.needs === 'win' ? 'Win any race to use this paint.' : 'Win a season to use this paint.', `<q aria-hidden="true">${paint.colours.map((h) => `<i style="background:${h}"></i>`).join('')}</q>`),
    )}`,
  };
}

const KEYBOARD: [string, string][] = [['↑ W', 'Accelerate'], ['↓ S Space', 'Brake'], ['← → A D', 'Steer'], ['X', 'Battery boost'], ['B', 'Look behind'], ['C', 'Change camera'], ['R', 'Repair and rejoin, 3 seconds'], ['Q E', 'Gears, with automatic off'], ['H', 'All driving help on or off'], ['P Esc', 'Pause'], ['F', 'Frame meter'], ['Backspace', 'Hold to restart']];
const TABS: [Tab, string][] = [['driving', 'Driving'], ['controls', 'Controls'], ['picture', 'Picture'], ['sound', 'Sound']];
function options(m: MenuModel): Page {
  const s = m.settings, a: Aids = s.aids, on = (v: boolean) => (v ? 'On' : 'Off'), pct = (v: number) => `${Math.round(v * 100)}%`;
  const rows: Record<Tab, string[]> = {
    driving: [
      pick('aidsSteering', 'Steering help', on(a.steering), 'Keeps the front tyres at their best angle and nudges you off the walls.'), pick('aidsTraction', 'Traction help', on(a.traction), 'Stops the rear wheels spinning when you accelerate out of a corner.'),
      pick('aidsAbs', 'Brake help', on(a.abs), 'Stops the wheels locking, so you can brake and steer at once.'), pick('aidsAuto', 'Automatic gears', on(a.autoGears), 'Off means you change gear yourself with Q and E or the bumpers.'),
      level('sensitivity', 'Steering response', (s.sensitivity - 0.5) / 1.3, `${s.sensitivity.toFixed(1)}×`, 'How sharply the car answers the wheel. 1.0 is the tuned setting.'), pick('view', 'Camera', s.view === 'tv' ? 'TV' : s.view === 'chase' ? 'Chase' : 'Cockpit', 'You can also change it while driving with C.'),
    ],
    controls: [level('deadzone', 'Stick dead zone', (s.deadzone - 0.02) / 0.18, pct(s.deadzone), 'How far the stick moves before the car reacts. Raise it if the car drifts on its own.'), ...PAD_ACTIONS.map(({ key, name }) => item(`bind:${key}`, name, { small: true, detail: m.capturing === key ? 'Press a button' : PAD_NAMES[s.pad[key]], about: 'Select, then press the gamepad button you want. A and Start stay with the menus.' }))],
    picture: [
      pick('quality', 'Quality', s.quality[0].toUpperCase() + s.quality.slice(1), 'Sharpness, shadows and crowd size. The game softens the picture by itself if frames run late.'), level('fov', 'Field of view', (s.fov - 50) / 24, `${s.fov}°`, 'Wider feels faster and shows more road beside you.'),
      pick('meter', 'Frame meter', on(s.meter), `Shows frames per second while you drive. Running on ${m.backend}.`),
    ],
    sound: [level('volume', 'Everything', s.volume, s.sound ? pct(s.volume) : 'Muted', 'Overall volume.'), level('engineVolume', 'Engine', s.engineVolume, pct(s.engineVolume), 'Your engine and the rivals around you.'), level('effectsVolume', 'Effects', s.effectsVolume, pct(s.effectsVolume), 'Tyres, knocks, wind and menu sounds.'), pick('sound', 'Sound', on(s.sound), 'Turns everything off at once.')],
  };
  const keys = m.tab === 'controls' ? `<div class="stack"><div class="sheet keyboard"><h2>Keyboard</h2><dl>${KEYBOARD.map(([k, t]) => `<div><dt>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}</dt><dd>${t}</dd></div>`).join('')}</dl></div></div>` : '';
  return {
    label: 'Options', first: m.tab === 'driving' ? 'aidsSteering' : m.tab === 'controls' ? 'deadzone' : m.tab === 'picture' ? 'quality' : 'volume', view: keys,
    wall: `${title('Options')}<div class="tabs" role="tablist">${TABS.map(([t, n]) => `<button role="tab" data-k="tab:${t}" aria-selected="${t === m.tab}" tabindex="-1">${n}</button>`).join('')}</div>${list(...rows[m.tab])}`,
  };
}

const orderTable = (run: RunState) => `<table class="sheet order"><caption>${run.kind === 'race' ? `Lap ${run.lap} of ${run.laps}` : 'This run'}</caption><thead class="sr"><tr><th scope="col">Place</th><th scope="col">Driver</th><th scope="col">Gap</th></tr></thead><tbody>${run.order.map((r, i) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td><i style="--c:${r.colour}"></i>${esc(r.name)}</td><td>${esc(r.gap)}</td></tr>`).join('')}</tbody></table>`;
function pause(m: MenuModel): Page {
  const r = m.run!, v = venueById(r.venue).name, hurt = Math.max(...Array.from(r.wings)) > 0.05 || r.engine > 0.1 || r.faults.length > 0, sure = m.confirm;
  const sub = r.kind === 'race' ? `${v}, lap ${r.lap} of ${r.laps}. You are ${ordinal(r.position)}.` : r.kind === 'qualify' ? `${v}, qualifying lap.` : `${v}, time trial.`;
  return {
    label: 'Paused', first: 'resume',
    wall: `${title('Paused', sub)}${list(
      item('resume', 'Resume', { go: true }),
      item('restart', sure === 'restart' ? 'Restart, really?' : r.kind === 'race' ? 'Restart the race' : 'Start again', { about: r.kind === 'race' ? 'Back to the grid. Everything from this race is lost.' : 'Back to the start of the run.' }),
      item('go:options', 'Options', { about: 'Driving help, controls, picture and sound.' }),
      item('leave', sure === 'leave' ? 'Leave, really?' : r.kind === 'race' ? 'Leave the race' : 'Leave the track', { about: r.season && r.kind === 'race' ? 'The round is not counted. You can run it again from the season screen.' : 'Back to the menu.' }),
    )}`,
    view: `<div class="stack">${r.kind === 'race' ? orderTable(r) : ''}<div class="sheet condition"><h2>${hurt ? 'Your car is damaged' : 'Your car is in good shape'}</h2>${damageArt(m.colours(0), r.wings, r.engine)}<p>${hurt ? `${r.faults.length ? `${esc(r.faults.map((f) => f[0] + f.slice(1).toLowerCase()).join(', '))}. ` : ''}Press R while driving to repair it. That costs 3 seconds.` : 'Nothing to repair.'}</p></div></div>`,
  };
}

const classification = (m: MenuModel) => { const lead = m.results[0]?.time ?? null, quick = Math.min(...m.results.map((r) => r.best ?? Infinity)); return `<table class="sheet classification"><caption>Race result</caption><thead><tr><th scope="col">Place</th><th scope="col">Driver</th><th scope="col">Time</th><th scope="col">Best lap</th></tr></thead><tbody>${m.results.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.place}</td><td><i style="--c:${r.colour}"></i>${esc(r.name)}</td><td>${r.time === null ? 'Not finished' : r.place === 1 || lead === null ? formatTime(r.time) : `+${(r.time - lead).toFixed(3)}`}</td><td class="${r.best === quick ? 'quick' : ''}">${r.best === null ? '' : formatTime(r.best)}</td></tr>`).join('')}</tbody></table>`; };
function results(m: MenuModel): Page {
  const r = m.run!, v = venueById(r.venue).name;
  if (r.kind === 'qualify' && m.sheet) {
    const me = m.sheet.find((q) => q.isPlayer)!, pole = m.sheet[0].time;
    return {
      label: 'Qualifying result', first: 'season:race',
      wall: `${title(me.slot === 1 ? 'Pole position' : `${ordinal(me.slot)} on the grid`, `${v}. Your lap was ${formatTime(me.time)}.`)}${list(item('season:race', 'Race', { go: true, detail: `Start ${ordinal(m.career.slot || me.slot)}`, about: 'Straight to the grid.' }), item('season:qualify', 'Qualify again', { about: 'You keep your best grid slot.' }), item('go:garage', 'Garage', { detail: `${money(m.career.credits)} credits`, about: 'Develop the car before the race.' }), item('go:season', 'Season'))}`,
      view: `<div class="stack"><table class="sheet classification"><caption>Qualifying</caption><thead><tr><th scope="col">Slot</th><th scope="col">Driver</th><th scope="col">Lap</th><th scope="col">Gap</th></tr></thead><tbody>${m.sheet.map((q) => `<tr class="${q.isPlayer ? 'me' : ''}"><td>${q.slot}</td><td><i style="--c:${q.colour}"></i>${esc(q.name)}</td><td>${formatTime(q.time)}</td><td>${q.slot === 1 ? '' : `+${(q.time - pole).toFixed(3)}`}</td></tr>`).join('')}</tbody></table></div>`,
    };
  }
  const w = m.reward, place = w?.place ?? r.position, me = m.standings.find((q) => q.isPlayer);
  const earned = w ? [w.round !== null ? plural(w.points, 'point') : '', `${money(w.credits)} credits`].filter(Boolean).join(' and ') : '';
  return {
    label: 'Race result', first: r.season ? 'go:season' : 'restart',
    wall: `${title(place === 1 ? 'You won' : `You finished ${ordinal(place)}`, `${v}, ${plural(r.laps, 'lap')}.`)}${w ? `<p class="earned">${esc(earned)}${w.fastestLap ? `<span>Fastest lap: ${w.bonusPoints ? 'one extra point and ' : ''}${money(w.bonusCredits)} credits included.</span>` : ''}</p>` : ''}${list(
      ...(r.season
        ? [item('go:season', w?.seasonOver ? 'See the final table' : 'Next round', { go: true, detail: me ? `You are ${ordinal(me.place)}` : '', about: w?.seasonOver ? 'The season is over.' : 'On to the next circuit.' }), item('go:garage', 'Garage', { detail: `${money(m.career.credits)} credits`, about: 'Spend the winnings on the car.' }), item('home', 'Main menu')]
        : [item('restart', 'Race again', { go: true, about: 'Same circuit, same settings.' }), item('go:race', 'Change the race', { about: 'Another circuit, or different settings.' }), item('go:garage', 'Garage', { detail: `${money(m.career.credits)} credits`, about: 'Spend the winnings on the car.' }), item('home', 'Main menu')]),
    )}`,
    view: `<div class="stack two">${classification(m)}${r.season ? tableRows(m.standings) : ''}</div>`,
  };
}

function look(m: MenuModel): Page {
  const s = m.settings, v = venueById(m.pick), q = m.shot;
  return {
    label: `${v.name}, ${q.name}`, first: 'shot',
    wall: `${title(q.name, q.note)}${list(pick('shot', 'View', `${q.index + 1} of ${q.total}`), pick('light', 'Light', LIGHT_NAMES[s.light]), pick('weather', 'Weather', WEATHER_NAMES[s.weather]), item('race-here', `Race at ${v.name}`, { small: true }), item('back', 'Another circuit', { small: true }))}`,
  };
}

const PAGES = { home, season, circuit, setup, garage, options, pause, results, look };
export type ScreenName = keyof typeof PAGES;
export const page = (name: ScreenName, m: MenuModel): Page => PAGES[name](m);
/** The right-hand side alone, for screens where it follows the selection. */
export const aside = (name: ScreenName, m: MenuModel) => (name === 'garage' ? garageDeck(m) : circuitView(m));
/** Where you stand, along the top of every screen. */
export function statusBar(m: MenuModel) {
  const c = m.career, me = m.standings.find((r) => r.isPlayer)!, over = c.round >= CALENDAR.length;
  return `<span class="logo">Aftergrid</span><dl><div><dt>Season ${c.season}</dt><dd>${over ? 'Complete' : `Round ${c.round + 1} of ${CALENDAR.length}`}</dd></div><div><dt>Championship</dt><dd>${c.round ? `${ordinal(me.place)}, ${plural(me.points, 'point')}` : 'Not started'}</dd></div><div><dt>Credits</dt><dd>${money(c.credits)}</dd></div></dl>`;
}
export const pictureOf = PICTURE;
/** Loading: the circuit draws itself while five lamps come on, one for each fifth of the work. */
export const lamps = (share: number) => Array.from({ length: 5 }, (_, i) => `<i class="${share * 5 > i + 0.05 ? 'on' : ''}"></i>`).join('');
export const loadingPage = (id: string, label: string, share: number, picture: boolean) => `<div class="photo on"${picture ? ` style="background-image:url(${PICTURE(id)})"` : ''}></div><div class="loading">${courseMap(id, venueById(id).name, { trace: share })}<h1>${esc(venueById(id).name)}</h1><div class="share" aria-hidden="true">${Math.round(share * 100)}%</div><div class="lamps" aria-hidden="true">${lamps(share)}</div><p role="status">${esc(label)}</p></div>`;
export const keyHints = (device: MenuModel['device'], back: boolean, tabs: boolean) => device === 'touch' ? '' : (device === 'pad' ? [['A', 'Select'], ...(back ? [['B', 'Back']] : []), ...(tabs ? [['LB', ''], ['RB', 'Tabs']] : [])] : [['Enter', 'Select'], ...(back ? [['Esc', 'Back']] : []), ...(tabs ? [['Q', ''], ['E', 'Tabs']] : [])]).map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('');
export { carTop };
