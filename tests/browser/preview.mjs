// Environment preview: title entry, curated shots, lighting, venue switching, race here, touch, reduced motion and gamepad.
// node tests/browser/preview.mjs gl|gpu
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';
import { FLAGS, open, URL_BASE } from './look.mjs';

const kind = process.argv[2] ?? 'gl'; let bad = 0;
const ok = (name, pass, got = '') => { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', name, pass ? '' : JSON.stringify(got)); };
const sha = (buf) => createHash('sha1').update(buf).digest('hex');
const clean = (problems) => [...new Set(problems.filter((x) => !/No available|WebGL2 backend|vertex count of 0 is unusual/.test(x)))];

// ---- desktop keyboard and pointer flow
{
  const { browser, page, problems } = await open(kind, '1280x720');
  const ev = (f, a) => page.evaluate(f, a), key = (k) => page.keyboard.press(k), wait = (ms) => page.waitForTimeout(ms);
  await page.goto(URL_BASE + '?fixed'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0 && document.title === 'Aftergrid', null, { timeout: 60000 });
  await ev(() => { window.__stage = window.saltline.stage; }); await wait(250);

  const entry = await ev(() => { const b = document.querySelector('[data-a="preview"]'); return { text: b?.textContent.replace(/\s+/g, ' ').trim(), label: b?.getAttribute('aria-label') }; });
  ok('title offers a labelled environment preview action', /Look around/i.test(entry.text ?? '') && /Environment preview/i.test(entry.text ?? '') && /Preview the environments at Port Maren/.test(entry.label ?? ''), entry);

  await page.focus('[data-a="start"]'); await key('n'); await wait(250);
  let pv = await ev(() => {
    const m = document.querySelector('.menu'), c = document.querySelector('.preview-course');
    const pressed = [...document.querySelectorAll('.shot-dot')].map((b) => b.getAttribute('aria-pressed'));
    return {
      mode: m.className, role: m.getAttribute('role'), modal: m.getAttribute('aria-modal'), label: m.getAttribute('aria-labelledby'),
      h1: m.querySelector('h1')?.textContent, count: m.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim(),
      name: m.querySelector('.shot-name')?.textContent, note: m.querySelector('.shot-note')?.textContent,
      dots: document.querySelectorAll('.shot-dot').length, pressed, label1: document.querySelector('.shot-dot')?.getAttribute('aria-label'),
      course: c?.textContent.replace(/\s+/g, ' ').trim(), routes: c?.querySelectorAll('.route path').length,
      focus: document.activeElement?.dataset?.a, canvas: document.querySelector('canvas')?.getAttribute('aria-hidden'), hud: document.querySelector('.hud')?.getAttribute('aria-hidden'),
      actions: [...m.querySelectorAll('.preview-actions button, .preview-opts button')].map((b) => b.dataset.a),
      info: m.querySelector('.preview-shot')?.getAttribute('aria-live'), touchpad: getComputedStyle(document.querySelector('.touchpad')).display,
    };
  });
  ok('N opens a labelled, focused Environment preview for Port Maren',
    pv.mode === 'menu preview' && pv.role === 'dialog' && pv.modal === 'true' && pv.label === 'menu-title' && pv.h1 === 'Port Maren'
    && pv.count === '01 / 04' && pv.name === 'Harbour cranes' && /cranes/i.test(pv.note ?? '') && pv.dots === 4 && pv.pressed.join() === 'true,false,false,false'
    && pv.label1 === 'View 1: Harbour cranes' && /PORT MAREN/.test(pv.course ?? '') && pv.routes === 3, pv);
  ok('preview shows the dialog controls, announces shot changes and hides the race view from assistive tech',
    pv.focus === 'nextshot' && pv.canvas === 'true' && pv.hud === 'true' && pv.info === 'polite'
    && pv.actions.join() === 'nextshot,race,venue,light,title' && pv.touchpad === 'none', pv);
  const afterOpen = await ev(() => ({ venue: window.saltline.session.circuit.venue.id, running: window.saltline.isRunning(), same: window.__stage === window.saltline.stage }));

  // The preview camera drifts slowly; compare positions across a few frames.
  const camA = await ev(() => window.saltline.stage.camera.position.toArray());
  await wait(420);
  const camB = await ev(() => window.saltline.stage.camera.position.toArray());
  ok('preview camera moves gently over time', Math.hypot(...camA.map((v, i) => v - camB[i])) > 1e-4, { camA, camB });

  await key('ArrowRight'); await wait(150);
  let shot = await ev(() => ({ name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim(), focus: document.activeElement?.dataset?.a, pressed: [...document.querySelectorAll('.shot-dot')].map((b) => b.getAttribute('aria-pressed')).join() }));
  ok('ArrowRight advances to the next curated shot and keeps focus', shot.name === 'Headland Tunnel' && shot.count === '02 / 04' && shot.focus === 'nextshot' && shot.pressed === 'false,true,false,false', shot);
  await key('n'); await wait(150);
  shot = await ev(() => ({ name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim() }));
  ok('N also advances the preview', shot.name === 'Lighthouse Hairpin' && shot.count === '03 / 04', shot);
  await key('ArrowLeft'); await key('ArrowLeft'); await key('ArrowLeft'); await wait(150);
  shot = await ev(() => ({ name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim() }));
  ok('ArrowLeft steps back and wraps around the four views', shot.name === 'Bell Square' && shot.count === '04 / 04', shot);
  await key('ArrowRight'); await wait(120);
  shot = await ev(() => ({ name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim() }));
  ok('ArrowRight wraps from the last view to the first', shot.name === 'Harbour cranes' && shot.count === '01 / 04', shot);

  await page.click('.shot-dot[data-shot="2"]'); await wait(160);
  shot = await ev(() => ({ name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim(), pressed: [...document.querySelectorAll('.shot-dot')].map((b) => b.getAttribute('aria-pressed')).join(), stored: window.saltline.settings.light }));
  ok('clicking a shot dot jumps to that view', shot.name === 'Lighthouse Hairpin' && shot.count === '03 / 04' && shot.pressed === 'false,false,true,false', shot);

  // Lighting changes the rendered scene and persists in settings.
  const lightHash = {}, lightLabels = [];
  for (const expected of ['Sunset', 'Night', 'Day', 'Cycle']) {
    await key('l'); await wait(220);
    const info = await ev(() => ({ light: window.saltline.settings.light, stored: JSON.parse(localStorage.getItem('aftergrid') ?? 'null')?.light, label: document.querySelector('[data-a="light"]')?.textContent.replace(/\s+/g, ' ').trim(), mode: document.querySelector('.menu')?.className }));
    lightLabels.push(info);
    ok(`L cycles preview lighting to ${expected} without leaving preview`, info.light === expected && info.stored === expected && info.mode === 'menu preview' && (info.label ?? '').includes(expected), info);
    lightHash[expected] = sha(await page.screenshot({ clip: { x: 540, y: 40, width: 700, height: 640 } }));
  }
  ok('lighting visibly repaints the preview scene', lightHash.Night !== lightHash.Day && lightHash.Night !== lightHash.Cycle && lightHash.Day !== lightHash.Cycle, lightHash);

  // Venue cycling inside preview rebuilds the stage in place, reopens preview and resets the shot index.
  await key('v');
  await page.waitForFunction(() => window.saltline?.session.circuit.venue.id === 'estadio-sol' && document.querySelector('.menu.preview .shot-name') && window.saltline.state.loadMs > 0, null, { timeout: 60000 });
  await wait(220);
  pv = await ev(() => ({
    mode: document.querySelector('.menu')?.className, venue: window.saltline.session.circuit.venue.id, stored: JSON.parse(localStorage.getItem('aftergrid') ?? 'null')?.venue,
    h1: document.querySelector('.menu.preview h1')?.textContent, name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim(),
    dots: document.querySelectorAll('.shot-dot').length, label1: document.querySelector('.shot-dot')?.getAttribute('aria-label'), same: window.__stage === window.saltline.stage,
    course: document.querySelector('.preview-course')?.textContent.replace(/\s+/g, ' ').trim(), scenes: document.querySelectorAll('.menu').length, huds: document.querySelectorAll('.hud').length,
    focus: document.activeElement?.dataset?.a, light: document.querySelector('[data-a="light"]')?.textContent.replace(/\s+/g, ' ').trim(),
  }));
  ok('V in preview switches to Estadio Sol, keeps preview open and resets to its first view',
    pv.mode === 'menu preview' && pv.venue === 'estadio-sol' && pv.stored === 'estadio-sol' && pv.h1 === 'Estadio Sol' && pv.name === 'Stadium bowl'
    && pv.count === '01 / 04' && pv.dots === 4 && pv.label1 === 'View 1: Stadium bowl' && pv.same && /ESTADIO SOL/.test(pv.course ?? '') && pv.scenes === 1 && pv.huds === 1 && pv.focus === 'nextshot' && pv.light.includes('Cycle'), pv);
  await page.click('[data-a="nextshot"]'); await wait(200);
  shot = await ev(() => ({ name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim() }));
  ok('clicking Next view advances the Estadio Sol shots', shot.name === 'East Sweep' && shot.count === '02 / 04', shot);

  // Back to title via button, then reopen and leave via Escape.
  await page.click('[data-a="title"]'); await wait(220);
  let back = await ev(() => ({ mode: document.querySelector('.menu')?.className, h1: document.querySelector('.menu h1')?.textContent, venue: window.saltline.session.circuit.venue.id, running: window.saltline.isRunning(), canvas: document.querySelector('canvas')?.getAttribute('aria-hidden') }));
  ok('Back to title leaves preview and returns to the title card', back.mode === 'menu title' && back.h1 === 'AFTERGRID' && back.venue === 'estadio-sol' && !back.running, back);
  await page.click('[data-a="preview"]'); await wait(220);
  ok('clicking Look around reopens preview at the first Estadio Sol view', await ev(() => document.querySelector('.menu')?.className === 'menu preview' && document.querySelector('.shot-name')?.textContent === 'Stadium bowl'));
  await key('Escape'); await wait(180);
  back = await ev(() => ({ mode: document.querySelector('.menu')?.className, h1: document.querySelector('.menu h1')?.textContent, preview: window.saltline.input ? undefined : null }));
  ok('Escape returns from preview to the title card', back.mode === 'menu title' && back.h1 === 'AFTERGRID', back);
  await key('ArrowRight'); await wait(100);
  ok('the title card stays put after preview closes', await ev(() => document.querySelector('.menu')?.className === 'menu title'));

  // Pause key P also backs out of preview; then race directly from preview.
  await key('n'); await wait(180); await key('p'); await wait(180);
  ok('P also backs out of preview to title', await ev(() => document.querySelector('.menu')?.className === 'menu title'));
  await key('v');
  await page.waitForFunction(() => window.saltline?.session.circuit.venue.id === 'pinar-airfield' && document.querySelector('.menu.title h1')?.textContent === 'AFTERGRID', null, { timeout: 60000 });
  await key('n');
  await page.waitForFunction(() => document.querySelector('.menu.preview .shot-name'), null, { timeout: 10000 }); await wait(220);
  pv = await ev(() => ({ h1: document.querySelector('.menu.preview h1')?.textContent, name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim(), label1: document.querySelector('.shot-dot')?.getAttribute('aria-label'), course: document.querySelector('.preview-course')?.textContent.replace(/\s+/g, ' ').trim() }));
  ok('N opens the Pinar Airfield preview with its own curated views',
    pv.h1 === 'Pinar Airfield' && pv.name === 'Base straight' && pv.count === '01 / 04' && pv.label1 === 'View 1: Base straight' && /PINAR AIRFIELD/.test(pv.course ?? ''), pv);
  await page.click('[data-a="nextshot"]'); await page.click('[data-a="nextshot"]'); await page.click('[data-a="nextshot"]'); await wait(180);
  const last = await ev(() => document.querySelector('.shot-name')?.textContent);
  await page.click('[data-a="race"]');
  await page.waitForFunction(() => window.saltline.isRunning() && window.saltline.session.raceOn, null, { timeout: 10000 });
  await wait(200);
  let race = await ev(() => ({ running: window.saltline.isRunning(), race: window.saltline.session.raceOn, phase: window.saltline.session.phase, venue: window.saltline.session.circuit.venue.id, menu: document.querySelector('.menu')?.className, hud: document.querySelector('.hud')?.classList.contains('on'), hudHidden: document.querySelector('.hud')?.getAttribute('aria-hidden'), canvasHidden: document.querySelector('canvas')?.getAttribute('aria-hidden'), rivals: window.saltline.session.rivals.length, focus: document.activeElement?.id }));
  ok('Race here starts an eight-car race at the previewed venue',
    race.running && race.race && race.venue === 'pinar-airfield' && race.menu === 'menu off' && race.hud && race.hudHidden === null && race.canvasHidden === null && race.rivals === 7 && race.focus === 'view', { ...race, lastBeforeRace: last });
  await key('Escape'); await wait(180);
  await page.click('.menu [data-a="title"]'); await wait(220);
  back = await ev(() => ({ mode: document.querySelector('.menu')?.className, h1: document.querySelector('.menu h1')?.textContent, venue: window.saltline.session.circuit.venue.id, running: window.saltline.isRunning(), career: JSON.parse(localStorage.getItem('aftergrid.career') ?? 'null')?.races ?? 0 }));
  ok('abandoning the race returns to the title of the previewed venue', back.mode === 'menu title' && back.h1 === 'AFTERGRID' && back.venue === 'pinar-airfield' && !back.running && back.career === 0, back);

  const p = clean(problems); ok('desktop preview flow has no errors or warnings', !p.length, p.slice(0, 3));
  await browser.close();
}

// ---- reduced motion: no drift or sway, shot changes still work
{
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: FLAGS[kind] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage(), problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => problems.push('PAGE ' + String(e).slice(0, 500)));
  await page.goto(URL_BASE + '?fixed'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0, null, { timeout: 60000 });
  await page.click('[data-a="preview"]'); await page.waitForTimeout(220);
  const a = await page.evaluate(() => window.saltline.stage.camera.position.toArray());
  await page.waitForTimeout(450);
  const b = await page.evaluate(() => window.saltline.stage.camera.position.toArray());
  ok('reduced motion freezes the preview camera drift', Math.hypot(...a.map((v, i) => v - b[i])) < 1e-9, { a, b });
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
  ok('reduced motion still changes shots', await page.evaluate(() => document.querySelector('.shot-name')?.textContent === 'Headland Tunnel'));
  const p = clean(problems); ok('reduced motion preview has no errors or warnings', !p.length, p.slice(0, 3));
  await browser.close();
}

