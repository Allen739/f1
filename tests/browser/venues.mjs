// Loads each circuit in turn, looks around it from every viewpoint, then races there in the dry and in the rain.
//   node tests/browser/venues.mjs [gl|gpu]
import { VENUES } from '../../src/track/venues.ts';
import { openGame } from '../../tools/lib/browser.mjs';
import { checklist } from '../support/checks.mjs';

const { browser, page, problems } = await openGame(process.argv[2], '1280x720');
const { ok, finish } = checklist('Circuits');
const summary = () => page.evaluate(() => window.aftergrid.summary());

for (const { id, name } of VENUES) {
  await page.evaluate((venue) => {
    const game = window.aftergrid;
    game.use('home', 0);
    game.use('go:look', 0);
    game.use(`pick:${venue}`, 0);
  }, id);
  await page.waitForFunction(
    (venue) => {
      const game = window.aftergrid;
      return game?.menu.showing === 'look' && game.session.circuit.venue.id === venue;
    },
    id,
    { timeout: 120_000 },
  );
  const views = [];
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(500);
    views.push(await page.locator('.menu h1, .menu h2').first().textContent());
    await page.keyboard.press('ArrowRight');
  }
  ok(`${name}: four different viewpoints`, new Set(views).size === 4, views);

  for (const weather of ['Dry', 'Wet']) {
    await page.evaluate(async (now) => {
      const game = window.aftergrid;
      game.settings.weather = now;
      await game.start('race', false);
      game.state.auto = true;
      game.skip(20);
    }, weather);
    const now = await summary();
    ok(`${name}: twenty seconds of racing, ${weather.toLowerCase()}`, now.venue === id && now.kmh > 40, now);
    ok(
      `${name}: the road is ${weather.toLowerCase()}`,
      weather === 'Wet' ? now.wet > 0.5 : now.wet === 0,
      now.wet,
    );
    await page.evaluate(() => (window.aftergrid.state.auto = false));
  }
}

await finish(browser, problems);
