import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GameEngine } from '../../game/GameEngine';
import { GTA_FONT, KEY_YELLOW } from '../GtaTopLeftMenu';
import { playMandarinPronunciation } from '../../services/geminiClient';
import { missions, type Summary, type View } from '../../missions/runner';
import { learnBus } from '../../learn/bus';

/** Another panel is open that Esc should close first (it must never also quit the mission). */
const otherPanelOpen = () =>
  learnBus.panelOpen ||
  document.body.classList.contains('zb-help-open') ||
  Boolean(document.getElementById('head-card') || document.getElementById('badges-panel') || document.querySelector('.cc-card'));

/*
 * Missions on screen, GTA-quiet (docs/learn/LEARN_UX.md §3-4):
 *  - a small diamond over each mission start in the world (grey once done), with its name up close;
 *  - in play: subtitles bottom-centre while you act, a word card above the person or thing when a new
 *    item is needed, the one brief choice, a one-key action prompt, a keypad;
 *  - cards that wait for you: the one-time fiction notice, a one-line briefing, fail and summary.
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

// ---------------------------------------------------------------- the look (LEARN_UX.md §4)
// One accent, one ink, no borders, no rainbow tones, no kickers. These mirror the tokens workstream (a)
// lands in src/ui/tokens.ts; swap them for the shared <Subtitle>/<WordCard>/<Choice> once those exist.
const ACC = '#F2B33D';
const INK = 'rgba(14,14,16,0.80)';
const G1 = 'rgba(255,255,255,.78)';
const G2 = 'rgba(255,255,255,.55)';
const SHADOW_TEXT = '0 1px 2px rgba(0,0,0,.85), 0 0 14px rgba(0,0,0,.45)';
const SHADOW_CARD = '0 8px 30px rgba(0,0,0,.35)';
const UI = "'Plus Jakarta Sans', 'Noto Sans SC', system-ui, sans-serif";
const HAN = "'Noto Sans SC', 'PingFang SC', sans-serif";
/** subtitles sit bottom-centre, above the minimap row */
const SUB_BOTTOM = 112;

/** key legends show the first two times a control is relevant, then go (LEARN_UX §4) */
function useSeenHint(id: string, active: boolean) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!active) return;
    const k = `zb-hint-${id}`;
    const n = Number(localStorage.getItem(k) || 0);
    setShow(n < 2);
    if (n < 2) localStorage.setItem(k, String(n + 1));
  }, [id, active]);
  return show;
}

const Cap: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1.5 text-[11px] font-bold text-black" style={{ background: '#f4f4f5', borderRadius: 5, fontFamily: UI, boxShadow: '0 1px 0 rgba(0,0,0,.4)' }}>{children}</span>
);

/** hanzi with the taught / tool words underlined in the accent */
const Marked: React.FC<{ text: string; mark: string[] }> = ({ text, mark }) => {
  const ms = mark.filter((m) => m && text.includes(m)).sort((x, y) => y.length - x.length);
  if (!ms.length) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < text.length) {
    const m = ms.find((x) => text.startsWith(x, i));
    if (m) {
      out.push(<span key={k++} style={{ textDecoration: 'underline', textDecorationColor: ACC, textDecorationThickness: 3, textUnderlineOffset: 6 }}>{m}</span>);
      i += m.length;
    } else {
      let j = i + 1;
      while (j < text.length && !ms.some((x) => text.startsWith(x, j))) j++;
      out.push(text.slice(i, j));
      i = j;
    }
  }
  return <>{out}</>;
};

const hasHan = (t: string) => /\p{Script=Han}/u.test(t);

