# Architecture

How the code is divided, what may depend on what, and what happens from page load to a drawn frame.

[Back to the documentation hub](../README.md)

Aftergrid is a TypeScript game for the browser. It uses [Three.js](https://threejs.org) for rendering and starts in [`main.ts`](../../src/main.ts). The game runs from static files without a backend or a player account.

Only production builds made with `VERCEL=1` load Vercel Web Analytics. Enable Web Analytics in the Vercel project before deploying. For other hosts, build without `VERCEL` so the browser never requests `/_vercel/insights/script.js`.

## The rule that shapes everything

**The race knows nothing about the screen.** Physics, circuits, rivals and race rules never import Three.js or touch the page. They can run in Node, faster than real time, and the drawing code only reads what they produce.

This buys three things:

- **Tests are fast and honest.** `npm test` drives whole races with the same code the game uses.
- **The picture cannot change the result.** Dropping frames or lowering quality never makes the car slower.
- **Tools reuse the game.** Lap charts, balance checks and qualifying times all come from the real car on the real circuit.

## Modules

```mermaid
flowchart TD
  main["main.ts<br/>wires it all together"]
  ui["ui<br/>menus, race display, input"]
  render["render<br/>everything drawn in 3D"]
  audio["audio<br/>every sound"]
  race["race<br/>sessions, rules, career"]
  rivals["rivals<br/>drivers and teams"]
  physics["physics<br/>the car"]
  track["track<br/>circuits and racing line"]
  core["core<br/>clock and maths"]

  main --> ui
  main --> render
  main --> audio
  main --> race
  ui --> race
  ui --> rivals
  ui --> physics
  ui --> track
  ui -.->|types only| render
  render --> rivals
  render --> track
  render -.->|types only| physics
  race --> rivals
  race --> physics
  race --> track
  rivals --> physics
  rivals --> track
  physics --> track
  track --> core
```

An arrow means "imports from". To keep the picture readable it leaves out two things: every folder except `audio` also uses `core`, and `main.ts` also imports from `physics`, `rivals`, `track` and `core` directly.

| Folder                         | Job                                                                    | Start reading at                           |
| ------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------ |
| [`core`](../../src/core)       | The fixed clock, small maths helpers, a repeatable random generator    | [`loop.ts`](../../src/core/loop.ts)        |
| [`track`](../../src/track)     | Circuits from lists of corners, what is under a wheel, the racing line | [`circuit.ts`](../../src/track/circuit.ts) |
| [`physics`](../../src/physics) | The car, its figures, upgrades and driving help                        | [`car.ts`](../../src/physics/car.ts)       |
| [`rivals`](../../src/rivals)   | The driver that follows the line, the eight teams                      | [`driver.ts`](../../src/rivals/driver.ts)  |
| [`race`](../../src/race)       | Sessions, contact, slipstream, season, money, saved laps               | [`session.ts`](../../src/race/session.ts)  |
| [`render`](../../src/render)   | Scenery, materials, cameras, effects, the finishing pass               | [`stage.ts`](../../src/render/stage.ts)    |
| [`audio`](../../src/audio)     | The sound engine                                                       | [`sound.ts`](../../src/audio/sound.ts)     |
| [`ui`](../../src/ui)           | Menus, race display, input, settings                                   | [`menu.ts`](../../src/ui/menu.ts)          |

Why `render` reads from `rivals`: the road is worn along the racing line the rivals drive, and signs carry their numbers. Both must match the race exactly, so they come from the same source.

## From page load to the menu

`load(venue)` in `main.ts` runs at the start and again whenever the circuit changes:

1. The first time only, read settings and career from local storage and wait for the typeface.
2. Build the `Circuit`, and from it a `Session`, a `CameraRig` and a new clock.
3. `Stage.load()` makes the textures, builds the scenery, bakes the lamps and sets up shadows.
4. Create the effects, rain and race display.
5. `Stage.warm()` compiles every shader with everything visible, so nothing stutters the first time it appears.
6. Show the main menu.

The loading screen names each of these steps. Changing circuit tears down the old scenery first. Textures that every circuit shares, and the cloud picture, are kept.

## The frame loop

`frame(dt)` runs once per display frame:

1. **Read input.** Browsers only refresh gamepads between frames.
2. **Run physics steps.** [`FixedClock`](../../src/core/loop.ts) runs as many 1/120 s steps as the elapsed time needs. Each one ramps the controls, moves broken pieces, steps the session and emits smoke and sparks.
3. **Place the camera**, for driving, for a menu, or for a tour of the circuit.
4. **Set the light** from the time of day and the rain.
5. **Draw**, blending the last two physics steps.
6. **Update the race display and the sound**, and shake the gamepad.

Two cases save work. When a photograph covers the world in a menu, the world is not drawn. When the game is paused, it is redrawn about eight times a second.

### Inside one race step

`Session.step()` owns the order, because it decides who wins a tie:

1. During the start sequence, hold the cars, light a lamp every 0.55 s and release them 0.9 s after the fifth.
2. Move the race clock on, and update how wet the road is.
3. Let every rival decide what to do from the same snapshot, so grid order gives nobody an advantage. Then step the player and the rivals, and resolve contact between all of them.
4. Update laps, sectors and places.

When the player has finished, the rivals are driven on without being drawn, so the results show times they really set.

`Session` never calls the interface. It adds to a list of news items ("Go!", a lap time) that `main.ts` reads and shows. Cars list their own damage events in the same way.

## Coordinates

The race uses a map: `x` east, `y` north, `h` up. Three.js uses `x` east, `y` up, `z` south. So a map point `(x, y, h)` is drawn at `(x, h, −y)`. Headings turn anticlockwise from east. All units are SI, and speeds become km/h only on screen.

## Saved data

Everything is kept in the browser's local storage. Nothing is sent anywhere.

| Key                        | Holds                                                       | Code                                      |
| -------------------------- | ----------------------------------------------------------- | ----------------------------------------- |
| `aftergrid`                | Settings                                                    | [`settings.ts`](../../src/ui/settings.ts) |
| `aftergrid.career`         | Season, money, parts, paint                                 | [`career.ts`](../../src/race/career.ts)   |
| `aftergrid.best.<circuit>` | Best lap, its sectors, and its path every 5 m for the ghost | [`best.ts`](../../src/race/best.ts)       |

Three rules apply to all of them. A save is checked field by field before it is used. A broken one is treated as missing. Storage that is full or blocked never stops the game. Older keys starting with `saltline`, the game's first working title, are still read, so early players keep their records.

## Hooks for tests and tools

[`probe.ts`](../../src/probe.ts) puts one object on the page, `window.aftergrid`. Browser tests and tools use it to press menu controls by name, start a race, put a robot at the wheel, skip ahead and read a summary. The game itself never uses it.

Address parameters help too:

| Parameter                  | Effect                                       |
| -------------------------- | -------------------------------------------- |
| `gl`                       | Draw with WebGL 2                            |
| `fixed`                    | Keep full resolution whatever the frame rate |
| `touch`                    | Show the touch controls                      |
| `quality`, `view`, `venue` | Start with these settings                    |

## Outside `src`

| Path                                   | What it is                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [`tools/make`](../../tools/make)       | Makes files that are committed: typeface, clouds, photographs, lap charts. See [assets and licensing](assets-and-licensing.md). |
| [`tools/measure`](../../tools/measure) | Frame cost, lap times and balance. See [testing](testing.md#measuring-tools) and [performance](performance.md).                 |
| [`tools/gallery`](../../tools/gallery) | Menus and icons without the game. See [interface](interface.md#the-gallery).                                                    |
| [`tools/lib`](../../tools/lib)         | Opens Chrome for the tools and the browser tests                                                                                |
| [`tests`](../../tests)                 | Node tests and browser tests. See [testing](testing.md).                                                                        |
| [`public`](../../public)               | Pictures the game loads, all made by `tools/make`                                                                               |

## Where to make a change

| To change                    | Go to                                                                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| How the car drives           | [`params.ts`](../../src/physics/params.ts), then [driving physics](driving-physics.md)                                                         |
| A circuit, or a new one      | [`venues.ts`](../../src/track/venues.ts), then [venues](../game/venues.md)                                                                     |
| Points, prizes, the calendar | [`career.ts`](../../src/race/career.ts), [`season.ts`](../../src/race/season.ts), then [race rules](../game/race-rules.md)                     |
| What a hit does              | `Car.impact()` in [`car.ts`](../../src/physics/car.ts), then [damage](../game/damage.md)                                                       |
| How the world looks          | [`palette.ts`](../../src/render/palette.ts) for colour, [`surfaces.ts`](../../src/render/surfaces.ts) for material, then [visuals](visuals.md) |
| A menu                       | [`screens.ts`](../../src/ui/screens.ts), then [interface](interface.md)                                                                        |
| A sound                      | [`sound.ts`](../../src/audio/sound.ts), then [audio](audio.md)                                                                                 |

## Known rough edges

- `main.ts` is the one file that knows about everything, and it is dense. Look for the `// ----` headings.
- Shader code is typed as `any`. The type definitions for TSL are far stricter than the language, so mistakes in a shader appear when it compiles and not in the editor.
- `Sectors` relies on fields that Three.js treats as internal to `BatchedMesh`. Check it first after upgrading Three.js.
