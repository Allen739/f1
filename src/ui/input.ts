import { clamp } from '../core/maths.ts';
import type { Controls } from '../physics/car.ts';
import { rampKeys } from '../physics/keys.ts';
import type { Settings } from './settings.ts';
import type { NavKey } from './menu.ts';
import type { TouchState } from './touch.ts';

export type Action = 'pause' | 'camera' | 'recover' | 'restart' | 'aids' | 'meter' | 'quality';
const KEYS: Record<string, string> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'brake',
  KeyE: 'up',
  ShiftLeft: 'up',
  KeyQ: 'down',
  ControlLeft: 'down',
  KeyB: 'back',
  KeyX: 'boost',
};
const ACTIONS: Record<string, Action> = {
  Escape: 'pause',
  KeyP: 'pause',
  KeyC: 'camera',
  KeyR: 'recover',
  KeyH: 'aids',
  KeyF: 'meter',
  KeyG: 'quality',
};
const MENU_KEYS: Record<string, NavKey> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Enter: 'ok',
  NumpadEnter: 'ok',
  Space: 'ok',
  Escape: 'back',
  Backspace: 'back',
  KeyQ: 'prev',
  KeyE: 'next',
};
const HOLD_RESTART = 550;
/** A held direction in the menus moves again after this many milliseconds, then at the second figure. */
const REPEAT = [380, 110];

