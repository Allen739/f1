// The crowd: every person is one instance, sorted into map squares. Each frame the squares in view are handed to one of three bodies by distance.
import * as THREE from 'three/webgpu';
import type { Fan } from './city.ts';
import { spectator } from './grandstand.ts';

const CELL = 22,
  STRIDE = 8;
type Square = { from: number; n: number; sphere: THREE.Sphere; body: number };

export class Crowd {
  readonly meshes: THREE.Mesh[] = [];
  private all: Float32Array;
  private squares: Square[] = [];
  private sets: { buffer: THREE.InstancedInterleavedBuffer; geometry: THREE.InstancedBufferGeometry }[] = [];
  private last = '';
  private most: number;
  constructor(fans: Fan[], material: THREE.Material) {
    const cells = new Map<string, Fan[]>();
    for (const f of fans) {
      const k = Math.floor(f.x / CELL) + ',' + Math.floor(f.z / CELL);
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(f);
    }
    this.most = fans.length;
    this.all = new Float32Array(fans.length * STRIDE);
    let at = 0;
    for (const list of cells.values()) {
      const from = at,
        c = new THREE.Vector3();
      let radius = 0; // stepping through a square in golden-ratio jumps means any part of it is an even sample, for the lower crowd settings
      const order = list
        .map((f, i) => ({ f, key: (i * 0.61803) % 1 }))
        .sort((a, b) => a.key - b.key)
        .map((q) => q.f);
      for (const f of order) {
        this.all.set(
          [f.x, f.y, f.z, f.turn, f.shirt, f.skin, f.tall, ((at * 0.618) % 1) * 0.99 + (f.wave ? 1 : 0)],
          at * STRIDE,
        );
        at++;
        c.add(new THREE.Vector3(f.x, f.y, f.z));
      }
      c.divideScalar(list.length);
      for (const f of list) radius = Math.max(radius, Math.hypot(f.x - c.x, f.y - c.y, f.z - c.z));
      this.squares.push({ from, n: list.length, sphere: new THREE.Sphere(c, radius + 2.4), body: 0 });
    }
    for (let body = 0; body < 3; body++) {
      const src = spectator(body),
        g = new THREE.InstancedBufferGeometry(),
        buffer = new THREE.InstancedInterleavedBuffer(
          new Float32Array(Math.max(1, fans.length) * STRIDE),
          STRIDE,
        );
      buffer.setUsage(THREE.DynamicDrawUsage);
      for (const k of ['position', 'nrm', 'tag', 'uv']) g.setAttribute(k, src.getAttribute(k));
      g.setIndex(src.index);
      g.setAttribute('spot', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
      g.setAttribute('who', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
      g.instanceCount = 0;
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false;
      m.renderOrder = 1;
      this.meshes.push(m);
      this.sets.push({ buffer, geometry: g });
    }
  }
  /** Decide who is drawn and how closely. `density` is the share of people kept, `near` scales how far the better bodies reach. */
  aim(frustum: THREE.Frustum | null, eye: THREE.Vector3, density: number, near: number) {
    const pick: Square[] = [];
    let key = `${density}`;
    const lists: Square[][] = [[], [], []];
    for (let i = 0; i < this.squares.length; i++) {
      const s = this.squares[i];
      if (frustum && !frustum.intersectsSphere(s.sphere)) continue;
      const d = s.sphere.center.distanceTo(eye) - s.sphere.radius * 0.6;
      s.body = d < 24 * near ? 0 : d < 85 * near ? 1 : 2;
      if (d > 900) continue;
      lists[s.body].push(s);
      pick.push(s);
      key += `,${i}:${s.body}`;
    }
    if (key === this.last) return;
    this.last = key;
    lists.forEach((list, b) => {
      const { buffer, geometry } = this.sets[b],
        out = buffer.array as Float32Array;
      let n = 0;
      for (const s of list) {
        const k = Math.ceil(s.n * density);
        out.set(this.all.subarray(s.from * STRIDE, (s.from + k) * STRIDE), n * STRIDE);
        n += k;
      }
      geometry.instanceCount = n;
      this.meshes[b].visible = n > 0;
      if (n) {
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, n * STRIDE);
        buffer.needsUpdate = true;
      }
    });
  }
  /** One person in each body, for building shaders. */
  sample() {
    this.last = '';
    this.sets.forEach(({ buffer, geometry }, b) => {
      (buffer.array as Float32Array).set(this.all.subarray(0, STRIDE));
      geometry.instanceCount = Math.min(1, this.most);
      buffer.clearUpdateRanges();
      buffer.needsUpdate = true;
      this.meshes[b].visible = true;
    });
  }
  dispose() {
    for (const { geometry } of this.sets) geometry.dispose();
  }
}
