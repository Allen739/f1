// Venue catalogue: pure data, no Three.js. The same corner lists drive physics, scenery, maps and records.

export type Corner = { x: number; y: number; h: number; r: number; name?: string };
export type VenueTheme = 'harbour' | 'stadium' | 'airfield';
export type Tunnel = { x0: number; x1: number; y0: number; y1: number; hMax: number };

export type Venue = {
  id: string;
  name: string;
  series: string;
  tagline: string;
  corners: Corner[];
  half: number;
  wall: number;
  start: { x: number; y: number };
  tunnel?: Tunnel;
  theme: VenueTheme;
};

/** Port Maren: the original White City harbour street circuit. */
export const PORT_MAREN: Venue = {
  id: 'port-maren',
  name: 'Port Maren',
  series: 'Street Series',
  tagline: 'White City harbour street circuit',
  corners: [
    { x: -190, y: 0, h: 3, r: 19, name: 'Crane Chicane' },
    { x: -222, y: 40, h: 3, r: 19 },
    { x: -420, y: 40, h: 3, r: 260, name: 'Headland Tunnel' },
    { x: -640, y: -18, h: 5, r: 260 },
    { x: -770, y: -47, h: 6.5, r: 15, name: 'Lighthouse Hairpin' },
    { x: -777, y: -14.5, h: 8, r: 15 },
    { x: -644, y: 14, h: 14, r: 20, name: 'Rope Street' },
    { x: -640, y: 92, h: 20, r: 17 },
    { x: -486, y: 104, h: 29, r: 18 },
    { x: -470, y: 186, h: 35, r: 19 },
    { x: -330, y: 196, h: 42, r: 40 },
    { x: -262, y: 250, h: 45, r: 34, name: 'Bell Square' },
    { x: -96, y: 252, h: 46, r: 18 },
    { x: -84, y: 176, h: 43, r: 18 },
    { x: 60, y: 172, h: 37, r: 95, name: 'The Terraces' },
    { x: 190, y: 226, h: 29, r: 80 },
    { x: 330, y: 168, h: 20, r: 80 },
    { x: 540, y: 196, h: 8, r: 18, name: 'Fishmarket' },
    { x: 548, y: 104, h: 4, r: 18 },
    { x: 634, y: 92, h: 3, r: 18, name: 'Basin' },
    { x: 640, y: 0, h: 3, r: 20, name: 'Harbour Gate' },
  ],
  half: 7,
  wall: 9.3,
  start: { x: 150, y: 0 },
  tunnel: { x0: -650, x1: -264, y0: -1e9, y1: 60, hMax: 7 },
  theme: 'harbour',
};

/** Estadio Sol: a fast stadium-park circuit wrapped around the national football ground. */
export const ESTADIO_SOL: Venue = {
  id: 'estadio-sol',
  name: 'Estadio Sol',
  series: 'Stadium Series',
  tagline: 'Stadium park circuit under the floodlights',
  corners: [
    { x: 380, y: -250, h: 2, r: 40, name: 'South Stand' },
    { x: 380, y: 120, h: 3, r: 42, name: 'East Sweep' },
    { x: 170, y: 235, h: 6, r: 34, name: 'Canal Bend' },
    { x: 50, y: 185, h: 7, r: 15, name: 'Stadium Chicane' },
    { x: -280, y: 220, h: 10, r: 38, name: 'North Terrace' },
    { x: -400, y: 110, h: 11, r: 20, name: 'Floodlight' },
    { x: -400, y: -70, h: 10, r: 32, name: 'West Gate' },
    { x: -360, y: -260, h: 8, r: 26, name: 'Paddock Loop' },
    { x: -200, y: -330, h: 6, r: 26 },
    { x: -20, y: -300, h: 4, r: 24, name: 'Pit Entry' },
    { x: 100, y: -340, h: 3, r: 26 },
    { x: 260, y: -300, h: 2, r: 30 },
  ],
  half: 8,
  wall: 10.4,
  start: { x: 200, y: -280 },
  theme: 'stadium',
};

/** Pinar Airfield: a former coastal airbase laid out on runways, taxiways and the cliff road. */
export const PINAR_AIRFIELD: Venue = {
  id: 'pinar-airfield',
  name: 'Pinar Airfield',
  series: 'Airfield Series',
  tagline: 'Coastal airbase runways and clifftop curves',
  corners: [
    { x: 600, y: -240, h: 4, r: 70, name: 'Runway End' },
    { x: 780, y: 20, h: 4, r: 70 },
    { x: 700, y: 250, h: 5, r: 44, name: 'Hangar Sweep' },
    { x: 430, y: 390, h: 6, r: 36 },
    { x: 200, y: 300, h: 7, r: 28, name: 'Radio Corner' },
    { x: 70, y: 350, h: 8, r: 26 },
    { x: -80, y: 260, h: 9, r: 16, name: 'Fuel Farm' },
    { x: -220, y: 330, h: 10, r: 30 },
    { x: -410, y: 300, h: 11, r: 34, name: 'Dune Link' },
    { x: -550, y: 140, h: 12, r: 44, name: 'Cliff Top' },
    { x: -490, y: -50, h: 11, r: 24, name: 'Downhill' },
    { x: -620, y: -210, h: 7, r: 24, name: 'Lighthouse Turn' },
    { x: -480, y: -370, h: 5, r: 36, name: 'Coast Bend' },
    { x: -220, y: -390, h: 4, r: 48 },
    { x: 50, y: -310, h: 4, r: 30, name: 'Fuel Depot' },
    { x: 300, y: -280, h: 4, r: 40 },
  ],
  half: 8.4,
  wall: 10.8,
  start: { x: 180, y: -300 },
  theme: 'airfield',
};

export const VENUES: Venue[] = [PORT_MAREN, ESTADIO_SOL, PINAR_AIRFIELD];
export const DEFAULT_VENUE_ID = PORT_MAREN.id;

export function venueById(id: string | null | undefined): Venue {
  return VENUES.find((v) => v.id === id) ?? PORT_MAREN;
}
export function isVenueId(id: unknown): id is string {
  return typeof id === 'string' && VENUES.some((v) => v.id === id);
}
