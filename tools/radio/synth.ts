// Offline instrument synthesis for the in-car radio (tools/radio/render.ts). Everything is
// generated from code: plucked strings (Karplus-Strong) for guzheng / pipa / yangqin, a bowed
// line for erhu, a breathy line for dizi, FM electric piano, drums, gongs, pads and a reverb.
// No samples, so every rendered track is an original recording owned by the project.

export const SR = 48000;

export interface Stereo {
  L: Float32Array;
  R: Float32Array;
}

export const stereo = (sec: number): Stereo => {
  const n = Math.ceil(sec * SR);
  return { L: new Float32Array(n), R: new Float32Array(n) };
};

/** Seeded PRNG (mulberry32), so every render is reproducible. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rnd = () => number;

export const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Add a mono signal into a stereo bus at `at` seconds, equal-power pan -1..1. */
export function mixIn(dst: Stereo, src: Float32Array, at: number, gain = 1, pan = 0) {
  const o = Math.round(at * SR);
  const a = ((pan + 1) * Math.PI) / 4;
  const gl = Math.cos(a) * gain * Math.SQRT2;
  const gr = Math.sin(a) * gain * Math.SQRT2;
  const n = Math.min(src.length, dst.L.length - o);
  for (let i = Math.max(0, -o); i < n; i++) {
    dst.L[o + i] += src[i] * gl;
    dst.R[o + i] += src[i] * gr;
  }
}

export function mixStereo(dst: Stereo, src: Stereo, at = 0, gain = 1) {
  const o = Math.round(at * SR);
  const n = Math.min(src.L.length, dst.L.length - o);
  for (let i = Math.max(0, -o); i < n; i++) {
    dst.L[o + i] += src.L[i] * gain;
    dst.R[o + i] += src.R[i] * gain;
  }
}

// ---------------------------------------------------------------- filters

export class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0;
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  static make(type: 'lp' | 'hp' | 'bp' | 'peak' | 'hs' | 'ls', f: number, q = 0.707, db = 0) {
    const b = new Biquad();
    const w = (2 * Math.PI * Math.min(f, SR * 0.45)) / SR;
    const cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q), A = Math.pow(10, db / 40);
    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
    else {
      const s = 2 * Math.sqrt(A) * al;
      if (type === 'hs') {
        b0 = A * (A + 1 + (A - 1) * cs + s); b1 = -2 * A * (A - 1 + (A + 1) * cs); b2 = A * (A + 1 + (A - 1) * cs - s);
        a0 = A + 1 - (A - 1) * cs + s; a1 = 2 * (A - 1 - (A + 1) * cs); a2 = A + 1 - (A - 1) * cs - s;
      } else {
        b0 = A * (A + 1 - (A - 1) * cs + s); b1 = 2 * A * (A - 1 - (A + 1) * cs); b2 = A * (A + 1 - (A - 1) * cs - s);
        a0 = A + 1 + (A - 1) * cs + s; a1 = -2 * (A - 1 + (A + 1) * cs); a2 = A + 1 + (A - 1) * cs - s;
      }
    }
    b.b0 = b0 / a0; b.b1 = b1 / a0; b.b2 = b2 / a0; b.a1 = a1 / a0; b.a2 = a2 / a0;
    return b;
  }
  tick(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
  run(buf: Float32Array) {
    for (let i = 0; i < buf.length; i++) buf[i] = this.tick(buf[i]);
    return buf;
  }
}

export const filt = (buf: Float32Array, ...fs: Biquad[]) => {
  fs.forEach((f) => f.run(buf));
  return buf;
};

// ---------------------------------------------------------------- plucked strings

export interface PluckOpts {
  t60?: number; // seconds to decay 60 dB
  bright?: number; // 0..1, excitation and loop brightness
  pick?: number; // pick position 0..0.5 (comb on the excitation)
  hold?: number; // seconds before the note is damped (default: ring out)
  bendTo?: number; // pitch ratio to bend to (guzheng 按音)
  bendAt?: number;
  bendTime?: number;
  vib?: number; // vibrato depth (ratio) after vibAt seconds (揉弦)
  vibAt?: number;
  vibRate?: number;
}

