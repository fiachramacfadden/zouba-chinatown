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
}

interface GtaTopLeftMenuProps {
  interaction: ActiveInteraction;
  mastery: Record<string, MasteryState>;
  onMarkWord: (vocabId: string, state: MasteryState) => void;
  onCompleteAction: (interaction: ActiveInteraction, vocabId: string) => void;
  onClose: () => void;
}

const PASS_THRESHOLD = 65;

/**
 * Tactile Skeuomorphic Rockstar GTA V Top-Left Interaction Card
 * - Brushed gunmetal & obsidian smoked glass housing (zero center-screen blur!)
 * - Recessed 16-segment hardware LED VU / Pronunciation Accuracy Meter (65% pass notch)
 * - Sculpted physical Push-to-Talk microphone paddle & 3D keycaps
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

  const [stage, setStage] = useState<'teach' | 'choice' | 'speak' | 'passed'>(() => {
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
  const [evalResult, setEvalResult] = useState<SpeechEvalResult | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [npcLine, setNpcLine] = useState<{ cn: string; pinyin: string; en: string } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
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
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 350) {
          setMicError('Hold Space slightly longer while speaking.');
          return;
        }
        setIsEvaluating(true);
        try {
          const result = await evaluateSpokenMandarin({
            audioBlob: blob,
            targetHanzi: vocab.hanzi,
            targetPinyin: vocab.pinyin,
            targetEnglish: vocab.english,
            context: `${interaction.name} in Chinatown, Singapore`,
          });
          setEvalResult(result);
          const score = Number(result.toneScore ?? 0);
          if (score >= PASS_THRESHOLD || (result.passed && score >= 60)) {
            onMarkWord(
              vocab.id,
              wordState === 'unseen' ? 'taught' : score >= 82 ? 'mastered' : 'practiced'
            );
            setStage('passed');
            if (result.npcReplyCn) playMandarinPronunciation(result.npcReplyCn);
            setTimeout(() => onCompleteAction(interaction, vocab.id), 900);
          }
        } catch {
          setMicError('Audio check busy — try again or click Continue.');
        } finally {
          setIsEvaluating(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setMicError('Microphone unavailable — allow mic or click Continue.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        onClose();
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

  return (
    <div
      className="fixed top-4 left-4 z-40 w-[324px] select-none pointer-events-auto rounded-[6px] overflow-hidden"
      style={{
        background: 'rgba(11, 13, 17, 0.92)',
        boxShadow: '0 18px 40px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,255,255,0.14)',
        border: '1px solid rgba(255,255,255,0.14)',
      }}
    >
      {/* Brushed Anodized Metal Header */}
      <div
        className="px-4 py-3 flex items-center justify-between border-b border-white/10"
        style={{
          background: 'linear-gradient(180deg, #232730 0%, #14171d 100%)',
        }}
      >
        <div className="min-w-0">
          <div className="text-[15px] font-semibold text-white leading-snug truncate">
            {interaction.name}
          </div>
          <div className="text-xs font-cn text-zinc-400 truncate mt-0.5">{interaction.cnName}</div>
        </div>
        <button
          onClick={onClose}
          className="w-6 h-6 rounded flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          title="Close (Esc)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Subtle Rockstar Sub-strip */}
      <div className="bg-[#090b0e] px-4 py-1.5 flex items-center justify-between text-[11px] text-zinc-400 border-b border-white/8">
        <span>
          {stage === 'teach'
            ? 'New expression'
            : stage === 'choice'
              ? 'Recall check'
              : stage === 'speak'
                ? 'Pronunciation check'
                : 'Verified'}
        </span>
        <span className="font-mono text-[10px] text-zinc-500">Target ≥ {PASS_THRESHOLD}%</span>
      </div>

      {/* Hawker Menu Items (Clean GTA V White Selection Bar) */}
      {interaction.menuVocabIds && interaction.menuVocabIds.length > 0 && (
        <div className="divide-y divide-white/5 border-b border-white/10">
          {interaction.menuVocabIds.map((mId) => {
            const item = VOCAB_MAP[mId];
            if (!item) return null;
            const selected = selectedVocabId === mId;
            const learned = mastery[mId] && mastery[mId] !== 'unseen';
            return (
              <button
                key={mId}
                onClick={() => switchVocab(mId)}
                className={`w-full px-4 py-2 flex items-center justify-between text-left text-xs transition cursor-pointer ${
                  selected ? 'bg-white text-zinc-950 font-semibold' : 'text-zinc-200 hover:bg-white/8'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="font-cn text-sm font-bold">{item.hanzi}</span>
                  <span>{item.english}</span>
                </span>
                <span className={`text-[11px] ${selected ? 'text-zinc-600' : 'text-zinc-400'}`}>
                  {item.pinyin} {learned ? '· ✓' : ''}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Local Chinatown Greeting Line */}
      {npcLine && (
        <div className="px-4 py-2.5 bg-white/[0.03] border-b border-white/8 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-cn font-medium text-zinc-100 truncate">{npcLine.cn}</div>
            <div className="text-[11px] text-zinc-400 truncate">“{npcLine.en}”</div>
          </div>
          <button
            onClick={() => playMandarinPronunciation(npcLine.cn)}
            className="w-7 h-7 rounded bg-white/8 hover:bg-white/15 flex items-center justify-center text-zinc-200 shrink-0 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TEACH / SPEAK PANEL WITH RECESSED 16-LED HARDWARE ACCURACY METER */}
      {(stage === 'teach' || stage === 'speak' || stage === 'passed') && (
        <div className="px-4 py-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-3xl font-cn font-bold text-white leading-none">
                  {vocab.hanzi}
                </span>
                <span className="text-base font-medium text-zinc-200">{vocab.pinyin}</span>
              </div>
              <div className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                <span className="text-zinc-200 font-medium">{vocab.english}</span> · {vocab.hint}
              </div>
            </div>
            <button
              onClick={() => playMandarinPronunciation(vocab.hanzi, vocab.pinyin)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-200 cursor-pointer shrink-0"
              style={{
                background: 'linear-gradient(180deg, #27272a 0%, #18181b 100%)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 2px 5px rgba(0,0,0,0.6)',
                border: '1px solid rgba(255,255,255,0.12)',
              }}
              title="Listen"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>

          {/* Skeuomorphic Recessed 16-LED Hardware Pronunciation Meter */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">Pronunciation accuracy</span>
              <span
                className={`font-mono font-semibold ${
                  evalResult
                    ? scorePct >= PASS_THRESHOLD
                      ? 'text-[#5cb874]'
                      : 'text-amber-300'
                    : 'text-zinc-500'
                }`}
              >
                {evalResult ? `${scorePct}%` : isRecording ? 'Listening…' : '—'}
              </span>
            </div>

            <div
              className="relative p-1.5 rounded-[4px] grid grid-cols-16 gap-[3px]"
              style={{
                background: '#060709',
                boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.95), 0 1px 0 rgba(255,255,255,0.07)',
                gridTemplateColumns: 'repeat(16, minmax(0, 1fr))',
              }}
            >
              {Array.from({ length: 16 }).map((_, i) => {
                const active = evalResult && i < litSegments;
                const passZone = i >= 10; // ~65%+
                return (
                  <div
                    key={i}
                    className="h-2.5 rounded-[1.5px] transition-colors duration-200"
                    style={{
                      background: active
                        ? passZone
                          ? '#4ade80'
                          : '#fbbf24'
                        : i === 10
                          ? '#3f3f46'
                          : '#18181b',
                      boxShadow: active
                        ? passZone
                          ? '0 0 6px rgba(74,222,128,0.55)'
                          : '0 0 5px rgba(251,191,36,0.45)'
                        : 'none',
                    }}
                  />
                );
              })}
            </div>

            {evalResult && (
              <div className="text-[11.5px] text-zinc-300 leading-snug pt-0.5">
                {evalResult.feedback}
              </div>
            )}
            {micError && <div className="text-[11px] text-red-400">{micError}</div>}
          </div>
        </div>
      )}

      {/* RECALL MULTIPLE CHOICE ROWS */}
      {stage === 'choice' && (
        <div className="py-1 divide-y divide-white/5">
          <div className="px-4 py-2.5 text-xs text-zinc-300">
            Select <span className="text-white font-semibold">“{vocab.english}”</span>:
          </div>
          {choices.map((c, idx) => (
            <button
              key={c.hanzi}
              onClick={() => handlePick(c)}
              className={`w-full px-4 py-2.5 flex items-center justify-between text-left transition cursor-pointer ${
                wrongChoice === c.hanzi
                  ? 'bg-red-950/60 text-red-200'
                  : 'hover:bg-white hover:text-zinc-950 text-zinc-100'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className="text-[11px] font-mono opacity-55">{idx + 1}</span>
                <span className="text-xl font-cn font-bold">{c.hanzi}</span>
              </span>
              <span className="text-[11px] opacity-60">Choose</span>
            </button>
          ))}
        </div>
      )}

      {/* TACTILE PUSH-TO-TALK PADDLE BAR */}
      {stage !== 'choice' && (
        <div className="p-2.5 bg-[#080a0d] border-t border-white/8 flex items-center gap-2">
          {stage === 'passed' ? (
            <div className="w-full py-2 rounded-[4px] bg-[#5cb874] text-zinc-950 font-semibold text-xs flex items-center justify-center gap-1.5">
              <Check className="w-4 h-4" /> Passed ({scorePct}%)
            </div>
          ) : (
            <>
              <button
                onMouseDown={startRecording}
                onMouseUp={stopRecording}
                onTouchStart={startRecording}
                onTouchEnd={stopRecording}
                disabled={isEvaluating}
                className="flex-1 py-2 px-3 rounded-[4px] text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                style={
                  isRecording
                    ? {
                        background: 'linear-gradient(180deg, #dc2626 0%, #991b1b 100%)',
                        color: '#ffffff',
                        boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.6)',
                      }
                    : {
                        background: 'linear-gradient(180deg, #f4f4f5 0%, #d4d4d8 100%)',
                        color: '#09090b',
                        boxShadow: '0 2px 0 #71717a, inset 0 1px 0 #ffffff',
                      }
                }
              >
                <Mic className={`w-3.5 h-3.5 ${isRecording ? 'animate-pulse' : ''}`} />
                {isRecording
                  ? 'Release Space to score'
                  : isEvaluating
                    ? 'Scoring pronunciation…'
                    : `Hold Space · Speak ${vocab.hanzi}`}
              </button>
              <button
                onClick={() => {
                  onMarkWord(vocab.id, wordState === 'unseen' ? 'taught' : 'practiced');
                  onCompleteAction(interaction, vocab.id);
                }}
                className="px-3 py-2 rounded-[4px] text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer"
                style={{
                  background: 'linear-gradient(180deg, #27272a 0%, #18181b 100%)',
                  boxShadow: '0 2px 0 #09090b, inset 0 1px 0 rgba(255,255,255,0.12)',
                }}
              >
                Continue
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
