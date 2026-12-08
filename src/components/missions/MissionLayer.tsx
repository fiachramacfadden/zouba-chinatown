import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, Mic, MicOff, Volume2, X } from 'lucide-react';
import type { GameEngine } from '../../game/GameEngine';
import { listen } from '../../services/geminiClient';
import { missions, type Summary, type View } from '../../missions/runner';
import type { AskDef, Board, Line } from '../../missions/types';
import { startRecording, type Recording } from '../../learn/recorder';
import { gradeSpeech } from '../../learn/speak';
import { canSpeakTest } from '../../learn/gate';
import { isTaught } from '../../learn/taught';
import { learnBus } from '../../learn/bus';
import { IconButton, Pill, Row, Speech } from '../../ui/kit';

/** Another panel is open that Esc should close first (it must never also quit the mission). */
const otherPanelOpen = () =>
  learnBus.panelOpen ||
  document.body.classList.contains('zb-help-open') ||
  Boolean(document.getElementById('head-card') || document.getElementById('badges-panel') || document.querySelector('.cc-card'));

/*
 * Side missions on screen (the world stays in view):
 *  - a small diamond over each mission start in the world (grey once done), with its name up close;
 *  - cards that wait for you (briefing, a line, an ask, fail, summary): a compact dock at the bottom
 *    centre, with pills for what you can do (1-4, Enter, Esc; hold the mic or T to say an answer);
 *  - the police loudspeaker callout during the chase.
 */

const say = (hz: string, py?: string) => {
  listen(hz, py).catch(() => undefined);
};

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
          <div data-lab className="ms-marker-lab" style={{ display: 'none' }}>
            <span className="zb-hz" lang="zh-Hans">{m.cn}</span> <span style={{ color: 'var(--zb-text-2)' }}>{m.title}</span>
          </div>
          <div className="ms-marker" data-done={m.done ? '' : undefined}>
            <span lang="zh-Hans">{m.glyph}</span>
          </div>
          <div data-dist className="ms-marker-dist" />
        </div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- card pieces
const gloss = (en: string) => en.split(/[;(]/)[0].trim();

/** A sign the ask is about, drawn as the sign itself: an LTA route board, a bus's LED destination. */
const BoardView: React.FC<{ b: Board }> = ({ b }) => {
  if (b.kind === 'route')
    return (
      <div className="ms-brief" style={{ textAlign: 'left', animation: 'none' }} aria-label={`Bus stop ${b.stop}`}>
        <div className="ms-brief-label">{b.stop}</div>
        <div style={{ display: 'grid', gap: 5, marginTop: 6 }}>
          {b.rows.map((r) => (
            <div key={r.no} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="zb-num" style={{ display: 'inline-grid', placeItems: 'center', minWidth: 48, height: 26, padding: '0 8px', borderRadius: 'var(--zb-r-s)', background: '#fff', color: '#111', font: '700 16px/1 var(--zb-font)' }}>{r.no}</span>
              <span style={{ font: '600 14px/1.2 var(--zb-font)' }}>{r.dest}</span>
            </div>
          ))}
        </div>
      </div>
    );
  if (b.kind === 'led')
    return (
      <div className="zb-num" style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '10px 18px', borderRadius: 'var(--zb-r-s)', background: '#080808', color: 'var(--zb-acc)', fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace", fontWeight: 700 }}>
        <span style={{ fontSize: 40, lineHeight: 1 }}>{b.no}</span>
        <span style={{ fontSize: 16 }}>{b.dest}</span>
      </div>
    );
  return null;
};

// ---------------------------------------------------------------- the dock
const Shell: React.FC<{ children: React.ReactNode; id: string; data?: Record<string, string> }> = ({ children, id, data }) => (
  <div id="mission-card" data-view={id} {...Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]))} className="zb-dock" style={{ maxWidth: 'min(560px, calc(100vw - 24px))' }} role="dialog" aria-label="Mission">
    {children}
  </div>
);

const Go: React.FC<{ hz?: string; py?: string; label: string; tail?: string; i?: number; disabled?: boolean }> = ({ hz = '好', py = 'hǎo', label, tail, i = 0, disabled }) => (
  <Pill data-cont k="↵" hz={hz} py={py} tail={tail} tone="acc" i={i} aria-label={label} disabled={disabled} state={disabled ? 'off' : undefined} onClick={() => missions.cont()} />
);
const Leave: React.FC<{ label: string; i?: number }> = ({ label, i = 1 }) => (
  <IconButton label={`${label} (Esc)`} quiet small i={i} onClick={() => missions.quit()} style={{ alignSelf: 'center' }}>
    <X size={18} strokeWidth={1.75} />
  </IconButton>
);

