import React, { useEffect, useRef, useState } from 'react';
import { missions } from '../missions/runner';
import { orders } from '../food/order';

import { GameEvent, gameEvents } from '../game/gameEvents';
import { learnBus } from '../learn/bus';
import { learnUi } from '../ui/learnUi';
import { T } from '../ui/tokens';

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

const StarIcon: React.FC<{ on: boolean }> = ({ on }) => (
  <svg width="24" height="24" viewBox="0 0 24 24">
    <path
      d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"
      fill={on ? '#ffffff' : 'rgba(30,30,34,0.55)'}
      stroke="#000"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
  </svg>
);

const TopRight: React.FC = () => {
  const clock = useGameClock();
  const w = useLatest('wanted');
  const stars = w?.stars ?? 0;
  return (
    <div
      id="hud-top-right"
      className="fixed top-3 right-4 z-30 flex flex-col items-end gap-1 pointer-events-none select-none text-white"
      style={{ ...QUIET_ZOOM, fontFamily: SANS, textShadow: QUIET_SHADOW }}
    >
      <div className="text-[20px] font-bold leading-none tabular-nums tracking-tight">{clock}</div>
      {stars > 0 && (
        <div className="flex gap-0.5 mt-1" style={{ zoom: 0.7 as unknown as number }} aria-label={`Wanted level ${stars}`}>
          {Array.from({ length: 5 }).map((_, i) => (
            <StarIcon key={i} on={i < stars} />
          ))}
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
          <div style={{ font: `700 13px ${T.ui}`, color: T.acc, letterSpacing: '0.04em' }}>{taunt.speaker}</div>
          <div className="font-cn text-white" style={{ fontSize: 24, fontWeight: 500 }}>{taunt.text}</div>
          <div style={{ font: `500 14px ${T.ui}`, color: T.g1 }}>{taunt.english}</div>
        </div>
      )}
      {line && (
        <div key={o?.text.replace(/\(\d+.m\)/, '')} className="vh-anim text-white" style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35, opacity: faded ? 0 : 1, transition: 'opacity 400ms ease', animation: 'vh-in 180ms cubic-bezier(.2,.8,.2,1) both' }}>
          {line}
        </div>
      )}
    </div>
  );
};

/* ---------------- centre banner (GTA "MISSION PASSED") ---------------- */
const BANNER_MS = 2600;

type BannerEv = Extract<GameEvent, { type: 'banner' }>;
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
        <div className="font-cn text-white" style={{ fontSize: 40, fontWeight: 700, letterSpacing: '0.02em' }}>{b.e.text}</div>
        {score && <div style={{ font: `700 22px ${T.ui}`, color: tone === 'fail' ? T.g1 : T.acc, marginTop: 4 }}>{score}%</div>}
        {rest && <div className="font-cn" style={{ fontSize: 16, fontWeight: 500, color: T.g1, marginTop: 6, maxWidth: '60vw' }}>{rest}</div>}
      </div>
    </div>
  );
};

/* ---------------- top-centre notifications (queued) ---------------- */
type Note = Extract<GameEvent, { type: 'notify' }> & { id: number };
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
      timer = setTimeout(next, 4000);
    };
    const off = gameEvents.on((e) => {
      if (e.type !== 'notify') return;
      queue.current.push({ ...e, id: ++idRef.current });
      if (!busy.current) next();
    });
    const onCard = () => {
      if (cardOpen() && busy.current) {
        // A card opened over a toast: put it back to show (whole) after the card.
        clearTimeout(timer);
        if (shown) queue.current.unshift(shown);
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
    <div id="hud-notify" className="fixed top-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none select-none" style={{ fontFamily: T.ui }}>
      <div key={current.id} className="vh-anim flex items-center gap-4 px-5 py-3" style={{ width: 420, background: T.ink, borderRadius: T.r.card, boxShadow: T.cardShadow, animation: 'vh-in 180ms cubic-bezier(.2,.8,.2,1) both' }}>
        <div className="min-w-0 flex-1">
          <div style={{ font: `700 12px ${T.ui}`, color: T.acc, letterSpacing: '0.04em' }}>{current.title}</div>
          <div style={{ font: `500 13px ${T.ui}`, color: T.g1, lineHeight: 1.4, marginTop: 2 }}>{current.body}</div>
        </div>
        {current.hanzi && <div className="font-cn text-white leading-none shrink-0" style={{ fontSize: 30, fontWeight: 700 }}>{current.hanzi}</div>}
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
        el.style.visibility = document.getElementById('head-card') ? 'hidden' : 'visible';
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
    <div id="hud-head-prompt" ref={boxRef} className="fixed left-0 top-0 z-30 pointer-events-none select-none" style={{ willChange: 'transform' }}>
      <div key={ev.k} className="vh-anim" style={{ animation: 'vh-in 180ms cubic-bezier(.2,.8,.2,1) both', fontFamily: T.ui }}>
        <div className="flex flex-col items-center px-4 py-2.5" style={{ background: T.ink, borderRadius: T.r.card, boxShadow: T.cardShadow }}>
          <div className="flex items-baseline gap-2 leading-none">
            <span className="font-cn text-[30px] font-bold text-white">{e.hanzi}</span>
            <span className="text-[15px] font-semibold" style={{ color: T.acc }}>{e.pinyin}</span>
          </div>
          <div className="text-[12px] mt-1.5 whitespace-nowrap" style={{ color: T.g1 }}>
            {VERB[e.action] ?? e.english}: hold <span className="zb-key">Space</span> to say it
          </div>
        </div>
        <div className="mx-auto w-0 h-0" style={{ borderLeft: '7px solid transparent', borderRight: '7px solid transparent', borderTop: `7px solid ${T.ink}` }} />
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
