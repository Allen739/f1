import { formatTime, type News, type Session } from '../race/session.ts';
import type { Circuit } from '../track/circuit.ts';

const el = (cls: string, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
/** Text that only touches the page when it changes. */
class Bar { private last = -1; private readonly e: HTMLElement; private readonly axis: string; constructor(e: HTMLElement, axis: 'X' | 'Y') { this.e = e; this.axis = axis; } set(v: number) { const q = Math.round(v * 100) / 100; if (q !== this.last) { this.last = q; this.e.style.transform = `scale${this.axis}(${q})`; } } }
class Txt { private last = ''; private readonly e: HTMLElement; constructor(e: HTMLElement) { this.e = e; } set(v: string) { if (v !== this.last) { this.last = v; this.e.textContent = v; } } }

export class Hud {
  readonly root = el('hud'); private t: Record<string, Txt> = {}; private q = (s: string) => this.root.querySelector(s) as HTMLElement; private map: { x: (v: number) => number; y: (v: number) => number };
  private rev: HTMLElement; private you: HTMLElement; private spar: HTMLElement; private lamps: HTMLElement[]; private tyres: HTMLElement[]; private tow: HTMLElement; private toastBox: HTMLElement; private bars: Bar[]; private beat = 0; private revClass = ''; private slow = 0; private lampsOn = -1;

  constructor(circuit: Circuit, parent: HTMLElement) {
    const xs = [...circuit.x], ys = [...circuit.y], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), S = 300 / (x1 - x0), X = (v: number) => (v - x0) * S + 10, Y = (v: number) => (y1 - v) * S + 10, H = (y1 - y0) * S + 20; this.map = { x: X, y: Y };
    let d = ''; for (let i = 0; i < circuit.n; i += 4) d += `${d ? 'L' : 'M'}${X(xs[i]).toFixed(1)} ${Y(ys[i]).toFixed(1)}`; const sx = X(circuit.x[0]), sy = Y(circuit.y[0]);
    this.root.innerHTML = `
      <div class="tl"><div class="box lap"><b data-t="lap">1</b><span>LAP</span></div><div class="stack"><div class="box spd"><i>BEST</i><em data-t="best">–:––.–––</em></div><div class="box last"><i>LAST</i><em data-t="last">–:––.–––</em></div></div></div>
      <div class="tr"><div class="box clock" data-t="clock">0:00.000</div><div class="box delta" data-t="delta"></div><div class="box gap" data-t="gap"></div></div>
      <div class="bl box"><svg viewBox="0 0 320 ${H.toFixed(0)}"><path d="${d}Z" class="edge"/><path d="${d}Z" class="road"/><path d="M${sx} ${sy - 8}V${sy + 8}" class="line"/></svg><div class="dot spar"></div><div class="dot you"></div></div>
      <div class="br"><div class="tyres">${'<i></i>'.repeat(4)}</div><div class="pedals"><i class="th"></i><i class="bk"></i></div><div class="box dash"><div class="gear" data-t="gear">N</div><div class="speed"><b data-t="kmh">0</b><span>km/h</span></div><div class="revs"><i></i></div></div></div>
      <div class="lights">${'<i></i>'.repeat(5)}</div><div class="toasts" aria-live="polite"></div><div class="tow">SLIPSTREAM</div><div class="meter" data-t="meter"></div>`;
    this.root.querySelectorAll<HTMLElement>('[data-t]').forEach((e) => (this.t[e.dataset.t!] = new Txt(e))); this.rev = this.q('.revs i'); this.you = this.q('.you'); this.spar = this.q('.dot.spar'); this.lamps = [...this.root.querySelectorAll<HTMLElement>('.lights i')]; this.tyres = [...this.root.querySelectorAll<HTMLElement>('.tyres i')]; this.tow = this.q('.tow'); this.toastBox = this.q('.toasts'); this.bars = [new Bar(this.q('.th'), 'Y'), new Bar(this.q('.bk'), 'Y'), new Bar(this.rev, 'X')];
    parent.append(this.root); this.mapH = H;
  }
  private mapH: number;
  private dot(e: HTMLElement, x: number, y: number) { e.style.transform = `translate(${((this.map.x(x) / 320) * 100).toFixed(1)}cqw, ${((this.map.y(y) / this.mapH) * 100).toFixed(1)}cqh)`; }

  update(s: Session, throttle: number, brake: number, dt: number) {
    const p = s.player, rev = Math.max(0, Math.min(1, (s.revs - 4000) / 8000)); this.bars[2].set(rev); this.bars[0].set(throttle); this.bars[1].set(brake); const hot = rev > 0.95 ? 'hot' : rev > 0.86 ? 'warm' : ''; if (hot !== this.revClass) { this.rev.className = this.revClass = hot; }
    // numbers take turns, one a frame: nobody can read them faster, and drawing text is the dear part
    this.beat = (this.beat + 1) % 3; if (this.beat === 0) this.t.clock.set(formatTime(s.lapTime)); else if (this.beat === 1) this.t.kmh.set(String(Math.round(p.kmh))); else this.t.gear.set(s.phase === 'grid' ? 'N' : String(p.gear));
    if (this.lampsOn !== s.lights) { this.lampsOn = s.lights; this.lamps.forEach((l, i) => l.classList.toggle('on', i < s.lights)); this.root.classList.toggle('grid', s.phase === 'grid'); }
    this.slow += dt; if (this.slow < 0.09) return; this.slow = 0; // the rest changes slowly enough to update ten times a second
    this.root.classList.toggle('grid', s.phase === 'grid'); this.t.lap.set(String(s.lap + 1)); this.t.best.set(s.best ? formatTime(s.best.time) : '–:––.–––'); const last = s.laps.at(-1); this.t.last.set(last ? formatTime(last.time) : '–:––.–––');
    const d = s.delta, de = this.q('.delta'); this.t.delta.set(d === null ? '' : `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`); de.classList.toggle('good', d !== null && d <= 0); de.classList.toggle('none', d === null); this.t.gap.set(s.sparOn && s.phase === 'drive' ? `C&V ${s.gap >= 0 ? 'AHEAD' : 'BEHIND'} ${Math.abs(s.gap).toFixed(0)} M` : ''); this.q('.gap').classList.toggle('none', !s.sparOn || s.phase !== 'drive');
    this.dot(this.you, p.pose.x, p.pose.y); this.spar.style.display = s.sparOn ? '' : 'none'; if (s.sparOn) this.dot(this.spar, s.spar.pose.x, s.spar.pose.y); this.tow.classList.toggle('on', p.wake > 0.18); this.tyres.forEach((e, i) => { const h = p.temp[i], c = p.rho[i] > 1.35 ? 'slip' : h > 0.95 ? 'hot' : h > 0.72 ? 'warm' : ''; if (e.className !== c) e.className = c; });
  }
  meter(text: string) { this.t.meter.set(text); }
  toast(n: News | { kind: 'info'; text: string; good?: boolean }) { const e = el(`toast say-${n.kind}${n.good ? ' good' : ''}`, `<span></span>`); e.firstElementChild!.textContent = n.kind === 'lap' ? `${n.good ? 'Best lap' : 'Lap'} ${n.text}` : n.text; this.toastBox.append(e); while (this.toastBox.children.length > 3) this.toastBox.firstElementChild!.remove(); setTimeout(() => e.remove(), n.kind === 'lap' ? 3600 : 1700); }
}
