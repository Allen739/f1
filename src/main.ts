import * as THREE from 'three/webgpu';
import { Sound } from './audio/sound.ts';
import { FixedClock } from './core/loop.ts';
import { clamp, lerp, lerpAngle, smooth } from './core/maths.ts';
import { PART_KEYS, STEP, type Car, type Pose } from './physics/car.ts';
import { specFor, type UpgradeKey } from './physics/upgrades.ts';
import { loadBest, saveBest } from './race/best.ts';
import {
  awardRace,
  buyUpgrade,
  CAREER_KEY,
  LEGACY_CAREER_KEY,
  nextSeason,
  parseCareer,
  PRIZE_SCALE,
  serialiseCareer,
  standings,
  type Career,
  type Reward,
} from './race/career.ts';
import {
  COMPANIES,
  DAMAGES,
  defaultSetup,
  DIFFICULTIES,
  LAPS,
  LIGHTS,
  WEATHERS,
  type Light,
  type RaceSetup,
} from './race/options.ts';
import { PAINTS, paintOpen, type Paint } from './race/paints.ts';
import { CALENDAR, rivalEdge, UNQUALIFIED_SLOT } from './race/season.ts';
import { Session, formatTime, type QualifyingTime } from './race/session.ts';
import { TEAMS } from './rivals/teams.ts';
import { CameraRig, VIEWS } from './render/cameras.ts';
import { Rain } from './render/rain.ts';
import { Effects } from './render/effects.ts';
import { LIVERIES, PATTERNS, MOODS, blendMood, overcast, type Mood } from './render/palette.ts';
import { previewShots, previewView, type PreviewView } from './render/preview.ts';
import { QUALITY, Stage, type CarView } from './render/stage.ts';
import { frameShowroom, type Showroom } from './render/showroom.ts';
import { look, setMood } from './render/surfaces.ts';
import { Circuit } from './track/circuit.ts';
import { isVenueId, VENUES } from './track/venues.ts';
import { Ground } from './track/surface.ts';
import { Hud, sentence } from './ui/hud.ts';
import { keycap, padcap } from './ui/icons.ts';
import { Input, type Action } from './ui/input.ts';
import { accent } from './ui/accent.ts';
import { Menu, type MenuModel } from './ui/menu.ts';
import type { Purpose, RunState, ScreenName, Tab } from './ui/screens.ts';
import { loadSettings, saveSettings, type PadBindings, type Settings } from './ui/settings.ts';
import { Touch } from './ui/touch.ts';
import { attachProbe, refreshProbe, type ProbeParts } from './probe.ts';
import { inject } from '@vercel/analytics';

// Other static hosts don't serve the Vercel Analytics script.
if (import.meta.env.PROD && import.meta.env.VERCEL_BUILD) inject();

const query = new URLSearchParams(location.search),
  canvas = document.querySelector('canvas')!,
  ui = document.querySelector<HTMLElement>('#ui')!;
const settings: Settings = loadSettings(query),
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** Storage can be missing or full in a private window. Everything then lasts for this visit only. */
const stored = <R>(use: (s: Storage) => R): R | null => {
  try {
    return use(localStorage);
  } catch {
    return null;
  }
};
let career: Career = parseCareer(stored((s) => s.getItem(CAREER_KEY) ?? s.getItem(LEGACY_CAREER_KEY)));
const saveCareer = () => stored((s) => s.setItem(CAREER_KEY, serialiseCareer(career)));

// ---- what is loaded and what is being driven
let circuit = new Circuit(2, settings.venue),
  session = newSession(circuit),
  rig = new CameraRig(circuit),
  clock = new FixedClock(STEP),
  hud: Hud,
  fx: Effects,
  rain: Rain;
let running = false,
  ready = false,
  loading = false,
  time = 0,
  lastLights = 0;
/** The run on track now: what kind it is, whether it counts for the season, and the light it is held in. */
let run: { kind: Purpose | 'qualify'; season: boolean; light: Light; setup: Partial<RaceSetup> } = {
  kind: 'look',
  season: false,
  light: settings.light,
  setup: {},
};
let reward: Reward | null = null,
  sheet: QualifyingTime[] | null = null;

// ---- what the menus are pointing at
let purpose: Purpose = 'race',
  pick = settings.venue,
  tab: Tab = 'driving',
  part: UpgradeKey | 'paint' = 'power',
  paint = career.paint,
  confirm: string | null = null,
  shot = 0,
  shotTime = 0,
  trail: ScreenName[] = [];
let capturing: keyof PadBindings | null = null,
  device: MenuModel['device'] = 'keys';
const bests = new Map<string, string | null>();

const stage = new Stage(canvas, query.has('gl')),
  sound = new Sound();
const menu = new Menu(ui, { use, focus, back, set: setLevel, tick: () => sound.tick() }),
  input = new Input(
    act,
    (k) => {
      sound.unlock();
      setDevice(input.device);
      if (capturing) {
        stopCapture();
        return;
      }
      menu.nav(k);
    },
    settings,
  );
const touch = new Touch(
  (a) => act(a as Action),
  query.has('touch'),
  () => setDevice('touch'),
);
input.touch = touch.state;
ui.append(touch.root);
if (touch.enabled) device = 'touch';
for (const ev of ['pointerdown', 'keydown', 'touchstart'])
  addEventListener(ev, () => sound.unlock(), { passive: true });
function setDevice(d: MenuModel['device']) {
  if (d === device) return;
  device = d;
  if (menu.open) render();
}

