// The shared pieces every 2D surface is built from (styles: ./ui.css).
//
//   <Anchored>   puts its child above a world anchor (a person, a sign) and keeps it there
//   <Speech>     a speech bubble: hanzi, pinyin under it, English as a quiet third line
//   <Dock>       the bottom-centre column for what you can do now
//   <Pill>       one thing to pick or say: key hint, hanzi, pinyin
//   <IconButton> mic, close: one small round target
//   <Toast>      one short line that fades
//   <Sheet>, <Item>  a short list (a menu)
import React, { useEffect, useRef, useState } from 'react';
import type { GameEngine } from '../game/GameEngine';
import { placeCard, playerBox, project, resolveAnchor, type Anchor } from './anchor';
import { learnSettings, sawKeyHint, timesSeen } from './settings';

const EDGE = 16;

/**
 * Is this phrase still new to the player? True the first two times it is shown; after that its
 * English is left out (tap the bubble to see it again). Counts one showing per mount.
 */
export function useFresh(hz: string): boolean {
  const id = `en:${hz}`;
  const [fresh, setFresh] = useState(() => timesSeen(id) < 2);
  const last = useRef(id);
  if (last.current !== id) {
    last.current = id;
    setFresh(timesSeen(id) < 2);
  }
  useEffect(() => {
    sawKeyHint(id);
  }, [id]);
  return fresh;
}
/** The same test without counting (for rows and pills that only read it). */
export const isFresh = (hz: string) => timesSeen(`en:${hz}`) < 2;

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
      // keep clear of whatever is docked at the bottom (pills, a menu), however tall it is
      const dock = document.querySelector('.zb-dock');
      const keep = Math.max(bottomRef.current, dock ? H - dock.getBoundingClientRect().top + 14 : 0);
      const pb = engine ? playerBox(engine) : null;
      let left = (W - w) / 2;
      let top = Math.max(EDGE, H * 0.07);
      let tail: '' | 'down' = '';
      let px = w / 2;
      if (a === 'player') {
        // the engine's own head point (just above the hair) when it has one; else the box estimate
        const hd = (window as unknown as { __zbHead?: { x: number; y: number; visible: boolean } }).__zbHead;
        if (hd?.visible) {
          left = hd.x - w / 2;
          top = hd.y - h - 12;
          tail = 'down';
          px = hd.x;
        } else if (pb) {
          const cx = (pb.x0 + pb.x1) / 2;
          left = cx - w / 2;
          top = pb.y0 - h - 16;
          tail = 'down';
          px = cx;
        }
      } else if (a && engine) {
        const wp = resolveAnchor(engine, a);
        const sp = wp ? project(engine, wp) : null;
        if (sp && sp.visible) {
          // centred above the head, never over a face (theirs, the player's or a passer-by's): beside it when above won't fit
          const faces = engine.learnFacesOnScreen();
          let own: (typeof faces)[number] | null = null;
          let best = Infinity;
          for (const f of faces) {
            const dd = Math.hypot((f.x0 + f.x1) / 2 - sp.x, f.y0 - sp.y);
            if (dd < best && dd < Math.max(80, (f.y1 - f.y0) * 1.5)) {
              best = dd;
              own = f;
            }
          }
          const pl = placeCard(sp.x, sp.y, w, h, W, H, EDGE, pb ? [...faces, pb] : faces, own, keep - EDGE);
          left = pl.left;
          top = pl.top;
          tail = pl.side ? '' : 'down';
          // still on someone's face (a crowd at the counter): lift it clear of every head it touches
          for (let n = 0; n < 3; n++) {
            const hit = faces.filter((f) => left < f.x1 + 6 && left + w > f.x0 - 6 && top < f.y1 + 6 && top + h > f.y0 - 6);
            if (!hit.length) break;
            top = Math.min(...hit.map((f) => f.y0)) - h - 12;
            left = Math.max(EDGE, Math.min(W - EDGE - w, sp.x - w / 2));
            tail = 'down';
          }
          // and never on the player: above their head instead, with nothing to point at
          if (pb && left < pb.x1 + 6 && left + w > pb.x0 - 6 && top < pb.y1 && top + h > pb.y0 - 6) {
            top = pb.y0 - h - 18;
            tail = '';
          }
          px = sp.x;
        }
      }
      const maxTop = H - keep - h;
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

/**
 * The bubble itself. Wrap it in <Anchored> to attach it to its speaker. The English shows while the
 * phrase is new (its first two showings, or `showEn`); after that, tapping the bubble brings it back.
 */
