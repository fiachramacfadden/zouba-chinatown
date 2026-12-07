import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Volume2 } from 'lucide-react';
import type { GameEngine } from '../../game/GameEngine';
import { GTA_DISPLAY, GTA_FONT, GtaKey, KEY_BLUE, KEY_GREEN, KEY_RED, KEY_YELLOW } from '../GtaTopLeftMenu';
import { ToneHanzi, TonePinyin } from '../learn/ToneText';
import { playMandarinPronunciation } from '../../services/geminiClient';
import { missions, type Summary, type View } from '../../missions/runner';
import type { AskDef, Board, Line } from '../../missions/types';
import { MASTERY_COLOR, phrasebook } from '../../learn/phrasebook';
import { BADGES } from '../../game/progression';
import { startRecording, type Recording } from '../../learn/recorder';
import { gradeSpeech } from '../../learn/speak';
import { canSpeakTest } from '../../learn/gate';
import { isTaught } from '../../learn/taught';
import { learnBus } from '../../learn/bus';

/** Another panel is open that Esc should close first (it must never also quit the mission). */
const otherPanelOpen = () =>
  learnBus.panelOpen ||
  document.body.classList.contains('zb-help-open') ||
  Boolean(document.getElementById('head-card') || document.getElementById('badges-panel') || document.querySelector('.cc-card'));

/*
 * Side missions on screen:
 *  - a small yellow diamond over each mission start in the world (grey once done), with its name up close;
 *  - the mission card (top centre, GTA style): intro that teaches the words first, lines, asks
 *    (1-4 / click, or optionally hold T to say the answer), kind fail + retry, and the summary;
 *  - the police loudspeaker callout during the chase.
 */

const CSS = `
@keyframes ms-in { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
@keyframes ms-pop { 0% { opacity: 0; transform: scale(0.92) } 100% { opacity: 1; transform: none } }
@keyframes ms-siren { 0%,49% { border-color: #ef4444 } 50%,100% { border-color: #3b82f6 } }
.ms-card { animation: ms-in 180ms cubic-bezier(0.2,0.8,0.2,1) both }
.ms-pop { animation: ms-pop 200ms ease-out both }
.ms-siren { animation: ms-siren 0.5s steps(1) infinite }
@media (prefers-reduced-motion: reduce) { .ms-card, .ms-pop { animation: none !important } .ms-siren { animation: none !important } }
`;

const say = (hz: string, py?: string) => {
  playMandarinPronunciation(hz, py).catch(() => undefined);
};

const NOTE_COLOR: Record<string, string> = { '2': '#7e57c2', '5': '#2e9e5b', '10': '#d9443b', '50': '#2f6fd1' };

export interface MarkerInfo {
  id: string;
  glyph: string;
  cn: string;
  title: string;
  x: number;
  y: number;
  z: number;
  done: boolean;
}

function useRunner() {
  return useSyncExternalStore(
    (f) => missions.subscribe(f) as unknown as () => void,
    () => missions.version
  );
}

