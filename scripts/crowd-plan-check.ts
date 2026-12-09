// Checks the crowd plan (src/game/crowd/crowdPlan.ts) against the counts measured in dated photos
// (docs/crowds/MEASURE.md) and prints the people-per-100 m2 table by street and hour.
//   npx tsx scripts/crowd-plan-check.ts
import { ACTIVITY_MIX, GROUP_SIZES, STREETS, densityAt, hawkerOccupancy, streetDef, whoMix, type DayKind } from '../src/game/crowd/crowdPlan';

let fail = 0;
const check = (name: string, got: number, want: number, tol: number) => {
  const ok = Math.abs(got - want) <= tol;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got.toFixed(2)} (photo ${want} +- ${tol})`);
};

// photo counts, people per 100 m2 (MEASURE.md)
const pagoda = streetDef('Pagoda Street'), smith = streetDef('Smith Street');
// Pagoda: photo densities x 11/9 (the game's open width at the matched camera is 11 m, the photo areas assumed 9 m)
check('Pagoda Mon 11:23 (2025 (01): 25 in ~720 m2, x 11/9)', densityAt(pagoda, 11 + 23 / 60, 'weekday'), 4.3, 0.7);
check('Pagoda Mon 11:46 (2025 (02): 12 in ~380 m2, x 11/9)', densityAt(pagoda, 11 + 46 / 60, 'weekday'), 3.9, 1.0);
check('Pagoda Sat 13:34 (2026-01-10: 33 in ~680 m2, x 11/9)', densityAt(pagoda, 13 + 34 / 60, 'saturday'), 6.0, 1.0);
check('Smith Fri 10:22 (2018 (01): 8 in ~600 m2)', densityAt(smith, 10 + 22 / 60, 'weekday'), 1.3, 0.5);
check('Smith Fri 18:05 (2014: ~50 in ~800 m2, food street era, shape only)', densityAt(smith, 18 + 5 / 60, 'weekday'), 6.2, 1.5);
check('Smith Mon 11:50 (2025 (01): 18 in ~400 m2, newest)', densityAt(smith, 11 + 50 / 60, 'weekday'), 4.5, 1.0);
check('Maxwell aisles Tue 14:07 (maxwell_02: ~9 in ~260 m2)', densityAt(streetDef('Maxwell Food Centre'), 14 + 7 / 60, 'weekday'), 3.5, 0.8);
check('Maxwell seats Tue 14:07 (maxwell_02: 26 at ~25 tables, ~100 seats)', hawkerOccupancy(14 + 7 / 60, 'weekday'), 0.26, 0.05);
check('Temple forecourt Sun 10:12 (BTRTM 2025 img_01: 16 in ~320 m2)', densityAt(streetDef('Buddha Tooth Relic Temple'), 10 + 12 / 60, 'sunday'), 5.0, 1.0);
check('South Bridge Rd Fri 17:55 (2014 (01): 12 in ~700 m2)', densityAt(streetDef('South Bridge Road'), 17 + 55 / 60, 'weekday'), 1.7, 0.6);

for (const [k, m] of Object.entries(ACTIVITY_MIX)) {
  const s = Object.values(m).reduce((a, b) => a + b, 0);
  if (Math.abs(s - 1) > 1e-6) {
    fail++;
    console.log(`FAIL activity mix ${k} sums to ${s}`);
  }
}
const gs = GROUP_SIZES.reduce((a, g) => a + g.p, 0);
if (Math.abs(gs - 1) > 1e-6) {
  fail++;
  console.log(`FAIL group sizes sum to ${gs}`);
}
for (const st of STREETS)
  for (const d of ['weekday', 'saturday', 'sunday'] as DayKind[])
    for (let h = 0; h < 24; h++) {
      const w = whoMix(st, h, d);
      const s = Object.values(w).reduce((a, b) => a + b, 0);
      if (Math.abs(s - 1) > 1e-6 || Object.values(w).some((x) => x < 0)) {
        fail++;
        console.log(`FAIL who mix ${st.name} ${d} ${h}: ${JSON.stringify(w)}`);
      }
    }

console.log('\npeople per 100 m2, weekday / saturday');
const hours = [8, 10, 12.5, 15, 19, 21, 23];
console.log('street'.padEnd(22) + hours.map((h) => String(h).padStart(10)).join(''));
for (const st of STREETS.slice(0, 9)) {
  console.log(st.name.padEnd(22) + hours.map((h) => `${densityAt(st, h, 'weekday').toFixed(1)}/${densityAt(st, h, 'saturday').toFixed(1)}`.padStart(10)).join(''));
}
console.log(fail ? `\n${fail} failed` : '\nall checks pass');
process.exit(fail ? 1 : 0);
