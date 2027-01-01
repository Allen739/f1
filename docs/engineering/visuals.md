# Visuals

How a frame of Aftergrid is drawn, from the circuit's data to the finished picture.

[Back to the documentation hub](../README.md)

![Racing at night](../images/night.webp)

The renderer is Three.js `WebGPURenderer`, with materials written in TSL, its node shading language. One set of shader code runs on WebGPU and on the WebGL 2 fallback. Everything you see is built by code in this repository. The only pictures the game loads are ones our own tools made, listed in [assets and licensing](assets-and-licensing.md).

Two ideas shape the rest:

- **Draw each thing once.** The target is a laptop with a small built-in graphics chip. The renderer avoids covering a pixel twice, and avoids redoing work that has not changed since the last frame.
- **One sky lights everything.** Every material takes its light, haze and reflections from the same functions in [`shade.ts`](../../src/render/shade.ts), so the world changes mood as a whole.

## Where to look

| File                                                                                           | What it does                                                    |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [`stage.ts`](../../src/render/stage.ts)                                                        | Owns the renderer, the scene, shadows and the order of a frame  |
| [`shade.ts`](../../src/render/shade.ts)                                                        | Shared light, haze, sky, reflections and the uniforms in `look` |
| [`surfaces.ts`](../../src/render/surfaces.ts)                                                  | Materials for scenery, road, leaves, fences and crowd           |
| [`paint.ts`](../../src/render/paint.ts)                                                        | The car's material                                              |
| [`heavens.ts`](../../src/render/heavens.ts)                                                    | Sky and sea                                                     |
| [`rain.ts`](../../src/render/rain.ts)                                                          | Falling rain                                                    |
| [`ink.ts`](../../src/render/ink.ts)                                                            | The finishing pass                                              |
| [`palette.ts`](../../src/render/palette.ts)                                                    | Times of day, material colours, team colours                    |
| [`textures.ts`](../../src/render/textures.ts), [`lettering.ts`](../../src/render/lettering.ts) | Textures made when the game starts                              |
| [`builder.ts`](../../src/render/builder.ts), [`sectors.ts`](../../src/render/sectors.ts)       | Collecting shapes, and drawing them cheaply                     |
| [`effects.ts`](../../src/render/effects.ts), [`fragments.ts`](../../src/render/fragments.ts)   | Smoke, sparks, tyre marks, broken bodywork                      |
| [`cameras.ts`](../../src/render/cameras.ts), [`director.ts`](../../src/render/director.ts)     | Driving cameras and TV coverage                                 |

What each circuit looks like, and which file builds it, is in [venues](../game/venues.md).

## A frame, in order

`Stage.render()` runs these steps:

1. **Scenery shadows**, if the car has moved on. See [shadows](#shadows).
2. **Car shadows**, every frame, into a small map of their own.
3. **Choosing what to draw.** Map squares outside the view are dropped and the rest are sorted nearest first.
4. **The scene**, into a target with 4 samples a pixel.
5. **The finishing pass**, to the screen.

Inside the scene, order matters. Cars are drawn first as shapes only, then painted, so their costly paint is worked out once per pixel however many panels overlap. Scenery follows, nearest first. The sky is drawn last, so it is only paid for where nothing else landed.

### Distance travels in the alpha channel

The scene is stored as ordinary 8-bit colour, already lit and encoded. The alpha channel, which an opaque picture does not need, carries how far away each pixel is: `1 − exp(−distance / 90)`. Cars write 0.

The finishing pass gets two things from this without a second render: the distance of every pixel, for motion blur and soft backgrounds, and a clean cut-out of the cars, which stay sharp. Smoke, tyre marks, wire and rain are blended so that they leave the stored distance alone (`keepDistance`).

## Light and time of day

`look` in `shade.ts` holds every value the shaders share. `setMood()` writes a time of day into it. No material is rebuilt when the light changes.

| Mood        | Sun height                    | Lamps | Haze distance |
| ----------- | ----------------------------- | ----- | ------------- |
| Day         | 41°                           | Off   | 3,300 m       |
| Golden hour | 17°                           | Off   | 3,400 m       |
| Dusk        | 9°                            | 34%   | 2,200 m       |
| Night       | Lit from above by floodlights | Full  | 2,600 m       |

With light set to **Cycle**, the hour follows the leader round the race: golden hour turns to dusk between 16% and 36% of the distance, and dusk to night between 50% and 72%. Day, Sunset and Night hold still.

A surface is lit by the sun, by a soft light from the sky above and the ground below, and by lamps. The result goes through a film-style curve, then haze, then encoding.

### Lamps

Lamps are not lit one by one while you drive. When a circuit loads, `bakeLamps()` adds them all up into a 512 by 512 picture of the ground seen from above. A shader reads it once per pixel, so the number of lamps makes no difference to the cost. The ground's height is stored with the light, so roofs above the lamps stay dark. A second picture marks the lamps themselves, for reflections in paint and wet road.

### Shadows

Two maps share one sun:

- **Scenery** covers 190 m at 1,024 to 3,072 pixels, depending on quality.
- **Cars** cover 44 m at 1,024 pixels.

Scenery stands still, so its map is redrawn only when the car has moved 20 m. Drawing it in one go caused a visible hitch, so it is spread over six frames into a spare map, which is then swapped in. After a camera cut it is drawn at once, because the old map would be wrong. Both maps are snapped to whole pixels so that edges do not crawl.

## The world

`Builder` collects every shape, files it by material and by map square, and packs each corner into 28 bytes. `Sectors` then draws all the squares of one material that are in view as a single multi-draw. This uses the draw-list half of Three.js's `BatchedMesh` without its per-object matrices, because the city never moves. Shutters, railings, hedges and other fine things stop being drawn 170 m away.

`weekend()` in [`paddock.ts`](../../src/render/paddock.ts) lays out the pit building, grandstands, sponsor bridges, screens and marshal posts. It checks each footprint against the road, the slope of the ground and what is already built, so new circuits do not need them placed by hand. A test proves that nothing solid stands inside the walls.

**The sea** is one flat sheet with three sizes of wave, foam and surf. It is blurred where it is seen at a low angle, so distant water does not break into speckle.

**The crowd** ([`crowd.ts`](../../src/render/crowd.ts)) is one instance per person, in 22 m squares. Each square uses one of three bodies: detailed within 24 m, simpler to 85 m, simplest to 900 m. They wave and jump in the vertex shader, and more as the race goes on.

**The road** is asphalt with patches, cracks and stains. Rubber is laid along the real [racing line](driving-physics.md#the-racing-line-and-its-drivers), heaviest where cars brake and turn, so the wear tells you where to drive.

**Textures** are made on the processor when the game starts: stones, road wear, water, leaves and wire mesh, plus an atlas of signs, numbers and braking boards set in the game's own typeface. Detail is chosen from distance and screen size and not measured by the graphics card, which avoids seams at edges.

**The sky** is a picture of clouds baked by [`tools/make/sky.mjs`](../../tools/make/sky.mjs), which marches light through a volume of cumulus. It holds four grey layers: lit by a low sun, lit by a high sun, cover, and open skylight. The game mixes them for any hour, and only ever has to look the clouds up.

## Cars

![The view from the cockpit](../images/cockpit.webp)

[`carModel.ts`](../../src/render/carModel.ts) builds the car from code. All cars on track are one instanced draw. Each instance carries its position, wheel turn and lift, steering, team, wing damage and a mask of missing parts. The vertex shader turns the wheels, bends damaged wings and folds away what has broken off, so damage costs no extra draws.

`paint.ts` layers a printed pattern, sponsors and numbers, carbon weave, panel joints, metal flake and a clear coat that reflects the sky, the treeline and the road. Brake discs glow when hot, and the tail lamp flashes in the wet.

The same instance data places the driver beside the car in the menus ([`people.ts`](../../src/render/people.ts)).

## Rain

![Racing in the rain](../images/rain.webp)

One value, `look.wet`, drives all of it:

- `overcast()` cuts the sun to a fifth, greys the colours, brings haze in to 950 m at most, and switches lamps on.
- 3,200 streaks fill a box around the camera. Each drop stays put in the world while the box moves, so driving faster makes the rain lean by itself. It stops under a roof.
- The road darkens and pools reflect the sky. Drops ring in the water within 30 m. After dark, lamps smear down the road towards you.
- Tyres throw spray instead of dust.
- Drops land on the lens and bend the picture behind them. TV cameras and reduced motion leave these out.

What rain does to grip is in [driving physics](driving-physics.md#rain).

## Effects

Smoke, sparks, dust, steam, oil, flames and spray share one pool of 1,600 sprites. Each is written to the card once, when it is born. Its whole life is then worked out in the vertex shader from the clock, so a cloud of smoke costs the processor nothing. Tyre marks use a pool of 1,400 strips, and broken bodywork a pool of 84 pieces that fall and settle on the road.

[`main.ts`](../../src/main.ts) decides when to emit them, from what the physics reports: slip, floor contact, impacts and wear.

## The finishing pass

`ink.ts` takes the scene and does the rest in one full-screen shader, after three small bloom passes:

1. **Motion blur.** The stored distance and the camera's path tell where each still thing was a moment ago. The pixel is smeared along that path the way an open shutter would. Cars stay sharp. A cut between cameras does not smear.
2. **Sharpening**, only where nothing was blurred, and stronger when the game is drawing fewer pixels.
3. **A long lens**, behind the menus only. Everything well past the car melts, so text stays readable.
4. **Rain on the lens.**
5. **Bloom**, then colour: a gentle film curve, cool shade, warm light, a soft vignette and fine grain.
6. **A flash** on a hard impact.

The card resolves the 4 samples before this pass, so it reads a smooth picture and needs no edge filter of its own.

## Cameras

| Camera  | What it does                                                                                  |
| ------- | --------------------------------------------------------------------------------------------- |
| Chase   | About 5.5 m behind. Leans, pulls back and widens with speed, and never passes through a wall. |
| Cockpit | From the driver's head. Turns slightly into the corner.                                       |
| TV      | Fixed spots beside the road that pan and zoom.                                                |

`placeCameras()` in `director.ts` tests spots every 14 m along both sides of the road, asks how much of the lap each can see, and keeps the fewest that hand the car over without losing it. In a street circuit every corner hides the next, so spacing cameras evenly does not work.

[`showroom.ts`](../../src/render/showroom.ts) places the garage camera and [`preview.ts`](../../src/render/preview.ts) the four viewpoints per circuit.

## Quality and speed

|                        | Low   | Medium | High  |
| ---------------------- | ----- | ------ | ----- |
| Drawing size, per side | 70%   | 85%    | 100%  |
| Scenery shadow map     | 1,024 | 2,048  | 3,072 |
| Share of the crowd     | 40%   | 70%    | 100%  |

All three change at once.

Before the rendering changes, on the target laptop (Ryzen 3 3200U, Vega 3, Chrome) at 1080p High, the average frame took 20.5 ms at Port Maren by day and 22.3 ms at Estadio Sol by night, against the 16.7 ms that 60 frames a second needs. A steady 60 at that size has not been verified and the cost of rain has not been measured, so the game lowers its own resolution when frames run late: see [performance](performance.md).

`adapt()` in `main.ts` does the lowering while you drive. It looks at the mean of 30 frames, steps down when that passes 17.8 ms, and stops at 55% of the chosen size. It steps back up slowly, and more slowly each time that fails, so the picture does not pump. `?fixed` in the address turns it off for tests and screenshots.

## Reduced motion

When the system asks for less motion, the game drops motion blur, impact flashes, camera kick, lens drops and the drift of the menu cameras. The [interface](interface.md#reduced-motion) has its own rules.

## Adding to it

- **A new surface.** Add a palette slot in [`roles.ts`](../../src/render/roles.ts), a colour in `palette.ts` and, if it needs its own detail, a finish in `surfaces.ts`. Give shapes a slot, never a colour, so they follow the time of day.
- **A new material layer.** Take light from `lightAt` and haze from `air`, and decide what goes in alpha. Anything see-through needs `keepDistance`.
- **A new sprite effect.** Reuse the pool in `effects.ts` before adding a draw.
- **Checking the cost.** [`tools/measure/passes.mjs`](../../tools/measure/passes.mjs) times each part of a frame.
