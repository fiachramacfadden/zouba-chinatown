import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GameEngine } from '../../game/GameEngine';
import { X } from 'lucide-react';
import { missions, type Summary, type View } from '../../missions/runner';
import { learnBus } from '../../learn/bus';
import { IconButton, K, Keypad, Pill, Row } from '../../ui/kit';
import { listen } from '../../services/geminiClient';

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

// Styles: src/ui/ui.css (shared) and src/ui/ui-lessons.css (.ms-*: markers, briefing, keypad, notice).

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

// ---------------------------------------------------------------- the look (src/ui/ui.css)
// Subtitles, word cards, the choice and the one-key prompts are the shared learning UI (src/ui/learnUi.ts,
// rendered by LearnUiRoot); this layer only adds the mission briefing, fail and summary cards and the keypad.
/** the cards sit bottom-centre, above the subtitle band */
const SUB_BOTTOM = 150;
const gloss = (en: string) => en.split(/[;(]/)[0].trim();

const KeypadView: React.FC = () => {
  const k = missions.hud.keypad;
  if (!k) return null;
  return (
    <div id="mission-keypad" className="zb-dock" style={{ bottom: `calc(${SUB_BOTTOM + 96}px + var(--zb-safe-b))`, pointerEvents: 'none' }}>
      <Keypad len={k.len} typed={k.typed} />
      <K>0–9</K>
    </div>
  );
};

// ---------------------------------------------------------------- briefing, fail, summary (the only cards that wait for you)
const BriefShell: React.FC<{ children: React.ReactNode; id: string; data?: Record<string, string> }> = ({ children, id, data }) => (
  <div
    id="mission-card"
    data-view={id}
    {...Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]))}
    className="zb-dock"
    style={{ bottom: `calc(${SUB_BOTTOM - 8}px + var(--zb-safe-b))`, maxWidth: 'min(560px, calc(100vw - 24px))' }}
    role="dialog"
    aria-label="Mission"
  >
    {children}
  </div>
);

/** The continue pill (Enter) and the quiet way out (Esc). */
const Go: React.FC<{ hz?: string; py?: string; label: string; disabled?: boolean }> = ({ hz = '好', py = 'hǎo', label, disabled }) => (
  <Pill k="↵" hz={hz} py={py} tone="acc" aria-label={label} disabled={disabled} state={disabled ? 'off' : undefined} onClick={() => missions.cont()} />
);
const Leave: React.FC<{ label: string }> = ({ label }) => (
  <IconButton label={`${label} (Esc)`} quiet small i={1} onClick={() => missions.quit()} style={{ alignSelf: 'center' }}>
    <X size={18} strokeWidth={1.75} />
  </IconButton>
);

const Intro: React.FC<{ v: Extract<View, { kind: 'intro' }> }> = ({ v }) => {
  const m = v.m;
  return (
    <BriefShell id="intro" data={{ mission: m.id }}>
      <div className="ms-brief">
        <div className="ms-brief-label">
          <span className="zb-hz" lang="zh-Hans">{m.story ? '红乐' : m.cn}</span> {m.story ? `Chapter ${m.story}` : m.title}
        </div>
        <div className="ms-brief-main" data-words="brief">{m.blurb}</div>
        {/* the one to three things you will pick up on the way: the hanzi only, no sentence around them */}
        {v.words.length > 0 && (
          <div className="ms-brief-words">
            {v.words.slice(0, 3).map((w) => (
              <span key={w.id} className="zb-hz" lang="zh-Hans">{w.hz}</span>
            ))}
          </div>
        )}
      </div>
      <Row>
        <Go label="Start" />
        <Leave label="Not now" />
      </Row>
    </BriefShell>
  );
};

const FailCard: React.FC<{ v: Extract<View, { kind: 'fail' }> }> = ({ v }) => (
  <BriefShell id="fail" data={{ mission: v.m.id }}>
    <div className="ms-brief">
      <div className="ms-brief-label">
        <span className="zb-hz" lang="zh-Hans">没关系</span> no worries
      </div>
      <div className="ms-brief-main" data-words="brief">{v.reason}</div>
    </div>
    <Row>
      <Go hz="再来" py="zài lái" label="Try again" />
      <Leave label="Leave it" />
    </Row>
  </BriefShell>
);

/**
 * The end of a mission is a moment, not a report: the money, large, straight on the world; the two
 * or three phrases you used (tap one to hear it); one key to go on.
 */
const SummaryCard: React.FC<{ v: Extract<View, { kind: 'summary' }> }> = ({ v }) => {
  const s: Summary = v.s;
  const bonus = s.bonuses.filter((x) => x.cash !== 0).slice(0, 2);
  return (
    <BriefShell id="summary" data={{ mission: v.m.id }}>
      <div className="ms-done" data-words="summary">
        <div className="ms-done-name zb-halo">
          <span className="zb-hz" lang="zh-Hans">{v.m.story ? '红乐' : v.m.cn}</span>
          {v.m.story ? <span> Chapter {v.m.story}</span> : null}
        </div>
        <div className="ms-done-cash zb-num zb-halo">+${s.cash}</div>
        {bonus.length > 0 && (
          <div className="ms-done-bonus zb-num zb-halo">
            {bonus.map((x) => `${x.label} ${x.cash >= 0 ? '+' : '−'}$${Math.abs(x.cash)}`).join(' · ')}
          </div>
        )}
        {s.words.length > 0 && (
          <div className="zb-row ms-done-words">
            {s.words.slice(0, 3).map((w, i) => (
              <button key={w.e.id} type="button" className="zb-chip" style={{ ['--i' as string]: i + 1 }} onClick={() => listen(w.e.hz, w.e.py).catch(() => undefined)} title={`${w.e.py} · listen`}>
                <span className="zb-hz" lang="zh-Hans">{w.e.hz}</span>
                <span className="zb-en">{gloss(w.e.en)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <Row>
        <Go label="Done" />
      </Row>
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

  // Keys (capture phase). Cards that wait (notice, briefing, fail, summary) take Enter/Esc. In play the
  // shared UI owns Enter (skip / hold to fast-forward), the choice numbers and the prompt keys; this
  // layer only takes the keypad digits and Esc (leave the mission).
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
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, []);

  const h = missions.hud;
  return (
    <>
      <Markers engine={engine} markers={markers} player={player} hidden={hideMarkers || Boolean(v)} />
      {!v && h.keypad && <KeypadView />}
      {v?.kind === 'notice' && <NoticeCard v={v} />}
      {v?.kind === 'intro' && <Intro v={v} />}
      {v?.kind === 'fail' && <FailCard v={v} />}
      {v?.kind === 'summary' && <SummaryCard v={v} />}
    </>
  );
};
