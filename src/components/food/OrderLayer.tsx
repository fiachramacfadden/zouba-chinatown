import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Check, Mic, MicOff, X } from 'lucide-react';
import type { GameEngine } from '../../game/GameEngine';
import { listen } from '../../services/geminiClient';
import { orders, type OrderView } from '../../food/order';
import { numMw } from '../../food/asks';
import { dishMw } from '../../food/dishes';
import type { FoodStall } from '../../food/stalls';
import { paintDish, type DishKind } from '../../game/hawkerArt';
import { LEX, type LexEntry } from '../../learn/lexicon';
import { startRecording, type Recording } from '../../learn/recorder';
import { gradeSpeech } from '../../learn/speak';
import { canSpeakTest } from '../../learn/gate';
import { isTaught } from '../../learn/taught';
import { phrasebook } from '../../learn/phrasebook';
import { gameEvents } from '../../game/gameEvents';
import type { Anchor } from '../../ui/anchor';
import { Anchored, Dock, IconButton, isFresh, Item, Pill, Row, Sheet, Speech, Toast } from '../../ui/kit';

/*
 * Ordering at a hawker stall or kopitiam (src/food/order.ts). The world stays in view:
 *   - what the hawker says is a speech bubble above the hawker;
 *   - what you can answer is a row of pills at the bottom centre (1-3, click, or hold the mic / T);
 *   - the phrase you are being taught to say is a bubble above your own head;
 *   - the menu is a short list; the result is one line that fades.
 * Other prompts hide while an order is open (App).
 */

const say = (hz: string, py?: string) => {
  listen(hz, py).catch(() => undefined);
};
const money = (c: number) => `$${(c / 100).toFixed(2)}`;
/** A gloss without its aside: "Boss, what will it be? (hawkers call…)" -> "Boss, what will it be?" */
const brief = (en: string) => en.replace(/\s*\(.*?\)\s*$/, '').split(';')[0];

function useOrders() {
  return useSyncExternalStore(
    (f) => orders.subscribe(f) as unknown as () => void,
    () => orders.version
  );
}

/** The person behind this counter (the nearest one on the far side of it), or the spot where one would stand. */
function hawkerAnchor(engine: GameEngine | null, s: FoodStall): Anchor | null {
  if (!engine) return null;
  const tx = s.x - s.nx * 1.5;
  const tz = s.z - s.nz * 1.5;
  let best = -1;
  let bd = 3.4;
  engine.learnWorld().people.forEach((p, i) => {
    const o = p.obj;
    if (!o.visible) return;
    // behind the counter, not in the queue in front of it
    if ((o.position.x - s.x) * -s.nx + (o.position.z - s.z) * -s.nz < 0.5) return;
    const d = Math.hypot(o.position.x - tx, o.position.z - tz);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  if (best >= 0) return { person: best };
  // nobody at the counter: the spot where the hawker would stand, at head height
  return { get: () => ({ x: tx, y: engine.learnWorld().player.y + 1.9, z: tz }) };
}

/** keys for menu rows: 1-9, 0, -, = */
const MENU_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const MENU_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];

const Leave: React.FC<{ i?: number }> = ({ i }) => (
  <IconButton label="Leave (Esc)" quiet small i={i} onClick={() => orders.quit()} style={{ alignSelf: 'center' }}>
    <X size={18} strokeWidth={1.75} />
  </IconButton>
);

type Rec = { phase: 'idle' | 'rec' | 'grading' | 'done' | 'nomic'; tip?: string; passed?: boolean; note?: string };
type SayApi = { begin: () => void; end: () => void };

/** Hold to say it. One small icon; its state is the feedback. */
const MicButton: React.FC<{ rec: Rec; api: SayApi; i?: number }> = ({ rec, api, i }) => {
  const state = rec.phase === 'rec' ? 'on' : rec.phase === 'grading' ? 'busy' : rec.phase === 'nomic' ? 'off' : rec.phase === 'done' && rec.passed ? 'yes' : undefined;
  return (
    <IconButton
      label={rec.phase === 'nomic' ? 'No microphone' : 'Hold to say it (T)'}
      data-mic={rec.phase}
      state={state}
      i={i}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        api.begin();
      }}
      onPointerUp={() => api.end()}
      onPointerCancel={() => api.end()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {rec.phase === 'nomic' ? <MicOff size={20} strokeWidth={1.75} /> : rec.phase === 'done' && rec.passed ? <Check size={20} strokeWidth={2} /> : <Mic size={20} strokeWidth={1.75} />}
    </IconButton>
  );
};

