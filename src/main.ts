import * as THREE from 'three/webgpu';
import { Sound } from './audio/sound.ts';
import { FixedClock } from './core/loop.ts';
import { clamp, lerp, lerpAngle, smooth } from './core/maths.ts';
import { PART_KEYS, STEP, type Car, type Pose } from './physics/car.ts';
import { loadBest, saveBest, type SavedBest } from './race/best.ts';
import { awardRace, CAREER_KEY, LEGACY_CAREER_KEY, defaultCareer, parseCareer, serialiseCareer, standings, type Career, type Reward } from './race/career.ts';
import { MOODS, blendMood } from './render/palette.ts';
import { Session, formatTime, type Result } from './race/session.ts';
import { CameraRig, VIEWS } from './render/cameras.ts';
import { Effects } from './render/effects.ts';
import { previewShots, previewView, type PreviewView } from './render/preview.ts';
import { QUALITY, Stage, type CarView } from './render/stage.ts';
import { look, setMood } from './render/surfaces.ts';
import { Circuit } from './track/circuit.ts';
import { isVenueId, VENUES } from './track/venues.ts';
import { Ground } from './track/surface.ts';
import { coursePlate } from './ui/course.ts';
import { Hud } from './ui/hud.ts';
import { Input, type Action } from './ui/input.ts';
import { Menu, type MenuState } from './ui/menu.ts';
import { loadSettings, saveSettings, type PadBindings, type Settings } from './ui/settings.ts';
import { Touch } from './ui/touch.ts';
import { attachProbe, refreshProbe, type ProbeParts } from './probe.ts';

const query = new URLSearchParams(location.search), canvas = document.querySelector('canvas')!, ui = document.querySelector<HTMLElement>('#ui')!;
const settings: Settings = loadSettings(query);
const readBest = (c: Circuit): SavedBest | null => { try { return loadBest(localStorage, c.venue.id, c.length); } catch { return null; } };
const bindRecord = (s: Session) => { const id = s.circuit.venue.id; s.onRecord = (lap, trace) => { try { saveBest(localStorage, id, lap, trace); } catch { /* private window: the record lasts for this visit */ } }; };
let circuit = new Circuit(2, settings.venue), route = coursePlate(circuit);
let record: SavedBest | null = readBest(circuit);
let career: Career = defaultCareer(); try { career = parseCareer(localStorage.getItem(CAREER_KEY) ?? localStorage.getItem(LEGACY_CAREER_KEY)); } catch { career = defaultCareer(); }
let reward: Reward | null = null;
let session = new Session(circuit, record), rig = new CameraRig(circuit), clock = new FixedClock(STEP);
const stage = new Stage(canvas, query.has('gl'));
const menu = new Menu(ui, (a) => act(a as Action), (key, value) => set(key, value), circuit.venue), input = new Input((a) => act(a), settings), sound = new Sound();
const touch = new Touch((a) => act(a as Action), query.has('touch'), () => { const hint = ui.querySelector('.panel .pad'); if (hint) hint.textContent = 'Use the on-screen controls to drive.'; });
input.touch = touch.state; ui.append(touch.root);
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => sound.unlock(), { passive: true });
let hud: Hud, fx: Effects, running = false, ready = false, switching = false, time = 0, capturing: keyof PadBindings | null = null, lastLights = 0;
let previewIndex = 0, previewTime = 0;

function applySettings() {
  session.aids = { ...settings.aids };
  rig.baseFov = settings.fov;
  sound.setMuted(!settings.sound);
  saveSettings(settings);
}
bindRecord(session);
applySettings();

