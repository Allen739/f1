// The race weekend's own buildings: grandstands, the pit building, bridges, screens, marshals' posts and the airship. Every circuit gets them.
import type { Builder, V3 } from './builder.ts';
import { FLAG, ROLE as R } from './roles.ts';
import type { Circuit } from '../track/circuit.ts';
import { FLOOD, SHOP, signUV, type Lamp } from './trackside.ts';

export type Crowd = (
  x: number,
  y: number,
  z: number,
  dx: number,
  dz: number,
  near?: boolean,
  spread?: number,
  shirt?: number,
) => void;
const glow = { flag: FLAG.GLOW };
/** Turns a point in a building's own frame into the world, for things that are not drawn through the builder. */
const frame = (ox: number, oy: number, oz: number, ry: number) => {
  const c = Math.cos(ry),
    s = Math.sin(ry);
  return {
    at: (x: number, y: number, z: number): V3 => [ox + x * c + z * s, oy + y, oz - x * s + z * c],
    out: [s, c] as const,
  };
};
const board = (
  g: Builder,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  id: number,
  role: number,
  ink: number,
) =>
  g.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], role, {
    layer: 'sign',
    role2: ink,
    uv: signUV(id),
  });
const SIGNS = [
  [0, R.HULL, R.ACC1],
  [2, R.ACC3, R.HULL],
  [5, R.ACC1, R.HULL],
  [6, R.CARBON, R.ACC2],
  [1, R.ACC2, R.CARBON],
  [7, R.HULL, R.CARBON],
  [3, R.CARBON, R.HULL],
  [4, R.ACC3, R.HULL],
] as const;

/**
 * A grandstand. Its frame has x along the road and +z going away from it; the front edge is at z = 0.
 * Rows of seats rise between aisles, under a roof hung from trusses, with lamps along its lip.
 */
