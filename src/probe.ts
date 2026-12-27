import type { Session } from './race/session.ts';
import type { CameraRig, View } from './render/cameras.ts';
import type { Stage } from './render/stage.ts';
type Parts = { session: Session; stage: Stage; rig: CameraRig; dyn: { scale: number; on: boolean; ms: number }; frame: (dt: number, draw?: boolean) => void; act: (a: 'start' | 'restart' | 'camera') => void; settings: { view: View }; audio?: { status(): unknown }; isRunning: () => boolean; input: () => { steer: number } };

/** Hooks for the browser tests: a robot at the wheel, frame timings, and stepping frame by frame. Unused in normal play. */
export function attachProbe(p: Parts) {
  const s = { auto: false, manual: false, loadMs: 0, times: [] as number[], log: false, tick(ms: number) { if (s.log) s.times.push(ms); } };
  (window as unknown as { saltline: unknown }).saltline = {
    ...p, state: s,
    async finish() { const b = p.stage.renderer.backend as unknown as { gl?: WebGL2RenderingContext; device?: { queue: { onSubmittedWorkDone(): Promise<void> } } }; if (b.gl) { b.gl.bindFramebuffer(b.gl.READ_FRAMEBUFFER, null); b.gl.readPixels(0, 0, 1, 1, b.gl.RGBA, b.gl.UNSIGNED_BYTE, new Uint8Array(4)); } else await b.device!.queue.onSubmittedWorkDone(); },
    /** Advance the race without waiting for the screen. */
    skip(seconds: number, dt = 1 / 60) { s.manual = true; for (let t = 0; t < seconds; t += dt) p.frame(dt, seconds - t < 0.7); },
    summary() { const { session: q, stage: g } = p, i = g.renderer.info.render; return { backend: g.backend, loadMs: Math.round(s.loadMs), phase: q.phase, lap: q.lap, laps: q.laps.map((l) => +l.time.toFixed(3)), at: Math.round(q.player.centre.s), kmh: Math.round(q.player.kmh), top: Math.round(q.top), draws: i.drawCalls, tris: i.triangles, scale: +p.dyn.scale.toFixed(2), running: p.isRunning() }; },
  };
  return s;
}
