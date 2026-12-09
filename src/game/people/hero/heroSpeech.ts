// Speech shapes for the hero person: a Mandarin line written in pinyin becomes a track of mouth shapes.
//
// A syllable is an initial and a final. Each becomes one or more targets (jaw, lip parting, rounding, spreading,
// closure ...) with a time and a dominance per channel; the mouth at any instant is the dominance-weighted mean of
// the targets near it (the Cohen and Massaro model of coarticulation). So a rounded vowel reaches back into the
// consonant before it, the jaw moves as a slow carrier while the lips move fast, and a bilabial (b, p, m) always
// shuts the lips whatever its neighbours want. The track is a function of time alone, so any frame can be asked
// for on its own.
//
// Channels are the face's expression shapes (tools/people/hero/build_body.py, EXPR): jawOpen, lipsPart, pucker,
// funnel, press, wide, upperUp, lowerDown.

export const SPEECH_CHANNELS = ['jawOpen', 'lipsPart', 'pucker', 'funnel', 'press', 'wide', 'upperUp', 'lowerDown'] as const;
const NC = SPEECH_CHANNELS.length;
type Shape = [number, number, number, number, number, number, number, number];
const J = 0, PA = 1, PU = 2, FU = 3, PR = 4, WI = 5, UP = 6, LO = 7;

function shape(o: Partial<Record<(typeof SPEECH_CHANNELS)[number], number>>): Shape {
  return SPEECH_CHANNELS.map((c) => o[c] ?? 0) as Shape;
}

