import type { CarSpec } from './params.ts';

/** What a set of parts adds up to, in figures a driver would ask for. Worked out from the car's own physics numbers. */
export type Figures = {
  /** km/h */ top: number;
  /** Seconds from rest to 200 km/h. */ launch: number;
  /** Sideways g at 250 km/h. */ corner: number;
  /** Metres to stop from 300 km/h. */ stop: number;
  /** Seconds of boost in a full battery. */ boost: number;
  /** Share of a standard knock the car takes. */ knock: number;
};
const G = 9.81;
export function figures(c: CarSpec): Figures {
  const mu = (c.tyreF.mu + c.tyreR.mu) / 2,
    load = (v: number) => c.mass * G + c.downforce * v * v,
    grip = (v: number) => ((mu * load(v)) / c.mass) * (1 - c.tyreR.loadLoss),
    air = (v: number) => (c.drag * v * v + c.rolling) / c.mass;
  let top = 60;
  while (c.power / top > c.drag * top * top + c.rolling && top < 130) top += 0.05;
  let v = 0,
    launch = 0;
  const dt = 0.005;
  while (v < 200 / 3.6 && launch < 20) {
    v += (Math.min(grip(v) * 0.62, c.power / Math.max(v, 8) / c.mass) - air(v)) * dt;
    launch += dt;
  }
  let s = 0;
  v = 300 / 3.6;
  while (v > 0 && s < 400) {
    s += v * dt;
    v -= (grip(v) * 0.94 + air(v)) * dt;
  }
  return {
    top: top * 3.6,
    launch,
    corner: grip(250 / 3.6) / G,
    stop: s,
    boost: 1 / c.ersDrain,
    knock: c.fragile,
  };
}
