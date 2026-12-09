// The design tokens, for code that styles inline (src/ui/ui.css holds the same values as custom
// properties, and the shared classes). One accent, white and two greys on one ink, two families, a
// small size scale, calm motion. Nothing in the UI should hard-code a colour, font or radius.

export const T = {
  acc: '#F2B33D',
  ink: 'rgba(17,16,15,0.9)',
  panel: 'rgba(17,16,15,0.96)',
  w: '#ffffff',
  g1: 'rgba(255,255,255,0.74)',
  g2: 'rgba(255,255,255,0.54)',
  g3: 'rgba(255,255,255,0.08)',
  ui: "'Plus Jakarta Sans', system-ui, sans-serif",
  hz: "'Noto Sans SC', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
  textShadow: '0 1px 2px rgba(0,0,0,0.85), 0 0 12px rgba(0,0,0,0.45)',
  /** surfaces carry no shadow (kept so old call sites compile) */
  cardShadow: 'none',
  r: { card: 14, panel: 20, key: 7 },
  /** px: 11 keycaps · 12-13 meta · 15 English · 17 · 20 · 26 briefing · 30 subtitle hanzi · 46 card hanzi */
  size: { key: 11, meta: 12, meta2: 13, en: 15, body: 17, lg: 20, brief: 26, sub: 30, card: 46 },
  /** ms */
  inMs: 200,
  outMs: 140,
  ease: 'cubic-bezier(.32,.72,0,1)',
  /** keep anchored UI this far from the screen edges */
  edge: 24,
} as const;
