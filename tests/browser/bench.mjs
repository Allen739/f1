// Frame time with the card forced to finish every frame: node tests/browser/bench.mjs gl|gpu [query]
import { open, URL_BASE } from './look.mjs';
const [, , kind, query = ''] = process.argv, { browser, page, problems } = await open(kind); await page.goto(URL_BASE + '?' + query); await page.waitForFunction(() => document.title === 'ready', null, { timeout: 50000 });
const spots = [['quay', 0, 400], ['headland', 900, 1000], ['old town', 1250, 1500], ['terraces', 1900, 2200], ['fishmarket', 2350, 2600], ['grandstand', 3000, 3200]];
for (const [n, a, b] of spots) { const [ms, cpu, draws, tris] = await page.evaluate(async ([a, b]) => { const r = await window.batch((i) => window.shot(a + ((i * 3) % (b - a)))), q = window.stage.renderer.info.render; return [...r, q.drawCalls, q.triangles]; }, [a, b]); console.log(kind, n.padEnd(11), `${ms} ms a frame, ${cpu} ms of it processor, ${draws} draws, ${tris} triangles`); }
if (problems.length) console.log(problems.slice(0, 2)); await browser.close();