/** Karplus-Strong plucked string with a fractional delay, so bends and vibrato stay in tune. */
export function pluck(f: number, rnd: Rnd, o: PluckOpts = {}): Float32Array {
  const t60 = o.t60 ?? 2.5;
  const hold = o.hold ?? t60;
  const len = Math.ceil((hold + 0.12) * SR);
  const out = new Float32Array(len);
  const minF = f * Math.min(1, o.bendTo ?? 1) * (1 - (o.vib ?? 0));
  const L = Math.ceil(SR / minF) + 8;
  const buf = new Float32Array(L);
  const P0 = SR / f;
  const bright = o.bright ?? 0.5;
  // excitation: noise, one-pole lowpassed by brightness, combed by pick position
  let lp = 0;
  const k = 0.15 + 0.8 * bright;
  const exc = new Float32Array(Math.ceil(P0) + 2);
  for (let i = 0; i < exc.length; i++) {
    lp += k * (rnd() * 2 - 1 - lp);
    exc[i] = lp;
  }
  const pk = Math.max(1, Math.round((o.pick ?? 0.13) * P0));
  let mean = 0;
  for (let i = 0; i < exc.length; i++) mean += exc[i];
  mean /= exc.length;
  for (let i = 0; i < exc.length; i++) buf[i] = (exc[i] - mean) - (i >= pk ? exc[i - pk] - mean : 0) * 0.9;
  let w = Math.ceil(P0);
  const s = 0.5 + 0.42 * bright; // loop filter: 0.5 = dark averaging, 0.92 = bright
  let prev = 0;
  const damp0 = hold * SR;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    let ratio = 1;
    if (o.bendTo && t > (o.bendAt ?? 0)) {
      const u = Math.min(1, (t - (o.bendAt ?? 0)) / (o.bendTime ?? 0.12));
      ratio *= 1 + (o.bendTo - 1) * u * u * (3 - 2 * u);
    }
    if (o.vib && t > (o.vibAt ?? 0.3)) {
      const ramp = Math.min(1, (t - (o.vibAt ?? 0.3)) / 0.3);
      ratio *= 1 + o.vib * ramp * Math.sin(2 * Math.PI * (o.vibRate ?? 5) * t);
    }
    const fn = f * ratio;
    const P = SR / fn - (1 - s); // compensate the loop filter's delay
    const g = Math.pow(0.001, 1 / (fn * (i > damp0 ? 0.08 : t60)));
    let rp = w - P;
    while (rp < 0) rp += L;
    const i0 = Math.floor(rp);
    const fr = rp - i0;
    const a = buf[i0 % L], b = buf[(i0 + 1) % L];
    const d = a + (b - a) * fr;
    const y = g * (s * d + (1 - s) * prev);
    prev = d;
    buf[w % L] = y;
    w++;
    out[i] = d;
  }
  // tiny fade at the very end
  const fe = Math.min(len, 480);
  for (let i = 0; i < fe; i++) out[len - 1 - i] *= i / fe;
  return out;
}

export const guzheng = (f: number, rnd: Rnd, o: PluckOpts = {}) => {
  const x = pluck(f, rnd, { t60: 3.2, bright: 0.62, pick: 0.11, ...o });
  return filt(x, Biquad.make('peak', 260, 1.2, 3), Biquad.make('peak', 2400, 1.5, 2.5), Biquad.make('hp', 70));
};

export const pipa = (f: number, rnd: Rnd, o: PluckOpts = {}) => {
  const x = pluck(f, rnd, { t60: 1.1, bright: 0.85, pick: 0.07, ...o });
  return filt(x, Biquad.make('peak', 900, 1.4, 4), Biquad.make('peak', 3200, 2, 3), Biquad.make('hp', 120));
};

/** Yangqin: two slightly detuned struck strings, bright hammer. */
export const yangqin = (f: number, rnd: Rnd, o: PluckOpts = {}) => {
  const a = pluck(f, rnd, { t60: 1.6, bright: 0.9, pick: 0.05, ...o });
  const b = pluck(f * 1.0025, rnd, { t60: 1.5, bright: 0.85, pick: 0.06, ...o });
  for (let i = 0; i < a.length; i++) a[i] = (a[i] + (b[i] ?? 0)) * 0.6;
  return filt(a, Biquad.make('peak', 1800, 1.2, 3), Biquad.make('hp', 150));
};

