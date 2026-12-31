// Takes the pictures used in the README and the docs, from the real game.
//   node tools/make/screenshots.mjs [name ...]        for example: node tools/make/screenshots.mjs home rain
// Needs the dev server (npm run dev) and Chrome. With no names it takes them all.
import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from '../lib/browser.mjs';

const OUT = new URL('../../docs/images/', import.meta.url).pathname;
const SIZE = '1600x900';

/** A driver three rounds into the first season, so the menus have something to show. */
const CAREER = {
  races: 3,
  wins: 1,
  podiums: 2,
  bestPlace: 1,
  credits: 2950,
  round: 3,
  finishes: [4, 1, 3],
  points: [52, 50, 38, 44, 21, 30, 14, 8],
  upgrades: { power: 2, aero: 1, grip: 1, battery: 0, armour: 1 },
};

/** `drive` is how many seconds the robot races before the picture; `menu` is what to press instead. */
const PICTURES = {
  home: { venue: 'port-maren', menu: [] },
  season: { venue: 'port-maren', menu: ['go:season'] },
  circuit: { venue: 'port-maren', menu: ['go:race'] },
  setup: { venue: 'port-maren', menu: ['go:race', 'pick:port-maren'] },
  garage: { venue: 'port-maren', menu: ['go:garage'], focus: 'buy:aero' },
  race: { venue: 'port-maren', light: 'Day', drive: 47 },
  pause: { venue: 'port-maren', light: 'Day', drive: 47, damage: true, pause: true },
  rain: { venue: 'port-maren', light: 'Night', weather: 'Wet', drive: 24 },
  night: { venue: 'estadio-sol', light: 'Night', drive: 30, view: 'tv' },
  cockpit: { venue: 'pinar-airfield', light: 'Sunset', drive: 16, view: 'cockpit' },
  phone: { venue: 'port-maren', light: 'Day', drive: 47, size: '844x390', touch: true },
};

const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PICTURES);
mkdirSync(OUT, { recursive: true });

for (const name of wanted) {
  const shot = PICTURES[name];
  if (!shot) throw new Error(`No picture called ${name}. There are: ${Object.keys(PICTURES).join(', ')}`);
  const context = shot.touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {};
  const query = `venue=${shot.venue}&quality=high${shot.touch ? '&touch' : ''}`;
  const { browser, page, problems } = await openGame('gl', shot.size ?? SIZE, query, { context });
  await page.evaluate((career) => {
    const game = window.aftergrid;
    game.setCareer({ ...game.career(), ...career });
  }, CAREER);

  if (shot.menu) {
    for (const key of shot.menu) {
      await page.evaluate((k) => window.aftergrid.use(k, 0), key);
      await page.waitForTimeout(500);
    }
    if (shot.focus) await page.locator(`.menu [data-k="${shot.focus}"]`).focus();
    await page.waitForTimeout(1800);
  } else {
    await page.evaluate(async (s) => {
      const game = window.aftergrid;
      Object.assign(game.settings, { light: s.light, weather: s.weather ?? 'Dry', view: s.view ?? 'chase' });
      await game.start('race', false);
      game.rig.view = game.settings.view;
      game.state.auto = true;
      game.skip(s.drive);
      if (s.damage) {
        game.session.player.wings[0] = 0.35;
        game.session.player.engine = 0.18;
        game.frame(1 / 60);
      }
      document.querySelectorAll('.toast').forEach((toast) => toast.remove());
      if (s.pause) game.act('pause');
    }, shot);
    await page.waitForTimeout(700);
  }

  // Chrome takes the screenshot as PNG; a blank page turns it into a much smaller WebP
  const png = (await page.screenshot()).toString('base64');
  const blank = await browser.newPage();
  const webp = await blank.evaluate(async (data) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${data}`;
    await picture.decode();
    const canvas = Object.assign(document.createElement('canvas'), {
      width: picture.width,
      height: picture.height,
    });
    canvas.getContext('2d').drawImage(picture, 0, 0);
    return canvas.toDataURL('image/webp', 0.86).split(',')[1];
  }, png);
  writeFileSync(`${OUT}${name}.webp`, Buffer.from(webp, 'base64'));
  console.log(`${name}.webp  ${(webp.length * 0.00073).toFixed(0)} kB  ${problems.join(' ')}`);
  await browser.close();
}
