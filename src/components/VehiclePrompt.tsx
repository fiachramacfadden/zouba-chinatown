import React, { useEffect, useRef, useState } from 'react';
import type { GameEngine } from '../game/GameEngine';
import { leftOfPanels } from './hudAvoid';
import { learnUi } from '../ui/learnUi';

type Prompt = NonNullable<ReturnType<GameEngine['vehiclePrompt']>>;

/**
 * On foot within reach of any vehicle (parked, passing traffic, SG Bus, police): one flat pill
 * just above the player's head, e.g. "F  Pull out the taxi uncle · 抢车". Polled every frame from
 * the engine; React only re-renders when the wording changes.
 */
export const VehiclePrompt: React.FC<{ engine: GameEngine | null; hidden?: boolean }> = ({ engine, hidden }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const keyRef = useRef('');
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;

  useEffect(() => {
    if (!engine) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const p = hiddenRef.current || learnUi.busy() ? null : engine.vehiclePrompt();
      const key = p ? `${p.key ?? 'F'}|${p.verb}|${p.cn}|${p.alt?.verb ?? ''}` : '';
      if (key !== keyRef.current) {
        keyRef.current = key;
        setPrompt(p);
      }
      const el = ref.current;
      if (!el) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const h = window.__zbHead;
      // Pinned just above the head; the third-person camera keeps that near the screen centre.
      const x = h?.visible ? Math.max(W * 0.3, Math.min(W * 0.7, h.x)) : W / 2;
      const y = h?.visible ? Math.max(120, Math.min(H * 0.6, h.y - 26)) : H * 0.4;
      el.style.left = `${Math.round(leftOfPanels(x, el.offsetWidth / 2))}px`;
      el.style.top = `${Math.round(y)}px`;
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  if (!prompt) return null;
  return (
    <div id="vehicle-prompt" ref={ref} data-kind={prompt.kind} className="zb-prompt-in fixed z-30 pointer-events-none select-none" style={{ left: '50%', top: '40%', transform: 'translate(-50%, -100%)' }}>
      <div className="zb-prompt" style={{ flexDirection: 'row', gap: 16 }}>
        <span className="zb-prompt-line">
          <span className="zb-k zb-k-keep">{prompt.key ?? 'F'}</span>
          <span>{prompt.verb}</span>
          <span className="zb-hz zb-prompt-rest" lang="zh-Hans" style={{ fontSize: 16 }}>{prompt.cn}</span>
        </span>
        {prompt.alt && (
          <span className="zb-prompt-line" style={{ fontSize: 'inherit', color: 'inherit' }}>
            <span className="zb-k zb-k-keep">{prompt.alt.key}</span>
            <span>{prompt.alt.verb}</span>
            <span className="zb-hz zb-prompt-rest" lang="zh-Hans" style={{ fontSize: 16 }}>{prompt.alt.cn}</span>
          </span>
        )}
      </div>
    </div>
  );
};
