/**
 * Generative, arranged music. A step sequencer schedules notes ahead of time on the
 * Web Audio clock. On top of that sits a tiny "arranger": the score moves through
 * sections (intro · verse · chorus · breakdown · lift) of 8 bars, picks from several
 * chord progressions, varies a per-map lead motif, plays drum fills into every new
 * section and modulates for the lift. Layers fade with the game's mood
 * (menu / build / wave / tension / boss) and a continuous intensity value, so a
 * long session never sounds like a short loop.
 */

type Layer = 'pad' | 'bass' | 'drums' | 'arp' | 'drone' | 'lead';
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// natural minor progressions (semitones from the root)
const PROGS = [
  [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], // i VI III VII
  [[0, 3, 7], [5, 8, 12], [-4, 0, 3], [7, 11, 14]], // i iv VI V
  [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]], // i VII VI V  (andalusian)
  [[0, 3, 7], [3, 7, 10], [5, 8, 12], [-4, 0, 3]], // i III iv VI
  [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]], // i i VI VII
];
// boss: phrygian / diminished colour, heavier
const BOSS_PROGS = [
  [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-1, 2, 6]],
  [[0, 3, 7], [1, 5, 8], [-2, 1, 5], [-1, 3, 6]],
  [[0, 3, 6], [1, 5, 8], [3, 6, 10], [1, 5, 8]],
];
const PROG_MENU = [
  [[0, 3, 7, 10], [-4, 0, 3, 7], [-7, -3, 0, 5], [-2, 2, 5, 9]],
  [[0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 9], [-4, 0, 3, 7]],
];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