// Vowel and coda targets. Amounts are for conversational speech: nobody opens to the full shape.
const V: Record<string, Shape> = {
  a: shape({ jawOpen: 0.50, lipsPart: 0.45, lowerDown: 0.15 }),
  o: shape({ jawOpen: 0.30, funnel: 0.50, pucker: 0.18, lipsPart: 0.2 }),
  e: shape({ jawOpen: 0.26, lipsPart: 0.38, wide: 0.12 }),
  E: shape({ jawOpen: 0.30, lipsPart: 0.42, wide: 0.25 }), // the e of ie, ye, ei
  i: shape({ jawOpen: 0.09, lipsPart: 0.38, wide: 0.50 }),
  I: shape({ jawOpen: 0.07, lipsPart: 0.32, wide: 0.22 }), // the buzzed vowel of zi, ci, si, zhi, chi, shi, ri
  u: shape({ jawOpen: 0.10, pucker: 0.65, funnel: 0.22, lipsPart: 0.08 }),
  v: shape({ jawOpen: 0.07, pucker: 0.55, funnel: 0.38, lipsPart: 0.08 }), // u-umlaut
  r: shape({ jawOpen: 0.26, funnel: 0.22, lipsPart: 0.3 }), // er
  n: shape({ jawOpen: 0.08, lipsPart: 0.25, wide: 0.08 }),
  g: shape({ jawOpen: 0.16, lipsPart: 0.28 }), // ng
};
// Initials: [shape, which channels it insists on (dominance), length in seconds]
interface Cons { s: Shape; dom: number[]; len: number }
const lips = [2.2, 3.0, 1.2, 1.0, 3.0, 1.0, 1.5, 1.5]; // lips that must meet take the jaw with them
const light = [0.35, 0.6, 0.25, 0.25, 0.6, 0.35, 0.4, 0.4];
const C: Record<string, Cons> = {
  b: { s: shape({ press: 0.55, jawOpen: 0.02 }), dom: lips, len: 0.075 },
  p: { s: shape({ press: 0.65, jawOpen: 0.02 }), dom: lips, len: 0.095 },
  m: { s: shape({ press: 0.45, jawOpen: 0.02 }), dom: lips, len: 0.085 },
  f: { s: shape({ jawOpen: 0.05, upperUp: 0.30, press: 0.18, lipsPart: 0.1 }), dom: [1.4, 2.2, 1.2, 1.0, 2.0, 1.0, 1.5, 1.5], len: 0.09 },
  d: { s: shape({ jawOpen: 0.10, lipsPart: 0.30 }), dom: light, len: 0.055 },
  t: { s: shape({ jawOpen: 0.10, lipsPart: 0.32 }), dom: light, len: 0.08 },
  n: { s: shape({ jawOpen: 0.09, lipsPart: 0.28 }), dom: light, len: 0.065 },
  l: { s: shape({ jawOpen: 0.14, lipsPart: 0.32 }), dom: light, len: 0.06 },
  g: { s: shape({ jawOpen: 0.15, lipsPart: 0.26 }), dom: light, len: 0.055 },
  k: { s: shape({ jawOpen: 0.15, lipsPart: 0.28 }), dom: light, len: 0.085 },
  h: { s: shape({ jawOpen: 0.18, lipsPart: 0.30 }), dom: light.map((x) => x * 0.5), len: 0.07 },
  j: { s: shape({ jawOpen: 0.07, lipsPart: 0.34, wide: 0.42 }), dom: [0.6, 1, 0.8, 0.8, 1, 1.2, 0.5, 0.5], len: 0.07 },
  q: { s: shape({ jawOpen: 0.07, lipsPart: 0.36, wide: 0.42 }), dom: [0.6, 1, 0.8, 0.8, 1, 1.2, 0.5, 0.5], len: 0.1 },
  x: { s: shape({ jawOpen: 0.07, lipsPart: 0.34, wide: 0.40 }), dom: [0.6, 1, 0.8, 0.8, 1, 1.2, 0.5, 0.5], len: 0.1 },
  zh: { s: shape({ jawOpen: 0.09, lipsPart: 0.30, funnel: 0.34 }), dom: [0.6, 1, 0.6, 1.2, 1, 0.8, 0.5, 0.5], len: 0.07 },
  ch: { s: shape({ jawOpen: 0.09, lipsPart: 0.32, funnel: 0.36 }), dom: [0.6, 1, 0.6, 1.2, 1, 0.8, 0.5, 0.5], len: 0.1 },
  sh: { s: shape({ jawOpen: 0.09, lipsPart: 0.30, funnel: 0.36 }), dom: [0.6, 1, 0.6, 1.2, 1, 0.8, 0.5, 0.5], len: 0.1 },
  r: { s: shape({ jawOpen: 0.10, lipsPart: 0.28, funnel: 0.30 }), dom: [0.6, 1, 0.6, 1.2, 1, 0.8, 0.5, 0.5], len: 0.07 },
  z: { s: shape({ jawOpen: 0.06, lipsPart: 0.32, wide: 0.26 }), dom: [0.6, 1, 0.5, 0.5, 1, 0.9, 0.5, 0.5], len: 0.07 },
  c: { s: shape({ jawOpen: 0.06, lipsPart: 0.34, wide: 0.26 }), dom: [0.6, 1, 0.5, 0.5, 1, 0.9, 0.5, 0.5], len: 0.1 },
  s: { s: shape({ jawOpen: 0.06, lipsPart: 0.32, wide: 0.26 }), dom: [0.6, 1, 0.5, 0.5, 1, 0.9, 0.5, 0.5], len: 0.1 },
};
// Finals as vowel sequences (after normalising spelling: see parse()).
const FINALS: Record<string, string> = {
  a: 'a', o: 'o', e: 'e', i: 'i', u: 'u', v: 'v', er: 'r', ai: 'aE', ei: 'Ei', ao: 'ao', ou: 'ou', an: 'an', en: 'en', ang: 'ag', eng: 'eg', ong: 'ug',
  ia: 'ia', ie: 'iE', iao: 'iao', iu: 'iou', iou: 'iou', uei: 'uEi', uen: 'uen', ian: 'iEn', in: 'in', iang: 'iag', ing: 'ig', iong: 'vug',
  ua: 'ua', uo: 'uo', uai: 'uaE', ui: 'uEi', uan: 'uan', un: 'uen', uang: 'uag', ueng: 'ueg',
  ve: 'vE', van: 'vEn', vn: 'vn', I: 'I', ê: 'E',
};
const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's'];
const TONE_MARKS: Record<string, [string, number]> = {};
[['a', 'āáǎà'], ['e', 'ēéěè'], ['i', 'īíǐì'], ['o', 'ōóǒò'], ['u', 'ūúǔù'], ['v', 'ǖǘǚǜ']].forEach(([b, m]) => [...m].forEach((ch, i) => (TONE_MARKS[ch] = [b, i + 1])));

