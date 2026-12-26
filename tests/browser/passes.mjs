// Where a frame's time goes, pass by pass: node tests/browser/passes.mjs gl|gpu [seconds into the lap]
import { open, URL_BASE } from './look.mjs';
const [, , kind, at = '64'] = process.argv, { browser, page } = await open(kind); await page.goto(URL_BASE + '?fixed'); await page.waitForFunction(() => window.saltline?.state.loadMs > 0, null, { timeout: 50000 }); await page.keyboard.press('Enter');
console.log(kind, `${at}s`, JSON.stringify(await page.evaluate(async (at) => {
  const g = window.saltline, s = g.stage, r = s.renderer; g.state.auto = true; g.skip(at); await g.finish();
  const time = async (f, n = 24, rounds = 3) => { let best = 1e9; for (let k = 0; k < rounds; k++) { const t = performance.now(); for (let i = 0; i < n; i++) { f(i); if (i % 4 === 3) await new Promise((q) => { const c = new MessageChannel(); c.port1.onmessage = q; c.port2.postMessage(0); }); } await g.finish(); best = Math.min(best, (performance.now() - t) / n); } return +best.toFixed(1); };
  const scene = () => { r.setRenderTarget(s.target); r.clear(); r.render(s.scene, s.camera); }, out = { frame: await time(() => g.frame(0)), ink: await time(() => s.ink.render(r)), scene: await time(scene) };
  out.carShadow = await time(() => { r.setRenderTarget(s.carMap); r.clear(); r.render(s.carCasters, s.carCam); }); out.cityShadow = await time(() => { r.setRenderTarget(s.sunMap); r.clear(); r.render(s.casters, s.sunCam); });
  const without = {}; for (const m of ['plain', 'facade', 'sign', 'road', 'car', 'crowd', 'sky', 'sea']) { const mat = s.materials[m]; mat.visible = false; without[m] = +(out.scene - await time(scene, 24, 2)).toFixed(1); mat.visible = true; } return { ...out, savedWithout: without };
}, +at))); await browser.close();