export function grandstand(
  g: Builder,
  r: () => number,
  crowd: Crowd,
  lamps: Lamp[],
  o: {
    x: number;
    y: number;
    z: number;
    ry: number;
    length: number;
    rows: number;
    roof: number;
    seats?: readonly [number, number];
    sign?: number;
  },
) {
  const { length: L, rows, roof } = o,
    F = frame(o.x, o.y, o.z, o.ry),
    depth = 0.92,
    rise = 0.55,
    base = 1.35,
    [seatA, seatB] = o.seats ?? [R.ACC1, R.HULL],
    back = 0.7 + rows * depth,
    top = base + rows * rise,
    H = top + roof,
    bay = L / Math.max(2, Math.round(L / 9));
  g.at(o.x, o.y, o.z, o.ry);
  // front wall with boards and a rail
  g.box(0, -0.8, 0.12, L, base + 0.75, 0.24, R.HULL, { aoBase: 0.7 });
  for (let k = 0, x = -L / 2; x < L / 2 - 1; k++, x += bay) {
    const [id, role, ink] = SIGNS[(k + (o.sign ?? 0)) % SIGNS.length];
    board(g, x + 0.08, x + bay - 0.08, 0.25, base - 0.12, -0.012, id, role, ink);
  }
  g.fine(() => {
    g.box(0, base + 0.92, 0.1, L, 0.05, 0.05, R.LIGHTMETAL);
    for (let x = -L / 2; x <= L / 2 + 0.01; x += bay / 4)
      g.box(x, base - 0.05, 0.1, 0.04, 0.98, 0.04, R.LIGHTMETAL);
  });
  for (let k = 0; k < rows; k++) {
    const z = 0.7 + k * depth,
      y = base + k * rise,
      seat = Math.floor((k + 1) / 4) % 2 ? seatB : seatA;
    g.box(0, -0.8, z + depth / 2, L, y + 0.8, depth, R.CONCRETE, { ao: 0.78, aoBase: 0.4 });
    for (let b = 0; b < Math.round(L / bay); b++) {
      const x0 = -L / 2 + b * bay + 0.62,
        x1 = x0 + bay - 1.24;
      g.box((x0 + x1) / 2, y, z + 0.52, x1 - x0, 0.3, 0.36, seat, { ao: 0.85 });
      g.box((x0 + x1) / 2, y + 0.28, z + 0.72, x1 - x0, 0.36, 0.07, seat);
      for (let x = x0 + 0.26; x < x1 - 0.1; x += 0.6)
        if (r() < 0.87) {
          const p = F.at(x + r() * 0.1, y + (r() < 0.3 ? 0.02 : -0.2), z + 0.36 + r() * 0.12);
          crowd(p[0], p[1], p[2], -F.out[0], -F.out[1], false, 0.4);
        }
    }
    for (let b = 0; b <= Math.round(L / bay); b++)
      g.box(-L / 2 + b * bay, y, z + 0.2, b % Math.round(L / bay) ? 1.1 : 0.5, 0.02, 0.09, R.ACC2);
  }
  // back wall, side walls, columns
  g.box(0, -0.8, back + 0.2, L, H + 0.5, 0.4, R.WALL2, { layer: 'facade', seed: 0.31, aoBase: 0.7 });
  for (const s of [-1, 1])
    for (let k = 0; k < rows; k += 2) {
      const z = 0.7 + k * depth,
        y = base + k * rise;
      g.quad(
        [s * (L / 2 + 0.03), -0.8, z],
        [s * (L / 2 + 0.03), -0.8, z + depth * 2],
        [s * (L / 2 + 0.03), y + 1.5 + rise * 2, z + depth * 2],
        [s * (L / 2 + 0.03), y + 1.5, z],
        k % 4 ? R.HULL : R.LIGHTMETAL,
        { ao: [0.6, 0.6, 1, 1] },
      );
    }
  const lip = -1.6,
    eave = H + 0.9,
    sheet = (z0: number, y0: number, z1: number, y1: number, role: number, ao = 1) =>
      g.quad(
        [-L / 2 - 0.8, y0, z0],
        [L / 2 + 0.8, y0, z0],
        [L / 2 + 0.8, y1, z1],
        [-L / 2 - 0.8, y1, z1],
        role,
        { ao },
      );
  const curve = (t: number): [number, number] => [
    back + 0.7 + (lip - back - 0.7) * t,
    H + 0.35 + 1.5 * Math.sin(t * 1.9),
  ];
  for (let k = 0; k < 5; k++) {
    const a = curve(k / 5),
      b = curve((k + 1) / 5);
    sheet(a[0], a[1] + 0.22, b[0], b[1] + 0.22, R.HULL);
    sheet(a[0], a[1], b[0], b[1], R.LIGHTMETAL, 0.7);
  }
  const edge = curve(1);
  g.quad(
    [-L / 2 - 0.8, edge[1] - 0.25, edge[0]],
    [L / 2 + 0.8, edge[1] - 0.25, edge[0]],
    [L / 2 + 0.8, edge[1] + 0.6, edge[0]],
    [-L / 2 - 0.8, edge[1] + 0.6, edge[0]],
    seatA,
  );
  g.box(0, edge[1] - 0.32, edge[0] + 0.08, L + 1.4, 0.09, 0.14, R.LAMP, glow);
  void eave;
  for (let b = 0; b <= Math.round(L / bay); b++) {
    // trusses
    const x = -L / 2 + b * bay,
      foot: V3 = [x, top - 0.4, back - 0.5];
    g.tube(
      [
        [x, -0.8, back - 0.3],
        [x, H + 2.6, back + 0.5],
      ],
      0.17,
      R.METAL,
      6,
    );
    g.tube(
      [
        [x, H + 2.6, back + 0.5],
        [x, edge[1] + 0.4, edge[0] + 1.2],
      ],
      0.07,
      R.METAL,
      5,
    );
    void foot;
    let last: V3 = [x, curve(0)[1] - 0.1, curve(0)[0]];
    for (let k = 1; k <= 5; k++) {
      const c = curve(k / 5),
        m = curve((k - 0.5) / 5),
        q: V3 = [x, c[1] - 0.06, c[0]];
      g.tube([last, [x, m[1] - 0.62 * (1 - k / 7), m[0]], q], 0.05, R.LIGHTMETAL, 4);
      last = q;
    }
    if (b % 2 === 0) {
      const p = F.at(x, edge[1] - 1, edge[0] + 2.5);
      lamps.push({ x: p[0], y: p[1], z: p[2], colour: SHOP, power: 0.5, reach: 6.5, height: edge[1] - 1 });
    }
  }
  g.pop();
}

