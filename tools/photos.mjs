// Takes the circuit photographs used in the menus, with the game's own renderer: node tools/photos.mjs [venue] [outdir]
// Needs the dev server (npm run dev) and Chrome. Each photo parks the field nose to tail at a landmark and frames it.
import { writeFileSync, mkdirSync } from 'node:fs';
import { open, URL_BASE } from '../tests/browser/look.mjs';
/** at: landmark; offset: metres past it for the leading car; cam and look: map x, map y, metres above the road; order: teams front to back. */
export const PHOTOS = {
  'port-maren': { light: 'Day', at: 'Lighthouse Hairpin', offset: 34, gap: 11, cam: [-752, -15, 2.9], look: [-832, -72, 8.5], fov: 56, order: [3, 0, 2, 1, 7, 4] },
  'estadio-sol': { light: 'Night', at: 'East Sweep', offset: -104, gap: 9, back: -9.5, side: 3.2, height: 1.5, ahead: -14, lookSide: 12.5, lookHeight: 2.4, fov: 58, order: [2, 0, 3, 7, 1, 5] },
  'pinar-airfield': { light: 'Sunset', at: 'start', offset: 2, gap: 9, cam: [150, -304.5, 1.7], look: [180, -276, 4.6], fov: 54, order: [3, 0, 1, 2, 4, 7] },
};
const only = process.argv[2], out = process.argv[3] ?? new URL('../public/circuits/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
for (const [venue, shot] of Object.entries(PHOTOS)) {
  if (only && only !== venue) continue;
  const { browser, page, problems } = await open('gl', process.env.SIZE ?? '1920x1080');
  await page.goto(`${URL_BASE}?gl&fixed&venue=${venue}`); await page.waitForFunction(() => window.saltline?.menu?.showing === 'home', null, { timeout: 60000 });
  const url = await page.evaluate(async ({ venue, shot }) => {
    const g = window.saltline; Object.assign(g.settings, { light: shot.light, view: 'chase' }); g.settings.weather = 'Dry'; g.use('go:race', 0); g.use(`pick:${venue}`, 0); await g.start('race', false); g.state.manual = true;
    const s = g.session, c = s.circuit, anchor = (shot.at === 'start' ? 0 : c.names.find((n) => n.name === shot.at).s) + shot.offset, field = [s.player, ...s.rivals];
    field.forEach((car, team) => { const i = shot.order.indexOf(team), at = c.wrap(anchor - (i < 0 ? 400 + team * 12 : i * shot.gap)); car.place(at, Math.max(-5.5, Math.min(5.5, c.at(s.line.off, at) + (i % 2 ? 1.7 : -1.3)))); car.last = structuredClone(car.pose); });
    const p = c.point(c.wrap(anchor), 0), ch = Math.cos(p.heading), sh = Math.sin(p.heading), local = (f, r, h) => [p.x + ch * f + sh * r, p.y + sh * f - ch * r, h];
    const cam = shot.cam ?? local(-shot.back, shot.side, shot.height), look = shot.look ?? local(shot.ahead, shot.lookSide, shot.lookHeight);
    g.state.camera = (k) => { k.position.set(cam[0], p.h + cam[2], -cam[1]); k.up.set(0, 1, 0); k.lookAt(look[0], p.h + look[2], -look[1]); k.fov = shot.fov; k.updateProjectionMatrix(); };
    s.step = () => {}; g.stage.refreshShadows(); for (let i = 0; i < 3; i++) g.frame(1 / 60); return document.querySelector('canvas').toDataURL('image/webp', 0.84);
  }, { venue, shot });
  writeFileSync(`${out}/${venue}.webp`, Buffer.from(url.split(',')[1], 'base64')); console.log(venue, `${(url.length * 0.75 / 1024).toFixed(0)} kB`, problems.join(' ')); await browser.close();
}
