// Screenshots from the installed Chrome on the real graphics card.
// node tests/browser/look.mjs outDir gl|gpu "name?query" ...    (size with SIZE=1366x768)
import { chromium } from 'playwright-core';
export const FLAGS = {
  gl: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl-egl', '--ozone-platform=headless', '--disable-gpu-sandbox'],
  gpu: ['--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--ozone-platform=headless', '--use-angle=vulkan', '--enable-features=Vulkan'],
};
export const URL_BASE = process.env.URL_BASE ?? 'http://localhost:5180/';
export async function open(kind, size = process.env.SIZE ?? '1920x1080', extra = []) {
  const [width, height] = size.split('x').map(Number), browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...FLAGS[kind], ...extra] });
  const page = await browser.newPage({ viewport: { width, height } }), problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text().slice(0, 1500)); }); page.on('pageerror', (e) => problems.push('PAGE ' + String(e.stack ?? e).slice(0, 900)));
  return { browser, page, problems };
}
if (process.argv[1]?.endsWith('look.mjs')) {
  const [, , out, kind, ...jobs] = process.argv;
  const { browser, page, problems } = await open(kind);
  for (const j of jobs) {
    const [name, query = ''] = j.split('?'); await page.goto(URL_BASE + '?' + query);
    await page.waitForFunction(() => document.title === 'ready', null, { timeout: 50000 }).catch(() => problems.push('TIMEOUT'));
    console.log(name, JSON.stringify(await page.evaluate(() => window.info))); await page.screenshot({ path: `${out}/${name}.png` });
    console.log([...new Set(problems.splice(0))].slice(0, 4).join('\n'));
  }
  await browser.close();
}
