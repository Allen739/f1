# Driving physics

How the car moves: its figures, tyres, air, engine, battery, contact, driving help and the drivers that share it.

[Back to the documentation hub](../README.md)

![A race under way](../images/race.webp)

The rules of a race are in [race rules](../game/race-rules.md), and what breaks and why is in [damage](../game/damage.md). This page covers the car itself. Everything here is plain TypeScript with no Three.js in it, so a whole race can run in Node without a screen. That is how the [tests](testing.md) work.

## Where to look

| File                                                                           | What it holds                                                       |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| [`params.ts`](../../src/physics/params.ts)                                     | The standard car, as one object of SI figures                       |
| [`car.ts`](../../src/physics/car.ts)                                           | The car: suspension, tyres, engine, battery, gearbox, walls, damage |
| [`tyre.ts`](../../src/physics/tyre.ts)                                         | The grip curve and load sensitivity                                 |
| [`keys.ts`](../../src/physics/keys.ts)                                         | Turns on-and-off keys into smooth controls                          |
| [`help.ts`](../../src/physics/help.ts)                                         | Lane help, which leans away from walls                              |
| [`upgrades.ts`](../../src/physics/upgrades.ts)                                 | What each garage part changes                                       |
| [`figures.ts`](../../src/physics/figures.ts)                                   | Turns a set of parts into figures a driver would ask for            |
| [`surface.ts`](../../src/track/surface.ts)                                     | What is under a wheel: height, grip, kerb or grass                  |
| [`line.ts`](../../src/track/line.ts)                                           | The racing line and its speeds                                      |
| [`contact.ts`](../../src/race/contact.ts), [`wake.ts`](../../src/race/wake.ts) | Car against car, and slipstream                                     |
| [`driver.ts`](../../src/rivals/driver.ts)                                      | The driver used by rivals, the practice car and the tests           |

## The clock

Physics runs at a fixed 120 steps a second (`STEP`), and each step works the suspension and tyres twice. A fixed step means the car behaves the same on a 30 Hz and a 144 Hz screen, and a test checks exactly that.

[`FixedClock`](../../src/core/loop.ts) turns uneven display frames into whole steps. It never runs more than 12 steps for one frame, so after a long stall the game slows down instead of jumping. The picture is blended between the last two steps, which keeps motion smooth at any refresh rate.

Axes: map `x` is east and `y` is north. In the car's own frame `x` is forward and `y` is left. A positive steering value turns left.

## The standard car

These are the values in `CAR`. The player and all seven rivals use the same object unless the player has fitted parts.

| Group          | Figures                                                                                                              |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| Mass           | 790 kg; yaw, roll and pitch inertia 980, 150 and 900 kg m²                                                           |
| Layout         | Centre of mass 1.93 m behind the front axle and 1.57 m ahead of the rear, 0.3 m high; track 1.6 m front, 1.54 m rear |
| Body           | 2.95 m of nose, 2.45 m of tail, 0.98 m to each side                                                                  |
| Wheels         | 0.36 m radius; 1.5 kg m² each, plus 0.9 for a driven one                                                             |
| Springs        | 190,000 N/m front, 175,000 rear                                                                                      |
| Dampers        | 11,500 N s/m front, 11,000 rear                                                                                      |
| Anti-roll bars | 84,000 N/m front, 56,000 rear                                                                                        |
| Air            | Downforce 3.35 v², 45.5% of it at the front; drag 0.78 v²; rolling resistance 180 N                                  |
| Engine         | 760 kW, idle 4,000 rpm, redline 12,200, automatic up-shift at 11,900                                                 |
| Gears          | 12.9, 9.55, 7.55, 6.2, 5.1, 4.3, 3.68, 3.05; reverse 3.6; final drive 1.35                                           |
| Brakes         | 14,200 N m in total, 57.5% to the front                                                                              |
| Steering       | At most 0.42 rad at the wheels                                                                                       |
| Battery        | 120 kW extra; a full charge drains at 0.3 a second                                                                   |

Standing still, the front axle carries about 3,480 N and the rear about 4,270 N, so 45% of the weight is at the front. At 60 m/s (216 km/h) the downforce is 12,060 N, about one and a half times the car's weight. This is why fast corners can be taken so much harder than slow ones.

`figures.ts` estimates what that adds up to. The garage shows these, worked out from the same parameters with a simpler sum than the full simulation:

