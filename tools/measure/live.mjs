// Real-time drive in Chrome at the display's own pace: node tools/measure/live.mjs gl|gpu seconds [query]. Reports frame times and how the render scale moved.
import { open, URL_BASE } from '../lib/browser.mjs';
const [, , kind, secs = '20', query = ''] = process.argv,
  { browser, page, problems } = await open(kind);
await page.goto(URL_BASE + '?' + query);
await page.waitForFunction(() => window.aftergrid?.state.loadMs > 0, null, { timeout: 50000 });
await page.evaluate(
  async (s) => {
    const g = window.aftergrid;
    await g.start('race', false);
    g.state.auto = true;
    g.skip(s);
    g.state.manual = false;
  },
  +(new URLSearchParams(query).get('skip') ?? 5),
);
await page.waitForTimeout(1500);
await page.evaluate(() => {
  window.aftergrid.state.times.length = 0;
  window.aftergrid.state.log = true;
});
await page.waitForTimeout(+secs * 1000);
const r = await page.evaluate(() => {
  const t = window.aftergrid.state.times.slice().sort((a, b) => a - b),
    q = (p) => +t[Math.floor((t.length - 1) * p)].toFixed(1);
  return {
    frames: t.length,
    fps: +(1000 / (t.reduce((a, b) => a + b, 0) / t.length)).toFixed(1),
    median: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    worst: q(1),
    late: t.filter((x) => x > 25).length,
    ...window.aftergrid.summary(),
  };
});
console.log(
  kind,
  query,
  JSON.stringify(r),
  problems
    .filter((p) => !/No available|WebGL2 backend/.test(p))
    .slice(0, 2)
    .join('\n'),
);
await browser.close();
