import type * as THREE from 'three/webgpu';
import { lerp, lerpAngle } from '../core/maths.ts';
import type { Pose } from '../physics/car.ts';
import type { UpgradeKey } from '../physics/upgrades.ts';

/** Where the menu camera stands around the parked car. `angle` 0 is straight behind it and π is dead ahead. */
export type Showroom = {
  angle: number;
  height: number;
  radius: number;
  /** Height of the point it looks at. */ aim: number;
  /** That point on the car, metres forward and left of the middle. */ x: number;
  y: number;
  /** Metres of car to fit across the free part of the screen. */ size: number;
  /** How far below the middle of the screen it sits, as a share of half the height. */ drop: number;
  ready: boolean;
};
type Spot = Omit<Showroom, 'ready'>;
const SPOTS: Record<UpgradeKey | 'paint' | 'home' | 'results', Spot> = {
  home: { angle: 2.3, height: 0.6, radius: 8.2, aim: 0.8, x: 0.55, y: -0.1, size: 7.9, drop: -0.1 },
  results: { angle: 2.5, height: 1.1, radius: 8, aim: 0.8, x: 0.2, y: -0.2, size: 7.8, drop: 0.4 },
  paint: { angle: 2.34, height: 1.6, radius: 8.2, aim: 0.45, x: 0.1, y: 0, size: 7.2, drop: 0.08 },
  power: { angle: 0.62, height: 1.7, radius: 7.8, aim: 0.6, x: -0.7, y: 0, size: 4.7, drop: 0 },
  aero: { angle: 2.72, height: 1.25, radius: 8, aim: 0.35, x: 1.7, y: 0, size: 4.2, drop: 0 },
  grip: { angle: 1.95, height: 0.75, radius: 7.4, aim: 0.36, x: 1.5, y: 0.6, size: 3.3, drop: 0 },
  battery: { angle: 1.25, height: 2.3, radius: 8, aim: 0.6, x: -0.3, y: 0, size: 3.6, drop: 0 },
  armour: { angle: 1.62, height: 1.1, radius: 8.2, aim: 0.42, x: 0, y: 0.4, size: 5.4, drop: 0 },
};

/** Glide the camera to the part being looked at, keeping it in the part of the screen the menu leaves free. */
export function frameShowroom(
  cam: THREE.PerspectiveCamera,
  s: Showroom,
  p: Pose,
  what: keyof typeof SPOTS,
  time: number,
  dt: number,
  still: boolean,
) {
  const to = SPOTS[what],
    k = !s.ready || still ? 1 : 1 - Math.exp(-dt * 5.5);
  s.ready = true;
  s.angle = lerpAngle(s.angle, to.angle, k);
  s.height = lerp(s.height, to.height, k);
  s.radius = lerp(s.radius, to.radius, k);
  s.aim = lerp(s.aim, to.aim, k);
  s.x = lerp(s.x, to.x, k);
  s.y = lerp(s.y, to.y, k);
  s.size = lerp(s.size, to.size, k);
  s.drop = lerp(s.drop, to.drop, k);
  const sway = still ? 0 : what === 'results' ? time * 0.09 : Math.sin(time * 0.24) * 0.09,
    a = p.heading + s.angle + sway,
    ch = Math.cos(p.heading),
    sh = Math.sin(p.heading),
    wide = cam.aspect > 1;
  const x = p.x + ch * s.x - sh * s.y,
    y = p.y + sh * s.x + ch * s.y,
    h = p.h + s.aim;
  // step in closer when the view is from the side, so the camera never ends up behind the catch fence
  const radius = Math.min(s.radius, 6.4 / Math.max(0.2, Math.abs(Math.sin(s.angle + sway))));
  // the wall covers a little under half of a wide screen, or the lower two thirds of an upright one
  const free = wide ? 0.6 : 0.96,
    across = (2 * Math.atan(s.size / free / 2 / radius) * 180) / Math.PI;
  cam.fov = Math.min(80, (2 * Math.atan(Math.tan((across * Math.PI) / 360) / cam.aspect) * 180) / Math.PI);
  cam.position.set(x - radius * Math.cos(a), h + s.height, -(y - radius * Math.sin(a)));
  cam.up.set(0, 1, 0);
  cam.lookAt(x, h, -y);
  cam.updateProjectionMatrix();
  const half = Math.tan((cam.fov * Math.PI) / 360);
  if (wide) {
    cam.rotateX(Math.atan(s.drop * half));
    cam.rotateY(Math.atan(0.4 * cam.aspect * half));
  } else cam.rotateX(-Math.atan(0.62 * half));
}
