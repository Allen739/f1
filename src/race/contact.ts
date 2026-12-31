import type { Car } from '../physics/car.ts';

/** Separating-axis test on the full chassis, including the longer nose.
 * Use the overlap of the contacting faces to locate the impulse along the tangent. */
export function collide(a: Car, b: Car): number {
  const dx = b.pose.x - a.pose.x,
    dy = b.pose.y - a.pose.y;
  if (dx * dx + dy * dy > 49 || Math.abs(a.pose.h - b.pose.h) > 1.3) return 0;
  const ax = Math.cos(a.pose.heading),
    ay = Math.sin(a.pose.heading);
  const bx = Math.cos(b.pose.heading),
    by = Math.sin(b.pose.heading);
  const al = (a.spec.nose + a.spec.tail) / 2,
    bl = (b.spec.nose + b.spec.tail) / 2;
  const ao = a.spec.nose - al,
    bo = b.spec.nose - bl;
  const x = dx + bx * bo - ax * ao,
    y = dy + by * bo - ay * ao;
  const aw = a.spec.halfWidth,
    bw = b.spec.halfWidth;
  let pen = Infinity,
    nx = 0,
    ny = 0;
  function axis(u: number, v: number) {
    const d = x * u + y * v;
    const overlap =
      al * Math.abs(ax * u + ay * v) +
      aw * Math.abs(ax * v - ay * u) +
      bl * Math.abs(bx * u + by * v) +
      bw * Math.abs(bx * v - by * u) -
      Math.abs(d);
    if (overlap < pen) {
      pen = overlap;
      nx = d < 0 ? -u : u;
      ny = d < 0 ? -v : v;
    }
    return overlap > 1e-8;
  }
  if (!axis(ax, ay) || !axis(-ay, ax) || !axis(bx, by) || !axis(-by, bx)) return 0;
  const am = 1 / a.spec.mass,
    bm = 1 / b.spec.mass;
  a.pose.x -= (nx * pen * am) / (am + bm);
  a.pose.y -= (ny * pen * am) / (am + bm);
  b.pose.x += (nx * pen * bm) / (am + bm);
  b.pose.y += (ny * pen * bm) / (am + bm);
  const tx = -ny,
    ty = nx;
  const at = ax * tx + ay * ty,
    bt = bx * tx + by * ty,
    an = ax * nx + ay * ny,
    bn = bx * nx + by * ny;
  const ar = al * Math.abs(at) + aw * Math.abs(an),
    br = bl * Math.abs(bt) + bw * Math.abs(bn);
  const gap = x * tx + y * ty;
  // Parallel faces share the load across the overlap. At an angle only the
  // incident corner reaches the reference face, giving it a longer lever arm.
  const low = Math.max(-ar, gap - br),
    high = Math.min(ar, gap + br);
  const skewA = Math.abs(an * at),
    skewB = Math.abs(bn * bt);
  const tip =
    skewA > skewB
      ? Math.sign(an) * al * at - Math.sign(at) * aw * an
      : gap - Math.sign(bn) * bl * bt + Math.sign(bt) * bw * bn;
  const weight = Math.min(1, Math.max(skewA, skewB) * 12);
  const t = (low + high) * 0.5 * (1 - weight) + weight * Math.min(high, Math.max(low, tip));
  const normal = al * Math.abs(an) + aw * Math.abs(at);
  const rx = ao * ax + nx * normal + tx * t,
    ry = ao * ay + ny * normal + ty * t;
  const px = a.pose.x + rx,
    py = a.pose.y + ry,
    sx = px - b.pose.x,
    sy = py - b.pose.y;
  const vx = ax * a.vx - ay * a.vy - a.yawRate * ry - bx * b.vx + by * b.vy + b.yawRate * sy;
  const vy = ay * a.vx + ax * a.vy + a.yawRate * rx - by * b.vx - bx * b.vy - b.yawRate * sx;
  const closing = vx * nx + vy * ny;
  if (closing <= 0) return 0;
  const ai = 1 / a.spec.yawInertia,
    bi = 1 / b.spec.yawInertia;
  const ra = rx * ny - ry * nx,
    rb = sx * ny - sy * nx,
    ta = rx * nx + ry * ny,
    tb = sx * nx + sy * ny;
  const j = ((1.04 + 0.14 / (1 + closing * 0.12)) * closing) / (am + bm + ra * ra * ai + rb * rb * bi);
  // Friction opposes the slip remaining after the normal impulse.
  const slip = vx * tx + vy * ty - j * (ra * ta * ai + rb * tb * bi);
  const f = Math.max(-0.32 * j, Math.min(0.32 * j, slip / (am + bm + ta * ta * ai + tb * tb * bi)));
  a.vx -= (j * an + f * at) * am;
  a.vy -= (f * an - j * at) * am;
  b.vx += (j * bn + f * bt) * bm;
  b.vy += (f * bn - j * bt) * bm;
  a.yawRate -= (ra * j + ta * f) * ai;
  b.yawRate += (rb * j + tb * f) * bi;
  a.impact(j * am, rx * ax + ry * ay, ry * ax - rx * ay);
  b.impact(j * bm, sx * bx + sy * by, sy * bx - sx * by);
  for (const car of [a, b]) {
    if (closing > Math.max(car.hit.bump, car.hit.wall)) {
      car.hit.x = px;
      car.hit.y = py;
    }
    car.hit.bump = Math.max(car.hit.bump, closing);
  }
  return closing;
}

/** Resolve contact for every pair in a field. Returns the strongest impact this step. */
export function collideField(cars: Car[]): number {
  let hit = 0;
  for (let i = 0; i < cars.length; i++)
    for (let j = i + 1; j < cars.length; j++) hit = Math.max(hit, collide(cars[i], cars[j]));
  return hit;
}
