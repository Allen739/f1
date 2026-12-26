// Provoke each effect and photograph it: node tests/browser/fx.mjs outDir gl|gpu
import { open, URL_BASE } from './look.mjs';
const [, , out, kind] = process.argv, { browser, page, problems } = await open(kind); await page.goto(URL_BASE + '?fixed'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0, null, { timeout: 50000 }); await page.keyboard.press('Enter');
await page.evaluate(() => { const g = window.saltline; g.state.manual = true; g.session.sparOn = false; g.skip(4); window.put = (s, off, v, aids) => { g.session.player.place(s, off, v / 3.6); g.session.aids = { steering: aids, traction: aids, abs: aids, autoGears: true }; g.rig.cut(); }; window.hold = (keys, secs) => { for (const c of keys) dispatchEvent(new KeyboardEvent('keydown', { code: c })); for (let t = 0; t < secs; t += 1 / 60) g.frame(1 / 60); for (const c of keys) dispatchEvent(new KeyboardEvent('keyup', { code: c })); }; });
const scene = async (name, f, arg) => { await page.evaluate(f, arg); await page.waitForTimeout(60); await page.evaluate(() => window.saltline.frame(0)); await page.screenshot({ path: `${out}/${name}.png` }); };
await scene('lockup', () => { put(250, 1, 240, false); hold(['ArrowDown'], 0.62); });
await scene('slide', () => { put(1240, 2, 105, false); hold(['ArrowUp', 'ArrowRight'], 1.05); });
await scene('scrape', () => { put(120, -5, 200, true); window.saltline.session.player.pose.heading -= 0.16; hold(['ArrowUp', 'ArrowRight'], 0.75); });
await scene('flatout', () => { put(20, 1, 322, true); hold(['ArrowUp'], 0.6); });
await scene('tow', () => { const g = window.saltline; g.session.sparOn = true; put(60, 0.5, 290, true); g.session.spar.place(75, 0.5, 290 / 3.6); hold(['ArrowUp'], 0.5); });
await scene('marks', () => { const g = window.saltline; g.session.sparOn = false; put(2900, 0, 230, false); hold(['ArrowDown'], 1.6); g.rig.view = 'tv'; g.rig.cut(); hold([], 0.1); });
console.log(problems.filter((p) => !/No available|WebGL2 backend/.test(p)).slice(0, 3).join('\n') || 'no errors'); await browser.close();
