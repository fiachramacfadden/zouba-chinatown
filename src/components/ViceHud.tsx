import React, { useEffect, useRef, useState } from 'react';
import { missions } from '../missions/runner';
import { orders } from '../food/order';

import { GameEvent, gameEvents } from '../game/gameEvents';
import { learnBus } from '../learn/bus';
import { learnUi } from '../ui/learnUi';
import { T } from '../ui/tokens';
import { BUDGET, brief, countWords } from '../ui/words';

/** Something the player is reading is up: notices wait until it closes (one thing at a time). */
const cardOpen = () => Boolean(missions.modal || orders.modal || learnUi.busy() || learnBus.panelOpen || document.querySelector('.cc-card'));

/** Responsive HUD scale: ~1.35 at 1280x800, ~1.7 at 1920x1080. Set once per resize as a CSS var. */
if (typeof window !== 'undefined') {
  const setHud = () => {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
    const hud = Math.max(1, Math.min(1.9, 1.35 * Math.pow(s, 0.8)));
    document.documentElement.style.setProperty('--hud', hud.toFixed(3));
    // Quiet HUD scale for the always-on corners (stats, clock, map, counters): grows far less.
    document.documentElement.style.setProperty('--hudq', Math.max(1, Math.min(1.25, hud * 0.72)).toFixed(3));
  };
  setHud();
  window.addEventListener('resize', setHud);
}
if (typeof window !== 'undefined') {
  // screenshot/debug hook so the HUD can be driven from the console
  (window as unknown as { __hud?: typeof gameEvents }).__hud = gameEvents;
}

const CSS = `
@keyframes vh-in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
@keyframes vh-banner { 0% { opacity: 0; transform: translateY(6px) } 8% { opacity: 1; transform: none } 88% { opacity: 1 } 100% { opacity: 0 } }
@media (prefers-reduced-motion: reduce) { .vh-anim { animation-duration: 1ms !important } }
`;

function useLatest<T extends GameEvent['type']>(type: T) {
  const [v, setV] = useState(() => gameEvents.latest(type));
  useEffect(
    () => {
      const off = gameEvents.on((e) => {
        if (e.type === type) setV(e as Extract<GameEvent, { type: T }>);
      });
      return () => {
        off();
      };
    },
    [type]
  );
  return v;
}

/* ---------------- top-left stat bars ---------------- */
const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const QUIET_ZOOM: React.CSSProperties = { zoom: 'var(--hudq, 1)' as unknown as number };
const QUIET_SHADOW = '0 1px 2px rgba(0,0,0,0.85), 0 0 8px rgba(0,0,0,0.35)';