function newSession(c: Circuit) {
  const id = c.venue.id,
    s = new Session(
      c,
      stored((st) => loadBest(st, id, c.length)),
      specFor(career.upgrades),
    );
  s.onRecord = (lap, trace, lane) => {
    bests.set(id, formatTime(lap.time));
    stored((st) => saveBest(st, id, lap, trace, lane));
  };
  return s;
}
function bestAt(id: string) {
  if (!bests.has(id)) {
    const best =
      id === circuit.venue.id
        ? session.allTime
        : stored((st) => loadBest(st, id, new Circuit(2, id).length))?.lap;
    bests.set(id, best ? formatTime(best.time) : null);
  }
  return bests.get(id)!;
}
function applySettings() {
  session.aids = { ...settings.aids };
  touch.setGears(!settings.aids.autoGears);
  rig.baseFov = settings.fov;
  rig.view = settings.view;
  sound.setMuted(!settings.sound);
  sound.setLevels(settings.volume, settings.engineVolume, settings.effectsVolume);
  saveSettings(settings);
}
/** Dress the car in a paint scheme: the 3D car, the race display and the menus all read these colours. */
function dress(id: string) {
  paint = id;
  const { colours: c, pattern } = PAINTS.find((p) => p.id === id)!;
  LIVERIES[0] = c;
  PATTERNS[0] = pattern;
  TEAMS[0].colour = c[0];
  hud?.paint(c);
  moodStep = -1;
  accent(c);
}

// ---- menus
function runState(): RunState | null {
  if (!session) return null;
  const p = session.player,
    rows = session.raceOn ? session.order() : [];
  return {
    kind: run.kind,
    season: run.season,
    venue: circuit.venue.id,
    laps: session.raceLaps,
    lap: Math.min(session.raceLaps, session.lap + 1),
    position: session.position,
    order: rows.map((r, i) => ({
      team: r.team,
      name: TEAMS[r.team].name,
      colour: r.colour,
      isPlayer: r.isPlayer,
      gap: r.finished
        ? 'Finished'
        : i === 0
          ? 'Leader'
          : session.phase === 'grid'
            ? ''
            : `+${Math.max(0, r.gap).toFixed(1)}`,
    })),
    wings: p.wings,
    engine: p.engine,
    faults: p.faults.map(sentence),
    clock: formatTime(session.lapTime),
  };
}
const model = (): MenuModel => {
  const shots = previewShots(circuit.venue.id),
    at = ((shot % shots.length) + shots.length) % shots.length;
  return {
    settings,
    career,
    standings: standings(career),
    purpose,
    pick,
    tab,
    part,
    bests: Object.fromEntries(VENUES.map((v) => [v.id, bestAt(v.id)])),
    backend: stage.backend,
    device,
    capturing,
    colours: (team) => LIVERIES[team],
    paint,
    run: runState(),
    results: menu.showing === 'results' || trail.at(-1) === 'results' ? session.results() : [],
    reward,
    sheet,
    shot: { index: at, name: shots[at].name, note: shots[at].note, total: shots.length },
    confirm,
  };
};
const render = (at?: string) => {
  if (trail.length) menu.show(trail.at(-1)!, model, at);
};
/** Open a screen on top of the ones already visited, or start a fresh trail with `from`. */
function go(name: ScreenName, from?: ScreenName[]) {
  if (from) trail = [...from];
  confirm = null;
  trail.push(name);
  input.menuOpen = true;
  hud.root.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('aria-hidden', 'true');
  menu.show(name, model, name === 'circuit' ? `pick:${pick}` : undefined);
}
function back() {
  if (capturing) {
    stopCapture();
    return;
  }
  if (loading) return;
  if (trail.at(-1) === 'pause') {
    sound.back();
    resume();
    return;
  }
  if (trail.length < 2) {
    if (trail[0] === 'results') {
      sound.back();
      home();
    }
    return;
  }
  sound.back();
  const from = trail.pop()!;
  if (from === 'garage' && paint !== career.paint) dress(career.paint);
  confirm = null;
  const at = trail.at(-1)!;
  menu.show(at, model, menu.remembered(at));
}
function home() {
  running = false;
  reward = null;
  sheet = null;
  run = { kind: 'look', season: false, light: settings.light, setup: {} };
  session.practice(false);
  clearRun();
  quiet();
  hud.root.classList.remove('on');
  go('home', []);
}
const quiet = () => {
  sound.setPaused(true);
  hud.setPaused(true);
};

/** The selection moved: some screens show what it points at straight away. */
function focus(k: string) {
  if (confirm && k !== confirm) {
    confirm = null;
    queueMicrotask(() => render());
  }
  if (k.startsWith('pick:') && isVenueId(k.slice(5)) && k.slice(5) !== pick) {
    pick = k.slice(5);
    menu.refreshView();
  }
  if (k.startsWith('buy:') && part !== k.slice(4)) {
    part = k.slice(4) as UpgradeKey;
    menu.refreshView();
  }
  if (k === 'paint' && part !== 'paint') {
    part = 'paint';
    menu.refreshView();
  } else if (trail.at(-1) === 'garage' && paint !== career.paint && k.startsWith('buy:')) {
    dress(career.paint);
    queueMicrotask(() => render());
  }
}
const cycle = <V>(all: readonly V[], now: V, dir: number) =>
  all[(all.indexOf(now) + (dir || 1) + all.length) % all.length];
