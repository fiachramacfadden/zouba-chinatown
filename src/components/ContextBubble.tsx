import React, { useEffect, useRef } from 'react';
import type { GameEngine } from '../game/GameEngine';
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

  return (
    <div
      id="context-bubble"
      ref={ref}
      key={bubble.id}
      data-bubble={bubble.id}
      className="zb-prompt-in fixed z-30 pointer-events-auto select-none"
      style={{ left: '50%', top: '30%', transform: 'translate(-50%, -100%)', paddingBottom: 9 }}
    >
      <div className="zb-prompt" data-tail="down">
        {bubble.muted ? (
          <span className="zb-prompt-rest">{bubble.muted}</span>
        ) : (
          bubble.lines.map((l, i) => (
            <button key={i} type="button" onClick={l.onClick} className="zb-prompt-line">
              <span className="zb-k zb-k-keep">{l.key}</span>
              <span>{l.verb}</span>
              {l.hanzi && (
                <span className="zb-hz" lang="zh-Hans">
                  {l.hanzi}
                </span>
              )}
              {l.rest && <span className="zb-prompt-rest">{l.rest.replace(/^·\s*/, '')}</span>}
            </button>
          ))
        )}
      </div>
    </div>
  );
};
