// Naming-pass helper. Reads tools/names/nameMap.json.
//   node tools/names/names.mjs check                    fails if an old (real) name is back in the tracked text files
//   node tools/names/names.mjs rename "<from>" "<to>"   literal replace across the same files (then update nameMap.json)
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const map = JSON.parse(readFileSync(new URL('./nameMap.json', import.meta.url), 'utf8'));
const TEXT = /\.(ts|tsx|mjs|js|md|py|sh|html|css|json)$/;
const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n')
  .filter((f) => TEXT.test(f) && !map.allow.paths.some((p) => f.startsWith(p)));
const allowLine = map.allow.lines.map((r) => new RegExp(r));

const [cmd, from, to] = process.argv.slice(2);
if (cmd === 'rename') {
  if (!from || to === undefined) throw new Error('usage: rename "<from>" "<to>"');
  let n = 0;
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    if (!s.includes(from)) continue;
    writeFileSync(f, s.split(from).join(to));
    n++;
    console.log('  ' + f);
  }
  console.log(`${n} file(s) changed: "${from}" -> "${to}"`);
} else {
  const hits = [];
  for (const f of files) {
    const lines = readFileSync(f, 'utf8').split('\n');
    lines.forEach((l, i) => {
      if (allowLine.some((r) => r.test(l))) return;
      for (const r of map.renames) for (const [old, cur] of r.forms) {
        // a new form may contain the old one only if it is spelled differently; skip text that is already the new form
        if (l.includes(old) && !(cur.includes(old) && l.includes(cur))) hits.push(`${f}:${i + 1}: ${old}  (${r.id})`);
      }
    });
  }
  if (hits.length) {
    console.log(hits.join('\n'));
    console.log(`NAMES: ${hits.length} old name(s) found`);
    process.exit(1);
  }
  console.log(`NAMES OK: ${map.renames.length} renames, ${files.length} files checked`);
}
