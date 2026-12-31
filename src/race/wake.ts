import { clamp, smooth } from '../core/maths.ts';
import type { Car } from '../physics/car.ts';
/** How deep car `me` sits in the hole in the air behind `lead`: 1 right on its tail, fading out over about 60 m. */
export function wakeOf(me: Car, lead: Car) {
  const L = me.circuit.length,
    gap = (((lead.centre.s - me.centre.s) % L) + L) % L;
  if (gap > 62 || gap < 2) return 0;
  const width = 1.15 + gap * 0.022,
    side = me.centre.lat - lead.centre.lat;
  return (
    clamp((1 - gap / 62) * 1.25) *
    Math.exp(-((side / width) ** 2)) *
    smooth(22, 45, Math.min(me.speed, lead.speed))
  );
}
