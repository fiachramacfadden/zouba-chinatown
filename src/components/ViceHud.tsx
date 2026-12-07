import React, { useEffect, useRef, useState } from 'react';
import { missions } from '../missions/runner';
import { orders } from '../food/order';

const cardOpen = () => missions.modal || orders.modal;
import { GameEvent, gameEvents } from '../game/gameEvents';
import { learnBus } from '../learn/bus';

const DISPLAY = "'Impact','Haettenschweiler','Arial Black',sans-serif";
const OUTLINE: React.CSSProperties = {
  fontFamily: DISPLAY,
  color: '#fff',
  WebkitTextStroke: '1.5px #000',
  paintOrder: 'stroke fill',
  textShadow: '2px 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 0 3px 8px rgba(0,0,0,0.6)',
  letterSpacing: '0.02em',
};

/** Responsive HUD scale: ~1.35 at 1280x800, ~1.7 at 1920x1080. Set once per resize as a CSS var. */
const HUD_ZOOM: React.CSSProperties = { zoom: 'var(--hud, 1.35)' as unknown as number };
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
@keyframes vh-banner { 0% { transform: scale(1.9); opacity: 0 } 10% { transform: scale(0.96); opacity: 1 } 16% { transform: scale(1) } 84% { opacity: 1; transform: scale(1) } 100% { opacity: 0; transform: scale(1.03) } }\n@keyframes vh-band { 0% { opacity: 0; transform: scaleY(0.2) } 8% { opacity: 1; transform: scaleY(1) } 86% { opacity: 1 } 100% { opacity: 0 } }
@keyframes vh-notify { 0% { transform: translateY(-140%); opacity: 0 } 100% { transform: translateY(0); opacity: 1 } }
@keyframes vh-pop { 0% { transform: translateY(8px) scale(0.92); opacity: 0 } 100% { transform: none; opacity: 1 } }
@keyframes vh-wiggle { 0% { transform: translateX(0) scale(1.15) } 15% { transform: translateX(-10px) rotate(-4deg) } 30% { transform: translateX(9px) rotate(3deg) } 45% { transform: translateX(-6px) rotate(-2deg) } 60% { transform: translateX(4px) } 100% { transform: none } }
@keyframes vh-pulse { 0%,100% { transform: scale(1) } 50% { transform: scale(1.06) } }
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

const StatBar: React.FC<{ color: string; label: string; cn: string; value: number }> = ({ color, label, cn, value }) => (
  <div className="flex items-center gap-2" title={`${cn} ${label}`}>
    <div className="w-[64px] text-[10.5px] leading-none text-white/80 whitespace-nowrap">
      <span className="font-cn font-bold text-white">{cn}</span> <span className="opacity-75">{label}</span>
    </div>
    <div className="relative w-[84px] h-[4px] overflow-hidden" style={{ background: 'rgba(255,255,255,0.18)', borderRadius: 2 }}>
      <div
        className="h-full transition-[width] duration-500 ease-out"
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color, borderRadius: 2 }}
      />
    </div>
  </div>
);

