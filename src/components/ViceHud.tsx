import React, { useEffect, useRef, useState } from 'react';
import { GameEvent, gameEvents } from '../game/gameEvents';

const DISPLAY = "'Impact','Haettenschweiler','Arial Black',sans-serif";
const OUTLINE: React.CSSProperties = {
  fontFamily: DISPLAY,
  color: '#fff',
  WebkitTextStroke: '1.5px #000',
  paintOrder: 'stroke fill',
  textShadow: '2px 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 0 3px 8px rgba(0,0,0,0.6)',
  letterSpacing: '0.02em',
};

if (typeof window !== 'undefined') {
  // screenshot/debug hook so the HUD can be driven from the console
  (window as unknown as { __hud?: typeof gameEvents }).__hud = gameEvents;
}

const CSS = `
@keyframes vh-banner { 0% { transform: scale(2.2); opacity: 0 } 14% { transform: scale(0.95); opacity: 1 } 22% { transform: scale(1) } 80% { opacity: 1 } 100% { opacity: 0; transform: scale(1.04) } }
@keyframes vh-notify { 0% { transform: translateY(-140%); opacity: 0 } 100% { transform: translateY(0); opacity: 1 } }
@keyframes vh-pop { 0% { transform: translateY(8px) scale(0.92); opacity: 0 } 100% { transform: none; opacity: 1 } }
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
const StatBar: React.FC<{ icon: string; color: string; label: string; cn: string; value: number }> = ({
  icon,
  color,
  label,
  cn,
  value,
}) => (
  <div className="flex items-center gap-2">
    <div
      className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[14px] shrink-0"
      style={{ background: '#1b1b1f', border: '3px solid #000', color, boxShadow: '0 2px 0 rgba(0,0,0,0.5)' }}
    >
      {icon}
    </div>
    <div className="relative w-[160px] h-[18px]" style={{ background: 'rgba(20,20,24,0.75)', border: '3px solid #000' }}>
      <div
        className="h-full transition-[width] duration-500 ease-out"
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color, boxShadow: 'inset 0 -3px 0 rgba(0,0,0,0.18)' }}
      />
    </div>
    <div className="text-[13px] leading-none" style={OUTLINE}>
      <span className="font-cn">{cn}</span> <span className="text-[11px] opacity-90">{label}</span>
    </div>
  </div>
);

const StatsPanel: React.FC = () => {
  const s = useLatest('stats');
  const face = s?.face ?? 1;
  const qi = s?.qi ?? 0.8;
  const ear = s?.ear ?? 0.3;
  return (
    <div className="fixed top-3 left-4 z-30 flex flex-col gap-1.5 pointer-events-none select-none">
      <StatBar icon="❤" color="#ff7eb6" cn="面子" label="FACE" value={face} />
      <StatBar icon="⚡" color="#7ff0c4" cn="气" label="ENERGY" value={qi} />
      <StatBar icon="👁" color="#c3a8ff" cn="耳" label="LISTENING" value={ear} />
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
    <div className="fixed top-3 right-4 z-30 flex flex-col items-end gap-1 pointer-events-none select-none">
      <div className="flex items-center gap-2">
        <div className="text-[34px] leading-none" style={{ ...OUTLINE, WebkitTextStroke: '2px #000' }}>
          {clock}
        </div>
        <div
          className="w-[34px] h-[34px] rounded-full flex items-center justify-center text-[15px] font-cn font-bold"
          style={{ background: '#3fbf5f', border: '3px solid #000', color: '#fff', textShadow: '1px 1px 0 #000' }}
        >
          华
        </div>
      </div>
      <div className="text-[11px] tracking-[0.12em] leading-none mt-1" style={{ ...OUTLINE, WebkitTextStroke: '0.8px #000' }}>
        LANGUAGE PROFICIENCY
      </div>
      <div className="text-[17px] leading-none" style={{ ...OUTLINE, color: '#9ff2b0' }}>
        Lv {level} · <span className="font-cn">华语</span> {title}
      </div>
      <div className="w-[190px] h-[12px]" style={{ background: 'rgba(20,20,24,0.75)', border: '3px solid #000' }}>
        <div className="h-full transition-[width] duration-500 ease-out" style={{ width: `${Math.min(1, xp) * 100}%`, background: '#3fbf5f' }} />
      </div>
      <div className="flex gap-0.5 mt-0.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <StarIcon key={i} on={i < stars} />
        ))}
      </div>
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
  if (o) {
    const hl = o.highlight;
    const idx = hl ? o.text.indexOf(hl) : -1;
    const pink = { color: '#ff6fb5' };
    line =
      hl && idx >= 0 ? (
        <>
          {o.text.slice(0, idx)}
          <span style={pink}>{hl}</span>
          {o.text.slice(idx + hl.length)}
        </>
      ) : hl ? (
        <>
          {o.text} <span style={pink}>{hl}</span>
        </>
      ) : (
        o.text
      );
  }
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-[92px] z-30 flex flex-col items-center gap-2 pointer-events-none select-none max-w-[640px] text-center">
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
        <div className="text-[22px] leading-tight" style={{ ...OUTLINE, fontFamily: "'Arial Black', Impact, sans-serif", fontWeight: 900, WebkitTextStroke: '1px #000' }}>
          {line}
        </div>
      )}
    </div>
  );
};

/* ---------------- centre banner ---------------- */
const TONES = {
  success: { fill: 'linear-gradient(180deg,#ffb347 0%,#ff5a1f 55%,#d7261e 100%)', stroke: '#2a0a04' },
  fail: { fill: 'linear-gradient(180deg,#d9c2c2 0%,#b07070 60%,#8a3b3b 100%)', stroke: '#1a0b0b' },
  info: { fill: 'linear-gradient(180deg,#fff2a8 0%,#ffcf3a 55%,#d99a00 100%)', stroke: '#2a1c00' },
};

const Banner: React.FC = () => {
  const [b, setB] = useState<{ e: Extract<GameEvent, { type: 'banner' }>; k: number } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const off = gameEvents.on((e) => {
      if (e.type !== 'banner') return;
      setB((prev) => ({ e, k: (prev?.k ?? 0) + 1 }));
      clearTimeout(timer);
      timer = setTimeout(() => setB(null), 2300);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);
  if (!b) return null;
  const tone = TONES[b.e.tone] ?? TONES.info;
  return (
    <div className="fixed inset-x-0 top-[34%] z-40 flex flex-col items-center pointer-events-none select-none">
      <div key={b.k} className="vh-anim flex flex-col items-center" style={{ animation: 'vh-banner 2.3s ease-out both' }}>
        <div className="relative text-[96px] leading-none uppercase" style={{ fontFamily: DISPLAY, letterSpacing: '0.03em' }}>
          {/* outline layer */}
          <span aria-hidden className="absolute inset-0" style={{ WebkitTextStroke: `10px ${tone.stroke}`, color: tone.stroke, filter: 'drop-shadow(0 6px 0 rgba(0,0,0,0.55))' }}>
            {b.e.text}
          </span>
          <span
            className="relative"
            style={{ background: tone.fill, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}
          >
            {b.e.text}
          </span>
        </div>
        {b.e.sub && (
          <div className="mt-2 text-[24px]" style={OUTLINE}>
            {b.e.sub}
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
    const next = () => {
      const n = queue.current.shift();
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
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);

  if (!current) return null;
  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-none select-none">
      <div
        key={current.id}
        className="vh-anim flex items-center gap-3 w-[400px] px-4 py-3"
        style={{
          background: 'rgba(8,8,12,0.82)',
          borderLeft: '5px solid #ff5fa2',
          boxShadow: '0 10px 24px rgba(0,0,0,0.55)',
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

/** GTA Vice City style overlay. Mount once; everything is driven by gameEvents. */
export const ViceHud: React.FC = () => (
  <>
    <style>{CSS}</style>
    <StatsPanel />
    <TopRight />
    <Notifications />
    <Objective />
    <Banner />
  </>
);
