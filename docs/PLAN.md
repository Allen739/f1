# Aftergrid: plan

A street race around the invented White City harbour of Port Maren. Three laps, eight cars, sunset to night.
**Art direction:** C, White City: pastel Mediterranean architecture, warm golden-hour to deep-blue night lighting, atmospheric haze, a clean broadcast HUD and restrained red accents. **Ambition:** a game to show developers how far Three.js can go.
**Now:** all five stops are in and playable: driving feel, track, environment, rivals and sound/polish.

![Circuit map](circuit.png)

**Circuit.** 3.24 km, clockwise. A simple physics estimate gives a 76-second lap; real laps will tune it.
Best passing places: Crane Chicane, Lighthouse Hairpin (after the flat-out tunnel) and Fishmarket. The climb crosses over the top of the tunnel. The quay straight faces the setting sun. Yellow braking boards on the outside of the barrier mark 100 m and 50 m before the four big stops: Crane Chicane, Lighthouse Hairpin, Fishmarket and Basin.

**Driving feel.** Four tyres, each with its own load and grip that peaks and then falls away. Weight shifts under braking; downforce grows with speed, so fast corners hold and slow ones slide. Slipstream adds speed on straights and costs grip in corners. Kerbs shake the car and unsettle it if you take too much. Light steering, traction help and ABS are on by default and can be switched off one by one; automatic gears are a fourth switch. Steering response, stick dead zone and field of view are adjustable, and the gamepad's camera, recover, help, restart and look-behind buttons can be rebound. Physics runs 120 times a second, whatever the frame rate.

**Rivals and race.** Seven named drivers on the same physics as you, each with a pace, a nerve level, a preferred line offset and a team colour. They pick a line, look for a gap, defend once, leave room, and sometimes brake late or run wide. Car-to-car contact resolves as a two-circle bump with momentum shared between the cars. Race mode is a three-lap grid start at 8-car capacity with live position, gap to the car ahead, lap and best-lap clocks, delta against your best, a final classification table and a restart. Free practice keeps a single sparring car and your all-time best lap, with a saved ghost trace for the delta.

**Recovery.** There is a reverse gear as well as the recover button. Recovering puts the car back on the road facing forward and adds a 3-second penalty to the lap (`RECOVER_PENALTY`). Holding Backspace restarts.

**Time of day.** Colours, sky, sea, shadows, lit windows, street lamps and car lights blend steadily through the race, driven by the leader's progress across the three laps: golden hour, magenta dusk with windows lighting up, then a deep blue night under the lamps. The sun's direction stays fixed so the cached scenery shadow map and car shadows stay coherent; light strength, tint, sun disc, haze and lamp intensity move instead.

**Sound.** Everything is synthesised live in the browser with WebAudio: engine, tyres, kerbs, impacts, slipstream wind, tunnel echo, crowd and menu cues. There are no audio files. The audio context waits for the first gesture so browsers allow it to start, pauses with the game, and has a Sound switch in the menu.

**Interface.** Title, pause and results panels follow Formula 1 broadcast graphics: condensed italic headings, dark glass, timing towers and a minimal championship readout. Menus are keyboard- and gamepad-driven: arrow keys or stick/d-pad move through controls, Enter/A presses, Escape/B goes back. Title/pause options cover quality, sound, driving aids, feel, gamepad bindings, sparring car and camera. On touch screens, on-screen steering pads, brake/gas pedals and camera/recover/pause buttons appear while driving. The HUD shows lap, best and last lap, delta, race position and gap, minimap with rivals, gear (including R), speed, revs, pedal/tyre indicators and start lights. Toasts announce laps, recoveries and race news. Screen-reader labels cover the dialogs, sliders, telemetry, tyres, buttons and results table; reduced-motion preferences stop UI animations.

**Code.** `physics`, `track`, `rivals`, `render`, `audio`, `ui` and `race` are separate folders. Physics, track, rivals and race rules never touch Three.js, so whole races run headless in tests.

**Assets and licences.** Everything is made in code: cars, city, lettering, sky, sea, effects and sound. No fonts, textures, models or audio files are downloaded or bundled. The browser's installed condensed sans (Liberation Sans Narrow, Arial Narrow, Roboto Condensed and similar in the CSS font stack, plus the system UI monospace for the frame meter) draws the interface and the canvas lettering mask. Build tools only: Three.js and Vite (MIT), TypeScript and Playwright (Apache 2.0). If a font or sound file would clearly help later, I will ask first and list its licence.

## White City, and how it is drawn

Everything goes through Three.js's newest renderer (`WebGPURenderer`), with every shader written once in its shader language, TSL. The same code runs on WebGPU where the browser allows it and on WebGL 2 where it does not.