const StatsPanel: React.FC = () => {
  const s = useLatest('stats');
  const face = s?.face ?? 1;
  const qi = s?.qi ?? 0.8;
  const ear = s?.ear ?? 0.3;
  return (
    <div className="vh-stats fixed top-3 left-4 z-30 pointer-events-none select-none" style={QUIET_ZOOM}>
      <div className="flex flex-col gap-[7px] px-2.5 py-2" style={{ background: 'rgba(0,0,0,0.42)', borderRadius: 8, fontFamily: SANS, textShadow: QUIET_SHADOW }}>
        <StatBar color="#ff8fc0" cn="面子" label="Face" value={face} />
        <StatBar color="#8ff0c8" cn="气" label="Energy" value={qi} />
        <StatBar color="#c9b3ff" cn="耳" label="Listening" value={ear} />
      </div>
    </div>
  );
};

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
  const p = useLatest('proficiency');
  const w = useLatest('wanted');
  const level = p?.level ?? 1;
  const title = p?.title ?? 'Ang Moh Tourist';
  const xp = p ? p.xp / Math.max(1, p.xpToNext) : 0;
  const stars = w?.stars ?? 0;
  return (
    <div
      className="fixed top-3 right-4 z-30 flex flex-col items-end gap-1 pointer-events-none select-none text-white"
      style={{ ...QUIET_ZOOM, fontFamily: SANS, textShadow: QUIET_SHADOW }}
    >
      <div className="text-[20px] font-bold leading-none tabular-nums tracking-tight">{clock}</div>
      <div className="text-[11px] leading-none mt-1 text-white/85 whitespace-nowrap" title="Language proficiency">
        Lv {level} · <span className="font-cn">华语</span> <span className="text-white/65">{title}</span>
      </div>
      <div className="w-[120px] h-[3px] overflow-hidden" style={{ background: 'rgba(255,255,255,0.2)', borderRadius: 2 }}>
        <div className="h-full transition-[width] duration-500 ease-out" style={{ width: `${Math.min(1, xp) * 100}%`, background: '#7fd49a', borderRadius: 2 }} />
      </div>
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

  let line: React.ReactNode = null;
  if (o && o.text) {
    // Keep "(120 m)" together on one line (same length, so highlight indices still line up).
    const text = o.text.replace(/ (?=\(\d+ m\))/g, '\u00a0').replace(/(\d) m\)/g, '$1\u00a0m)');
    const hl = o.highlight;
    const idx = hl ? text.indexOf(hl) : -1;
    const pink = { color: '#ff6fb5' };
    line =
      hl && idx >= 0 ? (
        <>
          {text.slice(0, idx)}
          <span style={pink}>{hl}</span>
          {text.slice(idx + hl.length)}
        </>
      ) : hl ? (
        <>
          {text} <span style={pink}>{hl}</span>
        </>
      ) : (
        text
      );
  }
  return (
    <div id="hud-objective" className="fixed left-1/2 -translate-x-1/2 bottom-[84px] z-30 flex flex-col items-center gap-2 pointer-events-none select-none text-center" style={{ ...HUD_ZOOM, maxWidth: 'calc((100vw - 2 * 290px * var(--hud, 1.35)) / var(--hud, 1.35))', minWidth: 280 }}>
      {taunt && (
        <div
          key={tKey}
          className="vh-anim px-4 py-2 rounded-[14px] relative"
          style={{ background: 'rgba(255,255,255,0.95)', border: '3px solid #000', animation: 'vh-pop 220ms cubic-bezier(0.2,0.9,0.3,1.2) both' }}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#d63384]">{taunt.speaker}</div>
          <div className="text-[19px] font-cn font-bold text-black leading-tight">{taunt.text}</div>
          <div className="text-[12px] text-zinc-700 italic leading-tight">{taunt.english}</div>
          <div
            className="absolute left-1/2 -bottom-[9px] w-3.5 h-3.5 rotate-45 -translate-x-1/2"
            style={{ background: '#fff', borderRight: '3px solid #000', borderBottom: '3px solid #000' }}
          />
        </div>
      )}
      {line && (
        <div key={o?.text.replace(/\(\d+.m\)/, '')} className="vh-anim text-[22px] leading-tight" style={{ ...OUTLINE, fontFamily: "'Arial Black', Impact, sans-serif", fontWeight: 900, WebkitTextStroke: '1px #000', animation: 'vh-pop 260ms ease-out both' }}>
          {line}
        </div>
      )}
    </div>
  );
};

