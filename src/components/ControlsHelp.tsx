import React, { useEffect, useRef, useState } from 'react';
import { GTA_FONT, GtaKey, KEY_YELLOW } from './GtaTopLeftMenu';

/*
 * Controls overlay: "?" toggles a compact key list (Esc closes it). The game keeps running underneath.
 * The first time you start walking a small "? Controls" hint shows in the help-text corner, once.
 */

type Row = [keys: string[], what: string];
const SECTIONS: { id: 'foot' | 'car' | 'learn' | 'game'; title: string; cn: string; rows: Row[] }[] = [
  {
    id: 'foot',
    title: 'On foot',
    cn: '走路',
    rows: [
      [['W', 'A', 'S', 'D'], 'Walk'],
      [['Shift'], 'Run'],
      [['F'], 'Get in / take a vehicle'],
      [['E'], 'Talk, order, interact'],
      [['H'], 'Shake hands / ask the way'],
      [['C'], 'Sit down'],
      [['X'], 'Shove'],
      [['Drag'], 'Look around'],
    ],
  },
  {
    id: 'car',
    title: 'Driving',
    cn: '开车',
    rows: [
      [['W', 'S'], 'Accelerate / brake, reverse'],
      [['A', 'D'], 'Steer'],
      [['Space'], 'Handbrake'],
      [['C'], 'Hold to look behind'],
      [['H'], 'Horn'],
      [['G'], 'Shout hello (when offered)'],
      [[',', '.'], 'Radio station (or mouse wheel)'],
      [['I'], 'Karaoke lyrics (when stopped)'],
      [['F'], 'Get out'],
    ],
  },
  {
    id: 'learn',
    title: 'Learning',
    cn: '学习',
    rows: [
      [['Q'], 'Open the word card'],
      [['T'], 'Hold on a card: say it'],
      [['L'], 'Listen again'],
      [['K'], 'Save for review'],
      [['J'], 'Review your words'],
      [['R', 'G'], 'Prompt actions'],
    ],
  },
  {
    id: 'game',
    title: 'Game',
    cn: '游戏',
    rows: [
      [['V'], 'Change camera'],
      [['Tab'], 'Phone and map'],
      [['B'], 'Badges'],
      [['P'], 'Photo mode'],
      [['N'], 'Day / night'],
      [['M'], 'Mute street sounds'],
      [['?'], 'Show / hide controls'],
    ],
  },
];

const HIDE_CSS = `body.zb-help-open :is(#vehicle-prompt, #context-bubble, #learn-tag, #hud-head-prompt, #hud-banner, #hud-notify, #hud-objective) { visibility: hidden !important }`;

const HINT_KEY = 'zb.controlsHint';
const HINT_MS = 9000;
const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
};

