// What a frame costs, corrected for how fast the graphics chip was allowed to run.
//   node tools/measure/frame.mjs [venue] [light] [gl|gpu] [size]
// A busy laptop holds the chip back, so raw milliseconds say as much about the other programs as about the game. On AMD
// under Linux the real clock can be read while the frames are drawn; `full` is the same work at the chip's top speed.
// Shadows are timed apart because they are redrawn every 20 metres: they show up as a hitch, not in the average.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { open, URL_BASE } from '../lib/browser.mjs';

const [venue = 'port-maren', light = 'Day', api = 'gl', size = '1920x1080'] = process.argv.slice(2);
const DRM = '/sys/class/drm';
const card = (existsSync(DRM) ? readdirSync(DRM) : [])
  .filter((n) => /^card\d+$/.test(n))
  .map((n) => `${DRM}/${n}/device`)
  .find((d) => existsSync(`${d}/pp_dpm_sclk`));
const top = card
  ? Math.max(...[...readFileSync(`${card}/pp_dpm_sclk`, 'utf8').matchAll(/(\d+)Mhz/gi)].map((m) => +m[1]))
  : 0;
const probe = card
    ? readdirSync(`${card}/hwmon`)
        .map((h) => `${card}/hwmon/${h}/freq1_input`)
        .find(existsSync)
    : null,
  clock = () => (probe ? +readFileSync(probe, 'utf8') / 1e6 : 0);

const { browser, page } = await open(api, size);
await page.goto(URL_BASE + `?${api === 'gl' ? 'gl&' : ''}fixed&venue=${venue}`);
await page.waitForFunction(() => window.aftergrid?.menu?.showing === 'home', null, { timeout: 60000 });
await page.evaluate(async (light) => {
  window.aftergrid.settings.light = light;
  await window.aftergrid.start('race', false);
  window.aftergrid.state.auto = true;
}, light);

const rows = [];
for (let k = 0; k < 7; k++) {
  await page.evaluate(
    async (s) => {
      window.aftergrid.skip(s);
      window.aftergrid.frame(0);
      await window.aftergrid.finish();
    },
    k ? 9 : 4,
  );
  const seen = [],
    timer = probe ? setInterval(() => seen.push(clock()), 40) : null;
  const [frame, shadow, shapes] = await page.evaluate(async () => {
    const g = window.aftergrid,
      s = g.stage,
      breathe = () =>
        new Promise((q) => {
          const c = new MessageChannel();
          c.port1.onmessage = q;
          c.port2.postMessage(0);
        });
    const time = async (n, before) => {
      const t = performance.now();
      for (let i = 0; i < n; i++) {
        before?.();
        g.frame(0);
        if (i % 3 === 2) await breathe();
      }
      await g.finish();
      return (performance.now() - t) / n;
    };
    await time(6);
    const a = [],
      b = [];
    for (let q = 0; q < 3; q++) {
      a.push(await time(10));
      b.push(await time(5, () => s.refreshShadows()));
    }
    const mid = (l) => l.sort((x, y) => x - y)[1];
    return [mid(a), mid(b), s.renderer.info.render.triangles];
  });
  if (timer) clearInterval(timer);
  const mhz = seen.length ? seen.reduce((x, y) => x + y, 0) / seen.length : 0;
  rows.push({ frame, shadow: shadow - frame, shapes, mhz });
}
await browser.close();
const mean = (f) => rows.reduce((t, r) => t + f(r), 0) / rows.length,
  one = (x) => x.toFixed(1),
  full = (ms, r) => (top && r.mhz ? (ms * r.mhz) / top : ms);
console.log(`${venue}, ${light}, ${api}, ${size}`);
for (const r of rows)
  console.log(
    `  ${one(r.frame).padStart(5)} ms at ${r.mhz.toFixed(0)} MHz, ${one(full(r.frame, r)).padStart(5)} ms at full speed; shadows add ${one(full(r.shadow, r))} ms; ${(r.shapes / 1000).toFixed(0)}k shapes`,
  );
console.log(
  `  average ${one(mean((r) => r.frame))} ms, ${one(mean((r) => full(r.frame, r)))} ms at ${top || 'unknown'} MHz; worst ${one(Math.max(...rows.map((r) => full(r.frame, r))))} ms`,
);
