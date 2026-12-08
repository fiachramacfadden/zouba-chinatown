import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Volume2 } from 'lucide-react';
import { GTA_DISPLAY, GTA_FONT, GtaKey, KEY_BLUE, KEY_GREEN, KEY_RED, KEY_YELLOW } from '../GtaTopLeftMenu';
import { ToneHanzi, TonePinyin } from '../learn/ToneText';
import { listen } from '../../services/geminiClient';
import { orders, type OrderView } from '../../food/order';
import { numMw } from '../../food/asks';
import { dishMw, isDrink } from '../../food/dishes';
import { LEX } from '../../learn/lexicon';
import { CHARS } from '../../learn/chars';
import type { Line } from '../../missions/types';
import { startRecording, type Recording } from '../../learn/recorder';
import { gradeSpeech } from '../../learn/speak';
import { canSpeakTest } from '../../learn/gate';
import { isTaught } from '../../learn/taught';
import { phrasebook } from '../../learn/phrasebook';
import { gameEvents } from '../../game/gameEvents';

/*
 * Ordering at a hawker stall or kopitiam (src/food/order.ts). One opaque card, top centre, in the
 * same style as the mission card: the menu (tone-coloured dish names, measure words, prices), teach
 * cards, the asks (1-4 / click, or hold T to say it), paying, and the food. Other prompts hide
 * while it is open (App).
 */

const say = (hz: string, py?: string) => {
  listen(hz, py).catch(() => undefined);
};
const money = (c: number) => `$${(c / 100).toFixed(2)}`;

function useOrders() {
  return useSyncExternalStore(
    (f) => orders.subscribe(f) as unknown as () => void,
    () => orders.version
  );
}

const Kicker: React.FC<{ color: string; children: React.ReactNode }> = ({ color, children }) => (
  <div className="text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color }}>{children}</div>
);

const ListenBtn: React.FC<{ hz: string; py?: string; label?: string }> = ({ hz, py, label }) => (
  <button onClick={() => say(hz, py)} className="inline-flex items-center gap-1.5 px-2 py-1 text-[11.5px] text-white/85 cursor-pointer hover:bg-white hover:text-black" style={{ border: '1px solid rgba(255,255,255,0.35)', borderRadius: 2 }} title="Listen (L)">
    <Volume2 className="w-3.5 h-3.5" /> {label ?? 'Listen'}
  </button>
);

const LineBlock: React.FC<{ line: Line; big?: boolean }> = ({ line, big }) => (
  <div className="mt-1.5">
    <div className="text-[11px] font-semibold tracking-wide" style={{ color: KEY_BLUE }}>{line.who}</div>
    <div className="flex items-start gap-3 mt-0.5">
      <div className="min-w-0">
        <ToneHanzi hz={line.hz} py={line.py} className="font-semibold leading-tight" style={{ fontSize: big ? 26 : 21 }} />
        <div className="mt-0.5"><TonePinyin py={line.py} className="text-[13px]" /></div>
        {line.showEn !== false && <div className="text-[12.5px] text-white/70 mt-0.5">{line.en}</div>}
      </div>
      <div className="ml-auto shrink-0 pt-1"><ListenBtn hz={line.hz} py={line.py} /></div>
    </div>
  </div>
);

const Shell: React.FC<{ children: React.ReactNode; view: string; data?: Record<string, string> }> = ({ children, view, data }) => (
  <div className="fixed inset-x-0 top-0 z-40 flex justify-center pointer-events-none" style={{ paddingTop: 14 }}>
    <div
      id="order-card"
      data-view={view}
      {...Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]))}
      className="ms-card pointer-events-auto w-[min(620px,94vw)] px-5 py-4 select-none text-white"
      style={{ background: 'rgba(8,8,8,0.97)', boxShadow: '0 8px 28px rgba(0,0,0,0.55)', borderRadius: 2, fontFamily: GTA_FONT, maxHeight: 'calc(100vh - 28px)', overflowY: 'auto' }}
      role="dialog"
      aria-label="Order food"
    >
      {children}
    </div>
  </div>
);

const Footer: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="mt-3 pt-2.5 flex items-center justify-between gap-3 text-[11.5px] text-white/60" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>{children}</div>;

