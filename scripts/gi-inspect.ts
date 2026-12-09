// npx tsx scripts/gi-inspect.ts public/gi/kaya_day.bin [...]
// Prints a baked probe grid's header and, per height layer, the mean irradiance (luminance, upward and
// sideways normals) of its valid probes, split by how far across the zone they sit: enough to see at a
// glance whether the five-foot way is darker than the street, the room darker than the way, night dimmer.
import fs from 'node:fs';
import * as THREE from 'three';
import { decodeGrid, GI_TEXELS } from '../src/game/gi/giFormat';

const h = THREE.DataUtils.fromHalfFloat;
for (const f of process.argv.slice(2)) {
  const buf = fs.readFileSync(f);
  const g = decodeGrid(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const n = g.nx * g.ny * g.nz;
  console.log(`${f}: zone ${g.zone} ${g.night ? 'night' : 'day'} ${g.nx}x${g.ny}x${g.nz} step ${g.step} m, ${g.valid}/${n} valid (${((100 * g.valid) / n).toFixed(0)}%), ${g.spp} spp x ${g.rays} rays, ${g.bounces} bounces, max E ${g.maxE.toFixed(2)}, bake ${(g.bakeMs / 1000).toFixed(0)} s, ${(buf.length / 1024).toFixed(0)} KB`);
  const lum = (r: number, gg: number, b: number) => 0.2126 * r + 0.7152 * gg + 0.0722 * b;
  const bands = 4;
  for (let j = 0; j < g.ny; j += Math.max(1, Math.floor(g.ny / 6))) {
    const up = new Array(bands).fill(0), side = new Array(bands).fill(0), cnt = new Array(bands).fill(0);
    for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
      const o = ((j * g.nz + k) * g.nx + i) * GI_TEXELS * 4;
      const D = g.data;
      if (h(D[o + 12]) + h(D[o + 13]) + h(D[o + 14]) + h(D[o + 15]) <= 0) continue;
      const A = [h(D[o]), h(D[o + 1]), h(D[o + 2])];
      const By = [h(D[o + 4]), h(D[o + 7]), h(D[o + 10])];
      const Bx = [h(D[o + 3]), h(D[o + 6]), h(D[o + 9])];
      const bnd = Math.min(bands - 1, Math.floor((k / g.nz) * bands));
      up[bnd] += lum(A[0] + By[0], A[1] + By[1], A[2] + By[2]);
      side[bnd] += lum(A[0] + Bx[0], A[1] + Bx[1], A[2] + Bx[2]);
      cnt[bnd]++;
    }
    const cells = up.map((u, b) => (cnt[b] ? `${(u / cnt[b]).toFixed(3)}/${(side[b] / cnt[b]).toFixed(3)} (${cnt[b]})` : '-'.padEnd(10)));
    console.log(`  y ${(g.y0 + j * g.step).toFixed(2).padStart(5)} m  E up/side by across-band:  ${cells.join('  ')}`);
  }
}