const Intro: React.FC<{ v: Extract<View, { kind: 'intro' }> }> = ({ v }) => {
  const m = v.m;
  return (
    <Shell id="intro" data={{ mission: m.id }}>
      <div className="ms-brief">
        <div className="ms-brief-label">
          <span className="zb-hz" lang="zh-Hans">{m.story ? '红乐' : m.cn}</span> {m.story ? `Chapter ${m.story}` : m.title}
        </div>
        <div className="ms-brief-main">{m.blurb}</div>
      </div>
      {/* no word list up front: the words arrive one at a time, in place, as the mission uses them */}
      <Row>
        <Go label="Start" tail={`$${v.replay ? Math.round(m.reward.cash / 2) : m.reward.cash}`} />
        <Leave label="Not now" />
      </Row>
    </Shell>
  );
};

const LineCard: React.FC<{ v: Extract<View, { kind: 'line' }> }> = ({ v }) => (
  <Shell id="line" data={{ mission: v.m.id }}>
    <Speech key={v.line.hz} hz={v.line.hz} py={v.line.py} en={v.line.en} showEn={v.line.showEn === false ? false : undefined} onHear={() => say(v.line.hz, v.line.py)}>
      <span className="zb-bubble-ctx" style={{ marginTop: 4, marginBottom: 0 }}>{v.line.who}</span>
    </Speech>
    <Row>
      <Go label="Continue" />
    </Row>
  </Shell>
);

type Rec = { phase: 'idle' | 'rec' | 'grading' | 'done' | 'nomic'; tip?: string; passed?: boolean; note?: string };
type SayApi = { begin: () => void; end: () => void };

