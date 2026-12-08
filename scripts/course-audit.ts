// Honest numbers for docs/learning/DESIGN.md: HSK 1 coverage, encounters per core word across the
// course, and a rough four-strands time budget. Run: npx tsx scripts/course-audit.ts [--md]
// "Encounter opportunities" = distinct activities (a lesson, a tour stop, an errand, an overheard
// conversation, a radio segment, a review moment, a side mission) in which the word is heard, read,
// taught or used. Activities are naturally spaced (minutes to days apart), so this is an upper bound
// on spaced encounters for a player who does everything once; review moments and repeats add more.
import { LEX, LEX_BY_HZ } from '../src/learn/lexicon';
import { hanOf } from '../src/learn/pinyin';
import { LESSONS, lessonAsks, lessonLines, lessonTeachIds } from '../src/lessons/content';
import { TOUR } from '../src/lessons/tour';
import { ERRANDS } from '../src/lessons/errands';
import { OVERHEARD, RADIO } from '../src/lessons/listening';
import { REVIEW_MOMENTS } from '../src/lessons/review';
import { STORIES } from '../src/lessons/stories';
import { MISSIONS } from '../src/missions/content';
import type { Ask, Line, Task } from '../src/lessons/types';

// HSK 1 (HSK 2.0 syllabus, 150 words), written as single headwords.
const HSK1 = `爱 八 爸爸 杯子 北京 本 不 不客气 菜 茶 吃 出租车 打电话 大 的 点 电脑 电视 电影 东西 都 读 对不起 多 多少 儿子 二 饭馆 飞机 分钟 高兴 个 工作 狗 汉语 好 号 喝 和 很 后面 回 会 几 家 叫 今天 九 开 看 看见 块 来 老师 了 冷 里 六 吗 妈妈 买 猫 没关系 没有 米饭 名字 明天 哪 哪儿 那 呢 能 你 年 女儿 朋友 漂亮 苹果 七 前面 钱 请 去 热 人 认识 三 商店 上 上午 少 谁 什么 十 时候 是 书 水 水果 睡觉 说 四 岁 他 她 太 天气 听 同学 喂 我 我们 五 喜欢 下 下午 下雨 先生 现在 想 小 小姐 些 写 谢谢 星期 学生 学习 学校 一 一点儿 衣服 医生 医院 椅子 有 月 在 再见 怎么 怎么样 这 中国 中午 住 桌子 字 昨天 坐 做`.split(/\s+/);

/** Lexicon ids in a string (greedy longest match), plus single characters that are entries. */
function ids(hz: string): string[] {
  const s = hanOf(hz).join('');
  const out = new Set<string>();
  let i = 0;
  while (i < s.length) {
    let j = Math.min(s.length, i + 8);
    while (j > i && !LEX_BY_HZ[s.slice(i, j)]) j--;
    if (j === i) {
      i++;
      continue;
    }
    out.add(LEX_BY_HZ[s.slice(i, j)].id);
    // the parts too: 一杯咖啡乌 also exercises 咖啡乌
    for (let a = i; a < j; a++) for (let b = a + 1; b <= j; b++) if (b - a < j - i && LEX_BY_HZ[s.slice(a, b)]) out.add(LEX_BY_HZ[s.slice(a, b)].id);
    i = j;
  }
  return [...out];
}
const askText = (q: Ask) => [q.line?.hz ?? '', ...q.options.map((o) => o.hanzi + ' ' + o.pinyin), ...(q.tests ?? [])].join(' ');
const taskText = (t: Task) => (t.kind === 'talk' ? t.beats.map((b) => ('line' in b ? b.line.hz : askText(b.ask()))).join(' ') : '');

// activity -> word ids
const acts: { id: string; kind: string; words: Set<string> }[] = [];
const add = (id: string, kind: string, text: string, extra: string[] = []) => acts.push({ id, kind, words: new Set([...ids(text), ...extra.filter((x) => LEX[x])]) });
for (const l of LESSONS) add(`lesson:${l.id}`, 'lesson', [...lessonLines(l).map((x) => x.hz), ...lessonAsks(l).map(askText)].join(' '), [...lessonTeachIds(l), ...(l.reuse ?? [])]);
for (const s of TOUR.stops) add(`tour:${s.id}`, 'tour', [...s.story.map((x) => x.hz), askText(s.ask())].join(' '), s.teach);
for (const e of ERRANDS) add(`errand:${e.id}`, 'errand', [e.msg.hz, taskText(e.task), e.then ? taskText(e.then) : '', e.done.hz].join(' '), [...e.uses, ...(e.teach ?? [])]);
for (const o of OVERHEARD) add(`overheard:${o.id}`, 'overheard', o.lines.map((x: Line) => x.hz).join(' '), o.uses);
for (const r of RADIO) add(`radio:${r.id}`, 'radio', r.lines.map((x: Line) => x.hz).join(' '), r.uses);
for (const st of STORIES) add(`story:${st.id}`, 'story', st.lines.map((x) => x.hz).join(' '), st.uses);
for (const m of REVIEW_MOMENTS) add(`review:${m.id}`, 'review', [...m.lines.map((x) => x.hz), ...m.asks().map(askText)].join(' '), m.reviews);
for (const m of MISSIONS) add(`mission:${m.id}`, 'mission', m.asks().map((q) => askText(q as Ask)).join(' '), [...m.teach, ...m.needs]);

