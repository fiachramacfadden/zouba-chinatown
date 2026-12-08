import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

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
      [['F'], 'Get in a vehicle'],
      [['E'], 'Talk, order'],
      [['H'], 'Shake hands'],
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
      [['W', 'S'], 'Go, brake'],
      [['A', 'D'], 'Steer'],
      [['Space'], 'Handbrake'],
      [['C'], 'Look behind'],
      [['H'], 'Horn'],
      [['G'], 'Shout hello'],
      [[',', '.'], 'Radio station'],
      [['I'], 'Karaoke lyrics'],
      [['F'], 'Get out'],
    ],
  },
  {
    id: 'learn',
    title: 'Learning',
    cn: '学习',
    rows: [
      [['Q'], 'Word card'],
      [['T'], 'Hold: say it'],
      [['L'], 'Listen again'],
      [['K'], 'Save for review'],
      [['J'], 'Journal'],
      [['R', 'G'], 'Prompt actions'],
    ],
  },
  {
    id: 'game',
    title: 'Game',
    cn: '游戏',
    rows: [
      [['V'], 'Camera'],
      [['Tab'], 'Phone'],
      [['B'], 'Badges'],
      [['P'], 'Photo mode'],
      [['N'], 'Day / night'],
      [['M'], 'Mute'],
      [['?'], 'Controls'],
    ],
  },
];

const HIDE_CSS = `body.zb-help-open :is(#vehicle-prompt, #context-bubble, #learn-tag, #hud-head-prompt, #hud-banner, #hud-notify, #hud-objective, #zb-subtitle, #word-card, .zb-hint, #dir-call, #boot-hint) { visibility: hidden !important }`;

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
        <div id="controls-hint" className="zb-ui zb-halo zb-in fixed left-1/2 z-20 pointer-events-none select-none" style={{ bottom: 120, translate: '-50% 0', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500 }}>
          <span className="zb-key">?</span> controls
        </div>
      )}
      {open && (
        <div id="controls-help" className="zb-scrim z-[45] pointer-events-none select-none" style={{ ['--panel-w' as string]: '600px' }}>
          <div className="zb-panel pointer-events-auto" role="dialog" aria-label="Controls">
            <div className="zb-bar">
              <div className="zb-bar-title" style={{ paddingLeft: 14 }}>Controls</div>
              <button type="button" className="zb-tool" aria-label="Close (?)" onClick={() => setOpen(false)}>
                <X size={19} strokeWidth={1.75} />
              </button>
            </div>
            <div className="zb-panel-body">
              <div className="zb-keys">
                {SECTIONS.map((s) => {
                  const dim = (s.id === 'car' && !driving) || (s.id === 'foot' && driving);
                  return (
                    <div key={s.id} data-dim={dim ? '' : undefined}>
                      <div className="zb-label" style={{ padding: '10px 6px 4px' }}>
                        {s.title} <span className="zb-hz" lang="zh-Hans">{s.cn}</span>
                      </div>
                      {s.rows.map(([keys, what]) => (
                        <div key={what} className="zb-keys-row">
                          <span>
                            {keys.map((k) => (
                              <span key={k} className="zb-k zb-k-keep">
                                {k}
                              </span>
                            ))}
                          </span>
                          <span>{what}</span>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
