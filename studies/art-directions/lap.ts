import { buildCircuit, estimateLap } from './circuit.ts';
import { writeFileSync } from 'node:fs';
const { samples, length } = buildCircuit();
const { time, v } = estimateLap(samples, length);
console.log(`length ${length.toFixed(0)} m, est lap ${time.toFixed(1)} s, avg ${(length / time * 3.6).toFixed(0)} km/h, top ${(Math.max(...v) * 3.6).toFixed(0)}`);
// slow points
for (let i = 0; i < v.length; i++) { const w = 14; let m = true; for (let j = -w; j <= w; j++) if (v[(i + j + v.length) % v.length] < v[i]) m = false;
  if (m && v[i] < 80) console.log(`s=${samples[i].s.toFixed(0)} x=${samples[i].x.toFixed(0)} y=${samples[i].y.toFixed(0)} ${(v[i] * 3.6).toFixed(0)} km/h R=${(1 / Math.abs(samples[i].k)).toFixed(0)} ${samples[i].k > 0 ? 'L' : 'R'}`); }
// closest approach of separate parts at a similar height
let best = 1e9, at = ''; for (let i = 0; i < samples.length; i += 3) for (let j = i + 60; j < samples.length - 60; j += 3) { const a = samples[i], b = samples[j]; if (Math.abs(a.h - b.h) > 7) continue; const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < best) { best = d; at = `${a.x.toFixed(0)},${a.y.toFixed(0)} / ${b.x.toFixed(0)},${b.y.toFixed(0)}`; } }
console.log('closest same-level gap', best.toFixed(0), at);
const col = (x: number) => `hsl(${(x - 15) / 71 * 200},85%,50%)`;
writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-840 -330 1480 460" width="1480" height="460"><rect x="-840" y="-330" width="1480" height="460" fill="#fff"/>${samples.map((p, i) => { const q = samples[(i + 1) % samples.length]; return `<line x1="${p.x}" y1="${-p.y}" x2="${q.x}" y2="${-q.y}" stroke="${col(v[i])}" stroke-width="11" stroke-linecap="round"/>`; }).join('')}</svg>`);
