import React, { useEffect, useRef } from 'react';
import { Volume2 } from 'lucide-react';

/*
 * HeadCard: the one "say this word" card, pinned just above the player's head.
 * Flat dark card, hanzi + pinyin + meaning, a tiny tone-contour glyph, and a measuring strip
 * (live mic level while SPACE is held, then score meter + tone overlay).
 */

export const HC_PASS = '#5fd38a';
export const HC_FAIL = '#ff7b6b';
const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const BG = 'rgba(0,0,0,0.72)';

const CSS = `
@keyframes hc-in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
@keyframes hc-out { from { opacity: 1; transform: none } to { opacity: 0; transform: translateY(-6px) } }
@keyframes hc-check { from { stroke-dashoffset: 14 } to { stroke-dashoffset: 0 } }
@keyframes hc-dot { 0%,100% { opacity: 1 } 50% { opacity: 0.3 } }
.hc-in { animation: hc-in 180ms cubic-bezier(0.2,0.8,0.2,1) both }
.hc-out { animation: hc-out 180ms ease-in 900ms both }
.hc-fill { transition: transform 420ms cubic-bezier(0.2,0.8,0.2,1), background-color 200ms ease-out }
@media (prefers-reduced-motion: reduce) {
  .hc-in, .hc-out { animation-name: none !important }
  .hc-out { opacity: 0; transition: opacity 1ms 900ms }
  .hc-fill { transition: none !important }
  .hc-card svg path { animation: none !important }
}
`;

/* ---------------------------------------------------------------- head anchor */

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Pins a fixed element just above the player's head every frame (window.__zbHead from the engine),
 * clamped to the viewport. If the vehicle prompt is up it stacks above it instead of overlapping.
 */
export function useHeadAnchor(ref: React.RefObject<HTMLElement | null>, gap = 4) {
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = ref.current;
      if (!el) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const h = window.__zbHead;
      let x = h?.visible ? h.x : W / 2;
      // The engine projects a point a little above the hair; pull down in proportion to the viewport.
      let y = h?.visible ? h.y - gap + H * 0.02 : H * 0.42;
      const vp = document.getElementById('vehicle-prompt');
      if (vp && vp !== el) {
        const r = vp.getBoundingClientRect();
        if (r.height > 0) y = Math.min(y, r.top - 8);
      }
      const box = el.getBoundingClientRect();
      const w = box.width;
      const ht = box.height;
      x = clamp(x, w / 2 + 12, W - w / 2 - 12);
      y = clamp(y, ht + 12, H - 24);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [ref, gap]);
}

/* ---------------------------------------------------------------- shell */

