import { clamp, ease, smooth, wrapAngle } from '../core/maths.ts';
import type { Circuit } from '../track/circuit.ts';
import { Ground, makeContact, probe, type Contact } from '../track/surface.ts';
import { CAR, type CarSpec } from './params.ts';
import { gripCurve, muAt } from './tyre.ts';

export type Controls = { steer: number; throttle: number; brake: number; gearUp?: boolean; gearDown?: boolean };
export type Aids = { steering: boolean; traction: boolean; abs: boolean; autoGears: boolean };
export const AIDS_ON: Aids = { steering: true, traction: true, abs: true, autoGears: true };
export const AIDS_OFF: Aids = { steering: false, traction: false, abs: false, autoGears: false };

const G = 9.81, SUB = 2;
/** Fixed physics step. The game never passes anything else. */
export const STEP = 1 / 120;

/** Everything that has to be blended between two physics steps to draw a smooth frame. */
export type Pose = { x: number; y: number; h: number; heading: number; pitch: number; roll: number; steer: number; wheelH: Float64Array; spin: Float64Array };
const makePose = (): Pose => ({ x: 0, y: 0, h: 0, heading: 0, pitch: 0, roll: 0, steer: 0, wheelH: new Float64Array(4), spin: new Float64Array(4) });
const copyPose = (a: Pose, b: Pose) => { b.x = a.x; b.y = a.y; b.h = a.h; b.heading = a.heading; b.pitch = a.pitch; b.roll = a.roll; b.steer = a.steer; b.wheelH.set(a.wheelH); b.spin.set(a.spin); };

/**
 * Four-wheel car on the circuit surface. Axes: x forward, y left, heading anticlockwise from east.
 * Wheels are front-left, front-right, rear-left, rear-right.
 */
export class Car {
  readonly pose = makePose(); readonly last = makePose();
  vx = 0; vy = 0; yawRate = 0; private vh = 0; private vPitch = 0; private vRoll = 0;
  gear = 1; rpm = 4000; private shift = 0; private shiftHold = 0; private reverseHold = 0; private brakeWas = false;
  readonly omega = new Float64Array(4); readonly load = new Float64Array(4); readonly temp = new Float64Array(4).fill(0.55);
  /** Combined slip per wheel (1 = peak grip) and how fast the rubber is sliding, for sound, smoke and marks. */
  readonly rho = new Float64Array(4); readonly slide = new Float64Array(4); readonly ratio = new Float64Array(4);
  readonly contact: Contact[] = [makeContact(), makeContact(), makeContact(), makeContact()];
  readonly centre = makeContact(); private readonly groundF = new Float64Array(4);
  /** Set by the race each step: 0 to 1, how deep in another car's wake this one is. */
  wake = 0;
  /** Damage at the left/right ends of each aerofoil, also consumed by the vertex shader. */
  readonly wings = new Float32Array(4);
  get frontDamage() { return Math.max(this.wings[0], this.wings[1]); }
  get rearDamage() { return Math.max(this.wings[2], this.wings[3]); }
  get damage() { return Math.max(this.frontDamage, this.rearDamage); }
  impact(deltaV: number, forward = this.spec.nose, left = 0) {
    const load = (Math.max(0, deltaV - 3) / 12) ** 2;
    if (!load) return;
    const axle = forward >= 0 ? 0 : 2;
    const fraction = clamp(Math.abs(forward) / (axle ? this.spec.tail : this.spec.nose));
    const energy = load * (0.25 + 0.75 * fraction);
    const bias = clamp(left / 0.88, -1, 1);
    this.wings[axle] = clamp(this.wings[axle] + energy * (1 + Math.min(bias, 0) * 0.94));
    this.wings[axle+1] = clamp(this.wings[axle+1] + energy * (1 - Math.max(bias, 0) * 0.94));
  }
  readonly hit = { x: 0, y: 0, wall: 0, wallSide: 0, floor: 0, kerb: 0, bump: 0 };
  accel = { x: 0, y: 0 };
  private wheelX: number[]; private wheelY: number[];
  readonly circuit: Circuit; readonly spec: CarSpec;

