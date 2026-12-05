import React, { useId } from 'react';

/**
 * Collectible enamel-pin medals for the ability badges.
 * Pure inline SVG: a shape per badge, a metallic tier rim, an enamel face in
 * the badge's colour pair, an embossed icon motif, the hanzi on top and a
 * glossy highlight. Neon glow comes from a CSS drop-shadow.
 */

export type Tier = 'bronze' | 'silver' | 'gold';
type Shape = 'circle' | 'scallop' | 'burst' | 'octagon' | 'square' | 'hex' | 'hexFlat' | 'shield' | 'flower' | 'milled' | 'ticket';

interface Art {
  shape: Shape;
  /** Enamel face: bright, deep. */
  a: string;
  b: string;
  /** How to earn it (shown on locked badges). */
  hint: string;
  icon: (fg: string, bg: string) => React.ReactNode;
}

const P = (r: number, a: number) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
const pts = (list: number[][]) => 'M' + list.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L') + ' Z';
const poly = (n: number, r: number, rot = -Math.PI / 2) => pts(Array.from({ length: n }, (_, i) => P(r, rot + (i * 2 * Math.PI) / n)));
const star = (n: number, ro: number, ri: number, cx = 50, cy = 50) =>
  pts(
    Array.from({ length: n * 2 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const r = i % 2 ? ri : ro;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    })
  );
const wave = (bumps: number, base: number, amp: number, fn: (t: number) => number = Math.cos) =>
  pts(Array.from({ length: 180 }, (_, i) => P(base + amp * fn((i / 180) * 2 * Math.PI * bumps), (i / 180) * 2 * Math.PI)));

const SHAPES: Record<Shape, string> = {
  circle: 'M50 2 A48 48 0 1 1 49.99 2 Z',
  scallop: wave(14, 46, 2.6),
  burst: star(12, 49, 42),
  octagon: poly(8, 50, -Math.PI / 2 + Math.PI / 8),
  square: 'M18 3 H82 Q97 3 97 18 V82 Q97 97 82 97 H18 Q3 97 3 82 V18 Q3 3 18 3 Z',
  hex: poly(6, 50),
  hexFlat: poly(6, 50, 0),
  shield: 'M50 1 L93 12 V46 C93 72 75 89 50 99 C25 89 7 72 7 46 V12 Z',
  flower: wave(8, 44, 5, (t) => Math.abs(Math.cos(t / 2)) * 2 - 1),
  milled: wave(40, 47.5, 1.6),
  ticket: 'M3 16 H97 V40 A10 10 0 0 0 97 60 V84 H3 V60 A10 10 0 0 0 3 40 Z',
};

