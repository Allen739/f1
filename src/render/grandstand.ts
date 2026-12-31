import { Builder, type V3 } from './builder.ts';
import { ROLE as R } from './roles.ts';

/**
 * One person facing +Z, about 1.75 m tall, in three grades: 0 up close, 1 across the road, 2 far away.
 * Flags say which parts move or come and go: 1 and 2 are the arms, 3 a cap, 4 long hair, 5 a small flag held up in the right hand.
 */
export function spectator(grade = 0) {
  const b = new Builder();
  if (grade === 2) {
    // a folded card for the body and one for the head: seen from anywhere in front it has volume
    const fold = (y0: number, y1: number, w: number, d: number, role: number, flag = 0) => {
      b.quad([-w, y0, -d], [0, y0, d], [0, y1, d], [-w, y1, -d], role, { flag });
      b.quad([0, y0, d], [w, y0, -d], [w, y1, -d], [0, y1, d], role, { flag });
    };
    fold(0, 0.78, 0.16, 0.06, R.CARBON);
    fold(0.76, 1.38, 0.25, 0.09, R.HULL);
    fold(1.4, 1.72, 0.12, 0.08, R.SKIN);
    b.quad([-0.31, 0.7, 0], [-0.22, 0.7, 0], [-0.19, 1.3, 0], [-0.28, 1.3, 0], R.SKIN, { flag: 1 });
    b.quad([0.22, 0.7, 0], [0.31, 0.7, 0], [0.28, 1.3, 0], [0.19, 1.3, 0], R.SKIN, { flag: 2 });
    return b.build()[0].geometry;
  }
  const fine = grade === 0,
    sides = fine ? 8 : 5,
    ring = (y: number, w: number, d: number, z = 0): V3[] =>
      Array.from({ length: sides }, (_, k) => {
        const a = (k / sides) * Math.PI * 2 + 0.2;
        return [Math.cos(a) * w, y, z + Math.sin(a) * d] as V3;
      });
  for (const s of [-1, 1]) {
    const x = s * 0.095,
      arm = { flag: s < 0 ? 1 : 2 };
    if (fine) {
      b.loft(
        [
          ring(0.06, 0.055, 0.06, 0.0),
          ring(0.42, 0.066, 0.075, 0.03),
          ring(0.5, 0.074, 0.08, 0.035),
          ring(0.86, 0.1, 0.11),
        ].map((r) => r.map(([a, y, c]) => [a + x * (1.25 - y * 0.25), y, c] as V3)),
        () => R.CARBON,
      );
      b.box(x * 1.25, 0, 0.05, 0.095, 0.085, 0.27, R.HULL);
    } else b.box(x * 1.1, 0, 0.01, 0.14, 0.84, 0.16, R.CARBON);
    b.tube(
      [
        [s * 0.205, 1.35, 0],
        [s * 0.255, 1.18, 0.0],
        [s * 0.275, 1.05, 0.02],
      ],
      fine ? 0.064 : 0.07,
      R.HULL,
      fine ? 6 : 4,
      arm,
    );
    b.tube(
      [
        [s * 0.272, 1.08, 0.02],
        [s * 0.285, 0.93, 0.05],
        [s * 0.262, 0.77, 0.14],
      ],
      0.043,
      R.SKIN,
      fine ? 6 : 3,
      arm,
    );
    if (fine) b.blob(s * 0.258, 0.725, 0.165, 0.045, 0.06, 0.05, R.SKIN, 6, 4, arm);
  }
  b.loft(
    fine
      ? [
          ring(0.8, 0.165, 0.115),
          ring(0.98, 0.16, 0.112),
          ring(1.2, 0.2, 0.13, 0.01),
          ring(1.36, 0.205, 0.115),
          ring(1.43, 0.11, 0.075),
        ]
      : [ring(0.78, 0.17, 0.12), ring(1.32, 0.215, 0.125), ring(1.43, 0.1, 0.07)],
    () => R.HULL,
    {},
    true,
    [null, R.HULL],
  );
  if (fine) {
    b.box(0, 0.8, 0.0, 0.335, 0.05, 0.235, R.TYRE);
    b.tube(
      [
        [0, 1.4, 0],
        [0, 1.52, 0.01],
      ],
      0.052,
      R.SKIN,
      6,
    );
    b.quad([-0.045, 1.02, 0.131], [0.045, 1.02, 0.131], [0.045, 1.14, 0.142], [-0.045, 1.14, 0.142], R.PAINT);
  } // belt, neck and a pass on a lanyard
  const [seg, rows] = fine ? [10, 7] : [6, 4];
  b.blob(0, 1.615, 0.012, 0.088, 0.122, 0.102, R.SKIN, seg, rows);
  if (fine) {
    b.box(0, 1.59, 0.108, 0.026, 0.045, 0.03, R.SKIN);
    b.quad(
      [-0.078, 1.605, 0.096],
      [0.078, 1.605, 0.096],
      [0.078, 1.65, 0.093],
      [-0.078, 1.65, 0.093],
      R.TYRE,
    );
  }
  b.blob(0, 1.662, -0.018, 0.1, 0.098, 0.108, R.TYRE, seg, rows);
  b.blob(0, 1.52, -0.075, 0.092, 0.17, 0.052, R.TYRE, 6, 4, { flag: 4 });
  b.blob(0, 1.672, -0.004, 0.109, 0.1, 0.118, R.HULL, seg, rows, { flag: 3 });
  b.box(0, 1.685, 0.14, 0.17, 0.016, 0.13, R.HULL, { flag: 3 });
  b.tube(
    [
      [0.262, 0.86, 0.16],
      [0.262, 0.2, 0.2],
    ],
    0.01,
    R.LIGHTMETAL,
    3,
    { flag: 5 },
  );
  b.quad([0.262, 0.2, 0.2], [0.262, 0.52, 0.18], [0.72, 0.5, 0.2], [0.72, 0.18, 0.22], R.HULL, { flag: 5 });
  return b.build()[0].geometry;
}

