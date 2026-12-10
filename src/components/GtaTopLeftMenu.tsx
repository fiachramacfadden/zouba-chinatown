import { T } from '../ui/tokens';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { acceptedOffline, VOICE_CHECK_OFFLINE } from '../learn/speak';
import { Mic, X } from 'lucide-react';
import { IconButton, Item } from '../ui/kit';
import { MasteryState, VOCAB_MAP, VocabItem } from '../data/vocab';
import {
  evaluateSpokenMandarin,
  fetchNpcChat,
  listen, speak,
  SpeechEvalResult,
} from '../services/geminiClient';
import { SpotKind } from '../game/chinatownGps';
import { gameEvents } from '../game/gameEvents';
import { useAiAvailable } from '../services/aiStatus';
import { Check, drawLevel, HC_FAIL, HC_PASS, HeadCard, Keycap, LevelStrip, missLine, ScoreMeter, ToneOverlay, WordRow } from './HeadCard';

/** Whether SPACE is physically down (so a card opened mid-press can start listening at once). */
let spaceHeld = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => e.code === 'Space' && (spaceHeld = true), true);
  window.addEventListener('keyup', (e) => e.code === 'Space' && (spaceHeld = false), true);
  window.addEventListener('blur', () => (spaceHeld = false));
}

const MAX_REC_MS = 4000;

export interface ActiveInteraction {
  entityId: string;
  kind: SpotKind;
  name: string;
  cnName: string;
  vocabIds: string[];
  menuVocabIds?: string[];
  persona?: string;
  colorVocabId?: string;
  forcedVocabId?: string;
  /** Speaking test (not a lesson): no Continue skip; after maxTries misses (or walking away after a miss) onFail runs. */
  test?: { maxTries: number; onFail: () => void; title?: string };
  /** Opened by a SPACE press: start listening straight away if SPACE is still held. */
  autoRecord?: boolean;
  /** A movement gate (走 walk, 跑 run): only a Gemini pass opens it; "Press Enter to <verb> anyway" shows
   * only when the check cannot happen (no microphone, Gemini down or rate-limited) or after 3 misses. */
  gate?: { verb: string };
}

interface GtaTopLeftMenuProps {
  interaction: ActiveInteraction;
  mastery: Record<string, MasteryState>;
  onMarkWord: (vocabId: string, state: MasteryState) => void;
  onCompleteAction: (interaction: ActiveInteraction, vocabId: string) => void;
  onClose: () => void;
}

const PASS_THRESHOLD = 70;

/* GTA help-text language: black box, white text, coloured keywords, white key glyphs. */
// One typeface and one accent everywhere (src/ui/tokens.ts). These older names are kept so the cards
// that still import them follow the shared system: the "colours" are the accent or a quiet white.
export const GTA_FONT = T.ui;
export const GTA_DISPLAY = T.ui;
export const KEY_YELLOW = T.acc;
export const KEY_GREEN = T.acc;
export const KEY_RED = T.g1;
export const KEY_BLUE = T.g1;
export const KEY_PINK = T.acc;

/** A key hint (the shared look: src/ui/ui.css .zb-key). */
export const GtaKey: React.FC<{ children: React.ReactNode; small?: boolean }> = ({ children }) => <span className="zb-key" style={{ margin: '0 3px', verticalAlign: 'middle' }}>{children}</span>;

/**
 * Top-left teaching card in GTA's help-text style: a plain black box, the hanzi big and white,
 * pinyin as a coloured keyword, "Hold [SPACE] to speak", and a 16-segment accuracy meter
 * with the 70% pass notch (live mic level while recording, sweep while grading).
 */