const AIDS = {
  aidsSteering: 'steering',
  aidsTraction: 'traction',
  aidsAbs: 'abs',
  aidsAuto: 'autoGears',
} as const;
/** Settings that slide: lowest, highest and one step. */
const LEVELS = {
  sensitivity: [0.5, 1.8, 0.1],
  deadzone: [0.02, 0.2, 0.01],
  fov: [50, 74, 2],
  volume: [0, 1, 0.1],
  engineVolume: [0, 1, 0.1],
  effectsVolume: [0, 1, 0.1],
} as const;
function setLevel(k: string, share: number) {
  const l = LEVELS[k as keyof typeof LEVELS];
  if (!l) return;
  const [lo, hi, by] = l,
    v = clamp(lo + Math.round((clamp(share) * (hi - lo)) / by) * by, lo, hi);
  if (Math.abs(v - settings[k as keyof typeof LEVELS]) < 1e-6) return;
  settings[k as keyof typeof LEVELS] = v;
  applySettings();
  sound.tick();
  render(k);
}
/** Try a paint on. Locked ones are shown on the car but not kept. */
function wear(p: Paint) {
  dress(p.id);
  if (paintOpen(p, career.wins, career.titles)) {
    career = { ...career, paint: p.id };
    saveCareer();
  }
  sound.tick();
  render('paint');
}
/** A menu control was pressed, or moved left (-1) or right (1). */
function use(k: string, dir: number) {
  if (!ready) return;
  const [verb, what = ''] = k.split(':'),
    done = () => {
      saveSettings(settings);
      sound.tick();
      render();
    };
  if (k === 'no') {
    sound.no();
    return;
  }
  if (verb === 'go') {
    sound.ui();
    const from: ScreenName[] | undefined =
      trail[0] === 'results' && what !== 'garage' && what !== 'options' ? ['home'] : undefined;
    if (from && what !== 'season') home();
    if (what === 'race' || what === 'trial' || what === 'look') {
      purpose = what;
      go('circuit', from);
      return;
    }
    if (what === 'garage' && run.season) part = 'power';
    go(what as ScreenName, what === 'season' ? ['home'] : undefined);
    return;
  }
  if (verb === 'pick') {
    sound.ui();
    pick = settings.venue = what;
    saveSettings(settings);
    if (purpose === 'look') {
      shot = 0;
      shotTime = 0;
      void load(what, () => go('look', ['home', 'circuit']));
    } else go('setup');
    return;
  }
  if (verb === 'tab') {
    sound.tick();
    tab = what as Tab;
    menu.show(
      'options',
      model,
      ({ driving: 'aidsSteering', controls: 'deadzone', picture: 'quality', sound: 'sound' } as const)[tab],
    );
    return;
  }
  if (verb === 'buy') {
    const next = buyUpgrade(career, what as UpgradeKey);
    if (next === career) {
      sound.no();
      return;
    }
    career = next;
    session.player.spec = specFor(career.upgrades);
    saveCareer();
    sound.buy();
    render(k);
    return;
  }
  if (verb === 'wear') {
    wear(PAINTS.find((p) => p.id === what)!);
    return;
  }
  if (verb === 'bind') {
    const which = what as keyof PadBindings;
    sound.ui();
    capturing = which;
    render(k);
    input.capture = (btn) => {
      if (btn !== 0 && btn !== 9) {
        const other = (Object.keys(settings.pad) as (keyof PadBindings)[]).find(
          (o) => o !== which && settings.pad[o] === btn,
        );
        if (other) settings.pad[other] = settings.pad[which];
        settings.pad[which] = btn;
        saveSettings(settings);
      }
      stopCapture();
    };
    return; // A and Start stay with the menus
  }
  if (k in LEVELS) {
    const key = k as keyof typeof LEVELS,
      [lo, hi, by] = LEVELS[key];
    settings[key] = clamp(Math.round((settings[key] + by * (dir || 1)) / by) * by, lo, hi);
    applySettings();
    done();
    return;
  }
  if (k in AIDS) {
    const a = AIDS[k as keyof typeof AIDS];
    settings.aids = { ...settings.aids, [a]: !settings.aids[a] };
    applySettings();
    done();
    return;
  }
  switch (k) {
    case 'back':
      back();
      return;
    case 'home':
      sound.ui();
      home();
      return;
    case 'difficulty':
      settings.difficulty = cycle(DIFFICULTIES, settings.difficulty, dir);
      done();
      return;
    case 'laps':
      settings.laps = cycle(LAPS, settings.laps, dir);
      done();
      return;
    case 'slot':
      settings.slot = ((settings.slot - 1 + (dir || 1) + 8) % 8) + 1;
      done();
      return;
    case 'slotpick':
      settings.slot = clamp(Math.round(dir), 1, 8);
      saveSettings(settings);
      sound.tick();
      render('slot');
      return;
    case 'light':
      settings.light = cycle(LIGHTS, settings.light, dir);
      done();
      return;
    case 'weather':
      settings.weather = cycle(WEATHERS, settings.weather, dir);
      done();
      return;
    case 'damage':
      settings.damage = cycle(DAMAGES, settings.damage, dir);
      done();
      return;
    case 'company':
      settings.company = cycle(COMPANIES, settings.company, dir);
      done();
      return;
    case 'view':
      settings.view = cycle(VIEWS, settings.view, dir);
      applySettings();
      rig.cut();
      done();
      return;
    case 'quality':
      setQuality(cycle(Object.keys(QUALITY), settings.quality, dir));
      done();
      return;
    case 'meter':
      settings.meter = !settings.meter;
      hud.meter('');
      done();
      return;
    case 'sound':
      settings.sound = !settings.sound;
      applySettings();
      done();
      return;
    case 'paint':
      wear(
        cycle(
          PAINTS,
          PAINTS.find((p) => p.id === paint)!,
          dir,
        ),
      );
      return;
    case 'shot':
      shot += dir || 1;
      shotTime = 0;
      sound.tick();
      render('shot');
      return;
    case 'race-here':
      sound.ui();
      purpose = 'race';
      go('setup', ['home', 'circuit']);
      return;
    case 'start':
      sound.ui();
      void start(purpose === 'trial' ? 'trial' : 'race', false);
      return;
    case 'season:qualify':
      sound.ui();
      void start('qualify', true);
      return;
    case 'season:race':
      sound.ui();
      void start('race', true);
      return;
    case 'season:next':
      sound.ui();
      career = nextSeason(career);
      saveCareer();
      render('season:qualify');
      return;
    case 'resume':
      sound.ui();
      resume();
      return;
    case 'restart':
    case 'leave':
      sound.ui();
      if (trail.at(-1) === 'pause' && run.kind === 'race' && confirm !== k) {
        confirm = k;
        render(k);
        return;
      }
      if (k === 'restart') restart();
      else {
        const season = run.season;
        home();
        if (season) go('season', ['home']);
      }
      return;
  }
}
function stopCapture() {
  const was = capturing;
  capturing = null;
  input.capture = null;
  if (was) render(`bind:${was}`);
}
function setQuality(q: string) {
  settings.quality = q;
  dyn.scale = guess();
  stage.setQuality(QUALITY[q]);
  stage.resize(innerWidth, innerHeight, dyn.scale);
}