const line = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const BADGE_ART: Record<string, Art> = {
  zou: {
    shape: 'circle', a: '#2ef2c2', b: '#05594d', hint: 'Learn to walk',
    icon: (fg) => (
      <g fill={fg} transform="rotate(-14 50 50)">
        <ellipse cx="39" cy="64" rx="7.5" ry="12" />
        <circle cx="33.5" cy="48.5" r="2.8" /><circle cx="39" cy="47" r="2.8" /><circle cx="44.5" cy="48.5" r="2.6" />
        <ellipse cx="61" cy="38" rx="7.5" ry="12" />
        <circle cx="55.5" cy="22.5" r="2.8" /><circle cx="61" cy="21" r="2.8" /><circle cx="66.5" cy="22.5" r="2.6" />
      </g>
    ),
  },
  nihao: {
    shape: 'scallop', a: '#ff5fa2', b: '#6e1047', hint: 'Greet Uncle Tan',
    icon: (fg) => (
      <g fill={fg}>
        <g transform="rotate(-14 52 56)">
          <rect x="38" y="44" width="28" height="30" rx="11" />
          <rect x="38" y="24" width="6.5" height="28" rx="3.2" />
          <rect x="45.5" y="19" width="6.5" height="32" rx="3.2" />
          <rect x="53" y="21" width="6.5" height="30" rx="3.2" />
          <rect x="60.5" y="28" width="6" height="24" rx="3" />
          <rect x="27" y="50" width="6.5" height="20" rx="3.2" transform="rotate(-42 30 60)" />
        </g>
        <path d="M74 22 q6 7 0 15 M81 17 q10 12 0 25" stroke={fg} strokeWidth="3.4" {...line} />
      </g>
    ),
  },
  pao: {
    shape: 'burst', a: '#ff8a2f', b: '#7a1d00', hint: 'Break into a run',
    icon: (fg) => (
      <g stroke={fg} strokeWidth="5.5" {...line}>
        <path d="M18 34 H48 M26 45 H62 M14 56 H46 M28 67 H58" />
        <path d="M64 32 L80 50 L64 68" strokeWidth="6.5" />
      </g>
    ),
  },
  jifan: {
    shape: 'octagon', a: '#ffc46b', b: '#7a3f06', hint: 'Order at a hawker stall',
    icon: (fg) => (
      <g fill={fg}>
        <path d="M30 50 Q50 33 70 50 Z" />
        <path d="M20 53 H80 Q80 74 59 78 H41 Q20 74 20 53 Z" />
        <rect x="40" y="79" width="20" height="5" rx="2" />
        <path d="M40 31 q-4 -5 0 -10 q4 -5 0 -10 M50 31 q-4 -5 0 -10 q4 -5 0 -10 M60 31 q-4 -5 0 -10 q4 -5 0 -10" stroke={fg} strokeWidth="3" {...line} />
      </g>
    ),
  },
  woshou: {
    shape: 'square', a: '#b48cff', b: '#33147a', hint: 'Shake someone’s hand',
    icon: (fg, bg) => (
      <g fill={fg}>
        <rect x="8" y="50" width="40" height="17" rx="8" transform="rotate(28 28 58)" />
        <rect x="52" y="50" width="40" height="17" rx="8" transform="rotate(-28 72 58)" />
        <rect x="33" y="38" width="34" height="22" rx="11" />
        <path d="M42 41 V52 M49 40 V53 M56 41 V52" stroke={bg} strokeWidth="2.4" {...line} />
        <path d="M14 70 l6 -11 M86 70 l-6 -11" stroke={bg} strokeWidth="3" {...line} />
      </g>
    ),
  },
  che: {
    shape: 'hex', a: '#4cc9ff', b: '#0a2f78', hint: 'Drive a car',
    icon: (fg, bg) => (
      <g>
        <path fill={fg} d="M16 62 V54 Q16 49 22 48 L32 46 L40 36 Q42 33 47 33 H61 Q66 33 69 37 L76 46 L82 47 Q86 48 86 54 V62 Z" />
        <path fill={bg} d="M38 46 L44 38 H52 V46 Z M56 46 V38 H62 Q64 38 66 40 L71 46 Z" />
        <circle cx="31" cy="63" r="8" fill={fg} stroke={bg} strokeWidth="3" />
        <circle cx="71" cy="63" r="8" fill={fg} stroke={bg} strokeWidth="3" />
      </g>
    ),
  },
  duibuqi: {
    shape: 'shield', a: '#6b8cff', b: '#101646', hint: 'Get stopped by police',
    icon: (fg, bg) => (
      <g>
        <path fill={fg} d={star(6, 32, 19)} />
        {Array.from({ length: 6 }, (_, i) => {
          const [x, y] = P(32, -Math.PI / 2 + (i * Math.PI) / 3);
          return <circle key={i} cx={x} cy={y} r="4" fill={fg} />;
        })}
        <circle cx="50" cy="50" r="11" fill={bg} />
        <circle cx="50" cy="50" r="6" fill={fg} />
      </g>
    ),
  },
  xiexie: {
    shape: 'flower', a: '#ff5a6e', b: '#5e0a1e', hint: 'Thank someone',
    icon: (fg) => (
      <g fill={fg}>
        {[-56, -28, 0, 28, 56].map((r) => (
          <path key={r} d="M50 72 C39 59 40 40 50 24 C60 40 61 59 50 72 Z" transform={`rotate(${r} 50 72)`} opacity={r === 0 ? 1 : 0.85} />
        ))}
        <rect x="22" y="76" width="56" height="4.5" rx="2.2" />
      </g>
    ),
  },
  zainali: {
    shape: 'hexFlat', a: '#7cf06a', b: '#124d14', hint: 'Ask for directions',
    icon: (fg, bg) => (
      <g>
        <ellipse cx="50" cy="80" rx="15" ry="4" fill={fg} opacity="0.7" />
        <path fill={fg} d="M50 16 C36 16 27 26 27 39 C27 56 50 79 50 79 C50 79 73 56 73 39 C73 26 64 16 50 16 Z" />
        <circle cx="50" cy="39" r="9" fill={bg} />
      </g>
    ),
  },
  duoshaoqian: {
    shape: 'milled', a: '#ffe14d', b: '#6e4d00', hint: 'Buy something',
    icon: (fg, bg) => (
      <g fill={fg} stroke={bg} strokeWidth="2.2">
        <ellipse cx="38" cy="72" rx="17" ry="6" />
        <ellipse cx="38" cy="65" rx="17" ry="6" />
        <ellipse cx="38" cy="58" rx="17" ry="6" />
        <circle cx="62" cy="42" r="19" />
        <circle cx="62" cy="42" r="14" fill="none" strokeWidth="1.6" />
        <rect x="57" y="37" width="10" height="10" fill={bg} />
      </g>
    ),
  },
  qu: {
    shape: 'ticket', a: '#e45cff', b: '#4a0c62', hint: 'Take a taxi',
    icon: (fg, bg) => (
      <g>
        <rect x="40" y="25" width="20" height="8" rx="2" fill={fg} />
        <path fill={fg} d="M22 52 L29 39 Q31 35 36 35 H64 Q69 35 71 39 L78 52 Q82 53 82 58 V70 H18 V58 Q18 53 22 52 Z" />
        <path fill={bg} d="M33 40 H67 L72 51 H28 Z" />
        <circle cx="27" cy="61" r="4" fill={bg} /><circle cx="73" cy="61" r="4" fill={bg} />
        <rect x="21" y="70" width="11" height="7" rx="2" fill={fg} /><rect x="68" y="70" width="11" height="7" rx="2" fill={fg} />
      </g>
    ),
  },
  haochi: {
    shape: 'octagon', a: '#ff8f7a', b: '#6e1f12', hint: 'Praise the hawker’s food',
    icon: (fg) => (
      <g fill={fg}>
        <path d="M24 74 Q24 54 50 52 Q76 54 76 74 Z" />
        <path d="M34 56 q4 -6 8 0 M46 54 q4 -6 8 0 M58 56 q4 -6 8 0" stroke={fg} strokeWidth="3" {...line} />
        <path d="M80 16 L44 58 M88 24 L50 62" stroke={fg} strokeWidth="4.5" {...line} />
      </g>
    ),
  },
  xiache: {
    shape: 'shield', a: '#3ff0e0', b: '#0a4450', hint: 'Take someone’s car',
    icon: (fg, bg) => (
      <g>
        <path fill={fg} d="M24 46 L38 22 H70 Q75 22 75 27 V76 Q75 81 70 81 H29 Q24 81 24 76 Z" />
        <path fill={bg} d="M33 44 L42 29 H67 V44 Z" />
        <rect x="55" y="52" width="13" height="4.5" rx="2.2" fill={bg} />
      </g>
    ),
  },
  zaijian: {
    shape: 'circle', a: '#ffb347', b: '#5a1480', hint: 'Say goodbye',
    icon: (fg, bg) => (
      <g>
        <path fill={fg} d="M26 60 A24 24 0 0 1 74 60 Z" />
        <rect x="24" y="44" width="52" height="2.6" fill={bg} />
        <rect x="24" y="50" width="52" height="3" fill={bg} />
        <rect x="24" y="55.5" width="52" height="3.4" fill={bg} />
        <rect x="16" y="63" width="68" height="4" rx="2" fill={fg} />
        <rect x="26" y="70" width="48" height="4" rx="2" fill={fg} />
        <rect x="36" y="77" width="28" height="4" rx="2" fill={fg} />
      </g>
    ),
  },
  kan: {
    shape: 'hexFlat', a: '#d4ff4d', b: '#344700', hint: 'Read a shop sign',
    icon: (fg, bg) => (
      <g>
        <path fill={fg} d="M12 50 Q50 14 88 50 Q50 86 12 50 Z" />
        <circle cx="50" cy="50" r="15" fill={bg} />
        <circle cx="50" cy="50" r="8" fill={fg} />
      </g>
    ),
  },
  ting: {
    shape: 'octagon', a: '#a8e6ff', b: '#14325a', hint: 'Overhear a conversation',
    icon: (fg) => (
      <g fill={fg}>
        <path d="M25 60 V50 A25 25 0 0 1 75 50 V60" stroke={fg} strokeWidth="6.5" {...line} />
        <rect x="17" y="52" width="16" height="27" rx="6" />
        <rect x="67" y="52" width="16" height="27" rx="6" />
      </g>
    ),
  },
  han: {
    shape: 'burst', a: '#ff3ea5', b: '#520030', hint: 'Shout from a car',
    icon: (fg) => (
      <g fill={fg}>
        <path d="M18 41 H34 L66 22 V78 L34 59 H18 Z" />
        <rect x="32" y="58" width="9" height="20" rx="3" />
        <path d="M74 38 q6 12 0 24 M81 30 q11 20 0 40" stroke={fg} strokeWidth="4" {...line} />
      </g>
    ),
  },
  jiangjia: {
    shape: 'ticket', a: '#ffa64d', b: '#542400', hint: 'Haggle at a stall',
    icon: (fg, bg) => (
      <g>
        <path fill={fg} d="M50 14 H80 Q85 14 85 19 V49 L49 85 L15 51 Z" />
        <circle cx="73" cy="26" r="5" fill={bg} />
        <path d="M40 62 L60 42" stroke={bg} strokeWidth="4" {...line} />
        <circle cx="41" cy="45" r="4" fill={bg} /><circle cx="59" cy="59" r="4" fill={bg} />
      </g>
    ),
  },
  caidan: {
    shape: 'square', a: '#f9a8ff', b: '#4f1260', hint: 'Order off a menu',
    icon: (fg, bg) => (
      <g>
        <rect x="27" y="14" width="46" height="72" rx="4" fill={fg} />
        <rect x="35" y="22" width="30" height="6" rx="2" fill={bg} />
        {[38, 48, 58, 68].map((y) => (
          <g key={y} fill={bg}>
            <rect x="35" y={y} width="20" height="3.5" rx="1.7" />
            <circle cx="63" cy={y + 1.7} r="2.2" />
          </g>
        ))}
      </g>
    ),
  },
  shengdiao: {
    shape: 'flower', a: '#00e5ff', b: '#00344d', hint: 'Win a tone duel',
    icon: (fg) => (
      <g stroke={fg} strokeWidth="6.5" {...line}>
        <path d="M12 34 H30" />
        <path d="M36 62 L48 32" />
        <path d="M54 40 L61 62 L69 40" />
        <path d="M76 34 L88 62" />
      </g>
    ),
  },
  zuoyou: {
    shape: 'hex', a: '#9dffb5', b: '#0c4434', hint: 'Give a taxi directions',
    icon: (fg) => (
      <g fill={fg}>
        <path d="M10 50 L30 32 V43 H47 V57 H30 V68 Z" />
        <path d="M90 50 L70 32 V43 H53 V57 H70 V68 Z" />
      </g>
    ),
  },
};

