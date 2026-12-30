/** Paint schemes for the player's car: main colour, second colour, third colour. */
export type Paint = { id: string; name: string; colours: [string, string, string]; /** What has to happen before it can be used. */ needs?: 'win' | 'title' };
export const PAINTS: Paint[] = [
  { id: 'signal', name: 'Signal red', colours: ['#F0342A', '#FFF3DC', '#1D1B4E'] },
  { id: 'harbour', name: 'Harbour blue', colours: ['#1557C0', '#FFFFFF', '#FF6A3D'] },
  { id: 'lemon', name: 'Lemon ice', colours: ['#F6E04B', '#16324F', '#FFFFFF'] },
  { id: 'agave', name: 'Agave', colours: ['#12806A', '#F4F0E4', '#F58FA8'] },
  { id: 'plaster', name: 'Whitewash', colours: ['#F7F4EE', '#E8402E', '#1D1B4E'] },
  { id: 'violet', name: 'Last light', colours: ['#5B3FA8', '#FFB072', '#FFE9D6'] },
  { id: 'night', name: 'Night shift', colours: ['#23233A', '#7FECDA', '#F7F4EE'], needs: 'win' },
  { id: 'laurel', name: 'Champion’s gold', colours: ['#D9A62E', '#1D1B2E', '#FFF6DC'], needs: 'title' },
];
export const paintOpen = (p: Paint, wins: number, titles: number) => !p.needs || (p.needs === 'win' ? wins > 0 : titles > 0);
