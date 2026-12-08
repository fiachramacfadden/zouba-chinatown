// Validates the learning content: pinyin syllables and tone-mark placement, one syllable per
// character (headwords and examples), character readings, ids, and every registry target.
// Run: npx tsx scripts/validate-lexicon.ts   (exit code 1 on any problem)
import { LEXICON, LEX, CAT_LABEL } from '../src/learn/lexicon';
import { CHARS } from '../src/learn/chars';
import { checkSyl, hanOf, parseSyl, syllables } from '../src/learn/pinyin';
import { registryTargets } from '../src/learn/registry';

const problems: string[] = [];
const bad = (where: string, msg: string) => problems.push(`${where}: ${msg}`);

function checkLine(where: string, hz: string, py: string, needChars: boolean) {
  const han = hanOf(hz);
  const syl = syllables(py);
  if (han.length !== syl.length) bad(where, `${han.length} characters but ${syl.length} syllables ("${hz}" / "${py}")`);
  syl.forEach((s) => checkSyl(s).forEach((m) => bad(where, m)));
  if (/[0-9]/.test(hz)) bad(where, 'digits in hanzi (write numbers in characters)');
  if (!needChars) return;
  han.forEach((c, i) => {
    const info = CHARS[c];
    if (!info) return bad(where, `no character note for ${c}`);
    const s = syl[i];
    if (!s) return;
    const readings = info.py.split('/').map((r) => parseSyl(r.trim()));
    if (!readings.some((r) => r.base === s.base)) bad(where, `${c} read "${s.text}" but chars.ts has "${info.py}"`);
  });
}

const ids = new Set<string>();
for (const e of LEXICON) {
  const w = `${e.id} ${e.hz}`;
  if (ids.has(e.id)) bad(w, 'duplicate id');
  ids.add(e.id);
  if (!CAT_LABEL[e.cat]) bad(w, 'unknown category');
  if (!e.en.trim()) bad(w, 'no English');
  checkLine(w, e.hz, e.py, true);
  if (e.mw && !LEX[e.mw]) bad(w, `measure word ${e.mw} missing`);
  if (e.ex) checkLine(`${w} example`, e.ex[0], e.ex[1], false);
  for (const t of [e.en, e.how ?? '', e.sg ?? '', e.lit ?? '']) if (/[\u{1F300}-\u{1FAFF}]/u.test(t)) bad(w, 'emoji in text');
}
for (const [c, info] of Object.entries(CHARS)) info.py.split('/').forEach((r) => checkSyl(parseSyl(r.trim())).forEach((m) => bad(`chars ${c}`, m)));
for (const id of registryTargets()) if (!LEX[id]) bad('registry', `points at missing entry "${id}"`);

