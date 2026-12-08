// The shared pieces every 2D surface is built from (styles: ./ui.css).
//
//   <Anchored>   puts its child above a world anchor (a person, a sign) and keeps it there
//   <Speech>     a speech bubble: hanzi, pinyin under it, English as a quiet third line
//   <Dock>       the bottom-centre column for what you can do now
//   <Pill>       one thing to pick or say: key hint, hanzi, pinyin
//   <IconButton> mic, close: one small round target
//   <Toast>      one short line that fades
//   <Sheet>, <Item>  a short list (a menu)
import React, { useEffect, useRef } from 'react';
import type { GameEngine } from '../game/GameEngine';
import { playerBox, project, resolveAnchor, type Anchor } from './anchor';
import { learnSettings } from './settings';

const EDGE = 16;

// ---------------------------------------------------------------- anchoring
export type AnchorTo = Anchor | 'player' | null;

export interface AnchoredProps {
  engine: GameEngine | null;
  /** a world anchor, the player, or null: float in the upper middle of the screen */
  to: AnchorTo;
  /** px kept clear at the bottom (the dock) */
  bottom?: number;
  id?: string;
  className?: string;
  children: React.ReactNode;
  data?: Record<string, string>;
}

/**
 * Positions its child every frame (no React state): centred above the anchor with the bubble's tail
 * on it, moved beside the player rather than over them, clamped to the screen. With nothing to point
 * at (no anchor, or it is off screen) the child floats, tail-less, above the player's head.
 */
export const Anchored: React.FC<AnchoredProps> = ({ engine, to, bottom = 150, id, className, children, data }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const toRef = useRef(to);
  toRef.current = to;
  const bottomRef = useRef(bottom);
  bottomRef.current = bottom;
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let s: { x: number; y: number; vx: number; vy: number } | null = null;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const el = ref.current;
      if (!el) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const a = toRef.current;
      const pb = engine ? playerBox(engine) : null;
      let left = (W - w) / 2;
      let top = Math.max(EDGE + 40, H * 0.16);
      let tail: '' | 'down' = '';
      let px = w / 2;
      if (a === 'player') {
        if (pb) {
          const cx = (pb.x0 + pb.x1) / 2;
          left = cx - w / 2;
          top = pb.y0 - h - 16;
          tail = 'down';
          px = cx;
        }
      } else if (a && engine) {
        const wp = resolveAnchor(engine, a);
        const sp = wp ? project(engine, wp) : null;
        if (sp && sp.visible && sp.y > EDGE + h * 0.5) {
          left = sp.x - w / 2;
          top = sp.y - h - 14;
          tail = 'down';
          px = sp.x;
          // never over the player: step to the side that has room, level with the speaker
          if (pb && left < pb.x1 + 8 && left + w > pb.x0 - 8 && top < pb.y1 && top + h > pb.y0 - 8) {
            const right = sp.x >= (pb.x0 + pb.x1) / 2;
            const roomR = pb.x1 + 14 + w <= W - EDGE;
            const roomL = pb.x0 - 14 - w >= EDGE;
            left = (right && roomR) || !roomL ? pb.x1 + 14 : pb.x0 - 14 - w;
            top = Math.min(top, pb.y0 - 8);
            tail = '';
          }
        } else if (pb) top = Math.max(EDGE + 40, Math.min(top, pb.y0 - h - 48));
      } else if (pb) top = Math.max(EDGE + 40, Math.min(top, pb.y0 - h - 48));
      const maxTop = H - bottomRef.current - h;
      if (top > maxTop) tail = '';
      left = Math.max(EDGE, Math.min(W - EDGE - w, left));
      top = Math.max(EDGE, Math.min(maxTop, top));
      if (!s) s = { x: left, y: top, vx: 0, vy: 0 };
      else {
        // a critically damped spring: follows a moving head without jitter
        const k = 20;
        s.vx += (k * k * (left - s.x) - 2 * k * s.vx) * dt;
        s.vy += (k * k * (top - s.y) - 2 * k * s.vy) * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      el.style.opacity = '1';
      const inner = el.firstElementChild as HTMLElement | null;
      if (inner) {
        if (tail) inner.dataset.tail = tail;
        else delete inner.dataset.tail;
        inner.style.setProperty('--ptr-x', `${Math.max(20, Math.min(w - 20, px - s.x)).toFixed(0)}px`);
      }
      el.dataset.placed = tail ? 'anchor' : 'float';
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [engine]);
  return (
    <div ref={ref} id={id} className={`zb-anchor ${className ?? ''}`} {...Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]))}>
      {children}
    </div>
  );
};