/** Keys and buttons that work while driving. */
function act(a: Action) {
  if (!ready) return;
  if (a === 'pause') {
    if (running) pause();
    else if (trail.at(-1) === 'pause' && document.hasFocus()) resume();
    return;
  }
  if (!running) return;
  if (a === 'camera') {
    settings.view = cycle(VIEWS, settings.view, 1);
    rig.view = settings.view;
    rig.cut();
    saveSettings(settings);
  }
  if (a === 'recover') {
    session.recover();
    rig.cut();
  }
  if (a === 'restart') restart();
  if (a === 'aids') {
    const on = !Object.values(settings.aids).every(Boolean);
    settings.aids = { steering: on, traction: on, abs: on, autoGears: on };
    applySettings();
    hud.toast({ kind: 'info', text: on ? 'Driving help on' : 'Help off, manual gears' });
  }
  if (a === 'meter') {
    settings.meter = !settings.meter;
    hud.meter('');
    saveSettings(settings);
  }
  if (a === 'quality') {
    setQuality(cycle(Object.keys(QUALITY), settings.quality, 1));
    saveSettings(settings);
    hud.toast({ kind: 'info', text: `${QUALITY[settings.quality].name} quality` });
  }
}

// ---- starting, stopping and scoring
/** Load the circuit if it is not the one on stage, then put the car on the grid. */
async function start(kind: 'race' | 'trial' | 'qualify', season: boolean) {
  const round = season ? CALENDAR[career.round] : null;
  if (season && !round) return;
  const setup: Partial<RaceSetup> = round
    ? {
        laps: round.laps,
        slot: career.slot || UNQUALIFIED_SLOT,
        difficulty: settings.difficulty,
        weather: round.weather,
        damage: settings.damage,
        edge: rivalEdge(career.season),
      }
    : {
        ...defaultSetup(),
        laps: settings.laps,
        slot: settings.slot,
        difficulty: settings.difficulty,
        weather: settings.weather,
        damage: settings.damage,
      };
  await load(round?.venue ?? pick, () => {
    run = { kind, season, light: round?.light ?? settings.light, setup };
    begin();
  });
}
function begin() {
  reward = null;
  sheet = null;
  if (run.kind === 'race') session.startRace(run.setup);
  else if (run.kind === 'qualify') session.qualify(run.setup);
  else session.practice(settings.company === 'Practice car', settings.company === 'Ghost', run.setup);
  clearRun();
  resume();
  menu.wipe();
}
function restart() {
  if (run.kind === 'look') return;
  begin();
}
function pause() {
  if (!running) return;
  running = false;
  input.clear();
  quiet();
  go('pause', []);
}
function resume() {
  trail = [];
  confirm = null;
  menu.hide();
  running = true;
  last = performance.now();
  sound.setPaused(false);
  hud.root.classList.add('on');
  hud.setPaused(false);
  hud.root.removeAttribute('aria-hidden');
  canvas.removeAttribute('aria-hidden');
  input.menuOpen = false;
  input.clear();
  canvas.focus({ preventScroll: true });
}
function finish() {
  running = false;
  input.clear();
  quiet();
  hud.root.classList.remove('on');
  if (run.kind === 'qualify') {
    sheet = session.qualifyingSheet(career.season * 10 + career.round);
    const slot = sheet.find((q) => q.isPlayer)!.slot;
    career = { ...career, slot: career.slot ? Math.min(career.slot, slot) : slot };
    saveCareer();
    sound.fanfare(slot);
  } else if (session.raceOn) {
    session.settle();
    const out = awardRace(career, session.results(), {
      season: run.season,
      scale: PRIZE_SCALE[session.difficulty],
    });
    career = out.career;
    reward = out.reward;
    saveCareer();
    sound.fanfare(reward.place);
  }
  resultTime = 0;
  go('results', []);
  menu.wipe();
}
function clearRun() {
  for (const m of mark) m.on = false;
  debt.fill(0);
  steamDebt.fill(0);
  oilDebt.fill(0);
  fx.clear();
  hud.clearToasts();
  rig.cut();
  input.clear();
}

/** Put a circuit on stage, showing it being painted while it is built. Does nothing but continue if it is there already. */
async function load(id: string, then: () => void) {
  if (loading) return;
  if (ready && id === circuit.venue.id) {
    then();
    return;
  }
  loading = true;
  ready = running = false;
  input.clear();
  input.menuOpen = true;
  const t0 = performance.now(),
    progress = (l: string, s: number) => menu.progress(id, l, s);
  try {
    progress('Drawing the circuit', 0.02);
    await new Promise((r) => setTimeout(r, 30));
    if (hud) {
      quiet();
      fx.dispose();
      rain.dispose();
      hud.destroy();
      circuit = new Circuit(2, id);
      session = newSession(circuit);
      rig = new CameraRig(circuit);
      clock = new FixedClock(STEP);
    }
    lastLights = 0;
    time = 0;
    dyn.sum = dyn.n = dyn.good = dyn.wait = dyn.fail = dyn.worst = 0;
    await stage.load(circuit, QUALITY[settings.quality], progress);
    fx = new Effects(stage);
    rain = new Rain(stage);
    hud = new Hud(circuit, ui, LIVERIES);
    ui.append(menu.root);
    dress(paint);
    stage.setQuality(QUALITY[settings.quality]);
    stage.resize(innerWidth, innerHeight, dyn.scale);
    session.practice(false);
    applySettings();
    rig.update(stage.camera, session.player, session.player.pose, 0, 0, false);
    stage.setCars([view(session.player.pose, 0, 0)]);
    await stage.warm(progress);
    probeState.loadMs = performance.now() - t0;
    last = performance.now();
    loading = false;
    ready = true;
    refreshProbe(probeParts());
    then();
  } catch (e) {
    loading = false;
    ready = false;
    console.error(e);
    menu.fail(e instanceof Error ? e.message : String(e));
  }
}
const probeParts = (): ProbeParts => ({
  session,
  stage,
  rig,
  dyn,
  frame,
  act,
  use,
  settings,
  menu,
  career: () => career,
  setCareer: (c) => {
    career = c;
    dress(c.paint);
    session.player.spec = specFor(c.upgrades);
    render();
  },
  setShot: (i) => {
    shot = i;
    shotTime = 0;
  },
  start,
  audio: sound,
  isRunning: () => running,
  input: () => input.controls,
});

