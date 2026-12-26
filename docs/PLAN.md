# Saltline: plan

A street race around the invented harbour city of Port Maren. Three laps, eight cars, sunset to night.
**Art direction:** B, Clear Line: flat colour with comic-book ink outlines. **Ambition:** a game to show developers how far Three.js can go.
**Now:** stop 1, driving feel, ready to play.

![Circuit map](circuit.png)

**Circuit.** 3.24 km, clockwise. A simple physics estimate gives a 76-second lap; real laps will tune it.
Best passing places: Crane Chicane, Lighthouse Hairpin (after the flat-out tunnel) and Fishmarket. The climb crosses over the top of the tunnel. The quay straight faces the setting sun.

**Driving feel.** Four tyres, each with its own load and grip that peaks and then falls away. Weight shifts under braking; downforce grows with speed, so fast corners hold and slow ones slide. Slipstream adds speed on straights and costs grip in corners. Kerbs shake the car and unsettle it if you take too much. Light steering and traction help is on by default and can be switched off. Physics runs 120 times a second, whatever the frame rate.

**Rivals.** Seven drivers on the same physics as you, each with a pace, a nerve level and a weak spot. They pick a line, look for a gap, defend once, leave room, and sometimes brake late or run wide.

**Time of day.** Colours, sky, shadows and lights blend steadily through the race, driven by the leader's progress.

**Code.** `physics`, `track`, `rivals`, `render`, `audio`, `ui` and `race` are separate folders. Physics, track and rivals never touch Three.js, so I can run whole races without a screen to test them.

**Assets.** Everything is made in code: cars, city, lettering and, later, engine sound. Nothing has been downloaded except build tools: Three.js and Vite (MIT), TypeScript and Playwright (Apache 2.0). If a font or sound would clearly help, I will ask first and list its licence.

## Clear Line, and how it is drawn

Everything goes through Three.js's newest renderer (`WebGPURenderer`), with every shader written once in its shader language, TSL. The same code runs on WebGPU where the browser allows it and on WebGL 2 where it does not.

- **Ink.** The scene is drawn once into two pictures: colour, and a hidden one saying which object each dot belongs to, which way it faces and how far away it is. A last full-screen pass inks wherever neighbours disagree. The lines also hide the jagged edges, so there is no separate smoothing to pay for. Hatching, stepped haze and speed lines happen in the same pass.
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

The two charger readings came **before** the last speed-ups: the ink pass got a third cheaper (5.9 to 4.0 ms in a fixed test) and the display stopped costing frames (45 to 60 fps on its own). They still have to be repeated with the charger in.

- **Charger.** On battery the graphics chip stays at 200 of its 1200 MHz, so play plugged in.
- **WebGPU.** Chrome on Linux offers no WebGPU on this laptop unless it is switched on, so the game normally runs on WebGL 2.
- **Never** test WebGL through Chrome's Vulkan path (`gpu` with `?gl`): on battery it hung the graphics chip twice. It recovered each time.
- When frames run late the picture gets softer, down to 55% of full size, and sharpens again when there is time.

## Build order, stopping after each

| Stop | What you can play |
|---|---|
| 1. Driving feel | Your car and one sparring car on a draft of the city, keyboard and gamepad, all three cameras, timing |
| 2. Track | Final kerbs, walls, hills and tunnel, track limits and lap rules, braking markers |
| 3. Environment | The finished city, crowds, boats, golden hour to night |
| 4. Rivals | Full 3-lap race: grid start, seven rivals, results, restart |
| 5. Sound and polish | Engine, tunnel echo, crowd, sparks, smoke, heat haze, menus |

At each stop: driven laps, a frame-rate reading, screenshots, and a list of what is not working or not tested.

## Main risks

- **60 fps at 1080p** is the hardest promise. I will measure at every stop, not at the end.
- **Handling** needs your hands. I can test lap times and stability, but not whether it feels good.
- **Gamepad:** I can fake one in tests. A real one needs you.
