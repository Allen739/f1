import type { Aids } from '../physics/car.ts';
import type { Result } from '../race/session.ts';
import { formatTime } from '../race/session.ts';
import { PAD_ACTIONS, PAD_NAMES, type PadBindings, type Settings } from './settings.ts';

/** Everything the title, pause and results panels need to render. */
export type MenuState = {
  race: boolean; backend: string; best: string; results?: Result[];
  settings: Settings; capturing?: keyof PadBindings | null; touch?: boolean;
};
const esc = (s: string) => s.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
type Unit = 'x' | 'pct' | 'deg';
/** Slider readout: multipliers for feel, percent for dead zone, degrees for view. */
const fmt = (v: number, u: Unit) => (u === 'deg' ? `${Math.round(v)}°` : u === 'pct' ? `${Math.round(v * 100)}%` : `${v.toFixed(2)}×`);
const say = (v: number, u: Unit) => (u === 'deg' ? `${Math.round(v)} degrees` : u === 'pct' ? `${Math.round(v * 100)} percent` : `${v.toFixed(2)} times`);
const sigOf = (el: Element | null, root: HTMLElement) => {
  if (!(el instanceof HTMLElement) || !root.contains(el)) return null;
  for (const a of ['data-a', 'data-toggle', 'data-bind']) if (el.hasAttribute(a)) return `[${a}="${CSS.escape(el.getAttribute(a)!)}"]`;
  if (el.hasAttribute('data-step')) return `[data-step="${CSS.escape(el.getAttribute('data-step')!)}"][data-d="${CSS.escape(el.getAttribute('data-d')!)}"]`;
  if (el.hasAttribute('data-range')) return `input[data-range="${CSS.escape(el.getAttribute('data-range')!)}"]`;
  if (el.tagName === 'SUMMARY') { const k = el.closest('details')?.dataset.k; return k ? `details[data-k="${CSS.escape(k)}"] summary` : 'summary'; }
  return null;
};

