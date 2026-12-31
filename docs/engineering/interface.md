# Interface

The menus, the race display and every way to control them, with the reasons they work as they do.

[Back to the documentation hub](../README.md)

![The main menu](../images/home.webp)

The interface is plain HTML, CSS and SVG over the 3D canvas, with no framework. Text stays sharp when the game lowers its own resolution, and screen readers can reach it. How to play, screen by screen, is in the [manual](../game/manual.md). This page explains how the interface is built.

## Where to look

| File                                                                       | What it holds                                                     |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [`screens.ts`](../../src/ui/screens.ts)                                    | Every menu screen, as functions from data to markup               |
| [`menu.ts`](../../src/ui/menu.ts)                                          | One selection for all devices, and updating the page in place     |
| [`hud.ts`](../../src/ui/hud.ts)                                            | The race display                                                  |
| [`input.ts`](../../src/ui/input.ts), [`touch.ts`](../../src/ui/touch.ts)   | Keyboard and gamepad, and touch                                   |
| [`icons.ts`](../../src/ui/icons.ts)                                        | Icons, team emblems, key and button caps                          |
| [`art.ts`](../../src/ui/art.ts)                                            | Circuit maps, speed charts, the starting grid, the damage picture |
| [`settings.ts`](../../src/ui/settings.ts)                                  | Defaults, checking and saving                                     |
| [`accent.ts`](../../src/ui/accent.ts)                                      | The interface wears your car's colour                             |
| [`style.css`](../../src/ui/style.css), [`menu.css`](../../src/ui/menu.css) | Colours, type and layout                                          |

## How a menu is drawn