// ---------------------------------------------------------------- subtitle (bottom-centre, no box)
const SubtitleView: React.FC<{ raise: number }> = ({ raise }) => {
  const h = missions.hud;
  const sub = h.sub ?? (h.callout ? { who: h.callout.who ?? '警察 Police', hz: h.callout.hz, py: h.callout.py, en: h.callout.en, showEn: h.callout.showEn, key: h.callout.key, mark: [] as string[] } : null);
  const legend = useSeenHint('sub-skip', Boolean(h.sub));
  if (!sub) return null;
  const zhFirst = Boolean(sub.hz);
  return (
    <div key={sub.key} id="mission-sub" data-hz={sub.hz} className="fixed inset-x-0 z-40 flex justify-center pointer-events-none select-none ms-card" style={{ bottom: SUB_BOTTOM + raise, fontFamily: UI }}>
      <div className="max-w-[min(860px,92vw)] text-center" style={{ textShadow: SHADOW_TEXT }}>
        <div className="text-[13px] font-semibold" style={{ color: ACC, fontFamily: hasHan(sub.who) ? HAN : UI }}>{sub.who}</div>
        {zhFirst ? (
          <>
            <div className="mt-0.5 text-white leading-tight" style={{ fontFamily: HAN, fontSize: 30, fontWeight: 500 }}><Marked text={sub.hz} mark={sub.mark} /></div>
            {sub.showEn !== false && sub.en && <div className="mt-1 text-[15px]" style={{ color: G1 }}>{sub.en}</div>}
          </>
        ) : (
          <div className="mt-0.5 text-white leading-snug" style={{ fontSize: 20, fontWeight: 600 }}><Marked text={sub.en} mark={sub.mark} /></div>
        )}
        {legend && h.sub && <div className="mt-2 text-[11px] flex items-center justify-center gap-1.5" style={{ color: G2 }}><Cap>Enter</Cap> skip · hold to fast-forward</div>}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- word card (above the person or thing)
const WordCardView: React.FC<{ engine: GameEngine | null }> = ({ engine }) => {
  const box = useRef<HTMLDivElement | null>(null);
  const c = missions.hud.card;
  useEffect(() => {
    if (!c) return;
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const el = box.current;
      if (!el) return;
      const w = missions.where(c.at);
      const W = window.innerWidth;
      const H = window.innerHeight;
      const bw = el.offsetWidth;
      const bh = el.offsetHeight;
      let x = W / 2;
      let y = H - SUB_BOTTOM - 150;
      if (w && engine) {
        const pr = engine.learnProject(w.x, w.y, w.z);
        if (pr.visible) {
          x = pr.x;
          y = pr.y - 14;
        }
      }
      // clamp 24 px from every edge (and clear of the subtitle band)
      x = Math.max(24 + bw / 2, Math.min(W - 24 - bw / 2, x));
      y = Math.max(24 + bh, Math.min(H - SUB_BOTTOM - 110, y));
      el.style.transform = `translate(${x - bw / 2}px, ${y - bh}px)`;
      el.dataset.anchorXy = `${Math.round(x)},${Math.round(y)}`;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [c, engine]);
  if (!c) return null;
  return (
    <div ref={box} id="mission-wordcard" data-anchor-id={c.at && 'spot' in c.at ? c.at.spot : 'point'} data-hz={c.e.hz} className="fixed left-0 top-0 z-40 pointer-events-none select-none" style={{ fontFamily: UI, willChange: 'transform' }}>
      <div className="ms-card px-5 pt-3.5 pb-3 text-center" style={{ background: INK, borderRadius: 12, boxShadow: SHADOW_CARD, minWidth: 150 }}>
        <div className="text-white leading-none" style={{ fontFamily: HAN, fontSize: 46, fontWeight: 700 }}>{c.e.hz}</div>
        <div className="mt-1.5 text-[15px] font-semibold" style={{ color: ACC }}>{c.e.py}</div>
        <div className="mt-0.5 text-[15px]" style={{ color: G1 }}>{c.e.en}</div>
        <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px]" style={{ color: G2 }}><Cap>L</Cap> Hear it</div>
      </div>
      <div className="mx-auto" style={{ width: 0, height: 0, borderLeft: '7px solid transparent', borderRight: '7px solid transparent', borderTop: `7px solid ${INK}` }} />
    </div>
  );
};

// ---------------------------------------------------------------- the one choice (above the subtitle)
const ChoiceView: React.FC = () => {
  const cv = missions.hud.choice;
  if (!cv) return null;
  return (
    <div id="mission-choice" data-choice={cv.c.id} className="fixed inset-x-0 z-40 flex justify-center pointer-events-none select-none" style={{ bottom: SUB_BOTTOM + 96, fontFamily: UI }}>
      <div className="ms-card pointer-events-auto px-4 py-3" style={{ background: INK, borderRadius: 12, boxShadow: SHADOW_CARD }}>
        <div className="text-[13px] text-center" style={{ color: G1 }}>{cv.c.prompt}</div>
        <div className="mt-2 flex items-stretch justify-center gap-2">
          {cv.c.options.map((o, i) => {
            const dim = cv.picked === i && cv.ok === false;
            const good = cv.ok && cv.picked === i;
            return (
              <button key={i} data-opt={i} onClick={() => missions.pick(i)} className="flex items-center gap-2.5 px-3 py-2 cursor-pointer text-left" style={{ background: good ? 'rgba(242,179,61,0.22)' : 'rgba(255,255,255,0.06)', borderRadius: 10, opacity: dim ? 0.4 : 1 }}>
                <Cap>{i + 1}</Cap>
                <span>
                  {o.hz && <span className="block text-white leading-tight" style={{ fontFamily: HAN, fontSize: 24, fontWeight: 600 }}>{o.hz}</span>}
                  {(!o.hz || dim || good) && <span className="block text-[13px]" style={{ color: o.hz ? G2 : '#fff' }}>{o.en}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {cv.tries >= 2 && !cv.ok && cv.c.hint && <div className="mt-2 text-[12px] text-center" style={{ color: G1 }}>{cv.c.hint}</div>}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- one-key action, keypad
const PromptView: React.FC = () => {
  const p = missions.hud.prompt;
  if (!p) return null;
  const k = p.key === 'KeyT' ? 'T' : 'E';
  const showHz = !p.recall || p.pressed;
  return (
    <div id="mission-prompt" data-key={k} className="fixed inset-x-0 z-40 flex justify-center pointer-events-none select-none" style={{ bottom: SUB_BOTTOM + 96, fontFamily: UI }}>
      <div className="ms-card flex items-center gap-2.5 px-3.5 py-2" style={{ background: INK, borderRadius: 12, boxShadow: SHADOW_CARD, opacity: p.pressed ? 0.6 : 1 }}>
        <Cap>{k}</Cap>
        <span className="text-[15px] text-white font-semibold">{p.verb}</span>
        {showHz && p.hz ? <span className="text-white" style={{ fontFamily: HAN, fontSize: 24, fontWeight: 600, textDecoration: 'underline', textDecorationColor: ACC, textDecorationThickness: 3, textUnderlineOffset: 6 }}>{p.hz}</span> : <span className="text-[15px]" style={{ color: G1 }}>“{p.en}”</span>}
      </div>
    </div>
  );
};

const KeypadView: React.FC = () => {
  const k = missions.hud.keypad;
  if (!k) return null;
  return (
    <div id="mission-keypad" className="fixed inset-x-0 z-40 flex justify-center pointer-events-none select-none" style={{ bottom: SUB_BOTTOM + 96, fontFamily: UI }}>
      <div className="ms-card px-4 py-3 text-center" style={{ background: INK, borderRadius: 12, boxShadow: SHADOW_CARD }}>
        <div className="flex gap-1.5 justify-center">
          {Array.from({ length: k.len }, (_, i) => (
            <span key={i} className="inline-flex items-center justify-center w-9 h-11 text-[24px] font-bold text-white tabular-nums" style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 8 }}>{k.typed[i] ?? ''}</span>
          ))}
        </div>
        <div className="mt-2 text-[11px] flex items-center justify-center gap-1.5" style={{ color: G2 }}><Cap>0–9</Cap> type the code</div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- briefing, fail, summary (the only cards that wait for you)
const BriefShell: React.FC<{ children: React.ReactNode; id: string; data?: Record<string, string> }> = ({ children, id, data }) => (
  <div className="fixed inset-x-0 z-40 flex justify-center pointer-events-none" style={{ bottom: SUB_BOTTOM - 8 }}>
    <div
      id="mission-card"
      data-view={id}
      {...Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]))}
      className="ms-card pointer-events-auto max-w-[min(620px,92vw)] px-5 py-4 select-none text-white text-center"
      style={{ background: INK, boxShadow: SHADOW_CARD, borderRadius: 12, fontFamily: UI }}
      role="dialog"
      aria-label="Mission"
    >
      {children}
    </div>
  </div>
);

const Keys: React.FC<{ left?: React.ReactNode; right: React.ReactNode }> = ({ left, right }) => (
  <div className="mt-3 flex items-center justify-center gap-4 text-[12px]" style={{ color: G2 }}>
    {left}
    {right}
  </div>
);

const Intro: React.FC<{ v: Extract<View, { kind: 'intro' }> }> = ({ v }) => {
  const m = v.m;
  const n = v.words.length;
  const nums = ['', 'one thing', '2 things', '3 things'];
  return (
    <BriefShell id="intro" data={{ mission: m.id }}>
      <div className="text-[12px] font-semibold" style={{ color: ACC }}>{m.story ? <>红乐 · Chapter {m.story}</> : <>{m.cn} · {m.title}</>}</div>
      <div className="mt-1 text-[22px] font-semibold leading-snug">{m.blurb}</div>
      {n > 0 && (
        <div className="mt-1.5 text-[14px]" style={{ color: G1 }}>
          {v.replay ? 'You’ll use ' : `You’ll pick up ${nums[n] ?? `${n} things`} on the way: `}
          {v.words.map((w, i) => (
            <React.Fragment key={w.id}>
              {i > 0 && (i === n - 1 ? ' and ' : ', ')}
              <span className="text-white" style={{ fontFamily: HAN, fontWeight: 600 }}>{w.hz}</span>
            </React.Fragment>
          ))}
        </div>
      )}
      <Keys
        left={<button className="cursor-pointer hover:text-white inline-flex items-center gap-1.5" onClick={() => missions.quit()}><Cap>Esc</Cap> Not now</button>}
        right={<button className="cursor-pointer text-white font-semibold inline-flex items-center gap-1.5" onClick={() => missions.cont()}><Cap>Enter</Cap> Start</button>}
      />
    </BriefShell>
  );
};

const FailCard: React.FC<{ v: Extract<View, { kind: 'fail' }> }> = ({ v }) => (
  <BriefShell id="fail" data={{ mission: v.m.id }}>
    <div className="text-[12px] font-semibold" style={{ color: ACC }}>没关系 · no worries</div>
    <div className="mt-1 text-[18px] font-semibold">{v.reason}</div>
    <Keys
      left={<button className="cursor-pointer hover:text-white inline-flex items-center gap-1.5" onClick={() => missions.quit()}><Cap>Esc</Cap> Leave it</button>}
      right={<button className="cursor-pointer text-white font-semibold inline-flex items-center gap-1.5" onClick={() => missions.cont()}><Cap>Enter</Cap> Try again</button>}
    />
  </BriefShell>
);

const SummaryCard: React.FC<{ v: Extract<View, { kind: 'summary' }> }> = ({ v }) => {
  const s: Summary = v.s;
  return (
    <BriefShell id="summary" data={{ mission: v.m.id }}>
      <div className="text-[12px] font-semibold" style={{ color: ACC }}>{v.m.story ? `红乐 · Chapter ${v.m.story} done` : `${v.m.cn} · done`}</div>
      <div className="mt-1 text-[20px] font-semibold">+${s.cash}{s.bonuses.length > 0 && <span className="text-[13px] font-normal" style={{ color: G2 }}> · {s.bonuses.map((x) => `${x.label} ${x.cash >= 0 ? '+' : '−'}$${Math.abs(x.cash)}`).join(' · ')}</span>}</div>
      {s.words.length > 0 && (
        <div className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1">
          {s.words.map((w) => (
            <span key={w.e.id} className="inline-flex items-baseline gap-1.5">
              <span className="text-white" style={{ fontFamily: HAN, fontSize: 22, fontWeight: 600 }}>{w.e.hz}</span>
              <span className="text-[12px]" style={{ color: G2 }}>{w.e.en}</span>
            </span>
          ))}
        </div>
      )}
      <Keys right={<button className="cursor-pointer text-white font-semibold inline-flex items-center gap-1.5" onClick={() => missions.cont()}><Cap>Enter</Cap> Done</button>} />
    </BriefShell>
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
    <div id="story-notice" data-mission={v.m.id} className="fixed inset-0 z-[60] flex items-center justify-center select-none" style={{ background: 'rgba(4,4,4,0.97)', fontFamily: UI }} role="dialog" aria-modal="true" aria-label="Fiction notice">
      <div className="ms-card w-[min(640px,92vw)] text-white">
        <div className="text-[12px] font-semibold" style={{ color: ACC }}>Before the story · 红乐</div>
        <div className="mt-3 text-[26px] font-semibold leading-tight">{n.title}</div>
        {n.body.map((p, i) => (
          <p key={i} className="mt-3 text-[14.5px] leading-relaxed text-white/85">{p}</p>
        ))}
        <div className="mt-5 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <div className="font-cn text-[19px] font-semibold leading-snug text-white/95">{n.cn}</div>
          <div className="mt-1 text-[12.5px] text-white/60">{n.py}</div>
          <div className="mt-1 text-[11px] text-white/40">Shown, not tested.</div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-4 text-[12.5px]">
          <button className="cursor-pointer text-white/60 hover:text-white inline-flex items-center gap-1.5" onClick={() => missions.quit()}><Cap>Esc</Cap> Not now</button>
          <button
            className="cursor-pointer font-semibold"
            style={{ color: ready ? '#fff' : 'rgba(255,255,255,0.35)' }}
            disabled={!ready}
            onClick={() => missions.cont()}
          >
            <span className="inline-flex items-center gap-1.5"><Cap>Enter</Cap> {ready ? 'I understand · continue' : 'Please read…'}</span>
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

  // Keys (capture phase). Cards that wait (notice, briefing, fail, summary) take Enter/Esc. In play:
  // Enter skips a subtitle (held: fast-forward), 1-3 pick the choice, T/E the one-key action, digits
  // the keypad, L hears the word card or line (audio only ever on the player's own key press).
  const stateRef = useRef({ v });
  stateRef.current = { v };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const cur = stateRef.current.v;
      if (e.metaKey || e.ctrlKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      const h = missions.hud;
      let used = false;
      if (cur) {
        used = true;
        if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
          if (!e.repeat && !(cur.kind === 'notice' && performance.now() - noticeAt < NOTICE_MIN_MS)) missions.cont();
        } else if (e.code === 'Escape') missions.quit();
        else used = !['Tab'].includes(e.code);
      } else if (missions.active) {
        const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'].indexOf(e.code);
        const np = ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad7', 'Numpad8', 'Numpad9', 'Numpad0'].indexOf(e.code);
        const d = n >= 0 ? n : np;
        if (h.keypad && d >= 0) {
          if (!e.repeat) missions.digit(String((d + 1) % 10));
          used = true;
        } else if (h.choice && d >= 0 && d < h.choice.c.options.length) {
          if (!e.repeat) missions.pick(d);
          used = true;
        } else if (h.prompt && e.code === h.prompt.key) {
          if (!e.repeat) missions.press();
          used = true;
        } else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && (h.sub || h.card)) {
          if (e.repeat) missions.ff = true;
          else missions.skip();
          used = true;
        } else if (e.code === 'KeyL' && !e.repeat && (h.card || h.sub)) {
          if (h.card) say(h.card.e.hz, h.card.e.py);
          else if (h.sub?.hz) say(h.sub.hz, h.sub.py);
          used = true;
        } else if (e.code === 'Escape' && !e.repeat && !otherPanelOpen()) {
          // Out in the world mid-mission: Esc leaves it (kindly); not when Esc is closing something else.
          missions.quit();
          used = true;
        }
      }
      if (used) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter') missions.ff = false;
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, []);

  const h = missions.hud;
  const raise = 0;
  return (
    <>
      <style>{CSS}</style>
      <Markers engine={engine} markers={markers} player={player} hidden={hideMarkers || Boolean(v)} />
      {!v && <SubtitleView raise={raise} />}
      {!v && <WordCardView engine={engine} />}
      {!v && h.choice && <ChoiceView />}
      {!v && !h.choice && h.prompt && <PromptView />}
      {!v && !h.choice && h.keypad && <KeypadView />}
      {v?.kind === 'notice' && <NoticeCard v={v} />}
      {v?.kind === 'intro' && <Intro v={v} />}
      {v?.kind === 'fail' && <FailCard v={v} />}
      {v?.kind === 'summary' && <SummaryCard v={v} />}
    </>
  );
};
