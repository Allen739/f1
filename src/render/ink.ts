import * as THREE from 'three/webgpu';
import { hash2, look, T } from './surfaces.ts';
type N = any;
const { Fn, vec2, vec3, vec4, float, uniform, texture, mix, smoothstep, step, clamp, max, min, abs, length, dot, exp2, inverseSqrt, select, screenUV, screenCoordinate, floor, fract, atan, If } = T;

export type Ink = { render(r: THREE.WebGPURenderer): void; resize(w: number, h: number, outW: number, outH: number): void; speed: { value: number }; shake: { value: number }; focus: { value: THREE.Vector2 }; lens: { value: number }; aim(c: THREE.PerspectiveCamera): void };

/**
 * The last pass, at full screen size: finds where neighbouring pixels belong to different objects or face different
 * ways, and draws ink there. Lines are the anti-aliasing too, because every hard edge ends up under one.
 */
export function makeInk(colour: THREE.Texture, id: THREE.Texture): Ink {
  const texel = uniform(new THREE.Vector2(1, 1)) as N, px = uniform(1) as N, speed = uniform(0) as N, flash = uniform(0) as N, focus = uniform(new THREE.Vector2(0.5, 0.45)) as N, aspect = uniform(16 / 9) as N, lens = uniform(1) as N; // lens: a long lens brings things nearer, and near things get full ink
  const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; const at = (map: THREE.Texture, uv: N) => texture(map, uv);
  const rayA = uniform(new THREE.Vector4()) as N, rayB = uniform(new THREE.Vector2()) as N; // view direction across the screen, flattened to the ground plane
  m.fragmentNode = Fn(() => {
    const uv = screenUV, px4 = at(colour, uv).toVar(), c = px4.rgb.toVar(), mid = at(id, uv).toVar(), dist = exp2(mid.a.mul(12)).toVar(), seen = dist.mul(lens).toVar(), t = texel.mul(mix(float(1.3), float(0.8), smoothstep(10, 70, seen))).mul(px);
    // shade is hatched with ink, then haze settles in steps; sunlit ground needs no hatching, and near things and the sky no haze
    If(px4.a.lessThan(0.99).and(seen.lessThan(170)), () => { const h0 = abs(fract(screenCoordinate.x.add(screenCoordinate.y).div(px.mul(8.5))).sub(0.5)); c.assign(mix(c, look.ink, smoothstep(0.18, 0.08, h0).mul(float(1).sub(px4.a)).mul(smoothstep(170, 60, seen)).mul(0.2))); });
    If(dist.greaterThan(look.fogD.mul(0.0645)).and(dist.lessThan(4000)), () => {
      const ray = rayA.xy.add(rayA.zw.mul(uv.x)).add(rayB.mul(uv.y)), az = dot(ray, look.disc.xz).mul(inverseSqrt(dot(ray, ray))), haze = floor(float(1).sub(exp2(dist.div(look.fogD).mul(-1.4427))).mul(8).add(0.5)).mul(0.1125); c.assign(mix(c, mix(look.fog1, look.fog0, smoothstep(-0.2, 0.95, az)), haze));
    });
    // four neighbours first; only where they disagree is there a line to shape, and only there are the other four worth reading
    const tapAt = (x: number, y: number) => texture(id, uv.add(t.mul(vec2(x, y))), float(0)).toVar(), l = tapAt(-1, 0), r = tapAt(1, 0), u = tapAt(0, -1), w = tapAt(0, 1), d0 = abs(r.xyz.sub(l.xyz)).toVar(), d1 = abs(w.xyz.sub(u.xyz)).toVar();
    If(max(d0.x.add(d0.y), d1.x.add(d1.y)).greaterThan(0.03).or(max(d0.z, d1.z).greaterThan(0.045)), () => {
      const p = tapAt(0.707, 0.707), q = tapAt(-0.707, -0.707), m2 = tapAt(0.707, -0.707), n = tapAt(-0.707, 0.707), d2 = abs(p.xyz.sub(q.xyz)).toVar(), d3 = abs(m2.xyz.sub(n.xyz)).toVar(), some = vec4(0.25);
      const near = min(min(min(l.a, r.a), min(u.a, w.a)), min(min(p.a, q.a), min(min(m2.a, n.a), mid.a))), bare = min(min(min(l.z, r.z), min(u.z, w.z)), min(min(p.z, q.z), min(min(m2.z, n.z), mid.b)));
      const who = dot(clamp(vec4(d0.x.add(d0.y), d1.x.add(d1.y), d2.x.add(d2.y), d3.x.add(d3.y)).sub(0.03).mul(8), 0, 1), some), bend = dot(clamp(vec4(d0.z, d1.z, d2.z, d3.z).sub(0.045).mul(13), 0, 1), some), real = exp2(near.mul(12)).toVar(), d = real.mul(lens).toVar();
      const line = max(smoothstep(0.12, 0.62, who), smoothstep(0.12, 0.62, bend).mul(smoothstep(80, 22, d)).mul(0.9)).mul(step(0.012, bare));
      const fade = select(real.greaterThan(4000), float(0.65), mix(float(1), float(0.4), smoothstep(16, 80, d)).mul(mix(float(1), float(0.5), smoothstep(80, 600, d)))), ink = mix(look.ink, look.fog1.mul(0.62), smoothstep(120, 1200, real).mul(0.6));
      c.assign(mix(c, ink, line.mul(fade)));
    });
    // speed lines: wedges of paper white and ink from the edges in, redrawn twelve times a second like a flick-book
    If(speed.greaterThan(0.01), () => {
      const p = uv.sub(focus).mul(vec2(aspect, 1)), r = length(p), a = atan(p.y, p.x).mul(26), k = floor(a), f = abs(fract(a).sub(0.5)), beat = floor(look.time.mul(12)), h = hash2(vec2(k.add(40), beat)), h2 = hash2(vec2(k.add(90), beat.add(3)));
      const start = mix(float(1.05), float(0.5), speed).add(h2.mul(0.34)), reach = smoothstep(start, start.add(0.5), r), on = step(h, speed.mul(0.34)), wedge = smoothstep(reach.mul(0.3), reach.mul(0.3).sub(0.05), f).mul(on).mul(step(0.001, reach));
      c.assign(mix(c, mix(vec3(1, 0.99, 0.95), look.ink, step(0.86, h2)), wedge.mul(0.85)));
    });
    c.addAssign(vec3(1, 0.96, 0.9).sub(c).mul(flash)); c.addAssign(fract(fract(dot(floor(screenCoordinate.xy.mul(0.7).div(px)), vec2(0.06711056, 0.00583715))).mul(52.9829189)).sub(0.5).mul(0.014));
    return vec4(c, 1);
  })();
  const quad = new THREE.QuadMesh(m);
  const v = new THREE.Vector3();
  return { speed, shake: flash, focus, lens, aim(cam) { const at = (x: number, y: number) => v.set(x / cam.projectionMatrix.elements[0], y / cam.projectionMatrix.elements[5], -1).transformDirection(cam.matrixWorld).clone().multiplyScalar(Math.hypot(x / cam.projectionMatrix.elements[0], y / cam.projectionMatrix.elements[5], 1)), o = at(-1, 1), r = at(1, 1), b = at(-1, -1); rayA.value.set(o.x, o.z, r.x - o.x, r.z - o.z); rayB.value.set(b.x - o.x, b.z - o.z); }, render(r) { r.setRenderTarget(null); quad.render(r); }, resize(w, h, ow, oh) { texel.value.set(1 / w, 1 / h); px.value = Math.max(0.62, h / 1080); aspect.value = ow / oh; void oh; } };
}
