// Photographs the real car from straight above, in every team's colours and every paint, for the menus: node tools/make/cars.mjs [outdir]
// Needs the dev server (npm run dev) and Chrome. Run it again whenever the car model, the paint shader or the colours change.
// The options screen is open while it works: that is where the driver is sitting in the car. The scene keeps each pixel's distance in alpha and cars write 0 there, so alpha turned round is a clean cut-out.
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, URL_BASE } from '../lib/browser.mjs';

const out = process.argv[2] ?? new URL('../../public/cars/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const { browser, page, problems } = await open('gl', '1280x720');
await page.goto(`${URL_BASE}?gl&fixed&quality=high&venue=pinar-airfield`);
await page.waitForFunction(() => window.aftergrid?.menu?.showing === 'home', null, { timeout: 60000 });
const shots = await page.evaluate(async () => {
  const { PAINTS } = await import('/src/race/paints.ts'),
    g = window.aftergrid,
    s = g.stage,
    r = s.renderer,
    W = 1560,
    H = 640,
    UP = 160,
    TALL = 2.54,
    MID = 0.2;
  g.state.manual = true;
  g.settings.light = 'Day';
  g.use('go:options', 0);
  const list = [];
  const still = new Float64Array(8),
    pose = (team) => ({
      x: 0,
      y: 90,
      z: 0,
      heading: 0,
      pitch: 0,
      roll: 0,
      steer: 0,
      spin: new Float64Array(4).fill(0.2),
      lift: new Float64Array(4),
      team,
      light: 0.25,
      ghost: 0,
      wings: still,
      lost: still,
    });
  const take = async (name, team) => {
    g.frame(0);
    s.setCars([pose(team)]);
    s.driver(null);
    const k = s.camera;
    k.position.set(MID, 90 + UP, 0);
    k.up.set(0, 0, -1);
    k.lookAt(MID, 90, 0);
    k.fov = (2 * Math.atan(TALL / 2 / UP) * 180) / Math.PI;
    k.near = 100;
    k.far = 400;
    k.updateProjectionMatrix();
    s.resize(W, H, 1);
    k.aspect = W / H;
    k.updateProjectionMatrix();
    const at = k.position.clone().set(0, 90, 0),
      ahead = at.clone().set(1, 0, 0);
    s.refreshShadows();
    s.render(at, ahead);
    const was = [];
    s.scene.traverse((o) => {
      if (o.isMesh && o.material !== s.materials.car && o.material !== s.materials.carShape) {
        was.push([o, o.visible]);
        o.visible = false;
      }
    });
    k.lookAt(MID, 90, 0);
    r.setRenderTarget(s.target);
    r.setClearColor(0, 1);
    r.clear();
    r.render(s.scene, k);
    const w = s.target.width,
      h = s.target.height,
      px = await r.readRenderTargetPixelsAsync(s.target, 0, 0, w, h);
    was.forEach(([o, v]) => {
      o.visible = v;
    });
    const big = new OffscreenCanvas(w, h),
      c = big.getContext('2d'),
      img = c.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = ((h - 1 - y) * w + x) * 4,
          b = (y * w + x) * 4,
          cover = 1 - px[a + 3] / 255;
        for (let q = 0; q < 3; q++) {
          const v = cover > 0.01 ? Math.min(1, px[a + q] / 255 / cover) : 0;
          img.data[b + q] = 255 * Math.min(1, v + (v * v * (3 - 2 * v) - v) * 0.3);
        }
        img.data[b + 3] = cover * 255;
      }
    c.putImageData(img, 0, 0);
    const small = new OffscreenCanvas(700, 287),
      d = small.getContext('2d');
    d.imageSmoothingQuality = 'high';
    d.drawImage(big, 0, 0, 700, 287);
    const blob = await small.convertToBlob({ type: 'image/webp', quality: 0.8 }),
      bytes = new Uint8Array(await blob.arrayBuffer());
    let text = '';
    for (const b of bytes) text += String.fromCharCode(b);
    list.push([name, btoa(text)]);
  };
  for (const p of PAINTS) {
    g.setCareer({ ...g.career(), paint: p.id });
    g.frame(0);
    await take(`paint-${p.id}`, 0);
  }
  for (let t = 1; t < 8; t++) await take(`team-${t}`, t);
  return list;
});
await browser.close();
let total = 0;
for (const [name, data] of shots) {
  const b = Buffer.from(data, 'base64');
  total += b.length;
  writeFileSync(`${out}/${name}.webp`, b);
}
console.log(`${shots.length} pictures, ${(total / 1024).toFixed(0)} kB`, problems.join('\n'));
