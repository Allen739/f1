# Saltline: plan

A street race around the invented harbour city of Port Maren. Three laps, eight cars, sunset to night.
**Waiting on:** your pick of art direction (`docs/art-directions`).

![Circuit map](circuit.png)

**Circuit.** 3.24 km, clockwise. A simple physics estimate gives a 76-second lap; real laps will tune it.
Best passing places: Crane Chicane, Lighthouse Hairpin (after the flat-out tunnel) and Fishmarket. The climb crosses over the top of the tunnel. The quay straight faces the setting sun.

**Driving feel.** Four tyres, each with its own load and grip that peaks and then falls away. Weight shifts under braking; downforce grows with speed, so fast corners hold and slow ones slide. Slipstream adds speed on straights and costs grip in corners. Kerbs shake the car and unsettle it if you take too much. Light steering and traction help is on by default and can be switched off. Physics runs 120 times a second, whatever the frame rate.

**Rivals.** Seven drivers on the same physics as you, each with a pace, a nerve level and a weak spot. They pick a line, look for a gap, defend once, leave room, and sometimes brake late or run wide.

**Time of day.** Colours, sky, shadows and lights blend steadily through the race, driven by the leader's progress.

**Code.** `physics`, `track`, `rivals`, `render`, `audio`, `ui` and `race` are separate folders. Physics, track and rivals never touch Three.js, so I can run whole races without a screen to test them.

**Assets.** Everything is made in code: cars, city, textures, engine sound. Nothing has been downloaded except build tools: Three.js and Vite (MIT), TypeScript and Playwright (Apache 2.0). If a font or sound would clearly help, I will ask first and list its licence.

## Frame rate

60 fps means 16.7 ms a frame. Measured on this laptop in Chrome at 1920×1080, on an unoptimised test scene that draws about a million triangles:

| | A Screen Print | B Clear Line | C White City |
|---|---|---|---|
| Smooth edges on | 22.9 ms | 32.2 ms | 27.3 ms |
| Smooth edges off | 21.5 ms | 27.7 ms | 22.3 ms |
| Likely sharpness at 60 fps (estimate) | about 90% | about 75% | about 85% |

None holds 60 yet. About 7 ms is geometry, most of which can be skipped when out of view. The rest is the look itself, handled with quality presets (Low, Medium, High) and a resolution that eases down when a frame runs late. The laptop's own screen is 1366×768, about half the pixels of 1080p, so it should be easier there.

## Build order, stopping after each

| Stop | What you can play |
|---|---|
| 1. Driving feel | One car on the bare circuit, keyboard and gamepad, chase camera, timing |
| 2. Track | Kerbs, walls, hills, tunnel, lap rules, all three cameras |
| 3. Environment | The city, crowds, boats, golden hour to night, quality settings |
| 4. Rivals | Full 3-lap race: grid start, seven rivals, results, restart |
| 5. Sound and polish | Engine, tunnel echo, crowd, sparks, smoke, heat haze, menus |

At each stop: driven laps, a frame-rate reading, screenshots, and a list of what is not working or not tested.

## Main risks

- **60 fps at 1080p** is the hardest promise. I will measure at every stop, not at the end.
- **Handling** needs your hands. I can test lap times and stability, but not whether it feels good.
- **Gamepad:** I can fake one in tests. A real one needs you.
