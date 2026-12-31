import { Circuit } from '../track/circuit.ts';
import { TEAMS } from '../rivals/teams.ts';
import laps from './telemetry.json' with { type: 'json' };

/** Drawings for the menus, made from the same data the game races on. Every function returns SVG or HTML text. */
export const esc = (s: string) =>
  s.replace(/[<&"]/g, (c) => (c === '<' ? '&lt;' : c === '&' ? '&amp;' : '&quot;'));

type Point = [x: number, y: number];
export type CircuitFacts = {
  /** The road as drawn, tilted so its hills show, and the box it fits in. */ path: string;
  box: string;
  points: Point[];
  /** The same line at sea level, the wall between the two, and the posts that hold it up. */ ground: string;
  wall: string;
  posts: string;
  start: { bar: string; arrow: string };
  /** Distance along the drawn line at each point, 0 to 1. */ along: number[];
  km: string;
  corners: number;
  climb: number;
  /** Named corners: turn number, place on the drawing, and how far round the lap, 0 to 1. */ names: {
    name: string;
    turn: number;
    x: number;
    y: number;
    share: number;
  }[];
};
const facts = new Map<string, CircuitFacts>();
const TILT = (36 * Math.PI) / 180,
  WIDE = 1000,
  SHAPE = 1.95; // how far the map leans back, its drawn width, and the width to height it should fill
/** A circuit's drawing and headline figures. Worked out once per circuit and kept. */
export function circuitFacts(id: string): CircuitFacts {
  const seen = facts.get(id);
  if (seen) return seen;
  const c = new Circuit(4, id),
    n = c.n,
    h0 = Math.min(...c.h),
    climb = Math.max(...c.h) - h0,
    span = Math.max(Math.max(...c.x) - Math.min(...c.x), Math.max(...c.y) - Math.min(...c.y)),
    lift = Math.min(5, Math.max(1.6, (span * 0.13) / Math.max(climb, 1)));
  const flat = (x: number, y: number, h: number, turn: number): Point => {
    const a = Math.cos(turn),
      b = Math.sin(turn);
    return [x * a - y * b, -(x * b + y * a) * Math.sin(TILT) - (h - h0) * lift * Math.cos(TILT)];
  };
  // turn the circuit to whichever side fills the picture best
  let turn = 0,
    best = 0;
  for (let k = -12; k <= 12; k++) {
    const t = (k * 5 * Math.PI) / 180,
      p = Array.from({ length: Math.floor(n / 6) }, (_, i) => flat(c.x[i * 6], c.y[i * 6], c.h[i * 6], t)),
      w = Math.max(...p.map((q) => q[0])) - Math.min(...p.map((q) => q[0])),
      h = Math.max(...p.map((q) => q[1])) - Math.min(...p.map((q) => q[1])),
      fit = Math.min(SHAPE / w, 1 / h);
    if (fit > best) {
      best = fit;
      turn = t;
    }
  }
  const low = Array.from({ length: n }, (_, i) => flat(c.x[i], c.y[i], h0 - 6 / lift, turn)),
    high = Array.from({ length: n }, (_, i) => flat(c.x[i], c.y[i], c.h[i], turn)),
    all = [...low, ...high];
  const x0 = Math.min(...all.map((p) => p[0])),
    y0 = Math.min(...all.map((p) => p[1])),
    w = Math.max(...all.map((p) => p[0])) - x0,
    h = Math.max(...all.map((p) => p[1])) - y0,
    k = Math.min(WIDE / w, WIDE / SHAPE / h);
  const put = ([x, y]: Point): Point => [(x - x0) * k, (y - y0) * k],
    P = high.map(put),
    G = low.map(put),
    s = (p: Point) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`,
    line = (l: Point[]) => `M${l.map(s).join('L')}Z`;
  const along = [0];
  for (let i = 1; i <= n; i++)
    along.push(along[i - 1] + Math.hypot(P[i % n][0] - P[i - 1][0], P[i % n][1] - P[i - 1][1]));
  const total = along[n];
  let wall = '',
    posts = '';
  for (let i = 0; i < n; i += 4) {
    const q = Math.min(i + 4, n) % n;
    wall += `M${s(P[i])}L${s(P[q])}L${s(G[q])}L${s(G[i])}Z`;
    if (i % 12 === 0) posts += `M${s(P[i])}L${s(G[i])}`;
  }
  const side = (i: number, off: number) =>
      put(flat(c.x[i] - c.ty[i] * off, c.y[i] + c.tx[i] * off, c.h[i], turn)),
    wide = 15 / k,
    tip = Math.round(62 / k / c.step) % n,
    tail = Math.round(40 / k / c.step) % n;
  // corners count from the start line, the way drivers number them
  const near = (v: { x: number; y: number; h: number }) => {
    let b = 0,
      bd = 1e9;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(c.x[i] - v.x, c.y[i] - v.y) + Math.abs(c.h[i] - v.h);
      if (d < bd) {
        bd = d;
        b = i;
      }
    }
    return b;
  };
  const names = c.venue.corners
    .map((v) => ({ v, i: near(v) }))
    .sort((a, b) => a.i - b.i)
    .map(({ v, i }, q) => ({ name: v.name ?? '', turn: q + 1, x: P[i][0], y: P[i][1], share: i / n }))
    .filter((q) => q.name);
  const pad = 46,
    out: CircuitFacts = {
      path: line(P),
      points: P,
      box: `${-pad} ${-pad - 26} ${(w * k + pad * 2).toFixed(0)} ${(h * k + pad * 2 + 26).toFixed(0)}`,
      ground: line(G),
      wall,
      posts,
      along: along.slice(0, n).map((v) => v / total),
      start: {
        bar: `M${s(side(0, wide))}L${s(side(0, -wide))}`,
        arrow: `M${s(side(tail, wide * 0.8))}L${s(P[tip])}L${s(side(tail, -wide * 0.8))}`,
      },
      km: (telemetry(id).length / 1000).toFixed(2),
      corners: c.venue.corners.length,
      climb: Math.round(climb),
      names,
    };
  facts.set(id, out);
  return out;
}
/** A quick lap of every circuit: speed and height at even steps, and the share of the lap time gone at each. Made by tools/make/telemetry.mjs. */
export type Telemetry = { speed: number[]; height: number[]; share: number[]; time: number; length: number };
export const telemetry = (id: string) => (laps as Record<string, Telemetry>)[id];
const LAP_SECONDS = 18; // how long the marker takes to run a lap on the map and the chart
const timing = (t: Telemetry) =>
  `dur="${LAP_SECONDS}s" repeatCount="indefinite" calcMode="linear" keyTimes="${t.share.join(';')}"`;
/** Slow corners burn red, quick ones glow amber, flat out is white. */
const heat = (v: number, lo: number, hi: number) => {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo))),
    stops = [
      [255, 52, 40],
      [255, 122, 36],
      [255, 196, 84],
      [250, 246, 238],
    ],
    q = Math.min(2, Math.floor(t * 3)),
    f = t * 3 - q;
  return `rgb(${stops[q].map((a, i) => Math.round(a + (stops[q + 1][i] - a) * f)).join(',')})`;
};
const range = (t: Telemetry) => [Math.min(...t.speed), Math.max(...t.speed)] as const;

/** The circuit tilted back so its hills stand up. `lap` colours the line by speed, numbers the named turns and sends a marker round at racing pace; `trace` fills it by a share, for loading. */
export function courseMap(
  id: string,
  name: string,
  { lap = false, trace }: { lap?: boolean; trace?: number } = {},
) {
  const f = circuitFacts(id),
    t = telemetry(id),
    [lo, hi] = range(t),
    P = f.points,
    n = P.length,
    at = (i: number) => `${P[i % n][0].toFixed(1)} ${P[i % n][1].toFixed(1)}`;
  let line = `<path class="line" d="${f.path}"${trace === undefined ? '' : ` pathLength="1" stroke-dasharray="${Math.max(0.0001, trace)} 1"`}/>`,
    over = '';
  if (lap) {
    const m = t.speed.length;
    line = Array.from({ length: m }, (_, i) => {
      const a = Math.round((i / m) * n),
        b = Math.round(((i + 1) / m) * n);
      let d = `M${at(a)}`;
      for (let q = a + 1; q <= b; q++) d += `L${at(q)}`;
      return `<path class="line" style="stroke:${heat(t.speed[i], lo, hi)}" d="${d}"/>`;
    }).join('');
    // every named turn gets its number; its name goes with it where there is room, above the pin or off to one side
    type Box = [x0: number, y0: number, x1: number, y1: number];
    const taken: Box[] = [],
      pins: string[] = [],
      W = Number(f.box.split(' ')[2]) - 80,
      hits = (b: Box) =>
        taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]) || b[0] < -34 || b[2] > W,
      road = (b: Box) =>
        P.some(
          ([x, y], i) => i % 5 === 0 && x > b[0] - 13 && x < b[2] + 13 && y > b[1] - 13 && y < b[3] + 13,
        );
    const spots = [...f.names]
      .sort((a, b) => b.name.length - a.name.length)
      .map((q) => {
        const y = q.y - 42,
          wide = 25 + q.name.length * 9.6,
          slim = q.turn > 9 ? 26 : 16;
        const at = (
          [
            [q.x - wide / 2, 'full'],
            [q.x - 10, 'full'],
            [q.x - wide + 10, 'full'],
            [q.x - slim / 2, 'slim'],
          ] as const
        )
          .map(([x, k]) => ({ k, b: [x, y - 14, x + (k === 'full' ? wide : slim), y + 8] as Box }))
          .find(({ k, b }) => !hits(b) && (k === 'slim' || !road(b)));
        if (at) taken.push(at.b);
        return { q, y, at };
      });
    for (const { q, y, at: a } of spots)
      if (a)
        pins.push(
          `<g class="pin"><path d="M${q.x.toFixed(1)} ${q.y.toFixed(1)}V${(y + 12).toFixed(1)}"/><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="4.5"/><text x="${a.b[0].toFixed(1)}" y="${(y + 4).toFixed(1)}">${q.turn}${a.k === 'full' ? `<tspan dx="7">${esc(q.name)}</tspan>` : ''}</text><text class="lone" x="${q.x.toFixed(1)}" y="${(y + 6).toFixed(1)}">${q.turn}</text></g>`,
        );
    over = `${pins.join('')}<circle class="runner" r="11"><animateMotion ${timing(t)} keyPoints="${t.share.map((_, i) => (i >= t.share.length - 1 ? 1 : f.along[Math.min(n - 1, Math.round((i / (t.share.length - 1)) * n))]).toFixed(4)).join(';')}" path="${f.path}"/></circle>`;
  }
  return `<svg class="map" viewBox="${f.box}" role="img" aria-label="Map of ${esc(name)}"><path class="ground" d="${f.ground}"/><path class="hillside" d="${f.wall}"/><path class="posts" d="${f.posts}"/><path class="edge" d="${f.path}"/><path class="tar" d="${f.path}"/>${line}<path class="bar-under" d="${f.start.bar}"/><path class="bar-checks" d="${f.start.bar}"/>${over}</svg>`;
}
/** A small plain drawing of the circuit, for lists. */
export const outline = (id: string) => {
  const f = circuitFacts(id);
  return `<svg class="outline" viewBox="${f.box}" aria-hidden="true"><path class="soft" d="${f.ground}"/><path d="${f.path}"/></svg>`;
};
/** What the colours on the map mean. */
export const speedKey = (id: string) => {
  const [lo, hi] = range(telemetry(id));
  return `<span class="speed-key"><span>${lo}</span><i style="background:linear-gradient(90deg,${[0, 0.33, 0.66, 1].map((v) => heat(v, 0, 1)).join(',')})"></i><span>${hi} km/h</span></span>`;
};
/** Speed all the way round in the map's colours, with the hills under it and the turns marked. The marker keeps time with the one on the map. */
export function speedTrace(id: string) {
  const t = telemetry(id),
    n = t.speed.length,
    TOP = 345,
    y = (v: number) => (84 - (v / TOP) * 78).toFixed(1),
    h0 = Math.min(...t.height),
    h1 = Math.max(...t.height, h0 + 20),
    c = circuitFacts(id),
    [lo, hi] = range(t);
  const line = t.speed.map((v, i) => `${i ? 'L' : 'M'}${i} ${y(v)}`).join(''),
    hills = t.height.map((v, i) => `L${i} ${(84 - ((v - h0) / (h1 - h0)) * 22).toFixed(1)}`).join('');
  const names: string[] = [];
  let edge = 1;
  for (const k of c.names) {
    const at = k.share * 100,
      tick = k.name.length * 1.32 + 5;
    if (at < edge) continue;
    const named = at + tick < 100 && !c.names.some((q) => q.share * 100 > at && q.share * 100 < at + tick);
    edge = at + (named ? tick : 4);
    names.push(`<span style="left:${at.toFixed(1)}%"><b>${k.turn}</b>${named ? esc(k.name) : ''}</span>`);
  }
  const stops = t.speed
    .map((v, i) =>
      i % 2 ? '' : `<stop offset="${(i / (n - 1)).toFixed(3)}" stop-color="${heat(v, lo, hi)}"/>`,
    )
    .join('');
  return `<div class="trace" role="img" aria-label="Speed around the lap, from ${lo} to ${hi} kilometres an hour"><svg viewBox="0 0 ${n - 1} 100" preserveAspectRatio="none"><defs><linearGradient id="heat" gradientUnits="userSpaceOnUse" x1="0" x2="${n - 1}" y1="0" y2="0">${stops}</linearGradient><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>${[100, 200, 300].map((v) => `<path class="rule" d="M0 ${y(v)}H${n}"/>`).join('')}<path class="hills" d="M0 84${hills}L${n} 84Z"/><path class="fill" d="${line}L${n - 1} 84L0 84Z"/><path class="speed" d="${line}"/><path class="axis" d="M0 84H${n}"/><line class="now" y1="0" y2="84" x1="0" x2="0"><animate attributeName="x1" ${timing(t)} values="${t.share.map((_, i) => i).join(';')}"/><animate attributeName="x2" ${timing(t)} values="${t.share.map((_, i) => i).join(';')}"/></line></svg>${[100, 200, 300].map((v) => `<em style="top:${y(v)}%">${v}</em>`).join('')}${names.join('')}</div>`;
}

/** A picture of the real car from above, nose to the right. Yours comes in the paint you chose; tools/make/cars.mjs takes them. */
export const carPicture = (team: number, paint: string) =>
  `cars/${team === 0 ? `paint-${paint}` : `team-${team}`}.webp`;
const CAR = { w: 700, h: 287 };
/** The starting grid from above, front row on the right, with your car in the slot you picked. Cars keep their own element, so a new slot makes the field shuffle into place. */
export function gridArt(slot: number, order: number[], paint: string) {
  const W = 1130,
    H = 332,
    w = 188,
    h = (w * CAR.h) / CAR.w,
    cell = (i: number) => ({ x: W - 262 - i * 117, y: i % 2 ? 196 : 34 }),
    others = order.filter((t) => t !== 0),
    place = (t: number) => (t === 0 ? slot - 1 : others.indexOf(t) + (others.indexOf(t) >= slot - 1 ? 1 : 0)),
    put = (i: number) => `style="transform:translate(${cell(i).x}px,${cell(i).y}px)"`;
  const boxes = Array.from(
    { length: 8 },
    (_, i) =>
      `<g class="box${i === slot - 1 ? ' taken' : ''}" data-k="slotpick" data-v="${i + 1}" transform="translate(${cell(i).x} ${cell(i).y})"><rect class="hit" x="-10" y="-14" width="224" height="132"/><path class="painted" d="M152 -9H206V${(h + 9).toFixed(0)}H152"/><text class="n" x="4" y="104">${i + 1}</text></g>`,
  ).join('');
  const cars = Array.from(
    { length: 8 },
    (_, t) =>
      `<g class="ride${t ? '' : ' mine'}" ${put(place(t))}><image href="${carPicture(t, paint)}" x="-3" y="0" width="${w}" height="${h.toFixed(1)}"/><text x="28" y="104">${t ? esc(TEAMS[t].name) : 'You'}</text></g>`,
  ).join('');
  const checks = Array.from({ length: 48 }, (_, i) =>
    Math.floor(i / 2) % 2 === i % 2
      ? ''
      : `<rect x="${W - 34 + (i % 2) * 14}" y="${Math.floor(i / 2) * 14}" width="14" height="14"/>`,
  ).join('');
  return `<svg class="grid-art" viewBox="0 0 ${W} ${H}" role="img" aria-label="Starting grid. You start ${slot} of 8."><g class="checks">${checks}</g><rect class="ride spot" ${put(slot - 1)} x="-10" y="-14" width="224" height="132"/>${boxes}${cars}</svg>`;
}
/** Condition of your car for the pause screen: the parts that took a knock are lit on its picture, with each measured below. */
export function damageArt(paint: string, wings: ArrayLike<number>, engine: number) {
  const look = (v: number, limit = 0.72) =>
      v >= limit ? 'gone' : v > 0.12 ? 'hurt' : v > 0.02 ? 'worn' : 'fine',
    front = Math.max(wings[0], wings[1]),
    rear = Math.max(wings[2], wings[3]);
  const shape = (v: number, d: string, limit?: number) =>
      v > 0.02 ? `<path class="${look(v, limit)}" d="${d}"/>` : '',
    one = (name: string, v: number, limit = 0.72, over = 'Lost') =>
      `<div class="${look(v, limit)}"><dt>${name}</dt><dd>${v < 0.02 ? '100%' : v >= limit ? over : `${Math.round((1 - v) * 100)}%`}</dd><i style="--v:${Math.round((1 - Math.min(1, v)) * 100)}%"></i></div>`;
  return `<svg class="damage-art" viewBox="20 0 690 287" role="img" aria-label="Front damage ${Math.round(front * 100)} percent, rear damage ${Math.round(rear * 100)} percent"><image href="${carPicture(0, paint)}" width="${CAR.w}" height="${CAR.h}"/>
    ${shape(wings[0], 'M590 22L650 26C668 62 684 100 687 139H617C612 100 602 60 590 22Z')}${shape(wings[1], 'M590 265L650 261C668 225 684 187 687 148H617C612 187 602 227 590 265Z')}${shape(rear, 'M41 86H104V201H41Z', 0.8)}${shape(engine, 'M106 143C112 128 140 124 182 122H300V165H182C140 163 112 159 106 143Z', 1)}</svg>
    <dl class="health">${one('Front wing', front)}${one('Rear wing', rear, 0.8)}${one('Power unit', engine, 1, 'Failed')}</dl>`;
}
