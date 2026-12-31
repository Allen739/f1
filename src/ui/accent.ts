/** The interface wears your car's colour. Paint that would vanish on black hands over to the second colour, and anything too dark to read is lifted towards white. */
const light = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
export function accent(c: readonly [string, string, string]) {
  const team = light(c[0]) < 0.17 || light(c[0]) > 0.9 ? c[1] : c[0],
    l = light(team),
    s = document.documentElement.style,
    lift = Math.max(0, (0.5 - l) / (1 - l));
  s.setProperty('--team', team);
  s.setProperty(
    '--team-lit',
    lift ? `color-mix(in srgb, ${team} ${Math.round(100 - lift * 100)}%, #fff)` : team,
  );
  s.setProperty('--team-ink', l > 0.56 ? '#000' : '#fff');
}
