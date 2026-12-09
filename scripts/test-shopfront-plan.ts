// Gate for the hero shop fronts (src/game/objects/shopfront*.ts): every trade, at every level, over the range
// of openings the streets have, must build without an error and keep the placement rules:
//   - no two floor rectangles overlap and none leaves the unit (the plan refuses them, so this checks the plan itself)
//   - what stands on the five-foot way leaves at least 0.85 m to walk
//   - a shut or half-open unit puts nothing on the five-foot way
//   - every place for a person lies inside the unit or on its five-foot way, and not inside a fitting
//   - the far level stays far (under 6,000 triangles), the hero level under 260,000
//   npx tsx scripts/test-shopfront-plan.ts
import { shopfrontGeometry, stockPlan } from '../src/game/objects/shopfrontBuild';
import { roomFrame, SHUT, type Q, type ShopType, type ShopfrontSpec, type ShutterState } from '../src/game/objects/shopfront';

const TRADES: ShopType[] = ['souvenir', 'provision', 'eating', 'restaurant', 'medicine', 'tailor', 'changer'];
const fails: string[] = [];
let built = 0, maxTris: Record<string, number> = {}, refused = 0, slots = 0;
const t0 = Date.now();
for (const type of TRADES) for (const w of [2.2, 2.9, 3.6, 4.4, 4.84, 5.6, 6.3, 7.6]) for (const [walk, depth] of [[1.2, 1.6], [2.0, 3.2], [2.4, 3.2], [3.0, 2.4]] as const) for (const seed of [1.3, 4.7, 9.1]) {
  for (const state of ['open', 'half', 'closed'] as ShutterState[]) {
    const sp: ShopfrontSpec = { w, h: 2.99, walk, depth, padL: (seed * 7) % 0.5, padR: (seed * 3) % 0.5, type, state, seed: seed + w, colL: -w / 2 - 0.6, colR: w / 2 + 0.6 };
    const id = `${type} w${w} walk${walk} d${depth} s${seed} ${state}`;
    for (const q of (state === 'open' ? [0, 1, 2] : [1, 2]) as Q[]) {
      // the hero level is the slow one: build it for one seed in three
      if (q === 0 && seed !== 4.7) continue;
      try {
        const g = shopfrontGeometry(sp, q), rf = roomFrame(sp);
        built++;
        maxTris[q] = Math.max(maxTris[q] ?? 0, g.tris);
        refused += g.plan.refused;
        if (q === 2 && g.tris > 6000) fails.push(`${id}: far level has ${g.tris} triangles`);
        if (q === 0 && g.tris > 260000) fails.push(`${id}: hero level has ${g.tris} triangles`);
        for (const p of g.parts) { const a = p.geometry.attributes.position.array as Float32Array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { fails.push(`${id} q${q}: a position of ${p.name} is not a number`); break; } }
        const T = g.plan.taken.filter((t) => t[4] !== 'way in');
        for (let i = 0; i < T.length; i++) {
          const a = T[i];
          if (a[0] < rf.x0 - 0.03 || a[2] > rf.x1 + 0.03 || a[1] < -rf.depth - 0.03) fails.push(`${id} q${q}: ${a[4]} leaves the unit`);
          if (a[3] > 0.1 && sp.walk - a[3] < 0.85 - 0.001) fails.push(`${id} q${q}: ${a[4]} leaves ${(sp.walk - a[3]).toFixed(2)} m of the five-foot way`);
          if (a[3] > SHUT.boxZ + SHUT.boxD + 0.05 && state !== 'open') fails.push(`${id} q${q}: ${a[4]} stands outside a unit that is ${state}`);
          for (let j = i + 1; j < T.length; j++) { const b = T[j]; if (a[0] < b[2] - 1e-6 && a[2] > b[0] + 1e-6 && a[1] < b[3] - 1e-6 && a[3] > b[1] + 1e-6) fails.push(`${id} q${q}: ${a[4]} overlaps ${b[4]}`); }
        }
        if (state !== 'open' && g.slots.length) fails.push(`${id} q${q}: a ${state} unit offers places for people`);
      } catch (e) {
        fails.push(`${id} q${q}: ${String(e).slice(0, 160)}`);
      }
    }
    if (state === 'open') {
      const p = stockPlan(sp), rf = roomFrame(sp);
      slots += p.slots.length;
      for (const s of p.slots) {
        if (s.x < rf.x0 || s.x > rf.x1 || s.z < -rf.depth || s.z > sp.walk + 0.6) fails.push(`${id}: a ${s.kind} place at ${s.x.toFixed(2)}, ${s.z.toFixed(2)} is outside the unit`);
        if (s.kind === 'browse' || s.kind === 'queue') for (const t of p.taken) if (t[4] !== 'way in' && s.x > t[0] + 0.08 && s.x < t[2] - 0.08 && s.z > t[1] + 0.08 && s.z < t[3] - 0.08) fails.push(`${id}: a ${s.kind} place at ${s.x.toFixed(2)}, ${s.z.toFixed(2)} is inside ${t[4]}`);
      }
    }
  }
}
const uniq = [...new Set(fails)];
console.log(`${built} builds in ${((Date.now() - t0) / 1000).toFixed(1)} s; most triangles hero ${maxTris[0]}, near ${maxTris[1]}, far ${maxTris[2]}; ${refused} rectangles refused by the plan; ${slots} places for people`);
if (uniq.length) { console.log(`FAIL: ${uniq.length} problems`); for (const f of uniq.slice(0, 40)) console.log('  ' + f); process.exit(1); }
console.log('PASS');