/** Street-facing detail only. The local frame has its positive Z axis out into the street. */
export function frontage(g: Builder, width: number, height: number, seed: number) {
  const trim = seed > 0.56 ? R.ACC3 : R.ACC1;
  const span = width * 0.76;
  g.box(0, height - 0.38, 0.08, width, 0.25, 0.39, R.LIGHTMETAL);
  const floors = Math.min(3, Math.floor((height - 2.5) / 2.9));
  for (let floor = 1; floor <= floors; floor++) {
    const y = height - floor * 2.9 + 0.44;
    if (floor % 2 === 0 && seed < 0.5) continue;
    const size = Math.min(span, 7.5);
    g.box(0, y, 0.43, size, 0.17, 1.02, R.CONCRETE);
    g.box(0, y + 1, 0.91, size, 0.066, 0.08, R.METAL);
    for (let i = 0; i <= 8; i++)
      g.box(size * (i / 8 - 0.5), y + 0.16, 0.91, 0.05, 0.85, 0.05, R.METAL, { noTop: true });
    if ((floor + seed * 10) % 3 < 1.4) {
      const x = size * 0.25;
      g.box(x, y + 0.17, 0.7, 1.35, 0.36, 0.39, R.ROOF2);
      for (let k = -1; k <= 1; k++) g.blob(x + k * 0.42, y + 0.62, 0.7, 0.31, 0.25, 0.24, R.TREE, 5, 3);
    }
    // Washing lines and pot plants make the balconies lived-in.
    if (seed > 0.22 && floor >= 1) {
      const line = size * 0.76,
        ly = y + 0.86;
      g.box(0, ly, 0.9, line, 0.026, 0.026, R.LIGHTMETAL);
      const n = 4 + Math.floor((seed * 5) % 3);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n,
          h = (seed * 53 + k * 31) % 1,
          col = [R.HULL, R.ACC1, R.ACC3, R.ACC2, R.WALL3][Math.floor(((seed * 71 + k * 19) % 1) * 5)];
        const x = (u - 0.5) * line * 0.92,
          w = 0.16 + h * 0.11,
          drop = 0.32 + ((seed * 29 + k * 17) % 1) * 0.34;
        if (u < 0.22 || u > 0.78) continue;
        g.quad(
          [x - w, ly - 0.03, 0.915],
          [x + w, ly - 0.03, 0.915],
          [x + w * 0.88, ly - drop, 0.945],
          [x - w * 0.88, ly - drop, 0.945],
          col,
          { ao: 0.94 },
        );
      }
    }
  }
  // Canvas valance, warm display windows, entrance and a perpendicular lightbox.
  g.box(0, 0.14, 0.035, span, 2.68, 0.12, R.GLASS);
  for (const x of [-0.5, -0.14, 0.14, 0.5]) g.box(x * span, 0.1, 0.13, 0.11, 2.74, 0.15, R.METAL);
  g.box(0, 2.6, 0.16, span, 0.14, 0.09, R.LAMP, { flag: 1 });
  // Warm wall lanterns either side of the shopfront, plus tiled door jambs and potted shrubs.
  for (const s of [-1, 1]) {
    g.box(s * span * 0.54, 2.86, 0.34, 0.09, 0.09, 0.46, R.METAL);
    g.box(s * span * 0.54, 2.62, 0.54, 0.17, 0.28, 0.17, R.LAMP, { flag: 1 });
    g.box(s * span * 0.54, 2.86, 0.54, 0.22, 0.07, 0.22, R.METAL);
  }
  if (seed > 0.35)
    for (const s of [-1, 1]) {
      const x = s * span * 0.58;
      g.box(x, 0.08, 0.42, 0.4, 0.62, 0.4, R.ROOF2);
      g.box(x, 0.7, 0.42, 0.46, 0.08, 0.46, R.STONE);
      g.blob(x, 1.06, 0.42, 0.43, 0.38, 0.4, seed > 0.7 ? R.TREE2 : R.TREE, 6, 4);
    }
  // A flowering vine climbs the plaster on some houses.
  if (seed > 0.5) {
    const vx = (seed > 0.75 ? 1 : -1) * width * 0.4;
    g.tube(
      [
        [vx, 0.15, 0.16],
        [vx + 0.34, height * 0.34, 0.2],
        [vx - 0.2, height * 0.66, 0.18],
        [vx + 0.16, height * 0.9, 0.14],
      ],
      0.075,
      R.TRUNK,
      4,
    );
    for (let k = 0; k < 7; k++) {
      const yy = 0.9 + (k / 6) * (height * 0.82),
        side = ((seed * 43 + k * 23) % 1) - 0.5;
      g.blob(
        vx + side * 1.1,
        yy,
        0.28,
        0.34,
        0.27,
        0.26,
        k % 3 === 0 ? R.ACC1 : k % 3 === 1 ? R.TREE : R.ACC3,
        5,
        3,
      );
    }
  }
  for (let k = 0; k < 11; k++) {
    const x = span * (k / 11 - 0.5),
      end = x + span / 11,
      colour = k % 2 ? R.HULL : trim;
    g.quad([x, 3.24, 0], [end, 3.24, 0], [end, 2.84, 1.32], [x, 2.84, 1.32], colour);
    g.quad([x, 2.84, 1.32], [end, 2.84, 1.32], [end, 2.62, 1.32], [x, 2.62, 1.32], colour);
  }
  const x = width * 0.43;
  g.box(x, 4.85, 0.65, 0.09, 0.12, 1.34, R.METAL);
  g.box(x, 3.25, 0.94, 0.19, 1.62, 0.87, trim, { flag: 1 });
  for (let k = 0; k < 3; k++) g.box(x, 3.55 + k * 0.4, 0.94, 0.22, 0.12, 0.55, R.LAMP, { flag: 1 });
}
