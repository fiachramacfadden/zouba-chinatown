// Renders the learning UI (src/ui/learnUi.ts): the subtitle, the one word card, up to three hints and
// the rare choice. Mount once in App. Positions are written to the DOM from one rAF loop (no React
// state per frame): project the anchor, spring towards it, clamp to the screen, keep off the player.
import React, { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { GameEngine } from '../game/GameEngine';
import { zipHanPy } from '../learn/pinyin';
import { distFromPlayer, placeCard, placeClear, playerBox, project, resolveAnchor } from './anchor';
import { choice, hear, hint, learnUiStore, subtitle, wordCard, type HintState } from './learnUi';
import { learnSettings, sawKeyHint, wantKeyHint } from './settings';
import { T } from './tokens';
import { K, Pill, Row } from './kit';
import { Volume2 } from 'lucide-react';

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
};

export const Key: React.FC<{ k: string; dim?: boolean }> = ({ k, dim }) => <span className={`zb-key${dim ? ' zb-key-dim' : ''}`}>{k}</span>;

/** A key legend that shows the first two times it is relevant (or always, per settings). */
export const KeyLegend: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => {
  const show = useRef(wantKeyHint(id));
  useEffect(() => {
    if (show.current) sawKeyHint(id);
  }, [id]);
  return show.current ? <>{children}</> : null;
};

// ---------------------------------------------------------------- subtitle text with highlights
function Highlighted({ hz, py, target = [], due = [], showPy }: { hz: string; py: string; target?: string[]; due?: string[]; showPy: 'target' | 'always' | 'never' }) {
  const zip = zipHanPy(hz, py);
  const mark: (0 | 1 | 2)[] = zip.map(() => 0);
  const paint = (subs: string[], v: 1 | 2) =>
    subs.forEach((s) => {
      if (!s) return;
      let from = 0;
      const chars = [...hz];
      for (;;) {
        const i = hz.indexOf(s, from);
        if (i < 0) break;
        const start = [...hz.slice(0, i)].length;
        for (let k = start; k < start + [...s].length && k < chars.length; k++) if (mark[k] === 0 || v === 1) mark[k] = v;
        from = i + s.length;
      }
    });
  paint(due, 2);
  paint(target, 1);
  // group runs of the same mark
  const runs: { m: 0 | 1 | 2; cs: typeof zip }[] = [];
  zip.forEach((z, i) => {
    const last = runs[runs.length - 1];
    if (last && last.m === mark[i]) last.cs.push(z);
    else runs.push({ m: mark[i], cs: [z] });
  });
  return (
    <>
      {runs.map((r, i) => {
        const text = r.cs.map((z) => z.c).join('');
        const rubyPy = r.cs.map((z) => z.s?.text).filter(Boolean).join(' ');
        if (r.m === 1 && showPy !== 'never' && rubyPy)
          return (
            <ruby key={i} className="zb-u" data-target={text}>
              {text}
              <rt>{rubyPy}</rt>
            </ruby>
          );
        return (
          <span key={i} className={r.m === 1 ? 'zb-u' : r.m === 2 ? 'zb-u-thin' : undefined} data-target={r.m === 1 ? text : undefined}>
            {text}
          </span>
        );
      })}
    </>
  );
}

const SubtitleView: React.FC = () => {
  const l = subtitle.current();
  const s = learnSettings.get();
  if (!l) return null;
  return (
    <div id="zb-subtitle" data-who={l.who} data-hz={l.hz} className="zb-sub">
      <div key={l.id} className="zb-in">
        {l.who && <div className="zb-sub-who">{l.who}</div>}
        {l.hz ? (
          <>
            <div className="zb-sub-hz" lang="zh-Hans">
              <Highlighted hz={l.hz} py={l.py} target={l.opts.target} due={l.opts.due} showPy={s.pinyin} />
            </div>
            {s.pinyin === 'always' && l.py && <div className="zb-sub-py">{l.py}</div>}
            {s.english && !l.opts.noEnglish && l.en && <div className="zb-sub-en">{l.en}</div>}
          </>
        ) : (
          // a line in English (the teacher explaining): one white line
          <div className="zb-sub-plain">{l.en}</div>
        )}
        {/* the skip key, the first two times only */}
        <KeyLegend id="subtitle-skip">
          <div style={{ marginTop: 8 }}>
            <K>↵</K>
          </div>
        </KeyLegend>
      </div>
    </div>
  );
};