export interface Syllable { text: string; initial: string; final: string; tone: number; start: number; end: number }

/** One pinyin syllable ('hao3', 'hǎo', 'nü3', 'lv4') -> initial, final (keys of FINALS), tone (1..4, 5 neutral). */
export function parse(raw: string): { initial: string; final: string; tone: number } | null {
  let tone = 5;
  let s = '';
  for (const ch of raw.toLowerCase()) {
    if (TONE_MARKS[ch]) { s += TONE_MARKS[ch][0]; tone = TONE_MARKS[ch][1]; }
    else if (ch >= '1' && ch <= '5') tone = Number(ch);
    else if (ch === 'ü') s += 'v';
    else if ((ch >= 'a' && ch <= 'z') || ch === 'ê') s += ch;
  }
  if (!s) return null;
  s = s.replace('u:', 'v');
  let initial = '';
  // y and w are spellings of a syllable that starts with i, u or u-umlaut
  if (s[0] === 'y') {
    if (s.startsWith('yu')) s = 'v' + s.slice(2);
    else if (s.startsWith('yi')) s = s.slice(1);
    else s = 'i' + s.slice(1);
  } else if (s[0] === 'w') {
    s = s.startsWith('wu') ? s.slice(1) : 'u' + s.slice(1);
  } else {
    initial = INITIALS.find((i) => s.startsWith(i)) ?? '';
    s = s.slice(initial.length);
    if ('jqx'.includes(initial) && initial && s[0] === 'u') s = 'v' + s.slice(1);
    if (['z', 'c', 's', 'zh', 'ch', 'sh', 'r'].includes(initial) && s === 'i') s = 'I';
    if (initial && s === 'o' && 'bpmf'.includes(initial)) s = 'uo';
  }
  if (s === 'ue') s = 've';
  if (!s) s = initial === 'm' || initial === 'n' ? 'I' : 'e'; // 'm', 'n', 'ng' as whole syllables
  if (!FINALS[s]) {
    // erhua and odd spellings: drop a trailing r, else fall back to the first vowel found
    if (s.endsWith('r') && FINALS[s.slice(0, -1)]) s = s.slice(0, -1);
    else s = [...s].find((ch) => 'aeiouv'.includes(ch)) ?? 'e';
  }
  return { initial, final: s, tone };
}

interface Target { t: number; s: Shape; dom: number[]; theta: number[] }

export interface SpeechTrack {
  duration: number;
  syllables: Syllable[];
  /** Time at which a question ends (its last syllable), or -1. */
  question: number;
  /** Mouth shape at time t into `out` (NC values, added on top of the resting face). */
  sample(t: number, out: Float32Array): void;
  /** Index of the syllable being spoken at t, or -1. */
  syllableAt(t: number): number;
  /** 0..1: how loud the voice is at t (for the head and brows to follow). */
  energy(t: number): number;
}

export interface SpeechOptions {
  /** Syllables per second (4.5 is brisk conversation; 3.2 is speaking to a learner). */
  rate?: number;
  /** How wide she opens (0.7 mumbling .. 1.3 calling across the street). */
  effort?: number;
}

// how quickly each channel lets go of a target (1/s): the jaw is heavy and slow, the lips quick
const THETA_V = [9, 13, 12, 12, 16, 12, 14, 14];
const THETA_C = [14, 26, 16, 16, 30, 18, 22, 22];
const TONE_LEN = [1, 1.0, 1.05, 1.22, 0.86, 0.62];
const SR = 120; // samples per second of the baked track

