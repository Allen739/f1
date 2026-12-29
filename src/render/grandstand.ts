import { Builder } from './builder.ts';
import { ROLE as R } from './roles.ts';

/** Facing +Z. Flags 1 and 2 rotate around the shoulders, 3 is the optional visor. */
export function spectator(distant = false) {
  const b = new Builder();
  if (distant) {
    // Coarse silhouettes retain the same shoulder pivots and individual animation.
    const panel = (x:number,y:number,w:number,h:number,role:number,flag=0) => {
      b.quad([x-w,y,0],[x+w,y,0],[x+w,y+h,0],[x-w,y+h,0],role,{flag});
    };
    panel(0,0,0.17,0.75,R.CARBON);
    b.box(0,0.72,0,0.42,0.63,0.23,R.HULL);
    b.box(0,1.35,0,0.23,0.3,0.22,R.SKIN);
    panel(-0.25,0.68,0.06,0.56,R.SKIN,1);
    panel(0.25,0.68,0.06,0.56,R.SKIN,2);
    return b.build()[0].geometry;
  }
  for (const sign of [-1, 1]) {
    const x = sign * 0.105, foot = sign * 0.045;
    b.tube([[x, 0.78, 0], [x, 0.4, foot + 0.06], [1.25*x, 0.07, foot]], 0.084, R.CARBON, 4);
    b.box(1.25*x, 0, foot + 0.04, 0.14, 0.09, 0.25, R.HULL);
    const arm = { flag: sign < 0 ? 1 : 2 };
    b.tube([[sign*0.19, 1.24, 0], [sign*0.26, 1.01, 0.02]], 0.092, R.HULL, 4, arm);
    b.tube([[sign*0.26, 1.03, 0.02], [sign*0.29, 0.92, 0.04], [sign*0.25, 0.72, 0.18]], 0.062, R.SKIN, 4, arm);
    b.box(sign*0.25, 0.65, 0.18, 0.10, 0.12, 0.11, R.SKIN, arm);
  }
  b.loft([ [0.72,0.18], [1.26,0.235], [1.34,0.10] ].map(([y,w]) =>
    [[-w,y,0.12],[w,y,0.12],[w,y,-0.12],[-w,y,-0.12]]), () => R.HULL);
  b.box(0, 1.29, 0.01, 0.14, 0.14, 0.14, R.SKIN);
  b.box(0, 1.39, 0.03, 0.215, 0.24, 0.21, R.SKIN);
  b.box(0, 1.55, 0, 0.24, 0.12, 0.24, R.TYRE);
  b.box(0, 1.44, -0.08, 0.235, 0.14, 0.09, R.TYRE);
  b.box(0, 1.54, 0.14, 0.22, 0.045, 0.025, R.CARBON);
  b.box(0, 1.61, 0, 0.26, 0.1, 0.27, R.HULL, {flag: 3});
  b.box(0, 1.61, 0.16, 0.25, 0.025, 0.16, R.HULL, {flag: 3});
  return b.build()[0].geometry;
}

