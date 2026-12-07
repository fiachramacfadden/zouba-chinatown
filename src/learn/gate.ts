// The one gate every quiz, review and speaking challenge goes through: nothing is tested until the
// player has been shown it. A refused quiz is turned into a lesson instead (see App openQuiz).
import type { QuizDef } from '../game/progression';
import { hanOf } from './pinyin';

/** The Chinese a quiz tests: its explicit `tests`, else the Chinese of the correct option. */
export function quizTargets(q: Pick<QuizDef, 'tests' | 'options' | 'correctIndex'>): string[] {
  if (q.tests?.length) return q.tests.filter((t) => hanOf(t).length);
  const c = q.options[q.correctIndex];
  if (!c) return [];
  // A price card shows "$10" and keeps the Chinese in the pinyin line ("十块 shí kuài").
  const fromHz = hanOf(c.hanzi).join('');
  if (fromHz) return [fromHz];
  const fromPy = hanOf(c.pinyin).join('');
  return fromPy ? [fromPy] : [];
}

/** Targets the player has NOT been taught yet (empty = OK to quiz). */
export function untaughtTargets(q: Pick<QuizDef, 'tests' | 'options' | 'correctIndex'>, isTaught: (text: string) => boolean): string[] {
  return quizTargets(q).filter((t) => !isTaught(t));
}

export const canQuiz = (q: Pick<QuizDef, 'tests' | 'options' | 'correctIndex'>, isTaught: (text: string) => boolean) => untaughtTargets(q, isTaught).length === 0;

/** Speaking challenges: only for words already shown. */
export const canSpeakTest = (hanzi: string, isTaught: (text: string) => boolean) => isTaught(hanzi);
