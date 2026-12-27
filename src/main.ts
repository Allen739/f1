import * as THREE from 'three/webgpu';
import { Sound } from './audio/sound.ts';
import { FixedClock } from './core/loop.ts';
import { clamp, lerp, lerpAngle, smooth } from './core/maths.ts';
import { STEP, type Car, type Pose } from './physics/car.ts';
import { parseBest, serialiseBest, type SavedBest } from './race/best.ts';
import { MOODS, blendMood } from './render/palette.ts';
import { Session, formatTime, type Result } from './race/session.ts';
import { CameraRig, VIEWS } from './render/cameras.ts';
import { Effects, type Word } from './render/effects.ts';
import { QUALITY, Stage, type CarView } from './render/stage.ts';
import { look, setMood } from './render/surfaces.ts';
import { Circuit } from './track/circuit.ts';
import { Ground } from './track/surface.ts';
import { Hud } from './ui/hud.ts';
import { Input, type Action } from './ui/input.ts';
import { Menu, type MenuState } from './ui/menu.ts';
import { loadSettings, saveSettings, type PadBindings, type Settings } from './ui/settings.ts';
import { Touch } from './ui/touch.ts';
import { attachProbe } from './probe.ts';

const BEST_KEY = 'saltline.best';
const query = new URLSearchParams(location.search), canvas = document.querySelector('canvas')!, ui = document.querySelector<HTMLElement>('#ui')!;
const settings: Settings = loadSettings(query);
const circuit = new Circuit(2);
let record: SavedBest | null = null; try { record = parseBest(localStorage.getItem(BEST_KEY), circuit.length); } catch { record = null; }
const session = new Session(circuit, record), rig = new CameraRig(circuit), clock = new FixedClock(STEP), stage = new Stage(canvas, query.has('gl'));
const menu = new Menu(ui, (a) => act(a as Action), (key, value) => set(key, value)), input = new Input((a) => act(a), settings), sound = new Sound();
const touch = new Touch((a) => act(a as Action), query.has('touch'), () => { const hint = ui.querySelector('.panel .pad'); if (hint) hint.textContent = 'Use the on-screen controls to drive.'; });
input.touch = touch.state; ui.append(touch.root);
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => sound.unlock(), { passive: true });
let hud: Hud, fx: Effects, running = false, ready = false, time = 0, capturing: keyof PadBindings | null = null, lastLights = 0;

function applySettings() {
  session.aids = { ...settings.aids };
  rig.baseFov = settings.fov;
  sound.setMuted(!settings.sound);
  saveSettings(settings);
}
session.onRecord = (lap, trace) => { try { localStorage.setItem(BEST_KEY, serialiseBest(lap, trace)); } catch { /* private window: the record lasts for this visit */ } };
applySettings();

function menuState(results?: Result[]): MenuState {
  return {
    race: session.raceOn, backend: stage.backend,
    best: session.allTime ? formatTime(session.allTime.time) : '',
    settings, capturing, results, touch: touch.enabled,
  };
}
/** Repaint whichever panel is open, keeping the current mode and captured gamepad button. */
function renderMenu() {
  if (!menu.open) { input.menuOpen = false; return; }
  const mode = menu.showing === 'results' ? 'results' : menu.showing === 'pause' ? 'pause' : 'title';
  menu.show(mode, menuState(mode === 'results' ? session.results() : undefined));
  input.menuOpen = true;
}
function openMenu(mode: 'title' | 'pause' | 'results') {
  menu.show(mode, menuState(mode === 'results' ? session.results() : undefined));
  input.menuOpen = true;
  hud.root.setAttribute('aria-hidden', 'true'); canvas.setAttribute('aria-hidden', 'true');
}

function clearRun() { fx.clear(); hud.clearToasts(); rig.cut(); input.clear(); }

