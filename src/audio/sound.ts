/**
 * Procedural engine, tyres, kerbs, impacts and menu clicks, all made from oscillators and one noise buffer.
 * No audio files are downloaded. The context is only created on a real gesture so browsers allow it to start;
 * before then every method is a harmless no-op, which also keeps headless tests quiet.
 */
export type SoundFrame = {
  rpm: number;
  throttle: number;
  brake: number;
  speed: number;
  gear: number;
  rho: number;
  slide: number;
  wake: number;
  kerb: number;
  wall: number;
  bump: number;
  tunnel: number;
  raceOn: boolean;
  paused: boolean;
  engine: number;
  cooling: number;
  boost: number;
  /** How wet the road is, 0 to 1. */ wet?: number;
  /** The nearest rival engines. */ others?: Heard[];
};
/** A rival's engine as the player hears it: metres away, side from -1 left to 1 right, and metres per second it is closing at. */
export type Heard = { distance: number; side: number; closing: number; rpm: number; id: number };
export type SoundStatus = {
  supported: boolean;
  unlocked: boolean;
  state: string;
  muted: boolean;
  paused: boolean;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  /** Everything on track goes through one of these two: engines, or tyres, wind, knocks and weather. */
  private engines!: GainNode;
  private world!: GainNode;
  private levels = { all: 0.8, engine: 0.8, effects: 0.9 };
  private voices: {
    osc: OscillatorNode[];
    tone: BiquadFilterNode;
    gain: GainNode;
    pan: StereoPannerNode;
    id: number;
  }[] = [];
  private rainGain!: GainNode;
  private osc: OscillatorNode[] = [];
  private ersOsc: OscillatorNode[] = [];
  private ersFilter!: BiquadFilterNode;
  private ersGain!: GainNode;
  private engFilter!: BiquadFilterNode;
  private engGain!: GainNode;
  private scrubGain!: GainNode;
  private scrubFilter!: BiquadFilterNode;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private kerbGain!: GainNode;
  private crowdGain!: GainNode;
  private echoGain!: GainNode;
  private echo!: DelayNode;
  private hissGain!: GainNode;
  private muted = false;
  private paused = true;
  private lastWall = -9;
  private lastBump = -9;
  private lastCue = -9;

  /** Call from a trusted pointer, key or touch event. Safe to call repeatedly. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return;
    }
    const Ctor =
      globalThis.AudioContext ??
      (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.build(new Ctor());
    } catch {
      this.ctx = null;
    }
  }
  get unlocked() {
    return this.ctx !== null;
  }
  status(): SoundStatus {
    return {
      supported: !!(
        globalThis.AudioContext ??
        (globalThis as unknown as { webkitAudioContext?: unknown }).webkitAudioContext
      ),
      unlocked: !!this.ctx,
      state: this.ctx?.state ?? 'off',
      muted: this.muted,
      paused: this.paused,
    };
  }
  setMuted(m: boolean) {
    this.muted = m;
    this.applyLevels();
    this.applyMaster(0.04);
  }
  /** Volume of everything, of engines and of effects, each 0 to 1. */
  setLevels(all: number, engine: number, effects: number) {
    this.levels = { all, engine, effects };
    this.applyLevels();
    this.applyMaster(0.04);
  }
  private applyLevels() {
    if (!this.ctx) return;
    const { all, engine, effects } = this.levels,
      now = this.ctx.currentTime,
      loud = (v: number) => v * v * 1.25; // ears hear halves, not differences
    this.engines.gain.setTargetAtTime(loud(engine), now, 0.03);
    this.world.gain.setTargetAtTime(loud(effects), now, 0.03);
    this.sfx.gain.setTargetAtTime(this.muted ? 0 : 0.9 * loud(all) * loud(effects), now, 0.03);
  }
  setPaused(p: boolean) {
    this.paused = p;
    this.applyMaster(p ? 0.07 : 0.03);
  }
  private applyMaster(ramp: number) {
    const c = this.ctx;
    if (!c) return;
    const g = this.muted ? 0 : this.paused ? 0.0001 : 0.78 * this.levels.all ** 2 * 1.25;
    this.master.gain.cancelScheduledValues(c.currentTime);
    this.master.gain.setTargetAtTime(g, c.currentTime, ramp);
  }

  private noise(c: AudioContext, seconds = 2) {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate),
      d = b.getChannelData(0);
    let s = 0x1234567;
    for (let i = 0; i < d.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      d[i] = ((s >>> 8) / 8388608 - 1) * 0.7;
    }
    const src = c.createBufferSource();
    src.buffer = b;
    src.loop = true;
    src.start();
    return src;
  }
  private gain(c: AudioContext, v = 0) {
    const g = c.createGain();
    g.gain.value = v;
    return g;
  }
  private filter(c: AudioContext, type: BiquadFilterType, f: number, q = 1) {
    const b = c.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  private build(c: AudioContext) {
    this.ctx = c;
    const out = c.createDynamicsCompressor();
    out.threshold.value = -14;
    out.ratio.value = 5;
    out.connect(c.destination); // eight engines and a crash still fit
    this.master = this.gain(c, 0);
    this.master.connect(out);
    this.sfx = this.gain(c, 0);
    this.sfx.connect(c.destination);
    this.engines = this.gain(c, 0);
    this.engines.connect(this.master);
    this.world = this.gain(c, 0);
    this.world.connect(this.master);
    this.applyLevels();
    this.applyMaster(0.02);
    // ---- engine: three slightly detuned oscillators through a load-sensitive filter and soft clipper
    const eng = this.gain(c, 0.3),
      shape = c.createWaveShaper(),
      curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 1.9) / Math.tanh(1.9);
    }
    shape.curve = curve;
    this.engFilter = this.filter(c, 'lowpass', 500, 1.4);
    this.engGain = this.gain(c, 0.0001);
    eng.connect(this.engFilter);
    this.engFilter.connect(shape);
    shape.connect(this.engGain);
    this.engGain.connect(this.engines);
    // tunnel echo: delay line with feedback, opened up only inside the tunnel
    this.echo = c.createDelay(0.6);
    this.echo.delayTime.value = 0.135;
    this.echoGain = this.gain(c, 0.02);
    const fb = this.gain(c, 0.32),
      echoTone = this.filter(c, 'lowpass', 1500, 0.7);
    this.engGain.connect(this.echo);
    this.echo.connect(echoTone);
    echoTone.connect(fb);
    fb.connect(this.echo);
    echoTone.connect(this.echoGain);
    this.echoGain.connect(this.engines);
    const specs: [OscillatorType, number, number][] = [
      ['sawtooth', 1, 0.44],
      ['square', 0.5, 0.3],
      ['sawtooth', 1.503, 0.2],
    ];
    for (const [type, mult, vol] of specs) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = 110 * mult;
      const g = this.gain(c, vol);
      o.connect(g);
      g.connect(eng);
      o.start();
      this.osc.push(o);
    }
    // ---- MGU-K electric whine under acceleration
    this.ersFilter = this.filter(c, 'bandpass', 1300, 1.4);
    this.ersGain = this.gain(c, 0.0001);
    this.ersFilter.connect(this.ersGain);
    this.ersGain.connect(this.engines);
    for (const [type, mult, vol] of [
      ['sawtooth', 1, 0.6],
      ['triangle', 1.5, 0.4],
    ] as const) {
      const o = c.createOscillator(),
        g = this.gain(c, vol);
      o.type = type;
      o.frequency.value = 880 * mult;
      o.connect(g);
      g.connect(this.ersFilter);
      o.start();
      this.ersOsc.push(o);
    }
    // ---- tyres, wind / slipstream, kerb rumble, crowd bed
    const chain = (type: BiquadFilterType, freq: number, q: number, vol: number) => {
      const src = this.noise(c),
        f = this.filter(c, type, freq, q),
        g = this.gain(c, vol);
      src.connect(f);
      f.connect(g);
      g.connect(this.world);
      return { f, g };
    };
    const scrub = chain('bandpass', 1000, 1.8, 0);
    this.scrubFilter = scrub.f;
    this.scrubGain = scrub.g;
    const wind = chain('lowpass', 360, 0.7, 0);
    this.windFilter = wind.f;
    this.windGain = wind.g;
    const kerb = chain('bandpass', 150, 2.2, 0);
    this.kerbGain = kerb.g;
    const crowd = chain('bandpass', 620, 0.45, 0);
    this.crowdGain = crowd.g;
    const hiss = chain('highpass', 2600, 0.6, 0);
    this.hissGain = hiss.g;
    const rain = chain('bandpass', 5200, 0.35, 0);
    this.rainGain = rain.g;
    // ---- two rival engines, handed to whichever cars are nearest
    for (let v = 0; v < 2; v++) {
      const tone = this.filter(c, 'lowpass', 900, 0.9),
        gain = this.gain(c, 0),
        pan = c.createStereoPanner(),
        osc = (
          [
            ['sawtooth', 0.5],
            ['square', 0.22],
          ] as const
        ).map(([type, vol]) => {
          const o = c.createOscillator(),
            g = this.gain(c, vol);
          o.type = type;
          o.frequency.value = 160;
          o.connect(g);
          g.connect(tone);
          o.start();
          return o;
        });
      tone.connect(gain);
      gain.connect(pan);
      pan.connect(this.engines);
      gain.connect(this.echo);
      this.voices.push({ osc, tone, gain, pan, id: -1 });
    }
  }

  /** Once per drawn frame with the car's state. `dt` keeps impact triggers gentle when frames are long. */
  update(f: SoundFrame, dt: number) {
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime,
      quiet = f.paused || this.muted;
    const speed = Math.abs(f.speed),
      rpm = clamp(f.rpm, 1000, 14000),
      thr = clamp(f.throttle, 0, 1);
    // engine pitch follows rpm; reverse gets a slightly higher, tighter whine
    const engine = clamp(f.engine, 0, 1),
      failed = engine >= 1;
    const base =
      (rpm / 60) *
      (f.gear < 0 ? 1.35 : 1.55) *
      (f.gear < 0 ? 1.12 : 1) *
      (1 + (engine > 0.4 ? Math.sin(now * 61) * 0.035 * engine : 0));
    const mult = [1, 0.5, 1.503];
    for (let i = 0; i < this.osc.length; i++)
      this.osc[i].frequency.setTargetAtTime(clamp(base * mult[i], 28, 720), now, 0.028);
    const load = clamp(f.throttle + f.slide * 0.18, 0, 1.5);
    this.engFilter.frequency.setTargetAtTime(
      clamp(250 + rpm * 0.15 + load * 1400 + speed * 1.8, 180, 5600),
      now,
      0.035,
    );
    this.engFilter.Q.setTargetAtTime(1.1 + load * 1.2, now, 0.06);
    const health = failed ? 0.035 : 1 - 0.55 * engine;
    const engVol = quiet
      ? 0
      : (0.09 + 0.19 * thr + 0.07 * smooth(2500, 11500, rpm)) * (f.gear < 0 ? 0.85 : 1) * health;
    this.engGain.gain.setTargetAtTime(engVol, now, 0.03);
    // MGU-K: a clean, rising electric note while the battery is deploying
    const boost = clamp(f.boost, 0, 1);
    for (let i = 0; i < this.ersOsc.length; i++)
      this.ersOsc[i].frequency.setTargetAtTime(
        clamp((560 + rpm * 0.16 + speed * 8) * (i ? 1.5 : 1), 380, 3600),
        now,
        0.04,
      );
    this.ersFilter.frequency.setTargetAtTime(clamp(850 + rpm * 0.13 + speed * 6, 700, 3200), now, 0.05);
    this.ersGain.gain.setTargetAtTime(quiet ? 0 : boost * (0.03 + 0.045 * thr) * health, now, 0.025);
    // coolant boiling off gives a thin hiss under the engine note
    this.hissGain.gain.setTargetAtTime(
      quiet ? 0 : clamp((f.cooling - 0.4) * 0.28, 0, 0.2) * (0.35 + 0.65 * smooth(3, 36, speed)),
      now,
      0.11,
    );
    // tunnel echo builds up as they go under the roof
    this.echoGain.gain.setTargetAtTime(quiet ? 0 : 0.02 + 0.42 * clamp(f.tunnel, 0, 1), now, 0.14);
    // tyres scrub or lock
    const scrub = quiet
      ? 0
      : (smooth(1.05, 1.95, f.rho) * 0.24 + smooth(2, 12, f.slide) * 0.12) * smooth(4, 42, speed);
    this.scrubFilter.frequency.setTargetAtTime(clamp(700 + speed * 11 + f.rho * 220, 600, 3600), now, 0.04);
    this.scrubGain.gain.setTargetAtTime(scrub, now, 0.035);
    // wind rises with speed, and a little more in another car's wake (slipstream whoosh)
    const wind = quiet
      ? 0
      : 0.018 + 0.21 * smooth(14, 88, speed) ** 1.6 + clamp(f.wake, 0, 1) * smooth(28, 80, speed) * 0.12;
    this.windFilter.frequency.setTargetAtTime(clamp(240 + speed * 15 + f.wake * 560, 220, 2800), now, 0.06);
    this.windGain.gain.setTargetAtTime(wind, now, 0.05);
    this.kerbGain.gain.setTargetAtTime(
      quiet ? 0 : clamp(f.kerb, 0, 1.4) * smooth(5, 28, speed) * 0.22,
      now,
      0.012,
    );
    this.crowdGain.gain.setTargetAtTime(quiet ? 0 : 0.008 + (f.raceOn ? 0.011 : 0.003), now, 0.3);
    this.rainGain.gain.setTargetAtTime(
      quiet ? 0 : (f.wet ?? 0) * (0.05 + 0.1 * smooth(8, 70, speed)),
      now,
      0.2,
    );
    // rivals going by: louder near, brighter ahead, and pitched up as they close and down as they leave
    const others = f.others ?? [];
    for (const v of this.voices) if (!others.some((o) => o.id === v.id)) v.id = -1;
    for (const o of others) {
      if (this.voices.some((v) => v.id === o.id)) continue;
      const free = this.voices.find((v) => v.id < 0);
      if (free) free.id = o.id;
    }
    for (const v of this.voices) {
      const o = others.find((q) => q.id === v.id),
        vol = !o || quiet ? 0 : 0.2 / (1 + (o.distance / 9) ** 1.7);
      v.gain.gain.setTargetAtTime(vol, now, 0.05);
      if (!o) continue;
      const pitch = (clamp(o.rpm, 3000, 14000) / 60) * 1.62 * (1 + clamp(o.closing, -95, 95) / 340);
      v.osc[0].frequency.setTargetAtTime(pitch, now, 0.03);
      v.osc[1].frequency.setTargetAtTime(pitch * 0.5, now, 0.03);
      v.tone.frequency.setTargetAtTime(clamp(3600 / (1 + o.distance / 22), 380, 3600), now, 0.05);
      v.pan.pan.setTargetAtTime(o.side * smooth(0, 6, o.distance), now, 0.04);
    }
    // one-shot impacts (throttled so a long frame or manifold bump does not stack up)
    if (!quiet) {
      if ((f.wall > 1.1 || f.bump > 1.4) && now - this.lastWall > 0.11) {
        this.lastWall = now;
        this.thump(clamp(Math.max(f.wall / 8, f.bump / 9), 0.15, 1), 0);
      } else if (f.bump > 0.55 && now - this.lastBump > 0.09) {
        this.lastBump = now;
        this.thump(clamp(f.bump / 5, 0.08, 0.7), 1);
      }
    }
    void dt;
  }

  /** Short menu click. Plays even while the game is paused for a menu. */
  ui() {
    const c = this.ctx;
    if (!c || this.muted) return;
    const now = c.currentTime;
    if (now - this.lastCue < 0.03) return;
    this.lastCue = now;
    this.tone(620, 780, 0.055, 0.055);
  }
  /** Moving the selection: a dry tick, so holding a direction never turns into a tune. */
  tick() {
    const c = this.ctx;
    if (!c || this.muted || c.currentTime - this.lastCue < 0.03) return;
    this.lastCue = c.currentTime;
    this.tone(1500, 1150, 0.022, 0.028);
  }
  back() {
    if (this.ready()) this.tone(620, 430, 0.07, 0.05);
  }
  no() {
    if (this.ready()) {
      this.tone(210, 190, 0.07, 0.07);
      this.tone(210, 180, 0.09, 0.07, 0.09);
    }
  }
  buy() {
    if (this.ready()) {
      this.tone(660, 660, 0.06, 0.06);
      this.tone(990, 990, 0.16, 0.07, 0.07);
    }
  }
  private ready() {
    const c = this.ctx;
    if (!c || this.muted) return false;
    this.lastCue = c.currentTime;
    return true;
  }
  /** Starting light beep, long GO tone, dashboard warning chime or the snap of a panel tearing off. */
  cue(kind: 'light' | 'go' | 'warn' | 'break') {
    const c = this.ctx;
    if (!c || this.muted) return;
    const now = c.currentTime;
    if (now - this.lastCue < 0.12) return;
    this.lastCue = now;
    if (kind === 'light') this.tone(440, 440, 0.13, 0.075);
    else if (kind === 'go') this.tone(880, 1320, 0.42, 0.11);
    else if (kind === 'warn') {
      this.tone(720, 620, 0.1, 0.07);
      this.tone(720, 540, 0.16, 0.07, 0.14);
    } else {
      this.tone(320, 70, 0.2, 0.13);
      const src = c.createBufferSource(),
        buf = c.createBuffer(1, Math.floor(c.sampleRate * 0.18), c.sampleRate),
        d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.4;
      src.buffer = buf;
      const f = this.filter(c, 'bandpass', 1900, 1.2),
        g = this.gain(c, 0.14);
      src.connect(f);
      f.connect(g);
      g.connect(this.sfx);
      src.start(now);
    }
  }
  /** Podium fanfare when the results board opens: one rising call for a win, two notes for second or third. */
  fanfare(place: number) {
    const c = this.ctx;
    if (!c || this.muted) return;
    this.lastCue = c.currentTime;
    if (place === 1) {
      this.tone(523, 523, 0.15, 0.09, 0);
      this.tone(659, 659, 0.15, 0.09, 0.14);
      this.tone(784, 784, 0.15, 0.1, 0.28);
      this.tone(1047, 1047, 0.55, 0.11, 0.42);
    } else if (place === 2 || place === 3) {
      this.tone(440, 440, 0.17, 0.08, 0);
      this.tone(659, 659, 0.42, 0.09, 0.16);
    }
  }
  private tone(f0: number, f1: number, dur: number, vol: number, delay = 0) {
    const c = this.ctx!,
      now = c.currentTime + delay,
      o = c.createOscillator(),
      g = this.gain(c, 0.0001);
    o.type = 'triangle';
    o.frequency.setValueAtTime(f0, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(this.sfx);
    o.start(now);
    o.stop(now + dur + 0.03);
  }
  /** A body clunk (`metal` = 0) or a lighter panel clank (`metal` = 1) for car-to-car contact. */
  private thump(strength: number, kind: 0 | 1) {
    const c = this.ctx!,
      now = c.currentTime,
      dur = kind ? 0.16 : 0.26;
    const o = c.createOscillator(),
      g = this.gain(c, 0.0001);
    o.type = kind ? 'square' : 'sine';
    o.frequency.setValueAtTime(kind ? 260 : 88, now);
    o.frequency.exponentialRampToValueAtTime(kind ? 150 : 42, now + dur * 0.8);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(clamp(strength, 0.05, 1) * (kind ? 0.15 : 0.34), now + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(this.world);
    o.start(now);
    o.stop(now + dur + 0.02);
    // noise crack over the thump
    const src = c.createBufferSource(),
      buf = c.createBuffer(1, Math.floor(c.sampleRate * 0.15), c.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    src.buffer = buf;
    const f = this.filter(c, 'bandpass', kind ? 1400 : 380, 1.1),
      ng = this.gain(c, 0.0001);
    ng.gain.setValueAtTime(clamp(strength, 0.05, 1) * 0.28, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    src.connect(f);
    f.connect(ng);
    ng.connect(this.world);
    src.start(now);
  }
  /** Free the audio graph when tearing down (not used in normal play). */
  dispose() {
    try {
      [...this.osc, ...this.ersOsc, ...this.voices.flatMap((v) => v.osc)].forEach((o) => o.stop());
      void this.ctx?.close();
    } catch {
      /* already closed */
    }
    this.ctx = null;
  }
}