// ---------------------------------------------------------------- world markers
const Markers: React.FC<{ engine: GameEngine | null; markers: () => MarkerInfo[]; player: () => { x: number; z: number }; hidden: boolean }> = ({ engine, markers, player, hidden }) => {
  const box = useRef<HTMLDivElement | null>(null);
  const [list, setList] = useState<MarkerInfo[]>([]);
  useEffect(() => {
    const t = setInterval(() => setList(markers()), 500);
    setList(markers());
    return () => clearInterval(t);
  }, [markers]);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const el = box.current;
      if (!el || !engine) return;
      const p = player();
      const items = markers();
      el.querySelectorAll<HTMLElement>('[data-mk]').forEach((node) => {
        const m = items.find((x) => x.id === node.dataset.mk);
        if (!m) return;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        const pr = engine.learnProject(m.x, m.y, m.z);
        const show = pr.visible && d < 110 && d > 1.2;
        node.style.opacity = show ? '1' : '0';
        node.style.transform = `translate(${pr.x}px, ${pr.y}px) translate(-50%, -100%) scale(${Math.max(0.7, Math.min(1, 14 / Math.max(d, 1)))})`;
        const lab = node.querySelector<HTMLElement>('[data-lab]');
        if (lab) lab.style.display = d < 26 ? 'block' : 'none';
        const dist = node.querySelector<HTMLElement>('[data-dist]');
        if (dist) dist.textContent = d < 26 ? '' : `${Math.round(d / 5) * 5} m`;
      });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine, markers, player]);
  return (
    <div ref={box} className="fixed inset-0 pointer-events-none z-[15]" style={{ display: hidden ? 'none' : 'block' }} aria-hidden>
      {list.map((m) => (
        <div key={m.id} data-mk={m.id} className="absolute left-0 top-0 flex flex-col items-center" style={{ opacity: 0, transition: 'opacity 160ms', willChange: 'transform' }}>
          <div data-lab className="mb-1 px-2 py-[3px] whitespace-nowrap text-[11.5px] text-white leading-none" style={{ background: 'rgba(0,0,0,0.78)', borderRadius: 2, fontFamily: GTA_FONT, display: 'none' }}>
            <span className="font-cn font-semibold" style={{ color: m.done ? '#cfcfcf' : KEY_YELLOW }}>{m.cn}</span> <span className="text-white/85">{m.title}</span>
            {m.done && <span className="text-white/50"> · replay</span>}
          </div>
          <div
            className="flex items-center justify-center"
            style={{ width: 26, height: 26, transform: 'rotate(45deg)', background: m.done ? '#9a9a9a' : KEY_YELLOW, border: '2px solid #111', boxShadow: '0 2px 6px rgba(0,0,0,0.55)' }}
          >
            <span className="font-cn font-bold text-[14px] leading-none text-black" style={{ transform: 'rotate(-45deg)' }}>{m.glyph}</span>
          </div>
          <div data-dist className="mt-1 text-[10px] font-semibold text-white/85 tabular-nums" style={{ textShadow: '0 1px 2px #000' }} />
        </div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- card pieces
const Kicker: React.FC<{ color: string; children: React.ReactNode }> = ({ color, children }) => (
  <div className="text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color }}>{children}</div>
);

const ListenBtn: React.FC<{ hz: string; py?: string; label?: string }> = ({ hz, py, label }) => (
  <button onClick={() => say(hz, py)} className="inline-flex items-center gap-1.5 px-2 py-1 text-[11.5px] text-white/85 cursor-pointer hover:bg-white hover:text-black" style={{ border: '1px solid rgba(255,255,255,0.35)', borderRadius: 2 }} title="Listen (L)">
    <Volume2 className="w-3.5 h-3.5" /> {label ?? 'Listen'}
  </button>
);

const LineBlock: React.FC<{ line: Line; big?: boolean }> = ({ line, big }) => (
  <div className="mt-2">
    <div className="text-[11px] font-semibold tracking-wide" style={{ color: KEY_BLUE }}>{line.who}</div>
    <div className="flex items-start gap-3 mt-0.5">
      <div className="min-w-0">
        <ToneHanzi hz={line.hz} py={line.py} className="font-semibold leading-tight" style={{ fontSize: big ? 28 : 22 }} />
        <div className="mt-0.5"><TonePinyin py={line.py} className="text-[13px]" /></div>
        {line.showEn !== false && <div className="text-[13px] text-white/70 mt-0.5">{line.en}</div>}
      </div>
      <div className="ml-auto shrink-0 pt-1"><ListenBtn hz={line.hz} py={line.py} /></div>
    </div>
  </div>
);

const BoardView: React.FC<{ b: Board }> = ({ b }) => {
  if (b.kind === 'route')
    return (
      <div className="mt-3 px-3 py-2.5" style={{ background: '#101820', border: '2px solid #2a3440', borderRadius: 3 }}>
        <div className="text-[10px] font-bold tracking-[0.16em] text-white/55 uppercase">Bus stop · {b.stop}</div>
        <div className="mt-2 grid gap-1.5">
          {b.rows.map((r) => (
            <div key={r.no} className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center min-w-[52px] h-[26px] px-2 text-[17px] font-bold text-black" style={{ background: '#fff', borderRadius: 3, fontFamily: GTA_FONT }}>{r.no}</span>
              <span className="text-[13px] font-semibold tracking-wide text-white/90" style={{ fontFamily: GTA_FONT }}>{r.dest}</span>
            </div>
          ))}
        </div>
      </div>
    );
  if (b.kind === 'led')
    return (
      <div className="mt-3 px-4 py-3 flex items-center gap-5" style={{ background: '#050505', border: '3px solid #1d1d1d', borderRadius: 4, boxShadow: 'inset 0 0 18px rgba(255,150,0,0.12)' }}>
        <span className="text-[44px] leading-none font-bold tabular-nums" style={{ color: '#ffa31a', fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace", textShadow: '0 0 8px rgba(255,150,0,0.7)' }}>{b.no}</span>
        <span className="text-[17px] font-bold tracking-wider" style={{ color: '#ffa31a', fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace", textShadow: '0 0 6px rgba(255,150,0,0.6)' }}>{b.dest}</span>
      </div>
    );
  return null;
};

const NoteChip: React.FC<{ en: string }> = ({ en }) => {
  const n = /\$(\d+)/.exec(en)?.[1] ?? '';
  const c = NOTE_COLOR[n];
  if (!c || !/note/.test(en)) return <span className="text-[17px] font-semibold text-white">{en}</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex items-center justify-center w-[58px] h-[30px] text-[15px] font-bold text-white" style={{ background: `linear-gradient(135deg, ${c}, ${c}cc)`, border: '1.5px solid rgba(255,255,255,0.55)', borderRadius: 3, fontFamily: GTA_FONT }}>${n}</span>
      <span className="text-[13px] text-white/75">note</span>
    </span>
  );
};

// ---------------------------------------------------------------- the card
const Shell: React.FC<{ children: React.ReactNode; id: string; data?: Record<string, string> }> = ({ children, id, data }) => (
  <div className="fixed inset-x-0 top-0 z-40 flex justify-center pointer-events-none" style={{ paddingTop: 14 }}>
    <div
      id="mission-card"
      data-view={id}
      {...Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]))}
      className="ms-card pointer-events-auto w-[min(580px,94vw)] px-5 py-4 select-none text-white"
      style={{ background: 'rgba(8,8,8,0.96)', boxShadow: '0 8px 28px rgba(0,0,0,0.55)', borderRadius: 2, fontFamily: GTA_FONT, maxHeight: 'calc(100vh - 28px)', overflowY: 'auto' }}
      role="dialog"
      aria-label="Mission"
    >
      {children}
    </div>
  </div>
);

const Footer: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="mt-3 pt-2.5 flex items-center justify-between gap-3 text-[11.5px] text-white/60" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>{children}</div>;

const Intro: React.FC<{ v: Extract<View, { kind: 'intro' }> }> = ({ v }) => {
  const m = v.m;
  const b = BADGES[m.reward.badge];
  return (
    <Shell id="intro" data={{ mission: m.id }}>
      <Kicker color={m.story ? KEY_RED : KEY_YELLOW}>{m.story ? `Story · 红乐 · chapter ${m.story} of 6` : 'Side mission'}{v.replay ? ' · replay' : ''}</Kicker>
      <div className="mt-1 flex items-baseline gap-3">
        <ToneHanzi hz={m.cn} py={m.py} className="text-[30px] font-bold leading-none" />
        <span className="text-[22px] font-bold leading-none" style={{ fontFamily: GTA_DISPLAY, letterSpacing: '0.02em' }}>{m.title}</span>
      </div>
      <div className="mt-2 text-[13.5px] text-white/80 leading-snug">{m.blurb}</div>
      <div className="mt-3 text-[11px] font-semibold tracking-[0.14em] uppercase text-white/50">{v.replay ? 'Words you will use' : 'Learn these first · tap to listen'}</div>
      <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5">
        {v.words.map((e) => (
          <button key={e.id} onClick={() => say(e.hz, e.py)} className="flex items-baseline gap-2 text-left cursor-pointer group min-w-0" title="Listen">
            <ToneHanzi hz={e.hz} py={e.py} className="text-[20px] font-semibold shrink-0" />
            <span className="min-w-0 leading-tight">
              <TonePinyin py={e.py} className="block text-[11.5px]" />
              <span className="block text-[11.5px] text-white/65 group-hover:text-white truncate">{e.en}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="mt-3 text-[12px] text-white/75">
        Reward <span style={{ color: KEY_GREEN }} className="font-bold">${v.replay ? Math.round(m.reward.cash / 2) : m.reward.cash}</span> · <span className="font-cn">面子</span> respect
        {b && !v.replay && <> · badge <span className="font-cn font-semibold" style={{ color: KEY_YELLOW }}>{b.hanzi}</span> {b.english}</>}
      </div>
      <Footer>
        <span>No timer on the questions. Wrong answers just get a hint. Esc leaves any time.</span>
        <span className="flex items-center gap-3 whitespace-nowrap">
          <button className="cursor-pointer hover:text-white" onClick={() => missions.quit()}><GtaKey small>Esc</GtaKey> Not now</button>
          <button className="cursor-pointer text-white font-semibold" onClick={() => missions.cont()}><GtaKey small>Enter</GtaKey> Start</button>
        </span>
      </Footer>
    </Shell>
  );
};

const LineCard: React.FC<{ v: Extract<View, { kind: 'line' }> }> = ({ v }) => (
  <Shell id="line" data={{ mission: v.m.id }}>
    <Kicker color={KEY_YELLOW}>{v.m.cn} · {v.m.title}</Kicker>
    <LineBlock line={v.line} big />
    <Footer>
      <span><GtaKey small>L</GtaKey> listen again</span>
      <button className="cursor-pointer text-white font-semibold" onClick={() => missions.cont()}><GtaKey small>Enter</GtaKey> Continue</button>
    </Footer>
  </Shell>
);

type Rec = { phase: 'idle' | 'rec' | 'grading' | 'done' | 'nomic'; tip?: string; passed?: boolean };

const AskCard: React.FC<{ v: Extract<View, { kind: 'ask' }>; rec: Rec }> = ({ v, rec }) => {
  const a: AskDef = v.ask;
  const lang = a.optionLang ?? 'hanzi';
  const right = (i: number) => i === a.correctIndex || Boolean(a.accept?.includes(i));
  const sayHz = a.options[a.correctIndex]?.hanzi ?? '';
  return (
    <Shell id="ask" data={{ mission: v.m.id, ask: a.id, correct: String(a.correctIndex), tries: String(v.tries) }}>
      <div className="flex items-center justify-between gap-3">
        <Kicker color={KEY_YELLOW}>{a.title}</Kicker>
        {v.tries > 0 && !v.ok && <span className="text-[11px] text-white/55">Try {Math.min(v.tries + 1, 3)} of 3 · no penalty</span>}
      </div>
      {a.line && <LineBlock line={a.line} />}
      {a.audio && !a.line && <div className="mt-2"><ListenBtn hz={a.audio} label="Listen again (R)" /></div>}
      <div className="mt-2.5 text-[17px] font-semibold leading-snug">{a.prompt}</div>
      {a.board && <BoardView b={a.board} />}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {a.options.map((o, i) => {
          const wrongPick = v.picked === i && v.ok === false;
          const good = (v.ok && v.picked === i) || (v.reveal && right(i));
          const bg = good ? 'rgba(34,197,94,0.28)' : wrongPick ? 'rgba(239,68,68,0.28)' : 'rgba(255,255,255,0.06)';
          return (
            <button
              key={i}
              data-opt={i}
              onClick={() => missions.pick(i)}
              className="relative flex items-center gap-3 px-3 py-2.5 text-left cursor-pointer hover:bg-white/10 transition-colors min-w-0"
              style={{ background: bg, border: '1px solid rgba(255,255,255,0.1)' }}
            >
              <span className="inline-flex items-center justify-center w-6 h-6 shrink-0 text-[12px] font-bold text-zinc-900 rounded-[4px]" style={{ background: 'linear-gradient(180deg, #fafafa 0%, #d4d4d8 100%)', boxShadow: '0 2px 0 #71717a' }}>{i + 1}</span>
              {lang === 'english' ? (
                <NoteChip en={o.english} />
              ) : (
                <span className="min-w-0">
                  <ToneHanzi hz={o.hanzi} py={o.pinyin} className="block leading-tight font-semibold" style={{ fontSize: o.hanzi.length <= 3 ? 26 : o.hanzi.length <= 6 ? 20 : 16 }} />
                  {lang === 'both' && <TonePinyin py={o.pinyin} className="block text-[11.5px] mt-0.5" />}
                  {(wrongPick || good) && <span className="block text-[11px] text-white/70 mt-0.5">{o.english}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {v.reply && (
        <div className="mt-3 ms-pop px-3 py-2" style={{ background: 'rgba(255,255,255,0.05)', borderLeft: `3px solid ${v.ok ? KEY_GREEN : KEY_RED}` }}>
          <div className="text-[11px] font-semibold" style={{ color: KEY_BLUE }}>{v.reply.who}</div>
          <ToneHanzi hz={v.reply.hz} py={v.reply.py} className="text-[17px] font-semibold" />
          <div className="text-[12px] text-white/70">{v.reply.en}</div>
        </div>
      )}
      {v.ok === false && !v.reveal && <div className="mt-2.5 text-[13px] leading-snug" style={{ color: KEY_YELLOW }}>Hint: {a.hint}</div>}
      {v.reveal && (
        <div className="mt-2.5 text-[13px] leading-snug text-white/90">
          It's <ToneHanzi hz={a.options[a.correctIndex].hanzi} py={a.options[a.correctIndex].pinyin} className="font-semibold" /> <TonePinyin py={a.options[a.correctIndex].pinyin} /> · {a.options[a.correctIndex].english}. It goes into your review list.
        </div>
      )}
      {a.sayable && !v.ok && !v.reveal && rec.phase !== 'idle' && (
        <div className="mt-2 text-[12.5px]" style={{ color: rec.phase === 'done' && rec.passed ? KEY_GREEN : 'rgba(255,255,255,0.8)' }}>
          {rec.phase === 'rec' ? '● Listening… let go of T when you are done' : rec.phase === 'grading' ? 'Checking…' : rec.phase === 'nomic' ? 'No microphone here: just pick an answer.' : rec.passed ? 'Said it! +$5' : rec.tip || 'Not quite. Listen and try again, or just pick.'}
        </div>
      )}
      <Footer>
        <span>
          {v.reveal ? (
            <button className="cursor-pointer text-white font-semibold" onClick={() => missions.cont()}><GtaKey small>Enter</GtaKey> Continue</button>
          ) : (
            <>Press 1–{a.options.length} or click{a.sayable && canSpeakTest(sayHz, isTaught) ? <> · hold <GtaKey small>T</GtaKey> to say it (optional)</> : null}{a.audio || a.line ? <> · <GtaKey small>R</GtaKey> listen</> : null}</>
          )}
        </span>
        <button className="cursor-pointer hover:text-white" onClick={() => missions.quit()}><GtaKey small>Esc</GtaKey> Leave</button>
      </Footer>
    </Shell>
  );
};

const FailCard: React.FC<{ v: Extract<View, { kind: 'fail' }> }> = ({ v }) => (
  <Shell id="fail" data={{ mission: v.m.id }}>
    <Kicker color={KEY_RED}>Mission failed · 没关系 méi guān xi, no worries</Kicker>
    <div className="mt-1.5 text-[20px] font-bold" style={{ fontFamily: GTA_DISPLAY, letterSpacing: '0.02em' }}>{v.m.cn} · {v.m.title}</div>
    <div className="mt-1.5 text-[14px] text-white/85">{v.reason}</div>
    <div className="mt-1 text-[12.5px] text-white/60">Nothing is lost: the words you were shown stay in your phrasebook.</div>
    <Footer>
      <button className="cursor-pointer hover:text-white" onClick={() => missions.quit()}><GtaKey small>Esc</GtaKey> Leave it for now</button>
      <button className="cursor-pointer text-white font-semibold" onClick={() => missions.cont()}><GtaKey small>Enter</GtaKey> Try again</button>
    </Footer>
  </Shell>
);

const dueText = (ms: number) => (ms < 60 * 60_000 ? `${Math.max(1, Math.round(ms / 60_000))} min` : ms < 48 * 3600_000 ? `${Math.round(ms / 3600_000)} h` : `${Math.round(ms / 86400_000)} days`);

const SummaryCard: React.FC<{ v: Extract<View, { kind: 'summary' }> }> = ({ v }) => {
  const s: Summary = v.s;
  const b = s.badge ? BADGES[s.badge] : null;
  return (
    <Shell id="summary" data={{ mission: v.m.id }}>
      <Kicker color={KEY_GREEN}>Mission passed</Kicker>
      <div className="mt-1 flex items-baseline gap-3">
        <ToneHanzi hz={v.m.cn} py={v.m.py} className="text-[26px] font-bold leading-none" />
        <span className="text-[20px] font-bold leading-none" style={{ fontFamily: GTA_DISPLAY, letterSpacing: '0.02em' }}>{v.m.title}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] font-semibold">
        <span style={{ color: KEY_GREEN }}>+${s.cash}</span>
        <span>+<span className="font-cn">面子</span> respect</span>
        <span className="text-white/80">+{s.xp} XP</span>
        {b && <span>badge <span className="font-cn" style={{ color: KEY_YELLOW }}>{b.hanzi}</span> <span className="text-white/75 font-normal">{b.english}</span></span>}
      </div>
      {s.bonuses.length > 0 && <div className="mt-1 text-[12px] text-white/70">{s.bonuses.map((x) => `${x.label} ${x.cash >= 0 ? '+' : '-'}$${Math.abs(x.cash)}`).join(' · ')}</div>}
      <div className="mt-3 text-[11px] font-semibold tracking-[0.14em] uppercase text-white/50">Words you used · phrasebook updated</div>
      <div className="mt-1.5 grid gap-1">
        {s.words.map((w) => (
          <div key={w.e.id} className="flex items-baseline gap-2.5 text-[12.5px]">
            <span className="inline-block w-2 h-2 rounded-full shrink-0 self-center" style={{ background: MASTERY_COLOR[w.mastery] }} title={w.mastery} />
            <ToneHanzi hz={w.e.hz} py={w.e.py} className="text-[17px] font-semibold shrink-0" />
            <TonePinyin py={w.e.py} className="shrink-0" />
            <span className="text-white/65 truncate">{w.e.en}</span>
            <span className="ml-auto shrink-0 text-[11.5px]" style={{ color: w.firstTry === true ? KEY_GREEN : w.firstTry === false ? KEY_YELLOW : 'rgba(255,255,255,0.5)' }}>
              {w.firstTry === true ? 'right first time' : w.firstTry === false ? 'needed a hint' : 'heard it'} · review in {dueText(w.dueIn)}
            </span>
          </div>
        ))}
      </div>
      <Footer>
        <span><GtaKey small>J</GtaKey> review any time · {phrasebook.dueCount()} due now</span>
        <button className="cursor-pointer text-white font-semibold" onClick={() => missions.cont()}><GtaKey small>Enter</GtaKey> Done</button>
      </Footer>
    </Shell>
  );
};

const Callout: React.FC = () => {
  const c = missions.hud.callout;
  if (!c) return null;
  if (c.audioOnly)
    // heard, not shown: while you drive only a small radio light says someone is talking
    return (
      <div key={c.key} id="mission-callout" data-hz={c.hz} data-audio="1" className="fixed z-50 flex items-center gap-2 pointer-events-none select-none ms-pop" style={{ right: 24, top: '30%', background: 'rgba(0,0,0,0.78)', border: `2px solid ${KEY_RED}`, borderRadius: 2, padding: '6px 12px' }}>
        <Volume2 className="w-4 h-4" style={{ color: KEY_RED }} />
        <span className="text-[12px] font-bold tracking-[0.14em] text-white/85">{c.who ?? 'RADIO'}</span>
      </div>
    );
  return (
    <div key={c.key} id="mission-callout" data-hz={c.hz} className="fixed z-50 flex flex-col items-end pointer-events-none select-none ms-pop" style={{ right: 24, top: '30%' }}>
      <div className="ms-siren px-6 py-2 flex items-baseline gap-3" style={{ background: 'rgba(0,0,0,0.86)', border: '3px solid #ef4444', borderRadius: 2 }}>
        <span className="text-[11px] font-bold tracking-[0.16em] text-white/60 self-center">{c.who ?? '警察'}</span>
        <span className="font-cn font-bold text-white leading-none" style={{ fontSize: 60 }}>{c.hz}</span>
        <span className="text-[22px] font-bold" style={{ color: KEY_YELLOW }}>{c.py}</span>
        {c.showEn && <span className="text-[16px] text-white/85">{c.en}</span>}
      </div>
      {c.note && <div className="mt-1 text-[12px] text-white/85" style={{ textShadow: '0 1px 3px #000' }}>{c.note}</div>}
    </div>
  );
};

// ---------------------------------------------------------------- the story's fiction notice (full screen)
/** when the notice went up: it cannot be skipped the first time (Enter works after a few seconds) */
let noticeAt = 0;
const NOTICE_MIN_MS = 3500;
const NoticeCard: React.FC<{ v: Extract<View, { kind: 'notice' }> }> = ({ v }) => {
  const n = v.m.notice!;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    noticeAt = performance.now();
    const t = setTimeout(() => setReady(true), NOTICE_MIN_MS);
    // read aloud: the English (browser voice, when there is one), then the Chinese line
    try {
      const sp = window.speechSynthesis;
      if (sp) {
        sp.cancel();
        const u = new SpeechSynthesisUtterance([n.title, ...n.body].join(' '));
        u.lang = 'en-GB';
        u.rate = 1.02;
        u.onend = () => say(n.cn, n.py);
        sp.speak(u);
      } else say(n.cn, n.py);
    } catch {
      say(n.cn, n.py);
    }
    return () => {
      clearTimeout(t);
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, [n]);
  return (
    <div id="story-notice" data-mission={v.m.id} className="fixed inset-0 z-[60] flex items-center justify-center select-none" style={{ background: 'rgba(4,4,4,0.97)', fontFamily: GTA_FONT }} role="dialog" aria-modal="true" aria-label="Fiction notice">
      <div className="ms-card w-[min(640px,92vw)] text-white">
        <Kicker color={KEY_RED}>Before the story · 红乐</Kicker>
        <div className="mt-3 text-[26px] font-bold leading-tight" style={{ fontFamily: GTA_DISPLAY, letterSpacing: '0.01em' }}>{n.title}</div>
        {n.body.map((p, i) => (
          <p key={i} className="mt-3 text-[14.5px] leading-relaxed text-white/85">{p}</p>
        ))}
        <div className="mt-5 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <div className="font-cn text-[19px] font-semibold leading-snug text-white/95">{n.cn}</div>
          <div className="mt-1 text-[12.5px] text-white/60">{n.py}</div>
          <div className="mt-1 text-[11px] text-white/40">Shown, not tested.</div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-4 text-[12.5px]">
          <button className="cursor-pointer text-white/60 hover:text-white" onClick={() => missions.quit()}><GtaKey small>Esc</GtaKey> Not now</button>
          <button
            className="cursor-pointer font-semibold"
            style={{ color: ready ? '#fff' : 'rgba(255,255,255,0.35)' }}
            disabled={!ready}
            onClick={() => missions.cont()}
          >
            <GtaKey small>Enter</GtaKey> {ready ? 'I understand · continue' : 'Please read…'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- layer
export const MissionLayer: React.FC<{
  engine: GameEngine | null;
  markers: () => MarkerInfo[];
  player: () => { x: number; z: number };
  hideMarkers: boolean;
}> = ({ engine, markers, player, hideMarkers }) => {
  useRunner();
  const v = missions.view;
  const [rec, setRec] = useState<Rec>({ phase: 'idle' });
  const recRef = useRef<Recording | null>(null);
  const askKey = v?.kind === 'ask' ? v.ask : null;
  useEffect(() => setRec({ phase: 'idle' }), [askKey]);

  // Keys while the card is open (capture phase: nothing else sees them).
  const stateRef = useRef({ v, rec });
  stateRef.current = { v, rec };
  useEffect(() => {
    const beginSay = async () => {
      const cur = stateRef.current.v;
      if (!cur || cur.kind !== 'ask' || !cur.ask.sayable || cur.ok || cur.reveal || recRef.current) return;
      const hz = cur.ask.options[cur.ask.correctIndex].hanzi;
      if (!canSpeakTest(hz, isTaught)) return;
      try {
        setRec({ phase: 'rec' });
        recRef.current = await startRecording(undefined, 6000);
      } catch {
        recRef.current = null;
        setRec({ phase: 'nomic' });
      }
    };
    const endSay = async () => {
      const r = recRef.current;
      recRef.current = null;
      const cur = stateRef.current.v;
      if (!r || !cur || cur.kind !== 'ask') return;
      setRec({ phase: 'grading' });
      const blob = await r.stop();
      if (!blob) return setRec({ phase: 'done', passed: false, tip: "Didn't catch that. Hold T, speak, then let go." });
      const o = cur.ask.options[cur.ask.correctIndex];
      const res = await gradeSpeech(blob, o.hanzi, o.pinyin, o.english);
      setRec({ phase: 'done', passed: res.passed, tip: res.tip });
      if (res.passed) missions.saidRight();
    };
    const down = (e: KeyboardEvent) => {
      const cur = stateRef.current.v;
      if (e.metaKey || e.ctrlKey) return;
      const t = e.target as HTMLElement | null;
      if (!cur) {
        // Out in the world mid-mission: Esc leaves it (kindly); the next Esc is the game's again.
        // Not when Esc is closing something else (a word card, review, lesson, quiz, controls, badges).
        if (e.code === 'Escape' && !e.repeat && missions.active && !otherPanelOpen() && !(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'))) {
          missions.quit();
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      let used = true;
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'].indexOf(e.code);
      if (cur.kind === 'ask' && n >= 0 && !cur.reveal) {
        if (n % 4 < cur.ask.options.length) missions.pick(n % 4);
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || (e.code === 'Space' && cur.kind !== 'ask')) {
        if (!e.repeat && !(cur.kind === 'notice' && performance.now() - noticeAt < NOTICE_MIN_MS)) missions.cont();
      } else if (e.code === 'Escape') missions.quit();
      else if ((e.code === 'KeyR' || e.code === 'KeyL') && !e.repeat) {
        if (cur.kind === 'line') say(cur.line.hz, cur.line.py);
        else if (cur.kind === 'ask') {
          if (cur.ask.audio) say(cur.ask.audio);
          else if (cur.ask.line) say(cur.ask.line.hz, cur.ask.line.py);
        }
      } else if (e.code === 'KeyT') {
        if (!e.repeat) beginSay();
      } else used = !['Tab'].includes(e.code);
      if (used) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyT' && recRef.current) {
        e.stopPropagation();
        endSay();
      }
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, []);

  return (
    <>
      <style>{CSS}</style>
      <Markers engine={engine} markers={markers} player={player} hidden={hideMarkers || Boolean(v)} />
      <Callout />
      {v?.kind === 'notice' && <NoticeCard v={v} />}
      {v?.kind === 'intro' && <Intro v={v} />}
      {v?.kind === 'line' && <LineCard v={v} />}
      {v?.kind === 'ask' && <AskCard v={v} rec={rec} />}
      {v?.kind === 'fail' && <FailCard v={v} />}
      {v?.kind === 'summary' && <SummaryCard v={v} />}
    </>
  );
};
