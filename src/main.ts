import * as THREE from 'three/webgpu';
import { FixedClock } from './core/loop.ts';
import { clamp, lerp, lerpAngle, smooth } from './core/maths.ts';
import { AIDS_OFF, AIDS_ON, STEP, type Car, type Pose } from './physics/car.ts';
import { Session } from './race/session.ts';
import { CameraRig, VIEWS, type View } from './render/cameras.ts';
import { Effects, type Word } from './render/effects.ts';
import { QUALITY, Stage, type CarView } from './render/stage.ts';
import { look } from './render/surfaces.ts';
import { Circuit } from './track/circuit.ts';
import { Ground } from './track/surface.ts';
import { Hud } from './ui/hud.ts';
import { Input, type Action } from './ui/input.ts';
import { Menu } from './ui/menu.ts';
import { attachProbe } from './probe.ts';

type Settings = { quality: string; aids: boolean; spar: boolean; view: View; meter: boolean };
const query = new URLSearchParams(location.search), canvas = document.querySelector('canvas')!, ui = document.querySelector<HTMLElement>('#ui')!;
const settings: Settings = { quality: 'high', aids: true, spar: true, view: 'chase', meter: false, ...JSON.parse(localStorage.getItem('saltline') ?? '{}') }; for (const k of ['quality', 'view'] as const) if (query.get(k)) (settings as Record<string, unknown>)[k] = query.get(k); if (!QUALITY[settings.quality]) settings.quality = 'high'; if (!VIEWS.includes(settings.view)) settings.view = 'chase';
const save = () => { try { localStorage.setItem('saltline', JSON.stringify(settings)); } catch { /* private window: settings last for this visit */ } };

const circuit = new Circuit(2), session = new Session(circuit), rig = new CameraRig(circuit), clock = new FixedClock(STEP), stage = new Stage(canvas, query.has('gl'));
const menu = new Menu(ui, (a) => act(a as Action)), input = new Input((a) => act(a)); let hud: Hud, fx: Effects, running = false, ready = false, time = 0;

function act(a: Action) {
  if (!ready) return;
  if (a === 'start') { if (menu.open) resume(); return; }
  if (a === 'pause') { if (running) { running = false; menu.show('pause', menuState()); } else if (menu.paused && document.hasFocus()) resume(); return; }
  if (a === 'camera') { settings.view = VIEWS[(VIEWS.indexOf(settings.view) + 1) % VIEWS.length]; rig.view = settings.view; rig.cut(); }
  if (a === 'recover' && running) { session.recover(); rig.cut(); }
  if (a === 'restart') { session.grid(); fx.clear(); rig.cut(); if (menu.open) resume(); }
  if (a === 'aids') { settings.aids = !settings.aids; session.aids = { ...(settings.aids ? AIDS_ON : AIDS_OFF) }; if (running) hud.toast({ kind: 'info', text: settings.aids ? 'Driving help on' : 'Help off, manual gears' }); }
  if (a === 'spar') { settings.spar = session.sparOn = !settings.spar; if (running) hud.toast({ kind: 'info', text: settings.spar ? 'Sparring car on' : 'Sparring car off' }); }
  if (a === 'meter') { settings.meter = !settings.meter; hud.meter(''); }
  if (a === 'quality') { const k = Object.keys(QUALITY); settings.quality = k[(k.indexOf(settings.quality) + 1) % k.length]; dyn.scale = 1; stage.setQuality(QUALITY[settings.quality]); stage.resize(innerWidth, innerHeight, 1); if (running) hud.toast({ kind: 'info', text: `Quality ${QUALITY[settings.quality].name}` }); }
  save(); if (menu.open) menu.show(menu.paused ? 'pause' : 'title', menuState());
}
const menuState = () => ({ quality: QUALITY[settings.quality].name, aids: settings.aids, spar: settings.spar, view: { chase: 'chase', cockpit: 'cockpit', tv: 'TV' }[settings.view], backend: stage.backend });
function resume() { menu.hide(); running = true; last = performance.now(); hud.root.classList.add('on'); canvas.focus(); }

// ---- drawing between physics steps
const mixPose = (c: Car, a: number, out: Pose) => { const p = c.last, q = c.pose; out.x = lerp(p.x, q.x, a); out.y = lerp(p.y, q.y, a); out.h = lerp(p.h, q.h, a); out.heading = lerpAngle(p.heading, q.heading, a); out.pitch = lerp(p.pitch, q.pitch, a); out.roll = lerp(p.roll, q.roll, a); out.steer = lerp(p.steer, q.steer, a); for (let i = 0; i < 4; i++) { out.wheelH[i] = lerp(p.wheelH[i], q.wheelH[i], a); out.spin[i] = lerp(p.spin[i], q.spin[i], a); } return out; };
const blank = (): Pose => ({ x: 0, y: 0, h: 0, heading: 0, pitch: 0, roll: 0, steer: 0, wheelH: new Float64Array(4), spin: new Float64Array(4) }), poses = [blank(), blank()], X = [1.93, 1.93, -1.57, -1.57], Y = [0.8, -0.8, 0.77, -0.77];
const view = (p: Pose, team: number, light: number, ghost = 0): CarView => ({ x: p.x, y: p.h, z: -p.y, heading: p.heading, pitch: p.pitch, roll: p.roll, steer: p.steer, spin: p.spin, lift: X.map((x, i) => p.wheelH[i] - (p.h + p.pitch * x + p.roll * Y[i])), team, light, ghost });

