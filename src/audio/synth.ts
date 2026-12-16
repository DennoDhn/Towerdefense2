/**
 * Offline sample synthesis: every sound effect is generated procedurally into an
 * AudioBuffer once. No audio files are needed – the game stays tiny and offline.
 */

export type SfxName =
  | 'gun' | 'sniper' | 'twin' | 'mg' | 'flame' | 'rocket' | 'boom' | 'bigboom' | 'zap' | 'frost' | 'mortar'
  | 'hit' | 'death' | 'deathbig' | 'coin' | 'build' | 'upgrade' | 'sell' | 'leak' | 'wave' | 'boss' | 'click'
  | 'error' | 'victory' | 'defeat' | 'shield' | 'emp' | 'whistle' | 'rank' | 'waveclear' | 'select' | 'unlock'
  | 'laser' | 'acid' | 'splat' | 'drone' | 'warn' | 'thunder' | 'quake' | 'synergy' | 'burrow' | 'charge' | 'ward' | 'stinger';

type Gen = (sr: number) => Float32Array;

let seed = 12345;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const noise = () => rnd() * 2 - 1;

function buf(sec: number, sr: number) {
  return new Float32Array(Math.ceil(sec * sr));
}

/** simple one-pole lowpass state helper */
class LP {
  y = 0;
  run(x: number, a: number) {
    this.y += a * (x - this.y);
    return this.y;
  }
}
/** state variable filter (bandpass/lowpass/highpass) */
class SVF {
  low = 0;
  band = 0;
  run(x: number, f: number, q: number) {
    // f: 2*sin(pi*fc/sr)
    this.low += f * this.band;
    const high = x - this.low - q * this.band;
    this.band += f * high;
    return { low: this.low, band: this.band, high };
  }
}
const fc = (hz: number, sr: number) => 2 * Math.sin((Math.PI * Math.min(hz, sr / 6)) / sr);

const env = (t: number, a: number, d: number) => (t < a ? t / a : Math.exp(-(t - a) / d));

function normalize(b: Float32Array, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  if (m > 0) for (let i = 0; i < b.length; i++) b[i] *= peak / m;
  // tiny fade out to avoid clicks
  const f = Math.min(200, b.length);
  for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f;
  return b;
}

function addEcho(b: Float32Array, sr: number, delay: number, fb: number, taps = 3) {
  const d = Math.floor(delay * sr);
  for (let t = 1; t <= taps; t++) {
    const g = Math.pow(fb, t);
    for (let i = b.length - 1; i >= d * t; i--) b[i] += b[i - d * t] * g;
  }
}

const softclip = (x: number) => Math.tanh(x);