/** On-screen boxes of the action prompts (what E, F or G does here): hints keep off them. */
function promptRects() {
  const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
  document.querySelectorAll('#context-bubble, #vehicle-prompt, #hud-head-prompt').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') out.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
  });
  return out;
}

/** On-screen boxes of HUD pieces a docked card must not sit on. */
const HUD_AVOID = '#class-hud, #hud-notify, #hud-top-right, #hud-cash, #hud-map, #hud-corner';
function hudRects() {
  const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
  document.querySelectorAll(HUD_AVOID).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) out.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
  });
  return out;
}

// ---------------------------------------------------------------- word card
const WordCardView: React.FC<{ elRef: React.RefObject<HTMLDivElement | null> }> = ({ elRef }) => {
  const c = wordCard.current();
  if (!c) return null;
  const { item, opts } = c;
  const audioOn = learnSettings.get().audio !== 'off';
  const teaches = opts.word !== false;
  const n = [...item.hz].length;
  return (
    <div ref={elRef} id="word-card" data-hanzi={item.hz} className="zb-anchor" style={{ pointerEvents: 'auto' }}>
      <div key={c.id} className="zb-bubble" data-tail="down" style={{ minWidth: 150, padding: '12px 20px 14px' }}>
        {item.ctx && (c.expanded || !teaches) && !opts.actions?.some((x) => x.label === item.ctx) && <span className="zb-bubble-ctx">{item.ctx}</span>}
        <span
          className="zb-bubble-hz"
          lang="zh-Hans"
          data-size={n <= 4 ? 'word' : n > 12 ? 'long' : undefined}
          style={teaches && audioOn ? { cursor: 'pointer' } : undefined}
          onClick={teaches && audioOn ? () => hear(item.hz, item.py) : undefined}
        >
          {item.hz}
        </span>
        {item.py && <span className="zb-bubble-py">{item.py}</span>}
        {item.en && <span className="zb-bubble-en" style={{ color: 'var(--zb-text-2)' }}>{item.en}</span>}
        {item.foot && <span className="zb-bubble-foot">{item.foot}</span>}
        {c.expanded && item.more && (
          <div className="zb-bubble-more">
            {item.more.chars?.map((ch) => (
              <div key={ch.c} style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
                <span className="zb-hz" lang="zh-Hans">{ch.c}</span>
                <span>{ch.py} {ch.en}</span>
              </div>
            ))}
            {item.more.example && (
              <div style={{ marginTop: 6 }}>
                <div className="zb-hz" lang="zh-Hans">{item.more.example.hz}</div>
                <div>{item.more.example.en}</div>
              </div>
            )}
            {item.more.note && <div style={{ marginTop: 6, whiteSpace: 'pre-line' }}>{item.more.note}</div>}
          </div>
        )}
        {(teaches && audioOn) || opts.actions?.length ? (
          <div className="zb-bubble-acts">
            {teaches && audioOn && (
              <button type="button" className="zb-act" aria-label="Hear it (Space)" title="Hear it" onClick={() => hear(item.hz, item.py)}>
                <K>Space</K>
                <Volume2 size={15} strokeWidth={1.75} />
              </button>
            )}
            {opts.actions?.map((a) => (
              <button
                key={a.code}
                type="button"
                className="zb-act"
                onClick={() => {
                  a.run();
                  if (!a.keep) wordCard.hide(c.id);
                }}
              >
                <K>{a.key}</K> {a.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- hints
const HintGlyph: React.FC<{ h: HintState; setRef: (id: string, el: HTMLDivElement | null) => void }> = ({ h, setRef }) => (
  <div ref={(el) => setRef(h.id, el)} data-hint={h.id} data-label={h.label ?? ''} className="zb-hint fixed left-0 top-0 z-[44] pointer-events-none select-none" style={{ opacity: 0, willChange: 'transform' }}>
    <div className="zb-fade" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div className="zb-glyph">
        <i />
      </div>
      <span className="zb-hint-key zb-key" style={{ display: 'none' }}>
        {h.key ?? 'Q'}
      </span>
    </div>
  </div>
);

// ---------------------------------------------------------------- choice
const ChoiceView: React.FC = () => {
  const c = choice.current();
  if (!c) return null;
  return (
    // over the subtitle when a line is up; otherwise down on the docks' baseline, off the player's body
    <div id="zb-choice" className="zb-dock" style={{ bottom: `calc(${subtitle.current() ? 168 : 26}px + var(--zb-safe-b))`, transition: 'bottom var(--zb-in) var(--zb-ease)' }}>
      {c.prompt && (
        <div key={c.id} className="zb-note zb-choice-prompt">
          {c.prompt.split(/([\u3400-\u9fff]+)/).map((part, i) => (/[\u3400-\u9fff]/.test(part) ? <span key={i} className="zb-hz" lang="zh-Hans" style={{ fontSize: 22 }}>{part}</span> : <span key={i}>{part}</span>))}
        </div>
      )}
      <Row>
        {c.options.map((o, i) => (
          <Pill key={`${c.id}-${i}`} k={String(i + 1)} hz={o.hz} py={o.py} en={o.label} i={i} onClick={() => choice.pick(i)} />
        ))}
      </Row>
    </div>
  );
};

// ---------------------------------------------------------------- root
export const LearnUiRoot: React.FC<{ engine: GameEngine | null }> = ({ engine }) => {
  useSyncExternalStore(learnUiStore.subscribe, learnUiStore.version);
  useSyncExternalStore(learnSettings.subscribe, () => JSON.stringify(learnSettings.get()));
  const cardRef = useRef<HTMLDivElement | null>(null);
  const hintEls = useRef(new Map<string, HTMLDivElement>());
  const spring = useRef<{ id: string; x: number; y: number; vx: number; vy: number } | null>(null);
  const setHintRef = (id: string, el: HTMLDivElement | null) => {
    if (el) hintEls.current.set(id, el);
    else hintEls.current.delete(id);
  };

  // Keys: skip / fast-forward lines; hear / act / close the card; pick a choice.
  useLayoutEffect(() => {
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    let skipKey: string | null = null;
    const driving = () => Boolean(engine?.learnWorld().driving);
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey) return;
      const ch = choice.current();
      if (ch) {
        if (/^Digit[1-9]$/.test(e.code)) {
          const i = Number(e.code.slice(5)) - 1;
          if (i < ch.options.length) {
            e.preventDefault();
            e.stopImmediatePropagation();
            choice.pick(i);
          }
          return;
        }
        if (e.code === 'Escape') {
          e.stopImmediatePropagation();
          choice.pick(-1);
          return;
        }
      }
      const c = wordCard.current();
      if (c) {
        if (e.code === 'Space' && c.opts.word !== false) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!e.repeat) hear(c.item.hz, c.item.py);
          return;
        }
        const act = c.opts.actions?.find((a) => a.code === e.code);
        if (act && !e.repeat) {
          e.preventDefault();
          e.stopImmediatePropagation();
          act.run();
          if (!act.keep) wordCard.hide(c.id);
          return;
        }
        if ((c.opts.closeCodes ?? ['Escape', 'KeyQ']).includes(e.code) && !e.repeat) {
          e.stopImmediatePropagation();
          wordCard.hide(c.id);
          return;
        }
      }
      const l = subtitle.current();
      const isSkip = e.code === 'Enter' || e.code === 'NumpadEnter' || (e.code === 'Space' && !driving() && !c);
      if (l && isSkip) {
        e.preventDefault();
        // a card that is waiting on Enter (a lesson, a briefing) still gets it: only bubbling stops here
        e.stopPropagation();
        if (e.repeat) return;
        skipKey = e.code;
        subtitle.skip();
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => subtitle.fastForward(true), 350);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (skipKey && e.code === skipKey) {
        skipKey = null;
        clearTimeout(holdTimer);
        subtitle.fastForward(false);
      }
    };
    // Capture phase: a line or card on screen gets its keys before the older layers do.
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      clearTimeout(holdTimer);
    };
  }, [engine]);

  // Positions, every frame.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!engine) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const pb = playerBox(engine);
      const c = wordCard.current();
      // ---- the word card
      const el = cardRef.current;
      if (c && el) {
        const wp = resolveAnchor(engine, c.anchor);
        if (wp && distFromPlayer(engine, wp) > (c.opts.maxDist ?? 14)) {
          wordCard.hide(c.id);
        } else if (wp) {
          const sp = project(engine, wp);
          const w = el.offsetWidth;
          const h = el.offsetHeight;
          // centred above the head, never over a face: beside the head when above won't fit
          const faces = engine.learnFacesOnScreen();
          let own: { x0: number; y0: number; x1: number; y1: number } | null = null;
          if (('person' in c.anchor || 'spot' in c.anchor) && faces.length) {
            let best = Infinity;
            for (const f of faces) {
              const dd = Math.hypot((f.x0 + f.x1) / 2 - sp.x, f.y0 - sp.y);
              if (dd < best && dd < Math.max(80, (f.y1 - f.y0) * 1.5)) { best = dd; own = f; }
            }
          }
          const avoid = pb ? [...faces, pb] : faces;
          // something the card must leave readable (the class whiteboard): dock beside it, not above the anchor
          const keep = c.opts.keepClear?.().map((q) => project(engine, q));
          const clear = keep && keep.length && keep.every((q) => q.visible)
            ? { x0: Math.min(...keep.map((q) => q.x)), y0: Math.min(...keep.map((q) => q.y)), x1: Math.max(...keep.map((q) => q.x)), y1: Math.max(...keep.map((q) => q.y)) }
            : null;
          // docked cards also keep off the HUD that shares the top of the screen (the class bar, notices)
          const hudBoxes = clear ? hudRects() : [];
          const pl = clear ? placeClear(clear, w, h, W, H, T.edge, [...avoid, ...hudBoxes]) : placeCard(sp.x, sp.y, w, h, W, H, T.edge, avoid, own);
          const left = pl.left;
          const top = pl.top;
          const side = pl.side;
          // spring (critically damped), snapping on a new card
          const s = spring.current;
          if (!s || s.id !== c.id) spring.current = { id: c.id, x: left, y: top, vx: 0, vy: 0 };
          else {
            const k = 18;
            const ax = k * k * (left - s.x) - 2 * k * s.vx;
            const ay = k * k * (top - s.y) - 2 * k * s.vy;
            s.vx += ax * dt;
            s.vy += ay * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
          }
          const p = spring.current!;
          el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
          el.style.opacity = sp.visible ? '1' : '0';
          const inner = el.firstElementChild as HTMLElement | null;
          if (inner) {
            if (side) delete inner.dataset.tail;
            else inner.dataset.tail = 'down';
            inner.style.setProperty('--ptr-x', `${Math.max(18, Math.min(w - 18, sp.x - p.x)).toFixed(0)}px`);
          }
          el.dataset.anchorXy = `${sp.x.toFixed(0)},${sp.y.toFixed(0)}`;
        } else el.style.opacity = '0';
      } else spring.current = null;
      // ---- hints: at most three, nearest first; none while a card is open or while driving
      const driving = Boolean(engine.learnWorld().driving);
      const list = hint
        .list()
        .map((h) => {
          const wp = resolveAnchor(engine, h.anchor);
          return { h, wp, d: wp ? distFromPlayer(engine, wp) : Infinity };
        })
        .filter((o) => o.wp && o.d < 30)
        .sort((a, b) => a.d - b.d);
      let shown = 0;
      const on = new Set<string>();
      // an action prompt on screen (E Talk, F Get in…) owns its patch: a hint never sits on its text
      const prompts = list.length && !c && !driving ? promptRects() : [];
      for (const o of list) {
        if (c || driving || shown >= 3) break;
        const sp = project(engine, o.wp!);
        if (!sp.visible || sp.x < T.edge || sp.x > W - T.edge || sp.y < T.edge) continue;
        if (prompts.some((b) => sp.x > b.x0 - 30 && sp.x < b.x1 + 12 && sp.y > b.y0 - 8 && sp.y < b.y1 + 30)) continue;
        const el2 = hintEls.current.get(o.h.id);
        if (!el2) continue;
        on.add(o.h.id);
        shown++;
        el2.style.transform = `translate(${(sp.x - 9).toFixed(1)}px, ${(sp.y - 22).toFixed(1)}px)`;
        el2.style.opacity = '1';
        const key = el2.querySelector('.zb-hint-key') as HTMLElement | null;
        if (key) key.style.display = o.d <= (o.h.near ?? 4) ? 'inline-grid' : 'none';
        el2.dataset.near = o.d <= (o.h.near ?? 4) ? '1' : '0';
        el2.dataset.anchorXy = `${sp.x.toFixed(0)},${sp.y.toFixed(0)}`;
      }
      hintEls.current.forEach((e2, id) => {
        if (!on.has(id)) e2.style.opacity = '0';
        e2.dataset.shown = on.has(id) ? '1' : '0';
      });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  return (
    <>
      {hint.list().map((h) => (
        <HintGlyph key={h.id} h={h} setRef={setHintRef} />
      ))}
      <WordCardView elRef={cardRef} />
      <ChoiceView />
      <SubtitleView />
    </>
  );
};
