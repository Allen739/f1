# Damage and repair

What breaks, how hard you have to hit something to break it, what it costs you, and when a repair is worth 3 seconds.

[Back to the documentation hub](../README.md)

![The pause screen, with the condition of the car](../images/pause.webp)

## The short version

- Light contact is free. Nothing is damaged until a knock changes the car's speed by more than about 11 km/h in one go.
- Damage grows with the square of the knock, so one big hit is far worse than several small ones.
- Hits at the front bend the wing and damage the cooling. Hits at the back damage the engine and gearbox.
- Nothing fails at random. All damage starts with a hit.
- A damaged car keeps going until its engine fails. Your race is never over: a repair mends everything for 3 seconds.

## Damage settings

Choose **Damage** when you set up a single race or a time trial. The season uses whatever you chose last.

| Setting   | Effect                                             |
| --------- | -------------------------------------------------- |
| **Full**  | The real thing. The rest of this page describes it |
| **Light** | Every knock counts for 40%                         |
| **Off**   | Nothing breaks, on your car or on any rival's      |

The **Bodywork** upgrade cuts damage by a further 15%, 30% or 45%, for your car only.

## How a knock is measured

The game looks at how much a hit changes the speed of the car at that instant, not how fast you were going. Sliding along a wall at 250 km/h can be harmless. Meeting it nose first at 100 km/h is not.

Two more things matter.

- **Where it lands.** A hit at the very front or very back does four times the damage of one beside the driver.
- **Which side.** A hit on one corner damages that side fully and the other side of the same wing hardly at all.

Damage adds up over the race. A wing that survived the first knock may not survive the second.

## What breaks

Each front corner and each rear corner has its own damage, from 0% to 100%. Parts come off as it rises.

| Part                 | Comes off at                                       | Knock needed, standard car | With full Bodywork |
| -------------------- | -------------------------------------------------- | -------------------------- | ------------------ |
| Mirror               | 42% front corner, or 60% rear corner, on that side | 39 km/h                    | 49 km/h            |
| Bargeboards          | 50% on any corner                                  | 41 km/h                    | 52 km/h            |
| Front wing, one side | 72% on that front corner                           | 48 km/h                    | 60 km/h            |
| Rear wing            | 80% on either rear corner                          | 50 km/h                    | 63 km/h            |
| Engine cover         | 88% on either rear corner, or 88% engine damage    | 51 km/h                    | 66 km/h            |
| Nose                 | 94% on either front corner                         | 53 km/h                    | 67 km/h            |

The knock is the change of speed from a single hit square on that corner of an undamaged car, on **Full**. On **Light**, the front wing survives until about 69 km/h. Mirrors and bargeboards are only for show. The other parts cost you speed.

### Mechanical damage

| System         | Warning                                       | Caused by                         | One rear hit that does it |
| -------------- | --------------------------------------------- | --------------------------------- | ------------------------- |
| Cooling        | **Coolant leak, engine overheating** at 45%   | Mostly front hits                 |                           |
| Engine         | **Engine smoking, power down** at 60%         | Rear hits, or running with a leak | 66 km/h                   |
| Gearbox        | **Gearbox trouble, slow shifts** at 55%       | Rear hits                         | 70 km/h                   |
| Engine failure | **Engine failure, press R to repair** at 100% | Rear hits, or running with a leak | 81 km/h                   |

A front hit of about 60 km/h is enough to start a coolant leak.

## What it costs you

### Bodywork

| State of the car                       | Downforce left | Drag     |
| -------------------------------------- | -------------- | -------- |
| Front wing bent, 50%                   | 92%            | 6% more  |
| One side of the front wing gone, 72%   | 86%            | 8% more  |
| Both sides of the front wing gone, 80% | 82%            | 9% more  |
| Nose and front wing gone, 100%         | 73%            | 19% more |
| Rear wing gone, 80%                    | 73%            | 18% more |
| Rear wing and engine cover gone, 100%  | 68%            | 25% more |

Losing the front wing makes the car run wide. Losing the rear wing makes the back step out. Bent bodywork also takes up to 6% of the grip from the tyres at that end, and damage that is worse on one side pulls the steering that way.

### Engine, gearbox and cooling

- **Engine.** Power falls as damage rises, to about half just before it fails. The battery boost gets weaker too. When the engine fails, both stop and the car rolls to a halt.
- **Gearbox.** Changes take longer, up to almost three times as long, and you lose up to 18% of the power.
- **Cooling.** A leak does nothing by itself. Above 35% it slowly destroys the engine while you accelerate. A bad leak at full throttle can take a healthy engine to failure in under seven seconds. Lifting off stops it getting worse.

## How to tell

| You notice                                 | It means                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| A red box on the right of the race display | Something is damaged. It lists what is missing or how badly the front or rear is bent |
| Panels and splinters flying                | A part has just come off                                                              |
| White steam from the nose                  | A coolant leak                                                                        |
| Dark smoke from the back                   | The engine is past 55% damage                                                         |
| Flames                                     | The engine is past 90%, or has failed                                                 |
| A rough engine note                        | Engine damage                                                                         |
| The car pulls to one side                  | One side is more bent than the other                                                  |
| A message naming a rival                   | They have lost a nose, a rear wing or an engine                                       |

The race display and the pause screen both show condition, so 100% is healthy. When a wing comes off, the pause screen says **Lost**. When the engine stops, it says **Failed**. The damaged areas are lit on a picture of your car.

## Repair

Press `R`, B on a gamepad, or the spanner button on a touch screen.

1. The game looks for a clear lane at your place on the road, starting in the middle. If a rival is in the way it says **Traffic nearby, try again** and charges nothing.
2. The car is put down facing the right way, rolling at about 29 km/h.
3. Everything is mended: bodywork, engine, gearbox, cooling, tyres back to a cool start, and a full battery.
4. The lap clock gains 3 seconds.

You also lose the time it takes to get back up to speed, so the true cost is more than 3 seconds. It is smallest just after a slow corner, where you were going slowly anyway.

### Repair or carry on?

| Situation                                   | Advice                                                                            |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| Mirror or bargeboards gone                  | Carry on. The parts cost nothing, though the bent wing behind them costs a little |
| Front wing bent, a lap or less to go        | Usually carry on                                                                  |
| Front wing or nose gone, several laps to go | Repair. You lose time in every corner                                             |
| Rear wing gone                              | Repair. The car is hard to hold in fast corners                                   |
| Coolant leak                                | Repair soon. It only gets worse while you accelerate                              |
| Engine failed                               | Repair. It is the only way to keep going                                          |
| Spun or stuck, nothing broken               | Try reverse first. It is free                                                     |

Restarting the race also mends the car, but you lose the race so far.

## Rivals

Rivals take damage by the same rules. Bent bodywork, a sick engine or a slow gearbox makes them slower. They do not choose to repair: a rival stopped for two and a half seconds is put back on the road, mended, with the same 3 seconds added.

For how collisions are worked out, see [driving physics](../engineering/driving-physics.md).

Next: [race rules](race-rules.md), [venue guide](venues.md) and the [player manual](manual.md).
