import React, { useEffect, useRef, useState } from 'react';
import { GameEvent, gameEvents } from '../game/gameEvents';
import { BADGES } from '../game/progression';
import { playMandarinPronunciation } from '../services/geminiClient';
import { GtaKey } from './GtaTopLeftMenu';
import { Medal, Tier, artFor, playBadgeChime } from './badgeArt';

/**
 * Ability badges: each word you can pronounce unlocks the matching ability.
 * - always-visible strip of earned badges under the stat bars
 * - full review panel on B (click a badge to hear it again)
 * - GTA-style "BADGE UNLOCKED" toast when one is earned
 * Medal artwork lives in ./badgeArt.
 */

interface BadgeDef {
  id: string;
  hanzi: string;
  pinyin: string;
  english: string;
  ability: string;
  color: string;
}


/** Single source of truth: progression's BADGES, in story order (its key order). */
export const BADGE_DEFS: BadgeDef[] = Object.values(BADGES).map((b) => ({ ...b, color: artFor(b.id).a }));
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
const TOAST_MS = 2500;

const CSS = `
@keyframes bp-toast { 0% { opacity: 0 } 6% { opacity: 1 } 86% { opacity: 1 } 100% { opacity: 0 } }
@keyframes bp-pop { 0% { transform: scale(0.6); opacity: 0 } 100% { transform: none; opacity: 1 } }
@keyframes bp-in { 0% { transform: scale(0.6); opacity: 0 } 100% { transform: none; opacity: 1 } }
@keyframes bp-panel { 0% { opacity: 0 } 100% { opacity: 1 } }
.bp-cell .bp-medal { transition: transform 150ms cubic-bezier(0.2,0.8,0.3,1) }
.bp-cell:hover .bp-medal { transform: translateY(-2px) }
.bp-cell:active .bp-medal { transform: scale(0.96) }
@media (prefers-reduced-motion: reduce) {
  .bp-anim { animation-duration: 1ms !important }
  .bp-cell .bp-medal { transition: none }
  .bp-cell:hover .bp-medal { transform: none }
}
`;