// ---------------------------------------------------------------- melodic lines (erhu, dizi, lead)

export interface LineNote {
  t: number; // start, seconds
  d: number; // duration, seconds
  f: number;
  slur?: boolean; // connect from the previous note (no re-articulation)
  amp?: number;
}

function table(h: number[], n = 4096) {
  const t = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    let v = 0;
    for (let k = 0; k < h.length; k++) v += h[k] * Math.sin((2 * Math.PI * (k + 1) * i) / n);
    t[i] = v;
  }
  let m = 0;
  for (let i = 0; i <= n; i++) m = Math.max(m, Math.abs(t[i]));
  for (let i = 0; i <= n; i++) t[i] /= m;
  return t;
}
const ERHU_H = Array.from({ length: 14 }, (_, k) => (k % 2 === 0 ? 1 : 0.7) / Math.pow(k + 1, 0.95));
const DIZI_H = [1, 0.42, 0.2, 0.12, 0.05, 0.03];
const LEAD_H = [1, 0.25, 0.3, 0.05, 0.1];
const BRASS_H = Array.from({ length: 12 }, (_, k) => 1 / (k + 1));
const TABLES = { erhu: table(ERHU_H), dizi: table(DIZI_H), lead: table(LEAD_H), brass: table(BRASS_H) };

export type LineKind = 'erhu' | 'dizi' | 'lead' | 'brass';

/** A continuous expressive line: portamento between slurred notes, delayed vibrato, breath / bow noise. */
export function line(notes: LineNote[], kind: LineKind, total: number, rnd: Rnd): Float32Array {
  const n = Math.ceil(total * SR);
  const out = new Float32Array(n);
  const tab = TABLES[kind];
  const TN = tab.length - 1;
  const cfg = {
    erhu: { att: 0.07, rel: 0.09, glide: 0.05, vib: 0.011, vibRate: 5.6, vibAt: 0.18, noise: 0.05 },
    dizi: { att: 0.035, rel: 0.05, glide: 0.025, vib: 0.006, vibRate: 5.2, vibAt: 0.3, noise: 0.08 },
    lead: { att: 0.02, rel: 0.08, glide: 0.02, vib: 0.004, vibRate: 5, vibAt: 0.35, noise: 0 },
    brass: { att: 0.03, rel: 0.06, glide: 0.01, vib: 0.003, vibRate: 5.5, vibAt: 0.3, noise: 0 },
  }[kind];
  const env = new Float32Array(n);
  const freq = new Float32Array(n);
  // envelope + target frequency per sample
  let fPrev = notes[0]?.f ?? 440;
  for (let j = 0; j < notes.length; j++) {
    const nt = notes[j];
    const next = notes[j + 1];
    const tiedNext = next && next.slur && Math.abs(next.t - (nt.t + nt.d)) < 0.02;
    const s0 = Math.round(nt.t * SR);
    const s1 = Math.min(n, Math.round((nt.t + nt.d) * SR) + (tiedNext ? 0 : Math.round(cfg.rel * SR)));
    const amp = nt.amp ?? 1;
    const fromF = nt.slur ? fPrev : nt.f;
    for (let i = Math.max(0, s0); i < s1; i++) {
      const t = (i - s0) / SR;
      const end = nt.d;
      let e = nt.slur ? 1 : Math.min(1, t / cfg.att);
      if (!tiedNext && t > end) e *= Math.max(0, 1 - (t - end) / cfg.rel);
      // gentle swell on long notes
      e *= 0.88 + 0.12 * Math.min(1, t / Math.max(0.2, end * 0.6));
      env[i] = Math.max(env[i], e * amp);
      const gl = nt.slur ? Math.min(1, t / cfg.glide) : 1;
      let f = fromF + (nt.f - fromF) * (gl * gl * (3 - 2 * gl));
      if (t > cfg.vibAt) f *= 1 + cfg.vib * Math.min(1, (t - cfg.vibAt) / 0.25) * Math.sin(2 * Math.PI * cfg.vibRate * (i / SR));
      freq[i] = f;
    }
    fPrev = nt.f;
  }
  let ph = 0;
  let nlp = 0;
  for (let i = 0; i < n; i++) {
    if (env[i] <= 0) continue;
    ph += freq[i] / SR;
    ph -= Math.floor(ph);
    const x = ph * TN;
    const i0 = x | 0;
    const v = tab[i0] + (tab[i0 + 1] - tab[i0]) * (x - i0);
    nlp += 0.3 * (rnd() * 2 - 1 - nlp);
    out[i] = env[i] * (v * (1 + (kind === 'erhu' ? 0.08 * nlp : 0)) + cfg.noise * nlp);
  }
  if (kind === 'erhu') filt(out, Biquad.make('peak', 720, 1.3, 6), Biquad.make('peak', 1650, 2, 4), Biquad.make('peak', 3100, 2.5, 3), Biquad.make('lp', 7000), Biquad.make('hp', 220));
  if (kind === 'dizi') filt(out, Biquad.make('peak', 3600, 1.2, 5), Biquad.make('lp', 9000), Biquad.make('hp', 300));
  if (kind === 'lead') filt(out, Biquad.make('lp', 3200), Biquad.make('hp', 150));
  if (kind === 'brass') filt(out, Biquad.make('lp', 2600, 1.1), Biquad.make('peak', 1200, 1, 3), Biquad.make('hp', 140));
  return out;
}