/** Team garages under a glass-fronted hospitality floor and a terrace, with race control in a tower at one end. +z goes away from the road; the front is at z = 0. */
export function pitBuilding(
  g: Builder,
  r: () => number,
  crowd: Crowd,
  lamps: Lamp[],
  flag: (x: number, y: number, z: number, h: number, role: number, ph?: number) => void,
  o: { x: number; y: number; z: number; ry: number; bays: number; name: number },
) {
  const W = 7.6,
    L = o.bays * W,
    D = 11,
    F = frame(o.x, o.y, o.z, o.ry),
    G = 4.1,
    U = 4.2;
  g.at(o.x, o.y, o.z, o.ry);
  g.box(0, -1.4, D / 2, L + 1, 1.44, D + 0.6, R.CONCRETE, { top: R.QUAY });
  for (let k = 0; k < o.bays; k++) {
    const x = -L / 2 + (k + 0.5) * W,
      team = R.CAR0 + (k % 8) * 3,
      ink = team + 1; // each garage wears its team's colours
    g.quad(
      [x + 3.3, 0.05, D * 0.62],
      [x - 3.3, 0.05, D * 0.62],
      [x - 3.3, 3.5, D * 0.62],
      [x + 3.3, 3.5, D * 0.62],
      R.HULL,
      { ao: 0.7 },
    );
    g.quad(
      [x + 3.3, 1.9, D * 0.615],
      [x - 3.3, 1.9, D * 0.615],
      [x - 3.3, 2.9, D * 0.615],
      [x + 3.3, 2.9, D * 0.615],
      team,
      { layer: 'sign', role2: ink, uv: signUV(8 + (k % 8)) },
    );
    for (const s of [-1, 1])
      g.quad(
        [x + s * 3.3, 0.05, 0.1],
        [x + s * 3.3, 0.05, D * 0.62],
        [x + s * 3.3, 3.5, D * 0.62],
        [x + s * 3.3, 3.5, 0.1],
        R.HULL,
        { ao: [1, 0.7, 0.7, 1] },
      );
    g.quad(
      [x - 3.3, 3.5, 0.1],
      [x + 3.3, 3.5, 0.1],
      [x + 3.3, 3.5, D * 0.62],
      [x - 3.3, 3.5, D * 0.62],
      R.LIGHTMETAL,
      { ao: 0.6 },
    );
    g.small = true;
    for (const q of [-1.5, 1.5])
      g.quad(
        [x + q - 0.12, 3.48, 0.6],
        [x + q + 0.12, 3.48, 0.6],
        [x + q + 0.12, 3.48, D * 0.56],
        [x + q - 0.12, 3.48, D * 0.56],
        R.LAMP,
        glow,
      );
    g.quad(
      [x - 3.3, 0.07, 0.1],
      [x + 3.3, 0.07, 0.1],
      [x + 3.3, 0.07, D * 0.62],
      [x - 3.3, 0.07, D * 0.62],
      R.LIGHTMETAL,
      { ao: [1, 1, 0.75, 0.75] },
    );
    for (const s of [-1, 1]) {
      g.box(x + s * 2.7, 0.07, D * 0.5, 0.9, 1.15, 2.2, team, { ao: 0.85 });
      g.box(x + s * 2.7, 1.22, D * 0.5, 0.95, 0.06, 2.3, R.CARBON);
      g.box(x + s * 2.95, 1.7, D * 0.42, 0.08, 0.6, 1.0, R.GLASS);
    } // tool chests and screens
    for (let q = 0; q < 3; q++) {
      g.at(x - 2.6 + q * 0.78, 0.07, 1.1);
      for (let e = 0; e < 3 + (q % 2); e++)
        g.lathe(
          [
            [0.01, e * 0.34],
            [0.33, e * 0.34],
            [0.36, e * 0.34 + 0.06],
            [0.36, e * 0.34 + 0.26],
            [0.33, e * 0.34 + 0.32],
            [0.01, e * 0.34 + 0.32],
          ],
          (i) => (i === 2 ? R.TYRE : i > 3 ? team : R.TYRE),
          12,
        );
      g.pop();
    }
    g.box(x - W / 2, 0, 0, 0.9, G, 0.5, R.CARBON);
    g.box(x, 3.5, 0.05, W - 0.9, 0.62, 0.34, team);
    board(g, x - 2.9, x + 2.9, 3.54, 4.08, -0.14, [5, 4, 6, 1, 2, 3, 7, 0][k % 8], team, ink);
    const p = F.at(x, 3.2, -1);
    lamps.push({ x: p[0], y: p[1], z: p[2], colour: FLOOD, power: 0.7, reach: 5, height: 3.2 });
    for (let q = 0; q < 4; q++) {
      const e = F.at(x - 2.4 + q * 1.5 + r() * 0.5, 0.06, 0.9 + r() * 4);
      crowd(e[0], e[1], e[2], -F.out[0], -F.out[1], false, 1.6, team);
    }
    g.small = false;
    // glass floor above: mullions, blinds, a balcony with guests
    g.box(x, G + 0.5, 1.7, W - 0.12, U - 0.9, 0.12, R.GLASS);
    for (let q = 0; q < 4; q++)
      g.box(x - W / 2 + q * (W / 4), G + 0.4, 1.58, 0.08, U - 0.6, 0.14, R.LIGHTMETAL);
    g.box(x, G + 2.8, 1.56, W, 0.07, 0.12, R.LIGHTMETAL);
    if (k % 3 !== 1) g.box(x + 0.4, G + 0.8, 1.9, W * 0.55, 1.2, 0.05, R.LAMP, glow);
    for (let q = 0; q < 6; q++)
      if (r() < 0.75) {
        const e = F.at(x - 3.2 + q * 1.15 + r() * 0.4, G + 0.38, 0.42 + r() * 0.5);
        crowd(e[0], e[1], e[2], -F.out[0], -F.out[1], false, 0.7);
      }
    for (let q = 0; q < 6; q++)
      if (r() < 0.7) {
        const e = F.at(x - 3.2 + q * 1.15 + r() * 0.4, G + U + 0.4, 1.3 + r() * 1.6);
        crowd(e[0], e[1], e[2], -F.out[0], -F.out[1], false, 0.7);
      }
    if (k % 2 === 0)
      flag(...F.at(x - W / 2, G + U + 0.4, 0.6), 4.4, [R.ACC1, R.ACC2, R.HULL, R.ACC3][k % 4], k);
    if (k % 3 === 1) {
      g.box(x, G + U + 0.35, D * 0.7, 3.4, 1.5, 2.6, R.LIGHTMETAL, { ao: 0.9 });
      for (const s of [-0.8, 0.8]) {
        g.at(x + s, G + U + 1.85, D * 0.7);
        g.lathe(
          [
            [0.55, 0],
            [0.55, 0.16],
            [0.01, 0.17],
          ],
          () => R.CARBON,
          10,
        );
        g.pop();
      }
    } // plant
  }
  g.box(0, 0, D * 0.82, L, G + U, D * 0.36, R.WALL2, { layer: 'facade', seed: 0.62, aoBase: 0.7 });
  for (const y of [G, G + U]) {
    g.box(0, y, D / 2 - 0.1, L + 1.2, 0.38, D + 1.2, R.HULL);
    g.quad(
      [-L / 2 - 0.6, y, -0.7],
      [L / 2 + 0.6, y, -0.7],
      [L / 2 + 0.6, y, D * 0.7],
      [-L / 2 - 0.6, y, D * 0.7],
      R.LIGHTMETAL,
      { ao: 0.7 },
    );
    g.quad(
      [L / 2 + 0.6, y + 0.02, -0.715],
      [-L / 2 - 0.6, y + 0.02, -0.715],
      [-L / 2 - 0.6, y + 0.34, -0.715],
      [L / 2 + 0.6, y + 0.34, -0.715],
      y > G ? R.ACC1 : R.CARBON,
    );
    g.box(0, y + 1.38, -0.55, L + 1, 0.05, 0.05, R.LIGHTMETAL);
    g.box(0, y + 0.42, -0.55, L + 1, 0.92, 0.03, R.GLASS);
    for (let x = -L / 2; x <= L / 2; x += W / 4) g.box(x, y + 0.36, -0.55, 0.05, 1.05, 0.05, R.LIGHTMETAL);
  }
  // race control
  const T = L / 2 + 5.2;
  g.box(T, -1.4, 5, 8.4, 1.45, 9.6, R.CONCRETE);
  g.box(T, 0, 5, 7.6, 17, 8.6, R.HULL, { layer: 'facade', seed: 0.93, aoBase: 0.7 });
  for (let k = 0; k < 5; k++) {
    g.box(T, 2.6 + k * 2.9, 0.62, 7.9, 1.7, 0.16, R.GLASS);
    g.box(T, 2.35 + k * 2.9, 0.56, 8.3, 0.2, 0.5, R.LIGHTMETAL);
  }
  g.box(T, 17, 4.4, 10.2, 3.6, 11, R.GLASS);
  g.box(T, 16.8, 4.4, 10.6, 0.36, 11.4, R.HULL);
  g.box(T, 20.6, 4.4, 11, 0.5, 11.8, R.HULL);
  for (let k = 0; k <= 7; k++)
    for (const z of [-1.14, 9.94]) g.box(T - 5.1 + k * (10.2 / 7), 17.1, z, 0.12, 3.5, 0.1, R.LIGHTMETAL);
  g.box(T, 17.3, 1.4, 8.4, 0.1, 4, R.LAMP, glow);
  g.box(T, 21.1, 4.4, 9, 2.6, 0.5, R.ACC1);
  board(g, T - 4.4, T + 4.4, 21.2, 23.6, 4.13, o.name, R.ACC1, R.HULL);
  g.tube(
    [
      [T + 3, 21, 7],
      [T + 3, 30, 7],
    ],
    0.12,
    R.LIGHTMETAL,
    5,
  );
  g.blob(T + 3, 30.1, 7, 0.2, 0.25, 0.2, R.RAIN, 6, 4, glow);
  g.at(T - 3, 21.1, 7);
  g.lathe(
    [
      [0.1, 0],
      [0.12, 1.4],
      [1.5, 2.2],
      [1.4, 2.3],
      [0.05, 1.7],
    ],
    () => R.LIGHTMETAL,
    12,
  );
  g.pop();
  g.pop();
}

