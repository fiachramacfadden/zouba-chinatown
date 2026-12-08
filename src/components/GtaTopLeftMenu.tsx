import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { acceptedOffline, VOICE_CHECK_OFFLINE } from '../learn/speak';
import { Volume2, X } from 'lucide-react';
import { MasteryState, VOCAB_MAP, VocabItem } from '../data/vocab';
import {
  evaluateSpokenMandarin,
  fetchNpcChat,
  listen, playMandarinPronunciation,
  SpeechEvalResult,
} from '../services/geminiClient';
import { SpotKind } from '../game/chinatownGps';
import { gameEvents } from '../game/gameEvents';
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
export const GTA_FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";
export const GTA_DISPLAY = "'Impact','Haettenschweiler','Arial Black',sans-serif";
export const KEY_YELLOW = '#ffd23f';
export const KEY_GREEN = '#72d572';
export const KEY_RED = '#ff5a4f';
export const KEY_BLUE = '#5db6e5';
export const KEY_PINK = '#ff7eb6';

const CARD_CSS = `
@keyframes gt-shimmer { 0% { transform: translateX(-100%) } 100% { transform: translateX(250%) } }
@keyframes gt-dot { 0%,100% { opacity: 1 } 50% { opacity: 0.25 } }
@keyframes gt-pop { 0% { transform: scale(0.6); opacity: 0 } 100% { transform: scale(1); opacity: 1 } }
.gt-card { scrollbar-width: none }
.gt-card::-webkit-scrollbar { display: none }
@media (prefers-reduced-motion: reduce) { .gt-card * { animation-duration: 1ms !important; transition-duration: 1ms !important } }
`;