/* ---------------- top-right clock + proficiency + wanted ---------------- */
function useGameClock() {
  // 1 real second = 1 game minute, starting 10:45am
  const [mins, setMins] = useState(10 * 60 + 45);
  useEffect(() => {
    const id = setInterval(() => setMins((m) => (m + 1) % (24 * 60)), 1000);
    return () => clearInterval(id);
  }, []);
  const h24 = Math.floor(mins / 60);
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(mins % 60).padStart(2, '0')}${h24 < 12 ? 'am' : 'pm'}`;
}

const TopRight: React.FC = () => {
  const clock = useGameClock();
  const w = useLatest('wanted');
  const stars = w?.stars ?? 0;
  return (
    <div id="hud-top-right" className="zb-halo fixed top-3 right-4 z-30 flex flex-col items-end pointer-events-none select-none" style={{ ...QUIET_ZOOM, fontFamily: SANS }}>
      {/* white, not grey: grey on a bright sky all but vanished */}
      <div className="zb-num" style={{ fontSize: 14, fontWeight: 600, lineHeight: 1, color: 'var(--zb-text)', opacity: 0.88 }}>{clock}</div>
      {/* the police are after you: 警 and how hard they are looking (1 to 5). The game's own mark, and a character learned by seeing it. */}
      {stars > 0 && (
        <div id="hud-wanted" data-testid="hud-wanted" data-count={stars} className="vh-wanted" role="status" aria-label={`Police alert, level ${stars} of 5`}>
          <span className="zb-hz" lang="zh-Hans">警</span>
          <span className="zb-num">{stars}</span>
        </div>
      )}
    </div>
  );
};

/* ---------------- objective + taunts (bottom centre) ---------------- */
const Objective: React.FC = () => {
  const o = useLatest('objective');
  const [taunt, setTaunt] = useState<Extract<GameEvent, { type: 'taunt' }> | null>(null);
  const [tKey, setTKey] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const off = gameEvents.on((e) => {
      if (e.type !== 'taunt') return;
      setTaunt(e);
      setTKey((k) => k + 1);
      clearTimeout(timer);
      timer = setTimeout(() => setTaunt(null), 3000);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);

  const [faded, setFaded] = useState(false);
  useEffect(() => {
    setFaded(false);
    if (!o?.text) return;
    const t = setTimeout(() => setFaded(true), 8000);
    return () => clearTimeout(t);
  }, [o?.text.replace(/\(\d+.m\)/, '')]);
  let line: React.ReactNode = null;
  if (o && o.text) {
    // Keep "(120 m)" together on one line (same length, so highlight indices still line up).
    const text = o.text.replace(/ (?=\(\d+ m\))/g, '\u00a0').replace(/(\d) m\)/g, '$1\u00a0m)');
    const hl = o.highlight;
    const idx = hl ? text.indexOf(hl) : -1;
    const acc = { color: T.acc };
    line =
      hl && idx >= 0 ? (
        <>
          {text.slice(0, idx)}
          <span style={acc}>{hl}</span>
          {text.slice(idx + hl.length)}
        </>
      ) : hl ? (
        <>
          {text} <span style={acc}>{hl}</span>
        </>
      ) : (
        text
      );
  }
  return (
    <div id="hud-objective" className="fixed left-1/2 -translate-x-1/2 bottom-[26px] z-30 flex flex-col items-center gap-2 pointer-events-none select-none text-center" style={{ maxWidth: 'min(760px, 80vw)', minWidth: 280, fontFamily: T.ui, textShadow: T.textShadow }}>
      {taunt && (
        <div key={tKey} className="vh-anim text-center" style={{ animation: 'vh-in 180ms cubic-bezier(.2,.8,.2,1) both', marginBottom: 54 }}>
          <div style={{ font: `600 var(--zb-t-13) ${T.ui}`, color: T.g1 }}>{taunt.speaker}</div>
          <div className="font-cn text-white" style={{ fontSize: 'var(--zb-t-22)', fontWeight: 500 }}>{taunt.text}</div>
          <div style={{ font: `500 var(--zb-t-13) ${T.ui}`, color: T.g1 }}>{taunt.english}</div>
        </div>
      )}
      {line && (
        <div key={o?.text.replace(/\(\d+.m\)/, '')} className="vh-anim text-white" style={{ fontSize: 'var(--zb-t-15)', fontWeight: 600, lineHeight: 1.35, opacity: faded ? 0 : 1, transition: 'opacity 400ms ease', animation: 'vh-in 180ms cubic-bezier(.2,.8,.2,1) both' }}>
          {line}
        </div>
      )}
    </div>
  );
};

/* ---------------- centre banner (GTA "MISSION PASSED") ---------------- */
const BANNER_MS = 2600;

type BannerEv = Extract<GameEvent, { type: 'banner' }>;
/** The game's own words for its big moments, in the language it teaches (what the event is called in code stays as it was). */
const OWN_WORDS: Record<string, [string, string]> = {
  'MISSION PASSED': ['成了！', 'done'],
  BUSTED: ['站住！', 'stop'],
  'LOST THEM': ['甩掉了！', 'lost them'],
};
const Banner: React.FC = () => {
  const [b, setB] = useState<{ e: BannerEv; k: number } | null>(null);
  useEffect(() => {
    // Queue so a pronunciation result is not wiped by a MISSION PASSED fired a moment later.
    const queue: BannerEv[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    let k = 0;
    let shownAt = 0;
    const show = () => {
      const e = queue.shift();
      if (!e) {
        setB(null);
        timer = undefined;
        return;
      }
      shownAt = performance.now();
      setB({ e, k: ++k });
      timer = setTimeout(show, queue.length ? 1500 : BANNER_MS);
    };
    const off = gameEvents.on((e) => {
      if (e.type !== 'banner') return;
      queue.push(e);
      if (queue.length > 2) queue.splice(0, queue.length - 2);
      if (!timer) show();
      else if (performance.now() - shownAt > 1500) {
        clearTimeout(timer);
        show();
      }
    });
    // A card that has to be read (e.g. the police stop's "learn this first") takes over from the banner.
    const offLesson = learnBus.on((l) => {
      if (!l) return;
      queue.length = 0;
      if (timer) clearTimeout(timer);
      timer = undefined;
      setB(null);
    });
    return () => {
      off();
      offLesson();
      if (timer) clearTimeout(timer);
    };
  }, []);
  if (!b) return null;
  const tone = b.e.tone;
  // "86% · tip" -> score + tip
  const m = b.e.sub?.match(/^(\d{1,3})%\s*·?\s*(.*)$/);
  const score = m ? m[1] : null;
  const rest = m ? m[2] : b.e.sub;
  return (
    <div id="hud-banner" className="fixed inset-x-0 top-[24%] z-40 pointer-events-none select-none flex justify-center" style={{ fontFamily: T.ui, textShadow: T.textShadow }}>
      <div key={b.k} className="vh-anim flex flex-col items-center text-center" style={{ animation: `vh-banner ${BANNER_MS}ms ease-out both` }}>
        <div className="zb-hz" style={{ fontSize: 34, fontWeight: 700, color: '#fff' }}>
          {OWN_WORDS[b.e.text] ? (
            <>
              <span lang="zh-Hans">{OWN_WORDS[b.e.text][0]}</span>
              <span style={{ marginLeft: 10, font: `500 15px ${T.ui}`, color: T.g1 }}>{OWN_WORDS[b.e.text][1]}</span>
            </>
          ) : /^[A-Z !?.']+$/.test(b.e.text) ? (
            b.e.text.charAt(0) + b.e.text.slice(1).toLowerCase()
          ) : (
            b.e.text
          )}
        </div>
        {score && <div style={{ font: `700 22px ${T.ui}`, color: tone === 'fail' ? T.g1 : T.acc, marginTop: 4 }}>{score}%</div>}
        {rest && <div className="font-cn" style={{ fontSize: 16, fontWeight: 500, color: T.g1, marginTop: 6, maxWidth: '60vw' }}>{rest}</div>}
      </div>
    </div>
  );
};

/* ---------------- top-centre notifications (queued) ---------------- */
type Note = Extract<GameEvent, { type: 'notify' }> & { id: number };
/** A notice is one line: its title, and the opening of its body only when both fit the toast budget. */
const noteTail = (n: { title: string; body?: string }) => {
  if (!n.body) return '';
  const head = brief(n.body, BUDGET.toast).head.replace(/[.。]$/, '');
  return countWords(n.title) + countWords(head) <= BUDGET.toast ? head : '';
};
/** long enough to read at an easy pace, never less than 2.6 s */
const noteLife = (n: { title: string; body?: string }) => Math.max(2600, 1400 + 300 * (countWords(n.title) + countWords(noteTail(n)) + [...n.title].filter((c) => /[\u3400-\u9fff]/.test(c)).length));
const Notifications: React.FC = () => {
  const [current, setCurrent] = useState<Note | null>(null);
  const queue = useRef<Note[]>([]);
  const idRef = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let shown: Note | null = null;
    const next = () => {
      // Held while a side-mission card is open (nothing sits behind it); shown after.
      if (cardOpen()) {
        busy.current = false;
        setCurrent(null);
        return;
      }
      const n = queue.current.shift();
      shown = n ?? null;
      if (!n) {
        busy.current = false;
        setCurrent(null);
        return;
      }
      busy.current = true;
      setCurrent(n);
      timer = setTimeout(next, noteLife(n) + 200);
    };
    const off = gameEvents.on((e) => {
      if (e.type !== 'notify') return;
      queue.current.push({ ...e, id: ++idRef.current });
      if (!busy.current) next();
    });
    const onCard = () => {
      if (cardOpen() && busy.current) {
        // A card opened over a toast: put it back to show (whole) after the card, unless it was a
        // tip about that moment (transient), which would be stale by then.
        clearTimeout(timer);
        if (shown && !shown.transient) queue.current.unshift(shown);
        queue.current = queue.current.filter((n) => !n.transient);
        shown = null;
        next();
      } else if (!cardOpen() && !busy.current && queue.current.length) next();
    };
    const offM = missions.subscribe(onCard);
    const offO = orders.subscribe(onCard);
    const poll = setInterval(onCard, 500);
    return () => {
      off();
      offM();
      offO();
      clearInterval(poll);
      clearTimeout(timer);
    };
  }, []);

  if (!current) return null;
  return (
    <div id="hud-notify" className="fixed left-1/2 -translate-x-1/2 z-40 pointer-events-none select-none" style={{ top: 'calc(14px + var(--zb-safe-t))' }}>
      <div key={current.id} className="zb-toast" style={{ ['--life' as string]: `${noteLife(current)}ms`, alignItems: 'center', gap: 12 }}>
        {current.hanzi && <span className="zb-hz" lang="zh-Hans">{current.hanzi}</span>}
        <span style={{ font: `500 13px/1.3 ${T.ui}`, color: T.g1, minWidth: 0 }}>
          {current.title}
          {noteTail(current) && <span style={{ color: T.g2 }}> · {noteTail(current)}</span>}
        </span>
      </div>
    </div>
  );
};

/* ---------------- friction prompt above the player's head ---------------- */
type BlockedEv = Extract<GameEvent, { type: 'blocked' }>;
const VERB: Record<string, string> = { walk: 'walk', run: 'run', drive: 'drive', talk: 'talk' };
const HeadPrompt: React.FC = () => {
  const [ev, setEv] = useState<{ e: BlockedEv; k: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let hide: ReturnType<typeof setTimeout> | undefined;
    let k = 0;
    const off = gameEvents.on((e) => {
      if (e.type === 'blocked') {
        setEv({ e, k: ++k });
        clearTimeout(hide);
        hide = setTimeout(() => setEv(null), 8000);
      } else if ((e.type === 'speech' && e.phase === 'done' && e.passed) || e.type === 'badge') {
        setEv(null);
      }
    });
    return () => {
      off();
      clearTimeout(hide);
    };
  }, []);
  useEffect(() => {
    if (!ev) return;
    // Follow the head every frame via the DOM, not React state.
    let raf = 0;
    const tick = () => {
      const h = (window as unknown as { __zbHead?: { x: number; y: number; visible: boolean } }).__zbHead;
      const el = boxRef.current;
      if (el) {
        // The word card above the head already says this; never show both.
        el.style.visibility = document.getElementById('head-card') || document.getElementById('opening-card') ? 'hidden' : 'visible';
        const ok = h && h.visible;
        const x = ok ? h!.x : window.innerWidth / 2;
        const y = ok ? h!.y : window.innerHeight * 0.4;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) translateY(-14px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ev]);
  if (!ev) return null;
  const { e } = ev;
  return (
    <div id="hud-head-prompt" ref={boxRef} className="fixed left-0 top-0 z-30 pointer-events-none select-none" style={{ willChange: 'transform', paddingBottom: 8 }}>
      <div key={ev.k} className="zb-bubble" data-tail="down" style={{ padding: '9px 16px 10px' }} title={VERB[e.action] ?? e.english}>
        <span className="zb-bubble-hz">{e.hanzi}</span>
        <span className="zb-bubble-py" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          {e.pinyin} <span className="zb-key">Space</span>
        </span>
      </div>
    </div>
  );
};

/** GTA Vice City style overlay. Mount once; everything is driven by gameEvents. */
export const ViceHud: React.FC = () => (
  <>
    <style>{CSS}</style>
    <TopRight />
    <Notifications />
    <Objective />
    <Banner />
    <HeadPrompt />
  </>
);
