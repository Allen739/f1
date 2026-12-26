import { Car, STEP, AIDS_ON, AIDS_OFF, type Controls, type Aids } from '../src/physics/car.ts';
import { Circuit } from '../src/track/circuit.ts';
import { racingLine } from '../src/track/line.ts'; import { defaultPace } from '../src/rivals/driver.ts';
const pad = Circuit.pad(), off: Aids = { ...AIDS_OFF, autoGears: true };
const run = (speed: number, secs: number, aids: Aids, f: (t: number, c: Car) => Controls, each?: (t: number, c: Car) => void | boolean, wake = 0) => { const c = new Car(pad); c.place(3000, 0, speed / 3.6); for (let i = 0; i < secs * 120; i++) { c.wake = wake; c.step(f(i * STEP, c), aids); if (each?.(i * STEP, c)) break; } return c; };
const beta = (c: Car) => Math.atan2(c.vy, Math.max(Math.abs(c.vx), 1)) * 57.3;
for (const [n, a] of [['on ', AIDS_ON], ['off', off]] as const) {
  const t: string[] = []; const g = [100, 200, 300]; run(0, 30, a, () => ({ steer: 0, throttle: 1, brake: 0 }), (s, c) => { if (g.length && c.kmh >= g[0]) { t.push(`0-${g.shift()} ${s.toFixed(1)}s`); } return !g.length; });
  let x0 = 0, dist = 0, tm = 0; run(300, 8, a, () => ({ steer: 0, throttle: 0, brake: 1 }), (s, c) => { if (!s) x0 = c.pose.x; dist = c.pose.x - x0; tm = s; return c.kmh < 80; }); console.log(`aids ${n} ${t.join(', ')} | 300-80 in ${dist.toFixed(0)} m, ${tm.toFixed(1)} s`);
}
for (const w of [0, 1]) console.log('top speed, wake', w, run(280, 40, AIDS_ON, () => ({ steer: 0, throttle: 1, brake: 0 }), undefined, w).kmh.toFixed(0));
console.log('full steer, holding speed: speed -> side g, body slip, front/rear slip');
for (const [n, a] of [['on ', AIDS_ON], ['off', off]] as const) for (const kmh of [60, 100, 160, 230, 290]) { const c = run(kmh, 4, a, (t, c) => ({ steer: Math.min(1, t * 3), throttle: Math.max(0, Math.min(1, 0.3 + (kmh / 3.6 - c.vx) * 0.4)), brake: 0 })); console.log(`  ${n} ${kmh}: ${(Math.abs(c.vx * c.yawRate) / 9.81).toFixed(2)}g at ${c.kmh.toFixed(0)}, body ${beta(c).toFixed(1)} deg, rho F ${((c.rho[0] + c.rho[1]) / 2).toFixed(2)} R ${((c.rho[2] + c.rho[3]) / 2).toFixed(2)}, loads ${[...c.load].map((x) => x.toFixed(0))}, steer ${(c.pose.steer * 57.3).toFixed(1)}`); }
console.log('situations: worst body slip, still pointing forwards?');
const sit = (name: string, kmh: number, f: (t: number, c: Car) => Controls, kick = 0) => { for (const [n, a] of [['on ', AIDS_ON], ['off', off]] as const) { let m = 0; const c = run(kmh, 4, a, f, (t, c) => { if (kick && t === 0) c.yawRate = kick; m = Math.max(m, Math.abs(beta(c))); }); console.log(`  ${n} ${name}: max ${m.toFixed(0)} deg, end ${beta(c).toFixed(1)}, ${c.kmh.toFixed(0)} km/h`); } };
sit('kicked sideways at 150, hands off', 150, () => ({ steer: 0, throttle: 0.2, brake: 0 }), 1.0);
sit('full throttle, half steer from 70', 70, (t) => ({ steer: 0.55, throttle: 1, brake: 0 }));
sit('full throttle, full steer from 90', 90, (t) => ({ steer: 1, throttle: 1, brake: 0 }));
sit('lift off mid corner at 180', 180, (t) => ({ steer: 0.85, throttle: t < 1 ? 0.6 : 0, brake: 0 }));
sit('brake and turn from 200', 200, (t) => ({ steer: t < 0.4 ? 0 : 0.7, throttle: 0, brake: t < 2 ? 0.8 : 0.2 }));
const c = new Circuit(2), l = racingLine(c, defaultPace); let at = 0; for (let i = 0; i < c.n; i++) if (Math.abs(l.k[i]) > Math.abs(l.k[at])) at = i; console.log(`tightest line radius ${(1 / Math.abs(l.k[at])).toFixed(1)} m at ${(at * c.step).toFixed(0)}; offsets`, Array.from({ length: 24 }, (_, j) => l.off[at - 24 + j * 2].toFixed(1)).join(' '), '| centre k', Array.from({ length: 12 }, (_, j) => (1 / c.k[at - 24 + j * 4]).toFixed(0)).join(' '));
