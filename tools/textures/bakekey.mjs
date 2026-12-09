// The state of the source tree a set of baked canvas atlases belongs to: a hash of everything under
// src/ that can change what the game paints. Used by vite.config.ts (as __ZB_BAKE_KEY__) and by
// bake.mjs. UI components, styles and the generated texture manifest are left out.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');

export function bakeKey() {
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (path.relative(SRC, p) !== 'components') walk(p); }
      else if (/\.(ts|tsx|json)$/.test(e.name) && e.name !== 'ktxManifest.ts') files.push(p);
    }
  };
  walk(SRC);
  files.sort();
  const h = crypto.createHash('sha1');
  for (const f of files) { h.update(path.relative(SRC, f)); h.update(fs.readFileSync(f)); }
  return h.digest('hex').slice(0, 12);
}
