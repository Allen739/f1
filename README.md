# Saltline

A street race around an invented harbour city, drawn like a comic book. Three.js, TypeScript, Vite. No downloaded models, textures or sounds.

Work in progress: this is stop 1 of 5, driving feel. See [docs/PLAN.md](docs/PLAN.md).

## Play

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5180 and press Enter.

| Key | | Key | |
|---|---|---|---|
| Arrows or WASD | Steer, throttle, brake | C | Camera: chase, cockpit, TV |
| Space | Brake | B | Look behind |
| R | Back on the road | H | Driving help on or off |
| Backspace | Back to the grid | Q, E | Gears, with help off |
| T | Sparring car on or off | G | Quality |
| F | Frame-rate meter | Esc or P | Pause |

Gamepad: triggers for pedals, left stick to steer, bumpers for gears, Y camera, B back on the road, X driving help.

Add `?gl` to the address to force WebGL 2, or `?fixed` to stop the picture getting softer when frames run late.

## Where things are

| Folder | What it does | Uses Three.js |
|---|---|---|
| `src/physics` | Tyres, car, driving help, key ramps. 120 steps a second | no |
| `src/track` | The circuit, its surface and the racing line | no |
| `src/rivals` | The robot driver | no |
| `src/race` | Lights, laps, sectors, slipstream | no |
| `src/render` | City, cars, ink, effects, cameras | yes |
| `src/ui` | Keys, gamepad, display, menus | no |

## Test

`npm test` drives laps without a screen in a few seconds. The rest need `npm run dev` running and Chrome installed:

| Command | What it checks |
|---|---|
| `npm run flow` | A whole session with real key presses |
| `node tests/tvcam.ts` | TV cameras never lose the car (no browser needed) |
| `node tests/browser/live.mjs gl 14 "fixed=1&skip=4"` | Real frame rate. Use `gpu` for WebGPU |
| `node tests/browser/passes.mjs gl 45` | Time per drawing pass, 45 seconds into a lap |
| `node tests/browser/shots.mjs out gl "" town@33 tv@52:tv` | Screenshots at chosen seconds |