export const GtaTopLeftMenu: React.FC<GtaTopLeftMenuProps> = ({
  interaction,
  mastery,
  onMarkWord,
  onCompleteAction,
  onClose,
}) => {
  const initialVocabId = useMemo(() => {
    if (interaction.forcedVocabId && VOCAB_MAP[interaction.forcedVocabId]) {
      return interaction.forcedVocabId;
    }
    const candidates = interaction.vocabIds.filter((id) => VOCAB_MAP[id]);
    const unseen = candidates.find((id) => !mastery[id] || mastery[id] === 'unseen');
    return unseen || candidates[0] || 'nihao';
  }, [interaction, mastery]);

  const [selectedVocabId, setSelectedVocabId] = useState<string>(initialVocabId);
  const vocab: VocabItem = VOCAB_MAP[selectedVocabId] || VOCAB_MAP.nihao;
  const wordState: MasteryState = mastery[vocab.id] || 'unseen';

  const test = interaction.test;
  const gate = interaction.gate;
  const aiUp = useAiAvailable();
  const [gateBroken, setGateBroken] = useState<'mic' | 'offline' | null>(null);
  const [fails, setFails] = useState(0);
  const gateFallback = Boolean(gate) && (gateBroken !== null || !aiUp || fails >= 3);
  const failedOutRef = useRef(false);
  const failOut = () => {
    if (failedOutRef.current || !test) return;
    failedOutRef.current = true;
    test.onFail();
  };
  const closeCard = () => {
    if (test && fails > 0) failOut();
    else onClose();
  };
  const [stage, setStage] = useState<'teach' | 'choice' | 'speak' | 'passed'>(() => {
    if (test) return 'speak';
    if (wordState === 'unseen') return 'teach';
    const hash = interaction.entityId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    return hash % 2 === 0 ? 'choice' : 'speak';
  });

  const switchVocab = (newId: string) => {
    setSelectedVocabId(newId);
    setEvalResult(null);
    setWrongChoice(null);
    const st = mastery[newId] || 'unseen';
    setStage(st === 'unseen' ? 'teach' : 'choice');
  };

  const choices = useMemo(() => {
    const all = [
      { hanzi: vocab.hanzi, pinyin: vocab.pinyin, isCorrect: true },
      ...vocab.distractors.slice(0, 3).map((d) => ({ ...d, isCorrect: false })),
    ];
    return all.sort(
      (a, b) =>
        (a.hanzi.charCodeAt(0) + interaction.entityId.length) % 7 -
        (b.hanzi.charCodeAt(0) + interaction.entityId.length) % 7
    );
  }, [vocab, interaction.entityId]);

  const [wrongChoice, setWrongChoice] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalPhase, setEvalPhase] = useState<'uploading' | 'grading'>('uploading');
  const levelRef = useRef<HTMLCanvasElement | null>(null);
  const capRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [evalResult, setEvalResult] = useState<SpeechEvalResult | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [npcLine, setNpcLine] = useState<{ cn: string; pinyin: string; en: string } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  // Flash the card when the player tries a locked action.
  useEffect(
    () =>
      gameEvents.on((e) => {
        if (e.type !== 'blocked') return;
        const el = document.querySelector('#head-card .zb-bubble') as HTMLElement | null;
        if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        el.animate(
          [{ transform: 'none' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }],
          { duration: 220, easing: 'ease-out' }
        );
      }) as unknown as () => void,
    []
  );
  const chunksRef = useRef<BlobPart[]>([]);

  // The word is said out loud as it is taught, and again as the model before you say it.
  useEffect(() => {
    if (stage === 'teach' || stage === 'speak') void speak(vocab.hanzi, vocab.pinyin).catch(() => undefined);
  }, [vocab.id, stage]);

  useEffect(() => {
    if (interaction.kind !== 'npc' && interaction.kind !== 'stall') return;
    let cancelled = false;
    const known = Object.entries(mastery)
      .filter(([, s]) => s !== 'unseen')
      .map(([id]) => VOCAB_MAP[id]?.hanzi)
      .filter(Boolean);

    fetchNpcChat({
      npcName: interaction.name,
      persona: interaction.persona,
      targetWord: { hanzi: vocab.hanzi, pinyin: vocab.pinyin, english: vocab.english },
      knownWords: known,
      userMessage: `Approached in Chinatown, Singapore`,
    })
      .then((res) => {
        if (!cancelled && res.cn) {
          setNpcLine(res);
          // what they said to you, out loud (after the word if that is still playing)
          void speak(res.cn, res.pinyin, { queue: true }).catch(() => undefined);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [interaction.entityId]);

  const startRecording = async () => {
    if (isRecording || isEvaluating) return;
    setMicError(null);
    setEvalResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      // Compact capture: mono opus at a low bitrate keeps the upload tiny.
      const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(
        (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)
      );
      const recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 });
      chunksRef.current = [];
      // Live mic level + timer, written straight to the DOM (no React re-render per frame).
      const actx = new AudioContext();
      // made after an await (outside the gesture) it can start suspended, e.g. in Safari: then the level is unknown
      if (actx.state !== 'running') void actx.resume().catch(() => undefined);
      const analyser = actx.createAnalyser();
      analyser.fftSize = 512;
      actx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      let peak = 0;
      const hist: number[] = [];
      let raf = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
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
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        cancelAnimationFrame(raf);
        const levelKnown = actx.state === 'running';
        actx.close().catch(() => undefined);
        stream.getTracks().forEach((t) => t.stop());
        if (capRef.current) clearTimeout(capRef.current);
        setIsRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 350 || (peak < 0.04 && levelKnown)) {
          setMicError(peak < 0.04 ? "Didn't catch that" : 'Hold a little longer');
          gameEvents.emit({ type: 'speech', phase: 'error' });
          return;
        }
        setEvalPhase('uploading');
        setIsEvaluating(true);
        gameEvents.emit({ type: 'speech', phase: 'uploading' });
        const gradeTimer = setTimeout(() => {
          setEvalPhase('grading');
          gameEvents.emit({ type: 'speech', phase: 'grading' });
        }, 250);
        try {
          const result = await evaluateSpokenMandarin({
            audioBlob: blob,
            targetHanzi: vocab.hanzi,
            targetPinyin: vocab.pinyin,
            targetEnglish: vocab.english,
            context: `${interaction.name} in Chinatown, Singapore`,
          }).catch(() => {
            // Grader unavailable (out of credit, offline): the attempt counts, kindly; never block on it.
            // A movement gate instead offers "Press Enter to walk anyway".
            if (gate) setGateBroken('offline');
            const off = acceptedOffline();
            return { ...off, toneScore: PASS_THRESHOLD, feedback: off.note ?? '' };
          });
          clearTimeout(gradeTimer);
          setEvalResult(result);
          const offline = Boolean((result as { offline?: boolean }).offline);
          if (offline && gate) {
            gameEvents.emit({ type: 'speech', phase: 'error' });
            return;
          }
          const score = Math.max(0, Math.min(100, Math.round(Number(result.toneScore ?? 0))));
          const passed = offline || score >= PASS_THRESHOLD;
          gameEvents.emit({ type: 'speech', phase: 'done', score, passed, heard: result.heard });
          // offline: the card itself says "Counted · Voice check offline"; no score banner over it
          if (!offline)
            gameEvents.emit(
              passed
                ? { type: 'banner', text: score >= 90 ? '完美!' : '对!', sub: `${score}% · ${vocab.hanzi} ${vocab.pinyin}`, tone: 'success' }
                : { type: 'banner', text: 'Again', sub: `${score}% · ${result.feedback || `Need ${PASS_THRESHOLD}% to pass`}`, tone: 'fail' }
            );
          if (!passed && gate) setFails((n) => n + 1);
          if (!passed && test) {
            const n = fails + 1;
            setFails(n);
            if (n >= test.maxTries) setTimeout(failOut, 1300);
          }
          if (passed) {
            onMarkWord(
              vocab.id,
              wordState === 'unseen' ? 'taught' : score >= 82 ? 'mastered' : 'practiced'
            );
            setStage('passed');
            if (result.npcReplyCn) void speak(result.npcReplyCn).catch(() => undefined);
            setTimeout(() => onCompleteAction(interaction, vocab.id), 1400);
          }
        } catch {
          clearTimeout(gradeTimer);
          gameEvents.emit({ type: 'speech', phase: 'error' });
          setMicError('Checker busy. Once more.');
        } finally {
          setIsEvaluating(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      gameEvents.emit({ type: 'speech', phase: 'recording' });
      // Hard cap so a stuck key never produces a long, slow upload.
      capRef.current = setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, MAX_REC_MS);
    } catch {
      setMicError('No microphone');
      if (gate) setGateBroken('mic');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  // Key handlers read the latest state through a ref and are registered once, at first paint.
  const keysRef = useRef<{ down: (e: KeyboardEvent) => void; up: (e: KeyboardEvent) => void } | null>(null);
  {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        closeCard();
        return;
      }
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && stage !== 'passed' && stage !== 'choice' && !isRecording && !isEvaluating) {
        e.preventDefault();
        if (gate) {
          if (gateFallback) doContinue();
        } else if (test) onClose();
        else doContinue();
        return;
      }
      if (e.code === 'Space' && !e.repeat && (stage === 'teach' || stage === 'speak')) {
        e.preventDefault();
        startRecording();
        return;
      }
      if (stage === 'choice' && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        if (choices[idx]) handlePick(choices[idx]);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        stopRecording();
      }
    };
    keysRef.current = { down: onDown, up: onUp };
  }
  // Layout effect: listening from the first paint (passive effects can lag seconds under load).
  useLayoutEffect(() => {
    const down = (e: KeyboardEvent) => keysRef.current?.down(e);
    const up = (e: KeyboardEvent) => keysRef.current?.up(e);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const handlePick = (c: { hanzi: string; isCorrect: boolean }) => {
    if (c.isCorrect) {
      setWrongChoice(null);
      setStage('speak');
    } else {
      setWrongChoice(c.hanzi);
    }
  };

  // Opened by a SPACE press (the passive 走 card): listen at once if SPACE is still down.
  useEffect(() => {
    if (interaction.autoRecord && spaceHeld && (stage === 'teach' || stage === 'speak')) startRecording();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dev hook: fake the speaking states for headless checks (no mic, no grader).
  useEffect(() => {
    let raf = 0;
    (window as unknown as { __hc?: unknown }).__hc = {
      speak: () => {
        cancelAnimationFrame(raf);
        setEvalResult(null);
        setMicError(null);
        setIsRecording(true);
        const hist: number[] = [];
        let k = 0;
        const tick = () => {
          k++;
          const env = Math.min(1, k / 12) * (0.55 + 0.4 * Math.sin(k / 7));
          hist.push(Math.max(0.03, env * (0.6 + 0.4 * Math.abs(Math.sin(k * 1.7)))));
          if (hist.length > 120) hist.shift();
          drawLevel(levelRef.current, hist);
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return 'ok';
      },
      result: (score: number, issue: 'ok' | 'tone' = score >= PASS_THRESHOLD ? 'ok' : 'tone') => {
        cancelAnimationFrame(raf);
        setIsRecording(false);
        setIsEvaluating(false);
        // synthetic pitch: a decent dip for a pass, a flat-then-fall for a miss
        const f0: number[] = [];
        const rms: number[] = [];
        for (let i = 0; i < 46; i++) {
          const t = i / 45;
          const st = issue === 'ok' ? (t < 0.5 ? -3 * Math.pow(t / 0.5, 0.8) : -3 + 7.5 * Math.pow((t - 0.5) / 0.5, 1.5)) : 1 - 5 * Math.pow(t, 1.6);
          f0.push(i < 3 ? 0 : Math.round(180 * Math.pow(2, (st + Math.sin(i * 2.3) * 0.25) / 12)));
          rms.push(0.08);
        }
        const syl = [...vocab.hanzi].map((h) => ({ hanzi: h, target: vocab.pinyin, heard: vocab.pinyin, issue }));
        setEvalResult({ passed: score >= PASS_THRESHOLD, heard: vocab.hanzi, toneScore: score, feedback: '', syllables: syl, pitch: { f0, rms } });
        if (score >= PASS_THRESHOLD) setStage('passed');
        return 'ok';
      },
    };
    return () => {
      cancelAnimationFrame(raf);
      delete (window as unknown as { __hc?: unknown }).__hc;
    };
  }, [vocab.id]);

  const scorePct = evalResult ? Math.max(0, Math.min(100, Math.round(evalResult.toneScore))) : 0;
  const showResult = !!evalResult && !isRecording && !isEvaluating;
  const pass = scorePct >= PASS_THRESHOLD;
  const hasMenu = !!interaction.menuVocabIds && interaction.menuVocabIds.length > 0;

  const doContinue = () => {
    onMarkWord(vocab.id, wordState === 'unseen' ? 'taught' : 'practiced');
    onCompleteAction(interaction, vocab.id);
  };

  const triesLeft = test ? test.maxTries - fails : 0;
  const tries = test ? (
    <span className="hc-tries" title={`${triesLeft} tries left`} aria-label={`${triesLeft} tries left`}>
      {Array.from({ length: test.maxTries }).map((_, i) => (
        <i key={i} data-on={i < triesLeft ? '' : undefined} />
      ))}
    </span>
  ) : null;

  // Saying it is optional: Enter always moves on; a speaking challenge can be skipped. A movement gate
  // offers Enter only when the check cannot happen, or after three misses.
  const skip = gate ? (
    gateFallback && stage !== 'passed' && !isRecording && !isEvaluating ? (
      <button type="button" id="gate-anyway" onClick={doContinue} className="zb-act" title={gateBroken === 'mic' ? 'No microphone' : gateBroken || !aiUp ? 'Voice check offline' : 'Three tries'}>
        Press Enter to {gate.verb} anyway <Keycap>↵</Keycap>
      </button>
    ) : null
  ) :
    stage !== 'passed' && !isRecording && !isEvaluating ? (
      <button type="button" onClick={test ? onClose : doContinue} className="zb-act" title={test ? 'Skip (no penalty)' : 'Continue without speaking'}>
        Skip <Keycap>↵</Keycap>
      </button>
    ) : null;

  // what they said to you, quietly above the word: tap to hear it
  const npc = npcLine && !hasMenu && (
    <button type="button" onClick={() => listen(npcLine.cn)} className="hc-npc zb-hz" lang="zh-Hans" title={npcLine.en}>
      {npcLine.cn}
    </button>
  );

  // Status under the word: the mic (hold it, or Space), listening, checking, the verdict.
  let status: React.ReactNode;
  if (stage === 'passed') {
    const offline = (evalResult as { offline?: boolean } | null)?.offline;
    status = (
      <span className="hc-status" style={{ color: HC_PASS }}>
        <Check />
        {offline && <span style={{ color: 'var(--zb-text-3)' }}>{VOICE_CHECK_OFFLINE}</span>}
      </span>
    );
  } else if (isRecording) {
    status = (
      <span className="hc-status hc-mic" data-state="on" aria-label="Listening">
        <Mic size={16} strokeWidth={1.75} />
      </span>
    );
  } else if (isEvaluating) {
    status = <span className="hc-status" style={{ color: 'var(--zb-text-3)' }}>Checking…</span>;
  } else if (micError) {
    status = <span className="hc-status">{micError}</span>;
  } else if (showResult && !pass) {
    status = <span className="hc-status" style={{ color: 'var(--zb-text)' }}>{missLine(evalResult?.syllables, evalResult?.feedback || '')}</span>;
  } else {
    status = (
      <button
        type="button"
        onMouseDown={startRecording}
        onMouseUp={stopRecording}
        onMouseLeave={stopRecording}
        onTouchStart={startRecording}
        onTouchEnd={stopRecording}
        className="zb-act"
        title="Hold Space (or hold here) and say it"
        aria-label="Hold and say it (Space)"
      >
        <Keycap>Space</Keycap>
        <Mic size={16} strokeWidth={1.75} />
      </button>
    );
  }

  const word = (stage === 'teach' || stage === 'speak' || stage === 'passed') && (
    <HeadCard leaving={stage === 'passed'} data-target-hanzi={vocab.hanzi}>
      {npc}
      <WordRow hanzi={vocab.hanzi} pinyin={vocab.pinyin} english={vocab.english} onListen={() => listen(vocab.hanzi, vocab.pinyin)} />
      {(isRecording || isEvaluating) && (
        <div style={{ marginTop: 10 }}>
          <LevelStrip ref={levelRef} dim={isEvaluating} />
        </div>
      )}
      {(showResult || stage === 'passed') && evalResult && !(evalResult as { offline?: boolean }).offline && (
        <div style={{ marginTop: 12 }}>
          <ScoreMeter score={scorePct} pass={PASS_THRESHOLD} passed={pass} />
          <ToneOverlay pinyin={vocab.pinyin} count={vocab.hanzi.length} pitch={evalResult.pitch} passed={pass} />
        </div>
      )}
      <div className="hc-foot">
        {status}
        {skip ?? tries}
      </div>
    </HeadCard>
  );

  // Recall: the meaning, and four words to pick from (1-4). A wrong pick dims; pick again.
  const recall = stage === 'choice' && (
    <HeadCard data-target-hanzi={vocab.hanzi}>
      {npc}
      <div className="hc-ask">{vocab.english}</div>
      <div className="hc-opts">
        {choices.map((c, idx) => (
          <button key={c.hanzi} type="button" onClick={() => handlePick(c)} className="hc-opt" data-state={wrongChoice === c.hanzi ? 'no' : undefined}>
            <span className="zb-hz" lang="zh-Hans">
              {c.hanzi}
            </span>
            <Keycap>{idx + 1}</Keycap>
          </button>
        ))}
      </div>
    </HeadCard>
  );

  return (
    <>
      {/* Hawker menu: a short list on the right, under the clock (nothing learnable docks on the left);
          the word to say always sits above the player's head. */}
      {hasMenu && (
        <div className="hc-menu">
          <div className="hc-menu-close">
            <IconButton label="Close (Esc)" quiet small onClick={closeCard}>
              <X size={18} strokeWidth={1.75} />
            </IconButton>
          </div>
          <div ref={cardRef} className="gt-card zb-sheet" style={{ ['--sheet-w' as string]: '300px', maxHeight: 'calc(100vh - 300px)' }} role="dialog" aria-label={interaction.name}>
            {npcLine && (
              <button type="button" onClick={() => listen(npcLine.cn)} className="hc-menu-says" title="Replay">
                <span className="zb-hz" lang="zh-Hans">{npcLine.cn}</span>
                <span className="zb-en">{npcLine.en}</span>
              </button>
            )}
            <div className="zb-list">
              {interaction.menuVocabIds!.map((mId) => {
                const item = VOCAB_MAP[mId];
                if (!item) return null;
                return <Item key={mId} hz={item.hanzi} sub={item.english} tone={selectedVocabId === mId ? 'acc' : undefined} aria-pressed={selectedVocabId === mId} onClick={() => switchVocab(mId)} />;
              })}
            </div>
          </div>
        </div>
      )}
      {word}
      {recall}
    </>
  );
};

