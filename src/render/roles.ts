/** Palette slots. Every surface points at a slot, never at a raw colour, so the whole world can change mood at once. */
export const ROLE = {
  ROAD: 0, PAINT: 1, KERB_A: 2, KERB_B: 3, CONCRETE: 4, QUAY: 5, GRASS: 6, FAR1: 7, WALL1: 8, WALL2: 9, WALL3: 10, WALL4: 11,
  ROOF: 12, ROOF2: 13, GLASS: 14, TREE: 15, TRUNK: 16, METAL: 17, LIGHTMETAL: 18, ACC1: 19, ACC2: 20, ACC3: 21, TYRE: 22,
  CARBON: 23, SKIN: 24, HULL: 25, LAMP: 26, RAIN: 27, FAR2: 28, TREE2: 29, STONE: 30, SHUTTER: 31,
  CAR0: 32, // 8 cars, 3 slots each
} as const;
export const ROLES = 56;
export const FLAG = { GLOW: 1, FAR: 2, NOHATCH: 4, NOLINE: 8 } as const;
export const SIGNS = ['PORT MAREN', 'ODA FERRIES', 'MAROLA SODA', 'NINE BELLS COFFEE', 'KITEFIN', 'AFTERGRID GP', 'TAMARIND TYRES', 'CALDER & VOSS'];