// ---------------------------------------------------------------- keys, bass, pads

/** FM electric piano (two-operator, tine ping). */
export function epiano(f: number, dur: number, vel = 0.8): Float32Array {
  const rel = 0.35;
  const n = Math.ceil((dur + rel) * SR);
  const out = new Float32Array(n);
  const dec = 1.2 + 200 / f;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const idx = (1.4 * vel) * Math.exp(-t * 3.5) + 0.2;
    const m = Math.sin(2 * Math.PI * f * t) * idx;
    const tine = Math.sin(2 * Math.PI * f * 14 * t) * 0.12 * vel * Math.exp(-t * 40);
    let a = Math.exp(-t / dec) * Math.min(1, t / 0.002);
    if (t > dur) a *= Math.max(0, 1 - (t - dur) / rel);
    out[i] = (Math.sin(2 * Math.PI * f * t + m) + tine) * a * vel * 0.5;
  }
  return out;
}

export function bass(f: number, dur: number, vel = 0.9, kind: 'round' | 'pluck' = 'round'): Float32Array {
  const rel = 0.08;
  const n = Math.ceil((dur + rel) * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const ph = 2 * Math.PI * f * t;
    let a = Math.min(1, t / 0.004) * (kind === 'pluck' ? 0.55 + 0.45 * Math.exp(-t * 6) : Math.exp(-t * 0.8));
    if (t > dur) a *= Math.max(0, 1 - (t - dur) / rel);
    const v = Math.sin(ph) + 0.25 * Math.sin(2 * ph) + (kind === 'pluck' ? 0.12 * Math.sin(3 * ph) * Math.exp(-t * 8) : 0);
    out[i] = Math.tanh(v * 1.3) * a * vel * 0.6;
  }
  return out;
}

/** Soft string / synth pad: detuned partials, slow attack. */
export function pad(fs: number[], dur: number, vel = 0.5, bright = 0.5): Float32Array {
  const att = Math.min(0.8, dur * 0.3), rel = 0.9;
  const n = Math.ceil((dur + rel) * SR);
  const out = new Float32Array(n);
  const parts: [number, number][] = [];
  for (const f of fs) for (const dt of [-0.004, 0, 0.0045]) for (let k = 1; k <= 6; k++) parts.push([f * k * (1 + dt), (1 / k) * (k > 2 ? bright : 1)]);
  const ph = parts.map(() => Math.random() * 6.28);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let a = Math.min(1, t / att);
    if (t > dur) a *= Math.max(0, 1 - (t - dur) / rel);
    if (a <= 0) continue;
    let v = 0;
    for (let p = 0; p < parts.length; p++) v += Math.sin(2 * Math.PI * parts[p][0] * t + ph[p]) * parts[p][1];
    out[i] = (v / (fs.length * 3)) * a * vel * 0.5;
  }
  return filt(out, Biquad.make('lp', 1800 + 3000 * bright));
}

