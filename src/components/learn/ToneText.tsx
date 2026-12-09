import React from 'react';
import { LEX_BY_HZ } from '../../learn/lexicon';
import { syllables, TONE_COLOR, zipHanPy, hanOf } from '../../learn/pinyin';

/**
 * Tone colours appear only inside an explicitly opened tone lesson (wrap it in <ToneScope>), and then
 * as muted tints. Everywhere else: white hanzi, pinyin in the first grey, English in the second
 * (src/ui/ui.css); the accent is kept for the word being taught and the thing to press.
 */
export const ToneScope = React.createContext(false);
const useTones = () => React.useContext(ToneScope);
/** The tone colour mixed most of the way to white: a hint, not a rainbow. */
export const toneTint = (tone: number) => `color-mix(in srgb, ${TONE_COLOR[tone] ?? TONE_COLOR[5]} 45%, #ffffff)`;

/** Lexicon-style pinyin ("chū zū chē") for any phrase: falls back to the lexicon when the given one is run together. */
export function spacedPy(hz: string, py: string) {
  // Latin words said as written (Megaswee, Wi-Fi, kopi) sit in both lines: leave them out of the pairing
  for (const w of hz.match(/[A-Za-z0-9][A-Za-z0-9.%-]*/g) ?? []) py = py.replace(w, ' ');
  if (syllables(py).length === hanOf(hz).length) return py;
  const e = LEX_BY_HZ[hanOf(hz).join('')];
  return e ? e.py : py;
}

/** Hanzi, each character coloured by its tone when tone colours are on; plain otherwise. */
export const ToneHanzi: React.FC<{ hz: string; py: string; className?: string; style?: React.CSSProperties }> = ({ hz, py, className, style }) =>
  !useTones() ? (
    <span className={`font-cn ${className ?? ''}`} style={style} lang="zh-Hans">
      {hz}
    </span>
  ) : (
  <span className={`font-cn ${className ?? ''}`} style={style} lang="zh-Hans">
    {zipHanPy(hz, spacedPy(hz, py)).map((p, i) => (
      <span key={i} style={{ color: p.s ? toneTint(p.s.tone) : undefined }}>
        {p.c}
      </span>
    ))}
  </span>
);

/** Pinyin, each syllable coloured by its tone when tone colours are on; the quiet grey otherwise. */
export const TonePinyin: React.FC<{ py: string; className?: string; style?: React.CSSProperties }> = ({ py, className, style }) =>
  !useTones() ? (
    <span className={className} lang="zh-Latn" style={{ color: 'var(--zb-text-2)', ...style }}>
      {py}
    </span>
  ) : (
  <span className={className} lang="zh-Latn" style={style}>
    {py.split(/(\s+)/).map((t, i) => {
      if (/^\s+$/.test(t)) return t;
      const s = syllables(t)[0];
      return (
        <span key={i} style={{ color: s ? toneTint(s.tone) : undefined }}>
          {t}
        </span>
      );
    })}
  </span>
);

/** A small tone contour for one syllable (the same shapes as the tone lesson). */
export const ToneMark: React.FC<{ tone: number; size?: number }> = ({ tone, size = 14 }) => {
  const on = useTones();
  const d: Record<number, string> = { 1: 'M2 4 L14 4', 2: 'M2 11 L14 3', 3: 'M2 7 Q6 14 9 12 T14 5', 4: 'M2 3 L14 13', 5: 'M7 8 L9 8' };
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <path d={d[tone] ?? d[5]} fill="none" stroke={on ? toneTint(tone) : 'var(--zb-text-2)'} strokeWidth={tone === 5 ? 3 : 1.8} strokeLinecap="round" />
    </svg>
  );
};
