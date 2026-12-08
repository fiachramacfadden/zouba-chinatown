import { phrasebook } from '../learn/phrasebook';
import React, { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { QuizDef } from '../game/progression';
import { listen, playMandarinPronunciation } from '../services/geminiClient';

interface Props {
  quiz: QuizDef;
  onAnswer: (correct: boolean, index: number) => void;
  onClose: () => void;
}

const CSS = `
@keyframes cc-in { 0% { transform: translateY(10px) scale(0.97); opacity: 0 } 100% { transform: none; opacity: 1 } }
@keyframes cc-shake { 0%,100% { transform: none } 20% { transform: translateX(-8px) } 40% { transform: translateX(7px) } 60% { transform: translateX(-5px) } 80% { transform: translateX(3px) } }
@media (prefers-reduced-motion: reduce) { .cc-card { animation-duration: 1ms !important } }
`;

/** A shop signboard with the asked-about character lit up. */
const SignPlate: React.FC<{ sign: NonNullable<QuizDef['sign']> }> = ({ sign }) => {
  const i = sign.text.indexOf(sign.focus);
  const pre = i >= 0 ? sign.text.slice(0, i) : sign.text;
  const post = i >= 0 ? sign.text.slice(i + sign.focus.length) : '';
  return (
    <div className="mt-3 px-4 py-2.5 flex flex-col items-center" style={{ background: sign.bg, border: '4px solid #000', boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.15)' }}>
      <div className="font-cn font-bold leading-none whitespace-nowrap" style={{ color: sign.fg, fontSize: sign.text.length > 6 ? 30 : 38 }}>
        <span style={{ opacity: 0.45 }}>{pre}</span>
        {i >= 0 && <span style={{ outline: '3px solid #ffd23f', outlineOffset: 3, borderRadius: 2 }}>{sign.focus}</span>}
        <span style={{ opacity: 0.45 }}>{post}</span>
      </div>
      {sign.en && <div className="mt-1.5 text-[10px] tracking-[0.18em] font-semibold" style={{ color: sign.fg, opacity: 0.4, filter: 'blur(2.5px)' }}>{sign.en}</div>}
    </div>
  );
};

/** GTA-style multiple-choice card: dark panel, big hanzi, keys 1-4 or click. Optional audio, sign, stakes and timer. */
export const ChoiceCard: React.FC<Props> = ({ quiz, onAnswer, onClose }) => {
  const [picked, setPicked] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(quiz.timeLimit ?? null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPicked(null);
    setLeft(quiz.timeLimit ?? null);
    if (quiz.audio) {
      const t = setTimeout(() => playMandarinPronunciation(quiz.audio!), 250);
      return () => clearTimeout(t);
    }
  }, [quiz]);

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    const ok = i === quiz.correctIndex;
    phrasebook.used(quiz.options[quiz.correctIndex]?.hanzi ?? '', ok);
    if (!ok) cardRef.current?.animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], { duration: 320 });
    setTimeout(() => onAnswer(ok, i), ok ? 650 : 1100);
  };

  // Countdown: running out of time counts as a wrong answer.
  useEffect(() => {
    if (left === null || picked !== null) return;
    if (left <= 0) {
      choose(-1);
      return;
    }
    const t = setTimeout(() => setLeft((s) => (s === null ? s : s - 1)), 1000);
    return () => clearTimeout(t);
  }, [left, picked]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'].indexOf(e.code);
      if (n >= 0) {
        e.preventDefault();
        e.stopPropagation();
        if (n % 4 < quiz.options.length) choose(n % 4);
      } else if (e.code === 'Escape') {
        onClose();
      } else if (e.code === 'KeyR' && quiz.audio) {
        e.preventDefault();
        e.stopPropagation();
        listen(quiz.audio);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const lang = quiz.optionLang ?? 'hanzi';
  const urgent = left !== null && left <= 4 && picked === null;

  return (
    <div className="fixed inset-x-0 top-0 z-40 flex justify-center pointer-events-none" style={{ paddingTop: 14 }}>
      <style>{CSS}</style>
      <div
        ref={cardRef}
        className="cc-card pointer-events-auto w-[min(540px,92vw)] px-5 py-4 select-none"
        style={{
          background: 'rgba(0, 0, 0, 0.82)',
          borderRadius: 2,
          animation: 'cc-in 200ms ease-out both',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-pink-400">{quiz.title}</div>
          {left !== null && (
            <div className="text-[20px] leading-none tabular-nums font-bold" style={{ fontFamily: "'Impact','Arial Black',sans-serif", color: urgent ? '#ff5a4f' : '#ffffff' }}>
              0:{String(Math.max(0, left)).padStart(2, '0')}
            </div>
          )}
        </div>
        <div className="mt-1 text-[19px] font-semibold text-white leading-snug">{quiz.prompt}</div>
        {quiz.sign && <SignPlate sign={quiz.sign} />}
        {quiz.audio && (
          <button
            onClick={() => listen(quiz.audio!)}
            className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 text-[13px] text-white cursor-pointer hover:bg-white hover:text-black"
            style={{ border: '1.5px solid rgba(255,255,255,0.5)', borderRadius: 2 }}
          >
            <Volume2 className="w-4 h-4" /> Listen again <span className="text-white/50 text-[11px]">(R)</span>
          </button>
        )}
        <div className={`mt-4 grid gap-3 ${quiz.options.length === 2 ? 'grid-cols-2' : 'grid-cols-2'}`}>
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
                  className="inline-flex items-center justify-center w-7 h-7 shrink-0 text-[13px] font-bold text-zinc-900 rounded-[4px]"
                  style={{
                    background: 'linear-gradient(180deg, #fafafa 0%, #d4d4d8 100%)',
                    boxShadow: '0 2px 0 #71717a',
                  }}
                >
                  {i + 1}
                </span>
                {lang === 'english' ? (
                  <span className="text-[15px] leading-snug text-white">{opt.english}</span>
                ) : (
                  <span className="flex items-baseline gap-2 min-w-0">
                    <span
                      className="font-cn leading-none text-white whitespace-nowrap"
                      style={{ fontSize: opt.hanzi.length <= 2 ? 40 : opt.hanzi.length <= 3 ? 32 : 24 }}
                    >
                      {opt.hanzi}
                    </span>
                    {lang === 'both' && <span className="text-[18px] font-bold" style={{ color: '#ffd23f' }}>{opt.pinyin}</span>}
                  </span>
                )}
                {reveal && (
                  <span className="ml-auto text-right text-[11px] text-zinc-300 leading-tight">
                    {lang === 'english' ? (
                      <>
                        <span className="font-cn text-[14px] text-white">{opt.hanzi}</span>
                        <br />
                        {opt.pinyin}
                      </>
                    ) : (
                      <>
                        {opt.pinyin}
                        <br />
                        {opt.english}
                      </>
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 text-[11px]">
          <span className="text-zinc-500">Press 1–{quiz.options.length} or click · Esc to walk away</span>
          {quiz.stakes && <span className="text-right font-semibold" style={{ color: '#ff8a80' }}>{quiz.stakes}</span>}
        </div>
      </div>
    </div>
  );
};