`main.ts` builds a `MenuModel`, a plain object holding everything a menu could show. A screen function takes that model and returns markup. It keeps nothing and changes nothing. This is why [the gallery](#the-gallery) can show any screen without starting the game.

`Menu.show()` puts the markup on the page. When the same screen is shown again, it is compared with what is there and only the differences are written (`patch` and `align`). The elements survive, so CSS can animate the change: a switch slides, a bar grows, cars shuffle on the grid. Replacing the markup outright would make all of them jump, and would lose the focus.

A press travels like this:

1. The control has a name in `data-k`, such as `go:garage`.
2. `Menu` calls `use('go:garage', direction)` in `main.ts`.
3. `main.ts` changes the settings or the career, and shows the screen again.

## Screens

| Screen      | What it is for                                                                        |
| ----------- | ------------------------------------------------------------------------------------- |
| Home        | Season, Single race, Time trial, Garage, Look around, Options                         |
| Season      | The next round, the table, rivals and damage, and Qualify or Race                     |
| Circuit     | Three circuits, with a map coloured by speed and a chart of a quick lap               |
| Setup       | Laps, grid slot, rivals, light, weather and damage; for a time trial, who is with you |
| Garage      | Five parts and the paint, with the gain from the next step in green                   |
| Options     | Four tabs: Driving, Controls, Picture, Sound                                          |
| Pause       | The order, your car's condition, and resume, restart or leave                         |
| Results     | The order, points and prize money, or the qualifying sheet                            |
| Look around | Four viewpoints per circuit                                                           |
| Loading     | The circuit drawn as it loads, and what is being made                                 |

Every screen keeps the same frame: choices on the left, facts on the right, a status bar above, and one sentence below about the selected line. Because the frame never moves, you only have to learn it once. Every screen but the first has a **Back** button in the status bar, for mouse and touch.

![Setting up a race](../images/setup.webp)

Restarting or leaving a race from the pause menu needs a second press. If the game cannot start, a failure page explains what to try, offers a reload and quotes the browser's own message.

### Pictures are data

Nothing on these screens is drawn by hand from guesswork:

- **Maps** come from the circuit the physics uses, tilted so the hills show. They are coloured by the speed of a real lap.
- **That lap** is worked out from the rivals' racing line by [`tools/make/telemetry.mjs`](../../tools/make/telemetry.mjs).
- **Cars** on the grid and in the damage panel are photographs of the 3D model, taken by [`tools/make/cars.mjs`](../../tools/make/cars.mjs).
- **Garage figures** come from [`figures.ts`](../../src/physics/figures.ts), so a part never promises more than it gives.

![A circuit map, coloured by speed](../images/circuit.webp)

## The look

The palette is black, four greys and three strengths of line. Colour is kept for meaning:

| Colour           | Meaning                                |
| ---------------- | -------------------------------------- |
| Your car's paint | Your line, your car, the selected icon |
| Purple           | The quickest of anyone here            |
| Green            | Your own best, or a gain               |
| Yellow           | Slower, or a warning                   |
| Red              | Stop, or broken                        |

`accent()` takes the main colour of your paint. If that would vanish on black it uses the second colour, and it lifts dark colours until text in them can be read.

Icons share a 24-unit grid, one line weight and the same corners. Letters come from a typeface drawn for the game in three weights by [`tools/make/typeface.mjs`](../../tools/make/typeface.mjs). Sizes follow the window: menus are measured in `--m` and the race display in `--u`, so both keep their proportions on any screen.

## The race display

Each corner answers one question, so your eye always goes to the same place.

| Where        | What it shows                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Top left     | Place, lap, and all eight cars with gaps. An arrow marks a place gained or lost for 3 s.                        |
| Top right    | Lap time, three sectors, best and last lap, and how far ahead or behind your best you are. Damage appears here. |
| Bottom left  | The map, with every car on it                                                                                   |
| Bottom right | Gear, speed, rev bar, pedals, battery, and tyre heat on a small car                                             |
| Centre       | Start lights, the next corner, a car alongside, slipstream, short messages                                      |

- **Rev bar.** Changes colour at 86% and again at 95%.
- **Next corner.** Appears from 230 m away.
- **Spotter.** An arrow at the edge lights up when a car is beside you, where the camera cannot see it.
- **Tyres.** Four states: cool, warm, hot and sliding.
- **Messages.** Up to three at a time.

Changing text is the costly part, so the lap time, speed and gear are refreshed 30 times a second and most other text about 11 times. Bars and dots move with a transform, which the browser can do without laying out the page again. Nothing is written unless it has changed.

## Controls

### Keyboard

| Key                             | Driving                       | Menus                |
| ------------------------------- | ----------------------------- | -------------------- |
| Arrows, W A S D                 | Steer, accelerate, brake      | Move, change a value |
| Space                           | Brake                         | Select               |
| Enter                           |                               | Select               |
| X                               | Battery boost                 |                      |
| E or left Shift, Q or left Ctrl | Gear up, gear down            | E and Q change tab   |
| B                               | Look behind                   |                      |
| C                               | Change camera                 |                      |
| R                               | Repair the car, for 3 seconds |                      |
| H                               | All driving help on or off    |                      |
| P                               | Pause                         | Resume               |
| Escape                          | Pause                         | Back                 |
| Backspace                       | Hold for 0.55 s to restart    | Back                 |
| F, G                            | Frame meter, picture quality  |                      |

In the menus the game takes the whole keyboard, Tab included, so the browser never moves the focus somewhere unseen. If the window loses the focus while you drive, the game pauses.

### Gamepad

Any pad the browser reports with the standard layout works. The left stick steers, the triggers are the pedals, the bumpers change gear, and Start pauses. These six can be moved in Options:

| Action                   | Default |
| ------------------------ | ------- |
| Battery boost            | L3      |
| Look behind              | R3      |
| Change camera            | Y       |
| Repair                   | B       |
| Driving help             | X       |
| Restart, held for 0.55 s | Back    |

A and Start cannot be given to anything else, because the menus need them. Giving an action a button that is already taken swaps the two. The pad rumbles for knocks, kerbs and tyres at the limit.

### Touch

![The game on a phone](../images/phone.webp)

The first touch brings up the driving controls: steering on the left, pedals and battery on the right, with small buttons for camera, repair and pause. Two gear buttons join them when automatic gears are off. Each finger is followed on its own, so you can steer and brake together. Touch buttons go through the same [key ramps](driving-physics.md#keys-and-sticks) as the keyboard. `?touch` in the address shows them on a computer.

Menus have a layout for phones on their side and one for upright screens. The race display has its own phone layout that keeps the buttons clear of the figures, and a [test](testing.md) checks that nothing overlaps.

## Settings and saves

| Setting           | Default | Range                     |
| ----------------- | ------- | ------------------------- |
| Rivals            | Club    | Club, Pro, Elite          |
| Laps              | 3       | 1, 3, 5, 8, 12            |
| Grid slot         | 6th     | 1st to 8th                |
| Light             | Cycle   | Cycle, Day, Sunset, Night |
| Weather           | Dry     | Dry, Changeable, Wet      |
| Damage            | Full    | Full, Light, Off          |
| Driving help      | All on  | Each on or off            |
| Quality           | High    | Low, Medium, High         |
| Field of view     | 60°     | 50° to 74°                |
| Steering response | 1.0     | 0.5 to 1.8                |
| Stick dead zone   | 7%      | 2% to 20%                 |

Settings live in the browser's local storage. Every field is checked when it is read, so a damaged or old save falls back to a default and never breaks the game. The storage keys are in [architecture](architecture.md#saved-data).

These can be set in the address: `quality`, `view` and `venue`. For example, `?venue=estadio-sol&quality=low`.

## Accessibility

- Every menu works with a keyboard, gamepad, mouse or finger, and nothing depends on hovering.
- A menu is announced as a dialog with a name. The sentence about the selected line is read out as you move.
- Tyres and the battery have spoken labels. Decorative drawings are hidden from screen readers.
- Most states have a second sign beside colour: a place gained has an arrow, damage has words, a locked paint has a padlock. Tyre heat and sector times are the exceptions. On screen they rely on colour, although tyre heat has a spoken label.
- Steering, traction, brakes and gears can each be helped or left to you.

### Reduced motion

When the system asks for less motion, menus change without sliding, the broadcast wipe is dropped, and the markers on the map and chart are hidden. The picture has its own changes, listed in [visuals](visuals.md#reduced-motion).

## The gallery

`tools/gallery/menus.html` shows any screen with made-up results and without loading the game, which makes layout work quick. Start `npm run dev`, then open, for example:

```
http://localhost:5180/tools/gallery/menus.html?screen=garage
http://localhost:5180/tools/gallery/menus.html?screen=pause&hurt
http://localhost:5180/tools/gallery/menus.html?screen=hud&toast
```

`tools/gallery/icons.html` shows the whole icon set at two sizes.

## Adding a screen

1. Write a function in `screens.ts` that takes a `MenuModel` and returns a `Page`.
2. Add it to the `PAGES` table in the same file.
3. Give each control a `data-k` name and handle it in `use()` in [`main.ts`](../../src/main.ts).
4. Look at it in the gallery, on a wide window, on a phone on its side and upright.
5. Add it to [`menus.mjs`](../../tests/browser/menus.mjs).
