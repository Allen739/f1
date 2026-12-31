import { keycap } from '../../src/ui/icons.ts';
import { noUpgrades } from '../../src/physics/upgrades.ts';
import { awardRace, defaultCareer, standings, type Career, type Reward } from '../../src/race/career.ts';
import { PAINTS } from '../../src/race/paints.ts';
import type { Result } from '../../src/race/session.ts';
import { LIVERIES } from '../../src/render/palette.ts';
import { previewShots } from '../../src/render/preview.ts';
import { TEAMS } from '../../src/rivals/teams.ts';
import { accent } from '../../src/ui/accent.ts';
import { Menu, type MenuModel } from '../../src/ui/menu.ts';
import type { ScreenName } from '../../src/ui/screens.ts';
import { defaultSettings } from '../../src/ui/settings.ts';

const q = new URLSearchParams(location.search),
  get = (k: string, d: string) => q.get(k) ?? d,
  paint = get('paint', 'signal'),
  own = PAINTS.find((p) => p.id === paint)!;
LIVERIES[0] = own.colours;
TEAMS[0].colour = own.colours[0];
accent(own.colours);
const race = (place: number, seed: number): Result[] => {
  const order = [1, 3, 2, 5, 4, 6, 7];
  order.splice(place - 1, 0, 0);
  return order.map((t, i) => ({
    place: i + 1,
    name: TEAMS[t].name,
    team: t,
    colour: LIVERIES[t][0],
    isPlayer: t === 0,
    time: i === 7 && seed === 3 ? null : 226.825 + i * 2.31 + ((i * 7.7 + seed) % 1.4),
    best: 74.397 + ((i * 3.3 + seed) % 2.1),
    laps: 3,
  }));
};
let career: Career = {
    ...defaultCareer(),
    paint,
    credits: 5250,
    upgrades: q.has('fresh') ? noUpgrades() : { power: 2, aero: 1, grip: 3, battery: 0, armour: 1 },
  },
  reward: Reward | null = null;
const rounds = Number(get('rounds', q.has('fresh') ? '0' : '3'));
for (let i = 0; i < rounds; i++)
  ({ career, reward } = awardRace(career, race([3, 1, 5, 2, 2, 1][i], i), { season: true, scale: 1 }));
if (q.has('slot')) career = { ...career, slot: Number(q.get('slot')) };
const settings = {
    ...defaultSettings(),
    ...(q.get('weather') ? { weather: q.get('weather') as 'Wet' } : {}),
    ...(q.get('light') ? { light: q.get('light') as 'Night' } : {}),
  },
  hurt = q.has('hurt'),
  venue = get('pick', 'port-maren'),
  kind = get('kind', 'race') as 'race',
  place = Number(get('place', '3')),
  shots = previewShots(venue),
  results = race(place, 1),
  screen = get('screen', 'home');
