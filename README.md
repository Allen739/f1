# Aftergrid

A street and circuit racer across three invented venues: the Port Maren harbour streets, Estadio Sol stadium park and Pinar Airfield. Three laps, eight cars, golden hour to night. Three.js, TypeScript, Vite. No downloaded models, fonts, textures or sounds.

All five stops are in and playable: driving feel, track, environment, rivals, and sound and polish. See [docs/PLAN.md](docs/PLAN.md).

## Play

```bash
npm install
npm run dev
```

Open http://localhost:5180 and select **Grand Prix** for three laps against seven rivals. You start sixth. **Free practice** (Enter) keeps the sparring car as a non-contact ghost. Choose a circuit from the title panel with **Circuit** or **V**; each venue has its own scenery, track map and lap record. Lap records, championship points and credits are saved locally.

- **Rivals** cycles through Club, Pro (default) and Elite before the race. The field uses the same car physics at every level. Difficulty changes target speeds. Grand Prix rivals do not receive speed boosts based on player position. A spun rival can recover after getting stuck, subject to the same clear-lane check and time penalty as the player.
- **Lighting** cycles through the changing evening sky, sunset, night and day. You can also change it while paused.
- **ERS** (MGU-K boost): hold **X** on keyboard, **L3** on a gamepad or **ERS** on touch to add up to 120 kW while accelerating. The HUD battery gauge drains in yellow while deploying, turns red when low, and refills under braking or off throttle. An empty battery delivers no boost; damage, including an engine failure, cuts deployment. Rivals use the same battery and deployment rules and will not boost into a car directly ahead.
- **Crashes** can twist the wings, reduce downforce and increase drag. Recover with R to repair the car at a cost of three seconds. The HUD shows damage for each wing. Front damage affects turn-in and rear damage reduces stability. If you cross the line with penalties, rivals retain their chance to beat your corrected time. Restarting clears damage.
- **Showcase** cycles between front, profile and rear camera angles using the numbered button beside Lighting. In the race, orange markers on the left and right warn of cars alongside or in a blind spot.

### Keys

| Key | | Key | |
|---|---|---|---|
| Arrows or WASD | Steer, throttle, brake | C | Camera: chase, cockpit, TV |
| Space | Brake | B | Look behind |
| X | Hold for ERS boost | R | Recover and repair, +3 s penalty |
| Q, E | Gears, with auto gears off | H | Driving helps on or off |
| T | Sparring car on or off | G | Quality |
| F | Frame-rate meter | Esc or P | Pause |
| Backspace | Hold to restart | V | Change circuit on the title |
| Enter | Start, or press the focused control | | |

In menus, arrow keys or Tab move through controls, Enter or Space presses, and Escape goes back. Title and pause panels list the controls too.

**Gamepad:** triggers are pedals, left stick steers, bumpers change gear, L3 holds ERS boost, A presses, B goes back. Camera, recover, driving help, restart, ERS boost and look-behind buttons can be rebound under **Assists, feel & gamepad**.

**Touch:** the first touch turns on the on-screen controls (or add `?touch` to the address). Steering pads, brake and gas pedals, the ERS boost button, and CAM / TOW / pause buttons appear while driving; the pads are hidden in menus.

Add `?gl` to force WebGL 2, `?venue=estadio-sol` or `?venue=pinar-airfield` to open a circuit directly, `?fixed` to stop the picture getting softer when frames run late, or `?touch` to force touch controls.

### Options and saved data

The title and pause panels cover quality, sound, driving helps (steering, traction, ABS and auto gears separately), steering response, stick dead zone, field of view and gamepad bindings. Settings, including the selected circuit, are remembered in local storage under `aftergrid`; older shapes and the earlier working-title keys migrate and corrupt data falls back to defaults. Each circuit's all-time best lap and ghost trace live under `aftergrid.best.<venue>`; older single-record keys migrate to Port Maren. Championship points, wins and credits live under `aftergrid.career`.

### Sound

Engine, ERS electric whine, tyres, kerbs, impacts, slipstream wind, tunnel echo, crowd and menu cues are all synthesised in the browser with WebAudio. There are no audio files. The sound starts on your first key or click, pauses with the game, and has a Sound switch in the menu.

## Where things are

| Folder | What it does | Uses Three.js |
|---|---|---|
| `src/physics` | Tyres, car, driving helps, key ramps. 120 steps a second | no |
| `src/track` | The circuit, its surface and the racing line | no |
| `src/rivals` | Robot drivers and teams | no |
| `src/race` | Lights, laps, sectors, slipstream, contact, grid races, saved best | no |
| `src/render` | City, cars, finishing pass, effects, cameras, time of day | yes |
| `src/audio` | WebAudio synthesis | no |
| `src/ui` | Keys, gamepad, touch, display, menus, settings | no |

## Test

`npm test` runs the headless physics and race-rule checks. The browser tests need `npm run dev` running and Chrome installed:

| Command | What it checks |
|---|---|
| `npm run flow` | A whole session with real key presses, fake gamepad, pause, recover, cameras and audio cues |
| `npm run menu` | Dialogs, keyboard focus and Tab, sliders, saved panel sections, results table |
| `npm run touch` | Touch layouts and driving controls at phone landscape, phone portrait and tablet sizes |
| `npm run venues` | Live circuit switching, per-venue menus, maps, records and reload persistence |
| `node tests/laps.ts` | Ideal and driven lap times |
| `node tests/tvcam.ts` | TV cameras never lose the car (no browser needed) |
| `node tests/person.ts` | A delayed keyboard driver finishes three laps cleanly |
| `node tests/pad.ts` | Gamepad steering, dead zone and feel limits |
| `node tests/browser/live.mjs gl 14 "fixed=1&skip=4"` | Real frame rate. Use `gpu` for WebGPU |
| `node tests/browser/passes.mjs gl 45` | Time per drawing pass, 45 seconds into a lap |
| `node tests/browser/shots.mjs out gl "" town@33 tv@52:tv` | Screenshots at chosen seconds |

## Assets and licences

Everything is made in code: cars, venue scenery, lettering, sky, sea, effects and sound. No fonts, textures, models or audio files are downloaded or bundled. The interface uses the browser's installed condensed sans fonts, with the system monospace for the frame meter. Build tools: Three.js and Vite (MIT), TypeScript and Playwright (Apache 2.0).