/** A sponsor's bridge over the road. Its frame has x along the road and z across it. */
export function bridge(
  g: Builder,
  o: {
    x: number;
    y: number;
    z: number;
    ry: number;
    wall: number;
    role: number;
    ink: number;
    sign: number;
    other: number;
  },
) {
  const W = o.wall + 1.6,
    lo = 6.2,
    hi = 8.7;
  g.at(o.x, o.y, o.z, o.ry);
  for (const z of [-W, W]) {
    for (const x of [-1.1, 1.1]) g.box(x, -0.6, z, 0.28, hi + 0.5, 0.28, R.METAL);
    for (let k = 0; k < 5; k++)
      g.tube(
        [
          [-1.1, k * 1.6, z],
          [1.1, k * 1.6 + 1.5, z],
        ],
        0.05,
        R.METAL,
        4,
      );
    g.box(0, -0.6, z, 3, 1.5, 1.1, R.CONCRETE);
    g.box(0, 1.2, z + Math.sign(z) * -0.3, 2.3, 4.4, 0.12, o.role);
  }
  for (const y of [lo - 0.12, hi]) for (const x of [-1.1, 1.1]) g.box(x, y, 0, 0.2, 0.2, W * 2, R.METAL);
  for (let z = -W; z < W - 0.1; z += W / 6)
    for (const x of [-1.1, 1.1])
      g.tube(
        [
          [x, lo, z],
          [x, hi, z + W / 12],
          [x, lo, z + W / 6],
        ],
        0.045,
        R.METAL,
        4,
      );
  for (const [x, s, id] of [
    [1.24, 1, o.sign],
    [-1.24, -1, o.other],
  ] as const) {
    g.box(x - s * 0.06, lo, 0, 0.1, hi - lo + 0.1, W * 2 - 0.6, o.role);
    for (const c of [-1, 1]) {
      const a = c * W * 0.5 + s * W * 0.44,
        b = c * W * 0.5 - s * W * 0.44;
      g.quad([x, lo + 0.25, a], [x, lo + 0.25, b], [x, hi - 0.15, b], [x, hi - 0.15, a], o.role, {
        layer: 'sign',
        role2: o.ink,
        uv: signUV(c > 0 ? id : (id + 5) % 8),
      });
    }
  }
  for (let k = -3; k <= 3; k++)
    g.quad(
      [-0.8, lo - 0.02, k * W * 0.27 - 0.3],
      [0.8, lo - 0.02, k * W * 0.27 - 0.3],
      [0.8, lo - 0.02, k * W * 0.27 + 0.3],
      [-0.8, lo - 0.02, k * W * 0.27 + 0.3],
      R.LAMP,
      glow,
    );
  g.pop();
}