const GENS: Record<SfxName, Gen> = {
  gun: (sr) => {
    const b = buf(0.32, sr), lp = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const cut = 0.05 + 0.6 * Math.exp(-t / 0.02);
      const n = lp.run(noise(), cut) * env(t, 0.001, 0.05);
      ph += (2 * Math.PI * (140 * Math.exp(-t / 0.03) + 45)) / sr;
      b[i] = softclip(n * 2.2 + Math.sin(ph) * env(t, 0.001, 0.06) * 1.2);
    }
    addEcho(b, sr, 0.07, 0.25, 2);
    return normalize(b, 0.8);
  },
  twin: (sr) => {
    const b = buf(0.22, sr), lp = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const n = lp.run(noise(), 0.05 + 0.7 * Math.exp(-t / 0.015)) * env(t, 0.001, 0.035);
      ph += (2 * Math.PI * (180 * Math.exp(-t / 0.02) + 60)) / sr;
      b[i] = softclip(n * 2 + Math.sin(ph) * env(t, 0.001, 0.04));
    }
    return normalize(b, 0.7);
  },
  sniper: (sr) => {
    const b = buf(0.9, sr), lp = new LP(), svf = new SVF();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const crack = svf.run(noise(), fc(4000, sr), 0.5).high * env(t, 0.0005, 0.012);
      const body = lp.run(noise(), 0.03 + 0.3 * Math.exp(-t / 0.05)) * env(t, 0.002, 0.15);
      ph += (2 * Math.PI * (90 * Math.exp(-t / 0.05) + 35)) / sr;
      b[i] = softclip(crack * 2 + body * 3 + Math.sin(ph) * env(t, 0.001, 0.12) * 1.3);
    }
    addEcho(b, sr, 0.11, 0.3, 3);
    return normalize(b, 0.9);
  },
  mg: (sr) => {
    const b = buf(0.09, sr), svf = new SVF();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const n = svf.run(noise(), fc(2200, sr), 0.7).band * env(t, 0.0005, 0.012);
      ph += (2 * Math.PI * (220 * Math.exp(-t / 0.01) + 70)) / sr;
      b[i] = softclip(n * 3 + Math.sin(ph) * env(t, 0.0005, 0.02) * 0.8);
    }
    return normalize(b, 0.6);
  },
  flame: (sr) => {
    // seamless loop: generate 1.2s and crossfade the tail into the head
    const len = Math.floor(1.0 * sr), xf = Math.floor(0.2 * sr);
    const raw = buf(1.2, sr), lp = new LP(), lp2 = new LP();
    for (let i = 0; i < raw.length; i++) {
      const t = i / sr;
      const mod = 0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 3.3) * Math.sin(t * 2 * Math.PI * 1.7);
      const roar = lp.run(noise(), 0.04 + 0.03 * mod);
      const hiss = lp2.run(noise(), 0.35) - roar;
      const crackle = rnd() < 0.002 ? noise() * 4 : 0;
      raw[i] = roar * 3 + hiss * 0.25 + crackle;
    }
    const b = buf(1.0, sr);
    for (let i = 0; i < len; i++) b[i] = raw[i];
    for (let i = 0; i < xf; i++) {
      const k = i / xf;
      b[i] = raw[i] * k + raw[len + i] * (1 - k);
    }
    let m = 0;
    for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
    for (let i = 0; i < b.length; i++) b[i] *= 0.7 / m;
    return b;
  },
  rocket: (sr) => {
    const b = buf(0.8, sr), svf = new SVF(), lp = new LP();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const f = 600 + 2500 * (t / 0.8);
      const w = svf.run(noise(), fc(f, sr), 0.6).band * env(t, 0.03, 0.25);
      const pop = lp.run(noise(), 0.3) * env(t, 0.001, 0.02);
      b[i] = w * 2 + pop * 2;
    }
    return normalize(b, 0.6);
  },
  boom: (sr) => {
    const b = buf(0.9, sr), lp = new LP(), lp2 = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const n = lp.run(noise(), 0.02 + 0.25 * Math.exp(-t / 0.04)) * env(t, 0.002, 0.2);
      const r = lp2.run(noise(), 0.6) * env(t, 0.001, 0.015);
      ph += (2 * Math.PI * (70 * Math.exp(-t / 0.15) + 30)) / sr;
      b[i] = softclip(n * 4 + r + Math.sin(ph) * env(t, 0.003, 0.18) * 1.5);
    }
    return normalize(b, 0.9);
  },
  bigboom: (sr) => {
    const b = buf(1.8, sr), lp = new LP(), lp2 = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const n = lp.run(noise(), 0.012 + 0.2 * Math.exp(-t / 0.06)) * env(t, 0.003, 0.45);
      const cr = (rnd() < 0.004 * Math.exp(-t / 0.5) ? noise() * 3 : 0);
      const r = lp2.run(noise(), 0.5) * env(t, 0.001, 0.03);
      ph += (2 * Math.PI * (55 * Math.exp(-t / 0.3) + 24)) / sr;
      b[i] = softclip(n * 6 + r * 1.5 + cr + Math.sin(ph) * env(t, 0.004, 0.35) * 2);
    }
    addEcho(b, sr, 0.16, 0.25, 2);
    return normalize(b, 0.95);
  },
  zap: (sr) => {
    const b = buf(0.35, sr), svf = new SVF();
    let ph = 0, f = 90;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      if (i % 300 === 0) f = 60 + rnd() * 160;
      ph += (2 * Math.PI * f) / sr;
      const saw = ((ph / (2 * Math.PI)) % 1) * 2 - 1;
      const buzz = Math.sign(Math.sin(ph * 7.3)) * 0.4 + saw;
      const crack = svf.run(noise(), fc(5000, sr), 0.4).high;
      const e = env(t, 0.001, 0.08) * (0.6 + 0.4 * Math.sin(t * 300));
      b[i] = softclip((buzz * 0.8 + crack * 1.5) * e * 1.5);
    }
    return normalize(b, 0.55);
  },
  frost: (sr) => {
    const b = buf(0.8, sr), svf = new SVF();
    const fr = [2093, 2637, 3136, 4186];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      for (let k = 0; k < fr.length; k++) s += Math.sin(2 * Math.PI * fr[k] * t * (1 + k * 0.002)) * env(t, 0.005 + k * 0.01, 0.12 + k * 0.05);
      const w = svf.run(noise(), fc(1800 - t * 1500, sr), 0.8).band * env(t, 0.02, 0.2);
      b[i] = s * 0.25 + w * 1.2;
    }
    return normalize(b, 0.5);
  },
  mortar: (sr) => {
    const b = buf(0.6, sr), lp = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * (110 * Math.exp(-t / 0.05) + 38)) / sr;
      const n = lp.run(noise(), 0.08) * env(t, 0.002, 0.08);
      b[i] = softclip(Math.sin(ph) * env(t, 0.002, 0.15) * 2 + n * 3);
    }
    addEcho(b, sr, 0.09, 0.3, 2);
    return normalize(b, 0.85);
  },
  hit: (sr) => {
    const b = buf(0.06, sr), svf = new SVF();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      b[i] = svf.run(noise(), fc(3200, sr), 0.3).band * env(t, 0.0005, 0.01) + Math.sin(2 * Math.PI * 1800 * t) * env(t, 0.0005, 0.008) * 0.3;
    }
    return normalize(b, 0.4);
  },
  death: (sr) => {
    const b = buf(0.45, sr), svf = new SVF();
    const parts = [523, 1210, 1830, 2770];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      for (let k = 0; k < parts.length; k++) s += Math.sin(2 * Math.PI * parts[k] * t) * env(t, 0.001, 0.03 + 0.02 * k) / (k + 1);
      const c = svf.run(noise(), fc(1200, sr), 0.6).band * env(t, 0.001, 0.07);
      const rattle = (Math.floor(t * 60) % 2 ? 1 : 0.4) * svf.band * 0;
      b[i] = s * 0.6 + c * 2 + rattle;
    }
    return normalize(b, 0.55);
  },
  deathbig: (sr) => {
    const b = buf(1.2, sr), lp = new LP(), svf = new SVF();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const metal = svf.run(noise(), fc(700 + 400 * Math.sin(t * 20), sr), 0.2).band * env(t, 0.005, 0.25);
      const rumble = lp.run(noise(), 0.02) * env(t, 0.01, 0.4);
      b[i] = softclip(metal * 2 + rumble * 6);
    }
    return normalize(b, 0.9);
  },
  coin: (sr) => {
    const b = buf(0.25, sr);
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const f = t < 0.06 ? 1320 : 1760;
      b[i] = (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 2 * t)) * env(t < 0.06 ? t : t - 0.06, 0.001, 0.06);
    }
    return normalize(b, 0.35);
  },
  build: (sr) => {
    const b = buf(0.6, sr), lp = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * (120 * Math.exp(-t / 0.04) + 50)) / sr;
      let s = Math.sin(ph) * env(t, 0.002, 0.1) * 1.5 + lp.run(noise(), 0.1) * env(t, 0.002, 0.06) * 2;
      for (let k = 0; k < 4; k++) {
        const tk = t - 0.18 - k * 0.07;
        if (tk > 0) s += noise() * env(tk, 0.0005, 0.006) * 0.8 + Math.sin(2 * Math.PI * 2400 * tk) * env(tk, 0.0005, 0.01) * 0.3;
      }
      b[i] = softclip(s);
    }
    return normalize(b, 0.7);
  },
  upgrade: (sr) => {
    const b = buf(0.9, sr);
    const notes = [523, 659, 784, 1047];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      notes.forEach((f, k) => {
        const tk = t - k * 0.07;
        if (tk > 0) {
          const tri = Math.asin(Math.sin(2 * Math.PI * f * tk)) * 0.63;
          s += (tri + 0.3 * Math.sin(2 * Math.PI * f * 2 * tk)) * env(tk, 0.003, 0.18);
        }
      });
      s += Math.sin(2 * Math.PI * 3136 * t) * env(Math.max(0, t - 0.28), 0.002, 0.12) * 0.15 * (t > 0.28 ? 1 : 0);
      b[i] = s;
    }
    return normalize(b, 0.5);
  },
  sell: (sr) => {
    const b = buf(0.5, sr);
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const f = 900 - t * 900;
      let s = Math.sin(2 * Math.PI * f * t) * env(t, 0.002, 0.08) * 0.6;
      for (let k = 0; k < 4; k++) {
        const tk = t - 0.1 - k * 0.06;
        if (tk > 0) s += Math.sin(2 * Math.PI * (1500 + k * 200) * tk) * env(tk, 0.001, 0.05) * 0.4;
      }
      b[i] = s;
    }
    return normalize(b, 0.45);
  },
  leak: (sr) => {
    const b = buf(0.7, sr), lp = new LP();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const f = t < 0.25 ? 440 : 330;
      const sq = Math.sign(Math.sin(2 * Math.PI * f * t));
      const tt = t < 0.25 ? t : t - 0.25;
      b[i] = lp.run(sq, 0.15) * env(tt, 0.005, 0.12);
    }
    return normalize(b, 0.45);
  },
  wave: (sr) => {
    // industrial horn
    const b = buf(1.8, sr), lp = new LP();
    const fr = [73.4, 110, 146.8];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const vib = 1 + Math.sin(t * 2 * Math.PI * 5) * 0.004;
      let s = 0;
      for (const f of fr) s += (((t * f * vib) % 1) * 2 - 1);
      const a = t < 0.15 ? t / 0.15 : t > 1.2 ? Math.max(0, 1 - (t - 1.2) / 0.6) : 1;
      b[i] = softclip(lp.run(s, 0.06 + 0.04 * a) * a * 1.5);
    }
    addEcho(b, sr, 0.23, 0.3, 3);
    return normalize(b, 0.6);
  },
  boss: (sr) => {
    const b = buf(2.4, sr), lp = new LP(), lp2 = new LP();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const f = 55 * (1 - t * 0.15);
      const saw = ((t * f) % 1) * 2 - 1;
      const saw2 = ((t * f * 1.5 * 1.01) % 1) * 2 - 1;
      const growl = lp2.run(noise(), 0.05) * (0.6 + 0.4 * Math.sin(t * 40));
      const a = t < 0.3 ? t / 0.3 : Math.exp(-(t - 0.3) / 0.8);
      b[i] = softclip(lp.run(saw + saw2 * 0.6, 0.05) * 3 * a + growl * 4 * a);
    }
    addEcho(b, sr, 0.3, 0.3, 2);
    return normalize(b, 0.8);
  },
  click: (sr) => {
    const b = buf(0.04, sr);
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      b[i] = Math.sin(2 * Math.PI * 1400 * t) * env(t, 0.0005, 0.008) + noise() * env(t, 0.0002, 0.002) * 0.4;
    }
    return normalize(b, 0.3);
  },
  select: (sr) => {
    const b = buf(0.09, sr);
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      b[i] = Math.sin(2 * Math.PI * (700 + t * 4000) * t) * env(t, 0.001, 0.025);
    }
    return normalize(b, 0.3);
  },
  error: (sr) => {
    const b = buf(0.2, sr), lp = new LP();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      b[i] = lp.run(Math.sign(Math.sin(2 * Math.PI * 140 * t)), 0.2) * env(t, 0.002, 0.08);
    }
    return normalize(b, 0.35);
  },
  victory: (sr) => {
    const b = buf(2.6, sr);
    const seq: [number, number, number][] = [[0, 523, 0.15], [0.15, 659, 0.15], [0.3, 784, 0.15], [0.45, 1047, 0.9], [0.45, 659, 0.9], [0.45, 784, 0.9], [1.1, 880, 0.2], [1.3, 1047, 1.2], [1.3, 784, 1.2], [1.3, 523, 1.2]];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      for (const [st, f, d] of seq) {
        const tk = t - st;
        if (tk > 0) s += (Math.asin(Math.sin(2 * Math.PI * f * tk)) * 0.63 + 0.25 * Math.sin(4 * Math.PI * f * tk)) * env(tk, 0.01, d * 0.5);
      }
      b[i] = s;
    }
    addEcho(b, sr, 0.2, 0.3, 3);
    return normalize(b, 0.55);
  },
  defeat: (sr) => {
    const b = buf(2.6, sr), lp = new LP();
    const seq: [number, number][] = [[0, 392], [0.35, 349], [0.7, 311], [1.05, 233]];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      for (const [st, f] of seq) {
        const tk = t - st;
        if (tk > 0) s += (((tk * f) % 1) * 2 - 1) * env(tk, 0.02, st > 1 ? 0.8 : 0.3);
      }
      b[i] = lp.run(s, 0.08);
    }
    addEcho(b, sr, 0.25, 0.3, 3);
    return normalize(b, 0.5);
  },
  shield: (sr) => {
    const b = buf(0.5, sr), svf = new SVF();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      for (const f of [1800, 2600, 3900, 5200]) s += Math.sin(2 * Math.PI * f * t + Math.sin(t * 90)) * env(t, 0.001, 0.06);
      const c = svf.run(noise(), fc(6000, sr), 0.3).high * env(t, 0.001, 0.05) * (rnd() < 0.3 ? 2 : 0.4);
      b[i] = s * 0.2 + c;
    }
    return normalize(b, 0.45);
  },
  emp: (sr) => {
    const b = buf(1.2, sr), lp = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * (2400 * Math.exp(-t / 0.15) + 40)) / sr;
      const n = lp.run(noise(), 0.05) * env(t, 0.01, 0.3);
      b[i] = softclip(Math.sin(ph) * env(t, 0.002, 0.35) * 1.4 + n * 3);
    }
    addEcho(b, sr, 0.13, 0.35, 3);
    return normalize(b, 0.75);
  },
  whistle: (sr) => {
    const b = buf(1.0, sr);
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * (1900 - t * 1200)) / sr;
      b[i] = Math.sin(ph) * (t < 0.1 ? t / 0.1 : 1) * (1 - t) * 0.6 + noise() * 0.05;
    }
    return normalize(b, 0.35);
  },
  rank: (sr) => {
    const b = buf(0.8, sr);
    const seq: [number, number][] = [[0, 784], [0.1, 988], [0.2, 1175]];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      for (const [st, f] of seq) {
        const tk = t - st;
        if (tk > 0) s += Math.sign(Math.sin(2 * Math.PI * f * tk)) * 0.3 * env(tk, 0.003, st > 0.15 ? 0.25 : 0.06);
      }
      b[i] = s;
    }
    return normalize(b, 0.35);
  },
  waveclear: (sr) => {
    const b = buf(1.2, sr);
    const seq: [number, number][] = [[0, 659], [0.12, 784], [0.24, 988], [0.24, 1319]];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      for (const [st, f] of seq) {
        const tk = t - st;
        if (tk > 0) s += (Math.asin(Math.sin(2 * Math.PI * f * tk)) * 0.63) * env(tk, 0.005, st > 0.2 ? 0.35 : 0.08);
      }
      b[i] = s;
    }
    addEcho(b, sr, 0.18, 0.3, 2);
    return normalize(b, 0.45);
  },
  laser: (sr) => {
    // seamless humming beam loop: detuned saws through a resonant filter + crackle
    const len = Math.floor(1.0 * sr), xf = Math.floor(0.2 * sr);
    const raw = buf(1.2, sr), svf = new SVF();
    let p1 = 0, p2 = 0, p3 = 0;
    for (let i = 0; i < raw.length; i++) {
      const t = i / sr;
      p1 += 110 / sr; p2 += 110.7 / sr; p3 += 220.4 / sr;
      const saw = (p1 % 1) * 2 - 1 + (p2 % 1) * 2 - 1 + ((p3 % 1) * 2 - 1) * 0.5;
      const f = svf.run(saw, fc(900 + Math.sin(t * 2 * Math.PI * 5) * 300, sr), 0.25).band;
      const crack = rnd() < 0.002 ? noise() * 2 : 0;
      raw[i] = f * 0.8 + crack * 0.4 + Math.sin(2 * Math.PI * 1760 * t) * 0.04;
    }
    const b = buf(1.0, sr);
    for (let i = 0; i < len; i++) b[i] = raw[i];
    for (let i = 0; i < xf; i++) { const k = i / xf; b[i] = raw[i] * k + raw[len + i] * (1 - k); }
    let m = 0;
    for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
    for (let i = 0; i < b.length; i++) b[i] *= 0.5 / m;
    return b;
  },
  acid: (sr) => {
    // wet pneumatic "plop"
    const b = buf(0.35, sr), lp = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * (380 * Math.exp(-t / 0.04) + 120)) / sr;
      const n = lp.run(noise(), 0.08) * env(t, 0.002, 0.04);
      b[i] = softclip(Math.sin(ph) * env(t, 0.003, 0.06) * 1.4 + n * 2);
    }
    return normalize(b, 0.55);
  },
  splat: (sr) => {
    // sizzling splash
    const b = buf(0.7, sr), svf = new SVF(), lp = new LP();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const hiss = svf.run(noise(), fc(5000, sr), 0.6).high * env(t, 0.01, 0.25) * (0.6 + 0.4 * Math.sin(t * 300));
      const plop = lp.run(noise(), 0.04) * env(t, 0.001, 0.03) * 4;
      b[i] = hiss * 0.8 + plop;
    }
    return normalize(b, 0.4);
  },
  drone: (sr) => {
    // tiny rotary gun burst
    const b = buf(0.07, sr), svf = new SVF();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      b[i] = svf.run(noise(), fc(3200, sr), 0.6).band * env(t, 0.0005, 0.01) * 3;
    }
    return normalize(b, 0.4);
  },
  warn: (sr) => {
    // industrial two-tone klaxon
    const b = buf(0.9, sr), lp = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const f = (Math.floor(t / 0.22) % 2 ? 392 : 523);
      ph += (2 * Math.PI * f) / sr;
      const sq = Math.sign(Math.sin(ph)) * 0.6 + Math.sin(ph * 2) * 0.3;
      b[i] = lp.run(sq, 0.25) * (t < 0.02 ? t / 0.02 : 1) * Math.max(0, 1 - t / 0.9);
    }
    addEcho(b, sr, 0.15, 0.3, 2);
    return normalize(b, 0.5);
  },
  thunder: (sr) => {
    const b = buf(2.2, sr), lp = new LP(), lp2 = new LP(), svf = new SVF();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const crack = svf.run(noise(), fc(3000, sr), 0.4).high * env(t, 0.001, 0.05);
      const rumble = lp2.run(lp.run(noise(), 0.02), 0.05) * env(t, 0.05, 0.7) * (1 + 0.5 * Math.sin(t * 13));
      b[i] = softclip(crack * 2 + rumble * 14);
    }
    return normalize(b, 0.9);
  },
  quake: (sr) => {
    const b = buf(1.6, sr), lp = new LP(), lp2 = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * (38 + Math.sin(t * 20) * 6)) / sr;
      const r = lp2.run(lp.run(noise(), 0.03), 0.08) * 10;
      b[i] = softclip((Math.sin(ph) * 1.2 + r) * env(t, 0.04, 0.5));
    }
    return normalize(b, 0.95);
  },
  synergy: (sr) => {
    const b = buf(0.6, sr);
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      for (const [f, st] of [[880, 0], [1320, 0.04], [1760, 0.08]] as [number, number][]) {
        const tk = t - st;
        if (tk > 0) s += Math.sin(2 * Math.PI * f * tk + Math.sin(2 * Math.PI * f * 2 * tk) * 0.6) * env(tk, 0.002, 0.18);
      }
      b[i] = s * 0.4;
    }
    addEcho(b, sr, 0.09, 0.3, 2);
    return normalize(b, 0.35);
  },
  burrow: (sr) => {
    const b = buf(0.5, sr), lp = new LP();
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const grit = lp.run(noise(), 0.15) * (rnd() < 0.08 ? 3 : 1);
      b[i] = grit * env(t, 0.02, 0.15);
    }
    return normalize(b, 0.45);
  },
  charge: (sr) => {
    // diesel roar ramping up
    const b = buf(1.1, sr), lp = new LP();
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      const f = 45 + t * 70;
      ph += (2 * Math.PI * f) / sr;
      const saw = ((ph / (2 * Math.PI)) % 1) * 2 - 1;
      b[i] = softclip(lp.run(saw + noise() * 0.3, 0.12) * 2.5) * env(t, 0.1, 0.5);
    }
    return normalize(b, 0.75);
  },
  ward: (sr) => {
    const b = buf(0.9, sr);
    let ph = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * (300 + t * 900)) / sr;
      b[i] = (Math.sin(ph) + Math.sin(ph * 1.5) * 0.4) * env(t, 0.05, 0.3);
    }
    addEcho(b, sr, 0.12, 0.35, 3);
    return normalize(b, 0.45);
  },
  stinger: (sr) => {
    // ominous brass-like swell for boss arrival (detuned saws + sub)
    const b = buf(2.6, sr), lp = new LP();
    const fs = [55, 82.4, 110, 116.5];
    const ph = fs.map(() => 0);
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      fs.forEach((f, k) => { ph[k] += f / sr; s += ((ph[k] % 1) * 2 - 1) * (k === 3 ? 0.5 : 1); });
      const cut = 0.01 + 0.12 * Math.min(1, t / 1.2);
      b[i] = softclip(lp.run(s, cut) * 2) * (t < 1.4 ? t / 1.4 : Math.exp(-(t - 1.4) / 0.5));
    }
    addEcho(b, sr, 0.25, 0.35, 3);
    return normalize(b, 0.85);
  },
  unlock: (sr) => {
    const b = buf(1.4, sr);
    const seq: [number, number][] = [[0, 392], [0.1, 523], [0.2, 659], [0.3, 784], [0.45, 1047]];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      let s = 0;
      for (const [st, f] of seq) {
        const tk = t - st;
        if (tk > 0) s += (Math.asin(Math.sin(2 * Math.PI * f * tk)) * 0.63 + 0.2 * Math.sin(6 * Math.PI * f * tk)) * env(tk, 0.005, st > 0.4 ? 0.5 : 0.1);
      }
      b[i] = s;
    }
    addEcho(b, sr, 0.2, 0.3, 3);
    return normalize(b, 0.5);
  },
};

export function synthesize(name: SfxName, sr: number): Float32Array {
  seed = 12345 + name.length * 977;
  return GENS[name](sr);
}

export const SFX_NAMES = Object.keys(GENS) as SfxName[];