  constructor(circuit: Circuit, spec: CarSpec = CAR) {
    this.circuit = circuit; this.spec = spec;
    this.wheelX = [spec.a, spec.a, -spec.b, -spec.b]; this.wheelY = [spec.trackF / 2, -spec.trackF / 2, spec.trackR / 2, -spec.trackR / 2];
    this.place(0, 0);
  }

  get speed() { return Math.hypot(this.vx, this.vy); }
  get kmh() { return this.speed * 3.6; }

  /** Put the car on the track at distance s, offset off, optionally already rolling. */
  place(s: number, off: number, speed = 0) {
    const p = this.circuit.point(s, off), P = this.pose;
    P.x = p.x; P.y = p.y; P.heading = p.heading; P.h = p.h; P.roll = 0; P.steer = 0; P.pitch = this.circuit.at(this.circuit.slope, s);
    this.wings.fill(0); this.vx = speed; this.vy = this.yawRate = this.vh = this.vPitch = this.vRoll = 0; this.gear = 1; this.shift = this.shiftHold = 0; this.reverseHold = -1; this.brakeWas = true; this.temp.fill(0.55); this.wake = 0;
    this.omega.fill(speed / this.spec.wheelRadius); while (this.gear < 8 && this.engineSpeed() > 10500) this.gear++;
    this.centre.index = -1; probe(this.circuit, P.x, P.y, this.centre);
    for (let i = 0; i < 4; i++) { const c = this.contact[i]; c.index = this.centre.index; this.probeWheel(i); this.groundF[i] = c.h; P.wheelH[i] = c.h; P.spin[i] = 0; this.load[i] = this.staticLoad(i); this.rho[i] = this.slide[i] = 0; }
    this.rpm = Math.max(this.spec.idle, this.engineSpeed()); copyPose(P, this.last);
  }
  staticLoad(i: number) { const c = this.spec; return (c.mass * G * (i < 2 ? c.b : c.a)) / (c.a + c.b) / 2; }
  /** Forward gears 1-8 and reverse (-1, labelled R) all turn the engine the same way. */
  private engineSpeed() { const c = this.spec, avg = (this.omega[2] + this.omega[3]) / 2; return this.gear < 0 ? -avg * c.reverse * c.driveline * 9.5493 : avg * c.gears[Math.max(1, this.gear)] * c.driveline * 9.5493; }
  private probeWheel(i: number) { const P = this.pose, c = Math.cos(P.heading), s = Math.sin(P.heading), X = this.wheelX[i], Y = this.wheelY[i]; return probe(this.circuit, P.x + c * X - s * Y, P.y + s * X + c * Y, this.contact[i]); }

  /** Most sideways acceleration the car could hold at this speed; used by the steering help and the drivers. */
  lateralLimit(v = this.vx) { const c = this.spec; return (c.tyreF.mu * 0.97 * (c.mass * G + c.downforce * v * v)) / c.mass; }

  step(input: Controls, aids: Aids) {
    copyPose(this.pose, this.last); this.hit.wall = this.hit.floor = this.hit.kerb = this.hit.bump = 0;
    const dt = STEP / SUB; for (let i = 0; i < SUB; i++) this.sub(input, aids, dt);
    this.walls(); probe(this.circuit, this.pose.x, this.pose.y, this.centre); this.gearbox(input, aids);
  }

  /** Slip at the rear axle, each tyre counted by the load it carries: a light inside wheel should not cry wolf. */
  private rearSlip() { const a = this.load[2], b = this.load[3]; return (this.rho[2] * a + this.rho[3] * b) / (a + b + 1); }

