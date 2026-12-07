// Renders the in-car radio: every track, every station jingle, and public/radio/stations.json
// (playlists, credits, karaoke lyric timings). Needs ffmpeg with libopus on PATH.
//
//   npx tsx tools/radio/render.ts            # all tracks
//   npx tsx tools/radio/render.ts jasmine    # only tracks whose id contains "jasmine"
//
// Deterministic (seeded): re-running produces the same music.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  SR, Stereo, stereo, rng, Rnd, midiHz, mixIn, mixStereo, reverb, master, trimTail, wav, filt, Biquad,
  guzheng, pipa, yangqin, line, LineNote, epiano, bass, pad, organ, kick, snare, clap, hat, woodblock,
  smallGong, bigGong, cymbal, conga, crackle,
} from './synth';
import { Song, LofiSong, Licence, JASMINE, SONGBIE, TIGERS, ZOUBA, KRETA_MORNING, PEARLS_MOON, GETAI_NIGHT, SEVENTH_MOON, FIVE_FOOT_WAY, AFTER_RAIN } from './songs';
import { hanOf, syllables, checkSyl } from '../../src/learn/pinyin';

const OUT = path.resolve('public/radio');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'zb-radio-'));
const only = process.argv[2];

// ---------------------------------------------------------------- jianpu

interface Ev { beat: number; beats: number; semi: number | null; syl: boolean; lineEnd: boolean }
const DEG = [0, 0, 2, 4, 5, 7, 9, 11];