export const HeadCard: React.FC<{
  id?: string;
  leaving?: boolean;
  children: React.ReactNode;
  'data-target-hanzi'?: string;
}> = ({ id = 'head-card', leaving, children, ...rest }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  useHeadAnchor(ref);
  return (
    <div
      id={id}
      ref={ref}
      {...rest}
      className="hc-card fixed left-0 top-0 z-40 select-none"
      style={{ willChange: 'transform', transform: 'translate(-9999px,-9999px)' }}
    >
      <style>{CSS}</style>
      <div
        className={leaving ? 'hc-out' : 'hc-in'}
        style={{ zoom: 'clamp(1, calc(var(--hud, 1.35) * 0.78), 1.12)' as unknown as number, fontFamily: SANS }}
      >
        <div className="pointer-events-auto text-white" style={{ width: 248, background: BG, borderRadius: 8, padding: '12px 14px 11px' }}>
          {children}
        </div>
        {/* caret */}
        <div className="mx-auto" style={{ width: 0, height: 0, borderLeft: '6px solid transparent', borderRight: '6px solid transparent', borderTop: `6px solid ${BG}` }} />
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- word row */

export const WordRow: React.FC<{ hanzi: string; pinyin: string; english: string; onListen?: () => void; status?: React.ReactNode }> = ({
  hanzi,
  pinyin,
  english,
  onListen,
  status,
}) => {
  const tones = tonesOf(pinyin, hanzi.length);
  return (
    <div className="flex items-center gap-3">
      <span className="font-cn leading-none shrink-0" style={{ fontSize: hanzi.length > 2 ? 34 : 42, fontWeight: 900, letterSpacing: '0.02em' }}>
        {hanzi}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[17px] font-bold leading-none whitespace-nowrap">{pinyin}</span>
          <ToneGlyph tones={tones} />
        </div>
        <div className="text-[12px] leading-tight mt-1 text-white/55 truncate">{english}</div>
      </div>
      {status ?? (onListen && (
        <button
          onClick={onListen}
          className="w-6 h-6 -mr-1 flex items-center justify-center shrink-0 cursor-pointer text-white/45 hover:text-white"
          title="Listen"
          aria-label="Listen"
        >
          <Volume2 className="w-[15px] h-[15px]" />
        </button>
      ))}
    </div>
  );
};

/** Subtle keycap, e.g. SPACE / 1. */
export const Keycap: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span
    className="inline-flex items-center justify-center leading-none text-white/80 align-middle"
    style={{ minWidth: 18, height: 17, padding: '0 5px', fontSize: 9.5, fontWeight: 700, letterSpacing: '0.06em', border: '1px solid rgba(255,255,255,0.28)', borderBottomWidth: 2, borderRadius: 4 }}
  >
    {children}
  </span>
);

/** The animated check used on a pass. */
export const Check: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
    <path d="M2.5 7.4l2.8 2.8L11.5 4" fill="none" stroke={HC_PASS} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="14" style={{ animation: 'hc-check 260ms ease-out 120ms both' }} />
  </svg>
);

/* ---------------------------------------------------------------- tones */

const MARKS: Record<string, number> = {};
['āēīōūǖ', 'áéíóúǘ', 'ǎěǐǒǔǚ', 'àèìòùǜ'].forEach((set, i) => [...set].forEach((c) => (MARKS[c] = i + 1)));

