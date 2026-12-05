import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Mic,
  MicOff,
  Power,
  Volume2,
  X,
} from 'lucide-react';
import { MasteryState, VOCAB_MAP, VocabItem } from '../data/vocab';
import {
  evaluateSpokenMandarin,
  fetchNpcChat,
  playMandarinPronunciation,
  SpeechEvalResult,
} from '../services/geminiClient';
import { InteractableKind } from '../game/worldBuilder';

export interface ActiveInteraction {
  entityId: string;
  kind: InteractableKind;
  name: string;
  cnName: string;
  vocabIds: string[];
  menuVocabIds?: string[];
  persona?: string;
  colorVocabId?: string;
  forcedVocabId?: string;
}

interface InteractionModalProps {
  interaction: ActiveInteraction;
  mastery: Record<string, MasteryState>;
  onMarkWord: (vocabId: string, state: MasteryState) => void;
  onCompleteAction: (interaction: ActiveInteraction, vocabId: string) => void;
  onSnapPostcard?: (sceneDesc: string, vocab: VocabItem) => void;
  onClose: () => void;
}

const ToneMeter: React.FC<{ tone: number }> = ({ tone }) => {
  const specs: Record<number, { d: string; label: string; color: string }> = {
    1: { d: 'M4 8 L30 8', label: '1ST FLAT', color: '#38bdf8' },
    2: { d: 'M4 21 L30 6', label: '2ND RISE', color: '#4ade80' },
    3: { d: 'M4 12 Q17 25 30 10', label: '3RD DIP', color: '#facc15' },
    4: { d: 'M4 6 L30 21', label: '4TH FALL', color: '#f87171' },
    0: { d: 'M12 14 L22 14', label: 'NEUTRAL', color: '#a1a1aa' },
  };
  const s = specs[tone] || specs[0];
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-black/60 border border-white/20 text-[10px] font-black tracking-wider text-zinc-200">
      <svg width="28" height="18" viewBox="0 0 34 26">
        <path d={s.d} fill="none" stroke={s.color} strokeWidth="3.2" strokeLinecap="round" />
      </svg>
      {s.label}
    </span>
  );
};