function parse(src: string): Ev[] {
  const evs: Ev[] = [];
  let beat = 0;
  for (const tok of src.split(/\s+/).filter(Boolean)) {
    if (tok === '|') continue;
    if (tok === '/') {
      if (evs.length) evs[evs.length - 1].lineEnd = true;
      continue;
    }
    if (tok === '-') {
      evs[evs.length - 1].beats += 1;
      beat += 1;
      continue;
    }
    const m = /^([#b]?)([0-7])([',]*)(_*)(\.?)(~?)$/.exec(tok);
    if (!m) throw new Error(`bad jianpu token "${tok}"`);
    let beats = Math.pow(0.5, m[4].length);
    if (m[5]) beats *= 1.5;
    const deg = Number(m[2]);
    const oct = [...m[3]].reduce((a, c) => a + (c === "'" ? 12 : -12), 0);
    const semi = deg === 0 ? null : DEG[deg] + oct + (m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0);
    evs.push({ beat, beats, semi, syl: deg !== 0 && !m[6], lineEnd: false });
    beat += beats;
  }
  return evs;
}
const lengthOf = (evs: Ev[]) => evs.reduce((a, e) => Math.max(a, e.beat + e.beats), 0);

// ---------------------------------------------------------------- harmony

interface Chord { root: number; tones: number[] }
const TRIADS: [number, number[], number][] = [
  [0, [0, 4, 7], 1], [7, [7, 11, 2], 0.9], [5, [5, 9, 0], 0.8], [9, [9, 0, 4], 0.8], [2, [2, 5, 9], 0.6], [4, [4, 7, 11], 0.35],
];
/** One chord per `seg` beats, chosen by how much melody it covers (strong beats count more). */
function harmonize(evs: Ev[], seg: number): Chord[] {
  const total = lengthOf(evs);
  const out: Chord[] = [];
  const last = [...evs].reverse().find((e) => e.semi !== null)!;
  for (let s = 0; s < total; s += seg) {
    let best = TRIADS[0], bestScore = -1e9;
    for (const c of TRIADS) {
      let sc = c[2] * 0.6;
      for (const e of evs) {
        if (e.semi === null) continue;
        const ov = Math.min(e.beat + e.beats, s + seg) - Math.max(e.beat, s);
        if (ov <= 0) continue;
        const strong = Math.abs(e.beat - s) < 0.01 ? 1.6 : 1;
        sc += (c[1].includes(((e.semi % 12) + 12) % 12) ? 1 : -0.7) * ov * strong;
      }
      if (out.length && out[out.length - 1].root === c[0]) sc += 0.15;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    out.push({ root: best[0], tones: best[1] });
  }
  // end on the chord of the final note (Chinese modes often end on 5 or 6, not 1)
  const fin = ((last.semi! % 12) + 12) % 12;
  const fc = TRIADS.find((c) => c[0] === fin) ?? TRIADS[0];
  out[out.length - 1] = { root: fc[0], tones: fc[1] };
  return out;
}
const PENTA = [0, 2, 4, 7, 9];
/** semitone (relative to key, any octave) → nearest pentatonic at or above */
const up = (s: number) => s + ([0, 1, 2, 3, 4].find((d) => PENTA.includes((((s + d) % 12) + 12) % 12)) ?? 0);

// ---------------------------------------------------------------- lyric timing

export interface LyricLine { hz: string; py: string; en: string; t: number; end: number; syl: { t: number; d: number }[] }

function lyricTimes(song: Song, evs: Ev[], t0: number, spb: number): LyricLine[] {
  if (!song.lines) return [];
  const out: LyricLine[] = [];
  let li = 0;
  let cur: { t: number; d: number }[] = [];
  let lastEnd = 0;
  for (const e of evs) {
    if (e.semi !== null) {
      if (e.syl) cur.push({ t: t0 + e.beat * spb, d: e.beats * spb });
      else if (cur.length) cur[cur.length - 1].d = t0 + (e.beat + e.beats) * spb - cur[cur.length - 1].t;
      lastEnd = t0 + (e.beat + e.beats) * spb;
    }
    if (e.lineEnd) {
      const [hz, py, en] = song.lines[li] ?? ['?', '?', '?'];
      const n = hanOf(hz).length;
      if (n !== cur.length) throw new Error(`${song.id} line ${li + 1} "${hz}": ${n} characters but ${cur.length} sung syllables`);
      if (syllables(py).length !== n) throw new Error(`${song.id} line ${li + 1}: pinyin has ${syllables(py).length} syllables for ${n} characters`);
      syllables(py).forEach((s) => checkSyl(s).forEach((m) => { throw new Error(`${song.id} line ${li + 1}: ${m}`); }));
      out.push({ hz, py, en, t: cur[0].t, end: lastEnd, syl: cur.map((c) => ({ t: +c.t.toFixed(3), d: +c.d.toFixed(3) })) });
      cur = [];
      li++;
    }
  }
  if (li !== song.lines.length) throw new Error(`${song.id}: ${song.lines.length} lyric lines but ${li} in the melody`);
  return out.map((l) => ({ ...l, t: +l.t.toFixed(3), end: +l.end.toFixed(3) }));
}

// ---------------------------------------------------------------- arrangements

interface Rendered { mix: Stereo; lyrics?: LyricLine[] }
const hz = (key: number, semi: number) => midiHz(key + semi);

/** Melody notes as timed line notes (with ~ slurs connected). */
function lineNotes(evs: Ev[], key: number, t0: number, spb: number, oct = 0, amp = 1): LineNote[] {
  const out: LineNote[] = [];
  let prevEnd = -1;
  for (const e of evs) {
    if (e.semi === null) continue;
    const t = t0 + e.beat * spb;
    out.push({ t, d: e.beats * spb * 0.97, f: hz(key, e.semi + oct), slur: !e.syl && Math.abs(t - prevEnd) < 0.01, amp });
    prevEnd = t + e.beats * spb;
  }
  return out;
}

function pluckMelody(bus: Stereo, evs: Ev[], key: number, t0: number, spb: number, rnd: Rnd, inst: typeof guzheng, gain: number, pan: number, oct = 0) {
  let prev: Ev | null = null;
  for (const e of evs) {
    if (e.semi === null) { prev = null; continue; }
    const f = hz(key, e.semi + oct);
    const long = e.beats * spb > 0.9;
    const slide = prev && prev.semi !== null && e.semi - prev.semi === 2 && rnd() < 0.45;
    const x = slide
      ? inst(hz(key, prev!.semi! + oct), rnd, { bendTo: f / hz(key, prev!.semi! + oct), bendAt: 0.03, bendTime: 0.09, hold: e.beats * spb + 0.5, vib: long ? 0.006 : 0, vibAt: 0.35 })
      : inst(f, rnd, { hold: e.beats * spb + 0.5, vib: long ? 0.007 : 0, vibAt: 0.3, vibRate: 5 });
    mixIn(bus, x, t0 + e.beat * spb + (rnd() - 0.5) * 0.008, gain * (0.85 + rnd() * 0.25), pan);
    prev = e;
  }
}

/** A quick guzheng glissando sweep up to `toSemi`, ending at `at`. */
function gliss(bus: Stereo, key: number, toSemi: number, at: number, rnd: Rnd, gain = 0.35) {
  const notes: number[] = [];
  for (let s = toSemi - 24; s < toSemi; s++) if (PENTA.includes(((s % 12) + 12) % 12)) notes.push(s);
  const dt = 0.045;
  notes.forEach((s, i) => mixIn(bus, guzheng(hz(key, s), rnd, { t60: 1.8, hold: 1.2 }), at - (notes.length - i) * dt, gain * (0.5 + (0.5 * i) / notes.length), -0.3 + (0.6 * i) / notes.length));
}

function accompany(bus: Stereo, kind: 'guzheng' | 'yangqin' | 'pipa', chords: Chord[], seg: number, key: number, t0: number, spb: number, rnd: Rnd, gain: number) {
  chords.forEach((c, ci) => {
    const t = t0 + ci * seg * spb;
    const r = c.root - 24 + (c.root > 6 ? -12 : 0);
    const fifth = r + 7;
    if (kind === 'guzheng') {
      const pat = [r, fifth, r + 12, up(r + 14), r + 12, fifth];
      const steps = seg * 2;
      for (let k = 0; k < steps; k++) mixIn(bus, guzheng(hz(key, pat[k % pat.length]), rnd, { t60: 2.4, bright: 0.45 }), t + k * spb * 0.5 + rnd() * 0.01, gain * (k === 0 ? 1 : 0.7), -0.35);
    } else if (kind === 'yangqin') {
      const pat = [r + 12, fifth + 12, r + 24, up(r + 26), up(r + 28), r + 24, fifth + 12, r + 24];
      for (let k = 0; k < seg * 2; k++) mixIn(bus, yangqin(hz(key, pat[k % pat.length]), rnd), t + k * spb * 0.5, gain * (k % 2 ? 0.55 : 0.8), 0.3);
    } else {
      for (let b = 0; b < seg; b++) {
        const strum = [r + 12, fifth + 12, r + 24];
        strum.forEach((s, i) => mixIn(bus, pipa(hz(key, s), rnd), t + b * spb + i * 0.014, gain * (b === 0 ? 0.9 : 0.6), -0.25 + i * 0.1));
        if (b % 2 === 1) mixIn(bus, pipa(hz(key, fifth + 12), rnd, { t60: 0.6 }), t + (b + 0.5) * spb, gain * 0.4, -0.2);
      }
    }
  });
}

function classic(song: Song, lead: 'guzheng' | 'erhu' | 'dizi', acc: 'guzheng' | 'yangqin' | 'pipa', passes: number, seed: number): Rendered {
  const rnd = rng(seed);
  const evs = parse(song.melody);
  const beats = lengthOf(evs);
  const spb = 60 / song.bpm;
  const chords = harmonize(evs, song.seg);
  const intro = song.seg * 2;
  const total = (intro + beats * passes + 6) * spb + 4;
  const bus = stereo(total);
  // intro: accompaniment of the final phrase + a sweep (or gong) into the melody
  accompany(bus, acc, chords.slice(-2), song.seg, song.key, 0, spb, rnd, 0.55);
  if (lead === 'guzheng' || acc === 'guzheng') gliss(bus, song.key, evs[0].semi! + 12, intro * spb, rnd);
  else mixIn(bus, smallGong(0.6), 0, 0.5, 0.2);
  for (let p = 0; p < passes; p++) {
    const t0 = (intro + p * beats) * spb;
    accompany(bus, acc, chords, song.seg, song.key, t0, spb, rnd, p === 0 ? 0.5 : 0.6);
    if (lead === 'guzheng') {
      pluckMelody(bus, evs, song.key, t0, spb, rnd, guzheng, 0.9, 0.15, 0);
      if (p > 0) pluckMelody(bus, evs, song.key, t0, spb, rnd, guzheng, 0.35, 0.25, 12);
    } else {
      mixIn(bus, line(lineNotes(evs, song.key, t0, spb, lead === 'dizi' ? 12 : 0), lead, total, rnd), 0, lead === 'erhu' ? 0.55 : 0.4, 0.12);
      if (p > 0) pluckMelody(bus, evs, song.key, t0, spb, rnd, lead === 'erhu' ? guzheng : pipa, 0.25, -0.3, lead === 'erhu' ? 12 : 0);
    }
    // low drone pad under bowed / blown leads
    if (lead !== 'guzheng') chords.forEach((c, ci) => mixIn(bus, pad([hz(song.key, c.root - 24), hz(song.key, c.root - 17)], song.seg * spb, 0.5, 0.2), t0 + ci * song.seg * spb, 0.5, 0));
  }
  // ending: the tonic of the final chord, rung out
  const tEnd = (intro + passes * beats) * spb;
  const fin = chords[chords.length - 1].root;
  mixIn(bus, guzheng(hz(song.key, fin - 12), rnd, { t60: 4 }), tEnd, 0.6, -0.1);
  mixIn(bus, guzheng(hz(song.key, fin - 24), rnd, { t60: 4 }), tEnd, 0.6, -0.3);
  if (lead !== 'guzheng') mixIn(bus, bigGong(rnd, 85, 0.5), tEnd, 0.35, 0);
  const wet = reverb(bus, 0.84, 0.3);
  const mix = stereo(wet.L.length / SR);
  mixStereo(mix, bus, 0, 1);
  mixStereo(mix, wet, 0, 0.9);
  return { mix: master(trimTail(mix), -18) };
}

function karaoke(song: Song, verses: number, seed: number): Rendered {
  const rnd = rng(seed);
  const evs = parse(song.melody);
  const beats = lengthOf(evs);
  const spb = 60 / song.bpm;
  const chords = harmonize(evs, song.seg);
  const intro = 8;
  const inter = 8;
  const total = (intro + verses * beats + (verses - 1) * inter + 8) * spb + 4;
  const bus = stereo(total);
  const lyrics: LyricLine[] = [];
  const tail = chords.slice(-Math.ceil(8 / song.seg));
  const band = (cs: Chord[], t0: number, nBeats: number, fill: boolean) => {
    for (let b = 0; b < nBeats; b++) {
      const c = cs[Math.floor(b / song.seg) % cs.length];
      const t = t0 + b * spb;
      const onSeg = b % song.seg === 0;
      // drums (soft KTV pop)
      if (b % 2 === 0) mixIn(bus, kick(0.8), t, 0.55, 0);
      else mixIn(bus, snare(rnd, 0.6), t, 0.32, 0.05);
      mixIn(bus, hat(rnd, 0.5 + rnd() * 0.2), t, 0.35, 0.3);
      mixIn(bus, hat(rnd, 0.35), t + spb / 2, 0.3, 0.3);
      if (fill && b === nBeats - 1) for (let k = 0; k < 4; k++) mixIn(bus, snare(rnd, 0.3 + k * 0.12), t + (k * spb) / 4, 0.3, 0);
      // bass: root on the beat, fifth on the off-beat of 2
      mixIn(bus, bass(hz(song.key, c.root - 24 - (c.root > 6 ? 12 : 0)), spb * 0.9, 0.85, 'pluck'), t, 0.55, 0);
      // electric piano chords on each beat, pads per segment
      const voicing = c.tones.map((s) => s + (s < 5 ? 12 : 0) - 12);
      voicing.forEach((s, i) => mixIn(bus, epiano(hz(song.key, s), spb * 0.85, onSeg ? 0.7 : 0.45), t + i * 0.006, 0.28, -0.35 + i * 0.2));
      if (onSeg) mixIn(bus, pad(voicing.map((s) => hz(song.key, s)), song.seg * spb, 0.5, 0.35), t, 0.4, 0);
    }
  };
  band(tail, 0, intro, true);
  mixIn(bus, bigGong(rnd, 700, 0.3), 0, 0.15, 0.4);
  let t = intro * spb;
  for (let v = 0; v < verses; v++) {
    band(chords, t, beats, false);
    // guide melody: a soft lead the singer can follow (quiet enough to sing over)
    mixIn(bus, line(lineNotes(evs, song.key, t, spb, 0, 0.9), 'lead', total, rnd), 0, 0.3, 0.05);
    lyrics.push(...lyricTimes(song, evs, t, spb));
    t += beats * spb;
    if (v < verses - 1) {
      band(tail, t, inter, true);
      // instrumental answer phrase on dizi during the interlude
      const tailEvs = evs.filter((e) => e.beat >= beats - inter).map((e) => ({ ...e, beat: e.beat - (beats - inter) }));
      mixIn(bus, line(lineNotes(tailEvs, song.key, t, spb, 12, 0.8), 'dizi', total, rnd), 0, 0.25, -0.15);
      t += inter * spb;
    }
  }
  // outro: final chord held
  const fc = chords[chords.length - 1];
  fc.tones.forEach((s, i) => mixIn(bus, epiano(hz(song.key, s - 12 + (s < 5 ? 12 : 0)), spb * 3, 0.7), t + i * 0.03, 0.3, -0.3 + i * 0.3));
  mixIn(bus, bass(hz(song.key, fc.root - 24 - (fc.root > 6 ? 12 : 0)), spb * 3), t, 0.55, 0);
  mixIn(bus, cymbal(rnd, 0.5), t, 0.4, 0.2);
  const wet = reverb(bus, 0.78, 0.4, 2);
  const mix = stereo(wet.L.length / SR);
  mixStereo(mix, bus, 0, 1);
  mixStereo(mix, wet, 0, 0.55);
  return { mix: master(trimTail(mix), -17), lyrics };
}

function getai(song: Song, seed: number, form = 'AABAB-AB', split?: number): Rendered {
  const rnd = rng(seed);
  const evs = parse(song.melody);
  const beats = lengthOf(evs);
  const half = split ?? beats / 2;
  const A = evs.filter((e) => e.beat < half);
  const B = evs.filter((e) => e.beat >= half).map((e) => ({ ...e, beat: e.beat - half }));
  const lenOf = (s: string) => (s === 'B' ? beats - half : half);
  const spb = 60 / song.bpm;
  const chA = harmonize(A, song.seg), chB = harmonize(B, song.seg);
  const sections = [...form];
  const intro = 4;
  const total = (intro + sections.reduce((a, s) => a + lenOf(s), 0) + 6) * spb + 4;
  const bus = stereo(total);
  const groove = (cs: Chord[], t0: number, n: number, sparse = false) => {
    for (let b = 0; b < n; b++) {
      const t = t0 + b * spb;
      const c = cs[Math.floor(b / song.seg) % cs.length];
      const r = c.root - 24 - (c.root > 6 ? 12 : 0);
      if (b % 2 === 0) mixIn(bus, kick(1), t, 0.7, 0);
      else mixIn(bus, clap(rnd, 0.8), t, 0.35, -0.05), mixIn(bus, snare(rnd, 0.5), t, 0.2, 0.05);
      mixIn(bus, hat(rnd, 0.7), t, 0.3, 0.35);
      mixIn(bus, hat(rnd, 0.5, b % 4 === 3), t + spb / 2, 0.3, 0.35);
      // cha-cha: "4-and-1"
      if (b % 4 === 3) { mixIn(bus, conga(330, 0.8), t, 0.3, -0.4); mixIn(bus, conga(330, 0.7), t + spb / 2, 0.3, -0.4); }
      if (b % 4 === 1) mixIn(bus, woodblock(1300, 0.6), t + spb / 2, 0.25, 0.5);
      // bass: root, octave bounce, fifth
      const bl = [r, r + 12, r + 7, r + 12][b % 4];
      mixIn(bus, bass(hz(song.key, bl), spb * 0.45, 0.9, 'pluck'), t, 0.6, 0);
      if (b % 2 === 1) mixIn(bus, bass(hz(song.key, r + 7), spb * 0.3, 0.7, 'pluck'), t + spb / 2, 0.45, 0);
      // organ stabs on the off-beats
      if (!sparse) mixIn(bus, organ(c.tones.map((s) => hz(song.key, s - 12 + (s < 4 ? 12 : 0))), spb * 0.35, 0.8), t + spb / 2, 0.22, 0.25);
    }
  };
  // intro: snare roll + small gong + cymbal
  for (let k = 0; k < 16; k++) mixIn(bus, snare(rnd, 0.2 + (k / 16) * 0.7), (k * spb) / 4, 0.35, 0);
  mixIn(bus, smallGong(0.9), 0, 0.4, -0.2);
  mixIn(bus, smallGong(0.9), 2 * spb, 0.4, 0.2);
  mixIn(bus, cymbal(rnd, 0.8), intro * spb, 0.5, 0);
  let t = intro * spb;
  sections.forEach((s, i) => {
    if (s === '-') {
      // break: organ takes the A melody
      groove(chA, t, half, false);
      mixIn(bus, line(lineNotes(A, song.key, t, spb, 0, 0.9), 'lead', total, rnd), 0, 0.3, -0.2);
      pluckMelody(bus, A, song.key, t, spb, rnd, yangqin, 0.35, 0.3, 12);
      t += half * spb;
      return;
    }
    const sec = s === 'A' ? A : B;
    groove(s === 'A' ? chA : chB, t, lenOf(s), i === 0);
    mixIn(bus, line(lineNotes(sec, song.key, t, spb, 0, 1), 'brass', total, rnd), 0, 0.42, 0.08);
    mixIn(bus, line(lineNotes(sec, song.key, t, spb, -12, 0.7), 'lead', total, rnd), 0, 0.15, -0.1);
    mixIn(bus, smallGong(0.7), t, 0.22, -0.3);
    if (i > 0) mixIn(bus, cymbal(rnd, 0.5, 1), t, 0.3, 0.3);
    t += lenOf(s) * spb;
  });
  // ending hit
  const fc = chA[chA.length - 1];
  mixIn(bus, organ(fc.tones.map((s) => hz(song.key, s - 12)), spb * 2, 0.9), t, 0.35, 0);
  mixIn(bus, line([{ t, d: spb * 2, f: hz(song.key, fc.root) }], 'brass', total, rnd), 0, 0.4, 0);
  mixIn(bus, kick(1), t, 0.7, 0);
  mixIn(bus, cymbal(rnd, 1, 2), t, 0.5, 0);
  mixIn(bus, smallGong(1), t, 0.4, 0);
  const wet = reverb(bus, 0.7, 0.45, 1.5);
  const mix = stereo(wet.L.length / SR);
  mixStereo(mix, bus, 0, 1);
  mixStereo(mix, wet, 0, 0.4);
  return { mix: master(trimTail(mix), -15) };
}

function lofi(song: LofiSong): Rendered {
  const rnd = rng(song.seed);
  const spb = 60 / song.bpm;
  const swing = spb * 0.08;
  const form = [song.a, song.a, song.b, song.a];
  const bars = form.reduce((a, s) => a + s.length, 0);
  const total = (bars * 4 + 4) * spb + 4;
  const bus = stereo(total);
  // a two-bar motif, re-used with variations (pentatonic over the key)
  const motif: [number, number][] = []; // [beat offset within 2 bars, scale step]
  for (let b = 0; b < 8; b += rnd() < 0.5 ? 1 : 1.5) if (rnd() < 0.6) motif.push([b, Math.floor(rnd() * 7)]);
  const penta = (step: number) => { const o = Math.floor(step / 5); return PENTA[((step % 5) + 5) % 5] + o * 12; };
  let bar = 0;
  form.forEach((sec, si) => {
    sec.forEach(([root, iv], k) => {
      const t = (bar * 4) * spb;
      // keys: chord on 1, anticipation on the "and" of 3
      const notes = iv.map((s) => root + 12 + s);
      notes.forEach((m, i) => mixIn(bus, epiano(midiHz(m), spb * 1.8, 0.55), t + i * 0.012, 0.3, -0.3 + i * 0.15));
      notes.forEach((m, i) => mixIn(bus, epiano(midiHz(m), spb * 1.2, 0.4), t + 2.5 * spb + swing + i * 0.012, 0.22, -0.3 + i * 0.15));
      // bass
      mixIn(bus, bass(midiHz(root - 12), spb * 1.6, 0.8), t, 0.6, 0);
      mixIn(bus, bass(midiHz(root - 12 + 7), spb * 0.8, 0.6), t + 2.5 * spb + swing, 0.4, 0);
      // drums (none in the first bar of the track)
      if (bar > 0) {
        mixIn(bus, kick(0.75), t, 0.55, 0);
        mixIn(bus, kick(0.6), t + 1.5 * spb + swing, 0.4, 0);
        mixIn(bus, kick(0.5), t + 2.75 * spb, 0.3, 0);
        mixIn(bus, snare(rnd, 0.45), t + spb, 0.3, 0.05);
        mixIn(bus, snare(rnd, 0.45), t + 3 * spb, 0.3, 0.05);
        for (let h = 0; h < 8; h++) mixIn(bus, hat(rnd, 0.3 + rnd() * 0.25), t + (h * spb) / 2 + (h % 2 ? swing : 0), 0.3, 0.35);
      }
      // melody: guzheng / pipa motif from the second section on, every other bar pair
      if (si > 0 || k >= 4) {
        const half = (bar % 2) * 4;
        for (const [b, st] of motif) {
          if (b < half || b >= half + 4) continue;
          const vary = si === 2 ? 2 : 0;
          const semi = penta(st + vary) + (song.key % 12) + 60;
          const x = (si === 2 ? pipa : guzheng)(midiHz(semi), rnd, { hold: spb * 1.5, vib: 0.006, vibAt: 0.25 });
          mixIn(bus, x, t + (b - half) * spb + (b % 1 ? swing : 0), 0.5, 0.25);
        }
      }
      bar++;
    });
  });
  // final chord
  const [r, iv] = song.a[0];
  iv.forEach((s, i) => mixIn(bus, epiano(midiHz(r + 12 + s), spb * 4, 0.5), bar * 4 * spb + i * 0.05, 0.3, -0.3 + i * 0.15));
  mixIn(bus, crackle(rnd, total, 1), 0, 0.9, 0);
  // dusty tone: darker, slightly saturated
  for (const ch of [bus.L, bus.R]) {
    filt(ch, Biquad.make('lp', 4200, 0.6), Biquad.make('ls', 150, 0.7, 2));
    for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * 1.4) / 1.4;
  }
  const wet = reverb(bus, 0.8, 0.5, 2);
  const mix = stereo(wet.L.length / SR);
  mixStereo(mix, bus, 0, 1);
  mixStereo(mix, wet, 0, 0.5);
  return { mix: master(trimTail(mix), -18) };
}

// ---------------------------------------------------------------- jingles

function jingle(kind: 'classic' | 'karaoke' | 'getai' | 'lofi'): Rendered {
  const rnd = rng(kind.length * 7919);
  const bus = stereo(6);
  const key = 62;
  if (kind === 'classic') {
    gliss(bus, key, 24, 0.7, rnd, 0.5);
    const mel = [7, 9, 12, 14, 12];
    mixIn(bus, line(mel.map((s, i) => ({ t: 0.75 + i * 0.22, d: i === mel.length - 1 ? 1.2 : 0.2, f: hz(key, s + 12), slur: i > 0 && i < 3 })), 'dizi', 6, rnd), 0, 0.5, 0.1);
    mixIn(bus, bigGong(rnd, 95, 0.8), 1.9, 0.4, 0);
  } else if (kind === 'karaoke') {
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => mixIn(bus, epiano(hz(key, s), 0.9, 0.7), i * 0.09, 0.5, -0.4 + i * 0.13));
    [5, 9, 12].forEach((s, i) => mixIn(bus, epiano(hz(key, s), 0.4, 0.6), 0.75 + i * 0.01, 0.4, 0));
    [7, 11, 14].forEach((s, i) => mixIn(bus, epiano(hz(key, s), 0.4, 0.6), 1.05 + i * 0.01, 0.4, 0));
    [0, 4, 7, 12].forEach((s, i) => mixIn(bus, epiano(hz(key, s), 1.6, 0.7), 1.35 + i * 0.01, 0.45, -0.2 + i * 0.13));
    mixIn(bus, bigGong(rnd, 880, 0.5), 1.35, 0.15, 0.3);
    mixIn(bus, cymbal(rnd, 0.4), 1.35, 0.4, 0);
  } else if (kind === 'getai') {
    for (let k = 0; k < 8; k++) mixIn(bus, snare(rnd, 0.3 + k * 0.08), k * 0.06, 0.4, 0);
    mixIn(bus, smallGong(1), 0.5, 0.5, -0.2);
    mixIn(bus, smallGong(1), 0.75, 0.5, 0.2);
    [0, 4, 7].forEach((s) => mixIn(bus, line([{ t: 1.0, d: 0.15, f: hz(key + 3, s + 12) }, { t: 1.25, d: 0.9, f: hz(key + 3, s + 12) }], 'brass', 6, rnd), 0, 0.3, 0));
    mixIn(bus, kick(1), 1.0, 0.7, 0);
    mixIn(bus, kick(1), 1.25, 0.7, 0);
    mixIn(bus, cymbal(rnd, 1, 2), 1.25, 0.5, 0);
  } else {
    [0, 4, 7, 11, 14].forEach((s, i) => mixIn(bus, epiano(hz(key - 2, s), 2.2, 0.55), 0.1 + i * 0.06, 0.4, -0.3 + i * 0.15));
    mixIn(bus, guzheng(hz(key, 19), rnd, { vib: 0.008, vibAt: 0.2 }), 0.9, 0.4, 0.3);
    mixIn(bus, guzheng(hz(key, 16), rnd), 1.2, 0.3, 0.3);
    mixIn(bus, crackle(rnd, 3, 1.5), 0, 1, 0);
    for (const ch of [bus.L, bus.R]) filt(ch, Biquad.make('lp', 4000, 0.6));
  }
  const wet = reverb(bus, 0.8, 0.35, 2);
  const mix = stereo(wet.L.length / SR);
  mixStereo(mix, bus, 0, 1);
  mixStereo(mix, wet, 0, 0.7);
  return { mix: master(trimTail(mix, 0.2), -17, 0.005, 0.6) };
}

// ---------------------------------------------------------------- stations

interface TrackDef {
  id: string;
  title: string;
  cn: string;
  instruments: string;
  licence: Licence;
  render: () => Rendered;
}

const t = (song: Song | LofiSong, idSuffix: string, instruments: string, render: () => Rendered): TrackDef => ({
  id: `${song.id}-${idSuffix}`, title: song.title, cn: song.cn, instruments, licence: song.licence, render,
});

const STATIONS = [
  {
    id: 'classic', cn: '古韵', en: 'Classic FM', freq: '92.8 FM',
    ident: { hz: '这里是古韵电台。慢慢开车，慢慢听。', py: 'zhè lǐ shì gǔ yùn diàn tái. màn màn kāi chē, màn màn tīng.', en: 'This is Classic FM. Drive slowly, listen slowly.' },
    tracks: [
      t(JASMINE, 'guzheng', 'guzheng solo', () => classic(JASMINE, 'guzheng', 'guzheng', 2, 1)),
      t(SONGBIE, 'erhu', 'erhu, yangqin, guzheng', () => classic({ ...SONGBIE, key: 62, bpm: 66 }, 'erhu', 'yangqin', 2, 2)),
      t(KRETA_MORNING, 'dizi', 'dizi, pipa', () => classic(KRETA_MORNING, 'dizi', 'pipa', 2, 3)),
      t(PEARLS_MOON, 'erhu', 'erhu, guzheng', () => classic(PEARLS_MOON, 'erhu', 'guzheng', 2, 4)),
    ],
  },
  {
    id: 'karaoke', cn: '卡拉OK', en: 'Karaoke 88', freq: '88.0 FM',
    ident: { hz: '卡拉OK八十八！一起唱吧！', py: 'kǎ lā OK bā shí bā! yì qǐ chàng ba!', en: "Karaoke 88! Let's sing together!" },
    tracks: [
      t(ZOUBA, 'karaoke', 'sing-along: e-piano, bass, drums, guide melody', () => karaoke(ZOUBA, 2, 5)),
      t(TIGERS, 'karaoke', 'sing-along: e-piano, bass, drums, guide melody', () => karaoke(TIGERS, 3, 6)),
      t(JASMINE, 'karaoke', 'sing-along: e-piano, bass, drums, guide melody', () => karaoke({ ...JASMINE, key: 64, bpm: 76 }, 2, 7)),
      t(SONGBIE, 'karaoke', 'sing-along: e-piano, bass, drums, guide melody', () => karaoke(SONGBIE, 2, 8)),
    ],
  },
  {
    id: 'getai', cn: '歌台', en: 'Getai Radio', freq: '97.3 FM',
    ident: { hz: '歌台电台，大家好！热闹起来吧！', py: 'gē tái diàn tái, dà jiā hǎo! rè nao qǐ lái ba!', en: "Getai Radio, hello everyone! Let's liven things up!" },
    tracks: [
      t(GETAI_NIGHT, 'getai', 'synth brass, organ, bass, cha-cha drums, gongs', () => getai(GETAI_NIGHT, 9)),
      t(JASMINE, 'chacha', 'cha-cha: synth brass, organ, bass, drums', () => getai({ ...JASMINE, melody: JASMINE.melody + ' 0 - ', key: 65, bpm: 120, seg: 2 }, 10, 'AB-AB', 16)),
      t(SEVENTH_MOON, 'getai', 'synth brass, organ, bass, cha-cha drums, gongs', () => getai(SEVENTH_MOON, 11)),
    ],
  },
  {
    id: 'lofi', cn: '夜猫', en: 'Night Cat Lo-fi', freq: '103.5 FM',
    ident: { hz: '夜猫电台。放松一下，开慢一点。', py: 'yè māo diàn tái. fàng sōng yí xià, kāi màn yì diǎn.', en: 'Night Cat radio. Relax, and drive a little slower.' },
    tracks: [
      t(FIVE_FOOT_WAY, 'lofi', 'e-piano, bass, drums, guzheng, vinyl', () => lofi(FIVE_FOOT_WAY)),
      t(AFTER_RAIN, 'lofi', 'e-piano, bass, drums, guzheng, pipa, vinyl', () => lofi(AFTER_RAIN)),
    ],
  },
] as const;

function encode(name: string, mix: Stereo): { file: string; dur: number; bytes: number } {
  const w = path.join(TMP, `${name}.wav`);
  fs.writeFileSync(w, wav(mix));
  const file = `${name}.webm`;
  const out = path.join(OUT, file);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', w, '-c:a', 'libopus', '-b:a', '48k', '-vbr', 'on', '-application', 'audio', '-metadata', 'artist=ZǒuBa', out]);
  fs.unlinkSync(w);
  return { file: `radio/${file}`, dur: +(mix.L.length / SR).toFixed(3), bytes: fs.statSync(out).size };
}

fs.mkdirSync(OUT, { recursive: true });
const manifestPath = path.join(OUT, 'stations.json');
const prev = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : null;
const prevTrack = new Map<string, any>();
prev?.stations?.forEach((s: any) => { prevTrack.set(`jingle-${s.id}`, s.jingle); s.tracks.forEach((tr: any) => prevTrack.set(tr.id, tr)); });

const stations = STATIONS.map((st) => {
  const jid = `jingle-${st.id}`;
  let jingleOut = prevTrack.get(jid);
  if (!only || jid.includes(only) || !jingleOut) {
    const j = jingle(st.id);
    const e = encode(jid, j.mix);
    jingleOut = { file: e.file, dur: e.dur };
    console.log(`${jid}: ${e.dur}s ${(e.bytes / 1024).toFixed(0)} KB`);
  }
  const tracks = st.tracks.map((tr) => {
    if (only && !tr.id.includes(only) && prevTrack.get(tr.id)) return prevTrack.get(tr.id);
    const t0 = Date.now();
    const r = tr.render();
    const e = encode(tr.id, r.mix);
    console.log(`${tr.id}: ${e.dur}s ${(e.bytes / 1024).toFixed(0)} KB (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    return {
      id: tr.id, title: tr.title, cn: tr.cn, instruments: tr.instruments, file: e.file, dur: e.dur,
      credit: { ...tr.licence, performer: 'ZǒuBa (synthesised in code, tools/radio)', arrangement: 'Original arrangement for ZǒuBa' },
      ...(r.lyrics ? { lyrics: r.lyrics } : {}),
    };
  });
  return { id: st.id, cn: st.cn, en: st.en, freq: st.freq, ident: st.ident, jingle: jingleOut, tracks };
});

fs.writeFileSync(manifestPath, JSON.stringify({ generated: 'tools/radio/render.ts', stations }, null, 1) + '\n');
let total = 0;
for (const f of fs.readdirSync(OUT)) total += fs.statSync(path.join(OUT, f)).size;
console.log(`public/radio: ${(total / 1024 / 1024).toFixed(2)} MB`);
fs.rmSync(TMP, { recursive: true, force: true });
