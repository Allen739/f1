// Touch layout and driving controls at phone and tablet sizes: node tests/browser/touch.mjs gl
import { chromium } from 'playwright-core';
import { FLAGS, URL_BASE } from './look.mjs';

const kind = process.argv[2] ?? 'gl'; let bad = 0;
const ok = (name, pass, got = '') => { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', name, pass ? '' : JSON.stringify(got)); };
const overlap = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const layouts = [['landscape', 844, 390], ['portrait', 390, 844], ['tablet', 1024, 768]];
for (const [name, width, height] of layouts) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: FLAGS[kind] });
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => problems.push('PAGE ' + String(e).slice(0, 500)));
  await page.goto(URL_BASE + '?fixed&gl&touch');
  await page.waitForFunction(() => window.saltline?.state.loadMs > 0 && document.title === 'Aftergrid', null, { timeout: 60000 });
  await page.waitForTimeout(300);
  const pageInfo = () => page.evaluate(() => ({ touch: document.body.classList.contains('touch'), scroll: document.documentElement.scrollWidth, w: innerWidth, pad: getComputedStyle(document.querySelector('.touchpad')).display, panel: (() => { const r = document.querySelector('.panel')?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right }; })() }));
  let p = await pageInfo();
  ok(`${name}: title panel fits the screen`, p.scroll <= p.w && p.panel.x >= 0 && p.panel.y >= 0 && p.panel.bottom <= height + 0.5 && p.panel.right <= width + 0.5, p);
  ok(`${name}: touch mode detected, pads hidden in the menu`, p.touch && p.pad === 'none', p);
  await page.tap('.row.primary .race'); await page.waitForTimeout(350);
  let st = await page.evaluate(() => ({ running: window.saltline.isRunning(), phase: window.saltline.session.phase, race: window.saltline.session.raceOn, pad: getComputedStyle(document.querySelector('.touchpad')).display }));
  ok(`${name}: tap starts the race and shows the pads`, st.running && st.race && st.pad === 'block', st);
  await page.waitForFunction(() => window.saltline.session.phase === 'drive', null, { timeout: 15000 });
  await page.evaluate(() => { window.saltline.state.auto = false; });
  const boxes = await page.evaluate(() => { const r = (sel) => { const e = document.querySelector(sel); const b = e?.getBoundingClientRect(); return b && b.width && b.height ? { x: b.x, y: b.y, width: b.width, height: b.height } : null; }; return { mini: r('.tmini'), tl: r('.tl'), tc: r('.tc.pos'), tr: r('.tr'), dash: r('.hud .dash'), steer: r('.tsteer'), pedals: r('.tpedals'), ers: r('.ters') }; });
  const names = Object.keys(boxes), out = names.filter((k) => boxes[k] && (boxes[k].x < -.5 || boxes[k].y < -.5 || boxes[k].x + boxes[k].width > width + .5 || boxes[k].y + boxes[k].height > height + .5));
  const hits = [['mini', 'tl'], ['mini', 'tc'], ['mini', 'tr'], ['mini', 'dash'], ['mini', 'steer'], ['mini', 'pedals'], ['steer', 'pedals'], ['steer', 'dash'], ['pedals', 'dash'], ['ers', 'mini'], ['ers', 'pedals'], ['ers', 'dash'], ['ers', 'tr']].filter(([a, b]) => overlap(boxes[a], boxes[b]));
  const targets = await page.evaluate(() => [...document.querySelectorAll('.tmini button, .tboost')].map((b) => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; }));
  ok(`${name}: pads and mini buttons do not overlap the HUD or leave the screen`, !out.length && !hits.length && targets.every((t) => t.w >= 44 && t.h >= 34), { out, hits, boxes, targets });
  // throttle, then steer and throttle together, then add ERS boost
  const gas = await page.locator('.tgas').boundingBox(), left = await page.locator('.tleft').boundingBox(), boostBtn = await page.locator('.tboost').boundingBox();
  const touch = (sel, type, id, b) => page.dispatchEvent(sel, type, { pointerId: id, pointerType: 'touch', isPrimary: id < 13, bubbles: true, cancelable: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 });
  await touch('.tgas', 'pointerdown', 11, gas); await page.waitForTimeout(700);
  let d = await page.evaluate(() => ({ th: +window.saltline.input().throttle.toFixed(2), kmh: Math.round(window.saltline.session.player.kmh), down: document.querySelectorAll('.touchpad button.down').length }));
  ok(`${name}: GAS accelerates`, d.th > 0.9 && d.kmh > 5 && d.down === 1, d);
  await touch('.tleft', 'pointerdown', 12, left); await page.waitForTimeout(450);
  d = await page.evaluate(() => ({ th: +window.saltline.input().throttle.toFixed(2), steer: +window.saltline.input().steer.toFixed(2), down: document.querySelectorAll('.touchpad button.down').length }));
  ok(`${name}: steering works alongside GAS (multi-touch)`, d.th > 0.9 && d.steer > 0.2 && d.down === 2, d);
  await touch('.tboost', 'pointerdown', 13, boostBtn); await page.waitForTimeout(400);
  d = await page.evaluate(() => ({ boost: window.saltline.input().boost, ers: window.saltline.session.player.ers, down: document.querySelectorAll('.touchpad button.down').length }));
  ok(`${name}: ERS button boosts alongside pedals and drains the battery`, d.boost === true && d.ers < 0.95 && d.down === 3, d);
  await touch('.tboost', 'pointerup', 13, boostBtn);
  await page.waitForTimeout(90);
  d = await page.evaluate(() => ({ boost: window.saltline.input().boost, down: document.querySelectorAll('.touchpad button.down').length }));
  ok(`${name}: releasing ERS stops boosting without releasing pedals`, d.boost === false && d.down === 2, d);
  await touch('.tleft', 'pointerup', 12, left); await touch('.tgas', 'pointerup', 11, gas);
  await page.waitForFunction(() => window.saltline.input().throttle === 0 && window.saltline.input().steer === 0, null, { timeout: 5000 }).catch(() => {});
  d = await page.evaluate(() => ({ th: window.saltline.input().throttle, steer: window.saltline.input().steer, down: document.querySelectorAll('.touchpad button.down').length, active: document.querySelectorAll('.touchpad button[data-hold]').length }));
  ok(`${name}: releasing both pads clears throttle, steering and highlights`, d.th === 0 && d.steer === 0 && d.down === 0, d);
  // mini buttons: camera, pause, carry on
  const view0 = await page.evaluate(() => window.saltline.settings.view);
  await page.tap('.tmini [data-act="camera"]'); await page.waitForTimeout(150);
  ok(`${name}: CAM changes the camera`, await page.evaluate(() => window.saltline.settings.view) !== view0);
  await page.tap('.tmini [data-act="pause"]'); await page.waitForTimeout(250);
  d = await page.evaluate(() => ({ running: window.saltline.isRunning(), h1: document.querySelector('.menu h1')?.textContent, pad: getComputedStyle(document.querySelector('.touchpad')).display }));
  ok(`${name}: on-screen pause opens the pause menu and hides the pads`, !d.running && d.h1 === 'PAUSED' && d.pad === 'none', d);
  await page.tap('.row.primary .go'); await page.waitForTimeout(300);
  d = await page.evaluate(() => ({ running: window.saltline.isRunning(), pad: getComputedStyle(document.querySelector('.touchpad')).display }));
  ok(`${name}: Carry on resumes and the pads return`, d.running && d.pad === 'block', d);
  const clean = [...new Set(problems.filter((x) => !/No available|WebGL2 backend/.test(x)))];
  ok(`${name}: no errors or warnings`, !clean.length, clean.slice(0, 3));
  await browser.close();
}
// The circuit selector is big enough to tap and switches venues on a phone-sized screen
{
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: FLAGS[kind] });
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => problems.push('PAGE ' + String(e).slice(0, 500)));
  await page.goto(URL_BASE + '?fixed&gl&touch'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0 && document.title === 'Aftergrid', null, { timeout: 60000 });
  await page.waitForTimeout(250);
  const before = await page.evaluate(() => { const b = document.querySelector('[data-a="venue"]').getBoundingClientRect(); return { venue: window.saltline.session.circuit.venue.id, w: b.width, h: b.height, bottom: b.bottom, vh: innerHeight }; });
  await page.tap('[data-a="venue"]');
  await page.waitForFunction(() => window.saltline?.session.circuit.venue.id === 'estadio-sol' && document.querySelector('.menu.title h1')?.textContent === 'AFTERGRID', null, { timeout: 60000 });
  const after = await page.evaluate(() => ({ venue: window.saltline.session.circuit.venue.id, stored: JSON.parse(localStorage.getItem('aftergrid') ?? 'null')?.venue, btn: document.querySelector('[data-a="venue"]')?.textContent.replace(/\s+/g, ' ').trim(), panel: (() => { const r = document.querySelector('.panel')?.getBoundingClientRect(); return r && { x: r.x, y: r.y, bottom: r.bottom, right: r.right }; })() }));
  ok('tapping the circuit button switches venue and fits the screen', before.venue === 'port-maren' && before.h >= 34 && before.bottom <= before.vh + 0.5 && after.venue === 'estadio-sol' && after.stored === 'estadio-sol' && after.btn.includes('Estadio Sol') && after.panel.x >= 0 && after.panel.y >= 0 && after.panel.bottom <= 390.5 && after.panel.right <= 844.5, { before, after });
  const clean = [...new Set(problems.filter((x) => !/No available|WebGL2 backend/.test(x)))];
  ok('venue switch on touch has no errors or warnings', !clean.length, clean.slice(0, 3));
  await browser.close();
}
// A touch on a normal page turns touch mode on without the query flag
{
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: FLAGS[kind] });
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(URL_BASE + '?fixed&gl'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0, null, { timeout: 60000 });
  const before = await page.evaluate(() => document.body.classList.contains('touch'));
  await page.tap('button[data-a="quality"]'); await page.waitForTimeout(120);
  const after = await page.evaluate(() => ({ touch: document.body.classList.contains('touch'), hint: document.querySelector('.panel .pad')?.textContent }));
  ok('first touch enables touch mode and updates the hint', !before && after.touch && /on-screen/.test(after.hint), { before, after });
  await browser.close();
}
console.log(bad ? `${bad} FAILED` : 'all passed'); if (bad) process.exit(1);
