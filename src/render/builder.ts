import * as THREE from 'three/webgpu';
export type V3 = [number, number, number];
export type Opt = { layer?: string; role2?: number; seed?: number; flag?: number; ao?: number | number[]; uv?: [number, number][]; /** Two values from 0 to 1 per corner, in place of the second role and the seed. */ marks?: [number, number][] };

class Chunk { pos: number[] = []; nrm: number[] = []; tag: number[] = []; uv: number[] = []; idx: number[] = []; }

/**
 * Collects shapes and files them by material layer and by map square, so the renderer can skip what the camera
 * cannot see. Vertices are packed small: 28 bytes each instead of the usual 48.
 */
export class Builder {
  private chunks = new Map<string, Chunk>(); private m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = []; private v = new THREE.Vector3(); private n3 = new THREE.Matrix3(); private dirty = true;
  readonly cell: number;
  constructor(cell = Infinity) { this.cell = cell; }
  push(m: THREE.Matrix4) { this.stack.push(this.m.clone()); this.m.multiply(m); this.dirty = true; return this; }
  pop() { this.m = this.stack.pop()!; this.dirty = true; return this; }
  at(x: number, y: number, z: number, ry = 0, s = 1) { return this.push(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).multiply(new THREE.Matrix4().makeScale(s, s, s))); }

  private emit(ps: V3[], ns: V3[], role: number, o: Opt) {
    if (this.dirty) { this.n3.getNormalMatrix(this.m); this.dirty = false; }
    const w = ps.map((p) => this.v.set(...p).applyMatrix4(this.m).toArray() as V3); let key = o.layer ?? 'plain';
    if (this.cell !== Infinity) { let cx = 0, cz = 0; for (const p of w) { cx += p[0] / w.length; cz += p[2] / w.length; } key += `|${Math.floor(cx / this.cell)}|${Math.floor(cz / this.cell)}`; }
    let c = this.chunks.get(key); if (!c) this.chunks.set(key, (c = new Chunk())); const base = c.pos.length / 3;
    w.forEach((p, i) => { c.pos.push(p[0], p[1], p[2]); this.v.set(...ns[i]).applyMatrix3(this.n3).normalize(); c.nrm.push(this.v.x * 127, this.v.y * 127, this.v.z * 127, (Array.isArray(o.ao) ? o.ao[i] : o.ao ?? 1) * 127);
      const k = o.marks?.[i]; c.tag.push(role, k ? Math.round(k[0] * 255) : o.role2 ?? role, k ? Math.round(k[1] * 255) : Math.floor(((o.seed ?? 0) % 1) * 255), o.flag ?? 0); const uv = o.uv?.[i] ?? [0, 0]; c.uv.push(uv[0], uv[1]); });
    if (w.length === 3) c.idx.push(base, base + 1, base + 2); else c.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  private flat(a: V3, b: V3, c: V3): V3 { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; }
  tri(a: V3, b: V3, c: V3, role: number, o: Opt = {}, ns?: V3[]) { const n = this.flat(a, b, c); this.emit([a, b, c], ns ?? [n, n, n], role, o); }
  quad(a: V3, b: V3, c: V3, d: V3, role: number, o: Opt = {}, ns?: V3[]) { let n = this.flat(a, b, c); if (n[0] === 0 && n[1] === 0 && n[2] === 0) n = this.flat(a, c, d); this.emit([a, b, c, d], ns ?? [n, n, n, n], role, o); }

  /** Box from its centre-bottom. Facade sides carry u = window bays and v = metres below the eaves. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, role: number, o: Opt & { top?: number; noTop?: boolean; aoBase?: number } = {}) {
    const facade = o.layer === 'facade', X = sx / 2, Z = sz / 2, t = (o.ao as number) ?? 1, b = o.aoBase ?? t;
    const side = (a: V3, c: V3, w: number) => this.quad([a[0], y, a[2]], [c[0], y, c[2]], [c[0], y + sy, c[2]], [a[0], y + sy, a[2]], role, { ...o, ao: [b, b, t, t], uv: facade ? [[0, -sy], [Math.round(w / 2.7), -sy], [Math.round(w / 2.7), 0], [0, 0]] : undefined });
    side([x - X, 0, z + Z], [x + X, 0, z + Z], sx); side([x + X, 0, z - Z], [x - X, 0, z - Z], sx); side([x + X, 0, z + Z], [x + X, 0, z - Z], sz); side([x - X, 0, z - Z], [x - X, 0, z + Z], sz);
    if (!o.noTop) this.quad([x - X, y + sy, z + Z], [x + X, y + sy, z + Z], [x + X, y + sy, z - Z], [x - X, y + sy, z - Z], o.top ?? role, { seed: o.seed, ao: t, flag: o.flag });
  }
  /** Skin between rings with equal point counts, smooth across and along. */
  loft(rings: V3[][], role: (ring: number, seg: number) => number, o: Opt = {}, closed = true, caps?: [number | null, number | null]) {
    const R = rings.length, N = rings[0].length, M = closed ? N : N - 1, ns: V3[][] = rings.map((r) => r.map(() => [0, 0, 0] as V3));
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < M; j++) { const k = (j + 1) % N, a = rings[i][j], b = rings[i][k], c = rings[i + 1][k], d = rings[i + 1][j], u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      for (const t of [ns[i][j], ns[i][k], ns[i + 1][k], ns[i + 1][j]]) { t[0] += n[0]; t[1] += n[1]; t[2] += n[2]; } }
    ns.forEach((r) => r.forEach((n) => { const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }));
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < M; j++) { const k = (j + 1) % N; this.quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], role(i, j), o, [ns[i][j], ns[i][k], ns[i + 1][k], ns[i + 1][j]]); }
    caps?.forEach((c, e) => { if (c == null) return; const r = rings[e ? R - 1 : 0], m: V3 = [0, 0, 0]; r.forEach((p) => { m[0] += p[0] / N; m[1] += p[1] / N; m[2] += p[2] / N; }); for (let j = 0; j < N; j++) { const p = r[j], q = r[(j + 1) % N]; if (e) this.tri(m, p, q, c, o); else this.tri(m, q, p, c, o); } });
  }
  tube(path: V3[], r: number, role: number, seg = 6, o: Opt = {}) {
    this.loft(path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = new THREE.Vector3().crossVectors(d, u).normalize(), t = new THREE.Vector3().crossVectors(s, d);
      return Array.from({ length: seg }, (_, k) => { const q = (k / seg) * Math.PI * 2, c = Math.cos(q) * r, e = Math.sin(q) * r; return [p[0] + s.x * c + t.x * e, p[1] + s.y * c + t.y * e, p[2] + s.z * c + t.z * e] as V3; }); }), () => role, o);
  }
  /** Turned shape around the vertical: a list of [radius, height]. */
  lathe(profile: [number, number][], role: (i: number, seg: number) => number, seg = 12, o: Opt = {}) { this.loft(profile.map(([r, h]) => Array.from({ length: seg }, (_, k) => { const q = (-k / seg) * Math.PI * 2; return [Math.cos(q) * r, h, Math.sin(q) * r] as V3; })), role, o); }
  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, role: number, seg = 10, rows = 6, o: Opt = {}) {
    this.at(x, y, z); this.push(new THREE.Matrix4().makeScale(rx, ry, rz)); this.lathe(Array.from({ length: rows + 1 }, (_, i) => { const a = -Math.PI / 2 + (i / rows) * Math.PI; return [Math.max(1e-4, Math.cos(a)), Math.sin(a)] as [number, number]; }), () => role, seg, o); this.pop(); this.pop();
  }
  build(): { layer: string; geometry: THREE.BufferGeometry }[] {
    return [...this.chunks].map(([key, c]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3)); g.setAttribute('nrm', new THREE.Int8BufferAttribute(c.nrm, 4, true)); g.setAttribute('tag', new THREE.Uint8BufferAttribute(c.tag, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c.uv, 2));
      g.setIndex(c.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(c.idx, 1) : new THREE.Uint16BufferAttribute(c.idx, 1)); g.computeBoundingSphere(); return { layer: key.split('|')[0], geometry: g }; });
  }
}