// ---------------------------------------------------------------- speech
export interface SpeechProps {
  hz: string;
  py?: string;
  /** the meaning: shown as a quiet third line when English is on (Settings) and `showEn` is not false */
  en?: string;
  showEn?: boolean;
  /** 'word' for a single word card */
  size?: 'word';
  /** tap to hear it again */
  onHear?: () => void;
  children?: React.ReactNode;
}

/** The bubble itself. Wrap it in <Anchored> to attach it to its speaker. */
export const Speech: React.FC<SpeechProps> = ({ hz, py, en, showEn, size, onHear, children }) => {
  const english = en && showEn !== false && learnSettings.get().english;
  const body = (
    <>
      <span className="zb-bubble-hz" lang="zh-Hans" data-size={size ?? ([...hz].length > 12 ? 'long' : undefined)}>
        {hz}
      </span>
      {py && <span className="zb-bubble-py">{py}</span>}
      {english && <span className="zb-bubble-en">{en}</span>}
      {children}
    </>
  );
  return onHear ? (
    <button type="button" className="zb-bubble" onClick={onHear} aria-label={`Hear it again: ${en ?? hz}`}>
      {body}
    </button>
  ) : (
    <div className="zb-bubble">{body}</div>
  );
};

// ---------------------------------------------------------------- dock, pills
export const Dock: React.FC<{ children: React.ReactNode; id?: string }> = ({ children, id }) => (
  <div id={id} className="zb-dock">
    {children}
  </div>
);

export const Row: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="zb-row">{children}</div>;

export const K: React.FC<{ children: React.ReactNode; keep?: boolean }> = ({ children, keep }) => <span className={`zb-k${keep ? ' zb-k-keep' : ''}`}>{children}</span>;

export interface PillProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** key hint, e.g. '1', '↵' */
  k?: string;
  hz?: string;
  py?: string;
  /** a plain label instead of (or under) the hanzi */
  en?: string;
  /** a figure at the end, e.g. '$5.00' */
  tail?: string;
  tone?: 'acc';
  state?: 'yes' | 'no' | 'off';
  /** position in the row, for the entrance stagger */
  i?: number;
}

export const Pill: React.FC<PillProps> = ({ k, hz, py, en, tail, tone, state, i = 0, style, ...rest }) => (
  <button type="button" className="zb-pill" data-tone={tone} data-state={state} style={{ ['--i' as string]: i, ...style }} {...rest}>
    {k && <K>{k}</K>}
    <span className="zb-pill-text">
      {hz && (
        <span className="zb-pill-hz" lang="zh-Hans" data-size={[...hz].length > 7 ? 'long' : undefined}>
          {hz}
        </span>
      )}
      {py && <span className="zb-pill-py">{py}</span>}
      {en && <span className={hz ? 'zb-pill-en' : 'zb-pill-hz'}>{en}</span>}
    </span>
    {tail && <span className="zb-pill-tail">{tail}</span>}
  </button>
);

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  state?: 'on' | 'busy' | 'yes' | 'off';
  quiet?: boolean;
  small?: boolean;
  i?: number;
}

export const IconButton: React.FC<IconButtonProps> = ({ label, state, quiet, small, i = 0, style, children, ...rest }) => (
  <button type="button" className="zb-icon" aria-label={label} title={label} data-state={state} data-quiet={quiet ? '' : undefined} data-size={small ? 's' : undefined} style={{ ['--i' as string]: i, ...style }} {...rest}>
    {children}
  </button>
);

// ---------------------------------------------------------------- toast, sheet
/** One short line; fades by itself after `ms`. */
export const Toast: React.FC<{ ms?: number; children: React.ReactNode; id?: string }> = ({ ms = 3000, children, id }) => (
  <div id={id} className="zb-toast" role="status" style={{ ['--life' as string]: `${ms}ms` }}>
    {children}
  </div>
);

export const Sheet: React.FC<{ width?: number; cols?: number; children: React.ReactNode; label: string; id?: string }> = ({ width, cols = 1, children, label, id }) => (
  <div id={id} className="zb-sheet" role="dialog" aria-label={label} style={{ ['--sheet-w' as string]: width ? `${width}px` : undefined }}>
    <div className="zb-list" style={{ ['--cols' as string]: cols }}>
      {children}
    </div>
  </div>
);

export interface ItemProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  k?: string;
  hz: string;
  sub?: string;
  fig?: string;
  tone?: 'acc';
}

export const Item: React.FC<ItemProps> = ({ k, hz, sub, fig, tone, ...rest }) => (
  <button type="button" className="zb-item" data-tone={tone} {...rest}>
    {k && <K>{k}</K>}
    <span className="zb-item-text">
      <span className="zb-item-hz" lang="zh-Hans">
        {hz}
      </span>
      {sub && <span className="zb-item-sub">{sub}</span>}
    </span>
    {fig && <span className="zb-item-fig">{fig}</span>}
  </button>
);
