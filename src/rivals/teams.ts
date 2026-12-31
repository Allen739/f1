/** The eight privateer teams. Index 0 is yours; the palette holds the same liveries for drawing. */
export type Team = { name: string; short: string; colour: string; number: number };
export const TEAMS: Team[] = [
  { name: 'You', short: 'YOU', colour: '#F0342A', number: 7 },
  { name: 'Vega', short: 'VGA', colour: '#0B7E64', number: 12 },
  { name: 'Halo', short: 'HLO', colour: '#FFB81A', number: 3 },
  { name: 'Mako', short: 'MKO', colour: '#2FB0EC', number: 21 },
  { name: 'Quill', short: 'QLL', colour: '#3A45B0', number: 44 },
  { name: 'Sable', short: 'SBL', colour: '#FBF5E6', number: 9 },
  { name: 'Rook', short: 'ROK', colour: '#3C3866', number: 18 },
  { name: 'Juno', short: 'JNO', colour: '#FF86AC', number: 56 },
];
/** Paces and nerves for the seven rivals, quickest first. Names line up with teams 1..7. */
export const RIVAL_STYLE = [
  { name: 'Vega', pace: 0.993, nerve: 0.85, offset: 0.9 },
  { name: 'Halo', pace: 0.984, nerve: 0.55, offset: -1.0 },
  { name: 'Mako', pace: 0.976, nerve: 0.72, offset: 0.7 },
  { name: 'Quill', pace: 0.966, nerve: 0.35, offset: -0.8 },
  { name: 'Sable', pace: 0.957, nerve: 0.9, offset: 1.1 },
  { name: 'Rook', pace: 0.947, nerve: 0.6, offset: -0.6 },
  { name: 'Juno', pace: 0.935, nerve: 0.75, offset: 0.4 },
];
