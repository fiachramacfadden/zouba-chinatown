import React, { useEffect, useRef } from 'react';
import type { GameEngine } from '../game/GameEngine';
import { KEY_YELLOW } from './GtaTopLeftMenu';
import { leftOfPanels } from './hudAvoid';
import { learnUi } from '../ui/learnUi';

export type BubbleAnchor = { person: number; h?: number } | { x: number; y: number; z: number };

export interface BubbleLine {
  key: string;
  verb: string;
  hanzi?: string;
  rest?: string;
  onClick?: () => void;
}

export interface Bubble {
  id: string;
  anchor: BubbleAnchor | null;
  title?: string;
  lines: BubbleLine[];
  /** Greyed out: e.g. "Offended · back in 42s". */
  muted?: string;
  /** Accent colour of the top edge. */
  accent?: string;
}

const CSS = `
@keyframes cb-in { 0% { transform: translate(-50%, -100%) translateY(10px) scale(0.85); opacity: 0 } 100% { transform: translate(-50%, -100%); opacity: 1 } }
@keyframes cb-bob { 0%,100% { margin-top: 0 } 50% { margin-top: -4px } }
@media (prefers-reduced-motion: reduce) { .cb-root, .cb-root * { animation: none !important } }
`;

/**
 * GTA-style world prompt: a speech-bubble callout pinned over the person or thing you can act on,
 * tracked every frame (the engine projects the anchor). When the anchor is off screen it docks
 * at the top centre instead.
 */
export const ContextBubble: React.FC<{ engine: GameEngine | null; bubble: Bubble }> = ({ engine, bubble }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef(bubble.anchor);
  anchorRef.current = bubble.anchor;

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = ref.current;
      if (!el) return;
      // one thing at a time: an open word card or choice outranks action prompts
      el.style.visibility = learnUi.busy() ? 'hidden' : '';
      const a = anchorRef.current;
      let p: { x: number; y: number; visible: boolean } | null = null;
      if (engine && a) {
        if ('person' in a) {
          const q = engine.learnPersonPos(a.person);
          if (q) p = engine.learnProject(q.x, q.y + (a.h ?? 2.15), q.z);
        } else p = engine.learnProject(a.x, a.y, a.z);
      }
      const W = window.innerWidth;
      const H = window.innerHeight;
      if (p && p.visible) {
        const x = leftOfPanels(Math.max(200, Math.min(W - 200, p.x)), el.offsetWidth / 2);
        const y = Math.max(190, Math.min(H - 200, p.y));
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.dataset.docked = '0';
      } else {
        el.style.left = `${leftOfPanels(W / 2, el.offsetWidth / 2)}px`;
        el.style.top = `${Math.round(H * 0.3)}px`;
        el.dataset.docked = '1';
      }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  const accent = bubble.muted ? '#8a8a8a' : bubble.accent ?? KEY_YELLOW;
  return (
    <div
      id="context-bubble"
      ref={ref}
      key={bubble.id}
      data-bubble={bubble.id}
      className="cb-root fixed z-30 pointer-events-auto select-none"
      style={{ left: '50%', top: '30%', transform: 'translate(-50%, -100%)', animation: 'cb-in 180ms cubic-bezier(.2,.8,.2,1) both' }}
    >
      <style>{CSS}</style>
      <div>
        <div
          className="relative px-4 pt-2.5 pb-2.5 text-white"
          style={{
            background: 'rgba(14,14,16,0.80)',
            borderRadius: 12,
            boxShadow: '0 8px 30px rgba(0,0,0,0.35)',
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            minWidth: 180,
          }}
        >
          {bubble.muted ? (
            <div className="text-[15px] text-white/75 whitespace-nowrap">{bubble.muted}</div>
          ) : (
            <div className="flex flex-col gap-1">
              {bubble.lines.map((l, i) => (
                <button
                  key={i}
                  onClick={l.onClick}
                  className="flex items-center gap-2 text-left whitespace-nowrap cursor-pointer hover:opacity-80"
                  style={{ fontSize: i === 0 ? 15 : 13, fontWeight: 600, color: i === 0 ? '#fff' : 'rgba(255,255,255,0.78)' }}
                >
                  <span className={i === 0 ? 'zb-key' : 'zb-key zb-key-dim'}>{l.key}</span>
                  <span>{l.verb}</span>
                  {l.hanzi && (
                    <span className="font-cn font-bold" style={{ color: '#fff', fontSize: i === 0 ? 24 : 17, lineHeight: 1 }}>
                      {l.hanzi}
                    </span>
                  )}
                  {l.rest && <span style={{ color: 'rgba(255,255,255,0.55)' }}>{l.rest}</span>}
                </button>
              ))}
            </div>
          )}
          <div
            className="absolute left-1/2 -bottom-[9px] w-0 h-0 -translate-x-1/2"
            style={{ borderLeft: '7px solid transparent', borderRight: '7px solid transparent', borderTop: '7px solid rgba(14,14,16,0.80)' }}
          />
        </div>
      </div>
    </div>
  );
};
