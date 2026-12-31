# Audio

How every sound in Aftergrid is made while you play, without a single audio file.

[Back to the documentation hub](../README.md)

Engines, tyres, wind, rain, crashes and menu clicks are built from oscillators and noise with the browser's Web Audio API. It all lives in one class, [`Sound`](../../src/audio/sound.ts), which imports nothing else from the game. Synthesis suits a racing game: an engine note has to follow engine speed exactly, and a recording can only be stretched.

## How it is driven

- **Starting.** Browsers do not allow sound until the player does something, so `unlock()` builds everything on the first key, click or tap. Before that every call does nothing, which also keeps tests quiet.
- **Each frame.** [`main.ts`](../../src/main.ts) calls `update()` with a `SoundFrame`: engine speed, throttle, road speed, tyre slip, wheel spin, wake, kerbs, knocks, wear, boost, wetness and the nearest rivals.
- **No clicks.** Values glide to their targets and never jump, so there are no pops at any frame rate.
- **Single events.** Cues such as the start lights are separate calls: `cue()`, `fanfare()`, `tick()`, `buy()` and so on.

## Signal path

```
engines ─┐
         ├─ master ─ compressor ─ speakers
world ───┘
menus and cues ───────────────── speakers
```

| Bus            | What plays through it                                        | Volume setting |
| -------------- | ------------------------------------------------------------ | -------------- |
| Engines        | Your engine, the boost whine, rival engines, the tunnel echo | Engine         |
| World          | Tyres, wind, kerbs, crowd, rain, steam, knocks               | Effects        |
| Menus and cues | Clicks, start lights, warnings, the fanfare                  | Effects        |

Menus and cues skip the master, because pausing silences the master and the menus must still click. The compressor (threshold −14 dB, ratio 5 to 1) keeps a crash in a pack from distorting.

Each setting runs from 0 to 1 and is squared before use, because ears hear ratios and not differences. Without that, the top half of a slider would seem to do nothing. **Volume** acts on everything. The defaults are 0.8 for volume, 0.8 for engine and 0.9 for effects.

## Your engine

Three oscillators, two saws and a square an octave down, run at slightly odd ratios (1, 0.5 and 1.503) so the note has some roughness. They pass through a low-pass filter, then a soft clipper.

- **Pitch** follows engine speed: `rpm / 60 × 1.55` for the main oscillator.
- **Brightness** follows load. The filter opens with throttle, so lifting off sounds different from pulling, even at the same engine speed.
- **Wear** makes the note quieter. Past 40% wear it also wavers. A failed engine drops to a whisper.
- **Boost** adds a separate rising electric whine, a saw and a triangle through a band-pass filter.

In a tunnel the engine feeds a delay of 135 ms that repeats and fades. It opens as you go under the roof.

## Rival engines

The two nearest cars each get a voice. The rest are silent.

- **Distance** sets loudness, `0.2 / (1 + (d / 9)^1.7)`, and dulls the tone.
- **Side** sets the stereo position. It returns to the middle as a car comes level at close range, so nothing jumps from ear to ear.
- **Closing speed** bends the pitch by the Doppler effect: up as a car nears, down as it leaves.

`heard()` in `main.ts` picks the cars and works these out. A voice stays with its car until that car is no longer one of the nearest two.

## The road and the air

All six come from the same kind of looped noise, each through its own filter.

| Layer | Filter                     | Driven by                                             |
| ----- | -------------------------- | ----------------------------------------------------- |
| Tyres | Band-pass, 600 to 3,600 Hz | Slip beyond the limit and sideways slide, once moving |
| Wind  | Low-pass, up to 2,800 Hz   | Speed, plus more in another car's wake                |
| Kerb  | Band-pass at 150 Hz        | Kerb contact and speed                                |
| Crowd | Band-pass at 620 Hz        | Louder in a race than in practice                     |
| Steam | High-pass at 2,600 Hz      | A coolant leak                                        |
| Rain  | Band-pass at 5,200 Hz      | How wet it is, and louder with speed                  |

The tyre layer is there to be driven by. It starts just past peak grip, so you can hear the limit.

## Knocks

A hit on a wall, or a hard hit on a car, is a falling low tone with a burst of noise over it. A lighter touch between cars is a shorter, higher clank. Both get louder with speed of impact. They are held at least 0.11 s and 0.09 s apart, so one long scrape does not pile up into a roar.

## Cues

| Sound                              | When                                                   |
| ---------------------------------- | ------------------------------------------------------ |
| Short tone at 440 Hz               | Each start light                                       |
| Rising tone, 880 to 1,320 Hz       | Go                                                     |
| Two falling notes                  | A mechanical warning                                   |
| Falling tone with a crack of noise | Bodywork tears off                                     |
| Dry tick                           | The menu selection moves                               |
| Rising click, falling click        | Choose, go back                                        |
| Two low notes                      | A choice that is not allowed                           |
| Two rising notes                   | A part bought                                          |
| Four rising notes, or two          | First, or second and third, in a race or in qualifying |

The tick is deliberately flat and quiet, so holding a direction in a long list never turns into a tune.

## What is not there

- There is no music and no speech.
- The crowd does not react to single events such as a pass.
- Rival tyres and crashes away from your car make no sound. Only their engines do.

## Changing it

`Sound.status()` reports whether audio is supported, unlocked, muted or paused. The test hook exposes it as `window.aftergrid.audio`. No test listens, so judge changes by ear, with a rival alongside and in the Port Maren tunnel.