/** The spoken tip after a miss (from the grader), or nothing. */
const recNote = (rec: Rec) => (rec.phase === 'done' && !rec.passed ? rec.tip || 'Not quite. Tap the bubble to hear it again.' : null);

/** The dish as it is painted on the stall's board: recognising the plate beats a third line of text. */
const DishPic: React.FC<{ kind: string; seed: number }> = ({ kind, seed }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    g.clearRect(0, 0, c.width, c.height);
    try {
      paintDish(g, kind as DishKind, c.width / 2, c.height / 2, c.width * 0.46, seed);
    } catch {
      /* an unknown kind: leave the plate empty */
    }
  }, [kind, seed]);
  return <canvas ref={ref} className="zb-item-pic" width={96} height={96} aria-hidden />;
};

/** dishes on one page of the menu: the stall's signature ones come first */
const PAGE = 5;

const Menu: React.FC<{ v: Extract<OrderView, { kind: 'menu' }>; page: number; more: () => void }> = ({ v, page, more }) => {
  const s = v.stall;
  const pages = Math.ceil(s.menu.length / PAGE);
  const from = (page % pages) * PAGE;
  const rows = s.menu.slice(from, from + PAGE);
  const u = v.usual ? LEX[v.usual.item.dish] : null;
  const pics = rows.every((it) => it.art);
  return (
    <Dock>
      <div className="zb-sheet-wrap">
        <div className="zb-sheet-close">
          <Leave />
        </div>
        <Sheet label="Menu" width={360}>
          {v.usual && u && from === 0 && <Item data-usual k="U" tone="acc" hz="老样子" sub={u.hz} fig={money(v.usual.item.cents)} onClick={() => orders.choose(-1)} />}
          {rows.map((it, i) => {
            const d = LEX[it.dish];
            return (
              <Item
                key={it.dish}
                data-dish={it.dish}
                k={String(i + 1)}
                pic={pics ? <DishPic kind={it.art!} seed={from + i + 1} /> : undefined}
                hz={d.hz}
                sub={isTaught(d.hz) ? undefined : brief(d.en)}
                fig={money(it.cents)}
                onClick={() => orders.choose(from + i)}
              />
            );
          })}
          {pages > 1 && <Item data-more k="M" hz="更多" sub={`more · ${(page % pages) + 1}/${pages}`} onClick={more} />}
        </Sheet>
      </div>
    </Dock>
  );
};

/** The one to three words in this phrase that are new: the longest pieces first, in the order they are said. */
function newWords(v: Extract<OrderView, { kind: 'teach' }>) {
  const hz = v.phrase.hz;
  const fresh = v.words.map((w) => w.e).filter((e) => !isTaught(e.hz));
  const ranked = [...fresh].sort((a, b) => b.hz.length - a.hz.length || Number(b.cat === 'grammar') - Number(a.cat === 'grammar'));
  const out: typeof fresh = [];
  for (const e of ranked) {
    if (out.length >= 3) break;
    if (out.some((o) => o.hz.includes(e.hz))) continue;
    out.push(e);
  }
  const at = (h: string) => (hz.indexOf(h) < 0 ? 99 : hz.indexOf(h));
  return out.sort((a, b) => at(a.hz) - at(b.hz));
}

/** Every taught part of the phrase, in the order it is said (the longest piece at each character). */
function partsOf(v: Extract<OrderView, { kind: 'teach' }>) {
  const hz = v.phrase.hz;
  const pool = v.words.map((w) => w.e).filter((e) => hz.includes(e.hz)).sort((a, b) => b.hz.length - a.hz.length);
  const out: LexEntry[] = [];
  for (let i = 0; i < hz.length; ) {
    const e = pool.find((x) => hz.startsWith(x.hz, i));
    if (e) {
      if (!out.includes(e)) out.push(e);
      i += e.hz.length;
    } else i++;
  }
  return out;
}

