import React from 'react';
import { BookOpen, CheckCircle2, Sparkles, Volume2, X } from 'lucide-react';
import { MasteryState, VOCAB_LIST } from '../data/vocab';
import { playMandarinPronunciation } from '../services/geminiClient';

interface VocabNotebookProps {
  mastery: Record<string, MasteryState>;
  onClose: () => void;
  onPracticeWord: (vocabId: string) => void;
}

export const VocabNotebook: React.FC<VocabNotebookProps> = ({
  mastery,
  onClose,
  onPracticeWord,
}) => {
  const learnedCount = VOCAB_LIST.filter(
    (v) => mastery[v.id] && mastery[v.id] !== 'unseen'
  ).length;
  const masteredCount = VOCAB_LIST.filter((v) => mastery[v.id] === 'mastered').length;

  const badgeStyle = (state: MasteryState) => {
    switch (state) {
      case 'mastered':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      case 'practiced':
        return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
      case 'taught':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      default:
        return 'bg-stone-800 text-stone-500 border-stone-700';
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-stone-950/95 backdrop-blur-xl border-l border-amber-500/30 shadow-2xl flex flex-col">
      <div className="px-5 py-4 border-b border-stone-800 flex items-center justify-between bg-gradient-to-r from-red-950/80 to-stone-950">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-amber-400" />
          <div>
            <h2 className="font-bold text-base">Chinatown Mandarin Passport</h2>
            <p className="text-xs text-stone-400">
              {learnedCount}/{VOCAB_LIST.length} learned · {masteredCount} mastered
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded-xl hover:bg-white/10 text-stone-300 transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Progress Bar */}
      <div className="px-5 py-3 border-b border-stone-800/80 bg-stone-900/50">
        <div className="h-2 rounded-full bg-stone-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-500"
            style={{ width: `${Math.round((learnedCount / VOCAB_LIST.length) * 100)}%` }}
          />
        </div>
        <p className="text-[11px] text-stone-400 mt-1.5">
          Every word is taught before it is ever tested. Click any word to hear Gemini TTS or
          practice!
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {VOCAB_LIST.map((v) => {
          const st: MasteryState = mastery[v.id] || 'unseen';
          return (
            <div
              key={v.id}
              className="flex items-center justify-between p-3 rounded-2xl bg-stone-900/80 border border-stone-800 hover:border-amber-500/40 transition"
            >
              <div className="flex items-center gap-3">
                <button
                  onClick={() => playMandarinPronunciation(v.hanzi, v.pinyin)}
                  className="w-11 h-11 rounded-xl bg-stone-800 hover:bg-amber-500/20 border border-stone-700 flex items-center justify-center text-xl font-cn font-black text-white transition"
                  title="Listen"
                >
                  {v.hanzi}
                </button>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-amber-300">{v.pinyin}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full border font-semibold uppercase ${badgeStyle(
                        st
                      )}`}
                    >
                      {st}
                    </span>
                  </div>
                  <div className="text-xs text-stone-300">{v.english}</div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => playMandarinPronunciation(v.hanzi, v.pinyin)}
                  className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 transition"
                  title="Play native Mandarin audio"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onPracticeWord(v.id)}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/35 text-amber-200 text-xs font-semibold flex items-center gap-1 transition"
                >
                  {st === 'mastered' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {st === 'unseen' ? 'Learn' : 'Test'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