function menuState(results?: Result[]): MenuState {
  return {
    route, position: session.position, lap: Math.min(session.raceLaps,session.lap+1),
    front: session.player.frontDamage, rear: session.player.rearDamage, faults: session.player.faults,
    distance: (circuit.length / 1000).toFixed(3), race: session.raceOn, backend: stage.backend,
    venueName: circuit.venue.name, venueSeries: circuit.venue.series, venueTagline: circuit.venue.tagline, raceLaps: session.raceLaps,
    best: session.allTime ? formatTime(session.allTime.time) : '',
    settings, capturing, results, touch: touch.enabled,
    career, standings: standings(career), reward: reward ?? undefined,
    preview: (() => { const shots = previewShots(circuit.venue.id), at = previewIndex % shots.length, shot = shots[at]; return { index: at, name: shot.name, note: shot.note, shots: shots.map(({ name, note }) => ({ name, note })) }; })(),
  };
}
/** Repaint whichever panel is open, keeping the current mode and captured gamepad button. */
function renderMenu() {
  if (!menu.open) { input.menuOpen = false; input.preview = false; return; }
  const mode = menu.showing === 'results' ? 'results' : menu.showing === 'preview' ? 'preview' : menu.showing === 'pause' ? 'pause' : 'title';
  menu.show(mode, menuState(mode === 'results' ? session.results() : undefined));
  input.menuOpen = true; input.preview = mode === 'preview';
}
function openMenu(mode: 'title' | 'preview' | 'pause' | 'results') {
  menu.show(mode, menuState(mode === 'results' ? session.results() : undefined));
  input.menuOpen = true; input.preview = mode === 'preview';
  hud.root.setAttribute('aria-hidden', 'true'); canvas.setAttribute('aria-hidden', 'true');
}
function shotCount() { return previewShots(circuit.venue.id).length; }
function stepPreview(delta: number) {
  previewIndex = ((previewIndex + delta) % shotCount() + shotCount()) % shotCount();
  previewTime = 0; renderMenu();
}
function openPreview(index = previewIndex) {
  previewIndex = ((index % shotCount()) + shotCount()) % shotCount();
  previewTime = 0; openMenu('preview');
}

function resetTrails() { for (const m of mark) m.on = false; debt.fill(0); steamDebt.fill(0); oilDebt.fill(0); }
function clearRun() { resetTrails(); fx.clear(); hud.clearToasts(); rig.cut(); input.clear(); }

const probeParts = (): ProbeParts => ({ session, stage, rig, dyn, frame, act, settings, audio: sound, isRunning: () => running, input: () => input.controls });

function act(a: Action) {
  if (!ready) return;
  if (menu.open && !capturing) sound.ui();
  if (a === 'start') {
    if (!menu.open) return;
    if (capturing) return;
    if (menu.showing === 'preview') { stepPreview(1); return; }
    if (menu.showing === 'results') { restart(); return; }
    if (menu.showing === 'title') { session.practice(settings.spar); clearRun(); }
    resume(); return;
  }
  if (a === 'pause') {
    if (capturing) { capturing = null; input.capture = null; renderMenu(); return; }
    if (menu.showing === 'preview') { openMenu('title'); return; }
    if (running) { pause(); return; }
    if (menu.showing === 'pause' && document.hasFocus()) resume();
    return;
  }
  if (a === 'preview') {
    if (capturing || switching || !ready) return;
    if (menu.showing === 'title') { openPreview(0); return; }
    if (menu.showing === 'preview') { stepPreview(1); return; }
    return;
  }
  if (a === 'nextshot' || a === 'prevshot') {
    if (menu.showing === 'preview' && !capturing && !switching) stepPreview(a === 'nextshot' ? 1 : -1);
    return;
  }
  if (a === 'camera') { settings.view = VIEWS[(VIEWS.indexOf(settings.view) + 1) % VIEWS.length]; rig.view = settings.view; rig.cut(); saveSettings(settings); if (menu.open) renderMenu(); return; }
  if (a === 'recover' && running) { session.recover(); rig.cut(); return; }
  if (a === 'restart') { restart(); return; }
  if (a === 'light') {
    settings.light = ({ Cycle: 'Sunset', Sunset: 'Night', Night: 'Day', Day: 'Cycle' } as const)[settings.light];
    saveSettings(settings); renderMenu(); return;
  }
  if (a === 'difficulty' && menu.showing === 'title') {
    settings.difficulty = settings.difficulty === 'Club' ? 'Pro' : settings.difficulty === 'Pro' ? 'Elite' : 'Club';
    saveSettings(settings); renderMenu(); return;
  }
  if (a === 'venue') {
    if (menu.open && (menu.showing === 'title' || menu.showing === 'preview') && !capturing && !switching) {
      const at = VENUES.findIndex((v) => v.id === circuit.venue.id);
      void switchVenue(VENUES[(at + 1) % VENUES.length].id);
    }
    return;
  }
  if (a === 'race') { reward = null; session.difficulty = settings.difficulty; session.startRace(); clearRun(); resume(); return; }
  if (a === 'title') { running = false; reward = null; session.practice(settings.spar); clearRun(); hud.setPaused(true); sound.setPaused(true); hud.root.classList.remove('on'); openMenu('title'); return; }
  if (!ready) return;
  if (a === 'aids') {
    const on = !(settings.aids.steering && settings.aids.traction && settings.aids.abs && settings.aids.autoGears);
    settings.aids = { steering: on, traction: on, abs: on, autoGears: on };
    applySettings(); if (running) hud.toast({ kind: 'info', text: on ? 'Driving help on' : 'Help off, manual gears' });
  }
  if (a === 'spar') { settings.spar = !settings.spar; if (!session.raceOn) session.sparOn = settings.spar; saveSettings(settings); if (running) hud.toast({ kind: 'info', text: settings.spar ? 'Sparring car on' : 'Sparring car off' }); }
  if (a === 'meter') { settings.meter = !settings.meter; hud.meter(''); saveSettings(settings); }
  if (a === 'quality') {
    const k = Object.keys(QUALITY), next = k[(k.indexOf(settings.quality) + 1) % k.length]; settings.quality = next; dyn.scale = 1;
    stage.setQuality(QUALITY[next]); stage.resize(innerWidth, innerHeight, 1); saveSettings(settings);
    if (running) hud.toast({ kind: 'info', text: `Quality ${QUALITY[next].name}` });
  }
  if (menu.open) renderMenu();
}