// core words = everything a lesson teaches (chunk cards + focus words) and the tour teaches
const core = [...new Set([...LESSONS.flatMap(lessonTeachIds), ...TOUR.stops.flatMap((s) => s.teach), ...ERRANDS.flatMap((e) => e.teach ?? [])])].filter((id) => LEX[id]);
const count = (id: string) => acts.filter((a) => a.words.has(id)).length;
const rows = core.map((id) => ({ id, hz: LEX[id].hz, n: count(id), kinds: [...new Set(acts.filter((a) => a.words.has(id)).map((a) => a.kind))] })).sort((a, b) => a.n - b.n);
const ge8 = rows.filter((r) => r.n >= 8).length;
const lt4 = rows.filter((r) => r.n < 4);
const median = rows.map((r) => r.n).sort((a, b) => a - b)[Math.floor(rows.length / 2)];

// HSK 1 coverage
const courseTaught = new Set(core.map((id) => LEX[id].hz));
const covers = (w: string) => courseTaught.has(w) || [...courseTaught].some((t) => t.includes(w) && hanOf(w).length >= 1 && t.length <= w.length + 3);
const inCourse = HSK1.filter((w) => courseTaught.has(w));
const inChunk = HSK1.filter((w) => !courseTaught.has(w) && covers(w));
const inLex = HSK1.filter((w) => !covers(w) && LEX_BY_HZ[w]);
const missing = HSK1.filter((w) => !covers(w) && !LEX_BY_HZ[w]);

// Four strands, rough minutes for a player who does every lesson, the tour, the errands once, and
// hears each overheard/radio segment twice and each review moment three times.
const sec = { input: 0, output: 0, focus: 0, fluency: 0 };
for (const l of LESSONS) {
  sec.input += l.model.length * 8 + 20; // listen to the scene, intro
  sec.focus += l.teach.length * 20 + 45 + l.checks().length * 12; // chunk cards, focus note, checks
  const t = l.task;
  if (t.kind === 'talk') {
    sec.output += t.beats.filter((b) => 'ask' in b).length * 15; // choosing what to say, in a live exchange
    sec.input += t.beats.filter((b) => 'line' in b).length * 6;
  } else if (t.kind === 'mission') sec.output += 120; // the side mission itself
  sec.input += l.debrief.locals.length * 6 + 20; // replay + what locals say
}
for (const s of TOUR.stops) {
  sec.input += s.story.length * 8 + 15;
  sec.focus += s.teach.length * 10 + 12;
}
for (const e of ERRANDS) {
  sec.output += 60;
  sec.fluency += 30; // known words, real purpose, a little time pressure (someone is waiting)
}
for (const o of [...OVERHEARD, ...RADIO]) sec.input += o.lines.length * 6 * 2;
// stories: read once as input, then re-read (known material, own pace) as fluency practice
for (const st of STORIES) {
  sec.input += st.lines.length * 10;
  sec.fluency += st.lines.length * 6;
}
for (const m of REVIEW_MOMENTS) sec.fluency += m.asks().length * 10 * 3;
const total = Object.values(sec).reduce((a, b) => a + b, 0);
const pct = (k: keyof typeof sec) => Math.round((sec[k] / total) * 100);

const md = process.argv.includes('--md');
const log = (...a: unknown[]) => console.log(...a);
log(`activities ${acts.length} (lessons ${LESSONS.length}, tour stops ${TOUR.stops.length}, errands ${ERRANDS.length}, overheard ${OVERHEARD.length}, radio ${RADIO.length}, review moments ${REVIEW_MOMENTS.length}, stories ${STORIES.length}, missions ${MISSIONS.length})`);
log(`core words ${rows.length} · with 8+ encounter opportunities ${ge8} (${Math.round((ge8 / rows.length) * 100)}%) · median ${median} · under 4: ${lt4.length}`);
log(`HSK 1 (150): taught as a word ${inCourse.length} · inside a taught chunk ${inChunk.length} · world lexicon only ${inLex.length} · not anywhere ${missing.length}`);
log(`four strands (est. ${Math.round(total / 60)} min): input ${pct('input')}% · output ${pct('output')}% · language-focused ${pct('focus')}% · fluency ${pct('fluency')}%`);
if (md) {
  log('\n| encounters | words |\n|---|---|');
  for (const band of [[0, 3], [4, 7], [8, 11], [12, 99]] as const) log(`| ${band[0]}–${band[1] === 99 ? '' : band[1]} | ${rows.filter((r) => r.n >= band[0] && r.n <= band[1]).map((r) => `${r.hz} ${r.n}`).join(', ')} |`);
  log(`\nHSK 1 not taught by the course: ${[...inLex, ...missing].join(' ')}`);
  log(`HSK 1 nowhere in the game: ${missing.join(' ')}`);
}
