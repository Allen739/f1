/** Paint schemes for the player's car: main colour, second colour, third colour. */
export type Paint = {
  id: string;
  name: string;
  colours: [string, string, string];
  /** What has to happen before it can be used. */ needs?: 'win' | 'title';
  /** Printed pattern: kind, cell size, where it starts and where it has faded out. See PATTERNS in render/palette.ts. */ pattern: [
    number,
    number,
    number,
    number,
  ];
};
export const PAINTS: Paint[] = [
  {
    id: 'signal',
    name: 'Signal red',
    colours: ['#F0342A', '#FFF3DC', '#1D1B4E'],
    pattern: [2, 0.1, 2.3, 5.0],
  },
  {
    id: 'harbour',
    name: 'Harbour blue',
    colours: ['#1557C0', '#FFFFFF', '#FF6A3D'],
    pattern: [3, 0.2, 1.6, 4.9],
  },
  { id: 'lemon', name: 'Lemon ice', colours: ['#F6E04B', '#16324F', '#FFFFFF'], pattern: [1, 0.1, 1.6, 4.8] },
  { id: 'agave', name: 'Agave', colours: ['#12806A', '#F4F0E4', '#F58FA8'], pattern: [4, 0.085, 1.8, 4.9] },
  {
    id: 'plaster',
    name: 'Whitewash',
    colours: ['#F7F4EE', '#E8402E', '#1D1B4E'],
    pattern: [3, 0.13, 2.4, 5.2],
  },
  {
    id: 'violet',
    name: 'Last light',
    colours: ['#5B3FA8', '#FFB072', '#FFE9D6'],
    pattern: [2, 0.13, 1.2, 4.6],
  },
  {
    id: 'night',
    name: 'Night shift',
    colours: ['#23233A', '#7FECDA', '#F7F4EE'],
    pattern: [1, 0.085, 2.0, 5.1],
    needs: 'win',
  },
  {
    id: 'laurel',
    name: 'Champion’s gold',
    colours: ['#D9A62E', '#1D1B2E', '#FFF6DC'],
    pattern: [2, 0.075, 1.6, 4.9],
    needs: 'title',
  },
];
export const paintOpen = (p: Paint, wins: number, titles: number) =>
  !p.needs || (p.needs === 'win' ? wins > 0 : titles > 0);