function restart() {
  reward = null; session.grid(); clearRun();
  if (menu.open && menu.showing !== 'title') resume(); else if (running) { last = performance.now(); }
}
function pause() {
  if (!running) return;
  running = false; input.clear(); sound.setPaused(true); hud.setPaused(true); openMenu('pause');
}
/** Rebuild the stage, session, timing map and effects for another circuit without reloading the page. */
async function switchVenue(id: string) {
  if (switching || !ready || !isVenueId(id) || id === circuit.venue.id) return;
  const wasPreview = menu.showing === 'preview';
  switching = true; ready = false; running = false;
  input.clear(); sound.setPaused(true); hud.setPaused(true); hud.root.classList.remove('on'); hud.root.setAttribute('aria-hidden', 'true');
  const t0 = performance.now();
  try {
    settings.venue = id; saveSettings(settings);
    const nextCircuit = new Circuit(2, id), nextRoute = coursePlate(nextCircuit), nextRecord = readBest(nextCircuit);
    const nextSession = new Session(nextCircuit, nextRecord), nextRig = new CameraRig(nextCircuit);
    bindRecord(nextSession);
    fx.dispose(); hud.destroy(); resetTrails();
    circuit = nextCircuit; route = nextRoute; record = nextRecord; session = nextSession; rig = nextRig; clock = new FixedClock(STEP);
    lastLights = 0; time = 0; showcaseTime = 0; previewIndex = 0; previewTime = 0; dyn.scale = 1; dyn.sum = dyn.n = dyn.good = dyn.wait = dyn.fail = 0; dyn.worst = 0; moodStep = -1;
    const progress = (l: string, s: number) => menu.progress(l, s);
    menu.setVenue(nextCircuit.venue); menu.progress('Preparing the paddock', 0.02);
    await stage.load(nextCircuit, QUALITY[settings.quality], progress);
    fx = new Effects(stage); hud = new Hud(nextCircuit, ui); ui.append(menu.root);
    stage.setQuality(QUALITY[settings.quality]); stage.resize(innerWidth, innerHeight, 1);
    rig.view = settings.view; rig.baseFov = settings.fov;
    session.practice(settings.spar); applySettings();
    rig.update(stage.camera, session.player, session.player.pose, 0, 0, false);
    stage.setCars([view(session.player.pose, 0, 0)]);
    await stage.warm(progress);
    refreshProbe(probeParts()); probeState.loadMs = performance.now() - t0; last = performance.now();
    ready = true; switching = false; if (wasPreview) openPreview(0); else openMenu('title');
  } catch (e) {
    switching = false; ready = false; console.error(e); menu.fail(e instanceof Error ? e.message : String(e));
  }
}
function resume() {
  menu.hide(); running = true; last = performance.now(); sound.setPaused(false); hud.root.classList.add('on'); hud.setPaused(false);
  hud.root.removeAttribute('aria-hidden'); canvas.removeAttribute('aria-hidden');
  input.menuOpen = false; input.preview = false; input.clear(); canvas.focus({ preventScroll: true });
}
function finish() {
  running = false; input.clear();
  if (session.raceOn) {
    const out = awardRace(career, session.results()); career = out.career; reward = out.reward;
    try { localStorage.setItem(CAREER_KEY, serialiseCareer(career)); } catch { /* private window: the championship lasts for this visit */ }
    if (reward.podium) sound.fanfare(reward.place);
  }
  sound.setPaused(true); hud.setPaused(true); openMenu('results');
}