/** Drawbar organ chord with a little tremolo (getai keyboards). */
export function organ(fs: number[], dur: number, vel = 0.5): Float32Array {
  const rel = 0.05;
  const n = Math.ceil((dur + rel) * SR);
  const out = new Float32Array(n);
  const bars = [[0.5, 0.5], [1, 1], [2, 0.6], [3, 0.4], [4, 0.3], [6, 0.1]];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let a = Math.min(1, t / 0.006) * (1 + 0.08 * Math.sin(2 * Math.PI * 6.2 * t));
    if (t > dur) a *= Math.max(0, 1 - (t - dur) / rel);
    let v = 0;
    for (const f of fs) for (const [m, g] of bars) v += Math.sin(2 * Math.PI * f * m * t) * g;
    out[i] = (v / (fs.length * 2.5)) * a * vel;
  }
  return out;
}

// ---------------------------------------------------------------- percussion

export function kick(vel = 1): Float32Array {
  const n = Math.ceil(0.45 * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 46 + 110 * Math.exp(-t * 28);
    ph += (2 * Math.PI * f) / SR;
    out[i] = Math.tanh(1.6 * Math.sin(ph) * Math.exp(-t * 7)) * vel;
  }
  return out;
}

export function noiseHit(rnd: Rnd, dur: number, decay: number, ...fs: Biquad[]): Float32Array {
  const n = Math.ceil(dur * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = (rnd() * 2 - 1) * Math.exp((-i / SR) * decay);
  return filt(out, ...fs);
}

export function snare(rnd: Rnd, vel = 1): Float32Array {
  const out = noiseHit(rnd, 0.3, 16, Biquad.make('hp', 1200), Biquad.make('peak', 4000, 1, 3));
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    out[i] = (out[i] * 0.7 + Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 30) * 0.6) * vel;
  }
  return out;
}

export function clap(rnd: Rnd, vel = 1): Float32Array {
  const out = noiseHit(rnd, 0.25, 14, Biquad.make('bp', 1500, 1.2));
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const burst = t < 0.03 ? (Math.floor(t / 0.009) % 2 === 0 ? 1 : 0.3) : 1;
    out[i] *= burst * vel * 1.8;
  }
  return out;
}

export const hat = (rnd: Rnd, vel = 1, open = false) => {
  const o = noiseHit(rnd, open ? 0.35 : 0.08, open ? 9 : 55, Biquad.make('hp', 7000), Biquad.make('peak', 10000, 1, 4));
  for (let i = 0; i < o.length; i++) o[i] *= vel * 0.6;
  return o;
};

export function woodblock(f = 1200, vel = 1): Float32Array {
  const n = Math.ceil(0.12 * SR);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 2.7 * t)) * Math.exp(-t * 55) * vel * 0.6;
  }
  return out;
}

/** Small opera gong (小锣): pitch slides upward after the strike. */
export function smallGong(vel = 1): Float32Array {
  const n = Math.ceil(1.6 * SR);
  const out = new Float32Array(n);
  let ph = 0, ph2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 620 + 140 * (1 - Math.exp(-t * 6));
    ph += (2 * Math.PI * f) / SR;
    ph2 += (2 * Math.PI * f * 2.37) / SR;
    out[i] = (Math.sin(ph) + 0.3 * Math.sin(ph2) * Math.exp(-t * 6)) * Math.exp(-t * 2.4) * vel * 0.5;
  }
  return out;
}

/** Big gong / bell: inharmonic partials with a slow bloom. */
export function bigGong(rnd: Rnd, f = 90, vel = 1): Float32Array {
  const n = Math.ceil(4 * SR);
  const out = new Float32Array(n);
  const parts = [1, 1.47, 2.09, 2.56, 3.18, 4.12, 5.3].map((m, k) => [f * m, 1 / (k + 1), 0.6 + k * 0.5, rnd() * 6]);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let v = 0;
    for (const [pf, g, d, p] of parts) v += Math.sin(2 * Math.PI * pf * t * (1 + 0.004 * Math.exp(-t * 2)) + p) * g * Math.exp(-t * d);
    out[i] = v * Math.min(1, t / 0.02) * vel * 0.4;
  }
  return out;
}

export function cymbal(rnd: Rnd, vel = 1, dur = 1.5): Float32Array {
  const o = noiseHit(rnd, dur, 3, Biquad.make('hp', 3500), Biquad.make('peak', 6000, 0.8, 4));
  for (let i = 0; i < o.length; i++) o[i] *= vel * 0.35;
  return o;
}