const model: MenuModel = {
  settings,
  career,
  standings: standings(career),
  purpose: get('purpose', 'race') as 'race',
  pick: venue,
  tab: get('tab', 'driving') as 'driving',
  part: get('part', 'power') as 'power',
  bests: q.has('fresh') ? {} : { 'port-maren': '1:14.397', 'pinar-airfield': '1:21.042' },
  backend: 'WebGPU',
  device: get('device', 'keys') as 'keys',
  capturing: null,
  colours: (t) => LIVERIES[t],
  paint,
  results,
  reward,
  sheet:
    kind === ('qualify' as string)
      ? results.map((r, i) => ({ ...r, slot: i + 1, time: 74.4 + i * 0.213 }))
      : null,
  shot: { index: 1, name: shots[1].name, note: shots[1].note, total: shots.length },
  confirm: q.get('confirm'),
  run: {
    kind,
    season: q.has('season'),
    venue,
    laps: 3,
    lap: 2,
    position: place,
    order: results.map((r, i) => ({
      team: r.team,
      name: r.name,
      colour: r.colour,
      isPlayer: r.isPlayer,
      gap: i ? `+${(i * 1.37).toFixed(1)}` : 'Leader',
    })),
    wings: hurt ? [0.42, 0.9, 0.1, 0.05] : [0, 0, 0, 0],
    engine: hurt ? 0.22 : 0,
    faults: hurt ? ['Front wing broken'] : [],
    clock: '0:41.220',
  },
};
document.querySelector<HTMLElement>('#world')!.style.backgroundImage = `url(/circuits/${venue}.webp)`;
const menu = new Menu(document.querySelector('#ui')!, {
  use: (k, dir) => {
    if (k.startsWith('tab:')) model.tab = k.slice(4) as 'driving';
    if (k === 'slotpick') settings.slot = dir;
    if (k === 'slot') settings.slot = ((settings.slot - 1 + dir + 8) % 8) + 1;
    if (k.startsWith('aids')) {
      const a = (
        { aidsSteering: 'steering', aidsTraction: 'traction', aidsAbs: 'abs', aidsAuto: 'autoGears' } as const
      )[k as 'aidsAbs'];
      settings.aids[a] = !settings.aids[a];
    }
    if (k in PAGES) show(PAGES[k]);
    else menu.show(menu.showing as ScreenName, () => model);
  },
  focus: (k) => {
    if (k.startsWith('pick:') && k.slice(5) !== model.pick) {
      model.pick = k.slice(5);
      menu.refreshView();
    }
    if (k.startsWith('buy:') && model.part !== k.slice(4)) {
      model.part = k.slice(4) as 'power';
      menu.refreshView();
    }
    if (k === 'paint' && model.part !== 'paint') {
      model.part = 'paint';
      menu.refreshView();
    }
  },
  back: () => show('home'),
  set: (k, v) => {
    if (k === 'volume') {
      settings.volume = Math.max(0, Math.min(1, Math.round(v * 10) / 10));
      menu.show('options', () => model, k);
    }
  },
  tick: () => {},
});
const PAGES: Record<string, ScreenName> = {
  'go:season': 'season',
  'go:race': 'circuit',
  'go:trial': 'circuit',
  'go:garage': 'garage',
  'go:look': 'look',
  'go:options': 'options',
  home: 'home',
};
const show = (name: ScreenName) => menu.show(name, () => model);
if (screen === 'hud') {
  // the race display over a race that has been running for a while, with a few things switched on by hand
  const [{ Circuit }, { Session }, { Hud }, { defaultSetup }, { Touch }] = await Promise.all([
    import('../../src/track/circuit.ts'),
    import('../../src/race/session.ts'),
    import('../../src/ui/hud.ts'),
    import('../../src/race/options.ts'),
    import('../../src/ui/touch.ts'),
  ]);
  const c = new Circuit(2, venue),
    s = new Session(c, null),
    hud = new Hud(c, document.querySelector('#ui')!, LIVERIES);
  hud.root.classList.add('on');
  hud.repairKey(keycap('R'));
  menu.hide();
  if (q.has('touch')) {
    const t = new Touch(() => {}, true);
    document.body.append(t.root);
    t.setActive(true);
  }
  if (q.has('trial')) s.practice(false, false, defaultSetup());
  else s.startRace(defaultSetup());
  const held = { steer: 0, throttle: 1, brake: 0, gearUp: false, gearDown: false, boost: false };
  for (let i = 0; i < Number(get('sec', '9')) * 60; i++) {
    s.step(held);
    if (i % 6 === 0) hud.update(s, 1, 0, 0.1);
  }
  if (hurt) {
    s.player.wings[0] = 0.4;
  }
  s.player.wake = q.has('tow') ? 1 : 0;
  for (let i = 0; i < 4; i++) hud.update(s, 0.8, 0.25, 0.1);
  if (q.has('toast')) {
    hud.toast({ kind: 'lap', text: '1:14.397', good: true });
    hud.toast({ kind: 'info', text: 'Driving help on' });
  }
  hud.meter(q.has('meter') ? '58 frames a second\n16.9 ms' : '');
  (window as unknown as { hud: unknown }).hud = hud;
} else if (screen === 'load') menu.progress(venue, 'Building the old town', Number(get('share', '0.62')));
else if (screen === 'fail') menu.fail('The graphics card did not answer.');
else menu.show(screen as ScreenName, () => model, q.get('at') ?? undefined);
(window as unknown as { menu: Menu; model: MenuModel }).menu = menu;
(window as unknown as { model: MenuModel }).model = model;
addEventListener('keydown', (e) => {
  const k = (
    {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
      Enter: 'ok',
      Escape: 'back',
      q: 'prev',
      e: 'next',
    } as const
  )[e.key as 'q'];
  if (k) {
    e.preventDefault();
    menu.nav(k);
  }
});
