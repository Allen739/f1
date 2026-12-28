// Drive with the robot and take pictures at chosen moments: node tests/browser/shots.mjs outDir gl|gpu [query] "name@seconds[:view][:key]" ...
import { open, URL_BASE } from './look.mjs';
const [, , out, kind, query, ...jobs] = process.argv, { browser, page, problems } = await open(kind); await page.goto(URL_BASE + '?fixed&' + query);
await page.waitForFunction(() => document.title === 'Aftergrid' && window.saltline?.state.loadMs > 0, null, { timeout: 50000 }).catch(() => problems.push('TIMEOUT')); console.log(JSON.stringify(await page.evaluate(() => window.saltline.summary())));
let t = 0; for (const j of jobs) {
  const [name, rest] = j.split('@'), [sec, view] = rest.split(':');
  if (+sec > 0) { if (t === 0) { await page.keyboard.press('Enter'); await page.evaluate(() => { window.saltline.state.auto = true; }); } await page.evaluate(([d, v]) => { const g = window.saltline; if (v) { g.settings.view = g.rig.view = v; g.rig.cut(); } g.skip(d); }, [+sec - t, view]); t = +sec; await page.waitForTimeout(120); await page.evaluate(() => window.saltline.frame(0)); }
  await page.screenshot({ path: `${out}/${name}.png` }); const s = await page.evaluate(() => window.saltline.summary()); console.log(name, `${s.at} m, ${s.kmh} km/h, lap ${s.lap + 1} [${s.laps}], ${s.draws} draws, ${s.tris} tris`);
}
console.log([...new Set(problems)].filter((p) => !/No available adapters|WebGL2 backend/.test(p)).slice(0, 5).join('\n') || 'no errors'); await browser.close();
