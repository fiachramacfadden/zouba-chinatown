// The one visual system for every learning surface (docs/learn/LEARN_UX.md §4).
// One accent, white and greys, two fonts, a small size scale, calm motion. Components read these
// tokens; nothing else in the learning UI should hard-code a colour, font or radius.

export const T = {
  acc: '#F2B33D',
  ink: 'rgba(14,14,16,0.86)',
  panel: 'rgba(14,14,16,0.90)',
  w: '#ffffff',
  g1: 'rgba(255,255,255,0.78)',
  g2: 'rgba(255,255,255,0.55)',
  g3: 'rgba(255,255,255,0.14)',
  ui: "'Plus Jakarta Sans', system-ui, sans-serif",
  hz: "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif",
  textShadow: '0 1px 2px rgba(0,0,0,0.85), 0 0 14px rgba(0,0,0,0.45)',
  cardShadow: '0 8px 30px rgba(0,0,0,0.35)',
  r: { card: 12, panel: 16, key: 5 },
  /** px: 11 keycaps · 12-13 meta · 15 English · 17 · 20 · 26 briefing · 30 subtitle hanzi · 46 card hanzi */
  size: { key: 11, meta: 12, meta2: 13, en: 15, body: 17, lg: 20, brief: 26, sub: 30, card: 46 },
  /** ms */
  inMs: 180,
  outMs: 140,
  ease: 'cubic-bezier(.2,.8,.2,1)',
  /** keep anchored UI this far from the screen edges */
  edge: 24,
} as const;

/** Shared CSS for the zb-* components (injected once by LearnUiRoot). */
export const UI_CSS = `
.zb-ui { font-family: ${T.ui}; color: ${T.w}; }
.zb-hz { font-family: ${T.hz}; }
.zb-shadow { text-shadow: ${T.textShadow}; }
.zb-in { animation: zb-in ${T.inMs}ms ${T.ease} both; }
@keyframes zb-in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.zb-fade { animation: zb-fade ${T.inMs}ms ${T.ease} both; }
@keyframes zb-fade { from { opacity: 0 } to { opacity: 1 } }
.zb-key { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 5px; border-radius: ${T.r.key}px;
  background: rgba(255,255,255,0.92); color: #111; font: 700 ${T.size.key}px ${T.ui}; line-height: 1; text-shadow: none; }
.zb-key.zb-key-dim { background: rgba(255,255,255,0.18); color: #fff; }
.zb-card { position: relative; background: ${T.ink}; -webkit-backdrop-filter: blur(14px) saturate(1.1); backdrop-filter: blur(14px) saturate(1.1); border-radius: ${T.r.card}px; box-shadow: ${T.cardShadow}; padding: 16px 20px 14px; text-align: center; }
.zb-card.zb-ptr::after { content: ''; position: absolute; left: var(--ptr-x, 50%); bottom: -7px; transform: translateX(-50%) rotate(45deg);
  width: 14px; height: 14px; background: ${T.ink}; border-radius: 2px; }
.zb-card.zb-ptr-up::after { bottom: auto; top: -7px; }
.zb-glyph { width: 20px; height: 20px; border-radius: 50%; border: 2px solid ${T.acc}; display: grid; place-items: center; background: rgba(0,0,0,0.45); box-shadow: 0 1px 6px rgba(0,0,0,0.5); }
.zb-glyph > i { width: 6px; height: 6px; border-radius: 50%; background: ${T.acc}; display: block; }
.zb-u { border-bottom: 2px solid ${T.acc}; padding-bottom: 1px; }
.zb-u-thin { border-bottom: 1px solid rgba(242,179,61,0.7); padding-bottom: 1px; }
@media (prefers-reduced-motion: reduce) { .zb-in { animation-name: zb-fade } }
`;
