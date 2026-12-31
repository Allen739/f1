import { clamp } from '../core/maths.ts';

export type TyreSpec = {
  mu: number;
  loadRef: number;
  loadLoss: number;
  peakAngle: number;
  peakRatio: number;
  slide: number;
};

/**
 * Share of full grip at combined slip rho, where 1 is the peak.
 * It climbs, rounds off at the top so the limit can be felt, then falls away once the tyre slides.
 */
export function gripCurve(rho: number, slide: number) {
  if (rho < 1) return rho * (1.5 - 0.5 * rho * rho); // zero slope at the peak
  const d = (rho - 1) / 1.6;
  return slide + (1 - slide) / (1 + d * d);
}
/** Grip coefficient falls as load rises, so four evenly loaded tyres beat two heavily loaded ones. */
export const muAt = (t: TyreSpec, load: number) =>
  t.mu * clamp(1 - t.loadLoss * (load / t.loadRef - 1), 0.72, 1.12);