/** Menu changes: sliders, stepped buttons, individual driving aids and gamepad button capture. */
function set(key: string, value?: number | string) {
  sound.ui();
  if (key === 'shot' && menu.showing === 'preview') {
    previewIndex = clamp(Math.round(Number(value) || 0), 0, shotCount() - 1); previewTime = 0; renderMenu(); return;
  }
  if (key === 'bind') {
    const which = value as keyof PadBindings; if (!(which in settings.pad)) return;
    capturing = which; input.capture = (btn) => {
      if (btn === 0 || btn === 9) return; // A and Start stay free for the menus
      settings.pad[which] = btn; capturing = null; input.capture = null; saveSettings(settings); renderMenu();
    };
    renderMenu(); return;
  }
  if (key === 'sound') { settings.sound = !settings.sound; applySettings(); renderMenu(); return; }
  if (key === 'aidsSteering' || key === 'aidsTraction' || key === 'aidsAbs' || key === 'aidsAuto') {
    const prop = key === 'aidsSteering' ? 'steering' : key === 'aidsTraction' ? 'traction' : key === 'aidsAbs' ? 'abs' : 'autoGears';
    settings.aids = { ...settings.aids, [prop]: !settings.aids[prop] };
    applySettings(); renderMenu(); return;
  }
  const stepped = key.startsWith('step:'), prop = stepped ? key.slice(5) : key;
  if (prop === 'sensitivity' || prop === 'deadzone' || prop === 'fov') {
    const [lo, hi] = prop === 'sensitivity' ? [0.5, 1.8] : prop === 'deadzone' ? [0.02, 0.2] : [50, 74];
    const next = stepped ? settings[prop] + Number(value) : Number(value);
    settings[prop] = clamp(Number.isFinite(next) ? next : settings[prop], lo, hi);
    if (prop === 'fov') rig.baseFov = settings.fov;
    applySettings(); renderMenu();
  }
}

// ---- drawing between physics steps
const blank = (): Pose => ({ x: 0, y: 0, h: 0, heading: 0, pitch: 0, roll: 0, steer: 0, wheelH: new Float64Array(4), spin: new Float64Array(4) });
const poses = Array.from({ length: 8 }, blank), previewCar = blank();
const mixPose = (c: Car, a: number, out: Pose) => { const p = c.last, q = c.pose; out.x = lerp(p.x, q.x, a); out.y = lerp(p.y, q.y, a); out.h = lerp(p.h, q.h, a); out.heading = lerpAngle(p.heading, q.heading, a); out.pitch = lerp(p.pitch, q.pitch, a); out.roll = lerp(p.roll, q.roll, a); out.steer = lerp(p.steer, q.steer, a); for (let i = 0; i < 4; i++) { out.wheelH[i] = lerp(p.wheelH[i], q.wheelH[i], a); out.spin[i] = lerp(p.spin[i], q.spin[i], a); } return out; };
const X = [1.93, 1.93, -1.57, -1.57], Y = [0.8, -0.8, 0.77, -0.77];
const view = (p: Pose, team: number, light: number, ghost = 0): CarView => {
  const car = team === 0 ? session.player : session.raceOn ? session.rivals[team - 1] : session.spar;
  return { x: p.x, y: p.h, z: -p.y, heading: p.heading, pitch: p.pitch, roll: p.roll, steer: p.steer, spin: p.spin, lift: X.map((x, i) => p.wheelH[i] - (p.h + p.pitch * x + p.roll * Y[i])), team, light, ghost, wings: car.wings, lost: car.lost };
};

