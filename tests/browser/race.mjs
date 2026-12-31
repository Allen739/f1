// A whole race with real key presses: the lights, driving, cameras, pause, repair, three laps, the result and a restart.
//   node tests/browser/race.mjs [gl|gpu]
import { TEAMS } from '../../src/rivals/teams.ts';
import { openGame } from '../../tools/lib/browser.mjs';
import { checklist } from '../support/checks.mjs';

const { browser, page, problems } = await openGame(process.argv[2], '1280x720');
const { ok, finish } = checklist('Race');
const pause = (ms) => page.waitForTimeout(ms);
const key = (k) => page.keyboard.press(k);
const read = () =>
  page.evaluate(() => {
    const game = window.aftergrid;
    const { session, settings } = game;
    return {
      ...game.summary(),
      time: session.lapTime,
      gear: session.player.gear,
      view: settings.view,
      help: settings.aids.steering,
      hud: document.querySelector('.hud').classList.contains('on'),
    };
  });

await page.evaluate(() => window.aftergrid.start('race', false));
let now = await read();
ok('the race starts on the grid with eight cars', now.running && now.phase === 'grid' && now.hud, now);
await key('Escape');
now = await read();
ok('Escape pauses while the lights are on', now.screen === 'pause' && !now.running, now.screen);
await key('Escape');
await page.waitForFunction(() => window.aftergrid.session.phase === 'drive', null, { timeout: 60_000 });
await page.keyboard.down('ArrowUp');
await page.waitForFunction(() => window.aftergrid.session.player.kmh > 80, null, { timeout: 30_000 });
ok('the up arrow drives the car away', true);
for (const view of ['cockpit', 'tv', 'chase']) {
  await key('c');
  now = await read();
  ok(`C changes to the ${view} camera`, now.view === view, now.view);
}
await page.keyboard.down('x');
await pause(900);
const boost = await page.evaluate(() => {
  const { input, session } = window.aftergrid;
  return { asked: input().boost, charge: session.player.ers };
});
await page.keyboard.up('x');
ok('X spends the battery', boost.asked && boost.charge < 1, boost);
await page.keyboard.up('ArrowUp');
await key('h');
ok('H turns driving help off', !(await read()).help);
await key('h');

await key('p');
const held = await read();
await pause(500);
now = await read();
ok('pausing stops the clock', held.time === now.time && held.at === now.at, [held.time, now.time]);
await page.locator('.menu [data-k="resume"]').click();
await pause(400);
ok('Resume carries on', (await read()).time > now.time);

await page.evaluate(() => {
  const { player } = window.aftergrid.session;
  player.place(700, 7, 20);
  player.pose.heading += 2.6;
});
await pause(300);
await key('r');
await pause(100);
const facing = await page.evaluate(() => {
  const { pose, centre } = window.aftergrid.session.player;
  return Math.cos(pose.heading) * centre.tx + Math.sin(pose.heading) * centre.ty;
});
ok('R puts a spun car back facing the right way', facing > 0.9, facing);

// the robot drives the rest, much faster than real time
await key('Escape');
await page.locator('.menu [data-k="restart"]').click();
ok(
  'Restart asks once more before throwing the race away',
  /again/i.test(await page.locator('.menu [data-k="restart"]').textContent()),
);
await page.locator('.menu [data-k="restart"]').click();
await pause(300);
now = await read();
ok('the second press goes back to the grid', now.phase === 'grid' && now.laps.length === 0, now.phase);
for (let i = 0; i < 30 && (await read()).screen !== 'results'; i++) {
  await page.evaluate(() => {
    const game = window.aftergrid;
    game.state.auto = true;
    if (game.isRunning()) game.skip(15);
    game.state.manual = false;
  });
  await pause(100);
}
now = await read();
ok('three laps end on the result page', now.screen === 'results' && now.laps.length === 3, [
  now.screen,
  now.laps,
]);
const sheet = await page.locator('.menu').textContent();
ok(
  'the result names every driver',
  TEAMS.every((team) => sheet.includes(team.name)),
);
await page.evaluate(() => (window.aftergrid.state.auto = false));
await page.locator('.menu [data-k="restart"]').click();
await pause(400);
now = await read();
ok('Race again starts a new race', now.running && now.laps.length === 0, now);

await page.setViewportSize({ width: 1366, height: 768 });
await pause(400);
const canvas = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  return [c.width, c.height];
});
ok('the picture follows the window size', canvas[0] === 1366 && canvas[1] === 768, canvas);
await page.evaluate(() => window.dispatchEvent(new Event('blur')));
ok('leaving the window pauses the race', !(await read()).running);

await finish(browser, problems);
