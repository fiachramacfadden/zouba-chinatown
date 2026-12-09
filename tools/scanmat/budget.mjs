// Texture memory of the scanned-material library per tier, from public/textures/scan/manifest.json.
//   node tools/scanmat/budget.mjs
// GPU bytes: Basis transcodes ETC1S to BC1/ETC1 (0.5 B/texel) or BC7/ASTC (1 B/texel) and UASTC to BC7/ASTC/ETC2
// (1 B/texel); mips add a third. Worst case (1 B/texel everywhere) is what counts against the budgets. The JPG and
// canvas textures these replace are uploaded as RGBA8 (4 B/texel, plus mips).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/textures/scan/manifest.json'), 'utf8'));
const MB = (b) => (b / 1048576).toFixed(1);
const out = [];
for (const [tier, want] of Object.entries(man.tiers)) {
  let gpuWorst = 0, gpuBest = 0, disk = 0;
  const used = [];
  for (const [name, m] of Object.entries(man.materials)) {
    const px = Object.values(m.tiers).sort((a, b) => b - a).find((p) => p <= want) ?? Math.min(...Object.values(m.tiers));
    const aspect = m.sourcePx[0] / m.sourcePx[1];
    const w = m.maps === 'cn' ? px * 2 : px, h = m.maps === 'cn' ? px : px / aspect;
    for (const k of m.maps) {
      const texels = w * h * 4 / 3;
      gpuWorst += texels;
      gpuBest += k === 'n' ? texels : texels / 2;
      disk += m.files[`${px}/${name}_${k}.ktx2`] ?? 0;
    }
    used.push(`${name}@${px}`);
  }
  out.push({ tier, wantPx: want, gpuMBWorst: +MB(gpuWorst), gpuMBBest: +MB(gpuBest), downloadMB: +MB(disk), sets: used.join(' ') });
}
console.table(out);
