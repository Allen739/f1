import * as THREE from 'three';

/** Palette slots. Every surface in the world points at one of these, never at a raw colour. */
export const ROLE = {
  ROAD: 0, PAINT: 1, KERB_A: 2, KERB_B: 3, CONCRETE: 4, QUAY: 5, GRASS: 6, FAR1: 7, WALL1: 8, WALL2: 9, WALL3: 10, WALL4: 11,
  ROOF: 12, ROOF2: 13, GLASS: 14, TREE: 15, TRUNK: 16, METAL: 17, LIGHTMETAL: 18, ACC1: 19, ACC2: 20, ACC3: 21, TYRE: 22,
  CARBON: 23, SKIN: 24, HULL: 25, LAMP: 26, RAIN: 27, FAR2: 28, TREE2: 29, STONE: 30, SHUTTER: 31,
  CAR0: 32, // 8 cars x 3 slots
} as const;
export const ROLES = 56;
/** How the surface shader treats it. */
export const KIND = { PLAIN: 0, FACADE: 1, ATLAS: 2, GLOW: 3, ROAD: 4, CAR: 5, CARATLAS: 6, FENCE: 7 } as const;

type V3 = [number, number, number];
export type Opt = { kind?: number; seed?: number; ao?: number | number[]; uv?: [number, number][]; role2?: number };

