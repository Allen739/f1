import type { TyreSpec } from './tyre.ts';
/** One car. SI units. Tuned for feel first; see tests/physics.test.ts for the numbers it must meet. */
export const CAR = {
  mass: 790, yawInertia: 980, rollInertia: 150, pitchInertia: 900,
  a: 1.93, b: 1.57, trackF: 1.6, trackR: 1.54, cgHeight: 0.3, wheelRadius: 0.36, wheelInertia: 1.5,
  // body corners for wall contact, from the centre of mass
  nose: 2.95, tail: 2.45, halfWidth: 0.98,
  springF: 190e3, springR: 175e3, dampF: 11.5e3, dampR: 11e3, barF: 84e3, barR: 56e3, restLoadDrop: 0,
  downforce: 3.35, aeroFront: 0.455, drag: 0.78, rolling: 180,
  power: 760e3, idle: 4000, redline: 12200, shiftUp: 11900, shiftDown: 8600, shiftTime: 0.045, engineBrake: 420,
  gears: [0, 12.9, 9.55, 7.55, 6.2, 5.1, 4.3, 3.68, 3.05], reverse: 3.6, driveline: 1.35,
  brakeTorque: 14200, brakeBias: 0.575, diffLock: 260,
  steerMax: 0.42,
  // battery boost: extra power in watts, share of the battery used per second, and how fast braking refills it
  ersPower: 120e3, ersDrain: 0.3, ersRegen: 0.42,
  /** Share of every knock the bodywork and engine take. 1 is the standard car; 0 cannot be damaged. */
  fragile: 1,
  tyreF: { mu: 1.70, loadRef: 2600, loadLoss: 0.075, peakAngle: 0.108, peakRatio: 0.105, slide: 0.76 } as TyreSpec,
  tyreR: { mu: 1.755, loadRef: 2900, loadLoss: 0.075, peakAngle: 0.112, peakRatio: 0.125, slide: 0.82 } as TyreSpec,
};
export type CarSpec = typeof CAR;
