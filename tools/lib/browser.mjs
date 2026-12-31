// Shared by the browser tests and the tools: opens the installed Chrome, without a window, on the real graphics card.
import { chromium } from 'playwright-core';

/** `gl` draws with WebGL 2 and is the default. `gpu` draws with WebGPU, which needs a driver that Chrome trusts. */
export const FLAGS = {
  gl: [
    '--ignore-gpu-blocklist',
    '--enable-gpu',
    '--use-angle=gl-egl',
    '--ozone-platform=headless',
    '--disable-gpu-sandbox',
  ],
  gpu: [
    '--ignore-gpu-blocklist',
    '--enable-unsafe-webgpu',
    '--ozone-platform=headless',
    '--use-angle=vulkan',
    '--enable-features=Vulkan',
  ],
};

/** The dev server. Point it somewhere else with URL_BASE=http://localhost:5181/ to test a finished build. */
export const URL_BASE = process.env.URL_BASE ?? 'http://localhost:5180/';

/** Messages every browser prints that say nothing about the game. */
const NOISE = /No available adapters|WebGL2 backend|GPU stall due to ReadPixels/;

/**
 * Open a browser with one page.
 * @param {'gl' | 'gpu'} kind
 * @param {string} size for example '1366x768'; the SIZE environment variable changes the default
 * @param {{ args?: string[], context?: import('playwright-core').BrowserContextOptions }} more
 */
export async function open(kind = 'gl', size = process.env.SIZE ?? '1920x1080', more = {}) {
  const [width, height] = size.split('x').map(Number);
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [...FLAGS[kind], ...(more.args ?? [])],
  });
  const context = await browser.newContext({ viewport: { width, height }, ...more.context });
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !NOISE.test(m.text()))
      problems.push(m.text().slice(0, 1500));
  });
  page.on('pageerror', (e) => problems.push(`PAGE ${String(e.stack ?? e).slice(0, 900)}`));
  return { browser, context, page, problems };
}

/**
 * Open the game and wait for the main menu. `fixed` keeps the picture at full size instead of following the frame rate.
 * @param {'gl' | 'gpu'} kind
 * @param {string} size
 * @param {string} query extra address parameters, for example 'venue=estadio-sol&quality=high'
 */
export async function openGame(kind = 'gl', size = undefined, query = '', more = {}) {
  const opened = await open(kind, size, more);
  await opened.page.goto(`${URL_BASE}?fixed${kind === 'gl' ? '&gl' : ''}${query ? `&${query}` : ''}`);
  await waitForMenu(opened.page);
  return opened;
}

/** Wait until the main menu is up and the circuit behind it is ready. */
export const waitForMenu = (page) =>
  page.waitForFunction(() => window.aftergrid?.menu?.showing === 'home', null, { timeout: 120_000 });
