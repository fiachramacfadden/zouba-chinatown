/**
 * Pinyin tone comparison for the pronunciation grader.
 *
 * The audio model transcribes the learner blind (it is never told the target word), so it
 * cannot "hear what it expects". This module turns both the transcript and the target into
 * syllables with tone numbers, aligns them and scores syllables and tones on the server.
 */

export interface Syllable {
  base: string; // toneless, ü written as v, e.g. "zou", "lv"
  tone: number; // 1-4, 5 = neutral
}

const MARKS: Record<string, [string, number]> = {};
const MARK_ROWS: [string, string][] = [
  ['a', 'āáǎà'],
  ['e', 'ēéěè'],
  ['i', 'īíǐì'],
  ['o', 'ōóǒò'],
  ['u', 'ūúǔù'],
  ['v', 'ǖǘǚǜ'],
];
for (const [base, row] of MARK_ROWS) [...row].forEach((ch, i) => (MARKS[ch] = [base, i + 1]));

const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w', ''];
const FINALS = new Set(
  'a o e i u v ai ei ao ou an en ang eng ong er ia ie iao iu iou ian in iang ing iong ua uo uai ui uei uan un uen uang ueng ue ve io n ng'.split(' ')
);
/** Permissive syllable test: any initial + any standard final. Good enough to segment "jīfàn". */
function isSyllable(s: string) {
  if (s === 'n' || s === 'ng' || s === 'm') return true;
  for (const ini of INITIALS) {
    if (!s.startsWith(ini)) continue;
    const fin = s.slice(ini.length);
    if (fin && FINALS.has(fin) && fin !== 'n' && fin !== 'ng') return true;
  }
  return false;
}

/** Split one run of letters (with tone marks or trailing digits already removed) into syllables. */
function segment(run: string, want?: number): string[] {
  const n = run.length;
  // dp[i] = best segmentation of run[0..i) (fewest syllables, or exactly `want` if possible)
  const best: (string[] | null)[] = Array(n + 1).fill(null);
  best[0] = [];
  const all: Map<number, string[][]> = new Map([[0, [[]]]]);
  for (let i = 1; i <= n; i++) {
    const opts: string[][] = [];
    for (let j = Math.max(0, i - 6); j < i; j++) {
      const piece = run.slice(j, i);
      if (!isSyllable(piece)) continue;
      for (const prev of all.get(j) || []) if (opts.length < 24) opts.push([...prev, piece]);
    }
    all.set(i, opts);
  }
  const done = all.get(n) || [];
  if (!done.length) return [run];
  if (want) {
    const exact = done.find((d) => d.length === want);
    if (exact) return exact;
  }
  return done.reduce((a, b) => (b.length < a.length ? b : a));
}

/**
 * Parse pinyin in any common form: "zǒu", "nǐ hǎo", "jīfàn", "zou3", "ni3 hao3", "ni3hao3".
 * `want` is the number of characters, used to pick the right split of unspaced pinyin.
 */
