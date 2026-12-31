# Aftergrid documentation

Everything about the game, from how to drive it to how it is drawn.

![The main menu, with the driver standing beside the car](images/home.webp)

## Playing

| Guide                               | What it answers                                                          |
| ----------------------------------- | ------------------------------------------------------------------------ |
| [Player manual](game/manual.md)     | How do I start, drive, set up a race, use the garage and change options? |
| [Circuits](game/venues.md)          | Where can I race, and what should I watch for at each corner?            |
| [Race rules](game/race-rules.md)    | How do qualifying, points, prize money, penalties and seasons work?      |
| [Damage and repair](game/damage.md) | What breaks, what does it do to the car, and what does fixing it cost?   |
| [Game design](game/game-design.md)  | What is the game trying to be, and why does it work the way it does?     |

## Building

| Guide                                                       | What it answers                                                       |
| ----------------------------------------------------------- | --------------------------------------------------------------------- |
| [Architecture](engineering/architecture.md)                 | How do the parts fit together, and where does a change belong?        |
| [Driving physics](engineering/driving-physics.md)           | How are tyres, wings, engine, battery and contact simulated?          |
| [Visuals](engineering/visuals.md)                           | How is a frame drawn, from the city mesh to the final picture?        |
| [Performance](engineering/performance.md)                   | What does a frame cost, how is it kept down, and how do I measure it? |
| [Audio](engineering/audio.md)                               | How is every sound made without a sound file?                         |
| [Interface](engineering/interface.md)                       | How do the menus, race display, icons, typeface and input work?       |
| [Testing](engineering/testing.md)                           | What is tested, and how do I run it?                                  |
| [Assets and licensing](engineering/assets-and-licensing.md) | Where does every asset come from, and which licences apply?           |

## The project

- [Contributing](../CONTRIBUTING.md): how to set up, make a change and send it.
- [Changelog](../CHANGELOG.md): what changed and when.
- [Code of conduct](../CODE_OF_CONDUCT.md)
- [Licence](../LICENSE): MIT.

## How these pages are kept

- They describe what the game does now. If a page and the code disagree, the page is wrong: please fix it or open an issue.
- Distances are in metres, speeds in km/h unless a page says otherwise.
- Pictures come from the real game with `node tools/make/screenshots.mjs`, so they can be retaken after a visual change.