export function conga(f = 220, vel = 1): Float32Array {
  const n = Math.ceil(0.3 * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * f * (1 + 0.3 * Math.exp(-t * 40))) / SR;
    out[i] = Math.sin(ph) * Math.exp(-t * 14) * vel * 0.7;
  }
  return out;
}

/** Vinyl crackle bed (lo-fi). */
export function crackle(rnd: Rnd, sec: number, amt = 1): Float32Array {
  const n = Math.ceil(sec * SR);
  const out = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    lp += 0.02 * (rnd() * 2 - 1 - lp);
    let v = lp * 0.08;
    if (rnd() < 0.0004) v += (rnd() * 2 - 1) * 0.5;
    out[i] = v * amt;
  }
  return filt(out, Biquad.make('hp', 300), Biquad.make('lp', 6000));
}

// ---------------------------------------------------------------- reverb + master

/** Freeverb-style stereo reverb; returns the wet signal. */
export function reverb(src: Stereo, room = 0.82, damp = 0.35, tail = 3): Stereo {
  const n = src.L.length + Math.ceil(tail * SR);
  const out: Stereo = { L: new Float32Array(n), R: new Float32Array(n) };
  const sc = SR / 44100;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const aps = [556, 441, 341, 225];
  for (const [ch, spread] of [['L', 0], ['R', 23]] as const) {
    const inp = src[ch];
    const o = out[ch];
    const cb = combs.map((c) => ({ b: new Float32Array(Math.round((c + spread) * sc)), i: 0, f: 0 }));
    const ab = aps.map((a) => ({ b: new Float32Array(Math.round((a + spread) * sc)), i: 0 }));
    for (let s = 0; s < n; s++) {
      const x = (s < inp.length ? (src.L[s] + src.R[s]) * 0.5 : 0) * 0.03;
      let y = 0;
      for (const c of cb) {
        const v = c.b[c.i];
        c.f = v * (1 - damp) + c.f * damp;
        c.b[c.i] = x + c.f * room;
        if (++c.i >= c.b.length) c.i = 0;
        y += v;
      }
      for (const a of ab) {
        const v = a.b[a.i];
        a.b[a.i] = y + v * 0.5;
        if (++a.i >= a.b.length) a.i = 0;
        y = v - y;
      }
      o[s] = y;
    }
  }
  return out;
}

/** Highpass, loudness-normalise to a target RMS, soft-limit, fade the ends. */
export function master(s: Stereo, targetDb = -17, fadeIn = 0.02, fadeOut = 1.2): Stereo {
  const hl = Biquad.make('hp', 32), hr = Biquad.make('hp', 32);
  hl.run(s.L); hr.run(s.R);
  let sum = 0;
  for (let i = 0; i < s.L.length; i++) sum += s.L[i] * s.L[i] + s.R[i] * s.R[i];
  const rms = Math.sqrt(sum / (2 * s.L.length)) || 1e-9;
  const g = Math.pow(10, targetDb / 20) / rms;
  const n = s.L.length;
  const fi = fadeIn * SR, fo = fadeOut * SR;
  for (const ch of [s.L, s.R]) {
    for (let i = 0; i < n; i++) {
      let x = ch[i] * g;
      const ax = Math.abs(x);
      if (ax > 0.7) x = Math.sign(x) * (0.7 + 0.19 * Math.tanh((ax - 0.7) / 0.19));
      if (i < fi) x *= i / fi;
      if (n - i < fo) x *= (n - i) / fo;
      ch[i] = x;
    }
  }
  return s;
}

/** Trim trailing near-silence (keep `keep` seconds). */
export function trimTail(s: Stereo, keep = 0.4): Stereo {
  let end = s.L.length - 1;
  while (end > 0 && Math.abs(s.L[end]) < 1e-4 && Math.abs(s.R[end]) < 1e-4) end--;
  const n = Math.min(s.L.length, end + Math.round(keep * SR));
  return { L: s.L.slice(0, n), R: s.R.slice(0, n) };
}

export function wav(s: Stereo): Buffer {
  const n = s.L.length;
  const b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(s.L[i] * 32767))), 44 + i * 4);
    b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(s.R[i] * 32767))), 46 + i * 4);
  }
  return b;
}
