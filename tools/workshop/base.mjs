// Extracts the game source at the base git ref into out/workshop/base/ so the viewer can build the
// "before" version of an object with the code as it was. Builder functions that the base did not
// export are re-exported under a __ws_ prefix (list them in objects.json -> base.exports).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(here, '..', '..');
export const OUT = path.resolve(process.env.ZB_OUT || path.join(REPO, 'out'), 'workshop');

export function prepareBase() {
  const cfg = JSON.parse(fs.readFileSync(path.join(here, 'objects.json'), 'utf8')).base;
  const dir = path.join(OUT, 'base');
  const sha = execFileSync('git', ['rev-parse', cfg.ref], { cwd: REPO }).toString().trim();
  const stamp = path.join(dir, '.sha');
  const want = sha + JSON.stringify(cfg.exports);
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === want) return dir;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const tar = execFileSync('git', ['archive', sha, 'src'], { cwd: REPO, maxBuffer: 1 << 30 });
  execFileSync('tar', ['-x', '-C', dir], { input: tar });
  for (const [file, names] of Object.entries(cfg.exports)) {
    const f = path.join(dir, file);
    fs.appendFileSync(f, `\nexport { ${names.map((n) => `${n} as __ws_${n}`).join(', ')} };\n`);
  }
  fs.writeFileSync(stamp, want);
  return dir;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(prepareBase());