|                         | Standard car | Every part fitted |
| ----------------------- | ------------ | ----------------- |
| Top speed               | 354 km/h     | 368 km/h          |
| 0 to 200 km/h           | 4.6 s        | 4.4 s             |
| Cornering at 250 km/h   | 4.9 g        | 5.3 g             |
| Stopping from 300 km/h  | 101 m        | 96 m              |
| Boost in a full battery | 3.3 s        | 4.9 s             |
| Share of a knock taken  | 100%         | 55%               |

### Garage parts

Each part has three steps. `specFor()` copies the standard car before changing it, so upgrades never reach the rivals.

| Part            | Each step                                           | Prices in credits   |
| --------------- | --------------------------------------------------- | ------------------- |
| Power unit      | 4% more power                                       | 700, 1,400, 2,600   |
| Wings and floor | 2% more downforce                                   | 900, 1,800, 3,200   |
| Suspension      | 0.8% more tyre grip                                 | 1,100, 2,200, 3,800 |
| Battery         | 10.5% slower drain, 12% faster refill under braking | 600, 1,200, 2,200   |
| Bodywork        | 15% less damage from a knock                        | 500, 1,000, 1,800   |

## Road, kerbs and grass

[`circuit.ts`](../../src/track/circuit.ts) turns a venue's list of corners into a closed loop sampled about every 2 m. The plan is smoothed 14 times and the height 160 times, so corners flow and crests are gentle. Kerbs appear on their own wherever the road bends more tightly than a 150 m radius.

`probe()` answers one question: what is under this point? It returns the distance round the lap, the offset from the middle, height, slope and grip.

| Surface | Where                                  | Grip | Height                                               |
| ------- | -------------------------------------- | ---- | ---------------------------------------------------- |
| Road    | Up to `half` from the middle           | 1.00 | The road                                             |
| Kerb    | The next 1.45 m, where there is a kerb | 0.93 | A ramp up to 55 mm, with ridges of 22 mm every metre |
| Apron   | Everything else inside the walls       | 0.84 | The road                                             |

| Circuit        | Half width | Wall from the middle |
| -------------- | ---------- | -------------------- |
| Port Maren     | 7 m        | 9.3 m                |
| Estadio Sol    | 8 m        | 10.4 m               |
| Pinar Airfield | 8.4 m      | 10.8 m               |

### Rain

`wetGrip()` removes up to 20% of the grip on a soaked road and 36% on a painted kerb. It applies to every tyre, to the limit the steering help works from, and to the speeds drivers aim for. A wet race is soaked from the start. In a changeable race the road is dry until 28% of the way through and soaked by 62%. Qualifying is always dry in changeable weather, so the grid is decided on equal terms.

## Suspension

For each wheel the car finds the ground, works out how far the spring is squeezed and how fast, and adds up the load:

```
load = static load + spring × squeeze + damper × rate + bar × (squeeze − other side's squeeze)
```

The damper's part is held between −5,200 and 7,000 N and the total between 0 and 16,000 N. The four loads then push the body up, pitch it and roll it. Load moving forward under braking and outward in a corner comes from this and is not scripted. If a spring is squeezed more than 31 mm above 35 m/s, the floor touches the road and sparks fly.

## Tyres

Each tyre has one number for how hard it is working. Slip along the tyre and slip across it are each divided by the value at which that tyre grips best, then combined into `rho`. At `rho` 1 the tyre gives its most.

|                           | Front     | Rear      |
| ------------------------- | --------- | --------- |
| Peak grip (`mu`)          | 1.70      | 1.755     |
| Reference load            | 2,600 N   | 2,900 N   |
| Best slip angle           | 0.108 rad | 0.112 rad |
| Best slip ratio           | 0.105     | 0.125     |
| Grip kept in a long slide | 76%       | 82%       |

`gripCurve()` rises to the peak with no slope at the top, then falls away. The flat top is deliberate: the car goes quiet at the limit before it lets go, so a driver can feel it. The rear keeps more grip in a slide than the front, so a power slide can be held.

Grip per newton falls as load rises (`muAt`, load loss 0.075), so four evenly loaded tyres beat two overloaded ones. The most a tyre can give is then:

```
most = mu × load × surface × rain × heat × damage
```

- **Heat.** A tyre starts at 0.55. Grip is full between 0.35 and 0.72, falls by up to 7.5% as it overheats towards 1.15, and by up to 3% when it is cold.
- **Damage.** A bent axle costs up to 6%.

Wheel spin is solved implicitly, so it stays stable at any speed. A limited-slip differential passes up to 1,500 N m from the faster rear wheel to the slower one.

## Air and slipstream

Drag slows the car and downforce presses it down, both with the square of speed. Broken wings and a missing nose or cover cost downforce and add drag. The exact shares are in [damage](../game/damage.md).