// ---- drawing between physics steps
const blank = (): Pose => ({
  x: 0,
  y: 0,
  h: 0,
  heading: 0,
  pitch: 0,
  roll: 0,
  steer: 0,
  wheelH: new Float64Array(4),
  spin: new Float64Array(4),
});
const poses = Array.from({ length: 8 }, blank),
  previewCar = blank(),
  ghostCar = blank(),
  WHOLE = new Float64Array(8);
const mixPose = (c: Car, a: number, out: Pose) => {
  const p = c.last,
    q = c.pose;
  out.x = lerp(p.x, q.x, a);
  out.y = lerp(p.y, q.y, a);
  out.h = lerp(p.h, q.h, a);
  out.heading = lerpAngle(p.heading, q.heading, a);
  out.pitch = lerp(p.pitch, q.pitch, a);
  out.roll = lerp(p.roll, q.roll, a);
  out.steer = lerp(p.steer, q.steer, a);
  for (let i = 0; i < 4; i++) {
    out.wheelH[i] = lerp(p.wheelH[i], q.wheelH[i], a);
    out.spin[i] = lerp(p.spin[i], q.spin[i], a);
  }
  return out;
};
const X = [1.93, 1.93, -1.57, -1.57],
  Y = [0.8, -0.8, 0.77, -0.77];
const view = (p: Pose, team: number, light: number, ghost = 0): CarView => {
  const car = team === 0 ? session.player : session.raceOn ? session.rivals[team - 1] : session.spar;
  return {
    x: p.x,
    y: p.h,
    z: -p.y,
    heading: p.heading,
    pitch: p.pitch,
    roll: p.roll,
    steer: p.steer,
    spin: p.spin,
    lift: X.map((x, i) => p.wheelH[i] - (p.h + p.pitch * x + p.roll * Y[i])),
    team,
    light,
    ghost,
    wings: car.wings,
    lost: car.lost,
  };
};

// ---- what the tyres and walls leave behind, once per physics step
const mark = Array.from({ length: 32 }, () => ({ on: false, x: 0, y: 0, h: 0 })),
  debt = new Float64Array(32),
  steamDebt = new Float64Array(8),
  oilDebt = new Float64Array(8);
const PART_SET: ReadonlySet<string> = new Set(PART_KEYS);
function effects(c: Car, base: number, player: boolean) {
  const P = c.pose,
    ch = Math.cos(P.heading),
    sh = Math.sin(P.heading),
    wx = ch * c.vx - sh * c.vy,
    wy = sh * c.vx + ch * c.vy;
  for (let i = 0; i < 4; i++) {
    const x = P.x + ch * X[i] - sh * Y[i],
      y = P.y + sh * X[i] + ch * Y[i],
      h = P.wheelH[i],
      m = mark[base + i],
      sl = c.slide[i] * clamp(c.load[i] / 1800, 0, 1.4),
      hard = smooth(1.6, 7, sl);
    if (hard > 0.12 && c.contact[i].kind !== Ground.Apron) {
      if (!m.on) {
        m.on = true;
        m.x = x;
        m.y = y;
        m.h = h;
      } else if (Math.hypot(x - m.x, y - m.y) > 0.55) {
        fx.skid(m.x, m.h, -m.y, x, h, -y, i < 2 ? 0.14 : 0.19, hard);
        m.x = x;
        m.y = y;
        m.h = h;
      }
    } else m.on = false;
    debt[base + i] += STEP * (hard > 0.25 ? 10 + 26 * hard : 0);
    if (debt[base + i] > 1) {
      debt[base + i] = 0;
      fx.smoke(x, h, -y, wx, -wy, hard, time);
    }
    if (i > 1 && c.wet > 0.05 && c.speed > 12) {
      debt[base + i] += STEP * c.wet * smooth(12, 60, c.speed) * (player ? 15 : 24);
      if (debt[base + i] > 1) {
        debt[base + i] = 0;
        fx.spray(x - ch * 0.4, h, -(y - sh * 0.4), wx, -wy, smooth(12, 75, c.speed), player, time);
      }
    }
    if (c.wet < 0.4 && c.contact[i].kind === Ground.Apron && c.speed > 9) {
      debt[base + i] += STEP * 7;
      if (debt[base + i] > 1) {
        debt[base + i] = 0;
        fx.dust(x, h, -y, wx, -wy, time);
      }
    }
  }
  if (c.hit.floor > 0.16 && Math.random() < 0.4)
    fx.sparks(P.x - ch * 1.2, P.h, -(P.y - sh * 1.2), wx, -wy, 1, time);
  const impact = Math.max(c.hit.wall, c.hit.bump);
  if (impact > 0.65) {
    fx.sparks(c.hit.x, P.h + 0.22, -c.hit.y, wx, -wy, Math.min(24, 2 + Math.round(impact * 1.6)), time);
    if (impact > 8 && c.damage > 0.025) fx.fragments.burst(c, base / 4, wx, wy, impact);
    if (impact > 6)
      for (let i = 0; i < Math.min(5, Math.floor(impact * 0.3)); i++)
        fx.impactSmoke(c.hit.x, P.h + 0.15, -c.hit.y, wx, -wy, 0.9, time);
  }
  if (player && impact > 5 && !reducedMotion.matches) stage.ink.shake.value = clamp(impact / 75, 0, 0.24);
  if (player && impact > 1.2 && !reducedMotion.matches) rig.kick(clamp(impact / 10));
  // Coolant leaks hiss white steam from the nose; a sick engine trails oil smoke and, when it lets go, flame.
  const slot = base >> 2;
  if (c.cooling > 0.4) {
    steamDebt[slot] += STEP * (4 + 9 * c.cooling);
    if (steamDebt[slot] >= 1) {
      steamDebt[slot] = 0;
      fx.steam(P.x + ch * 1.12, P.h + 0.34, -(P.y + sh * 1.12), wx, -wy, Math.min(1.2, c.cooling), time);
    }
  }
  if (c.engine >= 0.55 || c.engineFailed) {
    oilDebt[slot] += STEP * (5 + 10 * c.engine) * (c.engineFailed ? 1.7 : 1);
    if (oilDebt[slot] >= 1) {
      oilDebt[slot] = 0;
      fx.oil(
        P.x - ch * 1.0,
        P.h + 0.44,
        -(P.y - sh * 1.0),
        wx,
        -wy,
        Math.min(1.25, 0.3 + c.engine),
        time,
        c.engine >= 0.9,
      );
    }
  }
}
/** Consume fresh breakages once: spray panels and smoke, chime the dash, and tell the player what just fell off. */
function drainEvents(c: Car, team: number) {
  if (!c.events.length) return;
  const P = c.pose,
    ch = Math.cos(P.heading),
    sh = Math.sin(P.heading),
    wx = ch * c.vx - sh * c.vy,
    wy = sh * c.vx + ch * c.vy;
  const racer = team > 0 && session.raceOn ? session.racers[team - 1] : null,
    touched = c.hit.wall + c.hit.bump > 0;
  for (const ev of c.events.splice(0)) {
    if (PART_SET.has(ev.kind)) {
      fx.fragments.burst(c, team, wx, wy, ev.severe ? 16 : 9, true);
      const ix = touched ? c.hit.x : P.x,
        iy = touched ? c.hit.y : P.y;
      fx.impactSmoke(ix, P.h + 0.32, -iy, wx, -wy, 0.65, time);
      fx.sparks(ix, P.h + 0.3, -iy, wx, -wy, 8, time);
      if (team === 0) sound.cue('break');
    } else if (ev.severe && team === 0) sound.cue('warn');
    if (team === 0)
      hud.toast({
        kind: 'info',
        text:
          ev.kind === 'engine' && ev.text.includes('failure') ? `${ev.text}, repair it to carry on` : ev.text,
      });
    else if (
      ev.severe &&
      racer &&
      ((ev.kind === 'engine' && ev.text.includes('failure')) || ev.kind === 'nose' || ev.kind === 'rearWing')
    )
      session.news.push({ kind: 'info', text: `${racer.name}: ${ev.text.toLowerCase()}` });
  }
}

