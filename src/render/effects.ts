import * as THREE from 'three/webgpu';
import { clamp, rng } from '../core/maths.ts';
import type { Stage } from './stage.ts';
import { look, T, two } from './surfaces.ts';
type N = any;
const { attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, Discard, exp, float, fract, length, log2, max, min, mix, select, sin, cos, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4, atan, normalize, abs, dot, floor } = T;

const PUFFS = 420, SKIDS = 1400, WORDS = ['SKREE!', 'KRAK!', 'BONK!', 'VRRRT!', 'WHOMP!', 'TSSS!'];
export type Word = 0 | 1 | 2 | 3 | 4 | 5;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

/**
 * Smoke, sparks, tyre marks and lettering. Each puff is written to the card once, at birth; its whole life is then
 * worked out in the vertex shader from the clock, so a hundred puffs cost the processor nothing.
 * Puffs are solid shapes, so the ink pass outlines them like everything else.
 */
export class Effects {
  private puffs = new THREE.InstancedInterleavedBuffer(new Float32Array(PUFFS * 12).fill(-99), 12); private skids = new THREE.InstancedInterleavedBuffer(new Float32Array(SKIDS * 8), 8);
  private nextPuff = 0; private nextSkid = 0; private skidCount = 0; private r = rng(11); private skidGeo = quad(); private words: { mesh: THREE.Mesh; at: N; born: number }[] = []; private nextWord = 0;

