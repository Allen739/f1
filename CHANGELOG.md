# Changelog

What changed in Aftergrid, newest first. Entries with a code in brackets are single commits.

The project has no numbered release yet (`package.json` says 0.0.0), so everything is under Unreleased. For how things work now, see the [documentation](docs/README.md). Older entries describe the game as it was then.

## Unreleased

### 1 January 2027

- The renderer skips an extra full-frame copy and shares texture reads in the car and wet road shaders. High keeps full resolution and four-sample antialiasing.
- Fixed scenery shadows disappearing as the renderer built a map over six frames.

### 31 December 2026

**Open the project up**

- A new README, a contributing guide, a code of conduct, issue and pull request forms, and checks that run on every pull request.
- The documentation is rewritten and sorted into [playing](docs/README.md#playing) and [building](docs/README.md#building).
- Early concept art, prototypes and scripts nobody used are gone. The rest are sorted by what they do: `tools/make`, `tools/measure` and `tools/gallery`.
- New browser tests for the menus, a whole race, every circuit, and touch.
- Added: a **Back** button on every screen, gear buttons for touch, and the damage setting on the season screen.
- Added: glass in the mirrors, and less glare in the cockpit when the sun is behind you.
- Changed: the race display shows the condition of the car, as the pause screen does. It used to show damage.
- Changed: restarting with a gamepad needs the button held, as it does on a keyboard. Giving an action a button that is taken swaps the two.
- Changed: a new picture quality changes the shadows at once.
- Fixed: lap lengths in the menus were slightly short.
- Fixed: two fans on the pit building's roof floated in the wrong place.
- Fixed: a rival's engine failure told you to press R.
- Fixed: a repair before the line in qualifying said it cost 3 seconds. It costs nothing.

**Redraw the interface** (`d9b7ea4`)

- Every menu row has an icon from one drawn set, and each team has an emblem.
- Cars on the grid, in the garage and in the damage panel are pictures of the real model.
- Circuit maps are tilted to show the hills and coloured by speed.
- Switches, bars and the grid now move in place.
- The race display gains shift lights, tyre temperatures on a small car, and marks for places won and lost. It has a phone layout that keeps buttons clear of the figures.
- Fixed: distant water no longer breaks into speckle, and the garage camera stays on the track side of the fence.
- Added `tools/gallery`, which shows any screen without loading the game.

**Make it rain** (`af0db75`)

- Overcast light, falling streaks, ripples, spray, drops on the lens, and lamplight running down a wet road.

**Hold the frame rate** (`1df1b57`)

- Scenery shadows are drawn over six frames, so they no longer cause a hitch.
- Fine detail is drawn only nearby, and the finished picture is sharpened.
- A new tool measures frame cost at the graphics chip's real clock speed.

**Model the car and driver in detail** (`7b25190`)

- Shaped wings, undercut sidepods, turbine wheel covers, and a driver in a race suit who stands by the car.

**Fill the world** (`27421af`)

- A pit building, roofed grandstands, bridges, screens, real trees, hills, a new stadium and a better crowd.
- A planner places them, checking each against the road, the ground and what is already built.
- Building the scenery is about three times faster. Cars are drawn shape first, so paint is worked out once per pixel.

**Relight the world** (`8cd44d4`)

- Baked clouds, textured asphalt, clear-coat paint with printed liveries, floodlights, motion blur and soft backgrounds behind the menus.

**Clear the road** (`0926fe8`)

- Fixed: grandstands at Estadio Sol and Pinar Airfield, a floodlight and a crane stood on the road.
- Fixed: a car's flanks could pass through the inside of a curved wall. They are now checked as well as its ends.
- Sponsor boards bend with curved walls.
- A new test proves that nothing solid stands inside the walls.

**Take the menus and race display dark** (`8c55f08`)

- Adds lap telemetry, sector colours and figures for the car.

**Rebuild every menu** (`596447c`)

- A six-round season with qualifying and standings. Rivals get faster each year.
- A garage with five parts and eight paints.
- Single races with their own options.
- A time trial against the ghost of your best lap.
- A live timing tower, rival engines you can hear, and separate sound levels.
- Rivals finish the race after you do, so results show times they really set.
- The game's own typeface.

### 30 December 2026

- **Look around before racing** (`2b56393`): a tour of the circuit before you drive it.
- **Battery boost** (`aa393ee`): extra power from a battery that drains and refills. Rivals use it too. Added to the race display, touch controls and gamepad.
- **Two more circuits** (`10a3120`): Estadio Sol and Pinar Airfield, with switching while the game runs.

### 29 December 2026

- **Car** (`57bb855`): detailed bodywork, wheels, cockpit and material.
- **Surroundings** (`277cfb8`): layered clouds, surf, streets, housing, harbour shipping and the hill town.

### 28 December 2026

- **Damage** (`016de5d`): bodywork that comes off, mechanical wear, faults and repairs.
- **Effects** (`5674222`): soft smoke, dust, steam, oil, flames and sparks.
- **Aftergrid** (`b59b66b`): the game gets its name, having been "saltline" until now. Also a new white-city look, a broadcast-style display and fairer racing.

### 27 December 2026

- **A complete race** (`80cbefb`): rivals, race rules, sound, changing light, touch controls, accessibility and braking boards.

### 26 December 2026

- **First hand-over** (`54791e2`): a cheaper finishing pass, a layered race display and measured frame rates.
- **City drawing** (`2cc4e48`): the city becomes one multi-draw per material, and TV cameras are placed by what they can see. Fixes to the menu, tunnel and captions.
- **Driving feel** (`c547fc4`): car physics, sessions, the first renderer in TSL, controls and display.
- **Plan** (`206b0b4`): the first circuit and three art directions.