/** Tone numbers per syllable from tone-marked pinyin; unmarked syllables are neutral (5). */
export function tonesOf(pinyin: string, count: number): number[] {
  const sylls = pinyin
    .toLowerCase()
    .split(/[\s'’\-·]+/)
    .filter((s) => /[a-zü]/.test(s.normalize('NFD').replace(/[̀-ͯ]/g, '')));
  const out: number[] = [];
  for (const s of sylls) {
    const marks = [...s].map((c) => MARKS[c]).filter(Boolean);
    // A run-together word ("nǐhǎo") carries one mark per syllable.
    if (marks.length > 1) out.push(...marks);
    else out.push(marks[0] ?? 5);
  }
  while (out.length < count) out.push(5);
  return out.slice(0, Math.max(count, 1));
}

/** Chao-style pitch level (1 low .. 5 high) of a tone at t in [0, 1]. */
function toneLevel(tone: number, t: number): number {
  switch (tone) {
    case 1:
      return 5 - 0.1 * t;
    case 2:
      return 3 - 0.3 * Math.sin(Math.PI * t * 0.6) + 2.2 * Math.pow(t, 1.8);
    case 3:
      return t < 0.55 ? 2 - Math.pow(t / 0.55, 0.8) : 1 + 3 * Math.pow((t - 0.55) / 0.45, 1.5);
    case 4:
      return 5 - 4 * Math.pow(t, 1.3);
    default:
      return 3 - 0.6 * t;
  }
}

const SAMPLES = 16;
/** Target contour as [x 0..1, level] points, syllables laid end to end. */
function targetContour(tones: number[]): [number, number][] {
  const n = tones.length;
  const pts: [number, number][] = [];
  tones.forEach((tone, i) => {
    for (let k = 0; k <= SAMPLES; k++) {
      const t = k / SAMPLES;
      pts.push([(i + t * 0.86 + 0.07) / n, toneLevel(tone, t)]);
    }
  });
  return pts;
}

/** Tiny tone letter(s): the contour run into a faint vertical pitch staff, Chao style. */
export const ToneGlyph: React.FC<{ tones: number[] }> = ({ tones }) => {
  const CW = 14;
  const W = CW * tones.length + 1;
  const H = 14;
  const y = (lv: number) => (H - 1.5 - ((lv - 1) / 4) * (H - 3)).toFixed(2);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="shrink-0" aria-label={`tone ${tones.join(' ')}`}>
      {tones.map((tone, i) => {
        const x0 = i * CW + 1;
        let d = '';
        for (let k = 0; k <= 10; k++) d += `${k ? 'L' : 'M'}${(x0 + (k / 10) * 9).toFixed(2)} ${y(toneLevel(tone, k / 10))}`;
        return (
          <g key={i}>
            <line x1={x0 + 11} x2={x0 + 11} y1={1} y2={H - 1} stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
            <path d={d} fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      })}
    </svg>
  );
};

/* ---------------------------------------------------------------- live level */

/** Draws the rolling mic level as thin mirrored bars, newest on the right. */
export function drawLevel(canvas: HTMLCanvasElement | null, history: number[]) {
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  if (canvas.width !== Math.round(cw * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, cw, ch);
  const step = 4;
  const n = Math.floor(cw / step);
  const mid = ch / 2;
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < n; i++) {
    const v = history[history.length - n + i] ?? 0;
    const h = Math.max(1, v * (ch - 2));
    g.fillRect(i * step, mid - h / 2, 2, h);
  }
}

export const LevelStrip = React.forwardRef<HTMLCanvasElement, { dim?: boolean }>(({ dim }, ref) => (
  <canvas ref={ref} className="block w-full" style={{ height: 22, opacity: dim ? 0.3 : 1, transition: 'opacity 160ms ease-out' }} />
));
LevelStrip.displayName = 'LevelStrip';

/* ---------------------------------------------------------------- result */

/** Slim score meter with a hairline pass tick. */
export const ScoreMeter: React.FC<{ score: number; pass: number; passed: boolean }> = ({ score, pass, passed }) => {
  const [shown, setShown] = React.useState(0);
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(score));
    return () => cancelAnimationFrame(r);
  }, [score]);
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex-1 h-[3px]" style={{ background: 'rgba(255,255,255,0.14)', borderRadius: 2 }}>
        <div
          className="hc-fill absolute inset-0 origin-left"
          style={{ transform: `scaleX(${shown / 100})`, background: passed ? HC_PASS : HC_FAIL, borderRadius: 2 }}
        />
        <div className="absolute w-px bg-white/80" style={{ left: `${pass}%`, top: -4, bottom: -4 }} title={`${pass}% to pass`} />
      </div>
      <span className="text-[12px] font-bold tabular-nums leading-none w-7 text-right" style={{ color: passed ? HC_PASS : HC_FAIL }}>
        {score}
      </span>
    </div>
  );
};

type Pitch = { f0: number[]; rms: number[]; speakerF0?: number };

/** The learner's pitch as [x 0..1, level] runs (gaps where unvoiced), aligned to the target's mean. */
function detectedContour(pitch: Pitch, target: [number, number][]): [number, number][][] {
  const f0 = pitch.f0;
  const maxR = Math.max(0, ...pitch.rms);
  const voiced = f0.map((v, i) => (v > 0 && (pitch.rms[i] ?? 0) > maxR * 0.08 ? v : 0));
  const first = voiced.findIndex((v) => v > 0);
  let last = -1;
  for (let i = voiced.length - 1; i >= 0; i--) if (voiced[i] > 0) { last = i; break; }
  if (first < 0 || last - first < 6) return [];
  const span = voiced.slice(first, last + 1);
  const vs = span.filter((v) => v > 0).sort((a, b) => a - b);
  const med = vs[Math.floor(vs.length / 2)];
  // semitones from the median, octave errors and spikes dropped, 5-tap median smoothing
  const st = span.map((v) => (v > 0 ? 12 * Math.log2(v / med) : NaN)).map((s) => (Math.abs(s) > 8 ? NaN : s));
  const sm = st.map((s, i) => {
    if (Number.isNaN(s)) return NaN;
    const w = st.slice(Math.max(0, i - 2), i + 3).filter((q) => !Number.isNaN(q)).sort((a, b) => a - b);
    return w[Math.floor(w.length / 2)];
  });
  const ST_PER_LEVEL = 2;
  const lv = sm.map((s) => s / ST_PER_LEVEL);
  const valid = lv.filter((q) => !Number.isNaN(q));
  const off = target.reduce((a, p) => a + p[1], 0) / target.length - valid.reduce((a, q) => a + q, 0) / valid.length;
  const runs: [number, number][][] = [];
  let cur: [number, number][] = [];
  const n = lv.length;
  lv.forEach((q, i) => {
    if (Number.isNaN(q)) {
      if (cur.length > 1) runs.push(cur);
      cur = [];
      return;
    }
    cur.push([0.04 + (i / (n - 1)) * 0.92, clamp(q + off, 0.4, 5.6)]);
  });
  if (cur.length > 1) runs.push(cur);
  return runs;
}

