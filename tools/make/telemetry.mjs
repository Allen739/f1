// Works out the quick lap the menus chart for every circuit, from the same racing line the rivals drive.
// Run after changing a circuit or the car: node tools/make/telemetry.mjs
import { writeFileSync } from 'node:fs';
import { Circuit } from '../../src/track/circuit.ts';
import { VENUES } from '../../src/track/venues.ts';
import { racingLine } from '../../src/track/line.ts';
import { defaultPace as PACE } from '../../src/rivals/driver.ts';
const SAMPLES = 150,
  out = {};
for (const v of VENUES) {
  const c = new Circuit(2, v),
    line = racingLine(c, PACE),
    at = (a, i) => a[Math.floor((i / SAMPLES) * c.n) % c.n];
  let t = 0;
  const cum = [0];
  for (let i = 0; i < c.n; i++) {
    t += (c.step * (1 - line.off[i] * c.k[i])) / line.speed[i];
    cum.push(t);
  }
  out[v.id] = {
    speed: Array.from({ length: SAMPLES }, (_, i) => Math.round(at(line.speed, i) * 3.6)),
    height: Array.from({ length: SAMPLES }, (_, i) => +at(c.h, i).toFixed(1)),
    share: Array.from(
      { length: SAMPLES + 1 },
      (_, i) => +(cum[Math.min(c.n, Math.floor((i / SAMPLES) * c.n))] / t).toFixed(4),
    ),
    time: +t.toFixed(1),
    length: Math.round(c.length),
  };
}
writeFileSync(new URL('../../src/ui/telemetry.json', import.meta.url), JSON.stringify(out));
for (const [k, v] of Object.entries(out))
  console.log(k, `${v.time} s, ${Math.min(...v.speed)} to ${Math.max(...v.speed)} km/h`);
