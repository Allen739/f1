import { TEAMS } from '../rivals/teams.ts';
import { formatTime, type News, type Session } from '../race/session.ts';
import type { Circuit } from '../track/circuit.ts';

const el = (cls: string, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
/** Text and bars that only touch the page when they change. */
class Bar { private last = -1; private readonly e: HTMLElement; private readonly axis: string; constructor(e: HTMLElement, axis: 'X' | 'Y') { this.e = e; this.axis = axis; } set(v: number) { const q = Math.round(v * 100) / 100; if (q !== this.last) { this.last = q; this.e.style.transform = `scale${this.axis}(${q})`; } } }
class Txt { private last = ''; private readonly e: HTMLElement; constructor(e: HTMLElement) { this.e = e; } set(v: string) { if (v !== this.last) { this.last = v; this.e.textContent = v; } } }
const TYRES = ['Front left', 'Front right', 'Rear left', 'Rear right'], NONE = '–:––.–––';
type Live = { el: HTMLElement; born: number; life: number };
type Row = { el: HTMLElement; place: Txt; gap: Txt; at: number };
/** The physics names faults in capitals; people read them as a sentence. */
export const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** What you need while driving: where you are and who is around you on the left, time on the right, the car at the bottom. */
export class Hud {
  readonly root = el('hud no-race'); private t: Record<string, Txt> = {}; private q = (s: string) => this.root.querySelector(s) as HTMLElement; private map: { x: (v: number) => number; y: (v: number) => number };
  private rev: HTMLElement; private you: HTMLElement; private spar: HTMLElement; private rivals: HTMLElement[]; private lamps: HTMLElement[]; private tyres: HTMLElement[]; private tow: HTMLElement; private toastBox: HTMLElement; private bars: Bar[]; private mapH: number; private revClass = ''; private lampsOn = -1;
  private ersBox: HTMLElement; private ersClass = ''; private ersSay = ''; private rows: Row[]; private spotter: HTMLElement; private deltaBox: HTMLElement; private sectors: { el: HTMLElement; text: Txt; look: string }[];
  private fast = 0; private slow = 0; private tower = 0; private clock = 0; private toasts: Live[] = [];

  constructor(circuit: Circuit, parent: HTMLElement) {
    const xs = [...circuit.x], ys = [...circuit.y], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), S = Math.min(300 / (x1 - x0), 190 / (y1 - y0)), W = (x1 - x0) * S + 20, H = (y1 - y0) * S + 20;
    const X = (v: number) => (v - x0) * S + 10, Y = (v: number) => (y1 - v) * S + 10; this.map = { x: (v) => (X(v) / W) * 100, y: (v) => (Y(v) / H) * 100 }; this.mapH = H;
    let d = ''; for (let i = 0; i < circuit.n; i += 4) d += `${d ? 'L' : 'M'}${X(xs[i]).toFixed(1)} ${Y(ys[i]).toFixed(1)}`; const sx = X(circuit.x[0]), sy = Y(circuit.y[0]);
    this.root.innerHTML = `
      <div class="tl"><div class="place box"><div class="pos" data-t="pos">1</div><div class="lap"><span data-t="lapLabel">Lap</span><b data-t="lap">1</b></div></div>
        <div class="tower" aria-hidden="true">${TEAMS.map((t, i) => `<div class="${i === 0 ? 'me' : ''}" style="--c:${t.colour}"><b></b><i></i>${t.short}<em></em></div>`).join('')}</div></div>
      <div class="tr"><div class="box clock" data-t="clock" role="timer" aria-label="Lap time">0:00.000</div><div class="sectors" aria-hidden="true"><div></div><div></div><div></div></div><div class="box times"><i>Best</i><em data-t="best">${NONE}</em><i>Last</i><em data-t="last">${NONE}</em></div><div class="delta" data-t="delta"></div><div class="box gap" data-t="gap"></div><div class="damage" data-t="damage" role="status"></div></div>
      <div class="bl"><svg viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}" aria-hidden="true"><path d="${d}Z" class="edge"/><path d="${d}Z" class="road"/><path d="M${sx} ${sy - 8}V${sy + 8}" class="line"/></svg>${'<div class="dot rival" aria-hidden="true"></div>'.repeat(7)}<div class="dot spar"></div><div class="dot you"></div></div>
      <div class="br"><div class="tyres" role="group" aria-label="Tyre temperatures">${'<i></i>'.repeat(4)}</div><div class="pedals"><i class="th" title="Throttle"></i><i class="bk" title="Brake"></i></div><div class="box dash"><div class="gear" data-t="gear">N</div><div class="speed"><b data-t="kmh">0</b><span>km/h</span></div><div class="ers" role="meter" aria-label="Battery" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" aria-valuetext="Battery 100 percent"><i></i></div><div class="revs"><i></i></div></div></div>
      <div class="spotter" aria-hidden="true"><i></i><i></i></div><div class="next-turn" data-t="next"></div>
      <div class="lights" aria-label="Start lights">${'<i></i>'.repeat(5)}</div><div class="toasts" aria-live="polite" aria-atomic="false"></div><div class="tow">Slipstream</div><div class="meter" data-t="meter" aria-hidden="true"></div>`;
    this.root.querySelectorAll<HTMLElement>('[data-t]').forEach((e) => (this.t[e.dataset.t!] = new Txt(e)));
    const all = (s: string) => [...this.root.querySelectorAll<HTMLElement>(s)];
    this.rev = this.q('.revs i'); this.you = this.q('.you'); this.spar = this.q('.dot.spar'); this.lamps = all('.lights i'); this.tyres = all('.tyres i'); this.rivals = all('.dot.rival'); this.tow = this.q('.tow'); this.toastBox = this.q('.toasts'); this.ersBox = this.q('.ers'); this.spotter = this.q('.spotter'); this.deltaBox = this.q('.delta');
    this.sectors = all('.sectors > div').map((el) => ({ el, text: new Txt(el), look: '' }));
    this.rows = all('.tower > div').map((e) => ({ el: e, place: new Txt(e.querySelector('b')!), gap: new Txt(e.querySelector('em')!), at: -1 }));
    this.bars = [new Bar(this.q('.th'), 'Y'), new Bar(this.q('.bk'), 'Y'), new Bar(this.rev, 'X'), new Bar(this.q('.ers i'), 'X')];
    this.tyres.forEach((e, i) => { e.setAttribute('role', 'img'); e.setAttribute('aria-label', `${TYRES[i]} tyre: cool`); });
    this.q('.bl').style.aspectRatio = `${W.toFixed(2)} / ${H.toFixed(2)}`; // exact, so the dots stay on the road
    parent.append(this.root);
  }
  /** The player's paint and the field's colours, wherever a car is shown as a flat colour. */
  paint(colour: string) { this.rows[0].el.style.setProperty('--c', colour); }
  private dot(e: HTMLElement, x: number, y: number) { e.style.transform = `translate(${this.map.x(x).toFixed(2)}cqw, ${this.map.y(y).toFixed(2)}cqh) translate(-50%, -50%)`; }

  update(s: Session, throttle: number, brake: number, dt: number) {
    this.clock += dt; const p = s.player, rev = Math.max(0, Math.min(1, (s.revs - 4000) / 8000));
    this.bars[2].set(rev); this.bars[0].set(throttle); this.bars[1].set(brake); this.bars[3].set(p.ers);
    const hot = rev > 0.95 ? 'hot' : rev > 0.86 ? 'warm' : ''; if (hot !== this.revClass) this.rev.className = this.revClass = hot;
    const ers = p.boost > 0.25 ? 'deploy' : p.ers < 0.15 ? 'low' : ''; if (ers !== this.ersClass) { this.ersClass = ers; this.ersBox.className = ers ? `ers ${ers}` : 'ers'; }
    // Text changes are the expensive part, so they run on fixed timers rather than once per drawn frame.
    this.fast += dt; if (this.fast >= 1 / 30) { this.fast %= 1 / 30; this.t.clock.set(formatTime(s.lapTime)); this.t.kmh.set(String(Math.round(Math.abs(p.kmh)))); this.t.gear.set(s.phase === 'grid' ? 'N' : p.gear < 0 ? 'R' : String(p.gear)); }
    if (this.lampsOn !== s.lights || this.root.classList.contains('grid') !== (s.phase === 'grid')) { this.lampsOn = s.lights; this.lamps.forEach((l, i) => l.classList.toggle('on', i < s.lights)); this.root.classList.toggle('grid', s.phase === 'grid'); }
    this.slow += dt; if (this.slow < 0.09) return; this.slow = 0;

    this.root.classList.toggle('no-race', !s.raceOn); const last = s.laps.at(-1), driving = s.phase === 'drive';
    this.t.pos.set(String(s.position)); this.t.lapLabel.set(s.qualifying ? 'Qualifying' : 'Lap'); this.t.lap.set(s.raceOn ? `${Math.min(s.raceLaps, s.lap + 1)} of ${s.raceLaps}` : s.qualifying ? (s.runningUp ? 'Run-up' : 'Flying lap') : String(s.lap + 1));
    const best = s.raceOn || s.qualifying ? s.best : s.allTime; this.t.best.set(best ? formatTime(best.time) : NONE); this.t.last.set(last ? formatTime(last.time) : NONE);
    // this lap's sectors as they are set, or the last lap's until the first new one: purple beats everyone's best here, green your own
    const set = s.sectors.length ? s.sectors : last?.sectors ?? [], live = s.sectors.length || !last ? s.sectors.length : -1; this.sectors.forEach((q, i) => { const v = set[i], own = s.ownSectors[i], look = v === undefined ? (i === live && driving ? 'live' : '') : v <= s.allSectors[i] + 1e-6 ? 'best' : v <= own + 1e-6 ? 'good' : 'slow'; q.text.set(v === undefined ? '–' : v.toFixed(1)); if (look !== q.look) q.el.className = q.look = look; });
    const d = s.delta; this.t.delta.set(d === null ? '' : `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`); this.deltaBox.classList.toggle('good', d !== null && d <= 0); this.deltaBox.classList.toggle('none', d === null);
    const showSpar = s.sparOn && !s.raceOn && driving; this.t.gap.set(s.awaitingClassification ? 'Checking penalties' : showSpar ? `Practice car ${Math.abs(s.gap).toFixed(0)} m ${s.gap >= 0 ? 'ahead' : 'behind'}` : '');
    const { frontDamage, rearDamage } = p, notes = p.faults.map(sentence); if (!notes.length && p.damage > 0.03) notes.push(`${frontDamage >= rearDamage ? 'Front' : 'Rear'} damage ${Math.round(Math.max(frontDamage, rearDamage) * 100)}%`);
    this.t.damage.set(notes.length ? `${notes.join(', ')}. R to repair, 3 seconds.` : '');
    const charge = Math.round(p.ers * 100), say = `Battery ${charge} percent${ers === 'deploy' ? ', in use' : ers === 'low' ? ', low' : ''}`; if (say !== this.ersSay) { this.ersSay = say; this.ersBox.setAttribute('aria-valuenow', String(charge)); this.ersBox.setAttribute('aria-valuetext', say); }
    this.tower += 0.09; if (s.raceOn && (this.tower > 0.3 || !driving)) {
      this.tower = 0; s.order().forEach((o, i) => { const r = this.rows[o.team]; if (r.at !== i) { r.at = i; r.el.style.transform = `translateY(calc(var(--u) * ${(3.1 * i).toFixed(1)}))`; r.place.set(String(i + 1)); } r.gap.set(!driving ? '' : i === 0 ? 'Leader' : o.finished ? 'Finished' : `+${Math.min(99.9, Math.max(0, o.gap)).toFixed(1)}`); });
    }
    this.dot(this.you, p.pose.x, p.pose.y); this.spar.style.display = showSpar ? '' : 'none'; if (showSpar) this.dot(this.spar, s.spar.pose.x, s.spar.pose.y);
    for (let i = 0; i < this.rivals.length; i++) { const r = s.rivals[i], e = this.rivals[i]; if (!s.raceOn || !r || s.racers[i].finished) { e.style.display = 'none'; continue; } e.style.display = ''; e.style.background = s.rivalColours[i] ?? '#0B7E64'; this.dot(e, r.pose.x, r.pose.y); }
    let left = false, right = false;
    if (s.raceOn && driving && !s.awaitingClassification) {
      const cos = Math.cos(p.pose.heading), sin = Math.sin(p.pose.heading);
      for (const r of s.racers) {
        if (r.finished) continue; const dx = r.car.pose.x - p.pose.x, dy = r.car.pose.y - p.pose.y, ahead = dx * cos + dy * sin, lat = dy * cos - dx * sin;
        if (ahead < -7 || ahead > 4 || Math.abs(lat) > 5.7 || Math.abs(lat) < 0.8 || Math.abs(r.car.pose.h - p.pose.h) > 1.3) continue;
        if (lat > 0) left = true; else right = true;
      }
    }
    this.spotter.classList.toggle('left', left); this.spotter.classList.toggle('right', right);
    const c = s.circuit, next = c.names.find((n) => n.s > p.centre.s) ?? c.names[0], metres = next ? c.wrap(next.s - p.centre.s) : Infinity;
    this.t.next.set(driving && !s.awaitingClassification && next && metres < 230 ? `${next.name}  ${Math.ceil(metres / 5) * 5} m` : '');
    this.tow.classList.toggle('on', p.wake > 0.18);
    this.tyres.forEach((e, i) => { const h = p.temp[i], k = p.rho[i] > 1.35 ? 'slip' : h > 0.95 ? 'hot' : h > 0.72 ? 'warm' : ''; if (e.className !== k) { e.className = k; e.setAttribute('aria-label', `${TYRES[i]} tyre: ${k === 'slip' ? 'sliding' : k || 'cool'}`); } });
    this.expire();
  }
  private expire() { while (this.toasts.length && this.clock - this.toasts[0].born > this.toasts[0].life) this.toasts.shift()!.el.remove(); }
  meter(text: string) { this.t.meter.set(text); }
  toast(n: News | { kind: 'info'; text: string; good?: boolean }) {
    const e = el(`toast say-${n.kind}${n.good ? ' good' : ''}`); e.textContent = n.kind === 'lap' ? `${n.good ? 'Best lap' : 'Lap'} ${n.text}` : n.text;
    this.toastBox.append(e); this.toasts.push({ el: e, born: this.clock, life: n.kind === 'lap' ? 3.6 : n.kind === 'go' ? 1.4 : 1.8 });
    while (this.toasts.length > 3) this.toasts.shift()!.el.remove();
  }
  clearToasts() { for (const t of this.toasts) t.el.remove(); this.toasts.length = 0; }
  destroy() { this.clearToasts(); this.root.remove(); }
  setPaused(paused: boolean) { this.root.classList.toggle('paused', paused); }
}