  constructor(stage: Stage) {
    const clip = (p: N) => cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p, 1)), P = attribute('position', 'vec3');
    { // puffs: a = place + birth, b = push + life, c = size, kind (0 smoke, 1 spark, 2 dust), seed
      const g = quad(); this.puffs.setUsage(THREE.DynamicDrawUsage); ['pa', 'pb', 'pc'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.puffs, 4, i * 4))); g.instanceCount = PUFFS;
      const a = attribute('pa', 'vec4'), b = attribute('pb', 'vec4'), c = attribute('pc', 'vec4'), age = look.time.sub(a.w), t = age.div(b.w), alive = step(0, age).mul(step(t, 1)), spark = c.y.greaterThan(0.5).and(c.y.lessThan(1.5)), drag = select(spark, float(1.1), float(2.6));
      const place = (s: N) => a.xyz.add(b.xyz.mul(float(1).sub(exp(s.mul(drag).negate())).div(drag))).add(vec3(0, select(spark, s.mul(s).mul(-4.9), s.mul(0.55)), 0));
      const grow = smoothstep(0, 0.22, t).mul(0.75).add(t.mul(0.55)).mul(float(1).sub(smoothstep(0.62, 1, t))), size = select(spark, float(0.016).mul(float(1).sub(t)), c.x.mul(grow).mul(smoothstep(2.2, 6.5, length(cameraPosition.sub(place(age)))))).mul(alive), now = place(age), was = place(max(age.sub(0.035), 0));
      const right = cameraWorldMatrix.element(T.int(0)).xyz, up = cameraWorldMatrix.element(T.int(1)).xyz, along = now.sub(was).add(vec3(0.0001, 0, 0)), across = normalize(along.cross(cameraPosition.sub(now)));
      const w = select(spark, mix(was, now, P.y.mul(0.5).add(0.5)).add(across.mul(P.x.mul(size))), now.add(right.mul(P.x.mul(size))).add(up.mul(P.y.mul(size)))).add(vec3(0, select(spark, float(0), size.mul(0.35)), 0)), q = clip(w).toVar(), xy = varying(P.xy), info = varying(vec4(c.y, c.z, q.w, t));
      const m = new THREE.NodeMaterial(); m.side = THREE.DoubleSide; m.name = 'puffs'; m.vertexNode = q;
      m.fragmentNode = two(() => {
        const isSpark = info.x.greaterThan(0.5).and(info.x.lessThan(1.5)), th = atan(xy.y, xy.x), edge = float(0.8).add(sin(th.mul(5).add(info.y.mul(40))).mul(0.09)).add(sin(th.mul(3).sub(info.y.mul(70))).mul(0.08)), r = length(xy); Discard(isSpark.not().and(r.greaterThan(edge)));
        const shade = smoothstep(0.02, -0.02, dot(xy, vec2(-0.45, 0.75)).add(0.18).add(sin(xy.x.mul(6)).mul(0.05))), dust = info.x.greaterThan(1.5), white = select(dust, vec3(1, 0.86, 0.66), vec3(1, 0.985, 0.94)), col = mix(white, white.mul(look.tint).mul(1.12), shade), hot = mix(vec3(1, 0.98, 0.8), vec3(1, 0.62, 0.12), info.w);
        return [vec4(select(isSpark, hot, col), 1), vec4(fract(info.y.mul(7.3)), fract(info.y.mul(3.1).add(0.4)), select(isSpark, float(0), float(0.8)), log2(max(info.z, 1)).div(12))];
      });
      stage.add(new THREE.Mesh(g, m), 6);
    }
    { // tyre marks: from, width; to, strength. They borrow the road's identity so no ink line runs round them
      const g = this.skidGeo; this.skids.setUsage(THREE.DynamicDrawUsage); g.setAttribute('sa', new THREE.InterleavedBufferAttribute(this.skids, 4, 0)); g.setAttribute('sb', new THREE.InterleavedBufferAttribute(this.skids, 4, 4)); g.instanceCount = 0;
      const a = attribute('sa', 'vec4'), b = attribute('sb', 'vec4'), d = b.xyz.sub(a.xyz), n = normalize(vec3(d.z, 0, d.x.negate())), w = mix(a.xyz, b.xyz, P.y.mul(0.52).add(0.5)).add(n.mul(P.x.mul(a.w))).add(vec3(0, 0.016, 0)), q = clip(w).toVar(), v = varying(vec4(P.x, dot(w.xz, vec2(1, 1)), q.w, b.w)), sh = varying(look.shadowM.mul(vec4(w, 1)).xyz);
      const m = new THREE.NodeMaterial(); m.side = THREE.DoubleSide; m.name = 'skids'; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; m.vertexNode = q; const lit = stage.sunlight(sh);
      m.fragmentNode = two(() => { const grain = fract(sin(floor(v.y.mul(5)).mul(12.99).add(floor(v.x.mul(4)).mul(78.2))).mul(4375.5)), edge = abs(v.x).add(grain.mul(0.35)); Discard(edge.greaterThan(v.w.mul(0.9).add(0.35))); const t = lit; return [vec4(look.pal.element(T.int(0)).mul(mix(vec3(0.6, 0.55, 0.66), vec3(0.42, 0.38, 0.52), v.w)).mul(mix(look.tint, vec3(1), t)), max(t, 0.5)), vec4(0, 0, 0.71 * 0.48 + 0.52, log2(max(v.z, 1)).div(12))]; });
      stage.add(new THREE.Mesh(g, m), 1);
    }
    { // lettering: drawn once with its own outline, then popped into the world
      const c = document.createElement('canvas'); c.width = 1024; c.height = 1536; const k = c.getContext('2d')!; k.textAlign = 'center'; k.textBaseline = 'middle'; k.lineJoin = 'round';
      WORDS.forEach((w, i) => {
        const cy = i * 256 + 128; k.save(); k.translate(512, cy); k.beginPath(); for (let j = 0; j <= 36; j++) { const a = (j / 36) * Math.PI * 2, o = j % 2 ? 1 : 0.72 + 0.06 * Math.sin(j * 2.7 + i); k.lineTo(Math.cos(a) * 490 * o, Math.sin(a) * 120 * o); } k.closePath(); k.fillStyle = ['#FFC61F', '#F4472F', '#FFC61F', '#63D3CC', '#F4472F', '#FFFDF2'][i]; k.fill(); k.lineWidth = 11; k.strokeStyle = '#2B1B52'; k.stroke();
        k.rotate(-0.04); k.transform(1, 0, -0.16, 1, 0, 0); k.font = "italic 900 142px 'Liberation Sans Narrow', 'Arial Narrow', Impact, sans-serif"; const L = [...w], W = L.map((ch) => k.measureText(ch).width * 1.12), full = W.reduce((a, b) => a + b); let x = -full / 2; k.lineWidth = 26; for (const pass of [0, 1]) { x = -full / 2; L.forEach((ch, j) => { const y = Math.sin(j * 1.9 + i) * 9; if (pass) { k.fillStyle = ['#F4472F', '#FFFDF2', '#FFFDF2', '#FFFDF2', '#FFC61F', '#F4472F'][i]; k.fillText(ch, x + W[j] / 2, y); } else { k.strokeText(ch, x + W[j] / 2, y); k.strokeText(ch, x + W[j] / 2 + 8, y + 9); } x += W[j]; }); } k.restore();
      });
      const map = new THREE.CanvasTexture(c); map.anisotropy = 4;
      for (let i = 0; i < 3; i++) {
        const at = uniform(new THREE.Vector4(0, 0, 0, 0)) as N, which = uniform(0) as N, spin = uniform(0) as N, right = cameraWorldMatrix.element(T.int(0)).xyz, up = cameraWorldMatrix.element(T.int(1)).xyz, c1 = cos(spin), s1 = sin(spin), p = vec2(P.x.mul(1).mul(c1).sub(P.y.mul(0.27).mul(s1)), P.x.mul(s1).add(P.y.mul(0.27).mul(c1))).mul(at.w), q = clip(at.xyz.add(right.mul(p.x)).add(up.mul(p.y)));
        const m = new THREE.NodeMaterial(); m.side = THREE.DoubleSide; m.name = 'words'; m.vertexNode = q; const uv = varying(vec2(P.x.mul(0.5).add(0.5), float(1).sub(which.add(0.5).sub(P.y.mul(0.5)).div(WORDS.length)))); m.fragmentNode = two(() => { const t = texture(map, uv); Discard(t.a.lessThan(0.5)); return [vec4(t.rgb, 1), vec4(0.6, 0.6, 0, 0.2)]; });
        const mesh = new THREE.Mesh(quad(), m); (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 1; mesh.visible = false; stage.add(mesh, 9); this.words.push({ mesh, at: { at, which, spin }, born: -9 });
      }
    }
  }
  private emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, kind: number, t: number) { const o = this.nextPuff * 12, a = this.puffs.array; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = t; a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life; a[o + 8] = size; a[o + 9] = kind; a[o + 10] = this.r(); a[o + 11] = 0; this.nextPuff = (this.nextPuff + 1) % PUFFS; this.puffs.needsUpdate = true; }
  smoke(x: number, y: number, z: number, vx: number, vz: number, amount: number, t: number) { const r = this.r; this.emit(x + (r() - 0.5) * 0.3, y + 0.1, z + (r() - 0.5) * 0.3, vx * 0.22 + (r() - 0.5) * 2.4, 0.4 + r() * 1.0, vz * 0.22 + (r() - 0.5) * 2.4, 0.42 + r() * 0.4 + amount * 0.3, 0.26 + amount * 0.3 + r() * 0.2, 0, t); }
  dust(x: number, y: number, z: number, vx: number, vz: number, t: number) { const r = this.r; this.emit(x, y + 0.05, z, vx * 0.2 + (r() - 0.5) * 2, 0.5 + r(), vz * 0.2 + (r() - 0.5) * 2, 0.5 + r() * 0.3, 0.26 + r() * 0.2, 2, t); }
  sparks(x: number, y: number, z: number, vx: number, vz: number, n: number, t: number) { const r = this.r; for (let i = 0; i < n; i++) this.emit(x + (r() - 0.5) * 0.7, y + 0.05, z + (r() - 0.5) * 0.7, vx * (0.45 + r() * 0.4) + (r() - 0.5) * 7, 1 + r() * 4.5, vz * (0.45 + r() * 0.4) + (r() - 0.5) * 7, 0.3 + r() * 0.5, 0, 1, t); }
  skid(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, width: number, strength: number) { const o = this.nextSkid * 8, a = this.skids.array; a[o] = x0; a[o + 1] = y0; a[o + 2] = z0; a[o + 3] = width; a[o + 4] = x1; a[o + 5] = y1; a[o + 6] = z1; a[o + 7] = clamp(strength); this.nextSkid = (this.nextSkid + 1) % SKIDS; this.skidCount = Math.min(SKIDS, this.skidCount + 1); this.skidGeo.instanceCount = this.skidCount; this.skids.needsUpdate = true; }
  say(word: Word, x: number, y: number, z: number, t: number) { const w = this.words[this.nextWord]; this.nextWord = (this.nextWord + 1) % this.words.length; w.at.which.value = word; w.at.at.value.set(x, y, z, 0.01); w.at.spin.value = (this.r() - 0.5) * 0.3; w.born = t; w.mesh.visible = true; }
  /** Letters jump in, overshoot, hold and snap away. `dx, dz` carries them along with the car. */
  update(t: number, dx: number, dz: number) { for (const w of this.words) { if (!w.mesh.visible) continue; const a = t - w.born; if (a > 0.85 || a < 0) { w.mesh.visible = false; continue; } const s = a < 0.09 ? (a / 0.09) * 1.25 : a < 0.17 ? 1.25 - ((a - 0.09) / 0.08) * 0.25 : a > 0.75 ? 1 - (a - 0.75) / 0.1 : 1, v = w.at.at.value; v.w = Math.max(0.01, s * 0.95); v.x += dx * 0.93; v.z += dz * 0.93; v.y += 0.004; } }
  clear() { this.skidCount = this.nextSkid = 0; this.skidGeo.instanceCount = 0; this.puffs.array.fill(-99); this.puffs.needsUpdate = true; for (const w of this.words) w.mesh.visible = false; }
}
void min; void uniform;
