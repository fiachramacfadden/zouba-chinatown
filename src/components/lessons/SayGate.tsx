import React, { useEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';
import { evaluateSpokenMandarin } from '../../services/geminiClient';
import { useAiAvailable } from '../../services/aiStatus';
import { gameEvents } from '../../game/gameEvents';
import { drawLevel, LevelStrip, ScoreMeter } from '../HeadCard';
import { K, Pill } from '../../ui/kit';

/*
 * Say it to move: hold Space, say the word, and Gemini scores it (/api/evaluate-speech, pass at 70).
 * Used by 黄老师's opening (走 unlocks walking). When the check cannot happen (no microphone, Gemini
 * down or rate-limited) or after three misses, the card offers "Press Enter to walk anyway".
 */

const PASS = 70;
const MAX_TRIES = 3;
const MAX_REC_MS = 4000;

export type GateFallback = 'mic' | 'offline' | 'tries' | null;

/** What the lesson layer's keys need to know about the gate on screen (Enter is only "anyway" in a fallback). */
export const sayGateState = { up: false, fallback: false as boolean, anyway: () => {}, passed: false };

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
};

export const SayGate: React.FC<{
  hz: string;
  py: string;
  en: string;
  /** the verb for the fallback pill: "walk" */
  verb: string;
  onPass: () => void;
  onAnyway: () => void;
}> = ({ hz, py, en, verb, onPass, onAnyway }) => {
  const aiUp = useAiAvailable();
  const [phase, setPhase] = useState<'idle' | 'rec' | 'checking' | 'passed'>('idle');
  const [fails, setFails] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [broken, setBroken] = useState<GateFallback>(null);
  const fallback: GateFallback = broken ?? (!aiUp ? 'offline' : fails >= MAX_TRIES ? 'tries' : null);
  const levelRef = useRef<HTMLCanvasElement | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const passedRef = useRef(false);
  sayGateState.up = true;
  sayGateState.fallback = Boolean(fallback) && phase !== 'passed';
  sayGateState.passed = phase === 'passed';
  sayGateState.anyway = () => {
    if (passedRef.current) return;
    passedRef.current = true;
    onAnyway();
  };
  useEffect(
    () => () => {
      sayGateState.up = false;
      sayGateState.fallback = false;
      sayGateState.passed = false;
    },
    []
  );

  const start = async () => {
    if (phaseRef.current !== 'idle' || passedRef.current) return;
    setHint(null);
    setScore(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      setBroken('mic');
      return;
    }
    const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 });
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      setBroken('mic');
      return;
    }
    const chunks: BlobPart[] = [];
    const actx = new AudioContext();
    // made after an await (outside the gesture) it can start suspended, e.g. in Safari: then the level is unknown
    if (actx.state !== 'running') void actx.resume().catch(() => undefined);
    const an = actx.createAnalyser();
    an.fftSize = 512;
    actx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const hist: number[] = [];
    let peak = 0;
    let raf = 0;
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const lvl = Math.min(1, Math.sqrt(sum / buf.length) * 5);
      peak = Math.max(peak, lvl);
      hist.push(lvl);
      if (hist.length > 120) hist.shift();
      drawLevel(levelRef.current, hist);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    const cap = setTimeout(() => rec.state === 'recording' && rec.stop(), MAX_REC_MS);
    rec.onstop = async () => {
      clearTimeout(cap);
      cancelAnimationFrame(raf);
      const levelKnown = actx.state === 'running';
      actx.close().catch(() => undefined);
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      if (blob.size < 350 || (peak < 0.04 && levelKnown)) {
        setHint(peak < 0.04 ? "Didn't catch that" : 'Hold a little longer');
        gameEvents.emit({ type: 'speech', phase: 'error' });
        setPhase('idle');
        return;
      }
      setPhase('checking');
      gameEvents.emit({ type: 'speech', phase: 'grading' });
      try {
        const r = await evaluateSpokenMandarin({ audioBlob: blob, targetHanzi: hz, targetPinyin: py, targetEnglish: en, context: `${hz}: the first word 黄老师 teaches, in Chinatown, Singapore` });
        const s = Math.max(0, Math.min(100, Math.round(Number(r.toneScore ?? 0))));
        const ok = s >= PASS;
        setScore(s);
        gameEvents.emit({ type: 'speech', phase: 'done', score: s, passed: ok, heard: r.heard });
        gameEvents.emit(
          ok
            ? { type: 'banner', text: s >= 90 ? '完美!' : '对!', sub: `${s}% · ${hz} ${py}`, tone: 'success' }
            : { type: 'banner', text: 'Again', sub: `${s}% · ${r.feedback || `Need ${PASS}% to pass`}`, tone: 'fail' }
        );
        if (ok) {
          passedRef.current = true;
          setPhase('passed');
          onPass();
        } else {
          setFails((n) => n + 1);
          setPhase('idle');
        }
      } catch {
        // Gemini unavailable, rate-limited or unreachable: never block on it
        gameEvents.emit({ type: 'speech', phase: 'error' });
        setBroken('offline');
        setPhase('idle');
      }
    };
    recRef.current = rec;
    rec.start();
    setPhase('rec');
    gameEvents.emit({ type: 'speech', phase: 'recording' });
  };
  const stop = () => {
    const r = recRef.current;
    if (r && r.state === 'recording') r.stop();
  };

  // Space (hold) to speak. Registered once; reads the latest through refs.
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || isTyping(e) || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      void startRef.current();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      stop();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  let status: React.ReactNode;
  if (phase === 'rec') status = <LevelStrip ref={levelRef} />;
  else if (phase === 'checking') status = <span className="hc-status" style={{ color: 'var(--zb-text-3)' }}>Checking…</span>;
  else if (phase === 'passed') status = null;
  else if (hint) status = <span className="hc-status">{hint}</span>;
  else status = null;

  return (
    <div className="ls-say" data-gate={fallback ?? (phase === 'passed' ? 'passed' : 'say')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      {score !== null && <ScoreMeter score={score} pass={PASS} passed={score >= PASS} />}
      {status}
      {phase !== 'passed' && (
        <div className="zb-row">
          {fallback !== 'mic' && fallback !== 'offline' && (
            <button
              type="button"
              className="zb-pill"
              data-tone="acc"
              id="say-gate-mic"
              onMouseDown={() => void start()}
              onMouseUp={stop}
              onMouseLeave={stop}
              onTouchStart={() => void start()}
              onTouchEnd={stop}
              aria-label={`Hold Space and say ${hz}`}
              title={`Hold Space and say ${hz}`}
            >
              <K>Space</K>
              <span className="zb-pill-text">
                <span className="zb-pill-en">Hold, say</span> <span className="zb-pill-hz" lang="zh-Hans">{hz}</span>
              </span>
              <Mic size={16} strokeWidth={1.75} />
            </button>
          )}
          {fallback && (
            <Pill
              id="say-gate-anyway"
              k="↵"
              en={`Press Enter to ${verb} anyway`}
              tail={fallback === 'mic' ? 'No microphone' : fallback === 'offline' ? 'Voice check offline' : undefined}
              onClick={() => sayGateState.anyway()}
            />
          )}
          {!fallback && fails > 0 && (
            <span className="hc-tries" aria-label={`${MAX_TRIES - fails} tries left`}>
              {Array.from({ length: MAX_TRIES }).map((_, i) => (
                <i key={i} data-on={i < MAX_TRIES - fails ? '' : undefined} />
              ))}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
