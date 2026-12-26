// Lays out the three direction boards and the circuit map. Usage: node boards.mjs framesDir docsDir
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { buildCircuit, estimateLap, CORNERS } from './circuit.ts';
const [, , frames, docs] = process.argv, img = (n) => `data:image/png;base64,${readFileSync(`${frames}/${n}.png`).toString('base64')}`;
const boards = [
  ['A-screen-print', 1, 'Screen Print', 'URW Gothic', '#FFF3D2', '#231A52', ['#FFF3D2', '#FFC02E', '#EA3B2C', '#0F8189', '#D3428A', '#6A4585', '#231A52']],
  ['B-clear-line', 2, 'Clear Line', 'Liberation Sans Narrow', '#FFFDF2', '#2B1B52', ['#FFFDF2', '#FFC61F', '#F4472F', '#17B3B8', '#2FA36F', '#F1C9B4', '#2B1B52']],
  ['C-white-city', 3, 'White City', 'Nimbus Sans', '#F6F1E9', '#22253F', ['#FBF8F2', '#FFC183', '#E8402E', '#1C8E9A', '#F07C86', '#6E5CAE', '#121A48']],
];
const b = await chromium.launch({ channel: 'chrome', headless: true });
const page = async (html, w, h, path, opt = {}) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(html); await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode()))); await p.screenshot({ path, fullPage: true, ...opt }); await p.close(); console.log(path); };
await Promise.all(boards.map(([file, s, name, font, bg, ink, chips]) => page(`<style>*{box-sizing:border-box}body{margin:0;background:${bg};color:${ink};font-family:'${font}';width:1920px}img{display:block;width:100%}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}.foot{display:flex;align-items:center;justify-content:space-between;padding:26px 48px 30px}h1{margin:0;font-size:58px;font-weight:700;letter-spacing:-.01em}.chips{display:flex;box-shadow:0 0 0 3px ${ink}}.chips i{width:84px;height:56px}</style>
  <img src="${img(`${s}-golden-chase`)}"><div class="two"><img src="${img(`${s}-dusk-tv`)}"><img src="${img(`${s}-night-night`)}"></div>
  <div class="foot"><h1>${name}</h1><div class="chips">${chips.map((c) => `<i style="background:${c}"></i>`).join('')}</div></div>`, 1920, 1200, `${docs}/art-directions/${file}.jpg`, { type: 'jpeg', quality: 93 })));

const { samples: S, length } = buildCircuit(), { time, v } = estimateLap(S, length), X = (x) => x + 850, Y = (y) => 405 - y, ink = '#22253F';
const col = (k) => { const t = Math.min(1, Math.max(0, (k * 3.6 - 65) / 235)), a = [234, 59, 44], m = [255, 192, 46], c = [15, 129, 137], [p, q, u] = t < 0.5 ? [a, m, t * 2] : [m, c, t * 2 - 1]; return `rgb(${p.map((z, i) => Math.round(z + (q[i] - z) * u))})`; };
const line = S.map((p, i) => { const q = S[(i + 1) % S.length]; return `<path d="M${X(p.x)} ${Y(p.y)}L${X(q.x)} ${Y(q.y)}" stroke="${col(v[i])}"/>`; }).join('');
const tun = S.filter((p) => p.h < 6 && p.x < -264 && p.x > -640 && p.y < 60).map((p) => `${X(p.x)} ${Y(p.y)}`).join('L');
const lab = { 'Crane Chicane': [-170, -34, 'start'], 'Headland Tunnel': [-450, -30, 'middle'], 'Lighthouse Hairpin': [-838, -92, 'start'], 'Rope Street': [-690, 122, 'middle'], 'Bell Square': [-180, 284, 'middle'], 'The Terraces': [190, 256, 'middle'], Fishmarket: [566, 206, 'start'], Basin: [660, 98, 'start'], 'Harbour Gate': [662, 2, 'start'] };
const hx = (s) => 60 + (s / length) * 1500, hy = (h) => 640 - h * 1.9, i0 = S.findIndex((p) => p.y < 2 && p.x < 152 && p.x > 100 && p.h < 4), prof = Array.from({ length: S.length }, (_, k) => S[(k + i0) % S.length]);
await page(`<style>body{margin:0;background:#FFFDF7}</style><svg width="1700" height="690" viewBox="0 0 1700 690" font-family="Nimbus Sans" fill="${ink}"><g fill="none" stroke-linecap="round"><g stroke="${ink}" stroke-width="20"><path d="M${S.map((p) => `${X(p.x)} ${Y(p.y)}`).join('L')}Z" stroke-linejoin="round"/></g><g stroke-width="12">${line}</g><path d="M${tun}" stroke="${ink}" stroke-width="12" stroke-dasharray="3 15" stroke-linecap="butt"/></g>
  <path d="M${X(150)} ${Y(-20)}V${Y(20)}" stroke="${ink}" stroke-width="5"/><text x="${X(150)}" y="${Y(-46)}" font-size="21" text-anchor="middle" font-weight="700">Start, heading west</text>
  ${Object.entries(lab).map(([n, [x, y, a]]) => `<text x="${X(x)}" y="${Y(y)}" font-size="21" text-anchor="${a}">${n}</text>`).join('')}
  <text x="60" y="44" font-size="30" font-weight="700">Port Maren, ${(length / 1000).toFixed(2)} km, estimated lap ${time.toFixed(0)} seconds</text>
  <g transform="translate(1180 26)" font-size="19">${[[70, 'slow'], [185, ''], [300, 'fast']].map(([k, t], i) => `<rect x="${i * 70}" width="70" height="20" fill="${col(k / 3.6)}"/><text x="${i ? 140 : 0}" y="42">${t}</text>`).join('')}</g>
  <path d="M${hx(0)} 640L${prof.map((p, k) => `${hx((k / S.length) * length).toFixed(1)} ${hy(p.h).toFixed(1)}`).join('L')}L${hx(length)} 640Z" fill="#E9DFD4"/><text x="60" y="668" font-size="19">Height along one lap: harbour at 3 m, Bell Square at 46 m</text></svg>`, 1700, 690, `${docs}/circuit.png`);
await b.close();
