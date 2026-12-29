import * as THREE from 'three/webgpu';
import { hash2, T } from './surfaces.ts';
type N = any;
const { Fn, vec2, vec3, vec4, float, uniform, texture, mix, smoothstep, clamp, max, min, length, dot, pow, select, screenUV, screenCoordinate, floor } = T;

export type Ink = { render(r: THREE.WebGPURenderer): void; resize(w: number, h: number, outW: number, outH: number): void; dispose(): void; speed: { value: number }; shake: { value: number }; focus: { value: THREE.Vector2 }; lens: { value: number }; aim(c: THREE.PerspectiveCamera): void };

/** Eight taps on a ring, used for the soft halation around sunlit plaster, lamps and tail lights. */
const RING = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2), Math.sin((i / 8) * Math.PI * 2)] as const);

/**
 * White City finishing pass. The scene is already lit, rolled off and gamma-encoded in linear working space, so this
 * pass only adds atmosphere: a gentle lens bloom, a breath of radial motion at speed, vignette, grain and the hit flash.
 */
export function makeInk(colour: THREE.Texture): Ink {
  const texel = uniform(new THREE.Vector2(1, 1)) as N, px = uniform(1) as N, speed = uniform(0) as N, flash = uniform(0) as N;
  const focus = uniform(new THREE.Vector2(0.5, 0.45)) as N, aspect = uniform(16 / 9) as N, lens = uniform(1) as N;
  const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false;
  const at = (uv: N) => texture(colour, uv).rgb;
  m.fragmentNode = Fn(() => {
    const uv = screenUV, c = at(uv).toVar();
    // A few radial taps toward the vanishing point when the camera is at speed; TV coverage stays crisp.
    const dir = uv.sub(focus), r = length(dir.mul(vec2(aspect, 1)));
    const smear = speed.mul(float(0.045)).mul(smoothstep(0.08, 0.62, r));
    c.assign(mix(c, at(uv.sub(dir.mul(smear))).add(at(uv.sub(dir.mul(smear.mul(0.5))))).add(c).mul(1 / 3), smoothstep(0.02, 0.25, speed).mul(0.85)));
    // Soft bloom: average the light that spills over a small ring and add back the bright part only.
    const radius = px.mul(4.5).mul(texel), ring = vec3(0, 0, 0).toVar();
    for (const [x, y] of RING) {
      const t = at(uv.add(vec2(x, y).mul(radius))).toVar();
      ring.addAssign(max(t.sub(0.76), 0).div(0.24).mul(t));
    }
    ring.mulAssign(1 / 8);
    c.addAssign(ring.mul(vec3(1.0, 0.93, 0.84)).mul(0.36));
    // Sun-warmed highlights, cool shade, restrained vignette, a breath of film grain and the impact flash.
    const lum = dot(c, vec3(0.3, 0.6, 0.1));
    c.assign(mix(vec3(lum, lum, lum), c, 1.06));
    c.addAssign(vec3(0.012, 0.004, -0.008).mul(smoothstep(0.55, 1.0, lum)));
    const q = uv.sub(0.5);
    c.mulAssign(float(1).sub(dot(q, q).mul(0.44)));
    const grain = hash2(floor(screenCoordinate.xy.mul(0.86))).sub(0.5);
    c.addAssign(grain.mul(0.026));
    c.addAssign(vec3(1.0, 0.93, 0.84).sub(c).mul(flash.mul(0.7)));
    return vec4(clamp(c, 0, 1), 1);
  })();
  const quad = new THREE.QuadMesh(m);
  return {
    speed, shake: flash, focus, lens,
    aim(cam) { void cam; },
    render(r) { r.setRenderTarget(null); quad.render(r); },
    resize(w, h, ow, oh) { texel.value.set(1 / w, 1 / h); px.value = Math.max(0.62, h / 1080); aspect.value = ow / oh; void oh; },
    dispose() { m.dispose(); },
  };
}
