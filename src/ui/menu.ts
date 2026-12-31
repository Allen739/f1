import {
  aside,
  keyHints,
  lamps,
  loadingPage,
  page,
  pictureOf,
  statusBar,
  type MenuModel,
  type Page,
  type ScreenName,
} from './screens.ts';
import { esc } from './art.ts';
import { icon, mark } from './icons.ts';

export type { MenuModel } from './screens.ts';
export type Screen = ScreenName | 'load' | 'fail' | 'off';
export type NavKey = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'prev' | 'next';
type Handlers = {
  /** A control was used. dir is -1 or 1 for left and right, 0 for a plain press. */ use: (
    k: string,
    dir: number,
  ) => void;
  /** A control became the selected one. */ focus: (k: string) => void;
  back: () => void;
  /** A level bar was clicked at this share of its length. */ set: (k: string, share: number) => void;
  tick: () => void;
};

/** Bring an element's contents in line with new markup, touching only what differs: switches slide, bars grow and running drawings carry on. */
function patch(into: Element, html: string) {
  const t = document.createElement('template');
  t.innerHTML = html;
  align(into, t.content);
}
const alike = (a: Node, b: Node) =>
  a.nodeName === b.nodeName &&
  (!(a instanceof Element) ||
    (a.getAttribute('data-key') === (b as Element).getAttribute('data-key') &&
      a.getAttribute('data-k') === (b as Element).getAttribute('data-k')));
function align(a: Node, b: Node) {
  const have = [...a.childNodes],
    want = [...b.childNodes];
  want.forEach((w, i) => {
    const h = have[i];
    if (!h) {
      a.appendChild(w);
      return;
    }
    if (!alike(h, w)) {
      h.replaceWith(w);
      return;
    }
    if (!(h instanceof Element)) {
      if (h.nodeValue !== w.nodeValue) h.nodeValue = w.nodeValue;
      return;
    }
    if (h.classList.contains('cursor')) return;
    const next = w as Element;
    for (const { name } of [...h.attributes]) if (!next.hasAttribute(name)) h.removeAttribute(name);
    for (const { name, value } of next.attributes)
      if (h.getAttribute(name) !== value) h.setAttribute(name, value);
    align(h, next);
  });
  have.slice(want.length).forEach((h) => (h as ChildNode).remove());
}

/**
 * The menus. A ruled black frame holds the choices on the left, measured facts on the right, and a sentence about the
 * selected line along the bottom. The selected line turns white and slides from one to the next. Keyboard, gamepad,
 * mouse and touch all move the same selection, so nothing depends on hovering.
 */