export function parsePinyin(input: string, want?: number): Syllable[] {
  const text = String(input || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/u:|ü/g, 'v')
    .replace(/[^a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜv1-5\s']/g, ' ');
  const out: Syllable[] = [];
  for (const token of text.split(/[\s']+/).filter(Boolean)) {
    // Numbered syllables: each run of letters followed by an optional digit.
    if (/\d/.test(token)) {
      for (const m of token.matchAll(/([a-zv]+)([1-5]?)/g)) {
        const pieces = segment(m[1]);
        pieces.forEach((p, i) => out.push({ base: p, tone: i === pieces.length - 1 && m[2] ? Number(m[2]) : 5 }));
      }
      continue;
    }
    // Tone-marked: strip marks, remember each mark's position, then segment.
    let plain = '';
    const markAt: { pos: number; tone: number }[] = [];
    for (const ch of token) {
      const mk = MARKS[ch];
      if (mk) {
        markAt.push({ pos: plain.length, tone: mk[1] });
        plain += mk[0];
      } else plain += ch;
    }
    const remaining = want ? Math.max(1, want - out.length) : undefined;
    const pieces = markAt.length > 1 || !/\s/.test(text.trim()) ? segment(plain, remaining) : [plain];
    let start = 0;
    for (const p of pieces) {
      const end = start + p.length;
      const mk = markAt.find((m) => m.pos >= start && m.pos < end);
      out.push({ base: p, tone: mk ? mk.tone : 5 });
      start = end;
    }
  }
  return out.filter((s) => s.base);
}

/** "zou",3 -> "zǒu" (standard mark placement: a/e first, then o in "ou", else the last vowel). */
export function toMarked(s: Syllable): string {
  const b = s.base;
  if (s.tone < 1 || s.tone > 4) return b.replace(/v/g, 'ü');
  let idx = b.indexOf('a');
  if (idx < 0) idx = b.indexOf('e');
  if (idx < 0) idx = b.indexOf('ou');
  if (idx < 0) {
    for (let i = b.length - 1; i >= 0; i--) if ('iouv'.includes(b[i])) {
      idx = i;
      break;
    }
  }
  if (idx < 0) return b;
  const row = MARK_ROWS.find((r) => r[0] === b[idx]);
  const marked = row ? row[1][s.tone - 1] : b[idx];
  return (b.slice(0, idx) + marked + b.slice(idx + 1)).replace(/v/g, 'ü');
}

const ORD = ['', '1st', '2nd', '3rd', '4th', 'neutral'];
const SHAPE = ['', 'high and flat', 'rising, like a question', 'dip then rise', 'sharp fall', 'light and short'];
export const toneName = (t: number) => (t === 5 ? 'neutral tone' : `${ORD[t]} tone`);
export const toneHow = (t: number) => `${toneName(t)}: ${SHAPE[t] || ''}`;

function initialOf(base: string) {
  return INITIALS.find((i) => i && base.startsWith(i)) || '';
}

/** Tones that also count as right for target syllable i (third-tone and 不/一 sandhi, neutral tones). */
function acceptableTones(target: Syllable[], i: number, hanzi: string[]): number[] {
  const t = target[i];
  const next = target[i + 1];
  const ok = [t.tone];
  if (t.tone === 3 && next?.tone === 3) ok.push(2); // 你好 is said ní hǎo
  if (hanzi[i] === '不' && next?.tone === 4) ok.push(2);
  if (hanzi[i] === '不' && t.tone === 5) ok.push(4, 2); // 对不起: bu is light, bù is fine
  if (hanzi[i] === '一') ok.push(1, 2, 4);
  if (t.tone === 5 && i > 0) ok.push(target[i - 1].tone); // reduplicated 谢谢: xiè xiè is fine
  return ok;
}

export interface SyllableVerdict {
  target: Syllable;
  heard: Syllable | null;
  hanzi: string;
  score: number; // 0..1
  issue: 'ok' | 'tone' | 'sound' | 'near' | 'missing';
}

/** Align heard syllables to target syllables (edit distance) and score each target syllable. */
const NEAR = 0.8;
const CONFUSABLE = [['b', 'p', 'm', 'f', 'h'], ['d', 't', 'n', 'l'], ['g', 'k', 'h'], ['j', 'q', 'x'], ['z', 'c', 's', 'zh', 'ch', 'sh', 'r'], ['y', 'w', '']];
function confusable(a: string, b: string) {
  return CONFUSABLE.some((g) => g.includes(a) && g.includes(b));
}

export function compareSyllables(target: Syllable[], heard: Syllable[], targetHanzi: string) {
  const chars = [...targetHanzi.replace(/\s/g, '')];
  const hz = chars.length === target.length ? chars : target.map(() => '');
  const sim = (a: Syllable, b: Syllable, i: number) => {
    if (a.base === b.base) {
      if (acceptableTones(target, i, hz).includes(b.tone)) return 1;
      // a neutral-tone target said with a light-ish tone is a small slip; a toned target said wrong is a real error
      if (a.tone === 5) return 0.75;
      // an unmarked (neutral) syllable inside a longer word is usually just a quick, light reading
      if (b.tone === 5 && target.length > 1) return 0.6;
      return 0.3;
    }
    const sameInitial = initialOf(a.base) === initialOf(b.base);
    const sameFinal = a.base.slice(initialOf(a.base).length) === b.base.slice(initialOf(b.base).length);
    // Right final and right tone, initial from a confusable group (p/b/h, z/c/s, zh/ch/sh...):
    // speech models often lose a soft initial on one short syllable, so this is a near miss, not a fail.
    if (sameFinal && acceptableTones(target, i, hz).includes(b.tone) && confusable(initialOf(a.base), initialOf(b.base))) return NEAR;
    if (sameInitial || sameFinal) return 0.2 + (b.tone === a.tone ? 0.1 : 0);
    return 0;
  };
  const n = target.length;
  const m = heard.length;
  // cost table (maximise similarity, -0.15 per inserted/deleted syllable)
  const D: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) D[i][0] = D[i - 1][0];
  for (let j = 1; j <= m; j++) D[0][j] = D[0][j - 1] - 0.15;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      D[i][j] = Math.max(D[i - 1][j - 1] + sim(target[i - 1], heard[j - 1], i - 1), D[i - 1][j], D[i][j - 1] - 0.15);
  const verdicts: SyllableVerdict[] = [];
  let i = n;
  let j = m;
  let extra = 0;
  while (i > 0) {
    if (j > 0 && Math.abs(D[i][j] - (D[i - 1][j - 1] + sim(target[i - 1], heard[j - 1], i - 1))) < 1e-9) {
      const s = sim(target[i - 1], heard[j - 1], i - 1);
      const sameBase = target[i - 1].base === heard[j - 1].base;
      verdicts.unshift({ target: target[i - 1], heard: heard[j - 1], hanzi: hz[i - 1], score: s, issue: s >= 0.99 ? 'ok' : sameBase ? 'tone' : s === NEAR ? 'near' : 'sound' });
      i--;
      j--;
    } else if (j > 0 && Math.abs(D[i][j] - (D[i][j - 1] - 0.15)) < 1e-9) {
      extra++;
      j--;
    } else {
      verdicts.unshift({ target: target[i - 1], heard: null, hanzi: hz[i - 1], score: 0, issue: 'missing' });
      i--;
    }
  }
  extra += j;
  const raw = n ? verdicts.reduce((a, v) => a + v.score, 0) / n : 0;
  const accuracy = Math.max(0, raw - 0.1 * extra);
  return { verdicts, accuracy, extra };
}

export interface ToneGrade {
  score: number;
  heard: string;
  feedback: string;
  verdicts: SyllableVerdict[];
}

/**
 * Combine the blind transcript with the model's clarity score.
 * Accuracy (syllables + tones) dominates; clarity only shades a correct attempt.
 */
export function gradeTranscript(opts: {
  targetHanzi: string;
  targetPinyin: string;
  heardPinyin: string;
  heardHanzi: string;
  clarity: number;
  pitch?: PitchTrack;
}): ToneGrade & { contours: Contour[] | null; modelPinyin: string } {
  const want = [...opts.targetHanzi.replace(/\s/g, '')].length;
  const target = parsePinyin(opts.targetPinyin, want);
  const heard = parsePinyin(opts.heardPinyin);
  const modelPinyin = heard.map((h) => h.base + h.tone).join(' ');
  // Measured pitch overrules the model's tone where the contour is clear.
  const contours = contourTones(opts.pitch, heard.length);
  if (contours) heard.forEach((h, i) => (h.tone = resolveTone(h.tone, contours[i], heard.length === 1)));
  const heardMarked = heard.map(toMarked).join(' ');
  // The model's characters only describe what it heard if the measured tones agree with it.
  const retoned = heard.map((h) => h.base + h.tone).join(' ') !== modelPinyin;
  const heardLabel = [retoned ? '' : opts.heardHanzi, heardMarked].filter(Boolean).join(' ').trim();
  const targetMarked = target.map(toMarked).join(' ');

  if (!heard.length) {
    return {
      score: 0,
      heard: opts.heardHanzi || '',
      feedback: `Didn't catch a word. Hold SPACE and say ${opts.targetHanzi} ${targetMarked} clearly.`,
      verdicts: [],
      contours: null,
      modelPinyin,
    };
  }

  const { verdicts, accuracy } = compareSyllables(target, heard, opts.targetHanzi);
  const clarity = Math.max(0, Math.min(100, Number(opts.clarity) || 0)) / 100;
  // Perfect syllables + tones with clarity 100 -> 100; clarity 60 -> 90. A single wrong tone
  // on a one-syllable word caps at 30, on a two-syllable word at ~65: both below the 70% pass.
  const score = Math.round(100 * accuracy * (0.75 + 0.25 * clarity));

  const bad = verdicts.filter((v) => v.issue !== 'ok');
  let feedback: string;
  if (!bad.length) {
    const lastToned = [...target].reverse().find((t) => t.tone !== 5);
    feedback =
      score >= 90
        ? `Spot on! ${opts.targetHanzi} ${targetMarked}${lastToned ? `, clean ${toneName(lastToned.tone)}` : ''}.`
        : `Right word and tones. Say ${opts.targetHanzi} a bit more clearly.`;
  } else {
    const v = bad.find((b) => b.issue === 'tone') || bad.find((b) => b.issue !== 'near') || bad[0];
    const whole = target.length === 1;
    const label = v.hanzi ? (whole ? opts.targetHanzi : v.hanzi) : opts.targetHanzi;
    const want1 = toMarked(v.target);
    if (v.issue === 'tone' && v.heard && score >= 70) {
      feedback = `Passed. Give ${label} its full ${toneHow(v.target.tone)}: ${want1}.`;
    } else if (v.issue === 'tone' && v.heard) {
      feedback = `You said ${toMarked(v.heard)} (${toneName(v.heard.tone)}); ${label} is ${want1}, ${toneHow(v.target.tone)}.`;
    } else if (v.issue === 'near' && v.heard) {
      const ini = initialOf(v.target.base);
      feedback = `Good tone! It sounded a little like ${toMarked(v.heard)}: start ${label} with a crisp "${ini || v.target.base[0]}", ${want1}.`;
    } else if (v.issue === 'sound' && v.heard) {
      const ini = initialOf(v.target.base);
      const tip = ini && ini !== initialOf(v.heard.base) ? ` Start with "${ini}".` : '';
      feedback = `You said ${heardLabel}, not ${opts.targetHanzi} ${targetMarked}.${tip}`;
    } else {
      feedback = `Missing ${label} ${want1}. Say the whole word: ${opts.targetHanzi} ${targetMarked}.`;
    }
  }
  return { score: Math.max(0, Math.min(100, score)), heard: heardLabel, feedback, verdicts, contours, modelPinyin };
}

/* ------------------------------------------------------------------------------------------
 * Pitch-contour tone check.
 * The client sends an F0 track (10 ms frames). Language models are poor at hearing tones in
 * one isolated syllable, but the contour is plain physics: a 4th tone falls hard, a 2nd rises,
 * a 3rd dips (or sits low), a 1st sits high and level. We only overrule the model when the
 * contour is clear.
 * ---------------------------------------------------------------------------------------- */

export interface PitchTrack {
  f0: number[];
  rms: number[];
  speakerF0?: number;
}

export interface Contour {
  shape: 'fall' | 'soft-fall' | 'rise' | 'dip' | 'level' | 'unclear';
  /** Tones this contour is consistent with. */
  tones: number[];
  /** Mean pitch of the syllable in semitones above (+) or below (-) the speaker reference; null if unknown. */
  register: number | null;
  meanHz: number;
}

const st = (hz: number, ref: number) => 12 * Math.log2(hz / ref);

function median(a: number[]) {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

/** Split the voiced frames into `n` syllable segments of Hz values. */
function segmentsOf(p: PitchTrack, n: number): number[][] {
  const peak = Math.max(0, ...p.rms);
  const voiced = p.f0.map((f, i) => f > 60 && f < 500 && (p.rms[i] ?? 0) > peak * 0.12);
  // voiced runs, bridging gaps shorter than 30 ms
  let runs: [number, number][] = [];
  let i = 0;
  while (i < voiced.length) {
    if (!voiced[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < voiced.length && (voiced[j] || (voiced.slice(j, j + 3).some(Boolean) && j + 1 < voiced.length))) j++;
    runs.push([i, j]);
    i = j;
  }
  runs = runs.filter(([a, b]) => b - a >= 2);
  if (!runs.length) return [];
  // too many runs: merge across the smallest gap
  while (runs.length > n) {
    let g = 0;
    for (let k = 1; k < runs.length - 1; k++) if (runs[k + 1][0] - runs[k][1] < runs[g + 1][0] - runs[g][1]) g = k;
    runs.splice(g, 2, [runs[g][0], runs[g + 1][1]]);
  }
  // too few: split the longest run in half
  while (runs.length < n) {
    let L = 0;
    runs.forEach((r, k) => (r[1] - r[0] > runs[L][1] - runs[L][0] ? (L = k) : 0));
    const [a, b] = runs[L];
    if (b - a < 10) break;
    const m = Math.floor((a + b) / 2);
    runs.splice(L, 1, [a, m], [m, b]);
  }
  return runs.map(([a, b]) => p.f0.slice(a, b).filter((f, k) => voiced[a + k]));
}

function classify(hz: number[], ref: number | null): Contour {
  const meanHz = hz.length ? hz.reduce((a, b) => a + b, 0) / hz.length : 0;
  if (hz.length < 5) return { shape: 'unclear', tones: [], register: null, meanHz };
  const r0 = median(hz);
  let s = hz.map((h) => st(h, r0));
  // 5-point median filter, then drop octave jumps
  const sm = s.map((_, k) => median(s.slice(Math.max(0, k - 2), k + 3)));
  s = sm.filter((v, k) => Math.abs(v - s[k]) < 4 || Math.abs(v) < 4);
  // trim noisy edges
  const trim = Math.max(1, Math.floor(s.length * 0.05));
  if (s.length > 8) s = s.slice(trim, s.length - trim);
  const q = Math.max(1, Math.floor(s.length / 4));
  const start = s.slice(0, q).reduce((a, b) => a + b, 0) / q;
  const end = s.slice(-q).reduce((a, b) => a + b, 0) / q;
  let minV = Infinity;
  let minK = 0;
  s.forEach((v, k) => (v < minV ? ((minV = v), (minK = k)) : 0));
  const minPos = s.length > 1 ? minK / (s.length - 1) : 0.5;
  const range = Math.max(...s) - minV;
  const register = ref ? st(meanHz, ref) : null;

  const fall = start - end;
  const rise = end - start;
  const dip = Math.min(start, end) - minV;
  let shape: Contour['shape'];
  let tones: number[];
  if (fall >= 5 && minPos >= 0.55) [shape, tones] = ['fall', [4]];
  else if ((dip >= 1.2 || (start - minV >= 1.5 && end - minV >= 0.8)) && minPos > 0.15 && minPos < 0.85) [shape, tones] = ['dip', [3]];
  else if (rise >= 3.5 && minPos <= 0.45) [shape, tones] = ['rise', [2, 3]];
  else if (fall >= 2 && minPos >= 0.55) [shape, tones] = ['soft-fall', [3, 4]];
  else if (range < 2.5) [shape, tones] = ['level', [1, 3, 5]];
  else [shape, tones] = ['unclear', []];
  return { shape, tones, register, meanHz };
}

/** Classify each of `n` syllables. Reference pitch: speaker baseline, else the utterance median. */
export function contourTones(p: PitchTrack | undefined, n: number): Contour[] | null {
  if (!p || !Array.isArray(p.f0) || !Array.isArray(p.rms) || n < 1 || n > 6) return null;
  const segs = segmentsOf(p, n);
  if (segs.length !== n) return null;
  const all = segs.flat();
  const ref = p.speakerF0 && p.speakerF0 > 60 ? p.speakerF0 : n > 1 ? median(all) : null;
  return segs.map((h) => classify(h, ref));
}

/**
 * Decide the tone for one syllable from the model's guess and the measured contour.
 * Conservative: the contour only overrules the model when it clearly contradicts it.
 */
export function resolveTone(modelTone: number, c: Contour | undefined, solo = false): number {
  if (!c || !c.tones.length) return modelTone;
  // Register: vs the speaker reference, else absolute. Measured with male and female voices:
  // a level 1st tone sits ~130 Hz (male) to ~265 Hz (female), a low 3rd ~95 Hz to ~160 Hz,
  // so only the extremes are safe without a reference.
  const high = c.register != null ? c.register >= 1.5 : c.meanHz >= 230;
  const low = c.register != null ? c.register <= -1.5 : c.meanHz > 0 && c.meanHz <= 110;
  switch (c.shape) {
    case 'level':
      if (high && modelTone !== 5) return 1;
      if (low && modelTone !== 5) return 3;
      // a word said on its own with a flat pitch is not a rising or falling tone
      if (solo && (modelTone === 2 || modelTone === 4)) return 1;
      if (solo && modelTone === 3 && c.register != null && c.register >= 0) return 1;
      return modelTone;
    case 'fall':
      return c.tones.includes(modelTone) ? modelTone : 4;
    case 'dip':
      return 3;
    case 'rise':
      if (modelTone === 3) return high ? 2 : 3;
      return 2;
    case 'soft-fall':
      // a fall of 2+ semitones is not a level 1st tone
      if (modelTone === 1) return high ? 4 : 3;
      return modelTone;
    default:
      return modelTone;
  }
}
