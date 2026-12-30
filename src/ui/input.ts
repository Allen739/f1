import { clamp } from '../core/maths.ts';
import type { Controls } from '../physics/car.ts';
import { rampKeys } from '../physics/keys.ts';
import type { Settings } from './settings.ts';
import type { TouchState } from './touch.ts';

export type Action = 'light' | 'difficulty' | 'start' | 'pause' | 'camera' | 'recover' | 'restart' | 'aids' | 'meter' | 'spar' | 'quality' | 'race' | 'title' | 'venue' | 'preview' | 'nextshot' | 'prevshot';
const KEYS: Record<string, string> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake', KeyE: 'up', ShiftLeft: 'up', KeyQ: 'down', ControlLeft: 'down', KeyB: 'back', KeyX: 'boost' };
const ACTIONS: Record<string, Action> = { Enter: 'start', Escape: 'pause', KeyP: 'pause', KeyC: 'camera', KeyR: 'recover', KeyH: 'aids', KeyF: 'meter', KeyT: 'spar', KeyG: 'quality', KeyV: 'venue' };
const HOLD_RESTART = 550;
const FOCUSABLE = '.menu button:not([disabled]), .menu input, .menu summary';

/** Keyboard and gamepad, turned into the same smooth controls. Whichever was touched last is in charge. */
export class Input {
  readonly controls: Controls = { steer: 0, throttle: 0, brake: 0, gearUp: false, gearDown: false, boost: false }; lookBack = false; device: 'keys' | 'pad' = 'keys'; touch: TouchState = { left: false, right: false, gas: false, brake: false, boost: false };
  menuOpen = false; preview = false; capture: ((button: number) => void) | null = null;
  private down = new Set<string>(); private taps = new Set<string>(); private padWas: boolean[] = []; private readonly on: (a: Action) => void; private readonly settings: Settings; private lastRumble = -1e9; private pad: Gamepad | null = null;
  private restartTimer: ReturnType<typeof setTimeout> | null = null; private stickX = 0; private stickY = 0;
  constructor(on: (a: Action) => void, settings: Settings) {
    this.on = on; this.settings = settings;
    addEventListener('keydown', (e) => {
      const target = e.target;
      if (e.ctrlKey && e.code !== 'ControlLeft' || e.metaKey || e.altKey) return;
      if (this.menuOpen) {
        if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (!e.repeat) this.on('pause'); return; }
        if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) this.nav(e.shiftKey ? -1 : 1); return; }
        // A slider keeps its own arrow keys; a focused button or summary keeps its own Enter and Space.
        if (target instanceof HTMLInputElement && target.type === 'range') return;
        if ((e.code === 'Enter' || e.code === 'Space') && target instanceof HTMLButtonElement) return;
        if ((e.code === 'Enter' || e.code === 'Space') && target instanceof HTMLElement && target.closest('summary')) return;
        if (this.preview) {
          if (e.code === 'ArrowRight') { e.preventDefault(); if (!e.repeat) this.on('nextshot'); return; }
          if (e.code === 'ArrowLeft') { e.preventDefault(); if (!e.repeat) this.on('prevshot'); return; }
          if (e.code === 'KeyL') { e.preventDefault(); if (!e.repeat) this.on('light'); return; }
        }
        if (e.code === 'ArrowDown' || e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'ArrowLeft') {
          e.preventDefault(); if (!e.repeat) this.nav(e.code === 'ArrowDown' || e.code === 'ArrowRight' ? 1 : -1); return;
        }
        if (e.code === 'Enter') { e.preventDefault(); if (!e.repeat) this.on('start'); return; }
        if (e.code === 'KeyN') { e.preventDefault(); if (!e.repeat) this.on('preview'); return; }
        if (e.code === 'KeyV') { e.preventDefault(); if (!e.repeat) this.on('venue'); return; }
        return; // the rest of the keyboard belongs to driving
      }
      if (e.code === 'Backspace') { if (target instanceof HTMLInputElement) return; e.preventDefault(); if (e.repeat) return; this.clearRestart(); this.restartTimer = setTimeout(() => { this.restartTimer = null; on('restart'); }, HOLD_RESTART); return; }
      const k = KEYS[e.code], a = ACTIONS[e.code]; if (!k && !a) return;
      if ((e.code === 'Enter' || e.code === 'Space') && target instanceof HTMLButtonElement) return;
      e.preventDefault(); if (e.repeat) return; this.device = 'keys'; if (k) { this.down.add(k); this.taps.add(k); } if (a) on(a);
    });
    addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) this.down.delete(k); if (e.code === 'Backspace') this.clearRestart(); });
    addEventListener('blur', () => { this.clearRestart(); this.down.clear(); this.taps.clear(); if (!this.menuOpen) this.on('pause'); });
  }
  private clearRestart() { if (this.restartTimer !== null) { clearTimeout(this.restartTimer); this.restartTimer = null; } }
  clear() { this.down.clear(); this.taps.clear(); this.clearRestart(); this.controls.boost = false; }
  private nav(dir: number) {
    const list = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
    if (!list.length) return; const at = list.indexOf(document.activeElement as HTMLElement);
    const next = at < 0 ? (dir > 0 ? 0 : list.length - 1) : (at + dir + list.length) % list.length; list[next].focus();
  }
  /** Once per drawn frame: read the gamepad, which browsers only update between frames. */
  poll() {
    this.pad = null; for (const p of navigator.getGamepads?.() ?? []) if (p?.connected && p.mapping === 'standard') { this.pad = p; break; } const p = this.pad; if (!p) { this.lookBack = this.down.has('back'); return; }
    const press = p.buttons.map((b) => b.pressed), was = this.padWas; this.padWas = press;
    if (press.some(Boolean) || Math.abs(p.axes[0] ?? 0) > 0.25 || Math.abs(p.axes[1] ?? 0) > 0.25 || (p.buttons[7]?.value ?? 0) > 0.2 || (p.buttons[6]?.value ?? 0) > 0.2) this.device = 'pad';
    if (this.capture) { for (let i = 0; i < Math.min(16, press.length); i++) if (press[i] && !was[i]) { const cb = this.capture; this.capture = null; this.padWas = press; cb(i); return; } this.lookBack = false; return; }
    if (this.menuOpen) {
      const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
      const dx = ax > 0.65 ? 1 : ax < -0.65 ? -1 : 0, dy = ay > 0.65 ? 1 : ay < -0.65 ? -1 : 0;
      // left stick / d-pad walk through the panel's controls, one step per push
      if (dy !== this.stickY) { if (dy) this.nav(dy); this.stickY = dy; } else if (dx !== this.stickX) { if (dx) this.nav(dx); this.stickX = dx; }
      if ((press[13] && !was[13])) this.nav(1); if (press[12] && !was[12]) this.nav(-1);
      if ((press[15] && !was[15])) this.nav(1); if (press[14] && !was[14]) this.nav(-1);
      if (press[0] && !was[0]) { // A: press whatever is focused, or the panel's main action
        const f = document.activeElement as HTMLElement | null;
        if (f && f.closest('.menu') && f.matches('button, summary')) f.click(); else this.on('start');
      } else if ((press[1] && !was[1]) || (press[9] && !was[9])) this.on('pause');
      this.lookBack = false; return;
    }
    // actions bound to pad buttons live in settings so the player can move them
    const pad = this.settings.pad;
    if (press[pad.camera] && !was[pad.camera]) this.on('camera');
    if (press[pad.recover] && !was[pad.recover]) this.on('recover');
    if (press[pad.aids] && !was[pad.aids]) this.on('aids');
    if (press[pad.restart] && !was[pad.restart]) this.on('restart');
    if (press[9] && !was[9]) this.on('pause');
    if (press[5] && !was[5]) this.taps.add('up'); if (press[4] && !was[4]) this.taps.add('down');
    this.lookBack = this.down.has('back') || !!press[pad.lookBack];
  }
  /** Once per physics step, so ramps feel the same at any frame rate. */
  step(dt: number, kmh: number) {
    const c = this.controls, has = (k: string) => this.down.has(k) || this.taps.has(k), t = this.touch;
    if (t.left || t.right || t.gas || t.brake || t.boost) this.device = 'keys';
    if (this.device === 'pad' && this.pad) {
      const dead = this.settings.deadzone, x = this.pad.axes[0] ?? 0, m = clamp((Math.abs(x) - dead) / (0.97 - dead), 0, 1);
      c.steer = clamp(-Math.sign(x) * m ** 1.55 * this.settings.sensitivity, -1, 1);
      const th = this.pad.buttons[7]?.value ?? 0, br = this.pad.buttons[6]?.value ?? 0;
      c.throttle = clamp((th - 0.03) / 0.94, 0, 1); c.brake = clamp((br - 0.03) / 0.94, 0, 1);
      c.boost = !!this.pad.buttons[this.settings.pad.boost]?.pressed;
    } else {
      rampKeys(c, { left: has('left') || t.left, right: has('right') || t.right, gas: has('gas') || t.gas, brake: has('brake') || t.brake }, kmh, dt, this.settings.sensitivity);
      c.boost = has('boost') || t.boost;
    }
    c.gearUp = this.taps.has('up'); c.gearDown = this.taps.has('down'); this.taps.clear();
  }
  /** Shake the gamepad: `heavy` for hits and kerbs, `light` for tyres on the edge. */
  rumble(heavy: number, light: number, now: number) {
    if (!this.pad || this.device !== 'pad' || now - this.lastRumble < 70 || heavy + light < 0.04) return; this.lastRumble = now;
    void this.pad.vibrationActuator?.playEffect('dual-rumble', { duration: 90, strongMagnitude: clamp(heavy), weakMagnitude: clamp(light) }).catch(() => {});
  }
}
