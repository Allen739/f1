// Keyboard, dialog semantics, sliders, saved panel state and the results table: node tests/browser/menu.mjs gl
import { open, URL_BASE } from './look.mjs';
const kind = process.argv[2] ?? 'gl'; let bad = 0;
const ok = (name, pass, got = '') => { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', name, pass ? '' : JSON.stringify(got)); };
const { browser, page, problems } = await open(kind, '1280x720');
await page.goto(URL_BASE + '?fixed'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0 && document.title === 'Aftergrid', null, { timeout: 60000 });
await page.waitForTimeout(250);
const ev = (f) => page.evaluate(f), key = (k) => page.keyboard.press(k), wait = (ms) => page.waitForTimeout(ms);
let a = await ev(() => { const m = document.querySelector('.menu'), h = document.querySelector('.hud'), c = document.querySelector('canvas'); return { role: m.getAttribute('role'), modal: m.getAttribute('aria-modal'), label: document.getElementById(m.getAttribute('aria-labelledby'))?.textContent, focus: document.activeElement?.dataset?.a, hud: h.getAttribute('aria-hidden'), canvas: c.getAttribute('aria-hidden'), desc: document.getElementById(c.getAttribute('aria-describedby'))?.textContent?.length > 40 }; });
ok('title is a labelled modal dialog with focus on the primary action', a.role === 'dialog' && a.modal === 'true' && a.label === 'AFTERGRID' && a.focus === 'start', a);
ok('race view and HUD are hidden from assistive tech while the dialog is open', a.hud === 'true' && a.canvas === 'true' && a.desc, a);
a = await ev(() => { const b = document.querySelector('[data-a="venue"]'); return { text: b?.textContent.replace(/\s+/g, ' ').trim(), label: b?.getAttribute('aria-label') }; });
ok('title offers a labelled circuit selector', !!a.text && a.text.includes('Port Maren') && /Circuit: Port Maren/.test(a.label ?? ''), a);
await page.focus('button[data-a="start"]'); await key('v');
await page.waitForFunction(() => window.saltline?.session.circuit.venue.id === 'estadio-sol' && document.querySelector('.menu.title h1')?.textContent === 'AFTERGRID', null, { timeout: 60000 });
a = await ev(() => ({ series: document.querySelector('.menu .series')?.textContent.replace(/\s+/g, ' ').trim(), btn: document.querySelector('[data-a="venue"]')?.textContent.replace(/\s+/g, ' ').trim(), route: document.querySelector('.course .route')?.getAttribute('aria-label'), stored: JSON.parse(localStorage.getItem('aftergrid')).venue }));
ok('V switches circuit from the title and updates labels, map and saved settings', /ESTADIO SOL/.test(a.series ?? '') && a.btn.includes('Estadio Sol') && a.route === 'Estadio Sol circuit and three timing sectors' && a.stored === 'estadio-sol', a);
await page.click('[data-a="venue"]');
await page.waitForFunction(() => window.saltline?.session.circuit.venue.id === 'pinar-airfield' && document.querySelector('.menu.title h1')?.textContent === 'AFTERGRID', null, { timeout: 60000 });
await page.click('[data-a="venue"]');
await page.waitForFunction(() => window.saltline?.session.circuit.venue.id === 'port-maren' && document.querySelector('.menu.title h1')?.textContent === 'AFTERGRID', null, { timeout: 60000 }); await wait(150);
for (const [action, values] of [['difficulty', ['Elite', 'Club', 'Pro']], ['light', ['Sunset', 'Night', 'Day', 'Cycle']]]) {
  for (const value of values) {
    await page.click(`button[data-a="${action}"]`);
    const actual = await page.evaluate(k => ({
      stored: JSON.parse(localStorage.getItem('aftergrid'))[k],
      label: document.querySelector(`button[data-a="${k}"]`).textContent,
      running: window.saltline.isRunning()
    }), action);
    ok(`${action} selects and saves ${value}`, actual.stored === value && actual.label.endsWith(value) && !actual.running, actual);
  }
}
await page.focus('button[data-a="start"]');
await page.click('[data-a="angle"]');
ok('title cycles to a profile view', await ev(() => document.querySelector('[data-a="angle"]').textContent.includes('Profile') && document.querySelectorAll('.route path').length === 3));
await page.focus('button[data-a="start"]');
let inside = true;
for (let i = 0; i < 22; i++) { await key('Tab'); if (!(await ev(() => !!document.activeElement?.closest('.menu')))) inside = false; }
ok('Tab never leaves the dialog', inside); await page.keyboard.press('Shift+Tab'); ok('Shift+Tab stays in too', await ev(() => !!document.activeElement?.closest('.menu')));
await ev(() => document.querySelector('[data-k="controls"] summary').focus()); await key('Enter'); await wait(80);
a = await ev(() => ({ open: document.querySelector('[data-k="controls"]').open, focus: document.activeElement?.tagName, running: window.saltline.isRunning(), ers: document.querySelector('[data-k="controls"]')?.textContent.includes('ERS boost'), bind: document.querySelector('[data-bind="boost"]')?.textContent.trim(), bindLabel: document.querySelector('[data-bind="boost"]')?.getAttribute('aria-label') }));
ok('Enter on a summary opens it instead of starting the game', a.open && a.focus === 'SUMMARY' && !a.running, a);
ok('controls list ERS boost and the gamepad default binds it to L3', a.ers && a.bind === 'ERS boost: L3' && a.bindLabel === 'ERS boost button: L3', a);
await ev(() => document.querySelector('[data-k="tune"] summary').focus()); await key('Enter'); await wait(80);
a = await ev(() => ({ open: document.querySelector('[data-k="tune"]').open, ctrl: document.querySelector('[data-k="controls"]').open })); ok('second section opens, first stays open', a.open && a.ctrl, a);
await ev(() => document.querySelector('[data-toggle="aidsSteering"]').focus()); await key('Enter'); await wait(100);
a = await ev(() => ({ open: document.querySelector('[data-k="tune"]').open, focus: document.activeElement?.dataset?.toggle, pressed: document.querySelector('[data-toggle="aidsSteering"]').getAttribute('aria-pressed'), setting: window.saltline.settings.aids.steering }));
ok('keyboard toggle re-renders with focus, state and open section kept', a.open && a.focus === 'aidsSteering' && a.pressed === 'false' && a.setting === false, a);
await key('Enter'); await wait(100);
a = await ev(() => ({ sens: document.querySelector('#rng-sensitivity')?.closest('.stepper')?.querySelector('output')?.textContent, dead: document.querySelector('#rng-deadzone')?.closest('.stepper')?.querySelector('output')?.textContent, fov: document.querySelector('#rng-fov')?.closest('.stepper')?.querySelector('output')?.textContent, fovSay: document.querySelector('#rng-fov')?.getAttribute('aria-valuetext'), deadLbl: document.querySelector('#rng-deadzone')?.getAttribute('aria-label'), outFor: document.querySelector('#rng-fov')?.closest('.stepper')?.querySelector('output')?.getAttribute('for'), aid: document.querySelector('[data-toggle="aidsSteering"]').getAttribute('aria-pressed') }));
ok('sliders have named labels, units and outputs', a.sens === '1.00×' && a.dead === '7%' && a.fov === '60°' && a.fovSay === '60 degrees' && a.deadLbl === 'Stick dead zone' && a.outFor === 'rng-fov' && a.aid === 'true', a);
await ev(() => document.querySelector('#rng-deadzone').focus()); await key('ArrowRight'); await wait(120);
a = await ev(() => ({ v: window.saltline.settings.deadzone, out: document.querySelector('#rng-deadzone')?.closest('.stepper')?.querySelector('output')?.textContent, say: document.querySelector('#rng-deadzone')?.getAttribute('aria-valuetext'), focus: document.activeElement?.id, open: document.querySelector('[data-k="tune"]').open }));
ok('arrow key moves a slider, updates readout and keeps focus and section', Math.abs(a.v - 0.08) < 1e-9 && a.out === '8%' && a.say === '8 percent' && a.focus === 'rng-deadzone' && a.open, a);
await key('ArrowLeft'); await wait(100);
await page.click('[data-toggle="aidsSteering"]'); await wait(100);
a = await ev(() => ({ open: document.querySelector('[data-k="tune"]').open, focus: document.activeElement === document.body, aid: window.saltline.settings.aids.steering }));
ok('mouse click keeps the section open and blurs the button', a.open && a.focus && !a.aid, a);
await page.click('[data-toggle="aidsSteering"]'); await wait(80); await ev(() => document.body.focus());
await key('Enter'); await wait(300);
a = await ev(() => ({ run: window.saltline.isRunning(), focus: document.activeElement?.id, menu: document.querySelector('.menu').className, hud: document.querySelector('.hud').getAttribute('aria-hidden'), canvas: document.querySelector('canvas').getAttribute('aria-hidden') }));
ok('Enter starts practice, focuses the view and exposes the HUD again', a.run && a.focus === 'view' && a.menu === 'menu off' && a.hud === null && a.canvas === null, a);
await key('Escape'); await wait(120);
a = await ev(() => ({ running: window.saltline.isRunning(), role: document.querySelector('.menu').getAttribute('role'), label: document.querySelector('.menu h1')?.textContent, focus: document.activeElement?.dataset?.a, hud: document.querySelector('.hud').getAttribute('aria-hidden') }));
ok('pause dialog is labelled, focused and hides the HUD from assistive tech', !a.running && a.role === 'dialog' && a.label === 'PAUSED' && a.focus === 'start' && a.hud === 'true', a);
await key('Escape'); await wait(120);
a = await ev(() => ({ running: window.saltline.isRunning(), focus: document.activeElement?.id, hud: document.querySelector('.hud').getAttribute('aria-hidden') })); ok('Escape resumes and returns focus to the view', a.running && a.focus === 'view' && a.hud === null, a);
await ev(() => { const g = window.saltline; g.state.auto = true; g.act('race'); g.skip(250); });
await page.waitForFunction(() => window.saltline.session.phase === 'done', null, { timeout: 30000 }).catch(() => {}); await wait(200);
a = await ev(() => { const m = document.querySelector('.menu'), t = m.querySelector('table.results'); return { phase: window.saltline.session.phase, label: m.querySelector('h1')?.textContent, rows: t?.querySelectorAll('tbody tr').length, heads: [...(t?.querySelectorAll('thead th') ?? [])].map((x) => x.textContent + ':' + x.getAttribute('scope')), caption: t?.querySelector('caption')?.textContent, capHidden: getComputedStyle(t.querySelector('caption')).display, focus: document.activeElement?.dataset?.a }; });
ok('results dialog holds a captioned, headed classification table with focus on Race again', a.phase === 'done' && a.label === 'CLASSIFICATION' && a.rows === 8 && a.heads.join('|') === 'Pos:col|Driver:col|Time:col|Best lap:col' && a.caption === 'Race classification' && a.focus === 'restart', a);
a = await ev(() => { const saved = JSON.parse(localStorage.getItem('aftergrid.career') ?? 'null'), r = document.querySelector('.reward'), s = document.querySelector('table.standings'); return { r: !!r, cls: r?.className, medal: r?.querySelector('.medal b')?.textContent, take: r?.querySelector('.take')?.textContent, rows: s?.querySelectorAll('tbody tr').length, me: !!s?.querySelector('tr.me'), cap: s?.querySelector('caption')?.textContent, saved }; });
ok('results show the reward and a saved championship table', a.r && a.rows === 8 && a.me && a.cap === 'Championship standings' && a.saved && a.saved.races === 1 && a.medal === String(a.saved.bestPlace) && a.take.includes(`+${a.saved.points[0]} pts`) && a.take.includes(`${a.saved.credits.toLocaleString('en-US')} cr`) && (a.saved.bestPlace === 1) === a.cls.includes('win'), a);
await page.click('[data-a="title"]'); await wait(200);
a = await ev(() => ({ label: document.querySelector('.menu h1')?.textContent, line: document.querySelector('.careerline')?.textContent, saved: localStorage.getItem('aftergrid.career') }));
ok('title summarises the championship', a.label === 'AFTERGRID' && /Championship P\d/.test(a.line ?? '') && a.line.includes(`${JSON.parse(a.saved).wins} win`) && /1 race/.test(a.line) && !!a.saved, a);
await page.reload(); await page.waitForFunction(() => window.saltline?.state.loadMs > 0 && document.title === 'Aftergrid', null, { timeout: 60000 }); await wait(200);
a = await ev(() => ({ line: document.querySelector('.careerline')?.textContent, saved: JSON.parse(localStorage.getItem('aftergrid.career') ?? 'null') }));
ok('career survives a reload from localStorage', /Championship P\d/.test(a.line ?? '') && /1 race/.test(a.line) && a.saved?.races === 1, a);
const p = [...new Set(problems.filter((x) => !/No available|WebGL2 backend/.test(x)))]; ok('no errors or warnings', !p.length, p.slice(0, 3));
console.log(bad ? `${bad} FAILED` : 'all passed'); await browser.close(); if (bad) process.exit(1);