/** Hold to say it. One small icon; its state is the feedback. */
const MicButton: React.FC<{ rec: Rec; api: SayApi; i?: number }> = ({ rec, api, i }) => (
  <IconButton
    label={rec.phase === 'nomic' ? 'No microphone' : 'Hold to say it (T)'}
    data-mic={rec.phase}
    state={rec.phase === 'rec' ? 'on' : rec.phase === 'grading' ? 'busy' : rec.phase === 'nomic' ? 'off' : rec.phase === 'done' && rec.passed ? 'yes' : undefined}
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

const AskCard: React.FC<{ v: Extract<View, { kind: 'ask' }>; rec: Rec; api: SayApi }> = ({ v, rec, api }) => {
  const a: AskDef = v.ask;
  const lang = a.optionLang ?? 'hanzi';
  const right = (i: number) => i === a.correctIndex || Boolean(a.accept?.includes(i));
  const sayHz = a.options[a.correctIndex]?.hanzi ?? '';
  const canSay = Boolean(a.sayable && !v.ok && !v.reveal && canSpeakTest(sayHz, isTaught));
  const said = v.reply ?? a.line;
  const tip = canSay && rec.phase === 'done' && !rec.passed ? rec.tip || 'Not quite. Tap the bubble to hear it again.' : null;
  const note = v.reveal ? null : tip || (v.ok === false ? a.hint : a.prompt);
  const n = a.options.length;
  return (
    <Shell id="ask" data={{ mission: v.m.id, ask: a.id, correct: String(a.correctIndex), tries: String(v.tries) }}>
      {said && <Speech key={said.hz} hz={said.hz} py={said.py} en={said.en} showEn={v.reply ? true : said.showEn === false ? false : undefined} onHear={() => say(said.hz, said.py)} />}
      {a.board && <BoardView b={a.board} />}
      {note && <div className="zb-note" data-hint={v.ok === false ? '' : undefined} style={{ animation: 'none' }}>{note}</div>}
      <Row>
        {a.options.map((o, i) => {
          const wrongPick = v.picked === i && v.ok === false && !v.reveal;
          const good = Boolean((v.ok && v.picked === i) || (v.reveal && right(i)));
          const shown = wrongPick || good;
          const state = good ? 'yes' : wrongPick ? 'no' : v.reveal || v.ok ? 'off' : undefined;
          const common = { 'data-opt': i, k: String(i + 1), state, i, onClick: () => missions.pick(i) } as const;
          return lang === 'english' ? (
            <Pill key={`${i}${wrongPick ? v.tries : ''}`} {...common} en={o.english} py={shown ? `${o.hanzi} ${o.pinyin}` : undefined} />
          ) : (
            <Pill key={`${i}${wrongPick ? v.tries : ''}`} {...common} hz={o.hanzi} py={lang === 'both' || shown ? o.pinyin : undefined} en={shown ? gloss(o.english) : undefined} />
          );
        })}
        {v.reveal && <Go label="Continue" i={n} />}
        {a.audio && !a.line && !v.reveal && (
          <IconButton label="Listen again (R)" i={n} onClick={() => say(a.audio!)}>
            <Volume2 size={20} strokeWidth={1.75} />
          </IconButton>
        )}
        {canSay && <MicButton rec={rec} api={api} i={n + 1} />}
        <Leave label="Leave" i={n + 2} />
      </Row>
    </Shell>
  );
};

const FailCard: React.FC<{ v: Extract<View, { kind: 'fail' }> }> = ({ v }) => (
  <Shell id="fail" data={{ mission: v.m.id }}>
    <div className="ms-brief">
      <div className="ms-brief-label">
        <span className="zb-hz" lang="zh-Hans">没关系</span> no worries
      </div>
      <div className="ms-brief-main">{v.reason}</div>
    </div>
    <Row>
      <Go hz="再来" py="zài lái" label="Try again" />
      <Leave label="Leave it for now" />
    </Row>
  </Shell>
);

const SummaryCard: React.FC<{ v: Extract<View, { kind: 'summary' }> }> = ({ v }) => {
  const s: Summary = v.s;
  return (
    <Shell id="summary" data={{ mission: v.m.id }}>
      <div className="ms-brief">
        <div className="ms-brief-label">
          <span className="zb-hz" lang="zh-Hans">{v.m.cn}</span> done
        </div>
        <div className="ms-brief-main zb-num">
          +${s.cash}
          {s.bonuses.length > 0 && <span className="ms-brief-label"> {s.bonuses.map((x) => `${x.label} ${x.cash >= 0 ? '+' : '−'}$${Math.abs(x.cash)}`).join(' · ')}</span>}
        </div>
        {s.words.length > 0 && (
          <div className="ms-brief-words">
            {s.words.slice(0, 6).map((w) => (
              <span key={w.e.id} style={{ whiteSpace: 'nowrap' }}>
                <span className="zb-hz" lang="zh-Hans">{w.e.hz}</span>
                <span className="zb-en">{gloss(w.e.en)}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <Row>
        <Go label="Done" />
      </Row>
    </Shell>
  );
};

const Callout: React.FC = () => {
  const c = missions.hud.callout;
  if (!c) return null;
  if (c.audioOnly)
    // heard, not shown: while you drive only a small on-air mark says someone is talking
    return (
      <div key={c.key} id="mission-callout" data-hz={c.hz} data-audio="1" className="zb-note zb-in fixed z-50 pointer-events-none select-none" style={{ right: 16, top: 'calc(92px + var(--zb-safe-t))', display: 'flex', alignItems: 'center', gap: 8, color: 'var(--zb-text)' }}>
        <Volume2 size={15} strokeWidth={1.75} style={{ color: 'var(--zb-acc)' }} />
        <span>{c.who ?? 'Radio'}</span>
      </div>
    );
  // a shout (police, a stallholder): large, but in the same language as every other line
  return (
    <div key={c.key} id="mission-callout" data-hz={c.hz} className="fixed z-50 flex flex-col items-end pointer-events-none select-none" style={{ right: 16, top: '30%' }}>
      <div className="zb-bubble" style={{ textAlign: 'right' }}>
        <span className="zb-bubble-ctx">{c.who ?? '警察'}</span>
        <span className="zb-bubble-hz" data-size="word" lang="zh-Hans">{c.hz}</span>
        <span className="zb-bubble-py">{c.py}</span>
        {c.showEn && <span className="zb-bubble-en">{c.en}</span>}
      </div>
      {c.note && <div className="zb-halo" style={{ marginTop: 6, font: '500 var(--zb-t-13)/1.3 var(--zb-font)', color: 'var(--zb-text-2)' }}>{c.note}</div>}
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
    return () => {
      clearTimeout(t);
    };
  }, [n]);
  return (
    <div id="story-notice" data-mission={v.m.id} className="ms-notice select-none" role="dialog" aria-modal="true" aria-label="Fiction notice">
      <div className="ms-notice-body">
        <h2>{n.title}</h2>
        {n.body.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <div className="ms-notice-cn">
          <div className="zb-hz" lang="zh-Hans">{n.cn}</div>
          <div className="zb-py">{n.py}</div>
        </div>
        <div className="zb-row" style={{ justifyContent: 'flex-start', marginTop: 28 }}>
          <Go label={ready ? 'I understand, continue' : 'Please read'} disabled={!ready} />
          <Leave label="Not now" />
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

  const api = useRef<SayApi>({ begin: () => undefined, end: () => undefined });
  const sayApi: SayApi = { begin: () => api.current.begin(), end: () => api.current.end() };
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
      if (!blob) return setRec({ phase: 'done', passed: false, tip: "Didn't catch that. Hold, speak, let go." });
      const o = cur.ask.options[cur.ask.correctIndex];
      const res = await gradeSpeech(blob, o.hanzi, o.pinyin, o.english);
      setRec({ phase: 'done', passed: res.passed, tip: res.tip, note: res.note });
      if (res.passed) missions.saidRight();
    };
    api.current = { begin: beginSay, end: endSay };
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
      <Markers engine={engine} markers={markers} player={player} hidden={hideMarkers || Boolean(v)} />
      <Callout />
      {v?.kind === 'notice' && <NoticeCard v={v} />}
      {v?.kind === 'intro' && <Intro v={v} />}
      {v?.kind === 'line' && <LineCard v={v} />}
      {v?.kind === 'ask' && <AskCard v={v} rec={rec} api={sayApi} />}
      {v?.kind === 'fail' && <FailCard v={v} />}
      {v?.kind === 'summary' && <SummaryCard v={v} />}
    </>
  );
};