const MASTERY_KEY = 'zouba_mastery_v3';
function readMastery(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(MASTERY_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

/** Gold = mastered or 90%+, silver = practised or 75%+, otherwise bronze. */
function tierOf(id: string, e: { best?: number } | undefined, mastery: Record<string, string>): Tier {
  const m = mastery[id];
  const best = e?.best ?? 0;
  if (m === 'mastered' || best >= 90) return 'gold';
  if (m === 'practiced' || best >= 75) return 'silver';
  return 'bronze';
}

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
      playBadgeChime();
      clearTimeout(hide);
      hide = setTimeout(() => setToast(null), TOAST_MS + 100);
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
  const mastery = readMastery();
  const newest = got.reduce<string | null>((acc, b) => (!acc || earned[b.id].at >= earned[acc].at ? b.id : acc), null);
  // Strip keeps to the 9 most recent so it never runs into the top-centre prompts.
  const recent = new Set([...got].sort((x, y) => earned[y.id].at - earned[x.id].at).slice(0, 9).map((b) => b.id));
  const stripList = got.filter((b) => recent.has(b.id));

  return (
    <>
      <style>{CSS}</style>

      {/* Strip: sits directly under the stat bars, scales with the HUD. */}
      <div
        className="bp-strip fixed left-4 z-30 flex items-center gap-[3px] select-none"
        style={{ top: 'calc((12px + 72px * var(--hudq, 1)) / var(--hudq, 1))', zoom: 'var(--hudq, 1)' as unknown as number }}
      >
        {stripList.map((b) => (
          <button
            key={b.id}
            onClick={() => playMandarinPronunciation(b.hanzi, b.pinyin)}
            className="cursor-pointer pointer-events-auto"
            title={`${b.hanzi} ${b.pinyin} · ${b.english} → ${b.ability}`}
          >
            <div className="bp-anim" style={{ animation: fresh === b.id ? 'bp-in 220ms cubic-bezier(0.2,0.8,0.2,1) both' : undefined }}>
              <Medal id={b.id} hanzi={b.hanzi} size={24} tier={tierOf(b.id, earned[b.id], mastery)} glow={2} />
            </div>
          </button>
        ))}
        <button
          onClick={() => setOpen((o) => !o)}
          className="pointer-events-auto cursor-pointer flex items-center gap-1.5 h-[20px] pl-1 pr-2 text-[10.5px] text-white/80 hover:text-white"
          style={{ background: 'rgba(0,0,0,0.42)', borderRadius: 6, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          title="Badges (B)"
        >
          <GtaKey small>B</GtaKey>
          <span>Badges</span>
          <span className="tabular-nums text-white/55">
            {got.length}/{BADGE_DEFS.length}
          </span>
        </button>
      </div>

      {/* Unlock toast: right side under the cash. Never blocks input. */}
      {toast && (
        <div className="fixed right-4 z-50 pointer-events-none select-none" style={{ top: 'calc(40px + 200px * var(--hud, 1.35))' }}>
          <div
            key={toast.k}
            className="bp-anim flex items-center gap-3.5 pl-3 pr-6 py-3"
            style={{
              zoom: 'calc(var(--hud, 1.35) * 0.85)' as unknown as number,
              background: 'rgba(0,0,0,0.8)',
              borderRadius: 2,
              animation: `bp-toast ${TOAST_MS}ms linear both`,
            }}
          >
            <div className="bp-anim" style={{ animation: 'bp-pop 220ms cubic-bezier(0.2,0.8,0.2,1) both' }}>
              <Medal id={toast.def.id} hanzi={toast.def.hanzi} size={62} tier={tierOf(toast.def.id, earned[toast.def.id], mastery)} glow={4} />
            </div>
            <div className="leading-none whitespace-nowrap" style={{ textShadow: '0 2px 0 #000' }}>
              <div className="flex items-baseline gap-2">
                <span className="font-cn font-black text-[34px] text-white">{toast.def.hanzi}</span>
                <span className="text-[22px] font-semibold" style={{ color: '#ffd23f' }}>
                  {toast.def.pinyin}
                </span>
              </div>
              <div className="text-[14px] uppercase text-white/85 mt-2" style={{ fontFamily: DISPLAY, letterSpacing: '0.12em' }}>
                {toast.def.ability}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Badge case (B) */}
      {open && (
        <div id="badges-panel" className="fixed inset-0 z-50 flex items-center justify-center pointer-events-auto" onClick={() => setOpen(false)}>
          <div
            className="bp-anim w-[800px] select-none"
            onClick={(e) => e.stopPropagation()}
            style={{
              zoom: 'calc(var(--hud, 1.35) * 0.72)' as unknown as number,
              background: 'rgba(0,0,0,0.85)',
              borderRadius: 2,
              animation: 'bp-panel 160ms ease-out both',
            }}
          >
            <div className="flex items-baseline justify-between px-6 pt-5 pb-3">
              <div className="text-[34px] leading-none text-white uppercase" style={{ fontFamily: DISPLAY, letterSpacing: '0.03em' }}>
                Badges
              </div>
              <div className="text-[26px] leading-none tabular-nums text-white" style={{ fontFamily: DISPLAY }}>
                {got.length}
                <span className="text-white/40">/{BADGE_DEFS.length}</span>
              </div>
            </div>
            <div className="mx-6 h-[2px]" style={{ background: 'rgba(255,255,255,0.12)' }}>
              <div className="h-full bg-white" style={{ width: `${(got.length / BADGE_DEFS.length) * 100}%` }} />
            </div>

            <div className="grid grid-cols-7 gap-x-1 gap-y-2 px-4 pt-4 pb-4">
              {BADGE_DEFS.map((b) => {
                const e = earned[b.id];
                const t = tierOf(b.id, e, mastery);
                const isNew = b.id === newest;
                return (
                  <button
                    key={b.id}
                    onClick={() => playMandarinPronunciation(b.hanzi, b.pinyin)}
                    className="bp-cell group relative flex flex-col items-center pt-2.5 pb-1.5 px-1 cursor-pointer rounded-[2px] hover:bg-white/[0.06]"
                    title={e ? `${b.ability} · ${b.english}` : artFor(b.id).hint}
                  >
                    {isNew && (
                      <span
                        className="absolute top-1 right-2 px-1 py-[2px] text-[9px] leading-none text-black tracking-[0.1em] z-10"
                        style={{ fontFamily: DISPLAY, background: '#fff', borderRadius: 1 }}
                      >
                        NEW
                      </span>
                    )}
                    <div className="bp-medal">
                      <Medal id={b.id} hanzi={b.hanzi} size={76} tier={t} locked={!e} glow={e ? 4 : 0} charm={!!e} />
                    </div>
                    <div className="mt-2 h-[15px] flex items-baseline gap-1 leading-none whitespace-nowrap">
                      {e ? (
                        <>
                          <span className={`font-cn font-bold text-white ${b.hanzi.length > 2 ? 'text-[12.5px]' : 'text-[14px]'}`}>{b.hanzi}</span>
                          <span className={`font-semibold ${b.pinyin.length > 8 ? 'text-[11px]' : 'text-[12.5px]'}`} style={{ color: '#ffd23f' }}>
                            {b.pinyin}
                          </span>
                        </>
                      ) : null}
                    </div>
                    <div className="h-[13px] mt-1 text-[10.5px] leading-none uppercase tracking-[0.06em] text-white/70 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                      {e ? b.ability : artFor(b.id).hint}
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