// ---- what the tyres and walls leave behind, once per physics step
const mark = Array.from({ length: 32 }, () => ({ on: false, x: 0, y: 0, h: 0 })), debt = new Float64Array(32), steamDebt = new Float64Array(8), oilDebt = new Float64Array(8);
const PART_SET: ReadonlySet<string> = new Set(PART_KEYS);
function effects(c: Car, base: number, player: boolean) {
  const P = c.pose, ch = Math.cos(P.heading), sh = Math.sin(P.heading), wx = ch * c.vx - sh * c.vy, wy = sh * c.vx + ch * c.vy;
  for (let i = 0; i < 4; i++) {
    const x = P.x + ch * X[i] - sh * Y[i], y = P.y + sh * X[i] + ch * Y[i], h = P.wheelH[i], m = mark[base + i], sl = c.slide[i] * clamp(c.load[i] / 1800, 0, 1.4), hard = smooth(1.6, 7, sl);
    if (hard > 0.12 && c.contact[i].kind !== Ground.Apron) { if (!m.on) { m.on = true; m.x = x; m.y = y; m.h = h; } else if (Math.hypot(x - m.x, y - m.y) > 0.55) { fx.skid(m.x, m.h, -m.y, x, h, -y, i < 2 ? 0.14 : 0.19, hard); m.x = x; m.y = y; m.h = h; } } else m.on = false;
    debt[base + i] += STEP * (hard > 0.25 ? 10 + 26 * hard : 0); if (debt[base + i] > 1) { debt[base + i] = 0; fx.smoke(x, h, -y, wx, -wy, hard, time); }
    if (c.contact[i].kind === Ground.Apron && c.speed > 9) { debt[base + i] += STEP * 7; if (debt[base + i] > 1) { debt[base + i] = 0; fx.dust(x, h, -y, wx, -wy, time); } }
  }
  if (c.hit.floor > 0.1 && Math.random() < 0.5) fx.sparks(P.x - ch * 1.2, P.h, -(P.y - sh * 1.2), wx, -wy, 2, time);
  const impact = Math.max(c.hit.wall, c.hit.bump);
  if (impact > 0.65) {
    fx.sparks(c.hit.x, P.h + 0.22, -c.hit.y, wx, -wy, Math.min(24, 2 + Math.round(impact * 1.6)), time);
    if (impact > 8 && c.damage > 0.025) fx.fragments.burst(c,base/4,wx,wy,impact);
    if (impact > 6) for (let i = 0; i < Math.min(5, Math.floor(impact * 0.3)); i++) fx.impactSmoke(c.hit.x, P.h + 0.15, -c.hit.y, wx, -wy, 0.9, time);
  }
  if (player && impact > 5 && !reducedMotion.matches) stage.ink.shake.value = clamp(impact / 75, 0, 0.24);
  if (player && impact > 1.2 && !reducedMotion.matches) rig.kick(clamp(impact / 10));
  // Coolant leaks hiss white steam from the nose; a sick engine trails oil smoke and, when it lets go, flame.
  const slot = base >> 2;
  if (c.cooling > 0.4) {
    steamDebt[slot] += STEP * (4 + 9 * c.cooling);
    if (steamDebt[slot] >= 1) { steamDebt[slot] = 0; fx.steam(P.x + ch * 1.12, P.h + 0.34, -(P.y + sh * 1.12), wx, -wy, Math.min(1.2, c.cooling), time); }
  }
  if (c.engine >= 0.55 || c.engineFailed) {
    oilDebt[slot] += STEP * (5 + 10 * c.engine) * (c.engineFailed ? 1.7 : 1);
    if (oilDebt[slot] >= 1) { oilDebt[slot] = 0; fx.oil(P.x - ch * 1.0, P.h + 0.44, -(P.y - sh * 1.0), wx, -wy, Math.min(1.25, 0.3 + c.engine), time, c.engine >= 0.9); }
  }
}
/** Consume fresh breakages once: spray panels and smoke, chime the dash, and tell the player what just fell off. */
function drainEvents(c: Car, team: number) {
  if (!c.events.length) return;
  const P = c.pose, ch = Math.cos(P.heading), sh = Math.sin(P.heading), wx = ch * c.vx - sh * c.vy, wy = sh * c.vx + ch * c.vy;
  const racer = team > 0 && session.raceOn ? session.racers[team - 1] : null, touched = c.hit.wall + c.hit.bump > 0;
  for (const ev of c.events.splice(0)) {
    if (PART_SET.has(ev.kind)) {
      fx.fragments.burst(c, team, wx, wy, ev.severe ? 16 : 9, true);
      const ix = touched ? c.hit.x : P.x, iy = touched ? c.hit.y : P.y;
      fx.impactSmoke(ix, P.h + 0.32, -iy, wx, -wy, 0.65, time);
      fx.sparks(ix, P.h + 0.3, -iy, wx, -wy, 8, time);
      if (team === 0) sound.cue('break');
    } else if (ev.severe && team === 0) sound.cue('warn');
    if (team === 0) hud.toast({ kind: 'info', text: ev.text });
    else if (ev.severe && racer && ((ev.kind === 'engine' && ev.text.includes('FAILURE')) || ev.kind === 'nose' || ev.kind === 'rearWing')) session.news.push({ kind: 'info', text: `${racer.name} — ${ev.text.toLowerCase()}` });
  }
}

