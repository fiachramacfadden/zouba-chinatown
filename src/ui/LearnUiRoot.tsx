// Renders the learning UI (src/ui/learnUi.ts): the subtitle, the one word card, up to three hints and
// the rare choice. Mount once in App. Positions are written to the DOM from one rAF loop (no React
// state per frame): project the anchor, spring towards it, clamp to the screen, keep off the player.
import React, { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { GameEngine } from '../game/GameEngine';
import { zipHanPy } from '../learn/pinyin';
import { distFromPlayer, placeCard, playerBox, project, resolveAnchor } from './anchor';
import { choice, hear, hint, learnUiStore, subtitle, wordCard, type HintState } from './learnUi';
import { learnSettings, sawKeyHint, wantKeyHint } from './settings';
import { T, UI_CSS } from './tokens';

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
              <rt style={{ fontFamily: T.ui, fontSize: 13, fontWeight: 600, color: T.acc, letterSpacing: 0, paddingBottom: 2 }}>{rubyPy}</rt>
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
    <div
      id="zb-subtitle"
      data-who={l.who}
      data-hz={l.hz}
      className="zb-ui zb-shadow fixed left-1/2 z-[45] pointer-events-none select-none text-center"
      style={{ bottom: 70, transform: 'translateX(-50%)', width: 'min(900px, 92vw)' }}
    >
      <div key={l.id} className="zb-in">
        {l.who && <div style={{ font: `700 14px ${T.ui}`, color: T.acc, letterSpacing: '0.04em', marginBottom: 6 }}>{l.who}</div>}
        {l.hz ? (
          <>
            <div className="zb-hz" style={{ fontSize: T.size.sub, fontWeight: 500, lineHeight: 1.45 }}>
              <Highlighted hz={l.hz} py={l.py} target={l.opts.target} due={l.opts.due} showPy={s.pinyin} />
            </div>
            {s.pinyin === 'always' && l.py && <div style={{ font: `500 14px ${T.ui}`, color: T.g1, marginTop: 2 }}>{l.py}</div>}
            {s.english && !l.opts.noEnglish && l.en && <div style={{ font: `500 ${T.size.en}px ${T.ui}`, color: T.g1, marginTop: 6 }}>{l.en}</div>}
          </>
        ) : (
          // a line in English (the teacher explaining): one white line
          <div style={{ font: `500 20px ${T.ui}`, lineHeight: 1.4 }}>{l.en}</div>
        )}
        <KeyLegend id="subtitle-skip">
          <div style={{ marginTop: 10, font: `500 12px ${T.ui}`, color: T.g2, display: 'flex', gap: 6, justifyContent: 'center', alignItems: 'center' }}>
            <Key k="Enter" dim /> skip · hold to fast-forward
          </div>
        </KeyLegend>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- word card
const WordCardView: React.FC<{ elRef: React.RefObject<HTMLDivElement | null> }> = ({ elRef }) => {
  const c = wordCard.current();
  if (!c) return null;
  const { item, opts } = c;
  const audioOn = learnSettings.get().audio !== 'off';
  const teaches = opts.word !== false;
  return (
    <div ref={elRef} id="word-card" data-hanzi={item.hz} className="zb-ui fixed left-0 top-0 z-[46] select-none" style={{ willChange: 'transform', opacity: 0 }}>
      <div key={c.id} className="zb-card zb-ptr zb-in" style={{ minWidth: 220, maxWidth: 380 }}>
        {item.ctx && <div style={{ font: `500 12px ${T.ui}`, color: T.g2, marginBottom: 8 }}>{item.ctx}</div>}
        <div className="zb-hz" style={{ fontSize: item.hz.length > 6 ? 34 : T.size.card, fontWeight: 700, lineHeight: 1.1, letterSpacing: '0.02em' }}>
          {item.hz}
        </div>
        {item.py && <div style={{ font: `500 16px ${T.ui}`, color: T.acc, marginTop: 6 }}>{item.py}</div>}
        {item.en && <div style={{ font: `500 ${T.size.en}px ${T.ui}`, color: T.g1, marginTop: 2 }}>{item.en}</div>}
        {item.foot && <div style={{ font: `500 12px ${T.ui}`, color: T.acc, marginTop: 6 }}>{item.foot}</div>}
        {c.expanded && item.more && (
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${T.g3}`, textAlign: 'left' }}>
            {item.more.chars?.map((ch) => (
              <div key={ch.c} style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '2px 0' }}>
                <span className="zb-hz" style={{ fontSize: 20, fontWeight: 700 }}>{ch.c}</span>
                <span style={{ font: `500 13px ${T.ui}`, color: T.g1 }}>{ch.py} · {ch.en}</span>
              </div>
            ))}
            {item.more.example && (
              <div style={{ marginTop: 8 }}>
                <div className="zb-hz" style={{ fontSize: 17 }}>{item.more.example.hz}</div>
                <div style={{ font: `500 12px ${T.ui}`, color: T.g2 }}>{item.more.example.en}</div>
              </div>
            )}
            {item.more.note && <div style={{ marginTop: 8, font: `500 12px ${T.ui}`, color: T.g1, lineHeight: 1.45, whiteSpace: 'pre-line' }}>{item.more.note}</div>}
          </div>
        )}
        {(teaches && audioOn) || opts.actions?.length ? (
          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', marginTop: 14, font: `500 12px ${T.ui}`, color: T.g2, flexWrap: 'wrap' }}>
            {teaches && audioOn && (
              <button className="flex items-center gap-1.5 cursor-pointer hover:text-white" style={{ pointerEvents: 'auto' }} onClick={() => hear(item.hz, item.py)}>
                <Key k="Space" /> Hear it
              </button>
            )}
            {opts.actions?.map((a) => (
              <button
                key={a.code}
                className="flex items-center gap-1.5 cursor-pointer hover:text-white"
                style={{ pointerEvents: 'auto' }}
                onClick={() => {
                  a.run();
                  if (!a.keep) wordCard.hide(c.id);
                }}
              >
                <Key k={a.key} dim /> {a.label}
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
    <div className="zb-fade" style={{ display: 'flex', alignItems: 'center', gap: 6, filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.6))' }}>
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
    <div id="zb-choice" className="zb-ui fixed left-1/2 z-[46] select-none" style={{ bottom: 190, transform: 'translateX(-50%)' }}>
      <div key={c.id} className="zb-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        {c.prompt && (
          <div className="zb-shadow" style={{ font: `600 19px ${T.ui}`, color: T.w, letterSpacing: 0.1 }}>
            {c.prompt.split(/([\u3400-\u9fff]+)/).map((part, i) => (/[\u3400-\u9fff]/.test(part) ? <span key={i} className="zb-hz" style={{ fontSize: 24, fontWeight: 700 }}>{part}</span> : <span key={i}>{part}</span>))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 10 }}>
          {c.options.map((o, i) => (
            <button
              key={i}
              onClick={() => choice.pick(i)}
              className="zb-card cursor-pointer"
              style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}
            >
              <Key k={String(i + 1)} />
              <span>
                {o.hz && <span className="zb-hz" style={{ fontSize: 20, fontWeight: 700, display: 'block' }}>{o.hz}</span>}
                <span style={{ font: `500 13px ${T.ui}`, color: o.hz ? T.g1 : T.w }}>{o.label}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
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
            e.stopPropagation();
            choice.pick(i);
          }
          return;
        }
        if (e.code === 'Escape') {
          e.stopPropagation();
          choice.pick(-1);
          return;
        }
      }
      const c = wordCard.current();
      if (c) {
        if (e.code === 'Space' && c.opts.word !== false) {
          e.preventDefault();
          e.stopPropagation();
          if (!e.repeat) hear(c.item.hz, c.item.py);
          return;
        }
        const act = c.opts.actions?.find((a) => a.code === e.code);
        if (act && !e.repeat) {
          e.preventDefault();
          e.stopPropagation();
          act.run();
          if (!act.keep) wordCard.hide(c.id);
          return;
        }
        if ((c.opts.closeCodes ?? ['Escape', 'KeyQ']).includes(e.code) && !e.repeat) {
          e.stopPropagation();
          wordCard.hide(c.id);
          return;
        }
      }
      const l = subtitle.current();
      const isSkip = e.code === 'Enter' || e.code === 'NumpadEnter' || (e.code === 'Space' && !driving() && !c);
      if (l && isSkip) {
        e.preventDefault();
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
          const pl = placeCard(sp.x, sp.y, w, h, W, H, T.edge, avoid, own);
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
            inner.classList.toggle('zb-ptr', !side);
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
      for (const o of list) {
        if (c || driving || shown >= 3) break;
        const sp = project(engine, o.wp!);
        if (!sp.visible || sp.x < T.edge || sp.x > W - T.edge || sp.y < T.edge) continue;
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
      <style>{UI_CSS}</style>
      {hint.list().map((h) => (
        <HintGlyph key={h.id} h={h} setRef={setHintRef} />
      ))}
      <WordCardView elRef={cardRef} />
      <ChoiceView />
      <SubtitleView />
    </>
  );
};
