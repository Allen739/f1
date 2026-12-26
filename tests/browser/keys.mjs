// Drives with real key presses: on or off only, decided from what a person would see `delay` seconds ago. node tests/browser/keys.mjs gl delay pace laps aids(1|0)
import { open, URL_BASE } from './look.mjs';
const runs = process.argv.slice(3).map((r) => r.split(',').map(Number)), { browser, page, problems } = await open(process.argv[2], '640x360'); await page.goto(URL_BASE + '?fixed'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0, null, { timeout: 50000 });
await page.keyboard.press('Enter');
for (const [delay, pace, laps, aids] of runs) console.log(`reaction ${delay}s, pace ${pace}, help ${aids ? 'on' : 'off'}:`, JSON.stringify(await page.evaluate(([delay, pace, laps, aids]) => {
  const g = window.saltline, s = g.session, held = {}, key = (code, on) => { if (!!held[code] === on) return; held[code] = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true })); };
  g.act('restart'); s.laps.length = 0; s.best = null; g.state.manual = true; s.aids = { steering: !!aids, traction: !!aids, abs: !!aids, autoGears: true }; s.sparOn = false; s.pilot.pace = pace; const queue = []; let hits = 0, hard = 0, wasHit = 0, spins = 0, slip = 0; const where = [];
  for (let f = 0; f < 60 * 400 && s.laps.length < laps; f++) {
    const o = s.pilot.drive(s.player, 1 / 60); queue.push({ ...o }); const w = queue.length > delay * 60 ? queue.shift() : null; if (w && s.phase === 'drive') { const now = g.input().steer, d = w.steer - now; key('ArrowLeft', w.steer > 0.12 && d > -0.1); key('ArrowRight', w.steer < -0.12 && d < 0.1); key('ArrowUp', w.throttle > 0.4); key('ArrowDown', w.brake > 0.3); }
    g.frame(1 / 60, false); const p = s.player; if (p.hit.wall > 0.5 && f - wasHit > 30) { hits++; wasHit = f; where.push(`${Math.round(p.centre.s)}m ${Math.round(p.kmh)}km/h`); if (p.hit.wall > 5) hard++; } slip = Math.max(slip, p.speed > 8 ? Math.abs(Math.atan2(p.vy, Math.abs(p.vx))) * 57.3 : 0); if (p.speed > 5 && p.vx < 0) spins++;
  }
  for (const k of Object.keys(held)) key(k, false); return { laps: s.laps.map((l) => +l.time.toFixed(2)), hits, hard, slip: Math.round(slip), spins, top: Math.round(s.top), where: where.slice(0, 6) };
}, [delay, pace, laps, aids])));
console.log(problems.filter((p) => !/No available|WebGL2 backend/.test(p)).slice(0, 2).join('\n') || 'no errors'); await browser.close();
