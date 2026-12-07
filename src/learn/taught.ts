// "Has the player been taught this?" — the one answer every quiz path uses (via gate.ts).
// Sources: the phrasebook (labels, inspect cards, lessons) and badges earned in the story.
import { progression } from '../game/progression';
import { canQuiz, untaughtTargets } from './gate';
import { phrasebook } from './phrasebook';
import type { QuizDef } from '../game/progression';

const badgeHz = (w: string) => progression.getBadges().some((b) => b.hanzi === w);

export const isTaught = (text: string) => phrasebook.isTaughtText(text, badgeHz);
export const quizAllowed = (q: Pick<QuizDef, 'tests' | 'options' | 'correctIndex'>) => canQuiz(q, isTaught);
export const quizMissing = (q: Pick<QuizDef, 'tests' | 'options' | 'correctIndex'>) => untaughtTargets(q, isTaught);