  private steerAngle(input_: Controls, aids: Aids) {
    const input = clamp(input_.steer, -1, 1);
    const c = this.spec, v = Math.max(this.vx, 0), flow = Math.atan2(this.vy + c.a * this.yawRate, Math.max(v, 1.5)), live = smooth(2, 9, v);
    if (aids.steering) { // the stick asks for front tyre slip; the wheels follow the direction of travel by themselves
      // and the request fades as the rear tyres pass their own limit, which is what a calm driver does
      const rear = this.rearSlip(), calm = clamp(1 - 1.5 * Math.max(0, rear - 1.12), -0.35, 1), share = Math.sqrt(1 - (0.72 * clamp(input_.brake)) ** 2);
      const slip = share * input * c.tyreF.peakAngle * (1.04 + 0.10 * (1 - smooth(20, 60, v))) * (Math.sign(input) === Math.sign(this.yawRate) ? calm : 1);
      return clamp(slip * live + flow * live + input * 0.34 * (1 - live), -c.steerMax, c.steerMax);
    }
    const turn = Math.atan((c.a + c.b) * Math.min(1 / 8.5, this.lateralLimit(v) / Math.max(v * v, 1)));
    // a good share of the self-steer a real rack gives back in a slide
    const caught = flow * live * (Math.sign(flow) === Math.sign(this.yawRate) ? 0.3 * (1 - Math.abs(input)) : 0.85);
    return clamp(input * (turn + c.tyreF.peakAngle * 1.05) + caught, -c.steerMax, c.steerMax);
  }

