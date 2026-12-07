import React, { useEffect, useRef, useState } from 'react';
import type { GameEngine } from '../game/GameEngine';
import { GTA_FONT, GtaKey } from './GtaTopLeftMenu';
import { leftOfPanels } from './hudAvoid';

type Prompt = NonNullable<ReturnType<GameEngine['vehiclePrompt']>>;

const CSS = `
@keyframes vp-in { 0% { opacity: 0; transform: translate(-50%, -100%) translateY(6px) } 100% { opacity: 1; transform: translate(-50%, -100%) } }
@media (prefers-reduced-motion: reduce) { #vehicle-prompt { animation: none !important } }
`;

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
      const p = hiddenRef.current ? null : engine.vehiclePrompt();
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
    <div
      id="vehicle-prompt"
      ref={ref}
      data-kind={prompt.kind}
      className="fixed z-30 pointer-events-none select-none"
      style={{ left: '50%', top: '40%', transform: 'translate(-50%, -100%)', animation: 'vp-in 160ms ease-out both' }}
    >
      <style>{CSS}</style>
      <div
        className="flex items-center gap-2 whitespace-nowrap text-white"
        style={{
          background: 'rgba(0,0,0,0.82)',
          borderRadius: 999,
          padding: '7px 18px 7px 10px',
          fontFamily: GTA_FONT,
          fontSize: 'calc(15px * var(--hud, 1.35))',
          fontWeight: 600,
          letterSpacing: '0.01em',
        }}
      >
        <span style={{ zoom: 'calc(var(--hud, 1.35) * 1.05)' } as React.CSSProperties}>
          <GtaKey>{prompt.key ?? 'F'}</GtaKey>
        </span>
        <span>{prompt.verb}</span>
        <span className="text-white/55">·</span>
        <span className="font-cn">{prompt.cn}</span>
        {prompt.alt && (
          <>
            <span className="text-white/35" style={{ margin: '0 2px' }}>|</span>
            <span style={{ zoom: 'calc(var(--hud, 1.35) * 1.05)' } as React.CSSProperties}>
              <GtaKey>{prompt.alt.key}</GtaKey>
            </span>
            <span>{prompt.alt.verb}</span>
            <span className="text-white/55">·</span>
            <span className="font-cn">{prompt.alt.cn}</span>
          </>
        )}
      </div>
    </div>
  );
};
