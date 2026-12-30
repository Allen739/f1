import type { Session } from './race/session.ts';
import type { CameraRig, View } from './render/cameras.ts';
import type { Stage } from './render/stage.ts';
export type ProbeParts = { session: Session; stage: Stage; rig: CameraRig; dyn: { scale: number; on: boolean; ms: number }; frame: (dt: number, draw?: boolean) => void; act: (a: 'start' | 'restart' | 'camera' | 'venue' | 'preview' | 'nextshot' | 'prevshot') => void; settings: { view: View }; audio?: { status(): unknown }; isRunning: () => boolean; input: () => { steer: number; throttle: number; brake: number; boost?: boolean } };

/** Hooks for the browser tests: a robot at the wheel, frame timings, and stepping frame by frame. Unused in normal play. */
export function attachProbe(p: ProbeParts) {
  const s = { auto: false, manual: false, loadMs: 0, times: [] as number[], log: false, tick(ms: number) { if (s.log) s.times.push(ms); } };
  const api = {
    ...p, state: s,
    async finish() { const b = api.stage.renderer.backend as unknown as { gl?: WebGL2RenderingContext; device?: { queue: { onSubmittedWorkDone(): Promise<void> } } }; if (b.gl) { b.gl.bindFramebuffer(b.gl.READ_FRAMEBUFFER, null); b.gl.readPixels(0, 0, 1, 1, b.gl.RGBA, b.gl.UNSIGNED_BYTE, new Uint8Array(4)); } else await b.device!.queue.onSubmittedWorkDone(); },
    /** Advance the race without waiting for the screen. */
    skip(seconds: number, dt = 1 / 60) { s.manual = true; for (let t = 0; t < seconds; t += dt) api.frame(dt, seconds - t < 0.7); },
    summary() { const q = api.session, g = api.stage, i = g.renderer.info.render; return { backend: g.backend, loadMs: Math.round(s.loadMs), venue: q.circuit.venue.id, phase: q.phase, lap: q.lap, laps: q.laps.map((l) => +l.time.toFixed(3)), at: Math.round(q.player.centre.s), kmh: Math.round(q.player.kmh), top: Math.round(q.top), ers: Math.round(q.player.ers * 100), draws: i.drawCalls, tris: i.triangles, scale: +api.dyn.scale.toFixed(2), running: api.isRunning() }; },
  };
  (window as unknown as { saltline: unknown }).saltline = api;
  return s;
}
/** Point the probe at the new session and rig after a venue switch, keeping its robot and timing state. */
export function refreshProbe(p: ProbeParts) {
  const api = (window as unknown as { saltline?: Record<string, unknown> }).saltline;
  if (api) Object.assign(api, p);
}
