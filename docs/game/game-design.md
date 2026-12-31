# Game design

What Aftergrid is trying to be, the ideas behind it, and how its parts fit together.

[Back to the documentation hub](../README.md)

## The idea

**Aftergrid is a short, honest motor race that opens in a browser tab.** You drive for a one-car team against seven rivals at three invented circuits. A race lasts a few minutes. The sun goes down while you drive it. Between races you spend what you won on a car that gets a little better each time.

![Eight cars racing through Port Maren](../images/race.webp)

The game is aimed at two kinds of player. One has ten minutes and a keyboard, and wants to be in a race quickly. The other wants to find another tenth of a second in the same corner for an hour. Both should feel that the car did what they asked.

## Principles

| Principle                            | What it means in the game                                                                                                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The car comes first**              | Grip builds, peaks and falls away, so the limit can be felt before it is crossed. Driving help makes that easier to reach on a keyboard. It never drives for you, and every part of it can be switched off |
| **Everyone plays by the same rules** | Rivals drive the standard car with the same tyres, battery, damage and weather as yours. They do not slow down to wait for you or speed up to catch you                                                    |
| **Mistakes cost time, not the race** | Anything can be mended on track for 3 seconds. A bad corner hurts, but you always have a reason to keep going                                                                                              |
| **Every number is real**             | The garage shows figures worked out from the car itself. An upgrade changes how the car drives, not a score on a card                                                                                      |
| **One screen, one decision**         | Each menu asks one question and explains the selected answer in a sentence                                                                                                                                 |
| **The place is a character**         | Light, weather, crowds and landmarks change how a circuit feels, and help you learn where you are                                                                                                          |

## How it plays

### One race

1. **Before.** Qualifying is a single lap from a rolling start. It takes about a minute and decides where you begin.
2. **The start.** Five lamps, eight cars, and one racing line into the first corner.
3. **The middle.** Traffic, slipstreams and the battery. You use energy on the straights and win it back under braking.
4. **The end.** The light or the weather has changed, the car may be hurt, and the last lap has to be the good one.
5. **After.** A result, points, credits, and one decision about what to buy.

### One season

Six rounds visit each circuit twice. The second visit is never the same as the first: the light is different, and later rounds bring rain. The [race rules](race-rules.md) have the calendar and the points.

### Many seasons

Rivals gain 0.6% in pace each season, up to 1.8%. A complete car is worth about 1.7% of a quick lap at Port Maren and 3.2% at the other two circuits, before counting its longer boost. Progress is felt, but a careless driver in a fast car can still be beaten.

![The garage](../images/garage.webp)

## Ways to play

| Mode            | Its job                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------- |
| **Season**      | The heart of the game. Gives every race a reason                                             |
| **Single race** | The race you feel like, set up on one screen. Pays credits, so it still counts for something |
| **Time trial**  | Learning and improvement. The ghost shows exactly where you gain and lose                    |
| **Look around** | A place to enjoy the circuits without driving, and to see them in other light                |

## Difficulty

Difficulty comes from four separate choices, so players can make the game easier in the way they need.

| Choice                                              | Who it helps                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| **Rivals**: Club, Pro, Elite                        | Anyone who wants a closer or a kinder race. Pay rises with the challenge |
| **Driving help**: steering, traction, brakes, gears | New drivers and keyboard players. Using it costs nothing                 |
| **Damage**: Full, Light, Off                        | Players who are still finding the walls                                  |
| **Grid slot** in a single race                      | Players who want to practise overtaking, or to lead from the front       |

A new game starts on Club, with all help on and full damage.

## Progression and economy

| Source or cost                 | Credits           |
| ------------------------------ | ----------------- |
| A win on Club, Pro, Elite      | 840, 1,200, 1,680 |
| Last place on Club, Pro, Elite | 140, 200, 280     |
| Fastest lap                    | 150               |
| The first step of each part    | 500 to 1,100      |
| Every step of every part       | 25,000            |

- **The first purchase comes early.** One win on Pro pays for the first step of any part. One win on Club pays for the first step of the power unit, the battery or the bodywork.
- **The last one is a long way off.** Winning all six rounds on Pro with every fastest lap pays 8,100 credits, so a complete car takes just over three perfect seasons, or fewer with single races in between.
- **No upgrade is a trap.** Parts only ever improve the car. The choice is about order, and the circuits suggest one.
- **Gains are small on purpose.** A complete car is 14 km/h faster at the top end and stops 5 metres sooner from 300 km/h. It helps a good lap. It does not replace one.
- **Style is earned.** Two of the eight paints are rewards for a first win and a first title.

There is nothing to buy with real money.

## The rivals

Seven rivals each have a name, an emblem, a pace and a temperament. Vega is the quickest, Sable will defend hardest, and Quill never will. They always finish qualifying close to the same order, so players learn who to watch and when they have really improved.

They race fairly. They leave room for a car alongside, commit to one side when passing and brake rather than hit you. They also make contact, bend their wings and break down.

## Look and sound

**The world** is warm, bright and Mediterranean by day: pale walls, long shadows, deep water. As the race goes on it turns through dusk to a night of floodlights and lit windows. Rain takes the colour out of the sky and puts it on the road.

![Two cars at night, lit by the floodlights at Estadio Sol](../images/night.webp)

**The cars** carry strong, simple colours and one emblem each, so you can tell who is ahead at a glance. The same emblem appears on every table and in the running order.

**The menus** are black, with white text, thin rules and a single highlight taken from your own paint. The lettering was drawn for the game. Colour is kept for things that mean something: purple for the quickest, green for better, yellow for slower, red for trouble.

**The race display** follows television coverage of motor racing. What you need in a corner is large and near the edge of the road. Everything else waits.

**The sound** is made live from the state of the car. The engine, tyres, wind, kerbs, rain and crowd all follow what is happening, so listening is a real help.

More in [visuals](../engineering/visuals.md), [audio](../engineering/audio.md) and [interface](../engineering/interface.md).

## What it leaves out

These are choices, so that the rest can be done well.

| Not in the game               | Why                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| Playing online                | The game runs entirely in your browser, with no server and no account                      |
| Pit stops, fuel and tyre wear | Races last a few minutes. The battery and the weather already give you something to manage |
| Setting up the car in detail  | Upgrades are simple and permanent. Time goes into driving, not menus                       |
| Penalties for contact         | Damage and lost time are punishment enough                                                 |

## Where to read more

| Topic                             | Page                                                 |
| --------------------------------- | ---------------------------------------------------- |
| How to play                       | [Player manual](manual.md)                           |
| Points, prizes, timing and rivals | [Race rules](race-rules.md)                          |
| The circuits                      | [Venue guide](venues.md)                             |
| Breaking and mending the car      | [Damage and repair](damage.md)                       |
| How the car behaves               | [Driving physics](../engineering/driving-physics.md) |
| How the game is built             | [Architecture](../engineering/architecture.md)       |