// ---- touch layouts: phone portrait, phone landscape and tablet
for (const [name, width, height] of [['portrait', 390, 844], ['landscape', 844, 390], ['tablet', 1024, 768]]) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: FLAGS[kind] });
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => problems.push('PAGE ' + String(e).slice(0, 500)));
  await page.goto(URL_BASE + '?fixed&gl&touch'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0, null, { timeout: 60000 });
  await page.waitForTimeout(250);
  await page.tap('[data-a="preview"]'); await page.waitForTimeout(250);
  const info = await page.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel), b = e?.getBoundingClientRect(); return b && b.width ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom) } : null; };
    return {
      mode: document.querySelector('.menu')?.className, panel: r('.menu.preview .panel'), next: r('[data-a="nextshot"]'), back: r('[data-a="title"]'), dot: r('.shot-dot'),
      scrollW: document.documentElement.scrollWidth, w: innerWidth, h: innerHeight, padHint: document.querySelector('.menu.preview .pad')?.textContent, touchpad: getComputedStyle(document.querySelector('.touchpad')).display,
      venue: window.saltline.session.circuit.venue.id, course: getComputedStyle(document.querySelector('.preview-course')).display,
    };
  });
  const fits = info.mode === 'menu preview' && info.scrollW <= info.w && info.panel && info.panel.x >= -0.5 && info.panel.y >= -0.5 && info.panel.right <= info.w + 0.5 && info.panel.bottom <= info.h + 0.5
    && info.next && info.next.h >= 31 && info.dot && info.dot.w >= 24 && info.touchpad === 'none' && /Tap a view/.test(info.padHint ?? '');
  ok(`${name}: preview panel and controls fit the screen and ask for a tap`, fits, info);
  await page.tap('[data-a="nextshot"]'); await page.waitForTimeout(180);
  let after = await page.evaluate(() => ({ name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim() }));
  ok(`${name}: tapping Next view advances the shot`, after.name === 'Headland Tunnel' && after.count === '02 / 04', after);
  await page.tap('.shot-dot[data-shot="3"]'); await page.waitForTimeout(180);
  after = await page.evaluate(() => ({ name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim() }));
  ok(`${name}: tapping a shot dot jumps to that view`, after.name === 'Bell Square' && after.count === '04 / 04', after);
  await page.tap('[data-a="light"]'); await page.waitForTimeout(180);
  ok(`${name}: tapping Light changes the lighting`, await page.evaluate(() => window.saltline.settings.light === 'Sunset' && document.querySelector('[data-a="light"]')?.textContent.includes('Sunset')));
  await page.tap('[data-a="race"]');
  await page.waitForFunction(() => window.saltline.isRunning() && window.saltline.session.raceOn, null, { timeout: 10000 }); await page.waitForTimeout(200);
  after = await page.evaluate(() => ({ running: window.saltline.isRunning(), pad: getComputedStyle(document.querySelector('.touchpad')).display, menu: document.querySelector('.menu')?.className }));
  ok(`${name}: tapping Race here starts the race and restores the touch pads`, after.running && after.pad === 'block' && after.menu === 'menu off', after);
  const p = clean(problems); ok(`${name}: touch preview has no errors or warnings`, !p.length, p.slice(0, 3));
  await browser.close();
}

