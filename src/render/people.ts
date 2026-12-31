// The driver out of the car: suit, boots, gloves and helmet, about 1.8 m tall. Built in the car's own space, so they stand beside it wherever it is parked and wear its colours.
import * as THREE from 'three/webgpu';
import { Builder, type V3 } from './builder.ts';
import { PART } from './carModel.ts';
import { ROLE } from './roles.ts';

export type Pose = 'stand' | 'cheer';
type Joint = [x: number, y: number, z: number, wide: number, deep?: number];

export function buildDriver(pose: Pose) {
  const g = new Builder(),
    A = ROLE.CAR0,
    B = A + 1,
    C = A + 2,
    K = ROLE.CARBON,
    o = { flag: PART.HERO, seed: 0.4 };
  /** A sleeve or a leg: rings threaded along a curve through the joints. */
  const limb = (
    joints: Joint[],
    role: (t: number, k: number) => number,
    seg = 12,
    fine = 4,
    caps: [number | null, number | null] = [null, null],
  ) => {
    const curve = new THREE.CatmullRomCurve3(
        joints.map((j) => new THREE.Vector3(j[0], j[1], j[2])),
        false,
        'centripetal',
      ),
      n = (joints.length - 1) * fine,
      rings: V3[][] = [];
    let side = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        p = curve.getPoint(t),
        d = curve.getTangent(t),
        u = t * (joints.length - 1),
        a = joints[Math.min(joints.length - 2, Math.floor(u))],
        b = joints[Math.min(joints.length - 1, Math.floor(u) + 1)],
        f = u - Math.min(joints.length - 2, Math.floor(u)),
        e = f * f * (3 - 2 * f),
        w = a[3] + (b[3] - a[3]) * e,
        dp = (a[4] ?? a[3]) + ((b[4] ?? b[3]) - (a[4] ?? a[3])) * e;
      side = side.clone().addScaledVector(d, -side.dot(d)).normalize();
      const up = new THREE.Vector3().crossVectors(d, side);
      rings.push(
        Array.from({ length: seg }, (_, k) => {
          const q = (k / seg) * Math.PI * 2,
            c = Math.cos(q) * w,
            s = Math.sin(q) * dp;
          return [
            p.x + side.x * c + up.x * s,
            p.y + side.y * c + up.y * s,
            p.z + side.z * c + up.z * s,
          ] as V3;
        }),
      );
    }
    g.loft(rings, (i, k) => role((i + 0.5) / n, k), o, true, caps);
  };
  g.at(1.32, 0, -0.35, -0.95); // by the front of the sidepod, facing the camera of the home screen
  for (const s of [1, -1]) {
    limb(
      [
        [s * 0.098, 0.98, 0.005, 0.1, 0.112],
        [s * 0.112, 0.78, 0.0, 0.092, 0.1],
        [s * 0.125, 0.53, -0.012, 0.066, 0.074],
        [s * 0.132, 0.36, 0.012, 0.064, 0.072],
        [s * 0.14, 0.15, 0.02, 0.05, 0.056],
      ],
      (t, k) => (t > 0.94 ? C : (s > 0 ? k === 11 || k === 0 : k === 5 || k === 6) ? C : B),
      12,
      5,
    );
    // boots: ankle, instep, toe
    const bx = s * 0.142,
      boot = (z: number, y: number, w: number, h: number): V3[] =>
        Array.from({ length: 10 }, (_, k) => {
          const q = (k / 10) * Math.PI * 2,
            c = Math.cos(q),
            d = Math.sin(q);
          return [bx + s * 0.02 * -z + c * w, Math.max(0.012, y + d * h), z] as V3;
        });
    g.loft(
      [
        boot(0.095, 0.06, 0.03, 0.045),
        boot(0.075, 0.075, 0.045, 0.075),
        boot(0.02, 0.09, 0.05, 0.095),
        boot(-0.05, 0.065, 0.05, 0.066),
        boot(-0.13, 0.042, 0.05, 0.042),
        boot(-0.18, 0.032, 0.034, 0.026),
      ],
      (i) => (i > 2 ? B : A),
      o,
      true,
      [A, B],
    );
    g.box(bx, 0, -0.045, 0.1, 0.014, 0.26, ROLE.TYRE, o);
  }
  // torso, belt and collar
  const ring = (y: number, w: number, d: number, z = 0): V3[] =>
    Array.from({ length: 20 }, (_, k) => {
      const q = (k / 20) * Math.PI * 2,
        c = Math.cos(q),
        s = Math.sin(q);
      return [Math.sign(c) * Math.abs(c) ** 0.86 * w, y, z + Math.sign(s) * Math.abs(s) ** 0.9 * d] as V3;
    });
  g.loft(
    [
      ring(0.9, 0.15, 0.105),
      ring(0.97, 0.182, 0.124),
      ring(1.06, 0.172, 0.12),
      ring(1.16, 0.172, 0.121, -0.004),
      ring(1.28, 0.192, 0.131, -0.008),
      ring(1.38, 0.208, 0.132, -0.006),
      ring(1.45, 0.204, 0.116),
      ring(1.5, 0.15, 0.092, 0.006),
      ring(1.535, 0.082, 0.078, 0.008),
    ],
    (i, k) => (i === 1 ? C : k === 0 || k === 19 || k === 9 || k === 10 ? C : i > 5 ? A : B),
    o,
    true,
    [B, null],
  );
  g.loft([ring(1.52, 0.078, 0.076, 0.006), ring(1.575, 0.07, 0.07, 0.004)], () => C, o);
  g.quad(
    [-0.05, 1.03, -0.129],
    [0.05, 1.03, -0.129],
    [0.05, 1.065, -0.128],
    [-0.05, 1.065, -0.128],
    ROLE.LIGHTMETAL,
    o,
  );
  g.quad([0.004, 1.08, -0.1265], [-0.004, 1.08, -0.1265], [-0.004, 1.5, -0.098], [0.004, 1.5, -0.098], K, o); // zip
  const patch = (x: number, y: number, w: number, h: number, z: number, ink: number) =>
    g.quad([x - w, y - h, z], [x + w, y - h, z], [x + w, y + h, z + 0.004], [x - w, y + h, z + 0.004], B, {
      flag: PART.DECAL,
      seed: 0.4,
      role2: ink,
      uv: [
        [1, 0],
        [0, 0],
        [0, 1],
        [1, 1],
      ],
    });
  patch(0, 1.405, 0.13, 0.024, -0.142, A);
  patch(0.0, 1.335, 0.1, 0.018, -0.146, C);
  // arms: folded, or thrown up in celebration
  for (const s of [1, -1]) {
    const folded: Joint[] =
      s > 0
        ? [
            [0.12, 1.405, 0.004, 0.07],
            [0.205, 1.412, 0.002, 0.079],
            [0.262, 1.34, -0.012, 0.07],
            [0.292, 1.22, -0.055, 0.056],
            [0.25, 1.165, -0.135, 0.054],
            [0.1, 1.185, -0.21, 0.047],
            [-0.035, 1.215, -0.222, 0.038],
          ]
        : [
            [-0.12, 1.405, 0.004, 0.07],
            [-0.205, 1.412, 0.002, 0.079],
            [-0.262, 1.34, -0.012, 0.07],
            [-0.292, 1.22, -0.06, 0.056],
            [-0.245, 1.17, -0.15, 0.054],
            [-0.09, 1.23, -0.245, 0.047],
            [0.06, 1.272, -0.236, 0.038],
          ];
    const raised: Joint[] = [
        [s * 0.11, 1.4, 0.004, 0.07],
        [s * 0.2, 1.43, 0.002, 0.08],
        [s * 0.275, 1.5, -0.008, 0.068],
        [s * 0.36, 1.62, -0.03, 0.056],
        [s * 0.39, 1.7, -0.045, 0.053],
        [s * 0.37, 1.86, -0.055, 0.045],
        [s * 0.35, 1.97, -0.06, 0.037],
      ],
      arm = pose === 'cheer' ? raised : folded;
    limb(arm, (t, k) => (t > 0.95 ? C : k % 6 === 0 ? C : t < 0.24 ? A : B), 12, 5, [B, K]);
    const wrist = new THREE.Vector3(...(arm[arm.length - 1].slice(0, 3) as V3)),
      dir = wrist
        .clone()
        .sub(new THREE.Vector3(...(arm[arm.length - 2].slice(0, 3) as V3)))
        .normalize(),
      at = (d: number, up = 0): V3 => [wrist.x + dir.x * d, wrist.y + dir.y * d + up, wrist.z + dir.z * d];
    if (pose === 'cheer') {
      g.blob(...at(0.055), 0.045, 0.052, 0.045, A, 10, 6, o);
      for (let k = 0; k < 4; k++)
        g.blob(
          at(0.075)[0] + (k - 1.5) * 0.019,
          at(0.075)[1],
          at(0.075)[2] - 0.028,
          0.012,
          0.026,
          0.016,
          A,
          6,
          4,
          o,
        );
    } else {
      limb(
        [
          [...at(0), 0.036],
          [...at(0.045), 0.044, 0.03],
          [...at(0.1), 0.034, 0.022],
        ] as Joint[],
        () => A,
        10,
        3,
        [A, A],
      );
      for (let k = 0; k < 4; k++) {
        const u = at(0.085, 0.03 - k * 0.02),
          v = at(0.16, 0.026 - k * 0.018);
        g.tube(
          [u, [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, u[2] + 0.006], [v[0], v[1], v[2] + 0.035]],
          0.0115,
          A,
          6,
          o,
        );
      }
    }
  }
  // helmet: shell, chin bar, tinted visor, tear-off post, top fin and vents
  const H = 1.695,
    shell = (y: number): [number, number, number] => {
      const t = y / 0.142,
        r = Math.sqrt(Math.max(0, 1 - t * t)) ** 0.86;
      return [0.126 * r, 0.15 * r, y < 0 ? 0.012 * t : 0.012];
    };
  const rows = Array.from({ length: 15 }, (_, i) => -0.128 + (i / 14) * 0.269),
    hoop = (y: number, grow = 0): V3[] => {
      const [w, d, z] = shell(y);
      return Array.from({ length: 28 }, (_, k) => {
        const q = (k / 28) * Math.PI * 2 - Math.PI / 2,
          chin = Math.max(0, -Math.sin(q)) ** 2 * Math.max(0, -y) * 0.26;
        return [Math.cos(q) * (w + grow), H + y, z + Math.sin(q) * (d + grow) - chin] as V3;
      });
    };
  g.loft(
    rows.map((y) => hoop(y)),
    (i, k) => {
      const y = rows[i] + 0.01,
        front = k < 8 || k > 19;
      if (y > -0.024 && y < 0.05 && front) return ROLE.GLASS;
      return i < 2
        ? K
        : Math.abs(k - 14) < 2 || ((k > 25 || k < 2) && y > 0.05)
          ? C
          : y > 0.07
            ? A
            : y < -0.06
              ? A
              : B;
    },
    o,
    true,
    [K, B],
  );
  const brow = hoop(0.058, 0.007),
    brow2 = hoop(0.074, 0.003);
  for (let k = -8; k < 8; k++) {
    const a = (k + 28) % 28,
      b = (k + 29) % 28;
    g.quad(brow[a], brow[b], brow2[b], brow2[a], K, o);
  }
  for (const s of [1, -1]) {
    g.at(s * 0.128, H + 0.012, 0.006, 0);
    g.blob(0, 0, 0, 0.008, 0.02, 0.02, ROLE.LIGHTMETAL, 8, 4, o);
    g.pop();
    g.box(s * 0.045, H - 0.09, -0.158, 0.03, 0.014, 0.012, K, o);
  }
  g.box(0, H + 0.128, 0.05, 0.1, 0.014, 0.09, K, o);
  g.pop();
  return g.build()[0].geometry;
}
