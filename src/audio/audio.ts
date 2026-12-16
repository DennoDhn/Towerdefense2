import { synthesize, SFX_NAMES, type SfxName } from './synth';
import { Music } from './music';

interface PlayOpts { vol?: number; pitch?: number; pan?: number }

const LIMITS: Partial<Record<SfxName, { gap: number; voices: number }>> = {
  mg: { gap: 0.035, voices: 6 },
  gun: { gap: 0.04, voices: 5 },
  twin: { gap: 0.04, voices: 5 },
  hit: { gap: 0.03, voices: 4 },
  death: { gap: 0.03, voices: 6 },
  coin: { gap: 0.05, voices: 3 },
  boom: { gap: 0.05, voices: 5 },
  zap: { gap: 0.05, voices: 4 },
  frost: { gap: 0.08, voices: 3 },
  rocket: { gap: 0.06, voices: 4 },
  mortar: { gap: 0.08, voices: 3 },
  shield: { gap: 0.1, voices: 2 },
  drone: { gap: 0.04, voices: 4 },
  acid: { gap: 0.07, voices: 3 },
  splat: { gap: 0.08, voices: 3 },
  synergy: { gap: 0.15, voices: 2 },
  burrow: { gap: 0.12, voices: 2 },
  warn: { gap: 0.5, voices: 1 },
};

/** Central audio engine: procedurally synthesised SFX + generative music. */
export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private musicBus!: GainNode;
  private buffers = new Map<SfxName, AudioBuffer>();
  private last = new Map<SfxName, number>();
  private active = new Map<SfxName, number>();
  music: Music | null = null;
  sfxVol = 0.8;
  musicVol = 0.55;
  private ready = false;

  /** must be called from a user gesture */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.sfxVol;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVol;
    this.sfx.connect(comp);
    this.musicBus.connect(this.master);
    comp.connect(this.master);
    this.master.connect(ctx.destination);
    this.music = new Music(ctx, this.musicBus);
    // synthesize progressively to avoid a long main-thread stall
    const names = [...SFX_NAMES];
    const step = () => {
      const t0 = performance.now();
      while (names.length && performance.now() - t0 < 12) {
        const n = names.shift()!;
        const data = synthesize(n, ctx.sampleRate);
        const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
        b.getChannelData(0).set(data);
        this.buffers.set(n, b);
      }
      if (names.length) setTimeout(step, 0);
      else this.ready = true;
    };
    step();
    // iOS: resume on visibility
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume();
    });
  }

  setVolumes(sfx: number, music: number) {
    this.sfxVol = sfx;
    this.musicVol = music;
    if (this.ctx) {
      this.sfx.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
      this.musicBus.gain.setTargetAtTime(music, this.ctx.currentTime, 0.05);
    }
  }

  play(name: SfxName, o: PlayOpts = {}) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.sfxVol <= 0) return;
    const b = this.buffers.get(name);
    if (!b) return;
    const now = ctx.currentTime;
    const lim = LIMITS[name];
    if (lim) {
      if (now - (this.last.get(name) ?? -1) < lim.gap) return;
      if ((this.active.get(name) ?? 0) >= lim.voices) return;
    }
    this.last.set(name, now);
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = (o.pitch ?? 1) * (1 + (Math.random() - 0.5) * 0.08);
    const g = ctx.createGain();
    g.gain.value = o.vol ?? 1;
    let node: AudioNode = g;
    if (o.pan !== undefined && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      g.connect(p);
      node = p;
    }
    src.connect(g);
    node.connect(this.sfx);
    this.active.set(name, (this.active.get(name) ?? 0) + 1);
    src.onended = () => this.active.set(name, (this.active.get(name) ?? 1) - 1);
    src.start();
  }

  private loops = new Map<SfxName, { src: AudioBufferSourceNode; gain: GainNode }>();

  /** continuous loops (flamethrower, laser), level 0..1 */
  setLoop(name: 'flame' | 'laser', level: number) {
    const ctx = this.ctx;
    if (!ctx || !this.ready) return;
    let l = this.loops.get(name);
    if (!l) {
      if (level <= 0) return;
      const b = this.buffers.get(name);
      if (!b) return;
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(this.sfx);
      src.start();
      l = { src, gain };
      this.loops.set(name, l);
    }
    l.gain.gain.setTargetAtTime(Math.min(1, level) * (name === 'flame' ? 0.55 : 0.35), ctx.currentTime, 0.08);
  }

  setFlame(level: number) { this.setLoop('flame', level); }

  /** briefly lower the music under big moments */
  duck(amount = 0.5, sec = 1.5) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const g = this.musicBus.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(g.value, ctx.currentTime);
    g.linearRampToValueAtTime(this.musicVol * amount, ctx.currentTime + 0.08);
    g.setTargetAtTime(this.musicVol, ctx.currentTime + sec, 0.6);
  }
}

export const audio = new AudioEngine();