// ---- what the tyres and walls leave behind, once per physics step
const mark = Array.from({ length: 8 }, () => ({ on: false, x: 0, y: 0, h: 0 })), debt = new Float64Array(8); let said = -9;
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
  if (!player) return;
  const say = (w: Word, side: number, up: number, wait: number) => { if (time - said < wait) return; said = time; fx.say(w, P.x + ch * 0.2 - sh * side * 1.55, P.h + up, -(P.y + sh * 0.2 + ch * side * 1.55), time); };
  if (c.hit.wall > 1.2) { rig.kick(clamp(c.hit.wall / 7)); say(c.hit.wall > 6 ? 4 : c.hit.wall > 3 ? 2 : 1, -c.hit.wallSide * 0.6, 1.5, 0.35); }
  else if (Math.min(c.ratio[0], c.ratio[1]) < -2.2 && c.speed > 14) say(0, c.ratio[0] < c.ratio[1] ? 1 : -1, 1.25, 1.6); else if (Math.max(c.rho[2], c.rho[3]) > 2.4 && c.speed > 12) say(3, c.yawRate > 0 ? -1 : 1, 1.3, 1.9);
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
  input.poll();
  if (running) {
    clock.advance(dt, () => { time += STEP; input.step(STEP, session.player.kmh); const auto = probeState.auto; session.step(auto ? session.pilot.drive(session.player, STEP) : input.controls); if (session.phase === 'drive') { effects(session.player, 0, true); if (session.sparOn) effects(session.spar, 4, false); } });
    for (const n of session.news.splice(0)) hud.toast(n);
  }
  if (!draw) return;
  const p = mixPose(session.player, clock.alpha, poses[0]), cars = [view(p, 0, session.player.vx > 1 && (probeState.auto ? session.pilot.out.brake : input.controls.brake) > 0.05 ? 1 : 0.25)]; if (session.sparOn) { const q = mixPose(session.spar, clock.alpha, poses[1]), ch = Math.cos(p.heading), sh = Math.sin(p.heading), dx = q.x - p.x, dy = q.y - p.y; cars.push(view(q, 1, 0.25, smooth(1.35, 0.85, Math.hypot((dx * ch + dy * sh) / 5.4, (dy * ch - dx * sh) / 2.1)))); } stage.setCars(cars);
  look.time.value = time; look.inside.value = settings.view === 'cockpit' ? 1 : 0; const v = session.player.speed; stage.ink.speed.value = settings.view === 'tv' ? 0 : smooth(62, 90, v) * 0.75 + clamp(session.player.wake) * 0.25 * smooth(50, 70, v);
  fx.update(time, p.x - wasX, -(p.y - wasY)); wasX = p.x; wasY = p.y; rig.update(stage.camera, session.player, p, time, running ? dt : 0, input.lookBack); stage.ink.lens.value = settings.view === 'tv' ? Math.min(1, Math.tan((stage.camera.fov * Math.PI) / 360) / 0.577) : 1;
  if (settings.view === 'tv') focus.set(p.x, p.h, -p.y); else focus.copy(stage.camera.position); stage.camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize(); if (settings.view === 'tv') ahead.multiplyScalar(0.3); stage.render(focus, ahead);
  const c = probeState.auto ? session.pilot.out : input.controls; hud.update(session, c.throttle, c.brake, dt); if (running) { const h = session.player.hit; input.rumble(h.wall * 0.2 + h.kerb * smooth(5, 30, v) * 0.35, clamp((Math.max(...session.player.rho) - 0.95) * 0.7) * smooth(5, 15, v), performance.now()); }
}
const probeState = attachProbe({ session, stage, rig, dyn, frame, act, settings, isRunning: () => running, input: () => input.controls });

try {
  const progress = (l: string, s: number) => menu.progress(l, s), t0 = performance.now(); await new Promise((r) => setTimeout(r, 30));
  await stage.load(circuit, QUALITY[settings.quality], progress); fx = new Effects(stage); hud = new Hud(circuit, ui); stage.setQuality(QUALITY[settings.quality]); stage.resize(innerWidth, innerHeight, 1); rig.view = settings.view; session.sparOn = settings.spar; session.aids = { ...(settings.aids ? AIDS_ON : AIDS_OFF) };
  rig.update(stage.camera, session.player, session.player.pose, 0, 0, false); stage.setCars([view(session.player.pose, 0, 0)]); await stage.warm(progress); ui.append(menu.root); ready = true; probeState.loadMs = performance.now() - t0; menu.show('title', menuState());
  addEventListener('resize', () => stage.resize(innerWidth, innerHeight, dyn.scale)); document.addEventListener('visibilitychange', () => { if (document.hidden && running) act('pause'); });
  const loop = (now: number) => { const ms = now - last; last = now; if (!probeState.manual) { frame(clamp(ms / 1000, 0, 0.1)); if (running) adapt(ms); probeState.tick(ms); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); document.title = 'Saltline';
} catch (e) { console.error(e); menu.fail(e instanceof Error ? e.message : String(e)); }