/** A big screen on a scaffold, facing -z. */
export function bigScreen(g: Builder, x: number, y: number, z: number, ry: number, sign = 5) {
  g.at(x, y, z, ry);
  for (const q of [-3.6, 3.6])
    for (const d of [0.4, 2.2]) g.box(q, -0.8, d, 0.16, 5 + d * 1.8, 0.16, R.LIGHTMETAL);
  for (let k = 0; k < 4; k++)
    for (const q of [-3.6, 3.6])
      g.tube(
        [
          [q, k * 1.4, 0.4],
          [q, k * 1.4 + 1.3, 2.2],
        ],
        0.045,
        R.LIGHTMETAL,
        4,
      );
  g.box(0, 3.6, 0.2, 9.4, 5.5, 0.5, R.CARBON);
  g.quad([4.5, 3.8, -0.06], [-4.5, 3.8, -0.06], [-4.5, 8.9, -0.06], [4.5, 8.9, -0.06], R.ACC3, glow);
  board(g, -4.2, 4.2, 6.6, 8.5, -0.08, sign, R.CARBON, R.HULL);
  for (let k = 0; k < 4; k++) {
    g.quad(
      [4.1, 4.1 + k * 0.55, -0.08],
      [-1.4 + k * 0.7, 4.1 + k * 0.55, -0.08],
      [-1.4 + k * 0.7, 4.5 + k * 0.55, -0.08],
      [4.1, 4.5 + k * 0.55, -0.08],
      [R.ACC1, R.HULL, R.ACC2, R.HULL][k],
      glow,
    );
  }
  g.pop();
}

/** A marshals' post: a shelter, its light panel and two marshals, facing -z. */
export function marshalPost(g: Builder, crowd: Crowd, x: number, y: number, z: number, ry: number) {
  const F = frame(x, y, z, ry);
  g.at(x, y, z, ry);
  g.box(0, -0.8, 0.9, 2.6, 1.5, 1.8, R.CONCRETE);
  g.box(0, 0.7, 1.7, 2.6, 2.2, 0.1, R.ACC2);
  for (const s of [-1.25, 1.25]) {
    g.box(s, 0.7, 0.1, 0.08, 2.2, 0.08, R.METAL);
    g.box(s, 0.7, 0.9, 0.06, 1.0, 1.6, R.ACC2);
  }
  g.box(0, 2.9, 0.8, 3, 0.12, 2.2, R.ACC2);
  g.box(1.9, 1.2, 0, 1.0, 1.0, 0.16, R.CARBON);
  g.quad([2.32, 1.28, -0.09], [1.48, 1.28, -0.09], [1.48, 2.12, -0.09], [2.32, 2.12, -0.09], R.SHUTTER, glow);
  g.pop();
  for (const q of [-0.6, 0.5]) {
    const p = F.at(q, 0.7, 0.55);
    crowd(p[0], p[1], p[2], -F.out[0], -F.out[1], false, 0.5, R.ACC2);
  }
}