  private sub(input: Controls, aids: Aids, dt: number) {
    const c = this.spec, P = this.pose, v2 = this.vx * this.vx;
    P.steer = this.steerAngle(input, aids);
    // wake: less air means less drag on the straight and less grip in the corner, mostly at the front
    const wake = clamp(this.wake), balance = c.aeroFront - 0.05 * wake;
    const front = balance * (1 - 0.34 * this.frontDamage);
    const rear = (1 - balance) * (1 - 0.36 * this.rearDamage);
    const down = c.downforce * v2 * (1 - 0.2 * wake) * (front + rear);
    const aeroF = front / (front + rear);
    const drag = c.drag * (1 - 0.36 * wake + 0.11 * this.frontDamage + 0.15 * this.rearDamage) * v2 + c.rolling;

    // ---- suspension
    const comp = [0, 0, 0, 0], rate = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const k = this.probeWheel(i), before = this.groundF[i]; this.groundF[i] = ease(before, k.h, 75, dt);
      comp[i] = this.groundF[i] - (P.h + P.pitch * this.wheelX[i] + P.roll * this.wheelY[i]);
      rate[i] = (this.groundF[i] - before) / dt - (this.vh + this.vPitch * this.wheelX[i] + this.vRoll * this.wheelY[i]);
      if (k.kind === Ground.Kerb) this.hit.kerb = Math.max(this.hit.kerb, k.rough);
    }
    let fz = 0, mPitch = 0, mRoll = 0;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, spring = front ? c.springF : c.springR, damp = front ? c.dampF : c.dampR, bar = front ? c.barF : c.barR, other = i ^ 1;
      const f = this.staticLoad(i) + spring * comp[i] + clamp(damp * rate[i], -5200, 7000) + bar * (comp[i] - comp[other]);
      this.load[i] = clamp(f, 0, 16000); fz += this.load[i]; mPitch += this.load[i] * this.wheelX[i]; mRoll += this.load[i] * this.wheelY[i]; P.wheelH[i] = this.groundF[i];
    }

    // ---- engine (in reverse with automatic gears the brake pedal becomes the reverse throttle)
    const autoRev = aids.autoGears && this.gear < 0, throttleIn = clamp(autoRev ? input.brake : input.throttle), brakeIn = autoRev ? 0 : clamp(input.brake);
    const ratio = (this.gear < 0 ? -c.reverse : c.gears[this.gear]) * c.driveline, direct = this.engineSpeed(), rev = this.gear < 0, slipping = this.gear === 1 || rev ? Math.max(direct, c.idle + (9000 - c.idle) * throttleIn * (1 - smooth(8, 20, Math.abs(this.vx)))) : direct;
    this.rpm = ease(this.rpm, clamp(slipping, c.idle, c.redline + 200), 45, dt);
    const x = Math.max(slipping, c.idle) / 11500; let torque = 0;
    if (this.shift > 0) this.shift -= dt;
    else {
      const full = Math.min((c.power / 1204) * (1 + 0.35 * (1 - x) - 0.55 * (1 - x) ** 2), (c.power * 9.5493) / Math.max(slipping, 3000));
      torque = direct > c.redline ? 0 : full * throttleIn;
      torque -= (1 - throttleIn) * c.engineBrake * 0.34 * smooth(3500, 11000, direct);
    }
    const drive = torque * ratio;

    // ---- tyres
    let fx = 0, fy = 0, mz = 0; const cs = Math.cos(P.steer), sn = Math.sin(P.steer), lock = clamp((this.omega[2] - this.omega[3]) * c.diffLock, -1500, 1500);
    for (let i = 0; i < 4; i++) {
      const front = i < 2, t = front ? c.tyreF : c.tyreR, X = this.wheelX[i], Y = this.wheelY[i], k = this.contact[i], R = c.wheelRadius;
      const bx = this.vx - this.yawRate * Y, by = this.vy + this.yawRate * X, lx = front ? bx * cs + by * sn : bx, ly = front ? -bx * sn + by * cs : by;
      const den = Math.max(Math.abs(lx), 3.2), w = this.omega[i];
      const sx = (w * R - lx) / den / t.peakRatio, sy = Math.atan2(ly, den) / t.peakAngle, rho = Math.hypot(sx, sy) + 1e-6;
      const heat = 1 - 0.075 * smooth(0.72, 1.15, this.temp[i]) - 0.03 * smooth(0.35, 0.1, this.temp[i]);
      const max = muAt(t, this.load[i]) * this.load[i] * k.grip * heat, F = max * gripCurve(rho, t.slide), Fx = (F * sx) / rho, Fy = (-F * sy) / rho;
      // wheel spin, solved implicitly so it stays stable at any speed
      const slope = (max * 1.5 * R) / (den * t.peakRatio) * (rho < 1 ? 1 : 0.35), I = c.wheelInertia + (front ? 0 : 0.9) + dt * R * slope;
      let push = front ? 0 : drive / 2 + (i === 2 ? -lock : lock), brake = (brakeIn * c.brakeTorque * (front ? c.brakeBias : 1 - c.brakeBias)) / 2;
      if ((aids.traction && push > 0) || (aids.abs && (brake > 0 || push < 0))) {
        // the help leaves each tyre only the grip that cornering is not already using, and meters the torque to stay there
        const spare = Math.sqrt(Math.max(0.06, 0.9 - sy * sy)), r = Math.hypot(spare, sy), hold = (max * gripCurve(r, t.slide) * spare * R) / r, per = I / 0.016, edge = spare * den * t.peakRatio;
        if (push > 0) { if (aids.traction) push = Math.min(push, Math.max(0, hold + per * ((lx + edge) / R - w))); } else if (aids.abs) push = Math.max(push, -Math.max(0, hold + per * (w - (lx - edge) / R)));
        if (aids.abs) brake = Math.min(brake, Math.max(0, hold + per * (w - (lx - edge) / R) + Math.min(0, push)));
      }
      // without the help the engine can still spin the tyres, but only a little faster than they can bite: time to catch it
      if (!aids.traction && push > 0) push = Math.min(push, max * R * 1.1 + 160);
      let next = w + (dt * (push - Fx * R)) / I; const bite = (dt * brake) / I; next = Math.abs(next) <= bite ? 0 : next - Math.sign(next) * bite;
      this.omega[i] = next; P.spin[i] += next * dt; this.rho[i] = rho; this.ratio[i] = sx;
      const skid = Math.hypot(w * R - lx, ly) * smooth(0.95, 1.7, rho); this.slide[i] = skid;
      this.temp[i] = clamp(this.temp[i] + dt * ((F * Math.hypot(w * R - lx, ly)) / 210000 - (this.temp[i] - 0.38) * (0.045 + 0.0022 * Math.abs(this.vx))), 0, 1.4);
      const wx = front ? Fx * cs - Fy * sn : Fx, wy = front ? Fx * sn + Fy * cs : Fy; fx += wx; fy += wy; mz += X * wy - Y * wx;
    }

    // ---- body
    const k = this.centre, rel = Math.atan2(k.ty, k.tx) - P.heading, dir = Math.sign(this.vx) || 1;
    const ax = (fx - drag * dir * (Math.abs(this.vx) < 0.4 ? Math.abs(this.vx) / 0.4 : 1)) / c.mass - G * k.slope * Math.cos(rel), ay = (fy - 0.5 * this.vy * Math.abs(this.vx)) / c.mass - G * k.slope * Math.sin(rel);
    this.accel.x = ease(this.accel.x, ax, 14, dt); this.accel.y = ease(this.accel.y, ay, 14, dt);
    this.vx += (ax + this.yawRate * this.vy) * dt; this.vy += (ay - this.yawRate * this.vx) * dt;
    this.yawRate += ((mz - this.yawRate * (420 + 5200 * smooth(0.09, 0.3, Math.abs(Math.atan2(this.vy, Math.max(4, Math.abs(this.vx))))))) / c.yawInertia) * dt;
    if (input.throttle < 0.02 && this.speed < 0.25) { this.vx *= 0.9; this.vy *= 0.9; this.yawRate *= 0.9; }
    P.heading = wrapAngle(P.heading + this.yawRate * dt);
    const ch = Math.cos(P.heading), sh = Math.sin(P.heading); P.x += (ch * this.vx - sh * this.vy) * dt; P.y += (sh * this.vx + ch * this.vy) * dt;
    this.vh += ((fz - down) / c.mass - G) * dt; P.h += this.vh * dt;
    this.vPitch += ((mPitch + fx * c.cgHeight - down * (aeroF * c.a - (1 - aeroF) * c.b) - (this.vPitch - k.slope * 0) * 900) / c.pitchInertia) * dt; P.pitch += this.vPitch * dt;
    this.vRoll += ((mRoll + fy * c.cgHeight - this.vRoll * 300) / c.rollInertia) * dt; P.roll += this.vRoll * dt;
    // floor touching the road: sparks, and a hard stop for the springs
    const low = Math.max(comp[0], comp[1], comp[2], comp[3]); if (low > 0.031 && this.vx > 35) this.hit.floor = Math.max(this.hit.floor, clamp((low - 0.031) / 0.02));
  }

  private gearbox(input: Controls, aids: Aids) {
    const c = this.spec, rpm = this.engineSpeed(); this.shiftHold = Math.max(0, this.shiftHold - STEP); if (this.shift > 0) return;
    const change = (d: number) => { this.gear += d; this.shift = d > 0 ? c.shiftTime : c.shiftTime * 0.6; this.shiftHold = d > 0 ? 0.22 : 0.09; };
    if (aids.autoGears) {
      if (this.gear < 0) { // throttle (or the brake pedal, which was reverse throttle a moment ago) selects forward again
        if (input.throttle > 0.15) { this.gear = 1; this.shift = c.shiftTime; this.shiftHold = 0.15; } return;
      }
      if (this.shiftHold > 0) return; // judged by road speed too, so locked wheels do not send it down to first
      // a fresh press of the brake pedal at a standstill selects reverse; holding the brake that just stopped the car does not
      const braking = input.brake > 0.5 && input.throttle < 0.1;
      if (!braking) { this.reverseHold = 0; this.brakeWas = false; }
      else {
        if (!this.brakeWas) this.reverseHold = this.speed < 0.35 ? 0 : -1;
        this.brakeWas = true;
        if (this.reverseHold >= 0 && this.speed < 0.35) {
          this.reverseHold += STEP; if (this.reverseHold > 0.25) { this.gear = -1; this.shift = c.shiftTime; this.shiftHold = 0.15; this.reverseHold = 0; this.brakeWas = false; } return;
        }
        if (this.reverseHold >= 0) this.reverseHold = -1;
      }
      const road = Math.max(rpm, (this.vx / c.wheelRadius) * c.gears[Math.max(1, this.gear)] * c.driveline * 9.5493 * 0.98); const wheelspin = Math.max(this.ratio[2], this.ratio[3]) > 1.6;
      if (rpm > c.shiftUp && this.gear < 8 && !wheelspin) change(1);
      else if (this.gear > 1) { const lower = (road * c.gears[this.gear - 1]) / c.gears[this.gear]; if (lower < (input.brake > 0.1 ? 11200 : 9800)) change(-1); }
    } else {
      if (input.gearUp) { if (this.gear < 0) { this.gear = 1; this.shift = c.shiftTime; this.shiftHold = 0.15; } else if (this.gear < 8) change(1); }
      else if (input.gearDown) {
        if (this.gear > 1 && (rpm * c.gears[this.gear - 1]) / c.gears[this.gear] < c.redline + 300) change(-1);
        else if (this.gear === 1 && Math.abs(this.vx) < 2.5) { this.gear = -1; this.shift = c.shiftTime * 0.6; this.shiftHold = 0.12; }
      }
    }
  }

  /** Walls stand a fixed distance from the centre line. Each body corner is pushed back and scrubs speed. */
  private walls() {
    const c = this.spec, P = this.pose, ch = Math.cos(P.heading), sh = Math.sin(P.heading), t = this.centre; if (Math.abs(t.lat) < this.circuit.wall - 3.4) return;
    for (const [X, Y] of [[c.nose, 0.9], [c.nose, -0.9], [-c.tail, 0.8], [-c.tail, -0.8]]) {
      const px = P.x + ch * X - sh * Y, py = P.y + sh * X + ch * Y; tmp.index = t.index; probe(this.circuit, px, py, tmp);
      const over = Math.abs(tmp.lat) - this.circuit.wall; if (over <= 0) continue; const side = Math.sign(tmp.lat);
      const nx = tmp.ty * side, ny = -tmp.tx * side; // wall normal, pointing back to the track
      P.x += nx * over; P.y += ny * over;
      const wx = ch * this.vx - sh * this.vy - this.yawRate * (py - P.y), wy = sh * this.vx + ch * this.vy + this.yawRate * (px - P.x), into = wx * nx + wy * ny; if (into >= 0) continue;
      const rx = px - P.x, ry = py - P.y, rn = rx * ny - ry * nx, inv = 1 / c.mass + (rn * rn) / c.yawInertia, j = (-(1 + 0.12) * into) / inv;
      const tx = -ny, ty = nx, along = wx * tx + wy * ty, rt = rx * ty - ry * tx, jt = -Math.sign(along) * Math.min(0.22 * j, Math.abs(along) / (1 / c.mass + (rt * rt) / c.yawInertia));
      const ix = nx * j + tx * jt, iy = ny * j + ty * jt; let gx = ch * this.vx - sh * this.vy + ix / c.mass, gy = sh * this.vx + ch * this.vy + iy / c.mass;
      this.yawRate += ((rx * iy - ry * ix) / c.yawInertia) * 0.7; this.vx = ch * gx + sh * gy; this.vy = -sh * gx + ch * gy;
      this.impact(j / c.mass, X, Y);
      if (-into > this.hit.wall) {
        this.hit.wall = -into; this.hit.wallSide = side; this.hit.x = px; this.hit.y = py;
      }
    }
  }
}
const tmp = makeContact();
