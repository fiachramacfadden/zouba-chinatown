// Numeric check of the hero body surfaces: extents against the published dimensions, seam gaps.
import { priusBody } from '../../../src/game/vehicles/hero/body';
import { tessellate, len, sub } from '../../../src/game/vehicles/hero/surf';
const t0 = Date.now();
const b = priusBody();
const out: Record<string, unknown> = {};
for (const [name, s] of [['tub', b.tub], ['bonnet', b.bonnet], ['canopy', b.canopy]] as const) {
  const m = tessellate(s, { tol: 0.0004, maxLen: 0.05 });
  const mn = [9, 9, 9], mx = [-9, -9, -9];
  for (let i = 0; i < m.nv; i++) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], m.pos[i * 3 + a]); mx[a] = Math.max(mx[a], m.pos[i * 3 + a]); }
  out[name] = { tris: m.nt, min: mn.map((x) => +x.toFixed(4)), max: mx.map((x) => +x.toFixed(4)) };
}
// seam: tub top edge against W
let worst = 0;
for (let i = 0; i <= 400; i++) {
  const p = b.tub.fn(i / 400, 1);
  let d = Infinity;
  for (const w of b.W) d = Math.min(d, len(sub(w, p)));
  worst = Math.max(worst, d);
}
out.tubTopToW_mm = +(worst * 1000).toFixed(2);
let wb = 0;
for (let i = 0; i <= 200; i++) for (const p of [b.bonnet.fn(i / 200, 1), b.bonnet.fn(0, i / 200), b.canopy.fn(i / 200, 1), b.canopy.fn(1, i / 200)]) {
  let d = Infinity;
  for (const w of b.W) d = Math.min(d, len(sub(w, p)));
  wb = Math.max(wb, d);
}
out.lidEdgesToW_mm = +(wb * 1000).toFixed(2);
out.ms = Date.now() - t0;
console.log(JSON.stringify(out, null, 1));
{
  const rows: string[] = [];
  for (let i = 0; i <= 60; i++) {
    const p = b.tub.fn(i / 60, 1);
    let d = Infinity;
    for (const w of b.W) d = Math.min(d, len(sub(w, p)));
    if (d > 0.0008) rows.push(`u=${(i / 60).toFixed(3)} p=${p.map((x) => x.toFixed(3))} d=${(d * 1000).toFixed(1)}mm`);
  }
  console.log(rows.join('\n'));
}
