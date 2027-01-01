// Where a frame's time goes, pass by pass: node tools/measure/passes.mjs gl|gpu [seconds into the lap] [venue] [light]
import { openGame } from '../lib/browser.mjs';
const [, , kind = 'gl', at = '64', venue = 'port-maren', light = 'Cycle'] = process.argv,
  { browser, page } = await openGame(kind, undefined, `venue=${venue}&quality=high`);
await page.evaluate((light) => {
  aftergrid.settings.light = light;
  return aftergrid.start('race', false);
}, light);
console.log(
  kind,
  `${at}s`,
  JSON.stringify(
    await page.evaluate(async (at) => {
      const g = window.aftergrid,
        s = g.stage,
        r = s.renderer;
      g.state.auto = true;
      g.skip(at);
      // Finish with a full set of casters. The last frame of the drive may have drawn just one share.
      s.refreshShadows();
      g.frame(0);
      await g.finish();
      const time = async (f, n = 24, rounds = 3) => {
        let best = 1e9;
        for (let k = 0; k < rounds; k++) {
          const t = performance.now();
          for (let i = 0; i < n; i++) {
            f(i);
            if (i % 4 === 3)
              await new Promise((q) => {
                const c = new MessageChannel();
                c.port1.onmessage = q;
                c.port2.postMessage(0);
              });
          }
          await g.finish();
          best = Math.min(best, (performance.now() - t) / n);
        }
        return +best.toFixed(1);
      };
      const scene = () => {
          r.setRenderTarget(s.target);
          r.render(s.scene, s.camera);
        },
        out = {
          backend: s.backend,
          size: [s.target.width, s.target.height],
          frame: await time(() => g.frame(0)),
          ink: await time(() => s.ink.render(r)),
          scene: await time(scene),
        };
      out.carShadow = await time(() => {
        r.setRenderTarget(s.carMap);
        r.render(s.carCasters, s.carCam);
      });
      out.cityShadow = await time(() => {
        r.setRenderTarget(s.sunMaps[1 - s.front]);
        r.render(s.casters, s.sunCam);
      });
      const without = {};
      for (const m of [
        'plain',
        'facade',
        'sign',
        'road',
        'apron',
        'fence',
        'leaf',
        'car',
        'crowd',
        'sky',
        'sea',
      ].filter((m) => s.materials[m])) {
        const mat = s.materials[m];
        const full = await time(scene, 16, 2);
        mat.visible = false;
        without[m] = +(full - (await time(scene, 16, 2))).toFixed(1);
        mat.visible = true;
      }
      return { ...out, savedWithout: without };
    }, +at),
  ),
);
await browser.close();
