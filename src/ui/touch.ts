import { icon, keycap } from './icons.ts';

/** On-screen driving controls for touch screens: steering pads on the left, pedals on the right, small system buttons. */
export type TouchState = {
  left: boolean;
  right: boolean;
  gas: boolean;
  brake: boolean;
  boost: boolean;
  /** One press each, taken by the next physics step. */ up: boolean;
  down: boolean;
};
type Hold = 'left' | 'right' | 'gas' | 'brake' | 'boost';
const HOLD: Record<string, Hold> = {
  tleft: 'left',
  tright: 'right',
  tgas: 'gas',
  tbrake: 'brake',
  tboost: 'boost',
};

const arrow = (k: string) => keycap(k).replace(/<\/?kbd[^>]*>/g, '');

export class Touch {
  readonly root = document.createElement('div');
  readonly state: TouchState = {
    left: false,
    right: false,
    gas: false,
    brake: false,
    boost: false,
    up: false,
    down: false,
  };
  private readonly held = new Map<number, { key: Hold; el: HTMLButtonElement }>();
  private readonly on: (a: string) => void;
  enabled = false;
  private active = false;
  constructor(on: (a: string) => void, force = false, onChange?: () => void) {
    this.on = on;
    this.root.className = 'touchpad off';
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Touch driving controls');
    this.root.innerHTML = `<div class="tsteer"><button class="tleft" data-hold="left" aria-label="Steer left">${arrow('←')}</button><button class="tright" data-hold="right" aria-label="Steer right">${arrow('→')}</button></div>
      <div class="tgears"><button data-gear="down" aria-label="Gear down">−</button><button data-gear="up" aria-label="Gear up">+</button></div>
      <div class="tpedals"><button class="tbrake" data-hold="brake" aria-label="Brake">Brake</button><button class="tgas" data-hold="gas" aria-label="Throttle">Go</button></div>
      <div class="ters"><button class="tboost" data-hold="boost" aria-label="Battery boost">${icon('battery')}</button></div>
      <div class="tmini"><button data-act="camera" aria-label="Camera">${icon('camera')}</button><button data-act="recover" aria-label="Repair and rejoin, 3 seconds">${icon('repair')}</button><button data-act="pause" aria-label="Pause">${icon('pause')}</button></div>`;
    this.root.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b || this.root.classList.contains('off')) return;
      e.preventDefault();
      const act = b.dataset.act;
      if (act) {
        this.on(act);
        return;
      }
      const gear = b.dataset.gear;
      if (gear === 'up' || gear === 'down') {
        this.state[gear] = true;
        return;
      }
      const hold = HOLD[b.className];
      if (!hold) return;
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic pointer events have no capture */
      }
      this.held.set(e.pointerId, { key: hold, el: b });
      this.state[hold] = true;
      b.classList.add('down');
    });
    const release = (e: PointerEvent) => {
      const h = this.held.get(e.pointerId);
      if (!h) return;
      this.held.delete(e.pointerId);
      if (![...this.held.values()].some((v) => v.key === h.key)) {
        this.state[h.key] = false;
        h.el.classList.remove('down');
      }
    };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
      this.root.addEventListener(ev, release as EventListener);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    if (force) this.enable();
    else {
      const onTouch = (e: PointerEvent) => {
        if (e.pointerType === 'touch') {
          this.enable();
          onChange?.();
        }
      };
      addEventListener('pointerdown', onTouch, { passive: true });
      addEventListener(
        'touchstart',
        () => {
          if (!this.enabled) {
            this.enable();
            onChange?.();
          }
        },
        { passive: true, once: true },
      );
    }
  }
  enable() {
    if (this.enabled) return;
    this.enabled = true;
    document.body.classList.add('touch');
  }
  /** Show only while driving; a pause or results panel hides the pads. */
  setActive(on: boolean) {
    if (on === this.active) return;
    this.active = on;
    this.root.classList.toggle('off', !on);
    if (!on) this.clear();
  }
  /** Gear buttons are only there when you change gear yourself. */
  setGears(byHand: boolean) {
    this.root.classList.toggle('manual', byHand);
  }
  clear() {
    this.held.clear();
    this.state.up = this.state.down = false;
    for (const k of ['left', 'right', 'gas', 'brake', 'boost'] as Hold[]) this.state[k] = false;
    this.root.querySelectorAll('button.down').forEach((b) => b.classList.remove('down'));
  }
}