/** Title, pause and results panels, drawn like a comic caption. */
export class Menu {
  readonly root = document.createElement('div'); private readonly act: (a: string) => void; private readonly set: (key: string, value?: number | string) => void;
  private mode: 'load' | 'title' | 'pause' | 'results' | 'off' = 'load';
  constructor(parent: HTMLElement, act: (a: string) => void, set: (key: string, value?: number | string) => void) {
    this.act = act; this.set = set; this.root.className = 'menu load'; parent.append(this.root); this.progress('Opening the shop', 0);
    this.root.addEventListener('click', (e) => {
      const pointer = e instanceof MouseEvent && e.detail > 0, target = e.target as HTMLElement, b = target.closest<HTMLButtonElement>('button');
      if (!b || b.disabled) { if (pointer) target.closest<HTMLElement>('summary')?.blur(); return; }
      if (b.dataset.a) this.act(b.dataset.a);
      else if (b.dataset.toggle) this.set(b.dataset.toggle);
      else if (b.dataset.step) this.set('step:' + b.dataset.step, Number(b.dataset.d));
      else if (b.dataset.bind) this.set('bind', b.dataset.bind);
      // A mouse click lets go of focus so Enter afterwards means "start", not "press me again".
      // Keyboard activation keeps focus on the restored control.
      if (pointer) { const now = document.activeElement; if (now instanceof HTMLElement && this.root.contains(now)) now.blur(); }
    });
    this.root.addEventListener('input', (e) => {
      const r = e.target as HTMLInputElement; if (!r.matches?.('input[data-range]')) return;
      const u = r.dataset.unit as Unit, v = +r.value, out = r.closest('.stepper')?.querySelector('output');
      if (out) out.textContent = fmt(v, u); r.setAttribute('aria-valuetext', say(v, u));
    });
    this.root.addEventListener('change', (e) => {
      const r = e.target as HTMLInputElement; if (r.matches?.('input[data-range]')) this.set(r.dataset.range!, Number(r.value));
    });
  }
  get open() { return this.mode !== 'off'; }
  get paused() { return this.mode === 'pause' || this.mode === 'results'; }
  get showing() { return this.mode; }
  progress(label: string, share: number) { this.mode = 'load'; this.root.className = 'menu load'; this.root.removeAttribute('role'); this.root.innerHTML = `<div class="panel small"><h1>SALTLINE</h1><p class="load"><span style="transform:scaleX(${share})"></span></p><p>${esc(label)}</p></div>`; }
  fail(message: string) { this.root.removeAttribute('role'); this.root.innerHTML = `<div class="panel small"><h1>SALTLINE</h1><p><b>The game could not start.</b></p><p>${esc(message)}</p></div>`; }
  private toggle(key: string, label: string, on: boolean) { return `<button class="chip${on ? ' on' : ''}" data-toggle="${key}" aria-pressed="${on}">${label}</button>`; }
  private stepper(key: string, label: string, value: number, min: number, max: number, step: number, unit: Unit = 'x') {
    const id = `rng-${key}`;
    return `<span class="stepper"><button data-step="${key}" data-d="${-step}" aria-label="Decrease ${label}">−</button><input id="${id}" type="range" data-range="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}" aria-valuetext="${say(value, unit)}"><output for="${id}">${fmt(value, unit)}</output><button data-step="${key}" data-d="${step}" aria-label="Increase ${label}">+</button></span>`;
  }
  show(mode: 'title' | 'pause' | 'results', s: MenuState) {
    const same = this.mode === mode, sig = same ? sigOf(document.activeElement, this.root) : null;
    const open = same ? [...this.root.querySelectorAll('details')].map((d) => d.open) : [];
    this.mode = mode; this.root.className = `menu ${mode}`; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-modal', 'true'); this.root.setAttribute('aria-labelledby', 'menu-title');
    const st = s.settings, a: Aids = st.aids, touch = !!s.touch, key = (k: string, t: string) => `<li><span class="keys">${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}</span><span>${t}</span></li>`;
    const heading = mode === 'title' ? 'SALTLINE' : mode === 'pause' ? 'PAUSED' : 'CLASSIFICATION';
    const go = mode === 'results'
      ? `<button class="go" data-a="restart">Race again</button><button data-a="title">Back to title</button>`
      : mode === 'title'
        ? `<button class="go" data-a="start">${s.race ? 'Practice' : 'Drive'}</button><button class="race" data-a="race">3-lap race</button>`
        : `<button class="go" data-a="start">Carry on</button><button data-a="restart">${s.race ? 'Restart race' : 'Back to the grid'}</button>${s.race ? '' : '<button data-a="race">Race</button>'}<button data-a="title">Title</button>`;
    const subtitle = mode === 'results' ? `Port Maren · ${s.race ? '3-lap race classification' : 'Free practice'}` : `Port Maren street circuit · ${s.race ? '3-lap race, 8 cars' : 'Free practice'}`;
    const results = mode === 'results' && s.results ? `<table class="results"><caption class="sr">Race classification</caption><thead><tr><th scope="col">Pos</th><th scope="col">Driver</th><th scope="col">Time</th><th scope="col">Best lap</th></tr></thead><tbody>${s.results.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.place}</td><td><i class="swatch" style="background:${r.colour}"></i>${esc(r.name)}</td><td>${r.time === null ? `<i>On lap ${Math.min(r.laps + 1, 3)}</i>` : formatTime(r.time)}</td><td>${r.best === null ? '–' : formatTime(r.best)}</td></tr>`).join('')}</tbody></table>` : '';
    const controls = `<details class="more" data-k="controls"><summary>Controls</summary><div class="cols">
      <ul>${key('← →', 'Steer')}${key('↑ W', 'Throttle')}${key('↓ S Space', 'Brake')}${key('Q E', 'Gears, help off')}${key('B', 'Look behind')}</ul>
      <ul>${key('C', 'Camera')}${key('R', 'Back on the road')}${key('H', 'Driving help')}${key('T', 'Sparring car')}${key('G', 'Quality')}</ul>
      <ul>${key('F', 'Frame meter')}${key('P Esc', 'Pause')}${key('Bksp', 'Hold to restart')}</ul>
    </div></details>`;
    const tune = `<details class="more" data-k="tune"><summary>Assists, feel &amp; gamepad</summary>
      <div class="tune">
        <div class="tune-row"><span class="lab">Driving helps</span><div class="chips">
          ${this.toggle('aidsSteering', 'Steering', a.steering)}${this.toggle('aidsTraction', 'Traction', a.traction)}${this.toggle('aidsAbs', 'ABS', a.abs)}${this.toggle('aidsAuto', 'Auto gears', a.autoGears)}
        </div></div>
        <div class="tune-row"><span class="lab">Steering response</span>${this.stepper('sensitivity', 'Steering response', st.sensitivity, 0.5, 1.8, 0.1)}</div>
        <div class="tune-row"><span class="lab">Stick dead zone</span>${this.stepper('deadzone', 'Stick dead zone', st.deadzone, 0.02, 0.2, 0.01, 'pct')}</div>
        <div class="tune-row"><span class="lab">Field of view</span>${this.stepper('fov', 'Field of view', st.fov, 50, 74, 2, 'deg')}</div>
        <div class="tune-row"><span class="lab">Gamepad buttons</span><div class="chips">${PAD_ACTIONS.map(({ key: k, name }) => `<button class="chip${s.capturing === k ? ' listening' : ''}" data-bind="${k}" aria-label="${name} button: ${PAD_NAMES[st.pad[k]]}">${name}: ${s.capturing === k ? 'Press…' : PAD_NAMES[st.pad[k]]}</button>`).join('')}</div></div>
        <p class="help">Gamepad: triggers are pedals, left stick steers, bumpers change gear. Pick a button above, then press the pad button to bind it. A and Start stay reserved for menus.</p>
      </div>
    </details>`;
    const opts = `<div class="row opts"><button data-a="quality">Quality: ${s.settings.quality[0].toUpperCase() + s.settings.quality.slice(1)}</button>${this.toggle('sound', 'Sound', st.sound)}<button data-a="aids">All helps: ${a.steering && a.traction && a.abs && a.autoGears ? 'on' : a.steering ? 'mixed' : 'off'}</button><button data-a="spar">Sparring car: ${st.spar ? 'on' : 'off'}</button><button data-a="camera">Camera: ${st.view}</button></div>`;
    const info = `<p class="bestline">${s.best ? `All-time best <b>${s.best}</b>` : 'No saved lap yet'}${mode === 'title' ? ` · ${esc(s.backend)}` : ''}</p>`;
    const padHint = touch ? 'Use the on-screen controls to drive.' : 'Esc / Start pauses · B / Y look & camera with default pad bindings.';
    this.root.innerHTML = `<div class="panel${mode === 'results' ? ' wide' : ''}"><div class="head"><h1 id="menu-title">${heading}</h1>${mode === 'title' ? '' : `<span class="tag">${s.race ? 'Race' : 'Practice'}</span>`}</div><p class="sub">${subtitle}</p>${info}
      <div class="row primary">${go}</div>
      ${results}
      ${mode === 'results' ? '' : opts + controls + tune}
      <p class="pad">${padHint}</p></div>`;
    this.root.querySelectorAll('details').forEach((d, i) => { d.open = open[i] ?? false; });
    const target = sig ? this.root.querySelector<HTMLElement>(sig) : this.root.querySelector<HTMLElement>('.row.primary .go') ?? this.root.querySelector<HTMLElement>('button');
    target?.focus({ preventScroll: true });
  }
  hide() { this.mode = 'off'; this.root.className = 'menu off'; this.root.removeAttribute('role'); this.root.removeAttribute('aria-modal'); this.root.removeAttribute('aria-labelledby'); this.root.innerHTML = ''; }
}