/** Street-facing detail only. The local frame has its positive Z axis out into the street. */
export function frontage(g: Builder, width: number, height: number, seed: number) {
  const trim = seed > 0.56 ? R.ACC3 : R.ACC1;
  const span = width * 0.76;
  g.box(0, height-0.38, 0.08, width, 0.25, 0.39, R.LIGHTMETAL);
  const floors = Math.min(3, Math.floor((height-2.5)/2.9));
  for (let floor=1; floor<=floors; floor++) {
    const y = height - floor*2.9 + 0.44;
    if (floor % 2 === 0 && seed < 0.5) continue;
    const size = Math.min(span, 7.5);
    g.box(0,y,0.43,size,0.17,1.02,R.CONCRETE);
    g.box(0,y+1,0.91,size,0.066,0.08,R.METAL);
    for (let i=0; i<=6; i++) g.box(size*(i/6-0.5),y+0.16,0.91,0.055,0.85,0.055,R.METAL);
    if ((floor+seed*10)%3 < 1.4) {
      const x = size*0.25;
      g.box(x,y+0.17,0.7,1.35,0.36,0.39,R.ROOF2);
      for (let k=-1; k<=1; k++) g.blob(x+k*0.42,y+0.62,0.7,0.31,0.25,0.24,R.TREE,5,3);
    }
    // Washing lines and pot plants make the balconies lived-in.
    if (seed > 0.22 && floor >= 1) {
      const line = size * 0.76, ly = y + 0.86;
      g.box(0, ly, 0.9, line, 0.026, 0.026, R.LIGHTMETAL);
      const n = 4 + Math.floor(seed * 5 % 3);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n, h = ((seed * 53 + k * 31) % 1), col = [R.HULL, R.ACC1, R.ACC3, R.ACC2, R.WALL3][Math.floor(((seed * 71 + k * 19) % 1) * 5)];
        const x = (u - 0.5) * line * 0.92, w = 0.16 + h * 0.11, drop = 0.32 + ((seed * 29 + k * 17) % 1) * 0.34;
        if (u < 0.22 || u > 0.78) continue;
        g.quad([x - w, ly - 0.03, 0.915], [x + w, ly - 0.03, 0.915], [x + w * 0.88, ly - drop, 0.945], [x - w * 0.88, ly - drop, 0.945], col, { ao: 0.94 });
      }
    }
  }
  // Canvas valance, warm display windows, entrance and a perpendicular lightbox.
  g.box(0,0.14,0.035,span,2.68,0.12,R.GLASS);
  for (const x of [-0.5,-0.14,0.14,0.5]) g.box(x*span,0.1,0.13,0.11,2.74,0.15,R.METAL);
  g.box(0,2.6,0.16,span,0.14,0.09,R.LAMP,{flag:1});
  // Warm wall lanterns either side of the shopfront, plus tiled door jambs and potted shrubs.
  for (const s of [-1, 1]) {
    g.box(s * span * 0.54, 2.86, 0.34, 0.09, 0.09, 0.46, R.METAL);
    g.box(s * span * 0.54, 2.62, 0.54, 0.17, 0.28, 0.17, R.LAMP, { flag: 1 });
    g.box(s * span * 0.54, 2.86, 0.54, 0.22, 0.07, 0.22, R.METAL);
  }
  if (seed > 0.35) for (const s of [-1, 1]) {
    const x = s * span * 0.58;
    g.box(x, 0.08, 0.42, 0.4, 0.62, 0.4, R.ROOF2);
    g.box(x, 0.7, 0.42, 0.46, 0.08, 0.46, R.STONE);
    g.blob(x, 1.06, 0.42, 0.43, 0.38, 0.4, seed > 0.7 ? R.TREE2 : R.TREE, 6, 4);
  }
  // A flowering vine climbs the plaster on some houses.
  if (seed > 0.5) {
    const vx = (seed > 0.75 ? 1 : -1) * width * 0.4;
    g.tube([[vx, 0.15, 0.16], [vx + 0.34, height * 0.34, 0.2], [vx - 0.2, height * 0.66, 0.18], [vx + 0.16, height * 0.9, 0.14]], 0.075, R.TRUNK, 4);
    for (let k = 0; k < 7; k++) {
      const yy = 0.9 + (k / 6) * (height * 0.82), side = ((seed * 43 + k * 23) % 1) - 0.5;
      g.blob(vx + side * 1.1, yy, 0.28, 0.34, 0.27, 0.26, k % 3 === 0 ? R.ACC1 : k % 3 === 1 ? R.TREE : R.ACC3, 5, 3);
    }
  }
  for(let k=0;k<11;k++) {
    const x=span*(k/11-0.5), end=x+span/11, colour=k%2 ? R.HULL : trim;
    g.quad([x,3.24,0],[end,3.24,0],[end,2.84,1.32],[x,2.84,1.32],colour);
    g.quad([x,2.84,1.32],[end,2.84,1.32],[end,2.62,1.32],[x,2.62,1.32],colour);
  }
  const x = width*0.43;
  g.box(x,4.85,0.65,0.09,0.12,1.34,R.METAL);
  g.box(x,3.25,0.94,0.19,1.62,0.87,trim,{flag:1});
  for (let k=0;k<3;k++) g.box(x,3.55+k*0.4,0.94,0.22,0.12,0.55,R.LAMP,{flag:1});
}
