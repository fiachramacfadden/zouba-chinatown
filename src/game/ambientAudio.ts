// Procedural ambient soundscape for Chinatown. Everything here is synthesised live with
// WebAudio (no samples): a traffic bed, Maxwell Food Centre's hawker chatter and wok noise,
// the Buddha Tooth temple's bell and chant drone, and a car engine that follows speed.
//
// Layers crossfade on distance from the player (read from window.__zb). Ambience ducks under
// the voice: while recording, while grading, and while any TTS / Gemini audio is playing.
// M toggles mute. Cheap on CPU: ~25 always-on nodes, short-lived one-shots, a 10 Hz tick.

import { gameEvents } from './gameEvents';
import { MAXWELL_CENTER_X, MAXWELL_CENTER_Z } from './chinatownGps';

/** Buddha Tooth Relic Temple footprint centre, world XZ (heroes in public/data/chinatown_real.json). */
const TEMPLE_X = 32.4;
const TEMPLE_Z = 56.2;

const LS_MUTED = 'zb-ambient-muted';
const LS_VOL = 'zb-ambient-volume';

type Zb = {
  playerPos?: { x: number; z: number };
  activeVehicle?: { vehicleState?: { speed: number } } | null;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
/** 1 at or inside `inner`, 0 at or beyond `outer`, smooth in between. */
const falloff = (d: number, inner: number, outer: number) => {
  const t = Math.min(1, Math.max(0, (outer - d) / (outer - inner)));
  return t * t * (3 - 2 * t);
};

function makeNoise(ctx: AudioContext, seconds: number, kind: 'white' | 'pink' | 'brown'): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else if (kind === 'pink') {
      // Paul Kellet's refined pink filter
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  // Remove the end-to-start jump so the loop is seamless.
  const drift = d[n - 1] - d[0];
  for (let i = 0; i < n; i++) d[i] -= (drift * i) / (n - 1);
  return buf;
}

type Voice = { osc: OscillatorNode; bp: BiquadFilterNode; phrase: GainNode; next: number; on: boolean };

class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private duckGain!: GainNode;
  private cityBus!: GainNode;
  private cityMuffle!: BiquadFilterNode;
  private maxBus!: GainNode;
  private templeBus!: GainNode;
  private carBus!: GainNode;
  /** Engine voice (see buildEngine): two detuned harmonic oscillators at the engine-cycle frequency, a load-driven
   *  shaper and low-pass, fixed exhaust resonances, and combustion noise pulsed at the firing rate. */
  private engA!: OscillatorNode;
  private engB!: OscillatorNode;
  private engFire!: OscillatorNode;
  private engDrive!: GainNode;
  private engLP!: BiquadFilterNode;
  private engGain!: GainNode;
  private engRasp!: GainNode;
  private engRaspBp!: BiquadFilterNode;
  private engRaspDepth!: GainNode;
  private engVoice = '';
  private engWaves = new Map<string, PeriodicWave>();
  private engFrameAt = 0;
  private windGain!: GainNode;
  private windBp!: BiquadFilterNode;
  private hissGain!: GainNode;
  private lastBump = 0;
  private lastBrake = 0;
  private roadGain!: GainNode;
  /** Tyre squeal (band-passed noise + a whine) and its level, driven by the car model's skid. */
  private squealGain!: GainNode;
  private squealBp!: BiquadFilterNode;
  private lastImpactAt = 0;
  private lastCrashAt = 0;
  /** Metal scraping along another car or a wall (looped, level driven every frame while in contact). */
  private scrapeGain: GainNode | null = null;
  private scrapeBp: BiquadFilterNode | null = null;
  private scrapeLevel = 0;
  private chantOsc: OscillatorNode[] = [];
  private noise: Record<'white' | 'pink' | 'brown', AudioBuffer> | null = null;
  private voices: Voice[] = [];
  private timer = 0;
  private timers = { horn: 0, beep: 0, passby: 0, wok: 0, sizzle: 0, clink: 0, bell: 0, chant: 0 };
  private weights = { maxwell: 0, temple: 0, driving: false };
  /** inside a walk-in interior (src/interiors): the street is muffled; cafés and kopitiams get a murmur */
  private indoor: 'kopitiam' | 'shop' | 'cafe' | null = null;
  private lastSpeed = 0;
  private muted = false;
  private volume = 0.45;
  private recording = false;
  private grading = false;
  private speechSafety = 0;
  private mediaPlaying = 0;
  private bufferVoiceUntil = 0;
  private listeners = new Set<(muted: boolean) => void>();
  private offEvents: (() => void) | null = null;

  constructor() {
    try {
      this.muted = localStorage.getItem(LS_MUTED) === '1';
      const v = parseFloat(localStorage.getItem(LS_VOL) ?? '');
      if (Number.isFinite(v)) this.volume = Math.min(1, Math.max(0, v));
    } catch {
      /* storage blocked */
    }
  }

  get started() {
    return this.ctx !== null;
  }

  /** Create and resume the AudioContext. Call from a user gesture (the title screen's start). */
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
      return;
    }
    try {
      this.ctx = new AudioContext({ latencyHint: 'playback' });
    } catch {
      return;
    }
    const ctx = this.ctx;
    ctx.resume().catch(() => undefined);
    this.noise = { white: makeNoise(ctx, 5, 'white'), pink: makeNoise(ctx, 7, 'pink'), brown: makeNoise(ctx, 6, 'brown') };

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp);
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, ctx.currentTime + 0.1, 1.2); // gentle fade-in
    this.duckGain = ctx.createGain();
    this.duckGain.connect(this.master);

    this.buildCity();
    this.buildMaxwell();
    this.buildTemple();
    this.buildCar();
    this.installDuckHooks();

    const t = ctx.currentTime;
    this.timers = { horn: t + rand(4, 9), beep: t + rand(6, 14), passby: t + rand(1, 4), wok: t + 1, sizzle: t + 2, clink: t + 0.5, bell: t + rand(3, 8), chant: t };
    this.timer = window.setInterval(this.tick, 100);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('keydown', this.onKey);
  }

  dispose() {
    window.clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('keydown', this.onKey);
    this.offEvents?.();
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }

  /** Hook for src/interiors: the room the player just walked into (null when back outside). */
  setIndoor(kind: 'kopitiam' | 'shop' | 'cafe' | null) {
    this.indoor = kind;
  }

  isMuted() {
    return this.muted;
  }

  setMuted(m: boolean) {
    this.muted = m;
    try {
      localStorage.setItem(LS_MUTED, m ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.15);
    this.listeners.forEach((l) => l(m));
  }

  toggleMute() {
    this.setMuted(!this.muted);
    gameEvents.emit({
      type: 'notify',
      title: this.muted ? 'Ambience muted' : 'Ambience on',
      body: this.muted ? 'Press M to bring the street back.' : 'Press M to mute the street sounds.',
      hanzi: this.muted ? '静音 jìngyīn' : '声音 shēngyīn',
    });
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    try {
      localStorage.setItem(LS_VOL, String(this.volume));
    } catch {
      /* ignore */
    }
    if (this.ctx && !this.muted) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.15);
  }

  onMuteChange(l: (muted: boolean) => void) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /** A voice is playing or being recorded (TTS, Gemini audio, the mic): music should duck under it. */
  voiceActive() {
    return this.duckTarget() < 0.6 || (typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking);
  }

  /** Debug snapshot for headless checks. */
  debug() {
    return { state: this.ctx?.state, muted: this.muted, volume: this.volume, duck: this.duckTarget(), ...this.weights };
  }

  // ---------------------------------------------------------------- graph helpers

  private loop(kind: 'white' | 'pink' | 'brown') {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise![kind];
    src.loop = true;
    src.start(0, Math.random() * src.buffer.duration);
    return src;
  }

  private filter(type: BiquadFilterType, freq: number, q = 0.707) {
    const f = this.ctx!.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  private gain(v: number) {
    const g = this.ctx!.createGain();
    g.gain.value = v;
    return g;
  }

  /** Sine LFO added onto an AudioParam: param = base + depth * sin(2π·rate·t). */
  private lfo(param: AudioParam, rate: number, depth: number) {
    const o = this.ctx!.createOscillator();
    o.frequency.value = rate;
    const g = this.gain(depth);
    o.connect(g).connect(param);
    o.start(this.ctx!.currentTime + Math.random());
    return o;
  }

  // ---------------------------------------------------------------- layers

  private buildCity() {
    this.cityMuffle = this.filter('lowpass', 16000);
    this.cityBus = this.gain(0.9);
    this.cityBus.connect(this.cityMuffle).connect(this.duckGain);

    // Traffic rumble: brown noise, low-passed, with slow swells as traffic comes and goes.
    const rumble = this.gain(0.55);
    this.loop('brown').connect(this.filter('lowpass', 320)).connect(rumble).connect(this.cityBus);
    this.lfo(rumble.gain, 0.045, 0.22);
    // Tyre hiss / city air: band-limited pink noise, quieter.
    const hiss = this.gain(0.05);
    this.loop('pink').connect(this.filter('bandpass', 950, 0.55)).connect(hiss).connect(this.cityBus);
    this.lfo(hiss.gain, 0.09, 0.025);
  }

  private buildMaxwell() {
    const ctx = this.ctx!;
    this.maxBus = this.gain(0);
    this.maxBus.connect(this.duckGain);

    // Crowd murmur: one pink source split into three voice-band filters, each breathing on its own.
    const pink = this.loop('pink');
    const bands: [number, number, number, number][] = [
      [260, 1.3, 0.26, 0.17],
      [620, 1.7, 0.2, 0.23],
      [1450, 2.2, 0.09, 0.31],
    ];
    for (const [f, q, base, rate] of bands) {
      const g = this.gain(base);
      pink.connect(this.filter('bandpass', f, q)).connect(g).connect(this.maxBus);
      this.lfo(g.gain, rate, base * 0.35);
    }

    // Babble: a few "talkers" — buzzy sources through moving vowel formants, gated into phrases
    // with syllable-rate wobble and gliding pitch (tones!). Mixed low so it reads as chatter.
    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = rand(110, 230);
      const bp = this.filter('bandpass', rand(500, 1100), 3.5);
      const syl = this.gain(0.5);
      this.lfo(syl.gain, rand(3.2, 5.4), 0.5);
      const phrase = this.gain(0);
      osc.connect(bp).connect(syl).connect(phrase).connect(this.maxBus);
      osc.start();
      this.voices.push({ osc, bp, phrase, next: ctx.currentTime + rand(0, 2), on: false });
    }

    // Ceiling fans: a soft low whoosh with blade-pass pulsing.
    const fan = this.gain(0.07);
    this.loop('brown').connect(this.filter('bandpass', 340, 0.8)).connect(fan).connect(this.maxBus);
    this.lfo(fan.gain, 1.7, 0.03);
  }

  private buildTemple() {
    const ctx = this.ctx!;
    this.templeBus = this.gain(0);
    this.templeBus.connect(this.duckGain);

    // Chant-like drone: two slightly detuned buzzes through "o"/"m" formants, slow breathing.
    const breath = this.gain(0.045);
    const f1 = this.filter('bandpass', 430, 5);
    const f2 = this.filter('bandpass', 780, 6);
    const f2g = this.gain(0.45);
    for (const det of [0, 0.7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 98 + det;
      o.connect(f1);
      o.connect(f2);
      o.start();
      this.chantOsc.push(o);
    }
    f1.connect(breath);
    f2.connect(f2g).connect(breath);
    breath.connect(this.templeBus);
    this.lfo(breath.gain, 0.11, 0.025);
    this.lfo(f1.frequency, 0.07, 110); // o ↔ m
    // Sub hum an octave down.
    const hum = ctx.createOscillator();
    hum.frequency.value = 49;
    hum.connect(this.gain(0.035)).connect(this.templeBus);
    hum.start();
    this.chantOsc.push(hum);
  }

  private buildCar() {
    const ctx = this.ctx!;
    this.carBus = this.gain(0);
    this.carBus.connect(this.duckGain);
    this.buildEngine();
    // Road noise under the cabin.
    this.roadGain = this.gain(0);
    this.loop('brown').connect(this.filter('lowpass', 180)).connect(this.roadGain).connect(this.carBus);
    // Wind round the body at speed, and the hiss of tyres on a wet road.
    this.windGain = this.gain(0);
    this.windBp = this.filter('bandpass', 600, 0.5);
    this.loop('pink').connect(this.windBp).connect(this.windGain).connect(this.carBus);
    this.hissGain = this.gain(0);
    this.loop('white').connect(this.filter('highpass', 3200, 0.6)).connect(this.hissGain).connect(this.carBus);
    // Tyre squeal: two narrow noise bands plus a wavering whine.
    this.squealGain = this.gain(0);
    this.squealBp = this.filter('bandpass', 1050, 9);
    const sq = this.loop('white');
    sq.connect(this.squealBp).connect(this.squealGain);
    sq.connect(this.filter('bandpass', 2100, 14)).connect(this.gain(0.5)).connect(this.squealGain);
    const whine = ctx.createOscillator();
    whine.type = 'triangle';
    whine.frequency.value = 880;
    this.lfo(whine.frequency, 7, 35);
    whine.connect(this.gain(0.025)).connect(this.squealGain);
    whine.start();
    this.squealGain.connect(this.carBus);
    // Metal on metal: two resonant noise bands, the upper one wandering (grinding), plus a low judder.
    this.scrapeGain = this.gain(0);
    this.scrapeBp = this.filter('bandpass', 2300, 3.5);
    const sc = this.loop('white');
    sc.connect(this.scrapeBp).connect(this.scrapeGain);
    sc.connect(this.filter('bandpass', 820, 2.2)).connect(this.gain(0.7)).connect(this.scrapeGain);
    this.loop('brown').connect(this.filter('lowpass', 160)).connect(this.gain(0.9)).connect(this.scrapeGain);
    this.lfo(this.scrapeBp.frequency, 11, 650);
    this.scrapeGain.connect(this.carBus);
  }

  /** Sliding contact with another car or a wall: 0 (none) .. 1 (hard scrape at speed). */
  setScrape(level: number) {
    const ctx = this.ctx;
    if (!ctx || !this.scrapeGain) return;
    const l = Math.max(0, Math.min(1, level));
    if (Math.abs(l - this.scrapeLevel) < 0.02) return;
    this.scrapeLevel = l;
    this.scrapeGain.gain.setTargetAtTime(l * 0.3, ctx.currentTime, l > 0 ? 0.03 : 0.09);
    this.scrapeBp?.frequency.setTargetAtTime(1700 + 1400 * l, ctx.currentTime, 0.05);
  }

  /**
   * A crash, layered by how hard it was (dv: the car's change of speed, closing: the closing speed, m/s):
   * a sub-bass body hit, crumpling sheet metal (a cluster of short resonant noise grains), the clang of
   * panels ringing, and breaking glass (a hiss plus scattered tinkles) when windows or lamps went.
   * `onFoot` routes it to the street mix (heard while walking) instead of the car's.
   */
  crash(dv: number, closing: number, glass: number, pan = 0, onFoot = false, dist = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.noise) return;
    const now = performance.now();
    if (now - this.lastCrashAt < 90) return;
    this.lastCrashAt = now;
    this.lastImpactAt = now;
    const t = ctx.currentTime + 0.005;
    const k = Math.min(1, Math.max(dv / 13, closing / 24));
    const far = 1 / (1 + dist * 0.06);
    const out = onFoot ? this.cityBus : this.carBus;
    const amp = far * (onFoot ? 1.6 : 1);
    // body hit
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(70 + 60 * k, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.3 + 0.2 * k);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime((0.3 + 0.65 * k) * amp, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4 + 0.3 * k);
    o.connect(g).connect(this.oneShotOut(out, pan));
    o.start(t);
    o.stop(t + 0.75 + 0.3 * k);
    // the slam: broadband, darker for soft hits
    this.noiseBurst(out, t, 'lowpass', 900 + 3200 * k, 0.7, (0.14 + 0.5 * k) * amp, 0.003, 0.2 + 0.35 * k, pan);
    // crumpling metal: grains spread over the first few hundred ms
    const grains = Math.round(4 + 14 * k);
    for (let i = 0; i < grains; i++) {
      const at = t + Math.pow(Math.random(), 1.6) * (0.08 + 0.32 * k);
      this.noiseBurst(out, at, 'bandpass', rand(350, 2600), rand(2, 7), (0.05 + 0.22 * k) * rand(0.4, 1) * amp, 0.002, rand(0.025, 0.09), pan + rand(-0.15, 0.15));
    }
    // panels ringing (inharmonic, like a struck car door)
    if (k > 0.15) this.partials(out, t + 0.01, rand(150, 260), [1, 2.32, 4.25, 6.8], [0.5 + 0.5 * k, 0.35 + 0.3 * k, 0.22, 0.12], (0.03 + 0.08 * k) * amp, pan);
    if (k > 0.55) this.partials(out, t + 0.06, rand(380, 620), [1, 1.71, 3.1], [0.3, 0.2, 0.1], 0.04 * k * amp, -pan);
    // glass: a bright hiss and a scatter of shards landing
    if (glass > 0) {
      const gk = Math.min(1, glass / 80);
      this.noiseBurst(out, t + 0.01, 'highpass', 4200, 0.8, (0.05 + 0.16 * gk) * amp, 0.002, 0.25 + 0.3 * gk, pan);
      const n = Math.round(4 + 14 * gk);
      for (let i = 0; i < n; i++) {
        const at = t + 0.03 + Math.random() * (0.25 + 0.6 * gk);
        const p = ctx.createOscillator();
        const pg = ctx.createGain();
        p.type = 'sine';
        p.frequency.value = rand(3200, 8200);
        pg.gain.setValueAtTime(0.0001, at);
        pg.gain.exponentialRampToValueAtTime(rand(0.012, 0.035) * amp, at + 0.002);
        pg.gain.exponentialRampToValueAtTime(0.0001, at + rand(0.04, 0.14));
        p.connect(pg).connect(this.oneShotOut(out, pan + rand(-0.3, 0.3)));
        p.start(at);
        p.stop(at + 0.2);
      }
    }
  }

  /** A vehicle explodes `dist` m away: a deep boom, a roar of fire, debris crackle. Heard everywhere. */
  explosion(dist = 0, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.noise) return;
    const t = ctx.currentTime + 0.005;
    const amp = 1 / (1 + dist * 0.04);
    const out = this.duckGain;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(62, t);
    o.frequency.exponentialRampToValueAtTime(22, t + 1.4);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9 * amp, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    o.connect(g).connect(this.oneShotOut(out, pan));
    o.start(t);
    o.stop(t + 1.9);
    this.noiseBurst(out, t, 'lowpass', 2400, 0.6, 0.7 * amp, 0.004, 0.5, pan);
    this.noiseBurst(out, t + 0.02, 'lowpass', 380, 0.9, 0.55 * amp, 0.05, 2.6, pan);
    for (let i = 0; i < 26; i++) {
      const at = t + 0.1 + Math.pow(Math.random(), 1.4) * 1.8;
      this.noiseBurst(out, at, 'bandpass', rand(900, 4200), rand(3, 8), rand(0.02, 0.07) * amp, 0.001, rand(0.015, 0.05), pan + rand(-0.4, 0.4));
    }
  }

  /** The car that was hit leans on its horn. */
  victimHorn(long = false, dist = 6) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.25;
    const amp = 1.6 / (1 + dist * 0.08);
    const lp = this.filter('lowpass', 1800);
    const g = this.gain(0);
    lp.connect(g).connect(this.oneShotOut(this.cityBus, rand(-0.5, 0.5)));
    const base = rand(390, 450);
    const blasts = long ? [[0, 1.4]] : [[0, 0.22], [0.32, 0.6]];
    for (const [at0, len] of blasts) {
      for (const r of [1, 1.26]) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = base * r;
        o.connect(lp);
        o.start(t + at0);
        o.stop(t + at0 + len);
      }
      g.gain.setValueAtTime(0, t + at0);
      g.gain.linearRampToValueAtTime(0.05 * amp, t + at0 + 0.02);
      g.gain.setValueAtTime(0.05 * amp, t + at0 + len - 0.03);
      g.gain.linearRampToValueAtTime(0, t + at0 + len);
    }
  }

  /** A collision: a body thump scaled by the closing speed, with a metal scrape on glancing hits. */
  impact(strength: number, slide = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.noise) return;
    const now = performance.now();
    if (now - this.lastImpactAt < 120) return;
    this.lastImpactAt = now;
    const t = ctx.currentTime + 0.01;
    const k = Math.min(1, strength / 12);
    if (strength > 1) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(95 + 40 * k, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25 + 0.5 * k, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(this.carBus);
      o.start(t);
      o.stop(t + 0.32);
      this.noiseBurst(this.carBus, t, 'lowpass', 700 + 1600 * k, 0.8, 0.12 + 0.4 * k, 0.004, 0.18 + 0.25 * k, 0);
      if (k > 0.45) this.noiseBurst(this.carBus, t + 0.02, 'bandpass', 3200, 2, 0.08 * k, 0.005, 0.35, 0.2); // glass / trim rattle
    }
    if (slide > 6) this.noiseBurst(this.carBus, t, 'bandpass', 2600, 3, Math.min(0.12, slide * 0.008), 0.02, 0.4, 0);
  }

  // ---------------------------------------------------------------- one-shots

  private oneShotOut(bus: AudioNode, pan: number) {
    const p = this.ctx!.createStereoPanner();
    p.pan.value = pan;
    p.connect(bus);
    return p;
  }

  private partials(bus: AudioNode, t: number, f0: number, ratios: number[], decays: number[], amp: number, pan: number) {
    const ctx = this.ctx!;
    const out = this.oneShotOut(bus, pan);
    ratios.forEach((r, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = f0 * r;
      const g = ctx.createGain();
      const a = amp / (1 + i * 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(a, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decays[i]);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + decays[i] + 0.05);
    });
  }

  private noiseBurst(bus: AudioNode, t: number, type: BiquadFilterType, freq: number, q: number, peak: number, attack: number, dur: number, pan: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!.white;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(this.filter(type, freq, q)).connect(g).connect(this.oneShotOut(bus, pan));
    src.start(t, Math.random() * 3);
    src.stop(t + dur + 0.05);
    return g;
  }

  private horn(t: number) {
    const ctx = this.ctx!;
    const pan = rand(-0.8, 0.8);
    const out = this.oneShotOut(this.cityBus, pan);
    const lp = this.filter('lowpass', rand(1200, 2200));
    const g = this.gain(0);
    lp.connect(g).connect(out);
    const base = rand(380, 460);
    const toots = Math.random() < 0.35 ? 2 : 1;
    let at = t;
    for (let k = 0; k < toots; k++) {
      const len = toots > 1 ? rand(0.12, 0.2) : rand(0.25, 0.55);
      for (const r of [1, 1.26]) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = base * r;
        o.connect(lp);
        o.start(at);
        o.stop(at + len);
      }
      const amp = rand(0.025, 0.05);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(amp, at + 0.02);
      g.gain.setValueAtTime(amp, at + len - 0.03);
      g.gain.linearRampToValueAtTime(0, at + len);
      at += len + 0.09;
    }
  }

  /** Singapore green-man crossing: a run of quick pips, then a faster run. */
  private crossingBeep(t: number) {
    const ctx = this.ctx!;
    const out = this.oneShotOut(this.cityBus, rand(-0.6, 0.6));
    const bp = this.filter('bandpass', 2400, 4);
    bp.connect(out);
    const n = Math.floor(rand(14, 24));
    for (let i = 0; i < n; i++) {
      const at = t + i * (i > n * 0.6 ? 0.09 : 0.16);
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = 1200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.02, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
      o.connect(g).connect(bp);
      o.start(at);
      o.stop(at + 0.06);
    }
  }

  /** A car or scooter passing: band-passed noise swelling and panning across. */
  private passBy(t: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!.pink;
    const dur = rand(2.2, 4);
    const bp = this.filter('bandpass', 300, 1.2);
    bp.frequency.setValueAtTime(260, t);
    bp.frequency.linearRampToValueAtTime(rand(700, 1100), t + dur * 0.5);
    bp.frequency.linearRampToValueAtTime(240, t + dur);
    const g = ctx.createGain();
    const peak = rand(0.08, 0.2);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner();
    const dir = Math.random() < 0.5 ? -1 : 1;
    p.pan.setValueAtTime(-0.8 * dir, t);
    p.pan.linearRampToValueAtTime(0.8 * dir, t + dur);
    src.connect(bp).connect(g).connect(p).connect(this.cityBus);
    src.start(t, Math.random() * 3);
    src.stop(t + dur + 0.05);
  }

  private wokClang(t: number) {
    const pan = rand(-0.7, 0.7);
    const f0 = rand(360, 540);
    const hits = Math.random() < 0.5 ? 1 : Math.floor(rand(2, 4));
    for (let k = 0; k < hits; k++) {
      const at = t + k * rand(0.16, 0.3);
      this.partials(this.maxBus, at, f0 * rand(0.97, 1.03), [1, 2.32, 4.25, 6.63], [0.7, 0.5, 0.3, 0.18], rand(0.05, 0.09), pan);
      this.noiseBurst(this.maxBus, at, 'highpass', 3000, 0.7, 0.04, 0.002, 0.05, pan);
    }
    // spatula scrape after the toss
    if (Math.random() < 0.6) {
      for (let k = 0; k < 3; k++) this.noiseBurst(this.maxBus, t + 0.5 + k * 0.22, 'bandpass', rand(2200, 3200), 3, 0.05, 0.03, 0.18, pan);
    }
  }

  private sizzle(t: number) {
    const dur = rand(1.4, 3.2);
    const pan = rand(-0.7, 0.7);
    const g = this.noiseBurst(this.maxBus, t, 'highpass', rand(3500, 5000), 0.6, rand(0.07, 0.12), 0.05, dur, pan);
    g.gain.setTargetAtTime(0.03, t + 0.25, dur / 3);
  }

  private clink(t: number) {
    const pan = rand(-0.8, 0.8);
    const n = Math.random() < 0.4 ? Math.floor(rand(2, 4)) : 1;
    for (let k = 0; k < n; k++) {
      const at = t + k * rand(0.07, 0.2);
      this.partials(this.maxBus, at, rand(1700, 2700), [1, 1.52, 2.73], [0.22, 0.14, 0.09], rand(0.02, 0.045), pan);
    }
  }

  /** Temple bell: inharmonic bell partials, long decay on the low ones. */
  private bell(t: number) {
    const f0 = pick([146.8, 130.8, 164.8]);
    this.partials(this.templeBus, t, f0, [0.5, 1, 1.183, 1.506, 2, 2.514, 2.662, 3.011], [7, 6, 4.5, 3.5, 3, 2, 1.8, 1.4], 0.12, rand(-0.3, 0.3));
    this.noiseBurst(this.templeBus, t, 'bandpass', 900, 1.5, 0.05, 0.002, 0.08, 0);
  }

  // ---------------------------------------------------------------- per-tick mix

  private duckTarget() {
    const ttsPlaying =
      this.mediaPlaying > 0 ||
      (this.ctx ? performance.now() < this.bufferVoiceUntil : false) ||
      (typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking);
    if (this.recording) return 0.12;
    if (ttsPlaying) return 0.25;
    if (this.grading) return 0.55;
    return 1;
  }

  private tick = () => {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const zb = (window as unknown as { __zb?: Zb }).__zb;
    const p = zb?.playerPos;
    const speedRaw = zb?.activeVehicle?.vehicleState?.speed;
    const driving = typeof speedRaw === 'number';
    const room = this.indoor;
    const wM = Math.max(p ? falloff(Math.hypot(p.x - MAXWELL_CENTER_X, p.z - MAXWELL_CENTER_Z), 20, 60) : 0, room === 'kopitiam' ? 0.45 : room === 'cafe' ? 0.3 : 0);
    const wT = p ? falloff(Math.hypot(p.x - TEMPLE_X, p.z - TEMPLE_Z), 24, 68) : 0;
    this.weights = { maxwell: wM, temple: wT, driving };

    const cabin = driving ? 0.45 : 1;
    this.cityBus.gain.setTargetAtTime((0.9 - 0.45 * wM) * (driving ? 0.7 : 1) * (room ? 0.5 : 1), t, 0.4);
    this.cityMuffle.frequency.setTargetAtTime(driving ? 1400 : room ? 700 : 16000 - 14500 * wM, t, 0.4);
    this.maxBus.gain.setTargetAtTime(wM * cabin, t, 0.4);
    this.templeBus.gain.setTargetAtTime(wT * cabin, t, 0.6);
    this.carBus.gain.setTargetAtTime(driving ? 1 : 0, t, driving ? 0.25 : 0.12);

    const duck = this.duckTarget();
    this.duckGain.gain.setTargetAtTime(duck, t, duck < this.duckGain.gain.value ? 0.06 : 0.5);

    if (driving) this.updateEngine(Math.abs(speedRaw!), t);
    else this.lastSpeed = 0;

    // City one-shots
    if (t > this.timers.horn) {
      this.horn(t + 0.05);
      this.timers.horn = t + rand(7, 20);
    }
    if (t > this.timers.beep) {
      if (wM < 0.7) this.crossingBeep(t + 0.05);
      this.timers.beep = t + rand(18, 34);
    }
    if (t > this.timers.passby) {
      this.passBy(t + 0.05);
      this.timers.passby = t + rand(3.5, 10);
    }

    // Maxwell: skip the one-shots and phrase scheduling entirely when far away.
    if (wM > 0.03) {
      if (t > this.timers.wok && !room) {
        this.wokClang(t + 0.05);
        this.timers.wok = t + rand(2.2, 6);
      }
      if (t > this.timers.sizzle && !room) {
        this.sizzle(t + 0.05);
        this.timers.sizzle = t + rand(3.5, 8);
      }
      if (t > this.timers.clink) {
        this.clink(t + 0.05);
        this.timers.clink = t + rand(0.8, 2.8);
      }
      for (const v of this.voices) {
        if (t < v.next) continue;
        v.on = !v.on;
        if (v.on) {
          const dur = rand(0.8, 2.6);
          const f = rand(105, 240);
          v.osc.frequency.setValueAtTime(f, t);
          v.osc.frequency.linearRampToValueAtTime(f * rand(0.78, 1.28), t + dur);
          v.bp.frequency.setTargetAtTime(rand(450, 1200), t, 0.15);
          v.phrase.gain.setTargetAtTime(rand(0.012, 0.03), t, 0.05);
          v.next = t + dur;
        } else {
          v.phrase.gain.setTargetAtTime(0, t, 0.08);
          v.next = t + rand(0.3, 2.2);
        }
      }
    }

    if (wT > 0.03) {
      if (t > this.timers.bell) {
        this.bell(t + 0.05);
        this.timers.bell = t + rand(11, 24);
      }
      if (t > this.timers.chant) {
        // two-note chant: step between the tonic and a fourth below/above now and then
        const f = pick([98, 98, 110, 87.3]);
        this.chantOsc[0].frequency.setTargetAtTime(f, t, 0.4);
        this.chantOsc[1].frequency.setTargetAtTime(f + 0.7, t, 0.4);
        this.timers.chant = t + rand(3, 7);
      }
    }
  };

  /**
   * The engine voice. A real engine is a pulse train at the firing rate with energy at every multiple of
   * the engine-cycle frequency (half crank speed); which multiples are strong is what makes a four sound
   * like a four and a diesel six like a bus. So: two slightly detuned oscillators at the cycle frequency
   * with a per-engine harmonic recipe (fixed random phases, so it is a growl and not a buzz), pushed through
   * a soft clipper and a low-pass that both open with load, then through fixed exhaust resonances (they stay
   * put while the pitch moves, as a pipe does), plus combustion rasp: noise gated at the firing rate.
   */
  private buildEngine() {
    const ctx = this.ctx!;
    this.engA = ctx.createOscillator();
    this.engB = ctx.createOscillator();
    this.engFire = ctx.createOscillator();
    this.engFire.type = 'sine';
    this.engA.frequency.value = this.engB.frequency.value = 7;
    this.engFire.frequency.value = 28;
    this.engDrive = this.gain(0.7);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(513);
    for (let i = 0; i < 513; i++) {
      const x = (i / 256 - 1) * 2.2;
      curve[i] = Math.tanh(x) * 0.92 + Math.tanh(x * 3) * 0.08;
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    this.engA.connect(this.gain(0.55)).connect(this.engDrive);
    this.engB.connect(this.gain(0.45)).connect(this.engDrive);
    this.engDrive.connect(shaper);
    this.engLP = this.filter('lowpass', 500, 0.9);
    shaper.connect(this.engLP);
    this.engGain = this.gain(0);
    // dry path + exhaust / intake resonances
    this.engLP.connect(this.gain(0.55)).connect(this.engGain);
    for (const [f, q, g] of [[92, 3.2, 0.9], [215, 3.0, 0.6], [460, 2.6, 0.38], [1050, 2.2, 0.2]] as const) {
      this.engLP.connect(this.filter('bandpass', f, q)).connect(this.gain(g)).connect(this.engGain);
    }
    // combustion rasp
    this.engRasp = this.gain(0);
    this.engRaspBp = this.filter('bandpass', 420, 1.1);
    this.engRaspDepth = this.gain(0);
    this.loop('pink').connect(this.engRaspBp).connect(this.engRasp).connect(this.engGain);
    this.engFire.connect(this.engRaspDepth).connect(this.engRasp.gain);
    this.engGain.connect(this.carBus);
    // idle lope: two slow, unrelated wobbles in pitch
    this.lfo(this.engA.frequency, 6.3, 0.12);
    this.lfo(this.engB.frequency, 9.1, 0.1);
    this.setEngineVoice('i4');
    this.engA.start();
    this.engB.start();
    this.engFire.start();
  }

  /** Harmonic recipe per engine type; index = multiple of the engine-cycle frequency. */
  private engineWave(voice: string) {
    let w = this.engWaves.get(voice);
    if (w) return w;
    const N = 40;
    const re = new Float32Array(N + 1), im = new Float32Array(N + 1);
    // firing order of the cycle frequency, level of the in-between orders, spectral tilt
    const V: Record<string, [number, number, number]> = { i4: [4, 0.22, 0.95], i6: [6, 0.1, 1.05], v8: [8, 0.34, 0.85], diesel: [6, 0.42, 1.15], single: [1, 0, 0.8], i3: [3, 0.3, 0.95] };
    const [fire, mid, tilt] = V[voice] ?? V.i4;
    let seed = 7 + voice.length * 131 + voice.charCodeAt(0);
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 1; k <= N; k++) {
      const order = k / fire;
      let a: number;
      if (k % fire === 0) a = 1 / Math.pow(order, tilt);
      else if (fire % 2 === 0 && k % (fire / 2) === 0) a = (mid * 1.6) / Math.pow(Math.max(0.5, order), tilt * 0.9);
      else a = mid / Math.pow(Math.max(0.5, order), tilt * 0.8);
      const ph = rnd() * Math.PI * 2;
      re[k] = a * Math.cos(ph);
      im[k] = a * Math.sin(ph);
    }
    w = this.ctx!.createPeriodicWave(re, im);
    this.engWaves.set(voice, w);
    return w;
  }

  private setEngineVoice(voice: string) {
    if (voice === this.engVoice) return;
    this.engVoice = voice;
    const w = this.engineWave(voice);
    this.engA.setPeriodicWave(w);
    this.engB.setPeriodicWave(w);
  }

  /**
   * Called every frame while driving with the car model's telemetry: the engine note follows rpm and load,
   * tyres squeal with slip, wind rises with speed, kerbs thump.
   */
  engineFrame(dr: { rpm: number; throttle: number; load?: number; skid: number; burnout: number; gear: number; speed: number; cls?: string; redline?: number; wet?: boolean; bump?: number; shifted?: number; brake?: number }) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.engA) return;
    this.engFrameAt = performance.now();
    const t = ctx.currentTime;
    const cls = dr.cls ?? 'sedan';
    const heavy = cls === 'bus' || cls === 'busDouble' || cls === 'lorry';
    const voice = heavy ? 'diesel' : cls === 'motorbike' ? 'single' : cls === 'sports' ? 'v8' : cls === 'premium' || cls === 'police' ? 'i6' : cls === 'hatch' ? 'i3' : 'i4';
    this.setEngineVoice(voice);
    const fire = voice === 'i4' ? 4 : voice === 'v8' ? 8 : voice === 'single' ? 1 : voice === 'i3' ? 3 : 6;
    const rpm = Math.max(0.08, dr.rpm) * (dr.redline ?? 6500);
    const cyc = rpm / 120;
    const load = Math.max(0, Math.min(1, dr.load ?? dr.throttle));
    const r = Math.max(0, Math.min(1.05, dr.rpm));
    const k = 0.03;
    this.engA.frequency.setTargetAtTime(cyc, t, k);
    this.engB.frequency.setTargetAtTime(cyc * 1.006, t, k);
    this.engFire.frequency.setTargetAtTime(cyc * fire, t, k);
    // on the power the note hardens and brightens; off it, it falls back to a muffled hum
    this.engDrive.gain.setTargetAtTime(0.45 + 0.95 * load + 0.25 * r, t, 0.05);
    this.engLP.frequency.setTargetAtTime((heavy ? 240 : 320) + (heavy ? 1500 : 2600) * r * (0.3 + 0.7 * load) + 500 * load, t, 0.05);
    const level = (heavy ? 0.26 : cls === 'motorbike' ? 0.2 : 0.2) * (0.5 + 0.45 * r + 0.35 * load);
    this.engGain.gain.setTargetAtTime(level, t, 0.06);
    const rasp = (heavy ? 0.5 : 0.22) * (0.25 + 0.75 * load) * (0.4 + 0.6 * r);
    this.engRasp.gain.setTargetAtTime(rasp, t, 0.06);
    this.engRaspDepth.gain.setTargetAtTime(rasp * 0.8, t, 0.06);
    this.engRaspBp.frequency.setTargetAtTime(Math.min(2400, (heavy ? 900 : 300) + cyc * fire * 2.2), t, 0.08);
    const speed = dr.speed;
    this.roadGain.gain.setTargetAtTime(Math.min(0.5, speed / 40), t, 0.3);
    // wind: nothing in town, a rush on the expressway
    const wv = Math.min(1, speed / 45);
    this.windGain.gain.setTargetAtTime(wv * wv * 0.5, t, 0.25);
    this.windBp.frequency.setTargetAtTime(420 + 900 * wv, t, 0.25);
    this.hissGain.gain.setTargetAtTime(dr.wet ? Math.min(0.09, speed * 0.004) : 0, t, 0.3);
    // tyres: squeal with how hard they slide; heavier tyres howl lower; a wet road mostly hisses
    const sq = Math.max(0, Math.min(1, dr.skid * 1.15 - 0.12)) * (speed > 1.5 || dr.burnout > 0.3 ? 1 : 0) * (dr.wet ? 0.3 : 1);
    this.squealGain.gain.setTargetAtTime(sq * 0.2, t, sq > 0 ? 0.04 : 0.1);
    this.squealBp.frequency.setTargetAtTime((heavy ? 620 : 900) + Math.min(520, speed * 14) + sq * 120, t, 0.1);
    // kerb or pothole
    const bump = dr.bump ?? 0;
    if (bump > this.lastBump + 0.2) this.thump(bump);
    this.lastBump = bump;
    if (dr.shifted) this.noiseBurst(this.carBus, t + 0.005, 'bandpass', heavy ? 500 : 1300, 1.4, heavy ? 0.05 : 0.025, 0.004, heavy ? 0.12 : 0.05, 0);
    // air brakes let go with a hiss when a bus or lorry comes off the pedal at rest
    const brake = dr.brake ?? 0;
    if (heavy && this.lastBrake > 0.3 && brake < 0.05 && speed < 1.5) this.noiseBurst(this.carBus, t + 0.01, 'highpass', 2600, 0.7, 0.1, 0.02, 0.5, 0);
    this.lastBrake = brake;
  }

  /** Tyres (or shoes) grinding over broken glass: a few short, bright, gritty ticks. */
  glassCrunch(amount: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.noise) return;
    const t = ctx.currentTime + 0.005;
    const n = 2 + Math.round(Math.min(1, amount) * 3);
    for (let i = 0; i < n; i++) {
      const at = t + i * rand(0.018, 0.05);
      this.noiseBurst(this.carBus, at, 'bandpass', rand(3800, 7200), 2.4, 0.05 + 0.07 * Math.min(1, amount), 0.002, rand(0.03, 0.07), rand(-0.3, 0.3));
    }
    this.noiseBurst(this.carBus, t, 'highpass', 2200, 0.7, 0.03, 0.004, 0.12, 0);
  }

  /** A wheel dropping off or climbing a kerb. */
  private thump(k: number) {
    const ctx = this.ctx!;
    const now = performance.now();
    if (now - this.lastImpactAt < 90) return;
    this.lastImpactAt = now;
    const t = ctx.currentTime + 0.005;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(78, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12 + 0.3 * Math.min(1, k), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.carBus);
    o.start(t);
    o.stop(t + 0.22);
    this.noiseBurst(this.carBus, t, 'lowpass', 420, 0.8, 0.06 + 0.12 * Math.min(1, k), 0.003, 0.09, 0);
  }

  private updateEngine(speed: number, _t: number) {
    // The frame loop drives the engine while the car model is running; this 10 Hz path only covers a
    // vehicle moved by something else (no telemetry): a steady note for its speed.
    if (performance.now() - this.engFrameAt < 400) return;
    const dr = (window as unknown as { __zbDrive?: { rpm: number; throttle: number; skid: number; burnout: number; gear: number } | null }).__zbDrive;
    if (dr) {
      this.engineFrame({ ...dr, speed });
      this.engFrameAt = 0;
      return;
    }
    const gears = [0, 6, 13, 21, 30, 999];
    let g = 0;
    while (speed > gears[g + 1]) g++;
    const lo = gears[g];
    const hi = Math.min(gears[g + 1], 42);
    const ratio = Math.min(1, (speed - lo) / (hi - lo));
    const rpm = speed < 0.3 ? 0.12 : (g === 0 ? 0.15 : 0.35) + ratio * 0.5;
    const accel = speed - this.lastSpeed;
    this.lastSpeed = speed;
    this.engineFrame({ rpm, throttle: accel > 0.05 ? 0.8 : 0.3, skid: 0, burnout: 0, gear: g + 1, speed });
    this.engFrameAt = 0;
  }

  // ---------------------------------------------------------------- ducking + input

  private installDuckHooks() {
    this.offEvents = gameEvents.on((e) => {
      if (e.type !== 'speech') return;
      window.clearTimeout(this.speechSafety);
      this.recording = e.phase === 'recording';
      this.grading = e.phase === 'uploading' || e.phase === 'grading';
      // never stay ducked if a 'done' gets lost
      if (this.recording || this.grading) {
        this.speechSafety = window.setTimeout(() => {
          this.recording = false;
          this.grading = false;
        }, 15000);
      }
    });

    const self = this;
    const w = window as unknown as { __zbAmbientHooked?: boolean };
    if (w.__zbAmbientHooked) return;
    w.__zbAmbientHooked = true;

    // TTS through <audio>/new Audio(): duck for as long as it plays.
    const origPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      const el = this;
      const r = origPlay.call(el);
      // The car radio (src/game/radio) is music, not a voice: it never ducks the street.
      if (!(el as any).__zbDuck && !(el as any).__zbRadio) {
        (el as any).__zbDuck = true;
        self.mediaPlaying++;
        let done = false;
        const end = () => {
          if (done) return;
          done = true;
          (el as any).__zbDuck = false;
          self.mediaPlaying = Math.max(0, self.mediaPlaying - 1);
          el.removeEventListener('ended', end);
          el.removeEventListener('pause', end);
          el.removeEventListener('error', end);
        };
        el.addEventListener('ended', end);
        el.addEventListener('pause', end);
        el.addEventListener('error', end);
        Promise.resolve(r).catch(end);
        window.setTimeout(end, 12000);
      }
      return r;
    };

    // TTS / Gemini Live through raw PCM buffers on other AudioContexts: duck for the clip length.
    const origStart = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, when?: number, offset?: number, duration?: number) {
      if (this.context !== self.ctx && this.buffer && this.buffer.duration > 0.25 && !this.loop) {
        const lead = Math.max(0, (when ?? 0) - this.context.currentTime);
        self.bufferVoiceUntil = Math.max(self.bufferVoiceUntil, performance.now() + (lead + this.buffer.duration) * 1000 + 250);
      }
      return origStart.call(this, when, offset, duration);
    } as typeof origStart;
  }

  private onVisibility = () => {
    if (!this.ctx) return;
    if (document.hidden) this.ctx.suspend().catch(() => undefined);
    else this.ctx.resume().catch(() => undefined);
  };

  private onKey = (e: KeyboardEvent) => {
    if (e.code !== 'KeyM' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
    this.toggleMute();
  };
}

export const ambientAudio = new AmbientAudio();
(window as unknown as { __ambient?: AmbientAudio }).__ambient = ambientAudio;
