import type { Aids } from '../physics/car.ts';
import type { Career, Reward, Standing } from '../race/career.ts';
import type { Result } from '../race/session.ts';
import { formatTime } from '../race/session.ts';
import { PAD_ACTIONS, PAD_NAMES, type PadBindings, type Settings } from './settings.ts';

export type PreviewState = { index: number; name: string; note: string; shots: { name: string; note: string }[] };
/** Everything the title, preview, pause and results panels need to render. */
export type MenuState = {
  route: string; position: number; lap: number; front: number; rear: number; faults?: string[];
  distance: string; race: boolean; backend: string; best: string; results?: Result[];
  venueName: string; venueSeries: string; venueTagline: string; raceLaps: number;
  settings: Settings; capturing?: keyof PadBindings | null; touch?: boolean;
  career?: Career; standings?: Standing[]; reward?: Reward; preview?: PreviewState;
};
const esc = (s: string) => s.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
const money = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);
type Unit = 'x' | 'pct' | 'deg';
/** Slider readout: multipliers for feel, percent for dead zone, degrees for view. */
const fmt = (v: number, u: Unit) => (u === 'deg' ? `${Math.round(v)}°` : u === 'pct' ? `${Math.round(v * 100)}%` : `${v.toFixed(2)}×`);
const say = (v: number, u: Unit) => (u === 'deg' ? `${Math.round(v)} degrees` : u === 'pct' ? `${Math.round(v * 100)} percent` : `${v.toFixed(2)} times`);
const sigOf = (el: Element | null, root: HTMLElement) => {
  if (!(el instanceof HTMLElement) || !root.contains(el)) return null;
  for (const a of ['data-a', 'data-toggle', 'data-bind', 'data-shot']) if (el.hasAttribute(a)) return `[${a}="${CSS.escape(el.getAttribute(a)!)}"]`;
  if (el.hasAttribute('data-step')) return `[data-step="${CSS.escape(el.getAttribute('data-step')!)}"][data-d="${CSS.escape(el.getAttribute('data-d')!)}"]`;
  if (el.hasAttribute('data-range')) return `input[data-range="${CSS.escape(el.getAttribute('data-range')!)}"]`;
  if (el.tagName === 'SUMMARY') { const k = el.closest('details')?.dataset.k; return k ? `details[data-k="${CSS.escape(k)}"] summary` : 'summary'; }
  return null;
};