/**
 * A new phrase: the one to three new words as chips. Tap the phrase for every part of it; tap a part
 * to hear it and read what it does (the old card's breakdown, now on demand).
 */
const Teach: React.FC<{ v: Extract<OrderView, { kind: 'teach' }>; rec: Rec; api: SayApi; all: boolean }> = ({ v, rec, api, all }) => {
  const fresh = newWords(v);
  const parts = partsOf(v);
  const words = all && parts.length ? parts : fresh;
  const [picked, setPicked] = useState<LexEntry | null>(null);
  useEffect(() => setPicked(null), [v.phrase.hz]);
  const why = picked ? v.words.find((w) => w.e.id === picked.id)?.note || picked.sg || picked.how || picked.lit || '' : '';
  const note = picked ? `${picked.py} · ${brief(picked.en)}${why ? `. ${why.split(/(?<=[.!?])\s/)[0]}` : ''}` : v.sayable ? recNote(rec) : null;
  return (
    <Dock>
      {note && <div className="zb-note" data-part={picked?.hz}>{note}</div>}
      {words.length > 0 && (
        <Row>
          {words.map((e, i) => (
            <button
              key={e.id}
              type="button"
              className="zb-chip"
              data-word={e.hz}
              aria-pressed={picked?.id === e.id}
              style={{ ['--i' as string]: i }}
              onClick={() => {
                say(e.hz, e.py);
                setPicked(e);
              }}
              aria-label={`${e.hz}: ${e.en}`}
            >
              <span className="zb-hz" lang="zh-Hans">{e.hz}</span>
              {(!all || !parts.length) && <span className="zb-en">{brief(e.en)}</span>}
            </button>
          ))}
        </Row>
      )}
      <Row>
        <Pill data-cont k="↵" hz="好" py="hǎo" tone="acc" i={0} onClick={() => orders.cont()} aria-label="Got it" />
        {v.sayable && <MicButton rec={rec} api={api} i={1} />}
        <Leave i={2} />
      </Row>
    </Dock>
  );
};

const Ask: React.FC<{ v: Extract<OrderView, { kind: 'ask' }>; rec: Rec; api: SayApi }> = ({ v, rec, api }) => {
  const a = v.ask;
  const lang = a.optionLang ?? 'hanzi';
  const right = (i: number) => i === a.correctIndex || Boolean(a.accept?.includes(i));
  const choice = Boolean(a.accept?.length);
  const sayHz = a.options[a.correctIndex]?.hanzi ?? '';
  const canSay = Boolean(a.sayable && !v.ok && !v.reveal && canSpeakTest(sayHz, isTaught));
  // the dish you picked, as a reminder of what to ask for
  const dish = v.step === 'order' ? LEX[a.id.replace(/^order-/, '')] : null;
  const note = v.reveal ? null : (canSay && recNote(rec)) || (v.ok === false ? a.hint : null);
  const n = a.options.length;
  return (
    <Dock>
      {note ? <div className="zb-note" data-hint>{note}</div> : dish && !v.ok && !v.reveal ? <div className="zb-note" data-task style={{ animation: 'none' }}>{brief(dish.en)}</div> : null}
      <Row>
        {a.options.map((o, i) => {
          const wrongPick = v.picked === i && v.ok === false && !v.reveal;
          const good = Boolean((v.ok && v.picked === i) || (v.reveal && right(i)));
          const shown = wrongPick || good;
          const state = good ? 'yes' : wrongPick ? 'no' : v.reveal || v.ok ? 'off' : undefined;
          const common = { 'data-opt': i, k: String(i + 1), state, i, onClick: () => orders.pick(i) } as const;
          return lang === 'english' ? (
            <Pill key={`${i}${wrongPick ? v.tries : ''}`} {...common} en={o.english} py={shown ? `${o.hanzi} ${o.pinyin}` : undefined} />
          ) : (
            <Pill key={`${i}${wrongPick ? v.tries : ''}`} {...common} hz={o.hanzi} py={lang === 'both' || shown ? o.pinyin : undefined} en={shown || (choice && isFresh(a.line?.hz ?? o.hanzi)) ? brief(o.english).replace(/^"|"$/g, '') : undefined} />
          );
        })}
        {v.reveal && <Pill data-cont k="↵" hz="好" py="hǎo" tone="acc" i={n} onClick={() => orders.cont()} aria-label="Continue" />}
        {canSay && <MicButton rec={rec} api={api} i={n} />}
        <Leave i={n + 1} />
      </Row>
    </Dock>
  );
};

