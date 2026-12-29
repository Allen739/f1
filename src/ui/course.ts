import type { Circuit } from '../track/circuit.ts';

/** Generate the course plate from the same samples used by the tyre model. */
export function coursePlate(c: Circuit) {
  const minX = Math.min(...c.x), maxY = Math.max(...c.y);
  const scale = 336 / (Math.max(...c.x) - minX);
  const at = (i: number) => [12 + (c.x[i%c.n]-minX)*scale, 10 + (maxY-c.y[i%c.n])*scale].map(n => n.toFixed(1));
  const height = Math.ceil((maxY - Math.min(...c.y))*scale + 20);
  const strokes = ['#ff6247','#ffe1a2','#86efdb'].map((color,index) => {
    const first = Math.round(index*c.n/3), last = Math.round((index+1)*c.n/3);
    let d = 'M'+at(first);
    for (let i=first+4; i<last; i+=4) d+='L'+at(i);
    return `<path d="${d}L${at(last)}" stroke="${color}"/>`;
  }).join('');
  const [x,y] = at(0);
  const label = c.venue.name.replace(/[&"<]/g, '');
  return `<svg class="route" viewBox="0 0 360 ${height}" fill="none" stroke-width="3.5" stroke-linejoin="round" aria-label="${label} circuit and three timing sectors" role="img">
    ${strokes}<circle cx="${x}" cy="${y}" r="5" fill="white" stroke="#17191b" stroke-width="2"/></svg>`;
}
