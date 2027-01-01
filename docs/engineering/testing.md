# Testing

What is checked automatically, how to run it, and the tools that measure rather than pass or fail.

[Back to the documentation hub](../README.md)

There are two kinds of test. Node tests run the real physics and rules without a screen, and are the ones to run after every change. Browser tests play the real game in Chrome, and are for changes to the interface, the renderer or loading.

| Command                | What it does                                  | Needs                     |
| ---------------------- | --------------------------------------------- | ------------------------- |
| `npm test`             | Node tests                                    | Node 22.18 or later       |
| `npm run test:browser` | All four browser tests, one after another     | The dev server and Chrome |
| `npm run typecheck`    | TypeScript, without building                  |                           |
| `npm run format:check` | Prettier, without changing files              |                           |
| `npm run build`        | Type check, then a production build in `dist` |                           |

## Node tests

These use Node's own test runner, so there is no test framework to install. Node runs the TypeScript files as they are. They are possible because [the race knows nothing about the screen](architecture.md#the-rule-that-shapes-everything).

| File                                               | What it proves                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`physics.test.ts`](../../tests/physics.test.ts)   | The car meets its figures: acceleration, braking, cornering that grows with speed. The aids do their job. The same inputs give the same race at 30, 60, 144 and uneven frame rates. Ten cars given wild inputs never break the maths or leave the circuit. A slow-handed keyboard driver can get round.                                                |
| [`rules.test.ts`](../../tests/rules.test.ts)       | Settings, records and careers survive a round trip, and damaged ones are rejected. Circuits are valid closed loops. Contact neither creates nor loses momentum. Races finish with a complete order. Damage, repairs, penalties and the battery follow the rules. A regular car can win on Pro from sixth on every circuit, but not at a cautious pace. |
| [`season.test.ts`](../../tests/season.test.ts)     | Six rounds make a champion. Parts cost money and never reach the rivals. Qualifying gives the same rival times each time it is asked. Rain costs grip and rivals slow down for it. The ghost follows the saved lap.                                                                                                                                    |
| [`corridor.test.ts`](../../tests/corridor.test.ts) | On every circuit, nothing solid stands inside the walls, and a car thrown at the walls stays inside them.                                                                                                                                                                                                                                              |
fix/vercel-analytics
| [`vercel.test.ts`](../../tests/vercel.test.ts)     | Only a Vercel build includes the Web Analytics script URL. Both builds run in memory.                                                                                                                                                                                                                                                                  |

| [`render.test.ts`](../../tests/render.test.ts)     | High keeps its four samples and resolves only colour. Partial shadow draws preserve previous depth and camera cuts replace the map immediately.                                                                                                                                                                                                        |
main

The corridor test is worth knowing about. It builds the actual scenery, triangle by triangle, and looks for anything between 0.25 m and 3 m above the road. It exists because grandstands once stood on the road at two circuits. If you move scenery, this is the test that will catch you.

[`tests/support/person.ts`](../../tests/support/person.ts) stands in for a person on a keyboard. Keys are on or off, everything is seen late, and it guesses ahead to make up for that. The robot driver is too good to show whether a real player can cope.

To run one file or one test:

```bash
node --test tests/season.test.ts
node --test --test-name-pattern="ghost" tests/season.test.ts
```

## Browser tests

Start the dev server first, in another terminal:

```bash
npm run dev
npm run test:browser
```

They drive the Chrome installed on your machine through `playwright-core`, which brings no browser of its own. No window opens.

| File                                           | What it is for                                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [`menus.mjs`](../../tests/browser/menus.mjs)   | Works through every menu with mouse and keyboard, and checks that choices survive a reload   |
| [`race.mjs`](../../tests/browser/race.mjs)     | A whole race with real key presses, from the lights to the results and a restart             |
| [`venues.mjs`](../../tests/browser/venues.mjs) | Loads every circuit, looks around it, then races there in the dry and in the rain            |
| [`touch.mjs`](../../tests/browser/touch.mjs)   | Phone and tablet layouts: nothing overlaps or leaves the screen, and two thumbs work at once |

Each one also fails if the page prints an error or a warning, which is how a broken shader is caught.

Run one with `node tests/browser/race.mjs`. Three things can be changed:

|                                      |                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `gl` or `gpu`, as the first argument | `gl` draws with WebGL 2 and is the default. `gpu` draws with WebGPU, which needs a driver Chrome trusts and is less dependable without a window. |
| `URL_BASE`                           | The address to test. Set it to `http://localhost:5181/` after `npm run build` and `npm run preview` to test the finished build.                  |
| `SIZE`                               | The window size for scripts that do not set their own, such as `1920x1080`                                                                       |

> [!WARNING]
> On one AMD laptop under Linux, Chrome's Vulkan path locked up the graphics chip and took the desktop with it. Save your work before you try `gpu`.

Because WebGL is the default, a green run says little about WebGPU. Open the game in a normal window as well before you rely on a rendering change.

The tests talk to the game through `window.aftergrid`, described in [architecture](architecture.md#hooks-for-tests-and-tools). They pass `?fixed`, so a slow machine does not change the picture size halfway through.

## Measuring tools

These print figures and never fail.

| Command                                  | What it tells you                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run measure:laps`                   | Lap times, slowest points and tyre temperatures at Port Maren, with and without driving help                 |
| `npm run measure:balance -- estadio-sol` | What each part is worth in seconds, how much slower a wet lap is, and how qualifying compares with race pace |
| `npm run measure:frame`                  | What a frame costs. On AMD graphics under Linux it corrects for how fast the chip was allowed to run.        |
| `node tools/measure/passes.mjs gl`       | Where a frame's time goes, pass by pass                                                                      |
| `node tools/measure/live.mjs gl`         | Frame times in real time, and how the drawing size moved                                                     |

The first two run in Node. The other three need the dev server and Chrome.

### Speed, in short

Before the rendering changes, on the target laptop (Ryzen 3 3200U, Vega 3, Chrome) at 1080p High, the average frame took 20.5 ms at Port Maren by day and 22.3 ms at Estadio Sol by night, where 60 frames a second needs 16.7 ms.
A steady 60 at that size has not been verified and rain has not been measured. How the figures were taken, and what to do about them, is in [performance](performance.md).

## What is not tested

- **How it looks.** No test compares pictures. After a visual change, look at each circuit by day, at night and in the rain. The [gallery](interface.md#the-gallery) shows menus without loading the game.
- **How it sounds.** See [audio](audio.md#changing-it).
- **Gamepads and rumble.** No test presses a real pad.
- **Browsers other than Chrome.**

## Adding a test

Put anything about driving, rules or saves in a node test, where it runs quickly and can check a whole race. Keep browser tests for what only a browser can show. If you fix a bug, write the test that would have caught it, and say in its name what must be true.