- **Lighting and colour.** Materials shade in linear light from a style-3 palette: warm sun and sky fill, cool blue shadow fill, tinted haze, filmic tonemapping and an encoded sRGB output. The renderer stays linear with no global tone mapping; each shader owns its film curve. Mood uniforms blend golden hour, dusk and night across the race.
- **Finishing pass.** The scene is drawn into one 4× MSAA colour target. A last full-screen pass adds a radial speed smear, an eight-tap ring bloom, a broadcast grade with cool shadows and warm highlights, a soft vignette, fine static film grain and impact flash.
- **Atmosphere.** Instanced windows light up, street lamps and car lights come on, the sea catches the sun and the haze thickens as the sky moves from pastel sunset to deep blue night.
- **One draw call per material.** The city is a handful of objects. Each frame lists the map squares in view, nearest first, and hands the list over in one go. The old town went from 197 draw calls to 25 on WebGL.
- **Two shadow maps.** The city's is redrawn only when the car has moved 20 m. The cars have a small sharp one every frame.
- **Everything that repeats is instanced.** All cars are one draw. The crowd, flags, smoke and sparks move entirely on the graphics card.
- **TV cameras place themselves.** Each spot beside the road is asked how much of the lap it can see, then the fewest that never lose the car are chosen.

## Frame rate

60 fps means 16.7 ms a frame. Real driving in Chrome on this laptop, High quality, 26 December 2026:

| Setup | Size | Result |
|---|---|---|
| WebGPU, charger in | 1920×1080 | 58.6 fps, typical frame 16.7 ms |
| WebGL 2, charger in, laptop partly busy | 1920×1080 | 34.8 fps |
| WebGL 2, on battery, automatic sharpness | 1366×768 | 42.6 fps |
| WebGL 2, on battery, automatic sharpness | 1920×1080 | 18.7 fps |

Those readings came from the early driving-feel stop. The ink pass got a third cheaper (5.9 to 4.0 ms in a fixed test; the later White City finishing pass measures about 6 ms) and the display stopped costing frames (45 to 60 fps on its own); the final pass adds lit windows, mood blending, braking boards and touch/menu work, so those numbers are historical.

Re-measured 27 December 2026 with the finished pass, WebGL 2, on battery (AC off, graphics chip held at 200 of 1200 MHz): High quality, fixed scale, 15 fps at 1920×1080 and 26 fps at 1366×768. With adaptive sharpness on, 1920×1080 settled at 0.55 scale and 18.5 fps. Pass timings 45 s into a lap at 1920×1080: 43.4 ms a frame (scene 27.5 ms, ink 14.8 ms, city shadow 9.2 ms). Plug in to measure the target at the full clock.

- **Charger.** On battery the graphics chip stays at 200 of its 1200 MHz, so play plugged in.
- **WebGPU.** Chrome on Linux offers no WebGPU on this laptop unless it is switched on, so the game normally runs on WebGL 2.
- **Never** test WebGL through Chrome's Vulkan path (`gpu` with `?gl`): on battery it hung the graphics chip twice. It recovered each time.
- When frames run late the picture gets softer, down to 55% of full size, and sharpens again when there is time.

## Build order, stopping after each

| Stop | What you can play | Status |
|---|---|---|
| 1. Driving feel | Your car and one sparring car on a draft of the city, keyboard and gamepad, all three cameras, timing | Done |
| 2. Track | Final kerbs, walls, hills and tunnel, track limits and lap rules, braking markers | Done |
| 3. Environment | The finished city, crowds, boats, golden hour to night | Done |
| 4. Rivals | Full 3-lap race: grid start, seven rivals, results, restart | Done |
| 5. Sound and polish | Engine, tunnel echo, crowd, sparks, smoke, heat haze, menus | Done |

Verification at each stop: driven laps, headless unit tests, browser sessions with real key presses and a fake gamepad, touch emulation at phone and tablet sizes, screenshots through the mood cycle, and frame-rate readings. The current checks are `npm test`, `npm run flow`, `npm run menu`, `npm run touch`, `node tests/tvcam.ts`, `node tests/person.ts`, `node tests/pad.ts`, `node tests/laps.ts`, and the screenshot and frame-rate scripts under `tests/browser/`.

## Main risks

- **60 fps at 1080p** is the hardest promise. Measure at every pass, not just once; WebGL 2 on battery can drop below target and falls back to a softer picture.
- **Handling** needs your hands. Tests can check lap times and stability, not whether it feels good.
- **Gamepad:** simulated in the browser tests. A real pad needs you.
- **Touch:** verified with emulated touch pointers in Chrome at phone and tablet sizes; real hardware needs a quick check.
- **Audio:** WebAudio synthesis is verified for unlock, pause, mute and cues; how it sounds needs speakers.