// ---- gamepad: A opens the focused preview action, A advances a shot, B backs out to title
{
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: FLAGS[kind] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => problems.push('PAGE ' + String(e).slice(0, 500)));
  await page.addInitScript(() => {
    const pad = { connected: true, mapping: 'standard', index: 0, id: 'test pad', buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), axes: [0, 0, 0, 0] };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
    window.__pad = pad;
  });
  await page.goto(URL_BASE + '?fixed'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0, null, { timeout: 60000 });
  const tap = async (i) => { await page.evaluate((n) => { window.__pad.buttons[n].pressed = true; window.__pad.buttons[n].value = 1; }, i); await page.waitForTimeout(140); await page.evaluate((n) => { window.__pad.buttons[n].pressed = false; window.__pad.buttons[n].value = 0; }, i); await page.waitForTimeout(140); };
  await page.evaluate(() => document.querySelector('[data-a="preview"]').focus()); await tap(0); await page.waitForTimeout(200);
  let st = await page.evaluate(() => ({ mode: document.querySelector('.menu')?.className, name: document.querySelector('.shot-name')?.textContent, focus: document.activeElement?.dataset?.a }));
  ok('gamepad A activates the focused preview action', st.mode === 'menu preview' && st.name === 'Harbour cranes' && st.focus === 'nextshot', st);
  await tap(0); await page.waitForTimeout(180);
  st = await page.evaluate(() => ({ name: document.querySelector('.shot-name')?.textContent, count: document.querySelector('.shot-count')?.textContent.replace(/\s+/g, ' ').trim() }));
  ok('gamepad A advances the next focused view', st.name === 'Headland Tunnel' && st.count === '02 / 04', st);
  await tap(15);
  st = await page.evaluate(() => ({ focus: document.activeElement?.dataset?.a }));
  ok('gamepad d-pad moves focus to Race here', st.focus === 'race', st);
  await tap(14);
  await tap(1); await page.waitForTimeout(180);
  st = await page.evaluate(() => ({ mode: document.querySelector('.menu')?.className, h1: document.querySelector('.menu h1')?.textContent }));
  ok('gamepad B backs out of preview to title', st.mode === 'menu title' && st.h1 === 'AFTERGRID', st);
  const p = clean(problems); ok('gamepad preview flow has no errors or warnings', !p.length, p.slice(0, 3));
  await browser.close();
}

console.log(bad ? `${bad} FAILED` : 'all passed'); if (bad) process.exit(1);