/** Title, environment preview, pause and results panels, with shared controls and focus restoration. */
export class Menu {
  shot = 0;
  readonly root = document.createElement('div'); private readonly act: (a: string) => void; private readonly set: (key: string, value?: number | string) => void;
  private venue = { name: 'Port Maren', series: 'Street Series' };
  private mode: 'load' | 'title' | 'preview' | 'pause' | 'results' | 'off' = 'load';
  constructor(parent: HTMLElement, act: (a: string) => void, set: (key: string, value?: number | string) => void, venue?: { name: string; series: string }) {
    this.act = act; this.set = set; if (venue) this.venue = { name: venue.name, series: venue.series }; this.root.className = 'menu load'; parent.append(this.root); this.progress('Opening the shop', 0);
    this.root.addEventListener('click', (e) => {
      const pointer = e instanceof MouseEvent && e.detail > 0, target = e.target as HTMLElement, b = target.closest<HTMLButtonElement>('button');
      if (!b || b.disabled) { if (pointer) target.closest<HTMLElement>('summary')?.blur(); return; }
      if (b.dataset.a === 'angle') {
        this.shot = (this.shot + 1) % 3;
        b.textContent = this.angleLabel();
      } else if (b.dataset.a) this.act(b.dataset.a);
      else if (b.dataset.shot !== undefined) this.set('shot', Number(b.dataset.shot));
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
  private angleLabel() { return ['01   Front','02   Profile','03   Rear'][this.shot] + '   ›'; }
  setVenue(venue: { name: string; series: string }) { this.venue = { name: venue.name, series: venue.series }; }
  get open() { return this.mode !== 'off'; }
  get paused() { return this.mode === 'pause' || this.mode === 'results'; }
  get showing() { return this.mode; }
  progress(label: string, share: number) { this.mode = 'load'; this.root.className = 'menu load'; this.root.removeAttribute('role'); this.root.innerHTML = `<div class="panel small"><div class="series"><i></i> ${esc(this.venue.name.toUpperCase())} &nbsp; / &nbsp; ${esc(this.venue.series.toUpperCase())}</div><h1>AFTERGRID</h1><p class="load"><span style="transform:scaleX(${share})"></span></p><p>${esc(label)}</p></div>`; }
  fail(message: string) { this.root.removeAttribute('role'); this.root.innerHTML = `<div class="panel small"><h1>AFTERGRID</h1><p><b>The game could not start.</b></p><p>${esc(message)}</p></div>`; }
  private toggle(key: string, label: string, on: boolean) { return `<button class="chip${on ? ' on' : ''}" data-toggle="${key}" aria-pressed="${on}">${label}</button>`; }
  private stepper(key: string, label: string, value: number, min: number, max: number, step: number, unit: Unit = 'x') {
    const id = `rng-${key}`;
    return `<span class="stepper"><button data-step="${key}" data-d="${-step}" aria-label="Decrease ${label}">−</button><input id="${id}" type="range" data-range="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}" aria-valuetext="${say(value, unit)}"><output for="${id}">${fmt(value, unit)}</output><button data-step="${key}" data-d="${step}" aria-label="Increase ${label}">+</button></span>`;
  }
  show(mode: 'title' | 'preview' | 'pause' | 'results', s: MenuState) {
    const same = this.mode === mode, sig = same ? sigOf(document.activeElement, this.root) : null;
    const open = same ? [...this.root.querySelectorAll('details')].map((d) => d.open) : [];
    this.mode = mode; this.root.className = `menu ${mode}`; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-modal', 'true'); this.root.setAttribute('aria-labelledby', 'menu-title');
    const st = s.settings, a: Aids = st.aids, touch = !!s.touch, key = (k: string, t: string) => `<li><span class="keys">${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}</span><span>${t}</span></li>`;
    const venueName = s.venueName, venueSeries = s.venueSeries, tagline = s.venueTagline, venueUpper = esc(venueName.toUpperCase()), seriesUpper = esc(venueSeries.toUpperCase());
    this.venue = { name: venueName, series: venueSeries };
    if (mode === 'preview' && s.preview) {
      const pv = s.preview, idx = Math.max(0, Math.min(pv.shots.length - 1, pv.index)), shot = pv.shots[idx] ?? { name: pv.name, note: pv.note };
      const dots = pv.shots.map((q, i) => `<button type="button" class="shot-dot${i === idx ? ' on' : ''}" data-shot="${i}" aria-pressed="${i === idx}" aria-label="View ${i + 1}: ${esc(q.name)}">${String(i + 1).padStart(2, '0')}</button>`).join('');
      this.root.innerHTML = `<div class="panel preview-panel">
        <div class="series"><i></i> Environment preview &nbsp; / &nbsp; ${venueUpper}</div>
        <div class="head"><h1 id="menu-title">${esc(venueName)}</h1><span class="shot-count">${String(idx + 1).padStart(2, '0')}<i> / ${String(pv.shots.length).padStart(2, '0')}</i></span></div>
        <p class="sub">${esc(venueSeries)} &nbsp; / &nbsp; ${s.distance} km &nbsp; / &nbsp; ${esc(tagline)}</p>
        <div class="preview-shot" aria-live="polite"><h2 class="shot-name">${esc(shot.name)}</h2><p class="shot-note">${esc(shot.note)}</p></div>
        <div class="shot-rail" role="group" aria-label="Preview views">${dots}</div>
        <div class="row preview-actions">
          <button class="go" data-a="nextshot"><small>N / →</small>Next view</button>
          <button class="race" data-a="race"><small>${s.raceLaps} LAPS &nbsp; / &nbsp; P6</small>Race here</button>
        </div>
        <div class="row opts preview-opts">
          <button data-a="venue" aria-label="Circuit: ${esc(venueName)}. Press to change circuit."><small>V</small>Circuit: ${esc(venueName)}</button>
          <button data-a="light"><small>L</small>Light: ${st.light}</button>
          <button data-a="title"><small>Esc</small>Back to title</button>
        </div>
        <p class="pad">${touch ? 'Tap a view, or Next view, to look around.' : 'N or → next view &nbsp; · &nbsp; ← previous &nbsp; · &nbsp; V circuit &nbsp; · &nbsp; L lighting &nbsp; · &nbsp; Esc back'}</p>
      </div>
      <aside class="course preview-course"><div>${venueUpper} <span>${s.distance} KM</span></div>${s.route}</aside>`;
      const target = sig ? this.root.querySelector<HTMLElement>(sig) : this.root.querySelector<HTMLElement>('[data-a="nextshot"]');
      target?.focus({ preventScroll: true });
      return;
    }
    const heading = mode === 'title' ? 'AFTERGRID' : mode === 'pause' ? 'PAUSED' : 'CLASSIFICATION';
    const go = mode === 'results'
      ? `<button class="go" data-a="restart">Race again</button><button data-a="title">Back to title</button>`
      : mode === 'title'
        ? `<button class="go" data-a="start"><small>OPEN SESSION</small>Free practice</button><button class="race" data-a="race"><small>${s.raceLaps} LAPS &nbsp; / &nbsp; P6</small>Grand Prix</button>`
        : `<button class="go" data-a="start">Carry on</button><button data-a="restart">${s.race ? 'Restart race' : 'Back to the grid'}</button>${s.race ? '' : '<button data-a="race">Race</button>'}<button data-a="title">Title</button>`;
    const subtitle = mode === 'results' ? `${esc(venueName)} · ${s.race ? `${s.raceLaps}-lap race classification` : 'Free practice'}` : `${esc(venueName)} · ${s.race ? `${s.raceLaps}-lap race, 8 cars` : 'Free practice'}`;
    const results = mode === 'results' && s.results ? `<table class="results"><caption class="sr">Race classification</caption><thead><tr><th scope="col">Pos</th><th scope="col">Driver</th><th scope="col">Time</th><th scope="col">Best lap</th></tr></thead><tbody>${s.results.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.place}</td><td><i class="swatch" style="background:${r.colour}"></i>${esc(r.name)}</td><td>${r.time === null ? `<i>On lap ${Math.min(r.laps + 1, s.raceLaps)}</i>` : formatTime(r.time)}</td><td>${r.best === null ? '–' : formatTime(r.best)}</td></tr>`).join('')}</tbody></table>` : '';
    const mine = s.standings?.find((r) => r.isPlayer);
    const earn = mode === 'results' && s.reward ? (() => {
      const r = s.reward!, head = r.win ? 'WINNER' : r.podium ? 'PODIUM' : 'POINTS FINISH';
      const line = r.win ? `Top step at ${esc(venueName)}` : r.podium ? `${ordinal(r.place)} on the podium` : `${ordinal(r.place)} in the classification`;
      return `<div class="reward${r.win ? ' win' : r.podium ? ' podium' : ''}"><div class="medal"><b>${r.place}</b><span>${r.place === 1 ? 'GOLD' : r.place === 2 ? 'SILVER' : r.place === 3 ? 'BRONZE' : 'PLACE'}</span></div><div class="earned"><p class="eyebrow">${head}</p><p class="say">${line}</p><p class="take"><span><b>+${r.points} pts</b></span><span><b>+${money(r.credits)} cr</b>${r.fastestLap ? ` <em>incl. fastest lap +${r.bonusPoints} pt · +${money(r.bonusCredits)} cr</em>` : ''}</span>${mine ? `<span class="seat">Championship P${mine.place} · ${mine.points} pts</span>` : ''}</p></div></div>`;
    })() : '';
    const table = mode === 'results' && s.standings ? `<table class="standings"><caption class="sr">Championship standings</caption><thead><tr><th scope="col">Pos</th><th scope="col">Driver</th><th scope="col">Pts</th></tr></thead><tbody>${s.standings.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.place}</td><td><i class="swatch" style="background:${r.colour}"></i>${esc(r.name)}</td><td>${r.points}</td></tr>`).join('')}</tbody></table>` : '';
    const resultBody = mode === 'results' && s.results ? `${earn}<div class="result-grid">${results}${table}</div>` : '';
    const career = mode === 'title' && s.career ? (s.career.races > 0 && mine
      ? `<p class="careerline"><b>Championship P${mine.place}</b> · ${mine.points} pts · ${money(s.career.credits)} cr · ${s.career.wins} ${s.career.wins === 1 ? 'win' : 'wins'} · ${s.career.podiums} ${s.career.podiums === 1 ? 'podium' : 'podiums'} · ${s.career.races} ${s.career.races === 1 ? 'race' : 'races'}</p>`
      : `<p class="careerline fresh">Championship debut · No starts yet</p>`) : '';
    const controls = `<details class="more" data-k="controls"><summary>Controls</summary><div class="cols">
      <ul>${key('← →', 'Steer')}${key('↑ W', 'Throttle')}${key('↓ S Space', 'Brake')}${key('Q E', 'Gears, help off')}${key('B', 'Look behind')}</ul>
      <ul>${key('C', 'Camera')}${key('X', 'ERS boost')}${key('R', 'Recover & repair (+3s)')}${key('H', 'Driving help')}${key('T', 'Sparring car')}${key('G', 'Quality')}</ul>
      <ul>${key('F', 'Frame meter')}${key('V', 'Change circuit')}${key('N', 'Preview circuit')}${key('P Esc', 'Pause')}${key('Bksp', 'Hold to restart')}</ul>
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
        <p class="help">Gamepad: triggers are pedals, left stick steers, bumpers change gear and L3 boosts ERS. Pick a button above, then press the pad button to bind it. A and Start stay reserved for menus.</p>
      </div>
    </details>`;
    const event = mode === 'title' ? `<div class="event-setup">
      <button class="venue" data-a="venue" aria-label="Circuit: ${esc(venueName)}. Press to change circuit."><small>Circuit · V</small>${esc(venueName)}</button>
      <button data-a="difficulty"><small>Rivals</small>${st.difficulty}</button>
      <button data-a="light"><small>Lighting</small>${st.light}</button>
      <button data-a="angle" aria-label="Cycle car showcase angle">${this.angleLabel()}</button>
      <button class="preview" data-a="preview" aria-label="Preview the environments at ${esc(venueName)}"><small>Environment preview · N</small>Look around <span aria-hidden="true">›</span></button>
    </div>` : '';
    const condition = mode === 'pause' ? `<div class="condition">
      <span>${s.race ? `P${s.position} / 8 · LAP ${s.lap} / ${s.raceLaps}` : 'PRACTICE'}</span>
      <span>FRONT DAMAGE <b>${Math.round(s.front*100)}%</b></span>
      <span>REAR DAMAGE <b>${Math.round(s.rear*100)}%</b></span>
      ${s.faults?.length ? `<span class="faults">${esc(s.faults.join(' · '))}</span>` : ''}
    </div>` : '';
    const opts = `<div class="row opts">${mode === 'pause' ? `<button data-a="light">Light: ${st.light}</button>` : ''}<button data-a="quality">Quality: ${s.settings.quality[0].toUpperCase() + s.settings.quality.slice(1)}</button>${this.toggle('sound', 'Sound', st.sound)}<button data-a="aids">All helps: ${a.steering && a.traction && a.abs && a.autoGears ? 'on' : a.steering ? 'mixed' : 'off'}</button>${s.race ? '' : `<button data-a="spar">Practice ghost: ${st.spar ? 'on' : 'off'}</button>`}<button data-a="camera">Camera: ${st.view}</button></div>`;
    const info = `<p class="bestline">${s.best ? `All-time best <b>${s.best}</b>` : 'Best lap &nbsp; —'}${mode === 'title' ? ` · ${esc(s.backend)}` : ''}</p>`;
    const padHint = touch ? 'Use the on-screen controls to drive.' : 'Esc  Pause     /     C  Camera     /     R  Recover & repair (+3s)';
    this.root.innerHTML = `<div class="panel${mode === 'results' ? ' wide' : ''}"><div class="series"><i></i> ${venueUpper} &nbsp; / &nbsp; ${seriesUpper}</div><div class="head"><h1 id="menu-title">${heading}</h1>${mode === 'title' ? '' : `<span class="tag">${s.race ? 'Race' : 'Practice'}</span>`}</div><p class="sub">${mode === 'title' ? `${esc(tagline)} &nbsp; / &nbsp; ${s.distance} km &nbsp; / &nbsp; 8 drivers` : subtitle}</p>${career}
      <div class="row primary">${go}</div>
      ${event}${condition}${resultBody}
      ${mode === 'results' ? '' : opts + controls + tune}
      ${info}${mode === 'results' ? '' : `<p class="pad">${padHint}</p>`}</div>
      ${mode === 'title' ? `<aside class="course"><div>${venueUpper} <span>${s.distance} KM</span></div>${s.route}</aside>
        <aside class="entry" aria-hidden="true"><strong>07</strong><span>PRIVATEER &nbsp; / &nbsp; FORMULA</span></aside>` : ''}`;
    this.root.querySelectorAll('details').forEach((d, i) => { d.open = open[i] ?? false; });
    const target = sig ? this.root.querySelector<HTMLElement>(sig) : this.root.querySelector<HTMLElement>('.row.primary .go') ?? this.root.querySelector<HTMLElement>('button');
    target?.focus({ preventScroll: true });
  }
  hide() { this.mode = 'off'; this.root.className = 'menu off'; this.root.removeAttribute('role'); this.root.removeAttribute('aria-modal'); this.root.removeAttribute('aria-labelledby'); this.root.innerHTML = ''; }
}