/** Target tone contour (faint) with the learner's measured pitch drawn over it. */
export const ToneOverlay: React.FC<{ pinyin: string; count: number; pitch?: Pitch; passed: boolean }> = ({ pinyin, count, pitch, passed }) => {
  const tones = tonesOf(pinyin, count);
  const target = targetContour(tones);
  const runs = pitch ? detectedContour(pitch, target) : [];
  if (!runs.length) return null;
  const W = 220;
  const H = 38;
  const px = (p: [number, number]) => `${(p[0] * W).toFixed(1)} ${(H - 3 - ((p[1] - 0.5) / 5) * (H - 6)).toFixed(1)}`;
  const path = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${px(p)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full mt-2" style={{ height: H }} aria-label="Your pitch against the target tone">
      <path d={path(target)} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" strokeDasharray="2 3" strokeLinecap="round" />
      {runs.map((r, i) => (
        <path key={i} d={path(r)} fill="none" stroke={passed ? HC_PASS : HC_FAIL} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
};

const SHAPE: Record<number, string> = { 1: 'stays high', 2: 'rises', 3: 'dips', 4: 'falls', 5: 'is light' };

/** One short line on a miss, e.g. "Tone 3 dips — try again". */
export function missLine(
  syllables: { hanzi: string; target: string; heard: string | null; issue: string }[] | undefined,
  fallback: string
): string {
  const bad = syllables?.find((s) => s.issue === 'tone') ?? syllables?.find((s) => s.issue !== 'ok');
  if (bad) {
    const tone = tonesOf(bad.target, 1)[0];
    if (bad.issue === 'tone') return `Tone ${tone} ${SHAPE[tone]} — try again`;
    if (bad.issue === 'missing') return `Say all of it — try again`;
    if (bad.heard) return `Heard ${bad.heard}, not ${bad.target} — try again`;
  }
  const first = (fallback || '').split(/(?<=[.!?。])\s/)[0].trim();
  return first && first.length <= 60 ? first : 'Not quite — try again';
}

/** The word card before any attempt (e.g. the 走 gate): pressing SPACE opens the live card listening. */
export const IdleWordCard: React.FC<{ hanzi: string; pinyin: string; english: string; onListen: () => void; onSpeak: () => void }> = ({
  hanzi,
  pinyin,
  english,
  onListen,
  onSpeak,
}) => {
  const speak = useRef(onSpeak);
  speak.current = onSpeak;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      e.preventDefault();
      speak.current();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);
  return (
    <HeadCard data-target-hanzi={hanzi}>
      <WordRow hanzi={hanzi} pinyin={pinyin} english={english} onListen={onListen} />
      <div className="mt-2.5 flex items-center text-[11.5px] leading-tight min-h-[17px]">
        <button onClick={onSpeak} className="flex items-center gap-1.5 text-white/50 hover:text-white/80 cursor-pointer">
          Hold <Keycap>SPACE</Keycap>
        </button>
      </div>
    </HeadCard>
  );
};