const FALLBACK: Art = { shape: 'circle', a: '#9ff2b0', b: '#1d4d2a', hint: 'Keep exploring', icon: () => null };
export const artFor = (id: string): Art => BADGE_ART[id] || FALLBACK;

export const TIERS: Record<Tier, { stops: string[]; label: string; ink: string }> = {
  bronze: { stops: ['#ffd0a1', '#c9773a', '#6e3510', '#b8662c', '#ffcf9c'], label: 'Bronze', ink: '#f0a46a' },
  silver: { stops: ['#ffffff', '#c3cad6', '#5c6574', '#b4bcc9', '#ffffff'], label: 'Silver', ink: '#dfe6f0' },
  gold: { stops: ['#fff6c2', '#ffcc33', '#8a5a00', '#f5b800', '#fff2a8'], label: 'Gold', ink: '#ffd23f' },
};
const LOCKED_RIM = ['#4a505c', '#2a2e36', '#121418', '#2a2e36', '#4a505c'];

const s = (k: number) => `translate(50 50) scale(${k}) translate(-50 -50)`;

export const Medal: React.FC<{
  id: string;
  hanzi: string;
  size: number;
  tier?: Tier;
  locked?: boolean;
  /** Neon glow strength in px (0 = none). */
  glow?: number;
  /** Play the shine sweep once. */
  shine?: boolean;
  /** Show the ability motif on a small charm at the lower right (for larger sizes). */
  charm?: boolean;
  className?: string;
  style?: React.CSSProperties;
}> = ({ id, hanzi, size, tier = 'bronze', locked, glow = 0, shine, charm, className, style }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const art = artFor(id);
  const d = SHAPES[art.shape];
  const rim = locked ? LOCKED_RIM : TIERS[tier].stops;
  const n = hanzi.length;
  const text = locked ? '?' : hanzi;
  const fs = locked ? 46 : n === 1 ? 50 : n === 2 ? 34 : 25;
  const inner = art.shape === 'ticket' ? 0.85 : 0.8;
  const filter = [
    'drop-shadow(0 1.5px 0 rgba(0,0,0,0.75))',
    !locked && glow > 0 ? `drop-shadow(0 0 ${glow}px ${art.a}aa)` : '',
  ].join(' ');

  return (
    <svg
      viewBox="-3 -3 106 106"
      width={size}
      height={size}
      className={className}
      style={{ display: 'block', overflow: 'visible', filter, ...style }}
      aria-hidden
    >
      <defs>
        <linearGradient id={`r${uid}`} x1="0" y1="0" x2="1" y2="1">
          {rim.map((c, i) => (
            <stop key={i} offset={i / (rim.length - 1)} stopColor={c} />
          ))}
        </linearGradient>
        <radialGradient id={`f${uid}`} cx="50%" cy="32%" r="78%">
          <stop offset="0" stopColor={locked ? '#262a32' : art.a} />
          <stop offset="0.62" stopColor={locked ? '#16181d' : mix(art.a, art.b)} />
          <stop offset="1" stopColor={locked ? '#0b0c0f' : art.b} />
        </radialGradient>
        <linearGradient id={`g${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={locked ? 0.1 : 0.55} />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`t${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#fffaf0" />
          <stop offset="1" stopColor={locked ? '#8a909c' : '#ffe2b8'} />
        </linearGradient>
        <linearGradient id={`s${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`c${uid}`}>
          <path d={d} transform={s(inner)} />
        </clipPath>
      </defs>

      {/* black outline, metallic rim, bevel line */}
      <path d={d} fill="#000" stroke="#000" strokeWidth="5" strokeLinejoin="round" />
      <path d={d} fill={`url(#r${uid})`} />
      <path d={d} fill="none" stroke="#fff" strokeOpacity={locked ? 0.12 : 0.5} strokeWidth="1.2" transform={s(0.965)} />
      <path d={d} fill="#000" fillOpacity="0.55" transform={s(inner + 0.045)} />

      {/* enamel face */}
      <path d={d} fill={`url(#f${uid})`} transform={s(inner)} />
      <g clipPath={`url(#c${uid})`}>
        <g opacity={locked ? 0.9 : 0.72}>{art.icon(locked ? '#2c3038' : art.b, locked ? '#16181d' : art.a)}</g>
        <ellipse cx="50" cy="14" rx="50" ry="30" fill={`url(#g${uid})`} />
        {shine && !locked && <rect className="bpm-shine" x="-70" y="-20" width="34" height="140" fill={`url(#s${uid})`} transform="rotate(18 50 50)" />}
      </g>

      {/* hanzi */}
      <text
        x="50"
        y={art.shape === 'shield' ? 48 : 50}
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif"
        fontWeight="900"
        fontSize={fs}
        letterSpacing={n > 1 && !locked ? -1.5 : 0}
        fill={`url(#t${uid})`}
        stroke={locked ? '#000' : '#140a14'}
        strokeWidth={fs * 0.12}
        strokeLinejoin="round"
        paintOrder="stroke"
        opacity={locked ? 0.75 : 1}
      >
        {text}
      </text>

      {/* ability charm */}
      {charm && !locked && (
        <g>
          <circle cx="83" cy="83" r="21.5" fill="#000" />
          <circle cx="83" cy="83" r="19.5" fill={`url(#r${uid})`} />
          <circle cx="83" cy="83" r="16" fill={art.b} />
          <g transform="translate(83 83) scale(0.29) translate(-50 -50)">{art.icon('#fff', art.b)}</g>
          <ellipse cx="83" cy="75" rx="13" ry="7" fill="#fff" opacity="0.18" />
        </g>
      )}
    </svg>
  );
};

/** Midpoint of two #rrggbb colours. */
function mix(a: string, b: string) {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round((p(a, i) + p(b, i)) / 2).toString(16).padStart(2, '0')).join('');
}

/** Short ascending arcade chime. */
let ctx: AudioContext | null = null;
export function playBadgeChime() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = ctx || new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    const t0 = ctx.currentTime + 0.02;
    const out = ctx.createGain();
    out.gain.value = 0.16;
    out.connect(ctx.destination);
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
      const t = t0 + i * 0.075;
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = i === 3 ? 'sine' : 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(i === 3 ? 0.9 : 0.6, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + (i === 3 ? 0.7 : 0.28));
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.75);
    });
  } catch {
    /* audio unavailable */
  }
}