/** Keyboard and gamepad, turned into the same smooth controls. Whichever was touched last is in charge. */
export class Input {
  readonly controls: Controls = {
    steer: 0,
    throttle: 0,
    brake: 0,
    gearUp: false,
    gearDown: false,
    boost: false,
  };
  lookBack = false;
  device: 'keys' | 'pad' = 'keys';
  touch: TouchState = {
    left: false,
    right: false,
    gas: false,
    brake: false,
    boost: false,
    up: false,
    down: false,
  };
  menuOpen = false;
  capture: ((button: number) => void) | null = null;
  private down = new Set<string>();
  private taps = new Set<string>();
  private padWas: boolean[] = [];
  private readonly on: (a: Action) => void;
  private readonly menu: (k: NavKey) => void;
  private readonly settings: Settings;
  private lastRumble = -1e9;
  private pad: Gamepad | null = null;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private held: NavKey | null = null;
  private nextRepeat = 0;
  constructor(on: (a: Action) => void, menu: (k: NavKey) => void, settings: Settings) {
    this.on = on;
    this.menu = menu;
    this.settings = settings;
    addEventListener('keydown', (e) => {
      const target = e.target;
      if ((e.ctrlKey && e.code !== 'ControlLeft') || e.metaKey || e.altKey) return;
      if (this.menuOpen) {
        // the menus own the whole keyboard, so nothing a browser does with it gets in the way
        this.device = 'keys';
        if (e.code === 'KeyP') {
          e.preventDefault();
          if (!e.repeat) this.on('pause');
          return;
        }
        const k: NavKey | undefined = e.code === 'Tab' ? (e.shiftKey ? 'up' : 'down') : MENU_KEYS[e.code];
        if (!k) return;
        e.preventDefault();
        if (!e.repeat || k === 'up' || k === 'down' || k === 'left' || k === 'right') this.menu(k);
        return;
      }
      if (e.code === 'Backspace') {
        if (target instanceof HTMLInputElement) return;
        e.preventDefault();
        if (!e.repeat) this.holdRestart();
        return;
      }
      const k = KEYS[e.code],
        a = ACTIONS[e.code];
      if (!k && !a) return;
      if ((e.code === 'Enter' || e.code === 'Space') && target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (e.repeat) return;
      this.device = 'keys';
      if (k) {
        this.down.add(k);
        this.taps.add(k);
      }
      if (a) on(a);
    });
    addEventListener('keyup', (e) => {
      if (this.menuOpen && e.code === 'Space') e.preventDefault();
      const k = KEYS[e.code];
      if (k) this.down.delete(k);
      if (e.code === 'Backspace') this.clearRestart();
    });
    addEventListener('blur', () => {
      this.clearRestart();
      this.down.clear();
      this.taps.clear();
      if (!this.menuOpen) this.on('pause');
    });
  }
  /** Restarting throws the race away, so the button has to be held. */
  private holdRestart() {
    this.clearRestart();
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      this.on('restart');
    }, HOLD_RESTART);
  }
  private clearRestart() {
    if (this.restartTimer !== null) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }
  clear() {
    this.down.clear();
    this.taps.clear();
    this.clearRestart();
    this.controls.boost = false;
  }
  /** Once per drawn frame: read the gamepad, which browsers only update between frames. */
  poll() {
    this.pad = null;
    for (const p of navigator.getGamepads?.() ?? [])
      if (p?.connected && p.mapping === 'standard') {
        this.pad = p;
        break;
      }
    const p = this.pad;
    if (!p) {
      this.lookBack = this.down.has('back');
      return;
    }
    const press = p.buttons.map((b) => b.pressed),
      was = this.padWas;
    this.padWas = press;
    if (
      press.some(Boolean) ||
      Math.abs(p.axes[0] ?? 0) > 0.25 ||
      Math.abs(p.axes[1] ?? 0) > 0.25 ||
      (p.buttons[7]?.value ?? 0) > 0.2 ||
      (p.buttons[6]?.value ?? 0) > 0.2
    )
      this.device = 'pad';
    if (this.capture) {
      for (let i = 0; i < Math.min(16, press.length); i++)
        if (press[i] && !was[i]) {
          const cb = this.capture;
          this.capture = null;
          this.padWas = press;
          cb(i);
          return;
        }
      this.lookBack = false;
      return;
    }
    if (this.menuOpen) {
      const ax = p.axes[0] ?? 0,
        ay = p.axes[1] ?? 0,
        now = performance.now();
      const dir: NavKey | null =
        press[12] || ay < -0.6
          ? 'up'
          : press[13] || ay > 0.6
            ? 'down'
            : press[14] || ax < -0.6
              ? 'left'
              : press[15] || ax > 0.6
                ? 'right'
                : null;
      if (dir !== this.held) {
        this.held = dir;
        this.nextRepeat = now + REPEAT[0];
        if (dir) this.menu(dir);
      } else if (dir && now > this.nextRepeat) {
        this.nextRepeat = now + REPEAT[1];
        this.menu(dir);
      }
      const hit = (i: number) => press[i] && !was[i];
      if (hit(0)) this.menu('ok');
      else if (hit(1)) this.menu('back');
      else if (hit(4)) this.menu('prev');
      else if (hit(5)) this.menu('next');
      else if (hit(9)) this.on('pause');
      this.lookBack = false;
      return;
    }
    this.held = null;
    // actions bound to pad buttons live in settings so the player can move them
    const pad = this.settings.pad;
    if (press[pad.camera] && !was[pad.camera]) this.on('camera');
    if (press[pad.recover] && !was[pad.recover]) this.on('recover');
    if (press[pad.aids] && !was[pad.aids]) this.on('aids');
    if (press[pad.restart] && !was[pad.restart]) this.holdRestart();
    else if (!press[pad.restart] && was[pad.restart]) this.clearRestart();
    if (press[9] && !was[9]) this.on('pause');
    if (press[5] && !was[5]) this.taps.add('up');
    if (press[4] && !was[4]) this.taps.add('down');
    this.lookBack = this.down.has('back') || !!press[pad.lookBack];
  }
  /** Once per physics step, so ramps feel the same at any frame rate. */
  step(dt: number, kmh: number) {
    const c = this.controls,
      has = (k: string) => this.down.has(k) || this.taps.has(k),
      t = this.touch;
    if (t.left || t.right || t.gas || t.brake || t.boost) this.device = 'keys';
    if (this.device === 'pad' && this.pad) {
      const dead = this.settings.deadzone,
        x = this.pad.axes[0] ?? 0,
        m = clamp((Math.abs(x) - dead) / (0.97 - dead), 0, 1);
      c.steer = clamp(-Math.sign(x) * m ** 1.55 * this.settings.sensitivity, -1, 1);
      const th = this.pad.buttons[7]?.value ?? 0,
        br = this.pad.buttons[6]?.value ?? 0;
      c.throttle = clamp((th - 0.03) / 0.94, 0, 1);
      c.brake = clamp((br - 0.03) / 0.94, 0, 1);
      c.boost = !!this.pad.buttons[this.settings.pad.boost]?.pressed;
    } else {
      rampKeys(
        c,
        {
          left: has('left') || t.left,
          right: has('right') || t.right,
          gas: has('gas') || t.gas,
          brake: has('brake') || t.brake,
        },
        kmh,
        dt,
        this.settings.sensitivity,
      );
      c.boost = has('boost') || t.boost;
    }
    c.gearUp = this.taps.has('up') || t.up;
    c.gearDown = this.taps.has('down') || t.down;
    t.up = t.down = false;
    this.taps.clear();
  }
  /** Shake the gamepad: `heavy` for hits and kerbs, `light` for tyres on the edge. */
  rumble(heavy: number, light: number, now: number) {
    if (!this.pad || this.device !== 'pad' || now - this.lastRumble < 70 || heavy + light < 0.04) return;
    this.lastRumble = now;
    void this.pad.vibrationActuator
      ?.playEffect('dual-rumble', {
        duration: 90,
        strongMagnitude: clamp(heavy),
        weakMagnitude: clamp(light),
      })
      .catch(() => {});
  }
}