export const InteractionModal: React.FC<InteractionModalProps> = ({
  interaction,
  mastery,
  onMarkWord,
  onCompleteAction,
  onSnapPostcard,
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

  // STRICT TEACH-FIRST ENGINE: never test an unseen word!
  const [challengeStage, setChallengeStage] = useState<'teach' | 'quiz-choice' | 'quiz-speak' | 'done'>(
    () => {
      if (wordState === 'unseen') return 'teach';
      const hash = interaction.entityId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
      return hash % 2 === 0 ? 'quiz-choice' : 'quiz-speak';
    }
  );

  const switchVocab = (newId: string) => {
    setSelectedVocabId(newId);
    setEvalResult(null);
    setWrongChoice(null);
    setPeekHint(false);
    const st = mastery[newId] || 'unseen';
    setChallengeStage(st === 'unseen' ? 'teach' : 'quiz-choice');
  };

  const choices = useMemo(() => {
    const all = [
      { hanzi: vocab.hanzi, pinyin: vocab.pinyin, english: vocab.english, isCorrect: true },
      ...vocab.distractors.slice(0, 3).map((d) => ({ ...d, isCorrect: false })),
    ];
    return all.sort(
      (a, b) =>
        (a.hanzi.charCodeAt(0) + interaction.entityId.length) % 7 -
        (b.hanzi.charCodeAt(0) + interaction.entityId.length) % 7
    );
  }, [vocab, interaction.entityId]);

  const [wrongChoice, setWrongChoice] = useState<string | null>(null);
  const [peekHint, setPeekHint] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalResult, setEvalResult] = useState<SpeechEvalResult | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [npcGreeting, setNpcGreeting] = useState<{ cn: string; pinyin: string; en: string } | null>(
    null
  );

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    if (challengeStage === 'teach') {
      playMandarinPronunciation(vocab.hanzi, vocab.pinyin);
    }
  }, [vocab.id, challengeStage]);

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
      userMessage:
        wordState === 'unseen'
          ? `First time encountering ${vocab.hanzi} (${vocab.english})`
          : `Returning player who already learned ${vocab.hanzi}`,
    })
      .then((res) => {
        if (!cancelled && res.cn) setNpcGreeting(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [interaction.entityId]);

  const startRecording = async () => {
    setMicError(null);
    setEvalResult(null);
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
        if (blob.size < 400) {
          setMicError('Hold the button slightly longer while speaking!');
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
          if (result.passed) {
            const nextMastery: MasteryState =
              wordState === 'unseen'
                ? 'taught'
                : result.toneScore >= 75
                  ? 'mastered'
                  : 'practiced';
            onMarkWord(vocab.id, nextMastery);
            setChallengeStage('done');
            if (result.npcReplyCn) playMandarinPronunciation(result.npcReplyCn);
          }
        } catch {
          setMicError('Audio check unavailable — use the quick action button below.');
        } finally {
          setIsEvaluating(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setMicError('Mic blocked — allow microphone access or use the button below.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleChoiceClick = (choice: { hanzi: string; isCorrect: boolean }) => {
    if (choice.isCorrect) {
      setWrongChoice(null);
      playMandarinPronunciation(vocab.hanzi, vocab.pinyin);
      setChallengeStage('quiz-speak');
    } else {
      setWrongChoice(choice.hanzi);
    }
  };

  const handleQuickPass = () => {
    onMarkWord(vocab.id, wordState === 'unseen' ? 'taught' : 'practiced');
    onCompleteAction(interaction, vocab.id);
  };

  const isVehicle = interaction.kind === 'vehicle';
  const isStall = interaction.kind === 'stall';

  // Skeuomorphic theme per in-world object (NO generic AI SaaS cards!)
  const frameClass = isVehicle
    ? 'bg-gradient-to-b from-[#1f232a] via-[#12151a] to-[#0a0c10] border-2 border-[#525866] shadow-[0_24px_60px_rgba(0,0,0,0.9),inset_0_1px_1px_rgba(255,255,255,0.2)]'
    : isStall
      ? 'bg-gradient-to-b from-[#450a0a] via-[#1c1412] to-[#120d0c] border-4 border-[#d4d4d8] shadow-[0_24px_60px_rgba(0,0,0,0.9),inset_0_0_30px_rgba(251,191,36,0.12)]'
      : 'bg-[#0e1013]/95 border-t-4 border-[#facc15] border-x border-b border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.9)]';

  const actionLabel = isVehicle
    ? `IGNITE & DRIVE ${interaction.name.toUpperCase()}`
    : isStall
      ? `COLLECT ${vocab.hanzi} (${vocab.english.toUpperCase()})`
      : interaction.kind === 'npc'
        ? `SHAKE HANDS · 握手`
        : interaction.kind === 'seat'
          ? `TAKE SEAT · 坐`
          : `CONTINUE`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4">
      <div className={`w-full max-w-lg text-white overflow-hidden ${frameClass}`}>
        {/* Skeuomorphic Top Plate */}
        <div
          className={`px-5 py-3.5 flex items-center justify-between border-b ${
            isStall
              ? 'bg-gradient-to-r from-[#991b1b] via-[#b91c1c] to-[#7f1d1d] border-amber-400/60'
              : isVehicle
                ? 'bg-gradient-to-r from-[#27272a] via-[#18181b] to-[#27272a] border-zinc-600'
                : 'bg-black/80 border-white/15'
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-base tracking-wide uppercase">
                {interaction.name}
              </span>
              <span className="text-[10px] font-black tracking-widest px-2 py-0.5 bg-black/60 border border-amber-400/50 text-amber-300">
                {wordState === 'unseen' ? 'LEARN' : 'TEST'}
              </span>
            </div>
            <div className="text-xs font-cn text-amber-200/90 mt-0.5">{interaction.cnName}</div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 bg-black/40 hover:bg-black/70 border border-white/15 text-zinc-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Backlit Hawker Menu Board for Maxwell Stalls */}
          {isStall && interaction.menuVocabIds && (
            <div className="bg-black/45 border border-amber-400/35 p-3">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-amber-300 mb-2">
                <span>HAWKER MENU LIGHTBOX · SELECT DISH</span>
                <span className="font-cn">菜单</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {interaction.menuVocabIds.map((mId) => {
                  const item = VOCAB_MAP[mId];
                  if (!item) return null;
                  const learned = mastery[mId] && mastery[mId] !== 'unseen';
                  const active = selectedVocabId === mId;
                  return (
                    <button
                      key={mId}
                      onClick={() => switchVocab(mId)}
                      className={`p-2 border-2 text-left transition cursor-pointer ${
                        active
                          ? 'bg-amber-500/25 border-amber-400'
                          : 'bg-black/50 border-zinc-700 hover:border-zinc-500'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xl font-cn font-black text-amber-200">
                          {item.hanzi}
                        </span>
                        {learned && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                      </div>
                      <div className="text-[11px] font-bold text-white">{item.pinyin}</div>
                      <div className="text-[10px] text-zinc-400 truncate">{item.english}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Chinatown Local Subtitle Box */}
          {npcGreeting && (
            <div className="bg-black/70 border-l-4 border-amber-400 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-base font-cn font-bold text-white">{npcGreeting.cn}</div>
                <div className="text-xs text-amber-300">{npcGreeting.pinyin}</div>
                <div className="text-xs text-zinc-300 italic">"{npcGreeting.en}"</div>
              </div>
              <button
                onClick={() => playMandarinPronunciation(npcGreeting.cn)}
                className="p-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-amber-300 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TEACH STAGE */}
          {challengeStage === 'teach' && (
            <div className="space-y-3">
              <div className="bg-black/55 border border-white/15 p-5 text-center relative">
                <button
                  onClick={() => playMandarinPronunciation(vocab.hanzi, vocab.pinyin)}
                  className="absolute top-3 right-3 px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 border border-amber-400/50 text-amber-300 text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Audio
                </button>
                <div className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-400">
                  NEW MANDARIN EXPRESSION
                </div>
                <div className="text-6xl font-cn font-black text-white my-2 drop-shadow">
                  {vocab.hanzi}
                </div>
                <div className="text-2xl font-extrabold text-amber-300">{vocab.pinyin}</div>
                <div className="text-sm text-zinc-300 mt-0.5 uppercase tracking-wide font-semibold">
                  {vocab.english}
                </div>
                <div className="flex flex-wrap justify-center gap-1.5 mt-3">
                  {vocab.tones.map((t, i) => (
                    <ToneMeter key={i} tone={t} />
                  ))}
                </div>
              </div>

              <div className="bg-black/45 border border-white/10 p-3 text-xs space-y-1">
                <div className="text-zinc-200">
                  <strong className="text-amber-300">TONE:</strong> {vocab.hint}
                </div>
                <div className="text-zinc-400">
                  <strong className="text-emerald-400">CHINATOWN:</strong> {vocab.singaporeNote}
                </div>
              </div>
            </div>
          )}

          {/* MULTIPLE CHOICE TEST (ONLY AFTER ALREADY TAUGHT!) */}
          {challengeStage === 'quiz-choice' && (
            <div className="space-y-3.5">
              <div className="text-center">
                <div className="text-[10px] font-black uppercase tracking-[0.22em] text-emerald-400">
                  {isVehicle ? 'KEYFOB SECURITY CHECK' : 'STREET MEMORY CHECK'}
                </div>
                <h3 className="text-lg font-extrabold mt-1">
                  Select <span className="text-amber-300">"{vocab.english}"</span> to proceed
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {choices.map((c) => {
                  const isWrong = wrongChoice === c.hanzi;
                  return (
                    <button
                      key={c.hanzi}
                      onClick={() => handleChoiceClick(c)}
                      className={`p-4 border-2 text-center transition cursor-pointer ${
                        isWrong
                          ? 'bg-red-950/75 border-red-500 text-red-200'
                          : 'bg-black/60 hover:bg-zinc-800 border-zinc-600 hover:border-amber-400'
                      }`}
                    >
                      <div className="text-4xl font-cn font-black">{c.hanzi}</div>
                      {peekHint && <div className="text-xs text-amber-300 mt-1">{c.pinyin}</div>}
                    </button>
                  );
                })}
              </div>

              {wrongChoice && (
                <p className="text-center text-xs text-red-400 font-bold">
                  Not {wrongChoice} — try again!
                </p>
              )}

              <div className="text-center">
                <button
                  onClick={() => setPeekHint((v) => !v)}
                  className="text-[11px] text-zinc-400 hover:text-amber-300 underline cursor-pointer"
                >
                  {peekHint ? 'Hide Pinyin' : 'Peek Pinyin'}
                </button>
              </div>
            </div>
          )}

          {/* SPEAK TO CONFIRM */}
          {challengeStage === 'quiz-speak' && (
            <div className="bg-black/60 border-2 border-emerald-500/60 p-5 text-center space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-[0.22em] text-emerald-400">
                CORRECT · NOW SAY IT OUT LOUD
              </div>
              <div className="text-5xl font-cn font-black text-white">{vocab.hanzi}</div>
              <div className="text-xl font-bold text-amber-300">
                {peekHint || wordState === 'taught' ? vocab.pinyin : 'Speak from memory'}
              </div>
              <div className="flex justify-center gap-3 pt-2">
                <button
                  onClick={() => playMandarinPronunciation(vocab.hanzi, vocab.pinyin)}
                  className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-bold text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Hear
                </button>
                <button
                  onClick={() => setPeekHint(true)}
                  className="text-[11px] text-zinc-400 hover:text-white underline cursor-pointer"
                >
                  Show Pinyin
                </button>
              </div>
            </div>
          )}

          {/* GEMINI 4 TONE EVALUATION READOUT */}
          {evalResult && (
            <div
              className={`p-3.5 border-l-4 bg-black/75 ${
                evalResult.passed ? 'border-emerald-400' : 'border-amber-400'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider mb-1">
                <span className={evalResult.passed ? 'text-emerald-400' : 'text-amber-300'}>
                  {evalResult.passed ? 'PASSED' : 'TRY ONCE MORE'}
                </span>
                <span className="text-amber-300">TONE SCORE: {evalResult.toneScore}%</span>
              </div>
              <p className="text-xs text-zinc-200">{evalResult.feedback}</p>
              {evalResult.npcReplyCn && (
                <div className="mt-1.5 pt-1.5 border-t border-white/10 text-xs text-emerald-300">
                  <strong className="font-cn text-sm">{evalResult.npcReplyCn}</strong> —{' '}
                  {evalResult.npcReplyEn}
                </div>
              )}
            </div>
          )}

          {micError && (
            <div className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 px-3 py-2">
              {micError}
            </div>
          )}

          {/* TACTILE VOICE IGNITION / SPEAK BUTTON */}
          {challengeStage !== 'quiz-choice' && challengeStage !== 'done' && (
            <div className="space-y-2">
              <button
                onMouseDown={startRecording}
                onMouseUp={stopRecording}
                onTouchStart={startRecording}
                onTouchEnd={stopRecording}
                disabled={isEvaluating}
                className={`w-full py-3.5 font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2.5 border-2 transition cursor-pointer ${
                  isRecording
                    ? 'bg-red-600 border-red-300 text-white'
                    : isVehicle
                      ? 'bg-gradient-to-b from-red-600 to-red-800 hover:from-red-500 hover:to-red-700 border-zinc-400 text-white shadow-[0_6px_18px_rgba(220,38,38,0.45)]'
                      : 'bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 border-amber-200 text-stone-950'
                }`}
              >
                {isRecording ? (
                  <>
                    <MicOff className="w-5 h-5 animate-pulse" />
                    LISTENING... RELEASE TO CHECK
                  </>
                ) : isEvaluating ? (
                  <>ANALYZING MANDARIN TONE...</>
                ) : isVehicle ? (
                  <>
                    <Power className="w-5 h-5" />
                    HOLD ENGINE VOICE START: "{vocab.hanzi}" ({vocab.pinyin})
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" />
                    HOLD TO SAY "{vocab.hanzi}" ({vocab.pinyin})
                  </>
                )}
              </button>

              <button
                onClick={handleQuickPass}
                className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
              >
                {wordState === 'unseen' ? `SAVE WORD & ${actionLabel}` : `SKIP MIC & ${actionLabel}`}
              </button>
            </div>
          )}

          {/* SUCCESS + SNAPMATIC POSTCARD TRIGGER! */}
          {challengeStage === 'done' && (
            <div className="space-y-2">
              <button
                onClick={() => onCompleteAction(interaction, vocab.id)}
                className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5" />
                {actionLabel}
              </button>

              {onSnapPostcard && (
                <button
                  onClick={() =>
                    onSnapPostcard(
                      `Celebrating mastering ${vocab.hanzi} (${vocab.english}) at ${interaction.name}, Chinatown Singapore`,
                      vocab
                    )
                  }
                  className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-amber-300 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Snap GTA Postcard of This Moment (Gemini Image)
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
