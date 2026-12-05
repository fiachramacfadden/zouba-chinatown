import React, { useEffect, useRef, useState } from 'react';
import { GameEvent, gameEvents } from '../game/gameEvents';
import { BADGES } from '../game/progression';
import { playMandarinPronunciation } from '../services/geminiClient';
import { GtaKey } from './GtaTopLeftMenu';
import { Medal, TIERS, Tier, artFor, playBadgeChime } from './badgeArt';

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
const NEON = 'linear-gradient(90deg,#ff3ea5 0%,#ff8a3d 50%,#2ef2c2 100%)';
const TOAST_MS = 2500;

const CSS = `
@keyframes bp-toast { 0% { transform: translateX(28px) skewX(-6deg); opacity: 0 } 8% { transform: none; opacity: 1 } 86% { opacity: 1; transform: none } 100% { opacity: 0; transform: translateX(12px) } }
@keyframes bp-flip { 0% { transform: perspective(400px) rotateY(-540deg) scale(0.3); opacity: 0 } 55% { opacity: 1 } 72% { transform: perspective(400px) rotateY(14deg) scale(1.12) } 100% { transform: perspective(400px) rotateY(0) scale(1) } }
@keyframes bp-ray { 0% { transform: rotate(var(--r)) translateY(-26px) scaleY(0.2); opacity: 0 } 20% { opacity: 1 } 100% { transform: rotate(var(--r)) translateY(-66px) scaleY(1); opacity: 0 } }
@keyframes bp-ring { 0% { transform: scale(0.5); opacity: 0.9 } 100% { transform: scale(1.9); opacity: 0 } }
@keyframes bp-shine { 0% { transform: translateX(0) } 100% { transform: translateX(200px) } }
@keyframes bp-in { 0% { transform: scale(0.3) rotate(-25deg); opacity: 0 } 70% { transform: scale(1.18) rotate(4deg) } 100% { transform: none; opacity: 1 } }
@keyframes bp-panel { 0% { opacity: 0; transform: translateY(8px) scale(0.985) } 100% { opacity: 1; transform: none } }
@keyframes bp-text { 0% { opacity: 0; transform: translateX(-10px) } 100% { opacity: 1; transform: none } }
@keyframes bp-newglow { 0%,100% { box-shadow: 0 0 0 1.5px #ff3ea5, 0 0 14px rgba(255,62,165,0.45) } 50% { box-shadow: 0 0 0 1.5px #ff8a3d, 0 0 22px rgba(255,138,61,0.6) } }
.bpm-shine { animation: bp-shine 700ms cubic-bezier(0.3,0,0.2,1) 650ms both }
.bp-cell .bp-medal { transition: transform 160ms cubic-bezier(0.2,0.8,0.3,1), filter 160ms }
.bp-cell:hover .bp-medal { transform: translateY(-3px) scale(1.05) }
.bp-cell:active .bp-medal { transform: scale(0.96) }
.bp-strip-btn { transition: transform 140ms cubic-bezier(0.2,0.8,0.3,1) }
.bp-strip-btn:hover { transform: translateY(-2px) scale(1.12) }
@media (prefers-reduced-motion: reduce) {
  .bp-anim, .bpm-shine, .bp-burst * { animation-duration: 1ms !important; animation-delay: 0ms !important }
  .bp-burst { display: none }
  .bp-new { animation: none !important; box-shadow: 0 0 0 1.5px #ff3ea5 !important }
  .bp-cell .bp-medal, .bp-strip-btn { transition: none }
  .bp-cell:hover .bp-medal, .bp-strip-btn:hover { transform: none }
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

/** Burst of neon rays and a ring behind the toast medal. */
const Burst: React.FC<{ color: string }> = ({ color }) => (
  <div className="bp-burst absolute inset-0 pointer-events-none" aria-hidden>
    <div
      className="absolute inset-0 rounded-full"
      style={{ border: `3px solid ${color}`, animation: 'bp-ring 700ms cubic-bezier(0.2,0.7,0.3,1) 380ms both' }}
    />
    {Array.from({ length: 12 }, (_, i) => (
      <span
        key={i}
        className="absolute left-1/2 top-1/2"
        style={{
          width: 4,
          height: i % 2 ? 12 : 18,
          marginLeft: -2,
          marginTop: i % 2 ? -6 : -9,
          borderRadius: 2,
          background: i % 3 === 0 ? '#fff' : i % 3 === 1 ? color : '#ff3ea5',
          ['--r' as string]: `${i * 30}deg`,
          animation: `bp-ray 620ms cubic-bezier(0.15,0.7,0.3,1) ${380 + (i % 2) * 50}ms both`,
        }}
      />
    ))}
  </div>
);

const TierPip: React.FC<{ tier: Tier }> = ({ tier }) => (
  <span
    className="inline-flex items-center gap-1 text-[9.5px] uppercase tracking-[0.14em] leading-none"
    style={{ color: TIERS[tier].ink }}
  >
    <span className="inline-block w-[7px] h-[7px] rotate-45" style={{ background: `linear-gradient(135deg, ${TIERS[tier].stops[0]}, ${TIERS[tier].stops[2]})` }} />
    {TIERS[tier].label}
  </span>
);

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
  const tiers = got.map((b) => tierOf(b.id, earned[b.id], mastery));
  const tierCount = (t: Tier) => tiers.filter((x) => x === t).length;
  // Strip keeps to the 9 most recent so it never runs into the top-centre prompts.
  const recent = new Set([...got].sort((x, y) => earned[y.id].at - earned[x.id].at).slice(0, 9).map((b) => b.id));
  const stripList = got.filter((b) => recent.has(b.id));
  const rows = Array.from({ length: Math.ceil(BADGE_DEFS.length / 7) }, (_, i) => BADGE_DEFS.slice(i * 7, i * 7 + 7));

  return (
    <>
      <style>{CSS}</style>

      {/* Strip: sits directly under the stat bars, scales with the HUD. */}
      <div
        className="bp-strip fixed left-4 z-30 flex items-center gap-[3px] select-none"
        style={{ top: 'calc((10px + 110px * var(--hud, 1.35)) / var(--hud, 1.35))', zoom: 'var(--hud, 1.35)' as unknown as number }}
      >
        {stripList.map((b) => (
          <button
            key={b.id}
            onClick={() => playMandarinPronunciation(b.hanzi, b.pinyin)}
            className="bp-strip-btn cursor-pointer pointer-events-auto"
            title={`${b.hanzi} ${b.pinyin} · ${b.english} → ${b.ability}`}
          >
            <div className="bp-anim" style={{ animation: fresh === b.id ? 'bp-in 480ms cubic-bezier(0.2,0.9,0.3,1.3) both' : undefined }}>
              <Medal id={b.id} hanzi={b.hanzi} size={30} tier={tierOf(b.id, earned[b.id], mastery)} glow={3} />
            </div>
          </button>
        ))}
        <button
          onClick={() => setOpen((o) => !o)}
          className="pointer-events-auto cursor-pointer flex items-center gap-1 h-[22px] pl-1 pr-1.5 ml-1 text-[11px] text-white/85 hover:text-white"
          style={{ background: 'rgba(0,0,0,0.6)', borderRadius: 2, boxShadow: 'inset 0 -2px 0 #ff3ea5' }}
          title="Badges (B)"
        >
          <GtaKey small>B</GtaKey>
          <span>Badges</span>
          <span className="tabular-nums text-white/55">
            {got.length}/{BADGE_DEFS.length}
          </span>
        </button>
      </div>

      {/* Unlock toast: right side under the cash, clear of the centre banners. Never blocks input. */}
      {toast && (
        <div className="fixed right-4 z-50 pointer-events-none select-none" style={{ top: 'calc(40px + 200px * var(--hud, 1.35))' }}>
          <div
            key={toast.k}
            className="bp-anim relative flex items-center gap-4 pl-3 pr-6 py-3 overflow-visible"
            style={{
              zoom: 'calc(var(--hud, 1.35) * 0.85)' as unknown as number,
              background: 'linear-gradient(100deg, rgba(10,4,18,0.92) 0%, rgba(20,6,30,0.88) 60%, rgba(10,4,18,0.8) 100%)',
              borderRadius: 2,
              boxShadow: `0 0 24px ${toast.def.color}33`,
              animation: `bp-toast ${TOAST_MS}ms ease-out both`,
            }}
          >
            <div className="absolute left-0 right-0 bottom-0 h-[3px]" style={{ background: NEON }} />
            <div className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: toast.def.color }} />
            <div className="relative w-[84px] h-[84px] shrink-0">
              <Burst color={toast.def.color} />
              <div className="bp-anim relative" style={{ animation: 'bp-flip 640ms cubic-bezier(0.2,0.8,0.25,1) both' }}>
                <Medal
                  id={toast.def.id}
                  hanzi={toast.def.hanzi}
                  size={84}
                  tier={tierOf(toast.def.id, earned[toast.def.id], mastery)}
                  glow={10}
                  shine
                  charm
                />
              </div>
            </div>
            <div className="bp-anim" style={{ animation: 'bp-text 280ms ease-out 260ms both' }}>
              <div className="text-[14px] leading-none tracking-[0.2em] flex items-center gap-2" style={{ fontFamily: DISPLAY }}>
                <span style={{ background: NEON, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>BADGE UNLOCKED</span>
              </div>
              <div className="flex items-baseline gap-2 mt-2 leading-none whitespace-nowrap">
                <span className="font-cn font-black text-[30px] text-white" style={{ textShadow: `0 0 12px ${toast.def.color}aa` }}>
                  {toast.def.hanzi}
                </span>
                <span className="text-[20px] font-semibold" style={{ color: '#ffd23f' }}>
                  {toast.def.pinyin}
                </span>
                <span className="text-white/40 text-[20px]">·</span>
                <span className="text-[26px] uppercase text-white" style={{ fontFamily: DISPLAY, letterSpacing: '0.02em' }}>
                  {toast.def.ability}
                </span>
              </div>
              <div className="text-[12px] text-white/60 mt-1.5">
                “{toast.def.english}” · press <span className="text-white/85">B</span> for your collection
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Trophy case (B) */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-auto" onClick={() => setOpen(false)}>
          <div
            className="bp-anim relative w-[860px] select-none overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            style={{
              zoom: 'calc(var(--hud, 1.35) * 0.72)' as unknown as number,
              background: 'radial-gradient(120% 80% at 50% 0%, rgba(60,16,70,0.9) 0%, rgba(12,6,20,0.94) 55%, rgba(6,4,12,0.96) 100%)',
              borderRadius: 3,
              boxShadow: '0 0 0 1px rgba(255,62,165,0.35), 0 20px 60px rgba(0,0,0,0.6), 0 0 40px rgba(255,62,165,0.15)',
              animation: 'bp-panel 180ms cubic-bezier(0.2,0.8,0.3,1) both',
            }}
          >
            <div className="h-[3px]" style={{ background: NEON }} />
            <div className="flex items-end justify-between px-6 pt-5 pb-4">
              <div>
                <div
                  className="text-[40px] leading-none uppercase"
                  style={{ fontFamily: DISPLAY, letterSpacing: '0.04em', background: 'linear-gradient(180deg,#fff 0%,#ffd0ea 45%,#ff3ea5 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', filter: 'drop-shadow(0 2px 0 #000)' }}
                >
                  Badge Collection
                </div>
                <div className="text-[13px] text-white/70 mt-2">Say a word well enough and you can do it. Click a badge to hear it.</div>
              </div>
              <div className="text-right">
                <div className="text-[40px] leading-none tabular-nums" style={{ fontFamily: DISPLAY, color: '#fff', filter: 'drop-shadow(0 0 10px rgba(46,242,194,0.45))' }}>
                  <span style={{ color: '#2ef2c2' }}>{got.length}</span>
                  <span className="text-white/40 text-[26px]">/{BADGE_DEFS.length}</span>
                </div>
                <div className="flex items-center gap-3 justify-end mt-2">
                  {(['gold', 'silver', 'bronze'] as Tier[]).map((t) => (
                    <span key={t} className="flex items-center gap-1">
                      <TierPip tier={t} />
                      <span className="text-[11px] tabular-nums text-white/80">{tierCount(t)}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="mx-6 h-[5px] rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.08)' }}>
              <div className="h-full rounded-full" style={{ width: `${(got.length / BADGE_DEFS.length) * 100}%`, background: NEON, boxShadow: '0 0 10px rgba(255,62,165,0.6)' }} />
            </div>

            <div className="px-4 pt-4 pb-3">
              {rows.map((row, ri) => (
                <div key={ri} className="relative mb-3">
                  <div className="grid grid-cols-7 gap-1 relative z-10">
                    {row.map((b) => {
                      const e = earned[b.id];
                      const t = tierOf(b.id, e, mastery);
                      const isNew = b.id === newest;
                      return (
                        <button
                          key={b.id}
                          onClick={() => playMandarinPronunciation(b.hanzi, b.pinyin)}
                          className={`bp-cell relative flex flex-col items-center pt-3 pb-2.5 px-1 cursor-pointer rounded-[3px] hover:bg-white/[0.07] ${isNew ? 'bp-new' : ''}`}
                          style={isNew ? { background: 'rgba(255,62,165,0.1)', animation: 'bp-newglow 2.4s ease-in-out infinite' } : undefined}
                          title={e ? `${b.hanzi} ${b.pinyin} · ${b.english} → ${b.ability}` : `Locked: ${artFor(b.id).hint}`}
                        >
                          {isNew && (
                            <span
                              className="absolute -top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-[2px] text-[9.5px] leading-none text-white tracking-[0.16em] z-10"
                              style={{ fontFamily: DISPLAY, background: '#ff3ea5', borderRadius: 2, boxShadow: '0 0 8px rgba(255,62,165,0.7)' }}
                            >
                              NEWEST
                            </span>
                          )}
                          <div className="bp-medal">
                            <Medal id={b.id} hanzi={b.hanzi} size={80} tier={t} locked={!e} glow={e ? 7 : 0} charm />
                          </div>
                          {e ? (
                            <>
                              <div className="mt-2 flex items-baseline gap-1 leading-none whitespace-nowrap">
                                <span className="font-cn font-bold text-[15px] text-white">{b.hanzi}</span>
                                <span className="text-[12.5px] font-semibold" style={{ color: '#ffd23f' }}>
                                  {b.pinyin}
                                </span>
                              </div>
                              <div className="text-[11.5px] mt-1 leading-tight text-center line-clamp-1" style={{ color: b.color }}>
                                {b.ability}
                              </div>
                              <div className="mt-1.5 flex items-center gap-1.5">
                                <TierPip tier={t} />
                                {e.best != null && <span className="text-[10px] tabular-nums text-white/55">{e.best}%</span>}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="mt-2 text-[12px] leading-none uppercase tracking-[0.14em] text-white/35" style={{ fontFamily: DISPLAY }}>
                                Locked
                              </div>
                              <div className="text-[11px] mt-1.5 leading-tight text-center text-white/55 px-0.5">{artFor(b.id).hint}</div>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {/* glass shelf */}
                  <div
                    className="absolute left-0 right-0 h-[6px] rounded-[1px]"
                    style={{ bottom: -5, background: 'linear-gradient(180deg, rgba(255,255,255,0.22), rgba(255,255,255,0.03))', boxShadow: '0 1px 0 rgba(255,62,165,0.5), 0 8px 18px rgba(0,0,0,0.5)' }}
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between px-6 pb-4 text-[11px] text-white/45">
              <span>Bronze: earned · Silver: practised · Gold: mastered (90%+)</span>
              <span className="flex items-center gap-1">
                <GtaKey small>B</GtaKey> close
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
