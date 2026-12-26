/** Title and pause screen: one panel, drawn like a comic caption. */
export type MenuState = { quality: string; aids: boolean; spar: boolean; view: string; backend: string };
const esc = (s: string) => s.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
export class Menu {
  readonly root = document.createElement('div'); private readonly act: (a: string) => void; private mode: 'load' | 'title' | 'pause' | 'off' = 'load';
  constructor(parent: HTMLElement, act: (a: string) => void) {
    this.act = act; this.root.className = 'menu load'; parent.append(this.root); this.progress('Opening the shop', 0);
    this.root.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]'); if (b) { this.act(b.dataset.a!); (document.activeElement as HTMLElement)?.blur?.(); } });
  }
  get open() { return this.mode !== 'off'; }
  get paused() { return this.mode === 'pause'; }
  progress(label: string, share: number) { this.root.innerHTML = `<div class="panel small"><h1>SALTLINE</h1><p class="load"><span style="transform:scaleX(${share})"></span></p><p>${esc(label)}</p></div>`; }
  fail(message: string) { this.root.innerHTML = `<div class="panel small"><h1>SALTLINE</h1><p><b>The game could not start.</b></p><p>${esc(message)}</p></div>`; }
  show(mode: 'title' | 'pause', s: MenuState) {
    this.mode = mode; this.root.className = `menu ${mode}`; const key = (k: string, t: string) => `<li>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}<span>${t}</span></li>`;
    this.root.innerHTML = `<div class="panel"><h1>${mode === 'title' ? 'SALTLINE' : 'PAUSED'}</h1><p class="sub">Port Maren street circuit, free practice</p>
      <div class="row"><button class="go" data-a="start">${mode === 'title' ? 'Drive' : 'Carry on'}</button>${mode === 'pause' ? '<button data-a="restart">Back to the grid</button>' : ''}</div>
      <div class="cols"><ul>${key('← →', 'Steer')}${key('↑', 'Throttle')}${key('↓', 'Brake')}${key('C', 'Camera')}${key('R', 'Back on the road')}</ul><ul>${key('B', 'Look behind')}${key('Q E', 'Gears, with help off')}${key('H', 'Driving help')}${key('T', 'Sparring car')}${key('Esc', 'Pause')}</ul></div>
      <p class="pad">Gamepad: triggers for pedals, left stick to steer, Y camera, B back on the road.</p>
      <div class="row opts"><button data-a="quality">Quality: ${s.quality}</button><button data-a="aids">Driving help: ${s.aids ? 'on' : 'off'}</button><button data-a="spar">Sparring car: ${s.spar ? 'on' : 'off'}</button><button data-a="camera">Camera: ${s.view}</button></div></div>`;
  }
  hide() { this.mode = 'off'; this.root.className = 'menu off'; this.root.innerHTML = ''; }
}
