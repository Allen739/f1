// Live venue switching: keyboard and click selection, labels and maps, settings/reload, records and stage cleanup.
// node tests/browser/venues.mjs gl|gpu
import { open, URL_BASE } from './look.mjs';
const kind = process.argv[2] ?? 'gl'; let bad = 0;
const ok = (name, pass, got = '') => { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', name, pass ? '' : JSON.stringify(got)); };
const { browser, page, problems } = await open(kind, '1280x720');
const ev = (f) => page.evaluate(f), wait = (ms) => page.waitForTimeout(ms), key = (k) => page.keyboard.press(k);
const ready = (id) => page.waitForFunction((v) => window.saltline?.session.circuit.venue.id === v && document.querySelector('.menu.title h1')?.textContent === 'AFTERGRID', id, { timeout: 60000 });
const snap = () => ev(() => {
  const g = window.saltline, s = g.session, text = (sel) => document.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  return {
    venue: s.circuit.venue.id, summaryVenue: g.summary().venue, length: +s.circuit.length.toFixed(1),
    series: text('.menu .series'), sub: text('.menu .sub'), venueBtn: text('[data-a="venue"]'), course: text('.course div'),
    routeLabel: document.querySelector('.course .route')?.getAttribute('aria-label'), routePaths: document.querySelectorAll('.course .route path').length,
    best: text('.bestline'), stored: JSON.parse(localStorage.getItem('aftergrid') ?? 'null')?.venue,
    scenes: document.querySelectorAll('.menu').length, huds: document.querySelectorAll('.hud').length,
    children: g.stage.scene.children.length, draws: g.summary().draws, sameStage: window.__stage === g.stage,
  };
});
await page.goto(URL_BASE + '?fixed'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0 && document.title === 'Aftergrid', null, { timeout: 60000 });
await ev(() => { window.__stage = window.saltline.stage; }); await wait(250);
let maren = await snap();
ok('default title presents Port Maren with its own series, course and map label',
  maren.venue === 'port-maren' && maren.summaryVenue === 'port-maren' && /PORT MAREN/.test(maren.series) && /STREET SERIES/.test(maren.series) && /harbour street circuit/i.test(maren.sub)
  && /PORT MAREN/.test(maren.course) && maren.routeLabel === 'Port Maren circuit and three timing sectors' && maren.routePaths === 3 && maren.venueBtn.includes('Port Maren') && maren.children > 0 && maren.draws > 0, maren);

await key('v'); await ready('estadio-sol'); await wait(250);
let sol = await snap();
ok('V switches to Estadio Sol and rebuilds menu, map, HUD and settings without a reload',
  sol.venue === 'estadio-sol' && sol.summaryVenue === 'estadio-sol' && sol.length > 2300 && sol.length < 2450 && /ESTADIO SOL/.test(sol.series) && /STADIUM SERIES/.test(sol.series)
  && /stadium park/i.test(sol.sub) && /ESTADIO SOL/.test(sol.course) && sol.routeLabel === 'Estadio Sol circuit and three timing sectors' && sol.routePaths === 3
  && sol.venueBtn.includes('Estadio Sol') && sol.stored === 'estadio-sol' && sol.sameStage && sol.scenes === 1 && sol.huds === 1 && sol.draws > 0, sol);

await page.reload(); await page.waitForFunction(() => window.saltline?.state.loadMs > 0 && document.title === 'Aftergrid', null, { timeout: 60000 });
await ready('estadio-sol');
let reload = await snap();
ok('the chosen circuit survives a page reload', reload.venue === 'estadio-sol' && reload.series.includes('ESTADIO SOL') && /stadium park/i.test(reload.sub) && reload.routeLabel === 'Estadio Sol circuit and three timing sectors', reload);
await ev(() => { window.__stage = window.saltline.stage; });

await page.click('[data-a="venue"]'); await ready('pinar-airfield'); await wait(150);
let pinar = await snap();
ok('clicking the circuit control switches to Pinar Airfield', pinar.venue === 'pinar-airfield' && pinar.summaryVenue === 'pinar-airfield' && pinar.length > 3600 && /PINAR AIRFIELD/.test(pinar.series) && /AIRFIELD SERIES/.test(pinar.series)
  && /airbase/i.test(pinar.sub) && pinar.routeLabel === 'Pinar Airfield circuit and three timing sectors' && pinar.stored === 'pinar-airfield' && pinar.sameStage, pinar);

await page.click('[data-a="venue"]'); await ready('port-maren'); await wait(150);
let back = await snap();
ok('cycling back to Port Maren restores its scene without leaking meshes, HUDs or menus', back.venue === 'port-maren' && back.children === maren.children && back.huds === 1 && back.scenes === 1 && back.sameStage && back.routePaths === 3, { before: maren.children, after: back.children, back });

// Race a three-lap Grand Prix at Estadio Sol with the robot pilot, then check per-venue records.
await key('v'); await ready('estadio-sol'); await wait(150);
await ev(() => { const g = window.saltline; g.state.auto = true; g.act('race'); });
await page.waitForFunction(() => window.saltline.session.phase === 'drive' && window.saltline.isRunning(), null, { timeout: 15000 });
await ev(() => window.saltline.skip(150));
await page.waitForFunction(() => window.saltline.session.phase === 'done', null, { timeout: 30000 }); await wait(200);
const raced = await ev(() => {
  const g = window.saltline, s = g.session, sub = document.querySelector('.menu .sub')?.textContent?.replace(/\s+/g, ' ').trim();
  const rows = document.querySelectorAll('.menu table.results tbody tr').length;
  const raw = localStorage.getItem('aftergrid.best.estadio-sol'), saved = raw ? JSON.parse(raw) : null;
  const cells = Math.ceil(s.circuit.length / 5) + 2;
  return { venue: s.circuit.venue.id, phase: s.phase, laps: s.laps.length, rows, sub, raw: !!raw, trace: saved?.trace?.length, cells, time: saved?.time, marenKey: localStorage.getItem('aftergrid.best.port-maren'), pinarKey: localStorage.getItem('aftergrid.best.pinar-airfield') };
});
ok('a full race finishes at Estadio Sol and saves its record under the venue key only',
  raced.venue === 'estadio-sol' && raced.phase === 'done' && raced.laps === 3 && raced.rows === 8 && /Estadio Sol · 3-lap race classification/.test(raced.sub ?? '') && raced.raw && raced.trace === raced.cells && raced.time > 25 && raced.marenKey === null && raced.pinarKey === null, raced);

await page.click('[data-a="title"]'); await ready('estadio-sol'); await wait(150);
const record = await snap();
ok('the title shows the Estadio Sol best lap after the race', /All-time best \d:\d\d\.\d\d\d/.test(record.best ?? '') && record.venue === 'estadio-sol', record.best);
await page.click('[data-a="venue"]'); await ready('pinar-airfield'); await wait(150);
const noRecord = await snap();
ok('a different venue starts with no borrowed record', /Best lap\s+—/.test(noRecord.best ?? '') && noRecord.venue === 'pinar-airfield' && noRecord.stored === 'pinar-airfield', noRecord.best);

// URL override still opens a specific circuit directly.
await page.goto(URL_BASE + '?fixed&venue=estadio-sol'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0 && document.title === 'Aftergrid', null, { timeout: 60000 });
await ready('estadio-sol');
const direct = await snap();
ok('?venue= opens that circuit directly and keeps its record', direct.venue === 'estadio-sol' && direct.stored === 'estadio-sol' && /All-time best \d:\d\d\.\d\d\d/.test(direct.best ?? ''), direct);

const p = [...new Set(problems.filter((x) => !/No available|WebGL2 backend|vertex count of 0 is unusual/.test(x)))];
ok('no errors or warnings during venue switches and races', !p.length, p.slice(0, 3));
console.log(bad ? `${bad} FAILED` : 'all passed'); await browser.close(); if (bad) process.exit(1);