/* ---------------- centre banner (GTA "MISSION PASSED") ---------------- */
const TONES = {
  success: { fill: 'linear-gradient(180deg,#fff3b0 0%,#ffd23f 45%,#e0a400 100%)', sub: '#ffe27a' },
  fail: { fill: 'linear-gradient(180deg,#ffb3a8 0%,#ff3b2f 50%,#b3120a 100%)', sub: '#ff8a80' },
  info: { fill: 'linear-gradient(180deg,#ffffff 0%,#dfe9ff 60%,#9fb8e8 100%)', sub: '#ffffff' },
};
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
  const tone = TONES[b.e.tone] ?? TONES.info;
  // "86% · tip" -> big score + smaller tip
  const m = b.e.sub?.match(/^(\d{1,3})%\s*·?\s*(.*)$/);
  const score = m ? m[1] : null;
  const rest = m ? m[2] : b.e.sub;
  return (
    <div id="hud-banner" className="fixed inset-x-0 top-[30%] z-40 pointer-events-none select-none">
      <div
        key={`band${b.k}`}
        className="vh-anim absolute inset-x-0 -top-[3vh] -bottom-[3vh]"
        style={{
          background: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.62) 18%, rgba(0,0,0,0.62) 82%, transparent 100%)',
          animation: `vh-band ${BANNER_MS}ms ease-out both`,
        }}
      />
      <div
        key={b.k}
        className="vh-anim relative flex flex-col items-center"
        style={{ animation: `vh-banner ${BANNER_MS}ms ease-out both`, willChange: 'transform, opacity' }}
      >
        <div
          className="relative leading-none uppercase font-cn"
          style={{ fontFamily: DISPLAY, letterSpacing: '0.03em', fontSize: 'clamp(72px, 9vw, 150px)' }}
        >
          <span aria-hidden className="absolute inset-0" style={{ WebkitTextStroke: '0.16em #000', color: '#000', textShadow: '0 0.08em 0 #000' }}>
            {b.e.text}
          </span>
          <span className="relative" style={{ background: tone.fill, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
            {b.e.text}
          </span>
        </div>
        {score && (
          <div
            className="mt-1 leading-none"
            style={{ ...OUTLINE, color: tone.sub, fontSize: 'clamp(44px, 4.6vw, 80px)', WebkitTextStroke: '3px #000' }}
          >
            {score}%
          </div>
        )}
        {rest && (
          <div className="mt-2 max-w-[70vw] text-center font-cn" style={{ ...OUTLINE, fontSize: 'clamp(20px, 1.8vw, 32px)', WebkitTextStroke: '1.5px #000' }}>
            {rest}
          </div>
        )}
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
    return () => {
      off();
      offM();
      offO();
      clearTimeout(timer);
    };
  }, []);

  if (!current) return null;
  return (
    <div id="hud-notify" className="fixed top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-none select-none">
      <div
        key={current.id}
        className="vh-anim flex items-center gap-3 w-[400px] px-4 py-3"
        style={{
          background: 'rgba(0,0,0,0.8)',
          borderRadius: 2,
          animation: 'vh-notify 260ms cubic-bezier(0.2,0.8,0.2,1) both',
        }}
      >
        <div className="min-w-0 flex-1">
          <div className="text-[15px] uppercase leading-tight" style={{ fontFamily: DISPLAY, color: '#ff7eb6', letterSpacing: '0.05em' }}>
            {current.title}
          </div>
          <div className="text-[13px] text-zinc-100 leading-snug mt-0.5">{current.body}</div>
        </div>
        {current.hanzi && (
          <div className="font-cn text-[40px] font-bold text-white leading-none shrink-0" style={{ textShadow: '0 2px 0 #000' }}>
            {current.hanzi}
          </div>
        )}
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
      <div key={ev.k} className="vh-anim" style={{ ...HUD_ZOOM, animation: 'vh-wiggle 520ms ease-out both' }}>
        <div className="vh-anim flex flex-col items-center px-3 py-2" style={{ background: 'rgba(0,0,0,0.75)', borderRadius: 2, animation: 'vh-pulse 1.4s ease-in-out 520ms infinite' }}>
          <div className="flex items-baseline gap-2 leading-none">
            <span className="font-cn text-[34px] font-bold text-white">{e.hanzi}</span>
            <span className="text-[18px] font-bold" style={{ color: '#ffd23f' }}>{e.pinyin}</span>
          </div>
          <div className="text-[12px] text-white mt-1 whitespace-nowrap">
            say it to {VERB[e.action] ?? e.english} ·{' '}
            <span className="inline-block px-1.5 py-[1px] mx-0.5 text-[10px] font-bold text-black bg-white rounded-[2px] align-middle">SPACE</span> hold
          </div>
        </div>
        <div className="mx-auto w-0 h-0" style={{ borderLeft: '8px solid transparent', borderRight: '8px solid transparent', borderTop: '8px solid rgba(0,0,0,0.75)' }} />
      </div>
    </div>
  );
};

/** GTA Vice City style overlay. Mount once; everything is driven by gameEvents. */
export const ViceHud: React.FC = () => (
  <>
    <style>{CSS}</style>
    <StatsPanel />
    <TopRight />
    <Notifications />
    <Objective />
    <Banner />
    <HeadPrompt />
  </>
);