/** Time of day follows the leader's share of the race: golden hour, dusk, then under the lamps. Below zero is a clear day that stays put. */
let moodStep = -1;
function mood(progress: number, wet: number) {
  const step = progress < 0 ? -2 : Math.round(clamp(progress, 0, 1) * 600),
    cloud = Math.round(smooth(0, 0.7, wet) * 60),
    key = step * 100 + cloud,
    sky = (m: Mood) => setMood(cloud ? blendMood(m, overcast(m), cloud / 60) : m);
  if (key === moodStep) return;
  moodStep = key;
  if (step < 0) {
    sky(MOODS.day);
    look.hype.value = 0.45;
    return;
  }
  const p = step / 600,
    night = smooth(0.5, 0.72, p);
  sky(
    night > 0
      ? blendMood(MOODS.dusk, MOODS.night, night)
      : blendMood(MOODS.golden, MOODS.dusk, smooth(0.16, 0.36, p)),
  );
  look.hype.value = 0.3 + 0.5 * p;
}

// ---- render scale follows the frame rate, so a busy laptop gets softer instead of slower
const dyn = {
  scale: 1,
  sum: 0,
  n: 0,
  good: 0,
  wait: 0,
  fail: 0,
  ms: 16.7,
  worst: 0,
  on: !query.has('fixed'),
};
/** Where to start before anything has been measured: full sharpness, or a little under it on a big screen. The last race's answer is kept for the next. */
function guess() {
  return !dyn.on || innerWidth * innerHeight * devicePixelRatio ** 2 < 1.5e6 ? 1 : 0.85;
}
function adapt(ms: number) {
  if (ms > 200) return;
  dyn.sum += ms;
  dyn.n++;
  dyn.worst = Math.max(dyn.worst, ms);
  if (dyn.n < 30) return;
  const mean = dyn.sum / dyn.n;
  dyn.ms = mean;
  dyn.sum = dyn.n = 0;
  if (settings.meter)
    hud.meter(
      `${(1000 / mean).toFixed(0)} fps  ${mean.toFixed(1)} ms  worst ${dyn.worst.toFixed(0)}\n${stage.backend}  ${Math.round(stage.height * stage.quality.scale * dyn.scale)} lines\n${stage.renderer.info.render.drawCalls} draws  ${(stage.renderer.info.render.triangles / 1000).toFixed(0)}k triangles`,
    );
  dyn.worst = 0;
  if (!dyn.on) return;
  if (mean > 17.8) {
    dyn.good = 0;
    if (dyn.scale > 0.56) {
      if (dyn.wait > 0) {
        dyn.fail = Math.min(6, dyn.fail + 1);
      }
      dyn.scale = Math.max(0.55, dyn.scale - (mean > 21 ? 0.12 : 0.06));
      stage.resize(innerWidth, innerHeight, dyn.scale);
    }
    dyn.wait = 0;
  } else {
    dyn.good++;
    dyn.wait = Math.max(0, dyn.wait - 1);
    if (dyn.good > 6 * (1 + dyn.fail) && dyn.scale < 1) {
      dyn.scale = Math.min(1, dyn.scale + 0.05);
      stage.resize(innerWidth, innerHeight, dyn.scale);
      dyn.good = 0;
      dyn.wait = 4;
    }
  }
}

