// Opens the installed Chrome, without a window, on the real graphics card. SIZE=1366x768 changes the page size.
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
