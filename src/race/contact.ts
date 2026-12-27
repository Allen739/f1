import type { Car } from '../physics/car.ts';

/** Two body circles per car: front and rear, radius covers the 1.96 m body width. */
const R = 1.04, FRONT = 1.28, REAR = -1.28;
type Shape = { x: number; y: number; r: number };
const shape = (c: Car, k: number, out: Shape) => {
  const P = c.pose, ch = Math.cos(P.heading), sh = Math.sin(P.heading), o = k === 0 ? FRONT : REAR;
  out.x = P.x + ch * o; out.y = P.y + sh * o; out.r = R;
};
const sa: Shape = { x: 0, y: 0, r: R }, sb: Shape = { x: 0, y: 0, r: R };

/**
 * Resolve one pair of cars as two rigid bodies touching at their body circles.
 * Mutates both cars in place: separates overlap, applies a restitution impulse and a little spin.
 * Returns the closing speed (m/s) if they touched, otherwise 0, for sound and sparks.
 */
export function collide(a: Car, b: Car): number {
  let hit = 0;
  for (let ia = 0; ia < 2; ia++) for (let ib = 0; ib < 2; ib++) {
    shape(a, ia, sa); shape(b, ib, sb);
    let nx = sb.x - sa.x, ny = sb.y - sa.y; const d = Math.hypot(nx, ny), touch = sa.r + sb.r;
    if (d >= touch || d < 1e-6) continue;
    nx /= d; ny /= d; const pen = touch - d;
    // Separate in proportion to how free each car is to move (both the same here, kept general).
    const am = 1 / a.spec.mass, bm = 1 / b.spec.mass;
    a.pose.x -= nx * pen * (am / (am + bm)); a.pose.y -= ny * pen * (am / (am + bm));
    b.pose.x += nx * pen * (bm / (am + bm)); b.pose.y += ny * pen * (bm / (am + bm));
    const ac = Math.cos(a.pose.heading), as = Math.sin(a.pose.heading), bc = Math.cos(b.pose.heading), bs = Math.sin(b.pose.heading);
    // Contact points relative to each centre of mass.
    const rax = ac * (ia === 0 ? FRONT : REAR), ray = as * (ia === 0 ? FRONT : REAR), rbx = bc * (ib === 0 ? FRONT : REAR), rby = bs * (ib === 0 ? FRONT : REAR);
    // World velocities at those points: V = (ch*vx - sh*vy, sh*vx + ch*vy), plus yaw.
    const avx = ac * a.vx - as * a.vy - a.yawRate * ray, avy = as * a.vx + ac * a.vy + a.yawRate * rax;
    const bvx = bc * b.vx - bs * b.vy - b.yawRate * rby, bvy = bs * b.vx + bc * b.vy + b.yawRate * rbx;
    const rvx = bvx - avx, rvy = bvy - avy, closing = -(rvx * nx + rvy * ny);
    if (closing <= 0) { hit = Math.max(hit, 0.2); continue; }
    hit = Math.max(hit, closing);
    const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx;
    const inv = am + bm + (ran * ran) / a.spec.yawInertia + (rbn * rbn) / b.spec.yawInertia;
    const j = ((1 + 0.18) * closing) / inv;
    // Push a backwards along -n, b forwards along +n; yaw responds to the lever arm.
    const aVX = ac * (-nx * j * am) + as * (-ny * j * am), aVY = -as * (-nx * j * am) + ac * (-ny * j * am);
    const bVX = bc * (nx * j * bm) + bs * (ny * j * bm), bVY = -bs * (nx * j * bm) + bc * (ny * j * bm);
    a.vx += aVX; a.vy += aVY; b.vx += bVX; b.vy += bVY;
    a.yawRate -= (j * ran) / a.spec.yawInertia; b.yawRate += (j * rbn) / b.spec.yawInertia;
    a.hit.bump = Math.max(a.hit.bump, closing); b.hit.bump = Math.max(b.hit.bump, closing);
  }
  return hit;
}

/** Resolve contact for every pair in a field. Returns the strongest impact this step. */
export function collideField(cars: Car[]): number {
  let hit = 0;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) hit = Math.max(hit, collide(cars[i], cars[j]));
  return hit;
}