const BASS_PATS = [
  [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
  [1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0],
  [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1],
  [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];
const KICK = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
const KICK2 = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0];
const FOUR = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const ARPS = [
  [0, 1, 2, 3, 4, 3, 2, 1],
  [0, 2, 1, 3, 2, 4, 3, 1],
  [0, 0, 2, 0, 3, 0, 2, 1],
  [4, 3, 2, 1, 2, 3, 0, 1],
];

const LEVELS: Record<string, Record<Layer, number>> = {
  menu: { pad: 0.55, bass: 0.0, drums: 0.12, arp: 0.3, drone: 0, lead: 0.12 },
  build: { pad: 0.5, bass: 0.25, drums: 0.15, arp: 0.18, drone: 0, lead: 0.1 },
  wave: { pad: 0.32, bass: 0.6, drums: 0.65, arp: 0.32, drone: 0, lead: 0.3 },
  tension: { pad: 0.42, bass: 0.36, drums: 0.4, arp: 0.08, drone: 0.18, lead: 0 },
  boss: { pad: 0.38, bass: 0.72, drums: 0.82, arp: 0.36, drone: 0.32, lead: 0.42 },
  silent: { pad: 0, bass: 0, drums: 0, arp: 0, drone: 0, lead: 0 },
};

type Section = 'intro' | 'verse' | 'chorus' | 'break' | 'lift';
interface Note { at: number; deg: number; len: number }

export class Music {
  private ctx: AudioContext;
  private layers: Record<Layer, GainNode>;
  private padFilter: BiquadFilterNode;
  private leadFilter: BiquadFilterNode;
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
  // arranger state
  private seed = 1;
  private section: Section = 'intro';
  private secBar = 0;
  private secLen = 4;
  private prog = PROGS[0];
  private bassPat = BASS_PATS[0];
  private arp = ARPS[0];
  private transpose = 0;
  private motif: Note[] = [];
  private intensity = 0;

  constructor(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    const mk = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(out);
      return g;
    };
    this.layers = { pad: mk(), bass: mk(), drums: mk(), arp: mk(), drone: mk(), lead: mk() };
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 1100;
    this.padFilter.Q.value = 0.7;
    this.padFilter.connect(this.layers.pad);
    this.leadFilter = ctx.createBiquadFilter();
    this.leadFilter.type = 'lowpass';
    this.leadFilter.frequency.value = 1800;
    this.leadFilter.Q.value = 2;
    this.leadFilter.connect(this.layers.lead);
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
    this.leadFilter.connect(this.delay);
    // noise buffer for drums
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
    this.motif = this.makeMotif();
  }

  private rnd() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  private pick<T>(a: T[]): T { return a[Math.floor(this.rnd() * a.length)]; }

  setTheme(root: number, tempo: number, style: 'menu' | 'battle') {
    this.root = root;
    this.tempo = tempo;
    this.style = style;
    this.seed = (root * 7919 + tempo * 104729 + (style === 'menu' ? 17 : 0)) >>> 0 || 1;
    this.delay.delayTime.value = (60 / tempo) * 0.75;
    this.motif = this.makeMotif();
    this.section = 'intro';
    this.secBar = 0;
    this.secLen = 4;
    this.transpose = 0;
    this.prog = style === 'menu' ? this.pick(PROG_MENU) : this.pick(PROGS);
    this.setDrone();
  }

  /** 0..1: how much is going on (enemies on screen, boss hp, low integrity) */
  setIntensity(x: number) {
    const v = Math.max(0, Math.min(1, x));
    if (Math.abs(v - this.intensity) < 0.04) return;
    this.intensity = v;
    const t = this.ctx.currentTime;
    this.padFilter.frequency.setTargetAtTime(900 + v * 1600, t, 1.5);
    this.leadFilter.frequency.setTargetAtTime(1400 + v * 2200, t, 1.5);
  }

  setMood(m: keyof typeof LEVELS) {
    if (m === this.mood) return;
    const prev = this.mood;
    this.mood = m;
    const lv = LEVELS[m];
    const t = this.ctx.currentTime;
    for (const k of Object.keys(this.layers) as Layer[]) this.layers[k].gain.setTargetAtTime(lv[k] * 0.5, t, m === 'boss' ? 0.4 : 1.2);
    // a mood change starts a fresh section on the next bar so the music answers the game
    if ((m === 'boss' || m === 'wave') && prev !== m) { this.secBar = this.secLen; }
    this.setDrone();
  }

  private makeMotif(): Note[] {
    // 2 bars of 16ths: a call (bar 1) and a varied answer (bar 2)
    const out: Note[] = [];
    const rhythms = [[0, 3, 6, 8, 11, 14], [0, 2, 4, 7, 10, 12], [0, 4, 6, 8, 12], [0, 3, 4, 8, 10, 11, 14]];
    const r = this.pick(rhythms);
    let deg = this.pick([0, 2, 4]);
    for (let i = 0; i < r.length; i++) {
      const len = (r[i + 1] ?? 16) - r[i];
      out.push({ at: r[i], deg, len });
      deg = Math.max(-2, Math.min(9, deg + this.pick([-2, -1, -1, 1, 1, 2, 3])));
    }
    const answer = out.map((n, i) => ({ at: n.at + 16, deg: i === out.length - 1 ? 0 : n.deg + (i % 2 ? -1 : 1), len: n.len }));
    return [...out, ...answer];
  }

  private nextSection() {
    const s = this.section;
    const boss = this.mood === 'boss';
    let next: Section;
    if (this.style === 'menu') next = s === 'verse' ? 'chorus' : 'verse';
    else if (boss) next = s === 'chorus' ? (this.rnd() < 0.5 ? 'break' : 'lift') : 'chorus';
    else if (s === 'intro') next = 'verse';
    else if (s === 'verse') next = this.rnd() < 0.7 ? 'chorus' : 'break';
    else if (s === 'chorus') next = this.rnd() < 0.35 ? 'lift' : this.rnd() < 0.5 ? 'break' : 'verse';
    else if (s === 'break') next = 'chorus';
    else next = 'verse';
    this.section = next;
    this.secBar = 0;
    this.secLen = next === 'break' ? 4 : 8;
    this.transpose = next === 'lift' ? 2 : 0;
    if (this.style === 'menu') this.prog = this.pick(PROG_MENU);
    else this.prog = boss ? this.pick(BOSS_PROGS) : next === 'verse' || this.rnd() < 0.4 ? this.pick(PROGS) : this.prog;
    this.bassPat = boss ? this.pick([BASS_PATS[1], BASS_PATS[2]]) : next === 'break' ? BASS_PATS[3] : this.pick(BASS_PATS.slice(0, 3));
    this.arp = this.pick(ARPS);
    // the motif mutates slowly so it stays recognisable
    if (this.motif.length && this.rnd() < 0.4) {
      const i = Math.floor(this.rnd() * this.motif.length);
      this.motif[i] = { ...this.motif[i], deg: this.motif[i].deg + this.pick([-2, -1, 1, 2]) };
    }
  }

  private setDrone() {
    for (const o of this.droneOsc) try { o.stop(); } catch { /* already stopped */ }
    this.droneOsc = [];
    if (this.mood !== 'boss' && this.mood !== 'tension') return;
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = this.mood === 'tension' ? 220 : 300;
    f.connect(this.layers.drone);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = this.mood === 'tension' ? (this.tempo / 60) * 2 : 0.25;
    const lg = ctx.createGain();
    lg.gain.value = this.mood === 'tension' ? 140 : 180;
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
    const spb = 60 / (this.tempo * (this.mood === 'boss' ? 1.08 : 1)) / 4; // seconds per 16th; bosses push the tempo
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      if (this.step === 0) {
        if (this.secBar >= this.secLen) this.nextSection();
      }
      this.playStep(this.step, this.nextTime, spb);
      // light swing on off-16ths
      this.nextTime += spb * (this.step % 2 === 0 ? 1.08 : 0.92);
      this.step = (this.step + 1) % 16;
      if (this.step === 0) { this.bar++; this.secBar++; }
    }
  }

  private chord(): number[] {
    return this.prog[this.secBar % 4].map((n) => n + this.transpose);
  }

  private playStep(s: number, t: number, spb: number) {
    const ch = this.chord();
    const L = LEVELS[this.mood];
    const sec = this.section;
    const lastBar = this.secBar === this.secLen - 1;
    // pad: once per bar
    if (s === 0 && L.pad > 0) this.pad(ch, t, spb * 16);
    if (this.style !== 'battle') {
      if (s % 4 === 2) this.hat(t, 0.15);
      if (s % 2 === 0) {
        const notes = [...ch, ch[0] + 12];
        const idx = this.arp[(s / 2) % 8] % notes.length;
        if ((this.bar + s) % 3 !== 0) this.pluck(this.root + 12 + notes[idx], t, 0.35);
      }
      if (sec === 'chorus') this.playLead(s, t, spb, 0);
      return;
    }
    if (this.mood === 'tension') {
      // pulsing octave bass, four-on-the-floor heartbeat, toms building up, riser every 4 bars
      if (s % 2 === 0) this.bass(this.root - 12 + ch[0] + (s % 4 === 2 ? 12 : 0), t, spb * 1.2);
      if (FOUR[s]) this.kick(t, 0.6);
      if (this.secBar % 4 === 3 && s >= 8 && s % 2 === 0) this.tom(t, 0.3 + (s - 8) * 0.05, 140 - s * 4);
      if (this.secBar % 4 === 0 && s === 0) this.riser(t, spb * 64);
      if (s % 4 === 2) this.hat(t, 0.25);
      return;
    }
    const breakdown = sec === 'break' || sec === 'intro';
    if (this.bassPat[s] && L.bass > 0 && !(sec === 'intro' && this.secBar < 2)) {
      this.bass(this.root - 12 + ch[0] + (s === 13 && this.bar % 2 ? 7 : 0), t, spb * 1.6);
    }
    if (L.drums > 0.2) {
      if (lastBar && s >= 12 && sec !== 'intro') {
        // fill into the next section
        this.snare(t, 0.3 + (s - 12) * 0.12);
        if (s === 15) this.tom(t, 0.5, 90);
      } else if (!breakdown) {
        const kp = this.mood === 'boss' || sec === 'lift' ? KICK2 : KICK;
        if (kp[s]) this.kick(t);
        if (s === 4 || s === 12) this.snare(t);
        if (s === 14 && this.bar % 2 === 1) this.anvil(t);
        if (s === 0 && this.secBar === 0 && sec === 'chorus') this.crash(t);
      } else if (s === 0 || s === 8) {
        this.kick(t, 0.5);
      }
    }
    const hatDense = this.mood === 'boss' || this.intensity > 0.6 || sec === 'lift';
    if (!breakdown && (s % 2 === 0 || hatDense)) this.hat(t, s % 4 === 2 ? 0.5 : 0.25);
    if (L.arp > 0) {
      const notes = [...ch, ch[0] + 12, ch[1] + 12];
      const idx = this.arp[s % 8] % notes.length;
      if (breakdown ? s % 4 === 0 : this.mood !== 'build' || s % 2 === 0) this.pluck(this.root + 12 + notes[idx], t, breakdown ? 0.4 : 0.18);
    }
    if (sec === 'chorus' || sec === 'lift' || this.mood === 'boss') this.playLead(s, t, spb, this.mood === 'boss' ? -12 : 0);
  }

  private playLead(s: number, t: number, spb: number, oct: number) {
    if (LEVELS[this.mood].lead <= 0) return;
    const pos = (this.secBar % 2) * 16 + s;
    for (const n of this.motif) {
      if (n.at !== pos) continue;
      const octs = Math.floor(n.deg / 7);
      const d = ((n.deg % 7) + 7) % 7;
      const m = this.root + 12 + oct + this.transpose + MINOR[d] + octs * 12;
      this.lead(m, t, Math.min(4, n.len) * spb * 0.95);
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

  /** brassy lead: two detuned saws + a square an octave down, filter envelope */
  private lead(m: number, t: number, dur: number) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.03);
    g.gain.setTargetAtTime(0.06, t + 0.06, 0.1);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.06);
    g.connect(this.leadFilter);
    for (const [type, det, mul] of [['sawtooth', -6, 1], ['sawtooth', 6, 1], ['square', 0, 0.5]] as [OscillatorType, number, number][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = mtof(m) * mul;
      o.detune.value = det;
      // slight vibrato on long notes
      if (dur > 0.3) {
        const v = ctx.createOscillator();
        v.frequency.value = 5.5;
        const vg = ctx.createGain();
        vg.gain.setValueAtTime(0, t);
        vg.gain.linearRampToValueAtTime(9, t + dur);
        v.connect(vg);
        vg.connect(o.detune);
        v.start(t);
        v.stop(t + dur + 0.3);
      }
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.3);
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
    f.frequency.setValueAtTime(700 + this.intensity * 600, t);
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

  private kick(t: number, v = 0.9) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g);
    g.connect(this.layers.drums);
    o.start(t);
    o.stop(t + 0.4);
  }

  private tom(t: number, v: number, f0: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f0 * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(f0, t + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g);
    g.connect(this.layers.drums);
    o.start(t);
    o.stop(t + 0.32);
  }

  private snare(t: number, v = 0.5) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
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
    g2.gain.setValueAtTime(v * 0.7, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g2);
    g2.connect(this.layers.drums);
    o.start(t);
    o.stop(t + 0.12);
  }

  private crash(t: number) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 4500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    n.connect(f);
    f.connect(g);
    g.connect(this.layers.drums);
    n.start(t, Math.random() * 0.3);
    n.stop(t + 1.2);
  }

  /** filtered noise sweep that builds towards the next section */
  private riser(t: number, dur: number) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 4;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(5000, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + dur * 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f);
    f.connect(g);
    g.connect(this.layers.drums);
    n.start(t);
    n.stop(t + dur);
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