function act(a: Action) {
  if (!ready) return;
  if (menu.open && !capturing) sound.ui();
  if (a === 'start') {
    if (!menu.open) return;
    if (capturing) return;
    if (menu.showing === 'results') { restart(); return; }
    if (menu.showing === 'title') { session.practice(settings.spar); clearRun(); }
    resume(); return;
  }
  if (a === 'pause') {
    if (capturing) { capturing = null; input.capture = null; renderMenu(); return; }
    if (running) { pause(); return; }
    if (menu.showing === 'pause' && document.hasFocus()) resume();
    return;
  }
  if (a === 'camera') { settings.view = VIEWS[(VIEWS.indexOf(settings.view) + 1) % VIEWS.length]; rig.view = settings.view; rig.cut(); saveSettings(settings); if (menu.open) renderMenu(); return; }
  if (a === 'recover' && running) { session.recover(); rig.cut(); return; }
  if (a === 'restart') { restart(); return; }
  if (a === 'race') { session.startRace(); clearRun(); resume(); return; }
  if (a === 'title') { running = false; session.practice(settings.spar); clearRun(); hud.setPaused(true); sound.setPaused(true); hud.root.classList.remove('on'); openMenu('title'); return; }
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
  session.grid(); clearRun();
  if (menu.open && menu.showing !== 'title') resume(); else if (running) { last = performance.now(); }
}
function pause() {
  if (!running) return;
  running = false; input.clear(); sound.setPaused(true); hud.setPaused(true); openMenu('pause');
}
function resume() {
  menu.hide(); running = true; last = performance.now(); sound.setPaused(false); hud.root.classList.add('on'); hud.setPaused(false);
  hud.root.removeAttribute('aria-hidden'); canvas.removeAttribute('aria-hidden');
  input.menuOpen = false; input.clear(); canvas.focus({ preventScroll: true });
}
function finish() {
  running = false; input.clear(); sound.setPaused(true); hud.setPaused(true); openMenu('results');
}

