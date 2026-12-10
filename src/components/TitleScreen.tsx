// Title + loading screen (styles: src/ui/ui-menus.css, .zbt-*). Sits over the live engine (which keeps initialising underneath),
// shows loading progress (including the Google 3D Tiles around the camera when a Maps key is set), rotates Mandarin tips, then waits for ENTER / click.
// That gesture unlocks WebAudio (ambience, engine sounds, TTS) and asks for the mic up front.
//
// Automation: ?skipTitle skips it, window.__skipTitle() dismisses it, and headless browsers
// (navigator.webdriver) skip it too unless the URL has ?title, so existing screenshot scripts
// keep seeing gameplay.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { openCredits } from '../ui/credits';
import { ambientAudio } from '../game/ambientAudio';

type Tip = { hanzi: string; pinyin: string; english: string };

const TIPS: Tip[] = [
  { hanzi: '走', pinyin: 'zǒu', english: 'walk; go. Your teacher, 黄老师, teaches it in the first minute.' },
  { hanzi: '说', pinyin: 'shuō', english: 'speak. Saying words aloud is optional: hold T on a word card to try.' },
  { hanzi: '握手', pinyin: 'wòshǒu', english: 'shake hands. Press H next to someone.' },
  { hanzi: '徽章', pinyin: 'huīzhāng', english: 'badges. Press B to see every word you have earned.' },
  { hanzi: '跑', pinyin: 'pǎo', english: 'run. Hold SHIFT.' },
  { hanzi: '车', pinyin: 'chē', english: 'car. Press F beside one to get in.' },
  { hanzi: '好吃', pinyin: 'hǎochī', english: 'delicious. Maxwell Food Centre is just across the road.' },
  { hanzi: '谢谢', pinyin: 'xièxie', english: 'thank you. Hawkers love to hear it.' },
  { hanzi: '庙', pinyin: 'miào', english: 'temple. The Buddha Tooth Relic Temple is up South Bridge Road.' },
  { hanzi: '声音', pinyin: 'shēngyīn', english: 'sound. Press M to mute the street ambience.' },
  { hanzi: '晚上', pinyin: 'wǎnshang', english: 'evening. Press N to switch day and night, V to change camera.' },
];

const TIMEOUT_MS = 25000; // never block longer than this
const ESCAPE_AFTER_MS = 5000;
const TILES_ENOUGH = 250; // "Start anyway" appears after this

type Phase = 'loading' | 'ready' | 'leaving' | 'gone';

function shouldAutoSkip() {
  const q = new URLSearchParams(window.location.search);
  if (q.has('skipTitle')) return true;
  if (q.has('title')) return false;
  return Boolean(navigator.webdriver);
}

/** Reads loading state from the engine (window.__zb). */
function readEngine(elapsed: number) {
  const zb = (window as any).__zb;
  if (!zb) return { frac: 0.04, ready: false, label: 'Starting the engine' };
  // Real readiness: city art, people, cars, the Google tiles around the camera, GPU warm-up.
  if (typeof zb.getLoadState === 'function') {
    const st = zb.getLoadState();
    return { frac: st.progress as number, ready: Boolean(st.ready), label: st.label as string };
  }
  const tiles = zb.tiles;
  if (!tiles) {
    // Maps key fetch still in flight, or no key at all (then the procedural city is all there is).
    if (elapsed > 4000) return { frac: 1, ready: true, label: 'City ready' };
    return { frac: 0.12, ready: false, label: 'Contacting Google 3D Tiles' };
  }
  const s = tiles.stats ?? {};
  const pending = (s.queued ?? 0) + (s.downloading ?? 0) + (s.parsing ?? 0);
  const loaded = s.loaded ?? 0;
  // The far-field queue runs into the thousands and drains slowly, so judge "ready" by how much
  // of the near city is in: ~250 tiles covers the start street, or the renderer going idle.
  const idle = Boolean(zb.tilesLoadedFlag) && pending === 0 && loaded >= 12;
  const enough = loaded >= TILES_ENOUGH && elapsed > 6000;
  const frac = idle ? 1 : 0.15 + 0.85 * Math.min(1, loaded / TILES_ENOUGH);
  const ready = idle || enough;
  const label = loaded > 0 ? `Streaming 3D Chinatown · ${loaded} tiles` : 'Requesting city tiles';
  return { frac, ready, label };
}