export class Geo {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; meta: number[] = []; // meta: role, kind, seed, ao
  aux: number[] = []; // role2
  m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = [];
  private v = new THREE.Vector3(); private n3 = new THREE.Matrix3();
  push(m: THREE.Matrix4) { this.stack.push(this.m.clone()); this.m.multiply(m); return this; }
  pop() { this.m = this.stack.pop()!; return this; }
  at(x: number, y: number, z: number, ry = 0, s = 1) {
    return this.push(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).multiply(new THREE.Matrix4().makeScale(s, s, s)));
  }
  vert(p: V3, n: V3, role: number, o: Opt, i: number) {
    this.v.set(...p).applyMatrix4(this.m); this.pos.push(this.v.x, this.v.y, this.v.z);
    this.v.set(...n).applyMatrix3(this.n3.getNormalMatrix(this.m)).normalize(); this.nor.push(this.v.x, this.v.y, this.v.z);
    const uv = o.uv?.[i] ?? [0, 0]; this.uv.push(uv[0], uv[1]);
    this.meta.push(role, o.kind ?? 0, o.seed ?? 0, Array.isArray(o.ao) ? o.ao[i] : o.ao ?? 1); this.aux.push(o.role2 ?? role);
  }
  tri(a: V3, b: V3, c: V3, role: number, o: Opt = {}, ns?: V3[]) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
    [a, b, c].forEach((p, i) => this.vert(p, ns?.[i] ?? n, role, o, i));
  }
  quad(a: V3, b: V3, c: V3, d: V3, role: number, o: Opt = {}, ns?: V3[]) {
    const pick = (ix: number[]): Opt => ({ ...o, uv: o.uv && ix.map((i) => o.uv![i]), ao: Array.isArray(o.ao) ? ix.map((i) => (o.ao as number[])[i]) : o.ao });
    this.tri(a, b, c, role, pick([0, 1, 2]), ns && [ns[0], ns[1], ns[2]]);
    this.tri(a, c, d, role, pick([0, 2, 3]), ns && [ns[0], ns[2], ns[3]]);
  }
  /** Box from its centre-bottom. Facade sides carry u = window bays, v = metres below the eaves. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, role: number, o: Opt & { top?: number; noTop?: boolean; aoBase?: number } = {}) {
    const facade = o.kind === KIND.FACADE, X = sx / 2, Z = sz / 2, b = o.aoBase ?? (o.ao as number) ?? 1, t = (o.ao as number) ?? 1, top = o.top ?? role;
    const side = (a: V3, c: V3, w: number) => this.quad([a[0], y, a[2]], [c[0], y, c[2]], [c[0], y + sy, c[2]], [a[0], y + sy, a[2]], role,
      { ...o, ao: [b, b, t, t], uv: facade ? [[0, -sy], [Math.round(w / 2.7), -sy], [Math.round(w / 2.7), 0], [0, 0]] : [[0, 0], [w, 0], [w, sy], [0, sy]] });
    side([x - X, 0, z + Z], [x + X, 0, z + Z], sx); side([x + X, 0, z - Z], [x - X, 0, z - Z], sx);
    side([x + X, 0, z + Z], [x + X, 0, z - Z], sz); side([x - X, 0, z - Z], [x - X, 0, z + Z], sz);
    if (!o.noTop) this.quad([x - X, y + sy, z + Z], [x + X, y + sy, z + Z], [x + X, y + sy, z - Z], [x - X, y + sy, z - Z], top, { seed: o.seed, ao: t });
  }
  /** Skin between rings of equal point count, smooth across and along. */
  loft(rings: V3[][], role: (ring: number, seg: number) => number, o: Opt = {}, closed = true, caps?: [number | null, number | null]) {
    const R = rings.length, N = rings[0].length, ns: V3[][] = rings.map((r) => r.map(() => [0, 0, 0] as V3));
    const add = (i: number, j: number, n: number[]) => { const t = ns[i][j]; t[0] += n[0]; t[1] += n[1]; t[2] += n[2]; };
    const M = closed ? N : N - 1;
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < M; j++) {
      const k = (j + 1) % N, a = rings[i][j], b = rings[i][k], c = rings[i + 1][k], d = rings[i + 1][j];
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      add(i, j, n); add(i, k, n); add(i + 1, k, n); add(i + 1, j, n);
    }
    ns.forEach((r) => r.forEach((n) => { const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }));
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < M; j++) {
      const k = (j + 1) % N;
      this.quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], role(i, j), o, [ns[i][j], ns[i][k], ns[i + 1][k], ns[i + 1][j]]);
    }
    caps?.forEach((c, e) => {
      if (c == null) return; const r = rings[e ? R - 1 : 0], m: V3 = [0, 0, 0];
      r.forEach((p) => { m[0] += p[0] / N; m[1] += p[1] / N; m[2] += p[2] / N; });
      for (let j = 0; j < N; j++) { const p = r[j], q = r[(j + 1) % N]; e ? this.tri(m, p, q, c, o) : this.tri(m, q, p, c, o); }
    });
  }
  tube(path: V3[], r: number, role: number, seg = 6, o: Opt = {}) {
    const rings = path.map((p, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const u = new THREE.Vector3(0, 1, 0); if (Math.abs(d.y) > 0.95) u.set(1, 0, 0);
      const s = new THREE.Vector3().crossVectors(d, u).normalize(), t = new THREE.Vector3().crossVectors(s, d);
      return Array.from({ length: seg }, (_, k) => { const q = (k / seg) * Math.PI * 2, c = Math.cos(q) * r, e = Math.sin(q) * r;
        return [p[0] + s.x * c + t.x * e, p[1] + s.y * c + t.y * e, p[2] + s.z * c + t.z * e] as V3; });
    });
    this.loft(rings, () => role, o);
  }
  /** Lathe around Y: profile of [radius, height]. */
  lathe(profile: [number, number][], role: (i: number) => number, seg = 12, o: Opt = {}) {
    this.loft(profile.map(([r, h]) => Array.from({ length: seg }, (_, k) => { const q = (-k / seg) * Math.PI * 2; return [Math.cos(q) * r, h, Math.sin(q) * r] as V3; })), role, o);
  }
  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, role: number, seg = 10, rows = 6, o: Opt = {}) {
    this.at(x, y, z); this.push(new THREE.Matrix4().makeScale(rx, ry, rz));
    this.lathe(Array.from({ length: rows + 1 }, (_, i) => { const a = -Math.PI / 2 + (i / rows) * Math.PI; return [Math.max(1e-4, Math.cos(a)), Math.sin(a)] as [number, number]; }), () => role, seg, o);
    this.pop(); this.pop();
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('meta', new THREE.Float32BufferAttribute(this.meta, 4));
    g.setAttribute('role2', new THREE.Float32BufferAttribute(this.aux, 1));
    return g;
  }
}

export function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

/** Lettering for boards and cars, drawn here into one mask texture. No font files are shipped. */
export const SIGNS = ['PORT MAREN', 'ODA FERRIES', 'MAROLA SODA', 'NINE BELLS COFFEE', 'KITEFIN', 'AFTERGRID GP', 'TAMARIND TYRES', 'CALDER & VOSS'];
export function makeAtlas(font: string) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center';
  SIGNS.forEach((s, i) => { g.save(); g.font = font.replace('SIZE', '104px'); const w = g.measureText(s).width; g.translate(512, i * 128 + 69); g.scale(Math.min(1.5, 960 / w), 1); g.fillText(s, 0, 0); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
export const signUV = (i: number): [number, number][] => { const a = 1 - (i + 1) / 8, b = 1 - i / 8; return [[0, a], [1, a], [1, b], [0, b]]; };
