// Compare settings in one browser session: scene and ink cost at several render scales, and with parts of the shaders off.
import { open, URL_BASE } from './look.mjs';
const kind = process.argv[2] ?? 'gl', queries = process.argv.slice(3), { browser, page, problems } = await open(kind);
for (const q of queries) { await page.goto(URL_BASE + '?' + q); await page.waitForFunction(() => document.title === 'ready', null, { timeout: 40000 });
  console.log(kind, q.padEnd(26), JSON.stringify(await page.evaluate(async () => { const s = window.stage, r = s.renderer, t = async (at, f) => { window.shot(at); return (await window.batch(f, 20, 3))[0]; }, scene = () => { r.setRenderTarget(s.target); r.clear(); r.render(s.scene, s.camera); };
    return { fishmarket: await t(2400, scene), quay: await t(60, scene), town: await t(1400, scene), ink: await t(60, () => s.ink.render(r)) }; })), problems.filter((p) => !/adapters|WebGL2 backend/.test(p)).slice(0, 1).join(''));
}
await browser.close();
