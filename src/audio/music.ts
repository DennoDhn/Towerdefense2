/**
 * Generative, layered music. A small step sequencer schedules notes ahead of time
 * on the Web Audio clock. Layers fade in/out depending on game intensity
 * (menu / building / wave / boss) so the score reacts to what happens.
 */

type Layer = 'pad' | 'bass' | 'drums' | 'arp' | 'drone';
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

const PROG_A = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]];
const PROG_B = [[0, 3, 7], [5, 8, 12], [-4, 0, 3], [7, 11, 14]];
const PROG_MENU = [[0, 3, 7, 10], [-4, 0, 3, 7], [-7, -3, 0, 5], [-2, 2, 5, 9]];

const BASS = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
const BASS_ALT = [1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0];
const KICK = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
const KICK2 = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0];

const LEVELS: Record<string, Record<Layer, number>> = {
  menu: { pad: 0.55, bass: 0.0, drums: 0.12, arp: 0.3, drone: 0 },
  build: { pad: 0.5, bass: 0.25, drums: 0.15, arp: 0.18, drone: 0 },
  wave: { pad: 0.32, bass: 0.6, drums: 0.65, arp: 0.32, drone: 0 },
  boss: { pad: 0.38, bass: 0.7, drums: 0.8, arp: 0.42, drone: 0.35 },
  silent: { pad: 0, bass: 0, drums: 0, arp: 0, drone: 0 },
};

export class Music {
  private ctx: AudioContext;
  private layers: Record<Layer, GainNode>;
  private padFilter: BiquadFilterNode;
  private delay: DelayNode;
  private noise: AudioBuffer;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private bar = 0;
  root = 50;
  tempo = 100;
  style: 'menu' | 'battle' = 'menu';
  mood: keyof typeof LEVELS = 'menu';
  private droneOsc: OscillatorNode[] = [];

