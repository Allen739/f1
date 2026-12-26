import * as THREE from 'three/webgpu';
import { clamp, ease, lerp, lerpAngle, smooth, wrapAngle } from '../core/maths.ts';
import type { Car, Pose } from '../physics/car.ts';
import type { Circuit } from '../track/circuit.ts';
import { makeContact, probe } from '../track/surface.ts';

export type View = 'chase' | 'cockpit' | 'tv'; export const VIEWS: View[] = ['chase', 'cockpit', 'tv'];
const noise = (t: number, k: number) => Math.sin(t * 31.7 + k * 7.1) * 0.5 + Math.sin(t * 53.3 + k * 3.7) * 0.3 + Math.sin(t * 17.9 + k * 11.3) * 0.2;

/** Where the camera stands and what it does with speed. World axes: x east, y up, z south. */
export class CameraRig {
  view: View = 'chase'; private yaw = 0; private back = 6; private side = 0; private tilt = 0; private bump = 0; private ready = false; private post = -1; private zoom = 40; private c = makeContact(); private look = new THREE.Vector3(); private g = { x: 0, y: 0 };
  readonly posts: { s: number; pos: THREE.Vector3 }[] = []; private readonly circuit: Circuit;
  constructor(circuit: Circuit) {
    this.circuit = circuit;
    for (let s = 60; s < circuit.length - 40; s += 135) { const i = Math.round(s / circuit.step) % circuit.n; let turn = 0; for (let j = -20; j < 20; j++) turn += circuit.k[(i + j + circuit.n) % circuit.n]; const side = turn > 0.01 ? -1 : turn < -0.01 ? 1 : this.posts.length % 2 ? 1 : -1, low = !!circuit.tunnel[i], p = circuit.point(s, side * (low ? 8.3 : 8.6)); this.posts.push({ s, pos: new THREE.Vector3(p.x, p.h + (low ? 3.2 : [2.1, 5.2, 1.3][this.posts.length % 3]), -p.y) }); }
  }
  cut() { this.ready = false; this.post = -1; }
  kick(amount: number) { this.bump = Math.min(1.4, this.bump + amount); }

  update(cam: THREE.PerspectiveCamera, car: Car, P: Pose, t: number, dt: number, lookBack: boolean) {
    const v = car.speed, fast = clamp(v / 86), slipAngle = v > 6 ? Math.atan2(car.vy, Math.abs(car.vx)) : 0; this.bump = ease(this.bump, 0, 6.5, dt);
    this.g.x = ease(this.g.x, car.accel.x / 9.81, 5, dt); this.g.y = ease(this.g.y, car.accel.y / 9.81, 5, dt); const buzz = fast ** 3 * 0.35 + car.hit.kerb * smooth(4, 25, v) * 0.55 + this.bump, sx = noise(t, 1) * buzz, sy = noise(t, 2) * buzz;
    let fov = 60;
    if (this.view === 'chase') {
      const aim = P.heading + slipAngle * 0.55 + (lookBack ? Math.PI : 0); if (!this.ready) { this.yaw = aim; this.back = 5.7; this.side = 0; } else if (lookBack !== Math.abs(wrapAngle(this.yaw - P.heading)) > 1.6) this.yaw = aim;
      this.yaw = lerpAngle(this.yaw, aim, 1 - Math.exp(-dt * lerp(5, 9.5, fast))); this.back = ease(this.back, 5.55 + clamp(this.g.x, -4, 2) * 0.16 + fast * 0.25, 6, dt); this.side = ease(this.side, clamp(this.g.y, -4, 4) * 0.07, 4, dt);
      const ch = Math.cos(this.yaw), sh = Math.sin(this.yaw); let x = P.x - ch * this.back - sh * this.side, y = P.y - sh * this.back + ch * this.side; this.c.index = car.centre.index; probe(this.circuit, x, y, this.c);
      const over = Math.abs(this.c.lat) - 8.75; if (over > 0) { const q = Math.sign(this.c.lat) * over; x += this.c.ty * q; y -= this.c.tx * q; } // never through a wall
      const h = Math.max(this.c.h + 1.35, P.h - Math.sin(P.pitch) * this.back * 0.75 + 1.82); cam.position.set(x + sx * 0.025, h + sy * 0.03, -y);
      const a = 7.5; this.look.set(P.x + ch * a, P.h + Math.sin(P.pitch) * a * 0.9 + 0.72, -(P.y + sh * a)); cam.up.set(0, 1, 0); cam.lookAt(this.look); this.tilt = ease(this.tilt, clamp(this.g.y, -4, 4) * -0.0075, 5, dt); cam.rotateZ(this.tilt + sx * 0.004); cam.rotateX(sy * 0.003); fov = lerp(58, 77, smooth(0.15, 1, fast)) + clamp(car.wake) * 2;
    } else if (this.view === 'cockpit') {
      const ch = Math.cos(P.heading), sh = Math.sin(P.heading), f = 0.06 + this.g.x * -0.006, u = 0.8 + sy * 0.006, l = this.g.y * -0.008; const x = P.x + ch * f - sh * l, y = P.y + sh * f + ch * l; cam.position.set(x, P.h + u, -y);
      const turn = P.heading + (lookBack ? Math.PI : clamp(P.steer * 0.55 + slipAngle * 0.4, -0.35, 0.35)); this.yaw = this.ready ? lerpAngle(this.yaw, turn, 1 - Math.exp(-dt * 14)) : turn; const pitch = P.pitch * 0.85 - 0.03 + clamp(this.g.x, -5, 3) * 0.006; this.look.set(x + Math.cos(this.yaw), P.h + u + Math.sin(pitch), -(y + Math.sin(this.yaw)));
      cam.up.set(0, 1, 0); cam.lookAt(this.look); cam.rotateZ(P.roll * 0.7 - this.g.y * 0.005 + sx * 0.004); fov = lerp(66, 78, fast);
    } else {
      const L = this.circuit.length, s = car.centre.s, near = (q: number) => { let d = this.posts[q].s - s; d -= Math.round(d / L) * L; return d; };
      if (this.post < 0 || near(this.post) < -48 || near(this.post) > 190) { let best = 1e9; this.posts.forEach((_, i) => { const d = near(i); if (d > 25 && d < best) { best = d; this.post = i; } }); this.ready = false; }
      const p = this.posts[this.post].pos; cam.position.copy(p); const to = new THREE.Vector3(P.x, P.h + 0.55, -P.y); if (!this.ready) this.look.copy(to); this.look.lerp(to, 1 - Math.exp(-dt * 16)); cam.up.set(0, 1, 0); cam.lookAt(this.look); const want = clamp((2 * Math.atan(5.2 / Math.max(8, p.distanceTo(to))) * 180) / Math.PI, 9, 52); this.zoom = this.ready ? ease(this.zoom, want, 5, dt) : want; fov = this.zoom;
    }
    this.ready = true; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
