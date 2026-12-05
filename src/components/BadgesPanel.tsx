import React, { useEffect, useRef, useState } from 'react';
import { GameEvent, gameEvents } from '../game/gameEvents';
import { BADGES } from '../game/progression';
import { playMandarinPronunciation } from '../services/geminiClient';
import { GtaKey } from './GtaTopLeftMenu';

/**
 * Ability badges: each word you can pronounce unlocks the matching ability.
 * - always-visible strip of earned badges under the stat bars
 * - full review panel on B (click a badge to hear it again)
 * - GTA-style "BADGE UNLOCKED" toast when one is earned
 */

interface BadgeDef {
  id: string;
  hanzi: string;
  pinyin: string;
  english: string;
  ability: string;
  color: string;
}

const PALETTE = ['#7ff0c4', '#ff7eb6', '#ffd23f', '#ffa94d', '#c3a8ff', '#6ec6ff', '#ff8a80', '#9ff2b0', '#f7a8ff', '#ffe27a', '#80e0ff', '#ffb38a', '#b8f27a', '#d0b8ff'];

/** Single source of truth: progression's BADGES, in story order (its key order). */
export const BADGE_DEFS: BadgeDef[] = Object.values(BADGES).map((b, i) => ({ ...b, color: PALETTE[i % PALETTE.length] }));
const DEF = Object.fromEntries(BADGE_DEFS.map((b) => [b.id, b]));
const HANZI_TO_ID = Object.fromEntries(BADGE_DEFS.map((b) => [b.hanzi, b.id]));

const STORE = 'zouba_badges_v1';
type Earned = Record<string, { at: number; best?: number }>;

