# Contributing to Aftergrid

Thank you for helping. This page takes you from a fresh clone to a merged pull request.

- [Ways to help](#ways-to-help)
- [Set up](#set-up)
- [Find your way around](#find-your-way-around)
- [Make a change](#make-a-change)
- [Check your work](#check-your-work)
- [Send it](#send-it)
- [House rules](#house-rules)
- [Recipes](#recipes)

## Ways to help

- **Report a bug.** Use the [bug form](https://github.com/Allen739/f1/issues/new?template=bug.yml). Your browser, your graphics card and the frame meter (press F while driving) tell us most of what we need.
- **Test somewhere new.** The game is developed in Chrome on Linux. Reports from Firefox, Safari, Windows, macOS, phones and real gamepads are very useful, even when everything works.
- **Suggest something.** Use the [idea form](https://github.com/Allen739/f1/issues/new?template=idea.yml), and describe it from the driver's seat.
- **Write code or docs.** For anything bigger than a small fix, open an issue first so nobody does the work twice.

Found a security problem? Please do not open a public issue. Contact a maintainer through their GitHub profile.

## Set up

You need [Node.js](https://nodejs.org) 22.18 or newer, because the tests run TypeScript files directly. The browser tests also need Google Chrome.

```bash
git clone https://github.com/Allen739/f1.git aftergrid
cd aftergrid
npm install
npm run dev
```

The game is now at <http://localhost:5180> and reloads when you save a file.

| Command                 | What it does                                                               |
| ----------------------- | -------------------------------------------------------------------------- |
| `npm run dev`           | Serves the game on port 5180 while you work                                |
| `npm run build`         | Checks the types, then writes the finished game to `dist`                  |
| `npm run preview`       | Serves the finished game on port 5181                                      |
| `npm test`              | Physics, race rules, season and "nothing solid on the road" tests          |
| `npm run test:browser`  | Plays the game in a real browser. Needs `npm run dev` running              |
| `npm run format`        | Formats everything with Prettier                                           |
| `npm run measure:frame` | Measures what a frame costs. Needs `npm run dev` running                   |
| `npm run measure:laps`  | Drives laps without a screen and prints what a race engineer would ask for |

## Find your way around

The parts are kept separate on purpose, so most changes touch one folder.

| You want to change               | Look in                                                       |
| -------------------------------- | ------------------------------------------------------------- |
| How the car drives               | `src/physics`, with its numbers in `src/physics/params.ts`    |
| A circuit's shape                | `src/track/venues.ts`                                         |
| Points, prizes, laps, qualifying | `src/race`                                                    |
| How rivals drive                 | `src/rivals/driver.ts`                                        |
| Buildings, trees, stands         | `src/render/city.ts`, `scenery.ts` and the files they use     |
| Light, materials, sky, sea, rain | `src/render/shade.ts`, `surfaces.ts`, `heavens.ts`, `rain.ts` |
| The final picture                | `src/render/ink.ts`                                           |
| Menus and the race display       | `src/ui`                                                      |
| Sound                            | `src/audio/sound.ts`                                          |

The [architecture guide](docs/engineering/architecture.md) shows how they connect.

Two shortcuts save a lot of waiting:

- **The menu gallery** shows any screen without loading the 3D game. With the dev server running, open <http://localhost:5180/tools/gallery/menus.html?screen=garage> and change `screen` to `home`, `season`, `circuit`, `setup`, `options`, `pause`, `results`, `look`, `load`, `fail` or `hud`. Every icon is at <http://localhost:5180/tools/gallery/icons.html>.
- **Address options** set up the game when it loads: `?gl` forces WebGL 2, `?fixed` stops the game from lowering its own resolution, `?touch` shows the touch controls, and `?venue=estadio-sol` picks the circuit.

## Make a change

1. Fork the repository and make a branch with a short name that says what it is for, such as `wet-kerbs` or `fix-pause-on-blur`.
2. Keep one subject per pull request. Two small ones are reviewed sooner than one big one.
3. If you fix a bug, add a test that fails without the fix.
4. Update the page in `docs` that describes what you changed. If players will notice, add a line to [CHANGELOG.md](CHANGELOG.md).

### Code style

Prettier decides the layout, so run `npm run format` before you commit. Beyond that:

- Name things in plain English. `wetGrip` beats `calcMuMod`.
- Write comments that say why. The code already says what.
- Give numbers a unit, in the name or in a comment: metres, seconds, radians and newtons inside the physics.
- Physics, track, race and rivals must run without a browser. Do not import Three.js or touch the page from those folders.
- Avoid creating objects in code that runs every frame. The garbage collector shows up as a stutter.
- TypeScript only uses syntax that can be stripped away, because Node runs the files directly. That rules out `enum` and parameter properties.

### Words on the screen

- Use sentence case and short, plain words. Say "Repair, 3 seconds", not "RECOVERY INITIATED".
- A button says what it does, and keeps the same name everywhere.
- An error says what to do next.

## Check your work

Run these before you open a pull request. GitHub runs the first three as well.

```bash
npm run format:check
npm run build
npm test
```

Then, depending on what you touched:

| You changed                      | Also do this                                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Menus, input or the race flow    | `npm run test:browser`, and look at the page at laptop and phone sizes                                          |
| Anything drawn                   | `npm run measure:frame` before and after, and before and after pictures from the same place                     |
| How the car drives, or a circuit | Drive three laps yourself, run `npm run measure:laps`, then `node tools/make/telemetry.mjs` for the menu charts |
| The car's shape or paint         | `node tools/make/cars.mjs` to retake the pictures the menus use                                                 |
| How a circuit looks              | `node tools/make/photos.mjs` and `node tools/make/screenshots.mjs`                                              |

Frame times only compare on the same computer, plugged in, with nothing else running. The [performance guide](docs/engineering/performance.md) explains how to get numbers you can trust.

## Send it

- Write commit messages that say what the change does, in the imperative: "Keep the pause menu open when the window loses focus".
- Fill in the pull request form. Pictures and measurements make a review much faster.
- Expect questions. A maintainer may ask you to split the work or to try another way.
- By contributing, you agree that your work is released under the [MIT licence](LICENSE).

## House rules

These are what make Aftergrid what it is. A pull request that breaks one cannot be merged.

1. **Nothing is downloaded into the game.** Models, textures, fonts and sounds are made by code in this repository. If you believe something needs an exception, open an issue first, with its licence.
2. **No real brands.** Teams, drivers and sponsors are invented. That includes near misses.
3. **Rivals play fair.** They use the player's physics, battery and damage rules, and are never sped up to stay close.
4. **Nothing solid stands on the road.** `tests/corridor.test.ts` checks every circuit.
5. **It has to run on a modest laptop.** A visual improvement comes with its cost in milliseconds.
6. **It works without a mouse.** Every menu can be used with a keyboard, a gamepad and touch.

## Recipes

### Add a circuit

1. Add a venue to `src/track/venues.ts`: corner positions, heights, corner radii, names, width and theme. `VENUES` lists what the game offers.
2. Give its theme some scenery. `src/render/city.ts` chooses the builder.
3. Add four viewpoints in `src/render/preview.ts`.
4. Run `npm test`. The corridor test tells you about anything standing on the track.
5. Make its menu data and picture with `node tools/make/telemetry.mjs` and `node tools/make/photos.mjs <id>`.
6. Describe it in [docs/game/venues.md](docs/game/venues.md).

### Add an icon

1. Draw it in `src/ui/icons.ts` on a 24 by 24 grid, with the same line weight as its neighbours. The classes `t` and `f` give a tinted or solid area.
2. Look at it in the icon gallery, both small and next to the others.
3. Use it with `icon('name')`.

### Add an option

1. Add the value and its default to `src/ui/settings.ts`, and accept it in `normaliseSettings` so old saves keep working.
2. Add a row to the right tab in `src/ui/screens.ts`.
3. Handle it in `use` in `src/main.ts`.
4. Describe it in the [player manual](docs/game/manual.md).
