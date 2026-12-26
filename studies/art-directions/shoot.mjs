// Usage: node shoot.mjs outDir "style=1&time=golden&shot=chase" ...   Uses the installed Chrome on the real GPU.
import { chromium } from 'playwright-core';
const [, , out, ...jobs] = process.argv, bench = process.env.BENCH === '1';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl-egl', '--ozone-platform=headless', '--disable-gpu-sandbox'].filter((a) => !process.env.NOFLAGS) });
const one = async (j) => {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }), errs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 900)); }); p.on('pageerror', (e) => errs.push(String(e).slice(0, 600)));
  const t = Date.now(); await p.goto('http://localhost:5188/?' + j); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 45000 }).catch(() => errs.push('TIMEOUT'));
  const info = await p.evaluate((n) => { const s = window.study; return s && { gpu: s.gpu, tris: s.tris, calls: s.calls, err: s.error, car: s.carTris, bench: n ? s.bench() : undefined }; }, bench);
  const name = j.replace(/[&=]/g, '-').replace(/style-|time-|shot-/g, ''); await p.screenshot({ path: `${out}/${name}.png` }); console.log(name, Date.now() - t + 'ms', JSON.stringify(info), errs.slice(0, 3).join('\n')); await p.close();
};
// two at a time for pictures, strictly one at a time when timing
const queue = [...jobs]; await Promise.all(Array.from({ length: bench ? 1 : 2 }, async () => { while (queue.length) await one(queue.shift()); }));
await b.close();
