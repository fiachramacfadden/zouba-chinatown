import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Mic, Volume2, X } from 'lucide-react';
import { MasteryState, VOCAB_MAP, VocabItem } from '../data/vocab';
import {
  evaluateSpokenMandarin,
  fetchNpcChat,
  playMandarinPronunciation,
  SpeechEvalResult,
} from '../services/geminiClient';
import { SpotKind } from '../game/chinatownGps';
import { gameEvents } from '../game/gameEvents';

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
  const levelRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<HTMLSpanElement | null>(null);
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
        if (e.type !== 'blocked' || !cardRef.current) return;
        cardRef.current.animate(
          [{ outline: '3px solid #ffd23f' }, { outline: '3px solid rgba(255,210,63,0)' }],
          { duration: 700, easing: 'ease-out' }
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
      const t0 = performance.now();
      let peak = 0;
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
        if (levelRef.current) levelRef.current.style.transform = `scaleX(${lvl.toFixed(3)})`;
        if (timerRef.current) timerRef.current.textContent = `${((performance.now() - t0) / 1000).toFixed(1)}s / 4.0s`;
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
          setMicError(peak < 0.04 ? "Didn't hear you. Hold SPACE and speak up." : 'Hold SPACE a little longer while you speak.');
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
          });
          clearTimeout(gradeTimer);
          setEvalResult(result);
          const score = Math.max(0, Math.min(100, Math.round(Number(result.toneScore ?? 0))));
          const passed = score >= PASS_THRESHOLD;
          gameEvents.emit({ type: 'speech', phase: 'done', score, passed, heard: result.heard });
          gameEvents.emit(
            passed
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

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        closeCard();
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
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  });

  const handlePick = (c: { hanzi: string; isCorrect: boolean }) => {
    if (c.isCorrect) {
      setWrongChoice(null);
      playMandarinPronunciation(vocab.hanzi, vocab.pinyin);
      setStage('speak');
    } else {
      setWrongChoice(c.hanzi);
    }
  };

  const scorePct = evalResult ? Math.max(0, Math.min(100, evalResult.toneScore)) : 0;
  const litSegments = Math.round((scorePct / 100) * 16);
  const showResult = !!evalResult && !isRecording && !isEvaluating;
  const pass = scorePct >= PASS_THRESHOLD;
  const canSpeak = stage === 'teach' || stage === 'speak';

  const doContinue = () => {
    onMarkWord(vocab.id, wordState === 'unseen' ? 'taught' : 'practiced');
    onCompleteAction(interaction, vocab.id);
  };

  return (
    // Outer box positions in screen pixels (below the stat bars + badge strip, above the minimap);
    // the inner box carries the HUD zoom so it scales with everything else.
    <div className="fixed left-4 z-40" style={{ top: 'calc(12px + 146px * var(--hud, 1.35))' }}>
      <style>{CARD_CSS}</style>
      <div
        ref={cardRef}
        data-target-hanzi={vocab.hanzi}
        className="gt-card w-[312px] select-none pointer-events-auto text-white"
        style={{
          zoom: 'calc(var(--hud, 1.35) * 0.9)' as unknown as number,
          maxHeight: 'calc((100vh - 40px - 346px * var(--hud, 1.35)) / (var(--hud, 1.35) * 0.9))',
          overflowY: 'auto',
          background: 'rgba(0, 0, 0, 0.78)',
          borderRadius: 2,
          fontFamily: GTA_FONT,
        }}
      >
        {/* Who / where */}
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

        {test && (
          <div className="flex items-center justify-between px-3.5 pt-1.5">
            <span className="text-[13px] font-bold tracking-wide" style={{ color: KEY_PINK, fontFamily: GTA_DISPLAY }}>
              {test.title ?? 'SAY IT!'}
            </span>
            <span className="flex items-center gap-1" title={`${test.maxTries - fails} tries left`}>
              {Array.from({ length: test.maxTries }).map((_, i) => (
                <span key={i} className="w-2.5 h-2.5 rounded-full" style={{ background: i < test.maxTries - fails ? KEY_GREEN : KEY_RED, border: '1px solid #000' }} />
              ))}
            </span>
          </div>
        )}

        {/* Hawker menu: GTA list, white selection bar */}
        {interaction.menuVocabIds && interaction.menuVocabIds.length > 0 && (
          <div className="mt-1.5">
            {interaction.menuVocabIds.map((mId) => {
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
        )}

        {/* Local's line, subtitle style */}
        {npcLine && (
          <button
            onClick={() => playMandarinPronunciation(npcLine.cn)}
            className="w-full text-left px-3.5 pt-1.5 cursor-pointer group"
            title="Replay"
          >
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

        {/* The word */}
        {(stage === 'teach' || stage === 'speak' || stage === 'passed') && (
          <div className="px-3.5 pt-2 pb-3">
            <div className="flex items-center gap-3">
              <span className="font-cn font-bold leading-none text-[44px]" style={{ textShadow: '0 2px 0 rgba(0,0,0,0.6)' }}>
                {vocab.hanzi}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[21px] font-bold leading-none" style={{ color: KEY_YELLOW }}>
                  {vocab.pinyin}
                </div>
                <div className="text-[14px] leading-tight mt-1 text-white">{vocab.english}</div>
              </div>
              <button
                onClick={() => playMandarinPronunciation(vocab.hanzi, vocab.pinyin)}
                className="w-8 h-8 flex items-center justify-center shrink-0 cursor-pointer text-white/80 hover:text-black hover:bg-white"
                style={{ border: '1.5px solid rgba(255,255,255,0.55)', borderRadius: 2 }}
                title="Listen again"
                aria-label="Listen again"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
            {vocab.hint && <div className="text-[12px] leading-snug text-white/70 mt-2">{vocab.hint}</div>}

            {/* Status line: idle prompt / recording / grading / result */}
            <div className="mt-3 flex items-center justify-between gap-2 min-h-[26px]">
              {stage === 'passed' ? (
                <span className="text-[15px] font-bold flex items-center gap-1.5" style={{ color: KEY_GREEN }}>
                  <Check className="w-4 h-4" strokeWidth={3} /> Passed
                </span>
              ) : isRecording ? (
                <span className="text-[13.5px] font-semibold flex items-center gap-2" style={{ color: KEY_RED }}>
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: KEY_RED, animation: 'gt-dot 0.9s ease-in-out infinite' }} />
                  Recording
                  <span ref={timerRef} className="tabular-nums font-normal text-white/70 text-[12px]">
                    0.0s / 4.0s
                  </span>
                </span>
              ) : isEvaluating ? (
                <span className="text-[13.5px] font-semibold" style={{ color: KEY_BLUE }}>
                  {evalPhase === 'uploading' ? (
                    'Sending…'
                  ) : (
                    <>
                      Grading your <span className="font-cn">{vocab.hanzi}</span>…
                    </>
                  )}
                </span>
              ) : (
                <button
                  onMouseDown={startRecording}
                  onMouseUp={stopRecording}
                  onMouseLeave={stopRecording}
                  onTouchStart={startRecording}
                  onTouchEnd={stopRecording}
                  className="text-[13.5px] text-white flex items-center cursor-pointer hover:text-white/80"
                  title="Hold SPACE (or hold this) and speak"
                >
                  <Mic className="w-3.5 h-3.5 mr-1.5 text-white/70" />
                  Hold <GtaKey>SPACE</GtaKey> to {evalResult ? 'try again' : 'speak'}
                </button>
              )}
              {showResult ? (
                <span
                  key={scorePct + (evalResult?.heard || '')}
                  className="text-[26px] leading-none tabular-nums"
                  style={{ color: pass ? KEY_GREEN : KEY_RED, fontFamily: GTA_DISPLAY, animation: 'gt-pop 300ms cubic-bezier(0.2,0.9,0.3,1.3) both' }}
                >
                  {scorePct}%
                </span>
              ) : canSpeak && !isRecording && !isEvaluating && !test ? (
                <button onClick={doContinue} className="text-[11.5px] text-white/45 hover:text-white cursor-pointer">
                  Continue ›
                </button>
              ) : null}
            </div>

            {/* LED accuracy meter: live mic level while recording, sweep while grading, score after */}
            <div className="relative mt-1.5 h-[10px]">
              <div className="grid gap-[2px] h-full" style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}>
                {Array.from({ length: 16 }).map((_, i) => {
                  const active = (showResult || stage === 'passed') && i < litSegments;
                  return (
                    <div
                      key={i}
                      style={{
                        background: active ? (pass ? KEY_GREEN : KEY_RED) : 'rgba(255,255,255,0.13)',
                        transition: 'background-color 120ms',
                        transitionDelay: active ? `${i * 40}ms` : '0ms',
                      }}
                    />
                  );
                })}
              </div>
              {isRecording && (
                <div
                  ref={levelRef}
                  className="absolute inset-0 origin-left"
                  style={{ background: `linear-gradient(90deg, ${KEY_GREEN}, ${KEY_YELLOW} 70%, ${KEY_RED})`, transform: 'scaleX(0)', willChange: 'transform' }}
                />
              )}
              {isEvaluating && (
                <div className="absolute inset-0 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 w-2/5"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${KEY_BLUE}, transparent)`,
                      animation: 'gt-shimmer 0.9s linear infinite',
                      willChange: 'transform',
                    }}
                  />
                </div>
              )}
              {/* 70% pass notch */}
              <div className="absolute -top-[3px] -bottom-[3px] w-[2px] bg-white" style={{ left: 'calc(70% - 1px)' }} title={`${PASS_THRESHOLD}% to pass`} />
            </div>
            <div className="flex justify-between text-[10px] text-white/40 mt-1 leading-none">
              <span>Pronunciation</span>
              <span>{PASS_THRESHOLD}% to pass</span>
            </div>

            {evalResult && stage !== 'passed' && (
              <div className="text-[12.5px] leading-snug mt-2 text-white">
                <FeedbackLine text={evalResult.feedback} />
              </div>
            )}
            {showResult && stage !== 'passed' && !test && (
              <div className="flex justify-end mt-1">
                <button onClick={doContinue} className="text-[11.5px] text-white/45 hover:text-white cursor-pointer">
                  Continue ›
                </button>
              </div>
            )}
            {micError && (
              <div className="text-[12px] mt-2" style={{ color: KEY_RED }}>
                {micError}
              </div>
            )}
          </div>
        )}

        {/* Recall check: GTA list with number keys */}
        {stage === 'choice' && (
          <div className="pb-2">
            <div className="px-3.5 pt-2 pb-2 text-[13.5px] leading-snug">
              Which one means <span style={{ color: KEY_YELLOW }} className="font-semibold">{vocab.english}</span>?
            </div>
            {choices.map((c, idx) => (
              <button
                key={c.hanzi}
                onClick={() => handlePick(c)}
                className={`w-full h-[36px] px-3.5 flex items-center gap-3 text-left cursor-pointer ${
                  wrongChoice === c.hanzi ? 'text-white' : 'text-white hover:bg-white hover:text-black'
                }`}
                style={wrongChoice === c.hanzi ? { background: 'rgba(224,50,50,0.55)' } : undefined}
              >
                <GtaKey>{String(idx + 1)}</GtaKey>
                <span className="text-[22px] font-cn font-bold leading-none">{c.hanzi}</span>
              </button>
            ))}
            {wrongChoice && (
              <div className="px-3.5 pt-1.5 text-[12px]" style={{ color: KEY_RED }}>
                Not that one. Try again.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/** Highlights pinyin syllables and hanzi in the grader's feedback, GTA keyword style. */
const FeedbackLine: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(/([一-鿿]+|[a-zA-Züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]*[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ][a-zA-Zü]*)/g);
  return (
    <>
      {parts.map((p, i) =>
        !p ? null : /[一-鿿]/.test(p) ? (
          <span key={i} className="font-cn font-bold">
            {p}
          </span>
        ) : i % 2 === 1 ? (
          <span key={i} style={{ color: KEY_YELLOW }} className="font-semibold">
            {p}
          </span>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        )
      )}
    </>
  );
};
