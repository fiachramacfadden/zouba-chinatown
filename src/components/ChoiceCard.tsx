import React, { useEffect, useState } from 'react';
import type { QuizDef } from '../game/progression';

interface Props {
  quiz: QuizDef;
  onAnswer: (correct: boolean) => void;
  onClose: () => void;
}

/** GTA-style multiple-choice card: dark panel, big hanzi, keys 1-4 or click. */
export const ChoiceCard: React.FC<Props> = ({ quiz, onAnswer, onClose }) => {
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => setPicked(null), [quiz]);

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    const ok = i === quiz.correctIndex;
    setTimeout(() => onAnswer(ok), ok ? 650 : 900);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'].indexOf(e.code);
      if (n >= 0) {
        e.preventDefault();
        e.stopPropagation();
        choose(n % 4);
      } else if (e.code === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center pointer-events-none">
      <div
        className="pointer-events-auto w-[min(560px,92vw)] px-6 py-5 select-none"
        style={{
          background: 'rgba(8, 10, 14, 0.92)',
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 24px 60px rgba(0,0,0,0.8)',
        }}
      >
        <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-pink-400">{quiz.title}</div>
        <div className="mt-1 text-[19px] font-semibold text-white">{quiz.prompt}</div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {quiz.options.map((opt, i) => {
            const isPicked = picked === i;
            const reveal = picked !== null;
            const good = i === quiz.correctIndex;
            const bg = reveal
              ? good
                ? 'rgba(34,197,94,0.28)'
                : isPicked
                  ? 'rgba(239,68,68,0.3)'
                  : 'rgba(255,255,255,0.04)'
              : 'rgba(255,255,255,0.06)';
            return (
              <button
                key={i}
                onClick={() => choose(i)}
                className="relative flex items-center gap-4 px-4 py-3 text-left cursor-pointer hover:bg-white/10 transition-colors"
                style={{ background: bg, border: '1px solid rgba(255,255,255,0.1)' }}
              >
                <span
                  className="inline-flex items-center justify-center w-7 h-7 text-[13px] font-bold text-zinc-900 rounded-[4px]"
                  style={{
                    background: 'linear-gradient(180deg, #fafafa 0%, #d4d4d8 100%)',
                    boxShadow: '0 2px 0 #71717a',
                  }}
                >
                  {i + 1}
                </span>
                <span
                  className="font-cn leading-none text-white whitespace-nowrap"
                  style={{ fontSize: opt.hanzi.length <= 2 ? 40 : opt.hanzi.length <= 3 ? 32 : 24 }}
                >
                  {opt.hanzi}
                </span>
                {reveal && (
                  <span className="ml-auto text-right text-[11px] text-zinc-300 leading-tight">
                    {opt.pinyin}
                    <br />
                    {opt.english}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 text-[11px] text-zinc-500">Press 1–4 or click · Esc to cancel</div>
      </div>
    </div>
  );
};