/** Menu changes: sliders, stepped buttons, individual driving aids and gamepad button capture. */
function set(key: string, value?: number | string) {
  sound.ui();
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
const poses = Array.from({ length: 8 }, blank);
const mixPose = (c: Car, a: number, out: Pose) => { const p = c.last, q = c.pose; out.x = lerp(p.x, q.x, a); out.y = lerp(p.y, q.y, a); out.h = lerp(p.h, q.h, a); out.heading = lerpAngle(p.heading, q.heading, a); out.pitch = lerp(p.pitch, q.pitch, a); out.roll = lerp(p.roll, q.roll, a); out.steer = lerp(p.steer, q.steer, a); for (let i = 0; i < 4; i++) { out.wheelH[i] = lerp(p.wheelH[i], q.wheelH[i], a); out.spin[i] = lerp(p.spin[i], q.spin[i], a); } return out; };
const X = [1.93, 1.93, -1.57, -1.57], Y = [0.8, -0.8, 0.77, -0.77];
const view = (p: Pose, team: number, light: number, ghost = 0): CarView => ({ x: p.x, y: p.h, z: -p.y, heading: p.heading, pitch: p.pitch, roll: p.roll, steer: p.steer, spin: p.spin, lift: X.map((x, i) => p.wheelH[i] - (p.h + p.pitch * x + p.roll * Y[i])), team, light, ghost });

// ---- what the tyres and walls leave behind, once per physics step
const mark = Array.from({ length: 32 }, () => ({ on: false, x: 0, y: 0, h: 0 })), debt = new Float64Array(32); let said = -9;
function effects(c: Car, base: number, player: boolean) {
  const P = c.pose, ch = Math.cos(P.heading), sh = Math.sin(P.heading), wx = ch * c.vx - sh * c.vy, wy = sh * c.vx + ch * c.vy;
  for (let i = 0; i < 4; i++) {
    const x = P.x + ch * X[i] - sh * Y[i], y = P.y + sh * X[i] + ch * Y[i], h = P.wheelH[i], m = mark[base + i], sl = c.slide[i] * clamp(c.load[i] / 1800, 0, 1.4), hard = smooth(1.6, 7, sl);
    if (hard > 0.12 && c.contact[i].kind !== Ground.Apron) { if (!m.on) { m.on = true; m.x = x; m.y = y; m.h = h; } else if (Math.hypot(x - m.x, y - m.y) > 0.55) { fx.skid(m.x, m.h, -m.y, x, h, -y, i < 2 ? 0.14 : 0.19, hard); m.x = x; m.y = y; m.h = h; } } else m.on = false;
    debt[base + i] += STEP * (hard > 0.25 ? 10 + 26 * hard : 0); if (debt[base + i] > 1) { debt[base + i] = 0; fx.smoke(x, h, -y, wx, -wy, hard, time); }
    if (c.contact[i].kind === Ground.Apron && c.speed > 9) { debt[base + i] += STEP * 7; if (debt[base + i] > 1) { debt[base + i] = 0; fx.dust(x, h, -y, wx, -wy, time); } }
  }
  if (c.hit.floor > 0.1 && Math.random() < 0.5) fx.sparks(P.x - ch * 1.2, P.h, -(P.y - sh * 1.2), wx, -wy, 2, time);
  if (c.hit.wall > 0.4) { const q = c.hit.wallSide; fx.sparks(P.x + ch * 1.6 - sh * q * 0.9, P.h + 0.25, -(P.y + sh * 1.6 + ch * q * 0.9), wx, -wy, Math.min(14, 3 + Math.round(c.hit.wall * 2)), time); }
  else if (c.hit.wall > 0 && c.speed > 8 && Math.random() < 0.45) { const q = c.hit.wallSide; fx.sparks(P.x + ch * 1.9 - sh * q * 0.95, P.h + 0.2, -(P.y + sh * 1.9 + ch * q * 0.95), wx, -wy, 1, time); }
  if (c.hit.bump > 0.7 && Math.random() < 0.6) fx.sparks(P.x + ch * 1.2, P.h + 0.3, -(P.y + sh * 1.2), wx, -wy, Math.min(10, 2 + Math.round(c.hit.bump)), time);
  if (!player) return;
  const say = (w: Word, side: number, up: number, wait: number) => { if (time - said < wait) return; said = time; fx.say(w, P.x + ch * 0.2 - sh * side * 1.55, P.h + up, -(P.y + sh * 0.2 + ch * side * 1.55), time); };
  if (c.hit.wall > 1.2) { rig.kick(clamp(c.hit.wall / 7)); say(c.hit.wall > 6 ? 4 : c.hit.wall > 3 ? 2 : 1, -c.hit.wallSide * 0.6, 1.5, 0.35); }
  else if (Math.min(c.ratio[0], c.ratio[1]) < -2.2 && c.speed > 14) say(0, c.ratio[0] < c.ratio[1] ? 1 : -1, 1.25, 1.6); else if (Math.max(c.rho[2], c.rho[3]) > 2.4 && c.speed > 12) say(3, c.yawRate > 0 ? -1 : 1, 1.3, 1.9);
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

let last = performance.now(), wasX = 0, wasY = 0; const focus = new THREE.Vector3(), ahead = new THREE.Vector3();
/** One drawn frame covering `dt` seconds. */
function frame(dt: number, draw = true) {
  input.poll(); touch.setActive(running);
  if (running) {
    clock.advance(dt, () => {
      time += STEP; input.step(STEP, session.player.kmh);
      session.step(probeState.auto ? session.pilot.drive(session.player, STEP) : input.controls);
      if (session.phase !== 'grid') {
        effects(session.player, 0, true);
        if (session.raceOn) for (let i = 0; i < session.rivals.length; i++) effects(session.rivals[i], 4 + i * 4, false);
        else if (session.sparOn) effects(session.spar, 4, false);
      }
    });
    for (const n of session.news.splice(0)) hud.toast(n);
    if (session.phase === 'grid') {
      if (session.lights !== lastLights) { lastLights = session.lights; if (lastLights > 0) sound.cue('light'); }
    } else if (lastLights !== 0) { if (lastLights > 0) sound.cue('go'); lastLights = 0; }
    if (session.phase === 'done' && running) finish();
  }
  if (!draw) return;
  const p = mixPose(session.player, clock.alpha, poses[0]), auto = probeState.auto;
  const pLight = session.player.vx > 1 && (auto ? session.pilot.out.brake : input.controls.brake) > 0.05 ? 1 : 0.25;
  const cars: CarView[] = [view(p, 0, pLight)];
  if (session.raceOn) {
    for (let i = 0; i < session.rivals.length; i++) {
      const r = session.rivals[i], q = mixPose(r, clock.alpha, poses[1 + i]);
      cars.push(view(q, i + 1, r.vx > 1 && (session.racers[i]?.driver.out.brake ?? 0) > 0.05 ? 1 : 0.25));
    }
  } else if (session.sparOn) {
    const q = mixPose(session.spar, clock.alpha, poses[1]), ch = Math.cos(p.heading), sh = Math.sin(p.heading), dx = q.x - p.x, dy = q.y - p.y;
    cars.push(view(q, 1, 0.25, smooth(1.35, 0.85, Math.hypot((dx * ch + dy * sh) / 5.4, (dy * ch - dx * sh) / 2.1))));
  }
  stage.setCars(cars);
  mood(session.progress);
  look.time.value = time; look.inside.value = settings.view === 'cockpit' ? 1 : 0; const v = session.player.speed;
  stage.ink.speed.value = settings.view === 'tv' ? 0 : smooth(62, 90, v) * 0.75 + clamp(session.player.wake) * 0.25 * smooth(50, 70, v);
  fx.update(time, p.x - wasX, -(p.y - wasY)); wasX = p.x; wasY = p.y;
  rig.update(stage.camera, session.player, p, time, running ? dt : 0, input.lookBack);
  stage.ink.lens.value = settings.view === 'tv' ? Math.min(1, Math.tan((stage.camera.fov * Math.PI) / 360) / 0.577) : 1;
  if (settings.view === 'tv') focus.set(p.x, p.h, -p.y); else focus.copy(stage.camera.position);
  stage.camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize(); if (settings.view === 'tv') ahead.multiplyScalar(0.3);
  stage.render(focus, ahead);
  const c = auto ? session.pilot.out : input.controls;
  hud.update(session, c.throttle, c.brake, running ? dt : 0);
  {
    const p = session.player;
    sound.update({
      rpm: session.phase === 'grid' ? session.revs : p.rpm, throttle: c.throttle, brake: c.brake, speed: p.speed, gear: p.gear,
      rho: Math.max(...p.rho), slide: Math.max(...p.slide), wake: p.wake, kerb: p.hit.kerb, wall: p.hit.wall, bump: p.hit.bump,
      tunnel: circuit.tunnel[p.centre.index] ? 1 : 0, raceOn: session.raceOn, paused: !running,
    }, running ? dt : 0);
  }
  if (running) {
    const h = session.player.hit;
    input.rumble(h.wall * 0.2 + h.kerb * smooth(5, 30, v) * 0.35 + h.bump * 0.12, clamp((Math.max(...session.player.rho) - 0.95) * 0.7) * smooth(5, 15, v), time);
  }
}
const probeState = attachProbe({ session, stage, rig, dyn, frame, act, settings, audio: sound, isRunning: () => running, input: () => input.controls });

try {
  const progress = (l: string, s: number) => menu.progress(l, s), t0 = performance.now(); await new Promise((r) => setTimeout(r, 30));
  await stage.load(circuit, QUALITY[settings.quality], progress); fx = new Effects(stage); hud = new Hud(circuit, ui); stage.setQuality(QUALITY[settings.quality]); stage.resize(innerWidth, innerHeight, 1); rig.view = settings.view; rig.baseFov = settings.fov;
  session.practice(settings.spar); applySettings();
  rig.update(stage.camera, session.player, session.player.pose, 0, 0, false); stage.setCars([view(session.player.pose, 0, 0)]); await stage.warm(progress); ui.append(menu.root); ready = true; probeState.loadMs = performance.now() - t0; openMenu('title');
  addEventListener('resize', () => stage.resize(innerWidth, innerHeight, dyn.scale)); document.addEventListener('visibilitychange', () => { if (document.hidden && running) act('pause'); });
  const loop = (now: number) => { const ms = now - last; last = now; if (!probeState.manual) { frame(clamp(ms / 1000, 0, 0.1)); if (running) adapt(ms); probeState.tick(ms); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); document.title = 'Saltline';
} catch (e) { console.error(e); menu.fail(e instanceof Error ? e.message : String(e)); }
