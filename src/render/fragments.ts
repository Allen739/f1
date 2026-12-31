import * as THREE from 'three/webgpu';
import { rng } from '../core/maths.ts';
import type { Car } from '../physics/car.ts';
import type { Circuit } from '../track/circuit.ts';
import { makeContact, probe } from '../track/surface.ts';
import { enc, farness, film, look, T, two } from './shade.ts';
import { ROLE } from './roles.ts';
import type { Stage } from './stage.ts';

const CAPACITY = 84;
const triangle = [
  [-1, -0.32, 0],
  [0.84, -0.52, 0],
  [0.36, 0.58, 0.18],
];

/** A fixed pool of rotating pieces. Only live shards sample the local road height. */
export class Fragments {
  private readonly parts = Array.from({ length: CAPACITY }, () => ({
    x: 0,
    y: 0,
    h: 0,
    vx: 0,
    vy: 0,
    up: 0,
    spin: 0,
    angle: 0,
    size: 0,
    life: 0,
    role: 0,
    ground: makeContact(),
  }));
  private readonly vertices = new THREE.BufferAttribute(new Float32Array(CAPACITY * 12), 4).setUsage(
    THREE.DynamicDrawUsage,
  );
  private readonly geometry = new THREE.BufferGeometry();
  private readonly random = rng(521);
  private readonly vertex = new THREE.Vector3();
  private readonly rotation = new THREE.Euler();
  private next = 0;
  private live = 0;
  private readonly mesh: THREE.Mesh;
  private readonly material: THREE.NodeMaterial;

  constructor(stage: Stage) {
    const { attribute, vec4, varying, cameraProjectionMatrix, cameraViewMatrix } = T;
    const v = attribute('fragmentPoint', 'vec4');
    const q = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(v.xyz, 1)).toVar();
    const color = varying(look.pal.element(v.w.toInt())),
      distance = varying(q.w);
    const m = new THREE.NodeMaterial();
    m.name = 'carbon fragments';
    m.side = THREE.DoubleSide;
    m.vertexNode = q;
    m.fragmentNode = two(() => [
      vec4(
        enc(film(color.mul(look.sunCol.mul(look.sunOn).mul(0.4).add(look.skyAmb).add(look.lamp)))),
        farness(distance),
      ),
      T.vec4(0),
    ]);
    this.geometry.setAttribute('fragmentPoint', this.vertices);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CAPACITY * 9), 3));
    this.geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geometry, m);
    this.material = m;
    stage.add(this.mesh, 4);
  }
  /** Remove the shard mesh and release its buffers when the venue is rebuilt. */
  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
  /** Shards from a scrape. `big` scatters larger painted panels when a whole part tears off. */
  burst(car: Car, team: number, vx: number, vy: number, severity: number, big = false) {
    const r = this.random,
      hit = car.hit.wall + car.hit.bump > 0 || Math.abs(car.hit.x) + Math.abs(car.hit.y) > 0.001;
    const x = hit ? car.hit.x : car.pose.x,
      y = hit ? car.hit.y : car.pose.y,
      h = car.pose.h + (hit ? 0.34 : 0.46);
    for (let i = 0; i < (big ? 12 : Math.min(16, Math.floor(severity * 0.65))); i++) {
      const p = this.parts[this.next];
      this.next = (this.next + 1) % CAPACITY;
      if (p.life <= 0) this.live++;
      p.x = x;
      p.y = y;
      p.h = h;
      p.ground.index = car.centre.index;
      const carry = 0.24 + r() * 0.48;
      p.vx = carry * vx + (r() - 0.5) * (big ? 9 : 12);
      p.vy = carry * vy + (r() - 0.5) * (big ? 9 : 12);
      p.up = 1 + r() * 5;
      p.angle = r() * 6.28;
      p.spin = (r() - 0.5) * 44;
      p.size = big ? 0.085 + r() * 0.2 : 0.045 + r() * 0.14;
      p.life = big ? 1.9 + r() * 2.1 : 1.35 + r() * 1.6;
      p.role = (big ? i % 2 === 0 : i % 3 === 0) ? ROLE.CAR0 + team * 3 : ROLE.CARBON;
    }
  }
  step(circuit: Circuit, dt: number) {
    if (!this.live) return;
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.live--;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.up -= 9.81 * dt;
      p.h += p.up * dt;
      const ground = probe(circuit, p.x, p.y, p.ground);
      if (Math.abs(ground.lat) > circuit.wall) {
        p.life = 0;
        this.live--;
        continue;
      }
      if (p.h < ground.h + 0.035) {
        p.h = ground.h + 0.035;
        p.up = Math.abs(p.up) * 0.36;
        p.vx *= 0.73;
        p.vy *= 0.73;
        p.spin *= 0.68;
      }
      p.angle += p.spin * dt;
    }
  }
  draw() {
    let i = 0;
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      this.rotation.set(Math.abs(p.spin) < 1 ? Math.PI / 2 : p.angle, p.angle * 0.47, p.angle * 0.73);
      for (const [x, y, z] of triangle) {
        const v = this.vertex
          .set(x, y, z)
          .multiplyScalar(p.size * Math.min(1, p.life * 4))
          .applyEuler(this.rotation);
        this.vertices.setXYZW(i++, p.x + v.x, p.h + v.y, -p.y + v.z, p.role);
      }
    }
    this.geometry.setDrawRange(0, i);
    if (i) this.vertices.needsUpdate = true;
  }
  clear() {
    for (const p of this.parts) p.life = 0;
    this.live = 0;
    this.geometry.setDrawRange(0, 0);
  }
}