/** GTA keyboard glyph: small white key, black label. */
export const GtaKey: React.FC<{ children: React.ReactNode; small?: boolean }> = ({ children, small }) => (
  <span
    className={`inline-flex items-center justify-center align-middle font-bold leading-none text-black bg-white shrink-0 ${
      small ? 'min-w-[15px] h-[15px] px-1 text-[9.5px]' : 'min-w-[20px] h-[19px] px-1.5 mx-1 text-[10.5px]'
    }`}
    style={{ borderRadius: 2, fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif", letterSpacing: '0.02em' }}
  >
    {children}
  </span>
);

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
  const [fails, setFails] = useState(0);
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
        const el = document.querySelector('#head-card > div:last-of-type') as HTMLElement | null;
        if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        el.animate(
          [{ transform: 'none' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }],
          { duration: 220, easing: 'ease-out' }
        );
      }) as unknown as () => void,
    []
  );
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    if (stage === 'teach') {
      playMandarinPronunciation(vocab.hanzi, vocab.pinyin);
    }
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
        if (!cancelled && res.cn) setNpcLine(res);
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
        actx.close().catch(() => undefined);
        stream.getTracks().forEach((t) => t.stop());
        if (capRef.current) clearTimeout(capRef.current);
        setIsRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 350 || peak < 0.04) {
          setMicError(peak < 0.04 ? 'No sound came through. Saying it is optional: you can just carry on.' : 'Hold SPACE a little longer while you speak.');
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
            const off = acceptedOffline();
            return { ...off, toneScore: PASS_THRESHOLD, feedback: off.note ?? '' };
          });
          clearTimeout(gradeTimer);
          setEvalResult(result);
          const offline = Boolean((result as { offline?: boolean }).offline);
          const score = Math.max(0, Math.min(100, Math.round(Number(result.toneScore ?? 0))));
          const passed = offline || score >= PASS_THRESHOLD;
          gameEvents.emit({ type: 'speech', phase: 'done', score, passed, heard: result.heard });
          gameEvents.emit(
            offline
              ? { type: 'banner', text: '好!', sub: `${VOICE_CHECK_OFFLINE} · ${vocab.hanzi} ${vocab.pinyin} counted`, tone: 'success' }
              : passed
                ? { type: 'banner', text: score >= 90 ? '完美!' : 'PASSED', sub: `${score}% · ${vocab.hanzi} ${vocab.pinyin}`, tone: 'success' }
                : { type: 'banner', text: 'TRY AGAIN', sub: `${score}% · ${result.feedback || `Need ${PASS_THRESHOLD}% to pass`}`, tone: 'fail' }
          );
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
            if (result.npcReplyCn) playMandarinPronunciation(result.npcReplyCn);
            setTimeout(() => onCompleteAction(interaction, vocab.id), 1400);
          }
        } catch {
          clearTimeout(gradeTimer);
          gameEvents.emit({ type: 'speech', phase: 'error' });
          setMicError('Grader busy. Try again, or click Continue.');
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
      setMicError('Microphone unavailable. Allow the mic, or click Continue.');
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
        if (test) onClose();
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
      playMandarinPronunciation(vocab.hanzi, vocab.pinyin);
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
    <span className="flex items-center gap-1 shrink-0" title={`${triesLeft} tries left`} aria-label={`${triesLeft} tries left`}>
      {Array.from({ length: test.maxTries }).map((_, i) => (
        <span key={i} className="w-[5px] h-[5px] rounded-full" style={{ background: i < triesLeft ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.18)' }} />
      ))}
    </span>
  ) : null;

  // Saying it is optional: Continue (Enter) is always there; a speaking challenge can be skipped.
  const skip =
    stage !== 'passed' && !isRecording && !isEvaluating ? (
      <button
        onClick={test ? onClose : doContinue}
        className="flex items-center gap-1 text-[11px] text-white/45 hover:text-white cursor-pointer shrink-0"
        title={test ? 'Skip (no penalty)' : 'Continue without speaking'}
      >
        {test ? 'Skip' : 'Continue'} <Keycap>Enter</Keycap>
      </button>
    ) : null;

  const npc = npcLine && !hasMenu && (
    <button
      onClick={() => listen(npcLine.cn)}
      className="w-full text-left text-[11.5px] leading-snug text-white/60 hover:text-white/85 truncate cursor-pointer mb-2"
      title={npcLine.en}
    >
      {interaction.name.split(' ')[0]}: <span className="font-cn text-white/85">{npcLine.cn}</span>
    </button>
  );

  // Status line under the word: hint, listening, checking, verdict.
  let status: React.ReactNode;
  if (stage === 'passed') {
    const offline = (evalResult as { offline?: boolean } | null)?.offline;
    status = (
      <span className="flex items-center gap-1.5 font-semibold" style={{ color: HC_PASS }}>
        <Check /> {offline ? 'Counted' : 'Correct'}
        {offline && <span className="font-normal text-white/50">· {VOICE_CHECK_OFFLINE}</span>}
      </span>
    );
  } else if (isRecording) {
    status = (
      <span className="flex items-center gap-1.5 text-white/80">
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: HC_FAIL, animation: 'hc-dot 0.9s ease-in-out infinite' }} />
        Listening
      </span>
    );
  } else if (isEvaluating) {
    status = <span className="text-white/55">Checking…</span>;
  } else if (micError) {
    status = <span style={{ color: HC_FAIL }}>{micError}</span>;
  } else if (showResult && !pass) {
    status = <span className="text-white/85">{missLine(evalResult?.syllables, evalResult?.feedback || '')}</span>;
  } else {
    status = (
      <button
        onMouseDown={startRecording}
        onMouseUp={stopRecording}
        onMouseLeave={stopRecording}
        onTouchStart={startRecording}
        onTouchEnd={stopRecording}
        className="flex items-center gap-1.5 text-white/50 hover:text-white/80 cursor-pointer"
        title="Hold SPACE (or hold here) and say it"
      >
        Hold <Keycap>SPACE</Keycap>
      </button>
    );
  }

  const word = (stage === 'teach' || stage === 'speak' || stage === 'passed') && (
    <HeadCard leaving={stage === 'passed'} data-target-hanzi={vocab.hanzi}>
      {npc}
      <WordRow hanzi={vocab.hanzi} pinyin={vocab.pinyin} english={vocab.english} onListen={() => listen(vocab.hanzi, vocab.pinyin)} />
      {(isRecording || isEvaluating) && (
        <div className="mt-2.5">
          <LevelStrip ref={levelRef} dim={isEvaluating} />
        </div>
      )}
      {(showResult || stage === 'passed') && evalResult && !(evalResult as { offline?: boolean }).offline && (
        <div className="mt-3">
          <ScoreMeter score={scorePct} pass={PASS_THRESHOLD} passed={pass} />
          <ToneOverlay pinyin={vocab.pinyin} count={vocab.hanzi.length} pitch={evalResult.pitch} passed={pass} />
        </div>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px] leading-tight min-h-[17px]">
        {status}
        {skip ?? tries}
      </div>
    </HeadCard>
  );

  const recall = stage === 'choice' && (
    <HeadCard data-target-hanzi={vocab.hanzi}>
      {npc}
      <div className="text-[12px] text-white/55 leading-tight">
        Which is <span className="text-white font-semibold">{vocab.english}</span>?
      </div>
      <div className="grid grid-cols-4 gap-1.5 mt-2.5">
        {choices.map((c, idx) => {
          const wrong = wrongChoice === c.hanzi;
          return (
            <button
              key={c.hanzi}
              onClick={() => handlePick(c)}
              className="flex flex-col items-center gap-1.5 py-2 cursor-pointer hover:bg-white/10"
              style={{ borderRadius: 6, background: wrong ? 'rgba(255,123,107,0.22)' : undefined }}
            >
              <span className="font-cn leading-none" style={{ fontSize: 24, fontWeight: 900 }}>
                {c.hanzi}
              </span>
              <Keycap>{idx + 1}</Keycap>
            </button>
          );
        })}
      </div>
      {wrongChoice && <div className="text-[11.5px] mt-2 text-white/85">Not that one — try again</div>}
    </HeadCard>
  );

  return (
    <>
      <style>{CARD_CSS}</style>
      {/* Hawker menu: a short list on the right, under the clock (nothing learnable docks on the left);
          the word to say always sits above the player's head. */}
      {hasMenu && (
        <div className="fixed right-4 z-40" style={{ top: 64 }}>
          <div
            ref={cardRef}
            className="gt-card w-[312px] select-none pointer-events-auto text-white pb-1.5"
            style={{
              maxHeight: 'calc(100vh - 300px)',
              overflowY: 'auto',
              background: 'rgba(14,14,16,0.80)',
              borderRadius: 12,
              boxShadow: '0 8px 30px rgba(0,0,0,0.35)',
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            }}
          >
            <div className="flex items-center justify-between gap-2 pl-3.5 pr-1.5 pt-2">
              <div className="min-w-0 text-[11px] leading-tight text-white/60 truncate">
                <span className="text-white/85 font-semibold">{interaction.name}</span>
                {interaction.cnName && <span className="font-cn"> · {interaction.cnName}</span>}
              </div>
              <button
                onClick={closeCard}
                className="w-6 h-6 flex items-center justify-center text-white/45 hover:text-white cursor-pointer shrink-0"
                title="Close (Esc)"
                aria-label="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {npcLine && (
              <button onClick={() => listen(npcLine.cn)} className="w-full text-left px-3.5 pt-1.5 cursor-pointer group" title="Replay">
                <div className="text-[12.5px] leading-snug">
                  <span style={{ color: KEY_PINK }} className="font-semibold">
                    {interaction.name.split(' ')[0]}:
                  </span>{' '}
                  <span className="font-cn">{npcLine.cn}</span>
                  <Volume2 className="inline w-3 h-3 ml-1 -mt-0.5 text-white/40 group-hover:text-white" />
                </div>
                <div className="text-[11.5px] text-white/60 leading-snug">{npcLine.en}</div>
              </button>
            )}
            <div className="mt-1.5">
              {interaction.menuVocabIds!.map((mId) => {
                const item = VOCAB_MAP[mId];
                if (!item) return null;
                const selected = selectedVocabId === mId;
                const learned = mastery[mId] && mastery[mId] !== 'unseen';
                return (
                  <button
                    key={mId}
                    onClick={() => switchVocab(mId)}
                    className={`w-full h-[26px] px-3.5 flex items-center justify-between text-left text-[12.5px] cursor-pointer ${
                      selected ? 'bg-white text-black' : 'text-white hover:bg-white/15'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="font-cn text-[14px] font-bold">{item.hanzi}</span>
                      <span className="truncate">{item.english}</span>
                    </span>
                    <span className={`text-[11.5px] shrink-0 ${selected ? 'text-black/60' : 'text-white/55'}`}>
                      {item.pinyin}
                      {learned ? ' ✓' : ''}
                    </span>
                  </button>
                );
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