const StallHead: React.FC<{ v: OrderView }> = ({ v }) => {
  const s = v.stall;
  return (
    <div className="flex items-baseline justify-between gap-3">
      <Kicker color={KEY_YELLOW}>{s.cuisine === 'kopitiam' ? 'Kopitiam' : 'Hawker stall'}{s.unit ? ` · ${s.unit}` : ''}</Kicker>
      <span className="text-[12px] text-white/70 truncate">
        {s.cn && <span className="font-cn text-white/90 mr-1.5">{s.cn}</span>}
        {s.en}
      </span>
    </div>
  );
};

/** keys for menu rows: 1-9, 0, -, = */
const MENU_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const MENU_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];

const MenuCard: React.FC<{ v: Extract<OrderView, { kind: 'menu' }> }> = ({ v }) => {
  const s = v.stall;
  const two = s.menu.length > 5;
  return (
    <Shell view="menu" data={{ stall: s.id }}>
      <StallHead v={v} />
      <LineBlock line={v.greet} />
      <div className="mt-2.5 flex items-baseline justify-between">
        <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-white/50">菜单 Menu · pick a dish</span>
        <span className="text-[11px] text-white/45">{v.stall.owner.call} <span className="text-white/35">{v.stall.owner.py}</span> · {v.stall.owner.en}</span>
      </div>
      {v.usual && (
        <button
          data-usual
          onClick={() => orders.choose(-1)}
          className="mt-2 w-full flex items-center gap-3 px-3 py-2 text-left cursor-pointer hover:bg-white/10"
          style={{ background: 'rgba(255,210,63,0.12)', border: `1px solid ${KEY_YELLOW}55` }}
        >
          <GtaKey small>U</GtaKey>
          <span className="font-cn font-semibold text-[18px]" style={{ color: KEY_YELLOW }}>老样子</span>
          <span className="text-[12px] text-white/70">the usual:</span>
          <ToneHanzi hz={numMw(1, dishMw(LEX[v.usual.item.dish])).hz + LEX[v.usual.item.dish].hz} py={`${numMw(1, dishMw(LEX[v.usual.item.dish])).py} ${LEX[v.usual.item.dish].py}`} className="text-[17px] font-semibold" />
          <span className="ml-auto text-[13px] font-bold" style={{ color: KEY_GREEN }}>{money(v.usual.item.cents)}</span>
        </button>
      )}
      <div className={`mt-2 grid gap-1.5 ${two ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {s.menu.map((it, i) => {
          const d = LEX[it.dish];
          const mw = dishMw(d);
          const nm = numMw(1, mw);
          const had = orders.timesAt(s.id, it.dish);
          const latin = /[A-Za-z]/.test(it.label) && it.label !== d.hz;
          return (
            <button
              key={it.dish}
              data-dish={it.dish}
              onClick={() => orders.choose(i)}
              className="relative flex items-center gap-2.5 px-2.5 py-2 text-left cursor-pointer hover:bg-white/10 transition-colors min-w-0"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}
            >
              {i < MENU_KEYS.length && (
                <span className="inline-flex items-center justify-center w-5 h-5 shrink-0 text-[11px] font-bold text-zinc-900 rounded-[4px]" style={{ background: 'linear-gradient(180deg, #fafafa 0%, #d4d4d8 100%)', boxShadow: '0 2px 0 #71717a' }}>{MENU_KEYS[i]}</span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-1.5 min-w-0">
                  <ToneHanzi hz={d.hz} py={d.py} className="font-semibold leading-tight shrink-0" style={{ fontSize: d.hz.length <= 4 ? 19 : 16 }} />
                  {i === 0 && <span className="text-[9.5px] font-bold px-1 rounded-sm shrink-0" style={{ background: '#e02a1a' }} title="Signature dish">招牌</span>}
                  {had > 0 && <span className="text-[10px] text-white/50 shrink-0">had ×{had}</span>}
                </span>
                <TonePinyin py={d.py} className="block text-[11px] leading-tight truncate" />
                <span className="block text-[11px] text-white/60 leading-tight truncate">{latin ? `${it.label} · ` : ''}{d.en}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[13.5px] font-bold" style={{ color: KEY_GREEN }}>{money(it.cents)}</span>
                <span className="block text-[10.5px] text-white/55"><span className="font-cn">{nm.hz}</span></span>
              </span>
            </button>
          );
        })}
      </div>
      <Footer>
        <span>Press {s.menu.length > 1 ? `1–${MENU_KEYS[Math.min(s.menu.length, MENU_KEYS.length) - 1]}` : '1'} or click{v.usual ? <> · <GtaKey small>U</GtaKey> the usual</> : null}</span>
        <button className="cursor-pointer hover:text-white" onClick={() => orders.quit()}><GtaKey small>Esc</GtaKey> Not now</button>
      </Footer>
    </Shell>
  );
};

type Rec = { phase: 'idle' | 'rec' | 'grading' | 'done' | 'nomic'; tip?: string; passed?: boolean; note?: string };
const RecLine: React.FC<{ rec: Rec }> = ({ rec }) =>
  rec.phase === 'idle' ? null : (
    <div className="mt-2 text-[12.5px]" style={{ color: rec.phase === 'done' && rec.passed ? KEY_GREEN : 'rgba(255,255,255,0.8)' }}>
      {rec.phase === 'rec' ? '● Listening… let go of T when you are done' : rec.phase === 'grading' ? 'Checking…' : rec.phase === 'nomic' ? 'No microphone here: just carry on.' : rec.passed ? `Said it! +$3${rec.note ? ` · ${rec.note}` : ''}` : rec.tip || 'Not quite. Listen and try again, or just carry on.'}
    </div>
  );

const TeachCard: React.FC<{ v: Extract<OrderView, { kind: 'teach' }>; rec: Rec }> = ({ v, rec }) => (
  <Shell view="teach" data={{ stall: v.stall.id, step: v.step, words: v.words.map((w) => w.e.hz).join(' ') }}>
    <div className="flex items-baseline justify-between gap-3">
      <Kicker color={KEY_YELLOW}>New · {v.title}</Kicker>
      <span className="text-[11px] text-white/50">Learn it first: no test this time</span>
    </div>
    {v.line && <LineBlock line={v.line} />}
    <div className="mt-2 text-[12.5px] text-white/70">{v.why}</div>
    <div className="mt-2 flex items-start gap-3">
      <div className="min-w-0">
        <ToneHanzi hz={v.phrase.hz} py={v.phrase.py} className="font-bold leading-tight" style={{ fontSize: 30 }} />
        <div className="mt-0.5"><TonePinyin py={v.phrase.py} className="text-[14px]" /></div>
        <div className="text-[13px] text-white/75">{v.phrase.en}</div>
      </div>
      <div className="ml-auto shrink-0 pt-1"><ListenBtn hz={v.phrase.hz} py={v.phrase.py} /></div>
    </div>
    <div className="mt-3 grid gap-1.5">
      {v.words.map(({ e, note }) => {
        const chars = [...e.hz].filter((c) => CHARS[c]);
        return (
          <button key={e.id} onClick={() => say(e.hz, e.py)} className="flex items-baseline gap-2.5 text-left cursor-pointer group min-w-0" title="Listen">
            <ToneHanzi hz={e.hz} py={e.py} className="text-[19px] font-semibold shrink-0" />
            <span className="min-w-0 leading-tight">
              <TonePinyin py={e.py} className="text-[11.5px] mr-2" />
              <span className="text-[12px] text-white/75 group-hover:text-white">{e.en}</span>
              {(note || e.sg) && <span className="block text-[11px] text-white/50">{note || e.sg}</span>}
              {chars.length > 1 && chars.length <= 6 && (
                <span className="block text-[10.5px] text-white/40 truncate">{chars.map((c) => `${c} ${CHARS[c].m.split(';')[0]}`).join(' · ')}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
    {v.sayable && <RecLine rec={rec} />}
    <Footer>
      <span>Tap a word to hear it{v.sayable ? <> · hold <GtaKey small>T</GtaKey> to say it (+$3, optional)</> : null}</span>
      <span className="flex items-center gap-3 whitespace-nowrap">
        <button className="cursor-pointer hover:text-white" onClick={() => orders.quit()}><GtaKey small>Esc</GtaKey> Leave</button>
        <button data-cont className="cursor-pointer text-white font-semibold" onClick={() => orders.cont()}><GtaKey small>Enter</GtaKey> Got it</button>
      </span>
    </Footer>
  </Shell>
);

const AskCard: React.FC<{ v: Extract<OrderView, { kind: 'ask' }>; rec: Rec }> = ({ v, rec }) => {
  const a = v.ask;
  const lang = a.optionLang ?? 'hanzi';
  const right = (i: number) => i === a.correctIndex || Boolean(a.accept?.includes(i));
  const choice = Boolean(a.accept?.length);
  const sayHz = a.options[a.correctIndex]?.hanzi ?? '';
  return (
    <Shell view="ask" data={{ stall: v.stall.id, step: v.step, ask: a.id, correct: String(a.correctIndex), tries: String(v.tries) }}>
      <div className="flex items-center justify-between gap-3">
        <Kicker color={KEY_YELLOW}>{a.title}</Kicker>
        {v.tries > 0 && !v.ok && <span className="text-[11px] text-white/55">Try {Math.min(v.tries + 1, 3)} of 3 · no penalty</span>}
      </div>
      {a.line && <LineBlock line={a.line} />}
      <div className="mt-2.5 text-[16px] font-semibold leading-snug">{a.prompt}</div>
      <div className={`mt-2.5 grid gap-2.5 ${a.options.length === 3 && choice ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {a.options.map((o, i) => {
          const wrongPick = v.picked === i && v.ok === false;
          const good = (v.ok && v.picked === i) || (v.reveal && right(i));
          const bg = good ? 'rgba(34,197,94,0.28)' : wrongPick ? 'rgba(239,68,68,0.28)' : 'rgba(255,255,255,0.06)';
          return (
            <button key={i} data-opt={i} onClick={() => orders.pick(i)} className="relative flex items-center gap-3 px-3 py-2.5 text-left cursor-pointer hover:bg-white/10 transition-colors min-w-0" style={{ background: bg, border: '1px solid rgba(255,255,255,0.1)' }}>
              <span className="inline-flex items-center justify-center w-6 h-6 shrink-0 text-[12px] font-bold text-zinc-900 rounded-[4px]" style={{ background: 'linear-gradient(180deg, #fafafa 0%, #d4d4d8 100%)', boxShadow: '0 2px 0 #71717a' }}>{i + 1}</span>
              {lang === 'english' ? (
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex items-center justify-center min-w-[64px] h-[30px] px-2 text-[16px] font-bold text-white" style={{ background: 'linear-gradient(135deg, #2e9e5b, #2e9e5bcc)', border: '1.5px solid rgba(255,255,255,0.55)', borderRadius: 3 }}>{o.english}</span>
                  {(wrongPick || good) && <ToneHanzi hz={o.hanzi} py={o.pinyin} className="text-[15px] font-semibold" />}
                </span>
              ) : (
                <span className="min-w-0">
                  <ToneHanzi hz={o.hanzi} py={o.pinyin} className="block leading-tight font-semibold" style={{ fontSize: o.hanzi.length <= 4 ? 24 : o.hanzi.length <= 8 ? 19 : 16 }} />
                  {lang === 'both' && <TonePinyin py={o.pinyin} className="block text-[11.5px] mt-0.5" />}
                  {(wrongPick || good || choice) && <span className="block text-[11px] text-white/70 mt-0.5">{o.english}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {v.reply && (
        <div className="mt-3 ms-pop px-3 py-2" style={{ background: 'rgba(255,255,255,0.05)', borderLeft: `3px solid ${KEY_RED}` }}>
          <div className="text-[11px] font-semibold" style={{ color: KEY_BLUE }}>{v.reply.who}</div>
          <ToneHanzi hz={v.reply.hz} py={v.reply.py} className="text-[17px] font-semibold" /> <TonePinyin py={v.reply.py} className="text-[12px]" />
          <div className="text-[12px] text-white/70">{v.reply.en}</div>
        </div>
      )}
      {v.ok === false && !v.reveal && <div className="mt-2.5 text-[13px] leading-snug" style={{ color: KEY_YELLOW }}>Hint: {a.hint}</div>}
      {v.reveal && (
        <div className="mt-2.5 text-[13px] leading-snug text-white/90">
          It's <ToneHanzi hz={a.options[a.correctIndex].hanzi} py={a.options[a.correctIndex].pinyin} className="font-semibold" /> <TonePinyin py={a.options[a.correctIndex].pinyin} /> · {a.options[a.correctIndex].english}. It goes into your review list.
        </div>
      )}
      {a.sayable && !v.ok && !v.reveal && <RecLine rec={rec} />}
      <Footer>
        <span>
          {v.reveal ? (
            <button className="cursor-pointer text-white font-semibold" onClick={() => orders.cont()}><GtaKey small>Enter</GtaKey> Continue</button>
          ) : (
            <>Press 1–{a.options.length} or click{a.sayable && canSpeakTest(sayHz, isTaught) ? <> · hold <GtaKey small>T</GtaKey> to say it (optional)</> : null}{a.audio || a.line ? <> · <GtaKey small>R</GtaKey> listen</> : null}</>
          )}
        </span>
        <button className="cursor-pointer hover:text-white" onClick={() => orders.quit()}><GtaKey small>Esc</GtaKey> Leave</button>
      </Footer>
    </Shell>
  );
};

const PayCard: React.FC<{ v: Extract<OrderView, { kind: 'pay' }>; cash: number }> = ({ v, cash }) => (
  <Shell view="pay" data={{ stall: v.stall.id, cents: String(v.cents) }}>
    <StallHead v={v} />
    {v.usual && <div className="mt-1.5 text-[13px]"><ToneHanzi hz="老样子！" py="lǎo yàng zi!" className="font-semibold text-[18px]" /> <span className="text-white/60">The usual, coming up.</span></div>}
    <LineBlock line={v.line} big />
    <div className="mt-3 flex items-center gap-3">
      <button data-pay onClick={() => orders.cont()} className="inline-flex items-center gap-2 px-4 py-2 cursor-pointer font-bold text-[16px]" style={{ background: 'rgba(34,197,94,0.22)', border: `1px solid ${KEY_GREEN}` }}>
        <GtaKey small>Enter</GtaKey> Pay {money(v.cents)}
      </button>
      <span className="text-[12px] text-white/55">You have ${cash.toFixed(0)}</span>
    </div>
    <Footer>
      <span>付钱 fù qián · pay</span>
      <button className="cursor-pointer hover:text-white" onClick={() => orders.quit()}><GtaKey small>Esc</GtaKey> Leave</button>
    </Footer>
  </Shell>
);

/**
 * Served: the dish, the hawker's line (pinyin under it) and what you paid. The "next time" hints (a new
 * dish for the phrasebook, ask for 老样子) follow as a small toast once the card closes (servedToast).
 */
const ServedCard: React.FC<{ v: Extract<OrderView, { kind: 'served' }> }> = ({ v }) => {
  const nm = numMw(v.qty, dishMw(v.dish));
  const qi = Math.round(v.qi * 100);
  return (
    <Shell view="served" data={{ stall: v.stall.id, dish: v.dish.id, qty: String(v.qty), paid: String(v.paid), cents: String(v.cents) }}>
      <Kicker color={KEY_GREEN}>{v.takeaway ? '打包 · Takeaway' : isDrink(v.dish) ? 'Enjoy your drink' : 'Enjoy your meal'}</Kicker>
      <div className="mt-1 flex items-baseline gap-3 flex-wrap">
        <ToneHanzi hz={nm.hz + v.dish.hz} py={`${nm.py} ${v.dish.py}`} className="text-[28px] font-bold leading-none" />
        <span className="text-[18px] font-bold leading-none" style={{ fontFamily: GTA_DISPLAY, letterSpacing: '0.02em' }}>{v.dish.en}</span>
      </div>
      <div title={v.line.en}>
        <LineBlock line={{ ...v.line, showEn: false }} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] font-semibold">
        <span>Paid <span style={{ color: KEY_GREEN }}>{money(v.paid)}</span>{v.paid < v.cents ? <span className="text-white/60 font-normal"> (the rest is on the house)</span> : null}</span>
        {qi > 0 && <span style={{ color: '#8ff0c8' }}><span className="font-cn">气</span> Energy +{qi}%</span>}
        {v.bonus > 0 && <span style={{ color: KEY_GREEN }}>Said it aloud +${v.bonus}</span>}
        <button data-done className="ml-auto cursor-pointer text-white font-semibold" onClick={() => orders.cont()}><GtaKey small>Enter</GtaKey> Done</button>
      </div>
    </Shell>
  );
};

/** The small "next time" note after a meal: a new dish in the phrasebook, or ask for 老样子 (the usual). */
function servedToast(v: Extract<OrderView, { kind: 'served' }>) {
  if (v.first) gameEvents.emit({ type: 'notify', title: 'New dish in your phrasebook', body: `${v.dish.hz} ${v.dish.py} · ${v.dish.en}. Tab: phone, 我的词典.`, hanzi: v.dish.hz });
  else if (v.times >= 2) gameEvents.emit({ type: 'notify', title: '老样子 lǎo yàng zi · the usual', body: `You have had this here ${v.times}×. Next time, ask for 老样子.`, hanzi: '老样子' });
}

export const OrderLayer: React.FC<{ cash: () => number }> = ({ cash }) => {
  useOrders();
  const v = orders.view;
  const [rec, setRec] = useState<Rec>({ phase: 'idle' });
  const recRef = useRef<Recording | null>(null);
  const key = v?.kind === 'ask' ? v.ask : v?.kind === 'teach' ? v.phrase : null;
  useEffect(() => setRec({ phase: 'idle' }), [key]);
  const stateRef = useRef({ v });
  stateRef.current = { v };
  // once the served card closes, its "next time" note follows as a small toast
  const servedRef = useRef<Extract<OrderView, { kind: 'served' }> | null>(null);
  useEffect(() => {
    if (v?.kind === 'served') servedRef.current = v;
    else if (servedRef.current) {
      const done = servedRef.current;
      servedRef.current = null;
      setTimeout(() => servedToast(done), 450);
    }
  }, [v]);

  useEffect(() => {
    const target = () => {
      const cur = stateRef.current.v;
      if (cur?.kind === 'ask' && cur.ask.sayable && !cur.ok && !cur.reveal) {
        const o = cur.ask.options[cur.ask.correctIndex];
        return canSpeakTest(o.hanzi, isTaught) ? o : null;
      }
      if (cur?.kind === 'teach' && cur.sayable) return { hanzi: cur.phrase.hz, pinyin: cur.phrase.py, english: cur.phrase.en };
      return null;
    };
    const beginSay = async () => {
      if (!target() || recRef.current) return;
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
      const o = target();
      if (!r || !o) return;
      setRec({ phase: 'grading' });
      const blob = await r.stop();
      if (!blob) return setRec({ phase: 'done', passed: false, tip: "Didn't catch that. Hold T, speak, then let go." });
      const res = await gradeSpeech(blob, o.hanzi, o.pinyin, o.english);
      setRec({ phase: 'done', passed: res.passed, tip: res.tip, note: res.note });
      if (res.passed) {
        for (const h of [o.hanzi]) {
          const id = Object.values(LEX).find((e) => e.hz === h)?.id;
          if (id) phrasebook.markSaid(id);
        }
        orders.saidRight();
      }
    };
    const down = (e: KeyboardEvent) => {
      const cur = stateRef.current.v;
      if (!cur || e.metaKey || e.ctrlKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      let used = true;
      const n = MENU_CODES.indexOf(e.code);
      const np = ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad7', 'Numpad8', 'Numpad9'].indexOf(e.code);
      const idx = n >= 0 ? n : np;
      if (e.repeat && e.code !== 'KeyT') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (cur.kind === 'menu' && idx >= 0) orders.choose(idx);
      else if (cur.kind === 'menu' && e.code === 'KeyU') orders.choose(-1);
      else if (cur.kind === 'ask' && idx >= 0 && idx < 4 && !cur.reveal) orders.pick(idx);
      else if (e.code === 'Enter' || e.code === 'NumpadEnter' || (e.code === 'Space' && cur.kind !== 'ask' && cur.kind !== 'menu')) orders.cont();
      else if (e.code === 'Escape') orders.quit();
      else if (e.code === 'KeyR' || e.code === 'KeyL') {
        if (cur.kind === 'teach') say(cur.phrase.hz, cur.phrase.py);
        else if (cur.kind === 'ask') {
          const l = cur.ask.line;
          if (l) say(l.hz, l.py);
          else if (cur.ask.audio) say(cur.ask.audio);
        } else if (cur.kind === 'menu') say(cur.greet.hz, cur.greet.py);
        else if (cur.kind === 'pay' || cur.kind === 'served') say(cur.line.hz, cur.line.py);
      } else if (e.code === 'KeyT') {
        if (!e.repeat) beginSay();
      } else if (e.code === 'Tab') {
        // the phone: only once the food is in your hands
        if (cur.kind === 'served') {
          orders.cont();
          used = false;
        }
      } else used = true;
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

  if (!v) return null;
  return (
    <>
      {v.kind === 'menu' && <MenuCard v={v} />}
      {v.kind === 'teach' && <TeachCard v={v} rec={rec} />}
      {v.kind === 'ask' && <AskCard v={v} rec={rec} />}
      {v.kind === 'pay' && <PayCard v={v} cash={cash()} />}
      {v.kind === 'served' && <ServedCard v={v} />}
    </>
  );
};
