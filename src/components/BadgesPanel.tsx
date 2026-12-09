import React, { useEffect, useRef, useState } from 'react';
import { GameEvent, gameEvents } from '../game/gameEvents';
import { BADGES } from '../game/progression';
import { listen } from '../services/geminiClient';
import { X } from 'lucide-react';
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

const TOAST_MS = 2500;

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
  const [hint, setHint] = useState<string | null>(null);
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

  return (
    <>
      {/* Unlock toast: right side under the cash. Never blocks input. */}
      {toast && (
        <div className="zb-badge-toast">
          <div key={toast.k} className="zb-toast" style={{ ['--life' as string]: `${TOAST_MS - 160}ms`, alignItems: 'center', gap: 12, paddingLeft: 12 }}>
            <Medal id={toast.def.id} hanzi={toast.def.hanzi} size={44} tier={tierOf(toast.def.id, earned[toast.def.id], mastery)} />
            <span style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="zb-py" style={{ fontSize: 15 }}>{toast.def.pinyin}</span>
              <span className="zb-en" style={{ fontSize: 13 }}>{toast.def.ability}</span>
            </span>
          </div>
        </div>
      )}

      {/* Badge case (B) */}
      {open && (
        <div id="badges-panel" className="zb-scrim z-50 pointer-events-auto" style={{ ['--panel-w' as string]: '480px' }} onClick={() => setOpen(false)}>
          <div className="zb-panel select-none" role="dialog" aria-label="Badges" onClick={(e) => e.stopPropagation()}>
            <div className="zb-bar">
              <div className="zb-bar-title" style={{ paddingLeft: 14 }}>
                <span className="zb-hz" lang="zh-Hans">徽章</span>
                <span className="zb-en">Badges</span>
                <span className="zb-en zb-num" style={{ marginLeft: 'auto' }}>
                  {got.length}/{BADGE_DEFS.length}
                </span>
              </div>
              <button type="button" className="zb-tool" aria-label="Close (B)" onClick={() => setOpen(false)}>
                <X size={19} strokeWidth={1.75} />
              </button>
            </div>
            <div className="zb-panel-body">
              {/* the ones you have, large; the ones to come, small and quiet (hover or tap for how) */}
              {got.length > 0 && (
                <div className="zb-badges">
                  {got.map((b) => {
                    const e = earned[b.id];
                    return (
                      <button key={b.id} type="button" className="zb-badge" data-badge={b.id} data-earned="1" data-new={b.id === newest && b.id === fresh ? '1' : undefined} onClick={() => listen(b.hanzi, b.pinyin)} title={`${b.ability} · ${b.english}`} aria-label={`${b.english}: hear it`}>
                        <Medal id={b.id} hanzi={b.hanzi} size={60} tier={tierOf(b.id, e, mastery)} />
                        <span className="zb-badge-name">{b.pinyin}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {got.length < BADGE_DEFS.length && (
                <div className="zb-badges" data-locked="">
                  {BADGE_DEFS.filter((b) => !earned[b.id]).map((b) => (
                    <button key={b.id} type="button" className="zb-badge" data-badge={b.id} data-earned="0" onClick={() => setHint(artFor(b.id).hint)} title={artFor(b.id).hint} aria-label={artFor(b.id).hint}>
                      <Medal id={b.id} hanzi={b.hanzi} size={38} tier="bronze" locked />
                    </button>
                  ))}
                </div>
              )}
              <div className="zb-badge-hint" role="status">{hint ?? (got.length ? '' : 'Learn a word in the street to earn your first.')}</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
