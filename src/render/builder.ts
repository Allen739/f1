import * as THREE from 'three/webgpu';
export type V3 = [number, number, number];
export type Opt = {
  layer?: string;
  role2?: number;
  seed?: number;
  flag?: number;
  ao?: number | number[];
  uv?: [number, number][];
  /** Two values from 0 to 1 per corner, in place of the second role and the seed. */ marks?: [
    number,
    number,
  ][];
};

/** A material layer's shapes in one map square. */
export type Part = { layer: string; fine: boolean; geometry: THREE.BufferGeometry };
/** One material's shapes in one map square, in arrays that double when they fill up. */
class Chunk {
  pos = new Float32Array(768);
  nrm = new Int8Array(1024);
  tag = new Uint8Array(1024);
  uv = new Float32Array(512);
  idx = new Uint32Array(512);
  verts = 0;
  count = 0;
  room() {
    if ((this.verts + 4) * 4 > this.nrm.length) {
      const n = this.nrm.length * 2,
        up = <T extends Float32Array | Int8Array | Uint8Array>(a: T, b: T) => {
          b.set(a as never);
          return b;
        };
      this.pos = up(this.pos, new Float32Array((n / 4) * 3));
      this.nrm = up(this.nrm, new Int8Array(n));
      this.tag = up(this.tag, new Uint8Array(n));
      this.uv = up(this.uv, new Float32Array(n / 2));
    }
    if (this.count + 6 > this.idx.length) {
      const b = new Uint32Array(this.idx.length * 2);
      b.set(this.idx);
      this.idx = b;
    }
  }
}

/**
 * Collects shapes and files them by material layer and by map square, so the renderer can skip what the camera
 * cannot see. Vertices are packed small: 28 bytes each instead of the usual 48.
 */
export class Builder {
  private chunks = new Map<string, Chunk>();
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private n3 = new THREE.Matrix3();
  private dirty = true;
  readonly cell: number;
  /** While true, shapes are filed as fine detail: too small to see from afar, so they are only drawn nearby. */ small = false;
  constructor(cell = Infinity) {
    this.cell = cell;
  }
  push(m: THREE.Matrix4) {
    this.stack.push(this.m.clone());
    this.m.multiply(m);
    this.dirty = true;
    return this;
  }
  pop() {
    this.m = this.stack.pop()!;
    this.dirty = true;
    return this;
  }
  at(x: number, y: number, z: number, ry = 0, s = 1) {
    return this.push(
      new THREE.Matrix4()
        .makeRotationY(ry)
        .setPosition(x, y, z)
        .multiply(new THREE.Matrix4().makeScale(s, s, s)),
    );
  }

