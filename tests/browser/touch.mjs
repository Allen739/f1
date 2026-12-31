// Phone and tablet layouts, driven with touch: nothing overlaps, nothing leaves the screen, and two thumbs work at once.
//   node tests/browser/touch.mjs [gl|gpu]
import { openGame } from '../../tools/lib/browser.mjs';
import { checklist } from '../support/checks.mjs';

const LAYOUTS = [
  ['phone on its side', '844x390'],
  ['phone upright', '390x844'],
  ['tablet', '1024x768'],
];
const BOXES = ['.tl', '.tr', '.next-turn', '.br', '.tmini', '.tsteer', '.tgears', '.tpedals', '.ters'];

for (const [name, size] of LAYOUTS) {
  const [width, height] = size.split('x').map(Number);
  const context = { hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
  const { browser, page, problems } = await openGame(process.argv[2], size, 'touch&quality=low', { context });
  const { ok, finish } = checklist(`Touch, ${name}`);
  const pause = (ms) => page.waitForTimeout(ms);

  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  ok('the menu does not scroll sideways', wide <= width, wide);
  const small = await page.$$eval('.menu .list [data-k]', (rows) =>
    rows.map((r) => Math.round(r.getBoundingClientRect().height)).filter((h) => h < 40),
  );
  ok('every row is big enough for a thumb', small.length === 0, small);
  await page.locator('.menu [data-k="go:garage"]').tap();
  await pause(400);
  ok('a tap opens a page', (await page.evaluate(() => window.aftergrid.menu.showing)) === 'garage');
  await page.locator('.menu .return').tap();
  await pause(400);
  ok('a tap on Back leaves it again', (await page.evaluate(() => window.aftergrid.menu.showing)) === 'home');
  for (const row of ['go:options', 'aidsAuto', 'back']) {
    await page.locator(`.menu [data-k="${row}"]`).first().tap();
    await pause(300);
  }

  await page.evaluate(async () => {
    await window.aftergrid.start('race', false);
    window.aftergrid.skip(5);
    window.aftergrid.session.player.wings[0] = 0.4;
    window.aftergrid.state.manual = false;
  });
  await pause(500);
  const boxes = await page.evaluate(
    (selectors) =>
      selectors.flatMap((selector) => {
        const box = document.querySelector(selector)?.getBoundingClientRect();
        if (!box?.width || !box.height) return [];
        return [{ selector, left: box.left, top: box.top, right: box.right, bottom: box.bottom }];
      }),
    BOXES,
  );
  ok(
    'gear buttons appear with automatic gears off',
    boxes.some((b) => b.selector === '.tgears'),
  );
  const outside = boxes.filter(
    (b) => b.left < -1 || b.top < -1 || b.right > width + 1 || b.bottom > height + 1,
  );
  ok('everything is on the screen', outside.length === 0, outside);
  const clashes = boxes.flatMap((a, i) =>
    boxes
      .slice(i + 1)
      .filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
      .map((b) => `${a.selector} and ${b.selector}`),
  );
  ok('buttons and read-outs do not overlap', clashes.length === 0, clashes);

  const touch = async (selector, type, pointerId) => {
    const box = await page.locator(selector).boundingBox();
    await page.dispatchEvent(selector, type, {
      pointerId,
      pointerType: 'touch',
      bubbles: true,
      cancelable: true,
      clientX: box.x + box.width / 2,
      clientY: box.y + box.height / 2,
    });
  };
  await touch('.tgas', 'pointerdown', 11);
  await touch('.tleft', 'pointerdown', 12);
  await touch('.tboost', 'pointerdown', 13);
  await pause(700);
  const both = await page.evaluate(() => ({ ...window.aftergrid.input() }));
  ok(
    'throttle, steering and boost work together',
    both.throttle > 0.9 && both.steer > 0.2 && both.boost,
    both,
  );
  for (const [selector, id] of [
    ['.tgas', 11],
    ['.tleft', 12],
    ['.tboost', 13],
  ])
    await touch(selector, 'pointerup', id);
  await pause(500);
  const none = await page.evaluate(() => ({ ...window.aftergrid.input() }));
  ok('letting go lets go', none.throttle < 0.1 && !none.boost, none);
  await touch('.tmini [data-act="pause"]', 'pointerdown', 14);
  await pause(300);
  ok('the pause button pauses', (await page.evaluate(() => window.aftergrid.menu.showing)) === 'pause');

  await finish(browser, problems);
}