// ---------------------------------------------------------------- component

export function TitleScreen({ onStart }: { onStart?: () => void }) {
  const [phase, setPhase] = useState<Phase>(() => {
    const skip = shouldAutoSkip();
    // Set before the engine's first frame: nothing is drawn behind the curtain while loading.
    (window as any).__zbHoldRender = !skip;
    return skip ? 'gone' : 'loading';
  });
  // Carry on from the first-paint bar in index.html (it creeps to 6% over 3 s).
  const [progress, setProgress] = useState(() => Math.min(0.06, (performance.now() / 3000) * 0.06));
  const [loadError, setLoadError] = useState('');
  const [label, setLabel] = useState('Starting the engine');
  const [tipIdx, setTipIdx] = useState(0);
  const [tipShown, setTipShown] = useState(true);
  const [showEscape, setShowEscape] = useState(false);
  const [reveal, setReveal] = useState(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const dismiss = useCallback(
    (withGesture: boolean) => {
      if (phaseRef.current === 'leaving' || phaseRef.current === 'gone') return;
      if (withGesture) {
        // Inside the user gesture: unlock every audio path. The mic is NOT requested here: speaking
        // is optional, so the browser asks only the first time the player chooses to say something.
        ambientAudio.start();
        const engCtx = (window as any).__zb?.audioCtx as AudioContext | undefined;
        engCtx?.resume?.().catch(() => undefined);
      }
      setPhase(withGesture ? 'leaving' : 'gone');
      onStart?.();
    },
    [onStart]
  );

  // Test hook
  useEffect(() => {
    (window as any).__skipTitle = () => {
      if (phaseRef.current === 'gone') return 'already gone';
      const zb = (window as any).__zb;
      if (zb) zb.attractStart = null;
      setPhase('gone');
      onStart?.();
      return 'skipped';
    };
  }, [onStart]);

  // The lesson layer starts the teacher's opening only once the title is gone.
  useEffect(() => {
    if (phase === 'gone' && !(window as any).__zbTitleGone) {
      (window as any).__zbTitleGone = true;
      (window as any).__zbTitleGoneAt = performance.now();
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const t = setTimeout(() => setPhase('gone'), 900);
    return () => clearTimeout(t);
  }, [phase]);

  // Backdrop is the live game: it stays behind the curtain (and the engine skips drawing it, see
  // __zbHoldRender) until the street is built and the GPU warmed up, so a half-built city is never
  // shown; then it fades in and the camera drifts slowly around the spawn point (skipped with
  // reduced motion).
  useEffect(() => {
    if (phase === 'leaving' || phase === 'gone') {
      const zb = (window as any).__zb;
      if (zb) zb.attractStart = null;
      (window as any).__zbHoldRender = false;
      return;
    }
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t0 = performance.now();
    const id = setInterval(() => {
      const zb = (window as any).__zb;
      if (zb && !still && zb.attractStart == null) zb.attractStart = performance.now();
      const warm = Boolean(zb?.getLoadState?.().marks?.warm);
      if ((zb && warm) || phase === 'ready' || performance.now() - t0 > TIMEOUT_MS) {
        (window as any).__zbHoldRender = false;
        setReveal(true);
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase]);

  // Progress polling
  useEffect(() => {
    if (phase !== 'loading') return;
    const t0 = performance.now();
    let shown = Math.min(0.06, (performance.now() / 3000) * 0.06);
    let readySince = 0;
    let lastLabel = '';
    let labelSince = performance.now();
    let stallReported = false;
    const id = setInterval(() => {
      const elapsed = performance.now() - t0;
      const eng = readEngine(elapsed);
      // Timed fallback keeps the bar moving even when the tiles report nothing.
      const timed = 0.5 * (1 - Math.exp(-elapsed / 8000));
      const target = Math.min(0.98, Math.max(eng.frac, timed));
      shown = Math.max(shown, shown + (target - shown) * 0.25);
      if (eng.ready && elapsed > 2500) readySince ||= performance.now();
      else readySince = 0;
      const settled = readySince && performance.now() - readySince > 300;
      if (settled || elapsed > TIMEOUT_MS) {
        setProgress(1);
        setLabel(settled ? 'Chinatown is ready' : 'Still streaming, good enough to play');
        setPhase('ready');
        return;
      }
      setProgress(shown);
      setLabel(eng.label);
      if (elapsed > ESCAPE_AFTER_MS) setShowEscape(true);
      // Same stage for 40 s: report it once (with the boot timeline) and offer a reload.
      if (eng.label !== lastLabel) {
        lastLabel = eng.label;
        labelSince = performance.now();
      } else if (!stallReported && performance.now() - labelSince > 40000) {
        stallReported = true;
        (window as any).__zbReport?.('stall', 'loader stuck', '', eng.label);
      }
      const errs: string[] = (window as any).__zbErrors || [];
      if (errs.length && elapsed > 8000) setLoadError(errs[0]);
    }, 200);
    return () => clearInterval(id);
  }, [phase]);

  // Tip rotation with a short crossfade
  useEffect(() => {
    if (phase === 'gone') return;
    const id = setInterval(() => {
      setTipShown(false);
      setTimeout(() => {
        setTipIdx((i) => (i + 1) % TIPS.length);
        setTipShown(true);
      }, 350);
    }, 4800);
    return () => clearInterval(id);
  }, [phase === 'gone']);

  // Swallow keys while visible so the game underneath doesn't react; ENTER starts when ready.
  useEffect(() => {
    if (phase === 'gone') return;
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current === 'gone') return;
      e.stopImmediatePropagation();
      if (e.code === 'Space' || e.code === 'Enter') e.preventDefault();
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && phaseRef.current === 'ready') dismiss(true);
    };
    const onUp = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'gone') e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onUp, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onUp, true);
    };
  }, [phase === 'gone', dismiss]);

  if (phase === 'gone') return null;
  const tip = TIPS[tipIdx];
  const ready = phase === 'ready';

  return (
    <div
      className={`zbt-root ${phase === 'leaving' ? 'zbt-leaving' : ''}`}
      onClick={() => ready && dismiss(true)}
      role="dialog"
      aria-label="ZǒuBa title screen"
    >
      <div className={`zbt-curtain ${reveal ? 'zbt-curtain-off' : ''}`} />
      <div className="zbt-shade" />
      <button type="button" className="zbt-out zbt-credits" onClick={(e) => { e.stopPropagation(); openCredits(); }}>
        Credits
      </button>

      <div className="zbt-main">
        <h1 className="zbt-word">
          ZǒuBa <span lang="zh">走吧</span>
        </h1>
        <p className="zbt-tag">
          <span>Mandarin, one street at a time.</span> <span>Chinatown, Singapore.</span>
        </p>

        {ready ? (
          <button className="zbt-press" data-testid="title-start" aria-label="Start" onClick={(e) => { e.stopPropagation(); dismiss(true); }}>
            <span className="zb-k">↵</span>
            <span className="zb-hz" lang="zh-Hans">走吧</span>
            <span>Start</span>
          </button>
        ) : (
          <div className="zbt-load">
            <div className="zbt-bar" data-busy="" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label={label}>
              <div className="zbt-fill" style={{ transform: `scaleX(${progress.toFixed(3)})` }} />
            </div>
            <div className="zbt-load-row">
              <span>{label}</span>
              <span className="zbt-pct">{Math.round(progress * 100)}%</span>
            </div>
            {/* slow, or something failed to load: one quiet row (the detail is in the server log, not here) */}
            {(loadError || showEscape) && (
              <div className="zbt-outs" id="title-outs">
                {loadError && <span data-words="note">Something didn’t load.</span>}
                {loadError && (
                  <button className="zbt-out" data-tone="acc" onClick={(e) => { e.stopPropagation(); location.reload(); }}>
                    Reload
                  </button>
                )}
                {showEscape && (
                  <button className="zbt-out" onClick={(e) => { e.stopPropagation(); dismiss(true); }}>
                    Start anyway
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className={`zbt-tip ${tipShown ? '' : 'zbt-tip-out'}`}>
        <span className="zbt-tip-han" lang="zh">{tip.hanzi}</span>
        <span className="zbt-tip-pin">
          {tip.pinyin} · {tip.english.split('. ')[0]}
        </span>
      </div>
    </div>
  );
}