/** A family car, nose towards +z. */
export function parkedCar(g: Builder, x: number, y: number, z: number, ry: number, role: number) {
  g.at(x, y, z, ry);
  const ring = (z: number, w: number, lo: number, hi: number): V3[] => [
    [-w, lo, z],
    [-w * 1.02, (lo + hi) / 2, z],
    [-w * 0.93, hi, z],
    [w * 0.93, hi, z],
    [w * 1.02, (lo + hi) / 2, z],
    [w, lo, z],
  ];
  g.loft(
    [
      ring(-2.15, 0.78, 0.36, 0.78),
      ring(-1.9, 0.88, 0.24, 0.95),
      ring(-0.9, 0.91, 0.22, 0.98),
      ring(0.9, 0.91, 0.22, 0.95),
      ring(1.85, 0.86, 0.24, 0.82),
      ring(2.15, 0.74, 0.34, 0.66),
    ],
    () => role,
    {},
    true,
    [role, role],
  );
  const top: V3[][] = [
    [-1.75, 0.8, 0.95],
    [-1.05, 0.68, 1.42],
    [0.25, 0.68, 1.44],
    [1.05, 0.8, 0.94],
  ].map(
    ([a, w, h]) =>
      [
        [-w, h, a],
        [w, h, a],
      ] as V3[],
  );
  top
    .slice(0, -1)
    .forEach((p, i) => g.quad(p[0], p[1], top[i + 1][1], top[i + 1][0], i === 1 ? role : R.GLASS));
  for (const s of [0, 1]) {
    const q = top.map((p) => p[s]);
    g.quad(q[0], q[1], q[2], q[3], R.GLASS);
  }
  for (const a of [-1.32, 1.36])
    for (const s of [-1, 1]) {
      g.at(s * 0.84, 0.32, a);
      g.loft(
        [-0.1, 0.1].map((u) =>
          Array.from(
            { length: 10 },
            (_, k) => [u, Math.sin((k / 10) * 6.283) * 0.32, Math.cos((k / 10) * 6.283) * 0.32] as V3,
          ),
        ),
        () => R.TYRE,
        {},
        true,
        [R.LIGHTMETAL, R.LIGHTMETAL],
      );
      g.pop();
    }
  for (const s of [-1, 1]) {
    g.quad([s * 0.42, 0.6, 2.12], [s * 0.76, 0.6, 2.0], [s * 0.76, 0.72, 2.0], [s * 0.42, 0.72, 2.1], R.HULL);
    g.quad(
      [s * 0.5, 0.66, -2.13],
      [s * 0.8, 0.66, -2.02],
      [s * 0.8, 0.8, -2.02],
      [s * 0.5, 0.8, -2.1],
      R.RAIN,
    );
  }
  g.pop();
}

