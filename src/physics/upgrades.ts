import { CAR, type CarSpec } from './params.ts';

/** Parts the player can develop with prize money. Each has three steps, and each step changes the car's real figures. */
export const UPGRADE_KEYS = ['power', 'aero', 'grip', 'battery', 'armour'] as const;
export type UpgradeKey = (typeof UPGRADE_KEYS)[number];
export type Upgrades = Record<UpgradeKey, number>;
export const UPGRADE_STEPS = 3;
export const noUpgrades = (): Upgrades => ({ power: 0, aero: 0, grip: 0, battery: 0, armour: 0 });

type Upgrade = {
  name: string;
  what: string;
  costs: [number, number, number];
  steps: [string, string, string];
  apply: (c: CarSpec, level: number) => void;
};
export const UPGRADES: Record<UpgradeKey, Upgrade> = {
  power: {
    name: 'Power unit',
    what: 'More pull in every gear. You feel it most on the long straights.',
    costs: [700, 1400, 2600],
    steps: ['4% more power', '8% more power', '12% more power'],
    apply: (c, n) => {
      c.power *= 1 + 0.04 * n;
    },
  },
  aero: {
    name: 'Wings and floor',
    what: 'Presses the car into the road, so fast corners can be taken faster.',
    costs: [900, 1800, 3200],
    steps: ['2% more downforce', '4% more downforce', '6% more downforce'],
    apply: (c, n) => {
      c.downforce *= 1 + 0.02 * n;
    },
  },
  grip: {
    name: 'Suspension',
    what: 'Keeps the tyres flatter on the road. Helps braking, slow corners and getting away.',
    costs: [1100, 2200, 3800],
    steps: ['0.8% more grip', '1.6% more grip', '2.4% more grip'],
    apply: (c, n) => {
      c.tyreF = { ...c.tyreF, mu: c.tyreF.mu * (1 + 0.008 * n) };
      c.tyreR = { ...c.tyreR, mu: c.tyreR.mu * (1 + 0.008 * n) };
    },
  },
  battery: {
    name: 'Battery',
    what: 'A longer boost that recharges sooner under braking.',
    costs: [600, 1200, 2200],
    steps: ['Boost lasts 12% longer', 'Boost lasts 27% longer', 'Boost lasts 46% longer'],
    apply: (c, n) => {
      c.ersDrain *= 1 - 0.105 * n;
      c.ersRegen *= 1 + 0.12 * n;
    },
  },
  armour: {
    name: 'Bodywork',
    what: 'Wings and radiators survive bigger knocks before they break.',
    costs: [500, 1000, 1800],
    steps: ['15% less damage', '30% less damage', '45% less damage'],
    apply: (c, n) => {
      c.fragile *= 1 - 0.15 * n;
    },
  },
};

/** The player's car with its upgrades fitted. The standard car is never changed, so rivals keep their own figures. */
export function specFor(u: Upgrades, base: CarSpec = CAR): CarSpec {
  if (UPGRADE_KEYS.every((k) => !u[k])) return base;
  const c: CarSpec = { ...base };
  for (const k of UPGRADE_KEYS) if (u[k]) UPGRADES[k].apply(c, u[k]);
  return c;
}
/** Price of the next step, or null when the part is fully developed. */
export const nextCost = (u: Upgrades, k: UpgradeKey): number | null =>
  u[k] >= UPGRADE_STEPS ? null : UPGRADES[k].costs[u[k]];
