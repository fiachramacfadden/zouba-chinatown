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
  if (n < 60) bad('missions', `only ${n} mission lines found: the pattern no longer matches content.ts`);
  // the walk-in interiors' ordering scenes (src/interiors/missions.ts) and their menus (src/interiors/menus.ts)
  const isrc = fs.readFileSync(new URL('../src/interiors/missions.ts', import.meta.url), 'utf8');
  let ni = 0;
  for (const m of isrc.matchAll(re)) {
    ni++;
    checkLine(`interior mission line "${m[1]}"`, m[1], m[2], false);
  }
  if (ni < 40) bad('interiors', `only ${ni} interior mission lines found: the pattern no longer matches src/interiors/missions.ts`);
  const msrc = fs.readFileSync(new URL('../src/interiors/menus.ts', import.meta.url), 'utf8');
  let nm = 0;
  for (const m of msrc.matchAll(/hz: '([^']*)', py: '([^']*)'/g)) {
    nm++;
    checkLine(`menu item "${m[1]}"`, m[1], m[2], false);
  }
  for (const m of msrc.matchAll(/words: \[([^\]]*)\]/g)) for (const id of m[1].split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean)) if (!LEX[id]) bad('menus', `menu item teaches missing word "${id}"`);
  console.log(`interior mission lines checked ${ni} · menu items checked ${nm}`);
  n += ni;
  console.log(`mission lines checked ${n}`);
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