/** An airship over the circuit, wearing the race's name. */
export function airship(g: Builder, x: number, y: number, z: number, ry: number, role: number) {
  g.at(x, y, z, ry);
  const L = 42,
    ring = (t: number): V3[] => {
      const w = 5.6 * Math.sqrt(Math.max(0, 1 - Math.abs(t * 2 - 1) ** 2.4)) + 0.02;
      return Array.from({ length: 18 }, (_, k) => {
        const a = (k / 18) * Math.PI * 2;
        return [(t - 0.5) * L, Math.sin(a) * w, Math.cos(a) * w] as V3;
      });
    };
  g.loft(
    Array.from({ length: 19 }, (_, i) => ring(i / 18)),
    (i, k) => (i < 2 || i > 15 ? role : k > 9 && k < 17 ? role : R.HULL),
  );
  for (const [a, b] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    g.quad(
      [-L * 0.33, a * 4.2, b * 4.2],
      [-L * 0.47, a * 2, b * 2],
      [-L * 0.5, a * 7.4, b * 7.4],
      [-L * 0.42, a * 7.6, b * 7.6],
      role,
    );
  g.box(2, -7.4, 0, 7.4, 2, 2.3, R.HULL);
  g.box(2.2, -6.9, 0, 6.4, 0.9, 2.36, R.GLASS);
  for (const s of [-1, 1])
    g.quad(
      [s * 11, -2.1, s * 5.58],
      [-s * 11, -2.1, s * 5.58],
      [-s * 11, 2.6, s * 5.5],
      [s * 11, 2.6, s * 5.5],
      R.HULL,
      { layer: 'sign', role2: role, uv: signUV(5) },
    );
  g.pop();
}

export type Site = {
  circuit: Circuit;
  g: Builder;
  r: () => number;
  crowd: Crowd;
  lamps: Lamp[];
  flag: (x: number, y: number, z: number, h: number, role: number, ph?: number) => void;
  nearest: (x: number, y: number) => { d: number };
  ground: (x: number, y: number) => number;
  /** Ground a building may stand on. */ free?: (x: number, y: number) => boolean;
  stands: number;
  seats?: (readonly [number, number])[];
  name: number;
  bridges: number;
  bays: number;
  /** Straights that must stay open, in metres from the line. */ keep?: [number, number][];
};
/**
 * Lay out the race weekend round a lap: the pit building and the main stand on the start straight, more stands
 * wherever there is room, sponsor bridges, screens and marshals. Every footprint is checked against the road, the
 * lie of the land and whatever is already built. Returns a test for ground that is now spoken for.
 */
export function weekend(o: Site) {
  const { circuit: c, g, r, crowd, lamps } = o,
    NS = c.n,
    D = c.step,
    WALL = c.wall,
    w = (i: number) => ((i % NS) + NS) % NS,
    built = g.footprint(3, o.ground, ['road', 'apron', 'fence', 'leaf', 'flag']);
  type Box = { x: number; y: number; tx: number; ty: number; half: number; deep: number };
  const taken: Box[] = [],
    lap: { i: number; side: number; half: number }[] = [];
  const inside = (b: Box, x: number, y: number, m: number) => {
    const dx = x - b.x,
      dy = y - b.y;
    return Math.abs(dx * b.tx + dy * b.ty) < b.half + m && Math.abs(-dx * b.ty + dy * b.tx) < b.deep / 2 + m;
  };
  const busy = (x: number, y: number, m = 2) => taken.some((b) => inside(b, x, y, m));
  /** Where a building `len` long and `deep` deep would stand beside sample i, or null if it does not fit there. */
  const fit = (i: number, side: number, len: number, deep: number, gap: number, up = 0) => {
    const p = w(i),
      tx = c.tx[p],
      ty = c.ty[p],
      nx = -ty * side,
      ny = tx * side,
      h = c.h[p];
    let rise = -9,
      fall = 9;
    for (let j = -Math.ceil(len / 2 / D); j <= Math.ceil(len / 2 / D); j++) {
      const q = w(p + j);
      if (c.tunnel[q] || Math.abs(c.k[q]) > 0.012) return null;
    }
    for (let a = -len / 2; a <= len / 2 + 0.1; a += len / Math.ceil(len / 3))
      for (let b = 0; b <= deep + 0.1; b += deep / Math.ceil(deep / 3)) {
        const x = c.x[p] + tx * a + nx * (WALL + gap + b),
          y = c.y[p] + ty * a + ny * (WALL + gap + b);
        if (
          o.nearest(x, y).d < WALL + gap - 0.5 ||
          busy(x, y) ||
          (b > 0.5 && built(x, y)) ||
          (o.free && !o.free(x, y))
        )
          return null;
        const e = o.ground(x, y) - h;
        rise = Math.max(rise, e);
        fall = Math.min(fall, e);
      }
    if (rise > up + 0.7 || fall < -3) return null;
    return {
      x: c.x[p] + nx * (WALL + gap),
      y: h,
      z: -(c.y[p] + ny * (WALL + gap)),
      ry: Math.atan2(nx, -ny),
      box: {
        x: c.x[p] + nx * (WALL + gap + deep / 2),
        y: c.y[p] + ny * (WALL + gap + deep / 2),
        tx,
        ty,
        half: len / 2,
        deep,
      } as Box,
    };
  };
  const place = (i: number, side: number, len: number, b: Box) => {
      taken.push(b);
      lap.push({ i: w(i), side, half: len / 2 });
    },
    apart = (i: number, side: number, m: number) =>
      lap.every(
        (q) => q.side !== side || Math.min(Math.abs(q.i - w(i)), NS - Math.abs(q.i - w(i))) * D > m + q.half,
      );
  const kept = (i: number) => (o.keep ?? []).some(([a, b]) => w(i) * D > a && w(i) * D < b);
  // the pit building, as near the line as it will go, with the main stand across from it
  let pitSide = 0;
  search: for (let bays = o.bays; bays >= 5; bays -= 2)
    for (let d = 0; d < 70 / D; d++)
      for (const s of [1, -1])
        for (const side of [-1, 1]) {
          const L = bays * 7.6 + 11,
            i = s * d - Math.round(10 / D),
            at = fit(i, side, L + 4, 14, 3.4);
          if (!at) continue;
          pitBuilding(g, r, crowd, lamps, o.flag, {
            ...at,
            x: at.x - Math.cos(at.ry) * 4.6,
            z: at.z + Math.sin(at.ry) * 4.6,
            bays,
            name: o.name,
          });
          place(i, side, L, at.box);
          pitSide = side;
          break search;
        }
  const seats = o.seats ?? [
    [R.ACC1, R.HULL],
    [R.ACC3, R.HULL],
    [R.ACC2, R.CARBON],
  ];
  let made = 0;
  const stand = (i: number, side: number, len: number, rows: number) => {
    const deep = 1.6 + rows * 0.92,
      at = fit(i, side, len, deep, 3.2);
    if (!at) return false;
    grandstand(g, r, crowd, lamps, {
      ...at,
      length: len,
      rows,
      roof: 3.6,
      seats: seats[made % seats.length],
      sign: made * 3,
    });
    place(i, side, len, at.box);
    made++;
    for (const e of [-1, 0, 1]) {
      const u = e * (len / 2 - 1),
        s = Math.sin(at.ry),
        q = Math.cos(at.ry),
        z = 1.6 + rows * 0.92;
      o.flag(
        at.x + u * q + z * s,
        at.y + 1.35 + rows * 0.55 + 6,
        at.z - u * s + z * q,
        4.4,
        [R.ACC1, R.ACC2, R.HULL, R.ACC3][(made + e + 4) % 4],
        made + e,
      );
    }
    return true;
  };
  main: for (const [len, rows] of [
    [72, 15],
    [54, 13],
    [36, 11],
  ])
    for (let d = 0; d < 110 / D; d += 2)
      for (const s of [-1, 1])
        for (const side of [-pitSide || 1, pitSide || -1])
          if (stand(s * d - Math.round(24 / D), side, len, rows)) break main;
  // the rest of the lap, spread by jumping round it in golden-ratio steps
  for (const [len, rows] of [
    [54, 12],
    [36, 10],
    [27, 8],
  ])
    for (let k = 1; k < 160 && made < o.stands; k++) {
      const i = Math.round(((k * 0.61803) % 1) * NS),
        side = c.k[i] > 0 ? -1 : c.k[i] < 0 ? 1 : k % 2 ? 1 : -1;
      if (kept(i)) continue;
      for (const q of [side, -side]) if (apart(i, q, 130) && stand(i, q, len, rows)) break;
    }
  let bridges = 0;
  const crossings: number[] = [];
  for (let k = 1; k < 90 && bridges < o.bridges; k++) {
    // over a straight, away from the line and from anything with a roof
    const i = Math.round(((k * 0.61803 + 0.31) % 1) * NS);
    if (i * D < 90 || (NS - i) * D < 90 || kept(i)) continue;
    let ok = true;
    for (let j = -6; j <= 6; j++)
      if (c.tunnel[w(i + j)] || Math.abs(c.k[w(i + j)]) > 0.006 || Math.abs(c.h[w(i + j)] - c.h[i]) > 0.8)
        ok = false;
    if (
      !ok ||
      !apart(i, 1, 8) ||
      !apart(i, -1, 8) ||
      crossings.some((q) => Math.min(Math.abs(q - i), NS - Math.abs(q - i)) * D < 320)
    )
      continue;
    if (
      [-1, 1].some((s) =>
        lamps.some(
          (l) =>
            l.reach > 9 &&
            Math.hypot(l.x - (c.x[i] - c.ty[i] * s * (WALL + 1)), l.z + (c.y[i] + c.tx[i] * s * (WALL + 1))) <
              9,
        ),
      )
    )
      continue;
    const both = [-1, 1].map((s) => fit(i, s, 5, 0.5, 1.4));
    if (both.some((b) => !b)) continue;
    const [role, ink, sign, other] = [
      [R.ACC1, R.HULL, 5, 0],
      [R.ACC3, R.HULL, 1, 6],
      [R.CARBON, R.ACC2, 6, 3],
    ][bridges % 3];
    bridge(g, {
      x: c.x[i],
      y: c.h[i],
      z: -c.y[i],
      ry: Math.atan2(c.ty[i], c.tx[i]),
      wall: WALL,
      role,
      ink,
      sign,
      other,
    });
    both.forEach((b, e) => place(i, e ? 1 : -1, 5, b!.box));
    crossings.push(i);
    bridges++;
  }
  for (const q of lap.slice(0, 5))
    for (const d of [0, 14, -14, 26]) {
      const i = w(q.i + d),
        at = fit(i, -q.side, 9.6, 3, 3.4);
      if (at && apart(i, -q.side, 6)) {
        bigScreen(g, at.x, at.y, at.z, at.ry, 5);
        place(i, -q.side, 9.6, at.box);
        break;
      }
    }
  for (let i = Math.round(70 / D), n = 0; i < NS; i += Math.round(155 / D), n++)
    for (const d of [0, 6, -6, 12]) {
      const side = n % 2 ? 1 : -1,
        at = fit(i + d, side, 4.6, 2.2, 2.2);
      if (at && apart(i + d, side, 4)) {
        marshalPost(g, crowd, at.x, at.y, at.z, at.ry);
        place(i + d, side, 4.6, at.box);
        break;
      }
    }
  return { taken: busy, made, bridges, pit: pitSide, lap };
}
