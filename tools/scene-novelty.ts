// Scene-novelty audit (docs/learn/LEARN_UX.md §5 "Budget per moment", §8, §9 d).
// For every mission and story chapter that declares its scenes, checks:
//   - the mission teaches 1-3 new items, and no scene teaches more than 3;
//   - every item a scene teaches is in the mission's `teach`, and every `teach` item is taught by a scene;
//   - at most one choice per mission;
//   - every recycled tool word (`uses`) is really known by then: an unlock word (`needs`), or taught or
//     used by a mission whose badge is in `needs` (followed back through the chain);
//   - every scene is >= 90% known material: of the Chinese words in its lines (hanzi in the line and in
//     English-led lines), at least 90% are known before the scene or taught in it.
// Speaker names and a few proper names (红乐, 小走) are not counted.
// Run: npx tsx tools/scene-novelty.ts            (exit 1 on any failure; -v prints every scene)
import { LEX, LEXICON } from '../src/learn/lexicon';
import { MISSIONS } from '../src/missions/content';
import type { MissionDef } from '../src/missions/types';

const VERBOSE = process.argv.includes('-v');
const MIN_KNOWN = 0.9;
const NAMES = ['红乐', '小走'];
const HAN = /\p{Script=Han}/u;

const byBadge = new Map<string, MissionDef>();
for (const m of MISSIONS) if (!byBadge.has(m.reward.badge) || m.story) byBadge.set(m.reward.badge, m);

/** what a player who could start mission m is guaranteed to know (lexicon ids) */
function base(m: MissionDef, seen = new Set<string>()): Set<string> {
  const out = new Set<string>();
  if (seen.has(m.id)) return out;
  seen.add(m.id);
  for (const n of m.needs) {
    if (LEX[n]) out.add(n);
    // a badge another mission awards: what that mission taught and used is known too
    const prev = MISSIONS.filter((x) => x.reward.badge === n && x.id !== m.id && (x.story || !m.story || true));
    for (const p of prev.slice(0, 1)) {
      for (const id of [...p.teach, ...(p.uses ?? [])]) out.add(id);
      for (const id of base(p, seen)) out.add(id);
    }
  }
  return out;
}

// the lexicon's hanzi forms, longest first, for tokenising lines
const forms = [...new Set(LEXICON.map((e) => e.hz).filter((h) => [...h].every((c) => HAN.test(c))))].sort((a, b) => b.length - a.length);

/** split a line's hanzi into words: known words first (so 八楼 = 八 + 楼 when both are known), then the lexicon */
function tokens(text: string, knownHz: string[]): { w: string; known: boolean }[] {
  const out: { w: string; known: boolean }[] = [];
  let t = text;
  for (const n of NAMES) t = t.split(n).join(' ');
  const runs = t.match(/\p{Script=Han}+/gu) ?? [];
  const kn = [...knownHz].sort((a, b) => b.length - a.length);
  for (const run of runs) {
    let i = 0;
    while (i < run.length) {
      const k = kn.find((f) => run.startsWith(f, i));
      if (k) {
        out.push({ w: k, known: true });
        i += k.length;
        continue;
      }
      const f = forms.find((x) => run.startsWith(x, i));
      const w = f ?? run[i];
      out.push({ w, known: false });
      i += w.length;
    }
  }
  return out;
}

let fails = 0;
const bad = (m: string) => {
  fails++;
  console.log(`FAIL ${m}`);
};
let scenes = 0;
let newItems = 0;
let storyNew = 0;
const table: string[] = [];

for (const m of MISSIONS) {
  if (!m.scenes) {
    bad(`${m.id}: no scenes declared (the audit cannot check it)`);
    continue;
  }
  const known = base(m);
  for (const id of m.teach) if (!LEX[id]) bad(`${m.id}: teaches "${id}", not in the lexicon`);
  if (m.teach.length < 1 || m.teach.length > 3) bad(`${m.id}: teaches ${m.teach.length} new items (1-3 allowed)`);
  for (const id of m.teach) if (known.has(id)) bad(`${m.id}: teaches ${LEX[id]?.hz}, which a player is already guaranteed to know`);
  for (const id of m.uses ?? []) if (!known.has(id)) bad(`${m.id}: uses ${LEX[id]?.hz ?? id} as a known word, but nothing before it teaches it (needs: ${m.needs.join(',')})`);
  newItems += m.teach.length;
  if (m.story) storyNew += m.teach.length;
  const taughtBy = new Set<string>();
  let choices = 0;
  const sofar = new Set([...known]);
  for (const [name, sc] of Object.entries(m.scenes)) {
    scenes++;
    const t = sc.teach ?? [];
    if (t.length > 3) bad(`${m.id}.${name}: teaches ${t.length} items at once`);
    for (const id of t) {
      if (!m.teach.includes(id)) bad(`${m.id}.${name}: teaches ${LEX[id]?.hz ?? id}, which is not in the mission's teach list`);
      taughtBy.add(id);
      sofar.add(id);
    }
    if (sc.choice) choices++;
    const knownHz = [...sofar].map((id) => LEX[id]?.hz).filter(Boolean) as string[];
    const toks = sc.lines.flatMap((l) => tokens(`${l.hz} ${l.hz ? '' : l.en}`, knownHz));
    const k = toks.filter((x) => x.known).length;
    const pct = toks.length ? k / toks.length : 1;
    const unknown = [...new Set(toks.filter((x) => !x.known).map((x) => x.w))];
    if (pct < MIN_KNOWN) bad(`${m.id}.${name}: ${(pct * 100).toFixed(0)}% known (${k}/${toks.length}); new: ${unknown.join(' ')}`);
    if (VERBOSE) console.log(`  ${m.id}.${name}: ${toks.length} words, ${(pct * 100).toFixed(0)}% known${t.length ? `, teaches ${t.map((id) => LEX[id]?.hz).join(' ')}` : ''}${unknown.length ? `, new: ${unknown.join(' ')}` : ''}`);
  }
  for (const id of m.teach) if (!taughtBy.has(id)) bad(`${m.id}: ${LEX[id]?.hz} is in teach but no scene teaches it`);
  if (choices > 1) bad(`${m.id}: ${choices} choices (at most one per mission)`);
  table.push(`${m.story ? `红乐 ${m.story}` : m.id.padEnd(12)}  new ${m.teach.map((id) => LEX[id]?.hz).join(' ').padEnd(14)} uses ${(m.uses ?? []).map((id) => LEX[id]?.hz).join(' ')}  choices ${choices}`);
}

console.log(table.join('\n'));
console.log(`\n${MISSIONS.length} missions · ${scenes} scenes · ${newItems} new items (${storyNew} in the story)`);
console.log(fails ? `${fails} failure(s)` : 'SCENE NOVELTY OK: every scene >= 90% known, <= 3 new items, <= 1 choice per mission');
process.exit(fails ? 1 : 0);
