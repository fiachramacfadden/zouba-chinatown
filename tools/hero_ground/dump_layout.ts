// Dump each stretch's layout textures (L1, L2) for checking:
//   npx tsx tools/hero_ground/dump_layout.ts && python3 tools/hero_ground/raw2png.py
import fs from 'node:fs';
import { buildSection, type StretchData } from '../../src/game/ground/hero/stretch';
import { buildLayout } from '../../src/game/ground/hero/layout';

const j = JSON.parse(fs.readFileSync('public/data/hero_ground/stretches.json', 'utf8'));
fs.mkdirSync('out/hero', { recursive: true });
(j.stretches as StretchData[]).forEach((d, i) => {
  const t0 = Date.now();
  const L = buildLayout(buildSection(d), (i + 1) * 7919 + d.id.length * 131);
  console.log(d.id, L.W, 'x', L.H, Date.now() - t0, 'ms', JSON.stringify(L.stats));
  for (const [name, tex] of [['l1', L.l1], ['l2', L.l2]] as const) {
    // raw RGBA bytes with a header line; tools/hero_ground/raw2png.py turns them into images
    fs.writeFileSync(`out/hero/layout_${d.id}_${name}.raw`, Buffer.concat([Buffer.from(`${L.W} ${L.H}\n`), Buffer.from(tex.image.data as Uint8Array)]));
  }
});