`wakeOf()` measures how deep a car sits in the hole in the air behind another. It works from 2 to 62 m behind, in a lane that widens with distance, and only when both cars are quick. Fully in the wake, a car has 36% less drag, 20% less downforce and a little less of it at the front. That is the trade in slipstreaming: faster on the straight, less grip in the corner that follows.

## Engine, gearbox and battery

Engine torque follows a curve that is capped so that power never passes 760 kW. First gear and reverse model a slipping clutch, so the engine can sit in its power while the car pulls away.

With automatic gears on, the box shifts up at 11,900 rpm unless the wheels are spinning, and down when the lower gear would run below 9,800 rpm, or 11,200 when braking. It also looks at road speed, so locked wheels do not send it down to first. To reverse, stop, let go of the brake and press it again for a quarter of a second. With manual gears a down-shift that would over-rev is refused.

An up-shift takes 45 ms and a down-shift 27 ms. A worn gearbox makes both up to 2.8 times slower. A worn engine loses up to half its torque, and a failed one gives none.

The battery is a charge from 0 to 1:

|                                                | Rate                                |
| ---------------------------------------------- | ----------------------------------- |
| Boost held, on the throttle, in a forward gear | Drains 0.3 a second and adds 120 kW |
| Braking                                        | Refills up to 0.42 a second         |
| Coasting                                       | Refills up to 0.08 a second         |
| Any other time, boost not held                 | Refills 0.025 a second              |

Engine wear cuts the boost by up to 40%. The battery is full after every start, repair and restart.

## Walls and other cars

Walls stand at a fixed distance from the middle of the road. Eight points on the body are checked: four at the ends and four along the flanks. The flanks matter because the inside of a tight wall can bulge between the nose and the tail. A point that crosses the wall is pushed back out, keeps 12% of its speed into the wall as bounce, and scrapes with a friction of 0.22.

Cars are treated as boxes. `collide()` skips pairs more than 7 m apart, or more than 1.3 m apart in height, so a car on a bridge cannot hit one below. It then finds the smallest overlap, places the contact point on the touching faces, and gives both cars an equal and opposite push. The point matters: a hit on the corner spins a car, and a hit square on does not. Both cars feel the knock through `impact()`, which is where [damage](../game/damage.md) begins.

## Driving help

The four aids are separate and all start on. They change what the driver asks for and never add grip.

| Aid      | What it does                                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Steering | The stick asks for front tyre slip near the best angle, and the wheels follow the direction of travel. It eases off as the rear starts to slide. |
| Traction | Meters engine torque so each rear tyre uses only the grip cornering has left it.                                                                 |
| Brakes   | Does the same for braking, so the car can still turn on full brakes.                                                                             |
| Gears    | Shifts for you.                                                                                                                                  |

With the steering aid on, `laneHelp()` also looks 0.62 s ahead. If the car is heading more than 5.7 m from the middle, it leans on the wheel the other way. It never steers down the middle for you.

With the aids off the car is slower to stop and can power-slide. Tests check that it still can be caught.

### Keys and sticks

A key is all or nothing, so [`rampKeys()`](../../src/physics/keys.ts) winds the wheel on over a moment. At speed a tap lands in a gentle range that is easy to correct, and leaning on the key still reaches full lock for a hairpin. Touch buttons use the same ramp. A gamepad stick is read directly, with a dead zone and a curve that is finer near the middle. Bindings are in [interface](interface.md#controls).

## The racing line and its drivers

`racingLine()` slides each point of the lap sideways, within 1.15 m of the edge of the road, until the path bends as gently as it can. It then works out the fastest speed at every point from grip, power and brakes. The result is used five times: rivals drive it, the practice car drives it, qualifying times come from it, the road is worn along it, and the menus chart it.

[`Driver`](../../src/rivals/driver.ts) follows the line through the same controls and the same car as a player. It aims 5 m plus 0.23 s ahead, scans the speeds coming up, and brakes for the slowest. It boosts only on a clear, nearly straight road with charge to spare. In the rain it blends towards a second line worked out for a wet road. What makes one rival braver or slower than another is in [race rules](../game/race-rules.md).

## Changing the car

1. Change `params.ts`.
2. Run `npm test`. [`physics.test.ts`](../../tests/physics.test.ts) states the figures the car must meet, and [`rules.test.ts`](../../tests/rules.test.ts) checks that Pro can still be won from sixth on every circuit.
3. Run `npm run measure:laps` for lap times, slow points and tyre temperatures at Port Maren, and `npm run measure:balance` for what each part is worth.
4. Run `node tools/make/telemetry.mjs`, so the speeds the menus chart match the new car.