// Side-mission dialogue and answer options (src/missions/content.ts): one valid syllable per character.
import('node:fs').then(() => undefined);
{
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/missions/content.ts', import.meta.url), 'utf8');
  const re = /(?:\bL\(\s*[^,]+,|\bopt\(|\bnum\()\s*'([^']*)',\s*'([^']*)'/g;
  let n = 0;
  for (const m of src.matchAll(re)) {
    n++;
    checkLine(`mission line "${m[1]}"`, m[1], m[2], false);
  }
  // action-first missions (LEARN_UX §8): most lines are English with a few known words, so far fewer Chinese lines
  if (n < 8) bad('missions', `only ${n} mission lines found: the pattern no longer matches content.ts`);
  // the walk-in interiors' ordering scenes (src/interiors/missions.ts) and their menus (src/interiors/menus.ts)
  const isrc = fs.readFileSync(new URL('../src/interiors/missions.ts', import.meta.url), 'utf8');
  let ni = 0;
  for (const m of isrc.matchAll(re)) {
    ni++;
    checkLine(`interior mission line "${m[1]}"`, m[1], m[2], false);
  }
  if (ni < 5) bad('interiors', `only ${ni} interior mission lines found: the pattern no longer matches src/interiors/missions.ts`);
  const msrc = fs.readFileSync(new URL('../src/interiors/menus.ts', import.meta.url), 'utf8');
  let nm = 0;
  for (const m of msrc.matchAll(/hz: '([^']*)', py: '([^']*)'/g)) {
    nm++;
    checkLine(`menu item "${m[1]}"`, m[1], m[2], false);
  }
  for (const m of msrc.matchAll(/words: \[([^\]]*)\]/g)) for (const id of m[1].split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean)) if (!LEX[id]) bad('menus', `menu item teaches missing word "${id}"`);
  console.log(`interior mission lines checked ${ni} · menu items checked ${nm}`);
  // the 红乐 storyline (src/story/missions.ts): every line and option, one valid syllable per character
  const ssrc = fs.readFileSync(new URL('../src/story/missions.ts', import.meta.url), 'utf8');
  let ns = 0;
  // Latin words in a line (Megaswee, Wi-Fi, kopi, GPU, DC1, 99.9%) are said as written: checked on both sides, then left out.
  const latin = (hz: string, py: string): [string, string] => {
    const words = hz.match(/[A-Za-z0-9][A-Za-z0-9.%-]*/g) ?? [];
    let p = py;
    for (const w of words) {
      if (!p.includes(w)) bad(`story line "${hz}"`, `"${w}" is in the hanzi but not the pinyin`);
      p = p.replace(w, ' ');
    }
    return [hz.replace(/[A-Za-z0-9][A-Za-z0-9.%-]*/g, ''), p];
  };
  for (const m of ssrc.matchAll(re)) {
    ns++;
    const [hz, py] = latin(m[1], m[2]);
    checkLine(`story line "${m[1]}"`, hz, py, false);
  }
  if (ns < 15) bad('story', `only ${ns} story lines found: the pattern no longer matches src/story/missions.ts`);
  for (const m of ssrc.matchAll(/hz: '([^']*)', py: '([^']*)'/g)) {
    ns++;
    const [hz, py] = latin(m[1], m[2]);
    checkLine(`story radio "${m[1]}"`, hz, py, false);
  }
  console.log(`story lines checked ${ns}`);
  n += ns;
  n += ni;
  console.log(`mission lines checked ${n}`);
}

// Hawker ordering (src/food): fixed hawker lines, every order phrase, every spoken price on every board.
{
  const { ORDER_LINES } = await import('../src/food/order');
  const { maxwellFoodStalls, kopitiamMenu } = await import('../src/food/stalls');
  const { orderPhrase, priceSay, numMw, hereLine, qtyLine, totalLine } = await import('../src/food/asks');
  const { dishMw } = await import('../src/food/dishes');
  let n = 0;
  for (const [hz, py] of ORDER_LINES) (n++, checkLine(`order line "${hz}"`, hz, py, false));
  const items = [...maxwellFoodStalls().flatMap((s) => s.menu), ...kopitiamMenu().menu];
  for (const it of items) {
    const d = LEX[it.dish];
    if (!d) { bad('food', `menu dish ${it.dish} missing`); continue; }
    for (let q = 1; q <= 3; q++) {
      const o = orderPhrase(d.id, q);
      checkLine(`order "${o.hz}"`, o.hz, o.py, true);
      const p = priceSay(it.cents * q);
      checkLine(`price "${p.hz}"`, p.hz, p.py, true);
      const t = totalLine(it.cents * q, 'x');
      checkLine(`total "${t.hz}"`, t.hz, t.py, false);
      const m = numMw(q, dishMw(d));
      checkLine(`count "${m.hz}"`, m.hz, m.py, true);
    }
    for (const l of [hereLine(d, 'x'), qtyLine(d, 'x')]) checkLine(`hawker "${l.hz}"`, l.hz, l.py, false);
    n += 12;
  }
  console.log(`ordering lines checked ${n} (${items.length} menu items)`);
}

// The lesson course (src/lessons): every line someone says, every option, every tour story,
// errand text, overheard conversation and radio segment: one valid syllable per character.
{
  const { LESSONS, lessonLines, lessonAsks } = await import('../src/lessons/content');
  const { TOUR, TOUR_END } = await import('../src/lessons/tour');
  const { ERRANDS } = await import('../src/lessons/errands');
  const { OVERHEARD, RADIO } = await import('../src/lessons/listening');
  const { REVIEW_MOMENTS } = await import('../src/lessons/review');
  const { STORIES } = await import('../src/lessons/stories');
  type Ln = { hz: string; py: string };
  const lines: [string, Ln][] = [];
  const opts = (where: string, qs: { options: { hanzi: string; pinyin: string }[]; line?: Ln; replies?: Record<number, Ln> }[]) => {
    for (const q of qs) {
      for (const o of q.options) if (/\p{Script=Han}/u.test(o.hanzi)) lines.push([`${where} option`, { hz: o.hanzi, py: o.pinyin }]);
      if (q.line) lines.push([`${where} ask line`, q.line]);
      for (const r of Object.values(q.replies ?? {})) lines.push([`${where} reply`, r]);
    }
  };
  for (const l of LESSONS) {
    lessonLines(l).forEach((x) => lines.push([`lesson ${l.id}`, x]));
    opts(`lesson ${l.id}`, lessonAsks(l));
    for (const [hz, py] of l.focus.examples ?? []) lines.push([`lesson ${l.id} focus`, { hz, py }]);
    for (const id of [...l.teach.flat(), ...(l.focus.words ?? []), ...(l.reuse ?? [])]) if (!LEX[id]) bad(`lesson ${l.id}`, `word "${id}" not in the lexicon`);
  }
  for (const st of TOUR.stops) {
    st.story.forEach((x) => lines.push([`tour ${st.id}`, x]));
    lines.push([`tour ${st.id} name`, { hz: st.cn, py: st.py }]);
    opts(`tour ${st.id}`, [st.ask()]);
    for (const id of st.teach) if (!LEX[id]) bad(`tour ${st.id}`, `word "${id}" not in the lexicon`);
  }
  lines.push(['tour end', TOUR_END.line]);
  const beatLines = (t: import('../src/lessons/types').Task, w: string) => {
    if (t.kind !== 'talk') return;
    for (const b of t.beats) if ('line' in b) lines.push([w, b.line]);
    opts(w, t.beats.flatMap((b) => ('ask' in b ? [b.ask()] : [])));
  };
  for (const e of ERRANDS) {
    lines.push([`errand ${e.id}`, e.msg], [`errand ${e.id} done`, e.done]);
    beatLines(e.task, `errand ${e.id}`);
    if (e.then) beatLines(e.then, `errand ${e.id}`);
    for (const id of [...e.uses, ...(e.teach ?? [])]) if (!LEX[id]) bad(`errand ${e.id}`, `word "${id}" not in the lexicon`);
  }
  for (const st of STORIES) lines.push([`story ${st.id} title`, { hz: st.cn, py: st.py }]);
  for (const seg of [...OVERHEARD, ...RADIO, ...STORIES]) {
    seg.lines.forEach((x) => lines.push([`listening ${seg.id}`, x]));
    for (const id of seg.uses) if (!LEX[id]) bad(`listening ${seg.id}`, `word "${id}" not in the lexicon`);
  }
  for (const m of REVIEW_MOMENTS) {
    m.lines.forEach((x) => lines.push([`review ${m.id}`, x]));
    opts(`review ${m.id}`, m.asks());
  }
  // Latin words inside a Mandarin line ("Smith") are allowed on both sides.
  for (const [w, x] of lines) {
    const latin = x.hz.match(/[A-Za-z]+/g) ?? [];
    let py = x.py;
    for (const word of latin) py = py.replace(new RegExp(`\\b${word}\\b`), '');
    checkLine(`${w} "${x.hz}"`, x.hz.replace(/[A-Za-z]+/g, ''), py, false);
  }
  console.log(`course lines checked ${lines.length}`);
}

const byCat: Record<string, number> = {};
LEXICON.forEach((e) => (byCat[e.cat] = (byCat[e.cat] ?? 0) + 1));
const chars = new Set(LEXICON.flatMap((e) => hanOf(e.hz)));
const sylCount = LEXICON.reduce((a, e) => a + syllables(e.py).length + (e.ex ? syllables(e.ex[1]).length : 0), 0);
console.log(`entries ${LEXICON.length} · examples ${LEXICON.filter((e) => e.ex).length} · characters ${chars.size} (notes ${Object.keys(CHARS).length}) · syllables checked ${sylCount}`);
console.log('by category', JSON.stringify(byCat));
if (problems.length) {
  console.log(`\n${problems.length} PROBLEM(S)`);
  problems.forEach((p) => console.log('  ' + p));
  process.exit(1);
}
console.log('LEXICON OK');
