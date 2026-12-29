import { formatTime, type News, type Session } from '../race/session.ts';
import type { Circuit } from '../track/circuit.ts';

const el = (cls: string, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
/** Text that only touches the page when it changes. */
class Bar { private last = -1; private readonly e: HTMLElement; private readonly axis: string; constructor(e: HTMLElement, axis: 'X' | 'Y') { this.e = e; this.axis = axis; } set(v: number) { const q = Math.round(v * 100) / 100; if (q !== this.last) { this.last = q; this.e.style.transform = `scale${this.axis}(${q})`; } } }
class Txt { private last = ''; private readonly e: HTMLElement; constructor(e: HTMLElement) { this.e = e; } set(v: string) { if (v !== this.last) { this.last = v; this.e.textContent = v; } } }
const NAMES = ['cool', 'warm', 'hot', 'sliding'];
const TYRE_NAMES = ['Front left', 'Front right', 'Rear left', 'Rear right'];
type Live = { el: HTMLElement; born: number; life: number };

export class Hud {
  readonly root = el('hud'); private t: Record<string, Txt> = {}; private q = (s: string) => this.root.querySelector(s) as HTMLElement; private map: { x: (v: number) => number; y: (v: number) => number };
  private rev: HTMLElement; private you: HTMLElement; private spar: HTMLElement; private rivals: HTMLElement[] = []; private lamps: HTMLElement[]; private tyres: HTMLElement[]; private tow: HTMLElement; private toastBox: HTMLElement; private bars: Bar[]; private mapH: number; private revClass = ''; private lampsOn = -1;
  private ersBox: HTMLElement; private ersClass = ''; private ersSay = '';
  private fast = 0; private slow = 0; private clock = 0; private toasts: Live[] = []; private mapBox: HTMLElement;

  constructor(circuit: Circuit, parent: HTMLElement) {
    const xs = [...circuit.x], ys = [...circuit.y], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), S = 300 / (x1 - x0), X = (v: number) => (v - x0) * S + 10, Y = (v: number) => (y1 - v) * S + 10, H = (y1 - y0) * S + 20; this.map = { x: X, y: Y }; this.mapH = H;
    let d = ''; for (let i = 0; i < circuit.n; i += 4) d += `${d ? 'L' : 'M'}${X(xs[i]).toFixed(1)} ${Y(ys[i]).toFixed(1)}`; const sx = X(circuit.x[0]), sy = Y(circuit.y[0]);
    const rivals = Array.from({ length: 7 }, (_, i) => `<div class="dot rival r${i}" aria-hidden="true"></div>`).join('');
    this.root.innerHTML = `
      <div class="tl"><div class="box lap"><b data-t="lap">1</b><span data-t="lapLabel">LAP</span></div><div class="stack"><div class="box spd"><i>BEST</i><em data-t="best">–:––.–––</em></div><div class="box last"><i>LAST</i><em data-t="last">–:––.–––</em></div></div></div>
      <div class="tc box pos none"><b data-t="pos">1</b><span>/8</span><i>POS</i></div>
      <div class="tr"><div class="box clock" data-t="clock" role="timer" aria-label="Lap time">0:00.000</div><div class="box delta" data-t="delta"></div><div class="box gap" data-t="gap"></div><div class="damage" data-t="damage" role="status"></div></div>
      <div class="bl box"><svg viewBox="0 0 320 ${H.toFixed(2)}" aria-hidden="true"><path d="${d}Z" class="edge"/><path d="${d}Z" class="road"/><path d="M${sx} ${sy - 8}V${sy + 8}" class="line"/></svg>${rivals}<div class="dot spar"></div><div class="dot you"></div></div>
      <div class="br"><div class="tyres" role="group" aria-label="Tyre temperatures">${'<i></i>'.repeat(4)}</div><div class="pedals"><i class="th" title="Throttle"></i><i class="bk" title="Brake"></i></div><div class="box dash"><div class="gear" data-t="gear">N</div><div class="speed"><b data-t="kmh">0</b><span>km/h</span></div><div class="ers" role="meter" aria-label="ERS battery" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" aria-valuetext="ERS 100 percent"><i></i><em>ERS</em></div><div class="revs"><i></i></div></div></div>
      <div class="spotter" aria-hidden="true"><i></i><i></i></div>
      <div class="next-turn" data-t="next"></div>
      <div class="lights" aria-label="Start lights">${'<i></i>'.repeat(5)}</div><div class="toasts" aria-live="polite" aria-atomic="false"></div><div class="tow">SLIPSTREAM</div><div class="meter" data-t="meter" aria-hidden="true"></div>`;
    this.root.querySelectorAll<HTMLElement>('[data-t]').forEach((e) => (this.t[e.dataset.t!] = new Txt(e))); this.rev = this.q('.revs i'); this.you = this.q('.you'); this.spar = this.q('.dot.spar'); this.lamps = [...this.root.querySelectorAll<HTMLElement>('.lights i')]; this.tyres = [...this.root.querySelectorAll<HTMLElement>('.tyres i')]; this.tow = this.q('.tow'); this.toastBox = this.q('.toasts'); this.mapBox = this.q('.bl'); this.ersBox = this.q('.ers');
    this.bars = [new Bar(this.q('.th'), 'Y'), new Bar(this.q('.bk'), 'Y'), new Bar(this.rev, 'X'), new Bar(this.q('.ers i'), 'X')];
    this.rivals = [...this.root.querySelectorAll<HTMLElement>('.dot.rival')];
    for (let i = 0; i < 4; i++) { this.tyres[i].setAttribute('role', 'img'); this.tyres[i].setAttribute('aria-label', `${TYRE_NAMES[i]} tyre: cool`); }
    // The map is drawn in a fixed 320-unit-wide box; keep its aspect ratio exactly so markers stay on the road.
    this.mapBox.style.aspectRatio = `320 / ${H.toFixed(2)}`;
    parent.append(this.root);
  }
  private dot(e: HTMLElement, x: number, y: number) {
    const px = ((this.map.x(x) / 320) * 100).toFixed(2), py = ((this.map.y(y) / this.mapH) * 100).toFixed(2);
    e.style.transform = `translate(${px}cqw, ${py}cqh) translate(-50%, -50%)`;
  }

  update(s: Session, throttle: number, brake: number, dt: number) {
    const { frontDamage, rearDamage } = s.player, faults = s.player.faults;
    let alert = faults.join(' · ');
    if (s.player.damage > 0.03) alert = (alert ? `${alert} · ` : '') + `DMG F${Math.round(frontDamage*100)}% R${Math.round(rearDamage*100)}%`;
    if (alert) alert += s.player.engineFailed ? ' · R = RECOVER +3s' : ' · R = REPAIR +3s';
    this.t.damage.set(alert);
    this.clock += dt;
    const p = s.player, rev = Math.max(0, Math.min(1, (s.revs - 4000) / 8000)); this.bars[2].set(rev); this.bars[0].set(throttle); this.bars[1].set(brake); this.bars[3].set(p.ers); const hot = rev > 0.95 ? 'hot' : rev > 0.86 ? 'warm' : ''; if (hot !== this.revClass) { this.rev.className = this.revClass = hot; }
    const ersState = p.boost > 0.25 ? 'deploy' : p.ers < 0.15 ? 'low' : ''; if (ersState !== this.ersClass) { this.ersClass = ersState; this.ersBox.className = ersState ? `ers ${ersState}` : 'ers'; }
    // Text changes are the expensive part, so they run on fixed timers rather than once per drawn frame.
    this.fast += dt; if (this.fast >= 1 / 30) {
      this.fast %= 1 / 30;
      this.t.clock.set(formatTime(s.lapTime)); this.t.kmh.set(String(Math.round(Math.abs(p.kmh)))); this.t.gear.set(s.phase === 'grid' ? 'N' : p.gear < 0 ? 'R' : String(p.gear));
    }
    if (this.lampsOn !== s.lights || this.root.classList.contains('grid') !== (s.phase === 'grid')) {
      this.lampsOn = s.lights; this.lamps.forEach((l, i) => l.classList.toggle('on', i < s.lights)); this.root.classList.toggle('grid', s.phase === 'grid');
    }
    this.slow += dt; if (this.slow < 0.09) return; this.slow = 0;
    this.t.lap.set(String(s.raceOn ? Math.min(s.raceLaps, s.lap + 1) : s.lap + 1)); this.t.lapLabel.set(s.raceOn ? `of ${s.raceLaps}` : 'LAP');
    const ersNow = Math.round(p.ers * 100), ersText = ersNow === 100 && p.boost <= 0.25 ? 'ERS 100 percent' : `ERS ${ersNow} percent${p.boost > 0.25 ? ', deploying' : p.ers < 0.15 ? ', low' : ''}`;
    if (ersText !== this.ersSay) { this.ersSay = ersText; this.ersBox.setAttribute('aria-valuenow', String(ersNow)); this.ersBox.setAttribute('aria-valuetext', ersText); }
    this.t.best.set(s.best ? formatTime(s.best.time) : '–:––.–––'); const last = s.laps.at(-1); this.t.last.set(last ? formatTime(last.time) : '–:––.–––');
    const d = s.delta, de = this.q('.delta'); this.t.delta.set(d === null ? '' : `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`); de.classList.toggle('good', d !== null && d <= 0); de.classList.toggle('none', d === null);
    const showSpar = s.sparOn && !s.raceOn && s.phase === 'drive', showRaceGap = s.raceOn && s.phase === 'drive';
    const gapText = s.awaitingClassification ? 'CHECKING PENALTIES' : showRaceGap ? (s.interval === null ? 'LEADING' : `AHEAD · ${s.interval.toFixed(0)} m`) : showSpar ? `CAR ${s.gap >= 0 ? 'AHEAD' : 'BEHIND'} · ${Math.abs(s.gap).toFixed(0)} m` : '';
    this.t.gap.set(gapText); this.q('.gap').classList.toggle('none', !showSpar && !showRaceGap);
    if (s.raceOn) {
      const pos = this.q('.pos'); pos.classList.remove('none'); this.t.pos.set(String(s.position)); this.q('.pos span').textContent = `/ ${s.field.length}`;
    } else this.q('.pos').classList.add('none');
    this.dot(this.you, p.pose.x, p.pose.y); this.spar.style.display = showSpar ? '' : 'none'; if (showSpar) this.dot(this.spar, s.spar.pose.x, s.spar.pose.y);
    for (let i = 0; i < this.rivals.length; i++) {
      const r = s.rivals[i], e = this.rivals[i]; if (!s.raceOn || !r || s.racers[i].finished) { e.style.display = 'none'; continue; }
      e.style.display = ''; e.style.background = s.rivalColours[i] ?? '#0B7E64'; this.dot(e, r.pose.x, r.pose.y);
    }
    const spotter = this.q('.spotter');
    let left = false, right = false;
    if (s.raceOn && s.phase === 'drive' && !s.awaitingClassification) {
      const cos = Math.cos(p.pose.heading), sin = Math.sin(p.pose.heading);
      for (const r of s.racers) {
        if (r.finished) continue;
        const dx = r.car.pose.x-p.pose.x, dy = r.car.pose.y-p.pose.y;
        const ahead = dx*cos+dy*sin, lat = dy*cos-dx*sin;
        if (ahead < -7 || ahead > 4 || Math.abs(lat)>5.7 || Math.abs(lat)<0.8 || Math.abs(r.car.pose.h-p.pose.h)>1.3) continue;
        if (lat>0) left=true; else right=true;
      }
    }
    spotter.classList.toggle('left',left); spotter.classList.toggle('right',right);
    const circuit = s.circuit, next = circuit.names.find(turn => turn.s>p.centre.s) ?? circuit.names[0];
    const metres = next ? circuit.wrap(next.s-p.centre.s) : Infinity;
    this.t.next.set(s.phase==='drive' && !s.awaitingClassification && next && metres < 230
      ? `${next.name}   /   ${Math.ceil(metres/5)*5} m` : '');
    this.tow.classList.toggle('on', p.wake > 0.18);
    this.tyres.forEach((e, i) => { const h = p.temp[i], c = p.rho[i] > 1.35 ? 'slip' : h > 0.95 ? 'hot' : h > 0.72 ? 'warm' : ''; if (e.className !== c) { e.className = c; e.setAttribute('aria-label', `${TYRE_NAMES[i]} tyre: ${NAMES[c === 'slip' ? 3 : c === 'hot' ? 2 : c === 'warm' ? 1 : 0]}`); } });
    this.expire();
  }
  private expire() {
    if (!this.toasts.length) return;
    while (this.toasts.length && (this.toasts[0].life <= 0 || this.clock - this.toasts[0].born > this.toasts[0].life)) { const old = this.toasts.shift()!; old.el.remove(); }
  }
  meter(text: string) { this.t.meter.set(text); }
  toast(n: News | { kind: 'info'; text: string; good?: boolean }) {
    const life = n.kind === 'lap' ? 3.6 : n.kind === 'go' ? 1.4 : 1.8;
    const e = el(`toast say-${n.kind}${n.good ? ' good' : ''}`, `<span></span>`); e.firstElementChild!.textContent = n.kind === 'lap' ? `${n.good ? 'Best lap' : 'Lap'} ${n.text}` : n.text;
    this.toastBox.append(e); this.toasts.push({ el: e, born: this.clock, life });
    while (this.toasts.length > 3) this.toasts.shift()!.el.remove();
    this.expire();
  }
  clearToasts() { for (const t of this.toasts) t.el.remove(); this.toasts.length = 0; }
  destroy() { this.clearToasts(); this.root.remove(); }
  setPaused(paused: boolean) { this.root.classList.toggle('paused', paused); }
}