  private emit(ps: V3[], ns: V3[], role: number, o: Opt) {
    if (this.dirty) {
      this.n3.getNormalMatrix(this.m);
      this.dirty = false;
    }
    const m = this.m.elements,
      q = this.n3.elements,
      w = this.world,
      n = ps.length,
      layer = this.small ? (o.layer ?? 'plain') + '~' : (o.layer ?? 'plain');
    let cx = 0,
      cz = 0;
    for (let i = 0; i < n; i++) {
      const p = ps[i],
        x = p[0],
        y = p[1],
        z = p[2];
      cx += w[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
      w[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      cz += w[i * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    const at =
      this.cell === Infinity
        ? 0
        : (Math.floor(cx / n / this.cell) + 5000) * 10000 + Math.floor(cz / n / this.cell) + 5000;
    if (layer !== this.lastLayer || at !== this.lastAt) {
      const key = `${layer}|${at}`;
      let c = this.chunks.get(key);
      if (!c) this.chunks.set(key, (c = new Chunk()));
      this.last = c;
      this.lastLayer = layer;
      this.lastAt = at;
    }
    const c = this.last!;
    c.room();
    const base = c.verts,
      ao = o.ao ?? 1,
      seed = Math.floor(((o.seed ?? 0) % 1) * 255),
      role2 = o.role2 ?? role,
      flag = o.flag ?? 0;
    for (let i = 0; i < n; i++) {
      const v = base + i,
        a = v * 3,
        b = v * 4,
        N = ns[i],
        x = q[0] * N[0] + q[3] * N[1] + q[6] * N[2],
        y = q[1] * N[0] + q[4] * N[1] + q[7] * N[2],
        z = q[2] * N[0] + q[5] * N[1] + q[8] * N[2],
        l = 127 / (Math.sqrt(x * x + y * y + z * z) || 1),
        k = o.marks?.[i],
        uv = o.uv?.[i];
      c.pos[a] = w[i * 3];
      c.pos[a + 1] = w[i * 3 + 1];
      c.pos[a + 2] = w[i * 3 + 2];
      c.nrm[b] = x * l;
      c.nrm[b + 1] = y * l;
      c.nrm[b + 2] = z * l;
      c.nrm[b + 3] = (typeof ao === 'number' ? ao : ao[i]) * 127;
      c.tag[b] = role;
      c.tag[b + 1] = k ? Math.round(k[0] * 255) : role2;
      c.tag[b + 2] = k ? Math.round(k[1] * 255) : seed;
      c.tag[b + 3] = flag;
      if (uv) {
        c.uv[v * 2] = uv[0];
        c.uv[v * 2 + 1] = uv[1];
      }
    }
    c.verts += n;
    let e = c.count;
    c.idx[e++] = base;
    c.idx[e++] = base + 1;
    c.idx[e++] = base + 2;
    if (n > 3) {
      c.idx[e++] = base;
      c.idx[e++] = base + 2;
      c.idx[e++] = base + 3;
    }
    c.count = e;
  }
  private world = new Float64Array(12);
  private last: Chunk | null = null;
  private lastLayer = '';
  private lastAt = -1;
  private flat(a: V3, b: V3, c: V3): V3 {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
      l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  }
  tri(a: V3, b: V3, c: V3, role: number, o: Opt = {}, ns?: V3[]) {
    const n = this.flat(a, b, c);
    this.emit([a, b, c], ns ?? [n, n, n], role, o);
  }
  quad(a: V3, b: V3, c: V3, d: V3, role: number, o: Opt = {}, ns?: V3[]) {
    let n = this.flat(a, b, c);
    if (n[0] === 0 && n[1] === 0 && n[2] === 0) n = this.flat(a, c, d);
    this.emit([a, b, c, d], ns ?? [n, n, n, n], role, o);
  }

  /** Box from its centre-bottom. Facade sides carry u = window bays and v = metres below the eaves. */
  box(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    role: number,
    o: Opt & { top?: number; noTop?: boolean; aoBase?: number } = {},
  ) {
    const facade = o.layer === 'facade',
      X = sx / 2,
      Z = sz / 2,
      t = (o.ao as number) ?? 1,
      b = o.aoBase ?? t;
    const side = (a: V3, c: V3, w: number) =>
      this.quad([a[0], y, a[2]], [c[0], y, c[2]], [c[0], y + sy, c[2]], [a[0], y + sy, a[2]], role, {
        ...o,
        ao: [b, b, t, t],
        uv: facade
          ? [
              [0, -sy],
              [Math.round(w / 2.7), -sy],
              [Math.round(w / 2.7), 0],
              [0, 0],
            ]
          : undefined,
      });
    side([x - X, 0, z + Z], [x + X, 0, z + Z], sx);
    side([x + X, 0, z - Z], [x - X, 0, z - Z], sx);
    side([x + X, 0, z + Z], [x + X, 0, z - Z], sz);
    side([x - X, 0, z - Z], [x - X, 0, z + Z], sz);
    if (!o.noTop)
      this.quad(
        [x - X, y + sy, z + Z],
        [x + X, y + sy, z + Z],
        [x + X, y + sy, z - Z],
        [x - X, y + sy, z - Z],
        o.top ?? role,
        { seed: o.seed, ao: t, flag: o.flag },
      );
  }
  /** Skin between rings with equal point counts, smooth across and along. */
  loft(
    rings: V3[][],
    role: (ring: number, seg: number) => number,
    o: Opt = {},
    closed = true,
    caps?: [number | null, number | null],
  ) {
    const R = rings.length,
      N = rings[0].length,
      M = closed ? N : N - 1,
      ns: V3[][] = rings.map((r) => r.map(() => [0, 0, 0] as V3));
    for (let i = 0; i < R - 1; i++)
      for (let j = 0; j < M; j++) {
        const k = (j + 1) % N,
          a = rings[i][j],
          b = rings[i][k],
          c = rings[i + 1][k],
          d = rings[i + 1][j],
          u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
          w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]],
          n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        for (const t of [ns[i][j], ns[i][k], ns[i + 1][k], ns[i + 1][j]]) {
          t[0] += n[0];
          t[1] += n[1];
          t[2] += n[2];
        }
      }
    ns.forEach((r) =>
      r.forEach((n) => {
        const l = Math.hypot(...n) || 1;
        n[0] /= l;
        n[1] /= l;
        n[2] /= l;
      }),
    );
    for (let i = 0; i < R - 1; i++)
      for (let j = 0; j < M; j++) {
        const k = (j + 1) % N;
        this.quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], role(i, j), o, [
          ns[i][j],
          ns[i][k],
          ns[i + 1][k],
          ns[i + 1][j],
        ]);
      }
    caps?.forEach((c, e) => {
      if (c == null) return;
      const r = rings[e ? R - 1 : 0],
        m: V3 = [0, 0, 0];
      r.forEach((p) => {
        m[0] += p[0] / N;
        m[1] += p[1] / N;
        m[2] += p[2] / N;
      });
      for (let j = 0; j < N; j++) {
        const p = r[j],
          q = r[(j + 1) % N];
        if (e) this.tri(m, p, q, c, o);
        else this.tri(m, q, p, c, o);
      }
    });
  }
  tube(path: V3[], r: number, role: number, seg = 6, o: Opt = {}) {
    this.loft(
      path.map((p, i) => {
        const a = path[Math.max(0, i - 1)],
          b = path[Math.min(path.length - 1, i + 1)],
          d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(),
          u = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0),
          s = new THREE.Vector3().crossVectors(d, u).normalize(),
          t = new THREE.Vector3().crossVectors(s, d);
        return Array.from({ length: seg }, (_, k) => {
          const q = (k / seg) * Math.PI * 2,
            c = Math.cos(q) * r,
            e = Math.sin(q) * r;
          return [p[0] + s.x * c + t.x * e, p[1] + s.y * c + t.y * e, p[2] + s.z * c + t.z * e] as V3;
        });
      }),
      () => role,
      o,
    );
  }
  /** Turned shape around the vertical: a list of [radius, height]. */
  lathe(profile: [number, number][], role: (i: number, seg: number) => number, seg = 12, o: Opt = {}) {
    this.loft(
      profile.map(([r, h]) =>
        Array.from({ length: seg }, (_, k) => {
          const q = (-k / seg) * Math.PI * 2;
          return [Math.cos(q) * r, h, Math.sin(q) * r] as V3;
        }),
      ),
      role,
      o,
    );
  }
  blob(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    role: number,
    seg = 10,
    rows = 6,
    o: Opt = {},
  ) {
    this.at(x, y, z);
    this.push(new THREE.Matrix4().makeScale(rx, ry, rz));
    this.lathe(
      Array.from({ length: rows + 1 }, (_, i) => {
        const a = -Math.PI / 2 + (i / rows) * Math.PI;
        return [Math.max(1e-4, Math.cos(a)), Math.sin(a)] as [number, number];
      }),
      () => role,
      seg,
      o,
    );
    this.pop();
    this.pop();
  }
  /** Map squares, `size` metres wide, where something already stands taller than half a metre. Loose layers such as leaves and flags do not count. */
  footprint(size: number, ground: (x: number, y: number) => number, skip: string[]) {
    const out = new Set<number>(),
      level = new Map<number, number>(),
      key = (x: number, z: number) => (Math.floor(x / size) + 4000) * 8000 + Math.floor(z / size) + 4000;
    for (const [name, c] of this.chunks) {
      if (skip.includes(name.split('|')[0].replace('~', ''))) continue;
      const p = c.pos;
      for (let q = 0; q < c.count; q += 3) {
        const a = c.idx[q] * 3,
          b = c.idx[q + 1] * 3,
          d = c.idx[q + 2] * 3,
          x = (p[a] + p[b] + p[d]) / 3,
          z = (p[a + 2] + p[b + 2] + p[d + 2]) / 3,
          k = key(x, z);
        let g = level.get(k);
        if (g === undefined) level.set(k, (g = ground(x, -z)));
        if (Math.max(p[a + 1], p[b + 1], p[d + 1]) < g + 0.6) continue;
        const n = Math.min(
          60,
          Math.max(
            1,
            Math.ceil(
              Math.max(
                Math.hypot(p[a] - p[b], p[a + 2] - p[b + 2]),
                Math.hypot(p[b] - p[d], p[b + 2] - p[d + 2]),
                Math.hypot(p[a] - p[d], p[a + 2] - p[d + 2]),
              ) / size,
            ),
          ),
        );
        for (let i = 0; i <= n; i++)
          for (let j = 0; j <= n - i; j++) {
            const s = i / n,
              t = j / n,
              w = 1 - s - t;
            out.add(key(p[a] * w + p[b] * s + p[d] * t, p[a + 2] * w + p[b + 2] * s + p[d + 2] * t));
          }
      }
    }
    return (x: number, y: number) => out.has(key(x, -y));
  }
  /** Draw `what` as fine detail. */
  fine(what: () => void) {
    const was = this.small;
    this.small = true;
    what();
    this.small = was;
  }
  build(): Part[] {
    return [...this.chunks].map(([key, c]) => {
      const g = new THREE.BufferGeometry(),
        n = c.verts;
      g.setAttribute('position', new THREE.BufferAttribute(c.pos.slice(0, n * 3), 3));
      g.setAttribute('nrm', new THREE.BufferAttribute(c.nrm.slice(0, n * 4), 4, true));
      g.setAttribute('tag', new THREE.BufferAttribute(c.tag.slice(0, n * 4), 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(c.uv.slice(0, n * 2), 2));
      g.setIndex(
        new THREE.BufferAttribute(
          n > 65535 ? c.idx.slice(0, c.count) : new Uint16Array(c.idx.subarray(0, c.count)),
          1,
        ),
      );
      g.computeBoundingSphere();
      const [name] = key.split('|'),
        fine = name.endsWith('~');
      return { layer: fine ? name.slice(0, -1) : name, fine, geometry: g };
    });
  }
}
