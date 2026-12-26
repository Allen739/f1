// Where the time goes, pass by pass: node tests/browser/passes.mjs gl|gpu [query] [distance]
import { open, URL_BASE } from './look.mjs';
const [, , kind, query = '', at = '2400'] = process.argv, { browser, page } = await open(kind); await page.goto(URL_BASE + '?' + query); await page.waitForFunction(() => document.title === 'ready', null, { timeout: 50000 });
console.log(kind, query, JSON.stringify(await page.evaluate(async (at) => {
  const s = window.stage, r = s.renderer, time = async (f, n = 24) => (await window.batch(f, n, 3))[0]; window.shot(at);
  const out = { all: await time(() => window.shot(at)), ink: await time(() => s.ink.render(r)) };
  out.scene = await time(() => { r.setRenderTarget(s.target); r.clear(); r.render(s.scene, s.camera); });
  out.clear = await time(() => { r.setRenderTarget(s.target); r.clear(); });
  out.carShadow = await time(() => { r.setRenderTarget(s.carMap); r.clear(); r.render(s.carCasters, s.carCam); });
  out.bigShadow = await time(() => { r.setRenderTarget(s.sunMap); r.clear(); r.render(s.casters, s.sunCam); });
  const parts = {}; for (const m of ['plain', 'facade', 'sign', 'road', 'flag', 'car', 'crowd', 'sky', 'sea']) { const mat = s.materials[m]; mat.visible = false; parts[m] = +(out.scene - await time(() => { r.setRenderTarget(s.target); r.clear(); r.render(s.scene, s.camera); }, 16)).toFixed(1); mat.visible = true; }
  return { ...out, savedWithout: parts };
}, +at))); await browser.close();
