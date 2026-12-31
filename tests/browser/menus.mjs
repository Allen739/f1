// Works through every menu with a mouse and a keyboard, as a player would.
//   node tests/browser/menus.mjs [gl|gpu]
import { TEAMS } from '../../src/rivals/teams.ts';
import { openGame, waitForMenu } from '../../tools/lib/browser.mjs';
import { checklist } from '../support/checks.mjs';

const { browser, page, problems } = await openGame(process.argv[2], '1366x768');
const { ok, finish } = checklist('Menus');
const pause = (ms) => page.waitForTimeout(ms);
const showing = () => page.evaluate(() => window.aftergrid.menu.showing);
const control = (key) => page.locator(`.menu [data-k="${key}"]`).first();
const text = async (key) => (await control(key).textContent()).trim();
const focused = () => page.evaluate(() => document.activeElement?.dataset?.k ?? null);
const settings = () => page.evaluate(() => structuredClone(window.aftergrid.settings));
const press = async (key, times = 1) => {
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
  await pause(120);
};
const open = async (key) => {
  await control(key).click();
  await pause(300);
};
const home = async () => {
  for (let i = 0; i < 5 && (await showing()) !== 'home'; i++) await press('Escape');
};

ok('the main menu is up and nothing is moving', !(await page.evaluate(() => window.aftergrid.isRunning())));
ok('the first control has the focus', (await focused()) === 'go:season', await focused());
await press('Escape');
ok('Escape on the main menu does nothing', (await showing()) === 'home');

// moving about
await control('go:garage').hover();
await pause(250);
const [cursor, row] = await page.evaluate(() => [
  document.querySelector('.menu .cursor').getBoundingClientRect().top,
  document.querySelector('.menu [data-k="go:garage"]').getBoundingClientRect().top,
]);
ok('the highlight slides to the row under the pointer', Math.abs(cursor - row) < 2, [cursor, row]);
await press('ArrowUp');
ok('the arrow keys carry on from there', (await focused()) === 'go:trial', await focused());

// circuit and race setup
await home();
await open('go:race');
ok('Single race asks for a circuit', (await showing()) === 'circuit');
await press('ArrowDown');
ok('moving the highlight changes the map', /Estadio/.test(await text(await focused())), await focused());
await press('ArrowUp');
await press('Enter');
ok('picking a circuit opens the race setup', (await showing()) === 'setup', await showing());
for (const key of ['laps', 'slot', 'difficulty', 'light', 'weather', 'damage']) {
  await control(key).hover();
  const before = await text(key);
  await press('ArrowRight');
  const after = await text(key);
  await press('ArrowLeft');
  ok(`${key} steps right and back`, before !== after && before === (await text(key)), [before, after]);
}

// options: switches, bars, tabs
await home();
await open('go:options');
const wasOn = (await settings()).aids.abs;
await open('aidsAbs');
ok('a switch flips with a click', (await settings()).aids.abs === !wasOn);
await open('aidsAbs');
const bar = await page.locator('.menu [data-k="sensitivity"] u').boundingBox();
const start = (await settings()).sensitivity;
await page.mouse.move(bar.x + bar.width * 0.3, bar.y + bar.height / 2);
await page.mouse.down();
await page.mouse.move(bar.x + bar.width * 0.9, bar.y + bar.height / 2, { steps: 6 });
await page.mouse.up();
await pause(150);
ok('a bar can be dragged', (await settings()).sensitivity > start + 0.3, [
  start,
  (await settings()).sensitivity,
]);
for (const [tab, first] of [
  ['controls', 'deadzone'],
  ['picture', 'quality'],
  ['sound', 'sound'],
]) {
  await press('e');
  ok(`E moves on to the ${tab} tab`, (await focused()) === first, await focused());
}
await press('q', 2);
await open('bind:camera');
ok(
  'changing a gamepad button waits for a press',
  /press/i.test(await text('bind:camera')),
  await text('bind:camera'),
);
await press('Escape');
ok('Escape cancels it and stays on the page', (await showing()) === 'options');

// garage: buying and painting
await home();
// a save with credits but no races would be thrown out as damaged, so this one has a race behind it
await page.evaluate(() =>
  window.aftergrid.setCareer({ ...window.aftergrid.career(), races: 1, bestPlace: 4, credits: 5000 }),
);
await open('go:garage');
await open('buy:aero');
const bought = await page.evaluate(() => window.aftergrid.career());
ok(
  'buying a part takes the credits and fits it',
  bought.credits < 5000 && bought.upgrades.aero === 1,
  bought.credits,
);
await control('paint').hover();
await pause(200);
await open('wear:harbour');
ok(
  'a paint is worn straight away',
  (await page.evaluate(() => window.aftergrid.career().paint)) === 'harbour',
);

// season
await home();
await open('go:season');
ok('the season page offers qualifying and the race', (await control('season:qualify').count()) === 1);
const standings = await page.locator('.menu .view').textContent();
ok(
  'all eight teams are in the standings',
  TEAMS.every((team) => standings.includes(team.name)),
  standings,
);

// everything survives a reload
await page.reload();
await waitForMenu(page);
const kept = await page.evaluate(() => ({
  career: window.aftergrid.career(),
  settings: window.aftergrid.settings,
}));
ok(
  'credits, parts, paint and settings survive a reload',
  kept.career.paint === 'harbour' &&
    kept.career.upgrades.aero === 1 &&
    kept.settings.sensitivity > start + 0.3,
  [kept.career.paint, kept.career.upgrades, kept.settings.sensitivity],
);

await finish(browser, problems);