/** Time of day follows the leader's share of the three laps: golden hour, sunset, then under the lamps. */
let moodStep = -1;
function mood(progress: number) {
  const step = Math.round(clamp(progress, 0, 1) * 600);
  if (step === moodStep) return;
  moodStep = step; const p = step / 600, night = smooth(0.5, 0.72, p);
  setMood(night > 0 ? blendMood(MOODS.dusk, MOODS.night, night) : blendMood(MOODS.golden, MOODS.dusk, smooth(0.16, 0.36, p)));
  look.hype.value = 0.3 + 0.5 * p;
}

// ---- render scale follows the frame rate, so a busy laptop gets softer instead of slower
const dyn = { scale: 1, sum: 0, n: 0, good: 0, wait: 0, fail: 0, ms: 16.7, worst: 0, on: !query.has('fixed') };
function adapt(ms: number) {
  if (ms > 200) return; dyn.sum += ms; dyn.n++; dyn.worst = Math.max(dyn.worst, ms); if (dyn.n < 30) return; const mean = dyn.sum / dyn.n; dyn.ms = mean; dyn.sum = dyn.n = 0; if (settings.meter) hud.meter(`${(1000 / mean).toFixed(0)} fps  ${mean.toFixed(1)} ms  worst ${dyn.worst.toFixed(0)}\n${stage.backend}  ${Math.round(stage.height * stage.quality.scale * dyn.scale)} lines\n${stage.renderer.info.render.drawCalls} draws  ${(stage.renderer.info.render.triangles / 1000).toFixed(0)}k triangles`); dyn.worst = 0; if (!dyn.on) return;
  if (mean > 17.8) { dyn.good = 0; if (dyn.scale > 0.56) { if (dyn.wait > 0) { dyn.fail = Math.min(6, dyn.fail + 1); } dyn.scale = Math.max(0.55, dyn.scale - (mean > 21 ? 0.12 : 0.06)); stage.resize(innerWidth, innerHeight, dyn.scale); } dyn.wait = 0; }
  else { dyn.good++; dyn.wait = Math.max(0, dyn.wait - 1); if (dyn.good > 6 * (1 + dyn.fail) && dyn.scale < 1) { dyn.scale = Math.min(1, dyn.scale + 0.05); stage.resize(innerWidth, innerHeight, dyn.scale); dyn.good = 0; dyn.wait = 4; } }
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let showcaseTime = 0, showcaseAngle = 0.89;
let last = performance.now(); const focus = new THREE.Vector3(), ahead = new THREE.Vector3();
/** One drawn frame covering `dt` seconds. */
function frame(dt: number, draw = true) {
  if (!ready) return;
  input.poll(); touch.setActive(running);
  stage.ink.shake.value *= Math.exp(-dt * 18);
  let wall = 0, bump = 0;
  if (running) {
    clock.advance(dt, () => {
      time += STEP; input.step(STEP, session.player.kmh);
      fx.fragments.step(circuit, STEP);
      session.step(probeState.auto ? session.pilot.drive(session.player, STEP) : input.controls);
      if (session.phase !== 'grid') {
        if (session.awaitingClassification) return;
        wall = Math.max(wall, session.player.hit.wall);
        bump = Math.max(bump, session.player.hit.bump);
        effects(session.player, 0, true); drainEvents(session.player, 0);
        if (session.raceOn) {
          for (let i = 0; i < session.rivals.length; i++) if (!session.racers[i].finished) { effects(session.rivals[i], 4 + i * 4, false); drainEvents(session.rivals[i], i + 1); }
        }
        else if (session.sparOn) { effects(session.spar, 4, false); drainEvents(session.spar, 1); }
      }
    });
    for (const n of session.news.splice(0)) hud.toast(n);
    if (session.phase === 'grid') {
      if (session.lights !== lastLights) { lastLights = session.lights; if (lastLights > 0) sound.cue('light'); }
    } else if (lastLights !== 0) { if (lastLights > 0) sound.cue('go'); lastLights = 0; }
    if (session.phase === 'done' && running) finish();
  }
  if (!draw) return;
  const showroom = menu.showing === 'title', previewing = menu.showing === 'preview', auto = probeState.auto;
  let p: Pose, pv: PreviewView | null = null;
  if (previewing) {
    const shots = previewShots(circuit.venue.id), shot = shots[previewIndex % shots.length];
    if (!reducedMotion.matches) previewTime += dt; else previewTime = 0;
    pv = previewView(circuit, shot, previewTime, reducedMotion.matches);
    previewCar.x = pv.carX; previewCar.y = pv.carY; previewCar.h = pv.carH; previewCar.heading = pv.heading;
    previewCar.pitch = 0; previewCar.roll = 0; previewCar.steer = pv.steer;
    for (let i = 0; i < 4; i++) { previewCar.wheelH[i] = pv.carH; previewCar.spin[i] = 0; }
    p = previewCar;
  } else p = mixPose(session.player, clock.alpha, poses[0]);
  const pLight = !previewing && session.player.vx > 1 && (auto ? session.pilot.out.brake : input.controls.brake) > 0.05 ? 1 : 0.25;
  const cars: CarView[] = [view(p, 0, previewing ? 0.25 : pLight)];
  if (!previewing) {
    if (session.raceOn) {
      for (let i = 0; i < session.rivals.length; i++) {
        if (session.racers[i].finished) continue;
        const r = session.rivals[i], q = mixPose(r, clock.alpha, poses[1 + i]);
        cars.push(view(q, i + 1, r.vx > 1 && (session.racers[i]?.driver.out.brake ?? 0) > 0.05 ? 1 : 0.25));
      }
    } else if (session.sparOn) {
      const q = mixPose(session.spar, clock.alpha, poses[1]), ch = Math.cos(p.heading), sh = Math.sin(p.heading), dx = q.x - p.x, dy = q.y - p.y;
      cars.push(view(q, 1, 0.25, smooth(1.35, 0.85, Math.hypot((dx * ch + dy * sh) / 5.4, (dy * ch - dx * sh) / 2.1))));
    }
  }
  const showcase = showroom || previewing;
  if (showcase) cars.length = 1;
  const lighting = settings.light === 'Cycle' ? (showcase ? 0.33 : session.progress)
    : settings.light === 'Night' ? 1 : settings.light === 'Sunset' ? 0.4 : 0;
  stage.setCars(cars);
  mood(lighting);
  look.time.value = time; look.inside.value = settings.view === 'cockpit' ? 1 : 0; const v = session.player.speed;
  stage.ink.speed.value = settings.view === 'tv' ? 0 : smooth(45, 80, v) * 0.78 + clamp(session.player.wake) * 0.32 * smooth(35, 62, v);
  fx.fragments.draw();
  if (previewing && pv) {
    const cam = stage.camera, fov = cam.aspect < 1.2 ? Math.min(92, pv.fov * 1.12 / Math.max(0.62, cam.aspect)) : pv.fov;
    cam.position.set(pv.camX, pv.camH, -pv.camY);
    cam.up.set(0, 1, 0); cam.lookAt(pv.lookX, pv.lookH, -pv.lookY);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    look.time.value = previewTime; look.inside.value = 0; stage.ink.speed.value = 0;
  } else if (showroom) {
    if (!reducedMotion.matches) showcaseTime += dt;
    const cam = stage.camera, wide = cam.aspect > 1.2;
    const targetAngle = [0.89,Math.PI/2,2.32][menu.shot];
    showcaseAngle = lerp(showcaseAngle,targetAngle,reducedMotion.matches ? 1 : 1 - Math.exp(-dt*5));
    const angle = showcaseAngle + 0.10 * Math.sin(showcaseTime * 0.26);
    const radius = wide ? 11.5 : 10.2;
    cam.position.set(p.x - radius * Math.cos(angle), p.h + 1.05 + 0.32 * Math.cos(showcaseTime * 0.32), -p.y + radius * Math.sin(angle));
    cam.fov = wide ? Math.max(24, 53 / cam.aspect) : Math.min(90, 46 / cam.aspect);
    cam.updateProjectionMatrix();
    cam.up.set(0, 1, 0); cam.lookAt(p.x, p.h + 0.62, -p.y);
    if (wide) cam.rotateY(Math.atan(0.43 * cam.aspect * Math.tan(cam.fov * Math.PI / 360)));
    else cam.rotateX(-Math.atan(0.63 * Math.tan(cam.fov * Math.PI / 360)));
    look.time.value = showcaseTime; look.inside.value = 0;
  } else rig.update(stage.camera, session.player, p, time, running ? dt : 0, input.lookBack);
  stage.ink.lens.value = settings.view === 'tv' ? Math.min(1, Math.tan((stage.camera.fov * Math.PI) / 360) / 0.577) : 1;
  if (previewing) {
    focus.set(p.x, p.h, -p.y);
    stage.camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize(); ahead.multiplyScalar(0.5);
  } else {
    if (settings.view === 'tv') focus.set(p.x, p.h, -p.y); else focus.copy(stage.camera.position);
    stage.camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize(); if (settings.view === 'tv') ahead.multiplyScalar(0.3);
  }
  stage.render(focus, ahead);
  const c = auto ? session.pilot.out : input.controls;
  hud.update(session, c.throttle, c.brake, running ? dt : 0);
  {
    const p = session.player;
    sound.update({
      rpm: session.phase === 'grid' ? session.revs : p.rpm, throttle: c.throttle, brake: c.brake, speed: p.speed, gear: p.gear,
      rho: Math.max(...p.rho), slide: Math.max(...p.slide), wake: p.wake, kerb: p.hit.kerb, wall, bump,
      tunnel: circuit.tunnel[p.centre.index] ? 1 : 0, raceOn: session.raceOn, paused: !running,
      engine: p.engine, cooling: p.cooling, boost: p.boost,
    }, running ? dt : 0);
  }
  if (running) {
    const h = session.player.hit;
    input.rumble(wall * 0.2 + h.kerb * smooth(5, 30, v) * 0.35 + bump * 0.12, clamp((Math.max(...session.player.rho) - 0.95) * 0.7) * smooth(5, 15, v), time);
  }
}
const probeState = attachProbe(probeParts());

try {
  const progress = (l: string, s: number) => menu.progress(l, s), t0 = performance.now(); await new Promise((r) => setTimeout(r, 30));
  await stage.load(circuit, QUALITY[settings.quality], progress); fx = new Effects(stage); hud = new Hud(circuit, ui); stage.setQuality(QUALITY[settings.quality]); stage.resize(innerWidth, innerHeight, 1); rig.view = settings.view; rig.baseFov = settings.fov;
  session.practice(settings.spar); applySettings();
  rig.update(stage.camera, session.player, session.player.pose, 0, 0, false); stage.setCars([view(session.player.pose, 0, 0)]); await stage.warm(progress); ui.append(menu.root); ready = true; probeState.loadMs = performance.now() - t0; refreshProbe(probeParts()); openMenu('title');
  addEventListener('resize', () => stage.resize(innerWidth, innerHeight, dyn.scale)); document.addEventListener('visibilitychange', () => { if (document.hidden && running) act('pause'); });
  const loop = (now: number) => { const ms = now - last; last = now; if (!probeState.manual) { frame(clamp(ms / 1000, 0, 0.1)); if (running) adapt(ms); probeState.tick(ms); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); document.title = 'Aftergrid';
} catch (e) { console.error(e); menu.fail(e instanceof Error ? e.message : String(e)); }
