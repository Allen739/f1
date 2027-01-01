# Assets and licensing

Where every picture, letter and sound in Aftergrid comes from, and which licences apply.

[Back to the documentation hub](../README.md)

Aftergrid is released under the [MIT licence](../../LICENSE). You may use, change and sell it, as long as the copyright notice stays with it.

**No artwork was downloaded.** There are no bought or borrowed models, textures, fonts, photographs or sounds. Everything is either built by code while the game runs, or made by a script in this repository and committed.

## Made while the game runs

| What                                               | Made by                                         |
| -------------------------------------------------- | ----------------------------------------------- |
| Circuits, buildings, trees, the car and the people | [`src/render`](../../src/render), from code     |
| Stone, road wear, water, leaves, wire mesh         | [`textures.ts`](../../src/render/textures.ts)   |
| Signs, race numbers and braking boards             | [`lettering.ts`](../../src/render/lettering.ts) |
| Icons, team emblems and the Aftergrid mark         | [`icons.ts`](../../src/ui/icons.ts), as SVG     |
| Circuit maps and charts                            | [`art.ts`](../../src/ui/art.ts)                 |
| All sound                                          | [`sound.ts`](../../src/audio/sound.ts)          |

## Made by a tool and committed

These files would be slow to make on every visit, or need the finished game to make them. Each can be rebuilt from this repository alone.

| File                                                        | Tool                                                  | Rebuild it when                     |
| ----------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------- |
| `src/ui/fonts/*.woff`, three weights                        | [`typeface.mjs`](../../tools/make/typeface.mjs)       | You change or add a letter          |
| `src/ui/telemetry.json`, a quick lap of every circuit       | [`telemetry.mjs`](../../tools/make/telemetry.mjs)     | A circuit or the car changes        |
| `public/textures/clouds.webp`, the sky                      | [`sky.mjs`](../../tools/make/sky.mjs)                 | You want different clouds           |
| `public/cars/*.webp`, 8 paints and 7 rival teams from above | [`cars.mjs`](../../tools/make/cars.mjs)               | The car model or any colours change |
| `public/circuits/*.webp`, one photograph per circuit        | [`photos.mjs`](../../tools/make/photos.mjs)           | The scenery changes                 |
| `docs/images/*.webp`, the pictures in these pages           | [`screenshots.mjs`](../../tools/make/screenshots.mjs) | The game looks different            |

Run one with `node tools/make/<name>.mjs`. The first two need only Node. `sky.mjs` also needs Chrome, because it uses the graphics card. The last three need Chrome and the dev server (`npm run dev`), because they photograph the real game.

The order matters after a change to the car: telemetry, then cars, then photographs, then screenshots.

### The typeface

Each letter is an original drawing, described as strokes with rounded corners. One set of drawings makes all three weights, because positions are shares of the letter's box. The script writes the font files itself, without a font library. If the files fail to load, the page falls back to fonts already on the system.

### The clouds

The script marches sunlight through a volume of generated cumulus, once, and stores the result as four grey layers. No photograph of a sky was used.

## Names

All teams, drivers, sponsors and circuits are invented: Vega, Halo, Mako, Quill, Sable, Rook and Juno; Oda Ferries, Marola Soda, Nine Bells Coffee, Kitefin, Tamarind Tyres, and Calder & Voss; Port Maren, Estadio Sol and Pinar Airfield. Any likeness to a real one is chance. No search of trade marks has been made, so check the names before you use them commercially.

Please keep it that way. Do not add a real team, driver, sponsor, circuit or car, or a livery that copies one.

## Libraries

All builds include Three.js. Vercel builds also include the Web Analytics client. The remaining packages are used to build and test the game.

| Package                                                                | Version installed | Licence    | Used for                           |
| ---------------------------------------------------------------------- | ----------------- | ---------- | ---------------------------------- |
| [`three`](https://www.npmjs.com/package/three)                         | 0.188.0           | MIT        | Drawing                            |
| [`@vercel/analytics`](https://www.npmjs.com/package/@vercel/analytics) | 2.0.1             | MIT        | Page views on Vercel               |
| [`vite`](https://www.npmjs.com/package/vite)                           | 8.4.6             | MIT        | Dev server and build               |
| [`typescript`](https://www.npmjs.com/package/typescript)               | 7.1.2             | Apache-2.0 | Type checking                      |
| [`prettier`](https://www.npmjs.com/package/prettier)                   | 3.10.3            | MIT        | Formatting                         |
| [`playwright-core`](https://www.npmjs.com/package/playwright-core)     | 1.66.1            | Apache-2.0 | Driving Chrome for tests and tools |
| [`@types/three`](https://www.npmjs.com/package/@types/three)           | 0.188.0           | MIT        | Types                              |
| [`@types/node`](https://www.npmjs.com/package/@types/node)             | 26.6.12           | MIT        | Types                              |

These bring packages of their own. Most are MIT. The others are:

| Package                     | Licence      | Brought by                     |
| --------------------------- | ------------ | ------------------------------ |
| `lightningcss`              | MPL-2.0      | Vite                           |
| `@dimforge/rapier3d-compat` | Apache-2.0   | `@types/three`, for types only |
| `detect-libc`               | Apache-2.0   | `lightningcss`                 |
| `source-map-js`             | BSD-3-Clause | `postcss`                      |
| `picocolors`                | ISC          | `postcss`                      |

None of these end up in the game. The versions above are what `package-lock.json` installs today. Check the `license` field in `node_modules/<name>/package.json` after an update.

### If you publish a build

The MIT licence of Three.js asks that its notice travels with copies of its code. `npm run build` writes the notices of everything it bundled to `dist/licences.md`. Publish that file with the rest.

## Adding an asset

1. Make it with code if you can. If it must be a file, write a tool in `tools/make` that makes it, so the next person can change it.
2. Do not commit a file whose origin you cannot show.
3. If something from outside is ever needed, it must have a licence that allows it to be shared under MIT terms. Add it to this page with its author, source and licence in the same change.