function load(): Earned {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

const DISPLAY = "'Impact','Haettenschweiler','Arial Black',sans-serif";
const CSS = `
@keyframes bp-toast { 0% { transform: translateX(24px); opacity: 0 } 9% { transform: none; opacity: 1 } 88% { opacity: 1 } 100% { opacity: 0 } }
@keyframes bp-stamp { 0% { transform: scale(2.2) rotate(-12deg); opacity: 0 } 55% { transform: scale(0.92) rotate(2deg); opacity: 1 } 100% { transform: none } }
@keyframes bp-in { 0% { transform: scale(0.4); opacity: 0 } 70% { transform: scale(1.12) } 100% { transform: none; opacity: 1 } }
@keyframes bp-panel { 0% { opacity: 0; transform: translateY(6px) } 100% { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) { .bp-anim { animation-duration: 1ms !important } }
`;

/** Round GTA weapon-wheel style medallion with the hanzi in the middle. */
const Medallion: React.FC<{ def: BadgeDef; earned: boolean; size: number; pop?: boolean }> = ({ def, earned, size, pop }) => {
  const chars = def.hanzi.length;
  const fs = size * (chars === 1 ? 0.52 : chars === 2 ? 0.36 : 0.27);
  return (
    <div
      className={`rounded-full flex items-center justify-center shrink-0 font-cn font-bold leading-none ${pop ? 'bp-anim' : ''}`}
      style={{
        width: size,
        height: size,
        fontSize: fs,
        letterSpacing: chars > 1 ? '-0.04em' : 0,
        color: earned ? '#fff' : 'rgba(255,255,255,0.35)',
        background: earned ? `radial-gradient(circle at 50% 38%, ${def.color} 0%, ${def.color}cc 55%, #000 140%)` : '#1b1b1f',
        border: `${Math.max(2, Math.round(size / 12))}px solid #000`,
        boxShadow: earned ? '0 2px 0 rgba(0,0,0,0.5), inset 0 0 0 2px rgba(255,255,255,0.25)' : '0 2px 0 rgba(0,0,0,0.5)',
        textShadow: earned ? '0 1px 0 #000, 0 0 3px rgba(0,0,0,0.6)' : 'none',
        animation: pop ? 'bp-in 420ms cubic-bezier(0.2,0.9,0.3,1.3) both' : undefined,
      }}
    >
      {earned ? def.hanzi : '?'}
    </div>
  );
};

export const BadgesPanel: React.FC = () => {
  const [earned, setEarned] = useState<Earned>(() => (typeof window === 'undefined' ? {} : load()));
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<{ def: BadgeDef; k: number } | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const lastScore = useRef<{ hanzi: string; score: number } | null>(null);

  // Persist.
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(earned));
    } catch {
      /* private mode */
    }
  }, [earned]);

  // Initialise from progression (badges earned before this mounted).
  useEffect(() => {
    const prog = (window as unknown as { __prog?: { progression?: { getBadges?: () => { id: string }[] } } }).__prog;
    const list = prog?.progression?.getBadges?.() || [];
    const latest = gameEvents.latest('badge');
    const ids = [...list.map((b) => b.id), ...(latest ? [latest.id] : [])].filter((id) => DEF[id]);
    if (ids.length) {
      setEarned((e) => {
        const n = { ...e };
        ids.forEach((id) => (n[id] = n[id] || { at: Date.now() }));
        return n;
      });
    }
  }, []);

  // Listen for new badges and pronunciation scores.
  useEffect(() => {
    let hide: ReturnType<typeof setTimeout> | undefined;
    let k = 0;
    const off = gameEvents.on((e: GameEvent) => {
      if (e.type === 'speech' && e.phase === 'done' && typeof e.score === 'number') {
        // `heard` is the learner's attempt; the target hanzi comes from the open card.
        const target = (document.querySelector('[data-target-hanzi]') as HTMLElement | null)?.dataset.targetHanzi;
        if (target) {
          lastScore.current = { hanzi: target, score: e.score };
          const id = HANZI_TO_ID[target];
          if (id && e.passed) {
            setEarned((cur) => (cur[id] ? { ...cur, [id]: { ...cur[id], best: Math.max(cur[id].best ?? 0, e.score!) } } : cur));
          }
        }
        return;
      }
      if (e.type !== 'badge' || !DEF[e.id]) return;
      const def = DEF[e.id];
      setEarned((cur) => {
        const best = lastScore.current?.hanzi === def.hanzi ? lastScore.current.score : cur[e.id]?.best;
        if (cur[e.id]) return best != null ? { ...cur, [e.id]: { ...cur[e.id], best: Math.max(cur[e.id].best ?? 0, best) } } : cur;
        return { ...cur, [e.id]: { at: Date.now(), ...(best != null ? { best } : {}) } };
      });
      setFresh(e.id);
      setToast({ def, k: ++k });
      clearTimeout(hide);
      hide = setTimeout(() => setToast(null), 3600);
    });
    return () => {
      off();
      clearTimeout(hide);
    };
  }, []);

  // B toggles the review panel, Esc closes it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.code === 'KeyB' && !e.repeat && !e.metaKey && !e.ctrlKey) setOpen((o) => !o);
      else if (e.code === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const got = BADGE_DEFS.filter((b) => earned[b.id]);

  return (
    <>
      <style>{CSS}</style>

      {/* Strip: sits directly under the stat bars, scales with the HUD. */}
      <div
        className="bp-strip fixed left-4 z-30 flex items-center gap-1 select-none"
        style={{ top: 'calc((12px + 110px * var(--hud, 1.35)) / var(--hud, 1.35))', zoom: 'var(--hud, 1.35)' as unknown as number }}
      >
        {got.map((b) => (
          <button
            key={b.id}
            onClick={() => playMandarinPronunciation(b.hanzi, b.pinyin)}
            className="cursor-pointer pointer-events-auto rounded-full"
            title={`${b.hanzi} ${b.pinyin} · ${b.english} → ${b.ability}`}
          >
            <Medallion def={b} earned size={28} pop={fresh === b.id} />
          </button>
        ))}
        <button
          onClick={() => setOpen((o) => !o)}
          className="pointer-events-auto cursor-pointer flex items-center gap-1 h-[22px] pl-1 pr-1.5 ml-0.5 text-[11px] text-white/85 hover:text-white"
          style={{ background: 'rgba(0,0,0,0.55)', borderRadius: 2 }}
          title="Badges (B)"
        >
          <GtaKey small>B</GtaKey>
          <span>Badges</span>
          <span className="tabular-nums text-white/55">
            {got.length}/{BADGE_DEFS.length}
          </span>
        </button>
      </div>

      {/* Toast */}
      {toast && (
        // Right side under the cash, clear of the top-centre prompts and the centre banner.
        <div className="fixed right-4 z-50 pointer-events-none select-none" style={{ top: 'calc(40px + 200px * var(--hud, 1.35))' }}>
          <div
            key={toast.k}
            className="bp-anim flex items-center gap-4 pl-4 pr-6 py-3"
            style={{ zoom: 'calc(var(--hud, 1.35) * 0.85)' as unknown as number, background: 'rgba(0,0,0,0.8)', borderRadius: 2, animation: 'bp-toast 3600ms ease-out both' }}
          >
            <div className="bp-anim" style={{ animation: 'bp-stamp 520ms cubic-bezier(0.2,0.9,0.3,1.2) 120ms both' }}>
              <Medallion def={toast.def} earned size={58} />
            </div>
            <div>
              <div className="text-[13px] leading-none tracking-[0.14em]" style={{ fontFamily: DISPLAY, color: toast.def.color }}>
                BADGE UNLOCKED
              </div>
              <div className="text-[26px] leading-none text-white mt-1.5 uppercase" style={{ fontFamily: DISPLAY, letterSpacing: '0.02em' }}>
                {toast.def.ability}
              </div>
              <div className="text-[13px] text-white/85 mt-1.5">
                <span className="font-cn font-bold text-white">{toast.def.hanzi}</span>{' '}
                <span style={{ color: '#ffd23f' }}>{toast.def.pinyin}</span> · {toast.def.english}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Review panel (B) */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-auto" onClick={() => setOpen(false)}>
          <div
            className="bp-anim w-[680px] select-none"
            onClick={(e) => e.stopPropagation()}
            style={{ zoom: 'calc(var(--hud, 1.35) * 0.8)' as unknown as number, background: 'rgba(0,0,0,0.82)', borderRadius: 2, animation: 'bp-panel 160ms ease-out both' }}
          >
            <div className="flex items-end justify-between px-5 pt-4 pb-3">
              <div>
                <div className="text-[30px] leading-none text-white uppercase" style={{ fontFamily: DISPLAY, letterSpacing: '0.03em' }}>
                  Badges
                </div>
                <div className="text-[12.5px] text-white/70 mt-1.5">
                  Say a word well enough and you earn what it does. Click a badge to hear it.
                </div>
              </div>
              <div className="text-right">
                <div className="text-[26px] leading-none tabular-nums" style={{ fontFamily: DISPLAY, color: '#9ff2b0' }}>
                  {got.length}/{BADGE_DEFS.length}
                </div>
                <div className="text-[11px] text-white/50 mt-1 flex items-center gap-1 justify-end">
                  <GtaKey small>B</GtaKey> close
                </div>
              </div>
            </div>
            <div className="h-[3px]" style={{ background: 'rgba(255,255,255,0.1)' }}>
              <div className="h-full" style={{ width: `${(got.length / BADGE_DEFS.length) * 100}%`, background: '#9ff2b0' }} />
            </div>
            <div className="py-1 grid grid-cols-2">
              {BADGE_DEFS.map((b) => {
                const e = earned[b.id];
                return (
                  <button
                    key={b.id}
                    onClick={() => playMandarinPronunciation(b.hanzi, b.pinyin)}
                    className="group w-full flex items-center gap-3 px-4 py-2 text-left cursor-pointer hover:bg-white/10 min-w-0"
                  >
                    <Medallion def={b} earned={!!e} size={42} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2 leading-none">
                        <span className={`font-cn text-[20px] font-bold shrink-0 ${e ? 'text-white' : 'text-white/45'}`}>{b.hanzi}</span>
                        <span className="text-[15px] font-semibold" style={{ color: e ? '#ffd23f' : 'rgba(255,210,63,0.45)' }}>
                          {b.pinyin}
                        </span>
                        <span className={`text-[12.5px] truncate ${e ? 'text-white/80' : 'text-white/40'}`}>· {b.english}</span>
                      </div>
                      <div className={`text-[12px] mt-1 truncate ${e ? 'text-white/90' : 'text-white/40'}`}>
                        → <span style={{ color: e ? b.color : undefined }}>{b.ability}</span>
                        {!e && <span className="text-white/35"> · say {b.hanzi} to earn</span>}
                      </div>
                    </div>
                    <div className="text-right shrink-0 w-[46px]">
                      {e ? (
                        e.best != null ? (
                          <>
                            <div className="text-[20px] leading-none tabular-nums" style={{ fontFamily: DISPLAY, color: e.best >= 90 ? '#9ff2b0' : '#fff' }}>
                              {e.best}%
                            </div>
                            <div className="text-[10px] text-white/45 mt-0.5 uppercase tracking-wider">best</div>
                          </>
                        ) : (
                          <div className="text-[11px] text-white/55 uppercase tracking-wider">earned</div>
                        )
                      ) : (
                        <div className="text-[11px] text-white/30 uppercase tracking-wider">locked</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