export class Menu {
  readonly root = document.createElement('div');
  private screen: Screen = 'load';
  private readonly on: Handlers;
  private model: (() => MenuModel) | null = null;
  private photo = '';
  private seen = new Set<string>();
  private memory = new Map<string, string>();
  constructor(parent: HTMLElement, on: Handlers) {
    this.on = on;
    this.root.className = 'menu load';
    parent.append(this.root);
    this.root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement,
        b = t.closest<HTMLElement>('[data-k]');
      if (!b) return;
      if (b.dataset.k === 'slotpick') {
        this.on.use('slotpick', Number(b.dataset.v));
        return;
      }
      if (b.getAttribute('aria-disabled') === 'true') {
        b.classList.remove('no');
        void b.offsetWidth;
        b.classList.add('no');
        this.on.use('no', 0);
        return;
      }
      if (t.closest('u')) return; // bars are dragged, below
      const arrow = t.closest<HTMLElement>('[data-d]');
      this.on.use(b.dataset.k!, arrow ? Number(arrow.dataset.d) : b.hasAttribute('data-lr') ? 1 : 0);
    });
    let bar: HTMLElement | null = null;
    const drag = (e: PointerEvent) => {
      const r = bar!.getBoundingClientRect(),
        k = bar!.closest<HTMLElement>('[data-k]')?.dataset.k;
      if (k) this.on.set(k, (e.clientX - r.left) / r.width);
    };
    this.root.addEventListener('pointerdown', (e) => {
      const u = (e.target as HTMLElement).closest<HTMLElement>('u');
      if (!u || e.button) return;
      bar = u;
      u.setPointerCapture(e.pointerId);
      drag(e);
    });
    for (const end of ['pointerup', 'pointercancel'])
      this.root.addEventListener(end, () => {
        bar = null;
      });
    this.root.addEventListener('pointermove', (e) => {
      if (bar) drag(e);
    });
    // the mouse selects by moving over a line, exactly as the arrow keys do
    this.root.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || bar) return;
      const b = (e.target as HTMLElement).closest<HTMLElement>('.list [data-k]');
      if (b && b !== document.activeElement) b.focus({ preventScroll: true });
    });
    this.root.addEventListener('focusin', (e) => this.selected(e.target as HTMLElement));
    addEventListener('resize', () => this.place(false));
  }
  get open() {
    return this.screen !== 'off';
  }
  get showing() {
    return this.screen;
  }
  /** True while a picture covers the 3D world, so there is no point drawing it. */
  get covers() {
    return (
      this.screen === 'load' ||
      this.screen === 'fail' ||
      (this.screen !== 'off' && this.photo !== '' && this.seen.has(this.photo))
    );
  }

  progress(venue: string, label: string, share: number) {
    const map = this.root.querySelector('.loading .line'),
      note = this.root.querySelector('.loading p');
    if (this.screen === 'load' && map && note && this.root.dataset.venue === venue) {
      map.setAttribute('stroke-dasharray', `${Math.max(0.0001, share)} 1`);
      note.textContent = label;
      this.root.querySelector('.share')!.textContent = `${Math.round(share * 100)}%`;
      this.root.querySelector('.lamps')!.innerHTML = lamps(share);
      return;
    }
    this.screen = 'load';
    this.root.className = 'menu load';
    this.root.dataset.venue = venue;
    for (const a of ['role', 'aria-modal', 'aria-label']) this.root.removeAttribute(a);
    this.root.innerHTML = loadingPage(venue, label, share, true);
  }
  fail(message: string) {
    this.screen = 'fail';
    this.root.className = 'menu load';
    this.root.innerHTML = `<div class="loading wrong"><div class="who">${mark()}<h1>Aftergrid could not start</h1><p>Try once more. If it stops here again, turn on graphics acceleration in your browser settings and close other heavy pages.</p><button class="again" type="button">${icon('restart')}<b>Load it again</b></button><p class="why">What the browser said: ${esc(message)}</p></div></div>`;
    const again = this.root.querySelector<HTMLButtonElement>('.again')!;
    again.onclick = () => location.reload();
    again.focus({ preventScroll: true });
  }
  hide() {
    this.screen = 'off';
    this.photo = '';
    this.root.className = 'menu off';
    for (const a of ['role', 'aria-modal', 'aria-label']) this.root.removeAttribute(a);
    this.root.innerHTML = '';
  }

  /** Show a screen, or repaint the current one keeping the selection where it was. */
  show(name: ScreenName, model: () => MenuModel, focus?: string) {
    this.model = model;
    const m = model(),
      p = page(name, m),
      same = this.screen === name,
      had = this.focused;
    if (!same && had && this.screen !== 'load') this.memory.set(this.screen, had);
    this.screen = name;
    this.root.className = `menu ${name}${same ? '' : ' enter'}`;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', p.label);
    const back = name !== 'home';
    if (same && this.root.querySelector('.wall')) {
      patch(this.root.querySelector('.wall .inner')!, p.wall);
      patch(this.root.querySelector('.view')!, p.view ?? '');
      patch(this.root.querySelector('.hints')!, keyHints(m.device, back, name === 'options'));
    } else
      this.root.innerHTML = `<div class="photo"></div><div class="scrim"></div><div class="view">${p.view ?? ''}</div><div class="wall"><div class="inner">${p.wall}</div></div><header class="bar"></header><footer class="foot"><p class="about" aria-live="polite"></p><div class="hints" aria-hidden="true">${keyHints(m.device, back, name === 'options')}</div></footer><i class="cross a"></i><i class="cross b"></i>`;
    patch(this.root.querySelector('.bar')!, statusBar(m, back));
    this.picture(p);
    const want = focus ?? (same ? had : p.first),
      el = (want && this.find(want)) || (p.first && this.find(p.first)) || this.items()[0];
    el?.focus({ preventScroll: true });
    if (el && document.activeElement === el) this.selected(el);
    this.place(same);
  }
  /** Where the selection was the last time this screen was open. */
  remembered(name: ScreenName) {
    return this.memory.get(name);
  }
  private picture(p: Page) {
    const box = this.root.querySelector<HTMLElement>('.photo')!,
      url = p.photo ?? '',
      shown = box.dataset.url ?? '';
    this.photo = url;
    if (shown === url) {
      box.classList.toggle('on', !!url);
      return;
    }
    box.dataset.url = url;
    if (!url) {
      box.classList.remove('on');
      return;
    }
    const use = () => {
      this.seen.add(url);
      if (box.dataset.url !== url) return;
      box.style.backgroundImage = `url(${url})`;
      box.classList.add('on');
    };
    if (this.seen.has(url)) use();
    else {
      const img = new Image();
      img.onload = use;
      img.src = url;
    }
  }
  /** Only the right-hand side changes: used while moving through circuits and car parts. */
  refreshView() {
    if (!this.model || (this.screen !== 'circuit' && this.screen !== 'garage')) return;
    const m = this.model();
    patch(this.root.querySelector('.view')!, aside(this.screen, m));
    if (this.screen === 'circuit') this.picture({ wall: '', label: '', photo: pictureOf(m.pick) });
  }
  /** A broadcast wipe over the cut between two pictures. It starts by covering the screen, so the change underneath is never seen. */
  wipe() {
    const e = document.createElement('div');
    e.className = 'stinger';
    e.innerHTML = `<i></i><i></i><i></i><b>${mark()}Aftergrid</b>`;
    this.root.parentElement!.append(e);
    setTimeout(() => e.remove(), 900);
  }

  get focused() {
    const a = document.activeElement;
    return a instanceof HTMLElement && this.root.contains(a) ? (a.dataset.k ?? null) : null;
  }
  private find(k: string) {
    return this.root.querySelector<HTMLElement>(`.wall [data-k="${CSS.escape(k)}"]`);
  }
  private items() {
    return [...this.root.querySelectorAll<HTMLElement>('.list [data-k]')];
  }
  private selected(el: HTMLElement) {
    const k = el.dataset?.k;
    if (!k) return;
    const about = this.root.querySelector('.about');
    if (about && el.closest('.list')) about.textContent = el.dataset.about ?? '';
    this.root.querySelectorAll('.list .on-slot').forEach((x) => x !== el && x.classList.remove('on-slot'));
    if (el.closest('.list')) {
      el.classList.add('on-slot');
      el.scrollIntoView({ block: 'nearest' });
      this.place(true);
    }
    this.on.focus(k);
  }
  /** Slide the lit plate to the selected line. */
  private place(smooth: boolean) {
    const c = this.root.querySelector<HTMLElement>('.cursor'),
      el = this.root.querySelector<HTMLElement>('.list .on-slot');
    if (!c) return;
    if (!el) {
      c.style.opacity = '0';
      return;
    }
    c.style.transition = smooth && c.style.opacity === '1' ? '' : 'none';
    c.style.opacity = '1';
    c.style.height = `${el.offsetHeight}px`;
    c.style.transform = `translateY(${el.offsetTop}px)`;
    c.classList.toggle('go', el.classList.contains('go'));
    c.classList.toggle('sure', el.classList.contains('sure'));
  }

  /** One press of a menu key, from the keyboard or a gamepad. */
  nav(key: NavKey) {
    if (!this.open || this.screen === 'load' || this.screen === 'fail') return;
    const list = this.items(),
      here = document.activeElement as HTMLElement | null,
      at = here ? list.indexOf(here) : -1;
    if (key === 'back') {
      this.on.back();
      return;
    }
    if (key === 'up' || key === 'down') {
      if (!list.length) return;
      const step = key === 'down' ? 1 : -1;
      list[at < 0 ? 0 : (at + step + list.length) % list.length].focus({ preventScroll: true });
      this.on.tick();
      return;
    }
    if (key === 'prev' || key === 'next') {
      const tabs = [...this.root.querySelectorAll<HTMLElement>('[role=tab]')],
        i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
      if (i >= 0)
        this.on.use(tabs[(i + (key === 'next' ? 1 : -1) + tabs.length) % tabs.length].dataset.k!, 0);
      return;
    }
    if (at < 0) {
      list[0]?.focus({ preventScroll: true });
      return;
    }
    if (key === 'left' || key === 'right') {
      if (here!.hasAttribute('data-lr')) this.on.use(here!.dataset.k!, key === 'right' ? 1 : -1);
      return;
    }
    here!.click();
  }
}