let last = performance.now(),
  idle = 0,
  resultTime = 0;
const eye = new THREE.Vector3(),
  ahead = new THREE.Vector3(),
  showroom: Showroom = {
    angle: 0.7,
    height: 1.2,
    radius: 11,
    aim: 0.6,
    x: 0,
    y: 0,
    size: 5.4,
    drop: 0,
    ready: false,
  };
/** One drawn frame covering `dt` seconds. */
function frame(dt: number, draw = true) {
  if (!ready) return;
  input.poll();
  touch.setActive(running);
  stage.ink.shake.value *= Math.exp(-dt * 18);
  let wall = 0,
    bump = 0;
  if (running) {
    clock.advance(dt, () => {
      time += STEP;
      input.step(STEP, session.player.kmh);
      fx.fragments.step(circuit, STEP);
      session.step(probeState.auto ? session.pilot.drive(session.player, STEP) : input.controls);
      if (session.phase !== 'grid') {
        if (session.awaitingClassification) return;
        wall = Math.max(wall, session.player.hit.wall);
        bump = Math.max(bump, session.player.hit.bump);
        effects(session.player, 0, true);
        drainEvents(session.player, 0);
        if (session.raceOn) {
          for (let i = 0; i < session.rivals.length; i++)
            if (!session.racers[i].finished) {
              effects(session.rivals[i], 4 + i * 4, false);
              drainEvents(session.rivals[i], i + 1);
            }
        } else if (session.sparOn) {
          effects(session.spar, 4, false);
          drainEvents(session.spar, 1);
        }
      }
    });
    for (const n of session.news.splice(0)) hud.toast(n);
    if (session.phase === 'grid') {
      if (session.lights !== lastLights) {
        lastLights = session.lights;
        if (lastLights > 0) sound.cue('light');
      }
    } else if (lastLights !== 0) {
      if (lastLights > 0) sound.cue('go');
      lastLights = 0;
    }
    if (session.phase === 'done' && running) finish();
  }
  // A photograph covers the world on some screens, and a paused race does not move: neither needs sixty frames a second.
  const screen = menu.showing;
  idle += dt;
  if (!draw || menu.covers || (screen === 'pause' && idle < 0.12)) return;
  idle = 0;

  const touring = screen === 'look',
    posing =
      screen === 'home' ||
      screen === 'garage' ||
      (screen === 'options' && !trail.includes('pause')) ||
      screen === 'results',
    auto = probeState.auto,
    still = reducedMotion.matches;
  let p: Pose,
    pv: PreviewView | null = null;
  if (touring) {
    const shots = previewShots(circuit.venue.id);
    shotTime = still ? 0 : shotTime + dt;
    pv = previewView(circuit, shots[((shot % shots.length) + shots.length) % shots.length], shotTime, still);
    p = previewCar;
    p.x = pv.carX;
    p.y = pv.carY;
    p.h = pv.carH;
    p.heading = pv.heading;
    p.pitch = p.roll = 0;
    p.steer = pv.steer;
    p.wheelH.fill(pv.carH);
    p.spin.fill(0);
  } else p = mixPose(session.player, clock.alpha, poses[0]);
  const braking =
      !touring && session.player.vx > 1 && (auto ? session.pilot.out.brake : input.controls.brake) > 0.05,
    cars: CarView[] = [view(p, 0, braking && !posing ? 1 : 0.25)];
  if (!touring && !posing) {
    if (session.raceOn) {
      for (let i = 0; i < session.rivals.length; i++) {
        if (session.racers[i].finished) continue;
        const r = session.rivals[i],
          q = mixPose(r, clock.alpha, poses[1 + i]);
        cars.push(view(q, i + 1, r.vx > 1 && (session.racers[i]?.driver.out.brake ?? 0) > 0.05 ? 1 : 0.25));
      }
    } else if (session.sparOn) {
      const q = mixPose(session.spar, clock.alpha, poses[1]);
      cars.push(view(q, 1, 0.25, near(p, q, 1.35, 0.85)));
    } else if (session.ghost(ghostCar))
      cars.push({
        ...view(ghostCar, 0, 0.25, 0.5 + 0.5 * near(p, ghostCar, 2.4, 1)),
        wings: WHOLE,
        lost: WHOLE,
      });
  }
  const light = touring || (posing && screen !== 'results') ? settings.light : run.light;
  stage.setCars(cars);
  look.wet.value = touring
    ? settings.weather === 'Wet'
      ? 1
      : settings.weather === 'Changeable'
        ? 0.45
        : 0
    : screen === 'home' || screen === 'garage'
      ? 0
      : session.wet;
  mood(
    light === 'Cycle'
      ? touring || (posing && screen !== 'results')
        ? 0.06
        : session.progress
      : light === 'Night'
        ? 1
        : light === 'Sunset'
          ? 0.4
          : light === 'Day'
            ? -1
            : 0,
    look.wet.value,
  );
  look.time.value = time;
  look.inside.value = !posing && !touring && settings.view === 'cockpit' ? 1 : 0;
  const v = session.player.speed;
  stage.ink.speed.value =
    posing || touring || settings.view === 'tv'
      ? 0
      : smooth(45, 80, v) * 0.78 + clamp(session.player.wake) * 0.32 * smooth(35, 62, v);
  look.rush.value = posing || touring ? 0 : v;
  stage.ink.depth.value = posing && !touring ? 8.5 : 0;
  stage.ink.shutter.value = posing || touring || reducedMotion.matches ? 0 : 0.75;
  fx.fragments.draw();
  stage.ink.drops.value =
    still || (settings.view === 'tv' && !posing)
      ? 0
      : look.wet.value * (posing || touring ? 0.35 : 1) * (1 - rain.roof.value);
  const cam = stage.camera,
    wide = cam.aspect > 1;
  if (touring && pv) {
    const fov = cam.aspect < 1.2 ? Math.min(92, (pv.fov * 1.12) / Math.max(0.62, cam.aspect)) : pv.fov;
    cam.position.set(pv.camX, pv.camH, -pv.camY);
    cam.up.set(0, 1, 0);
    cam.lookAt(pv.lookX, pv.lookH, -pv.lookY);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    if (wide) cam.rotateY(Math.atan(0.2 * cam.aspect * Math.tan((cam.fov * Math.PI) / 360)));
    else cam.rotateX(-Math.atan(0.5 * Math.tan((cam.fov * Math.PI) / 360)));
    look.time.value = shotTime;
    eye.set(p.x, p.h, -p.y);
  } else if (posing) {
    const out =
      screen === 'results'
        ? session.position <= 3
          ? 'cheer'
          : 'stand'
        : screen === 'home' || (screen === 'garage' && part === 'paint')
          ? 'stand'
          : null;
    stage.driver(out);
    look.inside.value = out ? 1 : 0; // out of the car, so not in it
    if (!still) {
      showTime += dt;
      resultTime += dt;
    }
    look.time.value = showTime;
    frameShowroom(
      cam,
      showroom,
      p,
      screen === 'garage' ? part : screen === 'results' ? 'results' : 'home',
      screen === 'results' ? resultTime : showTime,
      dt,
      still,
    );
    eye.set(p.x, p.h, -p.y);
  } else {
    stage.driver(null);
    showroom.ready = false;
    rig.update(cam, session.player, p, time, running ? dt : 0, input.lookBack);
    if (!running && wide) cam.rotateY(Math.atan(0.3 * cam.aspect * Math.tan((cam.fov * Math.PI) / 360))); // beside the wall of choices, not behind it
    if (settings.view === 'tv') eye.set(p.x, p.h, -p.y);
    else eye.copy(cam.position);
  }
  probeState.camera?.(cam);
  cam.getWorldDirection(ahead);
  ahead.y = 0;
  ahead.normalize();
  if (touring) ahead.multiplyScalar(0.5);
  else if (posing) ahead.multiplyScalar(0.12);
  else if (settings.view === 'tv') ahead.multiplyScalar(0.3);
  rain.update(
    running || touring || posing ? dt : 0,
    look.wet.value,
    !touring && !posing && circuit.tunnel[session.player.centre.index] === 1,
  );
  stage.render(eye, ahead);

  const c = auto ? session.pilot.out : input.controls,
    me = session.player;
  hud.repairKey(
    device === 'touch' ? '' : input.device === 'pad' ? padcap(settings.pad.recover) : keycap('R'),
  );
  hud.update(session, c.throttle, c.brake, running ? dt : 0);
  sound.update(
    {
      rpm: session.phase === 'grid' ? session.revs : me.rpm,
      throttle: c.throttle,
      brake: c.brake,
      speed: me.speed,
      gear: me.gear,
      rho: Math.max(...me.rho),
      slide: Math.max(...me.slide),
      wake: me.wake,
      kerb: me.hit.kerb,
      wall,
      bump,
      tunnel: circuit.tunnel[me.centre.index] ? 1 : 0,
      raceOn: session.raceOn,
      paused: !running,
      engine: me.engine,
      cooling: me.cooling,
      boost: me.boost,
      wet: session.wet,
      others: running ? heard(p) : [],
    },
    running ? dt : 0,
  );
  if (running)
    input.rumble(
      wall * 0.2 + me.hit.kerb * smooth(5, 30, v) * 0.35 + bump * 0.12,
      clamp((Math.max(...me.rho) - 0.95) * 0.7) * smooth(5, 15, v),
      time,
    );
}
let showTime = 0;
/** How close another car is, from 0 beyond `far` car lengths to 1 at `close`, so it can break up into dots instead of blocking the view. */
const near = (p: Pose, q: Pose, far: number, close: number) => {
  const ch = Math.cos(p.heading),
    sh = Math.sin(p.heading),
    dx = q.x - p.x,
    dy = q.y - p.y;
  return smooth(far, close, Math.hypot((dx * ch + dy * sh) / 5.4, (dy * ch - dx * sh) / 2.1));
};
/** The two nearest engines, placed around the player: how far, which side, and how fast they are closing. */
function heard(p: Pose) {
  const me = session.player,
    ch = Math.cos(p.heading),
    sh = Math.sin(p.heading),
    vx = ch * me.vx - sh * me.vy,
    vy = sh * me.vx + ch * me.vy,
    others = session.raceOn
      ? session.racers.filter((r) => !r.finished).map((r) => r.car)
      : session.sparOn
        ? [session.spar]
        : [];
  return others
    .map((c) => {
      const q = c.pose,
        dx = q.x - p.x,
        dy = q.y - p.y,
        d = Math.max(1, Math.hypot(dx, dy)),
        qc = Math.cos(q.heading),
        qs = Math.sin(q.heading),
        wx = qc * c.vx - qs * c.vy - vx,
        wy = qs * c.vx + qc * c.vy - vy;
      return {
        distance: d,
        side: clamp(((dx * sh - dy * ch) / d) * 1.1, -1, 1),
        closing: -(wx * dx + wy * dy) / d,
        rpm: c.rpm,
        id: c === session.spar ? 0 : session.rivals.indexOf(c) + 1,
      };
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 2);
}

const probeState = attachProbe(probeParts());
await document.fonts.load('italic 900 100px Aftergrid', 'A7').catch(() => []); // boards and race numbers are drawn with it
await load(circuit.venue.id, () => {
  dyn.scale = guess();
  stage.resize(innerWidth, innerHeight, dyn.scale);
  home();
  addEventListener('resize', () => stage.resize(innerWidth, innerHeight, dyn.scale));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && running) pause();
  });
  const loop = (now: number) => {
    const ms = now - last;
    last = now;
    if (!probeState.manual) {
      frame(clamp(ms / 1000, 0, 0.1));
      if (running) adapt(ms);
      probeState.tick(ms);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
});
