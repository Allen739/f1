import * as THREE from 'three/webgpu';

type Sector = { start: number; count: number; sphere: THREE.Sphere; near: number; seen: boolean };

/** Join the map squares of one material into a single geometry, remembering which stretch of the index each square owns. */
function join(parts: THREE.BufferGeometry[]) {
  let verts = 0,
    indices = 0;
  for (const g of parts) {
    verts += g.getAttribute('position').count;
    indices += g.index!.count;
  }
  const out = new THREE.BufferGeometry(),
    index = new Uint32Array(indices),
    sectors: Sector[] = [];
  for (const [name, size, make] of [
    ['position', 3, (a: ArrayLike<number>) => new THREE.BufferAttribute(a as Float32Array, 3)],
    ['nrm', 4, (a: ArrayLike<number>) => new THREE.BufferAttribute(a as Int8Array, 4, true)],
    ['tag', 4, (a: ArrayLike<number>) => new THREE.BufferAttribute(a as Uint8Array, 4, true)],
    ['uv', 2, (a: ArrayLike<number>) => new THREE.BufferAttribute(a as Float32Array, 2)],
  ] as const) {
    const all =
      name === 'nrm'
        ? new Int8Array(verts * size)
        : name === 'tag'
          ? new Uint8Array(verts * size)
          : new Float32Array(verts * size);
    let at = 0;
    for (const g of parts) {
      const a = g.getAttribute(name).array;
      all.set(a as Float32Array, at);
      at += a.length;
    }
    out.setAttribute(name, make(all));
  }
  let v = 0,
    i = 0;
  for (const g of parts) {
    const src = g.index!.array;
    for (let k = 0; k < src.length; k++) index[i + k] = src[k] + v;
    sectors.push({ start: i, count: src.length, sphere: g.boundingSphere!.clone(), near: 0, seen: false });
    v += g.getAttribute('position').count;
    i += src.length;
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return { geometry: out, sectors };
}

/**
 * All the scenery of one material as a single object. Each frame it lists the map squares the camera can see, nearest
 * first, and the whole list goes to the graphics card as one multi-draw. The renderer does its bookkeeping once per
 * material instead of once per square, and what is off camera still costs nothing.
 *
 * It uses the draw-list half of three's BatchedMesh and none of the per-object matrices: the city never moves.
 */
export class Sectors extends THREE.Mesh {
  readonly isBatchedMesh = true;
  private list: Sector[];
  private order: Sector[] = [];
  _multiDrawStarts: Int32Array;
  _multiDrawCounts: Int32Array;
  _multiDrawCount = 0;
  _multiDrawBytesPerElement = 4;
  _mergedDrawStarts: Int32Array;
  _mergedDrawCounts: Int32Array;
  _mergedDrawInstanceCounts: Int32Array;
  _mergedDrawCount = 0;
  // the renderer looks at these to notice changes; there are none to notice
  _matricesTexture = { id: 0, version: 0 };
  _indirectTexture = { version: 0 };
  _colorsTexture = null;

  readonly joined: ReturnType<typeof join>;
  /** How far away, in metres, these are still worth drawing. */ reach = Infinity;

  constructor(joined: ReturnType<typeof join>, material: THREE.Material) {
    super(joined.geometry, material);
    this.joined = joined;
    const n = joined.sectors.length;
    this.list = joined.sectors.map((s) => ({ ...s }));
    this.frustumCulled = false;
    this._multiDrawStarts = new Int32Array(n);
    this._multiDrawCounts = new Int32Array(n);
    this._mergedDrawStarts = this._multiDrawStarts;
    this._mergedDrawCounts = this._multiDrawCounts;
    this._mergedDrawInstanceCounts = new Int32Array(n).fill(1);
  }
  static join = join;

  /** Choose what to draw. Returns how many stretches of the index that came to. */
  aim(frustum: THREE.Frustum, eye: THREE.Vector3) {
    const o = this.order;
    o.length = 0;
    for (const s of this.list)
      if (frustum.intersectsSphere(s.sphere)) {
        s.near = s.sphere.center.distanceTo(eye) - s.sphere.radius;
        if (s.near < this.reach) o.push(s);
      }
    o.sort((a, b) => a.near - b.near);
    return this.issue();
  }
  /** Draw only every `of`th square of what was chosen, starting at `k`: a big job shared out over several frames. */
  share(k: number, of: number) {
    let n = 0;
    for (let i = k; i < this.order.length; i += of) {
      const s = this.order[i];
      this._multiDrawStarts[n] = s.start * 4;
      this._multiDrawCounts[n++] = s.count;
    }
    this._multiDrawCount = this._mergedDrawCount = n;
    this.visible = n > 0;
  }
  /** Everything at once: used while shaders are being built. */
  all() {
    this.order = [...this.list];
    return this.issue();
  }
  private issue() {
    let n = 0;
    for (const s of this.order) {
      this._multiDrawStarts[n] = s.start * 4;
      this._multiDrawCounts[n++] = s.count;
    }
    this._multiDrawCount = this._mergedDrawCount = n;
    this.visible = n > 0;
    return n;
  }
}