const Pay: React.FC<{ v: Extract<OrderView, { kind: 'pay' }> }> = ({ v }) => (
  <Dock>
    <Row>
      <Pill data-pay k="↵" hz="付钱" py="fù qián" tail={money(v.cents)} tone="acc" onClick={() => orders.cont()} aria-label={`Pay ${money(v.cents)}`} />
      <Leave i={1} />
    </Row>
  </Dock>
);

/** How long the "here is your food" line stays before the order closes by itself (any key closes it sooner). */
const SERVED_MS = 3200;
const stallId = (v: OrderView | null) => v?.stall.id ?? null;

/** Served: the dish and what it cost, one line that fades. Any "next time" tip follows later (servedToast). */
const Served: React.FC<{ v: Extract<OrderView, { kind: 'served' }> }> = ({ v }) => {
  const nm = numMw(v.qty, dishMw(v.dish));
  return (
    <Dock>
      <Toast ms={SERVED_MS - 160}>
        <span className="zb-hz" lang="zh-Hans">{nm.hz + v.dish.hz}</span>
        <span className="zb-toast-amt">{v.paid > 0 ? `−${money(v.paid).replace(/\.00$/, '')}` : '$0'}</span>
      </Toast>
    </Dock>
  );
};

/** The small "next time" tip after a meal, a moment later and only when it is news: the usual, once you have one. */
function servedToast(v: Extract<OrderView, { kind: 'served' }>) {
  if (v.first) gameEvents.emit({ type: 'notify', title: v.dish.py, body: 'Saved to 我的词典', hanzi: v.dish.hz });
  else if (v.times === 2) gameEvents.emit({ type: 'notify', title: 'lǎo yàng zi', body: 'The usual. Say it next time.', hanzi: '老样子' });
}

