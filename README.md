<p align="center">
  <img src="docs/images/logo.svg" width="88" alt="">
</p>

<h1 align="center">Aftergrid</h1>

<p align="center">
  A formula-style racing game that runs in the browser.<br>
  Three circuits, eight cars, a full season, and not one downloaded asset.
</p>

<p align="center">
  <a href="https://github.com/Allen739/f1/actions/workflows/checks.yml"><img src="https://github.com/Allen739/f1/actions/workflows/checks.yml/badge.svg" alt="Checks"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-black" alt="MIT licence"></a>
  <a href="https://threejs.org"><img src="https://img.shields.io/badge/three.js-r188-black" alt="Three.js r188"></a>
</p>

<p align="center">
  <img src="docs/images/race.webp" alt="Chasing a rival through the old town of Port Maren by day, with the race display on screen">
</p>

Aftergrid is a complete racing game and an experiment in how far Three.js can go on an ordinary laptop. The cars, streets, crowds, sky, typeface, engine note and tyre smoke all come from code in this repository.

|                                                                                                                                                        |                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Estadio Sol at night, seen from a trackside camera](docs/images/night.webp) <br> **Estadio Sol.** Fast sweeps around a floodlit stadium.             | ![Racing at Port Maren at night in the rain](docs/images/rain.webp) <br> **Rain.** Less grip, spray from the car ahead, lamps on the wet road.     |
| ![The view from the cockpit at Pinar Airfield](docs/images/cockpit.webp) <br> **The cockpit.** One of three cameras, with a chase and a TV view.       | ![The garage, with the camera on the front wing](docs/images/garage.webp) <br> **The garage.** Spend prize money on five parts of the car.         |
| ![The main menu, with the driver beside the car](docs/images/home.webp) <br> **The paddock.** Every menu works with keys, a gamepad, a mouse or touch. | ![A map of Port Maren coloured by speed](docs/images/circuit.webp) <br> **The circuits.** Maps and speed charts come from laps the real car drove. |

## Play

You need [Node.js](https://nodejs.org) 22.18 or newer and a recent version of Chrome.

```bash
git clone https://github.com/Allen739/f1.git aftergrid
cd aftergrid
npm install
npm run dev
```

Open <http://localhost:5180> and pick **Season** or **Single race**.

|                   | Keyboard           | Gamepad           |
| ----------------- | ------------------ | ----------------- |
| Steer             | Arrow keys or A, D | Left stick        |
| Accelerate        | Up or W            | Right trigger     |
| Brake             | Down, S or Space   | Left trigger      |
| Battery boost     | X                  | Left stick, press |
| Change camera     | C                  | Y                 |
| Repair, 3 seconds | R                  | B                 |
| Pause             | Esc or P           | Start             |

Phones and tablets get on-screen controls. The [player manual](docs/game/manual.md) covers everything else.

## What is in it

- **A season.** Six rounds over three circuits, with qualifying, points, prize money and rivals who get quicker each year.
- **Cars that behave.** Physics runs 120 times a second. You feel braking points, grip fading, slipstream, kerbs and a wet road.
- **Fair rivals.** Seven drivers use the same physics, battery and damage rules as you. They overtake, make mistakes and are never sped up to catch you.
- **Damage that matters.** Lose a front wing and the car stops turning in. Stop to repair it and you lose three seconds.
- **Three places to race.** A harbour city that climbs into its old town, a stadium park and a coastal airfield, by day, at sunset, at night, or through all three in one race.
- **Driving help.** Steering, traction, braking and gears can each be helped or left to you.

## How it is made

Three.js r188 with its WebGPU renderer and node materials, WebGL 2 where WebGPU is missing, TypeScript and Vite. There is no game engine, no physics library and no interface framework.

| Folder        | What lives there                                                          |
| ------------- | ------------------------------------------------------------------------- |
| `src/physics` | The car: tyres, wings, engine, gearbox, battery, damage                   |
| `src/track`   | Circuits, the racing line, kerbs and walls                                |
| `src/race`    | Sessions, laps, contact, seasons, saved careers                           |
| `src/rivals`  | The seven other drivers                                                   |
| `src/render`  | Everything you see: city, cars, people, sky, sea, rain, the final picture |
| `src/audio`   | Engine, tyres, crowd and echo, all synthesised                            |
| `src/ui`      | Menus, race display, input, typeface                                      |
| `tools`       | Scripts that generate assets, measure speed and show menus on their own   |
| `tests`       | Physics, rules, season and corridor tests, plus tests in a real browser   |

Start with the [architecture guide](docs/engineering/architecture.md), then read [how the picture is drawn](docs/engineering/visuals.md) and [what it costs](docs/engineering/performance.md). All the documentation is listed in [docs](docs/README.md).

## Where it stands

- It is developed and tested in Chrome on Linux. Other browsers are untested.
- The aim is 60 frames a second at 1080p on a Ryzen 3 3200U with Vega 3 graphics. High quality is not there yet: frames take 20 to 22 ms where 16.7 is needed, so the game lowers its own resolution to keep up. The [performance guide](docs/engineering/performance.md) has the numbers.
- There is no multiplayer, and saved progress stays in your browser.

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to set up, what to check and how the code is organised. Please also read the [code of conduct](CODE_OF_CONDUCT.md).

## Licence

[MIT](LICENSE). Every team, driver and sponsor is invented. Aftergrid is not connected to Formula 1 or to any real team or brand.
