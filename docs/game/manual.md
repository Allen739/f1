# Player manual

How to start Aftergrid, find your way round the menus, drive the car and win a season.

[Back to the documentation hub](../README.md)

![The main menu, with your car and driver beside the list of choices](../images/home.webp)

**In this manual:** [Start the game](#start-the-game) · [Your first ten minutes](#your-first-ten-minutes) · [Menus](#menus) · [Controls](#controls) · [Season](#season) · [Single race](#single-race) · [Time trial](#time-trial) · [Garage](#garage) · [Look around](#look-around) · [The race display](#the-race-display) · [Pause, repair and restart](#pause-repair-and-restart) · [Options](#options) · [Driving tips](#driving-tips) · [Saved progress](#saved-progress) · [Troubleshooting](#troubleshooting)

## Start the game

You need [Node.js](https://nodejs.org) 22.18 or later and a current desktop or mobile browser. From the project folder:

```bash
npm install
npm run dev
```

Open <http://localhost:5180>. To play the finished build instead:

```bash
npm run build
npm run preview
```

Then open <http://localhost:5181>.

The game draws with WebGPU where the browser offers it and with WebGL 2 everywhere else. You do not have to choose. If you play on a laptop, plug the charger in, because the graphics chip may run slower on battery.

### Address options

Add these to the end of the address, for example `http://localhost:5180/?venue=estadio-sol&view=cockpit`.

| Option                                                | What it does                                              | Remembered |
| ----------------------------------------------------- | --------------------------------------------------------- | ---------- |
| `venue=port-maren`, `estadio-sol` or `pinar-airfield` | Opens the game at that circuit                            | Yes        |
| `quality=low`, `medium` or `high`                     | Sets the picture quality                                  | Yes        |
| `view=chase`, `cockpit` or `tv`                       | Sets the camera                                           | Yes        |
| `touch`                                               | Shows the touch controls straight away                    | No         |
| `fixed`                                               | Stops the game softening the picture when frames run late | No         |
| `gl`                                                  | Uses WebGL 2 even if WebGPU is available                  | No         |

Remembered options are saved as if you had picked them in the menus.

## Your first ten minutes

1. Choose **Look around**, pick a circuit and step through its four views.
2. Choose **Time trial** and set **With you** to **Practice car**. Follow it for a few laps to learn where to brake.
3. Choose **Season** and take the qualifying lap for round one.
4. Race. Rivals start on **Club**, the friendliest setting, and every driving help starts switched on.
5. Spend your winnings in the **Garage**.

## Menus

The main menu has six choices.

| Choice          | What it is                                                                           |
| --------------- | ------------------------------------------------------------------------------------ |
| **Season**      | Six rounds against seven rivals. Qualify, race, score points and earn credits        |
| **Single race** | Any circuit, weather, light, length and grid slot. Pays credits but no season points |
| **Time trial**  | You against the clock, with a ghost, a practice car or nobody                        |
| **Garage**      | Spend credits on the car and choose its paint                                        |
| **Look around** | See every circuit before you race on it                                              |
| **Options**     | Driving help, controls, picture and sound                                            |

The bar along the top shows your season and round, your place in the championship and your credits. On a phone it shows only the credits. The line along the bottom explains the choice you have selected.

| To do this            | Keyboard                  | Gamepad             | Mouse or touch                     |
| --------------------- | ------------------------- | ------------------- | ---------------------------------- |
| Move up and down      | `↑` `↓`, `W` `S` or `Tab` | D-pad or left stick | Point at a line                    |
| Change a value        | `←` `→` or `A` `D`        | D-pad or left stick | Press the arrows, or drag a bar    |
| Select                | `Enter` or `Space`        | A                   | Click or tap                       |
| Go back               | `Esc` or `Backspace`      | B                   | **Back**, in the bar along the top |
| Change tab in Options | `Q` `E`                   | LB RB               | Click or tap the tab               |

## Controls

### Keyboard

| Key                                        | Action                               |
| ------------------------------------------ | ------------------------------------ |
| `↑` or `W`                                 | Accelerate                           |
| `↓`, `S` or `Space`                        | Brake, and reverse from a standstill |
| `←` `→` or `A` `D`                         | Steer                                |
| `X` (hold)                                 | Battery boost                        |
| `B` (hold)                                 | Look behind                          |
| `C`                                        | Change camera: chase, cockpit, TV    |
| `R`                                        | Repair the car, for 3 seconds        |
| `E` or left `Shift`                        | Gear up, with automatic gears off    |
| `Q` or left `Ctrl`                         | Gear down, with automatic gears off  |
| `H`                                        | All driving help on or off           |
| `P` or `Esc`                               | Pause                                |
| `G`                                        | Picture quality: low, medium, high   |
| `F`                                        | Frame meter                          |
| `Backspace` (hold for about half a second) | Restart the run                      |

### Gamepad

Any gamepad your browser recognises as a standard one works. The names below are the Xbox ones.

| Button                              | Action                               | Can be changed |
| ----------------------------------- | ------------------------------------ | -------------- |
| RT                                  | Accelerate                           | No             |
| LT                                  | Brake, and reverse from a standstill | No             |
| Left stick                          | Steer                                | No             |
| RB                                  | Gear up, with automatic gears off    | No             |
| LB                                  | Gear down, with automatic gears off  | No             |
| Start                               | Pause                                | No             |
| L3 (press the left stick)           | Battery boost                        | Yes            |
| R3 (press the right stick)          | Look behind                          | Yes            |
| Y                                   | Change camera                        | Yes            |
| B                                   | Repair the car, for 3 seconds        | Yes            |
| X                                   | All driving help on or off           | Yes            |
| Back (hold for about half a second) | Restart the run                      | Yes            |

To move an action to another button, open **Options**, **Controls**. A and Start stay with the menus and cannot be given another job. The pad shakes when you hit something, ride a kerb or slide the tyres, if your browser supports it.

You can switch between keyboard and gamepad at any time. The one you touched last is in charge.

### Touch

![Aftergrid on a phone, with steering on the left and pedals on the right](../images/phone.webp)

The driving controls appear the first time you touch the screen.

| Control               | Where              | Action                                                        |
| --------------------- | ------------------ | ------------------------------------------------------------- |
| Left and right arrows | Bottom left        | Steer                                                         |
| **Go**                | Bottom right       | Accelerate                                                    |
| **Brake**             | Bottom right       | Brake, and reverse from a standstill                          |
| Battery button        | Above the pedals   | Battery boost while held                                      |
| **−** and **+**       | Above the steering | Gear down and up. Only there with automatic gears off         |
| Camera button         | Top left           | Change camera                                                 |
| Spanner button        | Top left           | Repair the car, for 3 seconds. Turns red when there is damage |
| Pause button          | Top left           | Pause                                                         |

To keep the road clear, the touch display leaves out the running order, the circuit map and the tyre colours.

### Reverse

With automatic gears, come to a stop, press the brake again and hold it. Press the accelerator to go forward. With gears by hand, change down from first when the car has almost stopped.

## Season

![The season screen, with the standings and the six rounds](../images/season.webp)

A season is six rounds. You visit every circuit twice, in different light. Round four is wet, and rain arrives during round six. The screen shows the calendar, and the [race rules](race-rules.md#the-season) list it in full.

Each round works the same way.

1. **Qualify.** You join the track already rolling, a short run before the line. The clock starts when you cross it and the session ends when you cross it again. Your time against the seven rivals decides your grid slot. You can try as often as you like and you keep your best slot. If you skip qualifying, you start eighth.
2. **Set the rivals and the damage.** Club, Pro or Elite, and Full, Light or Off. You can change both before every round.
3. **Race.** Points go down to eighth place. Prize money depends on your place and on how strong the rivals are.
4. **Spend.** Visit the garage before the next round.

If you leave a race before the end, the round does not count and you can run it again. Your grid slot is kept.

After round six the leader on points is champion. Winning the season unlocks a paint. The next season starts with a clean table and the same car, and your rivals arrive a little faster.

See the [race rules](race-rules.md) for points, prize money and tie-breaks.

## Single race

![Setting up a single race, with the starting grid and the distance](../images/setup.webp)

Pick a circuit, then set up the race.

| Setting       | Choices                                                          | Starts as         |
| ------------- | ---------------------------------------------------------------- | ----------------- |
| **Laps**      | 1, 3, 5, 8, 12                                                   | 3                 |
| **Grid slot** | 1st to 8th. You can also click a slot in the picture of the grid | 6th               |
| **Rivals**    | Club, Pro, Elite                                                 | Club              |
| **Light**     | Sunset into night, Clear day, Dusk, Night                        | Sunset into night |
| **Weather**   | Dry, Rain on the way, Wet                                        | Dry               |
| **Damage**    | Full, Light, Off                                                 | Full              |

The panel beside the settings shows the race distance, roughly how long it takes, the grip to expect, and what a win pays.

**Sunset into night** follows the leader: the sun goes down as the race goes on, and the last lap is under the lamps. **Rain on the way** starts dry and soaks the road by about two thirds distance.

## Time trial

There is no finish. Drive as many laps as you like and leave from the pause menu. Choose your company with **With you**.

| Choice           | What you get                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| **Ghost**        | Your best lap at this circuit drives round with you. You need one lap on the board first                 |
| **Practice car** | A quick car to follow. It waits if it gets far ahead, you can drive through it, and its slipstream works |
| **Nobody**       | The circuit to yourself                                                                                  |

Every circuit keeps one best lap, whatever the weather or the parts on your car. Laps from races and qualifying count too, so a good race lap can become your next ghost.

Light and weather that change over a race also change here. They follow the number of laps last set for a single race, which is three unless you changed it.

## Garage

![The garage, with five upgrades on the left and the figures they change](../images/garage.webp)

Credits come from races. The garage has five parts with three steps each. The strip of figures shows what the next step would change. Buying is immediate and cannot be undone.

| Part                | What it helps                              | Step 1                 | Step 2      | Step 3      |
| ------------------- | ------------------------------------------ | ---------------------- | ----------- | ----------- |
| **Power unit**      | Pull in every gear, most on long straights | 4% more power, 700     | 8%, 1,400   | 12%, 2,600  |
| **Wings and floor** | Fast corners                               | 2% more downforce, 900 | 4%, 1,800   | 6%, 3,200   |
| **Suspension**      | Braking, slow corners and getting away     | 0.8% more grip, 1,100  | 1.6%, 2,200 | 2.4%, 3,800 |
| **Battery**         | A longer boost that recharges sooner       | Lasts 12% longer, 600  | 27%, 1,200  | 46%, 2,200  |
| **Bodywork**        | Surviving knocks                           | 15% less damage, 500   | 30%, 1,000  | 45%, 1,800  |

Percentages are totals, not extras: step 3 of the power unit is 12% over the standard car. The whole list costs 25,000 credits. This is what it adds up to.

| Figure                    | Standard car | Every part fitted |
| ------------------------- | ------------ | ----------------- |
| Top speed                 | 354 km/h     | 368 km/h          |
| 0 to 200 km/h             | 4.63 s       | 4.42 s            |
| Cornering at 250 km/h     | 4.93 g       | 5.25 g            |
| Stop from 300 km/h        | 101 m        | 96 m              |
| Boost from a full battery | 3.3 s        | 4.9 s             |

Upgrades work in every mode. Rivals never get them.

### Paint

There are eight paints. Six are open from the start: **Signal red**, **Harbour blue**, **Lemon ice**, **Agave**, **Whitewash** and **Last light**. Two are earned.

- **Night shift** opens when you win any race, in the season or a single race.
- **Champion's gold** opens when you win a season.

You can try a locked paint on in the garage, but the car goes back to your own colours when you move on. The menus take their highlight colour from your paint.

## Look around

![A circuit page with its map, corner names and speeds](../images/circuit.webp)

Pick a circuit to see its map, its lap length, its corners and the speed all the way round a quick lap. Select it to visit. Each circuit has four views, and you can change the light and the weather in each one. **Race at** the circuit takes you straight to setting up a race there. The [venue guide](venues.md) describes all twelve views.

## The race display

![Racing at Port Maren with the full race display](../images/race.webp)

| Where         | What it shows                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Top left      | Your place and the lap. Below it, the running order with each team's emblem and the gap in seconds to the car in front of it |
| Top right     | Lap clock, three sectors, best lap and last lap. Below them, how far you are ahead of or behind your best lap                |
| Top middle    | The next named corner, which way it goes and how far off it is, from 230 metres out                                          |
| Middle        | Start lights, messages, and a yellow arrow on either side when a rival is alongside                                          |
| Bottom left   | The circuit map. You are the arrow, rivals are dots in their team colours                                                    |
| Bottom right  | Shift lights, gear, speed, battery, accelerator and brake, and the four tyres                                                |
| Bottom middle | **Slipstream**, when you are close enough behind another car to gain from it                                                 |

### What the colours mean

| Item                       | Colour                     | Meaning                                     |
| -------------------------- | -------------------------- | ------------------------------------------- |
| Sectors                    | Purple                     | The quickest anyone has gone in this run    |
|                            | Green                      | Your own best, but a rival has gone quicker |
|                            | Yellow                     | Slower than your best                       |
| Gap to your best lap       | Green, with a minus        | You are ahead of it                         |
|                            | Yellow, with a plus        | You are behind it                           |
| Shift lights               | Filling green, yellow, red | Engine speed is rising                      |
|                            | All yellow                 | Nearly time to change up                    |
|                            | All purple                 | Change up now                               |
| Tyres                      | Blue                       | Cool, with full grip                        |
|                            | Green                      | Warm                                        |
|                            | Yellow                     | Hot, and losing grip                        |
|                            | Red                        | Sliding                                     |
| Battery                    | Green                      | Ready                                       |
|                            | Purple                     | In use                                      |
|                            | Red                        | Below 15%                                   |
| Arrow in the running order | Green, pointing up         | That car has just gained a place            |
|                            | Red, pointing down         | That car has just lost a place              |

When the car is damaged, a red box on the right says what is wrong. Percentages show condition, as they do on the pause screen, so 100% is a healthy part. In a time trial with the practice car, a line on the right shows how far ahead or behind it is.

### Cameras

**Chase** sits behind the car and is the easiest to learn with. **Cockpit** puts you in the seat. **TV** follows you from cameras beside the track and is better for watching than for racing.

![The view from the cockpit](../images/cockpit.webp)

## Pause, repair and restart

![The pause screen, with the running order and the condition of the car](../images/pause.webp)

The pause screen shows the running order and the condition of your car. From here you can resume, restart, open the options or leave. Restarting or leaving a race asks you to press twice. The game also pauses by itself when you switch to another window or tab.

**Repair** puts the car back on the road where it is, facing the right way and rolling, with everything mended and the battery full. It adds 3 seconds to the lap. It needs a clear space: if the message says **Traffic nearby, try again**, wait a moment. A repair costs 3 seconds even if nothing is broken, so use it when you are stuck or losing more than that. The [damage guide](damage.md) helps you decide.

**Restart** takes you back to the start of the run and costs nothing. In a season you can restart a race as often as you like, because only a finished race counts.

## Options

### Driving

| Option                | What it does                                                           | Starts as |
| --------------------- | ---------------------------------------------------------------------- | --------- |
| **Steering help**     | Keeps the front tyres at their best angle and nudges you off the walls | On        |
| **Traction help**     | Stops the rear wheels spinning as you accelerate                       | On        |
| **Brake help**        | Stops the wheels locking, so you can brake and steer at once           | On        |
| **Automatic gears**   | Changes gear for you                                                   | On        |
| **Steering response** | How sharply the car answers, from 0.5 to 1.8                           | 1.0       |
| **Camera**            | Chase, Cockpit or TV                                                   | Chase     |

### Controls

**Stick dead zone** sets how far the stick moves before the car reacts, from 2% to 20%. Raise it if the car drifts on its own. To move a gamepad action, select it and press the button you want. If another action already has that button, the two swap. The page also shows the full control list for whatever is in your hands.

### Picture

| Option            | What it does                                                              | Starts as |
| ----------------- | ------------------------------------------------------------------------- | --------- |
| **Quality**       | Low, Medium or High. Changes sharpness, shadows and the size of the crowd | High      |
| **Field of view** | 50° to 74°. Wider feels faster and shows more road beside you             | 60°       |
| **Frame meter**   | Shows frames per second while you drive                                   | Off       |

If frames run late, the game softens the picture by itself and sharpens it again when there is time. See [performance](../engineering/performance.md) for how that works.

### Sound

Turn everything off at once, or set **Everything**, **Engine** and **Effects** separately. Effects covers tyres, knocks, wind and menu sounds.

## Driving tips

- **Brake in a straight line, early.** Port Maren has yellow boards at 100 and 50 metres before its four biggest stops. The other two circuits have them before their sharpest corners.
- **Trust the fast corners.** Air presses the car down harder the faster you go. Quick corners hold more speed than you expect and slow ones hold less.
- **Boost where the road is straight.** A full battery lasts 3.3 seconds. Hard braking refills it quickest, so spend it on the straight before a big stop.
- **Use the slipstream, then leave it.** Air behind another car helps you down the straight and costs grip in the corner. Pull out before you brake.
- **Take some kerb, not all of it.** Kerbs have a little less grip than the road and the painted ground beyond has much less.
- **Treat a wet road as a different circuit.** It has a fifth less grip, and wet kerbs are worse. Brake earlier and stay off the paint. Every rival has the same problem.
- **Look after the front wing.** It is the first thing to meet the car in front, and the car turns less well without it.
- **Buy for the next circuit.** Power suits Pinar Airfield. Suspension suits the slow corners of Port Maren. Bodywork is the cheapest and forgives the walls.

![Racing in the wet at night](../images/rain.webp)

## Saved progress

The game saves by itself in your browser: options, best laps with their ghosts, your season, credits, upgrades and paint. Nothing is sent anywhere, and nothing follows you to another browser or computer. In a private window it may last only for that visit.

There is no reset button. To start again, clear the site's data in your browser settings. This removes everything at once and cannot be undone.

## Troubleshooting

| Problem                                  | What to do                                                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Aftergrid could not start**            | Load it again. If it stops at the same place, turn on graphics acceleration in the browser settings and close other heavy pages |
| No sound                                 | Press a key or click once: browsers keep pages silent until you do. Then check **Options**, **Sound**                           |
| The picture goes soft                    | Frames were running late. Plug the charger in, close other programs or choose a lower **Quality**                               |
| The gamepad does nothing                 | Press any button with the page in front. Some older pads are not recognised as standard ones and will not work                  |
| The car pulls to one side with a gamepad | Raise the **Stick dead zone**                                                                                                   |
| The car pulls to one side after a crash  | The bodywork is bent. Repair it                                                                                                 |
| The car is stuck in first gear           | **Automatic gears** is off. Turn it on, or change gear with `E` and `Q`, the bumpers, or **−** and **+** on a touch screen      |
| Touch controls are missing               | Touch the screen once, or add `?touch` to the address                                                                           |
| No ghost in a time trial                 | Set **With you** to **Ghost** and finish one lap at that circuit                                                                |
| Best laps or credits are gone            | You may be in another browser, another address or a private window. Each keeps its own                                          |

Next: [race rules](race-rules.md), [venue guide](venues.md) and [damage and repair](damage.md).