export const ControlsHelp: React.FC<{ driving: boolean; suppressed?: boolean }> = ({ driving, suppressed }) => {
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(HINT_KEY) === '1';
    } catch {
      /* storage blocked */
    }
    let armed = !seen;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Slash' && !e.repeat) {
        e.preventDefault();
        setOpen((o) => !o);
        setHint(false);
        armed = false;
        return;
      }
      if (e.code === 'Escape') setOpen(false);
      // First walk: point at the controls once, after the unlock banners have had their moment.
      if (armed && MOVE.has(e.code)) {
        armed = false;
        try {
          localStorage.setItem(HINT_KEY, '1');
        } catch {
          /* ignore */
        }
        hintTimer.current = setTimeout(() => {
          setHint(true);
          hintTimer.current = setTimeout(() => setHint(false), HINT_MS);
        }, 5000);
      }
    };
    window.addEventListener('keydown', onKey);
    (window as unknown as { __controls?: unknown }).__controls = { open: () => setOpen(true), close: () => setOpen(false), hint: () => setHint(true) };
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(hintTimer.current);
    };
  }, []);

  // While the panel is open it is the only thing on screen: the world prompts, the learning tag and the
  // top banners/notifications step out (CSS on a body class, so their own trackers need no changes).
  useEffect(() => {
    document.body.classList.toggle('zb-help-open', open);
    return () => document.body.classList.remove('zb-help-open');
  }, [open]);

  return (
    <>
      <style>{HIDE_CSS}</style>
      {hint && !open && !suppressed && (
        <div
          id="controls-hint"
          className="fixed left-4 z-20 pointer-events-none select-none"
          style={{ top: 'calc((12px + 104px * var(--hudq, 1)) / var(--hudq, 1))', zoom: 'var(--hudq, 1)' as unknown as number, animation: 'ch-in 200ms ease-out both' }}
        >
          <style>{'@keyframes ch-in { from { opacity: 0; transform: translateY(-4px) } to { opacity: 1; transform: none } } @media (prefers-reduced-motion: reduce) { #controls-hint { animation: none !important } }'}</style>
          <div className="px-3.5 py-2.5 text-[13px] text-white leading-relaxed" style={{ background: 'rgba(0,0,0,0.78)', borderRadius: 2, fontFamily: GTA_FONT }}>
            Press <GtaKey>?</GtaKey> any time for the controls.
          </div>
        </div>
      )}
      {open && (
        <div
          id="controls-help"
          role="dialog"
          aria-label="Controls"
          className="fixed inset-0 z-[45] flex items-center justify-center pointer-events-none select-none"
          style={{ animation: 'ch-fade 160ms ease-out both' }}
        >
          <style>{'@keyframes ch-fade { from { opacity: 0 } to { opacity: 1 } } @media (prefers-reduced-motion: reduce) { #controls-help { animation: none !important } }'}</style>
          <div
            className="pointer-events-auto text-white"
            style={{ background: 'rgba(8,8,9,0.96)', boxShadow: '0 8px 32px rgba(0,0,0,0.5)', borderRadius: 2, fontFamily: GTA_FONT, padding: '18px 22px 16px', zoom: 'var(--hudq, 1)' as unknown as number, maxWidth: 'calc(100vw - 32px)' }}
          >
            <div className="flex items-baseline justify-between gap-6 mb-3">
              <div className="text-[13px] font-bold uppercase tracking-[0.12em] text-white/90">Controls</div>
              <div className="text-[11.5px] text-white/55 flex items-center">
                <GtaKey small>?</GtaKey>
                <span className="ml-1.5">or</span>
                <GtaKey small>Esc</GtaKey>
                <span className="ml-1.5">to close</span>
              </div>
            </div>
            <div className="grid gap-x-8 gap-y-4" style={{ gridTemplateColumns: 'repeat(2, minmax(220px, auto))' }}>
              {SECTIONS.map((s) => {
                const now = (s.id === 'car' && driving) || (s.id === 'foot' && !driving);
                return (
                  <div key={s.id} style={{ opacity: s.id === 'car' || s.id === 'foot' ? (now ? 1 : 0.55) : 1 }}>
                    <div className="flex items-baseline gap-2 mb-1.5 pb-1" style={{ borderBottom: `1px solid ${now ? KEY_YELLOW : 'rgba(255,255,255,0.18)'}` }}>
                      <span className="text-[12px] font-bold uppercase tracking-[0.1em]" style={{ color: now ? KEY_YELLOW : 'rgba(255,255,255,0.8)' }}>
                        {s.title}
                      </span>
                      <span className="font-cn text-[12px] text-white/55">{s.cn}</span>
                    </div>
                    {s.rows.map(([keys, what]) => (
                      <div key={what} className="flex items-center gap-3 py-[3px] text-[12.5px] leading-tight">
                        <span className="flex items-center gap-1 shrink-0" style={{ width: 92 }}>
                          {keys.map((k) => (
                            <GtaKey key={k} small>
                              {k}
                            </GtaKey>
                          ))}
                        </span>
                        <span className="text-white/85">{what}</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
