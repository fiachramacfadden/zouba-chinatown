import { phrasebook } from '../learn/phrasebook';
import React, { useEffect, useRef, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { IconButton, Pill, Row } from '../ui/kit';
import type { QuizDef } from '../game/progression';
import { listen, playMandarinPronunciation } from '../services/geminiClient';

interface Props {
  quiz: QuizDef;
  onAnswer: (correct: boolean, index: number) => void;
  onClose: () => void;
}

/** A shop signboard with the asked-about character marked. */
const SignPlate: React.FC<{ sign: NonNullable<QuizDef['sign']> }> = ({ sign }) => {
  const i = sign.text.indexOf(sign.focus);
  const pre = i >= 0 ? sign.text.slice(0, i) : sign.text;
  const post = i >= 0 ? sign.text.slice(i + sign.focus.length) : '';
  return (
    <div className="zb-hz" lang="zh-Hans" style={{ padding: '8px 18px 10px', borderRadius: 'var(--zb-r-s)', background: sign.bg, color: sign.fg, fontWeight: 700, fontSize: sign.text.length > 6 ? 26 : 32, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
      <span style={{ opacity: 0.5 }}>{pre}</span>
      {i >= 0 && <span className="zb-u">{sign.focus}</span>}
      <span style={{ opacity: 0.5 }}>{post}</span>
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
        e.stopImmediatePropagation();
        if (n % 4 < quiz.options.length) choose(n % 4);
      } else if (e.code === 'Escape') {
        onClose();
      } else if (e.code === 'KeyR' && quiz.audio) {
        e.preventDefault();
        e.stopImmediatePropagation();
        listen(quiz.audio);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const lang = quiz.optionLang ?? 'hanzi';
  const urgent = left !== null && left <= 4 && picked === null;

  const reveal = picked !== null;
  return (
    <div ref={cardRef} className="cc-card zb-dock" data-quiz={quiz.id} title={quiz.stakes}>
      {quiz.sign && <SignPlate sign={quiz.sign} />}
      <div className="zb-note" style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--zb-text)', fontSize: 15 }}>
        <span>{quiz.prompt}</span>
        {left !== null && (
          <span className="zb-num" style={{ fontWeight: 600, color: urgent ? 'var(--zb-acc)' : 'var(--zb-text-2)' }}>
            0:{String(Math.max(0, left)).padStart(2, '0')}
          </span>
        )}
      </div>
      <Row>
        {quiz.options.map((opt, i) => {
          const good = i === quiz.correctIndex;
          const state = !reveal ? undefined : good ? 'yes' : picked === i ? 'no' : 'off';
          return lang === 'english' ? (
            <Pill key={i} i={i} k={String(i + 1)} state={state} en={opt.english} py={reveal ? `${opt.hanzi} ${opt.pinyin}` : undefined} onClick={() => choose(i)} />
          ) : (
            <Pill key={i} i={i} k={String(i + 1)} state={state} big hz={opt.hanzi} py={lang === 'both' || reveal ? opt.pinyin : undefined} en={reveal ? opt.english : undefined} onClick={() => choose(i)} />
          );
        })}
        {quiz.audio && (
          <IconButton label="Listen again (R)" i={quiz.options.length} onClick={() => listen(quiz.audio!)}>
            <Volume2 size={20} strokeWidth={1.75} />
          </IconButton>
        )}
        <IconButton label="Walk away (Esc)" quiet small i={quiz.options.length + 1} onClick={onClose} style={{ alignSelf: 'center' }}>
          <X size={18} strokeWidth={1.75} />
        </IconButton>
      </Row>
    </div>
  );
};