export const OrderLayer: React.FC<{ engine: GameEngine | null }> = ({ engine }) => {
  useOrders();
  const v = orders.view;
  const [rec, setRec] = useState<Rec>({ phase: 'idle' });
  const recRef = useRef<Recording | null>(null);
  const key = v?.kind === 'ask' ? v.ask : v?.kind === 'teach' ? v.phrase : null;
  useEffect(() => setRec({ phase: 'idle' }), [key]);
  // the menu's page, and whether the taught phrase is opened into its parts (tap the phrase)
  const [page, setPage] = useState(0);
  const [parts, setParts] = useState(false);
  const pageRef = useRef(0);
  pageRef.current = page;
  useEffect(() => {
    setPage(0);
    setParts(false);
  }, [stallId(v), key]);
  const stateRef = useRef({ v });
  stateRef.current = { v };
  const stall = v?.stall ?? null;
  const hawker = useMemo(() => (stall ? hawkerAnchor(engine, stall) : null), [engine, stall]);

  // Served: the line fades and the order closes by itself; then, a moment later, any "next time" tip.
  const servedRef = useRef<Extract<OrderView, { kind: 'served' }> | null>(null);
  useEffect(() => {
    if (v?.kind === 'served') {
      servedRef.current = v;
      const t = setTimeout(() => {
        if (orders.view === v) orders.cont();
      }, SERVED_MS);
      return () => clearTimeout(t);
    }
    if (servedRef.current) {
      const done = servedRef.current;
      servedRef.current = null;
      setTimeout(() => servedToast(done), 900);
    }
  }, [v]);

  const api = useRef<SayApi>({ begin: () => undefined, end: () => undefined });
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
      if (!blob) return setRec({ phase: 'done', passed: false, tip: "Didn't catch that. Hold, speak, let go." });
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
    api.current = { begin: beginSay, end: endSay };
    const down = (e: KeyboardEvent) => {
      const cur = stateRef.current.v;
      if (!cur || e.metaKey || e.ctrlKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      // the food is in your hands: any key closes the line, and the key still does its own job
      if (cur.kind === 'served') {
        if (e.repeat) return;
        orders.cont();
        if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        return;
      }
      let used = true;
      const n = MENU_CODES.indexOf(e.code);
      const np = ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad7', 'Numpad8', 'Numpad9'].indexOf(e.code);
      const idx = n >= 0 ? n : np;
      if (e.repeat && e.code !== 'KeyT') {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (cur.kind === 'menu' && idx >= 0 && idx < PAGE) {
        const pages = Math.ceil(cur.stall.menu.length / PAGE);
        orders.choose((pageRef.current % pages) * PAGE + idx);
      } else if (cur.kind === 'menu' && (e.code === 'KeyM' || e.code === 'Digit0')) setPage((n) => n + 1);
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
        else if (cur.kind === 'pay') say(cur.line.hz, cur.line.py);
      } else if (e.code === 'KeyT') {
        if (!e.repeat) beginSay();
      } else used = true;
      if (used) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyT' && recRef.current) {
        e.stopImmediatePropagation();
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
  const sayApi: SayApi = { begin: () => api.current.begin(), end: () => api.current.end() };
  // What the hawker is saying now; the phrase you are taught to say goes above your own head instead.
  const mine = v.kind === 'teach' && v.sayable ? v.phrase : null;
  const theirs =
    v.kind === 'menu' ? v.greet : v.kind === 'teach' ? (v.sayable ? null : v.line ?? { ...v.phrase, showEn: true }) : v.kind === 'ask' ? v.reply ?? v.ask.line ?? null : v.line;
  const data: Record<string, string> = { view: v.kind, stall: v.stall.id };
  if (v.kind === 'teach') Object.assign(data, { step: v.step, words: v.words.map((w) => w.e.hz).join(' ') });
  if (v.kind === 'ask') Object.assign(data, { step: v.step, ask: v.ask.id, correct: String(v.ask.correctIndex), tries: String(v.tries) });
  if (v.kind === 'pay') Object.assign(data, { cents: String(v.cents) });
  if (v.kind === 'served') Object.assign(data, { dish: v.dish.id, qty: String(v.qty), paid: String(v.paid), cents: String(v.cents) });
  return (
    <div id="order-card" className="zb-ui" style={{ display: 'contents' }} {...Object.fromEntries(Object.entries(data).map(([k, val]) => [`data-${k}`, val]))}>
      {theirs && (
        <Anchored engine={engine} to={hawker} id="order-says" data={{ hz: theirs.hz }}>
          <Speech key={theirs.hz} hz={theirs.hz} py={theirs.py} en={brief(theirs.en)} showEn={v.kind === 'teach' ? true : theirs.showEn === false ? false : undefined} onHear={() => {
              say(theirs.hz, theirs.py);
              if (v.kind === 'teach') setParts(true);
            }}
          />
        </Anchored>
      )}
      {mine && (
        <Anchored engine={engine} to="player" id="order-say" data={{ hz: mine.hz }}>
          <Speech
            key={mine.hz}
            hz={mine.hz}
            py={mine.py}
            en={mine.en}
            onHear={() => {
              say(mine.hz, mine.py);
              setParts(true);
            }}
          />
        </Anchored>
      )}
      {v.kind === 'menu' && <Menu v={v} page={page} more={() => setPage((n) => n + 1)} />}
      {v.kind === 'teach' && <Teach v={v} rec={rec} api={sayApi} all={parts} />}
      {v.kind === 'ask' && <Ask v={v} rec={rec} api={sayApi} />}
      {v.kind === 'pay' && <Pay v={v} />}
      {v.kind === 'served' && <Served v={v} />}
    </div>
  );
};
