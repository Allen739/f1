# Performance

What a frame costs, how the cost is kept down, and how to measure it. [Back to the documentation hub](../README.md)

- [The target](#the-target)
- [Where it stands](#where-it-stands)
- [Where the time goes](#where-the-time-goes)
- [How the cost is kept down](#how-the-cost-is-kept-down)
- [Quality settings](#quality-settings)
- [Measuring](#measuring)
- [Mistakes to avoid](#mistakes-to-avoid)
- [What has not been checked](#what-has-not-been-checked)

## The target

Aftergrid is built for one modest laptop: a Ryzen 3 3200U with Vega 3 graphics, running Chrome on Linux. The aim is 60 frames a second at 1080p, which leaves 16.7 milliseconds for each frame.

A fixed target keeps decisions honest. Every visual feature has to justify its share of those milliseconds.

## Where it stands

Baseline before the render target and car shader optimisations, at 1920 by 1080 on High with WebGL 2, over seven places around the lap:

| Scene                | Average frame | Needed for 60 frames a second |
| -------------------- | ------------: | ----------------------------: |
| Port Maren by day    |       20.5 ms |                       16.7 ms |
| Estadio Sol by night |       22.3 ms |                       16.7 ms |

**A steady 60 frames a second at full 1080p still needs verification on the target laptop.** When frames run late, the game lowers its own resolution as described [below](#the-picture-shrinks-before-the-frame-rate-does).

These figures were taken while another program was also using the graphics chip. They are corrected for the chip's clock speed, but a clean run on a quiet laptop has not been done.

## Where the time goes

Almost all of it is spent on the graphics chip, on working out the colour of each pixel. The number of triangles matters far less. Two parts stand out:

- **Smooth edges took about a third of the baseline frame.** The scene still uses four samples per pixel to keep fences, wires and wing edges from shimmering.
- **Shadows used to cause a hitch.** Redrawing the scenery shadow map in one go showed up as a dropped frame every 20 metres. It is now spread over six frames.

`node tools/measure/passes.mjs gl` prints the cost of each pass on your computer.

## How the cost is kept down

### Resolve only the finished picture

Three.js clears the scene when it starts drawing. An extra explicit clear on the WebGL 2 blit path would resolve the empty multisampled image before the race was drawn. Now the only resolve is the finished colour and alpha. Alpha already carries distance for the finishing pass, so no depth copy is needed. The individual samples can be discarded after the pass.

### One draw call per material, not per building

Thousands of buildings, boards, trees and fences are merged by material into a handful of large meshes. Each mesh is split into sectors, and only the sectors in view are drawn. The renderer issues few calls, and the processor has little to do. See [`sectors.ts`](../../src/render/sectors.ts) and [`stage.ts`](../../src/render/stage.ts).

### Small details stop at 170 metres

Shutters, railings, hedges and similar details live in separate meshes that are not drawn beyond 170 metres, where they would be smaller than a pixel. The limit is `FINE` in [`stage.ts`](../../src/render/stage.ts).

### Shadows are drawn only when they change

The scenery does not move, so its shadow map is reused until the car has travelled 20 metres. The new map is drawn into a second texture over six frames, then swapped in. Only the first frame clears that texture. After a camera cut, the whole map is drawn at once. Cars get their own small map every frame. Both kinds of map store only depth.

### Cars are drawn twice, to save time

Car paint is the most expensive material in the game. The first pass lays down only the shape of every car. The second works out the paint, and only for the pixels that ended up in front. The same idea applies to the sky and the sea, which are drawn last so that nothing hidden is ever shaded.

Rubber, fabric and paint use different coordinates in the same detail texture. The shader picks coordinates by material before sampling, cutting six lookups to two. Matte parts skip reflections. Cars and wet asphalt reuse the lamp lighting they already looked up for that pixel.

### Eight cars, one mesh

All eight cars are instances of one model. Position, wheel spin, steering, damage and livery come from 32 numbers per car, so a full grid costs one draw call per pass.

### Light is worked out ahead of time where it can be

The clouds are ray-marched once by [`tools/make/sky.mjs`](../../tools/make/sky.mjs) and saved as a picture. The pools of light under street lamps are baked when a circuit loads. The game only has to look them up.

### Every shader is built before the race

`warm` in [`stage.ts`](../../src/render/stage.ts) makes everything visible once and draws a frame while the loading page is up. Without it, the first building of each kind would freeze the game while its shader compiled.

### The picture shrinks before the frame rate does

The game averages every 30 frames. If they are late, it lowers the resolution a step, down to 55% of the chosen quality. If they have been on time for a while, it raises it again. After a step up that failed, it waits longer before trying another. The edges stay sharp because the last pass sharpens the picture as it enlarges it.

The logic is `adapt` in [`main.ts`](../../src/main.ts). Add `?fixed` to the address to turn it off when you measure or take pictures.

### Physics does not depend on the frame rate

The simulation always runs 120 times a second, and the picture is drawn between steps. A slow frame never changes how the car drives. After a long stall, the game slows down rather than jumping ahead. See [`loop.ts`](../../src/core/loop.ts).

## Quality settings

| Setting | Resolution | Scenery shadow map | Crowd |
| ------- | ---------: | -----------------: | ----: |
| Low     |        70% |   1024 pixels wide |   40% |
| Medium  |        85% |   2048 pixels wide |   70% |
| High    |       100% |   3072 pixels wide |  100% |

The table is `QUALITY` in [`stage.ts`](../../src/render/stage.ts). A change takes effect at once.

## Measuring

### On screen

Press **F** while driving, or turn on **Frame meter** in Options, under Picture. It shows the frame rate, the average and worst frame, whether the game uses WebGPU or WebGL 2, the number of lines being drawn, draw calls and triangles.

### With the tools

Each of these needs `npm run dev` running in another terminal, and Google Chrome.

| Command                                                           | What it tells you                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------ |
| `node tools/measure/frame.mjs [circuit] [light] [gl\|gpu] [size]` | What a frame costs at seven places, corrected for the chip's clock |
| `node tools/measure/passes.mjs gl [seconds] [circuit]`            | What each pass costs at one place on the lap                       |
| `node tools/measure/live.mjs gl [seconds]`                        | Real frame times with the display's own timing                     |

For example, `node tools/measure/frame.mjs estadio-sol Night`.

### Getting numbers you can trust

1. Plug the laptop in. On battery, the chip runs slower.
2. Close other programs, especially anything that draws or renders.
3. Compare the same circuit, light, size and quality, on the same computer, on the same day.
4. Run it twice. If the two runs differ by more than the change you are judging, you have not measured anything yet.

A busy laptop slows the graphics chip down, so raw milliseconds describe the other programs as much as the game. On AMD graphics under Linux, `frame.mjs` reads the chip's real clock while it draws, and reports what the same work would take at full speed. Use that figure to compare.

## Mistakes to avoid

- **Making objects every frame.** The browser has to clean them up, and that shows as a stutter. Reuse vectors and arrays.
- **Reading back from the graphics chip.** It makes the processor wait for everything queued before it.
- **Judging a change by the frame rate.** A step from 60 to 50 frames a second and one from 30 to 27 cost about the same time. Compare milliseconds.
- **Testing only at one spot.** The old town, the tunnel and the start straight cost very different amounts.
- **Changing materials while driving.** A new combination means a new shader, and a freeze while it is built.

## What has not been checked

- A clean measurement at 1080p on a quiet laptop.
- What rain adds to a frame.
- Frame times with WebGPU since the city, cars and lighting were rebuilt.
- Any graphics card other than the Vega 3.

If you can fill one of these gaps, the numbers are very welcome. See [Contributing](../../CONTRIBUTING.md).
