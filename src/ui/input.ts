import { clamp } from '../core/maths.ts';
import type { Controls } from '../physics/car.ts';
import { rampKeys } from '../physics/keys.ts';

export type Action = 'start' | 'pause' | 'camera' | 'recover' | 'restart' | 'aids' | 'meter' | 'spar' | 'quality';
const KEYS: Record<string, string> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake', KeyE: 'up', ShiftLeft: 'up', KeyQ: 'down', ControlLeft: 'down', KeyB: 'back' };
const ACTIONS: Record<string, Action> = { Enter: 'start', Escape: 'pause', KeyP: 'pause', KeyC: 'camera', KeyR: 'recover', Backspace: 'restart', KeyH: 'aids', KeyF: 'meter', KeyT: 'spar', KeyG: 'quality' };
const PAD: [number, Action][] = [[0, 'start'], [9, 'pause'], [3, 'camera'], [1, 'recover'], [8, 'restart'], [2, 'aids']];

/** Keyboard and gamepad, turned into the same smooth controls. Whichever was touched last is in charge. */
export class Input {
  readonly controls: Controls = { steer: 0, throttle: 0, brake: 0, gearUp: false, gearDown: false }; lookBack = false; device: 'keys' | 'pad' = 'keys';
  private down = new Set<string>(); private taps = new Set<string>(); private padWas: boolean[] = []; private readonly on: (a: Action) => void; private lastRumble = 0; private pad: Gamepad | null = null;
  constructor(on: (a: Action) => void) {
    this.on = on;
    addEventListener('keydown', (e) => { if (e.ctrlKey && e.code !== 'ControlLeft' || e.metaKey || e.altKey) return; const k = KEYS[e.code], a = ACTIONS[e.code]; if (!k && !a) return; if ((e.code === 'Enter' || e.code === 'Space') && e.target instanceof HTMLButtonElement) return; /* a focused menu button keeps its own keys */ e.preventDefault(); if (e.repeat) return; this.device = 'keys'; if (k) { this.down.add(k); this.taps.add(k); } if (a) on(a); });
    addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) this.down.delete(k); }); addEventListener('blur', () => { this.down.clear(); this.on('pause'); });
  }
  /** Once per drawn frame: read the gamepad, which browsers only update between frames. */
  poll() {
    this.pad = null; for (const p of navigator.getGamepads?.() ?? []) if (p?.connected && p.mapping === 'standard') { this.pad = p; break; } const p = this.pad; if (!p) { this.lookBack = this.down.has('back'); return; }
    const press = p.buttons.map((b) => b.pressed); if (press.some(Boolean) || Math.abs(p.axes[0]) > 0.25) this.device = 'pad';
    for (const [i, a] of PAD) if (press[i] && !this.padWas[i]) this.on(a); if (press[5] && !this.padWas[5]) this.taps.add('up'); if (press[4] && !this.padWas[4]) this.taps.add('down'); this.padWas = press; this.lookBack = this.down.has('back') || !!press[11];
  }
  /** Once per physics step, so ramps feel the same at any frame rate. */
  step(dt: number, kmh: number) {
    const c = this.controls, has = (k: string) => this.down.has(k) || this.taps.has(k);
    if (this.device === 'pad' && this.pad) {
      const x = this.pad.axes[0], dead = 0.07, m = clamp((Math.abs(x) - dead) / (0.97 - dead)); c.steer = -Math.sign(x) * m ** 1.55; c.throttle = clamp((this.pad.buttons[7].value - 0.03) / 0.94); c.brake = clamp((this.pad.buttons[6].value - 0.03) / 0.94);
    } else {
      rampKeys(c, { left: has('left'), right: has('right'), gas: has('gas'), brake: has('brake') }, kmh, dt);
    }
    c.gearUp = this.taps.has('up'); c.gearDown = this.taps.has('down'); this.taps.clear();
  }
  /** Shake the gamepad: `heavy` for hits and kerbs, `light` for tyres on the edge. */
  rumble(heavy: number, light: number, now: number) {
    if (!this.pad || this.device !== 'pad' || now - this.lastRumble < 70 || heavy + light < 0.04) return; this.lastRumble = now;
    void this.pad.vibrationActuator?.playEffect('dual-rumble', { duration: 90, strongMagnitude: clamp(heavy), weakMagnitude: clamp(light) }).catch(() => {});
  }
}