  constructor(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    const mk = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(out);
      return g;
    };
    this.layers = { pad: mk(), bass: mk(), drums: mk(), arp: mk(), drone: mk() };
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 1100;
    this.padFilter.Q.value = 0.7;
    this.padFilter.connect(this.layers.pad);
    // arp delay
    this.delay = ctx.createDelay(1);
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const dl = ctx.createBiquadFilter();
    dl.type = 'lowpass';
    dl.frequency.value = 2400;
    this.delay.connect(dl);
    dl.connect(fb);
    fb.connect(this.delay);
    dl.connect(this.layers.arp);
    // noise buffer for drums
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
  }

  setTheme(root: number, tempo: number, style: 'menu' | 'battle') {
    this.root = root;
    this.tempo = tempo;
    this.style = style;
    this.delay.delayTime.value = (60 / tempo) * 0.75;
    this.setDrone();
  }

  setMood(m: keyof typeof LEVELS) {
    if (m === this.mood) return;
    this.mood = m;
    const lv = LEVELS[m];
    const t = this.ctx.currentTime;
    for (const k of Object.keys(this.layers) as Layer[]) this.layers[k].gain.setTargetAtTime(lv[k] * 0.5, t, m === 'boss' ? 0.4 : 1.2);
    this.setDrone();
  }

  private setDrone() {
    for (const o of this.droneOsc) try { o.stop(); } catch { /* already stopped */ }
    this.droneOsc = [];
    if (this.mood !== 'boss') return;
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 300;
    f.connect(this.layers.drone);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.25;
    const lg = ctx.createGain();
    lg.gain.value = 180;
    lfo.connect(lg);
    lg.connect(f.frequency);
    lfo.start();
    this.droneOsc.push(lfo);
    for (const det of [-8, 0, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(this.root - 24);
      o.detune.value = det;
      o.connect(f);
      o.start();
      this.droneOsc.push(o);
    }
  }

  start() {
    if (this.timer !== null) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.bar = 0;
    const lv = LEVELS[this.mood];
    for (const k of Object.keys(this.layers) as Layer[]) this.layers[k].gain.setTargetAtTime(lv[k] * 0.5, this.ctx.currentTime, 1);
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    const spb = 60 / this.tempo / 4; // seconds per 16th
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      this.playStep(this.step, this.nextTime, spb);
      // light swing on off-16ths
      this.nextTime += spb * (this.step % 2 === 0 ? 1.08 : 0.92);
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar++;
    }
  }

  private chord(): number[] {
    if (this.style === 'menu') return PROG_MENU[this.bar % 4];
    const prog = this.mood === 'boss' || Math.floor(this.bar / 4) % 2 === 1 ? PROG_B : PROG_A;
    return prog[this.bar % 4];
  }

  private playStep(s: number, t: number, spb: number) {
    const ch = this.chord();
    const L = LEVELS[this.mood];
    // pad: once per bar
    if (s === 0 && L.pad > 0) this.pad(ch, t, spb * 16);
    if (this.style === 'battle') {
      const pat = this.mood === 'boss' || this.bar % 4 === 3 ? BASS_ALT : BASS;
      if (pat[s] && L.bass > 0) this.bass(this.root - 12 + ch[0] + (s === 13 && this.bar % 2 ? 7 : 0), t, spb * 1.6);
      if (L.drums > 0.2) {
        const kp = this.mood === 'boss' ? KICK2 : KICK;
        if (kp[s]) this.kick(t);
        if (s === 4 || s === 12) this.snare(t);
        if (s === 14 && this.bar % 2 === 1) this.anvil(t);
      }
      if (s % 2 === 0 || this.mood === 'boss') this.hat(t, s % 4 === 2 ? 0.5 : 0.25);
      if (L.arp > 0) {
        const notes = [...ch, ch[0] + 12, ch[1] + 12];
        const idx = [0, 1, 2, 3, 4, 3, 2, 1][s % 8];
        if (this.mood !== 'build' || s % 2 === 0) this.pluck(this.root + 12 + notes[idx], t, 0.18);
      }
    } else {
      if (s % 4 === 2) this.hat(t, 0.15);
      if (s % 2 === 0) {
        const notes = [...ch, ch[0] + 12];
        const idx = [0, 2, 1, 3, 4, 3, 2, 1][(s / 2) % 8];
        if ((this.bar + s) % 3 !== 0) this.pluck(this.root + 12 + notes[idx], t, 0.35);
      }
    }
  }

  private pad(ch: number[], t: number, dur: number) {
    const ctx = this.ctx;
    for (const n of ch) {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(this.root + n);
        o.detune.value = det;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.06, t + dur * 0.3);
        g.gain.linearRampToValueAtTime(0.045, t + dur * 0.8);
        g.gain.linearRampToValueAtTime(0, t + dur * 1.05);
        o.connect(g);
        g.connect(this.padFilter);
        o.start(t);
        o.stop(t + dur * 1.1);
      }
    }
  }

  private bass(m: number, t: number, dur: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = mtof(m);
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = mtof(m - 12);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(140, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(this.layers.bass);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  private kick(t: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g);
    g.connect(this.layers.drums);
    o.start(t);
    o.stop(t + 0.4);
  }

  private snare(t: number) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    n.connect(f);
    f.connect(g);
    g.connect(this.layers.drums);
    n.start(t, Math.random() * 0.5);
    n.stop(t + 0.2);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.35, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g2);
    g2.connect(this.layers.drums);
    o.start(t);
    o.stop(t + 0.12);
  }

  private hat(t: number, v: number) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(v * 0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    n.connect(f);
    f.connect(g);
    g.connect(this.layers.drums);
    n.start(t, Math.random() * 0.5);
    n.stop(t + 0.06);
  }

  /** metallic anvil hit – the industrial signature of the soundtrack */
  private anvil(t: number) {
    const ctx = this.ctx;
    for (const [f, d] of [[523, 0.4], [1307, 0.25], [2117, 0.15]] as [number, number][]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g);
      g.connect(this.layers.drums);
      o.start(t);
      o.stop(t + d);
    }
  }

  private pluck(m: number, t: number, dur: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = mtof(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.layers.arp);
    g.connect(this.delay);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
}