/** Bake a line of pinyin. Syllables are separated by spaces or apostrophes; , . ? ! ; make pauses. */
export function buildSpeech(text: string, o: SpeechOptions = {}): SpeechTrack {
  const rate = o.rate ?? 3.6, effort = o.effort ?? 1;
  const targets: Target[] = [];
  const syl: Syllable[] = [];
  let t = 0.12; // a breath before the first sound
  const tokens = text.match(/[,.?!;，。？！；、]|[^\s',.?!;，。？！；、]+/g) ?? [];
  let question = -1;
  for (const tok of tokens) {
    if (/^[,;，；、]$/.test(tok)) { t += 0.22; continue; }
    if (/^[.?!。？！]$/.test(tok)) { if (tok === '?' || tok === '？') question = t; t += 0.38; continue; }
    const p = parse(tok);
    if (!p) continue;
    const base = (1 / rate) * TONE_LEN[p.tone];
    const c = C[p.initial];
    const cl = c ? Math.min(c.len, base * 0.42) : 0;
    const fin = FINALS[p.final];
    const fl = Math.max(base - cl, 0.07);
    const start = t;
    if (c) targets.push({ t: t + cl * 0.5, s: c.s, dom: c.dom, theta: THETA_C });
    // vowels share the rest; the main vowel (most open) takes the most
    const open = [...fin].map((k) => V[k][J] + 0.08);
    const tot = open.reduce((a, b) => a + b, 0);
    let tv = t + cl;
    [...fin].forEach((k, i) => {
      const d = (fl * open[i]) / tot;
      const s = V[k].map((x, ch) => x * (ch === J || ch === PA || ch === LO ? effort : 1)) as Shape;
      const coda = k === 'n' || k === 'g';
      // neutral-tone syllables are swallowed: smaller, flatter
      const gain = p.tone === 5 ? 0.75 : 1;
      targets.push({ t: tv + d * 0.5, s: s.map((x) => x * gain) as Shape, dom: s.map((_, ch) => (coda ? 0.45 : 1.0) * (ch === J ? 1.3 : 1)), theta: THETA_V });
      tv += d;
    });
    t = tv;
    syl.push({ text: tok, initial: p.initial, final: p.final, tone: p.tone, start, end: t });
  }
  const duration = t + 0.18;
  // silence wants the mouth at rest, weakly, everywhere: it wins only when no sound is near
  const n = Math.ceil(duration * SR) + 1;
  const data = new Float32Array(n * NC);
  const energy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ti = i / SR;
    for (let ch = 0; ch < NC; ch++) {
      let num = 0, den = 0.06; // the rest target: shape 0, dominance 0.06
      for (const g of targets) {
        const dt = Math.abs(ti - g.t);
        if (dt > 0.45) continue;
        const d = g.dom[ch] * Math.exp(-g.theta[ch] * dt);
        num += d * g.s[ch];
        den += d;
      }
      data[i * NC + ch] = num / den;
    }
    let e = 0;
    for (const s of syl) if (ti >= s.start - 0.03 && ti <= s.end + 0.05) e = Math.max(e, s.tone === 5 ? 0.55 : s.tone === 4 ? 1 : 0.8);
    energy[i] = e;
  }
  // a short smoothing of the energy so the head does not twitch per syllable
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < n - 1; i++) energy[i] = (energy[i - 1] + 2 * energy[i] + energy[i + 1]) / 4;
  return {
    duration, syllables: syl, question,
    sample(tt, out) {
      const x = Math.min(Math.max(tt, 0), duration) * SR;
      const i = Math.min(Math.floor(x), n - 2), f = x - i;
      for (let ch = 0; ch < NC; ch++) out[ch] = data[i * NC + ch] * (1 - f) + data[(i + 1) * NC + ch] * f;
    },
    syllableAt(tt) {
      for (let i = 0; i < syl.length; i++) if (tt >= syl[i].start && tt < syl[i].end) return i;
      return -1;
    },
    energy(tt) {
      const i = Math.min(Math.max(Math.round(tt * SR), 0), n - 1);
      return energy[i];
    },
  };
}
