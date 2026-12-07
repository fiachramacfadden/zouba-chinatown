// Turns what a refused quiz tests into a short lesson (the words, their pinyin and meaning).
import type { QuizDef } from '../game/progression';
import type { LessonWord } from './bus';
import { LEX_BY_HZ } from './lexicon';
import { hanOf } from './pinyin';

/** Longest-match split of a string into lexicon headwords; null if any part is not a headword. */
function segment(s: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    let j = Math.min(s.length, i + 8);
    while (j > i && !LEX_BY_HZ[s.slice(i, j)]) j--;
    if (j === i) return null;
    out.push(s.slice(i, j));
    i = j;
  }
  return out;
}

export function lessonWords(missing: string[], q: Pick<QuizDef, 'options'>, isTaught: (t: string) => boolean): { words: LessonWord[]; mark: string[] } {
  const words: LessonWord[] = [];
  const mark: string[] = [];
  const push = (w: LessonWord) => {
    if (!words.some((x) => x.hz === w.hz)) words.push(w);
  };
  for (const m of missing) {
    const parts = segment(m);
    if (parts) {
      for (const p of parts) {
        if (isTaught(p) && parts.length > 1) continue;
        const e = LEX_BY_HZ[p];
        push({ hz: e.hz, py: e.py, en: e.en, entry: e });
        mark.push(p);
      }
      continue;
    }
    // Not all in the lexicon: teach the phrase exactly as the quiz shows it.
    const o = q.options.find((x) => hanOf(x.hanzi).join('') === m) ?? q.options.find((x) => hanOf(x.pinyin).join('') === m);
    const py = o ? (hanOf(o.hanzi).join('') === m ? o.pinyin : o.pinyin.replace(/[\p{Script=Han}]+/gu, '').trim()) : '';
    push({ hz: m, py, en: o?.english.replace(/\s*\(.*\)\s*$/, '').replace(/^\$\d+:\s*/, '') ?? '', entry: LEX_BY_HZ[m] });
    mark.push(m);
  }
  return { words, mark };
}
