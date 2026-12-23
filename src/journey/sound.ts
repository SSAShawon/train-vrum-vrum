import { clamp } from "./math";

/** One chord per world. The same voices glide between them as the train travels. */
const CHORDS = [
  [146.83, 220.0, 349.23, 523.25],
  [196.0, 293.66, 440.0, 493.88],
  [164.81, 246.94, 369.99, 392.0],
  [220.0, 329.63, 415.3, 554.37],
  [146.83, 220.0, 311.13, 369.99],
  [196.0, 293.66, 392.0, 493.88],
  [174.61, 261.63, 392.0, 415.3],
  [261.63, 392.0, 587.33, 659.25],
];
/** Wind pitch and level, sea level. */
const AIRS = [
  [320, 0.03, 0.03], [620, 0.075, 0], [260, 0.03, 0.045], [420, 0.03, 0.12], [360, 0.075, 0], [180, 0.05, 0.02], [460, 0.045, 0.015], [520, 0.05, 0],
];

/** Everything you hear is synthesised: steam, rails, wind, water and a slow chord. */
export class Sound {
  on = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private wet!: GainNode;
  private noise!: AudioBuffer;
  private voices: OscillatorNode[] = [];
  private wind!: { f: BiquadFilterNode; g: GainNode };
  private sea!: GainNode;
  private roll!: { f: BiquadFilterNode; g: GainNode };
  private beat = 0;
  private joint = 0;
  private world = -1;

  private boot() {
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const ir = ctx.createBuffer(2, ctx.sampleRate * 3.2, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const b = ir.getChannelData(c);
      for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / b.length, 2.6);
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.5;
    this.wet.connect(verb).connect(this.master);

    const loop = (type: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      return { f, g };
    };
    this.wind = loop("bandpass", 400, 0.7);
    this.roll = loop("lowpass", 160, 0.4);
    const surf = loop("lowpass", 640, 0.3);
    this.sea = surf.g;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const depth = ctx.createGain();
    depth.gain.value = 260;
    lfo.connect(depth).connect(surf.f.frequency);
    lfo.start();

    const pad = ctx.createBiquadFilter();
    pad.type = "lowpass";
    pad.frequency.value = 900;
    const pg = ctx.createGain();
    pg.gain.value = 0.05;
    pad.connect(pg);
    pg.connect(this.wet);
    pg.connect(this.master);
    CHORDS[0].forEach((hz, i) => {
      for (const cents of [-5, 6]) {
        const o = ctx.createOscillator();
        o.type = i === 0 ? "triangle" : "sine";
        o.frequency.value = hz;
        o.detune.value = cents;
        const g = ctx.createGain();
        g.gain.value = 0.3 - i * 0.045;
        o.connect(g).connect(pad);
        o.start();
        this.voices.push(o);
      }
    });
  }

  toggle() {
    if (!this.ctx) this.boot();
    this.on = !this.on;
    void this.ctx!.resume();
    this.master.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx!.currentTime, 0.35);
    return this.on;
  }

  private burst(freq: number, q: number, len: number, level: number, wet = 0) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    src.connect(f).connect(g).connect(this.master);
    if (wet) g.connect(this.wet);
    src.start(t, Math.random() * 2, len + 0.05);
  }

  /** `s` is distance along the rails, `v` metres a second, `w` the world index. */
  update(s: number, v: number, w: number) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    if (w !== this.world) {
      this.world = w;
      CHORDS[w].forEach((hz, i) => {
        this.voices[i * 2].frequency.setTargetAtTime(hz, t, 1.6 + i * 0.3);
        this.voices[i * 2 + 1].frequency.setTargetAtTime(hz, t, 1.9 + i * 0.3);
      });
      this.wind.f.frequency.setTargetAtTime(AIRS[w][0], t, 1.5);
      this.wind.g.gain.setTargetAtTime(AIRS[w][1], t, 1.5);
      this.sea.gain.setTargetAtTime(AIRS[w][2], t, 1.5);
    }
    const k = clamp(v / 22);
    this.roll.g.gain.setTargetAtTime(k * 0.34, t, 0.18);
    this.roll.f.frequency.setTargetAtTime(110 + k * 260, t, 0.18);
    const q = Math.floor(s / 1.38);
    if (q !== this.beat) {
      this.beat = q;
      if (v > 0.6) this.burst(520 + (q % 4 === 0 ? 160 : 0), 0.8, 0.16 - k * 0.07, 0.17 * (0.4 + k * 0.6) * (q % 4 === 0 ? 1.3 : 1), 1);
    }
    const j = Math.floor(s / 11);
    if (j !== this.joint) {
      this.joint = j;
      if (v > 1) {
        this.burst(190, 2.4, 0.07, 0.5 * (0.4 + k * 0.6));
        window.setTimeout(() => this.on && this.burst(160, 2.4, 0.07, 0.4 * (0.4 + k * 0.6)), clamp(1500 / v, 60, 210));
      }
    }
  }

  /** Two calls on a chime whistle. */
  whistle() {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx;
    const call = (at: number, len: number) => {
      const out = ctx.createGain();
      out.gain.setValueAtTime(0, at);
      out.gain.linearRampToValueAtTime(0.13, at + 0.09);
      out.gain.setValueAtTime(0.13, at + len - 0.2);
      out.gain.exponentialRampToValueAtTime(0.0006, at + len + 0.25);
      out.connect(this.master);
      out.connect(this.wet);
      for (const hz of [311.1, 370, 415.3, 523.3]) {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(hz * 0.93, at);
        o.frequency.exponentialRampToValueAtTime(hz, at + 0.16);
        o.frequency.setValueAtTime(hz, at + len - 0.1);
        o.frequency.exponentialRampToValueAtTime(hz * 0.95, at + len + 0.2);
        o.connect(out);
        o.start(at);
        o.stop(at + len + 0.3);
      }
    };
    call(ctx.currentTime + 0.05, 0.42);
    call(ctx.currentTime + 0.72, 1.25);
  }
}