export const Speech: React.FC<SpeechProps> = ({ hz, py, en, showEn, size, onHear, children }) => {
  const fresh = useFresh(hz);
  const [asked, setAsked] = useState(false);
  const english = en && learnSettings.get().english && (asked || (showEn !== false && (fresh || showEn === true)));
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
    <button
      type="button"
      className="zb-bubble"
      onClick={() => {
        setAsked(true);
        onHear();
      }}
      aria-label={`Hear it again: ${en ?? hz}`}
    >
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
  /** a reading question: the hanzi itself is what is being read, so it is set large */
  big?: boolean;
}

export const Pill: React.FC<PillProps> = ({ k, hz, py, en, tail, tone, state, i = 0, big, style, ...rest }) => (
  <button type="button" className="zb-pill" data-tone={tone} data-state={state} style={{ ['--i' as string]: i, ...style }} {...rest}>
    {k && <K>{k}</K>}
    <span className="zb-pill-text">
      {hz && (
        <span className="zb-pill-hz" lang="zh-Hans" data-size={[...hz].length > 7 ? 'long' : big && [...hz].length <= 3 ? 'big' : undefined}>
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
    <div className="zb-list" data-cols={cols} style={{ ['--cols' as string]: cols }}>
      {children}
    </div>
  </div>
);

export interface ItemProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  k?: string;
  /** a small picture before the text */
  pic?: React.ReactNode;
  hz: string;
  sub?: string;
  fig?: string;
  tone?: 'acc';
}

export const Item: React.FC<ItemProps> = ({ k, pic, hz, sub, fig, tone, ...rest }) => (
  <button type="button" className="zb-item" data-tone={tone} {...rest}>
    {k !== undefined && (k ? <K>{k}</K> : <span className="zb-k" style={{ visibility: 'hidden' }} />)}
    {pic}
    <span className="zb-item-text">
      <span className="zb-item-hz" lang="zh-Hans">
        {hz}
      </span>
      {sub && <span className="zb-item-sub">{sub}</span>}
    </span>
    {fig && <span className="zb-item-fig">{fig}</span>}
  </button>
);

// ---------------------------------------------------------------- keypad
/** A short code being typed on the number keys (a lift, a door): one box per digit, the next one lit. */
export const Keypad: React.FC<{ len: number; typed: string; id?: string }> = ({ len, typed, id }) => (
  <div id={id} className="zb-keypad" role="group" aria-label={`Code, ${typed.length} of ${len} digits`}>
    {Array.from({ length: len }, (_, i) => (
      <span key={i} data-next={i === typed.length ? '' : undefined}>
        {typed[i] ?? ''}
      </span>
    ))}
  </div>
);

// ---------------------------------------------------------------- more
/**
 * A long explanation, kept behind a tap (or M): the card shows a single quiet "More" until it is
 * asked for. Renders nothing when there is nothing more to say.
 */
export const More: React.FC<{ text?: string | null; label?: string; children?: React.ReactNode }> = ({ text, label = 'More', children }) => {
  const [open, setOpen] = useState(false);
  const has = Boolean(text?.trim()) || Boolean(children);
  useEffect(() => {
    if (!has) return;
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.code !== 'KeyM' || e.repeat || e.metaKey || e.ctrlKey || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'))) return;
      setOpen((o) => !o);
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, [has]);
  if (!has) return null;
  return (
    <div className="zb-more" data-open={open ? '' : undefined}>
      <button type="button" className="zb-act zb-more-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <K>M</K>
        {open ? 'Less' : label}
      </button>
      {open && (
        <div className="zb-more-body" data-words="skip">
          {text}
          {children}
        </div>
      )}
    </div>
  );
};

/**
 * A few things shown one page at a time. `step()` moves on and says whether it did (false on the
 * last page, so the caller's own "continue" runs). The holder lets a key handler elsewhere ask.
 */
export const pager: { step: (() => boolean) | null } = { step: null };
export function usePages<T>(items: T[], per: number, key: string): { page: T[]; i: number; n: number; next: () => boolean } {
  const [i, setI] = useState(0);
  const last = useRef(key);
  const n = Math.max(1, Math.ceil(items.length / per));
  const ref = useRef({ i, n });
  if (last.current !== key) {
    last.current = key;
    ref.current.i = 0;
    if (i !== 0) setI(0);
  }
  ref.current.n = n;
  const next = () => {
    if (ref.current.i >= ref.current.n - 1) return false;
    ref.current.i += 1;
    setI(ref.current.i);
    return true;
  };
  useEffect(() => {
    pager.step = next;
    return () => {
      if (pager.step === next) pager.step = null;
    };
  });
  const at = Math.min(ref.current.i, n - 1);
  return { page: items.slice(at * per, at * per + per), i: at, n, next };
}
